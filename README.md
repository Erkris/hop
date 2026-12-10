# Hop

Application web de révision pour les élèves de 6ème : https://hop.rubs.ovh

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

# Tests des fonctions serveur (pile locale démarrée)
node --test supabase/tests/fonctions/

# Appliquer les migrations sur le projet
npx supabase db push --remote

# Déployer les fonctions serveur
npx supabase functions deploy --remote --use-api
```

En local, les fonctions lisent `supabase/functions/.env` (non versionné) :
`ORIGINE_AUTORISEE=http://localhost:8080`. En production, l'origine autorisée est
`https://hop.rubs.ovh` par défaut. Les e-mails locaux arrivent dans Mailpit (http://127.0.0.1:54324).

## Fonctions serveur

| Fonction | Appelée par | Rôle |
| --- | --- | --- |
| `inviter-parent` | admin | invitation par e-mail, rôle parent |
| `creer-eleve` | parent | compte de l'enfant (pseudo, classe, code), rattaché à l'appelant |
| `gerer-eleve` | parent | changer le code ou la classe, supprimer le compte d'un de ses enfants |
| `supprimer-compte` | parent, admin | suppression d'un compte, de ses enfants, progression, envois et photos |
| `notifier-envoi` | la base (déclencheur) | e-mail à l'admin via Resend à chaque nouvel envoi de cours |

`notifier-envoi` n'a pas de jeton utilisateur : la base l'appelle avec un secret partagé,
rangé dans le coffre (Vault : `hop_url_fonctions`, `hop_secret_notification`) et dans le
secret `NOTIFICATION_SECRET` de la fonction. Secrets à définir en production :
`RESEND_API_KEY` et `ADMIN_EMAIL` (`npx supabase secrets set --env-file <fichier>`).
En local, voir `supabase/tests/fonctions/envois.test.mjs` (faux serveur Resend).

Modèles d'e-mails en français : `supabase/templates` (installés en production par l'API de gestion).

Régénérer les icônes : `node outils/generer-icones.mjs`.

À chaque déploiement qui modifie des fichiers du site, augmenter `VERSION` dans `sw.js`.

## Outil d'administration (en attendant l'espace admin)

```sh
# --local : pile locale ; sans --local : projet en ligne (SUPABASE_ACCESS_TOKEN requis)
node outils/admin.mjs --local contenu contenus/6e/physique-chimie/vitesse.json --publier
node outils/admin.mjs inviter maman@exemple.fr        # vrai parent : e-mail d'invitation
node outils/admin.mjs --local parent parent@exemple.fr   # compte de test, sans e-mail
node outils/admin.mjs --local eleve lea-test "6e B" parent@exemple.fr
```

Servi depuis `localhost`, le site utilise automatiquement la pile Supabase locale.
