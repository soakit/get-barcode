/*!
 * 条码工坊 · 纯前端条码编码器
 * 所有编码器只依赖字符串运算，输出模块位串（'1' = 黑条，'0' = 空白）。
 */
(function (global) {
  'use strict';

  /* ---------------- 基础工具 ---------------- */

  function rep(ch, n) {
    var s = '';
    while (n-- > 0) s += ch;
    return s;
  }

  /** 把 "12123122" 这类「条空宽度」串转成位串 */
  function widthsToBits(pattern, firstIsBar) {
    var bits = '';
    var bar = firstIsBar !== false;
    for (var i = 0; i < pattern.length; i++) {
      bits += rep(bar ? '1' : '0', parseInt(pattern.charAt(i), 10));
      bar = !bar;
    }
    return bits;
  }

  function digitsOnly(text) {
    return String(text).replace(/[\s\-]/g, '');
  }

  /** EAN / UPC / ITF 通用的模 10 校验位 */
  function mod10Check(body) {
    var sum = 0;
    var w = 3;
    for (var i = body.length - 1; i >= 0; i--) {
      sum += parseInt(body.charAt(i), 10) * w;
      w = 4 - w;
    }
    return String((10 - (sum % 10)) % 10);
  }

  function needDigits(text, min, max, label) {
    var d = digitsOnly(text);
    if (!/^\d+$/.test(d)) throw new Error(label + ' 只能包含数字');
    if (d.length < min || d.length > max) {
      throw new Error(label + ' 需要 ' + (min === max ? min : min + '–' + max) + ' 位数字，当前 ' + d.length + ' 位');
    }
    return d;
  }

  /* ---------------- Code 128 ---------------- */

  /* 107 个符号：0–102 数据符号，103/104/105 起始符，106 终止符 */
  var C128_BARS = [
    '11011001100', '11001101100', '11001100110', '10010011000', '10010001100',
    '10001001100', '10011001000', '10011000100', '10001100100', '11001001000',
    '11001000100', '11000100100', '10110011100', '10011011100', '10011001110',
    '10111001100', '10011101100', '10011100110', '11001110010', '11001011100',
    '11001001110', '11011100100', '11001110100', '11101101110', '11101001100',
    '11100101100', '11100100110', '11101100100', '11100110100', '11100110010',
    '11011011000', '11011000110', '11000110110', '10100011000', '10001011000',
    '10001000110', '10110001000', '10001101000', '10001100010', '11010001000',
    '11000101000', '11000100010', '10110111000', '10110001110', '10001101110',
    '10111011000', '10111000110', '10001110110', '11101110110', '11010001110',
    '11000101110', '11011101000', '11011100010', '11011101110', '11101011000',
    '11101000110', '11100010110', '11101101000', '11101100010', '11100011010',
    '11101111010', '11001000010', '11110001010', '10100110000', '10100001100',
    '10010110000', '10010000110', '10000101100', '10000100110', '10110010000',
    '10110000100', '10011010000', '10011000010', '10000110100', '10000110010',
    '11000010010', '11001010000', '11110111010', '11000010100', '10001111010',
    '10100111100', '10010111100', '10010011110', '10111100100', '10011110100',
    '10011110010', '11110100100', '11110010100', '11110010010', '11011011110',
    '11011110110', '11110110110', '10101111000', '10100011110', '10001011110',
    '10111101000', '10111100010', '11110101000', '11110100010', '10111011110',
    '10111101110', '11101011110', '11110101110', '11010000100', '11010010000',
    '11010011100', '1100011101011'
  ];

  var C128_START = [103, 104, 105];   // A / B / C
  var C128_SWITCH = [101, 100, 99];   // 切到 A / B / C

  function c128PushAscii(tokens, str) {
    for (var i = 0; i < str.length; i++) {
      var code = str.charCodeAt(i);
      if (code > 127) throw new Error('Code 128 只支持 ASCII 字符（0–127）');
      tokens.push({ ch: code });
    }
  }

  /** GS1 数据：(01)…(10)… 里的括号表示应用标识符，编码为 FNC1 */
  function c128Tokenize(text, gs1) {
    var tokens = [];
    if (!gs1) {
      c128PushAscii(tokens, text);
      return tokens;
    }
    var re = /\((\d{2,4})\)/g;
    var last = 0;
    var m;
    var found = false;
    while ((m = re.exec(text)) !== null) {
      found = true;
      c128PushAscii(tokens, text.slice(last, m.index));
      tokens.push({ fnc1: true });
      c128PushAscii(tokens, m[1]);
      last = re.lastIndex;
    }
    c128PushAscii(tokens, text.slice(last));
    if (!found) tokens.unshift({ fnc1: true });
    return tokens;
  }

  /**
   * 动态规划，在 A / B / C 三个码集里找符号数最少的编码路径。
   * mode: 'auto' | 'A' | 'B' | 'C'
   */
  function c128Values(tokens, mode) {
    var n = tokens.length;
    var fixed = mode === 'A' ? 0 : mode === 'B' ? 1 : mode === 'C' ? 2 : -1;
    var cost = [];
    var prev = [];
    var i, a, b, s;

    for (i = 0; i <= n; i++) {
      cost.push([Infinity, Infinity, Infinity]);
      prev.push([null, null, null]);
    }
    if (fixed >= 0) cost[0][fixed] = 1;
    else cost[0][0] = cost[0][1] = cost[0][2] = 1;

    for (i = 0; i < n; i++) {
      if (fixed < 0) {
        for (a = 0; a < 3; a++) {
          if (cost[i][a] === Infinity) continue;
          for (b = 0; b < 3; b++) {
            if (a === b) continue;
            if (cost[i][a] + 1 < cost[i][b]) {
              cost[i][b] = cost[i][a] + 1;
              prev[i][b] = { pi: i, ps: a, val: C128_SWITCH[b] };
            }
          }
        }
      }
      for (s = 0; s < 3; s++) {
        if (cost[i][s] === Infinity) continue;
        var base = cost[i][s];
        var t = tokens[i];
        if (t.fnc1) {
          if (base + 1 < cost[i + 1][s]) {
            cost[i + 1][s] = base + 1;
            prev[i + 1][s] = { pi: i, ps: s, val: 102 };
          }
          continue;
        }
        var ch = t.ch;
        if (s === 0 && ch <= 95) {
          var va = ch < 32 ? ch + 64 : ch - 32;
          if (base + 1 < cost[i + 1][0]) {
            cost[i + 1][0] = base + 1;
            prev[i + 1][0] = { pi: i, ps: 0, val: va };
          }
        } else if (s === 1 && ch >= 32 && ch <= 127) {
          if (base + 1 < cost[i + 1][1]) {
            cost[i + 1][1] = base + 1;
            prev[i + 1][1] = { pi: i, ps: 1, val: ch - 32 };
          }
        } else if (s === 2 && ch >= 48 && ch <= 57 && i + 1 < n &&
                   tokens[i + 1].ch >= 48 && tokens[i + 1].ch <= 57) {
          var vc = (ch - 48) * 10 + (tokens[i + 1].ch - 48);
          if (base + 1 < cost[i + 2][2]) {
            cost[i + 2][2] = base + 1;
            prev[i + 2][2] = { pi: i, ps: 2, val: vc };
          }
        }
      }
    }

    var bestSet = -1;
    var bestCost = Infinity;
    // 同分时优先 B（最常见），其次 A，最后 C
    var order = [1, 0, 2];
    for (var oi = 0; oi < 3; oi++) {
      s = order[oi];
      if (cost[n][s] < bestCost) { bestCost = cost[n][s]; bestSet = s; }
    }
    if (bestSet < 0) throw new Error('当前数据无法用 Code 128 编码');

    var vals = [];
    i = n;
    s = bestSet;
    while (prev[i][s]) {
      var p = prev[i][s];
      vals.push(p.val);
      i = p.pi;
      s = p.ps;
    }
    vals.push(C128_START[s]);
    vals.reverse();
    return vals;
  }

  function code128Encode(text, mode, gs1) {
    if (!text.length) throw new Error('请输入条码数据');
    var tokens = c128Tokenize(text, gs1);
    if (!tokens.length) throw new Error('请输入条码数据');
    var vals = c128Values(tokens, mode || (gs1 ? 'auto' : 'auto'));
    var checksum = vals[0];
    for (var k = 1; k < vals.length; k++) checksum += vals[k] * k;
    checksum %= 103;

    var bits = '';
    for (k = 0; k < vals.length; k++) bits += C128_BARS[vals[k]];
    bits += C128_BARS[checksum] + C128_BARS[106];
    return { bits: bits, text: text };
  }

  /* ---------------- Code 39 ---------------- */

  var C39_PATTERNS = {
    '0': '111221211', '1': '211211112', '2': '112211112', '3': '212211111',
    '4': '111221112', '5': '211221111', '6': '112221111', '7': '111211212',
    '8': '211211211', '9': '112211211', 'A': '211112112', 'B': '112112112',
    'C': '212112111', 'D': '111122112', 'E': '211122111', 'F': '112122111',
    'G': '111112212', 'H': '211112211', 'I': '112112211', 'J': '111122211',
    'K': '211111122', 'L': '112111122', 'M': '212111121', 'N': '111121122',
    'O': '211121121', 'P': '112121121', 'Q': '111111222', 'R': '211111221',
    'S': '112111221', 'T': '111121221', 'U': '221111112', 'V': '122111112',
    'W': '222111111', 'X': '121121112', 'Y': '221121111', 'Z': '122121111',
    '-': '121111212', '.': '221111211', ' ': '122111211', '$': '121212111',
    '/': '121211121', '+': '121112121', '%': '111212121', '*': '121121211'
  };

  /** Code 39 扩展：把 ASCII 128 个字符映射成 Code 39 的两位组合 */
  function c39Extended(text) {
    var out = '';
    for (var i = 0; i < text.length; i++) {
      var c = text.charCodeAt(i);
      var ch = text.charAt(i);
      if (c > 127) throw new Error('Code 39 扩展只支持 ASCII 字符');
      if (c === 0) out += '%U';
      else if (c >= 1 && c <= 26) out += '$' + String.fromCharCode(c + 64);
      else if (c >= 27 && c <= 31) out += '%' + String.fromCharCode(c - 27 + 65);
      else if (c === 32 || c === 45 || c === 46) out += ch;
      else if (c >= 48 && c <= 57) out += ch;
      else if (c >= 65 && c <= 90) out += ch;
      else if (c >= 33 && c <= 47) out += '/' + String.fromCharCode(c - 33 + 65);
      else if (c === 58) out += '/Z';
      else if (c >= 59 && c <= 63) out += '%' + String.fromCharCode(c - 59 + 70);
      else if (c === 64) out += '%V';
      else if (c >= 91 && c <= 95) out += '%' + String.fromCharCode(c - 91 + 75);
      else if (c === 96) out += '%W';
      else if (c >= 97 && c <= 122) out += '+' + String.fromCharCode(c - 97 + 65);
      else if (c >= 123 && c <= 127) out += '%' + String.fromCharCode(c - 123 + 80);
      else throw new Error('Code 39 扩展不支持该字符');
    }
    return out;
  }

  function code39Encode(text, extended) {
    if (!text.length) throw new Error('请输入条码数据');
    var data = extended ? c39Extended(text) : text.toUpperCase();
    if (!extended && !/^[0-9A-Z\-. $/+%]+$/.test(data)) {
      throw new Error('Code 39 只支持 0-9、A-Z 与 - . 空格 $ / + %');
    }
    var chars = ('*' + data + '*').split('');
    var parts = [];
    for (var i = 0; i < chars.length; i++) {
      var p = C39_PATTERNS[chars[i]];
      if (!p) throw new Error('Code 39 不支持字符：' + chars[i]);
      parts.push(widthsToBits(p, true));
    }
    return { bits: parts.join('0'), text: text };
  }

  /* ---------------- Code 93 ---------------- */

  var C93_ALPHABET = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ-. $/+%';
  var C93_PATTERNS = [
    '100010100', '101001000', '101000100', '101000010', '100101000',
    '100100100', '100100010', '101010000', '100010010', '100001010',
    '110101000', '110100100', '110100010', '110010100', '110010010',
    '110001010', '101101000', '101100100', '101100010', '100110100',
    '100011010', '101011000', '101001100', '101000110', '100101100',
    '100010110', '110110100', '110110010', '110101100', '110100110',
    '110010110', '110011010', '101101100', '101100110', '100110110',
    '100111010', '100101110', '111010100', '111010010', '111001010',
    '101101110', '101110110', '110101110', '100100110', '111011010',
    '111010110', '100110010'
  ];
  var C93_START = '101011110';

  /** Code 93 扩展：$ % / + 四个移位符覆盖全部 ASCII */
  var C93_EXT = {
    '\u0000': '!U', '\u0001': '#A', '\u0002': '#B', '\u0003': '#C', '\u0004': '#D',
    '\u0005': '#E', '\u0006': '#F', '\u0007': '#G', '\b': '#H', '\t': '#I',
    '\n': '#J', '\u000b': '#K', '\f': '#L', '\r': '#M', '\u000e': '#N',
    '\u000f': '#O', '\u0010': '#P', '\u0011': '#Q', '\u0012': '#R', '\u0013': '#S',
    '\u0014': '#T', '\u0015': '#U', '\u0016': '#V', '\u0017': '#W', '\u0018': '#X',
    '\u0019': '#Y', '\u001a': '#Z', '\u001b': '!A', '\u001c': '!B', '\u001d': '!C',
    '\u001e': '!D', '\u001f': '!E', '!': '=A', '"': '=B', '#': '=C', '$': '=D',
    '%': '=E', '&': '=F', '\'': '=G', '(': '=H', ')': '=I', '*': '=J', '+': '=K',
    ',': '=L', '/': '=O', ':': '=Z', ';': '!F', '<': '!G', '=': '!H', '>': '!I',
    '?': '!J', '@': '!V', '[': '!K', '\\': '!L', ']': '!M', '^': '!N', '_': '!O',
    '`': '!W', 'a': '&A', 'b': '&B', 'c': '&C', 'd': '&D', 'e': '&E', 'f': '&F',
    'g': '&G', 'h': '&H', 'i': '&I', 'j': '&J', 'k': '&K', 'l': '&L', 'm': '&M',
    'n': '&N', 'o': '&O', 'p': '&P', 'q': '&Q', 'r': '&R', 's': '&S', 't': '&T',
    'u': '&U', 'v': '&V', 'w': '&W', 'x': '&X', 'y': '&Y', 'z': '&Z', '{': '!P',
    '|': '!Q', '}': '!R', '~': '!S', '\u007f': '!T'
  };

  /* 移位符在扩展表里用 ! # = & 表示，对应 Code 93 的 ($) (%) (/) (+) */
  var C93_SHIFT_MAP = { '!': 43, '#': 44, '=': 45, '&': 46 };

  function c93Value(ch) {
    var idx = C93_ALPHABET.indexOf(ch);
    if (idx >= 0) return idx;
    if (C93_SHIFT_MAP[ch] !== undefined) return C93_SHIFT_MAP[ch];
    throw new Error('Code 93 不支持字符：' + ch);
  }

  function c93Check(values, maxWeight) {
    var sum = 0;
    var w = 1;
    for (var i = values.length - 1; i >= 0; i--) {
      sum += values[i] * w;
      w = w === maxWeight ? 1 : w + 1;
    }
    return sum % 47;
  }

  function code93Encode(text, extended) {
    if (!text.length) throw new Error('请输入条码数据');
    var data = '';
    for (var i = 0; i < text.length; i++) {
      var ch = text.charAt(i);
      if (extended) {
        var mapped = C93_EXT[ch];
        if (mapped) data += mapped;
        else if (C93_ALPHABET.indexOf(ch) >= 0) data += ch;
        else throw new Error('Code 93 不支持字符：' + ch);
      } else {
        if (C93_ALPHABET.indexOf(ch) < 0) {
          throw new Error('Code 93 只支持大写字母、数字与 - . 空格 $ / + %');
        }
        data += ch;
      }
    }

    var values = [];
    for (i = 0; i < data.length; i++) values.push(c93Value(data.charAt(i)));

    var c = c93Check(values, 20);
    values.push(c);
    var k = c93Check(values, 15);
    values.push(k);

    var bits = C93_START;
    for (i = 0; i < values.length; i++) bits += C93_PATTERNS[values[i]];
    bits += C93_START + '1';
    return { bits: bits, text: text };
  }

  /* ---------------- Codabar ---------------- */

  var CODABAR_PATTERNS = {
    '0': '1111122', '1': '1111221', '2': '1112112', '3': '2211111',
    '4': '1121121', '5': '2111121', '6': '1211112', '7': '1211211',
    '8': '1221111', '9': '2112111', '-': '1112211', '$': '1122111',
    ':': '2111212', '/': '2121112', '.': '2121211', '+': '1121212',
    'A': '1122121', 'B': '1212112', 'C': '1112122', 'D': '1112221'
  };

  function codabarEncode(text) {
    if (!text.length) throw new Error('请输入条码数据');
    var data = text.toUpperCase();
    if (!/^[A-D]/.test(data)) data = 'A' + data;
    if (!/[A-D]$/.test(data)) data = data + 'A';
    var parts = [];
    for (var i = 0; i < data.length; i++) {
      var p = CODABAR_PATTERNS[data.charAt(i)];
      if (!p) throw new Error('Codabar 只支持 0-9 与 - $ : / . +，首尾可用 A-D');
      parts.push(widthsToBits(p, true));
    }
    return { bits: parts.join('0'), text: text };
  }

  /* ---------------- EAN / UPC / ISBN ---------------- */

  var EAN_L = ['0001101', '0011001', '0010011', '0111101', '0100011',
    '0110001', '0101111', '0111011', '0110111', '0001011'];
  var EAN_G = ['0100111', '0110011', '0011011', '0100001', '0011101',
    '0111001', '0000101', '0010001', '0001001', '0010111'];
  var EAN_R = ['1110010', '1100110', '1101100', '1000010', '1011100',
    '1001110', '1010000', '1000100', '1001000', '1110100'];
  var EAN13_PARITY = ['LLLLLL', 'LLGLGG', 'LLGGLG', 'LLGGGL', 'LGLLGG',
    'LGGLLG', 'LGGGLL', 'LGLGLG', 'LGLGGL', 'LGGLGL'];

  function ean13Bits(d) {
    var parity = EAN13_PARITY[parseInt(d.charAt(0), 10)];
    var bits = '101';
    for (var i = 1; i <= 6; i++) {
      bits += (parity.charAt(i - 1) === 'L' ? EAN_L : EAN_G)[parseInt(d.charAt(i), 10)];
    }
    bits += '01010';
    for (i = 7; i <= 12; i++) bits += EAN_R[parseInt(d.charAt(i), 10)];
    return bits + '101';
  }

  function ean13Encode(text) {
    var d = needDigits(text, 12, 13, 'EAN-13');
    var note = '';
    if (d.length === 12) {
      d += mod10Check(d);
      note = '已自动补全校验位 ' + d.charAt(12);
    } else {
      var fixed = d.slice(0, 12) + mod10Check(d.slice(0, 12));
      if (fixed !== d) {
        note = '校验位已按规则更正为 ' + fixed.charAt(12);
        d = fixed;
      }
    }
    return { bits: ean13Bits(d), text: d, note: note };
  }

  function ean8Encode(text) {
    var d = needDigits(text, 7, 8, 'EAN-8');
    var note = '';
    if (d.length === 7) {
      d += mod10Check(d);
      note = '已自动补全校验位 ' + d.charAt(7);
    } else {
      var fixed = d.slice(0, 7) + mod10Check(d.slice(0, 7));
      if (fixed !== d) {
        note = '校验位已按规则更正为 ' + fixed.charAt(7);
        d = fixed;
      }
    }
    var bits = '101';
    for (var i = 0; i < 4; i++) bits += EAN_L[parseInt(d.charAt(i), 10)];
    bits += '01010';
    for (i = 4; i < 8; i++) bits += EAN_R[parseInt(d.charAt(i), 10)];
    return { bits: bits + '101', text: d, note: note };
  }

  function upcaEncode(text) {
    var d = needDigits(text, 11, 12, 'UPC-A');
    var note = '';
    if (d.length === 11) {
      d += mod10Check(d);
      note = '已自动补全校验位 ' + d.charAt(11);
    } else {
      var fixed = d.slice(0, 11) + mod10Check(d.slice(0, 11));
      if (fixed !== d) {
        note = '校验位已按规则更正为 ' + fixed.charAt(11);
        d = fixed;
      }
    }
    return { bits: ean13Bits('0' + d), text: d, note: note };
  }

  var UPCE_PARITY_0 = ['EEE000', 'EE0E00', 'EE00E0', 'EE000E', 'E0EE00',
    'E00EE0', 'E000EE', 'E0E0E0', 'E0EE0E', 'E00E0E'];

  function upceEncode(text) {
    var d = needDigits(text, 6, 8, 'UPC-E');
    var ns = '0';
    var six;
    var check;
    var note = '';

    if (d.length === 8) {
      ns = d.charAt(0);
      six = d.slice(1, 7);
      check = d.charAt(7);
      var expect = upceCheck(ns, six);
      if (expect !== check) {
        note = '校验位已按规则更正为 ' + expect;
        check = expect;
      }
    } else if (d.length === 7) {
      ns = d.charAt(0);
      six = d.slice(1, 7);
      check = upceCheck(ns, six);
      note = '已自动补全校验位 ' + check;
    } else {
      six = d;
      check = upceCheck(ns, six);
      note = '已按默认国家码 0 计算校验位 ' + check;
    }
    if (ns !== '0' && ns !== '1') throw new Error('UPC-E 国家码只能为 0 或 1');

    var parity = UPCE_PARITY_0[parseInt(check, 10)];
    if (ns === '1') {
      parity = parity.replace(/[EO]/g, function (m) { return m === 'E' ? 'O' : 'E'; });
    }
    var bits = '101';
    for (var i = 0; i < 6; i++) {
      bits += (parity.charAt(i) === 'E' ? EAN_G : EAN_L)[parseInt(six.charAt(i), 10)];
    }
    bits += '010101';
    return { bits: bits, text: ns + six + check, note: note };
  }

  function upceCheck(ns, six) {
    var x = six.split('');
    var mfr;
    var prod;
    switch (x[5]) {
      case '0': case '1': case '2':
        mfr = x[0] + x[1] + x[5] + '00';
        prod = '00' + x[2] + x[3] + x[4];
        break;
      case '3':
        mfr = x[0] + x[1] + x[2] + '00';
        prod = '000' + x[3] + x[4];
        break;
      case '4':
        mfr = x[0] + x[1] + x[2] + x[3] + '0';
        prod = '0000' + x[4];
        break;
      default:
        mfr = x[0] + x[1] + x[2] + x[3] + x[4];
        prod = '0000' + x[5];
    }
    var body = ns + mfr + prod;
    return mod10Check(body);
  }

  function isbnEncode(text) {
    var d = String(text).replace(/[\s\-]/g, '').toUpperCase();
    var body;
    if (d.length === 10) {
      if (!/^\d{9}[\dX]$/.test(d)) throw new Error('ISBN-10 格式不正确');
      body = '978' + d.slice(0, 9);
    } else if (d.length === 13) {
      if (!/^97[89]\d{10}$/.test(d)) throw new Error('ISBN-13 需以 978 或 979 开头，共 13 位');
      body = d.slice(0, 12);
    } else {
      throw new Error('请输入 10 位 ISBN-10 或 13 位 ISBN-13');
    }
    var full = body + mod10Check(body);
    return { bits: ean13Bits(full), text: full };
  }

  /* ---------------- ITF / ITF-14 ---------------- */

  var ITF_PATTERNS = ['00110', '10001', '01001', '11000', '00101',
    '10100', '01100', '00011', '10010', '01010'];

  function itfEncode(text, withBearer) {
    var d = needDigits(text, 2, 20, 'ITF');
    var note = '';
    if (d.length % 2 === 1) {
      d = '0' + d;
      note = '位数为奇数，已在前面补 0';
    }
    var bits = widthsToBits('1111', true); // 起始符 1010
    for (var i = 0; i < d.length; i += 2) {
      var bars = ITF_PATTERNS[parseInt(d.charAt(i), 10)];
      var spaces = ITF_PATTERNS[parseInt(d.charAt(i + 1), 10)];
      var pattern = '';
      for (var j = 0; j < 5; j++) {
        pattern += (bars.charAt(j) === '1' ? '2' : '1');
        pattern += (spaces.charAt(j) === '1' ? '2' : '1');
      }
      bits += widthsToBits(pattern, true);
    }
    bits += widthsToBits('211', true); // 终止符
    return { bits: bits, text: d, note: note, bearer: !!withBearer };
  }

  function itf14Encode(text) {
    var d = needDigits(text, 13, 14, 'ITF-14');
    var note = '';
    if (d.length === 13) {
      d += mod10Check(d);
      note = '已自动补全校验位 ' + d.charAt(13);
    } else {
      var fixed = d.slice(0, 13) + mod10Check(d.slice(0, 13));
      if (fixed !== d) {
        note = '校验位已按规则更正为 ' + fixed.charAt(13);
        d = fixed;
      }
    }
    var res = itfEncode(d, true);
    res.note = note;
    return res;
  }

  /* ---------------- MSI ---------------- */

  var MSI_PATTERNS = {
    '0': '100100100100', '1': '100100100110', '2': '100100110100',
    '3': '100100110110', '4': '100110100100', '5': '100110100110',
    '6': '100110110100', '7': '100110110110', '8': '110100100100',
    '9': '110100100110'
  };

  function msiEncode(text) {
    var d = needDigits(text, 1, 24, 'MSI');
    var bits = '110';
    for (var i = 0; i < d.length; i++) bits += MSI_PATTERNS[d.charAt(i)];
    return { bits: bits + '1001', text: d };
  }

  /* ---------------- Code 11 ---------------- */

  /* 6 个元素：3 条 2 空 + 1 个字符间隔 */
  var C11_PATTERNS = {
    '0': '111121', '1': '211121', '2': '121121', '3': '221111',
    '4': '112121', '5': '212111', '6': '122111', '7': '111221',
    '8': '211211', '9': '211111', '-': '112111'
  };
  var C11_START = '112211';

  function code11Encode(text) {
    var data = String(text).replace(/\s/g, '');
    if (!data.length) throw new Error('请输入条码数据');
    if (!/^[0-9-]+$/.test(data)) throw new Error('Code 11 只支持数字与 -');
    if (data.length > 100) throw new Error('Code 11 数据过长（最多 100 位）');

    var values = [];
    for (var i = 0; i < data.length; i++) {
      values.push(data.charAt(i) === '-' ? 10 : parseInt(data.charAt(i), 10));
    }
    var n = values.length;
    var c1 = 0;
    var c2 = 0;
    for (i = 0; i < n; i++) {
      c1 += (((n - i - 1) % 10) + 1) * values[i];
      c2 += (((n - i) % 9) + 1) * values[i];
    }
    c1 %= 11;
    c2 = (c2 + c1) % 11;

    var checks = [c1];
    if (n >= 10) checks.push(c2);

    var chars = data + checks.map(function (v) { return v === 10 ? '-' : String(v); }).join('');
    var bits = widthsToBits(C11_START, true);
    for (i = 0; i < chars.length; i++) {
      var p = C11_PATTERNS[chars.charAt(i)];
      if (!p) throw new Error('Code 11 不支持字符：' + chars.charAt(i));
      bits += widthsToBits(p, true);
    }
    bits += widthsToBits(C11_START.slice(0, 5), true); // 终止符比起始符少一个间隔
    return { bits: bits, text: chars };
  }

  /* ---------------- Standard 2 of 5（工业 2 of 5） ---------------- */

  /* 每位 5 根条，其中 2 根为宽条 */
  var S25_BARS = ['00110', '10001', '01001', '11000', '00101',
    '10100', '01100', '00011', '10010', '01010'];

  function s25Encode(text) {
    var d = needDigits(text, 1, 40, 'Standard 2 of 5');
    var bits = widthsToBits('212111', true); // 起始符
    for (var i = 0; i < d.length; i++) {
      var w = S25_BARS[parseInt(d.charAt(i), 10)];
      var pattern = '';
      for (var j = 0; j < 5; j++) {
        pattern += (w.charAt(j) === '1' ? '2' : '1');
        pattern += '1'; // 条与条之间的窄空
      }
      bits += widthsToBits(pattern, true);
    }
    bits += widthsToBits('21112', true); // 终止符
    return { bits: bits, text: d };
  }

  /* ---------------- UPC / EAN 附加码 ---------------- */

  var EAN2_PARITY = ['AA', 'AB', 'BA', 'BB'];
  var EAN5_PARITY = ['BBAAA', 'BABAA', 'BAABA', 'BAAAB', 'ABBAA',
    'AABBA', 'AAABB', 'ABABA', 'ABAAB', 'AABAB'];

  function eanAddonEncode(text, size) {
    var d = needDigits(text, size, size, 'UPC 扩展码');
    var parity;
    if (size === 2) {
      parity = EAN2_PARITY[parseInt(d, 10) % 4];
    } else {
      var sum = 3 * (Number(d.charAt(0)) + Number(d.charAt(2)) + Number(d.charAt(4))) +
        9 * (Number(d.charAt(1)) + Number(d.charAt(3)));
      parity = EAN5_PARITY[sum % 10];
    }
    var bits = '1011'; // 起始符
    for (var i = 0; i < size; i++) {
      var digit = parseInt(d.charAt(i), 10);
      bits += parity.charAt(i) === 'A' ? EAN_L[digit] : EAN_G[digit];
      if (i < size - 1) bits += '01'; // 字符间隔
    }
    return { bits: bits, text: d };
  }

  /* ---------------- 类型注册表 ---------------- */

  var TYPES = [
    {
      id: 'code128',
      label: 'Code 128（自动）',
      sample: '12345678',
      hint: '支持全部 ASCII 字符，按数据自动选择 A / B / C 码集',
      encode: function (t) { return code128Encode(t, 'auto', false); }
    },
    {
      id: 'code128a',
      label: 'Code 128 A',
      sample: 'CODE128A',
      hint: '只使用 A 码集：控制字符、大写字母、数字与符号',
      encode: function (t) { return code128Encode(t, 'A', false); }
    },
    {
      id: 'code128b',
      label: 'Code 128 B',
      sample: 'Code-128-B',
      hint: '只使用 B 码集：大小写字母、数字与符号，最常用',
      encode: function (t) { return code128Encode(t, 'B', false); }
    },
    {
      id: 'code128c',
      label: 'Code 128 C',
      sample: '12345678',
      hint: '只使用 C 码集：只支持偶数位数字，密度最高',
      encode: function (t) { return code128Encode(t, 'C', false); }
    },
    {
      id: 'gs1128',
      label: 'GS1-128（UDI）',
      sample: '(01)12345678901231(10)ABC123',
      hint: '用括号写应用标识符，(01) 会编码为 FNC1',
      encode: function (t) { return code128Encode(t, 'auto', true); }
    },
    {
      id: 'code39',
      label: 'Code 39',
      sample: 'CODE-39',
      hint: '0-9、A-Z 与 - . 空格 $ / + %，自校验',
      encode: function (t) { return code39Encode(t, false); }
    },
    {
      id: 'code39ext',
      label: 'Code 39 扩展',
      sample: 'Code 39',
      hint: '支持全部 ASCII 字符',
      encode: function (t) { return code39Encode(t, true); }
    },
    {
      id: 'code93',
      label: 'Code 93',
      sample: 'CODE93',
      hint: '大写字母、数字与 - . 空格 $ / + %',
      encode: function (t) { return code93Encode(t, false); }
    },
    {
      id: 'code11',
      label: 'Code 11',
      sample: '123-456789',
      hint: '数字与 -，自动补 1–2 位校验符',
      encode: function (t) { return code11Encode(t); }
    },
    {
      id: 'codabar',
      label: 'Codabar',
      sample: 'A123456A',
      hint: '数字与 - $ : / . +，首尾自动补 A',
      encode: function (t) { return codabarEncode(t); }
    },
    {
      id: 'ean13',
      label: 'EAN-13（商品条码）',
      sample: '690123456789',
      hint: '12 位数字自动补校验位，13 位则校验',
      encode: function (t) { return ean13Encode(t); }
    },
    {
      id: 'ean8',
      label: 'EAN-8',
      sample: '6901234',
      hint: '7 位数字自动补校验位，8 位则校验',
      encode: function (t) { return ean8Encode(t); }
    },
    {
      id: 'upca',
      label: 'UPC-A',
      sample: '01234567890',
      hint: '11 位数字自动补校验位，12 位则校验',
      encode: function (t) { return upcaEncode(t); }
    },
    {
      id: 'upce',
      label: 'UPC-E',
      sample: '0123456',
      hint: '6 位数字（可带国家码与校验位），自动计算校验位',
      encode: function (t) { return upceEncode(t); }
    },
    {
      id: 'upcext2',
      label: 'UPC 扩展 2 位',
      sample: '12',
      hint: '2 位数字，常用作期刊期号',
      encode: function (t) { return eanAddonEncode(t, 2); }
    },
    {
      id: 'upcext5',
      label: 'UPC 扩展 5 位',
      sample: '12345',
      hint: '5 位数字，常用作书刊售价码',
      encode: function (t) { return eanAddonEncode(t, 5); }
    },
    {
      id: 'isbn',
      label: 'ISBN 书号',
      sample: '9787111123456',
      hint: '支持 10 位 ISBN-10 或 13 位 ISBN-13',
      encode: function (t) { return isbnEncode(t); }
    },
    {
      id: 'itf14',
      label: 'ITF-14（箱码）',
      sample: '1234567890123',
      hint: '13 位数字自动补校验位，带保护框',
      encode: function (t) { return itf14Encode(t); }
    },
    {
      id: 'itf',
      label: 'Interleaved 2 of 5',
      sample: '12345678',
      hint: '仅数字，奇数位自动补 0',
      encode: function (t) { return itfEncode(t, false); }
    },
    {
      id: 's25',
      label: 'Standard 2 of 5',
      sample: '12345678',
      hint: '工业 2 of 5，仅数字',
      encode: function (t) { return s25Encode(t); }
    },
    {
      id: 'msi',
      label: 'MSI',
      sample: '12345678',
      hint: '仅数字，适合仓储货位标签',
      encode: function (t) { return msiEncode(t); }
    }
  ];

  var BY_ID = {};
  TYPES.forEach(function (t) { BY_ID[t.id] = t; });

  function registerTypes(list) {
    (list || []).forEach(function (t) {
      if (BY_ID[t.id]) return;
      TYPES.push(t);
      BY_ID[t.id] = t;
    });
    return TYPES;
  }

  global.BarcodeLib = {
    types: TYPES,
    register: registerTypes,
    get: function (id) { return BY_ID[id] || BY_ID.code128; },
    encode: function (id, text, opts) {
      var type = BY_ID[id] || BY_ID.code128;
      var res = type.encode(String(text == null ? '' : text), opts);
      if (!res || (!res.bits && !res.matrix)) {
        throw new Error('编码失败，请检查数据');
      }
      if (res.bits && !/^[01]+$/.test(res.bits)) throw new Error('编码失败，请检查数据');
      if (res.matrix && (!res.matrix.bits || !/^[01]+$/.test(res.matrix.bits))) {
        throw new Error('编码失败，请检查数据');
      }
      res.typeId = type.id;
      res.typeLabel = type.label;
      res.sample = type.sample;
      res.hint = type.hint;
      res.kind = type.kind || '1d';
      return res;
    },
    _internals: {
      C128_BARS: C128_BARS,
      EAN_L: EAN_L,
      EAN_G: EAN_G,
      EAN_R: EAN_R,
      mod10Check: mod10Check,
      widthsToBits: widthsToBits
    }
  };
})(typeof window !== 'undefined' ? window : this);
