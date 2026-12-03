import { loc } from '../lib/locale';
import { useMemo, useState } from 'react';
import { ChevronDown, Layers, Play, Trophy } from 'lucide-react';
import type { RawVocabEntry, SrsStateRecord, UiLanguage, VocabularyDeck } from '../types/vocab';
import { t } from '../lib/i18n';
import { COURSES, COURSE_GLYPH_FONT, courseMatchesEntry, type CourseDef } from './HomeView';
import { GAME_META, bestKeyFor, loadBest, type GameKind } from './GamesView';
import { pinKey, usePins } from '../lib/pins';

/** How many words a course game draws from: the ones you've seen first, then the easiest new ones. */
const COURSE_POOL = 120;

interface GamesHubProps {
  uiLang: UiLanguage;
  entries: RawVocabEntry[];
  decks: VocabularyDeck[];
  srsMap: Record<string, SrsStateRecord>;
  onPlay: (deck: VocabularyDeck, kind: GameKind) => void;
}

interface Source {
  id: string;
  /** id the games save best scores under (the deck id they play) */
  bestId: string;
  label: string;
  glyph?: string;
  bg?: string;
  ink?: string;
  build: () => VocabularyDeck | null;
}

const RULES: Record<GameKind, { en: string; tr: string }> = {
  match: { en: 'Link words to meanings. Beat the clock.', tr: 'Kelimeleri anlamlarına bağla. Saati yen.' },
  meteor: { en: 'Blast falling words with the right meaning.', tr: 'Düşen kelimeleri doğru anlamla vur.' },
  rush: { en: 'Right or wrong? 60 seconds.', tr: 'Doğru mu yanlış mı? 60 saniye.' },
  blocks: { en: 'Block puzzle. Know your words, win power-ups.', tr: 'Blok bulmaca. Kelimeleri bil, güç kazan.' },
  pop: { en: 'Pop the balloon with the right meaning.', tr: 'Doğru anlamın balonunu patlat.' },
};

function courseDeck(course: CourseDef, entries: RawVocabEntry[], decks: VocabularyDeck[], srsMap: Record<string, SrsStateRecord>, title: string) {
  if (course.deckId) return decks.find((d) => d.id === course.deckId) ?? null;
  const list = entries.filter((e) => e.id && courseMatchesEntry(course.id, e));
  if (list.length === 0) return null;
  const seen = new Set(
    Object.keys(srsMap)
      .filter((k) => k.startsWith(`${course.direction}:`))
      .map((k) => k.slice(course.direction.length + 1)),
  );
  const seenFirst = [
    ...list.filter((e) => seen.has(e.id!)),
    ...list.filter((e) => !seen.has(e.id!)).sort((a, b) => (a.frequency_rank ?? 1e9) - (b.frequency_rank ?? 1e9)),
  ];
  return {
    id: `course-${course.id}`,
    owner_id: null,
    title,
    description: '',
    direction: course.direction,
    cefr_level: 'Unassigned',
    is_public: false,
    is_official: true,
    share_code: `course-${course.id}`,
    sense_ids: seenFirst.slice(0, COURSE_POOL).map((e) => e.id!),
    created_at: new Date(0).toISOString(),
  } satisfies VocabularyDeck;
}

