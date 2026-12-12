-- =============================================================================
-- Hop · Migration : les classes
-- -----------------------------------------------------------------------------
-- - classes : créées par l'admin ; une famille rejoint une classe par un lien
--   d'invitation (jeton) ou par un code court. Le code et le jeton ne sont
--   lisibles que par le serveur (droits colonne par colonne) : l'admin passe
--   par la fonction gerer-classe.
-- - classe_contenus : les cours de chaque classe.
-- - profils.classe_id remplace la colonne texte classe (obligatoire pour un
--   élève, null pour les autres rôles), toujours alimentée par app_metadata.
-- - contenus.commun : visible par toutes les classes (ex. la démo).
-- - contenus.classe_origine_id : deux classes peuvent avoir chacune leur
--   version d'un même chapitre ; null = version commune ou générique.
-- - Un envoi publié ajoute son contenu à la classe de l'élève.
-- - Les tentatives de code ou de jeton sont limitées par IP et par minute.
-- Reprise des données : une classe par valeur de l'ancienne colonne, élèves
-- rattachés (profils ET app_metadata), contenus publiés reliés à ces classes.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- Code et jeton
-- -----------------------------------------------------------------------------
-- Code de 6 caractères, sans caractères ambigus (0/O, 1/I/L) : 31 symboles.
create or replace function prive.nouveau_code_classe()
returns text
language plpgsql
volatile
set search_path = ''
as $$
declare
  alphabet constant text := 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
  octets bytea;
  candidat text;
begin
  loop
    -- Les 6 premiers octets d'un UUID v4 sont aléatoires.
    octets := uuid_send(gen_random_uuid());
    candidat := '';
    for i in 0..5 loop
      candidat := candidat || substr(alphabet, 1 + get_byte(octets, i) % 31, 1);
    end loop;
    exit when not exists (select 1 from public.classes c where c.code = candidat);
  end loop;
  return candidat;
end;
$$;

-- Jeton du lien d'invitation : 64 caractères hexadécimaux (deux UUID v4, 244 bits aléatoires).
create or replace function prive.nouveau_jeton_classe()
returns text
language sql
volatile
set search_path = ''
as $$
  select replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', '');
$$;

revoke all on function prive.nouveau_code_classe() from public, anon, authenticated;
revoke all on function prive.nouveau_jeton_classe() from public, anon, authenticated;
grant execute on function prive.nouveau_code_classe() to service_role;
grant execute on function prive.nouveau_jeton_classe() to service_role;

-- -----------------------------------------------------------------------------
-- Table classes
-- -----------------------------------------------------------------------------
create table public.classes (
  id                    uuid primary key default gen_random_uuid(),
  nom                   text not null check (char_length(btrim(nom)) between 1 and 80),
  niveau                text not null default '6e' check (niveau ~ '^[a-z0-9]{1,10}$'),
  annee_scolaire        text not null check (annee_scolaire ~ '^[0-9]{4}-[0-9]{4}$'),
  code                  text not null unique check (code ~ '^[A-HJKMNP-Z2-9]{6}$'),
  jeton                 text not null unique check (jeton ~ '^[0-9a-f]{64}$'),
  inscriptions_ouvertes boolean not null default true,
  cree_le               timestamptz not null default now(),
  constraint classes_nom_unique unique (nom, annee_scolaire)
);

-- Les fonctions ci-dessus lisent la table : défauts posés une fois la table créée.
alter table public.classes
  alter column code set default prive.nouveau_code_classe(),
  alter column jeton set default prive.nouveau_jeton_classe();

comment on table public.classes is 'Une classe : ses élèves, ses cours, son code et son lien d''invitation.';
comment on column public.classes.code is 'Code court à saisir à l''inscription. Lisible par le serveur seulement.';
comment on column public.classes.jeton is 'Jeton du lien d''invitation. Lisible par le serveur seulement.';

