-- =============================================================================
-- Tests · record de bonnes réponses d'affilée (meilleure_serie)
-- sync_progression l'enregistre, ne le fait jamais redescendre, accepte un lot
-- d'une ancienne version de l'appli (sans le champ), et un élève ne peut pas
-- écrire celui d'un autre.
-- =============================================================================
begin;
create extension if not exists pgtap with schema extensions;
select plan(7);

insert into public.classes (id, nom, annee_scolaire) values ('c1a55e00-0000-0000-0000-00000000010a', 'Classe de test 10', '2000-2001');
insert into auth.users (id, email, aud, role, raw_app_meta_data) values
  ('11111111-0000-0000-0000-000000000101', 'parent10@test.local', 'authenticated', 'authenticated', '{"role":"parent"}');
insert into auth.users (id, email, aud, role, raw_app_meta_data) values
  ('aaaaaaaa-0000-0000-0000-00000000010a', 'eleve-10a@eleves.hop.local', 'authenticated', 'authenticated',
   '{"role":"eleve","classe_id":"c1a55e00-0000-0000-0000-00000000010a","pseudo":"eleve-10a","parent_id":"11111111-0000-0000-0000-000000000101"}'),
  ('bbbbbbbb-0000-0000-0000-00000000010b', 'eleve-10b@eleves.hop.local', 'authenticated', 'authenticated',
   '{"role":"eleve","classe_id":"c1a55e00-0000-0000-0000-00000000010a","pseudo":"eleve-10b","parent_id":"11111111-0000-0000-0000-000000000101"}');
insert into public.contenus (id, niveau, matiere, chapitre, titre, donnees, publie) values
  ('c0000000-0000-0000-0000-000000000101', '6e', 'Physique-chimie', 'Test série', 'Test série', '{"couloirs":[]}', true);

select has_column('public', 'progression_couloirs', 'meilleure_serie', 'La colonne meilleure_serie existe');

set local role authenticated;
select set_config('request.jwt.claims',
  '{"sub":"aaaaaaaa-0000-0000-0000-00000000010a","role":"authenticated","app_metadata":{"role":"eleve"}}', true);

select lives_ok($$ select public.sync_progression(jsonb_build_object('couloirs', jsonb_build_array(jsonb_build_object(
  'contenu_id', 'c0000000-0000-0000-0000-000000000101', 'couloir_id', 'qcm',
  'tentatives', 12, 'reussites', 11, 'meilleur_score', 90, 'meilleure_serie', 10, 'erreurs', '{}'::jsonb,
  'dernier_passage', now() - interval '2 hours', 'maj', now() - interval '2 hours')))) $$,
  'Le record de série est envoyé');
select is((select meilleure_serie from public.progression_couloirs where couloir_id = 'qcm'), 10, 'Le record est enregistré');

-- Couloir rejoué sur un autre appareil (plus récent) : la série de la séance est plus courte.
select lives_ok($$ select public.sync_progression(jsonb_build_object('couloirs', jsonb_build_array(jsonb_build_object(
  'contenu_id', 'c0000000-0000-0000-0000-000000000101', 'couloir_id', 'qcm',
  'tentatives', 2, 'reussites', 2, 'meilleur_score', 90, 'meilleure_serie', 2, 'erreurs', '{}'::jsonb,
  'dernier_passage', now() - interval '1 hour', 'maj', now() - interval '1 hour')))) $$,
  'Une séance plus récente est acceptée');
select results_eq($$ select tentatives, meilleure_serie from public.progression_couloirs where couloir_id = 'qcm' $$,
  $$ values (2, 10) $$, 'La séance est prise, le record de série ne redescend pas');

-- Ancienne version de l'appli : pas de champ meilleure_serie.
select lives_ok($$ select public.sync_progression(jsonb_build_object('couloirs', jsonb_build_array(jsonb_build_object(
  'contenu_id', 'c0000000-0000-0000-0000-000000000101', 'couloir_id', 'bilan',
  'tentatives', 0, 'reussites', 0, 'meilleur_score', 100, 'erreurs', '{}'::jsonb,
  'dernier_passage', now() - interval '1 hour', 'maj', now() - interval '1 hour')))) $$,
  'Un lot sans meilleure_serie est accepté (0 par défaut)');

-- Un élève ne modifie pas la ligne d'un autre (RLS) : B ne voit et ne change rien de A.
select set_config('request.jwt.claims',
  '{"sub":"bbbbbbbb-0000-0000-0000-00000000010b","role":"authenticated","app_metadata":{"role":"eleve"}}', true);
update public.progression_couloirs set meilleure_serie = 999 where couloir_id = 'qcm';
reset role;
select is((select meilleure_serie from public.progression_couloirs
           where eleve_id = 'aaaaaaaa-0000-0000-0000-00000000010a' and couloir_id = 'qcm'), 10,
  'Un autre élève ne peut pas changer le record');

select * from finish();
rollback;
