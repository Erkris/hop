-- =============================================================================
-- Hop · Migration 6 : stockage privé des photos de cours
-- -----------------------------------------------------------------------------
-- Bucket privé « envois » : jamais de lien public. L'admin obtient des liens
-- signés de courte durée. Chemin : {eleve_id}/{envoi_id}/{n}.jpg
-- =============================================================================

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('envois', 'envois', false, 2 * 1024 * 1024, array['image/jpeg'])
on conflict (id) do update set
  public             = false,
  file_size_limit    = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

-- -----------------------------------------------------------------------------
-- Règles d'accès
--   Élève  : déposer dans son dossier (pas de lecture, pas de remplacement)
--   Parent : aucun accès
--   Admin  : lire, supprimer
-- -----------------------------------------------------------------------------
create policy "envois (photos) : l'élève dépose dans son dossier"
  on storage.objects
  for insert
  to authenticated
  with check (
    bucket_id = 'envois'
    and (select prive.est_eleve())
    and (storage.foldername(name))[1] = (select auth.uid())::text
    and name ~ '^[0-9a-f-]{36}/[0-9a-f-]{36}/[0-9]{1,2}\.jpg$'
  );

create policy "envois (photos) : l'admin lit"
  on storage.objects
  for select
  to authenticated
  using (bucket_id = 'envois' and (select prive.est_admin()));

create policy "envois (photos) : l'admin supprime"
  on storage.objects
  for delete
  to authenticated
  using (bucket_id = 'envois' and (select prive.est_admin()));
