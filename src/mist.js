/* 墨印 · mist.js
 * 雾：留白即雾。雾不是横贯画面的条带，而是一团团的云气：
 * 每一团由一张柔软的云图块画成，贴着山脚缓慢漂移，团与团之间露出山体，所以有聚有散。 */
(function (root) {
  'use strict';
  var MY = (root.MY = root.MY || {});
  var noise = MY.noise;
  var MIST = [243, 238, 226];   // 与宣纸同色：雾要的是“没画”，而不是“画了白的”

  /** 云图块：椭圆包络乘上阈值化的噪声，边缘柔和不规则。四周都淡到透明，所以不需要无缝。 */
  function makePuff(random) {
    var tw = 256, th = 128, i, j, u, v, env, w, s;
    var c = root.document.createElement('canvas');
    c.width = tw;
    c.height = th;
    var ctx = c.getContext('2d');
    var n = noise.makeNoise(random);
    var img = ctx.createImageData(tw, th), d = img.data, p = 0;
    var offY = random() * 64;
    for (j = 0; j < th; j++) {
      for (i = 0; i < tw; i++) {
        u = ((i + 0.5) / tw) * 2 - 1;
        v = ((j + 0.5) / th) * 2 - 1;
        env = Math.max(0, 1 - (u * u * 0.9 + v * v * 1.3));
        w = noise.fbm(n, (i / tw) * 3.2, (j / th) * 2.2 + offY, 4);
        s = noise.smoothstep(0.40, 0.66, w * 0.75 + env * 0.35);
        d[p] = MIST[0];
        d[p + 1] = MIST[1];
        d[p + 2] = MIST[2];
        d[p + 3] = Math.round(255 * Math.min(1, s * env * 1.6));
        p += 4;
      }
    }
    ctx.putImageData(img, 0, 0);
    return c;
  }

  MY.mist = {
    /** 三条雾带：y 是画面高度的比例，after 表示画在第几层山之后，size 是云团的高度（画面高度的比例）。 */
    createBands: function (random) {
      var defs = [
        { y: 0.60, spread: 0.05, size: 0.22, alpha: 0.86, speed: 5, after: 1, density: 1.0 },
        { y: 0.73, spread: 0.05, size: 0.20, alpha: 0.82, speed: 9, after: 3, density: 0.9 },
        { y: 0.94, spread: 0.03, size: 0.13, alpha: 0.72, speed: 3.5, after: 99, density: 1.1 }
      ];
      return defs.map(function (def) {
        var r = MY.rng.fork(random, 2);
        var tiles = [makePuff(r[0]), makePuff(r[0]), makePuff(r[0])];
        var count = Math.round(7 * def.density), puffs = [], i;
        for (i = 0; i < count; i++) {
          puffs.push({
            x: (i + r[1]() * 0.8) / count,   // 在一个循环区间内的位置（0–1），漂移时首尾相接
            y: (r[1]() - 0.5) * 2 * def.spread,
            s: 0.6 + r[1]() * 0.9,
            a: 0.6 + r[1]() * 0.4,
            tile: tiles[i % 3]
          });
        }
        return { y: def.y, size: def.size, alpha: def.alpha, speed: def.speed, after: def.after, puffs: puffs, span: 1.4 };
      });
    },

    /** windX 是风带来的额外位移，alpha 是整体浓度。 */
    draw: function (ctx, band, W, H, time, windX, alpha) {
      if (alpha <= 0.002) return;
      ctx.save();
      var loop = W * band.span;
      var shift = (((time * band.speed + windX * 0.6) % loop) + loop) % loop;
      for (var i = 0; i < band.puffs.length; i++) {
        var p = band.puffs[i];
        var ph = band.size * H * p.s, pw = ph * 2;
        var x = ((((p.x * loop - shift) % loop) + loop) % loop) - pw;
        var y = (band.y + p.y) * H - ph / 2;
        ctx.globalAlpha = alpha * p.a;
        ctx.drawImage(p.tile, x, y, pw, ph);
      }
      ctx.restore();
    }
  };
})(typeof self !== 'undefined' ? self : this);
