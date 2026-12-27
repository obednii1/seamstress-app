import { createApi } from './api.js';
import { KINDS, GROUPS, GARMENTS, groupFor, unusual } from './fields.js';
import { trackingHtml } from './track.js';
import { makeZip, buildBackupFiles } from './backup.js';

const app = document.getElementById('app');
const state = { user: null, shop: null, customers: [], newGender: '', listMode: 'customers', showAll: false };
let od = null;          // the order screen's working state
let pay = { method: 'cash' };
let cloth = 'customer';
const counts = { active: 0, urgent: 0, overdue: 0 };   // numbers shown on the Orders tab
let api;
let ms = null;          // the measurement screen's working state
let renderId = 0;       // stops an old, slow screen from drawing over a newer one

/* ---------- small helpers ---------- */
const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) =>
  ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const ICON = {
  plus: '<path d="M12 5v14M5 12h14"/>',
  phone: '<path d="M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2z"/>',
  chat: '<path d="M21 12a8 8 0 0 1-11.6 7.1L4 20l1-4.6A8 8 0 1 1 21 12z"/>',
  ruler: '<path d="M3 17 17 3l4 4L7 21z"/><path d="m7 13 2 2M10 10l2 2M13 7l2 2"/>',
  users: '<path d="M16 20v-1a4 4 0 0 0-4-4H7a4 4 0 0 0-4 4v1"/><circle cx="9.5" cy="7.5" r="3.5"/><path d="M21 20v-1a4 4 0 0 0-3-3.9M16 4.2a3.5 3.5 0 0 1 0 6.6"/>',
  userplus: '<path d="M16 20v-1a4 4 0 0 0-4-4H7a4 4 0 0 0-4 4v1"/><circle cx="9.5" cy="7.5" r="3.5"/><path d="M19 8v6M16 11h6"/>',
  orders: '<path d="M9 4h6v3H9z"/><path d="M7 5H6a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2h-1M8 12h8M8 16h5"/>',
  scissors: '<circle cx="6" cy="6" r="3"/><circle cx="6" cy="18" r="3"/><path d="M20 4 8.1 15.9M14.5 14.5 20 20M8.1 8.1 12 12"/>',
  cash: '<rect x="3" y="6" width="18" height="12" rx="2"/><circle cx="12" cy="12" r="2.5"/>',
  list: '<path d="M9 6h11M9 12h11M9 18h11"/><path d="m3.5 6 1 1 2-2M3.5 12l1 1 2-2M3.5 18l1 1 2-2"/>',
  back: '<path d="M15 6l-6 6 6 6"/>',
  check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
  next: '<path d="M5 12h14M13 6l6 6-6 6"/>',
  gear: '<path d="M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2z"/><circle cx="12" cy="12" r="3"/>',
  camera: '<path d="M14.5 4h-5L7 7H4a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2h-3l-2.5-3z"/><circle cx="12" cy="13" r="3"/>',
  download: '<path d="M12 3v12m0 0-4-4m4 4 4-4M4 17v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2"/>',
  logout: '<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9"/>',
  login: '<path d="M15 3h4a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-4M10 17l5-5-5-5M15 12H3"/>',
  search: '<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>',
  user: '<circle cx="12" cy="8" r="4"/><path d="M4 21v-1a6 6 0 0 1 6-6h4a6 6 0 0 1 6 6v1"/>',
  pin: '<path d="M12 21s7-6.2 7-11.5A7 7 0 0 0 5 9.5C5 14.8 12 21 12 21z"/><circle cx="12" cy="9.5" r="2.5"/>',
  calendar: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M16 3v4M8 3v4M3 10h18"/>',
  tag: '<path d="M20.6 13.4 13.4 20.6a2 2 0 0 1-2.8 0L3 13V4a1 1 0 0 1 1-1h9l7.6 7.6a2 2 0 0 1 0 2.8z"/><circle cx="8" cy="8" r="1.4"/>',
  note: '<path d="M5 3h10l4 4v14H5z"/><path d="M15 3v4h4M8 12h8M8 16h6"/>',
  mail: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="m3 7 9 6 9-6"/>',
  lock: '<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>',
  shop: '<path d="M4 9 5.5 4h13L20 9"/><path d="M4 9a2.7 2.7 0 0 0 5.3 0 2.7 2.7 0 0 0 5.4 0A2.7 2.7 0 0 0 20 9"/><path d="M5 12v8h14v-8"/>',
  shirt: '<path d="M8 3 3 6l2 4 3-1v12h8V9l3 1 2-4-5-3a4 4 0 0 1-8 0z"/>',
  alert: '<circle cx="12" cy="12" r="9"/><path d="M12 7.5v5.5M12 16.5v.01"/>',
  warn: '<path d="M12 3.5 2.5 20h19z"/><path d="M12 10v4.5M12 17.5v.01"/>',
  copy: '<rect x="9" y="9" width="12" height="12" rx="2"/><path d="M5 15V5a2 2 0 0 1 2-2h10"/>',
  x: '<path d="M6 6l12 12M18 6 6 18"/>',
  trash: '<path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/>',
  undo: '<path d="M9 14 4 9l5-5"/><path d="M4 9h10a6 6 0 0 1 0 12h-3"/>',
  eye: '<path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>'
};
function ic(name, size) {
  size = size || 20;
  return '<svg class="i" width="' + size + '" height="' + size + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + ICON[name] + '</svg>';
}

