-- =============================================================================
-- Tests RLS · accès professeur
-- Classe A : professeurs P1 et P2, élèves A1 et A2. Classe B : professeur P2, élève B1.
-- P3 n'a aucune classe. Prouve surtout ce qui reste fermé.
-- =============================================================================
begin;
create extension if not exists pgtap with schema extensions;
select plan(58);

insert into public.classes (id, nom, annee_scolaire) values
  ('c1a55e00-0000-0000-0000-00000000000a', 'Classe A 17', '2000-2001'),
  ('c1a55e00-0000-0000-0000-00000000000b', 'Classe B 17', '2000-2001');
insert into auth.users (id, email, aud, role, raw_app_meta_data) values
  ('dddddddd-0000-0000-0000-000000000001', 'admin@test.local', 'authenticated', 'authenticated', '{"role":"admin"}'),
  ('11111111-0000-0000-0000-000000000001', 'parent1@test.local', 'authenticated', 'authenticated', '{"role":"parent"}'),
  ('99999999-0000-0000-0000-000000000001', 'p1@test.local', 'authenticated', 'authenticated', '{"role":"professeur","nom":"Mme Un"}'),
  ('99999999-0000-0000-0000-000000000002', 'p2@test.local', 'authenticated', 'authenticated', '{"role":"professeur","nom":"M. Deux"}'),
  ('99999999-0000-0000-0000-000000000003', 'p3@test.local', 'authenticated', 'authenticated', '{"role":"professeur","nom":"Mme Trois"}');
insert into auth.users (id, email, aud, role, raw_app_meta_data) values
  ('aaaaaaaa-0000-0000-0000-000000000001', 'a1@eleves.hop.local', 'authenticated', 'authenticated', '{"role":"eleve","classe_id":"c1a55e00-0000-0000-0000-00000000000a","pseudo":"eleve-a1","parent_id":"11111111-0000-0000-0000-000000000001"}'),
  ('aaaaaaaa-0000-0000-0000-000000000002', 'a2@eleves.hop.local', 'authenticated', 'authenticated', '{"role":"eleve","classe_id":"c1a55e00-0000-0000-0000-00000000000a","pseudo":"eleve-a2","parent_id":"11111111-0000-0000-0000-000000000001"}'),
  ('bbbbbbbb-0000-0000-0000-000000000001', 'b1@eleves.hop.local', 'authenticated', 'authenticated', '{"role":"eleve","classe_id":"c1a55e00-0000-0000-0000-00000000000b","pseudo":"eleve-b1","parent_id":"11111111-0000-0000-0000-000000000001"}');

select is((select nom from public.profils where id = '99999999-0000-0000-0000-000000000001'), 'Mme Un', 'le nom vient d''app_metadata');
select throws_ok($$ insert into auth.users (id, email, raw_app_meta_data) values ('99999999-0000-0000-0000-000000000009', 'x@test.local', '{"role":"professeur"}') $$, '23514', null, 'un professeur sans nom est refusé');

insert into public.professeurs_classes (classe_id, professeur_id) values
  ('c1a55e00-0000-0000-0000-00000000000a', '99999999-0000-0000-0000-000000000001'),
  ('c1a55e00-0000-0000-0000-00000000000a', '99999999-0000-0000-0000-000000000002'),
  ('c1a55e00-0000-0000-0000-00000000000b', '99999999-0000-0000-0000-000000000002');
select throws_ok($$ insert into public.professeurs_classes (classe_id, professeur_id) values ('c1a55e00-0000-0000-0000-00000000000a', '11111111-0000-0000-0000-000000000001') $$, '23514', null, 'un parent ne peut pas être rattaché comme professeur');
select throws_ok($$ insert into public.professeurs_classes (classe_id, professeur_id) values ('c1a55e00-0000-0000-0000-00000000000a', '99999999-0000-0000-0000-000000000001') $$, '23505', null, 'pas deux fois le même professeur dans une classe');

