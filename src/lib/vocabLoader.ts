import starterData from '../../data/vocab_starter.json';
import { isSpanishDeckCsvHeader, splitSpanishCsvByLevel } from './spanishCorpus';
import { normalizeCefrLevel, normalizeEntryLevels } from './levels';
import type {
  CefrLevel,
  DatasetSource,
  PartOfSpeech,
  RawVocabEntry,
  StudyCard,
  StudyDirection,
  VocabLanguage,
} from '../types/vocab';

const VALID_LEVELS: CefrLevel[] = ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'];
const VALID_LANGS: VocabLanguage[] = ['es', 'en', 'tr', 'fr', 'ja', 'de', 'it', 'pt', 'ru', 'el', 'ar', 'hi', 'ko', 'zh'];
const VALID_POS: PartOfSpeech[] = [
  'noun',
  'verb',
  'adjective',
  'adverb',
  'pronoun',
  'preposition',
  'conjunction',
  'interjection',
  'phrase',
  'determiner',
];

export function getStarterSource(): DatasetSource {
  return {
    id: 'starter-cc0',
    name: starterData.source.name,
    license: starterData.source.license,
    source_url: starterData.source.source_url,
    attribution: starterData.source.attribution,
    word_count: starterData.entries.length,
    created_at: '2026-12-01T00:00:00Z',
  };
}

export function getStarterRawEntries(): RawVocabEntry[] {
  return (starterData.entries as RawVocabEntry[]).map((entry, idx) => ({
    ...entry,
    id: entry.id ?? `starter-${idx + 1}`,
    source_id: 'starter-cc0',
  }));
}

export function directionLanguages(direction: StudyDirection): {
  promptLang: VocabLanguage;
  targetLang: VocabLanguage;
} {
  const [promptLang, targetLang] = direction.split('-') as [VocabLanguage, VocabLanguage];
  return { promptLang, targetLang };
}

function resolveCardLevelLabel(e: RawVocabEntry): string {
  if (e.language === 'ja') {
    return e.jlpt_raw_level || e.jlpt_level || e.level_label || 'Unassigned';
  }
  return e.cefr_level ?? e.level_label ?? 'Unassigned';
}

function buildCardBase(
  e: RawVocabEntry,
  baseId: string,
  direction: StudyDirection,
  promptLang: VocabLanguage,
  targetLang: VocabLanguage,
  promptWord: string,
  correctTranslation: string,
  exampleSentence: string,
  exampleTranslation: string,
): StudyCard {
  return {
    senseId: baseId,
    lemmaId: baseId,
    sourceId: e.source_id,
    direction,
    promptLanguage: promptLang,
    targetLanguage: targetLang,
    promptWord,
    correctTranslation,
    partOfSpeech: e.part_of_speech,
    spanishArticle: e.article ?? null,
    spanishGender: e.gender ?? null,
    spanishSide: promptLang === 'es' ? 'prompt' : targetLang === 'es' ? 'target' : null,
    cefrLevel: e.language === 'ja' ? undefined : (e.cefr_level ?? null),
    levelLabel: resolveCardLevelLabel(e),
    jlptLevel: e.jlpt_level ?? null,
    jlptRawLevel: e.jlpt_raw_level,
    semanticDomain: e.semantic_domain || 'general',
    definitionNote: e.definition_note,
    exampleSentence,
    exampleTranslation,
    frequencyRank: e.frequency_rank ?? null,
    corpusSource: e.corpus_source,
    frenchGender: e.french_gender ?? null,
    plural: e.plural,
    pronunciation: e.pronunciation,
    entryKind: e.entry_kind,
    kanji: e.kanji,
    hiragana: e.hiragana,
    katakana: e.katakana,
    romaji: e.romaji,
    onyomi: e.onyomi,
    kunyomi: e.kunyomi,
    onyomiNote: e.onyomi_note,
    kunyomiNote: e.kunyomi_note,
    strokeCount: e.stroke_count ?? null,
    imageRef: e.image_ref,
    // Written wrong answers only fit the card's own direction (front → back)
    choices: correctTranslation === e.translation_text && e.choices?.length ? e.choices : undefined,
    altAnswers: correctTranslation === e.translation_text ? e.alt_answers : undefined,
    spokenText: e.spoken_text,
  };
}

/**
 * Converts bidirectional canonical entries into directional StudyCards
 * for Spanish, English, French, and Japanese study directions.
 */
