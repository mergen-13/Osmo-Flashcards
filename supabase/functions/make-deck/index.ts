/**
 * AI deck maker: turns a PDF, photos of pages, or pasted notes into flashcards,
 * each with three wrong answers for multiple choice.
 *
 * Runs on Supabase Edge Functions, so the Gemini key never reaches the browser.
 * Checks the person is signed in and still has AI decks left this month (see
 * public.ai_quota() in supabase/schema.sql), then logs each deck in public.ai_usage.
 *
 * Secrets (Supabase → Edge Functions → Secrets):
 *   GEMINI_API_KEY   required, from https://aistudio.google.com/apikey
 *   GEMINI_MODEL     optional, defaults to gemini-flash-latest
 */
import { createClient } from 'npm:@supabase/supabase-js@2';

function namedKey(envName: string): string | undefined {
  try {
    const keys = JSON.parse(Deno.env.get(envName) ?? '') as Record<string, string>;
    return keys.default ?? Object.values(keys)[0];
  } catch {
    return undefined;
  }
}

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

const MAX_FILES = 6;
const MAX_FILE_BASE64 = 11_000_000; // ≈ 8 MB file
const MAX_TOTAL_BASE64 = 14_000_000;
const MAX_TEXT = 40_000;
const ALLOWED_TYPES = ['application/pdf', 'image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif'];

interface InFile {
  mimeType: string;
  data: string; // base64, no "data:" prefix
}

interface Body {
  files?: InFile[];
  text?: string;
  count?: number;
  mode?: 'qa' | 'terms';
  language?: string;
  topic?: string;
}

interface OutPicture {
  file?: number; // which attached file (1 = the first)
  page?: number; // page of a PDF (1 = the first)
  box?: number[]; // [top, left, bottom, right], each 0–1000 of the page or photo
}

interface OutCard {
  front: string;
  back: string;
  wrong?: string[];
  picture?: OutPicture;
}

/** A picture the browser should cut out of the learner's own file and put on the card. */
interface CardPicture {
  file: number; // 0-based index into the files that were sent
  page: number; // 1-based PDF page (1 for photos)
  box: [number, number, number, number]; // top, left, bottom, right as fractions 0–1
}

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: { ...CORS, 'Content-Type': 'application/json' } });
}

const LANGUAGE_NAMES: Record<string, string> = {
  en: 'English',
  tr: 'Turkish',
  es: 'Spanish',
  fr: 'French',
  de: 'German',
  ja: 'Japanese',
};

function buildPrompt(body: Body, count: number): string {
  const lang = body.language && LANGUAGE_NAMES[body.language]
    ? `Write every card in ${LANGUAGE_NAMES[body.language]}.`
    : 'Write the cards in the same language as the material.';
  const style = body.mode === 'terms'
    ? 'Each card: "front" is a key term or name, "back" is its short definition or meaning.'
    : 'Each card: "front" is a clear question about one key fact, "back" is the short correct answer.';
  return [
    'You make study flashcards for spaced repetition from the attached material.',
    `Make ${count} cards (fewer only if the material really has less). ${style}`,
    lang,
    'Rules:',
    '- Cover the most important facts, terms, names, dates and ideas. Spread cards over the whole material.',
    '- Use only what the material says. Do not invent facts.',
    '- One fact per card. No duplicates. No questions about page numbers, figures or the document itself.',
    '- "back" must be short: ideally under 10 words, never more than 25.',
    '- "wrong": exactly 3 wrong answers for multiple choice. Same type, length and style as "back", plausible',
    '  for someone who has not studied, but clearly wrong for someone who has. Never a synonym of the right answer,',
    '  never "all of the above" or "none of the above".',
    '- "title": a short name for the deck (max 60 characters).',
    '- "picture" (optional): when the material shows a drawing, photo, diagram, map, symbol or labelled part that',
    '  a card is about, point to it so it can be shown on the card. "file" is the number of the attached file',
    '  (1 = first), "page" is the page number for a PDF (1 for photos), and "box" is [top, left, bottom, right]',
    '  on a 0-1000 scale of that page or photo. Box the picture only, tightly, WITHOUT its caption or label, so the',
    '  picture never shows the answer. For such a card, ask about what is shown ("Who is this?", "What is this',
    '  part called?") and put the name on the back. Leave "picture" out for cards about plain text.',
    body.topic ? `- The learner says this is about: ${body.topic.slice(0, 200)}` : '',
  ]
    .filter(Boolean)
    .join('\n');
}

