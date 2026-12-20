// FRS Mods logo loader: the same M x NIX animation as the intro, played inside any element. It fades out when it
// finishes and replays, until the element's overlay is hidden (the caller adds the class "hide" when loading is done).
// Usage: frsLogoLoader(hostElement, overlayElement) -> { start() }  (call start() whenever the overlay is shown again)
(function () {
  var css = document.createElement('style');
  css.textContent = '.lgo{width:min(520px,82vw);aspect-ratio:760/340;margin:0 auto 18px}.lgo svg{width:100%;height:100%;display:block;overflow:visible;transition:opacity .4s ease}.lgo.f svg{opacity:0}';
  document.head.appendChild(css);
  var SVG =
    '<svg viewBox="-202.5 -21 805 360" role="img" aria-label="FRS Mods loading"><defs><clipPath id="lflat" clipPathUnits="userSpaceOnUse"><rect x="-20" y="0" width="320" height="100"/></clipPath></defs>' +
    '<g class="pop">' +
    '<path class="fm" d="M81 0L122 0C129 0 133 3 136 9L200 120L264 9C267 3 271 0 278 0L391 0C397 0 400 3 400 9L400 309C400 315 397 318 391 318L320 318C314 318 311 315 311 309L311 156L238 260C234 266 230 268 223 268L177 268C170 268 166 266 162 260L89 156L89 309C89 315 86 318 80 318L9 318C3 318 0 315 0 309L0 83C0 36 35 0 81 0Z" fill="#f2f2f0" opacity="0"/>' +
    '<path class="ft" d="M170 20L230 20C237 20 240 26 236 32L207 80C203 86 197 86 193 80L164 32C160 26 163 20 170 20Z" fill="#F91418" opacity="0"/>' +
    '<g fill="none" stroke="#f2f2f0" stroke-width="3" stroke-linecap="round" stroke-linejoin="round">' +
    '<path class="ma" pathLength="1" d="M2.25 315.75C1 314.5 0 312 0 309L0 83C0 36 35 0 81 0L122 0C129 0 133 3 136 9L200 120L264 9C267 3 271 0 278 0L391 0C397 0 400 3 400 9"/>' +
    '<path class="mb" pathLength="1" d="M2.25 315.75C4.5 317 6.5 318 9 318L80 318C86 318 89 315 89 309L89 156L162 260C166 266 170 268 177 268L223 268C230 268 234 266 238 260L311 156L311 309C311 315 314 318 320 318L391 318C397 318 400 315 400 309L400 9"/></g>' +
    '<g fill="none" stroke="#F91418" stroke-width="3" stroke-linecap="round" stroke-linejoin="round">' +
    '<path class="ta" pathLength="1" d="M200 20L230 20C237 20 240 26 236 32L207 80C204 85 202 86 200 86"/>' +
    '<path class="tb" pathLength="1" d="M200 20L170 20C163 20 160 26 164 32L193 80C196 85 198 86 200 86"/></g></g>' +
    '<g class="xg" opacity="0"><path d="M494 113L586 205M586 113L494 205" stroke="#F91418" stroke-width="30" stroke-linecap="butt" fill="none"/></g>' +
    '<g class="ng" opacity="0"><g transform="translate(680 0) scale(3.18)"><g fill="none" stroke="#f2f2f0" stroke-width="13" stroke-linejoin="miter" stroke-miterlimit="10">' +
    '<g clip-path="url(#lflat)"><path d="M6.5 110V0L80.5 100V-10"/><path d="M104 -10V110"/><path d="M114.8 -10L237.2 110M237.2 -10L114.8 110"/></g>' +
    '<path class="st" pathLength="1" d="M-10 47H246" style="stroke-dasharray:1 1;stroke-dashoffset:1"/></g></g></g></svg>';
  function ease(x) { return .65 * Math.pow(x, 1.5) + .35 * (3 * x * x - 2 * x * x * x); }
  function eo(x) { return 1 - Math.pow(1 - x, 3); }
  function eio(x) { return x < .5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2; }
  function cl(x) { return Math.max(0, Math.min(1, x)); }
  function lerp(a, b, k) { return a + (b - a) * k; }
  function draw(el, q) { el.style.strokeDasharray = '1 1'; el.style.strokeDashoffset = 1 - q; el.style.opacity = q > 0 ? 1 : 0; }
  window.frsLogoLoader = function (host, overlay) {
    var reduce = matchMedia('(prefers-reduced-motion:reduce)').matches;
    host.classList.add('lgo'); host.innerHTML = SVG;
    var sv = host.querySelector('svg');
    function q(s) { return host.querySelector(s); }
    var mA = q('.ma'), mB = q('.mb'), tA = q('.ta'), tB = q('.tb'), fm = q('.fm'), ft = q('.ft'), pop = q('.pop'), xg = q('.xg'), ng = q('.ng'), st = q('.st');
    var DUR = 2000, END = 2700, GAP = 450, CYC = DUR + END + GAP, t0 = 0, raf = 0;
    function render(t) {
      var p, tt = -1;
      if (t < DUR) p = ease(t / DUR); else { p = 1; tt = Math.min(t - DUR, END); }
      var tq = Math.max(0, (p - .8) / .2);
      draw(mA, p); draw(mB, p); draw(tA, tq); draw(tB, tq);
      var f = cl(tt / 300); fm.setAttribute('opacity', f); ft.setAttribute('opacity', f);
      var sp = tt > 0 ? 1 + .07 * eo(cl(tt / 450)) : 1;
      pop.setAttribute('transform', 'translate(200 159) scale(' + sp + ') translate(-200 -159)');
      var a = eo(cl((tt - 700) / 600)), b = eo(cl((tt - 780) / 700)), cam = eio(cl((tt - 650) / 1500)), s = eio(cl((tt - 900) / 1500));
      xg.setAttribute('opacity', a); xg.setAttribute('transform', 'translate(540 159) scale(' + a + ') translate(-540 -159)');
      ng.setAttribute('opacity', b); ng.setAttribute('transform', 'translate(' + (-120 * (1 - b)) + ' 0)');
      st.style.strokeDashoffset = 1 - s; st.style.opacity = s > 0 ? 1 : 0;
      var w = lerp(805, 1850, cam), h = w * 340 / 760, cx = lerp(200, 768, cam);
      sv.setAttribute('viewBox', (cx - w / 2) + ' ' + (159 - h / 2) + ' ' + w + ' ' + h);
    }
    function frame(now) {
      raf = 0;
      if (overlay.classList.contains('hide')) return;
      var t = (now - t0) % CYC;
      host.classList.toggle('f', t > DUR + END);
      if (t < DUR + END) render(t); else if (t < 60 + DUR + END) render(DUR + END);
      if (reduce) { render(DUR + END); host.classList.remove('f'); }
      else raf = requestAnimationFrame(frame);
      if (reduce) return;
    }
    return {
      start: function () { t0 = performance.now(); host.classList.remove('f'); if (!raf) raf = requestAnimationFrame(frame); }
    };
  };
})();
