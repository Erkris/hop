// =============================================================================
// Hop · notifier-envoi
// Appelée par la base (déclencheur + pg_net) après chaque nouvel envoi de
// cours : envoie un e-mail à l'admin via Resend, depuis hop@rubs.ovh.
//
// Pas de jeton utilisateur ici (verify_jwt = false) : l'appel est authentifié
// par un secret partagé (en-tête x-hop-secret), connu seulement de la base
// (Vault) et de cette fonction (secret NOTIFICATION_SECRET).
// L'e-mail est en texte brut : rien de ce qu'a saisi l'élève n'est interprété.
//
// Secrets : NOTIFICATION_SECRET, RESEND_API_KEY, ADMIN_EMAIL
//           (RESEND_API_URL seulement pour les tests locaux)
// =============================================================================

import { withSupabase } from 'npm:@supabase/server@1.10.0';

const SECRET = Deno.env.get('NOTIFICATION_SECRET') ?? '';
const RESEND_API_KEY = Deno.env.get('RESEND_API_KEY') ?? '';
const RESEND_API_URL = Deno.env.get('RESEND_API_URL') ?? 'https://api.resend.com/emails';
const ADMIN_EMAIL = Deno.env.get('ADMIN_EMAIL') ?? '';
const SITE = Deno.env.get('ORIGINE_AUTORISEE') ?? 'https://hop.rubs.ovh';
const EXPEDITEUR = 'Hop <hop@rubs.ovh>';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

/** Comparaison en temps constant (ne révèle pas le secret caractère par caractère). */
function egaux(a: string, b: string) {
  const ea = new TextEncoder().encode(a);
  const eb = new TextEncoder().encode(b);
  let diff = ea.length ^ eb.length;
  for (let i = 0; i < Math.max(ea.length, eb.length); i++) diff |= (ea[i] ?? 0) ^ (eb[i] ?? 0);
  return diff === 0;
}

/** Une ligne de texte sûre pour un sujet d'e-mail (pas de retour à la ligne). */
const uneLigne = (t: string, max = 80) => t.replace(/[\r\n\t]+/g, ' ').trim().slice(0, max);

export default {
  fetch: withSupabase({ auth: 'none', cors: 'disabled' }, async (req, ctx) => {
    if (req.method !== 'POST') return Response.json({ erreur: 'Méthode non autorisée.' }, { status: 405 });
    if (!SECRET || !egaux(req.headers.get('x-hop-secret') ?? '', SECRET)) {
      return Response.json({ erreur: 'Accès refusé.' }, { status: 401 });
    }

    let envoiId: unknown;
    try { envoiId = (await req.json())?.envoi_id; } catch { /* corps illisible */ }
    if (typeof envoiId !== 'string' || !UUID.test(envoiId)) return Response.json({ erreur: 'Envoi invalide.' }, { status: 400 });

    const { data: e, error } = await ctx.supabaseAdmin
      .from('envois')
      .select('id, matiere, chapitre, texte, photos, cree_le, profils(pseudo, classe)')
      .eq('id', envoiId)
      .maybeSingle();
    if (error) { console.error(error); return Response.json({ erreur: 'Lecture impossible.' }, { status: 500 }); }
    if (!e) return Response.json({ erreur: 'Envoi introuvable.' }, { status: 404 });

    if (!RESEND_API_KEY || !ADMIN_EMAIL) {
      console.warn('notifier-envoi : RESEND_API_KEY ou ADMIN_EMAIL absent, e-mail non envoyé');
      return Response.json({ envoye: false });
    }

    const eleve = e.profils as unknown as { pseudo: string; classe: string } | null;
    const n = e.photos.length;
    const texte = [
      'Un nouveau cours vient d\'être envoyé sur Hop.',
      '',
      `Matière : ${e.matiere}`,
      `Chapitre : ${e.chapitre}`,
      `Élève : ${eleve?.pseudo ?? '?'} (${eleve?.classe ?? '?'})`,
      `Contenu : ${n} photo${n > 1 ? 's' : ''}${e.texte ? ` et ${e.texte.length} caractères de texte` : ''}`,
      '',
      `Pour le traiter : ${SITE}/#/admin`,
    ].join('\n');

    const r = await fetch(RESEND_API_URL, {
      method: 'POST',
      headers: { Authorization: `Bearer ${RESEND_API_KEY}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        from: EXPEDITEUR,
        to: [ADMIN_EMAIL],
        subject: uneLigne(`Nouvel envoi Hop : ${e.matiere} – ${e.chapitre}`),
        text: texte,
      }),
    });
    if (!r.ok) {
      console.error('Resend', r.status, await r.text());
      return Response.json({ erreur: 'E-mail non envoyé.' }, { status: 502 });
    }
    return Response.json({ envoye: true });
  }),
};
