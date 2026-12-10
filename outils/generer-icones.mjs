// =============================================================================
// Hop · génération des icônes PNG (sans dépendance)
// Lancer depuis la racine : node outils/generer-icones.mjs
// Dessin : fond tartan, un « H » blanc et la balle jaune des couloirs.
// Anticrénelage par suréchantillonnage 4 × 4.
// =============================================================================

import { writeFileSync, mkdirSync } from 'node:fs';
import { deflateSync } from 'node:zlib';

const TARTAN = [0xc8, 0x44, 0x2a];
const BLANC = [0xff, 0xff, 0xff];
const JAUNE = [0xff, 0xc9, 0x3c];

/**
 * Couleur d'un point (x, y entre 0 et 1).
 * marge : réduit le dessin vers le centre (icône « maskable » : zone sûre de 80 %).
 */
function couleur(x, y, marge) {
  const u = (x - 0.5) / marge + 0.5;
  const v = (y - 0.5) / marge + 0.5;
  // Balle jaune en haut à droite, avec un halo blanc translucide.
  const dx = u - 0.74, dy = v - 0.26, d = Math.hypot(dx, dy);
  if (d < 0.095) return JAUNE;
  if (d < 0.125) return melange(TARTAN, BLANC, 0.35);
  // « H » : deux jambages et une barre.
  const dansH =
    (v > 0.28 && v < 0.78) &&
    ((u > 0.22 && u < 0.34) || (u > 0.50 && u < 0.62) || (v > 0.48 && v < 0.58 && u >= 0.34 && u <= 0.50));
  if (dansH) return BLANC;
  // Ligne blanche de piste en bas.
  if (v > 0.86 && v < 0.885) return melange(TARTAN, BLANC, 0.6);
  return TARTAN;
}

const melange = (a, b, t) => a.map((c, i) => Math.round(c * (1 - t) + b[i] * t));

function dessiner(taille, marge = 1) {
  const pixels = Buffer.alloc(taille * taille * 3);
  const S = 4;
  for (let y = 0; y < taille; y++) {
    for (let x = 0; x < taille; x++) {
      const acc = [0, 0, 0];
      for (let sy = 0; sy < S; sy++) for (let sx = 0; sx < S; sx++) {
        const c = couleur((x + (sx + 0.5) / S) / taille, (y + (sy + 0.5) / S) / taille, marge);
        acc[0] += c[0]; acc[1] += c[1]; acc[2] += c[2];
      }
      const i = (y * taille + x) * 3;
      pixels[i] = acc[0] / (S * S); pixels[i + 1] = acc[1] / (S * S); pixels[i + 2] = acc[2] / (S * S);
    }
  }
  return png(taille, taille, pixels);
}

// --- Encodeur PNG minimal (RVB 8 bits) ---------------------------------------
const TABLE_CRC = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
function crc32(buf) {
  let c = 0xffffffff;
  for (const b of buf) c = TABLE_CRC[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
function bloc(type, donnees) {
  const lg = Buffer.alloc(4); lg.writeUInt32BE(donnees.length);
  const corps = Buffer.concat([Buffer.from(type, 'ascii'), donnees]);
  const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(corps));
  return Buffer.concat([lg, corps, crc]);
}
function png(l, h, rvb) {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(l, 0); ihdr.writeUInt32BE(h, 4);
  ihdr[8] = 8; ihdr[9] = 2; // 8 bits, RVB
  const brut = Buffer.alloc((l * 3 + 1) * h);
  for (let y = 0; y < h; y++) rvb.copy(brut, y * (l * 3 + 1) + 1, y * l * 3, (y + 1) * l * 3);
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    bloc('IHDR', ihdr), bloc('IDAT', deflateSync(brut, { level: 9 })), bloc('IEND', Buffer.alloc(0)),
  ]);
}

mkdirSync('icons', { recursive: true });
writeFileSync('icons/icon-192.png', dessiner(192));
writeFileSync('icons/icon-512.png', dessiner(512));
writeFileSync('icons/icon-maskable-512.png', dessiner(512, 0.8));
writeFileSync('icons/apple-touch-icon.png', dessiner(180));
console.log('Icônes générées dans icons/');
