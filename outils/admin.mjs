// =============================================================================
// Hop · outil d'administration en ligne de commande (sans dépendance)
// -----------------------------------------------------------------------------
// En attendant l'espace admin (étape 6) : importer un contenu, inviter un
// parent, créer des comptes de test. La clé « secret » est récupérée à l'exécution et n'est
// jamais affichée ni écrite sur le disque :
//   - pile locale  : via « npx supabase status »
//   - projet       : via l'API de gestion, avec SUPABASE_ACCESS_TOKEN
//
// Usage (depuis la racine du dépôt) :
//   node outils/admin.mjs [--local] contenu <fichier.json> [--publier]
//   node outils/admin.mjs [--local] inviter <email>
//   node outils/admin.mjs [--local] admin <email>
//   node outils/admin.mjs [--local] parent <email> [mot-de-passe]
//   node outils/admin.mjs [--local] eleve <pseudo> <classe> <email-du-parent> [code]
// =============================================================================

import { readFileSync } from 'node:fs';
import { execSync } from 'node:child_process';
import { randomInt } from 'node:crypto';
import { valider } from '../js/contenu/valider.js';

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

const COMMANDES = {
  /** Importe (ou met à jour) un contenu, après validation. */
  async contenu(fichier, option) {
    if (!fichier) arreter('fichier JSON manquant');
    const donnees = JSON.parse(readFileSync(fichier, 'utf8'));
    const { ok, erreurs } = valider(donnees);
    if (!ok) arreter(`contenu invalide :\n  ${erreurs.join('\n  ')}`);
    const c = await cible();
    const filtre = `niveau=eq.${encodeURIComponent(donnees.niveau)}&matiere=eq.${encodeURIComponent(donnees.matiere)}&chapitre=eq.${encodeURIComponent(donnees.chapitre)}`;
    const [existant] = await appel(c, `/rest/v1/contenus?${filtre}&select=id,version`);
    const ligne = { titre: donnees.titre, donnees, ...(option === '--publier' ? { publie: true } : {}) };
    let r;
    if (existant) {
      [r] = await appel(c, `/rest/v1/contenus?id=eq.${existant.id}`, {
        method: 'PATCH', headers: { Prefer: 'return=representation' }, body: JSON.stringify({ ...ligne, version: existant.version + 1 }),
      });
    } else {
      [r] = await appel(c, '/rest/v1/contenus', {
        method: 'POST', headers: { Prefer: 'return=representation' },
        body: JSON.stringify({ ...ligne, niveau: donnees.niveau, matiere: donnees.matiere, chapitre: donnees.chapitre }),
      });
    }
    console.log(`Contenu « ${r.titre} » : id ${r.id}, version ${r.version}, ${r.publie ? 'publié' : 'non publié'}.`);
  },

  /**
   * Invite un vrai parent : e-mail d'invitation en français (lien valable 1 h),
   * puis rôle parent. Même logique que la fonction serveur inviter-parent :
   * réinviter renvoie l'e-mail, un compte d'un autre rôle n'est jamais modifié.
   */
  async inviter(email) {
    const e = String(email ?? '').trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e) || e.endsWith('.hop.local')) arreter('adresse e-mail invalide');
    const c = await cible();
    const u = await appel(c, '/auth/v1/invite', { method: 'POST', body: JSON.stringify({ email: e }) });
    const role = u.app_metadata?.role;
    if (role && role !== 'parent') arreter(`${e} a déjà un compte (${role}) : rien n'a été modifié`);
    await appel(c, `/auth/v1/admin/users/${u.id}`, { method: 'PUT', body: JSON.stringify({ app_metadata: { role: 'parent' } }) });
    console.log(`Invitation envoyée à ${e} (id ${u.id}).`);
  },

  /**
   * Donne accès à l'espace admin. Adresse sans compte : e-mail d'invitation
   * (choix du mot de passe, lien valable 1 h) puis rôle admin. Un compte parent
   * ou élève n'est jamais transformé (ses enfants ou sa progression en dépendent) :
   * utiliser une autre adresse.
   */
  async admin(email) {
    const e = String(email ?? '').trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e) || e.endsWith('.hop.local')) arreter('adresse e-mail invalide');
    const c = await cible();
    const existant = await trouverUtilisateur(c, e);
    const role = existant?.app_metadata?.role;
    if (role === 'admin') { console.log(`${e} est déjà admin.`); return; }
    if (role) arreter(`${e} a déjà un compte ${role} : rien n'a été modifié. Utilise une autre adresse pour l'admin.`);
    const u = existant ?? await appel(c, '/auth/v1/invite', { method: 'POST', body: JSON.stringify({ email: e }) });
    await appel(c, `/auth/v1/admin/users/${u.id}`, { method: 'PUT', body: JSON.stringify({ app_metadata: { role: 'admin' } }) });
    console.log(existant
      ? `${e} est maintenant admin (id ${u.id}).`
      : `Invitation envoyée à ${e} (id ${u.id}), avec le rôle admin. Choisis ton mot de passe depuis l'e-mail.`);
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
  async eleve(pseudo, classe, emailParent, code) {
    if (!/^[a-z0-9][a-z0-9._-]{2,19}$/.test(pseudo ?? '')) arreter('pseudo invalide (3 à 20 caractères : minuscules, chiffres, . _ -)');
    if (!classe) arreter('classe manquante (ex. « 6e B »)');
    if (!emailParent) arreter('e-mail du parent manquant');
    const c = await cible();
    const parent = await trouverUtilisateur(c, emailParent);
    if (!parent) arreter(`parent ${emailParent} introuvable`);
    if (parent.app_metadata?.role !== 'parent') arreter(`${emailParent} n'a pas le rôle parent`);
    const mdp = code ?? String(randomInt(0, 1000000)).padStart(6, '0');
    const u = await appel(c, '/auth/v1/admin/users', {
      method: 'POST',
      body: JSON.stringify({
        email: `${pseudo}@${DOMAINE_ELEVES}`, password: mdp, email_confirm: true,
        app_metadata: { role: 'eleve', pseudo, classe, parent_id: parent.id },
      }),
    });
    console.log(`Élève créé : pseudo « ${pseudo} », classe ${classe} (id ${u.id})`);
    if (!code) console.log(`Code de connexion : ${mdp}`);
  },
};

if (!COMMANDES[commande]) {
  console.log('Usage :\n  node outils/admin.mjs [--local] contenu <fichier.json> [--publier]\n  node outils/admin.mjs [--local] inviter <email>\n  node outils/admin.mjs [--local] admin <email>\n  node outils/admin.mjs [--local] parent <email> [mot-de-passe]\n  node outils/admin.mjs [--local] eleve <pseudo> <classe> <email-du-parent> [code]');
  process.exit(commande ? 1 : 0);
}
await COMMANDES[commande](...params);
