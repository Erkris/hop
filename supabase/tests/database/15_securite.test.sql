-- =============================================================================
-- Tests · renforcements de sécurité (20261226000200_securite.sql)
-- =============================================================================
begin;
create extension if not exists pgtap with schema extensions;
select plan(13);

insert into public.classes (id, nom, annee_scolaire) values ('c1a55e00-0000-0000-0000-00000000000a', 'Classe de test 15', '2000-2001');
insert into public.contenus (id, niveau, matiere, chapitre, titre, donnees) values
  ('c0000000-0000-0000-0000-000000000015', '6e', 'Test', 'Sécurité 15', 'Test', '{"couloirs":[]}');
insert into auth.users (id, email, aud, role, raw_app_meta_data) values
  ('11111111-0000-0000-0000-000000000001', 'parent1@test.local', 'authenticated', 'authenticated', '{"role":"parent"}');
insert into auth.users (id, email, aud, role, raw_app_meta_data) values
  ('aaaaaaaa-0000-0000-0000-00000000000a', 'eleve-a@eleves.hop.local', 'authenticated', 'authenticated',
   '{"role":"eleve","classe_id":"c1a55e00-0000-0000-0000-00000000000a","pseudo":"eleve-a","parent_id":"11111111-0000-0000-0000-000000000001"}'),
  ('bbbbbbbb-0000-0000-0000-00000000000b', 'eleve-b@eleves.hop.local', 'authenticated', 'authenticated',
   '{"role":"eleve","classe_id":"c1a55e00-0000-0000-0000-00000000000a","pseudo":"eleve-b","parent_id":"11111111-0000-0000-0000-000000000001"}');

-- 99 photos récentes et 50 anciennes pour A.
insert into storage.objects (bucket_id, name, created_at)
select 'envois', 'aaaaaaaa-0000-0000-0000-00000000000a/' || gen_random_uuid() || '/1.jpg', now() - interval '1 day' from generate_series(1, 99);
insert into storage.objects (bucket_id, name, created_at)
select 'envois', 'aaaaaaaa-0000-0000-0000-00000000000a/' || gen_random_uuid() || '/1.jpg', now() - interval '8 days' from generate_series(1, 50);

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"aaaaaaaa-0000-0000-0000-00000000000a","role":"authenticated","app_metadata":{"role":"eleve"}}', true);
select lives_ok($$ insert into storage.objects (bucket_id, name) values ('envois', 'aaaaaaaa-0000-0000-0000-00000000000a/e0000000-0000-0000-0000-00000000000a/1.jpg') $$,
  'la 100e photo de la semaine passe (les anciennes ne comptent pas)');
select throws_ok($$ insert into storage.objects (bucket_id, name) values ('envois', 'aaaaaaaa-0000-0000-0000-00000000000a/e0000000-0000-0000-0000-00000000000a/2.jpg') $$,
  '42501', null, 'la 101e est refusée');
select is_empty($$ select 1 from storage.objects where bucket_id = 'envois' $$, 'l''élève ne lit toujours pas le stockage');

select lives_ok($$ select public.sync_progression('{"couloirs":[{"contenu_id":"c0000000-0000-0000-0000-000000000015","couloir_id":"x","tentatives":1,"reussites":0,"meilleur_score":0,"erreurs":{"unites":3},"maj":"2026-01-02T00:00:00Z"}]}') $$,
  'une progression normale passe');
select throws_ok($$ insert into public.progression_couloirs (eleve_id, contenu_id, couloir_id, erreurs)
  values ('aaaaaaaa-0000-0000-0000-00000000000a', 'c0000000-0000-0000-0000-000000000015', 'y', jsonb_build_object('a', repeat('x', 20001))) $$,
  '23514', null, 'un détail d''erreurs démesuré est refusé');

select set_config('request.jwt.claims', '{"sub":"bbbbbbbb-0000-0000-0000-00000000000b","role":"authenticated","app_metadata":{"role":"eleve"}}', true);
select lives_ok($$ insert into storage.objects (bucket_id, name) values ('envois', 'bbbbbbbb-0000-0000-0000-00000000000b/e0000000-0000-0000-0000-00000000000b/1.jpg') $$,
  'la limite de A ne bloque pas B');
reset role;

-- Droits
create table public.essai_securite (id int);
select ok(not has_table_privilege('authenticated', 'public.essai_securite', 'select, insert, update, delete, truncate'), 'nouvelle table : rien pour les connectés');
select ok(not has_table_privilege('anon', 'public.essai_securite', 'select, insert, update, delete, truncate'), 'nouvelle table : rien pour les visiteurs');
select ok(not has_function_privilege('authenticated', f, 'execute'), f || ' : pas exécutable par les connectés')
from unnest(array['prive.toucher_maj()', 'prive.verifier_parent()', 'prive.avant_maj_envoi()', 'prive.depense_ia_mois()']) as f;
select ok(not has_function_privilege('anon', 'prive.peut_deposer_photo()', 'execute'), 'peut_deposer_photo : pas pour les visiteurs');

select * from finish();
rollback;
