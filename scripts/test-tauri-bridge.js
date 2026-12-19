'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

const calls = [];
const eventListeners = new Map();
const childWindows = new Map();
const tauri = {
  core: {
    invoke: async (command, args) => {
      calls.push({ command, args });
      if (command === 'read_file') return { success: true, content: 'fixture' };
      if (command === 'set_preview_payload') return true;
      if (command === 'set_checks_payload') return true;
      if (command === 'update_preview_payload') return true;
      return { success: true };
    }
  },
  dialog: {
    open: async () => '/tmp/example.yml',
    save: async () => '/tmp/saved.yml'
  },
  event: {
    listen: async (name, callback) => {
      eventListeners.set(name, callback);
      return () => eventListeners.delete(name);
    },
    emit: async () => {}
  },
  window: {
    getCurrentWindow: () => ({ onCloseRequested: () => {} })
  },
  webviewWindow: {
    WebviewWindow: class {
      constructor(label, options) {
        this.label = label;
        this.options = options;
        childWindows.set(label, this);
      }
      async once(event, callback) {
        const fail = this.constructor.fail;
        if (event === (fail ? 'tauri://error' : 'tauri://created')) {
          if (fail) childWindows.delete(this.label);
          callback({ payload: fail });
        }
      }
      async isMinimized() { return !!this.minimized; }
      async unminimize() { this.minimized = false; }
      async setFocus() { this.focused = true; }
      close() { childWindows.delete(this.label); }
      static async getByLabel(label) { return childWindows.get(label); }
    }
  }
};
const window = { __TAURI__: tauri };
const context = vm.createContext({ window, console: { info() {} } });
const bridge = fs.readFileSync(require.resolve('../tauri-bridge.js'), 'utf8');

(async () => {
  vm.runInContext(bridge, context, { filename: 'tauri-bridge.js' });
  const api = window.tauriAPI;
  assert.ok(api, 'Tauri bridge exposes the desktop API');
  assert.equal((await api.readFile('/tmp/example.yml')).content, 'fixture');
  assert.equal(calls.at(-1).command, 'read_file');
  assert.equal(calls.at(-1).args.path, '/tmp/example.yml');
  assert.equal((await api.openFile({ properties: ['openFile'] }))[0], '/tmp/example.yml');
  assert.equal(
    (await api.ai.chat({ endpoint: 'https://example.test', model: 'test' }, [])).success,
    true
  );
  assert.ok(calls.some((entry) => entry.command === 'ai_chat'));
  assert.equal(await api.preview.openWindow({ file: 'test.yml' }), true);
  assert.equal(childWindows.get('preview').options.url, 'ce-preview-window.html');
  assert.equal(await api.checks.open({ files: [] }), true);
  assert.equal(childWindows.get('checks').options.url, 'checks.html');
  const checks = childWindows.get('checks');
  checks.minimized = true;
  await api.checks.open({ files: [] });
  assert.equal(checks.minimized, false);
  assert.equal(checks.focused, true);
  assert.equal(childWindows.get('checks'), checks);
  checks.close();
  tauri.webviewWindow.WebviewWindow.fail = 'creation failed';
  await assert.rejects(api.checks.open({}), /creation failed/);
  assert.equal(await api.preview.isWindowOpen(), true);
  await api.preview.closeWindow();
  assert.equal(await api.preview.isWindowOpen(), false);
  console.log('Tauri bridge checks passed.');
})().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
