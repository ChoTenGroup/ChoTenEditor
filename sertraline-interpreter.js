/* ChoTenEditor Sertraline 配置可视化编辑器
 * 所有对象、列表和标量都由表单递归渲染；扩展命名空间和未知字段也能逐项编辑。
 */
(function () {
  'use strict';

  var ROOT = typeof window !== 'undefined' ? window : globalThis;
  var YAML = typeof jsyaml !== 'undefined' ? jsyaml : null;
  var SR_TYPE = 'sertraline';
  var SR_DIRS = ['workspace', 'tiers', 'levels', 'types', 'recipes', 'attributes', 'lore-formats', 'crafting-stations', 'settings'];
  // These names are common in unrelated plugins; they are used for category
  // display but do not identify a Sertraline file by path on their own.
  var SR_MISC_DIRS = ['global-listeners', 'scripts', 'templates', 'internal', 'lang'];
  // Only these directories contain Sertraline data files.  A confirmed
  // project root also contains source code and META-INF resources, so the
  // root itself must never be treated as a Sertraline configuration file.
  var SR_DATA_DIRS = SR_DIRS.concat(['global-listeners', 'scripts', 'templates', 'lang']);
  var SR_ROOT_FILES = /^(?:config|manager|experimental|custom-events)\.(?:ya?ml|json|toml|tml|conf)$/i;
  // These names are only trusted after the project root has been confirmed;
  // internal is restricted to its mapping subdirectory below.
  var STRONG_SR_DIRS = SR_DIRS.filter(function (name) { return name !== 'settings'; }).concat(['global-listeners']);
  // Sertraline's multiExtensionLoader accepts YAML, JSON, TOML (.toml/.tml)
  // and YAML-compatible .conf files. Keep this list in sync with the plugin.
  var STRUCTURED_EXTENSIONS = ['.yml', '.yaml', '.json', '.toml', '.tml', '.conf'];
  var ITEM_ORDER = ['sertraline', 'xbuilder', 'common', 'custom_data', 'chotenatb', 'chotenatb_complex', 'mmo', 'minecraft', 'visual', 'eco', 'attribute', 'settings'];
  // Hidden integrations have their own editors and must not make an arbitrary
  // file look like a Sertraline item during content based detection.
  var HIDDEN_ITEM_SECTIONS = { chotenatb: 1, chotenatb_complex: 1, eco: 1 };
  var ITEM_ROOT_ORDER = ITEM_ORDER.filter(function (processor) { return processor !== 'attribute' && processor !== 'settings' && !HIDDEN_ITEM_SECTIONS[processor]; });
  var ENUMS = {
    provider: ['SIMPLE', 'COMPLEX'],
    type: ['CRAFTING', 'FURNACE', 'BLASTING', 'SMOKING', 'CAMPFIRE', 'STONECUTTING', 'SMITHING_TRANSFORM', 'SMITHING_TRIM'],
    format: ['SHAPED', 'SHAPELESS'],
    operation: ['ADD_NUMBER', 'ADD_SCALAR', 'MULTIPLY_SCALAR_1', 'ADD_MULTIPLIED_BASE', 'ADD_MULTIPLIED_TOTAL', 'add_value', 'add_multiplied_base', 'add_multiplied_total', 'multiply_base', 'multiply_total', 'minecraft:add_value', 'minecraft:add_multiplied_base', 'minecraft:add_multiplied_total'],
    slot: ['HAND', 'MAINHAND', 'OFFHAND', 'HEAD', 'CHEST', 'LEGS', 'FEET', 'hand', 'mainhand', 'offhand', 'head', 'chest', 'legs', 'feet'],
  };
  var TEXTAREA_KEYS = /^(description|lore|content|script|js|javascript|jexl|gjs|kether|fluxon|condition|message)$/i;
  var ENTRY_CATEGORIES = ['workspace', 'tiers', 'levels', 'types', 'recipes', 'attributes', 'lore-formats', 'crafting-stations', 'global-listeners', 'custom-events', 'scripts', 'templates'];
  var CUSTOM_EVENT_SOURCES = ['main-hand', 'off-hand', 'both-hands', 'armor', 'event', 'inventory'];

  // Item files are processor maps. Keep processor names as first-class tabs.
  var ITEM_SECTION_FIELDS = {
    sertraline: [
      { key: 'tier', type: 'text' }, { key: 'type', type: 'text', itemHelp: 'itemType', itemFallback: 'Type ID from types, as a string or number.' }, { key: 'level', type: 'text' },
      { key: 'vals', type: 'nested-map-window' }, { key: 'tags', type: 'string-list', itemHelp: 'tags', itemFallback: 'One tag, comma-separated tags or a list.' },
      { key: 'vars', type: 'nested-map-window' }, { key: 'dynamics', type: 'script-map' },
      { key: 'context', type: 'nested-map-window', itemHelp: 'context', itemFallback: 'Build-time values. Use keep-context to persist selected keys.' }, { key: 'keep-context', type: 'string-list' },
      { key: 'lore-format', type: 'text' }, { key: 'actions', type: 'actions' },
      { key: 'gem', type: 'gem' }, { key: 'gem-slots', type: 'gem-slots' },
      { key: 'gem-click', type: 'tri-state' }, { key: 'gem-click-socket', type: 'tri-state' },
      { key: 'revision-id', type: 'number' }, { key: 'no-sertraline-id', type: 'bool' },
      { key: 'compare-path', type: 'text' }
    ],
    xbuilder: [
      { key: 'material', type: 'text' }, { key: 'name', type: 'textarea' }, { key: 'item-name', type: 'textarea' },
      { key: 'lore', type: 'string-list' }, { key: 'item-model', type: 'text' }, { key: 'custom-model-data', type: 'number' },
      { key: 'damage', type: 'number' }, { key: 'amount', type: 'number' }, { key: 'unbreakable', type: 'bool' },
      { key: 'glow', type: 'bool' }, { key: 'flags', type: 'flags' },
      { key: 'attributes', type: 'xbuilder-attributes' }, { key: 'enchants', type: 'enchantments' }, { key: 'stored-enchants', type: 'enchantments' }, { key: 'enchantments', type: 'enchantments' },
      { key: 'skull', type: 'text' }, { key: 'trim', type: 'nested-map-window' }, { key: 'base-type', type: 'text' }, { key: 'patterns', type: 'simple-window' }, { key: 'color', type: 'text' },
      { key: 'pattern-color', type: 'text' }, { key: 'pattern', type: 'text' }, { key: 'contents', type: 'nested-map-window' },
      { key: 'spawner', type: 'text' }, { key: 'projectiles', type: 'nested-map-window' }, { key: 'effects', type: 'simple-window' },
      { key: 'book', type: 'nested-map-window' }, { key: 'map', type: 'nested-map-window' }, { key: 'creature', type: 'text' },
      { key: 'tracked', type: 'bool' }, { key: 'lodestone', type: 'nested-map-window' }, { key: 'power', type: 'number' },
      { key: 'firework', type: 'nested-map-window' }
    ],
    common: [
      { key: 'disable-crafting', type: 'tri-state' }, { key: 'disable-smelting', type: 'tri-state' },
      { key: 'disable-smithing', type: 'tri-state' }, { key: 'disable-enchanting', type: 'tri-state' },
      { key: 'disable-anvil', type: 'tri-state' }, { key: 'disable-brewing', type: 'tri-state' },
      { key: 'disable-stonecutting', type: 'tri-state' }, { key: 'disable-village-trade', type: 'tri-state' }
    ],
    custom_data: [{ key: '*', type: 'typed-map' }],
    chotenatb: [{ key: '*', type: 'choten-map' }],
    chotenatb_complex: [{ key: '*', type: 'choten-list' }],
    mmo: [{ key: 'attack-damage', type: 'text' }, { key: 'max-health', type: 'text' }, { key: 'allowed', type: 'string-list' }, { key: 'fix-attack-speed', type: 'bool' }],
    minecraft: [], visual: [], eco: [], attribute: [{ key: '*', type: 'typed-map' }],
    settings: [{ key: 'attribute_modifiers', type: 'attribute-modifiers' }]
  };
  var ITEM_SECTION_LABELS = { sertraline: 'sertraline.item.section.sertraline', xbuilder: 'sertraline.item.section.xbuilder', common: 'sertraline.item.section.common', custom_data: 'sertraline.item.section.customData', chotenatb: 'sertraline.item.section.chotenatb', chotenatb_complex: 'sertraline.item.section.chotenatbComplex', mmo: 'sertraline.item.section.mmo', minecraft: 'sertraline.item.section.minecraft', visual: 'sertraline.item.section.visual', eco: 'sertraline.item.section.eco', attribute: 'sertraline.item.section.attribute', settings: 'sertraline.item.section.settings', 'attribute-modifiers': 'sertraline.item.section.attributeModifiers', other: 'sertraline.item.section.other' };
  var ITEM_SECTION_HINTS = { sertraline: 'sertraline.item.sectionHint.sertraline', xbuilder: 'sertraline.item.sectionHint.xbuilder', common: 'sertraline.item.sectionHint.common', custom_data: 'sertraline.item.sectionHint.customData', chotenatb: 'sertraline.item.sectionHint.chotenatb', chotenatb_complex: 'sertraline.item.sectionHint.chotenatbComplex', mmo: 'sertraline.item.sectionHint.mmo', minecraft: 'sertraline.item.sectionHint.minecraft', visual: 'sertraline.item.sectionHint.visual', eco: 'sertraline.item.sectionHint.eco', attribute: 'sertraline.item.sectionHint.attribute', settings: 'sertraline.item.sectionHint.settings', 'attribute-modifiers': 'sertraline.item.sectionHint.attributeModifiers', other: 'sertraline.item.sectionHint.other' };
  var FIELD_ALIASES = {
    vals: ['val'],
    vars: ['var'],
    dynamics: ['dynamic'],
    actions: ['action'],
    'gem-slots': ['gemSlots', 'gem_slots'],
    'gem-click': ['gemClick', 'gem_click'],
    'gem-click-socket': ['gemClickSocket', 'gem_click_socket'],
    'keep-context': ['keepContext', 'keep_context'],
    'lore-format': ['loreFormat', 'lore_format'],
    'compare-path': ['comparePath', 'compare_path', 'compare'],
    'revision-id': ['revisionId', 'revision_id'],
    'no-sertraline-id': ['noSertralineId', 'no_sertraline_id'],
    'item-model': ['itemModel', 'item_model', 'model'],
    'custom-model-data': ['customModelData', 'custommodeldata', 'modeldata', 'cmd']
  };
  function _fieldKeyCandidates(key) { return [key].concat(FIELD_ALIASES[key] || []).concat(key.indexOf('_') >= 0 ? [key.replace(/_/g, '-')] : key.indexOf('-') >= 0 ? [key.replace(/-/g, '_')] : []); }
  var MINECRAFT_COMPONENTS = ROOT.SertralineSchemas && ROOT.SertralineSchemas.components || {};
  ITEM_ORDER.forEach(function (processor) { if (ITEM_SECTION_FIELDS[processor] == null) ITEM_SECTION_FIELDS[processor] = []; });

  // The MMO processor accepts the complete MythicLib stat mapping. Keep every
  // documented key visible so saved values do not fall into a read-only
  // extension bucket. Values are intentionally text controls because MMOItems
  // supports numeric strings, percentages and placeholders.
  var MMO_FIELD_KEYS = [
    'uuid', 'attack-damage', 'attack-speed', 'critical-strike-chance', 'critical-strike-power',
    'skill-critical-strike-chance', 'skill-critical-strike-power', 'range', 'mana-cost', 'stamina-cost',
    'arrow-velocity', 'blunt-power', 'blunt-rating', 'two-handed', 'handworn', 'knockback', 'recoil',
    'note-weight', 'lifesteal', 'spell-vampirism', 'pve-damage', 'pvp-damage', 'magic-damage',
    'weapon-damage', 'undead-damage', 'skill-damage', 'physical-damage', 'projectile-damage',
    'faction-damage-undead', 'ability-format', 'ability-modifier', 'ability-splitter', 'block-power',
    'block-rating', 'block-cooldown-reduction', 'dodge-rating', 'dodge-cooldown-reduction', 'parry-rating',
    'parry-cooldown-reduction', 'armor', 'armor-toughness', 'knockback-resistance', 'movement-speed',
    'defense', 'damage-reduction', 'fall-damage-reduction', 'fire-damage-reduction', 'magic-damage-reduction',
    'projectile-damage-reduction', 'physical-damage-reduction', 'pve-damage-reduction', 'pvp-damage-reduction',
    'max-health', 'health-regeneration', 'max-mana', 'mana-regeneration', 'max-stamina', 'stamina-regeneration',
    'allowed', 'fix-attack-speed'
  ];
  ITEM_SECTION_FIELDS.mmo = MMO_FIELD_KEYS.map(function (key) {
    return { key: key, type: key === 'fix-attack-speed' ? 'bool' : (key === 'allowed' ? 'string-list' : 'text') };
  });

  function _tomlStripComment(line) {
    var quote = '', escaped = false, depth = 0;
    for (var i = 0; i < line.length; i++) {
      var ch = line.charAt(i);
      if (quote === '"') { if (escaped) escaped = false; else if (ch === '\\') escaped = true; else if (ch === '"') quote = ''; }
      else if (quote === "'") { if (ch === "'") quote = ''; }
      else if (ch === '"' || ch === "'") quote = ch;
      else if (ch === '[' || ch === '{') depth++;
      else if (ch === ']' || ch === '}') depth = Math.max(0, depth - 1);
      else if (ch === '#' && depth === 0) return line.slice(0, i);
    }
    return line;
  }
  function _tomlSplitTopLevel(text, separator) {
    var out = [], start = 0, quote = '', escaped = false, depth = 0;
    separator = separator || ',';
    for (var i = 0; i < text.length; i++) {
      var ch = text.charAt(i);
      if (quote === '"') { if (escaped) escaped = false; else if (ch === '\\') escaped = true; else if (ch === '"') quote = ''; }
      else if (quote === "'") { if (ch === "'") quote = ''; }
      else if (ch === '"' || ch === "'") quote = ch;
      else if (ch === '[' || ch === '{') depth++;
      else if (ch === ']' || ch === '}') depth = Math.max(0, depth - 1);
      else if (ch === separator && depth === 0) { out.push(text.slice(start, i).trim()); start = i + 1; }
    }
    out.push(text.slice(start).trim());
    return out.filter(function (x) { return x !== ''; });
  }
  function _tomlKeyParts(text) {
    return _tomlSplitTopLevel(String(text || '').trim(), '.').map(function (part) {
      part = part.trim();
      if ((part.charAt(0) === '"' && part.charAt(part.length - 1) === '"') || (part.charAt(0) === "'" && part.charAt(part.length - 1) === "'")) return part.slice(1, -1);
      return part;
    }).filter(function (x) { return x !== ''; });
  }
  function _tomlSet(root, parts, value) {
    var cur = root;
    for (var i = 0; i < parts.length - 1; i++) { if (!_isObj(cur[parts[i]])) cur[parts[i]] = {}; cur = cur[parts[i]]; }
    if (parts.length) cur[parts[parts.length - 1]] = value;
  }
  function _tomlFindEquals(line) {
    var quote = '', escaped = false, depth = 0;
    for (var i = 0; i < line.length; i++) {
      var ch = line.charAt(i);
      if (quote === '"') { if (escaped) escaped = false; else if (ch === '\\') escaped = true; else if (ch === '"') quote = ''; }
      else if (quote === "'") { if (ch === "'") quote = ''; }
      else if (ch === '"' || ch === "'") quote = ch;
      else if (ch === '[' || ch === '{') depth++;
      else if (ch === ']' || ch === '}') depth = Math.max(0, depth - 1);
      else if (ch === '=' && depth === 0) return i;
    }
    return -1;
  }
  function _tomlUnquote(text) {
    var s = String(text || '');
    var triple = (s.slice(0, 3) === '"""' && s.slice(-3) === '"""') || (s.slice(0, 3) === "'''" && s.slice(-3) === "'''");
    if (triple) s = s.slice(3, -3);
    else if (text.charAt(0) === '"') { try { return JSON.parse(text); } catch (e) {} }
    else s = s.slice(1, -1);
    if (text.charAt(0) === '"') {
      try { return JSON.parse('"' + s.replace(/"/g, '\\"') + '"'); } catch (e) { return s; }
    }
    return s;
  }
  function _tomlIntegerValue(text, radix) {
    var raw = String(text || '').replace(/_/g, ''), sign = '';
    if (raw.charAt(0) === '+' || raw.charAt(0) === '-') { sign = raw.charAt(0); raw = raw.slice(1); }
    var digits = raw.slice(2), numeric = null;
    try {
      if (typeof BigInt === 'function') {
        var big = BigInt((sign === '-' ? '-' : '') + (radix === 16 ? '0x' : radix === 8 ? '0o' : '0b') + digits);
        if (big <= BigInt(Number.MAX_SAFE_INTEGER) && big >= BigInt(Number.MIN_SAFE_INTEGER)) numeric = Number(big);
        else return { __srTomlScalar: true, type: 'integer', value: (sign === '+' ? '+' : sign) + raw };
      } else {
        numeric = Number((sign === '-' ? '-' : '') + (radix === 16 ? '0x' : radix === 8 ? '0o' : '0b') + digits);
        if (!Number.isSafeInteger(numeric)) return { __srTomlScalar: true, type: 'integer', value: (sign === '+' ? '+' : sign) + raw };
      }
    } catch (e) { return { __srTomlScalar: true, type: 'integer', value: (sign === '+' ? '+' : sign) + raw }; }
    return numeric;
  }
  function _tomlValue(text) {
    var s = String(text == null ? '' : text).trim();
    if (!s) return '';
    if ((s.slice(0, 3) === '"""' && s.slice(-3) === '"""') || (s.slice(0, 3) === "'''" && s.slice(-3) === "'''") || ((s.charAt(0) === '"' || s.charAt(0) === "'") && s.charAt(s.length - 1) === s.charAt(0))) return _tomlUnquote(s);
    if (s.charAt(0) === '[' && s.charAt(s.length - 1) === ']') return _tomlSplitTopLevel(s.slice(1, -1)).map(_tomlValue);
    if (s.charAt(0) === '{' && s.charAt(s.length - 1) === '}') { var table = {}; _tomlSplitTopLevel(s.slice(1, -1)).forEach(function (part) { var at = _tomlFindEquals(part); if (at >= 0) _tomlSet(table, _tomlKeyParts(part.slice(0, at)), _tomlValue(part.slice(at + 1))); }); return table; }
    if (/^(true|false)$/i.test(s)) return s.toLowerCase() === 'true';
    // TOML integer bases and decimal floats.
    if (/^[+-]?0x[0-9A-Fa-f](?:_?[0-9A-Fa-f])*$/.test(s)) return _tomlIntegerValue(s, 16);
    if (/^[+-]?0o[0-7](?:_?[0-7])*$/.test(s)) return _tomlIntegerValue(s, 8);
    if (/^[+-]?0b[01](?:_?[01])*$/.test(s)) return _tomlIntegerValue(s, 2);
    if (/^[+-]?(?:\d[\d_]*)(?:\.\d[\d_]*)?(?:[eE][+-]?\d[\d_]*)?$/.test(s)) {
      var isInteger = /^[+-]?\d[\d_]*$/.test(s);
      if (isInteger) {
        var decimal = s.replace(/_/g, ''), parsedDecimal = Number(decimal);
        if (!Number.isSafeInteger(parsedDecimal)) return { __srTomlScalar: true, type: 'integer', value: decimal };
        return parsedDecimal;
      }
      return Number(s.replace(/_/g, ''));
    }
    if (/^[+-]?(?:inf|nan)$/i.test(s)) return s.toLowerCase() === 'nan' ? NaN : (s.charAt(0) === '-' ? -Infinity : Infinity);
    // Preserve TOML date/time scalar semantics through a save round trip.
    if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return { __srTomlScalar: true, type: 'date', value: s };
    if (/^\d{2}:\d{2}:\d{2}(?:\.\d+)?$/.test(s)) return { __srTomlScalar: true, type: 'time', value: s };
    if (/^\d{4}-\d{2}-\d{2}[Tt ]\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:[Zz]|[+-]\d{2}:?\d{2})?$/.test(s)) return { __srTomlScalar: true, type: 'datetime', value: s };
    return s;
  }
  function _tomlParse(text) {
    var root = {}, current = root, pending = '', multiline = null, lines = String(text || '').replace(/^\uFEFF/, '').split(/\r?\n/);
    lines.forEach(function (physical) {
      var line;
      if (multiline) {
        line = physical;
        pending += '\n' + line;
        if (line.indexOf(multiline) >= 0) multiline = null;
        else return;
      } else {
        line = _tomlStripComment(physical).trim();
        if (!line && !pending) return;
        pending = pending ? pending + ' ' + line : line;
        var triple = line.indexOf('"""') >= 0 ? '"""' : (line.indexOf("'''") >= 0 ? "'''" : null);
        if (triple && (line.match(new RegExp(triple, 'g')) || []).length % 2 === 1) { multiline = triple; return; }
      }
      var opens = 0, closes = 0;
      if (pending.indexOf('"""') < 0 && pending.indexOf("'''") < 0) {
        opens = (pending.match(/[\[{]/g) || []).length;
        closes = (pending.match(/[\]}]/g) || []).length;
      }
      if (opens > closes) return;
      var header = pending.match(/^\[\[\s*(.*?)\s*\]\]$/) || pending.match(/^\[\s*(.*?)\s*\]$/);
      if (header) {
        var parts = _tomlKeyParts(header[1]);
        if (pending.indexOf('[[') === 0) {
          var parent = root;
          for (var i = 0; i < parts.length - 1; i++) { if (!_isObj(parent[parts[i]])) parent[parts[i]] = {}; parent = parent[parts[i]]; }
          var key = parts[parts.length - 1]; if (!Array.isArray(parent[key])) parent[key] = []; var item = {}; parent[key].push(item); current = item;
        } else { current = root; parts.forEach(function (part) { if (Array.isArray(current[part])) current = current[part][current[part].length - 1]; else { if (!_isObj(current[part])) current[part] = {}; current = current[part]; } }); }
        pending = ''; return;
      }
      var at = _tomlFindEquals(pending);
      if (at < 0) throw new Error('TOML 语法错误：缺少等号或表头: ' + pending);
      var keyParts = _tomlKeyParts(pending.slice(0, at));
      if (!keyParts.length) throw new Error('TOML 语法错误：缺少键名');
      _tomlSet(current, keyParts, _tomlValue(pending.slice(at + 1)));
      pending = '';
    });
    if (pending) {
      var pendingOpens = (pending.match(/[\[{]/g) || []).length;
      var pendingCloses = (pending.match(/[\]}]/g) || []).length;
      if (pendingOpens !== pendingCloses) throw new Error('TOML 语法错误：未闭合的数组或内联表');
      var at = _tomlFindEquals(pending);
      if (at < 0) throw new Error('TOML 语法错误：缺少等号或表头: ' + pending);
      var keyParts = _tomlKeyParts(pending.slice(0, at));
      if (!keyParts.length) throw new Error('TOML 语法错误：缺少键名');
      _tomlSet(current, keyParts, _tomlValue(pending.slice(at + 1)));
    }
    return root;
  }
  function _tomlQuoteKey(key) { return /^[A-Za-z0-9_-]+$/.test(String(key)) ? String(key) : JSON.stringify(String(key)); }
  function _tomlInline(value) {
    if (value === null || value === undefined) throw new Error('TOML 不支持 null 值，请删除字段或设置具体值');
    if (value && value.__srTomlScalar) return String(value.value);
    if (typeof value === 'string') return JSON.stringify(value);
    if (typeof value === 'boolean') return String(value);
    if (typeof value === 'number') { if (Number.isNaN(value)) return 'nan'; if (value === Infinity) return 'inf'; if (value === -Infinity) return '-inf'; return String(value); }
    if (Array.isArray(value)) return '[ ' + value.map(_tomlInline).join(', ') + ' ]';
    if (_isObj(value)) return '{ ' + Object.keys(value).map(function (k) { return _tomlQuoteKey(k) + ' = ' + _tomlInline(value[k]); }).join(', ') + ' }';
    return JSON.stringify(String(value));
  }
  function _tomlStringify(data) {
    var out = [];
    function emitTable(path, obj) {
      var scalar = [], complex = [];
      Object.keys(obj || {}).forEach(function (key) { var value = obj[key]; if (_isObj(value) && Object.keys(value).length) complex.push([key, value]); else if (Array.isArray(value) && value.length && value.every(_isObj)) complex.push([key, value]); else scalar.push([key, value]); });
      scalar.forEach(function (pair) { out.push(_tomlQuoteKey(pair[0]) + ' = ' + _tomlInline(pair[1])); });
      if (scalar.length && complex.length) out.push('');
      complex.forEach(function (pair) { var key = pair[0], value = pair[1], title = path.concat(key).map(_tomlQuoteKey).join('.'); if (Array.isArray(value)) value.forEach(function (item, index) { if (index || out.length) out.push(''); out.push('[[' + title + ']]'); emitTable(path.concat(key), item); }); else { if (out.length) out.push(''); out.push('[' + title + ']'); emitTable(path.concat(key), value); } });
    }
    emitTable([], _isObj(data) ? data : {});
    return out.join('\n') + '\n';
  }

  function _esc(v) { return String(v == null ? '' : v).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;'); }
  function _sound(name) { try { if (typeof playSound === 'function') playSound(name); } catch (e) {} }
  function _t(key, fallback, params) {
    var out = null;
    try { if (typeof I18N !== 'undefined' && I18N.t) { out = I18N.t(key, params); if (out === key) out = null; } } catch (e) {}
    out = out == null ? fallback : out;
    if (params) out = String(out).replace(/\{(\w+)\}/g, function (m, k) { return params[k] == null ? m : params[k]; });
    return out;
  }
  function _isObj(v) { return v && Object.prototype.toString.call(v) === '[object Object]' && !v.__srTomlScalar; }
  function _put(obj, key, value) { Object.defineProperty(obj, key, { value: value, enumerable: true, configurable: true, writable: true }); }
  function _clone(v) { if (Object.prototype.toString.call(v) === '[object Date]') return new Date(v.getTime()); if (Array.isArray(v)) return v.map(_clone); if (_isObj(v)) { var o = {}; Object.keys(v).forEach(function (k) { _put(o, k, _clone(v[k])); }); return o; } return v; }
  function _pathParts(path) {
    if (Array.isArray(path)) return path.slice();
    if (!path) return [];
    if (String(path).charAt(0) === '[') { try { return JSON.parse(path); } catch (e) {} }
    return String(path).split('.').filter(function (x) { return x !== ''; });
  }
  function _pathAttr(path) { return _esc(JSON.stringify(_pathParts(path))); }
  function _get(root, path) { var cur = root; _pathParts(path).some(function (p) { if (cur == null || !Object.prototype.hasOwnProperty.call(cur, p)) { cur = undefined; return true; } cur = cur[p]; return false; }); return cur; }
  function _set(root, path, value) {
    var parts = _pathParts(path); if (!parts.length) return;
    var cur = root;
    for (var i = 0; i < parts.length - 1; i++) {
      var p = parts[i];
      if (!Object.prototype.hasOwnProperty.call(cur, p) || cur[p] == null || typeof cur[p] !== 'object') _put(cur, p, typeof parts[i + 1] === 'number' ? [] : {});
      cur = cur[p];
    }
    var last = parts[parts.length - 1];
    _put(cur, last, value);
  }
  function _remove(root, path) {
    var parts = _pathParts(path); if (!parts.length) return;
    var parent = _get(root, parts.slice(0, -1)); if (parent == null) return;
    var last = parts[parts.length - 1];
    if (Array.isArray(parent)) parent.splice(Number(last), 1); else delete parent[last];
  }
  function _label(key) { var s = String(key == null ? '' : key).replace(/[_-]+/g, ' '); return s ? s.charAt(0).toUpperCase() + s.slice(1) : _t('sertraline.field', '字段'); }
  function _kindFor(key, value) {
    if (value && value.__srTomlScalar) return 'text';
    if (value === null) return 'null';
    if (typeof value === 'boolean') return 'bool';
    if (typeof value === 'number') return 'number';
    if (TEXTAREA_KEYS.test(String(key)) || (typeof value === 'string' && value.indexOf('\n') >= 0)) return 'textarea';
    return 'text';
  }
  function _fieldHint(key, value) {
    var k = String(key || '').toLowerCase();
    var map = { material: 'hint.material', name: 'hint.name', custom_name: 'hint.name', item_name: 'hint.itemName', 'item-name': 'hint.itemName', lore: 'hint.lore', 'item-model': 'hint.itemModel', item_model: 'hint.itemModel', type: 'hint.type', id: 'hint.id', amount: 'hint.number', weight: 'hint.number', count: 'hint.number', operation: 'hint.operation', slot: 'hint.slot', script: 'hint.script', js: 'hint.script', gjs: 'hint.script', javascript: 'hint.script', kether: 'hint.script', fluxon: 'hint.script', jexl: 'hint.script', condition: 'hint.condition', conditions: 'hint.condition', vals: 'hint.vals', val: 'hint.vals', vars: 'hint.vars', var: 'hint.vars', dynamics: 'hint.dynamics', dynamic: 'hint.dynamics', 'keep-context': 'hint.keepContext', keepcontext: 'hint.keepContext', actions: 'hint.actions', gem: 'hint.gem', 'gem-slots': 'hint.gemSlots', gemslots: 'hint.gemSlots', 'lore-format': 'hint.loreFormat', loreformat: 'hint.loreFormat', tier: 'hint.tier', level: 'hint.level', 'compare-path': 'hint.comparePath', comparepath: 'hint.comparePath', 'revision-id': 'hint.revisionId', revisionid: 'hint.revisionId', 'no-sertraline-id': 'hint.noSertralineId', nosertralineid: 'hint.noSertralineId', flags: 'hint.flags', enchants: 'hint.enchantments', enchantments: 'hint.enchantments', 'stored-enchants': 'hint.enchantments', attributes: 'hint.attributes' };
    return map[k] ? _itemT(map[k], _itemT('hint.default', 'Edit this field according to its value type.')) : _itemT('hint.default', 'Edit this field according to its value type.');
  }
  function _valueControl(path, key, value, meta) {
    meta = meta || {};
    var kind = meta.type && meta.type !== 'auto' ? meta.type : _kindFor(key, value), p = _pathAttr(path), label = meta.label || _label(key);
    var displayValue = value && value.__srTomlScalar ? value.value : value;
    var tomlType = value && value.__srTomlScalar ? value.type : '';
    var hint = meta.hint || _fieldHint(key, value);
    if (kind === 'bool') return '<label class="sr-check"><input type="checkbox" data-sr-path="' + p + '" data-sr-kind="bool"' + (value ? ' checked' : '') + '> ' + _fieldLabelHtml(label, key, hint, _pathParts(path).join('.')) + '</label>';
    if (kind === 'null') return '<label class="sr-check"><input type="checkbox" data-sr-path="' + p + '" data-sr-kind="null" checked> ' + _fieldLabelHtml(label + ' (null)', key, hint, _pathParts(path).join('.')) + '</label>';
    var options = meta.options || (meta.type ? null : ENUMS[String(key)]), control;
    if (options && (meta.options || options.indexOf(String(value)) >= 0)) {
      var unknownOption = value !== undefined && value !== null && options.indexOf(String(value)) < 0 ? '<option value="' + _esc(value) + '" selected>' + _esc(_t('sertraline.unknownEnumValue', '未列出的值: {value}', { value: value })) + '</option>' : '';
      control = '<select class="sr-input" data-sr-path="' + p + '" data-sr-kind="select"' + (tomlType ? ' data-sr-toml-type="' + _esc(tomlType) + '"' : '') + '><option value="">' + _esc(_t('sertraline.unset', '未设置')) + '</option>' + unknownOption + options.map(function (x) { return '<option value="' + _esc(x) + '"' + (String(value) === x ? ' selected' : '') + '>' + _esc(x) + '</option>'; }).join('') + '</select>';
    } else if (kind === 'textarea') {
      control = '<textarea class="sr-input sr-textarea" data-sr-path="' + p + '" data-sr-kind="textarea"' + (tomlType ? ' data-sr-toml-type="' + _esc(tomlType) + '"' : '') + '>' + _esc(displayValue == null ? '' : displayValue) + '</textarea>';
    } else if (kind === 'color' && /^#[0-9a-f]{6}$/i.test(String(displayValue || ''))) {
      control = '<input class="sr-input sr-color-input" data-sr-path="' + p + '" data-sr-kind="color" type="color" value="' + _esc(displayValue) + '">';
    } else {
      var bounds = (meta.min != null ? ' min="' + _esc(meta.min) + '"' : '') + (meta.max != null ? ' max="' + _esc(meta.max) + '"' : '');
      var step = meta.step != null ? ' step="' + _esc(meta.step) + '"' : '';
      control = '<input class="sr-input" data-sr-path="' + p + '" data-sr-kind="' + kind + '"' + (tomlType ? ' data-sr-toml-type="' + _esc(tomlType) + '"' : '') + bounds + step + ' type="' + (kind === 'number' ? 'number' : 'text') + '" value="' + _esc(displayValue == null ? '' : displayValue) + '">';
    }
    return '<label class="sr-field">' + _fieldLabelHtml(label, key, hint, _pathParts(path).join('.')) + control + '</label>';
  }
  function _typeOptions(attr) {
    return '<select class="sr-add-type" ' + attr + '><option value="auto">' + _esc(_t('sertraline.auto', '自动')) + '</option><option value="text">' + _esc(_t('sertraline.text', '文本')) + '</option><option value="number">' + _esc(_t('sertraline.number', '数字')) + '</option><option value="bool">' + _esc(_t('sertraline.boolean', '布尔')) + '</option><option value="object">' + _esc(_t('sertraline.object', '对象')) + '</option><option value="list">' + _esc(_t('sertraline.list', '列表')) + '</option><option value="null">null</option></select>';
  }
  function _newValue(type, path, list) {
    if (!type || type === 'auto') return _defaultForList(path || [], list || []);
    if (type === 'number') return 0;
    if (type === 'bool') return false;
    if (type === 'object') return {};
    if (type === 'list') return [];
    if (type === 'null') return null;
    return '';
  }
  function _defaultForList(path, list) {
    if (list.length) return _clone(list[0]);
    var key = String(_pathParts(path).slice(-1)[0] || '').toLowerCase();
    // Sertraline recipes accept strings for ingredients and pattern rows.
    // Adding an empty object here creates a document the plugin rejects.
    if (/^(ingredients?|ingredient|pattern)$/.test(key)) return '';
    if (/actions|elements|outputs|inputs|conditions|functions?|modifiers|attributes|ingredients|components/.test(key)) return {};
    return '';
  }
  function _orderedKeys(obj, rootCategory) {
    var keys = Object.keys(obj || {});
    if (rootCategory === 'workspace') return ITEM_ORDER.filter(function (k) { return keys.indexOf(k) >= 0; }).concat(keys.filter(function (k) { return ITEM_ORDER.indexOf(k) < 0; }));
    var priority = ['name', 'description', 'material', 'color', 'weight', 'parent', 'tier', 'level', 'type', 'lore-format', 'provider', 'format', 'pattern', 'ingredients', 'ingredient', 'result'];
    return priority.filter(function (k) { return keys.indexOf(k) >= 0; }).concat(keys.filter(function (k) { return priority.indexOf(k) < 0; }));
  }
  function _renderNode(path, key, value, depth, rootCategory) {
    var p = _pathAttr(path), label = key === '' ? '' : _label(key), html = '';
    if (Array.isArray(value)) {
      html += '<section class="sr-node sr-list" data-sr-path="' + p + '"><div class="sr-node-head"><span>' + _esc(label) + ' <code>' + _esc(key) + '</code>' + _hintIcon(_fieldHint(key, value), _pathParts(path).join('.')) + '</span><span class="sr-node-actions">' + _typeOptions('data-sr-list-type="' + p + '"') + '<button class="cv-btn cv-btn-secondary cv-btn-sm" data-sr-list-add="' + p + '">' + _esc(_t('sertraline.addItem', '添加项目')) + '</button>' + (path.length ? '<button class="cv-btn cv-btn-danger cv-btn-sm" data-sr-remove="' + p + '">' + _esc(_t('sertraline.deleteList', '删除列表')) + '</button>' : '') + '</span></div><div class="sr-node-body">';
      value.forEach(function (item, i) { html += '<div class="sr-list-item"><div class="sr-list-index">#' + (i + 1) + '<button class="cv-btn cv-btn-danger cv-btn-sm" data-sr-remove="' + _pathAttr(path.concat(i)) + '">' + _esc(_t('sertraline.delete', '删除')) + '</button></div>' + _renderNode(path.concat(i), String(i + 1), item, depth + 1, rootCategory) + '</div>'; });
      return html + '</div></section>';
    }
    if (_isObj(value)) {
      var keys = _orderedKeys(value, depth === 0 ? rootCategory : null);
      html += '<section class="sr-node sr-object" data-sr-path="' + p + '"><div class="sr-node-head"><span>' + _esc(label || _title(rootCategory)) + (key ? ' <code>' + _esc(key) + '</code>' : '') + _hintIcon(_fieldHint(key || rootCategory, value), _pathParts(path).join('.')) + '</span><span class="sr-node-actions"><input class="sr-input sr-add-key" placeholder="' + _esc(_t('sertraline.fieldName', '字段名')) + '">' + _typeOptions('data-sr-object-type="' + p + '"') + '<button class="cv-btn cv-btn-secondary cv-btn-sm" data-sr-object-add="' + p + '">' + _esc(_t('sertraline.addField', '添加字段')) + '</button>' + (path.length ? '<button class="cv-btn cv-btn-danger cv-btn-sm" data-sr-remove="' + p + '">' + _esc(_t('sertraline.deleteObject', '删除对象')) + '</button>' : '') + '</span></div><div class="sr-node-body">';
      keys.forEach(function (k) { html += _renderNode(path.concat(k), k, value[k], depth + 1, rootCategory); });
      return html + '</div></section>';
    }
    return '<div class="sr-leaf">' + _valueControl(path, key, value) + (path.length ? '<span class="sr-leaf-actions"><button class="cv-btn cv-btn-secondary cv-btn-sm" data-sr-set-null="' + p + '">null</button><button class="cv-btn cv-btn-danger cv-btn-sm" data-sr-remove="' + p + '">' + _esc(_t('sertraline.delete', '删除')) + '</button></span>' : '') + '</div>';
  }
  function _categoryFromData(data) {
    if (!_isObj(data)) return 'generic';
    if (Object.keys(data).some(function (id) { var value = data[id]; return _isObj(value) && value.type && value.result !== undefined && ENUMS.type.indexOf(String(value.type).toUpperCase()) >= 0; })) return 'recipes';
    if (_isObj(data.attributes) || _isObj(data.attribute_operations) || Object.keys(data).some(function (id) { var value = data[id]; return _isObj(value) && (value.base !== undefined || value.derived !== undefined || value.constraint !== undefined || value.operations !== undefined); })) return 'attributes';
    if (Object.keys(data).some(function (id) { var value = data[id]; return _isObj(value) && (value.provider || value.type) && (value.result !== undefined || value.ingredient !== undefined || value.ingredients !== undefined); })) return 'recipes';
    if (Object.keys(data).some(function (id) { var value = data[id]; return _isObj(value) && (value.color !== undefined || value.weight !== undefined); })) return 'tiers';
    if (Object.keys(data).some(function (id) { var value = data[id]; return _isObj(value) && value.parent !== undefined; })) return 'types';
    if (Object.keys(data).some(function (id) { var value = data[id]; return _isObj(value) && value.script !== undefined && value.type !== undefined; })) return 'scripts';
    if (Object.keys(data).some(function (id) { var value = data[id]; return _isObj(value) && (value.bind !== undefined || value.class !== undefined || value.listen !== undefined) && (value.eval !== undefined || value.script !== undefined); })) return 'global-listeners';
    if (Object.keys(data).some(function (id) { var value = data[id]; return _isObj(value) && _isObj(value.display) && (value.recipes !== undefined || value.display.key !== undefined); })) return 'crafting-stations';
    if (Object.keys(data).some(function (id) { var value = data[id]; return _isObj(value) && (value.elements !== undefined || value.mode !== undefined); })) return 'lore-formats';
    if (Object.keys(data).some(function (id) { return _isObj(data[id]) && (data[id].sertraline || data[id].xbuilder || data[id].minecraft); })) return 'workspace';
    if (ITEM_ROOT_ORDER.some(function (processor) { return _isObj(data[processor]) && Object.keys(data[processor]).some(function (key) { return key !== 'feature'; }); })) return 'workspace';
    if (Object.keys(data).some(function (id) { var value = data[id]; return _isObj(value) && value['$template'] !== undefined; })) return 'templates';
    if (_isObj(data) && data['config-version'] !== undefined) return 'settings';
    return 'generic';
  }
  function _isUnderConfirmedRoot(filePath) {
    var p = String(filePath || '').replace(/\\/g, '/').replace(/\/+$/, '').toLowerCase();
    var roots = ROOT.__sertralineProjectRoots || [];
    return roots.some(function (root) {
      var r = String(root || '').replace(/\\/g, '/').replace(/\/+$/, '').toLowerCase();
      if (!r || p.indexOf(r + '/') !== 0) return false;
      var relative = p.slice(r.length + 1);
      var segments = relative.split('/').filter(function (part) { return part !== ''; });
      var fileName = segments[segments.length - 1] || '';
      var resourceAt = -1;
      for (var ri = 0; ri + 2 < segments.length; ri++) {
        if (segments[ri] === 'src' && segments[ri + 1] === 'main' && segments[ri + 2] === 'resources') { resourceAt = ri + 3; break; }
      }
      // Source checkouts only expose Sertraline data below the common-files
      // resource tree. This prevents Kotlin/Gradle resources named workspace,
      // lang, scripts, etc. from being claimed by the visual editor.
      if (resourceAt >= 0) {
        var resourceParts = segments.slice(resourceAt);
        if (resourceParts.length && (SR_DATA_DIRS.indexOf(resourceParts[0]) >= 0 || (resourceParts[0] === 'internal' && resourceParts[1] === 'mapping'))) return true;
        if (SR_ROOT_FILES.test(fileName) && segments.slice(0, resourceAt).indexOf('common-files') >= 0) return true;
        return false;
      }
      if (SR_ROOT_FILES.test(fileName) && (segments.length === 1 || segments.some(function (part) { return part === 'config' || part === 'resources'; }))) return true;
      if (segments.length && SR_DATA_DIRS.indexOf(segments[0]) >= 0) return true;
      if (segments[0] === 'internal' && segments[1] === 'mapping') return true;
      return false;
    });
  }
  function _category(filePath, data) {
    // A file can be opened directly before the project detector finishes. Use
    // the canonical common-files resource path for its category immediately.
    var loosePath = String(filePath || '').replace(/\\/g, '/').toLowerCase();
    var looseMarker = '/common-files/src/main/resources/';
    var looseAt = loosePath.indexOf(looseMarker);
    if (looseAt >= 0) {
      var looseRelative = loosePath.slice(looseAt + looseMarker.length), looseParts = looseRelative.split('/').filter(function (part) { return part; }), looseFile = looseParts[looseParts.length - 1] || '';
      if (looseParts.length === 1 && /^(config|manager|experimental)\.(?:ya?ml|json|toml|tml|conf)$/.test(looseFile)) return 'settings';
      if (looseParts.length === 1 && /^custom-events\.(?:ya?ml|json|toml|tml|conf)$/.test(looseFile)) return 'custom-events';
      var looseDir = looseParts[0];
      if (SR_DATA_DIRS.indexOf(looseDir) >= 0) return looseDir;
    }
    if (_isUnderConfirmedRoot(filePath)) {
      var confirmedPath = String(filePath || '').replace(/\\/g, '/').toLowerCase();
      var matchingRoots = (ROOT.__sertralineProjectRoots || []).map(function (root) { return String(root).replace(/\\/g, '/').replace(/\/+$/, '').toLowerCase(); }).filter(function (root) { return root && confirmedPath.indexOf(root + '/') === 0; }).sort(function (a, b) { return b.length - a.length; });
      var relativePath = matchingRoots.length ? confirmedPath.slice(matchingRoots[0].length + 1) : confirmedPath;
      var confirmedSegments = relativePath.split('/').filter(function (part) { return part !== ''; });
      var confirmedCategoryDirs = SR_DIRS.concat(SR_MISC_DIRS);
      var confirmedFileName = confirmedSegments[confirmedSegments.length - 1] || '';
      var firstDataDir = -1;
      for (var ri = 0; ri + 2 < confirmedSegments.length; ri++) if (confirmedSegments[ri] === 'src' && confirmedSegments[ri + 1] === 'main' && confirmedSegments[ri + 2] === 'resources') { firstDataDir = ri + 3; break; }
      var categoryParts = firstDataDir >= 0 ? confirmedSegments.slice(firstDataDir) : confirmedSegments;
      if (categoryParts.length === 1 && /^(manager|experimental)\.(?:ya?ml|json|toml|tml|conf)$/.test(confirmedFileName)) return 'settings';
      if (categoryParts.length === 1 && /^custom-events\.(?:ya?ml|json|toml|tml|conf)$/.test(confirmedFileName)) return 'custom-events';
      if (categoryParts[0] === 'internal' && categoryParts[1] === 'mapping') return 'generic';
      if (confirmedCategoryDirs.indexOf(categoryParts[0]) >= 0) return categoryParts[0];
      if (/(^|\/)config\.(?:ya?ml|json|toml|tml|conf)$/.test(confirmedPath)) return 'settings';
    }
    var contentCategory = _categoryFromData(data);
    if (contentCategory !== 'generic') return contentCategory;
    if (!_isUnderConfirmedRoot(filePath)) return 'generic';
    var p = String(filePath || '').replace(/\\/g, '/').toLowerCase();
    var fileName = p.split('/').pop();
    if (/^(manager|experimental)\.(?:ya?ml|json|toml|tml|conf)$/.test(fileName)) return 'settings';
    if (/^custom-events\.(?:ya?ml|json|toml|tml|conf)$/.test(fileName)) return 'custom-events';
    var categoryDirs = SR_DIRS.concat(SR_MISC_DIRS);
    var segments = p.split('/').filter(function (part) { return part !== ''; });
    var resourceIndex = -1;
    for (var si = 0; si + 2 < segments.length; si++) if (segments[si] === 'src' && segments[si + 1] === 'main' && segments[si + 2] === 'resources') { resourceIndex = si + 3; break; }
    var directParts = resourceIndex >= 0 ? segments.slice(resourceIndex) : segments;
    if (categoryDirs.indexOf(directParts[0]) >= 0) return directParts[0];
    if (/(^|\/)config\.(?:ya?ml|json|toml|tml|conf)$/.test(p) || (_isObj(data) && data['config-version'] !== undefined)) return 'settings';
    return 'generic';
  }
  function _title(category) {
    var keys = { workspace: 'item', tiers: 'tier', levels: 'level', types: 'type', recipes: 'recipe', attributes: 'attribute', 'lore-formats': 'loreFormat', 'crafting-stations': 'craftingStation', settings: 'settings', 'custom-events': 'customEvents', generic: 'config' };
    var key = keys[category] || 'config';
    var fallback = ({ workspace: '物品', tiers: '品质', levels: '等级', types: '类型', recipes: '配方', attributes: '属性', 'lore-formats': 'Lore 格式', 'crafting-stations': '合成站', settings: '设置', 'custom-events': '自定义事件', generic: '配置' })[category] || '配置';
    return _t('sertraline.category.' + key, fallback);
  }
  function _entryMode(category, data) {
    if (ENTRY_CATEGORIES.indexOf(category) < 0) return false;
    // Attribute files normally use root sections. The loader also accepts a
    // flat map of attribute IDs, which can use the entry navigator.
    if (category === 'attributes' && (_isObj(data) && (data.attributes !== undefined || data.attribute_operations !== undefined))) return false;
    if (!_isObj(data)) return false;
    // A malformed entry must not change the entire document into a root editor.
    return true;
  }
  function _entrySummary(category, id, value) { if (category === 'workspace') return String(_get(value, ['xbuilder', 'name']) || _get(value, ['minecraft', 'name']) || id).replace(/<[^>]+>/g, ''); if (value && value.name) return String(value.name).replace(/<[^>]+>/g, ''); if (category === 'recipes' && value && value.type) return String(value.type); return id; }
  function _newEntry(category, id) {
    if (category === 'workspace') return { sertraline: {}, xbuilder: { material: 'STONE' } };
    if (category === 'tiers' || category === 'levels') return { name: id, description: '', color: '<white>', weight: 1 };
    if (category === 'types') return { name: id, description: '' };
    if (category === 'recipes') return { provider: 'SIMPLE', type: 'CRAFTING', format: 'SHAPED', pattern: ['XXX', '   ', '   '], ingredients: { X: 'minecraft:stone' }, result: { id: 'minecraft:stone', count: 1 } };
    if (category === 'attributes') return { base: 0 };
    if (category === 'lore-formats') return { elements: [], settings: { overwrite: true, 'auto-skip-blank': true } };
    if (category === 'crafting-stations') return { display: { title: '', layout: [], key: 'I', elements: {} }, recipes: {} };
    if (category === 'global-listeners') return { bind: 'org.bukkit.event.player.PlayerJoinEvent', async: false, eval: { graaljs: 'void 0;' } };
    if (category === 'custom-events') return { class: 'org.bukkit.event.player.PlayerJoinEvent', priority: 'NORMAL', 'accept-cancelled': false, 'item-source': ['main-hand', 'off-hand'] };
    if (category === 'scripts') return { type: 'graaljs', script: 'void 0;' };
    if (category === 'templates') return { xbuilder: { material: 'STONE', name: '%{name?:Unnamed}' } };
    return {};
  }
  function _entryData(data, key) { var v = data && data[key]; return _isObj(v) ? v : null; }
  function _loadDocument(text, filePath) {
    try {
      var ext = _extension(filePath);
      var source = String(text || '').replace(/^\uFEFF/, '');
      if (ext === '.json') return source.trim() ? JSON.parse(source) : {};
      if (ext === '.toml' || ext === '.tml') return _tomlParse(text || '');
      return YAML ? YAML.load(source) : null;
    } catch (e) { return null; }
  }
  function _looksLikeSertralineItemDocument(doc) {
    if (!_isObj(doc)) return false;
    if (ITEM_ROOT_ORDER.some(function (processor) { return _isObj(doc[processor]) && Object.keys(doc[processor]).some(function (key) { return key !== 'feature'; }); })) return true;
    return Object.keys(doc).some(function (id) {
      var item = doc[id];
      if (!_isObj(item)) return false;
      return ITEM_ORDER.some(function (processor) {
        if (HIDDEN_ITEM_SECTIONS[processor]) return false;
        if (!_isObj(item[processor])) return false;
        return Object.keys(item[processor]).some(function (key) { return key !== 'feature'; });
      });
    });
  }
  function _looksLikeSertralineRecipeDocument(doc) {
    if (!_isObj(doc)) return false;
    return Object.keys(doc).some(function (id) {
      var recipe = doc[id];
      var provider = String(recipe && recipe.provider || '').toUpperCase();
      var type = String(recipe && recipe.type || '').toUpperCase();
      return _isObj(recipe) && (provider === 'SIMPLE' || provider === 'COMPLEX' || ENUMS.type.indexOf(type) >= 0) &&
        (recipe.result !== undefined || recipe.ingredient !== undefined || recipe.ingredients !== undefined);
    });
  }
  function _looksLikeSertralineAttributeDocument(doc) {
    if (!_isObj(doc)) return false;
    if (_isObj(doc.attributes) || _isObj(doc.attribute_operations)) return true;
    return Object.keys(doc).some(function (id) {
      var value = doc[id];
      return _isObj(value) && (value.base !== undefined || value.derived !== undefined || value.constraint !== undefined || value.operations !== undefined);
    });
  }
  function _looksLikeSertralineTierLevelDocument(doc) {
    if (!_isObj(doc)) return false;
    return Object.keys(doc).some(function (id) {
      var value = doc[id];
      return _isObj(value) && (value.color !== undefined || value.weight !== undefined) && (value.name !== undefined || value.description !== undefined);
    });
  }
  function _looksLikeSertralineTypeDocument(doc) {
    if (!_isObj(doc)) return false;
    return Object.keys(doc).some(function (id) {
      var value = doc[id];
      return _isObj(value) && value.parent !== undefined && (value.name !== undefined || value.description !== undefined);
    });
  }
  function _looksLikeSertralineConfigDocument(doc) {
    if (!_isObj(doc)) return false;
    var markers = ['config-version', 'debug', 'lang', 'async-logging', 'metrics', 'item-update', 'file-load', 'script', 'preload', 'modules', 'placeholders', 'rebuild', 'gem', 'packet', 'tags', 'attribute', 'action', 'database', 'messages', 'performance', 'fixes', 'fast-minimessage'];
    var hits = markers.filter(function (key) { return doc[key] !== undefined; });
    // Two generic keys such as debug + lang occur in many unrelated plugin
    // configs. Require a distinctive Sertraline key, or a larger cluster of
    // settings before content alone can identify the document.
    return ['config-version', 'async-logging', 'item-update', 'file-load', 'fast-minimessage'].some(function (key) { return doc[key] !== undefined; }) || hits.length >= 4;
  }
  function _looksLikeSertralineTemplateDocument(doc) {
    if (!_isObj(doc)) return false;
    return Object.keys(doc).some(function (id) { return _isObj(doc[id]) && doc[id]['$template'] !== undefined; });
  }
  function _looksLikeSertralineScriptDocument(doc) {
    if (!_isObj(doc)) return false;
    var kinds = ['graaljs', 'javascript', 'kether', 'fluxon', 'jexl'];
    return Object.keys(doc).some(function (id) { var script = doc[id]; return _isObj(script) && kinds.indexOf(String(script.type || '').toLowerCase()) >= 0 && script.script !== undefined; });
  }
  function _looksLikeSertralineListenerDocument(doc) {
    if (!_isObj(doc)) return false;
    return Object.keys(doc).some(function (id) { var listener = doc[id]; return _isObj(listener) && (listener.bind !== undefined || listener.class !== undefined) && (listener.eval !== undefined || listener.script !== undefined); });
  }
  function _looksLikeSertralineMappingDocument(doc) {
    if (!_isObj(doc)) return false;
    return Object.keys(doc).some(function (key) { return /^(sertraline|xbuilder|visual|minecraft|mmo|common|eco):/.test(key) && Array.isArray(doc[key]); });
  }
  function _itemSectionNames(entry) {
    var preferred = ['xbuilder', 'sertraline', 'common', 'minecraft', 'visual', 'mmo', 'custom_data', 'chotenatb', 'chotenatb_complex', 'attribute', 'settings', 'eco'];
    // These integrations have their own editors/config folders. Keep their source data
    // untouched, but do not expose duplicate item tabs in the Sertraline item editor.
    var hidden = { chotenatb: 1, chotenatb_complex: 1, eco: 1 };
    var names = preferred.filter(function (name) { return !hidden[name]; });
    ITEM_ORDER.forEach(function (name) { if (!hidden[name] && names.indexOf(name) < 0) names.push(name); });
    if (!hidden['attribute-modifiers']) names.push('attribute-modifiers');
    Object.keys(entry || {}).forEach(function (key) {
      if (!hidden[key] && names.indexOf(key) < 0) names.push(key);
    });
    return names;
  }
  function _itemT(key, fallback, params) { return _t('sertraline.item.' + key, fallback, params); }
  function _itemSectionLabel(name) { var key = ITEM_SECTION_LABELS[name]; return key ? _t(key, _label(name)) : _label(name); }
  function _renderSectionMeta(name) {
    var key = ITEM_SECTION_HINTS[name];
    var hint = key ? _t(key, '') : '';
    return '<div class="sr-section-meta"><strong>' + _esc(_itemSectionLabel(name)) + _hintIcon(hint, 'section.' + name) + '</strong></div>';
  }
  function _schemaLabel(key) {
    var raw = String(key).replace(/[^a-zA-Z0-9_-]/g, '_'), candidates = [raw];
    if (raw.indexOf('-') >= 0) candidates.push(raw.replace(/-/g, '_'));
    if (raw.indexOf('_') >= 0) candidates.push(raw.replace(/_/g, '-'));
    for (var i = 0; i < candidates.length; i++) {
      var translated = _t('sertraline.item.field.' + candidates[i], null);
      if (translated) return translated;
    }
    return _label(key);
  }
  function _schemaVersion(v) {
    if (typeof v === 'string' && /^\d+\.\d+(?:\.\d+)?$/.test(v.trim())) return v.trim();
    var n = Number(v); if (!Number.isFinite(n)) return String(v || '');
    var s = String(Math.floor(n));
    if (s.length === 5) {
      var patch = s.slice(3).replace(/^0+(?=\d)/, '');
      return s.charAt(0) + '.' + s.slice(1, 3) + '.' + patch;
    }
    return s.length === 4 ? s.charAt(0) + '.' + s.slice(1) : s;
  }
  function _schemaVersionText(version) {
    if (!version) return '';
    var limits = [];
    if (version.min != null) limits.push(_itemT('versionFrom', 'Minecraft {version}+', { version: _schemaVersion(version.min) }));
    else if (version.minExclusive != null) limits.push(_itemT('versionAfter', 'After Minecraft {version}', { version: _schemaVersion(version.minExclusive) }));
    if (version.max != null) limits.push(_itemT('versionThrough', 'Through Minecraft {version}', { version: _schemaVersion(version.max) }));
    else if (version.maxExclusive != null) limits.push(_itemT('versionBefore', 'Before Minecraft {version}', { version: _schemaVersion(version.maxExclusive) }));
    return limits.length ? limits.join(' / ') : version.expression || '';
  }
  function _schemaDefault(desc) {
    desc = desc || { kind: 'text' };
    if (desc.kind === 'marker') return {};
    if (desc.kind === 'object' || desc.kind === 'map') return {};
    if (desc.kind === 'list') { var list = []; if (desc.fixedLength) for (var i = 0; i < desc.fixedLength; i++) list.push(_schemaDefault(desc.item)); return list; }
    if (desc.kind === 'boolean') return false;
    if (desc.kind === 'number') return desc.min != null ? desc.min : 0;
    if (desc.kind === 'enum') return desc.options && desc.options.length ? desc.options[0] : '';
    if (desc.kind === 'union') return _schemaDefault(desc.options && desc.options[0]);
    if (desc.kind === 'color') return '#ffffff';
    return '';
  }
  function _schemaType(value) {
    if (Array.isArray(value)) return 'list';
    if (_isObj(value)) return 'object';
    if (typeof value === 'boolean') return 'boolean';
    if (typeof value === 'number') return 'number';
    return 'text';
  }
  function _schemaDescForValue(value) { var type = _schemaType(value); return type === 'object' ? { kind: 'map', value: { kind: 'any' } } : type === 'list' ? { kind: 'list', item: { kind: 'any' } } : { kind: type }; }
  function _schemaHint(key, desc, field) {
    if (field && field.itemHelp) return _t('sertraline.help.' + field.itemHelp, field.itemFallback);
    if (desc && desc.help) return _t('sertraline.help.' + desc.help, desc.fallback);
    if (desc && desc.config && ['id', 'name', 'amount', 'type', 'attributes', 'slot', 'color', 'operation', 'level', 'tier'].indexOf(key) >= 0) return _itemT('type.' + desc.kind, desc.kind);
    var rawKey = String(key).replace(/[^a-zA-Z0-9_-]/g, '_');
    var hintAlias = { vals: 'vals', val: 'vals', vars: 'vars', var: 'vars', dynamics: 'dynamics', dynamic: 'dynamics', actions: 'actions', action: 'actions', 'item-model': 'itemModel', item_model: 'itemModel', 'item-name': 'itemName', item_name: 'itemName', 'custom-model-data': 'customModelData', custom_model_data: 'customModelData', 'lore-format': 'loreFormat', 'keep-context': 'keepContext', 'gem-slots': 'gemSlots', 'compare-path': 'comparePath', compare: 'comparePath', 'revision-id': 'revisionId', 'no-sertraline-id': 'noSertralineId', 'stored-enchants': 'enchantments', enchants: 'enchantments' };
    var help = _itemT('hint.' + (hintAlias[rawKey] || rawKey), '');
    // Schema based fields use the same CraftEngine style hint button as the
    // processor fields. Reuse the richer field hint catalog for common keys
    // such as material, name and lore instead of falling back to a generic tip.
    if (!help || help === 'hint.' + (hintAlias[rawKey] || rawKey)) help = _fieldHint(key, null);
    if (!help) help = _itemT('hint.default', 'Edit this field according to its value type.');
    var version = field && field.version ? _schemaVersionText(field.version) : '';
    var required = field && field.required ? _itemT('required', 'Required') : '';
    var positive = field && field.positive ? _itemT('positive', 'Must be greater than 0') : '';
    var bounds = field && field.descriptor && field.descriptor.kind === 'number' ? field.descriptor : desc;
    var range = bounds && (bounds.min != null || bounds.max != null) ? _itemT('numberRange', 'Range: {min} to {max}', { min: bounds.min == null ? '−∞' : bounds.min, max: bounds.max == null ? '∞' : bounds.max }) : '';
    return [help, version, required, positive, range].filter(Boolean).join(' · ');
  }
  function _schemaFieldHeader(key, desc, field) {
    var hint = _schemaHint(key, desc, field);
    return '<div class="sr-schema-head"><span>' + _esc(_schemaLabel(key)) + ' <code>' + _esc(key) + '</code>' + _hintIcon(hint, String(key)) + '</span></div>';
  }
  function _schemaSelect(path, key, value, options, nullable) {
    var p = _pathAttr(path), html = '<select class="sr-input" data-sr-path="' + p + '" data-sr-kind="select"><option value="">' + _esc(nullable ? _itemT('unset', 'Unset') : _itemT('choose', 'Select…')) + '</option>';
    var listed = (options || []).some(function (option) { return String(option) === String(value); });
    if (!listed && value !== undefined && value !== null) html += '<option value="' + _esc(value) + '" selected>' + _esc(_itemT('unknownEnumValue', 'Unlisted value: {value}', { value: value })) + '</option>';
    (options || []).forEach(function (option) { html += '<option value="' + _esc(option) + '"' + (String(value) === String(option) ? ' selected' : '') + '>' + _esc(_itemT('enum.' + option, option.replace(/[_-]+/g, ' '))) + '</option>'; });
    return html + '</select>';
  }
  function _renderSchemaValue(path, key, value, desc, field) {
    desc = desc || { kind: 'any' }; field = field || {};
    var kind = desc.kind || 'any', p = _pathAttr(path);
    if (value === undefined) {
      if (kind === 'boolean') value = desc.defaultValue === true;
      else if (kind === 'number') value = '';
      else if (kind === 'text' || kind === 'color') value = '';
      else if (kind === 'enum' || kind === 'union') value = undefined;
      else if (kind === 'list') value = [];
      else if (kind === 'object' || kind === 'map') value = {};
      else if (kind === 'marker') value = {};
    }
    // Preserve legacy shapes and unresolved templates. Never present an existing
    // collection as a blank input that overwrites it on the first keystroke.
    if (value !== undefined && desc.config && kind !== 'union' && kind !== 'any' &&
        kind !== _schemaType(value) && !(kind === 'map' && _isObj(value)) && !(kind === 'enum' && typeof value === 'string')) {
      return _renderNode(path, key, value, 0, null);
    }
    if (kind === 'any' && value === null) return _valueControl(path, key, null, { type: 'null' });
    if (kind === 'any') { desc = _schemaDescForValue(value); kind = desc.kind; }
    if (kind === 'union') {
      var options = desc.options || [], selected = -1;
      for (var ui = 0; ui < options.length; ui++) if (options[ui].kind === _schemaType(value) || (options[ui].kind === 'map' && _isObj(value))) { selected = ui; break; }
      if (selected < 0 && value !== undefined && desc.config) return _renderNode(path, key, value, 0, null);
      if (selected < 0) selected = 0;
      var choice = '<select class="sr-input sr-union-select" data-sr-union-path="' + p + '" data-sr-union-desc="' + _esc(JSON.stringify(desc)) + '">';
      options.forEach(function (option, oi) { choice += '<option value="' + oi + '"' + (oi === selected ? ' selected' : '') + '>' + _esc(_itemT('type.' + option.kind, option.kind)) + '</option>'; });
      choice += '</select>';
      return '<div class="sr-schema-block">' + _schemaFieldHeader(key, desc, field) + choice + _renderSchemaValue(path, key, value, options[selected] || { kind: 'text' }, field) + '</div>';
    }
    if (kind === 'boolean') return _valueControl(path, key, value, { type: 'bool', label: _schemaLabel(key), hint: _schemaHint(key, desc, field) });
    if (kind === 'number') return _valueControl(path, key, value, { type: 'number', label: _schemaLabel(key), hint: _schemaHint(key, desc, field), step: /^(int|long|byte|short)$/.test(desc.numberType || '') ? '1' : 'any', min: desc.min, max: desc.max });
    if (kind === 'enum') return '<label class="sr-field">' + _fieldLabelHtml(_schemaLabel(key), key, _schemaHint(key, desc, field), _pathParts(path).join('.')) + _schemaSelect(path, key, value, desc.options, false) + '</label>';
    if (kind === 'text') return _valueControl(path, key, value, { type: field.multiline || desc.multiline ? 'textarea' : 'text', label: _schemaLabel(key), hint: _schemaHint(key, desc, field) });
    if (kind === 'color') return _valueControl(path, key, value, { type: 'color', label: _schemaLabel(key), hint: _schemaHint(key, desc, field) });
    if (kind === 'marker') return '<div class="sr-marker-value"><span>✓</span> ' + _esc(_itemT('markerPresent', 'This component is enabled by its presence and has no additional fields.')) + '</div>';
    if (kind === 'object') return _renderSchemaObject(path, key, value, desc, field);
    if (kind === 'list') return _renderSchemaList(path, key, value, desc, field);
    if (kind === 'map') return _renderSchemaMap(path, key, value, desc, field);
    return _valueControl(path, key, value, { type: 'text', label: _schemaLabel(key), hint: _schemaHint(key, desc, field) });
  }
  function _renderSchemaObject(path, key, value, desc, field) {
    if (!_isObj(value)) value = {};
    var html = '<section class="sr-schema-object">' + (desc.root ? '' : _schemaFieldHeader(key, desc, field)) + '<div class="sr-schema-object-fields">';
    var fields = desc.fields || [], known = Object.create(null), wildcard = null;
    (desc.reserved || []).forEach(function (key) { known[key] = 1; });
    if (desc.config) fields = fields.map(function (spec) {
      var alias = (spec.descriptor.aliases || []).find(function (k) { return value[k] !== undefined; });
      return alias && value[spec.key] === undefined ? Object.assign({}, spec, { key: alias }) : spec;
    });
    fields.forEach(function (spec) { if (spec.key === '*') wildcard = spec; else known[spec.key] = 1; });
    fields.forEach(function (spec) {
      if (spec.key === '*') return;
      html += '<div class="sr-schema-property">' + _renderSchemaValue(path.concat(spec.key), spec.key, value[spec.key], spec.descriptor, spec) + (value[spec.key] !== undefined ? '<button type="button" class="cv-btn cv-btn-danger cv-btn-sm sr-schema-remove" data-sr-schema-remove="' + _pathAttr(path.concat(spec.key)) + '">' + _esc(_itemT('removeField', 'Remove')) + '</button>' : '') + '</div>';
    });
    var extra = {};
    Object.keys(value).forEach(function (k) { if (!Object.prototype.hasOwnProperty.call(known, k)) _put(extra, k, value[k]); });
    if (desc.flatAttributes) html += _renderSchemaMap(path, 'attributes', extra, { kind: 'map', value: desc.flatAttributes }, {});
    else if (wildcard) html += _renderSchemaMap(path, key, extra, { kind: 'map', value: wildcard.descriptor }, {});
    else if (Object.keys(extra).length) html += _renderSchemaMap(path, key, extra, { kind: 'map', value: { kind: 'any' } }, {});
    return html + '</div></section>';
  }
  function _renderSchemaList(path, key, value, desc, field) {
    var rows = Array.isArray(value) ? value : [], html = '<section class="sr-schema-list">' + _schemaFieldHeader(key, desc, field) + '<div class="sr-schema-list-rows">';
    var count = desc.fixedLength ? desc.fixedLength : rows.length;
    for (var i = 0; i < count; i++) {
      if (rows[i] === undefined && desc.fixedLength) html += '<div class="sr-schema-list-row"><div class="sr-list-index">' + _esc(_itemT('itemNumber', 'Item {number}', { number: i + 1 })) + '</div><button type="button" class="cv-btn cv-btn-secondary cv-btn-sm" data-sr-schema-add="' + _pathAttr(path.concat(i)) + '" data-sr-schema-desc="' + _esc(JSON.stringify(desc.item || { kind: 'any' })) + '">' + _esc(_itemT('addItem', 'Add item')) + '</button></div>';
      else html += '<div class="sr-schema-list-row"><div class="sr-list-index">' + _esc(_itemT('itemNumber', 'Item {number}', { number: i + 1 })) + (desc.fixedLength ? '' : '<button type="button" class="cv-btn cv-btn-danger cv-btn-sm" data-sr-schema-remove="' + _pathAttr(path.concat(i)) + '">' + _esc(_itemT('removeField', 'Remove')) + '</button>') + '</div>' + _renderSchemaValue(path.concat(i), String(i + 1), rows[i], desc.item || { kind: 'any' }, {}) + '</div>';
    }
    html += '</div>';
    if (!desc.fixedLength && (!desc.item || desc.item.kind === 'any')) html += _typeOptions('data-sr-schema-list-type="1"');
    html += (desc.fixedLength ? '' : '<button type="button" class="cv-btn cv-btn-secondary cv-btn-sm" data-sr-schema-list-add="' + pSafe(path) + '" data-sr-schema-desc="' + _esc(JSON.stringify(desc.item || { kind: 'any' })) + '">' + _esc(_itemT('addItem', 'Add item')) + '</button>') + '</section>';
    return html;
  }
  function pSafe(path) { return _pathAttr(path); }
  function _renderSchemaMap(path, key, value, desc, field) {
    var obj = _isObj(value) ? value : {}, keys = Object.keys(obj), valueDesc = desc.value || { kind: 'any' };
    var html = '<section class="sr-schema-map">' + _schemaFieldHeader(key, desc, field) + '<div class="sr-schema-map-rows">';
    keys.forEach(function (mapKey) {
      var keyControl = desc.keyOptions && desc.keyOptions.length ? '<select class="sr-input sr-map-key-select" data-sr-map-key-select="' + _pathAttr(path) + '" data-sr-map-old-key="' + _esc(mapKey) + '">' + (desc.keyOptions.some(function (option) { return String(option) === String(mapKey); }) ? '' : '<option value="' + _esc(mapKey) + '" selected>' + _esc(_itemT('unknownEnumValue', 'Unlisted value: {value}', { value: mapKey })) + '</option>') + desc.keyOptions.map(function (option) { return '<option value="' + _esc(option) + '"' + (String(option) === String(mapKey) ? ' selected' : '') + '>' + _esc(option) + '</option>'; }).join('') + '</select>' : '<input class="sr-input sr-map-key" data-sr-map-key="' + _pathAttr(path) + '" data-sr-map-old-key="' + _esc(mapKey) + '" value="' + _esc(mapKey) + '" aria-label="' + _esc(_itemT('mapKey', 'Key')) + '">';
      html += '<div class="sr-schema-map-row">' + keyControl + '<div class="sr-schema-map-value">' + _renderSchemaValue(path.concat(mapKey), mapKey, obj[mapKey], valueDesc, {}) + '</div><button type="button" class="cv-btn cv-btn-danger cv-btn-sm" data-sr-schema-remove="' + _pathAttr(path.concat(mapKey)) + '">' + _esc(_itemT('removeField', 'Remove')) + '</button></div>';
    });
    if (!(field && field.existingOnly)) {
      var keyInput = desc.keyOptions && desc.keyOptions.length ? '<select class="sr-input sr-map-new-key-select"><option value="">' + _esc(_itemT('choose', 'Select…')) + '</option>' + desc.keyOptions.map(function (option) { return '<option value="' + _esc(option) + '">' + _esc(option) + '</option>'; }).join('') + '</select>' : '<input class="sr-input sr-map-new-key" placeholder="' + _esc(_itemT('mapKey', 'Key')) + '">';
      if (valueDesc.kind === 'any') keyInput += _typeOptions('data-sr-map-type="1"');
      html += '</div><div class="sr-schema-map-add" data-sr-schema-map-add="' + _pathAttr(path) + '" data-sr-schema-desc="' + _esc(JSON.stringify(valueDesc)) + '">' + keyInput + '<button type="button" class="cv-btn cv-btn-secondary cv-btn-sm" data-sr-schema-map-add-button="1">' + _esc(_itemT('addPair', 'Add key/value')) + '</button></div></section>';
    } else html += '</div></section>';
    return html;
  }
  function _normalizeMinecraftComponentName(key) {
    return String(key == null ? '' : key).replace(/^(?:minecraft|visual):/i, '').replace(/-/g, '_').toLowerCase();
  }
  function _resolveMinecraftComponentName(key) {
    var normalized = _normalizeMinecraftComponentName(key);
    if (MINECRAFT_COMPONENTS[normalized]) return normalized;
    var found = null;
    Object.keys(MINECRAFT_COMPONENTS).some(function (name) {
      var aliases = MINECRAFT_COMPONENTS[name] && Array.isArray(MINECRAFT_COMPONENTS[name].aliases) ? MINECRAFT_COMPONENTS[name].aliases : [];
      if (aliases.indexOf(normalized) >= 0) { found = name; return true; }
      return false;
    });
    return found || normalized;
  }
  var XBUILDER_ATTRIBUTE_NAMES = ['ARMOR', 'ARMOR_TOUGHNESS', 'ATTACK_DAMAGE', 'ATTACK_KNOCKBACK', 'ATTACK_SPEED', 'BLOCK_BREAK_SPEED', 'BLOCK_INTERACTION_RANGE', 'ENTITY_INTERACTION_RANGE', 'EXPLOSION_KNOCKBACK_RESISTANCE', 'FLYING_SPEED', 'FOLLOW_RANGE', 'GRAVITY', 'JUMP_STRENGTH', 'KNOCKBACK_RESISTANCE', 'LUCK', 'MAX_HEALTH', 'MOVEMENT_SPEED', 'SAFE_FALL_DISTANCE', 'SCALE', 'STEP_HEIGHT'];
  var XBUILDER_FLAGS = ['ALL', 'HIDE_ENCHANTS', 'HIDE_ATTRIBUTES', 'HIDE_UNBREAKABLE', 'HIDE_DESTROYS', 'HIDE_PLACED_ON', 'HIDE_POTION_EFFECTS', 'HIDE_DYE', 'HIDE_ARMOR_TRIM', 'HIDE_ITEM_SPECIFICS', 'HIDE_ADDITIONAL_TOOLTIP', 'HIDE_TOOLTIP'];
  var XBUILDER_ENCHANTMENTS = ['AQUA_AFFINITY', 'BANE_OF_ARTHROPODS', 'BINDING_CURSE', 'BLAST_PROTECTION', 'BREACH', 'CHANNELING', 'DENSITY', 'DEPTH_STRIDER', 'EFFICIENCY', 'FEATHER_FALLING', 'FIRE_ASPECT', 'FIRE_PROTECTION', 'FLAME', 'FORTUNE', 'FROST_WALKER', 'IMPALING', 'INFINITY', 'KNOCKBACK', 'LOOTING', 'LUCK_OF_THE_SEA', 'LURE', 'LUNGE', 'MENDING', 'MULTISHOT', 'PIERCING', 'POWER', 'PROJECTILE_PROTECTION', 'PROTECTION', 'PUNCH', 'QUICK_CHARGE', 'RESPIRATION', 'RIPTIDE', 'SHARPNESS', 'SILK_TOUCH', 'SMITE', 'SOUL_SPEED', 'SWEEPING_EDGE', 'SWIFT_SNEAK', 'THORNS', 'UNBREAKING', 'VANISHING_CURSE', 'WIND_BURST'];
  var XBUILDER_DYE_COLORS = ['WHITE', 'ORANGE', 'MAGENTA', 'LIGHT_BLUE', 'YELLOW', 'LIME', 'PINK', 'GRAY', 'LIGHT_GRAY', 'CYAN', 'PURPLE', 'BLUE', 'BROWN', 'GREEN', 'RED', 'BLACK'];
  var XBUILDER_TROPICAL_PATTERNS = ['KOB', 'SUNSTREAK', 'SNOOPER', 'DASHER', 'BRINELY', 'SPOTTY', 'FLOPPER', 'STRIPEY', 'GLITTER', 'BLOCKFISH', 'BETTY', 'CLAYFISH'];
  function _schemaObject(fields) { return { kind: 'object', fields: fields }; }
  function _schemaField(key, desc, required) { return { key: key, descriptor: desc, required: !!required }; }
  var XBUILDER_ITEM_STACK = _schemaObject([
    _schemaField('material', { kind: 'text' }, false), _schemaField('amount', { kind: 'number' }, false),
    _schemaField('name', { kind: 'text' }, false), _schemaField('lore', { kind: 'union', options: [{ kind: 'text' }, { kind: 'list', item: { kind: 'text' } }] }, false),
    _schemaField('*', { kind: 'any' }, false)
  ]);
  var XBUILDER_LOCATION = _schemaObject([
    _schemaField('world', { kind: 'text' }, false), _schemaField('x', { kind: 'number' }, false),
    _schemaField('y', { kind: 'number' }, false), _schemaField('z', { kind: 'number' }, false),
    _schemaField('*', { kind: 'any' }, false)
  ]);
  function _configureXBuilderSchemas() {
    var descriptors = {
      damage: { kind: 'union', options: [{ kind: 'number' }, { kind: 'text' }] },
      amount: { kind: 'union', options: [{ kind: 'number' }, { kind: 'text' }] },
      power: { kind: 'union', options: [{ kind: 'number' }, { kind: 'text' }] },
      'custom-model-data': { kind: 'union', options: [
        { kind: 'number' }, { kind: 'text' }, { kind: 'color' }, { kind: 'boolean' },
        { kind: 'list', item: { kind: 'union', options: [{ kind: 'number' }, { kind: 'text' }, { kind: 'color' }, { kind: 'boolean' }] } },
        _schemaObject([
          _schemaField('strings', { kind: 'list', item: { kind: 'text' } }, false),
          _schemaField('floats', { kind: 'list', item: { kind: 'number' } }, false),
          _schemaField('colors', { kind: 'list', item: { kind: 'color' } }, false),
          _schemaField('flags', { kind: 'list', item: { kind: 'boolean' } }, false),
          _schemaField('float', { kind: 'number' }, false), _schemaField('string', { kind: 'text' }, false),
          _schemaField('color', { kind: 'color' }, false), _schemaField('flag', { kind: 'boolean' }, false)
        ])
      ] },
      patterns: { kind: 'map', value: { kind: 'text' } },
      trim: _schemaObject([_schemaField('material', { kind: 'text' }, false), _schemaField('pattern', { kind: 'text' }, false), _schemaField('*', { kind: 'any' }, false)]),
      contents: { kind: 'map', value: XBUILDER_ITEM_STACK },
      projectiles: { kind: 'map', value: XBUILDER_ITEM_STACK },
      effects: { kind: 'list', item: { kind: 'any' } },
      book: _schemaObject([
        _schemaField('author', { kind: 'text' }, false), _schemaField('title', { kind: 'text' }, false),
        _schemaField('pages', { kind: 'list', item: { kind: 'text' } }, false),
        _schemaField('generation', { kind: 'enum', options: ['ORIGINAL', 'COPY_OF_ORIGINAL', 'COPY_OF_COPY', 'TATTERED'] }, false),
        _schemaField('*', { kind: 'any' }, false)
      ]),
      map: _schemaObject([
        _schemaField('scaling', { kind: 'boolean' }, false), _schemaField('location', { kind: 'text' }, false),
        _schemaField('color', { kind: 'text' }, false),
        _schemaField('view', _schemaObject([
          _schemaField('world', { kind: 'text' }, false), _schemaField('scale', { kind: 'text' }, false),
          _schemaField('center', _schemaObject([_schemaField('x', { kind: 'number' }, false), _schemaField('z', { kind: 'number' }, false), _schemaField('*', { kind: 'any' }, false)]), false),
          _schemaField('locked', { kind: 'boolean' }, false), _schemaField('tracking-position', { kind: 'boolean' }, false),
          _schemaField('unlimited-tracking', { kind: 'boolean' }, false), _schemaField('*', { kind: 'any' }, false)
        ]), false),
        _schemaField('*', { kind: 'any' }, false)
      ]),
      lodestone: XBUILDER_LOCATION,
      firework: _schemaObject([
        _schemaField('burst', _schemaObject([
          _schemaField('flicker', { kind: 'boolean' }, false), _schemaField('trail', { kind: 'boolean' }, false),
          _schemaField('colors', _schemaObject([_schemaField('base', { kind: 'list', item: { kind: 'text' } }, false), _schemaField('fade', { kind: 'list', item: { kind: 'text' } }, false), _schemaField('*', { kind: 'any' }, false)]), false),
          _schemaField('type', { kind: 'text' }, false), _schemaField('*', { kind: 'any' }, false)
        ]), false),
        _schemaField('*', { kind: 'any' }, false)
      ])
    };
    ITEM_SECTION_FIELDS.xbuilder.forEach(function (spec) { if (descriptors[spec.key]) spec.descriptor = descriptors[spec.key]; });
    var custom = ITEM_SECTION_FIELDS.xbuilder.find(function (spec) { return spec.key === 'custom-model-data'; });
    if (custom) custom.type = 'custom-model-data';
  }
  _configureXBuilderSchemas();
  function _hintIcon(text, path) {
    if (!text) return '';
    return '<span class="ce-sf-hint-icon" data-sf-hint="' + _esc(text) + '"' + (path ? ' data-sf-path="' + _esc(path) + '"' : '') + ' aria-label="' + _esc(_itemT('hintButton', 'Show field help')) + '">ℹ</span>';
  }
  function _ensureSertralineHintBinding() {
    if (typeof document === 'undefined' || !ROOT.RichTooltip || document.__srHintIconsBound || document.__ceHintIconsBound) return;
    document.__srHintIconsBound = 1;
    document.addEventListener('mouseover', function (event) {
      var target = event.target, icon = target && target.closest ? target.closest('.ce-sf-hint-icon[data-sf-hint]') : null;
      if (!icon) return;
      var text = icon.getAttribute('data-sf-hint');
      if (text) ROOT.RichTooltip.show(event, ROOT.RichTooltip.md ? ROOT.RichTooltip.md(text) : text);
    });
    document.addEventListener('click', function (event) {
      var target = event.target, icon = target && target.closest ? target.closest('.ce-sf-hint-icon[data-sf-hint]') : null;
      if (!icon) return;
      event.preventDefault();
      event.stopPropagation();
      var text = icon.getAttribute('data-sf-hint'), rect = icon.getBoundingClientRect();
      if (text) ROOT.RichTooltip.show({ clientX: rect.left + rect.width / 2, clientY: rect.bottom + 6 }, ROOT.RichTooltip.md ? ROOT.RichTooltip.md(text) : text);
    });
  }
  function _fieldLabelHtml(label, key, hint, path) {
    return '<span class="sr-label">' + _esc(label) + ' <code>' + _esc(key) + '</code>' + _hintIcon(hint, path) + '</span>';
  }
  function _renderFlagsEditor(path, key, value, field) {
    var selected = Array.isArray(value) ? value.map(String) : (typeof value === 'string' ? value.split(/[\s,]+/).filter(Boolean) : []);
    var hint = _itemT('flagsHint', 'Each checked flag is written to the flags list. Clear a flag to remove it.');
    var html = '<section class="sr-flags-editor"><div class="sr-schema-head"><span>' + _esc(_schemaLabel(key)) + ' <code>' + _esc(key) + '</code>' + _hintIcon(hint, String(path.join('.'))) + '</span></div><div class="sr-flags-grid">';
    XBUILDER_FLAGS.concat(selected.filter(function (flag, index) { return XBUILDER_FLAGS.indexOf(flag) < 0 && selected.indexOf(flag) === index; })).forEach(function (flag) {
      var checked = selected.indexOf(flag) >= 0;
      html += '<label class="sr-flag-option"><input type="checkbox" data-sr-flag-value="' + _esc(flag) + '" data-sr-flags-path="' + _pathAttr(path) + '"' + (checked ? ' checked' : '') + '><span>' + _esc(_itemT('flag.' + flag, flag)) + '</span><code>' + _esc(flag) + '</code></label>';
    });
    return html + '</div></section>';
  }
  function _openFlagsEditor(container, sectionName, fieldKey) {
    var p = container && container._srParsed, entry = p && _currentEntry(p);
    if (!entry || !ROOT.WindowManager || typeof ROOT.WindowManager.open !== 'function') return;
    var section = _isObj(entry[sectionName]) ? entry[sectionName] : {}, source = section[fieldKey];
    var invalidSource = source !== undefined && !Array.isArray(source) && typeof source !== 'string', changed = false;
    var flags = Array.isArray(source) ? source.map(String) : typeof source === 'string' ? source.split(/[\s,]+/).filter(Boolean) : [];
    var win = ROOT.WindowManager.open({ title: _schemaLabel(fieldKey), content: '', width: 820, height: 560, minWidth: 560, minHeight: 340, className: 'sr-nested-window' });
    function renderWindow() {
      var banner = invalidSource ? '<div class="cv-error-banner"><strong>' + _esc(_itemT('invalidTypedValue', 'The value does not match the selected type: {type}. Correct it before saving.', { type: _itemT('nestedTypeList', 'List') })) + '</strong><button type="button" class="cv-btn cv-btn-danger cv-btn-sm" data-sr-flags-clear-invalid="1">' + _esc(_itemT('removeInvalidValue', 'Remove invalid value')) + '</button></div>' : '';
      win.body.innerHTML = '<div class="sr-nested-editor">' + banner + _renderFlagsEditor([sectionName, fieldKey], fieldKey, flags, {}) + '<footer class="sr-actions-footer"><button type="button" class="cv-btn cv-btn-secondary" data-sr-flags-cancel="1">' + _esc(_itemT('actions.cancel', 'Cancel')) + '</button><button type="button" class="cv-btn cv-btn-primary" data-sr-flags-save="1">' + _esc(_itemT('structuredSave', 'Save')) + '</button></footer></div>';
    }
    renderWindow();
    win.body.addEventListener('change', function (e) {
      var control = e.target.closest('[data-sr-flag-value]'); if (!control) return;
      var flag = control.dataset.srFlagValue;
      flags = flags.filter(function (value, index) { return flags.indexOf(value) === index && (control.checked || value !== flag); });
      if (control.checked && flags.indexOf(flag) < 0) flags.push(flag);
      invalidSource = false; changed = true;
    });
    win.body.addEventListener('click', function (e) {
      var btn = e.target.closest('[data-sr-flags-cancel],[data-sr-flags-save],[data-sr-flags-clear-invalid]'); if (!btn) return;
      if (btn.dataset.srFlagsCancel !== undefined) { win.close(); return; }
      if (btn.dataset.srFlagsClearInvalid !== undefined) { invalidSource = false; changed = true; flags = []; renderWindow(); return; }
      if (!changed) { win.close(); return; }
      if (!_isObj(entry[sectionName])) entry[sectionName] = {};
      if (flags.length) _put(entry[sectionName], fieldKey, flags); else delete entry[sectionName][fieldKey];
      _markDirty(container); _render(container); win.close();
    });
  }
  function _renderProcessorField(section, entry, spec, category) {
    var actualKey = spec.key;
    if (entry && entry[section]) _fieldKeyCandidates(spec.key).some(function (candidate) { if (Object.prototype.hasOwnProperty.call(entry[section], candidate)) { actualKey = candidate; return true; } return false; });
    var path = [section, actualKey], value = entry && entry[section] ? entry[section][actualKey] : undefined;
    var label = _schemaLabel(actualKey), hint = _schemaHint(actualKey, null, spec), desc;
    if (spec.type === 'flags') return '<div class="sr-special-field"><div>' + _schemaFieldHeader(actualKey, null, spec) + '</div><button type="button" class="cv-btn cv-btn-secondary" data-sr-open-flags="' + _esc(section) + '" data-sr-flags-key="' + _esc(actualKey) + '">' + _esc(_itemT('openSimpleEditor', 'Open simple editor')) + ' <span class="sr-count">' + (Array.isArray(value) ? value.length : typeof value === 'string' ? value.split(/[\s,]+/).filter(Boolean).length : 0) + '</span></button></div>';
    if (spec.type === 'gem' || spec.type === 'gem-slots') return _renderGemSpecialField(actualKey, entry);
    if (spec.type === 'tri-state' && /^gem[-_]?click(?:[-_]?socket)?$/i.test(actualKey)) return _gemClickControl(value, path, actualKey);
    if (spec.type === 'nested-map-window') {
      var nestedCount = _isObj(value) ? Object.keys(value).length : 0;
      return '<div class="sr-special-field"><div>' + _schemaFieldHeader(actualKey, null, spec) + '</div><button type="button" class="cv-btn cv-btn-secondary" data-sr-open-nested="' + _esc(section) + '" data-sr-nested-key="' + _esc(actualKey) + '">' + _esc(_itemT('openNestedEditor', 'Open nested editor')) + ' <span class="sr-count">' + nestedCount + '</span></button></div>';
    }
    if (spec.type === 'simple-window') {
      var simpleCount = Array.isArray(value) ? value.length : (_isObj(value) ? Object.keys(value).length : (value === undefined ? 0 : 1));
      return '<div class="sr-special-field"><div>' + _schemaFieldHeader(actualKey, null, spec) + '</div><button type="button" class="cv-btn cv-btn-secondary" data-sr-open-simple="1" data-sr-simple-section="' + _esc(section) + '" data-sr-simple-key="' + _esc(actualKey) + '">' + _esc(_itemT('openSimpleEditor', 'Open simple editor')) + ' <span class="sr-count">' + simpleCount + '</span></button></div>';
    }
    if (spec.type === 'actions') {
      var triggers = _isObj(value) ? Object.keys(value).length : 0;
      return '<div class="sr-special-field"><div>' + _schemaFieldHeader(actualKey, null, spec) + '</div><button type="button" class="cv-btn cv-btn-secondary" data-sr-open-actions="1" data-sr-actions-section="' + _esc(section) + '" data-sr-actions-key="' + _esc(actualKey) + '">' + _esc(_itemT('openActions', 'Open action editor')) + ' <span class="sr-count">' + triggers + '</span></button></div>';
    }
    if (spec.type === 'enchantments' || spec.type === 'xbuilder-attributes') {
      var structuredCount = _isObj(value) ? Object.keys(value).length : 0;
      var structuredLabel = spec.type === 'enchantments' ? _itemT('openEnchantments', 'Open enchantment editor') : _itemT('openAttributes', 'Open attribute editor');
      return '<div class="sr-special-field"><div>' + _schemaFieldHeader(actualKey, null, spec) + '</div><button type="button" class="cv-btn cv-btn-secondary" data-sr-open-structured="1" data-sr-structured-type="' + _esc(spec.type) + '" data-sr-structured-section="' + _esc(section) + '" data-sr-structured-key="' + _esc(actualKey) + '">' + _esc(structuredLabel) + ' <span class="sr-count">' + structuredCount + '</span></button></div>';
    }
    if (spec.type === 'tri-state') return '<label class="sr-field">' + _fieldLabelHtml(label, actualKey, hint, path.join('.')) + '<select class="sr-input" data-sr-path="' + _pathAttr(path) + '" data-sr-kind="tri-state"><option value="">' + _esc(_itemT('inherit', 'Use default')) + '</option><option value="true"' + (value === true || String(value).toLowerCase() === 'true' ? ' selected' : '') + '>' + _esc(_itemT('yes', 'Block all')) + '</option><option value="vanilla"' + (String(value).toLowerCase() === 'vanilla' ? ' selected' : '') + '>' + _esc(_itemT('vanillaOnly', 'Vanilla only')) + '</option><option value="false"' + (value === false || String(value).toLowerCase() === 'false' ? ' selected' : '') + '>' + _esc(_itemT('no', 'Allow')) + '</option></select></label>';
    if (spec.descriptor) desc = spec.descriptor;
    else if (spec.type === 'value-map' || spec.type === 'typed-map') desc = { kind: 'map', value: { kind: 'any' } };
    else if (spec.type === 'typed-list') desc = { kind: 'list', item: { kind: 'any' } };
    else if (spec.type === 'typed-object') desc = { kind: 'object', fields: [{ key: '*', descriptor: { kind: 'any' } }] };
    else if (spec.type === 'script-map') desc = _scriptMap();
    else if (spec.type === 'string-list') desc = _oneOf(section === 'xbuilder' ? multiline : textField, strings);
    else if (spec.type === 'enum-list') desc = { kind: 'list', item: { kind: 'enum', options: spec.options || [] } };
    else if (spec.type === 'enchantments') desc = { kind: 'map', keyOptions: XBUILDER_ENCHANTMENTS, value: { kind: 'number', numberType: 'int' } };
    else if (spec.type === 'xbuilder-attributes') desc = { kind: 'map', keyOptions: XBUILDER_ATTRIBUTE_NAMES, value: _schemaObject([_schemaField('name', { kind: 'text' }, false), _schemaField('amount', { kind: 'union', options: [{ kind: 'number' }, { kind: 'text' }] }, true), _schemaField('operation', { kind: 'enum', options: ['ADD_NUMBER', 'ADD_SCALAR', 'MULTIPLY_SCALAR_1'] }, true), _schemaField('slot', { kind: 'enum', options: ['HAND', 'MAINHAND', 'OFFHAND', 'OFF_HAND', 'HEAD', 'CHEST', 'LEGS', 'FEET'] }, false)]) };
    else if (spec.type === 'custom-model-data') desc = { kind: 'union', options: [
      { kind: 'number' }, { kind: 'text' }, { kind: 'color' }, { kind: 'boolean' },
      { kind: 'list', item: { kind: 'union', options: [{ kind: 'number' }, { kind: 'text' }, { kind: 'color' }, { kind: 'boolean' }] } },
      { kind: 'object', fields: [
        _schemaField('strings', { kind: 'list', item: { kind: 'text' } }, false),
        _schemaField('floats', { kind: 'list', item: { kind: 'number' } }, false),
        _schemaField('colors', { kind: 'list', item: { kind: 'color' } }, false),
        _schemaField('flags', { kind: 'list', item: { kind: 'boolean' } }, false),
        _schemaField('float', { kind: 'number' }, false), _schemaField('string', { kind: 'text' }, false),
        _schemaField('color', { kind: 'color' }, false), _schemaField('flag', { kind: 'boolean' }, false)
      ] }
    ] };
    else if (spec.type === 'number') desc = { kind: 'number' };
    else if (spec.type === 'bool') desc = { kind: 'boolean' };
    else if (spec.type === 'attribute-modifiers') desc = _processorObjectDesc('attribute-modifiers');
    else desc = { kind: spec.type === 'textarea' ? 'text' : 'text' };
      if (spec.type === 'textarea') spec = Object.assign({}, spec, { multiline: true });
    return _renderSchemaValue(path, actualKey, value, desc, spec);
  }
  function _renderMinecraftComponents(section, entry) {
    var components = MINECRAFT_COMPONENTS, data = entry && _isObj(entry[section]) ? entry[section] : {}, names = Object.keys(components).sort();
    var html = '';
    if (section === 'visual') {
      var visualFields = [
        { key: 'material', desc: { kind: 'text' } },
        { key: 'auto_name', desc: { kind: 'text' } },
        { key: 'auto_lore', desc: { kind: 'union', options: [{ kind: 'text' }, { kind: 'list', item: { kind: 'text' } }] } },
        { key: 'auto_custom_model_data', desc: { kind: 'number', numberType: 'int' } },
        { key: 'auto_model', desc: { kind: 'text' } }
      ];
      visualFields.forEach(function (field) {
        if (Object.prototype.hasOwnProperty.call(data, field.key)) html += _renderSchemaValue([section, field.key], field.key, data[field.key], field.desc, {});
      });
    }
    var componentData = {};
    Object.keys(data).forEach(function (rawKey) { if (section !== 'visual' || ['material', 'auto_name', 'auto_lore', 'auto_custom_model_data', 'auto_model'].indexOf(rawKey) < 0) componentData[rawKey] = data[rawKey]; });
    var actualByName = {};
    Object.keys(componentData).forEach(function (key) { actualByName[_resolveMinecraftComponentName(key)] = key; });
    var selector = '<div class="sr-component-add"><label>' + _esc(_itemT('addComponentLabel', 'Add a data component')) + '<select class="sr-input" data-sr-component-add="' + _esc(section) + '"><option value="">' + _esc(_itemT('choose', 'Select…')) + '</option>';
    names.forEach(function (name) { if (actualByName[name] !== undefined || components[name].removedFrom) return; var comp = components[name]; selector += '<option value="' + _esc(name) + '">' + _esc(_itemT('component.' + name, name.replace(/[_/]/g, ' '))) + ' · ' + _esc(_schemaVersion(comp.from)) + '+</option>'; });
    selector += '</select></label></div>';
    html += selector;
    Object.keys(componentData).forEach(function (rawKey) {
      var key = _resolveMinecraftComponentName(rawKey), comp = components[key], value = componentData[rawKey];
      if (!comp) {
        html += '<div class="sr-unsupported"><strong>' + _esc(_itemT('unknownComponent', 'No Minecraft Wiki schema is registered for this component')) + ' <code>' + _esc(rawKey) + '</code>' + _hintIcon(_itemT('unknownComponentHint', 'The saved value is preserved and can still be edited as typed rows.'), 'component.unknown.' + rawKey) + '</strong><button type="button" class="cv-btn cv-btn-secondary cv-btn-sm" data-sr-open-simple="1" data-sr-simple-section="' + _esc(section) + '" data-sr-simple-key="' + _esc(rawKey) + '">' + _esc(_itemT('openSimpleEditor', 'Open simple editor')) + '</button></div>';
        return;
      }
      var label = _itemT('component.' + key, key.replace(/[_/]/g, ' ')), version = _itemT('versionFrom', 'Minecraft {version}+', { version: _schemaVersion(comp.from) });
      var versionText = comp.removedFrom ? _itemT('componentRemovedVersion', 'Removed in Minecraft {version}.', { version: _schemaVersion(comp.removedFrom) }) : version;
      html += '<article class="sr-component-card"><header class="sr-component-head"><div><strong>' + _esc(label) + '</strong> <code>minecraft:' + _esc(key) + '</code>' + _hintIcon(version + (comp.removedFrom ? ' · ' + versionText : ''), 'component.' + key) + '</div><span class="sr-component-actions"><button type="button" class="cv-btn cv-btn-sm cv-btn-danger" data-sr-component-remove="' + _esc(section) + '" data-sr-component-key="' + _esc(rawKey) + '">' + _esc(_itemT('removeOverride', 'Remove override')) + '</button>' + (value !== null ? '<button type="button" class="cv-btn cv-btn-sm" data-sr-component-null="' + _esc(section) + '" data-sr-component-key="' + _esc(rawKey) + '">' + _esc(_itemT('removeBuiltin', 'Remove built-in component')) + '</button>' : '') + '</span></header>';
      if (value === null) {
        html += '<div class="sr-component-removed"><strong>' + _esc(_itemT('componentRemoved', 'Remove built-in component')) + _hintIcon(_itemT('versionHint', 'Default component is available from Minecraft {version}.', { version: _schemaVersion(comp.from) }), 'component.' + key) + '</strong><button type="button" class="cv-btn cv-btn-secondary cv-btn-sm" data-sr-component-restore="' + _esc(section) + '" data-sr-component-key="' + _esc(rawKey) + '" data-sr-component-desc="' + _esc(JSON.stringify(comp.descriptor)) + '">' + _esc(_itemT('editComponent', 'Set component value')) + '</button></div>';
      } else {
        var componentHint = (comp.removedFrom ? versionText : _itemT('componentHint.' + key, _itemT('componentDefaultHint', 'Edit the fields defined for this Minecraft component.')));
        if (comp.changed) componentHint += ' · ' + _itemT('componentSchemaChanged', 'The Minecraft Wiki format changed in {version}.', { version: _schemaVersion(comp.changed) });
        html += '<div class="sr-component-help">' + _hintIcon(componentHint, 'component.' + key) + '</div>';
        html += _renderSchemaValue([section, rawKey], rawKey, value, comp.descriptor, {});
      }
      html += '</article>';
    });
    return html;
  }
  function _sourceName(value) { return String(value).toLowerCase().replace(/_/g, '-'); }
  function _specialMultiSelect(path, entry, key, options) {
    var value = entry && entry[key], selected = Array.isArray(value) ? value.map(String) : (typeof value === 'string' ? [value] : []), fieldPath = path.concat(key);
    if (key === 'item-source') selected = selected.length ? selected.map(_sourceName) : ['main-hand', 'off-hand'];
    var listed = options.concat(selected.filter(function (item) { return options.indexOf(item) < 0; }));
    var html = '<section class="sr-flags-editor"><div class="sr-schema-head"><span>' + _esc(_schemaLabel(key)) + ' <code>' + _esc(key) + '</code></span></div><div class="sr-flags-grid">';
    listed.forEach(function (item) { html += '<label class="sr-flag-option"><input type="checkbox" data-sr-flag-value="' + _esc(item) + '" data-sr-flags-path="' + _pathAttr(fieldPath) + '"' + (selected.indexOf(item) >= 0 ? ' checked' : '') + '><span>' + _esc(item) + '</span></label>'; });
    return html + '</div></section>';
  }
  // Configuration descriptors mirror the Kotlin loaders. Only the fields in the
  // current form are reserved, so identically named extension fields stay editable.
  var textField = { kind: 'text', config: true }, multiline = { kind: 'text', multiline: true, config: true };
  var numeric = { kind: 'number', config: true }, toggle = { kind: 'boolean', config: true };
  var defaultOn = { kind: 'boolean', config: true, defaultValue: true };
  function _listOf(item) { return { kind: 'list', item: item, config: true }; }
  function _mapOf(value) { return { kind: 'map', value: value, config: true }; }
  function _oneOf() { return { kind: 'union', options: Array.from(arguments), config: true }; }
  function _choices(options) { return { kind: 'enum', options: options, config: true }; }
  function _fields(specs) {
    return { kind: 'object', config: true, fields: Object.keys(specs).map(function (key) {
      return _schemaField(key, specs[key], false);
    }) };
  }
  function _help(desc, key, fallback) { return Object.assign({}, desc, { help: key, fallback: fallback }); }
  var strings = _listOf(textField), freeMap = _mapOf({ kind: 'any' });
  var scriptLines = _oneOf(multiline, strings);
  function _scriptMap() { return _mapOf(scriptLines); }
  var syncOperations = ['minecraft:add_value', 'minecraft:add_multiplied_base', 'minecraft:add_multiplied_total'];
  var engines = ['graaljs', 'gjs', 'js', 'javascript', 'nashorn', 'script'];
  var expressionBody = _fields({ engine: _choices(engines), expression: multiline, script: textField, name: textField });
  var expression = _oneOf(multiline, numeric, expressionBody);
  function _attributeForm(entry, rootMode) {
    var base = _oneOf(numeric, multiline, _fields({
      type: _choices(['constant', 'vanilla', 'by_entity_type', 'expression'].concat(engines)),
      value: numeric, fallback: numeric, attribute: textField, expression: expression,
      transform: expression, update_interval: numeric, script: textField
    }));
    var syncValue = _oneOf(multiline, numeric, _fields({
      type: _choices(['delta', 'ratio'].concat(engines)), engine: _choices(engines), expression: multiline, script: textField
    }));
    var definition = _fields({
      name: textField, 'vanilla-name': Object.assign({ aliases: ['vanillaName'] }, textField),
      description: multiline, percentage: toggle, base: Object.assign({ aliases: ['default'] }, base),
      derived: _help(expression, 'derived', 'A derived attribute ignores base, operations and sync.'),
      constraint: _fields({ min: numeric, max: numeric }), min: numeric, max: numeric,
      operations: strings, entities: strings,
      sync: _listOf(_fields({ target: textField, operation: _choices(syncOperations), value: syncValue }))
    });
    if (!rootMode) return definition;
    var fields = {};
    if (entry.attributes !== undefined) fields.attributes = _mapOf(definition);
    fields.attribute_operations = _mapOf(_fields({ expression: expression }));
    var form = _fields(fields);
    if (entry.attributes === undefined) form.flatAttributes = definition;
    return form;
  }
  function _recipeForm(entry) {
    var type = String(entry.type || 'CRAFTING').toUpperCase();
    var fields = { provider: _choices(ENUMS.provider), type: _choices(ENUMS.type), group: textField };
    var simple = { itemId: textField, tagId: textField, amount: { kind: 'number', min: 1, numberType: 'int' }, exact: toggle };
    var ingredient = _oneOf(textField, _fields(Object.assign({}, simple, { options: _listOf(_oneOf(textField, _fields(simple))) })));
    if (type === 'CRAFTING') {
      fields.format = _choices(ENUMS.format);
      fields.showNotification = defaultOn;
      if (String(entry.format).toUpperCase() === 'SHAPELESS') {
        fields.ingredients = _oneOf(_listOf(ingredient), textField, ingredient.options[1]);
      } else {
        fields.pattern = strings;
        fields.ingredients = _mapOf(ingredient);
      }
    } else if (type.indexOf('SMITHING_') === 0) {
      fields.template = fields.base = fields.addition = ingredient;
    } else {
      fields.ingredient = ingredient;
      if (type !== 'STONECUTTING') {
        fields.experience = { kind: 'number', min: 0 };
        fields.cookingTime = { kind: 'number', numberType: 'int', min: 0, aliases: ['time'] };
      }
    }
    var fn = _fields({ type: _choices(['kether', 'javascript', 'js', 'command']), kether: multiline,
      script: Object.assign({ aliases: ['javascript'] }, multiline), command: multiline });
    fields.result = _fields({ id: textField, count: simple.amount, function: _oneOf(_listOf(_oneOf(multiline, fn)), multiline, fn) });
    fields['input-options'] = _fields({ 'data-filter': strings, components: _fields({ mode: _choices(['REMOVE', 'KEEP']), elements: strings }) });
    return _fields(fields);
  }
  function _stationForm() {
    var agents = _mapOf(multiline);
    var element = _fields({ char: textField, slot: numeric, material: textField, name: textField, lore: multiline, roll: toggle, agents: agents });
    var item = { item: textField, amount: _oneOf(textField, numeric), parameters: freeMap, components: freeMap };
    var condition = _fields({ name: textField, type: textField, amount: textField, required: textField, condition: multiline, agents: agents });
    var recipe = _fields({
      displayName: textField, plural: textField, displayTime: textField, time: _oneOf(textField, numeric),
      options: freeMap, messages: _mapOf(multiline), display: _fields(item),
      conditions: Object.assign({ aliases: ['condition'] }, _oneOf(_listOf(condition), condition)),
      inputs: _listOf(_fields(Object.assign({ displayName: textField, plural: textField }, item))),
      outputs: _listOf(_fields(item)), agents: agents
    });
    return _fields({ option: freeMap, display: _fields({ title: textField, key: textField, layout: strings, elements: _mapOf(element) }),
      recipes: _mapOf(recipe), agents: agents });
  }
  function _loreForm(entry) {
    var fields = { mode: _choices(['switch']) };
    var settings = { overwrite: defaultOn, visual: toggle, 'auto-skip-blank': defaultOn, 'compare-enabled': toggle, compare: freeMap };
    if (entry.mode === 'switch') {
      fields['pre-variables'] = _mapOf(multiline);
      fields.when = _listOf(_fields({ if: multiline, then: textField }));
      fields['overwriteable-settings'] = _fields(settings);
    } else {
      fields.elements = _listOf(_oneOf(multiline, _fields({ key: textField, content: scriptLines,
        lineMode: _choices(['ANY', 'ALL', 'NOT', 'NOT_ALL']), lineRequire: strings, compare: freeMap })));
      fields.settings = _fields(settings);
    }
    return _fields(fields);
  }
  function _definitionForm(category) {
    var fields = {
      name: _help(textField, 'displayName', 'Defaults to the entry ID when omitted.'),
      description: multiline
    };
    if (category === 'types') fields.parent = _help(textField, 'parent', 'Parent type ID from types.');
    else {
      fields.color = _help(textField, 'color', 'Color tag, e.g. <gold>. Defaults to <white>.');
      fields.weight = _help({ kind: 'number', numberType: 'int' }, 'weight', 'Defaults to 1. The loader converts numbers to integers.');
    }
    fields.extra = freeMap;
    if (category !== 'levels') fields.meta = freeMap;
    return _fields(fields);
  }
  function _settingsForm(filePath) {
    var file = String(filePath).split(/[\\/]/).pop().split('.')[0].toLowerCase();
    if (file === 'manager') return _fields({ defaults: _fields({ scope: textField, sub: textField }),
      private: _fields({ 'auto-uuid': textField }), 'allow-delete-public-persistent': toggle, 'delete-file': toggle });
    if (file === 'experimental') return _fields({ 'config-version': numeric, 'fast-minimessage': toggle, 'fast-minimessage-cache-size': numeric });
    if (file === 'default-combat') return _fields({ enabled: defaultOn, 'defense-scale': numeric,
      'critical-chance-cap': numeric, 'critical-bonus-cap': numeric, attributes: _mapOf(_fields({ base: numeric, min: numeric, max: numeric })) });
    if (file !== 'config') return null;
    return _fields({ 'config-version': numeric, debug: toggle, lang: textField, 'async-logging': defaultOn,
      metrics: _fields({ enabled: defaultOn, token: textField, 'error-tracking': toggle, 'custom-metrics': defaultOn }),
      'item-update': _fields({ enabled: defaultOn, 'auto-track': defaultOn, 'auto-track-dir': textField, triggers: freeMap, notify: defaultOn }),
      'file-load': _mapOf(textField), modules: _mapOf(_fields({ feature: defaultOn })), script: freeMap, preload: freeMap });
  }
  function _renderSpecialCategory(category, entry, parsed) {
    var form, extra = '', priority = _choices(['LOWEST', 'LOW', 'NORMAL', 'HIGH', 'HIGHEST', 'MONITOR']);
    var languages = ['graaljs', 'javascript', 'js', 'gjs', 'kether', 'fluxon', 'fx', 'jexl'];
    switch (category) {
      case 'tiers': case 'levels': case 'types': form = _definitionForm(category); break;
      case 'attributes': form = _attributeForm(entry, !parsed.entryMode); break;
      case 'recipes': form = _recipeForm(entry); break;
      case 'lore-formats': form = _loreForm(entry); break;
      case 'crafting-stations': form = _stationForm(); break;
      case 'settings': form = _settingsForm(parsed.filePath); break;
      case 'scripts': form = _fields({ type: _choices(languages), script: multiline }); break;
      case 'templates':
        form = _fields({ '$template': _oneOf(_fields({ use: textField, arguments: freeMap }), textField),
          '$list-mode': _choices(['replace']), '*': { kind: 'any' } });
        break;
      case 'custom-events':
        form = _fields({ class: Object.assign({ aliases: ['listen'] }, textField), priority: priority,
          'accept-cancelled': toggle, 'custom-source': _help(_fields({ player: textField, bItem: Object.assign({ aliases: ['item'] }, textField) }),
            'customSource', 'Use event.player or event.item. Overrides item-source.') });
        extra = _specialMultiSelect([], entry, 'item-source', CUSTOM_EVENT_SOURCES);
        form.reserved = ['item-source'];
        break;
      case 'global-listeners':
        form = _fields({ bind: Object.assign({ aliases: ['class', 'listen'] }, textField), priority: priority,
          'accept-cancelled': toggle, async: toggle, throttle: numeric, condition: scriptLines,
          eval: Object.assign({ keyOptions: languages }, _scriptMap()) });
        break;
    }
    if (!form) return _renderNode([], '', entry, 0, category);
    form.root = true;
    return '<div class="sr-special-category">' + _renderSchemaObject([], category, entry, form, {}) + extra + '</div>';
  }
  function _processorObjectDesc(name) {
    if (name === 'chotenatb') return _schemaObject([_schemaField('allowed', { kind: 'list', item: { kind: 'text' } }, false), _schemaField('*', { kind: 'text' }, false)]);
    if (name === 'gem') return _schemaObject([_schemaField('color', { kind: 'text' }, true), _schemaField('meta', { kind: 'map', value: { kind: 'any' } }, false), _schemaField('modify-data', { kind: 'map', value: { kind: 'any' } }, false), _schemaField('click', { kind: 'boolean' }, false)]);
    if (name === 'gem-slots') return { kind: 'map', value: _schemaObject([_schemaField('name', { kind: 'text' }, false), _schemaField('desc', { kind: 'text' }, false), _schemaField('gem-color', { kind: 'text' }, false), _schemaField('click', { kind: 'boolean' }, false)]) };
    if (name === 'attribute-modifiers') return { kind: 'list', item: _schemaObject([
      _schemaField('id', { kind: 'text' }, true),
      _schemaField('type', { kind: 'text' }, true),
      _schemaField('amount', { kind: 'union', options: [{ kind: 'number' }, { kind: 'text' }, { kind: 'object', fields: [
        _schemaField('type', { kind: 'text' }, false), _schemaField('engine', { kind: 'text' }, false),
        _schemaField('expression', { kind: 'text' }, false), _schemaField('script', { kind: 'text' }, false),
        _schemaField('*', { kind: 'any' }, false)
      ] }] }, true),
      _schemaField('operation', { kind: 'enum', options: ['minecraft:add_value', 'minecraft:add_multiplied_base', 'minecraft:add_multiplied_total'] }, true),
      _schemaField('slot', { kind: 'enum', options: ['any', 'all', 'hand', 'mainhand', 'main_hand', 'offhand', 'off_hand', 'armor', 'head', 'helmet', 'chest', 'chestplate', 'legs', 'leggings', 'feet', 'boots', 'body'] }, true),
      _schemaField('scope', { kind: 'enum', options: ['entity', 'weapon'] }, false),
      _schemaField('conditions', { kind: 'union', options: [{ kind: 'text' }, { kind: 'list', item: { kind: 'text' } }] }, false),
      _schemaField('condition', { kind: 'union', options: [{ kind: 'text' }, { kind: 'list', item: { kind: 'text' } }] }, false),
      _schemaField('update_interval', { kind: 'number', numberType: 'int', min: 1 }, false),
      _schemaField('*', { kind: 'any' }, false)
    ]) };
    return null;
  }
  function _gemFieldHint(key) {
    var hints = {
      color: _itemT('gem.colorHint', 'A color value or regular expression. The socket gem-color is matched against it.'),
      click: _itemT('gem.clickHint', 'Click socketing is enabled by default. Set false to disable click socketing for this gem or socket.'),
      meta: _itemT('gem.metaHint', 'Optional free metadata kept with the gem. Each row is a key and a typed value.'),
      'modify-data': _itemT('gem.modifyDataHint', 'Data changes applied to the host item. Keys should use a namespace path such as sertraline:vars.power.'),
      name: _itemT('gem.slotNameHint', 'The socket name shown in the item lore and socket messages.'),
      desc: _itemT('gem.slotDescHint', 'Description shown while the socket is empty.'),
      'gem-color': _itemT('gem.slotColorHint', 'A regular expression matched against the gem color. Leave empty to accept any color.'),
      extra: _itemT('gem.extraHint', 'Additional saved fields are preserved and can be edited as typed key/value rows.')
    };
    return hints[key] || _itemT('hint.default', 'Edit this field according to its value type.');
  }
  function _gemClickControl(value, path, key) {
    var selected = _gemBooleanValue(value);
    var pathAttr = path ? ' data-sr-path="' + _pathAttr(path) + '" data-sr-kind="tri-state"' : '';
    var label = (/^gem[-_]?click(?:[-_]?socket)?$/i.test(String(key)) || key === 'click') ? _itemT('gem.click', 'Click socketing') : _schemaLabel(key);
    return '<label class="sr-field"><span class="sr-label">' + _esc(label) + ' <code>' + _esc(key) + '</code>' + _hintIcon(_gemFieldHint('click'), path) + '</span><select class="sr-input" data-sr-gem-click="' + _esc(key) + '"' + pathAttr + '><option value=""' + (selected === '' ? ' selected' : '') + '>' + _esc(_itemT('inherit', 'Use default')) + '</option><option value="true"' + (selected === 'true' ? ' selected' : '') + '>' + _esc(_itemT('yesEnable', 'Enable')) + '</option><option value="false"' + (selected === 'false' ? ' selected' : '') + '>' + _esc(_itemT('noDisable', 'Disable')) + '</option></select></label>';
  }
  function _gemBooleanValue(value) {
    if (value === true || value === false) return value ? 'true' : 'false';
    if (typeof value === 'number' && isFinite(value)) return value > 0 ? 'true' : 'false';
    if (typeof value === 'string') {
      var token = value.trim().toLowerCase();
      if (['true', 'yes', 'on', 'enable', 'enabled', 'allow', 'allowed', '1'].indexOf(token) >= 0) return 'true';
      if (['false', 'no', 'off', 'disable', 'disabled', 'deny', 'denied', '0'].indexOf(token) >= 0) return 'false';
      if (/^[+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?$/i.test(token) && Number.isFinite(Number(token))) return Number(token) > 0 ? 'true' : 'false';
    }
    return '';
  }
  function _gemMapCount(value) { return _isObj(value) ? Object.keys(value).length : 0; }
  function _renderGemSpecialField(name, entry) {
    var section = entry && _isObj(entry.sertraline) ? entry.sertraline : {}, value = section[name], count = _gemMapCount(value);
    var label = name === 'gem' ? _itemT('gem.editorTitle', 'Gem') : _itemT('gem.slotsEditorTitle', 'Gem sockets');
    var button = name === 'gem' ? 'data-sr-open-gem="1"' : 'data-sr-open-gem-slots="1" data-sr-gem-slots-key="' + _esc(name) + '"';
    var action = name === 'gem' ? _itemT('gem.openEditor', 'Open gem editor') : _itemT('gem.openSlotsEditor', 'Open socket editor');
    return '<div class="sr-special-field sr-gem-special-field"><div>' + _schemaFieldHeader(name, null, { descriptor: _processorObjectDesc(name) }) + '</div><button type="button" class="cv-btn cv-btn-secondary" ' + button + '>' + _esc(action) + ' <span class="sr-count">' + _esc(_itemT('gem.count', '{count} configured', { count: count })) + '</span></button></div>';
  }
  function _typedRow(value, key) {
    var type = Array.isArray(value) ? 'list' : (_isObj(value) ? 'map' : typeof value === 'number' ? 'number' : typeof value === 'string' || (value && value.__srTomlScalar) ? 'string' : 'auto');
    var text = value && value.__srTomlScalar ? String(value.value) : (Array.isArray(value) || _isObj(value)) ? JSON.stringify(value, null, 2) : value === null ? 'null' : value === undefined ? '' : String(value);
    return { key: key == null ? '' : key, type: type, text: text, original: value, originalType: type, originalText: text };
  }
  function _gemRowsFromMap(source) {
    return _isObj(source) ? Object.keys(source).map(function (key) { return _typedRow(source[key], key); }) : [];
  }
  function _editorError(error) {
    if (typeof ROOT.updateStatus === 'function') ROOT.updateStatus(error.message || String(error));
  }
  function _typedRowValue(row) {
    if (Object.prototype.hasOwnProperty.call(row, 'original') && row.text === row.originalText && row.type === row.originalType) return _clone(row.original);
    return _gemParseValue(row.text, row.type);
  }
  function _collectTypedRows(rows, reserved) {
    var result = {};
    rows.forEach(function (row) {
      var key = String(row.key == null ? '' : row.key).trim();
      if (!key) throw new Error(_itemT('emptyMapKey', 'Enter a key for every row, or remove the empty row.'));
      if (reserved && reserved.indexOf(key) >= 0) throw new Error(_itemT('reservedFieldKey', 'This field has a dedicated control: {key}.', { key: key }));
      if (Object.prototype.hasOwnProperty.call(result, key)) throw new Error(_itemT('duplicateStructuredKey', 'Duplicate entries are not allowed.'));
      _put(result, key, _typedRowValue(row));
    });
    return result;
  }
  function _gemParseValue(text, type) {
    var raw = String(text == null ? '' : text), trimmed = raw.trim();
    if (type === 'string') return raw;
    var typeError = function () { return new Error(_itemT('invalidTypedValue', 'The value does not match the selected type: {type}. Correct it before saving.', { type: _itemT('nestedType' + type.charAt(0).toUpperCase() + type.slice(1), type) })); };
    if (type === 'number') { var n = Number(trimmed); if (trimmed && Number.isFinite(n)) return n; throw typeError(); }
    if (type === 'list' || type === 'map') {
      var parsed;
      try { parsed = JSON.parse(trimmed || (type === 'list' ? '[]' : '{}')); }
      catch (e) {
        // A plain multiline list remains convenient, but broken JSON must not
        // silently turn into a list of strings.
        if (type === 'list' && !/^[\[{]/.test(trimmed)) return raw.split(/\r?\n/);
        throw typeError();
      }
      if (type === 'list' ? Array.isArray(parsed) : _isObj(parsed)) return parsed;
      throw typeError();
    }
    if (trimmed === 'true') return true;
    if (trimmed === 'false') return false;
    if (trimmed === 'null') return null;
    if (/^[+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?$/i.test(trimmed) && Number.isFinite(Number(trimmed))) return Number(trimmed);
    if (trimmed.charAt(0) === '[' || trimmed.charAt(0) === '{') { try { return JSON.parse(trimmed); } catch (e3) {} }
    return raw;
  }
  function _gemTypeOptions(selected) {
    return '<select class="sr-input sr-simple-type"><option value="auto"' + (selected === 'auto' ? ' selected' : '') + '>' + _esc(_itemT('nestedTypeAuto', 'Auto')) + '</option><option value="list"' + (selected === 'list' ? ' selected' : '') + '>' + _esc(_itemT('nestedTypeList', 'List')) + '</option><option value="number"' + (selected === 'number' ? ' selected' : '') + '>' + _esc(_itemT('nestedTypeNumber', 'Number')) + '</option><option value="string"' + (selected === 'string' ? ' selected' : '') + '>' + _esc(_itemT('nestedTypeString', 'String')) + '</option><option value="map"' + (selected === 'map' ? ' selected' : '') + '>' + _esc(_itemT('nestedTypeMap', 'Map')) + '</option></select>';
  }
  function _openGemMapEditor(state, fieldKey, parentWin, rerender, reserved) {
    if (!ROOT.WindowManager || typeof ROOT.WindowManager.open !== 'function') return;
    var sourceDefined = Object.prototype.hasOwnProperty.call(state, fieldKey), invalidSource = sourceDefined && !_isObj(state[fieldKey]);
    var rows = _gemRowsFromMap(state[fieldKey]);
    var title = fieldKey === 'meta' ? _itemT('gem.metaTitle', 'Gem metadata') : _itemT('gem.extraTitle', 'Additional gem fields');
    var hint = fieldKey === 'meta' ? _gemFieldHint('meta') : _gemFieldHint('extra');
    var win = ROOT.WindowManager.open({ title: title, content: '', width: 820, height: 520, minWidth: 560, minHeight: 340, className: 'sr-gem-map-window' });
    function renderWindow() {
      var html = rows.map(function (row, index) { return '<div class="sr-simple-row sr-gem-map-row"><input class="sr-input sr-simple-key" data-sr-gem-map-key="' + index + '" value="' + _esc(row.key) + '" placeholder="' + _esc(_itemT('nestedKeyPlaceholder', 'Key')) + '"><textarea class="sr-input sr-simple-value" data-sr-gem-map-value="' + index + '" rows="2" placeholder="' + _esc(_itemT('nestedValuePlaceholder', 'Value')) + '">' + _esc(row.text) + '</textarea>' + _gemTypeOptions(row.type) + '<button type="button" class="cv-btn cv-btn-danger cv-btn-sm" data-sr-gem-map-remove="' + index + '">' + _esc(_itemT('removeField', 'Remove')) + '</button></div>'; }).join('');
      var invalidBanner = invalidSource ? '<div class="cv-error-banner"><strong>' + _esc(_itemT('gem.invalidNestedValue', 'The saved value is not a map.')) + '</strong><p>' + _esc(_itemT('gem.invalidNestedValueHint', 'It is preserved until you add a row or explicitly remove it.')) + '</p><button type="button" class="cv-btn cv-btn-danger cv-btn-sm" data-sr-gem-map-clear-invalid="1">' + _esc(_itemT('gem.removeInvalidValue', 'Remove invalid value')) + '</button></div>' : '';
      win.body.innerHTML = '<div class="sr-nested-editor"><div class="sr-section-meta"><strong>' + _esc(title) + ' <code>' + _esc(fieldKey) + '</code>' + _hintIcon(hint, 'gem.' + fieldKey) + '</strong></div>' + invalidBanner + '<div class="sr-simple-rows">' + html + '</div><button type="button" class="cv-btn cv-btn-secondary" data-sr-gem-map-add="1">' + _esc(_itemT('gem.addRow', 'Add row')) + '</button><footer class="sr-actions-footer"><button type="button" class="cv-btn cv-btn-secondary" data-sr-gem-map-cancel="1">' + _esc(_itemT('actions.cancel', 'Cancel')) + '</button><button type="button" class="cv-btn cv-btn-primary" data-sr-gem-map-save="1">' + _esc(_itemT('gem.save', 'Save')) + '</button></footer></div>';
    }
    renderWindow();
    win.body.addEventListener('click', function (e) {
      var btn = e.target.closest('[data-sr-gem-map-add],[data-sr-gem-map-remove],[data-sr-gem-map-clear-invalid],[data-sr-gem-map-cancel],[data-sr-gem-map-save]');
      if (!btn) return;
      if (btn.dataset.srGemMapCancel !== undefined) { win.close(); return; }
      if (btn.dataset.srGemMapClearInvalid !== undefined) { invalidSource = false; rows.length = 0; renderWindow(); return; }
      if (btn.dataset.srGemMapAdd !== undefined) { rows.push({ key: '', type: 'auto', text: '' }); renderWindow(); return; }
      if (btn.dataset.srGemMapRemove !== undefined) { rows.splice(Number(btn.dataset.srGemMapRemove), 1); renderWindow(); return; }
      if (btn.dataset.srGemMapSave !== undefined) {
        if (invalidSource && !rows.length) { win.close(); return; }
        var result;
        try { result = _collectTypedRows(rows, reserved); } catch (error) { _editorError(error); return; }
        if (Object.keys(result).length || (_isObj(state[fieldKey]) && !Object.keys(state[fieldKey]).length)) state[fieldKey] = result; else delete state[fieldKey];
        rerender(); win.close();
      }
    });
    win.body.addEventListener('input', function (e) { var key = e.target.closest('[data-sr-gem-map-key]'), value = e.target.closest('[data-sr-gem-map-value]'); if (key) rows[Number(key.dataset.srGemMapKey)].key = key.value; if (value) rows[Number(value.dataset.srGemMapValue)].text = value.value; });
    win.body.addEventListener('change', function (e) { var type = e.target.closest('.sr-simple-type'); if (!type) return; var row = type.closest('.sr-gem-map-row'); if (row) { var index = Array.prototype.indexOf.call(row.parentElement.children, row); rows[index].type = type.value; } });
  }
  function _gemOperationOptions(selected) {
    var keys = ['direct', 'set', 'add', 'remove', 'list_add', 'list_add_last', 'list_remove', 'list_remove_value', 'list_remove_all', 'list_clear', 'map_set', 'map_remove', 'map_clear'];
    return keys.map(function (key) { return '<option value="' + key + '"' + (selected === key ? ' selected' : '') + '>' + _esc(_itemT('gem.operation.' + key, key)) + '</option>'; }).join('');
  }
  function _gemOperationFromValue(value) {
    if (typeof value !== 'string') {
      var row = _typedRow(value); row.op = 'direct'; return row;
    }
    var raw = value.trim();
    if (raw === 'remove') return { op: 'remove', type: 'string', text: '' };
    if (/^set:/i.test(raw)) return { op: 'set', type: 'string', text: raw.slice(raw.indexOf(':') + 1) };
    if (/^add:/i.test(raw)) return { op: 'add', type: 'string', text: raw.slice(raw.indexOf(':') + 1) };
    if (/^(?:list[-_](?:add|add[-_]last|remove|remove[-_]value|remove[-_]all|clear)|map[-_](?:set|remove|clear))(?::.*)?$/i.test(raw)) { var cut = raw.indexOf(':'); return { op: raw.slice(0, cut < 0 ? raw.length : cut).toLowerCase().replace(/-/g, '_'), type: 'string', text: cut < 0 ? '' : raw.slice(cut + 1) }; }
    var direct = _typedRow(value); direct.op = 'direct'; return direct;
  }
  function _gemModifyPathError(key, row) {
    var raw = String(key || '').trim(), op = row && row.op || 'direct', type = row && row.type || 'auto';
    if (!raw) return _itemT('gem.modifyPathRequired', 'A modify-data path is required.');
    if (/^(sertraline|xbuilder|minecraft)$/i.test(raw) && op === 'direct') {
      var rootValue;
      try { rootValue = _typedRowValue(row); } catch (error) { return error.message; }
      if (type === 'map' || (type === 'auto' && _isObj(rootValue))) return '';
    }
    var match = _normalizeGemModifyValidationPath(raw).match(/^([a-z0-9][a-z0-9_-]*):(.+)$/i);
    if (!match || !match[2].trim()) return _itemT('gem.modifyPathNamespace', 'Use a namespaced path such as sertraline:vars.power.');
    if (['sertraline', 'xbuilder', 'minecraft'].indexOf(match[1].toLowerCase()) < 0) return _itemT('gem.modifyPathNamespace', 'Use a supported namespace: sertraline, xbuilder, or minecraft.');
    if (/[\[\]]/.test(match[2]) || /(?:^|\.)$/.test(match[2])) return _itemT('gem.modifyPathNamespace', 'Use a namespaced path such as sertraline:vars.power.');
    return '';
  }
  function _gemModifyOperationError(row) {
    var op = row && row.op || 'direct', text = String(row && row.text == null ? '' : row.text).trim();
    if (op === 'list_remove' && !/^-?\d+$/.test(text)) return _itemT('gem.modifyListIndex', 'list_remove requires a numeric list index.');
    if (op === 'map_set' && (!text || text.indexOf('=') <= 0)) return _itemT('gem.modifyMapPair', 'map_set requires key=value.');
    if (['list_add', 'list_add_last', 'list_remove_value', 'map_remove'].indexOf(op) >= 0 && !text) return _itemT('gem.modifyValueRequired', 'This operation requires a value.');
    if (op === 'add' && (!/^[+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?$/i.test(text) || !Number.isFinite(Number(text)))) return _itemT('gem.modifyNumberRequired', 'add requires a numeric value.');
    return '';
  }
  function _openGemModifyDataEditor(state, parentWin, rerender) {
    if (!ROOT.WindowManager || typeof ROOT.WindowManager.open !== 'function') return;
    var sourceDefined = Object.prototype.hasOwnProperty.call(state, 'modify-data'), invalidSource = sourceDefined && !_isObj(state['modify-data']);
    var source = _isObj(state['modify-data']) ? state['modify-data'] : {}, rows = Object.keys(source).map(function (key) { var parsed = _gemOperationFromValue(source[key]); parsed.key = key; parsed.original = _clone(source[key]); parsed.originalKey = key; parsed.originalType = parsed.type; parsed.originalText = parsed.text; parsed.originalOp = parsed.op; return parsed; });
    var win = ROOT.WindowManager.open({ title: _itemT('gem.modifyDataTitle', 'Modify host item data'), content: '', width: 980, height: 620, minWidth: 680, minHeight: 380, className: 'sr-gem-modify-window' });
    function renderWindow() {
      var html = rows.map(function (row, index) { return '<div class="sr-gem-modify-row"><input class="sr-input" data-sr-gem-mod-key="' + index + '" value="' + _esc(row.key || '') + '" placeholder="' + _esc(_itemT('gem.pathPlaceholder', 'namespace:path')) + '"><select class="sr-input" data-sr-gem-mod-op="' + index + '">' + _gemOperationOptions(row.op) + '</select><textarea class="sr-input sr-simple-value" data-sr-gem-mod-value="' + index + '" rows="2" placeholder="' + _esc(_itemT('nestedValuePlaceholder', 'Value')) + '">' + _esc(row.text || '') + '</textarea>' + _gemTypeOptions(row.type || 'auto') + '<button type="button" class="cv-btn cv-btn-danger cv-btn-sm" data-sr-gem-mod-remove="' + index + '">' + _esc(_itemT('removeField', 'Remove')) + '</button></div>'; }).join('');
      var invalidBanner = invalidSource ? '<div class="cv-error-banner"><strong>' + _esc(_itemT('gem.invalidNestedValue', 'The saved value is not a map.')) + '</strong><p>' + _esc(_itemT('gem.invalidNestedValueHint', 'It is preserved until you add a row or explicitly remove it.')) + '</p><button type="button" class="cv-btn cv-btn-danger cv-btn-sm" data-sr-gem-mod-clear-invalid="1">' + _esc(_itemT('gem.removeInvalidValue', 'Remove invalid value')) + '</button></div>' : '';
      win.body.innerHTML = '<div class="sr-nested-editor"><div class="sr-section-meta"><strong>' + _esc(_itemT('gem.modifyDataTitle', 'Modify host item data')) + ' <code>modify-data</code>' + _hintIcon(_gemFieldHint('modify-data'), 'gem.modify-data') + '</strong></div>' + invalidBanner + '<div class="sr-gem-modify-rows">' + html + '</div><button type="button" class="cv-btn cv-btn-secondary" data-sr-gem-mod-add="1">' + _esc(_itemT('gem.addRow', 'Add row')) + '</button><footer class="sr-actions-footer"><button type="button" class="cv-btn cv-btn-secondary" data-sr-gem-mod-cancel="1">' + _esc(_itemT('actions.cancel', 'Cancel')) + '</button><button type="button" class="cv-btn cv-btn-primary" data-sr-gem-mod-save="1">' + _esc(_itemT('gem.save', 'Save')) + '</button></footer></div>';
    }
    renderWindow();
    win.body.addEventListener('click', function (e) {
      var btn = e.target.closest('[data-sr-gem-mod-add],[data-sr-gem-mod-remove],[data-sr-gem-mod-clear-invalid],[data-sr-gem-mod-cancel],[data-sr-gem-mod-save]');
      if (!btn) return;
      if (btn.dataset.srGemModCancel !== undefined) { win.close(); return; }
      if (btn.dataset.srGemModClearInvalid !== undefined) { invalidSource = false; rows.length = 0; renderWindow(); return; }
      if (btn.dataset.srGemModAdd !== undefined) { rows.push({ key: '', op: 'direct', type: 'auto', text: '' }); renderWindow(); return; }
      if (btn.dataset.srGemModRemove !== undefined) { rows.splice(Number(btn.dataset.srGemModRemove), 1); renderWindow(); return; }
      if (btn.dataset.srGemModSave !== undefined) {
        if (invalidSource && !rows.length) { win.close(); return; }
        var result = {};
        try {
          rows.forEach(function (row) {
            var key = String(row.key || '').trim(), unchanged = key === row.originalKey && row.op === row.originalOp && row.type === row.originalType && row.text === row.originalText;
            if (!key) throw new Error(_itemT('gem.modifyPathRequired', 'A modify-data path is required.'));
            if (Object.prototype.hasOwnProperty.call(result, key)) throw new Error(_itemT('duplicateStructuredKey', 'Duplicate entries are not allowed.'));
            if (unchanged) { _put(result, key, _clone(row.original)); return; }
            var pathError = _gemModifyPathError(key, row), opError = _gemModifyOperationError(row);
            if (pathError || opError) throw new Error(pathError || opError);
            var op = row.op || 'direct', value;
            if (op === 'direct') value = /^[+-](?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?$/i.test(String(row.text || '').trim()) ? String(row.text) : _typedRowValue(row);
            else if (op === 'remove') value = 'remove';
            else value = op + (String(row.text || '') !== '' ? ':' + String(row.text) : '');
            _put(result, key, value);
          });
        } catch (error) { _editorError(error); return; }
        if (Object.keys(result).length || (_isObj(state['modify-data']) && !Object.keys(state['modify-data']).length)) state['modify-data'] = result; else delete state['modify-data'];
        rerender(); win.close();
      }
    });
    win.body.addEventListener('input', function (e) { var key = e.target.closest('[data-sr-gem-mod-key]'), value = e.target.closest('[data-sr-gem-mod-value]'); if (key) rows[Number(key.dataset.srGemModKey)].key = key.value; if (value) rows[Number(value.dataset.srGemModValue)].text = value.value; });
    win.body.addEventListener('change', function (e) { var op = e.target.closest('[data-sr-gem-mod-op]'); if (op) rows[Number(op.dataset.srGemModOp)].op = op.value; var type = e.target.closest('.sr-simple-type'); if (type) { var row = type.closest('.sr-gem-modify-row'); if (row) rows[Array.prototype.indexOf.call(row.parentElement.children, row)].type = type.value; } });
  }
  function _openGemEditor(container) {
    var p = container && container._srParsed, entry = p && _currentEntry(p);
    if (!entry || !ROOT.WindowManager || typeof ROOT.WindowManager.open !== 'function') return;
    var section = _isObj(entry.sertraline) ? entry.sertraline : {}, gemDefined = Object.prototype.hasOwnProperty.call(section, 'gem'), gemValid = !gemDefined || _isObj(section.gem), source = gemValid ? (section.gem || {}) : {}, invalidGemSource = gemDefined && !gemValid, state = _clone(source), known = ['color', 'click', 'click-socket', 'meta', 'modify-data'];
    var clickKey = source.click != null ? 'click' : (source['click-socket'] != null ? 'click-socket' : 'click');
    var extras = {}; Object.keys(state).forEach(function (key) { if (known.indexOf(key) < 0) _put(extras, key, state[key]); });
    var win = ROOT.WindowManager.open({ title: _itemT('gem.editorTitle', 'Gem editor'), content: '', width: 860, height: 620, minWidth: 620, minHeight: 380, className: 'sr-gem-window' });
    function renderWindow() {
      var metaCount = _gemMapCount(state.meta), modifyCount = _gemMapCount(state['modify-data']), extraCount = _gemMapCount(extras);
      var invalidBanner = invalidGemSource ? '<div class="cv-error-banner"><strong>' + _esc(_itemT('gem.invalidGemValue', 'The saved gem value is not a map.')) + '</strong><p>' + _esc(_itemT('gem.invalidGemValueHint', 'It is preserved until you edit a field or remove it explicitly.')) + '</p><button type="button" class="cv-btn cv-btn-danger cv-btn-sm" data-sr-gem-clear-invalid="1">' + _esc(_itemT('gem.removeInvalidValue', 'Remove invalid value')) + '</button></div>' : '';
      win.body.innerHTML = '<div class="sr-nested-editor"><div class="sr-section-meta"><strong>' + _esc(_itemT('gem.editorTitle', 'Gem editor')) + ' <code>sertraline.gem</code>' + _hintIcon(_itemT('gem.editorHint', 'Configure every documented gem field. Nested metadata and modify-data are edited in separate windows.'), 'gem') + '</strong></div>' + invalidBanner + '<label class="sr-field"><span class="sr-label">' + _esc(_itemT('gem.color', 'Color')) + ' <code>color</code>' + _hintIcon(_gemFieldHint('color'), 'gem.color') + '</span><input class="sr-input" data-sr-gem-color value="' + _esc(state.color == null ? '' : state.color) + '" placeholder="' + _esc(_itemT('gem.colorPlaceholder', 'red or red|blue')) + '"></label>' + _gemClickControl(state[clickKey], 'gem.click', 'click') + '<div class="sr-special-field sr-gem-special-field"><div><strong>' + _esc(_itemT('gem.meta', 'Metadata')) + ' <code>meta</code>' + _hintIcon(_gemFieldHint('meta'), 'gem.meta') + '</strong></div><button type="button" class="cv-btn cv-btn-secondary" data-sr-gem-open-map="meta">' + _esc(_itemT('gem.openMapEditor', 'Open editor')) + ' <span class="sr-count">' + metaCount + '</span></button></div><div class="sr-special-field sr-gem-special-field"><div><strong>' + _esc(_itemT('gem.modifyData', 'Modify data')) + ' <code>modify-data</code>' + _hintIcon(_gemFieldHint('modify-data'), 'gem.modify-data') + '</strong></div><button type="button" class="cv-btn cv-btn-secondary" data-sr-gem-open-modify="1">' + _esc(_itemT('gem.openModifyEditor', 'Open editor')) + ' <span class="sr-count">' + modifyCount + '</span></button></div><div class="sr-special-field sr-gem-special-field"><div><strong>' + _esc(_itemT('gem.extra', 'Additional fields')) + ' <code>extra</code>' + _hintIcon(_gemFieldHint('extra'), 'gem.extra') + '</strong></div><button type="button" class="cv-btn cv-btn-secondary" data-sr-gem-open-extra="1">' + _esc(_itemT('gem.openMapEditor', 'Open editor')) + ' <span class="sr-count">' + extraCount + '</span></button></div><footer class="sr-actions-footer"><button type="button" class="cv-btn cv-btn-secondary" data-sr-gem-cancel="1">' + _esc(_itemT('actions.cancel', 'Cancel')) + '</button><button type="button" class="cv-btn cv-btn-primary" data-sr-gem-save="1">' + _esc(_itemT('gem.save', 'Save')) + '</button></footer></div>';
    }
    renderWindow();
    win.body.addEventListener('click', function (e) {
      var btn = e.target.closest('[data-sr-gem-open-map],[data-sr-gem-open-modify],[data-sr-gem-open-extra],[data-sr-gem-clear-invalid],[data-sr-gem-cancel],[data-sr-gem-save]');
      if (!btn) return;
      if (btn.dataset.srGemCancel !== undefined) { win.close(); return; }
      if (btn.dataset.srGemClearInvalid !== undefined) { invalidGemSource = false; state = {}; extras = {}; renderWindow(); return; }
      if (btn.dataset.srGemOpenMap) { _openGemMapEditor(state, btn.dataset.srGemOpenMap, win, renderWindow); return; }
      if (btn.dataset.srGemOpenModify !== undefined) { _openGemModifyDataEditor(state, win, renderWindow); return; }
      if (btn.dataset.srGemOpenExtra !== undefined) { var temp = { extra: extras }; _openGemMapEditor(temp, 'extra', win, function () { extras = temp.extra || {}; renderWindow(); }, known); return; }
      if (btn.dataset.srGemSave !== undefined) {
        if (invalidGemSource && !Object.keys(state).length && !Object.keys(extras).length) { win.close(); return; }
        var result = _clone(state);
        Object.keys(result).forEach(function (key) { if (known.indexOf(key) < 0) delete result[key]; });
        Object.keys(extras).forEach(function (key) { _put(result, key, _clone(extras[key])); });
        if (!Object.prototype.hasOwnProperty.call(result, 'color') && Object.keys(result).length) { _editorError(new Error(_itemT('gem.colorRequired', 'A gem color is required when the gem definition contains other fields.'))); return; }
        if (!_isObj(entry.sertraline)) entry.sertraline = {};
        if (Object.keys(result).length || (gemDefined && gemValid && !Object.keys(source).length)) entry.sertraline.gem = result; else delete entry.sertraline.gem;
        _markDirty(container); _render(container); win.close();
      }
    });
    win.body.addEventListener('input', function (e) { var color = e.target.closest('[data-sr-gem-color]'); if (color) state.color = color.value; });
    win.body.addEventListener('change', function (e) { var click = e.target.closest('[data-sr-gem-click]'); if (!click) return; delete state.click; delete state['click-socket']; if (click.value !== '') state[clickKey] = click.value === 'true'; });
  }
  function _openGemSlotsEditor(container, fieldKey) {
    var p = container && container._srParsed, entry = p && _currentEntry(p);
    if (!entry || !ROOT.WindowManager || typeof ROOT.WindowManager.open !== 'function') return;
    fieldKey = fieldKey || 'gem-slots';
    var known = ['name', 'desc', 'gem-color', 'click', 'click-socket'];
    var section = _isObj(entry.sertraline) ? entry.sertraline : {}, sourceDefined = Object.prototype.hasOwnProperty.call(section, fieldKey), sourceValid = !sourceDefined || _isObj(section[fieldKey]), source = sourceValid ? (section[fieldKey] || {}) : {}, invalidSource = sourceDefined && !sourceValid;
    var rows = Object.keys(source).map(function (id) {
      var slot = _isObj(source[id]) ? source[id] : {}, extra = {};
      Object.keys(slot).forEach(function (key) { if (known.indexOf(key) < 0) _put(extra, key, _clone(slot[key])); });
      return { id: id, original: _clone(source[id]), changed: {}, name: slot.name == null ? '' : String(slot.name), desc: slot.desc == null ? '' : String(slot.desc), color: slot['gem-color'] == null ? '' : String(slot['gem-color']), click: slot.click != null ? slot.click : slot['click-socket'], clickKey: slot.click != null ? 'click' : (slot['click-socket'] != null ? 'click-socket' : 'click'), extra: extra };
    });
    var win = ROOT.WindowManager.open({ title: _itemT('gem.slotsEditorTitle', 'Gem socket editor'), content: '', width: 1120, height: 680, minWidth: 760, minHeight: 420, className: 'sr-gem-slots-window' });
    function slotField(label, key, value, index, multiline) { return '<label class="sr-field"><span class="sr-label">' + _esc(label) + ' <code>' + _esc(key) + '</code>' + _hintIcon(_gemFieldHint(key), 'gem-slots.' + key) + '</span>' + (multiline ? '<textarea class="sr-input sr-textarea" data-sr-slot-field="' + index + '" data-sr-slot-key="' + key + '">' + _esc(value || '') + '</textarea>' : '<input class="sr-input" data-sr-slot-field="' + index + '" data-sr-slot-key="' + key + '" value="' + _esc(value || '') + '">') + '</label>'; }
    function renderWindow() {
      var html = rows.map(function (row, index) { return '<article class="sr-gem-slot-card"><header><strong>' + _esc(_itemT('gem.slotNumber', 'Socket {number}', { number: index + 1 })) + '</strong><button type="button" class="cv-btn cv-btn-danger cv-btn-sm" data-sr-slot-remove="' + index + '">' + _esc(_itemT('gem.removeSlot', 'Remove socket')) + '</button></header><div class="sr-gem-slot-fields">' + slotField(_itemT('gem.slotId', 'Socket ID'), 'id', row.id, index, false) + slotField(_itemT('gem.slotName', 'Name'), 'name', row.name, index, true) + slotField(_itemT('gem.slotDesc', 'Description'), 'desc', row.desc, index, true) + slotField(_itemT('gem.slotColor', 'Gem color'), 'gem-color', row.color, index, false) + _gemClickControl(row.click, 'gem-slots.' + index + '.click', 'click').replace('data-sr-gem-click="click"', 'data-sr-slot-click="' + index + '"') + '</div><button type="button" class="cv-btn cv-btn-secondary cv-btn-sm" data-sr-slot-extra="' + index + '">' + _esc(_itemT('gem.editExtra', 'Edit additional fields')) + ' <span class="sr-count">' + Object.keys(row.extra).length + '</span></button></article>'; }).join('');
      var invalidBanner = invalidSource ? '<div class="cv-error-banner"><strong>' + _esc(_itemT('gem.invalidSlotsValue', 'The saved gem-slots value is not a map.')) + '</strong><p>' + _esc(_itemT('gem.invalidSlotsValueHint', 'It is preserved until you add a socket or explicitly remove the invalid value.')) + '</p><button type="button" class="cv-btn cv-btn-danger cv-btn-sm" data-sr-slot-clear-invalid="1">' + _esc(_itemT('gem.removeInvalidValue', 'Remove invalid value')) + '</button></div>' : '';
      win.body.innerHTML = '<div class="sr-nested-editor"><div class="sr-section-meta"><strong>' + _esc(_itemT('gem.slotsEditorTitle', 'Gem socket editor')) + ' <code>gem-slots</code>' + _hintIcon(_itemT('gem.slotsEditorHint', 'Add one socket per row. Each socket has a name, description, color pattern, and optional click rule.'), 'gem-slots') + '</strong></div>' + invalidBanner + '<div class="sr-gem-slot-cards">' + html + '</div><button type="button" class="cv-btn cv-btn-secondary" data-sr-slot-add="1">' + _esc(_itemT('gem.addSlot', 'Add socket')) + '</button><footer class="sr-actions-footer"><button type="button" class="cv-btn cv-btn-secondary" data-sr-slots-cancel="1">' + _esc(_itemT('actions.cancel', 'Cancel')) + '</button><button type="button" class="cv-btn cv-btn-primary" data-sr-slots-save="1">' + _esc(_itemT('gem.save', 'Save')) + '</button></footer></div>';
    }
    renderWindow();
    win.body.addEventListener('click', function (e) {
      var btn = e.target.closest('[data-sr-slot-add],[data-sr-slot-remove],[data-sr-slot-extra],[data-sr-slot-clear-invalid],[data-sr-slots-cancel],[data-sr-slots-save]');
      if (!btn) return;
      if (btn.dataset.srSlotsCancel !== undefined) { win.close(); return; }
      if (btn.dataset.srSlotClearInvalid !== undefined) { invalidSource = false; rows.length = 0; renderWindow(); return; }
      if (btn.dataset.srSlotAdd !== undefined) { var base = 'slot_' + (rows.length + 1), id = base, n = 2; while (rows.some(function (row) { return row.id === id; })) id = base + '_' + n++; rows.push({ id: id, name: '', desc: '', color: '', click: undefined, extra: {}, changed: {} }); renderWindow(); return; }
      if (btn.dataset.srSlotRemove !== undefined) { rows.splice(Number(btn.dataset.srSlotRemove), 1); renderWindow(); return; }
      if (btn.dataset.srSlotExtra !== undefined) { var row = rows[Number(btn.dataset.srSlotExtra)], temp = { extra: row.extra }; _openGemMapEditor(temp, 'extra', win, function () { row.extra = temp.extra || {}; row.changed.extra = true; renderWindow(); }, known); return; }
      if (btn.dataset.srSlotsSave !== undefined) {
        if (invalidSource && !rows.length) { win.close(); return; }
        var result = {};
        try {
          rows.forEach(function (row) {
            var id = String(row.id || '').trim();
            if (!id || /[.\[\]\/\\\\]/.test(id)) throw new Error(_itemT('gem.invalidSlotId', 'Socket IDs cannot be empty or contain . [ ] / \\\\.'));
            if (Object.prototype.hasOwnProperty.call(result, id)) throw new Error(_itemT('gem.duplicateSlot', 'Socket IDs must be unique.'));
            if (row.changed['gem-color'] && row.color) {
              try { new RegExp(row.color); } catch (error) { throw new Error(_itemT('gem.invalidColorRegex', 'Each gem-color value must be a valid regular expression.')); }
            }
            var changed = row.changed || {}, slot = Object.prototype.hasOwnProperty.call(row, 'original') ? _clone(row.original) : {};
            if (Object.keys(changed).length) {
              if (!_isObj(slot)) slot = {};
              ['name', 'desc', 'gem-color'].forEach(function (key) {
                if (!changed[key]) return;
                var value = key === 'gem-color' ? row.color : row[key];
                if (value !== '') _put(slot, key, value); else delete slot[key];
              });
              if (changed.click) { delete slot.click; delete slot['click-socket']; if (row.click !== undefined) _put(slot, row.clickKey || 'click', row.click); }
              if (changed.extra) {
                Object.keys(slot).forEach(function (key) { if (known.indexOf(key) < 0) delete slot[key]; });
                Object.keys(row.extra).forEach(function (key) { _put(slot, key, _clone(row.extra[key])); });
              }
            }
            _put(result, id, slot);
          });
        } catch (error) { _editorError(error); return; }
        if (!_isObj(entry.sertraline)) entry.sertraline = {};
        if (Object.keys(result).length || (sourceDefined && sourceValid && !Object.keys(source).length)) _put(entry.sertraline, fieldKey, result); else delete entry.sertraline[fieldKey];
        _markDirty(container); _render(container); win.close();
      }
    });
    win.body.addEventListener('input', function (e) { var field = e.target.closest('[data-sr-slot-field]'); if (!field) return; var row = rows[Number(field.dataset.srSlotField)], key = field.dataset.srSlotKey; if (!row) return; if (key === 'id') row.id = field.value; else { row.changed[key] = true; if (key === 'gem-color') row.color = field.value; else row[key] = field.value; } });
    win.body.addEventListener('change', function (e) { var click = e.target.closest('[data-sr-slot-click]'); if (click) { var row = rows[Number(click.dataset.srSlotClick)]; row.click = click.value === '' ? undefined : click.value === 'true'; row.changed.click = true; } });
  }
  function _renderItemSection(name, entry, category) {
    var value = entry ? entry[name] : undefined, html = _renderSectionMeta(name), p = [name];
    if (name === 'minecraft' || name === 'visual') return html + _renderMinecraftComponents(name, entry);
    if (name === 'attribute-modifiers') return html + _renderSchemaValue(p, name, value, _processorObjectDesc(name), {});
    if (value !== undefined && name !== 'chotenatb_complex' && !_isObj(value) && !Array.isArray(value)) return html + '<div class="cv-error-banner"><strong>' + _esc(name) + '</strong><p>' + _esc(_itemT('processorMustBeObject', 'This processor value must be an object or list.')) + '</p></div>';
    if (value === undefined) html += '<div class="sr-section-empty">' + _esc(_itemT('sectionNotConfigured', 'This processor is not configured yet. Add a value using its fields below.')) + ' <code>' + _esc(name) + '</code></div>';
    if (name === 'custom_data' || name === 'attribute' || name === 'eco') return html + _renderSchemaValue(p, name, value === undefined ? {} : value, { kind: 'map', value: { kind: 'any' } }, {});
    if (name === 'chotenatb') {
      var choten = _isObj(value) ? value : {}, allowed = choten.allowed;
      var rest = {}; Object.keys(choten).forEach(function (key) { if (key !== 'allowed') rest[key] = choten[key]; });
      return html + _renderSchemaValue(p.concat('allowed'), 'allowed', allowed, { kind: 'list', item: { kind: 'enum', options: ['mainhand', 'offhand', 'head', 'chest', 'legs', 'feet', 'hand'] } }, {}) + _renderSchemaMap(p, name, rest, { kind: 'map', value: { kind: 'text' } }, {});
    }
    if (name === 'chotenatb_complex') {
      var chotenList = { kind: 'list', item: _schemaObject([_schemaField('condition', { kind: 'enum', options: ['mainhand', 'offhand', 'head', 'chest', 'legs', 'feet', 'hand'] }, true), _schemaField('*', { kind: 'text' }, false)]) };
      return html + _renderSchemaValue(p, name, Array.isArray(value) ? value : undefined, chotenList, {});
    }
    if (name === 'gem' || name === 'gem-slots') return html + _renderGemSpecialField(name, entry);
    var schema = ITEM_SECTION_FIELDS[name] || [];
    var actual = _isObj(value) ? value : {}, seen = Object.create(null);
    schema.forEach(function (spec) {
      if (spec.key === '*') return;
      var key = spec.key, candidates = _fieldKeyCandidates(key), actualKey = key;
      candidates.some(function (candidate) { if (Object.prototype.hasOwnProperty.call(actual, candidate)) { actualKey = candidate; return true; } return false; });
      seen[actualKey] = 1;
      html += _renderProcessorField(name, entry || {}, Object.assign({}, spec, { key: actualKey }), category);
    });
    var extras = Object.create(null); Object.keys(actual).forEach(function (key) { if (!seen[key]) _put(extras, key, actual[key]); });
    if (Object.keys(extras).length) {
      var extraLabel = name === 'mmo' ? _itemT('mmoAttributes', 'MMO stat values') : _itemT('existingExtensionFields', 'Additional saved fields');
      html += '<div class="sr-extra-fields"><strong>' + _esc(extraLabel) + _hintIcon(_itemT('extensionFieldsPreserved', 'Additional saved fields remain editable and are preserved in the source file.'), name + '.extra') + '</strong>' + _renderSchemaMap(p, name + '-extra', extras, { kind: 'map', value: { kind: 'any' } }, {}) + '</div>';
    }
    return html;
  }
  function _renderItemTabs(entry, parsed) {
    var names = _itemSectionNames(entry), index = Math.max(0, Math.min(Number(parsed.itemSectionIndex || 0), names.length - 1));
    parsed.itemSectionIndex = index;
    var tabs = names.map(function (name, i) { var configured = entry && Object.prototype.hasOwnProperty.call(entry, name); return '<button type="button" class="sr-tab' + (i === index ? ' active' : '') + '" data-sr-section-tab="' + i + '"><span>' + _esc(_itemSectionLabel(name)) + '</span><small>' + _esc(_itemT(configured ? 'configured' : 'notConfigured', configured ? 'Configured' : 'Not configured')) + '</small></button>'; }).join('');
    var panels = names.map(function (name, i) { return '<section class="sr-tab-panel' + (i === index ? ' active' : '') + '" data-sr-section-panel="' + i + '">' + _renderItemSection(name, entry, parsed.category) + '</section>'; }).join('');
    return '<div class="sr-item-tabs"><div class="sr-tabbar">' + tabs + '</div><div class="sr-tab-panels">' + panels + '</div></div>';
  }
  function _render(container) {
    var p = container._srParsed, data = p.data;
    p.entryMode = p.entryMode == null ? _entryMode(p.category, data) : p.entryMode;
    var ids = p.entryMode ? Object.keys(data) : ['__root__'];
    if (p.entryIndex >= ids.length) p.entryIndex = Math.max(0, ids.length - 1);
    var selected = ids[p.entryIndex], entry = p.entryMode ? (selected == null ? {} : _entryData(data, selected)) : data;
    var nav = p.entryMode ? ids.map(function (id, i) { return '<div class="ce-entry-item' + (i === p.entryIndex ? ' ce-active' : '') + ' sr-entry-nav" data-sr-entry="' + i + '"><span>' + _esc(id) + '</span><small>' + _esc(_entrySummary(p.category, id, data[id])) + '</small></div>'; }).join('') : '<div class="ce-entry-item ce-active sr-entry-nav"><span>' + _esc(_t('sertraline.root', '文件根节点')) + '</span><small>' + _esc(_title(p.category)) + '</small></div>';
    var body = p.entryMode && selected == null ? '<div class="sr-empty">' + _esc(_t('sertraline.emptyEntry', '此文件还没有条目，输入 ID 后可以新增。')) + '</div>' : (p.category === 'workspace' ? _renderItemTabs(entry, p) : _renderSpecialCategory(p.category, entry || {}, p));
    if (p.entryMode && selected != null && !entry) body = '<div class="cv-error-banner"><strong>' + _esc(_itemT('invalidEntryValue', 'This entry is not a map.')) + '</strong><p>' + _esc(_itemT('invalidEntryValueHint', 'The original value is preserved. Convert it to a map before editing fields, or correct it in the source.')) + '</p><button type="button" class="cv-btn cv-btn-secondary" data-sr-entry-convert="1">' + _esc(_itemT('convertEntry', 'Convert to map')) + '</button></div>';
    var entryTools = p.entryMode ? '<input id="sr-new-id" class="sr-input sr-new-id" placeholder="' + _esc(_t('sertraline.newId', '新条目 ID')) + '"><button class="cv-btn cv-btn-secondary cv-btn-sm" data-sr-action="add">' + _esc(_t('sertraline.add', '新增')) + '</button>' : '';
    var entryDelete = p.entryMode && selected != null ? '<button class="cv-btn cv-btn-danger cv-btn-sm" data-sr-entry-remove="1">' + _esc(_t('sertraline.deleteEntry', '删除当前条目')) + '</button>' : '';
    var rootLabel = _t('sertraline.root', '文件根节点');
    var noEntries = _t('sertraline.noEntries', '暂无条目');
    if (!p.entryMode) nav = '<div class="ce-entry-item ce-active sr-entry-nav"><span>' + _esc(rootLabel) + '</span><small>' + _esc(_title(p.category)) + '</small></div>';
    var categoryNav = '<div class="ce-section-item ce-active"><span>' + _esc(_itemSectionLabel(p.category === 'workspace' ? 'sertraline' : p.category)) + '</span><small>' + _esc(_title(p.category)) + '</small></div>';
    var search = '<div class="ce-entry-search"><input class="ce-input ce-entry-search-input" type="search" placeholder="' + _esc(_itemT('searchPlaceholder', 'Search entry settings…')) + '" aria-label="' + _esc(_itemT('searchPlaceholder', 'Search entry settings…')) + '" autocomplete="off"></div>';
    var srToolbar = '<button class="cv-btn cv-btn-secondary" data-sr-action="sync" data-action="ce-sync">' + _esc(_itemT('syncToSource', 'Sync to Source')) + '</button><button class="cv-btn cv-btn-secondary ce-diag-btn" data-action="ce-diag-open" data-tip="' + _esc(_t('diagnostics.openPanel', '配置检查')) + '"><span id="ce-diag-badge" class="ce-diag-badge ce-diag-badge-none">✓</span> ' + _esc(_t('diagnostics.title', '配置检查')) + '</button><label class="ce-autosync"><input id="ce-autosync" type="checkbox"' + (ROOT.__keAutoSync ? ' checked' : '') + '> ' + _esc(_itemT('autoSync', 'Auto Sync')) + '</label>';
    var srMain = '<div class="ce-form-header"><div class="ce-form-title">' + _esc(_title(p.category)) + '</div><div class="ce-form-actions">' + entryDelete + '</div></div>' + search + '<div class="ce-form-body">' + body + '</div>';
    if (ROOT.VisualEditorShell && ROOT.VisualEditorShell.render) ROOT.VisualEditorShell.render(container, { className: 'sr-container sr-single-section', badge: _esc(_itemT('ownerBadge', 'Sertraline')) + '<span class="sr-file-kind">' + _esc(p.filePath || '') + '</span>', toolbar: srToolbar, sections: categoryNav, entries: nav || '<div class="sr-nav-empty">' + _esc(noEntries) + '</div>', entryFooter: entryTools, main: srMain });
    else container.innerHTML = '<div class="ce-container sr-container"><div class="ce-header"><div class="ce-badge">' + _esc(_itemT('ownerBadge', 'Sertraline')) + '</div><div class="ce-toolbar">' + srToolbar + '</div></div><div class="ce-layout"><div class="ce-sections">' + categoryNav + '</div><div class="ce-entry-list"><div class="ce-entry-scroll">' + nav + '</div>' + entryTools + '</div><div class="ce-main">' + srMain + '</div></div></div>';
    _ensureSertralineHintBinding();
  }
  function _markDirty(container) { var p = container._srParsed; p._visualDirty = true; container._ceParsed = p; if (ROOT.__keAutoSync) syncToSource(p, { auto: true }); }
  function _valueFromControl(el) { var kind = el.dataset.srKind || 'text'; if (kind === 'bool') return !!el.checked; if (kind === 'null') return el.checked ? null : undefined; if (kind === 'number') return el.value === '' ? undefined : Number(el.value); if (kind === 'select') return el.value === '' ? undefined : el.value; if (kind === 'tri-state') return el.value === '' ? undefined : (el.value === 'true' ? true : el.value === 'false' ? false : el.value); return el.value; }
  function _currentEntry(p) { if (!p.entryMode) return p.data; var ids = Object.keys(p.data || {}), id = ids[p.entryIndex]; return id == null ? null : _entryData(p.data, id); }
  function _applyScalar(container, el) { if (!el || !el.dataset || !el.dataset.srKind) return; var p = container._srParsed, entry = _currentEntry(p); if (!entry) return; if ((el.dataset.srKind || '') === 'number' && el.value !== '' && !Number.isFinite(Number(el.value))) return; var value = _valueFromControl(el), path = _pathParts(el.dataset.srPath); if (value !== undefined && el.dataset.srTomlType) value = { __srTomlScalar: true, type: el.dataset.srTomlType, value: String(el.value) }; if (!path.length) { if (p.entryMode) { var id = Object.keys(p.data)[p.entryIndex]; _put(p.data, id, value); } else p.data = value; } else if (value === undefined) _remove(entry, path); else _set(entry, path, value); _markDirty(container); }
  var ACTION_FIELD_DEFS = [
    { key: 'condition', aliases: ['condition', 'require', 'requirement', 'requirements'], kind: 'list', kether: true },
    { key: 'kether', aliases: ['kether', 'ke'], kind: 'list', kether: true },
    { key: 'javascript', aliases: ['javascript', 'js'], kind: 'script' },
    { key: 'jexl', aliases: ['jexl', 'je'], kind: 'script' },
    { key: 'fluxon', aliases: ['fluxon', 'fl'], kind: 'script' },
    { key: 'graaljs', aliases: ['graaljs', 'gjs'], kind: 'script' },
    { key: 'mythic', aliases: ['mythic', 'mm'], kind: 'list' }
  ];
  function _actionKey(step, def) { for (var i = 0; i < def.aliases.length; i++) if (Object.prototype.hasOwnProperty.call(step, def.aliases[i])) return def.aliases[i]; return null; }
  function _actionFieldTitle(key) { return _itemT('actions.field.' + key, ({ condition: 'Condition', kether: 'Kether', javascript: 'JavaScript', jexl: 'JEXL', fluxon: 'Fluxon', graaljs: 'GraalJS', mythic: 'MythicMobs' })[key] || key); }
  function _actionScriptFieldHtml(step, stepIndex, def, key) {
    var actualKey = key || def.key, value = key == null ? undefined : step[key], isArray = Array.isArray(value) || (key == null && def.kind === 'list'), values = isArray ? (Array.isArray(value) && value.length ? value : ['']) : (value == null ? [''] : [_actionValueText(value)]), optional = key == null, html = '<div class="sr-action-field' + (optional ? ' sr-action-field-optional' : '') + '"><div class="sr-action-field-head"><strong>' + _esc(_actionFieldTitle(def.key)) + (key && key !== def.key ? ' <code>' + _esc(key) + '</code>' : '') + _hintIcon(_fieldHint(def.key), 'actions.' + actualKey) + '</strong>' + (!optional ? '<button type="button" class="cv-btn cv-btn-danger cv-btn-sm" data-sr-action-field-remove="' + _esc(actualKey) + '" data-sr-action-step="' + stepIndex + '">' + _esc(_itemT('actions.removeField', 'Remove field')) + '</button>' : '') + '</div>';
    if (isArray) {
      values.forEach(function (item, valueIndex) { html += '<div class="sr-action-script-row"><textarea class="sr-input sr-textarea" data-sr-action-value="' + _esc(actualKey) + '" data-sr-action-step="' + stepIndex + '" data-sr-action-value-index="' + valueIndex + '"' + (optional ? ' data-sr-action-optional="1"' : '') + ' placeholder="' + _esc(_itemT('actions.scriptPlaceholder', 'Enter script or expression…')) + '">' + _esc(_actionValueText(item)) + '</textarea>' + (def.kether ? '<button type="button" class="cv-btn cv-btn-secondary cv-btn-sm" data-sr-action-kether="' + _esc(actualKey) + '" data-sr-action-step="' + stepIndex + '" data-sr-action-value-index="' + valueIndex + '">' + _esc(_itemT('actions.openKether', 'Open Kether editor')) + '</button>' : '') + (!optional ? '<button type="button" class="cv-btn cv-btn-danger cv-btn-sm" data-sr-action-list-remove="' + _esc(actualKey) + '" data-sr-action-step="' + stepIndex + '" data-sr-action-value-index="' + valueIndex + '">' + _esc(_itemT('actions.removeLine', 'Remove line')) + '</button>' : '') + '</div>'; });
      if (!optional) html += '<button type="button" class="cv-btn cv-btn-secondary cv-btn-sm" data-sr-action-list-add="' + _esc(actualKey) + '" data-sr-action-step="' + stepIndex + '">' + _esc(_itemT('actions.addLine', 'Add line')) + '</button>';
    } else {
      html += '<div class="sr-action-script-row"><textarea class="sr-input sr-textarea" data-sr-action-value="' + _esc(actualKey) + '" data-sr-action-step="' + stepIndex + '"' + (optional ? ' data-sr-action-optional="1"' : '') + ' placeholder="' + _esc(_itemT('actions.scriptPlaceholder', 'Enter script or expression…')) + '">' + _esc(values.length ? values[0] : '') + '</textarea>' + (def.kether ? '<button type="button" class="cv-btn cv-btn-secondary cv-btn-sm" data-sr-action-kether="' + _esc(actualKey) + '" data-sr-action-step="' + stepIndex + '">' + _esc(_itemT('actions.openKether', 'Open Kether editor')) + '</button>' : '') + '</div>';
    }
    return html + '</div>';
  }
  function _actionValueText(value) {
    if (Array.isArray(value) || _isObj(value)) { try { return JSON.stringify(value, null, 2); } catch (e) { return String(value); } }
    return value == null ? '' : String(value);
  }
  function _renderActionStep(step, index) {
    if (!_isObj(step)) return '<article class="sr-action-step"><header><strong>' + _esc(_itemT('actions.stepNumber', 'Action {number}', { number: index + 1 })) + '</strong><button type="button" class="cv-btn cv-btn-danger cv-btn-sm" data-sr-action-step-remove="' + index + '">' + _esc(_itemT('actions.removeStep', 'Remove action')) + '</button></header><p class="sr-action-unsupported">' + _esc(_itemT('actions.invalidStep', 'This saved action is not a map; it is preserved until you remove it.')) + '</p><button type="button" class="cv-btn cv-btn-secondary cv-btn-sm" data-sr-action-step-convert="' + index + '">' + _esc(_itemT('actions.convertStep', 'Convert to editable action')) + '</button></article>';
    var html = '<article class="sr-action-step"><header><strong>' + _esc(_itemT('actions.stepNumber', 'Action {number}', { number: index + 1 })) + '</strong><button type="button" class="cv-btn cv-btn-danger cv-btn-sm" data-sr-action-step-remove="' + index + '">' + _esc(_itemT('actions.removeStep', 'Remove action')) + '</button></header>';
    html += '<label class="sr-field">' + _fieldLabelHtml(_itemT('actions.async', 'Run asynchronously'), 'async', _itemT('actions.asyncHint', 'Use false when the script cancels an event or changes event data.'), 'actions.' + index + '.async') + '<select class="sr-input" data-sr-action-async="' + index + '"><option value=""' + (step.async == null ? ' selected' : '') + '>' + _esc(_itemT('actions.asyncDefault', 'Use Sertraline default')) + '</option><option value="true"' + (step.async === true ? ' selected' : '') + '>true</option><option value="false"' + (step.async === false ? ' selected' : '') + '>false</option></select></label>';
    ACTION_FIELD_DEFS.forEach(function (def) { html += _actionScriptFieldHtml(step, index, def, _actionKey(step, def)); });
    var known = ['async']; ACTION_FIELD_DEFS.forEach(function (def) { known = known.concat(def.aliases); });
    var extraKeys = Object.keys(step).filter(function (key) { return known.indexOf(key) < 0; });
    if (extraKeys.length) html += '<div class="sr-action-extra"><button type="button" class="cv-btn cv-btn-secondary cv-btn-sm" data-sr-action-extra-open="' + index + '">' + _esc(_itemT('actions.editAdditional', 'Edit additional fields')) + ' <span class="sr-count">' + extraKeys.length + '</span></button></div>';
    else html += '<div class="sr-action-extra"><button type="button" class="cv-btn cv-btn-secondary cv-btn-sm" data-sr-action-extra-open="' + index + '">' + _esc(_itemT('actions.editAdditional', 'Edit additional fields')) + '</button></div>';
    return html + '</article>';
  }
  function _openActionExtraEditor(state, stepIndex, parentWin, rerender) {
    if (!ROOT.WindowManager || typeof ROOT.WindowManager.open !== 'function') return;
    var names = Object.keys(state.actions || {}), selected = state.selected, list = selected && Array.isArray(state.actions[selected]) ? state.actions[selected] : null, step = list && list[Number(stepIndex)];
    if (!_isObj(step)) return;
    var known = ['async']; ACTION_FIELD_DEFS.forEach(function (def) { known = known.concat(def.aliases); });
    var source = {}; Object.keys(step).forEach(function (key) { if (known.indexOf(key) < 0) source[key] = step[key]; });
    var rows = _gemRowsFromMap(source);
    var win = ROOT.WindowManager.open({ title: _itemT('actions.additionalTitle', 'Additional action fields'), content: '', width: 820, height: 520, minWidth: 560, minHeight: 340, className: 'sr-action-extra-window' });
    function renderWindow() {
      var html = rows.map(function (row, index) { return '<div class="sr-simple-row sr-action-extra-row"><input class="sr-input sr-simple-key" data-sr-action-extra-key="' + index + '" value="' + _esc(row.key) + '" placeholder="' + _esc(_itemT('nestedKeyPlaceholder', 'Key')) + '"><textarea class="sr-input sr-simple-value" data-sr-action-extra-value="' + index + '" rows="2" placeholder="' + _esc(_itemT('nestedValuePlaceholder', 'Value')) + '">' + _esc(row.text) + '</textarea>' + _gemTypeOptions(row.type) + '<button type="button" class="cv-btn cv-btn-danger cv-btn-sm" data-sr-action-extra-remove="' + index + '">' + _esc(_itemT('removeField', 'Remove')) + '</button></div>'; }).join('');
      win.body.innerHTML = '<div class="sr-nested-editor"><div class="sr-section-meta"><strong>' + _esc(_itemT('actions.additionalTitle', 'Additional action fields')) + ' <code>actions.' + Number(stepIndex) + '</code>' + _hintIcon(_itemT('actions.additionalHint', 'Edit saved action fields that are not part of the standard Sertraline action list.'), 'actions.' + Number(stepIndex) + '.extra') + '</strong></div><div class="sr-simple-rows">' + html + '</div><button type="button" class="cv-btn cv-btn-secondary" data-sr-action-extra-add="1">' + _esc(_itemT('nestedAdd', 'Add value')) + '</button><footer class="sr-actions-footer"><button type="button" class="cv-btn cv-btn-secondary" data-sr-action-extra-cancel="1">' + _esc(_itemT('actions.cancel', 'Cancel')) + '</button><button type="button" class="cv-btn cv-btn-primary" data-sr-action-extra-save="1">' + _esc(_itemT('actions.save', 'Save actions')) + '</button></footer></div>';
    }
    renderWindow();
    win.body.addEventListener('click', function (e) {
      var btn = e.target.closest('[data-sr-action-extra-add],[data-sr-action-extra-remove],[data-sr-action-extra-cancel],[data-sr-action-extra-save]');
      if (!btn) return;
      if (btn.dataset.srActionExtraCancel !== undefined) { win.close(); return; }
      if (btn.dataset.srActionExtraAdd !== undefined) { rows.push({ key: '', type: 'auto', text: '' }); renderWindow(); return; }
      if (btn.dataset.srActionExtraRemove !== undefined) { rows.splice(Number(btn.dataset.srActionExtraRemove), 1); renderWindow(); return; }
      if (btn.dataset.srActionExtraSave !== undefined) {
        var result;
        try { result = _collectTypedRows(rows, known); } catch (error) { _editorError(error); return; }
        Object.keys(step).forEach(function (key) { if (known.indexOf(key) < 0) delete step[key]; });
        Object.keys(result).forEach(function (key) { _put(step, key, result[key]); });
        rerender(); win.close();
      }
    });
    win.body.addEventListener('input', function (e) { var key = e.target.closest('[data-sr-action-extra-key]'), value = e.target.closest('[data-sr-action-extra-value]'); if (key) rows[Number(key.dataset.srActionExtraKey)].key = key.value; if (value) rows[Number(value.dataset.srActionExtraValue)].text = value.value; });
    win.body.addEventListener('change', function (e) { var type = e.target.closest('.sr-simple-type'); if (!type) return; var row = type.closest('.sr-action-extra-row'); if (row) rows[Array.prototype.indexOf.call(row.parentElement.children, row)].type = type.value; });
  }
  function _openNestedMapEditor(container, sectionName, nestedKey) {
    var p = container && container._srParsed, entry = p && _currentEntry(p);
    if (!entry || !ROOT.WindowManager || typeof ROOT.WindowManager.open !== 'function') return;
    var sectionDefined = _isObj(entry[sectionName]), sourceDefined = sectionDefined && Object.prototype.hasOwnProperty.call(entry[sectionName], nestedKey), source = sectionDefined ? entry[sectionName][nestedKey] : undefined, invalidSource = sourceDefined && !_isObj(source);
    var rows = _gemRowsFromMap(source);
    var win = ROOT.WindowManager.open({ title: _itemT('nestedEditorTitle', '{field} editor', { field: _schemaLabel(nestedKey) }), content: '', width: 900, height: 560, minWidth: 620, minHeight: 360, className: 'sr-nested-window' });
    function renderWindow() {
      var rowsHtml = rows.map(function (row, index) {
        return '<div class="sr-simple-row" data-sr-simple-row="' + index + '"><input class="sr-input sr-simple-key" data-sr-simple-key="' + index + '" value="' + _esc(row.key) + '" placeholder="' + _esc(_itemT('nestedKeyPlaceholder', 'Key')) + '"><textarea class="sr-input sr-simple-value" data-sr-simple-value="' + index + '" rows="2" placeholder="' + _esc(_itemT('nestedValuePlaceholder', 'Value')) + '">' + _esc(row.text) + '</textarea><select class="sr-input sr-simple-type" data-sr-simple-type="' + index + '"><option value="auto"' + (row.type === 'auto' ? ' selected' : '') + '>' + _esc(_itemT('nestedTypeAuto', 'Auto')) + '</option><option value="list"' + (row.type === 'list' ? ' selected' : '') + '>' + _esc(_itemT('nestedTypeList', 'List')) + '</option><option value="number"' + (row.type === 'number' ? ' selected' : '') + '>' + _esc(_itemT('nestedTypeNumber', 'Number')) + '</option><option value="string"' + (row.type === 'string' ? ' selected' : '') + '>' + _esc(_itemT('nestedTypeString', 'String')) + '</option><option value="map"' + (row.type === 'map' ? ' selected' : '') + '>' + _esc(_itemT('nestedTypeMap', 'Map')) + '</option></select><button type="button" class="cv-btn cv-btn-danger cv-btn-sm" data-sr-simple-remove="' + index + '">' + _esc(_itemT('removeField', 'Remove')) + '</button></div>';
      }).join('');
      var invalidBanner = invalidSource ? '<div class="cv-error-banner"><strong>' + _esc(_itemT('invalidNestedValue', 'The saved value is not a map.')) + '</strong><p>' + _esc(_itemT('invalidNestedValueHint', 'It is preserved until you add a row or explicitly remove it.')) + '</p><button type="button" class="cv-btn cv-btn-danger cv-btn-sm" data-sr-nested-clear-invalid="1">' + _esc(_itemT('removeInvalidValue', 'Remove invalid value')) + '</button></div>' : '';
      win.body.innerHTML = '<div class="sr-nested-editor"><div class="sr-section-meta"><strong>' + _esc(_schemaLabel(nestedKey)) + ' <code>' + _esc(nestedKey) + '</code>' + _hintIcon(_itemT('nestedEditorHint', 'Edit one value per row. Auto detects numbers, booleans, lists and maps from the input.'), 'nested.' + nestedKey) + '</strong></div>' + invalidBanner + '<div class="sr-simple-rows">' + rowsHtml + '</div><button type="button" class="cv-btn cv-btn-secondary" data-sr-simple-add="1">' + _esc(_itemT('nestedAdd', 'Add value')) + '</button><footer class="sr-actions-footer"><button type="button" class="cv-btn cv-btn-secondary" data-sr-nested-cancel="1">' + _esc(_itemT('actions.cancel', 'Cancel')) + '</button><button type="button" class="cv-btn cv-btn-primary" data-sr-nested-save="1">' + _esc(_itemT('nestedSave', 'Save nested values')) + '</button></footer></div>';
    }
    renderWindow();
    win.body.addEventListener('click', function (e) {
      var btn = e.target.closest('[data-sr-nested-cancel],[data-sr-nested-save],[data-sr-nested-clear-invalid],[data-sr-simple-add],[data-sr-simple-remove]');
      if (!btn) return;
      if (btn.dataset.srNestedCancel !== undefined) { win.close(); return; }
      if (btn.dataset.srNestedClearInvalid !== undefined) { invalidSource = false; rows.length = 0; renderWindow(); return; }
      if (btn.dataset.srSimpleAdd !== undefined) { rows.push({ key: '', type: 'auto', text: '' }); renderWindow(); return; }
      if (btn.dataset.srSimpleRemove !== undefined) { rows.splice(Number(btn.dataset.srSimpleRemove), 1); renderWindow(); return; }
      if (btn.dataset.srNestedSave !== undefined) {
        if (invalidSource && !rows.length) { win.close(); return; }
        var result;
        try { result = _collectTypedRows(rows); } catch (error) { _editorError(error); return; }
        if (!_isObj(entry[sectionName])) entry[sectionName] = {};
        if (Object.keys(result).length || (_isObj(source) && !Object.keys(source).length)) _put(entry[sectionName], nestedKey, result); else delete entry[sectionName][nestedKey];
        _markDirty(container); _render(container); win.close();
      }
    });
    win.body.addEventListener('input', function (e) {
      var keyEl = e.target.closest('[data-sr-simple-key]'), valueEl = e.target.closest('[data-sr-simple-value]');
      if (keyEl) rows[Number(keyEl.dataset.srSimpleKey)].key = keyEl.value;
      if (valueEl) rows[Number(valueEl.dataset.srSimpleValue)].text = valueEl.value;
    });
    win.body.addEventListener('change', function (e) {
      var typeEl = e.target.closest('[data-sr-simple-type]'); if (typeEl) rows[Number(typeEl.dataset.srSimpleType)].type = typeEl.value;
    });
  }
  function _openSimpleEditor(container, sectionName, fieldKey) {
    var p = container && container._srParsed, entry = p && _currentEntry(p);
    if (!entry || !ROOT.WindowManager || typeof ROOT.WindowManager.open !== 'function') return;
    var source = entry[sectionName] && Object.prototype.hasOwnProperty.call(entry[sectionName], fieldKey) ? entry[sectionName][fieldKey] : undefined;
    var expectedList = source === undefined && (fieldKey === 'tags' || _fieldKeyCandidates('keep-context').indexOf(fieldKey) >= 0 || fieldKey === 'effects');
    var isList = Array.isArray(source) || expectedList, isMap = _isObj(source), isScalar = source !== undefined && !isList && !isMap;
    var rows = isList ? (Array.isArray(source) ? source.map(function (value) { return _typedRow(value); }) : []) : (isMap ? _gemRowsFromMap(source) : (isScalar ? [_typedRow(source)] : []));
    var win = ROOT.WindowManager.open({ title: _itemT('simpleEditorTitle', '{field} editor', { field: _schemaLabel(fieldKey) }), content: '', width: 820, height: 520, minWidth: 560, minHeight: 340, className: 'sr-nested-window' });
    function renderWindow() {
      var rowHtml = rows.map(function (row, index) { var valueOnly = isList || isScalar; return '<div class="sr-simple-row' + (valueOnly ? ' sr-simple-list-row' : '') + '">' + (valueOnly ? '<span class="sr-simple-index">' + (index + 1) + '</span>' : '<input class="sr-input sr-simple-key" data-sr-simple-key="' + index + '" value="' + _esc(row.key) + '" placeholder="' + _esc(_itemT('nestedKeyPlaceholder', 'Key')) + '">') + '<textarea class="sr-input sr-simple-value" data-sr-simple-value="' + index + '" rows="2">' + _esc(row.text) + '</textarea><select class="sr-input sr-simple-type" data-sr-simple-type="' + index + '"><option value="auto"' + (row.type === 'auto' ? ' selected' : '') + '>' + _esc(_itemT('nestedTypeAuto', 'Auto')) + '</option><option value="list"' + (row.type === 'list' ? ' selected' : '') + '>' + _esc(_itemT('nestedTypeList', 'List')) + '</option><option value="number"' + (row.type === 'number' ? ' selected' : '') + '>' + _esc(_itemT('nestedTypeNumber', 'Number')) + '</option><option value="string"' + (row.type === 'string' ? ' selected' : '') + '>' + _esc(_itemT('nestedTypeString', 'String')) + '</option><option value="map"' + (row.type === 'map' ? ' selected' : '') + '>' + _esc(_itemT('nestedTypeMap', 'Map')) + '</option></select><button type="button" class="cv-btn cv-btn-danger cv-btn-sm" data-sr-simple-remove="' + index + '">' + _esc(_itemT('removeField', 'Remove')) + '</button></div>'; }).join('');
      win.body.innerHTML = '<div class="sr-nested-editor"><div class="sr-section-meta"><strong>' + _esc(_schemaLabel(fieldKey)) + ' <code>' + _esc(fieldKey) + '</code>' + _hintIcon(_itemT('simpleEditorHint', 'Edit one value per row. Auto detects the value type.'), fieldKey) + '</strong></div><div class="sr-simple-rows">' + rowHtml + '</div><button type="button" class="cv-btn cv-btn-secondary" data-sr-simple-add="1">' + _esc(_itemT('nestedAdd', 'Add value')) + '</button><footer class="sr-actions-footer"><button type="button" class="cv-btn cv-btn-secondary" data-sr-simple-cancel="1">' + _esc(_itemT('actions.cancel', 'Cancel')) + '</button><button type="button" class="cv-btn cv-btn-primary" data-sr-simple-save="1">' + _esc(_itemT('nestedSave', 'Save nested values')) + '</button></footer></div>';
    }
    renderWindow();
    win.body.addEventListener('click', function (e) {
      var btn = e.target.closest('[data-sr-simple-cancel],[data-sr-simple-save],[data-sr-simple-add],[data-sr-simple-remove]');
      if (!btn) return;
      if (btn.dataset.srSimpleCancel !== undefined) { win.close(); return; }
      if (btn.dataset.srSimpleAdd !== undefined) { rows.push({ key: '', type: 'auto', text: '' }); if (isScalar && rows.length > 1) isList = true; renderWindow(); return; }
      if (btn.dataset.srSimpleRemove !== undefined) { rows.splice(Number(btn.dataset.srSimpleRemove), 1); renderWindow(); return; }
      if (btn.dataset.srSimpleSave !== undefined) {
        var result;
        try { result = isList ? rows.map(_typedRowValue) : isScalar ? (rows.length ? _typedRowValue(rows[0]) : undefined) : _collectTypedRows(rows); }
        catch (error) { _editorError(error); return; }
        if (!_isObj(entry[sectionName])) entry[sectionName] = {};
        var preserveEmpty = (Array.isArray(source) || _isObj(source)) && Object.keys(source).length === 0;
        if ((rows.length || preserveEmpty) && result !== undefined) _put(entry[sectionName], fieldKey, result);
        else delete entry[sectionName][fieldKey];
        _markDirty(container); _render(container); win.close();
      }
    });
    win.body.addEventListener('input', function (e) { var keyEl = e.target.closest('[data-sr-simple-key]'), valueEl = e.target.closest('[data-sr-simple-value]'); if (keyEl) rows[Number(keyEl.dataset.srSimpleKey)].key = keyEl.value; if (valueEl) rows[Number(valueEl.dataset.srSimpleValue)].text = valueEl.value; });
    win.body.addEventListener('change', function (e) { var typeEl = e.target.closest('[data-sr-simple-type]'); if (typeEl) rows[Number(typeEl.dataset.srSimpleType)].type = typeEl.value; });
  }
  function _openStructuredEditor(container, sectionName, fieldKey, fieldType) {
    var p = container && container._srParsed, entry = p && _currentEntry(p);
    if (!entry || !ROOT.WindowManager || typeof ROOT.WindowManager.open !== 'function') return;
    var section = entry[sectionName] && _isObj(entry[sectionName]) ? entry[sectionName] : {}, sourceDefined = Object.prototype.hasOwnProperty.call(section, fieldKey), source = sourceDefined ? section[fieldKey] : undefined, invalidSource = sourceDefined && !_isObj(source);
    var options = fieldType === 'enchantments' ? XBUILDER_ENCHANTMENTS.slice() : XBUILDER_ATTRIBUTE_NAMES.slice();
    var operationOptions = ['ADD_NUMBER', 'ADD_SCALAR', 'MULTIPLY_SCALAR_1'];
    var slotOptions = ['HAND', 'MAINHAND', 'OFFHAND', 'OFF_HAND', 'HEAD', 'CHEST', 'LEGS', 'FEET'];
    var rows = _isObj(source) ? Object.keys(source).map(function (key) {
      var value = source[key];
      if (fieldType === 'enchantments') return { key: key, level: value == null ? '' : value, original: _clone(value), changed: {} };
      var amount = _isObj(value) && value.amount != null ? value.amount : (value == null ? 0 : value);
      return { key: key, name: _isObj(value) && value.name ? String(value.name) : '', amount: _isObj(amount) ? JSON.stringify(amount) : String(amount), operation: _isObj(value) && value.operation ? String(value.operation) : 'ADD_NUMBER', slot: _isObj(value) && value.slot ? String(value.slot) : '', original: _clone(value), changed: {} };
    }) : [];
    options.forEach(function (name) { if (rows.some(function (row) { return row.key === name; })) return; });
    var titleKey = fieldType === 'enchantments' ? 'enchantmentsTitle' : 'attributesTitle';
    var hintKey = fieldType === 'enchantments' ? 'enchantmentsHint' : 'attributesHint';
    var win = ROOT.WindowManager.open({ title: _itemT(titleKey, fieldType === 'enchantments' ? 'Enchantments' : 'Attributes'), content: '', width: 820, height: 560, minWidth: 620, minHeight: 360, className: 'sr-structured-window' });
    function optionHtml(list, value, labelPrefix) { return list.map(function (name) { return '<option value="' + _esc(name) + '"' + (String(name) === String(value) ? ' selected' : '') + '>' + _esc(labelPrefix ? _itemT(labelPrefix + name, name) : name) + '</option>'; }).join(''); }
    function renderWindow() {
      var rowHtml = rows.map(function (row, index) {
        if (fieldType === 'enchantments') return '<div class="sr-structured-row sr-enchantment-row"><select class="sr-input" data-sr-structured-key="' + index + '"><option value="">' + _esc(_itemT('choose', 'Select…')) + '</option>' + optionHtml(options.concat(options.indexOf(row.key) < 0 ? [row.key] : []), row.key, 'enchantment.') + '</select><input class="sr-input sr-structured-number" type="text" inputmode="numeric" data-sr-structured-level="' + index + '" value="' + _esc(row.level) + '"><button type="button" class="cv-btn cv-btn-danger cv-btn-sm" data-sr-structured-remove="' + index + '">' + _esc(_itemT('removeField', 'Remove')) + '</button></div>';
        return '<div class="sr-structured-row sr-attribute-row"><select class="sr-input" data-sr-structured-key="' + index + '"><option value="">' + _esc(_itemT('choose', 'Select…')) + '</option>' + optionHtml(options.concat(options.indexOf(row.key) < 0 ? [row.key] : []), row.key, 'attribute.') + '</select><input class="sr-input" type="text" data-sr-structured-name="' + index + '" value="' + _esc(row.name) + '" placeholder="' + _esc(_schemaLabel('name')) + '"><input class="sr-input sr-structured-number" type="text" data-sr-structured-amount="' + index + '" value="' + _esc(row.amount) + '"><select class="sr-input" data-sr-structured-operation="' + index + '">' + optionHtml(operationOptions.concat(operationOptions.indexOf(row.operation) < 0 ? [row.operation] : []), row.operation, 'operation.') + '</select><select class="sr-input" data-sr-structured-slot="' + index + '"><option value="">' + _esc(_itemT('slotOptional', 'Any slot')) + '</option>' + optionHtml(slotOptions.concat(slotOptions.indexOf(row.slot) < 0 && row.slot ? [row.slot] : []), row.slot, 'slot.') + '</select><button type="button" class="cv-btn cv-btn-danger cv-btn-sm" data-sr-structured-remove="' + index + '">' + _esc(_itemT('removeField', 'Remove')) + '</button></div>';
      }).join('');
      var addOptions = optionHtml(options, '', fieldType === 'enchantments' ? 'enchantment.' : 'attribute.');
      var invalidBanner = invalidSource ? '<div class="cv-error-banner"><strong>' + _esc(_itemT('invalidStructuredValue', 'The saved value is not a map.')) + '</strong><p>' + _esc(_itemT('invalidStructuredValueHint', 'It is preserved until you add an entry or explicitly remove it.')) + '</p><button type="button" class="cv-btn cv-btn-danger cv-btn-sm" data-sr-structured-clear-invalid="1">' + _esc(_itemT('removeInvalidValue', 'Remove invalid value')) + '</button></div>' : '';
      win.body.innerHTML = '<div class="sr-nested-editor"><div class="sr-section-meta"><strong>' + _esc(_itemT(titleKey, fieldType === 'enchantments' ? 'Enchantments' : 'Attributes')) + ' <code>' + _esc(fieldKey) + '</code>' + _hintIcon(_itemT(hintKey, 'Edit one entry per row.'), fieldKey) + '</strong></div>' + invalidBanner + '<div class="sr-structured-rows">' + rowHtml + '</div><div class="sr-structured-add"><select class="sr-input" data-sr-structured-new-key><option value="">' + _esc(_itemT('choose', 'Select…')) + '</option>' + addOptions + '</select><button type="button" class="cv-btn cv-btn-secondary" data-sr-structured-add="1">' + _esc(_itemT('structuredAdd', 'Add entry')) + '</button></div><footer class="sr-actions-footer"><button type="button" class="cv-btn cv-btn-secondary" data-sr-structured-cancel="1">' + _esc(_itemT('actions.cancel', 'Cancel')) + '</button><button type="button" class="cv-btn cv-btn-primary" data-sr-structured-save="1">' + _esc(_itemT('structuredSave', 'Save')) + '</button></footer></div>';
    }
    renderWindow();
    win.body.addEventListener('click', function (e) {
      var btn = e.target.closest('[data-sr-structured-cancel],[data-sr-structured-save],[data-sr-structured-add],[data-sr-structured-remove],[data-sr-structured-clear-invalid]');
      if (!btn) return;
      if (btn.dataset.srStructuredCancel !== undefined) { win.close(); return; }
      if (btn.dataset.srStructuredClearInvalid !== undefined) { invalidSource = false; rows.length = 0; renderWindow(); return; }
      if (btn.dataset.srStructuredRemove !== undefined) { rows.splice(Number(btn.dataset.srStructuredRemove), 1); renderWindow(); return; }
      if (btn.dataset.srStructuredAdd !== undefined) {
        var select = win.body.querySelector('[data-sr-structured-new-key]'), key = select && select.value;
        if (!key || rows.some(function (row) { return row.key === key; })) return;
        rows.push(fieldType === 'enchantments' ? { key: key, level: 1 } : { key: key, amount: 0, operation: 'ADD_NUMBER', slot: '' }); renderWindow(); return;
      }
      if (btn.dataset.srStructuredSave !== undefined) {
        if (invalidSource && !rows.length) { win.close(); return; }
        var result = {};
        var duplicate = false;
        rows.forEach(function (row) {
          if (!row.key) { duplicate = true; return; }
          if (Object.prototype.hasOwnProperty.call(result, row.key)) { duplicate = true; return; }
          var changed = row.changed || {}, hasOriginal = Object.prototype.hasOwnProperty.call(row, 'original');
          if (hasOriginal && !Object.keys(changed).length) { _put(result, row.key, _clone(row.original)); return; }
        if (fieldType === 'enchantments') { var levelText = String(row.level == null ? '' : row.level).trim(); _put(result, row.key, /^\d+$/.test(levelText) ? Number(levelText) : (levelText || row.level)); }
          else {
            var rawAmount = String(row.amount == null ? '' : row.amount).trim(), amount = rawAmount === '' ? 0 : (/^-?(?:\d+\.?\d*|\.\d+)$/.test(rawAmount) ? Number(rawAmount) : rawAmount);
            if (rawAmount.charAt(0) === '{' || rawAmount.charAt(0) === '[') { try { amount = JSON.parse(rawAmount); } catch (eAmount) {} }
            var attribute = hasOriginal && _isObj(row.original) ? _clone(row.original) : { amount: amount, operation: row.operation || 'ADD_NUMBER' };
            if (!hasOriginal || changed.amount) attribute.amount = amount;
            if (!hasOriginal || changed.operation) attribute.operation = row.operation || 'ADD_NUMBER';
            ['name', 'slot'].forEach(function (key) { if (!hasOriginal || changed[key]) { if (row[key]) attribute[key] = row[key]; else delete attribute[key]; } });
            _put(result, row.key, attribute);
          }
        });
        if (duplicate) { if (typeof ROOT.updateStatus === 'function') ROOT.updateStatus(_itemT('duplicateStructuredKey', 'Duplicate entries are not allowed.')); return; }
        if (!_isObj(entry[sectionName])) entry[sectionName] = {};
        if (Object.keys(result).length || (_isObj(source) && !Object.keys(source).length)) _put(entry[sectionName], fieldKey, result); else delete entry[sectionName][fieldKey];
        _markDirty(container); _render(container); win.close();
      }
    });
    win.body.addEventListener('change', function (e) {
      var el = e.target;
      if (el.dataset.srStructuredKey !== undefined) rows[Number(el.dataset.srStructuredKey)].key = el.value;
      if (el.dataset.srStructuredName !== undefined) rows[Number(el.dataset.srStructuredName)].name = el.value;
      if (el.dataset.srStructuredOperation !== undefined) rows[Number(el.dataset.srStructuredOperation)].operation = el.value;
      if (el.dataset.srStructuredSlot !== undefined) rows[Number(el.dataset.srStructuredSlot)].slot = el.value;
      ['Name', 'Operation', 'Slot'].forEach(function (key) { var index = el.dataset['srStructured' + key]; if (index !== undefined) { var row = rows[Number(index)]; if (!row.changed) row.changed = {}; row.changed[key.toLowerCase()] = true; } });
    });
    win.body.addEventListener('input', function (e) {
      var el = e.target;
      if (el.dataset.srStructuredLevel !== undefined) rows[Number(el.dataset.srStructuredLevel)].level = el.value;
      if (el.dataset.srStructuredAmount !== undefined) rows[Number(el.dataset.srStructuredAmount)].amount = el.value;
      ['Level', 'Amount'].forEach(function (key) { var index = el.dataset['srStructured' + key]; if (index !== undefined) { var row = rows[Number(index)]; if (!row.changed) row.changed = {}; row.changed[key.toLowerCase()] = true; } });
    });
  }
  function _renderActionsWindow(state) {
    var names = Object.keys(state.actions), selected = state.selected;
    if (names.indexOf(selected) < 0) selected = state.selected = names[0] || '';
    var nav = names.map(function (name, index) { var list = state.actions[name], count = Array.isArray(list) ? list.length : 0; return '<button type="button" class="sr-action-trigger' + (name === selected ? ' active' : '') + '" data-sr-action-trigger="' + index + '"><span>' + _esc(name) + '</span><small>' + _esc(_itemT('actions.actionCount', '{count} actions', { count: count })) + '</small></button>'; }).join('');
    var triggerIndex = names.indexOf(selected), invalidTrigger = selected && !Array.isArray(state.actions[selected]), actions = Array.isArray(state.actions[selected]) ? state.actions[selected] : [];
    var detail = selected ? '<div class="sr-action-trigger-head"><label class="sr-field"><span class="sr-label">' + _esc(_itemT('actions.triggerName', 'Event trigger')) + _hintIcon(_itemT('actions.triggerHint', 'The event name that starts this action list.'), 'actions.trigger') + '</span><input class="sr-input" data-sr-action-trigger-name="' + triggerIndex + '" value="' + _esc(selected) + '"></label><button type="button" class="cv-btn cv-btn-danger cv-btn-sm" data-sr-action-trigger-remove="' + triggerIndex + '">' + _esc(_itemT('actions.removeTrigger', 'Remove trigger')) + '</button></div>' : '<div class="sr-empty">' + _esc(_itemT('actions.noTrigger', 'Add an event trigger to begin.')) + '</div>';
    if (selected && invalidTrigger) detail += '<div class="cv-error-banner"><strong>' + _esc(_itemT('actions.invalidTrigger', 'This trigger value is not an action list.')) + '</strong><p>' + _esc(_itemT('actions.invalidTriggerHint', 'Convert it to an editable action list before adding steps.')) + '</p><button type="button" class="cv-btn cv-btn-secondary cv-btn-sm" data-sr-action-trigger-convert="' + triggerIndex + '">' + _esc(_itemT('actions.convertTrigger', 'Convert to action list')) + '</button></div>';
    if (selected && !invalidTrigger) detail += actions.map(_renderActionStep).join('') + '<button type="button" class="cv-btn cv-btn-secondary" data-sr-action-step-add="1">' + _esc(_itemT('actions.addStep', 'Add action')) + '</button>';
    return '<div class="sr-actions-layout"><aside class="sr-actions-nav">' + (nav || '<div class="sr-empty">' + _esc(_itemT('actions.noTrigger', 'Add an event trigger to begin.')) + '</div>') + '<div class="sr-action-trigger-add"><input class="sr-input" data-sr-action-trigger-new placeholder="' + _esc(_itemT('actions.triggerPlaceholder', 'Example: onAttack')) + '"><button type="button" class="cv-btn cv-btn-secondary cv-btn-sm" data-sr-action-trigger-add="1">' + _esc(_itemT('actions.addTrigger', 'Add trigger')) + '</button></div></aside><main class="sr-actions-detail">' + detail + '</main></div><footer class="sr-actions-footer"><button type="button" class="cv-btn cv-btn-secondary" data-sr-actions-cancel="1">' + _esc(_itemT('actions.cancel', 'Cancel')) + '</button><button type="button" class="cv-btn cv-btn-primary" data-sr-actions-save="1">' + _esc(_itemT('actions.save', 'Save actions')) + '</button></footer>';
  }
  function _openActionsEditor(container, sectionName, fieldKey) {
    var p = container && container._srParsed, entry = p && _currentEntry(p);
    if (!entry || !ROOT.WindowManager || typeof ROOT.WindowManager.open !== 'function') return;
    sectionName = sectionName || 'sertraline';
    fieldKey = fieldKey || 'actions';
    var section = _isObj(entry[sectionName]) ? entry[sectionName] : {}, initial = section[fieldKey], invalidInitial = Object.prototype.hasOwnProperty.call(section, fieldKey) && !_isObj(initial);
    var state = { actions: _isObj(initial) ? _clone(initial) : {}, selected: '' }, removeInvalid = false;
    state.selected = Object.keys(state.actions)[0] || '';
    var win = ROOT.WindowManager.open({ title: _itemT('actions.title', 'Sertraline action editor'), content: '', width: 900, height: 720, minWidth: 640, minHeight: 420, className: 'sr-actions-window' });
    function renderWindow() { var banner = invalidInitial ? '<div class="cv-error-banner"><strong>' + _esc(_itemT('invalidActionsValue', 'The saved actions value is not a map.')) + '</strong><p>' + _esc(_itemT('invalidActionsValueHint', 'It is preserved until you add a trigger or explicitly remove it.')) + '</p><button type="button" class="cv-btn cv-btn-danger cv-btn-sm" data-sr-actions-clear-invalid="1">' + _esc(_itemT('removeInvalidValue', 'Remove invalid value')) + '</button></div>' : ''; win.body.innerHTML = banner + _renderActionsWindow(state); }
    function selectedActions() { return Array.isArray(state.actions[state.selected]) ? state.actions[state.selected] : null; }
    function getStep(index) { var list = selectedActions(); return list && list[Number(index)]; }
    function addTrigger() { var input = win.body.querySelector('[data-sr-action-trigger-new]'), name = input && input.value.trim(); if (!name || Object.prototype.hasOwnProperty.call(state.actions, name)) return; state.actions[name] = []; state.selected = name; renderWindow(); }
    renderWindow();
    win.body.addEventListener('click', function (e) {
      var btn = e.target.closest('button'); if (!btn) return;
      if (btn.dataset.srActionTrigger !== undefined) { var triggers = Object.keys(state.actions); state.selected = triggers[Number(btn.dataset.srActionTrigger)] || ''; renderWindow(); return; }
      if (btn.dataset.srActionTriggerAdd !== undefined) { addTrigger(); return; }
      if (btn.dataset.srActionsClearInvalid !== undefined) { invalidInitial = false; removeInvalid = true; state.actions = {}; state.selected = ''; renderWindow(); return; }
      if (btn.dataset.srActionTriggerRemove !== undefined) { var oldTrigger = Object.keys(state.actions)[Number(btn.dataset.srActionTriggerRemove)]; if (oldTrigger != null) delete state.actions[oldTrigger]; state.selected = Object.keys(state.actions)[0] || ''; renderWindow(); return; }
      if (btn.dataset.srActionTriggerConvert !== undefined) { var convertTrigger = Object.keys(state.actions)[Number(btn.dataset.srActionTriggerConvert)]; if (convertTrigger != null) state.actions[convertTrigger] = []; state.selected = convertTrigger || state.selected; renderWindow(); return; }
      if (btn.dataset.srActionStepAdd !== undefined) { var targetActions = selectedActions(); if (targetActions) targetActions.push({}); else if (state.selected) state.actions[state.selected] = [{}]; renderWindow(); return; }
      if (btn.dataset.srActionStepConvert !== undefined) { var convertRows = selectedActions(), convertIndex = Number(btn.dataset.srActionStepConvert); if (convertRows && convertIndex >= 0 && convertIndex < convertRows.length) convertRows[convertIndex] = {}; renderWindow(); return; }
      if (btn.dataset.srActionStepRemove !== undefined) { var rows = selectedActions(), si = Number(btn.dataset.srActionStepRemove); if (rows && si >= 0 && si < rows.length) rows.splice(si, 1); renderWindow(); return; }
      if (btn.dataset.srActionExtraOpen !== undefined) { _openActionExtraEditor(state, Number(btn.dataset.srActionExtraOpen), win, renderWindow); return; }
      if (btn.dataset.srActionFieldAdd !== undefined) { var step = getStep(btn.dataset.srActionFieldAdd), select = win.body.querySelector('[data-sr-action-field-select="' + btn.dataset.srActionFieldAdd + '"]'), field = ACTION_FIELD_DEFS.find(function (def) { return def.key === (select && select.value); }); if (step && _isObj(step) && field) step[field.key] = field.kind === 'list' ? [] : ''; renderWindow(); return; }
      if (btn.dataset.srActionFieldRemove !== undefined) { var removeStep = getStep(btn.dataset.srActionStep), def = ACTION_FIELD_DEFS.find(function (item) { return item.aliases.indexOf(btn.dataset.srActionFieldRemove) >= 0; }); if (removeStep && def) { var key = _actionKey(removeStep, def); if (key) delete removeStep[key]; } renderWindow(); return; }
      if (btn.dataset.srActionListAdd !== undefined) { var listStep = getStep(btn.dataset.srActionStep), listKey = btn.dataset.srActionListAdd; if (listStep && _isObj(listStep) && Array.isArray(listStep[listKey])) listStep[listKey].push(''); renderWindow(); return; }
      if (btn.dataset.srActionListRemove !== undefined) { var listOwner = getStep(btn.dataset.srActionStep), listName = btn.dataset.srActionListRemove, listIndex = Number(btn.dataset.srActionValueIndex); if (listOwner && Array.isArray(listOwner[listName])) listOwner[listName].splice(listIndex, 1); renderWindow(); return; }
      if (btn.dataset.srActionKether !== undefined) {
        var ketherStep = getStep(btn.dataset.srActionStep), ketherKey = btn.dataset.srActionKether, ketherIndex = btn.dataset.srActionValueIndex, ketherValue = ketherStep && ketherStep[ketherKey], initialCode = Array.isArray(ketherValue) ? ketherValue[Number(ketherIndex)] : ketherValue;
        if (ROOT.KetherEditor && typeof ROOT.KetherEditor.open === 'function') ROOT.KetherEditor.open(String(initialCode || ''), function (code) { var target = getStep(btn.dataset.srActionStep); if (!target) return; if (Array.isArray(target[ketherKey])) target[ketherKey][Number(ketherIndex)] = code; else target[ketherKey] = ketherIndex != null ? [code] : code; renderWindow(); });
        return;
      }
      if (btn.dataset.srActionsCancel !== undefined) { win.close(); return; }
      if (btn.dataset.srActionsSave !== undefined) {
        if ((invalidInitial || initial === undefined) && !removeInvalid && !Object.keys(state.actions).length) { win.close(); return; }
        if (!_isObj(entry[sectionName])) entry[sectionName] = {};
        if (removeInvalid && !Object.keys(state.actions).length) delete entry[sectionName][fieldKey];
        else entry[sectionName][fieldKey] = state.actions;
        _markDirty(container); _render(container); win.close(); return;
      }
    });
    win.body.addEventListener('input', function (e) {
      var el = e.target.closest('[data-sr-action-value]'); if (!el) return;
      var step = getStep(el.dataset.srActionStep), key = el.dataset.srActionValue;
      if (!step || !_isObj(step)) return;
      var index = el.dataset.srActionValueIndex;
      var def = ACTION_FIELD_DEFS.find(function (item) { return item.key === key || item.aliases.indexOf(key) >= 0; });
      if (index != null && def && def.kind === 'list') { if (!Array.isArray(step[key])) step[key] = []; step[key][Number(index)] = el.value; }
      else step[key] = el.value;
    });
    win.body.addEventListener('change', function (e) {
      var el = e.target;
      if (el.matches('[data-sr-action-async]')) { var step = getStep(el.dataset.srActionAsync); if (step && _isObj(step)) { if (el.value === '') delete step.async; else step.async = el.value === 'true'; } return; }
      if (el.matches('[data-sr-action-trigger-name]')) {
        var oldName = Object.keys(state.actions)[Number(el.dataset.srActionTriggerName)], newName = el.value.trim();
        if (!newName || oldName == null || (newName !== oldName && Object.prototype.hasOwnProperty.call(state.actions, newName))) { renderWindow(); return; }
        if (newName !== oldName) { var renamed = {}; Object.keys(state.actions).forEach(function (name) { renamed[name === oldName ? newName : name] = state.actions[name]; }); state.actions = renamed; state.selected = newName; renderWindow(); }
      }
    });
  }
  function _bind(container) {
    if (container._srBound) return; container._srBound = true;
    container.addEventListener('click', function (e) {
      var sectionTab = e.target.closest('[data-sr-section-tab]');
      if (sectionTab) { container._srParsed.itemSectionIndex = Number(sectionTab.dataset.srSectionTab || 0); _sound('select'); _render(container); return; }
      var nav = e.target.closest('[data-sr-entry]');
      if (nav) { container._srParsed.entryIndex = Number(nav.dataset.srEntry); _sound('select'); _render(container); return; }
      var actionsBtn = e.target.closest('[data-sr-open-actions]');
      if (actionsBtn) { _openActionsEditor(container, actionsBtn.dataset.srActionsSection, actionsBtn.dataset.srActionsKey); return; }
      var gemBtn = e.target.closest('[data-sr-open-gem]');
      if (gemBtn) { _openGemEditor(container); return; }
      var gemSlotsBtn = e.target.closest('[data-sr-open-gem-slots]');
      if (gemSlotsBtn) { _openGemSlotsEditor(container, gemSlotsBtn.dataset.srGemSlotsKey); return; }
      var nestedBtn = e.target.closest('[data-sr-open-nested]');
      if (nestedBtn) { _openNestedMapEditor(container, nestedBtn.dataset.srOpenNested, nestedBtn.dataset.srNestedKey); return; }
      var simpleBtn = e.target.closest('[data-sr-open-simple]');
      if (simpleBtn) { _openSimpleEditor(container, simpleBtn.dataset.srSimpleSection, simpleBtn.dataset.srSimpleKey); return; }
      var flagsBtn = e.target.closest('[data-sr-open-flags]');
      if (flagsBtn) { _openFlagsEditor(container, flagsBtn.dataset.srOpenFlags, flagsBtn.dataset.srFlagsKey); return; }
      var structuredBtn = e.target.closest('[data-sr-open-structured]');
      if (structuredBtn) { _openStructuredEditor(container, structuredBtn.dataset.srStructuredSection, structuredBtn.dataset.srStructuredKey, structuredBtn.dataset.srStructuredType); return; }
      var btn = e.target.closest('[data-sr-action],[data-action="ce-diag-open"],[data-sr-entry-remove],[data-sr-entry-convert],[data-sr-remove],[data-sr-object-add],[data-sr-list-add],[data-sr-set-null],[data-sr-init],[data-sr-schema-add],[data-sr-schema-list-add],[data-sr-schema-map-add-button],[data-sr-schema-remove],[data-sr-component-remove],[data-sr-component-null],[data-sr-component-restore]'); if (!btn) return;
      var p = container._srParsed, ids = Object.keys(p.data || {}), id = ids[p.entryIndex], entry = _currentEntry(p), action = btn.dataset.srAction;
      if (btn.dataset.action === 'ce-diag-open') { try { if (typeof ROOT.runCECSourceDiagnostics === 'function') ROOT.runCECSourceDiagnostics(); document.dispatchEvent(new CustomEvent('ce-diagnostics-open', { detail: { file: container._srFilePath, issues: container._ceIssues || [] } })); } catch (eDiag) {} return; }
      if (action === 'sync') {
        try { if (syncToSource(p)) _sound('save'); }
        catch (err) { if (typeof ROOT.showErrorDialog === 'function') ROOT.showErrorDialog(_t('sertraline.syncFailed', 'Sertraline 同步失败'), err.message || String(err)); }
        return;
      }
      if (action === 'add') { var idEl = container.querySelector('#sr-new-id'), newId = idEl && idEl.value.trim(); if (!newId || Object.prototype.hasOwnProperty.call(p.data, newId)) return; _put(p.data, newId, _newEntry(p.category, newId)); p.entryIndex = Object.keys(p.data).indexOf(newId); _markDirty(container); _render(container); return; }
      if (btn.dataset.srEntryRemove) { if (!p.entryMode || id == null) return; delete p.data[id]; p.entryIndex = Math.max(0, Math.min(p.entryIndex, Object.keys(p.data).length - 1)); _markDirty(container); _render(container); return; }
      if (btn.dataset.srEntryConvert) { if (!p.entryMode || id == null || _isObj(p.data[id])) return; _put(p.data, id, {}); _markDirty(container); _render(container); return; }
      if (!entry) return;
      if (btn.dataset.srInit) {
        var initPath = _pathParts(btn.dataset.srInit), initType = btn.dataset.srInitType || 'object';
        _set(entry, initPath, initType === 'list' ? [] : initType === 'text' ? '' : {}); _markDirty(container); _render(container); return;
      }
      if (btn.dataset.srSchemaAdd) { var schemaDesc = {}; try { schemaDesc = JSON.parse(btn.dataset.srSchemaDesc || '{}'); } catch (e0) {} _set(entry, _pathParts(btn.dataset.srSchemaAdd), _schemaDefault(schemaDesc)); _markDirty(container); _render(container); return; }
      if (btn.dataset.srSchemaListAdd) {
        var listPath = _pathParts(btn.dataset.srSchemaListAdd), list = _get(entry, listPath), itemDesc = {};
        try { itemDesc = JSON.parse(btn.dataset.srSchemaDesc || '{}'); } catch (e1) {}
        if (!Array.isArray(list)) { list = []; _set(entry, listPath, list); }
        var typeSelect = itemDesc.kind === 'any' && btn.parentElement && btn.parentElement.querySelector(':scope > [data-sr-schema-list-type]');
        list.push(typeSelect ? _newValue(typeSelect.value, listPath, list) : _schemaDefault(itemDesc));
        _markDirty(container); _render(container); return;
      }
      if (btn.dataset.srSchemaMapAddButton) {
        var mapWrap = btn.closest('[data-sr-schema-map-add]'), mapPath = _pathParts(mapWrap && mapWrap.dataset.srSchemaMapAdd), mapKeyEl = mapWrap && mapWrap.querySelector('.sr-map-new-key, .sr-map-new-key-select'), mapKey = mapKeyEl && String(mapKeyEl.value || '').trim(), mapDesc = {};
        if (!mapKey || !mapWrap) return;
        try { mapDesc = JSON.parse((mapWrap && mapWrap.dataset.srSchemaDesc) || '{}'); } catch (e2) {}
        var mapObj = _get(entry, mapPath);
        if (mapObj === undefined) { mapObj = {}; _set(entry, mapPath, mapObj); }
        if (!_isObj(mapObj) || Object.prototype.hasOwnProperty.call(mapObj, mapKey)) return;
        var valueType = mapDesc.kind === 'any' && mapWrap.querySelector('[data-sr-map-type]');
        _put(mapObj, mapKey, valueType ? _newValue(valueType.value, mapPath.concat(mapKey), []) : _schemaDefault(mapDesc)); _markDirty(container); _render(container); return;
      }
      if (btn.dataset.srSchemaRemove) { _remove(entry, _pathParts(btn.dataset.srSchemaRemove)); _markDirty(container); _render(container); return; }
      if (btn.dataset.srComponentRemove) { var removeSection = btn.dataset.srComponentRemove, removeKey = btn.dataset.srComponentKey; if (entry[removeSection]) delete entry[removeSection][removeKey]; _markDirty(container); _render(container); return; }
      if (btn.dataset.srComponentNull) { var nullSection = btn.dataset.srComponentNull, nullKey = btn.dataset.srComponentKey; if (!_isObj(entry[nullSection])) entry[nullSection] = {}; entry[nullSection][nullKey] = null; _markDirty(container); _render(container); return; }
      if (btn.dataset.srComponentRestore) { var restoreSection = btn.dataset.srComponentRestore, restoreKey = btn.dataset.srComponentKey, componentDesc = {}; try { componentDesc = JSON.parse(btn.dataset.srComponentDesc || '{}'); } catch (e3) {} entry[restoreSection][restoreKey] = _schemaDefault(componentDesc); _markDirty(container); _render(container); return; }
      if (btn.dataset.srSetNull) { _set(entry, _pathParts(btn.dataset.srSetNull), null); _markDirty(container); _render(container); return; }
      if (btn.dataset.srRemove) { _remove(entry, _pathParts(btn.dataset.srRemove)); _markDirty(container); _render(container); return; }
      if (btn.dataset.srObjectAdd) { var obj = _get(entry, _pathParts(btn.dataset.srObjectAdd)); var box = btn.parentElement; var keyInput = box && box.querySelector('.sr-add-key'); var typeInput = box && box.querySelector('[data-sr-object-type]'); var key = keyInput && keyInput.value.trim(); if (!key || !_isObj(obj) || obj[key] !== undefined) return; obj[key] = _newValue(typeInput && typeInput.value, _pathParts(btn.dataset.srObjectAdd).concat(key), []); _markDirty(container); _render(container); return; }
      if (btn.dataset.srListAdd) { var list = _get(entry, _pathParts(btn.dataset.srListAdd)); var listType = btn.parentElement && btn.parentElement.querySelector('[data-sr-list-type]'); if (!Array.isArray(list)) return; list.push(_newValue(listType && listType.value, _pathParts(btn.dataset.srListAdd), list)); _markDirty(container); _render(container); return; }
    });
    container.addEventListener('input', function (e) { var el = e.target.closest('[data-sr-path]'); if (el) _applyScalar(container, el); });
    container.addEventListener('input', function (e) {
      var search = e.target.closest('.ce-entry-search-input');
      if (!search) return;
      var term = String(search.value || '').trim().toLowerCase();
      container.querySelectorAll('.ce-form-body .sr-schema-property, .ce-form-body .sr-field, .ce-form-body .sr-schema-block, .ce-form-body .sr-schema-object, .ce-form-body .sr-schema-list, .ce-form-body .sr-schema-map, .ce-form-body .sr-flags-editor, .ce-form-body .sr-special-field').forEach(function (node) {
        var hit = !term || String(node.textContent || '').toLowerCase().indexOf(term) >= 0;
        node.classList.toggle('ce-entry-search-hidden', !hit);
      });
    });
    container.addEventListener('change', function (e) {
      var target = e.target;
      if (target && (target.id === 'ce-autosync' || target.id === 'sr-autosync')) { ROOT.__keAutoSync = !!target.checked; return; }
      var p = container._srParsed, entry = _currentEntry(p);
      if (target && target.dataset.srFlagValue) {
        var flagPath = _pathParts(target.dataset.srFlagsPath), owner = _get(entry, flagPath.slice(0, -1));
        if (!_isObj(owner)) { _set(entry, flagPath, []); owner = _get(entry, flagPath.slice(0, -1)); }
        var current = owner[flagPath[flagPath.length - 1]], flags = Array.isArray(current) ? current.map(String) : (typeof current === 'string' ? current.split(/[\s,]+/).filter(Boolean) : []), flag = String(target.dataset.srFlagValue);
        if (flagPath[0] === 'item-source') {
          flags = typeof current === 'string' ? [current] : flags;
          flags = flags.length ? flags.map(_sourceName) : ['main-hand', 'off-hand'];
        }
        flags = flags.filter(function (item, index) { return item && flags.indexOf(item) === index; });
        if (target.checked) { if (flags.indexOf(flag) < 0) flags.push(flag); }
        else flags = flags.filter(function (item) { return item !== flag; });
        if (flags.length) owner[flagPath[flagPath.length - 1]] = flags; else delete owner[flagPath[flagPath.length - 1]];
        _markDirty(container); _render(container); return;
      }
      if (target && target.dataset.srGemClick && target.dataset.srPath) { _applyScalar(container, target); return; }
      if (target && target.dataset.srComponentAdd) { var compKey = target.value, section = target.dataset.srComponentAdd, comp = MINECRAFT_COMPONENTS[compKey]; if (!compKey || !comp) return; if (!_isObj(entry[section])) entry[section] = {}; entry[section][compKey] = _schemaDefault(comp.descriptor); _markDirty(container); _render(container); return; }
      var union = target && target.closest('[data-sr-union-path]');
      if (union) {
        var unionDesc = {};
        try { unionDesc = JSON.parse(union.dataset.srUnionDesc || '{}'); } catch (e0) {}
        var option = unionDesc.options && unionDesc.options[Number(union.value)];
        if (option) {
          var unionPath = _pathParts(union.dataset.srUnionPath), previous = _get(entry, unionPath), next = _schemaDefault(option);
          if (unionDesc.config && option.kind === 'list' && previous !== undefined && !Array.isArray(previous)) {
            next = unionPath.join('.') === 'sertraline.tags' && typeof previous === 'string'
              ? previous.split(',').map(function (tag) { return tag.trim(); }).filter(Boolean) : [previous];
          } else if (unionDesc.config && option.kind === 'text' && Array.isArray(previous) && previous.every(function (line) { return typeof line === 'string'; })) {
            next = previous.join(unionPath.join('.') === 'sertraline.tags' ? ', ' : '\n');
          }
          _set(entry, unionPath, next);
          _markDirty(container); _render(container);
        }
        return;
      }
      var mapKey = target && target.closest('[data-sr-map-key], [data-sr-map-key-select]');
      if (mapKey) { var keyPath = _pathParts(mapKey.dataset.srMapKey || mapKey.dataset.srMapKeySelect), oldKey = mapKey.dataset.srMapOldKey, newKey = String(mapKey.value || '').trim(), keyMap = _get(entry, keyPath); if (!newKey || !oldKey || !_isObj(keyMap) || Object.prototype.hasOwnProperty.call(keyMap, newKey)) { _render(container); return; } if (newKey !== oldKey) { _put(keyMap, newKey, keyMap[oldKey]); delete keyMap[oldKey]; _markDirty(container); _render(container); } return; }
      var el = target && target.closest('[data-sr-path]'); if (el) {
        _applyScalar(container, el);
        if (el.dataset.srKind === 'select' && (p.category === 'recipes' || p.category === 'lore-formats')) _render(container);
      }
    });
  }
  function _extension(filePath) { var p = String(filePath || '').toLowerCase(); var dot = p.lastIndexOf('.'); return dot >= 0 ? p.slice(dot) : ''; }
  function supportsFile(filePath) { return STRUCTURED_EXTENSIONS.indexOf(_extension(filePath)) >= 0; }
  function parse(content, filePath) {
    if (!YAML) throw new Error('js-yaml 未加载');
    var ext = _extension(filePath), raw = String(content || '').replace(/^\uFEFF/, ''), loaded;
    if (ext === '.json') loaded = raw.trim() ? JSON.parse(raw) : {};
    else if (ext === '.toml' || ext === '.tml') loaded = _tomlParse(raw);
    else loaded = YAML.load(raw);
    // js-yaml returns null for a comment-only or explicit-null document.
    var data = loaded == null ? {} : loaded;
    if (!_isObj(data)) throw new Error('Sertraline 配置根节点必须是对象/map，不能是数组或标量值');
    var category = _category(filePath, data);
    return { data: data, category: category, entryMode: _entryMode(category, data), filePath: filePath || '', format: ext === '.json' ? 'json' : ((ext === '.toml' || ext === '.tml') ? 'toml' : 'yaml'), entryIndex: 0, _visualDirty: false, _interpreter: SR_TYPE };
  }
  function _validationNumber(value, integer) {
    if (typeof value === 'boolean' || value === null || value === undefined || (typeof value === 'string' && value.trim() === '')) return null;
    var n = typeof value === 'number' ? value : Number(String(value).trim());
    if (!isFinite(n) || (integer && Math.floor(n) !== n)) return null;
    return n;
  }
  function _validateIngredient(value, path, errors) {
    if (typeof value === 'string') {
      var text = value.trim(), parts = text ? text.split(/\s+/) : [];
      if (!parts.length) { errors.push(path + '：ingredient 不能为空'); return; }
      if (parts.length > 2 || (parts.length === 2 && (_validationNumber(parts[1], true) === null || _validationNumber(parts[1], true) < 1))) errors.push(path + '：ingredient 数量必须是大于等于 1 的整数');
      return;
    }
    if (!_isObj(value)) { errors.push(path + '：ingredient 必须是字符串或对象'); return; }
    if (Object.prototype.hasOwnProperty.call(value, 'options')) {
      if (!Array.isArray(value.options) || !value.options.length) errors.push(path + '.options：必须包含至少一个选项');
      else value.options.forEach(function (item, index) { _validateIngredient(item, path + '.options[' + index + ']', errors); });
      return;
    }
    var key = Object.prototype.hasOwnProperty.call(value, 'itemId') ? 'itemId' : (Object.prototype.hasOwnProperty.call(value, 'tagId') ? 'tagId' : null);
    if (!key || typeof value[key] !== 'string' || !value[key].trim()) errors.push(path + '：必须包含非空 itemId、tagId 或 options');
    if (value.amount !== undefined) { var amount = _validationNumber(value.amount, true); if (amount === null || amount < 1) errors.push(path + '.amount：必须是大于等于 1 的整数'); }
  }
  function _validateRecipeResult(result, path, errors) {
    if (!_isObj(result)) { errors.push(path + '：必须是对象'); return; }
    if (typeof result.id !== 'string' || !result.id.trim()) errors.push(path + '.id：不能为空');
    var count = result.count === undefined ? 1 : _validationNumber(result.count, true);
    if (count === null || count < 1) errors.push(path + '.count：必须是大于等于 1 的整数');
  }
  function _validateRecipe(recipe, id, errors) {
    var path = '配方 ' + id;
    if (!_isObj(recipe)) { errors.push(path + '：必须是对象'); return; }
    var type = String(recipe.type == null ? '' : recipe.type).toUpperCase();
    var types = ENUMS.type;
    if (types.indexOf(type) < 0) { errors.push(path + '.type：必须是有效的配方类型'); return; }
    var provider = String(recipe.provider == null ? 'SIMPLE' : recipe.provider).toUpperCase();
    if (ENUMS.provider.indexOf(provider) < 0) errors.push(path + '.provider：必须是 SIMPLE 或 COMPLEX');
    if (recipe.result === undefined) errors.push(path + '.result：缺少结果');
    else _validateRecipeResult(recipe.result, path + '.result', errors);
    if (type === 'CRAFTING') {
      var format = String(recipe.format == null ? 'SHAPED' : recipe.format).toUpperCase();
      // loadRecipeFiles.kt treats an unknown format as the default SHAPED mode.
      if (ENUMS.format.indexOf(format) < 0) format = 'SHAPED';
      if (format === 'SHAPED') {
        if (!Array.isArray(recipe.pattern) || !recipe.pattern.length || recipe.pattern.length > 3 || recipe.pattern.some(function (row) { return typeof row !== 'string'; })) errors.push(path + '.pattern：必须是 1-3 行字符串列表');
        else if (recipe.pattern.some(function (row) { return row.length < 1 || row.length > 3; })) errors.push(path + '.pattern：每行长度必须是 1-3 个字符');
        if (!_isObj(recipe.ingredients)) errors.push(path + '.ingredients：缺少对象');
        else Object.keys(recipe.ingredients).forEach(function (key) { if (key.length !== 1) errors.push(path + '.ingredients：键名必须是单个字符：' + key); else _validateIngredient(recipe.ingredients[key], path + '.ingredients.' + key, errors); });
      } else {
        var shapelessIngredients = Array.isArray(recipe.ingredients) ? recipe.ingredients : (recipe.ingredients === undefined ? [] : [recipe.ingredients]);
        if (!shapelessIngredients.length) errors.push(path + '.ingredients：无序配方至少需要一个 ingredient');
        else shapelessIngredients.forEach(function (item, index) { _validateIngredient(item, path + '.ingredients[' + index + ']', errors); });
      }
    } else if (type === 'FURNACE' || type === 'BLASTING' || type === 'SMOKING' || type === 'CAMPFIRE' || type === 'STONECUTTING') {
      if (recipe.ingredient === undefined) errors.push(path + '.ingredient：缺少 ingredient');
      else _validateIngredient(recipe.ingredient, path + '.ingredient', errors);
      if (type !== 'STONECUTTING') {
        if (recipe.experience !== undefined) { var exp = _validationNumber(recipe.experience, false); if (exp === null || exp < 0) errors.push(path + '.experience：必须是非负有限数字'); }
        var timeKey = recipe.cookingTime !== undefined ? 'cookingTime' : 'time';
        if (recipe[timeKey] !== undefined) { var time = _validationNumber(recipe[timeKey], true); if (time === null || time < 0) errors.push(path + '.' + timeKey + '：必须是非负整数'); }
      }
    } else if (type === 'SMITHING_TRANSFORM' || type === 'SMITHING_TRIM') {
      ['template', 'base', 'addition'].forEach(function (key) { if (recipe[key] === undefined) errors.push(path + '.' + key + '：缺少 ingredient'); else _validateIngredient(recipe[key], path + '.' + key, errors); });
    }
  }
  function _validateRecipeOptions(recipe, path, errors) {
    if (recipe['input-options'] === undefined) return;
    var options = recipe['input-options'];
    if (!_isObj(options)) { errors.push(path + '.input-options：必须是对象'); return; }
    if (options['data-filter'] !== undefined && (!Array.isArray(options['data-filter']) || options['data-filter'].some(function (x) { return typeof x !== 'string'; }))) errors.push(path + '.input-options.data-filter：必须是字符串列表');
    if (options.components !== undefined) {
      if (!_isObj(options.components)) errors.push(path + '.input-options.components：必须是对象');
      else {
        var mode = String(options.components.mode == null ? 'REMOVE' : options.components.mode).toUpperCase();
        if (['REMOVE', 'KEEP'].indexOf(mode) < 0) errors.push(path + '.input-options.components.mode：必须是 REMOVE 或 KEEP');
        if (options.components.elements !== undefined && (!Array.isArray(options.components.elements) || options.components.elements.some(function (x) { return typeof x !== 'string'; }))) errors.push(path + '.input-options.components.elements：必须是字符串列表');
      }
    }
  }
  function _validateRecipeFunction(value, path, errors) {
    if (typeof value === 'string') { if (!value.trim()) errors.push(path + '：脚本不能为空'); return; }
    if (!_isObj(value)) { errors.push(path + '：必须是字符串、对象或列表'); return; }
    var type = String(value.type == null ? '' : value.type).toLowerCase();
    if (['kether', 'javascript', 'js', 'command'].indexOf(type) < 0) { errors.push(path + '.type：必须是 kether、javascript/js 或 command'); return; }
    if (type === 'kether') {
      if (typeof value.kether !== 'string' || !value.kether.trim()) errors.push(path + '.kether：不能为空');
    } else if (type === 'command') {
      if (typeof value.command !== 'string' || !value.command.trim()) errors.push(path + '.command：不能为空');
    } else if (!((typeof value.script === 'string' && value.script.trim()) || (typeof value.javascript === 'string' && value.javascript.trim()))) {
      errors.push(path + '.script：不能为空');
    }
  }
  function _normalizeGemModifyValidationPath(path) {
    var raw = String(path || '').trim();
    if (raw.indexOf(':') >= 0) return raw;
    var dot = raw.indexOf('.');
    return dot > 0 ? raw.slice(0, dot) + ':' + raw.slice(dot + 1) : raw;
  }
  function _validateGemModifyData(value, path, errors, prefix) {
    if (!_isObj(value)) { errors.push(path + '：必须是对象/map'); return; }
    Object.keys(value).forEach(function (key) {
      var full = prefix ? prefix + '.' + key : key, child = value[key];
      if (_isObj(child)) { _validateGemModifyData(child, path + '.' + key, errors, full); return; }
      var normalized = _normalizeGemModifyValidationPath(full), match = normalized.match(/^([a-z0-9][a-z0-9_-]*):(.+)$/i);
      if (!match || !match[2].trim() || ['sertraline', 'xbuilder', 'minecraft'].indexOf(match[1].toLowerCase()) < 0) { errors.push(path + '.' + key + '：必须使用 sertraline、xbuilder 或 minecraft 命名空间路径'); return; }
      if (typeof child !== 'string') return;
      var raw = child.trim(), opMatch = raw.match(/^([^:]+)(?::(.*))?$/), op = opMatch && opMatch[1].toLowerCase().replace(/-/g, '_'), payload = opMatch && opMatch[2];
      if (/^[+-](?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?$/i.test(raw)) return;
      if (['remove', 'list_remove_all', 'list_clear', 'map_clear'].indexOf(op) >= 0) return;
      if (['set', 'add', 'list_add', 'list_add_last', 'list_remove', 'list_remove_value', 'map_set', 'map_remove'].indexOf(op) < 0) return;
      if (op === 'add' && (!/^[+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?$/i.test(String(payload == null ? '' : payload).trim()) || !Number.isFinite(Number(payload)))) errors.push(path + '.' + key + '：add 必须使用数字');
      if (op === 'list_remove' && !/^-?\d+$/.test(String(payload == null ? '' : payload).trim())) errors.push(path + '.' + key + '：list_remove 必须使用数字索引');
      if (op === 'map_set' && (!payload || payload.indexOf('=') <= 0)) errors.push(path + '.' + key + '：map_set 必须使用 key=value');
      if (['list_add', 'list_add_last', 'list_remove_value', 'map_remove'].indexOf(op) >= 0 && !String(payload == null ? '' : payload).trim()) errors.push(path + '.' + key + '：操作参数不能为空');
    });
  }
  function _validateSchemaValue(value, desc, path, errors) {
    desc = desc || { kind: 'any' };
    var kind = desc.kind || 'any';
    if (value === null) return; // null is the explicit component removal marker.
    if (kind === 'any') return;
    if (kind === 'union') {
      var accepted = false;
      (desc.options || []).some(function (option) {
        var local = [];
        _validateSchemaValue(value, option, path, local);
        if (!local.length) { accepted = true; return true; }
        return false;
      });
      if (!accepted) errors.push(path + '：值类型或格式不符合可选 schema');
      return;
    }
    if (kind === 'marker') return;
    if (kind === 'text' || kind === 'color') {
      if (typeof value !== 'string') errors.push(path + '：必须是字符串');
      return;
    }
    if (kind === 'boolean') {
      if (typeof value !== 'boolean') errors.push(path + '：必须是布尔值');
      return;
    }
    if (kind === 'number') {
      var number = _validationNumber(value, /^(int|long|byte|short)$/.test(desc.numberType || ''));
      if (number === null) { errors.push(path + '：必须是数字'); return; }
      if (desc.min != null && number < Number(desc.min)) errors.push(path + '：不能小于 ' + desc.min);
      if (desc.max != null && number > Number(desc.max)) errors.push(path + '：不能大于 ' + desc.max);
      return;
    }
    if (kind === 'enum') {
      if (typeof value !== 'string' || (desc.options || []).indexOf(value) < 0) errors.push(path + '：不是有效选项');
      return;
    }
    if (kind === 'list') {
      if (!Array.isArray(value)) { errors.push(path + '：必须是列表'); return; }
      if (desc.fixedLength != null && value.length !== Number(desc.fixedLength)) errors.push(path + '：必须包含 ' + desc.fixedLength + ' 项');
      value.forEach(function (item, index) { _validateSchemaValue(item, desc.item || { kind: 'any' }, path + '[' + index + ']', errors); });
      return;
    }
    if (kind === 'map' || kind === 'object') {
      if (!_isObj(value)) { errors.push(path + '：必须是对象/map'); return; }
      if (kind === 'map') {
        Object.keys(value).forEach(function (key) { _validateSchemaValue(value[key], desc.value || { kind: 'any' }, path + '.' + key, errors); });
        return;
      }
      var fields = desc.fields || [], known = {};
      fields.forEach(function (field) {
        if (field.key === '*') return;
        known[field.key] = 1;
        if (field.required && value[field.key] === undefined) errors.push(path + '.' + field.key + '：缺少必填字段');
        if (value[field.key] !== undefined) _validateSchemaValue(value[field.key], field.descriptor, path + '.' + field.key, errors);
      });
      var wildcard = fields.find(function (field) { return field.key === '*'; });
      if (wildcard) Object.keys(value).forEach(function (key) { if (!known[key]) _validateSchemaValue(value[key], wildcard.descriptor, path + '.' + key, errors); });
    }
  }
  function _validateMinecraftSections(item, path, errors) {
    ['minecraft', 'visual'].forEach(function (section) {
      var data = item && item[section];
      if (!_isObj(data)) return;
      Object.keys(data).forEach(function (rawKey) {
        if (section === 'visual' && ['material', 'auto_name', 'auto_lore', 'auto_custom_model_data', 'auto_model'].indexOf(rawKey) >= 0) return;
        var canonical = _resolveMinecraftComponentName(rawKey), component = MINECRAFT_COMPONENTS[canonical];
        if (!component || data[rawKey] === null) return;
        _validateSchemaValue(data[rawKey], component.descriptor, path + '.' + section + '.' + rawKey, errors);
      });
    });
  }
  function _validateItemDocument(data, errors) {
    Object.keys(data || {}).forEach(function (id) {
      var item = data[id], path = '物品 ' + id;
      if (!_isObj(item)) { errors.push(path + '：必须是对象/map'); return; }
      ITEM_ORDER.forEach(function (section) {
        if (item[section] === undefined) return;
        if (!_isObj(item[section]) && section !== 'chotenatb_complex') errors.push(path + '.' + section + '：必须是对象/map');
        if (section === 'chotenatb_complex' && !Array.isArray(item[section])) errors.push(path + '.chotenatb_complex：必须是列表');
      });
      if (item['attribute-modifiers'] !== undefined) {
        if (!Array.isArray(item['attribute-modifiers'])) errors.push(path + '.attribute-modifiers：必须是列表');
        else item['attribute-modifiers'].forEach(function (mod, i) {
          var mp = path + '.attribute-modifiers[' + i + ']';
          if (!_isObj(mod)) { errors.push(mp + '：必须是对象'); return; }
          ['id', 'type', 'amount', 'operation', 'slot'].forEach(function (key) { if (mod[key] === undefined || (typeof mod[key] === 'string' && String(mod[key]).trim() === '')) errors.push(mp + '.' + key + '：不能为空'); });
          if (mod.amount !== undefined) {
            var amountValid = _validationNumber(mod.amount, false) !== null || (typeof mod.amount === 'string' && mod.amount.trim() !== '');
            if (_isObj(mod.amount)) amountValid = (typeof mod.amount.type === 'string' || typeof mod.amount.engine === 'string') && ((typeof mod.amount.expression === 'string' && mod.amount.expression.trim() !== '') || (typeof mod.amount.script === 'string' && mod.amount.script.trim() !== ''));
            if (!amountValid) errors.push(mp + '.amount：必须是数字、表达式字符串或表达式对象');
          }
          if (mod.conditions !== undefined && !(typeof mod.conditions === 'string' || (Array.isArray(mod.conditions) && mod.conditions.every(function (x) { return typeof x === 'string' || _isObj(x); })))) errors.push(mp + '.conditions：必须是字符串、对象或列表');
          if (mod.condition !== undefined && !(typeof mod.condition === 'string' || _isObj(mod.condition))) errors.push(mp + '.condition：必须是字符串或对象');
          if (mod.update_interval !== undefined) { var interval = _validationNumber(mod.update_interval, true); if (interval === null || interval < 1) errors.push(mp + '.update_interval：必须是大于等于 1 的整数'); }
        });
      }
      var xb = item.xbuilder;
      if (_isObj(xb)) {
        if (xb.material !== undefined && typeof xb.material !== 'string') errors.push(path + '.xbuilder.material：必须是字符串');
        if (xb.name !== undefined && typeof xb.name !== 'string') errors.push(path + '.xbuilder.name：必须是字符串');
        if (xb.lore !== undefined && !(typeof xb.lore === 'string' || (Array.isArray(xb.lore) && xb.lore.every(function (x) { return typeof x === 'string'; })))) errors.push(path + '.xbuilder.lore：必须是字符串或字符串列表');
        ITEM_SECTION_FIELDS.xbuilder.forEach(function (spec) {
          if (!spec.descriptor) return;
          var actualKey = _fieldKeyCandidates(spec.key).find(function (candidate) { return Object.prototype.hasOwnProperty.call(xb, candidate); });
          if (actualKey) _validateSchemaValue(xb[actualKey], spec.descriptor, path + '.xbuilder.' + actualKey, errors);
        });
      }
      _validateMinecraftSections(item, path, errors);
      var common = item.common;
      if (_isObj(common)) Object.keys(common).forEach(function (key) { if (/^disable-/.test(key) && typeof common[key] !== 'boolean') errors.push(path + '.common.' + key + '：必须是布尔值'); });
      var sr = item.sertraline;
      if (_isObj(sr)) {
        ['level', 'tier', 'type'].forEach(function (key) {
          if (sr[key] != null && typeof sr[key] !== 'string' && typeof sr[key] !== 'number') errors.push(path + '.sertraline.' + key + '：ID 必须是字符串或数字');
        });
        ['context', 'dynamics'].forEach(function (key) {
          if (sr[key] != null && !_isObj(sr[key])) errors.push(path + '.sertraline.' + key + '：必须是对象/map');
        });
        if (sr.gem !== undefined) {
          if (!_isObj(sr.gem)) errors.push(path + '.sertraline.gem：必须是对象/map');
          else {
            if (!Object.prototype.hasOwnProperty.call(sr.gem, 'color') || sr.gem.color === null || sr.gem.color === undefined || (typeof sr.gem.color === 'object' && !Array.isArray(sr.gem.color))) errors.push(path + '.sertraline.gem.color：必须填写颜色值');
            if (sr.gem.meta !== undefined && !_isObj(sr.gem.meta)) errors.push(path + '.sertraline.gem.meta：必须是对象/map');
            if (sr.gem['modify-data'] !== undefined) _validateGemModifyData(sr.gem['modify-data'], path + '.sertraline.gem.modify-data', errors, '');
            ['click', 'click-socket'].forEach(function (key) { if (sr.gem[key] !== undefined && !((typeof sr.gem[key] === 'boolean') || typeof sr.gem[key] === 'number' || typeof sr.gem[key] === 'string')) errors.push(path + '.sertraline.gem.' + key + '：必须是布尔值或兼容的字符串'); });
          }
        }
        var gemSlotsValue = sr['gem-slots'] !== undefined ? sr['gem-slots'] : sr.gemSlots;
        if (gemSlotsValue !== undefined) {
          if (!_isObj(gemSlotsValue)) errors.push(path + '.sertraline.gem-slots：必须是对象/map');
          else Object.keys(gemSlotsValue).forEach(function (slotId) {
            var slot = gemSlotsValue[slotId], sp = path + '.sertraline.gem-slots.' + slotId;
            if (!slotId || /[.\[\]\/\\]/.test(slotId)) errors.push(sp + '：插槽 ID 不能为空且不能包含 . [ ] / \\');
            if (!_isObj(slot)) { errors.push(sp + '：必须是对象/map'); return; }
            ['name', 'desc', 'gem-color'].forEach(function (key) { if (slot[key] !== undefined && typeof slot[key] !== 'string') errors.push(sp + '.' + key + '：必须是字符串'); });
            if (typeof slot['gem-color'] === 'string' && slot['gem-color'].trim()) { try { new RegExp(slot['gem-color']); } catch (regexError) { errors.push(sp + '.gem-color：必须是有效的正则表达式'); } }
            ['click', 'click-socket'].forEach(function (key) { if (slot[key] !== undefined && !((typeof slot[key] === 'boolean') || typeof slot[key] === 'number' || typeof slot[key] === 'string')) errors.push(sp + '.' + key + '：必须是布尔值或兼容的字符串'); });
          });
        }
      }
    });
  }
  function _validateTierLevelType(data, category, errors) {
    Object.keys(data || {}).forEach(function (id) {
      var value = data[id], path = (category === 'tiers' ? '品质 ' : category === 'levels' ? '等级 ' : '类型 ') + id;
      if (!_isObj(value)) { errors.push(path + '：必须是对象'); return; }
      if (value.name !== undefined && typeof value.name !== 'string') errors.push(path + '.name：必须是字符串');
      if (value.description !== undefined && typeof value.description !== 'string') errors.push(path + '.description：必须是字符串');
      if ((category === 'tiers' || category === 'levels') && value.weight !== undefined && (typeof value.weight !== 'number' || !Number.isFinite(value.weight))) errors.push(path + '.weight：必须是数字');
      if ((category === 'tiers' || category === 'levels') && value.color !== undefined && typeof value.color !== 'string') errors.push(path + '.color：必须是字符串');
      if (category === 'types' && value.parent !== undefined && typeof value.parent !== 'string') errors.push(path + '.parent：必须是字符串');
      if (value.extra !== undefined && !_isObj(value.extra)) errors.push(path + '.extra：必须是对象/map');
      if (category !== 'levels' && value.meta !== undefined && !_isObj(value.meta)) errors.push(path + '.meta：必须是对象/map');
    });
  }
  function _validateAttributeExpression(value, path, errors) {
    if (typeof value === 'string' || (typeof value === 'number' && Number.isFinite(value))) return true;
    if (!_isObj(value)) { errors.push(path + '：表达式必须是字符串、数字或对象'); return false; }
    var engine = String(value.engine == null ? (value.type == null ? 'graaljs' : value.type) : value.engine).toLowerCase();
    if (['graaljs', 'gjs', 'js', 'javascript', 'nashorn', 'script'].indexOf(engine) < 0) errors.push(path + '.engine：不是支持的脚本引擎');
    if (value.expression === undefined && value.script === undefined && value.name === undefined) errors.push(path + '：缺少 expression 或 script');
    return true;
  }
  function _validateAttributeBase(value, path, errors) {
    if (typeof value === 'number' && Number.isFinite(value)) return;
    if (typeof value === 'string') return;
    if (!_isObj(value)) { errors.push(path + '：必须是数字、表达式字符串或对象'); return; }
    var type = String(value.type == null ? 'constant' : value.type);
    if (['constant', 'vanilla', 'by_entity_type', 'expression', 'js', 'javascript', 'graaljs', 'gjs', 'nashorn', 'script'].indexOf(type) < 0) { errors.push(path + '.type：不是支持的 base 类型'); return; }
    if (value.fallback != null && !Number.isFinite(value.fallback)) errors.push(path + '.fallback：必须是有限数字');
    if ((type === 'constant' || value.fallback == null) && value.value != null && !Number.isFinite(value.value)) errors.push(path + '.value：必须是有限数字');
    if (value.transform != null) _validateAttributeExpression(value.transform, path + '.transform', errors);
    if (type === 'vanilla' || type === 'by_entity_type') {
      if (typeof value.attribute !== 'string' || !value.attribute.trim()) errors.push(path + '.attribute：必须填写原版属性名');
    }
    if (type === 'expression') {
      if (value.expression === undefined) errors.push(path + '.expression：不能为空');
      else _validateAttributeExpression(value.expression, path + '.expression', errors);
    }
    if (['js', 'javascript', 'graaljs', 'gjs', 'nashorn', 'script'].indexOf(type) >= 0) _validateAttributeExpression(value, path, errors);
    if (value.update_interval !== undefined && (_validationNumber(value.update_interval, true) === null || Number(value.update_interval) < 1)) errors.push(path + '.update_interval：必须是大于等于 1 的整数');
  }
  function _validateAttributeEntry(value, path, errors) {
    if (!_isObj(value)) { errors.push(path + '：必须是对象'); return; }
    if (value.derived != null) _validateAttributeExpression(value.derived, path + '.derived', errors);
    if (value.derived == null) {
      if (value.base != null) _validateAttributeBase(value.base, path + '.base', errors);
      else if (value.default != null) _validateAttributeBase(value.default, path + '.default', errors);
    }
    ['min', 'max'].forEach(function (key) { if (_get(value.constraint, [key]) == null && value[key] != null && !Number.isFinite(value[key])) errors.push(path + '.' + key + '：必须是有限数字'); });
    if (value.constraint != null) {
      if (!_isObj(value.constraint)) errors.push(path + '.constraint：必须是对象/map');
      else ['min', 'max'].forEach(function (key) { if (value.constraint[key] != null && !Number.isFinite(value.constraint[key])) errors.push(path + '.constraint.' + key + '：必须是有限数字'); });
    }
    if (value.entities != null && (!Array.isArray(value.entities) || value.entities.some(function (item) { return typeof item !== 'string'; }))) errors.push(path + '.entities：必须是字符串列表');
    if (value.derived == null && value.operations !== undefined) {
      if (!Array.isArray(value.operations)) errors.push(path + '.operations：必须是列表');
      else { var operations = value.operations.map(function (item) { return String(item).trim().toLowerCase().indexOf(':') >= 0 ? String(item).trim().toLowerCase() : 'minecraft:' + String(item).trim().toLowerCase(); }); if (operations.some(function (item) { return !item.slice(item.indexOf(':') + 1); }) || new Set(operations).size !== operations.length) errors.push(path + '.operations：必须是非重复运算列表'); }
    }
    if (value.derived == null && value.sync != null) {
      if (!Array.isArray(value.sync)) errors.push(path + '.sync：必须是列表');
      else value.sync.forEach(function (item, index) {
        var sp = path + '.sync[' + index + ']';
        if (!_isObj(item)) { errors.push(sp + '：必须是对象'); return; }
        if (typeof item.target !== 'string' || !item.target.trim()) errors.push(sp + '.target：不能为空');
        var op = String(item.operation || '').trim().toLowerCase();
        if (!op) errors.push(sp + '.operation：不能为空');
        else if (syncOperations.indexOf(op.indexOf(':') < 0 ? 'minecraft:' + op : op) < 0) errors.push(sp + '.operation：只支持 add_value、add_multiplied_base 或 add_multiplied_total');
        if (item.value == null || (_isObj(item.value) && ['delta', 'ratio'].indexOf(item.value.type) >= 0)) return;
        _validateAttributeExpression(item.value, sp + '.value', errors);
      });
    }
  }
  function _validateAttributeDocument(data, errors) {
    function checkMap(map, prefix) { if (!_isObj(map)) { errors.push(prefix + '：必须是对象/map'); return; } Object.keys(map).forEach(function (id) { _validateAttributeEntry(map[id], prefix + '.' + id, errors); }); }
    if (data.attributes !== undefined) checkMap(data.attributes, 'attributes');
    if (data.attribute_operations !== undefined) {
      if (!_isObj(data.attribute_operations)) errors.push('attribute_operations：必须是对象/map');
      else Object.keys(data.attribute_operations).forEach(function (id) { var op = data.attribute_operations[id], path = 'attribute_operations.' + id; if (!_isObj(op)) errors.push(path + '：必须是对象'); else if (op.expression === undefined) errors.push(path + '.expression：不能为空'); else _validateAttributeExpression(op.expression, path + '.expression', errors); });
    }
    if (data.attributes === undefined) Object.keys(data).forEach(function (key) {
      if (key !== 'attribute_operations') _validateAttributeEntry(data[key], 'attribute.' + key, errors);
    });
  }
  function _validateCustomEvent(value, id, errors) {
    var path = '自定义事件 ' + id;
    if (!_isObj(value)) { errors.push(path + '：必须是对象'); return; }
    var bind = value.class !== undefined ? value.class : value.listen;
    if (typeof bind !== 'string' || !bind.trim()) errors.push(path + '.class：必须填写事件类名');
    if (value.priority !== undefined && ['LOWEST', 'LOW', 'NORMAL', 'HIGH', 'HIGHEST', 'MONITOR'].indexOf(String(value.priority).toUpperCase()) < 0) errors.push(path + '.priority：不是有效的 Bukkit EventPriority');
    if (value['item-source'] !== undefined && !(typeof value['item-source'] === 'string' || (Array.isArray(value['item-source']) && value['item-source'].every(function (x) { return typeof x === 'string'; })))) errors.push(path + '.item-source：必须是字符串或字符串列表');
    if (value['item-source'] != null && !_isObj(value['custom-source'])) [].concat(value['item-source']).forEach(function (source) {
      if (typeof source === 'string' && CUSTOM_EVENT_SOURCES.indexOf(_sourceName(source)) < 0) errors.push(path + '.item-source：未知来源 ' + source + '，多个来源请使用列表');
    });
    if (_isObj(value['custom-source'])) {
      var source = value['custom-source'];
      ['player', source.bItem == null ? 'item' : 'bItem'].forEach(function (key) {
        if (source[key] != null && !/^event[.].+/.test(String(source[key]).trim())) errors.push(path + '.custom-source.' + key + '：必须填写 event. 开头的字段路径');
      });
    }
    if (value['accept-cancelled'] !== undefined && typeof value['accept-cancelled'] !== 'boolean') errors.push(path + '.accept-cancelled：必须是布尔值');
    if (value['custom-source'] !== undefined && !_isObj(value['custom-source'])) errors.push(path + '.custom-source：必须是对象/map');
  }
  function _validateCommonEntry(value, id, category, errors) {
    var path = category + ' ' + id;
    if (!_isObj(value)) { errors.push(path + '：必须是对象'); return; }
    if (category === 'scripts') {
      var type = String(value.type == null ? 'graaljs' : value.type).toLowerCase();
      if (['graaljs', 'javascript', 'js', 'gjs', 'kether', 'fluxon', 'fx', 'jexl'].indexOf(type) < 0) errors.push(path + '.type：必须是 graaljs、javascript/js/gjs、kether、fluxon/fx 或 jexl');
      if (typeof value.script !== 'string' || !value.script.trim()) errors.push(path + '.script：不能为空');
    } else if (category === 'custom-events') {
      _validateCustomEvent(value, id, errors);
    } else if (category === 'global-listeners') {
      var bind = value.bind !== undefined ? value.bind : (value.class !== undefined ? value.class : value.listen);
      if (typeof bind !== 'string' || !bind.trim()) errors.push(path + '.bind：不能为空');
      if (value.eval !== undefined && !_isObj(value.eval)) errors.push(path + '.eval：必须是对象/map');
      if (value.priority !== undefined && ['LOWEST', 'LOW', 'NORMAL', 'HIGH', 'HIGHEST', 'MONITOR'].indexOf(String(value.priority).toUpperCase()) < 0) errors.push(path + '.priority：不是有效的 Bukkit EventPriority');
      if (value['accept-cancelled'] !== undefined && typeof value['accept-cancelled'] !== 'boolean') errors.push(path + '.accept-cancelled：必须是布尔值');
      if (value.async !== undefined && typeof value.async !== 'boolean') errors.push(path + '.async：必须是布尔值');
      if (value.throttle !== undefined && (_validationNumber(value.throttle, true) === null || Number(value.throttle) < 0)) errors.push(path + '.throttle：必须是非负整数');
    } else if (category === 'crafting-stations') {
      if (!_isObj(value.display)) errors.push(path + '.display：缺少对象');
      else {
        if (typeof value.display.key !== 'string' || !value.display.key) errors.push(path + '.display.key：不能为空');
        if (value.display.layout !== undefined && (!Array.isArray(value.display.layout) || value.display.layout.some(function (x) { return typeof x !== 'string'; }))) errors.push(path + '.display.layout：必须是字符串列表');
        if (_isObj(value.display.elements)) Object.keys(value.display.elements).forEach(function (elementId) { var element = value.display.elements[elementId], ep = path + '.display.elements.' + elementId; if (!_isObj(element)) errors.push(ep + '：必须是对象'); else { if (typeof element.material !== 'string' || !element.material) errors.push(ep + '.material：不能为空'); if (typeof element.name !== 'string' || !element.name) errors.push(ep + '.name：不能为空'); } });
      }
      if (_isObj(value.recipes)) Object.keys(value.recipes).forEach(function (key) {
        var recipe = value.recipes[key], rp = path + '.recipes.' + key;
        if (!_isObj(recipe)) { errors.push(rp + '：必须是对象'); return; }
        function checkItem(item, itemPath) {
          if (!_isObj(item) || item.item == null || !String(item.item).trim()) errors.push(itemPath + '.item：不能为空');
        }
        if (recipe.display != null) checkItem(recipe.display, rp + '.display');
        ['inputs', 'outputs'].forEach(function (side) {
          if (recipe[side] == null) return;
          if (!Array.isArray(recipe[side])) { errors.push(rp + '.' + side + '：必须是列表'); return; }
          recipe[side].forEach(function (item, i) { checkItem(item, rp + '.' + side + '[' + i + ']'); });
        });
      });
    } else if (category === 'lore-formats') {
      if (value.mode !== 'switch' && value.elements !== undefined && (!Array.isArray(value.elements) || value.elements.some(function (x) { return typeof x !== 'string' && !_isObj(x); }))) errors.push(path + '.elements：每项必须是字符串或对象');
      if (value.mode === 'switch') { if (!Array.isArray(value.when) || !value.when.length) errors.push(path + '.when：switch 模式至少需要一个条件'); else value.when.forEach(function (x, i) { if (!_isObj(x) || typeof x.then !== 'string' || !x.then) errors.push(path + '.when[' + i + ']：必须是包含 then 的对象'); }); }
    } else if (category === 'templates') {
      if (!Object.keys(value).length) errors.push(path + '：模板不能为空');
      if (value['$template'] !== undefined) {
        var use = _isObj(value['$template']) ? value['$template'].use : value['$template'];
        if (typeof use !== 'string' || !use.trim()) errors.push(path + '.$template.use：不能为空');
      }
    }
  }
  function validateDocument(parsed) {
    var data = parsed && Object.prototype.hasOwnProperty.call(parsed, 'data') ? parsed.data : parsed;
    if (!_isObj(data)) return ['Sertraline 配置根节点必须是对象/map'];
    var category = parsed && parsed.category ? parsed.category : _category('', data);
    var errors = [];
    if (category === 'workspace') _validateItemDocument(data, errors);
    if (category === 'tiers' || category === 'levels' || category === 'types') _validateTierLevelType(data, category, errors);
    if (category === 'attributes') _validateAttributeDocument(data, errors);
    if (category === 'recipes' || (category === 'generic' && _looksLikeSertralineRecipeDocument(data))) Object.keys(data).forEach(function (id) {
      _validateRecipe(data[id], id, errors);
      var recipe = data[id];
      if (!_isObj(recipe)) return;
      _validateRecipeOptions(recipe, '配方 ' + id, errors);
      if (recipe.result && recipe.result.function !== undefined) {
        var functions = Array.isArray(recipe.result.function) ? recipe.result.function : [recipe.result.function];
        functions.forEach(function (fn, index) { _validateRecipeFunction(fn, '配方 ' + id + '.result.function[' + index + ']', errors); });
      }
      if (recipe.format !== undefined && String(recipe.format).toUpperCase() !== 'SHAPED' && String(recipe.format).toUpperCase() !== 'SHAPELESS') {
        // The plugin intentionally falls back to SHAPED when format is invalid.
        // Keep the editor behavior identical so a save does not reject a file
        // that the runtime would load.
      }
      var type = String(recipe.type || '').toUpperCase();
      var effectiveFormat = String(recipe.format || 'SHAPED').toUpperCase();
      if (['SHAPED', 'SHAPELESS'].indexOf(effectiveFormat) < 0) effectiveFormat = 'SHAPED';
      if (type === 'CRAFTING' && effectiveFormat === 'SHAPED' && Array.isArray(recipe.pattern) && _isObj(recipe.ingredients)) {
        var defined = Object.keys(recipe.ingredients);
        recipe.pattern.forEach(function (row, rowIndex) {
          if (typeof row !== 'string') return;
          for (var i = 0; i < row.length; i++) if (!/\s/.test(row.charAt(i)) && defined.indexOf(row.charAt(i)) < 0) errors.push('配方 ' + id + '.pattern[' + rowIndex + ']：字符 ' + row.charAt(i) + ' 未在 ingredients 中定义');
        });
      }
    });
    if (ENTRY_CATEGORIES.indexOf(category) >= 0 && category !== 'recipes' && category !== 'workspace' && category !== 'tiers' && category !== 'levels' && category !== 'types' && category !== 'attributes' && category !== 'settings') Object.keys(data).forEach(function (id) { _validateCommonEntry(data[id], id, category, errors); });
    return errors;
  }
  function generateDocument(parsed) {
    var data = parsed && Object.prototype.hasOwnProperty.call(parsed, 'data') ? parsed.data : {};
    if (!_isObj(data)) throw new Error('Sertraline 配置根节点必须是对象/map');
    var validation = validateDocument(parsed);
    if (validation.length) throw new Error('Sertraline 配置校验失败：\n' + validation.join('\n'));
    if (parsed && parsed.format === 'json') return JSON.stringify(data, null, 2) + '\n';
    if (parsed && parsed.format === 'toml') return _tomlStringify(data);
    if (!YAML) throw new Error('js-yaml 未加载');
    return YAML.dump(data, { noRefs: true, lineWidth: -1, sortKeys: false, noCompatMode: true });
  }
  function generateYAML(parsed) { return generateDocument(parsed); }
  function syncToSource(parsed, options) {
    if (!parsed) return false;
    options = options || {};
    try {
      var source = generateDocument(parsed);
      if (ROOT.codeMirrorEditor) { ROOT.codeMirrorEditor.setValue(source); if (typeof ROOT.updateStatus === 'function') ROOT.updateStatus(_t('sertraline.syncedToSource', 'Sertraline 已同步到源码')); }
      parsed._visualDirty = false;
      return true;
    } catch (e) {
      parsed._lastValidationError = e;
      if (!options.auto && typeof ROOT.updateStatus === 'function') ROOT.updateStatus(e.message || String(e));
      if (options.auto) return false;
      throw e;
    }
  }
  function render(filePath, content, container) { if (!container) return null; var parsed = parse(content, filePath); parsed._interpreter = SR_TYPE; container._srParsed = parsed; container._ceParsed = parsed; container._srFilePath = filePath; container._ceFilePath = filePath; container._srRenderFn = function () { _render(container); }; container._ceRenderFn = container._srRenderFn; _bind(container); _render(container); return parsed; }
  function _rememberSertralineRoot(root) {
    if (!root) return;
    var list = ROOT.__sertralineProjectRoots || (ROOT.__sertralineProjectRoots = []), normalized = String(root).replace(/\\/g, '/').replace(/\/+$/, '').toLowerCase();
    if (!list.some(function (item) { return String(item).replace(/\\/g, '/').replace(/\/+$/, '').toLowerCase() === normalized; })) list.push(root);
  }
  function _pathLooksSertralineResource(filePath) {
    var p = String(filePath || '').replace(/\\/g, '/').toLowerCase(), parts = p.split('/').filter(function (x) { return x; }), file = parts[parts.length - 1] || '';
    if (SR_ROOT_FILES.test(file)) return p.indexOf('/common-files/src/main/resources/') >= 0 || _isUnderConfirmedRoot(filePath);
    var at = -1;
    for (var i = 0; i + 2 < parts.length; i++) if (parts[i] === 'src' && parts[i + 1] === 'main' && parts[i + 2] === 'resources') { at = i + 3; break; }
    if (at >= 0) {
      // A folder named `workspace` or `scripts` is common in unrelated
      // projects. Only the canonical Sertraline common-files tree or a root
      // already confirmed by project detection may claim a resource path.
      if (p.indexOf('/common-files/src/main/resources/') >= 0) return SR_DATA_DIRS.indexOf(parts[at]) >= 0 || (parts[at] === 'internal' && parts[at + 1] === 'mapping');
      return _isUnderConfirmedRoot(filePath);
    }
    return _isUnderConfirmedRoot(filePath);
  }
  function detectFileType(content, filePath) {
    // A confirmed Sertraline resource path owns the file. Stale interpreter
    // overrides must not route it to CraftEngine/Chemdah and break auto detection.
    if (_pathLooksSertralineResource(filePath)) return SR_TYPE;
    var override = null; try { if (ROOT.ChemdahInterpreter && ROOT.ChemdahInterpreter.getTypeOverride) override = ROOT.ChemdahInterpreter.getTypeOverride(filePath); } catch (e) {}
    if (override) return override;
    // Standalone item documents remain discoverable for users who open one
    // file directly. Other categories are intentionally path-owned because
    // they live in dedicated Sertraline folders and generic content guesses
    // caused unrelated plugin configs to be misclassified.
    var doc = _loadDocument(String(content || ''), filePath);
    return _looksLikeSertralineItemDocument(doc) ? SR_TYPE : 'unknown';
  }
  // The source checkout is often opened at the repository root, while a data
  // project may be opened directly at common-files/src/main/resources. Walk
  // upward so both layouts are detected automatically.
  async function _readDirectoryNames(path) {
    if (!ROOT.tauriAPI || !ROOT.tauriAPI.readdir) return null;
    try { var r = await ROOT.tauriAPI.readdir(path); if (!r || !r.success) return null; return (r.files || []).map(function (x) { return String(x.name || '').toLowerCase(); }); } catch (e) { return null; }
  }
  function _isSertralineSourceNames(names) { return names && names.indexOf('project') >= 0 && (names.indexOf('build.gradle.kts') >= 0 || names.indexOf('build.gradle') >= 0) && names.indexOf('config') >= 0 && names.indexOf('plugin') >= 0; }
  function _isSertralineDataNames(names) {
    if (!names) return false;
    var hasConfig = names.some(function (n) { return /^(?:config|manager|experimental|custom-events)\.(?:ya?ml|json|toml|tml|conf)$/.test(n); });
    return names.indexOf('workspace') >= 0 && hasConfig;
  }
  async function resolveProjectRoot(filePath) {
    if (!filePath) return { found: false };
    var raw = String(filePath).replace(/\\/g, '/'), dir = raw.split('/'); dir.pop();
    var dataCandidate = null;
    for (var i = 0; i < 16 && dir.length; i++) {
      var candidate = dir.join('/'), names = await _readDirectoryNames(candidate);
      if (names) {
        if (_isSertralineSourceNames(names)) { _rememberSertralineRoot(candidate); return { found: true, root: candidate }; }
        if (!dataCandidate && _isSertralineDataNames(names)) dataCandidate = candidate;
      }
      dir.pop();
    }
    var resourceMatch = raw.toLowerCase().match(/^(.*\/common-files\/src\/main\/resources)(?:\/|$)/);
    if (resourceMatch) { _rememberSertralineRoot(resourceMatch[1]); return { found: true, root: resourceMatch[1] }; }
    if (dataCandidate) { _rememberSertralineRoot(dataCandidate); return { found: true, root: dataCandidate }; }
    return { found: false };
  }
  async function detectProjectTypes(projectPath) {
    var result = { isSertraline: false, types: [] };
    if (!projectPath) return result;
    var raw = String(projectPath).replace(/\\/g, '/'), dir = raw.split('/');
    for (var i = 0; i < 16 && dir.length; i++) {
      var candidate = dir.join('/'), names = await _readDirectoryNames(candidate);
      if (names && (_isSertralineSourceNames(names) || _isSertralineDataNames(names))) { _rememberSertralineRoot(candidate); result.isSertraline = true; break; }
      dir.pop();
    }
    if (!result.isSertraline && /\/common-files\/src\/main\/resources(?:\/|$)/i.test(raw)) { _rememberSertralineRoot(raw.replace(/\/common-files\/src\/main\/resources.*$/i, '/common-files/src/main/resources')); result.isSertraline = true; }
    result.types = result.isSertraline ? [SR_TYPE] : [];
    return result;
  }
  ROOT.SertralineInterpreter = { TYPES: [SR_TYPE], DIRS: SR_DIRS, parse: parse, render: render, supportsFile: supportsFile, generateYAML: generateYAML, generateDocument: generateDocument, validate: validateDocument, syncToSource: syncToSource, detectFileType: detectFileType, resolveProjectRoot: resolveProjectRoot, detectProjectTypes: detectProjectTypes };
})();
