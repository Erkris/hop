-- =============================================================================
-- Tests · classes
-- Un élève ne voit que les contenus publiés de sa classe (ou communs), jamais
-- ceux d'une autre classe ; un parent voit les classes de ses enfants, pas
-- celles des autres familles ; personne ne lit le code ni le jeton par l'API ;
-- un envoi publié ajoute le contenu à la classe de l'élève ; trouver_classe
-- limite les tentatives ; changer de classe ne touche pas la progression.
-- =============================================================================
begin;
create extension if not exists pgtap with schema extensions;
select plan(37);

-- Classes, comptes, contenus ------------------------------------------------------
insert into public.classes (id, nom, annee_scolaire, code, jeton) values
  ('c1a55e00-0000-0000-0000-0000000000a1', 'Classe A test 10', '2000-2001', 'AAAA22', repeat('a', 64)),
  ('c1a55e00-0000-0000-0000-0000000000b1', 'Classe B test 10', '2000-2001', 'BBBB33', repeat('b', 64));
insert into public.classes (id, nom, annee_scolaire, inscriptions_ouvertes) values
  ('c1a55e00-0000-0000-0000-0000000000c1', 'Classe fermée test 10', '2000-2001', false);

insert into auth.users (id, email, aud, role, raw_app_meta_data) values
  ('dddddddd-0000-0000-0000-000000000001', 'admin@test.local',   'authenticated', 'authenticated', '{"role":"admin"}'),
  ('11111111-0000-0000-0000-000000000001', 'parent1@test.local', 'authenticated', 'authenticated', '{"role":"parent"}'),
  ('22222222-0000-0000-0000-000000000002', 'parent2@test.local', 'authenticated', 'authenticated',
   '{"role":"parent","classe_id":"c1a55e00-0000-0000-0000-0000000000b1"}');
insert into auth.users (id, email, aud, role, raw_app_meta_data) values
  ('aaaaaaaa-0000-0000-0000-00000000000a', 'eleve-a@eleves.hop.local', 'authenticated', 'authenticated',
   '{"role":"eleve","classe_id":"c1a55e00-0000-0000-0000-0000000000a1","pseudo":"eleve-a","parent_id":"11111111-0000-0000-0000-000000000001"}'),
  ('bbbbbbbb-0000-0000-0000-00000000000b', 'eleve-b@eleves.hop.local', 'authenticated', 'authenticated',
   '{"role":"eleve","classe_id":"c1a55e00-0000-0000-0000-0000000000b1","pseudo":"eleve-b","parent_id":"22222222-0000-0000-0000-000000000002"}');

insert into public.contenus (id, niveau, matiere, chapitre, titre, donnees, publie, commun) values
  ('c0000000-0000-0000-0000-0000000000a1', '6e', 'Test 10', 'Chapitre A', 'A', '{"couloirs":[]}', true, false),
  ('c0000000-0000-0000-0000-0000000000b1', '6e', 'Test 10', 'Chapitre B', 'B', '{"couloirs":[]}', true, false),
  ('c0000000-0000-0000-0000-0000000000c1', '6e', 'Test 10', 'Commun',     'C', '{"couloirs":[]}', true, true),
  ('c0000000-0000-0000-0000-0000000000d1', '6e', 'Test 10', 'Brouillon',  'D', '{"couloirs":[]}', false, false);
insert into public.classe_contenus (classe_id, contenu_id) values
  ('c1a55e00-0000-0000-0000-0000000000a1', 'c0000000-0000-0000-0000-0000000000a1'),
  ('c1a55e00-0000-0000-0000-0000000000a1', 'c0000000-0000-0000-0000-0000000000d1'),
  ('c1a55e00-0000-0000-0000-0000000000b1', 'c0000000-0000-0000-0000-0000000000b1');

insert into public.progression_couloirs (eleve_id, contenu_id, couloir_id, tentatives, reussites, meilleur_score) values
  ('aaaaaaaa-0000-0000-0000-00000000000a', 'c0000000-0000-0000-0000-0000000000a1', 'qcm', 7, 5, 80);

-- Schéma et données ------------------------------------------------------------------
select is((select classe_id from public.profils where id = 'aaaaaaaa-0000-0000-0000-00000000000a'),
  'c1a55e00-0000-0000-0000-0000000000a1'::uuid, 'L''élève est rattaché à sa classe depuis app_metadata');
select is((select classe_id from public.profils where id = '22222222-0000-0000-0000-000000000002'), null,
  'Un parent n''a pas de classe dans son profil (même avec une classe d''arrivée)');
select throws_ok($$
  insert into auth.users (id, email, aud, role, raw_app_meta_data) values
  ('cccccccc-0000-0000-0000-00000000000c', 'eleve-c@eleves.hop.local', 'authenticated', 'authenticated',
   '{"role":"eleve","pseudo":"eleve-c","parent_id":"11111111-0000-0000-0000-000000000001"}') $$,
  '23514', null, 'Un élève sans classe est refusé');
