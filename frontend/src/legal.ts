// Conditions générales d'utilisation, politique de confidentialité et mentions légales de KFIT (FR, EN, ES).
// Pages publiques : leurs adresses web (/legal, /confidentialite) servent de liens pour l'App Store et Google Play.
// VERSION À FAIRE VALIDER PAR UN AVOCAT AVANT LA DIFFUSION OFFICIELLE. La version française fait foi.
import type { Lang } from "@/src/i18n";

/** Version acceptée à l'inscription (enregistrée dans users.terms_version). À changer à chaque modification des CGU. */
export const TERMS_VERSION = "v1-2026-12-11";
export const LEGAL_DATE: Record<Lang, string> = { fr: "11 décembre 2026", en: "11 December 2026", es: "11 de diciembre de 2026" };
export const SUPPORT_EMAIL = "supportkfit@gmail.com";
const EDITOR = "FlexBridge (association Mvtrix Records, SIRET 882 194 418 00019)";

export type Section = { title: string; paragraphs: string[] };
export type LegalDoc = "terms" | "privacy" | "notice";

const FR: Record<LegalDoc, Section[]> = {
  terms: [
    { title: "1. Objet", paragraphs: [
      "KFIT est une application de remise en forme éditée par FlexBridge. Elle propose des programmes et vidéos d'entraînement (KFIT HOME), la réservation de séances avec des coachs sportifs indépendants (KFIT ON DEMAND) et un assistant d'entraînement et de nutrition fondé sur l'intelligence artificielle (KFIT IA). Les présentes conditions encadrent l'utilisation de l'application et du site KFIT.",
    ] },
    { title: "2. Compte", paragraphs: [
      "L'inscription est réservée aux personnes majeures (18 ans ou plus). Chaque utilisateur fournit des informations exactes et à jour et garde son mot de passe confidentiel. Un compte est personnel.",
    ] },
    { title: "3. Coachs", paragraphs: [
      "Les coachs sont des professionnels indépendants. Avant d'être visibles, ils transmettent leurs justificatifs (identité, diplôme, assurance responsabilité civile professionnelle, attestation de premiers secours, justificatif d'activité indépendante et, en France, carte professionnelle d'éducateur sportif), vérifiés par l'équipe KFIT.",
      "KFIT n'est l'employeur d'aucun coach. Un coach reste libre d'accepter ou de refuser une demande, sans pénalité, et fixe son tarif dans la limite affichée par KFIT pour son pays.",
    ] },
    { title: "4. Réservation et paiement", paragraphs: [
      "Le client choisit un coach, un créneau, une durée et un lieu. La séance est confirmée lorsque le coach accepte la demande. Le prix est affiché avant la demande.",
      "Le paiement se fait en ligne par Stripe. Le montant est versé au coach ; KFIT ne prélève actuellement aucune commission. KFIT ne voit ni ne conserve les numéros de carte bancaire.",
    ] },
    { title: "5. Annulation", paragraphs: [
      "Une séance non payée peut être annulée depuis l'application par le client ou par le coach. Une séance payée s'annule en écrivant au support : le remboursement est examiné au cas par cas.",
      "Les séances de coaching sont des prestations de loisirs fournies à une date déterminée : le droit de rétractation de 14 jours ne s'applique pas (article L221-28 du Code de la consommation).",
    ] },
    { title: "6. Santé et sécurité", paragraphs: [
      "KFIT ne fournit aucun avis médical. Consultez un médecin avant de commencer ou de reprendre une activité physique, en particulier en cas de problème de santé, de grossesse ou de blessure. Arrêtez l'exercice en cas de douleur ou de malaise.",
      "L'assistant KFIT IA donne des conseils généraux ; il n'est ni médecin, ni diététicien et ne remplace pas un professionnel de santé. Ses réponses peuvent comporter des erreurs.",
    ] },
    { title: "7. Contenus et comportement", paragraphs: [
      "Les vidéos proposées par les coachs suivent le catalogue KFIT et sont vérifiées par l'équipe avant publication. Chaque utilisateur peut signaler un coach ou une vidéo, et bloquer un coach. L'équipe traite les signalements et peut retirer un contenu ou suspendre un compte en cas d'abus, de fraude ou de comportement dangereux.",
      "Les utilisateurs restent courtois et ne contournent pas la plateforme pour une séance trouvée sur KFIT.",
    ] },
    { title: "8. Propriété intellectuelle", paragraphs: [
      "La marque KFIT, l'application et ses contenus appartiennent à FlexBridge ou à leurs auteurs. Les coachs autorisent FlexBridge à diffuser leurs vidéos dans KFIT selon les conditions acceptées lors de l'envoi.",
    ] },
    { title: "9. Responsabilité", paragraphs: [
      "Chaque coach est responsable des séances qu'il réalise et déclare disposer d'une assurance responsabilité civile professionnelle. FlexBridge met tout en œuvre pour assurer la disponibilité du service, sans pouvoir garantir une absence totale d'interruption.",
    ] },
    { title: "10. Suppression du compte", paragraphs: [
      "Chaque utilisateur peut supprimer son compte à tout moment depuis son profil (« Supprimer mon compte ») ou en écrivant au support.",
    ] },
    { title: "11. Droit applicable et litiges", paragraphs: [
      `Les présentes conditions sont soumises au droit français. En cas de difficulté, écrivez d'abord à ${SUPPORT_EMAIL} : une solution amiable est recherchée en priorité. Le consommateur peut recourir gratuitement à un médiateur de la consommation, dont les coordonnées sont communiquées sur simple demande.`,
    ] },
  ],
  privacy: [
    { title: "Responsable du traitement", paragraphs: [`${EDITOR}. Contact : ${SUPPORT_EMAIL}.`] },
    { title: "Données collectées", paragraphs: [
      "Compte : nom, e-mail, langue, pays, version des conditions acceptées.",
      "Profil sportif : objectifs, niveau, progression, historique d'entraînement.",
      "Données de santé, uniquement avec votre accord explicite : allergies, préférences alimentaires, données utiles au plan nutritionnel.",
      "Position : lue uniquement à votre demande pour trouver un coach ou définir une zone d'intervention ; elle n'est jamais suivie en continu.",
      "Coachs : présentation, spécialités, tarif, disponibilités, zone d'intervention, justificatifs (identité, diplôme, assurance, premiers secours, statut, carte professionnelle) et vidéos proposées.",
      "Séances : demandes, réservations, adresse de la séance, signalements, messages au support.",
      "Paiement : traité par Stripe ; KFIT ne voit ni les numéros de carte ni l'IBAN des coachs.",
      "Vérification d'identité (obligatoire pour les coachs, et pour les clients avant leur première demande de séance), uniquement avec votre accord explicite : Stripe compare un selfie pris en direct à votre pièce d'identité (reconnaissance faciale). KFIT ne reçoit pas la pièce d'identité : nous conservons seulement le résultat et le selfie vérifié, qui devient votre photo de profil, visible des coachs ou clients avec qui vous avez une séance (et des clients qui recherchent un coach, pour les coachs validés). Ils sont effacés avec votre compte.",
      "Assistant KFIT IA, uniquement avec votre accord : vos messages et le contexte utile (objectifs, niveau et, si vous l'avez accepté, allergies) sont transmis à Anthropic pour générer les réponses.",
    ] },
    { title: "Pourquoi (finalités et bases légales)", paragraphs: [
      "Fournir le service (compte, vidéos, réservations, paiements, notifications) : exécution du contrat. Vérifier les coachs, prévenir la fraude et traiter les signalements : intérêt légitime et obligations légales. Données de santé, vérification d'identité par reconnaissance faciale et assistant IA : votre consentement, que vous pouvez retirer à tout moment dans « Confidentialité ». Obligations comptables : obligation légale.",
      "Aucune donnée n'est vendue ni utilisée à des fins publicitaires. Aucun suivi publicitaire n'est installé.",
      "Les visites de la version web sont comptées sans cookie et sans enregistrer d'adresse IP ni d'identifiant (écran vu, site de provenance, type d'appareil), sous forme de totaux par jour gardés 25 mois au plus. Si votre navigateur envoie le signal « Ne pas me suivre » ou « Global Privacy Control », votre visite n'est pas comptée.",
    ] },
    { title: "Destinataires et hébergement", paragraphs: [
      "Le coach ou le client d'une séance (uniquement ce qui est nécessaire à la séance), l'équipe KFIT, et nos prestataires : Supabase (base de données et fichiers, serveurs à Paris, Union européenne), Vercel (site web), Stripe (paiements), Anthropic (assistant IA, États-Unis), Expo (application mobile).",
      "Vos données sont hébergées dans l'Union européenne. Les seuls transferts hors de l'Union (assistant IA, site web) sont encadrés par les clauses contractuelles types de la Commission européenne.",
    ] },
    { title: "Durée de conservation", paragraphs: [
      "Pendant la durée du compte. À la suppression du compte, les données personnelles sont effacées ; les séances et paiements sont conservés sans lien avec votre identité pour les obligations comptables (10 ans). Les justificatifs d'un coach refusé sont supprimés sur demande.",
    ] },
    { title: "Vos droits", paragraphs: [
      `Vous pouvez accéder à vos données, les rectifier, les supprimer (y compris en supprimant votre compte depuis votre profil), retirer un consentement, vous opposer à un traitement ou demander la portabilité en écrivant à ${SUPPORT_EMAIL}. Vous pouvez aussi saisir la CNIL (cnil.fr).`,
    ] },
    { title: "Mineurs", paragraphs: ["KFIT est réservée aux personnes de 18 ans ou plus."] },
  ],
  notice: [
    { title: "Éditeur", paragraphs: [`KFIT est éditée par ${EDITOR}.`, `Contact : ${SUPPORT_EMAIL}.`] },
    { title: "Hébergement", paragraphs: [
      "Données et fichiers : Supabase Inc., serveurs à Paris (Union européenne). Site web : Vercel Inc. (États-Unis). Paiements : Stripe Payments Europe Ltd (Irlande).",
    ] },
  ],
};

