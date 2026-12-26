-- =============================================================================
-- Hop · Migration : classement de la classe
-- -----------------------------------------------------------------------------
-- Les élèves d'une même classe se voient dans un classement : pseudo, grenouille
-- (couleur et accessoires), étoiles de la semaine et au total, trophées.
--   classes.classement_actif : l'admin l'ouvre classe par classe, une fois les
--                              familles prévenues (fermé par défaut)
--   refus_classement         : le parent retire son enfant (une ligne = refus)
--   tenues                   : la grenouille de l'élève, qui suit ses appareils
--   etoiles_gagnees          : une ligne par étoile, datée (étoiles de la semaine)
-- Seule la fonction classement_classe() montre des camarades, et seulement ces
-- informations : jamais d'identifiant, de score, d'erreur ni de date.
-- =============================================================================

-- --- Ouverture par classe -------------------------------------------------------
alter table public.classes add column classement_actif boolean not null default false;
comment on column public.classes.classement_actif is
  'Classement visible par les élèves de la classe. À ouvrir après avoir prévenu les familles.';

grant select (classement_actif), update (classement_actif) on public.classes to authenticated;
create policy "classes : l'admin ouvre ou ferme le classement"
  on public.classes
  for update
  to authenticated
  using ((select prive.est_admin()))
  with check ((select prive.est_admin()));

-- --- Refus du parent --------------------------------------------------------------
create table public.refus_classement (
  eleve_id uuid primary key references public.profils (id) on delete cascade,
  cree_le  timestamptz not null default now()
);
comment on table public.refus_classement is 'Une ligne : le parent ne veut pas que son enfant apparaisse dans le classement.';

alter table public.refus_classement enable row level security;
revoke all on public.refus_classement from anon, authenticated;
grant select, insert, delete on public.refus_classement to authenticated;
grant select, insert, update, delete on public.refus_classement to service_role;

create policy "refus_classement : lire celui de son enfant, ou tout pour l'admin"
  on public.refus_classement for select to authenticated
  using ((select prive.est_parent_de(eleve_id)) or (select prive.est_admin()));
create policy "refus_classement : le parent refuse"
  on public.refus_classement for insert to authenticated
  with check ((select prive.est_parent_de(eleve_id)));
create policy "refus_classement : le parent revient sur son refus"
  on public.refus_classement for delete to authenticated
  using ((select prive.est_parent_de(eleve_id)));

-- --- La grenouille de l'élève --------------------------------------------------------
create table public.tenues (
  eleve_id    uuid primary key references public.profils (id) on delete cascade,
  teinte      text not null default 'vert' check (teinte in ('vert', 'jaune', 'bleu', 'rose', 'orange')),
  accessoires text[] not null default '{}'
    check (cardinality(accessoires) <= 3
      and accessoires <@ array['bandeau', 'noeud', 'lunettes', 'casquette', 'echarpe', 'chapeau', 'couronne']),
  maj         timestamptz not null default now()
);
comment on table public.tenues is 'Couleur et accessoires de la grenouille (js/progression/tenue.js).';

alter table public.tenues enable row level security;
revoke all on public.tenues from anon, authenticated;
grant select, insert, update on public.tenues to authenticated;
grant select, insert, update, delete on public.tenues to service_role;

create policy "tenues : lire la sienne, celle de son enfant, ou tout pour l'admin"
  on public.tenues for select to authenticated
  using (eleve_id = (select auth.uid()) or (select prive.est_parent_de(eleve_id)) or (select prive.est_admin()));
create policy "tenues : l'élève crée la sienne"
  on public.tenues for insert to authenticated
  with check (eleve_id = (select auth.uid()) and (select prive.est_eleve()));
create policy "tenues : l'élève change la sienne"
  on public.tenues for update to authenticated
  using (eleve_id = (select auth.uid()) and (select prive.est_eleve()))
  with check (eleve_id = (select auth.uid()) and (select prive.est_eleve()));

-- --- Étoiles datées ---------------------------------------------------------------------
-- Même règle que js/progression/etoiles.js : couloir terminé (5 réponses, ou un
-- meilleur score), puis 3 étoiles à 90 %, 2 à 70 %, 1 sinon.
create or replace function prive.etoiles_couloir(tentatives integer, meilleur_score integer)
returns integer
language sql
immutable
set search_path = ''
as $$
  select case
    when coalesce(tentatives, 0) < 5 and coalesce(meilleur_score, 0) = 0 then 0
    when coalesce(meilleur_score, 0) >= 90 then 3
    when coalesce(meilleur_score, 0) >= 70 then 2
    else 1
  end;
