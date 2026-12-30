/* Rumah Kasih — interactions du site (sans bibliothèque)

   Deux parties :
   - ce qui reste en place d'une page à l'autre (menu, réseaux, vidéo et barre du bas) : lancé une seule fois ;
   - ce qui appartient à la page (photos, bandes, apparitions…) : relancé à chaque changement de page.
   Sur un serveur (http), changer de page ne recharge pas tout : seul le contenu est remplacé,
   les éléments fixes ne bougent pas et la vidéo continue. Depuis le Finder (file://), le navigateur
   interdit ce mode : on recharge la page, mais le layer passe sous les éléments fixes. */
(function () {
  "use strict";

  /* grain de film : un carreau de bruit fabriqué une fois (256 × 256, chaque pixel tiré au hasard, donc aucun raccord visible),
     affiché à 128 px (1 grain = 1 pixel d'écran Retina) ; le CSS le déplace par pas entiers (.grain-layer, collage de l'accueil).
     Réglable en direct dans le panneau dialkit.js (touche D) : force, contraste, taille, vitesse */
  // adouci le 18/12 (Florian : trop visible, trop rapide, ternit les photos) : force 0,22 → 0,1, contraste 1 → 0,6, 12 → 4 images/s, fondu « soft-light » (style.css)
  // puis remonté un peu (Florian : on ne le voyait plus) : force 0,16, contraste 0,9
  // puis (Florian : un peu lent) plus rapide mais moins visible : 4 → 8 images/s, force 0,16 → 0,11, contraste 0,9 → 0,75
  window.RUMAH_GRAIN_DEFAULTS = { opacity: 0.11, contrast: 0.75, size: 128, fps: 8 };
  window.RUMAH_GRAIN_PARAMS = Object.assign({}, window.RUMAH_GRAIN_DEFAULTS);
  try { var savedGrain = JSON.parse(localStorage.getItem("rumah-grain-dialkit-v2") || "null");
    if (savedGrain) Object.keys(window.RUMAH_GRAIN_DEFAULTS).forEach(function (k) { if (typeof savedGrain[k] === "number") window.RUMAH_GRAIN_PARAMS[k] = savedGrain[k]; });
  } catch (e) {}
  var grainContrast = null;
  function applyGrain() {
    var G = window.RUMAH_GRAIN_PARAMS, st = document.documentElement.style;
    st.setProperty("--grain-opacity", G.opacity);
    st.setProperty("--grain-size", Math.round(G.size) + "px");
    st.setProperty("--grain-dur", (10 / Math.max(1, G.fps)).toFixed(3) + "s");   // 10 positions par cycle
    if (G.contrast === grainContrast) return;
    grainContrast = G.contrast;
    try {
      var gc = document.createElement("canvas"); gc.width = gc.height = 256;
      var gx = gc.getContext("2d"), gd = gx.createImageData(256, 256), gp = gd.data;
      for (var gi = 0; gi < gp.length; gi += 4) {
        var gv = Math.max(0, Math.min(255, 128 + (Math.random() - 0.5) * 255 * G.contrast)) | 0;
        gp[gi] = gp[gi + 1] = gp[gi + 2] = gv; gp[gi + 3] = 255;
      }
      gx.putImageData(gd, 0, 0);
      st.setProperty("--grain", 'url("' + gc.toDataURL("image/png") + '")');
    } catch (e) {}
  }
  applyGrain();
  window.addEventListener("rumah:params", applyGrain);

  /* réglages des bandes de photos (modifiables en direct par le panneau dialkit.js) */
  window.RUMAH_BLOB_DEFAULTS = { sizeIn: 0.5, sizeMid: 0.85, stretch: 1, amp: 0.22, detail: 0.045, morph: 1.6, drift: 0.12, damping: 0.06, points: 7 };
  window.RUMAH_BLOB_PARAMS = Object.assign({}, window.RUMAH_BLOB_DEFAULTS);
  try { var savedBlob = JSON.parse(localStorage.getItem("rumah-blob-dialkit") || "null");
    if (savedBlob) Object.keys(window.RUMAH_BLOB_DEFAULTS).forEach(function (k) { if (typeof savedBlob[k] === "number") window.RUMAH_BLOB_PARAMS[k] = savedBlob[k]; });
  } catch (e) {}
  window.RUMAH_STRIP_DEFAULTS = {   // valeurs choisies par Florian dans le panneau (15/12)
    travel: 0.11,    // part de la bande parcourue pendant la traversée de l'écran
    ease: 0.12,      // 0 : vitesse constante, 1 : départ et arrivée en douceur
    damping: 0.16,   // amorti : plus petit = plus fluide et plus lent à se poser
    gapIn: 0.25,     // espace entre les photos quand la bande entre (× l'espace normal)
    gapOut: 0.6,     // … et quand elle sort par le haut
    scale: 1         // taille des photos
  };
  try {
    var savedStrip = JSON.parse(localStorage.getItem("rumah-strip-dialkit") || "null");
  } catch (e) { savedStrip = null; }
  window.RUMAH_STRIP_PARAMS = window.RUMAH_STRIP_PARAMS || Object.assign({}, window.RUMAH_STRIP_DEFAULTS, savedStrip || {});
  document.documentElement.classList.add("js");
  var reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  /* scripts réservés à l'ordinateur (souris) : la photo révélée au survol (reveal-webgl.js) et le panneau de réglages (dialkit.js).
     Sur téléphone ils ne sont pas téléchargés du tout (Florian, 20/12 : le mobile le plus léger possible) */
  var desktopJs = {};
  if (window.matchMedia("(hover: hover)").matches) {
    document.querySelectorAll("script[data-desktop-src]").forEach(function (tag) {
      var src = tag.getAttribute("data-desktop-src"), name = src.split("/").pop().split(".")[0];
      desktopJs[name] = new Promise(function (resolve) {
        var s = document.createElement("script");
        s.src = src; s.async = false;
        s.onload = s.onerror = function () { resolve(); };
        document.head.appendChild(s);
      });
    });
  }

  // prix : en roupies (la référence, data-price), montré tour à tour en roupies, dollars australiens, dollars américains, euros et yuans.
  // Taux du jour : Banque centrale européenne, via frankfurter.dev (gratuit, sans compte), gardés 12 h dans le navigateur.
  // Taux de secours (roupies pour 1 unité ; BCE du 17/12/2026) si le service ne répond pas.
  var PRICE_RATES = { IDR: 1, AUD: 11881, USD: 18447, EUR: 19759, CNY: 2751 };
  (function liveRates() {
    var KEY = "rumah-rates-2", CURS = ["AUD", "USD", "EUR", "CNY"], saved = null;
    try { saved = JSON.parse(localStorage.getItem(KEY)); } catch (e) {}
    if (saved && CURS.every(function (c) { return saved[c]; })) CURS.forEach(function (c) { PRICE_RATES[c] = saved[c]; });
    if (saved && Date.now() - saved.at < 12 * 3600e3) return;
    if (!window.fetch) return;
    fetch("https://api.frankfurter.dev/v1/latest?base=IDR&symbols=" + CURS.join(",")).then(function (r) { return r.ok ? r.json() : null; }).then(function (j) {
      if (!j || !j.rates || !CURS.every(function (c) { return j.rates[c]; })) return;
      var keep = { date: j.date, at: Date.now() };
      CURS.forEach(function (c) { PRICE_RATES[c] = keep[c] = 1 / j.rates[c]; });
      try { localStorage.setItem(KEY, JSON.stringify(keep)); } catch (e) {}
      document.querySelectorAll(".price").forEach(function (el) { renderPrice(el, false); });   // le prix affiché suit tout de suite
    }).catch(function () {});
  })();
  var PRICE_ORDER = ["IDR", "AUD", "USD", "EUR", "CNY"], priceIdx = 0;
  function formatPrice(idr, cur, lang) {
    var v = cur === "IDR" ? idr : Math.round(idr / PRICE_RATES[cur]);
    var n = new Intl.NumberFormat(lang === "fr" ? "fr-FR" : "id-ID", { maximumFractionDigits: 0 }).format(v);   // 800.000 (800 000 en français)
    return lang === "fr" ? n + "\u00a0" + cur : cur + "\u00a0" + n;
  }
  // écrit un .price (préfixe + prix dans la monnaie du moment + suffixe) lettre par lettre ; animate : les anciennes lettres montent et s'effacent
  // une à une pendant que les nouvelles arrivent du dessous, une à une ; la largeur suit en douceur
  var PRICE_STAGGER = 24, PRICE_DUR = 750;   // ms entre deux lettres, durée d'une lettre (CSS : .pc)
  function priceText(el) {
    return (el.dataset.prefix || "") + formatPrice(+el.dataset.price, PRICE_ORDER[priceIdx], document.documentElement.lang || "en") + (el.dataset.suffix || "");
  }
  function priceLetters(txt) {
    var box = document.createElement("span");
    box.className = "price-in";
    box.dataset.txt = txt;
    Array.from(txt).forEach(function (ch, i) {
      var c = document.createElement("span");
      c.className = "pc";
      c.textContent = ch === " " ? "\u00a0" : ch;
      c.style.setProperty("--i", i);
      box.appendChild(c);
    });
    return box;
  }
  function renderPrice(el, animate) {
    var txt = priceText(el), cur = el.querySelector(".price-in:not(.is-out)");
    if (cur && cur.dataset.txt === txt) return;
    var nu = priceLetters(txt);
    el.setAttribute("aria-label", txt);
    if (!animate || reduceMotion || !cur) { el.textContent = ""; el.appendChild(nu); el.style.width = ""; return; }
    el.querySelectorAll(".price-in.is-out").forEach(function (o) { o.remove(); });
    el.style.width = el.getBoundingClientRect().width + "px";
    nu.classList.add("is-in");
    el.appendChild(nu);
    var w = nu.getBoundingClientRect().width;
    void el.offsetWidth;
    cur.classList.add("is-out");
    nu.classList.remove("is-in");
    el.style.width = w + "px";
    var n = Math.max(txt.length, cur.dataset.txt.length);
    clearTimeout(el._t);
    el._t = setTimeout(function () { cur.remove(); el.style.width = ""; }, PRICE_DUR + n * PRICE_STAGGER + 50);
  }
  // défilement des monnaies : toutes les 4,2 s ; restartPrices() repart des roupies (changement de dates)
  var priceTimer = 0;
  function tickPrices() {
    priceIdx = (priceIdx + 1) % PRICE_ORDER.length;
    document.querySelectorAll(".price").forEach(function (el) { renderPrice(el, true); });
  }
  // le défilement ne tourne que pendant qu'un prix est à l'écran ; à chaque arrivée sur un prix, il repart des roupies
  var pricesSeen = 0;
  function holdPrices() {
    if (!priceTimer && priceIdx === 0) return;
    clearInterval(priceTimer); priceTimer = 0;
    if (priceIdx !== 0) { priceIdx = 0; document.querySelectorAll(".price").forEach(function (el) { renderPrice(el, true); }); }
  }
  function restartPrices() {
    clearInterval(priceTimer);
    priceIdx = 0;
    if (pricesSeen) priceTimer = setInterval(tickPrices, 4200);
  }


  // ce que la page en cours a mis en place (écouteurs, minuteries…), défait avant d'afficher la suivante
  var cleanups = [];
  function on(target, type, fn, opts) {
    target.addEventListener(type, fn, opts);
    cleanups.push(function () { target.removeEventListener(type, fn, opts); });
  }
  function every(fn, ms) {
    var id = setInterval(fn, ms);
    cleanups.push(function () { clearInterval(id); });
  }
  function teardown() {
    cleanups.forEach(function (f) { try { f(); } catch (e) { /* rien */ } });
    cleanups = [];
  }

  /* =================== ÉLÉMENTS FIXES : une seule fois =================== */

  /* --- date et heure dans la barre du bas --- */
  var narrow = window.matchMedia("(max-width: 400px)");   // petit téléphone : sans le jour de la semaine, la date tient à côté du lieu
  function tick() {
    var now = new Date();
    var format = { year: "numeric", month: "long", day: "numeric", timeZone: "Asia/Makassar" };   // date et heure de Bali (WITA), où que soit le visiteur (20/12)
    if (!narrow.matches) format.weekday = "long";
    document.querySelectorAll("[data-date]").forEach(function (el) {
      el.textContent = now.toLocaleDateString(({ fr: "fr-FR", id: "id-ID" })[document.documentElement.lang] || "en-US", format);
    });
    document.querySelectorAll("[data-time]").forEach(function (el) {
      el.textContent = "Bali " + now.toLocaleTimeString("en-GB", { hour12: false, timeZone: "Asia/Makassar" });   // « Bali » devant l'heure (Florian, 20/12)
    });
  }
  tick();
  setInterval(tick, 1000);

  /* --- smooth scroll (à la façon de Lenis, sans bibliothèque) ---
     la page garde son scroll natif (sticky, parallaxe et bandes continuent de marcher) ;
     la molette et le trackpad sont lissés : la page rejoint sa cible petit à petit.
     Pas sur écran tactile ni si l'on a demandé moins d'animations. Réglages : panneau dialkit.js */
  window.RUMAH_SCROLL_DEFAULTS = { lerp: 0.06, wheel: 1.15 };   // réglés au dialkit le 18/12 (avant : 0.15 et 1.45)
  try { var savedScroll = JSON.parse(localStorage.getItem("rumah-scroll-dialkit") || "null"); } catch (e) { savedScroll = null; }
  window.RUMAH_SCROLL_PARAMS = Object.assign({}, window.RUMAH_SCROLL_DEFAULTS, savedScroll || {});
  var smooth = (function () {
    var SP = window.RUMAH_SCROLL_PARAMS;
    var fine = window.matchMedia("(hover: hover) and (pointer: fine)").matches;
    var api = { enabled: !reduceMotion && fine, to: null, stop: function () {}, sync: function () {} };
    var root = document.documentElement;
    if (!api.enabled) {
      api.to = function (y) { window.scrollTo({ top: y, behavior: reduceMotion ? "auto" : "smooth" }); };
      return api;
    }
    root.style.scrollBehavior = "auto";       // le lissage est fait ici : pas de double animation
    var target = window.scrollY, current = target, raf = null, last = 0, mine = -1;
    var max = function () { return root.scrollHeight - window.innerHeight; };
    var clamp = function (y) { return Math.max(0, Math.min(max(), y)); };
    function loop(now) {
      raf = null;
      var dt = last ? Math.min((now - last) / 1000, 0.05) : 1 / 60; last = now;
      var k = 1 - Math.pow(1 - Math.min(Math.max(SP.lerp, 0.01), 1), dt * 60);   // même douceur quelle que soit la fréquence de l'écran
      current += (target - current) * k;
      if (Math.abs(target - current) < 0.5) current = target;
      mine = Math.round(current);
      window.scrollTo(0, current);
      if (current !== target) raf = requestAnimationFrame(loop); else last = 0;
    }
    function start() { if (!raf) raf = requestAnimationFrame(loop); }
    api.stop = function () { if (raf) cancelAnimationFrame(raf); raf = null; last = 0; target = current = window.scrollY; };
    api.sync = api.stop;
    api.to = function (y) { target = clamp(y); current = window.scrollY; start(); };
    // un élément qui défile lui-même (panneau de réglages…) garde sa molette
    function scrollableParent(el, dy) {
      for (; el && el.nodeType === 1 && el !== document.body && el !== root; el = el.parentElement) {
        var st = getComputedStyle(el);
        if (!/(auto|scroll)/.test(st.overflowY) || el.scrollHeight <= el.clientHeight) continue;
        if (dy > 0 ? el.scrollTop + el.clientHeight < el.scrollHeight - 1 : el.scrollTop > 0) return true;
      }
      return false;
    }
    window.addEventListener("wheel", function (e) {
      if (e.ctrlKey || e.defaultPrevented) return;                                   // zoom au trackpad
      var dy = e.deltaY * (e.deltaMode === 1 ? 40 : e.deltaMode === 2 ? window.innerHeight : 1);
      if (!dy || Math.abs(e.deltaX) > Math.abs(e.deltaY)) return;                    // défilement horizontal : natif
      if (scrollableParent(e.target, dy)) return;
      e.preventDefault();
      if (root.classList.contains("is-map-immersive")) return;   // carte en plein écran : la page ne bouge pas (seule la colonne défile)
      if (!raf) current = window.scrollY;
      target = clamp(target + dy * SP.wheel);
      start();
    }, { passive: false });
    // scroll venu d'ailleurs (clavier, barre de défilement, changement de page) : on se recale dessus
    window.addEventListener("scroll", function () {
      if (Math.abs(window.scrollY - mine) > 2) { if (raf) cancelAnimationFrame(raf); raf = null; last = 0; target = current = window.scrollY; }
    }, { passive: true });
    window.addEventListener("resize", function () { target = clamp(target); });
    return api;
  })();
  window.RumahSmooth = smooth;

  /* =================== LECTEUR VIDÉO PLEIN ÉCRAN =================== */
  /* la carte vidéo (bouton [data-player-src]) ouvre un layer plein écran, d'après le lecteur d'ashfall.studio :
     mouvement, tailles et commandes dans style.css (.player) ; ici, l'ouverture, les commandes et la croix
     en haut à droite. Le layer reste en place d'une page à l'autre, comme la carte. */
  (function () {
    var root = document.documentElement;
    var LABELS = {
      fr: { close: "Fermer la vidéo", play: "Lecture", pause: "Pause", seek: "Position dans la vidéo", full: "Plein écran", mute: "Couper le son", unmute: "Remettre le son" },
      id: { close: "Tutup video", play: "Putar", pause: "Jeda", seek: "Posisi dalam video", full: "Layar penuh", mute: "Matikan suara", unmute: "Nyalakan suara" },
      en: { close: "Close the video", play: "Play", pause: "Pause", seek: "Position in the video", full: "Full screen", mute: "Mute", unmute: "Unmute" }
    };
    var T = LABELS[root.lang] || LABELS.en;
    var player = document.createElement("div");
    player.className = "player";
    player.setAttribute("role", "dialog");
    player.setAttribute("aria-modal", "true");
    player.tabIndex = -1;   // reçoit le focus à l'ouverture, le temps que les commandes apparaissent
    player.innerHTML =
      '<button type="button" class="player-close" tabindex="-1" aria-hidden="true"></button>' +   // toute la zone hors vidéo : un clic ferme
      '<button type="button" class="player-x" aria-label="' + T.close + '"><svg viewBox="0 0 10 10" aria-hidden="true"><path d="M1 1l8 8M9 1L1 9"/></svg></button>' +
      '<div class="player-body">' +
        '<div class="player-frame"><video class="player-video" playsinline preload="metadata"></video>' +
          '<button type="button" class="player-start">' + T.play + '</button></div>' +   // la vidéo ne part qu'avec ce bouton
        '<div class="player-ui">' +
          '<button type="button" class="player-play" aria-label="' + T.play + '">' +
            '<svg class="icon-play" viewBox="0 0 6 7" aria-hidden="true"><path d="M0 0l6 3.5L0 7z"/></svg>' +
            '<svg class="icon-pause" viewBox="0 0 6 7" aria-hidden="true"><path d="M0 0h2v7H0zM4 0h2v7H4z"/></svg></button>' +
          '<div class="player-progress"><div class="player-progress-fill"></div>' +
            '<input class="player-seek" type="range" min="0" max="1" step="any" value="0" aria-label="' + T.seek + '"></div>' +
          '<button type="button" class="player-fullscreen" aria-label="' + T.full + '">' +
            '<svg viewBox="0 0 13 12" aria-hidden="true"><path d="M0 0h4v1H1v3H0zM9 0h4v4h-1V1H9zM12 8h1v4H9v-1h3zM0 8h1v3h3v1H0z"/></svg></button>' +
          '<button type="button" class="player-sound" aria-label="' + T.mute + '">' +
            '<svg class="icon-sound" viewBox="0 0 15 12" aria-hidden="true"><path d="M0 7h1.5v5H0zM4.5 2h1.5v10H4.5zM9 5h1.5v7H9zM13.5 0H15v12h-1.5z"/></svg>' +
            '<svg class="icon-muted" viewBox="0 0 15 12" aria-hidden="true"><path d="M0 10.5h1.5V12H0zM4.5 10.5h1.5V12H4.5zM9 10.5h1.5V12H9zM13.5 10.5H15V12h-1.5z"/></svg></button>' +
        '</div>' +
      '</div>';
    document.body.appendChild(player);

    var video = player.querySelector(".player-video");
    var closeBtn = player.querySelector(".player-close");
    var playBtn = player.querySelector(".player-play");
    var startBtn = player.querySelector(".player-start");
    var seek = player.querySelector(".player-seek");
    var fill = player.querySelector(".player-progress-fill");
    var fullBtn = player.querySelector(".player-fullscreen");
    var soundBtn = player.querySelector(".player-sound");
    var opener = null, closing = false, progressRaf = null;

    function isOpen() { return player.classList.contains("is-open"); }
    // durées du lecteur (tokens.css, réglables au dialkit), en millisecondes
    function cssMs(name) { var v = getComputedStyle(root).getPropertyValue(name).trim(); return /ms$/.test(v) ? parseFloat(v) : (parseFloat(v) || 0) * 1000; }
    // quand les commandes apparaissent, le focus passe du layer au bouton lecture
    function focusPlay() { if (isOpen() && !closing && document.activeElement === player) (player.classList.contains("is-started") ? playBtn : startBtn).focus({ preventScroll: true }); }
    player.querySelector(".player-ui").addEventListener("transitionend", function (e) { if (e.propertyName === "visibility") focusPlay(); });
    function showProgress() {
      var d = video.duration || 0, t = video.currentTime || 0;
      fill.style.setProperty("--progress", d ? t / d : 0);
      if (d && document.activeElement !== seek) { seek.max = d; seek.value = t; }
    }
    function loop() { showProgress(); progressRaf = video.paused ? null : requestAnimationFrame(loop); }
    function play() {
      var p = video.play();
      if (p && p.catch) p.catch(function () { video.muted = true; syncSound(); video.play().catch(function () {}); });   // lecture refusée avec le son : sans le son
    }
    function syncSound() {
      player.classList.toggle("is-muted", video.muted);
      soundBtn.setAttribute("aria-label", video.muted ? T.unmute : T.mute);
    }

    function open(card) {
      if (isOpen()) return;
      opener = card;
      var base = card.getAttribute("data-player-src");
      if (video.getAttribute("data-src") !== base) {
        video.setAttribute("data-src", base);
        video.innerHTML = /\.mp4$/.test(base) ? '<source src="' + base + '" type="video/mp4">'   // un seul fichier (le film en HD)
          : '<source src="' + base + '.webm" type=\'video/webm; codecs="vp9"\'><source src="' + base + '.mp4" type="video/mp4">';   // codec précisé : un iPhone qui ne lit pas le VP9 prend le mp4
        video.load();
      } else {
        video.currentTime = 0;
      }
      var title = card.querySelector(".video-card-title");
      player.setAttribute("aria-label", title ? title.firstChild.textContent.trim() : (card.getAttribute("data-player-title") || "Video"));
      smooth.stop();
      root.classList.add("player-lock");
      player.classList.add("is-open");
      player.focus({ preventScroll: true });
      if (reduceMotion) focusPlay(); else setTimeout(focusPlay, cssMs("--delay-player-ui") + 700);   // d'ordinaire, focusPlay vient de transitionend (plus bas)
      player.classList.remove("is-started");
      video.muted = false; syncSound();   // pas de lecture : elle part avec le bouton Play au centre
    }
    function close() {
      if (!isOpen() || closing) return;
      closing = true;
      player.classList.add("is-closing");
      video.pause();
      if (document.fullscreenElement) document.exitFullscreen().catch(function () {});
      var finished = false;
      var done = function () {
        if (finished) return; finished = true;
        player.classList.remove("is-open", "is-closing");
        root.classList.remove("player-lock");
        closing = false;
        if (opener && document.contains(opener)) opener.focus({ preventScroll: true });
      };
      if (reduceMotion) { done(); return; }
      player.addEventListener("transitionend", function end(e) {
        if (e.target === player && e.propertyName === "transform") { player.removeEventListener("transitionend", end); done(); }
      });
      setTimeout(done, cssMs("--delay-player-close") + cssMs("--duration-player-out") + 300);   // filet si transitionend ne vient pas
    }

    document.addEventListener("click", function (e) {
      var card = e.target.closest && e.target.closest("[data-player-src]");
      if (!card) return;
      e.preventDefault();
      open(card);
    });
    closeBtn.addEventListener("click", close);
    player.querySelector(".player-x").addEventListener("click", close);
    video.addEventListener("click", function () { if (video.paused) play(); else video.pause(); });   // un clic n'importe où sur la vidéo la lance aussi
    startBtn.addEventListener("click", function () { play(); playBtn.focus({ preventScroll: true }); });
    playBtn.addEventListener("click", function () { if (video.paused) play(); else video.pause(); });
    video.addEventListener("play", function () {
      player.classList.add("is-playing", "is-started"); playBtn.setAttribute("aria-label", T.pause);
      if (!progressRaf) progressRaf = requestAnimationFrame(loop);
    });
    video.addEventListener("pause", function () { player.classList.remove("is-playing"); playBtn.setAttribute("aria-label", T.play); showProgress(); });
    video.addEventListener("ended", function () { player.classList.remove("is-playing", "is-started"); playBtn.setAttribute("aria-label", T.play); });
    video.addEventListener("loadedmetadata", showProgress);
    video.addEventListener("timeupdate", function () { if (video.paused) showProgress(); });
    seek.addEventListener("input", function () { video.currentTime = parseFloat(seek.value) || 0; fill.style.setProperty("--progress", video.duration ? video.currentTime / video.duration : 0); });
    soundBtn.addEventListener("click", function () { video.muted = !video.muted; syncSound(); });
    fullBtn.addEventListener("click", function () { toggleFull(player.querySelector(".player-body"), video); });

    // le layer garde la molette et le doigt : la page derrière ne défile pas
    player.addEventListener("wheel", function (e) { e.preventDefault(); }, { passive: false });
    player.addEventListener("touchmove", function (e) { if (e.target !== seek) e.preventDefault(); }, { passive: false });
    document.addEventListener("keydown", function (e) {
      if (!isOpen() || closing) return;
      if (e.key === "Escape") { e.preventDefault(); close(); return; }
      if (e.key === " " && e.target === video) { e.preventDefault(); playBtn.click(); }
      if (e.key !== "Tab") return;   // le clavier reste dans le lecteur
      var items = [playBtn, seek, fullBtn, soundBtn, player.querySelector(".player-x")];
      if (!player.classList.contains("is-started")) items.unshift(startBtn);
      var i = items.indexOf(document.activeElement);
      var next = e.shiftKey ? (i <= 0 ? items.length - 1 : i - 1) : (i === -1 || i === items.length - 1 ? 0 : i + 1);
      e.preventDefault(); items[next].focus();
    });


    /* plein écran des lecteurs (18/12) : on met en plein écran le lecteur entier (vidéo + nos commandes), pas la vidéo seule,
       pour garder nos commandes au lieu de celles du navigateur ; un 2e clic en sort. iPhone : seule la vidéo peut passer en plein écran */
    function toggleFull(box, v) {
      if (document.fullscreenElement === box) { document.exitFullscreen().catch(function () {}); return; }
      if (box.requestFullscreen) box.requestFullscreen().catch(function () {});
      else if (box.webkitRequestFullscreen) box.webkitRequestFullscreen();
      else if (v.webkitEnterFullscreen) v.webkitEnterFullscreen();
    }

    /* lecteur intégré ([data-inline-player], page Villas) : mêmes commandes que le layer, mais dans la page.
       Écoute sur le document : marche aussi après un changement de page sans rechargement */
    function inlineBox(el) { return el && el.closest ? el.closest("[data-inline-player]") : null; }
    function inlineSync(box) {
      var v = box.querySelector("video"), s = box.querySelector(".player-seek"), d = v.duration || 0, t = v.currentTime || 0;
      box.querySelector(".player-progress-fill").style.setProperty("--progress", d ? t / d : 0);
      if (d && document.activeElement !== s) { s.max = d; s.value = t; }
    }
    function inlineTick(box) { inlineSync(box); if (!box.querySelector("video").paused) requestAnimationFrame(function () { inlineTick(box); }); }
    document.addEventListener("click", function (e) {
      var box = inlineBox(e.target);
      if (!box) return;
      var v = box.querySelector("video");
      if (e.target === v || e.target.closest(".villa-film-start, .player-play")) {
        if (v.paused) { box.classList.add("is-started"); v.play().catch(function () {}); } else v.pause();
      } else if (e.target.closest(".player-fullscreen")) {
        toggleFull(box, v);
      } else if (e.target.closest(".player-sound")) {
        v.muted = !v.muted;
      }
    });
    document.addEventListener("input", function (e) {
      var box = inlineBox(e.target);
      if (!box || !e.target.classList.contains("player-seek")) return;
      box.querySelector("video").currentTime = parseFloat(e.target.value) || 0;
      inlineSync(box);
    });
    ["play", "pause", "ended", "loadedmetadata", "timeupdate", "volumechange"].forEach(function (type) {
      document.addEventListener(type, function (e) {   // ces événements ne remontent pas : écoute en capture
        var box = inlineBox(e.target), v = e.target;
        if (!box || v.tagName !== "VIDEO") return;
        box.classList.toggle("is-playing", !v.paused);
        box.classList.toggle("is-muted", v.muted);
        // en lecture : la ligne du lecteur est visible ; en pause (ou à la fin), elle s'efface et le bouton « Play » revient sur l'image arrêtée (18/12)
        if (type === "play") box.classList.add("is-started");
        if (type === "pause" || type === "ended") {
          box.classList.remove("is-started");
          if (box.querySelector(".player-ui").contains(document.activeElement)) box.querySelector(".villa-film-start").focus({ preventScroll: true });   // le focus ne reste pas sur un bouton caché
        }
        box.querySelector(".player-play").setAttribute("aria-label", v.paused ? T.play : T.pause);
        box.querySelector(".player-sound").setAttribute("aria-label", v.muted ? T.unmute : T.mute);
        if (type === "play") inlineTick(box); else inlineSync(box);
      }, true);
    });
  })();

  /* --- ancres dans la page (catégories de la FAQ…) : on y glisse --- */
  document.addEventListener("click", function (e) {
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    var a = e.target.closest('a[href*="#"]');
    if (!a || a.pathname !== location.pathname || !a.hash) return;
    var el = document.getElementById(decodeURIComponent(a.hash.slice(1)));
    if (!el) return;
    e.preventDefault();
    var offset = parseFloat(getComputedStyle(el).scrollMarginTop) || 0;
    smooth.to(el.getBoundingClientRect().top + window.scrollY - offset);
    history.replaceState(history.state, "", a.hash);
  });

  /* --- barre du bas : visible en haut de page, elle se retire dès qu'on défile,
         et revient quand on arrive au footer (son haut passe la moitié de l'écran) --- */
  document.querySelectorAll(".bottom-bar").forEach(function (bar) {
    var queued = false;
    var sync = function () {
      queued = false;
      var footer = document.querySelector(".site-footer");   // change à chaque page : on le cherche à chaque fois
      var fr = footer && footer.getBoundingClientRect();
      /* footer plus haut que l'écran (téléphone) : la barre ne revient qu'à la fin, sous le grand logo, pour ne pas passer sur les liens (19/12) */
      var atFooter = fr && (fr.height > window.innerHeight ? fr.bottom <= window.innerHeight + 2 : fr.top <= window.innerHeight / 2);
      var mapPage = document.body.classList.contains("page-map");   // page Carte (18/12) : la barre ne paraît qu'au footer (en haut, la carte prend la place)
      bar.classList.toggle("is-hidden", mapPage ? !atFooter : window.scrollY > 40 && !atFooter);
    };
    var queue = function () { if (!queued) { queued = true; requestAnimationFrame(sync); } };
    window.addEventListener("scroll", queue, { passive: true });
    window.addEventListener("resize", queue);
    sync();
  });

  /* --- menu et « Book now » : ils se retirent vers le haut quand on arrive au footer (même seuil que la barre du bas qui revient :
         le haut du footer passe la moitié de l'écran), et reviennent quand on remonte --- */
  (function () {
    var tops = document.querySelectorAll(".site-nav, .nav-book");
    if (!tops.length) return;
    var queued = false;
    var sync = function () {
      queued = false;
      var footer = document.querySelector(".site-footer");   // change à chaque page : on le cherche à chaque fois
      var atFooter = !!footer && footer.getBoundingClientRect().top <= window.innerHeight / 2;
      Array.prototype.forEach.call(tops, function (el) { el.classList.toggle("is-retired", atFooter); });
    };
    var queue = function () { if (!queued) { queued = true; requestAnimationFrame(sync); } };
    window.addEventListener("scroll", queue, { passive: true });
    window.addEventListener("resize", queue);
    sync();
  })();

  /* --- carte vidéo (accueil, Villa) : elle s'efface quand le footer arrive à sa hauteur (ou, page Villas, le film intégré), et revient quand on remonte --- */
  document.querySelectorAll(".video-card").forEach(function (card) {
    var queued = false;
    var sync = function () {
      queued = false;
      var footer = document.querySelector(".site-footer");   // change à chaque page : on le cherche à chaque fois
      var c = card.getBoundingClientRect();
      var film = document.querySelector("[data-inline-player]");   // page Villas : le film intégré passe derrière la carte (même film) : elle s'efface
      var f = film ? film.getBoundingClientRect() : null;
      card.classList.toggle("is-away", (!!footer && footer.getBoundingClientRect().top <= c.bottom)   // le haut du footer atteint la carte
        || (!!f && f.top < c.bottom && f.bottom > c.top));
    };
    var queue = function () { if (!queued) { queued = true; requestAnimationFrame(sync); } };
    window.addEventListener("scroll", queue, { passive: true });
    window.addEventListener("resize", queue);
    sync();
  });

  /* --- menu : un fond glisse sous l'intitulé survolé, puis revient sur la page en cours --- */
  var navSetCurrent = function () {};
  document.querySelectorAll(".site-nav").forEach(function (nav) {
    var ind = document.createElement("span");
    ind.className = "nav-indicator";
    ind.setAttribute("aria-hidden", "true");
    nav.insertBefore(ind, nav.firstChild);
    nav.classList.add("has-indicator");
    var current = nav.querySelector('a[aria-current="page"]');
    // effet au survol (dialkit : data-nav-hover sur <html>) : la pastille ne suit la souris que pour « pastille » et « discrete »
    function pillHover() { var m = document.documentElement.getAttribute("data-nav-hover"); return !m || m === "pastille" || m === "discrete"; }   // sans attribut : « pastille », l'effet retenu
    function moveTo(link) {
      if (!link || !link.offsetWidth) { ind.style.opacity = "0"; return; }   // aussi « Book now » du menu, caché sur ordinateur (il a son propre fond)
      ind.style.left = link.offsetLeft + "px";
      ind.style.width = link.offsetWidth + "px";
      ind.style.opacity = "1";
    }
    function place() { // sans animation (chargement, redimensionnement)
      var t = ind.style.transition;
      ind.style.transition = "none";
      moveTo(current);
      void ind.offsetWidth;
      ind.style.transition = t;
    }
    nav.querySelectorAll("a").forEach(function (a) {
      a.addEventListener("mouseenter", function () { if (pillHover()) moveTo(a); });
      a.addEventListener("focus", function () { if (pillHover()) moveTo(a); });
    });
    nav.addEventListener("mouseleave", function () { moveTo(current); });
    nav.addEventListener("focusout", function () { moveTo(current); });
    place();
    window.addEventListener("resize", place);
    if (document.fonts) document.fonts.ready.then(place);
    // nouvelle page sans rechargement : le fond glisse jusqu'à son intitulé
    navSetCurrent = function (link) {
      nav.querySelectorAll("a").forEach(function (a) { a.removeAttribute("aria-current"); });
      if (link) link.setAttribute("aria-current", "page");
      current = link;
      if (!nav.matches(":hover")) moveTo(current);
    };
  });

  /* =================== CONTENU DE LA PAGE : à chaque page =================== */

  /* téléphone : un grand titre dont un mot seul dépasse la largeur est réduit juste assez (19/12) */
  function fitTitles() {
    var phone = window.matchMedia("(max-width: 810px)").matches;
    document.querySelectorAll("main .display").forEach(function (h) {
      h.style.fontSize = "";
      if (!phone && !h.classList.contains("display-spread")) return;   // titre étalé sur une ligne (Book now) : réduit aussi sur ordinateur s'il déborde
      var fs = parseFloat(getComputedStyle(h).fontSize), lines = h.querySelectorAll(".display-line"), n = 0;
      var over = function () { for (var i = 0; i < lines.length; i++) if (lines[i].scrollWidth > lines[i].clientWidth + 1) return true; return false; };
      while (n++ < 40 && over()) { fs *= 0.97; h.style.fontSize = fs + "px"; }
    });
  }
  window.addEventListener("resize", function () { fitTitles(); });

  function initPage() {
    fitTitles();
    if (document.fonts) document.fonts.ready.then(fitTitles);
    /* --- titres des héros (toutes les pages) : même arrivée que le logo de l'accueil, mot après mot et,
       dans chaque mot, lettre par lettre ; chaque lettre remonte dans son propre cadre (coupé en haut et en bas). En tête d'initPage :
       les vidéos du titre sont déplacées dans leur cadre avant que l'observateur des vidéos ne les prenne en charge --- */
    // tous les grands titres en VTC Carrie (.display) : le h1 du héros à l'ouverture de la page, les autres à leur arrivée à l'écran
    document.querySelectorAll("main .display").forEach(function (title) {
      if (!title.hasAttribute("aria-label")) title.setAttribute("aria-label", title.textContent.replace(/\s+/g, " ").trim());
      if (!title.classList.contains("hero-words")) {
        // le texte et les visuels (vidéo, photo) du titre, dans l'ordre de lecture : un visuel monte comme une lettre de plus
        var nodes = [], walker = document.createTreeWalker(title, NodeFilter.SHOW_ALL, {
          acceptNode: function (n) {
            if (n.nodeType === 3) return n.nodeValue.trim() ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_SKIP;
            if (n.nodeName === "VIDEO" || n.nodeName === "IMG") return NodeFilter.FILTER_ACCEPT;
            return n.nodeName === "SOURCE" ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_SKIP;
          }
        });
        while (walker.nextNode()) nodes.push(walker.currentNode);
        var word = 0, letter = 0, total = 0;
        nodes.forEach(function (n) { total += n.nodeType === 1 ? 1 : n.nodeValue.replace(/\s+/g, "").length; });
        var step = Math.min(0.045, 1.2 / total), wstep = Math.min(0.12, step * 2.7);   // un long titre ne traîne pas
        nodes.forEach(function (node) {
          if (node.nodeType === 1) {
            var box = document.createElement("span"), inner = document.createElement("span");
            box.className = "hw-char hw-media";
            inner.style.setProperty("--d", (word * wstep + letter * step).toFixed(3) + "s");
            node.parentNode.insertBefore(box, node);
            inner.appendChild(node); box.appendChild(inner);
            word++; letter++;
            return;
          }
          var frag = document.createDocumentFragment();
          node.nodeValue.split(/(\s+)/).forEach(function (part) {
            if (!part) return;
            if (/^\s+$/.test(part)) { frag.appendChild(document.createTextNode(part)); return; }
            var w = document.createElement("span");
            w.className = "hw-word";
            Array.from(part).forEach(function (ch) {
              var c = document.createElement("span"), i = document.createElement("span");
              c.className = "hw-char";
              i.textContent = ch;
              i.style.setProperty("--d", (word * wstep + letter * step).toFixed(3) + "s");
              c.appendChild(i); w.appendChild(c); letter++;
            });
            frag.appendChild(w); word++;
          });
          node.parentNode.replaceChild(frag, node);
        });
        title.classList.add("hero-words");
      }
      title.classList.remove("is-in");
      if (title.tagName !== "H1" && "IntersectionObserver" in window) {
        var seen = new IntersectionObserver(function (entries) {
          if (entries[0].isIntersecting) { title.classList.add("is-in"); seen.disconnect(); }
        }, { threshold: 0.3 });
        seen.observe(title);
        cleanups.push(function () { seen.disconnect(); });
        return;
      }
      var t;
      afterIntro(function () { t = setTimeout(function () { title.classList.add("is-in"); }, 300); });
      cleanups.push(function () { clearTimeout(t); });
    });

    /* --- prix qui défile : roupies → dollars australiens → euros, lettre par lettre, sur tous les .price de la page.
       Une ligne [data-price-line] (« From IDR 500.000 per night. ») est animée en entier : son texte passe dans le .price (préfixe, suffixe) --- */
    if (document.querySelector(".price")) {
      document.querySelectorAll("[data-price-line]").forEach(function (line) {
        var pe = line.querySelector(".price"), before = "", after = "", seen = false;
        Array.prototype.slice.call(line.childNodes).forEach(function (n) { if (n === pe) seen = true; else if (seen) after += n.textContent; else before += n.textContent; });
        pe.dataset.prefix = before; pe.dataset.suffix = after;
        line.textContent = ""; line.appendChild(pe);
      });
      priceIdx = 0; pricesSeen = 0;
      document.querySelectorAll(".price").forEach(function (el) { renderPrice(el, false); });
      if ("IntersectionObserver" in window) {
        var shown = new Set();
        var priceObs = new IntersectionObserver(function (entries) {
          entries.forEach(function (e) { if (e.isIntersecting) shown.add(e.target); else shown.delete(e.target); });
          var was = pricesSeen; pricesSeen = shown.size;
          if (pricesSeen && !was) {   // on arrive sur un prix : il est en roupies, puis les monnaies défilent
            restartPrices();
            document.querySelectorAll(".price").forEach(function (el) { renderPrice(el, false); });
          } else if (!pricesSeen && was) clearInterval(priceTimer);
        }, { threshold: 1 });
        document.querySelectorAll(".price").forEach(function (el) { priceObs.observe(el); });
        cleanups.push(function () { priceObs.disconnect(); });
      } else { pricesSeen = 1; restartPrices(); }
      cleanups.push(function () { clearInterval(priceTimer); pricesSeen = 0; });
    }

    /* --- module de réservation (page Villas et pages des maisons) : calendrier façon Airbnb (arrivée puis départ), 1 ou 2 adultes.
       Pas de moteur de réservation : le bouton ouvre WhatsApp (action du formulaire) avec la demande déjà écrite --- */
    document.querySelectorAll("[data-booking]").forEach(function (form) {
      var lang = document.documentElement.lang || "en";
      var locale = ({ fr: "fr-FR", id: "id-ID" })[lang] || "en-GB";
      var W = ({
        fr: { add: "Choisir une date", pick: "Choisissez vos dates", night: ["nuit", "nuits"], adult: ["adulte", "adultes"],
              missing: "Choisissez d'abord vos dates d'arrivée et de départ.",
              msg: ["Bonjour, avez-vous des disponibilités à Rumah Kasih ?", "Arrivée", "Départ", "Voyageurs", "Code promo"], villa: "Villa", sep: " : " },
        id: { add: "Pilih tanggal", pick: "Pilih tanggal Anda", night: ["malam", "malam"], adult: ["dewasa", "dewasa"],
              missing: "Pilih dulu tanggal check-in dan check-out Anda.",
              msg: ["Halo, apakah Rumah Kasih tersedia?", "Check-in", "Check-out", "Tamu", "Kode promo"], villa: "Vila", sep: ": " }
      })[lang] || { add: "Add a date", pick: "Select your dates", night: ["night", "nights"], adult: ["adult", "adults"],
              missing: "Choose your check-in and check-out dates first.",
              msg: ["Hello, is Rumah Kasih available?", "Check-in", "Check-out", "Guests", "Promo code"], villa: "Villa", sep: ": " };
      var firstDay = lang === "en" ? 0 : 1;   // la semaine commence le dimanche en anglais, le lundi en français et en indonésien
      var status = form.parentNode.querySelector("[data-booking-status]");
      var cal = form.querySelector(".booking-calendar"), months = cal.querySelector("[data-booking-months]");
      var openers = Array.prototype.slice.call(form.querySelectorAll("[data-booking-open]"));
      var prev = cal.querySelector('[data-booking-month="-1"]'), next = cal.querySelector('[data-booking-month="1"]');
      var t0 = new Date(), today = new Date(t0.getFullYear(), t0.getMonth(), t0.getDate());
      var start = null, end = null, hover = null, step = "in";
      var view = new Date(today.getFullYear(), today.getMonth(), 1);
      function day(d) { return new Date(d.getFullYear(), d.getMonth(), d.getDate()); }
      function same(a, b) { return a && b && a.getTime() === b.getTime(); }
      function iso(d) { return d.getFullYear() + "-" + ("0" + (d.getMonth() + 1)).slice(-2) + "-" + ("0" + d.getDate()).slice(-2); }
      function nice(d) { return d.toLocaleDateString(locale, { weekday: "short", day: "numeric", month: "short", year: "numeric" }); }
      function short(d) { return d.toLocaleDateString(locale, { day: "numeric", month: "short", year: "numeric" }); }   // dans les cases, sans le jour de la semaine
      function nights() { return Math.round((end - start) / 864e5); }
      function guests() { var n = +form.elements.guests.value; return n + " " + W.adult[n > 1 ? 1 : 0]; }
      function paint() {
        [["in", start], ["out", end]].forEach(function (x) {
          var show = form.querySelector('[data-booking-show="' + x[0] + '"]');
          show.textContent = x[1] ? short(x[1]) : W.add;
          show.classList.toggle("is-empty", !x[1]);
          if (x[1]) show.closest(".booking-field").classList.remove("is-missing");
        });
        form.elements.checkin.value = start ? iso(start) : "";
        form.elements.checkout.value = end ? iso(end) : "";
        cal.querySelector("[data-booking-nights]").textContent = start && end
          ? nights() + " " + W.night[nights() > 1 ? 1 : 0] + " · " + start.toLocaleDateString(locale, { day: "numeric", month: "short" }) + " – " + end.toLocaleDateString(locale, { day: "numeric", month: "short", year: "numeric" })
          : W.pick;
        openers.forEach(function (b) { b.setAttribute("aria-expanded", !cal.hidden && b.dataset.bookingOpen === step ? "true" : "false"); });
        totalLine();
      }
      // la mention du prix sous le module (accueil, Villas) : « From IDR 500.000 per night. » devient le total du séjour
      // (prix par nuit × nombre de nuits, « IDR 3.200.000 for 4 nights. ») ; à chaque changement de dates, la phrase repart des roupies
      var wrap = form.closest(".booking-wrap"), after = wrap && wrap.nextElementSibling;   // pas « next » : c'est le bouton du mois suivant
      var linePrice = (wrap && wrap.querySelector("[data-price-line] .price")) || (after && after.querySelector("[data-price-line] .price"));   // dans le module (Villas, Book now) ou juste dessous (accueil, pages Rumah)
      var base = linePrice ? { price: linePrice.dataset.price, prefix: linePrice.dataset.prefix || "", suffix: linePrice.dataset.suffix || "" } : null;
      var TOTAL = ({ fr: " pour {n}.", id: " untuk {n}." })[lang] || " for {n}.";
      var shownTotal = "";
      function totalLine() {
        if (!linePrice) return;
        var n = start && end ? nights() : 0, two = +form.elements.guests.value > 1;
        var perNight = Math.round(+base.price * (two ? 1.1 : 1));   // 2 adultes : 10 % de plus
        var key = (n ? iso(start) + iso(end) : "") + (two ? "+2" : "");
        if (key === shownTotal) return;
        shownTotal = key;
        if (n) { linePrice.dataset.price = perNight * n; linePrice.dataset.prefix = ""; linePrice.dataset.suffix = TOTAL.replace("{n}", n + " " + W.night[n > 1 ? 1 : 0]); }
        else { linePrice.dataset.price = perNight; linePrice.dataset.prefix = base.prefix; linePrice.dataset.suffix = base.suffix; }
        restartPrices();
        document.querySelectorAll(".price").forEach(function (el) { renderPrice(el, true); });
      }
      function month(first) {
        var box = document.createElement("div");
        var name = document.createElement("p");
        name.className = "booking-month-name";
        name.textContent = first.toLocaleDateString(locale, { month: "long", year: "numeric" });
        box.appendChild(name);
        var grid = document.createElement("div");
        grid.className = "booking-grid";
        grid.setAttribute("role", "grid");
        for (var k = 0; k < 7; k++) {   // initiales des jours (le 4 janvier 1970 est un dimanche)
          var dow = document.createElement("span");
          dow.className = "booking-dow";
          dow.setAttribute("aria-hidden", "true");
          dow.textContent = new Date(1970, 0, 4 + firstDay + k).toLocaleDateString(locale, { weekday: "short" }).replace(".", "").slice(0, 2);
          grid.appendChild(dow);
        }
        var lead = (first.getDay() - firstDay + 7) % 7;
        for (var e = 0; e < lead; e++) grid.appendChild(document.createElement("span"));
        var last = hover && step === "out" && start && !end && hover > start ? hover : end;
        for (var d = new Date(first); d.getMonth() === first.getMonth(); d.setDate(d.getDate() + 1)) {
          var cell = document.createElement("span"), b = document.createElement("button"), cur = day(d);
          cell.className = "booking-day";
          if (same(cur, today)) cell.classList.add("is-today");
          if (same(cur, start)) cell.classList.add("is-start");
          if (same(cur, last)) cell.classList.add("is-end");
          if (start && last && cur > start && cur < last) cell.classList.add("is-range");
          b.type = "button";
          b.textContent = cur.getDate();
          b.dataset.day = iso(cur);
          b.setAttribute("aria-label", cur.toLocaleDateString(locale, { weekday: "long", day: "numeric", month: "long", year: "numeric" }));
          if (same(cur, start) || same(cur, end)) b.setAttribute("aria-pressed", "true");
          b.disabled = cur < today || (step === "out" && start && !end && same(cur, start));
          cell.appendChild(b);
          grid.appendChild(cell);
        }
        box.appendChild(grid);
        return box;
      }
      function render(focusIso) {
        months.textContent = "";
        months.appendChild(month(view));
        months.appendChild(month(new Date(view.getFullYear(), view.getMonth() + 1, 1)));
        prev.disabled = view <= new Date(today.getFullYear(), today.getMonth(), 1);
        paint();
        if (focusIso) { var f = months.querySelector('[data-day="' + focusIso + '"]'); if (f && !f.disabled) f.focus(); }
      }
      function open(which) {
        step = which;
        var target = (which === "out" && (end || start)) || start;
        if (target) view = new Date(target.getFullYear(), target.getMonth() - (which === "out" && end && !matchMedia("(max-width: 699px)").matches ? 1 : 0), 1);
        if (view < new Date(today.getFullYear(), today.getMonth(), 1)) view = new Date(today.getFullYear(), today.getMonth(), 1);
        cal.hidden = false;
        document.body.classList.add("is-calendar-open");   // la petite vidéo fixée en bas s'efface pendant ce temps (style.css)
        render();
        place();
      }
      /* écran assez haut : le calendrier s'ouvre sous le module ; sinon il remonte au centre de l'écran, par-dessus le module,
         pour être entier (Florian, 20/12) */
      function place() {
        cal.style.translate = "";
        if (cal.hidden) return;
        var r = cal.getBoundingClientRect(), m = 16;
        if (r.bottom <= window.innerHeight - m) return;
        var top = Math.max(m, (window.innerHeight - r.height) / 2);
        cal.style.translate = "0 " + Math.round(top - r.top) + "px";
      }
      on(window, "resize", place);
      function close(back) {
        cal.style.translate = "";
        cal.hidden = true;
        document.body.classList.remove("is-calendar-open");
        hover = null;
        paint();
        if (back) (openers.filter(function (b) { return b.dataset.bookingOpen === step; })[0] || openers[0]).focus();
      }
      openers.forEach(function (b) {
        on(b, "click", function () {
          if (!cal.hidden && step === b.dataset.bookingOpen) close(false);
          else open(b.dataset.bookingOpen === "out" && !start ? "in" : b.dataset.bookingOpen);
        });
      });
      on(prev, "click", function () { view = new Date(view.getFullYear(), view.getMonth() - 1, 1); render(); });
      on(next, "click", function () { view = new Date(view.getFullYear(), view.getMonth() + 1, 1); render(); });
      on(months, "click", function (e) {
        var b = e.target.closest("button[data-day]");
        if (!b || b.disabled) return;
        var p = b.dataset.day.split("-"), d = new Date(+p[0], p[1] - 1, +p[2]);
        // comme sur Airbnb : la première date est l'arrivée, la suivante le départ ; une date avant l'arrivée recommence
        if (step === "in" && end && d < end) { start = d; render(); close(true); }   // on change l'arrivée, le départ reste
        else if (step === "in" || !start || d <= start || end) { start = d; end = null; step = "out"; render(b.dataset.day); }
        else { end = d; hover = null; render(); close(true); }
      });
      on(months, "pointerover", function (e) {
        var b = e.target.closest("button[data-day]");
        if (step !== "out" || !start || end || !b) return;
        var p = b.dataset.day.split("-"), d = new Date(+p[0], p[1] - 1, +p[2]);
        if (!same(d, hover)) { hover = d; months.querySelectorAll(".booking-day").forEach(function (cell) {
          var bd = cell.firstChild.dataset.day; cell.classList.toggle("is-end", bd === iso(hover) && hover > start);
          cell.classList.toggle("is-range", hover > start && bd > iso(start) && bd < iso(hover));
        }); }
      });
      on(months, "keydown", function (e) {   // flèches : jour par jour, semaine par semaine
        var b = e.target.closest("button[data-day]");
        var move = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 }[e.key];
        if (!b || !move) return;
        e.preventDefault();
        var p = b.dataset.day.split("-"), d = new Date(+p[0], p[1] - 1, +p[2] + move);
        if (d < today) return;
        var lastShown = new Date(view.getFullYear(), view.getMonth() + 2, 0);
        if (d > lastShown || d < view) view = new Date(d.getFullYear(), d.getMonth() - (d > lastShown ? 1 : 0), 1);
        render(iso(d));
      });
      on(cal.querySelector("[data-booking-clear]"), "click", function () { start = end = hover = null; step = "in"; render(); });
      on(cal.querySelector("[data-booking-close]"), "click", function () { close(true); });
      on(document, "pointerdown", function (e) { if (!cal.hidden && !e.target.closest(".booking-dates")) close(false); });
      on(form, "keydown", function (e) { if (e.key === "Escape" && !cal.hidden) { e.stopPropagation(); close(true); } });   // Échap ferme le calendrier, pas ce qui l'entoure
      // voyageurs : menu déroulant (1 ou 2 adultes), au clavier avec les flèches, Entrée et Échap
      var gToggle = form.querySelector(".booking-guests-toggle"), gMenu = form.querySelector(".booking-menu");
      var gOptions = Array.prototype.slice.call(gMenu.querySelectorAll("[role=option]"));
      function menu(openIt, focusIt) {
        gMenu.hidden = !openIt;
        gToggle.setAttribute("aria-expanded", openIt ? "true" : "false");
        if (openIt) { if (!cal.hidden) close(false); (gMenu.querySelector('[aria-selected="true"]') || gOptions[0]).focus(); }
        else if (focusIt) gToggle.focus();
      }
      function choose(li) {
        form.elements.guests.value = li.dataset.value;
        gOptions.forEach(function (o) { o.setAttribute("aria-selected", o === li ? "true" : "false"); });
        form.querySelector('[data-booking-show="guests"]').innerHTML = li.innerHTML;   // « 2 adults +10% » : le supplément reste visible dans la case
        menu(false, true);
        totalLine();   // 2 adultes : +10 % sur le prix
      }
      on(gToggle, "click", function () { menu(gMenu.hidden); });
      // dès qu'on touche au module (dates, voyageurs), le prix arrête de défiler et revient aux roupies ;
      // il ne repart qu'au changement de dates ou de voyageurs (totalLine)
      on(form, "pointerdown", function () { holdPrices(); });
      on(form, "focusin", function () { holdPrices(); });
      on(gToggle, "keydown", function (e) { if (e.key === "ArrowDown" || e.key === "ArrowUp") { e.preventDefault(); menu(true); } });
      gOptions.forEach(function (li, k) {
        on(li, "click", function () { choose(li); });
        on(li, "keydown", function (e) {
          if (e.key === "Enter" || e.key === " ") { e.preventDefault(); choose(li); }
          else if (e.key === "ArrowDown" || e.key === "ArrowUp") { e.preventDefault(); gOptions[(k + (e.key === "ArrowDown" ? 1 : -1) + gOptions.length) % gOptions.length].focus(); }
          else if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); menu(false, true); }
          else if (e.key === "Tab") menu(false);
        });
      });
      on(document, "pointerdown", function (e) { if (!gMenu.hidden && !e.target.closest(".booking-guests")) menu(false); });
      openers.forEach(function (b) { on(b, "click", function () { if (!gMenu.hidden) menu(false); }); });

      // envoi : les dates sont demandées, puis WhatsApp s'ouvre avec la demande
      on(form, "submit", function (e) {
        e.preventDefault();
        if (!start || !end) {
          openers.forEach(function (b) { if (!(b.dataset.bookingOpen === "in" ? start : end)) b.classList.add("is-missing"); });
          status.textContent = W.missing;
          open(start ? "out" : "in");
          return;
        }
        // pages des maisons (data-booking-house) : une ligne « Villa : Rumah … » dit laquelle ; pages générales : pas de villa, l'équipe choisit (18/12)
        var house = form.getAttribute("data-booking-house");
        var lines = [W.msg[0]].concat(house ? [W.villa + W.sep + house] : [], [W.msg[1] + W.sep + nice(start), W.msg[2] + W.sep + nice(end), W.msg[3] + W.sep + guests()]);
        // WhatsApp s'ouvre avec la demande déjà écrite : il ne reste qu'à l'envoyer
        status.textContent = "";
        window.open(form.action + "?text=" + encodeURIComponent(lines.join("\n")), "_blank", "noopener");
        // pour la mesure (mesure.js) : la villa, le nombre de nuits et de voyageurs, le délai avant l'arrivée, le montant affiché ; ni les dates, ni le message
        document.dispatchEvent(new CustomEvent("rk:sejour", { detail: { villa: house, nights: nights(), guests: +form.elements.guests.value,
          daysBefore: Math.max(0, Math.round((start - today) / 864e5)), value: linePrice ? +linePrice.dataset.price : undefined } }));
      });
      paint();
    });

    /* --- carte interactive de la page Villas (façon samara.com/homes) : MapLibre, gratuit et sans compte,
       fonds OpenFreeMap (données OpenStreetMap) + relief (tuiles d'altitude publiques). Chargée quand on approche.
       Les noms du fond de carte sont masqués : ceux qu'on voit sont les pastilles et les noms en Futura de la page. --- */
    document.querySelectorAll("[data-map]").forEach(function (frame) {
      var lang = document.documentElement.lang || "en";
      var kmWords = ({ fr: "km de Rumah Kasih", id: "km dari Rumah Kasih" })[lang] || "km from Rumah Kasih";
      var scooterWords = ({ fr: "min en scooter", id: "menit naik motor" })[lang] || "min by scooter";
      // temps en scooter : estimation (pas de calcul d'itinéraire) : route ≈ 1,4 × la distance à vol d'oiseau, 28 km/h de moyenne sur le Bukit ;
      // data-scooter="12" sur une pastille remplace l'estimation par une durée connue
      function scooterMinutes(li, km) { var known = parseFloat(li.dataset.scooter); return known || Math.max(3, Math.round(km * 1.4 / 28 * 60)); }
      var num = new Intl.NumberFormat(lang, { minimumFractionDigits: 1, maximumFractionDigits: 1 });
      var home = [parseFloat(frame.dataset.lng), parseFloat(frame.dataset.lat)];
      var START = [[115.055, -8.865], [115.30, -8.49]];   // vue de départ : le sud de Bali, de Uluwatu à Ubud
      var map = null, started = false;
      // trajets par la route depuis Rumah Kasih, calculés une fois (OSRM, 18/12) : js/map-routes.json, clé = "data-lng,data-lat" de la pastille
      var ROUTES_URL = (function () { var sc = document.querySelector('script[src$="js/main.js"]'); return sc ? sc.src.replace(/js\/main\.js.*$/, "js/map-routes.json") : "js/map-routes.json"; })();
      var ROUTE_INK = "#e07a52";   // le trait : terre cuite claire, plus léger que le noir (18/12)

      function distance(a, b) {
        var R = 6371, r = Math.PI / 180, dLa = (b[1] - a[1]) * r, dLo = (b[0] - a[0]) * r;
        var h = Math.sin(dLa / 2) * Math.sin(dLa / 2) + Math.cos(a[1] * r) * Math.cos(b[1] * r) * Math.sin(dLo / 2) * Math.sin(dLo / 2);
        return 2 * R * Math.asin(Math.sqrt(h));
      }
      function loadLib(done) {
        if (window.maplibregl) return done();
        var css = document.createElement("link");
        css.rel = "stylesheet"; css.href = "https://unpkg.com/maplibre-gl@5/dist/maplibre-gl.css";
        document.head.appendChild(css);
        var js = document.createElement("script");
        js.src = "https://unpkg.com/maplibre-gl@5/dist/maplibre-gl.js";
        js.onload = done;
        document.head.appendChild(js);
      }
      // couleurs du fond, d'après la carte de référence de Florian (18/12) : mer turquoise pâle, terre gris très clair,
      // parcs vert d'eau, routes blanches sans liseré, autoroute pêche ; pas de noms ni de frontières (nos noms à nous, en Futura)
      var SEA = "#c6eced", LAND = "#f5f5f3", LANDUSE = "#eeefe8", PARK = "#bae6cd", PEACH = "#fbc9a8";
      function restyle() {
        map.getStyle().layers.forEach(function (l) {
          var src = l["source-layer"] || "", id = l.id;
          try {
            if (l.type === "symbol" || /boundary/.test(src)) map.setLayoutProperty(id, "visibility", "none");
            else if (l.type === "background") map.setPaintProperty(id, "background-color", LAND);
            else if (l.type === "fill" && src === "water") map.setPaintProperty(id, "fill-color", SEA);
            else if (l.type === "line" && src === "waterway") map.setPaintProperty(id, "line-color", SEA);
            else if (l.type === "fill" && src === "park") { map.setPaintProperty(id, "fill-color", PARK); map.setPaintProperty(id, "fill-opacity", 0.8); }
            else if (l.type === "fill" && /landcover|landuse/.test(src)) { map.setPaintProperty(id, "fill-color", LANDUSE); map.setPaintProperty(id, "fill-opacity", 1); }
            else if (l.type === "fill" && src === "building") map.setPaintProperty(id, "fill-color", "#e9eae4");
            else if (l.type === "fill" && src === "aeroway") map.setPaintProperty(id, "fill-color", "#e2e3df");
            else if (l.type === "line" && src === "aeroway") map.setPaintProperty(id, "line-color", "#dcddd8");
            else if (l.type === "line" && src === "transportation" && /casing/.test(id)) map.setLayoutProperty(id, "visibility", "none");   // routes sans liseré (choix de Florian)
            else if (l.type === "line" && src === "transportation" && /motorway/.test(id)) map.setPaintProperty(id, "line-color", PEACH);   // autoroute (Bali Mandara) : pêche
            else if (l.type === "line" && src === "transportation") map.setPaintProperty(id, "line-color", "#ffffff");
          } catch (e) { /* propriété absente pour ce calque : on laisse */ }
        });
        // pas de relief (ombrage des collines retiré le 18/12) : une carte à plat
      }

      function build() {
        var canvas = frame.querySelector(".map-canvas");
        var small = matchMedia("(max-width: 810px)").matches;
        var touch = matchMedia("(pointer: coarse)").matches;
        if (small) START = [[115.06, -8.87], [115.27, -8.62]];   // mobile (cadre haut et étroit) : du Bukit à Denpasar
        var PAD = small ? { top: 20, bottom: 70, left: 20, right: 20 } : { top: 40, bottom: 80, left: 40, right: 40 };   // en bas : la place du bouton « Explore map »
        if (frame.hasAttribute("data-map-page")) {   // page Carte : cadrage serré sur le sud de Bali, d'après la capture de Florian du 18/12
          START = [[115.047, -8.891], [115.292, -8.644]];   // relevé sur la 2e capture de Florian : de Canggu–Denpasar en haut à la mer sous Uluwatu
          PAD = { top: 0, bottom: 0, left: 0, right: 0 };
        }
        // plein écran (page Carte) : le cadrage de la capture de Florian du 18/12, à droite de la colonne : de Kuta en haut à la mer sous le Bukit
        var FULL = [[115.056, -8.887], [115.274, -8.711]];
        var immersive = function () { return document.documentElement.classList.contains("is-map-immersive"); };
        map = new maplibregl.Map({
          container: canvas, style: "https://tiles.openfreemap.org/styles/positron",
          bounds: START, fitBoundsOptions: { padding: PAD },
          minZoom: 8.5, maxZoom: 17, dragRotate: false, pitchWithRotate: false, touchPitch: false,
          scrollZoom: false, dragPan: !touch, attributionControl: { compact: true }
        });
        map.touchZoomRotate.disableRotation();
        cleanups.push(function () { map.remove(); });
        map.on("style.load", restyle);
        map.once("load", function () {
          // le trajet affiché (vide au départ), au-dessus des routes
          map.addSource("rk-route", { type: "geojson", data: { type: "FeatureCollection", features: [] } });
          map.addLayer({ id: "rk-route", type: "line", source: "rk-route", layout: { "line-cap": "round", "line-join": "round" },
                         paint: { "line-color": ROUTE_INK, "line-width": ["interpolate", ["linear"], ["zoom"], 11, 2.5, 15, 4], "line-opacity": 0.85, "line-blur": 0.4 } });
          frame.classList.add("is-ready");
          sync();
          var attrib = frame.querySelector(".maplibregl-ctrl-attrib");   // mention des sources : repliée sur le « i »
          if (attrib) attrib.classList.remove("maplibregl-compact-show");
        });

        var markers = frame.querySelector(".map-markers");
        var pins = Array.prototype.slice.call(markers.querySelectorAll(".map-pin"));
        var areas = Array.prototype.slice.call(markers.querySelectorAll(".map-area"));
        pins.forEach(function (li) {
          var at = [parseFloat(li.dataset.lng), parseFloat(li.dataset.lat)];
          var more = li.querySelector(".map-pill-more");
          if (more) {   // distance à vol d'oiseau depuis Rumah Kasih, sous la phrase
            var km = document.createElement("span");
            li._km = km;
            km.className = "map-pill-km";
            var d = distance(home, at);
            km.textContent = num.format(d) + " " + kmWords;
            more.appendChild(document.createElement("br"));
            more.appendChild(km);
            var ride = document.createElement("span");
            ride.className = "map-pill-km map-pill-ride";
            ride.textContent = "≈ " + scooterMinutes(li, d) + " " + scooterWords;
            li._ride = ride;
            more.appendChild(document.createElement("br"));
            more.appendChild(ride);
          }
          new maplibregl.Marker({ element: li, anchor: "center" }).setLngLat(at).addTo(map);
          on(li.querySelector(".map-pill"), "click", function (e) {
            e.stopPropagation();
            var wasOpen = li.classList.contains("is-open");
            pins.forEach(function (p) { p.classList.remove("is-open"); });
            if (li.classList.contains("map-home") && map.getZoom() < 12.5) {
              // un peu à l'ouest de la maison, pour voir aussi les plages jusqu'au temple d'Uluwatu
              // (sur mobile : centré sur la maison, un peu plus bas, pour que sa fiche tienne au-dessus)
              // au clic sur la maison : on cadre tous les lieux proches (pas l'aéroport) ; la fiche de la maison s'ouvre au-dessus, d'où la marge du haut
              var bb = new maplibregl.LngLatBounds();
              pins.forEach(function (p) { if (p.dataset.show !== "far") bb.extend([parseFloat(p.dataset.lng), parseFloat(p.dataset.lat)]); });
              map.fitBounds(bb, { padding: small ? { top: 200, bottom: 40, left: 25, right: 85 } : { top: 230, bottom: 50, left: 90, right: 90 }, speed: 0.9 });
              map.once("moveend", function () { li.classList.add("is-open"); });
              return;
            }
            if (!wasOpen) li.classList.add("is-open");
            showRoute(wasOpen ? null : li);
            markList(wasOpen ? null : li);
            if (!wasOpen && frame._syncCard) frame._syncCard(li);   // plein écran téléphone : la fiche du bas passe sur ce lieu
          });
        });
        areas.forEach(function (li) {
          new maplibregl.Marker({ element: li, anchor: "center" }).setLngLat([parseFloat(li.dataset.lng), parseFloat(li.dataset.lat)]).addTo(map);
        });
        // ce qui se voit selon le zoom : les plages et adresses de près, l'aéroport et les villes de loin
        function sync() {
          var z = map.getZoom();
          frame.dataset.zoom = z.toFixed(2);
          // de loin (cadrage de tous les lieux, au clic sur la maison) : chaque lieu est un petit point, son nom paraît au survol ou au clic
          frame.classList.toggle("is-compact", z < 13.6);
          pins.forEach(function (li) {
            var show = frame.hasAttribute("data-map-page") ? true   // page Carte (18/12) : tous les lieux à tout zoom (petits points de loin, nom au survol ou au clic)
                     : li.dataset.min ? z >= parseFloat(li.dataset.min)   // data-min : visible à partir de ce zoom (Jimbaran, trop près de la maison de très loin)
                     : li.dataset.show === "all" || (li.dataset.show === "near" ? z >= 11 : z < 13);   // « near » : dès 11, au-dessus du cadrage de départ (10 à 10,9), sous celui du clic sur la maison (11,3 sur mobile)
            li.classList.toggle("is-hidden", !show);
            if (!show && li.classList.contains("is-open") && !li._focusing) { li.classList.remove("is-open"); showRoute(null); markList(null); }
          });
          areas.forEach(function (li) { li.classList.toggle("is-hidden", z < parseFloat(li.dataset.min) || z > 14.5 || hitsHome(li)); });
        }
        // un nom de quartier qui toucherait l'étiquette Rumah Kasih est masqué (Nusa Dua de loin, Florian 20/12)
        var homePin = pins.filter(function (p) { return p.classList.contains("map-home"); })[0];
        function hitsHome(li) {
          if (!homePin) return false;
          var h = map.project([parseFloat(homePin.dataset.lng), parseFloat(homePin.dataset.lat)]);
          var a = map.project([parseFloat(li.dataset.lng), parseFloat(li.dataset.lat)]);
          var left = h.x - 22, w = homePin.offsetWidth, m = 8;   // l'étiquette part 22 px à gauche de la maison (translate du CSS)
          return a.x + li.offsetWidth / 2 > left - m && a.x - li.offsetWidth / 2 < left + w + m && Math.abs(a.y - h.y) < (homePin.offsetHeight + li.offsetHeight) / 2 + m;
        }
        map.on("zoom", sync);
        map.on("click", function () { pins.forEach(function (p) { p.classList.remove("is-open"); }); showRoute(null); markList(null); });

        // depuis le listing : cadrer le lieu et Rumah Kasih ensemble, puis ouvrir sa fiche et tracer le trajet ; null : tout refermer
        frame._focusPlace = function (li) {
          var token = frame._focusToken = (frame._focusToken || 0) + 1;   // un lieu à la fois : l'ouverture d'un lieu déjà quitté est ignorée
          pins.forEach(function (p) { p.classList.remove("is-open"); });
          markList(li);
          if (!li) { showRoute(null); return; }
          var exploring = document.documentElement.classList.contains("is-map-explore");
          if (small && !exploring) frame.scrollIntoView({ behavior: reduceMotion ? "auto" : "smooth", block: "center" });   // téléphone : on remonte à la carte
          var bb = new maplibregl.LngLatBounds(home, home);
          bb.extend([parseFloat(li.dataset.lng), parseFloat(li.dataset.lat)]);
          var done = false;
          li._focusing = true;
          function open() {
            if (done || token !== frame._focusToken) { li._focusing = false; return; }
            done = true; li._focusing = false;
            li.classList.remove("is-hidden");
            li.classList.add("is-open");
            showRoute(li);
          }
          map.fitBounds(bb, { padding: exploring ? { top: 190, bottom: 210, left: 115, right: 115 }   // plein écran téléphone : sous la fiche du lieu, au-dessus des fiches du bas
                                   : small ? { top: 190, bottom: 60, left: 110, right: 170 } : { top: 260, bottom: 120, left: 140, right: 250 }, maxZoom: 15.5, speed: 0.9 });
          map.once("moveend", open);
          setTimeout(open, 3000);   // si la carte n'a pas eu à bouger
        };
        cleanups.push(function () { frame._focusPlace = null; });

        // trajet : au clic sur un lieu, la route depuis Rumah Kasih se dessine (de la maison vers le lieu, en 0,7 s) ;
        // la distance et le temps de la fiche deviennent ceux de la route (data-scooter garde la priorité : l'aéroport, embouteillages)
        var routes = null, drawing = 0;
        cleanups.push(function () { cancelAnimationFrame(drawing); });
        fetch(ROUTES_URL).then(function (r) { return r.ok ? r.json() : null; }).then(function (j) {
          if (!j || !j.routes) return;
          routes = j.routes;
          pins.forEach(function (li) {
            var r = routes[li.dataset.lng + "," + li.dataset.lat];
            if (!r || !li._km) return;
            li._km.textContent = num.format(r.km) + " " + kmWords;
            li._ride.textContent = "≈ " + (parseFloat(li.dataset.scooter) || Math.max(3, r.min)) + " " + scooterWords;
            listButtons.forEach(function (b) { if (b._pin === li) placeInfo(b, r.km, parseFloat(li.dataset.scooter) || Math.max(3, r.min)); });
          });
        }).catch(function () {});
        function setRoute(coords) {
          var src = map.getSource("rk-route");
          if (src) src.setData({ type: "FeatureCollection", features: coords && coords.length > 1 ? [{ type: "Feature", properties: {}, geometry: { type: "LineString", coordinates: coords } }] : [] });
        }
        // le trait avance à vitesse régulière le long de la route (d'après la longueur parcourue, pas le nombre de points),
        // en 1,6 s, lent au départ et à l'arrivée
        function showRoute(li) {
          cancelAnimationFrame(drawing);
          var r = li && routes && !li.classList.contains("map-home") ? routes[li.dataset.lng + "," + li.dataset.lat] : null;
          if (!r) { setRoute(null); return; }
          var line = r.line, acc = [0];
          for (var n = 1; n < line.length; n++) acc.push(acc[n - 1] + Math.hypot(line[n][0] - line[n - 1][0], line[n][1] - line[n - 1][1]));
          var total = acc[acc.length - 1], t0 = performance.now(), DUR = reduceMotion ? 0 : 1600, k0 = 1;
          (function step(now) {
            var k = DUR ? Math.min(1, (now - t0) / DUR) : 1;
            var e = k < .5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2, want = e * total;
            while (k0 < line.length - 1 && acc[k0] < want) k0++;
            var a = line[k0 - 1], b = line[k0], seg = acc[k0] - acc[k0 - 1], f = seg ? Math.min(1, (want - acc[k0 - 1]) / seg) : 1;
            setRoute(line.slice(0, k0).concat([[a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f]]));
            if (k < 1) drawing = requestAnimationFrame(step);
          })(t0);
        }

        // boutons
        var reset = frame.querySelector(".map-reset"), explore = frame.querySelector(".map-explore"), expand = frame.querySelector(".map-expand");
        on(frame.querySelector(".map-zoom-in"), "click", function () { map.zoomIn(); });
        on(frame.querySelector(".map-zoom-out"), "click", function () { map.zoomOut(); });
        map.on("moveend", function (e) { if (!e.isReset) reset.hidden = false; });
        on(reset, "click", function () {
          showRoute(null);
          markList(null);
          pins.forEach(function (p) { p.classList.remove("is-open"); });
          if (immersive()) map.fitBounds(FULL, { padding: 0 }, { isReset: true });   // plein écran : le cadrage plein écran
          else map.fitBounds(START, { padding: PAD }, { isReset: true });
          map.once("moveend", function () { reset.hidden = true; });
        });
        function setExplore(onIt) {   // « Explore map » : la molette et le doigt bougent la carte (sinon ils font défiler la page)
          explore.setAttribute("aria-pressed", onIt ? "true" : "false");
          [map.scrollZoom, map.dragPan, map.touchZoomRotate, map.doubleClickZoom].forEach(function (h) { h[onIt ? "enable" : "disable"](); });
          if (!onIt && !touch) map.dragPan.enable();
          if (onIt) map.touchZoomRotate.disableRotation();
        }
        on(explore, "click", function () {
          if (frame._phoneExplore) { frame._phoneExplore(true); return; }
          setExplore(explore.getAttribute("aria-pressed") !== "true");
        });
        if (frame.hasAttribute("data-map-page") && !touch) setExplore(true);   // page Carte : la molette bouge la carte ; au doigt, la page défile (texte au-dessus) et « Explore map » libère la carte
        function setExpanded(onIt) {
          frame.classList.toggle("is-expanded", onIt);
          document.documentElement.classList.toggle("has-map-expanded", onIt);
          expand.setAttribute("aria-pressed", onIt ? "true" : "false");
          expand.setAttribute("aria-label", onIt ? expand.dataset.labelClose : expand.dataset.labelOpen);
          setExplore(onIt);
          map.resize();
        }
        expand.dataset.labelOpen = expand.getAttribute("aria-label");
        expand.dataset.labelClose = ({ fr: "Réduire la carte", id: "Perkecil peta" })[lang] || "Close full screen map";
        on(expand, "click", function () { setExpanded(!frame.classList.contains("is-expanded")); });
        on(document, "keydown", function (e) { if (e.key === "Escape" && frame.classList.contains("is-expanded")) setExpanded(false); });
        cleanups.push(function () { document.documentElement.classList.remove("has-map-expanded"); });

        // page Carte, mode plein écran (18/12, ordinateur seulement) : au clic sur « Full screen » (en bas de la carte), la carte prend tout l'écran,
        // le menu s'efface et le listing paraît en colonne à gauche (style.css, .is-map-immersive) ; hors plein écran, pas de listing.
        // La carte se cadre à droite de la colonne (marge MapLibre), pour que la colonne reste sur la mer. Même bouton ou Échap : retour.
        var full = frame.querySelector(".map-full");
        if (frame.hasAttribute("data-map-page") && !small && !touch && full) {
          var root = document.documentElement, mapList = document.querySelector("[data-map-list]");
          var setImmersive = function (onIt) {
            if (root.classList.contains("is-map-immersive") === onIt) return;
            var seen = map.getBounds();   // ce qu'on regardait : gardé (agrandi, à droite de la colonne ; ou réduit au retour)
            var apply = function () {
              root.classList.toggle("is-map-immersive", onIt);
              full.setAttribute("aria-pressed", onIt ? "true" : "false");
              if (onIt && mapList) mapList.scrollTop = 0;
              if (onIt && frame._resetCats) frame._resetCats();   // à chaque entrée : seule « Around Rumah Kasih » ouverte
              map.resize();
              var left = onIt && mapList ? Math.round(mapList.getBoundingClientRect().right) + 20 : 0;
              map.setPadding({ top: 0, bottom: 0, left: left, right: 0 });
              if (onIt) map.fitBounds(FULL, { padding: 0, duration: reduceMotion ? 0 : 900 });   // entrée : toujours le cadrage plein écran
              else map.fitBounds(seen, { padding: 20, duration: reduceMotion ? 0 : 900 });   // sortie : ce qu'on regardait
            };
            if (document.startViewTransition && !reduceMotion) document.startViewTransition(apply); else apply();
          };
          on(full, "click", function () { setImmersive(!root.classList.contains("is-map-immersive")); });
          on(document, "keydown", function (e) { if (e.key === "Escape" && root.classList.contains("is-map-immersive")) setImmersive(false); });
          cleanups.push(function () { root.classList.remove("is-map-immersive"); });
        }
        // page Around us, téléphone (Florian, 20/12) : « Explore map » ouvre la carte en plein écran, par-dessus le menu.
        // En haut à gauche, les catégories en boutons ronds (Around Rumah Kasih d'abord) ; en haut à droite, la croix.
        // En bas, les lieux de la catégorie, une fiche à la fois : on balaie pour passer au suivant ; la carte le cadre
        // avec la maison et trace le trajet. Les noms des lieux ne sont jamais traduits.
        if (frame.hasAttribute("data-map-page") && small && list) {
          var html = document.documentElement;
          var cats = Array.prototype.filter.call(list.querySelectorAll(".map-cat"), function (sec) { return !sec.hidden; });
          var bar = document.createElement("div"), row = document.createElement("div"), shut = document.createElement("button");
          bar.className = "map-chips"; row.className = "map-chips-row";
          shut.type = "button"; shut.className = "map-chips-close";
          shut.setAttribute("aria-label", ({ fr: "Fermer la carte", id: "Tutup peta" })[lang] || "Close map");
          bar.appendChild(row);
          list.insertBefore(bar, list.firstChild);   // les catégories en bas, juste au-dessus des fiches (Florian, 20/12)
          list.parentNode.insertBefore(shut, list);  // la croix seule, en haut à droite
          var focused = null, settle = 0;
          var chips = cats.map(function (sec) {
            var c = document.createElement("button");
            c.type = "button"; c.className = "map-chip"; c.setAttribute("aria-pressed", "false");
            c.textContent = (sec._toggle || sec.querySelector(".map-cat-title")).textContent.trim();
            c._sec = sec; row.appendChild(c);
            on(c, "click", function () { pickCat(sec); });
            return c;
          });
          var focusCard = function (b) {
            if (!b || b === focused) return;
            focused = b;
            if (frame._focusPlace) frame._focusPlace(b._pin);
          };
          var pickCat = function (sec, card) {   // card : la fiche à montrer (lieu touché sur la carte) ; sinon la première, cadrée sur la carte
            var same = sec.classList.contains("is-current");
            cats.forEach(function (x) { x.classList.toggle("is-current", x === sec); });
            chips.forEach(function (c) {
              var here = c._sec === sec;
              c.setAttribute("aria-pressed", here ? "true" : "false");
              if (here) row.scrollTo({ left: Math.max(0, c.offsetLeft - 12), behavior: reduceMotion ? "auto" : "smooth" });
            });
            var ul = sec.querySelector(".map-cat-places");
            if (card) {
              focused = card;   // déjà ouvert sur la carte : la fiche vient seulement au centre
              var li = card.parentNode;
              ul.scrollTo({ left: li.offsetLeft - (ul.clientWidth - li.offsetWidth) / 2, behavior: same && !reduceMotion ? "smooth" : "auto" });
              return;
            }
            ul.scrollLeft = 0;
            focused = null;
            focusCard(sec.querySelector(".map-place"));
          };
          // un lieu touché sur la carte : sa fiche dans la catégorie en cours, sinon dans la première catégorie qui l'a
          frame._syncCard = function (pin) {
            if (!html.classList.contains("is-map-explore")) return;
            var find = function (sec) { return Array.prototype.filter.call(sec.querySelectorAll(".map-place"), function (b) { return b._pin === pin; })[0]; };
            var cur = cats.filter(function (x) { return x.classList.contains("is-current"); })[0];
            var sec = cur && find(cur) ? cur : cats.filter(function (x) { return find(x); })[0];
            if (sec) pickCat(sec, find(sec));
          };
          // la fiche au centre, une fois le balayage posé, devient le lieu affiché
          cats.forEach(function (sec) {
            var ul = sec.querySelector(".map-cat-places");
            on(ul, "scroll", function () {
              clearTimeout(settle);
              settle = setTimeout(function () {
                var mid = ul.getBoundingClientRect().left + ul.clientWidth / 2, best = null, gap = Infinity;
                ul.querySelectorAll(".map-place").forEach(function (b) {
                  var r = b.getBoundingClientRect(), d = Math.abs(r.left + r.width / 2 - mid);
                  if (d < gap) { gap = d; best = b; }
                });
                focusCard(best);
              }, 120);
            }, { passive: true });
          });
          // toucher une fiche : elle vient au centre et la carte la montre
          list.querySelectorAll(".map-place").forEach(function (b) {
            b.addEventListener("click", function (e) {
              if (!html.classList.contains("is-map-explore")) return;
              e.stopImmediatePropagation();
              var li = b.parentNode, ul = li.parentNode;
              ul.scrollTo({ left: li.offsetLeft - (ul.clientWidth - li.offsetWidth) / 2, behavior: reduceMotion ? "auto" : "smooth" });
              focusCard(b);
            }, true);
          });
          frame._phoneExplore = function (onIt) {
            html.classList.toggle("is-map-explore", onIt);
            setExplore(onIt);
            map.resize();
            if (onIt) {
              pickCat(cats.filter(function (x) { return x.dataset.cat === "around"; })[0] || cats[0]);
            } else {
              focused = null;
              if (frame._focusPlace) frame._focusPlace(null);
              pins.forEach(function (p) { p.classList.remove("is-open"); });
              map.fitBounds(START, { padding: PAD, duration: 0 });
            }
          };
          on(shut, "click", function () { frame._phoneExplore(false); });
          on(document, "keydown", function (e) { if (e.key === "Escape" && html.classList.contains("is-map-explore")) frame._phoneExplore(false); });
          cleanups.push(function () { html.classList.remove("is-map-explore"); frame._phoneExplore = null; frame._syncCard = null; if (bar.parentNode) bar.parentNode.removeChild(bar); if (shut.parentNode) shut.parentNode.removeChild(shut); });
        }
      }

      // page Carte : le listing des lieux par catégorie (à gauche), construit d'après les pastilles (data-cat) ; une catégorie sans lieu reste cachée.
      // Au clic : la carte cadre le lieu avec Rumah Kasih, ouvre sa fiche et trace le trajet (frame._focusPlace, posé par build)
      var list = frame.hasAttribute("data-map-page") ? document.querySelector("[data-map-list]") : null, listButtons = [];
      if (list) list.querySelectorAll(".map-cat").forEach(function (sec) {
        var ul = sec.querySelector(".map-cat-places"), n = 0;
        frame.querySelectorAll('.map-pin[data-cat~="' + sec.dataset.cat + '"]')   /* data-cat peut en donner plusieurs : « food around » */.forEach(function (pin) {
          var b = document.createElement("button"), item = document.createElement("li");
          b.type = "button"; b.className = "map-place"; b.setAttribute("aria-pressed", "false");
          // le nom, puis le type, la distance et le temps en scooter (à vol d'oiseau d'abord, par la route dès que les trajets sont chargés)
          // vignette (data-thumb de la pastille ; sinon l'initiale, en attendant une photo), puis 3 lignes : le nom, le type, la distance et le temps
          var thumb = document.createElement("span"), text = document.createElement("span"), name = document.createElement("span"), sub = document.createElement("span"), info = document.createElement("span");
          var title = pin.querySelector(".map-pill-title").textContent;
          thumb.className = "map-place-thumb"; thumb.setAttribute("aria-hidden", "true");
          if (pin.dataset.thumb) { var img = document.createElement("img"); img.src = pin.dataset.thumb; img.alt = ""; img.loading = "lazy"; thumb.appendChild(img); }
          else thumb.textContent = title.charAt(0);
          text.className = "map-place-text";
          name.className = "map-place-name"; name.textContent = title;
          sub.className = "map-place-info"; sub.textContent = (pin.querySelector(".map-pill-sub") || {}).textContent || "";
          info.className = "map-place-info";
          text.appendChild(name); text.appendChild(sub); text.appendChild(info);
          b.appendChild(thumb); b.appendChild(text);
          b._pin = pin; b._info = info;
          var d = distance(home, [parseFloat(pin.dataset.lng), parseFloat(pin.dataset.lat)]);
          placeInfo(b, d, scooterMinutes(pin, d));
          item.style.setProperty("--i", n);   // rang dans la boîte : les adresses apparaissent une par une à l'ouverture
          item.appendChild(b); ul.appendChild(item); listButtons.push(b); n++;
          on(b, "click", function () { if (frame._focusPlace) frame._focusPlace(b.getAttribute("aria-pressed") === "true" ? null : pin); });
        });
        sec.hidden = !n;
        // le titre ouvre et ferme la boîte (plein écran) ; au départ, seule « Around Rumah Kasih » est ouverte (18/12)
        var head = sec.querySelector(".map-cat-title"), tog = document.createElement("button"), plus = document.createElement("span");
        tog.type = "button"; tog.className = "map-cat-toggle"; tog.textContent = head.textContent;
        plus.className = "map-cat-icon"; plus.setAttribute("aria-hidden", "true"); tog.appendChild(plus);
        head.textContent = ""; head.appendChild(tog); sec._toggle = tog;
        on(tog, "click", function () { openCat(sec, !sec.classList.contains("is-open")); });
      });
      function openCat(sec, v) { sec.classList.toggle("is-open", v); if (sec._toggle) sec._toggle.setAttribute("aria-expanded", v ? "true" : "false"); }
      function resetCats() { if (list) list.querySelectorAll(".map-cat").forEach(function (sec) { openCat(sec, sec.dataset.cat === "around"); }); }
      resetCats(); frame._resetCats = resetCats;
      function placeInfo(b, km, min) { b._info.textContent = num.format(km) + " km · ≈ " + min + " " + scooterWords; }
      function markList(li) { listButtons.forEach(function (b) { b.setAttribute("aria-pressed", b._pin === li ? "true" : "false"); }); }

      if (!("IntersectionObserver" in window)) { loadLib(build); return; }
      var near = new IntersectionObserver(function (entries) {
        if (started || !entries[0].isIntersecting) return;
        started = true;
        near.disconnect();
        loadLib(build);
      }, { rootMargin: "600px 0px" });
      near.observe(frame);
      cleanups.push(function () { near.disconnect(); });
    });

    /* --- vidéos en boucle (toutes les pages) : elles se chargent à l'approche, jouent dès qu'elles sont à l'écran
       et se mettent en pause loin de l'écran.
       iPhone (Florian, 20/12) : Safari met lui-même en pause une vidéo sortie de l'écran, et peut effacer son image ;
       elle est donc relancée chaque fois qu'elle revient à l'écran, au retour sur la page (onglet, page précédente)
       et au premier toucher (mode économie d'énergie). Son image d'attente reste derrière elle : jamais de case vide. --- */
    var loopVideos = [];
    var playIt = function (v) { v.preload = "auto"; if (v.paused) { var p = v.play(); if (p && p.catch) p.catch(function () {}); } };
    var onScreen = function (v) { var r = v.getBoundingClientRect(); return r.width > 0 && r.bottom > 0 && r.top < window.innerHeight; };
    var nearIO = "IntersectionObserver" in window && new IntersectionObserver(function (entries) {
      entries.forEach(function (e) { if (e.isIntersecting) e.target.preload = "auto"; else if (!e.target.paused) e.target.pause(); });
    }, { rootMargin: "600px 0px" });
    var seenIO = "IntersectionObserver" in window && new IntersectionObserver(function (entries) {
      entries.forEach(function (e) { if (e.isIntersecting) playIt(e.target); });
    });
    function watchVideo(v) {
      if (loopVideos.indexOf(v) > -1) return;
      loopVideos.push(v);
      if (v.poster) v.style.background = 'url("' + v.poster + '") center / cover no-repeat';
      if (!nearIO) { playIt(v); return; }
      nearIO.observe(v); seenIO.observe(v);
    }
    var replayVisible = function () { loopVideos.forEach(function (v) { if (onScreen(v)) playIt(v); }); };
    on(document, "touchend", replayVisible, { passive: true });
    on(document, "click", replayVisible);
    on(window, "pageshow", replayVisible);
    on(document, "visibilitychange", function () { if (!document.hidden) replayVisible(); });
    cleanups.push(function () { if (nearIO) { nearIO.disconnect(); seenIO.disconnect(); } });
    document.querySelectorAll("video[data-autoplay]").forEach(watchVideo);

    /* --- petite vidéo « The Endless Uluwatu » : visible (et lue) seulement sur Overview et Villas --- */
    document.querySelectorAll(".video-card video").forEach(function (v) {
      if (document.body.classList.contains("has-video-card")) watchVideo(v);
      else v.pause();
    });

    /* --- FAQ : la catégorie lue est mise en avant dans la colonne de gauche --- */
    document.querySelectorAll(".faq-nav").forEach(function (nav) {
      var links = Array.prototype.slice.call(nav.querySelectorAll('a[href^="#"]'));
      var items = links.map(function (a) { return { a: a, sec: document.getElementById(a.getAttribute("href").slice(1)) }; })
        .filter(function (it) { return it.sec; });
      if (!items.length) return;
      var current = null, raf = null;
      var update = function () {
        raf = null;
        var line = window.innerHeight * 0.35, pick = items[0];
        items.forEach(function (it) { if (it.sec.getBoundingClientRect().top <= line) pick = it; });
        // en bas de page, la dernière catégorie (trop courte pour atteindre la ligne) devient la courante
        if (window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 2) pick = items[items.length - 1];
        if (pick === current) return;
        if (current) { current.a.classList.remove("is-current"); current.a.removeAttribute("aria-current"); }
        pick.a.classList.add("is-current"); pick.a.setAttribute("aria-current", "true");
        current = pick;
      };
      var kick = function () { if (!raf) raf = requestAnimationFrame(update); };
      on(window, "scroll", kick, { passive: true });
      on(window, "resize", kick);
      update();
      cleanups.push(function () { if (raf) cancelAnimationFrame(raf); });
    });

    /* --- logo de l'accueil : les lettres remontent une à une dans leur cadre (comme watson.la), pendant que l'aplat découvre la page --- */
    document.querySelectorAll(".hero-logo.logo-letters").forEach(function (logo) {
      logo.classList.remove("is-in");
      var t;
      afterIntro(function () { t = setTimeout(function () { logo.classList.add("is-in"); }, 300); });   // après l'intro s'il y en a une ; 300 ms comme watson.la
      cleanups.push(function () { clearTimeout(t); });
    });

    /* --- questions (blocs FAQ des pages) : à l'ouverture, le liseré descend pendant que la réponse apparaît ;
       à la fermeture, la réponse s'efface et le liseré remonte --- */
    document.querySelectorAll(".faq details").forEach(function (item) {
      var summary = item.querySelector("summary"), answer = item.querySelector("summary + *");
      if (!summary || !answer || reduceMotion || !answer.animate) return;
      var anim = null, ease = "cubic-bezier(0.65, 0, 0.35, 1)";
      on(summary, "click", function (e) {
        e.preventDefault();
        var closing = item.open && !item.classList.contains("is-closing");
        var from = item.offsetHeight;
        if (anim) { anim.onfinish = null; anim.cancel(); }
        answer.getAnimations().forEach(function (a) { a.cancel(); });
        item.style.overflow = "hidden";
        if (closing) {
          item.classList.add("is-closing");   // l'icône repasse en « + » tout de suite
          var to = summary.offsetHeight;
          answer.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 250, easing: "ease-out", fill: "forwards" });
          anim = item.animate([{ height: from + "px" }, { height: to + "px" }], { duration: 550, easing: ease });
        } else {
          item.classList.remove("is-closing");
          item.open = true;
          var end = item.offsetHeight;
          answer.animate([{ opacity: 0, transform: "translateY(-8px)" }, { opacity: 1, transform: "none" }], { duration: 450, delay: 150, easing: "ease-out", fill: "backwards" });
          anim = item.animate([{ height: from + "px" }, { height: end + "px" }], { duration: 550, easing: ease });
        }
        anim.onfinish = function () {
          if (closing) { item.open = false; item.classList.remove("is-closing"); answer.getAnimations().forEach(function (a) { a.cancel(); }); }
          item.style.overflow = ""; anim = null;
        };
      });
    });

    /* --- logo du pied de page : même arrivée lettre par lettre, quand on atteint le bas de la page ;
       il se remet en place quand le pied de page quitte l'écran par le bas, pour rejouer à la prochaine arrivée --- */
    document.querySelectorAll(".footer-logo .logo-letters").forEach(function (logo) {
      if (!("IntersectionObserver" in window)) { logo.classList.add("is-in"); return; }
      logo.classList.remove("is-in");
      var io = new IntersectionObserver(function (entries) {
        entries.forEach(function (e) {
          if (e.isIntersecting && e.intersectionRatio >= 0.5) logo.classList.add("is-in");
          else if (!e.isIntersecting && e.boundingClientRect.top > 0) logo.classList.remove("is-in");
        });
      }, { threshold: [0, 0.5] });
      io.observe(logo);
      cleanups.push(function () { io.disconnect(); });
    });

    /* --- bandes de photos : on double le contenu pour une boucle sans à-coup --- */
    document.querySelectorAll(".strip-track").forEach(function (track) {
      Array.prototype.slice.call(track.children).forEach(function (child) {
        var copy = child.cloneNode(true);
        copy.setAttribute("aria-hidden", "true");
        if (copy.tagName === "IMG") copy.alt = "";
        track.appendChild(copy);
      });
    });

    /* --- apparition des blocs au défilement --- */
    var reveals = document.querySelectorAll(".reveal");
    if ("IntersectionObserver" in window && !reduceMotion) {
      var io = new IntersectionObserver(function (entries) {
        entries.forEach(function (e) {
          if (e.isIntersecting) { e.target.classList.add("is-visible"); io.unobserve(e.target); }
        });
      }, { rootMargin: "0px 0px -10% 0px" });
      reveals.forEach(function (el) { io.observe(el); });
      cleanups.push(function () { io.disconnect(); });
    } else {
      reveals.forEach(function (el) { el.classList.add("is-visible"); });
    }

    /* --- diaporamas : une photo toutes les 4 s, flèches précédent / suivant --- */
    document.querySelectorAll("[data-slideshow]").forEach(function (box) {
      var slides = box.querySelectorAll("img");
      var current = 0, timer = null, busy = false;
      slides[0].classList.add("is-current");

      function go(dir) {
        if (busy || slides.length < 2) return;
        busy = true;
        var from = slides[current];
        current = (current + dir + slides.length) % slides.length;
        var to = slides[current];
        to.classList.add("no-anim");
        to.style.transform = "translateX(" + (dir > 0 ? 100 : -100) + "%)";
        void to.offsetWidth;
        to.classList.remove("no-anim");
        to.style.transform = "";
        from.classList.remove("is-current");
        from.style.transform = "translateX(" + (dir > 0 ? -100 : 100) + "%)";
        to.classList.add("is-current");
        setTimeout(function () {
          from.classList.add("no-anim");
          from.style.transform = "";
          void from.offsetWidth;
          from.classList.remove("no-anim");
          busy = false;
        }, 950);
      }
      function stop() { if (timer) { clearInterval(timer); timer = null; } }
      function start() { if (!reduceMotion && box.dataset.autoplay !== "false") { stop(); timer = setInterval(function () { go(1); }, 4000); } }

      box.querySelector("[data-prev]").addEventListener("click", function () { go(-1); start(); });
      box.querySelector("[data-next]").addEventListener("click", function () { go(1); start(); });
      start();
      cleanups.push(stop);
    });

    /* --- vues de la maison (page Villa) : fondu entre les photos, pastille pour choisir, défilement lent (toutes les 8 s) --- */
    document.querySelectorAll("[data-views]").forEach(function (box) {
      var tabs = Array.prototype.slice.call(box.querySelectorAll("[data-view]"));
      var shots = Array.prototype.slice.call(box.querySelectorAll(".views-shot"));
      var current = 0, timer = null;
      function show(i) {
        current = (i + shots.length) % shots.length;
        shots.forEach(function (s, k) { s.classList.toggle("is-active", k === current); if (k === current) s.removeAttribute("aria-hidden"); else s.setAttribute("aria-hidden", "true"); });
        tabs.forEach(function (t, k) { t.setAttribute("aria-pressed", k === current ? "true" : "false"); });
      }
      function stop() { if (timer) clearInterval(timer); timer = null; }
      function start() { stop(); if (!reduceMotion) timer = setInterval(function () { show(current + 1); }, 8000); }
      tabs.forEach(function (t, k) { t.addEventListener("click", function () { show(k); start(); }); });
      show(0);
      start();
      cleanups.push(stop);
    });

    /* --- l'expérience des maisons (page Villa) : pendant que la bande traverse l'écran, ses photos glissent
       de droite à gauche d'environ 2,5 photos (jamais au-delà de la dernière) ; le scroll n'est pas bloqué ;
       mouvement réduit : bande qu'on fait défiler à la main --- */
    document.querySelectorAll("[data-hscroll]").forEach(function (box) {
      if (reduceMotion) return;
      var track = box.querySelector(".hscroll-track"), shift = 0, ticking = false;
      function move() {
        var r = box.getBoundingClientRect(), vh = window.innerHeight;
        var p = Math.max(0, Math.min(1, (vh - r.top) / (vh + r.height)));   // 0 : la bande entre par le bas ; 1 : elle sort par le haut
        track.style.transform = "translate3d(" + (-p * shift).toFixed(1) + "px,0,0)";
        ticking = false;
      }
      function size() {
        var first = track.firstElementChild, last = track.lastElementChild;
        var step = (last.offsetLeft + last.offsetWidth - first.offsetLeft) / track.children.length;   // largeur moyenne d'une photo, écart compris
        var room = last.offsetLeft + last.offsetWidth + parseFloat(getComputedStyle(track).paddingLeft) - box.clientWidth;
        shift = Math.max(0, Math.min(room, 2.5 * step));
        move();
      }
      on(window, "scroll", function () { if (!ticking) { ticking = true; requestAnimationFrame(move); } }, { passive: true });
      on(window, "resize", size);
      size();
    });

    /* --- héros de l'accueil : la vidéo de la femme démarre à la fin de l'intro (chargée pendant l'intro) ;
       mouvement réduit : elle reste sur cette image --- */
    document.querySelectorAll("video.hero-loop").forEach(function (v) {
      if (reduceMotion) return;
      afterIntro(function () { watchVideo(v); playIt(v); });
    });

    /* --- héros de l'accueil : au scroll, la vidéo du centre remonte légèrement, au cinquième de la vitesse du scroll,
       pendant que la photo suivante arrive par le bas à pleine vitesse (propriété translate : n'interfère pas avec son centrage) --- */
    // pages Rumah (18/12) : même légère parallaxe pour la photo à droite du nom (son grain est dedans et suit)
    document.querySelectorAll(".hero-stack .hero-loop, .hero .hero-house-photo").forEach(function (v) {
      if (reduceMotion) return;
      if (v.matches(".hero-stack .hero-loop") && matchMedia("(max-width: 810px)").matches) return;   // téléphone : la vidéo du héros de l'accueil reste fixe (Florian, 20/12)
      var hero = v.closest(".hero"), queued = false, grain = hero.querySelector(".hero-loop-grain");
      var move = function () {
        queued = false;
        var y = Math.min(window.scrollY, hero.offsetHeight);
        v.style.translate = "0 " + (-y * 0.2).toFixed(1) + "px";
        if (grain) grain.style.translate = v.style.translate;   // le grain suit la vidéo
      };
      on(window, "scroll", function () { if (!queued) { queued = true; requestAnimationFrame(move); } }, { passive: true });
      move();
      cleanups.push(function () { v.style.translate = ""; });
    });

    /* --- grain de film : l'animation ne tourne que pour les visuels à l'écran (moins de travail pendant le scroll) --- */
    var grainEls = document.querySelectorAll(".collage-home .parallax-mask, .grain-layer");
    if (grainEls.length && "IntersectionObserver" in window) {
      var grainIO = new IntersectionObserver(function (entries) {
        entries.forEach(function (e) { e.target.classList.toggle("is-grain-off", !e.isIntersecting); });
      }, { rootMargin: "100px 0px" });
      grainEls.forEach(function (el) { el.classList.add("is-grain-off"); grainIO.observe(el); });
      cleanups.push(function () { grainIO.disconnect(); });
    }

    /* --- parallaxe : les photos glissent dans leur cadre au scroll --- */
    var parallax = document.querySelectorAll("[data-parallax]");
    if (parallax.length && !reduceMotion) {
      var ticking = false;
      // téléphone : la parallaxe passe au CSS (animation liée au défilement), calculée par la carte graphique en même temps que le défilement ;
      // en JavaScript elle arrivait une image en retard sur iPhone (latence sur le surfeur de l'accueil, Florian 20/12). Ici, seulement son amplitude.
      var cssScroll = window.CSS && CSS.supports && CSS.supports("animation-timeline: view()");
      var photoBox = function (el) { return el.closest("picture") ? el.closest("picture").parentElement : el.parentElement; };   // <picture> (AVIF, tools/avif.py) n'a pas de taille à lui : le cadre est au-dessus
      var update = function (sizes) {
        var vh = window.innerHeight;
        var phone = matchMedia("(max-width: 810px)").matches;
        parallax.forEach(function (el) {
          if (phone && el.hasAttribute("data-parallax-fixe-mobile")) { el.style.transform = ""; el.classList.remove("par-css"); return; }   // sur téléphone, cette photo reste fixe (Florian, 20/12)
          if (phone && cssScroll) {
            if (sizes === true || !el.classList.contains("par-css")) {
              el.style.transform = "";
              el.style.setProperty("--par", ((el.offsetHeight - photoBox(el).offsetHeight) / 2).toFixed(1) + "px");
              el.classList.add("par-css");
            }
            return;
          }
          el.classList.remove("par-css");
          var box = photoBox(el).getBoundingClientRect();
          if (box.bottom < 0 || box.top > vh) return;
          // progress : -1 quand le cadre entre par le bas, +1 quand il sort par le haut ;
          // la photo glisse au plus de sa marge en trop, donc jamais de vide dans le cadre
          var progress = Math.max(-1, Math.min(1, (box.top + box.height / 2 - vh / 2) / ((vh + box.height) / 2)));
          var spare = (el.offsetHeight - box.height) / 2;
          el.style.transform = "translate3d(0," + (-progress * spare).toFixed(1) + "px,0)";
        });
        ticking = false;
      };
      on(window, "scroll", function () { if (!ticking) { ticking = true; requestAnimationFrame(update); } }, { passive: true });
      on(window, "resize", function () { update(true); });
      update(true);
      cleanups.push(function () { parallax.forEach(function (el) { el.classList.remove("par-css"); }); });
    }

    /* --- masque organique (test, façon emmaportner.com) : la photo reste en place, une forme
       souple la découpe et se déforme avec le scroll, avec un amorti. Réglages : panneau dialkit.js --- */
    document.querySelectorAll("[data-blob]").forEach(function (frame) {
      var B = window.RUMAH_BLOB_PARAMS;
      var phase = null, raf = 0, last = performance.now(), t0 = last;
      var seeds = [0.3, 1.7, 2.9, 4.1, 5.3, 0.9, 2.2, 3.6, 4.8, 6.0];
      function radius(a, ph, i) {
        var n = Math.sin(a * 2 + ph * 1.0 + seeds[0]) * 0.55
              + Math.sin(a * 3 - ph * 1.3 + seeds[1]) * 0.30
              + Math.sin(a * 5 + ph * 0.7 + seeds[2]) * 0.15;
        var d = Math.sin(a * 7 - ph * 1.9 + seeds[3]) * 0.6 + Math.sin(a * 11 + ph * 2.3 + seeds[4]) * 0.4;
        return 1 + B.amp * n + B.detail * d;
      }
      function frameTick(now) {
        raf = requestAnimationFrame(frameTick);
        var dt = Math.min(0.05, (now - last) / 1000); last = now;
        var box = frame.getBoundingClientRect(), vh = window.innerHeight;
        if (box.bottom < -50 || box.top > vh + 50) return;
        var target = window.scrollY / vh * B.morph + (now - t0) / 1000 * B.drift;
        if (phase === null) phase = target;
        phase += (target - phase) * (1 - Math.pow(1 - B.damping, dt * 60));
        // taille : petite île à l'entrée, presque plein cadre au milieu, plus petite à la sortie
        var p = Math.max(0, Math.min(1, (vh - box.top) / (vh + box.height)));
        var bump = Math.pow(Math.sin(Math.PI * p), 0.7);
        var size = B.sizeIn + (B.sizeMid - B.sizeIn) * bump;
        var w = box.width, h = box.height, cx = w / 2, cy = h / 2;
        // le rayon suit la plus petite dimension visible, pour rester une île dans l'écran
        var rx = w / 2 * size, ry = Math.min(h / 2, vh * 0.62) * size * B.stretch;
        var midY = Math.max(ry, Math.min(h - ry, vh / 2 - box.top));  // l'île suit le centre de l'écran
        cy = midY;
        var n = Math.round(B.points), pts = [];
        for (var i = 0; i < n; i++) {
          var a = i / n * Math.PI * 2, r = radius(a, phase, i);
          pts.push([cx + Math.cos(a) * rx * r, cy + Math.sin(a) * ry * r]);
        }
        // courbe fermée lisse (Catmull-Rom → Bézier)
        var d = "M" + pts[0][0].toFixed(1) + " " + pts[0][1].toFixed(1);
        for (var k = 0; k < n; k++) {
          var p0 = pts[(k - 1 + n) % n], p1 = pts[k], p2 = pts[(k + 1) % n], p3 = pts[(k + 2) % n];
          d += "C" + (p1[0] + (p2[0] - p0[0]) / 6).toFixed(1) + " " + (p1[1] + (p2[1] - p0[1]) / 6).toFixed(1) + " "
             + (p2[0] - (p3[0] - p1[0]) / 6).toFixed(1) + " " + (p2[1] - (p3[1] - p1[1]) / 6).toFixed(1) + " "
             + p2[0].toFixed(1) + " " + p2[1].toFixed(1);
        }
        frame.style.clipPath = "path('" + d + "Z')";
      }
      if (reduceMotion) return;
      frame.classList.add("is-blob");
      raf = requestAnimationFrame(frameTick);
      cleanups.push(function () { cancelAnimationFrame(raf); });
    });

    /* --- accueil : la souris révèle une photo cachée --- */
    var canvas = document.querySelector("[data-reveal]");
    if (canvas && !reduceMotion && window.matchMedia("(hover: hover)").matches && !window.RumahReveal && desktopJs["reveal-webgl"]) {
      desktopJs["reveal-webgl"].then(function () { if (canvas.isConnected) startReveal(canvas); });   // le script arrive juste après main.js
    } else if (canvas && !reduceMotion && window.matchMedia("(hover: hover)").matches) startReveal(canvas);
    function startReveal(canvas) {
      var revealSrc = window.RUMAH_REVEAL_SRC || canvas.getAttribute("data-reveal-avif") || canvas.getAttribute("data-reveal");  // la version intégrée passe aussi en file://
      // version WebGL (bords organiques, traînée liquide) ; si le navigateur la refuse, version 2D
      canvas.onRevealFail = function () {
        if (!canvas.isConnected) return;
        var fresh = canvas.cloneNode(false);
        canvas.parentNode.replaceChild(fresh, canvas);
        reveal2D(fresh);
      };
      if (!(window.RumahReveal && window.RumahReveal(canvas, revealSrc))) canvas.onRevealFail();
    }

    /* --- téléphone, module dans un héros (Villas, Book now) : le bouton ouvre le module en plein écran ;
       le formulaire passe dans <body> le temps de l'ouverture (rien autour ne le décale), puis revient à sa place (Florian, 20/12) --- */
    document.querySelectorAll(".hero > .booking-wrap .booking-sheet-open").forEach(function (openBtn) {
      var wrap = openBtn.parentNode, form = wrap.querySelector("form.booking");
      if (!form) return;
      var home = form.nextSibling, closeBtn = form.querySelector(".booking-sheet-close");
      var close = function () {
        if (!form.classList.contains("is-sheet")) return;
        form.querySelectorAll("[data-booking-close]").forEach(function (b) { if (!form.querySelector(".booking-calendar").hidden) b.click(); });
        var menu = form.querySelector(".booking-menu"); if (menu && !menu.hidden) form.querySelector(".booking-guests-toggle").click();
        form.classList.remove("is-sheet");
        document.documentElement.classList.remove("has-booking-sheet");
        wrap.insertBefore(form, home);
        openBtn.setAttribute("aria-expanded", "false");
        openBtn.focus();
      };
      on(openBtn, "click", function () {
        document.body.appendChild(form);
        form.classList.add("is-sheet");
        document.documentElement.classList.add("has-booking-sheet");
        openBtn.setAttribute("aria-expanded", "true");
        var first = form.querySelector(".booking-date"); if (first) first.focus();
      });
      if (closeBtn) on(closeBtn, "click", close);
      on(document, "keydown", function (e) { if (e.key === "Escape" && form.classList.contains("is-sheet") && form.querySelector(".booking-calendar").hidden) close(); });
      on(window, "resize", function () { if (!matchMedia("(max-width: 699px)").matches) close(); });
      cleanups.push(close);
    });

    /* page Journal : le champ de photos du héros (survol) est retiré (Florian, 20/12) */

    /* --- bandes de photos : elles avancent avec le scroll (une sur deux dans l'autre sens), avec un amorti ;
       l'espace entre les photos change aussi pendant la traversée. Réglages en direct : panneau dialkit.js --- */
    var S = window.RUMAH_STRIP_PARAMS;
    document.documentElement.style.setProperty("--strip-scale", S.scale);
    var strips = Array.prototype.slice.call(document.querySelectorAll(".strip")).map(function (strip, i) {
      var track = strip.querySelector(".strip-track");
      return { el: strip, track: track, dir: strip.dataset.dir ? +strip.dataset.dir : (i % 2 ? 1 : -1), x: null, g: null,
               gap: track ? parseFloat(getComputedStyle(track).columnGap) || 0 : 0 };
    }).filter(function (s) { return s.track; });
    if (strips.length && !reduceMotion) {
      var stripRaf = null, stripPhone = window.matchMedia("(max-width: 810px)");
      var stripState = function (s) {
        var r = s.el.getBoundingClientRect(), vh = window.innerHeight;
        var p = Math.min(1, Math.max(0, (vh - r.top) / (vh + r.height)));   // 0 : la bande entre par le bas, 1 : elle sort par le haut
        p = p + (p * p * (3 - 2 * p) - p) * S.ease;                          // ease-in-out : démarre et finit en douceur
        var gap = stripPhone.matches ? s.gap : s.gap * (S.gapIn + (S.gapOut - S.gapIn) * p);   // espace entre les photos : de l'entrée à la sortie ; téléphone : fixe (Florian, 20/12)
        var n = s.track.children.length - 1;
        var base = s.track.scrollWidth - n * ((s.g === null ? s.gap : s.g) - s.gap);  // largeur sans l'effet d'espace (pas d'emballement)
        var travel = Math.max(0, (base - s.el.clientWidth) * S.travel);
        return { x: s.dir < 0 ? -p * travel : -(1 - p) * travel, g: gap };
      };
      var stripTick = function () {
        stripRaf = null;
        var moving = false, k = Math.min(Math.max(S.damping, 0.005), 1);
        strips.forEach(function (s) {
          var t = stripState(s);
          if (s.x === null) { s.x = t.x; s.g = t.g; }
          s.x += (t.x - s.x) * k;
          s.g += (t.g - s.g) * k;
          if (Math.abs(t.x - s.x) > 0.3 || Math.abs(t.g - s.g) > 0.1) moving = true; else { s.x = t.x; s.g = t.g; }
          s.track.style.transform = "translate3d(" + s.x.toFixed(1) + "px,0,0)";
          s.track.style.columnGap = s.g.toFixed(1) + "px";
        });
        if (moving) stripRaf = requestAnimationFrame(stripTick);
      };
      var stripKick = function () { if (!stripRaf) stripRaf = requestAnimationFrame(stripTick); };
      on(window, "scroll", stripKick, { passive: true });
      on(window, "resize", stripKick);
      on(window, "load", stripKick);
      on(window, "rumah:params", function () {
        document.documentElement.style.setProperty("--strip-scale", S.scale);
        stripKick();
      });
      stripKick();
      cleanups.push(function () { if (stripRaf) cancelAnimationFrame(stripRaf); });
    }
  }

  function reveal2D(canvas) {
    var ctx = canvas.getContext("2d");
    var photo = new Image();
    photo.onerror = function () { photo.onerror = null; photo.src = canvas.getAttribute("data-reveal"); };   // AVIF non lu : le WebP
    photo.src = canvas.getAttribute("data-reveal-avif") || canvas.getAttribute("data-reveal");
    var mask = document.createElement("canvas");
    var mctx = mask.getContext("2d");
    var points = [];
    var dpr = Math.min(window.devicePixelRatio || 1, 2);

    function size() {
      var r = canvas.getBoundingClientRect();
      canvas.width = mask.width = Math.round(r.width * dpr);
      canvas.height = mask.height = Math.round(r.height * dpr);
    }
    size();
    on(window, "resize", size);

    canvas.parentElement.addEventListener("pointermove", function (e) {
      var r = canvas.getBoundingClientRect();
      points.push({ x: (e.clientX - r.left) * dpr, y: (e.clientY - r.top) * dpr, t: performance.now() });
    });

    function draw() {
      if (!canvas.isConnected) return;   // la page a changé : on s'arrête
      var now = performance.now();
      points = points.filter(function (p) { return now - p.t < 1400; });
      mctx.clearRect(0, 0, mask.width, mask.height);
      points.forEach(function (p) {
        var life = 1 - (now - p.t) / 1400;
        var radius = 150 * dpr * (0.55 + 0.45 * life);
        var g = mctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, radius);
        g.addColorStop(0, "rgba(0,0,0," + life + ")");
        g.addColorStop(0.7, "rgba(0,0,0," + life * 0.8 + ")");
        g.addColorStop(1, "rgba(0,0,0,0)");
        mctx.fillStyle = g;
        mctx.beginPath(); mctx.arc(p.x, p.y, radius, 0, Math.PI * 2); mctx.fill();
      });
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      if (points.length && photo.complete && photo.naturalWidth) {
        var s = Math.max(canvas.width / photo.naturalWidth, canvas.height / photo.naturalHeight);
        var w = photo.naturalWidth * s, h = photo.naturalHeight * s;
        ctx.globalCompositeOperation = "source-over";
        ctx.drawImage(photo, (canvas.width - w) / 2, (canvas.height - h) / 2, w, h);
        ctx.globalCompositeOperation = "destination-in";
        ctx.drawImage(mask, 0, 0);
        ctx.globalCompositeOperation = "source-over";
      }
      requestAnimationFrame(draw);
    }
    requestAnimationFrame(draw);
  }

  /* =================== INTRO DE L'ACCUEIL =================== */
  /* 1re visite de la session (classe has-intro posée par la page) : un cadre de la taille de la vidéo du héros s'ouvre
     au centre de l'écran, les photos de la bande y défilent, il glisse à la place de la vidéo, puis le rideau se lève ;
     le logo et la vidéo démarrent alors (chargée pendant l'intro : pas d'image fixe entre les deux) */
  var root = document.documentElement;
  var introPending = root.classList.contains("has-intro");
  function afterIntro(fn) { if (introPending) document.addEventListener("rk:intro-done", fn, { once: true }); else fn(); }
  (function () {
    var intro = document.querySelector(".intro");
    if (!introPending || !intro) { root.classList.remove("has-intro", "intro-lock"); introPending = false; return; }
    try { sessionStorage.setItem("rk-intro", "1"); } catch (e) {}
    var frame = intro.querySelector(".intro-frame");
    var imgs = Array.prototype.slice.call(frame.querySelectorAll("img"));
    var target = document.querySelector(".hero-loop");
    var settled = false;
    function place() {   // le cadre prend la taille de la vidéo du héros, centré à l'écran ; une fois posé, sa place exacte
      if (!target) return;
      var r = target.getBoundingClientRect();
      var x = (window.innerWidth - r.width) / 2, y = (window.innerHeight - r.height) / 2;
      frame.style.left = x + "px"; frame.style.top = y + "px";
      frame.style.width = r.width + "px"; frame.style.height = r.height + "px"; frame.style.transform = "none";
      frame.style.translate = settled ? (r.left - x).toFixed(1) + "px " + (r.top - y).toFixed(1) + "px" : "0 0";
    }
    if (target && target.tagName === "VIDEO") target.preload = "auto";   // prête à jouer quand le rideau se lève
    place();
    window.addEventListener("resize", place);
    intro.addEventListener("wheel", function (e) { e.preventDefault(); }, { passive: false });   // pas de défilement pendant l'intro
    var smallIntro = window.matchMedia("(max-width: 810px)").matches;   // téléphone : le cadre est petit, les photos de 400 px suffisent (assets/img/s/)
    imgs.forEach(function (im) { var src = im.getAttribute("data-src"); im.src = smallIntro ? src.replace("img/bande-", "img/s/bande-") : src; });
    var loaded = Promise.all(imgs.map(function (im) { return im.decode ? im.decode().catch(function () {}) : Promise.resolve(); }));
    var cap = new Promise(function (r) { setTimeout(r, 2000); });   // connexion lente : on n'attend pas plus
    Promise.race([loaded, cap]).then(function () {
      var i = 0;
      imgs[0].classList.add("is-on");
      intro.classList.add("is-open");
      var t = setInterval(function () {
        imgs[i].classList.remove("is-on");
        i += 1;
        imgs[i].classList.add("is-on");
        if (i === imgs.length - 1) { clearInterval(t); setTimeout(settle, 300); }
      }, 120);
    });
    function settle() {   // le cadre glisse du centre à la place de la vidéo du héros
      settled = true; place();
      var d = parseFloat(getComputedStyle(root).getPropertyValue("--duration-intro-settle")) || 0.8;
      setTimeout(leave, d * 1000 + 100);
    }
    function leave() {
      place();
      root.classList.remove("intro-lock");
      introPending = false;
      document.dispatchEvent(new Event("rk:intro-done"));
      intro.classList.add("is-leaving");
      var done = function () { root.classList.remove("has-intro"); window.removeEventListener("resize", place); intro.remove(); };
      intro.addEventListener("transitionend", function (e) { if (e.target === intro) done(); });
      setTimeout(done, 2000);   // filet si transitionend ne vient pas
    }
  })();

  initPage();

  /* =================== CHANGEMENT DE PAGE =================== */

  var layer = document.querySelector(".page-transition");
  var PERSIST = ".page-transition, .site-nav, .nav-book, .video-card, .bottom-bar, .player, .cookie-bar, .cookie-panel";
  var canSwap = /^https?:$/.test(location.protocol) && window.fetch && window.DOMParser && history.pushState;
  var loadedScripts = {};
  Array.prototype.forEach.call(document.scripts, function (s) { if (s.src) loadedScripts[s.src] = true; });
  var navigating = false;

  function wait(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }

  // l'aplat descend et couvre la page (résolu quand l'écran est couvert)
  function cover() {
    if (!layer || reduceMotion) return Promise.resolve();
    return new Promise(function (resolve) {
      var done = false;
      function fin() { if (!done) { done = true; resolve(); } }
      layer.style.animation = "";
      layer.classList.add("is-leaving");
      layer.addEventListener("animationend", fin, { once: true });
      setTimeout(fin, 1300);                                   // filet de sécurité
    });
  }
  // l'aplat continue vers le bas et découvre la nouvelle page
  function uncover() {
    if (!layer) return;
    layer.classList.remove("is-leaving");
    layer.style.animation = "none";
    void layer.offsetWidth;
    layer.style.animation = "";
  }

  // charge les scripts propres à la nouvelle page (ex. la photo cachée de l'accueil), une seule fois chacun
  function loadScripts(list) {
    return list.reduce(function (chain, src) {
      return chain.then(function () {
        if (loadedScripts[src]) return;
        return new Promise(function (resolve) {
          var s = document.createElement("script");
          s.src = src;
          s.onload = s.onerror = function () { loadedScripts[src] = true; resolve(); };
          document.head.appendChild(s);
        });
      });
    }, Promise.resolve());
  }

  function swap(doc, url) {
    teardown();
    document.title = doc.title;
    var desc = doc.querySelector('meta[name="description"]'), here = document.querySelector('meta[name="description"]');
    if (desc && here) here.setAttribute("content", desc.getAttribute("content"));
    document.body.className = doc.body.className;

    // on retire le contenu de l'ancienne page, en gardant les éléments fixes
    Array.prototype.slice.call(document.body.children).forEach(function (el) {
      if (!el.matches(PERSIST)) el.remove();
    });
    // et on met celui de la nouvelle
    var scripts = [];
    Array.prototype.slice.call(doc.body.children).forEach(function (el) {
      if (el.matches(PERSIST)) return;
      el.querySelectorAll("script[src]").forEach(function (s) { scripts.push(s.src); });
      if (el.matches("script[src]")) { scripts.push(el.src); return; }
      document.body.appendChild(document.adoptNode(el));
    });

    // menu : l'intitulé de la nouvelle page
    var path = new URL(url).pathname.split("/").pop() || "index.html";
    var link = null;
    document.querySelectorAll(".site-nav a").forEach(function (a) {
      if ((a.getAttribute("href") || "") === path) link = a;
    });
    navSetCurrent(link);
    var book = document.querySelector(".nav-book");   // « Book now » est hors du menu : sa page en cours se règle à part
    if (book) { if (path === "book-now.html") book.setAttribute("aria-current", "page"); else book.removeAttribute("aria-current"); }

    var hash = new URL(url).hash;
    var target = hash && document.getElementById(decodeURIComponent(hash.slice(1)));
    smooth.stop();
    // nouvelle page : en haut, d'un coup (sans le défilement doux du CSS, que l'iPhone pouvait arrêter en route : Around us s'ouvrait sur le footer, Florian 20/12)
    var rootEl = document.documentElement, was = rootEl.style.scrollBehavior;
    rootEl.style.scrollBehavior = "auto";
    window.scrollTo({ top: target ? target.getBoundingClientRect().top + window.scrollY - (parseFloat(getComputedStyle(target).scrollMarginTop) || 0) : 0, left: 0, behavior: "instant" });
    rootEl.style.scrollBehavior = was;
    smooth.sync();
    return loadScripts(scripts);
  }

  function navigate(url, push) {
    if (navigating) return;
    navigating = true;
    var page = fetch(url, { credentials: "same-origin" }).then(function (r) {
      if (!r.ok) throw new Error(r.status);
      return r.text();
    }).then(function (html) {   // aperçu protégé par un code (tools/proteger.py) : la page suivante arrive chiffrée
      return window.rkUnlock ? window.rkUnlock(html) : html;
    });
    Promise.all([page, cover()]).then(function (res) {
      var doc = new DOMParser().parseFromString(res[0], "text/html");
      if (push) history.pushState({ rk: true }, "", url);
      return swap(doc, url);
    }).then(function () {
      initPage();
      uncover();
      navigating = false;
      document.dispatchEvent(new CustomEvent("rk:page"));   // mesure.js (page vue) et cookies.js (lien du pied de page)
    }).catch(function () {
      location.href = url;                                    // en cas de souci : changement de page classique
    });
  }

  // numéro à copier (Around us, footer) : au clic, il part dans le presse-papiers et « Copied » s'affiche à côté (Florian, 20/12)
  document.addEventListener("click", function (e) {
    var b = e.target.closest && e.target.closest("[data-copy]");
    if (!b) return;
    e.preventDefault();
    var text = b.getAttribute("data-copy");
    function done() {
      var tip = b.parentNode.querySelector(".copy-done");
      if (!tip) return;
      var l = document.documentElement.lang;
      tip.textContent = l === "fr" ? "Copié" : l === "id" ? "Disalin" : "Copied";
      tip.classList.add("is-on");
      clearTimeout(tip._t);
      tip._t = setTimeout(function () { tip.classList.remove("is-on"); }, 2000);
    }
    function fallback() {
      var t = document.createElement("textarea");
      t.value = text; t.setAttribute("readonly", ""); t.style.cssText = "position:fixed;top:0;left:0;opacity:0";
      document.body.appendChild(t); t.select();
      try { document.execCommand("copy"); } catch (err) {}
      t.remove(); done();
    }
    if (navigator.clipboard && window.isSecureContext) navigator.clipboard.writeText(text).then(done, fallback); else fallback();
  });

  if (layer) {
    if ("scrollRestoration" in history && canSwap) history.scrollRestoration = "manual";
    document.addEventListener("click", function (e) {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      var a = e.target.closest("a[href]");
      if (!a || a.target || a.hasAttribute("download")) return;
      // changement de langue : vrai rechargement (le menu et la barre du bas changent de langue aussi)
      if (a.hasAttribute("hreflang")) { e.preventDefault(); cover().then(function () { location.href = a.href; }); return; }
      if (a.protocol !== location.protocol || a.host !== location.host) return;      // lien externe
      if (a.pathname === location.pathname && a.hash) return;                       // ancre dans la page
      e.preventDefault();
      // le fond du menu se pose tout de suite sur la page demandée (il ne revient pas sur l'ancienne pendant la transition)
      var target = a.pathname.split("/").pop() || "index.html", navLink = null;
      document.querySelectorAll(".site-nav a").forEach(function (l) { if ((l.getAttribute("href") || "") === target) navLink = l; });
      if (navLink) navSetCurrent(navLink);
      if (canSwap) { navigate(a.href, true); return; }
      // depuis le Finder : changement de page classique, l'aplat couvre d'abord
      cover().then(function () { location.href = a.href; });
    });
    if (canSwap) {
      history.replaceState({ rk: true }, "", location.href);
      window.addEventListener("popstate", function () { navigate(location.href, false); });
    }
    // retour arrière depuis le cache : on relance la sortie de l'aplat
    window.addEventListener("pageshow", function (e) { if (e.persisted) uncover(); });
  }
})();
