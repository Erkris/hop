-- =============================================================================
-- Hop · accès professeur
-- -----------------------------------------------------------------------------
-- - Seul l'admin invite un professeur et le rattache à une ou plusieurs classes
--   (table professeurs_classes, écrite par la fonction gerer-professeur). Une
--   classe peut avoir plusieurs professeurs.
-- - Le professeur envoie ses cours (table envois, avec la classe visée) ; l'admin
--   prépare le chapitre ; le professeur, son auteur, le relit et le publie.
-- - Cours des collègues d'une même classe : lus une fois publiés, jamais modifiés.
-- - Élèves : AUCUN droit sur les tables profils, progression_*, jours_actifs,
--   tenues ou envois des élèves. Une seule porte, progression_classe(), donne le
--   pseudo et les résultats sur les cours de la classe, rien d'autre.
-- Le rattachement est lu dans la table (pas dans le jeton) : un professeur retiré
-- d'une classe perd l'accès tout de suite.
-- =============================================================================

-- --- Rôle -----------------------------------------------------------------------
create or replace function prive.role_courant()
returns public.role_utilisateur
language sql
stable
set search_path = ''
as $$
  select case (select auth.jwt()) -> 'app_metadata' ->> 'role'
    when 'parent'     then 'parent'::public.role_utilisateur
    when 'eleve'      then 'eleve'::public.role_utilisateur
    when 'admin'      then 'admin'::public.role_utilisateur
    when 'professeur' then 'professeur'::public.role_utilisateur
    else null
  end;
$$;

create or replace function prive.est_professeur()
returns boolean
language sql
stable
set search_path = ''
as $$
  select coalesce(prive.role_courant() = 'professeur', false);
$$;
revoke all on function prive.est_professeur() from public, anon;
grant execute on function prive.est_professeur() to authenticated, service_role;

-- --- Nom affiché du professeur (« Mme Martin ») ----------------------------------
alter table public.profils
  add column nom text check (char_length(btrim(nom)) between 1 and 60),
  add constraint profils_nom_professeur check ((role = 'professeur') = (nom is not null));
