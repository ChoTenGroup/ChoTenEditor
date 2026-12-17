import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '..');
const out = path.join(root, 'dist-tauri');
const skipFiles = new Set([
  'main.js', 'preload.js', 'package.json', 'package-lock.json',
  'test.log', 'electron.exe'
]);
const skipPrefixes = ['_ce_', '_verify', '_t_', '_msg', '_rel', '_ent_', '_rt', '_rte', '_check', 'debug_'];
const assetDirs = ['background', 'desc', 'images', 'locales', 'prompts', 'sound', 'twemoji'];
const dependencyDirs = ['codemirror', 'js-yaml', 'minimessage-js', 'prismjs'];

fs.rmSync(out, { recursive: true, force: true });
fs.mkdirSync(out, { recursive: true });

for (const entry of fs.readdirSync(root, { withFileTypes: true })) {
  if (!entry.isFile()) continue;
  if (skipFiles.has(entry.name) || skipPrefixes.some((prefix) => entry.name.startsWith(prefix))) continue;
  if (!['.html', '.js', '.css', '.png', '.ico'].includes(path.extname(entry.name).toLowerCase())) continue;
  const target = path.join(out, entry.name);
  if (/\.html?$/i.test(entry.name)) {
    const source = fs.readFileSync(path.join(root, entry.name), 'utf8');
    fs.writeFileSync(target, source.replaceAll('node_modules/', 'vendor/'));
  } else {
    fs.copyFileSync(path.join(root, entry.name), target);
  }
}

for (const dir of assetDirs) {
  const source = path.join(root, dir);
  if (fs.existsSync(source)) fs.cpSync(source, path.join(out, dir), { recursive: true });
}

for (const dir of dependencyDirs) {
  const source = path.join(root, 'node_modules', dir);
  if (fs.existsSync(source)) fs.cpSync(source, path.join(out, 'vendor', dir), { recursive: true });
}

console.log('Prepared Tauri frontend:', out);
