# Hop

Application web de révision pour les élèves : https://hop.rubs.ovh

- Cahier des charges : [docs/cahier-des-charges.md](docs/cahier-des-charges.md)
- Page modèle (style et couloirs) : [docs/modele-vitesse.html](docs/modele-vitesse.html)
- Format JSON des contenus : [docs/format-contenu.md](docs/format-contenu.md)
- Démo sans compte : https://hop.rubs.ovh/#/demo/vitesse

## Architecture

- **Front** : site statique servi par GitHub Pages (HTML, CSS, modules ES, sans build).
  `config.js` contient l'URL du projet et la clé *publishable*, publiques par conception.
- **Backend** : Supabase (projet `qlcywvbxzlgtskvcfuyi`, région eu-central-1).
  Schéma dans `supabase/migrations`, tests RLS dans `supabase/tests`, fonctions serveur dans `supabase/functions`.

Aucun secret dans ce dépôt : clé *secret*, mot de passe de la base, clé Resend et jeton Supabase
sont uniquement dans les secrets des Edge Functions.

## Développer en local

```sh
# Site (http://localhost:8080)
npx http-server -p 8080 -c-1 .

# Base locale (Docker Desktop en mode conteneurs Linux)
npx supabase start -x studio,logflare,vector
npx supabase db reset      # rejoue toutes les migrations
npx supabase test db       # tests pgTAP des règles RLS
npx supabase db advisors   # contrôles sécurité et performance

# Tests des modules JavaScript (formules, gabarits, Leitner, validation)
node --test tests/

# Tests des fonctions serveur (pile locale démarrée, fichiers un par un)
node --test --test-concurrency=1 supabase/tests/fonctions/

# Appliquer les migrations sur le projet
npx supabase db push --remote

# Déployer les fonctions serveur à la main (sinon automatique, voir ci-dessous)
npx supabase functions deploy --remote --use-api
```

À chaque fusion dans `main` qui modifie `supabase/functions/`, GitHub lance les tests puis met les
fonctions en ligne (`.github/workflows/fonctions-serveur.yml`, secret `SUPABASE_ACCESS_TOKEN`).
Les migrations restent à appliquer à la main, **avant** de fusionner.

