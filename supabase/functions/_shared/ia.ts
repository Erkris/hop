// =============================================================================
// Hop · création par IA : client Anthropic, budget et journal (Edge Functions)
// -----------------------------------------------------------------------------
// SÉCURITÉ
// - La clé est lue UNIQUEMENT dans le secret ANTHROPIC_API_KEY. Elle n'est
//   jamais renvoyée au navigateur, ni écrite dans un journal : les erreurs de
//   l'API sont résumées (statut + message court) avant tout console.error.
// - ANTHROPIC_BASE_URL ne sert qu'aux tests (faux serveur Anthropic local).
// - Aucune donnée d'élève n'est envoyée : seulement photos de cours, consignes,
//   format et chapitre.
// BUDGET
// - Avant l'appel : tokens d'entrée comptés par l'API (gratuit), coût maximal
//   réservé par reserver_appel_ia (refus clair si le budget du mois est atteint).
// - Après l'appel : coût estimé d'après l'usage réel, modèle réellement utilisé
//   (repli automatique d'Anthropic si le modèle demandé refuse).
// =============================================================================

import Anthropic from 'npm:@anthropic-ai/sdk@1.20.0';
import type { SupabaseClient } from 'npm:@supabase/supabase-js@2.120.0';
import { ErreurHop } from './hop.ts';
import { coutEur, reserveEur, prixDe, tokensDe } from './ia-calculs.js';

/** Repli automatique côté serveur d'Anthropic en cas de refus du modèle (choix validé). */
const BETA_REPLI = 'server-side-fallback-2026-07-01';

export type TypeAppel = 'plan' | 'couloir' | 'correction' | 'retouche' | 'verification' | 'complement';

export interface Prix {
  modele: string; nom: string; ordre?: number;
  prix_entree_usd: number; prix_sortie_usd: number; prix_cache_ecriture_usd: number; prix_cache_lecture_usd: number;
}
export interface Reglages {
  modele_creation: string; modele_verification: string;
  effort_creation: string; effort_verification: string;
  budget_mensuel_eur: number; taux_usd_eur: number;
}

/** Client Anthropic ; erreur claire (sans détail) si le secret n'est pas défini. */
export function clientAnthropic() {
  const apiKey = Deno.env.get('ANTHROPIC_API_KEY');
  if (!apiKey) throw new ErreurHop(503, 'La création par IA n\'est pas configurée (clé API absente côté serveur).');
  const baseURL = Deno.env.get('ANTHROPIC_BASE_URL') || undefined;
  return new Anthropic({ apiKey, baseURL, maxRetries: 2, timeout: 140_000 });
}

/** Résumé d'une erreur de l'API, sans en-têtes ni corps de requête (donc sans la clé). */
export function resumerErreur(e: unknown) {
  if (e instanceof Anthropic.APIError) return `API Anthropic ${e.status ?? '?'} : ${String(e.message).slice(0, 200)}`;
  if (e instanceof Error) return e.message.slice(0, 200);
  return 'Erreur inconnue';
}

export async function chargerReglages(admin: SupabaseClient) {
  const [r, p] = await Promise.all([
    admin.from('reglages_ia').select('modele_creation, modele_verification, effort_creation, effort_verification, budget_mensuel_eur, taux_usd_eur').single(),
    admin.from('prix_modeles').select('modele, nom, ordre, prix_entree_usd, prix_sortie_usd, prix_cache_ecriture_usd, prix_cache_lecture_usd'),
  ]);
  if (r.error) throw r.error;
  if (p.error) throw p.error;
  return { reglages: r.data as Reglages, prix: (p.data ?? []) as Prix[] };
}

export interface Appel {
  type: TypeAppel;
  modele: string;
  effort: string;
  maxSortie: number; // max_tokens (réflexion comprise)
  system: Anthropic.Messages.TextBlockParam[];
  messages: Anthropic.Messages.MessageParam[];
  schema?: Record<string, unknown>; // sortie structurée (output_config.format)
  generationId?: string | null;
  contenuId?: string | null;
}

/**
 * Appelle Claude avec contrôle du budget et journal.
 * Renvoie le message final et, avec un schéma, le JSON produit.
 */
