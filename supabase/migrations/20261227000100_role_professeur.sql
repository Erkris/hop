-- =============================================================================
-- Hop · nouveau rôle : professeur
-- Dans sa propre migration : une valeur ajoutée à un type énuméré ne peut pas
-- servir dans la même transaction.
-- =============================================================================
alter type public.role_utilisateur add value if not exists 'professeur';
