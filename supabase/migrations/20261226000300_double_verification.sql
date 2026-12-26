-- =============================================================================
-- Hop · double vérification de l'administrateur
-- Dès que l'admin a activé le code à usage unique (page « Moi »), son mot de
-- passe seul n'ouvre plus rien : est_admin(), utilisée par toutes les règles,
-- exige une session « aal2 » (mot de passe ET code). Tant qu'il ne l'a pas
-- activé, rien ne change : on ne peut pas se retrouver enfermé dehors.
-- Les fonctions serveur font le même contrôle (_shared/hop.ts, pointDAcces).
--
-- Téléphone perdu : tableau de bord Supabase > Authentication > Users > l'admin
-- > retirer le facteur (ou : delete from auth.mfa_factors where user_id = …).
-- =============================================================================

create or replace function prive.double_verification_faite()
returns boolean
language sql
stable
security definer -- auth.mfa_factors n'est pas lisible par les connectés
set search_path = ''
as $$
  select coalesce((select auth.jwt()) ->> 'aal', 'aal1') = 'aal2'
    or not exists (
      select 1 from auth.mfa_factors f
      where f.user_id = (select auth.uid()) and f.status = 'verified'
    );
$$;
revoke all on function prive.double_verification_faite() from public, anon;
grant execute on function prive.double_verification_faite() to authenticated, service_role;

create or replace function prive.est_admin()
returns boolean
language sql
stable
set search_path = ''
as $$
  select case when prive.role_courant() = 'admin' then prive.double_verification_faite() else false end;
$$;
