'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const YAML = require('js-yaml');
const { Model, variant } = require('../ce-lore-model');
const { readCatalog, saveVariants } = require('../ce-lore-resources');

async function main() {
  const original = '<!i><gradient:#FFaa00:#12abCD>剑 <image:demo:star> + <b>加成</b></gradient>\n\n<hover:show_text:\'<image:demo:hidden>\'>文字</hover>\\<image:demo:escaped>';
  const model = new Model(original);
  assert.equal(model.nodes.length, 1, 'do not edit escaped or nested hover image text');
  const key = model.nodes[0].key;
  model.setVertical(key, 4); model.setShift(key, -6);
  assert.equal(model.text, original.replace('<image:demo:star>', '<shift:-6><image:demo:star>'));
  assert.equal(model.get(key).dy, 4, 'horizontal drag retains vertical state');
  model.setShift(key, 2); model.setShift(key, 0);
  assert.equal(model.text, original, 'reset is lossless');
  const escapedShift = new Model('\\<shift:2><image:demo:star>');
  escapedShift.setShift(escapedShift.nodes[0].key, 4);
  assert.equal(escapedShift.text, '\\<shift:2><shift:4><image:demo:star>');
  const quotedShift = new Model("<shift:'+2'><image:demo:star>");
  assert.equal(quotedShift.shift(quotedShift.nodes[0].key).value, 2);
  quotedShift.setShift(quotedShift.nodes[0].key, 4);
  assert.equal(quotedShift.text, '<shift:4><image:demo:star>');
  model.replace(0, 0, '<white>');
  assert.equal(model.get(key).dy, 4, 'source insertion rebases pending offsets');
  const state = model.snapshot(); model.setText('replacement'); model.restore(state);
  assert.equal(model.get(key).dy, 4);
  model.replace(0, model.text.length, '<b>' + model.text + '</b>', true);
  assert.equal(model.get(key).dy, 4, 'formatting a line retains its staged vertical offsets');
  model.restore(state);
  assert.equal(model.savedText([{ key, id: 'demo:new', row: null }]), ('<white>' + original).replace('<image:demo:star>', '<image:demo:new>'));
  const formatted = new Model("前<image:demo:grid:1:2:'<!shadow><white>'>后");
  assert.equal(formatted.savedText([{ key: formatted.nodes[0].key, id: 'demo:copy', row: 1, col: 2 }]), "前<image:demo:copy:1:2:'<!shadow><white>'>后");
  const quoted = new Model("<hover:show_text:'名字: OK'>");
  assert.equal(quoted.nodes.length, 0, 'colon inside quoted MiniMessage tag is not an image argument');
  const duplicate = new Model('<image:demo:star> + <image:demo:star>');
  duplicate.setVertical(duplicate.nodes[1].key, 9);
  duplicate.setShift(duplicate.nodes[0].key, 3);
  assert.equal(duplicate.nodes[0].dy, 0); assert.equal(duplicate.nodes[1].dy, 9);
  const tag = '<image:demo:star>';
  const adjacent = new Model(tag.repeat(2));
  const firstKey = adjacent.nodes[0].key, secondKey = adjacent.nodes[1].key;
  adjacent.setVertical(firstKey, 2); adjacent.setVertical(secondKey, 4);
  adjacent.setText(tag.repeat(3), { start: tag.length, end: tag.length });
  assert.deepEqual(adjacent.nodes.map(n => n.dy), [2, 0, 4], 'inserting an identical tag does not transfer offsets');
  adjacent.setText(tag.repeat(2), { start: 0, end: tag.length });
  assert.deepEqual(adjacent.nodes.map(n => n.dy), [0, 4], 'deleting an identical tag removes its own offset');
  const images = {
    'demo:star': { file: 'demo:font/star.png', height: 8, ascent: 7, chars: ['\ue123'], custom: { keep: true } },
    'demo:grid': { file: 'demo:font/grid.png', height: 8, chars: ['AB', 'CD'] },
    'demo:alias': { ref: 'demo:grid:1:1' },
    'demo:short_alias': { ref: 'grid', row: 1, col: 0 },
    'demo:explicit_alias': { ref: 'demo:grid:1', row: 0, col: 1 },
    'other:runes': { file: 'demo:font/runes.png', height: 8, unicode: ['\uE150\uE151'], _packNamespace: 'demo' },
  };
  const pack = { namespace: 'demo', packRoot: 'E:/resources/demo' };
  const v = variant(images, { key, imageId: 'demo:star', dy: 4 }, pack);
  assert.equal(v.ascent, 3); assert.match(v.path, /star_ascent_3\.yml$/);
  assert.equal(v.definition.font, 'demo:default');
  assert.ok(!('chars' in v.definition)); assert.deepEqual(v.definition.custom, { keep: true });
  assert.deepEqual(images['demo:star'].chars, ['\ue123'], 'original definition stays unchanged');
  const negative = variant(images, { key, imageId: 'demo:star', dy: 12 }, pack);
  assert.match(negative.path, /star_ascent_minus_5\.yml$/);
  assert.match(negative.id, /star_ascent_minus_5$/);
  assert.throws(() => variant(images, { key, imageId: 'demo:star', dy: -3 }, pack), /ascent/);
  const grid = variant(images, { key, imageId: 'demo:alias', dy: 2 }, pack);
  assert.equal(grid.definition.grid_size, '2,2'); assert.equal(grid.row, 1); assert.equal(grid.col, 1);
  assert.ok(!grid.definition.ref && !grid.definition.chars);
  const shortAlias = variant(images, { key, imageId: 'demo:short_alias', dy: 2 }, pack);
  assert.deepEqual([shortAlias.row, shortAlias.col], [1, 0]);
  const explicitAlias = variant(images, { key, imageId: 'demo:explicit_alias', dy: 2 }, pack);
  assert.deepEqual([explicitAlias.row, explicitAlias.col], [1, 0]);
  const rune = variant(images, { key, imageId: 'other:runes', dy: 2, row: 0, col: 1 }, pack);
  assert.equal(rune.definition.grid_size, '1,2');
  assert.equal(rune.definition.font, 'demo:default');
  assert.equal(rune.definition.unicode, undefined, 'generated variants allocate new code points for the unicode alias too');
  const unicode = new Model('<font:demo:default>\ue123</font>\n文字'); unicode.setImages(images);
  assert.equal(unicode.nodes.length, 1); assert.equal(unicode.nodes[0].imageId, 'demo:star');
  unicode.setShift(unicode.nodes[0].key, -2);
  assert.equal(unicode.text, '<font:demo:default><shift:-2>\ue123</font>\n文字');
  const matches = new Model('<image:demo:star><image:demo:alias>');
  assert.equal(matches.nodes.length, 2); assert.equal(matches.nodes[1].imageId, 'demo:alias', 'source-position identities handle same-line image mixes');
  const multipleFonts = new Model('<font:demo:default>\ue123</font><font:custom:font>\ue123</font>');
  multipleFonts.setImages({ ...images, 'custom:other': { file: 'custom:font/other.png', font: 'custom:font', chars: '\ue123' } });
  assert.deepEqual(multipleFonts.nodes.map(n => n.imageId), ['demo:star', 'custom:other']);

  const tempRoot = path.resolve(__dirname, '../_ce_tmp'); fs.mkdirSync(tempRoot, { recursive: true });
  const fixture = fs.mkdtempSync(path.join(tempRoot, 'lore-test-'));
  try {
    const packRoot = path.join(fixture, 'resources', 'demo'), config = path.join(packRoot, 'configuration');
    fs.mkdirSync(config, { recursive: true });
    fs.writeFileSync(path.join(packRoot, 'pack.yml'), 'namespace: "demo"\n');
    const sourceFile = path.join(config, 'source.yml'), sourceDoc = YAML.dump({ images, items: { 'demo:sword': { data: { lore: ['<gold>剑'] } } } });
    fs.writeFileSync(sourceFile, sourceDoc);
    const request = { key: 'one', imageId: 'demo:star', dy: 4 };
    const mainConfig = path.join(fixture, 'config.yml');
    fs.writeFileSync(mainConfig, 'config-version: 1\n');
    fs.writeFileSync(path.join(fixture, 'commands.yml'), '{}');
    fs.writeFileSync(path.join(config, 'variables.yml'), YAML.dump({
      global_variables: { badge: '<gold>VIP</gold>' },
      translations: { en_us: { 'demo.badge': 'Badge' }, zh_cn: { 'demo.badge': '徽章' } }
    }));
    const catalog = await readCatalog(mainConfig, 'zh_cn');
    assert.ok(catalog.success, catalog.error);
    assert.equal(catalog.pack, null, 'plugin config does not choose a pack for Lore variants');
    assert.equal(catalog.globals.badge, '<gold>VIP</gold>');
    assert.equal(catalog.langs['demo.badge'], '徽章');
    assert.equal(catalog.images['demo:star'].file, 'demo:font/star.png');
    const saved = await saveVariants({ file: sourceFile, requests: [request] });
    assert.ok(saved.success, saved.error);
    const result = saved.results[0], doc = YAML.load(fs.readFileSync(result.path, 'utf8'));
    assert.equal(doc.images[result.id].ascent, 3);
    assert.match(result.path, /configuration[\\/]choteneditor[\\/]images[\\/]star_ascent_3\.yml$/);
    assert.equal(fs.readFileSync(sourceFile, 'utf8'), sourceDoc);
    const reused = await saveVariants({ file: sourceFile, requests: [request] });
    assert.ok(reused.success, reused.error);
    const custom = path.join(config, 'custom', 'my_star.yml');
    const customSaved = await saveVariants({ file: sourceFile, requests: [{ ...request, dy: 12, path: custom }] });
    assert.ok(customSaved.success, customSaved.error); assert.ok(fs.existsSync(custom));
    // Reopening the editor may encounter an equivalent YAML file with a different key order.
    const customDoc = YAML.load(fs.readFileSync(custom, 'utf8'));
    fs.writeFileSync(custom, YAML.dump(customDoc, { sortKeys: true }));
    const customReused = await saveVariants({ file: sourceFile, requests: [{ ...request, dy: 12 }] });
    assert.ok(customReused.success, customReused.error);
    assert.equal(customReused.results[0].path, custom);
    const collision = path.join(config, 'keep.yml'); fs.writeFileSync(collision, '# keep this file\n');
    const shouldNotExist = path.join(config, 'not-created.yml');
    const failed = await saveVariants({ file: sourceFile, requests: [
      { ...request, dy: 2, path: shouldNotExist }, { ...request, key: 'two', dy: 1, path: collision },
    ] });
    assert.equal(failed.success, false); assert.match(failed.error, /already exists/);
    assert.ok(!fs.existsSync(shouldNotExist), 'batch preflight leaves no partial files');
    assert.equal(fs.readFileSync(collision, 'utf8'), '# keep this file\n');
    const identicalPath = path.join(config, 'shared.yml');
    const shared = await saveVariants({ file: sourceFile, requests: [
      { ...request, key: 'one', dy: 5, path: identicalPath },
      { ...request, key: 'two', dy: 5, path: identicalPath },
    ] });
    assert.ok(shared.success, shared.error);
    assert.equal(shared.results[0].path, shared.results[1].path, 'identical variant requests share one YAML definition');
    const invalid = await saveVariants({ file: sourceFile, requests: [{ ...request, dy: -3 }] });
    assert.equal(invalid.success, false);
    const outside = await saveVariants({ file: sourceFile, requests: [{ ...request, dy: 6, path: path.join(fixture, 'outside.yml') }] });
    assert.equal(outside.success, false);
    const duplicateId = await saveVariants({ file: sourceFile, requests: [
      { ...request, dy: 6, path: path.join(config, 'a.yml') }, { ...request, key: 'two', dy: 6, path: path.join(config, 'b.yml') },
    ] });
    assert.equal(duplicateId.success, false);
    // Force a failure after the first write to exercise rollback (existing parent is a file).
    const blocker = path.join(config, 'blocker'); fs.writeFileSync(blocker, 'do not touch');
    const rolledBack = path.join(config, 'rollback.yml');
    const partial = await saveVariants({ file: sourceFile, requests: [
      { ...request, dy: 8, path: rolledBack }, { ...request, key: 'two', dy: 6, path: path.join(blocker, 'b.yml') },
    ] });
    assert.equal(partial.success, false); assert.ok(!fs.existsSync(rolledBack));
  } finally {
    const relative = path.relative(tempRoot, fixture);
    if (!relative.startsWith('..') && !path.isAbsolute(relative) && relative.startsWith('lore-test-')) fs.rmSync(fixture, { recursive: true, force: true });
  }
  console.log('Lore model and resource save tests passed.');
}
main().catch(error => { console.error(error); process.exitCode = 1; });
