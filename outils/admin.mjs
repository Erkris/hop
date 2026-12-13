// =============================================================================
// Hop · outil d'administration en ligne de commande (sans dépendance)
// -----------------------------------------------------------------------------
// Créer une classe, importer un contenu, inviter un parent, créer des
// comptes de test (l'espace admin fait la même chose depuis le site). La clé « secret » est récupérée à l'exécution et n'est
// jamais affichée ni écrite sur le disque :
//   - pile locale  : via « npx supabase status »
//   - projet       : via l'API de gestion, avec SUPABASE_ACCESS_TOKEN
//
// Usage (depuis la racine du dépôt) :
//   node outils/admin.mjs [--local] classe <nom> [année, ex. 2026-2027]
//   node outils/admin.mjs [--local] contenu <fichier.json> [--publier] [--commun | --classe <code>]
//   node outils/admin.mjs [--local] inviter <email> [code-de-classe]
//   node outils/admin.mjs [--local] parent <email> [mot-de-passe]
//   node outils/admin.mjs [--local] eleve <pseudo> <code-de-classe> <email-du-parent> [code]
// contenu : --commun le rend visible par toutes les classes ; --classe <code>
// en fait la version de cette classe (classe d'origine) et l'y ajoute.
// =============================================================================

import { readFileSync } from 'node:fs';
import { execSync } from 'node:child_process';
import { randomInt } from 'node:crypto';
import { valider } from '../js/contenu/valider.js';
import { controlerExercices, TIRAGES_IMPORT } from '../js/contenu/controle-affichage.js';

const REF = 'qlcywvbxzlgtskvcfuyi';
const DOMAINE_ELEVES = 'eleves.hop.local';

const args = process.argv.slice(2);
const local = args[0] === '--local';
if (local) args.shift();
const [commande, ...params] = args;

function arreter(message) {
  console.error(`Erreur : ${message}`);
  process.exit(1);
}

