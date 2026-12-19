/* Shared visual editor shell used by CraftEngine, Sertraline and other interpreters. */
(function (root) {
  'use strict';
  function esc(value) {
    return String(value == null ? '' : value).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }
  function render(container, options) {
    if (!container) return;
    options = options || {};
    var cls = options.className ? ' ' + options.className : '';
    var badge = options.badge || '';
    var toolbar = options.toolbar || '';
    var sections = options.sections || '';
    var entries = options.entries || '';
    var entryFooter = options.entryFooter || '';
    var main = options.main || '';
    container.innerHTML = '<div class="ce-container' + cls + '"><div class="ce-header"><div class="ce-badge"' + (options.badgeId ? ' id="' + esc(options.badgeId) + '"' : '') + '>' + badge + '</div><div class="ce-toolbar">' + toolbar + '</div></div><div class="ce-layout"><div class="ce-sections">' + sections + '</div><div class="ce-entry-list"><div class="ce-entry-scroll">' + entries + '</div>' + entryFooter + '</div><div class="ce-main">' + main + '</div></div></div>';
  }
  root.VisualEditorShell = { render: render, esc: esc };
})(typeof window !== 'undefined' ? window : globalThis);
