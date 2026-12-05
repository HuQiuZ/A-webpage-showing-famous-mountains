/* 墨印 · inkdrop.js
 * 入场的墨滴：落下、晕开。山从墨晕的中心向四周显影，所以落点由场景决定，这里只负责画这一滴墨。 */
(function (root) {
  'use strict';
  var MY = (root.MY = root.MY || {});

  var FALL = 0.32;     // 下落用时（秒）
  var SPREAD = 1.7;    // 晕开用时（秒）

  function clamp01(v) { return v < 0 ? 0 : v > 1 ? 1 : v; }
  function smoothstep(v) { v = clamp01(v); return v * v * (3 - 2 * v); }

  /** 墨晕的不规则轮廓：64 个角度上的半径系数，环形平滑一次，避免尖刺。 */
  MY.inkdrop = {
    FALL: FALL,
    SPREAD: SPREAD,
    total: FALL + SPREAD,
    create: function (random) {
      var raw = [], shape = new Float32Array(64), i, j;
      for (i = 0; i < 64; i++) raw.push(random());
      for (i = 0; i < 64; i++) {
        shape[i] = (raw[(i + 63) % 64] + raw[i] * 2 + raw[(i + 1) % 64]) / 4;
      }
      for (j = 0; j < 3; j++) {
        for (i = 0; i < 64; i++) {
          shape[i] = (shape[(i + 63) % 64] + shape[i] * 2 + shape[(i + 1) % 64]) / 4;
        }
      }
      return { shape: shape, spin: (random() - 0.5) * 0.5 };
    },

    /** t 是自墨滴出现起经过的秒数；scale 是像素比，让手机上大小合适。 */
    draw: function (ctx, drop, t, state, scale) {
      if (t < 0 || t > FALL + SPREAD) return;
      ctx.save();
      if (t < FALL) {
        var q = t / FALL;
        var y = drop.y - 240 * scale * (1 - q * q);
        ctx.fillStyle = 'rgba(31,30,27,0.92)';
        ctx.beginPath();
        ctx.ellipse(drop.x, y, 3.2 * scale, 5.5 * scale + q * 6 * scale, 0, 0, 6.2832);
        ctx.fill();
      } else {
        var s = (t - FALL) / SPREAD;
        var e = 1 - Math.pow(1 - s, 3);
        var fade = Math.pow(1 - s, 1.5);
        this.blob(ctx, drop.x, drop.y, (16 + 150 * e) * scale, 0.30 * fade, state, s * state.spin);
        var rc = (10 + 14 * Math.min(1, s * 3)) * scale;
        var core = 0.85 * (1 - smoothstep((s - 0.12) / 0.73));
        if (core > 0.004) {
          ctx.fillStyle = 'rgba(31,30,27,' + core.toFixed(3) + ')';
          ctx.beginPath();
          ctx.ellipse(drop.x, drop.y, rc * 0.9, rc * 0.72, 0.2, 0, 6.2832);
          ctx.fill();
        }
      }
      ctx.restore();
    },

    blob: function (ctx, x, y, R, alpha, state, phase) {
      var shape = state.shape, g, i, a, f, k, t, s, r;
      if (alpha <= 0.004) return;
      g = ctx.createRadialGradient(x, y, R * 0.15, x, y, R);
      g.addColorStop(0, 'rgba(31,30,27,' + alpha.toFixed(3) + ')');
      g.addColorStop(0.7, 'rgba(31,30,27,' + (alpha * 0.45).toFixed(3) + ')');
      g.addColorStop(1, 'rgba(31,30,27,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      for (i = 0; i <= 64; i++) {
        a = (i / 64) * 6.2832;
        f = i / 64 + phase;
        k = ((Math.floor(f * 64) % 64) + 64) % 64;
        t = f * 64 - Math.floor(f * 64);
        s = shape[k] * (1 - t) + shape[(k + 1) % 64] * t;
        r = R * (0.72 + 0.42 * s);
        if (i === 0) ctx.moveTo(x + r, y);
        else ctx.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r * 0.86);
      }
      ctx.closePath();
      ctx.fill();
    }
  };
})(typeof self !== 'undefined' ? self : this);
