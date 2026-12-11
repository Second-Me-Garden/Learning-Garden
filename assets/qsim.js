/* Learning Garden — interactive simulations for the Quantum topic.
 *
 * A simulation is a `<div class="qsim" data-sim="NAME">` on a lesson page. This
 * script builds its canvas and controls; the page itself carries the paired
 * zh-CN / en explanation and a <noscript> line. Control labels are paired
 * <span lang> elements, so the language switch shows the right one through CSS;
 * the canvas text is redrawn on the "lg-lang" event and on a theme change.
 *
 * Every formula and constant used here is named next to it, with the source the
 * lesson cites. Nothing is fetched; no dependencies.
 */
(function () {
  'use strict';

  // Physical constants (SI). h, c, k_B and e are exact since the 2019 SI redefinition (NIST CODATA).
  var H = 6.62607015e-34, C = 299792458, KB = 1.380649e-23, EV = 1.602176634e-19;
  var HC_EV_NM = H * C / EV * 1e9;           // 1239.84 eV·nm
  var WIEN_B = 2.897771955e-3;                // m·K, Wien displacement constant (CODATA 2018)
  var SIGMA = 5.670374419e-8;                 // W m^-2 K^-4, Stefan–Boltzmann constant (CODATA 2018)
  var RY_H = 13.598434;                       // eV, ionization energy of hydrogen (reduced-mass corrected; NIST)

  var reduceMotion = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
  function lang() { return window.LG ? window.LG.lang() : 'zh-CN'; }
  function tr(zh, en) { return lang() === 'en' ? en : zh; }
  function css(name) { return getComputedStyle(document.documentElement).getPropertyValue(name).trim() || '#888'; }
  function el(tag, attrs, kids) {
    var e = document.createElement(tag);
    if (attrs) for (var k in attrs) { if (k === 'text') e.textContent = attrs[k]; else e.setAttribute(k, attrs[k]); }
    (kids || []).forEach(function (c) { if (c) e.appendChild(c); });
    return e;
  }
  function pair(zh, en) { return [el('span', { lang: 'zh-CN', text: zh }), el('span', { lang: 'en', text: en })]; }
  function fmt(x, d) { return Number(x).toFixed(d); }
  /* Like fmt, for values that may be negative: a true minus sign, and never “−0.000”. */
  function num(x, d) { var t = Number(x).toFixed(d); if (Number(t) === 0) t = t.replace('-', ''); return t.replace('-', '−'); }

  /* Approximate sRGB colour of a wavelength in nm (a common piecewise fit after Dan Bruton).
   * Outside 380–750 nm returns null: the light is invisible (UV or IR). */
  function waveRGB(nm) {
    if (nm < 380 || nm > 750) return null;
    var r = 0, g = 0, b = 0;
    if (nm < 440) { r = -(nm - 440) / 60; b = 1; }
    else if (nm < 490) { g = (nm - 440) / 50; b = 1; }
    else if (nm < 510) { g = 1; b = -(nm - 510) / 20; }
    else if (nm < 580) { r = (nm - 510) / 70; g = 1; }
    else if (nm < 645) { r = 1; g = -(nm - 645) / 65; }
    else { r = 1; }
    var f = nm < 420 ? 0.3 + 0.7 * (nm - 380) / 40 : nm > 700 ? 0.3 + 0.7 * (750 - nm) / 50 : 1;
    function q(v) { return Math.round(255 * Math.pow(v * f, 0.8)); }
    return 'rgb(' + q(r) + ',' + q(g) + ',' + q(b) + ')';
  }
  function waveColour(nm) { return waveRGB(nm) || css('--ink-3'); }

  /* A canvas that fills its container's width at a fixed aspect, sharp on HiDPI screens.
   * Below PHONE px of width a sim may ask for a taller canvas and stack its two halves. */
  var PHONE = 520;
  function makeCanvas(box, aspect, minH, phoneH) {
    var cv = el('canvas', { role: 'img' });
    box.appendChild(cv);
    var ctx = cv.getContext('2d');
    var size = { w: 0, h: 0 };
    function fit() {
      var cs = getComputedStyle(box);            // clientWidth includes the box's padding; the canvas fills the content box
      var w = Math.max(280, box.clientWidth - (parseFloat(cs.paddingLeft) || 0) - (parseFloat(cs.paddingRight) || 0));
      var h = (phoneH && w < PHONE) ? phoneH : Math.max(minH || 220, Math.round(w * aspect));   // a stacked phone layout needs its own height
      var dpr = window.devicePixelRatio || 1;
      cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr);
      cv.style.width = w + 'px'; cv.style.height = h + 'px';
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      size.w = w; size.h = h;
    }
    fit();
    return { cv: cv, ctx: ctx, size: size, fit: fit };
  }

  function slider(row, zh, en, min, max, step, value) {
    var id = 'qs' + Math.random().toString(36).slice(2, 8);
    var input = el('input', { type: 'range', id: id, min: min, max: max, step: step, value: value });
    var out = el('output', { for: id });
    var label = el('label', { for: id }, pair(zh, en));
    row.appendChild(el('div', { class: 'qsim-ctl' }, [label, input, out]));
    return { input: input, out: out, get v() { return Number(input.value); } };
  }
  function select(row, zh, en, options, value) {
    var id = 'qs' + Math.random().toString(36).slice(2, 8);
    var s = el('select', { id: id });
    var opts = options.map(function (o) { var opt = el('option', { value: o.value }); if (o.value === value) opt.selected = true; s.appendChild(opt); return opt; });
    // an option cannot hold the page's paired lang spans, so its text follows the page language
    function relabel() { options.forEach(function (o, i) { opts[i].textContent = o.label || tr(o.zh, o.en); }); }
    relabel(); document.addEventListener('lg-lang', relabel);
    row.appendChild(el('div', { class: 'qsim-ctl' }, [el('label', { for: id }, pair(zh, en)), s]));
    return s;
  }
  function checkbox(row, zh, en, checked) {
    var c = el('input', { type: 'checkbox' }); c.checked = !!checked;
    row.appendChild(el('div', { class: 'qsim-ctl' }, [el('label', {}, [c].concat(pair(zh, en)))]));
    return c;
  }
  function button(row, zh, en) {
    var b = el('button', { type: 'button', class: 'qsim-btn' }, pair(zh, en));
    row.appendChild(el('div', { class: 'qsim-ctl' }, [b]));
    return b;
  }
  /* 10 to an integer power, with a real superscript: pow10(-10) → "10⁻¹⁰". */
  function pow10(n) {
    var S = { '-': '⁻', '0': '⁰', '1': '¹', '2': '²', '3': '³', '4': '⁴', '5': '⁵', '6': '⁶', '7': '⁷', '8': '⁸', '9': '⁹' };
    return '10' + String(n).split('').map(function (ch) { return S[ch]; }).join('');
  }
  function sci10(x, d) {
    if (x === 0) return '0';
    var e = Math.floor(Math.log10(Math.abs(x))), m = x / Math.pow(10, e);
    if (Number(m.toFixed(d)) >= 10) { m /= 10; e += 1; }
    return e === 0 ? m.toFixed(d) : m.toFixed(d) + ' × ' + pow10(e);
  }
  function readout(box) { var r = el('div', { class: 'qsim-read', 'aria-live': 'polite' }); box.appendChild(r); return r; }
  function setRead(r, rows) {
    r.textContent = '';
    rows.forEach(function (x) { r.appendChild(el('span', { text: x })); });
  }

  /* Redraw on resize, language and theme changes; animate only while visible. */
  function lifecycle(box, canvas, draw, tick) {
    var visible = false, raf = 0, last = 0;
    function frame(t) {
      raf = 0;
      if (!visible) return;
      var dt = last ? Math.min(0.05, (t - last) / 1000) : 0; last = t;
      if (tick && !reduceMotion) tick(dt);
      draw();
      if (tick && !reduceMotion) raf = requestAnimationFrame(frame);
    }
    function kick() { if (!raf) { last = 0; raf = requestAnimationFrame(frame); } }
    if ('IntersectionObserver' in window) {
      new IntersectionObserver(function (es) { visible = es[0].isIntersecting; if (visible) kick(); }).observe(box);
    } else { visible = true; kick(); }
    if ('ResizeObserver' in window) new ResizeObserver(function () { canvas.fit(); draw(); }).observe(box);
    document.addEventListener('lg-lang', function () { draw(); });
    new MutationObserver(function () { draw(); }).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme', 'data-lang'] });
    if (window.matchMedia) matchMedia('(prefers-color-scheme: dark)').addEventListener('change', function () { draw(); });
    draw();
    return { kick: kick };
  }

  function axes(ctx, x0, y0, x1, y1) {
    ctx.strokeStyle = css('--ink-3'); ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(x0, y1); ctx.lineTo(x0, y0); ctx.lineTo(x1, y0); ctx.stroke();
  }
  /* Canvas text that stays inside a canvas w px wide: x and the current textAlign say where it would like to
   * be, and it moves sideways just enough to fit. With patch = true it sits on a patch of the background,
   * so that a curve running behind it does not make it unreadable. */
  function put(ctx, s, x, y, w, patch) {
    var tw = ctx.measureText(s).width, al = ctx.textAlign;
    var x0 = al === 'right' ? x - tw : al === 'center' ? x - tw / 2 : x;
    x0 = Math.max(3, Math.min(x0, w - 3 - tw));
    if (patch) { var ink = ctx.fillStyle; ctx.fillStyle = css('--surface'); ctx.fillRect(x0 - 2, y - 10, tw + 4, 13); ctx.fillStyle = ink; }
    ctx.textAlign = 'left'; ctx.fillText(s, x0, y); ctx.textAlign = al;
  }
  function font(ctx, px, mono) { ctx.font = px + 'px ' + (mono ? 'ui-monospace, SFMono-Regular, Menlo, monospace' : 'system-ui, -apple-system, "PingFang SC", "Noto Sans SC", sans-serif'); }

  /* ---------------------------------------------------------------------------------------
   * 1. Black-body spectrum: Planck's law against the Rayleigh–Jeans law.
   *    B_λ(λ,T) = 2hc² / λ⁵ · 1 / (exp(hc / λ k_B T) − 1)        (Planck, 1900)
   *    B_λ^RJ(λ,T) = 2c k_B T / λ⁴                                 (Rayleigh–Jeans)
   *    Both in W · sr⁻¹ · m⁻³ (spectral radiance per metre of wavelength).
   * ------------------------------------------------------------------------------------- */
  function planck(lm, T) { var x = H * C / (lm * KB * T); return 2 * H * C * C / Math.pow(lm, 5) / Math.expm1(x); }
  function rayleighJeans(lm, T) { return 2 * C * KB * T / Math.pow(lm, 4); }

  function blackbody(box) {
    var cv = makeCanvas(box, 0.5, 240), ctx = cv.ctx;
    var row = el('div', { class: 'qsim-row' }); box.appendChild(row);
    var T = slider(row, '温度 T（K）', 'Temperature T (K)', 1000, 10000, 100, 5800);
    var rj = el('input', { type: 'checkbox', checked: '' });
    row.appendChild(el('div', { class: 'qsim-ctl' }, [el('label', {}, [rj].concat(pair(' 显示经典预言（Rayleigh–Jeans）', ' Show the classical prediction (Rayleigh–Jeans)')))]));
    var out = readout(box);
    var L0 = 50e-9, L1 = 3000e-9;

    function draw() {
      var w = cv.size.w, h = cv.size.h, t = T.v;
      T.out.textContent = t + ' K';
      ctx.clearRect(0, 0, w, h);
      var pl = 64, pr = 16, pt = 18, pb = 54;
      var X = function (lm) { return pl + (lm - L0) / (L1 - L0) * (w - pl - pr); };
      var peak = WIEN_B / t, ymax = planck(peak, t) * 1.25;
      var Y = function (v) { return h - pb - Math.min(v / ymax, 1.4) * (h - pt - pb); };
      // visible band
      for (var nm = 380; nm <= 750; nm += 2) { ctx.fillStyle = waveRGB(nm); ctx.globalAlpha = 0.85; ctx.fillRect(X(nm * 1e-9), h - pb + 4, Math.max(1, X(2e-9) - X(0) + 0.5), 8); }
      ctx.globalAlpha = 1;
      axes(ctx, pl, h - pb, w - pr, pt);
      font(ctx, 11); ctx.fillStyle = css('--ink-2'); ctx.textAlign = 'center';
      for (var g = 500; g <= 3000; g += 500) { var gx = X(g * 1e-9); ctx.fillText(String(g), gx, h - pb + 26); ctx.fillRect(gx, h - pb, 1, 4); }
      put(ctx, w < PHONE ? tr('波长 λ（nm）　彩色条 = 可见光', 'Wavelength λ (nm) · colour strip = visible')
                         : tr('波长 λ（nm）　彩色条 = 可见光 380–750 nm', 'Wavelength λ (nm)   colour strip = visible light 380–750 nm'), (pl + w - pr) / 2, h - 8, w);
      ctx.save(); ctx.translate(14, (pt + h - pb) / 2); ctx.rotate(-Math.PI / 2);
      ctx.fillText(tr('光谱辐亮度（相对值）', 'Spectral radiance (relative)'), 0, 0); ctx.restore();
      // Rayleigh–Jeans
      if (rj.checked) {
        ctx.setLineDash([6, 5]); ctx.strokeStyle = css('--ink-3'); ctx.lineWidth = 2; ctx.beginPath();
        var started = false;
        for (var i = 0; i <= 400; i++) {
          var lm = L0 + (L1 - L0) * i / 400, v = rayleighJeans(lm, t);
          var py = Math.max(pt, h - pb - v / ymax * (h - pt - pb));   // clip at the top of the plot
          if (py <= pt && !started) continue;
          if (!started) { ctx.moveTo(X(lm), pt); started = true; }
          ctx.lineTo(X(lm), py);
        }
        ctx.stroke(); ctx.setLineDash([]);
      }
      // Planck
      ctx.strokeStyle = css('--qu'); ctx.lineWidth = 2.5; ctx.beginPath();
      for (var j = 0; j <= 500; j++) { var l2 = L0 + (L1 - L0) * j / 500, y2 = Y(planck(l2, t)); if (j) ctx.lineTo(X(l2), y2); else ctx.moveTo(X(l2), y2); }
      ctx.stroke();
      // peak marker
      var mx = X(peak);
      ctx.strokeStyle = css('--qu'); ctx.lineWidth = 1; ctx.setLineDash([2, 3]);
      ctx.beginPath(); ctx.moveTo(mx, Y(planck(peak, t))); ctx.lineTo(mx, h - pb); ctx.stroke(); ctx.setLineDash([]);
      font(ctx, 12); ctx.textAlign = mx > w * 0.7 ? 'right' : 'left'; ctx.fillStyle = css('--qu');
      put(ctx, 'Planck  λmax = ' + fmt(peak * 1e9, 0) + ' nm', mx + (mx > w * 0.7 ? -6 : 6), Y(planck(peak, t)) - 6, w, true);
      if (rj.checked) {
        ctx.textAlign = 'left'; ctx.fillStyle = css('--ink-2');
        put(ctx, w < PHONE ? tr('经典预言（虚线）：波长越短越亮，→ ∞', 'Classical (dashed): → ∞ at short λ')
                           : tr('经典预言：波长越短越亮，→ ∞（紫外灾难）', 'Classical: brighter and brighter at short λ, → ∞ (ultraviolet catastrophe)'), pl + 8, pt + 12, w, true);
      }
      cv.cv.setAttribute('aria-label', tr('黑体辐射光谱，温度 ', 'Black-body spectrum at ') + t + ' K');
      setRead(out, [
        tr('峰值波长 λmax = b / T = ', 'Peak wavelength λmax = b / T = ') + fmt(peak * 1e9, 0) + ' nm',
        tr('每平方米总辐射功率 σT⁴ = ', 'Total power per square metre σT⁴ = ') + sci10(SIGMA * Math.pow(t, 4), 2) + ' W/m²',
        tr('峰值处一个光子的能量 hc/λ = ', 'Energy of one photon at the peak hc/λ = ') + fmt(HC_EV_NM / (peak * 1e9), 2) + ' eV'
      ]);
    }
    T.input.addEventListener('input', draw); rj.addEventListener('change', draw);
    lifecycle(box, cv, draw);
  }

  /* ---------------------------------------------------------------------------------------
   * 2. The photoelectric effect.  K_max = h f − φ  (Einstein, 1905); f = c / λ.
   *    Work functions φ from OpenStax University Physics Vol. 3, Table 6.1 and Example 6.7.
   * ------------------------------------------------------------------------------------- */
  var METALS = [
    { value: 'Na', phi: 2.46, zh: '钠 Na', en: 'Sodium Na' },
    { value: 'Ca', phi: 2.71, zh: '钙 Ca', en: 'Calcium Ca' },
    { value: 'Zn', phi: 4.31, zh: '锌 Zn', en: 'Zinc Zn' },
    { value: 'Ag', phi: 4.73, zh: '银 Ag', en: 'Silver Ag' },
    { value: 'Pt', phi: 6.35, zh: '铂 Pt', en: 'Platinum Pt' }
  ];

  function photoelectric(box) {
    var cv = makeCanvas(box, 0.38, 260, 470), ctx = cv.ctx;
    var row = el('div', { class: 'qsim-row' }); box.appendChild(row);
    var metal = select(row, '金属', 'Metal', METALS.map(function (m) { return { value: m.value, label: m.value + ' · φ = ' + m.phi + ' eV' }; }), 'Na');
    var lam = slider(row, '光的波长 λ（nm）', 'Wavelength λ (nm)', 150, 700, 5, 450);
    var inten = slider(row, '光强（每秒光子数，相对）', 'Intensity (photons per second, relative)', 0, 100, 5, 50);
    var out = readout(box);
    var photons = [], electrons = [], acc = 0;

    function phi() { var m = METALS.filter(function (x) { return x.value === metal.value; })[0]; return m.phi; }
    function state() { var E = HC_EV_NM / lam.v, K = E - phi(); return { E: E, K: K, emits: K > 0 }; }

    // the scene (lamp, plate, collector) takes the left 55 %; on a phone it takes the top 240 px and the graph goes below
    function geom() { var w = cv.size.w, phone = w < PHONE, sceneW = phone ? w : w * 0.55; return { phone: phone, sceneW: sceneW, sh: phone ? 240 : cv.size.h, plateX: sceneW * 0.62 }; }

    function tick(dt) {
      var s = state(), g = geom(), sceneW = g.sceneW, plateX = g.plateX;
      acc += dt * inten.v * 0.4;
      while (acc >= 1) { acc -= 1; photons.push({ x: 30, y: 40 + Math.random() * (g.sh - 110), t: 0 }); }
      photons.forEach(function (p) { p.x += dt * 260; });
      photons = photons.filter(function (p) {
        if (p.x < plateX) return true;
        if (s.emits) electrons.push({ x: plateX + 10, y: p.y, v: 40 + 260 * Math.sqrt(Math.random() * s.K / 4) });
        return false;
      });
      electrons.forEach(function (e) { e.x += dt * e.v; });
      electrons = electrons.filter(function (e) { return e.x < sceneW - 10; });
    }

    function draw() {
      var w = cv.size.w, h = cv.size.h, s = state(), col = waveColour(lam.v);
      lam.out.textContent = lam.v + ' nm'; inten.out.textContent = inten.v + ' %';
      ctx.clearRect(0, 0, w, h);
      var G = geom(), sceneW = G.sceneW, plateX = G.plateX, sh = G.sh;
      // lamp and beam
      ctx.fillStyle = col; ctx.globalAlpha = 0.12 + 0.25 * inten.v / 100;
      ctx.beginPath(); ctx.moveTo(26, 30); ctx.lineTo(plateX, 30); ctx.lineTo(plateX, sh - 60); ctx.lineTo(26, sh - 60); ctx.fill();
      ctx.globalAlpha = 1;
      ctx.fillStyle = css('--ink-3'); ctx.fillRect(10, 30, 16, sh - 90);
      // plate and collector
      ctx.fillStyle = css('--ink-2'); ctx.fillRect(plateX, 24, 10, sh - 78);
      ctx.fillStyle = css('--ink-3'); ctx.fillRect(sceneW - 10, 24, 6, sh - 78);
      font(ctx, 11); ctx.fillStyle = css('--ink-2'); ctx.textAlign = 'center';
      put(ctx, tr('光源', 'lamp'), 18, sh - 40, w);
      put(ctx, tr('金属板', 'metal plate') + ' ' + metal.value, plateX + 5, sh - 40, w);
      ctx.textAlign = 'right'; put(ctx, tr('收集极', 'collector'), sceneW - 2, sh - 40, w);
      // photons (dots in the light colour) and electrons
      photons.forEach(function (p) { ctx.fillStyle = col; ctx.beginPath(); ctx.arc(p.x, p.y, 3, 0, 7); ctx.fill(); });
      electrons.forEach(function (e) { ctx.fillStyle = css('--qu'); ctx.beginPath(); ctx.arc(e.x, e.y, 3.5, 0, 7); ctx.fill(); });
      if (reduceMotion) {
        ctx.fillStyle = css('--ink-2'); ctx.textAlign = 'left';
        ctx.fillText(s.emits ? tr('有电子射出', 'electrons are emitted') : tr('没有电子射出', 'no electrons are emitted'), plateX + 16, 44);
      }
      ctx.fillStyle = css('--ink-2'); ctx.textAlign = 'left'; font(ctx, 11);
      put(ctx, tr('点 = 光子（颜色 = 光的颜色，灰 = 紫外看不见）', 'dots = photons (colour of the light; grey = invisible UV)'), 10, 16, w);
      ctx.fillStyle = css('--qu');
      put(ctx, G.phone ? tr('青色点 = 射出的电子，越快 = 动能越大', 'teal dots = emitted electrons (faster = more energy)')
                       : tr('青色点 = 射出的电子，越快 = 动能越大', 'teal dots = emitted electrons; faster = more kinetic energy'), 10, sh - 14, w);
      // K_max vs f graph: to the right of the scene, or under it on a phone
      var gx0 = (G.phone ? 0 : sceneW) + 46, gx1 = w - 12, gy0 = h - 46, gy1 = G.phone ? sh + 24 : 22;
      var F0 = 0, F1 = 2.0e15, K1 = 6;
      var GX = function (f) { return gx0 + (f - F0) / (F1 - F0) * (gx1 - gx0); };
      var GY = function (k) { return gy0 - k / K1 * (gy0 - gy1); };
      axes(ctx, gx0, gy0, gx1, gy1);
      font(ctx, 11); ctx.fillStyle = css('--ink-2'); ctx.textAlign = 'center';
      for (var f = 0.5e15; f <= 2.0e15; f += 0.5e15) ctx.fillText(fmt(f / 1e15, 1), GX(f), gy0 + 14);
      ctx.fillText(tr('频率 f（10¹⁵ Hz）', 'Frequency f (10¹⁵ Hz)'), (gx0 + gx1) / 2, gy0 + 30);
      ctx.textAlign = 'right'; for (var k = 0; k <= 6; k += 2) ctx.fillText(String(k), gx0 - 6, GY(k) + 4);
      ctx.save(); ctx.translate(gx0 - 30, (gy0 + gy1) / 2); ctx.rotate(-Math.PI / 2); ctx.textAlign = 'center';
      ctx.fillText(tr('K_max（eV）', 'K_max (eV)'), 0, 0); ctx.restore();
      // the line K = hf − φ, slope h (in eV·s); f0 = φ / h
      var hEv = H / EV, f0 = phi() / hEv;
      ctx.strokeStyle = css('--qu'); ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(GX(f0), GY(0)); ctx.lineTo(GX(F1), GY(hEv * F1 - phi())); ctx.stroke();
      ctx.strokeStyle = css('--ink-3'); ctx.setLineDash([3, 3]); ctx.beginPath(); ctx.moveTo(GX(0), GY(0)); ctx.lineTo(GX(f0), GY(0)); ctx.stroke(); ctx.setLineDash([]);
      var fNow = C / (lam.v * 1e-9);
      ctx.fillStyle = s.emits ? css('--qu') : css('--ink-3');
      ctx.beginPath(); ctx.arc(GX(fNow), GY(Math.max(0, s.K)), 5, 0, 7); ctx.fill();
      ctx.fillStyle = css('--ink-2'); ctx.textAlign = 'left';
      // the threshold label sits under the rising line, to its right; when there is no room there, to its left
      var f0s = 'f₀ = ' + fmt(f0 / 1e15, 2) + ' × 10¹⁵ Hz';
      if (GX(f0) + 22 + ctx.measureText(f0s).width > w - 3) { ctx.textAlign = 'right'; put(ctx, f0s, GX(f0) - 8, GY(0) - 6, w); ctx.textAlign = 'left'; }
      else put(ctx, f0s, GX(f0) + 22, GY(0) - 4, w);
      put(ctx, w - gx0 < 230 ? tr('斜率 = h，各金属都一样', 'slope = h for every metal') : tr('斜率 = h，各金属都一样', 'slope = h, the same for every metal'), gx0 + 8, gy1 + 10, w);
      cv.cv.setAttribute('aria-label', tr('光电效应模拟', 'Photoelectric effect simulation'));
      setRead(out, [
        tr('一个光子的能量 E = hc/λ = ', 'Energy of one photon E = hc/λ = ') + fmt(s.E, 2) + ' eV',
        s.emits ? tr('最大动能 K_max = E − φ = ', 'Maximum kinetic energy K_max = E − φ = ') + fmt(s.K, 2) + ' eV · ' + tr('遏止电压 ', 'stopping voltage ') + fmt(s.K, 2) + ' V'
                : tr('E < φ：一个电子也不出来，把光调多亮都没用', 'E < φ: not a single electron comes out, however bright the light'),
        tr('截止波长 λ₀ = hc/φ = ', 'Cut-off wavelength λ₀ = hc/φ = ') + fmt(HC_EV_NM / phi(), 0) + ' nm'
      ]);
    }
    [lam.input, inten.input].forEach(function (i) { i.addEventListener('input', function () { draw(); life.kick(); }); });
    metal.addEventListener('change', function () { electrons = []; draw(); life.kick(); });
    var life = lifecycle(box, cv, draw, tick);
  }

  /* ---------------------------------------------------------------------------------------
   * 3. Hydrogen levels and spectral lines (Bohr, 1913).
   *    E_n = −R_H / n², R_H = 13.598434 eV (ionization energy of hydrogen, NIST);
   *    a jump n_hi → n_lo emits one photon with λ = hc / (E_hi − E_lo), in vacuum.
   * ------------------------------------------------------------------------------------- */
  var SERIES = { 1: ['莱曼系（紫外）', 'Lyman series (UV)'], 2: ['巴耳末系（可见光为主）', 'Balmer series (mostly visible)'], 3: ['帕邢系（红外）', 'Paschen series (IR)'], 4: ['布拉开系（红外）', 'Brackett series (IR)'], 5: ['普丰德系（红外）', 'Pfund series (IR)'] };
  function En(n) { return -RY_H / (n * n); }

  function hydrogen(box) {
    var cv = makeCanvas(box, 0.5, 280, 360), ctx = cv.ctx;
    var row = el('div', { class: 'qsim-row' }); box.appendChild(row);
    var hi = slider(row, '从能级 n =', 'From level n =', 2, 6, 1, 3);
    var lo = slider(row, '跳到能级 n =', 'Down to level n =', 1, 5, 1, 2);
    var replay = el('button', { type: 'button', class: 'qsim-btn' }, pair('↺ 再跳一次', '↺ Jump again'));
    row.appendChild(el('div', { class: 'qsim-ctl' }, [replay]));
    var out = readout(box);
    var t = 0;

    function lines() {
      var a = hi.v, b = lo.v;
      if (b >= a) { b = a - 1; lo.input.value = b; }
      return { a: a, b: b, dE: En(a) - En(b), lam: HC_EV_NM / (En(a) - En(b)) };
    }
    function tick(dt) { t = Math.min(t + dt / 2.4, 1); }

    function draw() {
      var w = cv.size.w, h = cv.size.h, s = lines();
      hi.out.textContent = String(s.a); lo.out.textContent = String(s.b);
      ctx.clearRect(0, 0, w, h);
      var phone = w < PHONE;
      var lx0 = phone ? 104 : 128, lx1 = phone ? w - 70 : Math.max(w * 0.42, 260), ytop = phone ? 34 : 22, ybot = h - 78;
      var Y = function (E) { return ytop + (E / En(1)) * (ybot - ytop); };     // 0 eV at top, −13.6 eV at bottom
      font(ctx, 11);
      for (var n = 1; n <= 6; n++) {
        var y = Y(En(n)), on = (n === s.a || n === s.b);
        ctx.strokeStyle = on ? css('--qu') : css('--ink-3'); ctx.lineWidth = on ? 2.5 : 1;
        ctx.beginPath(); ctx.moveTo(lx0, y); ctx.lineTo(lx1, y); ctx.stroke();
        ctx.fillStyle = css('--ink-2'); ctx.textAlign = 'right';
        // n = 3, 4 and 6 lie close together, so their labels are nudged apart (n = 5 has no label)
        if (n !== 5) ctx.fillText('n=' + n + '  ' + fmt(En(n), 2) + ' eV', lx0 - 6, y + (n === 6 ? (phone ? -3 : -2) : n === 4 ? (phone ? 4 : 7) : n === 3 && phone ? 6 : 4));
      }
      ctx.setLineDash([4, 4]); ctx.strokeStyle = css('--ink-3'); ctx.beginPath(); ctx.moveTo(lx0, Y(0)); ctx.lineTo(lx1, Y(0)); ctx.stroke(); ctx.setLineDash([]);
      ctx.textAlign = 'left'; ctx.fillStyle = css('--ink-2');
      if (phone) { ctx.fillText('n=∞  0 eV', lx1 + 6, Y(0) + 4); ctx.textAlign = 'right'; put(ctx, tr('电子离开原子', 'the electron leaves the atom'), lx1, Y(0) - 8, w); ctx.textAlign = 'left'; }
      else ctx.fillText('n=∞  0 eV ' + tr('（电子离开原子）', '(electron leaves the atom)'), lx1 + 6, Y(0) + 4);
      // the electron dropping, then the photon leaving
      var ex = (lx0 + lx1) / 2, ya = Y(En(s.a)), yb = Y(En(s.b));
      var p = reduceMotion ? 1 : t;
      var drop = Math.min(p / 0.4, 1), ey = ya + (yb - ya) * (drop * drop);
      ctx.strokeStyle = css('--qu'); ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(ex, ya); ctx.lineTo(ex, yb); ctx.stroke();
      ctx.fillStyle = css('--qu'); ctx.beginPath(); ctx.arc(ex, ey, 6, 0, 7); ctx.fill();
      var col = waveColour(s.lam);
      if (p > 0.4) {
        var q = (p - 0.4) / 0.6, wx0 = ex + 10, wx1 = wx0 + q * (w * 0.5 - 30), k = 2 * Math.PI / Math.max(6, Math.min(40, s.lam / 25));
        ctx.strokeStyle = col; ctx.lineWidth = 2; ctx.beginPath();
        for (var x = wx0; x <= wx1; x += 1.5) { var yy = yb + 7 * Math.sin((x - wx0) * k); if (x === wx0) ctx.moveTo(x, yy); else ctx.lineTo(x, yy); }
        ctx.stroke();
        ctx.fillStyle = css('--ink-2'); put(ctx, tr('光子 λ = ', 'photon λ = ') + fmt(s.lam, 1) + ' nm', Math.max(ex + 12, Math.min(wx1, w - 150)), yb - 12, w);
      }
      // a spectrum strip 90–1900 nm, log scale, marking every line that ends on this lower level
      var sx0 = 20, sx1 = w - 20, sy = h - 46, Lmin = 90, Lmax = 1900;
      var SX = function (l) { return sx0 + Math.log(l / Lmin) / Math.log(Lmax / Lmin) * (sx1 - sx0); };
      for (var nm = 380; nm <= 750; nm += 2) { ctx.fillStyle = waveRGB(nm); ctx.globalAlpha = 0.35; ctx.fillRect(SX(nm), sy, SX(nm + 2) - SX(nm) + 0.5, 16); }
      ctx.globalAlpha = 1; ctx.strokeStyle = css('--ink-3'); ctx.lineWidth = 1; ctx.strokeRect(sx0, sy, sx1 - sx0, 16);
      for (var u = s.b + 1; u <= 12; u++) {
        var l = HC_EV_NM / (En(u) - En(s.b));
        if (l < Lmin || l > Lmax) continue;
        var cur = (u === s.a);
        ctx.fillStyle = cur ? (waveRGB(l) || css('--qu')) : css('--ink-3');
        ctx.fillRect(SX(l) - (cur ? 1.5 : 0.5), sy - (cur ? 6 : 0), cur ? 3 : 1, cur ? 28 : 16);
      }
      ctx.fillStyle = css('--ink-2'); ctx.textAlign = 'center';
      [100, 200, 400, 700, 1000, 1800].forEach(function (g) { ctx.fillText(String(g), SX(g), sy + 30); });
      put(ctx, phone ? tr('谱线位置（nm，对数刻度）：终点相同的全部谱线', 'Lines that end on the same level (nm, log scale)')
                     : tr('谱线位置（nm，对数刻度）：这一组终点相同的全部谱线', 'Line positions (nm, log scale): every line that ends on the same lower level'), (sx0 + sx1) / 2, h - 2, w);
      cv.cv.setAttribute('aria-label', tr('氢原子能级跃迁', 'Hydrogen level transition') + ' ' + s.a + ' → ' + s.b);
      var vis = s.lam >= 380 && s.lam <= 750;
      setRead(out, [
        'ΔE = ' + fmt(s.dE, 3) + ' eV · λ = hc/ΔE = ' + fmt(s.lam, 1) + ' nm ' + tr('（真空）', '(vacuum)'),
        tr(SERIES[s.b][0], SERIES[s.b][1]) + ' · ' + (vis ? tr('看得见', 'visible') : (s.lam < 380 ? tr('紫外，看不见', 'ultraviolet, invisible') : tr('红外，看不见', 'infrared, invisible')))
      ]);
    }
    function restart() { t = 0; draw(); life.kick(); }
    hi.input.addEventListener('input', restart); lo.input.addEventListener('input', restart); replay.addEventListener('click', restart);
    var life = lifecycle(box, cv, draw, tick);
  }

  /* ---------------------------------------------------------------------------------------
   * 4. The double slit, one electron at a time.
   *    An electron accelerated through V volts (non-relativistic, V ≤ 2000 V here):
   *      λ = h / sqrt(2 m_e e V)                                   (de Broglie, 1924)
   *    Far-field probability at position x on a screen a distance L away
   *    (OpenStax University Physics Vol. 3, §3.2 and §4.2–4.3):
   *      both slits open, path unknown:  P12(x) ∝ cos²(π d x / λL) · (sin β / β)²,  β = π a x / λL
   *      path known:                     P1 + P2 ∝ (sin β / β)²     (the cos² factor is gone)
   *    Each electron is drawn as one dot at an x sampled from that probability.
   * ------------------------------------------------------------------------------------- */
  var M_E = 9.1093837139e-31;     // kg, electron mass (CODATA 2022)
  var M_N = 1.67492750056e-27;    // kg, neutron mass (CODATA 2022)
  var AMU = 1.66053906892e-27;    // kg, atomic mass constant (CODATA 2022)
  var A0 = 5.29177210544e-11;     // m, Bohr radius (CODATA 2022)

  function doubleslit(box) {
    var cv = makeCanvas(box, 0.56, 330), ctx = cv.ctx;
    var row = el('div', { class: 'qsim-row' }); box.appendChild(row);
    var volt = slider(row, '加速电压 V（伏）', 'Accelerating voltage V (volts)', 100, 2000, 50, 600);
    var sep = slider(row, '缝间距 d（nm）', 'Slit separation d (nm)', 120, 600, 4, 272);
    var wid = slider(row, '缝宽 a（nm）', 'Slit width a (nm)', 20, 120, 2, 62);
    var rate = slider(row, '每秒电子数', 'Electrons per second', 0, 3, 0.5, 1.5);
    var which = checkbox(row, ' 探测每个电子走哪条缝', ' Detect which slit each electron takes', false);
    var curve = checkbox(row, ' 显示理论曲线', ' Show the predicted curve', false);
    var add = button(row, '+1000 个电子', '+1000 electrons');
    var clear = button(row, '↺ 清空', '↺ Clear');
    var out = readout(box);

    var L = 1.0, XW = 1.0e-3;                      // screen 1 m away; we show x from −1 mm to +1 mm
    var NG = 1200, NB = 100, MAXN = 60000;
    var cdf = new Float64Array(NG), pbin = new Float64Array(NB);
    var hx = new Float32Array(MAXN), hy = new Float32Array(MAXN), bins = new Int32Array(NB), n = 0, acc = 0;
    var layer = document.createElement('canvas'), lctx = layer.getContext('2d'), layerKey = '';

    function lambda() { return H / Math.sqrt(2 * M_E * EV * volt.v); }
    function prob(x) {
      var lm = lambda(), b = Math.PI * wid.v * 1e-9 * x / (lm * L);
      var env = b === 0 ? 1 : Math.pow(Math.sin(b) / b, 2);
      if (which.checked) return env;
      var c = Math.cos(Math.PI * sep.v * 1e-9 * x / (lm * L));
      return 2 * c * c * env;
    }
    function rebuild() {
      var sum = 0, i;
      for (i = 0; i < NB; i++) pbin[i] = 0;
      for (i = 0; i < NG; i++) {
        var p = prob(-XW + 2 * XW * (i + 0.5) / NG);
        sum += p; cdf[i] = sum; pbin[Math.floor(i * NB / NG)] += p;
      }
      for (i = 0; i < NG; i++) cdf[i] /= sum;
      for (i = 0; i < NB; i++) pbin[i] /= sum;
    }
    function reset() {
      n = 0; acc = 0; for (var i = 0; i < NB; i++) bins[i] = 0;
      layerKey = '';
      if (reduceMotion) addMany(3000);
    }
    function addOne() {
      if (n >= MAXN) return;
      var u = Math.random(), lo = 0, hi = NG - 1;
      while (lo < hi) { var mid = (lo + hi) >> 1; if (cdf[mid] < u) lo = mid + 1; else hi = mid; }
      var fx = (lo + Math.random()) / NG;            // 0..1 across the screen
      hx[n] = fx; hy[n] = Math.random(); bins[Math.min(NB - 1, Math.floor(fx * NB))]++;
      dot(n); n++;
    }
    function addMany(k) { for (var i = 0; i < k; i++) addOne(); }
    function geom() {
      var w = cv.size.w, h = cv.size.h, pl = 14, pr = 14;
      var top = 26, mid = Math.round(h * 0.55);
      return { w: w, h: h, x0: pl, x1: w - pr, sy0: top, sy1: mid, hy0: mid + 16, hy1: h - 44 };
    }
    function dot(i) {
      if (!layerKey) return;
      var g = geom();
      lctx.fillRect(g.x0 + hx[i] * (g.x1 - g.x0) - 0.9, g.sy0 + 3 + hy[i] * (g.sy1 - g.sy0 - 6) - 0.9, 1.8, 1.8);
    }
    function repaint(key) {
      var dpr = window.devicePixelRatio || 1;
      layer.width = cv.cv.width; layer.height = cv.cv.height;
      lctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      lctx.clearRect(0, 0, cv.size.w, cv.size.h);
      lctx.fillStyle = css('--qu'); lctx.globalAlpha = 0.85;
      layerKey = key;
      for (var i = 0; i < n; i++) dot(i);
    }
    function tick(dt) {
      acc += dt * Math.pow(10, rate.v);
      var k = Math.floor(acc); acc -= k; addMany(Math.min(k, 400));
    }

    function draw() {
      var g = geom(), w = g.w, h = g.h, lm = lambda();
      volt.out.textContent = volt.v + ' V'; sep.out.textContent = sep.v + ' nm'; wid.out.textContent = wid.v + ' nm';
      rate.out.textContent = '≈ ' + Math.round(Math.pow(10, rate.v)) + ' /s';
      var key = w + 'x' + h + css('--qu');
      if (key !== layerKey) repaint(key);
      ctx.clearRect(0, 0, w, h);
      // the detector screen with its dots
      ctx.fillStyle = css('--surface-2'); ctx.fillRect(g.x0, g.sy0, g.x1 - g.x0, g.sy1 - g.sy0);
      ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.drawImage(layer, 0, 0); ctx.restore();
      ctx.strokeStyle = css('--ink-3'); ctx.lineWidth = 1; ctx.strokeRect(g.x0 + 0.5, g.sy0 + 0.5, g.x1 - g.x0 - 1, g.sy1 - g.sy0 - 1);
      font(ctx, 11); ctx.fillStyle = css('--ink-2'); ctx.textAlign = 'left';
      ctx.fillText(tr('探测屏：一个点 = 一个电子', 'Detector screen: one dot = one electron'), g.x0, 16);
      ctx.textAlign = 'right'; ctx.fillText('N = ' + n + (n >= MAXN ? tr('（已满，请清空）', ' (full: clear to go on)') : ''), g.x1, 16);
      // histogram of arrivals, and the predicted counts N · P(bin)
      var cmax = 5, i;
      for (i = 0; i < NB; i++) { if (bins[i] > cmax) cmax = bins[i]; if (curve.checked && n * pbin[i] > cmax) cmax = n * pbin[i]; }
      var bw = (g.x1 - g.x0) / NB, hh = g.hy1 - g.hy0;
      ctx.fillStyle = css('--qu'); ctx.globalAlpha = 0.6;
      for (i = 0; i < NB; i++) { var bh = bins[i] / cmax * hh; ctx.fillRect(g.x0 + i * bw, g.hy1 - bh, Math.max(1, bw - 0.6), bh); }
      ctx.globalAlpha = 1;
      if (curve.checked && n > 0) {
        ctx.strokeStyle = css('--ink'); ctx.lineWidth = 1.5; ctx.beginPath();
        for (i = 0; i < NB; i++) { var yy = g.hy1 - n * pbin[i] / cmax * hh, xx = g.x0 + (i + 0.5) * bw; if (i) ctx.lineTo(xx, yy); else ctx.moveTo(xx, yy); }
        ctx.stroke();
      }
      ctx.strokeStyle = css('--ink-3'); ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(g.x0, g.hy1 + 0.5); ctx.lineTo(g.x1, g.hy1 + 0.5); ctx.stroke();
      ctx.fillStyle = css('--ink-2'); ctx.textAlign = 'left';
      ctx.fillText(tr('每一格里的电子数', 'Electrons counted in each bin') + (curve.checked ? tr('　细线 = 理论预言 N·P(x)', '   thin line = prediction N·P(x)') : ''), g.x0, g.hy0 - 3);
      ctx.textAlign = 'center';
      [-1000, -500, 0, 500, 1000].forEach(function (um) {
        var tx = g.x0 + (um * 1e-6 + XW) / (2 * XW) * (g.x1 - g.x0);
        ctx.fillRect(tx - 0.5, g.hy1, 1, 4);
        ctx.textAlign = um === -1000 ? 'left' : um === 1000 ? 'right' : 'center';
        ctx.fillText(String(um), tx, g.hy1 + 16);
      });
      ctx.textAlign = 'center';
      ctx.fillText(tr('屏上的位置 x（μm）　缝到屏 L = 1 m', 'Position on the screen x (μm)   slits to screen L = 1 m'), (g.x0 + g.x1) / 2, h - 8);
      cv.cv.setAttribute('aria-label', tr('双缝实验：电子逐个到达，已到达 ', 'Double slit: electrons arriving one by one, so far ') + n);
      setRead(out, [
        'λ = h/√(2·m·eV) = ' + fmt(lm * 1e12, 1) + ' pm',
        tr('条纹间距 λL/d = ', 'Fringe spacing λL/d = ') + fmt(lm * L / (sep.v * 1e-9) * 1e6, 0) + ' μm',
        tr('单缝包络第一个零点 λL/a = ', 'First zero of the single-slit envelope λL/a = ') + fmt(lm * L / (wid.v * 1e-9) * 1e6, 0) + ' μm',
        which.checked ? tr('已知路径：P = P₁ + P₂，没有条纹', 'Path known: P = P₁ + P₂, no fringes')
                      : tr('路径未知：P = |ψ₁ + ψ₂|²，有条纹', 'Path unknown: P = |ψ₁ + ψ₂|², fringes')
      ]);
    }
    function changed() { rebuild(); reset(); draw(); life.kick(); }
    [volt.input, sep.input, wid.input].forEach(function (i) { i.addEventListener('input', changed); });
    rate.input.addEventListener('input', function () { draw(); life.kick(); });
    which.addEventListener('change', changed);
    curve.addEventListener('change', draw);
    add.addEventListener('click', function () { addMany(1000); draw(); });
    clear.addEventListener('click', function () { reset(); draw(); life.kick(); });
    rebuild(); reset();
    var life = lifecycle(box, cv, draw, tick);
  }

  /* ---------------------------------------------------------------------------------------
   * 5. The matter-wave ladder: λ = h / p for anything that moves.
   *    p = γ m v with γ = 1 / sqrt(1 − v²/c²), so the same line serves a fast electron.
   *    Masses: electron and neutron CODATA 2022; C60 = 720 u; the sodium nanoparticles of
   *    Pedalino et al. (arXiv:2507.21211) average 172 kDa at about 160 m/s, 8 nm across;
   *    the basketball (0.65 kg, 10 m/s) is OpenStax University Physics Vol. 3, Example 6.11.
   * ------------------------------------------------------------------------------------- */
  var THINGS = [
    { value: 'e', m: M_E, lv: 6.64, size: 0, zh: '电子', en: 'Electron' },
    { value: 'n', m: M_N, lv: 3.44, size: 0, zh: '中子', en: 'Neutron' },
    { value: 'c60', m: 720 * AMU, lv: 2.3, size: 1e-9, zh: 'C60 分子（720 u）', en: 'C60 molecule (720 u)' },
    { value: 'na', m: 172000 * AMU, lv: 2.2, size: 8e-9, zh: '钠纳米颗粒（172 000 u）', en: 'Sodium nanoparticle (172,000 u)' },
    { value: 'ball', m: 0.65, lv: 1, size: 0.24, zh: '篮球（0.65 kg）', en: 'Basketball (0.65 kg)' }
  ];

  function matterwave(box) {
    var cv = makeCanvas(box, 0.36, 250), ctx = cv.ctx;
    var row = el('div', { class: 'qsim-row' }); box.appendChild(row);
    var thing = select(row, '物体', 'Object', THINGS.map(function (t) { return { value: t.value, zh: t.zh, en: t.en }; }), 'e');
    var speed = slider(row, '速度 v（m/s，对数）', 'Speed v (m/s, log scale)', -3, 8.4, 0.01, 6.64);
    var out = readout(box);
    var E0 = -36, E1 = 0;                           // axis from 10⁻³⁶ m to 1 m

    function cur() { return THINGS.filter(function (t) { return t.value === thing.value; })[0]; }
    function draw() {
      var w = cv.size.w, h = cv.size.h, t = cur(), v = Math.min(Math.pow(10, speed.v), 0.99 * C);
      var gamma = 1 / Math.sqrt(1 - v * v / (C * C)), p = gamma * t.m * v, lm = H / p;
      speed.out.textContent = sci10(v, 1) + ' m/s';
      ctx.clearRect(0, 0, w, h);
      var pl = 18, pr = 18, ay = h - 58;
      var X = function (m) { return pl + (Math.log10(m) - E0) / (E1 - E0) * (w - pl - pr); };
      // axis with a tick every decade and a label every 6
      ctx.strokeStyle = css('--ink-3'); ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(pl, ay); ctx.lineTo(w - pr, ay); ctx.stroke();
      font(ctx, 11); ctx.fillStyle = css('--ink-2'); ctx.textAlign = 'center';
      for (var e = E0; e <= E1; e++) {
        var tx = X(Math.pow(10, e)); ctx.fillStyle = css('--ink-3'); ctx.fillRect(tx - 0.5, ay, 1, e % 6 === 0 ? 7 : 3);
        if (e % 6 === 0) { ctx.fillStyle = css('--ink-2'); ctx.fillText(e === 0 ? '1 m' : pow10(e), tx, ay + 20); }
      }
      ctx.fillStyle = css('--ink-2');
      ctx.fillText(tr('长度（米，对数刻度：每一小格是 10 倍）', 'Length (metres, log scale: each small tick is a factor of 10)'), w / 2, h - 10);
      // landmarks: visible light, an atom, a nucleus
      for (var nm = 380; nm <= 750; nm += 5) { ctx.fillStyle = waveRGB(nm); ctx.fillRect(X(nm * 1e-9), ay - 9, Math.max(1.5, X((nm + 5) * 1e-9) - X(nm * 1e-9) + 0.5), 8); }
      // the de Broglie wavelength: its line goes down first, so that every label stays readable on top of it
      var lx = X(Math.max(lm, 1e-36));
      ctx.strokeStyle = css('--qu'); ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(lx, ay); ctx.lineTo(lx, 60); ctx.stroke(); ctx.lineWidth = 1;
      function label(str, x, y, align) { ctx.textAlign = align; put(ctx, str, x, y, w, true); }
      var marks = [[5.5e-7, '可见光', 'visible light', 0], [1e-10, '原子', 'atom', 1], [1e-15, '原子核', 'nucleus', 0]];
      marks.forEach(function (mk) {
        var mx = X(mk[0]), ty = ay - 16 - mk[3] * 14;
        ctx.strokeStyle = css('--ink-3'); ctx.setLineDash([2, 3]); ctx.beginPath(); ctx.moveTo(mx, ay); ctx.lineTo(mx, ty + 3); ctx.stroke(); ctx.setLineDash([]);
        ctx.fillStyle = css('--ink-2'); label(tr(mk[1], mk[2]), mx - (mk[3] ? 5 : 0), ty, mk[3] ? 'right' : 'center');
      });
      // the object's own size, when it has one
      if (t.size) {
        var sx = X(t.size);
        ctx.strokeStyle = css('--ink-2'); ctx.beginPath(); ctx.moveTo(sx, ay - 12); ctx.lineTo(sx, ay - 42); ctx.stroke();
        ctx.fillStyle = css('--ink-2'); ctx.beginPath(); ctx.moveTo(sx, ay - 2); ctx.lineTo(sx - 5, ay - 12); ctx.lineTo(sx + 5, ay - 12); ctx.fill();
        label(tr('它自己的大小', 'its own size'), sx, ay - 46, 'center');
      }
      ctx.fillStyle = css('--qu'); ctx.beginPath(); ctx.arc(lx, ay, 5, 0, 7); ctx.fill();
      var side = lx > w * 0.6 ? 'right' : 'left', off = side === 'right' ? -8 : 8;
      font(ctx, 13); label('λ = h/p = ' + sci10(lm, 2) + ' m', lx + off, 34, side);
      font(ctx, 11); ctx.fillStyle = css('--ink-2');
      label(tr(t.zh, t.en) + ' · v = ' + sci10(v, 1) + ' m/s', lx + off, 52, side);
      cv.cv.setAttribute('aria-label', tr('物质波波长标尺：', 'Matter-wavelength ladder: ') + tr(t.zh, t.en) + ', λ = ' + sci10(lm, 2) + ' m');
      setRead(out, [
        tr('动量 p = γmv = ', 'Momentum p = γmv = ') + sci10(p, 2) + ' kg·m/s',
        'λ = h/p = ' + sci10(lm, 2) + ' m',
        tr('λ 是原子大小（10⁻¹⁰ m）的 ', 'λ is ') + sci10(lm / 1e-10, 1) + tr(' 倍', ' times the size of an atom (10⁻¹⁰ m)'),
        tr('想在 1 m 外看到 1 mm 宽的条纹，缝距要 d = 1000·λ = ', 'For fringes 1 mm apart on a screen 1 m away the slits must be d = 1000·λ = ') + sci10(1000 * lm, 1) + ' m'
      ]);
    }
    speed.input.addEventListener('input', draw);
    thing.addEventListener('change', function () { speed.input.value = cur().lv; draw(); });
    lifecycle(box, cv, draw);
  }

  /* ---------------------------------------------------------------------------------------
   * 6. A de Broglie wave on a circular orbit (de Broglie 1924; OpenStax UP3 Eq. 6.59–6.60).
   *    N = 2πr / λ is the number of wavelengths on the circumference. With the Coulomb force
   *    as the centripetal force and λ = h/(mv), N = sqrt(r / a₀), so r = N² a₀.
   *    The wave meets itself after one lap only when N is a whole number; then
   *    m v r = N ħ (Bohr's condition) and E = −13.598434 eV / N².
   *    After M laps the summed amplitude is |sin(πNM) / (M sin(πN))| of a single lap.
   * ------------------------------------------------------------------------------------- */
  function orbitwave(box) {
    var cv = makeCanvas(box, 0.5, 290), ctx = cv.ctx;
    var row = el('div', { class: 'qsim-row' }); box.appendChild(row);
    var num = slider(row, '周长上的波长数 N = 2πr/λ', 'Wavelengths on the circumference N = 2πr/λ', 1, 5, 0.05, 3);
    var out = readout(box);
    var LAPS = 4, M = 8;

    function left(N) { var d = Math.abs(N - Math.round(N)); return d < 1e-6 ? 1 : Math.abs(Math.sin(Math.PI * N * M) / (M * Math.sin(Math.PI * N))); }
    function draw() {
      var w = cv.size.w, h = cv.size.h, N = num.v, whole = Math.abs(N - Math.round(N)) < 1e-6;
      num.out.textContent = fmt(N, 2);
      ctx.clearRect(0, 0, w, h);
      var split = w < 560 ? w * 0.5 : w * 0.44;
      var cx = split / 2, cy = (h - 30) / 2 + 6, R = Math.min(split / 2 - 34, (h - 30) / 2 - 30), A = Math.max(8, R * 0.16);
      // the orbit and the nucleus
      ctx.strokeStyle = css('--ink-3'); ctx.lineWidth = 1; ctx.setLineDash([3, 4]);
      ctx.beginPath(); ctx.arc(cx, cy, R, 0, 2 * Math.PI); ctx.stroke(); ctx.setLineDash([]);
      ctx.fillStyle = css('--ink-2'); ctx.beginPath(); ctx.arc(cx, cy, 4, 0, 7); ctx.fill();
      // the wave, lap after lap; later laps fainter
      for (var lap = LAPS - 1; lap >= 0; lap--) {
        ctx.strokeStyle = whole ? css('--qu') : (lap === 0 ? css('--qu') : css('--ink-3'));
        ctx.globalAlpha = lap === 0 ? 1 : 0.6 - 0.13 * lap; ctx.lineWidth = lap === 0 ? 2.5 : 1.5;
        ctx.beginPath();
        for (var i = 0; i <= 360; i++) {
          var th = i / 360 * 2 * Math.PI, rr = R + A * Math.sin(N * (th + 2 * Math.PI * lap));
          var px = cx + rr * Math.cos(th), py = cy - rr * Math.sin(th);
          if (i) ctx.lineTo(px, py); else ctx.moveTo(px, py);
        }
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
      // where a lap starts and ends
      ctx.strokeStyle = css('--ink-2'); ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(cx + R - A - 6, cy); ctx.lineTo(cx + R + A + 6, cy); ctx.stroke();
      font(ctx, 11); ctx.fillStyle = css('--ink-2'); ctx.textAlign = 'center';
      ctx.fillText(tr('起点 = 一圈的终点', 'start = end of a lap'), cx, h - 26);
      ctx.fillStyle = whole ? css('--qu') : css('--ink-2');
      var verdict = whole ? tr('首尾相接：每一圈都落在同一条线上', 'It closes: every lap falls on the same line')
                          : tr('接不上：每绕一圈错开一点（灰线）', 'It does not close: each lap is shifted (grey)');
      ctx.fillText(verdict, Math.max(cx, ctx.measureText(verdict).width / 2 + 4), h - 10);   // on a phone the text is wider than the orbit
      // what is left after M laps, as a function of N
      var gx0 = split + 44, gx1 = w - 14, gy0 = h - 56, gy1 = 30;
      var GX = function (n) { return gx0 + (n - 1) / 4 * (gx1 - gx0); }, GY = function (v) { return gy0 - v * (gy0 - gy1); };
      axes(ctx, gx0, gy0, gx1, gy1);
      ctx.fillStyle = css('--ink-2'); ctx.textAlign = 'center';
      for (var n = 1; n <= 5; n++) ctx.fillText(String(n), GX(n), gy0 + 14);
      ctx.fillText('N = 2πr/λ', (gx0 + gx1) / 2, gy0 + 30);
      ctx.textAlign = 'right'; ctx.fillText('1', gx0 - 5, GY(1) + 4); ctx.fillText('0', gx0 - 5, GY(0) + 4);
      var gt = tr('绕 8 圈叠加后剩下的振幅', 'Amplitude left after 8 laps are added');
      ctx.textAlign = 'left'; ctx.fillText(gt, Math.max(4, Math.min(gx0 + 4, w - 6 - ctx.measureText(gt).width)), gy1 - 12);
      ctx.strokeStyle = css('--qu'); ctx.lineWidth = 1.5; ctx.beginPath();
      for (var j = 0; j <= 800; j++) { var nn = 1 + 4 * j / 800, yv = GY(left(nn)); if (j) ctx.lineTo(GX(nn), yv); else ctx.moveTo(GX(nn), yv); }
      ctx.stroke();
      ctx.fillStyle = whole ? css('--qu') : css('--ink-2'); ctx.beginPath(); ctx.arc(GX(N), GY(left(N)), 5, 0, 7); ctx.fill();
      cv.cv.setAttribute('aria-label', tr('圆轨道上的 de Broglie 波，N = ', 'A de Broglie wave on a circular orbit, N = ') + fmt(N, 2));
      setRead(out, [
        tr('轨道半径 r = N²·a₀ = ', 'Orbit radius r = N²·a₀ = ') + fmt(N * N * A0 * 1e9, 4) + ' nm',
        tr('8 圈后剩下的振幅：', 'Amplitude left after 8 laps: ') + fmt(left(N) * 100, 0) + ' %',
        whole ? tr('允许的轨道：m·v·r = ', 'Allowed orbit: m·v·r = ') + Math.round(N) + 'ħ · E = −13.598434 / ' + Math.round(N) + '² = ' + '−' + fmt(-En(Math.round(N)), 3) + ' eV'
              : tr('不是整数：波自己把自己抵消，这个半径不允许', 'Not a whole number: the wave cancels itself, so this radius is not allowed')
      ]);
    }
    num.input.addEventListener('input', draw);
    lifecycle(box, cv, draw);
  }

  /* An arrow from (x0, y0) to (x1, y1) in the current stroke colour, with a filled head. */
  function arrowTo(ctx, x0, y0, x1, y1, head) {
    var a = Math.atan2(y1 - y0, x1 - x0), L = Math.hypot(x1 - x0, y1 - y0), hd = Math.min(head || 9, L * 0.6);
    ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke();
    if (L < 2) return;
    ctx.fillStyle = ctx.strokeStyle; ctx.beginPath(); ctx.moveTo(x1, y1);
    ctx.lineTo(x1 - hd * Math.cos(a - 0.4), y1 - hd * Math.sin(a - 0.4)); ctx.lineTo(x1 - hd * Math.cos(a + 0.4), y1 - hd * Math.sin(a + 0.4));
    ctx.closePath(); ctx.fill();
  }

  /* ---------------------------------------------------------------------------------------
   * 7. Adding arrows. N complex numbers, each turned by φ from the one before, placed head to tail.
   *    N = 2 with lengths A₁ = 1 and A₂:  |A₁ + A₂ e^{iφ}|² = A₁² + A₂² + 2 A₁ A₂ cos φ
   *                                        (Feynman Lectures Vol. I, Eq. 29.16)
   *    N equal arrows:                     |Σ e^{ikφ}|² = sin²(Nφ/2) / sin²(φ/2)        (Eq. 30.3)
   *    An overall phase α turns every arrow together and changes no squared modulus.
   * ------------------------------------------------------------------------------------- */
  function phasor(box) {
    var cv = makeCanvas(box, 0.42, 280, 480), ctx = cv.ctx;
    var row = el('div', { class: 'qsim-row' }); box.appendChild(row);
    var ph = slider(row, '相邻箭头的夹角 φ（度）', 'Angle φ between neighbours (degrees)', 0, 360, 1, 60);
    var num = slider(row, '箭头个数 N', 'Number of arrows N', 2, 8, 1, 2);
    var rat = slider(row, '第二个箭头的长度 A₂/A₁（N = 2 时）', 'Length of the second arrow A₂/A₁ (when N = 2)', 0, 1, 0.05, 1);
    var glob = slider(row, '整体相位 α（度）', 'Overall phase α (degrees)', 0, 360, 1, 0);
    var out = readout(box);

    function amps() { var N = num.v, a = []; for (var k = 0; k < N; k++) a.push(k === 1 && N === 2 ? rat.v : 1); return a; }
    function total(deg, a) { var f = deg * Math.PI / 180, re = 0, im = 0; a.forEach(function (A, k) { re += A * Math.cos(k * f); im += A * Math.sin(k * f); }); return re * re + im * im; }
    function draw() {
      var w = cv.size.w, h = cv.size.h, phone = w < PHONE, N = num.v, a = amps(), f = ph.v * Math.PI / 180, al = glob.v * Math.PI / 180;
      ph.out.textContent = ph.v + '°'; num.out.textContent = String(N); rat.out.textContent = fmt(rat.v, 2); glob.out.textContent = glob.v + '°';
      rat.input.disabled = N !== 2;
      ctx.clearRect(0, 0, w, h);
      // the arrows, head to tail; the picture is centred on the chain's bounding box
      var pw = phone ? w : w * 0.46, phh = phone ? 250 : h, sumA = a.reduce(function (t, x) { return t + x; }, 0);
      var U = (Math.min(pw, phh) - 64) / Math.max(sumA, 1.5), pts = [[0, 0]];
      a.forEach(function (A, k) { var q = pts[pts.length - 1]; pts.push([q[0] + A * Math.cos(al + k * f), q[1] + A * Math.sin(al + k * f)]); });
      var xs = pts.map(function (q) { return q[0]; }), ys = pts.map(function (q) { return q[1]; });
      var mx = (Math.min.apply(null, xs) + Math.max.apply(null, xs)) / 2, my = (Math.min.apply(null, ys) + Math.max.apply(null, ys)) / 2;
      var PX = function (q) { return pw / 2 + (q[0] - mx) * U; }, PY = function (q) { return phh / 2 + 8 - (q[1] - my) * U; };
      font(ctx, 11); ctx.fillStyle = css('--ink-2'); ctx.textAlign = 'left';
      put(ctx, tr('箭头首尾相接；粗箭头是它们的和', 'Arrows head to tail; the thick arrow is their sum'), 10, 16, w);
      ctx.lineWidth = 2;
      for (var k = 0; k < N; k++) { ctx.strokeStyle = css(k % 2 ? '--ink-3' : '--ink-2'); arrowTo(ctx, PX(pts[k]), PY(pts[k]), PX(pts[k + 1]), PY(pts[k + 1]), 8); }
      ctx.strokeStyle = css('--qu'); ctx.lineWidth = 3.5; arrowTo(ctx, PX(pts[0]), PY(pts[0]), PX(pts[N]), PY(pts[N]), 11);
      ctx.fillStyle = css('--ink-2'); ctx.beginPath(); ctx.arc(PX(pts[0]), PY(pts[0]), 3.5, 0, 7); ctx.fill();
      // |sum|² against φ
      var gx0 = (phone ? 0 : pw) + 46, gx1 = w - 14, gy0 = h - 46, gy1 = phone ? phh + 30 : 34, top = sumA * sumA;
      var GX = function (d) { return gx0 + d / 360 * (gx1 - gx0); }, GY = function (v) { return gy0 - v / top * (gy0 - gy1); };
      axes(ctx, gx0, gy0, gx1, gy1);
      ctx.lineWidth = 1; font(ctx, 11); ctx.fillStyle = css('--ink-2'); ctx.textAlign = 'center';
      [0, 90, 180, 270, 360].forEach(function (d) { ctx.fillText(d + '°', GX(d), gy0 + 14); });
      ctx.fillText(tr('夹角 φ', 'angle φ'), (gx0 + gx1) / 2, gy0 + 30);
      ctx.textAlign = 'right'; ctx.fillText('0', gx0 - 5, GY(0) + 4); ctx.fillText(fmt(top, top % 1 ? 2 : 0), gx0 - 5, GY(top) + 4);
      ctx.textAlign = 'left'; put(ctx, tr('|箭头之和|²', '|sum of the arrows|²'), gx0 + 6, gy1 - 10, w);
      ctx.strokeStyle = css('--qu'); ctx.lineWidth = 1.5; ctx.beginPath();
      for (var d = 0; d <= 360; d += 1) { var yv = GY(total(d, a)); if (d) ctx.lineTo(GX(d), yv); else ctx.moveTo(GX(d), yv); }
      ctx.stroke();
      var now = total(ph.v, a);
      ctx.fillStyle = css('--qu'); ctx.beginPath(); ctx.arc(GX(ph.v), GY(now), 5, 0, 7); ctx.fill();
      cv.cv.setAttribute('aria-label', tr('箭头相加：N = ', 'Adding arrows: N = ') + N + ', φ = ' + ph.v + '°');
      var sh = Math.sin(f / 2), closed = Math.abs(sh) < 1e-9 ? N * N : Math.pow(Math.sin(N * f / 2) / sh, 2);
      setRead(out, [
        tr('|和|² = ', '|sum|² = ') + fmt(now, 3) + tr('（单个箭头 = 1）', ' (one arrow = 1)'),
        N === 2 ? 'A₁² + A₂² + 2·A₁·A₂·cos φ = ' + fmt(1 + rat.v * rat.v + 2 * rat.v * Math.cos(f), 3)
                : 'sin²(Nφ/2) / sin²(φ/2) = ' + fmt(closed, 3),
        tr('φ = 2π·Δr/λ：路程差 Δr = ', 'φ = 2π·Δr/λ: path difference Δr = ') + fmt(ph.v / 360, 3) + ' λ',
        now > 0.98 * top ? tr('箭头排成一条直线：相长', 'The arrows line up: constructive')
          : now < 0.004 * top ? tr('箭头首尾相接绕回起点：相消', 'The arrows close up on their start: destructive')
          : tr('介于相长和相消之间', 'Between constructive and destructive')
      ]);
    }
    [ph.input, num.input, rat.input, glob.input].forEach(function (i) { i.addEventListener('input', draw); });
    lifecycle(box, cv, draw);
  }

  /* ---------------------------------------------------------------------------------------
   * 8. Euler's formula as a limit: (1 + iθ/n)ⁿ → cos θ + i sin θ.
   *    Each factor 1 + iθ/n has modulus sqrt(1 + θ²/n²) and angle arctan(θ/n), so the product has
   *    modulus (1 + θ²/n²)^(n/2) → 1 and angle n·arctan(θ/n) → θ. The broken line joins the
   *    partial products (1 + iθ/n)^k, k = 0 … n.
   * ------------------------------------------------------------------------------------- */
  function euler(box) {
    var cv = makeCanvas(box, 0.5, 330, 340), ctx = cv.ctx;
    var row = el('div', { class: 'qsim-row' }); box.appendChild(row);
    var th = slider(row, '角度 θ（度）', 'Angle θ (degrees)', 0, 360, 1, 80);
    var nn = slider(row, '步数 n', 'Number of steps n', 1, 200, 1, 4);
    var out = readout(box);

    function draw() {
      var w = cv.size.w, h = cv.size.h, t = th.v * Math.PI / 180, n = nn.v;
      th.out.textContent = th.v + '°'; nn.out.textContent = String(n);
      ctx.clearRect(0, 0, w, h);
      var pts = [[1, 0]], fr = 1, fi = t / n;
      for (var k = 0; k < n; k++) { var q = pts[k]; pts.push([q[0] * fr - q[1] * fi, q[0] * fi + q[1] * fr]); }
      var end = pts[n], mod = Math.hypot(end[0], end[1]), ang = n * Math.atan(t / n);
      var ext = Math.max(1.25, Math.min(3.2, pts.reduce(function (m, q) { return Math.max(m, Math.abs(q[0]), Math.abs(q[1])); }, 0) * 1.08));
      var cx = w / 2, cy = h / 2 + 6, R = (Math.min(w, h) / 2 - 24) / ext;
      var X = function (q) { return cx + q[0] * R; }, Y = function (q) { return cy - q[1] * R; };
      // axes, unit circle
      ctx.strokeStyle = css('--ink-3'); ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(cx - R * ext, cy); ctx.lineTo(cx + R * ext, cy); ctx.moveTo(cx, cy - R * ext); ctx.lineTo(cx, cy + R * ext); ctx.stroke();
      ctx.setLineDash([3, 4]); ctx.beginPath(); ctx.arc(cx, cy, R, 0, 2 * Math.PI); ctx.stroke(); ctx.setLineDash([]);
      font(ctx, 11); ctx.fillStyle = css('--ink-2'); ctx.textAlign = 'left';
      ctx.fillText('1', cx + R + 4, cy + 14); ctx.fillText('i', cx + 5, cy - R - 4); ctx.fillText('Re', cx + R * ext - 16, cy - 6); ctx.fillText('Im', cx + 6, cy - R * ext + 10);
      put(ctx, tr('折线：(1 + iθ/n)ᵏ，k = 0 … n　空心圆：e^(iθ)', 'Broken line: (1 + iθ/n)ᵏ, k = 0 … n   open circle: e^(iθ)'), 10, 16, w);
      // the target e^{iθ} with its projections
      var tg = [Math.cos(t), Math.sin(t)];
      ctx.strokeStyle = css('--qu'); ctx.setLineDash([3, 3]); ctx.beginPath(); ctx.moveTo(X(tg), Y(tg)); ctx.lineTo(X(tg), cy); ctx.moveTo(X(tg), Y(tg)); ctx.lineTo(cx, Y(tg)); ctx.stroke(); ctx.setLineDash([]);
      ctx.beginPath(); ctx.arc(cx, cy, Math.min(26, R * 0.3), -t, 0); ctx.stroke();
      // the partial products
      ctx.strokeStyle = css('--ink-2'); ctx.lineWidth = n > 40 ? 1.5 : 2; ctx.beginPath();
      pts.forEach(function (q, k) { if (k) ctx.lineTo(X(q), Y(q)); else ctx.moveTo(X(q), Y(q)); });
      ctx.stroke();
      if (n <= 40) { ctx.fillStyle = css('--ink-2'); pts.forEach(function (q) { ctx.beginPath(); ctx.arc(X(q), Y(q), n > 16 ? 2 : 3, 0, 7); ctx.fill(); }); }
      ctx.strokeStyle = css('--qu'); ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(X(tg), Y(tg), 6, 0, 7); ctx.stroke();
      ctx.fillStyle = css('--qu'); ctx.beginPath(); ctx.arc(X(end), Y(end), 4.5, 0, 7); ctx.fill();
      var off = Math.abs(end[0]) > ext || Math.abs(end[1]) > ext;
      if (off) { ctx.fillStyle = css('--ink-2'); ctx.textAlign = 'left'; put(ctx, tr('终点在画面之外：n 太小', 'The end point is off the picture: n is too small'), 10, h - 10, w, true); }
      cv.cv.setAttribute('aria-label', tr('Euler 公式的极限：θ = ', 'Euler formula as a limit: θ = ') + th.v + '°, n = ' + n);
      var dist = Math.hypot(end[0] - tg[0], end[1] - tg[1]), sg = function (v) { var t = num(v, 5); return t.charAt(0) === '−' ? ' − ' + t.slice(1) : ' + ' + t; };
      setRead(out, [
        'θ = ' + th.v + '° = ' + fmt(t, 4) + ' rad',
        '(1 + iθ/n)ⁿ = ' + num(end[0], 5) + sg(end[1]) + 'i',
        'cos θ + i·sin θ = ' + num(tg[0], 5) + sg(tg[1]) + 'i',
        tr('长度 ', 'Length ') + fmt(mod, 5) + tr('（趋向 1）· 角度 ', ' (tends to 1) · angle ') + fmt(ang * 180 / Math.PI, 2) + '°' + tr('（趋向 θ）', ' (tends to θ)'),
        tr('两者的距离 ', 'Distance between the two ') + (dist < 1e-4 && dist > 0 ? sci10(dist, 1) : fmt(dist, 5))
      ]);
    }
    [th.input, nn.input].forEach(function (i) { i.addEventListener('input', draw); });
    lifecycle(box, cv, draw);
  }

  /* ---------------------------------------------------------------------------------------
   * 9. A real symmetric 2×2 matrix H = [[a, c], [c, b]] acting on the plane.
   *    Eigenvalues  λ₁,₂ = (a + b)/2 ∓ sqrt(((a − b)/2)² + c²); the eigenvector of the larger one
   *    points along the angle ½·atan2(2c, a − b), the other at right angles to it.
   *    For a unit vector ψ at angle t:  p₂ = cos²(t − angle), p₁ = 1 − p₂,
   *    ⟨H⟩ = p₁λ₁ + p₂λ₂ = ψᵀHψ,  σ² = p₁λ₁² + p₂λ₂² − ⟨H⟩².
   *    "Measure" draws λ₁ or λ₂ at random with those probabilities; the running mean is marked.
   * ------------------------------------------------------------------------------------- */
  function eigen2(box) {
    var cv = makeCanvas(box, 0.46, 310, 560), ctx = cv.ctx;
    var row = el('div', { class: 'qsim-row' }); box.appendChild(row);
    var sa = slider(row, '对角元 a', 'Diagonal entry a', -2, 2, 0.01, 0.78);
    var sb = slider(row, '对角元 b', 'Diagonal entry b', -2, 2, 0.01, 1.42);
    var sc = slider(row, '非对角元 c', 'Off-diagonal entry c', -2, 2, 0.01, 0.38);
    var st = slider(row, 'ψ 的角度（度）', 'Angle of ψ (degrees)', 0, 360, 1, 35);
    var row2 = el('div', { class: 'qsim-row' }); box.appendChild(row2);
    var meas = button(row2, '测 100 次', 'Measure 100 times'), clr = button(row2, '↺ 清空', '↺ Clear');
    var out = readout(box);
    var S = { n: 0, sum: 0 };

    function model() {
      var a = sa.v, b = sb.v, c = sc.v, t = st.v * Math.PI / 180, mid = (a + b) / 2, half = Math.sqrt((a - b) * (a - b) / 4 + c * c);
      var al = half < 1e-9 ? 0 : 0.5 * Math.atan2(2 * c, a - b), p2 = Math.pow(Math.cos(t - al), 2), p1 = 1 - p2, l1 = mid - half, l2 = mid + half;
      var x = Math.cos(t), y = Math.sin(t), hx = a * x + c * y, hy = c * x + b * y, mean = p1 * l1 + p2 * l2;
      return { a: a, b: b, c: c, t: t, al: al, l1: l1, l2: l2, p1: p1, p2: p2, x: x, y: y, hx: hx, hy: hy, mean: mean, sand: x * hx + y * hy,
               sigma: Math.sqrt(Math.max(0, p1 * l1 * l1 + p2 * l2 * l2 - mean * mean)) };
    }
    function draw() {
      var w = cv.size.w, h = cv.size.h, phone = w < PHONE, m = model();
      sa.out.textContent = num(m.a, 2); sb.out.textContent = num(m.b, 2); sc.out.textContent = num(m.c, 2); st.out.textContent = st.v + '°';
      ctx.clearRect(0, 0, w, h);
      var pw = phone ? w : w * 0.5, phh = phone ? 300 : h, cx = pw / 2, cy = phh / 2 + (phone ? 16 : 10);
      var U = (Math.min(pw, phh) / 2 - (phone ? 36 : 30)) / Math.max(1.05, Math.abs(m.l1), Math.abs(m.l2));
      font(ctx, 11); ctx.fillStyle = css('--ink-2'); ctx.textAlign = 'left';
      if (phone) { put(ctx, tr('虚线圆：所有长度为 1 的 ψ', 'Dashed circle: every ψ of length 1'), 10, 16, w); put(ctx, tr('实线：它们被 H 变成的样子', 'Solid curve: where H sends them'), 10, 31, w); }
      else put(ctx, tr('虚线圆：所有长度为 1 的 ψ　实线：它们被 H 变成的样子', 'Dashed circle: every ψ of length 1   solid curve: where H sends them'), 10, 16, w);
      // the unit circle and its image
      ctx.strokeStyle = css('--ink-3'); ctx.lineWidth = 1; ctx.setLineDash([3, 4]); ctx.beginPath(); ctx.arc(cx, cy, U, 0, 2 * Math.PI); ctx.stroke(); ctx.setLineDash([]);
      ctx.beginPath();
      for (var i = 0; i <= 180; i++) { var u = i / 180 * 2 * Math.PI, ex = m.a * Math.cos(u) + m.c * Math.sin(u), ey = m.c * Math.cos(u) + m.b * Math.sin(u); if (i) ctx.lineTo(cx + ex * U, cy - ey * U); else ctx.moveTo(cx + ex * U, cy - ey * U); }
      ctx.stroke();
      // the two eigen-directions
      var ext = Math.min(pw, phh) / 2 - (phone ? 18 : 12), top = phone ? 45 : 30;
      var tips = [[cx + m.x * U, cy - m.y * U], [cx + m.hx * U, cy - m.hy * U]];
      [[m.al + Math.PI / 2, 'λ₁ = ' + num(m.l1, 2)], [m.al, 'λ₂ = ' + num(m.l2, 2)]].forEach(function (e) {
        var dx = Math.cos(e[0]), dy = Math.sin(e[0]);
        if (dy < 0 || (Math.abs(dy) < 1e-9 && dx < 0)) { dx = -dx; dy = -dy; }           // the upper end first
        var far = function (sg) { return Math.min.apply(null, tips.map(function (q) { return Math.hypot(cx + sg * dx * ext - q[0], cy - sg * dy * ext - q[1]); })); };
        var lx = dx, ly = dy; if (far(-1) > far(1) + 1) { lx = -dx; ly = -dy; }              // label the end further from ψ and H·ψ
        ctx.strokeStyle = css('--ink-3'); ctx.setLineDash([2, 4]); ctx.beginPath(); ctx.moveTo(cx - dx * ext, cy + dy * ext); ctx.lineTo(cx + dx * ext, cy - dy * ext); ctx.stroke(); ctx.setLineDash([]);
        ctx.fillStyle = css('--ink-2'); ctx.textAlign = lx >= 0 ? 'left' : 'right'; put(ctx, e[1], cx + lx * ext + (lx >= 0 ? 4 : -4), Math.min(phh - 6, Math.max(top, cy - ly * ext + 4)), pw, true);
      });
      // ψ and Hψ
      ctx.strokeStyle = css('--ink-2'); ctx.lineWidth = 2; arrowTo(ctx, cx, cy, cx + m.x * U, cy - m.y * U, 9);
      ctx.strokeStyle = css('--qu'); ctx.lineWidth = 3; arrowTo(ctx, cx, cy, cx + m.hx * U, cy - m.hy * U, 11);
      ctx.textAlign = m.x >= 0 ? 'left' : 'right'; ctx.fillStyle = css('--ink-2'); put(ctx, 'ψ', cx + m.x * U * 1.08 + (m.x >= 0 ? 3 : -3), cy - m.y * U * 1.08 + (m.y >= 0 ? 4 : 10), pw, true);
      ctx.textAlign = 'left';
      ctx.fillStyle = css('--qu'); put(ctx, 'H·ψ', cx + m.hx * U + (m.hx >= 0 ? 8 : -30), cy - m.hy * U + (m.hy >= 0 ? -6 : 14), pw, true);
      var flat = m.l2 - m.l1 < 1e-9, same = flat || m.p1 * m.p2 < 4e-4;    // an eigenvector has zero spread: p₁·p₂ = 0
      // probabilities as bars
      var bx = (phone ? 0 : pw) + 40, bw = w - 14 - bx, by0 = phone ? phh + 150 : h * 0.56, bh = phone ? 110 : h * 0.56 - 50;
      ctx.strokeStyle = css('--ink-3'); ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(bx, by0); ctx.lineTo(bx + bw, by0); ctx.stroke();
      ctx.textAlign = 'left'; ctx.fillStyle = css('--ink-2'); put(ctx, tr('测得 λ₁、λ₂ 的概率', 'Probability of finding λ₁, λ₂'), bx, by0 - bh - 12, w);
      [[m.p1, 'p₁', 0.28], [m.p2, 'p₂', 0.62]].forEach(function (e) {
        var x0 = bx + bw * e[2] - 22;
        ctx.fillStyle = css('--qu'); ctx.globalAlpha = 0.8; ctx.fillRect(x0, by0 - e[0] * bh, 44, e[0] * bh); ctx.globalAlpha = 1;
        ctx.fillStyle = css('--ink-2'); ctx.textAlign = 'center'; ctx.fillText(e[1] + ' = ' + fmt(e[0], 3), x0 + 22, by0 + 15);
      });
      // a number line with the eigenvalues, the expectation value and the running mean
      var ny = h - 44, lo = Math.min(m.l1, 0) - 0.3, hi = Math.max(m.l2, 0) + 0.3, NX = function (v) { return bx + (v - lo) / (hi - lo) * bw; };
      ctx.strokeStyle = css('--ink-3'); ctx.beginPath(); ctx.moveTo(bx, ny); ctx.lineTo(bx + bw, ny); ctx.stroke();
      ctx.fillStyle = css('--ink-2'); ctx.textAlign = 'center';
      ctx.fillRect(NX(0) - 0.5, ny, 1, 5); ctx.fillText('0', NX(0), ny + 17);
      [[m.l1, 'λ₁'], [m.l2, 'λ₂']].forEach(function (e) { ctx.fillStyle = css('--ink-2'); ctx.fillRect(NX(e[0]) - 1, ny - 7, 2, 14); if (Math.abs(NX(e[0]) - NX(0)) > 12) ctx.fillText(e[1], NX(e[0]), ny + 17); });
      ctx.fillStyle = css('--qu'); ctx.beginPath(); ctx.moveTo(NX(m.mean), ny - 3); ctx.lineTo(NX(m.mean) - 6, ny - 15); ctx.lineTo(NX(m.mean) + 6, ny - 15); ctx.fill();
      ctx.textAlign = 'center'; put(ctx, '⟨H⟩ = ' + num(m.mean, 3), NX(m.mean), ny - 20, w);
      if (S.n) { ctx.strokeStyle = css('--ink'); ctx.fillStyle = css('--surface'); ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(NX(S.sum / S.n), ny, 4.5, 0, 7); ctx.fill(); ctx.stroke(); }
      ctx.fillStyle = css('--ink-2'); ctx.textAlign = 'center'; put(ctx, tr('三角：期望值　圆点：已测结果的平均', 'Triangle: expectation value   dot: mean of the results so far'), bx + bw / 2, h - 6, w);
      cv.cv.setAttribute('aria-label', tr('2×2 对称矩阵的本征向量与期望值', 'Eigenvectors and expectation value of a 2×2 symmetric matrix'));
      setRead(out, [
        'λ₁,₂ = (a + b)/2 ∓ √(((a − b)/2)² + c²) = ' + num(m.l1, 3) + ', ' + num(m.l2, 3),
        '⟨H⟩ = p₁·λ₁ + p₂·λ₂ = ' + num(m.mean, 3) + ' · ⟨ψ|H|ψ⟩ = ' + num(m.sand, 3) + ' · σ = ' + fmt(m.sigma, 3),
        flat ? tr('λ₁ = λ₂：每个方向的 ψ 都是本征向量', 'λ₁ = λ₂: ψ is an eigenvector in every direction')
          : same ? tr('H·ψ 与 ψ 在同一条直线上：ψ 是本征向量', 'H·ψ lies along ψ: ψ is an eigenvector') : tr('H·ψ 的方向和 ψ 不同：ψ 不是本征向量', 'H·ψ points another way: ψ is not an eigenvector'),
        S.n ? tr('已测 ', 'Measured ') + S.n + tr(' 次：平均 ', ' times: mean ') + num(S.sum / S.n, 3) + ' · σ/√N = ' + fmt(m.sigma / Math.sqrt(S.n), 3)
            : tr('还没有测量：点「测 100 次」', 'No measurements yet: press “Measure 100 times”')
      ]);
    }
    function changed() { S.n = 0; S.sum = 0; draw(); }
    [sa.input, sb.input, sc.input, st.input].forEach(function (i) { i.addEventListener('input', changed); });
    meas.addEventListener('click', function () { var m = model(); for (var i = 0; i < 100; i++) { S.sum += Math.random() < m.p2 ? m.l2 : m.l1; S.n++; } draw(); });
    clr.addEventListener('click', changed);
    lifecycle(box, cv, draw);
  }

  /* ---------------------------------------------------------------------------------------
   * 10. A particle in a box of width L with infinitely high walls.
   *     φ_n(x) = sqrt(2/L)·sin(nπx/L),   E_n = n² h² / (8 m L²)      (OpenStax University Physics 3, Eqs. 7.43, 7.41)
   *     ψ(x,t) = c₁ φ_n e^{−iE_n t/ħ} + c₂ φ_m e^{−iE_m t/ħ},  c₁ = sqrt(1 − w), c₂ = sqrt(w), w = share of the second state.
   *     One state alone: |ψ|² never changes. Two states: |ψ|² sways with period T = h / |E_m − E_n|.
   *     ⟨x⟩, Δx and the probability of the left half are integrated numerically (Simpson, 400 intervals).
   * ------------------------------------------------------------------------------------- */
  var HBAR = H / (2 * Math.PI);
  function boxE(n, L) { return n * n * H * H / (8 * M_E * L * L) / EV; }          // eV; L in metres
  function boxstates(box) {
    var cv = makeCanvas(box, 0.5, 340, 630), ctx = cv.ctx;
    var row = el('div', { class: 'qsim-row' }); box.appendChild(row);
    var sL = slider(row, '盒宽 L（nm）', 'Box width L (nm)', 0.5, 2, 0.1, 1);
    var sn = slider(row, '第一个定态 n', 'First state n', 1, 6, 1, 1);
    var sm = slider(row, '第二个定态 m', 'Second state m', 1, 6, 1, 2);
    var sw = slider(row, '第二个定态的份额（%）', 'Share of the second state (%)', 0, 100, 5, 0);
    var st = slider(row, '时间 t/T', 'Time t/T', 0, 1, 0.01, 0);
    var row2 = el('div', { class: 'qsim-row' }); box.appendChild(row2);
    var play = button(row2, '▶ 播放 / 暂停', '▶ Play / pause');
    var out = readout(box);
    var S = { t: 0, playing: false }, NG = 400;

    function model() {
      var L = sL.v * 1e-9, n = sn.v, m = sm.v, w = sw.v / 100;
      var mixing = n !== m && w > 0 && w < 1, pure = (n !== m && w >= 1) ? m : n;
      var En = boxE(n, L), Em = boxE(m, L), Ep = boxE(pure, L);
      var T = H / ((mixing ? Math.abs(Em - En) : Ep) * EV);                         // seconds
      var c1 = mixing ? Math.sqrt(1 - w) : (pure === n ? 1 : 0), c2 = mixing ? Math.sqrt(w) : (pure === n ? 0 : 1);
      var th1 = -2 * Math.PI * S.t * En * EV * T / H, th2 = -2 * Math.PI * S.t * Em * EV * T / H;
      var re = [], im = [], de = [], s0 = 0, s1 = 0, s2 = 0, sl = 0;
      for (var i = 0; i <= NG; i++) {
        var u = i / NG, a = c1 * Math.SQRT2 * Math.sin(n * Math.PI * u), b = c2 * Math.SQRT2 * Math.sin(m * Math.PI * u);
        var r = a * Math.cos(th1) + b * Math.cos(th2), q = a * Math.sin(th1) + b * Math.sin(th2), d = r * r + q * q;
        re.push(r); im.push(q); de.push(d);
        var wt = (i === 0 || i === NG) ? 1 : (i % 2 ? 4 : 2);
        s0 += wt * d; s1 += wt * d * u; s2 += wt * d * u * u;
        if (i <= NG / 2) sl += ((i === 0 || i === NG / 2) ? 1 : (i % 2 ? 4 : 2)) * d;
      }
      var k = 1 / (3 * NG), mean = s1 / s0;
      return { L: L, n: n, m: m, w: w, mixing: mixing, pure: pure, En: En, Em: Em, Ep: Ep, T: T, re: re, im: im, de: de,
               norm: s0 * k, mean: mean, dx: Math.sqrt(Math.max(0, s2 / s0 - mean * mean)), left: sl / s0 };
    }
    function draw() {
      var w = cv.size.w, h = cv.size.h, phone = w < PHONE, M = model();
      sL.out.textContent = fmt(sL.v, 1); sn.out.textContent = String(M.n); sm.out.textContent = String(M.m); sw.out.textContent = sw.v + '%'; st.out.textContent = fmt(st.v, 2);
      ctx.clearRect(0, 0, w, h);
      var pw = phone ? w : w * 0.66, ax0 = 14, ax1 = pw - 14;                        // the two wave panels share an x axis of 0 … 2 nm
      var a0 = 30, a1 = phone ? 190 : h * 0.5 - 6, b0 = a1 + 34, b1 = phone ? 388 : h - 30;
      var X = function (u) { return ax0 + ((2 - sL.v) / 2 + u * sL.v) / 2 * (ax1 - ax0); };
      font(ctx, 11); ctx.fillStyle = css('--ink-2'); ctx.textAlign = 'left';
      put(ctx, tr('实线 Re ψ　虚线 Im ψ', 'Solid: Re ψ   dashed: Im ψ'), ax0, 16, w);
      put(ctx, tr('概率密度 |ψ|²；三角是平均位置 ⟨x⟩', 'Probability density |ψ|²; the triangle is the mean position ⟨x⟩'), ax0, b0 - 12, w);
      // walls
      ctx.strokeStyle = css('--ink-2'); ctx.lineWidth = 3;
      [[a0, a1], [b0, b1]].forEach(function (p) { ctx.beginPath(); ctx.moveTo(X(0), p[0]); ctx.lineTo(X(0), p[1]); ctx.moveTo(X(1), p[0]); ctx.lineTo(X(1), p[1]); ctx.stroke(); });
      ctx.lineWidth = 1; ctx.strokeStyle = css('--ink-3');
      var am = (a0 + a1) / 2, sa = (a1 - a0) / 2 / 2.15, sb = (b1 - b0 - 4) / 4.2;
      ctx.beginPath(); ctx.moveTo(X(0), am); ctx.lineTo(X(1), am); ctx.moveTo(X(0), b1); ctx.lineTo(X(1), b1); ctx.stroke();
      ctx.setLineDash([2, 4]); ctx.beginPath(); ctx.moveTo(X(0.5), b0); ctx.lineTo(X(0.5), b1); ctx.stroke(); ctx.setLineDash([]);
      // Re ψ, Im ψ
      function trace(arr, y0, sc) { ctx.beginPath(); for (var i = 0; i <= NG; i++) { var y = y0 - arr[i] * sc; if (i) ctx.lineTo(X(i / NG), y); else ctx.moveTo(X(i / NG), y); } }
      ctx.strokeStyle = css('--ink-3'); ctx.lineWidth = 1.5; ctx.setLineDash([4, 3]); trace(M.im, am, sa); ctx.stroke(); ctx.setLineDash([]);
      ctx.strokeStyle = css('--ink-2'); ctx.lineWidth = 2; trace(M.re, am, sa); ctx.stroke();
      // |ψ|²
      trace(M.de, b1, sb); ctx.lineTo(X(1), b1); ctx.lineTo(X(0), b1); ctx.closePath();
      ctx.fillStyle = css('--qu'); ctx.globalAlpha = 0.3; ctx.fill(); ctx.globalAlpha = 1;
      ctx.strokeStyle = css('--qu'); ctx.lineWidth = 2; trace(M.de, b1, sb); ctx.stroke();
      var mx = X(M.mean); ctx.fillStyle = css('--qu'); ctx.beginPath(); ctx.moveTo(mx, b1 + 3); ctx.lineTo(mx - 6, b1 + 14); ctx.lineTo(mx + 6, b1 + 14); ctx.fill();
      ctx.fillStyle = css('--ink-2'); ctx.textAlign = 'center';
      put(ctx, '0', X(0), b1 + 26, w); put(ctx, 'L = ' + fmt(sL.v, 1) + ' nm', X(1), b1 + 26, pw);
      // the ladder of energies, 0 … 14 eV
      var lx0 = (phone ? 0 : pw) + 52, lx1 = w - 96, ly0 = h - 30, ly1 = phone ? 452 : 34, EMAX = 14;
      var EY = function (e) { return ly0 - e / EMAX * (ly0 - ly1); };
      axes(ctx, lx0 - 8, ly0, lx1 + 8, ly1);
      ctx.textAlign = 'right'; [0, 7, 14].forEach(function (e) { ctx.fillText(String(e), lx0 - 13, EY(e) + 4); });
      var hidden = 0, lastY = 1e9;
      for (var j = 1; j <= 6; j++) {
        var e = boxE(j, M.L); if (e > EMAX) { hidden++; continue; }
        var on = M.mixing ? (j === M.n || j === M.m) : j === M.pure, y = EY(e);
        ctx.strokeStyle = css(on ? '--qu' : '--ink-3'); ctx.lineWidth = on ? 3 : 1.2; ctx.beginPath(); ctx.moveTo(lx0, y); ctx.lineTo(lx1, y); ctx.stroke();
        if (lastY - y >= 12 || on) {                                                 // skip a label that would sit on the one below; a lit one moves up instead
          var yl = Math.min(y, lastY - 12);
          ctx.fillStyle = css(on ? '--qu' : '--ink-2'); ctx.textAlign = 'left'; put(ctx, 'n = ' + j + ': ' + fmt(e, 3), lx1 + 6, yl + 4, w, on); lastY = yl;
        }
      }
      ctx.textAlign = 'left'; ctx.fillStyle = css('--ink-2');
      put(ctx, tr('能级 E_n（eV）', 'Levels E_n (eV)') + (hidden ? tr(' · 上面还有 ' + hidden + ' 级 ↑', ' · ' + hidden + ' more above ↑') : ''), lx0 - 8, ly1 - 12, w);
      cv.cv.setAttribute('aria-label', tr('盒中粒子：n = ', 'Particle in a box: n = ') + M.n + ', L = ' + fmt(sL.v, 1) + ' nm');
      var dE = Math.abs(M.Em - M.En);
      setRead(out, [
        M.mixing ? 'E_n = ' + fmt(M.En, 4) + ' eV · E_m = ' + fmt(M.Em, 4) + ' eV · |E_m − E_n| = ' + fmt(dE, 4) + ' eV'
                 : 'E_' + M.pure + ' = ' + M.pure + '²·h²/(8mL²) = ' + fmt(M.Ep, 4) + ' eV · ' + tr('节点 ', 'nodes: ') + (M.pure - 1) + ' · λ = 2L/n = ' + fmt(2 * sL.v / M.pure, 3) + ' nm',
        M.mixing ? 'T = h/|E_m − E_n| = ' + fmt(M.T * 1e15, 3) + ' fs · ' + tr('对应光子的波长 ', 'wavelength of the matching photon ') + fmt(HC_EV_NM / dE, 0) + ' nm'
                 : 'T = h/E_' + M.pure + ' = ' + fmt(M.T * 1e15, 3) + ' fs' + tr('（箭头转一圈的时间）', ' (the time for the arrows to turn once)'),
        '⟨x⟩/L = ' + fmt(M.mean, 4) + ' · Δx/L = ' + fmt(M.dx, 4) + ' · ' + tr('在左半边的概率 ', 'probability of the left half ') + fmt(M.left, 4),
        M.mixing ? tr('两个定态叠加：|ψ|² 以周期 T 来回晃', 'Two stationary states added: |ψ|² sways with period T')
                 : tr('一个定态：箭头在转，|ψ|² 不随时间变', 'One stationary state: the arrows turn, |ψ|² does not change')
      ]);
    }
    function tick(dt) { if (S.playing) { S.t += dt / 4; st.input.value = (S.t % 1).toFixed(2); } }
    [sL.input, sn.input, sm.input, sw.input].forEach(function (i) { i.addEventListener('input', draw); });
    st.input.addEventListener('input', function () { S.t = st.v; draw(); });
    play.addEventListener('click', function () {
      if (reduceMotion) { S.t += 0.05; st.input.value = (S.t % 1).toFixed(2); draw(); return; }
      S.playing = !S.playing; life.kick();
    });
    var life = lifecycle(box, cv, draw, tick);
  }

  /* ---------------------------------------------------------------------------------------
   * 11. A free Gaussian wave packet of an electron.
   *     ψ(x,0) = (2πσ₀²)^(−1/4) · exp(−x²/4σ₀²) · exp(i k₀ x):   Δx = σ₀,  Δk = 1/(2σ₀),  Δx·Δp = ħ/2
   *                                                              (Feynman Lectures Vol. III, Eqs. 16.25–16.34)
   *     ψ(x,t) = (2πσ₀²)^(−1/4) · z^(−1/2) · exp(−(x − vt)² / (4σ₀² z)) · exp(i k₀ (x − vt/2)),  z = 1 + i t/τ,
   *     τ = 2mσ₀²/ħ,  v = ħk₀/m,  so  σ(t) = σ₀·sqrt(1 + (t/τ)²)  while |φ(k)|² ∝ exp(−2σ₀²(k − k₀)²) never changes.
   *     (The closed form is checked against a direct sum of plane waves in Lab B of the lesson.)
   * ------------------------------------------------------------------------------------- */
  function packet(box) {
    var cv = makeCanvas(box, 0.5, 330, 400), ctx = cv.ctx;
    var row = el('div', { class: 'qsim-row' }); box.appendChild(row);
    var ss = slider(row, '初始宽度 σ₀（nm）', 'Initial width σ₀ (nm)', 0.05, 0.3, 0.01, 0.1);
    var sk = slider(row, '平均波数 k₀（nm⁻¹）', 'Mean wave number k₀ (nm⁻¹)', 0, 20, 1, 10);
    var st = slider(row, '时间 t/τ', 'Time t/τ', 0, 5, 0.05, 0);
    var row2 = el('div', { class: 'qsim-row' }); box.appendChild(row2);
    var play = button(row2, '▶ 播放 / 暂停', '▶ Play / pause');
    var out = readout(box);
    var S = { r: 0, playing: false }, XA = -1, XB = 5, KA = -15, KB2 = 45;

    function draw() {
      var w = cv.size.w, h = cv.size.h, phone = w < PHONE, s0 = ss.v, k0 = sk.v, r = S.r;
      ss.out.textContent = fmt(s0, 2); sk.out.textContent = String(k0); st.out.textContent = fmt(r, 2);
      ctx.clearRect(0, 0, w, h);
      var sig = s0 * Math.sqrt(1 + r * r), xc = 2 * k0 * s0 * s0 * r, dk = 1 / (2 * s0);           // nm, nm, 1/nm
      var x0 = 14, x1 = w - 14, t0 = 34, t1 = h * 0.6 - 8, tb = t0 + (t1 - t0) * 0.62, amp = (tb - t0) - 6;
      var X = function (x) { return x0 + (x - XA) / (XB - XA) * (x1 - x0); };
      font(ctx, 11); ctx.fillStyle = css('--ink-2'); ctx.textAlign = 'left';
      if (phone) { put(ctx, tr('位置：细线 Re ψ，色块 |ψ|²', 'Position: thin line Re ψ, filled |ψ|²'), x0, 14, w); put(ctx, tr('（都按 t = 0 的峰值归一）', '(both scaled to their peaks at t = 0)'), x0, 28, w); }
      else put(ctx, tr('位置：细线 Re ψ，色块 |ψ|²（都按 t = 0 的峰值归一）', 'Position: thin line Re ψ, filled |ψ|² (both scaled to their peaks at t = 0)'), x0, 16, w);
      ctx.strokeStyle = css('--ink-3'); ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(x0, tb); ctx.lineTo(x1, tb); ctx.stroke();
      ctx.textAlign = 'center';
      for (var xt = XA; xt <= XB; xt++) { ctx.fillStyle = css('--ink-2'); ctx.fillRect(X(xt) - 0.5, tb, 1, 4); }
      var dens = function (x) { var d = x - xc; return Math.exp(-d * d / (2 * sig * sig)) / Math.sqrt(1 + r * r); };
      var rePsi = function (x) { var d = x - xc, q = 1 + r * r; return Math.pow(q, -0.25) * Math.exp(-d * d / (4 * s0 * s0 * q)) * Math.cos(k0 * (x - xc / 2) + d * d * r / (4 * s0 * s0 * q) - Math.atan(r) / 2); };
      ctx.beginPath(); ctx.moveTo(x0, tb);
      for (var px = x0; px <= x1; px++) { var xx = XA + (px - x0) / (x1 - x0) * (XB - XA); ctx.lineTo(px, tb - amp * dens(xx)); }
      ctx.lineTo(x1, tb); ctx.closePath(); ctx.fillStyle = css('--qu'); ctx.globalAlpha = 0.3; ctx.fill(); ctx.globalAlpha = 1;
      ctx.strokeStyle = css('--ink-2'); ctx.lineWidth = 1.5; ctx.beginPath();
      for (var p2 = x0; p2 <= x1; p2 += 0.5) { var x2 = XA + (p2 - x0) / (x1 - x0) * (XB - XA), y2 = tb - amp * 0.62 * rePsi(x2); if (p2 === x0) ctx.moveTo(p2, y2); else ctx.lineTo(p2, y2); }
      ctx.stroke();
      // tick labels under the wave, then the ±Δx bar
      ctx.fillStyle = css('--ink-2'); ctx.textAlign = 'center';
      for (var xl = XA; xl <= XB; xl++) put(ctx, (xl === XB ? 'x = ' : '') + num(xl, 0) + (xl === XB ? ' nm' : ''), X(xl), t1 + 4, w);
      var off = xc - sig > XB;
      if (!off) {
        var by = t0 + 4, bl = Math.max(x0, X(xc - sig)), br = Math.min(x1, X(xc + sig));
        ctx.strokeStyle = css('--qu'); ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(bl, by); ctx.lineTo(br, by); ctx.moveTo(bl, by - 4); ctx.lineTo(bl, by + 4); ctx.moveTo(br, by - 4); ctx.lineTo(br, by + 4); ctx.stroke();
        ctx.fillStyle = css('--qu'); ctx.textAlign = 'left'; put(ctx, '±Δx', br + 6, by + 4, w, true);
      } else { ctx.fillStyle = css('--ink-2'); ctx.textAlign = 'right'; put(ctx, tr('波包已经走出画面 →', 'The packet has left the picture →'), x1, t0 + 8, w, true); }
      // momentum space
      var k1y = h - 30, k0y = t1 + 44, K = function (k) { return x0 + (k - KA) / (KB2 - KA) * (x1 - x0); };
      ctx.fillStyle = css('--ink-2'); ctx.textAlign = 'left';
      if (phone) { put(ctx, tr('动量（波数 k）：|φ(k)|²', 'Momentum (wave number k): |φ(k)|²'), x0, k0y - 24, w); put(ctx, tr('（不随时间变）', '(it does not change in time)'), x0, k0y - 10, w); }
      else put(ctx, tr('动量（波数 k）：|φ(k)|²，不随时间变', 'Momentum (wave number k): |φ(k)|², which does not change in time'), x0, k0y - 10, w);
      ctx.strokeStyle = css('--ink-3'); ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(x0, k1y); ctx.lineTo(x1, k1y); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(x0, k1y);
      for (var pk = x0; pk <= x1; pk++) { var kk = KA + (pk - x0) / (x1 - x0) * (KB2 - KA); ctx.lineTo(pk, k1y - (k1y - k0y - 8) * Math.exp(-2 * s0 * s0 * (kk - k0) * (kk - k0))); }
      ctx.lineTo(x1, k1y); ctx.closePath(); ctx.fillStyle = css('--qu'); ctx.globalAlpha = 0.3; ctx.fill(); ctx.globalAlpha = 1; ctx.strokeStyle = css('--qu'); ctx.lineWidth = 1.5; ctx.stroke();
      ctx.fillStyle = css('--ink-2'); ctx.textAlign = 'center';
      [-10, 0, 10, 20, 30, 40].forEach(function (kt) { ctx.fillRect(K(kt) - 0.5, k1y, 1, 4); put(ctx, (kt === 40 ? 'k = ' : '') + num(kt, 0) + (kt === 40 ? ' nm⁻¹' : ''), K(kt), k1y + 16, w); });
      var ky = k0y + 2; ctx.strokeStyle = css('--qu'); ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(K(k0 - dk), ky); ctx.lineTo(K(k0 + dk), ky); ctx.moveTo(K(k0 - dk), ky - 4); ctx.lineTo(K(k0 - dk), ky + 4); ctx.moveTo(K(k0 + dk), ky - 4); ctx.lineTo(K(k0 + dk), ky + 4); ctx.stroke();
      ctx.fillStyle = css('--qu'); ctx.textAlign = 'left'; put(ctx, '±Δk', K(k0 + dk) + 6, ky + 4, w, true);
      cv.cv.setAttribute('aria-label', tr('高斯波包：σ₀ = ', 'Gaussian wave packet: σ₀ = ') + fmt(s0, 2) + ' nm, t/τ = ' + fmt(r, 2));
      var tau = 2 * M_E * s0 * s0 * 1e-18 / HBAR, v = HBAR * k0 * 1e9 / M_E, ke = HBAR * HBAR * k0 * k0 * 1e18 / (2 * M_E) / EV;
      setRead(out, [
        'Δx = σ₀·√(1 + (t/τ)²) = ' + fmt(sig, 4) + ' nm · Δk = 1/(2σ₀) = ' + fmt(dk, 3) + ' nm⁻¹',
        'Δx·Δk = ' + fmt(sig * dk, 4) + tr('，即 Δx·Δp = ', ', that is, Δx·Δp = ') + fmt(sig * dk, 4) + ' ħ' + (r === 0 ? tr('（下限 ħ/2）', ' (the lower limit ħ/2)') : tr('（大于 ħ/2）', ' (above ħ/2)')),
        tr('电子：τ = 2mσ₀²/ħ = ', 'Electron: τ = 2mσ₀²/ħ = ') + fmt(tau * 1e15, 4) + ' fs · t = ' + fmt(r * tau * 1e15, 4) + ' fs',
        'v = ħk₀/m = ' + sci10(v, 3) + ' m/s · ' + tr('动能 ', 'kinetic energy ') + fmt(ke, 3) + ' eV · ' + tr('中心 ', 'centre ') + '⟨x⟩ = v·t = ' + fmt(xc, 4) + ' nm'
      ]);
    }
    // the slider snaps to its step, so the running time lives in S.r and the slider only follows it
    function tick(dt) { if (S.playing) { S.r = Math.min(5, S.r + dt); st.input.value = S.r.toFixed(2); if (S.r >= 5) S.playing = false; } }
    [ss.input, sk.input].forEach(function (i) { i.addEventListener('input', function () { S.playing = false; draw(); }); });
    st.input.addEventListener('input', function () { S.playing = false; S.r = st.v; draw(); });
    play.addEventListener('click', function () {
      if (S.r >= 5) S.r = 0;
      if (reduceMotion) { S.r = Math.min(5, S.r + 0.5); st.input.value = S.r.toFixed(2); draw(); return; }
      S.playing = !S.playing; life.kick();
    });
    var life = lifecycle(box, cv, draw, tick);
  }

  /* ---------------------------------------------------------------------------------------
   * 12. An electron of energy E meeting a square barrier of height U₀ and width L (stationary scattering state).
   *     k = sqrt(2mE)/ħ outside;  inside, the wave number is q = sqrt(2m(E − U₀))/ħ, which is i·κ when E < U₀.
   *     x < 0:  e^{ikx} + B e^{−ikx};   0 ≤ x ≤ L:  C e^{iqx} + D e^{−iqx};   x > L:  F e^{ikx}.
   *     Matching ψ and ψ′ at both faces:  F = e^{−ikL} / [cos(qL) − i (k² + q²)/(2kq) · sin(qL)],  T = |F|².
   *     For E < U₀ this is  T = 1 / [cosh²(κL) + (γ/2)² sinh²(κL)],  γ = κ/k − k/κ     (OpenStax Univ. Physics 3, Eq. 7.80),
   *     and for κL ≫ 1  T ≈ 16 (E/U₀)(1 − E/U₀) e^{−2κL}                                 (Eq. 7.81).
   *     Complex numbers are pairs [re, im].
   * ------------------------------------------------------------------------------------- */
  function cmul(a, b) { return [a[0] * b[0] - a[1] * b[1], a[0] * b[1] + a[1] * b[0]]; }
  function cdiv(a, b) { var d = b[0] * b[0] + b[1] * b[1]; return [(a[0] * b[0] + a[1] * b[1]) / d, (a[1] * b[0] - a[0] * b[1]) / d]; }
  function cexp(a) { var e = Math.exp(a[0]); return [e * Math.cos(a[1]), e * Math.sin(a[1])]; }
  function cadd(a, b) { return [a[0] + b[0], a[1] + b[1]]; }
  var K_EV = Math.sqrt(2 * M_E * EV) / HBAR * 1e-9;                 // 5.1232 nm⁻¹: wave number of a 1 eV electron
  function barrier(E, U0, L) {                                                    // eV, eV, nm
    if (Math.abs(E - U0) < 1e-9) E = U0 + 1e-9;
    var k = K_EV * Math.sqrt(E), q = E > U0 ? [K_EV * Math.sqrt(E - U0), 0] : [0, K_EV * Math.sqrt(U0 - E)];
    var iq = cmul([0, 1], q), ep = cexp([iq[0] * L, iq[1] * L]), em = cexp([-iq[0] * L, -iq[1] * L]);     // e^{±iqL}
    var cosq = [(ep[0] + em[0]) / 2, (ep[1] + em[1]) / 2], sinq = cdiv([ep[0] - em[0], ep[1] - em[1]], [0, 2]);
    var ratio = cdiv(cadd([k * k, 0], cmul(q, q)), cmul([2 * k, 0], q));          // (k² + q²)/(2kq)
    var den = cadd(cosq, cmul([0, -1], cmul(ratio, sinq)));
    var F = cdiv(cexp([0, -k * L]), den), FeL = cmul(F, cexp([0, k * L])), kq = cdiv([k, 0], q);
    var C = cmul(cmul(FeL, em), [(1 + kq[0]) / 2, kq[1] / 2]), D = cmul(cmul(FeL, ep), [(1 - kq[0]) / 2, -kq[1] / 2]);
    var B = [C[0] + D[0] - 1, C[1] + D[1]];
    function psi(x) {
      if (x < 0) return cadd(cexp([0, k * x]), cmul(B, cexp([0, -k * x])));
      if (x <= L) return cadd(cmul(C, cexp([iq[0] * x, iq[1] * x])), cmul(D, cexp([-iq[0] * x, -iq[1] * x])));
      return cmul(F, cexp([0, k * x]));
    }
    return { k: k, q: q, T: F[0] * F[0] + F[1] * F[1], R: B[0] * B[0] + B[1] * B[1], psi: psi };
  }
  function tunnel(box) {
    var cv = makeCanvas(box, 0.5, 340, 656), ctx = cv.ctx;
    var row = el('div', { class: 'qsim-row' }); box.appendChild(row);
    var sE = slider(row, '电子的能量 E（eV）', 'Energy of the electron E (eV)', 0.1, 10, 0.01, 1);
    var sU = slider(row, '势垒高度 U₀（eV）', 'Barrier height U₀ (eV)', 1, 8, 0.1, 5);
    var sLb = slider(row, '势垒宽度 L（nm）', 'Barrier width L (nm)', 0.05, 1.5, 0.01, 0.5);
    var row2 = el('div', { class: 'qsim-row' }); box.appendChild(row2);
    var logc = checkbox(row2, '|ψ|² 用对数坐标', '|ψ|² on a logarithmic scale', false);
    var out = readout(box);
    var S = { ph: 0 }, XA = -1.5, XB = 3;

    function draw() {
      var w = cv.size.w, h = cv.size.h, phone = w < PHONE, E = sE.v, U0 = sU.v, L = sLb.v, m = barrier(E, U0, L), lg = logc.checked;
      sE.out.textContent = fmt(E, 2); sU.out.textContent = fmt(U0, 1); sLb.out.textContent = fmt(L, 2);
      ctx.clearRect(0, 0, w, h);
      var pw = phone ? w : w * 0.62, x0 = 34, x1 = pw - 12, a0 = 52, a1 = phone ? 200 : h * 0.5 - 16, b0 = a1 + 50, b1 = phone ? 416 : h - 30;   // Re ψ may dip below the axis, so the gap is wide
      var X = function (x) { return x0 + (x - XA) / (XB - XA) * (x1 - x0); }, EY = function (e) { return a1 - e / 10.5 * (a1 - a0); };
      font(ctx, 11); ctx.fillStyle = css('--ink-2'); ctx.textAlign = 'left';
      put(ctx, tr('势能（灰）、能量 E（虚线）和 Re ψ', 'Potential energy (grey), the energy E (dashed) and Re ψ'), x0 - 20, 16, w);
      // the barrier
      ctx.fillStyle = css('--ink-3'); ctx.globalAlpha = 0.22; ctx.fillRect(X(0), EY(U0), X(L) - X(0), a1 - EY(U0)); ctx.globalAlpha = 1;
      ctx.strokeStyle = css('--ink-2'); ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(x0, a1); ctx.lineTo(X(0), a1); ctx.lineTo(X(0), EY(U0)); ctx.lineTo(X(L), EY(U0)); ctx.lineTo(X(L), a1); ctx.lineTo(x1, a1); ctx.stroke();
      ctx.fillStyle = css('--ink-2'); ctx.textAlign = 'right'; [0, 5, 10].forEach(function (e) { ctx.fillText(String(e), x0 - 4, EY(e) + 4); });
      ctx.textAlign = 'left'; put(ctx, 'eV', 3, a0 + 26, w);
      ctx.strokeStyle = css('--ink-3'); ctx.lineWidth = 1; ctx.setLineDash([4, 4]); ctx.beginPath(); ctx.moveTo(x0, EY(E)); ctx.lineTo(x1, EY(E)); ctx.stroke(); ctx.setLineDash([]);
      // Re ψ drawn on the energy line
      var cph = Math.cos(S.ph), sph = Math.sin(S.ph), amp = Math.min(22, (a1 - a0) * 0.16), top = 1 + Math.sqrt(m.R);
      // U₀ sits on top of the barrier, or inside it at the bottom when the wave runs along the top
      var uTop = EY(U0) - 5, uIn = a1 - 6, hit = function (y) { return y + 2 > EY(E) - amp - 2 && y - 10 < EY(E) + amp + 2; };
      var uy = (hit(uTop) && !hit(uIn) && X(L) - X(0) >= 20 && a1 - EY(U0) >= 18) ? uIn : uTop;
      ctx.fillStyle = css('--ink-2'); ctx.textAlign = 'center'; put(ctx, 'U₀', (X(0) + X(L)) / 2, uy, pw);
      ctx.strokeStyle = css('--qu'); ctx.lineWidth = 1.8; ctx.beginPath();
      for (var px = x0; px <= x1; px += 0.5) {
        var z = m.psi(XA + (px - x0) / (x1 - x0) * (XB - XA)), y = EY(E) - amp / top * 2 * (z[0] * cph + z[1] * sph) / 2;
        if (px === x0) ctx.moveTo(px, y); else ctx.lineTo(px, y);
      }
      ctx.stroke();
      // |ψ|²
      ctx.fillStyle = css('--ink-2'); ctx.textAlign = 'left';
      put(ctx, lg ? tr('|ψ|²（对数坐标；入射波 = 1）', '|ψ|² (logarithmic scale; incoming wave = 1)') : tr('|ψ|²（入射波 = 1）', '|ψ|² (incoming wave = 1)'), x0 - 20, b0 - 10, w);
      var LO = -10, PY = lg ? function (d) { return b1 - (Math.max(LO, Math.log10(Math.max(d, 1e-300))) - LO) / (1 - LO) * (b1 - b0); } : function (d) { return b1 - d / 4.2 * (b1 - b0); };
      ctx.strokeStyle = css('--ink-3'); ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(x0, b0); ctx.lineTo(x0, b1); ctx.lineTo(x1, b1); ctx.stroke();
      ctx.fillStyle = css('--ink-3'); ctx.globalAlpha = 0.16; ctx.fillRect(X(0), b0, X(L) - X(0), b1 - b0); ctx.globalAlpha = 1;
      ctx.fillStyle = css('--ink-2'); ctx.textAlign = 'right';
      (lg ? [[1, '1'], [1e-5, pow10(-5)], [1e-10, pow10(-10)]] : [[0, '0'], [2, '2'], [4, '4']]).forEach(function (e) { ctx.fillText(e[1], x0 - 4, PY(e[0]) + 4); });
      ctx.beginPath(); ctx.moveTo(x0, b1);
      for (var p2 = x0; p2 <= x1; p2 += 0.5) { var z2 = m.psi(XA + (p2 - x0) / (x1 - x0) * (XB - XA)); ctx.lineTo(p2, PY(z2[0] * z2[0] + z2[1] * z2[1])); }
      ctx.lineTo(x1, b1); ctx.closePath(); ctx.fillStyle = css('--qu'); ctx.globalAlpha = 0.3; ctx.fill(); ctx.globalAlpha = 1; ctx.strokeStyle = css('--qu'); ctx.lineWidth = 1.5; ctx.stroke();
      ctx.fillStyle = css('--ink-2'); ctx.textAlign = 'center';
      [-1, 0, 1, 2, 3].forEach(function (xt) { ctx.fillRect(X(xt) - 0.5, b1, 1, 4); put(ctx, (xt === 3 ? 'x = ' : '') + num(xt, 0) + (xt === 3 ? ' nm' : ''), X(xt), b1 + 16, pw); });
      // T against E
      var gx0 = (phone ? 0 : pw) + 44, gx1 = w - 14, gy0 = h - 34, gy1 = phone ? 462 : 34;
      var GX = function (e) { return gx0 + e / 10 * (gx1 - gx0); }, GY = function (t) { return gy0 - t * (gy0 - gy1); };
      axes(ctx, gx0, gy0, gx1, gy1);
      ctx.fillStyle = css('--ink-2'); ctx.textAlign = 'left'; put(ctx, tr('透射概率 T 随能量 E 的变化', 'Transmission probability T against the energy E'), gx0 - 30, gy1 - 12, w);
      ctx.textAlign = 'right'; ctx.fillText('0', gx0 - 5, GY(0) + 4); ctx.fillText('1', gx0 - 5, GY(1) + 4);
      ctx.textAlign = 'center'; [0, 5, 10].forEach(function (e) { ctx.fillText(String(e), GX(e), gy0 + 14); }); ctx.fillText('E (eV)', (gx0 + gx1) / 2 + 30, gy0 + 28);
      ctx.strokeStyle = css('--ink-3'); ctx.setLineDash([3, 4]); ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(GX(U0), gy0); ctx.lineTo(GX(U0), gy1); ctx.moveTo(gx0, GY(1)); ctx.lineTo(gx1, GY(1)); ctx.stroke(); ctx.setLineDash([]);
      ctx.fillStyle = css('--ink-2'); ctx.textAlign = 'right'; put(ctx, 'U₀', GX(U0) - 4, gy1 + 14, w);
      ctx.strokeStyle = css('--qu'); ctx.lineWidth = 1.5; ctx.beginPath();
      for (var g = gx0; g <= gx1; g += 0.5) { var ee = Math.max(0.005, (g - gx0) / (gx1 - gx0) * 10), tt = barrier(ee, U0, L).T; if (g === gx0) ctx.moveTo(g, GY(tt)); else ctx.lineTo(g, GY(tt)); }
      ctx.stroke();
      ctx.fillStyle = css('--qu'); ctx.beginPath(); ctx.arc(GX(E), GY(m.T), 5, 0, 7); ctx.fill();
      cv.cv.setAttribute('aria-label', tr('势垒隧穿：E = ', 'Tunnelling through a barrier: E = ') + fmt(E, 2) + ' eV, U₀ = ' + fmt(U0, 1) + ' eV, L = ' + fmt(L, 2) + ' nm');
      var level = Math.abs(E - U0) < 1e-6, below = E < U0 && !level, kap = m.q[1], showT = function (t) { return t < 0.001 ? sci10(t, 3) : fmt(t, 4); };
      setRead(out, [
        level ? tr('E = U₀：势垒里 ψ 既不振荡也不衰减，是一条直线', 'E = U₀: inside the barrier ψ neither oscillates nor decays; it is a straight line')
              : below ? 'κ = √(2m(U₀ − E))/ħ = ' + fmt(kap, 3) + ' nm⁻¹ · 1/κ = ' + fmt(1 / kap, 4) + ' nm · κL = ' + fmt(kap * L, 2)
              : tr('势垒里的波数 q = √(2m(E − U₀))/ħ = ', 'Wave number inside the barrier q = √(2m(E − U₀))/ħ = ') + fmt(m.q[0], 3) + ' nm⁻¹ · ' + tr('半波长 ', 'half-wavelength ') + fmt(Math.PI / m.q[0], 3) + ' nm',
        'T = ' + showT(m.T) + ' · R = ' + showT(m.R) + ' · T + R = ' + fmt(m.T + m.R, 6),
        level ? tr('这时 T = 1/(1 + (kL/2)²)，k = ', 'Here T = 1/(1 + (kL/2)²), with k = ') + fmt(m.k, 3) + ' nm⁻¹'
              : below ? tr('厚势垒近似 16·(E/U₀)·(1 − E/U₀)·e^(−2κL) = ', 'Thick-barrier approximation 16·(E/U₀)·(1 − E/U₀)·e^(−2κL) = ') + showT(16 * (E / U0) * (1 - E / U0) * Math.exp(-2 * kap * L))
              : tr('势垒外的波数 k = ', 'Wave number outside k = ') + fmt(m.k, 3) + ' nm⁻¹ · λ = ' + fmt(2 * Math.PI / m.k, 3) + ' nm',
        level ? tr('经典粒子：刚好停在势垒顶上。这里有 ', 'A classical particle would just stop on top of the barrier. Here ') + fmt(100 * m.T, 1) + tr('% 穿过去', '% gets through')
              : below ? (m.T >= 0.001 ? tr('经典粒子：全部弹回。这里有 ', 'A classical particle always bounces back. Here ') + fmt(100 * m.T, 1) + tr('% 穿过去', '% gets through')
                                      : tr('经典粒子：全部弹回。这里平均每 ', 'A classical particle always bounces back. Here about 1 electron in ') + sci10(1 / m.T, 2) + tr(' 个电子穿过去 1 个', ' gets through'))
              : m.T > 0.999 ? tr('共振：势垒里正好放下整数个半波长，T = 1', 'Resonance: a whole number of half-wavelengths fits in the barrier, T = 1')
              : tr('经典粒子：全部越过。这里仍有 ', 'A classical particle always gets over. Here ') + fmt(100 * m.R, 1) + tr('% 被反射', '% is still reflected')
      ]);
    }
    function tick(dt) { S.ph += dt * 2.4; }
    [sE.input, sU.input, sLb.input].forEach(function (i) { i.addEventListener('input', draw); });
    logc.addEventListener('change', draw);
    lifecycle(box, cv, draw, tick);
  }

  /* ---------------------------------------------------------------------------------------
   * 13. Hydrogen orbitals. Lengths in units of a₀ (ρ = r/a₀).
   *     u(ρ) = ρ·R(ρ) = e^{−ρ/n} · Σ_{k=l+1}^{n} a_k ρ^k,   a_{k+1} = 2(k/n − 1) / (k(k+1) − l(l+1)) · a_k
   *                                                         (Feynman Lectures III, Eq. 19.50; the series stops at k = n)
   *     P(r) = u² / ∫u² dρ is the radial probability;  ⟨r⟩ = [3n² − l(l+1)]/2 · a₀ is found here by numerical integration.
   *     The angular factor is the unnormalised Θ_lm(θ) for l ≤ 3; |Y_lm|² does not depend on φ, so the x–z plane shows it all.
   *     E_n = −RY_H / n²,  L = sqrt(l(l+1))·ħ,  L_z = m·ħ   (OpenStax University Physics 3, Eqs. 8.3 to 8.5).
   * ------------------------------------------------------------------------------------- */
  function hydRad(n, l) {
    var a = [], k;
    a[l + 1] = 1;
    for (k = l + 1; k < n; k++) a[k + 1] = 2 * (k / n - 1) / (k * (k + 1) - l * (l + 1)) * a[k];
    function poly(rho, shift) { var s = 0, p = Math.pow(rho, l + 1 - shift); for (var j = l + 1; j <= n; j++) { s += a[j] * p; p *= rho; } return s * Math.exp(-rho / n); }
    return { u: function (rho) { return poly(rho, 0); }, R: function (rho) { return poly(rho, 1); } };
  }
  function hydAng(l, m, c, s) {                  // c = cos θ, s = sin θ
    m = Math.abs(m);
    if (l === 0) return 1;
    if (l === 1) return m === 0 ? c : s;
    if (l === 2) return m === 0 ? 3 * c * c - 1 : m === 1 ? s * c : s * s;
    return m === 0 ? c * (5 * c * c - 3) : m === 1 ? s * (5 * c * c - 1) : m === 2 ? s * s * c : s * s * s;
  }
  function orbital(box) {
    var cv = makeCanvas(box, 0.5, 340, 600), ctx = cv.ctx;
    var row = el('div', { class: 'qsim-row' }); box.appendChild(row);
    var sn = slider(row, '主量子数 n', 'Principal quantum number n', 1, 4, 1, 1);
    var sl = slider(row, '角量子数 l', 'Angular quantum number l', 0, 3, 1, 0);
    var sm = slider(row, '磁量子数 m', 'Magnetic quantum number m', -3, 3, 1, 0);
    var out = readout(box);
    var HALF = [6, 16, 30, 48], RMAX = [8, 20, 40, 60], STEP = [2, 5, 10, 15], BAR = [1, 5, 10, 10], LET = 'spdf', cache = {};

    function model(n, l) {
      var key = n + '-' + l; if (cache[key]) return cache[key];
      var f = hydRad(n, l), dr = 0.01, rm = 30 * n + 20, N = 0, mean = 0, pk = 0, rp = 0, i, r, u2;
      for (i = 1; i <= rm / dr; i++) { r = i * dr; u2 = f.u(r); u2 *= u2; N += u2 * dr; mean += r * u2 * dr; if (u2 > pk) { pk = u2; rp = r; } }
      return (cache[key] = { u: f.u, R: f.R, N: N, mean: mean / N, rpeak: rp, pmax: pk / N });
    }
    function clamp() {
      var n = sn.v; sl.input.max = n - 1; if (sl.v > n - 1) sl.input.value = n - 1;
      var l = sl.v; sm.input.min = -l; sm.input.max = l; if (sm.v > l) sm.input.value = l; if (sm.v < -l) sm.input.value = -l;
    }
    function draw() {
      clamp();
      var w = cv.size.w, h = cv.size.h, phone = w < PHONE, n = sn.v, l = sl.v, m = sm.v, M = model(n, l);
      sn.out.textContent = String(n); sl.out.textContent = l + ' (' + LET[l] + ')'; sm.out.textContent = num(m, 0);
      ctx.clearRect(0, 0, w, h);
      var side = Math.round(phone ? Math.min(w - 20, 300) : Math.min(h - 44, w * 0.44)), mx = phone ? Math.round((w - side) / 2) : 12, my = 30, half = HALF[n - 1];
      font(ctx, 11); ctx.fillStyle = css('--ink-2'); ctx.textAlign = 'left';
      put(ctx, tr('过原子核的 x–z 截面上的 |ψ|²（颜色越浓越大）', phone ? '|ψ|² on the x–z plane (stronger colour = larger)' : '|ψ|² on the x–z plane through the nucleus (stronger colour = larger)'), phone ? 10 : mx, 16, w);
      // the density on a G × G grid; the shade follows (|ψ|²/max)^0.4, so that the faint outer parts can be seen
      var G = 96, cell = side / G, dens = [], peak = 0, i, j;
      for (j = 0; j < G; j++) for (i = 0; i < G; i++) {
        var x = (i + 0.5) / G * 2 * half - half, z = half - (j + 0.5) / G * 2 * half, r = Math.sqrt(x * x + z * z);
        var R = M.R(r), A = hydAng(l, m, z / r, Math.abs(x) / r), d = R * R * A * A;
        dens.push(d); if (d > peak) peak = d;
      }
      ctx.fillStyle = css('--qu');
      for (j = 0; j < G; j++) for (i = 0; i < G; i++) {
        var al = Math.pow(dens[j * G + i] / peak, 0.4), cx0 = Math.round(i * cell), cy0 = Math.round(j * cell);     // whole pixels, so that cells neither overlap nor gap
        if (al > 0.012) { ctx.globalAlpha = Math.min(1, al); ctx.fillRect(mx + cx0, my + cy0, Math.round((i + 1) * cell) - cx0, Math.round((j + 1) * cell) - cy0); }
      }
      ctx.globalAlpha = 1;
      ctx.strokeStyle = css('--ink-3'); ctx.lineWidth = 1; ctx.strokeRect(mx + 0.5, my + 0.5, side - 1, side - 1);
      var bl = BAR[n - 1] / (2 * half) * side;
      ctx.strokeStyle = css('--ink'); ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(mx + 8, my + side - 9); ctx.lineTo(mx + 8 + bl, my + side - 9); ctx.stroke();
      font(ctx, 11, true); ctx.fillStyle = css('--ink'); ctx.textAlign = 'left';
      put(ctx, BAR[n - 1] + ' a₀', mx + 8, my + side - 15, w, true);
      put(ctx, 'z ↑', mx + 8, my + 16, w, true);
      ctx.textAlign = 'right'; put(ctx, 'x →', mx + side - 8, my + side - 9, w, true);
      // the radial probability
      var gx0 = phone ? 42 : mx + side + 56, gx1 = w - 14, gt = phone ? my + side + 26 : 16, gy1 = gt + 66, gy0 = h - 34, rmax = RMAX[n - 1];
      var GX = function (rr) { return gx0 + rr / rmax * (gx1 - gx0); }, GY = function (p) { return gy0 - p / (M.pmax * 1.06) * (gy0 - gy1); };
      font(ctx, 11); ctx.fillStyle = css('--ink-2'); ctx.textAlign = 'left';
      put(ctx, tr('径向概率 P(r) = r²·R²（离核 r 处、每单位距离的概率）', 'Radial probability P(r) = r²·R² (per unit of distance r)'), gx0 - 30, gt, w);
      var bohr = n * n, legend = [
        [[], css('--ink'), tr('最可能的 r = ', 'most probable r = ') + fmt(M.rpeak, 2) + ' a₀'],
        [[5, 4], css('--ink'), tr('平均 ⟨r⟩ = ', 'mean ⟨r⟩ = ') + fmt(M.mean, 2) + ' a₀'],
        [[2, 3], css('--ink-3'), tr('Bohr 轨道半径 n²·a₀ = ', 'Bohr orbit radius n²·a₀ = ') + bohr + ' a₀']];
      legend.forEach(function (g, k) {
        var ly = gt + 17 + 15 * k;
        ctx.strokeStyle = g[1]; ctx.lineWidth = 1.5; ctx.setLineDash(g[0]); ctx.beginPath(); ctx.moveTo(gx0 - 30, ly - 4); ctx.lineTo(gx0 - 8, ly - 4); ctx.stroke(); ctx.setLineDash([]);
        ctx.fillStyle = css('--ink-2'); put(ctx, g[2], gx0 - 2, ly, w);
      });
      axes(ctx, gx0, gy0, gx1, gy1);
      ctx.fillStyle = css('--ink-2'); ctx.textAlign = 'center';
      for (var t = 0; t <= rmax; t += STEP[n - 1]) { ctx.fillRect(GX(t) - 0.5, gy0, 1, 4); ctx.fillText(String(t), GX(t), gy0 + 15); }
      ctx.textAlign = 'right'; put(ctx, 'r / a₀', gx1, gy0 + 29, w);
      ctx.beginPath(); ctx.moveTo(gx0, gy0);
      for (var px = gx0; px <= gx1; px += 0.5) { var rr = (px - gx0) / (gx1 - gx0) * rmax, u = M.u(rr); ctx.lineTo(px, GY(u * u / M.N)); }
      ctx.lineTo(gx1, gy0); ctx.closePath(); ctx.fillStyle = css('--qu'); ctx.globalAlpha = 0.3; ctx.fill(); ctx.globalAlpha = 1; ctx.strokeStyle = css('--qu'); ctx.lineWidth = 1.6; ctx.stroke();
      [[M.rpeak, [], css('--ink'), GY(M.pmax)], [M.mean, [5, 4], css('--ink'), gy1], [bohr, [2, 3], css('--ink-3'), gy1]].forEach(function (g) {
        ctx.strokeStyle = g[2]; ctx.lineWidth = 1.3; ctx.setLineDash(g[1]); ctx.beginPath(); ctx.moveTo(GX(g[0]), gy0); ctx.lineTo(GX(g[0]), g[3]); ctx.stroke(); ctx.setLineDash([]);
      });
      var name = n + LET[l], LL = Math.sqrt(l * (l + 1));
      cv.cv.setAttribute('aria-label', tr('氢原子轨道 ', 'Hydrogen orbital ') + name + ', m = ' + num(m, 0));
      setRead(out, [
        name + tr('（n = ', ' (n = ') + n + ', l = ' + l + ', m = ' + num(m, 0) + tr('）', ')') + ' · E = −' + fmt(RY_H, 3) + ' eV / n² = ' + num(-RY_H / (n * n), 3) + ' eV',
        l === 0 ? tr('L = 0：没有轨道角动量，概率云是球对称的', 'L = 0: no orbital angular momentum; the cloud is spherically symmetric')
                : 'L = √(l(l+1))·ħ = ' + fmt(LL, 3) + ' ħ · L_z = m·ħ = ' + num(m, 0) + ' ħ · ' + tr('L 与 z 轴的夹角 ', 'angle between L and the z axis ') + fmt(Math.acos(m / LL) * 180 / Math.PI, 1) + '°',
        tr('节面：球形 n − l − 1 = ', 'Nodal surfaces: spherical n − l − 1 = ') + (n - l - 1) + tr('，过原子核的 l = ', ', through the nucleus l = ') + l + tr('，一共 n − 1 = ', ', in all n − 1 = ') + (n - 1),
        tr('最可能的 r = ', 'Most probable r = ') + fmt(M.rpeak, 2) + ' a₀ · ⟨r⟩ = ' + fmt(M.mean, 2) + ' a₀ · [3n² − l(l+1)]/2 = ' + fmt((3 * n * n - l * (l + 1)) / 2, 2),
        tr('第 ', 'Shell ') + n + tr(' 层共有 n² = ', ' has n² = ') + n * n + tr(' 个轨道，算上自旋可放 2n² = ', (n === 1 ? ' orbital' : ' orbitals') + ', room for 2n² = ') + 2 * n * n + tr(' 个电子', ' electrons with spin')
      ]);
    }
    [sn.input, sl.input, sm.input].forEach(function (i) { i.addEventListener('input', draw); });
    lifecycle(box, cv, draw);
  }

  /* ---------------------------------------------------------------------------------------
   * 14. Three Stern–Gerlach analysers in series, for spin 1/2.
   *     Analyser 1 is along z and keeps the “up” beam. Analyser 2 is along a direction at angle θ from z and keeps
   *     its “+” or its “−” beam (or is taken out). Analyser 3 is along z again and counts both of its beams.
   *     From “up” along one axis, the probability of “+” along an axis at angle θ to it is cos²(θ/2), of “−” sin²(θ/2)
   *     (Feynman Lectures III, Eq. 6.36 and Table 6-2). Each atom’s fate is drawn with Math.random(), so counts fluctuate.
   * ------------------------------------------------------------------------------------- */
  function sgseries(box) {
    var cv = makeCanvas(box, 0.26, 230, 236), ctx = cv.ctx;
    var row = el('div', { class: 'qsim-row' }); box.appendChild(row);
    var mode = select(row, '第 2 台', 'Analyser 2', [
      { value: 'plus', zh: '装上，只留「+」一束', en: 'in place, keeps its “+” beam' },
      { value: 'minus', zh: '装上，只留「−」一束', en: 'in place, keeps its “−” beam' },
      { value: 'none', zh: '不装', en: 'taken out' }], 'plus');
    var sth = slider(row, '第 2 台的方向 θ（°，从 z 轴量起）', 'Direction θ of analyser 2 (°, from the z axis)', 0, 180, 5, 90);
    var row2 = el('div', { class: 'qsim-row' }); box.appendChild(row2);
    var send = button(row2, '发射 200 个原子', 'Send 200 atoms');
    var clr = button(row2, '清零', 'Reset the counts');
    var out = readout(box);
    var S = { atoms: [], queue: 0, acc: 0, n0: 0, n1: 0, n2: 0, up: 0, dn: 0 };

    function probs() {
      var th = sth.v * Math.PI / 180, c2 = Math.pow(Math.cos(th / 2), 2), m = mode.value;
      var p2 = m === 'none' ? 1 : m === 'plus' ? c2 : 1 - c2;          // passing analyser 2
      var pu = m === 'none' ? 1 : m === 'plus' ? c2 : 1 - c2;          // then “up” at analyser 3
      return { p2: p2, pu: pu, c2: c2 };
    }
    function geo() {
      var w = cv.size.w, h = cv.size.h, phone = w < PHONE, bw = phone ? 40 : 56, bh = phone ? 46 : 56, dy = phone ? 12 : 14, m = mode.value;
      var x1 = w * 0.245, x2 = w * 0.51, x3 = w * 0.775, y1 = Math.round(h * 0.6), y2 = y1 - dy, y3 = m === 'none' ? y2 : m === 'plus' ? y2 - dy : y2 + dy;
      return { w: w, h: h, phone: phone, bw: bw, bh: bh, dy: dy, x1: x1, x2: x2, x3: x3, y1: y1, y2: y2, y3: y3, ox: phone ? 34 : 50, xe: w - (phone ? 34 : 46), st: phone ? 20 : 26, m: m };
    }
    function route(g, a) {                                              // the polyline one atom follows
      var p = [[g.ox, g.y1], [g.x1 - g.bw / 2, g.y1]];
      if (!a.p1) { p.push([g.x1 + g.bw / 2, g.y1 + g.dy], [g.x1 + g.bw / 2 + g.st, g.y1 + g.dy]); return p; }
      p.push([g.x1 + g.bw / 2, g.y2], [g.x2 - g.bw / 2, g.y2]);
      if (g.m !== 'none') {
        var keep = g.m === 'plus' ? -g.dy : g.dy;
        if (!a.p2) { p.push([g.x2 + g.bw / 2, g.y2 - keep], [g.x2 + g.bw / 2 + g.st, g.y2 - keep]); return p; }
        p.push([g.x2 + g.bw / 2, g.y2 + keep]);
      }
      p.push([g.x3 - g.bw / 2, g.y3], [g.x3 + g.bw / 2, g.y3 + (a.up ? -g.dy : g.dy)], [g.xe, g.y3 + (a.up ? -g.dy : g.dy)]);
      return p;
    }
    function fate() { var P = probs(), a = { p1: Math.random() < 0.5 }; a.p2 = a.p1 && Math.random() < P.p2; a.up = a.p2 && Math.random() < P.pu; return a; }
    function tally(a) { S.n0++; if (a.p1) S.n1++; if (a.p2) { S.n2++; if (a.up) S.up++; else S.dn++; } }
    function reset() { S.atoms = []; S.queue = 0; S.acc = 0; S.n0 = S.n1 = S.n2 = S.up = S.dn = 0; }
    function at(p, s) {                                                 // the point a distance s along a polyline
      for (var i = 1; i < p.length; i++) {
        var dx = p[i][0] - p[i - 1][0], dyy = p[i][1] - p[i - 1][1], d = Math.sqrt(dx * dx + dyy * dyy);
        if (s <= d) return [p[i - 1][0] + dx * s / d, p[i - 1][1] + dyy * s / d];
        s -= d;
      }
      return null;
    }
    function dial(x, y, th, label, g) {
      ctx.strokeStyle = css('--ink-3'); ctx.lineWidth = 1; ctx.beginPath(); ctx.arc(x, y, 12, 0, 7); ctx.stroke();
      ctx.strokeStyle = css('--ink'); ctx.fillStyle = css('--ink'); ctx.lineWidth = 1.8;
      arrowTo(ctx, x - 9 * Math.sin(th), y + 9 * Math.cos(th), x + 11 * Math.sin(th), y - 11 * Math.cos(th), 5);
      font(ctx, 11, true); ctx.fillStyle = css('--ink-2'); ctx.textAlign = 'center'; put(ctx, label, x, y - 18, g.w);
    }
    function seg(a, b, frac, col) {
      if (frac < 1e-9) { ctx.strokeStyle = css('--ink-3'); ctx.lineWidth = 1; ctx.setLineDash([2, 4]); } else { ctx.strokeStyle = col || css('--qu'); ctx.lineWidth = 1 + 7 * frac; ctx.globalAlpha = 0.4; }
      ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.stroke(); ctx.setLineDash([]); ctx.globalAlpha = 1;
    }
    function draw() {
      var g = geo(), P = probs(), w = g.w, th = sth.v * Math.PI / 180, hb = g.bw / 2;
      sth.out.textContent = fmt(sth.v, 0) + '°';
      ctx.clearRect(0, 0, w, g.h);
      font(ctx, 11); ctx.fillStyle = css('--ink-2'); ctx.textAlign = 'left';
      if (g.phone) { put(ctx, tr('三台 Stern–Gerlach 分析器串联（示意图）', 'Three Stern–Gerlach analysers in series (schematic)'), 8, 16, w); put(ctx, tr('圆盘里的箭头是各台磁场的方向', 'The arrow in each dial is the direction of that field'), 8, 31, w); }
      else put(ctx, tr('三台 Stern–Gerlach 分析器串联（示意图；圆盘里的箭头是各台磁场的方向）', 'Three Stern–Gerlach analysers in series (schematic; the arrow in each dial is the direction of that field)'), 8, 16, w);
      // the beams, as wide as the share of the atoms they carry
      var keep = g.m === 'plus' ? -g.dy : g.dy, f2 = 0.5 * P.p2;
      seg([g.ox, g.y1], [g.x1 - hb, g.y1], 1);
      seg([g.x1 + hb, g.y2], [g.x2 - hb, g.y2], 0.5); seg([g.x1 + hb, g.y1 + g.dy], [g.x1 + hb + g.st, g.y1 + g.dy], 0.5);
      if (g.m === 'none') seg([g.x2 - hb, g.y2], [g.x3 - hb, g.y3], 0.5);
      else { seg([g.x2 + hb, g.y2 + keep], [g.x3 - hb, g.y3], f2); seg([g.x2 + hb, g.y2 - keep], [g.x2 + hb + g.st, g.y2 - keep], 0.5 - f2); }
      seg([g.x3 + hb, g.y3 - g.dy], [g.xe, g.y3 - g.dy], f2 * P.pu); seg([g.x3 + hb, g.y3 + g.dy], [g.xe, g.y3 + g.dy], f2 * (1 - P.pu));
      // the oven, the stops and the analysers
      ctx.fillStyle = css('--ink-3'); ctx.globalAlpha = 0.35; ctx.fillRect(g.ox - 26, g.y1 - 16, 26, 32); ctx.globalAlpha = 1;
      ctx.strokeStyle = css('--ink-2'); ctx.lineWidth = 1.5; ctx.strokeRect(g.ox - 26, g.y1 - 16, 26, 32);
      font(ctx, 11); ctx.fillStyle = css('--ink-2'); ctx.textAlign = 'center'; put(ctx, tr('炉', 'oven'), g.ox - 13, g.y1 + 32, w);
      ctx.strokeStyle = css('--ink'); ctx.lineWidth = 3; ctx.beginPath();
      ctx.moveTo(g.x1 + hb + g.st + 2, g.y1 + g.dy - 8); ctx.lineTo(g.x1 + hb + g.st + 2, g.y1 + g.dy + 8);
      if (g.m !== 'none') { ctx.moveTo(g.x2 + hb + g.st + 2, g.y2 - keep - 8); ctx.lineTo(g.x2 + hb + g.st + 2, g.y2 - keep + 8); }
      ctx.stroke();
      [[g.x1, g.y1, 'z', 0, 1], [g.x2, g.y2, 'θ', th, 2], [g.x3, g.y3, 'z', 0, 3]].forEach(function (b) {
        var ghost = b[4] === 2 && g.m === 'none';
        ctx.fillStyle = css('--surface-2'); ctx.fillRect(b[0] - hb, b[1] - g.bh / 2, g.bw, g.bh);
        ctx.strokeStyle = css(ghost ? '--ink-3' : '--ink-2'); ctx.lineWidth = 1.5; if (ghost) ctx.setLineDash([4, 4]);
        ctx.strokeRect(b[0] - hb, b[1] - g.bh / 2, g.bw, g.bh); ctx.setLineDash([]);
        font(ctx, 12, true); ctx.fillStyle = css(ghost ? '--ink-3' : '--ink'); ctx.textAlign = 'center'; ctx.fillText(ghost ? '—' : b[2], b[0], b[1] + 4);
        if (!ghost) dial(b[0], b[1] - g.bh / 2 - 18, b[3], b[4] === 2 ? 'θ = ' + fmt(sth.v, 0) + '°' : 'z', g);
        font(ctx, 11); ctx.fillStyle = css('--ink-2'); ctx.textAlign = 'center';
        put(ctx, ghost ? tr('第 2 台：不装', 'No. 2: taken out') : tr('第 ' + b[4] + ' 台', 'No. ' + b[4]), b[0], b[1] + g.bh / 2 + 15, w);
      });
      // the atoms in flight
      ctx.fillStyle = css('--qu');
      S.atoms.forEach(function (a) { var q = at(a.path, a.s); if (q) { ctx.beginPath(); ctx.arc(q[0], q[1] + a.j, 2.2, 0, 7); ctx.fill(); } });
      // the counts
      font(ctx, 11, true); ctx.fillStyle = css('--ink-2'); ctx.textAlign = 'center';
      put(ctx, String(S.n0 - S.n1), g.x1 + hb + g.st + 2, g.y1 + g.dy + 22, w);
      if (g.m !== 'none') put(ctx, String(S.n1 - S.n2), g.x2 + hb + g.st + 2, g.y2 - keep + (keep < 0 ? 22 : -13), w);
      ctx.fillStyle = css('--ink'); ctx.textAlign = 'right';
      put(ctx, '↑ ' + S.up, w - 4, g.y3 - g.dy - 8, w); put(ctx, '↓ ' + S.dn, w - 4, g.y3 + g.dy + 17, w);
      cv.cv.setAttribute('aria-label', tr('三台 Stern–Gerlach 分析器串联，第 2 台 θ = ', 'Three Stern–Gerlach analysers in series, analyser 2 at θ = ') + fmt(sth.v, 0) + '°');
      var n3 = S.up + S.dn, sd = n3 ? Math.sqrt(P.pu * (1 - P.pu) / n3) : 0;
      setRead(out, [
        tr('第 1 台（z）：出炉的原子一半通过，留下的都是「z 上」', 'Analyser 1 (z): half the atoms from the oven pass, all of them “z-up”'),
        g.m === 'none' ? tr('第 2 台：不装', 'Analyser 2: taken out')
          : tr('第 2 台（θ = ', 'Analyser 2 (θ = ') + fmt(sth.v, 0) + tr('°，留「', '°, keeps “') + (g.m === 'plus' ? '+' : '−') + tr('」）：通过的概率 ', '”): probability of passing ') + (g.m === 'plus' ? 'cos²(θ/2)' : 'sin²(θ/2)') + ' = ' + fmt(P.p2, 4),
        P.p2 < 1e-9 ? tr('第 3 台（z）：没有原子能通过第 2 台，这里什么也测不到', 'Analyser 3 (z): no atom can pass analyser 2, so nothing arrives here')
                    : tr('第 3 台（z）：「上」的概率 ', 'Analyser 3 (z): probability of “up” ') + fmt(P.pu, 4) + tr(' · 「下」的概率 ', ' · of “down” ') + fmt(1 - P.pu, 4),
        tr('计数：出炉 ', 'Counts: from the oven ') + S.n0 + tr(' · 过第 1 台 ', ' · past analyser 1 ') + S.n1 + (g.m === 'none' ? '' : tr(' · 过第 2 台 ', ' · past analyser 2 ') + S.n2) + tr(' · 上 ', ' · up ') + S.up + tr(' · 下 ', ' · down ') + S.dn,
        S.n0 && !n3 ? tr('还没有原子到达第 3 台', 'No atom has reached analyser 3 yet') :
        n3 ? tr('到达第 3 台的原子里「上」占 ', 'Share of “up” among the atoms reaching analyser 3: ') + fmt(S.up / n3, 3) + tr('（预期 ', ' (expected ') + fmt(P.pu, 3) + ' ± ' + fmt(sd, 3) + tr('）', ')')
           : tr('点「发射 200 个原子」开始计数', 'Press “Send 200 atoms” to start counting')
      ]);
    }
    function tick(dt) {
      var g = geo(), i;
      S.acc += dt * 90;
      while (S.acc >= 1 && S.queue > 0) { S.acc -= 1; S.queue--; var a = fate(); a.path = route(g, a); a.s = 0; a.j = (Math.random() - 0.5) * 5; S.atoms.push(a); }
      if (S.queue === 0) S.acc = 0;
      for (i = S.atoms.length - 1; i >= 0; i--) {
        S.atoms[i].s += dt * g.w * 0.5;
        if (!at(S.atoms[i].path, S.atoms[i].s)) { tally(S.atoms[i]); S.atoms.splice(i, 1); }
      }
    }
    function changed() { reset(); draw(); }
    sth.input.addEventListener('input', changed); mode.addEventListener('change', changed);
    clr.addEventListener('click', changed);
    send.addEventListener('click', function () {
      if (reduceMotion) { for (var i = 0; i < 200; i++) tally(fate()); draw(); return; }
      S.queue += 200; life.kick();
    });
    var life = lifecycle(box, cv, draw, tick);
  }

  /* ---------------------------------------------------------------------------------------
   * 15. Filling the seats: ground configurations and first ionisation energies of H to Kr.
   *     Seats per subshell 2(2l + 1). The filling order 1s 2s 2p 3s 3p 4s 3d 4p is the (n + l, n) rule; chromium and
   *     copper depart from it (3d⁵4s¹ and 3d¹⁰4s¹). Configurations and energies: NIST Atomic Spectra Database 5.12
   *     (energies rounded to 0.001 eV).  Z_eff = n·sqrt(I / E_R), with n the outermost shell and E_R = 13.605693 eV.
   * ------------------------------------------------------------------------------------- */
  var ELS = 'H He Li Be B C N O F Ne Na Mg Al Si P S Cl Ar K Ca Sc Ti V Cr Mn Fe Co Ni Cu Zn Ga Ge As Se Br Kr'.split(' ');
  var ELZH = '氢 氦 锂 铍 硼 碳 氮 氧 氟 氖 钠 镁 铝 硅 磷 硫 氯 氩 钾 钙 钪 钛 钒 铬 锰 铁 钴 镍 铜 锌 镓 锗 砷 硒 溴 氪'.split(' ');
  var ELEN = 'hydrogen helium lithium beryllium boron carbon nitrogen oxygen fluorine neon sodium magnesium aluminium silicon phosphorus sulfur chlorine argon potassium calcium scandium titanium vanadium chromium manganese iron cobalt nickel copper zinc gallium germanium arsenic selenium bromine krypton'.split(' ');
  var IE1 = [13.598, 24.587, 5.392, 9.323, 8.298, 11.260, 14.534, 13.618, 17.423, 21.565, 5.139, 7.646, 5.986, 8.152, 10.487,
             10.360, 12.968, 15.760, 4.341, 6.113, 6.561, 6.828, 6.746, 6.767, 7.434, 7.902, 7.881, 7.640, 7.726, 9.394,
             5.999, 7.899, 9.789, 9.752, 11.814, 14.000];
  var SUBS = [['1s', 2, 1], ['2s', 2, 2], ['2p', 6, 2], ['3s', 2, 3], ['3p', 6, 3], ['4s', 2, 4], ['3d', 10, 3], ['4p', 6, 4]];   // in filling order: name, seats, n
  var E_RYD = 13.605693;                         // eV, Rydberg energy for an infinitely heavy nucleus (CODATA 2022)
  function shellRule(Z) { var left = Z; return SUBS.map(function (s) { var k = Math.min(left, s[1]); left -= k; return k; }); }
  function shellConf(Z) { var c = shellRule(Z); if (Z === 24 || Z === 29) { c[5] = 1; c[6] += 1; } return c; }
  function confText(c, Z) {
    var SUP = '⁰¹²³⁴⁵⁶⁷⁸⁹', sup = function (k) { return String(k).split('').map(function (d) { return SUP[d]; }).join(''); };
    var from = Z > 18 ? 5 : Z > 10 ? 3 : 0, parts = [];
    [0, 1, 2, 3, 4, 6, 5, 7].forEach(function (i) { if (c[i] > 0 && (i >= from)) parts.push(SUBS[i][0] + sup(c[i])); });   // NIST order: 3d before 4s
    return (Z > 18 ? '[Ar] ' : Z > 10 ? '[Ne] ' : '') + parts.join(' ');
  }
  function shells(box) {
    var cv = makeCanvas(box, 0.5, 340, 560), ctx = cv.ctx;
    var row = el('div', { class: 'qsim-row' }); box.appendChild(row);
    var sZ = slider(row, '原子序数 Z（电子个数）', 'Atomic number Z (number of electrons)', 1, 36, 1, 11);
    var play = button(row, '▶ 逐个加电子 / 暂停', '▶ Add electrons one by one / pause');
    var out = readout(box);
    var S = { z: 11, playing: false }, PERIODS = [[1, 2], [3, 10], [11, 18], [19, 36]], GROUPS = [[0], [1, 2], [3, 4], [5, 6, 7]];

    function draw() {
      var w = cv.size.w, h = cv.size.h, phone = w < PHONE, Z = sZ.v, c = shellConf(Z), prev = Z > 1 ? shellConf(Z - 1) : SUBS.map(function () { return 0; });
      var per = Z <= 2 ? 0 : Z <= 10 ? 1 : Z <= 18 ? 2 : 3;
      sZ.out.textContent = Z + ' ' + ELS[Z - 1];
      ctx.clearRect(0, 0, w, h);
      // the seats
      var seat = phone ? 12 : 14, gap = 3, lx = 34, pb = phone ? 290 : h - 30, rowH = phone ? 26 : Math.min(34, (pb - 60) / 9.4), y = pb - rowH, ys = [];
      font(ctx, 11); ctx.fillStyle = css('--ink-2'); ctx.textAlign = 'left';
      put(ctx, tr('每个方格是一个态（n, l, m, m_s），只能坐一个电子', 'Each square is one state (n, l, m, m_s): one electron'), 8, 16, w);
      SUBS.forEach(function (s, i) {
        ys[i] = y;
        font(ctx, 12, true); ctx.fillStyle = css('--ink'); ctx.textAlign = 'right'; ctx.fillText(s[0], lx - 6, y + seat - 2);
        for (var k = 0; k < s[1]; k++) {
          var sx = lx + k * (seat + gap);
          if (k < c[i]) { ctx.fillStyle = css('--qu'); ctx.globalAlpha = k >= prev[i] ? 1 : 0.55; ctx.fillRect(sx, y, seat, seat); ctx.globalAlpha = 1; if (k >= prev[i]) { ctx.strokeStyle = css('--ink'); ctx.lineWidth = 2; ctx.strokeRect(sx, y, seat, seat); } }
          else { ctx.strokeStyle = css('--ink-3'); ctx.lineWidth = 1; ctx.strokeRect(sx + 0.5, y + 0.5, seat - 1, seat - 1); }
        }
        font(ctx, 11, true); ctx.fillStyle = css('--ink-2'); ctx.textAlign = 'left'; ctx.fillText(c[i] + '/' + s[1], lx + s[1] * (seat + gap) + 4, y + seat - 2);
        y -= rowH + ((i === 0 || i === 2 || i === 4) ? rowH * 0.4 : 0);
      });
      var bx = lx + 10 * (seat + gap) + 46;
      GROUPS.forEach(function (gr, p) {
        var top = ys[gr[gr.length - 1]] - 2, bot = ys[gr[0]] + seat + 2, on = p === per;
        ctx.strokeStyle = css(on ? '--ink' : '--ink-3'); ctx.lineWidth = on ? 2 : 1; ctx.beginPath(); ctx.moveTo(bx - 5, top); ctx.lineTo(bx, top); ctx.lineTo(bx, bot); ctx.lineTo(bx - 5, bot); ctx.stroke();
        font(ctx, 11); ctx.fillStyle = css(on ? '--ink' : '--ink-2'); ctx.textAlign = 'left';
        put(ctx, tr('第 ' + (p + 1) + ' 周期：' + (PERIODS[p][1] - PERIODS[p][0] + 1) + ' 个', 'Period ' + (p + 1) + ': ' + (PERIODS[p][1] - PERIODS[p][0] + 1)), bx + 6, (top + bot) / 2 + 4, phone ? w : w * 0.5);
      });
      font(ctx, 11); ctx.fillStyle = css('--ink-2'); ctx.textAlign = 'left';
      put(ctx, tr('↑ 能量（示意，不按比例）', '↑ energy (schematic, not to scale)'), 8, pb + 16, w);
      // first ionisation energies
      var gx0 = (phone ? 0 : w * 0.5) + 44, gx1 = w - 14, gy0 = h - 34, gy1 = phone ? pb + 62 : 40;
      var GX = function (z) { return gx0 + (z - 0.2) / 36.6 * (gx1 - gx0); }, GY = function (e) { return gy0 - e / 27 * (gy0 - gy1); };
      put(ctx, tr('第一电离能（eV，NIST）：拿走最外层一个电子要花的能量', phone ? 'First ionisation energy (eV, NIST) of the outer electron' : 'First ionisation energy (eV, NIST): the cost of removing one outer electron'), gx0 - 34, gy1 - 14, w);
      axes(ctx, gx0, gy0, gx1, gy1);
      ctx.fillStyle = css('--ink-2'); ctx.textAlign = 'right'; [0, 10, 20].forEach(function (e) { ctx.fillText(String(e), gx0 - 5, GY(e) + 4); });
      ctx.textAlign = 'center'; [1, 10, 18, 36].forEach(function (z) { ctx.fillRect(GX(z) - 0.5, gy0, 1, 4); ctx.fillText(String(z), GX(z), gy0 + 15); });
      ctx.textAlign = 'right'; put(ctx, 'Z', gx1, gy0 + 29, w);
      ctx.fillStyle = css('--ink-3'); ctx.globalAlpha = 0.12; ctx.fillRect(GX(PERIODS[per][0] - 0.5), gy1, GX(PERIODS[per][1] + 0.5) - GX(PERIODS[per][0] - 0.5), gy0 - gy1); ctx.globalAlpha = 1;
      ctx.strokeStyle = css('--ink-3'); ctx.lineWidth = 1.2; ctx.beginPath();
      IE1.forEach(function (e, i) { if (i === 0) ctx.moveTo(GX(1), GY(e)); else ctx.lineTo(GX(i + 1), GY(e)); }); ctx.stroke();
      IE1.forEach(function (e, i) { ctx.fillStyle = css(i + 1 <= Z ? '--qu' : '--ink-3'); ctx.beginPath(); ctx.arc(GX(i + 1), GY(e), i + 1 === Z ? 5.5 : 2.4, 0, 7); ctx.fill(); });
      font(ctx, 11, true); ctx.fillStyle = css('--ink-2'); ctx.textAlign = 'center';
      [2, 10, 18, 36].forEach(function (z) { if (z !== Z && !(z === 2 && Z === 1)) put(ctx, ELS[z - 1], GX(z), GY(IE1[z - 1]) - 8, w); });
      [3, 11, 19].forEach(function (z) { if (z !== Z) put(ctx, ELS[z - 1], GX(z), GY(IE1[z - 1]) + 16, w); });
      ctx.fillStyle = css('--ink'); font(ctx, 12, true);
      if (Z <= 2) { ctx.textAlign = 'left'; put(ctx, ELS[Z - 1] + ' ' + fmt(IE1[Z - 1], 1), GX(Z) + 9, GY(IE1[Z - 1]) + 4, w, true); }
      else put(ctx, ELS[Z - 1] + ' ' + fmt(IE1[Z - 1], 1), GX(Z), GY(IE1[Z - 1]) + ((Z === 3 || Z === 11 || Z === 19) ? 22 : -14), w, true);
      cv.cv.setAttribute('aria-label', tr('电子组态和第一电离能：', 'Electron configuration and first ionisation energy: ') + ELS[Z - 1] + ', Z = ' + Z);
      var nOut = Math.max.apply(null, SUBS.map(function (s, i) { return c[i] > 0 ? s[2] : 0; })), outer = 0;
      SUBS.forEach(function (s, i) { if (s[2] === nOut) outer += c[i]; });
      var rule = shellRule(Z), note;
      if (Z === 24 || Z === 29) note = tr('例外：按填充顺序应是 ', 'An exception: the filling order would give ') + confText(rule, Z) + tr('，NIST 给出的是 ', '; NIST gives ') + confText(c, Z);
      else if (Z === 1) note = tr('只有一个电子：能级就是 −13.6 eV/n²', 'A single electron: the levels are just −13.6 eV/n²');
      else if (Z === 2 || Z === 10 || Z === 18 || Z === 36) note = tr('这一周期坐满了：惰性气体，本周期里电离能最高', 'This period is full: a noble gas, with the highest ionisation energy of its period');
      else if (Z === 3 || Z === 11 || Z === 19) note = tr('新的一层的第一个电子：碱金属，本周期里电离能最低', 'The first electron of a new shell: an alkali metal, with the lowest ionisation energy of its period');
      else if (Z >= 21 && Z <= 30) note = tr('4s 之后填的是 3d：这十个元素是过渡金属', 'After 4s it is 3d that fills: these ten elements are the transition metals');
      else if (Z === 5 || Z === 13 || Z === 31) note = tr('p 支壳层的第一个电子：比前一个元素（', 'The first electron of a p subshell: easier to remove than in the element before (') + fmt(IE1[Z - 2], 3) + ' eV' + tr('）更容易电离', ')');
      else note = tr('同一周期里核电荷越大，最外层电子大体上束缚得越紧', 'Within a period, the larger the nuclear charge, the more tightly (on the whole) the outer electrons are bound');
      setRead(out, [
        'Z = ' + Z + ' · ' + tr(ELZH[Z - 1], ELEN[Z - 1]) + ' ' + ELS[Z - 1] + ' · ' + confText(c, Z),
        tr('第 ', 'Period ') + (per + 1) + tr(' 周期的第 ', ', element ') + (Z - PERIODS[per][0] + 1) + tr(' 个元素 · 最外层 n = ', ' · outermost shell n = ') + nOut + tr('，有 ', ' with ') + outer + tr(' 个电子', outer === 1 ? ' electron' : ' electrons'),
        tr('第一电离能 I = ', 'First ionisation energy I = ') + fmt(IE1[Z - 1], 3) + ' eV · Z_eff = n·√(I/E_R) = ' + fmt(nOut * Math.sqrt(IE1[Z - 1] / E_RYD), 3),
        note
      ]);
    }
    function tick(dt) {
      if (!S.playing) return;
      S.z += dt * 2;
      if (S.z >= 36) { S.z = 36; S.playing = false; }
      sZ.input.value = Math.floor(S.z);
    }
    sZ.input.addEventListener('input', function () { S.playing = false; S.z = sZ.v; draw(); });
    play.addEventListener('click', function () {
      if (S.z >= 36) { S.z = 1; sZ.input.value = 1; }
      if (reduceMotion) { S.z = Math.min(36, Math.floor(S.z) + 1); sZ.input.value = S.z; draw(); return; }
      S.playing = !S.playing; life.kick();
    });
    var life = lifecycle(box, cv, draw, tick);
  }

  /* ---------------------------------------------------------------------------------------
   * The Bloch sphere on a canvas, shared by sims 16 and 17. The view is from a little above the equator;
   * +x comes towards the viewer (slightly to the right), +y runs to the right, +z is up.
   * ------------------------------------------------------------------------------------- */
  var D2R = Math.PI / 180, B_AZ = -20 * D2R, B_EL = 16 * D2R;
  function bproj(cx, cy, R, v) {                  // → [screen x, screen y, depth towards the viewer]
    var d = v[0] * Math.cos(B_AZ) + v[1] * Math.sin(B_AZ);
    return [cx + R * (-v[0] * Math.sin(B_AZ) + v[1] * Math.cos(B_AZ)), cy + R * (-v[2] * Math.cos(B_EL) + d * Math.sin(B_EL)), d];
  }
  function bcurve(ctx, cx, cy, R, pts, col, lw) { // a curve on the sphere: the near part solid, the far part dashed
    var run = [], front = null;
    function flush() {
      if (run.length < 2) return;
      ctx.strokeStyle = col; ctx.lineWidth = front ? lw : 1; ctx.setLineDash(front ? [] : [3, 3]); ctx.globalAlpha = front ? 1 : 0.6;
      ctx.beginPath(); run.forEach(function (q, i) { if (i) ctx.lineTo(q[0], q[1]); else ctx.moveTo(q[0], q[1]); }); ctx.stroke();
    }
    pts.forEach(function (v) {
      var q = bproj(cx, cy, R, v), f = q[2] >= 0;
      run.push(q);
      if (front !== null && f !== front) { flush(); run = [q]; }
      front = f;
    });
    flush(); ctx.setLineDash([]); ctx.globalAlpha = 1;
  }
  function bsphere(ctx, cx, cy, R, w) {
    ctx.strokeStyle = css('--ink-2'); ctx.lineWidth = 1.3; ctx.beginPath(); ctx.arc(cx, cy, R, 0, 7); ctx.stroke();
    var eq = [], i;
    for (i = 0; i <= 96; i++) eq.push([Math.cos(i / 96 * 2 * Math.PI), Math.sin(i / 96 * 2 * Math.PI), 0]);
    bcurve(ctx, cx, cy, R, eq, css('--ink-3'), 1.2);
    font(ctx, 11, true);
    [[1, 0, 0, 'x', 3, 13], [0, 1, 0, 'y', 6, 4], [0, 0, 1, 'z', 6, 0]].forEach(function (a) {
      var q = bproj(cx, cy, R, [1.14 * a[0], 1.14 * a[1], 1.14 * a[2]]), o = bproj(cx, cy, R, [-1.14 * a[0], -1.14 * a[1], -1.14 * a[2]]);
      ctx.strokeStyle = css('--ink-3'); ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(o[0], o[1]); ctx.lineTo(q[0], q[1]); ctx.stroke();
      ctx.fillStyle = css('--ink-3'); ctx.textAlign = 'left'; put(ctx, a[3], q[0] + a[4], q[1] + a[5], w);
    });
    var np = bproj(cx, cy, R, [0, 0, 1]), sp = bproj(cx, cy, R, [0, 0, -1]);
    ctx.fillStyle = css('--ink-2'); ctx.textAlign = 'right';
    put(ctx, '|0⟩', np[0] - 12, np[1] - 6, w); put(ctx, '|1⟩', sp[0] - 12, sp[1] + 15, w);
  }
  function barrow(ctx, cx, cy, R, v, col, lw) {   // an arrow from the centre to the point v
    var q = bproj(cx, cy, R, v);
    ctx.strokeStyle = col; ctx.lineWidth = lw; arrowTo(ctx, cx, cy, q[0], q[1], 10);
    return q;
  }
  function vdot(a, b) { return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]; }
  function vcross(a, b) { return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]; }
  function vsph(th, ph) { return [Math.sin(th) * Math.cos(ph), Math.sin(th) * Math.sin(ph), Math.cos(th)]; }
  function vtxt(v, d) { return '(' + num(v[0], d) + ', ' + num(v[1], d) + ', ' + num(v[2], d) + ')'; }

  /* ---------------------------------------------------------------------------------------
   * 16. One qubit on the Bloch sphere: a state and measurements on it.
   *     |ψ⟩ = cos(θ/2)|0⟩ + e^{iφ} sin(θ/2)|1⟩   ↔   r = (sin θ cos φ, sin θ sin φ, cos θ)
   *     Measuring along a unit vector n gives +1 with probability (1 + n·r)/2 and −1 otherwise, and leaves the
   *     state at +n or −n (Feynman Lectures III, ch. 6 and 10–11 for spin one-half). “Measure once” acts on the
   *     present state, so a series such as z, x, z can be done by hand; results are drawn with Math.random().
   * ------------------------------------------------------------------------------------- */
  function bloch(box) {
    var cv = makeCanvas(box, 0.46, 330, 600), ctx = cv.ctx;
    var row = el('div', { class: 'qsim-row' }); box.appendChild(row);
    var sth = slider(row, '制备的态：θ（°）', 'Prepared state: θ (°)', 0, 180, 5, 60);
    var sph = slider(row, '制备的态：φ（°）', 'Prepared state: φ (°)', 0, 355, 5, 90);
    var ax = select(row, '测量方向 n', 'Direction of measurement n', [
      { value: 'z', label: 'z' }, { value: 'x', label: 'x' }, { value: 'y', label: 'y' },
      { value: 't', zh: '斜向（θ = 45°，φ = 30°）', en: 'tilted (θ = 45°, φ = 30°)' }], 'z');
    var row2 = el('div', { class: 'qsim-row' }); box.appendChild(row2);
    var one = button(row2, '对现在的态测 1 次', 'Measure the present state once');
    var many = button(row2, '重新制备 1000 份，各测 1 次', 'Prepare 1000 fresh copies, measure each once');
    var prep = button(row2, '重新制备', 'Prepare again');
    var out = readout(box);
    var S = { cur: null, hist: [], np: 0, nm: 0 };

    function prepared() { return vsph(sth.v * D2R, sph.v * D2R); }
    function axis() { var k = ax.value; return k === 'x' ? [1, 0, 0] : k === 'y' ? [0, 1, 0] : k === 't' ? vsph(45 * D2R, 30 * D2R) : [0, 0, 1]; }
    function axname() { return ax.value === 't' ? 'n' : ax.value; }
    function reprep() { S.cur = null; S.hist = []; S.np = S.nm = 0; }
    function draw() {
      var w = cv.size.w, h = cv.size.h, phone = w < PHONE, r0 = prepared(), r = S.cur || r0, n = axis(), nr = vdot(n, r), p = (1 + nr) / 2;
      sth.out.textContent = fmt(sth.v, 0) + '°'; sph.out.textContent = fmt(sph.v, 0) + '°';
      ctx.clearRect(0, 0, w, h);
      font(ctx, 11); ctx.fillStyle = css('--ink-2'); ctx.textAlign = 'left';
      if (phone) { put(ctx, tr('粗箭头：现在的态；虚线：测量方向 n', 'Thick arrow: the present state; dashed: the direction n'), 8, 16, w); put(ctx, tr('圆点：箭头在 n 上的投影', 'Dot: the foot of the arrow on n'), 8, 31, w); }
      else put(ctx, tr('粗箭头：现在的态；虚线：测量方向 n；圆点：箭头在 n 上的投影', 'Thick arrow: the present state; dashed line: the direction n of measurement; dot: the foot of the arrow on n'), 8, 16, w);
      // the sphere
      var sw = phone ? w : w * 0.5, sh = phone ? 330 : h, R = Math.min(sw / 2 - 46, sh / 2 - 58), cx = sw / 2, cy = sh / 2 + 16;
      bsphere(ctx, cx, cy, R, w);
      var a = bproj(cx, cy, R, [1.2 * n[0], 1.2 * n[1], 1.2 * n[2]]), b = bproj(cx, cy, R, [-1.2 * n[0], -1.2 * n[1], -1.2 * n[2]]);
      ctx.strokeStyle = css('--ink'); ctx.lineWidth = 1.4; ctx.setLineDash([6, 4]); ctx.beginPath(); ctx.moveTo(b[0], b[1]); ctx.lineTo(a[0], a[1]); ctx.stroke(); ctx.setLineDash([]);
      font(ctx, 12, true); ctx.fillStyle = css('--ink'); ctx.textAlign = 'left'; put(ctx, 'n', a[0] + (ax.value === 'z' ? -16 : 6), a[1] + (ax.value === 'z' ? 2 : -6), w, true);
      if (S.cur) { var g0 = bproj(cx, cy, R, r0); ctx.strokeStyle = css('--ink-3'); ctx.lineWidth = 1.2; ctx.setLineDash([2, 3]); ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(g0[0], g0[1]); ctx.stroke(); ctx.setLineDash([]); }
      var tip = barrow(ctx, cx, cy, R, r, css('--qu'), 3), ft = bproj(cx, cy, R, [nr * n[0], nr * n[1], nr * n[2]]);
      ctx.strokeStyle = css('--qu'); ctx.lineWidth = 1; ctx.setLineDash([3, 3]); ctx.beginPath(); ctx.moveTo(tip[0], tip[1]); ctx.lineTo(ft[0], ft[1]); ctx.stroke(); ctx.setLineDash([]);
      ctx.fillStyle = css('--qu'); ctx.beginPath(); ctx.arc(ft[0], ft[1], 3.5, 0, 7); ctx.fill();
      // the two probabilities, and the share found among 1000 copies
      var px0 = phone ? 0 : sw, pw = phone ? w : w - sw, top = (phone ? sh : 0) + 58, base = h - 44, HB = base - top, bw = Math.min(64, pw * 0.2), N = S.np + S.nm;
      font(ctx, 11); ctx.fillStyle = css('--ink-2'); ctx.textAlign = 'left';
      put(ctx, tr('下一次沿 n 测量的概率（框）', 'Probabilities of the next measurement along n (outline)'), px0 + 10, top - 26, w);
      if (N) put(ctx, tr('1000 份里实际出现的比例（填色）', 'Share actually found among 1000 copies (filled)'), px0 + 10, top - 11, w);
      ctx.strokeStyle = css('--ink-3'); ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(px0 + pw * 0.12, base); ctx.lineTo(px0 + pw * 0.88, base); ctx.stroke();
      [[0.32, p, S.np, '+1'], [0.68, 1 - p, S.nm, '−1']].forEach(function (c) {
        var x = px0 + pw * c[0];
        if (N) { ctx.fillStyle = css('--qu'); ctx.globalAlpha = 0.5; ctx.fillRect(x - bw / 2, base - HB * c[2] / N, bw, HB * c[2] / N); ctx.globalAlpha = 1; }
        ctx.strokeStyle = css('--ink'); ctx.lineWidth = 1.6; ctx.strokeRect(x - bw / 2, base - HB * c[1], bw, HB * c[1]);
        font(ctx, 12, true); ctx.fillStyle = css('--ink'); ctx.textAlign = 'center';
        put(ctx, c[3], x, base + 16, w); put(ctx, 'P = ' + fmt(c[1], 3), x, base + 32, w);
        if (N) { ctx.fillStyle = css('--qu'); put(ctx, String(c[2]), x, Math.min(base - HB * c[2] / N, base - HB * c[1]) - 6, w, true); }
      });
      cv.cv.setAttribute('aria-label', tr('Bloch 球：θ = ', 'Bloch sphere: θ = ') + fmt(sth.v, 0) + '°, φ = ' + fmt(sph.v, 0) + tr('°，沿 ', '°, measured along ') + axname() + tr(' 测量', ''));
      var th = sth.v * D2R, ph = sph.v * D2R, re = Math.sin(th / 2) * Math.cos(ph), im = Math.sin(th / 2) * Math.sin(ph);
      var sd = N ? Math.sqrt(p * (1 - p) / N) : 0, G = Math.acos(Math.max(-1, Math.min(1, nr))) / D2R;
      setRead(out, [
        tr('制备的态：|ψ⟩ = ', 'Prepared: |ψ⟩ = ') + fmt(Math.cos(th / 2), 3) + '·|0⟩ + (' + num(re, 3) + (im < -0.0005 ? ' − ' : ' + ') + fmt(Math.abs(im), 3) + 'i)·|1⟩',
        tr('现在的 Bloch 矢量 r = ', 'Bloch vector now r = ') + vtxt(r, 3) + (S.cur ? tr('（已被测量改变；细虚线是制备时的方向）', ' (changed by measurement; the thin dotted line is the prepared direction)') : ''),
        'n = ' + vtxt(n, 3) + ' · n·r = ' + num(nr, 3) + ' · Γ = ' + fmt(G, 1) + '°',
        'P(+1) = (1 + n·r)/2 = cos²(Γ/2) = ' + fmt(p, 4) + ' · P(−1) = ' + fmt(1 - p, 4),
        N ? tr('1000 份：+1 出现 ', '1000 copies: +1 came up ') + S.np + tr(' 次，占 ', ' times, a share of ') + fmt(S.np / N, 3) + tr('（预期 ', ' (expected ') + fmt(p, 3) + ' ± ' + fmt(sd, 3) + tr('）', ')')
          : S.hist.length ? tr('这一串测量的结果：', 'Results of this series: ') + S.hist.join(' → ')
          : tr('点「对现在的态测 1 次」，或者一次测 1000 份', 'Press “Measure the present state once”, or measure 1000 copies at a go')
      ]);
    }
    one.addEventListener('click', function () {
      var r = S.cur || prepared(), n = axis(), res = Math.random() < (1 + vdot(n, r)) / 2 ? 1 : -1;
      S.cur = [res * n[0], res * n[1], res * n[2]]; S.np = S.nm = 0;
      S.hist.push(axname() + (res > 0 ? ' +1' : ' −1')); if (S.hist.length > 8) S.hist.shift();
      draw();
    });
    many.addEventListener('click', function () {
      reprep();
      var p = (1 + vdot(axis(), prepared())) / 2;
      for (var i = 0; i < 1000; i++) { if (Math.random() < p) S.np++; else S.nm++; }
      draw();
    });
    function changed() { reprep(); draw(); }
    prep.addEventListener('click', changed); sth.input.addEventListener('input', changed); sph.input.addEventListener('input', changed);
    ax.addEventListener('change', function () { S.np = S.nm = 0; draw(); });
    lifecycle(box, cv, draw);
  }

  /* ---------------------------------------------------------------------------------------
   * 17. Precession: a two-state system between measurements.
   *     With H = (ħω/2)·σ_n the state evolves by U(t) = exp(−iωt·σ_n/2), and the Bloch vector turns about the
   *     unit vector n through the angle ωt (right-handed):
   *       r(t) = r₀·cos ωt + (n × r₀)·sin ωt + n·(n·r₀)·(1 − cos ωt)
   *     For a spin of magnetic moment μ in a field B, ħω = 2μB (Feynman Lectures III, Section 10-7); for an electron
   *     the sim takes μ = μ_B = 9.2740100657e-24 J/T (CODATA 2022), so f = ω/2π = 2μ_B·B/h = 27.992 GHz at 1 T.
   *     From |0⟩ with the field at angle χ to z:  P(z = +1) = 1 − sin²χ·sin²(ωt/2), with the minimum cos²χ.
   * ------------------------------------------------------------------------------------- */
  var MU_B = 9.2740100657e-24;                    // J/T, Bohr magneton (CODATA 2022)
  function precess(box) {
    var cv = makeCanvas(box, 0.46, 330, 600), ctx = cv.ctx;
    var row = el('div', { class: 'qsim-row' }); box.appendChild(row);
    var ini = select(row, '初始的态', 'Initial state', [
      { value: '0', zh: '|0⟩（北极）', en: '|0⟩ (north pole)' }, { value: '+', zh: '|+⟩（+x）', en: '|+⟩ (+x)' }, { value: 'i', zh: '|+i⟩（+y）', en: '|+i⟩ (+y)' }], '0');
    var sch = slider(row, '磁场与 z 轴的夹角 χ（°，在 x–z 平面内）', 'Angle χ between the field and z (°, in the x–z plane)', 0, 180, 5, 90);
    var sB = slider(row, '磁场 B（T，按电子计算）', 'Field B (T, taken for an electron)', 0.1, 3, 0.1, 1);
    var sa = slider(row, '转过的角度 ωt（°）', 'Angle turned ωt (°)', 0, 720, 5, 0);
    var row2 = el('div', { class: 'qsim-row' }); box.appendChild(row2);
    var play = button(row2, '▶ 播放 / 暂停', '▶ Play / pause');
    var out = readout(box);
    var S = { a: 0, playing: false };

    function r0() { return ini.value === '+' ? [1, 0, 0] : ini.value === 'i' ? [0, 1, 0] : [0, 0, 1]; }
    function nB() { return [Math.sin(sch.v * D2R), 0, Math.cos(sch.v * D2R)]; }
    function rot(v, n, al) {
      var c = Math.cos(al), s = Math.sin(al), x = vcross(n, v), d = vdot(n, v) * (1 - c);
      return [v[0] * c + x[0] * s + n[0] * d, v[1] * c + x[1] * s + n[1] * d, v[2] * c + x[2] * s + n[2] * d];
    }
    function draw() {
      var w = cv.size.w, h = cv.size.h, phone = w < PHONE, n = nB(), v0 = r0(), al = S.a * D2R, r = rot(v0, n, al), i;
      sch.out.textContent = fmt(sch.v, 0) + '°'; sB.out.textContent = fmt(sB.v, 1) + ' T'; sa.out.textContent = fmt(S.a, 0) + '°';
      ctx.clearRect(0, 0, w, h);
      font(ctx, 11); ctx.fillStyle = css('--ink-2'); ctx.textAlign = 'left';
      put(ctx, phone ? tr('箭头 r 绕磁场 B 匀速转动', 'The arrow r turns steadily about the field B') : tr('没有测量时：箭头 r 绕磁场 B 的方向匀速转动（细线是箭尖走过的圆）', 'Between measurements the arrow r turns steadily about the direction of the field B (the thin line is the circle its tip follows)'), 8, 16, w);
      var sw = phone ? w : w * 0.5, sh = phone ? 330 : h, R = Math.min(sw / 2 - 46, sh / 2 - 58), cx = sw / 2, cy = sh / 2 + 16;
      bsphere(ctx, cx, cy, R, w);
      var orbit = []; for (i = 0; i <= 120; i++) orbit.push(rot(v0, n, i / 120 * 2 * Math.PI));
      bcurve(ctx, cx, cy, R, orbit, css('--qu'), 1.4);
      var qb = barrow(ctx, cx, cy, R, [1.18 * n[0], 1.18 * n[1], 1.18 * n[2]], css('--ink'), 1.6);
      font(ctx, 12, true); ctx.fillStyle = css('--ink'); ctx.textAlign = 'left'; put(ctx, 'B', qb[0] + (sch.v < 20 ? 18 : 7), qb[1] + (sch.v < 20 ? 6 : -4), w, true);
      barrow(ctx, cx, cy, R, r, css('--qu'), 3);
      // the two probabilities against the angle turned
      var gx0 = (phone ? 0 : sw) + 44, gx1 = w - 16, gy1 = (phone ? sh : 0) + 58, gy0 = h - 44;
      var GX = function (d) { return gx0 + d / 720 * (gx1 - gx0); }, GY = function (pv) { return gy0 - pv * (gy0 - gy1); };
      axes(ctx, gx0, gy0, gx1, gy1);
      font(ctx, 11); ctx.fillStyle = css('--ink-2'); ctx.textAlign = 'center';
      [0, 180, 360, 540, 720].forEach(function (d) { ctx.fillText(d + '°', GX(d), gy0 + 14); });
      put(ctx, tr('转过的角度 ωt', 'angle turned ωt'), (gx0 + gx1) / 2, gy0 + 30, w);
      ctx.textAlign = 'right'; ctx.fillText('0', gx0 - 5, GY(0) + 4); ctx.fillText('1', gx0 - 5, GY(1) + 4);
      ctx.strokeStyle = css('--ink-2'); ctx.lineWidth = 1.4; ctx.setLineDash([5, 4]); ctx.beginPath();
      for (i = 0; i <= 720; i += 4) { var rx = rot(v0, n, i * D2R); if (i) ctx.lineTo(GX(i), GY((1 + rx[0]) / 2)); else ctx.moveTo(GX(i), GY((1 + rx[0]) / 2)); }
      ctx.stroke(); ctx.setLineDash([]);
      ctx.strokeStyle = css('--qu'); ctx.lineWidth = 2; ctx.beginPath();
      for (i = 0; i <= 720; i += 4) { var rz = rot(v0, n, i * D2R); if (i) ctx.lineTo(GX(i), GY((1 + rz[2]) / 2)); else ctx.moveTo(GX(i), GY((1 + rz[2]) / 2)); }
      ctx.stroke();
      ctx.strokeStyle = css('--ink-3'); ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(GX(S.a), gy0); ctx.lineTo(GX(S.a), gy1); ctx.stroke();
      ctx.fillStyle = css('--qu'); ctx.beginPath(); ctx.arc(GX(S.a), GY((1 + r[2]) / 2), 5, 0, 7); ctx.fill();
      ctx.fillStyle = css('--ink-2'); ctx.beginPath(); ctx.arc(GX(S.a), GY((1 + r[0]) / 2), 3.5, 0, 7); ctx.fill();
      font(ctx, 11); ctx.textAlign = 'left';
      ctx.fillStyle = css('--qu'); put(ctx, tr('实线：P(z = +1)', 'solid: P(z = +1)'), gx0 + 6, gy1 - 26, w);
      ctx.fillStyle = css('--ink-2'); put(ctx, tr('虚线：P(x = +1)', 'dashed: P(x = +1)'), gx0 + 6, gy1 - 11, w);
      cv.cv.setAttribute('aria-label', tr('进动：磁场与 z 轴夹角 ', 'Precession: field at ') + fmt(sch.v, 0) + tr('°，转过 ', '° from z, turned through ') + fmt(S.a, 0) + '°');
      var m = vdot(n, v0), cz = v0[2] - m * n[2], xz = vcross(n, v0)[2], A = Math.sqrt(cz * cz + xz * xz), mid = (1 + m * n[2]) / 2;
      var f = 2 * MU_B * sB.v / H, T = 1 / f;
      setRead(out, [
        tr('磁场方向 n = ', 'Direction of the field n = ') + vtxt(n, 3) + tr(' · 箭头与磁场的夹角保持 ', ' · the angle between the arrow and the field stays ') + fmt(Math.acos(Math.max(-1, Math.min(1, m))) / D2R, 1) + '°',
        'r(t) = ' + vtxt(r, 4),
        'P(z = +1) = (1 + r_z)/2 = ' + fmt((1 + r[2]) / 2, 4) + ' · P(x = +1) = (1 + r_x)/2 = ' + fmt((1 + r[0]) / 2, 4),
        tr('转一整圈的过程中 P(z = +1) 在 ', 'Over a full turn P(z = +1) swings between ') + fmt(Math.max(0, mid - A / 2), 4) + tr(' 和 ', ' and ') + fmt(Math.min(1, mid + A / 2), 4) + tr(' 之间', ''),
        tr('电子：f = 2μ_B·B/h = ', 'Electron: f = 2μ_B·B/h = ') + fmt(f / 1e9, 3) + tr(' GHz，转一圈 ', ' GHz, one turn takes ') + fmt(T * 1e12, 2) + tr(' ps；现在 t = ', ' ps; now t = ') + fmt(S.a / 360 * T * 1e12, 2) + ' ps'
      ]);
    }
    function tick(dt) { if (S.playing) { S.a += dt * 90; if (S.a >= 720) S.a -= 720; sa.input.value = String(Math.round(S.a / 5) * 5); } }
    function stop() { S.playing = false; draw(); }
    sa.input.addEventListener('input', function () { S.playing = false; S.a = sa.v; draw(); });
    sch.input.addEventListener('input', stop); sB.input.addEventListener('input', stop);
    ini.addEventListener('change', function () { S.playing = false; S.a = 0; sa.input.value = '0'; draw(); });
    play.addEventListener('click', function () {
      if (reduceMotion) { S.a = (S.a + 15) % 720; sa.input.value = String(S.a); draw(); return; }
      S.playing = !S.playing; life.kick();
    });
    var life = lifecycle(box, cv, draw, tick);
  }

  /* ---------------------------------------------------------------------------------------
   * 18. Which-way information against fringes.
   *     A particle takes path 1 or 2 with probabilities w₁ and w₂ = 1 − w₁; a marker qubit is left in |E₁⟩ or |E₂⟩,
   *     two pure states an angle γ apart on its Bloch sphere, so that s = |⟨E₁|E₂⟩| = cos(γ/2). After a 50/50
   *     recombiner, detector A fires with probability P_A(φ) = ½·[1 + 2√(w₁w₂)·s·cos φ]. Hence
   *       V = 2√(w₁w₂)·s        D = ‖w₁ρ₁ − w₂ρ₂‖₁ = √(1 − 4w₁w₂s²)        D² + V² = 1
   *     (D by the Holevo–Helstrom theorem; D² + V² ≤ 1 in general is Englert, Phys. Rev. Lett. 77, 2154 (1996)).
   *     Reading the marker along a direction an angle ε away from the best one, and then guessing as well as that
   *     reading allows, gives K = max(|w₁ − w₂|, D·cos ε) ≤ D. The counts are binomial draws with Math.random().
   * ------------------------------------------------------------------------------------- */
  function whichway(box) {
    var cv = makeCanvas(box, 0.44, 320, 550), ctx = cv.ctx;
    var row = el('div', { class: 'qsim-row' }); box.appendChild(row);
    var sg = slider(row, '记号两个态的夹角 γ（°）', 'Angle γ between the two marker states (°)', 0, 180, 5, 0);
    var sw1 = slider(row, '走路径 1 的概率 w₁', 'Probability w₁ of path 1', 0.5, 0.95, 0.05, 0.5);
    var se = slider(row, '读记号的方向偏离最佳方向 ε（°）', 'Reading direction off the best one by ε (°)', 0, 90, 5, 0);
    var row2 = el('div', { class: 'qsim-row' }); box.appendChild(row2);
    var send = button(row2, '每个相位送 200 个粒子', 'Send 200 particles at each phase');
    var clr = button(row2, '清零', 'Reset the counts');
    var out = readout(box);
    var NB = 24, S = { n: 0, hits: [] };

    function vals() {
      var s = Math.cos(sg.v * D2R / 2), w1 = sw1.v, w2 = 1 - w1, V = 2 * Math.sqrt(w1 * w2) * s, D = Math.sqrt(Math.max(0, 1 - 4 * w1 * w2 * s * s));
      return { s: s, w1: w1, w2: w2, V: V, D: D, K: Math.max(Math.abs(w1 - w2), D * Math.cos(se.v * D2R)), r12: Math.sqrt(w1 * w2) * s };
    }
    function reset() { S.n = 0; S.hits = []; for (var k = 0; k < NB; k++) S.hits.push(0); }
    function draw() {
      var w = cv.size.w, h = cv.size.h, phone = w < PHONE, q = vals(), i, k;
      sg.out.textContent = fmt(sg.v, 0) + '°'; sw1.out.textContent = fmt(sw1.v, 2); se.out.textContent = fmt(se.v, 0) + '°';
      ctx.clearRect(0, 0, w, h);
      // the fringes
      var fw = phone ? w : w * 0.56, fh = phone ? 270 : h, gx0 = 40, gx1 = fw - 16, gy1 = 44, gy0 = fh - 44;
      var GX = function (ph) { return gx0 + ph / (4 * Math.PI) * (gx1 - gx0); }, GY = function (pv) { return gy0 - pv * (gy0 - gy1); };
      font(ctx, 11); ctx.fillStyle = css('--ink-2'); ctx.textAlign = 'left';
      put(ctx, tr('探测器 A 响的概率 P_A 随相位 φ 的变化', 'Probability P_A that detector A fires, against the phase φ'), 8, 16, w);
      if (S.n) put(ctx, tr('圆点：每个相位 ', phone ? 'Dots: share of clicks among ' : 'Dots: share of clicks among the ') + S.n + tr(' 个粒子里 A 响的比例', phone ? ' particles per phase' : ' particles sent at each phase'), 8, 31, w);
      axes(ctx, gx0, gy0, gx1, gy1);
      ctx.textAlign = 'center';
      [[0, '0'], [1, 'π'], [2, '2π'], [3, '3π'], [4, '4π']].forEach(function (t) { ctx.fillText(t[1], GX(t[0] * Math.PI), gy0 + 14); });
      put(ctx, tr('相位 φ', 'phase φ'), (gx0 + gx1) / 2, gy0 + 30, w);
      ctx.textAlign = 'right'; ctx.fillText('0', gx0 - 5, GY(0) + 4); ctx.fillText('½', gx0 - 5, GY(0.5) + 4); ctx.fillText('1', gx0 - 5, GY(1) + 4);
      ctx.strokeStyle = css('--ink-3'); ctx.lineWidth = 1; ctx.setLineDash([2, 4]); ctx.beginPath(); ctx.moveTo(gx0, GY(0.5)); ctx.lineTo(gx1, GY(0.5)); ctx.stroke(); ctx.setLineDash([]);
      ctx.strokeStyle = css('--qu'); ctx.lineWidth = 2; ctx.beginPath();
      for (i = 0; i <= 240; i++) { var ph = i / 240 * 4 * Math.PI, y = GY(0.5 * (1 + q.V * Math.cos(ph))); if (i) ctx.lineTo(GX(ph), y); else ctx.moveTo(GX(ph), y); }
      ctx.stroke();
      if (S.n) { ctx.fillStyle = css('--ink'); for (k = 0; k < NB; k++) { ctx.beginPath(); ctx.arc(GX(k / NB * 4 * Math.PI), GY(S.hits[k] / S.n), 2.6, 0, 7); ctx.fill(); } }
      // the quarter circle
      var px0 = phone ? 0 : fw, pw = phone ? w * 0.58 : (w - fw) * 0.62, ptop = phone ? fh + 8 : 30, pbot = h - 30;
      var RQ = Math.min(pw - 62, pbot - ptop - 44), ox = px0 + 34, oy = ptop + 26 + RQ + Math.max(0, pbot - ptop - 44 - RQ) / 2;
      var QX = function (v) { return ox + RQ * v; }, QY = function (d) { return oy - RQ * d; };
      ctx.strokeStyle = css('--ink-3'); ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(ox, QY(1.08)); ctx.lineTo(ox, oy); ctx.lineTo(QX(1.08), oy); ctx.stroke();
      ctx.strokeStyle = css('--ink-2'); ctx.lineWidth = 1.4; ctx.beginPath(); ctx.arc(ox, oy, RQ, -Math.PI / 2, 0); ctx.stroke();
      font(ctx, 11, true); ctx.fillStyle = css('--ink-2'); ctx.textAlign = 'center';
      ctx.fillText('V', QX(1.08) + 8, oy + 4); ctx.fillText('D', ox, QY(1.08) - 6); ctx.fillText('1', QX(1), oy + 14);
      ctx.textAlign = 'right'; ctx.fillText('0', ox - 5, oy + 12); ctx.fillText('1', ox - 5, QY(1) + 4);
      if (q.K < q.D - 1e-9) {
        ctx.strokeStyle = css('--ink-2'); ctx.lineWidth = 1; ctx.setLineDash([3, 3]); ctx.beginPath(); ctx.moveTo(QX(q.V), QY(q.D)); ctx.lineTo(QX(q.V), QY(q.K)); ctx.stroke(); ctx.setLineDash([]);
        ctx.fillStyle = css('--surface'); ctx.strokeStyle = css('--ink'); ctx.lineWidth = 1.6; ctx.beginPath(); ctx.arc(QX(q.V), QY(q.K), 4.5, 0, 7); ctx.fill(); ctx.stroke();
      }
      ctx.fillStyle = css('--qu'); ctx.beginPath(); ctx.arc(QX(q.V), QY(q.D), 5.5, 0, 7); ctx.fill();
      // the density matrix of the path alone
      var mx0 = px0 + pw + 4, mw = (phone ? w : w - fw) - pw - 12, cell = Math.max(34, Math.min(58, mw / 2 - 4)), mxc = mx0 + mw / 2, my0 = oy - RQ / 2 - cell;
      font(ctx, 11); ctx.fillStyle = css('--ink-2'); ctx.textAlign = 'center'; put(ctx, tr('路径的 ρ', 'ρ of the path'), mxc, my0 - 10, w);
      [[0, 0, q.w1], [1, 0, q.r12], [0, 1, q.r12], [1, 1, q.w2]].forEach(function (c) {
        var x = mxc - cell + c[0] * cell, y = my0 + c[1] * cell;
        ctx.fillStyle = css('--qu'); ctx.globalAlpha = 0.85 * c[2]; ctx.fillRect(x + 1, y + 1, cell - 2, cell - 2); ctx.globalAlpha = 1;
        ctx.strokeStyle = css('--ink-3'); ctx.lineWidth = 1; ctx.strokeRect(x + 1, y + 1, cell - 2, cell - 2);
        font(ctx, 11, true); ctx.fillStyle = css('--ink'); ctx.textAlign = 'center'; ctx.fillText(fmt(c[2], 3), x + cell / 2, y + cell / 2 + 4);
      });
      cv.cv.setAttribute('aria-label', tr('路径信息与条纹：γ = ', 'Which-way information and fringes: γ = ') + fmt(sg.v, 0) + '°, w₁ = ' + fmt(sw1.v, 2) + ', V = ' + fmt(q.V, 3) + ', D = ' + fmt(q.D, 3));
      var re = 0, im = 0, tot = 0;
      for (k = 0; k < NB; k++) { re += S.hits[k] * Math.cos(k / NB * 4 * Math.PI); im += S.hits[k] * Math.sin(k / NB * 4 * Math.PI); tot += S.hits[k]; }
      setRead(out, [
        tr('记号的重叠 s = |⟨E₁|E₂⟩| = cos(γ/2) = ', 'Overlap of the marker s = |⟨E₁|E₂⟩| = cos(γ/2) = ') + fmt(q.s, 4),
        tr('可见度 V = 2√(w₁w₂)·s = ', 'Visibility V = 2√(w₁w₂)·s = ') + fmt(q.V, 4) + tr(' · P_A 在 ', ' · P_A swings between ') + fmt((1 - q.V) / 2, 4) + tr(' 和 ', ' and ') + fmt((1 + q.V) / 2, 4) + tr(' 之间', ''),
        tr('路径信息 D = √(1 − 4w₁w₂s²) = ', 'Path knowledge D = √(1 − 4w₁w₂s²) = ') + fmt(q.D, 4) + tr(' · 猜对路径的最大概率 (1 + D)/2 = ', ' · best chance of guessing the path (1 + D)/2 = ') + fmt((1 + q.D) / 2, 4),
        'D² + V² = ' + fmt(q.D * q.D + q.V * q.V, 4) + tr(' · 读偏 ε 时 K = ', ' · with the reading off by ε, K = ') + fmt(q.K, 4) + ', K² + V² = ' + fmt(q.K * q.K + q.V * q.V, 4),
        tr('非对角元 ρ₁₂ = √(w₁w₂)·s = ', 'Off-diagonal entry ρ₁₂ = √(w₁w₂)·s = ') + fmt(q.r12, 4),
        S.n ? tr('由计数估计的 V = ', 'V estimated from the counts = ') + fmt(tot ? Math.min(1, 2 * Math.sqrt(re * re + im * im) / tot) : 0, 3) + tr('（共 ', ' (') + S.n * NB + tr(' 个粒子）', ' particles in all)')
            : tr('点「每个相位送 200 个粒子」看计数', 'Press “Send 200 particles at each phase” to see counts')
      ]);
    }
    function changed() { reset(); draw(); }
    [sg.input, sw1.input].forEach(function (i) { i.addEventListener('input', changed); });
    se.input.addEventListener('input', draw); clr.addEventListener('click', changed);
    send.addEventListener('click', function () {
      var q = vals();
      for (var k = 0; k < NB; k++) { var p = 0.5 * (1 + q.V * Math.cos(k / NB * 4 * Math.PI)); for (var j = 0; j < 200; j++) if (Math.random() < p) S.hits[k]++; }
      S.n += 200; draw();
    });
    reset();
    lifecycle(box, cv, draw);
  }

  /* ---------------------------------------------------------------------------------------
   * 19–21. Entangled pairs. Two spins measured along directions in the x–z plane, at angles a and b from z.
   *     Singlet:      P(opposite results) = cos²(θ/2), θ = b − a, so E(a, b) = −cos θ.
   *     Local model:  each pair carries a hidden angle λ, uniform on the circle; A = sign cos(a − λ) and
   *                   B = −sign cos(b − λ), so E = −1 + θ/90° for 0 ≤ θ ≤ 180° (the simple model of
   *                   Aspect, arXiv:quant-ph/0402001, Section 3.2).
   *     Mixture:      half the pairs |↑↓⟩ and half |↓↑⟩ along z, so E = −cos a · cos b.
   *     CHSH:         S = E(a,b) − E(a,b′) + E(a′,b) + E(a′,b′); |S| ≤ 2 for local hidden variables and
   *                   |S| ≤ 2√2 in quantum mechanics (Clauser, Horne, Shimony and Holt 1969; Tsirelson 1980).
   *     Counts are drawn with Math.random(); an E estimated from n pairs has the error √((1 − E²)/n).
   * ------------------------------------------------------------------------------------- */
  var EPR_SRC = [{ value: 's', zh: '单态（纠缠）', en: 'singlet (entangled)' }, { value: 'l', zh: '局域模型（隐藏角度 λ）', en: 'local model (hidden angle λ)' },
    { value: 'm', zh: '混合（一半 |↑↓⟩、一半 |↓↑⟩）', en: 'mixture (half |↑↓⟩, half |↓↑⟩)' }];
  function fold180(d) { d = Math.abs(d) % 360; return d > 180 ? 360 - d : d; }            // the angle between two directions, 0 to 180
  function eprE(src, a, b) {
    return src === 's' ? -Math.cos((b - a) * D2R) : src === 'l' ? -1 + fold180(b - a) / 90 : -Math.cos(a * D2R) * Math.cos(b * D2R);
  }
  function eprPair(src, a, b) {                   // the two results of one pair, each +1 or −1
    var A, B;
    if (src === 's') { A = Math.random() < 0.5 ? 1 : -1; B = Math.random() < Math.pow(Math.cos((b - a) * D2R / 2), 2) ? -A : A; }
    else if (src === 'l') { var lam = Math.random() * 360; A = Math.cos((a - lam) * D2R) >= 0 ? 1 : -1; B = Math.cos((b - lam) * D2R) >= 0 ? -1 : 1; }
    else {
      var up = Math.random() < 0.5, pa = Math.pow(Math.cos(a * D2R / 2), 2), pb = Math.pow(Math.cos(b * D2R / 2), 2);
      A = Math.random() < (up ? pa : 1 - pa) ? 1 : -1; B = Math.random() < (up ? 1 - pb : pb) ? 1 : -1;
    }
    return [A, B];
  }
  function dirTip(cx, cy, R, deg) { return [cx + R * Math.sin(deg * D2R), cy - R * Math.cos(deg * D2R)]; }    // deg from the vertical (z), towards the right (x)
  function eprDial(ctx, cx, cy, R, deg) {
    ctx.strokeStyle = css('--ink-3'); ctx.lineWidth = 1.2; ctx.beginPath(); ctx.arc(cx, cy, R, 0, 7); ctx.stroke();
    ctx.setLineDash([2, 3]); ctx.beginPath(); ctx.moveTo(cx, cy - R); ctx.lineTo(cx, cy + R); ctx.stroke(); ctx.setLineDash([]);
    var t = dirTip(cx, cy, R - 3, deg);
    ctx.strokeStyle = css('--qu'); ctx.lineWidth = 2.2; arrowTo(ctx, cx, cy, t[0], t[1], 9);
  }

  function eprcorr(box) {
    var cv = makeCanvas(box, 0.42, 310, 560), ctx = cv.ctx;
    var row = el('div', { class: 'qsim-row' }); box.appendChild(row);
    var sa = slider(row, 'Alice 的方向 a（°）', 'Alice’s direction a (°)', 0, 180, 5, 0);
    var sb = slider(row, 'Bob 的方向 b（°）', 'Bob’s direction b (°)', 0, 180, 5, 60);
    var src = select(row, '源', 'Source', EPR_SRC, 's');
    var row2 = el('div', { class: 'qsim-row' }); box.appendChild(row2);
    var send = button(row2, '送 500 对', 'Send 500 pairs');
    var clr = button(row2, '清零', 'Reset the counts');
    var out = readout(box);
    var N = [0, 0, 0, 0];                         // counts of ++, +−, −+, −−

    function draw() {
      var w = cv.size.w, h = cv.size.h, phone = w < PHONE, a = sa.v, b = sb.v, s = src.value, i;
      var th = fold180(b - a), E = eprE(s, a, b), tot = N[0] + N[1] + N[2] + N[3];
      var Em = tot ? (N[0] + N[3] - N[1] - N[2]) / tot : 0, err = tot ? Math.sqrt(Math.max(0, 1 - Em * Em) / tot) : 0;
      sa.out.textContent = fmt(a, 0) + '°'; sb.out.textContent = fmt(b, 0) + '°';
      ctx.clearRect(0, 0, w, h);
      // the bench: a source, two analysers and the table of counts
      var lw = phone ? w : w * 0.42, R = Math.min(36, lw * 0.12), cy = 34 + R, xa = lw * 0.2, xb = lw * 0.8, xs = lw * 0.5;
      ctx.strokeStyle = css('--ink-3'); ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(xa + R, cy); ctx.lineTo(xb - R, cy); ctx.stroke();
      ctx.fillStyle = css('--surface-2'); ctx.strokeStyle = css('--ink-2'); ctx.lineWidth = 1.4; ctx.beginPath(); ctx.arc(xs, cy, 9, 0, 7); ctx.fill(); ctx.stroke();
      eprDial(ctx, xa, cy, R, a); eprDial(ctx, xb, cy, R, b);
      font(ctx, 11); ctx.fillStyle = css('--ink-2'); ctx.textAlign = 'center';
      put(ctx, tr('源', 'source'), xs, cy + 25, w);
      put(ctx, 'Alice: a = ' + fmt(a, 0) + '°', xa, cy - R - 9, w); put(ctx, 'Bob: b = ' + fmt(b, 0) + '°', xb, cy - R - 9, w);
      put(ctx, tr('夹角 θ = ', 'angle θ = ') + fmt(th, 0) + '°', xs, cy - R - 9, w);
      var cw = Math.min(84, lw * 0.26), ch = 34, tx = lw * 0.5 - cw + 22, ty = cy + R + 44;
      font(ctx, 11); ctx.fillStyle = css('--ink-2'); ctx.textAlign = 'center';
      put(ctx, 'B = +1', tx + cw / 2, ty - 7, w); put(ctx, 'B = −1', tx + cw * 1.5, ty - 7, w);
      ctx.textAlign = 'right'; put(ctx, 'A = +1', tx - 7, ty + ch / 2 + 4, w); put(ctx, 'A = −1', tx - 7, ty + ch * 1.5 + 4, w);
      for (i = 0; i < 4; i++) {
        var x = tx + (i % 2) * cw, y = ty + (i > 1 ? ch : 0), opp = i === 1 || i === 2;
        if (tot) { ctx.fillStyle = css(opp ? '--qu' : '--ink-3'); ctx.globalAlpha = 0.75 * N[i] / tot; ctx.fillRect(x + 1, y + 1, cw - 2, ch - 2); ctx.globalAlpha = 1; }
        ctx.strokeStyle = css('--ink-3'); ctx.lineWidth = 1; ctx.strokeRect(x + 1, y + 1, cw - 2, ch - 2);
        font(ctx, 12, true); ctx.fillStyle = css('--ink'); ctx.textAlign = 'center'; ctx.fillText(String(N[i]), x + cw / 2, y + ch / 2 + 4);
      }
      font(ctx, 11); ctx.fillStyle = css('--ink-2'); ctx.textAlign = 'center';
      put(ctx, tr('计数：右上和左下两格是「结果相反」', 'Counts: top right and bottom left are “opposite results”'), lw * 0.5, ty + 2 * ch + 20, w);
      // the plot of E against b
      var px0 = phone ? 44 : lw + 52, px1 = w - 16, py1 = (phone ? ty + 2 * ch + 78 : 58), py0 = h - 40;
      var PX = function (deg) { return px0 + deg / 180 * (px1 - px0); }, PY = function (e) { return (py0 + py1) / 2 - e * (py0 - py1) / 2; };
      font(ctx, 11); ctx.fillStyle = css('--ink-2'); ctx.textAlign = 'left';
      put(ctx, tr('关联 E 随 Bob 的方向 b 的变化（a 不动）', 'Correlation E against Bob’s direction b (a held fixed)'), px0 - 36, py1 - 30, w);
      put(ctx, s === 's' ? tr('粗线：单态，E = −cos(b − a)', 'Thick line: singlet, E = −cos(b − a)') : tr('粗线：所选的源 · 细虚线：单态', 'Thick line: the chosen source · thin dashes: the singlet'), px0 - 36, py1 - 15, w);
      ctx.strokeStyle = css('--ink-3'); ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(px0, py1); ctx.lineTo(px0, py0); ctx.moveTo(px0, PY(0)); ctx.lineTo(px1, PY(0)); ctx.stroke();
      font(ctx, 11, true); ctx.fillStyle = css('--ink-2'); ctx.textAlign = 'center';
      [0, 45, 90, 135, 180].forEach(function (d) { ctx.beginPath(); ctx.moveTo(PX(d), py0); ctx.lineTo(PX(d), py0 + 4); ctx.stroke(); put(ctx, d + '°', PX(d), py0 + 16, w); });
      ctx.beginPath(); ctx.moveTo(px0, py0); ctx.lineTo(px1, py0); ctx.stroke();
      put(ctx, 'b', (px0 + px1) / 2 + 24, py0 + 31, w);
      ctx.textAlign = 'right'; ctx.fillText('+1', px0 - 5, PY(1) + 4); ctx.fillText('0', px0 - 5, PY(0) + 4); ctx.fillText('−1', px0 - 5, PY(-1) + 4);
      if (s !== 's') {
        ctx.strokeStyle = css('--ink-2'); ctx.lineWidth = 1; ctx.setLineDash([4, 4]); ctx.beginPath();
        for (i = 0; i <= 90; i++) { if (i) ctx.lineTo(PX(i * 2), PY(eprE('s', a, i * 2))); else ctx.moveTo(PX(0), PY(eprE('s', a, 0))); }
        ctx.stroke(); ctx.setLineDash([]);
      }
      ctx.strokeStyle = css('--qu'); ctx.lineWidth = 2.2; ctx.beginPath();
      for (i = 0; i <= 180; i++) { if (i) ctx.lineTo(PX(i), PY(eprE(s, a, i))); else ctx.moveTo(PX(0), PY(eprE(s, a, 0))); }
      ctx.stroke();
      ctx.strokeStyle = css('--ink-3'); ctx.lineWidth = 1; ctx.setLineDash([2, 4]); ctx.beginPath(); ctx.moveTo(PX(b), py1); ctx.lineTo(PX(b), py0); ctx.stroke(); ctx.setLineDash([]);
      ctx.fillStyle = css('--qu'); ctx.beginPath(); ctx.arc(PX(b), PY(E), 5, 0, 7); ctx.fill();
      if (tot) {
        ctx.strokeStyle = css('--ink'); ctx.lineWidth = 1.4; ctx.beginPath(); ctx.moveTo(PX(b), PY(Math.min(1, Em + err))); ctx.lineTo(PX(b), PY(Math.max(-1, Em - err))); ctx.stroke();
        ctx.fillStyle = css('--surface'); ctx.beginPath(); ctx.arc(PX(b), PY(Em), 4, 0, 7); ctx.fill(); ctx.stroke();
      }
      cv.cv.setAttribute('aria-label', tr('纠缠对的关联：a = ', 'Correlation of an entangled pair: a = ') + fmt(a, 0) + '°, b = ' + fmt(b, 0) + '°, E = ' + num(E, 3));
      setRead(out, [
        tr('夹角 θ = ', 'Angle θ = ') + fmt(th, 0) + '°' + tr(' · 所选的源：结果相反的概率 = ', ' · the chosen source: probability of opposite results = ') + fmt((1 - E) / 2, 4) + ', E = ' + num(E, 4),
        tr('单态的预言：cos²(θ/2) = ', 'Prediction for the singlet: cos²(θ/2) = ') + fmt(Math.pow(Math.cos(th * D2R / 2), 2), 4) + ', E = −cos θ = ' + num(-Math.cos(th * D2R), 4),
        tot ? 'N₊₊ = ' + N[0] + ', N₊₋ = ' + N[1] + ', N₋₊ = ' + N[2] + ', N₋₋ = ' + N[3] + tr('（共 ', ' (') + tot + tr(' 对）', ' pairs)') : tr('点「送 500 对」看计数', 'Press “Send 500 pairs” to see counts'),
        tot ? tr('测到的 E = (N₊₊ + N₋₋ − N₊₋ − N₋₊)/N = ', 'Measured E = (N₊₊ + N₋₋ − N₊₋ − N₋₊)/N = ') + num(Em, 4) + ' ± ' + fmt(err, 4) : '',
        tot ? tr('Alice 得 +1 的比例 = ', 'Share of +1 for Alice = ') + fmt((N[0] + N[1]) / tot, 4) + tr(' · Bob 得 +1 的比例 = ', ' · for Bob = ') + fmt((N[0] + N[2]) / tot, 4) : ''
      ].filter(function (x) { return x; }));
    }
    function changed() { N = [0, 0, 0, 0]; draw(); }
    [sa.input, sb.input].forEach(function (i) { i.addEventListener('input', changed); });
    src.addEventListener('change', changed); clr.addEventListener('click', changed);
    send.addEventListener('click', function () {
      for (var k = 0; k < 500; k++) { var r = eprPair(src.value, sa.v, sb.v); N[(r[0] > 0 ? 0 : 2) + (r[1] > 0 ? 0 : 1)]++; }
      draw();
    });
    lifecycle(box, cv, draw);
  }

  function chsh(box) {
    var cv = makeCanvas(box, 0.38, 320, 376), ctx = cv.ctx;
    var row = el('div', { class: 'qsim-row' }); box.appendChild(row);
    var sa = slider(row, 'Alice：a（°）', 'Alice: a (°)', 0, 180, 5, 0), sa2 = slider(row, 'Alice：a′（°）', 'Alice: a′ (°)', 0, 180, 5, 90);
    var sb = slider(row, 'Bob：b（°）', 'Bob: b (°)', 0, 180, 5, 45), sb2 = slider(row, 'Bob：b′（°）', 'Bob: b′ (°)', 0, 180, 5, 135);
    var row2 = el('div', { class: 'qsim-row' }); box.appendChild(row2);
    var src = select(row2, '源', 'Source', EPR_SRC, 's');
    var sv = slider(row2, '可见度 v', 'Visibility v', 0.5, 1, 0.01, 1);
    var se = slider(row2, '探测效率 η', 'Detection efficiency η', 0.6, 1, 0.01, 1);
    var row3 = el('div', { class: 'qsim-row' }); box.appendChild(row3);
    var send = button(row3, '每种组合送 1000 对', 'Send 1000 pairs per combination');
    var clr = button(row3, '清零', 'Reset the counts');
    var out = readout(box);
    var C = [[0, 0], [0, 0], [0, 0], [0, 0]];     // per combination (ab, ab′, a′b, a′b′): pairs sent, sum of products
    var SIGN = [1, -1, 1, 1], R2 = 2 * Math.SQRT2;

    function angs() { return [[sa.v, sb.v], [sa.v, sb2.v], [sa2.v, sb.v], [sa2.v, sb2.v]]; }
    function draw() {
      var w = cv.size.w, h = cv.size.h, phone = w < PHONE, s = src.value, v = sv.v, eta = se.v, A = angs(), i;
      var E0 = A.map(function (p) { return eprE(s, p[0], p[1]); });
      var E1 = E0.map(function (e) { return v * eta * eta * e - (1 - eta) * (1 - eta); });
      var S0 = 0, S1 = 0, Sm = 0, var_ = 0, have = C[0][0] > 0;
      for (i = 0; i < 4; i++) { S0 += SIGN[i] * E0[i]; S1 += SIGN[i] * E1[i]; }
      var Em = C.map(function (c) { return c[0] ? c[1] / c[0] : 0; });
      if (have) for (i = 0; i < 4; i++) { Sm += SIGN[i] * Em[i]; var_ += Math.max(0, 1 - Em[i] * Em[i]) / C[i][0]; }
      var sig = Math.sqrt(var_);
      sa.out.textContent = fmt(sa.v, 0) + '°'; sa2.out.textContent = fmt(sa2.v, 0) + '°'; sb.out.textContent = fmt(sb.v, 0) + '°'; sb2.out.textContent = fmt(sb2.v, 0) + '°';
      sv.out.textContent = fmt(v, 2); se.out.textContent = fmt(eta, 2);
      ctx.clearRect(0, 0, w, h);
      // the four directions
      var FR = phone ? 50 : Math.min(84, h * 0.26), fx = phone ? 40 : w * 0.06 + FR * 0.4, fy = (phone ? 56 : 58) + FR;
      font(ctx, 11); ctx.fillStyle = css('--ink-2'); ctx.textAlign = 'left';
      put(ctx, tr('四个方向（从 z 轴量起）', 'The four directions (measured from the z-axis)'), 8, 16, w);
      ctx.strokeStyle = css('--ink-3'); ctx.lineWidth = 1; ctx.setLineDash([2, 3]); ctx.beginPath(); ctx.moveTo(fx, fy - FR - 6); ctx.lineTo(fx, fy + FR + 6); ctx.stroke(); ctx.setLineDash([]);
      [[sa.v, 'a', '--ink'], [sa2.v, 'a′', '--ink'], [sb.v, 'b', '--qu'], [sb2.v, 'b′', '--qu']].forEach(function (d, k) {
        var t = dirTip(fx, fy, FR, d[0]), l = dirTip(fx, fy, FR + (k > 1 ? 27 : 12), d[0] + (k % 2 ? 6 : -6));   // the labels of Bob sit further out, so equal directions stay readable
        ctx.strokeStyle = css(d[2]); ctx.lineWidth = 2; arrowTo(ctx, fx, fy, t[0], t[1], 9);
        font(ctx, 12, true); ctx.fillStyle = css(d[2]); ctx.textAlign = 'center'; put(ctx, d[1], l[0], l[1] + 4, w);
      });
      // the table of the four correlations
      var cw = phone ? 76 : 96, ch = have ? 44 : 34, tx = phone ? w - 2 * cw - 10 : Math.max(fx + FR + 80, w * 0.36), ty = 58;
      font(ctx, 11); ctx.fillStyle = css('--ink-2'); ctx.textAlign = 'center';
      put(ctx, (phone ? 'E' : tr('关联 E', 'Correlations E')) + (have ? tr('：上 理论，下 测到', ': theory above, measured below') : phone ? tr('：四种组合的关联', ': the four correlations') : ''), tx + cw, ty - 26, w);
      font(ctx, 12, true); ctx.fillStyle = css('--qu'); put(ctx, 'b', tx + cw / 2, ty - 7, w); put(ctx, 'b′', tx + cw * 1.5, ty - 7, w);
      ctx.fillStyle = css('--ink'); ctx.textAlign = 'right'; put(ctx, 'a', tx - 8, ty + ch / 2 + 4, w); put(ctx, 'a′', tx - 8, ty + ch * 1.5 + 4, w);
      for (i = 0; i < 4; i++) {
        var x = tx + (i % 2) * cw, y = ty + (i > 1 ? ch : 0);
        ctx.strokeStyle = css('--ink-3'); ctx.lineWidth = 1; ctx.strokeRect(x + 1, y + 1, cw - 2, ch - 2);
        font(ctx, 12, true); ctx.textAlign = 'center';
        ctx.fillStyle = css('--qu'); ctx.fillText((SIGN[i] < 0 ? '−(' : '') + num(E1[i], 3) + (SIGN[i] < 0 ? ')' : ''), x + cw / 2, y + (have ? 18 : ch / 2 + 4));
        if (have) { ctx.fillStyle = css('--ink'); ctx.fillText(num(Em[i], 3), x + cw / 2, y + 35); }
      }
      font(ctx, 11); ctx.fillStyle = css('--ink-2'); ctx.textAlign = 'center';
      var capY = phone ? fy + FR + 50 : ty + 2 * ch + 18;      // on a phone the caption and the value of S go under the fan and the table
      put(ctx, phone ? tr('S = 四格相加（a、b′ 那一格先变号）', 'S = the four cells added, the a, b′ cell reversed') : tr('S = 四格相加（a、b′ 那一格先变号）', 'S = the four cells added (the a, b′ cell with its sign reversed)'), phone ? w / 2 : tx + cw, capY, w);
      var rx = phone ? w / 2 : tx + 2 * cw + (w - tx - 2 * cw) / 2 + 10, ry = phone ? capY + 6 : ty;
      font(ctx, 17, true); ctx.fillStyle = css('--qu'); ctx.textAlign = 'center'; put(ctx, 'S = ' + num(S1, 3), rx, ry + 26, w);
      font(ctx, 11); ctx.fillStyle = css('--ink-2');
      put(ctx, Math.abs(S1) > 2 + 1e-9 ? tr('超过了局域界限 2', 'beyond the local bound of 2') : tr('没有超过局域界限 2', 'not beyond the local bound of 2'), rx, ry + 48, w);
      if (have) { font(ctx, 13, true); ctx.fillStyle = css('--ink'); put(ctx, tr('测到 ', 'measured ') + num(Sm, 3) + ' ± ' + fmt(sig, 3), rx, ry + 74, w); }
      // the gauge for S
      var gx0 = 26, gx1 = w - 26, gy = h - 40, GX = function (q) { return gx0 + (q + 4) / 8 * (gx1 - gx0); };
      ctx.fillStyle = css('--ink-3'); ctx.globalAlpha = 0.22; ctx.fillRect(GX(-2), gy - 11, GX(2) - GX(-2), 22); ctx.globalAlpha = 1;
      ctx.strokeStyle = css('--ink-3'); ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(gx0, gy); ctx.lineTo(gx1, gy); ctx.stroke();
      font(ctx, 11, true); ctx.fillStyle = css('--ink-2'); ctx.textAlign = 'center';
      [-4, -2, 0, 2, 4].forEach(function (q) { ctx.beginPath(); ctx.moveTo(GX(q), gy - 4); ctx.lineTo(GX(q), gy + 4); ctx.stroke(); put(ctx, num(q, 0), GX(q), gy + 26, w); });
      ctx.strokeStyle = css('--qu'); ctx.setLineDash([3, 3]); [-R2, R2].forEach(function (q) { ctx.beginPath(); ctx.moveTo(GX(q), gy - 15); ctx.lineTo(GX(q), gy + 15); ctx.stroke(); }); ctx.setLineDash([]);
      ctx.fillStyle = css('--qu'); put(ctx, '−2√2', GX(-R2), gy - 21, w); put(ctx, '+2√2', GX(R2), gy - 21, w);
      font(ctx, 11); ctx.fillStyle = css('--ink-2');
      put(ctx, phone ? tr('局域：|S| ≤ 2', 'local: |S| ≤ 2') : tr('局域隐变量：|S| ≤ 2', 'local hidden variables: |S| ≤ 2'), GX(0), gy - 21, w);
      ctx.fillStyle = css('--qu'); ctx.beginPath(); ctx.arc(GX(S1), gy, 6, 0, 7); ctx.fill();
      if (have) {
        ctx.strokeStyle = css('--ink'); ctx.lineWidth = 1.6; ctx.beginPath(); ctx.moveTo(GX(Sm - sig), gy + 9); ctx.lineTo(GX(Sm + sig), gy + 9); ctx.moveTo(GX(Sm - sig), gy + 5); ctx.lineTo(GX(Sm - sig), gy + 13); ctx.moveTo(GX(Sm + sig), gy + 5); ctx.lineTo(GX(Sm + sig), gy + 13); ctx.stroke();
        ctx.fillStyle = css('--surface'); ctx.beginPath(); ctx.arc(GX(Sm), gy + 9, 3.6, 0, 7); ctx.fill(); ctx.stroke();
      }
      cv.cv.setAttribute('aria-label', tr('CHSH 检验：S = ', 'CHSH test: S = ') + num(S1, 3));
      var nsd = have && sig > 0 ? (Math.abs(Sm) - 2) / sig : 0;
      setRead(out, [
        tr('夹角：(a, b) = ', 'Angles: (a, b) = ') + fmt(fold180(A[0][1] - A[0][0]), 0) + '° · (a, b′) = ' + fmt(fold180(A[1][1] - A[1][0]), 0) + '° · (a′, b) = ' + fmt(fold180(A[2][1] - A[2][0]), 0) + '° · (a′, b′) = ' + fmt(fold180(A[3][1] - A[3][0]), 0) + '°',
        tr('理想的源：E = ', 'Ideal source: E = ') + E0.map(function (e) { return num(e, 4); }).join(', ') + ' · S = ' + num(S0, 4),
        tr('算上 v 和 η：S = v·η²·S₀ − 2(1 − η)² = ', 'With v and η: S = v·η²·S₀ − 2(1 − η)² = ') + num(S1, 4) + (Math.abs(S1) > 2 + 1e-9 ? tr(' · |S| 超过 2', ' · |S| exceeds 2') : tr(' · |S| 没有超过 2', ' · |S| does not exceed 2')),
        tr('CHSH 游戏赢的概率 1/2 + |S|/8 = ', 'Chance of winning the CHSH game, 1/2 + |S|/8 = ') + fmt(0.5 + Math.abs(S1) / 8, 4),
        have ? tr('测到的 E = ', 'Measured E = ') + Em.map(function (e) { return num(e, 3); }).join(', ') + tr('（每种组合 ', ' (') + C[0][0] + tr(' 对）', ' pairs per combination)') : tr('点「每种组合送 1000 对」看计数', 'Press “Send 1000 pairs per combination” to see counts'),
        have ? tr('测到的 S = ', 'Measured S = ') + num(Sm, 3) + ' ± ' + fmt(sig, 3) + (nsd >= 2 ? tr(' · 高出界限 ', ' · above the bound by ') + fmt(nsd, 1) + tr(' 个标准差', ' standard deviations') : nsd > 0 ? tr(' · 只高出界限 ', ' · only ') + fmt(nsd, 1) + tr(' 个标准差，可能只是涨落', ' standard deviations above the bound, which may be a fluctuation') : tr(' · 没有超过 2', ' · not beyond 2')) : ''
      ].filter(function (x) { return x; }));
    }
    function changed() { C = [[0, 0], [0, 0], [0, 0], [0, 0]]; draw(); }
    [sa.input, sa2.input, sb.input, sb2.input, sv.input, se.input].forEach(function (i) { i.addEventListener('input', changed); });
    src.addEventListener('change', changed); clr.addEventListener('click', changed);
    send.addEventListener('click', function () {
      var A = angs(), v = sv.v, eta = se.v;
      for (var i = 0; i < 4; i++) for (var k = 0; k < 1000; k++) {
        var r = eprPair(src.value, A[i][0], A[i][1]);
        if (Math.random() >= v) { r[0] = Math.random() < 0.5 ? 1 : -1; r[1] = Math.random() < 0.5 ? 1 : -1; }   // noise: both results random
        if (Math.random() >= eta) r[0] = 1;                                                                       // Alice's detector stayed silent: written down as +1
        if (Math.random() >= eta) r[1] = -1;                                                                      // Bob's detector stayed silent: written down as −1
        C[i][0]++; C[i][1] += r[0] * r[1];
      }
      draw();
    });
    lifecycle(box, cv, draw);
  }

  function mermin(box) {
    var cv = makeCanvas(box, 0.27, 250, 396), ctx = cv.ctx;
    var row = el('div', { class: 'qsim-row' }); box.appendChild(row);
    var src = select(row, '源', 'Source', [{ value: 'q', zh: '量子（单态）', en: 'quantum (singlet)' }, { value: 'c', zh: '指令卡', en: 'instruction cards' }], 'q');
    var dsel = select(row, '三个方向', 'The three directions', [{ value: '120', label: '0°, 120°, 240°' }, { value: '60', label: '0°, 60°, 120°' }], '120');
    var sq = slider(row, '指令卡：三个答案全相同的卡片占 q', 'Cards: share q with all three answers alike', 0, 1, 0.05, 0);
    var row2 = el('div', { class: 'qsim-row' }); box.appendChild(row2);
    var send = button(row2, '送 900 对', 'Send 900 pairs');
    var clr = button(row2, '清零', 'Reset the counts');
    var out = readout(box);
    var G = [];                                   // per (i, j): pairs sent, pairs with opposite results
    var MIXED = [[1, 1, -1], [1, -1, 1], [-1, 1, 1], [-1, -1, 1], [-1, 1, -1], [1, -1, -1]];

    function reset() { G = []; for (var k = 0; k < 9; k++) G.push([0, 0]); }
    function dirs() { var d = Number(dsel.value); return [0, d, 2 * d]; }
    function popp(i, j) {                          // probability of opposite results for Alice's direction i and Bob's j
      if (src.value === 'q') { var d = dirs(); return Math.pow(Math.cos((d[j] - d[i]) * D2R / 2), 2); }
      return i === j ? 1 : sq.v + (1 - sq.v) / 3;
    }
    function draw() {
      var w = cv.size.w, h = cv.size.h, phone = w < PHONE, d = dirs(), i, j, k;
      var same = 0, diff = 0, nS = 0, oS = 0, nD = 0, oD = 0;
      for (i = 0; i < 3; i++) for (j = 0; j < 3; j++) { k = 3 * i + j; if (i === j) { same += popp(i, j) / 3; nS += G[k][0]; oS += G[k][1]; } else { diff += popp(i, j) / 6; nD += G[k][0]; oD += G[k][1]; } }
      var fD = nD ? oD / nD : 0, eD = nD ? Math.sqrt(fD * (1 - fD) / nD) : 0;
      sq.out.textContent = fmt(sq.v, 2);
      ctx.clearRect(0, 0, w, h);
      // the 3 × 3 grid
      var lw = phone ? w : w * 0.5, cw = Math.min(86, (lw - 96) / 3), ch = phone ? 46 : Math.min(52, (h - 110) / 3), tx = Math.max(84, lw / 2 - cw * 1.5 + 30), ty = 62;
      font(ctx, 11); ctx.fillStyle = css('--ink-2'); ctx.textAlign = 'left';
      put(ctx, tr('每一格：结果相反的概率（上）和测到的比例（下）', 'Each cell: probability of opposite results (top), share measured (below)'), 8, 16, w);
      ctx.textAlign = 'center'; put(ctx, tr('Bob 的方向', 'Bob’s direction'), tx + cw * 1.5, ty - 26, w);
      font(ctx, 11, true);
      for (j = 0; j < 3; j++) put(ctx, d[j] + '°', tx + cw * (j + 0.5), ty - 8, w);
      ctx.textAlign = 'right';
      for (i = 0; i < 3; i++) put(ctx, d[i] + '°', tx - 8, ty + ch * (i + 0.5) + 4, w);
      font(ctx, 11); put(ctx, 'Alice', tx - 44, ty + ch * 1.5 + 4, w);
      for (i = 0; i < 3; i++) for (j = 0; j < 3; j++) {
        k = 3 * i + j; var x = tx + j * cw, y = ty + i * ch, p = popp(i, j);
        ctx.fillStyle = css('--qu'); ctx.globalAlpha = 0.55 * p; ctx.fillRect(x + 1, y + 1, cw - 2, ch - 2); ctx.globalAlpha = 1;
        ctx.strokeStyle = css('--ink-3'); ctx.lineWidth = 1; ctx.strokeRect(x + 1, y + 1, cw - 2, ch - 2);
        font(ctx, 12, true); ctx.fillStyle = css('--ink'); ctx.textAlign = 'center';
        ctx.fillText(fmt(p, 3), x + cw / 2, y + (G[k][0] ? ch / 2 - 3 : ch / 2 + 4));
        if (G[k][0]) { font(ctx, 11, true); ctx.fillStyle = css('--ink-2'); ctx.fillText(G[k][1] + '/' + G[k][0], x + cw / 2, y + ch / 2 + 13); }
      }
      // the two bars
      var bx0 = phone ? 22 : lw + 40, bx1 = w - 24, by = phone ? ty + 3 * ch + 62 : 92, bh = 20, gap = phone ? 70 : 84;
      var BX = function (q) { return bx0 + q * (bx1 - bx0); };
      font(ctx, 11); ctx.fillStyle = css('--ink-2'); ctx.textAlign = 'left';
      put(ctx, tr('结果相反的比例：色条是理论，圆点是测到的', 'Share of opposite results: bar = theory, dot = measured'), bx0, by - 40, w);
      [[tr('两边方向相同', 'Same direction on both sides'), same, nS ? oS / nS : -1, 0], [tr('两边方向不同', 'Different directions'), diff, nD ? fD : -1, eD]].forEach(function (b, m) {
        var y = by + m * gap;
        font(ctx, 11); ctx.fillStyle = css('--ink-2'); ctx.textAlign = 'left'; put(ctx, b[0] + ': ' + fmt(b[1], 4), bx0, y - 8, w);
        ctx.strokeStyle = css('--ink-3'); ctx.lineWidth = 1; ctx.strokeRect(bx0, y, bx1 - bx0, bh);
        ctx.fillStyle = css('--qu'); ctx.globalAlpha = 0.6; ctx.fillRect(bx0, y, BX(b[1]) - bx0, bh); ctx.globalAlpha = 1;
        if (m === 1) {
          ctx.strokeStyle = css('--ink'); ctx.lineWidth = 1.6; ctx.setLineDash([4, 3]); ctx.beginPath(); ctx.moveTo(BX(1 / 3), y - 2); ctx.lineTo(BX(1 / 3), y + bh + 6); ctx.stroke(); ctx.setLineDash([]);
          font(ctx, 11); ctx.fillStyle = css('--ink'); ctx.textAlign = 'left'; put(ctx, tr('指令卡至少 1/3', 'cards: at least 1/3'), BX(1 / 3) + 6, y + bh + 17, w);
        }
        if (b[2] >= 0) {
          ctx.strokeStyle = css('--ink'); ctx.lineWidth = 1.6;
          if (b[3]) { ctx.beginPath(); ctx.moveTo(BX(b[2] - b[3]), y + bh / 2); ctx.lineTo(BX(b[2] + b[3]), y + bh / 2); ctx.stroke(); }
          ctx.fillStyle = css('--surface'); ctx.beginPath(); ctx.arc(BX(b[2]), y + bh / 2, 4.5, 0, 7); ctx.fill(); ctx.stroke();
        }
      });
      font(ctx, 11, true); ctx.fillStyle = css('--ink-2'); ctx.textAlign = 'center';
      put(ctx, '0', BX(0), by + gap + bh + 17, w); put(ctx, '1', BX(1), by + gap + bh + 17, w);
      cv.cv.setAttribute('aria-label', tr('三个方向的 Bell 检验：方向不同时相反的概率 ', 'Bell test with three directions: probability of opposite results for different directions ') + fmt(diff, 4));
      var zD = nD && eD > 0 ? (1 / 3 - fD) / eD : 0;
      setRead(out, [
        tr('所选的源：方向相同时相反的概率 = ', 'The chosen source: probability of opposite results, same direction = ') + fmt(same, 4) + tr(' · 方向不同时 = ', ' · different directions = ') + fmt(diff, 4) + tr(' · 九种组合平均 = ', ' · mean of the nine combinations = ') + fmt((3 * same + 6 * diff) / 9, 4),
        tr('任何指令卡：方向不同时 ≥ 1/3 = 0.3333，九种组合平均 ≥ 5/9 = 0.5556', 'Any instruction cards: at least 1/3 = 0.3333 for different directions, at least 5/9 = 0.5556 over the nine combinations'),
        nS + nD ? tr('方向相同的 ', 'Same direction: ') + nS + tr(' 对里相反 ', ' pairs, opposite in ') + oS + tr(' 对 · 方向不同的 ', ' · different directions: ') + nD + tr(' 对里相反 ', ' pairs, opposite in ') + oD + tr(' 对', '') : tr('点「送 900 对」：每一对两边各自随机选一个方向', 'Press “Send 900 pairs”: for each pair either side picks a direction at random'),
        nD ? tr('方向不同时测到的比例 = ', 'Share measured for different directions = ') + fmt(fD, 4) + ' ± ' + fmt(eD, 4) + (zD >= 2 ? tr(' · 比指令卡的下限 1/3 低 ', ' · below the least that cards can give, 1/3, by ') + fmt(zD, 1) + tr(' 个标准差', ' standard deviations') : tr(' · 没有明显低于 1/3', ' · not clearly below 1/3')) : ''
      ].filter(function (x) { return x; }));
    }
    function changed() { reset(); draw(); }
    sq.input.addEventListener('input', changed); src.addEventListener('change', changed); dsel.addEventListener('change', changed); clr.addEventListener('click', changed);
    send.addEventListener('click', function () {
      var d = dirs();
      for (var n = 0; n < 900; n++) {
        var i = Math.floor(Math.random() * 3), j = Math.floor(Math.random() * 3), opp;
        if (src.value === 'q') opp = Math.random() < Math.pow(Math.cos((d[j] - d[i]) * D2R / 2), 2);
        else { var card = Math.random() < sq.v ? [1, 1, 1] : MIXED[Math.floor(Math.random() * 6)]; opp = card[i] === card[j]; }   // particle 2 answers −card[j]
        G[3 * i + j][0]++; if (opp) G[3 * i + j][1]++;
      }
      draw();
    });
    reset();
    lifecycle(box, cv, draw);
  }

  var SIMS = { blackbody: blackbody, photoelectric: photoelectric, hydrogen: hydrogen, doubleslit: doubleslit, matterwave: matterwave, orbitwave: orbitwave, phasor: phasor, euler: euler, eigen2: eigen2, boxstates: boxstates, packet: packet, tunnel: tunnel, orbital: orbital, sgseries: sgseries, shells: shells, bloch: bloch, precess: precess, whichway: whichway, eprcorr: eprcorr, chsh: chsh, mermin: mermin };
  function init() {
    document.querySelectorAll('.qsim[data-sim]').forEach(function (box) {
      var f = SIMS[box.dataset.sim];
      if (f && !box.dataset.ready) { box.dataset.ready = '1'; f(box); }
    });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
  window.LGQ = { planck: planck, rayleighJeans: rayleighJeans, waveRGB: waveRGB, En: En, HC_EV_NM: HC_EV_NM };
})();
