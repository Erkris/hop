// =============================================================================
// Hop · espace admin : Réglages IA (#/admin/ia)
// - Modèles de création et de vérification (liste : fonction modeles-ia, qui
//   interroge l'API Models d'Anthropic, avec la table des prix en secours),
//   effort de chacun, avec le prix indicatif du modèle choisi.
// - Budget mensuel en euros, taux $→€, dépense du mois en cours.
// - Prix des modèles ($ par million de tokens), modifiables ; un modèle
//   nouveau de l'API s'ajoute en saisissant son prix.
// - Journal des 50 derniers appels.
// La clé API n'est jamais ici : secret ANTHROPIC_API_KEY des fonctions serveur.
// =============================================================================

import { h, remplacer } from '../../util/dom.js';
import { sb } from '../../supabase.js';
import { appeler } from '../../fonctions.js';
import { cadre } from '../cadre.js';
import { dateHeure, message, blocMessage, redessiner, horsLigne } from './commun.js';

const EFFORTS = [['low', 'Faible'], ['medium', 'Moyen'], ['high', 'Élevé'], ['xhigh', 'Très élevé'], ['max', 'Maximum']];
const TYPES = { plan: 'Plan', couloir: 'Couloir', correction: 'Correction', retouche: 'Retouche', verification: 'Vérification', complement: 'Complément' };
const STATUTS = { en_cours: 'En cours', ok: 'OK', erreur: 'Erreur', refus_modele: 'Refusé par le modèle' };

const nombre = (x, dec = 2) => Number(x ?? 0).toLocaleString('fr-FR', { minimumFractionDigits: dec, maximumFractionDigits: dec });
const euros = (x) => `${nombre(x)} €`;
const dollars = (x) => `${nombre(x, Number(x) < 1 ? 3 : 2)} $`;
const prixLisible = (p) => (p ? `entrée ${dollars(p.prix_entree_usd)} · sortie ${dollars(p.prix_sortie_usd)} par million de tokens` : 'prix à saisir plus bas');

export async function vueAdminIA(profil) {
  // En-tête et cartes dans le même conteneur (assez large pour le journal).
  const corps = h('div', { class: 'wrap large-ia pile-admin' });
  const vue = cadre(profil, '#/admin/contenus',
    h('header', { class: 'band hero' }, h('div', { class: 'wrap large-ia' },
      h('p', { class: 'fil' }, h('a', { href: '#/admin/contenus' }, '← Contenus')),
      h('h1', {}, 'Réglages IA'),
      h('p', {}, 'Modèles, budget et journal de la création de chapitres par IA.'))),
    h('div', { class: 'band' }, corps));
  if (!navigator.onLine) { remplacer(corps, horsLigne()); return vue; }

  const client = await sb();
  const [liste, reglages, budget, journal] = await Promise.all([
    appeler('modeles-ia', {}).catch((e) => ({ erreur: e.message })),
    client.from('reglages_ia').select('*').single(),
    client.rpc('budget_ia'),
    client.from('appels_ia').select('cree_le, type, modele_demande, modele_utilise, tokens_entree, tokens_sortie, tokens_cache_ecriture, tokens_cache_lecture, cout_estime_eur, reserve_eur, statut, message')
      .order('cree_le', { ascending: false }).limit(50),
  ]);
  if (reglages.error || liste.erreur) {
    remplacer(corps, h('p', { class: 'card erreur' }, liste.erreur ?? 'Impossible de lire les réglages IA. Réessaie dans un instant.'));
    return vue;
  }

  const fb = blocMessage();
  const dejaDit = sessionStorage.getItem('hop-admin-message');
  if (dejaDit) { sessionStorage.removeItem('hop-admin-message'); message(fb, true, dejaDit); }

  remplacer(corps,
    fb,
    blocModeles(liste, reglages.data, client, fb),
    blocBudget(reglages.data, budget.data?.[0], client, fb),
    blocPrix(liste.modeles, client, fb),
    blocJournal(journal.data ?? []));
  return vue;
}

/** Enregistre des champs de reglages_ia puis redessine. */
async function enregistrer(client, champs, bouton, fb, texte) {
  bouton.disabled = true;
  const { error } = await client.from('reglages_ia').update(champs).eq('id', true);
  if (error) { message(fb, false, 'Enregistrement impossible : ', error.message); bouton.disabled = false; return; }
  sessionStorage.setItem('hop-admin-message', texte);
  redessiner();
}

