'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const yaml = require('js-yaml');

const sandbox = { jsyaml: yaml, console, globalThis: null };
sandbox.globalThis = sandbox;
vm.createContext(sandbox);
vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'sertraline-schemas.js'), 'utf8'), sandbox);
vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'sertraline-interpreter.js'), 'utf8'), sandbox);
const sr = sandbox.SertralineInterpreter;

assert.equal(sr.detectFileType('foo: bar', 'E:/plugins/MyPlugin/config.yml'), 'unknown');
assert.equal(sr.detectFileType('demo:\n  minecraft:\n    material: STONE\n', 'E:/tmp/item.yml'), 'sertraline');
// A confirmed source project must not classify every JSON resource as Sertraline.
sandbox.__sertralineProjectRoots = ['E:/Sertraline/Sertraline'];
assert.equal(sr.detectFileType('[]', 'E:/Sertraline/Sertraline/project/common-files/src/main/resources/META-INF/dependencies/adventure.json'), 'unknown');
assert.equal(sr.detectFileType('config-version: 1\n', 'E:/Sertraline/Sertraline/project/common-files/src/main/resources/config.yml'), 'sertraline');
assert.equal(sr.detectFileType('{}', 'E:/Sertraline/Sertraline/project/common-files/src/main/resources/META-INF/dependencies/demo.json'), 'unknown');
assert.equal(sr.detectFileType('demo:\n  type: graaljs\n  script: hi\n', 'E:/Sertraline/Sertraline/project/common-files/src/main/resources/scripts/demo.yml'), 'sertraline');
assert.equal(sr.detectFileType('{"demo":{"type":"graaljs","script":"hi"}}', 'E:/Sertraline/Sertraline/project/common-files/src/main/resources/scripts/demo.json'), 'sertraline');
assert.equal(sr.detectFileType('name = "demo"\n', 'E:/Sertraline/Sertraline/project/common-files/src/main/resources/config.toml'), 'sertraline');
assert.equal(sr.parse('name = "demo"\n', 'E:/Sertraline/Sertraline/project/common-files/src/main/resources/config.toml').category, 'settings');
assert.equal(sr.detectFileType('item:\n  common:\n    disable-crafting: true\n', 'E:/tmp/item.yml'), 'sertraline');
assert.equal(sr.detectFileType('item:\n  attribute:\n    demo:might: 1\n', 'E:/tmp/item.yml'), 'sertraline');
assert.equal(sr.detectFileType('item:\n  settings:\n    attribute_modifiers: []\n', 'E:/tmp/item.yml'), 'sertraline');
assert.equal(sr.detectFileType('settings:\n  arbitrary: true\n', 'E:/tmp/unrelated.yml'), 'unknown');
assert.equal(sr.detectFileType('debug: true\nlang: en_US\n', 'E:/tmp/unrelated.toml'), 'unknown');
assert.equal(sr.detectFileType('name = "gradle"\n[versions]\nkotlin = "2.0.0"\n', 'E:/tmp/gradle/libs.versions.toml'), 'unknown');
assert.throws(() => sr.parse('- a\n- b\n', 'E:/tmp/item.yml'), /根节点/);
assert.throws(() => sr.parse('hello\n', 'E:/tmp/item.yml'), /根节点/);
assert.throws(() => sr.parse('broken line\n', 'E:/tmp/demo.toml'), /TOML/);
assert.throws(() => sr.parse('value = [1\n', 'E:/tmp/demo.toml'), /TOML/);

const item = sr.parse('demo:\n  minecraft:\n    material: STONE\n', 'E:/tmp/item.yml');
assert.match(sr.generateDocument(item), /demo:/);

const json = sr.parse('{"demo":{"name":"x"}}', 'E:/tmp/demo.json');
assert.deepEqual(JSON.parse(sr.generateDocument(json)).demo.name, 'x');
const bomJson = sr.parse('\uFEFF{"demo":{"name":"x"}}', 'E:/tmp/demo.json');
assert.equal(bomJson.data.demo.name, 'x');

