/* 墨印 · brushwork.js
 * 笔法：把一层山的轮廓画成水墨。顺序照国画的作画次序：
 *   染（沿山脊上色，湿处浓、干处淡）→ 墨粒 → 皴与擦 → 墨晕 → 点苔、种树 → 勾勒。 */
(function (root) {
  'use strict';
  var MY = (root.MY = root.MY || {});
  var noise = MY.noise;
  var clamp01 = noise.clamp01;
  var smoothstep = noise.smoothstep;
  var blurOK = null;
  var grainTile = null;

  function lerp(a, b, t) { return a + (b - a) * t; }
  function rgba(c, a) { return 'rgba(' + c[0] + ',' + c[1] + ',' + c[2] + ',' + clamp01(a).toFixed(3) + ')'; }
  function canvasOf(w, h) {
    var c = root.document.createElement('canvas');
    c.width = Math.max(1, Math.round(w));
    c.height = Math.max(1, Math.round(h));
    return c;
  }

  /** 山体路径：从左下沿山脊线走到右下，再闭合。 */
  function ridgePath(prof, W, H) {
    var p = new Path2D();
    p.moveTo(-4, H + 4);
    for (var i = 0; i < prof.count; i++) p.lineTo(i * prof.step, prof.ys[i]);
    p.lineTo(W + 4, H + 4);
    p.closePath();
    return p;
  }

  /** 把一张图柔化后铺到另一张上：优先用滤镜，不支持时退化为九次偏移叠加。 */
  function drawSoft(ctx, src, radius, alpha) {
    var r, pass, i;
    ctx.save();
    if (blurOK === null) blurOK = typeof ctx.filter === 'string';
    if (blurOK) {
      ctx.globalAlpha = alpha;
      ctx.filter = 'blur(' + radius + 'px)';
      ctx.drawImage(src, 0, 0);
      ctx.filter = 'none';
    } else {
      r = Math.round(radius);
      pass = [[0, 0], [r, 0], [-r, 0], [0, r], [0, -r], [r, r], [-r, r], [r, -r], [-r, -r]];
      ctx.globalAlpha = alpha / pass.length;
      for (i = 0; i < pass.length; i++) ctx.drawImage(src, pass[i][0], pass[i][1]);
    }
    ctx.restore();
  }

  /** 一笔：梭形笔触，起收两端细、中段粗，中心线是带弯的二次曲线。 */
  function brush(ctx, x, y, dx, dy, L, w, color, alpha, bend) {
    var ex = x + dx * L, ey = y + dy * L;
    var cx = x + dx * L * 0.5 - dy * bend, cy = y + dy * L * 0.5 + dx * bend;
    var N = 6, left = [], right = [];
    for (var i = 0; i <= N; i++) {
      var t = i / N, it = 1 - t;
      var px = it * it * x + 2 * it * t * cx + t * t * ex;
      var py = it * it * y + 2 * it * t * cy + t * t * ey;
      var tx = 2 * it * (cx - x) + 2 * t * (ex - cx), ty = 2 * it * (cy - y) + 2 * t * (ey - cy);
      var len = Math.sqrt(tx * tx + ty * ty) || 1, nx = -ty / len, ny = tx / len;
      var hw = w * 0.5 * Math.sin(Math.PI * Math.pow(t, 0.75)) + 0.12;
      left.push(px + nx * hw, py + ny * hw);
      right.push(px - nx * hw, py - ny * hw);
    }
    ctx.fillStyle = rgba(color, alpha);
    ctx.beginPath();
    ctx.moveTo(left[0], left[1]);
    for (i = 2; i < left.length; i += 2) ctx.lineTo(left[i], left[i + 1]);
    for (i = right.length - 2; i >= 0; i -= 2) ctx.lineTo(right[i], right[i + 1]);
    ctx.closePath();
    ctx.fill();
  }

  /** 山体内某一点向下的坡向：轮廓的法线方向，返回单位向量与坡度。 */
  function downslope(prof, x) {
    var slope = (MY.mountains.sampleY(prof, x + 4) - MY.mountains.sampleY(prof, x - 4)) / 8;
    var inv = 1 / Math.sqrt(1 + slope * slope);
    return { x: -slope * inv, y: inv, slope: slope };
  }

  /** 湿度：沿山脊起伏的“干湿”。湿处墨浓，干处墨淡，是“墨分五色”的来源。染色、皴、勾勒都按它来判断。 */
  function wetAt(spec, n, x, W) {
    return 0.2 + 0.8 * smoothstep(0.40, 0.58, noise.fbm(n, (x / W) * 3.1 + spec.offM, 91.7, 2));
  }

  /** 墨色向下淡出的深度：各处不同，染出来的山脚才不会是一条齐线。 */
  function fadeAt(spec, n, x, W, H) {
    return H * lerp(0.10, 0.24, spec.depth) * (0.7 + 0.6 * n((x / W) * 5.3 + spec.offD, 17.3));
  }

  /** 染：逐列沿山脊向下上色，墨随山脊走。矮到接近平地的地方淡到没有，不留生硬的边。 */
  function wash(bctx, spec, prof, n, W, H, params) {
    var flat = H * 0.05, i, x, yTop, fade, aTop, fd, g;
    for (i = 0; i < prof.count - 1; i++) {
      x = i * prof.step;
      yTop = prof.ys[i];
      fade = clamp01((spec.baseY - yTop) / flat);
      if (fade <= 0) continue;
      aTop = spec.inkTop * fade * wetAt(spec, n, x, W);
      if (aTop < 0.004) continue;
      fd = fadeAt(spec, n, x, W, H);
      g = bctx.createLinearGradient(0, yTop, 0, yTop + fd);
      g.addColorStop(0, rgba(spec.color, aTop));
      g.addColorStop(1, rgba(spec.color, aTop * params.inkFloor));
      bctx.fillStyle = g;
      bctx.fillRect(x, yTop - 4, prof.step, H - yTop + 5);
    }
  }

  /** 墨粒：用一张颗粒图从墨色里减掉零星的小团，染出来的面才有墨落在宣纸上的颗粒感。很淡，只是“看得出”，不该抢戏。 */
  function grain() {
    var size = 256, n, c, ctx, img, d, i, j, v;
    if (grainTile) return grainTile;
    n = noise.makeNoise(MY.rng.mulberry32(20261205));
    c = canvasOf(size, size);
    ctx = c.getContext('2d');
    img = ctx.createImageData(size, size);
    d = img.data;
    for (j = 0; j < size; j++) {
      for (i = 0; i < size; i++) {
        v = clamp01((n(i * 0.16, j * 0.16) - 0.54) * 2.8) * (0.5 + 0.5 * n(i * 0.6 + 40, j * 0.6));
        d[(j * size + i) * 4 + 3] = Math.round(255 * v * 0.6);
      }
    }
    ctx.putImageData(img, 0, 0);
    grainTile = c;
    return c;
  }

  function granulate(bctx, W, H, params) {
    if (params.granulate <= 0) return;
    bctx.save();
    bctx.globalCompositeOperation = 'destination-out';
    bctx.globalAlpha = params.granulate;
    bctx.fillStyle = bctx.createPattern(grain(), 'repeat');
    bctx.fillRect(0, 0, W, H);
    bctx.restore();
  }

  /** 皴与擦：笔触先画在两张单独的图层上，柔化边缘后再合成进墨色——
   *  深笔只落在已有墨的地方（所以永远不会越过山体边界），干笔从墨里减掉一点，就是“飞白”。
   *  只画在“湿”的地方：干处的墨本来就少，不该有笔触。 */
  function strokes(bctx, spec, prof, n, W, H, params, random) {
    var depth = spec.depth, tone = clamp01(spec.inkTop / 0.96);
    var ink = canvasOf(W, H), ictx = ink.getContext('2d');
    var dry = canvasOf(W, H), dctx = dry.getContext('2d');
    var clusters = Math.round((W / 90) * params.strokes * (0.4 + depth));
    var sampleY = MY.mountains.sampleY;
    var c, k, s, cx, fd, wet, num, x, y, d, ang, ca, sa, L, w, a, slope, inv, tx, ty, dir, room, segLen, gap, px, py;
    for (c = 0; c < clusters; c++) {
      cx = random() * W;
      if (spec.baseY - sampleY(prof, cx) < H * 0.08) continue;
      fd = fadeAt(spec, n, cx, W, H);
      wet = wetAt(spec, n, cx, W);
      if (wet < 0.45) continue;

      // 披麻皴：一簇簇从山脊往下的短笔，有聚有散
      num = 8 + Math.floor(random() * 12);
      for (k = 0; k < num; k++) {
        x = cx + (random() - 0.5) * lerp(34, 90, depth);
        y = sampleY(prof, x) + 3 + Math.pow(random(), 1.5) * fd * 1.2;
        d = downslope(prof, x);
        ang = (random() - 0.5) * 0.7;
        ca = Math.cos(ang);
        sa = Math.sin(ang);
        L = lerp(30, 110, depth) * (0.5 + random());
        w = lerp(1.8, 5.5, depth) * (0.6 + random() * 0.8);
        a = params.strokeAlpha * (0.35 + random() * 0.5) * tone * wet;
        brush(ictx, x, y, d.x * ca - d.y * sa, d.x * sa + d.y * ca, L, w, spec.color, a, (random() - 0.5) * 22);
      }

      // 贴脊短笔：几乎与山脊平行，墨更重，山头才有石头的质感
      num = 5 + Math.floor(random() * 7);
      for (k = 0; k < num; k++) {
        x = cx + (random() - 0.5) * lerp(40, 100, depth);
        y = sampleY(prof, x) + 2 + random() * fd * 0.25;
        slope = (sampleY(prof, x + 5) - sampleY(prof, x - 5)) / 10;
        inv = 1 / Math.sqrt(1 + slope * slope);
        tx = inv;
        ty = slope * inv;
        ang = (random() - 0.5) * 0.5;
        ca = Math.cos(ang);
        sa = Math.sin(ang);
        dir = random() < 0.5 ? 1 : -1;
        brush(ictx, x, y, dir * (tx * ca - ty * sa), dir * (tx * sa + ty * ca),
          lerp(10, 34, depth) * (0.5 + random()), lerp(1.5, 4.5, depth), spec.color,
          params.strokeAlpha * (0.8 + random() * 0.7) * tone * wet, 0);
      }

      // 干笔：顺着坡向的长痕，断成几节
      num = 2 + Math.floor(random() * 3);
      for (k = 0; k < num; k++) {
        x = cx + (random() - 0.5) * lerp(40, 110, depth);
        room = spec.baseY - sampleY(prof, x);
        if (room < H * 0.12) continue;
        y = sampleY(prof, x) + 6 + Math.pow(random(), 1.6) * Math.min(room, fd) * 0.9;
        d = downslope(prof, x);
        segLen = lerp(30, 80, depth) * (0.6 + random() * 0.8);
        gap = segLen * (0.06 + random() * 0.18);
        w = lerp(2, 5, depth) * (0.6 + random() * 0.8);
        px = x;
        py = y;
        for (s = 0; s < 6; s++) {
          brush(dctx, px, py, d.x, d.y, segLen, w, spec.color, 0.2 + random() * 0.25, (random() - 0.5) * 4);
          px += d.x * (segLen + gap);
          py += d.y * (segLen + gap);
        }
      }
    }

    // 合成：先柔化笔触边缘；深笔叠上去，干笔减下来
    if (blurOK === null) blurOK = typeof bctx.filter === 'string';
    bctx.save();
    if (blurOK) bctx.filter = 'blur(0.8px)';
    bctx.globalCompositeOperation = 'source-atop';
    bctx.drawImage(ink, 0, 0);
    bctx.globalCompositeOperation = 'destination-out';
    bctx.globalAlpha = params.drybrush;
    bctx.drawImage(dry, 0, 0);
    bctx.restore();
  }

  /** 苔点：成簇落在湿处的山脊附近，被山体边界裁掉一半，像是点在山头上的。 */
  function moss(ctx, path, spec, prof, n, W, H, params, random) {
    var depth = spec.depth, tone = clamp01(spec.inkTop / 0.96);
    var count = Math.round(12 * params.moss * depth), c, k, cx, cy, wet, num, r;
    ctx.save();
    ctx.clip(path);
    for (c = 0; c < count; c++) {
      cx = random() * W;
      wet = wetAt(spec, n, cx, W);
      if (wet < 0.6) continue;
      cy = MY.mountains.sampleY(prof, cx) + 2 + Math.pow(random(), 1.5) * H * 0.07 * depth;
      num = 4 + Math.floor(random() * 6);
      for (k = 0; k < num; k++) {
        r = (1.0 + random() * 1.6) * lerp(0.8, 1.6, depth);
        ctx.fillStyle = rgba(spec.color, (0.35 + random() * 0.35) * tone * wet);
        ctx.beginPath();
        ctx.ellipse(cx + (random() + random() - 1) * 12, cy + (random() + random() - 1) * 7, r * 1.25, r * 0.8, random() * 3.14, 0, 6.2832);
        ctx.fill();
      }
    }
    ctx.restore();
  }

  /** 树：成簇长在近处几层的山脊上。太矮的山和太陡的崖不长树，簇与簇之间留出间距。 */
  function trees(ctx, spec, prof, n, W, H, params, random) {
    var depth = spec.depth, size = lerp(20, 58, depth);
    var count = Math.round(26 * params.trees * depth), placed = [], c, k;
    var dark = clamp01(spec.inkTop + 0.2);
    for (c = 0; c < count; c++) {
      var cx = random() * W;
      var ridgeY = MY.mountains.sampleY(prof, cx);
      var slope = Math.abs(MY.mountains.sampleY(prof, cx + 6) - MY.mountains.sampleY(prof, cx - 6)) / 12;
      if (spec.baseY - ridgeY < H * 0.12 || slope > 0.6 || wetAt(spec, n, cx, W) < 0.42) continue;
      var ok = true;
      for (k = 0; k < placed.length; k++) if (Math.abs(placed[k] - cx) < size * 2.4) { ok = false; break; }
      if (!ok) continue;
      placed.push(cx);
      var num = 2 + Math.floor(random() * 4);
      for (k = 0; k < num; k++) {
        var x = cx + (k - (num - 1) / 2) * size * 0.36 + (random() - 0.5) * 3;
        var y = MY.mountains.sampleY(prof, x) + 1;
        var h = size * (0.6 + random() * 0.7);
        var alpha = (0.78 + random() * 0.2) * dark;
        if (random() < 0.45) pine(ctx, x, y, h, spec.color, alpha, random);
        else leafTree(ctx, x, y, h, spec.color, alpha, random);
      }
    }
  }

  /** 点叶树：细而略弯的干，伸出几根分枝；树冠由许多小墨点攒成，轮廓才不规整。 */
  function leafTree(ctx, x, y, h, color, alpha, random) {
    var lean = (random() - 0.5) * h * 0.3, r = h * 0.24, squash = 0.6 + random() * 0.5;
    var i, t, a, d, rr;
    ctx.lineCap = 'round';
    ctx.strokeStyle = rgba(color, alpha * 0.95);
    ctx.lineWidth = Math.max(0.8, h * 0.03);
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.quadraticCurveTo(x + lean * 0.2, y - h * 0.4, x + lean * 0.6, y - h * 0.72);
    ctx.stroke();
    ctx.lineWidth = Math.max(0.6, h * 0.018);
    for (i = 0; i < 3; i++) {
      t = 0.45 + i * 0.12;
      a = -Math.PI / 2 + (random() - 0.5) * 2.2;
      d = r * (0.8 + random() * 0.5);
      ctx.beginPath();
      ctx.moveTo(x + lean * 0.6 * (t / 0.72), y - h * t);
      ctx.lineTo(x + lean * 0.6 + Math.cos(a) * d, y - h * 0.78 + Math.sin(a) * d);
      ctx.stroke();
    }
    ctx.fillStyle = rgba(color, alpha * (0.85 + random() * 0.15));
    var dots = 12 + Math.floor(random() * 8);
    for (i = 0; i < dots; i++) {
      a = random() * 6.2832;
      d = Math.sqrt(random()) * r;
      rr = r * (0.16 + random() * 0.16);
      ctx.beginPath();
      ctx.ellipse(x + lean * 0.6 + Math.cos(a) * d * 1.1, y - h * 0.8 + Math.sin(a) * d * squash,
        rr, rr * (0.7 + random() * 0.5), random() * 3, 0, 6.2832);
      ctx.fill();
    }
  }

  /** 松：一根略弯的干，四五层左右交错、扁平的针叶垫。 */
  function pine(ctx, x, y, h, color, alpha, random) {
    var lean = (random() - 0.5) * h * 0.16, tiers = 4 + Math.floor(random() * 2), i, t, bx, by, len, side;
    ctx.lineCap = 'round';
    ctx.strokeStyle = rgba(color, alpha);
    ctx.lineWidth = Math.max(0.9, h * 0.04);
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.quadraticCurveTo(x + lean * 0.5, y - h * 0.5, x + lean, y - h * 0.95);
    ctx.stroke();
    ctx.fillStyle = rgba(color, alpha);
    for (i = 0; i < tiers; i++) {
      t = 0.3 + (i / tiers) * 0.66;
      bx = x + lean * t;
      by = y - h * t;
      len = h * (0.40 - i * 0.045) * (0.8 + random() * 0.4);
      side = i % 2 ? 1 : -1;
      ctx.beginPath();
      ctx.ellipse(bx + side * len * 0.55, by - len * 0.1, len * 0.55, len * 0.16, side * 0.12, 0, 6.2832);
      ctx.fill();
      ctx.beginPath();
      ctx.ellipse(bx - side * len * 0.3, by - len * 0.05, len * 0.3, len * 0.13, -side * 0.12, 0, 6.2832);
      ctx.fill();
    }
  }

  /** 勾勒：沿山脊一笔一笔地写，每笔两头细中间粗。只勾“湿”的地方，干湿的判断与染色是同一套，
   *  不会出现身体已经淡没了、线还留着的情形；矮到接近平地的地方不勾。 */
  function outline(ctx, spec, prof, n, params, random, W) {
    var total = (prof.count - 1) * prof.step;
    var strength = smoothstep(0, 0.45, spec.depth);
    var step = prof.step, i = 0;
    if (strength <= 0) return;
    while (i < prof.count - 2) {
      var end = Math.min(i + 6 + Math.floor(random() * 10), prof.count - 1);
      var x = i * step, u = x / total;
      var lift = clamp01((spec.baseY - prof.ys[i]) / (spec.amp * 0.18));
      var wet = wetAt(spec, n, x, W);
      if (lift > 0 && wet > 0.5) {
        var x0 = x, y0 = prof.ys[i], x1 = end * step, y1 = prof.ys[end];
        var dx = x1 - x0, dy = y1 - y0, L = Math.sqrt(dx * dx + dy * dy) || 1;
        var w = (0.8 + params.ridgeWidth * spec.depth) * (0.3 + 0.9 * wet) * (0.6 + 0.8 * n(spec.offX + u * 11, 3.3));
        var a = spec.inkTop * params.ridgeAlpha * strength * lift * (0.45 + 0.7 * (wet - 0.5) * 2);
        brush(ctx, x0, y0, dx / L, dy / L, L, w, spec.color, a, 0);
      }
      i = end;
    }
  }

  /** 画出一层山：染 → 墨粒 → 皴擦 → 墨晕 → 点苔、种树 → 勾勒。 */
  function paint(spec, prof, n, W, H, params, random) {
    var canvas = canvasOf(W, H), ctx = canvas.getContext('2d');
    var path = ridgePath(prof, W, H);
    var body = canvasOf(W, H), bctx = body.getContext('2d');
    var textured = spec.depth >= params.textureFrom;
    // 先裁到山脊路径再染色：裁剪边缘自带抗锯齿，逐列拼出来的山脊就不会是一级级台阶
    bctx.save();
    bctx.clip(path);
    wash(bctx, spec, prof, n, W, H, params);
    granulate(bctx, W, H, params);
    if (textured) strokes(bctx, spec, prof, n, W, H, params, random);
    bctx.restore();
    var soft = lerp(1, 0.3, spec.depth);
    drawSoft(ctx, body, lerp(params.bloomRadius * 1.6, params.bloomRadius, spec.depth), params.bloom * soft);
    ctx.drawImage(body, 0, 0);
    if (textured) {
      moss(ctx, path, spec, prof, n, W, H, params, random);
      trees(ctx, spec, prof, n, W, H, params, random);
    }
    outline(ctx, spec, prof, n, params, random, W);
    return canvas;
  }

  MY.brushwork = { paint: paint };
})(typeof self !== 'undefined' ? self : this);
