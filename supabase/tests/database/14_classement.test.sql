-- =============================================================================
-- Tests · classement de la classe
-- Fermé par défaut ; ouvert, un élève voit sa classe et rien d'autre ; le refus du
-- parent retire l'enfant ; étoiles et trophées comptés par la base ; droits.
-- =============================================================================
begin;
create extension if not exists pgtap with schema extensions;
select plan(35);

insert into public.classes (id, nom, annee_scolaire) values
  ('c1a55e00-0000-0000-0000-00000000000a', 'Classe A test 14', '2000-2001'),
  ('c1a55e00-0000-0000-0000-00000000000b', 'Classe B test 14', '2000-2001');
insert into auth.users (id, email, aud, role, raw_app_meta_data) values
  ('dddddddd-0000-0000-0000-000000000001', 'admin@test.local',   'authenticated', 'authenticated', '{"role":"admin"}'),
  ('11111111-0000-0000-0000-000000000001', 'parent1@test.local', 'authenticated', 'authenticated', '{"role":"parent"}'),
  ('22222222-0000-0000-0000-000000000002', 'parent2@test.local', 'authenticated', 'authenticated', '{"role":"parent"}');
insert into auth.users (id, email, aud, role, raw_app_meta_data) values
  ('aaaaaaaa-0000-0000-0000-00000000000a', 'eleve-a@eleves.hop.local', 'authenticated', 'authenticated',
   '{"role":"eleve","classe_id":"c1a55e00-0000-0000-0000-00000000000a","pseudo":"eleve-a","parent_id":"11111111-0000-0000-0000-000000000001"}'),
  ('bbbbbbbb-0000-0000-0000-00000000000b', 'eleve-b@eleves.hop.local', 'authenticated', 'authenticated',
   '{"role":"eleve","classe_id":"c1a55e00-0000-0000-0000-00000000000a","pseudo":"eleve-b","parent_id":"22222222-0000-0000-0000-000000000002"}'),
  ('cccccccc-0000-0000-0000-00000000000c', 'eleve-c@eleves.hop.local', 'authenticated', 'authenticated',
   '{"role":"eleve","classe_id":"c1a55e00-0000-0000-0000-00000000000b","pseudo":"eleve-c","parent_id":"22222222-0000-0000-0000-000000000002"}');

insert into public.contenus (id, niveau, matiere, chapitre, titre, donnees, publie) values
  ('e0000000-0000-0000-0000-000000000001', '6e', 'Test 14', 'un', 'Chapitre 1',
   '{"couloirs":[{"id":"cartes","type":"cartes","cartes":[{"id":"k1"}]},{"id":"qcm","type":"qcm"},{"id":"bilan","type":"bilan"}]}', true),
  ('e0000000-0000-0000-0000-000000000002', '6e', 'Test 14', 'deux', 'Pas pour la classe A',
   '{"couloirs":[{"id":"qcm","type":"qcm"}]}', true);
insert into public.classe_contenus (classe_id, contenu_id) values
  ('c1a55e00-0000-0000-0000-00000000000a', 'e0000000-0000-0000-0000-000000000001');

-- Règle des étoiles ---------------------------------------------------------------
select is(prive.etoiles_couloir(4, 0), 0, 'Moins de 5 réponses : pas d''étoile');
select is(prive.etoiles_couloir(5, 0), 1, '5 réponses : 1 étoile, même à 0 %');
select is(prive.etoiles_couloir(0, 70), 2, '70 % : 2 étoiles, même après remise à zéro');
select is(prive.etoiles_couloir(5, 90), 3, '90 % : 3 étoiles');

