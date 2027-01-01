// Compteur de visites sans cookie (lu dans le back-office Relève, page « Visites des sites »).
// Envoie le chemin de la page, le nom de domaine du site d'où vient la personne et le type d'appareil. Rien n'est écrit sur l'appareil.
// Respecte les signaux « Ne pas me suivre » et « Global Privacy Control » du navigateur.
(function () {
  var n = navigator, r = '', s = null;
  if (location.hostname === 'localhost' || n.globalPrivacyControl || n.doNotTrack === '1' || n.webdriver) return;
  try {
    var nav = performance.getEntriesByType('navigation')[0];
    if (nav && nav.type !== 'navigate') r = 'interne';
    else if (document.referrer) r = new URL(document.referrer).hostname;
    s = new URLSearchParams(location.search).get('utm_source');
  } catch (e) {}
  fetch('https://judrezukopidnhibodek.supabase.co/functions/v1/visite', {
    method: 'POST', keepalive: true, credentials: 'omit',
    body: JSON.stringify({ p: location.pathname, r: r, s: s, a: innerWidth < 768 ? 'telephone' : 'ordinateur' })
  }).catch(function () {});
})();