comment on column public.profils.nom is 'Nom affiché d''un professeur, choisi par l''admin ; null pour les autres rôles.';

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

  insert into public.profils (id, role, pseudo, classe_id, parent_id, nom)
  values (
    new.id,
    (meta ->> 'role')::public.role_utilisateur,
    meta ->> 'pseudo',
    -- Seul un élève appartient à une classe (un parent garde dans app_metadata
    -- la classe d'arrivée de son inscription, sans effet sur son profil).
    case when meta ->> 'role' = 'eleve' then (meta ->> 'classe_id')::uuid end,
    (meta ->> 'parent_id')::uuid,
    case when meta ->> 'role' = 'professeur' then meta ->> 'nom' end
  )
  on conflict (id) do update set
    role      = excluded.role,
    pseudo    = excluded.pseudo,
    classe_id = excluded.classe_id,
    parent_id = excluded.parent_id,
    nom       = excluded.nom;

  return new;
end;
$$;
revoke all on function prive.synchroniser_profil() from public, authenticated, anon;

-- --- Professeurs de chaque classe ---------------------------------------------------
-- Clé primaire à part, et non (classe_id, professeur_id) : sinon l'API verrait deux
-- chemins entre profils et classes, et « profils(classes(nom)) » deviendrait ambigu.
create table public.professeurs_classes (
  id            uuid primary key default gen_random_uuid(),
  classe_id     uuid not null references public.classes (id) on delete cascade,
  professeur_id uuid not null references public.profils (id) on delete cascade,
  ajoute_le     timestamptz not null default now(),
  constraint professeurs_classes_unique unique (classe_id, professeur_id)
);
comment on table public.professeurs_classes is 'Professeurs de chaque classe (plusieurs possibles), choisis par l''admin.';
create index professeurs_classes_professeur_id_idx on public.professeurs_classes (professeur_id);

create or replace function prive.verifier_professeur()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if not exists (select 1 from public.profils p where p.id = new.professeur_id and p.role = 'professeur') then
    raise exception 'Ce compte n''est pas un professeur' using errcode = 'check_violation';
  end if;
  return new;
end;
$$;
revoke all on function prive.verifier_professeur() from public, anon, authenticated;
create trigger professeurs_classes_verifier
  before insert or update on public.professeurs_classes
  for each row execute function prive.verifier_professeur();

-- Vrai si l'utilisateur courant est professeur de cette classe.
create or replace function prive.est_professeur_de(classe uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select (select prive.est_professeur()) and exists (
    select 1 from public.professeurs_classes pc
    where pc.classe_id = est_professeur_de.classe and pc.professeur_id = (select auth.uid())
  );
$$;
revoke all on function prive.est_professeur_de(uuid) from public, anon;
grant execute on function prive.est_professeur_de(uuid) to authenticated;

alter table public.professeurs_classes enable row level security;
revoke all on public.professeurs_classes from anon, authenticated;
grant select on public.professeurs_classes to authenticated;
grant select, insert, update, delete on public.professeurs_classes to service_role;
create policy "professeurs_classes : le professeur lit les siennes, l'admin tout"
  on public.professeurs_classes for select to authenticated
  using (professeur_id = (select auth.uid()) or (select prive.est_admin()));
-- Aucune écriture côté client : seule la fonction gerer-professeur écrit.

-- Classes de l'utilisateur courant : ajout de celles du professeur. Cela lui ouvre
-- la classe (jamais son code ni son jeton) et ses cours PUBLIÉS.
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
    and j ->> 'classe_id' ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
  union
  select pc.classe_id
  from public.professeurs_classes pc
  where pc.professeur_id = (select auth.uid())
    and (select prive.est_professeur());
$$;

-- Noms des professeurs, pour les familles et les collègues de leurs classes.
create or replace function prive.professeurs_de_mes_classes()
returns table (classe_id uuid, professeur_id uuid, nom text)
language sql
stable
security definer
set search_path = ''
as $$
  select pc.classe_id, p.id, p.nom
  from public.professeurs_classes pc
  join public.profils p on p.id = pc.professeur_id
  where pc.classe_id in (select prive.mes_classes())
  order by p.nom;
$$;
revoke all on function prive.professeurs_de_mes_classes() from public, anon;
grant execute on function prive.professeurs_de_mes_classes() to authenticated;

create or replace function public.professeurs_de_mes_classes()
returns table (classe_id uuid, professeur_id uuid, nom text)
language sql
stable
security invoker
set search_path = ''
as $$ select * from prive.professeurs_de_mes_classes(); $$;
revoke all on function public.professeurs_de_mes_classes() from public, anon;
grant execute on function public.professeurs_de_mes_classes() to authenticated;

-- --- Cours : auteur, relecture, publication ---------------------------------------------
alter table public.contenus
  add column auteur_id uuid references public.profils (id) on delete set null;
comment on column public.contenus.auteur_id is
  'Professeur auteur du chapitre : lui seul (et l''admin) peut le relire, le modifier et le publier. Null : l''admin.';
create index contenus_auteur_id_idx on public.contenus (auteur_id);

create policy "contenus : le professeur lit les siens, même non publiés"
  on public.contenus for select to authenticated
  using (auteur_id = (select auth.uid()) and (select prive.est_professeur()));

-- Modifier ou publier : ses cours, tant qu'il enseigne dans la classe d'origine.
create policy "contenus : le professeur modifie et publie les siens"
  on public.contenus for update to authenticated
  using (auteur_id = (select auth.uid()) and not commun and prive.est_professeur_de(classe_origine_id))
  with check (auteur_id = (select auth.uid()) and not commun and prive.est_professeur_de(classe_origine_id));

-- Un professeur ne change que le chapitre lui-même, son titre et sa publication.
create or replace function prive.limiter_modification_professeur()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if prive.est_professeur() then
    if (new.id, new.niveau, new.matiere, new.chapitre, new.commun, new.classe_origine_id, new.auteur_id)
       is distinct from (old.id, old.niveau, old.matiere, old.chapitre, old.commun, old.classe_origine_id, old.auteur_id) then
      raise exception 'Un professeur ne peut modifier que le texte de son cours et sa publication'
        using errcode = 'insufficient_privilege';
    end if;
    if new.donnees is distinct from old.donnees then
      if octet_length(new.donnees::text) > 1000000 then
        raise exception 'Chapitre trop volumineux' using errcode = 'check_violation';
      end if;
      new.version := old.version + 1;
    else
      new.version := old.version;
    end if;
  end if;
  return new;
end;
$$;
revoke all on function prive.limiter_modification_professeur() from public, anon, authenticated;
create trigger contenus_limiter_professeur
  before update on public.contenus
  for each row execute function prive.limiter_modification_professeur();

-- Vrai si ce cours est celui du professeur courant.
create or replace function prive.est_mon_cours(contenu uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select (select prive.est_professeur()) and exists (
    select 1 from public.contenus c
    where c.id = est_mon_cours.contenu and c.auteur_id = (select auth.uid())
  );
$$;
revoke all on function prive.est_mon_cours(uuid) from public, anon;
grant execute on function prive.est_mon_cours(uuid) to authenticated;

-- Partager son cours entre ses classes, ou l'en retirer.
create policy "classe_contenus : le professeur ajoute son cours à ses classes"
  on public.classe_contenus for insert to authenticated
  with check (prive.est_professeur_de(classe_id) and prive.est_mon_cours(contenu_id));
create policy "classe_contenus : le professeur retire son cours de ses classes"
  on public.classe_contenus for delete to authenticated
  using (prive.est_professeur_de(classe_id) and prive.est_mon_cours(contenu_id));

-- --- Envois d'un professeur ----------------------------------------------------------------
-- eleve_id : le compte qui envoie (élève ou professeur).
alter table public.envois
  add column classe_id uuid references public.classes (id) on delete set null;
comment on column public.envois.classe_id is 'Classe visée par l''envoi d''un professeur ; null pour un élève (sa classe est dans son profil).';
comment on column public.envois.eleve_id is 'Compte qui envoie : un élève ou un professeur.';
create index envois_classe_id_idx on public.envois (classe_id);

alter policy "envois : l'élève crée les siens, au statut reçu"
  on public.envois
  with check (
    (select prive.est_eleve())
    and eleve_id = (select auth.uid())
    and classe_id is null
    and statut = 'recu'
    and contenu_id is null
    and message_admin is null
    and prive.photos_dans_son_dossier(photos, eleve_id, id)
  );
create policy "envois : le professeur crée les siens pour une de ses classes"
  on public.envois for insert to authenticated
  with check (
    eleve_id = (select auth.uid())
    and prive.est_professeur_de(classe_id)
    and statut = 'recu'
    and contenu_id is null
    and message_admin is null
    and prive.photos_dans_son_dossier(photos, eleve_id, id)
  );

-- Limite par semaine : 5 envois pour un élève, 10 pour un professeur.
create or replace function prive.avant_creation_envoi()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  maximum integer := case when prive.est_professeur() then 10 else 5 end;
begin
  new.cree_le := now();
  new.publie_le := null;

  -- Ce déclencheur passe AVANT le contrôle RLS. Si l'appelant n'est pas
  -- le compte concerné, on ne compte rien (ce qui révélerait le nombre
  -- d'envois d'un autre) : la règle RLS refusera l'insertion juste après.
  if new.eleve_id is distinct from (select auth.uid()) then
    return new;
  end if;

  perform pg_advisory_xact_lock(hashtextextended('envois:' || new.eleve_id::text, 0));

  if (
    select count(*) from public.envois e
    where e.eleve_id = new.eleve_id
      and e.cree_le > now() - interval '7 days'
  ) >= maximum then
    raise exception 'Limite atteinte : % envois par semaine', maximum
      using errcode = 'check_violation', hint = 'limite_envois';
  end if;

  return new;
end;
$$;
revoke all on function prive.avant_creation_envoi() from public, authenticated, anon;

create policy "envois (photos) : le professeur dépose dans son dossier"
  on storage.objects for insert to authenticated
  with check (
    bucket_id = 'envois'
    and (select prive.est_professeur())
    and (storage.foldername(name))[1] = (select auth.uid())::text
    and name ~ '^[0-9a-f-]{36}/[0-9a-f-]{36}/[0-9]{1,2}\.jpg$'
    and prive.peut_deposer_photo()
  );

-- Envoi publié : le contenu rejoint la classe visée (professeur) ou celle de l'élève.
create or replace function prive.ajouter_contenu_classe_envoi()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.classe_contenus (classe_id, contenu_id)
  select coalesce(new.classe_id, p.classe_id), new.contenu_id
  from public.profils p
  where p.id = new.eleve_id
    and coalesce(new.classe_id, p.classe_id) is not null
  on conflict (classe_id, contenu_id) do nothing;
  return new;
end;
$$;
revoke all on function prive.ajouter_contenu_classe_envoi() from public, authenticated, anon;

-- Le professeur publie son chapitre : son envoi passe à « publié » (ce qui lance
-- aussi le délai de 30 jours avant l'effacement des photos).
create or replace function prive.publier_envoi_professeur()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.envois e
  set statut = 'publie', message_admin = null
  where e.contenu_id = new.id
    and e.eleve_id = new.auteur_id
    and e.statut in ('recu', 'en_cours');
  return null;
end;
$$;
revoke all on function prive.publier_envoi_professeur() from public, anon, authenticated;
create trigger contenus_publier_envoi_professeur
  after update of publie on public.contenus
  for each row
  when (new.publie and not old.publie and new.auteur_id is not null)
  execute function prive.publier_envoi_professeur();

-- --- Progression de la classe -----------------------------------------------------------------
-- Pour un professeur de la classe seulement. Par élève : pseudo, dernier jour de
-- révision et résultats par couloir, sur les cours publiés de la classe. Jamais
-- d'identifiant, de parent, d'heure, ni de travail fait ailleurs.
-- Un seul objet JSON : la limite de lignes de l'API ne peut pas tronquer la liste.
create or replace function prive.progression_classe(classe uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not prive.est_professeur_de(progression_classe.classe) then
    raise exception 'Accès refusé' using errcode = 'insufficient_privilege';
  end if;
  return (
    with cours as (
      select c.id from public.contenus c
      where c.publie and (c.commun or exists (
        select 1 from public.classe_contenus cc
        where cc.contenu_id = c.id and cc.classe_id = progression_classe.classe))
    )
    select coalesce(jsonb_agg(jsonb_build_object(
      'pseudo', e.pseudo,
      'dernier_jour', (select max((p.dernier_passage at time zone 'Europe/Paris')::date)
                       from public.progression_couloirs p join cours on cours.id = p.contenu_id where p.eleve_id = e.id),
      'couloirs', (select coalesce(jsonb_agg(jsonb_build_object(
                     'contenu_id', p.contenu_id, 'couloir_id', p.couloir_id, 'tentatives', p.tentatives,
                     'reussites', p.reussites, 'meilleur_score', p.meilleur_score, 'erreurs', p.erreurs)), '[]'::jsonb)
                   from public.progression_couloirs p join cours on cours.id = p.contenu_id where p.eleve_id = e.id)
    ) order by e.pseudo), '[]'::jsonb)
    from public.profils e
    where e.classe_id = progression_classe.classe and e.role = 'eleve'
  );
end;
$$;
revoke all on function prive.progression_classe(uuid) from public, anon;
grant execute on function prive.progression_classe(uuid) to authenticated;

create or replace function public.progression_classe(classe uuid)
returns jsonb
language sql
stable
security invoker
set search_path = ''
as $$ select prive.progression_classe(classe); $$;
revoke all on function public.progression_classe(uuid) from public, anon;
grant execute on function public.progression_classe(uuid) to authenticated;