const RESPONSE_SCHEMA = {
  type: 'OBJECT',
  properties: {
    title: { type: 'STRING' },
    cards: {
      type: 'ARRAY',
      items: {
        type: 'OBJECT',
        properties: {
          front: { type: 'STRING' },
          back: { type: 'STRING' },
          wrong: { type: 'ARRAY', items: { type: 'STRING' } },
          picture: {
            type: 'OBJECT',
            properties: {
              file: { type: 'INTEGER' },
              page: { type: 'INTEGER' },
              box: { type: 'ARRAY', items: { type: 'INTEGER' } },
            },
            required: ['file', 'box'],
          },
        },
        required: ['front', 'back', 'wrong'],
      },
    },
  },
  required: ['title', 'cards'],
};

/** Keeps a picture only if it points at a real file and a sensible area. */
function cleanPicture(p: OutPicture | undefined, fileCount: number): CardPicture | undefined {
  if (!p || !Array.isArray(p.box) || p.box.length !== 4) return undefined;
  const file = Math.round(Number(p.file ?? 1)) - 1;
  if (!(file >= 0 && file < fileCount)) return undefined;
  const [top, left, bottom, right] = p.box.map((n) => Math.min(1, Math.max(0, Number(n) / 1000)));
  if (![top, left, bottom, right].every(Number.isFinite)) return undefined;
  // too small to recognise, or basically the whole page (which would show every label)
  if (bottom - top < 0.03 || right - left < 0.03) return undefined;
  if (bottom - top > 0.97 && right - left > 0.97) return undefined;
  return { file, page: Math.max(1, Math.round(Number(p.page ?? 1)) || 1), box: [top, left, bottom, right] };
}

type CleanCard = { front: string; back: string; choices: string[]; picture?: CardPicture };

