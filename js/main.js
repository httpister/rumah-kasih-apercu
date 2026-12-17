/* Rumah Kasih — interactions du site (sans bibliothèque)

   Deux parties :
   - ce qui reste en place d'une page à l'autre (menu, réseaux, vidéo et barre du bas) : lancé une seule fois ;
   - ce qui appartient à la page (photos, bandes, apparitions…) : relancé à chaque changement de page.
   Sur un serveur (http), changer de page ne recharge pas tout : seul le contenu est remplacé,
   les éléments fixes ne bougent pas et la vidéo continue. Depuis le Finder (file://), le navigateur
   interdit ce mode : on recharge la page, mais le layer passe sous les éléments fixes. */
(function () {
  "use strict";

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
    var format = { year: "numeric", month: "long", day: "numeric" };
    if (!narrow.matches) format.weekday = "long";
    document.querySelectorAll("[data-date]").forEach(function (el) {
      el.textContent = now.toLocaleDateString(({ fr: "fr-FR", id: "id-ID" })[document.documentElement.lang] || "en-US", format);
    });
    document.querySelectorAll("[data-time]").forEach(function (el) {
      el.textContent = now.toLocaleTimeString("en-GB", { hour12: false });
    });
  }
  tick();
  setInterval(tick, 1000);

  /* --- smooth scroll (à la façon de Lenis, sans bibliothèque) ---
     la page garde son scroll natif (sticky, parallaxe et bandes continuent de marcher) ;
     la molette et le trackpad sont lissés : la page rejoint sa cible petit à petit.
     Pas sur écran tactile ni si l'on a demandé moins d'animations. Réglages : panneau dialkit.js */
  window.RUMAH_SCROLL_DEFAULTS = { lerp: 0.1, wheel: 1 };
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
     mouvement, tailles et commandes dans style.css (.player) ; ici, l'ouverture, les commandes et le carré « × »
     qui suit la souris. Le layer reste en place d'une page à l'autre, comme la carte. */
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
      '<button type="button" class="player-close" aria-label="' + T.close + '"></button>' +
      '<div class="player-body">' +
        '<div class="player-frame"><video class="player-video" playsinline preload="none"></video></div>' +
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
    var cursor = document.createElement("div");
    cursor.className = "player-cursor";
    cursor.setAttribute("aria-hidden", "true");
    cursor.innerHTML = '<svg viewBox="0 0 10 10"><path d="M1 1l8 8M9 1L1 9"/></svg>';
    document.body.appendChild(player);
    document.body.appendChild(cursor);

    var video = player.querySelector(".player-video");
    var closeBtn = player.querySelector(".player-close");
    var playBtn = player.querySelector(".player-play");
    var seek = player.querySelector(".player-seek");
    var fill = player.querySelector(".player-progress-fill");
    var fullBtn = player.querySelector(".player-fullscreen");
    var soundBtn = player.querySelector(".player-sound");
    var opener = null, closing = false, progressRaf = null;

    function isOpen() { return player.classList.contains("is-open"); }
    // quand les commandes apparaissent, le focus passe du layer au bouton lecture
    function focusPlay() { if (isOpen() && !closing && document.activeElement === player) playBtn.focus({ preventScroll: true }); }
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
        video.innerHTML = '<source src="' + base + '.webm" type="video/webm"><source src="' + base + '.mp4" type="video/mp4">';
        video.load();
      } else {
        video.currentTime = 0;
      }
      var title = card.querySelector(".video-card-title");
      player.setAttribute("aria-label", title ? title.firstChild.textContent.trim() : "Video");
      smooth.stop();
      root.classList.add("player-lock");
      player.classList.add("is-open");
      player.focus({ preventScroll: true });
      if (reduceMotion) focusPlay(); else setTimeout(focusPlay, 1500);   // d'ordinaire, focusPlay vient de transitionend (plus bas)
      video.muted = false; syncSound();
      play();
    }
    function close() {
      if (!isOpen() || closing) return;
      closing = true;
      player.classList.add("is-closing");
      cursor.classList.remove("is-on");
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
      setTimeout(done, 1200);   // filet si transitionend ne vient pas
    }

    document.addEventListener("click", function (e) {
      var card = e.target.closest && e.target.closest("[data-player-src]");
      if (!card) return;
      e.preventDefault();
      tx = cx = e.clientX; ty = cy = e.clientY; placeCursor();
      open(card);
      cursor.classList.toggle("is-on", fine && !!e.clientX);
    });
    closeBtn.addEventListener("click", close);
    video.addEventListener("click", function () { if (video.paused) play(); else video.pause(); });
    playBtn.addEventListener("click", function () { if (video.paused) play(); else video.pause(); });
    video.addEventListener("play", function () {
      player.classList.add("is-playing"); playBtn.setAttribute("aria-label", T.pause);
      if (!progressRaf) progressRaf = requestAnimationFrame(loop);
    });
    video.addEventListener("pause", function () { player.classList.remove("is-playing"); playBtn.setAttribute("aria-label", T.play); showProgress(); });
    video.addEventListener("ended", function () { player.classList.remove("is-playing"); playBtn.setAttribute("aria-label", T.play); });
    video.addEventListener("loadedmetadata", showProgress);
    video.addEventListener("timeupdate", function () { if (video.paused) showProgress(); });
    seek.addEventListener("input", function () { video.currentTime = parseFloat(seek.value) || 0; fill.style.setProperty("--progress", video.duration ? video.currentTime / video.duration : 0); });
    soundBtn.addEventListener("click", function () { video.muted = !video.muted; syncSound(); });
    fullBtn.addEventListener("click", function () {
      if (video.requestFullscreen) video.requestFullscreen().catch(function () {});
      else if (video.webkitEnterFullscreen) video.webkitEnterFullscreen();   // iPhone
    });

    // le layer garde la molette et le doigt : la page derrière ne défile pas
    player.addEventListener("wheel", function (e) { e.preventDefault(); }, { passive: false });
    player.addEventListener("touchmove", function (e) { if (e.target !== seek) e.preventDefault(); }, { passive: false });
    document.addEventListener("keydown", function (e) {
      if (!isOpen() || closing) return;
      if (e.key === "Escape") { e.preventDefault(); close(); return; }
      if (e.key === " " && e.target === video) { e.preventDefault(); playBtn.click(); }
      if (e.key !== "Tab") return;   // le clavier reste dans le lecteur
      var items = [playBtn, seek, fullBtn, soundBtn, closeBtn];
      var i = items.indexOf(document.activeElement);
      var next = e.shiftKey ? (i <= 0 ? items.length - 1 : i - 1) : (i === -1 || i === items.length - 1 ? 0 : i + 1);
      e.preventDefault(); items[next].focus();
    });

    // carré « × » : suit la souris avec un léger retard, visible seulement hors de la vidéo et des commandes
    var fine = window.matchMedia("(hover: hover) and (pointer: fine)").matches;
    var tx = 0, ty = 0, cx = 0, cy = 0, cursorRaf = null;
    function placeCursor() { cursor.style.transform = "translate3d(" + cx + "px," + cy + "px,0)"; }
    function follow() {
      cursorRaf = null;
      cx += (tx - cx) * 0.2; cy += (ty - cy) * 0.2;
      if (Math.abs(tx - cx) < 0.3 && Math.abs(ty - cy) < 0.3) { cx = tx; cy = ty; }
      placeCursor();
      if (cx !== tx || cy !== ty) cursorRaf = requestAnimationFrame(follow);
    }
    if (fine) {
      player.addEventListener("pointermove", function (e) {
        tx = e.clientX; ty = e.clientY;
        cursor.classList.toggle("is-on", e.target === closeBtn && !closing);
        if (!cursorRaf) cursorRaf = requestAnimationFrame(follow);
      });
      player.addEventListener("pointerleave", function () { cursor.classList.remove("is-on"); });
    }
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
      var atFooter = footer && footer.getBoundingClientRect().top <= window.innerHeight / 2;
      bar.classList.toggle("is-hidden", window.scrollY > 40 && !atFooter);
    };
    var queue = function () { if (!queued) { queued = true; requestAnimationFrame(sync); } };
    window.addEventListener("scroll", queue, { passive: true });
    window.addEventListener("resize", queue);
    sync();
  });

  /* --- carte vidéo (accueil, Villa) : elle s'efface quand le footer arrive à sa hauteur, et revient quand on remonte --- */
  document.querySelectorAll(".video-card").forEach(function (card) {
    var queued = false;
    var sync = function () {
      queued = false;
      var footer = document.querySelector(".site-footer");   // change à chaque page : on le cherche à chaque fois
      card.classList.toggle("is-away", !!footer && footer.getBoundingClientRect().top <= card.getBoundingClientRect().bottom);   // le haut du footer atteint la carte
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
    function moveTo(link) {
      if (!link) { ind.style.opacity = "0"; return; }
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
      a.addEventListener("mouseenter", function () { moveTo(a); });
      a.addEventListener("focus", function () { moveTo(a); });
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

  function initPage() {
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

    /* --- vidéos de la page : elles se chargent et jouent à l'approche, et se mettent en pause hors de l'écran --- */
    var lazyVideos = document.querySelectorAll("video[data-autoplay]");
    if (lazyVideos.length && "IntersectionObserver" in window) {
      var videoObserver = new IntersectionObserver(function (entries) {
        entries.forEach(function (entry) {
          var v = entry.target;
          if (entry.isIntersecting) { v.preload = "auto"; var p = v.play(); if (p && p.catch) p.catch(function () {}); }
          else if (!v.paused) v.pause();
        });
      }, { rootMargin: "600px 0px" });
      lazyVideos.forEach(function (v) { videoObserver.observe(v); });
      cleanups.push(function () { videoObserver.disconnect(); });
    } else {
      lazyVideos.forEach(function (v) { v.autoplay = true; v.play(); });
    }

    /* --- petite vidéo « The Endless Uluwatu » : visible (et lue) seulement sur Overview et Villas --- */
    document.querySelectorAll(".video-card video").forEach(function (v) {
      if (document.body.classList.contains("has-video-card")) { var p = v.play(); if (p && p.catch) p.catch(function () {}); }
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

    /* --- héros de l'accueil : la vidéo de la femme démarre à la fin de l'intro (qui se termine sur sa première image) ;
       mouvement réduit : elle reste sur cette image --- */
    document.querySelectorAll("video.hero-loop").forEach(function (v) {
      if (reduceMotion) return;
      afterIntro(function () { v.preload = "auto"; var p = v.play(); if (p && p.catch) p.catch(function () {}); });
    });

    /* --- héros de l'accueil : au scroll, la vidéo du centre remonte légèrement, au cinquième de la vitesse du scroll,
       pendant que la photo suivante arrive par le bas à pleine vitesse (propriété translate : n'interfère pas avec son centrage) --- */
    document.querySelectorAll(".hero-stack .hero-loop").forEach(function (v) {
      if (reduceMotion) return;
      var hero = v.closest(".hero"), queued = false;
      var move = function () {
        queued = false;
        var y = Math.min(window.scrollY, hero.offsetHeight);
        v.style.translate = "0 " + (-y * 0.2).toFixed(1) + "px";
      };
      on(window, "scroll", function () { if (!queued) { queued = true; requestAnimationFrame(move); } }, { passive: true });
      move();
      cleanups.push(function () { v.style.translate = ""; });
    });

    /* --- parallaxe : les photos glissent dans leur cadre au scroll --- */
    var parallax = document.querySelectorAll("[data-parallax]");
    if (parallax.length && !reduceMotion) {
      var ticking = false;
      var update = function () {
        var vh = window.innerHeight;
        parallax.forEach(function (el) {
          var box = el.parentElement.getBoundingClientRect();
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
      on(window, "resize", update);
      update();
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
    if (canvas && !reduceMotion && window.matchMedia("(hover: hover)").matches) {
      var revealSrc = window.RUMAH_REVEAL_SRC || canvas.getAttribute("data-reveal");  // la version intégrée passe aussi en file://
      // version WebGL (bords organiques, traînée liquide) ; si le navigateur la refuse, version 2D
      canvas.onRevealFail = function () {
        if (!canvas.isConnected) return;
        var fresh = canvas.cloneNode(false);
        canvas.parentNode.replaceChild(fresh, canvas);
        reveal2D(fresh);
      };
      if (!(window.RumahReveal && window.RumahReveal(canvas, revealSrc))) canvas.onRevealFail();
    }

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
      var stripRaf = null;
      var stripState = function (s) {
        var r = s.el.getBoundingClientRect(), vh = window.innerHeight;
        var p = Math.min(1, Math.max(0, (vh - r.top) / (vh + r.height)));   // 0 : la bande entre par le bas, 1 : elle sort par le haut
        p = p + (p * p * (3 - 2 * p) - p) * S.ease;                          // ease-in-out : démarre et finit en douceur
        var gap = s.gap * (S.gapIn + (S.gapOut - S.gapIn) * p);              // espace entre les photos : de l'entrée à la sortie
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
    photo.src = canvas.getAttribute("data-reveal");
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
  /* 1re visite de la session (classe has-intro posée par la page) : le cadre de l'image du héros s'ouvre,
     les photos de la bande y défilent, puis le rideau se lève ; le logo et la petite boucle démarrent alors */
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
    function place() {   // le cadre se pose exactement sur l'image du héros
      if (!target) return;
      var r = target.getBoundingClientRect();
      frame.style.cssText = "left:" + r.left + "px;top:" + r.top + "px;width:" + r.width + "px;height:" + r.height + "px;transform:none";
    }
    place();
    window.addEventListener("resize", place);
    intro.addEventListener("wheel", function (e) { e.preventDefault(); }, { passive: false });   // pas de défilement pendant l'intro
    imgs.forEach(function (im) { im.src = im.getAttribute("data-src"); });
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
        if (i === imgs.length - 1) { clearInterval(t); setTimeout(leave, 450); }   // la dernière = l'image du héros
      }, 120);
    });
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
  var PERSIST = ".page-transition, .site-nav, .video-card, .bottom-bar, .player, .player-cursor";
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

    var hash = new URL(url).hash;
    var target = hash && document.getElementById(decodeURIComponent(hash.slice(1)));
    smooth.stop();
    window.scrollTo(0, target ? target.getBoundingClientRect().top + window.scrollY - (parseFloat(getComputedStyle(target).scrollMarginTop) || 0) : 0);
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
    }).catch(function () {
      location.href = url;                                    // en cas de souci : changement de page classique
    });
  }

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