const lab = (icon, text) => '<span class="fl">' + ic(icon, 16) + text + '</span>';
const empty = (icon, text) => '<div class="empty">' + ic(icon, 40) + '<p>' + text + '</p></div>';
const calm = () => (matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth');

// Errors appear right under the field they belong to, so nobody has to scroll to find them.
let ferrN = 0;
function clearField(el) {
  if (el._ferr) { el._ferr.remove(); el._ferr = null; }
  el.classList.remove('invalid', 'warn');
  el.removeAttribute('aria-invalid'); el.removeAttribute('aria-describedby');
}
function clearErrors(root) {
  root.querySelectorAll('.invalid').forEach(clearField);
  root.querySelectorAll('.ferr').forEach((n) => n.remove());
  const g = root.querySelector('.err'); if (g) g.innerHTML = '';
}
function fieldErr(el, msg, warn) {
  const box = document.createElement('div');
  box.className = 'ferr' + (warn ? ' warn' : '');
  box.id = 'ferr' + (++ferrN);
  box.setAttribute('role', warn ? 'status' : 'alert');
  box.innerHTML = ic(warn ? 'warn' : 'alert', 18) + '<span></span>';
  box.lastChild.textContent = msg;
  const host = el.closest('.field');
  if (host) host.appendChild(box); else (el.closest('.mrow') || el).insertAdjacentElement('afterend', box);
  el.classList.add('invalid'); if (warn) el.classList.add('warn');
  el.setAttribute('aria-invalid', 'true'); el.setAttribute('aria-describedby', box.id);
  el._ferr = box;
}
function showFirstError(root) {
  const first = root.querySelector('.invalid');
  if (!first) return;
  first.scrollIntoView({ block: 'center', behavior: calm() });
  try { first.focus({ preventScroll: true }); } catch (e) { /* ignore */ }
}
function generalErr(root, msg) {
  const el = root.querySelector('.err'); if (!el) return;
  el.innerHTML = ic('alert', 18) + '<span></span>'; el.lastChild.textContent = msg;
  el.scrollIntoView({ block: 'center', behavior: calm() });
}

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

const money = (n) => 'GH₵ ' + Number(n || 0).toLocaleString('en-GB',
  { minimumFractionDigits: Number(n) % 1 ? 2 : 0, maximumFractionDigits: 2 });
const todayIso = () => new Date().toLocaleDateString('en-CA');
const METHOD_LABEL = { cash: 'Cash', momo: 'MoMo', bank: 'Bank' };

function alert_(ex) { console.error(ex); }

function setBusy(form, busy) {
  form.querySelectorAll('button').forEach((b) => { b.disabled = busy; });
}

function show(html) { app.innerHTML = html; }

function banner() {
  return api && api.mock ? '<div class="small center" style="background:#fdebc4;color:#5c3b00;padding:6px">Test mode: nothing is saved</div>' : '';
}

function topbar() {
  return banner() + '<div class="top"><a class="brand" href="#/" aria-label="Home: ' + esc(state.shop.name) + '">' + ic('scissors', 18) + esc(state.shop.name) +
    '</a><div class="topact"><a class="icon-btn" href="#/settings" aria-label="Shop settings" title="Settings">' + ic('gear', 22) + '</a><button type="button" class="icon-btn" data-action="signout" aria-label="Sign out" title="Sign out">' + ic('logout', 22) + '</button></div></div>';
}

function updateCounts(ctx) {
  const soon = new Date(); soon.setDate(soon.getDate() + 3);
  const limit = soon.toLocaleDateString('en-CA'), today = todayIso();
  const lastId = ctx.last && ctx.last.id;
  const live = ctx.orders.filter((o) => o.stage_id !== lastId && !o.cancelled_at);
  counts.active = live.length;
  counts.overdue = live.filter((o) => o.due_date && o.due_date < today).length;
  counts.urgent = live.filter((o) => o.due_date && o.due_date <= limit).length;
  // On a phone where the app is installed, this also puts the number on the app icon.
  try { if (navigator.setAppBadge) { counts.urgent ? navigator.setAppBadge(counts.urgent) : navigator.clearAppBadge(); } } catch (e) { /* not supported */ }
}

// Bottom bar: Orders, a big New order button in the middle, Customers.
function bottomNav(active) {
  const n = counts.urgent || counts.active;
  const label = counts.urgent ? n + ' overdue or due within 3 days' : n + ' in progress';
  const b = n ? '<span class="nbadge' + (counts.urgent ? ' hot' : '') + '" aria-hidden="true">' + (n > 99 ? '99+' : n) + '</span><span class="sr"> (' + label + ')</span>' : '';
  return '<nav class="nav" aria-label="Main">' +
    '<a href="#/orders"' + (active === 'orders' ? ' class="on" aria-current="page"' : '') + '><span class="ico">' + ic('orders', 24) + b + '</span><span class="lbl">Orders</span></a>' +
    '<a class="add" href="#/pick"><span class="plus">' + ic('plus', 28) + '</span><span class="lbl">New order</span></a>' +
    '<a href="#/"' + (active === 'customers' ? ' class="on" aria-current="page"' : '') + '><span class="ico">' + ic('users', 24) + '</span><span class="lbl">Customers</span></a></nav>';
}

/* ---------- step tracker (Customer > Measure > Order > Making > Payment) ---------- */
const STEPS = ['Customer', 'Measure', 'Order', 'Making', 'Message', 'Payment'];
// cur: 1 to 6 for the current step, or 7 when everything is finished. links: step number -> { href } or { go: element id }
function stepper(cur, links) {
  links = links || {};
  return '<ol class="steps" aria-label="Steps for this customer">' + STEPS.map((label, i) => {
    const n = i + 1, st = n < cur ? 'done' : n === cur ? 'cur' : '';
    const inner = '<span class="n" aria-hidden="true">' + (n < cur ? '✓' : n) + '</span><span class="lbl">' + label + '</span>';
    const l = links[n];
    const body = l && l.href ? '<a class="st" href="' + esc(l.href) + '">' + inner + '</a>'
      : l && l.go ? '<button type="button" class="st" data-action="goto" data-v="' + esc(l.go) + '">' + inner + '</button>'
      : '<span class="st">' + inner + '</span>';
    return '<li class="' + st + '"' + (n === cur ? ' aria-current="step"' : '') + '>' + body + '</li>';
  }).join('') + '</ol>';
}

function errorView(message) {
  show('<div class="pad center"><p>' + esc(message) + '</p><button type="button" class="btn" data-action="retry">Try again</button></div>');
}

/* ---------- screens ---------- */
function loginView() {
  show(banner() + '<form class="login" data-form="login" novalidate>' +
    '<div><div class="brand">Shop manager</div><h1>Sign in</h1></div>' +
    '<label class="field">' + lab('mail', 'Email') + '<input id="email" type="email" autocomplete="username" required></label>' +
    '<label class="field">' + lab('lock', 'Password') + '<input id="password" type="password" autocomplete="current-password" required></label>' +
    '<div class="err" id="err" role="alert"></div>' +
    '<button class="btn primary block" type="submit">' + ic('login', 20) + 'Sign in</button></form>');
}

function setupView() {
  show(banner() + '<form class="login" data-form="setup" novalidate>' +
    '<div><div class="brand">Welcome</div><h1>Name your shop</h1></div>' +
    '<p class="muted" style="margin:0">This is shown at the top of the app and on your customers’ tracking pages. You can change it later.</p>' +
    '<label class="field">' + lab('shop', 'Shop name') + '<input id="shopname" autocomplete="off" required></label>' +
    '<div class="err" id="err" role="alert"></div>' +
    '<button class="btn primary block" type="submit">' + ic('shop', 20) + 'Create my shop</button>' +
    '<button class="link-btn" type="button" data-action="signout">Sign out</button></form>');
}

// The list stays hidden until she searches, so names are not on show to people standing nearby.
function customerResults(raw) {
  const q = String(raw || '').trim().toLowerCase(), digits = q.replace(/\D/g, '');
  if (q.length >= 2) {
    return '<div class="list">' + customerItems(state.customers.filter((c) => c.name.toLowerCase().includes(q) ||
      (digits.length >= 2 && String(c.phone).replace(/\D/g, '').includes(digits)))) + '</div>';
  }
  if (state.showAllCust) {
    return '<button type="button" class="link-btn" data-action="hidecust" style="align-self:flex-start">' + ic('x', 16) + 'Hide the list</button>' +
      '<div class="list">' + customerItems(state.customers) + '</div>';
  }
  const n = state.customers.length;
  return '<div class="empty">' + ic('search', 28) + '<p>' + (n ? 'Type a name or phone number to find a customer.' : 'No customers yet. Tap New customer to add the first one.') + '</p>' +
    (n ? '<p class="small muted" style="margin:0">' + n + ' saved</p><button type="button" class="btn small" data-action="showcust">' + ic('users', 18) + 'Show everyone</button>' : '') + '</div>';
}

function customerItems(list) {
  if (!list.length) return empty('users', state.customers.length ? 'No customer matches that search.' : 'No customers yet. Tap New customer to add the first one.');
  return list.map((c) =>
    '<a class="item" href="#/c/' + esc(c.id) + (state.listMode === 'pick' ? '/order' : '') + '"><div><b>' + esc(c.name) + '</b><span>' + esc(c.phone) + '</span></div>' +
    (c.gender ? '<span class="tag">' + esc(GENDER_LABEL[c.gender] || '') + '</span>' : '') + '</a>').join('');
}

async function customersView(id) {
  show(topbar() + '<div class="page"><h1>Customers</h1><p class="muted">Loading…</p></div>');
  try {
    [state.customers] = await Promise.all([api.listCustomers(), loadOrders().catch(() => null)]);
  } catch (e) { if (id === renderId) errorView(e.message); return; }
  if (id !== renderId) return;
  state.listMode = 'customers'; state.showAllCust = false;
  show(topbar() + '<div class="page has-nav"><div class="head"><h1>Customers</h1><a class="btn small" href="#/new">' + ic('userplus', 18) + 'New customer</a></div>' +
    backupNudge(state.customers.length > 0) +
    '<label class="field search"><span class="sr">Search customers</span>' + ic('search', 18) + '<input id="q" type="search" placeholder="Search by name or phone" autocomplete="off"></label>' +
    '<div id="list" class="stack">' + customerResults('') + '</div></div>' +
    bottomNav('customers'));
}

function newCustomerView() {
  state.newGender = '';
  show(topbar() + '<form class="page" data-form="newcustomer" novalidate>' +
    '<a class="link-btn" href="#/">' + ic('back', 18) + 'Cancel</a><h1>New customer</h1>' + stepper(1) +
    '<p class="muted" style="margin:0">Only name and phone are needed. The rest can wait.</p>' +
    '<label class="field">' + lab('user', 'Full name') + '<input id="cname" autocomplete="off" required></label>' +
    '<label class="field">' + lab('phone', 'Phone or WhatsApp') + '<input id="cphone" type="tel" inputmode="tel" autocomplete="off" required></label>' +
    '<div class="field">' + lab('user', 'Gender') + '<div class="chips" role="group" aria-label="Gender">' +
    ['female', 'male', 'other'].map((g) => '<button type="button" class="chip sq" data-action="gender" data-v="' + g + '" aria-pressed="false">' + GENDER_LABEL[g] + '</button>').join('') +
    '</div><span class="small" style="font-weight:400">Picks which measurements show first. You can change it later.</span></div>' +
    '<label class="field">' + lab('pin', 'Location (optional)') + '<input id="cloc" autocomplete="off" placeholder="Area or town"></label>' +
    '<div class="err" id="err" role="alert"></div>' +
    '<div class="bar"><button class="btn" type="submit" data-next="customer">' + ic('check', 18) + 'Save</button>' +
    '<button class="btn primary" type="submit" data-next="measure">' + ic('ruler', 18) + 'Save and measure</button></div></form>');
}

/* ---------- backup ---------- */
const BK_KEY = 'nachris_last_backup';
function lastBackup() { try { return localStorage.getItem(BK_KEY) || ''; } catch (e) { return ''; } }
function daysSince(iso) { return iso ? Math.floor((Date.now() - new Date(iso).getTime()) / 86400000) : null; }
function backupAgo() {
  const d = daysSince(lastBackup());
  return d === null ? 'No backup has been made on this device yet.' : 'Last backup on this device: ' + (d === 0 ? 'today' : d === 1 ? 'yesterday' : d + ' days ago') + '.';
}
// a gentle reminder on the home screens when it has been a while
function backupNudge(hasData) {
  const d = daysSince(lastBackup());
  if (!hasData || (d !== null && d < 14)) return '';
  return '<a class="banner info" href="#/settings" style="text-decoration:none;color:inherit">' + ic('alert', 20) + '<div><b>Time for a backup</b><br><span class="small">' +
    (d === null ? 'No backup has been made yet.' : 'The last one was ' + d + ' days ago.') + ' Tap here, then Download backup.</span></div></a>';
}

async function runBackup(withPhotos) {
  const say = (m) => { const e = document.getElementById('bkstat'); if (e) e.textContent = m; };
  const btn = document.querySelector('[data-action=backup]');
  if (navigator.onLine === false) { say('No internet connection. Try again when you are back online.'); return; }
  if (btn) btn.disabled = true;
  try {
    say('Collecting your records…');
    const data = await api.exportAll();
    data.withPhotos = withPhotos;
    const when = new Date(), files = buildBackupFiles(data, when);
    let missed = 0;
    if (withPhotos && data.order_photos.length) {
      const ono_ = {}; data.orders.forEach((o) => { ono_[o.id] = String(o.order_no || 0).padStart(4, '0'); });
      const list = await api.exportPhotos(data.order_photos), count = {};
      for (let i = 0; i < list.length; i++) {
        say('Adding photo ' + (i + 1) + ' of ' + list.length + '…');
        try {
          if (!list[i].url) throw new Error('no link');
          const r = await fetch(list[i].url);
          if (!r.ok) throw new Error('bad answer');
          const key = ono_[list[i].order_id] || '0000';
          count[key] = (count[key] || 0) + 1;
          files.push({ name: 'photos/order-' + key + '/photo-' + count[key] + '.jpg', data: new Uint8Array(await r.arrayBuffer()) });
        } catch (ex) { missed++; }
      }
    }
    say('Packing the file…');
    const blob = makeZip(files);
    const slug = ((data.shop && data.shop.name) || 'shop').replace(/[^A-Za-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'shop';
    const name = slug + '-backup-' + when.toISOString().slice(0, 10) + '.zip';
    const url = URL.createObjectURL(blob), a = document.createElement('a');
    a.href = url; a.download = name; document.body.appendChild(a); a.click();
    setTimeout(() => { a.remove(); URL.revokeObjectURL(url); }, 4000);
    try { localStorage.setItem(BK_KEY, when.toISOString()); } catch (e) { /* the reminder just stays on */ }
    say('Done. Saved as ' + name + ' in your Downloads. ' + (missed ? missed + ' photos could not be added. ' : '') + 'Keep it somewhere safe and private.');
    const ag = document.getElementById('bkago'); if (ag) ag.textContent = backupAgo();
  } catch (ex) { say(ex.message || 'The backup did not finish. Try again.'); }
  if (btn) btn.disabled = false;
}

function settingsView() {
  const sh = state.shop;
  show(topbar() + '<form class="page" data-form="shop" novalidate>' +
    '<a class="link-btn" href="#/">' + ic('back', 18) + 'Back</a><h1>Shop settings</h1>' +
    '<p class="muted" style="margin:0">These show on the page your customers see. Leave a box empty and that line is simply not shown.</p>' +
    '<label class="field">' + lab('scissors', 'Shop name') + '<input id="sname" autocomplete="off" required value="' + esc(sh.name) + '"></label>' +
    '<div class="card stack"><h2>' + ic('chat') + 'WhatsApp for customers</h2>' +
    '<label class="field">' + lab('phone', 'Shop WhatsApp number (optional)') + '<input id="swa" type="tel" inputmode="tel" autocomplete="off" placeholder="e.g. 0244123456" value="' + esc(sh.whatsapp_number || '') + '"></label>' +
    '<span class="small muted">Customers tap a button to message the shop on this number.</span></div>' +
    '<div class="card stack"><h2>' + ic('cash') + 'Mobile Money for payments</h2>' +
    '<p class="small muted" style="margin:0">This can be a different number from WhatsApp. Only fill it in if the shop takes payments on it.</p>' +
    '<label class="field">' + lab('phone', 'MoMo number (optional)') + '<input id="smomo" type="tel" inputmode="tel" autocomplete="off" placeholder="e.g. 0244123456" value="' + esc(sh.momo_number || '') + '"></label>' +
    '<label class="field">' + lab('user', 'Name registered on the MoMo number') + '<input id="smoname" autocomplete="off" placeholder="As it shows when someone pays" value="' + esc(sh.momo_name || '') + '"></label></div>' +
    '<div class="card stack"><h2>' + ic('download') + 'Backup</h2>' +
    '<p class="small muted" style="margin:0">Downloads all your customers, measurements, orders and payments as one file, with spreadsheets you can open in Excel. It holds your customers’ names and phone numbers, so keep it somewhere private.</p>' +
    '<label class="check"><input type="checkbox" id="bkphotos"> Include cloth photos (a bigger file)</label>' +
    '<button type="button" class="btn" data-action="backup">' + ic('download', 18) + 'Download backup</button>' +
    '<div class="small muted" id="bkago">' + esc(backupAgo()) + '</div><div class="small" id="bkstat" role="status"></div></div>' +
    '<div class="err" id="err" role="alert"></div><div class="ok-note" id="saved" role="status" hidden>' + ic('check', 18) + 'Saved</div>' +
    '<div class="bar"><button class="btn primary" type="submit">' + ic('check', 18) + 'Save</button></div></form>');
}

/* ---------- photos of the cloth ---------- */
let photos = [];
const MAX_PHOTO_PX = 1280;

function photosCard(cancelled) {
  return '<div class="card stack" id="photocard"><h2>' + ic('camera') + 'Photos of the cloth</h2>' +
    '<div id="photogrid" class="pgrid"><span class="small muted">Loading photos…</span></div>' +
    (cancelled ? '' : '<label class="btn block" for="pfile">' + ic('camera', 18) + 'Add photo</label>' +
      '<input id="pfile" class="sr" type="file" accept="image/*" multiple>' +
      '<p class="small muted dropnote" style="margin:0">On a computer you can also drag pictures onto this box.</p>') +
    '<div class="err" id="perr" role="alert"></div></div>';
}

function renderPhotoGrid() {
  const g = document.getElementById('photogrid');
  if (!g) return;
  g.innerHTML = photos.length ? photos.map((p, i) => '<button type="button" class="pthumb" data-action="photoopen" data-v="' + i + '" aria-label="Open photo ' + (i + 1) + '"><img src="' + esc(p.url) + '" alt="Cloth photo ' + (i + 1) + '"></button>').join('')
    : '<span class="small muted">No photos yet.</span>';
}

async function loadPhotos(id, oid) {
  try {
    const list = await api.listPhotos(oid);
    if (id !== renderId) return;
    photos = list; renderPhotoGrid();
  } catch (ex) {
    const g = document.getElementById('photogrid');
    if (id === renderId && g) g.innerHTML = '<span class="small" style="color:var(--danger)">' + esc(ex.message) + '</span>';
  }
}

async function shrinkPhoto(file) {
  let img;
  try { img = await createImageBitmap(file, { imageOrientation: 'from-image' }); }
  catch (e) {
    img = await new Promise((res, rej) => { const im = new Image(); im.onload = () => res(im); im.onerror = () => rej(new Error('bad picture')); im.src = URL.createObjectURL(file); });
  }
  const w = img.width || img.naturalWidth, h = img.height || img.naturalHeight, k = Math.min(1, MAX_PHOTO_PX / Math.max(w, h));
  const c = document.createElement('canvas'); c.width = Math.round(w * k); c.height = Math.round(h * k);
  c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
  const blob = await new Promise((r) => c.toBlob(r, 'image/jpeg', 0.8));
  if (!blob) throw new Error('bad picture');
  return blob;
}

async function uploadPhotos(fileList) {
  const err = document.getElementById('perr'), oid = od && od.oid;
  const say = (m) => { const e = document.getElementById('perr'); if (e) e.textContent = m; };
  const files = Array.from(fileList || []).filter((f) => /^image\//.test(f.type) || /\.(jpe?g|png|webp|gif|heic|heif)$/i.test(f.name));
  if (!oid || !err) return;
  if (!files.length) return say('Choose a picture file, such as a JPG or PNG.');
  if (navigator.onLine === false) return say('No internet connection. Try again when you are back online.');
  let failed = 0;
  for (let i = 0; i < files.length; i++) {
    say('Adding photo ' + (i + 1) + ' of ' + files.length + '…');
    try {
      if (files[i].size > 40 * 1024 * 1024) throw new Error('too big');
      await api.addPhoto(oid, await shrinkPhoto(files[i]));
    } catch (ex) { failed++; }
  }
  if (!od || od.oid !== oid) return;
  try { photos = await api.listPhotos(oid); renderPhotoGrid(); } catch (ex) { /* the old grid stays */ }
  say(failed ? failed + ' of ' + files.length + ' pictures could not be added. Check the connection and try again.' : '');
}

function addPending(fileList) {
  const files = Array.from(fileList || []).filter((f) => /^image\//.test(f.type) || /\.(jpe?g|png|webp|gif|heic|heif)$/i.test(f.name));
  state.pendingPhotos = (state.pendingPhotos || []).concat(files);
  renderPending();
}
function renderPending() {
  const g = document.getElementById('npgrid');
  if (!g) return;
  g.innerHTML = (state.pendingPhotos || []).map((f, i) => '<div class="pthumb pending"><img src="' + esc(URL.createObjectURL(f)) + '" alt="Photo ' + (i + 1) + ' to add">' +
    '<button type="button" class="pdel" data-action="rmpending" data-v="' + i + '" aria-label="Remove photo ' + (i + 1) + '">' + ic('x', 14) + '</button></div>').join('');
}

function openPhoto(i) {
  const p = photos[i];
  if (!p) return;
  closePhoto();
  app.insertAdjacentHTML('beforeend', '<div class="lightbox" id="lightbox" role="dialog" aria-label="Photo">' +
    '<div class="lbbar"><span>' + (i + 1) + ' of ' + photos.length + '</span><div class="lbnav">' +
    (i > 0 ? '<button type="button" class="link-btn" data-action="photoopen" data-v="' + (i - 1) + '" aria-label="Previous photo">' + ic('back', 22) + '</button>' : '') +
    (i < photos.length - 1 ? '<button type="button" class="link-btn flip" data-action="photoopen" data-v="' + (i + 1) + '" aria-label="Next photo">' + ic('back', 22) + '</button>' : '') +
    '<button type="button" class="link-btn" data-action="photoclose">' + ic('x', 20) + 'Close</button></div></div>' +
    '<img src="' + esc(p.url) + '" alt="Cloth photo ' + (i + 1) + '">' +
    '<div class="lbfoot" id="lbfoot">' + (od && od.o && od.o.cancelled_at ? '' : '<button type="button" class="btn" data-action="photoask" data-v="' + i + '">' + ic('trash', 18) + 'Delete photo</button>') + '</div></div>');
}
function closePhoto() { const l = document.getElementById('lightbox'); if (l) l.remove(); }

document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closePhoto(); });
app.addEventListener('change', (e) => {
  if (e.target.id === 'pfile') { const f = Array.from(e.target.files || []); e.target.value = ''; uploadPhotos(f); }
  if (e.target.id === 'npfile') { const f = Array.from(e.target.files || []); e.target.value = ''; addPending(f); }
});
app.addEventListener('dragover', (e) => {
  const c = e.target.closest && e.target.closest('#photocard, #npcard');
  if (c && e.dataTransfer && Array.from(e.dataTransfer.types || []).includes('Files')) { e.preventDefault(); c.classList.add('drop'); }
});
app.addEventListener('dragleave', (e) => { const c = e.target.closest && e.target.closest('#photocard, #npcard'); if (c && !c.contains(e.relatedTarget)) c.classList.remove('drop'); });
app.addEventListener('drop', (e) => {
  const c = e.target.closest && e.target.closest('#photocard, #npcard');
  if (!c) return;
  e.preventDefault(); c.classList.remove('drop');
  if (c.id === 'npcard') addPending(e.dataTransfer.files);
  else if (document.getElementById('pfile')) uploadPhotos(e.dataTransfer.files);
});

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
  let c, sets, ctx;
  try { [c, sets, ctx] = await Promise.all([api.getCustomer(cid), api.listSets(cid), loadOrders(cid)]); } catch (e) { if (id === renderId) errorView(e.message); return; }
  if (id !== renderId) return;
  if (!c) { show(topbar() + '<div class="page"><a class="link-btn" href="#/">' + ic('back', 18) + 'Customers</a><p>Customer not found.</p></div>'); return; }
  const wa = waNumber(c.phone);
  const base = '#/c/' + esc(c.id);
  show(topbar() + '<div class="page cust has-nav"><a class="link-btn back" href="#/">' + ic('back', 18) + 'Customers</a>' +
    '<div><h1>' + esc(c.name) + '</h1><div class="muted">' + esc(c.phone) +
    (c.location ? ' · ' + esc(c.location) : '') + (c.gender ? ' · ' + esc(GENDER_LABEL[c.gender] || '') : '') + '</div></div>' +
    '<a class="btn primary big block" href="' + base + '/order">' + ic('plus', 22) + 'New order</a>' +
    '<div class="row"><a class="btn" href="https://wa.me/' + esc(wa) + '" target="_blank" rel="noopener">' + ic('chat', 18) + 'WhatsApp</a>' +
    '<a class="btn" href="tel:' + esc(String(c.phone).replace(/[^\d+]/g, '')) + '">' + ic('phone', 18) + 'Call</a></div>' +
    '<div class="sec"><h2>' + ic('scissors') + 'Orders' + (ctx.orders.length ? ' <span class="count">' + ctx.orders.length + '</span>' : '') + '</h2></div>' +
    (ctx.orders.length ? '<div class="list">' + ctx.orders.map((o) => orderItem(o, ctx)).join('') + '</div>' : empty('orders', 'No orders yet.')) +
    '<div class="sec"><h2>' + ic('ruler') + 'Measurements</h2><a class="btn small" href="' + base + '/measure">' + ic('plus', 16) + 'New set</a></div>' +
    (sets.length ? sets.map(setCard).join('') : empty('ruler', 'No measurements yet.')) + '</div>' +
    bottomNav('customers'));
}


/* ---------- orders ---------- */
async function loadOrders(customerId) {
  const [stages, orders, bals] = await Promise.all([api.listStages(), api.listOrders(customerId), api.listBalances()]);
  const bm = {};
  bals.forEach((b) => { bm[b.order_id] = { paid: Number(b.paid), balance: Number(b.balance) }; });
  const ctx = { stages, orders, bm, last: stages[stages.length - 1] };
  if (!customerId) updateCounts(ctx);
  return ctx;
}

function ono(o) { return o && o.order_no ? '#' + String(o.order_no).padStart(4, '0') : ''; }

function orderItem(o, ctx, names) {
  const st = ctx.stages.find((x) => x.id === o.stage_id);
  const done = !!(st && ctx.last && st.id === ctx.last.id);
  const b = ctx.bm[o.id] || { balance: Number(o.price) };
  const cancelled = !!o.cancelled_at;
  const overdue = !done && !cancelled && o.due_date && o.due_date < todayIso();
  const title = names ? (names[o.customer_id] || 'Customer') : o.garment;
  const sub = (ono(o) ? ono(o) + ' · ' : '') + (names ? o.garment + ' · ' : '') + (st ? st.name : '');
  if (cancelled) {
    return '<a class="item cancelled" href="#/o/' + esc(o.id) + '"><div><b>' + esc(title) + '</b><span>' + esc((ono(o) ? ono(o) + ' · ' : '') + (names ? o.garment : 'Cancelled')) + '</span></div>' +
      '<div class="right"><span class="tag gray">Cancelled</span></div></a>';
  }
  return '<a class="item" href="#/o/' + esc(o.id) + '"><div><b>' + esc(title) + '</b><span>' + esc(sub) + '</span></div>' +
    '<div class="right">' +
    (o.due_date ? '<b class="' + (overdue ? 'late' : '') + '">' + (overdue ? 'Overdue · ' : 'Due ') + esc(fmtDate(o.due_date)) + '</b>' : '<span>No due date</span>') +
    (b.balance > 0 ? '<span>' + esc(money(b.balance)) + ' owing</span>' : (done ? '' : '<span class="paid">Paid</span>')) + '</div></a>';
}

async function ordersView(id) {
  show(topbar() + '<div class="page"><h1>Orders</h1><p class="muted">Loading…</p></div>');
  let ctx, customers;
  try { [ctx, customers] = await Promise.all([loadOrders(), api.listCustomers()]); } catch (e) { if (id === renderId) errorView(e.message); return; }
  if (id !== renderId) return;
  state.customers = customers;
  const names = {};
  customers.forEach((c) => { names[c.id] = c.name; });
  const lastId = ctx.last && ctx.last.id;
  let list = state.showAll ? ctx.orders.slice() : ctx.orders.filter((o) => o.stage_id !== lastId && !o.cancelled_at);
  state.octx = { ctx, names };
  if (!state.showAll) list.sort((a, b) => (a.due_date || '9999').localeCompare(b.due_date || '9999') || a.created_at.localeCompare(b.created_at));
  show(topbar() + '<div class="page has-nav"><h1>Orders</h1>' +
    (counts.urgent || counts.active ? '<p class="summary">' + (counts.overdue ? '<b class="late">' + counts.overdue + ' overdue</b> · ' : '') +
      (counts.urgent - counts.overdue > 0 ? '<b class="soon">' + (counts.urgent - counts.overdue) + ' due within 3 days</b> · ' : '') + counts.active + ' in progress</p>' : '') +
    backupNudge(ctx.orders.length > 0) +
    (ctx.orders.length > 3 ? '<label class="field search"><span class="sr">Search orders</span>' + ic('search', 18) + '<input id="oq" type="search" placeholder="Search name, number or tag" autocomplete="off"></label>' : '') +
    '<div class="chips" role="group" aria-label="Show">' +
    '<button type="button" class="chip' + (!state.showAll ? ' on' : '') + '" data-action="showall" data-v="0" aria-pressed="' + !state.showAll + '">In progress</button>' +
    '<button type="button" class="chip' + (state.showAll ? ' on' : '') + '" data-action="showall" data-v="1" aria-pressed="' + state.showAll + '">All orders</button></div>' +
    '<div id="olist">' + (list.length ? '<div class="list">' + list.map((o) => orderItem(o, ctx, names)).join('') + '</div>'
      : empty('orders', ctx.orders.length ? 'Nothing in progress.' : 'No orders yet. Tap New order to add the first one.')) + '</div>' +
    '</div>' + bottomNav('orders'));
}

async function pickView(id) {
  show(topbar() + '<div class="page"><a class="link-btn" href="#/orders">' + ic('back', 18) + 'Orders</a><h1>Who is the order for?</h1><p class="muted">Loading…</p></div>');
  try { state.customers = await api.listCustomers(); } catch (e) { if (id === renderId) errorView(e.message); return; }
  if (id !== renderId) return;
  state.listMode = 'pick'; state.showAllCust = false;
  show(topbar() + '<div class="page"><a class="link-btn" href="#/orders">' + ic('back', 18) + 'Orders</a><h1>Who is the order for?</h1>' +
    '<label class="field search"><span class="sr">Search customers</span>' + ic('search', 18) + '<input id="q" type="search" placeholder="Search by name or phone" autocomplete="off"></label>' +
    '<div id="list" class="stack">' + customerResults('') + '</div>' +
    '<a class="link-btn" href="#/new" style="align-self:flex-start">+ New customer</a></div>');
}

function methodChips() {
  return '<div class="chips" role="group" aria-label="Payment method">' +
    ['cash', 'momo', 'bank'].map((m) => '<button type="button" class="chip sq' + (pay.method === m ? ' on' : '') + '" data-action="method" data-v="' + m + '" aria-pressed="' + (pay.method === m) + '">' + METHOD_LABEL[m] + '</button>').join('') + '</div>';
}

async function newOrderStart(id, cid) {
  show(topbar() + '<div class="page"><p class="muted">Loading…</p></div>');
  let c, stages;
  try { [c, stages] = await Promise.all([api.getCustomer(cid), api.listStages()]); } catch (e) { if (id === renderId) errorView(e.message); return; }
  if (id !== renderId) return;
  if (!c) { location.hash = '#/'; return; }
  pay = { method: 'cash' }; cloth = 'customer'; state.pendingPhotos = [];
  const names = GARMENTS[groupFor(c.gender)];
  show(topbar() + '<form class="page" data-form="neworder" novalidate>' +
    '<a class="link-btn" href="#/c/' + esc(c.id) + '">' + ic('back', 18) + '' + esc(c.name) + '</a><h1>New order</h1>' +
    stepper(3, { 1: { href: '#/c/' + c.id }, 2: { href: '#/c/' + c.id + '/measure' } }) +
    '<div class="field">' + lab('shirt', 'What is she making?') + '<div class="chips scroll" role="group" aria-label="Garment">' +
    names.map((n) => '<button type="button" class="chip sq" data-action="garment" data-v="' + esc(n) + '">' + esc(n) + '</button>').join('') + '</div>' +
    '<input id="ogarment" autocomplete="off" placeholder="Or type it, e.g. Kaba and slit" required></div>' +
    '<label class="field">' + lab('note', 'Style notes (optional)') + '<textarea id="onotes" rows="3" placeholder="Sleeves, neckline, lining, anything special" style="height:auto;padding:12px 14px;border-radius:12px;border:1px solid var(--line-dk);font-size:17px;font-weight:400;font-family:inherit;color:var(--ink);width:100%"></textarea></label>' +
    '<div class="field">' + lab('scissors', 'Cloth') + '<div class="seg wide" role="group" aria-label="Cloth">' +
    '<button type="button" class="on" data-action="cloth" data-v="customer" aria-pressed="true">Customer’s own cloth</button>' +
    '<button type="button" data-action="cloth" data-v="shop" aria-pressed="false">Shop provides cloth</button></div></div>' +
    '<div id="clothown" class="card stack"><label class="check"><input type="checkbox" id="orecv" checked> Cloth already received</label>' +
    '<label class="field">' + lab('ruler', 'How much cloth? (optional)') + '<input id="oamount" autocomplete="off" placeholder="e.g. 4 yards"></label></div>' +
    '<div id="clothshop" class="card" hidden><span class="small muted">Include the cost of the cloth in the price below.</span></div>' +
    '<div class="card stack"><h2>' + ic('tag') + 'Which cloth is this?</h2>' +
    '<label class="field">' + lab('note', 'Describe the cloth (optional)') + '<input id="ocdesc" autocomplete="off" placeholder="e.g. blue wax print, small tear at the edge"></label>' +
    '<label class="field">' + lab('tag', 'Your own tag or label (optional)') + '<input id="octag" autocomplete="off" placeholder="e.g. blue tape, T-7"></label>' +
    '<span class="small muted">The order number is added automatically. Write it on the cloth tag.</span>' +
    '<div id="npcard" class="stack"><label class="btn block" for="npfile">' + ic('camera', 18) + 'Add photo of the cloth</label>' +
    '<input id="npfile" class="sr" type="file" accept="image/*" multiple>' +
    '<div id="npgrid" class="pgrid"></div>' +
    '<p class="small muted dropnote" style="margin:0">On a computer you can also drag pictures here. They are saved with the order.</p>' +
    '<div class="small muted" id="npstat" role="status"></div></div></div>' +
    '<label class="field">' + lab('tag', 'Price (GH₵)') + '<input id="oprice" inputmode="decimal" autocomplete="off" placeholder="0"></label>' +
    '<label class="field">' + lab('calendar', 'Due date (optional)') + '<input id="odue" type="date" min="' + todayIso() + '"></label>' +
    '<div class="card stack"><h2>' + ic('cash') + 'Deposit (optional)</h2>' +
    '<label class="field">' + lab('cash', 'Amount paid now (GH₵)') + '<input id="odep" inputmode="decimal" autocomplete="off" placeholder="0"></label>' + methodChips() + '</div>' +
    '<div class="err" id="err" role="alert"></div>' +
    '<div class="bar"><button class="btn primary" type="submit">' + ic('check', 20) + 'Save order</button></div></form>');
  od = { cid, customer: c, stage: stages[0] };
}

// Which saved measurement lists belong to this garment. Her own garment names are matched by simple words.
const KIND_ALIAS = { kaba: ['top', 'skirt'], slit: ['top', 'skirt'], 'two-piece': ['top', 'skirt'], blouse: ['top'], suit: ['jacket', 'trousers'], kaftan: ['shirt'], batakari: ['shirt'] };
function matchKinds(garment) {
  const g = String(garment || '').toLowerCase(), out = [];
  Object.keys(KINDS).forEach((k) => { if (g.includes(KINDS[k].label.toLowerCase())) out.push(k); });
  Object.keys(KIND_ALIAS).forEach((a) => { if (g.includes(a)) KIND_ALIAS[a].forEach((k) => { if (!out.includes(k)) out.push(k); }); });
  return out;
}

function orderMeasures(o, sets) {
  let kinds = matchKinds(o.garment).filter((k) => sets.some((s) => s.kind === k));
  const exact = kinds.length > 0;
  if (!exact) kinds = Object.keys(KINDS).filter((k) => sets.some((s) => s.kind === k));
  const newLink = '<a class="link-btn" href="#/c/' + esc(o.customer_id) + '/measure" style="align-self:flex-start">Take new measurements</a>';
  if (!kinds.length) return '<div class="card"><h2>' + ic('ruler') + 'Measurements</h2><p class="muted" style="margin:0">None saved for this customer yet.</p>' + newLink + '</div>';
  return '<div class="card"><h2>' + ic('ruler') + 'Measurements</h2>' +
    (exact ? '' : '<p class="small muted" style="margin:0 0 8px">No saved list matches “' + esc(o.garment) + '”. Latest saved lists:</p>') +
    kinds.map((k) => {
      const st = sets.find((x) => x.kind === k);
      return '<div style="margin-top:10px"><div style="display:flex;justify-content:space-between;gap:8px"><b>' + esc(KINDS[k].label) + '</b><span class="small muted">' + esc(fmtDate(st.taken_at)) + ' · ' + (st.unit === 'cm' ? 'cm' : 'inches') + '</span></div>' +
        '<div class="grid3" style="margin-top:6px">' + Object.keys(st.values || {}).map((n) => '<div class="cell"><small>' + esc(n) + '</small><b>' + esc(st.values[n]) + '</b></div>').join('') + '</div>' +
        (st.note ? '<p class="small muted" style="margin:6px 0 0">' + esc(st.note) + '</p>' : '') + '</div>';
    }).join('') + newLink + '</div>';
}

// Where this order is on the tracker: making it, messaging the customer, waiting for payment, or finished.
function orderStep(ctx, idx, balance) {
  const readyIdx = ctx.stages.length - 2, lastIdx = ctx.stages.length - 1;
  if (idx >= lastIdx) return balance <= 0 ? 7 : 6;
  return idx >= readyIdx ? 5 : 4;
}

function stageList(ctx, o) {
  const idx = ctx.stages.findIndex((x) => x.id === o.stage_id);
  return '<ol class="stages">' + ctx.stages.map((st, i) =>
    '<li class="' + (i < idx ? 'done' : i === idx ? 'cur' : '') + '"><span class="dot" aria-hidden="true">' + (i < idx ? '✓' : '') + '</span>' + esc(st.name) +
    (i === idx ? ' <span class="small">(now)</span>' : '') + '</li>').join('') + '</ol>';
}

/* ---------- messages to the customer ---------- */
const DEFAULT_TEMPLATES = {
  received: 'Hello {name}, we have received your order for {garment}. Paid so far: GH₵ {paid}. Balance: GH₵ {balance}. Expected ready: {due}. Follow your order here: {link}',
  fitting: 'Hello {name}, your {garment} is ready for a fitting. Please come in to try it on. Follow your order here: {link}',
  ready: 'Hello {name}, your {garment} is ready to collect. Balance to pay: GH₵ {balance}. {link}',
  balance: 'Hello {name}, a gentle reminder that GH₵ {balance} is still to be paid for your {garment}. {link}'
};
const TEMPLATE_LABEL = { received: 'Order received', fitting: 'Fitting', ready: 'Ready to collect', balance: 'Balance reminder', own: 'Write my own' };
const numFmt = (n) => Number(n || 0).toLocaleString('en-GB', { minimumFractionDigits: Number(n) % 1 ? 2 : 0, maximumFractionDigits: 2 });
const fillTemplate = (body, vals) => String(body).replace(/\{(\w+)\}/g, (m, k) => (vals[k] != null ? vals[k] : m));

// The link the customer opens to follow the order. Anyone with the link can see it, so it is long and secret.
function trackUrl(token) {
  if (api.mock) return location.href.split('#')[0] + '#/track/' + token;
  return location.origin + location.pathname.replace(/[^/]*$/, '') + 'track.html?t=' + token;
}

function suggestTemplate(ctx, idx, balance) {
  const lastIdx = ctx.stages.length - 1, readyIdx = lastIdx - 1;
  if (idx >= lastIdx) return balance > 0 ? 'balance' : 'ready';
  if (idx >= readyIdx) return 'ready';
  if (/fitting/i.test((ctx.stages[idx] || {}).name || '')) return 'fitting';
  return 'received';
}

function waHref() {
  const ta = document.getElementById('mtext');
  return 'https://wa.me/' + waNumber(od.c.phone) + '?text=' + encodeURIComponent(ta ? ta.value : '');
}

function messageCard() {
  const keys = ['received', 'fitting', 'ready', 'balance', 'own'];
  const text = fillTemplate(od.tpls[od.tplKey], od.vals);
  return '<div class="card stack" id="sec-message"><h2>' + ic('chat') + 'Message the customer</h2>' +
    '<div class="chips" role="group" aria-label="Message type">' +
    keys.map((k) => '<button type="button" class="chip' + (k === od.tplKey ? ' on' : '') + '" data-action="tpl" data-v="' + k + '" aria-pressed="' + (k === od.tplKey) + '">' + TEMPLATE_LABEL[k] + '</button>').join('') + '</div>' +
    '<label class="field"><span class="sr">Message</span><textarea id="mtext" rows="5">' + esc(text) + '</textarea></label>' +
    '<div class="row"><a class="btn primary" id="wasend" href="https://wa.me/' + esc(waNumber(od.c.phone)) + '?text=' + esc(encodeURIComponent(text)) + '" target="_blank" rel="noopener">' + ic('chat', 18) + 'Send on WhatsApp</a>' +
    '<button type="button" class="btn" data-action="copymsg">' + ic('copy', 18) + 'Copy text</button></div>' +
    '<a class="link-btn" href="' + esc(trackUrl(od.o.track_token)) + '"' + (api.mock ? '' : ' target="_blank" rel="noopener"') + ' style="align-self:flex-start">' + ic('eye', 18) + 'See what your customer sees</a></div>';
}

// Test mode only: shows the customer's page inside the app. The real one is track.html.
async function trackPreview(id, token) {
  const d = await api.getTracking(token);
  if (id !== renderId) return;
  show(banner() + '<div class="top"><a class="link-btn back" href="#/orders">' + ic('back', 18) + 'Back to the app</a></div>' +
    '<div class="banner info" style="margin:8px 20px 0">' + ic('eye', 20) + '<div>This is what your customer sees when she opens her link.</div></div>' + trackingHtml(d));
}

async function orderView(id, oid) {
  show(topbar() + '<div class="page"><p class="muted">Loading…</p></div>');
  let o, ctx, pays, c, sets, tpls;
  try {
    o = await api.getOrder(oid);
    if (!o) { if (id === renderId) show(topbar() + '<div class="page"><a class="link-btn" href="#/orders">' + ic('back', 18) + 'Orders</a><p>Order not found.</p></div>'); return; }
    [ctx, pays, c, sets, tpls] = await Promise.all([loadOrders(o.customer_id), api.listPayments(oid), api.getCustomer(o.customer_id), api.listSets(o.customer_id), api.listTemplates().catch(() => [])]);
  } catch (e) { if (id === renderId) errorView(e.message); return; }
  if (id !== renderId) return;
  pay = { method: 'cash' };
  const idx = ctx.stages.findIndex((x) => x.id === o.stage_id);
  const next = ctx.stages[idx + 1], prev = ctx.stages[idx - 1];
  const paid = pays.reduce((t, p) => t + Number(p.amount), 0);
  const price = Number(o.price), balance = price - paid;
  const cancelled = !!o.cancelled_at;
  const own = o.cloth_source === 'customer';
  const tplMap = Object.assign({}, DEFAULT_TEMPLATES);
  (tpls || []).forEach((t) => { if (t.key && t.body) tplMap[t.key] = t.body; });
  tplMap.own = '';
  const cust = c || { name: 'Customer', phone: '' };
  od = { oid, o, c: cust, ctx, balance, next, prev, tpls: tplMap, tplKey: suggestTemplate(ctx, idx, balance),
    vals: { name: String(cust.name).trim().split(' ')[0], garment: o.garment, due: o.due_date ? fmtDate(o.due_date) : 'to be confirmed',
      balance: numFmt(balance), paid: numFmt(paid), link: trackUrl(o.track_token) } };
  const isLast = idx === ctx.stages.length - 1;
  const links = { 1: { href: '#/c/' + o.customer_id }, 2: { href: '#/c/' + o.customer_id + '/measure' }, 4: { go: 'sec-progress' }, 5: { go: 'sec-message' }, 6: { go: 'sec-money' } };
  const noPay = pays.length === 0;

  const progress = '<div class="card" id="sec-progress"><h2>' + ic('list') + 'Progress</h2>' + stageList(ctx, o) +
    (next && !cancelled ? '<button type="button" class="btn primary block" data-action="nextstage" style="margin-top:12px">' + (next === ctx.last ? 'Mark as collected' : 'Move to ' + esc(next.name)) + ic('next', 20) + '</button>' : '') +
    (next === ctx.last && balance > 0 && !cancelled ? '<p class="small late" style="margin:8px 0 0">' + esc(money(balance)) + ' is still owing.</p>' : '') +
    (prev && !cancelled ? '<button type="button" class="link-btn" data-action="prevstage">Go back to ' + esc(prev.name) + '</button>' : '') +
    '<div class="err" id="err" role="alert"></div></div>';

  const clothCard = '<div class="card"><h2>' + ic('scissors') + 'Cloth</h2><p style="margin:0">' + (own ? 'Customer’s own cloth' : 'Shop provides the cloth') + '</p>' +
    (own ? '<p class="small muted" style="margin:4px 0 0">' + (o.cloth_received_at ? 'Received ' + esc(fmtDate(o.cloth_received_at)) : 'Not received yet') + (o.cloth_amount ? ' · ' + esc(o.cloth_amount) : '') + '</p>' +
      (o.cloth_received_at || cancelled ? '' : '<button type="button" class="btn block" data-action="clothrecv" style="margin-top:10px">' + ic('check', 18) + 'Mark cloth as received</button>') : '') +
    (o.cloth_description || o.cloth_tag ? '<p style="margin:10px 0 0;white-space:pre-wrap">' + esc(o.cloth_description || '') + '</p>' + (o.cloth_tag ? '<p class="small muted" style="margin:4px 0 0">' + ic('tag', 14) + ' Tag: <b>' + esc(o.cloth_tag) + '</b></p>' : '') : '') +
    (o.style_notes ? '<h2 style="margin-top:14px">Style notes</h2><p style="margin:0;white-space:pre-wrap">' + esc(o.style_notes) + '</p>' : '') + '</div>';

  const moneyCard = '<div class="card" id="sec-money"><h2>' + ic('cash') + 'Money</h2><div class="grid3 money"><div class="cell"><small>Price</small><b>' + esc(money(price)) + '</b></div>' +
    '<div class="cell"><small>Paid</small><b>' + esc(money(paid)) + '</b></div>' +
    '<div class="cell"><small>Balance</small><b class="' + (balance > 0 && !cancelled ? 'late' : 'paid') + '">' + esc(money(balance)) + '</b></div></div>' +
    (pays.length ? '<ul class="pays">' + pays.map((p) => '<li><span>' + esc(fmtDate(p.paid_at)) + ' · ' + esc(METHOD_LABEL[p.method] || p.method) + (p.kind === 'deposit' ? ' · Deposit' : '') + '</span><b>' + esc(money(p.amount)) + '</b></li>').join('') + '</ul>' : '<p class="small muted" style="margin:10px 0 0">No payments yet.</p>') + '</div>';

  const payForm = balance > 0 && !cancelled ? '<form class="card stack" data-form="payment" novalidate><h2>' + ic('cash') + 'Record a payment</h2>' +
    '<label class="field">' + lab('cash', 'Amount (GH₵)') + '<input id="pamt" inputmode="decimal" autocomplete="off" placeholder="' + esc(String(balance)) + '"></label>' + methodChips() +
    '<div class="err" id="err2" role="alert"></div><button class="btn primary" type="submit">' + ic('cash', 18) + 'Record payment</button></form>' : '';

  const editCard = '<details class="card"><summary>' + ic('list') + 'Edit price, date, cloth or notes</summary><form class="stack" data-form="orderedit" novalidate style="margin-top:12px">' +
    '<label class="field">' + lab('tag', 'Price (GH₵)') + '<input id="eprice" inputmode="decimal" value="' + esc(price) + '"></label>' +
    '<label class="field">' + lab('calendar', 'Due date') + '<input id="edue" type="date" value="' + esc(o.due_date || '') + '"></label>' +
    '<label class="field">' + lab('note', 'Style notes') + '<input id="enotes" autocomplete="off" value="' + esc(o.style_notes || '') + '"></label>' +
    '<label class="field">' + lab('note', 'Cloth description') + '<input id="ecdesc" autocomplete="off" value="' + esc(o.cloth_description || '') + '"></label>' +
    '<label class="field">' + lab('tag', 'Cloth tag or label') + '<input id="ectag" autocomplete="off" value="' + esc(o.cloth_tag || '') + '"></label>' +
    '<label class="field">' + lab('chat', 'Note on the customer’s tracking page') + '<input id="enote" autocomplete="off" placeholder="e.g. Fitting is on Tuesday afternoon" value="' + esc(o.customer_message || '') + '"></label>' +
    '<div class="err" id="err3" role="alert"></div><button class="btn" type="submit">' + ic('check', 18) + 'Save changes</button></form></details>';

  const deleteBox = noPay ? '<div id="deletebox" hidden class="stack" style="margin-top:12px"><p class="small" style="margin:0"><b>Delete this order for good?</b> It will disappear from the app and cannot be brought back.</p>' +
    '<div class="row"><button type="button" class="btn" data-action="keepdelete">Keep it</button><button type="button" class="btn danger fill" data-action="dodelete">' + ic('trash', 18) + 'Yes, delete</button></div></div>' : '';

  let dangerCard;
  if (cancelled) {
    dangerCard = '<div class="card stack"><h2>' + ic('x') + 'Cancelled order</h2>' +
      '<button type="button" class="btn block" data-action="reopen">' + ic('undo', 18) + 'Reopen this order</button>' +
      (noPay ? '<button type="button" class="btn danger block" data-action="askdelete">' + ic('trash', 18) + 'Delete permanently</button>' + deleteBox
        : '<p class="small muted" style="margin:0">This order has payments recorded, so it cannot be deleted. Cancelled orders stay on record.</p>') +
      '<div class="err" role="alert"></div></div>';
  } else {
    dangerCard = '<details class="card" id="dangerbox"><summary>' + ic('x') + 'Cancel or delete this order</summary><div class="stack" style="margin-top:12px">' +
      '<p class="small muted" style="margin:0">Cancel an order the customer no longer wants. It stays on record with its payments.' + (noPay ? ' If it was made by mistake, you can delete it instead.' : '') + '</p>' +
      '<button type="button" class="btn danger block" data-action="askcancel">' + ic('x', 18) + 'Cancel order</button>' +
      '<div id="cancelbox" hidden class="stack">' + (paid > 0 ? '<p class="small" style="margin:0"><b>' + esc(money(paid)) + '</b> has been paid. Any refund is handled outside the app. The payments stay on record.</p>' : '') +
      '<label class="field">' + lab('note', 'Reason (optional, only you see it)') + '<input id="creason" autocomplete="off" placeholder="e.g. Customer changed her mind"></label>' +
      '<div class="row"><button type="button" class="btn" data-action="keepcancel">Keep order</button><button type="button" class="btn danger fill" data-action="docancel">Yes, cancel order</button></div></div>' +
      (noPay ? '<button type="button" class="link-btn" data-action="askdelete" style="align-self:flex-start;color:var(--danger)">' + ic('trash', 18) + 'Delete order (made by mistake)</button>' + deleteBox : '') +
      '<div class="err" role="alert"></div></div></details>';
  }

  show(topbar() + '<div class="page order has-nav"><a class="link-btn" href="#/c/' + esc(o.customer_id) + '">' + ic('back', 18) + esc(cust.name) + '</a>' +
    '<div><h1>' + esc(o.garment) + (ono(o) ? ' <span class="ono">' + ono(o) + '</span>' : '') + '</h1><div class="muted">for ' + esc(cust.name) + (o.due_date ? ' · Due ' + esc(fmtDate(o.due_date)) : ' · No due date') + '</div></div>' +
    (cancelled ? '<div class="banner bad">' + ic('alert', 20) + '<div><b>Cancelled</b> on ' + esc(fmtDate(o.cancelled_at)) + (o.cancel_reason ? '<br><span class="small">' + esc(o.cancel_reason) + '</span>' : '') + '</div></div>'
      : stepper(orderStep(ctx, idx, balance), links)) +
    progress + (cancelled ? '' : messageCard()) + clothCard + photosCard(cancelled) + orderMeasures(o, sets) + moneyCard + payForm + editCard + dangerCard + '</div>' + bottomNav('orders'));
  photos = [];
  loadPhotos(id, oid);
  if (state.flash) { const pe = document.getElementById('perr'); if (pe) pe.textContent = state.flash; state.flash = ''; }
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
    '<a class="link-btn" href="#/c/' + esc(ms.cid) + '">' + ic('back', 18) + esc(ms.customer.name) + '</a>' +
    stepper(2, { 1: { href: '#/c/' + ms.cid } }) +
    '<div class="titlerow"><div><h1>Measurements</h1><div class="small muted">Grey text shows the last set</div></div>' +
    '<div class="seg" role="group" aria-label="Unit">' +
    '<button type="button" data-action="unit" data-v="in" class="' + (ms.unit === 'in' ? 'on' : '') + '" aria-pressed="' + (ms.unit === 'in') + '">Inches</button>' +
    '<button type="button" data-action="unit" data-v="cm" class="' + (ms.unit === 'cm' ? 'on' : '') + '" aria-pressed="' + (ms.unit === 'cm') + '">cm</button></div></div>' +
    '<div class="seg wide sm" role="group" aria-label="Measurement list">' +
    Object.keys(GROUPS).map((g) => '<button type="button" data-action="group" data-v="' + g + '" class="' + (g === ms.group ? 'on' : '') + '" aria-pressed="' + (g === ms.group) + '">' + esc(GROUPS[g].label) + '</button>').join('') + '</div>' +
    '<div class="chips scroll" role="group" aria-label="Garment">' +
    kinds.map((k) => '<button type="button" class="chip' + (k === ms.kind ? ' on' : '') + '" data-action="kind" data-v="' + k + '" aria-pressed="' + (k === ms.kind) + '">' + esc(KINDS[k].label) + '</button>').join('') + '</div>' +
    '<div class="card" style="padding:0 16px">' + rows + extras + '</div>' +
    '<button type="button" class="link-btn" data-action="addfield" style="align-self:flex-start">+ Add another measurement</button>' +
    '<label class="field">' + lab('note', 'Note for this set') + '<input id="mnote" autocomplete="off" value="' + esc(ms.note) + '" placeholder="e.g. Prefers loose at the hip"></label>' +
    '<div class="err" id="err" role="alert"></div>' +
    '<div class="bar"><button type="button" class="btn"' + (last ? '' : ' disabled') + ' data-action="copylast">' + ic('copy', 18) + 'Copy last set</button>' +
    '<button class="btn primary" type="submit">' + ic('check', 20) + 'Save set</button></div></form>');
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
  if (p[0] === 'orders') return ordersView(id);
  if (p[0] === 'settings') return settingsView();
  if (p[0] === 'pick') return pickView(id);
  if (p[0] === 'o' && p[1]) return orderView(id, p[1]);
  if (p[0] === 'track' && p[1] && api.mock) return trackPreview(id, p[1]);
  if (p[0] === 'c' && p[1] && p[2] === 'order') return newOrderStart(id, p[1]);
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
    counts.active = counts.urgent = counts.overdue = 0;
    try { if (navigator.clearAppBadge) navigator.clearAppBadge(); } catch (e) { /* ignore */ }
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
  } else if (a === 'tpl') {
    od.tplKey = v;
    app.querySelectorAll('[data-action=tpl]').forEach((b) => { const on = b.dataset.v === v; b.classList.toggle('on', on); b.setAttribute('aria-pressed', String(on)); });
    const ta = document.getElementById('mtext');
    ta.value = fillTemplate(od.tpls[v], od.vals);
    document.getElementById('wasend').href = waHref();
    if (v === 'own') ta.focus();
  } else if (a === 'copymsg') {
    const ta = document.getElementById('mtext');
    try { await navigator.clipboard.writeText(ta.value); } catch (ex) { ta.select(); try { document.execCommand('copy'); } catch (ex2) { /* ignore */ } }
    t.innerHTML = ic('check', 18) + 'Copied';
    setTimeout(() => { if (document.body.contains(t)) t.innerHTML = ic('copy', 18) + 'Copy text'; }, 1600);
  } else if (a === 'askcancel' || a === 'keepcancel') {
    document.getElementById('cancelbox').hidden = a === 'keepcancel';
    if (a === 'askcancel') { document.getElementById('creason').focus(); }
  } else if (a === 'askdelete' || a === 'keepdelete') {
    document.getElementById('deletebox').hidden = a === 'keepdelete';
  } else if (a === 'docancel' || a === 'reopen' || a === 'dodelete') {
    const card = t.closest('.card');
    app.querySelectorAll('button').forEach((b) => { b.disabled = true; });
    try {
      if (a === 'docancel') {
        await api.updateOrder(od.oid, { cancelled_at: new Date().toISOString(), cancel_reason: (document.getElementById('creason').value.trim() || null) });
      } else if (a === 'reopen') {
        await api.updateOrder(od.oid, { cancelled_at: null, cancel_reason: null });
      } else {
        await api.deleteOrder(od.oid);
        location.hash = '#/orders';
        return;
      }
      render();
    } catch (ex) {
      app.querySelectorAll('button').forEach((b) => { b.disabled = false; });
      generalErr(card, ex.message);
    }
  } else if (a === 'goto') {
    const el = document.getElementById(v);
    if (el) el.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' });
  } else if (a === 'showall') {
    state.showAll = v === '1'; render();
  } else if (a === 'garment') {
    const gi = document.getElementById('ogarment'); gi.value = v; gi.focus();
  } else if (a === 'cloth') {
    cloth = v;
    app.querySelectorAll('[data-action=cloth]').forEach((b) => { const on = b.dataset.v === v; b.classList.toggle('on', on); b.setAttribute('aria-pressed', String(on)); });
    document.getElementById('clothown').hidden = v !== 'customer';
    document.getElementById('clothshop').hidden = v !== 'shop';
  } else if (a === 'method') {
    pay.method = v;
    app.querySelectorAll('[data-action=method]').forEach((b) => { const on = b.dataset.v === v; b.classList.toggle('on', on); b.setAttribute('aria-pressed', String(on)); });
  } else if (a === 'nextstage' || a === 'prevstage') {
    const target = a === 'nextstage' ? od.next : od.prev;
    if (!target) return;
    t.disabled = true;
    try { await api.updateOrder(od.oid, { stage_id: target.id }); render(); }
    catch (ex) { t.disabled = false; const el = document.getElementById('err'); if (el) el.textContent = ex.message; }
  } else if (a === 'backup') {
    runBackup(!!(document.getElementById('bkphotos') || {}).checked);
  } else if (a === 'rmpending') {
    state.pendingPhotos.splice(Number(v), 1); renderPending();
  } else if (a === 'showcust' || a === 'hidecust') {
    state.showAllCust = a === 'showcust';
    const qi = document.getElementById('q');
    document.getElementById('list').innerHTML = customerResults(qi ? qi.value : '');
  } else if (a === 'photoopen') {
    openPhoto(Number(v));
  } else if (a === 'photoclose') {
    closePhoto();
  } else if (a === 'photoask') {
    document.getElementById('lbfoot').innerHTML = '<p style="margin:0;color:#fff">Delete this photo for good?</p><div class="row"><button type="button" class="btn" data-action="photoopen" data-v="' + v + '">Keep it</button>' +
      '<button type="button" class="btn danger fill" data-action="photodel" data-v="' + v + '">' + ic('trash', 18) + 'Yes, delete</button></div>';
  } else if (a === 'photodel') {
    const p = photos[Number(v)];
    t.disabled = true;
    try { await api.deletePhoto(p); photos = photos.filter((x) => x.id !== p.id); closePhoto(); renderPhotoGrid(); }
    catch (ex) { t.disabled = false; const f = document.getElementById('lbfoot'); if (f) f.insertAdjacentHTML('afterbegin', '<p style="margin:0;color:#ffd2d2">' + esc(ex.message) + '</p>'); }
  } else if (a === 'clothrecv') {
    t.disabled = true;
    try { await api.updateOrder(od.oid, { cloth_received_at: new Date().toISOString() }); render(); }
    catch (ex) { t.disabled = false; const el = document.getElementById('err'); if (el) el.textContent = ex.message; }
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
  if (t._ferr) clearField(t);
  if (t.id === 'mtext') {
    document.getElementById('wasend').href = waHref();
  } else if (t.id === 'oq' && state.octx) {
    const { ctx, names } = state.octx, term = t.value.trim().toLowerCase().replace(/^#/, '');
    const lastId = ctx.last && ctx.last.id;
    let rows = ctx.orders;
    if (term) {
      rows = rows.filter((o) => [names[o.customer_id], o.garment, o.cloth_tag, o.cloth_description, String(o.order_no || ''), String(o.order_no || '').padStart(4, '0')]
        .some((v) => v && String(v).toLowerCase().includes(term)));
    } else if (!state.showAll) {
      rows = rows.filter((o) => o.stage_id !== lastId && !o.cancelled_at)
        .sort((a, b) => (a.due_date || '9999').localeCompare(b.due_date || '9999') || a.created_at.localeCompare(b.created_at));
    }
    document.getElementById('olist').innerHTML = rows.length ? '<div class="list">' + rows.map((o) => orderItem(o, ctx, names)).join('') + '</div>' : empty('search', 'No orders match.');
  } else if (t.id === 'q') {
    document.getElementById('list').innerHTML = customerResults(t.value);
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
  clearErrors(form);
  const gen = (m) => generalErr(form, m);
  const q = (sel) => form.querySelector(sel);
  try {
    if (kind === 'login') {
      const emailEl = q('#email'), pwEl = q('#password');
      const email = emailEl.value.trim(), pw = pwEl.value;
      if (!email) fieldErr(emailEl, 'Enter your email address.');
      if (!pw) fieldErr(pwEl, 'Enter your password.');
      if (!email || !pw) return showFirstError(form);
      setBusy(form, true);
      try { await api.signIn(email, pw); await loadAccount(); }
      catch (ex) { fieldErr(pwEl, ex.message || 'Could not sign in.'); showFirstError(form); return; }
      finally { setBusy(form, false); }
      location.hash = '#/'; render();
    } else if (kind === 'setup') {
      const el = q('#shopname'), name = el.value.trim();
      if (name.length < 2) { fieldErr(el, 'Enter your shop name, at least 2 letters.'); return showFirstError(form); }
      setBusy(form, true);
      try { state.shop = await api.createShop(name); }
      catch (ex) { fieldErr(el, ex.message); showFirstError(form); return; }
      finally { setBusy(form, false); }
      location.hash = '#/'; render();
    } else if (kind === 'newcustomer') {
      const nEl = q('#cname'), pEl = q('#cphone'), name = nEl.value.trim(), phone = pEl.value.trim();
      if (name.length < 2) fieldErr(nEl, 'Enter the customer’s name.');
      if (phone.replace(/\D/g, '').length < 9) fieldErr(pEl, 'Enter a phone number with at least 9 digits.');
      if (form.querySelector('.invalid')) return showFirstError(form);
      const next = e.submitter && e.submitter.dataset.next;
      setBusy(form, true);
      let row;
      try {
        row = await api.addCustomer({ name, phone, gender: state.newGender, location: q('#cloc').value.trim() });
      } finally { setBusy(form, false); }
      location.hash = '#/c/' + row.id + (next === 'measure' ? '/measure' : '');
    } else if (kind === 'neworder') {
      const gEl = q('#ogarment'), pEl = q('#oprice'), dEl = q('#odep');
      const garment = gEl.value.trim();
      const priceRaw = pEl.value.trim(), price = priceRaw === '' ? 0 : num(priceRaw);
      const depRaw = dEl.value.trim(), dep = depRaw === '' ? 0 : num(depRaw);
      if (garment.length < 2) fieldErr(gEl, 'Say what she is making, for example Dress.');
      if (!(price >= 0 && price < 1000000)) fieldErr(pEl, 'Enter a number like 250.');
      if (!(dep >= 0 && dep < 1000000)) fieldErr(dEl, 'Enter a number like 100.');
      else if (price > 0 && dep > price) fieldErr(dEl, 'The deposit is more than the price.');
      if (form.querySelector('.invalid')) return showFirstError(form);
      const own = cloth === 'customer';
      setBusy(form, true);
      let row;
      try {
        row = await api.addOrder({
          customer_id: od.cid, stage_id: od.stage.id, garment, style_notes: q('#onotes').value.trim(),
          cloth_source: cloth, cloth_received_at: own && q('#orecv').checked ? new Date().toISOString() : null,
          cloth_amount: own ? q('#oamount').value.trim() : '', cloth_description: q('#ocdesc').value.trim(), cloth_tag: q('#octag').value.trim(), price, due_date: q('#odue').value
        });
        if (dep > 0) {
          try { await api.addPayment(row.id, { amount: dep, method: pay.method, kind: 'deposit' }); }
          catch (ex) { alert_(ex); }
        }
        const pend = state.pendingPhotos || [];
        if (pend.length) {
          let bad = 0;
          for (let i = 0; i < pend.length; i++) {
            const st = document.getElementById('npstat'); if (st) st.textContent = 'Adding photo ' + (i + 1) + ' of ' + pend.length + '…';
            try { await api.addPhoto(row.id, await shrinkPhoto(pend[i])); } catch (ex) { bad++; }
          }
          if (bad) state.flash = bad + ' of ' + pend.length + ' pictures could not be added. Add them again here.';
          state.pendingPhotos = [];
        }
      } finally { setBusy(form, false); }
      location.hash = '#/o/' + row.id;
    } else if (kind === 'payment') {
      const el = q('#pamt'), amt = num(el.value);
      if (!(amt > 0)) fieldErr(el, 'Enter the amount paid, for example 100.');
      else if (amt > od.balance + 0.001) fieldErr(el, 'That is more than the balance (' + money(od.balance) + ').');
      if (form.querySelector('.invalid')) return showFirstError(form);
      setBusy(form, true);
      try { await api.addPayment(od.oid, { amount: amt, method: pay.method, kind: 'payment' }); }
      catch (ex) { gen(ex.message); setBusy(form, false); return; }
      render();
    } else if (kind === 'shop') {
      const nEl = q('#sname'), wEl = q('#swa'), mEl = q('#smomo'), mnEl = q('#smoname');
      const name = nEl.value.trim(), wa = wEl.value.trim(), mo = mEl.value.trim(), mn = mnEl.value.trim();
      if (name.length < 2) fieldErr(nEl, 'Enter your shop name, at least 2 letters.');
      if (wa && wa.replace(/\D/g, '').length < 9) fieldErr(wEl, 'Enter a number with at least 9 digits, or leave it empty.');
      if (mo && mo.replace(/\D/g, '').length < 9) fieldErr(mEl, 'Enter a number with at least 9 digits, or leave it empty.');
      if (mo && !mn) fieldErr(mnEl, 'Add the name registered on this MoMo number, so customers can check it.');
      if (form.querySelector('.invalid')) return showFirstError(form);
      setBusy(form, true);
      try { state.shop = await api.updateShop({ name, whatsapp_number: wa || null, momo_number: mo || null, momo_name: (mo && mn) || null }); }
      catch (ex) { gen(ex.message); setBusy(form, false); return; }
      setBusy(form, false);
      document.querySelector('.brand').lastChild.textContent = state.shop.name;
      const sv = q('#saved'); if (sv) sv.hidden = false;
    } else if (kind === 'orderedit') {
      const el = q('#eprice'), pr = num(el.value);
      if (!(pr >= 0 && pr < 1000000)) { fieldErr(el, 'Enter a number like 250.'); return showFirstError(form); }
      setBusy(form, true);
      try {
        const note = q('#enote').value.trim(), patch = { price: pr, due_date: q('#edue').value || null, style_notes: q('#enotes').value.trim() || null, cloth_description: q('#ecdesc').value.trim() || null, cloth_tag: q('#ectag').value.trim() || null, customer_message: note || null };
        if (note !== (od.o.customer_message || '')) patch.customer_message_at = note ? new Date().toISOString() : null;
        await api.updateOrder(od.oid, patch);
      } catch (ex) { gen(ex.message); setBusy(form, false); return; }
      render();
    } else if (kind === 'measure') {
      const fields = KINDS[ms.kind].fields, cur = ms.vals[ms.kind] || {}, values = {};
      const inputOf = (f) => form.querySelector('[data-f="' + f.replace(/"/g, '\\"') + '"]');
      for (const f of fields) {
        if (String(cur[f] || '').trim() === '') continue;
        const n = num(cur[f]);
        if (!(n > 0 && n < 500)) fieldErr(inputOf(f), 'Enter a number like 36 or 36.5.');
        else values[f] = n;
      }
      ms.extra.forEach((x, i) => {
        if (!x.n.trim() && !String(x.v).trim()) return;
        const n = num(x.v);
        if (!x.n.trim()) fieldErr(form.querySelector('[data-xn="' + i + '"]'), 'Give this measurement a name.');
        if (!(n > 0 && n < 500)) fieldErr(form.querySelector('[data-xv="' + i + '"]'), 'Enter a number.');
        else if (x.n.trim()) values[x.n.trim()] = n;
      });
      if (form.querySelector('.invalid')) return showFirstError(form);
      if (!Object.keys(values).length) { fieldErr(form.querySelector('input[data-f]'), 'Enter at least one measurement.'); return showFirstError(form); }
      const odd = fields.filter((f) => values[f] != null).map((f) => [f, unusual(f, values[f], ms.unit)]).filter((x) => x[1]);
      if (odd.length) {
        const key = JSON.stringify(values) + ms.unit;
        if (ms.warnedKey !== key) {
          ms.warnedKey = key;
          odd.forEach(([f, m]) => fieldErr(inputOf(f), m + '. If it is right, tap Save set again.', true));
          return showFirstError(form);
        }
      }
      setBusy(form, true);
      try { await api.saveSet(ms.cid, { kind: ms.kind, unit: ms.unit, values, note: ms.note.trim() }); } finally { setBusy(form, false); }
      const cid = ms.cid; ms = null;
      location.hash = '#/c/' + cid;
    }
  } catch (ex) {
    gen(ex.message || 'Something went wrong. Please try again.');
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
