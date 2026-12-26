// =============================================================================
// Hop · classe CSS d'une matière (sans DOM, testée dans tests/matiere.test.mjs)
// -----------------------------------------------------------------------------
// La classe fixe la couleur principale (--tar, --tar2, --line) dans css/couloirs.css :
// « Français » → matiere-francais, « Mathématiques » → matiere-mathematiques,
// « Histoire-géographie » → matiere-histoire-geographie, « SVT » → matiere-svt.
// =============================================================================

export const classeMatiere = (matiere) => `matiere-${String(matiere ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '')
  .toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')}`;

// Sigles affichés dans la pastille de couleur des chapitres (accueil élève).
const SIGLES = {
  'francais': 'Fr', 'mathematiques': 'Ma', 'histoire-geographie': 'HG', 'physique-chimie': 'PC', 'svt': 'SVT',
  'enseignement-moral-et-civique': 'EMC', 'sciences-et-technologie': 'ST', 'technologie': 'Te', 'anglais': 'An',
  'arts-plastiques': 'AP', 'education-musicale': 'EM',
};

/** Sigle court d'une matière : « Mathématiques » → « Ma », « Histoire-géographie » → « HG ». */
export function sigleMatiere(matiere) {
  const cle = classeMatiere(matiere).slice('matiere-'.length);
  if (SIGLES[cle]) return SIGLES[cle];
  const lettres = cle.replace(/-/g, '');
  return lettres ? lettres.charAt(0).toUpperCase() + lettres.charAt(1) : '?';
}

/**
 * Les contenus parlent de « couloirs 2, 3 et 5 » ; l'appli affiche des étapes.
 * Seule la forme numérotée est traduite (pas d'accord à refaire).
 */
export const enEtapes = (texte) => String(texte ?? '').replace(/\bcouloir(s?)(?=\s\d)/g, 'étape$1');

/**
 * Titre court d'un chapitre, pour l'en-tête de la piste : sans le suffixe
 * « : je m'entraîne » (« La vitesse : je m'entraîne » → « La vitesse »).
 */
export function titreCourt(titre) {
  return String(titre ?? '').replace(/\s*:\s*je\s+m['’]entra[iî]ne\s*$/i, '').trim() || String(titre ?? '');
}
