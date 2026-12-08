// Pixora — Pollinations image engine (free, no key required).
// Legacy endpoint: GET https://image.pollinations.ai/prompt/{prompt}?width&height&model&seed
// Anonymous tier: ~1 NEW image per 45s per IP, small logo in the corner, max ~768px.
// A free key from https://enter.pollinations.ai (POLLINATIONS_API_KEY) lifts the throttle.
// Never embed any key in client code — this module runs server-side only.

const BASE = 'https://image.pollinations.ai/prompt/';
const MIN_GAP_MS = 45_000; // anonymous per-IP throttle between NEW generations

const STYLES = {
  none: '',
  anime: 'anime style, vibrant, detailed anime illustration, ',
  portrait: 'professional portrait photography, soft studio light, sharp focus, ',
  cyberpunk: 'cyberpunk style, neon lights, futuristic city, high detail, ',
  watercolor: 'watercolor painting style, soft brush strokes, artistic, ',
  pixar: '3D Pixar style render, cute, soft lighting, high quality, ',
  logo: 'minimal logo design, clean vector style, centered, plain background, ',
  fantasy: 'epic fantasy art, magical atmosphere, cinematic lighting, ',
  product: 'professional product photography, clean background, studio lighting, ',
};

const ASPECTS = {
  square: { width: 768, height: 768 },
  portrait: { width: 576, height: 768 },
  landscape: { width: 768, height: 576 },
};

function buildPrompt(prompt, style) {
  const prefix = STYLES[style] || '';
  return `${prefix}${String(prompt || '').trim()}`.trim();
}

function buildUrl(prompt, { style = 'none', aspect = 'square', seed } = {}) {
  const full = buildPrompt(prompt, style);
  const size = ASPECTS[aspect] || ASPECTS.square;
  const s = seed ?? Math.floor(Math.random() * 1_000_000);
  const url = new URL(BASE + encodeURIComponent(full));
  url.searchParams.set('width', String(size.width));
  url.searchParams.set('height', String(size.height));
  url.searchParams.set('model', 'flux');
  url.searchParams.set('seed', String(s));
  return { url: url.toString(), fullPrompt: full, seed: s, ...size };
}

// --- Server-side queue: at most one NEW generation per 45s (anonymous IP limit).
// Cached prompt+seed URLs are free — Pollinations caches them, so repeats skip the queue.
let lastNewAt = 0;
const seen = new Set();
let queue = Promise.resolve();

function generate(prompt, opts = {}) {
  const built = buildUrl(prompt, opts);
  const cached = seen.has(built.url);
  const job = queue.then(async () => {
    if (!cached) {
      const wait = MIN_GAP_MS - (Date.now() - lastNewAt);
      if (wait > 0) await new Promise((r) => setTimeout(r, wait));
      lastNewAt = Date.now();
    }
    // Confirm the image exists (HEAD first, fall back to a ranged GET).
    const headers = {};
    if (process.env.POLLINATIONS_API_KEY) {
      headers.Authorization = `Bearer ${process.env.POLLINATIONS_API_KEY}`;
    }
    let res;
    try {
      res = await fetch(built.url, { method: 'HEAD', headers, signal: AbortSignal.timeout(30_000) });
    } catch {
      res = null;
    }
    if (!res || !res.ok) {
      // Some edges reject HEAD — retry with a ranged GET.
      res = await fetch(built.url, { headers: { ...headers, Range: 'bytes=0-1023' }, signal: AbortSignal.timeout(60_000) });
    }
    if (!res.ok) {
      const err = new Error(`Pollinations ${res.status} (free tier may be throttled — retry in ~45s)`);
      err.status = res.status;
      throw err;
    }
    seen.add(built.url);
    if (seen.size > 500) seen.clear();
    return built;
  });
  // Keep the chain alive even if this job fails.
  queue = job.catch(() => {});
  return job;
}

module.exports = { STYLES, ASPECTS, buildPrompt, buildUrl, generate, MIN_GAP_MS };
