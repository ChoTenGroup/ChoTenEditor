'use strict';

const fs = require('node:fs');
const path = require('node:path');
const yaml = require('js-yaml');

const sourceRoot = path.resolve(process.argv[2] || process.env.SERTRALINE_SOURCE || 'E:/Sertraline/Sertraline');
const reference = path.join(sourceRoot, 'docs', 'reference');
const readYaml = (name) => yaml.load(fs.readFileSync(path.join(reference, name), 'utf8'));
const minecraft = readYaml('description/minecraft.yml');
const typeDescriptions = readYaml('type/typeDesc.yml');
const editor = readYaml('editor.yml');
const mappingFile = path.join(sourceRoot, 'project', 'common-files', 'src', 'main', 'resources', 'internal', 'mapping', 'mappings.yml');
const mappings = fs.existsSync(mappingFile) ? yaml.load(fs.readFileSync(mappingFile, 'utf8')) : {};
const components = {};

function modifiers(raw) {
  const found = [];
  let rest = String(raw);
  while (rest.startsWith('(')) {
    const end = rest.indexOf(')');
    if (end < 0) break;
    found.push(rest.slice(1, end));
    rest = rest.slice(end + 1);
  }
  return { found, name: rest };
}
function versionRange(mods) {
  const v = mods.find((part) => part.startsWith('VER:'));
  if (!v) return null;
  const expr = v.slice(4);
  const range = expr.match(/^(\d+)\.\.(\d+)$/);
  if (range) return { min: Number(range[1]), max: Number(range[2]) };
  const op = expr.match(/^(>=|<=|>|<|=)(\d+)$/);
  if (!op) return { expression: expr };
  return op[1] === '>=' || op[1] === '=' ? { min: Number(op[2]) }
    : op[1] === '>' ? { minExclusive: Number(op[2]) }
      : op[1] === '<=' ? { max: Number(op[2]) } : { maxExclusive: Number(op[2]) };
}
function primitive(type) {
  const up = String(type).toUpperCase();
  const def = typeDescriptions[up];
  const provider = def && def.provider;
  if (/^(INT|LONG|BYTE|SHORT|DOUBLE|FLOAT)$/.test(up)) return { kind: 'number', numberType: up.toLowerCase() };
  if (up === 'BOOLEAN') return { kind: 'boolean' };
  if (up === 'TEXT') return { kind: 'text' };
  if (up === 'COLOR') return { kind: 'color' };
  if (up === 'ANY' || up === 'NOT_SUPPORT') return { kind: 'any' };
  if (up === 'LIST') return { kind: 'list', item: { kind: 'text' } };
  if (up === 'MAP' || up === 'SECTION') return { kind: 'map', value: { kind: 'any' } };
  if (up === 'ENCHANTMENTS') return { kind: 'map', keyOptions: (def && def.element) || [], value: { kind: 'number', numberType: 'int' } };
  if (provider === 'ENUM') return { kind: 'enum', options: Array.isArray(def.element) ? def.element : [] };
  if (provider === 'SECTION') return { kind: 'object', fields: fields(def.element || {}) };
  if (provider === 'MAP') return { kind: 'map', keyOptions: def.element || [], value: primitive(def.valueType || 'ANY') };
  if (provider === 'LIST') return { kind: 'list', item: typeof def.element === 'string' ? primitive(def.element) : { kind: 'object', fields: fields(def.element || {}) } };
  if (/^LIST\|/.test(up)) return { kind: 'list', item: primitive(up.slice(5)) };
  if (/^MAP\|/.test(up)) {
    const pair = up.slice(4).split(',');
    return { kind: 'map', keyType: pair[0] || 'STRING', value: primitive(pair[1] || 'ANY') };
  }
  if (up === 'LIST_OR_STRING') return { kind: 'union', options: [{ kind: 'text' }, { kind: 'list', item: { kind: 'text' } }] };
  if (up === 'NAMESPACEID' || up === 'NAMESPACE' || up === 'UUID' || up === 'STRING' || up === 'MATERIAL' || up === 'BLOCK' || up === 'SOUND') return { kind: 'text' };
  return { kind: 'text' };
}
function descriptor(node) {
  if (typeof node === 'string') {
    if (node.startsWith('LIST|') || node.startsWith('MAP|')) return primitive(node);
    const alternatives = node.split('|');
    return alternatives.length > 1 ? { kind: 'union', options: alternatives.map(primitive) } : primitive(node);
  }
  if (Array.isArray(node)) return { kind: 'union', options: node.map(descriptor) };
  if (node && typeof node === 'object') {
    if (Object.keys(node).length === 1 && Object.prototype.hasOwnProperty.call(node, '_')) return { kind: 'map', value: descriptor(node._) };
    return { kind: 'object', fields: fields(node) };
  }
  return { kind: 'any' };
}
function fields(obj) {
  const out = [];
  for (const rawKey of Object.keys(obj || {})) {
    const parsed = modifiers(rawKey);
    const required = parsed.name.endsWith('*');
    const name = required ? parsed.name.slice(0, -1) : parsed.name;
    if (name === '_') { out.push({ key: '*', descriptor: descriptor(obj[rawKey]) }); continue; }
    const mods = parsed.found;
    const spec = { key: name, required, descriptor: descriptor(obj[rawKey]) };
    if (mods.includes('LIST') || mods.includes('MAPLIST')) spec.descriptor = { kind: 'list', item: spec.descriptor };
    if (mods.includes('OPTIONAL')) spec.optional = true;
    if (mods.includes('POSITIVE')) spec.positive = true;
    if (mods.includes('PERCENTAGE')) spec.percentage = true;
    const version = versionRange(mods);
    if (version) spec.version = version;
    if (mods.some((m) => m.startsWith('EXTRA:'))) spec.extra = true;
    out.push(spec);
  }
  return out;
}

