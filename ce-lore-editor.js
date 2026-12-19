/* Visual lore editor: retains MiniMessage source and stages ascent variants until Save. */
(function (root) {
  'use strict';
  var active = null, MIME = 'application/x-choteneditor-image';
  function t(key, fallback) {
    var value = root.I18N && root.I18N.t('loreEditor.' + key);
    return value && value !== 'loreEditor.' + key ? value : fallback;
  }
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function open(value, options, callback) {
    options = options || {};
    if (active) { active.win.el.dispatchEvent(new MouseEvent('mousedown', { bubbles: true })); return active.win; }
    var M = root.CELoreModel, P = root.CEPreview, tools = root.CETextTools, api = root.tauriAPI;
    if (!M || !P || !tools || !root.WindowManager) return null;
    var tooltip = options.tooltip && options.tooltip();
    var tooltipRenderer = P._tooltipInternals, tooltipSprites = null;
    var hasTooltip = !!(tooltip && root.CETooltip && tooltipRenderer);
    var model = new M.Model(value), selected = null, images = {}, pack = null, ready = false, busy = false;
    var project = tools.emptyProject(), resourceError = '', loading = false;
    var undo = [], redo = [], boxes = [], rows = [], drag = null, scale = 3, closed = false, renderId = 0;
    var originX = 32, originY = 32, variantPaths = Object.create(null);
    var content = document.createElement('div');
    content.className = 'le-content';
    content.innerHTML =
      '<div class="le-intro">' + esc(t('intro', '保留 MiniMessage 标签。将左侧字体符号拖入行内，拖动预览中的符号调整位置。')) + '</div>' +
      '<div class="le-workspace"><aside class="le-library">' +
        '<label class="le-label" for="le-search">' + esc(t('symbols', '字体符号')) + '</label>' +
        '<input id="le-search" class="le-input" type="search" placeholder="' + esc(t('search', '搜索符号 ID')) + '">' +
        '<div id="le-glyphs" class="le-glyphs" role="list"></div>' +
        '<button type="button" class="mini-btn" id="le-more" hidden>' + esc(t('more', '加载更多')) + '</button>' +
      '</aside><main class="le-main">' +
        '<div class="le-preview-header"><span class="le-label">' + esc(t('preview', 'Lore 预览')) + '</span>' +
          '<div class="le-preview-controls">' +
            (hasTooltip ? '<label><input type="checkbox" id="le-tooltip" checked> ' + esc(t('itemTooltip', '物品提示')) + '</label>' : '') +
            '<label><input type="checkbox" id="le-globals" checked> ' + esc(tools.t('resolveGlobals', '展开全局变量')) + '</label>' +
            '<label>' + esc(t('zoom', '缩放')) + ' <select id="le-zoom" class="le-input"><option value="2">2×</option><option value="3" selected>3×</option><option value="4">4×</option></select></label>' +
            '<button type="button" class="mini-btn mini-btn-sm" id="le-refresh">' + esc(tools.t('reload', '刷新资源')) + '</button>' +
          '</div></div>' +
        '<div class="le-stage" id="le-stage"><canvas id="le-canvas" tabindex="0" aria-label="' + esc(t('canvas', '拖入字体符号；选中符号后可拖动或用方向键微调')) + '"></canvas></div>' +
        '<div class="ct-issues" id="le-tooltip-status" role="status" hidden></div>' +
        '<div class="ct-issues" id="le-issues" role="status" hidden></div>' +
        '<div class="le-selection"><span id="le-selected">' + esc(t('select', '点击预览中的符号以调整偏移')) + '</span>' +
          '<label>shift X <input id="le-x" class="le-input le-number" type="number" step="1" min="-8192" max="8192" disabled></label>' +
          '<label>' + esc(t('vertical', '垂直 Y')) + ' <input id="le-y" class="le-input le-number" type="number" step="1" min="-4096" max="4096" disabled></label>' +
          '<button type="button" class="mini-btn" id="le-reset" disabled>' + esc(t('reset', '重置偏移')) + '</button></div>' +
        '<div class="le-source-header"><label class="le-label" for="le-source">' + esc(t('source', 'MiniMessage 源文本（每行一条 lore）')) + '</label>' +
          '<button type="button" class="mini-btn" id="le-mini">' + esc(t('format', '编辑当前行格式')) + '</button></div>' +
        '<div id="le-tools"></div>' +
        '<textarea id="le-source" class="le-input le-source" spellcheck="false"></textarea>' +
      '</main></div>' +
      '<section class="le-variants"' + (options.previewOnly ? ' style="display:none"' : '') + '><label class="le-check"><input type="checkbox" id="le-generate"> ' +
        esc(t('generate', '保存时自动创建 ascent 字体变体')) + '</label>' +
        '<div id="le-warning" class="le-warning" role="status"></div><div id="le-variants" class="le-variant-list"></div></section>' +
      '<div class="le-footer"><span id="le-status" role="status"></span>' +
        '<button type="button" class="mini-btn" id="le-cancel">' + esc(t('cancel', '取消')) + '</button>' +
        '<button type="button" class="mini-btn mini-btn-primary" id="le-save" disabled>' +
          esc(options.previewOnly ? t('applyPreview', '应用到预览') : t('save', '保存 Lore')) + '</button></div>';
    function el(id) { return content.querySelector('#le-' + id); }
    var source = el('source'), canvas = el('canvas'); source.value = model.text;
    var win = root.WindowManager.open({ title: t('title', '物品 Lore 编辑器') + (options.entryKey ? ' — ' + options.entryKey : ''),
      content: content, width: 1080, height: 800, minWidth: 640, minHeight: 520, className: 'cw-lore',
      onClose: function () { closed = true; drag = null; renderId++; if (active && active.win === win) active = null; } });
    active = { win: win };
    var picker = tools.mount(el('tools'), source, {
      project: function () {
        return Object.assign({}, project, { globals: tools.globalsFor(project, options, model.text) });
      },
      replace: function (start, end, value) {
        if (busy) return false;
        edit(function () { model.replace(start, end, value); });
      }
    });
    function status(message, error) { el('status').textContent = message || ''; el('status').classList.toggle('le-error', !!error); }
    function textSelection() { return { start: source.selectionStart, end: source.selectionEnd, direction: source.selectionDirection }; }
    function snapshot(selection) { return { model: model.snapshot(), selected: selected, selection: selection || textSelection() }; }
    function remember(state) { undo.push(state || snapshot()); if (undo.length > 100) undo.shift(); redo = []; }
    function changed(selection) {
      if (source.value !== model.text) source.value = model.text;
      if (selection) source.setSelectionRange(selection.start, selection.end, selection.direction);
      picker.syncShift(); status(''); paint(); inspect(); variants();
    }
    function edit(fn) { if (busy) return; remember(); fn(); changed(); }
    function travel(from, to) {
      if (busy || drag || !from.length) return;
      to.push(snapshot());
      var state = from.pop();
      model.restore(state.model);
      selected = state.selected;
      changed(state.selection);
    }
    function inspect() {
      var node = model.get(selected), x = node && model.shift(selected);
      el('selected').textContent = node ? node.imageId : t('select', '点击预览中的符号以调整偏移');
      el('x').disabled = el('y').disabled = el('reset').disabled = !node || busy;
      el('x').value = x ? x.value : ''; el('y').value = node ? node.dy : '';
    }
    function heightFor(node) {
      var base = M.resolveImage(images, node.imageId, node.row, node.col);
      if (!base.entry._img) return NaN;
      var frame = base.grid.rows === 1 && base.grid.cols === 1 && base.entry._frame;
      return frame ? frame.sh : Math.floor(base.entry._img.height / base.grid.rows);
    }
    function planFor(node) {
      var plan = M.variant(images, node, pack || { namespace: 'choteneditor', packRoot: '' }, heightFor(node));
      plan.path = variantPaths[plan.id] || plan.path;
      return plan;
    }
    function variants() {
      if (options.previewOnly) {
        el('save').disabled = busy || !ready;
        return;
      }
      var pending = model.nodes.filter(function (n) { return n.dy !== 0; }), box = el('variants');
      el('warning').textContent = pending.length ? t('verticalWarning', 'shift 只能左右偏移，原生不支持上下偏移。纵向位置需要修改 ascent。勾选自动创建后，保存时生成独立配置并替换本行引用；原符号保持不变。') :
        t('hint', '横向拖动写入 <shift:N>；Y 正值向下、负值向上。方向键微调，Shift + 方向键每次 10 像素。');
      el('warning').classList.toggle('is-pending', !!pending.length);
      box.textContent = '';
      var rendered = Object.create(null);
      pending.forEach(function (node) {
        var row = document.createElement('div'); row.className = 'le-variant';
        var plan, error; try { plan = planFor(node); } catch (e) { error = e.message; }
        if (plan && rendered[plan.id]) return;
        if (plan) rendered[plan.id] = true;
        row.innerHTML = '<span class="le-variant-name"></span><span class="le-variant-ascent"></span>' +
          '<input class="le-input le-path" type="text" aria-label="' + esc(t('path', '新字体配置保存路径')) + '">' +
          '<button type="button" class="mini-btn">' + esc(t('browse', '选择路径')) + '</button>';
        row.querySelector('.le-variant-name').textContent = node.imageId;
        row.querySelector('.le-variant-ascent').textContent = plan ? 'ascent = ' + plan.ascent : error;
        var input = row.querySelector('input'); input.value = plan ? plan.path : '';
        input.disabled = !el('generate').checked || busy || !plan || !pack;
        function updatePath(value) {
          variantPaths[plan.id] = value;
          input.title = value;
        }
        input.title = input.value;
        input.addEventListener('input', function () { updatePath(input.value); });
        var button = row.querySelector('button'); button.disabled = input.disabled || !api || !api.saveFile;
        button.addEventListener('click', async function () {
          try {
            var chosen = await api.saveFile({ title: t('path', '新字体配置保存路径'), defaultPath: input.value, filters: [{ name: 'YAML', extensions: ['yml', 'yaml'] }] });
            if (chosen && !closed && !busy) { updatePath(chosen); input.value = chosen; }
          } catch (e) { status(e.message, true); }
        });
        box.appendChild(row);
      });
      el('save').disabled = busy || !ready ||
        (!!pending.length && el('generate').checked && (!pack || !api || !api.ce || !api.ce.finishLoreSave));
      if (pending.length && !el('generate').checked && !el('status').classList.contains('le-error'))
        status(t('previewOnly', '未勾选自动创建：保存仅保留文本和水平 shift，垂直预览不会保存。'));
    }
    function makePreviewOptions(asTooltip) {
      var opts = tools.previewOptions(project, options, model.text, el('globals').checked);
      opts.style = { color: { r: 170, g: 0, b: 170, a: 1 }, italic: !!asTooltip };
      return opts;
    }
    var advance = P._internals.itemAdvance;
    function paint() {
      if (closed || !ready) return;
      try {
        var asTooltip = hasTooltip && el('tooltip').checked;
        var previewOptions = makePreviewOptions(asTooltip);
        var lines = model.text.split('\n'), layouts = [], minX = 0, maxX = 160, minY = -16, maxY = 36, offset = 0;
        var lineHeight = tooltipRenderer.LINE, textWidth = 0, lineCount = 0, baseY = 0;
        function addLayout(parsed) {
          layouts.push({ items: parsed.items, y: baseY });
          textWidth = Math.max(textWidth, parsed.width);
          lineCount += parsed.lines;
          baseY += parsed.lines * lineHeight;
        }
        if (asTooltip) {
          var name = root.CETooltip.nameLine(tooltip);
          addLayout(P.parseText(name.text, Object.assign({}, previewOptions, {
            style: { color: tooltipRenderer.color(name.color), italic: name.italic }
          })));
          baseY += tooltipRenderer.tooltipBox(0, 1).titleGap;
          tooltip.before.forEach(function (line) { addLayout(P.parseText(line, previewOptions)); });
        }
        var sourceNodes = new Map(model.nodes.map(function (node) { return [node.start, node]; }));
        var boundaries = new Set(model.atoms.map(function (atom) { return atom.end; }));
        boxes = []; rows = [];
        lines.forEach(function (line, index) {
          var parsed = P.parseText(line, previewOptions), x = 0, y = baseY;
          var row = { label: index + 1, y: y, carets: [{ x: 0, pos: offset }] };
          rows.push(row);
          function addCaret(pos) {
            if (boundaries.has(pos)) row.carets.push({ x: x, pos: pos });
          }
          parsed.items.forEach(function (item, itemIndex) {
            var start = offset + item.sourceStart, end = offset + item.sourceEnd;
            var next = parsed.items[itemIndex + 1];
            // Keep an adjacent shift attached to its glyph when inserting another one.
            if (item.kind === 'shift' && next && item.sourceEnd === next.sourceStart && sourceNodes.has(end))
              boundaries.delete(end);
            if (!itemIndex || parsed.items[itemIndex - 1].sourceStart !== item.sourceStart) addCaret(start);
            if (item.kind === 'break') {
              // A reference that renders several rows still has only two source boundaries.
              if (itemIndex && parsed.items[itemIndex - 1].sourceStart === item.sourceStart) addCaret(end);
              x = 0; y += lineHeight;
              row = { y: y, carets: [{ x: x, pos: next && next.sourceStart === item.sourceStart ? start : end }] };
              rows.push(row);
              return;
            }
            if (item.kind === 'image' || item.kind === 'glyph') {
              var node = sourceNodes.get(offset + item.sourceStart);
              if (node && (item.kind === 'image' ? node.font || node.imageId !== item.id :
                !node.font || node.raw.codePointAt(0) !== item.cp)) node = null;
              var glyph = item.kind === 'glyph' ? P._internals.glyphFor(item.cp, item.style.font) : null;
              var info = item.info || (glyph && { width: glyph.w, height: glyph.h, ascent: glyph.ascent }) || { width: 7, height: 8, ascent: 7 };
              if (node && node.dy && item.info) item.info = Object.assign({}, item.info, { ascent: item.info.ascent - node.dy });
              if (node && node.font) item._leDy = node.dy;
              var top = y - info.ascent + (node ? node.dy : 0);
              if (node) boxes.push({ key: node.key, x: x, y: top, w: Math.max(3, info.width), h: Math.max(4, info.height), row: index });
              minY = Math.min(minY, top); maxY = Math.max(maxY, top + info.height);
            }
            x += advance(item); minX = Math.min(minX, x); maxX = Math.max(maxX, x);
            if (!next || next.sourceStart !== item.sourceStart) addCaret(end);
          });
          addLayout(parsed);
          offset += line.length + 1;
        });
        if (asTooltip) tooltip.after.forEach(function (line) { addLayout(P.parseText(line, previewOptions)); });
        var tooltipBox = asTooltip ? tooltipRenderer.tooltipBox(textWidth, lineCount) : null;
        maxX = Math.max(maxX, textWidth, tooltipBox ? textWidth + tooltipBox.inset : 0);
        maxY = Math.max(maxY, baseY + (tooltipBox ? tooltipBox.inset + 5 : 12));
        if (!drag) { originX = Math.max(32, 12 - minX); originY = Math.max(24, 12 - minY); }
        var width = Math.min(8192, Math.ceil(Math.max(240, maxX + originX + 24) * scale));
        var height = Math.min(8192, Math.ceil(Math.max(85, maxY + originY + 12) * scale));
        canvas.width = width; canvas.height = height; canvas.style.width = width + 'px'; canvas.style.height = height + 'px';
        var ctx = canvas.getContext('2d'); ctx.scale(scale, scale); ctx.imageSmoothingEnabled = false;
        ctx.fillStyle = '#100b18'; ctx.fillRect(0, 0, width / scale, height / scale);
        if (tooltipBox) {
          tooltipRenderer.drawTooltipBackground(ctx, tooltipSprites, originX - tooltipBox.inset,
            originY - tooltipBox.inset - 7, tooltipBox, tooltip.data.rarity);
        }
        rows.forEach(function (row) {
          if (row.label) {
            ctx.fillStyle = '#51445c'; ctx.font = '4px monospace'; ctx.fillText(String(row.label), 3, originY + row.y);
          }
          if (asTooltip) return;
          ctx.strokeStyle = '#ffffff0c'; ctx.lineWidth = 1 / scale; ctx.beginPath();
          ctx.moveTo(originX, originY + row.y + 2); ctx.lineTo(width / scale - 8, originY + row.y + 2); ctx.stroke();
        });
        layouts.forEach(function (line) {
          var x = originX, y = originY + line.y;
          line.items.forEach(function (item) {
            if (item.kind === 'break') { x = originX; y += lineHeight; return; }
            P._internals.drawItems(ctx, [item], x, y + (item._leDy || 0), previewOptions); x += advance(item);
          });
        });
        boxes.forEach(function (box) {
          if (asTooltip && box.key !== selected) return;
          ctx.strokeStyle = box.key === selected ? '#f7bc62' : '#9c88ff88'; ctx.lineWidth = 1 / scale;
          ctx.strokeRect(originX + box.x - 1, originY + box.y - 1, box.w + 2, box.h + 2);
        });
        if (!model.text && !asTooltip) { ctx.fillStyle = '#b6a7be'; ctx.font = '5px sans-serif'; ctx.fillText(t('emptyLine', '将符号拖到这里，或在下方输入文本'), originX, originY); }
        var tooltipStatus = el('tooltip-status');
        var missing = asTooltip && (!tooltipSprites || !tooltipSprites.bg || !tooltipSprites.frame);
        tooltipStatus.hidden = !missing;
        tooltipStatus.textContent = missing ? t('tooltipMissing', '提示样式贴图缺失') + ' · ' + (tooltip.style || 'minecraft:default') : '';
        tools.showIssues(el('issues'), previewOptions.textIssues, resourceError);
      } catch (e) { status(e.message, true); }
    }
    function point(event) { var rect = canvas.getBoundingClientRect(); return { x: (event.clientX - rect.left) / scale - originX, y: (event.clientY - rect.top) / scale - originY }; }
    function hit(event) { var p = point(event); return boxes.slice().reverse().find(function (b) { return p.x >= b.x - 2 && p.x <= b.x + b.w + 2 && p.y >= b.y - 2 && p.y <= b.y + b.h + 2; }); }
    function caretAt(event) {
      if (!rows.length) return 0;
      var p = point(event), row = rows.reduce(function (best, r) { return Math.abs(r.y - 3 - p.y) < Math.abs(best.y - 3 - p.y) ? r : best; }, rows[0]);
      return row.carets.reduce(function (best, caret) {
        return Math.abs(caret.x - p.x) < Math.abs(best.x - p.x) ? caret : best;
      }).pos;
    }
    canvas.addEventListener('pointerdown', function (event) {
      if (busy || !ready || event.button !== 0) return;
      var box = hit(event); selected = box ? box.key : null; inspect(); paint();
      if (box) {
        event.preventDefault(); canvas.focus();
        drag = { key: box.key, pointer: event.pointerId, x: event.clientX, y: event.clientY,
          shift: model.shift(box.key).value, dy: model.get(box.key).dy, before: snapshot() };
        canvas.setPointerCapture(event.pointerId);
      } else { var caret = caretAt(event); source.focus(); source.setSelectionRange(caret, caret); picker.syncShift(); }
    });
    canvas.addEventListener('pointermove', function (event) {
      if (busy) return;
      if (!drag || drag.pointer !== event.pointerId) { canvas.style.cursor = hit(event) ? 'move' : 'text'; return; }
      var shift = drag.shift + Math.round((event.clientX - drag.x) / scale);
      if (shift !== model.shift(drag.key).value) model.setShift(drag.key, shift);
      model.setVertical(drag.key, drag.dy + (event.clientY - drag.y) / scale); changed();
    });
    function endDrag(event) {
      if (!drag || drag.pointer !== event.pointerId) return;
      var before = drag.before;
      var cancelled = event.type === 'pointercancel';
      if (cancelled) model.restore(before.model);
      else if (before.model.text !== model.text || model.get(drag.key).dy !== drag.dy) remember(before);
      drag = null;
      if (canvas.hasPointerCapture(event.pointerId)) canvas.releasePointerCapture(event.pointerId);
      changed(cancelled ? before.selection : null);
    }
    canvas.addEventListener('pointerup', endDrag); canvas.addEventListener('pointercancel', endDrag);
    canvas.addEventListener('keydown', function (event) {
      if (!model.get(selected) || !/^Arrow/.test(event.key)) return;
      event.preventDefault(); var step = event.shiftKey ? 10 : 1;
      edit(function () {
        if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') model.setShift(selected, model.shift(selected).value + (event.key === 'ArrowLeft' ? -step : step));
        else model.setVertical(selected, model.get(selected).dy + (event.key === 'ArrowUp' ? -step : step));
      });
    });
    function insertGlyph(id, row, col, position) {
      if (busy || !ready) return;
      var range = position == null ? tools.selectionRange(source, model.atoms) : { start: position, end: position };
      var start = range.start, end = range.end;
      var tag = M.imageTag(id, row, col);
      edit(function () { model.replace(start, end, tag); selected = (model.nodes.find(function (n) { return n.start === start; }) || {}).key; });
      source.focus(); source.setSelectionRange(start + tag.length, start + tag.length);
      picker.syncShift();
    }
    canvas.addEventListener('dragover', function (event) { if (!busy && Array.from(event.dataTransfer.types).includes(MIME)) { event.preventDefault(); event.dataTransfer.dropEffect = 'copy'; } });
    canvas.addEventListener('drop', function (event) {
      if (busy) return;
      try {
        var data = JSON.parse(event.dataTransfer.getData(MIME));
        if (!images[data.id]) return;
        event.preventDefault(); insertGlyph(data.id, data.row, data.col, caretAt(event));
      } catch (_) {}
    });
    var shown = 0, library = [];
    function buildLibrary(reset) {
      if (reset) { shown = 0; el('glyphs').textContent = ''; }
      var query = el('search').value.toLowerCase(), filtered = library.filter(function (g) { return g.id.toLowerCase().includes(query); });
      var thumbnailOptions = tools.previewOptions(project, options, model.text, true);
      filtered.slice(shown, shown + 80).forEach(function (glyph) {
        var button = document.createElement('button'); button.type = 'button'; button.className = 'le-glyph'; button.draggable = true;
        button.setAttribute('role', 'listitem'); button.title = M.imageTag(glyph.id, glyph.row, glyph.col);
        var thumb = document.createElement('canvas'); thumb.width = 48; thumb.height = 40; button.appendChild(thumb);
        var label = document.createElement('span'); label.textContent = glyph.id + (glyph.row != null ? ' [' + glyph.row + ',' + glyph.col + ']' : ''); button.appendChild(label);
        try {
          var parsed = P.parseText(M.imageTag(glyph.id, glyph.row, glyph.col), thumbnailOptions), info = parsed.items[0] && parsed.items[0].info;
          var ctx = thumb.getContext('2d'), z = Math.min(3, 40 / ((info && info.width) || 8), 30 / ((info && info.height) || 8));
          ctx.scale(z, z); P._internals.drawItems(ctx, parsed.items, 4 / z, 4 / z + ((info && info.ascent) || 7), { shadow: false });
          if (!info || !info.img) button.classList.add('is-missing');
        } catch (_) { button.classList.add('is-missing'); }
        button.addEventListener('dragstart', function (event) {
          if (busy) { event.preventDefault(); return; }
          event.dataTransfer.setData(MIME, JSON.stringify(glyph));
          event.dataTransfer.setData('text/plain', M.imageTag(glyph.id, glyph.row, glyph.col)); event.dataTransfer.effectAllowed = 'copy';
        });
        button.addEventListener('click', function () { insertGlyph(glyph.id, glyph.row, glyph.col); });
        el('glyphs').appendChild(button);
      });
      shown += 80; el('more').hidden = shown >= filtered.length;
      if (!filtered.length) el('glyphs').textContent = t('noSymbols', '未找到符号。请先打开 CraftEngine 资源包中的配置。');
    }
    var sourceEdit;
    source.addEventListener('beforeinput', function (event) {
      if (event.cancelable && (event.inputType === 'historyUndo' || event.inputType === 'historyRedo')) {
        event.preventDefault();
        if (event.inputType === 'historyUndo') travel(undo, redo);
        else travel(redo, undo);
        return;
      }
      sourceEdit = textSelection();
    });
    source.addEventListener('input', function (event) {
      var selection = sourceEdit, range = selection && Object.assign({}, selection); sourceEdit = null;
      if (busy) return;
      // A collapsed Backspace/Delete selection expands during the browser edit.
      if (range && range.start === range.end && /^delete/.test(event.inputType)) {
        range.start = source.selectionStart;
        range.end = range.start + model.text.length - source.value.length;
      }
      remember(snapshot(selection)); model.setText(source.value, range);
      selected = model.get(selected) ? selected : null; status(''); paint(); inspect(); variants();
    });
    el('search').addEventListener('input', function () { buildLibrary(true); }); el('more').addEventListener('click', function () { buildLibrary(false); });
    el('generate').addEventListener('change', function () { status(''); variants(); });
    el('zoom').addEventListener('change', function () { scale = Number(this.value); paint(); });
    el('globals').addEventListener('change', paint);
    if (hasTooltip) el('tooltip').addEventListener('change', paint);
    el('refresh').addEventListener('click', function () { void reloadProject(true); });
    el('x').addEventListener('change', function () { var n = Number(this.value); edit(function () { model.setShift(selected, n); }); });
    el('y').addEventListener('change', function () { var n = Number(this.value); edit(function () { model.setVertical(selected, n); }); });
    el('reset').addEventListener('click', function () { edit(function () { model.setShift(selected, 0); model.setVertical(selected, 0); }); });
    el('mini').addEventListener('click', function () {
      if (busy || !root.MiniMessageEditor) return;
      var caret = source.selectionStart, start = caret ? model.text.lastIndexOf('\n', caret - 1) + 1 : 0;
      var end = model.text.indexOf('\n', caret);
      if (end === -1) end = model.text.length;
      var original = model.text, line = original.slice(start, end);
      root.MiniMessageEditor.open(line, function (out) {
        if (out == null || out === line) return;
        edit(function () { model.replace(start, end, out, true); });
      }, { file: options.file, globals: options.globals,
        canApply: function () { return !closed && !busy && model.text === original && (!options.canApply || options.canApply()); }
      });
    });
    content.addEventListener('keydown', function (event) {
      if ((event.target === source || event.target === canvas) && (event.ctrlKey || event.metaKey)) {
        if (event.key.toLowerCase() === 'z') { event.preventDefault(); travel(event.shiftKey ? redo : undo, event.shiftKey ? undo : redo); }
        if (event.key.toLowerCase() === 'y') { event.preventDefault(); travel(redo, undo); }
      }
      if ((event.ctrlKey || event.metaKey) && event.key === 'Enter') { event.preventDefault(); if (!el('save').disabled) save(); }
    });
    async function save() {
      if (busy || el('save').disabled) return;
      busy = true; source.readOnly = true; content.classList.add('is-saving'); el('cancel').disabled = true;
      win.el.querySelector('.cw-close').disabled = true;
      el('generate').disabled = true; inspect(); variants();
      var saveId = null, applied = false;
      async function finishSave() {
        if (saveId == null) return;
        var id = saveId; saveId = null;
        var result = await api.ce.finishLoreSave(id, applied);
        if (!result.success) throw new Error(result.error);
      }
      try {
        if (options.canApply && !options.canApply()) throw new Error(t('stale', '原物品或 Lore 已改变，请关闭并重新打开编辑器。'));
        if (closed) return;
        var pending = !options.previewOnly && el('generate').checked ? model.nodes.filter(function (n) { return n.dy !== 0; }) : [], results = [];
        if (pending.length) {
          status(t('saving', '正在创建字体配置…'));
          var response = await api.ce.saveLoreVariants({ file: options.file, requests: pending.map(function (node) {
            var plan = planFor(node);
            return { key: node.key, id: plan.id, imageId: node.imageId, row: node.row, col: node.col, dy: node.dy, height: plan.height, path: plan.path, definition: plan.definition };
          }) });
          if (!response || !response.success) throw new Error(response && response.error || t('saveFailed', '字体配置保存失败'));
          results = response.results; saveId = response.saveId;
        }
        if (closed || (options.canApply && !options.canApply()))
          throw new Error(t('stale', '原物品或 Lore 已改变，请关闭并重新打开编辑器。'));
        var out = model.savedText(results);
        if (callback) await callback(out);
        applied = true;
        await finishSave();
        if (results.length) {
          var updatedImages = Object.assign({}, P.getProjectData().images);
          results.forEach(function (r) { updatedImages[r.id] = images[r.id] || r.definition; });
          P.setImages(updatedImages);
          if (root._ceElem && root._ceElem.rescan) root._ceElem.rescan(options.file);
          if (typeof root.refreshTree === 'function') root.refreshTree();
        }
        win.close();
      } catch (e) {
        var error = e.message;
        try { await finishSave(); } catch (cleanupError) { error += '; ' + cleanupError.message; }
        status(t('saveFailed', '字体配置保存失败') + ': ' + error, true);
      } finally {
        busy = false; source.readOnly = false; content.classList.remove('is-saving'); el('cancel').disabled = false; el('generate').disabled = false;
        win.el.querySelector('.cw-close').disabled = false;
        if (!closed) { inspect(); variants(); }
      }
    }
    el('save').addEventListener('click', save); el('cancel').addEventListener('click', function () { if (!busy) win.close(); });
    async function reloadProject(reloadTextures) {
      if (busy || loading) return;
      loading = el('refresh').disabled = true;
      var ticket = ++renderId;
      status(t('loading', '正在加载字体符号…'));
      try {
        var catalog = await tools.loadProject(options, reloadTextures);
        if (closed || ticket !== renderId) return;
        if (hasTooltip) {
          tooltip = options.tooltip();
          tooltipSprites = await tooltipRenderer.loadTooltipSprites(tooltip.style, {
            packRoot: catalog.pack && catalog.pack.packRoot, reload: reloadTextures
          });
          if (closed || ticket !== renderId) return;
        }
        project = catalog;
        pack = catalog.pack || null;
        images = catalog.images;
        resourceError = catalog.error || '';
        model.setImages(images);
        library = [];
        Object.keys(images).sort().forEach(function (id) {
          var grid = images[id].ref ? { rows: 1, cols: 1 } : M.gridOf(images[id]);
          for (var row = 0; row < Math.min(grid.rows, 256); row++) for (var col = 0; col < Math.min(grid.cols, 256); col++)
            library.push({ id: id, row: grid.rows > 1 || grid.cols > 1 ? row : null, col: col });
        });
        ready = true; buildLibrary(true); picker.refresh(); status(''); paint(); inspect(); variants();
      } catch (e) {
        if (closed) return;
        resourceError = e.message;
        ready = true; status(''); paint(); inspect(); variants();
      } finally {
        loading = el('refresh').disabled = false;
      }
    }
    void reloadProject();
    source.focus(); source.setSelectionRange(source.value.length, source.value.length);
    return win;
  }
  root.CELoreEditor = { open: open };
})(typeof window !== 'undefined' ? window : globalThis);
