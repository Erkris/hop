// =============================================================================
// Hop · écran de secours au démarrage
// -----------------------------------------------------------------------------
// Script classique (pas un module), chargé avant tout le reste et écrit pour
// les navigateurs anciens. Si l'appli ne s'est pas affichée au bout de
// 10 secondes, il remplace « Chargement… » par :
//   - les erreurs rencontrées (à copier pour signaler le problème) ;
//   - « Réessayer » ;
//   - « Réparer l'appli » : oublie les fichiers gardés hors connexion (service
//     worker et caches), puis recharge. La session et la progression restent.
// Aucune donnée n'est envoyée nulle part.
// =============================================================================
(function () {
  'use strict';

  // Hop affiché dans la page d'un autre site (pour faire cliquer à l'insu de
  // l'utilisateur) : on ne montre rien et on ouvre le vrai site à la place.
  // (GitHub Pages ne permet pas l'en-tête frame-ancestors.)
  if (window.top !== window.self) {
    document.documentElement.style.display = 'none';
    try { window.top.location = window.self.location.href; } catch (e) { /* refusé par le navigateur : la page reste masquée */ }
    return;
  }

  var erreurs = [];

  // Erreurs de script, et fichiers qui n'ont pas pu être chargés (phase de capture).
  window.addEventListener('error', function (e) {
    var cible = e.target;
    if (cible && cible !== window && (cible.src || cible.href)) {
      erreurs.push('Fichier non chargé : ' + (cible.src || cible.href));
    } else {
      erreurs.push((e.message || 'Erreur') + (e.filename ? ' (' + e.filename.split('/').pop() + ':' + e.lineno + ')' : ''));
    }
  }, true);
  window.addEventListener('unhandledrejection', function (e) {
    var r = e.reason;
    erreurs.push('Promesse rejetée : ' + ((r && r.message) || r));
  });

  function el(tag, attrs, texte) {
    var n = document.createElement(tag);
    for (var k in attrs) n.setAttribute(k, attrs[k]);
    if (texte) n.textContent = texte;
    return n;
  }

  function reparer() {
    var fini = function () { location.reload(); };
    var taches = [];
    if (navigator.serviceWorker && navigator.serviceWorker.getRegistrations) {
      taches.push(navigator.serviceWorker.getRegistrations().then(function (regs) {
        return Promise.all(regs.map(function (r) { return r.unregister(); }));
      }));
    }
    if (window.caches && caches.keys) {
      taches.push(caches.keys().then(function (cles) {
        return Promise.all(cles.map(function (c) { return caches.delete(c); }));
      }));
    }
    Promise.all(taches).then(fini, fini);
  }

  function afficher() {
    var app = document.getElementById('app');
    if (!app || !app.querySelector('[data-attente]')) return; // l'appli s'est affichée
    var details = erreurs.length ? erreurs.join('\n') : 'Aucune erreur relevée (démarrage trop long).';
    details += '\n\n' + location.href.replace(/(token_hash|access_token|refresh_token)=[^&]+/g, '$1=…') + '\n' + navigator.userAgent;

    var bReessayer = el('button', { class: 'btn p', type: 'button' }, 'Réessayer');
    bReessayer.addEventListener('click', function () { location.reload(); });
    var bReparer = el('button', { class: 'btn', type: 'button' }, 'Réparer l\'appli');
    bReparer.addEventListener('click', function () { bReparer.disabled = true; reparer(); });

    var wrap = el('div', { class: 'wrap etroit' });
    var carte = el('div', { class: 'card' });
    carte.appendChild(el('p', {}, 'Vérifiez votre connexion internet, puis réessayez. Si le problème continue, « Réparer l\'appli » recharge ses fichiers (vous restez connecté).'));
    var ligne = el('div', { class: 'row' });
    ligne.appendChild(bReessayer);
    ligne.appendChild(bReparer);
    carte.appendChild(ligne);
    carte.appendChild(el('p', { class: 'small' }, 'Détails, à copier pour signaler le problème :'));
    carte.appendChild(el('pre', { class: 'details-erreur' }, details));
    wrap.appendChild(carte);

    var entete = el('header', { class: 'band hero' });
    var w = el('div', { class: 'wrap' });
    w.appendChild(el('h1', {}, 'Hop n\'arrive pas à démarrer'));
    entete.appendChild(w);
    var bande = el('section', { class: 'band' });
    bande.appendChild(wrap);

    app.innerHTML = '';
    app.appendChild(entete);
    app.appendChild(bande);
  }

  setTimeout(afficher, 10000);
})();
