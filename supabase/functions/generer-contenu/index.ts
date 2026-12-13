// =============================================================================
// Hop · generer-contenu (admin seulement)
// Crée un chapitre avec l'IA à partir des photos (ou du texte) d'un cours.
// Le travail avance une étape par appel (plan, puis un couloir), en arrière-plan
// (EdgeRuntime.waitUntil) pour rester sous la limite de durée des fonctions ;
// l'écran admin suit la table generations et relance l'étape suivante.
// Corps : { action, ... }
//   demarrer  { envoi_id }                                → { generation_id }
//   demarrer  { photos: ["photos-ia/<lot>/<n>.jpg"], matiere, chapitre, niveau? } → { generation_id }
//   avancer   { generation_id }                           → { lance: boolean }
//   reprendre { generation_id }   (après une erreur)       → { lance }
//   regenerer { generation_id, consigne? }                → { lance }
//   retoucher { generation_id, couloir_id, demande }      → { lance }
// Aucune donnée d'élève n'est envoyée à l'API : photos ou texte du cours,
// matière, titre du chapitre, consignes.
// =============================================================================

import type { SupabaseClient } from 'npm:@supabase/supabase-js@2.120.0';
import { pointDAcces, ErreurHop, identifiant, texte } from '../_shared/hop.ts';
import { appelerClaude, chargerReglages, texteReponse } from '../_shared/ia.ts';
import {
  systeme, blocsCours, SCHEMA_PLAN, demandePlan, verifierPlan, demandeCouloir, demandeRetouche, messagesCouloir,
  extraireJson, validerCouloir, prochaineEtape, libelleEtape, assembler, CORRECTIONS_MAX,
} from '../_shared/ia-contenu.js';
import { valider } from '../_shared/commun/contenu/valider.js';
import { FORMAT_CONTENU } from '../_shared/commun/format-contenu.js';
import { EXEMPLE_CONTENU } from '../_shared/commun/exemple-contenu.js';

declare const EdgeRuntime: { waitUntil(p: Promise<unknown>): void };

const PHOTO_IA = /^photos-ia\/[0-9a-f-]{36}\/[0-9]{1,2}\.jpg$/;
// Une étape dure au plus ~150 s (plan gratuit) : au-delà, le verrou est considéré abandonné.
const VERROU_S = 170;
const SORTIE_PLAN = 8000;
const SORTIE_COULOIR = 16000;

type Generation = Record<string, any>; // deno-lint-ignore no-explicit-any

// --- Démarrage ---------------------------------------------------------------------

async function demarrer(admin: SupabaseClient, corps: Record<string, unknown>) {
  let ligne: Record<string, unknown>;
  if (corps.envoi_id !== undefined) {
    const envoiId = identifiant(corps.envoi_id);
    // Une création déjà en cours pour cet envoi : on la reprend.
    const { data: existante } = await admin.from('generations').select('id').eq('envoi_id', envoiId)
      .in('statut', ['en_cours', 'a_relire', 'erreur']).order('cree_le', { ascending: false }).limit(1).maybeSingle();
    if (existante) return existante.id as string;
    const { data: e, error } = await admin.from('envois').select('id, matiere, chapitre, photos, texte, statut').eq('id', envoiId).maybeSingle();
    if (error) throw error;
    if (!e) throw new ErreurHop(404, 'Envoi introuvable.');
    if (!e.photos.length && !e.texte) throw new ErreurHop(400, 'Cet envoi n\'a plus de photos ni de texte.');
    // Seulement le cours : pas d'eleve_id, pas de pseudo.
    ligne = { envoi_id: e.id, matiere: e.matiere, chapitre: e.chapitre, photos: e.photos.map((p: string) => `envois/${p}`), texte: e.texte };
    if (e.statut === 'recu') await admin.from('envois').update({ statut: 'en_cours' }).eq('id', e.id);
  } else {
    const photos = Array.isArray(corps.photos) ? corps.photos : [];
    if (!photos.length || photos.length > 20 || !photos.every((p) => typeof p === 'string' && PHOTO_IA.test(p))) {
      throw new ErreurHop(400, 'Photos invalides (1 à 20).');
    }
    const niveau = String(corps.niveau ?? '6e').trim().toLowerCase();
    if (!/^[a-z0-9]{1,10}$/.test(niveau)) throw new ErreurHop(400, 'Niveau invalide (ex. 6e).');
    ligne = { photos, matiere: texte(corps.matiere, 'Matière', 60), chapitre: texte(corps.chapitre, 'Chapitre', 120), niveau };
  }
  const { data, error } = await admin.from('generations').insert({ ...ligne, etape: 'Plan du chapitre' }).select('id').single();
  if (error) throw error;
  return data.id as string;
}