-- -----------------------------------------------------------------------------
-- Cours de chaque classe
-- -----------------------------------------------------------------------------
create table public.classe_contenus (
  classe_id  uuid not null references public.classes (id) on delete cascade,
  contenu_id uuid not null references public.contenus (id) on delete cascade,
  ajoute_le  timestamptz not null default now(),
  primary key (classe_id, contenu_id)
);

comment on table public.classe_contenus is 'Les cours (contenus) d''une classe.';

-- La clé primaire couvre classe_id ; index pour retrouver les classes d'un contenu.
create index classe_contenus_contenu_id_idx on public.classe_contenus (contenu_id);

-- -----------------------------------------------------------------------------
-- Contenus : commun, classe d'origine, nouvelle unicité
-- -----------------------------------------------------------------------------
alter table public.contenus
  add column commun boolean not null default false,
  add column classe_origine_id uuid references public.classes (id) on delete restrict;

comment on column public.contenus.commun is 'Visible par toutes les classes (ex. la démo).';
comment on column public.contenus.classe_origine_id is
  'Classe pour laquelle cette version du chapitre a été faite ; null : version commune ou générique.';

-- Une version par chapitre ET par classe d'origine ; deux versions sans classe
-- d'origine restent interdites (nulls not distinct).
alter table public.contenus drop constraint contenus_chapitre_unique;
alter table public.contenus add constraint contenus_chapitre_unique
  unique nulls not distinct (niveau, matiere, chapitre, classe_origine_id);

create index contenus_classe_origine_id_idx on public.contenus (classe_origine_id);

-- -----------------------------------------------------------------------------
-- Profils : classe_id remplace classe
-- -----------------------------------------------------------------------------
alter table public.profils
  add column classe_id uuid references public.classes (id) on delete restrict;

create index profils_classe_id_idx on public.profils (classe_id);

-- Reprise : une classe par valeur distincte de l'ancienne colonne (élèves seulement).
insert into public.classes (nom, niveau, annee_scolaire)
select distinct coalesce(nullif(btrim(p.classe), ''), 'Sans classe'), '6e', '2026-2027'
from public.profils p
where p.role = 'eleve';

update public.profils p
set classe_id = c.id
from public.classes c
where p.role = 'eleve'
  and c.annee_scolaire = '2026-2027'
  and c.nom = coalesce(nullif(btrim(p.classe), ''), 'Sans classe');

-- Personne ne perd ses cours : tous les contenus publiés vont dans toutes ces classes.
insert into public.classe_contenus (classe_id, contenu_id)
select c.id, ct.id
from public.classes c
cross join public.contenus ct
where ct.publie;