/** Choix des modèles et de l'effort. */
function blocModeles({ modeles, secours }, r, client, fb) {
  const avecPrix = modeles.filter((m) => m.prix);
  const choix = (id, valeur) => {
    const prix = h('p', { class: 'small', id: `${id}-prix` });
    const select = h('select', {
      id, 'aria-describedby': `${id}-prix`,
      onchange: () => { prix.textContent = prixLisible(avecPrix.find((m) => m.modele === select.value)?.prix); },
    }, modeles.map((m) => h('option', { value: m.modele, selected: m.modele === valeur, disabled: !m.prix },
      `${m.nom}${m.disponible === false ? ' (absent de l\'API)' : ''}${m.prix ? '' : ' (prix à saisir)'}`)));
    prix.textContent = prixLisible(avecPrix.find((m) => m.modele === valeur)?.prix);
    return { select, prix };
  };
  const effort = (id, valeur) => h('select', { id }, EFFORTS.map(([v, t]) => h('option', { value: v, selected: v === valeur }, t)));

  const creation = choix('modele-creation', r.modele_creation);
  const verification = choix('modele-verification', r.modele_verification);
  const effortCreation = effort('effort-creation', r.effort_creation);
  const effortVerification = effort('effort-verification', r.effort_verification);
  const bouton = h('button', { class: 'btn p', type: 'submit' }, 'Enregistrer');

  return h('form', {
    class: 'card',
    onsubmit: (e) => {
      e.preventDefault();
      enregistrer(client, {
        modele_creation: creation.select.value, modele_verification: verification.select.value,
        effort_creation: effortCreation.value, effort_verification: effortVerification.value,
      }, bouton, fb, 'Modèles enregistrés.');
    },
  },
  h('h2', {}, 'Modèles'),
  secours ? h('p', { class: 'fb ko' }, 'La liste des modèles d\'Anthropic n\'a pas répondu (ou la clé API n\'est pas définie) : seuls les modèles de la table des prix sont proposés.') : null,
  h('label', { for: 'modele-creation' }, 'Création des chapitres'), creation.select, creation.prix,
  h('label', { for: 'effort-creation' }, 'Effort de réflexion (création)'), effortCreation,
  h('label', { for: 'modele-verification' }, 'Vérification des fautes'), verification.select, verification.prix,
  h('label', { for: 'effort-verification' }, 'Effort de réflexion (vérification)'), effortVerification,
  h('p', { class: 'small' }, 'Un effort plus élevé donne des chapitres plus soignés, mais coûte plus cher et prend plus de temps.'),
  h('div', { class: 'row' }, bouton));
}

/** Budget mensuel, taux $→€ et dépense du mois. */
function blocBudget(r, b, client, fb) {
  const depense = Number(b?.depense_eur ?? 0);
  const plafond = Number(r.budget_mensuel_eur);
  const part = plafond > 0 ? Math.min(1, depense / plafond) : 1;
  const montant = h('input', { id: 'budget', type: 'number', min: 0, max: 1000, step: '0.5', value: r.budget_mensuel_eur, inputmode: 'decimal', required: true });
  const taux = h('input', { id: 'taux', type: 'number', min: '0.01', max: 9.99, step: '0.0001', value: r.taux_usd_eur, inputmode: 'decimal', required: true });
  const bouton = h('button', { class: 'btn p', type: 'submit' }, 'Enregistrer');
  return h('form', {
    class: 'card',
    onsubmit: (e) => {
      e.preventDefault();
      enregistrer(client, { budget_mensuel_eur: Number(montant.value), taux_usd_eur: Number(taux.value) }, bouton, fb, 'Budget enregistré.');
    },
  },
  h('h2', {}, 'Budget'),
  h('p', { class: 'label' }, 'Dépense du mois'),
  h('p', { class: 'depense-ia' }, h('strong', {}, euros(depense)), ` sur ${euros(plafond)}`),
  h('div', {
    class: `jauge-ia${part >= 0.9 ? ' presque' : ''}`, role: 'meter', 'aria-label': 'Part du budget du mois dépensée',
    'aria-valuemin': 0, 'aria-valuemax': plafond, 'aria-valuenow': depense, 'aria-valuetext': `${euros(depense)} sur ${euros(plafond)}`,
  }, h('span', { style: `width: ${Math.round(part * 100)}%` })),
  h('p', { class: 'small' }, 'Au-delà du budget, la création et la vérification sont refusées jusqu\'au 1er du mois suivant. Avant chaque appel, le coût maximal possible est réservé.'),
  h('div', { class: 'champs-2' },
    h('div', {}, h('label', { for: 'budget' }, 'Budget mensuel (€)'), montant),
    h('div', {}, h('label', { for: 'taux' }, 'Taux : 1 $ = … €'), taux)),
  h('p', { class: 'small' }, 'Les prix d\'Anthropic sont en dollars. Avec un taux de 1, le coût en euros est un peu surestimé, jamais sous-estimé.'),
  h('div', { class: 'row' }, bouton));
}

