# Consignes pour Claude Code

## Migrations Supabase

Quand une pull request contient une migration dans `supabase/migrations`, rappelle-moi de lancer
`npx supabase db push --remote` **avant** de fusionner : sinon le site en ligne appelle une base
qui n'est pas à jour.
