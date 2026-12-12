-- =============================================================================
-- Tests · notification de l'admin à chaque nouvel envoi
-- L'appel part par pg_net avec le secret du coffre ; l'élève n'a accès ni au
-- coffre ni à la fonction du déclencheur. (Le schéma net n'est pas exposé
-- par l'API : voir la migration.)
-- (Tout est annulé à la fin : aucune requête ne part réellement.)
-- =============================================================================
begin;
create extension if not exists pgtap with schema extensions;
select plan(8);

-- Classe de test (un élève appartient toujours à une classe).
insert into public.classes (id, nom, annee_scolaire) values ('c1a55e00-0000-0000-0000-00000000000a', 'Classe de test 06', '2000-2001');

select has_trigger('public', 'envois', 'envois_apres_creation', 'déclencheur après création d''un envoi');
select ok(not has_function_privilege('authenticated', 'prive.notifier_envoi()', 'execute'), 'un connecté ne peut pas appeler la fonction du déclencheur');
select ok(not has_table_privilege('authenticated', 'vault.decrypted_secrets', 'select'), 'un connecté ne lit pas le coffre');

insert into auth.users (id, email, aud, role, raw_app_meta_data) values
  ('11111111-0000-0000-0000-000000000001', 'parent1@test.local', 'authenticated', 'authenticated', '{"role":"parent"}');
insert into auth.users (id, email, aud, role, raw_app_meta_data) values
  ('aaaaaaaa-0000-0000-0000-00000000000a', 'eleve-a@eleves.hop.local', 'authenticated', 'authenticated',
   '{"role":"eleve","classe_id":"c1a55e00-0000-0000-0000-00000000000a","pseudo":"eleve-a","parent_id":"11111111-0000-0000-0000-000000000001"}');

-- Sans secrets dans le coffre : l'envoi fonctionne, aucune requête n'est créée.
delete from vault.secrets where name in ('hop_url_fonctions', 'hop_secret_notification');
create temporary table avant as select coalesce(max(id), 0) as id from net.http_request_queue;
grant select on avant to authenticated;

set local role authenticated;
select set_config('request.jwt.claims',
  '{"sub":"aaaaaaaa-0000-0000-0000-00000000000a","role":"authenticated","app_metadata":{"role":"eleve"}}', true);
select lives_ok($$ insert into public.envois (id, matiere, chapitre, texte)
  values ('e0000000-0000-0000-0000-000000000001', 'Maths', 'Fractions', 'Mon cours') $$,
  'sans configuration, l''envoi est quand même enregistré');
reset role;
select is((select count(*)::int from net.http_request_queue where id > (select id from avant)), 0, 'sans configuration, aucune requête');

-- Avec les secrets : une requête vers notifier-envoi, avec le secret, et seulement l'identifiant.
select vault.create_secret('http://exemple.test/functions/v1', 'hop_url_fonctions');
select vault.create_secret('secret-de-test', 'hop_secret_notification');
set local role authenticated;
insert into public.envois (id, matiere, chapitre, texte)
  values ('e0000000-0000-0000-0000-000000000002', 'Maths', 'Décimaux', 'Mon cours');
reset role;

select is((select url from net.http_request_queue where id > (select id from avant)),
  'http://exemple.test/functions/v1/notifier-envoi', 'requête vers notifier-envoi');
select is((select headers->>'x-hop-secret' from net.http_request_queue where id > (select id from avant)),
  'secret-de-test', 'le secret partagé est joint');
select is((select convert_from(body, 'utf8')::jsonb from net.http_request_queue where id > (select id from avant)),
  '{"envoi_id": "e0000000-0000-0000-0000-000000000002"}'::jsonb, 'seul l''identifiant de l''envoi est transmis');

select * from finish();
rollback;
