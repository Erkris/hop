-- =============================================================================
-- Tests · nettoyage des photos 30 jours après publication
-- Tâche pg_cron, colonne photos_supprimees_le tenue par le serveur, droits.
-- (Tout est annulé à la fin.)
-- =============================================================================
begin;
create extension if not exists pgtap with schema extensions;
select plan(9);

-- Classe de test (un élève appartient toujours à une classe).
insert into public.classes (id, nom, annee_scolaire) values ('c1a55e00-0000-0000-0000-00000000000a', 'Classe de test 07', '2000-2001');

select has_column('public', 'envois', 'photos_supprimees_le', 'date de suppression des photos');
select is((select schedule from cron.job where jobname = 'hop-nettoyer-photos'), '17 3 * * *', 'tâche planifiée chaque nuit à 3 h 17');
select is((select command from cron.job where jobname = 'hop-nettoyer-photos'), 'select prive.lancer_nettoyage_photos()', 'la tâche appelle la fonction de lancement');
select ok(not has_function_privilege('authenticated', 'prive.lancer_nettoyage_photos()', 'execute'), 'un connecté ne lance pas le nettoyage');
select ok(not has_column_privilege('authenticated', 'public.envois', 'photos_supprimees_le', 'update'), 'la date de nettoyage n''est pas modifiable par l''API');
select ok(not has_column_privilege('authenticated', 'public.envois', 'photos', 'update'), 'la liste de photos n''est pas modifiable par l''API');

insert into auth.users (id, email, aud, role, raw_app_meta_data) values
  ('11111111-0000-0000-0000-000000000001', 'parent1@test.local', 'authenticated', 'authenticated', '{"role":"parent"}');
insert into auth.users (id, email, aud, role, raw_app_meta_data) values
  ('aaaaaaaa-0000-0000-0000-00000000000a', 'eleve-a@eleves.hop.local', 'authenticated', 'authenticated',
   '{"role":"eleve","classe_id":"c1a55e00-0000-0000-0000-00000000000a","pseudo":"eleve-a","parent_id":"11111111-0000-0000-0000-000000000001"}');
delete from vault.secrets where name in ('hop_url_fonctions', 'hop_secret_notification');

set local role authenticated;
select set_config('request.jwt.claims',
  '{"sub":"aaaaaaaa-0000-0000-0000-00000000000a","role":"authenticated","app_metadata":{"role":"eleve"}}', true);
select throws_ok($$ insert into public.envois (matiere, chapitre, photos_supprimees_le) values ('SVT', 'Vide', now()) $$,
  '23514', null, 'un élève ne crée pas d''envoi vide grâce à la date de nettoyage');
reset role;

-- Côté serveur (rôle de la fonction) : un envoi nettoyé garde sa ligne, sans photo.
insert into public.envois (id, eleve_id, matiere, chapitre, photos)
  values ('eeeeeeee-0000-0000-0000-00000000000e', 'aaaaaaaa-0000-0000-0000-00000000000a', 'SVT', 'La fleur',
          array['aaaaaaaa-0000-0000-0000-00000000000a/eeeeeeee-0000-0000-0000-00000000000e/1.jpg']);
update public.envois set statut = 'publie' where id = 'eeeeeeee-0000-0000-0000-00000000000e';
select lives_ok($$ update public.envois set photos = '{}', photos_supprimees_le = now() where id = 'eeeeeeee-0000-0000-0000-00000000000e' $$,
  'un envoi nettoyé peut n''avoir ni texte ni photo');
select isnt((select publie_le from public.envois where id = 'eeeeeeee-0000-0000-0000-00000000000e'), null, 'la date de publication reste');

select * from finish();
rollback;
