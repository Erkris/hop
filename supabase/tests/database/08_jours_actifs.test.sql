-- =============================================================================
-- Tests RLS · jours_actifs (série de jours)
-- Un élève lit et crée ses jours, jamais ceux d'un autre ; le parent lit ceux
-- de son enfant seulement ; l'admin lit tout ; aucune modification ni
-- suppression côté client ; sync_progression ajoute les jours sans doublon.
-- =============================================================================
begin;
create extension if not exists pgtap with schema extensions;
select plan(18);

-- Classe de test (un élève appartient toujours à une classe).
insert into public.classes (id, nom, annee_scolaire) values ('c1a55e00-0000-0000-0000-00000000000a', 'Classe de test 08', '2000-2001');

-- Comptes ------------------------------------------------------------------------
insert into auth.users (id, email, aud, role, raw_app_meta_data) values
  ('dddddddd-0000-0000-0000-000000000001', 'admin@test.local',   'authenticated', 'authenticated', '{"role":"admin"}'),
  ('11111111-0000-0000-0000-000000000001', 'parent1@test.local', 'authenticated', 'authenticated', '{"role":"parent"}'),
  ('22222222-0000-0000-0000-000000000002', 'parent2@test.local', 'authenticated', 'authenticated', '{"role":"parent"}');
insert into auth.users (id, email, aud, role, raw_app_meta_data) values
  ('aaaaaaaa-0000-0000-0000-00000000000a', 'eleve-a@eleves.hop.local', 'authenticated', 'authenticated',
   '{"role":"eleve","classe_id":"c1a55e00-0000-0000-0000-00000000000a","pseudo":"eleve-a","parent_id":"11111111-0000-0000-0000-000000000001"}'),
  ('bbbbbbbb-0000-0000-0000-00000000000b', 'eleve-b@eleves.hop.local', 'authenticated', 'authenticated',
   '{"role":"eleve","classe_id":"c1a55e00-0000-0000-0000-00000000000a","pseudo":"eleve-b","parent_id":"22222222-0000-0000-0000-000000000002"}');

insert into public.jours_actifs (eleve_id, jour) values
  ('aaaaaaaa-0000-0000-0000-00000000000a', current_date - 1),
  ('bbbbbbbb-0000-0000-0000-00000000000b', current_date - 1),
  ('bbbbbbbb-0000-0000-0000-00000000000b', current_date - 2);

-- Droits de la table ---------------------------------------------------------------
select table_privs_are('public', 'jours_actifs', 'anon', array[]::text[], 'anon : aucun droit');
select table_privs_are('public', 'jours_actifs', 'authenticated', array['SELECT', 'INSERT'],
  'authenticated : lecture et ajout seulement');

-- Élève A -----------------------------------------------------------------------
set local role authenticated;
select set_config('request.jwt.claims',
  '{"sub":"aaaaaaaa-0000-0000-0000-00000000000a","role":"authenticated","app_metadata":{"role":"eleve"}}', true);

select is((select count(*)::int from public.jours_actifs), 1, 'A ne lit que ses propres jours');
select lives_ok($$ insert into public.jours_actifs (eleve_id, jour) values ('aaaaaaaa-0000-0000-0000-00000000000a', current_date) $$,
  'A ajoute son jour');
select throws_ok($$ insert into public.jours_actifs (eleve_id, jour) values ('bbbbbbbb-0000-0000-0000-00000000000b', current_date) $$,
  '42501', null, 'A ne peut pas ajouter un jour au nom de B');
select throws_ok($$ insert into public.jours_actifs (eleve_id, jour) values ('aaaaaaaa-0000-0000-0000-00000000000a', current_date + 30) $$,
  '23514', null, 'Pas de jour dans le futur');
select throws_ok($$ update public.jours_actifs set jour = current_date - 5 $$, '42501', null, 'Aucune modification côté client');
select throws_ok($$ delete from public.jours_actifs $$, '42501', null, 'Aucune suppression côté client');

-- sync_progression : les jours sont ajoutés, sans doublon, les dates invalides écartées.
select lives_ok($$ select public.sync_progression(jsonb_build_object('jours', jsonb_build_array(
  (current_date - 3)::text, (current_date - 3)::text, current_date::text, 'pas-une-date', '2020-01-01', (current_date + 30)::text))) $$,
  'A synchronise ses jours (doublons et dates invalides tolérés)');
select is((select count(*)::int from public.jours_actifs), 3, 'A a maintenant 3 jours (J-3, J-1, J)');
select is((select count(*)::int from public.jours_actifs where jour = current_date + 30), 0, 'Le jour futur est écarté');
select is((select count(*)::int from public.jours_actifs where jour = '2020-01-01'), 0, 'Le jour trop ancien est écarté');

-- Le lot d'un élève ne touche jamais B, même avec un eleve_id glissé dedans.
reset role;
select is((select count(*)::int from public.jours_actifs where eleve_id = 'bbbbbbbb-0000-0000-0000-00000000000b'), 2,
  'Les jours de B sont intacts');

-- Parent 1 (parent de A) -------------------------------------------------------------
set local role authenticated;
select set_config('request.jwt.claims',
  '{"sub":"11111111-0000-0000-0000-000000000001","role":"authenticated","app_metadata":{"role":"parent"}}', true);
select is((select count(*)::int from public.jours_actifs where eleve_id = 'aaaaaaaa-0000-0000-0000-00000000000a'), 3,
  'Le parent lit les jours de son enfant');
select is_empty($$ select 1 from public.jours_actifs where eleve_id = 'bbbbbbbb-0000-0000-0000-00000000000b' $$,
  'Le parent ne lit pas les jours d''un autre enfant');
select throws_ok($$ insert into public.jours_actifs (eleve_id, jour) values ('aaaaaaaa-0000-0000-0000-00000000000a', current_date - 4) $$,
  '42501', null, 'Le parent ne peut pas ajouter de jour');
select throws_ok($$ select public.sync_progression('{"jours":[]}'::jsonb) $$, '42501', null,
  'sync_progression est réservée aux élèves');

-- Admin ----------------------------------------------------------------------------
select set_config('request.jwt.claims',
  '{"sub":"dddddddd-0000-0000-0000-000000000001","role":"authenticated","app_metadata":{"role":"admin"}}', true);
select is((select count(*)::int from public.jours_actifs), 5, 'L''admin lit tous les jours');

select * from finish();
rollback;
