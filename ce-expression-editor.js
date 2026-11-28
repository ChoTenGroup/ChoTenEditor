/* Context-aware visual helper for CraftEngine numeric expressions. */
(function (root) {
  'use strict';
  var active = null;

  function tr(zh, en) {
    var lang = root.I18N && root.I18N.lang ? String(root.I18N.lang) : '';
    return lang.toLowerCase().indexOf('zh') === 0 ? zh : en;
  }
  function esc(value) {
    return String(value == null ? '' : value).replace(/[&<>"']/g, function (ch) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch];
    });
  }
  function button(label, insert, title, extra) {
    return '<button type="button" class="cee-token" data-cee-insert="' + esc(insert) + '"' +
      (extra ? ' data-cee-cursor="' + esc(extra) + '"' : '') +
      (title ? ' title="' + esc(title) + '"' : '') + '>' + esc(label) + '</button>';
  }
  function open(value, options, onSave) {
    options = options || {};
    if (active) {
      active.win.el.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }));
      return active.win;
    }
    if (!root.WindowManager || typeof document === 'undefined') return null;

    var context = options.context || 'value';
    var attrIds = Array.isArray(options.attributes) ? options.attributes.slice() : [];
    var currentAttr = options.currentAttribute || '';
    if (context === 'derived' && currentAttr) attrIds = attrIds.filter(function (id) { return id !== currentAttr; });
    attrIds.sort();
    var unique = [];
    attrIds.forEach(function (id) { if (id && unique.indexOf(id) === -1) unique.push(String(id)); });
    attrIds = unique;
    var variables = {
      value: ['value'],
      sync: ['value', 'base'],
      operation: ['base', 'current', 'amount'],
      damage: ['damage', 'is_critical', 'is_sweep', 'attack_strength', 'is_attack_ready', 'shoot_force']
    };
    var labels = {
      derived: tr('派生属性', 'Derived attribute'), value: tr('原版属性转换', 'Vanilla value transform'),
      sync: tr('同步数值', 'Sync value'), operation: tr('自定义运算', 'Custom operation'),
      damage: tr('伤害公式', 'Damage formula')
    };
    var help = {
      derived: tr('插入其它自定义属性 ID 作为变量。属性可在任意配置文件中定义；不要引用自身或形成间接循环。', 'Insert another custom attribute ID as a variable. Definitions may live in any configuration file; do not reference itself or create an indirect cycle.'),
      value: tr('此上下文只提供 value。留空时保持原版属性基础值不变。', 'Only value is available in this context. Leave the expression empty to keep the vanilla base unchanged.'),
      sync: tr('value 是自定义属性的有效值，base 是本次计算基础值；ratio 模式要求 base 不为 0。', 'value is the custom attribute effective value; base is this calculation base. The ratio mode requires base != 0.'),
      operation: tr('base 在当前运算阶段开始时取值且保持不变；current 是应用当前修饰符前的值；amount 是修饰量。', 'base is captured at the start of this operation stage; current is the value before this modifier; amount is the modifier amount.'),
      damage: tr('damage 始终是进入公式时的基础伤害。shoot_force 在不可用时为 1；属性占位符可读取攻击者或受击者属性。', 'damage is the base damage on formula entry. shoot_force is 1 when unavailable; attribute placeholders read attacker or victim attributes.')
    };
    var title = tr('CraftEngine 表达式编辑器', 'CraftEngine Expression Editor') + ' — ' + (labels[context] || labels.value);
    var content = document.createElement('div');
    content.className = 'cee-content';
    var variableButtons = (variables[context] || []).map(function (name) { return button(name, name); }).join('');
    var attrTools = '';
    if (context === 'derived' || context === 'damage') {
      if (attrIds.length) {
        attrTools = '<div class="cee-attr-row"><label for="cee-attribute">' + esc(tr('属性 ID', 'Attribute ID')) + '</label>' +
          '<select class="cee-select" id="cee-attribute">' + attrIds.map(function (id) { return '<option value="' + esc(id) + '">' + esc(id) + '</option>'; }).join('') + '</select>' +
          (context === 'derived' ? '<button type="button" class="cee-token" data-cee-attribute="derived">' + esc(tr('插入属性变量', 'Insert attribute')) + '</button>' :
            '<button type="button" class="cee-token" data-cee-attribute="attacker">&lt;attacker_attr:…&gt;</button>' +
            '<button type="button" class="cee-token" data-cee-attribute="victim">&lt;victim_attr:…&gt;</button>') + '</div>';
      } else {
        attrTools = '<div class="cee-empty">' + esc(tr('当前项目尚未发现属性定义；仍可在公式中手动输入属性 ID。', 'No attribute definitions found in this project; you can still type attribute IDs in the expression.')) + '</div>';
      }
    }
    var damageTools = context === 'damage'
      ? '<div class="cee-group"><div class="cee-label">' + esc(tr('属性占位符', 'Attribute placeholders')) + '</div>' +
        button('<attacker_attr:…>', '<attacker_attr:demo:attribute>') +
        button('<victim_attr:…>', '<victim_attr:demo:attribute>') +
        button('<arg:direct_entity.speed:0>', '<arg:direct_entity.speed:0>') + '</div>'
      : '';
    content.innerHTML =
      '<div class="cee-intro">' + esc(help[context] || help.value) + '</div>' +
      '<div class="cee-layout"><aside class="cee-tools">' +
        '<section class="cee-group"><div class="cee-label">' + esc(tr('上下文变量', 'Context variables')) + '</div>' +
        (variableButtons || '<span class="cee-empty">' + esc(tr('使用右侧属性列表插入变量', 'Use the attribute list to insert variables')) + '</span>') + '</section>' +
        attrTools +
        '<section class="cee-group"><div class="cee-label">' + esc(tr('运算符', 'Operators')) + '</div>' +
          [' + ', ' - ', ' * ', ' / ', ' % ', '(', ')'].map(function (op) { return button(op, op); }).join('') +
        '</section>' +
        '<section class="cee-group"><div class="cee-label">' + esc(tr('函数模板', 'Function templates')) + '</div>' +
          button('MIN(a, b)', 'MIN(0, 0)', tr('返回较小值', 'Returns the smaller value'), '5') +
          button('MAX(a, b)', 'MAX(0, 0)', tr('返回较大值', 'Returns the larger value'), '5') +
        '</section>' + damageTools +
      '</aside><main class="cee-main">' +
        '<label class="cee-label" for="cee-source">' + esc(tr('表达式', 'Expression')) + '</label>' +
        '<textarea id="cee-source" class="cee-source" spellcheck="false"></textarea>' +
        '<div class="cee-preview-head"><span class="cee-label">' + esc(tr('令牌预览', 'Token preview')) + '</span>' +
          '<span class="cee-preview-note">' + esc(tr('此预览只拆分显示文本令牌，不执行公式', 'Token view only; the formula is not evaluated')) + '</span></div>' +
        '<div id="cee-preview" class="cee-preview" aria-live="polite"></div>' +
        '<div id="cee-status" class="cee-status" role="status"></div>' +
      '</main></div>' +
      '<footer class="cee-footer"><button type="button" class="mini-btn" id="cee-cancel">' + esc(tr('取消', 'Cancel')) + '</button>' +
      '<button type="button" class="mini-btn mini-btn-primary" id="cee-save">' + esc(tr('应用表达式', 'Apply expression')) + '</button></footer>';
    var source = content.querySelector('#cee-source');
    var preview = content.querySelector('#cee-preview');
    var status = content.querySelector('#cee-status');
    source.value = String(value == null ? '' : value);
    var closed = false;
    var win = root.WindowManager.open({
      title: title, content: content, width: 880, height: 590, minWidth: 640, minHeight: 420,
      className: 'cw-expression',
      onClose: function () { closed = true; if (active && active.win === win) active = null; }
    });
    active = { win: win };

    function insert(text, cursorOffset) {
      var start = source.selectionStart, end = source.selectionEnd;
      source.value = source.value.slice(0, start) + text + source.value.slice(end);
      var pos = start + (cursorOffset == null ? text.length : cursorOffset);
      source.focus(); source.setSelectionRange(pos, pos); renderPreview();
    }
    function renderPreview() {
      var pattern = context === 'damage'
        ? /<[A-Za-z_][\w-]*:[^<>\r\n]+>|[A-Za-z_][\w]*|(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?|<=|>=|==|!=|&&|\|\||\S/g
        : /[a-z0-9_.-]+:[a-z0-9_./-]+|[A-Za-z_][\w]*|(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?|<=|>=|==|!=|&&|\|\||\S/g;
      var tokens = source.value.match(pattern) || [];
      preview.innerHTML = tokens.length ? tokens.map(function (token) {
        var variable = /^[A-Za-z_]/.test(token) || (token.indexOf(':') !== -1 && token.length > 1);
        return '<span class="cee-preview-token' + (variable ? ' is-variable' : '') + '">' + esc(token) + '</span>';
      }).join('') : '<span class="cee-empty">' + esc(tr('表达式为空', 'Expression is empty')) + '</span>';
    }
    content.addEventListener('click', function (event) {
      var insertButton = event.target.closest ? event.target.closest('[data-cee-insert]') : null;
      if (insertButton) {
        var token = insertButton.getAttribute('data-cee-insert') || '';
        var offset = insertButton.getAttribute('data-cee-cursor');
        insert(token, offset == null ? null : parseInt(offset, 10));
        return;
      }
      var attrButton = event.target.closest ? event.target.closest('[data-cee-attribute]') : null;
      if (attrButton) {
        var selector = content.querySelector('#cee-attribute');
        if (!selector || !selector.value) return;
        var mode = attrButton.getAttribute('data-cee-attribute');
        var id = selector.value;
        if (mode === 'attacker') insert(' <attacker_attr:' + id + '> ');
        else if (mode === 'victim') insert(' <victim_attr:' + id + '> ');
        else insert(' ' + id + ' ');
        return;
      }
      if (event.target.id === 'cee-cancel') { win.close(); return; }
      if (event.target.id === 'cee-save') {
        if (options.canApply && !options.canApply()) {
          status.textContent = tr('字段或选中条目已变化，未写回；请关闭后重新打开。', 'The field or selected entry changed; nothing was applied. Close and reopen the editor.');
          return;
        }
        if (typeof onSave === 'function') onSave(source.value);
        win.close();
      }
    });
    source.addEventListener('input', renderPreview);
    source.addEventListener('keydown', function (event) {
      if ((event.ctrlKey || event.metaKey) && event.key === 'Enter') {
        event.preventDefault();
        if (!closed) content.querySelector('#cee-save').click();
      }
      if (event.key === 'Tab') {
        event.preventDefault(); insert('  ');
      }
    });
    renderPreview();
    source.focus(); source.setSelectionRange(source.value.length, source.value.length);
    return win;
  }
  root.CEExpressionEditor = { open: open };
})(typeof window !== 'undefined' ? window : globalThis);