const toml = sr.parse('[demo]\nname = "x"\n', 'E:/tmp/demo.toml');
assert.match(sr.generateDocument(toml), /\[demo\]/);
assert.throws(() => sr.generateDocument({ data: { demo: null }, format: 'toml' }), /TOML 不支持 null/);
const typedToml = sr.parse('hex = 0xFF\noct = 0o755\nbin = 0b1010\ndate = 2024-01-02\ntime = 12:34:56\ndatetime = 2024-01-02T12:34:56Z\n', 'E:/tmp/typed.toml');
assert.equal(typedToml.data.hex, 255);
assert.equal(sr.parse('hex = +0xFF\nneg = -0xFF\n', 'E:/tmp/signed.toml').data.hex, 255);
const bigToml = sr.parse('value = 9007199254740993\n', 'E:/tmp/big.toml');
assert.equal(bigToml.data.value.value, '9007199254740993');
assert.match(sr.generateDocument(bigToml), /9007199254740993/);
assert.equal(typedToml.data.oct, 493);
assert.equal(typedToml.data.bin, 10);
assert.match(sr.generateDocument(typedToml), /date = 2024-01-02/);
assert.match(sr.generateDocument(typedToml), /datetime = 2024-01-02T12:34:56Z/);
typedToml.data.date.value = '2024-01-03';
assert.match(sr.generateDocument(typedToml), /date = 2024-01-03/);

