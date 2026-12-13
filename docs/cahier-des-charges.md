# Hop – Cahier des charges

10 décembre 2026 · Pierre

## Objectif et périmètre de la V1

Hop est une application web de révision pour élèves de 6ème, utilisable sur téléphone, où chaque élève a un compte et retrouve sa progression sur tous ses appareils.

**Dans la V1**

- Une seule application qui affiche tous les chapitres à partir de contenus stockés en base (plus une page HTML par chapitre).
- Les couloirs d'exercices actuels : cartes mémoire avec boîtes de Leitner, questions mélangées, exemple résolu puis exercices générés avec indices, remise en ordre, schémas à légender, conjugaison en saisie libre, lecture d'expérience, correction expliquée, bilan et conseils.
- Comptes élèves créés par un parent, connexion depuis mobile.
- Progression et scores sauvegardés par élève.
- Envoi de cours par les élèves (photos ou texte) vers un espace admin.
- Espace admin pour Pierre : traiter les envois, importer et publier les contenus.

**Hors V1**

- Contenus créés par des parents ou des professeurs.
- Autres niveaux que la 6ème (le modèle de données le permet déjà).
- Application native App Store.

## Rôles et authentification

Trois rôles, et chaque enfant a un seul parent, qui crée son compte, pour respecter le RGPD (consentement parental avant 15 ans).

| Rôle | Qui | Peut faire |
| --- | --- | --- |
| Parent | Adulte qui inscrit son enfant | Créer le compte de l'enfant, voir sa progression, supprimer le compte |
| Élève | Enfant inscrit par un parent | Réviser, voir sa progression, envoyer des cours |
| Admin | Pierre | Tout voir, traiter les envois, publier les contenus, créer les classes et choisir leurs cours |

**Connexion**

- Parent : e-mail et mot de passe, avec confirmation par e-mail.
- Élève : pseudo et mot de passe ou code à 6 chiffres définis par le parent, sans e-mail. Techniquement, un e-mail interne non distribuable est généré (ex. `pseudo@eleves.hop.local`).
- Session gardée sur le téléphone : l'élève ne se reconnecte pas à chaque fois.
- Inscription sur invitation uniquement, l'inscription libre restant désactivée côté Supabase : Pierre invite un parent par e-mail depuis l'espace admin, ou le parent rejoint une classe par son lien d'invitation ou son code, puis reçoit le même e-mail d'invitation. Les comptes élèves passent par une fonction serveur appelée par le parent.
- Chaque élève appartient à une seule classe ; un parent peut avoir des enfants dans des classes différentes.
- Le rôle (`parent`, `eleve`, `admin`) est stocké dans `app_metadata`, que l'utilisateur ne peut pas modifier.

**Données personnelles**

- Élève : pseudo et classe seulement. Aucun nom, aucune photo de profil.
- Code et lien d'invitation d'une classe lisibles par le serveur seulement ; tentatives limitées par adresse IP et par minute.
- Hébergement Supabase en région Europe (Paris).
- Page de confidentialité et bouton « Supprimer le compte » (supprime progression et envois).
- Photos de cours supprimées après publication du contenu.

## Écrans

L'application reste une seule page web, pensée d'abord pour iPhone, avec le style de la page « vitesse » (docs/modele-vitesse.html).

