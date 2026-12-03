/**
 * AI deck maker (browser side). Sends a PDF, photos or notes to the make-deck
 * Supabase Edge Function, which asks Gemini for flashcards with wrong answers.
 */
import { cloud, getSession } from './cloud';
import { resizeImageToDataUrl } from './images';
import type { CustomCardInput } from './customCards';

export interface AiQuota {
  plan: 'free' | 'premium';
  used: number;
  limit: number;
}

export interface AiDeckRequest {
  files: File[];
  text: string;
  count: number;
  mode: 'qa' | 'terms';
  /** 'auto' keeps the material's language */
  language: string;
  topic?: string;
}

export interface AiDeckResult {
  title: string;
  cards: CustomCardInput[];
  quota: AiQuota;
}

export const AI_MAX_FILES = 6;
export const AI_MAX_PDF_BYTES = 8 * 1024 * 1024;

export class AiDeckError extends Error {
  constructor(
    message: string,
    public code: 'signin' | 'limit' | 'setup' | 'input' | 'failed',
    public quota?: AiQuota,
  ) {
    super(message);
  }
}

export async function fetchAiQuota(): Promise<AiQuota | null> {
  if (!cloud) return null;
  if (!(await getSession())) return null;
  const { data, error } = await cloud.rpc('ai_quota');
  if (error || !data) return null;
  return data as AiQuota;
}

function readAsBase64(file: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result).replace(/^data:[^,]*,/, ''));
    reader.onerror = () => reject(new Error('Could not read that file.'));
    reader.readAsDataURL(file);
  });
}

interface PayloadFile {
  mimeType: string;
  data: string;
  /** Kept in the browser only: what card pictures are cut out of afterwards. */
  source: { kind: 'image'; dataUrl: string } | { kind: 'pdf'; file: File };
}

async function toPayloadFile(file: File): Promise<PayloadFile> {
  if (file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf')) {
    if (file.size > AI_MAX_PDF_BYTES) throw new AiDeckError('That PDF is too big. Keep it under 8 MB.', 'input');
    return { mimeType: 'application/pdf', data: await readAsBase64(file), source: { kind: 'pdf', file } };
  }
  if (file.type.startsWith('image/')) {
    // Big enough to read small print, small enough to send quickly
    const dataUrl = await resizeImageToDataUrl(file, 1800, 0.85);
    return { mimeType: 'image/jpeg', data: dataUrl.replace(/^data:[^,]*,/, ''), source: { kind: 'image', dataUrl } };
  }
  throw new AiDeckError('Only PDFs and photos work.', 'input');
}

// ---------------------------------------------------------------------------
// Card pictures: the AI says where a drawing sits on a photo or PDF page; the
// browser cuts that piece out of the learner's own file. Nothing extra is uploaded.
// ---------------------------------------------------------------------------

interface CardPicture {
  file: number;
  page: number;
  box: [number, number, number, number]; // top, left, bottom, right (0–1)
}

const CARD_PICTURE_SIZE = 420;

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const el = new Image();
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error('image'));
    el.src = src;
  });
}

/** Cuts the boxed area (plus a little breathing room) out of a picture or rendered page. */
function cropToDataUrl(source: CanvasImageSource, width: number, height: number, box: CardPicture['box']): string | null {
  const [top, left, bottom, right] = box;
  const pad = 0.012;
  const x = Math.max(0, left - pad) * width;
  const y = Math.max(0, top - pad) * height;
  const w = Math.min(1, right + pad) * width - x;
  const h = Math.min(1, bottom + pad) * height - y;
  if (w < 8 || h < 8) return null;
  const scale = Math.min(1, CARD_PICTURE_SIZE / Math.max(w, h));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(w * scale));
  canvas.height = Math.max(1, Math.round(h * scale));
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(source, x, y, w, h, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL('image/jpeg', 0.8);
}

