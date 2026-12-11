# Paiement des séances — Stripe Connect (compte FlexBridge)

## Principe
- **Plateforme :** le compte Stripe de **FlexBridge** encaisse pour le compte des coachs (« destination charges » avec `on_behalf_of`).
- **Coachs :** chaque coach indépendant ouvre son propre compte Stripe Express depuis l'appli (Espace coach › Paiements).
  Stripe vérifie son identité et son IBAN ; KFIT ne voit jamais ces données.
- **Client :** il paie une séance confirmée sur la page sécurisée Stripe Checkout. L'argent va au coach.
- **Commission KFIT :** 0 tant que le drapeau `booking_commission` est coupé **et** qu'aucune référence de validation juridique
  n'est saisie dans `platform_fees.legal_validation_ref`.
- **Frais Stripe :** payés par FlexBridge (comptes « controller » : `fees.payer = application`), ainsi que le risque des litiges.
- **Séance payée :** seul le webhook signé de Stripe la marque « payée ». Une fois payée, elle ne s'annule plus
  depuis l'appli : l'équipe l'annule et rembourse depuis le tableau de bord Stripe.

## Mode test (actuel)
Les fonctions refusent toute clé réelle (`sk_live_` / `rk_live_`) tant que le secret `STRIPE_ALLOW_LIVE` n'est pas `true`.

## Mise en route (à faire par l'équipe, jamais de clé dans le code ni dans une discussion)
1. Stripe (compte FlexBridge) → passer en **mode test** → Connect → compléter le profil de plateforme
   (place de marché, services) et accepter les responsabilités sur les soldes négatifs.
2. Développeurs → Clés API → copier la **clé secrète de test** (`sk_test_…`).
3. Supabase → Edge Functions → Secrets → ajouter `STRIPE_SECRET_KEY` = la clé de test.
4. Stripe → Développeurs → Webhooks → ajouter une destination :
   URL `https://kdzwlzdnxngnnracwphz.supabase.co/functions/v1/stripe-webhook`,
   événements de **votre compte** : `checkout.session.completed`, `checkout.session.async_payment_succeeded`,
   `checkout.session.async_payment_failed`, `checkout.session.expired`, `charge.refunded`.
   Copier son secret de signature (`whsec_…`) dans le secret Supabase `STRIPE_WEBHOOK_SECRET`.
5. Facultatif : une seconde destination pour les **comptes connectés** (événement `account.updated`),
   secret dans `STRIPE_CONNECT_WEBHOOK_SECRET`. Sans elle, l'état du compte du coach est actualisé à l'ouverture de l'écran Paiements.

Cartes de test : `4242 4242 4242 4242`, date future, n'importe quel code.

## Passage au réel (plus tard, après validation juridique et CGV)
Clé `sk_live_…` dans `STRIPE_SECRET_KEY`, nouveaux webhooks en mode réel, puis `STRIPE_ALLOW_LIVE = true`.
Les comptes coachs créés en test ne servent pas en réel : chaque coach refait sa configuration.

## Vérification d'identité et photo de profil (Stripe Identity)

- Obligatoire pour les coachs (exigence `identity` du dossier) et pour les clients avant leur première demande de séance
  (la base refuse la demande : `identity_verification_required`).
- Fonction `identity` (`start`, `status`) : ouvre une session Stripe Identity « document + selfie en direct comparé au visage ».
- Webhook `identity.verification_session.*` : seul `verified` marque l'identité comme vérifiée ; le selfie vérifié est copié
  dans le stockage privé `profile-photos/<user>/` et devient la photo de profil (non modifiable depuis l'application).
- Secret à ajouter : `STRIPE_IDENTITY_KEY`, clé restreinte Stripe avec les permissions **Files : lecture** et
  **Recent Detailed Verification Results : lecture** (seule clé autorisée à lire le selfie).
- Événements à ajouter à la destination webhook « KFIT paiements » : `identity.verification_session.verified`,
  `identity.verification_session.requires_input`, `identity.verification_session.processing`,
  `identity.verification_session.canceled`.
- Stripe Identity doit être activé dans le tableau de bord Stripe (Identity → activer).
