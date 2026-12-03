import { useEffect, useMemo, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, PenLine, RotateCcw } from 'lucide-react';
import type { UiLanguage } from '../types/vocab';
import { t } from '../lib/i18n';

/** Stroke data converted from KanjiVG (CC BY-SA 3.0) — see public/data/kanji/LICENSE.md */
interface KanjiStrokes {
  k: string;
  s: string[]; // stroke paths, in writing order (109×109 grid)
  n: [number, number][]; // where each stroke's number goes
  r?: { char: string; strokes: number[] }; // radical and which strokes form it
}

// Kanji are grouped into 16 files by the last hex digit of their code point (fewer files to ship)
const bundles = new Map<string, Promise<Record<string, KanjiStrokes> | null>>();

function loadKanji(char: string): Promise<KanjiStrokes | null> {
  const hex = char.codePointAt(0)!.toString(16).padStart(5, '0');
  const b = hex.slice(-1);
  if (!bundles.has(b)) {
    bundles.set(
      b,
      fetch(`${import.meta.env.BASE_URL}data/kanji/bundle-${b}.json`)
        .then((r) => (r.ok ? (r.json() as Promise<Record<string, KanjiStrokes>>) : null))
        .catch(() => null),
    );
  }
  return bundles.get(b)!.then((m) => m?.[hex] ?? null);
}

/** Kanji characters found in a piece of text (kana and Latin letters are skipped, unless `kana` is set). */
export function kanjiIn(text: string, kana = false): string[] {
  const wanted = kana ? /[一-鿿々ぁ-ゖァ-ヺ]/ : /[一-鿿々]/;
  return Array.from(new Set(Array.from(text).filter((c) => wanted.test(c)))).slice(0, 6);
}

const STROKE_MS = 550;

