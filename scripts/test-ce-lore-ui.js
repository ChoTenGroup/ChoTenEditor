/* Integration test in real Chromium: form -> glyph drop/drag -> IPC -> YAML files. */
'use strict';
const { app, BrowserWindow, ipcMain } = require('electron');
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const YAML = require('js-yaml');
const { pathToFileURL } = require('node:url');
const project = require('../ce-project');
const { readCatalog, createVariantSaver } = require('../ce-lore-resources');
const mc = require('../mc-assets');
const ROOT = path.resolve(__dirname, '..'), TEMP = path.join(ROOT, '_ce_tmp');
fs.mkdirSync(TEMP, { recursive: true });
const fixture = fs.mkdtempSync(path.join(TEMP, 'lore-ui-'));
const packRoot = path.join(fixture, 'resources', 'demo'), config = path.join(packRoot, 'configuration');
fs.mkdirSync(config, { recursive: true });
const file = path.join(config, 'items.yml');
const originalLore = ['<gold>ABC <b>DEF</b>', '', '<gray>Second line'];
const definition = { file: 'demo:font/star.png', height: 8, ascent: 7, chars: ['\ue123'] };
const inputDoc = { items: { 'demo:sword': { material: 'paper', data: { lore: originalLore } } }, 'images#symbols': { star: definition } };
const variableFile = path.join(config, 'variables.yml');
const variables = { rank: "<gold>[<arg:0>]</gold><shift:-2><image:demo:star>", lines: 'First<newline>Second', cycle_a: '<global:cycle_b>', cycle_b: '<global:cycle_a>' };
fs.writeFileSync(variableFile, YAML.dump({ 'global_variables#demo': variables, translations: { en_us: { 'demo.key': 'Label' } } }));
fs.writeFileSync(path.join(packRoot, 'pack.yml'), 'namespace: demo\n');
fs.writeFileSync(file, YAML.dump(inputDoc));
const requests = [];
const loreSaver = createVariantSaver();
let holdSave, waitingForSave = false, holdCatalog, waitingForCatalog = false;
ipcMain.handle('fs:readFile', async (_, p) => { try { return { success: true, content: await fs.promises.readFile(p, 'utf8') }; } catch (e) { return { success: false, error: e.message }; } });
ipcMain.handle('fs:readdir', async (_, p) => { try { return { success: true, files: (await fs.promises.readdir(p, { withFileTypes: true })).map(e => ({ name: e.name, isDirectory: e.isDirectory(), path: path.join(p, e.name) })) }; } catch (e) { return { success: false }; } });
ipcMain.handle('ce:resolveProjectRoot', (_, p) => project.resolveProjectRoot(p));
ipcMain.handle('ce:loreImages', async (_, p, lang) => {
  if (holdCatalog && p === file) { waitingForCatalog = true; await holdCatalog; }
  return readCatalog(p, lang);
});
ipcMain.handle('ce:saveLoreVariants', async (event, payload) => {
  requests.push(payload);
  const result = await loreSaver.save(event.sender, payload);
  if (holdSave) { waitingForSave = true; await holdSave; }
  return result;
});
ipcMain.handle('ce:finishLoreSave', (event, id, applied) => loreSaver.finish(event.sender, id, applied));
ipcMain.handle('mc:readBinary', (_, p) => mc.readBinaryDataUrl(p));
ipcMain.handle('mc:readText', (_, p) => mc.readTextFile(p));
ipcMain.handle('mc:detectRoots', () => ({ ok: true, roots: [] }));
ipcMain.handle('mc:scanAssets', () => ({ ok: true, namespaces: {} }));
ipcMain.handle('fonts:list', () => ({ success: true, fonts: [] }));
ipcMain.handle('dialog:saveFile', () => path.join(config, 'custom', 'chosen_name.yml'));
ipcMain.on('app:getVersionSync', event => { event.returnValue = 'lore-test'; });
let win, detached, previewPayload, lastPreview;
ipcMain.handle('preview:getPayload', () => previewPayload);
ipcMain.handle('preview:isWindowOpen', () => !!detached);
ipcMain.handle('preview:updateWindow', (_, payload, matchEntry) => {
  if (matchEntry && (!previewPayload || previewPayload.loreEntryId !== payload.loreEntryId)) return { ok: false };
  previewPayload = matchEntry ? { ...payload, scene: previewPayload.scene } : payload;
  if (detached) detached.webContents.send('preview:update', previewPayload);
  return { ok: true };
});
ipcMain.handle('preview:editLore', (event, request) => {
  if (event.sender !== detached.webContents) return { ok: false };
  lastPreview = request;
  win.webContents.send('preview:fromWindow', { action: 'editLore', request });
  return { ok: true };
});
function cleanup() {
  const relative = path.relative(TEMP, fixture);
  if (!relative.startsWith('..') && !path.isAbsolute(relative) && relative.startsWith('lore-ui-')) fs.rmSync(fixture, { recursive: true, force: true });
}
const js = async code => { try { return await win.webContents.executeJavaScript(code, true); } catch (e) { throw new Error(e.message + ' / script: ' + code.slice(0, 180)); } };
async function waitFor(code, label) {
  for (let i = 0; i < 120; i++) { if (await js(code)) return; await new Promise(resolve => setTimeout(resolve, 50)); }
  throw new Error('Timed out: ' + label + ' / ' + await js("document.querySelector('#le-status')?.textContent"));
}
async function main() {
  await app.whenReady();
  win = new BrowserWindow({ width: 1280, height: 940, show: false, webPreferences: { preload: path.join(ROOT, 'preload.js'), contextIsolation: true, nodeIntegration: false, backgroundThrottling: false } });
  const errors = []; win.webContents.on('console-message', event => {
    if (event.level === 'error') { errors.push(event.message); console.error('Renderer:', event.message); }
  });
  const scripts = ['node_modules/js-yaml/dist/js-yaml.min.js', 'craftengine-schemas.js', 'craftengine-interpreter.js', 'window-manager.js', 'node_modules/minimessage-js/dist/minimessage.umd.js', 'minimessage-editor.js', 'ce-tooltip.js', 'ce-preview.js', 'ce-lore-model.js', 'ce-text-tools.js', 'ce-lore-editor.js', 'ce-preview-panel.js'];
  const styles = ['styles.css', 'window-manager.css', 'minimessage-editor.css', 'ce-lore-editor.css', 'ce-tools.css'];
  const html = '<!DOCTYPE html><meta charset="utf-8"><body style="background:#191724"><div id="form"></div>' +
    styles.map(s => '<link rel="stylesheet" href="' + pathToFileURL(path.join(ROOT, s)).href + '">').join('') +
    scripts.map(s => '<script src="' + pathToFileURL(path.join(ROOT, s)).href + '"></script>').join('');
  const htmlPath = path.join(fixture, 'test.html'); fs.writeFileSync(htmlPath, html);
  await win.loadFile(htmlPath);
  const png = await js("(()=>{const c=document.createElement('canvas');c.width=c.height=8;const g=c.getContext('2d');g.fillStyle='#fff';g.fillRect(1,1,6,6);return c.toDataURL().split(',')[1]})()");
  const texture = path.join(packRoot, 'resourcepack/assets/demo/textures/font/star.png'); fs.mkdirSync(path.dirname(texture), { recursive: true }); fs.writeFileSync(texture, Buffer.from(png, 'base64'));
  const zh = YAML.load(fs.readFileSync(path.join(ROOT, 'locales/zh_cn.yml'), 'utf8'));
  await js('window.__dict=' + JSON.stringify(zh) + '; window.I18N={t:function(k){return k.split(".").reduce((o,p)=>o&&o[p],__dict)||k},pick:o=>o&&typeof o==="object"?(o.zh||o.en||""):o};void 0;');
  await js('window.CEMCAssets={onReady:()=>{},setActiveFile:async(file)=>{window.__activeAssetsFile=file},currentNamespace:()=>"demo",mcRoot:()=>null,resolveCandidates:()=>[],nsDirs:()=>[]};void 0;');
  await js('window.__parsed=CraftEngineInterpreter.render('+JSON.stringify(file)+','+JSON.stringify(YAML.dump(inputDoc))+',document.getElementById("form"));void 0;');
  await js('CEPreview.setOptions({resolveTags:false,resolveImages:false});void 0;');
  assert.ok(await js('!!document.querySelector("[data-sf-action=lore-edit]")'), 'lore action is available in the real schema form');
  await js('document.querySelector("[data-sf-action=lore-edit]").click()');
  await waitFor('document.querySelector("#le-save") && !document.querySelector("#le-save").disabled', 'lore editor loaded');
  await js('document.querySelector("#le-tooltip").click()');
  assert.equal(await js('document.querySelector("#le-source").value'), originalLore.join('\n'));
  assert.equal(await js('document.querySelectorAll(".le-glyph").length'), 1);
  assert.equal(await js('!!document.querySelector(".le-glyph.is-missing")'), false, 'symbol thumbnail loads its actual texture');
  // Native drag data from a library card, dropped in the middle of a formatted line.
  await js('(()=>{const card=document.querySelector(".le-glyph"),canvas=document.querySelector("#le-canvas"),r=canvas.getBoundingClientRect(),data=new DataTransfer();card.dispatchEvent(new DragEvent("dragstart",{dataTransfer:data,bubbles:true}));canvas.dispatchEvent(new DragEvent("drop",{dataTransfer:data,bubbles:true,cancelable:true,clientX:r.left+(32+CEPreview.measureText("<gold>ABC ",{independentTags:true}).width)*3,clientY:r.top+25*3}));})()');
  assert.match(await js('document.querySelector("#le-source").value'), /^<gold>ABC <image:demo:star><b>DEF<\/b>\n\n<gray>Second line$/);
  // Real mouse events exercise pointer capture and movement at 3x pixel scale.
  const location = await js('(()=>{const r=document.querySelector("#le-canvas").getBoundingClientRect();return {x:Math.round(r.left+(32+CEPreview.measureText("<gold>ABC ",{independentTags:true}).width+2)*3),y:Math.round(r.top+(28-7+2)*3)}})()');
  win.webContents.sendInputEvent({ type: 'mouseMove', ...location });
  win.webContents.sendInputEvent({ type: 'mouseDown', button: 'left', clickCount: 1, ...location });
  win.webContents.sendInputEvent({ type: 'mouseMove', x: location.x + 12, y: location.y + 36, movementX: 12, movementY: 36 });
  win.webContents.sendInputEvent({ type: 'mouseUp', button: 'left', clickCount: 1, x: location.x + 12, y: location.y + 36 });
  await waitFor('document.querySelector("#le-y").value === "12"', 'pointer drag sets vertical delta');
  assert.equal(await js('document.querySelector("#le-x").value'), '4');
  assert.match(await js('document.querySelector(".le-path").value'), /star_ascent_minus_5\.yml$/);
  assert.ok(await js('document.querySelector("#le-warning").textContent.includes("shift")'));
  assert.equal(requests.length, 0, 'dragging does not write resource files');
  const shot = path.join(ROOT, '_ce_shots', 'lore-editor.png'); fs.mkdirSync(path.dirname(shot), { recursive: true });
  await js('new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve(true))))');
  fs.writeFileSync(shot, (await win.webContents.capturePage()).toPNG());
  await js('document.querySelector("#le-save").click()');
  await waitFor('!document.querySelector(".cw-lore")', 'unchecked save closes');
  assert.equal(requests.length, 0, 'unchecked generation does not call file IPC');
  const loreAfter = await js('__parsed.sections[0].entries[0].data.data.lore');
  assert.equal(loreAfter[1], '', 'blank lore line survives form write-back');
  assert.match(loreAfter[0], /<shift:4><image:demo:star>/);
  await js('document.querySelector("[data-sf-action=lore-edit]").click()');
  await waitFor('document.querySelector("#le-save") && !document.querySelector("#le-save").disabled', 'reopened');
  await js('document.querySelector("#le-tooltip").click()');
  // Select the existing glyph, then use exact numeric adjustments and a custom filename.
  const again = await js('(()=>{const r=document.querySelector("#le-canvas").getBoundingClientRect();return {x:Math.round(r.left+(32+CEPreview.measureText("<gold>ABC <shift:4>",{independentTags:true}).width+2)*3),y:Math.round(r.top+(28-7+2)*3)}})()');
  win.webContents.sendInputEvent({ type: 'mouseMove', ...again });
  win.webContents.sendInputEvent({ type: 'mouseDown', button: 'left', clickCount: 1, ...again });
  win.webContents.sendInputEvent({ type: 'mouseUp', button: 'left', clickCount: 1, ...again });
  await waitFor('!document.querySelector("#le-y").disabled', 'existing glyph selected');
  await js('document.querySelector("#le-y").value=4;document.querySelector("#le-y").dispatchEvent(new Event("change"));document.querySelector("#le-generate").click();document.querySelector(".le-variant button").click();');
  await waitFor('document.querySelector(".le-path").value.endsWith("chosen_name.yml")', 'custom path selected');
  await js('document.querySelector("#le-save").click()');
  await waitFor('!document.querySelector(".cw-lore")', 'generated save closes');
  assert.equal(requests.length, 1);
  const generated = path.join(config, 'custom', 'chosen_name.yml'), generatedDoc = YAML.load(fs.readFileSync(generated, 'utf8'));
  const generatedId = Object.keys(generatedDoc.images)[0]; assert.equal(generatedDoc.images[generatedId].ascent, 3);
  assert.equal(generatedDoc.images[generatedId].chars, undefined);
  assert.equal(await js('CEPreview.getOptions().resolveTags'), false, 'lore editor does not change preview panel settings');
  assert.match(await js('__parsed.sections[0].entries[0].data.data.lore[0]'), new RegExp(generatedId));
  assert.deepEqual(YAML.load(fs.readFileSync(file, 'utf8')), inputDoc, 'source file remains under the normal editor save workflow');

  const tag = '<image:demo:star>';
  await js('CELoreEditor.open(' + JSON.stringify(tag.repeat(2)) + ',{file:' + JSON.stringify(file) + '});void 0');
  await waitFor('!document.querySelector("#le-save").disabled', 'duplicate glyph editor loaded');
  const bounds = await js('(()=>{const r=document.querySelector("#le-canvas").getBoundingClientRect();return {x:r.left,y:r.top}})()');
  function clickGlyph(offset, dy = 0) {
    const x = Math.round(bounds.x + (32 + offset + 2) * 3);
    const y = Math.round(bounds.y + (28 - 7 + 2 + dy) * 3);
    win.webContents.sendInputEvent({ type: 'mouseDown', button: 'left', clickCount: 1, x, y });
    win.webContents.sendInputEvent({ type: 'mouseUp', button: 'left', clickCount: 1, x, y });
  }
  const glyphWidth = await js('CEPreview.parseText("<image:demo:star>",{independentTags:true}).items[0].info?.advance ?? 7');
  clickGlyph(glyphWidth);
  await waitFor('!document.querySelector("#le-y").disabled', 'second duplicate selected');
  await js('document.querySelector("#le-y").value=4;document.querySelector("#le-y").dispatchEvent(new Event("change"));document.querySelector("#le-generate").click();');
  assert.equal(path.normalize(await js('document.querySelector(".le-path").value')), generated, 'existing custom path is shown in the editor');
  await js('(()=>{const s=document.querySelector("#le-source");s.focus();s.setSelectionRange(' + tag.length + ',' + tag.length + ')})()');
  await win.webContents.insertText(tag);
  await waitFor('document.querySelector("#le-source").value.length === ' + tag.length * 3, 'native insertion of an identical tag');
  clickGlyph(glyphWidth);
  await waitFor('document.querySelector("#le-y").value === "0"', 'inserted glyph has no staged movement');
  clickGlyph(glyphWidth * 2, 4);
  await waitFor('document.querySelector("#le-y").value === "4"', 'original glyph keeps its staged movement');
  await js('document.querySelector("#le-cancel").click()');

  // Pause the IPC response so the active item can change after files reach disk.
  const raceDoc = { ...inputDoc, items: {
    'demo:first': { material: 'paper', data: { lore: [tag.repeat(2)] } },
    'demo:second': { material: 'paper', data: { lore: ['Second item'] } },
  } };
  await js('window.__raceParsed=CraftEngineInterpreter.render(' + JSON.stringify(file) + ',' +
    JSON.stringify(YAML.dump(raceDoc)) + ',document.getElementById("form"));document.querySelector("[data-sf-action=lore-edit]").click();void 0');
  await waitFor('!document.querySelector("#le-save").disabled', 'stale save editor loaded');
  await js('document.querySelector("#le-tooltip").click()');
  clickGlyph(0);
  await waitFor('!document.querySelector("#le-y").disabled', 'first pending glyph selected');
  await js('document.querySelector("#le-y").value=4;document.querySelector("#le-y").dispatchEvent(new Event("change"));void 0');
  clickGlyph(glyphWidth);
  await waitFor('document.querySelector("#le-y").value === "0"', 'second pending glyph selected');
  await js('document.querySelector("#le-y").value=8;document.querySelector("#le-y").dispatchEvent(new Event("change"));document.querySelector("#le-generate").click()');
  const stagedPath = path.join(config, 'choteneditor', 'images', 'star_ascent_minus_1.yml');
  let releaseSave;
  holdSave = new Promise(resolve => { releaseSave = resolve; });
  await js('document.querySelector("#le-save").click()');
  try {
    for (let i = 0; i < 120 && !waitingForSave; i++) await new Promise(resolve => setTimeout(resolve, 50));
    assert.ok(waitingForSave && fs.existsSync(stagedPath), 'new resource reached disk before switching');
    await js('document.getElementById("form")._ceUi.entry=1;document.getElementById("form")._ceRenderFn();void 0');
  } finally {
    releaseSave();
  }
  await waitFor('document.querySelector("#le-status").classList.contains("le-error")', 'stale save is rejected');
  assert.deepEqual(await js('__raceParsed.sections[0].entries.map(entry => entry.data.data.lore)'), [[tag.repeat(2)], ['Second item']]);
  assert.equal(fs.existsSync(stagedPath), false, 'failed apply removes the newly created variant');
  assert.equal(fs.existsSync(generated), true, 'failed apply preserves the reused custom file');
  await js('document.querySelector("#le-generate").click();document.querySelector("#le-save").click()');
  await waitFor('document.querySelector("#le-status").classList.contains("le-error")', 'preview-only notice does not hide a save error');
  assert.equal(requests.length, 2, 'stale save does not attempt another write');
  await js('document.querySelector("#le-cancel").click()');

  async function openLore(lore, components, asTooltip = false) {
    const doc = { items: { 'demo:sword': { material: 'paper', data: { ...components, lore } } } };
    await js('window.__edgeParsed=CraftEngineInterpreter.render(' + JSON.stringify(file) + ',' +
      JSON.stringify(YAML.dump(doc)) + ',document.getElementById("form"));document.querySelector("[data-sf-action=lore-edit]").click();void 0');
    await waitFor('!document.querySelector("#le-save").disabled', 'edge case editor loaded');
    if (!asTooltip) await js('document.querySelector("#le-tooltip").click()');
  }
  async function saveLore() {
    await js('document.querySelector("#le-save").click()');
    await waitFor('!document.querySelector(".cw-lore")', 'edge case saved');
    const yaml = await js('CraftEngineInterpreter.generateYAML(__edgeParsed)');
    return YAML.load(yaml).items['demo:sword'].data.lore;
  }
  async function setLoreText(text) {
    await js('{const field = document.querySelector("#le-source");field.value=' +
      JSON.stringify(text) + ';field.dispatchEvent(new InputEvent("input"));}');
  }
  const styleFolder = path.join(packRoot, 'resourcepack/assets/demo/textures/gui/sprites/tooltip/event');
  fs.mkdirSync(styleFolder, { recursive: true });
  async function writeTooltipBackground(color) {
    const data = await js(`(() => {
      const c = document.createElement('canvas'); c.width = c.height = 8;
      const g = c.getContext('2d');
      g.fillStyle = ${JSON.stringify(color)}; g.fillRect(0, 0, 8, 8);
      g.fillStyle = '#196692'; g.fillRect(2, 1, 1, 6);
      return c.toDataURL().split(',')[1];
    })()`);
    fs.writeFileSync(path.join(styleFolder, 'jade_background.png'), Buffer.from(data, 'base64'));
  }
  await writeTooltipBackground('#173747');
  fs.writeFileSync(path.join(styleFolder, 'jade_background.png.mcmeta'), JSON.stringify({
    gui: { scaling: { type: 'nine_slice', width: 8, height: 8, border: { left: 2, right: 1, top: 1, bottom: 1 } } }
  }));
  const framePng = await js(`(() => {
    const c = document.createElement('canvas'); c.width = c.height = 3;
    const g = c.getContext('2d'); g.fillStyle = '#f08c22'; g.fillRect(0, 0, 1, 1);
    return c.toDataURL().split(',')[1];
  })()`);
  fs.writeFileSync(path.join(styleFolder, 'jade_frame.png'), Buffer.from(framePng, 'base64'));
  fs.writeFileSync(path.join(styleFolder, 'jade_frame.png.mcmeta'), JSON.stringify({
    gui: { scaling: { type: 'nine_slice', width: 3, height: 3, border: 1, stretch_inner: true } }
  }));
  const tooltipLore = '<!i><red>' + tag + '</red>' + tag;
  await openLore([tooltipLore], {
    item_name: '<gold>Incorrect title',
    custom_name: '<!i><green>' + tag,
    'tooltip-style': 'demo:event/jade'
  }, true);
  const tooltipPixels = await js(`(() => {
    const ctx = document.querySelector('#le-canvas').getContext('2d');
    window.__lorePixel = (x, y) => Array.from(ctx.getImageData(x * 3 + 1, y * 3 + 1, 1, 1).data).slice(0, 3);
    const p = window.__lorePixel;
    return { title: p(34, 24), firstLore: p(34, 36), secondLore: p(34 + ${glyphWidth}, 36),
      corner: p(20, 9), background: p(24, 11), tileA: p(22, 11), tileB: p(27, 11), outside: p(24, 53) };
  })()`);
  assert.deepEqual(tooltipPixels, {
    title: [85, 255, 85], firstLore: [255, 85, 85], secondLore: [170, 0, 170],
    corner: [240, 140, 34], background: [23, 55, 71], tileA: [25, 102, 146],
    tileB: [25, 102, 146], outside: [16, 11, 24],
  }, 'tooltip uses both resource pack sprites, title precedence, inherited Lore colors and 26.2 text offsets');
  assert.equal(await js('document.querySelector("#le-tooltip-status").hidden'), true);
  const tintedImage = await js(`(() => {
    const image = document.createElement('canvas');
    image.width = 2; image.height = 1;
    const source = image.getContext('2d');
    source.fillStyle = '#80c040';
    source.fillRect(0, 0, 1, 1);
    const canvas = document.createElement('canvas');
    canvas.width = 4; canvas.height = 4;
    const target = canvas.getContext('2d');
    CEPreview._internals.drawItems(target, [{
      kind: 'image',
      style: { color: {r:255, g:128, b:0} },
      info: { img:image, sx:0, sy:0, sw:2, sh:1, width:2, height:1, ascent:0 }
    }], 0, 0, { shadow:false });
    return Array.from(target.getImageData(0, 0, 2, 1).data);
  })()`);
  assert.deepEqual(tintedImage, [128, 96, 0, 255, 0, 0, 0, 0], 'font image color multiplies the painted texel and preserves alpha');
  const gradientImages = await js(`CEPreview.parseText('<gradient:red:green>' + ${JSON.stringify(tag.repeat(2))} + '</gradient>',
    {independentTags:true}).items.map(item=>item.gradColor)`);
  assert.deepEqual(gradientImages, [{ r:255, g:85, b:85, a:1 }, { r:85, g:255, b:85, a:1 }], 'image tags participate in the text gradient');
  await writeTooltipBackground('#285266');
  await js('document.querySelector("#le-refresh").click()');
  await waitFor('!document.querySelector("#le-refresh").disabled', 'tooltip sprite refreshed');
  assert.deepEqual(await js('__lorePixel(24, 11)'), [40, 82, 102], 'style refresh invalidates the decoded texture');
  await dropStar(glyphWidth * 2, 37);
  assert.deepEqual(await saveLore(), [tooltipLore + tag], 'tooltip preview maps drops to Lore without writing the title or style');

  await openLore(['', '<gold>First', '  ', '']);
  assert.equal(await js('document.querySelector("#le-source").value'), '\n<gold>First\n  \n');
  await js('const field = document.querySelector("#le-source"); field.setRangeText("!", 12, 12); field.dispatchEvent(new InputEvent("input"));void 0');
  assert.deepEqual(await saveLore(), ['', '<gold>First!', '  ', '']);
  const complexLore = ['Only text', { content: '\n  First\nSecond\n', priority: 3, split_lines: true }];
  await openLore(complexLore);
  await js('document.querySelector("#le-cancel").click();document.querySelectorAll("[data-sf-action=lore-edit]")[1].click();void 0');
  await waitFor('!document.querySelector("#le-save").disabled', 'advanced lore opened');
  assert.equal(await js('document.querySelector("#le-source").value'), complexLore[1].content);
  await setLoreText('\n  First\nSecond!\n');
  assert.deepEqual(await saveLore(), [complexLore[0], { ...complexLore[1], content: '\n  First\nSecond!\n' }]);

  await openLore(['A\nB', 'End']);
  assert.equal(await js('document.querySelector("#le-source").value'), 'A\nB', 'multiline strings open one list item at a time');
  await setLoreText('');
  assert.deepEqual(await saveLore(), ['', 'End'], 'clearing a scalar Lore row leaves an empty string in its slot');

  async function dropStar(x, y) {
    await js(`(()=>{const canvas=document.querySelector('#le-canvas'),r=canvas.getBoundingClientRect(),data=new DataTransfer();
    document.querySelector('.le-glyph[title="<image:demo:star>"]').dispatchEvent(new DragEvent('dragstart',{dataTransfer:data,bubbles:true}));
    canvas.dispatchEvent(new DragEvent('drop',{dataTransfer:data,bubbles:true,cancelable:true,clientX:r.left+(32+${x})*3,clientY:r.top+${y}*3}));})()`);
  }
  await openLore(['First<newline><gold>Second', 'Third']);
  await dropStar(await js('CEPreview.measureText("<gold>Sec",{independentTags:true}).width'), 34);
  assert.deepEqual(await saveLore(), ['First<newline><gold>Sec<image:demo:star>ond', 'Third']);
  await openLore(['<shift:3>' + tag]);
  await dropStar(3, 25);
  assert.deepEqual(await saveLore(), [tag + '<shift:3>' + tag], 'drop keeps the preceding shift attached to its existing glyph');

  await openLore(['<shift:7><shift:20>X']);
  await js(`(() => {
    const source = document.querySelector('#le-source');
    source.setSelectionRange(2, 2);
    source.dispatchEvent(new MouseEvent('click'));
    const nudge = document.querySelector('#le-tools [data-step="1"]');
    nudge.click();
    nudge.click();
  })()`);
  assert.deepEqual(await saveLore(), ['<shift:9><shift:20>X'], 'consecutive nudges stay on the first shift at a shared boundary');

  await openLore(['<global:lines>']);
  await dropStar(await js('CEPreview.measureText("First",{independentTags:true}).width'), 25);
  assert.deepEqual(await saveLore(), ['<global:lines>' + tag], 'a drop at the right edge of an expanded row inserts after the source tag');

  await openLore(['A<gold>BC</gold>']);
  await js(`(() => {
    const source = document.querySelector('#le-source');
    source.setSelectionRange(3, 8);
    document.querySelector('.le-glyph[title="<image:demo:star>"]').click();
  })()`);
  assert.deepEqual(await saveLore(), ['A<gold>' + tag + 'C</gold>'], 'a glyph insertion preserves a partially selected tag');

  await openLore([tag]);
  clickGlyph(0);
  await waitFor('!document.querySelector("#le-y").disabled', 'glyph selected for undo test');
  await js('document.querySelector("#le-y").value=4;document.querySelector("#le-y").dispatchEvent(new Event("change"));void 0');
  await js(`(() => {
    const source = document.querySelector('#le-source');
    source.value = '';
    source.dispatchEvent(new InputEvent('input'));
    source.dispatchEvent(new KeyboardEvent('keydown', {key:'z',ctrlKey:true,bubbles:true,cancelable:true}));
  })()`);
  assert.equal(await js('document.querySelector("#le-y").value'), '4', 'undo restores the selected glyph and its staged movement');
  await js(`document.querySelector('#le-source').dispatchEvent(new KeyboardEvent('keydown', {key:'y',ctrlKey:true,bubbles:true,cancelable:true}));void 0`);
  assert.equal(await js('document.querySelector("#le-source").value'), '');
  assert.equal(await js('document.querySelector("#le-y").disabled'), true);
  await js('document.querySelector("#le-cancel").click()');

  const resetFont = await js(`CEPreview.parseText('<font:demo:outer><font:demo:inner><reset></font>X',{independentTags:true}).items[0].style.font`);
  assert.equal(resetFont, null, 'a closing font tag cannot restore a font scope cleared by reset');

  await openLore(['Original line']);
  await js('document.querySelector("#le-mini").click()');
  await waitFor('!document.querySelector("#mini-refresh").disabled', 'line formatter loaded for stale edit');
  await setLoreText('Changed from Lore');
  await js('document.querySelector("#mini-input").value="Changed from MiniMessage";document.querySelector("#mini-save").click()');
  assert.equal(await js('document.querySelector("#mini-save-issue")?.hidden'), false, 'stale line save keeps the formatter open');
  assert.equal(await js('document.querySelector("#mini-input").value'), 'Changed from MiniMessage');
  assert.equal(await js('document.querySelector("#le-source").value'), 'Changed from Lore');
  await js('document.querySelector("#mini-cancel").click();document.querySelector("#le-cancel").click()');

  await openLore(["<global:rank:'VIP: I'>"]);
  await js('document.querySelector("#le-tools [data-ct=picker]").click()');
  assert.ok(await js('Array.from(document.querySelector("#le-tools [data-ct=matches]").options).some(o=>o.value==="rank")'));
  assert.equal(await js('document.querySelector("#le-issues").hidden'), true, 'Lore resolves the variable, image and shift from disk');
  await js('document.querySelector("#le-tools [data-ct=picker]").click();document.querySelector("#le-mini").click()');
  await waitFor('document.querySelector("#mini-mc-canvas") && !document.querySelector("#mini-refresh").disabled', 'current-line formatter loaded');
  const renderedWidth = await js('document.querySelector("#mini-mc-canvas").width');
  await js('document.querySelector("#mini-globals").click()');
  assert.ok(await js('document.querySelector("#mini-mc-canvas").width') > renderedWidth, 'global preview toggle renders the raw tag');
  await js('document.querySelector("#mini-globals").click();document.querySelector("#mini-project-tools [data-step=\'-10\']").click();document.querySelector("#mini-project-tools [data-step=\'1\']").click()');
  assert.equal(await js('document.querySelector("#mini-input").value'), "<global:rank:'VIP: I'><shift:-9>", 'shift nudges update the same tag');
  await js('document.querySelector("#mini-save").click()');
  assert.deepEqual(await saveLore(), ["<global:rank:'VIP: I'><shift:-9>"]);

  await openLore(['<global:cycle_a><global:unknown>']);
  await waitFor('document.querySelector("#le-issues").textContent.includes("cycle_a") && document.querySelector("#le-issues").textContent.includes("unknown")', 'cyclic and missing globals are reported');
  await js('document.querySelector("#le-cancel").click()');

  const globalDoc = { global_variables: { line: '<global:live>', live: 'Hi' } };
  await js('window.__globalsParsed=CraftEngineInterpreter.render(' + JSON.stringify(variableFile) + ',' +
    JSON.stringify(YAML.dump(globalDoc)) + ',document.getElementById("form"));document.querySelector("[data-sf-action=mini-edit]").click();void 0');
  await waitFor('document.querySelector("#mini-mc-canvas") && !document.querySelector("#mini-refresh").disabled', 'global variable formatter loaded');
  assert.equal(await js('document.querySelector("#mini-preview-issues").hidden'), true, 'formatter sees the unsaved variable in the current form');
  await js('document.querySelector("#mini-project-tools [data-ct=picker]").click();document.querySelector("#mini-project-tools [data-ct=filter]").value="rank";document.querySelector("#mini-project-tools [data-ct=filter]").dispatchEvent(new Event("input"));document.querySelector("#mini-project-tools [data-ct=arguments]").value="O\'Brien: VIP";document.querySelector("#mini-project-tools [data-ct=insert]").click()');
  const rawGlobal = "<global:live><global:rank:'O\\'Brien: VIP'>";
  assert.equal(await js('document.querySelector("#mini-input").value'), rawGlobal, 'palette escapes quoted global arguments');
  assert.equal(await js('document.querySelector("#mini-preview-issues").hidden'), true, 'quoted arguments are parsed');
  const expanded = await js('(() => {' +
    'const result = CEPreview.parseText(' + JSON.stringify("<global:outer:'O\\'Brien: VIP'>") + ',{' +
    'independentTags:true, projectGlobals:{outer:"<global:inner:\'<arg:0>\'><newline>Done",inner:"<gold>[<arg:0>]</gold>"}});' +
    'return {lines:result.lines, text:result.items.map(item=>item.kind==="break"?"\\n":item.ch).join("")};})()');
  assert.deepEqual(expanded, { lines: 2, text: "[O'Brien: VIP]\nDone" }, 'nested global parameters and newlines render as components');
  fs.writeFileSync(variableFile, YAML.dump({ global_variables: { ...variables, rank: 'A much longer preview after refresh <arg:0>' } }));
  const beforeRefresh = await js('document.querySelector("#mini-mc-canvas").width');
  await js('document.querySelector("#mini-refresh").click()');
  await waitFor('!document.querySelector("#mini-refresh").disabled', 'resource refresh finished');
  assert.ok(await js('document.querySelector("#mini-mc-canvas").width') > beforeRefresh);
  await js('document.querySelector("#mini-save").click()');
  const savedVariables = YAML.load(await js('CraftEngineInterpreter.generateYAML(__globalsParsed)')).global_variables;
  assert.equal(savedVariables.line, rawGlobal);

  const nameDoc = { items: { 'demo:sword': { material: 'paper', data: { item_name: 'Original' } } } };
  await js('window.__nameParsed=CraftEngineInterpreter.render(' + JSON.stringify(file) + ',' +
    JSON.stringify(YAML.dump(nameDoc)) + ',document.getElementById("form"));' +
    'document.querySelector(\'.ce-sf-mini-wrap [data-sf-path="data.item_name"]\').closest(".ce-sf-mini-wrap").querySelector("button").click()');
  await waitFor('!document.querySelector("#mini-refresh").disabled', 'item name formatter loaded');
  const pickerFits = await js(`(() => {
    const win = document.querySelector('.cw-mini');
    WindowManager.windows.find(window => window.el === win).setSize(520, 460);
    win.querySelector('[data-ct=picker]').click();
    const body = win.querySelector('.cw-body').getBoundingClientRect();
    const picker = win.querySelector('.ct-picker').getBoundingClientRect();
    return picker.top >= body.top && picker.left >= body.left && picker.right <= body.right;
  })()`);
  assert.equal(pickerFits, true, 'project tag picker fits the minimum MiniMessage window');
  await js(`(() => {
    const input = document.querySelector('#mini-input');
    input.value = 'A<gold>BC</gold>';
    input.setSelectionRange(3, 8);
    document.querySelector('.mini-tag-btn').dispatchEvent(new MouseEvent('contextmenu'));
  })()`);
  assert.equal(await js('document.querySelector("#mini-input").value'), 'A<gold><b>B</b>C</gold>',
    'quick formatting keeps partially selected tags intact');
  await js('document.querySelector("#mini-input").value="<gold>First\\nSecond";document.querySelector("#mini-save").click()');
  assert.equal(await js('document.querySelector(\'textarea[data-sf-path="data.item_name"]\').value'), '<gold>First\nSecond');
  assert.equal(YAML.load(await js('CraftEngineInterpreter.generateYAML(__nameParsed)')).items['demo:sword'].data.item_name, '<gold>First\nSecond');

  let releaseCatalog;
  holdCatalog = new Promise(resolve => { releaseCatalog = resolve; });
  try {
    await js('document.querySelector(\'.ce-sf-mini-wrap [data-sf-path="data.item_name"]\').closest(".ce-sf-mini-wrap").querySelector("button").click()');
    for (let i = 0; i < 120 && !waitingForCatalog; i++) await new Promise(resolve => setTimeout(resolve, 50));
    assert.ok(waitingForCatalog, 'first file catalog read is paused');
    await js('CraftEngineInterpreter.render(' + JSON.stringify(variableFile) + ',' +
      JSON.stringify(YAML.dump(globalDoc)) + ',document.getElementById("form"));void 0');
    assert.equal(await js('__activeAssetsFile'), variableFile);
  } finally {
    holdCatalog = null; releaseCatalog();
  }
  await waitFor('!document.querySelector("#mini-refresh").disabled', 'catalog finished after switching files');
  assert.equal(await js('__activeAssetsFile'), variableFile, 'a late catalog result cannot select the old file');
  await js('document.querySelector("#mini-refresh").click()');
  await waitFor('!document.querySelector("#mini-refresh").disabled', 'stale editor refresh finished');
  assert.equal(await js('__activeAssetsFile'), variableFile, 'refreshing a stale editor does not switch the shared index');
  await js('document.querySelector("#mini-cancel").click()');

  const furniture = {
    material: 'paper', behavior: { type: 'furniture_item', furniture: 'demo:chair' },
    data: { item_name: '<gold>Chair', tooltip_style: 'demo:chair', lore: originalLore }
  };
  const previewComplexLore = [{ content: '<gold>Original', priority: 5, split_lines: true }, '', '<gray>Last'];
  const previewDoc = {
    items: { 'demo:chair': furniture, 'demo:table': { material: 'paper', data: { lore: previewComplexLore } },
      'demo:blank': { material: 'paper', description: 'Not Lore' } },
    furniture: { 'demo:model': { settings: { item: 'demo:chair' }, variants: {} } }
  };
  await js(`window.__previewParsed=CraftEngineInterpreter.render(${JSON.stringify(file)},
    ${JSON.stringify(YAML.dump(previewDoc))},document.querySelector('#form'));
    CEMCAssets.status=()=>({state:'idle'});
    window.__scenes=[];
    const originalRender = CEPreview.renderScene;
    CEPreview.renderScene = function(canvas, scene){__scenes.push(scene);return originalRender(canvas, scene)};
    document.querySelector('[data-action=ce-preview-entry]').click();`);
  assert.equal(await js('CEPreviewPanel.getState().scene'), 'furniture');
  await js('document.querySelector("#pv-edit-lore").click()');
  await waitFor('document.querySelector("#le-save") && !document.querySelector("#le-save").disabled', 'opened Lore from furniture preview');
  assert.equal(await js('document.querySelector("#le-source").value'), originalLore.join('\n'));
  assert.equal(await js('document.querySelector("#le-tooltip").checked'), true);
  const revised = ['<red><image:demo:star><shift:1>', '', "<global:rank:'Chair'>"];
  const savePreviewLore = value => js(`(() => {
    const source = document.querySelector('#le-source');
    source.value = ${JSON.stringify(value)};
    source.dispatchEvent(new Event('input', { bubbles: true }));
    document.querySelector('#le-save').click();
  })()`);
  await savePreviewLore(revised.join('\n'));
  await waitFor('!document.querySelector(".cw-lore")', 'saved furniture preview Lore');
  assert.equal(await js('document.querySelector(\'textarea[data-sf-path="data.lore"]\').value'), revised.join('\n'));
  await js('document.querySelector("[data-pv-scene=lore]").click()');
  await waitFor('__scenes.at(-1)?.type === "lore"', 'displayed Lore scene');
  assert.deepEqual(await js('__scenes.at(-1).lore'), revised);
  assert.equal(await js('__scenes.at(-1).tooltipStyle'), 'demo:chair');
  assert.equal(await js('__scenes.at(-1).data.item_name'), '<gold>Chair');
  await js('document.querySelector("#pv-edit-lore-draft").click()');
  await waitFor('document.querySelector("#le-save") && !document.querySelector("#le-save").disabled', 'opened Lore preview draft');
  await savePreviewLore('Preview only');
  await waitFor('__scenes.at(-1)?.lore?.[0] === "Preview only"', 'applied draft to the scene');
  assert.deepEqual(YAML.load(await js('CraftEngineInterpreter.generateYAML(__previewParsed)')).items['demo:chair'].data.lore, revised);
  await js('document.querySelector("#pv-use-lore-draft").click()');
  await waitFor('__scenes.at(-1)?.lore?.[0] === ' + JSON.stringify(revised[0]), 'restored configured Lore');

  const switchEntry = (section, entry) => js(`(() => {const form=document.querySelector('#form');
    Object.assign(form._ceUi,{section:${section},entry:${entry}});form._ceRenderFn()})()`);
  await switchEntry(0, 1);
  assert.equal(await js('document.querySelector("#pv-lore-line").options.length'), 3);
  await js('document.querySelector("#pv-edit-lore").click()');
  await waitFor('document.querySelector("#le-save") && !document.querySelector("#le-save").disabled', 'opened complex Lore line');
  await savePreviewLore('Edited line');
  await waitFor('!document.querySelector(".cw-lore")', 'saved complex Lore line');
  assert.deepEqual(YAML.load(await js('CraftEngineInterpreter.generateYAML(__previewParsed)')).items['demo:table'].data.lore,
    [{ ...previewComplexLore[0], content: 'Edited line' }, '', previewComplexLore[2]]);
  await switchEntry(0, 2);
  await js('document.querySelector("#pv-edit-lore").click()');
  await waitFor('document.querySelector("#le-save") && !document.querySelector("#le-save").disabled', 'opened item without Lore');
  assert.equal(await js('document.querySelector("#le-source").value'), '', 'description does not become configured Lore');
  await switchEntry(1, 0);
  await savePreviewLore('Stale');
  await waitFor('document.querySelector("#le-status")?.classList.contains("le-error")', 'stale editor cannot save after selecting another entry');
  await js('document.querySelector("#le-cancel").click()');
  assert.equal(YAML.load(await js('CraftEngineInterpreter.generateYAML(__previewParsed)')).items['demo:blank'].data, undefined);

  detached = new BrowserWindow({ width: 1024, height: 800, show: false,
    webPreferences: { preload: path.join(ROOT, 'preload.js'), contextIsolation: true, nodeIntegration: false, backgroundThrottling: false } });
  await detached.loadFile(path.join(ROOT, 'ce-preview-window.html'));
  const detachedJS = code => detached.webContents.executeJavaScript(code, true);
  for (let i = 0; i < 120 && !await detachedJS('!!document.querySelector("#pv-edit-lore")'); i++)
    await new Promise(resolve => setTimeout(resolve, 50));
  assert.ok(await detachedJS('!!document.querySelector("#pv-edit-lore")'), 'standalone preview mounted');
  await detachedJS('document.querySelector("#pv-edit-lore").click()');
  await waitFor('document.querySelector("#le-save") && !document.querySelector("#le-save").disabled', 'detached preview opens shared editor on the linked item');
  assert.equal(lastPreview.entryKey, 'demo:model');
  assert.equal(await js('document.querySelector("#le-source").value'), revised.join('\n'));
  await savePreviewLore('Updated from detached preview');
  await waitFor('!document.querySelector(".cw-lore")', 'saved the linked item');
  assert.deepEqual(YAML.load(await js('CraftEngineInterpreter.generateYAML(__previewParsed)')).items['demo:chair'].data.lore,
    ['Updated from detached preview']);
  await detachedJS('document.querySelector("[data-pv-scene=lore]").click();document.querySelector("#pv-edit-lore-draft").click()');
  for (let i = 0; i < 120 && !await detachedJS('document.querySelector("#le-save") && !document.querySelector("#le-save").disabled'); i++)
    await new Promise(resolve => setTimeout(resolve, 50));
  assert.equal(await detachedJS('document.querySelector("#le-source").value'), 'Updated from detached preview', 'detached preview received edited Lore');
  await detachedJS('document.querySelector("#le-cancel").click()');
  detached.destroy(); detached = null;

  assert.deepEqual(errors, []);
  console.log('Lore Chromium integration tests passed. Screenshot: ' + shot);
  win.destroy(); cleanup(); app.exit(0);
}
main().catch(error => { console.error(error); if (detached) detached.destroy(); if (win) win.destroy(); cleanup(); app.exit(1); });
