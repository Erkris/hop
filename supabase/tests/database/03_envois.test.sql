-- =============================================================================
-- Tests RLS · envois
-- Prouve qu'un élève ne lit pas les envois d'un autre, ne crée rien au nom
-- d'un autre, et ne peut pas modifier le statut de ses propres envois.
-- =============================================================================
begin;
create extension if not exists pgtap with schema extensions;
select plan(17);

-- Classe de test (un élève appartient toujours à une classe).
insert into public.classes (id, nom, annee_scolaire) values ('c1a55e00-0000-0000-0000-00000000000a', 'Classe de test 03', '2000-2001');

insert into auth.users (id, email, aud, role, raw_app_meta_data) values
  ('dddddddd-0000-0000-0000-000000000001', 'admin@test.local',   'authenticated', 'authenticated', '{"role":"admin"}'),
  ('11111111-0000-0000-0000-000000000001', 'parent1@test.local', 'authenticated', 'authenticated', '{"role":"parent"}'),
  ('22222222-0000-0000-0000-000000000002', 'parent2@test.local', 'authenticated', 'authenticated', '{"role":"parent"}');
insert into auth.users (id, email, aud, role, raw_app_meta_data) values
  ('aaaaaaaa-0000-0000-0000-00000000000a', 'eleve-a@eleves.hop.local', 'authenticated', 'authenticated',
   '{"role":"eleve","classe_id":"c1a55e00-0000-0000-0000-00000000000a","pseudo":"eleve-a","parent_id":"11111111-0000-0000-0000-000000000001"}'),
  ('bbbbbbbb-0000-0000-0000-00000000000b', 'eleve-b@eleves.hop.local', 'authenticated', 'authenticated',
   '{"role":"eleve","classe_id":"c1a55e00-0000-0000-0000-00000000000a","pseudo":"eleve-b","parent_id":"22222222-0000-0000-0000-000000000002"}');

-- Un envoi existant de B.
insert into public.envois (id, eleve_id, matiere, chapitre, texte) values
  ('e0000000-0000-0000-0000-00000000000b', 'bbbbbbbb-0000-0000-0000-00000000000b', 'Maths', 'Fractions', 'Mon cours');

-- Élève A -----------------------------------------------------------------------
set local role authenticated;
select set_config('request.jwt.claims',
  '{"sub":"aaaaaaaa-0000-0000-0000-00000000000a","role":"authenticated","app_metadata":{"role":"eleve"}}', true);

select is_empty($$ select 1 from public.envois $$, 'A ne lit pas les envois de B');

select lives_ok($$ insert into public.envois (id, matiere, chapitre, photos) values
  ('e0000000-0000-0000-0000-00000000000a', 'Physique-chimie', 'Vitesse',
   array['aaaaaaaa-0000-0000-0000-00000000000a/e0000000-0000-0000-0000-00000000000a/1.jpg']) $$,
  'A crée un envoi avec des photos dans son dossier');
select is((select statut::text from public.envois where id = 'e0000000-0000-0000-0000-00000000000a'), 'recu',
  'Le nouvel envoi est au statut « reçu »');

select throws_ok($$ insert into public.envois (eleve_id, matiere, chapitre, texte)
  values ('bbbbbbbb-0000-0000-0000-00000000000b', 'Maths', 'Faux', 'x') $$,
  '42501', null, 'A ne peut pas créer un envoi au nom de B');
select throws_ok($$ insert into public.envois (matiere, chapitre, texte, statut)
  values ('Maths', 'Triche', 'x', 'publie') $$,
  '42501', null, 'A ne peut pas créer un envoi déjà « publié »');
select throws_ok($$ insert into public.envois (matiere, chapitre, texte, message_admin)
  values ('Maths', 'Triche', 'x', 'validé') $$,
  '42501', null, 'A ne peut pas écrire de message admin');
select throws_ok($$ insert into public.envois (id, matiere, chapitre, photos) values
  ('e0000000-0000-0000-0000-0000000000a2', 'Maths', 'Triche',
   array['bbbbbbbb-0000-0000-0000-00000000000b/e0000000-0000-0000-0000-0000000000a2/1.jpg']) $$,
  '42501', null, 'A ne peut pas référencer des photos du dossier de B');

with u as (
  update public.envois set statut = 'publie' where id = 'e0000000-0000-0000-0000-00000000000a' returning 1
) select is(count(*)::int, 0, 'A ne peut pas changer le statut de son propre envoi') from u;
with u as (
  update public.envois set statut = 'refuse' where id = 'e0000000-0000-0000-0000-00000000000b' returning 1
) select is(count(*)::int, 0, 'A ne peut pas changer le statut de l''envoi de B') from u;
select throws_ok($$ update public.envois set eleve_id = 'bbbbbbbb-0000-0000-0000-00000000000b'
  where id = 'e0000000-0000-0000-0000-00000000000a' $$,
  '42501', null, 'A ne peut pas attribuer son envoi à B');
with d as (
  delete from public.envois where id = 'e0000000-0000-0000-0000-00000000000a' returning 1
) select is(count(*)::int, 0, 'A ne peut pas supprimer son envoi') from d;

-- Limite de 5 envois par semaine (A en a déjà 1).
insert into public.envois (matiere, chapitre, texte) values
  ('Maths', 'Chap 2', 'x'), ('Maths', 'Chap 3', 'x'), ('Maths', 'Chap 4', 'x'), ('Maths', 'Chap 5', 'x');
select throws_ok($$ insert into public.envois (matiere, chapitre, texte) values ('Maths', 'Chap 6', 'x') $$,
  '23514', 'Limite atteinte : 5 envois par semaine', 'Le 6e envoi de la semaine est refusé');

-- Parent 1 ----------------------------------------------------------------------
select set_config('request.jwt.claims',
  '{"sub":"11111111-0000-0000-0000-000000000001","role":"authenticated","app_metadata":{"role":"parent"}}', true);
select is((select count(*)::int from public.envois), 5, 'Le parent 1 lit les envois de son enfant, et seulement eux');
select throws_ok($$ insert into public.envois (eleve_id, matiere, chapitre, texte)
  values ('aaaaaaaa-0000-0000-0000-00000000000a', 'Maths', 'Parent', 'x') $$,
  '42501', null, 'Le parent ne peut pas créer d''envoi');

-- Admin -------------------------------------------------------------------------
select set_config('request.jwt.claims',
  '{"sub":"dddddddd-0000-0000-0000-000000000001","role":"authenticated","app_metadata":{"role":"admin"}}', true);
with u as (
  update public.envois set statut = 'publie' where id = 'e0000000-0000-0000-0000-00000000000a' returning publie_le
) select ok(bool_and(publie_le is not null), 'L''admin publie un envoi et publie_le est renseigné') from u;
select is((select count(*)::int from public.envois), 6, 'L''admin lit tous les envois');

-- Vérification finale côté serveur ---------------------------------------------
reset role;
select is((select statut::text from public.envois where id = 'e0000000-0000-0000-0000-00000000000b'), 'recu',
  'L''envoi de B est intact');

select * from finish();
rollback;