-- c01 : brouillon de P1 (classe A) · c02 : publié de P2 (A) · c03 : publié de P2 (B) · c04 : publié de l'admin (A) · c05 : brouillon de l'admin
insert into public.contenus (id, niveau, matiere, chapitre, titre, donnees, publie, commun, classe_origine_id, auteur_id) values
  ('c0000000-0000-0000-0000-000000000001', '6e', 'T17', 'un',     'Un',     '{"couloirs":[]}', false, false, 'c1a55e00-0000-0000-0000-00000000000a', '99999999-0000-0000-0000-000000000001'),
  ('c0000000-0000-0000-0000-000000000002', '6e', 'T17', 'deux',   'Deux',   '{"couloirs":[]}', true,  false, 'c1a55e00-0000-0000-0000-00000000000a', '99999999-0000-0000-0000-000000000002'),
  ('c0000000-0000-0000-0000-000000000003', '6e', 'T17', 'trois',  'Trois',  '{"couloirs":[]}', true,  false, 'c1a55e00-0000-0000-0000-00000000000b', '99999999-0000-0000-0000-000000000002'),
  ('c0000000-0000-0000-0000-000000000004', '6e', 'T17', 'quatre', 'Quatre', '{"couloirs":[]}', true,  false, null, null),
  ('c0000000-0000-0000-0000-000000000005', '6e', 'T17', 'cinq',   'Cinq',   '{"couloirs":[]}', false, false, 'c1a55e00-0000-0000-0000-00000000000a', null);
insert into public.classe_contenus (classe_id, contenu_id) values
  ('c1a55e00-0000-0000-0000-00000000000a', 'c0000000-0000-0000-0000-000000000001'),
  ('c1a55e00-0000-0000-0000-00000000000a', 'c0000000-0000-0000-0000-000000000002'),
  ('c1a55e00-0000-0000-0000-00000000000a', 'c0000000-0000-0000-0000-000000000004'),
  ('c1a55e00-0000-0000-0000-00000000000a', 'c0000000-0000-0000-0000-000000000005'),
  ('c1a55e00-0000-0000-0000-00000000000b', 'c0000000-0000-0000-0000-000000000003');
insert into public.progression_couloirs (eleve_id, contenu_id, couloir_id, tentatives, reussites, meilleur_score, erreurs, dernier_passage) values
  ('aaaaaaaa-0000-0000-0000-000000000001', 'c0000000-0000-0000-0000-000000000002', 'cartes', 10, 8, 80, '{"unite":2}', '2026-12-20T10:00:00Z'),
  -- Travail fait dans un cours qui n'est pas (ou plus) dans la classe A.
  ('aaaaaaaa-0000-0000-0000-000000000001', 'c0000000-0000-0000-0000-000000000003', 'cartes', 10, 1, 10, '{}', '2026-12-25T10:00:00Z'),
  ('bbbbbbbb-0000-0000-0000-000000000001', 'c0000000-0000-0000-0000-000000000003', 'cartes', 10, 9, 90, '{}', '2026-12-21T10:00:00Z');
insert into public.envois (id, eleve_id, matiere, chapitre, texte) values
  ('e0000000-0000-0000-0000-000000000001', 'aaaaaaaa-0000-0000-0000-000000000001', 'T17', 'Cours d''élève', 'Mon cours');

-- --- P1, professeur de la classe A ---------------------------------------------
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"99999999-0000-0000-0000-000000000001","role":"authenticated","aal":"aal1","app_metadata":{"role":"professeur"}}', true);

-- Ce qui reste fermé : les élèves.
select results_eq($$ select id from public.profils $$, $$ values ('99999999-0000-0000-0000-000000000001'::uuid) $$, 'P1 ne lit que son propre profil');
select is_empty($$ select 1 from public.progression_couloirs $$, 'aucune lecture directe de la progression');
select is_empty($$ select 1 from public.progression_cartes $$, 'ni des cartes');
select is_empty($$ select 1 from public.jours_actifs $$, 'ni des jours actifs');
select is_empty($$ select 1 from public.tenues $$, 'ni des tenues');
select is_empty($$ select 1 from public.refus_classement $$, 'ni des refus du classement');
select is_empty($$ select 1 from public.envois $$, 'ni des envois des élèves');
select is_empty($$ select 1 from public.classement_classe() $$, 'le classement des élèves reste vide pour un professeur');
select throws_ok($$ select code from public.classes $$, '42501', null, 'le code de la classe reste illisible');
select throws_ok($$ select jeton from public.classes $$, '42501', null, 'le jeton aussi');
select is_empty($$ select 1 from public.generations $$, 'pas les créations IA');
select is_empty($$ select 1 from public.reglages_ia $$, 'ni les réglages IA');
select throws_ok($$ select * from public.budget_ia() $$, '42501', null, 'ni le budget');
select ok(not prive.est_admin(), 'un professeur n''est pas admin');

