import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import type { CefrLevel, PartOfSpeech, RawVocabEntry } from '../src/types/vocab.ts';

export interface GithubDatasetFileSpec {
  id: string;
  dataset: 'doozan-spanish-data' | 'greenants-spanish-vocabulary';
  repo: string;
  license: string;
  rawUrl: string;
  relativePath: string;
}

export const GITHUB_SPANISH_FILES: GithubDatasetFileSpec[] = [
  {
    id: 'doozan-readme',
    dataset: 'doozan-spanish-data',
    repo: 'https://github.com/doozan/spanish_data',
    license: 'CC-BY-SA-3.0 / CC-BY-SA-4.0 (Wiktionary + HermitDave FrequencyWords)',
    rawUrl: 'https://raw.githubusercontent.com/doozan/spanish_data/master/README.md',
    relativePath: 'doozan-spanish-data/README.md',
  },
  {
    id: 'doozan-license',
    dataset: 'doozan-spanish-data',
    repo: 'https://github.com/doozan/spanish_data',
    license: 'CC-BY-SA-3.0 / CC-BY-SA-4.0',
    rawUrl: 'https://raw.githubusercontent.com/doozan/spanish_data/master/LICENSE',
    relativePath: 'doozan-spanish-data/LICENSE',
  },
  {
    id: 'doozan-frequency',
    dataset: 'doozan-spanish-data',
    repo: 'https://github.com/doozan/spanish_data',
    license: 'CC-BY-SA-3.0 (github.com/hermitdave/FrequencyWords)',
    rawUrl: 'https://raw.githubusercontent.com/doozan/spanish_data/master/frequency.csv',
    relativePath: 'doozan-spanish-data/frequency.csv',
  },
  {
    id: 'doozan-merged-50k',
    dataset: 'doozan-spanish-data',
    repo: 'https://github.com/doozan/spanish_data',
    license: 'CC-BY-SA-3.0',
    rawUrl: 'https://raw.githubusercontent.com/doozan/spanish_data/master/es_merged_50k.txt',
    relativePath: 'doozan-spanish-data/es_merged_50k.txt',
  },
  {
    id: 'doozan-es-en',
    dataset: 'doozan-spanish-data',
    repo: 'https://github.com/doozan/spanish_data',
    license: 'CC-BY-SA (en.wiktionary.org)',
    rawUrl: 'https://raw.githubusercontent.com/doozan/spanish_data/master/es-en.data',
    relativePath: 'doozan-spanish-data/es-en.data',
  },
  {
    id: 'greenants-readme',
    dataset: 'greenants-spanish-vocabulary',
    repo: 'https://github.com/GreenAnts/Spanish-Vocabulary',
    license: 'Open Source GitHub Repository',
    rawUrl: 'https://raw.githubusercontent.com/GreenAnts/Spanish-Vocabulary/main/README.md',
    relativePath: 'greenants-spanish-vocabulary/README.md',
  },
  {
    id: 'greenants-primer',
    dataset: 'greenants-spanish-vocabulary',
    repo: 'https://github.com/GreenAnts/Spanish-Vocabulary',
    license: 'Open Source GitHub Repository',
    rawUrl: 'https://raw.githubusercontent.com/GreenAnts/Spanish-Vocabulary/main/Word_Lists/_primer.JSON',
    relativePath: 'greenants-spanish-vocabulary/Word_Lists/_primer.JSON',
  },
  {
    id: 'greenants-adjectives',
    dataset: 'greenants-spanish-vocabulary',
    repo: 'https://github.com/GreenAnts/Spanish-Vocabulary',
    license: 'Open Source GitHub Repository',
    rawUrl: 'https://raw.githubusercontent.com/GreenAnts/Spanish-Vocabulary/main/Word_Lists/adjectives.JSON',
    relativePath: 'greenants-spanish-vocabulary/Word_Lists/adjectives.JSON',
  },
  {
    id: 'greenants-adverbs',
    dataset: 'greenants-spanish-vocabulary',
    repo: 'https://github.com/GreenAnts/Spanish-Vocabulary',
    license: 'Open Source GitHub Repository',
    rawUrl: 'https://raw.githubusercontent.com/GreenAnts/Spanish-Vocabulary/main/Word_Lists/adverbs.JSON',
    relativePath: 'greenants-spanish-vocabulary/Word_Lists/adverbs.JSON',
  },
  {
    id: 'greenants-conjunctions',
    dataset: 'greenants-spanish-vocabulary',
    repo: 'https://github.com/GreenAnts/Spanish-Vocabulary',
    license: 'Open Source GitHub Repository',
    rawUrl: 'https://raw.githubusercontent.com/GreenAnts/Spanish-Vocabulary/main/Word_Lists/conjunctions.JSON',
    relativePath: 'greenants-spanish-vocabulary/Word_Lists/conjunctions.JSON',
  },
  {
    id: 'greenants-interjections',
    dataset: 'greenants-spanish-vocabulary',
    repo: 'https://github.com/GreenAnts/Spanish-Vocabulary',
    license: 'Open Source GitHub Repository',
    rawUrl: 'https://raw.githubusercontent.com/GreenAnts/Spanish-Vocabulary/main/Word_Lists/interjections.JSON',
    relativePath: 'greenants-spanish-vocabulary/Word_Lists/interjections.JSON',
  },
  {
    id: 'greenants-prepositions',
    dataset: 'greenants-spanish-vocabulary',
    repo: 'https://github.com/GreenAnts/Spanish-Vocabulary',
    license: 'Open Source GitHub Repository',
    rawUrl: 'https://raw.githubusercontent.com/GreenAnts/Spanish-Vocabulary/main/Word_Lists/prepositions.JSON',
    relativePath: 'greenants-spanish-vocabulary/Word_Lists/prepositions.JSON',
  },
  {
    id: 'greenants-pronouns',
    dataset: 'greenants-spanish-vocabulary',
    repo: 'https://github.com/GreenAnts/Spanish-Vocabulary',
    license: 'Open Source GitHub Repository',
    rawUrl: 'https://raw.githubusercontent.com/GreenAnts/Spanish-Vocabulary/main/Word_Lists/pronouns.JSON',
    relativePath: 'greenants-spanish-vocabulary/Word_Lists/pronouns.JSON',
  },
  {
    id: 'greenants-verbs',
    dataset: 'greenants-spanish-vocabulary',
    repo: 'https://github.com/GreenAnts/Spanish-Vocabulary',
    license: 'Open Source GitHub Repository',
    rawUrl: 'https://raw.githubusercontent.com/GreenAnts/Spanish-Vocabulary/main/Word_Lists/verbs.JSON',
    relativePath: 'greenants-spanish-vocabulary/Word_Lists/verbs.JSON',
  },
];