// --- Exécution d'une étape -----------------------------------------------------------

/** Prend le verrou de la génération (si elle est en cours et libre) et lance l'étape suivante. */
async function lancer(admin: SupabaseClient, id: string) {
  const limite = new Date(Date.now() - VERROU_S * 1000).toISOString();
  const { data: gen, error } = await admin.from('generations').update({ occupe_depuis: new Date().toISOString() })
    .eq('id', id).eq('statut', 'en_cours').or(`occupe_depuis.is.null,occupe_depuis.lt.${limite}`)
    .select('*').maybeSingle();
  if (error) throw error;
  if (!gen) return false;
  EdgeRuntime.waitUntil(executer(admin, gen));
  return true;
}

async function executer(admin: SupabaseClient, gen: Generation) {
  const maj = async (champs: Record<string, unknown>) => {
    const { error } = await admin.from('generations').update(champs).eq('id', gen.id);
    if (error) console.error('Génération', gen.id, ':', error.message);
  };
  try {
    const { reglages } = await chargerReglages(admin);
    const etape = prochaineEtape(gen);
    if (!etape) { await maj({ statut: 'a_relire', etape: null, occupe_depuis: null }); return; }
    const sys = systeme(FORMAT_CONTENU, EXEMPLE_CONTENU);
    const cours = blocsCours({ ...gen, photos: await chargerPhotos(admin, gen.photos) });
    const commun = { modele: reglages.modele_creation, effort: reglages.effort_creation, system: sys, generationId: gen.id };

    if (etape.type === 'plan') {
      const { json } = await appelerClaude(admin, {
        ...commun, type: 'plan', maxSortie: SORTIE_PLAN, schema: SCHEMA_PLAN,
        messages: [{ role: 'user', content: [...cours, { type: 'text', text: demandePlan() }] }],
      });
      const erreurs = verifierPlan(json);
      if (erreurs.length) throw new ErreurHop(422, `Plan proposé incorrect : ${erreurs.slice(0, 3).join(' ; ')}`);
      await maj({ plan: json, brouillon: null, etape: libelleEtape(json, 0), erreur: null, occupe_depuis: null });
      return;
    }

    const plan = gen.plan;
    const couloirs: Generation[] = gen.brouillon?.couloirs ?? [];
    if (etape.type === 'retouche') {
      const actuel = couloirs.find((c) => c.id === etape.couloirId);
      if (!actuel) throw new ErreurHop(404, 'Couloir à retoucher introuvable.');
      const entree = { id: actuel.id, type: actuel.type, titre: actuel.titre ?? 'Bilan', objectif: '' };
      const nouveau = await produireCouloir(admin, commun, cours, plan, entree, demandeRetouche(actuel, gen.retouche.demande), gen, 'retouche');
      const liste = couloirs.map((c) => (c.id === nouveau.id ? nouveau : c));
      await maj({ brouillon: assembler(gen, plan, liste), retouche: null, statut: 'a_relire', etape: null, erreur: null, occupe_depuis: null });
      return;
    }

    const entree = plan.couloirs[etape.index];
    const nouveau = await produireCouloir(admin, commun, cours, plan, entree, demandeCouloir(entree, couloirs), gen, 'couloir');
    const liste = [...couloirs.filter((c) => c.id !== nouveau.id), nouveau];
    const brouillon = assembler(gen, plan, liste);
    const suite = prochaineEtape({ ...gen, brouillon });
    if (suite) {
      await maj({ brouillon, etape: libelleEtape(plan, suite.index), erreur: null, occupe_depuis: null });
    } else {
      // Dernier couloir : le chapitre complet doit être valide.
      const r = valider(brouillon);
      await maj(r.ok
        ? { brouillon, statut: 'a_relire', etape: null, erreur: null, occupe_depuis: null }
        : { brouillon, statut: 'erreur', erreur: `Chapitre invalide : ${r.erreurs.slice(0, 3).join(' ; ')}`.slice(0, 500), occupe_depuis: null });
    }
  } catch (e) {
    const message = e instanceof ErreurHop ? e.message : 'Erreur inattendue pendant la création.';
    if (!(e instanceof ErreurHop)) console.error('Génération', gen.id, ':', e instanceof Error ? e.message : e);
    await maj({ statut: 'erreur', erreur: message.slice(0, 500), occupe_depuis: null });
  }
}

