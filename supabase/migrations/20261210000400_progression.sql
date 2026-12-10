-- =============================================================================
-- Hop · Migration 4 : progression par élève
-- -----------------------------------------------------------------------------
-- progression_cartes   : une ligne par carte mémoire et par élève (Leitner)
-- progression_couloirs : une ligne par couloir et par élève (scores)
-- La colonne maj sert à résoudre les conflits entre appareils :
-- la mise à jour la plus récente gagne, ligne par ligne.
-- =============================================================================

create table public.progression_cartes (
  eleve_id           uuid not null references public.profils (id) on delete cascade,
  contenu_id         uuid not null references public.contenus (id) on delete cascade,
  carte_id           text not null check (char_length(carte_id) between 1 and 64),
  boite              smallint not null check (boite between 1 and 5),
  prochaine_revision date not null,
  maj                timestamptz not null default now(),
  primary key (eleve_id, contenu_id, carte_id)
);

create table public.progression_couloirs (
  eleve_id        uuid not null references public.profils (id) on delete cascade,
  contenu_id      uuid not null references public.contenus (id) on delete cascade,
  couloir_id      text not null check (char_length(couloir_id) between 1 and 64),
  tentatives      integer not null default 0 check (tentatives >= 0),
  reussites       integer not null default 0 check (reussites between 0 and tentatives),
  meilleur_score  smallint not null default 0 check (meilleur_score between 0 and 100),
  -- Compteurs d'erreurs fréquentes : { "operation_inverse": 3, "unite": 1 }
  erreurs         jsonb not null default '{}'::jsonb check (jsonb_typeof(erreurs) = 'object'),
  dernier_passage timestamptz,
  maj             timestamptz not null default now(),
  primary key (eleve_id, contenu_id, couloir_id)
);

-- Index des clés étrangères (la clé primaire couvre déjà eleve_id).
create index progression_cartes_contenu_id_idx on public.progression_cartes (contenu_id);
create index progression_couloirs_contenu_id_idx on public.progression_couloirs (contenu_id);

-- -----------------------------------------------------------------------------
-- Règles d'accès
--   Élève  : lire et écrire la sienne (using ET with check)
--   Parent : lire celle de son enfant
--   Admin  : lire
-- Pas de suppression côté client : la suppression du compte s'en charge.
-- -----------------------------------------------------------------------------
alter table public.progression_cartes enable row level security;
alter table public.progression_couloirs enable row level security;

revoke all on public.progression_cartes, public.progression_couloirs from anon, authenticated;
grant select, insert, update on public.progression_cartes, public.progression_couloirs to authenticated;

-- progression_cartes ----------------------------------------------------------
create policy "progression_cartes : lire la sienne, celle de son enfant, ou tout pour l'admin"
  on public.progression_cartes
  for select
  to authenticated
  using (
    eleve_id = (select auth.uid())
    or (select prive.est_parent_de(eleve_id))
    or (select prive.est_admin())
  );

create policy "progression_cartes : l'élève crée la sienne"
  on public.progression_cartes
  for insert
  to authenticated
  with check (eleve_id = (select auth.uid()) and (select prive.est_eleve()));

create policy "progression_cartes : l'élève modifie la sienne"
  on public.progression_cartes
  for update
  to authenticated
  using (eleve_id = (select auth.uid()) and (select prive.est_eleve()))
  with check (eleve_id = (select auth.uid()) and (select prive.est_eleve()));

-- progression_couloirs --------------------------------------------------------
create policy "progression_couloirs : lire la sienne, celle de son enfant, ou tout pour l'admin"
  on public.progression_couloirs
  for select
  to authenticated
  using (
    eleve_id = (select auth.uid())
    or (select prive.est_parent_de(eleve_id))
    or (select prive.est_admin())
  );

create policy "progression_couloirs : l'élève crée la sienne"
  on public.progression_couloirs
  for insert
  to authenticated
  with check (eleve_id = (select auth.uid()) and (select prive.est_eleve()));

create policy "progression_couloirs : l'élève modifie la sienne"
  on public.progression_couloirs
  for update
  to authenticated
  using (eleve_id = (select auth.uid()) and (select prive.est_eleve()))
  with check (eleve_id = (select auth.uid()) and (select prive.est_eleve()));

-- -----------------------------------------------------------------------------
-- Synchronisation depuis le téléphone.
-- Reçoit { "cartes": [...], "couloirs": [...] } et applique chaque ligne
-- seulement si elle est plus récente que celle déjà en base.
-- security invoker : la RLS s'applique comme pour une requête directe.
-- L'élève est toujours l'appelant, jamais une valeur envoyée par le client.
-- Une date maj dans le futur est ramenée à maintenant, pour qu'un appareil
-- mal réglé ne gagne pas tous les conflits.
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
end;
$$;

revoke all on function public.sync_progression(jsonb) from public, anon;
grant execute on function public.sync_progression(jsonb) to authenticated;