export function GamesHub({ uiLang, entries, decks, srsMap, onPlay }: GamesHubProps) {
  const sources = useMemo<Source[]>(() => {
    const out: Source[] = COURSES.map((c) => ({
      id: `course-${c.id}`,
      bestId: c.deckId ?? `course-${c.id}`,
      label: loc(c.title[uiLang]),
      glyph: c.glyph,
      bg: c.bg,
      ink: c.ink,
      build: () => courseDeck(c, entries, decks, srsMap, loc(c.title[uiLang])),
    }));
    for (const d of decks) {
      if (d.is_official) continue;
      out.push({ id: d.id, bestId: d.id, label: d.title, build: () => d });
    }
    return out;
  }, [entries, decks, srsMap, uiLang]);

  // Courses you have pinned or already studied come first; the rest wait behind "More"
  const pins = usePins();
  const mine = useMemo(() => {
    const started = new Set(Object.keys(srsMap).map((k) => k.split(':')[0]));
    const ids = new Set<string>();
    for (const c of COURSES) {
      const [a, b] = c.direction.split('-');
      const progress = c.deckId
        ? Object.keys(srsMap).some((k) => k.includes(c.id === 'kana' ? ':ja-l-' : c.id === 'kanji' ? 'ja-kanji-' : 'ja-radical-'))
        : started.has(c.direction) || started.has(`${b}-${a}`);
      if (pins.includes(pinKey('course', c.id)) || progress) ids.add(`course-${c.id}`);
    }
    return ids;
  }, [pins, srsMap]);
  const [showAll, setShowAll] = useState(false);

  const [sourceId, setSourceId] = useState(() => sources.find((s) => mine.has(s.id))?.id ?? sources[0]?.id ?? '');
  const source = sources.find((s) => s.id === sourceId) ?? sources[0];
  const shortList = useMemo(() => {
    const keep = new Set(sources.filter((s) => !s.id.startsWith('course-') || mine.has(s.id) || s.id === source?.id).map((s) => s.id));
    // someone who hasn't started anything still gets a handful to choose from
    for (const s of sources) {
      if (keep.size >= 6) break;
      keep.add(s.id);
    }
    return sources.filter((s) => keep.has(s.id));
  }, [sources, mine, source?.id]);
  const collapsible = shortList.length < sources.length;
  const shown = collapsible && !showAll ? shortList : sources;

  const play = (kind: GameKind) => {
    const deck = source?.build();
    if (deck && deck.sense_ids.length > 0) onPlay(deck, kind);
  };

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <h1 className="text-3xl text-slate-900 dark:text-slate-100">{t(uiLang, 'Games', 'Oyunlar')}</h1>

      {/* what to play with */}
      <div className="space-y-2">
      <p className="text-xs font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400">
        {t(uiLang, 'Play with words from', 'Hangi kelimelerle oynayalım')}
      </p>
      <div className="flex flex-wrap gap-1.5 sm:gap-2" role="radiogroup" aria-label={t(uiLang, 'Words from', 'Kelimeler')}>
        {shown.map((s) => {
          const on = s.id === source?.id;
          return (
            <button
              key={s.id}
              type="button"
              role="radio"
              aria-checked={on}
              onClick={() => setSourceId(s.id)}
              className={`inline-flex shrink-0 items-center gap-1.5 rounded-full border-2 py-1 pl-1 pr-3 text-xs font-extrabold transition-transform active:scale-95 sm:gap-2 sm:py-1.5 sm:pl-1.5 sm:pr-4 sm:text-sm cursor-pointer ${
                on
                  ? 'border-[var(--va-accent)] bg-white text-slate-900 shadow-md dark:bg-slate-800 dark:text-slate-100'
                  : 'border-transparent bg-white/60 text-slate-600 dark:bg-slate-800/60 dark:text-slate-300'
              }`}
            >
              <span
                className="flex h-7 w-7 items-center justify-center rounded-full text-sm sm:h-8 sm:w-8 sm:text-base"
                style={
                  s.bg
                    ? { backgroundColor: s.bg, color: s.ink, fontFamily: COURSE_GLYPH_FONT, fontWeight: 900 }
                    : { backgroundColor: '#E2E8F0', color: '#475569' }
                }
                aria-hidden="true"
              >
                {s.glyph ?? <Layers className="h-4 w-4" />}
              </span>
              <span className="max-w-[10rem] truncate">{s.label}</span>
            </button>
          );
        })}
        {collapsible && (
          <button
            type="button"
            onClick={() => setShowAll((v) => !v)}
            aria-expanded={showAll}
            className="inline-flex shrink-0 items-center gap-1 rounded-full border-2 border-dashed border-slate-300 px-3 py-1 text-xs font-extrabold text-slate-600 sm:py-1.5 sm:text-sm dark:border-slate-600 dark:text-slate-300 cursor-pointer"
          >
            {showAll ? t(uiLang, 'Fewer', 'Daha az') : t(uiLang, `More (${sources.length - shortList.length})`, `Daha fazla (${sources.length - shortList.length})`)}
            <ChevronDown className={`h-4 w-4 transition-transform ${showAll ? 'rotate-180' : ''}`} aria-hidden="true" />
          </button>
        )}
      </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {(Object.keys(GAME_META) as GameKind[]).map((kind) => {
          const meta = GAME_META[kind];
          const Icon = meta.icon;
          const best = source ? loadBest(bestKeyFor(kind, source.bestId)) : null;
          return (
            <button
              key={kind}
              type="button"
              onClick={() => play(kind)}
              className="va-card group flex flex-col items-start overflow-hidden p-0 text-left transition-transform hover:-translate-y-1 active:scale-[0.98] cursor-pointer"
            >
              <span className="relative flex h-24 w-full items-center justify-center overflow-hidden sm:h-32" style={{ backgroundColor: meta.color }}>
                <GameArt kind={kind} />
                <Icon className="relative h-14 w-14 text-white drop-shadow" strokeWidth={2.2} aria-hidden="true" />
              </span>
              <span className="flex w-full flex-1 flex-col gap-1 p-4">
                <span className="flex items-center justify-between gap-2">
                  <span className="text-xl font-black text-slate-900 dark:text-slate-100">{loc(meta.name[uiLang])}</span>
                  <span
                    className="flex h-9 w-9 items-center justify-center rounded-full text-white transition-transform group-hover:scale-110"
                    style={{ backgroundColor: meta.color }}
                    aria-hidden="true"
                  >
                    <Play className="h-4 w-4" fill="currentColor" />
                  </span>
                </span>
                <span className="text-sm font-semibold text-slate-500">{loc(RULES[kind][uiLang])}</span>
                {best !== null && (
                  <span className="mt-1 inline-flex items-center gap-1 text-xs font-extrabold text-amber-500">
                    <Trophy className="h-3.5 w-3.5" aria-hidden="true" />
                    {kind === 'match' ? `${(best / 1000).toFixed(1)}s` : best}
                  </span>
                )}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

/** Small decorative art on each game card so the three feel different at a glance. */
function GameArt({ kind }: { kind: GameKind }) {
  if (kind === 'match') {
    return (
      <svg viewBox="0 0 200 120" className="absolute inset-0 h-full w-full opacity-30" aria-hidden="true">
        {[22, 50, 78].map((y, i) => (
          <g key={y}>
            <rect x="14" y={y - 10} width="52" height="20" rx="8" fill="#fff" />
            <rect x="134" y={[50, 78, 22][i] - 10} width="52" height="20" rx="8" fill="#fff" />
            <line x1="66" y1={y} x2="134" y2={[50, 78, 22][i]} stroke="#fff" strokeWidth="4" strokeLinecap="round" />
          </g>
        ))}
      </svg>
    );
  }
  if (kind === 'blocks') {
    return (
      <svg viewBox="0 0 200 120" className="absolute inset-0 h-full w-full opacity-35" aria-hidden="true">
        {[
          [20, 70], [42, 70], [42, 48], [64, 70], [140, 26], [162, 26], [162, 48], [118, 92], [140, 92], [162, 92],
        ].map(([x, y], i) => (
          <rect key={i} x={x} y={y} width="20" height="20" rx="4" fill="#fff" />
        ))}
      </svg>
    );
  }
  if (kind === 'pop') {
    return (
      <svg viewBox="0 0 200 120" className="absolute inset-0 h-full w-full opacity-35" aria-hidden="true">
        {[
          [36, 40, 16], [70, 70, 12], [150, 34, 18], [170, 82, 11], [120, 88, 9],
        ].map(([x, y, r], i) => (
          <g key={i}>
            <ellipse cx={x} cy={y} rx={r} ry={r * 1.15} fill="#fff" />
            <line x1={x} y1={y + r * 1.15} x2={x} y2={y + r * 2.4} stroke="#fff" strokeWidth="1.5" />
          </g>
        ))}
      </svg>
    );
  }
  if (kind === 'meteor') {
    return (
      <svg viewBox="0 0 200 120" className="absolute inset-0 h-full w-full opacity-35" aria-hidden="true">
        <rect x="30" y="14" width="44" height="16" rx="7" fill="#fff" />
        <rect x="120" y="40" width="50" height="16" rx="7" fill="#fff" />
        <line x1="100" y1="120" x2="145" y2="56" stroke="#fff" strokeWidth="4" strokeLinecap="round" />
        <path d="M84,120 a16,12 0 0 1 32,0 z" fill="#fff" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 200 120" className="absolute inset-0 h-full w-full opacity-30" aria-hidden="true">
      <circle cx="40" cy="60" r="22" fill="#fff" />
      <circle cx="160" cy="60" r="22" fill="#fff" />
      <path d="M0,104 L200,104" stroke="#fff" strokeWidth="6" strokeDasharray="14 10" />
    </svg>
  );
}
