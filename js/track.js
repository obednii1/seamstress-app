// The customer tracking page: a read-only view of one order, found by its long secret link.
// The page only ever receives what the database function get_order_tracking returns (no phone numbers, no measurements).
import { SUPABASE_URL, SUPABASE_KEY } from './config.js';

const tEsc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) =>
  ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const tMoney = (n) => 'GH₵ ' + Number(n || 0).toLocaleString('en-GB',
  { minimumFractionDigits: Number(n) % 1 ? 2 : 0, maximumFractionDigits: 2 });
const tDate = (d) => {
  if (!d) return '';
  const dt = new Date(String(d).length === 10 ? d + 'T00:00:00' : d);
  return dt.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
};
const T_ICON = {
  check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
  calendar: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M16 3v4M8 3v4M3 10h18"/>',
  cash: '<rect x="3" y="6" width="18" height="12" rx="2"/><circle cx="12" cy="12" r="2.5"/>',
  chat: '<path d="M21 12a8 8 0 0 1-11.6 7.1L4 20l1-4.6A8 8 0 1 1 21 12z"/>',
  scissors: '<circle cx="6" cy="6" r="3"/><circle cx="6" cy="18" r="3"/><path d="M20 4 8.1 15.9M14.5 14.5 20 20M8.1 8.1 12 12"/>',
  list: '<path d="M9 6h11M9 12h11M9 18h11"/><path d="m3.5 6 1 1 2-2M3.5 12l1 1 2-2M3.5 18l1 1 2-2"/>',
  alert: '<circle cx="12" cy="12" r="9"/><path d="M12 7.5v5.5M12 16.5v.01"/>',
  note: '<path d="M5 3h10l4 4v14H5z"/><path d="M15 3v4h4M8 12h8M8 16h6"/>'
};
const tIc = (n, size) => '<svg class="i" width="' + (size || 20) + '" height="' + (size || 20) + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + T_ICON[n] + '</svg>';
const tWa = (phone) => {
  const d = String(phone || '').replace(/\D/g, '');
  return d.startsWith('233') ? d : d.startsWith('0') ? '233' + d.slice(1) : d;
};

