/* Bandeau cookies de Rumah Kasih (19/12), d'après celui de koto.com : une petite barre en verre sombre en bas à droite,
   la phrase qui défile sur une ligne, « Decline » et « Accept » en mots, les réglages en trois points, le détail par catégorie au-dessus.

   ÉTEINT tant que CATEGORIES est vide : le bandeau ne s'affiche pas. « statistics » s'allume seule quand mesure.js a son
   identifiant Google Analytics (27/12), et le lien « Cookies » du pied de page (data-cookie-settings) apparaît avec elle.
   - Aperçu : ajouter ?cookies à l'adresse d'une page (exemple avec Statistiques et Marketing).
   - Le jour où un autre service de suivi arrive (Meta…) :
       1. mettre sa catégorie dans CATEGORIES (« statistics », « marketing ») ;
       2. écrire son script sous cette forme, il ne s'exécute qu'après accord :
            <script type="text/plain" data-consent="statistics" data-src="https://…"></script>
          (ou un script en ligne, même type et même attribut).
   - Changer la liste des catégories : augmenter VERSION, le bandeau revient chez tout le monde.
   Le choix est gardé dans le navigateur (localStorage « rk-consent »), avec sa date ; il vaut six mois. */
(function () {
  "use strict";

  var CATEGORIES = window.RKMesure && window.RKMesure.id ? ["statistics"] : [];   // vide : aucun suivi, pas de bandeau
  var VERSION = 1;
  var KEY = "rk-consent";
  var VALIDITY = 182 * 24 * 3600 * 1000;   // six mois, puis on redemande

  var preview = /[?&]cookies(=|&|$)/.test(location.search);
  if (preview && !CATEGORIES.length) CATEGORIES = ["statistics", "marketing"];
  if (!CATEGORIES.length) return;

  var TEXTS = {
    en: {
      line: "Rumah Kasih uses cookies to understand how the site is visited and to improve it. Nothing is set without your consent, and you can change your mind at any time.",
      decline: "Decline", settings: "Cookie settings", accept: "Accept", close: "Close",
      title: "Cookies", always: "Always on",
      declineAll: "Decline all", acceptAll: "Accept all", save: "Save my choices",
      cats: {
        necessary: ["Necessary", "Remember your language and the intro you have already seen."],
        statistics: ["Statistics", "Count visits and see which pages are read, with Google Analytics."],
        marketing: ["Marketing", "Measure our advertising on other sites, such as Instagram."]
      }
    },
    fr: {
      line: "Rumah Kasih utilise des cookies pour comprendre comment le site est visité et l’améliorer. Rien n’est déposé sans votre accord, et vous pouvez changer d’avis à tout moment.",
      decline: "Refuser", settings: "Réglages des cookies", accept: "Accepter", close: "Fermer",
      title: "Cookies", always: "Toujours actifs",
      declineAll: "Tout refuser", acceptAll: "Tout accepter", save: "Enregistrer mes choix",
      cats: {
        necessary: ["Nécessaires", "Retiennent votre langue et l’intro déjà vue."],
        statistics: ["Statistiques", "Comptent les visites et montrent quelles pages sont lues, avec Google Analytics."],
        marketing: ["Marketing", "Mesurent nos publicités sur d’autres sites, comme Instagram."]
      }
    },
    id: {
      line: "Rumah Kasih menggunakan cookie untuk memahami cara situs ini dikunjungi dan untuk memperbaikinya. Tidak ada yang disimpan tanpa persetujuan Anda, dan Anda dapat mengubah pilihan kapan saja.",
      decline: "Tolak", settings: "Pengaturan cookie", accept: "Terima", close: "Tutup",
      title: "Cookie", always: "Selalu aktif",
      declineAll: "Tolak semua", acceptAll: "Terima semua", save: "Simpan pilihan saya",
      cats: {
        necessary: ["Diperlukan", "Mengingat bahasa Anda dan intro yang sudah dilihat."],
        statistics: ["Statistik", "Menghitung kunjungan dan menunjukkan halaman mana yang dibaca, dengan Google Analytics."],
        marketing: ["Pemasaran", "Mengukur iklan kami di situs lain, seperti Instagram."]
      }
    }
  };
  var root = document.documentElement;
  var T = TEXTS[root.lang] || TEXTS.en;

  /* dans la barre : « Decline » et « Accept » en mots, les réglages en trois points (Florian, 19/12 : piste A, avec les points de la B) ;
     la croix ferme le détail */
  var ICONS = {
    decline: '<path d="M3 3l8 8M11 3l-8 8" stroke="currentColor" stroke-width=".8"/>',
    settings: '<g fill="currentColor"><circle cx="2.5" cy="7" r="1"/><circle cx="7" cy="7" r="1"/><circle cx="11.5" cy="7" r="1"/></g>'
  };
  function icon(name) {
    return '<svg width="14" height="14" viewBox="0 0 14 14" fill="none" aria-hidden="true">' + ICONS[name] + "</svg>";
  }

  /* --- le choix enregistré ------------------------------------------------- */
  function read() {
    try {
      var c = JSON.parse(localStorage.getItem(KEY) || "null");
      if (c && c.v === VERSION && Date.now() - c.date < VALIDITY) return c.choices;
    } catch (e) {}
    return null;
  }
  function write(choices) {
    try { localStorage.setItem(KEY, JSON.stringify({ v: VERSION, date: Date.now(), choices: choices })); } catch (e) {}
  }
  function all(value) {
    var c = {};
    CATEGORIES.forEach(function (k) { c[k] = value; });
    return c;
  }

  /* les scripts en attente (type="text/plain" data-consent="…") ne s'exécutent qu'après accord, une seule fois */
  function activate(choices) {
    document.querySelectorAll('script[type="text/plain"][data-consent]').forEach(function (old) {
      if (!choices[old.dataset.consent]) return;
      var s = document.createElement("script");
      if (old.dataset.src) s.src = old.dataset.src; else s.textContent = old.textContent;
      if (old.hasAttribute("async")) s.async = true;
      old.replaceWith(s);
    });
    document.dispatchEvent(new CustomEvent("rk:consent", { detail: choices }));
  }

  /* --- le bandeau ----------------------------------------------------------- */
  var bar, panel, settingsBtn;

  function build() {
    bar = document.createElement("div");
    bar.className = "cookie-bar is-out";
    bar.setAttribute("role", "region");
    bar.setAttribute("aria-label", T.title);
    bar.innerHTML =
      '<p class="cookie-ticker"><span class="cookie-ticker-track"><span>' + T.line + '</span><span aria-hidden="true">' + T.line + "</span></span></p>" +
      '<button type="button" class="cookie-word" data-act="decline">' + T.decline + "</button>" +
      '<button type="button" class="cookie-icon" data-act="settings" aria-label="' + T.settings + '" title="' + T.settings + '" aria-expanded="false" aria-controls="cookie-panel">' + icon("settings") + "</button>" +
      '<button type="button" class="cookie-word" data-act="accept">' + T.accept + "</button>";

    var rows = ["necessary"].concat(CATEGORIES).map(function (k) {
      var c = T.cats[k] || [k, ""];
      var control = k === "necessary"
        ? '<span class="cookie-always">' + T.always + "</span>"
        : '<input type="checkbox" role="switch" class="cookie-switch" id="cookie-' + k + '" data-cat="' + k + '">';
      return '<div class="cookie-row"><label class="cookie-row-text"' + (k === "necessary" ? "" : ' for="cookie-' + k + '"') + ">" +
             '<span class="cookie-row-name">' + c[0] + '</span><span class="cookie-row-desc">' + c[1] + "</span></label>" + control + "</div>";
    }).join("");

    panel = document.createElement("div");
    panel.className = "cookie-panel is-out";
    panel.id = "cookie-panel";
    panel.setAttribute("role", "dialog");
    panel.setAttribute("aria-labelledby", "cookie-panel-title");
    panel.innerHTML =
      '<div class="cookie-panel-head"><h2 id="cookie-panel-title">' + T.title + "</h2>" +
      '<button type="button" class="cookie-icon" data-act="close" aria-label="' + T.close + '" title="' + T.close + '">' + icon("decline") + "</button></div>" +
      rows +
      '<div class="cookie-actions">' +
      '<button type="button" class="cookie-btn" data-act="decline">' + T.declineAll + "</button>" +
      '<button type="button" class="cookie-btn" data-act="accept">' + T.acceptAll + "</button>" +
      '<button type="button" class="cookie-btn cookie-btn-wide" data-act="save">' + T.save + "</button></div>";

    document.body.append(panel, bar);
    settingsBtn = bar.querySelector('[data-act="settings"]');

    /* le défilement garde la même vitesse quelle que soit la langue (environ 45 px par seconde) */
    var first = bar.querySelector(".cookie-ticker-track span");
    bar.style.setProperty("--ticker-duration", Math.round(first.offsetWidth / 45) + "s");

    bar.addEventListener("click", onClick);
    panel.addEventListener("click", onClick);
    document.addEventListener("keydown", function (e) { if (e.key === "Escape" && isOpen()) togglePanel(false); });
  }

  function onClick(e) {
    var b = e.target.closest("[data-act]");
    if (!b) return;
    var act = b.dataset.act;
    if (act === "settings") togglePanel(!isOpen());
    else if (act === "close") togglePanel(false);
    else if (act === "accept") decide(all(true));
    else if (act === "decline") decide(all(false));
    else if (act === "save") {
      var c = all(false);
      panel.querySelectorAll(".cookie-switch").forEach(function (s) { c[s.dataset.cat] = s.checked; });
      decide(c);
    }
  }

  function isOpen() { return panel && !panel.classList.contains("is-out"); }
  function togglePanel(open) {
    if (open) {
      var saved = read() || all(false);   // cases décochées par défaut
      panel.querySelectorAll(".cookie-switch").forEach(function (s) { s.checked = !!saved[s.dataset.cat]; });
    }
    panel.classList.toggle("is-out", !open);
    settingsBtn.setAttribute("aria-expanded", open ? "true" : "false");
    if (open) { var f = panel.querySelector(".cookie-switch"); if (f) f.focus({ preventScroll: true }); }
    else if (panel.contains(document.activeElement)) settingsBtn.focus({ preventScroll: true });
  }

  function show() {
    if (!bar) build();
    void bar.offsetWidth;   // l'état de départ est posé avant la transition
    bar.classList.remove("is-out");
  }
  function hide() {
    if (!bar) return;
    panel.classList.add("is-out");
    bar.classList.add("is-out");
    settingsBtn.setAttribute("aria-expanded", "false");
  }

  function decide(choices) {
    write(choices);
    hide();
    activate(choices);
  }

  /* rouvrir les réglages depuis n'importe quel lien [data-cookie-settings] (pied de page) */
  document.addEventListener("click", function (e) {
    var l = e.target.closest("[data-cookie-settings]");
    if (!l) return;
    e.preventDefault();
    show();
    togglePanel(true);
  });

  // le lien « Cookies » du pied de page, caché tant que le bandeau est éteint
  function showLinks() { document.querySelectorAll("[data-cookie-settings][hidden]").forEach(function (l) { l.hidden = false; }); }
  document.addEventListener("rk:page", showLinks);
  showLinks();

  window.RKConsent = {
    has: function (cat) { var c = read(); return !!(c && c[cat]); },
    open: function () { show(); togglePanel(true); }
  };

  /* --- au chargement ---------------------------------------------------------- */
  var saved = read();
  if (saved && !preview) { activate(saved); return; }

  /* le bandeau arrive deux secondes après la page, et après l'intro de l'accueil si elle joue */
  function whenIntroDone(cb) {
    if (!root.classList.contains("intro-lock")) return cb();
    var mo = new MutationObserver(function () {
      if (!root.classList.contains("intro-lock")) { mo.disconnect(); cb(); }
    });
    mo.observe(root, { attributes: true, attributeFilter: ["class"] });
  }
  function start() { whenIntroDone(function () { setTimeout(show, 2000); }); }
  if (document.readyState === "complete") start(); else window.addEventListener("load", start);
})();
