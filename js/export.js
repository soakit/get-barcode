/*!
 * 条码工坊 · 导出
 * PNG / JPEG / SVG / PDF / GIF 全部在浏览器本地生成，不上传任何数据。
 */
(function (global) {
  'use strict';

  /* ---------------- 基础 ---------------- */

  function downloadBlob(name, blob) {
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url;
    a.download = name;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(function () { URL.revokeObjectURL(url); }, 4000);
  }

  function safeName(text) {
    var t = String(text || 'barcode').replace(/[\\/:*?"<>|\s]+/g, '-').slice(0, 40);
    return t || 'barcode';
  }

  function offscreen(model, dpi) {
    var canvas = document.createElement('canvas');
    var L = global.BarcodeRender.render(canvas, model, dpi, 1);
    return { canvas: canvas, layout: L };
  }

  /* ---------------- GIF（双色 LZW） ---------------- */

  function lzwEncode(indexes, minCodeSize) {
    var clear = 1 << minCodeSize;
    var eoi = clear + 1;
    var codeSize = minCodeSize + 1;
    var maxCode = (1 << codeSize) - 1;
    var nextCode = eoi + 1;
    var dict = new Map();
    var out = [];
    var bitBuf = 0;
    var bitLen = 0;

    function writeBits(code) {
      bitBuf |= code << bitLen;
      bitLen += codeSize;
      while (bitLen >= 8) {
        out.push(bitBuf & 0xff);
        bitBuf >>= 8;
        bitLen -= 8;
      }
    }

    // 先写码字，再判断是否需要加宽；顺序与主流 GIF 编码器一致
    function emit(code) {
      writeBits(code);
      if (nextCode > maxCode && codeSize < 12) {
        codeSize++;
        maxCode = (1 << codeSize) - 1;
      }
    }

    function resetTable() {
      dict.clear();
      nextCode = eoi + 1;
      codeSize = minCodeSize + 1;
      maxCode = (1 << codeSize) - 1;
    }

    emit(clear);
    var prefix = indexes[0];
    for (var i = 1; i < indexes.length; i++) {
      var k = indexes[i];
      var key = prefix * 256 + k;
      if (dict.has(key)) {
        prefix = dict.get(key);
        continue;
      }
      emit(prefix);
      if (nextCode < 4096) {
        dict.set(key, nextCode++);
      } else {
        writeBits(clear); // 清除码用当前码长写出，随后复位
        resetTable();
      }
      prefix = k;
    }
    emit(prefix);
    emit(eoi);
    if (bitLen > 0) out.push(bitBuf & 0xff);
    return out;
  }

  /** 只支持 2 色调色板，足够条码使用 */
  function encodeGif(width, height, indexes, palette) {
    var bytes = [];
    function push() {
      for (var i = 0; i < arguments.length; i++) bytes.push(arguments[i] & 0xff);
    }
    function pushShort(v) { push(v & 0xff, (v >> 8) & 0xff); }

    'GIF89a'.split('').forEach(function (c) { push(c.charCodeAt(0)); });
    pushShort(width);
    pushShort(height);
    push(0x80); // 全局色表，2 色
    push(0);    // 背景索引
    push(0);    // 像素宽高比
    for (var p = 0; p < 2; p++) {
      var c = palette[p] || [0, 0, 0];
      push(c[0], c[1], c[2]);
    }
    push(0x2c); // 图像描述符
    pushShort(0);
    pushShort(0);
    pushShort(width);
    pushShort(height);
    push(0);

    var minCodeSize = 2;
    push(minCodeSize);
    var data = lzwEncode(indexes, minCodeSize);
    for (var i = 0; i < data.length; i += 255) {
      var chunk = data.slice(i, i + 255);
      push(chunk.length);
      for (var j = 0; j < chunk.length; j++) push(chunk[j]);
    }
    push(0);
    push(0x3b);
    return new Uint8Array(bytes);
  }

  function gifFromCanvas(canvas, fg, bg) {
    var ctx = canvas.getContext('2d');
    var w = canvas.width;
    var h = canvas.height;
    var data = ctx.getImageData(0, 0, w, h).data;
    var indexes = new Uint8Array(w * h);
    var fgRgb = hexToRgb(fg);
    var bgRgb = hexToRgb(bg);
    for (var i = 0, p = 0; i < data.length; i += 4, p++) {
      var dr = data[i] - fgRgb[0], dg = data[i + 1] - fgRgb[1], db = data[i + 2] - fgRgb[2];
      var er = data[i] - bgRgb[0], eg = data[i + 1] - bgRgb[1], eb = data[i + 2] - bgRgb[2];
      indexes[p] = (dr * dr + dg * dg + db * db) <= (er * er + eg * eg + eb * eb) ? 1 : 0;
    }
    return encodeGif(w, h, indexes, [bgRgb, fgRgb]);
  }

  function hexToRgb(hex) {
    var h = String(hex).replace('#', '');
    if (h.length === 3) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
    var n = parseInt(h, 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  }

  /* ---------------- PDF ---------------- */

  function adler32(bytes) {
    var a = 1, b = 0;
    for (var i = 0; i < bytes.length; i++) {
      a = (a + bytes[i]) % 65521;
      b = (b + a) % 65521;
    }
    return ((b << 16) | a) >>> 0;
  }

  /** 不支持压缩时的兜底：zlib stored 块 */
  function zlibStore(bytes) {
    var out = [0x78, 0x01];
    var i = 0;
    while (i < bytes.length) {
      var len = Math.min(65535, bytes.length - i);
      out.push(i + len >= bytes.length ? 1 : 0);
      out.push(len & 0xff, (len >> 8) & 0xff, (~len) & 0xff, ((~len) >> 8) & 0xff);
      for (var j = 0; j < len; j++) out.push(bytes[i + j]);
      i += len;
    }
    if (!bytes.length) out.push(1, 0, 0, 0xff, 0xff);
    var ad = adler32(bytes);
    out.push((ad >>> 24) & 0xff, (ad >>> 16) & 0xff, (ad >>> 8) & 0xff, ad & 0xff);
    return new Uint8Array(out);
  }

  function deflateBytes(bytes) {
    if (typeof CompressionStream === 'undefined') return Promise.resolve(zlibStore(bytes));
    try {
      var stream = new Blob([bytes]).stream().pipeThrough(new CompressionStream('deflate'));
      return new Response(stream).arrayBuffer().then(function (buf) {
        return new Uint8Array(buf);
      }).catch(function () { return zlibStore(bytes); });
    } catch (e) {
      return Promise.resolve(zlibStore(bytes));
    }
  }

  function strBytes(s) {
    var out = new Uint8Array(s.length);
    for (var i = 0; i < s.length; i++) out[i] = s.charCodeAt(i) & 0xff;
    return out;
  }

  function buildPdf(canvas, dpi) {
    var ctx = canvas.getContext('2d');
    var w = canvas.width;
    var h = canvas.height;
    var rgba = ctx.getImageData(0, 0, w, h).data;
    var rgb = new Uint8Array(w * h * 3);
    for (var i = 0, j = 0; i < rgba.length; i += 4) {
      rgb[j++] = rgba[i];
      rgb[j++] = rgba[i + 1];
      rgb[j++] = rgba[i + 2];
    }

    return deflateBytes(rgb).then(function (compressed) {
      var wPt = (w / dpi * 72).toFixed(2);
      var hPt = (h / dpi * 72).toFixed(2);
      var content = 'q ' + wPt + ' 0 0 -' + hPt + ' 0 ' + hPt + ' cm /Im0 Do Q\n';

      var objects = [
        '<< /Type /Catalog /Pages 2 0 R >>',
        '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
        '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ' + wPt + ' ' + hPt +
          '] /Resources << /XObject << /Im0 5 0 R >> >> /Contents 4 0 R >>',
        null,
        null
      ];

      var chunks = [];
      var length = 0;
      function write(data) {
        var b = typeof data === 'string' ? strBytes(data) : data;
        chunks.push(b);
        length += b.length;
      }

      write('%PDF-1.4\n%\xE2\xE3\xCF\xD3\n');
      var offsets = [];
      for (var k = 0; k < objects.length; k++) {
        offsets[k] = length;
        if (k === 3) {
          var cBytes = strBytes(content);
          write((k + 1) + ' 0 obj\n<< /Length ' + cBytes.length + ' >>\nstream\n');
          write(cBytes);
          write('endstream\nendobj\n');
        } else if (k === 4) {
          write((k + 1) + ' 0 obj\n<< /Type /XObject /Subtype /Image /Width ' + w +
            ' /Height ' + h + ' /ColorSpace /DeviceRGB /BitsPerComponent 8' +
            ' /Filter /FlateDecode /Length ' + compressed.length + ' >>\nstream\n');
          write(compressed);
          write('\nendstream\nendobj\n');
        } else {
          write((k + 1) + ' 0 obj\n' + objects[k] + '\nendobj\n');
        }
      }

      var xrefPos = length;
      var xref = 'xref\n0 ' + (objects.length + 1) + '\n0000000000 65535 f \n';
      for (k = 0; k < objects.length; k++) {
        xref += ('0000000000' + offsets[k]).slice(-10) + ' 00000 n \n';
      }
      write(xref);
      write('trailer\n<< /Size ' + (objects.length + 1) + ' /Root 1 0 R >>\nstartxref\n' +
        xrefPos + '\n%%EOF\n');

      var out = new Uint8Array(length);
      var pos = 0;
      for (k = 0; k < chunks.length; k++) {
        out.set(chunks[k], pos);
        pos += chunks[k].length;
      }
      return new Blob([out], { type: 'application/pdf' });
    });
  }

  /* ---------------- 对外接口 ---------------- */

  function exportPdf(model, dpi) {
    var useDpi = Math.max(dpi, 300);
    var rendered = offscreen(model, useDpi);
    return buildPdf(rendered.canvas, useDpi);
  }

  function exportGif(model, dpi) {
    var rendered = offscreen(model, dpi);
    var bytes = gifFromCanvas(rendered.canvas, model.lineColor, model.bgColor);
    return new Blob([bytes], { type: 'image/gif' });
  }

  function exportSvg(model, dpi) {
    var svg = global.BarcodeRender.toSvg(model, dpi);
    return new Blob([svg], { type: 'image/svg+xml;charset=utf-8' });
  }

  function exportRaster(model, dpi, format) {
    var rendered = offscreen(model, dpi);
    var mime = format === 'JPEG' ? 'image/jpeg' : 'image/png';
    var dataUrl = rendered.canvas.toDataURL(mime, format === 'JPEG' ? 0.95 : undefined);
    var bin = atob(dataUrl.split(',')[1]);
    var arr = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
    var ext = format === 'JPEG' ? 'jpg' : 'png';
    return { blob: new Blob([arr], { type: mime }), ext: ext };
  }

  function download(format, model, dpi, name) {
    var base = safeName(name);
    if (format === 'SVG') {
      downloadBlob(base + '.svg', exportSvg(model, dpi));
      return Promise.resolve();
    }
    if (format === 'PDF') {
      return exportPdf(model, dpi).then(function (blob) {
        downloadBlob(base + '.pdf', blob);
      });
    }
    if (format === 'GIF') {
      downloadBlob(base + '.gif', exportGif(model, dpi));
      return Promise.resolve();
    }
    var raster = exportRaster(model, dpi, format);
    downloadBlob(base + '.' + raster.ext, raster.blob);
    return Promise.resolve();
  }

  function print(model, dpi) {
    var useDpi = Math.max(dpi, 300);
    var rendered = offscreen(model, useDpi);
    var dataUrl = rendered.canvas.toDataURL('image/png');
    var mmW = rendered.layout.outW / useDpi * 25.4;
    var mmH = rendered.layout.outH / useDpi * 25.4;

    var frame = document.createElement('iframe');
    frame.setAttribute('aria-hidden', 'true');
    frame.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0;';
    document.body.appendChild(frame);
    var doc = frame.contentWindow.document;
    doc.open();
    doc.write('<!DOCTYPE html><html><head><meta charset="utf-8"><title>打印条码</title>' +
      '<style>@page{margin:8mm}html,body{margin:0;padding:0}' +
      'body{display:flex;align-items:flex-start;justify-content:center}' +
      'img{width:' + mmW.toFixed(2) + 'mm;height:' + mmH.toFixed(2) + 'mm;image-rendering:pixelated}' +
      '</style></head><body><img alt="" src="' + dataUrl + '"></body></html>');
    doc.close();

    var img = doc.querySelector('img');
    function fire() {
      setTimeout(function () {
        try {
          frame.contentWindow.focus();
          frame.contentWindow.print();
        } catch (e) { /* 用户取消打印 */ }
        setTimeout(function () {
          if (frame.parentNode) frame.parentNode.removeChild(frame);
        }, 60000);
      }, 120);
    }
    if (img && !img.complete) img.onload = fire;
    else fire();
  }

  global.BarcodeExport = {
    download: download,
    print: print,
    encodeGif: encodeGif,
    zlibStore: zlibStore,
    hexToRgb: hexToRgb
  };
})(typeof window !== 'undefined' ? window : this);
