/* Tauri 2 compatibility bridge.
 * Keeps the renderer-facing electronAPI name during the migration so the
 * existing editor UI can be moved incrementally. Electron preload wins when
 * the app is still launched with Electron.
 */
(function () {
  'use strict';
  if (window.electronAPI || !window.__TAURI__ || !window.__TAURI__.core) return;

  const invoke = window.__TAURI__.core.invoke;
  const dialog = window.__TAURI__.dialog;
  const call = (command, args) => invoke(command, args || {});
  const fsCall = (command, args) => call(command, args).catch(function (error) {
    return { success: false, error: String(error && error.message || error) };
  });
  const asArray = (value) => value == null ? [] : (Array.isArray(value) ? value : [value]);

  const api = {
    openDirectory: () => dialog && dialog.open
      ? dialog.open({ directory: true, multiple: false }).then(asArray)
      : call('open_directory').then(asArray),
    openFile: (options) => dialog && dialog.open
      ? dialog.open(Object.assign({ multiple: true }, options || {})).then(asArray)
      : call('open_file').then(asArray),
    saveFile: (options) => dialog && dialog.save
      ? dialog.save(options || {})
      : call('save_file'),
    readFile: (filePath) => fsCall('read_file', { path: filePath }),
    writeFile: (filePath, content) => fsCall('write_file', { path: filePath, content }),
    readdir: (dirPath) => fsCall('read_dir', { path: dirPath }),
    mkdir: (dirPath) => fsCall('make_dir', { path: dirPath }),
    stat: (filePath) => fsCall('file_stat', { path: filePath }),
    copyFile: (src, dest) => fsCall('copy_file', { src, dest }),
    deleteFile: (filePath) => fsCall('delete_file', { path: filePath }),
    copyPath: (src, dest) => fsCall('copy_path', { src, dest }),
    renamePath: (oldPath, newPath) => fsCall('rename_path', { oldPath, newPath }),
    showItemInFolder: (filePath) => fsCall('show_item_in_folder', { path: filePath }),
    getAppPath: () => call('app_path'),
    listFonts: () => fsCall('list_fonts'),
    appVersion: '1.3.3',

    minimize: () => call('window_minimize'),
    maximize: () => call('window_maximize'),
    close: () => call('window_close'),
    openDevTools: () => Promise.resolve(),
    toggleDevTools: () => Promise.resolve(),
    isMaximized: () => call('window_is_maximized'),
    openExternal: (url) => fsCall('open_external', { url }),
    onBeforeClose: () => {},
    confirmClose: () => call('window_close'),

    ce: {
      resolveProjectRoot: () => Promise.resolve({ found: false }),
      loreImages: () => Promise.resolve({ success: false, error: 'Tauri migration pending' }),
      saveLoreVariants: () => Promise.resolve({ success: false, error: 'Tauri migration pending' }),
      finishLoreSave: () => Promise.resolve({ success: false, error: 'Tauri migration pending' })
    },
    mc: {
      scanAssets: () => Promise.resolve({ ok: false, error: 'Tauri migration pending' }),
      scanNamespace: () => Promise.resolve({ ok: false, error: 'Tauri migration pending' }),
      readSoundEvents: () => Promise.resolve({ ok: false, error: 'Tauri migration pending' }),
      readBinary: (filePath) => fsCall('read_file', { path: filePath }),
      readText: (filePath) => fsCall('read_file', { path: filePath }),
      detectRoots: () => Promise.resolve({ ok: true, roots: [] })
    },
    preview: {
      openWindow: () => Promise.resolve(false),
      updateWindow: () => Promise.resolve(false),
      editLore: () => Promise.resolve(false),
      getPayload: () => Promise.resolve(null),
      closeWindow: () => Promise.resolve(false),
      isWindowOpen: () => Promise.resolve(false),
      onFromWindow: () => {}, onClosed: () => {}, onUpdate: () => {}
    },
    checks: {
      open: () => Promise.resolve(false), update: () => Promise.resolve(false),
      getData: () => Promise.resolve(null), requestRescan: () => Promise.resolve(false),
      gotoIssue: () => Promise.resolve(false), onUpdate: () => {}, onRescan: () => {}, onGoto: () => {}
    },
    remote: {
      startServer: () => Promise.reject(new Error('Remote mode is not migrated to Tauri yet')),
      stopServer: () => Promise.resolve(), getServerStatus: () => Promise.resolve({ state: 'offline' }),
      confirmClient: () => Promise.resolve(), rejectClient: () => Promise.resolve(),
      setClientPermission: () => Promise.resolve(), setClientFilePermission: () => Promise.resolve(),
      disconnectClient: () => Promise.resolve(), disconnectAll: () => Promise.resolve(),
      applyApprovedWrite: () => Promise.resolve(), notifyFileChangeRejected: () => Promise.resolve(),
      applyApprovedDelete: () => Promise.resolve(), notifyFileDeleteRejected: () => Promise.resolve(),
      connectToServer: () => Promise.reject(new Error('Remote mode is not migrated to Tauri yet')),
      disconnectFromServer: () => Promise.resolve(), getClientStatus: () => Promise.resolve({ state: 'offline' }),
      requestFileRead: () => Promise.resolve(), requestFileWrite: () => Promise.resolve(),
      requestFileList: () => Promise.resolve(), requestFileDelete: () => Promise.resolve(),
      notifyEditingStart: () => Promise.resolve(), notifyEditingEnd: () => Promise.resolve(),
      requestEditingList: () => Promise.resolve([]), onEvent: () => {}, removeEventListeners: () => {}
    },
    ai: {
      getUserDataPath: () => call('app_path'),
      loadPrompts: () => Promise.resolve({ success: false, prompts: [] }),
      saveUserPrompt: () => Promise.resolve({ success: false }),
      deleteUserPrompt: () => Promise.resolve({ success: false }),
      chat: () => Promise.reject(new Error('AI bridge is not migrated to Tauri yet')),
      onChunk: () => {}, onDone: () => {}, onError: () => {}, removeListeners: () => {}
    }
  };

  window.electronAPI = api;
  window.testAPI = { test: () => 'Tauri API working' };
  console.info('[TAURI] compatibility bridge ready');
})();
