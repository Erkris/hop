-- =============================================================================
-- Hop · Migration : nettoyage des photos 30 jours après publication
-- -----------------------------------------------------------------------------
-- Chaque nuit, pg_cron appelle (via pg_net) la fonction serveur
-- « nettoyer-photos ». Elle supprime du stockage les photos des envois
-- publiés depuis plus de 30 jours, puis vide leur liste de photos et note
-- la date dans photos_supprimees_le. Les fichiers du stockage ne peuvent pas
-- être supprimés en SQL (storage.protect_delete) : il faut passer par l'API.
--
-- L'appel est authentifié par le même secret interne que notifier-envoi
-- (coffre : hop_url_fonctions et hop_secret_notification ; fonction :
-- NOTIFICATION_SECRET).
-- =============================================================================

create extension if not exists pg_cron with schema pg_catalog;

-- --- Envois : date de suppression des photos ---------------------------------
alter table public.envois add column photos_supprimees_le timestamptz;

comment on column public.envois.photos_supprimees_le is
  'Date à laquelle les photos ont été supprimées du stockage (30 jours après publication).';

-- Un envoi dont les photos ont été nettoyées peut ne plus avoir ni texte ni photo.
alter table public.envois drop constraint envois_texte_ou_photos;
alter table public.envois add constraint envois_texte_ou_photos check (
  (texte is not null and char_length(btrim(texte)) > 0)
  or cardinality(photos) > 0
  or photos_supprimees_le is not null
);

-- Pour retrouver vite les envois à nettoyer.
create index envois_a_nettoyer_idx on public.envois (publie_le)
  where statut = 'publie' and cardinality(photos) > 0;

-- À la création, la date de nettoyage est toujours vide : un élève ne peut pas
-- s'en servir pour créer un envoi sans texte ni photo. (Reprise de la fonction
-- de la migration envois, avec cette seule ligne en plus.)
create or replace function prive.avant_creation_envoi()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  new.cree_le := now();
  new.publie_le := null;
  new.photos_supprimees_le := null;

  if new.eleve_id is distinct from (select auth.uid()) then
    return new;
  end if;

  perform pg_advisory_xact_lock(hashtextextended('envois:' || new.eleve_id::text, 0));

  if (
    select count(*) from public.envois e
    where e.eleve_id = new.eleve_id
      and e.cree_le > now() - interval '7 days'
  ) >= 5 then
    raise exception 'Limite atteinte : 5 envois par semaine'
      using errcode = 'check_violation', hint = 'limite_envois';
  end if;

  return new;
end;
$$;

revoke all on function prive.avant_creation_envoi() from public, authenticated, anon;

-- La date de nettoyage est tenue par le serveur : l'admin ne la modifie pas
-- (seules statut, contenu_id et message_admin lui sont ouverts en mise à jour).

-- --- Appel nocturne de la fonction serveur -----------------------------------
create or replace function prive.lancer_nettoyage_photos()
returns void
language plpgsql
security definer -- lit le coffre et appelle pg_net
set search_path = ''
as $$
declare
  url_fonctions text;
  secret text;
begin
  select decrypted_secret into url_fonctions from vault.decrypted_secrets where name = 'hop_url_fonctions';
  select decrypted_secret into secret from vault.decrypted_secrets where name = 'hop_secret_notification';
  if url_fonctions is null or secret is null then
    raise log 'lancer_nettoyage_photos : secrets absents du coffre, pas de nettoyage';
    return;
  end if;

  perform net.http_post(
    url := url_fonctions || '/nettoyer-photos',
    body := '{}'::jsonb,
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-hop-secret', secret),
    timeout_milliseconds := 30000
  );
end;
$$;

revoke all on function prive.lancer_nettoyage_photos() from public, anon, authenticated;

-- Tous les jours à 3 h 17 (UTC). cron.schedule remplace une tâche du même nom.
select cron.schedule('hop-nettoyer-photos', '17 3 * * *', 'select prive.lancer_nettoyage_photos()');
