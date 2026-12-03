import { loc } from '../lib/locale';
import { useMemo, useState, type CSSProperties, type ReactNode } from 'react';
import { motion, useDragControls } from 'motion/react';
import {
  BicepsFlexed,
  Bone,
  BookOpen,
  GraduationCap,
  Check,
  ChevronRight,
  Eye,
  EyeOff,
  Flame,
  GripVertical,
  Layers,
  Pencil,
  Play,
  Plus,
  Target,
  X,
} from 'lucide-react';
import type {
  DailyStat,
  RawVocabEntry,
  SrsStateRecord,
  StudyDirection,
  UiLanguage,
  UserProfile,
  VocabularyDeck,
} from '../types/vocab';
import { t } from '../lib/i18n';
import { getStreakRequirement } from '../lib/xp';
import { dateKey } from '../services/vocabStore';
import { usePrefs } from '../lib/prefs';
import { COURSE_POSTERS } from './CoursePosters';
import { KANA_DECK_ID, isReadingKind, isScriptLanguage } from '../lib/scriptCourses';
import { COURSE_ICON, deckIconUrl, iconUrl, pin, pinKey, unpin, usePins } from '../lib/pins';

export type CourseId = 'es' | 'ja' | 'kana' | 'kanji' | 'radicals' | 'fr' | 'de' | 'it' | 'pt' | 'ru' | 'el' | 'ar' | 'hi' | 'ko' | 'zh' | 'en';

export interface CourseDef {
  id: CourseId;
  title: { en: string; tr: string };
  tagline: { en: string; tr: string };
  glyph: string;
  bg: string;
  ink: string;
  shape: string;
  direction: StudyDirection;
  art: (shape: string) => ReactNode;
  /** Courses that are really one big deck (Kanji, Radicals) open that deck */
  deckId?: string;
  /** What the course counts: words, kanji, radicals */
  unit?: { en: string; tr: string };
}

/**
 * Card background: a loose scatter of the language's own letters (¿ ñ for Spanish,
 * kana for Japanese …) instead of abstract shapes. Positions are fixed so it never jumps.
 */
const LETTER_SLOTS = [
  { x: 250, y: 92, size: 86, rotate: -10 },
  { x: 345, y: 70, size: 58, rotate: 12 },
  { x: 300, y: 190, size: 74, rotate: 8 },
  { x: 380, y: 160, size: 46, rotate: -14 },
  { x: 190, y: 228, size: 44, rotate: 16 },
  { x: 205, y: 40, size: 40, rotate: 6 },
  { x: 378, y: 245, size: 50, rotate: -6 },
];

function letterArt(chars: string[]) {
  return function LetterArt(shape: string) {
    return (
      <svg viewBox="0 0 400 260" className="absolute inset-0 h-full w-full" aria-hidden="true">
        {chars.slice(0, LETTER_SLOTS.length).map((ch, i) => {
          const slot = LETTER_SLOTS[i];
          return (
            <text
              key={i}
              x={slot.x}
              y={slot.y}
              fontSize={slot.size}
              fontWeight={900}
              textAnchor="middle"
              transform={`rotate(${slot.rotate} ${slot.x} ${slot.y})`}
              style={{ fill: shape, fontFamily: COURSE_GLYPH_FONT }}
            >
              {ch}
            </text>
          );
        })}
      </svg>
    );
  };
}

/** Big chunky glyphs; CJK falls back to the system's Japanese/Korean fonts. */
export const COURSE_GLYPH_FONT =
  "'Nunito', 'Hiragino Sans', 'Noto Sans JP', 'Noto Sans KR', 'Apple SD Gothic Neo', system-ui, sans-serif";

