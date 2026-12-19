'use strict';
// Exercise the actual delegated event handlers without requiring a desktop webview.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const yaml = require('js-yaml');

function element(dataset = {}, options = {}) {
  const node = {
    dataset, value: '', tagName: 'BUTTON', ...options,
    matches(selector) {
      return selector.split(',').some((part) => {
        part = part.trim();
        if (part === 'button') return this.tagName === 'BUTTON';
        if (part.startsWith('.')) return (this.className || '').split(' ').includes(part.slice(1));
        const match = part.match(/^\[data-([\w-]+)(?:="([^"]*)")?\]$/);
        if (!match) return false;
        const key = match[1].replace(/-([a-z])/g, (_, c) => c.toUpperCase());
        return Object.hasOwn(this.dataset, key) && (match[2] === undefined || this.dataset[key] === match[2]);
      });
    },
    closest(selector) { return this.matches(selector) ? this : this.parentElement?.closest(selector) || null; },
    querySelector() { return null; }
  };
  return node;
}
function surface() {
  const listeners = {};
  return {
    innerHTML: '',
    addEventListener(type, fn) { (listeners[type] ||= []).push(fn); },
    querySelector() { return null; },
    querySelectorAll() { return []; },
    fire(type, dataset, options) {
      const target = element(dataset, options);
      for (const fn of listeners[type] || []) fn({ target });
    }
  };
}
function harness(item, options = {}) {
  const windows = [], errors = [];
  const sandbox = {
    jsyaml: yaml, console, Date,
    __sertralineProjectRoots: ['E:/plugins/Sertraline'],
    updateStatus(message) { errors.push(message); },
    WindowManager: {
      open(options) {
        const win = { options, body: surface(), closed: false, close() { this.closed = true; } };
        windows.push(win);
        return win;
      }
    }
  };
  vm.createContext(sandbox);
  for (const name of ['visual-editor-shell.js', 'sertraline-schemas.js', 'sertraline-interpreter.js']) {
    vm.runInContext(fs.readFileSync(path.join(__dirname, '..', name), 'utf8'), sandbox);
  }
  const container = surface();
  sandbox.SertralineInterpreter.render(options.file || 'E:/plugins/Sertraline/workspace/test.json', options.content || JSON.stringify({ demo: item }), container);
  return {
    container, windows, errors, sandbox,
    get item() { return JSON.parse(JSON.stringify(container._srParsed.data.demo)); },
    open(dataset) { container.fire('click', dataset); assert.ok(windows.length); return windows.at(-1); }
  };
}
let passed = 0;
function test(name, run) {
  run();
  passed++;
  console.log('OK ' + name);
}
function gem(h) { return h.open({ srOpenGem: '1' }); }
function slots(h, key = 'gem-slots') { return h.open({ srOpenGemSlots: '1', srGemSlotsKey: key }); }

test('gem no-op save preserves invalid nested values, aliases and scalar types', () => {
  const original = { color: 12, meta: null, 'modify-data': 'legacy', click: false, 'click-socket': true, extension: {} };
  const h = harness({ sertraline: { gem: original } });
  const w = gem(h);
  w.body.fire('click', { srGemSave: '1' });
  assert.equal(w.closed, true);
  assert.deepEqual(h.item.sertraline.gem, original);
});
test('clearing invalid metadata then cancelling does not change parent', () => {
  const h = harness({ sertraline: { gem: { color: 'red', meta: 42 } } });
  const w = gem(h);
  w.body.fire('click', { srGemOpenMap: 'meta' });
  const nested = h.windows.at(-1);
  nested.body.fire('click', { srGemMapClearInvalid: '1' });
  nested.body.fire('click', { srGemMapCancel: '1' });
  w.body.fire('click', { srGemSave: '1' });
  assert.equal(h.item.sertraline.gem.meta, 42);
});
test('clearing invalid modify-data then cancelling does not change parent', () => {
  const h = harness({ sertraline: { gem: { color: 'red', 'modify-data': null } } });
  const w = gem(h);
  w.body.fire('click', { srGemOpenModify: '1' });
  const nested = h.windows.at(-1);
  nested.body.fire('click', { srGemModClearInvalid: '1' });
  nested.body.fire('click', { srGemModCancel: '1' });
  w.body.fire('click', { srGemSave: '1' });
  assert.equal(h.item.sertraline.gem['modify-data'], null);
});
test('saving nested edits then cancelling gem leaves document untouched', () => {
  const h = harness({ sertraline: { gem: { color: 'red', meta: { title: 'true' } } } });
  const before = h.item;
  const w = gem(h);
  w.body.fire('click', { srGemOpenMap: 'meta' });
  const nested = h.windows.at(-1);
  nested.body.fire('input', { srGemMapValue: '0' }, { value: 'changed' });
  nested.body.fire('click', { srGemMapSave: '1' });
  w.body.fire('click', { srGemCancel: '1' });
  assert.deepEqual(h.item, before);
});
test('gem extras cannot overwrite dedicated fields', () => {
  const h = harness({ sertraline: { gem: { color: 'red' } } });
  const w = gem(h);
  w.body.fire('click', { srGemOpenExtra: '1' });
  const nested = h.windows.at(-1);
  nested.body.fire('click', { srGemMapAdd: '1' });
  nested.body.fire('input', { srGemMapKey: '0' }, { value: 'color' });
  nested.body.fire('input', { srGemMapValue: '0' }, { value: 'blue' });
  nested.body.fire('click', { srGemMapSave: '1' });
  assert.equal(nested.closed, false);
  assert.match(h.errors.at(-1), /dedicated control|专用/);
  w.body.fire('click', { srGemSave: '1' });
  assert.equal(h.item.sertraline.gem.color, 'red');
});
test('empty and invalid gem definitions survive no-op save', () => {
  for (const value of [{}, null, 'legacy']) {
    const h = harness({ sertraline: { gem: value } });
    const w = gem(h);
    w.body.fire('click', { srGemSave: '1' });
    assert.equal(w.closed, true);
    assert.deepEqual(h.item.sertraline.gem, value);
  }
});
test('socket no-op save preserves invalid slots, empty values and both click aliases', () => {
  const original = { one: { name: null, desc: ['a'], 'gem-color': 0, click: true, 'click-socket': false, extension: {} }, two: null, three: 'legacy', four: {} };
  const h = harness({ sertraline: { gemSlots: original } });
  const w = slots(h, 'gemSlots');
  w.body.fire('click', { srSlotsSave: '1' });
  assert.equal(w.closed, true);
  assert.deepEqual(h.item.sertraline.gemSlots, original);
});
test('editing socket name preserves other values and unknown fields', () => {
  const h = harness({ sertraline: { 'gem-slots': { one: { name: 'old', desc: null, extension: true } } } });
  const w = slots(h);
  w.body.fire('input', { srSlotField: '0', srSlotKey: 'name' }, { value: 'new' });
  w.body.fire('click', { srSlotsSave: '1' });
  assert.deepEqual(h.item.sertraline['gem-slots'].one, { name: 'new', desc: null, extension: true });
});
test('empty and duplicate socket IDs block save without deleting entries', () => {
  for (const id of ['', 'two']) {
    const h = harness({ sertraline: { 'gem-slots': { one: {}, two: {} } } });
    const before = h.item, w = slots(h);
    w.body.fire('input', { srSlotField: '0', srSlotKey: 'id' }, { value: id });
    w.body.fire('click', { srSlotsSave: '1' });
    assert.equal(w.closed, false);
    assert.ok(h.errors.length);
    assert.deepEqual(h.item, before);
  }
});
test('modify-data recognizes map_set and payload-free list_remove_all', () => {
  const original = { 'sertraline:vars.map': 'map_set:key=value', 'sertraline:vars.list': 'list_remove_all' };
  const h = harness({ sertraline: { gem: { color: 'red', 'modify-data': original } } });
  assert.equal(h.sandbox.SertralineInterpreter.validate(h.container._srParsed).length, 0);
  const w = gem(h);
  w.body.fire('click', { srGemOpenModify: '1' });
  const nested = h.windows.at(-1);
  assert.match(nested.body.innerHTML, /value="map_set" selected/);
  assert.match(nested.body.innerHTML, /value="list_remove_all" selected/);
  nested.body.fire('click', { srGemModSave: '1' });
  assert.equal(nested.closed, true);
  w.body.fire('click', { srGemSave: '1' });
  assert.deepEqual(h.item.sertraline.gem['modify-data'], original);
});
test('unchanged modify-data preserves mixed spelling and malformed old values', () => {
  const original = { 'sertraline:vars.map': ' MAP-SET:key=value ', 'sertraline:vars.list': 'list_remove:first', sertraline: { vars: { enabled: 'true', n: -1 } } };
  const h = harness({ sertraline: { gem: { color: 'red', 'modify-data': original } } });
  const w = gem(h);
  w.body.fire('click', { srGemOpenModify: '1' });
  h.windows.at(-1).body.fire('click', { srGemModSave: '1' });
  w.body.fire('click', { srGemSave: '1' });
  assert.deepEqual(h.item.sertraline.gem['modify-data'], original);
});
test('nested map no-op save preserves strings, empty maps and special keys', () => {
  const original = JSON.parse('{"text":"true","number":"123","nil":"null","empty":{},"__proto__":{"safe":true},"a.b[0]":"literal"}');
  const h = harness({ sertraline: { vals: original } });
  const w = h.open({ srOpenNested: 'sertraline', srNestedKey: 'vals' });
  w.body.fire('click', { srNestedSave: '1' });
  assert.equal(w.closed, true);
  assert.deepEqual(h.item.sertraline.vals, original);
  const empty = harness({ sertraline: { vals: {} } });
  empty.open({ srOpenNested: 'sertraline', srNestedKey: 'vals' }).body.fire('click', { srNestedSave: '1' });
  assert.deepEqual(empty.item.sertraline.vals, {});
});
test('new rows default to auto and duplicate keys block save', () => {
  const h = harness({ sertraline: { vals: { count: 1 } } });
  const w = h.open({ srOpenNested: 'sertraline', srNestedKey: 'vals' });
  w.body.fire('click', { srSimpleAdd: '1' });
  assert.match(w.body.innerHTML, /value="auto" selected/);
  w.body.fire('input', { srSimpleKey: '1' }, { value: 'count' });
  w.body.fire('input', { srSimpleValue: '1' }, { value: '2' });
  w.body.fire('click', { srNestedSave: '1' });
  assert.equal(w.closed, false);
  assert.deepEqual(h.item.sertraline.vals, { count: 1 });
  w.body.fire('input', { srSimpleKey: '1' }, { value: 'new' });
  w.body.fire('click', { srNestedSave: '1' });
  assert.deepEqual(h.item.sertraline.vals, { count: 1, new: 2 });
});
test('explicit number, map and list mismatches block save', () => {
  for (const [type, text] of [['number', ''], ['number', 'oops'], ['map', '[]'], ['list', '{}'], ['list', '[broken']]) {
    const h = harness({ sertraline: { vals: { key: 'old' } } });
    const w = h.open({ srOpenNested: 'sertraline', srNestedKey: 'vals' });
    w.body.fire('change', { srSimpleType: '0' }, { value: type });
    w.body.fire('input', { srSimpleValue: '0' }, { value: text });
    w.body.fire('click', { srNestedSave: '1' });
    assert.equal(w.closed, false, type + ': ' + text);
    assert.deepEqual(h.item.sertraline.vals, { key: 'old' });
  }
});
test('simple lists preserve existing string types and empty collections', () => {
  for (const value of [['true', '123', 'null', ''], [], {}]) {
    const h = harness({ sertraline: { 'keep-context': value } });
    const w = h.open({ srOpenSimple: '1', srSimpleSection: 'sertraline', srSimpleKey: 'keep-context' });
    w.body.fire('click', { srSimpleSave: '1' });
    assert.deepEqual(h.item.sertraline['keep-context'], value);
  }
});
test('structured attributes and enchantments preserve unchanged saved values', () => {
  for (const [key, type, value] of [
    ['attributes', 'attributes', { GENERIC_ATTACK_DAMAGE: { amount: '123', operation: 'ADD_NUMBER', name: '', extension: { enabled: true } }, CUSTOM: null }],
    ['enchants', 'enchantments', { SHARPNESS: '5', LURE: null }]
  ]) {
    const h = harness({ xbuilder: { [key]: value } });
    const w = h.open({ srOpenStructured: '1', srStructuredSection: 'xbuilder', srStructuredKey: key, srStructuredType: type });
    w.body.fire('click', { srStructuredSave: '1' });
    assert.deepEqual(h.item.xbuilder[key], value);
  }
});
test('changing one attribute field preserves its unknown data and amount type', () => {
  const h = harness({ xbuilder: { attributes: { GENERIC_ATTACK_DAMAGE: { amount: '123', extension: true } } } });
  const w = h.open({ srOpenStructured: '1', srStructuredSection: 'xbuilder', srStructuredKey: 'attributes', srStructuredType: 'attributes' });
  w.body.fire('change', { srStructuredName: '0' }, { value: 'new' });
  w.body.fire('click', { srStructuredSave: '1' });
  assert.deepEqual(h.item.xbuilder.attributes.GENERIC_ATTACK_DAMAGE, { amount: '123', extension: true, name: 'new' });
});
test('adding first schema map entry initializes missing map and rejects blank keys', () => {
  const h = harness({ minecraft: { material: 'STONE' } });
  const wrap = element({ srSchemaMapAdd: '["minecraft","custom_data"]', srSchemaDesc: '{"kind":"text"}' });
  let key = '';
  wrap.querySelector = () => ({ value: key });
  h.container.fire('click', { srSchemaMapAddButton: '1' }, { parentElement: wrap });
  assert.equal(Object.hasOwn(h.item.minecraft, 'custom_data'), false);
  key = 'first';
  h.container.fire('click', { srSchemaMapAddButton: '1' }, { parentElement: wrap });
  assert.deepEqual(h.item.minecraft.custom_data, { first: '' });
});
test('literal path keys remain intact and cannot traverse inherited objects', () => {
  const h = harness({ minecraft: { material: 'STONE' } });
  h.container.fire('click', { srSchemaAdd: '["minecraft","custom_data","a.b[0]"]', srSchemaDesc: '{"kind":"text"}' });
  h.container.fire('click', { srSchemaAdd: '["minecraft","custom_data","__proto__","safe"]', srSchemaDesc: '{"kind":"text"}' });
  assert.deepEqual(h.item.minecraft.custom_data, JSON.parse('{"a.b[0]":"","__proto__":{"safe":""}}'));
  assert.equal(vm.runInContext('Object.prototype.safe', h.sandbox), undefined);
});
test('hidden integrations alone do not trigger Sertraline detection', () => {
  const h = harness({});
  for (const section of ['eco', 'chotenatb', 'chotenatb_complex']) {
    assert.equal(h.sandbox.SertralineInterpreter.detectFileType(JSON.stringify({ demo: { [section]: { example: 1 } } }), 'E:/tmp/unrelated.json'), 'unknown');
  }
});
test('auto-sync checkbox enables and disables actual source updates', () => {
  const h = harness({ sertraline: { vals: { count: 1 } }, xbuilder: { material: 'STONE' } });
  const sources = [];
  h.sandbox.codeMirrorEditor = { setValue(value) { sources.push(value); } };
  h.container.fire('change', {}, { id: 'ce-autosync', checked: true });
  h.container.fire('input', { srPath: '["sertraline","vals","count"]', srKind: 'number' }, { value: '2' });
  assert.equal(sources.length, 1);
  assert.equal(JSON.parse(sources[0]).demo.sertraline.vals.count, 2);
  h.container.fire('change', {}, { id: 'ce-autosync', checked: false });
  h.container.fire('input', { srPath: '["sertraline","vals","count"]', srKind: 'number' }, { value: '3' });
  assert.equal(sources.length, 1);
  assert.equal(h.item.sertraline.vals.count, 3);
});
test('malformed entries stay in navigator and require explicit conversion', () => {
  const h = harness(null);
  assert.equal(h.container._srParsed.entryMode, true);
  assert.match(h.container.innerHTML, /data-sr-entry-convert/);
  assert.equal(h.item, null);
  h.container.fire('input', { srPath: '["xbuilder","name"]', srKind: 'text' }, { value: 'ignored' });
  assert.equal(h.item, null);
  h.container.fire('click', { srEntryConvert: '1' });
  assert.deepEqual(h.item, {});
  h.container.fire('input', { srPath: '["xbuilder","name"]', srKind: 'text' }, { value: 'saved' });
  assert.equal(h.item.xbuilder.name, 'saved');
});
test('YAML timestamp survives opening and saving nested and gem editors', () => {
  const h = harness({}, { file: 'E:/plugins/Sertraline/workspace/test.yml', content: 'demo:\n  sertraline:\n    vals:\n      date: 2024-01-02\n    gem:\n      color: red\n      meta:\n        date: 2024-01-02\n' });
  const isDate = (value) => assert.equal(Object.prototype.toString.call(value), '[object Date]');
  h.open({ srOpenNested: 'sertraline', srNestedKey: 'vals' }).body.fire('click', { srNestedSave: '1' });
  isDate(h.container._srParsed.data.demo.sertraline.vals.date);
  const w = gem(h);
  w.body.fire('click', { srGemOpenMap: 'meta' });
  h.windows.at(-1).body.fire('click', { srGemMapSave: '1' });
  w.body.fire('click', { srGemSave: '1' });
  isDate(h.container._srParsed.data.demo.sertraline.gem.meta.date);
  assert.match(h.sandbox.SertralineInterpreter.generateDocument(h.container._srParsed), /date: 2024-01-02/);
});
test('actions no-op save, extra edit and cancel preserve original values', () => {
  const original = { onAttack: [{ js: 'say hi', extra: 'true' }], custom: 'legacy' };
  const h = harness({ sertraline: { actions: original } });
  const open = () => h.open({ srOpenActions: '1', srActionsSection: 'sertraline', srActionsKey: 'actions' });
  const w = open();
  w.body.fire('click', { srActionExtraOpen: '0' });
  h.windows.at(-1).body.fire('click', { srActionExtraSave: '1' });
  w.body.fire('click', { srActionsSave: '1' });
  assert.deepEqual(h.item.sertraline.actions, original);
  const cancelled = open();
  cancelled.body.fire('click', { srActionExtraOpen: '0' });
  const nested = h.windows.at(-1);
  nested.body.fire('input', { srActionExtraValue: '0' }, { value: 'new' });
  nested.body.fire('click', { srActionExtraSave: '1' });
  cancelled.body.fire('click', { srActionsCancel: '1' });
  assert.deepEqual(h.item.sertraline.actions, original);
});
test('invalid or missing actions are preserved when saved without edits', () => {
  for (const section of [{ actions: null }, { actions: 'legacy' }, {}]) {
    const h = harness({ sertraline: section });
    const w = h.open({ srOpenActions: '1', srActionsSection: 'sertraline', srActionsKey: 'actions' });
    w.body.fire('click', { srActionsSave: '1' });
    assert.equal(w.closed, true);
    assert.deepEqual(h.item.sertraline, section);
  }
});
test('schema objects expose saved extra fields and both version bounds', () => {
  const h = harness({ minecraft: { test_component: { supported: 1, extension: true } } });
  h.sandbox.SertralineSchemas.components.test_component = {
    key: 'test_component', descriptor: {
      kind: 'object', fields: [{ key: 'supported', descriptor: { kind: 'number' }, version: { min: 12005, maxExclusive: 12105 } }]
    }
  };
  h.container._srRenderFn();
  assert.match(h.container.innerHTML, /data-sr-map-old-key="extension"/);
  assert.match(h.container.innerHTML, /Minecraft 1\.20\.5\+/);
  assert.match(h.container.innerHTML, /Before Minecraft 1\.21\.5/);
});
test('changing to a payload-free operation saves without a phantom value requirement', () => {
  const h = harness({ sertraline: { gem: { color: 'red', 'modify-data': { 'sertraline:vars.list': 'list_add:test' } } } });
  const w = gem(h);
  w.body.fire('click', { srGemOpenModify: '1' });
  const nested = h.windows.at(-1);
  nested.body.fire('change', { srGemModOp: '0' }, { value: 'list_remove_all' });
  nested.body.fire('input', { srGemModValue: '0' }, { value: '' });
  nested.body.fire('click', { srGemModSave: '1' });
  assert.equal(nested.closed, true);
  w.body.fire('click', { srGemSave: '1' });
  assert.equal(h.item.sertraline.gem['modify-data']['sertraline:vars.list'], 'list_remove_all');
});
test('confirmed project paths classify empty and malformed configuration files', () => {
  const h = harness({});
  const sr = h.sandbox.SertralineInterpreter;
  for (const category of ['workspace', 'tiers', 'levels', 'types', 'recipes', 'attributes', 'lore-formats', 'scripts', 'templates', 'global-listeners', 'crafting-stations']) {
    const file = 'E:/plugins/Sertraline/' + category + '/nested/empty.yml';
    assert.equal(sr.detectFileType('{}', file), 'sertraline', category);
    assert.equal(sr.parse('{}', file).category, category);
    assert.equal(sr.parse('broken: null', file).category, category);
  }
});
test('shared shell is used with the single-section layout', () => {
  const h = harness({ xbuilder: { material: 'STONE' } });
  assert.match(h.container.innerHTML, /ce-container sr-container sr-single-section/);
  assert.equal((h.container.innerHTML.match(/class="ce-header"/g) || []).length, 1);
});
test('flags open in a dedicated window and expose all known and saved flags', () => {
  const h = harness({ xbuilder: { flags: ['HIDE_ENCHANTS', 'CUSTOM_FLAG'] } });
  assert.doesNotMatch(h.container.innerHTML, /data-sr-flag-value=/);
  const w = h.open({ srOpenFlags: 'xbuilder', srFlagsKey: 'flags' });
  for (const flag of ['ALL', 'HIDE_ENCHANTS', 'HIDE_ARMOR_TRIM', 'CUSTOM_FLAG']) assert.match(w.body.innerHTML, new RegExp('data-sr-flag-value="' + flag + '"'));
  w.body.fire('change', { srFlagValue: 'HIDE_ENCHANTS' }, { checked: false });
  w.body.fire('change', { srFlagValue: 'HIDE_DYE' }, { checked: true });
  assert.deepEqual(h.item.xbuilder.flags, ['HIDE_ENCHANTS', 'CUSTOM_FLAG']);
  w.body.fire('click', { srFlagsSave: '1' });
  assert.deepEqual(h.item.xbuilder.flags, ['CUSTOM_FLAG', 'HIDE_DYE']);
});
test('flags cancel and no-op save preserve the exact source representation', () => {
  for (const value of ['HIDE_ENCHANTS HIDE_DYE', [], null, ['CUSTOM_FLAG']]) {
    const h = harness({ xbuilder: { flags: value } });
    const w = h.open({ srOpenFlags: 'xbuilder', srFlagsKey: 'flags' });
    w.body.fire('click', { srFlagsSave: '1' });
    assert.deepEqual(h.item.xbuilder.flags, value);
    const cancelled = h.open({ srOpenFlags: 'xbuilder', srFlagsKey: 'flags' });
    cancelled.body.fire('change', { srFlagValue: 'ALL' }, { checked: true });
    cancelled.body.fire('click', { srFlagsCancel: '1' });
    assert.deepEqual(h.item.xbuilder.flags, value);
  }
});
test('typing an add-field key or changing its type cannot overwrite the document', () => {
  const h = harness({ name: 'rare', weight: 1 }, { file: 'E:/plugins/Sertraline/tiers/test.json' });
  const before = JSON.stringify(h.container._srParsed.data);
  const section = element({ srPath: '[]' }, { tagName: 'SECTION' });
  h.container.fire('input', {}, { tagName: 'INPUT', className: 'sr-add-key', value: 'description', parentElement: section });
  h.container.fire('change', { srObjectType: '[]' }, { tagName: 'SELECT', value: 'text', parentElement: section });
  assert.equal(JSON.stringify(h.container._srParsed.data), before);
  assert.equal(h.container._srParsed._visualDirty, false);
});
test('new modify-data relative scientific values retain ADD string semantics', () => {
  const h = harness({ sertraline: { gem: { color: 'red' } } });
  const w = gem(h);
  w.body.fire('click', { srGemOpenModify: '1' });
  const nested = h.windows.at(-1);
  nested.body.fire('click', { srGemModAdd: '1' });
  nested.body.fire('input', { srGemModKey: '0' }, { value: 'sertraline:vars.power' });
  nested.body.fire('input', { srGemModValue: '0' }, { value: '-1e2' });
  nested.body.fire('click', { srGemModSave: '1' });
  w.body.fire('click', { srGemSave: '1' });
  assert.equal(h.item.sertraline.gem['modify-data']['sertraline:vars.power'], '-1e2');
  assert.equal(h.sandbox.SertralineInterpreter.validate(h.container._srParsed).length, 0);
});
test('gem click UI follows tolerant numeric strings and null alias fallback', () => {
  for (const [value, expected] of [['2.5', 'true'], ['-2.5', 'false'], [null, 'false']]) {
    const original = { color: 'red', click: value, 'click-socket': false };
    const h = harness({ sertraline: { gem: original } }), w = gem(h);
    assert.match(w.body.innerHTML, new RegExp('value="' + expected + '" selected'));
    w.body.fire('click', { srGemSave: '1' });
    assert.deepEqual(h.item.sertraline.gem, original);
  }
});

function config(category, item) {
  return harness(item, { file: 'E:/plugins/Sertraline/' + category + '/test.json' });
}
function hasPath(h, ...parts) {
  return h.container.innerHTML.includes('data-sr-path="' + JSON.stringify(parts).replaceAll('"', '&quot;') + '"');
}
function checkSaved(h) {
  const sr = h.sandbox.SertralineInterpreter, parsed = h.container._srParsed;
  const saved = sr.generateDocument(parsed);
  assert.deepEqual(sr.parse(saved, parsed.filePath).data, parsed.data);
}
test('tier extensions, numeric defaults and new display names survive a round trip', () => {
  const h = config('tiers', { weight: 3, type: 'custom', meta: { n: 0 }, extra: { enabled: false } });
  assert.ok(hasPath(h, 'type') && hasPath(h, 'meta', 'n') && hasPath(h, 'extra', 'enabled'));
  assert.match(h.container.innerHTML, /weight&quot;\]" data-sr-kind="number" step="1"/);
  h.container.querySelector = () => ({ value: 'Rare' });
  h.container.fire('click', { srAction: 'add' });
  assert.equal(h.container._srParsed.data.Rare.name, 'Rare');
  checkSaved(h);
});
test('item type is free text even for recipe names and dynamics use literal script keys', () => {
  const h = harness({ sertraline: { type: 'CRAFTING', tier: 2, dynamics: { 'a.b': ['first'] }, context: { test: 2 } } });
  assert.match(h.container.innerHTML, /sertraline&quot;,&quot;type&quot;\]" data-sr-kind="text"/);
  assert.ok(hasPath(h, 'sertraline', 'dynamics', 'a.b', 0));
  assert.match(h.container.innerHTML, /data-sr-nested-key="context"/);
  h.container.fire('input', { srPath: '["sertraline","dynamics","a.b",0]', srKind: 'text' }, { value: 'second' });
  assert.deepEqual(h.item.sertraline.dynamics, { 'a.b': ['second'] });
  checkSaved(h);
});
test('flat attributes beside operations use the attribute form and validation', () => {
  const h = harness({}, { file: 'E:/plugins/Sertraline/attributes/main.json',
    content: JSON.stringify({ attribute_operations: { custom: { expression: 'a+b' } }, demo: { vanillaName: 'armor', default: 3, sync: [{ target: 'x', operation: 'bad' }] } }) });
  assert.ok(hasPath(h, 'demo', 'vanillaName') && hasPath(h, 'demo', 'default'));
  assert.ok(!hasPath(h, 'demo', 'base'));
  assert.match(h.sandbox.SertralineInterpreter.validate(h.container._srParsed).join(), /sync\[0\].operation/);
  h.container.fire('change', { srPath: '["demo","sync",0,"operation"]', srKind: 'select' }, { value: 'minecraft:add_value' });
  const wrap = element({ srSchemaMapAdd: '[]', srSchemaDesc: '{"kind":"object"}' });
  wrap.querySelector = () => ({ value: 'new.id' });
  h.container.fire('click', { srSchemaMapAddButton: '1' }, { parentElement: wrap });
  assert.ok(hasPath(h, 'new.id', 'percentage'));
  checkSaved(h);
});
test('grouped attributes use constraints and derived definitions ignore sync', () => {
  const h = harness({}, { file: 'E:/plugins/Sertraline/attributes/group.json',
    content: JSON.stringify({ attributes: { demo: { derived: '2', sync: false, constraint: { min: 1 } } } }) });
  assert.ok(hasPath(h, 'attributes', 'demo', 'constraint', 'min'));
  checkSaved(h);
});
test('recipe controls follow type and preserve cooking time alias and extensions', () => {
  const h = config('recipes', { type: 'FURNACE', time: 80, ingredient: 'minecraft:stone', result: { id: 'minecraft:stone' } });
  assert.ok(hasPath(h, 'time') && !hasPath(h, 'cookingTime'));
  h.container.fire('change', { srPath: '["type"]', srKind: 'select' }, { value: 'SMITHING_TRANSFORM' });
  assert.ok(hasPath(h, 'addition') && hasPath(h, 'template') && hasPath(h, 'base'));
  assert.equal(h.item.time, 80);
  h.container.fire('change', { srPath: '["type"]', srKind: 'select' }, { value: 'FURNACE' });
  checkSaved(h);
});
test('shapeless inputs and lore switches use list controls', () => {
  const recipe = config('recipes', { type: 'CRAFTING', format: 'SHAPELESS', ingredients: [{ itemId: 'minecraft:stone' }], result: { id: 'minecraft:dirt' } });
  assert.ok(hasPath(recipe, 'ingredients', 0, 'itemId'));
  checkSaved(recipe);
  const lore = config('lore-formats', { elements: [{ key: 'a', lineMode: 'NOT_ALL', content: ['one'] }] });
  assert.ok(hasPath(lore, 'elements', 0, 'lineMode'));
  lore.container.fire('change', { srPath: '["mode"]', srKind: 'select' }, { value: 'switch' });
  assert.match(lore.container.innerHTML, /data-sr-schema-list-add="\[&quot;when&quot;\]"/);
  lore.container.fire('click', { srSchemaListAdd: '["when"]', srSchemaDesc: '{"kind":"object"}' });
  assert.ok(hasPath(lore, 'when', 0, 'if'));
  lore.container.fire('input', { srPath: '["when",0,"then"]', srKind: 'text' }, { value: 'normal' });
  assert.equal(lore.item.elements[0].lineMode, 'NOT_ALL');
  checkSaved(lore);
});
test('custom event sources support uppercase, underscores and omitted defaults', () => {
  for (const item of [{ class: 'PlayerJoinEvent' }, { listen: 'PlayerJoinEvent', 'item-source': 'MAIN_HAND' }]) {
    const h = harness(item, { file: 'E:/plugins/Sertraline/custom-events.json' });
    assert.match(h.container.innerHTML, /data-sr-flag-value="main-hand"[^>]+ checked/);
    h.container.fire('change', { srFlagValue: 'armor', srFlagsPath: '["item-source"]' }, { checked: true });
    assert.deepEqual(h.item['item-source'], item.listen ? ['main-hand', 'armor'] : ['main-hand', 'off-hand', 'armor']);
    checkSaved(h);
  }
});
test('station recipe input and global listener script edits retain nested lists', () => {
  const h = config('crafting-stations', { display: { key: 'I' }, recipes: { test: { inputs: [{ item: 'mc:stone' }] } } });
  assert.ok(hasPath(h, 'recipes', 'test', 'inputs', 0, 'item'));
  checkSaved(h);
  const g = config('global-listeners', { class: 'PlayerJoinEvent', condition: ['true'], eval: { kether: ['tell hi'] } });
  assert.ok(hasPath(g, 'condition', 0) && hasPath(g, 'eval', 'kether', 0));
  checkSaved(g);
});
test('nested resources named like root files use their containing category', () => {
  for (const file of ['E:/plugins/Sertraline/levels/experimental.json', 'E:/Sertraline/Sertraline/project/common-files/src/main/resources/levels/config.json']) {
    const h = harness({ meta: { old: 1 } }, { file });
    assert.equal(h.container._srParsed.category, 'levels');
    assert.ok(hasPath(h, 'meta', 'old'));
  }
});
test('tier metadata supports typed values and removing individual keys', () => {
  const h = config('tiers', {});
  assert.match(h.container.innerHTML, /data-sr-map-type/);
  const wrap = element({ srSchemaMapAdd: '["meta"]', srSchemaDesc: '{"kind":"any"}' });
  for (const type of ['number', 'bool', 'object', 'list']) {
    wrap.querySelector = selector => ({ value: selector === '[data-sr-map-type]' ? type : 'test.' + type });
    h.container.fire('click', { srSchemaMapAddButton: '1' }, { parentElement: wrap });
  }
  assert.deepEqual(h.item.meta, { 'test.bool': false, 'test.number': 0, 'test.object': {}, 'test.list': [] });
  h.container.fire('click', { srSchemaRemove: '["meta","test.bool"]' });
  assert.equal(Object.hasOwn(h.item.meta, 'test.bool'), false);
  checkSaved(h);
});
test('changing tag representation keeps the declared tags', () => {
  const h = harness({ sertraline: { tags: 'ore, gem' } });
  const dataset = { srUnionPath: '["sertraline","tags"]', srUnionDesc: '{"config":true,"options":[{"kind":"text"},{"kind":"list"}]}' };
  h.container.fire('change', dataset, { value: '1' });
  assert.deepEqual(h.item.sertraline.tags, ['ore', 'gem']);
  h.container.fire('change', dataset, { value: '0' });
  assert.equal(h.item.sertraline.tags, 'ore, gem');
  checkSaved(h);
});
test('station errors point to the missing output item', () => {
  const h = config('crafting-stations', { display: { key: 'I' }, recipes: { test: { outputs: [{}] } } });
  assert.ok(h.sandbox.SertralineInterpreter.validate(h.container._srParsed).join().includes('recipes.test.outputs[0].item'));
});
console.log('Sertraline editor interactions OK (' + passed + ' cases)');
