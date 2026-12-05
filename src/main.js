/* 墨印 · main.js
 * 入口：画布、主循环、输入、地址栏里的名字，以及开发期工具的开关。 */
(function () {
  'use strict';
  var MY = window.MY;
  var query = new URLSearchParams(window.location.search);
  var reduced = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)').matches : false;
  var still = query.has('still');
  var debug = query.has('debug');

  var canvas = document.getElementById('stage');
  var ctx = canvas.getContext('2d', { alpha: false });
  var hud = document.getElementById('hud');
  var input = document.getElementById('seed-input');
  var reroll = document.getElementById('reroll');

  var GLYPHS = ['山', '水', '云', '月', '松', '雪', '鹤', '溪', '石', '竹', '兰', '舟', '风', '泉', '岚', '汀'];
  var REVEAL_S = 1.7;
  var state = { scene: null, wind: null, name: '', mode: 'intro', start: 0, last: 0, W: 0, H: 0, scale: 1, buildMs: 0, frameMs: 0, fps: 0,
    pointer: { x: 0, y: 0, vx: 0, vy: 0, t: -1e9, active: false } };
  var dev = window.__moyin = { version: '0.1.0', ready: false, reducedMotion: reduced, buildMs: 0, frameMs: 0, measure: measure };

  function clamp01(v) { return v < 0 ? 0 : v > 1 ? 1 : v; }

  /** 名字放在地址栏的 #s= 里：分享链接就能分享同一片山水。 */
  function readName() {
    var m = /(?:^|[#&])s=([^&]*)/.exec(window.location.hash);
    if (m) {
      try { return decodeURIComponent(m[1]); } catch (e) { /* 编码损坏就退回默认 */ }
    }
    var q = query.get('seed');
    return q == null ? '聚山墨影' : q;
  }

  function writeName(name) {
    var hash = '#s=' + encodeURIComponent(name);
    try { history.replaceState(null, '', hash); } catch (e) { window.location.hash = hash; }
  }

  function randomName() {
    var a = GLYPHS[Math.floor(Math.random() * GLYPHS.length)];
    var b = GLYPHS[Math.floor(Math.random() * GLYPHS.length)];
    return a === b ? a : a + b;
  }

  /** 风格预设：默认 C 浓墨高远（定稿），?preset=A|B 可切回对照；再叠加逐项覆盖（?p=参数:值,参数:值）做对照实验。 */
  function presetParams() {
    var out = {}, key = query.get('preset') || 'C', p = MY.scene.presets[key], k;
    if (p) for (k in p) out[k] = p[k];
    var extra = query.get('p');
    if (extra) {
      extra.split(',').forEach(function (pair) {
        var kv = pair.split(':');
        if (kv.length === 2 && kv[0] && isFinite(Number(kv[1]))) out[kv[0]] = Number(kv[1]);
      });
    }
    return out;
  }

  /** 画布分辨率：跟随像素比，但全屏像素总数有上限，4K 屏上不至于画不动。 */
  function fit() {
    var W = Math.max(1, window.innerWidth), H = Math.max(1, window.innerHeight);
    var scale = Math.min(window.devicePixelRatio || 1, 2);
    var budget = 4.2e6;
    if (W * H * scale * scale > budget) scale = Math.sqrt(budget / (W * H));
    return { W: W, H: H, scale: scale };
  }

  /** mode：intro 首次进入（墨滴落下）；replay 换了名字（从晕开开始）；instant 直接出全画。 */
  function build(mode) {
    var f = fit();
    state.W = f.W;
    state.H = f.H;
    state.scale = f.scale;
    state.mode = mode;
    canvas.width = Math.round(f.W * f.scale);
    canvas.height = Math.round(f.H * f.scale);
    var t0 = performance.now();
    state.scene = MY.scene.create({ width: f.W, height: f.H, seedName: state.name, params: presetParams(), layerScale: Math.min(f.scale, 1.25) });
    state.wind = MY.wind.create(MY.rng.fromName(state.name + ':wind'), f.W < 700 ? 12 : 22);
    dev.buildMs = state.buildMs = performance.now() - t0;
    state.start = performance.now();
    state.last = 0;
    input.value = state.name;
  }

  function frame(now) {
    var dt = Math.min(0.05, Math.max(0, (now - state.last) / 1000));
    state.last = now;
    var t = (now - state.start) / 1000;
    var drop = MY.inkdrop;
    var animated = state.mode !== 'instant' && !reduced;
    var skip = state.mode === 'replay' ? drop.FALL : 0;
    var reveal = animated ? clamp01((t - drop.FALL) / REVEAL_S) : 1;
    var t1 = performance.now();
    ctx.setTransform(state.scale, 0, 0, state.scale, 0, 0);
    MY.scene.draw(ctx, state.scene, { reveal: reveal, time: t, windX: state.wind.offsetX });
    MY.wind.update(ctx, state.wind, dt, state.pointer, t, now, state.W, state.H);
    if (animated && t < drop.total - skip) drop.draw(ctx, state.scene.drop, t + skip, state.scene.shape, 1);
    state.frameMs = performance.now() - t1;
    dev.frameMs = state.frameMs;
    if (debug) tickHud(now);
    if (!still) requestAnimationFrame(frame);
  }

  var hudFrames = 0, hudSince = 0;
  function tickHud(now, dt) {
    hudFrames++;
    if (!hudSince) hudSince = now;
    if (now - hudSince < 500) return;
    state.fps = Math.round(hudFrames * 1000 / (now - hudSince));
    hudFrames = 0;
    hudSince = now;
    hud.textContent = 'fps ' + state.fps + '\n脚本侧每帧 ' + state.frameMs.toFixed(2) + ' ms\n生成 ' + state.buildMs.toFixed(0) + ' ms\n画布 ' + canvas.width + '×' + canvas.height;
  }

  /** 在真实页面里量一段时间的帧间隔，用于验证“桌面 60fps”。 */
  function measure(ms) {
    return new Promise(function (resolve) {
      var gaps = [], last = 0, end = 0;
      function tick(now) {
        if (!last) { last = now; end = now + ms; requestAnimationFrame(tick); return; }
        gaps.push(now - last);
        last = now;
        if (now < end) requestAnimationFrame(tick);
        else {
          gaps.sort(function (a, b) { return a - b; });
          var sum = gaps.reduce(function (a, b) { return a + b; }, 0);
          var dropped = gaps.filter(function (g) { return g > 25; }).length;
          resolve({ frames: gaps.length, avgMs: +(sum / gaps.length).toFixed(2), medianMs: +gaps[Math.floor(gaps.length / 2)].toFixed(2),
            p95Ms: +gaps[Math.floor(gaps.length * 0.95)].toFixed(2), droppedRatio: +(dropped / gaps.length).toFixed(3), fps: +(1000 / (sum / gaps.length)).toFixed(1) });
        }
      }
      requestAnimationFrame(tick);
    });
  }

  function setName(name) {
    name = String(name == null ? '' : name).trim().slice(0, 12) || '聚山墨影';
    if (name === state.name) { build('replay'); return; }
    state.name = name;
    writeName(name);
    build('replay');
  }

  function onPointer(e) {
    var p = state.pointer, now = performance.now(), dtm = (now - p.t) / 1000;
    if (p.active && dtm > 0.004) { p.vx = (e.clientX - p.x) / dtm; p.vy = (e.clientY - p.y) / dtm; }
    p.x = e.clientX;
    p.y = e.clientY;
    p.t = now;
    p.active = true;
  }

  function runDev() {
    document.body.classList.add('dev');
    var kind = query.get('sweep');
    if (kind != null) {
      var size = MY.devtools.sweep(canvas, MY.devtools.cellsFor(kind), 3, window.innerWidth);
      canvas.style.width = size.width + 'px';
      canvas.style.height = size.height + 'px';
      dev.sweep = size;
    } else if (query.has('selftest')) {
      dev.selftest = MY.devtools.selftest('云鹤', '松雪');
    } else if (query.has('bench')) {
      build('instant');
      dev.bench = MY.devtools.bench(canvas, state.scene, 90);
    }
    dev.ready = true;
  }

  function start() {
    state.name = readName();
    if (query.has('sweep') || query.has('selftest') || query.has('bench')) { runDev(); return; }
    build(still ? 'instant' : 'intro');
    if (debug) hud.hidden = false;

    input.addEventListener('keydown', function (e) {
      if (e.key === 'Enter') { setName(input.value); input.blur(); }
    });
    reroll.addEventListener('click', function () { setName(randomName()); });
    window.addEventListener('keydown', function (e) {
      if ((e.key === 'r' || e.key === 'R') && document.activeElement !== input) setName(randomName());
    });
    window.addEventListener('hashchange', function () {
      var n = readName();
      if (n !== state.name) { state.name = n; build('replay'); }
    });
    window.addEventListener('pointermove', onPointer, { passive: true });
    window.addEventListener('pointerdown', onPointer, { passive: true });

    var resizeTimer = 0;
    window.addEventListener('resize', function () {
      clearTimeout(resizeTimer);
      resizeTimer = setTimeout(function () { build('instant'); }, 180);
    });

    if (still) frame(performance.now() + 1);
    else requestAnimationFrame(frame);
    dev.ready = true;
  }

  start();
})();
