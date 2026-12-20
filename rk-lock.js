/* Aperçu protégé par un code (copié à la racine de l'aperçu par tools/proteger.py, jamais servi par le vrai site).
   Chaque page HTML de l'aperçu contient sa vraie page chiffrée (AES-256-CBC, clé tirée du code par PBKDF2-SHA256).
   Le code n'est demandé qu'une fois : la clé reste dans ce navigateur (localStorage). main.js appelle window.rkUnlock
   pour déchiffrer les pages chargées sans rechargement. */
(function () {
  var STORE = "rk-apercu-cle";
  var DATA = /<script id="rk-data" type="application\/json">([\s\S]*?)<\/script>/;

  function bytes(b64) { var s = atob(b64), out = new Uint8Array(s.length); for (var i = 0; i < s.length; i++) out[i] = s.charCodeAt(i); return out; }
  function b64(buf) { var s = "", a = new Uint8Array(buf); for (var i = 0; i < a.length; i++) s += String.fromCharCode(a[i]); return btoa(s); }

  function decrypt(rawKey, data) {
    return crypto.subtle.importKey("raw", rawKey, "AES-CBC", false, ["decrypt"]).then(function (key) {
      return crypto.subtle.decrypt({ name: "AES-CBC", iv: bytes(data.iv) }, key, bytes(data.ct));
    }).then(function (plain) {
      var html = new TextDecoder().decode(plain);
      if (!/^\s*<!doctype html/i.test(html)) throw new Error("code");
      return html;
    });
  }

  function derive(code, data) {
    return crypto.subtle.importKey("raw", new TextEncoder().encode(code), "PBKDF2", false, ["deriveBits"]).then(function (base) {
      return crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt: bytes(data.salt), iterations: data.iter }, base, 256);
    });
  }

  function storedKey() { try { var k = localStorage.getItem(STORE); return k ? bytes(k) : null; } catch (e) { return null; } }

  // pour main.js : une page chargée sans rechargement est déchiffrée avec la clé gardée
  window.rkUnlock = function (html) {
    var m = DATA.exec(html);
    if (!m) return Promise.resolve(html);
    var key = storedKey();
    if (!key) return Promise.reject(new Error("code"));
    return decrypt(key, JSON.parse(m[1]));
  };

  var el = document.getElementById("rk-data");
  if (!el) return;
  var data = JSON.parse(el.textContent);

  // remplacer la page n'est possible qu'une fois sa lecture finie : sinon le navigateur ajoute le site à la suite
  // iPhone : une page écrite par document.write est d'abord mise en page sur 980 px (largeur d'ordinateur), avant que
  // sa balise viewport ne s'applique : RUMAH KASIH s'affichait un instant sur une ligne. La page reste donc cachée
  // jusqu'à ce qu'elle ait la largeur de l'écran et que main.js ait posé ses états de départ (Florian, 20/12).
  var HOLD = '<style id="rk-hold">html{visibility:hidden}</style><script>(function(){var n=0,done=false;' +
    'function release(){if(done)return;done=true;var s=document.getElementById("rk-hold");if(s)s.parentNode.removeChild(s);}' +
    'function check(){if(!matchMedia("(hover: none)").matches||document.documentElement.clientWidth<=screen.width+1||n++>90)release();else requestAnimationFrame(check);}' +
    'document.addEventListener("DOMContentLoaded",function(){requestAnimationFrame(function(){requestAnimationFrame(check);});});' +
    'setTimeout(release,3000);})();<\/script>';
  function show(html) {
    html = html.replace(/<head>/i, function (h) { return h + HOLD; });
    var go = function () { document.open(); document.write(html); document.close(); };
    if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", function () { setTimeout(go, 0); });
    else setTimeout(go, 0);
  }

  function ask() {
    var form = document.getElementById("rk-lock"), input = form.querySelector("input"), err = document.getElementById("rk-err"), btn = form.querySelector("button");
    form.hidden = false;
    input.focus();
    form.addEventListener("submit", function (e) {
      e.preventDefault();
      err.textContent = "";
      btn.disabled = true;
      var raw;
      derive(input.value.trim().toLowerCase(), data).then(function (bits) {
        raw = bits;
        return decrypt(bits, data);
      }).then(function (html) {
        try { localStorage.setItem(STORE, b64(raw)); } catch (e2) {}
        show(html);
      }).catch(function () {
        btn.disabled = false;
        err.textContent = err.getAttribute("data-msg");
        input.select();
      });
    });
  }

  var key = storedKey();
  if (key) decrypt(key, data).then(show).catch(function () { try { localStorage.removeItem(STORE); } catch (e) {} ask(); });
  else ask();
})();
