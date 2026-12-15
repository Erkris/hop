-- =============================================================================
-- Hop · Migration : création de chapitres par IA, étape 2 (générations)
-- -----------------------------------------------------------------------------
--   generations : brouillons créés par l'IA depuis des photos de cours (envoi
--                 d'élève ou photos déposées par l'admin). Le travail avance
--                 étape par étape (plan, puis un couloir par appel), chaque
--                 étape lancée par l'écran admin (fonction generer-contenu).
--   photos-ia   : stockage privé des photos déposées par l'admin.
-- Tout est réservé à l'admin ; les fonctions serveur écrivent avec la clé secret.
-- =============================================================================

-- Droits explicites de service_role (les projets récents ne les accordent plus
-- d'office, alors que la pile locale le fait) : tables de l'étape 1 comprises.
grant select, insert, update, delete on public.reglages_ia, public.prix_modeles, public.appels_ia to service_role;

create table public.generations (
  id             uuid primary key default gen_random_uuid(),
  cree_le        timestamptz not null default now(),
  maj            timestamptz not null default now(),
  type           text not null default 'creation' check (type in ('creation', 'complement')),
  statut         text not null default 'en_cours' check (statut in ('en_cours', 'a_relire', 'erreur', 'publiee', 'abandonnee')),
  -- Étape affichée (« Couloir 3 sur 7 : … ») et dernière erreur.
  etape          text check (char_length(etape) <= 200),
  erreur         text check (char_length(erreur) <= 500),
  -- Une étape en cours d'exécution (verrou ; libéré à la fin de l'étape).
  occupe_depuis  timestamptz,
  envoi_id       uuid references public.envois (id) on delete set null,
  contenu_id     uuid references public.contenus (id) on delete set null,
  -- Chemins « bucket/chemin » des photos (stockage envois ou photos-ia).
  photos         text[] not null default '{}' check (cardinality(photos) <= 20),
  texte          text check (char_length(texte) <= 20000),
  niveau         text not null default '6e' check (niveau ~ '^[a-z0-9]{1,10}$'),
  matiere        text not null check (char_length(matiere) between 1 and 60),
  chapitre       text not null check (char_length(chapitre) between 1 and 120),
  consigne       text check (char_length(consigne) <= 2000),
  plan           jsonb,
  brouillon      jsonb,
  -- Demande en langage naturel sur un couloir : { couloir_id, demande }.
  retouche       jsonb,
  version_depart integer,
  constraint generations_photos_ou_texte check (cardinality(photos) > 0 or (texte is not null and char_length(btrim(texte)) > 0))
);
comment on table public.generations is 'Brouillons de chapitres créés par IA (admin seulement). Aucune donnée d''élève.';
create index generations_envoi_id_idx on public.generations (envoi_id);
create index generations_contenu_id_idx on public.generations (contenu_id);
create index generations_cree_le_idx on public.generations (cree_le desc);

create trigger generations_maj before update on public.generations
  for each row execute function prive.toucher_maj();

alter table public.appels_ia
  add constraint appels_ia_generation_id_fkey foreign key (generation_id) references public.generations (id) on delete set null;
create index appels_ia_generation_id_idx on public.appels_ia (generation_id);

alter table public.generations enable row level security;
revoke all on public.generations from anon, authenticated;
-- L'admin lit, corrige le brouillon à la main, abandonne ou marque publiée ;
-- la création et les étapes passent par la fonction generer-contenu.
grant select, update (statut, brouillon, contenu_id, erreur) on public.generations to authenticated;
grant select, insert, update, delete on public.generations to service_role;

create policy "generations : l'admin lit" on public.generations
  for select to authenticated using ((select prive.est_admin()));
create policy "generations : l'admin modifie" on public.generations
  for update to authenticated using ((select prive.est_admin())) with check ((select prive.est_admin()));

-- --- Stockage des photos déposées par l'admin -------------------------------------
-- Chemin : {generation_ou_lot}/{n}.jpg ; jamais de lien public.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('photos-ia', 'photos-ia', false, 2 * 1024 * 1024, array['image/jpeg'])
on conflict (id) do update set
  public             = false,
  file_size_limit    = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

create policy "photos-ia : l'admin dépose"
  on storage.objects for insert to authenticated
  with check (bucket_id = 'photos-ia' and (select prive.est_admin()) and name ~ '^[0-9a-f-]{36}/[0-9]{1,2}\.jpg$');
create policy "photos-ia : l'admin lit"
  on storage.objects for select to authenticated
  using (bucket_id = 'photos-ia' and (select prive.est_admin()));
create policy "photos-ia : l'admin supprime"
  on storage.objects for delete to authenticated
  using (bucket_id = 'photos-ia' and (select prive.est_admin()));
