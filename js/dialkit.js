/* Rumah Kasih — panneau de réglages façon DialKit.
   - effet curseur du hero (accueil) ;
   - bandes de photos qui défilent au scroll (toutes les pages qui en ont).
   S'ouvre avec la touche D, ou en ajoutant ?dialkit à l'adresse.
   Les réglages s'appliquent en direct, sont gardés dans ce navigateur (localStorage),
   et « Copier » donne les valeurs à reporter dans le site. */
(function () {
  "use strict";

  // effet curseur : on reprend les réglages gardés dans ce navigateur
  if (window.RUMAH_REVEAL_DEFAULTS) {
    try {
      var saved = JSON.parse(localStorage.getItem("rumah-reveal-dialkit") || "null");
      if (saved) Object.keys(window.RUMAH_REVEAL_DEFAULTS).forEach(function (k) { if (typeof saved[k] === "number") window.RUMAH_REVEAL_PARAMS[k] = saved[k]; });
    } catch (e) {}
  }

  var REVEAL_GROUPS = [
    ["Pinceau", [
      ["size", "Taille", 40, 500, 5, "px"],
      ["speedBoost", "Grossit avec la vitesse", 0, 300, 5, "px"],
      ["strength", "Force du trait", 0.05, 1, 0.01],
      ["core", "Cœur plein", 0, 0.9, 0.01]
    ]],
    ["Traînée", [
      ["halfLife", "Durée de la trace", 0.1, 3, 0.05, "s"],
      ["fade", "Effacement final", 0, 0.03, 0.001],
      ["flow", "Effet liquide", 0, 15, 0.1],
      ["flowSpeed", "Vitesse du liquide", 0, 2, 0.01],
      ["drift", "Montée de la trace", -3, 3, 0.05]
    ]],
    ["Bord organique", [
      ["edgeLo", "Seuil d'apparition", 0.05, 0.9, 0.01],
      ["edgeWidth", "Douceur du bord", 0.005, 0.5, 0.005],
      ["noiseA", "Grandes formes : force", 0, 1.5, 0.01],
      ["scaleA", "Grandes formes : taille", 0.5, 12, 0.1],
      ["speedA", "Grandes formes : vitesse", 0, 1, 0.01],
      ["noiseB", "Petits détails : force", 0, 1, 0.01],
      ["scaleB", "Petits détails : taille", 2, 40, 0.5],
      ["speedB", "Petits détails : vitesse", 0, 2, 0.01]
    ]],
    ["Photo", [
      ["refract", "Réfraction au bord", 0, 0.2, 0.005],
      ["rim", "Lueur au bord", 0, 1, 0.01],
      ["zoom", "Zoom", 1, 1.5, 0.01],
      ["saturation", "Saturation", 0, 1.5, 0.01],
      ["brightness", "Luminosité", 0.5, 1.5, 0.01]
    ]]
  ];

  var STRIP_GROUPS = [
    ["Mouvement", [
      ["travel", "Distance parcourue", 0, 1, 0.01],
      ["ease", "Douceur départ / arrivée", 0, 1, 0.01],
      ["damping", "Réactivité (petit = plus fluide)", 0.01, 0.3, 0.005]
    ]],
    ["Espaces entre les photos", [
      ["gapIn", "À l'entrée de l'écran", 0, 4, 0.05, "×"],
      ["gapOut", "À la sortie de l'écran", 0, 4, 0.05, "×"]
    ]],
    ["Photos", [
      ["scale", "Taille", 0.5, 2, 0.01, "×"]
    ]]
  ];

  var BLOB_GROUPS = [
    ["Forme", [
      ["sizeIn", "Taille à l'entrée / sortie", 0.2, 1.2, 0.01, "×"],
      ["sizeMid", "Taille au milieu", 0.3, 1.5, 0.01, "×"],
      ["stretch", "Étirement vertical", 0.5, 2, 0.01, "×"],
      ["points", "Nombre de bosses", 4, 16, 1]
    ]],
    ["Ondulation", [
      ["amp", "Grandes ondulations", 0, 0.4, 0.005],
      ["detail", "Petites ondulations", 0, 0.15, 0.005],
      ["morph", "Déformation au scroll", 0, 5, 0.05],
      ["drift", "Mouvement au repos", 0, 1, 0.01, "/s"],
      ["damping", "Réactivité (petit = plus fluide)", 0.01, 0.3, 0.005]
    ]]
  ];

  var SCROLL_GROUPS = [
    ["Smooth scroll", [
      ["lerp", "Fluidité (petit = plus glissé)", 0.02, 0.4, 0.005],
      ["wheel", "Vitesse de la molette", 0.3, 3, 0.05, "×"]
    ]]
  ];

  // les sections présentes sur la page
  function sections() {
    var out = [];
    if (document.querySelector(".hero-reveal") && window.RUMAH_REVEAL_DEFAULTS) out.push({
      title: "Effet curseur du hero", key: "rumah-reveal-dialkit", groups: REVEAL_GROUPS, open: false,  // déjà réglé : replié
      P: window.RUMAH_REVEAL_PARAMS, DEF: window.RUMAH_REVEAL_DEFAULTS
    });
    if (document.querySelector(".strip") && window.RUMAH_STRIP_DEFAULTS) out.push({
      title: "Bandes de photos au scroll", key: "rumah-strip-dialkit", groups: STRIP_GROUPS,
      P: window.RUMAH_STRIP_PARAMS, DEF: window.RUMAH_STRIP_DEFAULTS
    });
    if (document.querySelector("[data-blob]") && window.RUMAH_BLOB_DEFAULTS) out.push({
      title: "Masque organique (accueil)", key: "rumah-blob-dialkit", groups: BLOB_GROUPS,
      P: window.RUMAH_BLOB_PARAMS, DEF: window.RUMAH_BLOB_DEFAULTS
    });
    if (window.RUMAH_SCROLL_DEFAULTS) out.push({
      title: "Smooth scroll (tout le site)", key: "rumah-scroll-dialkit", groups: SCROLL_GROUPS,
      P: window.RUMAH_SCROLL_PARAMS, DEF: window.RUMAH_SCROLL_DEFAULTS
    });
    return out;
  }

  var CSS = [
    ".dk{position:fixed;top:72px;right:16px;z-index:60;width:300px;max-height:calc(100vh - 150px);overflow:auto;",
    "background:rgba(23,23,23,.92);-webkit-backdrop-filter:blur(14px);backdrop-filter:blur(14px);color:#c2b6b0;",
    "border:1px solid rgba(194,182,176,.12);border-radius:10px;font:13px/1.4 'Futura PT Book',Futura,sans-serif;box-shadow:0 12px 40px rgba(0,0,0,.4)}",
    ".dk[hidden]{display:none}",
    ".dk-head{position:sticky;top:0;display:flex;align-items:center;justify-content:space-between;padding:12px 14px;background:rgba(23,23,23,.96);border-bottom:1px solid rgba(194,182,176,.1);z-index:1}",
    ".dk-head b{font-family:'Futura PT Medium',Futura,sans-serif;font-weight:450;letter-spacing:.02em}",
    ".dk-x{all:unset;cursor:pointer;opacity:.6;padding:2px 6px}.dk-x:hover,.dk-x:focus-visible{opacity:1}",
    ".dk details{border-bottom:1px solid rgba(194,182,176,.08)}",
    ".dk summary{cursor:pointer;padding:10px 14px;list-style:none;opacity:.8;font-size:12px;text-transform:uppercase;letter-spacing:.06em}",
    ".dk summary::-webkit-details-marker{display:none}.dk summary::before{content:'+ ';opacity:.6}.dk details[open] summary::before{content:'− '}",
    ".dk-row{padding:4px 14px 10px}",
    ".dk-top{display:flex;justify-content:space-between;gap:8px;margin-bottom:4px}",
    ".dk-top span:last-child{font-variant-numeric:tabular-nums;opacity:.7;cursor:pointer}",
    ".dk-top span.is-changed{opacity:1;color:#e8ddd7}",
    ".dk input[type=range]{width:100%;height:18px;margin:0;-webkit-appearance:none;appearance:none;background:transparent;cursor:pointer}",
    ".dk input[type=range]::-webkit-slider-runnable-track{height:3px;border-radius:2px;background:linear-gradient(to right,#c2b6b0 var(--p),rgba(194,182,176,.18) var(--p))}",
    ".dk input[type=range]::-webkit-slider-thumb{-webkit-appearance:none;width:13px;height:13px;margin-top:-5px;border-radius:50%;background:#c2b6b0;border:2px solid #171717}",
    ".dk input[type=range]::-moz-range-track{height:3px;border-radius:2px;background:rgba(194,182,176,.18)}",
    ".dk input[type=range]::-moz-range-progress{height:3px;background:#c2b6b0}",
    ".dk input[type=range]::-moz-range-thumb{width:11px;height:11px;border-radius:50%;background:#c2b6b0;border:2px solid #171717}",
    ".dk input[type=range]:focus-visible{outline:1px solid #c2b6b0;outline-offset:2px}",
    ".dk-foot{position:sticky;bottom:0;display:flex;gap:8px;padding:12px 14px;background:rgba(23,23,23,.96);border-top:1px solid rgba(194,182,176,.1)}",
    ".dk-foot button{all:unset;flex:1;text-align:center;cursor:pointer;padding:8px 0;border-radius:4px;background:#c2b6b0;color:#1d1d1d;font-size:12px}",
    ".dk-foot button+button{background:transparent;color:#c2b6b0;border:1px solid rgba(194,182,176,.3)}",
    ".dk-foot button:hover,.dk-foot button:focus-visible{filter:brightness(1.1)}",
    ".dk-hint{padding:8px 14px 0;font-size:11px;opacity:.5}",
    ".dk-sec{padding:16px 14px 6px;font-family:'Futura PT Medium',Futura,sans-serif;font-weight:450;border-top:1px solid rgba(194,182,176,.14);margin-top:6px}",
    ".dk-sec-foot{display:flex;gap:8px;padding:4px 14px 14px}",
    ".dk-sec-foot button{all:unset;flex:1;text-align:center;cursor:pointer;padding:7px 0;border-radius:4px;font-size:12px;background:#c2b6b0;color:#1d1d1d}",
    ".dk-sec-foot button+button{background:transparent;color:#c2b6b0;border:1px solid rgba(194,182,176,.3)}",
    ".dk-sec-foot button:hover,.dk-sec-foot button:focus-visible{filter:brightness(1.1)}"
  ].join("");

  var panel = null;

  function fmt(v, step) { var d = (String(step).split(".")[1] || "").length; return Number(v).toFixed(d); }

  function section(sec) {
    var inputs = {}, P = sec.P, DEF = sec.DEF;
    var save = function () {
      try { localStorage.setItem(sec.key, JSON.stringify(P)); } catch (e) {}
      window.dispatchEvent(new Event("rumah:params"));
    };
    var paint = function (k) {
      var it = inputs[k]; var min = +it.range.min, max = +it.range.max;
      it.range.value = P[k];
      it.range.style.setProperty("--p", Math.min(100, Math.max(0, (P[k] - min) / (max - min) * 100)) + "%");
      it.out.textContent = fmt(P[k], it.step) + (it.unit ? " " + it.unit : "");
      it.out.classList.toggle("is-changed", P[k] !== DEF[k]);
    };
    var h = document.createElement("p"); h.className = "dk-sec"; h.textContent = sec.title; panel.appendChild(h);
    sec.groups.forEach(function (g) {
      var det = document.createElement("details"); det.open = sec.open !== false;
      var sum = document.createElement("summary"); sum.textContent = g[0]; det.appendChild(sum);
      g[1].forEach(function (d) {
        var k = d[0], id = "dk-" + sec.key + "-" + k;
        var row = document.createElement("div"); row.className = "dk-row";
        var top = document.createElement("div"); top.className = "dk-top";
        var lab = document.createElement("label"); lab.textContent = d[1]; lab.htmlFor = id;
        var out = document.createElement("span"); out.title = "Revenir à " + DEF[k];
        top.appendChild(lab); top.appendChild(out);
        var r = document.createElement("input"); r.type = "range"; r.id = id;
        r.min = d[2]; r.max = d[3]; r.step = d[4];
        r.addEventListener("input", function () { P[k] = parseFloat(r.value); paint(k); save(); });
        out.addEventListener("click", function () { P[k] = DEF[k]; paint(k); save(); });
        row.appendChild(top); row.appendChild(r); det.appendChild(row);
        inputs[k] = { range: r, out: out, step: d[4], unit: d[5] };
        paint(k);
      });
      panel.appendChild(det);
    });
    var foot = document.createElement("div"); foot.className = "dk-sec-foot";
    var copy = document.createElement("button"); copy.type = "button"; copy.textContent = "Copier les valeurs";
    copy.addEventListener("click", function () {
      var txt = sec.title + "\n" + JSON.stringify(P, null, 2);
      var done = function () { copy.textContent = "Copié ✓"; setTimeout(function () { copy.textContent = "Copier les valeurs"; }, 1500); };
      if (navigator.clipboard && window.isSecureContext) navigator.clipboard.writeText(txt).then(done, function () { window.prompt("Valeurs :", txt); });
      else window.prompt("Valeurs :", txt);
    });
    var reset = document.createElement("button"); reset.type = "button"; reset.textContent = "Réinitialiser";
    reset.addEventListener("click", function () { Object.assign(P, DEF); Object.keys(inputs).forEach(paint); save(); });
    foot.appendChild(copy); foot.appendChild(reset); panel.appendChild(foot);
  }

  function build() {
    var secs = sections();
    if (!secs.length) return;
    if (!document.getElementById("dk-style")) {
      var st = document.createElement("style"); st.id = "dk-style"; st.textContent = CSS; document.head.appendChild(st);
    }
    panel = document.createElement("aside");
    panel.className = "dk"; panel.setAttribute("aria-label", "Réglages des effets");
    var head = document.createElement("div"); head.className = "dk-head";
    head.innerHTML = "<b>Réglages</b>";
    var x = document.createElement("button"); x.className = "dk-x"; x.type = "button"; x.textContent = "✕"; x.setAttribute("aria-label", "Fermer");
    x.addEventListener("click", toggle); head.appendChild(x); panel.appendChild(head);
    var hint = document.createElement("p"); hint.className = "dk-hint";
    hint.textContent = "Touche D pour ouvrir / fermer. Clic sur une valeur : retour à l'origine.";
    panel.appendChild(hint);
    secs.forEach(section);
    document.body.appendChild(panel);
  }

  function toggle() {
    if (!panel || !panel.isConnected) { build(); return; }     // après un changement de page, le panneau est refait
    panel.hidden = !panel.hidden;
  }

  document.addEventListener("keydown", function (e) {
    if (e.key !== "d" && e.key !== "D") return;
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    var t = e.target; if (t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName) && t.type !== "range")) return;
    toggle();
  });
  if (/[?&#]dialkit\b/.test(location.search + location.hash)) {
    if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", toggle); else toggle();
  }
})();
