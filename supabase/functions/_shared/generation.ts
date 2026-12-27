// =============================================================================
// Hop · moteur des créations par IA (table generations)
// Une étape par appel, en arrière-plan (EdgeRuntime.waitUntil) :
//   création   : plan, puis un couloir par appel ;
//   complément : ajouts à un chapitre publié, fusionnés par le code ;
//   retouche   : un couloir refait selon une demande de l'admin.
// Utilisé par generer-contenu et completer-contenu.
// =============================================================================

import type { SupabaseClient } from 'npm:@supabase/supabase-js@2.120.0';
import { ErreurHop } from './hop.ts';
import { appelerClaude, chargerReglages, texteReponse } from './ia.ts';
import { chargerPhotos } from './photos-ia.ts';
import {
  systeme, blocsCours, SCHEMA_PLAN, demandePlan, verifierPlan, demandeCouloir, demandeRetouche, messagesCouloir,
  extraireJson, validerCouloir, prochaineEtape, libelleEtape, assembler, CORRECTIONS_MAX,
} from './ia-contenu.js';
import { messagesComplement } from './ia-complement.js';
import { fusionner, elementsModifies } from './commun/contenu/complement.js';
import { valider } from './commun/contenu/valider.js';
import { FORMAT_CONTENU } from './commun/format-contenu.js';
import { EXEMPLE_CONTENU } from './commun/exemple-contenu.js';

declare const EdgeRuntime: { waitUntil(p: Promise<unknown>): void };

// Une étape dure au plus ~150 s (plan gratuit) : au-delà, le verrou est considéré abandonné.
const VERROU_S = 170;
const SORTIE_PLAN = 8000;
const SORTIE_COULOIR = 16000;

const chapitreInvalide = (erreurs: string[]) => `Chapitre invalide : ${erreurs.slice(0, 3).join(' ; ')}`.slice(0, 500);

type Generation = Record<string, any>; // deno-lint-ignore no-explicit-any

// --- Exécution d'une étape -----------------------------------------------------------

/** Prend le verrou de la génération (si elle est en cours et libre) et lance l'étape suivante. */
export async function lancer(admin: SupabaseClient, id: string) {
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
    const complement = gen.type === 'complement';
    const etape = complement
      ? (gen.retouche?.couloir_id ? { type: 'retouche', couloirId: gen.retouche.couloir_id } : gen.brouillon ? null : { type: 'complement' })
      : prochaineEtape(gen);
    if (!etape) {
      // Tout est écrit : à relire seulement si le chapitre est valide.
      const r = valider(gen.brouillon);
      await maj(r.ok ? { statut: 'a_relire', etape: null, erreur: null, occupe_depuis: null } : { statut: 'erreur', erreur: chapitreInvalide(r.erreurs), occupe_depuis: null });
      return;
    }
    const sys = systeme(FORMAT_CONTENU, EXEMPLE_CONTENU, gen.niveau);
    const cours = blocsCours({ ...gen, photos: await chargerPhotos(admin, gen.photos) });
    const commun = { modele: reglages.modele_creation, effort: reglages.effort_creation, system: sys, generationId: gen.id };

    if (etape.type === 'complement') {
      const original = await chapitreDepart(admin, gen);
      const resultat = await produireComplement(admin, commun, cours, original);
      await maj({ brouillon: resultat, statut: 'a_relire', etape: null, erreur: null, occupe_depuis: null });
      return;
    }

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
      let demande = demandeRetouche(actuel, gen.retouche.demande);
      const original = complement ? await chapitreDepart(admin, gen) : null;
      if (original) demande += '\nCe chapitre est déjà publié : les éléments qui existaient avant les ajouts doivent rester exactement identiques et à la même place ; ne modifie que les éléments ajoutés.';
      const nouveau = await produireCouloir(admin, commun, cours, plan, entree, demande, gen, 'retouche', couloirs.filter((c) => c.id !== actuel.id));
      const liste = couloirs.map((c) => (c.id === nouveau.id ? nouveau : c));
      const brouillon = original ? { ...gen.brouillon, couloirs: liste } : assembler(gen, plan, liste);
      if (original) {
        const erreurs = [...elementsModifies(original, brouillon), ...valider(brouillon).erreurs];
        if (erreurs.length) throw new ErreurHop(422, `Retouche refusée : ${erreurs.slice(0, 2).join(' ; ')}`);
      }
      await maj({ brouillon, retouche: null, statut: 'a_relire', etape: null, erreur: null, occupe_depuis: null });
      return;
    }

    const entree = plan.couloirs[etape.index];
    const nouveau = await produireCouloir(admin, commun, cours, plan, entree, demandeCouloir(entree, couloirs), gen, 'couloir', couloirs);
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
        : { brouillon, statut: 'erreur', erreur: chapitreInvalide(r.erreurs), occupe_depuis: null });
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
  demande: string, gen: Generation, type: 'couloir' | 'retouche', faits: Generation[],
) {
  const tentatives: { reponse: string; erreurs: string[] }[] = [];
  for (let i = 0; i <= CORRECTIONS_MAX; i++) {
    const { message } = await appelerClaude(admin, {
      ...commun, type: i === 0 ? type : 'correction', maxSortie: SORTIE_COULOIR,
      messages: messagesCouloir(cours, plan, demande, tentatives, faits),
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

/** Chapitre publié de départ d'un complément (il ne doit pas avoir changé depuis). */
async function chapitreDepart(admin: SupabaseClient, gen: Generation) {
  const { data, error } = await admin.from('contenus').select('donnees, version').eq('id', gen.contenu_id).maybeSingle();
  if (error) throw error;
  if (!data) throw new ErreurHop(404, 'Chapitre à compléter introuvable.');
  if (data.version !== gen.version_depart) throw new ErreurHop(409, 'Le chapitre a été modifié depuis le début de l\'ajout : abandonne et recommence.');
  return data.donnees;
}

/** Ajouts proposés par l'IA, fusionnés par le code ; jusqu'à 2 corrections. */
async function produireComplement(admin: SupabaseClient, commun: Record<string, any>, cours: unknown[], original: Generation) { // deno-lint-ignore no-explicit-any
  const tentatives: { reponse: string; erreurs: string[] }[] = [];
  for (let i = 0; i <= CORRECTIONS_MAX; i++) {
    const { message } = await appelerClaude(admin, {
      ...commun, type: i === 0 ? 'complement' : 'correction', maxSortie: SORTIE_COULOIR,
      messages: messagesComplement(cours, original, tentatives),
    } as never);
    const reponse = texteReponse(message);
    let erreurs: string[];
    let chapitre: Generation | null = null;
    try {
      ({ chapitre, erreurs } = fusionner(original, extraireJson(reponse)));
    } catch (e) {
      erreurs = [`JSON illisible : ${e instanceof Error ? e.message : e}`];
    }
    if (!erreurs.length) return chapitre;
    tentatives.push({ reponse, erreurs: erreurs.slice(0, 30) });
  }
  throw new ErreurHop(422, `Les ajouts restent incorrects après ${CORRECTIONS_MAX} corrections : ${tentatives.at(-1)!.erreurs.slice(0, 3).join(' ; ')}`);
}