-- Progression ----------------------------------------------------------------------
insert into public.progression_couloirs (eleve_id, contenu_id, couloir_id, tentatives, reussites, meilleur_score, meilleure_serie, dernier_passage) values
  ('aaaaaaaa-0000-0000-0000-00000000000a', 'e0000000-0000-0000-0000-000000000001', 'cartes', 5, 5, 100, 10, now()),
  ('aaaaaaaa-0000-0000-0000-00000000000a', 'e0000000-0000-0000-0000-000000000001', 'qcm', 5, 5, 100, 0, now() - interval '30 days'),
  ('aaaaaaaa-0000-0000-0000-00000000000a', 'e0000000-0000-0000-0000-000000000001', 'bilan', 5, 5, 100, 0, now()),
  ('aaaaaaaa-0000-0000-0000-00000000000a', 'e0000000-0000-0000-0000-000000000002', 'qcm', 5, 5, 100, 0, now()),
  ('bbbbbbbb-0000-0000-0000-00000000000b', 'e0000000-0000-0000-0000-000000000001', 'qcm', 5, 3, 60, 2, now() - interval '30 days');
select is((select count(*)::int from public.etoiles_gagnees where eleve_id = 'bbbbbbbb-0000-0000-0000-00000000000b'), 1, 'B : 1 étoile notée');
update public.progression_couloirs set meilleur_score = 80, dernier_passage = now() where eleve_id = 'bbbbbbbb-0000-0000-0000-00000000000b';
select is((select count(*)::int from public.etoiles_gagnees where eleve_id = 'bbbbbbbb-0000-0000-0000-00000000000b'), 2, 'B : la 2e étoile s''ajoute');
update public.progression_couloirs set tentatives = 0, reussites = 0 where eleve_id = 'bbbbbbbb-0000-0000-0000-00000000000b';
select is((select count(*)::int from public.etoiles_gagnees where eleve_id = 'bbbbbbbb-0000-0000-0000-00000000000b'), 2, 'B rejoue : ses étoiles restent');
insert into public.jours_actifs (eleve_id, jour) select 'aaaaaaaa-0000-0000-0000-00000000000a', current_date - n from unnest(array[0, 1, 2, 9]) n;

-- Fermé par défaut ------------------------------------------------------------------
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"aaaaaaaa-0000-0000-0000-00000000000a","role":"authenticated","app_metadata":{"role":"eleve"}}', true);
select is((select count(*)::int from public.classement_classe()), 0, 'Classement fermé par défaut');
update public.classes set classement_actif = true;
select is((select classement_actif from public.classes), false, 'Un élève n''ouvre pas le classement');

select set_config('request.jwt.claims', '{"sub":"11111111-0000-0000-0000-000000000001","role":"authenticated","app_metadata":{"role":"parent"}}', true);
update public.classes set classement_actif = true;
select is((select classement_actif from public.classes), false, 'Un parent n''ouvre pas le classement');

select set_config('request.jwt.claims', '{"sub":"dddddddd-0000-0000-0000-000000000001","role":"authenticated","app_metadata":{"role":"admin"}}', true);
update public.classes set classement_actif = true where nom like '%test 14';
select is((select count(*)::int from public.classes where classement_actif), 2, 'L''admin l''ouvre');
select throws_ok($$ update public.classes set nom = 'x' $$, '42501', null, 'L''admin ne change que cette colonne par l''API');
select is((select count(*)::int from public.classement_classe()), 0, 'L''admin n''est pas dans un classement');

-- Vu par A ----------------------------------------------------------------------------
select set_config('request.jwt.claims', '{"sub":"aaaaaaaa-0000-0000-0000-00000000000a","role":"authenticated","app_metadata":{"role":"eleve"}}', true);
select results_eq($$ select pseudo from public.classement_classe() order by 1 $$, array['eleve-a', 'eleve-b'], 'A voit sa classe, pas C');
select results_eq($$ select est_moi from public.classement_classe() order by pseudo $$, array[true, false], 'A se reconnaît');
select results_eq($$ select etoiles from public.classement_classe() order by pseudo $$, array[6, 2], 'Étoiles : ni bilan, ni chapitre d''une autre classe');
select results_eq($$ select etoiles_semaine from public.classement_classe() order by pseudo $$, array[3, 1], 'Étoiles de la semaine');
-- A : première étoile, 3 jours, chapitre fini, chapitre parfait, série de 10, bilan 100 %.
select results_eq($$ select trophees from public.classement_classe() order by pseudo $$, array[6, 1], 'Trophées comme dans « Moi »');
select results_eq($$ select teinte from public.classement_classe() order by pseudo $$, array['vert', 'vert'], 'Grenouille verte par défaut');
select is((select count(*)::int from public.profils), 1, 'A ne lit toujours que son profil');
select is((select count(*)::int from public.etoiles_gagnees where eleve_id <> 'aaaaaaaa-0000-0000-0000-00000000000a'), 0, 'A ne lit pas les étoiles des autres');