// Course colours are CSS variables on each card, so every theme can restyle the cards.
export const COURSES: CourseDef[] = [
  {
    id: 'es',
    title: { en: 'Spanish', tr: 'İspanyolca' },
    tagline: { en: 'Vocabulary', tr: 'Kelime' },
    glyph: 'ñ',
    bg: '#FFC86B',
    ink: '#7A3A12',
    shape: '#F5AE45',
    direction: 'es-en',
    art: letterArt(['¿', 'á', '¡', 'é', 'ü', 'ó', 'll']),
  },
  {
    id: 'ja',
    title: { en: 'Japanese', tr: 'Japonca' },
    tagline: { en: 'Words', tr: 'Kelimeler' },
    glyph: '日',
    bg: '#FF9AA2',
    ink: '#7A1626',
    shape: '#F57F8A',
    direction: 'ja-en',
    art: letterArt(['あ', '語', 'カ', '本', 'ん', '字', 'ツ']),
  },
  {
    id: 'kana',
    title: { en: 'Kana', tr: 'Kana' },
    tagline: { en: 'Read hiragana & katakana', tr: 'Hiragana ve katakana oku' },
    glyph: 'あ',
    bg: '#FFD1DC',
    ink: '#7A1638',
    shape: '#F7B3C4',
    direction: 'ja-en',
    art: letterArt(['あ', 'ア', 'か', 'ツ', 'ね', 'シ', 'ん']),
    deckId: KANA_DECK_ID,
    unit: { en: 'cards', tr: 'kart' },
  },
  {
    id: 'kanji',
    title: { en: 'Kanji', tr: 'Kanji' },
    tagline: { en: 'Japanese characters', tr: 'Japonca karakterler' },
    glyph: '字',
    bg: '#C9B6FF',
    ink: '#33186E',
    shape: '#B49CF5',
    direction: 'ja-en',
    art: letterArt(['山', '川', '木', '火', '水', '月', '人']),
    deckId: 'deck-official-ja-kanji',
    unit: { en: 'kanji', tr: 'kanji' },
  },
  {
    id: 'radicals',
    title: { en: 'Radicals', tr: 'Radikaller' },
    tagline: { en: 'The parts kanji are built from', tr: 'Kanjiyi oluşturan parçalar' },
    glyph: '部',
    bg: '#86E3D2',
    ink: '#0B4A42',
    shape: '#62CFBC',
    direction: 'ja-en',
    art: letterArt(['亻', '扌', '艹', '辶', '宀', '忄', '口']),
    deckId: 'deck-official-ja-radicals',
    unit: { en: 'radicals', tr: 'radikal' },
  },
  {
    id: 'fr',
    title: { en: 'French', tr: 'Fransızca' },
    tagline: { en: 'Beginner to advanced', tr: 'Başlangıçtan ileriye' },
    glyph: 'é',
    bg: '#8FC5FF',
    ink: '#0E3A73',
    shape: '#6DAEF5',
    direction: 'fr-en',
    art: letterArt(['ç', 'è', 'œ', 'à', 'ê', 'ô', 'ï']),
  },
  {
    id: 'de',
    title: { en: 'German', tr: 'Almanca' },
    tagline: { en: 'Beginner to advanced', tr: 'Başlangıçtan ileriye' },
    glyph: 'ß',
    bg: '#FFD66B',
    ink: '#5A3B00',
    shape: '#F2BF3F',
    direction: 'de-en',
    art: letterArt(['ä', 'ö', 'ü', 'ß', 'sch', 'ei', 'ch']),
  },
  {
    id: 'it',
    title: { en: 'Italian', tr: 'İtalyanca' },
    tagline: { en: 'Beginner to advanced', tr: 'Başlangıçtan ileriye' },
    glyph: 'è',
    bg: '#9EE0A8',
    ink: '#14532D',
    shape: '#7CCB88',
    direction: 'it-en',
    art: letterArt(['à', 'gli', 'ò', 'ù', 'ì', 'gn', 'zz']),
  },
  {
    id: 'pt',
    title: { en: 'Portuguese', tr: 'Portekizce' },
    tagline: { en: 'Beginner to advanced', tr: 'Başlangıçtan ileriye' },
    glyph: 'ã',
    bg: '#FFB3A1',
    ink: '#7A2412',
    shape: '#F5957F',
    direction: 'pt-en',
    art: letterArt(['ç', 'õ', 'ê', 'lh', 'nh', 'á', 'ô']),
  },
  {
    id: 'ru',
    title: { en: 'Russian', tr: 'Rusça' },
    tagline: { en: 'Alphabet & first words', tr: 'Alfabe ve ilk kelimeler' },
    glyph: 'Я',
    bg: '#B9D4FF',
    ink: '#14336E',
    shape: '#9BBFF7',
    direction: 'ru-en',
    art: letterArt(['Я', 'Ж', 'Д', 'Ш', 'Ю', 'Ф', 'Ы']),
    unit: { en: 'cards', tr: 'kart' },
  },
  {
    id: 'el',
    title: { en: 'Greek', tr: 'Yunanca' },
    tagline: { en: 'Alphabet, modern & ancient', tr: 'Alfabe, modern ve antik' },
    glyph: 'Ω',
    bg: '#A9E4F2',
    ink: '#0B4A5E',
    shape: '#8AD3E6',
    direction: 'el-en',
    art: letterArt(['Ω', 'λ', 'Σ', 'φ', 'π', 'Δ', 'ψ']),
    unit: { en: 'cards', tr: 'kart' },
  },
  {
    id: 'ar',
    title: { en: 'Arabic', tr: 'Arapça' },
    tagline: { en: 'Alphabet & first words', tr: 'Alfabe ve ilk kelimeler' },
    glyph: 'ع',
    bg: '#BFE8C6',
    ink: '#14532D',
    shape: '#A2D9AB',
    direction: 'ar-en',
    art: letterArt(['ع', 'ب', 'ش', 'ق', 'ك', 'م', 'ي']),
    unit: { en: 'cards', tr: 'kart' },
  },
  {
    id: 'hi',
    title: { en: 'Hindi', tr: 'Hintçe' },
    tagline: { en: 'Devanagari & first words', tr: 'Devanagari ve ilk kelimeler' },
    glyph: 'अ',
    bg: '#FFD9A8',
    ink: '#7A3D0A',
    shape: '#F7C488',
    direction: 'hi-en',
    art: letterArt(['अ', 'क', 'ह', 'म', 'ज', 'न', 'स']),
    unit: { en: 'cards', tr: 'kart' },
  },
  {
    id: 'ko',
    title: { en: 'Korean', tr: 'Korece' },
    tagline: { en: 'Hangul & first words', tr: 'Hangul ve ilk kelimeler' },
    glyph: '한',
    bg: '#D9C8FF',
    ink: '#3B1D7A',
    shape: '#C4AEF7',
    direction: 'ko-en',
    art: letterArt(['한', 'ㄱ', 'ㅏ', '글', 'ㅎ', 'ㅂ', '요']),
    unit: { en: 'cards', tr: 'kart' },
  },
  {
    id: 'zh',
    title: { en: 'Chinese', tr: 'Çince' },
    tagline: { en: 'Pinyin, characters & first words', tr: 'Pinyin, karakterler ve ilk kelimeler' },
    glyph: '中',
    bg: '#FFB8B0',
    ink: '#7A1410',
    shape: '#F79C92',
    direction: 'zh-en',
    art: letterArt(['中', '好', '人', '水', '大', '学', '字']),
    unit: { en: 'cards', tr: 'kart' },
  },
  {
    id: 'en',
    title: { en: 'English', tr: 'İngilizce' },
    tagline: { en: 'Vocabulary', tr: 'Kelime' },
    glyph: 'Aa',
    bg: '#A8E37E',
    ink: '#24520E',
    shape: '#8CD25E',
    direction: 'en-tr',
    art: letterArt(['W', 'th', 'Q', '&', 'k', 'y', 'sh']),
  },
];

