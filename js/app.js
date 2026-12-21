import { createApi } from './api.js';
import { KINDS, GROUPS, groupFor } from './fields.js';

const app = document.getElementById('app');
const state = { user: null, shop: null, customers: [], newGender: '' };
let api;
let ms = null;          // the measurement screen's working state
let renderId = 0;       // stops an old, slow screen from drawing over a newer one

/* ---------- small helpers ---------- */
const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) =>
  ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const GENDER_LABEL = { female: 'Female', male: 'Male', other: 'Other' };

function fmtDate(d) {
  if (!d) return '';
  const dt = new Date(String(d).length === 10 ? d + 'T00:00:00' : d);
  return dt.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
}

function waNumber(phone) {
  const d = String(phone || '').replace(/\D/g, '');
  if (d.startsWith('233')) return d;
  if (d.startsWith('0')) return '233' + d.slice(1);
  return d;
}

function num(v) {
  const n = Number(String(v).trim().replace(',', '.'));
  return Number.isFinite(n) ? n : NaN;
}

function setBusy(form, busy) {
  form.querySelectorAll('button').forEach((b) => { b.disabled = busy; });
}

function show(html) { app.innerHTML = html; }

function banner() {
  return api && api.mock ? '<div class="small center" style="background:#fdebc4;color:#5c3b00;padding:6px">Test mode: nothing is saved</div>' : '';
}

function topbar() {
  return banner() + '<div class="top"><div class="brand">' + esc(state.shop.name) +
    '</div><button type="button" class="link-btn" data-action="signout">Sign out</button></div>';
}

function errorView(message) {
  show('<div class="pad center"><p>' + esc(message) + '</p><button type="button" class="btn" data-action="retry">Try again</button></div>');
}

/* ---------- screens ---------- */
function loginView() {
  show(banner() + '<form class="login" data-form="login" novalidate>' +
    '<div><div class="brand">Shop manager</div><h1>Sign in</h1></div>' +
    '<label class="field">Email<input id="email" type="email" autocomplete="username" required></label>' +
    '<label class="field">Password<input id="password" type="password" autocomplete="current-password" required></label>' +
    '<div class="err" id="err" role="alert"></div>' +
    '<button class="btn primary block" type="submit">Sign in</button></form>');
}

function setupView() {
  show(banner() + '<form class="login" data-form="setup" novalidate>' +
    '<div><div class="brand">Welcome</div><h1>Name your shop</h1></div>' +
    '<p class="muted" style="margin:0">This is shown at the top of the app and on your customers’ tracking pages. You can change it later.</p>' +
    '<label class="field">Shop name<input id="shopname" autocomplete="off" required></label>' +
    '<div class="err" id="err" role="alert"></div>' +
    '<button class="btn primary block" type="submit">Create my shop</button>' +
    '<button class="link-btn" type="button" data-action="signout">Sign out</button></form>');
}

function customerItems(list) {
  if (!list.length) return '<p class="muted center" style="padding:24px 0">' + (state.customers.length ? 'No customer matches that search.' : 'No customers yet. Tap New customer to add the first one.') + '</p>';
  return list.map((c) =>
    '<a class="item" href="#/c/' + esc(c.id) + '"><div><b>' + esc(c.name) + '</b><span>' + esc(c.phone) + '</span></div>' +
    (c.gender ? '<span class="tag">' + esc(GENDER_LABEL[c.gender] || '') + '</span>' : '') + '</a>').join('');
}

async function customersView(id) {
  show(topbar() + '<div class="page"><h1>Customers</h1><p class="muted">Loading…</p></div>');
  try { state.customers = await api.listCustomers(); } catch (e) { if (id === renderId) errorView(e.message); return; }
  if (id !== renderId) return;
  show(topbar() + '<div class="page"><h1>Customers</h1>' +
    '<label class="field"><span class="sr">Search customers</span><input id="q" type="search" placeholder="Search by name or phone" autocomplete="off"></label>' +
    '<div class="list" id="list">' + customerItems(state.customers) + '</div></div>' +
    '<a class="fab" href="#/new"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>New customer</a>');
}

function newCustomerView() {
  state.newGender = '';
  show(topbar() + '<form class="page" data-form="newcustomer" novalidate>' +
    '<a class="link-btn" href="#/">← Cancel</a><h1>New customer</h1>' +
    '<p class="muted" style="margin:0">Only name and phone are needed. The rest can wait.</p>' +
    '<label class="field">Full name<input id="cname" autocomplete="off" required></label>' +
    '<label class="field">Phone or WhatsApp<input id="cphone" type="tel" inputmode="tel" autocomplete="off" required></label>' +
    '<div class="field">Gender<div class="chips" role="group" aria-label="Gender">' +
    ['female', 'male', 'other'].map((g) => '<button type="button" class="chip sq" data-action="gender" data-v="' + g + '" aria-pressed="false">' + GENDER_LABEL[g] + '</button>').join('') +
    '</div><span class="small" style="font-weight:400">Picks which measurements show first. You can change it later.</span></div>' +
    '<label class="field">Location (optional)<input id="cloc" autocomplete="off" placeholder="Area or town"></label>' +
    '<div class="err" id="err" role="alert"></div>' +
    '<div class="bar"><button class="btn" type="submit" data-next="customer">Save</button>' +
    '<button class="btn primary" type="submit" data-next="measure">Save and measure</button></div></form>');
}

