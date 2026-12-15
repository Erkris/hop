-- =============================================================================
-- Tests · réglages IA, prix des modèles, journal des appels, budget
-- Seul l'admin lit et écrit reglages_ia, prix_modeles et appels_ia ; élève,
-- parent et anonyme ne voient rien. La réservation de budget n'est permise
-- qu'à la clé secret et refuse un appel qui dépasserait le budget du mois.
-- =============================================================================
begin;
create extension if not exists pgtap with schema extensions;
select plan(22);

insert into public.classes (id, nom, annee_scolaire) values ('c1a55e00-0000-0000-0000-00000000012a', 'Classe de test 12', '2000-2001');
insert into auth.users (id, email, aud, role, raw_app_meta_data) values
  ('dddddddd-0000-0000-0000-000000000012', 'admin12@test.local', 'authenticated', 'authenticated', '{"role":"admin"}'),
  ('11111111-0000-0000-0000-000000000112', 'parent12@test.local', 'authenticated', 'authenticated', '{"role":"parent"}');
insert into auth.users (id, email, aud, role, raw_app_meta_data) values
  ('aaaaaaaa-0000-0000-0000-00000000012a', 'eleve-12a@eleves.hop.local', 'authenticated', 'authenticated',
   '{"role":"eleve","classe_id":"c1a55e00-0000-0000-0000-00000000012a","pseudo":"eleve-12a","parent_id":"11111111-0000-0000-0000-000000000112"}');

-- Journal : un appel fini ce mois-ci (2 €), un d'un mois précédent (ignoré),
-- une réservation en cours récente (1 €) et une abandonnée depuis une heure (ignorée).
delete from public.appels_ia;
update public.reglages_ia set budget_mensuel_eur = 5;
insert into public.appels_ia (type, modele_demande, reserve_eur, cout_estime_eur, statut, cree_le) values
  ('plan', 'claude-opus-5-5', 3, 2, 'ok', now()),
  ('plan', 'claude-opus-5-5', 3, 50, 'ok', now() - interval '40 days'),
  ('couloir', 'claude-opus-5-5', 1, null, 'en_cours', now()),
  ('couloir', 'claude-opus-5-5', 9, null, 'en_cours', now() - interval '1 hour');

select is(prive.depense_ia_mois(), 3::numeric, 'Dépense du mois : appels finis + réservations récentes');

-- --- Réservation (clé secret) ------------------------------------------------------
set local role service_role;
select lives_ok($$ select public.reserver_appel_ia('couloir', 'claude-opus-5-5', 1.5) $$, 'Réservation dans le budget acceptée');
select throws_ok($$ select public.reserver_appel_ia('couloir', 'claude-opus-5-5', 1) $$, 'P0001', null,
  'Réservation au-delà du budget refusée (3 + 1,5 + 1 > 5)');
select is((select count(*)::int from public.appels_ia where statut = 'en_cours' and cree_le > now() - interval '15 minutes'), 2,
  'La réservation refusée n''est pas inscrite au journal');
reset role;

-- --- Élève ---------------------------------------------------------------------------
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"aaaaaaaa-0000-0000-0000-00000000012a","role":"authenticated","app_metadata":{"role":"eleve"}}', true);
select is((select count(*)::int from public.reglages_ia), 0, 'L''élève ne voit pas les réglages');
select is((select count(*)::int from public.prix_modeles), 0, 'L''élève ne voit pas les prix');
select is((select count(*)::int from public.appels_ia), 0, 'L''élève ne voit pas le journal');
select throws_ok($$ select public.reserver_appel_ia('plan', 'claude-opus-5-5', 0) $$, '42501', null, 'L''élève ne peut pas réserver');
select throws_ok($$ select * from public.budget_ia() $$, '42501', null, 'L''élève ne lit pas le budget');
update public.reglages_ia set budget_mensuel_eur = 999;
select throws_ok($$ insert into public.prix_modeles (modele, nom, prix_entree_usd, prix_sortie_usd, prix_cache_ecriture_usd, prix_cache_lecture_usd)
  values ('pirate', 'Pirate', 0, 0, 0, 0) $$, '42501', null, 'L''élève ne peut pas ajouter de prix');

-- --- Parent ----------------------------------------------------------------------------
select set_config('request.jwt.claims', '{"sub":"11111111-0000-0000-0000-000000000112","role":"authenticated","app_metadata":{"role":"parent"}}', true);
select is((select count(*)::int from public.reglages_ia), 0, 'Le parent ne voit pas les réglages');
select is((select count(*)::int from public.appels_ia), 0, 'Le parent ne voit pas le journal');
update public.reglages_ia set budget_mensuel_eur = 999;

-- --- Anonyme ----------------------------------------------------------------------------
set local role anon;
select throws_ok($$ select * from public.reglages_ia $$, '42501', null, 'Anonyme : pas d''accès aux réglages');
select throws_ok($$ select * from public.appels_ia $$, '42501', null, 'Anonyme : pas d''accès au journal');

-- --- Admin --------------------------------------------------------------------------------
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"dddddddd-0000-0000-0000-000000000012","role":"authenticated","app_metadata":{"role":"admin"}}', true);
select is((select budget_mensuel_eur from public.reglages_ia), 5.00::numeric, 'Ni l''élève ni le parent n''ont changé le budget');
select is((select count(*)::int from public.prix_modeles), 3, 'L''admin voit les prix');
select results_eq($$ select budget_eur, depense_eur from public.budget_ia() $$, $$ values (5.00::numeric, 4.5000::numeric) $$,
  'L''admin lit budget et dépense du mois');
select lives_ok($$ update public.reglages_ia set budget_mensuel_eur = 20, modele_verification = 'claude-sonnet-5-5', effort_creation = 'xhigh' $$,
  'L''admin modifie les réglages');
select throws_ok($$ update public.reglages_ia set effort_creation = 'enorme' $$, '23514', null, 'Effort inconnu refusé');
select throws_ok($$ update public.reglages_ia set modele_creation = 'modele-absent' $$, '23503', null, 'Modèle absent de la table des prix refusé');
select lives_ok($$ update public.prix_modeles set prix_sortie_usd = 21 where modele = 'claude-opus-5-5' $$, 'L''admin modifie un prix');
select throws_ok($$ insert into public.appels_ia (type, modele_demande) values ('plan', 'x') $$, '42501', null,
  'Même l''admin n''écrit pas le journal à la main (fonctions serveur seulement)');

select * from finish();
rollback;