export function courseIdForDirection(direction: StudyDirection): CourseId {
  const [a, b] = direction.split('-');
  for (const lang of [a, b]) {
    if (lang === 'es' || lang === 'ja' || lang === 'fr' || lang === 'de' || lang === 'it' || lang === 'pt') return lang;
    if (isScriptLanguage(lang)) return lang as CourseId;
  }
  return 'en';
}

const HOME_LAYOUT_KEY = 'vocabarena_home_layout_v1';

interface HomeLayout {
  order: CourseId[];
  hidden: CourseId[];
}

function loadLayout(): HomeLayout {
  const fallback: HomeLayout = { order: COURSES.map((c) => c.id), hidden: [] };
  try {
    const raw = localStorage.getItem(HOME_LAYOUT_KEY);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as Partial<HomeLayout>;
    const known = new Set<CourseId>(fallback.order);
    const order = (parsed.order ?? []).filter((id): id is CourseId => known.has(id as CourseId));
    for (const id of fallback.order) if (!order.includes(id)) order.push(id);
    const hidden = (parsed.hidden ?? []).filter((id): id is CourseId => known.has(id as CourseId));
    return { order, hidden };
  } catch {
    return fallback;
  }
}

function saveLayout(layout: HomeLayout) {
  try {
    localStorage.setItem(HOME_LAYOUT_KEY, JSON.stringify(layout));
  } catch {
    // storage unavailable — layout stays for this session only
  }
}

export function courseMatchesEntry(id: CourseId, e: RawVocabEntry): boolean {
  if (id === 'en') {
    return (e.language === 'en' && e.target_language === 'tr') || (e.language === 'tr' && e.target_language === 'en');
  }
  if (id === 'ja' || id === 'kana' || id === 'kanji' || id === 'radicals') {
    if (e.language !== 'ja') return false;
    const kind = e.entry_kind ?? 'vocab';
    if (id === 'kana') return isReadingKind(kind);
    return id === 'ja' ? kind === 'vocab' : id === 'kanji' ? kind === 'kanji' : kind === 'radical';
  }
  return e.language === id;
}