$$;
revoke all on function prive.etoiles_couloir(integer, integer) from public, anon, authenticated;

create table public.etoiles_gagnees (
  eleve_id   uuid not null references public.profils (id) on delete cascade,
  contenu_id uuid not null references public.contenus (id) on delete cascade,
  couloir_id text not null check (char_length(couloir_id) between 1 and 64),
  -- 1re, 2e ou 3e étoile du couloir : une ligne chacune, jamais retirée.
  rang       smallint not null check (rang between 1 and 3),
  gagnee_le  timestamptz not null default now(),
  primary key (eleve_id, contenu_id, couloir_id, rang)
);
comment on table public.etoiles_gagnees is 'Une ligne par étoile gagnée, écrite par la base à chaque progrès (classement de la semaine).';
create index etoiles_gagnees_contenu_id_idx on public.etoiles_gagnees (contenu_id);

alter table public.etoiles_gagnees enable row level security;
revoke all on public.etoiles_gagnees from anon, authenticated;
grant select on public.etoiles_gagnees to authenticated;
grant select, insert, update, delete on public.etoiles_gagnees to service_role;
create policy "etoiles_gagnees : lire les siennes, celles de son enfant, ou tout pour l'admin"
  on public.etoiles_gagnees for select to authenticated
  using (eleve_id = (select auth.uid()) or (select prive.est_parent_de(eleve_id)) or (select prive.est_admin()));
-- Aucune écriture côté client : seul le déclencheur ci-dessous écrit.

create or replace function prive.noter_etoiles()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.etoiles_gagnees (eleve_id, contenu_id, couloir_id, rang, gagnee_le)
  select new.eleve_id, new.contenu_id, new.couloir_id, r, least(coalesce(new.dernier_passage, new.maj), now())
  from generate_series(1, prive.etoiles_couloir(new.tentatives, new.meilleur_score)) as r
  on conflict do nothing;
  return null;
end;
$$;
revoke all on function prive.noter_etoiles() from public, anon, authenticated;

create trigger progression_couloirs_noter_etoiles
  after insert or update of tentatives, meilleur_score on public.progression_couloirs
  for each row execute function prive.noter_etoiles();

-- Étoiles déjà gagnées : datées du dernier passage.
insert into public.etoiles_gagnees (eleve_id, contenu_id, couloir_id, rang, gagnee_le)
select p.eleve_id, p.contenu_id, p.couloir_id, r, least(coalesce(p.dernier_passage, p.maj), now())
from public.progression_couloirs p
cross join lateral generate_series(1, prive.etoiles_couloir(p.tentatives, p.meilleur_score)) as r
on conflict do nothing;

-- --- Classement ----------------------------------------------------------------------------
-- Vide si l'appelant n'est pas élève, si le classement de sa classe est fermé, ou
-- si son parent a refusé (on ne voit pas les autres sans être vu).
-- Trophées : mêmes règles que js/progression/trophees.js.
create or replace function prive.classement_classe()
returns table (est_moi boolean, pseudo text, teinte text, accessoires text[],
               etoiles integer, etoiles_semaine integer, trophees integer)