for (const [rawKey, rawSchema] of Object.entries(minecraft)) {
  const parsed = modifiers(rawKey);
  if (!parsed.name.startsWith('minecraft:')) continue;
  const name = parsed.name.slice('minecraft:'.length).replace(/-/g, '_');
  const meta = editor['minecraft:' + name] || editor['minecraft:' + name.replace(/_/g, '-')];
  if (!meta || !(meta.tags || []).includes('COMPONENT')) continue;
  let schema = descriptor(rawSchema);
  if (parsed.found.includes('LIST')) schema = { kind: 'list', item: schema };
  components[name] = { key: name, from: meta.from || 12005, unstable: !!meta.unstable, descriptor: schema };
}

// Sertraline's checked-in reference currently stops at Minecraft 1.21.11.
// Keep its value schemas for those versions, and layer in the item component
// definitions documented by the Minecraft Wiki through Java Edition 26.3.
const text = { kind: 'text' };
const integer = (min) => ({ kind: 'number', numberType: 'int', ...(min == null ? {} : { min }) });
const decimal = (min, max) => ({ kind: 'number', numberType: 'double', ...(min == null ? {} : { min }), ...(max == null ? {} : { max }) });
const field = (key, descriptor, required = false, extra = {}) => ({ key, descriptor, required, ...extra });
const object = (fields) => ({ kind: 'object', fields });
const list = (item, extra = {}) => ({ kind: 'list', item, ...extra });
const itemStack = { kind: 'union', options: [text, object([
  field('id', text, true), field('count', integer(1)),
  field('components', { kind: 'map', value: { kind: 'any' } })
])] };
const signText = object([
  field('messages', list(text, { fixedLength: 4 }), true),
  field('filtered_messages', list(text, { fixedLength: 4 })),
  field('color', { kind: 'enum', options: ['black', 'blue', 'dark_blue', 'dark_gray', 'dark_green', 'dark_purple', 'dark_red', 'gold', 'gray', 'green', 'light_purple', 'red', 'white', 'yellow'] }),
  field('has_glowing_text', { kind: 'boolean' })
]);
const wikiComponents = {
  attack_range: { from: 12111, descriptor: object([
    field('min_reach', decimal(0, 64)), field('max_reach', decimal(0, 64)),
    field('min_creative_reach', decimal(0, 64)), field('max_creative_reach', decimal(0, 64)),
    field('hitbox_margin', decimal(0, 1)), field('mob_factor', decimal(0, 2))
  ]) },
  attack_animation: { from: 12111, changed: '26.3', descriptor: object([
    field('type', { kind: 'enum', options: ['whack', 'stab', 'none'] }), field('duration', integer(0))
  ]) },
  interact_animation: { from: '26.3', descriptor: object([
    field('type', { kind: 'enum', options: ['whack', 'stab', 'none'] }), field('duration', integer(0))
  ]) },
  block_transformer: { from: '26.3', descriptor: text },
  brewing_fuel: { from: '26.3', descriptor: object([
    field('uses', { kind: 'union', options: [integer(), text] }, true), field('speed_multiplier', { kind: 'union', options: [decimal(), text] }, true)
  ]) },
  compostable: { from: '26.3', descriptor: object([
    field('layers', { kind: 'union', options: [integer(1), text] }, true)
  ]) },
  cooking_fuel: { from: '26.3', descriptor: object([
    field('burn_time', { kind: 'union', options: [integer(), text] }, true), field('speed_multiplier', { kind: 'union', options: [decimal(), text] }, true)
  ]) },
  'cushion/color': { from: '26.3', descriptor: { kind: 'enum', options: ['white', 'orange', 'magenta', 'light_blue', 'yellow', 'lime', 'pink', 'gray', 'light_gray', 'cyan', 'purple', 'blue', 'brown', 'green', 'red', 'black'] } },
  dye: { from: 12105, descriptor: { kind: 'enum', options: ['white', 'orange', 'magenta', 'light_blue', 'yellow', 'lime', 'pink', 'gray', 'light_gray', 'cyan', 'purple', 'blue', 'brown', 'green', 'red', 'black'] } },
  mob_visibility: { from: '26.3', descriptor: object([
    field('targeting_entity_types', { kind: 'union', options: [text, list(text)] }),
    field('visibility', decimal(0, 10), true)
  ]) },
  provides_pottery_pattern: { from: '26.3', descriptor: text },
  sign_text_back: { from: '26.3', descriptor: signText },
  sign_text_front: { from: '26.3', descriptor: signText },
  sulfur_cube_content: { from: '26.2', descriptor: itemStack },
  villager_food: { from: '26.3', descriptor: object([field('nutrition', integer(1), true)]) },
  waxed: { from: '26.3', descriptor: { kind: 'marker' } }
};
Object.entries(wikiComponents).forEach(([name, meta]) => {
  components[name] = { key: name, from: meta.from, unstable: false, descriptor: meta.descriptor, wiki: true };
  if (meta.changed) components[name].changed = meta.changed;
});
// Sertraline accepts several aliases for the same Minecraft component. Keep
// the canonical Wiki schema while retaining the original key when saving.
// The mapping file is the source of truth for both `minecraft:` and `visual:`
// namespaces.
for (const [rawKey, rawAliases] of Object.entries(mappings || {})) {
  const match = String(rawKey).match(/^(?:minecraft|visual):(.+)$/i);
  if (!match || !Array.isArray(rawAliases)) continue;
  const canonical = match[1].replace(/-/g, '_');
  if (!components[canonical]) continue;
  const aliases = components[canonical].aliases || [];
  for (const rawAlias of rawAliases) {
    const alias = String(rawAlias).replace(/^(?:minecraft|visual):/i, '').replace(/-/g, '_');
    if (alias && alias !== canonical && !aliases.includes(alias)) aliases.push(alias);
  }
  components[canonical].aliases = aliases;
}

