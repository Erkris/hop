-- =============================================================================
-- Tests RLS · progression_cartes et progression_couloirs
-- Prouve qu'un élève ne peut ni lire, ni créer, ni modifier, ni s'attribuer
-- la progression d'un autre élève.
-- =============================================================================
begin;
create extension if not exists pgtap with schema extensions;
select plan(18);

-- Classe de test (un élève appartient toujours à une classe).
insert into public.classes (id, nom, annee_scolaire) values ('c1a55e00-0000-0000-0000-00000000000a', 'Classe de test 02', '2000-2001');

-- Comptes et contenu -----------------------------------------------------------
insert into auth.users (id, email, aud, role, raw_app_meta_data) values
  ('dddddddd-0000-0000-0000-000000000001', 'admin@test.local',   'authenticated', 'authenticated', '{"role":"admin"}'),
  ('11111111-0000-0000-0000-000000000001', 'parent1@test.local', 'authenticated', 'authenticated', '{"role":"parent"}'),
  ('22222222-0000-0000-0000-000000000002', 'parent2@test.local', 'authenticated', 'authenticated', '{"role":"parent"}');
insert into auth.users (id, email, aud, role, raw_app_meta_data) values
  ('aaaaaaaa-0000-0000-0000-00000000000a', 'eleve-a@eleves.hop.local', 'authenticated', 'authenticated',
   '{"role":"eleve","classe_id":"c1a55e00-0000-0000-0000-00000000000a","pseudo":"eleve-a","parent_id":"11111111-0000-0000-0000-000000000001"}'),
  ('bbbbbbbb-0000-0000-0000-00000000000b', 'eleve-b@eleves.hop.local', 'authenticated', 'authenticated',
   '{"role":"eleve","classe_id":"c1a55e00-0000-0000-0000-00000000000a","pseudo":"eleve-b","parent_id":"22222222-0000-0000-0000-000000000002"}');

insert into public.contenus (id, niveau, matiere, chapitre, titre, donnees, publie) values
  ('c0000000-0000-0000-0000-000000000001', '6e', 'Physique-chimie', 'Vitesse', 'Vitesse', '{"couloirs":[]}', true);

-- Progression existante de A et de B (écrite par le serveur).
insert into public.progression_cartes (eleve_id, contenu_id, carte_id, boite, prochaine_revision, maj) values
  ('aaaaaaaa-0000-0000-0000-00000000000a', 'c0000000-0000-0000-0000-000000000001', 'c1', 2, current_date, now() - interval '1 hour'),
  ('bbbbbbbb-0000-0000-0000-00000000000b', 'c0000000-0000-0000-0000-000000000001', 'c1', 4, current_date, now() - interval '1 hour');
insert into public.progression_couloirs (eleve_id, contenu_id, couloir_id, tentatives, reussites, meilleur_score) values
  ('aaaaaaaa-0000-0000-0000-00000000000a', 'c0000000-0000-0000-0000-000000000001', 'qcm', 4, 3, 75),
  ('bbbbbbbb-0000-0000-0000-00000000000b', 'c0000000-0000-0000-0000-000000000001', 'qcm', 10, 9, 90);

-- Élève A -----------------------------------------------------------------------
set local role authenticated;
select set_config('request.jwt.claims',
  '{"sub":"aaaaaaaa-0000-0000-0000-00000000000a","role":"authenticated","app_metadata":{"role":"eleve"}}', true);

select is_empty($$ select 1 from public.progression_cartes where eleve_id = 'bbbbbbbb-0000-0000-0000-00000000000b' $$,
  'A ne lit pas les cartes de B');
select is_empty($$ select 1 from public.progression_couloirs where eleve_id = 'bbbbbbbb-0000-0000-0000-00000000000b' $$,
  'A ne lit pas les couloirs de B');
select is((select count(*)::int from public.progression_cartes), 1, 'A ne lit que sa propre carte');

select throws_ok($$ insert into public.progression_cartes (eleve_id, contenu_id, carte_id, boite, prochaine_revision)
  values ('bbbbbbbb-0000-0000-0000-00000000000b', 'c0000000-0000-0000-0000-000000000001', 'c2', 1, current_date) $$,
  '42501', null, 'A ne peut pas créer une carte au nom de B');