export async function appelerClaude(admin: SupabaseClient, appel: Appel) {
  const { reglages, prix: table } = await chargerReglages(admin);
  const prix = prixDe(appel.modele, table);
  if (!prix) throw new ErreurHop(400, `Pas de prix pour le modèle ${appel.modele} : ajoutez-le dans Réglages IA.`);
  const client = clientAnthropic();

  const parametres = {
    model: appel.modele,
    max_tokens: appel.maxSortie,
    system: appel.system,
    messages: appel.messages,
    output_config: {
      effort: appel.effort,
      ...(appel.schema ? { format: { type: 'json_schema', schema: appel.schema } } : {}),
    },
  };

  // 1. Comptage (gratuit) puis réservation du coût maximal.
  let tokensEntree: number;
  try {
    const compte = await client.messages.countTokens({ model: parametres.model, system: parametres.system, messages: parametres.messages });
    tokensEntree = compte.input_tokens;
  } catch (e) {
    console.error('Comptage des tokens :', resumerErreur(e));
    throw new ErreurHop(502, 'Le service d\'IA ne répond pas. Réessayez dans un instant.');
  }
  const reserve = reserveEur({ tokensEntree, maxSortie: appel.maxSortie }, prix, reglages.taux_usd_eur);
  const { data: appelId, error: eRes } = await admin.rpc('reserver_appel_ia', {
    p_type: appel.type, p_modele: appel.modele, p_reserve_eur: reserve,
    p_generation_id: appel.generationId ?? null, p_contenu_id: appel.contenuId ?? null,
  });
  if (eRes) {
    if (eRes.hint === 'budget_atteint') throw new ErreurHop(402, eRes.message);
    throw eRes;
  }

  // 2. Appel en streaming (évite les délais d'attente), repli automatique en cas de refus.
  const cloturer = (champs: Record<string, unknown>) =>
    admin.from('appels_ia').update({ ...champs, fini_le: new Date().toISOString() }).eq('id', appelId);
  let message: Anthropic.Beta.Messages.BetaMessage;
  try {
    // deno-lint-ignore no-explicit-any
    const flux = client.beta.messages.stream({ ...parametres, betas: [BETA_REPLI], fallbacks: 'default' } as any);
    message = await flux.finalMessage();
  } catch (e) {
    const resume = resumerErreur(e);
    console.error('Appel IA :', resume);
    await cloturer({ statut: 'erreur', cout_estime_eur: 0, message: resume });
    throw new ErreurHop(502, 'Le service d\'IA a renvoyé une erreur. Réessayez dans un instant.');
  }

  // 3. Coût réel (au prix du modèle qui a réellement répondu, s'il est connu).
  const prixReel = prixDe(message.model, table) ?? prix;
  const refus = message.stop_reason === 'refusal';
  await cloturer({
    ...tokensDe(message.usage),
    modele_utilise: message.model,
    cout_estime_eur: coutEur(message.usage, prixReel, reglages.taux_usd_eur),
    statut: refus ? 'refus_modele' : 'ok',
    message: refus ? 'Le modèle a refusé la demande.' : message.stop_reason === 'max_tokens' ? 'Réponse coupée (limite de longueur).' : null,
  });
  if (refus) throw new ErreurHop(422, 'Le modèle a refusé de traiter ces photos. Vérifiez qu\'il s\'agit bien d\'un cours.');
  if (message.stop_reason === 'max_tokens') throw new ErreurHop(422, 'La réponse de l\'IA a été coupée (trop longue). Réessayez.');

  let json: unknown = null;
  if (appel.schema) {
    const texte = texteReponse(message);
    try {
      json = JSON.parse(texte);
    } catch {
      throw new ErreurHop(422, 'La réponse de l\'IA n\'est pas un JSON lisible. Réessayez.');
    }
  }
  return { message, json, appelId: appelId as string };
}

/** Texte d'une réponse du modèle (blocs de texte mis bout à bout). */
export function texteReponse(message: { content: { type: string }[] }) {
  return message.content.filter((b) => b.type === 'text').map((b) => (b as unknown as { text: string }).text).join('');
}
