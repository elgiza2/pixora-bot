// Pixora — user/credits store. Supabase (PostgREST) first, in-memory fallback.
// If SUPABASE_URL + SUPABASE_SERVICE_ROLE_KEY are set, data persists in Postgres.
// If not, everything works in memory (lost on redeploy/restart) and a warning is logged.
// NEVER put a service key in client code or in the repo — env vars only.

const SUPABASE_URL = process.env.SUPABASE_URL || '';
const SUPABASE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY || '';
const useSupabase = Boolean(SUPABASE_URL && SUPABASE_KEY);
if (!useSupabase) console.warn('[pixora] Supabase not configured — using in-memory store (data lost on restart). Set SUPABASE_URL + SUPABASE_SERVICE_ROLE_KEY.');

// In-memory fallback
const mem = {
  users: new Map(), // telegram_id -> { telegram_id, first_name, credits, free_used, created_at }
  generations: [],
  payments: [],
};

async function sb(table, method, body, query = '') {
  const res = await fetch(`${SUPABASE_URL}/rest/v1/${table}${query}`, {
    method,
    headers: {
      apikey: SUPABASE_KEY,
      Authorization: `Bearer ${SUPABASE_KEY}`,
      'Content-Type': 'application/json',
      Prefer: method === 'POST' ? 'return=representation' : '',
    },
    body: body ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(10_000),
  });
  if (!res.ok) throw new Error(`Supabase ${table} ${method} ${res.status}: ${await res.text().catch(() => '')}`);
  return res.status === 204 ? null : res.json().catch(() => null);
}

async function getUser(telegramId) {
  const id = Number(telegramId);
  if (useSupabase) {
    try {
      const rows = await sb('users', 'GET', null, `?telegram_id=eq.${id}&select=*`);
      if (rows && rows[0]) return rows[0];
    } catch (e) { console.error('[pixora] getUser supabase failed, falling back to memory:', e.message); }
  }
  return mem.users.get(id) || null;
}

async function ensureUser(telegramId, firstName = '') {
  const existing = await getUser(telegramId);
  if (existing) return existing;
  const row = {
    telegram_id: Number(telegramId),
    first_name: String(firstName || '').slice(0, 100),
    credits: 0,
    free_used: false,
    created_at: new Date().toISOString(),
  };
  if (useSupabase) {
    try { await sb('users', 'POST', row); } catch (e) { console.error('[pixora] ensureUser supabase failed:', e.message); }
  }
  mem.users.set(Number(telegramId), { ...row });
  return row;
}

// Atomically-ish credit change: read, mutate, write. (Good enough for v1 volumes.)
async function addCredits(telegramId, delta, firstName = '') {
  const user = await ensureUser(telegramId, firstName);
  const next = { ...user, credits: Math.max(0, (user.credits || 0) + delta) };
  if (useSupabase) {
    try { await sb('users', 'PATCH', { credits: next.credits }, `?telegram_id=eq.${Number(telegramId)}`); }
    catch (e) { console.error('[pixora] addCredits supabase failed:', e.message); }
  }
  mem.users.set(Number(telegramId), next);
  return next;
}

async function useFreeImage(telegramId, firstName = '') {
  const user = await ensureUser(telegramId, firstName);
  if (user.free_used) return null;
  const next = { ...user, free_used: true };
  if (useSupabase) {
    try { await sb('users', 'PATCH', { free_used: true }, `?telegram_id=eq.${Number(telegramId)}`); }
    catch (e) { console.error('[pixora] useFreeImage supabase failed:', e.message); }
  }
  mem.users.set(Number(telegramId), next);
  return next;
}

async function spendCredit(telegramId, firstName = '') {
  const user = await ensureUser(telegramId, firstName);
  if ((user.credits || 0) <= 0) return null;
  return addCredits(telegramId, -1, firstName);
}

async function logGeneration(telegramId, prompt, style, imageUrl) {
  const row = {
    telegram_id: Number(telegramId),
    prompt: String(prompt).slice(0, 500),
    style: String(style || 'none'),
    image_url: String(imageUrl).slice(0, 1000),
    created_at: new Date().toISOString(),
  };
  if (useSupabase) {
    try { await sb('generations', 'POST', row); } catch (e) { console.error('[pixora] logGeneration failed:', e.message); }
  }
  mem.generations.unshift({ id: mem.generations.length + 1, ...row });
  return row;
}

async function logPayment(telegramId, stars, credits, chargeId, payload) {
  const row = {
    telegram_id: Number(telegramId),
    stars: Number(stars),
    credits: Number(credits),
    charge_id: String(chargeId || ''),
    payload: String(payload || '').slice(0, 128),
    created_at: new Date().toISOString(),
  };
  if (useSupabase) {
    try { await sb('payments', 'POST', row); } catch (e) { console.error('[pixora] logPayment failed:', e.message); }
  }
  mem.payments.unshift({ id: mem.payments.length + 1, ...row });
  return row;
}

async function recentGenerations(telegramId, limit = 10) {
  if (useSupabase) {
    try {
      return await sb('generations', 'GET', null, `?telegram_id=eq.${Number(telegramId)}&order=created_at.desc&limit=${limit}&select=*`);
    } catch (e) { console.error('[pixora] recentGenerations failed:', e.message); }
  }
  return mem.generations.filter((g) => g.telegram_id === Number(telegramId)).slice(0, limit);
}

module.exports = { useSupabase, getUser, ensureUser, addCredits, useFreeImage, spendCredit, logGeneration, logPayment, recentGenerations };