-- Tenue ----------------------------------------------------------------------------------
select lives_ok($$ insert into public.tenues (eleve_id, teinte, accessoires) values ('aaaaaaaa-0000-0000-0000-00000000000a', 'bleu', '{lunettes}') $$, 'A habille sa grenouille');
select throws_ok($$ insert into public.tenues (eleve_id, teinte) values ('bbbbbbbb-0000-0000-0000-00000000000b', 'rose') $$, '42501', null, 'A n''habille pas celle de B');
select throws_ok($$ update public.tenues set teinte = 'insulte' $$, '23514', null, 'Couleurs connues seulement');
select throws_ok($$ update public.tenues set accessoires = '{insulte}' $$, '23514', null, 'Accessoires connus seulement');
select throws_ok($$ insert into public.etoiles_gagnees (eleve_id, contenu_id, couloir_id, rang) values ('aaaaaaaa-0000-0000-0000-00000000000a', 'e0000000-0000-0000-0000-000000000002', 'x', 1) $$, '42501', null, 'Personne ne s''ajoute d''étoile');
select throws_ok($$ insert into public.refus_classement (eleve_id) values ('bbbbbbbb-0000-0000-0000-00000000000b') $$, '42501', null, 'Un élève ne retire pas un camarade');

-- Refus du parent de B ---------------------------------------------------------------------
select set_config('request.jwt.claims', '{"sub":"11111111-0000-0000-0000-000000000001","role":"authenticated","app_metadata":{"role":"parent"}}', true);
select throws_ok($$ insert into public.refus_classement (eleve_id) values ('bbbbbbbb-0000-0000-0000-00000000000b') $$, '42501', null, 'Un parent ne décide que pour son enfant');
select set_config('request.jwt.claims', '{"sub":"22222222-0000-0000-0000-000000000002","role":"authenticated","app_metadata":{"role":"parent"}}', true);
select lives_ok($$ insert into public.refus_classement (eleve_id) values ('bbbbbbbb-0000-0000-0000-00000000000b') $$, 'Le parent de B refuse');
select set_config('request.jwt.claims', '{"sub":"aaaaaaaa-0000-0000-0000-00000000000a","role":"authenticated","app_metadata":{"role":"eleve"}}', true);
select results_eq($$ select pseudo from public.classement_classe() $$, array['eleve-a'], 'B n''apparaît plus');
select is((select count(*)::int from public.refus_classement), 0, 'A ne voit pas qui a refusé');
select set_config('request.jwt.claims', '{"sub":"bbbbbbbb-0000-0000-0000-00000000000b","role":"authenticated","app_metadata":{"role":"eleve"}}', true);
select is((select count(*)::int from public.classement_classe()), 0, 'B ne voit plus les autres');
select set_config('request.jwt.claims', '{"sub":"22222222-0000-0000-0000-000000000002","role":"authenticated","app_metadata":{"role":"parent"}}', true);
delete from public.refus_classement where eleve_id = 'bbbbbbbb-0000-0000-0000-00000000000b';
select set_config('request.jwt.claims', '{"sub":"bbbbbbbb-0000-0000-0000-00000000000b","role":"authenticated","app_metadata":{"role":"eleve"}}', true);
select is((select count(*)::int from public.classement_classe()), 2, 'Le parent change d''avis : B revient');

-- Visiteur ------------------------------------------------------------------------------------
reset role;
select ok(not has_function_privilege('anon', 'public.classement_classe()', 'execute'), 'anon : pas de classement');
select ok(not has_table_privilege('anon', 'public.tenues', 'select') and not has_table_privilege('anon', 'public.etoiles_gagnees', 'select')
  and not has_table_privilege('anon', 'public.refus_classement', 'select'), 'anon : aucune table');

select * from finish();
rollback;
