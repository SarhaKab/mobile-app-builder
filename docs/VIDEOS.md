# KFIT HOME — vidéos des coachs partenaires (décembre 2026)

Décision : les vidéos ne sont plus générées par IA (ancien circuit Emergent / Fal.ai abandonné).
Elles sont filmées et proposées par les coachs partenaires, puis validées par l'équipe KFIT.

## Parcours coach (`frontend/app/pro/videos.tsx`)
Espace coach → « Mes vidéos » (coachs validés uniquement) :
1. Titre, description, objectif, niveau, langue parlée.
2. Choix de la vidéo dans la galerie du téléphone (MP4 ou MOV, 20 min et 300 Mo maximum).
3. Certification des droits (auteur, accord des personnes filmées, musique libre, autorisation de diffusion par FlexBridge).
4. Envoi → « En attente de validation ». Le coach peut regarder, corriger ou supprimer tant que la vidéo n'est pas publiée.

## Parcours équipe KFIT (`frontend/app/admin/videos.tsx`)
Profil → « Vidéos des coachs » : regarder chaque vidéo, puis publier ou refuser avec une note. Une vidéo publiée peut être retirée.
Une vidéo publiée apparaît dans KFIT HOME avec le nom du coach ; l'administration peut ensuite la rattacher à un programme.

## Règles garanties par la base (migration `0008_coach_videos.sql`)
- Seul un coach validé peut envoyer une vidéo, uniquement dans son propre dossier `videos/coach-submissions/<coach>/`.
- Le fichier est illisible par les clients tant que la vidéo n'est pas publiée.
- Un coach ne peut ni publier lui-même, ni passer en premium, ni rattacher sa vidéo à un programme.
- Refus sans note impossible ; chaque décision est notifiée au coach et journalisée.

## À faire hors de l'application
- **Supabase → Storage → Settings** : régler la limite globale de taille de fichier à au moins 300 Mo (sinon la limite du forfait s'applique).
- **Avocat** : rédiger les conditions du partenariat coach (licence de diffusion, durée, retrait, rémunération éventuelle des vidéos) ; le texte de certification de l'app y renvoie.

## Limites connues
- Envoi en une seule fois, sans barre de progression ni reprise en cas de coupure : à remplacer par un envoi « reprenable » (protocole TUS) si les coachs envoient de longues vidéos.
- Pas de compression ni de conversion côté serveur : la vidéo est diffusée telle qu'envoyée. Pour un rendu adapté au débit de chaque utilisateur, prévoir plus tard un service vidéo dédié (Mux, Cloudflare Stream).

## État
- Migration 0008 : appliquée le 06/12/2026 avec l'accord de la propriétaire. Scénarios testés sur Supabase : coach non validé refusé, dossier d'un autre coach refusé, certification obligatoire, le coach ne peut ni publier ni se valider, vidéo invisible des clients avant validation, refus sans note impossible, correction → retour en validation, visible après validation, notifications et journal d'audit.
- Application : code vérifié syntaxiquement, pas encore exécuté sur un téléphone. Nouvelle dépendance : `expo-image-picker`.

## Catalogue KFIT (décembre 2026)

Un coach ne choisit plus librement le titre de sa vidéo : il choisit une **fiche du catalogue** (table `video_templates`, 18 fiches, 3 par rubrique KFIT HOME).
Chaque fiche impose le titre (FR/EN/ES), la rubrique et le niveau, décrit le **contenu attendu**, fixe une **durée** (20 minutes maximum)
et une **règle de matériel** : sans matériel, facultatif ou obligatoire. La base refuse une vidéo sans fiche ou dont le matériel
ne respecte pas la règle (déclencheur `guard_video`). L'équipe KFIT voit la liste de contrôle de la fiche au moment de valider.
Les fiches se modifient dans la table `video_templates` (rôle admin) : ajouter une ligne suffit pour proposer une nouvelle vidéo.
