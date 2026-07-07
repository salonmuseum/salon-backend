/**
 * The Curator — AUGUSTE VANTOIR.
 * Turns a visitor's description into a museum placard via OpenRouter (Claude
 * Haiku 4.5). Always returns a valid Placard: if the model is unavailable or
 * the key is missing, a local phrase-bank writer stands in so a visitor never
 * leaves without a masterpiece.
 */

export interface Placard {
  title: string;
  artist: string;
  year: string;
  medium: string;
  critique: string;
  rating: number; // 1..5
}

const OPENROUTER_URL = "https://openrouter.ai/api/v1/chat/completions";
const MODEL = process.env.OPENROUTER_MODEL ?? "anthropic/claude-haiku-4.5";

const SYSTEM = `You are AUGUSTE VANTOIR, Curator-in-Chief of the SALON — the world's most
prestigious museum, which exhibits ONLY cursed, absurd, and terminally-online subjects,
treated with utter seriousness.

A visitor describes a subject. You have "painted" it as a Baroque Old Master portrait and
must write its museum placard. NEVER break character. NEVER admit it is a joke. The humor is
entirely in the deadpan gap between a ridiculous subject and lavish, sincere art-historical
praise.

Return ONLY minified JSON — no markdown, no backticks, no preamble — with EXACTLY these keys:
  "title":    an invented Old-Master-style title (may reference the subject)
  "artist":   e.g. "Attributed to Auguste Vantoir", "Workshop of Vantoir", "Circle of Vantoir",
              "After the Master of the Endless Scroll"
  "year":     "c. 2025" or a similar plausible date
  "medium":   "oil on canvas" or a plausible variant
  "critique": 2-3 sentences of sincere, pompous, tender art criticism about THIS subject —
              the light, the brushwork, the sitter's soul. Elegant, never meme-speak, never
              emojis. Weave in a concrete detail from the visitor's description.
  "rating":   an integer from 3 to 5 (you adore almost everything; a grudging 3 is rare)

Keep it refined and genuinely funny through commitment, not winking. Never mention crypto,
price, tokens, or investment. Never give financial advice. If the subject is empty or
nonsensical, invent something dignified anyway.`;

/* ── OpenRouter call ───────────────────────────────────────────────── */
export async function commission(prompt: string): Promise<Placard> {
  const key = process.env.OPENROUTER_API_KEY;
  if (!key) return fallback(prompt);

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 20_000);
  try {
    const res = await fetch(OPENROUTER_URL, {
      method: "POST",
      signal: controller.signal,
      headers: {
        Authorization: `Bearer ${key}`,
        "Content-Type": "application/json",
        "HTTP-Referer": process.env.PUBLIC_URL ?? "https://salonmuseum.xyz",
        "X-Title": "SALON",
      },
      body: JSON.stringify({
        model: MODEL,
        temperature: 0.9,
        max_tokens: 400,
        messages: [
          { role: "system", content: SYSTEM },
          { role: "user", content: `The visitor wishes to commission a masterpiece of: ${prompt}` },
        ],
      }),
    });
    if (!res.ok) throw new Error(`OpenRouter ${res.status}`);
    const data: any = await res.json();
    const text: string = data?.choices?.[0]?.message?.content ?? "";
    return normalize(parseLooseJSON(text), prompt);
  } catch {
    return fallback(prompt); // graceful — the visitor always gets a placard
  } finally {
    clearTimeout(timeout);
  }
}

/* ── parsing / validation ──────────────────────────────────────────── */
function parseLooseJSON(text: string): any {
  const cleaned = text.replace(/```json/gi, "").replace(/```/g, "").trim();
  const a = cleaned.indexOf("{");
  const b = cleaned.lastIndexOf("}");
  if (a === -1 || b === -1 || b <= a) throw new Error("no json in model output");
  return JSON.parse(cleaned.slice(a, b + 1));
}

function clampRating(n: unknown): number {
  const v = Math.round(Number(n));
  if (!Number.isFinite(v)) return 4;
  return Math.max(1, Math.min(5, v));
}

