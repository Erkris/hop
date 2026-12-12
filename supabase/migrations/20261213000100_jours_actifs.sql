-- =============================================================================
-- Hop · Migration : jours d'activité des élèves (série de jours)
-- -----------------------------------------------------------------------------
-- Une ligne par élève et par jour où il a terminé au moins un couloir ou une
-- session de cartes. Sert à la série de jours (« 4 jours ») et aux 7 pastilles
-- de la semaine de l'accueil (calculs dans js/progression/serie.js).
-- La date est celle du téléphone de l'élève (jour local, pas UTC).
-- =============================================================================

create table public.jours_actifs (
  eleve_id uuid not null references public.profils (id) on delete cascade,
  jour     date not null
    -- Pas de date fantaisiste : un jour de décalage toléré (fuseaux horaires).
    check (jour >= date '2026-01-01' and jour <= current_date + 1),
  primary key (eleve_id, jour)
);

-- -----------------------------------------------------------------------------
-- Règles d'accès
--   Élève  : lire et créer les siens
--   Parent : lire ceux de son enfant
--   Admin  : lire
-- Ni modification ni suppression côté client : la suppression du compte s'en charge.
-- -----------------------------------------------------------------------------
alter table public.jours_actifs enable row level security;

revoke all on public.jours_actifs from anon, authenticated;
grant select, insert on public.jours_actifs to authenticated;
grant select, insert, update, delete on public.jours_actifs to service_role;

create policy "jours_actifs : lire les siens, ceux de son enfant, ou tout pour l'admin"
  on public.jours_actifs
  for select
  to authenticated
  using (
    eleve_id = (select auth.uid())
    or (select prive.est_parent_de(eleve_id))
    or (select prive.est_admin())
  );

create policy "jours_actifs : l'élève crée les siens"
  on public.jours_actifs
  for insert
  to authenticated
  with check (eleve_id = (select auth.uid()) and (select prive.est_eleve()));

-- -----------------------------------------------------------------------------
-- sync_progression accepte aussi { "jours": ["2026-12-12", ...] }.
-- Un jour déjà connu est ignoré ; un jour hors limites est écarté (pas d'erreur
-- qui bloquerait l'envoi du reste de la progression).
-- -----------------------------------------------------------------------------
create or replace function public.sync_progression(lot jsonb)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
declare
  moi uuid := (select auth.uid());
begin
  if moi is null or not (select prive.est_eleve()) then
    raise exception 'Réservé aux élèves connectés' using errcode = '42501';
  end if;

  insert into public.progression_cartes as t
    (eleve_id, contenu_id, carte_id, boite, prochaine_revision, maj)
  select moi, c.contenu_id, c.carte_id, c.boite, c.prochaine_revision, least(c.maj, now())
  from jsonb_to_recordset(coalesce(lot -> 'cartes', '[]'::jsonb))
    as c(contenu_id uuid, carte_id text, boite smallint, prochaine_revision date, maj timestamptz)
  on conflict (eleve_id, contenu_id, carte_id) do update set
    boite              = excluded.boite,
    prochaine_revision = excluded.prochaine_revision,
    maj                = excluded.maj
  where excluded.maj > t.maj;

  insert into public.progression_couloirs as t
    (eleve_id, contenu_id, couloir_id, tentatives, reussites, meilleur_score, erreurs, dernier_passage, maj)
  select moi, c.contenu_id, c.couloir_id, c.tentatives, c.reussites, c.meilleur_score,
         coalesce(c.erreurs, '{}'::jsonb), c.dernier_passage, least(c.maj, now())
  from jsonb_to_recordset(coalesce(lot -> 'couloirs', '[]'::jsonb))
    as c(contenu_id uuid, couloir_id text, tentatives integer, reussites integer,
         meilleur_score smallint, erreurs jsonb, dernier_passage timestamptz, maj timestamptz)
  on conflict (eleve_id, contenu_id, couloir_id) do update set
    tentatives      = excluded.tentatives,
    reussites       = excluded.reussites,
    -- Le meilleur score ne redescend jamais, même si l'autre appareil est plus récent.
    meilleur_score  = greatest(t.meilleur_score, excluded.meilleur_score),
    erreurs         = excluded.erreurs,
    dernier_passage = excluded.dernier_passage,
    maj             = excluded.maj
  where excluded.maj > t.maj;

  insert into public.jours_actifs (eleve_id, jour)
  select distinct moi, j.jour::date
  from jsonb_array_elements_text(coalesce(lot -> 'jours', '[]'::jsonb)) as j(jour)
  where j.jour ~ '^\d{4}-\d{2}-\d{2}$'
    and j.jour::date between date '2026-01-01' and current_date + 1
  on conflict (eleve_id, jour) do nothing;
end;
$$;

revoke all on function public.sync_progression(jsonb) from public, anon;
grant execute on function public.sync_progression(jsonb) to authenticated;
