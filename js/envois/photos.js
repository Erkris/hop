// =============================================================================
// Hop · compression des photos sur le téléphone, avant l'envoi
// -----------------------------------------------------------------------------
// Environ 1 600 px de large (2 400 px de haut au plus), en JPEG, sous la limite
// du stockage (2 Mo). Passer par un <canvas> supprime aussi les métadonnées de
// la photo (position GPS, modèle du téléphone…), qui ne partent donc jamais.
// L'orientation de l'appareil photo est respectée par le navigateur au décodage.
// =============================================================================

export const LARGEUR_MAX = 1600;
export const HAUTEUR_MAX = 2400;
export const TAILLE_MAX = 2 * 1024 * 1024; // limite du stockage « envois »

/** Charge une image depuis un fichier choisi par l'élève. */
async function charger(fichier) {
  const url = URL.createObjectURL(fichier);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    return img;
  } catch {
    throw new Error(`« ${fichier.name} » n'est pas une photo lisible.`);
  } finally {
    // L'image décodée reste utilisable après la libération de l'adresse.
    setTimeout(() => URL.revokeObjectURL(url), 0);
  }
}

const versBlob = (canvas, qualite) => new Promise((ok) => canvas.toBlob(ok, 'image/jpeg', qualite));

/** Renvoie la photo réduite et compressée (Blob JPEG). */
export async function compresser(fichier) {
  if (!fichier.type.startsWith('image/')) throw new Error(`« ${fichier.name} » n'est pas une photo.`);
  const img = await charger(fichier);
  const echelle = Math.min(1, LARGEUR_MAX / img.naturalWidth, HAUTEUR_MAX / img.naturalHeight);
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(img.naturalWidth * echelle);
  canvas.height = Math.round(img.naturalHeight * echelle);
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#fff'; // fond blanc si l'image a de la transparence
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(img, 0, 0, canvas.width, canvas.height);

  for (const qualite of [0.82, 0.72, 0.6, 0.5, 0.4]) {
    const blob = await versBlob(canvas, qualite);
    if (blob && blob.size <= TAILLE_MAX) return blob;
  }
  throw new Error(`« ${fichier.name} » est trop lourde, même compressée.`);
}
