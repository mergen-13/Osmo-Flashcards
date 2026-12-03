/**
 * "Learn to read" courses: kana, Russian, Greek (modern and ancient), Arabic, Hindi,
 * Korean and Chinese.
 *
 * Each course teaches the letters first, then whole words to sound out (mostly words the
 * learner already knows, so reading them is its own reward), then a first vocabulary.
 * The lists are written for Zekimo (scripts/script_courses/*.txt, built by
 * scripts/build_script_courses.py) and downloaded in the background.
 */
import type {
  JapaneseEntryKind,
  RawVocabEntry,
  ScriptLevel,
  StudyDirection,
  VocabLanguage,
  VocabularyDeck,
} from '../types/vocab';

export type ScriptCourseId = 'kana' | 'ru' | 'el' | 'ar' | 'hi' | 'ko' | 'zh';
export const SCRIPT_COURSES: ScriptCourseId[] = ['kana', 'ru', 'el', 'ar', 'hi', 'ko', 'zh'];

/** Languages that are written in their own script (everything here except kana, which is Japanese). */
export const SCRIPT_LANGS: VocabLanguage[] = ['ru', 'el', 'ar', 'hi', 'ko', 'zh'];

export const SCRIPT_COURSE_LANG: Record<ScriptCourseId, VocabLanguage> = {
  kana: 'ja',
  ru: 'ru',
  el: 'el',
  ar: 'ar',
  hi: 'hi',
  ko: 'ko',
  zh: 'zh',
};

/** The combined kana deck that the Home "Kana" course opens. */
export const KANA_DECK_ID = 'deck-script-ja-kana';

/** Order in which a course's stages are taught. */
export const SCRIPT_LEVELS: ScriptLevel[] = ['Hiragana', 'Katakana', 'Letters', 'Sounds', 'Reading', 'First words', 'Ancient Greek'];

export function isScriptLevel(level: string): level is ScriptLevel {
  return (SCRIPT_LEVELS as string[]).includes(level);
}

export function isScriptLanguage(lang: string): boolean {
  return (SCRIPT_LANGS as string[]).includes(lang);
}

/** Letter and sound-it-out cards (their answer is a reading, not a meaning). */
export function isReadingKind(kind: JapaneseEntryKind | undefined): boolean {
  return kind === 'letter' || kind === 'reading';
}

interface CompactCard {
  i: string; // id
  o: number; // teaching order
  d: string; // deck key
  k: 'l' | 'r' | 'w'; // letter · reading · word
  w: string; // front
  t: string; // back
  v: ScriptLevel;
  n?: string; // note
  x?: string; // example word
  xr?: string; // … how it is read
  xm?: string; // … what it means
  p?: string; // reading of a word card
  s?: string; // what the speaker button says
  a?: string[]; // other accepted typed answers
  y?: 1; // look-alike letter
  g?: string; // kana group: basic · voiced · combined
}

interface CourseFile {
  lang: VocabLanguage;
  name: string;
  decks: Array<{ key: string; title: string; desc: string; level: ScriptLevel }>;
  entries: CompactCard[];
}

export interface ScriptCourseData {
  course: ScriptCourseId;
  entries: RawVocabEntry[];
  decks: VocabularyDeck[];
}

const KIND: Record<CompactCard['k'], JapaneseEntryKind> = { l: 'letter', r: 'reading', w: 'vocab' };

const LOOKALIKE_DECK: Record<ScriptCourseId, { title: string; desc: string } | null> = {
  kana: { title: 'Kana that look alike', desc: 'シ and ツ, ソ and ン, ね and れ and わ: the kana everyone mixes up, side by side.' },
  ru: { title: 'Russian letters that trick you', desc: 'They look like Latin letters or numbers but sound different. Drill these and reading gets fast.' },
  el: { title: 'Greek letters that trick you', desc: 'They look like Latin letters but sound different. Drill these and reading gets fast.' },
  ar: { title: 'Arabic letters that look alike', desc: 'Families of letters that share one shape and differ only in their dots.' },
  hi: { title: 'Hindi letters that look alike', desc: 'The pairs people mix up most, side by side.' },
  ko: { title: 'Hangul letters that look alike', desc: 'One short stroke changes the sound. Drill the pairs side by side.' },
  zh: null,
};

function toEntry(c: CompactCard, lang: VocabLanguage): RawVocabEntry {
  const example = c.x ? (c.xr ? `${c.x} (${c.xr})` : c.x) : '';
  return {
    id: c.i,
    language: lang,
    canonical_word: c.w,
    part_of_speech: 'noun',
    level_label: c.v,
    // wrong answers are drawn from the same group, so basic kana are tested against basic kana
    semantic_domain: c.g ? `${c.d}-${c.g}` : c.d,
    sense_index: 1,
    definition_note: c.n || undefined,
    example_sentence: example,
    target_language: 'en',
    translation_text: c.t,
    example_translation: c.xm ?? '',
    frequency_rank: c.o,
    corpus_source: 'osmo',
    entry_kind: KIND[c.k],
    pronunciation: c.p,
    alt_answers: c.a,
    spoken_text: c.s,
  };
}

export async function loadScriptCourse(course: ScriptCourseId, ownerId: string | null = 'local-owner'): Promise<ScriptCourseData | null> {
  const res = await fetch(`${import.meta.env.BASE_URL}data/scripts/${course}.json`);
  if (!res.ok) return null;
  const file = (await res.json()) as CourseFile;
  const lang = file.lang;
  const direction = `${lang}-en` as StudyDirection;
  const entries = file.entries.map((c) => toEntry(c, lang));

  const deck = (key: string, title: string, description: string, level: ScriptLevel, ids: string[]): VocabularyDeck => ({
    id: `deck-script-${lang}-${key}`,
    owner_id: ownerId,
    owner_username: 'owner',
    title,
    description,
    direction,
    cefr_level: level,
    is_public: true,
    is_official: true,
    share_code: `${lang}-${key}`,
    sense_ids: ids,
    created_at: '2026-12-03T00:00:00Z',
  });

  const decks: VocabularyDeck[] = [];
  if (course === 'kana') {
    decks.push(
      deck('kana', 'Kana: hiragana and katakana', 'Both Japanese sound scripts in one deck, followed by words to sound out.', 'Hiragana', file.entries.map((c) => c.i)),
    );
  }
  let lookalikeAdded = false;
  const addLookalikes = () => {
    const meta = LOOKALIKE_DECK[course];
    const tricky = file.entries.filter((c) => c.y).map((c) => c.i);
    if (meta && tricky.length >= 4 && !lookalikeAdded) {
      decks.push(deck('lookalikes', meta.title, meta.desc, course === 'kana' ? 'Katakana' : 'Letters', tricky));
    }
    lookalikeAdded = true;
  };
  for (const d of file.decks) {
    // the look-alikes drill sits right after the letter decks
    if (d.level !== 'Letters' && d.level !== 'Hiragana' && d.level !== 'Katakana' && d.level !== 'Sounds') addLookalikes();
    const ids = file.entries.filter((c) => c.d === d.key).map((c) => c.i);
    if (ids.length) decks.push(deck(d.key, d.title, d.desc, d.level, ids));
  }
  addLookalikes();
  return { course, entries, decks };
}
