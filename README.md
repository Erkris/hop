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

# Appliquer les migrations sur le projet
npx supabase db push --remote
```

Régénérer les icônes : `node outils/generer-icones.mjs`.

À chaque déploiement qui modifie des fichiers du site, augmenter `VERSION` dans `sw.js`.

## Outil d'administration (en attendant l'espace admin)

```sh
# --local : pile locale ; sans --local : projet en ligne (SUPABASE_ACCESS_TOKEN requis)
node outils/admin.mjs --local contenu contenus/6e/physique-chimie/vitesse.json --publier
node outils/admin.mjs --local parent parent@exemple.fr
node outils/admin.mjs --local eleve lea-test "6e B" parent@exemple.fr
```

Servi depuis `localhost`, le site utilise automatiquement la pile Supabase locale.