export interface PreservedFileRecord {
  id: string;
  dataset: string;
  repo: string;
  license: string;
  rawUrl: string;
  localPath: string;
  bytes: number;
  sha256: string;
  downloadedAt: string;
}

export interface GithubSpanishPreparedSummary {
  generatedAt: string;
  preservedFiles: PreservedFileRecord[];
  datasets: {
    doozanCount: number;
    greenantsCount: number;
    totalPrepared: number;
  };
  levelCounts: Record<CefrLevel, number>;
}

const FEMININE_EL_NOUNS = new Set([
  'agua', 'alma', 'arma', 'águila', 'aguila', 'hacha', 'hada', 'área', 'area',
  'ala', 'hambre', 'aula', 'ave', 'álgebra', 'algebra', 'alba', 'ancla',
  'arca', 'asma', 'asta', 'habla',
]);

function mapDoozanPos(rawPos: string): PartOfSpeech {
  const p = rawPos.trim().toLowerCase();
  if (p === 'n' || p === 'noun') return 'noun';
  if (p === 'v' || p === 'verb') return 'verb';
  if (p === 'adj' || p === 'adjective') return 'adjective';
  if (p === 'adv' || p === 'adverb') return 'adverb';
  if (p === 'pron' || p === 'pronoun') return 'pronoun';
  if (p === 'prep' || p === 'preposition') return 'preposition';
  if (p === 'conj' || p === 'conjunction') return 'conjunction';
  if (p === 'interj' || p === 'interjection') return 'interjection';
  if (p === 'art' || p === 'det' || p === 'determiner') return 'determiner';
  return 'phrase';
}

function mapRankToCefr(rank: number): CefrLevel {
  if (rank <= 900) return 'A1';
  if (rank <= 2400) return 'A2';
  if (rank <= 4500) return 'B1';
  if (rank <= 7600) return 'B2';
  if (rank <= 11200) return 'C1';
  return 'C2';
}