export function buildStudyCardsForDirection(
  entries: RawVocabEntry[],
  direction: StudyDirection,
): StudyCard[] {
  const { promptLang, targetLang } = directionLanguages(direction);
  const cards: StudyCard[] = [];

  for (let i = 0; i < entries.length; i++) {
    const e = entries[i];
    const baseId = e.id ?? `${e.language}-${e.canonical_word}-${e.part_of_speech}-${e.sense_index ?? 1}`;

    if (e.language === promptLang && e.target_language === targetLang) {
      cards.push(
        buildCardBase(
          e,
          baseId,
          direction,
          promptLang,
          targetLang,
          e.canonical_word,
          e.translation_text,
          e.example_sentence,
          e.example_translation,
        ),
      );
    } else if (e.language === targetLang && e.target_language === promptLang) {
      cards.push(
        buildCardBase(
          e,
          baseId,
          direction,
          promptLang,
          targetLang,
          e.translation_text,
          e.canonical_word,
          e.example_translation,
          e.example_sentence,
        ),
      );
    } else if (e.language === promptLang && targetLang === 'tr' && e.turkish_translation) {
      cards.push(
        buildCardBase(
          e,
          baseId,
          direction,
          promptLang,
          targetLang,
          e.canonical_word,
          e.turkish_translation,
          e.example_sentence,
          e.example_translation,
        ),
      );
    } else if (promptLang === 'tr' && e.language === targetLang && e.turkish_translation) {
      cards.push(
        buildCardBase(
          e,
          baseId,
          direction,
          promptLang,
          targetLang,
          e.turkish_translation,
          e.canonical_word,
          e.example_translation,
          e.example_sentence,
        ),
      );
    }
  }

  return cards;
}

export function formatSpanishWithArticle(
  word: string,
  article: 'el' | 'la' | null,
  isSpanish: boolean,
): string {
  if (!isSpanish || !article) return word;
  return `${article} ${word}`;
}

function parseCsvLine(line: string): string[] {
  const result: string[] = [];
  let current = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"' && line[i + 1] === '"') {
      current += '"';
      i++;
    } else if (ch === '"') {
      inQuotes = !inQuotes;
    } else if (ch === ',' && !inQuotes) {
      result.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  result.push(current.trim());
  return result;
}

export interface ParsedImportResult {
  valid: RawVocabEntry[];
  errors: string[];
  duplicatesInPayload: number;
  sourceMeta?: {
    name: string;
    license: string;
    source_url?: string;
    attribution: string;
  };
}

