-- =============================================================================
-- Tests · double vérification de l'administrateur
-- =============================================================================
begin;
create extension if not exists pgtap with schema extensions;
select plan(11);

insert into public.contenus (id, niveau, matiere, chapitre, titre, donnees) values
  ('c0000000-0000-0000-0000-000000000016', '6e', 'Test', 'Double vérification 16', 'Test', '{"couloirs":[]}');
insert into auth.users (id, email, aud, role, raw_app_meta_data) values
  ('dddddddd-0000-0000-0000-000000000001', 'admin@test.local', 'authenticated', 'authenticated', '{"role":"admin"}'),
  ('dddddddd-0000-0000-0000-000000000002', 'admin2@test.local', 'authenticated', 'authenticated', '{"role":"admin"}'),
  ('11111111-0000-0000-0000-000000000001', 'parent1@test.local', 'authenticated', 'authenticated', '{"role":"parent"}');

-- Pas encore activée (ou commencée sans être confirmée) : le mot de passe suffit.
insert into auth.mfa_factors (id, user_id, factor_type, status, created_at, updated_at) values
  ('f0000000-0000-0000-0000-000000000001', 'dddddddd-0000-0000-0000-000000000001', 'totp', 'unverified', now(), now());
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"dddddddd-0000-0000-0000-000000000001","role":"authenticated","aal":"aal1","app_metadata":{"role":"admin"}}', true);
select ok(prive.est_admin(), 'activation non confirmée : l''admin garde son accès');
reset role;

update auth.mfa_factors set status = 'verified' where id = 'f0000000-0000-0000-0000-000000000001';
set local role authenticated;
select ok(not prive.est_admin(), 'activée : le mot de passe seul ne suffit plus');
select is_empty($$ select 1 from public.contenus where id = 'c0000000-0000-0000-0000-000000000016' $$, 'il ne lit plus les brouillons');
select results_eq($$ select id from public.profils $$, $$ values ('dddddddd-0000-0000-0000-000000000001'::uuid) $$, 'il ne lit que son propre profil');
select throws_ok($$ select * from public.budget_ia() $$, '42501', null, 'ni le budget IA');
select throws_ok($$ select 1 from auth.mfa_factors $$, '42501', null, 'la table des facteurs reste fermée');

select set_config('request.jwt.claims', '{"sub":"dddddddd-0000-0000-0000-000000000001","role":"authenticated","app_metadata":{"role":"admin"}}', true);
select ok(not prive.est_admin(), 'jeton sans niveau : traité comme un simple mot de passe');

select set_config('request.jwt.claims', '{"sub":"dddddddd-0000-0000-0000-000000000001","role":"authenticated","aal":"aal2","app_metadata":{"role":"admin"}}', true);
select ok(prive.est_admin(), 'avec le code : accès complet');
select isnt_empty($$ select 1 from public.contenus where id = 'c0000000-0000-0000-0000-000000000016' $$, 'il lit les brouillons');

select set_config('request.jwt.claims', '{"sub":"dddddddd-0000-0000-0000-000000000002","role":"authenticated","aal":"aal1","app_metadata":{"role":"admin"}}', true);
select ok(prive.est_admin(), 'un autre admin sans double vérification n''est pas touché');
select set_config('request.jwt.claims', '{"sub":"11111111-0000-0000-0000-000000000001","role":"authenticated","aal":"aal2","app_metadata":{"role":"parent"}}', true);
select ok(not prive.est_admin(), 'un parent ne devient pas admin avec aal2');

select * from finish();
rollback;