function courseVars(bg: string, ink: string, shape: string): CSSProperties {
  return { '--c-bg': bg, '--c-ink': ink, '--c-shape': shape } as CSSProperties;
}

interface HomeViewProps {
  profile: UserProfile;
  uiLang: UiLanguage;
  entries: RawVocabEntry[];
  srsMap: Record<string, SrsStateRecord>;
  todayStat?: DailyStat;
  dailyStats: Record<string, DailyStat>;
  streak: number;
  loadingCourses: CourseId[];
  onStartCourse: (direction: StudyDirection, deckId?: string) => void;
  onBrowseCourse: (id: CourseId) => void;
  onContinue: () => void;
  onOpenDecks: () => void;
  onOpenSocial: () => void;
  onOpenProgress: () => void;
  onOpenAdd: () => void;
  /** Your decks (made by you or added from Community) that can be pinned to Home */
  decks: VocabularyDeck[];
  onStartDeck: (deck: VocabularyDeck) => void;
}

export function HomeView({
  profile,
  uiLang,
  entries,
  srsMap,
  todayStat,
  dailyStats,
  streak,
  loadingCourses,
  onStartCourse,
  onBrowseCourse,
  onContinue,
  onOpenProgress,
  onOpenAdd,
  onOpenSocial,
  decks,
  onStartDeck,
}: HomeViewProps) {
  const pins = usePins();
  const [picking, setPicking] = useState(false);
  const [layout, setLayout] = useState<HomeLayout>(() => loadLayout());
  const [editing, setEditing] = useState(false);
  const { courseArt } = usePrefs();

  const updateLayout = (next: HomeLayout) => {
    setLayout(next);
    saveLayout(next);
  };

  const wordCounts = useMemo(() => {
    const counts = Object.fromEntries(COURSES.map((c) => [c.id, new Set<string>()])) as Record<CourseId, Set<string>>;
    // One pass: each entry belongs to at most one course
    for (const e of entries) {
      let id: CourseId | null = null;
      if (e.language === 'ja') {
        const kind = e.entry_kind ?? 'vocab';
        id = kind === 'kanji' ? 'kanji' : kind === 'radical' ? 'radicals' : isReadingKind(kind) ? 'kana' : 'ja';
      } else if ((e.language === 'en' && e.target_language === 'tr') || (e.language === 'tr' && e.target_language === 'en')) {
        id = 'en';
      } else if (e.language in counts) {
        id = e.language as CourseId;
      }
      if (id && counts[id]) counts[id].add(`${e.entry_kind ?? ''}|${e.canonical_word.trim().toLowerCase()}|${e.hiragana ?? ''}`);
    }
    return Object.fromEntries(COURSES.map((c) => [c.id, counts[c.id].size])) as Record<CourseId, number>;
  }, [entries]);

  const learnedCounts = useMemo(() => {
    const result = Object.fromEntries(COURSES.map((c) => [c.id, 0])) as Record<CourseId, number>;
    for (const key of Object.keys(srsMap)) {
      const dir = key.split(':')[0] ?? '';
      const [a, b] = dir.split('-');
      if (a === 'es' || b === 'es') result.es++;
      else if (a === 'ja' || b === 'ja') {
        if (key.includes('ja-kanji-')) result.kanji++;
        else if (key.includes('ja-radical-')) result.radicals++;
        else if (/:ja-[lr]-/.test(key)) result.kana++;
        else result.ja++;
      }
      else if (a === 'fr' || b === 'fr') result.fr++;
      else if (a === 'de' || b === 'de') result.de++;
      else if (a === 'it' || b === 'it') result.it++;
      else if (a === 'pt' || b === 'pt') result.pt++;
      else if (isScriptLanguage(a) && a in result) result[a as CourseId]++;
      else if (isScriptLanguage(b) && b in result) result[b as CourseId]++;
      else if ((a === 'en' && b === 'tr') || (a === 'tr' && b === 'en')) result.en++;
    }
    return result;
  }, [srsMap]);

  const orderedCourses = layout.order
    .map((id) => COURSES.find((c) => c.id === id)!)
    .filter(Boolean)
    .filter((c) => editing || !layout.hidden.includes(c.id));

  // Drag to reorder: while a card is dragged over another, it takes that card's place
  // and the rest slide aside (motion's layout animation). Saved when the drag ends.
  const dragOver = (draggedId: CourseId, overId: CourseId) => {
    if (draggedId === overId) return;
    setLayout((prev) => {
      const order = prev.order.filter((id) => id !== draggedId);
      order.splice(order.indexOf(overId) + (prev.order.indexOf(draggedId) < prev.order.indexOf(overId) ? 1 : 0), 0, draggedId);
      return { ...prev, order };
    });
  };
  const dragEnd = () => setLayout((prev) => (saveLayout(prev), prev));

  const toggleHidden = (id: CourseId) => {
    const hidden = layout.hidden.includes(id) ? layout.hidden.filter((h) => h !== id) : [...layout.hidden, id];
    updateLayout({ ...layout, hidden });
  };

  const dailyThreshold = getStreakRequirement(profile.daily_goal);
  const uniqueToday = todayStat?.unique_words_studied ?? 0;
  const goalDoneToday = Boolean(todayStat?.goal_completed);
  const dailyPct = Math.min(100, Math.round((uniqueToday / Math.max(1, dailyThreshold)) * 100));

  const week = useMemo(() => {
    const locale = uiLang === 'tr' ? 'tr-TR' : 'en-US';
    return Array.from({ length: 7 }, (_, i) => {
      const d = new Date();
      d.setDate(d.getDate() - (6 - i));
      const key = dateKey(d);
      const stat = dailyStats[key];
      return {
        key,
        label: d.toLocaleDateString(locale, { weekday: 'narrow' }),
        done: Boolean(stat?.goal_completed),
        studied: (stat?.unique_words_studied ?? 0) > 0,
        isToday: i === 6,
      };
    });
  }, [dailyStats, uiLang]);

  const sidePanel = (
    <div className="space-y-4">
      {/* Streak */}
      <button type="button" onClick={onOpenProgress} className="va-card block w-full p-4 text-left cursor-pointer">
        <div className="flex items-center gap-3">
          <Flame
            className={`h-9 w-9 ${goalDoneToday ? 'text-orange-500' : 'text-slate-300 dark:text-slate-600'}`}
            fill="currentColor"
            aria-hidden="true"
          />
          <p
            className="text-3xl font-black leading-none text-slate-900 dark:text-slate-100 tabular-nums"
            aria-label={t(uiLang, `${streak} day streak`, `${streak} günlük seri`)}
          >
            {streak}
          </p>
          {goalDoneToday && <Check className="ml-auto h-6 w-6 text-emerald-500" strokeWidth={3} aria-hidden="true" />}
        </div>
        <ol className="mt-4 flex justify-between" aria-label={t(uiLang, 'Last 7 days', 'Son 7 gün')}>
          {week.map((day) => (
            <li key={day.key} className="flex flex-col items-center gap-1">
              <span
                className={`flex h-8 w-8 items-center justify-center rounded-full border-2 text-xs font-black ${
                  day.done
                    ? 'border-orange-500 bg-orange-500 text-white'
                    : day.studied
                      ? 'border-orange-300 text-orange-500'
                      : 'border-slate-200 text-slate-300 dark:border-slate-700 dark:text-slate-600'
                }`}
              >
                {day.done ? <Check className="h-4 w-4" strokeWidth={3.5} aria-hidden="true" /> : day.studied ? '•' : ''}
              </span>
              <span className={`text-xs font-extrabold ${day.isToday ? 'text-orange-500' : 'text-slate-400'}`}>
                {day.label}
              </span>
            </li>
          ))}
        </ol>
      </button>

    </div>
  );

  // The one thing to do today: big, first, and the only bright button on the page
  const current = COURSES.find((c) => c.id === courseIdForDirection(profile.preferred_direction)) ?? COURSES[0];
  const hero = (
    <section className="va-card p-4 sm:p-6">
      <div className="flex items-center gap-4">
        <img src={iconUrl(COURSE_ICON[current.id])} alt="" className="h-14 w-14 shrink-0 sm:h-20 sm:w-20" />
        <div className="min-w-0 flex-1">
          <p className="flex items-center gap-2 truncate text-xl font-black text-slate-900 sm:text-3xl dark:text-slate-100">
            {loc(current.title[uiLang])}
            {goalDoneToday && <Check className="h-6 w-6 shrink-0 text-emerald-500" strokeWidth={3} aria-hidden="true" />}
          </p>
          <div className="mt-2 flex items-center gap-3">
            <div className="h-3 flex-1 overflow-hidden rounded-full bg-slate-200 dark:bg-slate-700">
              <div
                className="va-accent-bg h-full rounded-full transition-[width] duration-500"
                style={{ width: `${Math.max(dailyPct, 4)}%` }}
              />
            </div>
            <span className="shrink-0 text-sm font-extrabold text-slate-500 tabular-nums">
              {Math.min(uniqueToday, dailyThreshold)}/{dailyThreshold}
            </span>
          </div>
        </div>
        <button
          type="button"
          onClick={onContinue}
          className="va-btn-primary hidden shrink-0 items-center justify-center gap-2 px-7 py-4 text-base font-black uppercase tracking-wide sm:inline-flex cursor-pointer"
        >
          <Play className="h-5 w-5" fill="currentColor" aria-hidden="true" />
          {uniqueToday > 0 ? t(uiLang, 'Keep going', 'Devam et') : t(uiLang, 'Start', 'Başla')}
        </button>
      </div>
      <button
        type="button"
        onClick={onContinue}
        className="va-btn-primary mt-4 inline-flex w-full items-center justify-center gap-2 px-4 py-3 text-sm font-black uppercase tracking-wide sm:hidden cursor-pointer"
      >
        <Play className="h-4 w-4" fill="currentColor" aria-hidden="true" />
        {uniqueToday > 0 ? t(uiLang, 'Keep going', 'Devam et') : t(uiLang, 'Start', 'Başla')}
      </button>
    </section>
  );

  // Home is only what you pinned: filled tiles start that course or deck, empty tiles add one
  const pinnedItems = pins
    .map((key) => {
      const [kind, ...rest] = key.split(':');
      const id = rest.join(':');
      if (kind === 'course') {
        const course = COURSES.find((c) => c.id === id);
        return course ? { key, kind: 'course' as const, course } : null;
      }
      const deck = decks.find((d) => d.id === id);
      return deck ? { key, kind: 'deck' as const, deck } : null;
    })
    .filter((x): x is NonNullable<typeof x> => Boolean(x));
  const slotCount = pinnedItems.length + 1 + ((pinnedItems.length + 1) % 2);
  const unpinnedCourses = COURSES.filter((c) => !pins.includes(pinKey('course', c.id)));
  const unpinnedDecks = decks.filter((d) => !pins.includes(pinKey('deck', d.id)));

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-8 lg:grid-cols-[minmax(0,1fr)_300px]">
      <div className="min-w-0 space-y-4 sm:space-y-6">
        {hero}
        <div className="hidden sm:block lg:hidden">{sidePanel}</div>
        <div className="flex items-center justify-between gap-3">
          <h1 className="text-lg text-slate-900 sm:text-2xl dark:text-slate-100">{t(uiLang, 'Your courses', 'Kursların')}</h1>
          <button
            type="button"
            onClick={onOpenAdd}
            className="va-btn-secondary inline-flex items-center gap-1 px-3.5 py-1.5 text-sm cursor-pointer va-radius-sm"
          >
            <Plus className="h-4 w-4" strokeWidth={3} aria-hidden="true" />
            {t(uiLang, 'Add', 'Ekle')}
          </button>
        </div>
        {pinnedItems.length === 0 && (
          <div className="va-card space-y-3 p-4">
            <p className="text-sm font-semibold text-slate-700 dark:text-slate-200">
              {t(uiLang, 'Keep your favourite courses here. Tap one to add it:', 'Sık kullandığın kursları burada tut. Eklemek için birine dokun:')}
            </p>
            <div className="flex flex-wrap gap-2">
              {COURSES.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => pin(pinKey('course', c.id))}
                  className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white/70 py-1 pl-1 pr-3 text-xs font-bold text-slate-700 hover:border-[var(--va-accent)] dark:border-slate-700 dark:bg-slate-900/60 dark:text-slate-200 cursor-pointer"
                >
                  <img src={iconUrl(COURSE_ICON[c.id])} alt="" className="h-6 w-6" />
                  {loc(c.title[uiLang])}
                </button>
              ))}
            </div>
          </div>
        )}
        {/* the "+" boxes are always there, even before anything is pinned */}
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4">
          {Array.from({ length: slotCount }, (_, i) => {
            const item = pinnedItems[i];
            if (!item) {
              return (
                <button
                  key={`empty-${i}`}
                  type="button"
                  onClick={() => setPicking(true)}
                  aria-label={t(uiLang, 'Add to Home', 'Ana sayfaya ekle')}
                  className="osmo-slot flex aspect-square items-center justify-center rounded-3xl border-2 border-dashed border-slate-300/80 text-slate-400 transition-colors hover:border-[var(--va-accent)] hover:text-[var(--va-accent)] cursor-pointer dark:border-slate-600"
                >
                  <Plus className="h-10 w-10" strokeWidth={2.5} aria-hidden="true" />
                </button>
              );
            }
            const title = item.kind === 'course' ? loc(item.course.title[uiLang]) : item.deck.title;
            const icon = item.kind === 'course' ? iconUrl(COURSE_ICON[item.course.id]) : deckIconUrl(item.deck.id);
            const sub =
              item.kind === 'course'
                ? `${(wordCounts[item.course.id] ?? 0).toLocaleString(uiLang === 'tr' ? 'tr-TR' : 'en-US')}`
                : `${item.deck.sense_ids.length}`;
            const loading = item.kind === 'course' && loadingCourses.includes(item.course.id);
            return (
              <div key={item.key} className="group relative">
                <button
                  type="button"
                  disabled={loading}
                  onClick={() =>
                    item.kind === 'course' ? onStartCourse(item.course.direction, item.course.deckId) : onStartDeck(item.deck)
                  }
                  className="va-card flex aspect-square w-full flex-col items-center justify-center gap-2 p-3 text-center transition-transform hover:-translate-y-1 active:scale-95 cursor-pointer"
                >
                  <img src={icon} alt="" className="h-14 w-14 sm:h-16 sm:w-16" draggable={false} />
                  <span className="line-clamp-2 text-base font-extrabold text-slate-900 sm:text-lg dark:text-slate-100">{title}</span>
                  <span className="inline-flex items-center gap-1 text-xs font-bold text-slate-500">
                    <Layers className="h-3.5 w-3.5" aria-hidden="true" />
                    {loading ? '…' : sub}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => unpin(item.key)}
                  aria-label={t(uiLang, `Remove ${title} from Home`, `${title} ana sayfadan kaldır`)}
                  title={t(uiLang, 'Remove from Home', 'Ana sayfadan kaldır')}
                  className="absolute right-2 top-2 flex h-7 w-7 items-center justify-center rounded-full bg-slate-900/10 text-slate-500 opacity-70 transition-opacity hover:bg-rose-500 hover:text-white group-hover:opacity-100 cursor-pointer dark:bg-white/10"
                >
                  <X className="h-4 w-4" strokeWidth={3} aria-hidden="true" />
                </button>
              </div>
            );
          })}
        </div>

        <button
          type="button"
          onClick={onOpenSocial}
          className="va-card flex w-full items-center gap-3 p-4 text-left cursor-pointer"
        >
          <img src={iconUrl('1f4da')} alt="" className="h-11 w-11 shrink-0" />
          <span className="min-w-0 flex-1">
            <span className="block font-extrabold text-slate-900 dark:text-slate-100">{t(uiLang, 'Library', 'Kütüphane')}</span>
            <span className="mt-0.5 flex items-center gap-2" aria-hidden="true">
              <img src={iconUrl('1f9b4')} alt="" className="h-4 w-4" />
              <img src={iconUrl('1f4aa')} alt="" className="h-4 w-4" />
              <img src={iconUrl('1f52c')} alt="" className="h-4 w-4" />
              <img src={iconUrl('1f393')} alt="" className="h-4 w-4" />
            </span>
          </span>
          <ChevronRight className="h-5 w-5 text-slate-400" aria-hidden="true" />
        </button>
      </div>

      {picking && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/50 p-3 backdrop-blur-sm sm:items-center"
          onClick={() => setPicking(false)}
          role="presentation"
        >
          <div
            role="dialog"
            aria-label={t(uiLang, 'Add to Home', 'Ana sayfaya ekle')}
            className="va-modal osmo-card-in max-h-[80dvh] w-full max-w-md overflow-y-auto p-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-3 flex items-center justify-between">
              <Plus className="h-6 w-6 va-accent-text" strokeWidth={3} aria-hidden="true" />
              <button
                type="button"
                onClick={() => setPicking(false)}
                aria-label={t(uiLang, 'Close', 'Kapat')}
                className="flex h-9 w-9 items-center justify-center rounded-full text-slate-500 hover:bg-slate-200/60 cursor-pointer dark:hover:bg-slate-800"
              >
                <X className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>
            <ul className="grid grid-cols-3 gap-2">
              {[
                ...unpinnedCourses.map((c) => ({ key: pinKey('course', c.id), title: loc(c.title[uiLang]), icon: iconUrl(COURSE_ICON[c.id]) })),
                ...unpinnedDecks.map((d) => ({ key: pinKey('deck', d.id), title: d.title, icon: deckIconUrl(d.id) })),
              ].map((opt) => (
                <li key={opt.key}>
                  <button
                    type="button"
                    onClick={() => {
                      pin(opt.key);
                      setPicking(false);
                    }}
                    className="va-subcard flex w-full flex-col items-center gap-1.5 p-3 text-center transition-transform active:scale-95 cursor-pointer"
                  >
                    <img src={opt.icon} alt="" className="h-10 w-10" />
                    <span className="line-clamp-2 text-xs font-extrabold text-slate-900 dark:text-slate-100">{opt.title}</span>
                  </button>
                </li>
              ))}
            </ul>
            <div className="mt-3 grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => {
                  setPicking(false);
                  onOpenSocial();
                }}
                className="va-btn-secondary inline-flex items-center justify-center gap-2 px-3 py-2.5 text-sm font-bold cursor-pointer"
              >
                <BookOpen className="h-4 w-4" aria-hidden="true" />
                {t(uiLang, 'Library', 'Kütüphane')}
              </button>
              <button
                type="button"
                onClick={() => {
                  setPicking(false);
                  onOpenAdd();
                }}
                className="va-btn-secondary inline-flex items-center justify-center gap-2 px-3 py-2.5 text-sm font-bold cursor-pointer"
              >
                <Pencil className="h-4 w-4" aria-hidden="true" />
                {t(uiLang, 'Make a deck', 'Deste yap')}
              </button>
            </div>
          </div>
        </div>
      )}

      <aside className="hidden lg:block">
        <div className="sticky top-8">{sidePanel}</div>
      </aside>
    </div>
  );
}