function cleanCards(raw: OutCard[], count: number, fileCount: number): CleanCard[] {
  const seen = new Set<string>();
  const out: CleanCard[] = [];
  for (const c of raw ?? []) {
    const front = String(c?.front ?? '').trim().slice(0, 300);
    const back = String(c?.back ?? '').trim().slice(0, 300);
    if (!front || !back) continue;
    const picture = cleanPicture(c.picture, fileCount);
    // "Who is this?" is asked of many pictures, so picture cards are told apart by their answer too
    const key = picture ? `${front.toLowerCase()}|${back.toLowerCase()}` : front.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    const choices = Array.from(
      new Set(
        (Array.isArray(c.wrong) ? c.wrong : [])
          .map((w) => String(w ?? '').trim().slice(0, 300))
          .filter((w) => w && w.toLowerCase() !== back.toLowerCase()),
      ),
    ).slice(0, 3);
    out.push(picture ? { front, back, choices, picture } : { front, back, choices });
    if (out.length >= count) break;
  }
  return out;
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  if (req.method !== 'POST') return json({ error: 'Use POST.' }, 405);

  const url = Deno.env.get('SUPABASE_URL');
  // New projects get named publishable/secret keys as JSON; older ones get the legacy keys.
  const anonKey = namedKey('SUPABASE_PUBLISHABLE_KEYS') ?? Deno.env.get('SUPABASE_ANON_KEY');
  const serviceKey = namedKey('SUPABASE_SECRET_KEYS') ?? Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  const geminiKey = Deno.env.get('GEMINI_API_KEY');
  if (!url || !anonKey || !serviceKey || !geminiKey) {
    return json({ error: 'The AI deck maker is not set up yet.' }, 503);
  }

  // Who is asking, and how many AI decks do they have left?
  const userClient = createClient(url, anonKey, {
    global: { headers: { Authorization: req.headers.get('Authorization') ?? '' } },
  });
  const { data: userData } = await userClient.auth.getUser();
  const user = userData?.user;
  if (!user) return json({ error: 'signin' }, 401);

  const { data: quota, error: quotaError } = await userClient.rpc('ai_quota');
  if (quotaError || !quota) return json({ error: 'Could not check your AI limit.' }, 500);
  if (quota.used >= quota.limit) return json({ error: 'limit', quota }, 429);

  let body: Body;
  try {
    body = await req.json();
  } catch {
    return json({ error: 'Bad request.' }, 400);
  }

  const files = (body.files ?? []).slice(0, MAX_FILES);
  const text = (body.text ?? '').slice(0, MAX_TEXT).trim();
  if (files.length === 0 && text.length < 40) {
    return json({ error: 'Add a PDF, a photo, or at least a few sentences of notes.' }, 400);
  }
  let total = 0;
  for (const f of files) {
    if (!ALLOWED_TYPES.includes(f.mimeType)) return json({ error: 'Only PDFs and photos work.' }, 400);
    if (typeof f.data !== 'string' || f.data.length > MAX_FILE_BASE64) {
      return json({ error: 'That file is too big. Keep each file under 8 MB.' }, 413);
    }
    total += f.data.length;
  }
  if (total > MAX_TOTAL_BASE64) return json({ error: 'Too much at once. Try fewer pages.' }, 413);

  const count = Math.min(60, Math.max(5, Math.round(body.count ?? 20)));
  // Each file is announced by number, so the model can say which one a picture comes from
  const parts: unknown[] = files.flatMap((f, i) => [
    { text: `File ${i + 1}:` },
    { inline_data: { mime_type: f.mimeType, data: f.data } },
  ]);
  if (text) parts.push({ text: `Material:\n${text}` });
  parts.push({ text: buildPrompt(body, count) });

  // Google's models are sometimes overloaded for a minute (error 503) or briefly rate-limited.
  // So: try the main model twice, then fall back to the backup models, before giving up.
  const main = Deno.env.get('GEMINI_MODEL') || 'gemini-flash-latest';
  const backups = (Deno.env.get('GEMINI_FALLBACK_MODELS') || 'gemini-3.6-flash,gemini-3.5-flash-lite')
    .split(',')
    .map((m) => m.trim())
    .filter((m) => m && m !== main);
  const requestBody = JSON.stringify({
    contents: [{ role: 'user', parts }],
    generationConfig: {
      temperature: 0.4,
      responseMimeType: 'application/json',
      responseSchema: RESPONSE_SCHEMA,
    },
  });
  const ask = (model: string) =>
    fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': geminiKey },
      body: requestBody,
    });
  let geminiRes = await ask(main);
  for (const model of [main, ...backups]) {
    if (geminiRes.ok || ![429, 500, 503, 404].includes(geminiRes.status)) break;
    console.error('Gemini busy', geminiRes.status, '- trying', model);
    await geminiRes.body?.cancel();
    await new Promise((r) => setTimeout(r, 1200));
    geminiRes = await ask(model);
  }
  if (!geminiRes.ok) {
    const detail = await geminiRes.text();
    console.error('Gemini error', geminiRes.status, detail.slice(0, 500));
    // Say what actually went wrong: most failures here are about the key or the limit, not the file
    const st = geminiRes.status;
    const message =
      st === 429
        ? 'The AI service has hit its usage limit for now. Try again in a little while.'
        : st === 401 || st === 403 || /API key|API_KEY|permission/i.test(detail)
          ? 'The AI key is not working (setup problem, not your file). Tell the Zekimo team.'
          : st === 404
            ? 'The AI model name is wrong (setup problem, not your file). Tell the Zekimo team.'
            : st >= 500
              ? 'The AI service is busy right now. Try again in a minute.'
              : 'The AI could not read that. Try a clearer file or fewer pages.';
    return json({ error: message }, 502);
  }
  const result = await geminiRes.json();
  const textOut: string = result?.candidates?.[0]?.content?.parts?.map((p: { text?: string }) => p.text ?? '').join('') ?? '';
  let parsed: { title?: string; cards?: OutCard[] };
  try {
    parsed = JSON.parse(textOut);
  } catch {
    return json({ error: 'The AI answer was cut off. Try fewer cards.' }, 502);
  }
  const cards = cleanCards(parsed.cards ?? [], count, files.length);
  if (cards.length === 0) return json({ error: 'No cards could be made from that. Try another file.' }, 422);

  // Count it against this month's limit
  const admin = createClient(url, serviceKey);
  await admin.from('ai_usage').insert({
    user_id: user.id,
    kind: 'deck',
    cards: cards.length,
    input_tokens: result?.usageMetadata?.promptTokenCount ?? 0,
    output_tokens: result?.usageMetadata?.candidatesTokenCount ?? 0,
  });

  return json({
    title: String(parsed.title ?? '').trim().slice(0, 80) || 'AI deck',
    cards,
    quota: { ...quota, used: quota.used + 1 },
  });
});
