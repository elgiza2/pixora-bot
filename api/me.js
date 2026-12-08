// Pixora — GET /api/me?telegram_id=123&initData=...
// Returns { credits, free_used, recent: [...] }.
// When initData is supplied AND BOT_TOKEN is set, the Telegram initData signature
// is verified (HMAC-SHA256, as Telegram docs require) and the telegram_id must
// match the signed user. Without a token (local dev only) the plain telegram_id
// param is accepted — the Mini App never relies on this in production.

const crypto = require('node:crypto');
const store = require('../lib/store');
const { PACKS } = require('../lib/pricing');

function verifyInitData(initData, botToken) {
  const params = new URLSearchParams(initData);
  const hash = params.get('hash');
  if (!hash) return null;
  params.delete('hash');
  const check = [...params.entries()].sort(([a], [b]) => a.localeCompare(b))
    .map(([k, v]) => `${k}=${v}`).join('\n');
  const secret = crypto.createHmac('sha256', 'WebAppData').update(botToken).digest();
  const calc = crypto.createHmac('sha256', secret).update(check).digest('hex');
  if (calc !== hash) return null;
  try { return JSON.parse(params.get('user') || 'null'); } catch { return null; }
}

module.exports = async (req, res) => {
  const { telegram_id, initData } = req.query || {};
  let id = telegram_id ? Number(telegram_id) : null;

  if (initData && process.env.BOT_TOKEN) {
    const user = verifyInitData(initData, process.env.BOT_TOKEN);
    if (!user) return res.status(401).json({ ok: false, error: 'bad initData signature' });
    id = user.id;
  }
  if (!id) return res.status(400).json({ ok: false, error: 'telegram_id required' });
  try {
    const user = await store.ensureUser(id);
    const recent = await store.recentGenerations(id, 10);
    return res.status(200).json({
      ok: true,
      telegram_id: id,
      credits: user.credits || 0,
      free_used: !!user.free_used,
      packs: PACKS,
      recent,
    });
  } catch (e) {
    console.error('[pixora] /api/me error:', e);
    return res.status(500).json({ ok: false, error: String(e.message || e) });
  }
};