select throws_ok($$ insert into public.progression_couloirs (eleve_id, contenu_id, couloir_id)
  values ('bbbbbbbb-0000-0000-0000-00000000000b', 'c0000000-0000-0000-0000-000000000001', 'cartes') $$,
  '42501', null, 'A ne peut pas créer un couloir au nom de B');

with u as (
  update public.progression_cartes set boite = 1
  where eleve_id = 'bbbbbbbb-0000-0000-0000-00000000000b' returning 1
) select is(count(*)::int, 0, 'A ne peut pas modifier les cartes de B') from u;

with u as (
  update public.progression_couloirs set meilleur_score = 0
  where eleve_id = 'bbbbbbbb-0000-0000-0000-00000000000b' returning 1
) select is(count(*)::int, 0, 'A ne peut pas modifier les couloirs de B') from u;

select throws_ok($$ update public.progression_cartes set eleve_id = 'bbbbbbbb-0000-0000-0000-00000000000b'
  where eleve_id = 'aaaaaaaa-0000-0000-0000-00000000000a' $$,
  '42501', null, 'A ne peut pas attribuer sa carte à B (with check)');

select throws_ok($$ delete from public.progression_cartes $$, '42501', null, 'Aucune suppression côté client');

-- sync_progression : l'eleve_id envoyé est ignoré, la plus récente gagne.
select lives_ok($$ select public.sync_progression(jsonb_build_object(
  'cartes', jsonb_build_array(
    jsonb_build_object('eleve_id','bbbbbbbb-0000-0000-0000-00000000000b','contenu_id','c0000000-0000-0000-0000-000000000001',
                       'carte_id','c1','boite',5,'prochaine_revision',current_date + 14,'maj',now()),
    jsonb_build_object('contenu_id','c0000000-0000-0000-0000-000000000001','carte_id','c9',
                       'boite',3,'prochaine_revision',current_date + 3,'maj',now() - interval '1 day'))
)) $$, 'A synchronise sa progression');

-- Une version plus ancienne n'écrase pas la plus récente.
select public.sync_progression(jsonb_build_object('cartes', jsonb_build_array(
  jsonb_build_object('contenu_id','c0000000-0000-0000-0000-000000000001','carte_id','c1',
                     'boite',1,'prochaine_revision',current_date,'maj',now() - interval '2 days'))));
select is((select boite::int from public.progression_cartes
           where eleve_id = 'aaaaaaaa-0000-0000-0000-00000000000a' and carte_id = 'c1'), 5,
  'La mise à jour la plus récente gagne');

-- Parent 1 ----------------------------------------------------------------------
select set_config('request.jwt.claims',
  '{"sub":"11111111-0000-0000-0000-000000000001","role":"authenticated","app_metadata":{"role":"parent"}}', true);
select is((select count(*)::int from public.progression_couloirs
           where eleve_id = 'aaaaaaaa-0000-0000-0000-00000000000a'), 1, 'Le parent 1 lit la progression de son enfant');
select is_empty($$ select 1 from public.progression_cartes where eleve_id = 'bbbbbbbb-0000-0000-0000-00000000000b' $$,
  'Le parent 1 ne lit pas la progression de B');
select throws_ok($$ insert into public.progression_cartes (eleve_id, contenu_id, carte_id, boite, prochaine_revision)
  values ('aaaaaaaa-0000-0000-0000-00000000000a', 'c0000000-0000-0000-0000-000000000001', 'c7', 5, current_date) $$,
  '42501', null, 'Le parent ne peut pas écrire la progression de son enfant');
select throws_ok($$ select public.sync_progression('{}'::jsonb) $$, '42501', null,
  'sync_progression est réservée aux élèves');

-- Admin -------------------------------------------------------------------------
select set_config('request.jwt.claims',
  '{"sub":"dddddddd-0000-0000-0000-000000000001","role":"authenticated","app_metadata":{"role":"admin"}}', true);
select is((select count(*)::int from public.progression_couloirs), 2, 'L''admin lit toute la progression');

-- Vérification finale, côté serveur : la progression de B est intacte ----------
reset role;
select is((select boite::int from public.progression_cartes
           where eleve_id = 'bbbbbbbb-0000-0000-0000-00000000000b' and carte_id = 'c1'), 4,
  'La carte de B est intacte');
select is((select meilleur_score::int from public.progression_couloirs
           where eleve_id = 'bbbbbbbb-0000-0000-0000-00000000000b'), 90,
  'Le couloir de B est intact');

select * from finish();
rollback;
