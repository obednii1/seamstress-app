import { SUPABASE_URL, SUPABASE_KEY } from './config.js';

// Mock mode is only for testing on your own computer: http://localhost:PORT/?mock=1
const LOCAL = ['localhost', '127.0.0.1'].includes(location.hostname);
export const isMock = LOCAL && new URLSearchParams(location.search).has('mock');

export async function createApi() {
  return isMock ? mockApi() : realApi();
}

/* ---------------------------------------------------------------
   Real backend: Supabase
---------------------------------------------------------------- */
function friendly(error, fallback) {
  const m = String((error && error.message) || '').toLowerCase();
  if (m.includes('invalid login')) return 'Wrong email or password.';
  if (m.includes('failed to fetch') || m.includes('network')) return 'No internet connection. Please try again.';
  if (m.includes('already have a shop') || m.includes('shop name is too short')) return error.message;
  if (m.includes('signups not allowed')) return 'New accounts are switched off. Ask the shop owner.';
  return fallback || 'Something went wrong. Please try again.';
}

async function realApi() {
  const { createClient } = await import('https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.45.4/+esm');
  const sb = createClient(SUPABASE_URL, SUPABASE_KEY, { auth: { persistSession: true, autoRefreshToken: true } });
  let shopId = null;

  const check = (error, fallback) => {
    if (error) {
      console.error(error);
      throw new Error(friendly(error, fallback));
    }
  };

  return {
    mock: false,
    async init() {
      const { data } = await sb.auth.getSession();
      return data.session ? data.session.user : null;
    },
    onAuth(cb) {
      sb.auth.onAuthStateChange((_evt, session) => cb(session ? session.user : null));
    },
    async signIn(email, password) {
      const { error } = await sb.auth.signInWithPassword({ email, password });
      check(error, 'Could not sign in.');
    },
    async signOut() {
      shopId = null;
      await sb.auth.signOut();
    },
    async getShop() {
      const { data, error } = await sb.from('shop_members').select('shop_id, shops(id, name, whatsapp_number, momo_number, momo_name)').limit(1);
      check(error, 'Could not load your shop.');
      if (!data || !data.length || !data[0].shops) return null;
      shopId = data[0].shops.id;
      const sh = data[0].shops;
      return { id: shopId, name: sh.name, whatsapp_number: sh.whatsapp_number || '', momo_number: sh.momo_number || '', momo_name: sh.momo_name || '' };
    },
    async updateShop(patch) {
      const { error } = await sb.from('shops').update(patch).eq('id', shopId);
      check(error, 'Could not save the shop details.');
      return this.getShop();
    },
    async createShop(name) {
      const { error } = await sb.rpc('create_my_shop', { p_name: name });
      check(error, 'Could not create the shop.');
      return this.getShop();
    },
    async listCustomers() {
      const { data, error } = await sb.from('customers')
        .select('id, name, phone, gender, location, created_at').order('name');
      check(error, 'Could not load customers.');
      return data || [];
    },
    async getCustomer(id) {
      const { data, error } = await sb.from('customers')
        .select('id, name, phone, gender, location, notes, created_at').eq('id', id).maybeSingle();
      check(error, 'Could not load this customer.');
      return data;
    },
    async addCustomer(c) {
      const { data, error } = await sb.from('customers').insert({
        shop_id: shopId, name: c.name, phone: c.phone, gender: c.gender || null, location: c.location || null
      }).select().single();
      check(error, 'Could not save the customer.');
      return data;
    },
    async listStages() {
      const { data, error } = await sb.from('order_stages')
        .select('id, name, position, show_to_customer').order('position');
      check(error, 'Could not load the stages.');
      return data || [];
    },
    async listOrders(customerId) {
      let q = sb.from('orders').select('id, order_no, customer_id, stage_id, garment, due_date, price, cloth_source, cloth_description, cloth_tag, cancelled_at, created_at');
      if (customerId) q = q.eq('customer_id', customerId);
      const { data, error } = await q.order('created_at', { ascending: false });
      check(error, 'Could not load orders.');
      return data || [];
    },
    async listBalances() {
      const { data, error } = await sb.from('order_balances').select('order_id, paid, balance');
      check(error, 'Could not load balances.');
      return data || [];
    },
    async getOrder(id) {
      const { data, error } = await sb.from('orders')
        .select('id, order_no, customer_id, stage_id, garment, style_notes, cloth_source, cloth_description, cloth_tag, cloth_received_at, cloth_amount, price, due_date, customer_message, customer_message_at, cancelled_at, cancel_reason, track_token, created_at')
        .eq('id', id).maybeSingle();
      check(error, 'Could not load this order.');
      return data;
    },
    async addOrder(o) {
      const { data, error } = await sb.from('orders').insert({
        shop_id: shopId, customer_id: o.customer_id, stage_id: o.stage_id, garment: o.garment,
        style_notes: o.style_notes || null, cloth_source: o.cloth_source,
        cloth_description: o.cloth_description || null, cloth_tag: o.cloth_tag || null,
        cloth_received_at: o.cloth_received_at || null, cloth_amount: o.cloth_amount || null,
        price: o.price, due_date: o.due_date || null
      }).select('id').single();
      check(error, 'Could not save the order.');
      return data;
    },
    async updateOrder(id, patch) {
      const { error } = await sb.from('orders').update(patch).eq('id', id);
      check(error, 'Could not update the order.');
    },
    async deleteOrder(id) {
      const { data: ph } = await sb.from('order_photos').select('path').eq('order_id', id);
      const { error } = await sb.from('orders').delete().eq('id', id);
      check(error, 'Could not delete the order.');
      if (ph && ph.length) { try { await sb.storage.from('order-photos').remove(ph.map((r) => r.path)); } catch (e) { /* files can be cleaned up later */ } }
    },
    async exportAll() {
      const pull = async (table, orderBy) => {
        const rows = [];
        for (let from = 0; ; from += 1000) {
          const { data, error } = await sb.from(table).select('*').eq('shop_id', shopId).order(orderBy).range(from, from + 999);
          check(error, 'Could not read ' + table.replace('_', ' ') + ' for the backup.');
          rows.push(...(data || []));
          if (!data || data.length < 1000) break;
        }
        return rows;
      };
      const out = {};
      for (const [k, by] of [['customers', 'created_at'], ['measurement_sets', 'created_at'], ['orders', 'created_at'], ['order_stages', 'position'],
        ['order_events', 'created_at'], ['payments', 'created_at'], ['order_photos', 'created_at'], ['message_templates', 'key']]) out[k] = await pull(k, by);
      const { data: sh, error } = await sb.from('shops').select('id, name, whatsapp_number, momo_number, momo_name').eq('id', shopId).single();
      check(error, 'Could not read the shop for the backup.');
      out.shop = sh;
      return out;
    },
    async exportPhotos(rows) {
      const out = [];
      for (let i = 0; i < rows.length; i += 100) {
        const chunk = rows.slice(i, i + 100);
        const { data, error } = await sb.storage.from('order-photos').createSignedUrls(chunk.map((r) => r.path), 3600);
        check(error, 'Could not reach the photos.');
        const m = {};
        (data || []).forEach((u) => { if (u.signedUrl) m[u.path] = u.signedUrl; });
        chunk.forEach((r) => out.push({ order_id: r.order_id, url: m[r.path] || '' }));
      }
      return out;
    },
    async listPhotos(orderId) {
      const { data, error } = await sb.from('order_photos').select('id, path, created_at').eq('order_id', orderId).order('created_at');
      check(error, 'Could not load the photos.');
      const rows = data || [];
      if (!rows.length) return [];
      const { data: urls, error: e2 } = await sb.storage.from('order-photos').createSignedUrls(rows.map((r) => r.path), 3600);
      check(e2, 'Could not load the photos.');
      const m = {};
      (urls || []).forEach((u) => { if (u.signedUrl) m[u.path] = u.signedUrl; });
      return rows.map((r) => ({ id: r.id, path: r.path, created_at: r.created_at, url: m[r.path] || '' })).filter((x) => x.url);
    },
    async addPhoto(orderId, blob) {
      const pid = crypto.randomUUID(), path = shopId + '/' + orderId + '/' + pid + '.jpg';
      const up = await sb.storage.from('order-photos').upload(path, blob, { contentType: 'image/jpeg', upsert: false });
      check(up.error, 'Could not upload the photo.');
      const { error } = await sb.from('order_photos').insert({ id: pid, shop_id: shopId, order_id: orderId, path, kind: 'cloth' });
      if (error) { try { await sb.storage.from('order-photos').remove([path]); } catch (e) { /* ignore */ } }
      check(error, 'Could not save the photo.');
    },
    async deletePhoto(p) {
      const { error } = await sb.from('order_photos').delete().eq('id', p.id);
      check(error, 'Could not delete the photo.');
      try { await sb.storage.from('order-photos').remove([p.path]); } catch (e) { /* ignore */ }
    },
    async listTemplates() {
      const { data, error } = await sb.from('message_templates').select('key, body');
      check(error, 'Could not load message templates.');
      return data || [];
    },
    async listPayments(orderId) {
      const { data, error } = await sb.from('payments')
        .select('id, amount, method, kind, reference, paid_at').eq('order_id', orderId).order('paid_at');
      check(error, 'Could not load payments.');
      return data || [];
    },
    async addPayment(orderId, p) {
      const { error } = await sb.from('payments').insert({
        shop_id: shopId, order_id: orderId, amount: p.amount, method: p.method, kind: p.kind || 'payment', reference: p.reference || null
      });
      check(error, 'Could not record the payment.');
    },
    async listSets(customerId) {
      const { data, error } = await sb.from('measurement_sets')
        .select('id, kind, unit, values, note, taken_at, created_at').eq('customer_id', customerId)
        .order('taken_at', { ascending: false }).order('created_at', { ascending: false });
      check(error, 'Could not load measurements.');
      return data || [];
    },
    async saveSet(customerId, s) {
      const { data, error } = await sb.from('measurement_sets').insert({
        shop_id: shopId, customer_id: customerId, kind: s.kind, unit: s.unit, values: s.values, note: s.note || null
      }).select().single();
      check(error, 'Could not save the measurements.');
      return data;
    }
  };
}

