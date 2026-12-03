import { loc } from '../../lib/locale';
import { playSfx } from '../../lib/sfx';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Link2, PartyPopper, Play, Puzzle, RotateCcw, Shield, Trophy, Zap } from 'lucide-react';
import type { StudyCard, UiLanguage } from '../../types/vocab';
import { t } from '../../lib/i18n';

/**
 * Pieces every Zekimo game shares: names/colours, best scores, the start and end screens,
 * and the little "+10" text that floats up when you score.
 */
export type GameKind = 'match' | 'meteor' | 'rush' | 'blocks' | 'pop';

export const GAME_META: Record<GameKind, { name: { en: string; tr: string }; color: string; icon: typeof Link2 }> = {
  meteor: { name: { en: 'Meteor Defense', tr: 'Meteor Savunması' }, color: '#F2552C', icon: Shield },
  blocks: { name: { en: 'Word Blocks', tr: 'Kelime Blokları' }, color: '#14B8A6', icon: Puzzle },
  pop: { name: { en: 'Balloon Pop', tr: 'Balon Patlat' }, color: '#EC4899', icon: PartyPopper },
  match: { name: { en: 'Link Up', tr: 'Bağla' }, color: '#2F9BFF', icon: Link2 },
  rush: { name: { en: 'Rush', tr: 'Hız' }, color: '#8E5CF7', icon: Zap },
};

export function bestKeyFor(kind: GameKind, deckId: string) {
  return `osmo_game_best_${kind}_${deckId}`;
}

