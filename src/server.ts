/**
 * SALON backend — Fastify 5 (ESM, Node 22).
 * Routes:
 *   GET  /health           → liveness for Railway
 *   POST /api/commission   → { prompt } -> { title, artist, year, medium, critique, rating }
 *
 * PORT is never hardcoded — Railway injects it; we bind process.env.PORT.
 */
import Fastify from "fastify";
import cors from "@fastify/cors";
import rateLimit from "@fastify/rate-limit";
import { commission } from "./curator.js";
import { saveCommission, persistenceEnabled } from "./supabase.js";

const app = Fastify({
  logger: { level: process.env.LOG_LEVEL ?? "info" },
  bodyLimit: 64 * 1024,
  trustProxy: true, // Railway sits behind a proxy — needed for correct client IPs (rate limit)
});

/* ── CORS: allow configured origins (www + non-www) + no-origin (curl/S2S) ── */
const allowed = (process.env.ALLOWED_ORIGINS ?? "")
  .split(",")
  .map((s) => s.trim())
  .filter(Boolean);

await app.register(cors, {
  origin(origin, cb) {
    if (!origin) return cb(null, true);                 // curl, health checks, server-to-server
    if (allowed.length === 0) return cb(null, true);    // unconfigured (dev) → allow
    return cb(null, allowed.includes(origin));
  },
  methods: ["GET", "POST", "OPTIONS"],
  maxAge: 86400,
});

/* ── rate limit (per IP) ── */
await app.register(rateLimit, {
  max: Number(process.env.RATE_MAX ?? 30),
  timeWindow: process.env.RATE_WINDOW ?? "1 minute",
});

/* ── health ── */
app.get("/health", async () => ({
  ok: true,
  service: "salon",
  persistence: persistenceEnabled(),
  ts: Date.now(),
}));

/* ── commission ── */
app.post(
  "/api/commission",
  {
    schema: {
      body: {
        type: "object",
        required: ["prompt"],
        additionalProperties: false,
        properties: {
          prompt: { type: "string", minLength: 1, maxLength: 400 },
        },
      },
    },
  },
  async (req) => {
    const { prompt } = req.body as { prompt: string };
    const placard = await commission(prompt);
    // fire-and-forget: never let persistence block or fail the response
    saveCommission(prompt, placard).catch((err) =>
      app.log.warn({ err }, "supabase save failed")
    );
    return placard;
  }
);

/* ── boot ── */
const port = Number(process.env.PORT ?? 8080);
try {
  await app.listen({ port, host: "0.0.0.0" });
  app.log.info(`SALON backend listening on :${port}`);
} catch (err) {
  app.log.error(err);
  process.exit(1);
}