// The Wiki changed these payloads in 26.3. A union keeps older saved values
// editable while new components use the current structured form by default.
if (components.pot_decorations) {
  components.pot_decorations.descriptor = { kind: 'union', options: [
    object(['back', 'left', 'right', 'front'].map((side) => field(side, itemStack))),
    list(text)
  ] };
  components.pot_decorations.changed = '26.3';
}
// Current entity-variant component catalog. Registry-backed values stay as
// namespaced-key inputs; finite variants and dye colors use constrained selects.
const dyeColors = ['white', 'orange', 'magenta', 'light_blue', 'yellow', 'lime', 'pink', 'gray', 'light_gray', 'cyan', 'purple', 'blue', 'brown', 'green', 'red', 'black'];
const variants = {
  'axolotl/variant': { from: 12105, options: ['lucy', 'wild', 'gold', 'cyan', 'blue'] },
  'cat/collar': { from: 12105, options: dyeColors },
  'cat/sound_variant': { from: 12105 },
  'cat/variant': { from: 12105 },
  'chicken/sound_variant': { from: 12105 },
  'chicken/variant': { from: 12105 },
  'cow/sound_variant': { from: 12105 },
  'cow/variant': { from: 12105 },
  'fox/variant': { from: 12105, options: ['red', 'snow'] },
  'frog/variant': { from: 12105 },
  'horse/variant': { from: 12105, options: ['white', 'creamy', 'chestnut', 'brown', 'black', 'gray', 'dark_brown'] },
  'llama/variant': { from: 12105, options: ['creamy', 'white', 'brown', 'gray'] },
  'mooshroom/variant': { from: 12105, options: ['red', 'brown'] },
  'painting/variant': { from: 12105 },
  'parrot/variant': { from: 12105, options: ['red_blue', 'blue', 'green', 'yellow_blue', 'gray'] },
  'pig/sound_variant': { from: 12105 },
  'pig/variant': { from: 12105 },
  'rabbit/variant': { from: 12105, options: ['brown', 'white', 'black', 'white_splotched', 'gold', 'salt', 'evil'] },
  'salmon/size': { from: 12105, options: ['small', 'medium', 'large'] },
  'sheep/color': { from: 12105, options: dyeColors },
  'shulker/color': { from: 12105, options: dyeColors },
  'tropical_fish/base_color': { from: 12105, options: dyeColors },
  'tropical_fish/pattern': { from: 12105, options: ['kob', 'sunstreak', 'snooper', 'dasher', 'brinely', 'spotty', 'flopper', 'stripey', 'glitter', 'blockfish', 'betty', 'clayfish'] },
  'tropical_fish/pattern_color': { from: 12105, options: dyeColors },
  'villager/variant': { from: 12105, options: ['desert', 'jungle', 'plains', 'savanna', 'snow', 'swamp', 'taiga'] },
  'wolf/collar': { from: 12105, options: dyeColors },
  'wolf/sound_variant': { from: 12105 },
  'wolf/variant': { from: 12105 },
  'zombie_nautilus/variant': { from: 12111 }
};
Object.entries(variants).forEach(([name, meta]) => {
  components[name] = { key: name, from: meta.from, unstable: false, descriptor: meta.options ? { kind: 'enum', options: meta.options } : text, wiki: true, variant: true };
});
if (components.attack_range) components.attack_range.changed = '1.21.11';
if (components.attack_animation && components.swing_animation) components.swing_animation.renamedTo = 'attack_animation';
if (components.kinetic_weapon && components.kinetic_weapon.descriptor.kind === 'object') {
  components.kinetic_weapon.descriptor.fields = components.kinetic_weapon.descriptor.fields.filter((item) => !['min_reach', 'max_reach', 'hitbox_margin'].includes(item.key));
  components.kinetic_weapon.descriptor.fields.push(field('contact_cooldown_ticks', integer(0)));
}
if (components.piercing_weapon && components.piercing_weapon.descriptor.kind === 'object') {
  components.piercing_weapon.descriptor.fields = components.piercing_weapon.descriptor.fields.filter((item) => !['min_reach', 'max_reach', 'hitbox_margin'].includes(item.key));
}
if (components.minimum_attack_charge && components.minimum_attack_charge.descriptor.kind === 'number') {
  components.minimum_attack_charge.descriptor.min = 0;
  components.minimum_attack_charge.descriptor.max = 1;
}
if (components.max_stack_size && components.max_stack_size.descriptor.kind === 'number') {
  components.max_stack_size.descriptor.min = 1;
  components.max_stack_size.descriptor.max = 99;
}
if (components.consumable) {
  const effects = components.consumable.descriptor.fields.find((item) => item.key === 'on_consume_effects');
  const effectFields = effects && effects.descriptor && effects.descriptor.item && effects.descriptor.item.fields;
  const teleport = effectFields && effectFields.find((item) => item.key === 'type');
  if (teleport) {
    const directional = field('directional_particles', { kind: 'boolean' });
    directional.version = { min: '26.3' };
    effectFields.push(directional);
  }
}
['glider', 'intangible_projectile', 'lock'].forEach((name) => {
  if (components[name]) components[name].descriptor = { kind: 'marker' };
});
if (components.map_color) components.map_color.removedFrom = '26.3';
if (components.swing_animation) components.swing_animation.removedFrom = '26.3';

const output = path.join(__dirname, '..', 'sertraline-schemas.js');
const payload = {
  source: 'Minecraft Wiki Data component format and Data components (through Java Edition 26.3), supplemented by Sertraline reference schemas for supported legacy formats',
  wikiVersion: '26.3', schemaVersion: 2, components
};
fs.writeFileSync(output, '/* Generated from Sertraline reference schemas; edit source docs and regenerate. */\n' +
  '(function(root){"use strict";root.SertralineSchemas=' + JSON.stringify(payload, null, 2) + ';})(typeof window!=="undefined"?window:globalThis);\n');
console.log('Generated', Object.keys(components).length, 'Minecraft component schemas:', output);