/** URL et clé secret de la cible. */
async function cible() {
  if (local) {
    const s = execSync('npx -y supabase status -o json', { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
    const j = JSON.parse(s.slice(s.indexOf('{')));
    return { url: j.API_URL, cle: j.SECRET_KEY };
  }
  const jeton = process.env.SUPABASE_ACCESS_TOKEN;
  if (!jeton) arreter('SUPABASE_ACCESS_TOKEN n\'est pas défini');
  const rep = await fetch(`https://api.supabase.com/v1/projects/${REF}/api-keys?reveal=true`, { headers: { Authorization: `Bearer ${jeton}` } });
  if (!rep.ok) arreter(`API de gestion : ${rep.status}`);
  const cle = (await rep.json()).find((k) => k.type === 'secret')?.api_key;
  if (!cle) arreter('aucune clé secret trouvée sur le projet');
  return { url: `https://${REF}.supabase.co`, cle };
}

/** Appel HTTP à Supabase avec la clé secret (en-tête apikey). */
async function appel({ url, cle }, chemin, options = {}) {
  const rep = await fetch(url + chemin, {
    ...options,
    headers: { apikey: cle, Authorization: `Bearer ${cle}`, 'Content-Type': 'application/json', ...(options.headers ?? {}) },
  });
  const texte = await rep.text();
  const corps = texte ? JSON.parse(texte) : null;
  if (!rep.ok) arreter(`${rep.status} ${corps?.msg ?? corps?.message ?? texte}`);
  return corps;
}

/** Cherche un utilisateur par e-mail (parcourt les pages de l'admin Auth). */
async function trouverUtilisateur(c, email) {
  for (let page = 1; page < 50; page++) {
    const r = await appel(c, `/auth/v1/admin/users?page=${page}&per_page=200`);
    const u = r.users.find((x) => x.email === email.toLowerCase());
    if (u) return u;
    if (r.users.length < 200) return null;
  }
  return null;
}

/** Classe d'après son code (lisible avec la clé secret seulement). */
async function classeParCode(c, code) {
  const net = String(code ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (!/^[A-HJKMNP-Z2-9]{6}$/.test(net)) arreter('code de classe invalide (6 caractères, ex. K7M2QX)');
  const [classe] = await appel(c, `/rest/v1/classes?code=eq.${net}&select=id,nom,code`);
  if (!classe) arreter(`aucune classe avec le code ${net}`);
  return classe;
}

const COMMANDES = {
  /** Crée une classe ; affiche son code et son lien d'invitation. */
  async classe(nom, annee) {
    if (!nom?.trim()) arreter('nom de la classe manquant (ex. « 6e B »)');
    const a = annee ?? (() => { const d = new Date(); const y = d.getMonth() >= 7 ? d.getFullYear() : d.getFullYear() - 1; return `${y}-${y + 1}`; })();
    if (!/^\d{4}-\d{4}$/.test(a)) arreter('année scolaire au format 2026-2027');
    const c = await cible();
    const [r] = await appel(c, '/rest/v1/classes', {
      method: 'POST', headers: { Prefer: 'return=representation' }, body: JSON.stringify({ nom: nom.trim(), annee_scolaire: a }),
    });
    console.log(`Classe « ${r.nom} » (${r.annee_scolaire}) : id ${r.id}`);
    console.log(`Code : ${r.code}`);
    console.log(`Lien : https://hop.rubs.ovh/#/rejoindre/${r.jeton}`);
  },


  /** Importe (ou met à jour) un contenu, après validation. */
  async contenu(fichier, ...options) {
    if (!fichier) arreter('fichier JSON manquant');
    const publier = options.includes('--publier');
    const commun = options.includes('--commun');
    const iClasse = options.indexOf('--classe');
    if (commun && iClasse >= 0) arreter('--commun ou --classe, pas les deux');
    const donnees = JSON.parse(readFileSync(fichier, 'utf8'));
    const { ok, erreurs } = valider(donnees);
    if (!ok) arreter(`contenu invalide :\n  ${erreurs.join('\n  ')}`);
    const pieges = controlerExercices(donnees);
    if (pieges.length) arreter(`import refusé, ${pieges.length} problème(s) dans les exercices (${TIRAGES_IMPORT} tirages par gabarit) :\n  ${pieges.join('\n  ')}`);
    const c = await cible();
    const classe = iClasse >= 0 ? await classeParCode(c, options[iClasse + 1]) : null;
    // Une version par classe d'origine (null : version commune ou générique).
    const filtre = `niveau=eq.${encodeURIComponent(donnees.niveau)}&matiere=eq.${encodeURIComponent(donnees.matiere)}&chapitre=eq.${encodeURIComponent(donnees.chapitre)}`
      + `&classe_origine_id=${classe ? `eq.${classe.id}` : 'is.null'}`;
    const [existant] = await appel(c, `/rest/v1/contenus?${filtre}&select=id,version`);
    const ligne = { titre: donnees.titre, donnees, ...(publier ? { publie: true } : {}), ...(commun ? { commun: true } : {}) };
    let r;
    if (existant) {
      [r] = await appel(c, `/rest/v1/contenus?id=eq.${existant.id}`, {
        method: 'PATCH', headers: { Prefer: 'return=representation' }, body: JSON.stringify({ ...ligne, version: existant.version + 1 }),
      });
    } else {
      [r] = await appel(c, '/rest/v1/contenus', {
        method: 'POST', headers: { Prefer: 'return=representation' },
        body: JSON.stringify({ ...ligne, niveau: donnees.niveau, matiere: donnees.matiere, chapitre: donnees.chapitre, classe_origine_id: classe?.id ?? null }),
      });
    }
    if (classe) {
      await appel(c, '/rest/v1/classe_contenus?on_conflict=classe_id,contenu_id', {
        method: 'POST', headers: { Prefer: 'resolution=ignore-duplicates' }, body: JSON.stringify({ classe_id: classe.id, contenu_id: r.id }),
      });
    }
    console.log(`Contenu « ${r.titre} » : id ${r.id}, version ${r.version}, ${r.publie ? 'publié' : 'non publié'}`
      + `${r.commun ? ', commun à toutes les classes' : classe ? `, classe « ${classe.nom} »` : ''}.`);
  },

  /**
   * Invite un vrai parent : e-mail d'invitation en français (lien valable 1 h),
   * puis rôle parent. Même logique que la fonction serveur inviter-parent :
   * réinviter renvoie l'e-mail, un compte d'un autre rôle n'est jamais modifié.
   */
  async inviter(email, codeClasse) {
    const e = String(email ?? '').trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e) || e.endsWith('.hop.local')) arreter('adresse e-mail invalide');
    const c = await cible();
    const classe = codeClasse ? await classeParCode(c, codeClasse) : null;
    const u = await appel(c, '/auth/v1/invite', { method: 'POST', body: JSON.stringify({ email: e }) });
    const role = u.app_metadata?.role;
    if (role && role !== 'parent') arreter(`${e} a déjà un compte (${role}) : rien n'a été modifié`);
    await appel(c, `/auth/v1/admin/users/${u.id}`, { method: 'PUT', body: JSON.stringify({ app_metadata: { ...u.app_metadata, role: 'parent', ...(classe ? { classe_id: classe.id } : {}) } }) });
    console.log(`Invitation envoyée à ${e} (id ${u.id})${classe ? `, classe d'arrivée « ${classe.nom} »` : ''}.`);
  },

  /** Crée un compte parent, e-mail déjà confirmé (compte de test). */
  async parent(email, motDePasse) {
    if (!email?.includes('@')) arreter('e-mail du parent manquant');
    const mdp = motDePasse ?? `Hop-${randomInt(100000, 999999)}-${randomInt(100000, 999999)}`;
    const c = await cible();
    const u = await appel(c, '/auth/v1/admin/users', {
      method: 'POST',
      body: JSON.stringify({ email, password: mdp, email_confirm: true, app_metadata: { role: 'parent' } }),
    });
    console.log(`Parent créé : ${u.email} (id ${u.id})`);
    if (!motDePasse) console.log(`Mot de passe : ${mdp}`);
  },

  /** Crée un compte élève rattaché à un parent existant (code à 6 chiffres par défaut). */
  async eleve(pseudo, codeClasse, emailParent, code) {
    if (!/^[a-z0-9][a-z0-9._-]{2,19}$/.test(pseudo ?? '')) arreter('pseudo invalide (3 à 20 caractères : minuscules, chiffres, . _ -)');
    if (!codeClasse) arreter('code de la classe manquant (ex. K7M2QX)');
    if (!emailParent) arreter('e-mail du parent manquant');
    const c = await cible();
    const classe = await classeParCode(c, codeClasse);
    const parent = await trouverUtilisateur(c, emailParent);
    if (!parent) arreter(`parent ${emailParent} introuvable`);
    if (parent.app_metadata?.role !== 'parent') arreter(`${emailParent} n'a pas le rôle parent`);
    const mdp = code ?? String(randomInt(0, 1000000)).padStart(6, '0');
    const u = await appel(c, '/auth/v1/admin/users', {
      method: 'POST',
      body: JSON.stringify({
        email: `${pseudo}@${DOMAINE_ELEVES}`, password: mdp, email_confirm: true,
        app_metadata: { role: 'eleve', pseudo, classe_id: classe.id, parent_id: parent.id },
      }),
    });
    console.log(`Élève créé : pseudo « ${pseudo} », classe « ${classe.nom} » (id ${u.id})`);
    if (!code) console.log(`Code de connexion : ${mdp}`);
  },
};

if (!COMMANDES[commande]) {
  // Usage : les lignes « node outils/admin.mjs … » de l'en-tête de ce fichier.
  const usage = readFileSync(new URL(import.meta.url), 'utf8').split('\n').filter((l) => l.startsWith('//   node ')).map((l) => l.slice(3));
  console.log(['Usage :', ...usage].join('\n'));
  process.exit(commande ? 1 : 0);
}
await COMMANDES[commande](...params);
