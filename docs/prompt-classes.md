Nouvelle fonctionnalité de Hop : les classes. Lis d'abord README.md, docs/cahier-des-charges.md, les migrations de supabase/migrations (profils, contenus, envois, invitations) et les Edge Functions. Crée une branche `classes`. Commence par me montrer ton plan (schéma, écrans, étapes) et attends mon accord avant de coder. Un commit par étape, tests à chaque étape.

## Décisions déjà prises

- Seul l'admin crée les classes et choisit les cours de chaque classe.
- Un enfant appartient à UNE seule classe.
- Une famille rejoint une classe de deux façons : un lien d'invitation de la classe (à partager dans le groupe WhatsApp des parents) ou un code de classe court saisi à l'inscription.
- Un cours envoyé en photo par un élève, une fois publié par l'admin, est ajouté automatiquement à la classe de cet élève.

## Base de données (migration + tests pgTAP)

- Table `classes` : id, nom (ex. « 6e2 · Collège Lamartine »), niveau, annee_scolaire (ex. « 2026-2027 »), code (6 caractères sans caractères ambigus 0/O/1/I/L, unique), jeton du lien d'invitation (long, aléatoire, unique), inscriptions_ouvertes (booléen), cree_le.
- Table `classe_contenus` : classe_id, contenu_id, ajoute_le, clé primaire (classe_id, contenu_id).
- `profils` : remplace la colonne texte `classe` par `classe_id` (référence classes, obligatoire pour un élève, null pour les autres rôles). Migration des données : crée une classe par valeur distincte de l'ancienne colonne, rattache les élèves, et relie à ces classes tous les contenus publiés actuels, pour que personne ne perde ses cours.
- Contenus : la contrainte unique (niveau, matiere, chapitre) empêche deux classes d'avoir leur propre version d'un même chapitre. Propose une solution (par exemple ajouter la classe d'origine du contenu à l'unicité) et explique-la-moi avant de l'appliquer.
- Un contenu peut être marqué `commun` (ex. la démo « vitesse ») : il est visible par toutes les classes.
- RLS : un élève ne voit que les contenus publiés reliés à sa classe (ou communs). Un parent voit les classes et les contenus de ses enfants. L'admin voit et gère tout. Personne d'autre que l'admin ne lit les codes ni les jetons d'invitation. Tests pgTAP : un élève de la classe A ne voit aucun contenu de la classe B, un parent ne voit pas les classes des autres familles, la progression existante n'est pas touchée.
- Envois : quand l'admin relie un envoi à un contenu publié (statut « publié »), le contenu est ajouté à la classe de l'élève (fonction SQL ou trigger, testé).

## Rejoindre une classe

- Lien : `https://hop.rubs.ovh/#/rejoindre/<jeton>` ouvre la création de compte parent avec la classe déjà choisie (nom de la classe affiché).
- Code : sur l'écran d'inscription parent, un champ « Code de la classe » ; la classe trouvée s'affiche avant de valider.
- La vérification du jeton et du code se fait côté serveur (Edge Function ou fonction SQL security definer), avec une limite de tentatives par IP et par minute pour empêcher de deviner les codes. Classe fermée (inscriptions_ouvertes = false) : message clair.
- L'enfant créé par le parent est rattaché à cette classe. Un parent qui a déjà un compte peut ajouter un enfant dans une autre classe avec un autre code.
- Les invitations par e-mail existantes continuent de marcher : l'admin choisit la classe au moment d'inviter.
- Le compte de l'élève reste sans nom ni e-mail (pseudo + mot de passe), comme aujourd'hui.

## Espace admin : onglet « Classes »

- Liste des classes : nom, nombre d'élèves, nombre de cours, inscriptions ouvertes ou fermées.
- Créer et modifier une classe.
- Pour une classe : bouton « Copier le lien d'invitation », bouton « Partager » (navigator.share sur iPhone), code bien lisible, « Nouveau code / nouveau lien » (l'ancien ne marche plus), ouvrir ou fermer les inscriptions.
- Cours de la classe : liste des contenus publiés avec cases à cocher pour relier ou retirer, regroupés par matière.
- Élèves de la classe (pseudos) et familles, avec la possibilité de changer un élève de classe.
- Dans « Contenus », pour chaque contenu, la liste des classes qui l'ont.

## Côté élève et parent

- L'élève ne voit que les cours de sa classe. Le nom de sa classe s'affiche dans « Moi ».
- Le parent voit la classe de chaque enfant dans son espace.

## Avant de me rendre la main

- `node --test tests/`, `npx supabase db reset`, `npx supabase test db` et `npx supabase db advisors` passent.
- Captures à 390×844 : rejoindre par lien, rejoindre par code, onglet admin « Classes », cours d'une classe.
- Ouvre une pull request. Rappelle-moi de lancer `npx supabase db push --remote` (et de déployer les Edge Functions modifiées) AVANT de fusionner, sinon le site en ligne appellera une base qui n'est pas à jour.
- Ne commite jamais docs/cours/.
