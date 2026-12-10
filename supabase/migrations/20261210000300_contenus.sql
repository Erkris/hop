-- =============================================================================
-- Hop · Migration 3 : contenus (un chapitre de cours au format JSON)
-- =============================================================================

create table public.contenus (
  id        uuid primary key default gen_random_uuid(),
  niveau    text not null check (niveau ~ '^[a-z0-9]{1,10}$'),
  matiere   text not null check (char_length(matiere) between 1 and 60),
  chapitre  text not null check (char_length(chapitre) between 1 and 120),
  titre     text not null check (char_length(titre) between 1 and 200),
  version   integer not null default 1 check (version >= 1),
  -- Le JSON complet ; sa validation détaillée est faite à l'import (admin).
  donnees   jsonb not null
            check (jsonb_typeof(donnees) = 'object'
                   and jsonb_typeof(donnees -> 'couloirs') = 'array'),
  publie    boolean not null default false,
  maj       timestamptz not null default now(),
  constraint contenus_chapitre_unique unique (niveau, matiere, chapitre)
);

comment on table public.contenus is 'Un chapitre de cours au format JSON (voir docs/cahier-des-charges.md).';

-- Date de mise à jour tenue par le serveur.
create or replace function prive.toucher_maj()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.maj := now();
  return new;
end;
$$;

create trigger contenus_maj
  before update on public.contenus
  for each row execute function prive.toucher_maj();

-- -----------------------------------------------------------------------------
-- Règles d'accès
--   Élève, parent : lire les contenus publiés
--   Admin         : tout, publier
-- -----------------------------------------------------------------------------
alter table public.contenus enable row level security;

revoke all on public.contenus from anon, authenticated;
grant select, insert, update, delete on public.contenus to authenticated;

create policy "contenus : lire les publiés, ou tout pour l'admin"
  on public.contenus
  for select
  to authenticated
  using (publie or (select prive.est_admin()));

create policy "contenus : l'admin crée"
  on public.contenus
  for insert
  to authenticated
  with check ((select prive.est_admin()));

create policy "contenus : l'admin modifie et publie"
  on public.contenus
  for update
  to authenticated
  using ((select prive.est_admin()))
  with check ((select prive.est_admin()));

create policy "contenus : l'admin supprime"
  on public.contenus
  for delete
  to authenticated
  using ((select prive.est_admin()));