/** Opens a PDF once and hands out its pages as canvases (the PDF reader is only downloaded if needed). */
async function openPdfPages(file: File): Promise<(page: number) => Promise<HTMLCanvasElement | null>> {
  const [pdfjs, worker] = await Promise.all([
    // the "legacy" build also runs on phones that are a few years old
    import('pdfjs-dist/legacy/build/pdf.mjs'),
    import('pdfjs-dist/legacy/build/pdf.worker.min.mjs?url'),
  ]);
  pdfjs.GlobalWorkerOptions.workerSrc = (worker as { default: string }).default;
  const doc = await pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()) }).promise;
  const cache = new Map<number, Promise<HTMLCanvasElement | null>>();
  return (pageNumber: number) => {
    if (!cache.has(pageNumber)) {
      cache.set(
        pageNumber,
        (async () => {
          if (pageNumber < 1 || pageNumber > doc.numPages) return null;
          const page = await doc.getPage(pageNumber);
          const base = page.getViewport({ scale: 1 });
          // sharp enough for a card, without rendering a poster
          const viewport = page.getViewport({ scale: Math.min(3, 1600 / Math.max(base.width, base.height)) });
          const canvas = document.createElement('canvas');
          canvas.width = Math.round(viewport.width);
          canvas.height = Math.round(viewport.height);
          const ctx = canvas.getContext('2d');
          if (!ctx) return null;
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(0, 0, canvas.width, canvas.height);
          await page.render({ canvasContext: ctx, viewport, canvas } as never).promise;
          return canvas;
        })().catch(() => null),
      );
    }
    return cache.get(pageNumber)!;
  };
}

/** Turns the AI's "it's here" boxes into small pictures. A picture that can't be cut is simply left off. */
async function cutCardPictures(pictures: Array<CardPicture | undefined>, files: PayloadFile[]): Promise<Array<string | null>> {
  const images = new Map<number, Promise<HTMLImageElement | null>>();
  const pdfs = new Map<number, Promise<((page: number) => Promise<HTMLCanvasElement | null>) | null>>();
  return Promise.all(
    pictures.map(async (pic) => {
      if (!pic) return null;
      const source = files[pic.file]?.source;
      if (!source) return null;
      try {
        if (source.kind === 'image') {
          if (!images.has(pic.file)) images.set(pic.file, loadImage(source.dataUrl).catch(() => null));
          const img = await images.get(pic.file)!;
          return img ? cropToDataUrl(img, img.naturalWidth, img.naturalHeight, pic.box) : null;
        }
        if (!pdfs.has(pic.file)) pdfs.set(pic.file, openPdfPages(source.file).catch(() => null));
        const pages = await pdfs.get(pic.file)!;
        const canvas = pages ? await pages(pic.page) : null;
        return canvas ? cropToDataUrl(canvas, canvas.width, canvas.height, pic.box) : null;
      } catch {
        return null;
      }
    }),
  );
}

export async function makeDeckWithAi(req: AiDeckRequest): Promise<AiDeckResult> {
  if (!cloud) throw new AiDeckError('The AI deck maker opens once accounts are live.', 'setup');
  if (!(await getSession())) throw new AiDeckError('Sign in to use the AI deck maker.', 'signin');

  const files = await Promise.all(req.files.slice(0, AI_MAX_FILES).map(toPayloadFile));
  const { data, error } = await cloud.functions.invoke('make-deck', {
    body: {
      files: files.map(({ mimeType, data }) => ({ mimeType, data })),
      text: req.text,
      count: req.count,
      mode: req.mode,
      language: req.language === 'auto' ? undefined : req.language,
      topic: req.topic,
    },
  });

  if (error) {
    // Non-2xx answers carry a JSON body with the reason
    let payload: { error?: string; quota?: AiQuota } = {};
    try {
      const ctx = (error as { context?: Response }).context;
      if (ctx && typeof ctx.json === 'function') payload = await ctx.json();
    } catch {
      /* not JSON */
    }
    if (payload.error === 'limit') throw new AiDeckError('limit', 'limit', payload.quota);
    if (payload.error === 'signin') throw new AiDeckError('Sign in to use the AI deck maker.', 'signin');
    throw new AiDeckError(payload.error || 'The AI deck maker is not reachable right now. Try again soon.', 'failed');
  }

  const result = data as {
    title: string;
    cards: Array<{ front: string; back: string; choices: string[]; picture?: CardPicture }>;
    quota: AiQuota;
  };
  const pictures = await cutCardPictures(result.cards.map((c) => c.picture), files);
  return {
    title: result.title,
    cards: result.cards.map((c, i) => ({ front: c.front, back: c.back, choices: c.choices, image: pictures[i] })),
    quota: result.quota,
  };
}
