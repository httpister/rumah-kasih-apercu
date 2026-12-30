/* Rumah Kasih — accueil : la souris révèle la photo cachée.
   Même principe que l'accueil d'Immersive Garden : une traînée de pinceau
   (texture qui garde l'image précédente et s'efface peu à peu), des bords organiques
   tirés d'un bruit animé, et la photo révélée seulement à l'intérieur.
   WebGL pur, sans bibliothèque. Renvoie false si le WebGL n'est pas possible. */
/* réglages de l'effet (modifiables en direct par le panneau dialkit.js) */
window.RUMAH_REVEAL_DEFAULTS = {
  // valeurs choisies par Florian dans le panneau (15/12)
  size: 150, speedBoost: 185, strength: 0.46, core: 0.03,
  halfLife: 1.05, fade: 0.004, flow: 3.9, flowSpeed: 0.52, drift: 0.6,
  edgeLo: 0.6, edgeWidth: 0.025, noiseA: 0.6, scaleA: 3.2, speedA: 0.1, noiseB: 0.32, scaleB: 11, speedB: 0.2,
  refract: 0.03, rim: 0.12, zoom: 1, saturation: 1, brightness: 1
};
window.RUMAH_REVEAL_PARAMS = window.RUMAH_REVEAL_PARAMS || Object.assign({}, window.RUMAH_REVEAL_DEFAULTS);

