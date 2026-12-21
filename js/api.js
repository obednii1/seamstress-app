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
      const { data, error } = await sb.from('shop_members').select('shop_id, shops(id, name)').limit(1);
      check(error, 'Could not load your shop.');
      if (!data || !data.length || !data[0].shops) return null;
      shopId = data[0].shops.id;
      return { id: shopId, name: data[0].shops.name };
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
  const customers = [], sets = [];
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
    async createShop(name) { await wait(); shop = { id: 's1', name }; return shop; },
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