export function StrokeOrder({ text, uiLang, kana = false }: { text: string; uiLang: UiLanguage; kana?: boolean }) {
  const chars = useMemo(() => kanjiIn(text, kana), [text, kana]);
  const [active, setActive] = useState(0);
  const char = chars[Math.min(active, chars.length - 1)];
  const [data, setData] = useState<KanjiStrokes | null>(null);
  const [missing, setMissing] = useState(false);
  // How many strokes are drawn; `play` animates from 0 to all
  const [shown, setShown] = useState(0);
  const [run, setRun] = useState(0);
  const [showNumbers, setShowNumbers] = useState(true);
  const [practice, setPractice] = useState(false);

  useEffect(() => setActive(0), [text]);

  useEffect(() => {
    if (!char) return;
    let alive = true;
    setData(null);
    setMissing(false);
    void loadKanji(char).then((d) => {
      if (!alive) return;
      if (!d) setMissing(true);
      setData(d);
      setShown(0);
      setRun((r) => r + 1);
    });
    return () => {
      alive = false;
    };
  }, [char]);

  // Autoplay: reveal one stroke at a time
  useEffect(() => {
    if (!data || run === 0) return;
    setShown(0);
    let i = 0;
    const id = window.setInterval(() => {
      i += 1;
      setShown(i);
      if (i >= data.s.length) window.clearInterval(id);
    }, STROKE_MS);
    return () => window.clearInterval(id);
  }, [data, run]);

  if (chars.length === 0) return null;

  const radical = data?.r;
  const radicalSet = new Set(radical?.strokes ?? []);

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs text-slate-500 dark:text-slate-400">{t(uiLang, 'Stroke order', 'Yazılış sırası')}</span>
        {chars.length > 1 && (
          <div className="flex gap-1">
            {chars.map((c, i) => (
              <button
                key={c}
                type="button"
                onClick={() => setActive(i)}
                aria-pressed={i === active}
                className={`h-7 w-7 rounded-md text-sm font-bold cursor-pointer ${
                  i === active ? 'va-accent-bg' : 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-200'
                }`}
              >
                {c}
              </button>
            ))}
          </div>
        )}
      </div>

      {practice && data ? (
        <WritingPractice key={`${char}-${run}`} data={data} uiLang={uiLang} onExit={() => setPractice(false)} />
      ) : (
      <div className="flex items-start gap-3">
        <svg
          viewBox="0 0 109 109"
          className="h-36 w-36 shrink-0 rounded-xl border-2 border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-950"
          role="img"
          aria-label={t(uiLang, `How to write ${char}`, `${char} nasıl yazılır`)}
        >
          {/* practice-sheet guide lines */}
          <line x1="54.5" y1="0" x2="54.5" y2="109" stroke="currentColor" strokeWidth="0.5" strokeDasharray="2 2" className="text-slate-300 dark:text-slate-700" />
          <line x1="0" y1="54.5" x2="109" y2="54.5" stroke="currentColor" strokeWidth="0.5" strokeDasharray="2 2" className="text-slate-300 dark:text-slate-700" />
          {data?.s.map((d, i) => (
            <path key={`ghost-${i}`} d={d} fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" className="text-slate-200 dark:text-slate-800" />
          ))}
          {data?.s.slice(0, shown).map((d, i) => (
            <path
              key={`${run}-${i}`}
              d={d}
              pathLength={1}
              fill="none"
              stroke={radicalSet.has(i) ? 'var(--va-accent)' : 'currentColor'}
              strokeWidth="3.4"
              strokeLinecap="round"
              strokeLinejoin="round"
              className="osmo-stroke text-slate-900 dark:text-slate-100"
              style={{ animationDuration: `${STROKE_MS - 80}ms` }}
            />
          ))}
          {showNumbers &&
            data?.n.slice(0, shown).map(([x, y], i) => (
              <text key={`n-${i}`} x={x} y={y} fontSize="7" fontWeight="700" className="fill-slate-400">
                {i + 1}
              </text>
            ))}
          {missing && (
            <text x="54.5" y="58" fontSize="8" textAnchor="middle" className="fill-slate-400">
              —
            </text>
          )}
        </svg>

        <div className="min-w-0 space-y-2 text-sm">
          {data && (
            <p className="font-semibold text-slate-900 tabular-nums dark:text-slate-100">
              {Math.min(shown, data.s.length)} / {data.s.length} {t(uiLang, 'strokes', 'çizgi')}
            </p>
          )}
          {radical && (
            <p className="text-slate-600 dark:text-slate-300">
              {t(uiLang, 'Radical', 'Kök')}: <span className="va-accent-text text-lg font-bold">{radical.char}</span>
            </p>
          )}
          <div className="flex flex-wrap gap-1.5">
            <button
              type="button"
              onClick={() => setShown((s) => Math.max(0, s - 1))}
              aria-label={t(uiLang, 'Previous stroke', 'Önceki çizgi')}
              className="va-btn-secondary flex h-8 w-8 items-center justify-center cursor-pointer"
            >
              <ChevronLeft className="h-4 w-4" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => data && setShown((s) => Math.min(data.s.length, s + 1))}
              aria-label={t(uiLang, 'Next stroke', 'Sonraki çizgi')}
              className="va-btn-secondary flex h-8 w-8 items-center justify-center cursor-pointer"
            >
              <ChevronRight className="h-4 w-4" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => setRun((r) => r + 1)}
              aria-label={t(uiLang, 'Replay', 'Tekrar oynat')}
              className="va-btn-secondary flex h-8 w-8 items-center justify-center cursor-pointer"
            >
              <RotateCcw className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
          <label className="flex items-center gap-1.5 text-xs text-slate-500 cursor-pointer">
            <input type="checkbox" checked={showNumbers} onChange={(e) => setShowNumbers(e.target.checked)} className="va-range" />
            {t(uiLang, 'Numbers', 'Numaralar')}
          </label>
          {data && (
            <button
              type="button"
              onClick={() => setPractice(true)}
              className="va-btn-primary inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold cursor-pointer"
            >
              <PenLine className="h-3.5 w-3.5" aria-hidden="true" />
              {t(uiLang, 'Practice writing', 'Yazmayı dene')}
            </button>
          )}
        </div>
      </div>
      )}
      <p className="text-[10px] text-slate-400">
        {t(uiLang, 'Stroke data: KanjiVG (CC BY-SA 3.0)', 'Çizgi verisi: KanjiVG (CC BY-SA 3.0)')}
      </p>
    </div>
  );
}