function mapGreenAntsPos(rawPos: string): PartOfSpeech {
  const p = rawPos.trim().toLowerCase();
  if (p.startsWith('adj')) return 'adjective';
  if (p.startsWith('adv')) return 'adverb';
  if (p.startsWith('verb')) return 'verb';
  if (p.startsWith('conj')) return 'conjunction';
  if (p.startsWith('interj')) return 'interjection';
  if (p.startsWith('prep')) return 'preposition';
  if (p.startsWith('pron')) return 'pronoun';
  return 'phrase';
}

function mapGreenAntsLevel(lvl: number): CefrLevel {
  if (lvl <= 1) return 'A1';
  if (lvl === 2) return 'A2';
  if (lvl === 3) return 'B1';
  return 'B2';
}

function deriveSpanishArticleAndGender(
  word: string,
  pos: PartOfSpeech,
  rawGender: string | null,
): { article: 'el' | 'la' | null; gender: 'm' | 'f' | null } {
  if (pos !== 'noun') return { article: null, gender: null };
  const lower = word.trim().toLowerCase();
  const g = rawGender?.trim().toLowerCase();
  if (g === 'f' || g === 'f.') {
    return {
      article: FEMININE_EL_NOUNS.has(lower) ? 'el' : 'la',
      gender: 'f',
    };
  }
  if (g === 'm' || g === 'm.') {
    return { article: 'el', gender: 'm' };
  }
  return { article: null, gender: null };
}

interface ParsedDoozanGloss {
  pos: PartOfSpeech;
  gender: string | null;
  gloss: string;
}

function stripWiktionaryHashNote(text: string): string {
  let out = '';
  let i = 0;
  while (i < text.length) {
    if (text[i] === '(' && text[i + 1] === '#') {
      let depth = 1;
      i += 2;
      while (i < text.length && depth > 0) {
        if (text[i] === '(') depth++;
        else if (text[i] === ')') depth--;
        i++;
      }
      continue;
    }
    out += text[i];
    i++;
  }
  return out.replace(/\s+/g, ' ').trim();
}

export function parseDoozanEsEnData(rawData: string): Map<string, ParsedDoozanGloss[]> {
  const dict = new Map<string, ParsedDoozanGloss[]>();
  const blocks = rawData.split('_____');

  for (const block of blocks) {
    const trimmedBlock = block.replace(/^\r?\n+/, '');
    if (!trimmedBlock.trim()) continue;
    const lines = trimmedBlock.split(/\r?\n/);
    const word = (lines[0] ?? '').trim();
    if (!word || word.startsWith('-') || word.endsWith('-') || word.includes('*')) continue;

    let currentPos: PartOfSpeech | null = null;
    let currentGender: string | null = null;
    let firstGloss: string | null = null;

    const flush = () => {
      if (currentPos && firstGloss) {
        const key = word.toLowerCase();
        const existing = dict.get(key) ?? [];
        existing.push({ pos: currentPos, gender: currentGender, gloss: firstGloss });
        dict.set(key, existing);
      }
    };

    for (let i = 1; i < lines.length; i++) {
      const line = lines[i].trim();
      if (line.startsWith('pos:')) {
        flush();
        const rawPos = line.slice(4).trim();
        currentPos = rawPos === 'suffix' || rawPos === 'prefix' ? null : mapDoozanPos(rawPos);
        currentGender = null;
        firstGloss = null;
      } else if (line.startsWith('g:') && !currentGender) {
        currentGender = line.slice(2).trim().split(/[\s,]+/)[0] ?? null;
      } else if (line.startsWith('gloss:') && currentPos && !firstGloss) {
        const cleaned = stripWiktionaryHashNote(line.slice(6).trim());
        if (
          cleaned &&
          !/^(plural of|feminine|masculine|inflection of|form of|conjugation of)/i.test(cleaned)
        ) {
          firstGloss = cleaned.slice(0, 140);
        }
      }
    }
    flush();
  }

  return dict;
}

