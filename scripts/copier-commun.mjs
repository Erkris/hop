// =============================================================================
// Hop · recopie pour les Edge Functions du code partagé avec le site
// -----------------------------------------------------------------------------
// Les fonctions serveur (Deno) ne peuvent importer que des fichiers de
// supabase/functions/ : ce script y recopie, sans les modifier, le validateur
// des contenus et ses modules, le format (docs/format-contenu.md, en module
// JavaScript) et un exemple complet. tests/commun-fonctions.test.mjs échoue
// si une copie n'est plus à jour.
// Lancer : node scripts/copier-commun.mjs
// =============================================================================

import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname } from 'node:path';

export const DOSSIER = 'supabase/functions/_shared/commun';
export const FICHIERS = ['js/contenu/valider.js', 'js/contenu/retouches.js', 'js/contenu/controle-gabarits.js', 'js/contenu/complement.js', 'js/gabarits.js', 'js/formule.js', 'js/conjugaison.js', 'js/util/code-eleve.js'];
export const TEXTES = {
  'format-contenu.js': ['FORMAT_CONTENU', 'docs/format-contenu.md'],
  'exemple-contenu.js': ['EXEMPLE_CONTENU', 'contenus/6e/physique-chimie/vitesse.json'],
};

const ENTETE = '// Copie générée par scripts/copier-commun.mjs : ne pas modifier à la main.\n';

/** Contenu attendu de chaque copie : { chemin: texte }. */
export function copiesAttendues() {
  const copies = {};
  for (const f of FICHIERS) copies[`${DOSSIER}/${f.replace(/^js\//, '')}`] = readFileSync(f, 'utf8');
  for (const [nom, [constante, source]] of Object.entries(TEXTES)) {
    copies[`${DOSSIER}/${nom}`] = `${ENTETE}export const ${constante} = ${JSON.stringify(readFileSync(source, 'utf8'))};\n`;
  }
  return copies;
}

if (process.argv[1]?.endsWith('copier-commun.mjs')) {
  for (const [chemin, texte] of Object.entries(copiesAttendues())) {
    mkdirSync(dirname(chemin), { recursive: true });
    writeFileSync(chemin, texte);
    console.log('copié :', chemin);
  }
}