type Pt = [number, number];

function resample(points: Pt[], n: number): Pt[] {
  if (points.length < 2) return Array.from({ length: n }, () => points[0] ?? [0, 0]);
  const dists = [0];
  for (let i = 1; i < points.length; i++) {
    dists.push(dists[i - 1] + Math.hypot(points[i][0] - points[i - 1][0], points[i][1] - points[i - 1][1]));
  }
  const total = dists[dists.length - 1] || 1;
  const out: Pt[] = [];
  let j = 1;
  for (let k = 0; k < n; k++) {
    const target = (total * k) / (n - 1);
    while (j < dists.length - 1 && dists[j] < target) j++;
    const seg = dists[j] - dists[j - 1] || 1;
    const f = Math.min(1, Math.max(0, (target - dists[j - 1]) / seg));
    out.push([points[j - 1][0] + (points[j][0] - points[j - 1][0]) * f, points[j - 1][1] + (points[j][1] - points[j - 1][1]) * f]);
  }
  return out;
}

function meanDistance(a: Pt[], b: Pt[]): number {
  let sum = 0;
  for (let i = 0; i < a.length; i++) sum += Math.hypot(a[i][0] - b[i][0], a[i][1] - b[i][1]);
  return sum / a.length;
}

function pathPoints(el: SVGPathElement | null, n: number): Pt[] {
  if (!el) return [];
  const len = el.getTotalLength();
  return Array.from({ length: n }, (_, i) => {
    const p = el.getPointAtLength((len * i) / (n - 1));
    return [p.x, p.y] as Pt;
  });
}