export function trackingHtml(d) {
  if (!d) {
    return '<div class="page tpage"><div class="empty">' + tIc('alert', 40) + '<p><b>We could not find this order.</b><br>Please check the link you were sent, or ask the shop to send it again.</p></div></div>';
  }
  const stages = d.stages || [];
  const cur = stages.find((s) => s.current);
  const first = stages.length ? stages[stages.length - 1] : null;
  const finished = !!(cur && first && cur.name === first.name);
  const money = Number(d.price) > 0;
  let html = '<div class="top"><div class="brand">' + tIc('scissors', 18) + tEsc(d.shop_name) + '</div></div><div class="page tpage">' +
    '<div><h1>Hello ' + tEsc(d.first_name) + '</h1><div class="muted">Your ' + tEsc(d.garment) + (d.order_no ? ' · Order #' + String(d.order_no).padStart(4, '0') : '') + '</div>' +
    (d.due_date && !d.cancelled ? '<div class="due">' + tIc('calendar', 18) + 'Expected ready: <b>' + tEsc(tDate(d.due_date)) + '</b></div>' : '') + '</div>';
  if (d.cancelled) {
    html += '<div class="banner bad">' + tIc('alert', 20) + '<div><b>This order has been cancelled.</b><br>Please contact ' + tEsc(d.shop_name) + ' if you have any questions.</div></div>';
  } else if (cur) {
    html += '<div class="banner ' + (finished ? 'ok' : 'info') + '">' + tIc(finished ? 'check' : 'scissors', 20) + '<div>' + (finished ? '<b>Collected.</b> Thank you for choosing ' + tEsc(d.shop_name) + '.' : 'Right now: <b>' + tEsc(cur.name) + '</b>') + '</div></div>';
  }
  if (!d.cancelled) {
    html += '<details class="card"><summary>' + tIc('list') + 'See all steps</summary><ol class="stages" style="margin-top:12px">' + stages.map((s) =>
      '<li class="' + (s.done ? 'done' : s.current ? 'cur' : '') + '"><span class="dot" aria-hidden="true">' + (s.done ? '✓' : '') + '</span>' + tEsc(s.name) +
      ((s.done || s.current) && s.date ? ' <span class="small muted">' + tEsc(tDate(s.date)) + '</span>' : '') + '</li>').join('') + '</ol></details>';
  }
  if (d.message) {
    html += '<div class="card"><h2>' + tIc('note') + 'A note from ' + tEsc(d.shop_name) + '</h2><p style="margin:0;white-space:pre-wrap">' + tEsc(d.message) + '</p>' +
      (d.message_at ? '<p class="small muted" style="margin:8px 0 0">' + tEsc(tDate(d.message_at)) + '</p>' : '') + '</div>';
  }
  if (money) {
    const bal = Number(d.balance);
    html += '<div class="card"><h2>' + tIc('cash') + 'Payment</h2><div class="grid3 money">' +
      '<div class="cell"><small>Price</small><b>' + tEsc(tMoney(d.price)) + '</b></div>' +
      '<div class="cell"><small>Paid</small><b>' + tEsc(tMoney(d.paid)) + '</b></div>' +
      '<div class="cell"><small>Balance</small><b class="' + (bal > 0 ? 'late' : 'paid') + '">' + tEsc(tMoney(bal)) + '</b></div></div>' +
      ((d.payments || []).length ? '<ul class="pays">' + d.payments.map((p) => '<li><span>' + tEsc(tDate(p.date)) + ' · ' + tEsc(({ cash: 'Cash', momo: 'MoMo', bank: 'Bank' })[p.method] || p.method) + '</span><b>' + tEsc(tMoney(p.amount)) + '</b></li>').join('') + '</ul>' : '') +
      (bal > 0 && !d.cancelled && d.momo_number ? '<p class="small" style="margin:12px 0 0">To pay by MoMo: <b>' + tEsc(d.momo_number) + '</b>' + (d.momo_name ? ' (' + tEsc(d.momo_name) + ')' : '') + '</p>' : '') + '</div>';
  }
  if (d.whatsapp_number) {
    html += '<a class="btn block" href="https://wa.me/' + tEsc(tWa(d.whatsapp_number)) + '" target="_blank" rel="noopener">' + tIc('chat', 18) + 'Message ' + tEsc(d.shop_name) + ' on WhatsApp</a>';
  }
  return html + '</div>';
}

// Sample order for testing on your own computer: http://localhost:PORT/track.html?mock=1
const SAMPLE = {
  shop_name: 'Nachris Fashion', whatsapp_number: '0244000000', momo_number: '0244000000', momo_name: 'Nachris Fashion',
  first_name: 'Ama', order_no: 42, garment: 'Kaba and slit', due_date: '2026-12-24',
  stages: [
    { name: 'Order received', done: true, current: false, date: '2026-12-18T10:00:00Z' },
    { name: 'Cutting', done: true, current: false, date: '2026-12-19T09:00:00Z' },
    { name: 'Sewing', done: false, current: true, date: '2026-12-21T09:00:00Z' },
    { name: 'Fitting', done: false, current: false, date: null },
    { name: 'Ready to collect', done: false, current: false, date: null },
    { name: 'Collected', done: false, current: false, date: null }
  ],
  message: 'Your fitting is booked for Tuesday afternoon.', message_at: '2026-12-21T12:00:00Z',
  price: 300, paid: 100, balance: 200, payments: [{ amount: 100, method: 'momo', date: '2026-12-18T10:00:00Z' }], cancelled: false
};

export async function loadTracking(token) {
  const LOCAL = ['localhost', '127.0.0.1'].includes(location.hostname);
  if (LOCAL && new URLSearchParams(location.search).has('mock')) return SAMPLE;
  const { createClient } = await import('https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.45.4/+esm');
  const sb = createClient(SUPABASE_URL, SUPABASE_KEY, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data, error } = await sb.rpc('get_order_tracking', { p_token: token });
  if (error) throw error;
  return data;
}
