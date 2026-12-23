/* Minimal stand-alone renderer for the Fundsment design screens.
 * Supports what the screens use: {{path}} holes in text and attributes,
 * <sc-if value>, <sc-for list as>, <dc-import name ...props>, <helmet>,
 * and a `class Component extends DCLogic` with state, props and renderVals().
 * Written for this repo; not the Claude design-canvas runtime. */
(function () {
  'use strict';

  class DCLogic {
    constructor(props) { this.props = props || {}; this.state = {}; this._render = null; }
    setState(patch) {
      const next = typeof patch === 'function' ? patch(this.state) : patch;
      this.state = Object.assign({}, this.state, next);
      if (this._render) this._render();
    }
    renderVals() { return {}; }
  }
  window.DCLogic = DCLogic;

  const HOLE = /\{\{\s*([\w$.]+)\s*\}\}/g;
  const ONLY_HOLE = /^\{\{\s*([\w$.]+)\s*\}\}$/;
  const BOOL_ATTRS = new Set(['disabled', 'checked', 'selected', 'hidden', 'readonly', 'required', 'open', 'multiple']);
  const cache = {};

  function lookup(scope, path) {
    let v = scope;
    for (const part of path.split('.')) { if (v == null) return undefined; v = v[part]; }
    return v;
  }
  const str = (v) => (v == null || v === false ? '' : String(v));
  const fill = (text, scope) => text.replace(HOLE, (_, p) => str(lookup(scope, p)));

  function eventFor(el, attr) {
    const name = attr.slice(2).toLowerCase();
    if (name !== 'change') return name;
    const t = (el.getAttribute('type') || '').toLowerCase();
    const live = (el.tagName === 'INPUT' && !['checkbox', 'radio', 'file', 'date'].includes(t)) || el.tagName === 'TEXTAREA';
    return live ? 'input' : 'change';
  }

  function loadDoc(name) {
    if (!cache[name]) {
      const tpl = document.querySelector('template[data-dc="' + name + '"]');
      cache[name] = tpl
        ? Promise.resolve(parse(tpl.content))
        : fetch(name + '.html').then((r) => r.text()).then((html) => {
            const doc = new DOMParser().parseFromString(html, 'text/html');
            const inner = doc.querySelector('template[data-dc="' + name + '"]');
            return parse(inner ? inner.content : doc);
          });
    }
    return cache[name];
  }

  function parse(doc) {
    const root = doc.querySelector('x-dc');
    const helmet = root.querySelector('helmet');
    const head = helmet ? Array.from(helmet.children) : [];
    if (helmet) helmet.remove();
    const scriptEl = doc.querySelector('script[data-dc-script]');
    let Cls = DCLogic, defaults = {};
    if (scriptEl) {
      try { const meta = JSON.parse(scriptEl.getAttribute('data-props') || '{}');
        for (const k in meta) if (k[0] !== '$' && meta[k] && 'default' in meta[k]) defaults[k] = meta[k].default; } catch (e) { /* ignore */ }
      Cls = new Function('DCLogic', scriptEl.textContent + '\n;return Component;')(DCLogic);
    }
    return { template: Array.from(root.childNodes), head, Cls, defaults };
  }

  // Render template nodes into `out` with the given scope. Returns promises for imports.
  function renderNodes(nodes, scope, out, pending) {
    for (const node of nodes) {
      if (node.nodeType === 3) { out.appendChild(document.createTextNode(fill(node.nodeValue, scope))); continue; }
      if (node.nodeType !== 1) continue;
      const tag = node.tagName.toLowerCase();
      if (tag === 'sc-if') {
        const m = (node.getAttribute('value') || '').match(ONLY_HOLE);
        if (m && lookup(scope, m[1])) renderNodes(node.childNodes, scope, out, pending);
        continue;
      }
      if (tag === 'sc-for') {
        const m = (node.getAttribute('list') || '').match(ONLY_HOLE);
        const list = (m && lookup(scope, m[1])) || [];
        const as = node.getAttribute('as') || 'item';
        list.forEach((item, i) => renderNodes(node.childNodes, Object.assign({}, scope, { [as]: item, $index: i }), out, pending));
        continue;
      }
      if (tag === 'dc-import') {
        const holder = document.createElement('div');
        holder.style.display = 'contents';
        const props = {};
        for (const a of node.attributes) {
          if (a.name === 'name' || a.name.startsWith('hint-')) continue;
          const m = a.value.match(ONLY_HOLE);
          props[a.name] = m ? lookup(scope, m[1]) : fill(a.value, scope);
        }
        out.appendChild(holder);
        pending.push(mount(node.getAttribute('name'), props, holder));
        continue;
      }
      // SVG elements need their namespace
      const real = node.namespaceURI === 'http://www.w3.org/2000/svg'
        ? document.createElementNS(node.namespaceURI, node.tagName)
        : document.createElement(tag);
      for (const a of node.attributes) {
        const name = a.name;
        if (name.startsWith('hint-')) continue;
        const m = a.value.match(ONLY_HOLE);
        if (/^on[a-z]+$/i.test(name)) {
          const fn = m ? lookup(scope, m[1]) : null;
          if (typeof fn === 'function') real.addEventListener(eventFor(node, name), fn);
          continue;
        }
        const val = m ? lookup(scope, m[1]) : fill(a.value, scope);
        if (BOOL_ATTRS.has(name.toLowerCase())) {
          const on = m ? !!val && val !== 'false' : true;
          if (on) real.setAttribute(name, '');
          if (name === 'checked') real.checked = on;
          continue;
        }
        if (name === 'value' && (tag === 'input' || tag === 'textarea')) { real.value = str(val); real.setAttribute('value', str(val)); continue; }
        real.setAttribute(name, str(val));
      }
      renderNodes(node.childNodes, scope, real, pending);
      out.appendChild(real);
    }
  }

  function focusKey(el) {
    if (!el || el === document.body) return null;
    if (el.id) return { id: el.id };
    const path = [];
    for (let n = el; n && n !== document.body; n = n.parentNode) path.unshift(Array.prototype.indexOf.call(n.parentNode.childNodes, n));
    return { path };
  }
  function restoreFocus(key, sel) {
    if (!key) return;
    let el = null;
    if (key.id) el = document.getElementById(key.id);
    else { el = document.body; for (const i of key.path) { el = el && el.childNodes[i]; } }
    if (el && el.focus) { el.focus({ preventScroll: true }); try { if (sel) el.setSelectionRange(sel[0], sel[1]); } catch (e) { /* not a text field */ } }
  }

  function mount(name, props, holder) {
    return loadDoc(name).then((def) => {
      def.head.forEach((n) => { if (!document.head.querySelector(`[data-from="${name}"][data-i="${def.head.indexOf(n)}"]`)) {
        const c = n.cloneNode(true); c.setAttribute('data-from', name); c.setAttribute('data-i', def.head.indexOf(n)); document.head.appendChild(c); } });
      const inst = new def.Cls(Object.assign({}, def.defaults, props));
      const draw = () => {
        const active = document.activeElement;
        const key = holder.contains(active) ? focusKey(active) : null;
        const sel = key && 'selectionStart' in active ? [active.selectionStart, active.selectionEnd] : null;
        const frag = document.createDocumentFragment();
        const pending = [];
        renderNodes(def.template, inst.renderVals() || {}, frag, pending);
        holder.replaceChildren(frag);
        restoreFocus(key, sel);
        return Promise.all(pending);
      };
      inst._render = draw;
      return draw();
    });
  }

  /* ---------- Export mode (build time only) ----------
   * Renders a screen once into plain HTML. For screens with state, every
   * sc-if branch is included (inactive ones get `hidden`) and dynamic values
   * are marked with data-* hooks that site-src/bind.js updates in the browser. */
  const trPath = (p, alias) => { const [h, ...rest] = p.split('.'); return alias[h] ? [alias[h], ...rest].join('.') : p; };
  const trTpl = (t, alias) => t.replace(HOLE, (_, p) => '{{' + trPath(p, alias) + '}}');
  const truthy = (v) => !!v && v !== 'false';

  function exportNodes(nodes, scope, out, cx) {
    for (const node of nodes) {
      if (node.nodeType === 3) {
        const t = node.nodeValue;
        if (!cx.hooks || !HOLE.test(t)) { HOLE.lastIndex = 0; out.appendChild(document.createTextNode(fill(t, scope))); continue; }
        HOLE.lastIndex = 0;
        let last = 0; let m;
        const re = new RegExp(HOLE.source, 'g');
        while ((m = re.exec(t))) {
          if (m.index > last) out.appendChild(document.createTextNode(t.slice(last, m.index)));
          const span = document.createElement('span');
          span.setAttribute('data-t', trPath(m[1], cx.alias));
          span.textContent = str(lookup(scope, m[1]));
          out.appendChild(span);
          last = m.index + m[0].length;
        }
        if (last < t.length) out.appendChild(document.createTextNode(t.slice(last)));
        continue;
      }
      if (node.nodeType !== 1) continue;
      const tag = node.tagName.toLowerCase();
      if (tag === 'sc-if') {
        const m = (node.getAttribute('value') || '').match(ONLY_HOLE);
        const on = m && truthy(lookup(scope, m[1]));
        if (!cx.hooks) { if (on) exportNodes(node.childNodes, scope, out, cx); continue; }
        const w = document.createElement('div');
        w.className = 'if'; w.setAttribute('data-if', trPath(m[1], cx.alias)); if (!on) w.hidden = true;
        exportNodes(node.childNodes, scope, w, cx); out.appendChild(w); continue;
      }
      if (tag === 'sc-for') {
        const m = (node.getAttribute('list') || '').match(ONLY_HOLE);
        const list = (m && lookup(scope, m[1])) || [];
        const as = node.getAttribute('as') || 'item';
        const lp = m ? trPath(m[1], cx.alias) : '';
        const each = (item, idx, target) => exportNodes(node.childNodes, Object.assign({}, scope, { [as]: item }), target,
          Object.assign({}, cx, { alias: Object.assign({}, cx.alias, { [as]: lp + '.' + idx }) }));
        if (cx.hooks && list.length === 0) {
          // A list that can grow: keep a hidden prototype item so bind.js can add rows.
          const w = document.createElement('div'); w.className = 'each'; w.setAttribute('data-each', lp);
          const proto = document.createElement('div'); proto.className = 'it'; proto.setAttribute('data-proto', ''); proto.hidden = true;
          each({}, '#', proto); w.appendChild(proto); out.appendChild(w); continue;
        }
        list.forEach((item, i) => each(item, i, out));
        continue;
      }
      if (tag === 'dc-import') {
        const props = {};
        for (const a of node.attributes) {
          if (a.name === 'name' || a.name.startsWith('hint-')) continue;
          const m = a.value.match(ONLY_HOLE);
          props[a.name] = m ? lookup(scope, m[1]) : fill(a.value, scope);
        }
        cx.pending.push(loadDoc(node.getAttribute('name')).then((def) => {
          const frag = document.createDocumentFragment();
          const inst = new def.Cls(Object.assign({}, def.defaults, props));
          cx.heads.push(...def.head);
          exportNodes(def.template, inst.renderVals() || {}, frag, { hooks: false, alias: {}, pending: cx.pending, heads: cx.heads });
          return frag;
        }).then((frag) => { const mark = out.querySelector('[data-import-mark="' + id + '"]'); mark.replaceWith(frag); }));
        const id = 'm' + (cx.pending.length);
        const mark = document.createElement('i'); mark.setAttribute('data-import-mark', id); out.appendChild(mark);
        continue;
      }
      const real = node.namespaceURI === 'http://www.w3.org/2000/svg'
        ? document.createElementNS(node.namespaceURI, node.tagName) : document.createElement(tag);
      for (const a of node.attributes) {
        const name = a.name;
        if (name.startsWith('hint-')) continue;
        const m = a.value.match(ONLY_HOLE);
        const hasHole = new RegExp(HOLE.source).test(a.value);
        if (/^on[a-z]+$/i.test(name)) { if (cx.hooks && m) real.setAttribute('data-on-' + eventFor(node, name), trPath(m[1], cx.alias)); continue; }
        const val = m ? lookup(scope, m[1]) : fill(a.value, scope);
        if (cx.hooks && hasHole) real.setAttribute('data-a-' + name, m ? trPath(m[1], cx.alias) : '~' + trTpl(a.value, cx.alias));
        if (BOOL_ATTRS.has(name.toLowerCase())) { if (m ? truthy(val) : true) real.setAttribute(name, ''); continue; }
        if (name === 'value' && tag === 'textarea') { real.textContent = str(val); continue; }
        real.setAttribute(name, str(val));
      }
      if (tag === 'textarea' && cx.hooks) {
        // textarea content is its value: hook it as an attribute, not text
        const t = node.textContent; const m = t.match(ONLY_HOLE);
        if (m) { real.setAttribute('data-a-value', trPath(m[1], cx.alias)); real.textContent = str(lookup(scope, m[1])); out.appendChild(real); continue; }
      }
      exportNodes(node.childNodes, scope, real, cx);
      out.appendChild(real);
    }
  }

  async function exportPage(page, host) {
    const def = await loadDoc(page);
    const inst = new def.Cls(Object.assign({}, def.defaults));
    const interactive = /setState\s*\(/.test(def.Cls.toString());
    const cx = { hooks: interactive, alias: {}, pending: [], heads: [] };
    const frag = document.createDocumentFragment();
    exportNodes(def.template, inst.renderVals() || {}, frag, cx);
    host.replaceChildren(frag);
    while (cx.pending.length) { const p = cx.pending.splice(0); await Promise.all(p); }
    const styles = cx.heads.filter((n) => n.tagName === 'STYLE').map((n) => n.textContent);
    document.body.setAttribute('data-exported', interactive ? 'interactive' : 'static');
    const meta = document.createElement('script'); meta.type = 'application/json'; meta.id = 'export-meta';
    meta.textContent = JSON.stringify({ interactive, partStyles: styles }); document.body.appendChild(meta);
  }

  function start() {
    if (/[?&]export\b/.test(location.search)) {
      exportPage(document.body.getAttribute('data-screen'), document.getElementById('screen'));
      return;
    }
    const page = document.body.getAttribute('data-screen');
    const host = document.getElementById('screen');
    if (!page || !host) return;
    loadDoc(page).then((def) => { def.head = []; }); // page head is already in the document
    mount(page, {}, host);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
  else start();
})();
