'use strict';
const fs = require('fs');
const path = require('path');
const { isDeepStrictEqual } = require('node:util');
const YAML = require('js-yaml');
const project = require('./ce-project');
const lore = require('./ce-lore-model');

async function packNamespace(root) {
  try {
    const meta = YAML.load(await fs.promises.readFile(path.join(root, 'pack.yml'), 'utf8'));
    if (typeof meta?.namespace === 'string' && meta.namespace) return meta.namespace;
  } catch (_) {}
  return path.basename(root);
}

async function packRoots(pack) {
  const roots = new Set();
  const parent = pack.packRoot ? path.dirname(pack.packRoot) : pack.pluginRoot;
  async function addPacks(dir) {
    let entries;
    try { entries = await fs.promises.readdir(dir, { withFileTypes: true }); }
    catch (error) { if (error.code === 'ENOENT') return; throw error; }
    for (const entry of entries) {
      if (!entry.isDirectory() || entry.name.startsWith('.')) continue;
      const root = path.join(dir, entry.name);
      if (['configuration', 'configurations'].some(name => fs.existsSync(path.join(root, name)))) roots.add(root);
    }
  }
  if (pack.packRoot) {
    await addPacks(parent);
    roots.delete(pack.packRoot);
    roots.add(pack.packRoot); // Let the current pack override sibling definitions.
  } else {
    await addPacks(parent);
    await addPacks(path.join(parent, 'resources'));
  }
  return roots;
}