/** Un couloir validé : appel, puis jusqu'à 2 corrections avec la liste des erreurs. */
async function produireCouloir(
  admin: SupabaseClient, commun: Record<string, any>, cours: unknown[], plan: Generation, entree: Generation, // deno-lint-ignore no-explicit-any
  demande: string, gen: Generation, type: 'couloir' | 'retouche',
) {
  const tentatives: { reponse: string; erreurs: string[] }[] = [];
  for (let i = 0; i <= CORRECTIONS_MAX; i++) {
    const { message } = await appelerClaude(admin, {
      ...commun, type: i === 0 ? type : 'correction', maxSortie: SORTIE_COULOIR,
      messages: messagesCouloir(cours, plan, demande, tentatives),
    } as never);
    const reponse = texteReponse(message);
    let couloir: unknown = null;
    let erreurs: string[];
    try {
      couloir = extraireJson(reponse);
      erreurs = validerCouloir(couloir, gen, plan, entree);
    } catch (e) {
      erreurs = [`JSON illisible : ${e instanceof Error ? e.message : e}`];
    }
    if (!erreurs.length) return couloir as Generation;
    tentatives.push({ reponse, erreurs: erreurs.slice(0, 30) });
  }
  const dernieres = tentatives.at(-1)!.erreurs;
  throw new ErreurHop(422, `Le couloir « ${entree.titre} » reste incorrect après ${CORRECTIONS_MAX} corrections : ${dernieres.slice(0, 3).join(' ; ')}`);
}

/** Photos du cours, lues dans le stockage privé, en base64. */
async function chargerPhotos(admin: SupabaseClient, chemins: string[]) {
  const photos = [];
  for (const complet of chemins) {
    const [bucket, ...reste] = complet.split('/');
    const { data, error } = await admin.storage.from(bucket).download(reste.join('/'));
    if (error || !data) throw new ErreurHop(404, 'Photos du cours introuvables (supprimées après 30 jours ?).');
    photos.push({ media_type: 'image/jpeg', data: base64(new Uint8Array(await data.arrayBuffer())) });
  }
  return photos;
}

function base64(octets: Uint8Array) {
  let binaire = '';
  for (let i = 0; i < octets.length; i += 0x8000) binaire += String.fromCharCode(...octets.subarray(i, i + 0x8000));
  return btoa(binaire);
}

// --- Point d'accès -------------------------------------------------------------------

async function generation(admin: SupabaseClient, id: string) {
  const { data, error } = await admin.from('generations').select('id, statut, brouillon').eq('id', id).maybeSingle();
  if (error) throw error;
  if (!data) throw new ErreurHop(404, 'Création introuvable.');
  return data;
}

export default {
  fetch: pointDAcces(['admin'], async (corps, ctx) => {
    const admin = ctx.admin;
    switch (corps.action) {
      case 'demarrer': {
        const id = await demarrer(admin, corps);
        await lancer(admin, id);
        return { generation_id: id };
      }
      case 'avancer':
        return { lance: await lancer(admin, identifiant(corps.generation_id)) };
      case 'reprendre': {
        const g = await generation(admin, identifiant(corps.generation_id));
        if (g.statut !== 'erreur') throw new ErreurHop(409, 'Cette création n\'est pas en erreur.');
        await admin.from('generations').update({ statut: 'en_cours', erreur: null, occupe_depuis: null }).eq('id', g.id);
        return { lance: await lancer(admin, g.id) };
      }
      case 'regenerer': {
        const g = await generation(admin, identifiant(corps.generation_id));
        if (!['a_relire', 'erreur'].includes(g.statut)) throw new ErreurHop(409, 'Cette création ne peut pas être régénérée maintenant.');
        const consigne = corps.consigne ? texte(corps.consigne, 'Consigne', 2000) : null;
        await admin.from('generations').update({
          statut: 'en_cours', plan: null, brouillon: null, retouche: null, consigne, erreur: null, occupe_depuis: null, etape: 'Plan du chapitre',
        }).eq('id', g.id);
        return { lance: await lancer(admin, g.id) };
      }
      case 'retoucher': {
        const g = await generation(admin, identifiant(corps.generation_id));
        if (g.statut !== 'a_relire') throw new ErreurHop(409, 'Attends la fin de la création avant de demander une retouche.');
        const couloirId = String(corps.couloir_id ?? '');
        if (!g.brouillon?.couloirs?.some((c: { id: string }) => c.id === couloirId)) throw new ErreurHop(404, 'Couloir introuvable.');
        const demande = texte(corps.demande, 'Demande', 1000);
        await admin.from('generations').update({
          statut: 'en_cours', retouche: { couloir_id: couloirId, demande }, erreur: null, occupe_depuis: null, etape: 'Retouche du couloir',
        }).eq('id', g.id);
        return { lance: await lancer(admin, g.id) };
      }
      default:
        throw new ErreurHop(400, 'Action inconnue.');
    }
  }),
};