select matches((select code from public.classes where id = 'c1a55e00-0000-0000-0000-0000000000c1'),
  '^[A-HJKMNP-Z2-9]{6}$', 'Code généré : 6 caractères sans 0, O, 1, I ni L');
select matches((select jeton from public.classes where id = 'c1a55e00-0000-0000-0000-0000000000c1'),
  '^[0-9a-f]{64}$', 'Jeton généré : 64 caractères hexadécimaux');
select lives_ok($$ insert into public.contenus (niveau, matiere, chapitre, titre, donnees, classe_origine_id)
  values ('6e', 'Test 10', 'Chapitre A', 'A pour la classe B', '{"couloirs":[]}', 'c1a55e00-0000-0000-0000-0000000000b1') $$,
  'Deux classes peuvent avoir chacune leur version d''un chapitre');
select throws_ok($$ insert into public.contenus (niveau, matiere, chapitre, titre, donnees)
  values ('6e', 'Test 10', 'Chapitre A', 'Doublon', '{"couloirs":[]}') $$,
  '23505', null, 'Deux versions sans classe d''origine restent interdites');

-- Élève A ---------------------------------------------------------------------------
set local role authenticated;
select set_config('request.jwt.claims',
  '{"sub":"aaaaaaaa-0000-0000-0000-00000000000a","role":"authenticated","app_metadata":{"role":"eleve"}}', true);

select results_eq($$ select id from public.contenus where matiere = 'Test 10' order by id $$,
  $$ values ('c0000000-0000-0000-0000-0000000000a1'::uuid), ('c0000000-0000-0000-0000-0000000000c1'::uuid) $$,
  'L''élève A voit les contenus publiés de sa classe et les communs, pas plus');
select is_empty($$ select 1 from public.contenus where id = 'c0000000-0000-0000-0000-0000000000b1' $$,
  'L''élève A ne voit aucun contenu de la classe B');
select is_empty($$ select 1 from public.contenus where id = 'c0000000-0000-0000-0000-0000000000d1' $$,
  'L''élève A ne voit pas un brouillon de sa classe');
select results_eq($$ select nom from public.classes $$, $$ values ('Classe A test 10') $$,
  'L''élève A ne voit que sa classe');
select throws_ok($$ select code from public.classes $$, '42501', null, 'L''élève ne lit pas le code');
select throws_ok($$ select jeton from public.classes $$, '42501', null, 'L''élève ne lit pas le jeton');
select is((select count(*)::int from public.classe_contenus), 2, 'L''élève A ne voit que les cours de sa classe');
select throws_ok($$ insert into public.classe_contenus (classe_id, contenu_id)
  values ('c1a55e00-0000-0000-0000-0000000000a1', 'c0000000-0000-0000-0000-0000000000b1') $$,
  '42501', null, 'L''élève ne peut pas ajouter un cours à sa classe');
select throws_ok($$ update public.classes set inscriptions_ouvertes = false $$, '42501', null,
  'L''élève ne peut pas modifier sa classe');
select throws_ok($$ select * from public.trouver_classe(null, 'AAAA22', '1.2.3.4') $$, '42501', null,
  'trouver_classe est réservée au serveur');

-- Parent 1 (parent de A) -------------------------------------------------------------
select set_config('request.jwt.claims',
  '{"sub":"11111111-0000-0000-0000-000000000001","role":"authenticated","app_metadata":{"role":"parent"}}', true);
select results_eq($$ select nom from public.classes $$, $$ values ('Classe A test 10') $$,
  'Le parent voit la classe de son enfant');
select is_empty($$ select 1 from public.classes where id = 'c1a55e00-0000-0000-0000-0000000000b1' $$,
  'Le parent ne voit pas la classe d''une autre famille');
select results_eq($$ select id from public.contenus where matiere = 'Test 10' order by id $$,
  $$ values ('c0000000-0000-0000-0000-0000000000a1'::uuid), ('c0000000-0000-0000-0000-0000000000c1'::uuid) $$,
  'Le parent voit les contenus de la classe de son enfant et les communs');
select throws_ok($$ select code, jeton from public.classes $$, '42501', null, 'Le parent ne lit ni le code ni le jeton');

-- Parent 2 : sa classe d'arrivée (dans son jeton), en plus de celle de son enfant.
select set_config('request.jwt.claims',
  '{"sub":"22222222-0000-0000-0000-000000000002","role":"authenticated","app_metadata":{"role":"parent","classe_id":"c1a55e00-0000-0000-0000-0000000000c1"}}', true);
select results_eq($$ select nom from public.classes order by nom $$,
  $$ values ('Classe B test 10'), ('Classe fermée test 10') $$,
  'Le parent voit aussi sa classe d''arrivée');