En local, les fonctions lisent `supabase/functions/.env` (non versionné) :
`ORIGINE_AUTORISEE=http://localhost:8080`. En production, l'origine autorisée est
`https://hop.rubs.ovh` par défaut. Les e-mails locaux arrivent dans Mailpit (http://127.0.0.1:54324).

## Fonctions serveur

| Fonction | Appelée par | Rôle |
| --- | --- | --- |
| `inviter-parent` | admin | invitation par e-mail, rôle parent, classe d'arrivée facultative |
| `classe-publique` | visiteur (sans compte) | nom, niveau et année d'une classe trouvée par son lien ou son code |
| `inscrire-parent` | visiteur (sans compte) | rejoindre une classe ouverte : invitation par e-mail, classe d'arrivée |
| `creer-eleve` | parent | compte de l'enfant (pseudo, code), dans la classe du lien ou du code, sinon la classe d'arrivée |
| `gerer-eleve` | parent | changer le code, changer de classe (avec le code de la nouvelle), supprimer le compte d'un de ses enfants |
| `gerer-classe` | admin | lister, créer, modifier, ouvrir ou fermer une classe ; code et lien (lisibles par le serveur seulement), renouvellement ; changer un élève de classe |
| `gerer-professeur` | admin | inviter un professeur (e-mail Resend), le rattacher à une classe ou l'en retirer, le prévenir qu'un cours est prêt à relire |
| `supprimer-compte` | parent, professeur, admin | suppression d'un compte, de ses enfants, progression, envois et photos |
| `notifier-envoi` | la base (déclencheur) | e-mail à l'admin via Resend à chaque nouvel envoi de cours |
| `lister-utilisateurs` | admin | parents (e-mail, invitation en attente, dernière connexion), enfants, activité, totaux |
| `nettoyer-photos` | la base (pg_cron, chaque nuit à 3 h 17 UTC) | supprime les photos des envois publiés depuis plus de 30 jours |
| `modeles-ia` | admin | modèles Claude disponibles, avec leurs prix (table `prix_modeles`) |
| `generer-contenu` | admin | créer un chapitre avec l'IA à partir de photos : plan, puis un couloir par appel ; retouches, régénération |
| `verifier-contenu` | admin | « Vérifier les fautes » : relecture d'un couloir par le modèle de vérification |
| `completer-contenu` | admin | « Ajouter un morceau de cours » : ajouts seulement, fusionnés par le code |

`classe-publique` et `inscrire-parent` sont publiques (`verify_jwt = false` dans `supabase/config.jsonc`) :
10 tentatives par adresse IP et par minute, 300 toutes adresses confondues (fonction SQL `trouver_classe`).
L'adresse vient de `cf-connecting-ip` (Cloudflare) ou `x-real-ip`, jamais du premier élément de
`X-Forwarded-For`, que le client peut écrire lui-même.

`notifier-envoi` et `nettoyer-photos` n'ont pas de jeton utilisateur : la base l'appelle avec un secret partagé,
rangé dans le coffre (Vault : `hop_url_fonctions`, `hop_secret_notification`) et dans le
secret `NOTIFICATION_SECRET` de la fonction. Secrets à définir en production :
`RESEND_API_KEY` et `ADMIN_EMAIL` (`npx supabase secrets set --env-file <fichier>`).
En local, voir `supabase/tests/fonctions/envois.test.mjs` (faux serveur Resend).

### Création par IA

La clé Anthropic est **uniquement** dans le secret `ANTHROPIC_API_KEY` des fonctions serveur
(`npx supabase secrets set ANTHROPIC_API_KEY=…`) : jamais dans le dépôt, la page, les journaux ni
les réponses. Seul un admin connecté peut appeler ces fonctions. Aucune donnée d'élève n'est envoyée :
seulement les photos du cours, la matière, le titre du chapitre et les consignes.

- **Réglages IA** (`#/admin/ia`) : modèle de création et de vérification, effort, prix des modèles
  (en $ par million de jetons), taux $ → €, budget mensuel en euros. Chaque appel compte ses jetons,
  réserve le pire coût (`reserver_appel_ia`) et est refusé au-delà du budget ; le journal garde
  jetons, modèle utilisé et coût estimé. Repli automatique sur un autre modèle en cas de refus.
- **Une étape par appel** : le plan gratuit de Supabase limite la durée d'une fonction. Le travail
  avance en arrière-plan (table `generations`), l'écran suit et relance l'étape suivante.
- **Validation** : le validateur de l'appli est copié pour les fonctions par
  `node scripts/copier-commun.mjs` (à relancer après toute modification de `js/contenu/`,
  `js/gabarits.js`, `js/formule.js`, `js/conjugaison.js` ou `docs/format-contenu.md` ;
  `tests/commun-fonctions.test.mjs` vérifie que les copies sont à jour). Un couloir invalide est
  renvoyé au modèle avec ses erreurs, 2 fois au plus.
- **Tests** : `supabase/tests/fonctions/ia.test.mjs` avec un faux serveur Anthropic
  (`ANTHROPIC_BASE_URL` dans `supabase/functions/.env`), jamais avec la vraie clé.

Modèles d'e-mails en français : `supabase/templates` (installés en production par l'API de gestion).

Régénérer les icônes : `npm install --no-save --no-package-lock @resvg/resvg-js` puis `node outils/generer-icones.mjs`.

À chaque déploiement qui modifie des fichiers du site, augmenter `VERSION` dans `sw.js`.

## Classement de la classe

Écran `#/classe` (élève) : podium et classement, cette semaine (étoiles gagnées depuis lundi) ou au total.

- **Fermé par défaut** : l'admin l'ouvre dans la page d'une classe, après avoir prévenu les familles (message à copier).
- **Refus** : le parent décoche « Montrer dans le classement de la classe » (table `refus_classement`). L'enfant n'apparaît plus et ne voit plus les autres.
- Tout est calculé par la base (`classement_classe()`), qui ne donne que pseudo, grenouille, étoiles et trophées. Les étoiles sont datées par un déclencheur (`etoiles_gagnees`) ; la règle est la même que `js/progression/etoiles.js`, les trophées que `js/progression/trophees.js` : modifier les deux ensemble.

## Accès professeur

- **Rattachement** : l'admin invite chaque professeur depuis la page d'une classe. Plusieurs professeurs par classe, plusieurs classes par professeur (`professeurs_classes`, écrite par `gerer-professeur` seulement). Prévenir les familles avant (message à copier).
- **Cours** : le professeur envoie photos ou texte (`#/envoyer`, 10 par semaine) ; l'admin prépare le chapitre et le lui envoie ; lui seul le relit, le modifie et le publie (`contenus.auteur_id`). Il lit les cours publiés de ses collègues, sans pouvoir les changer.
- **Élèves** : aucune règle RLS ne lui ouvre les tables des élèves. Seule `progression_classe(classe)` donne pseudo, résultats sur les cours publiés de la classe et jour de la dernière révision. Toute nouvelle information doit passer par cette fonction.
- **Clé primaire de `professeurs_classes`** : volontairement une colonne `id`. Une clé (classe, professeur) rendrait ambigu `profils(classes(nom))` pour l'API.

