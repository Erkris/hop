-- =============================================================================
-- Hop · Migration : record de bonnes réponses d'affilée par couloir
-- -----------------------------------------------------------------------------
-- Trophée « Série de 10 réponses » (écran Moi) : la meilleure série de bonnes
-- réponses d'affilée dans une séance, gardée par couloir comme le meilleur
-- score. Comme lui, elle ne redescend jamais (remise à zéro d'un couloir
-- rejoué, appareil plus ancien).
-- Le trophée « 100 % au bilan » n'a pas besoin de colonne : le score de la
-- séance au bilan est rangé dans meilleur_score de la ligne du couloir bilan.
-- =============================================================================

alter table public.progression_couloirs
  add column meilleure_serie integer not null default 0 check (meilleure_serie between 0 and 10000);

comment on column public.progression_couloirs.meilleure_serie is
  'Plus longue série de bonnes réponses d''affilée dans une séance (record, ne redescend jamais).';

-- sync_progression : reprise de la migration jours_actifs, avec meilleure_serie
-- (absente d'un lot envoyé par une ancienne version de l'appli : 0).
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
    (eleve_id, contenu_id, couloir_id, tentatives, reussites, meilleur_score, meilleure_serie, erreurs, dernier_passage, maj)
  select moi, c.contenu_id, c.couloir_id, c.tentatives, c.reussites, c.meilleur_score,
         coalesce(c.meilleure_serie, 0), coalesce(c.erreurs, '{}'::jsonb), c.dernier_passage, least(c.maj, now())
  from jsonb_to_recordset(coalesce(lot -> 'couloirs', '[]'::jsonb))
    as c(contenu_id uuid, couloir_id text, tentatives integer, reussites integer,
         meilleur_score smallint, meilleure_serie integer, erreurs jsonb, dernier_passage timestamptz, maj timestamptz)
  on conflict (eleve_id, contenu_id, couloir_id) do update set
    tentatives      = excluded.tentatives,
    reussites       = excluded.reussites,
    -- Les records ne redescendent jamais, même si l'autre appareil est plus récent.
    meilleur_score  = greatest(t.meilleur_score, excluded.meilleur_score),
    meilleure_serie = greatest(t.meilleure_serie, excluded.meilleure_serie),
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
