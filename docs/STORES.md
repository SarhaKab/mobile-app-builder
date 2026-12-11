# Publication de KFIT sur l'App Store et Google Play

Éditeur : FlexBridge. Identifiant d'application : `com.flexbridge.kfit` (iOS et Android). Compte Expo : `sk.t7` (comme Relève).

## Ce que l'application contient déjà (exigences des stores)

| Exigence | Où dans KFIT |
| --- | --- |
| Politique de confidentialité accessible sans compte | Page publique `/confidentialite` (FR, EN, ES) |
| Conditions d'utilisation et mentions légales | Page publique `/legal` (onglets CGU, confidentialité, mentions) |
| URL d'assistance | Page publique `/assistance` (e-mail supportkfit@gmail.com) |
| Acceptation des CGU à l'inscription, 18 ans et plus | Case obligatoire ; version enregistrée (`users.terms_version`) |
| Mot de passe oublié | Connexion › « Mot de passe oublié ? » puis page `/reset-password` |
| Suppression du compte dans l'application (Apple 5.1.1(v), Google Play) | Profil › « Supprimer mon compte » ; fonction serveur `delete-account` |
| Signaler un contenu publié par des tiers (Apple 1.2) | Drapeau sur la fiche d'un coach et sur chaque vidéo ; écran équipe « Signalements » |
| Bloquer un utilisateur (Apple 1.2) | Option « Bloquer ce coach » ; Profil › « Coachs bloqués » |
| Modération avant publication | Vidéos des coachs validées par l'équipe (catalogue KFIT) |
| Avertissement santé, IA non médicale | CGU § 6 et règles de l'assistant KFIT IA |
| Permissions justifiées, rien d'inutile | Position (à la demande), photothèque (envoi par le coach) ; caméra, micro et position en arrière-plan bloqués |
| Textes de permission en 3 langues | `frontend/locales/*.json` |
| Manifeste de confidentialité iOS | `app.json` › `ios.privacyManifests` (aucun suivi) |
| Pas de « Sign in with Apple » obligatoire | Connexion par e-mail uniquement (aucune connexion Google, Facebook…) |
| Paiement de services réels hors achats intégrés | Séances de coaching en personne : Stripe autorisé (Apple 3.1.3(e)) |

## Adresses à donner aux stores

- Politique de confidentialité : `https://mobile-app-builder-zeta.vercel.app/confidentialite`
- Assistance : `https://mobile-app-builder-zeta.vercel.app/assistance`
- Suppression du compte (Google Play, « lien web ») : `https://mobile-app-builder-zeta.vercel.app/assistance`
  (la page explique la suppression dans l'application et par e-mail)

À remplacer par le nom de domaine définitif de KFIT quand il existera.

## Réglage Supabase à faire (mot de passe oublié)

Supabase › Authentication › URL Configuration › Redirect URLs : ajouter
`https://mobile-app-builder-zeta.vercel.app/reset-password` (ou `https://mobile-app-builder-zeta.vercel.app/**`).

## Fiche « Sécurité des données » (Google Play) et « Confidentialité de l'app » (Apple)

Aucune donnée n'est vendue, partagée à des fins publicitaires ni utilisée pour du suivi. Données chiffrées en transit. L'utilisateur peut demander leur suppression.

| Donnée | Collectée | Usage | Liée à l'identité |
| --- | --- | --- | --- |
| Nom, e-mail | Oui | Compte, assistance | Oui |
| Position approximative / précise | Oui, à la demande, non conservée en continu | Trouver un coach, zone du coach | Oui |
| Santé et forme (objectifs, progression, allergies avec accord) | Oui | Fonctionnalités de l'app | Oui |
| Photos et vidéos (coachs) | Oui | Justificatifs, vidéos KFIT HOME | Oui |
| Informations financières | Traitées par Stripe, non stockées par KFIT | Paiement des séances | Oui |
| Messages (assistant IA, support) | Oui, avec accord pour l'IA | Fonctionnalités de l'app, assistance | Oui |
| Identifiants de l'appareil, publicité | Non | — | — |

## Classification

- Catégorie : Santé et forme (Health & Fitness).
- Âge : réservé aux 18 ans et plus (CGU) ; questionnaire de classification : aucun contenu violent ou sexuel, contenus publiés par des tiers modérés, achats de services réels.

## Compte de démonstration pour la revue Apple / Google

Apple et Google demandent un compte qui fonctionne pour tester l'application. Créer, sans données réelles :
1. un compte client de test ;
2. un compte coach de test déjà validé (avec une zone et des disponibilités), pour montrer la réservation.
Indiquer leurs identifiants uniquement dans le champ prévu d'App Store Connect / Play Console (jamais dans le code).

## Construire les versions

Depuis `frontend/` : `eas init` (une fois, crée le projet Expo KFIT), puis
`eas build -p android --profile production` et `eas build -p ios --profile production`, puis `eas submit`.

## À faire valider avant la publication

- Relecture des CGU et de la politique de confidentialité par un avocat (`frontend/src/legal.ts`).
- Désignation d'un médiateur de la consommation (obligatoire pour la vente aux particuliers en France).
- Données hébergées aux États-Unis (Supabase us-east-1) : acceptable avec les clauses contractuelles types,
  mais un hébergement dans l'Union européenne est préférable pour des données de santé d'utilisateurs français.
- Mise à jour de l'éditeur (raison sociale, SIRET, adresse) quand la société FlexBridge sera immatriculée.