function processDoozanFrequencyWithGlosses(
  freqCsv: string,
  glossDict: Map<string, ParsedDoozanGloss[]>,
  maxEntries = 15000,
): RawVocabEntry[] {
  const lines = freqCsv.split(/\r?\n/);
  const entries: RawVocabEntry[] = [];
  const seen = new Set<string>();
  let rank = 0;

  for (let i = 1; i < lines.length && entries.length < maxEntries; i++) {
    const line = lines[i];
    if (!line.trim()) continue;
    const parts = line.split(',');
    if (parts.length < 3) continue;

    const word = (parts[1] ?? '').trim();
    const rawPos = (parts[2] ?? '').trim();
    if (!word || word.length > 48 || /[0-9]/.test(word)) continue;

    rank++;
    const pos = mapDoozanPos(rawPos);
    const key = `${word.toLowerCase()}:${pos}`;
    if (seen.has(key)) continue;

    const candidates = glossDict.get(word.toLowerCase());
    if (!candidates || candidates.length === 0) continue;

    const matched = candidates.find((c) => c.pos === pos) ?? candidates[0];
    if (!matched?.gloss) continue;

    seen.add(key);
    const cefrLevel = mapRankToCefr(rank);
    const { article, gender } = deriveSpanishArticleAndGender(word, pos, matched.gender);

    entries.push({
      id: `gh-doozan-${cefrLevel.toLowerCase()}-${rank}`,
      source_id: 'github-doozan-spanish-data',
      language: 'es',
      canonical_word: word,
      part_of_speech: pos,
      gender,
      article,
      cefr_level: cefrLevel,
      semantic_domain: pos,
      sense_index: 1,
      definition_note: `doozan/spanish_data · #${rank}`,
      example_sentence: '',
      target_language: 'en',
      translation_text: matched.gloss,
      example_translation: '',
      frequency_rank: rank,
      corpus_source: 'github:doozan/spanish_data',
    });
  }

  return entries;
}

function processGreenAntsJson(jsonTexts: Array<{ file: string; content: string }>): RawVocabEntry[] {
  const entries: RawVocabEntry[] = [];
  const seen = new Set<string>();

  for (const item of jsonTexts) {
    let parsed: unknown;
    try {
      parsed = JSON.parse(item.content);
    } catch {
      continue;
    }
    if (!Array.isArray(parsed)) continue;

    for (const group of parsed as Array<{
      partOfSpeech?: string;
      level?: number;
      words?: Array<{ id?: number; spanish?: string; english?: string; category?: string }>;
    }>) {
      const pos = mapGreenAntsPos(String(group.partOfSpeech ?? 'phrase'));
      const level = mapGreenAntsLevel(Number(group.level ?? 1));

      for (const w of group.words ?? []) {
        const spanish = String(w.spanish ?? '').trim();
        const english = String(w.english ?? '').trim();
        if (!spanish || !english) continue;

        const key = `${spanish.toLowerCase()}:${pos}`;
        if (seen.has(key)) continue;
        seen.add(key);

        entries.push({
          id: `gh-greenants-${level.toLowerCase()}-${entries.length + 1}`,
          source_id: 'github-greenants-spanish-vocab',
          language: 'es',
          canonical_word: spanish,
          part_of_speech: pos,
          gender: null,
          article: null,
          cefr_level: level,
          semantic_domain: w.category ? String(w.category) : pos,
          sense_index: 1,
          definition_note: `GreenAnts/Spanish-Vocabulary · ${path.basename(item.file)}`,
          example_sentence: '',
          target_language: 'en',
          translation_text: english,
          example_translation: '',
          frequency_rank: null,
          corpus_source: 'github:GreenAnts/Spanish-Vocabulary',
        });
      }
    }
  }

  return entries;
}

export function getDataDirs(rootDir = process.cwd()) {
  return {
    githubDir: path.join(rootDir, 'data', 'github'),
    processedDir: path.join(rootDir, 'data', 'processed'),
  };
}

export async function readGithubSpanishSummary(
  rootDir = process.cwd(),
): Promise<GithubSpanishPreparedSummary | null> {
  const { processedDir } = getDataDirs(rootDir);
  const summaryPath = path.join(processedDir, 'spanish_github_summary.json');
  try {
    const raw = await fs.readFile(summaryPath, 'utf-8');
    return JSON.parse(raw) as GithubSpanishPreparedSummary;
  } catch {
    return null;
  }
}

