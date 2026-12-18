/* Sons du site, façon gamelan balinais — fabriqués dans le navigateur (Web Audio), aucun fichier à charger.
   - lames de métal frappées (gangsa, bonang) : un son fondamental + les harmoniques « inharmoniques » d'une lame (× 2,76, 5,40, 8,93) ;
   - gamme pelog (selisir), celle du gong kebyar : ding, dong, deng, dung, dang ;
   - chaque note est jouée par deux instruments très légèrement désaccordés : le battement (« ombak ») typique de Bali.
   Où, et seulement là : survol du menu (une note douce par lien : passer d'un lien à l'autre fait une petite mélodie)
   et boutons qui mènent à Book now (une note au survol, deux notes et un gong très doux au clic).
   Bouton « Sound » dans la barre du bas, choix mémorisé. */
(function () {
  "use strict";
  var AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return;

  var KEY = "rk-son";
  var PELOG = [293.7, 311.1, 349.2, 415.3, 440];   // ding dong deng dung dang (environ)
  var OMBAK = 6;                                     // écart en Hz entre les deux instruments d'une paire : le battement
  var LABELS = { fr: ["Son", "Couper le son", "Activer le son"], id: ["Suara", "Matikan suara", "Nyalakan suara"] };
  var L = LABELS[document.documentElement.lang] || ["Sound", "Turn sound off", "Turn sound on"];

  var on = true;
  try { on = localStorage.getItem(KEY) !== "off"; } catch (e) {}

  var ctx = null, out = null;
  function audio() {
    if (ctx) { if (ctx.state === "suspended") ctx.resume(); return ctx; }
    ctx = new AC();
    out = ctx.createGain(); out.gain.value = 0.07;   // volume général, discret
    var tone = ctx.createBiquadFilter(); tone.type = "lowpass"; tone.frequency.value = 3500;   // aigus adoucis
    // un peu d'espace : une réverbération courte, faite de bruit qui s'éteint
    var verb = ctx.createConvolver(), len = Math.floor(ctx.sampleRate * 1.6), ir = ctx.createBuffer(2, len, ctx.sampleRate);
    for (var c = 0; c < 2; c++) { var d = ir.getChannelData(c); for (var i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3); }
    verb.buffer = ir;
    var wet = ctx.createGain(); wet.gain.value = 0.15;
    out.connect(tone); tone.connect(ctx.destination);
    out.connect(verb); verb.connect(wet); wet.connect(ctx.destination);
    return ctx;
  }

  // une lame frappée : f = note, v = force (0-1), dur = durée de résonance (s), t = départ (s, à partir de maintenant)
  function lame(f, v, dur, t) {
    var a = audio(), t0 = a.currentTime + (t || 0);
    [[1, 1], [2.76, 0.2], [5.4, 0.06], [8.93, 0.02]].forEach(function (p, k) {
      [0, OMBAK].forEach(function (dt) {
        var o = a.createOscillator(), g = a.createGain(), d = dur / (1 + k * 1.6);
        o.type = "sine"; o.frequency.value = f * p[0] + dt * p[0];
        g.gain.setValueAtTime(0.0001, t0);
        g.gain.exponentialRampToValueAtTime(v * p[1] * 0.5, t0 + 0.004);
        g.gain.exponentialRampToValueAtTime(0.0001, t0 + d);
        o.connect(g); g.connect(out); o.start(t0); o.stop(t0 + d + 0.05);
      });
    });
    // le coup du maillet : un souffle très court
    var n = a.createBufferSource(), b = a.createBuffer(1, Math.floor(a.sampleRate * 0.02), a.sampleRate), nd = b.getChannelData(0);
    for (var i = 0; i < nd.length; i++) nd[i] = (Math.random() * 2 - 1) * (1 - i / nd.length);
    var bp = a.createBiquadFilter(), ng = a.createGain();
    bp.type = "bandpass"; bp.frequency.value = f * 4; bp.Q.value = 2; ng.gain.value = v * 0.05;
    n.buffer = b; n.connect(bp); bp.connect(ng); ng.connect(out); n.start(t0);
  }

  // un petit gong (kempur) : grave, lent à venir, long, qui bat
  function gong(t) {
    var a = audio(), t0 = a.currentTime + (t || 0);
    [[98, 0.14], [101, 0.11], [196.5, 0.03], [294, 0.01]].forEach(function (p) {
      var o = a.createOscillator(), g = a.createGain();
      o.type = "sine"; o.frequency.setValueAtTime(p[0] * 1.02, t0); o.frequency.exponentialRampToValueAtTime(p[0], t0 + 0.25);
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(p[1], t0 + 0.03);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + 2.4);
      o.connect(g); g.connect(out); o.start(t0); o.stop(t0 + 3.3);
    });
  }

  var note = function (i, oct) { return PELOG[((i % 5) + 5) % 5] * (oct || 1) * Math.pow(2, Math.floor(i / 5)); };
  var SONS = {
    survol: function (i) { lame(note(i, 2), 0.18, 0.7); },                         // gangsa, à peine
    reserve: function () { gong(); lame(note(4), 0.25, 1.2, 0.02); lame(note(6), 0.2, 1.3, 0.14); },
    allume: function () { [0, 2, 4, 7].forEach(function (n, k) { lame(note(n, 2), 0.25, 1, k * 0.11); }); }
  };
  function joue(nom, i) { if (on) try { SONS[nom](i); } catch (e) {} }

  // le navigateur n'accepte le son qu'après un geste : on prépare tout au premier appui
  document.addEventListener("pointerdown", function () { if (on) audio(); }, { capture: true, passive: true });
  document.addEventListener("keydown", function () { if (on) audio(); }, { capture: true, passive: true });

  var CIBLES = '.site-nav a, a[href*="book-now"]';   // le menu et les boutons Book now, rien d'autre
  var dernier = null, quand = 0;
  document.addEventListener("pointerover", function (e) {
    if (e.pointerType !== "mouse" || !ctx) return;
    var el = e.target.closest && e.target.closest(CIBLES);
    if (!el || el === dernier || el.contains(e.relatedTarget)) return;
    var now = performance.now(); if (now - quand < 70) return;
    dernier = el; quand = now;
    var nav = el.closest(".site-nav"), i = nav ? Array.prototype.indexOf.call(nav.querySelectorAll("a"), el) : 4;
    joue("survol", i);
  }, true);
  document.addEventListener("pointerout", function (e) {
    if (dernier && !dernier.contains(e.relatedTarget)) dernier = null;
  }, true);

  document.addEventListener("click", function (e) {
    var t = e.target.closest ? e.target : e.target.parentElement;
    if (!t || t.closest(".bar-sound")) return;
    var el = t.closest('a[href*="book-now"]');   // au clic : seulement les boutons Book now
    if (el) joue("reserve");
  }, true);

  // le bouton dans la barre du bas (elle reste d'une page à l'autre)
  function bouton() {
    var bar = document.querySelector(".bottom-bar");
    if (!bar || bar.querySelector(".bar-sound")) return;
    var b = document.createElement("button");
    b.type = "button"; b.className = "bar-sound";
    b.innerHTML = '<span class="bar-sound-bars" aria-hidden="true"><i></i><i></i><i></i><i></i></span><span class="bar-sound-label">' + L[0] + "</span>";
    function sync() {
      b.setAttribute("aria-pressed", on ? "true" : "false");
      b.setAttribute("aria-label", on ? L[1] : L[2]);
      b.classList.toggle("is-on", on);
    }
    b.addEventListener("click", function () {
      on = !on;
      try { localStorage.setItem(KEY, on ? "on" : "off"); } catch (e) {}
      sync();
      if (on) joue("allume");
    });
    sync();
    bar.insertBefore(b, bar.firstChild);
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", bouton); else bouton();
})();
