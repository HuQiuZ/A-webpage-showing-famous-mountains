/* 墨印 · wind.js
 * 指针风场：指针划过时注入一阵风，吹动画面上的飞絮，也推移雾层。 */
(function (root) {
  'use strict';
  var MY = (root.MY = root.MY || {});

  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }

  MY.wind = {
    /** 粒子位置用 0–1 的相对坐标保存，窗口大小变了也不用重建。 */
    create: function (random, count) {
      var p = new Float32Array(count * 5), i;
      for (i = 0; i < count; i++) {
        p[i * 5] = random();
        p[i * 5 + 1] = random();
        p[i * 5 + 2] = 0.6 + random() * 1.4;
        p[i * 5 + 3] = 0.08 + random() * 0.20;
        p[i * 5 + 4] = random() * 6.2832;
      }
      return { p: p, count: count, gustX: 0, gustY: 0, offsetX: 0, seed: random() * 100 };
    },

    /** 推进一步并画出来。pointer 带有位置、速度与最近一次移动的时刻。 */
    update: function (ctx, sys, dt, pointer, time, now, W, H) {
      var base = 10 + 6 * Math.sin(time * 0.35 + sys.seed);
      var gx = 0, gy = 0, k = 1 - Math.exp(-dt * 6);
      if (pointer && pointer.active && now - pointer.t < 120) {
        gx = clamp(pointer.vx * 0.22, -260, 260);
        gy = clamp(pointer.vy * 0.22, -200, 200);
      }
      sys.gustX += (gx - sys.gustX) * k;
      sys.gustY += (gy - sys.gustY) * k;
      sys.offsetX += (base + sys.gustX) * dt;

      var p = sys.p, i, x, y, vx, vy, size, dx, dy, dist, push;
      ctx.save();
      ctx.fillStyle = 'rgb(31,30,27)';
      for (i = 0; i < sys.count; i++) {
        x = p[i * 5];
        y = p[i * 5 + 1];
        size = p[i * 5 + 2];
        vx = base * 0.6 * (0.5 + size * 0.4) + sys.gustX * (0.35 + size * 0.25) + Math.cos(time * 0.7 + p[i * 5 + 4]) * 6;
        vy = Math.sin(time * 0.5 + p[i * 5 + 4]) * 4 + sys.gustY * (0.35 + size * 0.25);
        if (pointer && pointer.active && now - pointer.t < 160) {
          dx = x * W - pointer.x;
          dy = y * H - pointer.y;
          dist = Math.sqrt(dx * dx + dy * dy);
          if (dist < 150 && dist > 0.01) {
            push = (1 - dist / 150) * (1 - dist / 150) * 90;
            vx += (dx / dist) * push + pointer.vx * 0.08 * (1 - dist / 150);
            vy += (dy / dist) * push + pointer.vy * 0.08 * (1 - dist / 150);
          }
        }
        x += (vx * dt) / W;
        y += (vy * dt) / H;
        x -= Math.floor(x);
        y -= Math.floor(y);
        p[i * 5] = x;
        p[i * 5 + 1] = y;
        ctx.globalAlpha = p[i * 5 + 3] * (0.7 + 0.3 * Math.sin(time * 0.8 + p[i * 5 + 4]));
        ctx.beginPath();
        ctx.arc(x * W, y * H, size, 0, 6.2832);
        ctx.fill();
      }
      ctx.restore();
    }
  };
})(typeof self !== 'undefined' ? self : this);
