/*!
 * 条码工坊 · 渲染核心
 * 同一份几何计算同时服务于：画布预览、PNG/JPEG/GIF 导出、SVG 导出、PDF 导出。
 */
(function (global) {
  'use strict';

  var QUIET_MODULES = 10; // 条码左右静区（模块数）
  var measureCtx = null;

  /** 测量文字宽度，供版面把批注 / 条码号一起算进画布宽度 */
  function textWidth(text, fontPx, family) {
    if (!text) return 0;
    try {
      if (!measureCtx) measureCtx = document.createElement('canvas').getContext('2d');
      measureCtx.font = '500 ' + fontPx + 'px ' + family;
      return measureCtx.measureText(String(text)).width;
    } catch (e) {
      return 0;
    }
  }

  function esc(s) {
    return String(s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  /** 合并连续的 '1'，返回 [{x, w}]（单位：模块） */
  function barRuns(bits) {
    var runs = [];
    var i = 0;
    while (i < bits.length) {
      if (bits.charAt(i) === '1') {
        var start = i;
        while (i < bits.length && bits.charAt(i) === '1') i++;
        runs.push({ x: start, w: i - start });
      } else {
        i++;
      }
    }
    return runs;
  }

  /**
   * 计算整体版面（单位：像素）
   * 尺寸语义与参考站点一致：scale 为 300 DPI 下的模块像素宽度，
   * thickness 与 scale 相乘得到条码高度，dpi 只做等比缩放，打印尺寸不变。
   */
  function layout(model, dpi) {
    var k = dpi / 300;
    var ppm = Math.max(1, Math.round(model.scale * k));
    var fontPx = Math.max(6, Math.round(model.fontSize * k));
    var marginPx = Math.max(0, Math.round(model.margin * dpi / 25.4));
    var codeW;
    var barH;
    var quietPx;
    var innerW;

    if (model.matrix) {
      // 二维条码：高度由矩阵行列数决定，静区取 2 个模块
      codeW = model.matrix.cols * ppm;
      barH = model.matrix.rows * ppm;
      quietPx = 2 * ppm;
      innerW = codeW + quietPx * 2;
    } else {
      codeW = model.bits.length * ppm;
      barH = Math.max(4, Math.round(model.thickness * model.scale * k));
      quietPx = QUIET_MODULES * ppm;
      innerW = codeW + quietPx * 2;
    }

    var topLines = [];
    var topH = 0;
    (model.topTexts || []).forEach(function (t) {
      if (!t || !t.text) return;
      var size = Math.max(6, Math.round(t.size * k));
      var lh = Math.round(size * 1.4);
      topH += lh;
      topLines.push({
        text: t.text,
        size: size,
        lh: lh,
        align: t.align || 'center',
        offset: t.offset || 0,
        family: t.family || model.fontFamily
      });
    });

    var labelH = model.showText ? Math.round(fontPx * 1.45) : 0;

    // 文字可能比条码本身宽（二维条码尤其常见），画布按最宽的内容展开
    var contentW = innerW;
    if (model.showText) {
      contentW = Math.max(contentW, Math.ceil(textWidth(model.text, fontPx, model.fontFamily)));
    }
    topLines.forEach(function (line) {
      contentW = Math.max(contentW, Math.ceil(textWidth(line.text, line.size, line.family)));
    });

    var width = contentW + marginPx * 2;
    var height = marginPx * 2 + topH + barH + labelH;

    return {
      dpi: dpi,
      ppm: ppm,
      barH: barH,
      fontPx: fontPx,
      margin: marginPx,
      quiet: quietPx,
      codeW: codeW,
      innerW: innerW,
      contentW: contentW,
      topH: topH,
      topLines: topLines,
      labelH: labelH,
      width: width,
      height: height,
      barX: marginPx + (contentW - innerW) / 2 + quietPx,
      barY: marginPx + topH + (model.labelPos === 'top' ? labelH : 0)
    };
  }

  function alignX(L, align, offset) {
    var left = L.margin;
    var center = L.margin + L.contentW / 2;
    var right = L.margin + L.contentW;
    var x = align === 'left' ? left : align === 'right' ? right : center;
    return x + (offset / 100) * (L.contentW / 2);
  }

  function paint(ctx, model, L) {
    var barTop = L.barY;
    var barX = L.barX;

    ctx.fillStyle = model.bgColor;
    ctx.fillRect(0, 0, L.width, L.height);

    // 顶部批注
    var lineY = L.margin;
    L.topLines.forEach(function (line) {
      ctx.font = '500 ' + line.size + 'px ' + line.family;
      ctx.fillStyle = model.lineColor;
      ctx.textAlign = line.align;
      ctx.textBaseline = 'alphabetic';
      ctx.fillText(line.text, alignX(L, line.align, line.offset), lineY + line.lh * 0.78);
      lineY += line.lh;
    });

    // 条码号
    if (model.showText) {
      ctx.font = '500 ' + L.fontPx + 'px ' + model.fontFamily;
      ctx.fillStyle = model.lineColor;
      ctx.textAlign = model.fontAlign;
      ctx.textBaseline = 'alphabetic';
      var x = alignX(L, model.fontAlign, 0);
      var y = model.labelPos === 'top'
        ? L.margin + L.topH + L.labelH * 0.8
        : barTop + L.barH + L.labelH * 0.82;
      ctx.fillText(model.text, x, y);
    }

    // 条 / 模块
    ctx.fillStyle = model.lineColor;
    if (model.matrix) {
      var m = model.matrix;
      for (var y = 0; y < m.rows; y++) {
        var runStart = -1;
        for (var x = 0; x <= m.cols; x++) {
          var on = x < m.cols && m.bits.charAt(y * m.cols + x) === '1';
          if (on && runStart < 0) runStart = x;
          if (!on && runStart >= 0) {
            ctx.fillRect(barX + runStart * L.ppm, barTop + y * L.ppm,
              (x - runStart) * L.ppm, L.ppm);
            runStart = -1;
          }
        }
      }
    } else {
      barRuns(model.bits).forEach(function (run) {
        ctx.fillRect(barX + run.x * L.ppm, barTop, run.w * L.ppm, L.barH);
      });
    }

    // ITF-14 保护框（粗边框，外缘距条码区一个 ring）
    if (model.bearer) {
      var ring = Math.max(2, Math.round(L.ppm * 2));
      ctx.strokeStyle = model.lineColor;
      ctx.lineWidth = ring;
      ctx.strokeRect(barX - ring / 2, barTop - ring / 2,
        L.codeW + ring, L.barH + ring);
    }
  }

  /** 把条码画到 canvas 上；返回版面信息 */
  function render(canvas, model, dpi, pixelRatio) {
    var pr = pixelRatio || 1;
    var L = layout(model, dpi);

    var src = document.createElement('canvas');
    src.width = Math.max(1, Math.round(L.width * pr));
    src.height = Math.max(1, Math.round(L.height * pr));
    var sctx = src.getContext('2d');
    sctx.setTransform(pr, 0, 0, pr, 0, 0);
    paint(sctx, model, L);

    var rot = model.rotation || 0;
    var outW = rot % 180 === 0 ? L.width : L.height;
    var outH = rot % 180 === 0 ? L.height : L.width;

    canvas.width = Math.max(1, Math.round(outW * pr));
    canvas.height = Math.max(1, Math.round(outH * pr));
    canvas.style.width = outW + 'px';
    canvas.style.height = outH + 'px';

    var ctx = canvas.getContext('2d');
    ctx.setTransform(pr, 0, 0, pr, 0, 0);
    if (!rot) {
      ctx.drawImage(src, 0, 0, L.width, L.height);
    } else {
      ctx.translate(outW / 2, outH / 2);
      ctx.rotate(rot * Math.PI / 180);
      ctx.drawImage(src, -L.width / 2, -L.height / 2, L.width, L.height);
    }
    L.outW = outW;
    L.outH = outH;
    return L;
  }

  /** 预览：挑一个能让条码塞进容器的整数模块宽度（不小于 2px，再小就等比缩放） */
  function fitDpi(model, maxW, maxH) {
    var rot = model.rotation || 0;
    for (var ppm = 14; ppm >= 2; ppm--) {
      var dpi = (ppm * 300) / model.scale;
      var L = layout(model, dpi);
      var w = rot % 180 === 0 ? L.width : L.height;
      var h = rot % 180 === 0 ? L.height : L.width;
      if (w <= maxW && h <= maxH) return dpi;
    }
    return (2 * 300) / model.scale;
  }

  /* ---------------- SVG ---------------- */

  function toSvg(model, dpi) {
    var L = layout(model, dpi);
    var barX = L.barX;
    var rot = model.rotation || 0;
    var outW = rot % 180 === 0 ? L.width : L.height;
    var outH = rot % 180 === 0 ? L.height : L.width;
    var parts = [];

    parts.push('<?xml version="1.0" encoding="UTF-8"?>');
    parts.push('<svg xmlns="http://www.w3.org/2000/svg" width="' + outW + '" height="' + outH +
      '" viewBox="0 0 ' + outW + ' ' + outH + '">');
    parts.push('<rect width="' + outW + '" height="' + outH + '" fill="' + esc(model.bgColor) + '"/>');

    var transform = '';
    if (rot) {
      transform = ' transform="translate(' + (outW / 2) + ' ' + (outH / 2) + ') rotate(' + rot +
        ') translate(' + (-L.width / 2) + ' ' + (-L.height / 2) + ')"';
    }
    parts.push('<g' + transform + '>');

    // 顶部署名
    var lineY = L.margin;
    L.topLines.forEach(function (line) {
      var anchor = line.align === 'left' ? 'start' : line.align === 'right' ? 'end' : 'middle';
      parts.push('<text x="' + alignX(L, line.align, line.offset).toFixed(2) + '" y="' +
        (lineY + line.lh * 0.78).toFixed(2) + '" fill="' + esc(model.lineColor) +
        '" font-family="' + esc(line.family) + '" font-size="' + line.size +
        '" font-weight="500" text-anchor="' + anchor + '">' + esc(line.text) + '</text>');
      lineY += line.lh;
    });

    if (model.showText) {
      var anchor = model.fontAlign === 'left' ? 'start' : model.fontAlign === 'right' ? 'end' : 'middle';
      var y = model.labelPos === 'top'
        ? L.margin + L.topH + L.labelH * 0.8
        : L.barY + L.barH + L.labelH * 0.82;
      parts.push('<text x="' + alignX(L, model.fontAlign, 0).toFixed(2) + '" y="' + y.toFixed(2) +
        '" fill="' + esc(model.lineColor) + '" font-family="' + esc(model.fontFamily) +
        '" font-size="' + L.fontPx + '" font-weight="500" text-anchor="' + anchor + '">' +
        esc(model.text) + '</text>');
    }

    var rects = [];
    if (model.matrix) {
      var mt = model.matrix;
      for (var my = 0; my < mt.rows; my++) {
        var runStart = -1;
        for (var mx = 0; mx <= mt.cols; mx++) {
          var on = mx < mt.cols && mt.bits.charAt(my * mt.cols + mx) === '1';
          if (on && runStart < 0) runStart = mx;
          if (!on && runStart >= 0) {
            rects.push('<rect x="' + (barX + runStart * L.ppm) + '" y="' + (L.barY + my * L.ppm) +
              '" width="' + ((mx - runStart) * L.ppm) + '" height="' + L.ppm + '"/>');
            runStart = -1;
          }
        }
      }
    } else {
      barRuns(model.bits).forEach(function (run) {
        rects.push('<rect x="' + (barX + run.x * L.ppm) + '" y="' + L.barY +
          '" width="' + (run.w * L.ppm) + '" height="' + L.barH + '"/>');
      });
    }
    if (rects.length) {
      parts.push('<g fill="' + esc(model.lineColor) + '">' + rects.join('') + '</g>');
    }

    if (model.bearer) {
      var ring = Math.max(2, Math.round(L.ppm * 2));
      parts.push('<rect x="' + (barX - ring / 2) + '" y="' + (L.barY - ring / 2) +
        '" width="' + (L.codeW + ring) + '" height="' + (L.barH + ring) +
        '" fill="none" stroke="' + esc(model.lineColor) + '" stroke-width="' + ring + '"/>');
    }

    parts.push('</g></svg>');
    return parts.join('');
  }

  global.BarcodeRender = {
    layout: layout,
    render: render,
    fitDpi: fitDpi,
    toSvg: toSvg,
    barRuns: barRuns,
    esc: esc
  };
})(typeof window !== 'undefined' ? window : this);
