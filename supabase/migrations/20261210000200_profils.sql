-- =============================================================================
-- Hop · Migration 2 : profils
-- -----------------------------------------------------------------------------
-- Un profil par compte. app_metadata reste la seule source de vérité : le
-- profil est créé et mis à jour par un déclencheur sur auth.users, lui-même
-- alimenté uniquement par les Edge Functions (clé secret). Aucun client ne
-- peut écrire dans cette table.
-- Données minimales (RGPD) : pseudo et classe pour l'élève, aucun nom.
-- =============================================================================

create table public.profils (
  id        uuid primary key references auth.users (id) on delete cascade,
  role      public.role_utilisateur not null,
  -- Pseudo de connexion de l'élève (minuscules, chiffres, . _ -).
  pseudo    text unique
            check (pseudo ~ '^[a-z0-9][a-z0-9._-]{2,19}$'),
  classe    text check (char_length(classe) between 1 and 20),
  -- Un seul parent par enfant : simple colonne, pas de table de liaison.
  parent_id uuid references public.profils (id) on delete cascade,
  cree_le   timestamptz not null default now(),
  -- Un élève a toujours un parent et un pseudo ; les autres rôles n'ont pas de parent.
  constraint profils_eleve_a_un_parent check ((role = 'eleve') = (parent_id is not null)),
  constraint profils_eleve_a_un_pseudo check (role <> 'eleve' or pseudo is not null),
  constraint profils_pas_son_propre_parent check (parent_id is null or parent_id <> id)
);

comment on table public.profils is 'Un profil par compte ; l''élève pointe vers son parent.';

-- Index pour la règle « le parent lit ses enfants » et pour les jointures.
create index profils_parent_id_idx on public.profils (parent_id);

-- -----------------------------------------------------------------------------
-- Le parent d'un élève doit avoir le rôle parent.
-- -----------------------------------------------------------------------------
create or replace function prive.verifier_parent()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.parent_id is not null and not exists (
    select 1 from public.profils p where p.id = new.parent_id and p.role = 'parent'
  ) then
    raise exception 'Le parent % n''a pas le rôle parent', new.parent_id
      using errcode = 'check_violation';
  end if;
  return new;
end;
$$;

create trigger profils_verifier_parent
  before insert or update of parent_id, role on public.profils
  for each row execute function prive.verifier_parent();

-- -----------------------------------------------------------------------------
-- Synchronisation auth.users -> profils à partir d'app_metadata.
-- Clés lues : role, pseudo, classe, parent_id.
-- Un compte invité n'a pas encore de rôle : son profil sera créé quand la
-- fonction d'invitation renseignera app_metadata.role.
-- -----------------------------------------------------------------------------
create or replace function prive.synchroniser_profil()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  meta jsonb := coalesce(new.raw_app_meta_data, '{}'::jsonb);
begin
  if meta ->> 'role' is null then
    return new;
  end if;

  insert into public.profils (id, role, pseudo, classe, parent_id)
  values (
    new.id,
    (meta ->> 'role')::public.role_utilisateur,
    meta ->> 'pseudo',
    meta ->> 'classe',
    (meta ->> 'parent_id')::uuid
  )
  on conflict (id) do update set
    role      = excluded.role,
    pseudo    = excluded.pseudo,
    classe    = excluded.classe,
    parent_id = excluded.parent_id;

  return new;
end;
$$;

revoke all on function prive.synchroniser_profil() from public, authenticated, anon;

create trigger auth_users_synchroniser_profil
  after insert or update of raw_app_meta_data on auth.users
  for each row execute function prive.synchroniser_profil();

-- -----------------------------------------------------------------------------
-- Vrai si l'utilisateur courant est le parent de l'élève donné.
-- security definer : évite de réévaluer la RLS de profils dans les règles des
-- autres tables. Vérifie toujours l'identité de l'appelant (auth.uid()).
-- -----------------------------------------------------------------------------
create or replace function prive.est_parent_de(eleve uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.profils p
    where p.id = eleve
      and p.parent_id = (select auth.uid())
  );
$$;

revoke all on function prive.est_parent_de(uuid) from public;
grant execute on function prive.est_parent_de(uuid) to authenticated, service_role;

-- -----------------------------------------------------------------------------
-- Règles d'accès
--   Élève  : lire le sien
--   Parent : lire le sien et celui de son enfant
--   Admin  : tout (lecture ; les écritures passent par les Edge Functions)
-- -----------------------------------------------------------------------------
alter table public.profils enable row level security;

revoke all on public.profils from anon, authenticated;
grant select on public.profils to authenticated;

create policy "profils : lire le sien, ses enfants, ou tout pour l'admin"
  on public.profils
  for select
  to authenticated
  using (
    id = (select auth.uid())
    or parent_id = (select auth.uid())
    or (select prive.est_admin())
  );
-- Aucune règle insert / update / delete : seul le serveur écrit.
