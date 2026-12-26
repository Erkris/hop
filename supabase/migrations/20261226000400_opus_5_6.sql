-- =============================================================================
-- Hop · création par IA avec Claude Opus 5.6 (mêmes prix qu'Opus 5.5)
-- Les réglages ne changent que s'ils étaient encore sur Opus 5.5 : un choix
-- fait dans Réglages IA est respecté. Opus 5.5 reste proposé.
-- =============================================================================
insert into public.prix_modeles (modele, nom, prix_entree_usd, prix_sortie_usd, prix_cache_ecriture_usd, prix_cache_lecture_usd, ordre) values
  ('claude-opus-5-6', 'Claude Opus 5.6', 4.00, 20.00, 5.00, 0.20, 5)
on conflict (modele) do nothing;

update public.reglages_ia set modele_creation = 'claude-opus-5-6' where modele_creation = 'claude-opus-5-5';
update public.reglages_ia set modele_verification = 'claude-opus-5-6' where modele_verification = 'claude-opus-5-5';
