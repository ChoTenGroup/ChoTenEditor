const fs = require('node:fs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { app, BrowserWindow } = require('electron');
const assert = require('node:assert/strict');
const ROOT = path.resolve(__dirname, '..');
const TEMP = path.join(ROOT, '_ce_tmp');
fs.mkdirSync(TEMP, { recursive: true });
const fixture = fs.mkdtempSync(path.join(TEMP, 'attribute-ui-'));
let win;
function cleanup() {
  if (win && !win.isDestroyed()) win.destroy();
  const relative = path.relative(TEMP, fixture);
  if (relative.startsWith('attribute-ui-') && !relative.startsWith('..') && !path.isAbsolute(relative)) {
    fs.rmSync(fixture, { recursive: true, force: true });
  }
}
const js = code => win.webContents.executeJavaScript(code, true);
async function main() {
  await app.whenReady();
  win = new BrowserWindow({ width: 1100, height: 820, show: false, webPreferences: { contextIsolation: false, nodeIntegration: true } });
  const scripts = [
    'node_modules/js-yaml/dist/js-yaml.min.js', 'craftengine-schemas.js', 'ce-cekeys.js', 'ce-diag.js', 'craftengine-interpreter.js',
    'window-manager.js', 'ce-expression-editor.js'
  ];
  const styles = ['styles.css', 'window-manager.css', 'ce-expression-editor.css'];
  const html = '<!DOCTYPE html><meta charset="utf-8"><body><div id="form"></div>' +
    styles.map(file => '<link rel="stylesheet" href="' + pathToFileURL(path.join(ROOT, file)).href + '">').join('') +
    scripts.map(file => '<script src="' + pathToFileURL(path.join(ROOT, file)).href + '"></script>').join('');
  const htmlPath = path.join(fixture, 'test.html');
  fs.writeFileSync(htmlPath, html, 'utf8');
  await win.loadFile(htmlPath);

  const yaml = [
    'attributes:',
    '  demo:derived:',
    '    derived: "demo:base * 2"',
    '    entities: [minecraft:player]',
    '  demo:base:',
    '    base: 5',
    '  demo:native:',
    '    base:',
    '      type: vanilla',
    '      attribute: minecraft:max_health',
    '  demo:sync:',
    '    base: 1',
    '    sync:',
    '      - target: minecraft:max_health',
    '        operation: add_value',
    '        value:',
    '          type: expression',
    '          expression: value + base',
    'attribute_operations:',
    '  demo:cap:',
    '    expression: MIN(current + amount, base * 2)',
    'damage_rules:',
    '  minecraft:player_attack:',
    '    - formula:',
    '        type: expression',
    '        expression: "damage + <attacker_attr:demo:base>"',
    ''
  ].join('\n');
  const state = await js(`(() => {
    document.body.classList.add('ce-element-picker');
    const host=document.getElementById('form');
    const parsed=CraftEngineInterpreter.render('E:/fixture/resources/demo/configuration/attributes.yml',${JSON.stringify(yaml)},host);
    window.__attributeTest={host,parsed};
    return {error:parsed.error||null, sections:parsed.sections.map(s=>s.base)};
  })()`);
  assert.equal(state.error, null, 'configuration should parse');

  const lists = await js(`(() => ({
    vanilla: CraftEngineInterpreter.datalistSize('vanillaAttributes'),
    target: CraftEngineInterpreter.datalistSize('entityTargets'),
    vanillaHasModern: !!document.querySelector('#ce-dl-vanillaAttributes option[value="minecraft:armor"]'),
    vanillaHasLegacy: !!document.querySelector('#ce-dl-vanillaAttributes option[value="minecraft:generic.armor"]'),
    targetHasEntity: !!document.querySelector('#ce-dl-entityTargets option[value="minecraft:zombie"]'),
    targetHasTag: !!document.querySelector('#ce-dl-entityTargets option[value="#minecraft:skeletons"]')
  }))()`);
  assert.ok(lists.vanilla >= 60 && lists.target >= 100, 'static attribute/entity suggestions should be populated');
  assert.ok(lists.vanillaHasModern && lists.vanillaHasLegacy, 'modern and legacy vanilla IDs should be suggested');
  assert.ok(lists.targetHasEntity && lists.targetHasTag, 'entity IDs and entity tags should be suggested');
  await js(`(() => {
    window.CEMCAssets = {
      status: () => ({ state: 'ready' }),
      onReady: () => {},
      listFor: kind => kind === 'attributes' ? ['minecraft:future_attribute'] : (kind === 'entities' ? ['minecraft:future_entity'] : [])
    };
    CraftEngineInterpreter.refreshAssetLists();
  })()`);
  const dynamicLists = await js(`(() => ({
    vanillaAttribute: !!document.querySelector('#ce-dl-vanillaAttributes option[value="minecraft:future_attribute"]'),
    entity: !!document.querySelector('#ce-dl-entityTargets option[value="minecraft:future_entity"]'),
    tag: !!document.querySelector('#ce-dl-entityTargets option[value="#minecraft:skeletons"]')
  }))()`);
  assert.ok(dynamicLists.vanillaAttribute, 'game resource attributes merge into vanilla suggestions');
  assert.ok(dynamicLists.entity && dynamicLists.tag, 'game entity registry merges without dropping tag suggestions');

  await js(`(() => {
    const {host,parsed}=window.__attributeTest;
    const si=parsed.sections.findIndex(s=>s.base==='attributes');
    host._ceUi.section=si;host._ceUi.entry=0;host._ceRenderFn();
    document.querySelector('[data-action="ce-add-entry"]').click();
    document.querySelector('#ce-add-ns').value='';
    document.querySelector('#ce-add-path').value='uses_prompt_namespace';
    document.querySelector('#ce-add-confirm').click();
  })()`);
  const fallbackNamespaceKey = await js(`window.__attributeTest.parsed.sections.find(s=>s.base==='attributes').entries.map(e=>e.key).find(key=>key==='kangelitem:uses_prompt_namespace') || ''`);
  assert.equal(fallbackNamespaceKey, 'kangelitem:uses_prompt_namespace', 'blank namespace uses the suggested placeholder');

  await js(`(() => {
    const {host,parsed}=window.__attributeTest;
    const si=parsed.sections.findIndex(s=>s.base==='attributes');
    host._ceUi.section=si;host._ceUi.entry=0;host._ceRenderFn();
    host.querySelector('[data-action="ce-add-entry"]').click();
    document.querySelector('#ce-add-ns').value='my-pack.v2';
    document.querySelector('#ce-add-path').value='valid_namespace';
    document.querySelector('#ce-add-confirm').click();
  })()`);
  const validNamespaceKey = await js(`window.__attributeTest.parsed.sections.find(s=>s.base==='attributes').entries.map(e=>e.key).find(key=>key==='my-pack.v2:valid_namespace') || ''`);
  assert.equal(validNamespaceKey, 'my-pack.v2:valid_namespace', 'attribute IDs accept CraftEngine-supported dots and hyphens in namespaces');
  await js(`(() => {
    const {host,parsed}=window.__attributeTest;
    const si=parsed.sections.findIndex(s=>s.base==='attributes');
    const ei=parsed.sections[si].entries.findIndex(e=>e.key==='my-pack.v2:valid_namespace');
    host._ceUi.section=si;host._ceUi.entry=ei;host._ceRenderFn();
    const key=host.querySelector('[data-ce-field="__key__"]');
    key.value='my.pack-2:renamed_attribute';
    key.dispatchEvent(new Event('change',{bubbles:true}));
  })()`);
  const renamedNamespaceKey = await js(`window.__attributeTest.parsed.sections.find(s=>s.base==='attributes').entries.map(e=>e.key).find(key=>key==='my.pack-2:renamed_attribute') || ''`);
  assert.equal(renamedNamespaceKey, 'my.pack-2:renamed_attribute', 'attribute IDs with valid namespaces can be renamed visually');
  const opened = await js(`(() => {
    const {host,parsed}=window.__attributeTest;
    const si=parsed.sections.findIndex(s=>s.base==='attributes');
    host._ceUi.section=si;host._ceUi.entry=2;host._ceRenderFn();
    const native=document.querySelector('input[data-sf-path="base.attribute"]');
    const nativeList=native&&native.getAttribute('list');
    host._ceUi.entry=3;host._ceRenderFn();
    const target=document.querySelector('input[data-sf-path="sync.0.target"]');
    const targetList=target&&target.getAttribute('list');
    host._ceUi.entry=0;host._ceRenderFn();
    const editor=document.querySelector('[data-sf-action="expression-edit"][data-sf-context="derived"]');
    editor.click();
    return {
      nativeList:nativeList,
      targetList:targetList,
      entityPicker:document.querySelector('[data-sf-picker="entityTargets"]')!==null,
      initial:document.querySelector('#cee-source')?.value,
      attrOptions:Array.from(document.querySelectorAll('#cee-attribute option')).map(o=>o.value)
    };
  })()`);
  assert.equal(opened.nativeList, 'ce-dl-vanillaAttributes', 'vanilla attribute fields use the static vanilla list');
  assert.equal(opened.targetList, 'ce-dl-vanillaAttributes', 'sync targets use the static vanilla list');
  assert.ok(opened.entityPicker, 'applicable entity fields expose an ID/tag picker');
  assert.equal(opened.initial, 'demo:base * 2', 'derived expression opens with its saved value');
  assert.ok(opened.attrOptions.includes('demo:base'), 'derived editor offers other configured attributes');

  await js(`(() => {
    const select=document.querySelector('#cee-attribute');select.value='demo:base';
    document.querySelector('[data-cee-attribute="derived"]').click();
    document.querySelector('#cee-save').click();
  })()`);
  const written = await js(`window.__attributeTest.parsed.sections.find(s=>s.base==='attributes').entries[0].data.derived`);
  assert.equal(written, 'demo:base * 2 demo:base ', 'visual attribute insertion saves back to the selected field');

  await js(`(() => {
    const {host,parsed}=window.__attributeTest;
    host._ceUi.entry=2;host._ceRenderFn();
    document.querySelector('[data-sf-action="expression-edit"][data-sf-context="value"]').click();
  })()`);
  const valueTokens = await js(`Array.from(document.querySelectorAll('.cee-tools [data-cee-insert]')).map(b=>b.getAttribute('data-cee-insert'))`);
  assert.ok(valueTokens.includes('value'), 'value expression context exposes its variable');
  await js(`document.querySelector('#cee-cancel').click()`);

  await js(`(() => {
    const {host,parsed}=window.__attributeTest;
    const si=parsed.sections.findIndex(s=>s.base==='attributes');
    host._ceUi.section=si;host._ceUi.entry=3;host._ceRenderFn();
    document.querySelector('[data-sf-action="expression-edit"][data-sf-context="sync"]').click();
  })()`);
  const syncTokens = await js(`Array.from(document.querySelectorAll('.cee-tools [data-cee-insert]')).map(b=>b.getAttribute('data-cee-insert'))`);
  assert.ok(syncTokens.includes('value') && syncTokens.includes('base'), 'sync expressions expose value and base');
  await js(`document.querySelector('#cee-cancel').click()`);

  await js(`(() => {
    const {host,parsed}=window.__attributeTest;
    host._ceUi.section=parsed.sections.findIndex(s=>s.base==='attribute_operations');
    host._ceUi.entry=0;host._ceRenderFn();
    document.querySelector('[data-sf-action="expression-edit"][data-sf-context="operation"]').click();
  })()`);
  const operationTokens = await js(`Array.from(document.querySelectorAll('.cee-tools [data-cee-insert]')).map(b=>b.getAttribute('data-cee-insert'))`);
  assert.ok(operationTokens.includes('base') && operationTokens.includes('current') && operationTokens.includes('amount'), 'custom operations expose all documented variables');
  await js(`document.querySelector('#cee-cancel').click()`);

  await js(`(() => {
    const {host,parsed}=window.__attributeTest;
    host._ceUi.section=parsed.sections.findIndex(s=>s.base==='damage_rules');
    host._ceUi.entry=0;host._ceRenderFn();
    document.querySelector('[data-sf-action="expression-edit"][data-sf-context="damage"]').click();
  })()`);
  const damageTokens = await js(`Array.from(document.querySelectorAll('.cee-tools [data-cee-insert]')).map(b=>b.getAttribute('data-cee-insert'))`);
  assert.ok(damageTokens.includes('damage') && damageTokens.includes('shoot_force'), 'damage formulas expose documented combat variables');
  assert.ok(await js(`document.querySelector('[data-cee-attribute="attacker"]') && document.querySelector('[data-cee-attribute="victim"]')`), 'damage formula editor exposes attacker/victim attribute insertion');
  await js(`document.querySelector('#cee-cancel').click()`);

  await js(`(() => {
    const {host,parsed}=window.__attributeTest;
    host._ceUi.section=parsed.sections.findIndex(s=>s.base==='attributes');
    host._ceUi.entry=2;host._ceRenderFn();
    document.querySelector('[data-sf-action="expression-edit"][data-sf-context="value"]').click();
    const source=document.querySelector('#cee-source');source.value='value * 2';source.dispatchEvent(new Event('input'));
    parsed.sections[host._ceUi.section].entries[host._ceUi.entry].data.base.transform='value + 3';
    document.querySelector('#cee-save').click();
  })()`);
  const stale = await js(`({
    value:window.__attributeTest.parsed.sections.find(s=>s.base==='attributes').entries[2].data.base.transform,
    status:document.querySelector('#cee-status').textContent
  })`);
  assert.equal(stale.value, 'value + 3', 'stale editor cannot overwrite a changed field');
  assert.ok(stale.status, 'stale expression apply gives visible feedback');
  await js(`document.querySelector('#cee-cancel').click()`);

  const compatibility = {
    attribute: {
      base: {
        base: {
          type: 'craftengine:vanilla',
          attribute: 'minecraft:armor',
          transform: { expression: 'value * 2' }
        },
        operations: ['demo:cap'],
        sync: {
          target: 'minecraft:max_health',
          operation: 'ADD_VALUE',
          value: { expression: 'value + base' }
        }
      },
      derived: { derived: { expression: 'demo:base > 2' } }
    },
    'attribute-operation': { cap: { expression: 'current + amount' } },
    'equipment-set': {
      guardian: {
        pieces: {
          2: {
            'potion-effect': {
              type: 'minecraft:night_vision',
              condition: { type: 'expression', expression: '1' },
              'show-icon': false
            }
          }
        }
      }
    },
    'damage-rule': {
      player_attack: [
        {
          target: 'minecraft:zombie',
          formula: { expression: 'IF(damage < 2, 1e-3, <attacker_attr:demo:base>)' },
          'post-effect': {
            type: 'craftengine:potion_effect',
            target: 'causing-entity',
            'potion-effect': 'minecraft:poison',
            duration: { type: 'uniform', min: 20, max: 40 },
            amplifier: '<attacker_attr:demo:base>'
          }
        },
        {
          formula: {
            type: 'composition',
            parts: {
              'first.part': { type: 'js', script: 'demo:combat/damage', args: ['2', 'true'] },
              second: 'damage * 2',
              third: 'damage'
            }
          }
        }
      ],
      arrow: { formula: 'damage' },
      mob_attack: [{ formula: 'damage' }, { formula: 'damage' }]
    },
    items: {
      'demo:sword': {
        settings: {
          attribute_modifiers: {
            type: 'demo:base',
            id: 'demo:sword',
            amount: { type: 'expression', expression: '1 + <arg:item.random.bonus:0>' },
            operation: 'demo:cap',
            slot: 'mainhand'
          }
        },
        data: {
          attributes: [{
            type: 'attack_speed',
            amount: { type: 'uniform', min: 0.5, max: 1 },
            operation: 'add_multiplied_total',
            id: 'demo:sword/speed',
            slot: 'mainhand'
          }, {
            type: 'attack_damage',
            amount: 2,
            operation: 'add_value',
            id: 'demo:sword/damage',
            slot: 'main_hand'
          }, {
            type: 'armor',
            amount: 1,
            operation: 'add_value',
            id: 'demo:sword/armor',
            slot: 'boots'
          }]
        }
      }
    }
  };
  await js('window.__compatibilityInput = ' + JSON.stringify(compatibility));
  const checked = await js(`(() => {
    const host = document.getElementById('form');
    host._ceUi = { section: 0, entry: 0 };
    const file = 'E:/fixture/resources/demo/configuration/attributes.yml';
    const parsed = CraftEngineInterpreter.render(file, jsyaml.dump(window.__compatibilityInput), host);
    const select = (base, entry = 0) => {
      host._ceUi.section = parsed.sections.findIndex(section => section.base === base);
      host._ceUi.entry = entry;
      host._ceRenderFn();
    };
    const atPath = (selector, path) => Array.from(host.querySelectorAll(selector)).find(element => element.dataset.sfPath === path);
    const field = path => atPath('[data-sf-kind="field"]', path);
    const pick = path => atPath('[data-sf-action="union-set"]', path);
    const change = (element, value) => {
      element.value = value;
      element.dispatchEvent(new Event('change', { bubbles: true }));
    };
    const hasOption = (list, value) => Array.from(document.querySelectorAll('#ce-dl-' + list + ' option')).some(option => option.value === value);
    const lines = (...values) => values.join(String.fromCharCode(10));
    const result = {};
    select('attributes');
    result.transform = field('base.transform.expression').value;
    result.sync = [field('sync.operation').value, field('sync.value.expression').value];
    result.customOperation = hasOption('attributeOperationIds', 'demo:cap');
    change(field('operations'), '');
    change(pick('base.transform'), '__scalar');
    select('attributes', 1);
    field('derived.expression').parentElement.querySelector('[data-sf-action="expression-edit"]').click();
    result.attributeChoices = Array.from(document.querySelectorAll('#cee-attribute option')).map(option => option.value);
    document.querySelector('#cee-cancel').click();
    change(pick('derived'), '__scalar');
    change(pick('derived'), 'expression');

    select('equipment_sets');
    const setPotion = 'pieces.2.potion-effect';
    result.potion = [field(setPotion + '.type').value, field(setPotion + '.condition.expression').value, field(setPotion + '.show-icon').checked];
    change(field(setPotion + '.condition.expression'), '2');
    host.querySelector('[data-sf-action="map-add"]').click();
    const tier = host.querySelector('[data-sf-kind="map-key"][data-sf-okey="1"]');
    change(tier, '0');
    result.invalidTier = tier.classList.contains('ce-invalid');
    change(tier, '02');
    result.duplicateTier = tier.classList.contains('ce-invalid');
    change(tier, '4');

    select('damage_rules');
    result.damageKey = host.querySelector('[data-ce-field="__key__"]').getAttribute('list');
    const formula = '__whole__.0.formula.expression';
    const effect = '__whole__.0.post-effect';
    result.effect = [field(effect + '.target').value, jsyaml.load(field(effect + '.duration').value), jsyaml.load(field(effect + '.amplifier').value)];
    change(field('__whole__.0.target'), '');
    change(field(effect + '.duration'), lines('type: uniform', 'min: 40', 'max: 60'));
    field(formula).parentElement.querySelector('[data-sf-action="expression-edit"]').click();
    result.tokens = Array.from(document.querySelectorAll('.cee-preview-token')).map(token => token.textContent);
    document.querySelector('#cee-source').value = 'damage + 4';
    document.querySelector('#cee-save').click();
    const args = field('__whole__.1.formula.parts.first' + String.fromCharCode(92) + '.part.args');
    result.args = jsyaml.load(args.value);
    change(args, '[broken');
    result.invalidArgs = args.classList.contains('ce-invalid');
    change(args, lines('- "3"', '- "false"'));
    change(host.querySelector('[data-sf-kind="map-key"][data-sf-okey="first.part"]'), 'renamed.part');
    select('damage_rules', 1);
    result.singleRule = field('__whole__.formula').value;
    host.querySelector('[data-action="ce-add-entry"]').click();
    result.damagePicker = document.querySelector('#ce-add-path').getAttribute('list');
    document.querySelector('#ce-add-path').value = 'fall';
    document.querySelector('#ce-add-confirm').click();
    select('damage_rules', 2);
    field('__whole__.0.formula').parentElement.querySelector('[data-sf-action="expression-edit"]').click();
    document.querySelector('#cee-source').value = 'damage * 2';
    host.querySelector('[data-sf-action="list-move"][data-sf-idx="0"][data-sf-dir="down"]').click();
    document.querySelector('#cee-save').click();
    result.movedRuleStatus = document.querySelector('#cee-status').textContent;
    document.querySelector('#cee-cancel').click();

    select('items');
    const vanillaType = field('data.attributes.0.type');
    const vanillaModifier = field('data.attributes.0.operation');
    const vanillaAmount = field('data.attributes.0.amount');
    const vanillaSlot = field('data.attributes.0.slot');
    const legacyVanillaSlot = field('data.attributes.1.slot');
    const aliasedVanillaSlot = field('data.attributes.2.slot');
    result.vanillaModifier = {
      typeList: vanillaType && vanillaType.getAttribute('list'),
      hasVanillaAttributeSuggestion: !!document.querySelector('#ce-dl-vanillaAttributes option[value="minecraft:future_attribute"]'),
      operation: vanillaModifier && vanillaModifier.value,
      operationChoices: vanillaModifier ? Array.from(vanillaModifier.options).map(option => option.value) : [],
      amount: vanillaAmount ? jsyaml.load(vanillaAmount.value) : null,
      slotList: vanillaSlot && vanillaSlot.getAttribute('list'),
      slotValue: vanillaSlot && vanillaSlot.value,
      legacySlotValue: legacyVanillaSlot && legacyVanillaSlot.value,
      aliasedSlotValue: aliasedVanillaSlot && aliasedVanillaSlot.value,
      hasLegacySlotSuggestion: !!document.querySelector('#ce-dl-vanillaAttributeModifierSlots option[value="main_hand"]'),
      hasSlotAliasSuggestion: !!document.querySelector('#ce-dl-vanillaAttributeModifierSlots option[value="boots"]')
    };
    const modifier = 'settings.attribute_modifiers';
    result.amount = jsyaml.load(field(modifier + '.amount').value);
    result.customAttribute = hasOption('customAttributes', 'demo:base') && !hasOption('customAttributes', 'minecraft:future_attribute');
    change(field(modifier + '.amount'), lines('type: uniform', 'min: 2', 'max: 5'));
    result.saved = jsyaml.load(CraftEngineInterpreter.generateYAML(parsed));
    result.diagnostics = CraftEngineInterpreter.validate(parsed, { file }).filter(issue =>
      ['badEntryId', 'notNumber', 'notInOptions', 'entryNotMap'].includes(issue.code));
    const config = CraftEngineInterpreter.render('E:/fixture/config.yml', lines('___version___: 1', 'entity: {}', 'attribute:', '  enable: false'), host);
    result.configGroup = config.sections.find(section => section.key === 'attribute').base;
    return result;
  })()`);
  assert.equal(checked.transform, 'value * 2');
  assert.deepEqual(checked.sync, ['add_value', 'value + base']);
  assert.ok(checked.customOperation && checked.customAttribute);
  assert.equal(checked.vanillaModifier.typeList, 'ce-dl-vanillaAttributes');
  assert.ok(checked.vanillaModifier.hasVanillaAttributeSuggestion, 'vanilla item modifiers offer game attribute IDs');
  assert.equal(checked.vanillaModifier.operation, 'add_multiplied_total');
  assert.deepEqual(checked.vanillaModifier.operationChoices, ['', 'add_value', 'add_multiplied_base', 'add_multiplied_total']);
  assert.deepEqual(checked.vanillaModifier.amount, { type: 'uniform', min: 0.5, max: 1 }, 'vanilla modifier Number Format values are editable');
  assert.equal(checked.vanillaModifier.slotList, 'ce-dl-vanillaAttributeModifierSlots');
  assert.equal(checked.vanillaModifier.slotValue, 'mainhand');
  assert.equal(checked.vanillaModifier.legacySlotValue, 'main_hand', 'legacy vanilla slot aliases remain visible instead of becoming blank');
  assert.equal(checked.vanillaModifier.aliasedSlotValue, 'boots', 'accepted vanilla slot aliases remain editable');
  assert.ok(checked.vanillaModifier.hasLegacySlotSuggestion && checked.vanillaModifier.hasSlotAliasSuggestion);
  assert.deepEqual(checked.attributeChoices, ['demo:base'], 'bare attribute IDs are qualified and the current attribute is excluded');
  assert.deepEqual(checked.potion, ['minecraft:night_vision', '1', false]);
  assert.ok(checked.invalidTier && checked.duplicateTier);
  assert.deepEqual(Object.keys(checked.saved['equipment-set'].guardian.pieces), ['2', '4']);
  assert.equal(checked.saved['equipment-set'].guardian.pieces[2]['potion-effect'].condition.expression, '2');
  assert.deepEqual(checked.saved.items['demo:sword'].data.attributes.map(modifier => modifier.slot), ['mainhand', 'main_hand', 'boots'], 'visual editing preserves vanilla parser slot aliases');
  assert.equal(checked.damageKey, 'ce-dl-damageTypes');
  assert.equal(checked.damagePicker, 'ce-dl-damageTypes');
  assert.deepEqual(checked.saved['damage-rule']['minecraft:fall'], []);
  assert.deepEqual(checked.effect, ['attacker', { type: 'uniform', min: 20, max: 40 }, '<attacker_attr:demo:base>']);
  assert.ok(checked.tokens.includes('<') && checked.tokens.includes('1e-3') && checked.tokens.includes('<attacker_attr:demo:base>'));
  assert.deepEqual(checked.args, ['2', 'true']);
  assert.ok(checked.invalidArgs);
  assert.equal(checked.singleRule, 'damage');
  assert.ok(checked.movedRuleStatus);
  assert.deepEqual(checked.saved['damage-rule'].mob_attack, [{ formula: 'damage' }, { formula: 'damage' }]);
  const [targeted, composed] = checked.saved['damage-rule'].player_attack;
  assert.equal(targeted.target, undefined, 'clearing target turns the rule into a default rule in the saved YAML');
  assert.deepEqual(targeted.formula, { expression: 'damage + 4' });
  assert.deepEqual(targeted['post-effect'].duration, { type: 'uniform', min: 40, max: 60 });
  assert.deepEqual(Object.keys(composed.formula.parts), ['renamed.part', 'second', 'third']);
  assert.deepEqual(composed.formula.parts['renamed.part'].args, ['3', 'false']);
  assert.equal(checked.saved.attribute.base.operations, undefined);
  assert.equal(checked.saved.attribute.base.base.transform, 'value * 2');
  assert.deepEqual(checked.saved.attribute.derived.derived, { type: 'expression', expression: 'demo:base > 2' });
  assert.deepEqual(checked.amount, compatibility.items['demo:sword'].settings.attribute_modifiers.amount);
  assert.deepEqual(checked.saved.items['demo:sword'].settings.attribute_modifiers.amount, { type: 'uniform', min: 2, max: 5 });
  assert.deepEqual(checked.saved.items['demo:sword'].data.attributes[0].amount, { type: 'uniform', min: 0.5, max: 1 });
  assert.deepEqual(checked.diagnostics, [], 'supported attribute configuration shapes should not trigger false warnings');
  assert.equal(checked.configGroup, 'config', 'the server attribute group remains a config group');

  const scanned = await js(`(async () => {
    const host = document.getElementById('form');
    const configDir = 'E:/fixture/resources/pack_folder/configuration';
    const operationFile = configDir + '/combat.yml';
    const resource = (name, path) => ({ name, path, isDirectory: false });
    window.electronAPI = {
      readdir: async path => ({ success: true, files: path === configDir ? [resource('combat.yml', operationFile)] : [] }),
      readFile: async path => {
        if (path.endsWith('/pack.yml')) return { success: true, content: jsyaml.dump({ namespace: 'actual' }) };
        if (path === operationFile) return { success: true, content: jsyaml.dump({
          'attribute-operation': { extra: { expression: 'current + amount' } },
          attribute: { strength: { base: 1 } }
        }) };
        return { success: false };
      },
      ce: { resolveProjectRoot: async () => ({ found: false }) }
    };
    await new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error('Pack scan did not complete')), 1500);
      window._ceElem.onDone(data => {
        if (!data || !data.attribute_operations.includes('actual:extra')) return;
        clearTimeout(timer);
        resolve();
      });
      host._ceUi = { section: 0, entry: 0 };
      const doc = { attributes: { active: { derived: 'actual:strength * 2' } } };
      CraftEngineInterpreter.render(configDir + '/attributes.yml', jsyaml.dump(doc), host);
    });
    host.querySelector('[data-sf-action="expression-edit"][data-sf-context="derived"]').click();
    const attributes = Array.from(document.querySelectorAll('#cee-attribute option')).map(option => option.value);
    document.querySelector('#cee-cancel').click();
    const operations = Array.from(document.querySelectorAll('#ce-dl-attributeOperationIds option')).map(option => option.value);
    return { attributes, operations };
  })()`);
  assert.deepEqual(scanned.attributes, ['actual:strength']);
  assert.ok(scanned.operations.includes('actual:extra') && scanned.operations.includes('minecraft:add_value'));

  console.log('attribute editor UI: passed');
}
main().then(() => { cleanup(); app.quit(); }).catch(error => { console.error(error); cleanup(); app.exit(1); });
