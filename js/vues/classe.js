// =============================================================================
// Hop · vue Ma classe (#/classe) : podium de la semaine ou du total, puis le
// reste de la classe. Les données viennent de la fonction SQL classement_classe(),
// vide si le classement est fermé ou si le parent a refusé.
// Rien n'est gardé sur l'appareil : ce sont les informations des camarades.
// =============================================================================

import { h, remplacer } from '../util/dom.js';
import { sb } from '../supabase.js';
import { synchroniser } from '../progression/sync.js';
import { synchroniserTenue } from '../progression/tenue-sync.js';
import { classer, podium, ordinal } from '../progression/classement.js';
import { mascotte, nenuphar } from '../util/mascotte.js';
import { etoile, icone } from '../util/icones.js';
import { cadre } from './cadre.js';

const CLE = (uid) => `hop-classement:${uid}`;
const s = (n) => (n > 1 ? 's' : '');

/** Lignes du classement, progression et grenouille envoyées d'abord. */
async function chargerClassement(profil) {
  await Promise.all([synchroniser().catch(() => {}), synchroniserTenue(profil).catch(() => {})]);
  const client = await sb();
  const { data, error } = await client.rpc('classement_classe');
  if (error) throw error;
  // Seulement « y a-t-il un classement ? », pour afficher le lien sans attendre.
  try { localStorage.setItem(CLE(profil.id), data.length ? '1' : ''); } catch { /* stockage privé */ }
  return data;
}

const grenouille = (l, options) => mascotte({ ...options, tenue: l.accessoires, teinte: l.teinte });
const points = (l) => h('span', { class: 'points' }, String(l.points), etoile({ taille: 18 }), h('span', { class: 'visuellement-cache' }, ` étoile${s(l.points)}`));
const trophees = (l) => h('span', { class: 'nb-trophees' }, icone('coupe', { taille: 16 }), String(l.trophees), h('span', { class: 'visuellement-cache' }, ` trophée${s(l.trophees)}`));

/** Lien « Ma classe » de l'accueil ; caché tant qu'il n'y a pas de classement. */
export function lienClasse(profil) {
  let connu = '';
  try { connu = localStorage.getItem(CLE(profil.id)) ?? ''; } catch { /* stockage privé */ }
  const tetes = h('span', { class: 'tetes', 'aria-hidden': 'true' });
  const place = h('span', { class: 'place' });
  const lien = h('a', { class: 'lien-classe', href: '#/classe', hidden: !connu }, tetes, h('span', { class: 'texte' }, 'Ma classe'), place, h('span', { class: 'go', 'aria-hidden': 'true' }, '▶'));
  if (navigator.onLine) {
    chargerClassement(profil).then((lignes) => {
      lien.hidden = !lignes.length;
      const c = classer(lignes, 'semaine');
      const moi = c.find((l) => l.est_moi);
      remplacer(tetes, c.slice(0, 3).map((l) => grenouille(l, { taille: 34 })));
      remplacer(place, moi?.rang ? [ordinal(moi.rang), h('span', { class: 'visuellement-cache' }, ' cette semaine')] : null);
    }).catch(() => {});
  }
  return lien;
}

export async function vueClasse(profil) {
  const corps = h('div', { class: 'wrap etroit' });
  const vue = cadre(profil, '#/matieres',
    h('header', { class: 'band hero entete-classe eau' }, h('div', { class: 'wrap etroit' },
      h('div', { class: 'ligne-titre' },
        h('a', { class: 'retour-rond', href: '#/matieres', 'aria-label': 'Retour' }, icone('retour')),
        h('h1', {}, profil.classe ?? 'Ma classe')))),
    h('div', { class: 'band corps-classe' }, corps));

  if (!navigator.onLine) { remplacer(corps, h('p', { class: 'card' }, 'Il faut internet pour voir ta classe.')); return vue; }
  let lignes;
  try { lignes = await chargerClassement(profil); } catch {
    remplacer(corps, h('p', { class: 'card' }, 'Ta classe ne s\'affiche pas pour l\'instant. Réessaie bientôt.'));
    return vue;
  }
  if (!lignes.length) { remplacer(corps, h('p', { class: 'card' }, 'Pas de classement pour l\'instant.')); return vue; }

  const zone = h('div', { 'aria-live': 'polite' });
  const dessiner = (periode) => {
    const { premiers, suite } = podium(classer(lignes, periode));
    const marche = (l, i) => h('li', { class: `marche m${i + 1}${l.est_moi ? ' moi' : ''}` },
      h('span', { class: 'visuellement-cache' }, `${ordinal(l.rang)} : `),
      grenouille(l, { humeur: i ? 'content' : 'joie', taille: i ? 78 : 96 }),
      nenuphar({ fleur: !i }),
      h('span', { class: 'socle' },
        h('b', { 'aria-hidden': 'true' }, String(l.rang)),
        h('span', { class: 'pseudo' }, l.pseudo),
        points(l), trophees(l)));
    remplacer(zone,
      premiers.length ? h('ol', { class: 'podium' }, premiers.map(marche))
        : h('div', { class: 'bulle-mascotte' }, mascotte({ humeur: 'content', taille: 84 }), h('p', {}, 'Nouvelle semaine : à qui la première étoile ?')),
      suite.length ? h('ol', { class: 'suite-classe' }, suite.map((l) => h('li', { class: l.est_moi ? 'moi' : '' },
        h('b', { class: 'rang' }, l.rang ? String(l.rang) : '–'),
        grenouille(l, { taille: 44 }),
        h('span', { class: 'pseudo' }, l.pseudo, l.est_moi ? h('span', { class: 'visuellement-cache' }, ' (moi)') : null),
        trophees(l), points(l)))) : null);
  };
  const choix = h('fieldset', { class: 'segmente deux', role: 'radiogroup', 'aria-label': 'Période' },
    h('div', { class: 'segments-choix' }, [['semaine', 'Cette semaine'], ['total', 'Total']].map(([valeur, texte], i) => h('label', {},
      h('input', { type: 'radio', name: 'periode', value: valeur, class: 'visuellement-cache', checked: i === 0, onchange: () => dessiner(valeur) }),
      h('span', {}, texte)))));
  dessiner('semaine');
  remplacer(corps, choix, zone);
  return vue;
}