export function shuffle<T>(items: T[]): T[] {
  const a = [...items];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

export function loadBest(key: string): number | null {
  try {
    const v = localStorage.getItem(key);
    return v ? Number(v) : null;
  } catch {
    return null;
  }
}

export function saveBest(key: string, value: number) {
  try {
    localStorage.setItem(key, String(value));
  } catch {
    // ignore
  }
}

/** Swear words and slurs stay out of games: they flash up big, often in front of other people. */
const NOT_FOR_GAMES =
  /(?<![\p{L}\p{N}])(?:fuck\p{L}*|shit\p{L}*|bitch\p{L}*|whore|slut|cunt|cock|dick|pussy|bastard|asshole|arse|wank\p{L}*|damn(?:ed)?|crap|piss\p{L}*|tits?|boobs?|horny|sex\p{L}*|nigg\p{L}*|fag\p{L}*|retard\p{L}*)(?![\p{L}\p{N}])/iu;

/** Cards whose prompt and meaning are both unique, so a game never has two right answers. */
export function distinctCards(cards: StudyCard[]): StudyCard[] {
  const seen = new Set<string>();
  const out: StudyCard[] = [];
  for (const c of cards) {
    const a = c.promptWord.trim().toLowerCase();
    const b = c.correctTranslation.trim().toLowerCase();
    if (NOT_FOR_GAMES.test(b) || NOT_FOR_GAMES.test(a)) continue;
    if (!a || !b || seen.has(a) || seen.has(b)) continue;
    seen.add(a);
    seen.add(b);
    out.push(c);
  }
  return out;
}

// ---------------------------------------------------------------------------
// Shared pieces: start screen, end screen, floating "+points" bubbles
// ---------------------------------------------------------------------------

export function StartScreen({
  kind,
  uiLang,
  rule,
  best,
  bestLabel,
  onStart,
}: {
  kind: GameKind;
  uiLang: UiLanguage;
  rule: string;
  best: number | null;
  bestLabel: (v: number) => string;
  onStart: () => void;
}) {
  const meta = GAME_META[kind];
  const Icon = meta.icon;
  return (
    <div className="va-card p-8 text-center">
      <span
        className="mx-auto flex h-20 w-20 items-center justify-center rounded-3xl text-white shadow-lg"
        style={{ backgroundColor: meta.color }}
      >
        <Icon className="h-10 w-10" strokeWidth={2.4} aria-hidden="true" />
      </span>
      <h2 className="mt-4 text-3xl font-black text-slate-900 dark:text-slate-100">{loc(meta.name[uiLang])}</h2>
      <p className="mx-auto mt-2 max-w-xs text-sm font-semibold text-slate-500">{rule}</p>
      {best !== null && (
        <p className="mt-3 inline-flex items-center gap-1.5 text-sm font-extrabold text-amber-500">
          <Trophy className="h-4 w-4" aria-hidden="true" />
          {bestLabel(best)}
        </p>
      )}
      <div>
        <button
          type="button"
          onClick={onStart}
          className="va-btn-primary mt-6 inline-flex items-center gap-2 px-10 py-3.5 text-base font-black uppercase tracking-wide cursor-pointer"
        >
          <Play className="h-5 w-5" fill="currentColor" aria-hidden="true" />
          {t(uiLang, 'Play', 'Oyna')}
        </button>
      </div>
    </div>
  );
}

export function EndScreen({
  uiLang,
  big,
  isBest,
  bestText,
  extra,
  missed,
  onAgain,
}: {
  uiLang: UiLanguage;
  big: string;
  isBest: boolean;
  bestText: string;
  extra?: string;
  missed: StudyCard[];
  onAgain: () => void;
}) {
  useEffect(() => {
    playSfx('done');
  }, []);
  return (
    <div className="va-card p-8 text-center">
      <Trophy className={`mx-auto h-14 w-14 ${isBest ? 'osmo-pop text-amber-400' : 'text-slate-300'}`} aria-hidden="true" />
      <p className="mt-3 text-5xl font-black text-slate-900 tabular-nums dark:text-slate-100">{big}</p>
      <p className={`mt-1 text-sm font-extrabold ${isBest ? 'text-amber-500' : 'text-slate-500'}`}>
        {isBest ? t(uiLang, 'New best!', 'Yeni rekor!') : bestText}
      </p>
      {extra && <p className="mt-1 text-sm font-semibold text-slate-500">{extra}</p>}
      {missed.length > 0 && (
        <ul className="mx-auto mt-5 max-w-sm space-y-1.5 text-left">
          {missed.slice(0, 5).map((c) => (
            <li key={c.senseId} className="va-subcard flex items-center justify-between gap-3 px-3 py-2 text-sm">
              <span className="font-extrabold text-slate-900 dark:text-slate-100">{c.promptWord}</span>
              <span className="truncate text-slate-500">{c.correctTranslation}</span>
            </li>
          ))}
        </ul>
      )}
      <button
        type="button"
        onClick={onAgain}
        className="va-btn-primary mt-6 inline-flex items-center gap-2 px-8 py-3 text-sm font-black uppercase tracking-wide cursor-pointer"
      >
        <RotateCcw className="h-4 w-4" aria-hidden="true" />
        {t(uiLang, 'Again', 'Tekrar')}
      </button>
    </div>
  );
}

export interface FloatText {
  id: number;
  text: string;
  x: number;
  y: number;
  good: boolean;
}

export function Floaters({ items }: { items: FloatText[] }) {
  return (
    <>
      {items.map((f) => (
        <span
          key={f.id}
          className={`osmo-float pointer-events-none absolute z-20 -translate-x-1/2 text-lg font-black ${
            f.good ? 'text-emerald-500' : 'text-rose-500'
          }`}
          style={{ left: f.x, top: f.y }}
        >
          {f.text}
        </span>
      ))}
    </>
  );
}

export function useFloaters() {
  const [items, setItems] = useState<FloatText[]>([]);
  const next = useRef(1);
  const add = useCallback((text: string, x: number, y: number, good: boolean) => {
    const id = next.current++;
    playSfx(good ? 'good' : 'bad');
    setItems((prev) => [...prev, { id, text, x, y, good }]);
    window.setTimeout(() => setItems((prev) => prev.filter((f) => f.id !== id)), 800);
  }, []);
  return { items, add };
}

export const seconds = (ms: number) => (ms / 1000).toFixed(1);
