# Format JSON d'un contenu Hop (schema 1)

Un chapitre = un fichier JSON. L'application sait afficher chaque type de couloir ; le JSON ne contient que des données.
Exemple complet : [contenus/6e/physique-chimie/vitesse.json](../contenus/6e/physique-chimie/vitesse.json).
La validation (`js/contenu/valider.js`) liste toutes les erreurs avec leur emplacement.

## Règles générales

- `schema` vaut `1`.
- Les `id` (couloirs, cartes, questions, gabarits) : minuscules, chiffres et tirets. **Ils ne changent jamais d'une version à l'autre**, sinon la progression des élèves est perdue.
- Textes : du texte brut. Seul `**gras**` est mis en forme. Aucune balise HTML.
- Formules : `+ - × ÷` (ou `* /`), parenthèses, nombres (`3.6` ou `3,6`), variables. Rien d'autre.

## En-tête

```json
{
  "schema": 1,
  "niveau": "6e",
  "matiere": "Physique-chimie",
  "chapitre": "Vitesse",
  "titre": "La vitesse : je m'entraîne",
  "intro": "Six couloirs d'entraînement, environ 20 minutes…",
  "couloirs": [ … ]
}
```

Chaque couloir a `id`, `type`, `titre` (sauf `bilan`), et facultativement `sous_titre`, `consigne` et `methode`. `methode` remplace la méthode affichée par défaut.

## Types de couloirs

| Type | Méthode affichée par défaut | Champs |
| --- | --- | --- |
| `cartes` | Rappel actif + répétition espacée | `cartes` : `[{ id, recto, verso }]` |
| `qcm` | Questions mélangées | `questions` : `[{ id, question, choix: [..], bonne (numéro à partir de 0), explication }]` |
| `exercices` | Exemple résolu, puis à toi | `exemple` (facultatif), `gabarits` |
| `ordre` | Remettre en ordre, puis appliquer | `etapes` (dans le bon ordre), `explication_erreur`, `suite` (un gabarit, facultatif) |
| `figure` | Comprendre avant de répondre | `modele` : `"chronophotographie"`, `parametres` : `{ "intervalles": [1, 2, 10] }` |
| `bilan` | Bilan et conseils | `conseils` : `[{ texte, si_score_inferieur?, si_erreur? }]` |

### Exemple résolu

```json
"exemple": {
  "titre": "Exemple résolu",
  "regle": { "gauche": "m/s", "droite": "km/h", "aller": "× 3,6", "retour": "÷ 3,6" },
  "enonce": "Un cycliste parcourt 30 km en 2 h. Quelle est sa vitesse ?",
  "etapes": ["Je relève : d = 30 km, t = 2 h.", "J'écris la formule : v = d ÷ t", "v = 30 ÷ 2 = **15 km/h**"],
  "astuce": "Pour trouver une distance : d = v × t."
}
```

`regle` est facultatif : c'est un petit schéma « gauche → droite » de conversion.

### Gabarit d'exercice

```json
{
  "id": "kmh",
  "poids": 2,
  "niveau": "Niveau 1",
  "lignes": [{ "qui": "Un train", "v": 150 }, { "qui": "Un cycliste", "v": 20 }],
  "variables": {
    "t": { "valeurs": [2, 3, 4] },
    "n": { "valeurs": ["Léa", "Tom"] },
    "x": { "min": 10, "max": 60, "pas": 5 }
  },
  "calculs": { "d": "v * t" },
  "enonce": "{qui} parcourt {d} km en {t} h. Calcule sa vitesse.",
  "reponse": "d / t",
  "unite": "km/h",
  "indices": ["Je relève : d = {d} km et t = {t} h.", "v = d ÷ t", "v = {d} ÷ {t} = {=d / t} km/h"],
  "erreurs": [
    { "si": "d * t", "code": "operation_inverse", "message": "Tu as multiplié : pour une vitesse, on divise." }
  ]
}
```

- `poids` : fréquence relative du gabarit (1 par défaut).
- `lignes` : valeurs liées entre elles. Une ligne entière est tirée au hasard.
- `variables` : un nombre tiré dans `valeurs` ou entre `min` et `max` (par `pas`), ou un texte tiré dans `valeurs`. Les textes ne servent pas dans les formules.
- `calculs` : valeurs dérivées, calculées dans l'ordre. Chaque calcul peut utiliser les précédents.
- Dans les textes, `{x}` affiche une valeur et `{=formule}` un calcul, avec une virgule décimale.
- `indices` : révélés un par un. Le dernier, qui donne la réponse, n'apparaît qu'à la correction.
- `erreurs` : si la réponse de l'élève vaut la formule `si`, il voit `message`. Le `code` sert aux conseils du bilan (`si_erreur`). Codes utilisés : `operation_inverse`, `division_inversee`, `unite`.
- Variante à choix : à la place de `reponse`, mettre `choix` : `[{ texte, formule }]`, avec `bonne` valant `"max"`, `"min"` ou un numéro, plus une `explication`.