/** Prix des modèles, modifiables, et ajout des nouveaux modèles de l'API. */
function blocPrix(modeles, client, fb) {
  const champs = ['prix_entree_usd', 'prix_sortie_usd', 'prix_cache_ecriture_usd', 'prix_cache_lecture_usd'];
  const libelles = ['Entrée', 'Sortie', 'Écriture cache', 'Lecture cache'];
  const ligne = (m) => {
    const p = m.prix ?? { prix_entree_usd: '', prix_sortie_usd: '', prix_cache_ecriture_usd: '', prix_cache_lecture_usd: '' };
    const saisies = champs.map((c, i) => h('input', {
      id: `${m.modele}-${c}`, type: 'number', min: 0, step: '0.001', value: p[c], inputmode: 'decimal', required: true,
      'aria-label': `${m.nom} : ${libelles[i]} ($ par million de tokens)`,
    }));
    const bouton = h('button', { class: 'btn petit p', type: 'submit' }, m.prix ? 'Enregistrer' : 'Ajouter');
    return h('form', {
      class: 'ligne-prix',
      onsubmit: async (e) => {
        e.preventDefault();
        bouton.disabled = true;
        const valeurs = Object.fromEntries(champs.map((c, i) => [c, Number(saisies[i].value)]));
        const { error } = m.prix
          ? await client.from('prix_modeles').update(valeurs).eq('modele', m.modele)
          : await client.from('prix_modeles').insert({ modele: m.modele, nom: m.nom.slice(0, 80), ...valeurs });
        if (error) { message(fb, false, 'Prix non enregistré : ', error.message); bouton.disabled = false; return; }
        sessionStorage.setItem('hop-admin-message', `Prix de ${m.nom} enregistrés.`);
        redessiner();
      },
    },
    h('p', { class: 'nom-modele' }, h('strong', {}, m.nom), h('span', { class: 'small' }, ` ${m.modele}`)),
    h('div', { class: 'champs-prix' }, saisies.map((s, i) => h('label', {}, h('span', { class: 'small' }, libelles[i]), s))),
    bouton);
  };
  return h('section', { class: 'card' },
    h('h2', {}, 'Prix des modèles'),
    h('p', { class: 'small' }, 'En dollars par million de tokens, d\'après la page des tarifs d\'Anthropic. Ils servent à estimer les coûts et à tenir le budget.'),
    modeles.map(ligne));
}

/** Journal des 50 derniers appels. */
function blocJournal(appels) {
  const n = (x) => Number(x ?? 0).toLocaleString('fr-FR');
  return h('section', { class: 'card' },
    h('h2', {}, 'Journal des appels'),
    appels.length ? h('div', { class: 'defile-tableau' }, h('table', { class: 'tableau-ia' },
      h('thead', {}, h('tr', {}, ['Date', 'Type', 'Modèle', 'Tokens (entrée / sortie)', 'Coût', 'Statut'].map((t) => h('th', { scope: 'col' }, t)))),
      h('tbody', {}, appels.map((a) => h('tr', {},
        h('td', {}, dateHeure(a.cree_le)),
        h('td', {}, TYPES[a.type] ?? a.type),
        h('td', {}, a.modele_utilise ?? a.modele_demande, a.modele_utilise && a.modele_utilise !== a.modele_demande ? h('span', { class: 'small' }, ` (repli, demandé : ${a.modele_demande})`) : null),
        h('td', {}, `${n(a.tokens_entree + a.tokens_cache_ecriture + a.tokens_cache_lecture)} / ${n(a.tokens_sortie)}`),
        h('td', {}, a.cout_estime_eur === null ? `≤ ${euros(a.reserve_eur)}` : euros(a.cout_estime_eur)),
        h('td', { title: a.message ?? '' }, STATUTS[a.statut] ?? a.statut))))))
      : h('p', {}, 'Aucun appel pour l\'instant.'));
}