function setCard(s) {
  const k = KINDS[s.kind] ? KINDS[s.kind].label : s.kind;
  const cells = Object.keys(s.values || {}).map((name) =>
    '<div class="cell"><small>' + esc(name) + '</small><b>' + esc(s.values[name]) + '</b></div>').join('');
  return '<div class="card"><div style="display:flex;justify-content:space-between;align-items:baseline;gap:8px"><h2>' + esc(k) +
    '</h2><span class="small muted">' + esc(fmtDate(s.taken_at)) + ' · ' + (s.unit === 'cm' ? 'cm' : 'inches') + '</span></div>' +
    '<div class="grid3" style="margin-top:10px">' + cells + '</div>' +
    (s.note ? '<p class="small muted" style="margin:10px 0 0">' + esc(s.note) + '</p>' : '') + '</div>';
}

async function customerView(id, cid) {
  show(topbar() + '<div class="page"><p class="muted">Loading…</p></div>');
  let c, sets;
  try { [c, sets] = await Promise.all([api.getCustomer(cid), api.listSets(cid)]); } catch (e) { if (id === renderId) errorView(e.message); return; }
  if (id !== renderId) return;
  if (!c) { show(topbar() + '<div class="page"><a class="link-btn" href="#/">← Customers</a><p>Customer not found.</p></div>'); return; }
  const wa = waNumber(c.phone);
  show(topbar() + '<div class="page"><a class="link-btn" href="#/">← Customers</a>' +
    '<div><h1>' + esc(c.name) + '</h1><div class="muted">' + esc(c.phone) +
    (c.location ? ' · ' + esc(c.location) : '') + (c.gender ? ' · ' + esc(GENDER_LABEL[c.gender] || '') : '') + '</div></div>' +
    '<div class="row"><a class="btn primary" href="https://wa.me/' + esc(wa) + '" target="_blank" rel="noopener">WhatsApp</a>' +
    '<a class="btn" href="tel:' + esc(String(c.phone).replace(/[^\d+]/g, '')) + '">Call</a></div>' +
    '<div style="display:flex;justify-content:space-between;align-items:center"><h2>Measurements</h2>' +
    '<a class="link-btn" href="#/c/' + esc(c.id) + '/measure">New set</a></div>' +
    (sets.length ? sets.map(setCard).join('') : '<p class="muted">No measurements yet.</p>') + '</div>');
}

/* ---------- measurements ---------- */
async function measureStart(id, cid) {
  show(topbar() + '<div class="page"><p class="muted">Loading…</p></div>');
  let c, sets;
  try { [c, sets] = await Promise.all([api.getCustomer(cid), api.listSets(cid)]); } catch (e) { if (id === renderId) errorView(e.message); return; }
  if (id !== renderId) return;
  if (!c) { location.hash = '#/'; return; }
  const def = groupFor(c.gender);
  ms = { cid, customer: c, sets, def, group: def, kind: GROUPS[def].kinds[0], unit: 'in', vals: {}, extra: [], note: '' };
  measureView();
}

function lastSet(kind) { return ms.sets.find((s) => s.kind === kind); }

