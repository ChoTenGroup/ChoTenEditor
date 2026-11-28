/* Shared CraftEngine tag tools for the MiniMessage and Lore editors. */
(function (root) {
  'use strict';

  function t(key, fallback) {
    var value = root.I18N && root.I18N.t('ceTextEditor.' + key);
    return value && value !== 'ceTextEditor.' + key ? value : fallback;
  }
  function esc(value) {
    return String(value).replace(/[&<>"]/g, function (ch) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[ch];
    });
  }
  function emptyProject() { return { images: {}, globals: {}, langs: {} }; }
  async function loadProject(options, reload) {
    var api = root.electronAPI && root.electronAPI.ce;
    var preview = root.CEPreview;
    var file = options.file;
    // Only the current form may select the shared assets index. Do this before
    // starting the catalog read, since the user can switch files during IPC.
    var assetsReady = file && root.CEMCAssets && (!options.canApply || options.canApply()) ?
      root.CEMCAssets.setActiveFile(file) : null;
    async function readCatalog() {
      if (!file || !api || !api.loreImages) return emptyProject();
      try {
        return await api.loreImages(file, preview.getOptions().lang) || emptyProject();
      } catch (error) {
        return Object.assign(emptyProject(), { error: error.message });
      }
    }
    var catalog = (await Promise.all([readCatalog(), assetsReady]))[0];
    await preview.fontReady();
    catalog.images = Object.assign(Object.create(null), catalog.images, options.images);
    await preview.preloadImages(catalog.images, reload);
    return catalog;
  }
  function globalsFor(project, options, currentText) {
    var globals = Object.assign(Object.create(null), project.globals, options.globals && options.globals());
    if (options.globalKey != null) globals[options.globalKey] = currentText;
    return globals;
  }
  function previewOptions(project, options, currentText, resolveGlobals) {
    return {
      independentTags: true, resolveGlobals: resolveGlobals, trackSource: true,
      loreImages: project.images, projectGlobals: globalsFor(project, options, currentText),
      projectLangs: project.langs || {}, textIssues: new Set()
    };
  }
  function showIssues(element, issues, resourceError) {
    var labels = {
      missing: t('missing', '找不到引用'),
      cycle: t('cycle', '循环引用'),
      limit: t('limit', '引用展开超出预览上限'),
      invalid: t('invalid', '无效标签参数')
    };
    var messages = [];
    issues.forEach(function (issue) {
      if (messages.length >= 5) return;
      var split = issue.indexOf(':');
      messages.push(labels[issue.slice(0, split)] + ' <' + issue.slice(split + 1) + '>');
    });
    if (issues.size > 5) messages.push('…');
    if (resourceError) messages.push(t('resourceError', '工程资源读取失败') + ' · ' + resourceError);
    element.textContent = messages.join('  ·  ');
    element.hidden = !messages.length;
  }
  function quoteArg(value) {
    return "'" + String(value).replace(/\\/g, '\\\\').replace(/'/g, "\\'") + "'";
  }
  function selectionRange(source, atoms) {
    var start = source.selectionStart, end = source.selectionEnd;
    atoms = atoms || root.CELoreModel.scan(source.value).atoms;
    // Editing tools can replace selected text, but must not cut a tag or a code point in half.
    var startAtom = atoms.find(function (atom) { return atom.start < start && start < atom.end; });
    if (start === end && startAtom) return { start: startAtom.end, end: startAtom.end };
    var endAtom = atoms.find(function (atom) { return atom.start < end && end < atom.end; });
    if (startAtom) start = startAtom.end;
    if (endAtom) end = endAtom.start;
    return { start: start, end: Math.max(start, end) };
  }
  function mount(host, source, options) {
    var shiftPattern = /^<shift:(?:(['"])([-+]?\d+)\1|([-+]?\d+))>$/i;
    host.className = 'ct-tools';
    host.innerHTML =
      '<div class="ct-bar">' +
        '<label>shift <input data-ct="shift" type="number" min="-8192" max="8192" step="1" value="0" aria-label="shift"></label>' +
        [-10, -1, 1, 10].map(function (delta) {
          return '<button type="button" class="mini-btn mini-btn-sm" data-step="' + delta + '">' +
            (delta > 0 ? '+' : '') + delta + '</button>';
        }).join('') +
        '<button type="button" class="mini-btn mini-btn-sm" data-ct="write">' + esc(t('applyShift', '应用 shift')) + '</button>' +
        '<button type="button" class="mini-btn mini-btn-sm ct-picker-toggle" data-ct="picker" aria-expanded="false">' +
          esc(t('projectTags', '工程标签')) + ' ▾</button>' +
      '</div>' +
      '<div class="ct-picker" hidden>' +
        '<select data-ct="type" aria-label="' + esc(t('tagType', '标签类型')) + '">' +
          '<option value="global">' + esc(t('globals', '全局变量')) + '</option>' +
          '<option value="image">' + esc(t('images', '字体图像')) + '</option>' +
          '<option value="font">' + esc(t('fonts', '字体')) + '</option>' +
          '<option value="i18n">' + esc(t('translations', '翻译')) + '</option>' +
        '</select>' +
        '<input data-ct="filter" type="search" aria-label="' + esc(t('find', '搜索或输入 ID')) +
          '" placeholder="' + esc(t('find', '搜索或输入 ID')) + '">' +
        '<button type="button" class="mini-btn mini-btn-sm" data-ct="insert">' + esc(t('insert', '插入标签')) + '</button>' +
        '<div class="ct-extra" data-ct="args"><label>' + esc(t('args', '参数（用 | 分隔）')) +
          ' <input data-ct="arguments" type="text" placeholder="arg 0 | arg 1"></label></div>' +
        '<div class="ct-extra" data-ct="cell" hidden>' +
          '<label>' + esc(t('row', '行')) + ' <input data-ct="row" type="number" min="0" step="1" value="0"></label>' +
          '<label>' + esc(t('column', '列')) + ' <input data-ct="col" type="number" min="0" step="1" value="0"></label>' +
        '</div>' +
        '<select data-ct="matches" size="4" aria-label="' + esc(t('matches', '匹配结果')) + '"></select>' +
        '<code data-ct="definition"></code>' +
      '</div>';

    function control(name) { return host.querySelector('[data-ct="' + name + '"]'); }
    var shift = control('shift'), type = control('type'), filter = control('filter'), matches = control('matches');
    var picker = host.querySelector('.ct-picker'), definition = control('definition');
    function selectedShift() {
      var start = source.selectionStart, end = source.selectionEnd;
      var atoms = root.CELoreModel.scan(source.value).atoms;
      for (var i = 0; i < atoms.length && atoms[i].start <= start; i++) {
        var atom = atoms[i];
        // At a shared boundary, the caret still belongs to the shift just edited.
        if (start === end ? atom.end < start : atom.start !== start || atom.end !== end) continue;
        var match = shiftPattern.exec(source.value.slice(atom.start, atom.end));
        if (match) return { start: atom.start, end: atom.end, value: Number(match[2] || match[3]) };
      }
      return null;
    }
    function syncShift() {
      var range = selectedShift();
      if (range) shift.value = range.value;
    }
    function replace(range, value, startOffset, endOffset) {
      if (source.readOnly) return;
      if (options.replace(range.start, range.end, value) === false) return;
      source.focus();
      source.setSelectionRange(range.start + startOffset, range.start + endOffset);
      syncShift();
    }
    function writeShift(delta) {
      var range = selectedShift();
      var entered = range && delta ? range.value : Number(shift.value) || 0;
      var value = Math.max(-8192, Math.min(8192, Math.round(entered + delta)));
      shift.value = value;
      var tag = '<shift:' + value + '>';
      if (!range) {
        var start = selectionRange(source).start;
        range = { start: start, end: start };
      }
      replace(range, tag, tag.length, tag.length);
    }
    function resources() {
      var project = options.project();
      if (type.value === 'global') return project.globals || {};
      if (type.value === 'image') return project.images || {};
      if (type.value === 'i18n') return project.langs || {};
      var fonts = { 'minecraft:default': true, 'minecraft:uniform': true, 'minecraft:alt': true };
      Object.keys(project.images || {}).forEach(function (id) {
        var entry = project.images[id];
        if (entry && !entry.ref) fonts[root.CELoreModel.fontOf(entry, id)] = true;
      });
      return fonts;
    }
    function refreshPicker() {
      if (picker.hidden) return;
      var list = resources(), query = filter.value.toLowerCase().trim();
      var previous = matches.value;
      var ids = Object.keys(list).sort().filter(function (id) { return id.toLowerCase().includes(query); }).slice(0, 120);
      matches.replaceChildren();
      ids.forEach(function (id) { matches.add(new Option(id, id)); });
      if (ids.includes(previous)) matches.value = previous;
      else if (ids.length) matches.selectedIndex = 0;
      updateDefinition(list);
    }
    function updateDefinition(list) {
      var value = list[matches.value];
      definition.textContent = typeof value === 'string' ? value :
        (matches.options.length ? matches.value : t('noMatches', '没有匹配项，可手动输入 ID'));
      control('args').hidden = type.value !== 'global' && type.value !== 'i18n';
      control('cell').hidden = type.value !== 'image';
    }
    function insert(preferTyped) {
      var id = (preferTyped && filter.value.trim()) || matches.value || filter.value.trim();
      if (!id) { filter.focus(); return; }
      var range = selectionRange(source);
      var text = source.value.slice(range.start, range.end);
      var tag;
      if (type.value === 'global' || type.value === 'i18n') {
        var arg = control('arguments').value;
        var params = arg ? ':' + arg.split('|').map(function (value) { return quoteArg(value.trim()); }).join(':') : '';
        tag = '<' + type.value + ':' + (/^[\w./-]+$/.test(id) ? id : quoteArg(id)) + params + '>';
      } else if (type.value === 'font') {
        if (!/^(?:[\w.-]+:)?[\w./-]+$/.test(id)) return;
        tag = '<font:' + id + '>';
        replace(range, tag + text + '</font>', tag.length, tag.length + text.length);
        return;
      } else {
        if (!/^(?:[\w.-]+:)?[\w./-]+$/.test(id)) return;
        var row = Math.max(0, Math.round(Number(control('row').value) || 0));
        var col = Math.max(0, Math.round(Number(control('col').value) || 0));
        var image = resources()[id];
        var grid = image && !image.ref && root.CELoreModel.gridOf(image);
        tag = root.CELoreModel.imageTag(id, id.includes(':') && (row || col || (grid && (grid.rows > 1 || grid.cols > 1))) ? row : null, col);
      }
      replace(range, tag, tag.length, tag.length);
    }
    function closePicker() {
      picker.hidden = true;
      control('picker').setAttribute('aria-expanded', 'false');
    }
    source.addEventListener('click', syncShift);
    source.addEventListener('keyup', syncShift);
    source.addEventListener('input', syncShift);
    host.querySelectorAll('[data-step]').forEach(function (button) {
      button.addEventListener('click', function () { writeShift(Number(button.dataset.step)); });
    });
    control('write').addEventListener('click', function () { writeShift(0); });
    shift.addEventListener('keydown', function (event) {
      if (event.key === 'Enter') { event.preventDefault(); writeShift(0); }
    });
    control('picker').addEventListener('click', function () {
      if (!picker.hidden) { closePicker(); return; }
      picker.hidden = false;
      control('picker').setAttribute('aria-expanded', 'true');
      refreshPicker();
      filter.focus();
    });
    type.addEventListener('change', function () { filter.value = ''; refreshPicker(); });
    filter.addEventListener('input', refreshPicker);
    filter.addEventListener('keydown', function (event) {
      if (event.key !== 'Enter') return;
      event.preventDefault();
      insert(!matches.options.length || filter.value === matches.value);
    });
    matches.addEventListener('change', function () { updateDefinition(resources()); });
    matches.addEventListener('dblclick', function () { insert(false); });
    matches.addEventListener('keydown', function (event) {
      if (event.key === 'Enter') { event.preventDefault(); insert(false); }
    });
    control('insert').addEventListener('click', function () { insert(!matches.options.length); });
    picker.addEventListener('keydown', function (event) {
      if (event.key === 'Escape') { closePicker(); source.focus(); }
    });
    return { refresh: refreshPicker, syncShift: syncShift };
  }

  function drawPreview(canvas, text, scale, options) {
    var preview = root.CEPreview, internals = preview._internals;
    var items = preview.parseText(text, options).items;
    var lines = [[]], minX = 0, maxX = 0, x = 0;
    items.forEach(function (item) {
      if (item.kind === 'break') { lines.push([]); x = 0; return; }
      lines[lines.length - 1].push(item);
      var width = item.kind === 'image' && item.info && !item.info.offsetOnly ? item.info.width :
        (item.kind === 'glyph' ? (internals.glyphFor(item.cp, item.style.font) || {}).w : 0);
      maxX = Math.max(maxX, x + (width || 0));
      x += internals.itemAdvance(item);
      minX = Math.min(minX, x);
      maxX = Math.max(maxX, x);
    });
    var height = 6;
    var layouts = lines.map(function (line) {
      var metrics = internals.lineMetricsOf(line), baseline = height + metrics.up;
      height += metrics.height + 1;
      return { line: line, baseline: baseline };
    });
    canvas.width = Math.ceil(Math.min(8192, (maxX - minX + 14) * scale));
    canvas.height = Math.ceil(Math.min(8192, (height + 6) * scale));
    var ctx = canvas.getContext('2d');
    ctx.scale(scale, scale);
    ctx.imageSmoothingEnabled = false;
    layouts.forEach(function (layout) {
      internals.drawItems(ctx, layout.line, 6 - minX, layout.baseline, options);
    });
  }

  root.CETextTools = {
    t: t, emptyProject: emptyProject, loadProject: loadProject, globalsFor: globalsFor,
    previewOptions: previewOptions, showIssues: showIssues, selectionRange: selectionRange, mount: mount, drawPreview: drawPreview
  };
})(typeof window !== 'undefined' ? window : globalThis);