export async function downloadAndPrepareGithubSpanishDatasets(
  rootDir = process.cwd(),
): Promise<GithubSpanishPreparedSummary> {
  const { githubDir, processedDir } = getDataDirs(rootDir);
  await fs.mkdir(githubDir, { recursive: true });
  await fs.mkdir(processedDir, { recursive: true });

  const preservedFiles: PreservedFileRecord[] = [];
  const fileContents = new Map<string, string>();

  // Download all files directly from GitHub via server-side fetch() and preserve verbatim
  for (const spec of GITHUB_SPANISH_FILES) {
    const response = await fetch(spec.rawUrl, {
      headers: { 'User-Agent': 'Zekimo-Dataset-Importer/1.0' },
    });
    if (!response.ok) {
      throw new Error(`Failed to fetch ${spec.rawUrl}: HTTP ${response.status}`);
    }
    const buf = Buffer.from(await response.arrayBuffer());
    const destPath = path.join(githubDir, spec.relativePath);
    await fs.mkdir(path.dirname(destPath), { recursive: true });
    await fs.writeFile(destPath, buf);

    const sha256 = crypto.createHash('sha256').update(buf).digest('hex');
    preservedFiles.push({
      id: spec.id,
      dataset: spec.dataset,
      repo: spec.repo,
      license: spec.license,
      rawUrl: spec.rawUrl,
      localPath: `data/github/${spec.relativePath}`,
      bytes: buf.byteLength,
      sha256,
      downloadedAt: new Date().toISOString(),
    });

    fileContents.set(spec.id, buf.toString('utf-8'));
  }

  // Write original preservation manifest
  await fs.writeFile(
    path.join(githubDir, 'MANIFEST.json'),
    JSON.stringify({ downloadedAt: new Date().toISOString(), files: preservedFiles }, null, 2),
    'utf-8',
  );

  // Process doozan/spanish_data (frequency.csv + es-en.data)
  const glossDict = parseDoozanEsEnData(fileContents.get('doozan-es-en') ?? '');
  const doozanEntries = processDoozanFrequencyWithGlosses(
    fileContents.get('doozan-frequency') ?? '',
    glossDict,
    15000,
  );

  // Process GreenAnts/Spanish-Vocabulary Word_Lists/*.JSON
  const greenAntsInputs = GITHUB_SPANISH_FILES.filter(
    (f) => f.dataset === 'greenants-spanish-vocabulary' && f.relativePath.endsWith('.JSON'),
  ).map((f) => ({
    file: f.relativePath,
    content: fileContents.get(f.id) ?? '[]',
  }));
  const greenAntsEntries = processGreenAntsJson(greenAntsInputs);

  await fs.writeFile(
    path.join(processedDir, 'doozan_spanish_prepared.json'),
    JSON.stringify(
      {
        source: {
          name: 'doozan/spanish_data (GitHub)',
          repo: 'https://github.com/doozan/spanish_data',
          license: 'CC-BY-SA-3.0 / CC-BY-SA-4.0',
          attribution: 'Wiktionary + HermitDave FrequencyWords via doozan/spanish_data',
        },
        count: doozanEntries.length,
        entries: doozanEntries,
      },
      null,
      2,
    ),
    'utf-8',
  );

  await fs.writeFile(
    path.join(processedDir, 'greenants_spanish_prepared.json'),
    JSON.stringify(
      {
        source: {
          name: 'GreenAnts/Spanish-Vocabulary (GitHub)',
          repo: 'https://github.com/GreenAnts/Spanish-Vocabulary',
          license: 'Open Source GitHub Repository',
          attribution: 'GreenAnts/Spanish-Vocabulary Word_Lists',
        },
        count: greenAntsEntries.length,
        entries: greenAntsEntries,
      },
      null,
      2,
    ),
    'utf-8',
  );

  const levelCounts: Record<CefrLevel, number> = {
    A1: 0,
    A2: 0,
    B1: 0,
    B2: 0,
    C1: 0,
    C2: 0,
  };
  for (const e of doozanEntries) {
    levelCounts[e.cefr_level]++;
  }

  const summary: GithubSpanishPreparedSummary = {
    generatedAt: new Date().toISOString(),
    preservedFiles,
    datasets: {
      doozanCount: doozanEntries.length,
      greenantsCount: greenAntsEntries.length,
      totalPrepared: doozanEntries.length + greenAntsEntries.length,
    },
    levelCounts,
  };

  await fs.writeFile(
    path.join(processedDir, 'spanish_github_summary.json'),
    JSON.stringify(summary, null, 2),
    'utf-8',
  );

  return summary;
}