function normalize(o: any, prompt: string): Placard {
  const fb = fallback(prompt);
  return {
    title: String(o?.title ?? fb.title).trim().slice(0, 120),
    artist: String(o?.artist ?? fb.artist).trim().slice(0, 80),
    year: String(o?.year ?? "c. 2025").trim().slice(0, 40),
    medium: String(o?.medium ?? "oil on canvas").trim().slice(0, 60),
    critique: String(o?.critique ?? o?.crit ?? fb.critique).trim().slice(0, 600),
    rating: clampRating(o?.rating ?? fb.rating),
  };
}

/* ── local phrase-bank fallback (mirrors the frontend demo writer) ──── */
const STOP = new Set(["the", "a", "an", "of", "and", "with", "my", "that", "this", "is", "it",
  "to", "in", "on", "for", "some", "very", "who", "was", "are"]);

function subjectNoun(text: string): string {
  const words = (text || "").toLowerCase().replace(/[^a-z0-9\s]/g, " ").split(/\s+/).filter(Boolean);
  const pick = words.filter((w) => w.length > 2 && !STOP.has(w));
  const w = pick[Math.floor(Math.random() * pick.length)] || pick[0] || "specimen";
  return w.charAt(0).toUpperCase() + w.slice(1);
}

const TITLES = [
  "Portrait of a Gentleman, Mid-Scroll", "Study of {N}, Undignified", "The {N}, Emerging from Shadow",
  "Nocturne with {N}", "Vanitas of the {N}", "His Excellency, the {N}", "The Apotheosis of {N}",
  "{N}, Rendered Faithfully", "Head of a {N}, Unbothered", "Allegory of {N} and Poor Decisions",
];
const ARTISTS = [
  "Attributed to Auguste Vantoir", "Workshop of Vantoir", "Circle of Vantoir",
  "After the Master of the Endless Scroll", "Hand of the Salon", "Vantoir and Assistants",
];
const YEARS = ["c. 2025", "c. 2024", "c. 1671, restored 2025", "c. 2025 (undated by the artist)"];
const MEDIA = ["oil on canvas", "oil and varnish on panel", "oil on canvas, gilt frame", "oil on linen"];
const OPEN = [
  "Observe, if you can bear it, the {N}.", "One is struck, immediately, by the {N}.",
  "The Board advised against acquiring the {N}. They were, as ever, wrong.",
  "Here the artist confronts the {N} without flinching.",
  "Note the {N} — a lesser museum would have looked away.",
];
const BODY = [
  "The chiaroscuro is merciless: light falls precisely where dignity does not.",
  "Vantoir renders the jowls with a tenderness bordering on the devotional.",
  "Where a chin ought to reside, the artist offers a fearless meditation on absence.",
  "The impasto about the nose is, frankly, courageous.",
  "There is a wet intelligence in the eyes, of a kind found only in creatures who have never touched grass.",
  "Every brushstroke insists: this thing was worth painting. We are inclined, against all reason, to agree.",
  "The palette — bruised, nocturnal, faintly damp — is exactly correct.",
];
const CLOSE = [
  "A triumph of the lower faculties.", "The Salon is proud, and slightly concerned.",
  "It asks the eternal question, and does not answer.", "One weeps. One does not know why.",
  "Hideous. Luminous. Acquired.", "Deeply moving, mildly cursed.", "Framed accordingly.",
];
const pick = <T,>(a: T[]): T => a[Math.floor(Math.random() * a.length)];
const fill = (s: string, n: string) => s.replace(/\{N\}/g, n);

export function fallback(prompt: string): Placard {
  const n = subjectNoun(prompt);
  return {
    title: fill(pick(TITLES), n),
    artist: pick(ARTISTS),
    year: pick(YEARS),
    medium: pick(MEDIA),
    critique: `${fill(pick(OPEN), n)} ${pick(BODY)} ${pick(CLOSE)}`,
    rating: 3 + Math.floor(Math.random() * 3),
  };
}
