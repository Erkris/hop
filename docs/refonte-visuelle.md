# Refonte visuelle de Hop

Plan de travail de la branche `refonte-visuelle`. Un commit par étape, `node --test tests/` après chacune, captures à 390×844 (et à 1280 px de large à partir de l'étape 7) en clair et en sombre, arrêt après chaque étape pour vérification. `docs/cours/` n'est jamais commité.

## Maquettes (docs/maquettes/)

Fichiers `.dc.html` : du HTML avec des styles en ligne, à lire comme des maquettes du rendu attendu, pas à copier tels quels dans l'appli (pas de Google Fonts, pas de styles en ligne).

| Maquette | Écran | Étape |
|---|---|---|
| Main.dc.html | accueil élève (#/matieres) | 3 |
| ~~Chapitre.dc.html~~ | piste d'un chapitre (remplacée par PisteV2) | 4 |
| PisteV2.dc.html | piste d'un chapitre, téléphone | 4 bis |
| PisteV2PC.dc.html | piste d'un chapitre, ordinateur | 4 bis |
| Couloir.dc.html | un couloir, bonne réponse | 5 |
| Fin.dc.html | fin de couloir | 6 |
| AccueilPublic.dc.html | accueil public, avant connexion | 7 |

## État d'avancement

- [x] Étape 1 · Corrections de mise en page (et 1 bis : champs, boutons du parent, `.btn.petit` à 44 px)
- [x] Étape 2 · Couleurs par matière
- [x] Étape 3 · Accueil élève
- [x] Étape 4 · Écran du chapitre (la piste)
- [x] Étape 5 · Dans un couloir
- [x] Étape 6 · Fin de couloir
- [x] Étape 6 bis · Alignement des étapes 3 à 6 sur les maquettes
- [x] Étape 7 · Écran d'accueil public
- [x] Étape 8 · Cartes mémoire en entraînement libre
- [x] Étape 8 bis · Les boîtes des cartes mémoire (barre empilée, pastilles, résumé)
- [x] Étape 8 ter · « Revoir mon erreur » repose vraiment les questions ratées
- [x] Étape 4 bis · La piste d'un chapitre, v2
- [x] Rejouer un couloir terminé = repartir de zéro (séance neuve, record à battre)
- [ ] Captures finales et pull request vers main

---

## Étape 1 · Corrections de mise en page (prioritaire)

Problèmes signalés sur iPhone :
1. La barre d'onglets du bas n'est pas toujours collée en bas : sur les pages courtes et dans l'appli installée (iOS 26), elle flotte au-dessus du bas de l'écran avec un vide en dessous.
2. Un liseré bleu horizontal apparaît sous le contenu : c'est l'anneau de focus de `<main id="app" tabindex="-1">`, qui reçoit `app.focus()` à chaque changement d'écran (js/app.js).
3. Les boutons ne sont pas alignés : largeurs différentes selon le texte, et « Supprimer l'envoi » seul à droite (espace admin, écran d'un envoi).

Applique ce correctif dans css/hop.css (déjà testé dans Chromium à 390 px, à vérifier sur iPhone) :

```diff
@@ Base
+/* Le conteneur reçoit le focus à chaque changement d'écran (lecteurs d'écran) :
+   pas de liseré bleu visible pour autant. */
+#app:focus { outline: none; }

@@ Écrans connectés
-.avec-onglets { padding-bottom: calc(72px + var(--safe-bottom)); }
+.avec-onglets {
+  /* Toute la hauteur de l'écran (lvh), barre d'onglets en sticky plutôt qu'en
+     fixed : iOS 26 décale parfois les éléments fixed vers le haut. */
+  min-height: 100vh; min-height: 100lvh;
+  display: flex; flex-direction: column;
+}
+body:has(.avec-onglets) { padding-bottom: 0; }
 .onglets {
-  position: fixed; left: 0; right: 0; bottom: 0; z-index: 10;
+  position: sticky; bottom: 0; z-index: 10; margin-top: auto;

@@ fin du fichier
+/* Boutons sur téléphone : un gros bouton par ligne, même largeur.
+   Les petits (.petit) restent côte à côte, sauf la suppression en fin de traitement. */
+@media (max-width: 600px) {
+  .row:not(.centre) > .btn:not(.petit),
+  .card > .btn, .etape-traitement > .btn,
+  .fin-traitement > .btn { flex: 1 1 100%; width: 100%; }
+  .fin-traitement { margin-top: 18px; padding-top: 14px; border-top: 1px dashed var(--line); }
+}
```

Puis passe en revue tous les écrans (élève, parent, admin, couloirs) à 390 px de large : boutons d'une même zone de même largeur, action principale en premier, action destructive séparée en bas. Vérifie que les rangées « champ + Vérifier + Indice » des exercices et de la conjugaison restent utilisables.

## Étape 2 · Couleurs par matière

Dans couloirs.css, ajoute les matières manquantes (elles tombent aujourd'hui sur le rouge par défaut) : `.matiere-mathematiques` violet #6b4fbb et `.matiere-histoire-geographie` ocre #a3570c, avec leurs `--tar2` clair et sombre comme les autres. Vérifie comment le nom de matière est transformé en classe et que « Mathématiques » et « Histoire-géographie » tombent bien sur ces classes. La couleur de la matière colore la bande du chapitre, les couloirs, les barres de progression et l'écran de fin.

## Étape 3 · Accueil élève (#/matieres)

- Bandeau tartan : « Salut, <pseudo> ! », pastille jaune « N jours » avec une petite flamme SVG animée, et les 7 jours de la semaine en pastilles (fait : jaune avec ✓, aujourd'hui : pointillés, à venir : discret).
- Carte sombre « Cartes à revoir » : nombre de cartes Leitner dues aujourd'hui, toutes matières, et bouton qui lance la révision.
- Liste « Mes chapitres » : pastille de couleur de la matière (sigle Ma, HG, PC, Fr, SVT), titre, pourcentage, barre de progression qui se remplit à l'affichage. « Fini ! » à 100 %.
- Icônes de la barre d'onglets : remplace les emoji par des SVG en trait (currentColor), onglet actif sur fond teinté.

## Étape 4 · Écran du chapitre (la piste)

- En haut : barre de progression du chapitre « 5 / 16 », pastilles « X étoiles sur Y » et « ≈ N min restantes ».
- Chaque couloir se remplit d'un fond clair proportionnel à sa progression.
- Couloir terminé : 0 à 3 étoiles. Couloir en cours : fond plus sombre et point jaune qui pulse.

## Étape 4 bis · La piste d'un chapitre, v2

Maquettes PisteV2.dc.html (téléphone) et PisteV2PC.dc.html (ordinateur), qui remplacent Chapitre.dc.html.
- Bug à corriger d'abord : la barre de progression du chapitre paraît pleine à 0 / 6. Elle doit être vide à 0 et proportionnelle ensuite (couloirs terminés / couloirs hors bilan).
- En-tête : titre court (le nom du chapitre sans « : je m'entraîne »), fil d'Ariane, trois pastilles (« N couloirs », « ≈ N min restantes », « N ★ sur M » en jaune), puis la barre « X / N ».
- La piste : ligne de départ blanche verticale à gauche ; numéros peints en grand, blanc à 55 % d'opacité ; chaque couloir a une icône SVG selon son type (cartes, qcm, figure, exercices, conversion, expérience…) et une durée estimée dans le sous-titre.
- États : terminé (fond clair rempli à 100 % depuis la ligne de départ, étoiles à droite) ; en cours (fond assombri, fond rempli selon la progression, point jaune qui pulse à cet endroit, bouton « Reprendre ») ; pas commencé (opacité 72 %). Le bilan devient l'« Arrivée » avec une bande en damier.
- Ordinateur (plus de 900 px) : contenu centré, 1100 px au plus ; la piste dans une carte arrondie à gauche ; à droite un panneau « Mon chapitre » avec un anneau de progression SVG, les étoiles, le temps restant, le dernier passage, un gros bouton « Reprendre : couloir N » et le nombre de cartes mémoire à revoir à la prochaine date.
- Durée estimée : un nombre de minutes par type de couloir, défini dans un module testé.

Fait :
- Cause du bug de la barre : la CSP (`style-src 'self'`) bloquait l'attribut `style` posé par le code, donc `--p` restait vide et la barre prenait toute la largeur. Toutes les barres étaient touchées (chapitre, accueil, couloirs, confettis). `h()` applique désormais `style` par le CSSOM, que la CSP autorise. Les captures se font maintenant sans contourner la CSP.
- Durées : `js/progression/durees.js` (minutes par type, minutes restantes au prorata), testé dans `tests/durees.test.mjs`.
- Contraste : la piste est assombrie de 25 % par rapport à l'en-tête, et un couloir pas commencé estompe son numéro et son icône à 72 % mais son texte à 80 % seulement : le texte blanc garde au moins 4,5 de contraste sur toutes les matières (vert SVT compris).
- Un couloir commencé plus loin dans l'ordre (pas le couloir courant) est rempli mais pas estompé.
- L'introduction du chapitre (« Six couloirs, environ 20 minutes… ») n'est plus affichée : les pastilles donnent ces informations.

## Rejouer un couloir terminé

Ouvrir un couloir déjà terminé (depuis la piste, ou « M'entraîner encore » en fin de séance sans erreur) démarre une séance neuve : segments vides (vert : juste du premier coup sans indice, rouge sinon), score et série à 0, et remise à zéro dans la progression de tentatives, réussites et erreurs (maj à maintenant, pour la synchronisation). Le meilleur score est gardé, donc les étoiles ne baissent jamais : un couloir est « terminé » dès qu'il a 5 réponses ou un meilleur score. Sous le titre : « Ton record : ★★☆ · Vise 100 % ! ». En fin de séance : le score de la séance, et « Nouveau record ! » avec l'étoile gagnée qui s'anime. Un couloir terminé avec un meilleur score de 0 n'est pas remis à zéro (il perdrait son étoile). Tests : tests/rejouer.test.mjs et supabase/tests/database/09_remise_a_zero.test.sql.

## Étape 5 · Dans un couloir

- En haut : croix pour quitter, barre de progression en segments (vert fait, jaune en cours, gris à venir), compteur de série « ×4 » quand l'élève enchaîne au moins 2 bonnes réponses.
- Bonne réponse : champ ou choix en vert avec une coche qui rebondit, puis un panneau qui glisse du bas avec « Exact ! », l'explication et un gros bouton « Continuer ».
- Mauvaise réponse : secousse (l'animation `shake` existe), panneau rouge qui glisse du bas avec le message d'erreur précis.
- Garde le fonctionnement actuel des indices et des erreurs fréquentes.

## Étape 6 · Fin de couloir

Écran plein à la couleur de la matière : confettis CSS, 1 à 3 étoiles qui apparaissent l'une après l'autre, trois chiffres (bonnes réponses, meilleure série, jours de suite), une carte « À retenir » avec l'erreur la plus fréquente du couloir, et les boutons « Couloir suivant » et « Revoir mon erreur ».

## Étape 6 bis · Alignement sur les maquettes

Écarts relevés entre les écrans des étapes 3 à 6 et les maquettes :
- Accueil élève : titre et pastille « N jours » sur la même ligne, phrase « Encore un entraînement aujourd'hui pour garder ta série. », jours de la semaine avec la lettre sous la pastille, cercles décoratifs ; carte « Cartes à revoir » compacte (nombre dans un carré jaune, matières et durée, bouton « Go ») ; « Mes chapitres » avec « N en cours » ; lignes de chapitre compactes (sigle, titre, pourcentage à la couleur de la matière, barre).
- Chapitre : nombre « 5 / 16 » sur la ligne de la barre ; pas de point sur les couloirs à faire ; étoiles en SVG ; couloir en cours « En cours · n / 5 ».
- Couloir : quand la question est finie, panneau en feuille collée en bas (coins arrondis, bord haut épais) et bouton « Continuer » vert pour une bonne réponse ; sous « Exact ! », la série en cours ; compteur « ×N » avec un éclair ; coche dans le champ.
- Fin : étoiles en SVG (celle du milieu plus grande), titre puis nom du couloir, chiffres au-dessus de leur libellé, « jours de suite » sur fond jaune, boutons en bas de l'écran, « Revoir mon erreur » en contour blanc.

## Étape 7 · Écran d'accueil public (js/vues/accueil.js)

Refaire l'accueil d'après AccueilPublic.dc.html, en gardant les textes et les liens actuels (Se connecter, Essayer : la vitesse, Espace parent, Confidentialité) :
- Grand bandeau tartan : petite pastille « Révisions de 6ème » avec le logo, titre « Hop, je révise ! » sur deux lignes en très grand, phrase d'accroche, puis deux gros boutons pleine largeur sur téléphone (« Se connecter » blanc, « Essayer sans compte : la vitesse » sombre avec une icône lecture jaune).
- Dans le bandeau, en décor (aria-hidden) : des couloirs de piste en courbe dessinés en SVG et un point jaune qui court le long d'une courbe (CSS offset-path). Animation coupée avec prefers-reduced-motion.
- « Comment ça marche » : les 4 étapes en couloirs tartan numérotés, une icône SVG jaune à droite de chacun, et une ligne d'arrivée en damier en bas.
- « Trois façons de t'entraîner » : cartes mémoire, questions mélangées, exercices guidés, chacune avec une pastille de couleur et une icône SVG.
- Encart parent sur fond jaune #ffc93c, texte sombre, bouton sombre « Espace parent ».
- Pied de page : « Données hébergées en Europe » et le lien Confidentialité.
- Sur ordinateur (plus de 900 px) : même contenu, bandeau sur deux colonnes (texte à gauche, piste à droite), « Trois façons » sur trois colonnes, largeur maximale de 1100 px.
- Pas d'image externe ni de police Google : Lexend locale, icônes en SVG en ligne.

## Étape 8 · Cartes mémoire en entraînement libre (js/couloirs/cartes.js)

En entraînement libre, les réponses ne changent pas les boîtes (c'est voulu), mais l'élève ne le comprend pas. Ajouter au-dessus de la carte un bandeau clair : « Entraînement libre : tes boîtes ne bougent pas. Prochaine révision : <date en clair, ex. demain> (<N> cartes). » Utiliser prochaineDate() de js/progression/leitner.js et afficher « aujourd'hui », « demain » ou le jour de la semaine. Ajouter un test pour la mise en forme de la date.

## Étape 8 bis · Les boîtes des cartes mémoire

Remplacer les 5 cases de boîtes par une barre empilée en 5 segments (du rouge au vert, largeur proportionnelle au nombre de cartes), puis 5 pastilles de même hauteur sur une ligne (chiffre en gras + un seul mot : apprendre, presque, en route, sue, acquise), les boîtes vides grisées, et une phrase de résumé « N cartes en boîte X · prochaine révision … ».

## Étape 8 ter · « Revoir mon erreur »

Sur l'écran de fin, le bouton repose les éléments ratés de la séance (question, exercice avec les mêmes nombres, verbe, schéma, expérience, suite d'étapes, carte), dans l'ordre, avant de reprendre le tirage normal. Bandeau « Tu revois une erreur de ta séance » ; ces reprises comptent pour l'entraînement mais pas pour le score. Libellé selon le cas : « Revoir mon erreur », « Revoir mes N erreurs », « M'entraîner encore » (sans erreur).

## Données de progression

Étoiles par couloir : 3 si au moins 90 % sans indice, 2 si au moins 70 %, 1 sinon (règle dans un module testé, js/progression/). Série de jours : nombre de jours consécutifs avec au moins un couloir ou une session de cartes terminés. Calcule-les d'abord à partir de la progression existante si c'est possible. Sinon, ajoute une migration Supabase avec ses tests pgTAP (règles RLS comprises) et la synchronisation hors connexion déjà en place.

## Avant de me rendre la main

- `node --test tests/` et les tests Supabase passent, avec de nouveaux tests pour les étoiles et la série.
- Captures à 390×844 en clair et en sombre de l'accueil élève, d'un chapitre, d'un couloir (bonne et mauvaise réponse), de la fin de couloir, de l'espace parent et de l'écran admin d'un envoi.
- Une pull request vers main qui résume les changements, avec les captures.

---

## Interface ludique : la mare (branche `interface-ludique`)

La piste d'athlétisme laisse la place à une mare : une grenouille saute de nénuphar en nénuphar, un par exercice.

- **Texte au strict utile** : méthode et consigne d'un exercice passent derrière « ? » (ouvert à la première visite). L'élève lit « étape » ; « couloir » reste le nom technique dans les contenus JSON (`enEtapes` traduit « couloirs 2, 3 et 5 » dans les conseils).
- **Mascotte** : `js/util/mascotte.js` (dessin original, humeurs content, joie, oups, pense). Décorative, toujours `aria-hidden`.
- **Accessoires** : `js/progression/tenue.js`, débloqués à 3, 8, 15, 24, 35, 50 et 70 étoiles. Choix gardé sur l'appareil (`hop-tenue:<id>`), pas encore synchronisé.
- **Pictogrammes des matières** : `js/util/pictos.js`.
- **Styles** : `css/ludique.css`, chargé en dernier. La classe `monde-mare` (posée sur `<body>` par `js/app.js`) donne la couleur d'eau à l'élève et aux pages publiques ; parent et admin gardent le tartan.
- Animations coupées avec `prefers-reduced-motion`. Captures : `docs/captures/interface-ludique/`.