window.RumahReveal = function (canvas, src) {
  "use strict";
  var P = window.RUMAH_REVEAL_PARAMS;
  var gl = canvas.getContext("webgl", { premultipliedAlpha: true, alpha: true, antialias: false });
  if (!gl) return false;

  var VERT = "attribute vec2 p; varying vec2 vUv; void main(){ vUv = p * 0.5 + 0.5; gl_Position = vec4(p, 0.0, 1.0); }";
  var NOISE = [
    "float hash(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }",
    "float noise(vec2 p){ vec2 i = floor(p), f = fract(p); vec2 u = f * f * (3.0 - 2.0 * f);",
    "  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x), u.y); }",
    "float fbm(vec2 p){ float v = 0.0, a = 0.5; for (int k = 0; k < 4; k++){ v += a * noise(p); p *= 2.03; a *= 0.5; } return v; }"
  ].join("\n");

  // 1. traînée : on reprend l'image précédente (légèrement déplacée, effet liquide), on l'efface un peu, on peint le pinceau
  var TRAIL = [
    "precision highp float;", NOISE,
    "varying vec2 vUv; uniform sampler2D uPrev; uniform vec2 uRes, uA, uB; uniform float uR, uDecay, uOn, uTime, uFlow, uFlowSpeed, uDrift, uFade, uStrength, uCore;",
    "float seg(vec2 p, vec2 a, vec2 b){ vec2 pa = p - a, ba = b - a; float h = clamp(dot(pa, ba) / max(dot(ba, ba), 1e-4), 0.0, 1.0); return length(pa - ba * h); }",
    "void main(){",
    "  vec2 flow = vec2(noise(vUv * 5.0 + uTime * uFlowSpeed), noise(vUv * 5.0 - uTime * uFlowSpeed + 7.0)) - 0.5;",
    "  float prev = texture2D(uPrev, vUv + flow * uFlow / uRes + vec2(0.0, uDrift) / uRes).r;",
    "  prev = max(prev * uDecay - uFade, 0.0);",
    "  float d = seg(vUv * uRes, uA, uB);",
    "  float brush = smoothstep(uR, uR * uCore, d) * uOn;",
    "  float v = prev + brush * (1.0 - prev) * uStrength;",
    "  gl_FragColor = vec4(v, v, v, 1.0);",
    "}"
  ].join("\n");

  // 2. rendu : bord organique (traînée + bruit), photo en « cover », petite réfraction près du bord
  var COMP = [
    "precision highp float;", NOISE,
    "varying vec2 vUv; uniform sampler2D uMask, uImg; uniform vec2 uRes, uImgSize; uniform float uTime, uEdgeLo, uEdgeW, uNoiseA, uScaleA, uSpeedA, uNoiseB, uScaleB, uSpeedB, uRefract, uRim, uZoom, uSat, uBright;",
    "void main(){",
    "  float m = texture2D(uMask, vUv).r;",
    "  vec2 q = vUv * vec2(uRes.x / uRes.y, 1.0);",
    "  float n = fbm(q * uScaleA + vec2(uTime * uSpeedA * 0.8, -uTime * uSpeedA * 1.1));",
    "  float g = fbm(q * uScaleB - uTime * uSpeedB);",
    "  float edge = m + (n - 0.5) * uNoiseA + (g - 0.5) * uNoiseB;",
    "  float a = smoothstep(uEdgeLo, uEdgeLo + uEdgeW, edge);",
    "  float rim = a * (1.0 - a) * 4.0;",
    "  float s = max(uRes.x / uImgSize.x, uRes.y / uImgSize.y);",
    "  vec2 uv = (vUv - 0.5) * uRes / (uImgSize * s * uZoom) + 0.5;",
    "  uv += (vec2(n, g) - 0.5) * uRefract * rim;",
    "  vec3 c = texture2D(uImg, uv).rgb;",
    "  c = mix(vec3(dot(c, vec3(0.299, 0.587, 0.114))), c, uSat) * uBright;",
    "  c *= 1.0 + rim * uRim;",
    "  gl_FragColor = vec4(c * a, a);",
    "}"
  ].join("\n");

  function shader(type, srcCode) {
    var s = gl.createShader(type); gl.shaderSource(s, srcCode); gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
    return s;
  }
  function program(frag) {
    var p = gl.createProgram();
    gl.attachShader(p, shader(gl.VERTEX_SHADER, VERT)); gl.attachShader(p, shader(gl.FRAGMENT_SHADER, frag));
    gl.bindAttribLocation(p, 0, "p"); gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
    var u = {}, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
    for (var i = 0; i < n; i++) { var name = gl.getActiveUniform(p, i).name; u[name] = gl.getUniformLocation(p, name); }
    return { p: p, u: u };
  }
  function texture() {
    var t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    return t;
  }

  var trail, comp;
  try { trail = program(TRAIL); comp = program(COMP); } catch (e) { return false; }

  var buf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, buf);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);

  // deux textures de traînée qui se répondent (ping-pong), à demi-résolution
  var targets = [0, 1].map(function () { var t = texture(), f = gl.createFramebuffer(); return { t: t, f: f, w: 0, h: 0 }; });
  var imgTex = texture(), imgW = 1, imgH = 1, imgReady = false;
  var dpr = Math.min(window.devicePixelRatio || 1, 1.5), TRAIL_SCALE = 0.5;
  var W = 1, H = 1, TW = 1, TH = 1;

  function resize() {
    var r = canvas.getBoundingClientRect();
    W = Math.max(1, Math.round(r.width * dpr)); H = Math.max(1, Math.round(r.height * dpr));
    canvas.width = W; canvas.height = H;
    TW = Math.max(1, Math.round(r.width * TRAIL_SCALE)); TH = Math.max(1, Math.round(r.height * TRAIL_SCALE));
    targets.forEach(function (tg) {
      gl.bindTexture(gl.TEXTURE_2D, tg.t);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, TW, TH, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
      gl.bindFramebuffer(gl.FRAMEBUFFER, tg.f);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tg.t, 0);
      gl.clearColor(0, 0, 0, 1); gl.clear(gl.COLOR_BUFFER_BIT);
    });
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  }

  // la photo : sur une page ouverte depuis le Finder, le navigateur refuse de la donner au WebGL → on rend la main
  var ok = true;
  var photo = new Image();
  photo.onload = function () {
    try {
      gl.bindTexture(gl.TEXTURE_2D, imgTex);
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, photo);
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
      imgW = photo.naturalWidth; imgH = photo.naturalHeight; imgReady = true;
    } catch (e) { ok = false; if (canvas.onRevealFail) canvas.onRevealFail(); }
  };
  photo.onerror = function () { photo.onerror = null; photo.src = canvas.getAttribute("data-reveal"); };   // AVIF non lu : le WebP
  photo.src = src;

  // souris
  var mouse = { x: 0, y: 0, px: 0, py: 0, inside: false, seen: false };
  var host = canvas.parentElement;
  host.addEventListener("pointermove", function (e) {
    var r = canvas.getBoundingClientRect();
    mouse.x = (e.clientX - r.left) * TRAIL_SCALE; mouse.y = (r.bottom - e.clientY) * TRAIL_SCALE;
    if (!mouse.seen) { mouse.px = mouse.x; mouse.py = mouse.y; mouse.seen = true; }
    mouse.inside = true;
  });
  host.addEventListener("pointerleave", function () { mouse.inside = false; });

  resize();
  window.addEventListener("resize", resize);

  var cur = 0, last = performance.now(), t0 = last, visible = true;
  if ("IntersectionObserver" in window) {
    new IntersectionObserver(function (en) { visible = en[0].isIntersecting; }).observe(canvas);
  }

  function frame(now) {
    // la page a changé sans rechargement : on s'arrête et on libère la carte graphique
    if (!canvas.isConnected) {
      window.removeEventListener("resize", resize);
      var lose = gl.getExtension("WEBGL_lose_context"); if (lose) lose.loseContext();
      return;
    }
    requestAnimationFrame(frame);
    if (!ok || !visible) return;
    var dt = Math.min((now - last) / 1000, 0.05); last = now;
    var time = (now - t0) / 1000;
    var speed = Math.hypot(mouse.x - mouse.px, mouse.y - mouse.py) / Math.max(dt, 1e-3);

    // traînée
    var src = targets[cur], dst = targets[1 - cur];
    gl.bindFramebuffer(gl.FRAMEBUFFER, dst.f); gl.viewport(0, 0, TW, TH);
    gl.useProgram(trail.p);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, src.t); gl.uniform1i(trail.u.uPrev, 0);
    gl.uniform2f(trail.u.uRes, TW, TH);
    gl.uniform2f(trail.u.uA, mouse.px, mouse.py); gl.uniform2f(trail.u.uB, mouse.x, mouse.y);
    // pinceau d'environ 200 px (pour un écran de 1440), un peu plus large quand la souris va vite
    var cssW = TW / TRAIL_SCALE, k = Math.min(Math.max(cssW / 1440, 0.6), 1.4);
    gl.uniform1f(trail.u.uR, (P.size + Math.min(speed / TRAIL_SCALE / 60, P.speedBoost)) * k * TRAIL_SCALE);
    gl.uniform1f(trail.u.uDecay, Math.pow(0.5, dt / Math.max(P.halfLife, 0.01)));  // la trace perd la moitié de sa force en P.halfLife s
    gl.uniform1f(trail.u.uFlow, P.flow); gl.uniform1f(trail.u.uFlowSpeed, P.flowSpeed); gl.uniform1f(trail.u.uDrift, P.drift);
    gl.uniform1f(trail.u.uFade, P.fade); gl.uniform1f(trail.u.uStrength, P.strength); gl.uniform1f(trail.u.uCore, P.core);
    gl.uniform1f(trail.u.uOn, mouse.inside && mouse.seen ? 1 : 0);
    gl.uniform1f(trail.u.uTime, time);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    cur = 1 - cur;
    mouse.px = mouse.x; mouse.py = mouse.y;

    // rendu
    gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, W, H);
    gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
    if (!imgReady) return;
    gl.useProgram(comp.p);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, targets[cur].t); gl.uniform1i(comp.u.uMask, 0);
    gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, imgTex); gl.uniform1i(comp.u.uImg, 1);
    gl.uniform2f(comp.u.uRes, W, H); gl.uniform2f(comp.u.uImgSize, imgW, imgH);
    gl.uniform1f(comp.u.uTime, time);
    gl.uniform1f(comp.u.uEdgeLo, P.edgeLo); gl.uniform1f(comp.u.uEdgeW, Math.max(P.edgeWidth, 0.001));
    gl.uniform1f(comp.u.uNoiseA, P.noiseA); gl.uniform1f(comp.u.uScaleA, P.scaleA); gl.uniform1f(comp.u.uSpeedA, P.speedA);
    gl.uniform1f(comp.u.uNoiseB, P.noiseB); gl.uniform1f(comp.u.uScaleB, P.scaleB); gl.uniform1f(comp.u.uSpeedB, P.speedB);
    gl.uniform1f(comp.u.uRefract, P.refract); gl.uniform1f(comp.u.uRim, P.rim); gl.uniform1f(comp.u.uZoom, P.zoom);
    gl.uniform1f(comp.u.uSat, P.saturation); gl.uniform1f(comp.u.uBright, P.brightness);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
  requestAnimationFrame(frame);
  return true;
};
