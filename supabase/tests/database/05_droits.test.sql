-- =============================================================================
-- Tests · droits par rôle sur les tables (identiques en local et en production)
-- =============================================================================
begin;
create extension if not exists pgtap with schema extensions;
select plan(16);

-- service_role (serveur uniquement) : lecture et écriture partout.
select table_privs_are('public', t, 'service_role', array['SELECT', 'INSERT', 'UPDATE', 'DELETE', 'REFERENCES', 'TRIGGER', 'TRUNCATE'],
  format('service_role a les droits complets sur %s', t))
from unnest(array['profils', 'contenus', 'progression_cartes', 'progression_couloirs', 'envois']) as t;

-- anon (visiteur non connecté) : aucun droit.
select table_privs_are('public', t, 'anon', array[]::text[], format('anon n''a aucun droit sur %s', t))
from unnest(array['profils', 'contenus', 'progression_cartes', 'progression_couloirs', 'envois']) as t;

-- authenticated : seulement ce que la RLS filtre ensuite.
select table_privs_are('public', 'profils', 'authenticated', array['SELECT'], 'profils : lecture seule pour les connectés');
select table_privs_are('public', 'contenus', 'authenticated', array['SELECT', 'INSERT', 'UPDATE', 'DELETE'], 'contenus : écriture filtrée par la RLS (admin)');
select table_privs_are('public', 'progression_cartes', 'authenticated', array['SELECT', 'INSERT', 'UPDATE'], 'progression_cartes : pas de suppression');
select table_privs_are('public', 'progression_couloirs', 'authenticated', array['SELECT', 'INSERT', 'UPDATE'], 'progression_couloirs : pas de suppression');
-- envois : UPDATE seulement sur certaines colonnes (droit de colonne, absent d'ici).
select table_privs_are('public', 'envois', 'authenticated', array['SELECT', 'INSERT', 'DELETE'], 'envois : pas de modification de toute la ligne');
select is(
  (select array_agg(column_name::text order by column_name) from information_schema.column_privileges
   where table_schema = 'public' and table_name = 'envois' and grantee = 'authenticated' and privilege_type = 'UPDATE'),
  array['contenu_id', 'message_admin', 'statut'],
  'envois : seules statut, contenu_id et message_admin sont modifiables (et la RLS réserve cela à l''admin)');

select * from finish();
rollback;
