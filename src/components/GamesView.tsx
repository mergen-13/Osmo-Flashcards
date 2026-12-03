import { loc } from '../lib/locale';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, Check, Heart, Timer, X } from 'lucide-react';
import type { StudyCard, UiLanguage, VocabularyDeck } from '../types/vocab';
import { t } from '../lib/i18n';
import {
  EndScreen,
  Floaters,
  GAME_META,
  StartScreen,
  bestKeyFor,
  distinctCards,
  loadBest,
  saveBest,
  seconds,
  shuffle,
  useFloaters,
  type GameKind,
} from './games/shared';
import { BlocksGame } from './games/BlocksGame';
import { PopGame } from './games/PopGame';

export { GAME_META, bestKeyFor, loadBest, type GameKind } from './games/shared';

/**
 * Zekimo's word games. Each one is its own idea (not a copy of another app):
 *  - Link Up: two columns, link a word to its meaning; three quick rounds against the clock.
 *  - Meteor Defense: words fall toward your base; tap the right meaning to fire at the lowest one.
 *  - Rush: 60 seconds of "right or wrong?" pairs; streaks raise your multiplier and buy time.
 *  - Word Blocks: a block puzzle; after every tray, a 3-question quiz earns power-ups and easier blocks.
 *  - Balloon Pop: balloons float up carrying meanings; pop the one that matches the word.
 */
interface GamesViewProps {
  uiLang: UiLanguage;
  deck: VocabularyDeck;
  kind: GameKind;
  cards: StudyCard[];
  onSwitch: (kind: GameKind) => void;
  onExit: () => void;
}

export function GamesView({ uiLang, deck, kind, cards, onSwitch, onExit }: GamesViewProps) {
  const pool = useMemo(() => distinctCards(cards), [cards]);
  const tooFew = pool.length < 6;
  const meta = GAME_META[kind];

  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={onExit}
          aria-label={t(uiLang, 'Back', 'Geri')}
          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-slate-500 hover:bg-slate-200/60 dark:hover:bg-slate-800 cursor-pointer"
        >
          <ArrowLeft className="h-5 w-5" strokeWidth={2.5} aria-hidden="true" />
        </button>
        <div className="min-w-0 flex-1">
          <p className="truncate text-xs font-semibold text-slate-500">{deck.title}</p>
          <h1 className="truncate text-lg font-extrabold text-slate-900 sm:text-xl dark:text-slate-100">{loc(meta.name[uiLang])}</h1>
        </div>
        <div className="flex shrink-0 gap-0.5 sm:gap-1.5">
          {(Object.keys(GAME_META) as GameKind[]).map((k) => {
            const Icon = GAME_META[k].icon;
            const on = k === kind;
            return (
              <button
                key={k}
                type="button"
                onClick={() => onSwitch(k)}
                aria-pressed={on}
                aria-label={loc(GAME_META[k].name[uiLang])}
                title={loc(GAME_META[k].name[uiLang])}
                className="flex h-8 w-8 items-center justify-center rounded-full cursor-pointer transition-transform active:scale-90 sm:h-10 sm:w-10"
                style={on ? { backgroundColor: GAME_META[k].color, color: '#fff' } : { color: GAME_META[k].color }}
              >
                <Icon className="h-4 w-4 sm:h-5 sm:w-5" strokeWidth={2.5} aria-hidden="true" />
              </button>
            );
          })}
        </div>
      </div>

      {tooFew ? (
        <div className="va-card p-6 text-center text-sm font-semibold text-slate-600 dark:text-slate-300">
          {t(uiLang, 'Needs at least 6 cards.', 'En az 6 kart gerekli.')}
        </div>
      ) : kind === 'match' ? (
        <LinkUpGame uiLang={uiLang} deckId={deck.id} cards={pool} />
      ) : kind === 'meteor' ? (
        <MeteorDefense uiLang={uiLang} deckId={deck.id} cards={pool} />
      ) : kind === 'blocks' ? (
        <BlocksGame uiLang={uiLang} deckId={deck.id} cards={pool} />
      ) : kind === 'pop' ? (
        <PopGame uiLang={uiLang} deckId={deck.id} cards={pool} />
      ) : (
        <RushGame uiLang={uiLang} deckId={deck.id} cards={pool} />
      )}
    </div>
  );
}


