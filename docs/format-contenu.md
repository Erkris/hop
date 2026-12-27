# Format JSON d'un contenu Hop (schema 1)

Un chapitre = un fichier JSON. L'application sait afficher chaque type de couloir ; le JSON ne contient que des données.
Exemples complets : [vitesse.json](../contenus/6e/physique-chimie/vitesse.json), [conte.json](../contenus/6e/francais/conte.json) (conjugaison, ordre à plusieurs séquences) et [plante-a-fleurs.json](../contenus/6e/svt/plante-a-fleurs.json) (légende, expérience).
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

La couleur principale dépend de `matiere` : bleu `#2f6fb5` pour « Français », vert `#2f8f5b` pour « SVT », rouge `#c8442a` pour « Physique-chimie » (et pour toute autre matière). Écrire la matière exactement ainsi.

## Types de couloirs

| Type | Méthode affichée par défaut | Champs |
| --- | --- | --- |
| `cartes` | Rappel actif + répétition espacée | `cartes` : `[{ id, recto, verso, fiche? }]`, `fiches`? (voir plus bas) |
| `qcm` | Questions mélangées | `questions` : `[{ id, question, choix: [..], bonne (numéro à partir de 0), explication, melanger? }]`, `nom_question`?, `retours`? |
| `exercices` | Exemple résolu, puis à toi | `exemple` (facultatif), `gabarits` |
| `ordre` | Remettre en ordre, puis appliquer | `etapes` (dans le bon ordre) ou `sequences`, `noms_etapes`?, `aides`?, `explication_erreur`?, `remarque_reussite`?, `suivant`?, `suite` (un gabarit, facultatif) |
| `figure` | Comprendre avant de répondre | `modele` : `"chronophotographie"` (`parametres` : `{ "intervalles": [1, 2, 10] }`) ou `"legende"` (voir plus bas) |
| `conjugaison` | Exemple résolu, puis à toi | `temps`, `verbes`, `exemple`?, `poids_groupes`?, `poids_personnes`? |
| `experience` | Exemple résolu, puis à toi | `exemple`?, `experiences` |
| `bilan` | Bilan et conseils | `conseils` : `[{ texte, si_score_inferieur?, si_erreur? }]` |

