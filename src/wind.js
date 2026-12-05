/* 墨印 · wind.js
 * 指针风场：指针划过时注入一阵风，吹动画面上的墨絮，也推移雾层。
 * 墨絮要少而柔：静帧里不该像屏幕上的灰尘，动起来才看得出是飘着的东西。 */
(function (root) {
  'use strict';
  var MY = (root.MY = root.MY || {});
  var sprite = null;

  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }

  /** 一枚柔边的小墨点，画一次反复使用。 */
  function dot() {
    var c, x, g;
    if (sprite) return sprite;
    c = root.document.createElement('canvas');
    c.width = 32;
    c.height = 32;
    x = c.getContext('2d');
    g = x.createRadialGradient(16, 16, 0, 16, 16, 16);
    g.addColorStop(0, 'rgb(31,30,27)');
    g.addColorStop(0.45, 'rgba(31,30,27,0.4)');
    g.addColorStop(1, 'rgba(31,30,27,0)');
    x.fillStyle = g;
    x.fillRect(0, 0, 32, 32);
    sprite = c;
    return c;
  }

  MY.wind = {
    /** 粒子位置用 0–1 的相对坐标保存，窗口大小变了也不用重建。每粒五个数：x、y、大小、浓度、相位。 */
    create: function (random, count) {
      var p = new Float32Array(count * 5), i;
      for (i = 0; i < count; i++) {
        p[i * 5] = random();
        p[i * 5 + 1] = random();
        p[i * 5 + 2] = 0.8 + random() * 1.6;
        p[i * 5 + 3] = 0.05 + random() * 0.09;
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

      var p = sys.p, img = dot(), i, x, y, size, r, dx, dy, dist, near, vx, vy;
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
            near = 1 - dist / 150;
            vx += (dx / dist) * near * near * 90 + pointer.vx * 0.08 * near;
            vy += (dy / dist) * near * near * 90 + pointer.vy * 0.08 * near;
          }
        }
        x += (vx * dt) / W;
        y += (vy * dt) / H;
        x -= Math.floor(x);
        y -= Math.floor(y);
        p[i * 5] = x;
        p[i * 5 + 1] = y;
        r = size * 3;
        ctx.globalAlpha = p[i * 5 + 3] * (0.7 + 0.3 * Math.sin(time * 0.8 + p[i * 5 + 4]));
        ctx.drawImage(img, x * W - r, y * H - r, r * 2, r * 2);
      }
      ctx.globalAlpha = 1;
    }
  };
})(typeof self !== 'undefined' ? self : this);