async function catalogFor(pack, lang = 'en_us') {
  const images = Object.create(null), files = [];
  const globals = Object.create(null), langs = Object.create(null), languageRank = Object.create(null);
  async function walk(dir, depth, namespace, root) {
    if (depth > 12) return;
    let entries;
    try { entries = await fs.promises.readdir(dir, { withFileTypes: true }); } catch (e) { if (e.code === 'ENOENT') return; throw e; }
    for (const entry of entries) {
      if (entry.name.startsWith('.')) continue;
      const file = path.join(dir, entry.name);
      if (entry.isDirectory()) await walk(file, depth + 1, namespace, root);
      else if (/\.ya?ml$/i.test(entry.name)) files.push({ file, namespace, root });
    }
  }
  for (const root of await packRoots(pack)) {
    const namespace = root === pack.packRoot ? pack.namespace : await packNamespace(root);
    await walk(path.join(root, 'configuration'), 0, namespace, root);
    await walk(path.join(root, 'configurations'), 0, namespace, root);
  }
  for (const { file, namespace, root } of files) {
    let doc;
    try { doc = YAML.load(await fs.promises.readFile(file, 'utf8')); } catch (_) { continue; }
    if (!doc || typeof doc !== 'object') continue;
    for (const key of Object.keys(doc)) {
      const section = doc[key];
      if (!section || typeof section !== 'object' || Array.isArray(section)) continue;
      const base = key.split(/[#@]/)[0];
      if (/^global_variables?$/.test(base)) {
        for (const [name, value] of Object.entries(section)) {
          if (['string', 'number', 'boolean'].includes(typeof value)) globals[name] = String(value);
        }
        continue;
      }
      if (/^(translations?|languages?|langs?|i18n|l10n|localization|internationalization)$/.test(base)) {
        for (const [name, value] of Object.entries(section)) {
          const localized = value && typeof value === 'object';
          const rank = !localized || name === lang ? 2 : (name === 'en_us' ? 1 : 0);
          const translations = localized ? Object.entries(value) : [[name, value]];
          for (const [id, message] of translations) {
            if (typeof message !== 'string' || languageRank[id] > rank) continue;
            langs[id] = message;
            languageRank[id] = rank;
          }
        }
        continue;
      }
      if (!/^images?$/.test(base)) continue;
      for (const [name, definition] of Object.entries(section)) {
        const id = name.includes(':') ? name : namespace + ':' + name;
        if (definition && typeof definition === 'object' && !Array.isArray(definition))
          images[id] = { ...definition, _configPath: file, _packNamespace: namespace, _packRoot: root };
      }
    }
  }
  return { images, globals, langs };
}

async function resolvePack(file) {
  const pack = await project.resolveProjectRoot(file);
  if (!pack.packRoot) throw new Error('Cannot locate the CraftEngine resource pack');
  return { ...pack, namespace: await packNamespace(pack.packRoot) };
}

async function readCatalog(file, lang) {
  try {
    const result = await project.resolveProjectRoot(file);
    if (!result.found) throw new Error('Cannot locate the CraftEngine project');
    const pack = result.packRoot ? { ...result, namespace: await packNamespace(result.packRoot) } : null;
    return { success: true, pack, ...await catalogFor(pack || result, lang) };
  } catch (e) {
    return { success: false, error: e.message };
  }
}

async function saveVariants(payload, onCreated) {
  const created = [];
  try {
    if (!payload || typeof payload.file !== 'string' || !Array.isArray(payload.requests) || payload.requests.length > 256)
      throw new Error('Invalid lore resource request');
    const pack = await resolvePack(payload.file);
    const { images } = await catalogFor(pack);
    const plans = payload.requests.map(request => {
      if (!request || typeof request.imageId !== 'string' || typeof request.key !== 'string' ||
        !Number.isInteger(request.dy) || !request.dy || Math.abs(request.dy) > 4096) throw new Error('Invalid glyph offset');
      return lore.variant(images, request, pack, request.height);
    });
    const targets = new Map(), ids = new Map();
    for (const plan of plans) {
      if (!path.isAbsolute(plan.path) || !/\.ya?ml$/i.test(plan.path) || plan.path.includes('\0') || plan.path.length >= 4096)
        throw new Error('Use an absolute .yml/.yaml save path: ' + plan.path);
      plan.path = path.normalize(plan.path);
      const key = process.platform === 'win32' ? plan.path.toLowerCase() : plan.path;
      if (ids.has(plan.id) && ids.get(plan.id) !== key) throw new Error('The same ascent variant must use one save path: ' + plan.id);
      ids.set(plan.id, key);
      const existingImage = images[plan.id];
      if (existingImage) {
        const { _configPath, _packNamespace, _packRoot, ...definition } = existingImage;
        const originKey = process.platform === 'win32' ? _configPath.toLowerCase() : _configPath;
        if (!isDeepStrictEqual(definition, plan.definition) || originKey !== key)
          throw new Error('Image id already exists at ' + _configPath + ': ' + plan.id);
        continue;
      }
      // A saved image must be under a pack configuration directory to be loaded by CE.
      let ancestor = path.dirname(plan.path);
      while (!fs.existsSync(ancestor) && path.dirname(ancestor) !== ancestor) ancestor = path.dirname(ancestor);
      const destinationPack = await project.resolveProjectRoot(path.join(ancestor, '__lore_destination__.yml'));
      const relative = destinationPack.packRoot && path.relative(destinationPack.packRoot, plan.path).split(path.sep);
      const sameProject = relative && !path.relative(path.dirname(pack.packRoot), path.dirname(destinationPack.packRoot));
      if (!sameProject || !/^(configuration|configurations)$/.test(relative[0]) || relative.length < 2)
        throw new Error('Save image files inside this project’s resource pack configuration/ directory: ' + plan.path);
      const doc = { images: { [plan.id]: plan.definition } };
      plan.content = YAML.dump(doc, { lineWidth: -1, noRefs: true, sortKeys: false });
      if (targets.has(key) && targets.get(key).content !== plan.content) throw new Error('Different glyphs use the same save path: ' + plan.path);
      targets.set(key, plan);
      try {
        const existing = await fs.promises.readFile(plan.path, 'utf8');
        if (existing !== plan.content) throw new Error('File already exists; choose another save path: ' + plan.path);
        plan.reused = true;
      } catch (e) { if (e.code !== 'ENOENT') throw e; }
    }
    // Validate the whole batch before creating anything; exclusive writes never overwrite files.
    for (const plan of targets.values()) {
      if (plan.reused) continue;
      await fs.promises.mkdir(path.dirname(plan.path), { recursive: true });
      const handle = await fs.promises.open(plan.path, 'wx');
      created.push(plan);
      try { await handle.writeFile(plan.content, 'utf8'); } finally { await handle.close(); }
    }
    if (onCreated) onCreated(created);
    return { success: true, results: plans.map(({ key, id, row, col, path: file, definition }) => ({ key, id, row, col, path: file, definition })) };
  } catch (e) {
    const rollbackErrors = [];
    for (const plan of created) { try { await fs.promises.unlink(plan.path); } catch (err) { rollbackErrors.push(err.message); } }
    return { success: false, error: e.message + (rollbackErrors.length ? '; rollback: ' + rollbackErrors.join('; ') : '') };
  }
}

function createVariantSaver() {
  let pending = null, nextId = 0;

  async function finish(owner, id, applied) {
    if (!pending || pending.owner !== owner || pending.id !== id || !pending.created) {
      return { success: false, error: 'No matching Lore save' };
    }
    const save = pending;
    // Claim completion before the asynchronous cleanup begins.
    const created = save.created;
    save.created = null;
    if (!owner.isDestroyed()) owner.removeListener('destroyed', save.onDestroy);
    const errors = [];
    try {
      if (!applied) {
        for (const plan of created) {
          try {
            if (await fs.promises.readFile(plan.path, 'utf8') === plan.content) await fs.promises.unlink(plan.path);
          } catch (e) {
            if (e.code !== 'ENOENT') errors.push(e.message);
          }
        }
      }
      return errors.length ? { success: false, error: errors.join('; ') } : { success: true };
    } finally {
      pending = null;
    }
  }

  async function save(owner, payload) {
    if (pending) return { success: false, error: 'A Lore save is already in progress' };
    const id = ++nextId;
    const state = pending = { owner, id, created: null, onDestroy: () => void finish(owner, id, false) };
    const result = await saveVariants(payload, created => { state.created = created; });
    if (!result.success) {
      pending = null;
      return result;
    }
    if (owner.isDestroyed()) {
      await finish(owner, id, false);
      return { success: false, error: 'Lore editor closed during save' };
    }
    owner.once('destroyed', state.onDestroy);
    return { ...result, saveId: id };
  }
  return { save, finish };
}
module.exports = { readCatalog, saveVariants, createVariantSaver };
