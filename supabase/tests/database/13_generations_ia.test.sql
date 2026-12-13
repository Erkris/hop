-- =============================================================================
-- Tests · générations IA et stockage photos-ia : admin seulement
-- =============================================================================
begin;
create extension if not exists pgtap with schema extensions;
select plan(12);

insert into public.classes (id, nom, annee_scolaire) values ('c1a55e00-0000-0000-0000-00000000013a', 'Classe de test 13', '2000-2001');
insert into auth.users (id, email, aud, role, raw_app_meta_data) values
  ('dddddddd-0000-0000-0000-000000000013', 'admin13@test.local', 'authenticated', 'authenticated', '{"role":"admin"}'),
  ('11111111-0000-0000-0000-000000000113', 'parent13@test.local', 'authenticated', 'authenticated', '{"role":"parent"}');
insert into auth.users (id, email, aud, role, raw_app_meta_data) values
  ('aaaaaaaa-0000-0000-0000-00000000013a', 'eleve-13a@eleves.hop.local', 'authenticated', 'authenticated',
   '{"role":"eleve","classe_id":"c1a55e00-0000-0000-0000-00000000013a","pseudo":"eleve-13a","parent_id":"11111111-0000-0000-0000-000000000113"}');
insert into public.generations (id, matiere, chapitre, texte)
  values ('9e000000-0000-0000-0000-000000000013', 'SVT', 'Test génération', 'Cours de test');

select throws_ok($$ insert into public.generations (matiere, chapitre) values ('SVT', 'Rien') $$, '23514', null,
  'Une génération sans photo ni texte est refusée');

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"aaaaaaaa-0000-0000-0000-00000000013a","role":"authenticated","app_metadata":{"role":"eleve"}}', true);
select is((select count(*)::int from public.generations), 0, 'L''élève ne voit pas les générations');
update public.generations set statut = 'abandonnee';
select is((select count(*)::int from storage.objects where bucket_id = 'photos-ia'), 0, 'L''élève ne voit pas les photos IA');
select throws_ok($$ insert into storage.objects (bucket_id, name) values ('photos-ia', '9e000000-0000-0000-0000-000000000013/1.jpg') $$,
  '42501', null, 'L''élève ne dépose pas de photo IA');

select set_config('request.jwt.claims', '{"sub":"11111111-0000-0000-0000-000000000113","role":"authenticated","app_metadata":{"role":"parent"}}', true);
select is((select count(*)::int from public.generations), 0, 'Le parent ne voit pas les générations');

set local role anon;
select throws_ok($$ select * from public.generations $$, '42501', null, 'Anonyme : aucun accès');

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"dddddddd-0000-0000-0000-000000000013","role":"authenticated","app_metadata":{"role":"admin"}}', true);
select is((select statut from public.generations), 'en_cours', 'Ni l''élève ni le parent n''ont changé la génération');
select lives_ok($$ update public.generations set brouillon = '{"couloirs":[]}', statut = 'abandonnee' $$, 'L''admin modifie le brouillon et le statut');
select throws_ok($$ update public.generations set plan = '{}' $$, '42501', null, 'L''admin ne modifie pas le plan à la main (fonction serveur)');
select throws_ok($$ insert into public.generations (matiere, chapitre, texte) values ('SVT', 'x', 'y') $$, '42501', null,
  'L''admin ne crée pas de génération à la main (fonction serveur)');
select lives_ok($$ insert into storage.objects (bucket_id, name) values ('photos-ia', '9e000000-0000-0000-0000-000000000013/1.jpg') $$,
  'L''admin dépose une photo IA');
select throws_ok($$ insert into storage.objects (bucket_id, name) values ('photos-ia', 'ailleurs/1.png') $$, '42501', null,
  'Chemin de photo IA invalide refusé');

select * from finish();
rollback;
