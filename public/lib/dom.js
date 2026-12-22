// h('button', { class: 'primary', onclick: save }, 'Save') builds an element. Text is always inserted as text, never as HTML.
export function h(tag, props, ...children) {
  const el = document.createElement(tag);
  for (const [key, value] of Object.entries(props ?? {})) {
    if (value === undefined || value === null || value === false) continue;
    if (key.startsWith('on')) el.addEventListener(key.slice(2), value);
    else if (key === 'style') Object.assign(el.style, value);
    else if (key === 'value' || key === 'checked' || key === 'selected' || key === 'muted') el[key] = value;
    else el.setAttribute(key === 'class' ? 'class' : key, value === true ? '' : value);
  }
  el.append(...children.flat(Infinity).filter((c) => c !== null && c !== undefined && c !== false));
  return el;
}

export function svg(tag, attrs = {}, ...children) {
  const el = document.createElementNS('http://www.w3.org/2000/svg', tag);
  for (const [key, value] of Object.entries(attrs)) el.setAttribute(key, value);
  el.append(...children);
  return el;
}

let nextId = 0;
export function field(label, control, help) {
  control.id ||= `f${++nextId}`;
  const helpEl = help && h('small', { id: `${control.id}-help` }, help);
  if (helpEl) control.setAttribute('aria-describedby', helpEl.id);
  return h('div', { class: 'field' }, h('label', { for: control.id }, label), control, helpEl);
}

export function select(options, value, onchange) {
  const el = h('select', { onchange: () => onchange?.(el.value) },
    options.map((o) => {
      const [v, text] = Array.isArray(o) ? o : [o, o];
      return h('option', { value: v }, text);
    }));
  el.value = value;
  return el;
}

export function toast(message, isError = false) {
  const box = document.getElementById('toasts');
  const el = h('div', { class: `toast${isError ? ' error' : ''}` }, message);
  box.append(el);
  setTimeout(() => el.remove(), isError ? 9000 : 4000);
}

// Runs an action behind a button: blocks double clicks and shows any error.
export function action(label, run, props = {}) {
  const el = h('button', {
    type: 'button', ...props,
    onclick: async () => {
      el.disabled = true;
      try { await run(el); } catch (err) { toast(err.message, true); } finally { el.disabled = false; }
    },
  }, label);
  return el;
}

export async function copyText(text, what = 'Prompt') {
  try {
    await navigator.clipboard.writeText(text);
    toast(`${what} copied.`);
  } catch {
    toast('Your browser blocked copying. Select the text and copy it yourself.', true);
  }
}