| Espace | Écran | Contenu |
| --- | --- | --- |
| Public | Accueil | Présentation, bouton « Se connecter », lien parent « Créer un compte » (sur invitation) |
| Public | Connexion | Pseudo ou e-mail, mot de passe |
| Public | Rejoindre une classe | Par le lien d'invitation (`#/rejoindre/<jeton>`) ou le code (`#/rejoindre`) : la classe, puis l'e-mail du parent |
| Élève | Mes matières | Matières, puis chapitres publiés de sa classe et communs, avec un indicateur de progression par chapitre |
| Élève | Chapitre | Les couloirs d'exercices, chacun avec sa méthode d'apprentissage indiquée |
| Élève | Couloir | Exercice en cours, indices pas à pas, correction expliquée |
| Élève | Mon bilan | Scores par chapitre, cartes à revoir aujourd'hui, conseils de révision |
| Élève | Envoyer un cours | Matière, titre du chapitre, photos ou texte, consigne de masquer son nom |
| Élève | Mes envois | Liste des envois avec statut (reçu, en cours, publié, refusé) |
| Parent | Mes enfants | Ajouter un enfant (classe du lien, du code ou d'arrivée), voir sa classe et son bilan, changer de classe par code, réinitialiser son mot de passe, supprimer le compte |
| Admin | Envois reçus | Liste filtrable par statut et matière, aperçu des photos, téléchargement |
| Admin | Contenus | Import d'un JSON (pour une classe, commun ou sans classe), aperçu comme un élève, publier ou dépublier, classes de chaque contenu |
| Admin | Classes | Créer une classe, code et lien (copier, partager, renouveler), ouvrir ou fermer les inscriptions, cours à cocher par matière, élèves et familles, changer un élève de classe |
| Admin | Utilisateurs | Inviter un parent (avec une classe), nombre de comptes, activité, suppression |

## Progression par élève

Chaque élève a sa propre progression, liée à son compte et synchronisée entre ses appareils (téléphone, tablette, ordinateur).

**Ce qui est sauvegardé**

- Pour chaque carte mémoire : sa boîte de Leitner (1 à 5) et sa date de prochaine révision.
- Pour chaque couloir : nombre de réponses, bonnes réponses, meilleur score, date du dernier passage.
- Les erreurs fréquentes rencontrées (ex. oubli d'unité, opération inverse), pour cibler les conseils du bilan.

**Boîtes de Leitner**

| Boîte | Prochaine révision |
| --- | --- |
| 1 | le jour même |
| 2 | 1 jour |
| 3 | 3 jours |
| 4 | 7 jours |
| 5 | 14 jours |

Bonne réponse : la carte monte d'une boîte. Mauvaise réponse : elle revient en boîte 1.

**Fonctionnement hors connexion**

- Chaque réponse est d'abord enregistrée sur le téléphone, puis envoyée à Supabase dès que le réseau est là.
- En cas de conflit entre deux appareils, la mise à jour la plus récente gagne, carte par carte.

## Envoi de cours et circuit de traitement

Les élèves envoient leurs cours depuis l'application, Pierre les traite dans l'espace admin, et le contenu généré est publié pour tous les élèves.

1. **Envoi** : l'élève choisit la matière, saisit le titre du chapitre, ajoute jusqu'à 10 photos et/ou du texte. Les photos sont compressées sur le téléphone avant l'envoi (environ 1 600 px de large).
2. **Réception** : les photos vont dans le stockage privé `envois`, une ligne est créée dans la table `envois` avec le statut « reçu ». Un e-mail de notification part vers Pierre.
3. **Traitement** : Pierre ouvre l'envoi, télécharge les photos et passe le statut à « en cours ».
4. **Génération** : Pierre transmet les photos à Claude, qui produit le contenu au format JSON (section Format JSON) et signale les erreurs relevées sur la fiche.
5. **Import** : Pierre importe le JSON dans l'espace admin, vérifie l'aperçu, puis publie. L'envoi passe à « publié » et est relié au contenu.
6. **Nettoyage** : les photos de l'envoi sont supprimées 30 jours après publication.

**Création par IA (depuis l'espace admin)**

Les étapes 4 et 5 peuvent se faire sans quitter Hop : « Créer le chapitre avec l'IA » sur un envoi, ou
« Créer un chapitre » avec des photos déposées par l'admin.

- La fonction `generer-contenu` envoie les photos, le format des contenus et les consignes pédagogiques
  à Claude (Opus 5.5 par défaut, réglable), une étape par appel : plan, puis chaque couloir, validé par le
  même validateur que l'application (2 corrections au plus).
- L'admin relit un aperçu lisible, sans JSON : il modifie un texte, supprime un élément ou demande une
  retouche en langage naturel pour un couloir.
- « Vérifier les fautes » (`verifier-contenu`) : orthographe, typographie française, cohérence avec les
  photos, faits, calculs, QCM, indices ; les gabarits sont aussi tirés 200 fois par le code. Chaque
  remarque propose une correction appliquée seulement sur clic.
- « Ajouter un morceau de cours » (`completer-contenu`) sur un chapitre publié : l'IA propose seulement
  des ajouts, fusionnés par le code sans toucher aux id existants ; publication en version + 1.
- Budget mensuel en euros réglable ; au-delà, les appels sont refusés. Clé API seulement dans les secrets
  des fonctions. Aucune donnée d'élève n'est envoyée à l'IA.

**Règles**

- Un même chapitre envoyé par plusieurs élèves donne un seul contenu : l'admin peut rattacher un envoi à un contenu existant.
- Un envoi refusé (illisible, hors programme) passe au statut « refusé » avec un court message visible par l'élève.
- Limite : 5 envois par élève et par semaine, pour éviter les abus.

## Modèle de données Supabase

Sept tables et un espace de stockage privé (plus, pour la création par IA : `reglages_ia`, `prix_modeles`,
`appels_ia`, `generations` et le stockage privé `photos-ia`, réservés à l'admin), toutes protégées par la sécurité au niveau des lignes (RLS).

| Table | Colonnes principales | Rôle |
| --- | --- | --- |
| `classes` | `id`, `nom`, `niveau`, `annee_scolaire`, `code` (6 caractères, sans 0/O/1/I/L), `jeton` (64 caractères), `inscriptions_ouvertes`, `cree_le` | Une classe ; nom unique par année |
| `classe_contenus` | `classe_id`, `contenu_id`, `ajoute_le` | Les cours de chaque classe |
| `profils` | `id` (= utilisateur), `role`, `pseudo`, `classe_id`, `parent_id`, `cree_le` | Un profil par compte, l'élève pointe vers son parent et sa classe (obligatoire pour un élève, vide sinon) |
| `contenus` | `id`, `niveau`, `matiere`, `chapitre`, `titre`, `version`, `donnees` (jsonb), `publie`, `commun`, `classe_origine_id`, `maj` | Un chapitre de cours au format JSON ; une version par classe d'origine (vide : commune ou générique) |
| `progression_cartes` | `eleve_id`, `contenu_id`, `carte_id`, `boite`, `prochaine_revision`, `maj` | Une ligne par carte mémoire et par élève |
| `progression_couloirs` | `eleve_id`, `contenu_id`, `couloir_id`, `tentatives`, `reussites`, `meilleur_score`, `erreurs` (jsonb), `dernier_passage` | Une ligne par couloir et par élève |
| `envois` | `id`, `eleve_id`, `matiere`, `chapitre`, `texte`, `photos` (liste des chemins), `statut`, `contenu_id`, `message_admin`, `cree_le`, `publie_le`, `photos_supprimees_le` | Un cours envoyé par un élève |

Stockage `envois` : privé, chemin `{eleve_id}/{envoi_id}/{n}.jpg`, jamais de lien public (liens signés de courte durée pour l'admin).

**Règles d'accès (RLS)**

| Donnée | Élève | Parent | Admin |
| --- | --- | --- | --- |
| `profils` | Lire le sien | Lire le sien et celui de son enfant | Tout |
| `classes` | Lire la sienne (sans code ni jeton) | Lire celles de ses enfants et sa classe d'arrivée (sans code ni jeton) | Lire ; code, jeton et modifications par la fonction `gerer-classe` |
| `classe_contenus` | Lire ceux de sa classe | Lire ceux des classes de ses enfants | Tout |
| `contenus` | Lire les publiés de sa classe et les communs | Lire les publiés des classes de ses enfants et les communs | Tout, publier |
| `progression_*` | Lire et écrire la sienne | Lire celle de son enfant | Lire |
| `envois` | Créer et lire les siens | Lire ceux de son enfant | Tout, changer le statut |
| Photos | Déposer dans son dossier | Aucun accès | Lire, supprimer |

**Points de vigilance**

- Le rôle admin est lu dans `app_metadata` (jamais `user_metadata`, modifiable par l'utilisateur).
- Les règles de mise à jour vérifient le propriétaire avant ET après (`using` + `with check`), pour qu'un élève ne puisse pas attribuer une ligne à un autre.
- Un élève ne peut pas modifier le `statut` de ses envois : seul l'admin le peut.
- La classe d'un élève vient de `app_metadata.classe_id`, posée par le serveur (lien ou code vérifié, ou admin) : ni l'élève ni le parent ne la choisissent directement.
- Un envoi publié ajoute son contenu à la classe de l'élève (déclencheur).
- La clé `secret` de Supabase reste uniquement dans les fonctions serveur, jamais dans la page.

## Format JSON d'un contenu

Un chapitre = un fichier JSON stocké dans `contenus.donnees` : l'application sait afficher chaque type de couloir, Claude produit seulement les données.

| Type de couloir | Méthode affichée | Données |
| --- | --- | --- |
| `cartes` | Rappel actif, boîtes de Leitner | Liste de cartes recto / verso, chacune avec un `id` stable |
| `qcm` | Questions mélangées | Questions, choix, bonne réponse, explication |
| `exercices` | Exemple résolu puis exercices au hasard | Un exemple résolu, des gabarits avec variables, indices pas à pas, erreurs fréquentes |
| `ordre` | Remettre en ordre, puis appliquer | Étapes dans le bon ordre, ou plusieurs séquences tirées au hasard ; nom et aide propres à chaque étape ; question d'application facultative |
| `figure` | Comprendre avant de répondre | Un modèle de figure : `chronophotographie` (dessin généré par l'appli) ou `legende` (schéma SVG numéroté fourni dans le JSON) |
| `conjugaison` | Exemple résolu, puis à toi | Le temps (imparfait ou passé simple) et les listes de verbes ; les règles sont dans le code |
| `experience` | Exemple résolu, puis à toi | Des expériences : témoin, expérience, résultats, seule différence, conclusion juste et deux fausses |
| `bilan` | Bilan et conseils | Conseils de révision selon le score et les erreurs |

```json
{
  "schema": 1,
  "niveau": "6e",
  "matiere": "Physique-chimie",
  "chapitre": "Vitesse",
  "titre": "Vitesse, distance et durée",
  "couloirs": [
    {
      "id": "cartes-vitesse",
      "type": "cartes",
      "cartes": [
        { "id": "c1", "recto": "Formule de la vitesse", "verso": "vitesse = distance ÷ durée" }
      ]
    },
    {
      "id": "qcm-vitesse",
      "type": "qcm",
      "questions": [
        { "id": "q1", "question": "Quelle unité pour une vitesse ?", "choix": ["km/h", "km", "h"], "bonne": 0, "explication": "Une vitesse est une distance par unité de temps." }
      ]
    },
    {
      "id": "ex-vitesse",
      "type": "exercices",
      "exemple": { "enonce": "...", "etapes": ["...", "..."] },
      "gabarits": [
        {
          "id": "g1",
          "enonce": "Un cycliste parcourt {d} km en {t} h. Quelle est sa vitesse ?",
          "variables": { "d": { "min": 10, "max": 60, "pas": 5 }, "t": { "min": 1, "max": 4, "pas": 1 } },
          "reponse": "d / t",
          "unite": "km/h",
          "indices": ["On cherche une vitesse.", "vitesse = distance ÷ durée"],
          "erreurs": [
            { "si": "d * t", "message": "Tu as multiplié : pour une vitesse, on divise la distance par la durée." }
          ]
        }
      ]
    },
    {
      "id": "bilan",
      "type": "bilan",
      "conseils": [ { "si_score_inferieur": 60, "texte": "Revois les cartes mémoire avant de refaire les exercices." } ]
    }
  ]
}
```

- Les formules (`reponse`, `si`) sont calculées par un petit évaluateur maison (+ − × ÷, parenthèses, variables), jamais par `eval`.
- Le champ `schema` permet de faire évoluer le format sans casser les anciens contenus.
- Les `id` des cartes et couloirs ne changent jamais d'une version à l'autre, sinon la progression des élèves serait perdue.
- L'import vérifie le JSON (champs obligatoires, types connus) avant de l'enregistrer.
- Le détail de chaque type, avec des exemples, est dans [format-contenu.md](format-contenu.md).
- **Couleur principale selon la matière** : bleu `#2f6fb5` pour le Français, vert `#2f8f5b` pour la SVT, rouge `#c8442a` pour la Physique-chimie.

### Types ajoutés pour « Le conte » et « La plante à fleurs »

- **`conjugaison`** : verbe tiré au hasard, personne au hasard, saisie libre. Le pronom est affiché à part (j' devant voyelle ou h, il ou elle au hasard). Correction tolérante sur la casse et sur un pronom retapé. Les règles restent dans le code du moteur (`js/conjugaison.js`) : radical de l'imparfait pris sur « nous » au présent, -ç- et -ge- devant a, -iss- au 2e groupe, « être » en ét-, passé simple du 3e groupe en I, U ou IN. Le JSON fournit seulement les listes de verbes par groupe et, pour le 3e groupe, la forme « nous » au présent (imparfait) ou la forme « il » au passé simple. Diagnostics : présent au lieu d'imparfait, passé simple au lieu d'imparfait et inversement, cédille oubliée, e devant a oublié ou inutile devant i, -iss- oublié, accents, accent circonflexe de nous et vous, terminaison d'un autre groupe, mauvais type I/U/IN au 3e groupe. Deux essais, trois indices pas à pas, réussite comptée seulement du premier coup et sans indice.
- **`figure` modèle `legende`** : un ou plusieurs schémas SVG avec des numéros (`<g class="n" data-n="3">`), et trois sortes de questions : quel nom pour ce numéro, quel numéro pour ce nom, organe mâle ou femelle. Le SVG est fourni dans le JSON ; il est refusé à l'import s'il contient du script, des attributs `on…`, des liens ou `url()`, et il est reconstruit à l'affichage avec une liste blanche de balises et d'attributs de dessin (jamais inséré tel quel).
- **`experience`** : témoin et expérience côte à côte, trois conclusions possibles (une juste, deux fausses), indices pas à pas : comparer au témoin, trouver la seule différence, conclure.
- **`ordre`** (enrichi) : plusieurs séquences tirées au hasard (`sequences`, ex. plusieurs contes pour le schéma narratif), un nom et une aide propres à chaque étape (`noms_etapes`, `aides`). Sert aussi au cycle de vie de la plante.
- **`qcm`** (options) : choix gardés dans l'ordre (`melanger: false`, pour Oui / Non), libellés de retour et de numérotation (`retours`, `nom_question`).

## Architecture et hébergement

Aucun serveur à maintenir : GitHub Pages sert la page, Supabase gère comptes, données, photos et fonctions serveur.

```
Élève / Parent / Pierre (admin)  --HTTPS-->  GitHub Pages : hop.rubs.ovh (HTML + JS)
Fonctions serveur  <-->  API Claude (photos de cours -> contenu JSON, relecture)

GitHub Pages  --supabase-js + clé publishable-->  Supabase (région Paris)
    - Authentification : comptes et sessions, rôle dans app_metadata
    - Base Postgres : tables + règles RLS (contenus, progression, envois)
    - Stockage privé : photos des cours, liens signés
    - Fonctions serveur (Edge Functions) : création comptes élèves, invitation parents, e-mail à l'admin
```

- **GitHub Pages** : gratuit pour un dépôt public. Le code peut être public, il ne contient aucun secret.
- **Supabase** : plan gratuit au départ (projet mis en pause après environ une semaine sans activité, relance en un clic). Passer au plan payant si l'appli est utilisée par plusieurs familles.
- **Mobile** : page installable sur l'écran d'accueil de l'iPhone (manifeste web + icône), fonctionnement hors connexion pour réviser sans réseau.
- **Bibliothèque** : supabase-js chargée depuis un CDN avec une version fixée.

**Adresse : hop.rubs.ovh**

- Chez OVH, zone DNS de rubs.ovh : un enregistrement CNAME `hop` vers `ton-pseudo.github.io`.
- Dans GitHub, Settings > Pages : domaine personnalisé `hop.rubs.ovh`, puis « Enforce HTTPS ».
- Dans Supabase, Authentication > URL Configuration : `https://hop.rubs.ovh` comme Site URL (liens d'invitation et de réinitialisation).

## Plan de réalisation

Six étapes, chacune utilisable avant de passer à la suivante : l'appli est utilisable pour réviser dès l'étape 3.

1. **Socle** : projet Supabase (région Paris), dépôt GitHub, page publiée sur GitHub Pages à l'adresse hop.rubs.ovh, tables et règles RLS.
2. **Moteur de contenu** : affichage des types de couloirs à partir d'un JSON, avec le style « vitesse ». Conversion de la page modèle au format JSON.
3. **Comptes et progression** : connexion, profil élève créé à la main par l'admin, progression synchronisée, hors connexion.
4. **Espace parent** : invitation et création de compte parent, ajout de l'enfant, bilan de l'enfant, suppression de compte, page de confidentialité.
5. **Envoi de cours** : formulaire élève, stockage privé, notification e-mail, écran « Mes envois ».
6. **Espace admin** : invitation des parents, liste des envois, import et aperçu des JSON, publication, nettoyage des photos.

**Décisions**

- Nom : Hop (Révizo est déjà une marque déposée à l'INPI).
- Adresse : hop.rubs.ovh, sous-domaine du domaine rubs.ovh déjà détenu chez OVH.
- Inscription : seulement les parents invités par Pierre.
- Un seul compte parent par enfant.

**Question ouverte**

- [ ] Vérifier le nom Hop sur data.inpi.fr (classe 41, éducation), si l'appli devait sortir du cercle des invités.
