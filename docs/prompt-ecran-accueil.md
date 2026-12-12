Lis docs/refonte-visuelle.md et les maquettes de docs/maquettes/ (fichiers .dc.html : du HTML avec des styles en ligne, lis-les comme des maquettes, ne les copie pas tels quels dans l'appli). Elles montrent le rendu attendu :
- Main.dc.html : accueil élève (étape 3 du prompt)
- Chapitre.dc.html : la piste d'un chapitre (étape 4)
- Couloir.dc.html : un couloir, bonne réponse (étape 5)
- Fin.dc.html : fin de couloir (étape 6)
- AccueilPublic.dc.html : NOUVEL écran d'accueil public, avant connexion (étape 7 ci-dessous)

Ajoute ces deux étapes au plan de docs/refonte-visuelle.md, puis reprends là où on en est.

## Étape 7 · Écran d'accueil public (js/vues/accueil.js)

Refais l'accueil d'après AccueilPublic.dc.html, en gardant les textes et les liens actuels (Se connecter, Essayer : la vitesse, Espace parent, Confidentialité) :
- Grand bandeau tartan : petite pastille « Révisions de 6ème » avec le logo, titre « Hop, je révise ! » sur deux lignes en très grand, phrase d'accroche, puis deux gros boutons pleine largeur sur téléphone (« Se connecter » blanc, « Essayer sans compte : la vitesse » sombre avec une icône lecture jaune).
- Dans le bandeau, en décor (aria-hidden) : des couloirs de piste en courbe dessinés en SVG et un point jaune qui court le long d'une courbe (CSS offset-path). Animation coupée avec prefers-reduced-motion.
- « Comment ça marche » : les 4 étapes en couloirs tartan numérotés, une icône SVG jaune à droite de chacun, et une ligne d'arrivée en damier en bas.
- « Trois façons de t'entraîner » : cartes mémoire, questions mélangées, exercices guidés, chacune avec une pastille de couleur et une icône SVG.
- Encart parent sur fond jaune #ffc93c, texte sombre, bouton sombre « Espace parent ».
- Pied de page : « Données hébergées en Europe » et le lien Confidentialité.
- Sur ordinateur (plus de 900 px) : même contenu, bandeau sur deux colonnes (texte à gauche, piste à droite), « Trois façons » sur trois colonnes, largeur maximale de 1100 px.
- Pas d'image externe ni de police Google : Lexend locale, icônes en SVG en ligne.

## Étape 8 · Cartes mémoire en entraînement libre (js/couloirs/cartes.js)

En entraînement libre, les réponses ne changent pas les boîtes (c'est voulu), mais l'élève ne le comprend pas. Ajoute au-dessus de la carte un bandeau clair : « Entraînement libre : tes boîtes ne bougent pas. Prochaine révision : <date en clair, ex. demain> (<N> cartes). » Utilise prochaineDate() de js/progression/leitner.js et affiche « aujourd'hui », « demain » ou le jour de la semaine. Ajoute un test pour la mise en forme de la date.

Comme pour les autres étapes : un commit par étape, `node --test tests/` après chacune, captures à 390×844 et à 1280 px de large en clair et en sombre, et arrête-toi après chaque étape pour que je vérifie. Ne commite jamais docs/cours/.
