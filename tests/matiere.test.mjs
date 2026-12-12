// Classe CSS de la matière (couleur principale dans css/couloirs.css).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { classeMatiere, sigleMatiere } from '../js/util/matiere.js';
const MATIERES_COLOREES = ['Français', 'Mathématiques', 'Histoire-géographie', 'Physique-chimie', 'SVT'];

test('noms de matières → classes', () => {
  assert.equal(classeMatiere('Français'), 'matiere-francais');
  assert.equal(classeMatiere('Mathématiques'), 'matiere-mathematiques');
  assert.equal(classeMatiere('Histoire-géographie'), 'matiere-histoire-geographie');
  assert.equal(classeMatiere('Physique-chimie'), 'matiere-physique-chimie');
  assert.equal(classeMatiere('SVT'), 'matiere-svt');
  assert.equal(classeMatiere('  Éducation musicale '), 'matiere-education-musicale');
  assert.equal(classeMatiere(undefined), 'matiere-');
});

test('chaque matière colorée a sa règle dans couloirs.css', () => {
  const css = readFileSync(new URL('../css/couloirs.css', import.meta.url), 'utf8');
  for (const m of MATIERES_COLOREES) {
    const regle = new RegExp(`\\.${classeMatiere(m)} \\{[^}]*--tar: #[0-9a-f]{6};[^}]*--tar2: light-dark\\(`);
    assert.match(css, regle, m);
  }
});

test('sigles des matières', () => {
  assert.equal(sigleMatiere('Mathématiques'), 'Ma');
  assert.equal(sigleMatiere('Histoire-géographie'), 'HG');
  assert.equal(sigleMatiere('Physique-chimie'), 'PC');
  assert.equal(sigleMatiere('Français'), 'Fr');
  assert.equal(sigleMatiere('SVT'), 'SVT');
  assert.equal(sigleMatiere('Latin'), 'La');
  assert.equal(sigleMatiere(''), '?');
});
