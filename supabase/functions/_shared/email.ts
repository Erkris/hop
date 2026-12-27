// =============================================================================
// Hop · e-mails envoyés par les fonctions serveur (Resend, depuis hop@rubs.ovh)
// Secret : RESEND_API_KEY (RESEND_API_URL seulement pour les tests locaux)
// =============================================================================

import { ErreurHop } from './hop.ts';

export const SITE = Deno.env.get('ORIGINE_AUTORISEE') ?? 'https://hop.rubs.ovh';
const EXPEDITEUR = 'Hop <hop@rubs.ovh>';

/** Texte saisi → texte sûr dans du HTML. */
export const echapper = (t: string) => t.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
/** Une ligne de texte sûre pour un sujet d'e-mail (pas de retour à la ligne). */
export const uneLigne = (t: string, max = 80) => t.replace(/[\r\n\t]+/g, ' ').trim().slice(0, max);

/** Message simple : titre, paragraphes (déjà échappés) et un bouton. */
export function gabarit(titre: string, paragraphes: string[], bouton: { texte: string; lien: string }, note = '') {
  return `<div style="font-family: Arial, sans-serif; max-width: 520px; margin: 0 auto; color: #1b2333;">
  <h1 style="color: #c8442a;">${titre}</h1>
  ${paragraphes.map((p) => `<p>${p}</p>`).join('\n  ')}
  <p style="margin: 28px 0;"><a href="${echapper(bouton.lien)}" style="background: #c8442a; color: #ffffff; padding: 12px 20px; border-radius: 10px; text-decoration: none; font-weight: bold;">${bouton.texte}</a></p>
  ${note ? `<p style="font-size: 13px; color: #5b6475;">${note}</p>` : ''}
</div>`;
}

export async function envoyerEmail({ a, sujet, html }: { a: string; sujet: string; html: string }) {
  const cle = Deno.env.get('RESEND_API_KEY');
  if (!cle) throw new ErreurHop(503, 'L\'envoi d\'e-mails n\'est pas configuré côté serveur.');
  const r = await fetch(Deno.env.get('RESEND_API_URL') ?? 'https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: `Bearer ${cle}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ from: EXPEDITEUR, to: [a], subject: uneLigne(sujet), html }),
  });
  if (!r.ok) {
    console.error('Resend', r.status, (await r.text()).slice(0, 300));
    throw new ErreurHop(502, 'L\'e-mail n\'est pas parti. Réessaie dans un instant.');
  }
}
