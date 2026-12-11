# KFIT — TRAIN SMARTER. LIVE STRONGER.

Application mobile KFIT, propriété exclusive de **FlexBridge**. Marché prioritaire : France (puis Tulum, Mexique).

Depuis décembre 2026, le projet n'utilise plus Emergent : l'application est une app **Expo / React Native**
(`frontend/`) branchée directement sur **Supabase** (`supabase/`), sans autre serveur.

## Structure

| Dossier | Contenu |
| --- | --- |
| `frontend/` | Application Expo (iOS, Android, web). Écrans dans `app/`, logique dans `src/`. |
| `supabase/migrations/` | Base de données : tables, règles de sécurité (RLS), fonctions. Déjà appliquées sur le projet Supabase « KFIT Europe » (`kdzwlzdnxngnnracwphz`, Paris). L'ancien projet « KFIT » (États-Unis) ne sert plus. |
| `supabase/functions/` | Fonctions serveur : `ai-coach` (assistant IA) et `ai-nutrition` (suggestions de repas). |
| `docs/` | Documentation par module : `AUTH.md`, `KFIT_HOME.md`, `ON_DEMAND.md`, `AI.md`, `VIDEOS.md`. |

## Lancer l'application

```bash
cd frontend
yarn install
yarn start          # Expo : QR code pour Expo Go, ou touche « w » pour le web
yarn build:web      # version web statique dans frontend/dist
```

L'adresse Supabase et la clé « publishable » sont publiques par conception (la sécurité repose sur les règles RLS).
Elles peuvent être remplacées par `EXPO_PUBLIC_SUPABASE_URL` et `EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY`.
**Aucune clé secrète ne doit jamais se trouver dans `frontend/`.**

## Tester sans Emergent

- **Site de test (web)** : relier le dépôt à Vercel avec `frontend` comme dossier racine. `frontend/vercel.json`
  contient déjà la configuration. Chaque enregistrement sur GitHub produit un lien de test.
- **Téléphone** : Expo Go (développement) puis builds Expo EAS (Android / iOS) avant la publication sur les stores.

## Secrets (à saisir uniquement dans Supabase → Edge Functions → Secrets)

| Nom | Rôle |
| --- | --- |
| `ANTHROPIC_API_KEY` | Clé Anthropic (Claude) : active l'assistant IA et la nutrition. Sans elle, l'app affiche « assistant pas encore activé ». |
| `ANTHROPIC_MODEL` | Facultatif : modèle utilisé (par défaut `claude-haiku-5-5`, le plus rapide et le moins cher ; `claude-sonnet-5-5` pour des réponses plus poussées). |
