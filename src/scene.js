/* 墨印 · scene.js
 * 场景：把纸、山、雾、墨滴按一个名字组装起来，并提供统一的绘制入口。
 * 入场动画也在这里：山从墨晕中心向四周显影，远山先出，近坡后到。 */
(function (root) {
  'use strict';
  var MY = (root.MY = root.MY || {});
  var clamp01 = MY.noise.clamp01;
  var smoothstep = MY.noise.smoothstep;

  function merge(base, over) {
    var o = {}, k;
    for (k in base) o[k] = base[k];
    if (over) for (k in over) if (over[k] !== undefined) o[k] = over[k];
    return o;
  }

  function canvasOf(w, h) {
    var c = root.document.createElement('canvas');
    c.width = Math.max(1, Math.round(w));
    c.height = Math.max(1, Math.round(h));
    return c;
  }

  /** 第 index 层在整体进度 reveal 下的局部进度。错峰让远山先显影、近坡后到。 */
  function progress(reveal, index, count) {
    var gap = 0.12, total = 1 + gap * (count - 1);
    return clamp01(reveal * total - gap * index);
  }

  MY.scene = {
    /** 三组风格，?preset=A|B|C 切换；C 浓墨高远为定稿默认，A 为底层基准。参数含义见 mountains.defaults。 */
    presets: {
      A: { label: '基准' },
      B: { label: '淡墨平远', sharpness: 0.85, inkFar: 0.16, inkNear: 0.74, massif: 1.5, ampMid: 0.46, strokes: 0.7, trees: 0.8 },
      C: { label: '浓墨高远', sharpness: 1.15, inkFar: 0.26, inkNear: 1.0, ampMid: 0.62, ampNear: 0.46, strokes: 1.3, moss: 1.3, trees: 1.2, drybrush: 0.26 }
    },

    defaults: function () {
      var d = MY.mountains.defaults();
      d.dropX = 0.46;
      d.dropY = 0.30;
      d.mistAlpha = 1;
      return d;
    },

    create: function (opts) {
      var W = opts.width, H = opts.height;
      var ls = opts.layerScale || 1;
      var LW = Math.max(1, Math.round(W * ls)), LH = Math.max(1, Math.round(H * ls));
      var params = merge(this.defaults(), opts.params);
      var sub = MY.rng.fork(MY.rng.fromName(String(opts.seedName)), 6);
      var n = MY.noise.makeNoise(sub[0]);
      var paper = MY.paper.create(LW, LH, sub[1]);
      var specs = MY.mountains.makeSpecs(params, sub[2], LW, LH);
      var layers = specs.map(function (spec) {
        var prof = MY.mountains.buildProfile(spec, n, LW, params);
        return {
          index: spec.index,
          depth: spec.depth,
          canvas: MY.brushwork.paint(spec, prof, n, LW, LH, params, MY.rng.fork(sub[2], 1)[0])
        };
      });
      var bands = MY.mist.createBands(sub[3]);

      // 绘制顺序：山从远到近，雾带插在指定的山层之后
      var order = [];
      layers.forEach(function (layer) {
        order.push({ kind: 'layer', layer: layer });
        bands.forEach(function (band) { if (band.after === layer.index) order.push({ kind: 'band', band: band }); });
      });
      bands.forEach(function (band) { if (band.after >= layers.length) order.push({ kind: 'band', band: band }); });

      var drop = { x: W * params.dropX, y: H * params.dropY };
      var dropL = { x: LW * params.dropX, y: LH * params.dropY };
      return {
        width: W, height: H, lw: LW, lh: LH, params: params, paper: paper, layers: layers, order: order,
        drop: drop, dropL: dropL,
        maxDist: Math.max(dropL.x, LW - dropL.x, dropL.y, LH - dropL.y) * 1.42,
        work: canvasOf(LW, LH),
        mask: canvasOf(Math.ceil(LW / 8), Math.ceil(LH / 8)),
        shape: MY.inkdrop.create(sub[4])
      };
    },

    /** view：reveal 是 0–1 的显影进度；time 是秒；windX 是风带来的雾层位移；instant 为真时跳过蒙版直接画全。 */
    draw: function (ctx, scene, view) {
      var W = scene.width, H = scene.height, mistIn = smoothstep(0.25, 0.95, view.reveal), i, it, p;
      ctx.drawImage(scene.paper, 0, 0, W, H);
      for (i = 0; i < scene.order.length; i++) {
        it = scene.order[i];
        if (it.kind === 'band') {
          MY.mist.draw(ctx, it.band, W, H, view.time, view.windX, it.band.alpha * scene.params.mistAlpha * mistIn);
          continue;
        }
        p = view.instant ? 1 : progress(view.reveal, it.layer.index, scene.layers.length);
        if (p <= 0) continue;
        if (p >= 1) ctx.drawImage(it.layer.canvas, 0, 0, W, H);
        else this.drawRevealed(ctx, scene, it.layer, p);
      }
    },

    /** 显影中的一层：把山画到工作画布，再用一张低分辨率的径向蒙版擦出“从墨晕中心向外扩散”的软边。 */
    drawRevealed: function (ctx, scene, layer, p) {
      var wctx = scene.work.getContext('2d'), mctx = scene.mask.getContext('2d');
      var mw = scene.mask.width, mh = scene.mask.height, k = scene.lw / mw;
      var R = Math.max(1, scene.maxDist * (1 - Math.pow(1 - p, 3)));
      var drop = scene.dropL;
      wctx.globalCompositeOperation = 'source-over';
      wctx.clearRect(0, 0, scene.lw, scene.lh);
      wctx.drawImage(layer.canvas, 0, 0);

      mctx.clearRect(0, 0, mw, mh);
      var g = mctx.createRadialGradient(drop.x / k, drop.y / k, (R * 0.3) / k, drop.x / k, drop.y / k, R / k);
      g.addColorStop(0, 'rgba(0,0,0,1)');
      g.addColorStop(1, 'rgba(0,0,0,0)');
      mctx.fillStyle = g;
      mctx.fillRect(0, 0, mw, mh);

      wctx.globalCompositeOperation = 'destination-in';
      wctx.drawImage(scene.mask, 0, 0, scene.lw, scene.lh);
      wctx.globalCompositeOperation = 'source-over';
      ctx.globalAlpha = smoothstep(0, 0.25, p);
      ctx.drawImage(scene.work, 0, 0, scene.width, scene.height);
      ctx.globalAlpha = 1;
    }
  };
})(typeof self !== 'undefined' ? self : this);
