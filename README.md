# SALON backend — the Curator ($SALON)

Fastify + TypeScript service that powers the Salon's commission engine. The
Curator (**Auguste Vantoir**) writes the museum placard for any subject via
OpenRouter → Claude Haiku 4.5. The painting itself is drawn client-side by the
frontend; this service is the pompous critique.

- **Runtime:** Node 22 (triple-pinned: `nixpacks.toml` + `.nvmrc` + `package.json` engines)
- **Host:** Railway (Nixpacks). `PORT` is injected by Railway — never hardcoded.
- **AI:** OpenRouter (`anthropic/claude-haiku-4.5`, configurable)
- **Persistence:** optional Supabase (Singapore); service-role key backend-only

---

## Endpoint

### `POST /api/commission`
```jsonc
// request
{ "prompt": "a goblin who has been refreshing the feed since dawn" }

// 200 response
{
  "title":    "The Refreshing (No. 400)",
  "artist":   "After the Master of the Endless Scroll",
  "year":     "c. 2025",
  "medium":   "oil on canvas",
  "critique": "The sitter's pallor is not illness but discipline…",
  "rating":   5
}
```
- `prompt` is required, 1–400 chars (empty/oversized → `400`).
- **Always returns a valid placard.** If OpenRouter is unavailable or no key is
  set, a local phrase-bank writer stands in — a visitor never leaves empty-handed.
- This matches the shape `js/gallery.js` already expects, so wiring is just setting `API_BASE`.

### `GET /health`
```json
{ "ok": true, "service": "salon", "persistence": false, "ts": 1730000000000 }
```

---

## Run locally
```bash
npm install
cp .env.example .env          # then fill OPENROUTER_API_KEY
npm run dev                    # tsx watch, http://localhost:8080
# test:
curl -s localhost:8080/health
curl -s -X POST localhost:8080/api/commission -H "Content-Type: application/json" \
  -d '{"prompt":"a raccoon who learned to trade and regrets it"}'
```
Without `OPENROUTER_API_KEY` it still runs and returns fallback placards.

## Deploy to Railway
1. Push this folder to a repo (or point Railway at it). **New Project → Deploy from repo.**
2. Nixpacks auto-detects the build: `npm install` → `npm run build` → `npm start`.
   The pinned Node 22 comes from `nixpacks.toml`.
3. **Variables** (Railway → your service → Variables):
   - `OPENROUTER_API_KEY` — from https://openrouter.ai/keys
   - `OPENROUTER_MODEL` — `anthropic/claude-haiku-4.5` (or your preferred slug)
   - `ALLOWED_ORIGINS` — `https://salonmuseum.xyz,https://www.salonmuseum.xyz` (**both** www + non-www)
   - `PUBLIC_URL` — `https://salonmuseum.xyz`
   - *(optional)* `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`
   - **Do NOT set `PORT`** — Railway provides it; the server binds `process.env.PORT`.
4. Copy the public URL Railway gives you, e.g. `https://salon-backend-production.up.railway.app`.

## Wire the frontend
In the site's `js/config.js`, set:
```js
API_BASE: "https://salon-backend-production.up.railway.app"
```
Upload `config.js` (its `document.write` loader is cache-busted, so no purge needed).
The Gallery immediately switches from client demo mode to the live Curator, and still
falls back to the local writer if the backend ever hiccups.

---

## Optional: persist commissions (Supabase)

Run this in the Supabase SQL editor:
```sql
create table if not exists commissions (
  id         uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  prompt     text not null,
  title      text,
  artist     text,
  year       text,
  medium     text,
  critique   text,
  rating     int
);
-- keep the table private; the backend uses the service-role key (bypasses RLS).
alter table commissions enable row level security;
```
Set `SUPABASE_URL` + `SUPABASE_SERVICE_ROLE_KEY` and each commission is logged
(fire-and-forget — a DB error never blocks or fails the API response). Leave them
blank to disable. **The service-role key is backend-only; never ship it to the browser.**

You can later use this table for a real "Masterpiece of the Day" or a persistent public gallery.

---

## Env reference

| var | required | purpose |
|---|---|---|
| `PORT` | no (Railway sets it) | bind port; never hardcode |
| `ALLOWED_ORIGINS` | yes (prod) | CORS allowlist, comma-separated, www + non-www |
| `OPENROUTER_API_KEY` | for live AI | the Curator's brain |
| `OPENROUTER_MODEL` | no | default `anthropic/claude-haiku-4.5` |
| `PUBLIC_URL` | no | OpenRouter `HTTP-Referer` / `X-Title` |
| `RATE_MAX` / `RATE_WINDOW` | no | rate limit (default 30 / 1 minute) |
| `SUPABASE_URL` / `SUPABASE_SERVICE_ROLE_KEY` | no | optional persistence |
| `LOG_LEVEL` | no | pino level (default `info`) |

## Playbook checklist
- [x] Node 22 triple-pinned (`nixpacks.toml` + `.nvmrc` + `engines`)
- [x] `PORT` never hardcoded — binds `process.env.PORT`, host `0.0.0.0`
- [x] `ALLOWED_ORIGINS` covers www + non-www
- [x] Supabase **service-role** key backend-only
- [x] Rate limiting on, input validated/capped, `trustProxy` for correct IPs behind Railway
- [x] Always-valid response (AI → graceful fallback)

## Extending to real AI paintings (later)
v1 draws the portrait client-side (free, instant). To generate a real image per
commission, add an image call (HF Inference / Replicate / fal) inside the handler,
upload the result to storage (Supabase Storage / R2), and return its URL alongside
the placard. Keep image costs and rate limits in mind before enabling publicly.

---
*The Curator never mentions price, tokens, or investment, and gives no financial advice — by construction (see the system prompt in `src/curator.ts`).*
