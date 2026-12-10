// Portfolio — verre liquide, navigation latérale, retour en haut, impression du CV
(function () {
  "use strict";

  var reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  /* ---------- Verre liquide : réfraction des bords ----------
     Chaque élément en verre reçoit un filtre SVG avec une carte de déplacement
     calculée à sa taille et à son arrondi : neutre au centre, de plus en plus
     forte vers le bord, comme une lentille épaisse. Le fond est « tiré » vers
     l'intérieur près des arêtes. Seul Chromium sait appliquer un filtre SVG en
     backdrop-filter ; ailleurs, le verre reste clair avec ses reflets (CSS). */
  var brands = navigator.userAgentData && navigator.userAgentData.brands;
  // userAgentData n'existe qu'en contexte sécurisé (https, localhost, fichier) : on garde un repli
  var isChromium = brands
    ? brands.some(function (b) { return /Chromium/.test(b.brand); })
    : !!window.chrome && /Chrome\//.test(navigator.userAgent);

  if (isChromium && window.ResizeObserver) {
    var NS = "http://www.w3.org/2000/svg";
    var defs = document.createElementNS(NS, "svg");
    defs.setAttribute("width", "0");
    defs.setAttribute("height", "0");
    defs.setAttribute("aria-hidden", "true");
    defs.style.position = "absolute";
    document.body.appendChild(defs);

    var count = 0;
    var canvas = document.createElement("canvas");
    var ctx = canvas.getContext("2d");

    // carte de déplacement : R = décalage horizontal, G = vertical (128 = aucun)
    function lensMap(w, h, radius, band) {
      canvas.width = w;
      canvas.height = h;
      var img = ctx.createImageData(w, h);
      var d = img.data;
      var hx = w / 2 - radius, hy = h / 2 - radius;
      for (var y = 0; y < h; y++) {
        var py = y + 0.5 - h / 2, ay = Math.abs(py), sy = py < 0 ? -1 : 1;
        var qy = ay - hy;
        for (var x = 0; x < w; x++) {
          var i = (y * w + x) * 4;
          var px = x + 0.5 - w / 2, ax = Math.abs(px), sx = px < 0 ? -1 : 1;
          var qx = ax - hx;
          var dist, nx, ny;
          if (qx > 0 && qy > 0) {            // coin arrondi
            var len = Math.sqrt(qx * qx + qy * qy);
            dist = radius - len; nx = qx / len; ny = qy / len;
          } else if (qx > qy) {              // bord gauche ou droit
            dist = radius - qx; nx = 1; ny = 0;
          } else {                           // bord haut ou bas
            dist = radius - qy; nx = 0; ny = 1;
          }
          var r = 128, g = 128;
          if (dist >= 0 && dist < band) {
            var t = 1 - dist / band;         // 1 sur l'arête, 0 à l'intérieur
            var m = t * t * (1.6 - 0.6 * t); // montée douce puis forte au bord
            r = 128 - 127 * sx * nx * m;     // vers l'intérieur
            g = 128 - 127 * sy * ny * m;
          }
          d[i] = r; d[i + 1] = g; d[i + 2] = 128; d[i + 3] = 255;
        }
      }
      ctx.putImageData(img, 0, 0);
      return canvas.toDataURL("image/png");
    }

    function refract(el) {
      var w = el.offsetWidth, h = el.offsetHeight;
      if (!w || !h) return;
      var key = w + "x" + h;
      if (el._lgKey === key) return;
      el._lgKey = key;

      var cs = getComputedStyle(el);
      var radius = Math.min(parseFloat(cs.borderTopLeftRadius) || 0, w / 2, h / 2);
      var small = Math.min(w, h) < 90;
      // largeur de la zone bombée et force de la déviation
      var band = Math.max(10, Math.min(small ? Math.min(w, h) * 0.42 : radius * 1.25, 44, Math.min(w, h) / 2));
      var scale = Math.round(band * (small ? 1.6 : 1.5));

      if (!el._lgFilter) {
        var id = "lg-" + (++count);
        var f = document.createElementNS(NS, "filter");
        f.setAttribute("id", id);
        f.setAttribute("filterUnits", "userSpaceOnUse");
        f.setAttribute("primitiveUnits", "userSpaceOnUse");
        f.setAttribute("color-interpolation-filters", "sRGB");
        var im = document.createElementNS(NS, "feImage");
        im.setAttribute("result", "map");
        im.setAttribute("preserveAspectRatio", "none");
        var dm = document.createElementNS(NS, "feDisplacementMap");
        dm.setAttribute("in", "SourceGraphic");
        dm.setAttribute("in2", "map");
        dm.setAttribute("xChannelSelector", "R");
        dm.setAttribute("yChannelSelector", "G");
        f.appendChild(im);
        f.appendChild(dm);
        defs.appendChild(f);
        el._lgFilter = { f: f, im: im, dm: dm, id: id };
      }
      var lg = el._lgFilter;
      ["x", "y"].forEach(function (a) { lg.f.setAttribute(a, "0"); lg.im.setAttribute(a, "0"); });
      lg.f.setAttribute("width", w); lg.f.setAttribute("height", h);
      lg.im.setAttribute("width", w); lg.im.setAttribute("height", h);
      lg.im.setAttribute("href", lensMap(w, h, radius, band));
      lg.dm.setAttribute("scale", scale);

      var bd = "url(#" + lg.id + ") blur(" + (small ? 0.6 : 1.2) + "px) saturate(170%) brightness(1.06)";
      el.style.webkitBackdropFilter = bd;
      el.style.backdropFilter = bd;
    }

    var glassEls = document.querySelectorAll(".glass, .btn-glass");
    var pending = new Set();
    var ro = new ResizeObserver(function (entries) {
      entries.forEach(function (e) { pending.add(e.target); });
      requestAnimationFrame(function () {
        pending.forEach(refract);
        pending.clear();
      });
    });
    glassEls.forEach(function (el) { ro.observe(el); });
    document.documentElement.classList.add("liquid");
  }

  /* ---------- Sommaire : lien actif + goutte qui glisse ---------- */
  var toc = document.querySelector(".toc");
  if (toc) {
    var links = Array.prototype.slice.call(toc.querySelectorAll("a[href^='#']"));
    var targets = links.map(function (a) { return document.querySelector(a.getAttribute("href")); });
    var nav = toc.parentElement;
    var indicator = nav.querySelector(".toc-indicator");
    var current = null;

    function moveIndicator(link) {
      if (!indicator || !link) return;
      var top = link.getBoundingClientRect().top - nav.getBoundingClientRect().top;
      indicator.style.transform = "translateY(" + top + "px)";
      indicator.style.height = link.offsetHeight + "px";
      indicator.classList.add("is-ready");
    }

    function setActive(i) {
      if (current === i) return;
      current = i;
      links.forEach(function (a, j) {
        a.classList.toggle("is-active", j === i);
        if (j === i) a.setAttribute("aria-current", "location");
        else a.removeAttribute("aria-current");
      });
      var link = links[i];
      moveIndicator(link);
      // version mobile : garder le lien actif visible dans la barre horizontale
      var bar = document.querySelector(".sidebar");
      if (bar && bar.scrollWidth > bar.clientWidth) {
        var left = link.getBoundingClientRect().left - bar.getBoundingClientRect().left + bar.scrollLeft;
        bar.scrollTo({ left: left - 12, behavior: reduceMotion ? "auto" : "smooth" });
      }
    }

    function onScroll() {
      var line = window.innerHeight * 0.32;
      var active = 0, best = -Infinity;
      targets.forEach(function (el, i) {
        if (!el) return;
        var top = el.getBoundingClientRect().top;
        // deux cartes sur la même ligne : on garde la première
        if (top <= line && top > best + 2) { active = i; best = top; }
      });
      // en bas de page, le dernier lien devient actif
      if (window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 4) {
        active = targets.length - 1;
      }
      setActive(active);
    }

    var ticking = false;
    window.addEventListener("scroll", function () {
      if (ticking) return;
      ticking = true;
      requestAnimationFrame(function () { onScroll(); ticking = false; });
    }, { passive: true });
    window.addEventListener("resize", function () { moveIndicator(links[current]); });
    onScroll();
  }

  /* ---------- Retour en haut : apparaît dès qu'on fait défiler ---------- */
  var toTop = document.querySelector(".to-top");
  if (toTop) {
    var showToTop = function () {
      toTop.classList.toggle("is-visible", window.scrollY > 240);
    };
    window.addEventListener("scroll", showToTop, { passive: true });
    showToTop();
    toTop.addEventListener("click", function () {
      window.scrollTo({ top: 0, behavior: reduceMotion ? "auto" : "smooth" });
      // le focus revient en haut pour la navigation au clavier
      var first = document.querySelector(".brand");
      if (first) first.focus({ preventScroll: true });
    });
  }

  /* ---------- Menu téléphone ---------- */
  var menuBtn = document.querySelector(".menu-toggle");
  var menu = document.getElementById("menu-pages");
  if (menuBtn && menu) {
    var closeBtn = menu.querySelector(".menu-close");
    var backdrop = document.createElement("div");
    backdrop.className = "menu-backdrop";
    document.body.appendChild(backdrop);
    var phone = window.matchMedia("(max-width: 640px)");

    var openMenu = function () {
      menu.classList.add("is-open");
      backdrop.classList.add("is-open");
      document.documentElement.classList.add("menu-open");
      menuBtn.setAttribute("aria-expanded", "true");
      var first = menu.querySelector("a");
      if (first) first.focus();
    };
    var closeMenu = function (giveFocusBack) {
      if (!menu.classList.contains("is-open")) return;
      menu.classList.remove("is-open");
      backdrop.classList.remove("is-open");
      document.documentElement.classList.remove("menu-open");
      menuBtn.setAttribute("aria-expanded", "false");
      if (giveFocusBack) menuBtn.focus();
    };

    menuBtn.addEventListener("click", openMenu);
    if (closeBtn) closeBtn.addEventListener("click", function () { closeMenu(true); });
    backdrop.addEventListener("click", function () { closeMenu(true); });
    menu.querySelectorAll("a").forEach(function (a) {
      a.addEventListener("click", function () { closeMenu(false); });
    });
    document.addEventListener("keydown", function (e) {
      if (e.key === "Escape") closeMenu(true);
    });
    // en repassant sur un grand écran, le menu redevient la barre normale
    (phone.addEventListener ? phone.addEventListener("change", function () { closeMenu(false); }) : phone.addListener(function () { closeMenu(false); }));
  }

  /* ---------- CV : télécharger en PDF via l'impression ---------- */
  var printBtn = document.querySelector("[data-print]");
  if (printBtn) printBtn.addEventListener("click", function () { window.print(); });
})();
