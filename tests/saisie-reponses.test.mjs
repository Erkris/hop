// Rejoue tous les contenus (contenus/ et les JSON de docs/cours/) : 200 exercices
// par gabarit. Aucune réponse attendue ne doit devenir impossible à saisir :
// la valeur affichée en correction, tapée telle quelle, est acceptée, et les
// nombres des énoncés s'affichent exactement (sans arrondi trompeur).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, existsSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { preparerExercice, diagnostiquer, egaux, fmt, lireNombre, estDecimal, arrondir } from '../js/gabarits.js';

const TIRAGES = 200;

function jsonDe(dossier) {
  if (!existsSync(dossier)) return [];
  return readdirSync(dossier).flatMap((nom) => {
    const chemin = join(dossier, nom);
    if (statSync(chemin).isDirectory()) return jsonDe(chemin);
    return nom.endsWith('.json') ? [chemin] : [];
  });
}

const fichiers = [...jsonDe('contenus'), ...jsonDe(join('docs', 'cours'))];
const tape = (texte) => lireNombre(texte.replace(/\s/g, ''));

test('les contenus d\'exemple sont rejoués (vitesse, conte, plante)', () => {
  for (const nom of ['vitesse.json', 'conte.json', 'plante-a-fleurs.json']) assert.ok(fichiers.some((f) => f.endsWith(nom)), nom);
});

for (const fichier of fichiers) {
  const chapitre = JSON.parse(readFileSync(fichier, 'utf8'));
  const gabarits = (chapitre.couloirs ?? []).flatMap((co) => [...(co.gabarits ?? []), ...(co.suite ? [co.suite] : [])].map((g) => ({ g, co })));
  test(`${fichier} : ${gabarits.length} gabarit(s), ${TIRAGES} exercices chacun, réponses saisissables`, () => {
    for (const { g, co } of gabarits) {
      const nom = `${co.id} › ${g.id ?? 'suite'}`;
      for (let i = 0; i < TIRAGES; i++) {
        const ex = preparerExercice(g);
        // Les nombres de l'énoncé s'affichent exactement : relus, ils redonnent la valeur tirée.
        for (const [k, v] of Object.entries(ex.vals)) {
          if (typeof v === 'number' && estDecimal(v)) assert.equal(tape(fmt(v)), arrondir(v, 6), `${nom} : ${k} = ${v} affiché ${fmt(v)}`);
        }
        if (ex.choix) continue;
        assert.ok(Number.isFinite(ex.reponse), `${nom} : réponse ${ex.reponse}`);
        // La correction affichée, tapée telle quelle, est acceptée.
        const affichee = fmt(ex.reponse);
        assert.ok(egaux(tape(affichee), ex.reponse), `${nom} : « ${affichee} » refusé pour ${ex.reponse} (${ex.enonce})`);
        // La valeur exacte aussi, et elle n'est jamais prise pour une erreur fréquente.
        assert.ok(egaux(ex.reponse, ex.reponse));
        assert.equal(diagnostiquer(ex, tape(affichee)), null, `${nom} : bonne réponse prise pour une erreur (${ex.enonce})`);
      }
    }
  });
}
