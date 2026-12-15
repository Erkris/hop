-- =============================================================================
-- Hop · Migration : création de chapitres par IA, étape 1 (réglages et journal)
-- -----------------------------------------------------------------------------
-- Tout est réservé à l'admin (RLS) ; les Edge Functions écrivent le journal
-- avec la clé secret.
--   reglages_ia  : une seule ligne : modèles, effort, budget mensuel en €, taux $→€
--   prix_modeles : prix indicatifs en $ par million de tokens, modifiables ; sert
--                  aussi de liste de secours si l'API Models d'Anthropic ne répond pas
--   appels_ia    : journal de chaque appel (tokens, coût estimé, statut)
-- Budget : avant chaque appel, la fonction serveur réserve le coût maximal
-- possible (reserver_appel_ia) ; au-delà du budget du mois, l'appel est refusé.
-- La clé API Anthropic n'est JAMAIS en base : secret ANTHROPIC_API_KEY des fonctions.
-- =============================================================================

-- --- Prix des modèles --------------------------------------------------------------
create table public.prix_modeles (
  modele                  text primary key check (modele ~ '^[a-z0-9][a-z0-9.-]{1,79}$'),
  nom                     text not null check (char_length(nom) between 1 and 80),
  prix_entree_usd         numeric(10, 4) not null check (prix_entree_usd >= 0),
  prix_sortie_usd         numeric(10, 4) not null check (prix_sortie_usd >= 0),
  prix_cache_ecriture_usd numeric(10, 4) not null check (prix_cache_ecriture_usd >= 0),
  prix_cache_lecture_usd  numeric(10, 4) not null check (prix_cache_lecture_usd >= 0),
  ordre                   smallint not null default 100,
  maj                     timestamptz not null default now()
);
comment on table public.prix_modeles is
  'Prix indicatifs en dollars par million de tokens (modifiables dans Réglages IA). Liste de secours des modèles.';

-- Tarifs publiés par Anthropic en décembre 2026 (à corriger dans l'écran s'ils changent).
insert into public.prix_modeles (modele, nom, prix_entree_usd, prix_sortie_usd, prix_cache_ecriture_usd, prix_cache_lecture_usd, ordre) values
  ('claude-opus-5-5',   'Claude Opus 5.5',   4.00, 20.00, 5.00,  0.20, 10),
  ('claude-sonnet-5-5', 'Claude Sonnet 5.5', 2.00, 10.00, 2.50,  0.10, 20),
  ('claude-haiku-5-5',  'Claude Haiku 5.5',  0.10,  0.50, 0.125, 0.01, 30);

-- --- Réglages (une seule ligne) ---------------------------------------------------
create table public.reglages_ia (
  id                   boolean primary key default true check (id),
  modele_creation      text not null references public.prix_modeles (modele) on update cascade,
  modele_verification  text not null references public.prix_modeles (modele) on update cascade,
  effort_creation      text not null default 'high' check (effort_creation in ('low', 'medium', 'high', 'xhigh', 'max')),
  effort_verification  text not null default 'high' check (effort_verification in ('low', 'medium', 'high', 'xhigh', 'max')),
  budget_mensuel_eur   numeric(8, 2) not null default 10 check (budget_mensuel_eur between 0 and 1000),
  -- 1 $ = taux €. Par défaut 1 : le coût en euros est un peu surestimé, jamais sous-estimé.
  taux_usd_eur         numeric(6, 4) not null default 1 check (taux_usd_eur > 0 and taux_usd_eur < 10),
  maj                  timestamptz not null default now()
);
comment on table public.reglages_ia is 'Réglages de la création par IA (une seule ligne). La clé API n''est jamais ici.';

insert into public.reglages_ia (modele_creation, modele_verification) values ('claude-opus-5-5', 'claude-opus-5-5');

create trigger reglages_ia_maj before update on public.reglages_ia
  for each row execute function prive.toucher_maj();
create trigger prix_modeles_maj before update on public.prix_modeles
  for each row execute function prive.toucher_maj();