function measureView(focusExtra) {
  const kinds = GROUPS[ms.group].kinds;
  const fields = KINDS[ms.kind].fields;
  const last = lastSet(ms.kind);
  const cur = ms.vals[ms.kind] || {};
  const rows = fields.map((f) => {
    const lv = last && last.values && last.values[f] != null ? 'Last: ' + last.values[f] + (last.unit !== ms.unit ? ' ' + last.unit : '') : 'No earlier set';
    return '<label class="mrow"><span class="lab"><b>' + esc(f) + '</b><span>' + esc(lv) + '</span></span>' +
      '<input data-f="' + esc(f) + '" inputmode="decimal" autocomplete="off" value="' + esc(cur[f] || '') + '" aria-label="' + esc(f) + '"></label>';
  }).join('');
  const extras = ms.extra.map((x, i) =>
    '<div class="mrow"><input class="nm" data-xn="' + i + '" placeholder="Measurement name" value="' + esc(x.n) + '" aria-label="Extra measurement name">' +
    '<input data-xv="' + i + '" inputmode="decimal" value="' + esc(x.v) + '" aria-label="Extra measurement value"></div>').join('');
  show(topbar() + '<form class="page" data-form="measure" novalidate>' +
    '<a class="link-btn" href="#/c/' + esc(ms.cid) + '">← ' + esc(ms.customer.name) + '</a>' +
    '<div><h1>New measurements</h1><div class="muted small">' + esc(fmtDate(new Date().toISOString().slice(0, 10))) + ' · grey text shows the last set</div></div>' +
    '<div class="chips" role="group" aria-label="Measurement list">' +
    Object.keys(GROUPS).map((g) => '<button type="button" class="chip' + (g === ms.group ? ' on' : '') + '" data-action="group" data-v="' + g + '" aria-pressed="' + (g === ms.group) + '">' + esc(GROUPS[g].label) + '</button>').join('') +
    '</div>' + (ms.group === ms.def && ms.def !== 'all' ? '<div class="small muted" style="margin-top:-6px">Showing ' + esc(GROUPS[ms.group].label) + ' fields (from gender)</div>' : '') +
    '<div class="chips" role="group" aria-label="Garment">' +
    kinds.map((k) => '<button type="button" class="chip' + (k === ms.kind ? ' on' : '') + '" data-action="kind" data-v="' + k + '" aria-pressed="' + (k === ms.kind) + '">' + esc(KINDS[k].label) + '</button>').join('') + '</div>' +
    '<div style="display:flex;align-items:center;justify-content:space-between"><span class="muted small">Unit</span><div class="seg" role="group" aria-label="Unit">' +
    '<button type="button" data-action="unit" data-v="in" class="' + (ms.unit === 'in' ? 'on' : '') + '" aria-pressed="' + (ms.unit === 'in') + '">Inches</button>' +
    '<button type="button" data-action="unit" data-v="cm" class="' + (ms.unit === 'cm' ? 'on' : '') + '" aria-pressed="' + (ms.unit === 'cm') + '">cm</button></div></div>' +
    '<div class="card" style="padding:0 16px">' + rows + extras + '</div>' +
    '<button type="button" class="link-btn" data-action="addfield" style="align-self:flex-start">+ Add another measurement</button>' +
    '<label class="field">Note for this set<input id="mnote" autocomplete="off" value="' + esc(ms.note) + '" placeholder="e.g. Prefers loose at the hip"></label>' +
    '<div class="err" id="err" role="alert"></div>' +
    '<div class="bar"><button type="button" class="btn"' + (last ? '' : ' disabled') + ' data-action="copylast">Copy last set</button>' +
    '<button class="btn primary" type="submit">Save set</button></div></form>');
  if (focusExtra) {
    const el = app.querySelector('[data-xn="' + (ms.extra.length - 1) + '"]');
    if (el) el.focus();
  }
}

