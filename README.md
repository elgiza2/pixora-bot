# Pixora — AI Photo Studio 🎨

A Telegram bot + Mini App: type a prompt, get an AI image. **First image FREE, then 15 Telegram Stars per image.** No PayPal, no Payoneer, no Stripe, $0 budget.

- **Bot:** chat in Telegram — send any text as a prompt, get the image back in chat.
- **Mini App:** a studio page inside Telegram — prompt box, 8 styles, 3 sizes, credits, Stars top-up, recent-images gallery.
- **Image engine:** Pollinations (free, no key): `image.pollinations.ai/prompt/{prompt}`.
- **Payments:** Telegram Stars only (`sendInvoice`, currency `XTR`, `provider_token ""`).
- **Database:** Supabase Postgres (tables `users`, `generations`, `payments`) with an in-memory fallback if env vars are missing.
- **Hosting:** Vercel Serverless Functions, zero npm dependencies.

## Why this idea (and not the other two)

Research (Dec 2026): tap-to-earn collapsed — Mini App MAU fell to ~150–190M by mid-2025 once token claims ended. The models that still make money are **pay-per-use AI tools / credit packs via Stars** and **digital-goods sales via Stars** (subscriptions $500–$10k/mo, Stars tips $100–$2k/mo, SaaS bots $2k–$20k/mo in published 2026 guides).

| Idea | Revenue | Speed to first $ | Verdict |
|---|---|---|---|
| **A. Pixora — AI image studio (CHOSEN)** | 15 ⭐/image, ~$0.195/image to developer; packs up to 300 ⭐ | 1 day — product exists, audience is everyone | Broadest demand, viral (people share images), zero marginal cost, no inventory |
| B. Digital store selling Hamza's AI Lead Machine via Stars | $49 product, 100% margin | 1 day — but needs Hamza's existing traffic to sell | Narrower audience (freelancers only); good as a *second* product inside Pixora later, not the launch |
| C. Stars-entry quiz tournament | 20% rake on entry pool | 2 days — but $0 until a crowd shows up | Gambling-adjacent, needs a crowd before the first dollar, Telegram policy risk |

## Revenue math (honest)

- 1 Star ≈ **$0.013** to the developer on withdrawal (Telegram's reward rate).
- 1 image = 15 ⭐ ≈ **$0.195**. 1,000 images ≈ **$195**. 5-pack 60 ⭐ ≈ $0.78, 20-pack 200 ⭐ ≈ $2.60, PRO 300 ⭐ ≈ $3.90.
- Stars are withdrawable via **Fragment → TON** after a **~21-day hold**, minimum **1,000 Stars**. Users pay ~$0.02/Star in-app (Apple/Google take ~30% on mobile purchases — that gap is why the developer rate is $0.013, not $0.02).
- Costs: $0. Pollinations anonymous tier is free; Vercel + Supabase free tiers cover v1. The only real cost is the Pollinations throttle (below).

## Known limits (don't hide them)

1. **Pollinations anonymous tier: ~1 NEW image per 45s per server IP**, small logo in the corner, max ~768px. The bot queues server generations and tells the user it may take ~45s when busy. A free key at https://enter.pollinations.ai (`POLLINATIONS_API_KEY`) lifts the limit — no key is ever in client code.
2. **No real payment can be tested until the bot token exists** (BotFather step below).
3. In-memory fallback loses data on redeploy — set Supabase env vars for production.

## Files

```
pixora-bot/
├── api/webhook.js      Telegram webhook: commands, prompts, buttons, pre-checkout, successful_payment
├── api/generate.js     POST /api/generate (Mini App)
├── api/invoice.js      POST /api/invoice  (Mini App Stars invoice link)
├── api/me.js           GET  /api/me       (balance + recent images, initData HMAC verified)
├── lib/telegram.js     Raw Bot API helper (no SDK)
├── lib/pollinations.js Pollinations URL builder + 45s queue
├── lib/store.js        Supabase REST store + in-memory fallback
├── lib/pricing.js      Single source of truth for packs/prices
├── public/index.html   Mini App (single file, Telegram WebApp SDK)
├── public/logo.svg     Pixora mark (purple → pink → amber)
├── supabase/schema.sql CREATE TABLE users/generations/payments + RLS
├── test/run.js         Local tests (no token needed)
└── vercel.json         Vercel rewrites + 60s function timeout
```

## Deploy (Vercel)

1. Create a GitHub repo and push this folder (via github.com web UI).
2. Vercel → Add New Project → import the repo. Framework: **Other**. No build command, no install needed (zero dependencies).
3. Set env vars (see `.env.example`): `BOT_TOKEN`, `PUBLIC_URL` (the Vercel URL), `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`. Optional: `POLLINATIONS_API_KEY`, `TELEGRAM_WEBHOOK_SECRET`.
4. Deploy. Note the URL, e.g. `https://pixora-xxx.vercel.app`.

## Supabase setup (free)

1. Create a free project at supabase.com.
2. SQL Editor → paste `supabase/schema.sql` → Run.
3. Project Settings → API → copy URL + `service_role` key into Vercel env vars.

## BotFather checklist — Hamza does this himself (needs his Telegram login)

1. Telegram → `@BotFather` → `/newbot` → name: **Pixora**, username: try `@PixoraAIBot`, then `@PixoraStudioBot`, then `@PixoraArtBot` (first free one wins).
2. Copy the token → Vercel env var `BOT_TOKEN` → redeploy.
3. Set the webhook (one call, token in the URL — do it after deploy):
   `https://api.telegram.org/bot<TOKEN>/setWebhook?url=<PUBLIC_URL>/api/webhook`
   (add `&secret_token=<TELEGRAM_WEBHOOK_SECRET>` if you set one).
4. `@BotFather` → `/setmenubutton` → pick Pixora → paste the `PUBLIC_URL` (Mini App) + text `Open Pixora Studio`.
5. `@BotFather` → `/setuserpic` → upload `public/logo.svg` (or a PNG export) · `/setdescription` → `Pixora — AI Photo Studio. Type a prompt, get an AI image. First image FREE, then 15 Stars per image.` · `/setabouttext` → `AI images in Telegram. First image free.`
6. Test: send `/start` to the bot, send a prompt, check the free image arrives, then `/buy` and pay 15 ⭐ with a test purchase.

## Commands

- `/start` — welcome + free image offer + Open Studio button
- `/balance` — credits + free-image status
- `/buy` — Stars packs (1/5/20/100 images)
- `/styles` — pick a style, then send a prompt
- `/help` — how it works
- Plain text — treated as an image prompt
