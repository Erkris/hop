// =============================================================================
// Hop · cadre des écrans connectés : barre d'onglets en bas (comme une appli)
// et bandeau d'état de la synchronisation.
// =============================================================================

import { h } from '../util/dom.js';
import { etat as etatSync } from '../progression/sync.js';
import { nombreAEnvoyer } from '../progression/locale.js';
import { boutonInstaller } from '../installer.js';
import { icone } from '../util/icones.js';

const ONGLETS = {
  eleve: [['#/matieres', 'Réviser', 'livre'], ['#/bilan', 'Bilan', 'drapeau'], ['#/envois', 'Mes cours', 'photo'], ['#/moi', 'Moi', 'personne']],
  parent: [['#/parent', 'Mes enfants', 'personnes'], ['#/moi', 'Moi', 'personne']],
  professeur: [['#/prof', 'Classes', 'ecole'], ['#/prof/cours', 'Cours', 'livre'], ['#/moi', 'Moi', 'personne']],
  admin: [['#/admin', 'Envois', 'reception'], ['#/admin/contenus', 'Contenus', 'livre'], ['#/admin/classes', 'Classes', 'ecole'], ['#/admin/utilisateurs', 'Comptes', 'personnes'], ['#/moi', 'Moi', 'personne']],
};

/** Texte de l'état de synchronisation (null si tout est à jour). */
export function texteSync(etat = etatSync) {
  const n = nombreAEnvoyer();
  if (etat === 'hors-ligne') return n ? `Hors connexion : ${n} réponse${n > 1 ? 's' : ''} gardée${n > 1 ? 's' : ''} sur le téléphone.` : 'Hors connexion : tu peux réviser, tout est gardé sur le téléphone.';
  if (etat === 'erreur') return 'Envoi de ta progression impossible pour l\'instant, nouvel essai bientôt.';
  return null;
}

/** Entoure une vue avec le bandeau d'état et la barre d'onglets du rôle. */
export function cadre(profil, actif, ...contenu) {
  const bandeau = h('div', { class: 'bandeau-sync', role: 'status', hidden: true });
  const majBandeau = (e) => {
    // Écran quitté : on se désabonne.
    if (e && !bandeau.isConnected) { window.removeEventListener('hop:sync', majBandeau); return; }
    const t = texteSync(e?.detail?.etat);
    bandeau.hidden = !t;
    bandeau.textContent = t ?? '';
  };
  majBandeau();
  window.addEventListener('hop:sync', majBandeau);
  window.addEventListener('offline', () => majBandeau({ detail: { etat: 'hors-ligne' } }), { once: true });

  const racine = h('div', { class: 'avec-onglets' },
    bandeau,
    contenu,
    h('nav', { class: 'onglets', 'aria-label': 'Menu principal' },
      (ONGLETS[profil.role] ?? []).map(([href, texte, nomIcone]) => h('a', {
        href, 'aria-current': href === actif ? 'page' : false,
      }, icone(nomIcone), texte)),
      boutonInstaller({ variante: 'onglet' })),
  );
  empilerBandeaux(racine);
  return racine;
}

/**
 * Bandeaux collés en haut (synchronisation, aperçu admin) : empilés l'un sous
 * l'autre ; leur hauteur totale (--haut-bandeaux, sur <html> pour scroll-padding)
 * place la barre d'un couloir dessous.
 */
function empilerBandeaux(racine) {
  const bandeaux = [...racine.querySelectorAll(':scope > .bandeau-sync, :scope > .bandeau-apercu')];
  const obs = new ResizeObserver(() => {
    // Écran quitté : l'écran suivant a son propre cadre.
    if (!racine.isConnected) { obs.disconnect(); return; }
    let haut = 0;
    for (const b of bandeaux) { b.style.top = `${haut}px`; haut += b.offsetHeight; }
    document.documentElement.style.setProperty('--haut-bandeaux', `${haut}px`);
  });
  bandeaux.forEach((b) => obs.observe(b));
}