/** Draw each stroke with your finger or mouse; Zekimo checks place, shape and direction. */
function WritingPractice({ data, uiLang, onExit }: { data: KanjiStrokes; uiLang: UiLanguage; onExit: () => void }) {
  const svgRef = useRef<SVGSVGElement>(null);
  const targetRef = useRef<SVGPathElement>(null);
  const [done, setDone] = useState(0);
  const [drawing, setDrawing] = useState<Pt[] | null>(null);
  const [misses, setMisses] = useState(0);
  const [totalMisses, setTotalMisses] = useState(0);
  const [flash, setFlash] = useState<'ok' | 'wrong' | 'reverse' | null>(null);
  const finished = done >= data.s.length;

  const toSvg = (e: React.PointerEvent): Pt => {
    const r = svgRef.current!.getBoundingClientRect();
    return [((e.clientX - r.left) / r.width) * 109, ((e.clientY - r.top) / r.height) * 109];
  };

  const check = (pts: Pt[]) => {
    const N = 24;
    const length = pts.reduce((sum, p, i) => (i ? sum + Math.hypot(p[0] - pts[i - 1][0], p[1] - pts[i - 1][1]) : 0), 0);
    if (length < 3) return; // a tap, not a stroke
    const target = pathPoints(targetRef.current, N);
    const mine = resample(pts, N);
    const forward = meanDistance(mine, target);
    const backward = meanDistance([...mine].reverse(), target);
    const targetLen = targetRef.current?.getTotalLength() ?? 0;
    const tolerance = Math.max(10, Math.min(16, targetLen * 0.35));
    if (forward <= tolerance) {
      setDone((d) => d + 1);
      setMisses(0);
      setFlash('ok');
    } else {
      setMisses((m) => m + 1);
      setTotalMisses((m) => m + 1);
      setFlash(backward <= tolerance ? 'reverse' : 'wrong');
    }
    window.setTimeout(() => setFlash(null), 700);
  };

  const hint = misses >= 2 && !finished;
  const startMatch = finished ? null : /^\s*M\s*(-?[\d.]+)[\s,]+(-?[\d.]+)/i.exec(data.s[done] ?? '');
  const start = startMatch ? [Number(startMatch[1]), Number(startMatch[2])] : null;
  const message = finished
    ? totalMisses === 0
      ? t(uiLang, 'Perfect! 🎉', 'Mükemmel! 🎉')
      : t(uiLang, `Done, with ${totalMisses} slip${totalMisses > 1 ? 's' : ''}.`, `Bitti, ${totalMisses} hatayla.`)
    : flash === 'reverse'
      ? t(uiLang, 'Right place, wrong direction.', 'Yer doğru, yön yanlış.')
      : flash === 'wrong'
        ? t(uiLang, 'Not quite. Try again.', 'Tam değil. Tekrar dene.')
        : hint
          ? t(uiLang, 'Start at the dot, follow the line.', 'Noktadan başla, çizgiyi takip et.')
          : t(uiLang, `Draw stroke ${done + 1}.`, `${done + 1}. çizgiyi çiz.`);

  return (
    <div className="mx-auto w-full max-w-72 min-w-0 space-y-2">
      <div className="flex items-baseline justify-between gap-2 text-sm">
        <p className="shrink-0 font-semibold text-slate-900 tabular-nums dark:text-slate-100">
          {Math.min(done, data.s.length)} / {data.s.length}
        </p>
        <p className="min-w-0 text-right text-slate-600 dark:text-slate-300" aria-live="polite">
          {message}
        </p>
      </div>
        <svg
          ref={svgRef}
          viewBox="0 0 109 109"
          className={`block aspect-square w-full touch-none select-none rounded-xl border-2 bg-white dark:bg-slate-950 ${
            flash === 'wrong' || flash === 'reverse' ? 'border-rose-400' : flash === 'ok' ? 'border-emerald-400' : 'border-slate-200 dark:border-slate-700'
          }`}
          role="img"
          aria-label={t(uiLang, 'Writing area', 'Yazma alanı')}
          onPointerDown={(e) => {
            if (finished) return;
            (e.target as Element).setPointerCapture?.(e.pointerId);
            setDrawing([toSvg(e)]);
          }}
          onPointerMove={(e) => {
            if (!drawing) return;
            const p = toSvg(e);
            setDrawing((prev) => (prev ? [...prev, p] : prev));
          }}
          onPointerUp={() => {
            if (drawing) check(drawing);
            setDrawing(null);
          }}
          onPointerCancel={() => setDrawing(null)}
        >
          <line x1="54.5" y1="0" x2="54.5" y2="109" stroke="currentColor" strokeWidth="0.5" strokeDasharray="2 2" className="text-slate-300 dark:text-slate-700" />
          <line x1="0" y1="54.5" x2="109" y2="54.5" stroke="currentColor" strokeWidth="0.5" strokeDasharray="2 2" className="text-slate-300 dark:text-slate-700" />
          {/* strokes already written */}
          {data.s.slice(0, done).map((d, i) => (
            <path key={i} d={d} fill="none" stroke="currentColor" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" className="text-slate-900 dark:text-slate-100" />
          ))}
          {/* the stroke being checked (invisible unless it's a hint) */}
          {!finished && (
            <path
              ref={targetRef}
              d={data.s[done]}
              fill="none"
              stroke="var(--va-accent)"
              strokeWidth="4"
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeDasharray={hint ? '3 3' : undefined}
              opacity={hint ? 0.55 : 0}
            />
          )}
          {hint && start && <circle cx={start[0]} cy={start[1]} r="3" fill="var(--va-accent)" />}
          {drawing && drawing.length > 1 && (
            <polyline
              points={drawing.map((p) => p.join(',')).join(' ')}
              fill="none"
              stroke="#E11D48"
              strokeWidth="4"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          )}
        </svg>
        <div className="flex flex-wrap justify-center gap-1.5">
            <button
              type="button"
              onClick={() => {
                setDone(0);
                setMisses(0);
                setTotalMisses(0);
              }}
              className="va-btn-secondary inline-flex items-center gap-1 px-3 py-1.5 text-xs font-bold cursor-pointer"
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              {t(uiLang, 'Again', 'Tekrar')}
            </button>
            <button type="button" onClick={onExit} className="va-btn-secondary px-3 py-1.5 text-xs font-bold cursor-pointer">
              {t(uiLang, 'Watch', 'İzle')}
            </button>
        </div>
    </div>
  );
}
