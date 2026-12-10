-- =============================================================================
-- Hop · Migration 8 : e-mail à l'admin à chaque nouvel envoi de cours
-- -----------------------------------------------------------------------------
-- Après la création d'un envoi, la base appelle la fonction serveur
-- notifier-envoi (pg_net, appel asynchrone : l'envoi de l'élève n'attend pas
-- l'e-mail et n'échoue jamais à cause de lui).
--
-- L'adresse des fonctions et le secret partagé sont dans le coffre (Vault),
-- jamais dans le dépôt :
--   hop_url_fonctions       ex. https://<projet>.supabase.co/functions/v1
--   hop_secret_notification même valeur que le secret NOTIFICATION_SECRET
--                           de la fonction serveur
-- Sans ces deux secrets (ex. tests locaux), aucune notification n'est envoyée.
--
-- Note : pg_net (géré par Supabase) laisse ses tables net.* lisibles par tous
-- les rôles, et seul supabase_admin peut changer cela. Ce n'est pas exploitable :
-- le schéma net n'est pas exposé par l'API (seuls public et graphql_public le
-- sont), et la requête, secret compris, est effacée dès qu'elle est partie.
-- =============================================================================

create extension if not exists pg_net with schema extensions;

create or replace function prive.notifier_envoi()
returns trigger
language plpgsql
security definer -- lit le coffre et appelle pg_net, inaccessibles à l'élève
set search_path = ''
as $$
declare
  url_fonctions text;
  secret text;
begin
  select decrypted_secret into url_fonctions from vault.decrypted_secrets where name = 'hop_url_fonctions';
  select decrypted_secret into secret from vault.decrypted_secrets where name = 'hop_secret_notification';
  if url_fonctions is null or secret is null then
    raise log 'notifier_envoi : secrets absents du coffre, pas de notification';
    return null;
  end if;

  -- Seul l'identifiant part : la fonction relit l'envoi elle-même.
  perform net.http_post(
    url := url_fonctions || '/notifier-envoi',
    body := jsonb_build_object('envoi_id', new.id),
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-hop-secret', secret),
    timeout_milliseconds := 5000
  );
  return null;
end;
$$;

revoke all on function prive.notifier_envoi() from public, anon, authenticated;

create trigger envois_apres_creation
  after insert on public.envois
  for each row execute function prive.notifier_envoi();
