/* 墨印 · paper.js
 * 宣纸：米白底色 + 细颗粒 + 纤维。只在生成时画一次，之后作为底图直接铺。 */
(function (root) {
  'use strict';
  var MY = (root.MY = root.MY || {});

  var RGB = [243, 238, 226];

  function canvasOf(w, h) {
    var c = root.document.createElement('canvas');
    c.width = Math.max(1, Math.round(w));
    c.height = Math.max(1, Math.round(h));
    return c;
  }

  MY.paper = {
    rgb: RGB,
    css: 'rgb(' + RGB.join(',') + ')',
    create: function (w, h, random) {
      var canvas = canvasOf(w, h), ctx = canvas.getContext('2d'), i;

      ctx.fillStyle = this.css;
      ctx.fillRect(0, 0, w, h);

      // 颗粒：一小块噪声图反复平铺，对比度很低，只在近处才看得出纸的肌理
      var tile = canvasOf(96, 96), tctx = tile.getContext('2d');
      var img = tctx.createImageData(96, 96), d = img.data;
      for (i = 0; i < d.length; i += 4) {
        var v = 240 + Math.floor((random() + random()) * 0.5 * 15);
        d[i] = v; d[i + 1] = v; d[i + 2] = v; d[i + 3] = 255;
      }
      tctx.putImageData(img, 0, 0);
      ctx.save();
      ctx.globalCompositeOperation = 'multiply';
      ctx.fillStyle = ctx.createPattern(tile, 'repeat');
      ctx.fillRect(0, 0, w, h);
      ctx.restore();

      // 纤维：极淡的短细线，长短方向都随机
      var count = Math.round((w * h) / 9000);
      ctx.save();
      ctx.lineCap = 'round';
      for (i = 0; i < count; i++) {
        var x = random() * w, y = random() * h, len = 8 + random() * 24, ang = random() * Math.PI;
        ctx.strokeStyle = 'rgba(150,135,110,' + (0.03 + random() * 0.04).toFixed(3) + ')';
        ctx.lineWidth = 0.6 + random() * 0.6;
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.quadraticCurveTo(x + Math.cos(ang) * len * 0.5 + (random() - 0.5) * 4, y + Math.sin(ang) * len * 0.5 + (random() - 0.5) * 4, x + Math.cos(ang) * len, y + Math.sin(ang) * len);
        ctx.stroke();
      }
      ctx.restore();
      return canvas;
    }
  };
})(typeof self !== 'undefined' ? self : this);
