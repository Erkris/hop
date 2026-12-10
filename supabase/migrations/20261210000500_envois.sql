-- =============================================================================
-- Hop · Migration 5 : envois de cours par les élèves
-- -----------------------------------------------------------------------------
-- Circuit : l'élève génère l'identifiant de l'envoi sur le téléphone, dépose
-- ses photos dans envois/{eleve_id}/{envoi_id}/{n}.jpg, puis crée la ligne.
-- Il n'a ensuite plus aucun droit de modification : seul l'admin change le
-- statut, rattache un contenu ou écrit un message.
-- =============================================================================

create type public.statut_envoi as enum ('recu', 'en_cours', 'publie', 'refuse');

create table public.envois (
  id            uuid primary key default gen_random_uuid(),
  eleve_id      uuid not null default auth.uid() references public.profils (id) on delete cascade,
  matiere       text not null check (char_length(matiere) between 1 and 60),
  chapitre      text not null check (char_length(chapitre) between 1 and 120),
  texte         text check (char_length(texte) <= 20000),
  -- Chemins dans le stockage privé « envois », 10 photos au plus.
  photos        text[] not null default '{}' check (cardinality(photos) <= 10),
  statut        public.statut_envoi not null default 'recu',
  contenu_id    uuid references public.contenus (id) on delete set null,
  message_admin text check (char_length(message_admin) <= 500),
  cree_le       timestamptz not null default now(),
  publie_le     timestamptz,
  constraint envois_texte_ou_photos check (
    (texte is not null and char_length(btrim(texte)) > 0) or cardinality(photos) > 0
  )
);

comment on table public.envois is 'Un cours envoyé par un élève, traité par l''admin.';

create index envois_eleve_id_cree_le_idx on public.envois (eleve_id, cree_le desc);
create index envois_contenu_id_idx on public.envois (contenu_id);
create index envois_statut_idx on public.envois (statut, cree_le desc);

-- Vrai si tous les chemins de photos sont dans le dossier de cet envoi :
-- {eleve_id}/{envoi_id}/{n}.jpg
create or replace function prive.photos_dans_son_dossier(photos text[], eleve uuid, envoi uuid)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select coalesce(bool_and(
    p ~ ('^' || eleve::text || '/' || envoi::text || '/[0-9]{1,2}\.jpg$')
  ), true)
  from unnest(photos) as p;
$$;

revoke all on function prive.photos_dans_son_dossier(text[], uuid, uuid) from public;
grant execute on function prive.photos_dans_son_dossier(text[], uuid, uuid) to authenticated, service_role;

-- -----------------------------------------------------------------------------
-- À la création : date imposée par le serveur (impossible d'antidater pour
-- contourner la limite) et limite de 5 envois par élève sur 7 jours glissants.
-- Le verrou consultatif évite que deux envois simultanés passent la limite.
-- -----------------------------------------------------------------------------
create or replace function prive.avant_creation_envoi()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  new.cree_le := now();
  new.publie_le := null;

  -- Ce déclencheur passe AVANT le contrôle RLS. Si l'appelant n'est pas
  -- l'élève concerné, on ne compte rien (ce qui révélerait le nombre
  -- d'envois d'un autre) : la règle RLS refusera l'insertion juste après.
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

create trigger envois_avant_creation
  before insert on public.envois
  for each row execute function prive.avant_creation_envoi();

-- Date de publication tenue par le serveur (sert au nettoyage des photos).
create or replace function prive.avant_maj_envoi()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.cree_le := old.cree_le;
  if new.statut = 'publie' and old.statut is distinct from 'publie' then
    new.publie_le := now();
  elsif new.statut <> 'publie' then
    new.publie_le := null;
  end if;
  return new;
end;
$$;

create trigger envois_avant_maj
  before update on public.envois
  for each row execute function prive.avant_maj_envoi();

-- -----------------------------------------------------------------------------
-- Règles d'accès
--   Élève  : créer et lire les siens (jamais modifier : pas de règle update)
--   Parent : lire ceux de son enfant
--   Admin  : tout, changer le statut
-- -----------------------------------------------------------------------------
alter table public.envois enable row level security;

revoke all on public.envois from anon, authenticated;
grant select, insert, delete on public.envois to authenticated;
-- Seules les colonnes de traitement sont modifiables, et seulement par l'admin (règle ci-dessous).
grant update (statut, contenu_id, message_admin) on public.envois to authenticated;

create policy "envois : lire les siens, ceux de son enfant, ou tout pour l'admin"
  on public.envois
  for select
  to authenticated
  using (
    eleve_id = (select auth.uid())
    or (select prive.est_parent_de(eleve_id))
    or (select prive.est_admin())
  );

create policy "envois : l'élève crée les siens, au statut reçu"
  on public.envois
  for insert
  to authenticated
  with check (
    (select prive.est_eleve())
    and eleve_id = (select auth.uid())
    and statut = 'recu'
    and contenu_id is null
    and message_admin is null
    and prive.photos_dans_son_dossier(photos, eleve_id, id)
  );

create policy "envois : seul l'admin modifie"
  on public.envois
  for update
  to authenticated
  using ((select prive.est_admin()))
  with check ((select prive.est_admin()));

create policy "envois : seul l'admin supprime"
  on public.envois
  for delete
  to authenticated
  using ((select prive.est_admin()));
