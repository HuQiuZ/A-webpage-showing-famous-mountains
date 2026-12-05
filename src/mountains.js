/* 墨印 · mountains.js
 * 山形：多层远山的纯数学部分，可以脱离浏览器测试。
 * 远山如黛、近坡浓墨；“同名同画”的来源之一就在这里：每层山的规格由随机源决定。
 * 怎么把这些轮廓画成水墨，在 brushwork.js。 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./noise.js'));
  else (root.MY = root.MY || {}).mountains = factory(root.MY.noise);
})(typeof self !== 'undefined' ? self : this, function (noise) {
  'use strict';

  var INK = [31, 30, 27];
  var DAI = [62, 74, 84];

  var clamp01 = noise.clamp01;
  var smoothstep = noise.smoothstep;

  function lerp(a, b, t) { return a + (b - a) * t; }
  function range(random, a, b) { return a + (b - a) * random(); }
  /** 三段插值：远 → 中 → 近，中景在 t = 0.6 处。 */
  function three(t, a, b, c) { var m = 0.6; return t < m ? lerp(a, b, t / m) : lerp(b, c, (t - m) / (1 - m)); }
  function mix(a, b, t) {
    return [Math.round(lerp(a[0], b[0], t)), Math.round(lerp(a[1], b[1], t)), Math.round(lerp(a[2], b[2], t))];
  }

  /** 山的全部可调参数。长度都是画面高度或宽度的比例，只有笔触类是像素。 */
  function defaults() {
    return {
      layers: 5,
      baseFar: 0.57, baseMid: 0.73, baseNear: 0.90,
      ampFar: 0.14, ampMid: 0.56, ampNear: 0.42,
      freqFar: 2.9, freqNear: 1.5,
      ridgeFreq: 3.0,
      sharpness: 1.0,
      fatten: 0.8,
      steepness: 1.5,
      massif: 1,
      inkFar: 0.20, inkNear: 0.96, inkCurve: 1.05, inkFloor: 0.05,
      dai: 0.5,
      step: 2, detail: 0.9,
      granulate: 0.1,
      drybrush: 0.22,
      bloom: 0.5, bloomRadius: 2.0,
      ridgeWidth: 2.2, ridgeAlpha: 0.9,
      textureFrom: 0.5, strokes: 1, strokeAlpha: 0.32, moss: 1, trees: 1
    };
  }

  /** 每一层山的规格：由参数与随机源共同决定。 */
  function makeSpecs(params, random, W, H) {
    var specs = [];
    // 竖屏时按“世界宽度”折算横向频率：看到的是横幅山水的一段，山峰才不会被挤成石林
    var squeeze = W / Math.max(W, H * 1.45);
    for (var k = 0; k < params.layers; k++) {
      var d = params.layers > 1 ? k / (params.layers - 1) : 1;
      specs.push({
        index: k,
        depth: d,
        baseY: H * three(d, params.baseFar, params.baseMid, params.baseNear),
        amp: H * three(d, params.ampFar, params.ampMid, params.ampNear) * range(random, 0.88, 1.12),
        freq: lerp(params.freqFar, params.freqNear, d) * range(random, 0.92, 1.08) * squeeze,
        ridgeFreq: params.ridgeFreq * range(random, 0.85, 1.2),
        macroFreq: range(random, 1.6, 2.6) * squeeze,
        offX: range(random, 0, 4096),
        offY: range(random, 0, 4096),
        offM: range(random, 0, 4096),
        offD: range(random, 0, 4096),
        peakAt: range(random, 0.2, 0.8),
        peakWidth: lerp(0.30, 0.13, d) * range(random, 0.85, 1.15),
        wMain: lerp(0.62, 0.88, d),
        wBase: 0.30,
        wMassif: lerp(0.22, 0, d) * params.massif,
        sharp: params.sharpness * range(random, 0.9, 1.1),
        fatten: params.fatten,
        inkTop: lerp(params.inkFar, params.inkNear, Math.pow(d, params.inkCurve)),
        color: mix(INK, DAI, (1 - d) * params.dai),
        tilt: range(random, -0.06, 0.06)
      });
    }
    return specs;
  }

  /** 山脊细节：多倍频的脊线噪声，取值 0–1，是峰峦与细部的来源。最高几个倍频权重压低，免得轮廓变成细锯齿。 */
  function ridge(spec, n, u) {
    var r = clamp01(noise.ridged(n, u * spec.freq * spec.ridgeFreq + spec.offX, spec.offY, 5, 2, 0.48) * 1.06);
    return Math.pow(r, spec.sharp);
  }

  /** 山形：返回 0–1 的相对高度。主峰由包络托底，保证一定有高峰；底座、余脉、山脊细节逐项相加后归一化。 */
  function height(spec, n, u) {
    var r = ridge(spec, n, u);
    var g1 = (u - spec.peakAt) / spec.peakWidth, g2 = g1 / 2.6;
    var main = Math.exp(-g1 * g1) * (0.35 + 0.65 * r);
    var base = Math.exp(-g2 * g2) * r;
    var massif = smoothstep(0.36, 0.66, noise.fbm(n, u * spec.macroFreq + spec.offM, spec.offY + 7.3, 2)) * r;
    var sum = spec.wMain + spec.wBase + spec.wMassif + 0.12;
    var s = clamp01((spec.wMain * main + spec.wBase * base + spec.wMassif * massif + 0.12 * r) / sum);
    // 塑形：指数小于 1，山根放缓、峰顶变圆，山峰才浑厚；大于 1 会把山根收窄，瘦成针
    s = 1 - Math.pow(1 - s, spec.fatten);
    return clamp01(s * (1 + spec.tilt * (u - 0.5) * 2));
  }

  /** 沿横向每 step 像素采样一次轮廓，得到整条山脊线。 */
  function buildProfile(spec, n, W, params) {
    var step = params.step || 2;
    var count = Math.ceil(W / step) + 1;
    var ys = new Float32Array(count);
    var yMin = Infinity;
    var i, u, r, best = -1, bestU = spec.peakAt;

    // 主峰的位置挪到附近山脊细节最高处，保证主峰一定高，而不是落在一个谷上
    for (i = 0; i <= 24; i++) {
      u = spec.peakAt + (i / 24 - 0.5) * spec.peakWidth * 1.2;
      r = ridge(spec, n, u);
      if (r > best) { best = r; bestU = u; }
    }
    spec.peakAt = bestU;

    for (i = 0; i < count; i++) {
      var x = i * step;
      var y = spec.baseY - spec.amp * height(spec, n, x / W);
      // 轮廓的起伏感：低频的小幅波动，而不是逐像素的抖动
      y += (n(x * 0.12 + spec.offD, 55.5) - 0.5) * params.detail * 2.6;
      ys[i] = y;
    }

    // 平滑两遍：柔化细于十来个像素的尖刺，峰顶浑厚一些，轮廓线也不至于一格一格
    for (var pass = 0; pass < 2; pass++) {
      var raw = Float32Array.from(ys);
      for (i = 2; i < count - 2; i++) ys[i] = (raw[i - 2] + 4 * raw[i - 1] + 6 * raw[i] + 4 * raw[i + 1] + raw[i + 2]) / 16;
    }

    // 限坡：山峰最陡处的斜率不超过 steepness。细高的针尖峰会被削成浑厚的峰，任何名字都不会出针
    var maxDy = params.steepness * step, j;
    for (j = 1; j < count; j++) if (ys[j] < ys[j - 1] - maxDy) ys[j] = ys[j - 1] - maxDy;
    for (j = count - 2; j >= 0; j--) if (ys[j] < ys[j + 1] - maxDy) ys[j] = ys[j + 1] - maxDy;
    for (i = 0; i < count; i++) if (ys[i] < yMin) yMin = ys[i];
    return { step: step, count: count, ys: ys, yMin: yMin };
  }

  /** 按像素 x 取轮廓高度，线性插值。 */
  function sampleY(prof, x) {
    var f = x / prof.step, i = Math.floor(f), t;
    if (i < 0) i = 0;
    if (i > prof.count - 2) i = prof.count - 2;
    t = f - i;
    return prof.ys[i] * (1 - t) + prof.ys[i + 1] * t;
  }

  return { defaults: defaults, makeSpecs: makeSpecs, height: height, buildProfile: buildProfile, sampleY: sampleY, INK: INK, DAI: DAI };
});
