/* Lore source model. Text is authoritative: only the edited image/shift span changes. */
(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.CELoreModel = api;
})(typeof window !== 'undefined' ? window : globalThis, function () {
  'use strict';
  function tagAt(text, start) {
    if (text[start] !== '<') return null;
    var quote = null;
    for (var i = start + 1; i < text.length; i++) {
      var ch = text[i];
      if (ch === '\\') { i++; continue; }
      if (quote) { if (ch === quote) quote = null; }
      else if (ch === '"' || ch === "'") quote = ch;
      else if (ch === '>') return { start: start, end: i + 1, raw: text.slice(start, i + 1) };
      else if (ch === '<' || ch === '\n') return null;
    }
    return null;
  }
  function argsOf(raw) {
    var result = [], start = 0, quote = null;
    for (var i = 0; i <= raw.length; i++) {
      var ch = raw[i];
      if (ch === '\\') { i++; continue; }
      if (quote) { if (ch === quote) quote = null; }
      else if (ch === '"' || ch === "'") quote = ch;
      else if (ch === ':' || i === raw.length) { result.push(raw.slice(start, i)); start = i + 1; }
    }
    return result;
  }
  function unquote(s) {
    return s && ((s[0] === "'" && s[s.length - 1] === "'") ||
      (s[0] === '"' && s[s.length - 1] === '"')) ? s.slice(1, -1) : s;
  }
  function imageOf(tag) {
    var args = argsOf(tag.raw.slice(1, -1));
    if (args.shift().toLowerCase() !== 'image' || !args.length) return null;
    var id = unquote(args.shift());
    if (args.length) id += ':' + unquote(args.shift());
    var row = null, col = null;
    if (args.length && /^[-+]?\d+$/.test(unquote(args[0]))) {
      row = Number(unquote(args.shift()));
      if (args.length && /^[-+]?\d+$/.test(unquote(args[0]))) col = Number(unquote(args.shift()));
    }
    return Object.assign({}, tag, { imageId: id, row: row, col: col, format: args.join(':') });
  }
  function scan(text, symbols) {
    var nodes = [], atoms = [], line = 0, lineStart = 0, font = 'minecraft:default', fonts = [];
    for (var i = 0; i < text.length;) {
      var start = i, tag;
      if (text[i] === '\n') { line++; lineStart = ++i; font = 'minecraft:default'; fonts = []; continue; }
      if (text[i] === '\\' && /[<\\&]/.test(text[i + 1] || '')) i += 2;
      else if ((tag = tagAt(text, i))) {
        var image = imageOf(tag);
        if (image) nodes.push(Object.assign(image, { line: line, lineStart: lineStart }));
        var args = argsOf(tag.raw.slice(1, -1)), name = args.shift().toLowerCase();
        if (name === 'font' && args.length) { fonts.push(font); font = args.map(unquote).join(':'); if (font.indexOf(':') < 0) font = 'minecraft:' + font; }
        else if (name === '/font') font = fonts.pop() || 'minecraft:default';
        else if (name === 'reset') { font = 'minecraft:default'; fonts = []; }
        i = tag.end;
      } else {
        var cp = text.codePointAt(i), symbol = symbols && symbols[font + ':' + cp];
        i += cp > 0xffff ? 2 : 1;
        if (symbol) nodes.push(Object.assign({}, symbol, { start: start, end: i, raw: text.slice(start, i), font: font, line: line, lineStart: lineStart }));
      }
      atoms.push({ start: start, end: i, line: line, lineStart: lineStart });
    }
    return { nodes: nodes, atoms: atoms };
  }
  function Model(text) {
    this.text = ''; this.nodes = []; this.sequence = 0; this.symbols = Object.create(null);
    this.setText(String(text == null ? '' : text));
  }
  Model.prototype.setText = function (text, editRange) {
    text = String(text);
    var old = this.text, prefix = 0, suffix = 0;
    while (prefix < old.length && prefix < text.length && old[prefix] === text[prefix]) prefix++;
    while (suffix < old.length - prefix && suffix < text.length - prefix &&
      old[old.length - suffix - 1] === text[text.length - suffix - 1]) suffix++;
    var delta = text.length - old.length, previous = Object.create(null), enclosed = [];
    var anchored = editRange && editRange.start >= 0 && editRange.end >= editRange.start &&
      editRange.end <= old.length && editRange.end + delta >= editRange.start &&
      text.slice(0, editRange.start) === old.slice(0, editRange.start) &&
      text.slice(editRange.end + delta) === old.slice(editRange.end);
    if (anchored) { prefix = editRange.start; suffix = old.length - editRange.end; }
    this.nodes.forEach(function (node) {
      var pos = node.end <= prefix ? node.start : (node.start >= old.length - suffix ? node.start + delta : -1);
      if (pos >= 0) previous[pos + ':' + node.raw] = node;
      else enclosed.push(node);
    });
    var parsed = scan(text, this.symbols), self = this;
    this.nodes = parsed.nodes.map(function (node) {
      function sameGlyph(oldNode) { return oldNode && oldNode.raw === node.raw &&
        oldNode.imageId === node.imageId && oldNode.font === node.font &&
        oldNode.row === node.row && oldNode.col === node.col; }
      var prev = previous[node.start + ':' + node.raw];
      if (!sameGlyph(prev)) prev = null;
      // A formatting edit can replace a whole line while leaving its symbols intact.
      // Retain pending offsets for unchanged symbols within that edited span as well.
      if (!prev && (!anchored || editRange.preserveGlyphs) && node.end > prefix && node.start < text.length - suffix) {
        var index = enclosed.findIndex(sameGlyph);
        if (index >= 0) prev = enclosed.splice(index, 1)[0];
      }
      return Object.assign(node, { key: prev ? prev.key : 'glyph-' + (++self.sequence), dy: prev ? prev.dy : 0 });
    });
    this.atoms = parsed.atoms; this.text = text;
  };
  Model.prototype.get = function (key) { return this.nodes.find(function (n) { return n.key === key; }); };
  Model.prototype.replace = function (start, end, value, preserveGlyphs) {
    this.setText(this.text.slice(0, start) + value + this.text.slice(end), { start: start, end: end, preserveGlyphs: preserveGlyphs });
  };
  Model.prototype.shift = function (key) {
    var node = this.get(key);
    if (!node) return null;
    var match = /<shift:(?:(['"])([-+]?\d+)\1|([-+]?\d+))>$/i.exec(this.text.slice(node.lineStart, node.start));
    var start = match ? node.start - match[0].length : node.start;
    var slashes = 0;
    for (var i = start - 1; i >= node.lineStart && this.text[i] === '\\'; i--) slashes++;
    return match && slashes % 2 === 0 ? { start: start, end: node.start, value: Number(match[2] || match[3]) } :
      { start: node.start, end: node.start, value: 0 };
  };
  Model.prototype.setShift = function (key, value) {
    var shift = this.shift(key);
    if (!shift || !Number.isFinite(value)) return;
    value = Math.max(-8192, Math.min(8192, Math.round(value)));
    if (value === shift.value) return;
    this.replace(shift.start, shift.end, value ? '<shift:' + value + '>' : '');
  };
  Model.prototype.setVertical = function (key, value) {
    var node = this.get(key);
    if (node && Number.isFinite(value)) node.dy = Math.max(-4096, Math.min(4096, Math.round(value)));
  };
  Model.prototype.snapshot = function () {
    return { text: this.text, nodes: this.nodes.map(function (n) { return Object.assign({}, n); }), sequence: this.sequence };
  };
  Model.prototype.restore = function (state) {
    this.text = state.text; this.nodes = state.nodes.map(function (n) { return Object.assign({}, n); });
    this.sequence = Math.max(this.sequence, state.sequence); this.setText(state.text);
  };
  Model.prototype.setImages = function (images) {
    var symbols = Object.create(null), ambiguous = Object.create(null);
    Object.keys(images).forEach(function (id) {
      var entry = images[id], chars = charsOf(entry);
      if (chars == null || entry.ref) return;
      var font = fontOf(entry, id);
      var rows = Array.isArray(chars) ? chars : [chars];
      rows.forEach(function (raw, row) {
        var cps = typeof raw === 'number' ? [raw] : Array.from(decodeChars(raw)).map(function (ch) { return ch.codePointAt(0); });
        cps.forEach(function (cp, col) {
          if (!cp) return;
          var key = font + ':' + cp;
          if (symbols[key]) ambiguous[key] = true;
          else symbols[key] = { imageId: id, row: row, col: col };
        });
      });
    });
    Object.keys(ambiguous).forEach(function (key) { delete symbols[key]; });
    this.symbols = symbols; this.setText(this.text);
  };
  function imageTag(id, row, col, format) {
    return '<image:' + id + (row != null ? ':' + row + ':' + (col || 0) : '') +
      (format ? ':' + format : '') + '>';
  }
  Model.prototype.savedText = function (results) {
    var text = this.text;
    this.nodes.slice().reverse().forEach(function (node) {
      var result = results.find(function (r) { return r.key === node.key; });
      if (result) text = text.slice(0, node.start) + imageTag(result.id, result.row, result.col, node.format) + text.slice(node.end);
    });
    return text;
  };
  function decodeChars(raw) {
    var text = String(raw);
    return text.indexOf('\\u') === 0 ? text.replace(/\\u([\da-f]{4})/gi, function (_, hex) {
      return String.fromCharCode(parseInt(hex, 16));
    }) : text;
  }
  function charsOf(entry) {
    return entry.chars != null ? entry.chars : (entry.char != null ? entry.char : entry.unicode);
  }
  function fontOf(entry, id) {
    var namespace = id.split(':')[0];
    var font = entry.font || (entry._packNamespace || namespace) + ':default';
    return font.indexOf(':') < 0 ? namespace + ':' + font : font;
  }
  function gridOf(entry) {
    var chars = charsOf(entry);
    if (chars != null) {
      var rows = Array.isArray(chars) ? chars : [chars];
      var width = typeof chars === 'number' ? 1 : Math.max.apply(null, rows.map(function (s) {
        return Array.from(decodeChars(s)).length;
      }));
      return { rows: rows.length, cols: Math.max(1, width) };
    }
    var raw = entry.grid_size || entry['grid-size'];
    var parts = (Array.isArray(raw) ? raw.join(',') : String(raw || '1,1')).split(/[,x×\s]+/).filter(Boolean).map(Number);
    return { rows: Math.max(1, parts[0] || 1), cols: Math.max(1, parts[1] || 1) };
  }
  function imageId(images, id) {
    if (id.indexOf(':') === -1) {
      var matches = Object.keys(images).filter(function (key) { return key.split(':').slice(1).join(':') === id; });
      if (matches.length === 1) id = matches[0];
    }
    return id;
  }
  function resolveImage(images, id, row, col) {
    id = imageId(images, id);
    var entry = images[id];
    if (!entry) throw new Error('Image not found: ' + id);
    if (entry.ref) {
      var parts = String(entry.ref).split(':');
      id = imageId(images, parts.slice(0, 2).join(':'));
      row = parts.length >= 3 ? Number(parts[2]) : (entry.row == null ? 0 : entry.row);
      col = parts.length >= 3 ? Number(parts[3] || 0) : (entry.col == null ? 0 : entry.col);
      entry = images[id];
      if (!entry || entry.ref) throw new Error('Referenced bitmap not found: ' + id);
    }
    if (!entry.file) throw new Error('Image has no bitmap file: ' + id);
    var grid = gridOf(entry);
    row = row == null ? 0 : Number(row); col = col == null ? 0 : Number(col);
    if (!Number.isInteger(row) || !Number.isInteger(col) || row < 0 || row >= grid.rows || col < 0 || col >= grid.cols)
      throw new Error('Image grid index out of range: ' + id);
    return { id: id, entry: entry, row: row, col: col, grid: grid };
  }
  function variant(images, node, pack, fallbackHeight) {
    var base = resolveImage(images, node.imageId, node.row, node.col), entry = base.entry;
    var rawH = entry.height != null ? entry.height : (entry.scale != null ? entry.scale : entry.scale_ratio);
    var height = rawH == null ? Number(fallbackHeight) : Number(rawH);
    var ascent = Number(entry.ascent != null ? entry.ascent : (entry.y_position != null ? entry.y_position : height - 1)) - node.dy;
    if (!Number.isInteger(height) || height <= 0 || !Number.isInteger(ascent) || ascent > height)
      throw new Error('Invalid height/ascent: ' + height + '/' + ascent + ' (ascent <= height)');
    var definition = {};
    Object.keys(entry).forEach(function (key) {
      if (key[0] !== '_' && !/^(chars?|unicode|grid[-_]size|ascent|y_position|height|scale|scale_ratio|ref|row|col|column)$/.test(key)) definition[key] = entry[key];
    });
    definition.height = height; definition.ascent = ascent;
    // Auto-allocate fresh code points. Reusing chars in the same font conflicts in CraftEngine.
    definition.font = fontOf(entry, base.id);
    if (base.grid.rows > 1 || base.grid.cols > 1) definition.grid_size = base.grid.rows + ',' + base.grid.cols;
    var suffix = (ascent < 0 ? 'minus_' + -ascent : String(ascent));
    var relative = base.id.replace(':', '/') + '_ascent_' + suffix;
    var id = pack.namespace + ':choteneditor/lore/' + relative;
    if (!/^[a-z0-9_.-]+:[a-z0-9_./-]+$/.test(id) || relative.split('/').some(function (s) { return s === '..'; }))
      throw new Error('Invalid image resource id: ' + id);
    var fileName = base.id.indexOf(pack.namespace + ':') === 0 ? relative.slice(pack.namespace.length + 1) : relative;
    return { key: node.key, id: id, sourceId: node.imageId, row: base.grid.rows > 1 || base.grid.cols > 1 ? base.row : null,
      col: base.col, ascent: ascent, height: height, definition: definition,
      path: node.path || (images[id] && images[id]._configPath) ||
        String(pack.packRoot || '').replace(/\\/g, '/') + '/configuration/choteneditor/images/' + fileName + '.yml' };
  }
  return { Model: Model, scan: scan, tagAt: tagAt, imageTag: imageTag, argsOf: argsOf, unquote: unquote,
    gridOf: gridOf, charsOf: charsOf, fontOf: fontOf, decodeChars: decodeChars, resolveImage: resolveImage, variant: variant };
});
