/**
 * 编码器自检：node test/verify.js
 * 校验各码制的模块数、起止符、校验位、二维符号结构，并对 GIF 编码做一次 LZW 往返比对。
 */
'use strict';

var path = require('path');
var fs = require('fs');

var base = path.join(__dirname, '..', 'js');
global.window = global;
require(path.join(base, 'encoders.js'));
require(path.join(base, 'encoders-2d.js'));
var E = global.BarcodeLib;
var I = E._internals;
require(path.join(base, 'export.js'));
var EX = global.BarcodeExport;

var fails = 0;
function ok(cond, msg, extra) {
  if (cond) {
    console.log('ok   ' + msg);
  } else {
    fails++;
    console.log('FAIL ' + msg + (extra === undefined ? '' : ' -> ' + extra));
  }
}

/* ---------- Code 128 ---------- */
var bars = I.C128_BARS;
ok(bars.length === 107, 'Code128 符号表 107 项');
ok(bars.slice(0, 106).every(function (b) { return b.length === 11; }), '数据符号均为 11 模块');
ok(bars[106] === '1100011101011', '终止符为 13 模块');

var r1 = E.encode('code128', '12345678');
ok(r1.bits.length === 79, 'Code128 12345678 = 79 模块');
ok(r1.bits.indexOf(bars[105]) === 0, '数字串以 Start C 开头');
ok(r1.bits.slice(-13) === bars[106], '以终止符结尾');

var sums = [105];
for (var i = 0; i < 8; i += 2) sums.push(parseInt('12345678'.substr(i, 2), 10));
var cs = sums[0];
for (var k = 1; k < sums.length; k++) cs += sums[k] * k;
ok(r1.bits.indexOf(bars[cs % 103]) === 79 - 13 - 11, '校验码计算正确');

var r2 = E.encode('code128', 'ABC');
ok(r2.bits.indexOf(bars[104]) === 0, '大写字母优先使用 Start B');
ok(r2.bits.length === 68, 'Code128 ABC = 68 模块');

ok(E.encode('code128c', '12345678').bits === r1.bits, '固定 C 码集与自动模式一致');
try {
  E.encode('code128c', '12345');
  ok(false, '固定 C 码集应拒绝奇数位数字');
} catch (e) {
  ok(true, '固定 C 码集拒绝奇数位数字');
}

ok(E.encode('gs1128', '(01)12345678901231(10)ABC123').bits.indexOf(bars[105]) === 0,
  'GS1-128 以 Start C 开头');

/* ---------- Code 39 / 93 / Codabar ---------- */
var r6 = E.encode('code39', '123');
ok(r6.bits.length === 64, 'Code39 123 = 64 模块');
ok(r6.bits.slice(0, 12) === '100101101101', 'Code39 起始符 *');

var r7 = E.encode('code93', 'TEST93');
ok(r7.bits.length === 91, 'Code93 TEST93 = 91 模块');
ok(r7.bits.slice(0, 9) === '101011110', 'Code93 起始符');
ok(r7.bits.slice(-10) === '1010111101', 'Code93 终止符');

ok(E.encode('codabar', '1234').bits.length === 61, 'Codabar 自动补起止符 = 61 模块');

/* ---------- EAN / UPC / ISBN ---------- */
var r9 = E.encode('ean13', '690123456789');
ok(r9.text === '6901234567892', 'EAN-13 校验位 = 2');
ok(r9.bits.length === 95, 'EAN-13 = 95 模块');
ok(r9.bits.slice(0, 3) === '101' && r9.bits.slice(-3) === '101', 'EAN-13 保护符');
ok(!E.encode('ean13', '6901234567892').note, 'EAN-13 有效码不提示更正');

var r10 = E.encode('ean8', '6901234');
ok(r10.bits.length === 67 && r10.text === '69012341', 'EAN-8 校验位 = 1');

var r11 = E.encode('upca', '03600029145');
ok(r11.text === '036000291452' && r11.bits.length === 95, 'UPC-A 036000291452');

var r12 = E.encode('upce', '0123456');
ok(r12.bits.length === 51 && r12.text.length === 8, 'UPC-E = 51 模块，输出 8 位');

var r13 = E.encode('isbn', '7111123456');
ok(/^97[89]\d{10}$/.test(r13.text) && r13.bits.length === 95, 'ISBN-10 转 13 位 EAN');

/* ---------- ITF / MSI ---------- */
var r14 = E.encode('itf14', '1234567890123');
ok(r14.text.length === 14 && r14.bearer === true, 'ITF-14 补校验位并带保护框');
ok(r14.bits.length === 106, 'ITF-14 = 106 模块');

var r15 = E.encode('itf', '123');
ok(r15.text === '0123' && r15.bits.length === 36, 'ITF 奇数位补 0');

var r16 = E.encode('msi', '12345678');
ok(r16.bits.slice(0, 3) === '110' && r16.bits.slice(-4) === '1001', 'MSI 起止符');
ok(r16.bits.length === 103, 'MSI = 103 模块');

/* ---------- Code 11 / Standard 2 of 5 / UPC 附加码 ---------- */
var c11 = E.encode('code11', '1234');
ok(c11.text === '12349', 'Code 11 校验符 = 9');
ok(c11.bits.length === 54, 'Code 11 1234 = 54 模块');

var c11b = E.encode('code11', '1234567890');
ok(c11b.text === '123456789019', 'Code 11 十位数据补两个校验符');

var s25 = E.encode('s25', '12345678');
ok(s25.bits.length === 111, 'Standard 2 of 5 = 111 模块');

var ext2 = E.encode('upcext2', '12');
ok(ext2.bits.length === 20 && ext2.bits.slice(0, 4) === '1011', 'UPC 扩展 2 位 = 20 模块');