-- -----------------------------------------------------------------------------
-- Synchronisation auth.users -> profils : lit désormais classe_id.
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

  insert into public.profils (id, role, pseudo, classe_id, parent_id)
  values (
    new.id,
    (meta ->> 'role')::public.role_utilisateur,
    meta ->> 'pseudo',
    -- Seul un élève appartient à une classe (un parent garde dans app_metadata
    -- la classe d'arrivée de son inscription, sans effet sur son profil).
    case when meta ->> 'role' = 'eleve' then (meta ->> 'classe_id')::uuid end,
    (meta ->> 'parent_id')::uuid
  )
  on conflict (id) do update set
    role      = excluded.role,
    pseudo    = excluded.pseudo,
    classe_id = excluded.classe_id,
    parent_id = excluded.parent_id;

  return new;
end;
$$;

revoke all on function prive.synchroniser_profil() from public, authenticated, anon;

-- app_metadata des élèves existants : classe_id à la place de classe (sinon la
-- prochaine mise à jour de leur compte effacerait leur classe). Le déclencheur
-- réécrit la même valeur dans profils.
update auth.users u
set raw_app_meta_data = (coalesce(u.raw_app_meta_data, '{}'::jsonb) - 'classe')
                        || jsonb_build_object('classe_id', p.classe_id)
from public.profils p
where p.id = u.id
  and p.role = 'eleve';

alter table public.profils drop column classe;
alter table public.profils add constraint profils_classe_eleve
  check ((role = 'eleve') = (classe_id is not null));

-- -----------------------------------------------------------------------------
-- Classes de l'utilisateur courant : la sienne (élève), celles de ses enfants
-- (parent), et la classe d'arrivée d'un parent. security definer : évite de
-- réévaluer la RLS de profils.
-- -----------------------------------------------------------------------------
create or replace function prive.mes_classes()
returns setof uuid
language sql
stable
security definer
set search_path = ''
as $$
  select p.classe_id
  from public.profils p
  where p.classe_id is not null
    and (p.id = (select auth.uid()) or p.parent_id = (select auth.uid()))
  union
  -- Classe d'arrivée d'un parent (lien ou code de son inscription, ou choisie
  -- par l'admin) : posée par le serveur dans app_metadata, donc dans le jeton.
  select (j ->> 'classe_id')::uuid
  from (select (select auth.jwt()) -> 'app_metadata' as j) m
  where j ->> 'role' = 'parent'
    and j ->> 'classe_id' ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$';
$$;

revoke all on function prive.mes_classes() from public;
grant execute on function prive.mes_classes() to authenticated, service_role;

-- -----------------------------------------------------------------------------
-- Règles d'accès : classes
--   Élève, parent : lire leurs classes (nom, niveau, année ; jamais code ni jeton)
--   Admin         : lire toutes les classes ; création et modification par la
--                   fonction gerer-classe (serveur).
-- -----------------------------------------------------------------------------
alter table public.classes enable row level security;

revoke all on public.classes from anon, authenticated;
grant select (id, nom, niveau, annee_scolaire, inscriptions_ouvertes, cree_le) on public.classes to authenticated;
grant select, insert, update, delete on public.classes to service_role;

create policy "classes : lire les siennes, ou toutes pour l'admin"
  on public.classes
  for select
  to authenticated
  using (
    id in (select prive.mes_classes())
    or (select prive.est_admin())
  );

-- -----------------------------------------------------------------------------
-- Règles d'accès : classe_contenus
--   Élève, parent : lire les cours de leurs classes
--   Admin         : tout (cases à cocher de l'onglet Classes)
-- -----------------------------------------------------------------------------
alter table public.classe_contenus enable row level security;

revoke all on public.classe_contenus from anon, authenticated;
grant select, insert, delete on public.classe_contenus to authenticated;
grant select, insert, update, delete on public.classe_contenus to service_role;

create policy "classe_contenus : lire ceux de ses classes, ou tout pour l'admin"
  on public.classe_contenus
  for select
  to authenticated
  using (
    classe_id in (select prive.mes_classes())
    or (select prive.est_admin())
  );

create policy "classe_contenus : l'admin relie"
  on public.classe_contenus
  for insert
  to authenticated
  with check ((select prive.est_admin()));

create policy "classe_contenus : l'admin retire"
  on public.classe_contenus
  for delete
  to authenticated
  using ((select prive.est_admin()));

-- -----------------------------------------------------------------------------
-- Règles d'accès : contenus
--   Élève, parent : les contenus publiés communs ou reliés à leurs classes
--   Admin         : tout
-- -----------------------------------------------------------------------------
drop policy "contenus : lire les publiés, ou tout pour l'admin" on public.contenus;

create policy "contenus : lire les publiés de ses classes, ou tout pour l'admin"
  on public.contenus
  for select
  to authenticated
  using (
    (select prive.est_admin())
    or (
      publie
      and (
        commun
        or exists (
          select 1
          from public.classe_contenus cc
          where cc.contenu_id = contenus.id
            and cc.classe_id in (select prive.mes_classes())
        )
      )
    )
  );

-- -----------------------------------------------------------------------------
-- Envoi publié : le contenu rejoint la classe de l'élève.
-- security definer : l'insertion se fait quel que soit l'appelant (l'admin).
-- -----------------------------------------------------------------------------
create or replace function prive.ajouter_contenu_classe_envoi()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.classe_contenus (classe_id, contenu_id)
  select p.classe_id, new.contenu_id
  from public.profils p
  where p.id = new.eleve_id
    and p.classe_id is not null
  on conflict (classe_id, contenu_id) do nothing;
  return new;
end;
$$;

revoke all on function prive.ajouter_contenu_classe_envoi() from public, authenticated, anon;

create trigger envois_ajouter_contenu_classe
  after update of statut, contenu_id on public.envois
  for each row
  when (new.statut = 'publie' and new.contenu_id is not null
        and (old.statut is distinct from new.statut or old.contenu_id is distinct from new.contenu_id))
  execute function prive.ajouter_contenu_classe_envoi();

-- -----------------------------------------------------------------------------
-- Limite de tentatives (code ou jeton de classe) : par IP et par minute.
-- -----------------------------------------------------------------------------
create table prive.tentatives (
  cle    text not null,
  minute timestamptz not null,
  nombre integer not null default 1,
  primary key (cle, minute)
);

comment on table prive.tentatives is 'Compteur de tentatives par clé (ex. ip:1.2.3.4) et par minute.';

alter table prive.tentatives enable row level security;
revoke all on prive.tentatives from public, anon, authenticated;

-- Compte une tentative ; lève « trop_de_tentatives » au-delà de max par minute.
create or replace function prive.compter_tentative(cle text, max integer)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  n integer;
begin
  -- Ménage : on ne garde que la dernière heure.
  delete from prive.tentatives t where t.minute < now() - interval '1 hour';
  insert into prive.tentatives as t (cle, minute)
  values (compter_tentative.cle, date_trunc('minute', now()))
  on conflict on constraint tentatives_pkey do update set nombre = t.nombre + 1
  returning t.nombre into n;
  if n > max then
    raise exception 'Trop de tentatives, réessayez dans une minute.'
      using errcode = 'P0001', hint = 'trop_de_tentatives';
  end if;
end;
$$;

revoke all on function prive.compter_tentative(text, integer) from public, authenticated, anon;

-- Ménage nocturne : même sans nouvelle tentative, aucune adresse IP n'est
-- gardée plus d'une journée (3 h 23 UTC ; cron.schedule remplace une tâche du même nom).
select cron.schedule('hop-nettoyer-tentatives', '23 3 * * *', 'delete from prive.tentatives where minute < now() - interval ''1 hour''');

-- -----------------------------------------------------------------------------
-- Trouver une classe par son jeton ou son code (fonctions classe-publique et
-- inscrire-parent, clé secret seulement). Compte la tentative avant la
-- recherche : une IP ne peut pas essayer plus de 10 codes par minute, et
-- toutes IP confondues pas plus de 300 (garde-fou si une adresse était
-- falsifiable : deviner un code parmi 31^6 resterait hors de portée).
-- Renvoie au plus une ligne : id, nom, niveau, annee_scolaire, inscriptions_ouvertes.
-- -----------------------------------------------------------------------------
create or replace function public.trouver_classe(jeton text, code text, ip text)
returns table (id uuid, nom text, niveau text, annee_scolaire text, inscriptions_ouvertes boolean)
language plpgsql
security definer
set search_path = ''
as $$
declare
  code_net text := upper(regexp_replace(coalesce(trouver_classe.code, ''), '[^A-Za-z0-9]', '', 'g'));
begin
  perform prive.compter_tentative('ip:' || coalesce(nullif(btrim(trouver_classe.ip), ''), 'inconnue'), 10);
  perform prive.compter_tentative('toutes', 300);
  return query
    select c.id, c.nom, c.niveau, c.annee_scolaire, c.inscriptions_ouvertes
    from public.classes c
    where (trouver_classe.jeton is not null and c.jeton = trouver_classe.jeton)
       or (trouver_classe.jeton is null and code_net <> '' and c.code = code_net)
    limit 1;
end;
$$;

revoke all on function public.trouver_classe(text, text, text) from public, anon, authenticated;
grant execute on function public.trouver_classe(text, text, text) to service_role;
