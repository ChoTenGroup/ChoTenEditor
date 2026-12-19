/* Desktop API adapter backed by Tauri 2 commands, dialogs, events, and windows. */
(function () {
  'use strict';
  if (window.tauriAPI || !window.__TAURI__ || !window.__TAURI__.core) return;

  const invoke = window.__TAURI__.core.invoke;
  const dialog = window.__TAURI__.dialog;
  const events = window.__TAURI__.event;
  const windows = window.__TAURI__.webviewWindow;
  const currentWindow = window.__TAURI__.window && window.__TAURI__.window.getCurrentWindow();
  const call = (command, args) => invoke(command, args || {});
  const fsCall = (command, args) => call(command, args).catch(function (error) {
    return { success: false, error: String(error && error.message || error) };
  });
  const asArray = (value) => value == null ? [] : (Array.isArray(value) ? value : [value]);
  function dialogOptions(options, defaults) {
    const source = Object.assign({}, defaults || {}, options || {});
    const result = {};
    ['title', 'defaultPath', 'filters'].forEach(function (key) { if (source[key] != null) result[key] = source[key]; });
    result.directory = source.directory === true || (Array.isArray(source.properties) && source.properties.includes('openDirectory'));
    result.multiple = source.multiple === true || (Array.isArray(source.properties) && source.properties.includes('multiSelections'));
    return result;
  }
  const listeners = new Map();
  function subscribe(key, eventName, callback) {
    const old = listeners.get(key);
    if (old) old();
    if (!events || !events.listen) return;
    const token = {};
    listeners.set(key, token);
    events.listen(eventName, function (event) { callback(event.payload); })
      .then(function (unlisten) {
        if (listeners.get(key) !== token) { unlisten(); return; }
        listeners.set(key, unlisten);
      });
  }
  async function findChild(label) {
    return windows && windows.WebviewWindow ? windows.WebviewWindow.getByLabel(label) : null;
  }
  async function openChild(label, title, url, width, height, minWidth, minHeight) {
    const existing = await findChild(label);
    if (existing) {
      if (await existing.isMinimized()) await existing.unminimize();
      await existing.setFocus();
      return true;
    }
    const child = new windows.WebviewWindow(label, {
      url: url, title: title, width: width, height: height,
      minWidth: minWidth, minHeight: minHeight, decorations: true, resizable: true
    });
    return new Promise((resolve, reject) => {
      child.once('tauri://created', () => resolve(true));
      child.once('tauri://error', event => reject(new Error(String(event.payload))));
    });
  }
  let previewPayload = null;
  let checksPayload = null;

  const api = {
    openDirectory: () => dialog && dialog.open
      ? dialog.open(dialogOptions({}, { directory: true, multiple: false })).then(asArray)
      : call('open_directory').then(asArray),
    openFile: (options) => dialog && dialog.open
      ? dialog.open(dialogOptions(options, { multiple: true })).then(asArray)
      : call('open_file').then(asArray),
    saveFile: (options) => dialog && dialog.save
      ? dialog.save(dialogOptions(options, { directory: false, multiple: false }))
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
    appVersion: '1.4.2',

    minimize: () => call('window_minimize'),
    maximize: () => call('window_maximize'),
    close: () => call('window_close'),
    openDevTools: () => call('window_open_devtools'),
    toggleDevTools: () => call('window_toggle_devtools'),
    isMaximized: () => call('window_is_maximized'),
    openExternal: (url) => fsCall('open_external', { url }),
    onBeforeClose: (callback) => {
      if (currentWindow && currentWindow.onCloseRequested) {
        currentWindow.onCloseRequested(function (event) {
          event.preventDefault();
          callback();
        });
      }
    },
    confirmClose: () => call('window_confirm_close'),

    ce: {
      resolveProjectRoot: (filePath) => call('resolve_project_root', { filePath }),
      loreImages: (file, lang) => call('lore_images', { file, lang }),
      saveLoreVariants: (payload) => call('save_lore_variants', { payload }),
      finishLoreSave: (id, applied) => call('finish_lore_save', { id, applied })
    },
    mc: {
      scanAssets: (root) => call('scan_assets', { root }),
      scanNamespace: (nsDir, namespace) => call('scan_namespace', { nsDir, namespace }),
      readSoundEvents: (nsDir, langName) => call('read_sound_events', { nsDir, langName }),
      readBinary: (filePath) => fsCall('read_binary', { path: filePath }),
      readText: (filePath) => fsCall('read_file', { path: filePath }),
      detectRoots: () => call('detect_asset_roots')
    },
    preview: {
      openWindow: async (payload) => {
        if (payload) previewPayload = payload;
        await call('set_preview_payload', { payload: previewPayload });
        return openChild('preview', 'MC Preview — ChoTenEditor', 'ce-preview-window.html', 880, 700, 420, 320);
      },
      updateWindow: async (payload, matchEntry) => {
        if (matchEntry) {
          const a = previewPayload, b = payload;
          if (!a || !b || a.loreEntryId !== b.loreEntryId || a.file !== b.file ||
              a.section !== b.section || a.entryKey !== b.entryKey) return { ok: false };
          payload = Object.assign({}, payload, { scene: a.scene });
        }
        previewPayload = payload || null;
        return { ok: await call('update_preview_payload', { payload: previewPayload }) };
      },
      editLore: (request) => call('preview_edit_lore', { request }),
      getPayload: () => call('get_preview_payload'),
      closeWindow: async () => {
        const child = await findChild('preview');
        return child ? child.close() : Promise.resolve({ ok: true });
      },
      isWindowOpen: async () => !!(await findChild('preview')),
      onFromWindow: (callback) => subscribe('preview:fromWindow', 'preview:fromWindow', callback),
      onClosed: (callback) => subscribe('preview:closed', 'preview:closed', callback),
      onUpdate: (callback) => subscribe('preview:update', 'preview:update', callback)
    },
    checks: {
      open: async (payload) => {
        checksPayload = payload || null;
        await call('set_checks_payload', { payload: checksPayload });
        return openChild('checks', 'Checks — ChoTenEditor', 'checks.html', 1100, 780, 720, 420);
      },
      update: async (payload) => {
        checksPayload = payload || null;
        await call('set_checks_payload', { payload: checksPayload });
        if (events && events.emit) await events.emit('checks:update', checksPayload);
        return { ok: true };
      },
      getData: () => call('get_checks_payload'),
      requestRescan: () => call('request_checks_rescan'),
      gotoIssue: (issue) => call('checks_goto_issue', { issue: issue || {} }),
      onUpdate: (callback) => subscribe('checks:update', 'checks:update', callback),
      onRescan: (callback) => subscribe('checks:rescan', 'checks:rescan', callback),
      onGoto: (callback) => subscribe('checks:goto', 'checks:goto', callback)
    },
    remote: {
      startServer: (opts) => call('remote_start_server', {
        port: opts.port, password: opts.password, allowDifferentVersions: opts.allowDifferentVersions
      }),
      stopServer: () => call('remote_stop_server'),
      getServerStatus: () => call('remote_server_status'),
      confirmClient: (opts) => call('remote_confirm_client', { clientId: opts.clientId }),
      rejectClient: (opts) => call('remote_reject_client', { clientId: opts.clientId }),
      setClientPermission: (opts) => call('remote_set_client_permission', { clientId: opts.clientId, permission: opts.permission }),
      setClientFilePermission: (opts) => call('remote_set_client_file_permission', { clientId: opts.clientId, filePath: opts.filePath, permission: opts.permission }),
      disconnectClient: (opts) => call('remote_disconnect_client', { clientId: opts.clientId }),
      disconnectAll: () => call('remote_disconnect_all'),
      applyApprovedWrite: (opts) => call('remote_apply_approved_write', { clientId: opts.clientId, filePath: opts.filePath, content: opts.content }),
      notifyFileChangeRejected: (opts) => call('remote_notify_write_rejected', { clientId: opts.clientId, filePath: opts.filePath }),
      applyApprovedDelete: (opts) => call('remote_apply_approved_delete', { clientId: opts.clientId, filePath: opts.filePath }),
      notifyFileDeleteRejected: (opts) => call('remote_notify_delete_rejected', { clientId: opts.clientId, filePath: opts.filePath }),
      connectToServer: (opts) => call('remote_connect_to_server', {
        host: opts.host, port: opts.port, password: opts.password, version: opts.version
      }),
      disconnectFromServer: () => call('remote_disconnect_from_server'),
      getClientStatus: () => call('remote_client_status'),
      requestFileRead: (opts) => call('remote_request_file_read', { filePath: opts.filePath }),
      requestFileWrite: (opts) => call('remote_request_file_write', { filePath: opts.filePath, content: opts.content }),
      requestFileList: (opts) => call('remote_request_file_list', { dirPath: opts.dirPath }),
      requestFileDelete: (opts) => call('remote_request_file_delete', { filePath: opts.filePath }),
      notifyEditingStart: (opts) => call('remote_notify_editing_start', { filePath: opts.filePath }),
      notifyEditingEnd: (opts) => call('remote_notify_editing_end', { filePath: opts.filePath }),
      requestEditingList: () => call('remote_request_editing_list'),
      onEvent: (callback) => subscribe('remote:event', 'remote:event', (payload) => callback(payload.type, payload.data)),
      removeEventListeners: () => {
        const unlisten = listeners.get('remote:event');
        if (unlisten) unlisten();
        listeners.delete('remote:event');
      }
    },
    ai: {
      getUserDataPath: () => call('user_data_path'),
      loadPrompts: () => fsCall('load_prompts'),
      saveUserPrompt: (name, content) => fsCall('save_user_prompt', { name, content }),
      deleteUserPrompt: (name) => fsCall('delete_user_prompt', { name }),
      chat: (config, messages) => call('ai_chat', {
        endpoint: config.endpoint, model: config.model, apiKey: config.apiKey,
        messages: messages, maxTokens: config.maxTokens,
        temperature: config.temperature, systemPrompt: config.systemPrompt
      }),
      onChunk: (callback) => subscribe('ai:chunk', 'ai:chunk', callback),
      onDone: (callback) => subscribe('ai:done', 'ai:done', callback),
      onError: (callback) => subscribe('ai:error', 'ai:error', callback),
      removeListeners: () => ['ai:chunk', 'ai:done', 'ai:error'].forEach(function (key) {
        const unlisten = listeners.get(key);
        if (unlisten) unlisten();
        listeners.delete(key);
      })
    }
  };

  window.tauriAPI = api;
  console.info('[TAURI] desktop API ready');
})();