function CourseTile({
  id,
  index,
  editing,
  hidden,
  style,
  children,
  onDragOver,
  onDragEnd,
  onToggleHidden,
  onBrowse,
  hideLabel,
  dragLabel,
  browseLabel,
}: {
  id: CourseId;
  index: number;
  editing: boolean;
  hidden: boolean;
  style: CSSProperties;
  children: ReactNode;
  onDragOver: (draggedId: CourseId, overId: CourseId) => void;
  onDragEnd: () => void;
  onToggleHidden: () => void;
  onBrowse: () => void;
  hideLabel: string;
  dragLabel: string;
  browseLabel: string;
}) {
  const controls = useDragControls();
  const [dragging, setDragging] = useState(false);

  return (
    <motion.div
      layout
      data-course-id={id}
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: hidden ? 0.45 : 1, y: 0 }}
      transition={{ layout: { type: 'spring', stiffness: 420, damping: 34 }, delay: index * 0.04 }}
      drag={editing}
      dragControls={controls}
      dragListener={false}
      dragSnapToOrigin
      dragElastic={0.12}
      whileDrag={{ scale: 1.04, zIndex: 20, rotate: 1.5 }}
      onDragStart={() => setDragging(true)}
      onDrag={(event) => {
        const e = event as PointerEvent;
        const under = document
          .elementsFromPoint(e.clientX, e.clientY)
          .map((el) => (el as HTMLElement).closest?.('[data-course-id]') as HTMLElement | null)
          .find((el) => el && el.dataset.courseId !== id);
        if (under?.dataset.courseId) onDragOver(id, under.dataset.courseId as CourseId);
      }}
      onDragEnd={() => {
        setDragging(false);
        onDragEnd();
      }}
      className="relative"
    >
      {/* Inner layer carries the look and the edit-mode wiggle, so it never fights motion's transforms */}
      <div
        className={`osmo-course group relative overflow-hidden ${editing && !dragging ? 'osmo-wiggle' : ''}`}
        style={{ ...style, animationDelay: `${(index % 3) * -0.13}s` }}
      >
      {children}

      {!editing && (
        <button
          type="button"
          onClick={onBrowse}
          className="absolute right-3 top-3 rounded-full bg-white/70 px-3 py-1 text-xs font-extrabold opacity-0 transition-opacity group-hover:opacity-100 focus-visible:opacity-100 dark:bg-black/40 cursor-pointer"
        >
          {browseLabel}
        </button>
      )}

      {editing && (
        <>
          <button
            type="button"
            onPointerDown={(e) => controls.start(e)}
            aria-label={dragLabel}
            title={dragLabel}
            className="absolute inset-0 z-10 flex cursor-grab items-center justify-center active:cursor-grabbing"
            style={{ touchAction: 'none' }}
          >
            <span className="flex h-11 w-11 items-center justify-center rounded-full bg-white/80 text-slate-700 shadow-md dark:bg-black/50 dark:text-slate-100">
              <GripVertical className="h-5 w-5" aria-hidden="true" />
            </span>
          </button>
          <button
            type="button"
            onClick={onToggleHidden}
            aria-label={hideLabel}
            title={hideLabel}
            className="absolute right-3 top-3 z-20 flex h-9 w-9 items-center justify-center rounded-full bg-white/80 text-slate-700 shadow dark:bg-black/50 dark:text-slate-100 cursor-pointer"
          >
            {hidden ? <Eye className="h-4 w-4" /> : <EyeOff className="h-4 w-4" />}
          </button>
        </>
      )}
      </div>
    </motion.div>
  );
}
