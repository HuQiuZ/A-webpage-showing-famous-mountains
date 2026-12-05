/* 墨印 · devtools.js
 * 开发期工具：参数扫描对比图、确定性自测、绘制耗时基准。
 * 只在带特定查询参数时启用（?sweep=style|seed、?selftest=1、?bench=1），正常访问不执行。 */
(function (root) {
  'use strict';
  var MY = (root.MY = root.MY || {});

  var FULL_W = 1920, FULL_H = 1080;
  var NAMES = ['云鹤', '松雪', '听泉', '山月', '汀兰', '墨印'];

  function canvasOf(w, h) {
    var c = root.document.createElement('canvas');
    c.width = Math.max(1, Math.round(w));
    c.height = Math.max(1, Math.round(h));
    return c;
  }

  function styleCells() {
    var p = MY.scene.presets;
    return [
      { label: 'S1 ' + p.A.label, seed: NAMES[0], params: p.A },
      { label: 'S2 ' + p.B.label, seed: NAMES[0], params: p.B },
      { label: 'S3 ' + p.C.label, seed: NAMES[0], params: p.C },
      { label: 'S4 无皴无苔', seed: NAMES[0], params: { strokes: 0, moss: 0 } },
      { label: 'S5 无墨晕', seed: NAMES[0], params: { bloom: 0 } },
      { label: 'S6 六层', seed: NAMES[0], params: { layers: 6, inkFar: 0.16 } }
    ];
  }

  function seedCells() {
    return NAMES.map(function (name) { return { label: '名字「' + name + '」', seed: name, params: {} }; });
  }

  MY.devtools = {
    cellsFor: function (kind) { return kind === 'seed' ? seedCells() : styleCells(); },

    /** 把若干全尺寸场景缩小后拼成一张对比图，画到 host 上，返回图的大小。 */
    sweep: function (host, cells, cols, availW) {
      var pad = 12, gap = 12, labelH = 24;
      var cellW = Math.floor((availW - pad * 2 - gap * (cols - 1)) / cols);
      var cellH = Math.round(cellW * FULL_H / FULL_W);
      var rows = Math.ceil(cells.length / cols);
      var W = pad * 2 + cols * cellW + gap * (cols - 1);
      var H = pad * 2 + rows * (cellH + labelH) + gap * (rows - 1);
      host.width = W;
      host.height = H;
      var ctx = host.getContext('2d');
      ctx.fillStyle = '#2b2a27';
      ctx.fillRect(0, 0, W, H);
      ctx.font = '14px system-ui, sans-serif';
      cells.forEach(function (cell, i) {
        var x = pad + (i % cols) * (cellW + gap), y = pad + Math.floor(i / cols) * (cellH + labelH + gap);
        var scene = MY.scene.create({ width: FULL_W, height: FULL_H, seedName: cell.seed, params: cell.params, layerScale: 1 });
        ctx.save();
        ctx.beginPath();
        ctx.rect(x, y, cellW, cellH);
        ctx.clip();
        ctx.translate(x, y);
        ctx.scale(cellW / FULL_W, cellH / FULL_H);
        MY.scene.draw(ctx, scene, { reveal: 1, time: 4, windX: 0, instant: true });
        ctx.restore();
        ctx.fillStyle = '#ece7db';
        ctx.fillText(cell.label, x, y + cellH + 17);
      });
      return { width: W, height: H, cellW: cellW, cellH: cellH };
    },

    /** 确定性自测：同名两次渲染应逐像素一致，异名应有明显差异。 */
    selftest: function (nameA, nameB) {
      var W = 960, H = 540;
      function render(name) {
        var scene = MY.scene.create({ width: W, height: H, seedName: name, layerScale: 1 });
        var c = canvasOf(W, H), x = c.getContext('2d');
        MY.scene.draw(x, scene, { reveal: 1, time: 4, windX: 0, instant: true });
        return x.getImageData(0, 0, W, H).data;
      }
      function compare(a, b) {
        var notable = 0, any = 0, max = 0, i, d;
        for (i = 0; i < a.length; i += 4) {
          d = Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2]);
          if (d > 0) any++;
          if (d > max) max = d;
          if (d > 24) notable++;
        }
        return { notableRatio: +(notable / (a.length / 4)).toFixed(4), anyMismatch: any, maxDiff: max };
      }
      var a1 = render(nameA), a2 = render(nameA), b = render(nameB);
      var same = compare(a1, a2), diff = compare(a1, b);
      return {
        size: [W, H],
        sameName: same,
        diffName: diff,
        // 显卡做抗锯齿与渐变时有舍入抖动：同名两次渲染允许极少数像素相差几级，算法层逐点相同由 Node 测试保证
        pass: same.anyMismatch <= 10 && same.maxDiff <= 4 && diff.notableRatio > 0.15
      };
    },

    /** 基准：同步画若干帧，量脚本侧每帧耗时。不含浏览器合成与显示的时间。 */
    bench: function (host, scene, frames) {
      var ctx = host.getContext('2d'), times = [], i, t0;
      for (i = 0; i < frames; i++) {
        t0 = performance.now();
        MY.scene.draw(ctx, scene, { reveal: 1, time: i / 30, windX: i * 3 });
        times.push(performance.now() - t0);
      }
      times.sort(function (a, b) { return a - b; });
      var sum = times.reduce(function (a, b) { return a + b; }, 0);
      return {
        frames: frames,
        avgMs: +(sum / frames).toFixed(2),
        medianMs: +times[Math.floor(frames / 2)].toFixed(2),
        maxMs: +times[frames - 1].toFixed(2)
      };
    }
  };
})(typeof self !== 'undefined' ? self : this);
