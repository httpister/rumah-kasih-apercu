/* Mesure du site avec Google Analytics 4 (27/12). Le plan de taggage : docs/plan-de-taggage.md.

   ÉTEINTE tant que ID est vide : rien n'est chargé et le bandeau cookies ne s'affiche pas (cookies.js lit window.RKMesure.id).
   - Pour l'allumer : coller l'identifiant de mesure (« G-… ») dans ID. C'est le seul endroit à changer.
   - Google n'est chargé qu'après « Accept » (catégorie « statistics » du bandeau), et seulement sur rumahkasih.com :
     le site local et l'aperçu GitHub ne comptent jamais.
   - Pour vérifier : ajouter ?mesure à l'adresse d'une page ; chaque événement s'écrit dans la console et rien n'est envoyé.
   - Aucune donnée personnelle : ni nom, ni numéro, ni texte du message, ni dates exactes du séjour. */
(function () {
  "use strict";

  var ID = "G-KJ6WE8ST49";   // identifiant de mesure Google Analytics (compte Good Idea Matters, propriété « Rumah Kasih »)

  var essai = /[?&]mesure(=|&|$)/.test(location.search);
  var enLigne = /^(www\.)?rumahkasih\.com$/.test(location.hostname);
  window.RKMesure = { id: ID, journal: [] };
  if (!ID && !essai) return;

  var actif = false, charge = false, ouvert = false;
  // d'où vient la visite : gardé en mémoire (rien d'écrit) pour le cas où l'accord n'arrive qu'à la deuxième page
  var avant = document.referrer, campagne = /[?&]utm_/.test(location.search) ? location.search : "";
  window.dataLayer = window.dataLayer || [];
  function gtag() { window.dataLayer.push(arguments); }

  function envoyer(nom, infos) {
    infos = infos || {};
    infos.site_language = document.documentElement.lang || "en";
    if (essai) { window.RKMesure.journal.push([nom, infos]); console.info("[mesure]", nom, JSON.stringify(infos)); return; }
    if (actif) gtag("event", nom, infos);
  }

  // le site change de page sans recharger : les pages vues sont envoyées ici, pas par Google
  function page() {
    ouvert = false;
    if (!actif && !essai) return;
    envoyer("page_view", { page_title: document.title, page_location: location.origin + location.pathname + (campagne || location.search), page_referrer: avant });
    avant = location.href; campagne = "";
  }

  function allumer() {
    if (actif || essai || !enLigne) return;
    window["ga-disable-" + ID] = false;
    actif = true;
    if (!charge) {
      charge = true;
      gtag("consent", "default", { analytics_storage: "granted", ad_storage: "denied", ad_user_data: "denied", ad_personalization: "denied" });
      gtag("js", new Date());
      gtag("config", ID, { send_page_view: false, allow_google_signals: false, allow_ad_personalization_signals: false,
                           cookie_expires: 182 * 24 * 3600, cookie_update: false });   // six mois, comme le choix du bandeau
      var s = document.createElement("script");
      s.async = true;
      s.src = "https://www.googletagmanager.com/gtag/js?id=" + ID;
      document.head.appendChild(s);
    }
    page();
  }

  // accord retiré : Google s'arrête et ses cookies sont effacés
  function eteindre() {
    actif = false;
    if (ID) window["ga-disable-" + ID] = true;
    document.cookie.split(";").forEach(function (c) {
      var nom = c.split("=")[0].trim();
      if (!/^_ga(_|$)/.test(nom)) return;
      ["", "; domain=" + location.hostname, "; domain=.rumahkasih.com"].forEach(function (d) {
        document.cookie = nom + "=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/" + d;
      });
    });
  }

  document.addEventListener("rk:consent", function (e) { if (e.detail && e.detail.statistics) allumer(); else eteindre(); });
  document.addEventListener("rk:page", page);   // main.js, après un changement de page

  // demande de séjour envoyée vers WhatsApp (main.js) : l'objectif principal
  document.addEventListener("rk:sejour", function (e) {
    var d = e.detail;
    envoyer("generate_lead", { villa: d.villa || "any", nights: d.nights, guests: d.guests, days_before: d.daysBefore, value: d.value, currency: "IDR" });
  });

  function zone(el) {
    if (el.closest(".site-footer")) return "footer";
    if (el.closest(".site-nav, .nav-book")) return "menu";
    return "page";
  }

  // phase de capture : l'événement part avant que le clic ne change de page
  document.addEventListener("click", function (e) {
    var el = e.target.closest && e.target.closest("a[href], button");
    if (!el) return;
    var lien = el.tagName === "A" ? el.href : "";
    if (el.hasAttribute("data-booking-open")) {
      if (!ouvert) { ouvert = true; var f = el.closest("form"); envoyer("calendar_open", { villa: (f && f.getAttribute("data-booking-house")) || "any" }); }   // une fois par page vue
    }
    else if (el.hasAttribute("data-copy")) envoyer("phone_copy", { click_area: zone(el) });
    else if (el.hasAttribute("data-player-src")) envoyer("film_play", {});
    else if (!lien) return;
    else if (el.hasAttribute("hreflang")) { if (!el.hasAttribute("aria-current")) envoyer("language_change", { language_to: el.getAttribute("hreflang") }); }
    else if (/^https:\/\/wa\.me\//.test(lien)) envoyer("whatsapp_click", { click_area: zone(el) });
    else if (/^https:\/\/maps\.app\.goo\.gl\//.test(lien)) envoyer("maps_open", { click_area: zone(el) });
    else if (/instagram\.com|facebook\.com/.test(lien)) envoyer("social_click", { network: /instagram/.test(lien) ? "instagram" : "facebook" });
    else if (/\/book-now\.html$/.test(el.pathname) && !el.hasAttribute("aria-current")) envoyer("book_click", { click_area: zone(el) });
  }, true);

  if (essai) page();
})();
