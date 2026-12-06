# KFIT AI — assistant et nutrition (décembre 2026)

Remplace l'ancien serveur hébergé par Emergent (et sa clé « Emergent LLM »).

## Fonctionnement
- `supabase/functions/ai-coach` : assistant de coaching, réponse en continu. Historique dans `ai_messages`.
- `supabase/functions/ai-nutrition` : une journée de repas, enregistrée dans `nutrition_plans` avec la version de l'avertissement affiché.
- Prestataire : Anthropic (Claude), choisi par la propriétaire en décembre 2026 à la place d'OpenAI prévu au cahier des charges. Clé dans le secret Supabase `ANTHROPIC_API_KEY`, jamais dans l'application. Modèle : `ANTHROPIC_MODEL` (par défaut `claude-haiku-5-5`).
- Plafonds par utilisateur (`consume_ai_quota`) : assistant 5/minute et 50/jour ; nutrition 2/minute et 5/jour.

## Conformité (cahier des charges, sections 3.C et 7)
- L'IA ne se présente jamais comme médecin, diététicien ou professionnel de santé, ne pose aucun diagnostic et oriente vers un professionnel dès qu'un sujet médical apparaît (règles communes `SAFETY_RULES`).
- Consentement explicite et versionné avant usage : `ai_assistant` pour l'assistant, `health_data` pour le suivi du poids et la nutrition. Retrait possible à tout moment (Profil › Confidentialité).
- Allergies et préférences alimentaires transmises à l'IA seulement avec le consentement `health_data`, et strictement exclues des suggestions.
- Nutrition réservée aux adultes déclarés (18 ans et plus), avec plancher calorique et avertissement affiché sur chaque plan.

## À valider
- Avocat / DPO : mention du transfert de données vers Anthropic (États-Unis) dans la politique de confidentialité, et base légale au Mexique (LFPDPPP) et en France (RGPD, données de santé).
- Données de l'ancien serveur Emergent (comptes de test : poids, messages, plans) : non reprises.

## État des tests
- Base : plafonds appliqués par la base.
- Fonctions déployées sur Supabase ; réponses de l'IA à tester dès que la clé `ANTHROPIC_API_KEY` est enregistrée.
- Application : code vérifié syntaxiquement, **pas encore exécuté sur un téléphone**.
