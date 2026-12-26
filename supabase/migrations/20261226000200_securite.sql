-- =============================================================================
-- Hop · renforcements de sécurité
--   1. Photos : au plus 100 dépôts par élève sur 7 jours (5 envois de 10 photos,
--      et de quoi recommencer). Avant, seul le nombre d'envois était limité.
--   2. Progression : taille du détail des erreurs bornée.
--   3. Futures tables : aucun droit par défaut pour les connectés.
--   4. Fonctions internes : plus exécutables par tout le monde.
-- Aucune donnée n'est modifiée.
-- =============================================================================

-- --- 1. Dépôt de photos --------------------------------------------------------
create or replace function prive.peut_deposer_photo()
returns boolean
language sql
stable
security definer -- l'élève ne lit pas le stockage : la fonction compte pour lui
set search_path = ''
as $$
  select count(*) < 100
  from storage.objects o
  where o.bucket_id = 'envois'
    and (storage.foldername(o.name))[1] = (select auth.uid())::text
    and o.created_at > now() - interval '7 days';
$$;
revoke all on function prive.peut_deposer_photo() from public, anon;
grant execute on function prive.peut_deposer_photo() to authenticated;

alter policy "envois (photos) : l'élève dépose dans son dossier"
  on storage.objects
  with check (
    bucket_id = 'envois'
    and (select prive.est_eleve())
    and (storage.foldername(name))[1] = (select auth.uid())::text
    and name ~ '^[0-9a-f-]{36}/[0-9a-f-]{36}/[0-9]{1,2}\.jpg$'
    and prive.peut_deposer_photo()
  );

-- --- 2. Détail des erreurs -----------------------------------------------------
alter table public.progression_couloirs
  add constraint progression_couloirs_erreurs_taille check (char_length(erreurs::text) <= 20000);

-- --- 3. Droits par défaut ------------------------------------------------------
-- Chaque migration donne explicitement les droits utiles ; un oubli ne doit rien ouvrir.
alter default privileges in schema public revoke all on tables from authenticated;

-- --- 4. Fonctions internes -----------------------------------------------------
revoke all on function prive.toucher_maj() from public, anon, authenticated;
revoke all on function prive.verifier_parent() from public, anon, authenticated;
revoke all on function prive.avant_maj_envoi() from public, anon, authenticated;
revoke all on function prive.depense_ia_mois() from public, anon, authenticated;
