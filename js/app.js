/*!
 * 条码工坊 · 交互
 */
(function () {
  'use strict';

  var $ = function (id) { return document.getElementById(id); };
  var lib = window.BarcodeLib;
  var R = window.BarcodeRender;
  var EXPORT = window.BarcodeExport;

  var STORE_KEY = 'barcode-workshop-v1';

  var FONTS = [
    { v: 'Arial, Helvetica, sans-serif', t: 'Arial' },
    { v: '"PingFang SC", "Microsoft YaHei", "Hiragino Sans GB", sans-serif', t: '系统黑体（苹方 / 雅黑）' },
    { v: 'SimHei, "Heiti SC", sans-serif', t: '黑体 SimHei' },
    { v: '"Songti SC", SimSun, serif', t: '宋体' },
    { v: '"Times New Roman", Times, serif', t: 'Times New Roman' },
    { v: '"Courier New", Courier, monospace', t: 'Courier 等宽' }
  ];

  var DEFAULTS = {
    type: 'code128',
    data: '12345678',
    scale: 3.1,
    thickness: 40,
    dpi: 300,
    margin: 4,
    fontSize: 18,
    fontFamily: FONTS[0].v,
    fontAlign: 'center',
    showText: true,
    labelPos: 'bottom',
    rotation: 0,
    lineColor: '#000000',
    bgColor: '#ffffff',
    format: 'PNG',
    pdfEc: 2,
    printMode: 'fit',
    topTexts: [
      { text: '', size: 12, align: 'center', offset: 0 },
      { text: '', size: 12, align: 'center', offset: 0 },
      { text: '', size: 12, align: 'center', offset: 0 }
    ]
  };

  var state = loadState();
  var lastModel = null;
  var lastEncoded = null;
  var frame = null;
  var saveTimer = null;
  var printTimer = null;

  /* ---------------- 初始化 ---------------- */

  function loadState() {
    var s = JSON.parse(JSON.stringify(DEFAULTS));
    try {
      var raw = localStorage.getItem(STORE_KEY);
      if (raw) {
        var saved = JSON.parse(raw);
        Object.keys(s).forEach(function (k) {
          if (saved[k] !== undefined && saved[k] !== null) s[k] = saved[k];
        });
        if (!lib.get(saved.type)) s.type = DEFAULTS.type;
        if (!Array.isArray(s.topTexts) || s.topTexts.length !== 3) s.topTexts = DEFAULTS.topTexts;
      }
    } catch (e) { /* 忽略损坏的本地缓存 */ }
    return s;
  }

  function saveState() {
    clearTimeout(saveTimer);
    saveTimer = setTimeout(function () {
      try { localStorage.setItem(STORE_KEY, JSON.stringify(state)); } catch (e) { /* 隐私模式 */ }
    }, 400);
  }

  function buildTypeSelect() {
    var sel = $('type');
    lib.types.forEach(function (t) {
      var opt = document.createElement('option');
      opt.value = t.id;
      opt.textContent = t.label;
      sel.appendChild(opt);
    });
    sel.value = state.type;
  }

  function buildFontSelect() {
    var sel = $('fontFamily');
    FONTS.forEach(function (f) {
      var opt = document.createElement('option');
      opt.value = f.v;
      opt.textContent = f.t;
      sel.appendChild(opt);
    });
    sel.value = state.fontFamily;
  }

  function buildTopLines() {
    var host = $('topLines');
    host.innerHTML = '';
    state.topTexts.forEach(function (line, i) {
      var box = document.createElement('div');
      box.className = 'top-line';
      box.innerHTML =
        '<div class="top-line-head"><span>第 ' + (i + 1) + ' 行</span>' +
        '<button type="button" data-clear="' + i + '">清空</button></div>' +
        '<input type="text" id="topText' + i + '" spellcheck="false" placeholder="例如：品名 / 规格 / 批号">' +
        '<div class="row2">' +
        '  <div class="field"><label for="topSize' + i + '">字号</label>' +
        '    <div class="num"><input id="topSize' + i + '" type="number" min="6" max="120" step="1"><span>px</span></div></div>' +
        '  <div class="field"><label for="topAlign' + i + '">对齐</label>' +
        '    <select id="topAlign' + i + '"><option value="left">左对齐</option>' +
        '    <option value="center">居中</option><option value="right">右对齐</option></select></div>' +
        '</div>' +
        '<div class="range-row"><span>位置微调</span>' +
        '<input type="range" id="topOffset' + i + '" min="-100" max="100" step="1">' +
        '<span id="topOffsetVal' + i + '">0</span></div>';
      host.appendChild(box);

      $('topText' + i).value = line.text;
      $('topSize' + i).value = line.size;
      $('topAlign' + i).value = line.align;
      $('topOffset' + i).value = line.offset;
      $('topOffsetVal' + i).textContent = line.offset;
    });
  }

  function syncForm() {
    $('type').value = state.type;
    $('data').value = state.data;
    $('scale').value = state.scale;
    $('thickness').value = state.thickness;
    $('dpi').value = state.dpi;
    $('margin').value = state.margin;
    $('labelPos').value = state.labelPos;
    $('fontSize').value = state.fontSize;
    $('fontFamily').value = state.fontFamily;
    $('fontAlign').value = state.fontAlign;
    $('showText').checked = state.showText;
    $('showTextLabel').textContent = state.showText ? '显示' : '隐藏';    $('lineColor').value = normalizeHex(state.lineColor);
    $('lineColorHex').value = normalizeHex(state.lineColor);
    $('bgColor').value = normalizeHex(state.bgColor);
    $('bgColorHex').value = normalizeHex(state.bgColor);
    $('rotation').value = String(state.rotation);
    $('pdfEc').value = String(state.pdfEc);
    var radios = document.querySelectorAll('input[name="format"]');
    for (var i = 0; i < radios.length; i++) {
      radios[i].checked = radios[i].value === state.format;
    }
    $('typeHint').textContent = lib.get(state.type).hint;
    applyTypeUi();
  }

  /** 二维条码不需要“高度”，PDF417 才显示容错等级 */
  function applyTypeUi() {
    var type = lib.get(state.type);
    var is2d = type.kind === '2d';
    $('thickness').disabled = is2d;
    var field = $('thickness').closest('.field');
    if (field) field.classList.toggle('is-disabled', is2d);
    $('pdfEcField').hidden = state.type !== 'pdf417';
  }

  function normalizeHex(v) {
    var h = String(v || '').trim().replace(/^#/, '');
    if (/^[0-9a-f]{3}$/i.test(h)) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
    if (!/^[0-9a-f]{6}$/i.test(h)) return '#000000';
    return '#' + h.toLowerCase();
  }

  /* ---------------- 状态读取 ---------------- */

  function numValue(el, min, max, fallback) {
    var v = parseFloat(el.value);
    if (isNaN(v)) return fallback;
    return Math.min(max, Math.max(min, v));
  }

  function collect() {
    state.scale = numValue($('scale'), 1, 10, DEFAULTS.scale);
    state.thickness = numValue($('thickness'), 1, 200, DEFAULTS.thickness);
    state.dpi = Math.round(numValue($('dpi'), 72, 1200, DEFAULTS.dpi));
    state.margin = numValue($('margin'), 0, 20, DEFAULTS.margin);
    state.fontSize = Math.round(numValue($('fontSize'), 6, 120, DEFAULTS.fontSize));
    state.labelPos = $('labelPos').value;
    state.fontFamily = $('fontFamily').value;
    state.fontAlign = $('fontAlign').value;
    state.showText = $('showText').checked;
    state.rotation = parseInt($('rotation').value, 10) || 0;
    state.pdfEc = parseInt($('pdfEc').value, 10) || 0;

    state.topTexts = state.topTexts.map(function (line, i) {
      return {
        text: $('topText' + i).value,
        size: Math.round(numValue($('topSize' + i), 6, 120, 12)),
        align: $('topAlign' + i).value,
        offset: parseInt($('topOffset' + i).value, 10) || 0
      };
    });
  }

  function buildModel(enc) {
    var model = {
      text: enc.text,
      scale: state.scale,
      thickness: state.thickness,
      fontSize: state.fontSize,
      margin: state.margin,
      showText: state.showText,
      labelPos: state.labelPos,
      fontFamily: state.fontFamily,
      fontAlign: state.fontAlign,
      topTexts: state.topTexts,
      rotation: state.rotation,
      lineColor: state.lineColor,
      bgColor: state.bgColor,
      bearer: !!enc.bearer
    };
    if (enc.matrix) model.matrix = enc.matrix;
    else model.bits = enc.bits;
    return model;
  }

  /* ---------------- 渲染 ---------------- */

  function scheduleRender() {
    if (frame) return;
    frame = window.requestAnimationFrame(function () {
      frame = null;
      refresh(false);
    });
  }

  function refresh(animate) {
    var enc;
    try {
      enc = lib.encode(state.type, state.data, { pdfEc: state.pdfEc });
    } catch (err) {
      fail(err.message);
      return;
    }

    var hint = $('dataHint');
    hint.className = 'field-hint';
    hint.textContent = enc.note || '';

    var model = buildModel(enc);
    lastModel = model;
    lastEncoded = enc;
    $('download').disabled = false;
    $('print').disabled = false;
    $('preview').style.display = '';
    $('placeholder').style.display = 'none';

    var sheet = $('sheet');
    var cs = window.getComputedStyle(sheet);
    var availW = Math.max(120, sheet.clientWidth - parseFloat(cs.paddingLeft) -
      parseFloat(cs.paddingRight) - 2);
    var availH = Math.max(140, Math.min(360, window.innerHeight * 0.44));
    var dpi = R.fitDpi(model, availW, availH);
    var dpr = Math.min(2, window.devicePixelRatio || 1);
    var L = R.render($('preview'), model, dpi, dpr);
    // 窄屏时允许等比缩小显示，避免条码被裁切
    if (L.outW > availW) {
      var k = availW / L.outW;
      $('preview').style.width = Math.floor(L.outW * k) + 'px';
      $('preview').style.height = Math.floor(L.outH * k) + 'px';
    }

    updateReadout(model);
    if (animate) sweep();
    saveState();
    schedulePrintSheet();
  }

  /**
   * 打印容器：放一份按毫米定尺寸的矢量 SVG。
   * 铺满纸张与实际尺寸两种模式靠 body 上的 class 切换打印样式。
   */
  function updatePrintSheet() {
    var host = $('printSheet');
    if (!host) return;
    if (!lastModel) {
      host.innerHTML = '';
      return;
    }
    try {
      host.innerHTML = EXPORT.svgForPrint(lastModel, state.dpi).svg;
    } catch (e) {
      host.innerHTML = '';
    }
  }

  function applyPrintMode(mode, persist) {
    state.printMode = mode === 'actual' ? 'actual' : 'fit';
    document.body.classList.toggle('print-fit', state.printMode === 'fit');
    document.body.classList.toggle('print-actual', state.printMode === 'actual');
    var radios = document.querySelectorAll('input[name="printMode"]');
    for (var i = 0; i < radios.length; i++) {
      radios[i].checked = radios[i].value === state.printMode;
    }
    if (persist) saveState();
  }

  function openPrintModal() {
    if (!lastModel) return;
    applyPrintMode(state.printMode, false);
    $('printModal').hidden = false;
    renderPrintPreview();
    $('printGo').focus();
  }

  function closePrintModal() {
    $('printModal').hidden = true;
    $('print').focus();
  }

  /** 在 A4 示意纸上按比例画出条码，让用户先看到打印结果（用百分比，不依赖测量） */
  function renderPrintPreview() {
    if (!lastModel || $('printModal').hidden) return;
    var p;
    try {
      p = EXPORT.svgForPrint(lastModel, state.dpi);
    } catch (e) {
      return;
    }
    var label = $('paperLabel');
    label.innerHTML = p.svg;
    var svg = label.querySelector('svg');
    if (!svg) return;

    var PAGE_W = 210;
    var PAGE_H = 297;
    var mmW = p.mmW;
    var mmH = p.mmH;

    if (state.printMode === 'fit') {
      var k = Math.min((PAGE_W - 16) / mmW, (PAGE_H - 16) / mmH);
      mmW *= k;
      mmH *= k;
    }

    label.style.width = (mmW / PAGE_W * 100).toFixed(3) + '%';
    label.style.height = (mmH / PAGE_H * 100).toFixed(3) + '%';
    svg.style.width = '100%';
    svg.style.height = '100%';

    $('printCaption').textContent = (state.printMode === 'fit' ? '铺满纸张：' : '实际尺寸：') +
      mmW.toFixed(1) + ' × ' + mmH.toFixed(1) + ' mm · A4 示意图';
    $('printTip').textContent = state.printMode === 'fit'
      ? '铺满纸张会把条码等比放大到页面可打印区域，实物尺寸随之变化；标签打印请选实际尺寸。'
      : '实际尺寸按毫米原样输出，适合标签纸；打在 A4 上会显得小。';
  }

  function schedulePrintSheet() {
    clearTimeout(printTimer);
    printTimer = setTimeout(updatePrintSheet, 500);
  }

  function fail(message) {
    var hint = $('dataHint');
    var type = lib.get(state.type);
    hint.className = 'field-hint error';
    hint.innerHTML = '';
    hint.appendChild(document.createTextNode(message + ' · '));
    var btn = document.createElement('button');
    btn.type = 'button';
    btn.textContent = '填入示例 ' + type.sample;
    btn.addEventListener('click', function () {
      state.data = type.sample;
      $('data').value = type.sample;
      refresh(true);
    });
    hint.appendChild(btn);

    lastModel = null;
    $('preview').style.display = 'none';
    var ph = $('placeholder');
    ph.style.display = '';
    ph.textContent = '当前数据无法编码，请按左侧提示修改';
    $('readout').textContent = '';
    $('download').disabled = true;
    $('print').disabled = true;
    saveState();
  }

  function updateReadout(model) {
    // 按导出 dpi 单独算一遍版面，避免用预览画布的像素冒充导出尺寸
    var L = R.layout(model, state.dpi);
    var rotated = state.rotation % 180 !== 0;
    var w = rotated ? L.height : L.width;
    var h = rotated ? L.width : L.height;
    var dpi = state.dpi;
    var mmW = (w / dpi * 25.4).toFixed(1);
    var mmH = (h / dpi * 25.4).toFixed(1);
    var modules = model.matrix
      ? model.matrix.cols + ' × ' + model.matrix.rows
      : String(model.bits.length);
    var moduleMm = L.ppm / dpi * 25.4;
    var warn = moduleMm < 0.2
      ? ' · <span class="warn" title="打印后每个模块不到 0.2 mm，扫码成功率会下降，建议加大模块宽度">模块偏窄</span>'
      : '';
    $('readout').innerHTML = modules + ' 模块 · ' + mmW + ' × ' + mmH +
      ' mm · ' + w + ' × ' + h + ' px · ' + dpi + ' dpi' + warn;
  }

  function sweep() {
    var sheet = $('sheet');
    sheet.classList.remove('sweep');
    void sheet.offsetWidth;
    sheet.classList.add('sweep');
  }

  /* ---------------- 事件 ---------------- */

  function bind() {
    var panel = document.querySelector('.panel');

    panel.addEventListener('input', function (e) {
      var id = e.target.id;

      if (id === 'data') state.data = e.target.value;
      if (id === 'lineColor' || id === 'bgColor') {
        state[id] = e.target.value;
        $(id + 'Hex').value = e.target.value.toUpperCase();
      }
      if (id === 'lineColorHex' || id === 'bgColorHex') {
        var key = id === 'lineColorHex' ? 'lineColor' : 'bgColor';
        var v = e.target.value.trim();
        if (/^#?[0-9a-f]{6}$/i.test(v)) {
          state[key] = normalizeHex(v);
          $(key).value = state[key];
        }
      }
      if (/^topOffset\d$/.test(id)) {
        $('topOffsetVal' + id.slice(9)).textContent = e.target.value;
      }

      collect();
      scheduleRender();
    });

    panel.addEventListener('change', function (e) {
      var id = e.target.id;

      if (id === 'type') {
        state.type = e.target.value;
        $('typeHint').textContent = lib.get(state.type).hint;
        applyTypeUi();
        var probe = null;
        try { probe = lib.encode(state.type, state.data, { pdfEc: state.pdfEc }); } catch (err) { probe = null; }
        if (!probe) {
          state.data = lib.get(state.type).sample;
          $('data').value = state.data;
        }
        collect();
        refresh(true);
        return;
      }

      if (id === 'showText') {
        $('showTextLabel').textContent = e.target.checked ? '显示' : '隐藏';
      }

      collect();
      scheduleRender();
    });

    panel.addEventListener('click', function (e) {
      var clear = e.target.getAttribute && e.target.getAttribute('data-clear');
      if (clear !== null && clear !== undefined) {
        var i = parseInt(clear, 10);
        state.topTexts[i].text = '';
        $('topText' + i).value = '';
        collect();
        scheduleRender();
      }
    });

    var radios = document.querySelectorAll('input[name="format"]');
    for (var i = 0; i < radios.length; i++) {
      radios[i].addEventListener('change', function (e) {
        state.format = e.target.value;
        saveState();
      });
    }

    $('download').addEventListener('click', function () {
      if (!lastModel) return;
      var btn = this;
      var label = btn.textContent;
      btn.disabled = true;
      btn.textContent = '生成中…';
      var done = function (msg) {
        btn.disabled = false;
        btn.textContent = label;
        note(msg || ('已导出 ' + state.format));
      };
      var failCb = function () {
        btn.disabled = false;
        btn.textContent = label;
        note('导出失败，请改用其他格式重试');
      };
      try {
        var p = EXPORT.download(state.format, lastModel, state.dpi, state.data);
        if (p && p.then) p.then(done).catch(failCb);
        else done();
      } catch (e) {
        failCb();
      }
    });

    $('print').addEventListener('click', openPrintModal);

    $('printClose').addEventListener('click', closePrintModal);
    $('printCancel').addEventListener('click', closePrintModal);
    $('printModal').addEventListener('click', function (e) {
      if (e.target === this) closePrintModal();
    });
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && !$('printModal').hidden) closePrintModal();
    });

    var modeRadios = document.querySelectorAll('input[name="printMode"]');
    for (var mi = 0; mi < modeRadios.length; mi++) {
      modeRadios[mi].addEventListener('change', function (e) {
        applyPrintMode(e.target.value, true);
        renderPrintPreview();
      });
    }

    $('printGo').addEventListener('click', function () {
      if (!lastModel) return;
      updatePrintSheet();
      closePrintModal();
      note('打印在对话框里选 100% 缩放');
      setTimeout(function () { window.print(); }, 80);
    });

    window.addEventListener('beforeprint', function () {
      applyPrintMode(state.printMode, false);
      updatePrintSheet();
    });

    var resizeTimer = null;
    window.addEventListener('resize', function () {
      clearTimeout(resizeTimer);
      resizeTimer = setTimeout(function () {
        refresh(false);
        renderPrintPreview();
      }, 150);
    });

    var sheet = $('sheet');
    sheet.addEventListener('animationend', function (e) {
      if (e.animationName === 'sweep') sheet.classList.remove('sweep');
    });
  }

  var noteTimer = null;
  function note(text) {
    var el = $('stageNote');
    el.dataset.original = el.dataset.original || el.textContent;
    el.textContent = text;
    clearTimeout(noteTimer);
    noteTimer = setTimeout(function () {
      el.textContent = el.dataset.original;
    }, 2600);
  }

  /* ---------------- 启动 ---------------- */

  buildTypeSelect();
  buildFontSelect();
  buildTopLines();
  syncForm();
  applyPrintMode(state.printMode, false);
  bind();
  refresh(false);
  setTimeout(function () { sweep(); }, 260);
})();
