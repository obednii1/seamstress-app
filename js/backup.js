// Builds the backup file: spreadsheets (CSV) for reading, plus one JSON file with everything.
// No libraries: the zip is written by hand (files stored without compression).

const BK_TABLE = (() => {
  const t = [];
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();

function bkCrc(buf) {
  let c = 0xFFFFFFFF;
  for (let i = 0; i < buf.length; i++) c = BK_TABLE[(c ^ buf[i]) & 0xFF] ^ (c >>> 8);
  return (c ^ 0xFFFFFFFF) >>> 0;
}

export function makeZip(files) {
  const enc = new TextEncoder(), parts = [], central = [];
  let offset = 0;
  const d = new Date();
  const dosTime = (d.getHours() << 11) | (d.getMinutes() << 5) | (d.getSeconds() >> 1);
  const dosDate = ((d.getFullYear() - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate();
  for (const f of files) {
    const name = enc.encode(f.name), crc = bkCrc(f.data), size = f.data.length;
    const h = new DataView(new ArrayBuffer(30));
    h.setUint32(0, 0x04034b50, true); h.setUint16(4, 20, true); h.setUint16(6, 0x0800, true); h.setUint16(8, 0, true);
    h.setUint16(10, dosTime, true); h.setUint16(12, dosDate, true); h.setUint32(14, crc, true);
    h.setUint32(18, size, true); h.setUint32(22, size, true); h.setUint16(26, name.length, true); h.setUint16(28, 0, true);
    parts.push(new Uint8Array(h.buffer), name, f.data);
    const c = new DataView(new ArrayBuffer(46));
    c.setUint32(0, 0x02014b50, true); c.setUint16(4, 20, true); c.setUint16(6, 20, true); c.setUint16(8, 0x0800, true); c.setUint16(10, 0, true);
    c.setUint16(12, dosTime, true); c.setUint16(14, dosDate, true); c.setUint32(16, crc, true);
    c.setUint32(20, size, true); c.setUint32(24, size, true); c.setUint16(28, name.length, true);
    c.setUint32(42, offset, true);
    central.push(new Uint8Array(c.buffer), name);
    offset += 30 + name.length + size;
  }
  const cdSize = central.reduce((n, p) => n + p.length, 0);
  const e = new DataView(new ArrayBuffer(22));
  e.setUint32(0, 0x06054b50, true); e.setUint16(8, files.length, true); e.setUint16(10, files.length, true);
  e.setUint32(12, cdSize, true); e.setUint32(16, offset, true);
  return new Blob([...parts, ...central, new Uint8Array(e.buffer)], { type: 'application/zip' });
}

function bkCell(v) {
  if (v === null || v === undefined) return '';
  let s = String(v);
  // text that starts like a formula is made harmless before it reaches a spreadsheet
  if (/^[=+\-@\t\r]/.test(s) && !/^="\d+"$/.test(s) && typeof v !== 'number') s = "'" + s;
  return /[",\r\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
}

export function toCsv(rows) {
  // the leading mark makes Excel read names and the GH₵ sign correctly
  return '\ufeff' + rows.map((r) => r.map(bkCell).join(',')).join('\r\n') + '\r\n';
}

const bkPhone = (p) => (p ? '="' + String(p).replace(/[^\d+]/g, '') + '"' : '');
const bkDay = (iso) => (iso ? String(iso).slice(0, 10) : '');
const bkNo = (o) => (o && o.order_no ? '#' + String(o.order_no).padStart(4, '0') : '');
const bkNum = (n) => Math.round(Number(n || 0) * 100) / 100;

export function buildBackupFiles(data, when) {
  const enc = new TextEncoder(), day = bkDay(when.toISOString());
  const cust = {}, stage = {}, ord = {}, paid = {};
  (data.customers || []).forEach((c) => { cust[c.id] = c; });
  (data.order_stages || []).forEach((s) => { stage[s.id] = s; });
  (data.orders || []).forEach((o) => { ord[o.id] = o; });
  (data.payments || []).forEach((p) => { paid[p.order_id] = (paid[p.order_id] || 0) + Number(p.amount || 0); });

  const customers = [['Name', 'Phone', 'Gender', 'Location', 'Notes', 'Added on']].concat(
    (data.customers || []).slice().sort((a, b) => a.name.localeCompare(b.name))
      .map((c) => [c.name, bkPhone(c.phone), c.gender || '', c.location || '', c.notes || '', bkDay(c.created_at)]));

  const orders = [['Order no', 'Customer', 'Phone', 'Garment', 'Stage', 'Due date', 'Price (GHC)', 'Paid (GHC)', 'Balance (GHC)',
    'Cloth from', 'Cloth description', 'Cloth tag', 'Style notes', 'Status', 'Cancel reason', 'Ordered on']].concat(
    (data.orders || []).slice().sort((a, b) => (a.order_no || 0) - (b.order_no || 0)).map((o) => {
      const c = cust[o.customer_id] || {}, st = stage[o.stage_id], p = paid[o.id] || 0;
      return [bkNo(o), c.name || '', bkPhone(c.phone), o.garment, st ? st.name : '', bkDay(o.due_date), bkNum(o.price), bkNum(p), bkNum(Number(o.price || 0) - p),
        o.cloth_source === 'shop' ? 'Shop' : 'Customer', o.cloth_description || '', o.cloth_tag || '', o.style_notes || '',
        o.cancelled_at ? 'Cancelled' : 'Active', o.cancel_reason || '', bkDay(o.created_at)];
    }));

  const payments = [['Date', 'Order no', 'Customer', 'Amount (GHC)', 'Method', 'Type', 'Reference']].concat(
    (data.payments || []).slice().sort((a, b) => String(a.paid_at).localeCompare(String(b.paid_at))).map((p) => {
      const o = ord[p.order_id] || {}, c = cust[o.customer_id] || {};
      return [bkDay(p.paid_at), bkNo(o), c.name || '', bkNum(p.amount), p.method, p.kind, p.reference || ''];
    }));

  const measures = [['Customer', 'Phone', 'Date taken', 'Garment type', 'Unit', 'Measurement', 'Value', 'Note']];
  (data.measurement_sets || []).slice().sort((a, b) => String(a.taken_at).localeCompare(String(b.taken_at))).forEach((m) => {
    const c = cust[m.customer_id] || {};
    Object.keys(m.values || {}).forEach((k) => measures.push([c.name || '', bkPhone(c.phone), bkDay(m.taken_at), m.kind, m.unit, k, m.values[k], m.note || '']));
  });

  const shopName = (data.shop && data.shop.name) || 'the shop';
  const readme = [
    'Backup of ' + shopName + ', made on ' + day + '.',
    '',
    'customers.csv, orders.csv, payments.csv and measurements.csv open in Excel or Google Sheets.',
    'backup-data.json holds everything in full, so the data can be restored if it is ever lost. Keep it as it is.',
    (data.withPhotos ? 'The photos folder holds the cloth pictures, in one folder per order number.' : 'Cloth photos are not included in this backup.'),
    '',
    'This file contains customer names, phone numbers and measurements.',
    'Keep it somewhere only you can open. Do not share it in chat groups or send it by email.',
    ''
  ].join('\r\n');

  const json = JSON.stringify({
    app: 'nachris-shop-manager', exported_at: when.toISOString(), shop: data.shop || null,
    customers: data.customers, measurement_sets: data.measurement_sets, orders: data.orders, order_stages: data.order_stages,
    order_events: data.order_events, payments: data.payments, order_photos: data.order_photos, message_templates: data.message_templates
  }, null, 1);

  const f = (name, text) => ({ name, data: enc.encode(text) });
  return [f('README.txt', readme), f('customers.csv', toCsv(customers)), f('orders.csv', toCsv(orders)),
    f('payments.csv', toCsv(payments)), f('measurements.csv', toCsv(measures)), f('backup-data.json', json)];
}
