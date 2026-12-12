Tu travailles sur Hop (dépôt erkris/hop, site statique HTML/CSS/modules ES sans build, backend Supabase). Lis d'abord README.md, docs/cahier-des-charges.md, css/hop.css et css/couloirs.css. Crée une branche `refonte-visuelle`. Travaille par petits commits, un par étape ci-dessous, et lance `node --test tests/` après chaque étape.

Contraintes à respecter partout :
- Garder l'identité « piste d'athlétisme » : bandes tartan, couloirs numérotés, accent jaune #ffc93c, police Lexend (hébergée dans /fonts, pas de Google Fonts : RGPD et hors connexion).
- Mobile d'abord (iPhone, Safari et appli installée), thème clair et sombre via les variables existantes (light-dark).
- Toutes les animations désactivées avec prefers-reduced-motion (la règle existe déjà en fin de hop.css, la garder efficace).
- Accessibilité : vrais boutons et liens, cibles tactiles de 44 px au moins, contraste 4,5:1, aria-label sur les boutons à icône seule.
- Pas de dépendance externe, pas de framework, pas d'étape de build.
- Le format JSON des contenus (docs/format-contenu.md, schema 1) ne change pas.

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

## Étape 5 · Dans un couloir

- En haut : croix pour quitter, barre de progression en segments (vert fait, jaune en cours, gris à venir), compteur de série « ×4 » quand l'élève enchaîne au moins 2 bonnes réponses.
- Bonne réponse : champ ou choix en vert avec une coche qui rebondit, puis un panneau qui glisse du bas avec « Exact ! », l'explication et un gros bouton « Continuer ».
- Mauvaise réponse : secousse (l'animation `shake` existe), panneau rouge qui glisse du bas avec le message d'erreur précis.
- Garde le fonctionnement actuel des indices et des erreurs fréquentes.

## Étape 6 · Fin de couloir

Écran plein à la couleur de la matière : confettis CSS, 1 à 3 étoiles qui apparaissent l'une après l'autre, trois chiffres (bonnes réponses, meilleure série, jours de suite), une carte « À retenir » avec l'erreur la plus fréquente du couloir, et les boutons « Couloir suivant » et « Revoir mon erreur ».

## Données de progression

Étoiles par couloir : 3 si au moins 90 % sans indice, 2 si au moins 70 %, 1 sinon (règle dans un module testé, js/progression/). Série de jours : nombre de jours consécutifs avec au moins un couloir ou une session de cartes terminés. Calcule-les d'abord à partir de la progression existante si c'est possible. Sinon, ajoute une migration Supabase avec ses tests pgTAP (règles RLS comprises) et la synchronisation hors connexion déjà en place.

## Avant de me rendre la main

- `node --test tests/` et les tests Supabase passent, avec de nouveaux tests pour les étoiles et la série.
- Captures à 390×844 en clair et en sombre de l'accueil élève, d'un chapitre, d'un couloir (bonne et mauvaise réponse), de la fin de couloir, de l'espace parent et de l'écran admin d'un envoi.
- Une pull request vers main qui résume les changements, avec les captures.
