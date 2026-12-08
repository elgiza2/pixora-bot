// Pixora — POST /api/invoice { telegram_id, pack } -> { invoice_link }
// Mini App flow: the app opens the link with Telegram.WebApp.openInvoice(link),
// the user pays Stars in Telegram, and the webhook credits them on successful_payment.

const tg = require('../lib/telegram');
const { packById } = require('../lib/pricing');

module.exports = async (req, res) => {
  if (req.method !== 'POST') return res.status(405).json({ ok: false, error: 'POST only' });
  const { telegram_id, pack } = req.body || {};
  const p = packById(pack);
  if (!telegram_id) return res.status(400).json({ ok: false, error: 'telegram_id required' });
  if (!p) return res.status(400).json({ ok: false, error: 'unknown pack' });
  try {
    const link = await tg.createInvoiceLink({
      title: `Pixora — ${p.title}`,
      description: p.description,
      payload: `pack:${p.id}:${telegram_id}:${Date.now()}`,
      stars: p.stars,
    });
    return res.status(200).json({ ok: true, invoice_link: link, pack: p });
  } catch (e) {
    console.error('[pixora] /api/invoice error:', e);
    return res.status(500).json({ ok: false, error: String(e.message || e) });
  }
};
