/* 墨印 · noise.js
 * 值噪声、分形叠加（fBm）、脊线噪声，以及横向无缝的雾噪声。
 * 全部由调用方传入的随机源构造，因此同样的种子必然得到同样的噪声场。 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else (root.MY = root.MY || {}).noise = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  function clamp01(v) { return v < 0 ? 0 : v > 1 ? 1 : v; }
  function smoothstep(e0, e1, v) {
    var t = clamp01((v - e0) / (e1 - e0));
    return t * t * (3 - 2 * t);
  }

  /** 置换表 + 格点值：值噪声的全部状态。 */
  function tables(random) {
    var perm = new Uint8Array(512);
    var vals = new Float32Array(256);
    var i, j, t;
    for (i = 0; i < 256; i++) { perm[i] = i; vals[i] = random(); }
    for (i = 255; i > 0; i--) {
      j = Math.floor(random() * (i + 1));
      t = perm[i]; perm[i] = perm[j]; perm[j] = t;
    }
    for (i = 0; i < 256; i++) perm[i + 256] = perm[i];
    return { perm: perm, vals: vals };
  }

  function quintic(t) { return t * t * t * (t * (t * 6 - 15) + 10); }

  /** 二维值噪声，返回 [0, 1)。x、y 可以是任意实数，负数也行。 */
  function makeNoise(random) {
    var t = tables(random), perm = t.perm, vals = t.vals;
    function lattice(ix, iy) { return vals[perm[(ix & 255) + perm[iy & 255]]]; }
    return function (x, y) {
      var x0 = Math.floor(x), y0 = Math.floor(y);
      var u = quintic(x - x0), v = quintic(y - y0);
      var a = lattice(x0, y0), b = lattice(x0 + 1, y0), c = lattice(x0, y0 + 1), d = lattice(x0 + 1, y0 + 1);
      return (a + (b - a) * u) * (1 - v) + (c + (d - c) * u) * v;
    };
  }

  /** 横向无缝的值噪声：x 在 [0, period) 内循环，y 不循环。雾图块靠它左右拼接不留缝。 */
  function makePeriodicX(random, period) {
    var t = tables(random), perm = t.perm, vals = t.vals;
    function lattice(ix, iy) {
      var px = ix % period;
      if (px < 0) px += period;
      return vals[perm[(px & 255) + perm[iy & 255]]];
    }
    return function (x, y) {
      var x0 = Math.floor(x), y0 = Math.floor(y);
      var u = quintic(x - x0), v = quintic(y - y0);
      var a = lattice(x0, y0), b = lattice(x0 + 1, y0), c = lattice(x0, y0 + 1), d = lattice(x0 + 1, y0 + 1);
      return (a + (b - a) * u) * (1 - v) + (c + (d - c) * u) * v;
    };
  }

  /** 分形叠加：多个倍频的噪声按比例相加，结果落在 [0, 1)。lacunarity 取整数时，周期噪声叠加后仍然无缝。 */
  function fbm(noise, x, y, octaves, lacunarity, gain) {
    lacunarity = lacunarity || 2;
    gain = gain == null ? 0.5 : gain;
    var sum = 0, amp = 1, norm = 0, freq = 1;
    for (var o = 0; o < octaves; o++) {
      sum += noise(x * freq, y * freq) * amp;
      norm += amp;
      amp *= gain;
      freq *= lacunarity;
    }
    return sum / norm;
  }

  /** 脊线噪声：把噪声沿中线对折，得到尖锐的山脊。权重逐倍频反馈，让山脊连绵而不是碎点。 */
  function ridged(noise, x, y, octaves, lacunarity, gain) {
    lacunarity = lacunarity || 2;
    gain = gain == null ? 0.5 : gain;
    var sum = 0, amp = 0.5, freq = 1, weight = 1, norm = 0, n, r;
    for (var o = 0; o < octaves; o++) {
      n = noise(x * freq, y * freq);
      r = 1 - Math.abs(n * 2 - 1);
      r = r * r * weight;
      weight = clamp01(r * 2);
      sum += r * amp;
      norm += amp;
      amp *= gain;
      freq *= lacunarity;
    }
    return sum / norm;
  }

  return { clamp01: clamp01, smoothstep: smoothstep, makeNoise: makeNoise, makePeriodicX: makePeriodicX, fbm: fbm, ridged: ridged };
});