/* ---------------------------------------------------------------
   Mock backend: in memory, for testing screens without Supabase
---------------------------------------------------------------- */
function mockApi() {
  let user = null, shop = null, n = 0;
  const customers = [], sets = [], orders = [], payments = [], photos = [];
  let stages = [];
  const wait = () => new Promise(r => setTimeout(r, 30));
  const id = () => 'mock-' + (++n);
  return {
    mock: true,
    async init() { return user; },
    onAuth() {},
    async signIn(email, password) {
      await wait();
      if (!email.includes('@') || !password) throw new Error('Wrong email or password.');
      user = { id: 'u1', email };
    },
    async signOut() { user = null; },
    async getShop() { await wait(); return shop; },
    async updateShop(patch) { await wait(); shop = Object.assign({}, shop, patch); return shop; },
    async createShop(name) {
      await wait(); shop = { id: 's1', name };
      stages = ['Order received', 'Measurements confirmed', 'Cutting', 'Sewing', 'Fitting', 'Ready to collect', 'Collected']
        .map((n, i) => ({ id: 'st' + (i + 1), name: n, position: i + 1, show_to_customer: i !== 1 }));
      return shop;
    },
    async listCustomers() {
      await wait();
      return customers.slice().sort((a, b) => a.name.localeCompare(b.name));
    },
    async getCustomer(cid) { await wait(); return customers.find(c => c.id === cid) || null; },
    async addCustomer(c) {
      await wait();
      const row = { id: id(), name: c.name, phone: c.phone, gender: c.gender || null, location: c.location || null, created_at: new Date().toISOString() };
      customers.push(row);
      return row;
    },
    async listStages() { await wait(); return stages.slice(); },
    async listOrders(cid) {
      await wait();
      return orders.filter(o => !cid || o.customer_id === cid).sort((a, b) => b.created_at.localeCompare(a.created_at));
    },
    async listBalances() {
      await wait();
      return orders.map(o => {
        const paid = payments.filter(p => p.order_id === o.id).reduce((t, p) => t + p.amount, 0);
        return { order_id: o.id, paid, balance: o.price - paid };
      });
    },
    async getOrder(oid) { await wait(); return orders.find(o => o.id === oid) || null; },
    async addOrder(o) {
      await wait();
      const row = { id: id(), order_no: orders.reduce((m, x) => Math.max(m, x.order_no || 0), 0) + 1, customer_id: o.customer_id, stage_id: o.stage_id, garment: o.garment, style_notes: o.style_notes || null,
        cloth_description: o.cloth_description || null, cloth_tag: o.cloth_tag || null,
        cloth_source: o.cloth_source, cloth_received_at: o.cloth_received_at || null, cloth_amount: o.cloth_amount || null,
        price: o.price, due_date: o.due_date || null, cancelled_at: null, cancel_reason: null, customer_message: null, customer_message_at: null,
        track_token: 'mocktoken-' + n + '-' + Math.random().toString(36).slice(2), created_at: new Date(Date.now() + orders.length).toISOString() };
      orders.push(row);
      return { id: row.id };
    },
    async updateOrder(oid, patch) { await wait(); Object.assign(orders.find(o => o.id === oid), patch); },
    async deleteOrder(oid) {
      await wait();
      const i = orders.findIndex(o => o.id === oid);
      if (i >= 0) orders.splice(i, 1);
      for (let k = payments.length - 1; k >= 0; k--) if (payments[k].order_id === oid) payments.splice(k, 1);
    },
    async listTemplates() { await wait(); return []; },
    async exportAll() {
      await wait();
      return { shop: Object.assign({}, shop), customers: customers.map((c) => Object.assign({}, c)), measurement_sets: sets.map((x) => Object.assign({}, x)),
        orders: orders.map((o) => Object.assign({}, o)), order_stages: stages.map((x) => Object.assign({}, x)), order_events: [], payments: payments.map((x) => Object.assign({}, x)),
        order_photos: photos.map((p) => ({ id: p.id, order_id: p.order_id, path: p.path, kind: 'cloth' })), message_templates: [] };
    },
    async exportPhotos(rows) { await wait(); return rows.map((r) => ({ order_id: r.order_id, url: (photos.find((p) => p.id === r.id) || {}).url || '' })); },
    async listPhotos(oid) { await wait(); return photos.filter((p) => p.order_id === oid).map((p) => Object.assign({}, p)); },
    async addPhoto(oid, blob) { await wait(); photos.push({ id: id(), order_id: oid, path: 'mock/' + oid, url: URL.createObjectURL(blob), created_at: new Date().toISOString() }); },
    async deletePhoto(p) { await wait(); const i = photos.findIndex((x) => x.id === p.id); if (i >= 0) photos.splice(i, 1); },
    async getTracking(token) {
      await wait();
      const o = orders.find(x => x.track_token === token);
      if (!o) return null;
      const c = customers.find(x => x.id === o.customer_id) || { name: 'Customer' };
      const cur = stages.find(s => s.id === o.stage_id);
      const visible = stages.filter(s => s.show_to_customer);
      const vis = visible.filter(s => s.position <= cur.position).pop();
      const mine = payments.filter(p => p.order_id === o.id);
      const paid = mine.reduce((t, p) => t + p.amount, 0);
      return {
        shop_name: shop.name, whatsapp_number: shop.whatsapp_number || null, momo_number: shop.momo_number || null, momo_name: shop.momo_name || null,
        first_name: c.name.split(' ')[0], order_no: o.order_no, garment: o.garment, due_date: o.due_date,
        stages: visible.map(s => ({ name: s.name, done: !!vis && s.position < vis.position, current: !!vis && s.id === vis.id, date: null })),
        message: o.customer_message || null, message_at: o.customer_message_at || null,
        price: o.price, paid, balance: o.price - paid,
        payments: mine.map(p => ({ amount: p.amount, method: p.method, date: p.paid_at })), cancelled: !!o.cancelled_at
      };
    },
    async listPayments(oid) { await wait(); return payments.filter(p => p.order_id === oid); },
    async addPayment(oid, p) {
      await wait();
      payments.push({ id: id(), order_id: oid, amount: p.amount, method: p.method, kind: p.kind || 'payment', reference: p.reference || null, paid_at: new Date().toISOString() });
    },
    async listSets(cid) {
      await wait();
      return sets.filter(s => s.customer_id === cid).sort((a, b) => b.created_at.localeCompare(a.created_at));
    },
    async saveSet(cid, s) {
      await wait();
      const now = new Date();
      const row = { id: id(), customer_id: cid, kind: s.kind, unit: s.unit, values: s.values, note: s.note || null,
        taken_at: now.toISOString().slice(0, 10), created_at: new Date(now.getTime() + sets.length).toISOString() };
      sets.push(row);
      return row;
    }
  };
}