-- Classes.
select results_eq($$ select nom from public.classes where annee_scolaire = '2000-2001' $$, $$ values ('Classe A 17') $$, 'P1 voit seulement sa classe');
select results_eq($$ select nom from public.professeurs_de_mes_classes() $$, $$ values ('M. Deux'), ('Mme Un') $$, 'et ses collègues de cette classe');
select results_eq($$ select professeur_id from public.professeurs_classes $$, $$ values ('99999999-0000-0000-0000-000000000001'::uuid) $$, 'il ne lit que ses rattachements');
select throws_ok($$ insert into public.professeurs_classes (classe_id, professeur_id) values ('c1a55e00-0000-0000-0000-00000000000b', '99999999-0000-0000-0000-000000000001') $$, '42501', null, 'il ne peut pas s''ajouter à une autre classe');
select is_empty($$ update public.classes set classement_actif = true returning 1 $$, 'il n''ouvre pas le classement');

-- Progression.
select is(jsonb_array_length(public.progression_classe('c1a55e00-0000-0000-0000-00000000000a')), 2, 'progression : les deux élèves de A, même sans révision');
select is(public.progression_classe('c1a55e00-0000-0000-0000-00000000000a') #>> '{0,pseudo}', 'eleve-a1', 'par pseudo');
select is(jsonb_array_length(public.progression_classe('c1a55e00-0000-0000-0000-00000000000a') #> '{0,couloirs}'), 1, 'seulement les cours de la classe');
select is(public.progression_classe('c1a55e00-0000-0000-0000-00000000000a') #>> '{0,dernier_jour}', '2026-12-20', 'dernier jour : dans les cours de la classe, sans l''heure');
select ok(public.progression_classe('c1a55e00-0000-0000-0000-00000000000a')::text !~ '(aaaaaaaa|11111111|eleve-b1|T10:)', 'aucun identifiant d''élève ni de parent, aucune heure, aucun élève de B');
select throws_ok($$ select public.progression_classe('c1a55e00-0000-0000-0000-00000000000b') $$, '42501', null, 'progression de la classe B refusée');

-- Cours : lecture.
select results_eq($$ select chapitre from public.contenus where matiere = 'T17' order by chapitre $$, $$ values ('deux'), ('quatre'), ('un') $$, 'P1 lit son brouillon et les publiés de A, ni le brouillon de l''admin ni la classe B');
-- Cours : écriture.
select isnt_empty($$ update public.contenus set donnees = '{"couloirs":[],"x":1}', titre = 'Un bis' where id = 'c0000000-0000-0000-0000-000000000001' returning 1 $$, 'il modifie son cours');
select is((select version from public.contenus where id = 'c0000000-0000-0000-0000-000000000001'), 2, 'la version avance toute seule');
select is_empty($$ update public.contenus set titre = 'Pirate' where id = 'c0000000-0000-0000-0000-000000000002' returning 1 $$, 'pas celui de son collègue');
select is_empty($$ update public.contenus set publie = false where id = 'c0000000-0000-0000-0000-000000000004' returning 1 $$, 'ni celui de l''admin');
select throws_ok($$ update public.contenus set commun = true where id = 'c0000000-0000-0000-0000-000000000001' $$, '42501', null, 'il ne le rend pas commun à toutes les classes');
select throws_ok($$ update public.contenus set auteur_id = '99999999-0000-0000-0000-000000000002' where id = 'c0000000-0000-0000-0000-000000000001' $$, '42501', null, 'il n''en change pas l''auteur');
select throws_ok($$ update public.contenus set classe_origine_id = 'c1a55e00-0000-0000-0000-00000000000b' where id = 'c0000000-0000-0000-0000-000000000001' $$, '42501', null, 'ni la classe d''origine');
select throws_ok($$ insert into public.contenus (niveau, matiere, chapitre, titre, donnees, auteur_id) values ('6e', 'T17', 'neuf', 'Neuf', '{"couloirs":[]}', '99999999-0000-0000-0000-000000000001') $$, '42501', null, 'il ne crée pas de cours directement');
select is_empty($$ delete from public.contenus where matiere = 'T17' returning 1 $$, 'et n''en supprime aucun');
select throws_ok($$ insert into public.classe_contenus values ('c1a55e00-0000-0000-0000-00000000000b', 'c0000000-0000-0000-0000-000000000001') $$, '42501', null, 'il n''ajoute pas son cours à une classe qui n''est pas la sienne');
select is_empty($$ delete from public.classe_contenus where contenu_id = 'c0000000-0000-0000-0000-000000000002' returning 1 $$, 'il ne retire pas le cours d''un collègue');

-- Envois.
select lives_ok($$ insert into public.envois (id, classe_id, matiere, chapitre, photos) values ('e0000000-0000-0000-0000-000000000011', 'c1a55e00-0000-0000-0000-00000000000a', 'T17', 'un', array['99999999-0000-0000-0000-000000000001/e0000000-0000-0000-0000-000000000011/1.jpg']) $$, 'il envoie un cours pour sa classe');
select throws_ok($$ insert into public.envois (classe_id, matiere, chapitre, texte) values ('c1a55e00-0000-0000-0000-00000000000b', 'T17', 'x', 'x') $$, '42501', null, 'pas pour une autre classe');
select throws_ok($$ insert into public.envois (matiere, chapitre, texte) values ('T17', 'x', 'x') $$, '42501', null, 'ni sans classe');
select throws_ok($$ insert into public.envois (eleve_id, classe_id, matiere, chapitre, texte) values ('aaaaaaaa-0000-0000-0000-000000000001', 'c1a55e00-0000-0000-0000-00000000000a', 'T17', 'x', 'x') $$, '42501', null, 'ni au nom d''un élève');
select throws_ok($$ insert into storage.objects (bucket_id, name) values ('envois', 'aaaaaaaa-0000-0000-0000-000000000001/e0000000-0000-0000-0000-000000000011/1.jpg') $$, '42501', null, 'ni photo dans le dossier d''un élève');
select is_empty($$ update public.envois set statut = 'publie' where id = 'e0000000-0000-0000-0000-000000000011' returning 1 $$, 'il ne change pas le statut lui-même');

-- L'admin relie le brouillon à l'envoi, puis P1 publie.
reset role;
update public.envois set statut = 'en_cours', contenu_id = 'c0000000-0000-0000-0000-000000000001' where id = 'e0000000-0000-0000-0000-000000000011';
set local role authenticated;
select isnt_empty($$ update public.contenus set publie = true where id = 'c0000000-0000-0000-0000-000000000001' returning 1 $$, 'P1 publie son cours');
select is((select statut::text from public.envois where id = 'e0000000-0000-0000-0000-000000000011'), 'publie', 'son envoi passe à « publié »');

-- --- P2, professeur de A et de B --------------------------------------------------
select set_config('request.jwt.claims', '{"sub":"99999999-0000-0000-0000-000000000002","role":"authenticated","app_metadata":{"role":"professeur"}}', true);
select is((select count(*)::integer from public.classes where annee_scolaire = '2000-2001'), 2, 'P2 voit ses deux classes');
select lives_ok($$ insert into public.classe_contenus values ('c1a55e00-0000-0000-0000-00000000000b', 'c0000000-0000-0000-0000-000000000002') $$, 'il partage son cours avec son autre classe');
select throws_ok($$ insert into public.classe_contenus values ('c1a55e00-0000-0000-0000-00000000000b', 'c0000000-0000-0000-0000-000000000001') $$, '42501', null, 'mais pas celui de P1');

-- --- P3, sans classe ----------------------------------------------------------------
select set_config('request.jwt.claims', '{"sub":"99999999-0000-0000-0000-000000000003","role":"authenticated","app_metadata":{"role":"professeur"}}', true);
select is_empty($$ select 1 from public.classes $$, 'P3 ne voit aucune classe');
select throws_ok($$ select public.progression_classe('c1a55e00-0000-0000-0000-00000000000a') $$, '42501', null, 'ni aucune progression');

-- --- Retiré de la classe : effet immédiat, avec le même jeton ----------------------------
reset role;
delete from public.professeurs_classes where professeur_id = '99999999-0000-0000-0000-000000000001';
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"99999999-0000-0000-0000-000000000001","role":"authenticated","app_metadata":{"role":"professeur"}}', true);
select throws_ok($$ select public.progression_classe('c1a55e00-0000-0000-0000-00000000000a') $$, '42501', null, 'retiré : plus de progression');
select is_empty($$ update public.contenus set titre = 'Trop tard' where id = 'c0000000-0000-0000-0000-000000000001' returning 1 $$, 'retiré : il ne modifie plus le cours que voient les élèves');

-- --- Élève et parent : rien de nouveau ------------------------------------------------------
select set_config('request.jwt.claims', '{"sub":"aaaaaaaa-0000-0000-0000-000000000001","role":"authenticated","app_metadata":{"role":"eleve"}}', true);
select throws_ok($$ select public.progression_classe('c1a55e00-0000-0000-0000-00000000000a') $$, '42501', null, 'un élève ne lit pas la progression de sa classe');
select set_config('request.jwt.claims', '{"sub":"11111111-0000-0000-0000-000000000001","role":"authenticated","app_metadata":{"role":"parent"}}', true);
select throws_ok($$ select public.progression_classe('c1a55e00-0000-0000-0000-00000000000a') $$, '42501', null, 'un parent non plus');

select * from finish();
rollback;