export function parseImportPayload(
  rawText: string,
  existingEntries: RawVocabEntry[] = [],
): ParsedImportResult {
  const trimmed = rawText.replace(/^\uFEFF/, '').trim();
  const errors: string[] = [];
  const valid: RawVocabEntry[] = [];
  let duplicatesInPayload = 0;
  let sourceMeta: ParsedImportResult['sourceMeta'];

  const existingKeys = new Set(
    existingEntries.map(
      (e) => `${e.language}:${e.canonical_word.trim().toLowerCase()}:${e.part_of_speech}`,
    ),
  );
  const payloadKeys = new Set<string>();

  let rawObjects: Record<string, unknown>[] = [];

  if (trimmed.startsWith('{') || trimmed.startsWith('[')) {
    try {
      const parsed = JSON.parse(trimmed);
      if (Array.isArray(parsed)) {
        rawObjects = parsed;
      } else if (parsed && Array.isArray(parsed.entries)) {
        rawObjects = parsed.entries;
        if (parsed.source) {
          sourceMeta = {
            name: String(parsed.source.name || 'Imported JSON Dataset'),
            license: String(parsed.source.license || 'Open License'),
            source_url: parsed.source.source_url ? String(parsed.source.source_url) : undefined,
            attribution: String(parsed.source.attribution || 'User Import'),
          };
        }
      } else {
        return { valid: [], errors: ['JSON must be an array or { source, entries } object.'], duplicatesInPayload: 0 };
      }
    } catch {
      return { valid: [], errors: ['Invalid JSON syntax.'], duplicatesInPayload: 0 };
    }
  } else {
    const lines = trimmed.split(/\r?\n/).filter((l) => l.trim().length > 0);
    if (lines.length < 2) {
      return { valid: [], errors: ['CSV must include a header row and at least one entry.'], duplicatesInPayload: 0 };
    }
    const headers = parseCsvLine(lines[0]);
    if (isSpanishDeckCsvHeader(headers)) {
      const splitRes = splitSpanishCsvByLevel(trimmed, 'Spanish CEFR CSV Import');
      const filteredValid: RawVocabEntry[] = [];
      let skippedExisting = splitRes.duplicatesSkipped;
      for (const item of splitRes.entries) {
        const dedupeKey = `${item.language}:${item.canonical_word.toLowerCase()}:${item.part_of_speech}`;
        if (existingKeys.has(dedupeKey)) {
          skippedExisting++;
          continue;
        }
        filteredValid.push(item);
      }
      return {
        valid: filteredValid,
        errors: splitRes.errors,
        duplicatesInPayload: skippedExisting,
        sourceMeta: {
          name: 'Spanish A1–C2 Corpus Import',
          license: 'Open / User-Provided Corpus',
          attribution: 'Split A1–C2 via Zekimo',
        },
      };
    }

    for (let i = 1; i < lines.length; i++) {
      const cols = parseCsvLine(lines[i]);
      const obj: Record<string, string> = {};
      headers.forEach((h, idx) => {
        obj[h] = cols[idx] ?? '';
      });
      rawObjects.push(obj);
    }
  }

  rawObjects.forEach((row, idx) => {
    const rowNum = idx + 1;
    const language = String(row.language || '').toLowerCase() as VocabLanguage;
    const targetLang = String(row.target_language || '').toLowerCase() as VocabLanguage;
    const word = String(row.canonical_word || '').trim();
    const translation = String(row.translation_text || '').trim();
    const pos = String(row.part_of_speech || '').toLowerCase() as PartOfSpeech;
    const level = (normalizeCefrLevel(String(row.cefr_level || '')) ?? String(row.cefr_level || '').toUpperCase()) as CefrLevel;
    const example = String(row.example_sentence || '').trim();
    const exampleTrans = String(row.example_translation || '').trim();
    const genderRaw = row.gender ? String(row.gender).toLowerCase() : null;
    const articleRaw = row.article ? String(row.article).toLowerCase() : null;

    if (!VALID_LANGS.includes(language) || !VALID_LANGS.includes(targetLang) || language === targetLang) {
      errors.push(`Row ${rowNum}: invalid language pair (${language} -> ${targetLang}).`);
      return;
    }
    if (!word || !translation) {
      errors.push(`Row ${rowNum}: canonical_word and translation_text are required.`);
      return;
    }
    if (!VALID_POS.includes(pos)) {
      errors.push(`Row ${rowNum}: invalid part_of_speech "${pos}".`);
      return;
    }
    if (!VALID_LEVELS.includes(level)) {
      errors.push(`Row ${rowNum}: invalid cefr_level "${level}".`);
      return;
    }
    if (!example || !exampleTrans) {
      errors.push(`Row ${rowNum}: example_sentence and example_translation are required.`);
      return;
    }

    const dedupeKey = `${language}:${word.toLowerCase()}:${pos}`;
    if (payloadKeys.has(dedupeKey) || existingKeys.has(dedupeKey)) {
      duplicatesInPayload++;
      return;
    }
    payloadKeys.add(dedupeKey);

    valid.push({
      id: `imp-${Date.now()}-${idx}`,
      language,
      canonical_word: word,
      part_of_speech: pos,
      gender: genderRaw === 'm' || genderRaw === 'f' ? genderRaw : null,
      article: articleRaw === 'el' || articleRaw === 'la' ? articleRaw : null,
      cefr_level: level,
      semantic_domain: String(row.semantic_domain || 'general').trim() || 'general',
      sense_index: Number(row.sense_index || 1),
      definition_note: row.definition_note ? String(row.definition_note).trim() : undefined,
      example_sentence: example,
      target_language: targetLang,
      translation_text: translation,
      example_translation: exampleTrans,
    });
  });

  return { valid, errors, duplicatesInPayload, sourceMeta };
}

export function findDuplicateEntries(entries: RawVocabEntry[]): {
  key: string;
  items: RawVocabEntry[];
}[] {
  const groups = new Map<string, RawVocabEntry[]>();
  for (const e of entries) {
    const key = `${e.language}:${e.canonical_word.trim().toLowerCase()}:${e.part_of_speech}`;
    const list = groups.get(key) ?? [];
    list.push(e);
    groups.set(key, list);
  }
  return Array.from(groups.entries())
    .filter(([, items]) => items.length > 1)
    .map(([key, items]) => ({ key, items }));
}
