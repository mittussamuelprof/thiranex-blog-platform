const $ = (selector) => document.querySelector(selector);
const root = $('#content'),
  dialog = $('dialog');
let me,
  revision = 0;
const esc = (value) =>
  String(value ?? '').replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c],
  );
const date = (value) =>
  new Date(value).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
const button = (label, action, id = '', style = '') =>
  `<button type="button" class="${style}" data-act="${action}" data-id="${esc(id)}">${label}</button>`;
const link = (label, href, style = '') => `<a href="#${href}" class="${style}">${label}</a>`;
const input = (label, name, type = 'text', value = '', attrs = 'required') =>
  `<label>${label}<input name="${name}" type="${type}" value="${esc(value)}" ${attrs}></label>`;
const area = (label, name, value = '', attrs = 'required') =>
  `<label>${label}<textarea name="${name}" ${attrs}>${esc(value)}</textarea></label>`;
const options = (items, current) =>
  items.map((s) => `<option ${current === s ? 'selected' : ''}>${esc(s)}</option>`).join('');
const select = (label, name, items, current) =>
  `<label>${label}<select name="${name}">${options(items, current)}</select></label>`;
const empty = (title, body, action = '') =>
  `<div class="empty"><h2>${title}</h2><p>${body}</p>${action}</div>`;

async function api(path, method = 'GET', data = {}) {
  let response;
  try {
    response = await fetch('/api' + path, {
      method,
      headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'fetch' },
      body: method === 'GET' ? undefined : JSON.stringify(data),
      signal: AbortSignal.timeout(25000),
    });
  } catch {
    throw Error('Connection interrupted. Refresh to check the latest changes.');
  }
  const json = await response.json();
  if (!response.ok) throw Error(json.error || 'Request failed.');
  return json;
}
function modal(title, html) {
  dialog.innerHTML =
    `<div class="row"><h2>${title}</h2>${button('Close', 'close', '', 'quiet')}</div>` + html;
  if (!dialog.open) dialog.showModal();
}
function form(name, fields, submit, id = '') {
  return `<form data-form="${name}" data-id="${esc(id)}">${fields}<button class="primary">${submit}</button></form>`;
}
function account() {
  return me
    ? `<span class="identity">${esc(me.name)}</span>` + button('Sign out', 'logout', '', 'quiet')
    : button('Sign in', 'login', '', 'quiet') + button('Register', 'register', '', 'primary');
}
function signIn(signup = false) {
  modal(
    signup ? 'Create account' : 'Welcome back',
    form(
      signup ? 'register' : 'login',
      (signup
        ? input('Display name', 'name', 'text', '', 'required minlength="2" maxlength="60"')
        : '') +
        input('Email', 'email', 'email', '', 'required autocomplete="email" maxlength="254"') +
        input(
          'Password · 10+ characters',
          'password',
          'password',
          '',
          `required minlength="10" maxlength="128" autocomplete="${signup ? 'new' : 'current'}-password"`,
        ),
      signup ? 'Create account' : 'Sign in',
    ) +
      button(
        signup ? 'Already registered? Sign in' : 'Create an account',
        signup ? 'login' : 'register',
        '',
        'quiet',
      ),
  );
}
function showError(error) {
  const box = document.createElement('p');
  box.className = 'error';
  box.role = 'alert';
  box.textContent = error.message;
  document.querySelectorAll('.error').forEach((e) => e.remove());
  if (dialog.open) dialog.prepend(box);
  else {
    $('#notice').replaceChildren(box);
    setTimeout(() => box.remove(), 7000);
  }
}
async function run(el, fn) {
  if (el.disabled) return;
  el.disabled = true;
  el.setAttribute('aria-busy', 'true');
  try {
    await fn();
  } catch (error) {
    showError(error);
  } finally {
    el.disabled = false;
    el.removeAttribute('aria-busy');
  }
}
document.addEventListener('click', (event) => {
  const el = event.target.closest('[data-act]');
  if (!el) return;
  const { act, id } = el.dataset;
  run(el, async () => {
    if (act === 'retry') return start();
    if (act === 'close') return dialog.close();
    if (act === 'login' || act === 'register') return signIn(act === 'register');
    if (act === 'logout') {
      await api('/logout', 'POST');
      location.replace(location.pathname);
      return;
    }
    await action(act, Number(id));
  });
});
document.addEventListener('submit', (event) => {
  event.preventDefault();
  const el = event.target;
  const { form: name, id } = el.dataset;
  run(event.submitter || el.querySelector('button'), async () => {
    const data = Object.fromEntries(new FormData(el));
    if (['register', 'login'].includes(name)) {
      me = await api('/' + name, 'POST', data);
      dialog.close();
      return refresh();
    }
    await submit(name, Number(id), data);
  });
});
function go(hash) {
  dialog.close();
  if (location.hash === '#' + hash || (!hash && !location.hash)) return refresh();
  location.hash = hash;
}
async function refresh() {
  const version = ++revision;
  root.innerHTML = '<p class="loading" role="status">Loading…</p>';
  try {
    const html = await render(location.hash.slice(1));
    if (version === revision) {
      root.innerHTML = html;
      hydrate();
    }
  } catch (error) {
    if (version === revision)
      root.innerHTML = empty(
        'Could not load this page',
        esc(error.message),
        button('Try again', 'retry') + link('Home', ''),
      );
  }
}
async function start() {
  try {
    me = await api('/me');
    await refresh();
  } catch {
    root.innerHTML = empty(
      'Connection problem',
      'Check your connection and try again.',
      button('Retry', 'retry'),
    );
  }
}
window.addEventListener('hashchange', () => {
  dialog.close();
  window.scrollTo(0, 0);
  refresh();
});