-- --- Journal des appels -----------------------------------------------------------
create table public.appels_ia (
  id                    uuid primary key default gen_random_uuid(),
  cree_le               timestamptz not null default now(),
  type                  text not null check (type in ('plan', 'couloir', 'correction', 'retouche', 'verification', 'complement')),
  modele_demande        text not null check (char_length(modele_demande) between 1 and 80),
  modele_utilise        text check (char_length(modele_utilise) between 1 and 80),
  tokens_entree         integer not null default 0 check (tokens_entree >= 0),
  tokens_sortie         integer not null default 0 check (tokens_sortie >= 0),
  tokens_cache_ecriture integer not null default 0 check (tokens_cache_ecriture >= 0),
  tokens_cache_lecture  integer not null default 0 check (tokens_cache_lecture >= 0),
  -- Coût maximal réservé avant l'appel, puis coût estimé d'après l'usage réel.
  reserve_eur           numeric(10, 4) not null default 0 check (reserve_eur >= 0),
  cout_estime_eur       numeric(10, 4) check (cout_estime_eur >= 0),
  statut                text not null default 'en_cours' check (statut in ('en_cours', 'ok', 'erreur', 'refus_modele')),
  message               text check (char_length(message) <= 500),
  generation_id         uuid,
  contenu_id            uuid references public.contenus (id) on delete set null,
  fini_le               timestamptz
);
comment on table public.appels_ia is 'Journal des appels à l''API Anthropic (sans aucune donnée d''élève).';
create index appels_ia_cree_le_idx on public.appels_ia (cree_le desc);
create index appels_ia_contenu_id_idx on public.appels_ia (contenu_id);

-- --- Droits : admin seulement ---------------------------------------------------------
alter table public.prix_modeles enable row level security;
alter table public.reglages_ia enable row level security;
alter table public.appels_ia enable row level security;

revoke all on public.prix_modeles, public.reglages_ia, public.appels_ia from anon, authenticated;
grant select, insert, update, delete on public.prix_modeles to authenticated;
grant select, update on public.reglages_ia to authenticated;
grant select on public.appels_ia to authenticated;

create policy "prix_modeles : l'admin gère" on public.prix_modeles
  for all to authenticated using ((select prive.est_admin())) with check ((select prive.est_admin()));
create policy "reglages_ia : l'admin lit" on public.reglages_ia
  for select to authenticated using ((select prive.est_admin()));
create policy "reglages_ia : l'admin modifie" on public.reglages_ia
  for update to authenticated using ((select prive.est_admin())) with check ((select prive.est_admin()));
create policy "appels_ia : l'admin lit" on public.appels_ia
  for select to authenticated using ((select prive.est_admin()));

-- --- Budget ------------------------------------------------------------------------
-- Dépense du mois (heure de Paris) : coûts estimés des appels finis, plus les
-- réservations en cours de moins de 15 minutes (une fonction interrompue ne
-- bloque pas le budget indéfiniment).
create or replace function prive.depense_ia_mois()
returns numeric
language sql
stable
set search_path = ''
as $$
  select coalesce(sum(case when a.statut = 'en_cours' then a.reserve_eur else coalesce(a.cout_estime_eur, 0) end), 0)
  from public.appels_ia a
  where a.cree_le >= (date_trunc('month', now() at time zone 'Europe/Paris') at time zone 'Europe/Paris')
    and (a.statut <> 'en_cours' or a.cree_le > now() - interval '15 minutes');
$$;

-- Pour l'écran Réglages IA (admin) : budget, dépense et reste du mois.
create or replace function public.budget_ia()
returns table (budget_eur numeric, depense_eur numeric)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not (select prive.est_admin()) then
    raise exception 'Réservé à l''administrateur' using errcode = '42501';
  end if;
  return query select r.budget_mensuel_eur, round(prive.depense_ia_mois(), 4) from public.reglages_ia r;
end;
$$;
revoke all on function public.budget_ia() from public, anon;
grant execute on function public.budget_ia() to authenticated;

-- Réserve le coût maximal d'un appel (clé secret seulement : Edge Functions).
-- Refus (hint budget_atteint) si dépense du mois + réservation > budget.
-- Verrou transactionnel : deux appels simultanés ne dépassent pas le budget à eux deux.
create or replace function public.reserver_appel_ia(
  p_type text, p_modele text, p_reserve_eur numeric, p_generation_id uuid default null, p_contenu_id uuid default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  budget numeric;
  depense numeric;
  nouvel uuid;
begin
  perform pg_advisory_xact_lock(hashtext('hop:budget_ia'));
  select r.budget_mensuel_eur into budget from public.reglages_ia r;
  depense := prive.depense_ia_mois();
  if depense + p_reserve_eur > budget then
    raise exception 'Budget IA du mois atteint (% € dépensés sur % €). Augmentez-le dans Réglages IA ou attendez le 1er du mois.',
      to_char(depense, 'FM999990.00'), to_char(budget, 'FM999990.00')
      using errcode = 'P0001', hint = 'budget_atteint';
  end if;
  insert into public.appels_ia (type, modele_demande, reserve_eur, generation_id, contenu_id)
  values (p_type, p_modele, p_reserve_eur, p_generation_id, p_contenu_id)
  returning id into nouvel;
  return nouvel;
end;
$$;
revoke all on function public.reserver_appel_ia(text, text, numeric, uuid, uuid) from public, anon, authenticated;
grant execute on function public.reserver_appel_ia(text, text, numeric, uuid, uuid) to service_role;