## Espace admin

Connecté avec un compte admin, l'application ouvre quatre onglets :

- **Envois** (`#/admin`) : liste filtrable par statut et matière ; sur chaque envoi, photos
  par liens signés de 60 s, téléchargement, prise en charge, refus avec un message pour
  l'élève, lien vers un contenu publié (l'envoi passe alors à « Publié »), suppression.
  Les photos sont supprimées automatiquement 30 jours après la publication (la ligne de
  l'envoi reste, avec la date de suppression).
- **Contenus** (`#/admin/contenus`) : import d'un JSON (fichier ou collé), vérification par
  le même validateur que l'application, puis contrôle des exercices (300 tirages par gabarit :
  valeur affichée égale à la valeur utilisée, choix distincts, aucun trou {…}, réponse saisissable ;
  import refusé sinon, aussi dans `outils/admin.mjs`), aperçu comme un élève, enregistrement (nouvelle
  version si le chapitre existe), publier ou dépublier, téléchargement du JSON. À l'import,
  « Pour qui ? » : une classe (sa version du chapitre, ajoutée à ses cours), commun (toutes
  les classes) ou sans classe. La liste montre les classes de chaque contenu.
- **Créer avec l'IA** (dans Contenus, `#/admin/creer`, ou « Créer le chapitre avec l'IA » sur un
  envoi) : photos de la fiche → chapitre complet, montré sans JSON (cartes, questions et bonne
  réponse, exemples calculés des exercices, conseils). Modifier un texte, supprimer un élément,
  demander à l'IA de retoucher un couloir, essayer comme un élève, « Vérifier les fautes », publier
  dans une classe, régénérer ou abandonner.
- **Relire** (`#/admin/relire/<id>`, sur chaque contenu) : « Vérifier les fautes » d'un chapitre
  publié (les corrections choisies sont publiées en version suivante) et « Ajouter un morceau de
  cours » (l'IA propose seulement des ajouts ; id existants intacts, progression des élèves conservée).
- **Classes** (`#/admin/classes`) : classes de l'année, années passées repliées, création. Une
  classe a quatre onglets : *Élèves* (code et lien d'invitation, familles, changement de classe),
  *Cours* (à cocher, filtrés par niveau et matière), *Profs*, *Réglages* (inscriptions, classement).
- **Comptes** (`#/admin/utilisateurs`) : chiffres clés, puis *Familles* (inviter un parent,
  recherche, filtres par classe et par situation, activité, suppression) et *Professeurs*.

Les écrans parent, professeur et admin partagent `js/vues/gestion.js` (onglets internes, blocs
repliés, listes filtrables) et `css/gestion.css`. L'API renvoie au plus 1 000 lignes par réponse :
pour lire une table entière, passer par `toutLire` (`js/util/pages.js`, `_shared/hop.ts`).

L'outil en ligne de commande reste disponible, notamment pour la pile locale :

```sh
# --local : pile locale ; sans --local : projet en ligne (SUPABASE_ACCESS_TOKEN requis)
node outils/admin.mjs --local classe "6e B" 2026-2027       # affiche le code et le lien
node outils/admin.mjs --local contenu contenus/6e/physique-chimie/vitesse.json --publier --commun
node outils/admin.mjs --local contenu contenus/6e/francais/conte.json --publier --classe K7M2QX
node outils/admin.mjs inviter maman@exemple.fr K7M2QX   # vrai parent : e-mail d'invitation, classe d'arrivée
node outils/admin.mjs --local parent parent@exemple.fr   # compte de test, sans e-mail
node outils/admin.mjs --local eleve lea-test K7M2QX parent@exemple.fr
```

Servi depuis `localhost`, le site utilise automatiquement la pile Supabase locale.

## Classes

Chaque élève appartient à une classe ; il ne voit que les cours publiés de sa classe et les
cours communs (RLS). Une famille rejoint une classe :

- par le **lien d'invitation** `https://hop.rubs.ovh/#/rejoindre/<jeton>` (64 caractères) ;
- ou par le **code** de 6 caractères (sans 0, O, 1, I ni L), sur `#/rejoindre`.

Sans compte, le parent donne son e-mail et reçoit l'invitation habituelle ; après avoir
choisi son mot de passe, il crée le compte de son enfant, déjà rattaché à la classe. Un
parent connecté peut ajouter un enfant dans une autre classe avec un autre lien ou code.
L'élève se connecte toujours avec son pseudo et son mot de passe. Un cours envoyé par un
élève, une fois publié, s'ajoute à sa classe. Le code et le jeton ne sont lisibles que par
le serveur (droits colonne par colonne) : l'admin les voit par la fonction `gerer-classe`.
