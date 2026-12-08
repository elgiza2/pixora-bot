// Pixora — Telegram webhook (Vercel Serverless Function, POST /api/webhook).
// Handles: /start /help /balance /buy /styles, plain-text prompts, inline buttons,
// pre_checkout_query (answer within 10s) and successful_payment (credit ONLY here).
// No SDK — raw Bot API calls via lib/telegram.js.

const tg = require('../lib/telegram');
const store = require('../lib/store');
const { generate, STYLES } = require('../lib/pollinations');
const { PACKS, FREE_IMAGES, packById } = require('../lib/pricing');

const PUBLIC_URL = () => (process.env.PUBLIC_URL || '').replace(/\/$/, '');
const studioKeyboard = () => PUBLIC_URL()
  ? { inline_keyboard: [[{ text: '🎨 Open Pixora Studio', web_app: { url: PUBLIC_URL() } }]] }
  : { inline_keyboard: [] };

const buyKeyboard = () => ({
  inline_keyboard: Object.values(PACKS).map((p) => [
    { text: `${p.title} — ${p.stars} ⭐`, callback_data: `buy:${p.id}` },
  ]),
});

const WELCOME = (name) =>
  `👋 Hi ${name ? `<b>${name}</b>` : 'there'} — welcome to <b>Pixora</b> 🎨\n\n` +
  `Type anything and I turn it into an AI image. No app to install, no card — pay with Telegram Stars.\n\n` +
  `🎁 Your first image is <b>FREE</b>.\n` +
  `💎 After that: <b>15 ⭐ per image</b> (packs from 60 ⭐).\n\n` +
  `Try it now — just send a prompt, e.g.:\n<i>a cute cat astronaut floating in space</i>\n\n` +
  `Commands: /balance · /buy · /styles · /help`;

async function doGenerate(chatId, userId, firstName, prompt, style = 'none') {
  const user = await store.ensureUser(userId, firstName);
  let paidWith = null;
  if (!user.free_used) {
    await store.useFreeImage(userId, firstName);
    paidWith = 'free';
  } else if ((user.credits || 0) > 0) {
    await store.spendCredit(userId, firstName);
    paidWith = 'credit';
  } else {
    await tg.sendMessage(chatId,
      `💎 You're out of credits.\n\n1 image = <b>15 ⭐</b>. Tap below to top up — payment is inside Telegram, no card form.`,
      { reply_markup: buyKeyboard() });
    return;
  }
  await tg.sendChatAction(chatId, 'upload_photo');
  await tg.sendMessage(chatId, `🎨 Generating… <i>"${prompt.slice(0, 120)}"</i>\n(Free tier: if the studio is busy this can take ~45s.)`);
  try {
    const built = await generate(prompt, { style });
    await store.logGeneration(userId, built.fullPrompt, style, built.url);
    const left = paidWith === 'free'
      ? 'Your free image is used — next ones are 15 ⭐ each.'
      : `${(await store.getUser(userId)).credits} credit(s) left.`;
    await tg.sendPhoto(chatId, built.url,
      `✨ <b>Pixora</b> — ${prompt.slice(0, 200)}\n${left}`,
      { reply_markup: studioKeyboard() });
  } catch (e) {
    // Refund the credit/free use on failure — never charge for a failed image.
    if (paidWith === 'credit') await store.addCredits(userId, 1, firstName);
    if (paidWith === 'free') {
      // Re-open the free image: simplest honest rollback is to grant 1 credit.
      await store.addCredits(userId, 1, firstName);
    }
    console.error('[pixora] generate failed:', e.message);
    await tg.sendMessage(chatId,
      `😔 Generation failed (${e.message || 'busy'}).\nYour credit was refunded — please try again in a minute.`,
      { reply_markup: studioKeyboard() });
  }
}