language sql
stable
security definer
set search_path = ''
as $$
  with appelant as (
    select p.id, p.classe_id
    from public.profils p
    join public.classes c on c.id = p.classe_id and c.classement_actif
    where p.id = (select auth.uid())
      and p.role = 'eleve'
      and not exists (select 1 from public.refus_classement r where r.eleve_id = p.id)
  ),
  eleves as (
    select p.id, p.pseudo
    from public.profils p
    join appelant a on a.classe_id = p.classe_id
    where p.role = 'eleve'
      and not exists (select 1 from public.refus_classement r where r.eleve_id = p.id)
  ),
  -- Chapitres que la classe voit, et leurs couloirs.
  couloirs as (
    select c.id as contenu_id, co ->> 'id' as couloir_id, co ->> 'type' as type, co -> 'cartes' as cartes
    from public.contenus c
    cross join lateral jsonb_array_elements(c.donnees -> 'couloirs') as co
    where c.publie
      and (c.commun or exists (
        select 1 from public.classe_contenus cc join appelant a on a.classe_id = cc.classe_id
        where cc.contenu_id = c.id))
  ),
  -- Lundi 0 h, heure de Paris.
  semaine as (
    select date_trunc('week', now() at time zone 'Europe/Paris') at time zone 'Europe/Paris' as debut
  ),
  par_couloir as (
    select e.id as eleve_id, x.contenu_id, count(g.rang) as n,
           count(g.rang) filter (where g.gagnee_le >= (select debut from semaine)) as n_semaine
    from eleves e
    cross join couloirs x
    left join public.etoiles_gagnees g
      on g.eleve_id = e.id and g.contenu_id = x.contenu_id and g.couloir_id = x.couloir_id
    where x.type <> 'bilan'
    group by e.id, x.contenu_id, x.couloir_id
  ),
  par_chapitre as (
    select eleve_id, contenu_id, sum(n) as n, sum(n_semaine) as n_semaine,
           bool_and(n >= 1) as fini, bool_and(n >= 3) as parfait
    from par_couloir group by eleve_id, contenu_id
  ),
  totaux as (
    select eleve_id, sum(n)::integer as n, sum(n_semaine)::integer as n_semaine,
           bool_or(fini) as un_fini, bool_or(parfait) as un_parfait
    from par_chapitre group by eleve_id
  ),
  records as (
    select p.eleve_id, max(p.meilleure_serie) as serie,
           bool_or(x.type = 'bilan' and p.meilleur_score >= 100) as bilan_parfait
    from public.progression_couloirs p
    join eleves e on e.id = p.eleve_id
    join couloirs x on x.contenu_id = p.contenu_id and x.couloir_id = p.couloir_id
    group by p.eleve_id
  ),
  cartes_sues as (
    select p.eleve_id, count(*) as n
    from public.progression_cartes p
    join eleves e on e.id = p.eleve_id
    where p.boite >= 4
      and exists (
        select 1 from couloirs x
        where x.contenu_id = p.contenu_id and x.type = 'cartes'
          and x.cartes @> jsonb_build_array(jsonb_build_object('id', p.carte_id)))
    group by p.eleve_id
  ),
  -- Plus longue suite de jours : des jours consécutifs ont la même différence avec leur rang.
  jours as (
    select eleve_id, max(n) as record
    from (
      select s.eleve_id, count(*) as n
      from (
        select j.eleve_id, j.jour - (row_number() over (partition by j.eleve_id order by j.jour))::integer as suite
        from public.jours_actifs j join eleves e on e.id = j.eleve_id
      ) s
      group by s.eleve_id, s.suite
    ) t
    group by eleve_id
  )
  select e.id = (select id from appelant), e.pseudo, coalesce(t.teinte, 'vert'), coalesce(t.accessoires, '{}'),
         coalesce(s.n, 0), coalesce(s.n_semaine, 0),
         (coalesce(s.n, 0) >= 1)::integer
         + (coalesce(j.record, 0) >= 3)::integer
         + coalesce(s.un_fini, false)::integer
         + (coalesce(c.n, 0) >= 50)::integer
         + coalesce(s.un_parfait, false)::integer
         + (coalesce(j.record, 0) >= 7)::integer
         + (coalesce(r.serie, 0) >= 10)::integer
         + (exists (select 1 from public.envois v where v.eleve_id = e.id))::integer
         + coalesce(r.bilan_parfait, false)::integer
  from eleves e
  left join public.tenues t on t.eleve_id = e.id
  left join totaux s on s.eleve_id = e.id
  left join records r on r.eleve_id = e.id
  left join cartes_sues c on c.eleve_id = e.id
  left join jours j on j.eleve_id = e.id;
$$;
revoke all on function prive.classement_classe() from public, anon;
grant execute on function prive.classement_classe() to authenticated;

-- Porte d'entrée de l'API : la fonction ci-dessus est dans un schéma non exposé.
create or replace function public.classement_classe()
returns table (est_moi boolean, pseudo text, teinte text, accessoires text[],
               etoiles integer, etoiles_semaine integer, trophees integer)
language sql
stable
security invoker
set search_path = ''
as $$
  select * from prive.classement_classe();
$$;
revoke all on function public.classement_classe() from public, anon;
grant execute on function public.classement_classe() to authenticated;
