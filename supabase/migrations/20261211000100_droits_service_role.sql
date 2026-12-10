-- =============================================================================
-- Hop · Migration 7 : droits explicites du rôle service_role
-- -----------------------------------------------------------------------------
-- Les projets Supabase récents n'accordent plus automatiquement les droits de
-- lecture et d'écriture sur les nouvelles tables (alors que la pile locale de
-- la CLI le fait encore). service_role est utilisé uniquement côté serveur
-- (Edge Functions, outil admin), avec la clé secret ; il contourne la RLS.
-- On écrit ces droits noir sur blanc pour que local et production soient
-- identiques.
-- =============================================================================

grant select, insert, update, delete on
  public.profils,
  public.contenus,
  public.progression_cartes,
  public.progression_couloirs,
  public.envois
to service_role;

-- Les visiteurs non connectés n'ont toujours aucun droit (rappel explicite).
revoke all on
  public.profils,
  public.contenus,
  public.progression_cartes,
  public.progression_couloirs,
  public.envois
from anon;
