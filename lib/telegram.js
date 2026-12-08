// Pixora — tiny Telegram Bot API helper. Raw fetch, no SDK, no dependencies.

const API = 'https://api.telegram.org/bot';

function token() {
  return process.env.BOT_TOKEN || '';
}

async function tg(method, body = {}) {
  const t = token();
  if (!t) throw new Error('BOT_TOKEN is not set');
  const res = await fetch(`${API}${t}/${method}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(20_000),
  });
  const data = await res.json().catch(() => ({}));
  if (!data.ok) throw new Error(`Telegram ${method}: ${data.description || res.status}`);
  return data.result;
}

const sendMessage = (chat_id, text, extra = {}) =>
  tg('sendMessage', { chat_id, text, parse_mode: 'HTML', disable_web_page_preview: true, ...extra });

const sendPhoto = (chat_id, photo, caption, extra = {}) =>
  tg('sendPhoto', { chat_id, photo, caption, parse_mode: 'HTML', ...extra });

const sendChatAction = (chat_id, action = 'upload_photo') =>
  tg('sendChatAction', { chat_id, action }).catch(() => null);

const answerCallback = (callback_query_id, text = '') =>
  tg('answerCallbackQuery', { callback_query_id, text }).catch(() => null);

const answerPreCheckout = (pre_checkout_query_id, ok, error_message) =>
  tg('answerPreCheckoutQuery', { pre_checkout_query_id, ok, ...(ok ? {} : { error_message }) });

// Telegram Stars invoice: currency XTR, provider_token "" (empty), exactly one price.
const sendInvoice = (chat_id, { title, description, payload, stars }) =>
  tg('sendInvoice', {
    chat_id,
    title,
    description,
    payload,
    provider_token: '',
    currency: 'XTR',
    prices: [{ label: title, amount: stars }],
  });

const createInvoiceLink = ({ title, description, payload, stars }) =>
  tg('createInvoiceLink', {
    title,
    description,
    payload,
    provider_token: '',
    currency: 'XTR',
    prices: [{ label: title, amount: stars }],
  });

module.exports = { tg, sendMessage, sendPhoto, sendChatAction, answerCallback, answerPreCheckout, sendInvoice, createInvoiceLink };
