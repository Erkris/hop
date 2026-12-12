-- =============================================================================
-- Tests RLS · profils
-- Lancer : npx supabase test db
-- Comptes de test : admin, parent1 -> élève A, parent2 -> élève B.
-- =============================================================================
begin;
create extension if not exists pgtap with schema extensions;
select plan(12);

-- Classe de test (un élève appartient toujours à une classe).
insert into public.classes (id, nom, annee_scolaire) values
  ('c1a55e00-0000-0000-0000-00000000000a', 'Classe de test 01', '2000-2001'),
  ('c1a55e00-0000-0000-0000-00000000000b', 'Autre classe de test 01', '2000-2001');

-- Comptes (le déclencheur crée les profils depuis app_metadata) -------------
insert into auth.users (id, email, aud, role, raw_app_meta_data) values
  ('dddddddd-0000-0000-0000-000000000001', 'admin@test.local',   'authenticated', 'authenticated', '{"role":"admin"}'),
  ('11111111-0000-0000-0000-000000000001', 'parent1@test.local', 'authenticated', 'authenticated', '{"role":"parent"}'),
  ('22222222-0000-0000-0000-000000000002', 'parent2@test.local', 'authenticated', 'authenticated', '{"role":"parent"}');
insert into auth.users (id, email, aud, role, raw_app_meta_data) values
  ('aaaaaaaa-0000-0000-0000-00000000000a', 'eleve-a@eleves.hop.local', 'authenticated', 'authenticated',
   '{"role":"eleve","classe_id":"c1a55e00-0000-0000-0000-00000000000a","pseudo":"eleve-a","parent_id":"11111111-0000-0000-0000-000000000001"}'),
  ('bbbbbbbb-0000-0000-0000-00000000000b', 'eleve-b@eleves.hop.local', 'authenticated', 'authenticated',
   '{"role":"eleve","classe_id":"c1a55e00-0000-0000-0000-00000000000a","pseudo":"eleve-b","parent_id":"22222222-0000-0000-0000-000000000002"}');

select is((select count(*)::int from public.profils), 5, 'Le déclencheur a créé les 5 profils depuis app_metadata');

-- Élève A ---------------------------------------------------------------------
set local role authenticated;
select set_config('request.jwt.claims',
  '{"sub":"aaaaaaaa-0000-0000-0000-00000000000a","role":"authenticated","app_metadata":{"role":"eleve"}}', true);

select is((select count(*)::int from public.profils), 1, 'L''élève A ne voit que son profil');
select is_empty($$ select 1 from public.profils where id = 'bbbbbbbb-0000-0000-0000-00000000000b' $$,
  'L''élève A ne voit pas le profil de l''élève B');
select throws_ok($$ update public.profils set classe_id = 'c1a55e00-0000-0000-0000-00000000000b' where id = 'aaaaaaaa-0000-0000-0000-00000000000a' $$,
  '42501', null, 'L''élève A ne peut pas modifier son profil');
select throws_ok($$ insert into public.profils (id, role) values (gen_random_uuid(), 'admin') $$,
  '42501', null, 'L''élève A ne peut pas créer de profil');

-- Un rôle admin glissé dans user_metadata ne donne aucun droit -----------------
select set_config('request.jwt.claims',
  '{"sub":"aaaaaaaa-0000-0000-0000-00000000000a","role":"authenticated","app_metadata":{"role":"eleve"},"user_metadata":{"role":"admin"}}', true);
select is((select count(*)::int from public.profils), 1, 'user_metadata.role = admin est ignoré');

-- Parent 1 --------------------------------------------------------------------
select set_config('request.jwt.claims',
  '{"sub":"11111111-0000-0000-0000-000000000001","role":"authenticated","app_metadata":{"role":"parent"}}', true);
select results_eq($$ select id from public.profils order by id $$,
  $$ values ('11111111-0000-0000-0000-000000000001'::uuid), ('aaaaaaaa-0000-0000-0000-00000000000a'::uuid) $$,
  'Le parent 1 voit son profil et celui de son enfant, pas plus');

-- Admin -----------------------------------------------------------------------
select set_config('request.jwt.claims',
  '{"sub":"dddddddd-0000-0000-0000-000000000001","role":"authenticated","app_metadata":{"role":"admin"}}', true);
select is((select count(*)::int from public.profils), 5, 'L''admin voit tous les profils');

-- Visiteur non connecté -------------------------------------------------------
reset role;
set local role anon;
select set_config('request.jwt.claims', '{"role":"anon"}', true);
select throws_ok($$ select 1 from public.profils $$, '42501', null, 'Un visiteur non connecté n''a aucun accès');

-- Côté serveur ------------------------------------------------------------------
reset role;
update auth.users set raw_app_meta_data = raw_app_meta_data || '{"classe_id":"c1a55e00-0000-0000-0000-00000000000b"}'
  where id = 'aaaaaaaa-0000-0000-0000-00000000000a';
select is((select classe_id from public.profils where id = 'aaaaaaaa-0000-0000-0000-00000000000a'), 'c1a55e00-0000-0000-0000-00000000000b'::uuid,
  'Une mise à jour d''app_metadata met à jour le profil');

select throws_ok($$
  insert into auth.users (id, email, aud, role, raw_app_meta_data) values
  ('cccccccc-0000-0000-0000-00000000000c', 'eleve-c@eleves.hop.local', 'authenticated', 'authenticated',
   '{"role":"eleve","classe_id":"c1a55e00-0000-0000-0000-00000000000a","pseudo":"eleve-c","parent_id":"aaaaaaaa-0000-0000-0000-00000000000a"}') $$,
  '23514', null, 'Le parent d''un élève doit avoir le rôle parent');

select throws_ok($$
  insert into auth.users (id, email, aud, role, raw_app_meta_data) values
  ('cccccccc-0000-0000-0000-00000000000c', 'eleve-c@eleves.hop.local', 'authenticated', 'authenticated',
   '{"role":"eleve","classe_id":"c1a55e00-0000-0000-0000-00000000000a","pseudo":"eleve-c"}') $$,
  '23514', null, 'Un élève sans parent est refusé');

select * from finish();
rollback;
