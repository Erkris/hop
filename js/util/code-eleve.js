// =============================================================================
// Hop · code de connexion d'un élève (fonction pure, testée dans tests/)
// Copiée pour les fonctions serveur par scripts/copier-commun.mjs.
// -----------------------------------------------------------------------------
// Les camarades voient les pseudos dans le classement : un code comme 123456
// ou 000000 serait essayé en premier. On refuse les suites et les répétitions.
// =============================================================================

const SUITES = ['01234567890123456789', '98765432109876543210'];

/** Vrai si le code est une suite (123456), une répétition (111111, 121212, 123123) ou par paires (112233). */
export function codeTropSimple(code) {
  const c = String(code ?? '').toLowerCase();
  return SUITES.some((s) => c.length >= 4 && s.includes(c))
    || /^(.{1,4})\1+$/.test(c)
    || /^(?:(\d)\1)+$/.test(c);
}