const EN: Record<LegalDoc, Section[]> = {
  terms: [
    { title: "1. Purpose", paragraphs: [
      "KFIT is a fitness app published by FlexBridge. It offers training programs and videos (KFIT HOME), booking of sessions with independent fitness coaches (KFIT ON DEMAND) and an AI-based training and nutrition assistant (KFIT AI). These terms govern the use of the KFIT app and website. The French version prevails.",
    ] },
    { title: "2. Account", paragraphs: ["Registration is reserved for adults (18 or older). Each user provides accurate, up-to-date information and keeps their password confidential. An account is personal."] },
    { title: "3. Coaches", paragraphs: [
      "Coaches are independent professionals. Before being visible, they submit their documents (identity, diploma, professional liability insurance, first-aid certificate, proof of self-employment and, in France, the professional sports instructor card), checked by the KFIT team.",
      "KFIT employs no coach. A coach is free to accept or decline a request without penalty, and sets their rate within the limit shown by KFIT for their country.",
    ] },
    { title: "4. Booking and payment", paragraphs: [
      "The client chooses a coach, a time slot, a duration and a place. The session is confirmed when the coach accepts the request. The price is shown before the request.",
      "Payment is made online through Stripe. The amount goes to the coach; KFIT currently takes no commission. KFIT never sees or stores card numbers.",
    ] },
    { title: "5. Cancellation", paragraphs: [
      "An unpaid session can be cancelled in the app by the client or the coach. A paid session is cancelled by writing to support: refunds are reviewed case by case.",
      "Coaching sessions are leisure services provided on a set date: the 14-day withdrawal right does not apply (French Consumer Code, article L221-28).",
    ] },
    { title: "6. Health and safety", paragraphs: [
      "KFIT does not provide medical advice. See a doctor before starting or resuming physical activity, especially with a health condition, pregnancy or injury. Stop exercising if you feel pain or unwell.",
      "The KFIT AI assistant gives general advice; it is not a doctor or dietitian and does not replace a health professional. Its answers may contain errors.",
    ] },
    { title: "7. Content and behaviour", paragraphs: [
      "Coach videos follow the KFIT catalogue and are checked by the team before publication. Any user can report a coach or a video and block a coach. The team handles reports and may remove content or suspend an account in case of abuse, fraud or dangerous behaviour.",
      "Users remain courteous and do not bypass the platform for a session found on KFIT.",
    ] },
    { title: "8. Intellectual property", paragraphs: ["The KFIT brand, the app and its content belong to FlexBridge or their authors. Coaches authorise FlexBridge to show their videos in KFIT under the conditions accepted when submitting them."] },
    { title: "9. Liability", paragraphs: ["Each coach is responsible for the sessions they deliver and declares holding professional liability insurance. FlexBridge does its best to keep the service available but cannot guarantee it will never be interrupted."] },
    { title: "10. Account deletion", paragraphs: ["Any user can delete their account at any time from their profile (\"Delete my account\") or by writing to support."] },
    { title: "11. Applicable law and disputes", paragraphs: [
      `These terms are governed by French law. In case of difficulty, first write to ${SUPPORT_EMAIL}: an amicable solution is sought first. Consumers may use a consumer mediator free of charge; contact details are available on request.`,
    ] },
  ],
  privacy: [
    { title: "Data controller", paragraphs: [`${EDITOR}. Contact: ${SUPPORT_EMAIL}.`] },
    { title: "Data collected", paragraphs: [
      "Account: name, email, language, country, version of the accepted terms.",
      "Fitness profile: goals, level, progress, workout history.",
      "Health data, only with your explicit consent: allergies, dietary preferences, data used for the nutrition plan.",
      "Location: read only when you ask, to find a coach or set a service area; it is never tracked continuously.",
      "Coaches: presentation, specialties, rate, availability, service area, documents (identity, diploma, insurance, first aid, status, professional card) and submitted videos.",
      "Sessions: requests, bookings, session address, reports, messages to support.",
      "Payment: handled by Stripe; KFIT sees neither card numbers nor coaches' bank details.",
      "Identity verification (mandatory for coaches, and for clients before their first session request), only with your explicit consent: Stripe compares a selfie taken live with your identity document (facial recognition). KFIT does not receive the identity document: we only keep the result and the verified selfie, which becomes your profile photo, visible to the coaches or clients you have a session with (and to clients looking for a coach, for approved coaches). They are deleted with your account.",
      "KFIT AI assistant, only with your consent: your messages and useful context (goals, level and, if accepted, allergies) are sent to Anthropic to generate answers.",
    ] },
    { title: "Purposes and legal bases", paragraphs: [
      "Providing the service (account, videos, bookings, payments, notifications): performance of the contract. Checking coaches, preventing fraud and handling reports: legitimate interest and legal obligations. Health data, identity verification by facial recognition and AI assistant: your consent, which you can withdraw at any time in \"Privacy\". Accounting: legal obligation.",
      "No data is sold or used for advertising. No advertising tracking is installed.",
      "Visits to the web version are counted without cookies and without storing IP addresses or identifiers (screen viewed, referring website, device type), as daily totals kept for up to 25 months. If your browser sends a Do Not Track or Global Privacy Control signal, your visit is not counted.",
    ] },
    { title: "Recipients and hosting", paragraphs: [
      "The coach or client of a session (only what the session requires), the KFIT team, and our providers: Supabase (database and files, servers in Paris, European Union), Vercel (website), Stripe (payments), Anthropic (AI assistant, United States), Expo (mobile app).",
      "Your data is hosted in the European Union. The only transfers outside the Union (AI assistant, website) are covered by the European Commission's standard contractual clauses.",
    ] },
    { title: "Retention", paragraphs: ["For the life of the account. When the account is deleted, personal data is erased; sessions and payments are kept without any link to your identity for accounting obligations (10 years). Documents of a rejected coach are deleted on request."] },
    { title: "Your rights", paragraphs: [`You can access, correct or delete your data (including by deleting your account from your profile), withdraw a consent, object to processing or request portability by writing to ${SUPPORT_EMAIL}. You can also contact the CNIL (cnil.fr).`] },
    { title: "Minors", paragraphs: ["KFIT is reserved for people aged 18 or older."] },
  ],
  notice: [
    { title: "Publisher", paragraphs: [`KFIT is published by ${EDITOR}.`, `Contact: ${SUPPORT_EMAIL}.`] },
    { title: "Hosting", paragraphs: ["Data and files: Supabase Inc., servers in Paris (European Union). Website: Vercel Inc. (United States). Payments: Stripe Payments Europe Ltd (Ireland)."] },
  ],
};

