'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const sandbox = vm.createContext({
  console, jsyaml: require('js-yaml'), navigator: {},
  document: { addEventListener() {}, getElementById() { return null; } }
});
sandbox.window = sandbox;
for (const file of ['ce-cekeys.js', 'ce-diag.js', 'craftengine-schemas.js', 'craftengine-interpreter.js']) {
  vm.runInContext(fs.readFileSync(require.resolve('../' + file), 'utf8'), sandbox, { filename: file });
}

const { CraftEngineInterpreter: ce, CEDiagnostics: diag } = sandbox;
function codes(source) {
  const parsed = ce.parse(source);
  return Array.from(diag.analyze(parsed, { file: 'resources/default/configuration/test.yml' }), i => i.code);
}

const header = 'templates:\n  default:emoji/basic:';
for (const body of ['', ' default:emoji/other', '\n    - minecraft:stone', '\n    content: <arg:emoji>', ' 42']) {
  const source = header + body;
  assert.equal(ce.parse(source).sections[0].entries[0].key, 'default:emoji/basic');
  assert.deepEqual(codes(source), [], source);
}
assert.ok(codes('items:\n  default:item:\n    - minecraft:stone').includes('entryNotMap'));
assert.ok(codes(header + ' a\n  default:emoji/basic: b').includes('yamlSyntax'));
assert.ok(codes('templates:\n  Bad:ID:\n    content: test').includes('badEntryId'));

const item = 'items:\n  default:trident:\n    material: trident\n    client-bound-material:\n';
const version = '      $$1.20.1~1.21.1: bow\n';
assert.ok(!codes(item + version + '      $$>=1.21.2: honey_bottle').includes('expectScalar'));
assert.ok(codes(item + version + '      other: bow').includes('expectScalar'));
assert.ok(codes(item + '      $$>=1.21.2: {other: bow}').includes('expectScalar'));

const lines = [
  'templates:', '  basic: unrelated', '  # default:emoji/basic:', '  ref: default:emoji/basic',
  "  'default:emoji/basic':", '    content: hello', '  other:emoji/basic:', '    image: test'
].join('\n');
assert.equal(diag.lineOf(lines, 'default:emoji/basic'), 5);
assert.equal(diag.lineOf(lines, 'default:emoji/basic', 'content'), 6);
assert.equal(diag.lineOf(lines, 'default:emoji/basic', 'image'), 5);
assert.equal(diag.lineOf(lines, 'other'), 0);
assert.equal(diag.lineOf(lines, 'other:emoji/basic'), 7);
console.log('CraftEngine diagnostic checks passed.');