/* ---------- routing ---------- */
async function render() {
  const id = ++renderId;
  if (!state.user) { loginView(); return; }
  if (!state.shop) { setupView(); return; }
  const p = (location.hash.replace(/^#/, '') || '/').split('/').filter(Boolean);
  if (!p.length) return customersView(id);
  if (p[0] === 'new') return newCustomerView();
  if (p[0] === 'c' && p[1] && !p[2]) return customerView(id, p[1]);
  if (p[0] === 'c' && p[1] && p[2] === 'measure') return measureStart(id, p[1]);
  location.hash = '#/';
}

async function loadAccount() {
  state.user = await api.init();
  state.shop = state.user ? await api.getShop() : null;
}

/* ---------- events ---------- */
app.addEventListener('click', async (e) => {
  const t = e.target.closest('[data-action]');
  if (!t) return;
  const a = t.dataset.action, v = t.dataset.v;
  if (a === 'signout') {
    await api.signOut();
    state.user = null; state.shop = null; state.customers = []; ms = null;
    location.hash = '#/'; render();
  } else if (a === 'retry') {
    try { await loadAccount(); } catch (err) { errorView(err.message); return; }
    render();
  } else if (a === 'gender') {
    state.newGender = state.newGender === v ? '' : v;
    app.querySelectorAll('[data-action=gender]').forEach((b) => {
      const on = b.dataset.v === state.newGender;
      b.classList.toggle('on', on); b.setAttribute('aria-pressed', String(on));
    });
  } else if (a === 'kind') {
    ms.kind = v; measureView();
  } else if (a === 'group') {
    ms.group = v;
    if (!GROUPS[v].kinds.includes(ms.kind)) ms.kind = GROUPS[v].kinds[0];
    measureView();
  } else if (a === 'unit') {
    ms.unit = v; measureView();
  } else if (a === 'addfield') {
    ms.extra.push({ n: '', v: '' }); measureView(true);
  } else if (a === 'copylast') {
    const last = lastSet(ms.kind);
    if (!last) return;
    const tmpl = KINDS[ms.kind].fields;
    ms.vals[ms.kind] = {};
    ms.extra = [];
    Object.keys(last.values || {}).forEach((k) => {
      if (tmpl.includes(k)) ms.vals[ms.kind][k] = last.values[k];
      else ms.extra.push({ n: k, v: last.values[k] });
    });
    ms.unit = last.unit === 'cm' ? 'cm' : 'in';
    measureView();
  }
});

// Keep what she types, so switching garment or unit does not lose numbers.
app.addEventListener('input', (e) => {
  const t = e.target;
  if (t.id === 'q') {
    const q = t.value.trim().toLowerCase();
    const digits = q.replace(/\D/g, '');
    const list = state.customers.filter((c) => c.name.toLowerCase().includes(q) ||
      (digits && String(c.phone).replace(/\D/g, '').includes(digits)));
    document.getElementById('list').innerHTML = customerItems(list);
  } else if (ms && t.dataset.f) {
    (ms.vals[ms.kind] = ms.vals[ms.kind] || {})[t.dataset.f] = t.value;
  } else if (ms && t.dataset.xn != null) {
    ms.extra[Number(t.dataset.xn)].n = t.value;
  } else if (ms && t.dataset.xv != null) {
    ms.extra[Number(t.dataset.xv)].v = t.value;
  } else if (ms && t.id === 'mnote') {
    ms.note = t.value;
  }
});

app.addEventListener('submit', async (e) => {
  e.preventDefault();
  const form = e.target;
  const kind = form.dataset.form;
  const err = (m) => { const el = document.getElementById('err'); if (el) el.textContent = m; };
  err('');
  try {
    if (kind === 'login') {
      const email = form.querySelector('#email').value.trim(), pw = form.querySelector('#password').value;
      if (!email || !pw) return err('Enter your email and password.');
      setBusy(form, true);
      try { await api.signIn(email, pw); await loadAccount(); } finally { setBusy(form, false); }
      location.hash = '#/'; render();
    } else if (kind === 'setup') {
      const name = form.querySelector('#shopname').value.trim();
      if (name.length < 2) return err('Enter your shop name.');
      setBusy(form, true);
      try { state.shop = await api.createShop(name); } finally { setBusy(form, false); }
      location.hash = '#/'; render();
    } else if (kind === 'newcustomer') {
      const name = form.querySelector('#cname').value.trim(), phone = form.querySelector('#cphone').value.trim();
      if (name.length < 2) return err('Enter the customer’s name.');
      if (phone.replace(/\D/g, '').length < 9) return err('Enter a phone number with at least 9 digits.');
      const next = e.submitter && e.submitter.dataset.next;
      setBusy(form, true);
      let row;
      try {
        row = await api.addCustomer({ name, phone, gender: state.newGender, location: form.querySelector('#cloc').value.trim() });
      } finally { setBusy(form, false); }
      location.hash = '#/c/' + row.id + (next === 'measure' ? '/measure' : '');
    } else if (kind === 'measure') {
      const fields = KINDS[ms.kind].fields, cur = ms.vals[ms.kind] || {}, values = {};
      for (const f of fields) {
        if (String(cur[f] || '').trim() === '') continue;
        const n = num(cur[f]);
        if (!(n > 0 && n < 500)) return err('Check ' + f + ': enter a number like 36 or 36.5.');
        values[f] = n;
      }
      for (const x of ms.extra) {
        if (!x.n.trim() && !String(x.v).trim()) continue;
        const n = num(x.v);
        if (!x.n.trim()) return err('Give each extra measurement a name.');
        if (!(n > 0 && n < 500)) return err('Check ' + x.n.trim() + ': enter a number.');
        values[x.n.trim()] = n;
      }
      if (!Object.keys(values).length) return err('Enter at least one measurement.');
      setBusy(form, true);
      try { await api.saveSet(ms.cid, { kind: ms.kind, unit: ms.unit, values, note: ms.note.trim() }); } finally { setBusy(form, false); }
      const cid = ms.cid; ms = null;
      location.hash = '#/c/' + cid;
    }
  } catch (ex) {
    err(ex.message || 'Something went wrong. Please try again.');
  }
});

window.addEventListener('hashchange', () => { if (state.user && state.shop) render(); });

/* ---------- start ---------- */
(async function start() {
  try {
    api = await createApi();
    api.onAuth((user) => { if (!user && state.user) { state.user = null; state.shop = null; render(); } });
    await loadAccount();
    render();
  } catch (e) {
    console.error(e);
    show('<div class="pad center"><p>Could not start the app. Check your internet connection and try again.</p>' +
      '<button type="button" class="btn" onclick="location.reload()">Reload</button></div>');
  }
})();