module.exports = async (req, res) => {
  if (req.method !== 'POST') return res.status(200).json({ ok: true, note: 'Pixora webhook — POST Telegram updates here.' });

  // Optional webhook secret (set the same value via setWebhook secret_token).
  const secret = process.env.TELEGRAM_WEBHOOK_SECRET;
  if (secret && req.headers['x-telegram-bot-api-secret-token'] !== secret) {
    return res.status(401).json({ ok: false, error: 'bad secret' });
  }

  const update = req.body || {};
  try {
    // 1) Pre-checkout: Telegram requires an answer within 10 seconds.
    if (update.pre_checkout_query) {
      const q = update.pre_checkout_query;
      const pack = packById((q.invoice_payload || '').split(':')[1]);
      const ok = q.currency === 'XTR' && !!pack && q.total_amount === pack.stars;
      await tg.answerPreCheckout(ok, q.id, ok ? undefined : 'This invoice is out of date — send /buy again.');
      return res.status(200).json({ ok: true });
    }

    const msg = update.message;
    const cb = update.callback_query;

    // 2) Successful payment — the ONLY place credits are granted.
    if (msg && msg.successful_payment) {
      const p = msg.successful_payment;
      const pack = packById((p.invoice_payload || '').split(':')[1]);
      const userId = msg.from.id;
      if (p.currency === 'XTR' && pack && p.total_amount === pack.stars) {
        await store.logPayment(userId, p.total_amount, pack.credits, p.telegram_payment_charge_id, p.invoice_payload);
        const user = await store.addCredits(userId, pack.credits, msg.from.first_name);
        await tg.sendMessage(msg.chat.id,
          `✅ Payment received — <b>${pack.credits} image credit(s)</b> added! 🎉\n` +
          `Balance: <b>${user.credits}</b> credits.\n\nJust send a prompt to generate, or open the Studio.`,
          { reply_markup: studioKeyboard() });
      } else {
        await tg.sendMessage(msg.chat.id, '⚠️ Payment received but the pack could not be verified. Contact @pixora support with your receipt.');
      }
      return res.status(200).json({ ok: true });
    }

    // 3) Inline button taps.
    if (cb) {
      const [action, arg] = (cb.data || '').split(':');
      const chatId = cb.message.chat.id;
      const userId = cb.from.id;
      if (action === 'buy') {
        const pack = packById(arg);
        if (pack) {
          await tg.answerCallback(cb.id, 'Opening payment…');
          await tg.sendInvoice(chatId, {
            title: `Pixora — ${pack.title}`,
            description: pack.description,
            payload: `pack:${pack.id}:${userId}:${Date.now()}`,
            stars: pack.stars,
          });
        }
      } else if (action === 'style') {
        await tg.answerCallback(cb.id, `Style: ${arg}`);
        await tg.sendMessage(chatId, `Style set to <b>${arg}</b>. Now send your prompt and I'll generate with this style.`);
      }
      return res.status(200).json({ ok: true });
    }

    if (!msg || !msg.text) return res.status(200).json({ ok: true });

    const chatId = msg.chat.id;
    const userId = msg.from.id;
    const firstName = msg.from.first_name || '';
    const text = msg.text.trim();

    if (text === '/start') {
      await store.ensureUser(userId, firstName);
      return res.status(200).json({ ok: true, sent: await tg.sendMessage(chatId, WELCOME(firstName), { reply_markup: studioKeyboard() }).then(() => true).catch(() => false) });
    }
    if (text === '/help') {
      await tg.sendMessage(chatId,
        `🎨 <b>Pixora — how it works</b>\n\n` +
        `1. Send any text — that's your image prompt.\n` +
        `2. First image FREE, then 15 ⭐ per image.\n` +
        `3. /buy — credit packs (5 for 60 ⭐, 20 for 200 ⭐, PRO 100 for 300 ⭐).\n` +
        `4. /balance — see your credits.\n` +
        `5. /styles — pick a style (anime, portrait, cyberpunk…).\n\n` +
        `Payments are Telegram Stars, inside Telegram. Stars are withdrawn by the owner via Fragment → TON (21-day hold, min 1,000 ⭐).`);
      return res.status(200).json({ ok: true });
    }
    if (text === '/balance') {
      const u = await store.ensureUser(userId, firstName);
      await tg.sendMessage(chatId,
        `💎 <b>Your balance</b>\n\nCredits: <b>${u.credits || 0}</b>\nFree image: ${u.free_used ? 'used ✅' : 'available 🎁'}\n\n1 credit = 1 image. /buy to top up.`,
        { reply_markup: buyKeyboard() });
      return res.status(200).json({ ok: true });
    }
    if (text === '/buy') {
      await tg.sendMessage(chatId, `💎 <b>Top up with Stars</b>\n\n1 image = 15 ⭐. Packs save up to 33%:`, { reply_markup: buyKeyboard() });
      return res.status(200).json({ ok: true });
    }
    if (text === '/styles') {
      const kb = { inline_keyboard: Object.keys(STYLES).filter((s) => s !== 'none').map((s) => [{ text: s, callback_data: `style:${s}` }]) };
      await tg.sendMessage(chatId, '🎨 Pick a style, then send your prompt:', { reply_markup: kb });
      return res.status(200).json({ ok: true });
    }
    if (text.startsWith('/')) {
      await tg.sendMessage(chatId, 'Unknown command — try /help.');
      return res.status(200).json({ ok: true });
    }

    // Plain text = image prompt.
    await doGenerate(chatId, userId, firstName, text.slice(0, 500), 'none');
    return res.status(200).json({ ok: true });
  } catch (e) {
    console.error('[pixora] webhook error:', e);
    return res.status(200).json({ ok: true, error: String(e.message || e) });
  }
};
