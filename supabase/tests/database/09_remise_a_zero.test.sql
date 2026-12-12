-- =============================================================================
-- Tests · rejouer un couloir terminé (remise à zéro)
-- L'appli remet à zéro tentatives, réussites et erreurs d'un couloir rejoué,
-- garde son meilleur score et date la ligne de maintenant : sync_progression
-- doit l'accepter (la ligne du serveur est plus ancienne), sans jamais faire
-- baisser le meilleur score ; une ligne plus ancienne que le serveur est ignorée.
-- =============================================================================
begin;
create extension if not exists pgtap with schema extensions;
select plan(8);

-- Classe de test (un élève appartient toujours à une classe).
insert into public.classes (id, nom, annee_scolaire) values ('c1a55e00-0000-0000-0000-00000000000a', 'Classe de test 09', '2000-2001');

insert into auth.users (id, email, aud, role, raw_app_meta_data) values
  ('11111111-0000-0000-0000-000000000001', 'parent1@test.local', 'authenticated', 'authenticated', '{"role":"parent"}');
insert into auth.users (id, email, aud, role, raw_app_meta_data) values
  ('aaaaaaaa-0000-0000-0000-00000000000a', 'eleve-a@eleves.hop.local', 'authenticated', 'authenticated',
   '{"role":"eleve","classe_id":"c1a55e00-0000-0000-0000-00000000000a","pseudo":"eleve-a","parent_id":"11111111-0000-0000-0000-000000000001"}');
insert into public.contenus (id, niveau, matiere, chapitre, titre, donnees, publie) values
  ('c0000000-0000-0000-0000-000000000001', '6e', 'Physique-chimie', 'Test remise à zéro', 'Test remise à zéro', '{"couloirs":[]}', true);

-- Couloir terminé sur le serveur, il y a une heure : 10 réponses, 8 justes, record 80 %.
insert into public.progression_couloirs (eleve_id, contenu_id, couloir_id, tentatives, reussites, meilleur_score, erreurs, dernier_passage, maj)
values ('aaaaaaaa-0000-0000-0000-00000000000a', 'c0000000-0000-0000-0000-000000000001', 'qcm', 10, 8, 80,
        '{"unite": 2}', now() - interval '1 hour', now() - interval '1 hour');

set local role authenticated;
select set_config('request.jwt.claims',
  '{"sub":"aaaaaaaa-0000-0000-0000-00000000000a","role":"authenticated","app_metadata":{"role":"eleve"}}', true);

-- Remise à zéro envoyée par l'appli (maj plus récente que celle du serveur).
-- Dans une transaction, now() ne bouge pas : les maj sont datées dans le passé.
select lives_ok($$ select public.sync_progression(jsonb_build_object('couloirs', jsonb_build_array(jsonb_build_object(
  'contenu_id', 'c0000000-0000-0000-0000-000000000001', 'couloir_id', 'qcm',
  'tentatives', 0, 'reussites', 0, 'meilleur_score', 80, 'erreurs', '{}'::jsonb,
  'dernier_passage', now() - interval '1 hour', 'maj', now() - interval '30 minutes')))) $$,
  'La remise à zéro est acceptée');
select results_eq($$ select tentatives, reussites, meilleur_score::int, erreurs from public.progression_couloirs where couloir_id = 'qcm' $$,
  $$ values (0, 0, 80, '{}'::jsonb) $$,
  'Tentatives, réussites et erreurs à zéro, meilleur score gardé');

-- Une séance plus faible ensuite (40 %) : le meilleur score ne baisse pas,
-- même si l'appli envoyait une valeur plus basse.
select lives_ok($$ select public.sync_progression(jsonb_build_object('couloirs', jsonb_build_array(jsonb_build_object(
  'contenu_id', 'c0000000-0000-0000-0000-000000000001', 'couloir_id', 'qcm',
  'tentatives', 5, 'reussites', 2, 'meilleur_score', 40, 'erreurs', '{}'::jsonb,
  'dernier_passage', now() - interval '10 minutes', 'maj', now() - interval '10 minutes')))) $$,
  'La séance suivante est acceptée');
select is((select meilleur_score::int from public.progression_couloirs where couloir_id = 'qcm'), 80,
  'Le meilleur score ne baisse jamais');
select is((select tentatives from public.progression_couloirs where couloir_id = 'qcm'), 5,
  'Les tentatives sont celles de la nouvelle séance');

-- Une ligne plus ancienne (autre appareil resté hors ligne) n'écrase pas la remise à zéro.
select lives_ok($$ select public.sync_progression(jsonb_build_object('couloirs', jsonb_build_array(jsonb_build_object(
  'contenu_id', 'c0000000-0000-0000-0000-000000000001', 'couloir_id', 'qcm',
  'tentatives', 12, 'reussites', 9, 'meilleur_score', 90, 'erreurs', '{"unite": 3}'::jsonb,
  'dernier_passage', now() - interval '2 hours', 'maj', now() - interval '2 hours')))) $$,
  'Une ligne plus ancienne est tolérée');
select is((select tentatives from public.progression_couloirs where couloir_id = 'qcm'), 5,
  'La ligne plus ancienne n''écrase pas la séance récente');
select is((select meilleur_score::int from public.progression_couloirs where couloir_id = 'qcm'), 80,
  'La ligne plus ancienne est ignorée en entier');

select * from finish();
rollback;
