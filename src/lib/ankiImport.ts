/**
 * Reads an Anki deck file (.apkg or .colpkg) in the browser and turns its notes
 * into Zekimo cards. Nothing is uploaded: the file never leaves this device.
 *
 * Handles old exports (collection.anki2 / .anki21) and new ones (collection.anki21b,
 * zstd-compressed), Basic notes (front/back), Cloze notes ({{c1::…}}) and pictures.
 */
import JSZip from 'jszip';
import { SqliteFile, type SqlValue } from './sqliteReader';
import type { CustomCardInput } from './customCards';

export interface AnkiImportResult {
  deckName: string;
  cards: CustomCardInput[];
  /** Pictures referenced by cards, by Anki media file name */
  media: Map<string, Blob>;
  skipped: number;
}

const ZSTD_MAGIC = [0x28, 0xb5, 0x2f, 0xfd];

function isZstd(b: Uint8Array): boolean {
  return ZSTD_MAGIC.every((m, i) => b[i] === m);
}

async function unzstd(b: Uint8Array): Promise<Uint8Array> {
  if (!isZstd(b)) return b;
  const { decompress } = await import('fzstd');
  return decompress(b);
}

const ENTITIES: Record<string, string> = { nbsp: ' ', amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", '#39': "'" };

/** HTML field → plain text with line breaks. */
export function htmlToText(html: string): string {
  return html
    .replace(/\[sound:[^\]]*\]/gi, '')
    .replace(/<\s*br\s*\/?>/gi, '\n')
    .replace(/<\/(div|p|li|h\d)>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&(#x[0-9a-f]+|#\d+|[a-z]+|#39);/gi, (m, code: string) => {
      if (code[0] === '#') {
        const n = code[1].toLowerCase() === 'x' ? parseInt(code.slice(2), 16) : parseInt(code.slice(1), 10);
        return Number.isFinite(n) ? String.fromCodePoint(n) : m;
      }
      return ENTITIES[code.toLowerCase()] ?? m;
    })
    .replace(/[ \t]{2,}/g, ' ')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

function firstImage(html: string): string | null {
  const m = /<img[^>]+src\s*=\s*["']?([^"' >]+)/i.exec(html);
  return m ? decodeURIComponent(m[1]) : null;
}

const CLOZE = /\{\{c(\d+)::([\s\S]*?)(?:::([\s\S]*?))?\}\}/g;

/** One card per cloze number: the hidden part becomes the answer. */
export function clozeCards(fieldHtml: string, extraHtml = ''): Array<{ front: string; back: string }> {
  const numbers = new Set<number>();
  for (const m of fieldHtml.matchAll(CLOZE)) numbers.add(Number(m[1]));
  const out: Array<{ front: string; back: string }> = [];
  for (const n of [...numbers].sort((a, b) => a - b)) {
    const answers: string[] = [];
    const front = fieldHtml.replace(CLOZE, (_all, num: string, text: string, hint?: string) => {
      if (Number(num) === n) {
        answers.push(htmlToText(text));
        return hint ? `[${htmlToText(hint)}]` : '[…]';
      }
      return text;
    });
    const extra = htmlToText(extraHtml);
    out.push({ front: htmlToText(front), back: answers.join(' / ') + (extra ? `\n${extra}` : '') });
  }
  return out;
}

function str(v: SqlValue | undefined): string {
  if (typeof v === 'string') return v;
  if (v instanceof Uint8Array) return new TextDecoder().decode(v);
  return v === null || v === undefined ? '' : String(v);
}

/** The new-format media list is a tiny protobuf: repeated { string name = 1; … } */
function parseMediaProtobuf(bytes: Uint8Array): string[] {
  const names: string[] = [];
  let p = 0;
  const varint = (): number => {
    let v = 0;
    let shift = 1;
    for (;;) {
      const b = bytes[p++];
      v += (b & 0x7f) * shift;
      if (!(b & 0x80)) return v;
      shift *= 128;
    }
  };
  while (p < bytes.length) {
    const key = varint();
    const field = Math.floor(key / 8);
    const wire = key & 7;
    if (wire !== 2) break;
    const len = varint();
    const entry = bytes.subarray(p, p + len);
    p += len;
    if (field !== 1) continue;
    // Inside an entry, field 1 is the file name
    let q = 0;
    let name = '';
    while (q < entry.length) {
      const k = entry[q++];
      const f = k >> 3;
      const w = k & 7;
      if (w === 2) {
        let l = 0;
        let s = 1;
        for (;;) {
          const b = entry[q++];
          l += (b & 0x7f) * s;
          if (!(b & 0x80)) break;
          s *= 128;
        }
        if (f === 1) name = new TextDecoder().decode(entry.subarray(q, q + l));
        q += l;
      } else if (w === 0) {
        while (entry[q++] & 0x80);
      } else break;
    }
    names.push(name);
  }
  return names;
}

const IMAGE_EXT: Record<string, string> = {
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  png: 'image/png',
  gif: 'image/gif',
  webp: 'image/webp',
  svg: 'image/svg+xml',
};

export async function readAnkiFile(file: Blob, fileName = 'Anki deck', maxCards = 20000): Promise<AnkiImportResult> {
  let zip: JSZip;
  try {
    zip = await JSZip.loadAsync(await file.arrayBuffer());
  } catch {
    throw new Error('That isn’t an Anki deck file (.apkg).');
  }

  const pick = zip.file('collection.anki21b') ?? zip.file('collection.anki21') ?? zip.file('collection.anki2');
  if (!pick) throw new Error('No Anki collection found in that file.');
  let dbBytes = await unzstd(await pick.async('uint8array'));
  let db = new SqliteFile(dbBytes);

  // Very old Anki shows a dummy "please update" note in collection.anki2 when the real data is in .anki21b
  const tables = db.tables();
  if (!tables.has('notes')) throw new Error('This Anki file has no notes.');

  // Deck name: the deck most cards belong to
  let deckName = fileName.replace(/\.(apkg|colpkg)$/i, '');
  const didCounts = new Map<number, number>();
  for (const row of db.select('cards')) {
    const did = Number(row.did);
    didCounts.set(did, (didCounts.get(did) ?? 0) + 1);
  }
  const topDid = [...didCounts.entries()].sort((a, b) => b[1] - a[1])[0]?.[0];
  if (topDid !== undefined) {
    if (tables.has('decks')) {
      for (const d of db.select('decks')) {
        if (Number(d.id) === topDid && str(d.name)) deckName = str(d.name).split('\x1f').pop() || deckName;
      }
    } else {
      for (const c of db.select('col')) {
        try {
          const decks = JSON.parse(str(c.decks)) as Record<string, { name?: string }>;
          const name = decks[String(topDid)]?.name;
          if (name) deckName = name.split('::').pop() || deckName;
        } catch {
          /* keep the file name */
        }
      }
    }
  }

  // Media: number → original name
  const mediaNames = new Map<string, string>(); // original name → zip entry name
  const mediaEntry = zip.file('media');
  if (mediaEntry) {
    const raw = await unzstd(await mediaEntry.async('uint8array'));
    const text = new TextDecoder().decode(raw);
    if (text.trim().startsWith('{')) {
      try {
        for (const [num, name] of Object.entries(JSON.parse(text) as Record<string, string>)) mediaNames.set(name, num);
      } catch {
        /* no media */
      }
    } else {
      parseMediaProtobuf(raw).forEach((name, i) => mediaNames.set(name, String(i)));
    }
  }

  const cards: CustomCardInput[] = [];
  const wanted = new Set<string>();
  let skipped = 0;
  for (const note of db.select('notes')) {
    if (cards.length >= maxCards) {
      skipped++;
      continue;
    }
    const fields = str(note.flds).split('\x1f');
    const all = fields.join(' ');
    const img = firstImage(all);
    if (img) wanted.add(img);

    if (/\{\{c\d+::/.test(all)) {
      const clozeField = fields.find((f) => /\{\{c\d+::/.test(f)) ?? '';
      const extra = fields.find((f) => f !== clozeField && htmlToText(f)) ?? '';
      for (const c of clozeCards(clozeField, extra)) {
        if (c.front && c.back) cards.push({ ...c, image: img });
      }
      continue;
    }
    const front = htmlToText(fields[0] ?? '');
    const back = fields
      .slice(1)
      .map(htmlToText)
      .find((f) => f);
    if (!back && !front) {
      skipped++;
      continue;
    }
    if (!back) {
      // Picture-only fronts, e.g. "what is this?" cards
      if (img && front) cards.push({ front: '?', back: front, image: img });
      else skipped++;
      continue;
    }
    cards.push({ front: front || '?', back, image: img });
  }
  // Release the database early; big collections are tens of MB
  dbBytes = new Uint8Array(0);
  db = undefined as unknown as SqliteFile;

  const media = new Map<string, Blob>();
  for (const name of wanted) {
    const entryName = mediaNames.get(name);
    const ext = name.split('.').pop()?.toLowerCase() ?? '';
    const type = IMAGE_EXT[ext];
    if (!entryName || !type) continue;
    const entry = zip.file(entryName);
    if (!entry) continue;
    const bytes = await unzstd(await entry.async('uint8array'));
    media.set(name, new Blob([bytes.slice()], { type }));
  }

  return { deckName, cards, media, skipped };
}
