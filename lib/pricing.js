// Pixora — pricing. One source of truth for bot + Mini App.
// Telegram Stars: developer receives ~$0.013 per Star on withdrawal via Fragment
// (21-day hold, min 1,000 Stars, paid in TON). Prices below are in Stars.
const PACKS = {
  single: { id: 'single', stars: 15, credits: 1, title: '1 Image', description: 'Generate 1 AI image in Pixora Studio.' },
  pack5: { id: 'pack5', stars: 60, credits: 5, title: '5 Images', description: 'Generate 5 AI images — save 20%.' },
  pack20: { id: 'pack20', stars: 200, credits: 20, title: '20 Images', description: 'Generate 20 AI images — save 33%.' },
  pro: { id: 'pro', stars: 300, credits: 100, title: 'PRO — 100 Images', description: 'PRO pack: 100 AI images. One-time, no expiry.' },
};
const FREE_IMAGES = 1;
const PRICE_PER_IMAGE_STARS = 15;
const USD_PER_STAR = 0.013; // Telegram's reward rate to developers

function packById(id) { return PACKS[id] || null; }

module.exports = { PACKS, FREE_IMAGES, PRICE_PER_IMAGE_STARS, USD_PER_STAR, packById };