-- Un élève ne peut pas se donner une classe par son jeton (seul le rôle parent compte).
select set_config('request.jwt.claims',
  '{"sub":"aaaaaaaa-0000-0000-0000-00000000000a","role":"authenticated","app_metadata":{"role":"eleve","classe_id":"c1a55e00-0000-0000-0000-0000000000b1"}}', true);
select results_eq($$ select nom from public.classes $$, $$ values ('Classe A test 10') $$,
  'Pour un élève, seule la classe de son profil compte');

-- Admin --------------------------------------------------------------------------------
select set_config('request.jwt.claims',
  '{"sub":"dddddddd-0000-0000-0000-000000000001","role":"authenticated","app_metadata":{"role":"admin"}}', true);
select is((select count(*)::int from public.classes where nom like '% test 10'), 3, 'L''admin voit toutes les classes');
select throws_ok($$ select code from public.classes $$, '42501', null,
  'Même l''admin ne lit pas le code par l''API (il passe par la fonction gerer-classe)');
select lives_ok($$ insert into public.classe_contenus (classe_id, contenu_id)
  values ('c1a55e00-0000-0000-0000-0000000000b1', 'c0000000-0000-0000-0000-0000000000c1') $$,
  'L''admin relie un cours à une classe');

-- Envoi publié : le contenu rejoint la classe de l'élève B.
reset role;
insert into public.envois (id, eleve_id, matiere, chapitre, texte) values
  ('e0000000-0000-0000-0000-0000000000b1', 'bbbbbbbb-0000-0000-0000-00000000000b', 'Test 10', 'Chapitre A', 'Mon cours');
set local role authenticated;
select lives_ok($$ update public.envois set statut = 'publie', contenu_id = 'c0000000-0000-0000-0000-0000000000a1'
  where id = 'e0000000-0000-0000-0000-0000000000b1' $$, 'L''admin publie l''envoi de l''élève B');
reset role;
select ok(exists (select 1 from public.classe_contenus
  where classe_id = 'c1a55e00-0000-0000-0000-0000000000b1' and contenu_id = 'c0000000-0000-0000-0000-0000000000a1'),
  'Le contenu publié rejoint la classe de l''élève B');

-- Visiteur non connecté ---------------------------------------------------------------------
set local role anon;
select set_config('request.jwt.claims', '{"role":"anon"}', true);
select throws_ok($$ select 1 from public.classes $$, '42501', null, 'Un visiteur non connecté ne lit pas les classes');

-- trouver_classe (serveur) ---------------------------------------------------------------------
reset role;
set local role service_role;
select is((select nom from public.trouver_classe(null, 'aaaa-22', '10.0.0.1')), 'Classe A test 10',
  'Code retrouvé (minuscules et tiret tolérés)');
select is((select nom from public.trouver_classe(repeat('b', 64), null, '10.0.0.1')), 'Classe B test 10',
  'Jeton retrouvé');
select is((select inscriptions_ouvertes from public.trouver_classe(null, (select code from public.classes where nom = 'Classe fermée test 10'), '10.0.0.1')),
  false, 'Classe fermée : signalée comme fermée');
select is_empty($$ select * from public.trouver_classe(null, 'ZZZZ99', '10.0.0.1') $$, 'Code inconnu : rien');
-- 4 tentatives faites pour cette IP ; 6 de plus atteignent la limite de 10, la 11e est refusée.
select lives_ok($$ select public.trouver_classe(null, 'ZZZZ99', '10.0.0.1') from generate_series(1, 6) $$,
  'Jusqu''à 10 tentatives par minute');
select throws_ok($$ select * from public.trouver_classe(null, 'ZZZZ99', '10.0.0.1') $$, 'P0001', null,
  'La 11e tentative de la minute est refusée');

reset role;
select ok(exists (select 1 from cron.job where jobname = 'hop-nettoyer-tentatives' and schedule = '23 3 * * *'),
  'Les tentatives (adresses IP) sont effacées chaque nuit');

-- Changer de classe ne touche pas la progression ------------------------------------------------
reset role;
update auth.users set raw_app_meta_data = raw_app_meta_data || '{"classe_id":"c1a55e00-0000-0000-0000-0000000000b1"}'
  where id = 'aaaaaaaa-0000-0000-0000-00000000000a';
select results_eq($$ select p.classe_id, pc.tentatives, pc.reussites, pc.meilleur_score::int
  from public.profils p join public.progression_couloirs pc on pc.eleve_id = p.id
  where p.id = 'aaaaaaaa-0000-0000-0000-00000000000a' $$,
  $$ values ('c1a55e00-0000-0000-0000-0000000000b1'::uuid, 7, 5, 80) $$,
  'Changer de classe garde la progression');

select * from finish();
rollback;
