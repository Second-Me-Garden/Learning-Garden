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

  /* ---------------------------------------------------------------------------------------
   * 22. From one well to a band. N square wells (0.5 nm wide, 12 eV deep) in a row with barriers g wide and hard
   *     walls 0.6 nm beyond the outer wells: the potential and the grid (0.005 nm) of Lab A of Phase 7, so the
   *     numbers agree with the lab. On the grid H = −(ħ²/2m)·d²/dx² + V is a symmetric tridiagonal matrix; its
   *     eigenvalues are found by bisection on the Sturm count (the number of negative pivots of H − E) and one
   *     eigenvector by inverse iteration. The tight-binding figures in the readout take A from the splitting of
   *     two wells with the same barrier: E = E0 − 2A·cos(kb), band width → 4A (Feynman Lectures III, ch. 13).
   * ------------------------------------------------------------------------------------- */
  var BW = { W: 0.5, U0: 12, M: 0.6, D: 0.005, NMAX: 12 };
  var BW_KIN = HBAR * HBAR / (2 * M_E * Math.pow(BW.D * 1e-9, 2)) / EV;          // eV: ħ²/(2m·D²)
  function bwPot(N, g) {
    var total = 2 * BW.M + N * BW.W + (N - 1) * g, n = Math.round(total / BW.D) - 1, V = new Float64Array(n), i, j;
    for (i = 0; i < n; i++) {
      var x = BW.D * (i + 1), u = BW.U0;
      for (j = 0; j < N; j++) { var left = BW.M + j * (BW.W + g); if (x > left - 1e-9 && x < left + BW.W + 1e-9) { u = 0; break; } }
      V[i] = u;
    }
    return { V: V, total: total };
  }
  function bwCount(V, E) {                        // how many eigenvalues lie below E
    var c = 0, q = 1, t2 = BW_KIN * BW_KIN, i;
    for (i = 0; i < V.length; i++) {
      q = 2 * BW_KIN + V[i] - E - (i ? t2 / q : 0);
      if (q === 0) q = 1e-300;
      if (q < 0) c++;
    }
    return c;
  }
  function bwLevels(V, k) {                       // the lowest k eigenvalues, eV
    var out = [], j, it;
    for (j = 0; j < k; j++) {
      var lo = j ? out[j - 1] : 0, hi = BW.U0;
      for (it = 0; it < 44; it++) { var mid = (lo + hi) / 2; if (bwCount(V, mid) > j) hi = mid; else lo = mid; }
      out.push((lo + hi) / 2);
    }
    return out;
  }
  function bwVec(V, E) {                          // the eigenvector for the eigenvalue E, largest value ±1
    var n = V.length, y = new Float64Array(n), cp = new Float64Array(n), i, pass, s = E + 1e-7;
    for (i = 0; i < n; i++) y[i] = 1 + 0.3 * Math.sin(i * 0.7);
    for (pass = 0; pass < 3; pass++) {            // solve (H − s)·y_new = y by the Thomas algorithm
      var b = 2 * BW_KIN + V[0] - s; cp[0] = -BW_KIN / b; y[0] = y[0] / b;
      for (i = 1; i < n; i++) {
        var den = 2 * BW_KIN + V[i] - s + BW_KIN * cp[i - 1];
        if (den === 0) den = 1e-300;
        cp[i] = -BW_KIN / den; y[i] = (y[i] + BW_KIN * y[i - 1]) / den;
      }
      for (i = n - 2; i >= 0; i--) y[i] -= cp[i] * y[i + 1];
      var mx = 0; for (i = 0; i < n; i++) mx = Math.max(mx, Math.abs(y[i]));
      for (i = 0; i < n; i++) y[i] /= mx;
    }
    return y;
  }
  function bands(box) {
    var cv = makeCanvas(box, 0.5, 340, 640), ctx = cv.ctx;
    var row = el('div', { class: 'qsim-row' }); box.appendChild(row);
    var sN = slider(row, '阱的个数 N', 'Number of wells N', 1, BW.NMAX, 1, 5);
    var sG = slider(row, '势垒宽度 g（nm）', 'Barrier width g (nm)', 0.05, 0.4, 0.01, 0.15);
    var sK = slider(row, '画哪个能级的波函数（从最低的数起）', 'Wave function of which level (counted from the lowest)', 1, 10, 1, 1);
    var out = readout(box);
    var cache = {};
    function all(g) {
      var key = g.toFixed(2), n;
      if (!cache[key]) { var a = [null]; for (n = 1; n <= BW.NMAX; n++) a.push(bwLevels(bwPot(n, g).V, 2 * n)); cache[key] = a; }
      return cache[key];
    }
    function draw() {
      var w = cv.size.w, h = cv.size.h, phone = w < PHONE, N = sN.v, g = sG.v, L = all(g), E = L[N], i, n;
      sK.input.max = String(2 * N); if (sK.v > 2 * N) sK.input.value = String(2 * N);
      var k = sK.v - 1, pot = bwPot(N, g), V = pot.V, psi = bwVec(V, E[k]);
      var q0 = Math.round((BW.M + BW.W / 4) / BW.D) - 1;
      if (psi[q0] < 0) for (i = 0; i < psi.length; i++) psi[i] = -psi[i];        // the first well starts positive
      var flips = 0, prev = 0;
      for (n = 0; n < N; n++) { var sg = psi[Math.round((BW.M + n * (BW.W + g) + BW.W / 4) / BW.D) - 1] < 0 ? -1 : 1; if (n && sg !== prev) flips++; prev = sg; }
      sN.out.textContent = String(N); sG.out.textContent = fmt(g, 2); sK.out.textContent = String(k + 1);
      ctx.clearRect(0, 0, w, h);
      // left: the wells, the levels and one wave function
      var pw = phone ? w : w * 0.54, x0 = 34, x1 = pw - 14, a0 = 42, a1 = phone ? 250 : h - 36, ETOP = 5;
      var X = function (x) { return x0 + x / pot.total * (x1 - x0); }, EY = function (e) { return a1 - e / ETOP * (a1 - a0 - 12); };
      font(ctx, 11); ctx.fillStyle = css('--ink-2'); ctx.textAlign = 'left';
      put(ctx, phone ? tr('势阱、能级和一个波函数', 'The wells, the levels and one wave function') : tr('势阱（灰色是势垒）、能级和选中能级的波函数', 'The wells (barriers in grey), the levels and the wave function of the chosen level'), 8, 16, w);
      ctx.fillStyle = css('--ink-3'); ctx.globalAlpha = 0.2;
      var edges = [0], j;
      for (j = 0; j < N; j++) { var lf = BW.M + j * (BW.W + g); edges.push(lf, lf + BW.W); }
      edges.push(pot.total);
      for (j = 0; j < edges.length; j += 2) ctx.fillRect(X(edges[j]), a0, X(edges[j + 1]) - X(edges[j]), a1 - a0);
      ctx.globalAlpha = 1;
      ctx.strokeStyle = css('--ink-2'); ctx.lineWidth = 1.6; ctx.beginPath(); ctx.moveTo(X(0), a0);
      for (j = 1; j < edges.length - 1; j += 2) { ctx.lineTo(X(edges[j]), a0); ctx.lineTo(X(edges[j]), a1); ctx.lineTo(X(edges[j + 1]), a1); ctx.lineTo(X(edges[j + 1]), a0); }
      ctx.lineTo(X(pot.total), a0); ctx.stroke();
      ctx.fillStyle = css('--ink-2'); ctx.textAlign = 'right';
      [0, 1, 2, 3, 4, 5].forEach(function (e) { ctx.fillText(String(e), x0 - 5, EY(e) + 4); });
      ctx.textAlign = 'left'; put(ctx, 'eV', 3, a0 - 6, w);
      ctx.textAlign = 'right'; put(ctx, tr('阱外是 12 eV（画不下）', '12 eV outside the wells (off the top)'), x1, a0 - 6, w);
      var xa = X(BW.M), xb = X(pot.total - BW.M);
      E.forEach(function (e, idx) {
        ctx.strokeStyle = idx < N ? css('--qu') : css('--ink-2'); ctx.lineWidth = idx === k ? 2 : 1; ctx.globalAlpha = idx === k ? 1 : 0.55;
        ctx.beginPath(); ctx.moveTo(xa, EY(e)); ctx.lineTo(xb, EY(e)); ctx.stroke();
      });
      ctx.globalAlpha = 1;
      var amp = phone ? 15 : 19;
      ctx.strokeStyle = css('--ink'); ctx.lineWidth = 1.5; ctx.beginPath();
      for (i = 0; i < psi.length; i++) { var yy = EY(E[k]) - amp * psi[i]; if (i) ctx.lineTo(X(BW.D * (i + 1)), yy); else ctx.moveTo(X(BW.D * (i + 1)), yy); }
      ctx.stroke();
      ctx.fillStyle = css('--ink-2'); ctx.textAlign = 'center';
      for (n = 0; n <= Math.floor(pot.total); n += (pot.total > 5 ? 2 : 1)) { ctx.fillRect(X(n) - 0.5, a1, 1, 4); ctx.fillText(String(n), X(n), a1 + 16); }
      ctx.textAlign = 'right'; put(ctx, 'x (nm)', x1, a1 + 30, w);
      // right: the levels of both bands for every N, each band on its own scale
      var gx0 = (phone ? 0 : pw) + 52, gx1 = w - 12, top = phone ? a1 + 70 : 42, bot = h - 36, mid = (top + bot) / 2;
      var e2 = (L[2][0] + L[2][1]) / 2, A1 = (L[2][1] - L[2][0]) / 2, e2b = (L[2][2] + L[2][3]) / 2, A2 = (L[2][3] - L[2][2]) / 2;
      var GX = function (m) { return gx0 + (m - 0.5) / BW.NMAX * (gx1 - gx0); }, hw = Math.min(11, (gx1 - gx0) / BW.NMAX * 0.36);
      function strip(y1, y0, band, c0, c1, title) {
        var lo = Infinity, hi = -Infinity, m, t;
        for (m = 1; m <= BW.NMAX; m++) for (t = 0; t < m; t++) { var v = L[m][band * m + t]; lo = Math.min(lo, v); hi = Math.max(hi, v); }
        lo = Math.min(lo, c0); hi = Math.max(hi, c1);
        var pad = (hi - lo) * 0.12 + 1e-4; lo -= pad; hi += pad;
        var Y = function (v) { return y0 - (v - lo) / (hi - lo) * (y0 - y1); };
        axes(ctx, gx0, y0, gx1, y1);
        font(ctx, 11); ctx.fillStyle = css('--ink-2'); ctx.textAlign = 'left'; put(ctx, title, gx0 - 44, y1 - 9, w);
        ctx.textAlign = 'right'; ctx.fillText(fmt(c0, 2), gx0 - 5, Y(c0) + 4); ctx.fillText(fmt(c1, 2), gx0 - 5, Y(c1) + 4);
        ctx.strokeStyle = css('--ink-3'); ctx.lineWidth = 1; ctx.setLineDash([4, 4]); ctx.beginPath();
        ctx.moveTo(gx0, Y(c0)); ctx.lineTo(gx1, Y(c0)); ctx.moveTo(gx0, Y(c1)); ctx.lineTo(gx1, Y(c1)); ctx.stroke(); ctx.setLineDash([]);
        for (m = 1; m <= BW.NMAX; m++) {
          ctx.strokeStyle = m === N ? css('--qu') : css('--ink-2'); ctx.lineWidth = m === N ? 1.8 : 1; ctx.globalAlpha = m === N ? 1 : 0.6;
          ctx.beginPath();
          for (t = 0; t < m; t++) { var yv = Y(L[m][band * m + t]); ctx.moveTo(GX(m) - hw, yv); ctx.lineTo(GX(m) + hw, yv); }
          ctx.stroke();
        }
        ctx.globalAlpha = 1;
        if (k >= band * N && k < (band + 1) * N) { ctx.fillStyle = css('--ink'); ctx.beginPath(); ctx.arc(GX(N), Y(E[k]), 3.6, 0, 7); ctx.fill(); }
      }
      strip(top, mid - 22, 1, e2b - 2 * A2, e2b + 2 * A2, phone ? tr('第二条带（eV）；虚线是 E0 ± 2A', 'Second band (eV); dashed: E0 ± 2A') : tr('第二条带的能级（eV）；虚线是 E0 ± 2A', 'Levels of the second band (eV); dashed: E0 ± 2A'));
      strip(mid + 22, bot, 0, e2 - 2 * A1, e2 + 2 * A1, phone ? tr('第一条带（eV）；虚线是 E0 ± 2A', 'First band (eV); dashed: E0 ± 2A') : tr('第一条带的能级（eV）；虚线是 E0 ± 2A', 'Levels of the first band (eV); dashed: E0 ± 2A'));
      font(ctx, 11); ctx.fillStyle = css('--ink-2'); ctx.textAlign = 'center';
      [1, 2, 4, 6, 8, 10, 12].forEach(function (m) { ctx.fillText(String(m), GX(m), bot + 15); });
      ctx.textAlign = 'right'; put(ctx, 'N', gx1, bot + 30, w);
      cv.cv.setAttribute('aria-label', tr('从一个阱到能带：', 'From one well to a band: ') + N + tr(' 个阱，势垒宽 ', ' wells, barriers ') + fmt(g, 2) + ' nm');
      var b1 = E[N - 1] - E[0], b2 = E[2 * N - 1] - E[N], inB = k < N ? 0 : 1;
      setRead(out, [
        tr('第一条带：', 'First band: ') + N + tr(' 个能级，', N === 1 ? ' level, ' : ' levels, ') + fmt(E[0], 4) + tr(' 到 ', ' to ') + fmt(E[N - 1], 4) + tr(' eV，宽 ', ' eV, width ') + fmt(b1, 4) + ' eV',
        tr('第二条带：', 'Second band: ') + fmt(E[N], 4) + tr(' 到 ', ' to ') + fmt(E[2 * N - 1], 4) + tr(' eV，宽 ', ' eV, width ') + fmt(b2, 4) + tr(' eV · 两条带之间的空隙 ', ' eV · space between the bands ') + fmt(E[N] - E[N - 1], 4) + ' eV',
        tr('同样的势垒、两个阱时的分裂：2A₁ = ', 'Splitting for two wells with this barrier: 2A₁ = ') + fmt(2 * A1, 4) + ' eV, 2|A₂| = ' + fmt(2 * A2, 4) + tr(' eV → 带宽的极限 4A₁ = ', ' eV → limit of the band width 4A₁ = ') + fmt(4 * A1, 4) + ' eV, 4|A₂| = ' + fmt(4 * A2, 4) + ' eV',
        tr('选中的能级：第 ', 'Chosen level: number ') + (k + 1) + tr(' 个，E = ', ', E = ') + fmt(E[k], 4) + tr(' eV，在第', ' eV, in the ') + tr(inB ? '二' : '一', inB ? 'second' : 'first') + (N === 1 ? tr('条带里（只有一个阱，带还只是一个能级）', ' band (with a single well the band is still one level)') : tr('条带里 · 从一个阱到下一个阱，波函数变号 ', ' band · from one well to the next the wave function changes sign ') + flips + tr(' 次', flips === 1 ? ' time' : ' times'))
      ]);
    }
    [sN.input, sG.input, sK.input].forEach(function (i) { i.addEventListener('input', draw); });
    lifecycle(box, cv, draw);
  }

  /* ---------------------------------------------------------------------------------------
   * 23. The threshold of a laser: two rate equations (time in units of the upper-level lifetime τ).
   *       dN/dt = R − N − β·N·q            N: atoms in the upper level; R: pumping rate
   *       dq/dt = β·N·(q + 1) − q/τc        q: photons in the one cavity mode; β: the share of spontaneous
   *                                         emission that goes into this mode; τc: photon lifetime of the cavity
   *     Gain equals loss at N_th = 1/(β·τc); R_th = N_th. In the steady state, with x = N/N_th and r = R/R_th:
   *       (1 − β)·x² − (1 + r)·x + r = 0,   q = x/(1 − x)        (the model of Lab B of Phase 7, part 4)
   *     The lower laser level is taken to empty at once, so there is no absorption. The time trace integrates
   *     the two equations from N = q = 0 with fourth-order Runge–Kutta.
   * ------------------------------------------------------------------------------------- */
  var LAS = { TC: 0.01, TEND: 12, DT: 5e-4, KEEP: 20, RMAX: 4 };
  function lasSteady(r, beta) {
    if (r <= 0) return [0, 0];
    var x = ((1 + r) - Math.sqrt((1 + r) * (1 + r) - 4 * (1 - beta) * r)) / (2 * (1 - beta));
    return [x, x / (1 - x)];
  }
  function lasTrace(r, beta) {
    var Nth = 1 / (beta * LAS.TC), R = r * Nth, N = 0, q = 0, steps = Math.round(LAS.TEND / LAS.DT), tn = [0], tq = [0], i, dt = LAS.DT;
    function fN(n, p) { return R - n - beta * n * p; }
    function fQ(n, p) { return beta * n * (p + 1) - p / LAS.TC; }
    for (i = 1; i <= steps; i++) {
      var a1 = fN(N, q), b1 = fQ(N, q), a2 = fN(N + dt / 2 * a1, q + dt / 2 * b1), b2 = fQ(N + dt / 2 * a1, q + dt / 2 * b1);
      var a3 = fN(N + dt / 2 * a2, q + dt / 2 * b2), b3 = fQ(N + dt / 2 * a2, q + dt / 2 * b2), a4 = fN(N + dt * a3, q + dt * b3), b4 = fQ(N + dt * a3, q + dt * b3);
      N += dt / 6 * (a1 + 2 * a2 + 2 * a3 + a4); q += dt / 6 * (b1 + 2 * b2 + 2 * b3 + b4);
      if (i % LAS.KEEP === 0) { tn.push(N / Nth); tq.push(q); }
    }
    var pk = 0; for (i = 1; i < tq.length; i++) if (tq[i] > tq[pk]) pk = i;
    return { n: tn, q: tq, peak: tq[pk], tpeak: pk * LAS.KEEP * dt };
  }
  function laser(box) {
    var cv = makeCanvas(box, 0.5, 340, 660), ctx = cv.ctx;
    var row = el('div', { class: 'qsim-row' }); box.appendChild(row);
    var sR = slider(row, '泵浦 R/R_th', 'Pumping R/R_th', 0, LAS.RMAX, 0.01, 0.5);
    var sB = select(row, '落进这个模式的自发发射比例 β', 'Share of spontaneous emission into the mode, β', [
      { value: '2', label: '10⁻²' }, { value: '3', label: '10⁻³' }, { value: '4', label: '10⁻⁴' }], '4');
    sB.style.minWidth = '5.2em';
    var row2 = el('div', { class: 'qsim-row' }); box.appendChild(row2);
    var play = button(row2, '▶ 从头开泵', '▶ Switch the pump on from zero');
    var out = readout(box);
    var S = { t: LAS.TEND, playing: false, ph: 0, key: '', tr: null };
    function trace(r, beta) { var key = r + '|' + beta; if (S.key !== key) { S.tr = lasTrace(r, beta); S.key = key; } return S.tr; }
    function showQ(q) { return q < 1000 ? fmt(q, q < 10 ? 4 : 2) : sci10(q, 4); }
    function draw() {
      var w = cv.size.w, h = cv.size.h, phone = w < PHONE, r = sR.v, beta = Math.pow(10, -Number(sB.value)), Nth = 1 / (beta * LAS.TC), st = lasSteady(r, beta), T = trace(r, beta), i;
      sR.out.textContent = fmt(r, 2);
      var ix = Math.min(T.q.length - 1, S.t / (LAS.DT * LAS.KEEP)), i0 = Math.floor(ix), i1 = Math.min(T.q.length - 1, i0 + 1), fr = ix - i0;
      var nNow = T.n[i0] + (T.n[i1] - T.n[i0]) * fr, qNow = T.q[i0] + (T.q[i1] - T.q[i0]) * fr;
      var qTop = Math.max(2, Math.ceil(Math.log10(Math.max(lasSteady(LAS.RMAX, beta)[1], T.peak)) + 0.15)), LQ = function (q) { return Math.max(-1, Math.log10(Math.max(q, 1e-9))); };
      var glow = Math.max(0, Math.min(1, (LQ(qNow) + 0.3) / (qTop + 0.3)));
      ctx.clearRect(0, 0, w, h);
      // the cavity
      var pw = phone ? w : w * 0.5, cx0 = 26, cx1 = pw - 62, cyT = 44, cyB = 104, cym = (cyT + cyB) / 2;
      font(ctx, 11); ctx.fillStyle = css('--ink-2'); ctx.textAlign = 'left';
      put(ctx, phone ? tr('谐振腔：箭头是泵浦，圆点是上能级的原子', 'The cavity: arrows pump, dots are excited atoms') : tr('谐振腔：上面是泵浦，圆点是上能级的原子，右边漏出的是光束', 'The cavity: pumping from above, dots are atoms in the upper level, the beam leaks out on the right'), 8, 16, phone ? w : pw);
      ctx.fillStyle = css('--ink-3'); ctx.globalAlpha = 0.16; ctx.fillRect(cx0 + 16, cyT, cx1 - cx0 - 32, cyB - cyT); ctx.globalAlpha = 1;
      ctx.fillStyle = css('--qu'); ctx.globalAlpha = 0.08 + 0.5 * glow; ctx.fillRect(cx0 + 4, cym - 9, cx1 - cx0 - 8, 18); ctx.globalAlpha = 1;
      if (glow > 0.25) {
        ctx.strokeStyle = css('--qu'); ctx.lineWidth = 1.2; ctx.globalAlpha = glow; ctx.beginPath();
        for (i = cx0 + 4; i <= cx1 - 4; i += 2) { var yw = cym + 6 * glow * Math.sin((i - cx0) * 0.22) * Math.cos(S.ph); if (i === cx0 + 4) ctx.moveTo(i, yw); else ctx.lineTo(i, yw); }
        ctx.stroke(); ctx.globalAlpha = 1;
      }
      ctx.fillStyle = css('--ink'); ctx.fillRect(cx0, cyT - 6, 4, cyB - cyT + 12);
      ctx.globalAlpha = 0.55; ctx.fillRect(cx1 - 4, cyT - 6, 4, cyB - cyT + 12); ctx.globalAlpha = 1;
      ctx.strokeStyle = css('--qu'); ctx.lineWidth = 1 + 4 * glow; ctx.globalAlpha = 0.25 + 0.75 * glow; arrowTo(ctx, cx1 + 4, cym, pw - 12, cym, 8); ctx.globalAlpha = 1;
      var dots = Math.round(Math.min(1.6, nNow) * 26);
      ctx.fillStyle = css('--ink-2');
      for (i = 0; i < dots; i++) { var u1 = (i * 0.6180339887) % 1, u2 = (i * 0.7548776662 + 0.31) % 1; ctx.beginPath(); ctx.arc(cx0 + 24 + u1 * (cx1 - cx0 - 48), (u2 < 0.5 ? cyT + 6 + u2 * 2 * (cym - 16 - cyT) : cym + 13 + (u2 - 0.5) * 2 * (cyB - 8 - cym - 13)), 2.2, 0, 7); ctx.fill(); }
      var arrows = Math.min(9, Math.round(r * 2.25));
      ctx.strokeStyle = css('--ink-2'); ctx.lineWidth = 1.2;
      for (i = 0; i < arrows; i++) { var ax = cx0 + 30 + (i + 0.5) / 9 * (cx1 - cx0 - 60); arrowTo(ctx, ax, cyT - 18, ax, cyT - 3, 5); }
      // the time trace after switching on
      var tx0 = 46, tx1 = pw - 26, ty1 = cyB + 44, ty0 = phone ? 330 : h - 36;
      var TX = function (t) { return tx0 + t / LAS.TEND * (tx1 - tx0); }, TQ = function (q) { return ty0 - (LQ(q) + 1) / (qTop + 1) * (ty0 - ty1); }, TN = function (x) { return ty0 - x / 2 * (ty0 - ty1); };
      axes(ctx, tx0, ty0, tx1, ty1);
      font(ctx, 11); ctx.fillStyle = css('--ink-2'); ctx.textAlign = 'left';
      put(ctx, phone ? tr('开泵之后：q（实线，对数）和 N/N_th（虚线）', 'After switch-on: q (solid, log) and N/N_th (dashed)') : tr('开泵之后：光子数 q（实线，对数）和 N/N_th（虚线）', 'After switching on: photon number q (solid, log scale) and N/N_th (dashed)'), 8, ty1 - 12, phone ? w : pw);
      ctx.textAlign = 'right';
      for (i = 0; i <= qTop; i += (qTop > 3 ? 2 : 1)) ctx.fillText(i === 0 ? '1' : pow10(i), tx0 - 5, TQ(Math.pow(10, i)) + 4);
      ctx.textAlign = 'left'; ctx.fillText('1', tx1 + 5, TN(1) + 4); ctx.fillText('0', tx1 + 5, TN(0) + 4); ctx.fillText('2', tx1 + 5, TN(2) + 8);
      ctx.strokeStyle = css('--ink-3'); ctx.lineWidth = 1; ctx.setLineDash([2, 4]); ctx.beginPath(); ctx.moveTo(tx0, TN(1)); ctx.lineTo(tx1, TN(1)); ctx.stroke(); ctx.setLineDash([]);
      ctx.textAlign = 'center'; [0, 4, 8, 12].forEach(function (t) { ctx.fillText(String(t), TX(t), ty0 + 15); });
      ctx.textAlign = 'right'; put(ctx, 't/τ', tx1, ty0 + 30, w);
      ctx.strokeStyle = css('--ink-2'); ctx.lineWidth = 1.3; ctx.setLineDash([5, 4]); ctx.beginPath();
      for (i = 0; i < T.n.length; i++) { var yn = TN(Math.min(2, T.n[i])); if (i) ctx.lineTo(TX(i * LAS.DT * LAS.KEEP), yn); else ctx.moveTo(TX(0), yn); }
      ctx.stroke(); ctx.setLineDash([]);
      ctx.strokeStyle = css('--qu'); ctx.lineWidth = 1.8; ctx.beginPath();
      for (i = 0; i < T.q.length; i++) { var yq = TQ(T.q[i]); if (i) ctx.lineTo(TX(i * LAS.DT * LAS.KEEP), yq); else ctx.moveTo(TX(0), yq); }
      ctx.stroke();
      ctx.strokeStyle = css('--ink-3'); ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(TX(S.t), ty0); ctx.lineTo(TX(S.t), ty1); ctx.stroke();
      ctx.fillStyle = css('--qu'); ctx.beginPath(); ctx.arc(TX(S.t), TQ(qNow), 4.5, 0, 7); ctx.fill();
      // the steady state against the pumping
      var gx0 = (phone ? 0 : pw) + 50, gx1 = w - 30, gy1 = phone ? 396 : 44, gy0 = h - 36;
      var GX = function (rr) { return gx0 + rr / LAS.RMAX * (gx1 - gx0); }, GQ = function (q) { return gy0 - (LQ(q) + 1) / (qTop + 1) * (gy0 - gy1); }, GN = function (x) { return gy0 - x / 2 * (gy0 - gy1); };
      axes(ctx, gx0, gy0, gx1, gy1);
      font(ctx, 11); ctx.fillStyle = css('--ink-2'); ctx.textAlign = 'left';
      put(ctx, phone ? tr('定态：q（实线，对数）和 N/N_th（虚线）', 'Steady state: q (solid, log) and N/N_th (dashed)') : tr('定态：q（实线，对数）和 N/N_th（虚线）随泵浦的变化', 'Steady state: q (solid, log scale) and N/N_th (dashed) against the pumping'), gx0 - 42, gy1 - 12, w);
      ctx.textAlign = 'right';
      for (i = 0; i <= qTop; i++) ctx.fillText(i === 0 ? '1' : pow10(i), gx0 - 5, GQ(Math.pow(10, i)) + 4);
      ctx.textAlign = 'left'; ctx.fillText('1', gx1 + 5, GN(1) + 4); ctx.fillText('0', gx1 + 5, GN(0) + 4); ctx.fillText('2', gx1 + 5, GN(2) + 8);
      ctx.textAlign = 'center'; [0, 1, 2, 3, 4].forEach(function (rr) { ctx.fillText(String(rr), GX(rr), gy0 + 15); });
      ctx.textAlign = 'right'; put(ctx, 'R/R_th', gx1, gy0 + 30, w);
      ctx.strokeStyle = css('--ink-3'); ctx.lineWidth = 1; ctx.setLineDash([3, 4]); ctx.beginPath(); ctx.moveTo(GX(1), gy0); ctx.lineTo(GX(1), gy1); ctx.stroke(); ctx.setLineDash([]);
      ctx.fillStyle = css('--ink-2'); ctx.textAlign = 'left'; put(ctx, tr('阈值', 'threshold'), GX(1) + 5, gy0 - 8, w, true);
      ctx.strokeStyle = css('--ink-2'); ctx.lineWidth = 1.3; ctx.setLineDash([5, 4]); ctx.beginPath();
      for (i = 0; i <= 400; i++) { var rr = i / 400 * LAS.RMAX, yy = GN(lasSteady(rr, beta)[0]); if (i) ctx.lineTo(GX(rr), yy); else ctx.moveTo(GX(rr), yy); }
      ctx.stroke(); ctx.setLineDash([]);
      ctx.strokeStyle = css('--qu'); ctx.lineWidth = 2; ctx.beginPath();
      for (i = 1; i <= 400; i++) { var r2 = i / 400 * LAS.RMAX, y2 = GQ(lasSteady(r2, beta)[1]); if (i > 1) ctx.lineTo(GX(r2), y2); else ctx.moveTo(GX(r2), y2); }
      ctx.stroke();
      ctx.fillStyle = css('--ink-2'); ctx.beginPath(); ctx.arc(GX(r), GN(st[0]), 3.5, 0, 7); ctx.fill();
      ctx.fillStyle = css('--qu'); ctx.beginPath(); ctx.arc(GX(r), GQ(st[1]), 5, 0, 7); ctx.fill();
      cv.cv.setAttribute('aria-label', tr('激光的阈值：泵浦是阈值的 ', 'The threshold of a laser: pumping at ') + fmt(r, 2) + tr(' 倍，模式里的光子数 ', ' times threshold, photons in the mode ') + showQ(st[1]));
      var share = r > 0 ? st[1] / LAS.TC / (r * Nth) : 0;
      setRead(out, [
        'R/R_th = ' + fmt(r, 2) + ' · β = ' + pow10(-Number(sB.value)) + ' · τc = 0.01 τ · N_th = 1/(β·τc) = ' + pow10(Number(sB.value) + 2),
        tr('定态：N/N_th = ', 'Steady state: N/N_th = ') + fmt(st[0], 6) + ' · q = ' + showQ(st[1]),
        tr('泵浦送上来的原子里，变成这个模式里的光子的占 ', 'Share of the pumped atoms that become photons in this mode: ') + (share < 0.001 ? sci10(100 * share, 2) : fmt(100 * share, 1)) + '%',
        r === 0 ? tr('没有泵浦，上能级是空的', 'No pumping: the upper level is empty')
          : r < 0.9 ? tr('阈值以下：几乎全是自发发射，光朝四面八方去。这是一盏灯', 'Below threshold: nearly all the emission is spontaneous and goes in all directions. This is a lamp')
          : r <= 1.1 ? tr('阈值附近：q 对泵浦极其敏感；R = R_th 时 q = 1/√β = ', 'Near threshold: q is extremely sensitive to the pumping; at R = R_th, q = 1/√β = ') + fmt(1 / Math.sqrt(beta), 0)
          : tr('阈值以上：N 被钉在 N_th；q ≈ (R − R_th)·τc = ', 'Above threshold: N is clamped at N_th; q ≈ (R − R_th)·τc = ') + showQ((r - 1) * Nth * LAS.TC),
        't = ' + fmt(S.t, 2) + ' τ: N/N_th = ' + fmt(nNow, 4) + ' · q = ' + showQ(qNow) + (r > 1.1 ? tr(' · 开泵后 q 的最高峰 ', ' · highest peak of q after switching on: ') + showQ(T.peak) + tr('，在 t = ', ' at t = ') + fmt(T.tpeak, 2) + ' τ' : '')
      ]);
    }
    function tick(dt) { S.ph += dt * 9; if (S.playing) { S.t += dt * 1.5; if (S.t >= LAS.TEND) { S.t = LAS.TEND; S.playing = false; } } }
    function settle() { S.playing = false; S.t = LAS.TEND; draw(); }
    sR.input.addEventListener('input', settle); sB.addEventListener('change', settle);
    play.addEventListener('click', function () {
      if (reduceMotion) { S.t = S.t >= LAS.TEND ? 0 : Math.min(LAS.TEND, S.t + 0.5); draw(); return; }
      S.t = 0; S.playing = true; life.kick();
    });
    var life = lifecycle(box, cv, draw, tick);
  }

  /* ---------------------------------------------------------------------------------------
   * 24. Magnetic resonance of protons, seen from the frame that rotates with the radio-frequency field.
   *     f₀ = (γ/2π)·B₀ with γ/2π = 42.577478461 MHz/T (CODATA 2022). A field of amplitude B₁ rotating at f₀ + Δ
   *     is at rest in that frame; the magnetisation M turns about the unit vector n = (Ω, 0, Δ)/√(Ω² + Δ²) at the
   *     rate √(Ω² + Δ²), where Ω = (γ/2π)·B₁ (both in hertz). From M along the main field:
   *       M_z(t) = 1 − 2·Ω²/(Ω² + Δ²)·sin²(π·√(Ω² + Δ²)·t)        flip probability = (1 − M_z)/2   (the Rabi formula)
   *     The counter-rotating half of an oscillating field is left out (Lab B of Phase 7 keeps it and differs in the
   *     third decimal). Population difference tanh(hf₀/2k_BT) at 310 K. The upper scale of the right-hand plot turns
   *     Δ into a position for an example gradient of 10 mT/m: 425.8 Hz per millimetre.
   * ------------------------------------------------------------------------------------- */
  var GAMMA_P = 42.577478461e6;                   // Hz/T, γ/2π of the proton (CODATA 2022)
  function nmr(box) {
    var cv = makeCanvas(box, 0.46, 330, 620), ctx = cv.ctx;
    var row = el('div', { class: 'qsim-row' }); box.appendChild(row);
    var sB0 = select(row, '主磁场 B₀', 'Main field B₀', [{ value: '0.5', label: '0.5 T' }, { value: '1.5', label: '1.5 T' }, { value: '3', label: '3 T' }, { value: '7', label: '7 T' }], '1.5');
    var sB1 = slider(row, '射频场 B₁（μT）', 'Radio-frequency field B₁ (μT)', 1, 12, 0.01, 5.87);
    var sD = slider(row, '失谐 Δ（Hz）', 'Detuning Δ (Hz)', -1000, 1000, 10, 0);
    var sT = slider(row, '脉冲长度 t（ms）', 'Length of the pulse t (ms)', 0, 4, 0.01, 1);
    var row2 = el('div', { class: 'qsim-row' }); box.appendChild(row2);
    var play = button(row2, '▶ 播放 / 暂停', '▶ Play / pause');
    var out = readout(box);
    var S = { t: 1, playing: false }, GRAD = 0.010, HZ_MM = GAMMA_P * GRAD * 1e-3, DMAX = 1000;
    function rot(v, n, al) {
      var c = Math.cos(al), s = Math.sin(al), x = vcross(n, v), d = vdot(n, v) * (1 - c);
      return [v[0] * c + x[0] * s + n[0] * d, v[1] * c + x[1] * s + n[1] * d, v[2] * c + x[2] * s + n[2] * d];
    }
    function draw() {
      var w = cv.size.w, h = cv.size.h, phone = w < PHONE, B0 = Number(sB0.value), B1 = sB1.v * 1e-6, D = sD.v, t = S.t * 1e-3, i;
      var Om = GAMMA_P * B1, eff = Math.sqrt(Om * Om + D * D), n = [Om / eff, 0, D / eff], al = 2 * Math.PI * eff * t, M = rot([0, 0, 1], n, al);
      sB1.out.textContent = fmt(sB1.v, 2); sD.out.textContent = num(D, 0); sT.out.textContent = fmt(S.t, 2);
      ctx.clearRect(0, 0, w, h);
      font(ctx, 11); ctx.fillStyle = css('--ink-2'); ctx.textAlign = 'left';
      put(ctx, phone ? tr('旋转参考系里：磁化 M 绕转轴转动', 'In the rotating frame: M turns about the axis') : tr('跟着射频场转的参考系里：磁化 M（粗箭头）绕转轴（细箭头）转动；z 是主磁场方向', 'In the frame rotating with the radio-frequency field: the magnetisation M (thick arrow) turns about the axis (thin arrow); z is the main field'), 8, 16, w);
      var sw = phone ? w : w * 0.48, sh = phone ? 320 : h, R = Math.min(sw / 2 - 46, sh / 2 - 58), cx = sw / 2, cy = sh / 2 + 16;
      bsphere(ctx, cx, cy, R, w);
      var orbit = []; for (i = 0; i <= 120; i++) orbit.push(rot([0, 0, 1], n, i / 120 * 2 * Math.PI));
      bcurve(ctx, cx, cy, R, orbit, css('--qu'), 1.4);
      var qb = barrow(ctx, cx, cy, R, [1.18 * n[0], 1.18 * n[1], 1.18 * n[2]], css('--ink'), 1.5);
      font(ctx, 12, true); ctx.fillStyle = css('--ink'); ctx.textAlign = 'left'; put(ctx, tr('转轴', 'axis'), qb[0] + 8, qb[1] + (n[2] > 0.5 ? 14 : -4), w, true);
      var qm = barrow(ctx, cx, cy, R, M, css('--qu'), 3);
      ctx.fillStyle = css('--qu'); put(ctx, 'M', qm[0] + (M[1] < 0 ? -18 : 8), qm[1] + (M[2] < -0.3 ? 14 : -6), w, true);
      // the flip probability against the detuning
      var gx0 = (phone ? 0 : sw) + 46, gx1 = w - 18, gy1 = (phone ? sh - 14 : 0) + 74, gy0 = h - 44;
      var GX = function (d) { return gx0 + (d + DMAX) / (2 * DMAX) * (gx1 - gx0); }, GY = function (pv) { return gy0 - pv * (gy0 - gy1); };
      var P = function (d) { var e2 = Om * Om + d * d, s = Math.sin(Math.PI * Math.sqrt(e2) * t); return Om * Om / e2 * s * s; };
      axes(ctx, gx0, gy0, gx1, gy1);
      ctx.strokeStyle = css('--ink-3'); ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(gx0, gy1); ctx.lineTo(gx1, gy1); ctx.stroke();
      font(ctx, 11); ctx.fillStyle = css('--ink-2'); ctx.textAlign = 'center';
      [-1000, -500, 0, 500, 1000].forEach(function (d) { ctx.fillText(num(d, 0), GX(d), gy0 + 14); });
      put(ctx, phone ? 'Δ (Hz)' : tr('失谐 Δ（Hz）', 'detuning Δ (Hz)'), (gx0 + gx1) / 2, gy0 + 30, w);
      ctx.textAlign = 'left'; put(ctx, phone ? tr('翻转概率', 'flip probability') : tr('纵轴：翻转概率', 'vertical: flip probability'), gx0 + 6, gy1 + 15, w, true); ctx.textAlign = 'center';
      [-2, -1, 0, 1, 2].forEach(function (mm) { var xx = GX(mm * HZ_MM); ctx.fillRect(xx - 0.5, gy1 - 4, 1, 4); ctx.fillText(num(mm, 0), xx, gy1 - 8); });
      ctx.textAlign = 'left'; put(ctx, phone ? tr('位置 x（mm），梯度 10 mT/m', 'position x (mm), gradient 10 mT/m') : tr('位置 x（mm），假设梯度 10 mT/m', 'position x (mm), for an example gradient of 10 mT/m'), gx0 - 38, gy1 - 26, w);
      ctx.textAlign = 'right'; ctx.fillText('0', gx0 - 5, GY(0) + 4); ctx.fillText('1', gx0 - 5, GY(1) + 4);
      ctx.strokeStyle = css('--ink-2'); ctx.lineWidth = 1.3; ctx.setLineDash([5, 4]); ctx.beginPath();
      for (i = 0; i <= 300; i++) { var d1 = -DMAX + i / 300 * 2 * DMAX, y1 = GY(Om * Om / (Om * Om + d1 * d1)); if (i) ctx.lineTo(GX(d1), y1); else ctx.moveTo(GX(d1), y1); }
      ctx.stroke(); ctx.setLineDash([]);
      ctx.strokeStyle = css('--qu'); ctx.lineWidth = 2; ctx.beginPath();
      for (i = 0; i <= 600; i++) { var d2 = -DMAX + i / 600 * 2 * DMAX, y2 = GY(P(d2)); if (i) ctx.lineTo(GX(d2), y2); else ctx.moveTo(GX(d2), y2); }
      ctx.stroke();
      ctx.strokeStyle = css('--ink-3'); ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(GX(D), gy0); ctx.lineTo(GX(D), gy1); ctx.stroke();
      ctx.fillStyle = css('--qu'); ctx.beginPath(); ctx.arc(GX(D), GY(P(D)), 5, 0, 7); ctx.fill();
      font(ctx, 11); ctx.textAlign = 'left';
      ctx.fillStyle = css('--qu'); put(ctx, tr('实线：脉冲之后', 'solid: after the pulse'), gx0 - 38, gy0 + 30, w);
      ctx.fillStyle = css('--ink-2'); ctx.textAlign = 'right'; put(ctx, tr('虚线：最大值', 'dashed: maximum'), gx1, gy0 + 30, w);
      cv.cv.setAttribute('aria-label', tr('磁共振：主磁场 ', 'Magnetic resonance: main field ') + sB0.value + ' T, B₁ = ' + fmt(sB1.v, 2) + ' μT, Δ = ' + num(D, 0) + ' Hz, t = ' + fmt(S.t, 2) + ' ms');
      var f0 = GAMMA_P * B0, xv = H * f0 / (KB * 310), mxy = Math.sqrt(M[0] * M[0] + M[1] * M[1]);
      setRead(out, [
        'B₀ = ' + sB0.value + ' T: f₀ = ' + fmt(f0 / 1e6, 3) + ' MHz · hf₀/k_BT = ' + sci10(xv, 3) + tr('（310 K）· 粒子数差 ', ' (310 K) · population difference ') + sci10(Math.tanh(xv / 2), 3),
        'B₁ = ' + fmt(sB1.v, 2) + ' μT: Ω = (γ/2π)·B₁ = ' + fmt(Om, 1) + ' Hz · B₁/B₀ = ' + sci10(B1 / B0, 1) + tr(' · 共振时转 90° 要 ', ' · a 90° turn on resonance takes ') + fmt(1000 / (4 * Om), 3) + ' ms',
        'Δ = ' + num(D, 0) + tr(' Hz：转轴与主磁场的夹角 ', ' Hz: angle between the axis and the main field ') + fmt(Math.atan2(Om, D) / D2R, 1) + tr('° · 转速 √(Ω² + Δ²) = ', '° · rate of turning √(Ω² + Δ²) = ') + fmt(eff, 1) + ' Hz',
        't = ' + fmt(S.t, 2) + tr(' ms：绕转轴转过 ', ' ms: turned about the axis through ') + fmt(al / D2R, 1) + '° · M_z = ' + num(M[2], 3) + tr(' · 横向分量 ', ' · transverse part ') + fmt(mxy, 3) + tr(' · 射频场振荡了 ', ' · the radio-frequency field has oscillated ') + fmt((f0 + D) * t, 0) + tr(' 次', ' times'),
        tr('翻转概率 (1 − M_z)/2 = ', 'Flip probability (1 − M_z)/2 = ') + fmt((1 - M[2]) / 2, 4) + tr(' · 这个 Δ 下的最大值 Ω²/(Ω² + Δ²) = ', ' · the maximum at this Δ, Ω²/(Ω² + Δ²) = ') + fmt(Om * Om / (eff * eff), 4),
        tr('梯度 10 mT/m 时 1 mm 对应 ', 'With a gradient of 10 mT/m, 1 mm corresponds to ') + fmt(HZ_MM, 1) + tr(' Hz；这个 Δ 对应 x = ', ' Hz; this Δ corresponds to x = ') + num(D / HZ_MM, 2) + ' mm'
      ]);
    }
    function tick(dt) { if (S.playing) { S.t += dt * 0.5; if (S.t >= 4) S.t -= 4; sT.input.value = String(Math.round(S.t * 100) / 100); } }
    function stop() { S.playing = false; draw(); }
    sT.input.addEventListener('input', function () { S.playing = false; S.t = sT.v; draw(); });
    sB1.input.addEventListener('input', stop); sD.input.addEventListener('input', stop); sB0.addEventListener('change', stop);
    play.addEventListener('click', function () {
      if (reduceMotion) { S.t = Math.round(((S.t + 0.25) % 4) * 100) / 100; sT.input.value = String(S.t); draw(); return; }
      S.playing = !S.playing; life.kick();
    });
    var life = lifecycle(box, cv, draw, tick);
  }

  /* ---------------------------------------------------------------------------------------
   * 25. Two qubits and a row of gates. The state is four complex amplitudes c₀₀, c₀₁, c₁₀, c₁₁
   *     (qubit 0 is written on the left) and each button applies one gate:
   *       X = [[0,1],[1,0]]   Z = diag(1, −1)   S = diag(1, i)   H = [[1,1],[1,−1]]/√2   CNOT: |10⟩ ↔ |11⟩
   *     A product state has c₀₀·c₁₁ − c₀₁·c₁₀ = 0 (Phase 6). The Bloch vector of one qubit by itself is
   *     x = 2·Re ρ₀₁, y = −2·Im ρ₀₁, z = ρ₀₀ − ρ₁₁ with ρ its reduced matrix: length 1 for a product
   *     state, 0 for a Bell pair.
   * ------------------------------------------------------------------------------------- */
  var QG_MAX = 12;
  function qgApply(c, g) {                        // c: four [re, im]; g: { k: 'H', q: 0 }
    var o = c.map(function (z) { return [z[0], z[1]]; }), m = g.q === 0 ? 2 : 1, i, a, b, s = Math.SQRT1_2;   // qubit 0 is the high bit
    if (g.k === 'CNOT') { o[2] = [c[3][0], c[3][1]]; o[3] = [c[2][0], c[2][1]]; return o; }
    for (i = 0; i < 4; i++) {
      if (i & m) continue;
      a = c[i]; b = c[i | m];
      if (g.k === 'X') { o[i] = [b[0], b[1]]; o[i | m] = [a[0], a[1]]; }
      else if (g.k === 'Z') o[i | m] = [-b[0], -b[1]];
      else if (g.k === 'S') o[i | m] = [-b[1], b[0]];
      else if (g.k === 'H') { o[i] = [(a[0] + b[0]) * s, (a[1] + b[1]) * s]; o[i | m] = [(a[0] - b[0]) * s, (a[1] - b[1]) * s]; }
    }
    return o;
  }
  function qgBloch(c, q) {
    var pairs = q === 0 ? [[0, 2], [1, 3]] : [[0, 1], [2, 3]], r00 = 0, r11 = 0, re = 0, im = 0;
    pairs.forEach(function (ij) {
      var a = c[ij[0]], b = c[ij[1]];
      r00 += a[0] * a[0] + a[1] * a[1]; r11 += b[0] * b[0] + b[1] * b[1];
      re += a[0] * b[0] + a[1] * b[1]; im += a[1] * b[0] - a[0] * b[1];          // ρ₀₁ = Σ a·conj(b)
    });
    return [2 * re, -2 * im, r00 - r11];
  }
  function qgAmp(z, d) {
    var re = Math.abs(z[0]) > 5e-7, im = Math.abs(z[1]) > 5e-7;
    if (!re && !im) return '0';
    var sr = (z[0] > 0 ? '+' : '') + num(z[0], d), si = (z[1] > 0 ? '+' : '') + num(z[1], d) + 'i';
    return !im ? sr : !re ? si : sr + si;
  }
  function qgName(v) {
    var names = [[[0, 0, 1], '|0⟩'], [[0, 0, -1], '|1⟩'], [[1, 0, 0], '|+⟩'], [[-1, 0, 0], '|−⟩'], [[0, 1, 0], '|+i⟩'], [[0, -1, 0], '|−i⟩']], i;
    for (i = 0; i < names.length; i++) if (vdot(v, names[i][0]) > 1 - 1e-6) return names[i][1];
    return vtxt(v, 2);
  }
  function gates(box) {
    var cv = makeCanvas(box, 0.31, 280, 400), ctx = cv.ctx;
    var row = el('div', { class: 'qsim-row' }); box.appendChild(row);
    var G = [], counts = [0, 0, 0, 0], shots = 0;
    var SUB = ['₀', '₁'];
    [['H', 0], ['X', 0], ['Z', 0], ['S', 0], ['H', 1], ['X', 1], ['Z', 1], ['CNOT', 0]].forEach(function (g) {
      var name = g[0] === 'CNOT' ? 'CNOT' : g[0] + SUB[g[1]];
      button(row, name, name).addEventListener('click', function () { if (G.length < QG_MAX) { G.push({ k: g[0], q: g[1] }); counts = [0, 0, 0, 0]; shots = 0; draw(); } });
    });
    var row2 = el('div', { class: 'qsim-row' }); box.appendChild(row2);
    var undo = button(row2, '撤销一个门', 'Undo one gate'), clear = button(row2, '清空电路', 'Clear the circuit'), meas = button(row2, '测量 100 次', 'Measure 100 times');
    var out = readout(box);
    function state() { var c = [[1, 0], [0, 0], [0, 0], [0, 0]]; G.forEach(function (g) { c = qgApply(c, g); }); return c; }
    function draw() {
      var w = cv.size.w, h = cv.size.h, phone = w < PHONE, narrow = w < 900, c = state(), i;
      var P = c.map(function (z) { return z[0] * z[0] + z[1] * z[1]; });
      var det = Math.hypot(c[0][0] * c[3][0] - c[0][1] * c[3][1] - c[1][0] * c[2][0] + c[1][1] * c[2][1], c[0][0] * c[3][1] + c[0][1] * c[3][0] - c[1][0] * c[2][1] - c[1][1] * c[2][0]);
      var b0 = qgBloch(c, 0), b1 = qgBloch(c, 1), L0 = Math.sqrt(vdot(b0, b0)), L1 = Math.sqrt(vdot(b1, b1));
      ctx.clearRect(0, 0, w, h);
      // the circuit
      var cw = phone ? w : w * 0.57, ch = phone ? 200 : h, RB = phone ? 22 : 30, y0 = ch * 0.33 + 6, y1 = ch * 0.73 + 6, xg0 = 78, xEnd = cw - 2 * RB - 18, stepx = Math.min(40, (xEnd - xg0 - 16) / QG_MAX);
      font(ctx, 11); ctx.fillStyle = css('--ink-2'); ctx.textAlign = 'left';
      var longT = tr('电路：时间从左到右；右端的小球是每个 qubit 单独看的 Bloch 矢量', 'The circuit: time runs left to right; the small spheres show the Bloch vector of each qubit by itself');
      put(ctx, narrow || ctx.measureText(longT).width > cw - 28 ? tr('电路：时间从左到右', 'The circuit: time runs left to right') : longT, 8, 16, w);
      font(ctx, 13, true); ctx.fillStyle = css('--ink');
      ctx.fillText('q₀ |0⟩', 10, y0 + 4); ctx.fillText('q₁ |0⟩', 10, y1 + 4);
      ctx.strokeStyle = css('--ink-2'); ctx.lineWidth = 1.2;
      [y0, y1].forEach(function (y) { ctx.beginPath(); ctx.moveTo(xg0 - 14, y); ctx.lineTo(xEnd, y); ctx.stroke(); });
      G.forEach(function (g, k) {
        var x = xg0 + 12 + k * stepx, y = g.q === 0 ? y0 : y1, s = Math.min(26, stepx - 4);
        if (g.k === 'CNOT') {
          ctx.strokeStyle = css('--qu'); ctx.lineWidth = 1.6; ctx.beginPath(); ctx.moveTo(x, y0); ctx.lineTo(x, y1 + Math.min(9, stepx / 2 - 1.5)); ctx.stroke();
          ctx.fillStyle = css('--qu'); ctx.beginPath(); ctx.arc(x, y0, 4.5, 0, 7); ctx.fill();
          var rc = Math.min(9, stepx / 2 - 1.5);
          ctx.beginPath(); ctx.arc(x, y1, rc, 0, 7); ctx.stroke();
          ctx.beginPath(); ctx.moveTo(x - rc, y1); ctx.lineTo(x + rc, y1); ctx.stroke();
        } else {
          ctx.fillStyle = css('--surface'); ctx.fillRect(x - s / 2, y - 13, s, 26);
          ctx.strokeStyle = css('--qu'); ctx.lineWidth = 1.4; ctx.strokeRect(x - s / 2, y - 13, s, 26);
          font(ctx, 13, true); ctx.fillStyle = css('--ink'); ctx.textAlign = 'center'; ctx.fillText(g.k, x, y + 5);
        }
      });
      [[b0, y0, L0], [b1, y1, L1]].forEach(function (q) {
        var bx = cw - RB - 8, R = RB, tip = bproj(bx, q[1], R, q[0]);
        ctx.strokeStyle = css('--ink-3'); ctx.lineWidth = 1; ctx.beginPath(); ctx.arc(bx, q[1], R, 0, 7); ctx.stroke();
        ctx.beginPath(); ctx.ellipse(bx, q[1], R, R * Math.sin(B_EL), 0, 0, 7); ctx.stroke();
        if (q[2] > 0.02) { ctx.strokeStyle = css('--qu'); ctx.lineWidth = 2.2; arrowTo(ctx, bx, q[1], tip[0], tip[1], 7); }
        else { ctx.fillStyle = css('--qu'); ctx.beginPath(); ctx.arc(bx, q[1], 3, 0, 7); ctx.fill(); }
      });
      // the four amplitudes as discs with a phase hand
      var ax0 = phone ? 0 : cw + 6, aw = w - ax0, Rd = Math.min(38, aw / 8 - 6), cy = phone ? ch + 62 : h * 0.40;
      font(ctx, 11); ctx.fillStyle = css('--ink-2'); ctx.textAlign = 'left';
      put(ctx, narrow ? tr('四个振幅：圆的大小是 |c|，指针是相位', 'Amplitudes: size is |c|, the hand is the phase') : tr('四个振幅：实心圆的半径是 |c|，指针的方向是相位', 'The four amplitudes: the radius of the disc is |c|, the hand shows the phase'), ax0 + 6, phone ? ch + 14 : 16, w);
      var two = phone && c.some(function (z) { return Math.abs(z[0]) > 5e-7 && Math.abs(z[1]) > 5e-7; }), dy2 = two ? 16 : 0;   // a narrow column: real and imaginary part on two lines
      for (i = 0; i < 4; i++) {
        var cx = ax0 + aw * (i + 0.5) / 4, mod = Math.sqrt(P[i]), ph = Math.atan2(c[i][1], c[i][0]);
        ctx.strokeStyle = css('--ink-3'); ctx.lineWidth = 1; ctx.beginPath(); ctx.arc(cx, cy, Rd, 0, 7); ctx.stroke();
        if (mod > 1e-6) {
          ctx.globalAlpha = 0.28; ctx.fillStyle = css('--qu'); ctx.beginPath(); ctx.arc(cx, cy, Rd * mod, 0, 7); ctx.fill(); ctx.globalAlpha = 1;
          ctx.strokeStyle = css('--qu'); ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(cx, cy, Rd * mod, 0, 7); ctx.stroke();
          ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(cx + Rd * mod * Math.cos(ph), cy - Rd * mod * Math.sin(ph)); ctx.stroke();
        }
        font(ctx, 12, true); ctx.textAlign = 'center'; ctx.fillStyle = css('--ink');
        put(ctx, '|' + (i >> 1) + (i & 1) + '⟩', cx, cy + Rd + 18, w);
        var cplx = Math.abs(c[i][0]) > 5e-7 && Math.abs(c[i][1]) > 5e-7;
        ctx.fillStyle = css('--qu');
        if (two && cplx) { put(ctx, qgAmp([c[i][0], 0], 3), cx, cy + Rd + 34, w); put(ctx, qgAmp([0, c[i][1]], 3), cx, cy + Rd + 50, w); }
        else put(ctx, qgAmp(c[i], cplx ? 2 : 3), cx, cy + Rd + 34, w);
        ctx.fillStyle = css('--ink-2'); put(ctx, 'P ' + fmt(P[i], 3), cx, cy + Rd + 50 + dy2, w);
        if (shots) put(ctx, counts[i] + '/' + shots, cx, cy + Rd + 66 + dy2, w);
      }
      var seq = G.map(function (g) { return g.k === 'CNOT' ? 'CNOT' : g.k + SUB[g.q]; }).join(' ');
      cv.cv.setAttribute('aria-label', tr('两个 qubit 的电路：', 'A circuit on two qubits: ') + (seq || tr('空', 'empty')));
      setRead(out, [
        tr('电路：', 'Circuit: ') + (seq || tr('（空）', '(empty)')) + tr(' · ' + G.length + ' 个门，最多 ' + QG_MAX + ' 个', ' · ' + G.length + ' gates, at most ' + QG_MAX),
        [0, 1, 2, 3].map(function (k) { return '|' + (k >> 1) + (k & 1) + '⟩ ' + qgAmp(c[k], 4); }).join(' · '),
        tr('概率：', 'Probabilities: ') + [0, 1, 2, 3].map(function (k) { return '' + (k >> 1) + (k & 1) + ' → ' + fmt(P[k], 4); }).join(' · '),
        '|c₀₀·c₁₁ − c₀₁·c₁₀| = ' + fmt(det, 4) + (det < 1e-6 ? tr('：乘积态，q₀ 是 ', ': a product state, q₀ is ') + qgName(b0) + tr('，q₁ 是 ', ', q₁ is ') + qgName(b1) : tr('：纠缠态', ': an entangled state')),
        tr('Bloch 矢量的长度：q₀ ', 'Length of the Bloch vector: q₀ ') + fmt(L0, 4) + ' · q₁ ' + fmt(L1, 4),
        shots ? tr('测了 ' + shots + ' 次：', 'Measured ' + shots + ' times: ') + [0, 1, 2, 3].map(function (k) { return '' + (k >> 1) + (k & 1) + ': ' + counts[k]; }).join(' · ') : tr('还没有测量', 'No measurement yet')
      ]);
    }
    undo.addEventListener('click', function () { G.pop(); counts = [0, 0, 0, 0]; shots = 0; draw(); });
    clear.addEventListener('click', function () { G = []; counts = [0, 0, 0, 0]; shots = 0; draw(); });
    meas.addEventListener('click', function () {
      var c = state(), k, u, i, acc;
      for (k = 0; k < 100; k++) {
        u = Math.random(); acc = 0;
        for (i = 0; i < 4; i++) { acc += c[i][0] * c[i][0] + c[i][1] * c[i][1]; if (u < acc || i === 3) { counts[i]++; break; } }
      }
      shots += 100; draw();
    });
    lifecycle(box, cv, draw);
  }

  /* ---------------------------------------------------------------------------------------
   * 26. Grover's search as a rotation. N = 2ⁿ items, t of them marked, sin θ = √(t/N). After k iterations
   *     the state makes the angle (2k + 1)·θ with the direction of “the rest”:
   *       each marked item has the amplitude sin((2k + 1)θ)/√t, every other one cos((2k + 1)θ)/√(N − t),
   *       P(found) = sin²((2k + 1)θ), best k = ⌊π/(4θ)⌋        (Boyer, Brassard, Høyer, Tapp 1996)
   * ------------------------------------------------------------------------------------- */
  function grover(box) {
    var cv = makeCanvas(box, 0.44, 340, 640), ctx = cv.ctx;
    var row = el('div', { class: 'qsim-row' }); box.appendChild(row);
    var sn = slider(row, 'qubit 数 n', 'Qubits n', 2, 10, 1, 6);
    var st = select(row, '符合要求的项数 t', 'Marked items t', [{ value: '1', label: '1' }, { value: '2', label: '2' }, { value: '4', label: '4' }, { value: 'q', label: 'N/4' }, { value: 'h', label: 'N/2' }], '1');
    var row2 = el('div', { class: 'qsim-row' }); box.appendChild(row2);
    var step = button(row2, '做一次迭代', 'One iteration'), play = button(row2, '▶ 播放 / 暂停', '▶ Play / pause'), reset = button(row2, '回到开头', 'Back to the start');
    var out = readout(box);
    var S = { k: 0, playing: false, acc: 0 };
    function par() {
      var N = Math.pow(2, sn.v), v = st.value, t = v === 'q' ? N / 4 : v === 'h' ? N / 2 : Math.min(Number(v), N / 2);
      var th = Math.asin(Math.sqrt(t / N));
      return { N: N, t: t, th: th, kopt: Math.floor(Math.PI / (4 * th) + 1e-9) };
    }
    function draw() {
      var w = cv.size.w, h = cv.size.h, phone = w < PHONE, p = par(), al = (2 * S.k + 1) * p.th, i;
      var am = Math.sin(al) / Math.sqrt(p.t), ao = Math.cos(al) / Math.sqrt(p.N - p.t), mean = (p.t * am + (p.N - p.t) * ao) / p.N, prob = Math.sin(al) * Math.sin(al);
      sn.out.textContent = sn.v + ' (N = ' + p.N + ')';
      ctx.clearRect(0, 0, w, h);
      // the rotation
      var lw = phone ? w : w * 0.42, lh = phone ? 270 : h, R = Math.min(lw / 2 - 40, lh / 2 - 46), cx = lw / 2, cy = lh / 2 + 12;
      font(ctx, 11); ctx.fillStyle = css('--ink-2'); ctx.textAlign = 'left';
      put(ctx, phone ? tr('态在「其余」与「要找的」张成的平面里转动', 'The state turns in the plane of |r⟩ and |w⟩') : tr('态在「其余」与「要找的」两个方向张成的平面里转动', 'The state turns in the plane of “the rest” and “the items sought”'), 8, 16, w);
      ctx.strokeStyle = css('--ink-3'); ctx.lineWidth = 1; ctx.beginPath(); ctx.arc(cx, cy, R, 0, 7); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(cx - R - 10, cy); ctx.lineTo(cx + R + 10, cy); ctx.moveTo(cx, cy + R + 10); ctx.lineTo(cx, cy - R - 10); ctx.stroke();
      font(ctx, 11); ctx.fillStyle = css('--ink-2'); ctx.textAlign = 'right'; put(ctx, tr('其余 |r⟩', 'the rest |r⟩'), cx + R - 8, cy + 16, w, true);
      ctx.textAlign = 'center'; put(ctx, tr('要找的 |w⟩', 'sought |w⟩'), cx, cy - R - 14, w);
      ctx.setLineDash([4, 4]); ctx.strokeStyle = css('--ink-2'); ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(cx + R * Math.cos(p.th), cy - R * Math.sin(p.th)); ctx.stroke(); ctx.setLineDash([]);
      ctx.globalAlpha = 0.3; ctx.strokeStyle = css('--qu'); ctx.lineWidth = 1.2;
      for (i = Math.max(0, S.k - 12); i < S.k; i++) { var a0 = (2 * i + 1) * p.th; ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(cx + R * Math.cos(a0), cy - R * Math.sin(a0)); ctx.stroke(); }
      ctx.globalAlpha = 1; ctx.lineWidth = 2.6; arrowTo(ctx, cx, cy, cx + R * Math.cos(al), cy - R * Math.sin(al), 10);
      ctx.setLineDash([2, 3]); ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(cx + R * Math.cos(al), cy - R * Math.sin(al)); ctx.lineTo(cx, cy - R * Math.sin(al)); ctx.stroke(); ctx.setLineDash([]);
      ctx.fillStyle = css('--qu'); ctx.beginPath(); ctx.arc(cx, cy - R * Math.sin(al), 3.5, 0, 7); ctx.fill();
      // the amplitudes of up to 64 items
      var rx0 = (phone ? 0 : lw) + 44, rx1 = w - 14, by0 = phone ? lh + 34 : 44, by1 = phone ? lh + 170 : h * 0.47, nb = Math.min(p.N, 64), gap = p.N / p.t, off = gap > 64 ? 42 : Math.floor(gap * 0.66);
      var amax = Math.max(1 / Math.sqrt(p.t), 0.26), BY = function (a) { return (by0 + by1) / 2 - a / amax * (by1 - by0) / 2 * 0.92; }, bw = (rx1 - rx0) / nb;
      font(ctx, 11); ctx.fillStyle = css('--ink-2'); ctx.textAlign = 'left';
      put(ctx, p.N > 64 ? tr('振幅：' + p.N + ' 项里的 64 项；虚线是平均值', 'Amplitudes: 64 of the ' + p.N + ' items; dashed line: the mean') : tr('全部 ' + p.N + ' 项的振幅；虚线是平均值', 'Amplitudes of all ' + p.N + ' items; dashed line: the mean'), rx0 - 38, by0 - 12, w);
      ctx.strokeStyle = css('--ink-3'); ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(rx0, BY(0)); ctx.lineTo(rx1, BY(0)); ctx.moveTo(rx0, by0); ctx.lineTo(rx0, by1); ctx.stroke();
      ctx.textAlign = 'right'; ctx.fillText('0', rx0 - 5, BY(0) + 4); ctx.fillText(num(amax, 2), rx0 - 5, BY(amax) + 8); ctx.fillText(num(-amax, 2), rx0 - 5, BY(-amax));
      for (i = 0; i < nb; i++) {
        var marked = gap > 64 ? i === off : i % gap === off;
        var a = marked ? am : ao, yb = BY(a), yz = BY(0);
        ctx.fillStyle = marked ? css('--qu') : css('--ink-3');
        ctx.fillRect(rx0 + i * bw + 0.5, Math.min(yb, yz), Math.max(1, bw - 1), Math.max(1, Math.abs(yb - yz)));
      }
      ctx.setLineDash([5, 4]); ctx.strokeStyle = css('--ink'); ctx.beginPath(); ctx.moveTo(rx0, BY(mean)); ctx.lineTo(rx1, BY(mean)); ctx.stroke(); ctx.setLineDash([]);
      // the probability against the number of iterations
      var py0 = h - 40, py1 = phone ? lh + 216 : h * 0.47 + 50, kmax = Math.max(2 * p.kopt + 2, S.k + 1, 6);
      var PX = function (k) { return rx0 + k / kmax * (rx1 - rx0 - 6); }, PY = function (v) { return py0 - v * (py0 - py1); };
      axes(ctx, rx0, py0, rx1, py1);
      font(ctx, 11); ctx.fillStyle = css('--ink-2'); ctx.textAlign = 'left';
      put(ctx, tr('找到的概率 sin²((2k + 1)θ)', 'Probability of finding it, sin²((2k + 1)θ)'), rx0 - 38, py1 - 10, w);
      ctx.textAlign = 'right'; ctx.fillText('0', rx0 - 5, PY(0) + 4); ctx.fillText('1', rx0 - 5, PY(1) + 4);
      ctx.textAlign = 'center';
      [0, p.kopt, kmax].forEach(function (k, j) { if (j === 1 && (k === 0 || k === kmax)) return; ctx.fillText(String(k), PX(k), py0 + 14); });
      put(ctx, tr('迭代次数 k', 'iterations k'), (rx0 + rx1) / 2 + 30, py0 + 30, w);
      ctx.strokeStyle = css('--ink-3'); ctx.setLineDash([3, 3]); ctx.beginPath(); ctx.moveTo(PX(p.kopt), py0); ctx.lineTo(PX(p.kopt), py1); ctx.stroke(); ctx.setLineDash([]);
      ctx.strokeStyle = css('--ink-2'); ctx.lineWidth = 1.2; ctx.beginPath();
      for (i = 0; i <= kmax; i++) { var v = Math.pow(Math.sin((2 * i + 1) * p.th), 2); if (i) ctx.lineTo(PX(i), PY(v)); else ctx.moveTo(PX(i), PY(v)); }
      ctx.stroke();
      if (kmax <= 60) { ctx.fillStyle = css('--ink-2'); for (i = 0; i <= kmax; i++) { ctx.beginPath(); ctx.arc(PX(i), PY(Math.pow(Math.sin((2 * i + 1) * p.th), 2)), 2, 0, 7); ctx.fill(); } }
      ctx.fillStyle = css('--qu'); ctx.beginPath(); ctx.arc(PX(S.k), PY(prob), 5, 0, 7); ctx.fill();
      cv.cv.setAttribute('aria-label', tr('Grover 搜索：N = ', 'Grover search: N = ') + p.N + ', t = ' + p.t + ', k = ' + S.k + ', P = ' + fmt(prob, 4));
      setRead(out, [
        'N = ' + p.N + ' · t = ' + p.t + ' · sin θ = √(t/N) = ' + fmt(Math.sin(p.th), 4) + ' · θ = ' + fmt(p.th / D2R, 4) + '°',
        'k = ' + S.k + tr('：转到 (2k + 1)θ = ', ': turned to (2k + 1)θ = ') + fmt(al / D2R, 2) + tr('° · 找到的概率 ', '° · probability of finding it ') + fmt(prob, 4),
        tr('要找的每项的振幅 ', 'Amplitude of each item sought ') + (am >= 0 ? '+' : '') + num(am, 4) + tr(' · 其余每项 ', ' · of each other item ') + (ao >= 0 ? '+' : '') + num(ao, 4) + tr(' · 平均值 ', ' · mean ') + (mean >= 0 ? '+' : '') + num(mean, 4),
        tr('最好停在 ⌊π/(4θ)⌋ = ', 'Best to stop at ⌊π/(4θ)⌋ = ') + p.kopt + tr(' 次，那时的概率 ', (p.kopt === 1 ? ' iteration' : ' iterations') + ', where the probability is ') + fmt(Math.pow(Math.sin((2 * p.kopt + 1) * p.th), 2), 4) + ' · (π/4)·√(N/t) = ' + fmt(Math.PI / 4 * Math.sqrt(p.N / p.t), 2),
        tr('经典逐个去试：平均 (N + 1)/(t + 1) = ', 'Classical trial one by one: (N + 1)/(t + 1) = ') + fmt((p.N + 1) / (p.t + 1), 1) + tr(' 次', ' queries on average')
      ]);
    }
    function tick(dt) {
      if (!S.playing) return;
      S.acc += dt;
      if (S.acc >= 0.7) { S.acc = 0; S.k += 1; if (S.k >= 2 * par().kopt + 2) S.playing = false; }
    }
    function restart() { S.k = 0; S.playing = false; S.acc = 0; draw(); }
    sn.input.addEventListener('input', restart); st.addEventListener('change', restart); reset.addEventListener('click', restart);
    step.addEventListener('click', function () { S.playing = false; S.k += 1; draw(); });
    play.addEventListener('click', function () {
      if (reduceMotion) { S.k += 1; draw(); return; }
      S.playing = !S.playing; S.acc = 0; life.kick();
    });
    var life = lifecycle(box, cv, draw, tick);
  }

  /* ---------------------------------------------------------------------------------------
   * 27. Period finding, the quantum half of Shor's algorithm. First register: t qubits, M = 2^t values of x.
   *     State (1/√M) Σ_x |x⟩|a^x mod N⟩; the x with one value of a^x mod N form a comb x₀, x₀ + r, …
   *     with L = ⌈(M − x₀)/r⌉ teeth. After the quantum Fourier transform
   *       P(y) = (1/M²) · Σ_{x₀ = 0}^{r − 1} sin²(π·L·r·y/M) / sin²(π·r·y/M)        (L² where the denominator is 0)
   *     The measured y/M is close to k/r; the last convergent of its continued fraction with a
   *     denominator below N is the guess for k/r.
   * ------------------------------------------------------------------------------------- */
  function pfGcd(a, b) { while (b) { var q = a % b; a = b; b = q; } return a; }
  function pfPow(a, e, n) { var r = 1, i; for (i = 0; i < e; i++) r = r * a % n; return r; }
  function pfOrder(a, n) { var r = 1, v = a % n; while (v !== 1) { v = v * a % n; r++; } return r; }
  function pfGuess(y, M, n) {                     // → [numerator, denominator]
    var nu = y, den = M, h0 = 0, h1 = 1, k0 = 1, k1 = 0, best = [0, 1], a, t;
    while (den) {
      a = Math.floor(nu / den);
      t = a * h1 + h0; h0 = h1; h1 = t;
      t = a * k1 + k0; k0 = k1; k1 = t;
      if (k1 < n) best = [h1, k1];
      t = nu - a * den; nu = den; den = t;
    }
    return best;
  }
  function pfComb(y, M, r, x0) {                  // P(y | first tooth x₀), normalised over y
    var L = Math.ceil((M - x0) / r), s = Math.sin(Math.PI * r * y / M), u = Math.sin(Math.PI * L * r * y / M);
    return (Math.abs(s) < 1e-9 ? L * L : u * u / (s * s)) / (M * L);
  }
  function period(box) {
    var cv = makeCanvas(box, 0.5, 360, 440), ctx = cv.ctx;
    var row = el('div', { class: 'qsim-row' }); box.appendChild(row);
    var sN = select(row, '要分解的 N', 'Number to factor N', [{ value: '15', label: '15' }, { value: '21', label: '21' }, { value: '35', label: '35' }], '15');
    var sa = slider(row, '底 a', 'Base a', 0, 6, 1, 2);
    var stb = slider(row, '第一个寄存器的位数 t', 'First-register qubits t', 3, 11, 1, 8);
    var row2 = el('div', { class: 'qsim-row' }); box.appendChild(row2);
    var meas = button(row2, '测量一次', 'Measure once'), clr = button(row2, '清零', 'Reset');
    var out = readout(box);
    var S = { x0: 2, y: -1, runs: 0, lcm: 1, key: '', P: null, one: 0 };
    function bases(N) { var b = [], a; for (a = 2; a < N; a++) if (pfGcd(a, N) === 1) b.push(a); return b; }
    function par() {
      var N = Number(sN.value), bs = bases(N), a = bs[Math.min(sa.v, bs.length - 1)], t = stb.v, M = Math.pow(2, t), r = pfOrder(a, N), key = N + ',' + a + ',' + t, y, x0;
      if (key !== S.key) {
        S.key = key; S.P = new Float64Array(M); S.one = 0;
        for (y = 0; y < M; y++) { var s = 0; for (x0 = 0; x0 < r; x0++) s += pfComb(y, M, r, x0) * Math.ceil((M - x0) / r) / M; S.P[y] = s; if (pfGuess(y, M, N)[1] === r) S.one += s; }
      }
      return { N: N, a: a, t: t, M: M, r: r };
    }
    function draw() {
      var w = cv.size.w, h = cv.size.h, phone = w < PHONE, narrow = w < 780, p = par(), i, x;
      sa.out.textContent = String(p.a); stb.out.textContent = p.t + ' (M = ' + p.M + ')';
      ctx.clearRect(0, 0, w, h);
      var x0p = 44, x1p = w - 14, ty1 = 34, ty0 = h * 0.42, nx = Math.min(p.M, phone ? 32 : 48), val = pfPow(p.a, S.x0 % p.r, p.N);
      // top: a^x mod N
      var TX = function (xx) { return x0p + 8 + xx / (nx - 1 || 1) * (x1p - x0p - 16); }, TY = function (v) { return ty0 - v / p.N * (ty0 - ty1); };
      axes(ctx, x0p, ty0, x1p, ty1);
      font(ctx, 11); ctx.fillStyle = css('--ink-2'); ctx.textAlign = 'left';
      put(ctx, narrow ? tr(p.a + '^x mod ' + p.N + '；彩色：值为 ' + val + ' 的 x', p.a + '^x mod ' + p.N + '; colour: the x with value ' + val) : tr(p.a + '^x mod ' + p.N + '（前 ' + nx + ' 个 x）；彩色的是函数值等于 ' + val + ' 的那些 x：一把齿距 r = ' + p.r + ' 的梳子', p.a + '^x mod ' + p.N + ' (the first ' + nx + ' values of x); in colour, the x where the function equals ' + val + ': a comb of spacing r = ' + p.r), 8, 16, w);
      ctx.textAlign = 'right'; ctx.fillText('0', x0p - 5, TY(0) + 4); ctx.fillText(String(p.N), x0p - 5, TY(p.N) + 8);
      ctx.textAlign = 'center';
      for (x = 0; x < nx; x++) {
        var fv = pfPow(p.a, x % p.r, p.N), on = fv === val;
        ctx.strokeStyle = on ? css('--qu') : css('--ink-3'); ctx.fillStyle = ctx.strokeStyle; ctx.lineWidth = on ? 2 : 1;
        ctx.beginPath(); ctx.moveTo(TX(x), ty0); ctx.lineTo(TX(x), TY(fv)); ctx.stroke();
        ctx.beginPath(); ctx.arc(TX(x), TY(fv), on ? 3.5 : 2.2, 0, 7); ctx.fill();
        if (x % (nx > 32 ? 8 : 4) === 0) { ctx.fillStyle = css('--ink-2'); ctx.fillText(String(x), TX(x), ty0 + 13); }
      }
      ctx.fillStyle = css('--ink-2'); ctx.textAlign = 'right'; put(ctx, 'x', x1p, ty0 + 13, w);
      // bottom: P(y)
      var by1 = h * 0.42 + 56, by0 = h - 34, pmax = 0;
      for (i = 0; i < p.M; i++) if (S.P[i] > pmax) pmax = S.P[i];
      var BX = function (y) { return x0p + 4 + y / p.M * (x1p - x0p - 8); }, BYp = function (v) { return by0 - v / pmax * (by0 - by1) * 0.94; };
      axes(ctx, x0p, by0, x1p, by1);
      ctx.textAlign = 'left';
      put(ctx, narrow ? tr('量子 Fourier 变换之后 P(y)', 'P(y) after the quantum Fourier transform') : tr('量子 Fourier 变换之后测得 y 的概率 P(y)；刻度是 M/r 的整数倍', 'Probability P(y) of measuring y after the quantum Fourier transform; the ticks are the whole multiples of M/r'), 8, by1 - 12, w);
      ctx.textAlign = 'right'; ctx.fillText('0', x0p - 5, BYp(0) + 4); ctx.fillText(fmt(pmax, 2), x0p - 5, BYp(pmax) + 8);
      ctx.strokeStyle = css('--ink-2'); ctx.lineWidth = Math.max(1, Math.min(3, (x1p - x0p) / p.M * 0.6)); ctx.beginPath();
      for (i = 0; i < p.M; i++) if (S.P[i] > pmax * 0.004) { ctx.moveTo(BX(i), by0); ctx.lineTo(BX(i), BYp(S.P[i])); }
      ctx.stroke();
      ctx.fillStyle = css('--ink-2'); ctx.textAlign = 'center';
      for (i = 0; i < p.r; i++) {
        var yk = i * p.M / p.r;
        ctx.fillRect(BX(yk) - 0.5, by0, 1, 5);
        if (p.r <= (phone ? 4 : 8) || i % Math.ceil(p.r / (phone ? 4 : 8)) === 0) ctx.fillText(yk === Math.round(yk) ? String(yk) : fmt(yk, 1), BX(yk), by0 + 17);
      }
      ctx.textAlign = 'right'; put(ctx, 'y', x1p, by0 + 30, w);
      if (S.y >= 0) {
        ctx.strokeStyle = css('--qu'); ctx.lineWidth = 2.4; ctx.beginPath(); ctx.moveTo(BX(S.y), by0); ctx.lineTo(BX(S.y), BYp(S.P[S.y])); ctx.stroke();
        ctx.fillStyle = css('--qu'); ctx.beginPath(); ctx.arc(BX(S.y), BYp(S.P[S.y]), 4.5, 0, 7); ctx.fill();
        font(ctx, 12, true); ctx.textAlign = 'center'; put(ctx, 'y = ' + S.y, BX(S.y), BYp(S.P[S.y]) - 8, w, true);
      }
      cv.cv.setAttribute('aria-label', tr('找周期：N = ', 'Period finding: N = ') + p.N + ', a = ' + p.a + ', t = ' + p.t + ', r = ' + p.r);
      var seq = []; for (i = 0; i < Math.min(2 * p.r, 10); i++) seq.push(pfPow(p.a, i % p.r, p.N));
      var top = []; for (i = 0; i < p.M; i++) top.push(i);
      top.sort(function (u, v) { return S.P[v] - S.P[u] || u - v; }); top = top.slice(0, Math.min(p.r, 6)).filter(function (y) { return S.P[y] > 1e-3; }).sort(function (u, v) { return u - v; });
      var rows = [
        'N = ' + p.N + ', a = ' + p.a + ': ' + p.a + '^x mod ' + p.N + ' = ' + seq.join(', ') + ', …' + tr(' · 周期 r = ', ' · period r = ') + p.r,
        't = ' + p.t + ': M = 2^t = ' + p.M + ' · M/r = ' + (p.M % p.r ? fmt(p.M / p.r, 2) : String(p.M / p.r)) + ' · N² = ' + p.N * p.N + (p.M >= p.N * p.N ? tr('，M 够大', ', M is large enough') : tr('，M 太小', ', M is too small')),
        tr('最可能的 y：', 'Most likely y: ') + top.map(function (y) { return y + ' (' + fmt(S.P[y], 4) + ')'; }).join(' · '),
        tr('测一次就由连分数得到分母 r 的概率 ', 'Probability that one measurement gives the denominator r by continued fractions: ') + fmt(S.one, 4)
      ];
      if (S.y >= 0) {
        var g = pfGuess(S.y, p.M, p.N), ok = pfPow(p.a, g[1], p.N) === 1, line = 'y = ' + S.y + ': y/M = ' + fmt(S.y / p.M, 6) + ' ≈ ' + g[0] + '/' + g[1] + ' · ' + p.a + '^' + g[1] + ' mod ' + p.N + ' = ' + pfPow(p.a, g[1], p.N);
        if (!ok) line += tr('，不是 1：分母不是周期，再测一次', ', not 1: the denominator is not the period, measure again');
        else if (g[1] % 2) line += tr('：周期是奇数，换一个 a', ': the period is odd, take another a');
        else {
          var hf = pfPow(p.a, g[1] / 2, p.N), f1 = pfGcd(hf + p.N - 1, p.N), f2 = pfGcd(hf + 1, p.N);
          line += ' · ' + p.a + '^' + g[1] / 2 + ' mod ' + p.N + ' = ' + hf + ' · gcd(' + (hf - 1) + ', ' + p.N + ') = ' + f1 + ' · gcd(' + (hf + 1) + ', ' + p.N + ') = ' + f2 + (f1 > 1 && f1 < p.N ? ' · ' + p.N + ' = ' + f1 + ' × ' + f2 : tr('：这个 a 拆不出因数，换一个 a', ': this a gives no factor, take another a'));
        }
        rows.push(line);
        rows.push(tr('已测 ' + S.runs + ' 次 · 各次分母的最小公倍数 = ', 'Measured ' + (S.runs === 1 ? 'once' : S.runs + ' times') + ' · least common multiple of the denominators = ') + S.lcm + (S.lcm >= p.N ? tr('，不小于 N：周期一定小于 N，所以至少有一次的分母是错的，按「清零」重来', ', which is not below N: the period is always below N, so at least one denominator was wrong; press Reset and start again') : ' · ' + p.a + '^' + S.lcm + ' mod ' + p.N + ' = ' + pfPow(p.a, S.lcm % p.r, p.N)));
      } else rows.push(tr('还没有测量', 'No measurement yet'));
      setRead(out, rows);
    }
    function restart() { S.y = -1; S.runs = 0; S.lcm = 1; S.x0 = 2; draw(); }
    sN.addEventListener('change', function () {          // each N starts from the settings Lab B uses for it
      var N = Number(sN.value);
      sa.input.max = String(bases(N).length - 1); sa.input.value = N === 15 ? '2' : '0'; stb.input.value = N === 15 ? '8' : N === 21 ? '9' : '11';
      restart();
    });
    sa.input.addEventListener('input', restart); stb.input.addEventListener('input', restart); clr.addEventListener('click', restart);
    meas.addEventListener('click', function () {
      var p = par(), xr = Math.floor(Math.random() * p.M), x0 = xr % p.r, u = Math.random(), acc = 0, y;
      for (y = 0; y < p.M; y++) { acc += pfComb(y, p.M, p.r, x0); if (u < acc) break; }
      S.x0 = x0; S.y = Math.min(y, p.M - 1); S.runs += 1;
      var d = pfGuess(S.y, p.M, p.N)[1]; if (S.lcm < p.N) S.lcm = S.lcm / pfGcd(S.lcm, d) * d;
      draw();
    });
    lifecycle(box, cv, draw);
  }

  /* ---------------------------------------------------------------------------------------
   * 28. The transmon: a Josephson junction with a large capacitor across it
   *     (Koch et al., Phys. Rev. A 76, 042319, 2007, arXiv:cond-mat/0703002, Eq. 2.1):
   *       H = 4·E_C·(n − n_g)² − E_J·cos φ
   *     In the charge basis |n⟩ (n = −30 … +30 Cooper pairs) cos φ joins n to n ± 1 with matrix element 1/2,
   *     so H is a symmetric tridiagonal matrix: diagonal 4·E_C·(n − n_g)², off-diagonal −E_J/2. Its lowest
   *     eigenvalues are found by bisection on the Sturm count, as in sim 22; energies are in units of E_C.
   *     For E_J ≫ E_C: E01 ≈ √(8·E_J·E_C) − E_C and α = E12 − E01 ≈ −E_C (their Eq. 2.11 and 2.12).
   *     The page's Lab A diagonalises the same matrix with numpy, so the numbers agree.
   * ------------------------------------------------------------------------------------- */
  var TM_NCUT = 30;
  function tmCount(ratio, ng, E) {                // how many eigenvalues lie below E
    var c = 0, q = 1, t2 = ratio * ratio / 4, n;
    for (n = -TM_NCUT; n <= TM_NCUT; n++) {
      q = 4 * (n - ng) * (n - ng) - E - (n > -TM_NCUT ? t2 / q : 0);
      if (q === 0) q = 1e-300;
      if (q < 0) c++;
    }
    return c;
  }
  function tmLevels(ratio, ng, k) {               // the lowest k eigenvalues, in units of E_C
    var out = [], j, it;
    for (j = 0; j < k; j++) {
      var lo = j ? out[j - 1] : -ratio - 1, hi = 4 * (j + 1) * (j + 1) + ratio + 1;
      for (it = 0; it < 52; it++) { var mid = (lo + hi) / 2; if (tmCount(ratio, ng, mid) > j) hi = mid; else lo = mid; }
      out.push((lo + hi) / 2);
    }
    return out;
  }
  /* Labels |0⟩, |1⟩, |2⟩ just above the right end of three lines; two lines closer than 12 px share one label. */
  function tmLabels(ctx, xs, ys, w, xmax) {
    font(ctx, 11); ctx.fillStyle = css('--ink');
    function lab(s, x, y) {                         // beside the end of the line when there is room, else above it
      if (x + 30 < xmax) { ctx.textAlign = 'left'; put(ctx, s, x + 5, y + 4, w, true); }
      else { ctx.textAlign = 'right'; put(ctx, s, x, y - 4, w, true); }
    }
    lab('|0⟩', xs[0], ys[0]);
    if (Math.abs(ys[1] - ys[2]) < 13) { ctx.textAlign = 'right'; put(ctx, '|1⟩, |2⟩', Math.max(xs[1], xs[2]), Math.min(ys[1], ys[2]) - 4, w, true); }
    else { lab('|1⟩', xs[1], ys[1]); lab('|2⟩', xs[2], ys[2]); }
  }
  function transmon(box) {
    var cv = makeCanvas(box, 0.44, 340, 600), ctx = cv.ctx;
    var row = el('div', { class: 'qsim-row' }); box.appendChild(row);
    var sr = slider(row, '能量比 E_J/E_C', 'Energy ratio E_J/E_C', 1, 100, 1, 50);
    var sg = slider(row, '偏置电荷 n_g', 'Offset charge n_g', 0, 0.5, 0.01, 0);
    var sc = slider(row, 'E_C/h（MHz）', 'E_C/h (MHz)', 100, 400, 10, 250);
    var out = readout(box);
    function draw() {
      var w = cv.size.w, h = cv.size.h, phone = w < PHONE, r = sr.v, ng = sg.v, ec = sc.v, i, m;
      var e = tmLevels(r, ng, 3), e01 = e[1] - e[0], e12 = e[2] - e[1];
      sr.out.textContent = String(r); sg.out.textContent = fmt(ng, 2); sc.out.textContent = String(ec);
      ctx.clearRect(0, 0, w, h);
      // left (top on a phone): the potential and the levels
      var lx0 = 46, lx1 = phone ? w - 12 : w * 0.5 - 18, ly1 = 52, ly0 = phone ? 268 : h - 34;
      var top = Math.max(r, e[2]), pad = 0.09 * (top + r), ylo = -r - pad * 0.5, yhi = top + pad;
      var LX = function (ph) { return lx0 + (ph + Math.PI) / (2 * Math.PI) * (lx1 - lx0); }, LY = function (v) { return ly0 - (v - ylo) / (yhi - ylo) * (ly0 - ly1); };
      font(ctx, 11); ctx.fillStyle = css('--ink-2'); ctx.textAlign = 'left';
      var t1 = tr('实线：势能 −E_J cos φ 和它的能级 · 虚线：抛物线（谐振子）', 'Solid: −E_J cos φ and its levels · dashed: the parabola (harmonic oscillator)');
      put(ctx, ctx.measureText(t1).width > (phone ? w : lx1) - 10 ? tr('实线：−E_J cos φ · 虚线：抛物线', 'Solid: −E_J cos φ · dashed: parabola') : t1, 8, 16, w);
      put(ctx, tr('能量（单位 E_C）', 'energy (in units of E_C)'), 8, 36, w);
      axes(ctx, lx0, ly0, lx1, ly1);
      ctx.textAlign = 'right'; ctx.fillText(num(-r, 0), lx0 - 5, LY(-r) + 4);
      if (Math.abs(LY(0) - LY(-r)) > 14) ctx.fillText('0', lx0 - 5, LY(0) + 4);
      if (LY(0) - LY(r) > 14 && LY(r) > ly1 + 4) ctx.fillText(num(r, 0), lx0 - 5, LY(r) + 4);
      ctx.textAlign = 'center'; ctx.fillText('−π', LX(-Math.PI) + 6, ly0 + 14); ctx.fillText('0', LX(0), ly0 + 14); ctx.fillText('π', LX(Math.PI) - 4, ly0 + 14);
      put(ctx, tr('结两侧的相位差 φ', 'phase difference φ across the junction'), (lx0 + lx1) / 2, ly0 + 28, w);
      ctx.save(); ctx.beginPath(); ctx.rect(lx0, ly1 - 2, lx1 - lx0, ly0 - ly1 + 4); ctx.clip();
      ctx.strokeStyle = css('--ink-3'); ctx.lineWidth = 1.2; ctx.setLineDash([5, 4]); ctx.beginPath();
      for (i = 0; i <= 120; i++) { var ph = -Math.PI + i * Math.PI / 60, vp = -r + r * ph * ph / 2; if (i) ctx.lineTo(LX(ph), LY(vp)); else ctx.moveTo(LX(ph), LY(vp)); }
      ctx.stroke();
      for (m = 0; m < 3; m++) {                                  // the equally spaced levels of the parabola
        var eh = -r + Math.sqrt(8 * r) * (m + 0.5), pt = Math.min(Math.PI, Math.sqrt(2 * (eh + r) / r));
        ctx.beginPath(); ctx.moveTo(LX(-pt), LY(eh)); ctx.lineTo(LX(pt), LY(eh)); ctx.stroke();
      }
      ctx.setLineDash([]); ctx.strokeStyle = css('--ink-2'); ctx.lineWidth = 1.6; ctx.beginPath();
      for (i = 0; i <= 120; i++) { var ph2 = -Math.PI + i * Math.PI / 60; if (i) ctx.lineTo(LX(ph2), LY(-r * Math.cos(ph2))); else ctx.moveTo(LX(ph2), LY(-r * Math.cos(ph2))); }
      ctx.stroke();
      ctx.restore();
      var xs = [], ys = [];
      ctx.strokeStyle = css('--qu'); ctx.lineWidth = 2.2;
      for (m = 0; m < 3; m++) {                                  // the levels of the cosine well, between its turning points
        var tp = e[m] < r ? Math.acos(Math.max(-1, Math.min(1, -e[m] / r))) : Math.PI;
        tp = Math.max(tp, 0.22);
        ctx.beginPath(); ctx.moveTo(LX(-tp), LY(e[m])); ctx.lineTo(LX(tp), LY(e[m])); ctx.stroke();
        xs.push(LX(tp)); ys.push(LY(e[m]));
      }
      tmLabels(ctx, xs, ys, w, lx1);
      ctx.strokeStyle = css('--ink'); ctx.lineWidth = 1; font(ctx, 11); ctx.fillStyle = css('--ink');
      if (ys[0] - ys[1] > 18) {
        arrowTo(ctx, LX(0) - 16, ys[0] - 2, LX(0) - 16, ys[1] + 2, 6); arrowTo(ctx, LX(0) - 16, ys[1] + 2, LX(0) - 16, ys[0] - 2, 6);
        ctx.fillStyle = css('--ink'); ctx.textAlign = 'right'; put(ctx, 'E01', LX(0) - 22, (ys[0] + ys[1]) / 2 + 4, w, true);
      }
      if (ys[1] - ys[2] > 18) {
        ctx.strokeStyle = css('--ink');
        arrowTo(ctx, LX(0) + 16, ys[1] - 2, LX(0) + 16, ys[2] + 2, 6); arrowTo(ctx, LX(0) + 16, ys[2] + 2, LX(0) + 16, ys[1] - 2, 6);
        ctx.fillStyle = css('--ink'); ctx.textAlign = 'left'; put(ctx, 'E12', LX(0) + 22, (ys[1] + ys[2]) / 2 + 4, w, true);
      }
      // right (bottom on a phone): the three levels against the offset charge
      var rx0 = phone ? 46 : w * 0.5 + 52, rx1 = w - 14, ry1 = phone ? 352 : 52, ry0 = h - 34, NG = 20, lev = [], lo = 1e9, hi = -1e9;
      for (i = 0; i <= NG; i++) { var ee = tmLevels(r, 0.5 * i / NG, 3); lev.push(ee); lo = Math.min(lo, ee[0]); hi = Math.max(hi, ee[2]); }
      var span = Math.max(hi - lo, 1e-6), RX = function (g) { return rx0 + g * (rx1 - rx0 - 6); }, RY = function (v) { return ry0 - 8 - (v - lo) / span * (ry0 - ry1 - 26); };
      font(ctx, 11); ctx.fillStyle = css('--ink-2'); ctx.textAlign = 'left';
      put(ctx, tr('同样三个能级随偏置电荷 n_g 的变化', 'The same three levels against the offset charge n_g'), phone ? 8 : rx0 - 44, phone ? ry1 - 26 : 16, w);
      axes(ctx, rx0, ry0, rx1, ry1);
      ctx.textAlign = 'right'; ctx.fillText(num(lo, 1), rx0 - 5, RY(lo) + 4); ctx.fillText(num(hi, 1), rx0 - 5, RY(hi) + 4);
      ctx.textAlign = 'center'; ctx.fillText('0', RX(0), ry0 + 14); ctx.fillText('0.5', RX(0.5), ry0 + 14); ctx.fillText('1', RX(1), ry0 + 14);
      put(ctx, 'n_g', (RX(0.5) + RX(1)) / 2, ry0 + 28, w);
      ctx.strokeStyle = css('--qu'); ctx.lineWidth = 2;
      for (m = 0; m < 3; m++) {
        ctx.beginPath();
        for (i = 0; i <= 2 * NG; i++) { var gi = i <= NG ? i : 2 * NG - i, yy = RY(lev[gi][m]); if (i) ctx.lineTo(RX(i / (2 * NG)), yy); else ctx.moveTo(RX(0), yy); }
        ctx.stroke();
      }
      ctx.strokeStyle = css('--ink-3'); ctx.lineWidth = 1; ctx.setLineDash([3, 3]); ctx.beginPath(); ctx.moveTo(RX(ng), ry0); ctx.lineTo(RX(ng), ry1); ctx.stroke(); ctx.setLineDash([]);
      ctx.fillStyle = css('--ink');
      for (m = 0; m < 3; m++) { ctx.beginPath(); ctx.arc(RX(ng), RY(e[m]), 4, 0, 7); ctx.fill(); }
      tmLabels(ctx, [rx1 - 2, rx1 - 2, rx1 - 2], [RY(lev[0][0]), RY(lev[0][1]), RY(lev[0][2])], w, rx1);
      // the numbers
      var e0 = tmLevels(r, 0, 2), eh2 = tmLevels(r, 0.5, 2), disp = Math.abs((eh2[1] - eh2[0]) - (e0[1] - e0[0])) / (e0[1] - e0[0]);
      var f01 = e01 * ec / 1000, f12 = e12 * ec / 1000, tk = H * f01 * 1e9 / KB, x20 = tk / 0.02, pth = Math.exp(-x20) / (1 + Math.exp(-x20)), sg2 = e12 > e01 ? '+' : '';
      cv.cv.setAttribute('aria-label', tr('transmon 的能级：E_J/E_C = ', 'Transmon levels: E_J/E_C = ') + r + ', n_g = ' + fmt(ng, 2) + ', E01 = ' + fmt(e01, 4) + ' E_C, E12 = ' + fmt(e12, 4) + ' E_C');
      setRead(out, [
        'E_J/E_C = ' + r + ' · n_g = ' + fmt(ng, 2) + ' · E01 = ' + fmt(e01, 4) + ' E_C · E12 = ' + fmt(e12, 4) + ' E_C · α = E12 − E01 = ' + sg2 + num(e12 - e01, 4) + ' E_C',
        tr('比值很大时的公式：E01 ≈ √(8E_J/E_C) − 1 = ', 'Formula for a large ratio: E01 ≈ √(8E_J/E_C) − 1 = ') + fmt(Math.sqrt(8 * r) - 1, 4) + ' E_C · α ≈ −1 E_C' + tr(' · 抛物线（谐振子）：间距全是 ', ' · parabola (harmonic oscillator): every spacing is ') + fmt(Math.sqrt(8 * r), 4) + ' E_C, α = 0',
        'E_C/h = ' + ec + ' MHz: f01 = ' + fmt(f01, 4) + ' GHz · f12 = ' + fmt(f12, 4) + ' GHz · α/h = ' + sg2 + num((f12 - f01) * 1000, 1) + ' MHz',
        'h·f01/k_B = ' + fmt(tk, 4) + ' K' + tr(' · 在 20 mK 热平衡时处在 |1⟩ 的概率（只算最低两级）', ' · chance of |1⟩ in thermal equilibrium at 20 mK (lowest two levels only) ') + (pth < 5e-7 ? sci10(pth, 1) : fmt(pth, 6)),
        tr('n_g 从 0 变到 0.5 时 E01 的相对变化：', 'Relative change of E01 as n_g goes from 0 to 0.5: ') + (disp < 1e-12 ? tr('小于 ', 'below ') + '10⁻¹²' : sci10(disp, 2))
      ]);
    }
    [sr, sg, sc].forEach(function (s) { s.input.addEventListener('input', draw); });
    lifecycle(box, cv, draw);
  }

  /* ---------------------------------------------------------------------------------------
   * 29. The repetition code as a warm-up: one bit sent as d copies (d odd), each copy flipped with
   *     probability p, read back by majority vote. The vote is wrong when (d + 1)/2 or more copies flip:
   *       P_fail(d, p) = Σ_{k = (d+1)/2}^{d} C(d, k)·p^k·(1 − p)^(d − k)
   *     For d = 3 this is 3p²(1 − p) + p³ = 3p² − 2p³, below p exactly when p < 1/2.
   * ------------------------------------------------------------------------------------- */
  function rcFail(d, p) {
    var s = 0, c = 1, k;
    for (k = 0; k <= d; k++) {
      if (2 * k > d) s += c * Math.pow(p, k) * Math.pow(1 - p, d - k);
      c = c * (d - k) / (k + 1);
    }
    return s;
  }
  function rcShow(x) { return x >= 0.001 ? fmt(x, 6) : sci10(x, 3); }
  function repcode(box) {
    var cv = makeCanvas(box, 0.36, 300, 610), ctx = cv.ctx;
    var row = el('div', { class: 'qsim-row' }); box.appendChild(row);
    var sd = slider(row, '份数 d', 'Copies d', 1, 25, 2, 3);
    var sp = slider(row, '每份翻转的概率 p（%）', 'Flip probability p of each copy (%)', 0.5, 60, 0.5, 10);
    var row2 = el('div', { class: 'qsim-row' }); box.appendChild(row2);
    var one = button(row2, '发送一次', 'Send once'), many = button(row2, '发送 10000 次', 'Send 10,000 times'), clr = button(row2, '清零', 'Reset');
    var out = readout(box);
    var S = { bits: null, n: 0, k: 0 };
    function shotOnce(d, p) {
      var b = [], f = 0, i;
      for (i = 0; i < d; i++) { var x = Math.random() < p ? 1 : 0; b.push(x); f += x; }
      S.bits = b; S.n += 1; if (2 * f > d) S.k += 1;
    }
    function draw() {
      var w = cv.size.w, h = cv.size.h, phone = w < PHONE, d = sd.v, p = sp.v / 100, i, j, pf = rcFail(d, p);
      sd.out.textContent = String(d); sp.out.textContent = fmt(sp.v, 1) + '%';
      ctx.clearRect(0, 0, w, h);
      // the copies
      var lw = phone ? w : w * 0.46, cw = Math.min(30, (lw - 28) / d), x0 = 14, nf = 0;
      font(ctx, 11); ctx.fillStyle = css('--ink-2'); ctx.textAlign = 'left';
      var t1 = tr('逻辑比特 0 抄成 d 份；每份各以概率 p 翻转；接收方按多数表决', 'Logical bit 0 sent as d copies; each flips with probability p; the receiver takes a majority vote');
      put(ctx, ctx.measureText(t1).width > w - 16 ? tr('0 抄成 d 份，各以概率 p 翻转', 'd copies of 0, each flips with chance p') : t1, 8, 16, w);
      [tr('发出', 'sent'), tr('收到', 'received')].forEach(function (lab, rowi) {
        var y = 44 + rowi * 62;
        font(ctx, 11); ctx.fillStyle = css('--ink-2'); ctx.textAlign = 'left'; ctx.fillText(lab, x0, y);
        for (j = 0; j < d; j++) {
          var bit = rowi && S.bits ? S.bits[j] : 0, flipped = rowi === 1 && bit === 1, shown = rowi === 0 || S.bits;
          ctx.fillStyle = flipped ? css('--qu') : css('--surface'); ctx.strokeStyle = flipped ? css('--qu') : css('--ink-3'); ctx.lineWidth = 1;
          ctx.fillRect(x0 + j * cw + 1, y + 8, cw - 2, 26); ctx.strokeRect(x0 + j * cw + 1.5, y + 8.5, cw - 3, 25);
          if (shown) { font(ctx, Math.max(8, Math.min(14, cw - 3)), true); ctx.textAlign = 'center'; ctx.fillStyle = flipped ? css('--surface') : css('--ink'); ctx.fillText(String(bit), x0 + j * cw + cw / 2, y + 26); }
        }
      });
      if (S.bits) for (j = 0; j < d; j++) nf += S.bits[j];
      font(ctx, 12); ctx.textAlign = 'left'; ctx.fillStyle = css('--ink');
      var vote = 2 * nf > d ? 1 : 0;
      put(ctx, !S.bits ? tr('还没有发送', 'Nothing sent yet') : tr('翻转 ' + nf + ' 份 · 多数表决得到 ' + vote + (vote ? ' ✗ 出错' : ' ✓ 正确'), nf + (nf === 1 ? ' copy' : ' copies') + ' flipped · the vote gives ' + vote + (vote ? ' ✗ wrong' : ' ✓ right')), x0, 164, w);
      // the tally so far: a bar whose coloured part is the fraction of wrong votes; the tick marks the exact probability
      var bx0 = x0, bx1 = lw - 14, by = 190;
      ctx.fillStyle = css('--surface'); ctx.fillRect(bx0, by, bx1 - bx0, 18);
      if (S.n) { ctx.fillStyle = css('--qu'); ctx.fillRect(bx0, by, (bx1 - bx0) * S.k / S.n, 18); }
      ctx.strokeStyle = css('--ink-3'); ctx.lineWidth = 1; ctx.strokeRect(bx0 + 0.5, by + 0.5, bx1 - bx0 - 1, 17);
      ctx.fillStyle = css('--ink'); ctx.beginPath(); ctx.moveTo(bx0 + (bx1 - bx0) * pf, by + 18); ctx.lineTo(bx0 + (bx1 - bx0) * pf - 5, by + 27); ctx.lineTo(bx0 + (bx1 - bx0) * pf + 5, by + 27); ctx.closePath(); ctx.fill();
      font(ctx, 11); ctx.fillStyle = css('--ink-2'); ctx.textAlign = 'left';
      put(ctx, tr('彩色：出错的 ' + S.k + ' 次（共 ' + S.n + ' 次）· ▲ 精确概率', 'Colour: the ' + S.k + ' wrong of ' + S.n + ' sent · ▲ the exact chance'), bx0, by + 42, w);
      // the exact failure probability against p
      var px0 = (phone ? 0 : lw) + 46, px1 = w - 14, py1 = phone ? 286 : 52, py0 = h - 36;
      var PX = function (v) { return px0 + v / 0.6 * (px1 - px0 - 4); }, PY = function (v) { return py0 - v * (py0 - py1 - 4); };
      font(ctx, 11); ctx.fillStyle = css('--ink-2'); ctx.textAlign = 'left';
      var t2 = tr('表决出错的概率 · 灰线：d = 1, 3, 5, 9, 25 · 彩色：你选的 d', 'Chance that the vote is wrong · grey: d = 1, 3, 5, 9, 25 · colour: your d');
      put(ctx, ctx.measureText(t2).width > w - px0 + 30 ? tr('表决出错的概率 · 灰线 d = 1, 3, 5, 9, 25', 'Chance of a wrong vote · grey: d = 1 … 25') : t2, px0 - 38, py1 - 14, w);
      axes(ctx, px0, py0, px1, py1);
      ctx.textAlign = 'right'; ctx.fillText('0', px0 - 5, PY(0) + 4); ctx.fillText('0.5', px0 - 5, PY(0.5) + 4); ctx.fillText('1', px0 - 5, PY(1) + 6);
      ctx.textAlign = 'center';
      [0, 0.1, 0.2, 0.3, 0.4, 0.5, 0.6].forEach(function (v) { ctx.fillText(v === 0 ? '0' : Math.round(v * 100) + '%', PX(v), py0 + 14); });
      put(ctx, tr('每份翻转的概率 p', 'flip probability p of each copy'), (px0 + px1) / 2, py0 + 29, w);
      ctx.strokeStyle = css('--ink-3'); ctx.lineWidth = 1; ctx.setLineDash([3, 3]);
      ctx.beginPath(); ctx.moveTo(PX(0.5), py0); ctx.lineTo(PX(0.5), py1); ctx.moveTo(px0, PY(0.5)); ctx.lineTo(px1, PY(0.5)); ctx.stroke(); ctx.setLineDash([]);
      [1, 3, 5, 9, 25].concat([d]).forEach(function (dd, idx) {
        var mine = idx === 5;
        ctx.strokeStyle = mine ? css('--qu') : css('--ink-3'); ctx.lineWidth = mine ? 2.4 : 1; ctx.beginPath();
        for (i = 0; i <= 120; i++) { var v = i * 0.005, y = PY(rcFail(dd, v)); if (i) ctx.lineTo(PX(v), y); else ctx.moveTo(PX(v), y); }
        ctx.stroke();
      });
      ctx.fillStyle = css('--ink-3'); ctx.beginPath(); ctx.arc(PX(p), PY(p), 3.5, 0, 7); ctx.fill();
      ctx.fillStyle = css('--qu'); ctx.beginPath(); ctx.arc(PX(p), PY(pf), 5, 0, 7); ctx.fill();
      if (S.n >= 100) {                                           // the measured fraction with a bar of one standard error
        var fr = S.k / S.n, se = Math.sqrt(Math.max(fr * (1 - fr), 1e-12) / S.n);
        ctx.strokeStyle = css('--ink'); ctx.lineWidth = 1.4;
        ctx.beginPath(); ctx.moveTo(PX(p), PY(Math.min(1, fr + se))); ctx.lineTo(PX(p), PY(Math.max(0, fr - se))); ctx.stroke();
        ctx.beginPath(); ctx.arc(PX(p), PY(fr), 7, 0, 7); ctx.stroke();
      }
      cv.cv.setAttribute('aria-label', tr('重复码：d = ', 'Repetition code: d = ') + d + ', p = ' + fmt(p, 3) + tr('，表决出错的概率 ', ', chance of a wrong vote ') + rcShow(pf));
      var t = (d + 1) / 2, lead = 1, cmp;
      for (i = 0; i < t; i++) lead = lead * (d - i) / (i + 1);
      lead *= Math.pow(p, t);
      if (d === 1 || Math.abs(pf - p) < 1e-12) cmp = tr('，和不编码一样', ', the same as a bare bit');
      else if (pf < p) cmp = tr('，是不编码（p = ' + fmt(p, 3) + '）的 1/' + (p / pf >= 100 ? sci10(p / pf, 2) : fmt(p / pf, 2)), ', ' + (p / pf >= 100 ? sci10(p / pf, 2) : fmt(p / pf, 2)) + ' times smaller than for a bare bit (p = ' + fmt(p, 3) + ')');
      else cmp = tr('，比不编码（p = ' + fmt(p, 3) + '）还大，是它的 ' + fmt(pf / p, 3) + ' 倍', ', ' + fmt(pf / p, 3) + ' times larger than for a bare bit (p = ' + fmt(p, 3) + ')');
      var rows = [
        'd = ' + d + ' · p = ' + fmt(p, 3) + tr(' · 至少 ' + t + ' 份翻转，表决就出错', ' · the vote is wrong when at least ' + t + (t === 1 ? ' copy flips' : ' copies flip')),
        tr('表决出错的概率（精确）', 'Chance that the vote is wrong (exact) ') + (d === 3 ? '3p² − 2p³ = ' : '= ') + rcShow(pf) + cmp,
        tr('只留首项：', 'Leading term alone: ') + 'C(' + d + ', ' + t + ')·p^' + t + ' = ' + (lead > 1 ? fmt(lead, 2) + tr('，比 1 还大：p 这么大时这一项不再有意义', ', which is above 1: at so large a p this term means nothing') : rcShow(lead) + tr('（p 很小时才准）', ' (good only when p is small)'))
      ];
      if (S.n) {
        var f2 = S.k / S.n, s2 = Math.sqrt(f2 * (1 - f2) / S.n);
        rows.push(tr('已发送 ' + S.n + ' 次，表决出错 ' + S.k + ' 次：', 'Sent ' + (S.n === 1 ? 'once' : S.n + ' times') + ', vote wrong ' + (S.k === 1 ? 'once' : S.k + ' times') + ': ') + fmt(f2, 5) + (S.k && S.k < S.n ? ' ± ' + fmt(s2, 5) + tr('（± 是一个标准误差）', ' (± is one standard error)') : ''));
      } else rows.push(tr('还没有发送', 'Nothing sent yet'));
      setRead(out, rows);
    }
    function restart() { S.bits = null; S.n = 0; S.k = 0; draw(); }
    sd.input.addEventListener('input', restart); sp.input.addEventListener('input', restart); clr.addEventListener('click', restart);
    one.addEventListener('click', function () { shotOnce(sd.v, sp.v / 100); draw(); });
    many.addEventListener('click', function () { var i, d = sd.v, p = sp.v / 100; for (i = 0; i < 10000; i++) shotOnce(d, p); draw(); });
    lifecycle(box, cv, draw);
  }

  /* ---------------------------------------------------------------------------------------
   * 30. The rotated surface code under the simplest noise: independent X errors with probability p on
   *     each data qubit, and checks that are read without error (one round). This is the model of the
   *     page's Lab B, not the circuit-level noise of a real machine.
   *     Geometry: data qubit (r, c) has the number r·d + c. Plaquette (i, j), i, j = 0 … d, covers rows
   *     i − 1, i and columns j − 1, j; it is an X check when i + j is even, else a Z check. The four
   *     corners are dropped; of the two-qubit plaquettes the top and bottom edges keep the X checks, the
   *     left and right edges the Z checks. That leaves d² − 1 checks on d² data qubits.
   *     Decoder (minimum-weight matching, exact for these sizes): the lit Z checks are paired with each
   *     other or with the top or bottom edge so that the fewest data qubits are flipped. After the
   *     correction an odd number of X on row 0 is a logical X error.
   * ------------------------------------------------------------------------------------- */
  function scBuild(d) {
    var n = d * d, zc = [], xc = [], i, j, r, c, q, k, s;
    for (i = 0; i <= d; i++) for (j = 0; j <= d; j++) {
      var qs = [];
      for (r = i - 1; r <= i; r++) for (c = j - 1; c <= j; c++) if (r >= 0 && r < d && c >= 0 && c < d) qs.push(r * d + c);
      if (qs.length < 2) continue;                               // no check on the four corners
      var isX = (i + j) % 2 === 0;
      if (qs.length === 2 && ((i === 0 || i === d) !== isX)) continue;
      (isX ? xc : zc).push({ q: qs, i: i, j: j });
    }
    var nz = zc.length, TOP = nz, BOT = nz + 1, owner = [], adj = [], dist = [], path = [], bd = [], bp = [];
    for (q = 0; q < n; q++) owner.push([]);
    zc.forEach(function (z, kk) { z.q.forEach(function (qq) { owner[qq].push(kk); }); });
    for (k = 0; k < nz + 2; k++) adj.push([]);
    for (q = 0; q < n; q++) {                                    // graph: the Z checks and two edges are nodes, each data qubit is a link
      var a = owner[q][0], b = owner[q].length === 2 ? owner[q][1] : (q < d ? TOP : BOT);
      adj[a].push([b, q]); adj[b].push([a, q]);
    }
    for (s = 0; s < nz; s++) {                                   // breadth-first search; a path is kept as the bits of an integer
      var ds = [], ps = [], queue = [s], head = 0;
      for (k = 0; k < nz + 2; k++) { ds.push(-1); ps.push(0); }
      ds[s] = 0;
      while (head < queue.length) {
        var u = queue[head++];
        if (u >= nz) continue;                                   // never through an edge
        for (k = 0; k < adj[u].length; k++) {
          var v = adj[u][k][0];
          if (ds[v] < 0) { ds[v] = ds[u] + 1; ps[v] = ps[u] ^ (1 << adj[u][k][1]); queue.push(v); }
        }
      }
      dist.push(ds); path.push(ps);
      bd.push(Math.min(ds[TOP], ds[BOT])); bp.push(ds[TOP] <= ds[BOT] ? ps[TOP] : ps[BOT]);
    }
    function decode(defects) {                                   // → the data qubits to flip, as bits
      var m = defects.length, full = (1 << m) - 1, W = new Int16Array(full + 1), Cq = new Int32Array(full + 1), mask, jj;
      for (mask = 1; mask <= full; mask++) {
        var lowest = 0; while (!((mask >> lowest) & 1)) lowest++;
        var rest = mask & ~(1 << lowest), di = defects[lowest], wb = W[rest] + bd[di], cb = Cq[rest] ^ bp[di];
        for (jj = lowest + 1; jj < m; jj++) if ((rest >> jj) & 1) {
          var r2 = rest & ~(1 << jj), w2 = W[r2] + dist[di][defects[jj]];
          if (w2 < wb) { wb = w2; cb = Cq[r2] ^ path[di][defects[jj]]; }
        }
        W[mask] = wb; Cq[mask] = cb;
      }
      return Cq[full];
    }
    function syndrome(err) {                                     // bits of err → the lit Z checks, as bits
      var sy = 0, kk, t, par;
      for (kk = 0; kk < nz; kk++) { par = 0; for (t = 0; t < zc[kk].q.length; t++) par ^= (err >> zc[kk].q[t]) & 1; sy |= par << kk; }
      return sy;
    }
    function par0(bits) { var x = bits & ((1 << d) - 1), pz = 0; while (x) { pz ^= 1; x &= x - 1; } return pz; }
    // for every syndrome: the parity on row 0 of the decoder's correction; then count the failing error patterns by weight
    var NS = 1 << nz, cdec = new Uint8Array(NS), F = [], w;
    for (s = 0; s < NS; s++) { var df = []; for (k = 0; k < nz; k++) if ((s >> k) & 1) df.push(k); cdec[s] = par0(decode(df)); }
    var rowsN = NS * 2, cnt = new Float64Array(rowsN * (n + 1)), idx;
    cnt[0] = 1;
    for (q = 0; q < n; q++) {
      var flip = 2 * syndrome(1 << q) + (q < d ? 1 : 0), nxt = cnt.slice();
      for (idx = 0; idx < rowsN; idx++) for (w = 0; w <= q; w++) { var val = cnt[idx * (n + 1) + w]; if (val) nxt[(idx ^ flip) * (n + 1) + w + 1] += val; }
      cnt = nxt;
    }
    for (w = 0; w <= n; w++) F.push(0);
    for (idx = 0; idx < rowsN; idx++) if ((idx & 1) !== cdec[idx >> 1]) for (w = 0; w <= n; w++) F[w] += cnt[idx * (n + 1) + w];
    function fail(p) { var sum = 0, ww; for (ww = 0; ww <= n; ww++) if (F[ww]) sum += F[ww] * Math.pow(p, ww) * Math.pow(1 - p, n - ww); return sum; }
    return { d: d, n: n, zc: zc, xc: xc, decode: decode, syndrome: syndrome, par0: par0, cdec: cdec, F: F, fail: fail };
  }
  var SC = {};
  function scCode(d) { if (!SC[d]) SC[d] = scBuild(d); return SC[d]; }
  function scList(bits, n) { var a = [], q; for (q = 0; q < n; q++) if ((bits >> q) & 1) a.push(q); return a; }
  function surface(box) {
    var cv = makeCanvas(box, 0.47, 400, 700), ctx = cv.ctx;
    cv.cv.style.cursor = 'pointer';
    var row = el('div', { class: 'qsim-row' }); box.appendChild(row);
    var sd = select(row, '码距 d', 'Distance d', [{ value: '3', label: '3' }, { value: '5', label: '5' }], '3');
    var sp = slider(row, '每个数据 qubit 出 X 错误的概率 p（%）', 'Chance p of an X error on each data qubit (%)', 0.5, 20, 0.5, 5);
    var row2 = el('div', { class: 'qsim-row' }); box.appendChild(row2);
    var rnd = button(row2, '随机撒错误', 'Random errors'), dec = button(row2, '解码', 'Decode'), many = button(row2, '随机试 10000 次', '10,000 random trials'), clr = button(row2, '清空', 'Clear');
    var out = readout(box);
    var S = { err: 0, corr: -1, n: 0, k: 0, geo: null, cross: 0 };
    function draw() {
      var w = cv.size.w, h = cv.size.h, phone = w < PHONE, d = Number(sd.value), code = scCode(d), c3 = scCode(3), c5 = scCode(5), p = sp.v / 100, i, q;
      sp.out.textContent = fmt(sp.v, 1) + '%';
      if (!S.cross) { var lo = 0.03, hi = 0.2; for (i = 0; i < 40; i++) { var mid = (lo + hi) / 2; if (c5.fail(mid) < c3.fail(mid)) lo = mid; else hi = mid; } S.cross = (lo + hi) / 2; }
      ctx.clearRect(0, 0, w, h);
      // the lattice
      var lw = phone ? w : w * 0.47, lh = phone ? 384 : h, side = Math.min(lw - 24, lh - 96), u = side / (d + 1), ox = (lw - side) / 2, oy = 30, rq = Math.min(13, u * 0.26);
      S.geo = { ox: ox, oy: oy, u: u, d: d };
      var QX = function (qq) { return ox + (qq % d + 1) * u; }, QY = function (qq) { return oy + (Math.floor(qq / d) + 1) * u; };
      font(ctx, 11); ctx.fillStyle = css('--ink-2'); ctx.textAlign = 'left';
      var t1 = tr('点一个数据 qubit（圆圈）放上或拿掉 X 错误；Z 校验旁有奇数个 X 就亮', 'Click a data qubit (circle) to put or remove an X error; a Z check lights when an odd number of its qubits carry an X');
      put(ctx, ctx.measureText(t1).width > w - 16 ? tr('点圆圈放 X 错误；Z 校验遇奇数个 X 就亮', 'Click a circle: X error. Odd count lights a Z check') : t1, 8, 16, w);
      var syn = code.syndrome(S.err), shown = S.corr >= 0 ? S.err ^ S.corr : S.err;
      function plaq(pl, isZ, k) {
        var lit = isZ && ((syn >> k) & 1), x = ox + pl.j * u, y = oy + pl.i * u;
        ctx.globalAlpha = lit ? 0.85 : isZ ? 0.16 : 0.1; ctx.fillStyle = isZ ? css('--qu') : css('--ink-3');
        ctx.beginPath();
        if (pl.q.length === 4) ctx.rect(x, y, u, u);
        else if (pl.i === 0) ctx.arc(x + u / 2, y + u, u / 2, Math.PI, 2 * Math.PI);
        else if (pl.i === d) ctx.arc(x + u / 2, y, u / 2, 0, Math.PI);
        else if (pl.j === 0) ctx.arc(x + u, y + u / 2, u / 2, Math.PI / 2, 1.5 * Math.PI);
        else ctx.arc(x, y + u / 2, u / 2, -Math.PI / 2, Math.PI / 2);
        ctx.fill(); ctx.globalAlpha = 1;
        var tx = pl.q.length === 4 ? x + u / 2 : pl.j === 0 ? x + u * 0.74 : pl.j === d && pl.i > 0 && pl.i < d ? x + u * 0.26 : x + u / 2;
        var ty = pl.q.length === 4 ? y + u / 2 : pl.i === 0 ? y + u * 0.74 : pl.i === d ? y + u * 0.26 : y + u / 2;
        font(ctx, lit ? 12 : 10, true); ctx.textAlign = 'center'; ctx.fillStyle = lit ? css('--surface') : isZ ? css('--qu') : css('--ink-3');
        ctx.fillText(isZ ? 'Z' : 'X', tx, ty + 4);
      }
      code.xc.forEach(function (pl) { plaq(pl, false, 0); });
      code.zc.forEach(function (pl, k) { plaq(pl, true, k); });
      for (q = 0; q < code.n; q++) {
        var isErr = (S.err >> q) & 1, isCor = S.corr >= 0 && ((S.corr >> q) & 1), left = (shown >> q) & 1;
        ctx.beginPath(); ctx.arc(QX(q), QY(q), rq, 0, 7);
        ctx.fillStyle = left ? css('--ink') : css('--surface'); ctx.fill();
        ctx.strokeStyle = isCor ? css('--qu') : css('--ink-2'); ctx.lineWidth = isCor ? 3 : 1.2; ctx.stroke();
        font(ctx, left || (isErr && isCor) ? Math.min(13, rq + 2) : Math.min(10, rq), true); ctx.textAlign = 'center'; ctx.fillStyle = left ? css('--surface') : isErr && isCor ? css('--qu') : css('--ink-2');
        ctx.fillText(left ? 'X' : isErr && isCor ? '✓' : String(q), QX(q), QY(q) + (left || (isErr && isCor) ? 4.5 : 3.5));
      }
      var errs = scList(S.err, code.n), nlit = scList(syn, code.zc.length).length, verdict = '', vline = '';
      if (S.corr >= 0) {
        var resid = S.err ^ S.corr, bad = code.par0(resid);
        verdict = bad ? tr('✗ 逻辑错误：剩下一条贯通上下的 X 链', '✗ Logical error: an X chain from top to bottom is left') : tr('✓ 纠正成功', '✓ Corrected');
        vline = tr('解码器翻转 qubit：', 'The decoder flips qubit' + (scList(S.corr, code.n).length === 1 ? ': ' : 's: ')) + (scList(S.corr, code.n).join(', ') || tr('无', 'none')) + tr(' · 剩下的 X：', ' · X left over: ') + (scList(resid, code.n).join(', ') || tr('无', 'none')) +
          (bad ? tr('：一条从上边到下边的 X 链，这是一个逻辑 X 错误 ✗', ': an X chain from the top edge to the bottom edge, which is a logical X error ✗') : resid ? tr('：正好是 X 校验的乘积，对编码的态没有任何作用 ✓', ': exactly a product of X checks, which does nothing to the encoded state ✓') : tr('：完全纠正 ✓', ': corrected exactly ✓'));
      } else {
        verdict = nlit ? tr('亮了 ' + nlit + ' 个 Z 校验，按「解码」', nlit + (nlit === 1 ? ' Z check is lit' : ' Z checks are lit') + ': press Decode') : errs.length ? tr('有 X 错误，却没有校验亮：按「解码」', 'X errors, yet no check is lit: press Decode') : tr('没有错误', 'No error');
        vline = tr('按「解码」，看解码器怎么猜', 'Press Decode to see what the decoder guesses');
      }
      font(ctx, 12); ctx.fillStyle = css('--ink'); ctx.textAlign = 'center'; put(ctx, verdict, lw / 2, oy + side + 14, w);
      font(ctx, 11); ctx.fillStyle = css('--ink-2');
      var k1 = tr('实心圆里的 X：留在码上的 X', 'Filled circle: an X left on the code'), k2 = tr('粗圈：解码器翻转过的 qubit', 'thick ring: flipped by the decoder');
      if (ctx.measureText(k1 + ' · ' + k2).width > lw - 12) { put(ctx, k1, lw / 2, oy + side + 34, w); put(ctx, k2, lw / 2, oy + side + 50, w); }
      else put(ctx, k1 + ' · ' + k2, lw / 2, oy + side + 36, w);
      // logical error against p, both distances, exact for this decoder
      var px0 = (phone ? 0 : lw) + 52, px1 = w - 14, py1 = phone ? lh + 56 : 52, py0 = h - 36, LMIN = Math.log(0.005), LMAX = Math.log(0.2);
      var PX = function (v) { return px0 + (Math.log(v) - LMIN) / (LMAX - LMIN) * (px1 - px0 - 6); }, PY = function (v) { return py0 - (Math.log10(Math.max(v, 1e-5)) + 5) / 5 * (py0 - py1 - 4); };
      font(ctx, 11); ctx.fillStyle = css('--ink-2'); ctx.textAlign = 'left';
      var t2 = tr('解码后仍出逻辑错误的概率 ε（这个解码器的精确值；两轴都是对数）', 'Chance ε of a logical error after decoding (exact for this decoder; both axes logarithmic)');
      put(ctx, ctx.measureText(t2).width > w - px0 + 36 ? tr('逻辑错误概率 ε（对数坐标）', 'Logical error ε (logarithmic axes)') : t2, px0 - 44, py1 - 14, w);
      axes(ctx, px0, py0, px1, py1);
      ctx.textAlign = 'right';
      for (i = -5; i <= 0; i++) ctx.fillText(i === 0 ? '1' : pow10(i), px0 - 5, PY(Math.pow(10, i)) + 4);
      ctx.textAlign = 'center';
      [0.005, 0.01, 0.02, 0.05, 0.1, 0.2].forEach(function (v) { ctx.fillText((v * 100) + '%', PX(v), py0 + 14); ctx.fillRect(PX(v) - 0.5, py0, 1, 4); });
      put(ctx, tr('每个数据 qubit 出错的概率 p', 'error probability p of each data qubit'), (px0 + px1) / 2, py0 + 29, w);
      ctx.strokeStyle = css('--ink-3'); ctx.lineWidth = 1; ctx.setLineDash([5, 4]); ctx.beginPath(); ctx.moveTo(PX(0.005), PY(0.005)); ctx.lineTo(PX(0.2), PY(0.2)); ctx.stroke();
      ctx.setLineDash([3, 3]); ctx.beginPath(); ctx.moveTo(PX(S.cross), py0); ctx.lineTo(PX(S.cross), py1 + 14); ctx.stroke(); ctx.setLineDash([]);
      ctx.fillStyle = css('--ink-2'); ctx.textAlign = 'center'; put(ctx, fmt(S.cross * 100, 2) + '%', PX(S.cross), py1 + 10, w);
      [c3, c5].forEach(function (cc) {
        var mine = cc.d === d;
        ctx.strokeStyle = mine ? css('--qu') : css('--ink-2'); ctx.lineWidth = mine ? 2.4 : 1.3; ctx.beginPath();
        for (i = 0; i <= 80; i++) { var v = Math.exp(LMIN + i / 80 * (LMAX - LMIN)), y = PY(cc.fail(v)); if (i) ctx.lineTo(PX(v), y); else ctx.moveTo(PX(v), y); }
        ctx.stroke();
        ctx.fillStyle = mine ? css('--qu') : css('--ink-2');
        ctx.beginPath(); ctx.arc(PX(p), PY(cc.fail(p)), mine ? 5 : 3.5, 0, 7); ctx.fill();
      });
      var gx = PX(0.2) - (phone ? 124 : 150), gy = PY(1e-5) - 54;                 // the key, in the corner no curve reaches
      ctx.fillStyle = css('--surface'); ctx.fillRect(gx - 4, gy - 12, PX(0.2) - gx + 4, 52);
      [['d = 3', 3], ['d = 5', 5], [tr('不编码：ε = p', 'bare qubit: ε = p'), 0]].forEach(function (it, ii) {
        var mine = it[1] === d, yy = gy + ii * 16;
        ctx.strokeStyle = it[1] === 0 ? css('--ink-3') : mine ? css('--qu') : css('--ink-2'); ctx.lineWidth = it[1] === 0 ? 1 : mine ? 2.4 : 1.3;
        if (it[1] === 0) ctx.setLineDash([5, 4]);
        ctx.beginPath(); ctx.moveTo(gx, yy - 4); ctx.lineTo(gx + 24, yy - 4); ctx.stroke(); ctx.setLineDash([]);
        font(ctx, 11); ctx.fillStyle = mine ? css('--qu') : css('--ink-2'); ctx.textAlign = 'left'; ctx.fillText(it[0], gx + 30, yy);
      });
      if (S.n && S.k) {
        var fr = S.k / S.n, se = Math.sqrt(fr * (1 - fr) / S.n);
        ctx.strokeStyle = css('--ink'); ctx.lineWidth = 1.4;
        ctx.beginPath(); ctx.moveTo(PX(p), PY(fr + se)); ctx.lineTo(PX(p), PY(Math.max(fr - se, 1e-5))); ctx.stroke();
        ctx.beginPath(); ctx.arc(PX(p), PY(fr), 7, 0, 7); ctx.stroke();
      }
      cv.cv.setAttribute('aria-label', tr('表面码：d = ', 'Surface code: d = ') + d + tr('，X 错误在 qubit ', ', X errors on qubits ') + (errs.join(', ') || tr('无', 'none')) + tr('，亮起的 Z 校验 ', ', Z checks lit: ') + nlit + '. ' + verdict);
      var tcor = (d - 1) / 2, rows = [
        'd = ' + d + ': ' + code.n + tr(' 个数据 qubit + ', ' data qubits + ') + (code.n - 1) + tr(' 个校验 = ', ' checks = ') + (2 * code.n - 1) + tr(' 个物理 qubit（2d² − 1）· ' + (tcor === 1 ? '任何 1 个' : '不超过 ' + tcor + ' 个的任何') + ' X 错误都能纠正', ' physical qubits (2d² − 1) · ' + (tcor === 1 ? 'any single X error is' : 'any pattern of up to ' + tcor + ' X errors is') + ' corrected'),
        tr('X 错误在 qubit：', 'X errors on qubits: ') + (errs.join(', ') || tr('无', 'none')) + tr(' · 亮起的 Z 校验：', ' · Z checks lit: ') + nlit + tr(' 个', ''),
        vline,
        'p = ' + fmt(sp.v, 1) + '%: ε₃ = ' + sci10(c3.fail(p), 3) + ' · ε₅ = ' + sci10(c5.fail(p), 3) + tr(' · 两条线在 p ≈ ', ' · the two curves cross at p ≈ ') + fmt(S.cross * 100, 2) + '%' + tr('：低于它，码距大的更好', ': below it the larger distance wins')
      ];
      if (S.n) {
        var f2 = S.k / S.n, s2 = Math.sqrt(f2 * (1 - f2) / S.n);
        rows.push(tr('d = ' + d + ' 随机试了 ' + S.n + ' 次，逻辑错误 ' + S.k + ' 次：', 'd = ' + d + ': ' + S.n + ' random trials, ' + S.k + (S.k === 1 ? ' logical error: ' : ' logical errors: ')) + (S.k && S.k < S.n ? sci10(f2, 2) + ' ± ' + sci10(s2, 1) + tr('（± 是一个标准误差）', ' (± is one standard error)') : S.k ? '1' : '0'));
      } else rows.push(tr('还没有做随机试验', 'No random trials yet'));
      setRead(out, rows);
    }
    function wipe() { S.err = 0; S.corr = -1; S.n = 0; S.k = 0; draw(); }
    sd.addEventListener('change', wipe); clr.addEventListener('click', wipe);
    sp.input.addEventListener('input', function () { S.n = 0; S.k = 0; draw(); });
    rnd.addEventListener('click', function () {
      var code = scCode(Number(sd.value)), p = sp.v / 100, q, e = 0;
      for (q = 0; q < code.n; q++) if (Math.random() < p) e |= 1 << q;
      S.err = e; S.corr = -1; draw();
    });
    dec.addEventListener('click', function () {
      var code = scCode(Number(sd.value));
      S.corr = code.decode(scList(code.syndrome(S.err), code.zc.length)); draw();
    });
    many.addEventListener('click', function () {
      var code = scCode(Number(sd.value)), p = sp.v / 100, t, q, e;
      for (t = 0; t < 10000; t++) {
        e = 0; for (q = 0; q < code.n; q++) if (Math.random() < p) e |= 1 << q;
        S.n += 1; if (code.par0(e) !== code.cdec[code.syndrome(e)]) S.k += 1;
      }
      draw();
    });
    cv.cv.addEventListener('click', function (ev) {
      var g = S.geo; if (!g) return;
      var rc = cv.cv.getBoundingClientRect(), c = Math.round((ev.clientX - rc.left - g.ox) / g.u) - 1, r = Math.round((ev.clientY - rc.top - g.oy) / g.u) - 1;
      if (r < 0 || c < 0 || r >= g.d || c >= g.d) return;
      if (Math.hypot(ev.clientX - rc.left - (g.ox + (c + 1) * g.u), ev.clientY - rc.top - (g.oy + (r + 1) * g.u)) > g.u * 0.45) return;
      S.err ^= 1 << (r * g.d + c); S.corr = -1; draw();
    });
    lifecycle(box, cv, draw);
  }

  /* ---------------------------------------------------------------------------------------
   * 31. BB84 (Bennett and Brassard, 1984; arXiv:2003.06557) with an eavesdropper who intercepts and resends.
   *     Alice sends a random bit in a random basis (+ or ×); Bob measures in a random basis; the two keep
   *     the photons on which their bases agree (sifting). Eve taps a share f of the photons: she measures
   *     each in a random basis and sends on what she found. On a tapped photon that is kept she had the
   *     right basis half of the time (no error, and she knows the bit); otherwise the result of Bob is
   *     random, wrong with probability 1/2. The line itself flips a result of Bob with probability e. So
   *       Q = e + (f/4)·(1 − 2e),     and Eve knows a share f/2 of the sifted bits.
   *     With one-way post-processing the key rate is 1 − 2h(Q), h(x) = −x·log₂x − (1 − x)·log₂(1 − x)
   *     (Shor and Preskill, arXiv:quant-ph/0003004); it is positive only below Q = 11.0%.
   *     The sim estimates Q from all sifted bits; a real run can reveal only a sample of them.
   * ------------------------------------------------------------------------------------- */
  var BB_QT = 0.110028;                           // the root of 1 − 2h(Q) = 0
  function bbH(q) { return q <= 0 || q >= 1 ? 0 : -(q * Math.log(q) + (1 - q) * Math.log(1 - q)) / Math.LN2; }
  function bb84(box) {
    var cv = makeCanvas(box, 0.42, 330, 540), ctx = cv.ctx;
    var row = el('div', { class: 'qsim-row' }); box.appendChild(row);
    var sf = slider(row, 'Eve 截听的比例 f（%）', 'Share f tapped by Eve (%)', 0, 100, 5, 0);
    var se = slider(row, '线路自身的错误率 e（%）', 'Error rate e of the line itself (%)', 0, 15, 0.5, 0);
    var row2 = el('div', { class: 'qsim-row' }); box.appendChild(row2);
    var one = button(row2, '发 1 个光子', 'Send 1 photon'), many = button(row2, '发 1,000 个', 'Send 1,000'), clr = button(row2, '清零', 'Reset');
    var out = readout(box);
    var S = { n: 0, sift: 0, err: 0, known: 0, last: [] };
    function coin() { return Math.random() < 0.5 ? 1 : 0; }
    function send(k) {
      var f = sf.v / 100, e = se.v / 100, i;
      for (i = 0; i < k; i++) {
        var ab = coin(), aB = coin(), tap = Math.random() < f, eB = -1, bit = ab, bas = aB;
        if (tap) { eB = coin(); bit = eB === aB ? ab : coin(); bas = eB; }      // Eve measures, then sends on her result in her basis
        var bB = coin(), bb = bB === bas ? bit : coin();
        if (Math.random() < e) bb = 1 - bb;
        var keep = aB === bB, bad = keep && bb !== ab;
        S.n += 1;
        if (keep) { S.sift += 1; if (bad) S.err += 1; if (tap && eB === aB) S.known += 1; }
        if (i >= k - 16) { S.last.push({ ab: ab, aB: aB, eB: eB, bB: bB, bb: bb, keep: keep, bad: bad }); if (S.last.length > 16) S.last.shift(); }
      }
    }
    function draw() {
      var w = cv.size.w, h = cv.size.h, phone = w < PHONE, f = sf.v / 100, e = se.v / 100, i, j;
      sf.out.textContent = fmt(sf.v, 0) + '%'; se.out.textContent = fmt(se.v, 1) + '%';
      ctx.clearRect(0, 0, w, h);
      // the last photons, one column each, the newest on the right
      var lw = phone ? w : w * 0.56, LW = phone ? 76 : 92, cw = 24, ncol = Math.max(4, Math.min(16, Math.floor((lw - LW - 14) / cw))), x0 = 8 + LW, y0 = phone ? 46 : 52, rh = phone ? 22 : 29;
      font(ctx, 11); ctx.fillStyle = css('--ink-2'); ctx.textAlign = 'left';
      var t1 = tr('最近的 ' + ncol + ' 个光子，最新的在右 · + 直线基 · × 对角基', 'The last ' + ncol + ' photons, the newest on the right · + rectilinear basis · × diagonal basis');
      put(ctx, ctx.measureText(t1).width > lw - 12 ? tr('最近 ' + ncol + ' 个光子 · 基：+ 和 ×', 'Last ' + ncol + ' photons · bases: + and ×') : t1, 8, 16, w);
      var labs = [tr('Alice 比特', 'Alice: bit'), tr('Alice 基', 'Alice: basis'), tr('Eve 基', 'Eve: basis'), tr('Bob 基', 'Bob: basis'), tr('Bob 比特', 'Bob: bit'), tr('基相同', 'bases agree'), tr('出错', 'error')];
      var shown = S.last.slice(-ncol), off = ncol - shown.length;
      for (j = 0; j < shown.length; j++) if (shown[j].keep) { ctx.globalAlpha = 0.14; ctx.fillStyle = css('--qu'); ctx.fillRect(x0 + (off + j) * cw + 1, y0 - rh + 6, cw - 2, 7 * rh); ctx.globalAlpha = 1; }
      labs.forEach(function (lab, r) {
        var y = y0 + r * rh;
        font(ctx, 11); ctx.fillStyle = css('--ink-2'); ctx.textAlign = 'left'; ctx.fillText(lab, 8, y);
        for (j = 0; j < shown.length; j++) {
          var p = shown[j], s = r === 0 ? String(p.ab) : r === 1 ? '+×'.charAt(p.aB) : r === 2 ? (p.eB < 0 ? '·' : '+×'.charAt(p.eB)) : r === 3 ? '+×'.charAt(p.bB) : r === 4 ? String(p.bb) : r === 5 ? (p.keep ? '✓' : '·') : (p.bad ? '✗' : '');
          font(ctx, phone ? 13 : 14, true); ctx.textAlign = 'center'; ctx.globalAlpha = p.keep ? 1 : 0.55; ctx.fillStyle = r === 2 ? css('--qu') : css('--ink');
          ctx.fillText(s, x0 + (off + j) * cw + cw / 2, y); ctx.globalAlpha = 1;
        }
      });
      ctx.strokeStyle = css('--ink-3'); ctx.lineWidth = 1; ctx.strokeRect(x0 + 0.5, y0 - rh + 5.5, ncol * cw, 7 * rh);
      font(ctx, 11); ctx.fillStyle = css('--ink-2'); ctx.textAlign = 'left';
      var ty = y0 + 6 * rh + 26;
      if (!S.n) put(ctx, tr('还没有发送光子', 'No photon sent yet'), x0 + 8, y0 + 3 * rh, w);
      put(ctx, tr('有底色的列：两人的基相同，这一位留下', 'Shaded columns: the two bases agree, and the bit is kept'), 8, ty, w);
      put(ctx, tr('Eve 那一行的「·」：这个光子她没有碰', 'A dot in the row of Eve: she left this photon alone'), 8, ty + 16, w);
      // the key rate against the error rate, with the expected and the measured point
      var px0 = (phone ? 0 : lw) + 50, px1 = w - 14, py1 = phone ? ty + 66 : 52, py0 = h - 36, QMAX = 0.35;
      var PX = function (q) { return px0 + q / QMAX * (px1 - px0 - 6); }, PY = function (r) { return py0 - (r + 0.9) / 1.9 * (py0 - py1 - 4); };
      var rate = function (q) { return 1 - 2 * bbH(q); };
      font(ctx, 11); ctx.fillStyle = css('--ink-2'); ctx.textAlign = 'left';
      put(ctx, tr('密钥率 1 − 2h(Q) 随错误率 Q 的变化', 'Key rate 1 − 2h(Q) against the error rate Q'), px0 - 42, py1 - 14, w);
      axes(ctx, px0, py0, px1, py1);
      ctx.textAlign = 'right'; [1, 0.5, 0, -0.5].forEach(function (v) { ctx.fillText(num(v, 1), px0 - 5, PY(v) + 4); });
      ctx.textAlign = 'center'; [0, 0.1, 0.2, 0.3].forEach(function (v) { ctx.fillText(v ? (v * 100).toFixed(0) + '%' : '0', PX(v), py0 + 14); ctx.fillRect(PX(v) - 0.5, py0, 1, 4); });
      put(ctx, tr('筛选后的错误率 Q', 'error rate Q of the sifted bits'), (px0 + px1) / 2, py0 + 29, w);
      ctx.strokeStyle = css('--ink-3'); ctx.lineWidth = 1; ctx.setLineDash([5, 4]); ctx.beginPath(); ctx.moveTo(px0, PY(0)); ctx.lineTo(px1, PY(0)); ctx.stroke();
      ctx.setLineDash([3, 3]); ctx.beginPath(); ctx.moveTo(PX(BB_QT), py0); ctx.lineTo(PX(BB_QT), py1 + 16); ctx.stroke(); ctx.setLineDash([]);
      ctx.fillStyle = css('--ink-2'); ctx.textAlign = 'center'; put(ctx, '11.0%', PX(BB_QT), py1 + 12, w);
      ctx.strokeStyle = css('--ink-2'); ctx.lineWidth = 1.8; ctx.beginPath();
      for (i = 0; i <= 140; i++) { var q = QMAX * i / 140; if (i) ctx.lineTo(PX(q), PY(rate(q))); else ctx.moveTo(PX(q), PY(rate(q))); }
      ctx.stroke();
      var qe = e + f / 4 * (1 - 2 * e), n = S.sift, qm = n ? S.err / n : 0, sd = n ? Math.sqrt(qm * (1 - qm) / n) : 0;
      ctx.strokeStyle = css('--ink'); ctx.lineWidth = 1.6; ctx.fillStyle = css('--surface'); ctx.beginPath(); ctx.arc(PX(qe), PY(rate(qe)), 6.5, 0, 7); ctx.fill(); ctx.stroke();
      if (n) {
        var ym = PY(rate(qm)), xa = PX(Math.max(0, qm - 2 * sd)), xb = PX(Math.min(QMAX, qm + 2 * sd));
        ctx.strokeStyle = css('--qu'); ctx.lineWidth = 2;
        if (xb - xa > 1) { ctx.beginPath(); ctx.moveTo(xa, ym); ctx.lineTo(xb, ym); ctx.moveTo(xa, ym - 5); ctx.lineTo(xa, ym + 5); ctx.moveTo(xb, ym - 5); ctx.lineTo(xb, ym + 5); ctx.stroke(); }
        ctx.fillStyle = css('--qu'); ctx.beginPath(); ctx.arc(PX(Math.min(QMAX, qm)), ym, 4, 0, 7); ctx.fill();
      }
      font(ctx, 11);                                               // the key, in the corner the curve never reaches
      var k1 = tr('预期的 Q', 'expected Q'), k2 = tr('实测的 Q，横线 ±2 个标准误差', 'measured Q, bar: ±2 standard errors');
      if (ctx.measureText(k2).width + 22 > px1 - PX(BB_QT) - 10) k2 = tr('实测，±2 标准误差', 'measured, ±2 s.e.');
      var gw = Math.max(ctx.measureText(k1).width, ctx.measureText(k2).width) + 20, gx = px1 - gw - 2, gy = py1 + 40;
      ctx.strokeStyle = css('--ink'); ctx.lineWidth = 1.6; ctx.beginPath(); ctx.arc(gx + 6, gy - 4, 5, 0, 7); ctx.stroke();
      ctx.fillStyle = css('--qu'); ctx.beginPath(); ctx.arc(gx + 6, gy + 12, 4, 0, 7); ctx.fill();
      ctx.fillStyle = css('--ink-2'); ctx.textAlign = 'left'; ctx.fillText(k1, gx + 18, gy); ctx.fillText(k2, gx + 18, gy + 16);
      cv.cv.setAttribute('aria-label', 'BB84: f = ' + fmt(sf.v, 0) + '%, e = ' + fmt(se.v, 1) + '%, ' + tr('已发 ', 'sent ') + lkInt(S.n) + tr(' 个光子，筛选后 ', ' photons, sifted ') + lkInt(n) + tr(' 个，出错 ', ', errors ') + lkInt(S.err));
      var rows = ['f = ' + fmt(sf.v, 0) + '% · e = ' + fmt(se.v, 1) + '%' + tr(' · 预期的错误率 e + (f/4)(1 − 2e) = ', ' · expected error rate e + (f/4)(1 − 2e) = ') + fmt(qe, 4) + tr(' · 对应的密钥率 ', ' · its key rate ') + (rate(qe) >= 0 ? '+' : '') + num(rate(qe), 4)];
      if (!S.n) rows.push(tr('点「发 1 个光子」一个一个地看，或者一次发 1,000 个', 'Press “Send 1 photon” to watch them one at a time, or send 1,000 at a go'));
      else if (!n) rows.push(tr('已发 ', 'Sent ') + lkInt(S.n) + tr(' 个光子 · 还没有一个是两人的基相同的，继续发', S.n === 1 ? ' photon · the bases have not agreed yet; send more' : ' photons · on none of them did the two bases agree; send more'));
      else {
        var hi = S.err ? qm + 2 * sd : 3 / n, lo = qm - 2 * sd, rm = rate(qm), verdict;
        if (n < 100) verdict = tr('结论：筛选后的比特不到 100 个，还下不了结论，多发一些', 'Verdict: fewer than 100 sifted bits, too few to judge; send more');
        else if (hi < BB_QT) verdict = tr('结论：Q 加上两个标准误差仍低于 11.0%，可以继续：纠错，再做保密放大；按渐近公式，这 ' + lkInt(n) + ' 位里大约能留下 ' + lkInt(Math.floor(n * rm)) + ' 位密钥', 'Verdict: Q plus two standard errors is still below 11.0%, so go on: error correction, then privacy amplification; by the asymptotic formula about ' + lkInt(Math.floor(n * rm)) + ' of these ' + lkInt(n) + ' bits remain as key');
        else if (lo > BB_QT) verdict = tr('结论：Q 减去两个标准误差仍高于 11.0%，放弃这批密钥', 'Verdict: Q minus two standard errors is still above 11.0%, so this batch is thrown away');
        else verdict = tr('结论：Q 与 11.0% 相差不到两个标准误差，还分不清，多发一些', 'Verdict: Q is within two standard errors of 11.0%; it cannot be told yet, so send more');
        rows.push(tr('已发 ', 'Sent ') + lkInt(S.n) + tr(' 个光子 · 筛选后 ', S.n === 1 ? ' photon · sifted ' : ' photons · sifted ') + lkInt(n) + tr(' 个（占 ', ' (a share of ') + fmt(n / S.n, 4) + tr('）· 出错 ', ') · errors ') + lkInt(S.err) + tr(' 个', ''));
        rows.push(S.err ? 'Q = ' + lkInt(S.err) + '/' + lkInt(n) + ' = ' + fmt(qm, 4) + ' ± ' + fmt(sd, 4) + tr('（± 是一个标准误差）', ' (± is one standard error)')
          : n < 30 ? tr('Q = 0：' + n + ' 位里没有一个错，但位数太少，说明不了什么', 'Q = 0: no error in ' + n + (n === 1 ? ' bit' : ' bits') + ', but so few bits say little')
          : tr('Q = 0：' + lkInt(n) + ' 位里没有一个错；按「3 除以 n」的经验法则，真实的 Q 以 95% 的把握低于 ', 'Q = 0: not one error in ' + lkInt(n) + ' bits; by the rule of three, the true Q is below ') + fmt(3 / n, 4) + tr('', ' with 95% confidence'));
        rows.push(tr('Eve 确知的筛选比特：', 'Sifted bits Eve knows for certain: ') + lkInt(S.known) + tr(' 个，占 ', ', a share of ') + fmt(S.known / n, 4) + tr('（预期 f/2 = ', ' (expected f/2 = ') + fmt(f / 2, 4) + tr('）', ')'));
        rows.push('h(Q) = ' + fmt(bbH(qm), 4) + tr(' · 密钥率 1 − 2h(Q) = ', ' · key rate 1 − 2h(Q) = ') + (rm >= 0 ? '+' : '') + num(rm, 4));
        rows.push(verdict);
      }
      setRead(out, rows);
    }
    function wipe() { S.n = 0; S.sift = 0; S.err = 0; S.known = 0; S.last = []; draw(); }
    one.addEventListener('click', function () { send(1); draw(); });
    many.addEventListener('click', function () { send(1000); draw(); });
    clr.addEventListener('click', wipe);
    sf.input.addEventListener('input', wipe); se.input.addEventListener('input', wipe);
    lifecycle(box, cv, draw);
  }

  /* ---------------------------------------------------------------------------------------
   * 32. Teleportation of one qubit (proposed by Bennett et al., Phys. Rev. Lett. 70, 1895, 1993), in the
   *     convention of the page and of its Lab B: Alice holds Q, in the unknown state |u⟩, and A; Bob holds B;
   *     A and B start in |Φ+⟩. Alice applies CNOT (Q the control, A the target), then H on Q, and measures:
   *     a is the result of A, b that of Q. Each of the four results has probability 1/4 and leaves the qubit of
   *     Bob in X^a·Z^b|u⟩; he applies X if a = 1, then Z if b = 1. On the Bloch sphere Z takes r = (x, y, z) to
   *     (−x, −y, z), X to (x, −y, −z) and XZ to (−x, y, −z). The four vectors add up to zero: that is the
   *     state I/2 Bob holds until the two bits arrive. The fidelity of a state r′ with |u⟩ is (1 + r·r′)/2,
   *     here 1, cos²θ, sin²θ·cos²φ and sin²θ·sin²φ, whose mean is 1/2 for every |u⟩.
   * ------------------------------------------------------------------------------------- */
  var TP_OUT = ['0 0', '0 1', '1 0', '1 1'], TP_NAME = ['|u⟩', 'Z|u⟩', 'X|u⟩', 'XZ|u⟩'];
  function tpVec(r, k) { return k === 0 ? r : k === 1 ? [-r[0], -r[1], r[2]] : k === 2 ? [r[0], -r[1], -r[2]] : [-r[0], r[1], -r[2]]; }     // k = 2a + b
  function teleport(box) {
    var cv = makeCanvas(box, 0.46, 350, 590), ctx = cv.ctx;
    var row = el('div', { class: 'qsim-row' }); box.appendChild(row);
    var sth = slider(row, '要传的态：θ（°）', 'State to send: θ (°)', 0, 180, 5, 70);
    var sph = slider(row, '要传的态：φ（°）', 'State to send: φ (°)', 0, 355, 5, 40);
    var so = select(row, 'Alice 的结果 a b', 'Result a b of Alice', [{ value: 'n', zh: '还没有测', en: 'not measured yet' },
      { value: '0', label: '0 0' }, { value: '1', label: '0 1' }, { value: '2', label: '1 0' }, { value: '3', label: '1 1' }], 'n');
    var row2 = el('div', { class: 'qsim-row' }); box.appendChild(row2);
    var meas = button(row2, 'Alice 测量（随机）', 'Alice measures (at random)');
    var fix = checkbox(row2, 'Bob 收到两个比特并纠正', 'Bob gets the two bits and corrects', false);
    var many = button(row2, '重复 1,000 次', 'Repeat 1,000 times'), again = button(row2, '重新开始', 'Start again');
    var out = readout(box);
    var S = { cnt: null, mean: 0, se: 0 };
    function fids() { var th = sth.v * D2R, ph = sph.v * D2R; return [1, Math.pow(Math.cos(th), 2), Math.pow(Math.sin(th) * Math.cos(ph), 2), Math.pow(Math.sin(th) * Math.sin(ph), 2)]; }
    function draw() {
      var w = cv.size.w, h = cv.size.h, phone = w < PHONE, th = sth.v * D2R, ph = sph.v * D2R, r = vsph(th, ph), k = so.value === 'n' ? -1 : Number(so.value), done = k >= 0 && fix.checked, i;
      sth.out.textContent = fmt(sth.v, 0) + '°'; sph.out.textContent = fmt(sph.v, 0) + '°';
      ctx.clearRect(0, 0, w, h);
      var R, ca, cb;
      if (phone) { R = Math.min(w / 2 - 52, 84); ca = [w / 2, R + 64]; cb = [w / 2, 3 * R + 214]; }
      else { R = Math.min(w * 0.17, h / 2 - 66); ca = [w * 0.22, h / 2 + 22]; cb = [w * 0.78, h / 2 + 22]; }
      function head(c, zh, en, zh2, en2) {
        font(ctx, 12); ctx.fillStyle = css('--ink'); ctx.textAlign = 'center'; put(ctx, tr(zh, en), c[0], c[1] - R - 46, w);
        font(ctx, 11); ctx.fillStyle = css('--ink-2'); put(ctx, tr(zh2, en2), c[0], c[1] - R - 30, w);
      }
      function ghost(c, v) {
        var g = bproj(c[0], c[1], R, v);
        ctx.strokeStyle = css('--ink-2'); ctx.lineWidth = 1.3; ctx.setLineDash([2, 3]); ctx.beginPath(); ctx.moveTo(c[0], c[1]); ctx.lineTo(g[0], g[1]); ctx.stroke(); ctx.setLineDash([]);
      }
      // Alice: the qubit Q
      if (k < 0) head(ca, 'Alice 的 qubit Q', 'Alice: qubit Q', '粗箭头：要传的态 |u⟩', 'Thick arrow: the state |u⟩ to send');
      else head(ca, 'Alice 的 qubit Q', 'Alice: qubit Q', '测量后是 |' + (k & 1) + '⟩ · 虚线：原来的 |u⟩', 'Now |' + (k & 1) + '⟩ · dotted: the old |u⟩');
      bsphere(ctx, ca[0], ca[1], R, w);
      if (k < 0) barrow(ctx, ca[0], ca[1], R, r, css('--qu'), 3);
      else { ghost(ca, r); barrow(ctx, ca[0], ca[1], R, [0, 0, (k & 1) ? -1 : 1], css('--ink'), 3); }
      // Bob: the qubit B
      if (k < 0) head(cb, 'Bob 的 qubit B', 'Bob: qubit B', '细箭头：四种结果各留下的态', 'Thin arrows: the state each result leaves');
      else if (done) head(cb, 'Bob 的 qubit B', 'Bob: qubit B', '纠正之后：就是 |u⟩', 'After the correction: it is |u⟩');
      else head(cb, 'Bob 的 qubit B', 'Bob: qubit B', '粗箭头：现在的态 · 虚线：|u⟩', 'Thick arrow: its state now · dotted: |u⟩');
      bsphere(ctx, cb[0], cb[1], R, w);
      if (k < 0) {
        var tips = [];
        for (i = 0; i < 4; i++) {
          var v = tpVec(r, i), same = null;
          tips.forEach(function (t) { if (Math.hypot(t.v[0] - v[0], t.v[1] - v[1], t.v[2] - v[2]) < 0.12) same = t; });
          if (same) same.lab += ', ' + TP_OUT[i].replace(' ', ''); else tips.push({ v: v, lab: TP_OUT[i].replace(' ', '') });
        }
        tips.forEach(function (t) {
          var q = bproj(cb[0], cb[1], R, t.v), rt = q[0] >= cb[0];
          ctx.strokeStyle = css('--ink-2'); ctx.lineWidth = 1.4; arrowTo(ctx, cb[0], cb[1], q[0], q[1], 8);
          font(ctx, 11, true); ctx.fillStyle = css('--ink'); ctx.textAlign = rt ? 'left' : 'right';
          put(ctx, t.lab, q[0] + (rt ? 6 : -6), q[1] + (q[1] >= cb[1] ? 13 : -6), w, true);
        });
        ctx.fillStyle = css('--qu'); ctx.beginPath(); ctx.arc(cb[0], cb[1], 5, 0, 7); ctx.fill();
      } else {
        if (!done && k > 0) ghost(cb, r);
        barrow(ctx, cb[0], cb[1], R, done ? r : tpVec(r, k), css('--qu'), 3);
      }
      // between the two: the classical channel
      var mx = w / 2, my = phone ? ca[1] + R + 52 : h / 2 + 6;
      font(ctx, 11); ctx.fillStyle = css('--ink-2'); ctx.textAlign = 'center';
      if (k < 0) { put(ctx, tr('经典信道：', 'Classical channel:'), mx, my - 8, w); put(ctx, tr('两个比特还没有发', 'the two bits not sent yet'), mx, my + 8, w); }
      else {
        put(ctx, tr('经典信道', 'Classical channel'), mx, my - 22, w);
        font(ctx, 15, true); ctx.fillStyle = css('--ink'); put(ctx, 'a b = ' + TP_OUT[k], mx, my, w);
        ctx.strokeStyle = done ? css('--qu') : css('--ink-3'); ctx.lineWidth = 2;
        if (phone) arrowTo(ctx, mx, my + 10, mx, my + 34, 9); else arrowTo(ctx, mx - 48, my + 18, mx + 48, my + 18, 9);
        font(ctx, 11); ctx.fillStyle = css('--ink-2');
        if (!phone) put(ctx, done ? tr('已送到', 'delivered') : tr('还在路上', 'still on the way'), mx, my + 38, w);
      }
      cv.cv.setAttribute('aria-label', tr('隐形传态：θ = ', 'Teleportation: θ = ') + fmt(sth.v, 0) + '°, φ = ' + fmt(sph.v, 0) + '°, ' + (k < 0 ? tr('还没有测量', 'not measured yet') : 'a b = ' + TP_OUT[k] + (done ? tr('，已纠正', ', corrected') : tr('，未纠正', ', not corrected'))));
      var al = Math.cos(th / 2), re = Math.sin(th / 2) * Math.cos(ph), im = Math.sin(th / 2) * Math.sin(ph), F = fids();
      var fzh = ['什么都不用做', '做 Z', '做 X', '先做 X 再做 Z'], fen = ['does nothing', 'applies Z', 'applies X', 'applies X, then Z'];
      var rows = [tr('要传的态：|u⟩ = ', 'State to send: |u⟩ = ') + fmt(al, 4) + '·|0⟩ + (' + num(re, 4) + (im < -0.00005 ? ' − ' : ' + ') + fmt(Math.abs(im), 4) + 'i)·|1⟩ · r = ' + vtxt(r, 3)];
      if (k < 0) {
        rows.push(tr('测量之前：Bob 的 qubit 单独看是 I/2，r = (0, 0, 0)（中间的圆点）；怎么测都是一半一半，与 |u⟩ 无关', 'Before the measurement: taken alone, the qubit of Bob is I/2, r = (0, 0, 0) (the dot at the centre); any measurement of it gives half and half, whatever |u⟩ is'));
        rows.push(tr('四种结果各占 1/4；纠正之前 Bob 的态与 |u⟩ 的保真度：', 'Each of the four results has probability 1/4; fidelity of the state of Bob with |u⟩ before he corrects: ') + [0, 1, 2, 3].map(function (j) { return TP_OUT[j].replace(' ', '') + ': ' + fmt(F[j], 4); }).join(' · '));
      } else {
        rows.push(tr('Alice 测得 a b = ' + TP_OUT[k] + '（四种结果各占 1/4）· 她的 Q 现在是 |' + (k & 1) + '⟩，|u⟩ 已经不在她手里', 'Alice finds a b = ' + TP_OUT[k] + ' (each of the four results has probability 1/4) · her Q is now |' + (k & 1) + '⟩, and |u⟩ is no longer in her hands'));
        rows.push(done ? tr('Bob 收到 ' + TP_OUT[k] + '，' + fzh[k] + '：r = ', 'Bob receives ' + TP_OUT[k] + ' and ' + fen[k] + ': r = ') + vtxt(r, 3) + tr('，与 |u⟩ 的保真度 1.0000', ', fidelity with |u⟩ 1.0000')
          : tr('Bob 的 qubit 现在是 ' + TP_NAME[k] + '：r = ', 'The qubit of Bob is now ' + TP_NAME[k] + ': r = ') + vtxt(tpVec(r, k), 3) + tr('，与 |u⟩ 的保真度 ', ', fidelity with |u⟩ ') + fmt(F[k], 4) + tr('；两个比特没到，他不知道自己拿到的是哪一个', '; until the two bits arrive he does not know which of the four he holds'));
      }
      rows.push(tr('不等那两个比特：四个保真度的平均 (1 + cos²θ + sin²θ)/4 = ', 'Without the two bits: the mean of the four fidelities, (1 + cos²θ + sin²θ)/4 = ') + fmt((F[0] + F[1] + F[2] + F[3]) / 4, 4) + tr('，和随便猜一个态一样', ', the same as for a state picked at random'));
      rows.push(S.cnt ? tr('1,000 次：', '1,000 runs: ') + [0, 1, 2, 3].map(function (j) { return TP_OUT[j].replace(' ', '') + tr(' 出现 ', ' came up ') + S.cnt[j] + tr(' 次', '×'); }).join(' · ') + tr(' · 不纠正时保真度的平均 ', ' · mean fidelity without correcting ') + fmt(S.mean, 3) + ' ± ' + fmt(S.se, 3) + tr('（一个标准误差）；纠正后每一次都是 1', ' (one standard error); with the correction it is 1 every time')
        : tr('点「重复 1,000 次」，数一数四种结果各出现多少次', 'Press “Repeat 1,000 times” to count how often each result comes up'));
      setRead(out, rows);
    }
    meas.addEventListener('click', function () { so.value = String(Math.floor(Math.random() * 4)); fix.checked = false; draw(); });
    many.addEventListener('click', function () {
      var F = fids(), c = [0, 0, 0, 0], s = 0, s2 = 0, i;
      for (i = 0; i < 1000; i++) { var j = Math.floor(Math.random() * 4); c[j] += 1; s += F[j]; s2 += F[j] * F[j]; }
      S.cnt = c; S.mean = s / 1000; S.se = Math.sqrt(Math.max(0, s2 / 1000 - S.mean * S.mean) / 1000); draw();
    });
    again.addEventListener('click', function () { so.value = 'n'; fix.checked = false; S.cnt = null; draw(); });
    function moved() { S.cnt = null; draw(); }
    sth.input.addEventListener('input', moved); sph.input.addEventListener('input', moved);
    so.addEventListener('change', draw); fix.addEventListener('change', draw);
    lifecycle(box, cv, draw);
  }

  /* ---------------------------------------------------------------------------------------
   * 33. Loss in a fibre, and what cutting the line into segments changes.
   *     Transmittance of L km at α dB/km: η = 10^(−αL/10). Without a repeater no protocol makes more than
   *     −log₂(1 − η) ≈ 1.44·η secret bits per pulse (Pirandola et al., Nat. Commun. 8, 15043, 2017).
   *     Cut into N equal segments, each has transmittance η^(1/N); N = 2 is the √η of twin-field QKD
   *     (Lucamarini et al., Nature 557, 400, 2018). If every segment delivers a Werner pair of visibility V,
   *       ρ = V·|Φ+⟩⟨Φ+| + (1 − V)·I/4,
   *     the N − 1 entanglement swaps leave a Werner pair of visibility V^N: S = 2√2·V^N at the best CHSH
   *     settings and an error rate Q = (1 − V^N)/2. No memories, no waiting, no purification, no detector
   *     noise: the sim shows the two scalings, not the rate of a real repeater.
   * ------------------------------------------------------------------------------------- */
  function lkInt(x) { return String(Math.round(x)).replace(/\B(?=(\d{3})+(?!\d))/g, ','); }
  function lkBig(x) { return x < 1e10 ? lkInt(x) : sci10(x, 2); }
  function lkBound(eta) { return -Math.log1p(-eta) / Math.LN2; }
  function lkLen(x) { return Math.abs(x - Math.round(x)) < 1e-9 ? lkInt(x) : fmt(x, 1); }
  function link(box) {
    var cv = makeCanvas(box, 0.44, 350, 570), ctx = cv.ctx;
    var row = el('div', { class: 'qsim-row' }); box.appendChild(row);
    var sl = slider(row, '总距离 L（km）', 'Total distance L (km)', 50, 2000, 50, 1000);
    var sa = slider(row, '光纤损耗 α（dB/km）', 'Fibre loss α (dB/km)', 0.14, 0.25, 0.01, 0.2);
    var sn = select(row, '分成几段 N', 'Number of segments N', [1, 2, 4, 8, 16, 32].map(function (x) { return { value: String(x), label: String(x) }; }), '1');
    var sv = slider(row, '每段纠缠对的 V', 'V of the pair of each segment', 0.9, 1, 0.005, 0.98);
    var out = readout(box);
    function draw() {
      var w = cv.size.w, h = cv.size.h, phone = w < PHONE, L = sl.v, al = sa.v, N = Number(sn.value), V = sv.v, i;
      var db = al * L, lg = -db / 10, eta = Math.pow(10, lg), es = Math.pow(10, lg / N), vn = Math.pow(V, N), Sv = 2 * Math.SQRT2 * vn, Q = (1 - vn) / 2;
      sl.out.textContent = lkInt(L); sa.out.textContent = fmt(al, 2); sv.out.textContent = fmt(V, 3);
      ctx.clearRect(0, 0, w, h);
      // the chain
      var rx0 = phone ? 14 : w * 0.58 + 16, rx1 = w - 16, cy = 62;
      font(ctx, 11); ctx.fillStyle = css('--ink-2'); ctx.textAlign = 'left';
      put(ctx, N === 1 ? tr('一段直达：' + lkInt(L) + ' km', 'One span: ' + lkInt(L) + ' km') : tr(N + ' 段，每段 ' + lkLen(L / N) + ' km，中间 ' + (N - 1) + ' 个站', N + ' segments of ' + lkLen(L / N) + ' km, ' + (N - 1) + (N === 2 ? ' station' : ' stations') + ' between'), rx0, 16, w);
      ctx.strokeStyle = css('--qu'); ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(rx0 + 8, cy); ctx.lineTo(rx1 - 8, cy); ctx.stroke();
      var sq = N > 16 ? 5 : 8;
      for (i = 1; i < N; i++) { var nx = rx0 + 8 + (rx1 - rx0 - 16) * i / N; ctx.fillStyle = css('--surface'); ctx.fillRect(nx - sq / 2, cy - sq / 2, sq, sq); ctx.strokeStyle = css('--ink'); ctx.lineWidth = 1.2; ctx.strokeRect(nx - sq / 2, cy - sq / 2, sq, sq); }
      ctx.fillStyle = css('--ink'); ctx.beginPath(); ctx.arc(rx0 + 8, cy, 6, 0, 7); ctx.fill(); ctx.beginPath(); ctx.arc(rx1 - 8, cy, 6, 0, 7); ctx.fill();
      font(ctx, 12, true); ctx.textAlign = 'center'; ctx.fillText('A', rx0 + 8, cy - 12); ctx.fillText('B', rx1 - 8, cy - 12);
      // two gauges: S against the bound 2, Q against 11%
      function gauge(y, text, frac, good, ticks) {
        font(ctx, 11); ctx.fillStyle = css('--ink-2'); ctx.textAlign = 'left'; put(ctx, text, rx0, y, w);
        ctx.fillStyle = css('--surface-2'); ctx.fillRect(rx0, y + 8, rx1 - rx0, 14);
        ctx.fillStyle = good ? css('--qu') : css('--ink-3'); ctx.fillRect(rx0, y + 8, (rx1 - rx0) * Math.max(0, Math.min(1, frac)), 14);
        ctx.strokeStyle = css('--ink-3'); ctx.lineWidth = 1; ctx.strokeRect(rx0 + 0.5, y + 8.5, rx1 - rx0 - 1, 13);
        ticks.forEach(function (t) {
          var x = rx0 + (rx1 - rx0) * t[0];
          ctx.strokeStyle = css('--ink'); ctx.lineWidth = 1.6; ctx.beginPath(); ctx.moveTo(x, y + 4); ctx.lineTo(x, y + 26); ctx.stroke();
          font(ctx, 11); ctx.fillStyle = css('--ink-2'); ctx.textAlign = t[2]; put(ctx, t[1], x, y + 40, w);
        });
      }
      gauge(phone ? 100 : Math.round(h * 0.36), 'S = 2√2·V^N = ' + fmt(Sv, 4) + (Sv > 2 ? tr('：高于 2', ': above 2') : tr('：不高于 2', ': not above 2')), Sv / (2 * Math.SQRT2), Sv > 2, [[1 / Math.SQRT2, tr('2：局域模型的上限', '2: the local bound'), 'center'], [1, '2√2', 'right']]);
      gauge(phone ? 172 : Math.round(h * 0.63), 'Q = (1 − V^N)/2 = ' + fmt(Q, 4) + (Q < BB_QT ? tr('：低于 11%', ': below 11%') : tr('：不低于 11%', ': not below 11%')), Q / 0.5, Q < BB_QT, [[BB_QT / 0.5, tr('11%：密钥率降到 0', '11%: the key rate reaches 0'), 'left'], [1, '50%', 'right']]);
      // the transmittance of one segment against the total distance, on a logarithmic axis
      var px0 = 54, px1 = phone ? w - 14 : w * 0.58 - 18, py1 = phone ? 276 : 52, py0 = h - 36, LGMIN = -40;
      var PX = function (km) { return px0 + km / 2000 * (px1 - px0 - 6); }, PY = function (v) { return py1 + 4 + Math.min(1, v / LGMIN) * (py0 - py1 - 4); };
      font(ctx, 11); ctx.fillStyle = css('--ink-2'); ctx.textAlign = 'left';
      var t1 = tr('一段的透过率 η^(1/N) 随总距离 L 的变化（纵轴是对数）', 'Transmittance η^(1/N) of one segment against the total distance L (logarithmic axis)');
      put(ctx, ctx.measureText(t1).width > px1 - 6 ? tr('一段的透过率 η^(1/N)（对数）', 'Transmittance of a segment (log)') : t1, 8, py1 - 14, w);
      axes(ctx, px0, py0, px1, py1);
      ctx.textAlign = 'right'; [0, -9, -20, -30, -40].forEach(function (v) { ctx.fillText(v ? pow10(v) : '1', px0 - 5, PY(v) + 4); });
      ctx.textAlign = 'center'; [0, 500, 1000, 1500, 2000].forEach(function (v) { ctx.fillText(lkInt(v), PX(v), py0 + 14); ctx.fillRect(PX(v) - 0.5, py0, 1, 4); });
      put(ctx, tr('总距离 L（km）', 'total distance L (km)'), (px0 + px1) / 2, py0 + 29, w);
      ctx.strokeStyle = css('--ink-3'); ctx.lineWidth = 1; ctx.setLineDash([3, 3]); ctx.beginPath(); ctx.moveTo(px0, PY(-9)); ctx.lineTo(px1, PY(-9)); ctx.stroke(); ctx.setLineDash([]);
      ctx.save(); ctx.beginPath(); ctx.rect(px0, py1, px1 - px0, py0 - py1); ctx.clip();
      var lines = [[1, css('--ink-2'), 1.4, []], [2, css('--ink-2'), 1.4, [6, 4]]];
      lines.push([N, css('--qu'), 2.6, N === 2 ? [6, 4] : []]);
      lines.forEach(function (ln) {
        ctx.strokeStyle = ln[1]; ctx.lineWidth = ln[2]; ctx.setLineDash(ln[3]);
        ctx.beginPath(); ctx.moveTo(PX(0), PY(0)); ctx.lineTo(PX(2000), py1 + 4 + (-al * 200 / ln[0] / LGMIN) * (py0 - py1 - 4)); ctx.stroke(); ctx.setLineDash([]);
        ctx.fillStyle = ln[1]; ctx.beginPath(); ctx.arc(PX(L), py1 + 4 + (lg / ln[0] / LGMIN) * (py0 - py1 - 4), ln[0] === N ? 5 : 3.5, 0, 7); ctx.fill();
      });
      ctx.restore();
      ctx.strokeStyle = css('--ink-3'); ctx.lineWidth = 1; ctx.setLineDash([2, 3]); ctx.beginPath(); ctx.moveTo(PX(L), py0); ctx.lineTo(PX(L), py1 + 4); ctx.stroke(); ctx.setLineDash([]);
      var key = [[1, tr('N = 1：直接送', 'N = 1: sent directly'), 'N = 1'], [2, tr('N = 2：√η', 'N = 2: √η'), 'N = 2: √η']];
      if (N > 2) key.push([N, tr('N = ' + N + '：你选的', 'N = ' + N + ': your choice'), 'N = ' + N]);
      key.push([0, tr('10⁻⁹：每秒到 1 个光子', '10⁻⁹: 1 photon a second'), tr('10⁻⁹：每秒 1 个', '10⁻⁹: 1 a second')]);
      var gx = px0 + 10, gy = py0 - 12 - (key.length - 1) * 15;                 // the key, in the corner below every line
      key.forEach(function (it, ii) {
        var mine = it[0] === N, yy = gy + ii * 15;
        ctx.strokeStyle = it[0] === 0 ? css('--ink-3') : mine ? css('--qu') : css('--ink-2'); ctx.lineWidth = it[0] === 0 ? 1 : mine ? 2.6 : 1.4;
        ctx.setLineDash(it[0] === 0 ? [3, 3] : it[0] === 2 ? [6, 4] : []);
        ctx.beginPath(); ctx.moveTo(gx, yy - 4); ctx.lineTo(gx + 22, yy - 4); ctx.stroke(); ctx.setLineDash([]);
        font(ctx, 11); ctx.fillStyle = mine ? css('--qu') : css('--ink-2'); ctx.textAlign = 'left'; ctx.fillText(phone ? it[2] : it[1], gx + 28, yy);
      });
      cv.cv.setAttribute('aria-label', tr('光纤链路：L = ', 'Fibre link: L = ') + lkInt(L) + ' km, α = ' + fmt(al, 2) + ' dB/km, N = ' + N + ', V = ' + fmt(V, 3) + ', η = ' + sci10(eta, 3) + ', S = ' + fmt(Sv, 4) + ', Q = ' + fmt(Q, 4));
      var arr = 1e9 * eta, wait = arr >= 1 ? tr('每秒到 ' + lkBig(arr) + ' 个', lkBig(arr) + ' arrive each second')
        : 1 / arr < 3.156e7 ? tr('每 ' + lkBig(1 / arr) + ' 秒到 1 个', 'one arrives every ' + lkBig(1 / arr) + ' seconds') : tr('每 ' + lkBig(1 / arr / 3.156e7) + ' 年到 1 个', 'one arrives every ' + lkBig(1 / arr / 3.156e7) + ' years');
      setRead(out, [
        'L = ' + lkInt(L) + ' km · α = ' + fmt(al, 2) + ' dB/km' + tr(' · 损耗 ', ' · loss ') + fmt(db, 1) + ' dB · η = 10^(−αL/10) = ' + sci10(eta, 3),
        tr('源每秒发 10⁹ 个光子：', 'A source of 10⁹ photons a second: ') + wait + tr(' · 不中继的上限 −log₂(1 − η) = ', ' · bound without a repeater, −log₂(1 − η) = ') + sci10(lkBound(eta), 3) + tr(' 比特/脉冲', ' bits per pulse'),
        N === 1 ? tr('N = 1：没有分段，一段的透过率就是 η', 'N = 1: no cut, so the transmittance of the one segment is η itself')
          : tr('分成 N = ' + N + ' 段，每段 ' + lkLen(L / N) + ' km：一段的透过率 η^(1/' + N + ') = ', 'Cut into N = ' + N + ' segments of ' + lkLen(L / N) + ' km: transmittance of one segment η^(1/' + N + ') = ') + sci10(es, 3) + tr('，一段的上限 ', ', bound for one segment ') + sci10(lkBound(es), 3) + (N === 2 ? tr('（这就是 √η，双场 QKD 的标度）', ' (this is √η, the scaling of twin-field QKD)') : ''),
        'V = ' + fmt(V, 3) + (N === 1 ? tr(' · 只有一对，不用交换', ' · one pair, no swap needed') : tr(' · ' + (N - 1) + ' 次纠缠交换之后 V^N = ', ' · after ' + (N - 1) + (N === 2 ? ' entanglement swap' : ' entanglement swaps') + ' V^N = ') + fmt(vn, 4)) + ' · S = ' + fmt(Sv, 4) + ' · Q = ' + fmt(Q, 4),
        tr('还能违反 Bell 不等式（S > 2）？', 'Still violates the Bell inequality (S > 2)? ') + (Sv > 2 ? tr('能', 'yes') : tr('不能', 'no')) + tr(' · 错误率低于 11%，还能按 1 − 2h(Q) 提取密钥？', ' · error rate below 11%, so that 1 − 2h(Q) still gives a key? ') + (Q < BB_QT ? tr('能，密钥率 ', 'yes, key rate ') + fmt(1 - 2 * bbH(Q), 4) : tr('不能', 'no'))
      ]);
    }
    [sl, sa, sv].forEach(function (s) { s.input.addEventListener('input', draw); });
    sn.addEventListener('change', draw);
    lifecycle(box, cv, draw);
  }

  /* ---------------------------------------------------------------------------------------
   * 34. Ramsey's method of two separated pulses (Degen, Reinhard and Cappellaro, arXiv:1611.02427, Sec. IV.C).
   *     An atom starts in |0⟩ (north pole). A π/2 pulse about y puts the arrow on the equator at +x; during the
   *     wait T the atom and the laser drift apart by the phase φ = 2π·δf·T, so the arrow sits at the angle φ on
   *     the equator; a second π/2 pulse about y maps (x, y, z) → (z, y, −x). Hence z = −cos φ and
   *       P(|1⟩) = (1 − z)/2 = (1 + cos φ)/2,     full width at half maximum of the centre fringe = 1/(2T).
   *     One run counts k of N atoms in |1⟩: k is binomial, so k/N scatters by √(P(1 − P)/N) (projection noise).
   *     At half height the slope is |dP/dφ| = 1/2, which gives δφ = 1/√N and δf = 1/(2π·T·√N).
   *     Counts are exact Bernoulli draws up to N = 2000 and a clamped normal approximation above.
   * ------------------------------------------------------------------------------------- */
  function rmNorm() { var u = 1 - Math.random(), v = Math.random(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); }
  function rmCount(n, p) {
    if (p <= 0) return 0;
    if (p >= 1) return n;
    if (n <= 2000) { var k = 0, i; for (i = 0; i < n; i++) if (Math.random() < p) k++; return k; }
    return Math.max(0, Math.min(n, Math.round(n * p + Math.sqrt(n * p * (1 - p)) * rmNorm())));
  }
  function rmP(df, T) { return (1 + Math.cos(2 * Math.PI * df * T)) / 2; }
  function ramsey(box) {
    var cv = makeCanvas(box, 0.46, 330, 600), ctx = cv.ctx;
    var row = el('div', { class: 'qsim-row' }); box.appendChild(row);
    var sd = slider(row, '激光与原子的频率差 δf（Hz）', 'Detuning δf of the laser from the atom (Hz)', -2, 2, 0.01, 0.25);
    var sT = slider(row, '两个脉冲之间的等待 T（s）', 'Wait T between the two pulses (s)', 0.25, 4, 0.25, 1);
    var sN = select(row, '每轮的原子数 N', 'Atoms per run N', [1, 100, 10000, 1000000].map(function (x) { return { value: String(x), label: lkInt(x) }; }), '100');
    var row2 = el('div', { class: 'qsim-row' }); box.appendChild(row2);
    var run = button(row2, '测一轮', 'Run once'), scan = button(row2, '扫一遍（41 个频率）', 'Scan (41 detunings)'), clr = button(row2, '清空', 'Clear');
    var out = readout(box);
    var S = { pts: [], last: null };

    function draw() {
      var w = cv.size.w, h = cv.size.h, phone = w < PHONE, df = sd.v, T = sT.v, N = Number(sN.value), i;
      var phi = 2 * Math.PI * df * T, P = rmP(df, T), sdv = Math.sqrt(P * (1 - P) / N);
      sd.out.textContent = num(df, 2) + ' Hz'; sT.out.textContent = fmt(T, 2) + ' s';
      ctx.clearRect(0, 0, w, h);
      font(ctx, 11); ctx.fillStyle = css('--ink-2'); ctx.textAlign = 'left';
      put(ctx, phone ? tr('虚线：等待结束时；实线：第二个脉冲之后', 'Dashed: end of the wait; solid: after pulse 2') : tr('虚线箭头：等待结束时（在赤道上转过 φ）；实线箭头：第二个脉冲之后', 'Dashed arrow: at the end of the wait (turned by φ on the equator); solid arrow: after the second pulse'), 8, 16, w);
      var sw = phone ? w : w * 0.44, sh = phone ? 300 : h, R = Math.min(sw / 2 - 46, sh / 2 - 56), cx = sw / 2, cy = sh / 2 + 14;
      bsphere(ctx, cx, cy, R, w);
      var arc = [], steps = Math.max(2, Math.ceil(Math.abs(phi) / 0.05));
      for (i = 0; i <= steps; i++) arc.push([Math.cos(phi * i / steps), Math.sin(phi * i / steps), 0]);
      bcurve(ctx, cx, cy, R, arc, css('--ink-2'), 1.6);
      ctx.setLineDash([5, 4]); barrow(ctx, cx, cy, R, [Math.cos(phi), Math.sin(phi), 0], css('--ink-2'), 1.8); ctx.setLineDash([]);
      barrow(ctx, cx, cy, R, [0, Math.sin(phi), -Math.cos(phi)], css('--qu'), 3);
      // the fringe
      var gx0 = (phone ? 0 : sw) + 44, gx1 = w - 14, gy1 = (phone ? sh : 0) + 50, gy0 = h - 44;
      var GX = function (d) { return gx0 + (d + 2) / 4 * (gx1 - gx0); }, GY = function (pv) { return gy0 - pv * (gy0 - gy1); };
      font(ctx, 11); ctx.fillStyle = css('--ink-2'); ctx.textAlign = 'left';
      put(ctx, phone ? tr('测到 |1⟩ 的比例', 'Fraction found in |1⟩') : tr('测到 |1⟩ 的比例：曲线是 (1 + cos 2πδfT)/2，圆点是一轮一轮数出来的', 'Fraction found in |1⟩: the curve is (1 + cos 2πδfT)/2, the dots are counted run by run'), gx0 - 36, gy1 - 16, w);
      axes(ctx, gx0, gy0, gx1, gy1);
      ctx.textAlign = 'center'; [-2, -1, 0, 1, 2].forEach(function (d) { ctx.fillText(num(d, 0), GX(d), gy0 + 14); ctx.fillRect(GX(d) - 0.5, gy0, 1, 4); });
      put(ctx, tr('频率差 δf（Hz）', 'detuning δf (Hz)'), (gx0 + gx1) / 2, gy0 + 30, w);
      ctx.textAlign = 'right'; ctx.fillText('0', gx0 - 5, GY(0) + 4); ctx.fillText('½', gx0 - 5, GY(0.5) + 4); ctx.fillText('1', gx0 - 5, GY(1) + 4);
      ctx.strokeStyle = css('--ink-3'); ctx.lineWidth = 1; ctx.setLineDash([2, 3]); ctx.beginPath(); ctx.moveTo(gx0, GY(0.5)); ctx.lineTo(gx1, GY(0.5)); ctx.stroke(); ctx.setLineDash([]);
      ctx.strokeStyle = css('--qu'); ctx.lineWidth = 2; ctx.beginPath();
      for (i = 0; i <= 400; i++) { var d = -2 + i / 100, y = GY(rmP(d, T)); if (i) ctx.lineTo(GX(d), y); else ctx.moveTo(GX(d), y); }
      ctx.stroke();
      // the width of the centre fringe at half height
      var hw = 1 / (4 * T);
      ctx.strokeStyle = css('--ink'); ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(GX(-hw), GY(0.5)); ctx.lineTo(GX(hw), GY(0.5)); ctx.stroke();
      [-hw, hw].forEach(function (e) { ctx.beginPath(); ctx.moveTo(GX(e), GY(0.5) - 5); ctx.lineTo(GX(e), GY(0.5) + 5); ctx.stroke(); });
      // the runs so far
      S.pts.forEach(function (p) { ctx.fillStyle = css('--ink'); ctx.globalAlpha = 0.55; ctx.beginPath(); ctx.arc(GX(p[0]), GY(p[1]), 2.6, 0, 7); ctx.fill(); });
      ctx.globalAlpha = 1;
      ctx.strokeStyle = css('--ink-3'); ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(GX(df), gy0); ctx.lineTo(GX(df), gy1); ctx.stroke();
      ctx.fillStyle = css('--qu'); ctx.beginPath(); ctx.arc(GX(df), GY(P), 5, 0, 7); ctx.fill();
      cv.cv.setAttribute('aria-label', tr('Ramsey 条纹：δf = ', 'Ramsey fringe: δf = ') + num(df, 2) + ' Hz, T = ' + fmt(T, 2) + ' s, N = ' + lkInt(N) + ', P = ' + fmt(P, 4));
      var rows = [
        'φ = 2π·δf·T = ' + num(phi / Math.PI, 3) + 'π · P = (1 + cos φ)/2 = ' + fmt(P, 4),
        tr('中央条纹的半高全宽 1/(2T) = ', 'Full width of the centre fringe at half height, 1/(2T) = ') + fmt(1 / (2 * T), 4) + ' Hz',
        sdv < 5e-5 ? tr('一轮 N = ' + lkInt(N) + ' 个原子：这里在条纹的顶或底，数出的比例几乎不散开，但对 δf 的小变化也没有反应', 'One run of N = ' + lkInt(N) + ' atoms: at the top or bottom of a fringe the counted fraction hardly scatters, but it does not respond to a small change of δf either')
          : tr('一轮 N = ' + lkInt(N) + ' 个原子：数出的比例在 P 上下散开 √(P(1 − P)/N) = ', 'One run of N = ' + lkInt(N) + ' atoms: the counted fraction scatters about P by √(P(1 − P)/N) = ') + fmt(sdv, 4),
        tr('半高处：相位误差 1/√N = ', 'At half height: phase error 1/√N = ') + fmt(1 / Math.sqrt(N), 4) + tr('，换成频率 1/(2π·T·√N) = ', ', as a frequency 1/(2π·T·√N) = ') + fmt(1 / (2 * Math.PI * T * Math.sqrt(N)), 5) + ' Hz'
      ];
      if (S.last) rows.push(tr('上一轮：', 'Last run: ') + lkInt(S.last[0]) + ' / ' + lkInt(S.last[1]) + ' = ' + fmt(S.last[0] / S.last[1], 4) + tr(' · 已画 ', ' · ') + S.pts.length + tr(' 个点', S.pts.length === 1 ? ' dot drawn' : ' dots drawn'));
      setRead(out, rows);
    }
    function one(df) { var N = Number(sN.value), k = rmCount(N, rmP(df, sT.v)); S.pts.push([df, k / N]); if (S.pts.length > 600) S.pts.shift(); S.last = [k, N]; }
    function wipe() { S.pts = []; S.last = null; draw(); }
    sd.input.addEventListener('input', draw);
    sT.input.addEventListener('input', wipe);
    sN.addEventListener('change', wipe);
    run.addEventListener('click', function () { one(sd.v); draw(); });
    scan.addEventListener('click', function () { var i; for (i = 0; i <= 40; i++) one(-2 + i / 10); draw(); });
    clr.addEventListener('click', wipe);
    lifecycle(box, cv, draw);
  }

  /* ---------------------------------------------------------------------------------------
   * 35. The two quantum noises of an interferometer, and squeezing (a toy model).
   *     Shot noise is flat in frequency and falls as 1/√P with the power P in the arms; radiation-pressure noise
   *     grows as √P and falls as 1/f². The two are set equal at 43 Hz for P = 350 kW, the figures given by
   *     Ganapathy et al., Phys. Rev. X 13, 041021 (2023); amplitudes are in units of the shot noise at 350 kW.
   *     Squeezing by x dB multiplies the noise of one direction (quadrature) by g = 10^(−x/20) and that of the
   *     other by 1/g. "Phase only" lowers the shot noise and raises the radiation-pressure noise at every
   *     frequency; "frequency-dependent" turns the ellipse with frequency, by θ = arctan((f×/f)²), so that the
   *     sum of the two is lowered by g everywhere. Left out: the response of the arm cavities above a few
   *     hundred hertz, optical loss (real anti-squeezing exceeds the squeezing), and every noise that is not
   *     quantum (seismic, thermal).
   * ------------------------------------------------------------------------------------- */
  function qnAmp(f, P, db, mode) {
    var shot = Math.sqrt(350 / P), rp = Math.sqrt(P / 350) * (43 / f) * (43 / f), g = Math.pow(10, -db / 20);
    if (mode === 'phase') { shot *= g; rp /= g; }
    if (mode === 'fd') { shot *= g; rp *= g; }
    return [Math.sqrt(shot * shot + rp * rp), shot, rp];
  }
  function qnoise(box) {
    var cv = makeCanvas(box, 0.46, 330, 570), ctx = cv.ctx;
    var row = el('div', { class: 'qsim-row' }); box.appendChild(row);
    var sp = slider(row, '干涉臂里的光功率（kW）', 'Light power in the arms (kW)', 100, 800, 10, 350);
    var sq = slider(row, '压缩（dB）', 'Squeezing (dB)', 0, 10, 0.1, 4);
    var sm = select(row, '怎样压缩', 'Kind of squeezing', [
      { value: 'none', zh: '不压缩', en: 'none' }, { value: 'phase', zh: '只压相位方向', en: 'phase direction only' }, { value: 'fd', zh: '随频率转动', en: 'turned with frequency' }], 'phase');
    var out = readout(box);
    var F0 = 10, F1 = 2000, A0 = 0.2, A1 = 30;

    function draw() {
      var w = cv.size.w, h = cv.size.h, phone = w < PHONE, P = sp.v, db = sq.v, mode = sm.value, i;
      var g = Math.pow(10, -db / 20), fx = 43 * Math.sqrt(P / 350), fworse = fx * Math.pow(10, db / 40);
      sp.out.textContent = fmt(P, 0) + ' kW'; sq.out.textContent = fmt(db, 1) + ' dB';
      ctx.clearRect(0, 0, w, h);
      var px0 = 46, px1 = phone ? w - 14 : w * 0.6 - 10, py1 = 46, py0 = (phone ? 330 : h) - 40;
      var PX = function (f) { return px0 + Math.log(f / F0) / Math.log(F1 / F0) * (px1 - px0); };
      var PY = function (a) { return py0 - Math.log(Math.max(A0, Math.min(A1, a)) / A0) / Math.log(A1 / A0) * (py0 - py1); };
      font(ctx, 11); ctx.fillStyle = css('--ink-2'); ctx.textAlign = 'left';
      put(ctx, phone ? tr('量子噪声的幅度（两轴都是对数）', 'Quantum noise amplitude (log axes)') : tr('量子噪声的幅度随频率的变化（两轴都是对数；单位：350 kW 不压缩时的散粒噪声）', 'Quantum noise amplitude against frequency (both axes logarithmic; unit: the shot noise at 350 kW without squeezing)'), 8, 16, w);
      axes(ctx, px0, py0, px1, py1);
      ctx.textAlign = 'center'; [10, 43, 100, 1000].forEach(function (f) { ctx.fillText(lkInt(f), PX(f), py0 + 14); ctx.fillRect(PX(f) - 0.5, py0, 1, 4); });
      put(ctx, tr('频率（Hz）', 'frequency (Hz)'), (px0 + px1) / 2, py0 + 30, w);
      ctx.textAlign = 'right'; [0.3, 1, 3, 10].forEach(function (a) { ctx.fillText(String(a), px0 - 5, PY(a) + 4); ctx.fillRect(px0 - 3, PY(a) - 0.5, 3, 1); });
      function curve(k, md, col, lw, dash) {
        ctx.strokeStyle = col; ctx.lineWidth = lw; ctx.setLineDash(dash); ctx.beginPath();
        for (i = 0; i <= 160; i++) { var f = F0 * Math.pow(F1 / F0, i / 160), a = qnAmp(f, P, db, md)[k]; if (i) ctx.lineTo(PX(f), PY(a)); else ctx.moveTo(PX(f), PY(a)); }
        ctx.stroke(); ctx.setLineDash([]);
      }
      ctx.save(); ctx.beginPath(); ctx.rect(px0, py1, px1 - px0, py0 - py1); ctx.clip();
      curve(1, mode, css('--ink-3'), 1.2, [2, 3]); curve(2, mode, css('--ink-3'), 1.2, [6, 4]);
      curve(0, 'none', css('--ink-2'), 1.4, []);
      if (mode !== 'none') curve(0, mode, css('--qu'), 2.6, []);
      ctx.restore();
      var key = [[css('--ink-2'), 1.4, [], tr('合计，不压缩', 'total, no squeezing')]];
      if (mode !== 'none') key.push([css('--qu'), 2.6, [], tr('合计，压缩后', 'total, squeezed')]);
      key.push([css('--ink-3'), 1.2, [2, 3], tr('散粒噪声', 'shot noise')], [css('--ink-3'), 1.2, [6, 4], tr('辐射压噪声', 'radiation pressure')]);
      var kx = px1 - (phone ? 128 : 150), ky = py1 + 12;                       // the key, in the empty corner at the top right
      key.forEach(function (it, ii) {
        ctx.strokeStyle = it[0]; ctx.lineWidth = it[1]; ctx.setLineDash(it[2]); ctx.beginPath(); ctx.moveTo(kx, ky + ii * 15 - 4); ctx.lineTo(kx + 22, ky + ii * 15 - 4); ctx.stroke(); ctx.setLineDash([]);
        font(ctx, 11); ctx.fillStyle = it[0] === css('--qu') ? css('--qu') : css('--ink-2'); ctx.textAlign = 'left'; ctx.fillText(it[3], kx + 28, ky + ii * 15);
      });
      // the noise ellipse at 20 Hz and at 1 kHz: horizontal = amplitude direction, vertical = phase direction
      var bx0 = phone ? 0 : w * 0.6, bw = (phone ? w : w * 0.4) / 2, by = phone ? 330 + 108 : h / 2 + 10, r0 = Math.min(bw / 2 - 30, 44);
      [[20, tr('20 Hz', '20 Hz'), tr('要紧的是幅度方向', 'what matters: amplitude')], [1000, tr('1 kHz', '1 kHz'), tr('要紧的是相位方向', 'what matters: phase')]].forEach(function (it, ii) {
        var cx = bx0 + bw * (ii + 0.5), th = mode === 'fd' ? Math.atan(Math.pow(fx / it[0], 2)) : 0, a = mode === 'none' ? 1 : 1 / g, b = mode === 'none' ? 1 : g;
        var sc = r0 / Math.max(1.6, Math.pow(10, db / 20));
        ctx.strokeStyle = css('--ink-3'); ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(cx - r0 - 8, by); ctx.lineTo(cx + r0 + 8, by); ctx.moveTo(cx, by - r0 - 8); ctx.lineTo(cx, by + r0 + 8); ctx.stroke();
        ctx.strokeStyle = css('--ink'); ctx.lineWidth = 2.4; ctx.beginPath();
        if (ii === 0) { ctx.moveTo(cx - r0 - 8, by); ctx.lineTo(cx + r0 + 8, by); } else { ctx.moveTo(cx, by - r0 - 8); ctx.lineTo(cx, by + r0 + 8); }
        ctx.stroke();
        ctx.strokeStyle = css('--ink-2'); ctx.lineWidth = 1.2; ctx.setLineDash([3, 3]); ctx.beginPath(); ctx.arc(cx, by, sc, 0, 7); ctx.stroke(); ctx.setLineDash([]);
        ctx.strokeStyle = css('--qu'); ctx.lineWidth = 2.2; ctx.beginPath(); ctx.ellipse(cx, by, a * sc, b * sc, th, 0, 2 * Math.PI); ctx.stroke();
        font(ctx, 12, true); ctx.fillStyle = css('--ink'); ctx.textAlign = 'center'; put(ctx, it[1], cx, by - r0 - 18, w);
        font(ctx, 11); ctx.fillStyle = css('--ink-2'); put(ctx, it[2], cx, by + r0 + 24, w);
      });
      font(ctx, 11); ctx.fillStyle = css('--ink-2'); ctx.textAlign = 'center';
      put(ctx, phone ? tr('虚线圆：真空；实线：压缩后', 'Dashed circle: vacuum; solid: squeezed') : tr('虚线圆：真空的涨落；实线：压缩后（横向是幅度，纵向是相位）', 'Dashed circle: vacuum; solid: squeezed (across: amplitude, up: phase)'), bx0 + bw, by + r0 + 42, w);
      cv.cv.setAttribute('aria-label', tr('量子噪声：功率 ', 'Quantum noise: power ') + fmt(P, 0) + ' kW, ' + fmt(db, 1) + ' dB, ' + mode);
      function rel(f) { return fmt(qnAmp(f, P, db, mode)[0] / qnAmp(f, P, 0, 'none')[0], 3); }
      var rows = [
        'P = ' + fmt(P, 0) + tr(' kW：散粒噪声 ×√(350/P) = ', ' kW: shot noise ×√(350/P) = ') + fmt(Math.sqrt(350 / P), 3) + tr(' · 两种噪声在 f× = 43·√(P/350) = ', ' · the two noises are equal at f× = 43·√(P/350) = ') + fmt(fx, 1) + ' Hz',
        tr('压缩 ', 'Squeezing by ') + fmt(db, 1) + tr(' dB：被压的方向 ×10^(−dB/20) = ', ' dB: the squeezed direction ×10^(−dB/20) = ') + fmt(g, 3) + tr('，另一个方向 ×', ', the other direction ×') + fmt(1 / g, 3) + tr(' · 对散粒噪声相当于光功率 ×', ' · for the shot noise this equals a power ×') + fmt(Math.pow(10, db / 10), 2)
      ];
      if (mode === 'none') rows.push(tr('不压缩：从出口进来的是普通的真空，两个方向的涨落一样大', 'No squeezing: what enters at the output port is ordinary vacuum, with equal fluctuations in both directions'));
      else rows.push(tr('与同样功率、不压缩相比：20 Hz ×', 'Against the same power without squeezing: 20 Hz ×') + rel(20) + ' · 100 Hz ×' + rel(100) + ' · 1 kHz ×' + rel(1000));
      if (mode === 'phase') rows.push(db < 0.05 ? tr('0 dB：与不压缩相同', '0 dB: the same as no squeezing') : tr('只压相位：', 'Phase only: ') + fmt(fworse, 1) + tr(' Hz 以下反而比不压缩更吵（f×·10^(dB/40)）', ' Hz and below it is noisier than with no squeezing (f×·10^(dB/40))'));
      if (mode === 'fd') rows.push(tr('随频率转动：椭圆在 20 Hz 转了 ', 'Turned with frequency: the ellipse is turned by ') + fmt(Math.atan(Math.pow(fx / 20, 2)) / D2R, 1) + tr('°，在 1 kHz 转了 ', '° at 20 Hz and by ') + fmt(Math.atan(Math.pow(fx / 1000, 2)) / D2R, 1) + tr('°；每个频率都安静了同样的倍数', '° at 1 kHz; every frequency is quieter by the same factor'));
      setRead(out, rows);
    }
    [sp, sq].forEach(function (s) { s.input.addEventListener('input', draw); });
    sm.addEventListener('change', draw);
    lifecycle(box, cv, draw);
  }

  /* ---------------------------------------------------------------------------------------
   * 36. The DC SQUID: two Josephson junctions in parallel (Feynman Lectures III, Sec. 21-9).
   *     Each junction carries J = J₀·sin δ. A flux Φ through the loop makes the two phases differ by
   *     δ_b − δ_a = 2π·Φ/Φ₀ with Φ₀ = h/2e, so with δ_a = δ₀ − πΦ/Φ₀ and δ_b = δ₀ + πΦ/Φ₀
   *       J_total = 2J₀·sin δ₀·cos(πΦ/Φ₀),        J_max = 2J₀·|cos(πΦ/Φ₀)|.
   *     The picture adds the two currents as two arrows of length J₀ that the flux turns apart by ±πΦ/Φ₀.
   *     Left out: the self-inductance of the loop, unequal junctions, and the electronics that locks a real
   *     SQUID to one point of the pattern.
   * ------------------------------------------------------------------------------------- */
  var SQ_PHI0 = 6.62607015e-34 / (2 * 1.602176634e-19);
  function sqB(b) {
    var a = Math.abs(b), u = a >= 1 ? [1, ' T'] : a >= 1e-3 ? [1e3, ' mT'] : a >= 1e-6 ? [1e6, ' μT'] : a >= 1e-9 ? [1e9, ' nT'] : a >= 1e-12 ? [1e12, ' pT'] : [1e15, ' fT'];
    return a === 0 ? '0 T' : num(b * u[0], 3) + u[1];
  }
  function squid(box) {
    var cv = makeCanvas(box, 0.44, 320, 600), ctx = cv.ctx;
    var row = el('div', { class: 'qsim-row' }); box.appendChild(row);
    var sx = slider(row, '穿过环的磁通 Φ/Φ₀', 'Flux through the loop, Φ/Φ₀', -2, 2, 0.01, 0.25);
    var sa = select(row, '环的面积', 'Area of the loop', [{ value: '0.01', label: '0.01 mm²' }, { value: '1', label: '1 mm²' }, { value: '100', label: '100 mm²' }], '1');
    sa.style.minWidth = '7.5em';
    var out = readout(box);

    function draw() {
      var w = cv.size.w, h = cv.size.h, phone = w < PHONE, x = sx.v, A = Number(sa.value) * 1e-6, i;
      var c = Math.cos(Math.PI * x), im = Math.abs(c);
      sx.out.textContent = num(x, 2);
      ctx.clearRect(0, 0, w, h);
      font(ctx, 11); ctx.fillStyle = css('--ink-2'); ctx.textAlign = 'left';
      put(ctx, phone ? tr('两个结并联；磁通把两支电流的相位拉开', 'Two junctions in parallel; the flux pulls the two phases apart') : tr('两个 Josephson 结并联成一个环；穿过环的磁通把两支电流的相位拉开', 'Two Josephson junctions in parallel form a loop; the flux through it pulls the phases of the two branches apart'), 8, 16, w);
      // the loop
      var lw = phone ? w : w * 0.5, lh = phone ? 290 : h, cx = lw * 0.36, cy = lh * 0.52, rw = Math.min(lw * 0.22, 92), rh = Math.min(lh * 0.26, 70);
      ctx.strokeStyle = css('--ink'); ctx.lineWidth = 2;
      ctx.strokeRect(cx - rw, cy - rh, 2 * rw, 2 * rh);
      ctx.beginPath(); ctx.moveTo(cx - rw - 34, cy); ctx.lineTo(cx - rw, cy); ctx.moveTo(cx + rw, cy); ctx.lineTo(cx + rw + 34, cy); ctx.stroke();
      [[cy - rh, 'a'], [cy + rh, 'b']].forEach(function (j) {
        ctx.fillStyle = css('--surface'); ctx.fillRect(cx - 7, j[0] - 7, 14, 14);
        ctx.strokeStyle = css('--qu'); ctx.lineWidth = 2.2; ctx.beginPath(); ctx.moveTo(cx - 6, j[0] - 6); ctx.lineTo(cx + 6, j[0] + 6); ctx.moveTo(cx - 6, j[0] + 6); ctx.lineTo(cx + 6, j[0] - 6); ctx.stroke();
        font(ctx, 12, true); ctx.fillStyle = css('--qu'); ctx.textAlign = 'center'; ctx.fillText(j[1], cx, j[0] + (j[1] === 'a' ? -12 : 22));
      });
      font(ctx, 12, true); ctx.fillStyle = css('--ink'); ctx.textAlign = 'center';
      ctx.fillText('Φ = ' + num(x, 2) + ' Φ₀', cx, cy + 4);
      font(ctx, 11); ctx.fillStyle = css('--ink-2'); ctx.textAlign = 'left'; put(ctx, phone ? 'I →' : tr('电流 →', 'current →'), cx - rw - (phone ? 30 : 60), cy - 8, w);
      // the two arrows and their sum
      var ax = lw * 0.82, ay = cy, L = Math.min(rh * 0.7, 48), t1 = -Math.PI * x, t2 = Math.PI * x;
      var p1 = [ax + L * Math.sin(t1), ay - L * Math.cos(t1)], p2 = [p1[0] + L * Math.sin(t2), p1[1] - L * Math.cos(t2)];
      ctx.strokeStyle = css('--ink-3'); ctx.lineWidth = 1; ctx.setLineDash([2, 3]); ctx.beginPath(); ctx.moveTo(ax, ay + 2 * L + 4); ctx.lineTo(ax, ay - 2 * L - 4); ctx.stroke(); ctx.setLineDash([]);
      ctx.strokeStyle = css('--ink-2'); ctx.fillStyle = css('--ink-2'); ctx.lineWidth = 1.8; arrowTo(ctx, ax, ay, p1[0], p1[1], 6); arrowTo(ctx, p1[0], p1[1], p2[0], p2[1], 6);
      if (im > 0.02) { ctx.strokeStyle = css('--qu'); ctx.fillStyle = css('--qu'); ctx.lineWidth = 3; arrowTo(ctx, ax, ay, p2[0], p2[1], 8); }
      else { ctx.fillStyle = css('--qu'); ctx.beginPath(); ctx.arc(ax, ay, 4, 0, 7); ctx.fill(); }
      font(ctx, 11); ctx.fillStyle = css('--ink-2'); ctx.textAlign = 'center';
      put(ctx, tr('a + b = 合计', 'a + b = total'), ax, (phone ? lh - 14 : ay + 2 * L + 22), w);
      // the pattern
      var gx0 = (phone ? 0 : lw) + 46, gx1 = w - 14, gy1 = (phone ? lh : 0) + 50, gy0 = h - 44;
      var GX = function (v) { return gx0 + (v + 2) / 4 * (gx1 - gx0); }, GY = function (v) { return gy0 - v * (gy0 - gy1); };
      font(ctx, 11); ctx.fillStyle = css('--ink-2'); ctx.textAlign = 'left';
      put(ctx, tr('最大超导电流 I_max/(2I₀) = |cos(πΦ/Φ₀)|', 'Largest supercurrent, I_max/(2I₀) = |cos(πΦ/Φ₀)|'), gx0 - 38, gy1 - 16, w);
      axes(ctx, gx0, gy0, gx1, gy1);
      ctx.textAlign = 'center'; [-2, -1, 0, 1, 2].forEach(function (v) { ctx.fillText(num(v, 0), GX(v), gy0 + 14); ctx.fillRect(GX(v) - 0.5, gy0, 1, 4); });
      put(ctx, 'Φ/Φ₀', (gx0 + gx1) / 2, gy0 + 30, w);
      ctx.textAlign = 'right'; ctx.fillText('0', gx0 - 5, GY(0) + 4); ctx.fillText('1', gx0 - 5, GY(1) + 4);
      ctx.strokeStyle = css('--qu'); ctx.lineWidth = 2; ctx.beginPath();
      for (i = 0; i <= 400; i++) { var v = -2 + i / 100, yy = GY(Math.abs(Math.cos(Math.PI * v))); if (i) ctx.lineTo(GX(v), yy); else ctx.moveTo(GX(v), yy); }
      ctx.stroke();
      ctx.strokeStyle = css('--ink-3'); ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(GX(x), gy0); ctx.lineTo(GX(x), gy1); ctx.stroke();
      ctx.fillStyle = css('--qu'); ctx.beginPath(); ctx.arc(GX(x), GY(im), 5, 0, 7); ctx.fill();
      cv.cv.setAttribute('aria-label', 'SQUID: Φ/Φ₀ = ' + num(x, 2) + ', I_max/(2I₀) = ' + fmt(im, 4));
      setRead(out, [
        'Φ = ' + num(x, 2) + ' Φ₀ · Φ₀ = h/2e = ' + sci10(SQ_PHI0, 3) + ' Wb' + tr(' · 两个结的相位相差 2π·Φ/Φ₀ = ', ' · the phases of the two junctions differ by 2π·Φ/Φ₀ = ') + num(360 * x, 1) + '°',
        'I_max = 2I₀·|cos(πΦ/Φ₀)| = ' + fmt(im, 4) + ' × 2I₀' + (im < 0.02 ? tr('：两支电流正好抵消', ': the two branches cancel') : Math.abs(im - 1) < 5e-4 ? tr('：两支电流同相，加到最大', ': the two branches are in step and add fully') : ''),
        tr('环的面积 ', 'Loop area ') + sa.value + tr(' mm²：这些磁通相当于磁场 B = Φ/面积 = ', ' mm²: this flux is a field B = Φ/area = ') + sqB(x * SQ_PHI0 / A),
        tr('磁场每变 Φ₀/面积 = ', 'Each change of the field by Φ₀/area = ') + sqB(SQ_PHI0 / A) + tr('，图样走完一个周期；十分之一个周期是 ', ' takes the pattern through one period; a tenth of a period is ') + sqB(SQ_PHI0 / A / 10)
      ]);
    }
    sx.input.addEventListener('input', draw);
    sa.addEventListener('change', draw);
    lifecycle(box, cv, draw);
  }

  /* ---------------------------------------------------------------------------------------
   * 37. Random circuit sampling and the linear cross-entropy benchmark (Phase 12).
   *     A chain of 10 qubits. Each cycle: one of √X, √Y, √W on every qubit (never the same gate twice
   *     in a row on one qubit), then CZ on neighbouring pairs, the pairs alternating from cycle to cycle.
   *     p(x) = |⟨x|ψ⟩|². Porter–Thomas: the share of bit strings with D·p > x is e^(−x), D = 2^n.
   *     Linear XEB: F = D·⟨p(x_i)⟩ − 1 over the sampled strings (Arute et al., Nature 574, 505 (2019), Eq. 1).
   *     A device of fidelity F is modelled as: with probability F a draw from p, otherwise a uniform draw,
   *     so a bin of D·p holding the share a of all strings and the total probability b is drawn with chance (1 − F)·a + F·b.
   * ------------------------------------------------------------------------------------- */
  var XB = { N: 10, MAX: 24, BIN: 0.5, XMAX: 6 };
  function xbRand(seed) {                          // mulberry32: a small seeded generator, so a circuit can be drawn again
    return function () { seed = (seed + 0x6D2B79F5) | 0; var t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  }
  function xbCircuit(seed) {                       // [cycle][qubit] → 0, 1 or 2 (√X, √Y, √W)
    var r = xbRand(seed), g = [], last = [], c, q, k, row;
    for (q = 0; q < XB.N; q++) last.push(-1);
    for (c = 0; c < XB.MAX; c++) { row = []; for (q = 0; q < XB.N; q++) { do { k = Math.floor(r() * 3); } while (k === last[q]); last[q] = k; row.push(k); } g.push(row); }
    return g;
  }
  function xbRun(g, m) {                           // the probabilities of all 2^n bit strings after m cycles
    var D = 1 << XB.N, re = new Float64Array(D), im = new Float64Array(D), s = Math.SQRT1_2, c, q, i;
    var G = [[[s, 0], [0, -s], [0, -s], [s, 0]], [[s, 0], [-s, 0], [s, 0], [s, 0]], [[s, 0], [-0.5, -0.5], [0.5, -0.5], [s, 0]]];   // rows of [[a, b], [c, d]], each entry [re, im]
    re[0] = 1;
    for (c = 0; c < m; c++) {
      for (q = 0; q < XB.N; q++) {
        var u = G[g[c][q]], bit = 1 << q;
        for (i = 0; i < D; i++) if (!(i & bit)) {
          var j = i | bit, ar = re[i], ai = im[i], br = re[j], bi = im[j];
          re[i] = u[0][0] * ar - u[0][1] * ai + u[1][0] * br - u[1][1] * bi; im[i] = u[0][0] * ai + u[0][1] * ar + u[1][0] * bi + u[1][1] * br;
          re[j] = u[2][0] * ar - u[2][1] * ai + u[3][0] * br - u[3][1] * bi; im[j] = u[2][0] * ai + u[2][1] * ar + u[3][0] * bi + u[3][1] * br;
        }
      }
      for (q = c % 2; q < XB.N - 1; q += 2) { var both = (1 << q) | (1 << (q + 1)); for (i = 0; i < D; i++) if ((i & both) === both) { re[i] = -re[i]; im[i] = -im[i]; } }
    }
    var p = new Float64Array(D); for (i = 0; i < D; i++) p[i] = re[i] * re[i] + im[i] * im[i];
    return p;
  }
  function xeb(box) {
    var cv = makeCanvas(box, 0.46, 330, 610), ctx = cv.ctx;
    var row = el('div', { class: 'qsim-row' }); box.appendChild(row);
    var sm = slider(row, '线路的轮数 m', 'Cycles m of the circuit', 1, XB.MAX, 1, 16);
    var sf = slider(row, '设备的保真度 F', 'Fidelity F of the device', 0, 1, 0.01, 0.2);
    var row2 = el('div', { class: 'qsim-row' }); box.appendChild(row2);
    var b1 = button(row2, '抽 100 个比特串', 'Draw 100 bit strings'), b2 = button(row2, '抽 10,000 个', 'Draw 10,000'), clr = button(row2, '清零', 'Reset'), nw = button(row2, '换一条线路', 'New circuit');
    var out = readout(box);
    var D = 1 << XB.N, NB = Math.round(XB.XMAX / XB.BIN);
    var S = { seed: 2019, g: null, p: null, cum: null, all: null, wt: null, m2: 0, k: 0, sum: 0, sq: 0, hist: null, lastIdx: [] };

    function clear() { S.k = 0; S.sum = 0; S.sq = 0; S.hist = new Float64Array(NB + 1); S.lastIdx = []; }
    function build() {
      var i, acc = 0;
      if (!S.g) S.g = xbCircuit(S.seed);
      S.p = xbRun(S.g, sm.v); S.cum = new Float64Array(D); S.all = new Float64Array(NB + 1); S.wt = new Float64Array(NB + 1); S.m2 = 0;   // all: how many strings fall in a bin; wt: their total probability
      for (i = 0; i < D; i++) { acc += S.p[i]; S.cum[i] = acc; var x = D * S.p[i]; S.m2 += x * x / D; var bn = Math.min(NB, Math.floor(x / XB.BIN)); S.all[bn] += 1; S.wt[bn] += S.p[i]; }
      clear();
    }
    function sample(n) {
      var F = sf.v, i, idx, lo, hi, mid, r, x;
      for (i = 0; i < n; i++) {
        if (Math.random() < F) { r = Math.random() * S.cum[D - 1]; lo = 0; hi = D - 1; while (lo < hi) { mid = (lo + hi) >> 1; if (S.cum[mid] < r) lo = mid + 1; else hi = mid; } idx = lo; }
        else idx = Math.floor(Math.random() * D);
        x = D * S.p[idx]; S.k += 1; S.sum += x - 1; S.sq += (x - 1) * (x - 1); S.hist[Math.min(NB, Math.floor(x / XB.BIN))] += 1;
        S.lastIdx.push(idx);
      }
      if (S.lastIdx.length > 60) S.lastIdx = S.lastIdx.slice(S.lastIdx.length - 60);
    }

    function draw() {
      var w = cv.size.w, h = cv.size.h, phone = w < PHONE, m = sm.v, F = sf.v, i;
      sm.out.textContent = String(m); sf.out.textContent = fmt(F, 2);
      ctx.clearRect(0, 0, w, h);
      // left: the speckle. One cell per bit string, 32 × 32; the darker the cell, the larger D·p
      var side = phone ? Math.min(w - 20, 288) : Math.min(w * 0.4 - 24, h - 62), cell = Math.max(4, Math.floor(side / 32)), gx = phone ? Math.round((w - cell * 32) / 2) : 12, gy = 40;
      font(ctx, 11); ctx.fillStyle = css('--ink-2'); ctx.textAlign = 'left';
      put(ctx, phone ? tr('1,024 个比特串各一格；越深，D·p 越大', 'One cell per bit string; darker: larger D·p') : tr('1,024 个比特串各占一格；颜色越深，D·p 越大（散斑）', '1,024 bit strings, one cell each; the darker, the larger D·p (the speckle)'), 8, 16, w);
      ctx.fillStyle = css('--qu');
      for (i = 0; i < D; i++) { ctx.globalAlpha = Math.min(1, D * S.p[i] / 4); ctx.fillRect(gx + (i % 32) * cell, gy + Math.floor(i / 32) * cell, cell - 0.5, cell - 0.5); }
      ctx.globalAlpha = 1;
      ctx.strokeStyle = css('--ink-3'); ctx.lineWidth = 1; ctx.strokeRect(gx - 1.5, gy - 1.5, cell * 32 + 2.5, cell * 32 + 2.5);
      ctx.strokeStyle = css('--ink'); ctx.lineWidth = 1.4;
      S.lastIdx.forEach(function (idx) { ctx.beginPath(); ctx.arc(gx + (idx % 32 + 0.5) * cell, gy + (Math.floor(idx / 32) + 0.5) * cell, Math.max(2.5, cell * 0.55), 0, 7); ctx.stroke(); });
      font(ctx, 11); ctx.fillStyle = css('--ink-2'); ctx.textAlign = 'left';
      put(ctx, S.k ? tr('圆圈：最近抽到的 ', 'Circles: the last ') + S.lastIdx.length + tr(' 个比特串', ' strings drawn') : tr('还没有采样', 'No samples yet'), gx, gy + cell * 32 + 16, w);
      // right: how D·p is distributed
      var top = phone ? gy + cell * 32 + 34 : 0, px0 = (phone ? 0 : gx + cell * 32 + 26) + 34, px1 = w - 12, py1 = top + 46, py0 = h - 40;
      var dmax = 0; for (i = 0; i < NB; i++) dmax = Math.max(dmax, S.all[i] / D / XB.BIN, ((1 - F) * S.all[i] / D + F * S.wt[i]) / XB.BIN);
      var YM = dmax > 1.05 ? 2.1 : 1.05;                                      // a shallow circuit piles its strings into few bins
      var PX = function (x) { return px0 + x / XB.XMAX * (px1 - px0); }, PY = function (d) { return py0 - Math.min(YM, d) / YM * (py0 - py1); };
      font(ctx, 11); ctx.fillStyle = css('--ink-2'); ctx.textAlign = 'left';
      put(ctx, phone ? tr('D·p 的分布', 'How D·p is distributed') : tr('D·p 的分布：有多少比特串的 D·p 落在每一段', 'How D·p is distributed: the share of bit strings in each interval'), px0 - 30, top + 16, w);
      axes(ctx, px0, py0, px1, py1);
      ctx.textAlign = 'center'; [0, 1, 2, 3, 4, 5, 6].forEach(function (x) { ctx.fillText(String(x), PX(x), py0 + 14); ctx.fillRect(PX(x) - 0.5, py0, 1, 4); });
      put(ctx, 'D·p', (px0 + px1) / 2, py0 + 30, w);
      ctx.textAlign = 'right'; (YM > 1.5 ? [0, 0.5, 1, 1.5, 2] : [0, 0.5, 1]).forEach(function (d) { ctx.fillText(fmt(d, 1), px0 - 5, PY(d) + 4); ctx.fillRect(px0 - 3, PY(d) - 0.5, 3, 1); });
      ctx.fillStyle = css('--ink-3'); ctx.globalAlpha = 0.45;
      for (i = 0; i < NB; i++) { var d = S.all[i] / D / XB.BIN; ctx.fillRect(PX(i * XB.BIN) + 1, PY(d), PX(XB.BIN) - PX(0) - 2, py0 - PY(d)); }
      ctx.globalAlpha = 1;
      function curve(f, col, lw, dash) {
        ctx.strokeStyle = col; ctx.lineWidth = lw; ctx.setLineDash(dash); ctx.beginPath();
        for (i = 0; i <= 120; i++) { var x = XB.XMAX * i / 120; if (i) ctx.lineTo(PX(x), PY(f(x))); else ctx.moveTo(PX(x), PY(f(x))); }
        ctx.stroke(); ctx.setLineDash([]);
      }
      curve(function (x) { return Math.exp(-x); }, css('--ink-2'), 1.4, [5, 4]);
      ctx.strokeStyle = css('--qu'); ctx.lineWidth = 2.4; ctx.beginPath();        // what a device of fidelity F is expected to draw, bin by bin (exact for this circuit)
      for (i = 0; i < NB; i++) { var ye = PY(((1 - F) * S.all[i] / D + F * S.wt[i]) / XB.BIN); ctx.moveTo(PX(i * XB.BIN) + 3, ye); ctx.lineTo(PX((i + 1) * XB.BIN) - 3, ye); }
      ctx.stroke();
      if (S.k) { ctx.fillStyle = css('--qu'); for (i = 0; i < NB; i++) { ctx.beginPath(); ctx.arc(PX((i + 0.5) * XB.BIN), PY(S.hist[i] / S.k / XB.BIN), 3.5, 0, 7); ctx.fill(); } }
      var key = [[css('--ink-3'), null, tr('全部比特串', 'all bit strings')], [css('--ink-2'), [5, 4], 'e^(−x)' + (phone ? '' : tr('（Porter–Thomas）', ' (Porter–Thomas)'))], [css('--qu'), [], tr('抽到的，预期', 'drawn, expected')], [css('--qu'), 'dot', tr('抽到的，实际', 'drawn, counted')]];
      var kx = px1 - (phone ? 138 : 150), ky = py1 + 8;                     // the key, in the empty corner at the top right
      key.forEach(function (it, ii) {
        var yy = ky + ii * 15;
        if (it[1] === null) { ctx.fillStyle = it[0]; ctx.globalAlpha = 0.45; ctx.fillRect(kx + 4, yy - 9, 14, 9); ctx.globalAlpha = 1; }
        else if (it[1] === 'dot') { ctx.fillStyle = it[0]; ctx.beginPath(); ctx.arc(kx + 11, yy - 4, 3.5, 0, 7); ctx.fill(); }
        else { ctx.strokeStyle = it[0]; ctx.lineWidth = 2; ctx.setLineDash(it[1]); ctx.beginPath(); ctx.moveTo(kx, yy - 4); ctx.lineTo(kx + 22, yy - 4); ctx.stroke(); ctx.setLineDash([]); }
        font(ctx, 11); ctx.fillStyle = css('--ink-2'); ctx.textAlign = 'left'; put(ctx, it[2], kx + 28, yy, w);
      });
      var est = S.k ? S.sum / S.k : 0, err = S.k > 1 ? Math.sqrt(Math.max(0, S.sq / S.k - est * est) / S.k) : 0, ratio = err > 0 ? est / err : 0;
      cv.cv.setAttribute('aria-label', 'XEB: m = ' + m + ', F = ' + fmt(F, 2) + ', k = ' + S.k + (S.k ? ', XEB = ' + num(est, 3) : ''));
      var shallow = Math.abs(S.m2 - 2) > 0.5;
      var rows = [
        'n = ' + XB.N + tr(' 个 qubit · m = ', ' qubits · m = ') + m + tr(' 轮 · D = 2^n = 1,024 · (D·p)² 的平均值 = ', (m === 1 ? ' cycle' : ' cycles') + ' · D = 2^n = 1,024 · mean of (D·p)² = ') + fmt(S.m2, 2) + tr('（Porter–Thomas 给 2）', ' (Porter–Thomas gives 2)') + (shallow ? tr('：线路太浅，还没有搅匀', ': too shallow, not scrambled yet') : ''),
        tr('理想设备在这条线路上的 XEB = D·Σp² − 1 = ', 'XEB of an ideal device on this circuit = D·Σp² − 1 = ') + fmt(S.m2 - 1, 2) + (shallow ? tr('，不是 1：XEB 这时不等于保真度', ', not 1: here the XEB is not the fidelity') : '')
      ];
      if (!S.k) rows.push(tr('按「抽 100 个比特串」开始采样（设定的 F = ', 'Press “Draw 100 bit strings” to start sampling (F is set to ') + fmt(F, 2) + tr('）', ')'));
      else {
        rows.push(tr('抽了 ', 'Drawn: ') + lkInt(S.k) + tr(' 个（设定的 F = ', ' strings (F set to ') + fmt(F, 2) + tr('）：XEB = D·⟨p⟩ − 1 = ', '): XEB = D·⟨p⟩ − 1 = ') + num(est, 3) + (err > 0 ? ' ± ' + fmt(err, 3) : ''));
        rows.push(err <= 0 ? tr('样本太少，还估不出误差', 'Too few samples to estimate the error') : ratio < 2 ? tr('与 0（均匀乱猜）还分不开：离 0 只有误差的 ', 'Not yet told apart from 0 (uniform guessing): only ') + fmt(Math.abs(ratio), 1) + tr(' 倍', ' standard errors away from it')
          : ratio < 5 ? tr('比 0 高出误差的 ', 'Above 0 by ') + fmt(ratio, 1) + tr(' 倍：可能只是涨落，再多抽一些', ' standard errors: may be a fluctuation, draw more')
          : tr('比 0 高出误差的 ', 'Above 0 by ') + fmt(ratio, 1) + tr(' 倍：与乱猜分开了', ' standard errors: clearly not uniform guessing'));
      }
      rows.push(F > 0 ? tr('要让 F = ', 'For F = ') + fmt(F, 2) + tr(' 高出误差 5 倍，约需 (5/F)² = ', ' to stand 5 standard errors above 0 takes about (5/F)² = ') + lkInt(25 / (F * F)) + tr(' 个样本', ' samples')
        : tr('F = 0：每个比特串都是乱猜的，样本再多 XEB 也在 0 附近', 'F = 0: every string is a uniform guess, and the XEB stays near 0 however many are drawn'));
      setRead(out, rows);
    }
    sm.input.addEventListener('input', function () { build(); draw(); });
    sf.input.addEventListener('input', function () { clear(); draw(); });
    b1.addEventListener('click', function () { sample(100); draw(); });
    b2.addEventListener('click', function () { sample(10000); draw(); });
    clr.addEventListener('click', function () { clear(); draw(); });
    nw.addEventListener('click', function () { S.seed += 1; S.g = null; build(); draw(); });
    build();
    lifecycle(box, cv, draw);
  }

  /* ---------------------------------------------------------------------------------------
   * 38. Two photons on a beam splitter: the Hong–Ou–Mandel dip (Phase 12).
   *     Reflectivity R, transmissivity T = 1 − R; a† → √T·a† + √R·b†, b† → √R·a† − √T·b†
   *     (the convention of Brańczyk, arXiv:1711.00080). One photon enters at each input.
   *     Identical photons: the amplitude of “one photon at each output” is R − T, the permanent of the 2×2 matrix.
   *     With an overlap V of the two wave packets: P(1,1) = T² + R² − 2·T·R·V and P(2,0) = P(0,2) = T·R·(1 + V).
   *     The overlap is modelled as V = exp(−τ²): the delay τ is counted in units of the length of the wave packet.
   * ------------------------------------------------------------------------------------- */
  function hom(box) {
    var cv = makeCanvas(box, 0.46, 330, 680), ctx = cv.ctx;
    var row = el('div', { class: 'qsim-row' }); box.appendChild(row);
    var sr = slider(row, '分束镜的反射率 R', 'Reflectivity R of the beam splitter', 0, 1, 0.01, 0.5);
    var sd = slider(row, '两个光子到达的时间差 τ', 'Delay τ between the two photons', -3, 3, 0.05, 0);
    var row2 = el('div', { class: 'qsim-row' }); box.appendChild(row2);
    var go = button(row2, '发 200 对光子', 'Send 200 pairs'), clr = button(row2, '清零', 'Reset');
    var out = readout(box);
    var S = { n: [0, 0, 0] };                        // counts of (2,0), (1,1), (0,2)
    function probs() { var R = sr.v, T = 1 - R, V = Math.exp(-sd.v * sd.v); return { R: R, T: T, V: V, p11: T * T + R * R - 2 * T * R * V, p20: T * R * (1 + V), cl: T * T + R * R }; }
    function clear() { S.n = [0, 0, 0]; }

    function draw() {
      var w = cv.size.w, h = cv.size.h, phone = w < PHONE, q = probs(), tau = sd.v, i;
      sr.out.textContent = fmt(q.R, 2); sd.out.textContent = num(tau, 2);
      ctx.clearRect(0, 0, w, h);
      // 1. the beam splitter with its two inputs and two outputs
      var aw = phone ? w : w * 0.34, ah = phone ? 250 : h, cx = aw / 2, cy = phone ? 104 : 6 + ah * 0.36, L = Math.min(aw * 0.36, phone ? 92 : 86), dy = L * 0.62;
      font(ctx, 11); ctx.fillStyle = css('--ink-2'); ctx.textAlign = 'left';
      put(ctx, phone ? tr('两个光子各走一个入口', 'One photon at each input') : tr('两个光子各从一个入口到分束镜', 'One photon at each input of the beam splitter'), 8, 16, w);
      ctx.strokeStyle = css('--ink-3'); ctx.lineWidth = 1.4;
      ctx.beginPath(); ctx.moveTo(cx - L, cy - dy); ctx.lineTo(cx + L, cy + dy); ctx.moveTo(cx - L, cy + dy); ctx.lineTo(cx + L, cy - dy); ctx.stroke();
      ctx.strokeStyle = css('--ink'); ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(cx, cy - dy * 0.62); ctx.lineTo(cx, cy + dy * 0.62); ctx.stroke();
      // the two wave packets on the input arms; the lower one is shifted by the delay
      function packet(t, up, col) {                  // t: position along the arm, 0 at the far end, 1 at the beam splitter
        var x = cx - L + t * L, y = cy + (up ? -1 : 1) * dy * (1 - t);
        ctx.fillStyle = col; ctx.beginPath(); ctx.arc(x, y, 6, 0, 7); ctx.fill();
      }
      packet(0.45, true, css('--qu')); packet(Math.max(0.05, Math.min(0.85, 0.45 - tau * 0.13)), false, css('--qu'));
      [[-1, 'D₁'], [1, 'D₂']].forEach(function (dd) {
        var x = cx + L, y = cy + dd[0] * dy;
        ctx.fillStyle = css('--surface-2'); ctx.strokeStyle = css('--ink'); ctx.lineWidth = 1.6; ctx.beginPath(); ctx.arc(x, y, 9, -Math.PI / 2, Math.PI / 2); ctx.closePath(); ctx.fill(); ctx.stroke();
        font(ctx, 12, true); ctx.fillStyle = css('--ink'); ctx.textAlign = 'left'; put(ctx, dd[1], x + 13, y + 4, w);
      });
      font(ctx, 11); ctx.fillStyle = css('--ink-2'); ctx.textAlign = 'center';
      put(ctx, 'a', cx - L - 2, cy - dy - 6, w); put(ctx, 'b', cx - L - 2, cy + dy + 14, w);
      put(ctx, tr('分束镜', 'beam splitter'), cx, cy + dy * 0.62 + 16, w);
      // the two ways of getting one photon at each detector, as arrows on a line: +R (both reflected) and −T (both transmitted)
      var ay = phone ? ah - 24 : cy + dy + 78, ax = cx, sc = Math.min(aw * 0.36, 96);
      font(ctx, 11); ctx.fillStyle = css('--ink-2'); ctx.textAlign = 'center';
      put(ctx, tr('「各出一个」的两条路', 'Two ways to “one at each”'), ax, ay - 30, w);
      ctx.strokeStyle = css('--ink-3'); ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(ax - sc - 6, ay); ctx.lineTo(ax + sc + 6, ay); ctx.moveTo(ax, ay - 14); ctx.lineTo(ax, ay + 14); ctx.stroke();
      ctx.strokeStyle = css('--ink-2'); ctx.fillStyle = css('--ink-2'); ctx.lineWidth = 2;
      if (q.R > 0.02) arrowTo(ctx, ax, ay - 7, ax + q.R * sc, ay - 7, 6);
      if (q.T > 0.02) arrowTo(ctx, ax, ay + 7, ax - q.T * sc, ay + 7, 6);
      font(ctx, 11, true); ctx.textAlign = 'left'; put(ctx, '+R', ax + q.R * sc + 6, ay - 4, w);
      ctx.textAlign = 'right'; put(ctx, '−T', ax - q.T * sc - 6, ay + 11, w);
      if (!phone) {
        font(ctx, 11); ctx.fillStyle = css('--ink-2'); ctx.textAlign = 'center';
        put(ctx, tr('相同的光子：两条路相加，R − T = ', 'Identical photons: the two add, R − T = ') + num(q.R - q.T, 2), ax, ay + 36, w);
      }
      // 2. the dip: P(1,1) against the delay
      var top = phone ? ah : 0, px0 = (phone ? 0 : aw) + 44, px1 = phone ? w - 14 : w * 0.72 - 8, py1 = top + 46, py0 = (phone ? top + 220 : h) - 40;
      var PX = function (t) { return px0 + (t + 3) / 6 * (px1 - px0); }, PY = function (p) { return py0 - p * (py0 - py1); };
      font(ctx, 11); ctx.fillStyle = css('--ink-2'); ctx.textAlign = 'left';
      put(ctx, phone ? tr('两个探测器同时响的概率 P(1,1)', 'Chance P(1,1) that both detectors click') : tr('两个探测器同时响的概率 P(1,1)', 'Chance P(1,1) that both detectors click'), px0 - 36, top + 16, w);
      axes(ctx, px0, py0, px1, py1);
      ctx.textAlign = 'center'; [-3, -2, -1, 0, 1, 2, 3].forEach(function (t) { ctx.fillText(num(t, 0), PX(t), py0 + 14); ctx.fillRect(PX(t) - 0.5, py0, 1, 4); });
      put(ctx, tr('时间差 τ', 'delay τ'), (px0 + px1) / 2, py0 + 30, w);
      ctx.textAlign = 'right'; [0, 0.5, 1].forEach(function (p) { ctx.fillText(fmt(p, 1), px0 - 5, PY(p) + 4); ctx.fillRect(px0 - 3, PY(p) - 0.5, 3, 1); });
      ctx.strokeStyle = css('--ink-3'); ctx.lineWidth = 1.2; ctx.setLineDash([5, 4]); ctx.beginPath(); ctx.moveTo(px0, PY(q.cl)); ctx.lineTo(px1, PY(q.cl)); ctx.stroke(); ctx.setLineDash([]);
      ctx.strokeStyle = css('--qu'); ctx.lineWidth = 2.4; ctx.beginPath();
      for (i = 0; i <= 120; i++) { var t = -3 + i / 20, p = q.T * q.T + q.R * q.R - 2 * q.T * q.R * Math.exp(-t * t); if (i) ctx.lineTo(PX(t), PY(p)); else ctx.moveTo(PX(t), PY(p)); }
      ctx.stroke();
      ctx.fillStyle = css('--qu'); ctx.beginPath(); ctx.arc(PX(tau), PY(q.p11), 5, 0, 7); ctx.fill();
      font(ctx, 11); ctx.fillStyle = css('--ink-2'); ctx.textAlign = 'right';
      put(ctx, tr('虚线：可以区分的光子，T² + R²', 'dashed: distinguishable, T² + R²'), px1, PY(Math.max(q.cl, 0.14)) - 6, w, true);
      // 3. the counts of the three outcomes
      var bx0 = phone ? 30 : w * 0.72 + 30, bx1 = w - 10, by1 = (phone ? top + 220 : 0) + 46, by0 = h - 40, total = S.n[0] + S.n[1] + S.n[2];
      font(ctx, 11); ctx.fillStyle = css('--ink-2'); ctx.textAlign = 'left';
      put(ctx, total ? tr('数到的结果（共 ', 'Counted (') + lkInt(total) + tr(' 对）', total === 1 ? ' pair)' : ' pairs)') : tr('数到的结果', 'Counted outcomes'), bx0 - 22, by1 - 30, w);
      axes(ctx, bx0, by0, bx1, by1);
      font(ctx, 11); ctx.fillStyle = css('--ink-2'); ctx.textAlign = 'right'; [0, 0.5, 1].forEach(function (p) { ctx.fillText(fmt(p, 1), bx0 - 5, by0 - p * (by0 - by1) + 4); ctx.fillRect(bx0 - 3, by0 - p * (by0 - by1) - 0.5, 3, 1); });
      var bw = (bx1 - bx0) / 3, pe = [q.p20, q.p11, q.p20], names = ['(2,0)', '(1,1)', '(0,2)'];
      for (i = 0; i < 3; i++) {
        var bxc = bx0 + bw * (i + 0.5), yE = by0 - pe[i] * (by0 - by1);
        if (total) { var fr = S.n[i] / total; ctx.fillStyle = i === 1 ? css('--qu') : css('--ink-3'); ctx.globalAlpha = i === 1 ? 0.85 : 0.5; ctx.fillRect(bxc - bw * 0.3, by0 - fr * (by0 - by1), bw * 0.6, fr * (by0 - by1)); ctx.globalAlpha = 1; }
        ctx.strokeStyle = css('--ink'); ctx.lineWidth = 1.6; ctx.beginPath(); ctx.moveTo(bxc - bw * 0.4, yE); ctx.lineTo(bxc + bw * 0.4, yE); ctx.stroke();
        font(ctx, 11, true); ctx.fillStyle = css('--ink-2'); ctx.textAlign = 'center'; put(ctx, names[i], bxc, by0 + 14, w);
        if (total) put(ctx, lkInt(S.n[i]), bxc, by0 + 28, w);
      }
      font(ctx, 11); ctx.fillStyle = css('--ink-2'); ctx.textAlign = 'left';
      put(ctx, tr('横线：预期的概率', 'bars across: expected'), bx0 - 22, by1 - 14, w);
      cv.cv.setAttribute('aria-label', 'Hong–Ou–Mandel: R = ' + fmt(q.R, 2) + ', τ = ' + num(tau, 2) + ', P(1,1) = ' + fmt(q.p11, 4));
      var rows = [
        'R = ' + fmt(q.R, 2) + ' · T = 1 − R = ' + fmt(q.T, 2) + tr(' · 时间差 τ = ', ' · delay τ = ') + num(tau, 2) + tr(' · 重叠 V = e^(−τ²) = ', ' · overlap V = e^(−τ²) = ') + fmt(q.V, 3),
        tr('完全相同的光子：振幅 R − T = ', 'Identical photons: amplitude R − T = ') + num(q.R - q.T, 2) + tr('，概率 (R − T)² = ', ', probability (R − T)² = ') + fmt((q.R - q.T) * (q.R - q.T), 4) + tr(' · 可以区分的光子：T² + R² = ', ' · distinguishable photons: T² + R² = ') + fmt(q.cl, 4),
        tr('现在：P(1,1) = T² + R² − 2·T·R·V = ', 'Now: P(1,1) = T² + R² − 2·T·R·V = ') + fmt(q.p11, 4) + ' · P(2,0) = P(0,2) = T·R·(1 + V) = ' + fmt(q.p20, 4)
      ];
      if (total) rows.push(tr('发了 ', 'Sent ') + lkInt(total) + tr(' 对：(2,0) ', (total === 1 ? ' pair' : ' pairs') + ': (2,0) ') + lkInt(S.n[0]) + ' · (1,1) ' + lkInt(S.n[1]) + ' · (0,2) ' + lkInt(S.n[2]) + tr(' · (1,1) 预期 ', ' · (1,1) expected ') + fmt(total * q.p11, 1));
      else rows.push(tr('按「发 200 对光子」数一数三种结果', 'Press “Send 200 pairs” to count the three outcomes'));
      setRead(out, rows);
    }
    function send() { var q = probs(), i, r; for (i = 0; i < 200; i++) { r = Math.random(); S.n[r < q.p20 ? 0 : r < q.p20 + q.p11 ? 1 : 2] += 1; } }
    [sr, sd].forEach(function (s) { s.input.addEventListener('input', function () { clear(); draw(); }); });
    go.addEventListener('click', function () { send(); draw(); });
    clr.addEventListener('click', function () { clear(); draw(); });
    lifecycle(box, cv, draw);
  }

  /* ---------------------------------------------------------------------------------------
   * 39. When does a polynomial quantum speedup pay? (Phase 12)
   *     A problem of size M: the quantum computer takes M steps of t_Q each; the classical one takes M^d steps
   *     of t_C each, shared among S cores. The two times are equal at M* = (t_Q·S/t_C)^(1/(d−1)), after the
   *     running time T* = t_Q·M* (Babbush et al., arXiv:2011.04149; t_Q = 17 ms and t_C = 33 ns are their example).
   * ------------------------------------------------------------------------------------- */
  var XO = { TC: 33e-9, M0: 0, M1: 14, T0: -6, T1: 12 };
  function xoSpan(s) {
    if (s < 1e-3) return fmt(s * 1e6, 0) + ' μs';
    if (s < 1) return lkLen(Math.round(s * 1e4) / 10) + ' ms';
    if (s < 120) return fmt(s, s < 10 ? 2 : 1) + tr(' 秒', ' s');
    if (s < 7200) return fmt(s / 60, 1) + tr(' 分钟', ' min');
    if (s < 172800) return fmt(s / 3600, 1) + tr(' 小时', ' h');
    if (s < 2 * 31557600) return fmt(s / 86400, s < 20 * 86400 ? 1 : 0) + tr(' 天', ' days');
    var y = s / 31557600; return (y < 1e6 ? lkInt(y) : sci10(y, 1)) + tr(' 年', ' years');
  }
  function crossover(box) {
    var cv = makeCanvas(box, 0.5, 340, 380), ctx = cv.ctx;
    var row = el('div', { class: 'qsim-row' }); box.appendChild(row);
    var sdg = select(row, '加速的次数 d', 'Degree d of the speedup', [{ value: '2', zh: '2（平方加速）', en: '2 (quadratic)' }, { value: '3', zh: '3（三次）', en: '3 (cubic)' }, { value: '4', zh: '4（四次）', en: '4 (quartic)' }], '2');
    var stq = select(row, '量子一步的时间 t_Q', 'Time t_Q of one quantum step', [{ value: '1e-5', label: '10 μs' }, { value: '1e-4', label: '100 μs' }, { value: '1e-3', label: '1 ms' }, { value: '0.017', label: '17 ms' }, { value: '0.1', label: '100 ms' }], '0.017');
    var sc = slider(row, '经典一方的核数 S', 'Classical cores S', 0, 9, 1, 0);
    var out = readout(box);

    function draw() {
      var w = cv.size.w, h = cv.size.h, phone = w < PHONE, d = Number(sdg.value), tq = Number(stq.value), S = Math.pow(10, sc.v), i;
      sc.out.textContent = sc.v < 4 ? lkInt(S) : pow10(sc.v);
      var gap = tq * S / XO.TC, ms = Math.pow(gap, 1 / (d - 1)), ts = tq * ms;
      ctx.clearRect(0, 0, w, h);
      var px0 = 52, px1 = w - (phone ? 16 : 120), py1 = 46, py0 = h - 42;
      var PX = function (lm) { return px0 + (lm - XO.M0) / (XO.M1 - XO.M0) * (px1 - px0); }, PY = function (lt) { return py0 - (lt - XO.T0) / (XO.T1 - XO.T0) * (py0 - py1); };
      font(ctx, 11); ctx.fillStyle = css('--ink-2'); ctx.textAlign = 'left';
      put(ctx, phone ? tr('算完要的时间（两轴都是对数）', 'Time to finish (log axes)') : tr('算完一道规模为 M 的题要多久（两轴都是对数）', 'Time to finish a problem of size M (both axes logarithmic)'), 8, 16, w);
      axes(ctx, px0, py0, px1, py1);
      ctx.textAlign = 'center'; [0, 3, 6, 9, 12].forEach(function (e) { ctx.fillText(e ? pow10(e) : '1', PX(e), py0 + 14); ctx.fillRect(PX(e) - 0.5, py0, 1, 4); });
      put(ctx, tr('规模 M（量子要做的步数）', 'size M (the number of quantum steps)'), (px0 + px1) / 2, py0 + 30, w);
      ctx.textAlign = 'right'; [-6, -3, 0, 3, 6, 9, 12].forEach(function (e) { ctx.fillText(e ? pow10(e) + ' s' : '1 s', px0 - 5, PY(e) + 4); ctx.fillRect(px0 - 3, PY(e) - 0.5, 3, 1); });
      // guide lines: an hour, a day, a year
      var marks = [];
      [[3600, tr('1 小时', '1 hour')], [86400, tr('1 天', '1 day')], [31557600, tr('1 年', '1 year')]].forEach(function (g) {
        var y = PY(Math.log10(g[0]));
        ctx.strokeStyle = css('--ink-3'); ctx.lineWidth = 1; ctx.setLineDash([2, 4]); ctx.beginPath(); ctx.moveTo(px0, y); ctx.lineTo(px1, y); ctx.stroke(); ctx.setLineDash([]);
        if (phone) marks.push([g[1], y]);                                   // on a phone the labels go at the left, drawn last (see below)
        else { font(ctx, 11); ctx.fillStyle = css('--ink-2'); ctx.textAlign = 'left'; put(ctx, g[1], px1 + 6, y + 4, w); }
      });
      ctx.save(); ctx.beginPath(); ctx.rect(px0, py1, px1 - px0, py0 - py1); ctx.clip();
      function line(f, col, lw) { ctx.strokeStyle = col; ctx.lineWidth = lw; ctx.beginPath(); ctx.moveTo(PX(XO.M0), PY(f(XO.M0))); ctx.lineTo(PX(XO.M1), PY(f(XO.M1))); ctx.stroke(); }
      line(function (lm) { return d * lm + Math.log10(XO.TC / S); }, css('--ink-2'), 1.8);
      line(function (lm) { return lm + Math.log10(tq); }, css('--qu'), 2.6);
      ctx.restore();
      var lms = Math.log10(ms), lts = Math.log10(ts), inside = lms <= XO.M1 && lts <= XO.T1;
      if (inside) {
        ctx.strokeStyle = css('--ink-3'); ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(PX(lms), py0); ctx.lineTo(PX(lms), PY(lts)); ctx.lineTo(px0, PY(lts)); ctx.stroke();
        ctx.fillStyle = css('--qu'); ctx.beginPath(); ctx.arc(PX(lms), PY(lts), 5.5, 0, 7); ctx.fill();
        font(ctx, 12, true); ctx.fillStyle = css('--ink'); ctx.textAlign = 'left'; put(ctx, 'T* = ' + xoSpan(ts), PX(lms) + 10, PY(lts) + 16, w, true);
      } else { font(ctx, 11); ctx.fillStyle = css('--ink-2'); ctx.textAlign = 'right'; put(ctx, tr('交叉点在图的外面', 'the crossover lies outside the plot'), px1 - 6, py0 - 10, w, true); }
      // phone: both lines run far below these labels, but the guide line of T* can cross one, so they are drawn over it on a patch
      marks.forEach(function (mk) { font(ctx, 11); ctx.fillStyle = css('--ink-2'); ctx.textAlign = 'left'; put(ctx, mk[0], px0 + 6, mk[1] - 4, w, true); });
      var kx = px0 + 12, ky = py1 + 10;                                       // the key, in the empty corner at the top left
      [[css('--qu'), 2.6, tr('量子：M·t_Q', 'quantum: M·t_Q')], [css('--ink-2'), 1.8, tr('经典：M^d·t_C/S', 'classical: M^d·t_C/S')]].forEach(function (it, ii) {
        ctx.strokeStyle = it[0]; ctx.lineWidth = it[1]; ctx.beginPath(); ctx.moveTo(kx, ky + ii * 16 - 4); ctx.lineTo(kx + 22, ky + ii * 16 - 4); ctx.stroke();
        font(ctx, 11); ctx.fillStyle = css('--ink-2'); ctx.textAlign = 'left'; put(ctx, it[2], kx + 28, ky + ii * 16, w, true);
      });
      cv.cv.setAttribute('aria-label', tr('加速的交叉点：d = ', 'Crossover of a speedup: d = ') + d + ', t_Q = ' + xoSpan(tq) + ', S = ' + lkInt(S) + ', T* = ' + xoSpan(ts));
      setRead(out, [
        tr('量子：M 步，每步 t_Q = ', 'Quantum: M steps of t_Q = ') + xoSpan(tq) + tr(' · 经典：M^', ' each · classical: M^') + d + tr(' 步，每步 t_C = 33 ns，分给 ', ' steps of t_C = 33 ns each, ' + (S === 1 ? 'on ' : 'shared among ')) + (sc.v < 4 ? lkInt(S) : pow10(sc.v)) + tr(' 个核', S === 1 ? ' core' : ' cores'),
        tr('每一步的差距 t_Q·S/t_C = ', 'Gap per step, t_Q·S/t_C = ') + sci10(gap, 2) + tr(' · 交叉点 M* = (差距)^(1/(d−1)) = ', ' · crossover at M* = (gap)^(1/(d−1)) = ') + (ms < 1e6 ? lkInt(ms) : sci10(ms, 2)),
        tr('交叉时间 T* = t_Q·M* = ', 'Crossover time T* = t_Q·M* = ') + xoSpan(ts) + tr('：题目要大到量子也得算这么久，量子才开始领先', ': the quantum computer starts to lead only on problems that take it this long'),
        tr('规模到 10·M* 时量子要算 ', 'At size 10·M* the quantum run takes ') + xoSpan(10 * ts) + tr('，经典要的时间是它的 10^(d−1) = ', ' and the classical one takes 10^(d−1) = ') + lkInt(Math.pow(10, d - 1)) + tr(' 倍', ' times as long')
      ]);
    }
    sdg.addEventListener('change', draw); stq.addEventListener('change', draw);
    sc.input.addEventListener('input', draw);
    lifecycle(box, cv, draw);
  }

  var SIMS = { blackbody: blackbody, photoelectric: photoelectric, hydrogen: hydrogen, doubleslit: doubleslit, matterwave: matterwave, orbitwave: orbitwave, phasor: phasor, euler: euler, eigen2: eigen2, boxstates: boxstates, packet: packet, tunnel: tunnel, orbital: orbital, sgseries: sgseries, shells: shells, bloch: bloch, precess: precess, whichway: whichway, eprcorr: eprcorr, chsh: chsh, mermin: mermin, bands: bands, laser: laser, nmr: nmr, gates: gates, grover: grover, period: period, transmon: transmon, repcode: repcode, surface: surface, bb84: bb84, teleport: teleport, link: link, ramsey: ramsey, qnoise: qnoise, squid: squid, xeb: xeb, hom: hom, crossover: crossover };
  function init() {
    document.querySelectorAll('.qsim[data-sim]').forEach(function (box) {
      var f = SIMS[box.dataset.sim];
      if (f && !box.dataset.ready) { box.dataset.ready = '1'; f(box); }
    });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
  window.LGQ = { planck: planck, rayleighJeans: rayleighJeans, waveRGB: waveRGB, En: En, HC_EV_NM: HC_EV_NM };
})();
