-- =============================================================================
-- Tests RLS · stockage privé « envois »
-- =============================================================================
begin;
create extension if not exists pgtap with schema extensions;
select plan(8);

-- Classe de test (un élève appartient toujours à une classe).
insert into public.classes (id, nom, annee_scolaire) values ('c1a55e00-0000-0000-0000-00000000000a', 'Classe de test 04', '2000-2001');

insert into auth.users (id, email, aud, role, raw_app_meta_data) values
  ('dddddddd-0000-0000-0000-000000000001', 'admin@test.local',   'authenticated', 'authenticated', '{"role":"admin"}'),
  ('11111111-0000-0000-0000-000000000001', 'parent1@test.local', 'authenticated', 'authenticated', '{"role":"parent"}');
insert into auth.users (id, email, aud, role, raw_app_meta_data) values
  ('aaaaaaaa-0000-0000-0000-00000000000a', 'eleve-a@eleves.hop.local', 'authenticated', 'authenticated',
   '{"role":"eleve","classe_id":"c1a55e00-0000-0000-0000-00000000000a","pseudo":"eleve-a","parent_id":"11111111-0000-0000-0000-000000000001"}');

select is((select public from storage.buckets where id = 'envois'), false, 'Le bucket « envois » est privé');

-- Élève A -----------------------------------------------------------------------
set local role authenticated;
select set_config('request.jwt.claims',
  '{"sub":"aaaaaaaa-0000-0000-0000-00000000000a","role":"authenticated","app_metadata":{"role":"eleve"}}', true);

select lives_ok($$ insert into storage.objects (bucket_id, name, owner_id) values
  ('envois', 'aaaaaaaa-0000-0000-0000-00000000000a/e0000000-0000-0000-0000-00000000000a/1.jpg',
   'aaaaaaaa-0000-0000-0000-00000000000a') $$,
  'A dépose une photo dans son dossier');
select throws_ok($$ insert into storage.objects (bucket_id, name) values
  ('envois', 'bbbbbbbb-0000-0000-0000-00000000000b/e0000000-0000-0000-0000-00000000000a/1.jpg') $$,
  '42501', null, 'A ne peut pas déposer dans le dossier de B');
select throws_ok($$ insert into storage.objects (bucket_id, name) values
  ('envois', 'aaaaaaaa-0000-0000-0000-00000000000a/autre.png') $$,
  '42501', null, 'A ne peut pas déposer hors du chemin prévu');
select is_empty($$ select 1 from storage.objects where bucket_id = 'envois' $$,
  'A ne relit pas les photos (dépôt seulement)');

-- Parent 1 ----------------------------------------------------------------------
select set_config('request.jwt.claims',
  '{"sub":"11111111-0000-0000-0000-000000000001","role":"authenticated","app_metadata":{"role":"parent"}}', true);
select is_empty($$ select 1 from storage.objects where bucket_id = 'envois' $$, 'Le parent n''a aucun accès aux photos');
select throws_ok($$ insert into storage.objects (bucket_id, name) values
  ('envois', '11111111-0000-0000-0000-000000000001/e0000000-0000-0000-0000-00000000000a/1.jpg') $$,
  '42501', null, 'Le parent ne peut pas déposer de photo');

-- Admin -------------------------------------------------------------------------
select set_config('request.jwt.claims',
  '{"sub":"dddddddd-0000-0000-0000-000000000001","role":"authenticated","app_metadata":{"role":"admin"}}', true);
select is((select count(*)::int from storage.objects where bucket_id = 'envois'), 1, 'L''admin voit les photos');

select * from finish();
rollback;
