-- =============================================================================
-- Hop · Migration 1 : schéma privé et fonctions de rôle
-- -----------------------------------------------------------------------------
-- Le rôle (parent, eleve, admin) est lu dans app_metadata du jeton JWT.
-- app_metadata n'est modifiable que par le serveur (clé secret), contrairement
-- à user_metadata que l'utilisateur peut changer lui-même : on n'utilise
-- JAMAIS user_metadata pour une décision de sécurité.
-- =============================================================================

-- Schéma « prive » : non exposé par l'API REST (absent de api.schemas),
-- il contient les fonctions utilisées par les règles RLS.
create schema if not exists prive;
revoke all on schema prive from public;
-- Les règles RLS sont évaluées avec le rôle de l'appelant : il doit pouvoir
-- exécuter ces fonctions, mais il ne peut pas les appeler par l'API.
grant usage on schema prive to authenticated, service_role;

-- Type énuméré des rôles.
create type public.role_utilisateur as enum ('parent', 'eleve', 'admin');

-- Rôle de l'utilisateur courant, lu dans app_metadata (null si absent).
create or replace function prive.role_courant()
returns public.role_utilisateur
language sql
stable
set search_path = ''
as $$
  select case (select auth.jwt()) -> 'app_metadata' ->> 'role'
    when 'parent' then 'parent'::public.role_utilisateur
    when 'eleve'  then 'eleve'::public.role_utilisateur
    when 'admin'  then 'admin'::public.role_utilisateur
    else null
  end;
$$;

-- Vrai si l'utilisateur courant est l'admin.
create or replace function prive.est_admin()
returns boolean
language sql
stable
set search_path = ''
as $$
  select coalesce(prive.role_courant() = 'admin', false);
$$;

-- Vrai si l'utilisateur courant est un élève.
create or replace function prive.est_eleve()
returns boolean
language sql
stable
set search_path = ''
as $$
  select coalesce(prive.role_courant() = 'eleve', false);
$$;

revoke all on function prive.role_courant() from public;
revoke all on function prive.est_admin() from public;
revoke all on function prive.est_eleve() from public;
grant execute on function prive.role_courant() to authenticated, service_role;
grant execute on function prive.est_admin() to authenticated, service_role;
grant execute on function prive.est_eleve() to authenticated, service_role;

-- Par défaut, aucun accès pour les visiteurs non connectés (anon) aux objets
-- créés ensuite dans public : chaque table accorde explicitement ses droits.
alter default privileges in schema public revoke all on tables from anon;
alter default privileges in schema public revoke all on functions from anon, public;
alter default privileges in schema public revoke all on sequences from anon;