// ---------------------------------------------------------------------------
// LINK UP — words on the left, meanings on the right. Tap one from each side to link
// them: a line shoots across and both drop out. 3 rounds of 5 links, fastest total wins.
// A wrong link costs 2 seconds and breaks your streak.
// ---------------------------------------------------------------------------

const LINK_ROUNDS = 3;
const LINK_PAIRS = 5;
const LINK_COLORS = ['#2F9BFF', '#22C55E', '#F59E0B', '#EC4899', '#8B5CF6'];

interface LinkLine {
  id: number;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  color: string;
}

function LinkUpGame({ uiLang, deckId, cards }: { uiLang: UiLanguage; deckId: string; cards: StudyCard[] }) {
  const bestKey = bestKeyFor('match', deckId);
  const [best, setBest] = useState<number | null>(() => loadBest(bestKey));
  const [phase, setPhase] = useState<'ready' | 'play' | 'done'>('ready');
  const [rounds, setRounds] = useState<StudyCard[][]>([]);
  const [roundIdx, setRoundIdx] = useState(0);
  const [left, setLeft] = useState<StudyCard[]>([]);
  const [right, setRight] = useState<StudyCard[]>([]);
  const [linked, setLinked] = useState<Map<string, string>>(new Map()); // senseId -> color
  const [pick, setPick] = useState<{ side: 'l' | 'r'; id: string } | null>(null);
  const [wrong, setWrong] = useState<string[]>([]);
  const [lines, setLines] = useState<LinkLine[]>([]);
  const [startedAt, setStartedAt] = useState(0);
  const [penalty, setPenalty] = useState(0);
  const [now, setNow] = useState(Date.now());
  const [finalMs, setFinalMs] = useState(0);
  const [streak, setStreak] = useState(0);
  const [missed, setMissed] = useState<StudyCard[]>([]);
  const boardRef = useRef<HTMLDivElement>(null);
  const btnRefs = useRef(new Map<string, HTMLButtonElement>());
  const floaters = useFloaters();
  const lineId = useRef(1);

  const loadRound = (all: StudyCard[][], idx: number) => {
    const set = all[idx];
    setLeft(shuffle(set));
    setRight(shuffle(set));
    setLinked(new Map());
    setPick(null);
    setRoundIdx(idx);
  };

  const start = () => {
    const picked = shuffle(cards).slice(0, LINK_ROUNDS * LINK_PAIRS);
    const all = Array.from({ length: LINK_ROUNDS }, (_, i) => picked.slice(i * LINK_PAIRS, (i + 1) * LINK_PAIRS)).filter(
      (r) => r.length > 0,
    );
    setRounds(all);
    loadRound(all, 0);
    setPenalty(0);
    setStreak(0);
    setMissed([]);
    setLines([]);
    setStartedAt(Date.now());
    setNow(Date.now());
    setPhase('play');
  };

  useEffect(() => {
    if (phase !== 'play') return;
    const id = window.setInterval(() => setNow(Date.now()), 100);
    return () => window.clearInterval(id);
  }, [phase]);

  const centerOf = (key: string, side: 'l' | 'r') => {
    const el = btnRefs.current.get(key);
    const board = boardRef.current;
    if (!el || !board) return null;
    const b = board.getBoundingClientRect();
    const r = el.getBoundingClientRect();
    return { x: side === 'l' ? r.right - b.left : r.left - b.left, y: r.top - b.top + r.height / 2 };
  };

  const tryLink = (leftId: string, rightId: string) => {
    const a = centerOf(`l-${leftId}`, 'l');
    const b = centerOf(`r-${rightId}`, 'r');
    if (leftId === rightId) {
      const color = LINK_COLORS[linked.size % LINK_COLORS.length];
      const next = new Map(linked);
      next.set(leftId, color);
      setLinked(next);
      setStreak((s) => s + 1);
      if (a && b) {
        const id = lineId.current++;
        setLines((prev) => [...prev, { id, x1: a.x, y1: a.y, x2: b.x, y2: b.y, color }]);
        window.setTimeout(() => setLines((prev) => prev.filter((l) => l.id !== id)), 650);
        floaters.add(streak + 1 >= 3 ? `🔥 ${streak + 1}` : '✓', (a.x + b.x) / 2, (a.y + b.y) / 2 - 10, true);
      }
      if (next.size === left.length) {
        window.setTimeout(() => {
          if (roundIdx + 1 < rounds.length) {
            loadRound(rounds, roundIdx + 1);
          } else {
            const total = Date.now() - startedAt + penalty;
            setFinalMs(total);
            const prev = loadBest(bestKey);
            if (prev === null || total < prev) {
              saveBest(bestKey, total);
              setBest(total);
            }
            setPhase('done');
          }
        }, 450);
      }
    } else {
      setWrong([`l-${leftId}`, `r-${rightId}`]);
      setPenalty((p) => p + 2000);
      setStreak(0);
      const card = left.find((c) => c.senseId === leftId);
      if (card) setMissed((m) => (m.some((x) => x.senseId === card.senseId) ? m : [...m, card]));
      if (a && b) floaters.add('+2s', (a.x + b.x) / 2, (a.y + b.y) / 2 - 10, false);
      window.setTimeout(() => setWrong([]), 420);
    }
    setPick(null);
  };

  const tap = (side: 'l' | 'r', id: string) => {
    if (linked.has(id) || wrong.length) return;
    if (!pick || pick.side === side) {
      setPick(pick && pick.side === side && pick.id === id ? null : { side, id });
      return;
    }
    if (side === 'r') tryLink(pick.id, id);
    else tryLink(id, pick.id);
  };

  if (phase === 'ready') {
    return (
      <StartScreen
        kind="match"
        uiLang={uiLang}
        rule={t(uiLang, 'Link each word to its meaning. 3 rounds, beat the clock.', 'Her kelimeyi anlamına bağla. 3 tur, saate karşı.')}
        best={best}
        bestLabel={(v) => `${seconds(v)}s`}
        onStart={start}
      />
    );
  }
  if (phase === 'done') {
    return (
      <EndScreen
        uiLang={uiLang}
        big={`${seconds(finalMs)}s`}
        isBest={best !== null && finalMs <= best}
        bestText={`🏆 ${seconds(best ?? finalMs)}s`}
        extra={missed.length === 0 ? t(uiLang, 'No mistakes!', 'Hiç hata yok!') : undefined}
        missed={missed}
        onAgain={start}
      />
    );
  }

  const elapsed = now - startedAt + penalty;
  const renderSide = (side: 'l' | 'r', list: StudyCard[]) =>
    list.map((c) => {
      const key = `${side}-${c.senseId}`;
      const color = linked.get(c.senseId);
      const isPicked = pick?.side === side && pick.id === c.senseId;
      const isWrong = wrong.includes(key);
      return (
        <button
          key={key}
          ref={(el) => {
            if (el) btnRefs.current.set(key, el);
          }}
          type="button"
          onClick={() => tap(side, c.senseId)}
          disabled={Boolean(color)}
          className={`relative flex min-h-[58px] w-full items-center justify-center rounded-2xl border-2 border-b-4 px-3 py-2 text-center text-sm font-extrabold leading-snug transition-all duration-200 sm:text-base cursor-pointer ${
            color
              ? 'scale-90 opacity-0'
              : isWrong
                ? 'osmo-shake border-rose-400 bg-rose-50 text-rose-900 dark:bg-rose-950/60 dark:text-rose-100'
                : isPicked
                  ? '-translate-y-0.5 border-sky-400 bg-sky-50 text-sky-900 shadow-lg dark:bg-sky-950/60 dark:text-sky-100'
                  : 'border-slate-200 bg-white text-slate-900 hover:-translate-y-0.5 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100'
          }`}
          style={color ? { borderColor: color } : undefined}
        >
          {(() => {
            const text = side === 'l' ? c.promptWord : c.correctTranslation;
            // one long word (Κωνσταντινούπολη) gets smaller type instead of breaking in the middle
            const longWord = text.split(/\s+/).some((w) => w.length > 12);
            return <span className={`line-clamp-3 break-words ${longWord ? 'text-xs sm:text-sm' : ''}`}>{text}</span>;
          })()}
        </button>
      );
    });

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between text-sm font-extrabold text-slate-500">
        <span className="inline-flex items-center gap-1.5 tabular-nums">
          <Timer className="h-4 w-4" aria-hidden="true" />
          {seconds(elapsed)}s
        </span>
        <span className="flex gap-1.5" aria-label={t(uiLang, `Round ${roundIdx + 1}`, `Tur ${roundIdx + 1}`)}>
          {rounds.map((_, i) => (
            <span
              key={i}
              className={`h-2.5 w-8 rounded-full ${i < roundIdx ? 'bg-emerald-500' : i === roundIdx ? 'bg-sky-500' : 'bg-slate-300 dark:bg-slate-700'}`}
            />
          ))}
        </span>
        <span className={`tabular-nums ${streak >= 3 ? 'text-orange-500' : ''}`}>{streak >= 3 ? `🔥 ${streak}` : ''}</span>
      </div>
      <div ref={boardRef} className="relative grid grid-cols-2 gap-x-10 gap-y-2.5 sm:gap-x-16">
        <div className="space-y-2.5">{renderSide('l', left)}</div>
        <div className="space-y-2.5">{renderSide('r', right)}</div>
        <svg className="pointer-events-none absolute inset-0 h-full w-full overflow-visible" aria-hidden="true">
          {lines.map((l) => (
            <line
              key={l.id}
              x1={l.x1}
              y1={l.y1}
              x2={l.x2}
              y2={l.y2}
              stroke={l.color}
              strokeWidth="6"
              strokeLinecap="round"
              className="osmo-link-line"
            />
          ))}
        </svg>
        <Floaters items={floaters.items} />
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// METEOR DEFENSE — words fall toward your base. The lowest one is locked on; tap its
// meaning from the 4 buttons (or press 1–4) to fire. Streaks raise the multiplier,
// a wrong shot speeds that meteor up, and every landing costs a shield.
// ---------------------------------------------------------------------------

interface Meteor {
  id: number;
  card: StudyCard;
  x: number; // % from left
  y: number; // px from top
  boost: number;
}

const SHIELDS = 3;

function MeteorDefense({ uiLang, deckId, cards }: { uiLang: UiLanguage; deckId: string; cards: StudyCard[] }) {
  const bestKey = bestKeyFor('meteor', deckId);
  const arenaRef = useRef<HTMLDivElement>(null);
  const meteorsRef = useRef<Meteor[]>([]);
  const [meteors, setMeteors] = useState<Meteor[]>([]);
  const [phase, setPhase] = useState<'ready' | 'play' | 'done'>('ready');
  const [score, setScore] = useState(0);
  const [combo, setCombo] = useState(0);
  const [shields, setShields] = useState(SHIELDS);
  const [best, setBest] = useState<number | null>(() => loadBest(bestKey));
  const [beam, setBeam] = useState<{ x: number; y: number; key: number } | null>(null);
  const [booms, setBooms] = useState<{ id: number; x: number; y: number }[]>([]);
  const [hitFlash, setHitFlash] = useState(false);
  const [wrongBtn, setWrongBtn] = useState<string | null>(null);
  const [missed, setMissed] = useState<StudyCard[]>([]);
  const floaters = useFloaters();
  const s = useRef({ nextId: 1, lastSpawn: 0, lastFrame: 0, deck: [] as StudyCard[], pos: 0, score: 0, shields: SHIELDS, combo: 0 });

  const nextCard = useCallback(() => {
    const st = s.current;
    if (st.pos >= st.deck.length) {
      st.deck = shuffle(cards);
      st.pos = 0;
    }
    return st.deck[st.pos++];
  }, [cards]);

  // the locked target is the lowest meteor
  const target = meteors.reduce<Meteor | null>((low, m) => (!low || m.y > low.y ? m : low), null);
  const targetId = target?.id ?? null;
  const options = useMemo(() => {
    if (!target) return [];
    const others = shuffle(cards.filter((c) => c.senseId !== target.card.senseId)).slice(0, 3);
    return shuffle([target.card, ...others]);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [targetId]);

  const start = () => {
    s.current = { nextId: 1, lastSpawn: 0, lastFrame: 0, deck: shuffle(cards), pos: 0, score: 0, shields: SHIELDS, combo: 0 };
    meteorsRef.current = [];
    setMeteors([]);
    setScore(0);
    setCombo(0);
    setShields(SHIELDS);
    setMissed([]);
    setPhase('play');
  };

  useEffect(() => {
    if (phase !== 'play') return;
    let raf = 0;
    const loop = (time: number) => {
      const st = s.current;
      const dt = st.lastFrame ? Math.min(64, time - st.lastFrame) : 16;
      st.lastFrame = time;
      const height = arenaRef.current?.clientHeight ?? 420;
      const level = Math.floor(st.score / 80);
      const speed = 34 + Math.min(90, level * 10); // px/s
      const spawnEvery = Math.max(1500, 3600 - level * 260);
      const maxOnScreen = Math.min(4, 2 + Math.floor(level / 2));

      let next = meteorsRef.current.map((m) => ({ ...m, y: m.y + ((speed + m.boost) * dt) / 1000 }));
      const landed = next.filter((m) => m.y > height - 70);
      if (landed.length) {
        next = next.filter((m) => m.y <= height - 70);
        st.shields -= landed.length;
        st.combo = 0;
        setCombo(0);
        setShields(Math.max(0, st.shields));
        setMissed((prev) => [...prev, ...landed.map((m) => m.card)]);
        setHitFlash(true);
        window.setTimeout(() => setHitFlash(false), 250);
      }
      if (st.shields <= 0) {
        meteorsRef.current = [];
        setMeteors([]);
        const prev = loadBest(bestKey);
        if (prev === null || st.score > prev) {
          saveBest(bestKey, st.score);
          setBest(st.score);
        }
        setPhase('done');
        return;
      }
      if ((time - st.lastSpawn > spawnEvery && next.length < maxOnScreen) || next.length === 0) {
        st.lastSpawn = time;
        next.push({ id: st.nextId++, card: nextCard(), x: 14 + Math.random() * 72, y: -40, boost: 0 });
      }
      meteorsRef.current = next;
      setMeteors(next);
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [phase, nextCard, bestKey]);

  const fire = (choice: StudyCard) => {
    const tgt = meteorsRef.current.reduce<Meteor | null>((low, m) => (!low || m.y > low.y ? m : low), null);
    if (!tgt) return;
    const arenaW = arenaRef.current?.clientWidth ?? 600;
    const px = (tgt.x / 100) * arenaW;
    if (choice.senseId === tgt.card.senseId) {
      const st = s.current;
      st.combo += 1;
      const mult = Math.min(5, 1 + Math.floor(st.combo / 4));
      const gain = 10 * mult;
      st.score += gain;
      setScore(st.score);
      setCombo(st.combo);
      meteorsRef.current = meteorsRef.current.filter((m) => m.id !== tgt.id);
      setMeteors(meteorsRef.current);
      setBeam({ x: px, y: tgt.y + 18, key: Date.now() });
      const boomId = Date.now();
      setBooms((b) => [...b, { id: boomId, x: px, y: tgt.y + 18 }]);
      window.setTimeout(() => setBooms((b) => b.filter((x) => x.id !== boomId)), 500);
      window.setTimeout(() => setBeam(null), 160);
      floaters.add(mult > 1 ? `+${gain} ×${mult}` : `+${gain}`, px, Math.max(10, tgt.y - 10), true);
    } else {
      s.current.combo = 0;
      setCombo(0);
      meteorsRef.current = meteorsRef.current.map((m) => (m.id === tgt.id ? { ...m, boost: m.boost + 40 } : m));
      setWrongBtn(choice.senseId);
      window.setTimeout(() => setWrongBtn(null), 350);
      floaters.add('⚡', px, Math.max(10, tgt.y - 10), false);
    }
  };

  // keyboard 1–4
  useEffect(() => {
    if (phase !== 'play') return;
    const onKey = (e: KeyboardEvent) => {
      const n = Number(e.key);
      if (n >= 1 && n <= options.length) fire(options[n - 1]);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase, options]);

  if (phase === 'ready') {
    return (
      <StartScreen
        kind="meteor"
        uiLang={uiLang}
        rule={t(uiLang, 'Tap the meaning of the lowest word to blast it before it lands.', 'En alttaki kelimenin anlamına dokun, yere düşmeden vur.')}
        best={best}
        bestLabel={(v) => String(v)}
        onStart={start}
      />
    );
  }
  if (phase === 'done') {
    return (
      <EndScreen
        uiLang={uiLang}
        big={String(score)}
        isBest={best !== null && score >= best && score > 0}
        bestText={`🏆 ${best ?? 0}`}
        missed={missed}
        onAgain={start}
      />
    );
  }

  const mult = Math.min(5, 1 + Math.floor(combo / 4));
  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between text-sm font-extrabold">
        <span className="flex items-center gap-1" aria-label={t(uiLang, `${shields} shields`, `${shields} kalkan`)}>
          {Array.from({ length: SHIELDS }, (_, i) => (
            <Heart
              key={i}
              className={`h-5 w-5 ${i < shields ? 'text-rose-500' : 'text-slate-300 dark:text-slate-700'}`}
              fill="currentColor"
              aria-hidden="true"
            />
          ))}
        </span>
        {mult > 1 && <span className="osmo-pop rounded-full bg-orange-500 px-2.5 py-0.5 text-xs text-white">×{mult}</span>}
        <span className="text-xl font-black text-slate-900 tabular-nums dark:text-slate-100">{score}</span>
      </div>

      <div
        ref={arenaRef}
        className={`relative h-[calc(100dvh-330px)] min-h-[280px] overflow-hidden rounded-3xl bg-gradient-to-b from-[#0b1026] via-[#1b1446] to-[#3b1c5a] ${
          hitFlash ? 'osmo-shake' : ''
        }`}
      >
        <div
          className="absolute inset-0 opacity-70"
          style={{
            backgroundImage:
              'radial-gradient(1px 1px at 20% 30%, #fff 50%, transparent 51%), radial-gradient(1px 1px at 70% 20%, #fff 50%, transparent 51%), radial-gradient(1.5px 1.5px at 40% 70%, #fff 50%, transparent 51%), radial-gradient(1px 1px at 85% 60%, #fff 50%, transparent 51%), radial-gradient(1px 1px at 10% 85%, #fff 50%, transparent 51%), radial-gradient(1.5px 1.5px at 55% 45%, #fff 50%, transparent 51%)',
          }}
          aria-hidden="true"
        />
        {meteors.map((m) => {
          const locked = m.id === targetId;
          return (
            <div
              key={m.id}
              className={`absolute -translate-x-1/2 rounded-2xl px-3.5 py-2 text-sm font-black whitespace-nowrap sm:text-base ${
                locked
                  ? 'bg-gradient-to-b from-amber-200 to-orange-500 text-slate-900 shadow-[0_-14px_30px_rgba(251,146,60,0.75)] ring-2 ring-white'
                  : 'bg-gradient-to-b from-slate-300 to-slate-500 text-slate-900 opacity-80 shadow-[0_-10px_20px_rgba(148,163,184,0.4)]'
              }`}
              style={{ left: `${m.x}%`, top: m.y }}
            >
              {m.card.promptWord}
            </div>
          );
        })}
        {beam && (
          <svg key={beam.key} className="pointer-events-none absolute inset-0 h-full w-full" aria-hidden="true">
            <line x1="50%" y1="100%" x2={beam.x} y2={beam.y} stroke="#67e8f9" strokeWidth="5" strokeLinecap="round" className="osmo-beam" />
          </svg>
        )}
        {booms.map((b) => (
          <span
            key={b.id}
            className="osmo-boom pointer-events-none absolute h-16 w-16 -translate-x-1/2 -translate-y-1/2 rounded-full"
            style={{ left: b.x, top: b.y }}
            aria-hidden="true"
          />
        ))}
        {/* your base */}
        <div className="absolute inset-x-0 bottom-0 h-14 bg-gradient-to-t from-cyan-400/40 to-transparent" aria-hidden="true" />
        <div className="absolute bottom-2 left-1/2 h-8 w-14 -translate-x-1/2 rounded-t-full bg-cyan-300 shadow-[0_0_24px_rgba(103,232,249,0.9)]" aria-hidden="true" />
        <Floaters items={floaters.items} />
      </div>

      <div className="grid grid-cols-2 gap-2">
        {options.map((c, i) => (
          <button
            key={c.senseId}
            type="button"
            onClick={() => fire(c)}
            className={`va-subcard flex min-h-[54px] items-center gap-2 px-3 py-2 text-left text-sm font-extrabold transition-transform active:scale-95 sm:text-base cursor-pointer ${
              wrongBtn === c.senseId ? 'osmo-shake !border-rose-400' : ''
            }`}
          >
            <span className="hidden h-6 w-6 shrink-0 items-center justify-center rounded-md border border-slate-300 text-xs text-slate-400 sm:flex dark:border-slate-600">
              {i + 1}
            </span>
            <span className="line-clamp-2">{c.correctTranslation}</span>
          </button>
        ))}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// RUSH — 60 seconds. A word and a meaning appear: right or wrong? Answer fast.
// Every 5 in a row raises the multiplier (up to ×4); every 10 in a row adds 3 seconds.
// ---------------------------------------------------------------------------

const RUSH_SECONDS = 60;

function RushGame({ uiLang, deckId, cards }: { uiLang: UiLanguage; deckId: string; cards: StudyCard[] }) {
  const bestKey = bestKeyFor('rush', deckId);
  const [best, setBest] = useState<number | null>(() => loadBest(bestKey));
  const [phase, setPhase] = useState<'ready' | 'play' | 'done'>('ready');
  const [q, setQ] = useState<{ card: StudyCard; shown: string; isRight: boolean; key: number } | null>(null);
  const [score, setScore] = useState(0);
  const [streak, setStreak] = useState(0);
  const [answered, setAnswered] = useState(0);
  const [correct, setCorrect] = useState(0);
  const [endsAt, setEndsAt] = useState(0);
  const [now, setNow] = useState(Date.now());
  const [feedback, setFeedback] = useState<'good' | 'bad' | null>(null);
  const [bonus, setBonus] = useState(false);
  const [missed, setMissed] = useState<StudyCard[]>([]);
  const deckRef = useRef<{ list: StudyCard[]; pos: number }>({ list: [], pos: 0 });
  const stateRef = useRef({ score: 0 });

  const newQuestion = useCallback(() => {
    const d = deckRef.current;
    if (d.pos >= d.list.length) {
      d.list = shuffle(cards);
      d.pos = 0;
    }
    const card = d.list[d.pos++];
    const isRight = Math.random() < 0.5;
    let shown = card.correctTranslation;
    if (!isRight) {
      const other = cards[Math.floor(Math.random() * cards.length)];
      shown = other.senseId === card.senseId ? cards[(cards.indexOf(other) + 1) % cards.length].correctTranslation : other.correctTranslation;
    }
    setQ({ card, shown, isRight: shown === card.correctTranslation, key: Date.now() });
  }, [cards]);

  const start = () => {
    deckRef.current = { list: shuffle(cards), pos: 0 };
    stateRef.current.score = 0;
    setScore(0);
    setStreak(0);
    setAnswered(0);
    setCorrect(0);
    setMissed([]);
    setEndsAt(Date.now() + RUSH_SECONDS * 1000);
    setNow(Date.now());
    newQuestion();
    setPhase('play');
  };

  const finish = useCallback(() => {
    const final = stateRef.current.score;
    const prev = loadBest(bestKey);
    if (prev === null || final > prev) {
      saveBest(bestKey, final);
      setBest(final);
    }
    setPhase('done');
  }, [bestKey]);

  useEffect(() => {
    if (phase !== 'play') return;
    const id = window.setInterval(() => {
      const n = Date.now();
      setNow(n);
      if (n >= endsAt) finish();
    }, 100);
    return () => window.clearInterval(id);
  }, [phase, endsAt, finish]);

  const answer = useCallback(
    (sayRight: boolean) => {
      if (!q || phase !== 'play') return;
      const ok = sayRight === q.isRight;
      setAnswered((a) => a + 1);
      if (ok) {
        const nextStreak = streak + 1;
        const mult = Math.min(4, 1 + Math.floor(nextStreak / 5));
        stateRef.current.score += 10 * mult;
        setScore(stateRef.current.score);
        setStreak(nextStreak);
        setCorrect((c) => c + 1);
        if (nextStreak % 10 === 0) {
          setEndsAt((e) => e + 3000);
          setBonus(true);
          window.setTimeout(() => setBonus(false), 700);
        }
      } else {
        setStreak(0);
        setMissed((m) => (m.some((x) => x.senseId === q.card.senseId) ? m : [...m, q.card]));
      }
      setFeedback(ok ? 'good' : 'bad');
      window.setTimeout(() => setFeedback(null), 180);
      newQuestion();
    },
    [q, phase, streak, newQuestion],
  );

  useEffect(() => {
    if (phase !== 'play') return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'ArrowRight' || e.key.toLowerCase() === 'l') answer(true);
      if (e.key === 'ArrowLeft' || e.key.toLowerCase() === 'a') answer(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [phase, answer]);

  if (phase === 'ready') {
    return (
      <StartScreen
        kind="rush"
        uiLang={uiLang}
        rule={t(uiLang, 'Right or wrong? 60 seconds. Streaks multiply your score.', 'Doğru mu yanlış mı? 60 saniye. Seriler puanını katlar.')}
        best={best}
        bestLabel={(v) => String(v)}
        onStart={start}
      />
    );
  }
  if (phase === 'done') {
    return (
      <EndScreen
        uiLang={uiLang}
        big={String(score)}
        isBest={best !== null && score >= best && score > 0}
        bestText={`🏆 ${best ?? 0}`}
        extra={answered > 0 ? `${correct}/${answered} · ${Math.round((correct / answered) * 100)}%` : undefined}
        missed={missed}
        onAgain={start}
      />
    );
  }

  const left = Math.max(0, endsAt - now);
  const pct = Math.min(100, (left / (RUSH_SECONDS * 1000)) * 100);
  const mult = Math.min(4, 1 + Math.floor(streak / 5));
  return (
    <div className="space-y-4">
      <div className="flex items-center gap-3">
        <div className="h-3 flex-1 overflow-hidden rounded-full bg-slate-200 dark:bg-slate-700">
          <div
            className={`h-full rounded-full transition-[width] duration-100 ${left < 10000 ? 'bg-rose-500' : 'bg-violet-500'}`}
            style={{ width: `${pct}%` }}
          />
        </div>
        <span className={`w-12 text-right text-sm font-black tabular-nums ${bonus ? 'osmo-pop text-emerald-500' : 'text-slate-500'}`}>
          {bonus ? '+3s' : `${Math.ceil(left / 1000)}s`}
        </span>
      </div>
      <div className="flex items-center justify-between">
        <span className="text-3xl font-black text-slate-900 tabular-nums dark:text-slate-100">{score}</span>
        <span className="flex items-center gap-2 text-sm font-extrabold">
          {streak >= 3 && <span className="text-orange-500">🔥 {streak}</span>}
          {mult > 1 && <span className="rounded-full bg-violet-500 px-2.5 py-0.5 text-xs text-white">×{mult}</span>}
        </span>
      </div>

      {q && (
        <div
          key={q.key}
          className={`osmo-card-in va-card flex min-h-[220px] flex-col items-center justify-center gap-3 p-6 text-center transition-colors ${
            feedback === 'good' ? '!border-emerald-400' : feedback === 'bad' ? 'osmo-shake !border-rose-400' : ''
          }`}
        >
          <p className="text-4xl font-black text-slate-900 sm:text-5xl dark:text-slate-100">{q.card.promptWord}</p>
          <p className="text-2xl font-black text-slate-400" aria-hidden="true">
            =
          </p>
          <p className="text-xl font-extrabold text-slate-700 sm:text-2xl dark:text-slate-200">{q.shown}</p>
        </div>
      )}

      <div className="grid grid-cols-2 gap-3">
        <button
          type="button"
          onClick={() => answer(false)}
          aria-label={t(uiLang, 'Wrong', 'Yanlış')}
          className="flex h-20 items-center justify-center rounded-3xl border-b-4 border-rose-700 bg-rose-500 text-white shadow-lg transition-transform active:translate-y-1 active:border-b-0 cursor-pointer"
        >
          <X className="h-10 w-10" strokeWidth={3.5} aria-hidden="true" />
        </button>
        <button
          type="button"
          onClick={() => answer(true)}
          aria-label={t(uiLang, 'Right', 'Doğru')}
          className="flex h-20 items-center justify-center rounded-3xl border-b-4 border-emerald-700 bg-emerald-500 text-white shadow-lg transition-transform active:translate-y-1 active:border-b-0 cursor-pointer"
        >
          <Check className="h-10 w-10" strokeWidth={3.5} aria-hidden="true" />
        </button>
      </div>
      <p className="hidden text-center text-xs font-bold text-slate-400 sm:block">← ✗ · ✓ →</p>
    </div>
  );
}
