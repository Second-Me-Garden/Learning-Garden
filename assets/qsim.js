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
  function sci(x, d) {
    if (x === 0) return '0';
    var e = Math.floor(Math.log10(Math.abs(x))), m = x / Math.pow(10, e);
    return m.toFixed(d) + ' × 10^' + e;
  }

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

  /* A canvas that fills its container's width at a fixed aspect, sharp on HiDPI screens. */
  function makeCanvas(box, aspect, minH) {
    var cv = el('canvas', { role: 'img' });
    box.appendChild(cv);
    var ctx = cv.getContext('2d');
    var size = { w: 0, h: 0 };
    function fit() {
      var w = Math.max(280, box.clientWidth), h = Math.max(minH || 220, Math.round(w * aspect));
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
    options.forEach(function (o) { var opt = el('option', { value: o.value, text: o.label }); if (o.value === value) opt.selected = true; s.appendChild(opt); });
    row.appendChild(el('div', { class: 'qsim-ctl' }, [el('label', { for: id }, pair(zh, en)), s]));
    return s;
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
      ctx.fillText(tr('波长 λ（nm）　彩色条 = 可见光 380–750 nm', 'Wavelength λ (nm)   colour strip = visible light 380–750 nm'), (pl + w - pr) / 2, h - 8);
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
      ctx.fillText('Planck  λmax = ' + fmt(peak * 1e9, 0) + ' nm', mx + (mx > w * 0.7 ? -6 : 6), Y(planck(peak, t)) - 6);
      if (rj.checked) {
        ctx.textAlign = 'left'; ctx.fillStyle = css('--ink-2');
        ctx.fillText(tr('经典预言：波长越短越亮，→ ∞（紫外灾难）', 'Classical: brighter and brighter at short λ, → ∞ (ultraviolet catastrophe)'), pl + 8, pt + 12);
      }
      cv.cv.setAttribute('aria-label', tr('黑体辐射光谱，温度 ', 'Black-body spectrum at ') + t + ' K');
      setRead(out, [
        tr('峰值波长 λmax = b / T = ', 'Peak wavelength λmax = b / T = ') + fmt(peak * 1e9, 0) + ' nm',
        tr('每平方米总辐射功率 σT⁴ = ', 'Total power per square metre σT⁴ = ') + sci(SIGMA * Math.pow(t, 4), 2) + ' W/m²',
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
    var cv = makeCanvas(box, 0.38, 260), ctx = cv.ctx;
    var row = el('div', { class: 'qsim-row' }); box.appendChild(row);
    var metal = select(row, '金属', 'Metal', METALS.map(function (m) { return { value: m.value, label: m.value + ' · φ = ' + m.phi + ' eV' }; }), 'Na');
    var lam = slider(row, '光的波长 λ（nm）', 'Wavelength λ (nm)', 150, 700, 5, 450);
    var inten = slider(row, '光强（每秒光子数，相对）', 'Intensity (photons per second, relative)', 0, 100, 5, 50);
    var out = readout(box);
    var photons = [], electrons = [], acc = 0;

    function phi() { var m = METALS.filter(function (x) { return x.value === metal.value; })[0]; return m.phi; }
    function state() { var E = HC_EV_NM / lam.v, K = E - phi(); return { E: E, K: K, emits: K > 0 }; }

    function tick(dt) {
      var s = state(), w = cv.size.w, sceneW = w * 0.55, plateX = sceneW * 0.62;
      acc += dt * inten.v * 0.4;
      while (acc >= 1) { acc -= 1; photons.push({ x: 30, y: 40 + Math.random() * (cv.size.h - 110), t: 0 }); }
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
      var sceneW = w * 0.55, plateX = sceneW * 0.62;
      // lamp and beam
      ctx.fillStyle = col; ctx.globalAlpha = 0.12 + 0.25 * inten.v / 100;
      ctx.beginPath(); ctx.moveTo(26, 30); ctx.lineTo(plateX, 30); ctx.lineTo(plateX, h - 60); ctx.lineTo(26, h - 60); ctx.fill();
      ctx.globalAlpha = 1;
      ctx.fillStyle = css('--ink-3'); ctx.fillRect(10, 30, 16, h - 90);
      // plate and collector
      ctx.fillStyle = css('--ink-2'); ctx.fillRect(plateX, 24, 10, h - 78);
      ctx.fillStyle = css('--ink-3'); ctx.fillRect(sceneW - 10, 24, 6, h - 78);
      font(ctx, 11); ctx.fillStyle = css('--ink-2'); ctx.textAlign = 'center';
      ctx.fillText(tr('光源', 'lamp'), 18, h - 40);
      ctx.fillText(tr('金属板', 'metal plate') + ' ' + metal.value, plateX + 5, h - 40);
      ctx.fillText(tr('收集极', 'collector'), sceneW - 7, h - 40);
      // photons (dots in the light colour) and electrons
      photons.forEach(function (p) { ctx.fillStyle = col; ctx.beginPath(); ctx.arc(p.x, p.y, 3, 0, 7); ctx.fill(); });
      electrons.forEach(function (e) { ctx.fillStyle = css('--qu'); ctx.beginPath(); ctx.arc(e.x, e.y, 3.5, 0, 7); ctx.fill(); });
      if (reduceMotion) {
        ctx.fillStyle = css('--ink-2'); ctx.textAlign = 'left';
        ctx.fillText(s.emits ? tr('有电子射出', 'electrons are emitted') : tr('没有电子射出', 'no electrons are emitted'), plateX + 16, 44);
      }
      ctx.fillStyle = css('--ink-2'); ctx.textAlign = 'left'; font(ctx, 11);
      ctx.fillText(tr('点 = 光子（颜色 = 光的颜色，灰 = 紫外看不见）', 'dots = photons (colour of the light; grey = invisible UV)'), 10, 16);
      ctx.fillStyle = css('--qu'); ctx.fillText(tr('青色点 = 射出的电子，越快 = 动能越大', 'teal dots = emitted electrons; faster = more kinetic energy'), 10, h - 14);
      // K_max vs f graph
      var gx0 = sceneW + 46, gx1 = w - 12, gy0 = h - 46, gy1 = 22;
      var F0 = 0, F1 = 2.0e15, K1 = 6;
      var GX = function (f) { return gx0 + (f - F0) / (F1 - F0) * (gx1 - gx0); };
      var GY = function (k) { return gy0 - k / K1 * (gy0 - gy1); };
      axes(ctx, gx0, gy0, gx1, gy1);
      font(ctx, 11); ctx.fillStyle = css('--ink-2'); ctx.textAlign = 'center';
      for (var f = 0.5e15; f <= 2.0e15; f += 0.5e15) ctx.fillText(fmt(f / 1e15, 1), GX(f), gy0 + 14);
      ctx.fillText(tr('频率 f（10^15 Hz）', 'Frequency f (10^15 Hz)'), (gx0 + gx1) / 2, gy0 + 30);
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
      ctx.fillText('f₀ = ' + fmt(f0 / 1e15, 2) + ' × 10^15 Hz', GX(f0) + 6, GY(0) - 22);
      ctx.fillText(tr('斜率 = h，各金属都一样', 'slope = h, the same for every metal'), gx0 + 8, gy1 + 10);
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
    var cv = makeCanvas(box, 0.5, 280), ctx = cv.ctx;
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
      var lx0 = 128, lx1 = Math.max(w * 0.42, 260), ytop = 22, ybot = h - 78;
      var Y = function (E) { return ytop + (E / En(1)) * (ybot - ytop); };     // 0 eV at top, −13.6 eV at bottom
      font(ctx, 11);
      for (var n = 1; n <= 6; n++) {
        var y = Y(En(n)), on = (n === s.a || n === s.b);
        ctx.strokeStyle = on ? css('--qu') : css('--ink-3'); ctx.lineWidth = on ? 2.5 : 1;
        ctx.beginPath(); ctx.moveTo(lx0, y); ctx.lineTo(lx1, y); ctx.stroke();
        ctx.fillStyle = css('--ink-2'); ctx.textAlign = 'right';
        if (n !== 5) ctx.fillText('n=' + n + '  ' + fmt(En(n), 2) + ' eV', lx0 - 6, y + (n === 6 ? -2 : n === 4 ? 7 : 4));
      }
      ctx.setLineDash([4, 4]); ctx.strokeStyle = css('--ink-3'); ctx.beginPath(); ctx.moveTo(lx0, Y(0)); ctx.lineTo(lx1, Y(0)); ctx.stroke(); ctx.setLineDash([]);
      ctx.textAlign = 'left'; ctx.fillStyle = css('--ink-2'); ctx.fillText('n=∞  0 eV ' + tr('（电子离开原子）', '(electron leaves the atom)'), lx1 + 6, Y(0) + 4);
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
        ctx.fillStyle = css('--ink-2'); ctx.fillText(tr('光子 λ = ', 'photon λ = ') + fmt(s.lam, 1) + ' nm', Math.min(wx1, w - 150), yb - 12);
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
      ctx.fillText(tr('谱线位置（nm，对数刻度）：这一组终点相同的全部谱线', 'Line positions (nm, log scale): every line that ends on the same lower level'), (sx0 + sx1) / 2, h - 2);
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

  var SIMS = { blackbody: blackbody, photoelectric: photoelectric, hydrogen: hydrogen };
  function init() {
    document.querySelectorAll('.qsim[data-sim]').forEach(function (box) {
      var f = SIMS[box.dataset.sim];
      if (f && !box.dataset.ready) { box.dataset.ready = '1'; f(box); }
    });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
  window.LGQ = { planck: planck, rayleighJeans: rayleighJeans, waveRGB: waveRGB, En: En, HC_EV_NM: HC_EV_NM };
})();