Conseils du bilan : sans condition, un conseil s'affiche toujours. `si_score_inferieur: n` ne l'affiche
que si le score de la séance est connu et plus bas que n (`100` : seulement s'il y a eu une erreur).
`si_erreur: code` ne l'affiche que si l'élève a fait cette erreur fréquente. Les deux conditions se
cumulent. Un conseil comme « Avant le contrôle : refais les couloirs 2, 3 et 5 sans erreur » doit porter
`si_score_inferieur: 100`, sinon il s'affiche même après un sans-faute.

### Fiches de cours des cartes

```json
"fiches": [
  { "id": "calculer", "titre": "Calculer une vitesse",
    "texte": "Il faut **2 mesures** : une distance et une durée.\n**v = d ÷ t**\n- 30 km en 2 h : 15 km/h" }
],
"cartes": [
  { "id": "c1", "recto": "Quelle est la formule de la vitesse ?", "verso": "v = d ÷ t", "fiche": "calculer" }
]
```

Facultatif, mais recommandé. Une fois la carte retournée, « Voir le cours » affiche la fiche désignée par `fiche` (l'`id` d'une fiche du même couloir).

- Une fiche explique une notion et sert à plusieurs cartes. 2 à 5 lignes courtes, 900 caractères au plus, avec les mots du cours.
- `\n` va à la ligne. Une ligne qui commence par `- ` devient une puce. `**gras**` comme ailleurs.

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

`regle` est facultatif : c'est un petit schéma « gauche → droite » de conversion. `enonce` est facultatif aussi. Avec plus de 2 étapes, elles sont numérotées ①, ②, ③…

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
- `calculs` : valeurs dérivées, calculées par l'appli. Un calcul peut en utiliser un autre, quel que soit l'ordre d'écriture, mais deux calculs ne peuvent pas dépendre l'un de l'autre.
- Dans les textes, `{x}` affiche une valeur et `{=formule}` un calcul, avec une virgule décimale.
- `indices` : révélés un par un. Le dernier, qui donne la réponse, n'apparaît qu'à la correction.
- `erreurs` : si la réponse de l'élève vaut la formule `si`, il voit `message`. Le `code` sert aux conseils du bilan (`si_erreur`). Codes utilisés : `operation_inverse`, `division_inversee`, `unite`.
- Variante à choix : à la place de `reponse`, mettre `choix` : `[{ texte, formule }]`, avec `bonne` valant `"max"`, `"min"` ou un numéro, plus une `explication`.

## QCM : options

- `"melanger": false` sur une question garde l'ordre de ses choix (pour « Oui » / « Non »).
- `"nom_question": "Phrase"` affiche « Phrase 3 » et « Phrase suivante » au lieu de « Question ».
- `"retours": { "juste": "Exact !", "faux": "Non." }` remplace « Bravo ! » et « Pas tout à fait. ».

## Ordre : plusieurs séquences, aide par étape

```json
{
  "id": "schema-narratif", "type": "ordre", "titre": "Le schéma narratif",
  "noms_etapes": ["a) Situation initiale", "b) Élément perturbateur", "…"],
  "aides": ["Cherche la situation stable du départ…", "…"],
  "sequences": [
    { "titre": "Conte : Le bûcheron et la flûte", "etapes": ["Il était une fois…", "…"] }
  ],
  "suivant": "Autre conte",
  "remarque_reussite": "Remarque : la situation initiale est à l'imparfait…",
  "explication_erreur": "Relis bien les 5 étapes dans l'ordre."
}
```

- `sequences` remplace `etapes` : une séquence est tirée au hasard, sans répétition avant d'avoir tout vu. Le bouton `suivant` passe à la suivante.
- `noms_etapes` et `aides` ont un élément par étape (toutes les séquences ont donc le même nombre d'étapes). Le nom s'affiche au-dessus de chaque phrase bien placée ; l'aide de l'étape attendue s'affiche après une erreur (« Pas encore. … »).
- Sans `aides`, une erreur fait seulement trembler le bouton.

## Conjugaison

Un verbe et une personne tirés au hasard ; l'élève écrit la forme conjuguée. Le pronom est affiché à part (`j'` devant une voyelle ou un h, « il » ou « elle », « ils » ou « elles » au hasard). La correction ignore la casse, les espaces et un pronom retapé. 2 essais, 3 indices (groupe, radical ou forme « il », terminaison), diagnostic des erreurs fréquentes, tableau des terminaisons affiché par l'appli.

**Les règles sont dans le code** (`js/conjugaison.js`) : radical de l'imparfait pris sur « nous » au présent, `-ç-` et `-ge-` devant a, `-iss-` du 2e groupe, « être » (ét-), passé simple du 3e groupe en I, U ou IN d'après la forme « il ». Le JSON ne fournit que les verbes, plus la forme qu'aucune règle ne peut deviner pour le 3e groupe :

```json
{
  "id": "imparfait", "type": "conjugaison", "titre": "Conjuguer à l'imparfait",
  "temps": "imparfait",
  "verbes": {
    "1": ["jouer", "annoncer", "manger"],
    "2": ["finir", "rougir"],
    "3": [{ "infinitif": "faire", "nous": "faisons" }, { "infinitif": "être", "nous": "sommes" }]
  }
}
```

```json
{
  "id": "passe-simple", "type": "conjugaison", "titre": "Conjuguer au passé simple",
  "temps": "passe-simple",
  "poids_groupes": [2, 1, 3],
  "poids_personnes": [1, 1, 2, 1, 1, 2],
  "verbes": {
    "1": ["chanter", "avancer"],
    "2": ["finir"],
    "3": [{ "infinitif": "venir", "il": "vint" }, { "infinitif": "courir", "il": "courut" }]
  }
}
```

- `temps` : `"imparfait"` ou `"passe-simple"`.
- 3e groupe : `nous` = forme « nous » au **présent** sans pronom (imparfait) ; `il` = forme « il » au **passé simple** (en -it, -ut ou -int). Seuls venir et tenir se conjuguent en IN.
- `poids_groupes` (3 nombres, groupes 1, 2, 3) : on tire d'abord le groupe, puis un verbe de ce groupe. Sans ce champ, chaque verbe a la même chance.
- `poids_personnes` (6 nombres, je → ils) : sans ce champ, chaque personne a la même chance.
- `exemple` : facultatif, même forme que pour les exercices.
- Codes d'erreur (pour `si_erreur` du bilan) : `present`, `passe_simple`, `imparfait`, `cedille`, `ge`, `e_inutile`, `iss`, `accents`, `circonflexe`, `groupe`, `type_3e`, `terminaison`.

## Figure « legende »

Des schémas SVG numérotés et trois sortes de questions tirées au hasard : quel nom pour ce numéro, quel numéro pour ce nom, organe mâle ou femelle (si des parties ont un `sexe`). Le repère du numéro concerné passe en jaune.

```json
{
  "id": "legender", "type": "figure", "modele": "legende", "titre": "Légender la fleur et la graine",
  "parametres": {
    "schemas": [{ "legende": "Une fleur en coupe", "svg": "<svg viewBox=\"0 0 320 270\" role=\"img\" aria-label=\"…\">…<g class=\"n\" data-n=\"1\"><circle cx=\"24\" cy=\"58\" r=\"13\"/><text x=\"24\" y=\"58\">1</text></g>…</svg>" }],
    "parties": [
      { "numero": 1, "nom": "un pétale", "explication": "Les pétales sont souvent colorés…" },
      { "numero": 3, "nom": "une étamine", "explication": "…", "sexe": "mâle" },
      { "numero": 4, "nom": "le pistil", "explication": "…", "sexe": "femelle" }
    ],
    "sexes": { "mâle": "Les étamines et leur pollen sont les organes mâles.", "femelle": "Le pistil et ses ovules sont les organes femelles." }
  }
}
```

- Chaque numéro est un groupe `<g class="n" data-n="…">` avec un cercle et un texte : l'appli les dessine en pastilles et surligne celle de la question.
- **Sécurité** : le SVG est refusé à l'import s'il contient `script`, `style`, `foreignObject`, `image`, `use`, `a`, une animation, un attribut `on…`, `href` ou `url(…)`. À l'affichage, il est de toute façon reconstruit avec une liste blanche de balises de dessin (`svg g path rect circle ellipse line polyline polygon text tspan title desc`) et d'attributs de présentation (`js/util/svg-propre.js`). Pas d'attribut `style` (bloqué par la politique de sécurité du site) : utiliser `fill`, `stroke`, `stroke-width`…
- 20 000 caractères au plus par schéma. Au moins 4 parties ; avec des `sexe`, il faut au moins une partie mâle et une femelle, et les deux textes de `sexes`.

## Expérience

Le témoin et l'expérience côte à côte, trois conclusions (une juste, deux fausses, mélangées). Indices pas à pas, construits par l'appli : comparer au témoin, trouver la seule différence, conclure. Une réussite ne compte « juste » que sans indice.

```json
{
  "id": "lire-une-experience", "type": "experience", "titre": "Lire une expérience",
  "exemple": { "titre": "Exemple résolu : l'expérience de Camerarius (B)", "etapes": ["Je compare avec l'expérience **témoin** (A)…", "…"], "astuce": "…" },
  "experiences": [{
    "id": "e1", "titre": "On enlève le pistil",
    "temoin": "Fleur normale.", "resultat_temoin": "Un fruit avec des graines se forme.",
    "experience": "On coupe le pistil de la fleur et on garde le reste.", "resultat": "Aucun fruit ne se forme.",
    "difference": "Il n'y a plus de pistil.",
    "conclusion": "Le fruit se forme à partir du pistil.",
    "fausses": ["Le fruit se forme à partir des pétales.", "Le pistil empêche la formation du fruit."]
  }]
}
```

`difference` et `conclusion` sont reprises dans la correction (« La seule différence avec le témoin : … Donc : … ») : les écrire comme des phrases complètes, avec un point.
