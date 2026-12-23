/* Fundsment redesign: page behaviour.
 * The page is plain HTML. Elements carry small data-* hooks:
 *   data-if="key"         shown when the value is true (hidden otherwise)
 *   data-t="key"          text content
 *   data-a-NAME="key"     attribute NAME (value, disabled, checked, style, ...);
 *                         a leading "~" means a text pattern with {{key}} parts
 *   data-on-EVENT="key"   calls the function at key on that event
 *   data-each="key"       a list that can grow; its [data-proto] row is copied
 * `screen` (defined below this file) returns the current values. */
(function () {
  'use strict';
  const BOOL = { disabled: 1, checked: 1, selected: 1, hidden: 1, readonly: 1, required: 1 };
  const get = (o, p) => p.split('.').reduce((a, k) => (a == null ? a : a[k]), o);
  const str = (v) => (v == null || v === false ? '' : String(v));
  const fill = (t, v) => t.replace(/\{\{([\w$.#]+)\}\}/g, (_, p) => str(get(v, p)));
  const on = (v) => !!v && v !== 'false';
  let current = {};

  function reindex(node, list, i) {
    const from = list + '.#';
    const to = list + '.' + i;
    [node, ...node.querySelectorAll('*')].forEach((el) => {
      for (const a of Array.from(el.attributes)) {
        if (a.name.startsWith('data-') && a.value.includes(from)) el.setAttribute(a.name, a.value.split(from).join(to));
      }
    });
  }

  function bind(root, v) {
    current = v;
    root.querySelectorAll('[data-each]').forEach((box) => {
      const list = get(v, box.getAttribute('data-each')) || [];
      const proto = box.querySelector(':scope > [data-proto]');
      const rows = Array.from(box.children).filter((c) => c !== proto);
      if (!proto || rows.length === list.length) return;
      rows.forEach((r) => r.remove());
      list.forEach((_, i) => {
        const row = proto.cloneNode(true);
        row.removeAttribute('data-proto'); row.hidden = false;
        reindex(row, box.getAttribute('data-each'), i);
        box.appendChild(row);
      });
    });
    const live = (el) => !el.closest('[data-proto]');
    root.querySelectorAll('[data-if]').forEach((el) => { if (live(el)) el.hidden = !on(get(v, el.getAttribute('data-if'))); });
    root.querySelectorAll('[data-t]').forEach((el) => { if (live(el)) { const s = str(get(v, el.getAttribute('data-t'))); if (el.textContent !== s) el.textContent = s; } });
    root.querySelectorAll('*').forEach((el) => {
      if (!live(el)) return;
      for (const a of Array.from(el.attributes)) {
        if (a.name.startsWith('data-a-')) {
          const name = a.name.slice(7);
          const val = a.value[0] === '~' ? fill(a.value.slice(1), v) : get(v, a.value);
          if (BOOL[name]) { el[name] = on(val); el.toggleAttribute(name, on(val)); }
          else if (name === 'value') { if (el.value !== str(val)) el.value = str(val); }
          else if (el.getAttribute(name) !== str(val)) el.setAttribute(name, str(val));
        } else if (a.name.startsWith('data-on-') && !el['_on_' + a.name]) {
          el['_on_' + a.name] = true;
          const key = a.name;
          el.addEventListener(a.name.slice(8), (e) => { const f = get(current, el.getAttribute(key)); if (typeof f === 'function') f(e); });
        }
      }
    });
  }

  // The page's own logic: a class with `state`, `setState` and `renderVals()`.
  window.FundsmentPage = function (Screen) {
    const root = document.getElementById('screen');
    const page = new Screen({});
    page.setState = function (patch) {
      Object.assign(this.state, typeof patch === 'function' ? patch(this.state) : patch);
      bind(root, this.renderVals());
    };
    bind(root, page.renderVals());
  };
})();