const validRecipe = sr.parse('demo:\n  type: CRAFTING\n  format: SHAPED\n  pattern: ["X"]\n  ingredients:\n    X: minecraft:stone\n  result:\n    id: minecraft:stone\n    count: 1\n', 'E:/tmp/recipes/demo.yml');
assert.equal(sr.validate(validRecipe).length, 0);
assert.match(sr.generateDocument(validRecipe), /minecraft:stone/);
const invalidRecipe = sr.parse('demo:\n  type: FURNACE\n  ingredient: minecraft:stone\n  result:\n    id: minecraft:stone\n    count: 0\n  cookingTime: -1\n', 'E:/tmp/recipes/demo.yml');
assert.ok(sr.validate(invalidRecipe).some((message) => message.includes('count')));
assert.ok(sr.validate(invalidRecipe).some((message) => message.includes('cookingTime')));
const invalidPattern = sr.parse('demo:\n  type: CRAFTING\n  format: BAD\n  pattern: ["X"]\n  ingredients: {}\n  result:\n    id: minecraft:stone\n', 'E:/tmp/recipes/demo.yml');
assert.ok(sr.validate(invalidPattern).some((message) => message.includes('未在 ingredients')));
const validScript = sr.parse('demo:\n  type: CRAFTING\n  pattern: ["X"]\n  ingredients:\n    X: minecraft:stone\n  result:\n    id: minecraft:stone\n    function:\n      type: command\n      command: say hi\n', 'E:/tmp/recipes/demo.yml');
assert.equal(sr.validate(validScript).length, 0);
const badScript = sr.parse('demo:\n  type: CRAFTING\n  pattern: ["X"]\n  ingredients:\n    X: minecraft:stone\n  result:\n    id: minecraft:stone\n    function:\n      type: unknown\n      script: nope\n', 'E:/tmp/recipes/demo.yml');
assert.ok(sr.validate(badScript).some((message) => message.includes('result.function')));
const scriptEntry = sr.parse('demo:\n  type: graaljs\n  script: |\n    return 1\n', 'E:/tmp/scripts/demo.yml');
assert.equal(sr.validate(scriptEntry).length, 0);
const defaultScript = sr.parse('demo:\n  script: |\n    return 1\n', 'E:/tmp/scripts/demo.yml');
assert.equal(sr.validate(defaultScript).length, 0);
const customEvent = sr.parse('onPlayerDeath:\n  class: PlayerDeathEvent\n  priority: NORMAL\n  accept-cancelled: false\n  item-source: [main-hand, off-hand]\n', 'E:/Sertraline/Sertraline/project/common-files/src/main/resources/custom-events.yml');
assert.equal(customEvent.category, 'custom-events');
assert.equal(sr.validate(customEvent).length, 0);
const badItem = sr.parse('demo:\n  xbuilder:\n    material: 123\n', 'E:/Sertraline/Sertraline/project/common-files/src/main/resources/workspace/demo.yml');
assert.ok(sr.validate(badItem).some((message) => message.includes('material')));
const mockContainer = { innerHTML: '', addEventListener() {} };
sr.render('E:/Sertraline/Sertraline/project/common-files/src/main/resources/workspace/demo.yml', 'demo:\n  xbuilder:\n    material: STONE\n    name: Test\n    lore: [hello]\n  common:\n    disable-crafting: true\n', mockContainer);
assert.match(mockContainer.innerHTML, /sr-tab/);
assert.match(mockContainer.innerHTML, /Material/);
assert.match(mockContainer.innerHTML, /Name/);
assert.match(mockContainer.innerHTML, /Lore/);
assert.match(mockContainer.innerHTML, /Common/);
assert.match(mockContainer.innerHTML, /data-sr-open-nested="sertraline"/);
assert.match(mockContainer.innerHTML, /data-sr-nested-key="vals"/);
assert.match(mockContainer.innerHTML, /data-sr-nested-key="vars"/);
const flagsContainer = { innerHTML: '', addEventListener() {} };
sr.render('E:/Sertraline/Sertraline/project/common-files/src/main/resources/workspace/demo.yml', 'demo:\n  xbuilder:\n    flags: [HIDE_ENCHANTS, HIDE_DYE]\n', flagsContainer);
assert.match(flagsContainer.innerHTML, /data-sr-open-flags="xbuilder"/);
assert.match(flagsContainer.innerHTML, /data-sr-flags-key="flags"/);
assert.doesNotMatch(flagsContainer.innerHTML, /data-sr-flag-value=/);
assert.doesNotMatch(flagsContainer.innerHTML, /data-sr-kind="enum-list"/);
assert.doesNotMatch(flagsContainer.innerHTML, /Enable field/);
const aliasContainer = { innerHTML: '', addEventListener() {} };
const aliasYaml = `demo:
  sertraline:
    val: {title: Hello}
    var: {count: 1}
    dynamic: {roll: "random 1 to 6"}
    keepContext: [killer]
    action:
      onAttack: []
  xbuilder:
    material: STONE
    custom-model-data: 12
`;
sr.render('E:/Sertraline/Sertraline/project/common-files/src/main/resources/workspace/alias.yml', aliasYaml, aliasContainer);
assert.match(aliasContainer.innerHTML, /data-sr-nested-key="val"/);
assert.match(aliasContainer.innerHTML, /data-sr-nested-key="var"/);
assert.match(aliasContainer.innerHTML, /data-sr-path="\[&quot;sertraline&quot;,&quot;keepContext&quot;,0\]"/);
assert.match(aliasContainer.innerHTML, /data-sr-actions-key="action"/);
assert.match(aliasContainer.innerHTML, /custom-model-data/);
const hiddenContainer = { innerHTML: '', addEventListener() {} };
const hiddenYaml = `demo:
  chotenatb:
    attack_damage: 1
  eco:
    rarity: rare
  xbuilder:
    material: STONE
`;
sr.render('E:/Sertraline/Sertraline/project/common-files/src/main/resources/workspace/hidden.yml', hiddenYaml, hiddenContainer);
assert.doesNotMatch(hiddenContainer.innerHTML, /Choten attribute bridge|EcoItems/);
const componentContainer = { innerHTML: '', addEventListener() {} };
sr.render('E:/Sertraline/Sertraline/project/common-files/src/main/resources/workspace/demo.yml', 'demo:\n  minecraft:\n    custom_name: hello\n    enchantments:\n      minecraft:sharpness: 5\n    lore: null\n', componentContainer);
assert.match(componentContainer.innerHTML, /custom_name/);
assert.match(componentContainer.innerHTML, /enchantments/);
assert.match(componentContainer.innerHTML, /移除自带组件|Remove built-in component/);
const invalidGemYaml = `demo:
  sertraline:
    gem:
      color: red
      modify-data:
        sertraline:
          vars:
            power: "list_remove:first"
    gem-slots:
      bad.slot:
        gem-color: "["
`;
const invalidGem = sr.parse(invalidGemYaml, 'E:/Sertraline/Sertraline/project/common-files/src/main/resources/workspace/invalid-gem.yml');
assert.ok(sr.validate(invalidGem).some((message) => message.includes('list_remove')));
assert.ok(sr.validate(invalidGem).some((message) => message.includes('gem-color')));
assert.ok(sr.validate(invalidGem).some((message) => message.includes('插槽 ID')));
const visualContainer = { innerHTML: '', addEventListener() {} };
sr.render('E:/Sertraline/Sertraline/project/common-files/src/main/resources/workspace/demo.yml', 'demo:\n  visual:\n    material: DIAMOND\n    auto_name: "<red>Demo</red>"\n    auto_lore: [Line one]\n    auto_custom_model_data: 12\n    auto_model: minecraft:item/demo\n    item_model: minecraft:item/demo\n', visualContainer);
assert.match(visualContainer.innerHTML, /auto_name/);
assert.match(visualContainer.innerHTML, /item_model/);
assert.doesNotMatch(visualContainer.innerHTML, /No Minecraft Wiki schema is registered for this component.*material/s);
const aliasComponentContainer = { innerHTML: '', addEventListener() {} };
sr.render('E:/Sertraline/Sertraline/project/common-files/src/main/resources/workspace/demo.yml', 'demo:\n  visual:\n    name: Alias name\n    enchants:\n      minecraft:sharpness: 5\n', aliasComponentContainer);
assert.match(aliasComponentContainer.innerHTML, /custom_name/);
assert.match(aliasComponentContainer.innerHTML, /enchantments/);
assert.doesNotMatch(aliasComponentContainer.innerHTML, /No Minecraft Wiki schema is registered/);
const invalidComponent = sr.parse('demo:\n  minecraft:\n    damage: not-a-number\n', 'E:/Sertraline/Sertraline/project/common-files/src/main/resources/workspace/invalid-component.yml');
assert.ok(sr.validate(invalidComponent).some((message) => message.includes('minecraft.damage')));
const extendedContainer = { innerHTML: '', addEventListener() {} };
const extendedYaml = 'demo:\n' +
  '  xbuilder:\n' +
  '    skull: Notch\n' +
  '    contents:\n' +
  '      "0":\n' +
  '        material: PAPER\n' +
  '        amount: 2\n' +
  '    book:\n' +
  '      author: Sertraline\n' +
  '      pages: [one, two]\n' +
  '    map:\n' +
  '      view:\n' +
  '        center: {x: 1, z: 2}\n' +
  '    firework:\n' +
  '      burst:\n' +
  '        flicker: true\n' +
  '  mmo:\n' +
  '    attack-speed: "1.5"\n' +
  '    magic-damage: "5%"\n' +
  '  attribute-modifiers:\n' +
  '    - id: demo:test\n' +
  '      type: demo:might\n' +
  '      amount: {type: js, script: "return 1"}\n' +
  '      operation: minecraft:add_value\n' +
  '      slot: main_hand\n' +
  '      conditions: ["player.isSneaking()"]\n' +
  '      update_interval: 10\n';
