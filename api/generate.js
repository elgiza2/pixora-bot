// Pixora — POST /api/generate { telegram_id, prompt, style, aspect }
// Used by the Mini App. Same credit rules as the bot: 1 free image, then 1 credit/image.
// Server only confirms the image exists, then returns the Pollinations URL —
// the image itself is served by Pollinations, never downloaded/stored here.

const store = require('../lib/store');
const { generate } = require('../lib/pollinations');

module.exports = async (req, res) => {
  if (req.method !== 'POST') return res.status(405).json({ ok: false, error: 'POST only' });
  const { telegram_id, prompt, style = 'none', aspect = 'square', first_name = '' } = req.body || {};
  if (!telegram_id) return res.status(400).json({ ok: false, error: 'telegram_id required' });
  if (!prompt || !String(prompt).trim()) return res.status(400).json({ ok: false, error: 'prompt required' });

  try {
    const user = await store.ensureUser(telegram_id, first_name);
    let paidWith = null;
    if (!user.free_used) {
      await store.useFreeImage(telegram_id, first_name);
      paidWith = 'free';
    } else if ((user.credits || 0) > 0) {
      await store.spendCredit(telegram_id, first_name);
      paidWith = 'credit';
    } else {
      return res.status(402).json({ ok: false, error: 'no_credits', message: 'Out of credits — buy a pack with Stars (15 ⭐ per image).' });
    }
    try {
      const built = await generate(prompt, { style, aspect });
      await store.logGeneration(telegram_id, built.fullPrompt, style, built.url);
      const after = await store.getUser(telegram_id);
      return res.status(200).json({
        ok: true,
        image_url: built.url,
        prompt: built.fullPrompt,
        seed: built.seed,
        credits_left: after ? after.credits || 0 : 0,
        free_used: true,
        paid_with: paidWith,
      });
    } catch (e) {
      if (paidWith === 'credit') await store.addCredits(telegram_id, 1, first_name);
      if (paidWith === 'free') await store.addCredits(telegram_id, 1, first_name); // free image preserved as 1 credit
      return res.status(502).json({ ok: false, error: 'generation_failed', message: String(e.message || e) });
    }
  } catch (e) {
    console.error('[pixora] /api/generate error:', e);
    return res.status(500).json({ ok: false, error: String(e.message || e) });
  }
};