const ES: Record<LegalDoc, Section[]> = {
  terms: [
    { title: "1. Objeto", paragraphs: [
      "KFIT es una aplicación de fitness editada por FlexBridge. Ofrece programas y vídeos de entrenamiento (KFIT HOME), la reserva de sesiones con coaches deportivos independientes (KFIT ON DEMAND) y un asistente de entrenamiento y nutrición basado en inteligencia artificial (KFIT IA). Estas condiciones regulan el uso de la aplicación y del sitio KFIT. Prevalece la versión francesa.",
    ] },
    { title: "2. Cuenta", paragraphs: ["El registro está reservado a personas mayores de edad (18 años o más). Cada usuario facilita información exacta y actualizada y mantiene su contraseña en secreto. La cuenta es personal."] },
    { title: "3. Coaches", paragraphs: [
      "Los coaches son profesionales independientes. Antes de ser visibles, envían sus documentos (identidad, título, seguro de responsabilidad civil profesional, certificado de primeros auxilios, justificante de actividad independiente y, en Francia, la tarjeta profesional de educador deportivo), verificados por el equipo KFIT.",
      "KFIT no es empleador de ningún coach. Un coach es libre de aceptar o rechazar una solicitud sin penalización, y fija su tarifa dentro del límite indicado por KFIT para su país.",
    ] },
    { title: "4. Reserva y pago", paragraphs: [
      "El cliente elige un coach, un horario, una duración y un lugar. La sesión se confirma cuando el coach acepta la solicitud. El precio se muestra antes de la solicitud.",
      "El pago se realiza en línea mediante Stripe. El importe se abona al coach; KFIT no cobra actualmente ninguna comisión. KFIT no ve ni conserva números de tarjeta.",
    ] },
    { title: "5. Cancelación", paragraphs: [
      "Una sesión no pagada puede cancelarse desde la aplicación por el cliente o el coach. Una sesión pagada se cancela escribiendo al soporte: el reembolso se estudia caso por caso.",
      "Las sesiones de coaching son servicios de ocio prestados en una fecha determinada: no se aplica el derecho de desistimiento de 14 días (Código de Consumo francés, artículo L221-28).",
    ] },
    { title: "6. Salud y seguridad", paragraphs: [
      "KFIT no ofrece consejo médico. Consulta a un médico antes de empezar o retomar una actividad física, en particular si tienes un problema de salud, estás embarazada o tienes una lesión. Detén el ejercicio si sientes dolor o malestar.",
      "El asistente KFIT IA da consejos generales; no es médico ni dietista y no sustituye a un profesional de la salud. Sus respuestas pueden contener errores.",
    ] },
    { title: "7. Contenidos y comportamiento", paragraphs: [
      "Los vídeos de los coaches siguen el catálogo KFIT y el equipo los revisa antes de publicarlos. Cualquier usuario puede denunciar a un coach o un vídeo y bloquear a un coach. El equipo trata las denuncias y puede retirar un contenido o suspender una cuenta en caso de abuso, fraude o comportamiento peligroso.",
      "Los usuarios se mantienen corteses y no eluden la plataforma para una sesión encontrada en KFIT.",
    ] },
    { title: "8. Propiedad intelectual", paragraphs: ["La marca KFIT, la aplicación y sus contenidos pertenecen a FlexBridge o a sus autores. Los coaches autorizan a FlexBridge a mostrar sus vídeos en KFIT según las condiciones aceptadas al enviarlos."] },
    { title: "9. Responsabilidad", paragraphs: ["Cada coach es responsable de las sesiones que imparte y declara disponer de un seguro de responsabilidad civil profesional. FlexBridge hace lo posible por mantener el servicio disponible, sin poder garantizar que nunca se interrumpa."] },
    { title: "10. Eliminación de la cuenta", paragraphs: ["Cualquier usuario puede eliminar su cuenta en cualquier momento desde su perfil («Eliminar mi cuenta») o escribiendo al soporte."] },
    { title: "11. Ley aplicable y litigios", paragraphs: [
      `Estas condiciones se rigen por el derecho francés. En caso de dificultad, escribe primero a ${SUPPORT_EMAIL}: se busca primero una solución amistosa. El consumidor puede recurrir gratuitamente a un mediador de consumo, cuyos datos se facilitan a petición.`,
    ] },
  ],
  privacy: [
    { title: "Responsable del tratamiento", paragraphs: [`${EDITOR}. Contacto: ${SUPPORT_EMAIL}.`] },
    { title: "Datos recogidos", paragraphs: [
      "Cuenta: nombre, correo electrónico, idioma, país, versión de las condiciones aceptadas.",
      "Perfil deportivo: objetivos, nivel, progreso, historial de entrenamiento.",
      "Datos de salud, solo con tu consentimiento explícito: alergias, preferencias alimentarias, datos útiles para el plan nutricional.",
      "Ubicación: se lee solo cuando lo pides, para encontrar un coach o definir una zona de trabajo; nunca se sigue de forma continua.",
      "Coaches: presentación, especialidades, tarifa, disponibilidad, zona de trabajo, documentos (identidad, título, seguro, primeros auxilios, estatus, tarjeta profesional) y vídeos enviados.",
      "Sesiones: solicitudes, reservas, dirección de la sesión, denuncias, mensajes al soporte.",
      "Pago: gestionado por Stripe; KFIT no ve los números de tarjeta ni los datos bancarios de los coaches.",
      "Verificación de identidad (obligatoria para los coaches, y para los clientes antes de su primera solicitud de sesión), solo con tu consentimiento explícito: Stripe compara un selfie tomado en directo con tu documento de identidad (reconocimiento facial). KFIT no recibe el documento de identidad: solo conservamos el resultado y el selfie verificado, que se convierte en tu foto de perfil, visible para los coaches o clientes con los que tienes una sesión (y para los clientes que buscan un coach, en el caso de los coaches validados). Se borran con tu cuenta.",
      "Asistente KFIT IA, solo con tu consentimiento: tus mensajes y el contexto útil (objetivos, nivel y, si lo aceptaste, alergias) se envían a Anthropic para generar las respuestas.",
    ] },
    { title: "Finalidades y bases legales", paragraphs: [
      "Prestar el servicio (cuenta, vídeos, reservas, pagos, notificaciones): ejecución del contrato. Verificar a los coaches, prevenir el fraude y tratar las denuncias: interés legítimo y obligaciones legales. Datos de salud, verificación de identidad por reconocimiento facial y asistente IA: tu consentimiento, que puedes retirar en cualquier momento en «Privacidad». Contabilidad: obligación legal.",
      "Ningún dato se vende ni se usa con fines publicitarios. No se instala ningún seguimiento publicitario.",
      "Las visitas a la versión web se cuentan sin cookies y sin guardar direcciones IP ni identificadores (pantalla vista, sitio de procedencia, tipo de dispositivo), como totales diarios conservados 25 meses como máximo. Si su navegador envía la señal «No rastrear» o «Global Privacy Control», su visita no se cuenta.",
    ] },
    { title: "Destinatarios y alojamiento", paragraphs: [
      "El coach o el cliente de una sesión (solo lo necesario para la sesión), el equipo KFIT y nuestros proveedores: Supabase (base de datos y archivos, servidores en París, Unión Europea), Vercel (sitio web), Stripe (pagos), Anthropic (asistente IA, Estados Unidos), Expo (aplicación móvil).",
      "Tus datos se alojan en la Unión Europea. Las únicas transferencias fuera de la Unión (asistente IA, sitio web) se rigen por las cláusulas contractuales tipo de la Comisión Europea.",
    ] },
    { title: "Conservación", paragraphs: ["Mientras dure la cuenta. Al eliminarla, los datos personales se borran; las sesiones y los pagos se conservan sin vínculo con tu identidad por obligaciones contables (10 años). Los documentos de un coach rechazado se eliminan a petición."] },
    { title: "Tus derechos", paragraphs: [`Puedes acceder a tus datos, rectificarlos, eliminarlos (también eliminando tu cuenta desde tu perfil), retirar un consentimiento, oponerte a un tratamiento o solicitar la portabilidad escribiendo a ${SUPPORT_EMAIL}. También puedes acudir a la CNIL (cnil.fr).`] },
    { title: "Menores", paragraphs: ["KFIT está reservada a personas de 18 años o más."] },
  ],
  notice: [
    { title: "Editor", paragraphs: [`KFIT es editada por ${EDITOR}.`, `Contacto: ${SUPPORT_EMAIL}.`] },
    { title: "Alojamiento", paragraphs: ["Datos y archivos: Supabase Inc., servidores en París (Unión Europea). Sitio web: Vercel Inc. (Estados Unidos). Pagos: Stripe Payments Europe Ltd (Irlanda)."] },
  ],
};

export const LEGAL: Record<Lang, Record<LegalDoc, Section[]>> = { fr: FR, en: EN, es: ES };