sr.render('E:/Sertraline/Sertraline/project/common-files/src/main/resources/workspace/extended.yml', extendedYaml, extendedContainer);
assert.match(extendedContainer.innerHTML, /skull/);
assert.match(extendedContainer.innerHTML, /trim/);
assert.match(extendedContainer.innerHTML, /contents/);
assert.match(extendedContainer.innerHTML, /data-sr-open-nested="xbuilder"/);
assert.match(extendedContainer.innerHTML, /magic-damage/);
assert.match(extendedContainer.innerHTML, /conditions/);
const customModelList = sr.parse('demo:\n  xbuilder:\n    custom-model-data: [1.5, 2.5]\n', 'E:/Sertraline/Sertraline/project/common-files/src/main/resources/workspace/custom-model-data.yml');
assert.equal(sr.validate(customModelList).length, 0);
const attributeModifier = sr.parse('demo:\n  attribute-modifiers:\n    - id: demo:test\n      type: demo:might\n      amount: {type: js, script: "return 1"}\n      operation: minecraft:add_value\n      slot: main_hand\n      conditions: ["player.isSneaking()"]\n      update_interval: 10\n', 'E:/Sertraline/Sertraline/project/common-files/src/main/resources/workspace/attribute-modifier.yml');
assert.equal(sr.validate(attributeModifier).length, 0);
assert.equal(sr.detectFileType('debug: true\\n', 'E:/OtherPlugin/src/main/resources/workspace/config.yml'), 'unknown');
assert.match(fs.readFileSync(path.join(__dirname, '..', 'sertraline-interpreter.js'), 'utf8'), /data-sr-schema-remove/);
const stationEntry = sr.parse('demo:\n  display:\n    title: Demo\n    key: I\n', 'E:/Sertraline/Sertraline/project/common-files/src/main/resources/crafting-stations/demo.yml');
assert.equal(sr.validate(stationEntry).length, 0);
const emptyStation = sr.parse('demo: {}\n', 'E:/Sertraline/Sertraline/project/common-files/src/main/resources/crafting-stations/demo.yml');
assert.ok(sr.validate(emptyStation).some((message) => message.includes('display')));