var ext5 = E.encode('upcext5', '12345');
ok(ext5.bits.length === 47, 'UPC 扩展 5 位 = 47 模块');
ok(ext5.bits.slice(4, 11) === '0110011', 'EAN-5 首位按 B 组（偶校验）编码');

/* ---------- PDF417 ---------- */
var p417 = E.encode('pdf417', 'PDF417-2024-0001');
var pmat = p417.matrix;
ok(pmat.cols === 17 * Math.round((pmat.cols - 69) / 17) + 69, 'PDF417 宽度 = 17 × 列数 + 69');
ok(pmat.rows % 3 === 0 && pmat.rows >= 9, 'PDF417 行数为 3 的倍数');
ok(pmat.bits.length === pmat.cols * pmat.rows, 'PDF417 矩阵位数一致');
ok(pmat.bits.slice(0, 17) === '11111111010101000', 'PDF417 起始符正确');
ok(pmat.bits.slice(-18) === '111111101000101001', 'PDF417 终止符正确');

/* ---------- DataMatrix ---------- */
var dm = E.encode('datamatrix', 'DM-2024-0001');
ok(dm.matrix.cols === 14 && dm.matrix.rows === 14, 'DataMatrix 14 × 14');
var dmBits = dm.matrix.bits;
ok(dmBits.slice(0, 2) === '10', 'DataMatrix 顶行交替');
var dmLeft = true;
for (var yy = 0; yy < dm.matrix.rows; yy++) {
  if (dmBits.charAt(yy * dm.matrix.cols) !== '1') dmLeft = false;
}
ok(dmLeft, 'DataMatrix 左列为实心定位符');
ok(/^1+$/.test(dmBits.slice((dm.matrix.rows - 1) * dm.matrix.cols)), 'DataMatrix 底行全黑');

var gs1dm = E.encode('gs1datamatrix', '(01)12345678901231(17)271231(10)LOT001');
ok(gs1dm.matrix.cols === gs1dm.matrix.rows && gs1dm.matrix.cols >= 20, 'GS1 DataMatrix 为方形符号');

ok(E.types.length === 24, '共注册 24 种码制');

/* ---------- 所有类型的示例 ---------- */
E.types.forEach(function (t) {
  try {
    var res = t.encode(t.sample);
    var size = res.matrix ? res.matrix.bits.length : res.bits.length;
    ok(size >= 20, t.id + ' 示例可编码 (' + size + ' 位)');
  } catch (err) {
    ok(false, t.id + ' 示例失败: ' + err.message);
  }
});

/* ---------- GIF LZW 往返 ---------- */
function gifLzwData(buf) {
  var pos = 13 + 3 * (1 << ((buf[10] & 7) + 1));
  while (pos < buf.length) {
    var b = buf[pos++];
    if (b === 0x21) {
      pos++;
      while (buf[pos]) pos += buf[pos] + 1;
      pos++;
    } else if (b === 0x2c) {
      var packed = buf[pos + 8];
      pos += 9;
      if (packed & 0x80) pos += 3 * (1 << ((packed & 7) + 1));
      var minCode = buf[pos++];
      var data = [];
      while (buf[pos]) {
        var n = buf[pos++];
        for (var j = 0; j < n; j++) data.push(buf[pos++]);
      }
      return { minCode: minCode, data: data };
    } else {
      break;
    }
  }
  return null;
}

function lzwDecode(bytes, minCodeSize) {
  var clear = 1 << minCodeSize;
  var eoi = clear + 1;
  var size = minCodeSize + 1;
  var next = eoi + 1;
  var dict = [];
  for (var i = 0; i < clear; i++) dict[i] = [i];
  var bitPos = 0;
  var out = [];
  var prev = null;

  function read() {
    var v = 0;
    for (var i = 0; i < size; i++) {
      v |= ((bytes[bitPos >> 3] >> (bitPos & 7)) & 1) << i;
      bitPos++;
    }
    return v;
  }

  while (bitPos + size <= bytes.length * 8) {
    var code = read();
    if (code === clear) {
      dict = [];
      for (i = 0; i < clear; i++) dict[i] = [i];
      next = eoi + 1;
      size = minCodeSize + 1;
      prev = null;
      continue;
    }
    if (code === eoi) break;
    var entry = (code < next && dict[code]) ? dict[code] : dict[prev].concat([dict[prev][0]]);
    out.push.apply(out, entry);
    if (prev !== null && next < 4096) dict[next++] = dict[prev].concat([entry[0]]);
    if (next === (1 << size) && size < 12) size++;
    prev = code;
  }
  return out;
}

[[20, 10], [300, 120], [640, 480]].forEach(function (dim) {
  var w = dim[0];
  var h = dim[1];
  var idx = new Uint8Array(w * h);
  for (var y = 0; y < h; y++) {
    for (var x = 0; x < w; x++) idx[y * w + x] = (x % 7 < 3) ? 1 : 0;
  }
  var gif = EX.encodeGif(w, h, idx, [[255, 255, 255], [0, 0, 0]]);
  var buf = Buffer.from(gif);
  var part = gifLzwData(buf);
  var decoded = lzwDecode(part.data, part.minCode);
  var same = decoded.length === idx.length;
  for (var p = 0; same && p < idx.length; p++) {
    if (decoded[p] !== idx[p]) same = false;
  }
  ok(buf[0] === 0x47 && buf[1] === 0x49 && buf[2] === 0x46, 'GIF 文件头 ' + w + 'x' + h);
  ok(same, 'GIF LZW 往返一致 ' + w + 'x' + h);
});

console.log(fails === 0 ? '\n全部通过' : '\n失败 ' + fails + ' 项');
process.exit(fails ? 1 : 0);