const sourceRoot = 'E:/Sertraline/Sertraline/project/common-files/src/main/resources';
let sourceFiles = [];
function walk(dir) {
  let entries;
  try { entries = fs.readdirSync(dir, { withFileTypes: true }); } catch (_) { return; }
  for (const entry of entries) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(full);
    else if (/^(config|experimental|manager|custom-events)\.yml$/i.test(entry.name) || /\.(ya?ml|json|toml|tml|conf)$/i.test(entry.name) && /[\\/](workspace|tiers|levels|types|recipes|attributes|lore-formats|crafting-stations|global-listeners|scripts|templates|settings|custom-events)[\\/]/i.test(full)) sourceFiles.push(full);
  }
}
walk(sourceRoot);
if (!sourceFiles.length) throw new Error('未找到 Sertraline 示例资源: ' + sourceRoot);
let parsed = 0;
for (const file of sourceFiles) {
  const text = fs.readFileSync(file, 'utf8');
  try {
    const document = sr.parse(text, file);
    const container = { innerHTML: '', addEventListener() {} };
    const rendered = sr.render(file, text, container);
    if (rendered.entryMode) {
      for (let i = 1; i < Object.keys(rendered.data).length; i++) {
        rendered.entryIndex = i;
        container._srRenderFn();
      }
    }
    assert.deepEqual(rendered.data, document.data, 'Rendering changed ' + file);
    const validation = sr.validate(document);
    if (validation.length) throw new Error(validation.join('\n'));
    // Comment-only YAML returns a VM-local empty object. Normalize the realm before comparing.
    assert.deepEqual(structuredClone(sr.parse(sr.generateDocument(rendered), file).data), structuredClone(document.data), 'Round trip changed ' + file);
    parsed++;
  } catch (e) { throw new Error(String(file) + ': ' + e.message); }
}
// Key-set parity alone cannot catch keys placed under the wrong YAML section.
const interpreterSource = fs.readFileSync(path.join(__dirname, '..', 'sertraline-interpreter.js'), 'utf8');
const itemKeys = [...new Set([...interpreterSource.matchAll(/_itemT\('([^']+)'\s*[,)]/g)].map((match) => match[1]))];
for (const language of ['zh_cn', 'zh_tw', 'en_us', 'de_de', 'es_es', 'fr_fr', 'ko_kr', 'ru_ru']) {
  const dictionary = yaml.load(fs.readFileSync(path.join(__dirname, '..', 'locales', language + '.yml'), 'utf8'));
  for (const key of itemKeys) {
    const value = key.split('.').reduce((value, part) => value && Object.hasOwn(value, part) ? value[part] : undefined, dictionary.sertraline.item);
    assert.equal(typeof value, 'string', language + ': missing sertraline.item.' + key);
    assert.ok(value.trim(), language + ': empty sertraline.item.' + key);
  }
}
console.log('Sertraline regression OK (' + parsed + '/' + sourceFiles.length + ' source files parsed; ' + itemKeys.length + ' UI keys checked in 8 languages)');
