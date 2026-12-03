import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { parseDoozanEsEnData } from '../../server/githubSpanishDataset';
import { buildMultipleChoiceOptions, requeueMissedCard } from '../lib/distractors';
import { isCardDue, scheduleSrsOutcome } from '../lib/fsrs';
import {
  buildSpanishLevelDecks,
  extractSpanishNounInfo,
  splitSpanishCsvByLevel,
} from '../lib/spanishCorpus';
import { buildStudyCardsForDirection, getStarterRawEntries, parseImportPayload } from '../lib/vocabLoader';
import { calculateLevelFromXp, computeLeagueTier, evaluateAnswerXp, getStreakRequirement } from '../lib/xp';
import {
  buildLocalLeaderboard,
  defaultPrivacy,
  loadLocalWorkspace,
  submitLocalAnswer,
  type LocalWorkspaceState,
} from '../services/vocabStore';

describe('Zekimo Core Study & Distractor Engine', () => {
  const starterEntries = getStarterRawEntries();

  it('builds directional StudyCards for all 4 supported modes and preserves Spanish article/gender', () => {
    const esEn = buildStudyCardsForDirection(starterEntries, 'es-en');
    const enEs = buildStudyCardsForDirection(starterEntries, 'en-es');
    const enTr = buildStudyCardsForDirection(starterEntries, 'en-tr');
    const trEn = buildStudyCardsForDirection(starterEntries, 'tr-en');

    expect(esEn.length).toBe(96);
    expect(enEs.length).toBe(96);
    expect(enTr.length).toBe(96);
    expect(trEn.length).toBe(96);

    const perroEsEn = esEn.find((c) => c.promptWord === 'perro');
    expect(perroEsEn?.correctTranslation).toBe('dog');
    expect(perroEsEn?.spanishArticle).toBe('el');
    expect(perroEsEn?.spanishGender).toBe('m');
    expect(perroEsEn?.spanishSide).toBe('prompt');

    const perroEnEs = enEs.find((c) => c.promptWord === 'dog');
    expect(perroEnEs?.correctTranslation).toBe('perro');
    expect(perroEnEs?.spanishArticle).toBe('el');
    expect(perroEnEs?.spanishSide).toBe('target');
  });

  it('generates 4 unique multiple-choice options with exactly 1 correct answer and no duplicates', () => {
    const esEn = buildStudyCardsForDirection(starterEntries, 'es-en');
    for (const card of esEn.slice(0, 25)) {
      const options = buildMultipleChoiceOptions(card, esEn, () => 0.42);
      expect(options).toHaveLength(4);
      expect(options.filter((o) => o.isCorrect)).toHaveLength(1);
      const uniqueTranslations = new Set(options.map((o) => o.translationText.toLowerCase()));
      expect(uniqueTranslations.size).toBe(4);
    }
  });

  it('re-queues missed cards after 3 intervening questions', () => {
    const queue = [{ senseId: 'b' }, { senseId: 'c' }, { senseId: 'd' }, { senseId: 'e' }];
    const next = requeueMissedCard(queue, { senseId: 'a' }, 3);
    expect(next.map((x) => x.senseId)).toEqual(['b', 'c', 'd', 'a', 'e']);
  });
});

describe('Zekimo FSRS Spaced Repetition', () => {
  it('assigns shorter interval on incorrect answer and progressively longer interval on correct answers', () => {
    const now = new Date('2026-12-01T10:00:00Z');
    const wrongState = scheduleSrsOutcome(undefined, 's1', 'es-en', false, now, false);
    const firstRight = scheduleSrsOutcome(undefined, 's2', 'es-en', true, now, false);

    // Wrong outcome schedules sooner than Good outcome
    expect(new Date(wrongState.due).getTime()).toBeLessThan(new Date(firstRight.due).getTime());
    expect(wrongState.first_correct_awarded).toBe(false);
    expect(firstRight.reps).toBe(1);
    expect(firstRight.first_correct_awarded).toBe(true);

    const later = new Date(new Date(firstRight.due).getTime() + 60_000);
    const secondRight = scheduleSrsOutcome(firstRight, 's2', 'es-en', true, later, false);
    expect(secondRight.reps).toBe(2);
    expect(new Date(secondRight.due).getTime() - later.getTime()).toBeGreaterThan(
      new Date(firstRight.due).getTime() - now.getTime(),
    );
    expect(isCardDue(firstRight, now)).toBe(false);
    expect(isCardDue(firstRight, later)).toBe(true);
  });
});

describe('Zekimo XP, Anti-Farming & Streak Rules', () => {
  it('prevents XP farming on session retries and same-day repeats', () => {
    const first = evaluateAnswerXp({
      isCorrect: true,
      isRetryInSession: false,
      wasPreviouslyCorrect: false,
      alreadyAwardedTodayForSense: false,
      uniqueWordsTodayAfter: 1,
      dailyGoal: 20,
      dailyGoalBonusAlreadyAwarded: false,
    });
    expect(first.answerXp).toBe(15);

    const retry = evaluateAnswerXp({
      isCorrect: true,
      isRetryInSession: true,
      wasPreviouslyCorrect: false,
      alreadyAwardedTodayForSense: false,
      uniqueWordsTodayAfter: 2,
      dailyGoal: 20,
      dailyGoalBonusAlreadyAwarded: false,
    });
    expect(retry.answerXp).toBe(0);

    const repeatToday = evaluateAnswerXp({
      isCorrect: true,
      isRetryInSession: false,
      wasPreviouslyCorrect: true,
      alreadyAwardedTodayForSense: true,
      uniqueWordsTodayAfter: 2,
      dailyGoal: 20,
      dailyGoalBonusAlreadyAwarded: false,
    });
    expect(repeatToday.answerXp).toBe(0);
  });

  it('enforces transparent unlimited-mode streak threshold (10 unique words) and league tiers', () => {
    expect(getStreakRequirement(0)).toBe(10);
    expect(getStreakRequirement(30)).toBe(30);
    expect(calculateLevelFromXp(0)).toBe(1);
    expect(calculateLevelFromXp(400)).toBe(3);
    expect(computeLeagueTier(50)).toBe('bronze');
    expect(computeLeagueTier(350)).toBe('silver');
    expect(computeLeagueTier(1200)).toBe('gold');
    expect(computeLeagueTier(3000)).toBe('diamond');
  });
});

describe('Zekimo Social Permissions & Importer Validation', () => {
  it('respects leaderboard privacy and friend-only filtering', () => {
    const base = loadLocalWorkspace();
    const state: LocalWorkspaceState = {
      ...base,
      profiles: {
        ...base.profiles,
        friend1: {
          ...base.profiles[base.activeUserId],
          id: 'friend1',
          username: 'ayse',
          display_name: 'Ayşe',
          role: 'member',
          xp_total: 420,
          privacy_settings: { ...defaultPrivacy(), show_on_leaderboard: false, show_streak_to_friends: false },
          streak_count: 9,
        },
        stranger1: {
          ...base.profiles[base.activeUserId],
          id: 'stranger1',
          username: 'carlos',
          display_name: 'Carlos',
          role: 'member',
          xp_total: 900,
          privacy_settings: { ...defaultPrivacy(), show_on_leaderboard: true },
        },
      },
      friendships: [
        { id: 'f1', requester_id: base.activeUserId, addressee_id: 'friend1', status: 'accepted' },
      ],
    };

    const friendsBoard = buildLocalLeaderboard(state, 'friends');
    expect(friendsBoard.map((r) => r.username)).toContain('ayse');
    expect(friendsBoard.map((r) => r.username)).not.toContain('carlos');
    expect(friendsBoard.find((r) => r.username === 'ayse')?.streak_count).toBe(0);

    const globalBoard = buildLocalLeaderboard(state, 'global');
    expect(globalBoard.map((r) => r.username)).not.toContain('ayse');
    expect(globalBoard.map((r) => r.username)).toContain('carlos');
  });

  it('tracks independent SRS states per direction and rejects duplicate CSV imports', () => {
    const ws = loadLocalWorkspace();
    const cardsEsEn = buildStudyCardsForDirection(ws.entries, 'es-en');
    const card = cardsEsEn[0];

    const { workspace: updated, result } = submitLocalAnswer(ws, card, card.senseId, 1200, false);
    expect(result.isCorrect).toBe(true);
    expect(result.newlyUnlockedAchievements).toContain('first_step');
    expect(result.xpAwarded).toBe(35); // 15 base + 20 first_step badge
    expect(updated.srsByUser[updated.activeUserId][`es-en:${card.senseId}`]).toBeDefined();
    expect(updated.srsByUser[updated.activeUserId][`en-es:${card.senseId}`]).toBeUndefined();

    const csv = [
      'language,canonical_word,part_of_speech,gender,article,cefr_level,semantic_domain,sense_index,definition_note,example_sentence,target_language,translation_text,example_translation',
      'es,perro,noun,m,el,A0,animals,1,,El perro corre.,en,dog,The dog runs.',
      'es,estrella,noun,f,la,A1,nature,1,,Una estrella brilla en el cielo.,en,star,A star shines in the sky.',
    ].join('\n');

    const parsed = parseImportPayload(csv, ws.entries);
    expect(parsed.duplicatesInPayload).toBe(1); // 'perro' already exists in starter lexicon
    expect(parsed.valid).toHaveLength(1);
    expect(parsed.valid[0].canonical_word).toBe('estrella');
  });
});

describe('Zekimo Spanish A1–C2 Corpus Splitter', () => {
  it('extracts el/la articles and feminine el-noun exceptions accurately', () => {
    expect(extractSpanishNounInfo('el perro', 'noun')).toEqual({
      canonicalWord: 'perro',
      article: 'el',
      gender: 'm',
    });
    expect(extractSpanishNounInfo('la mesa', 'noun')).toEqual({
      canonicalWord: 'mesa',
      article: 'la',
      gender: 'f',
    });
    expect(extractSpanishNounInfo('el agua', 'noun')).toEqual({
      canonicalWord: 'agua',
      article: 'el',
      gender: 'f',
    });
    expect(extractSpanishNounInfo('caminar', 'verb')).toEqual({
      canonicalWord: 'caminar',
      article: null,
      gender: null,
    });
  });

  it('sorts BOM-prefixed CSV rows into A1 through C2, folds legacy A0/C3 rows and deduplicates lemmas', () => {
    const sampleCsv = '\uFEFF' + [
      'Level,Spanish,English,Type,Frequency rank,Source',
      'A1,hola,hello,expression / other,,curated',
      'A1,el agua,water,noun,120,frequency',
      'A1,el perro,dog,noun,450,frequency',
      'A1,el perro,dog duplicate,noun,451,frequency',
      'A2,el equipaje,luggage,noun,1800,frequency',
      'B1,lograr,to achieve,verb,2500,frequency',
      'B2,el desafío,challenge,noun,4200,frequency',
      'C1,dilucidar,to clarify,verb,7800,frequency',
      'C2,efímero,ephemeral,adjective,9100,frequency',
      'C2,el palimpsesto,palimpsest,noun,11850,frequency',
      'C2,inmarcesible,unfading,adjective,12200,frequency',
      'A0,gracias,thank you,expression / other,,curated',
      'C3,el abigeato,cattle rustling,noun,14900,frequency',
    ].join('\n');

    const res = splitSpanishCsvByLevel(sampleCsv, 'test-spanish.csv');
    expect(res.duplicatesSkipped).toBe(1);
    expect(res.errors).toHaveLength(0);
    expect(Object.keys(res.byLevel)).toEqual(['A1', 'A2', 'B1', 'B2', 'C1', 'C2']);
    expect(res.byLevel.A1.map((e) => e.canonical_word)).toContain('hola');
    expect(res.byLevel.A1.map((e) => e.canonical_word)).toContain('agua');
    expect(res.byLevel.A1.map((e) => e.canonical_word)).toContain('gracias');
    expect(res.byLevel.A1.map((e) => e.canonical_word)).toContain('perro');
    expect(res.byLevel.A2.map((e) => e.canonical_word)).toContain('equipaje');
    expect(res.byLevel.B1.map((e) => e.canonical_word)).toContain('lograr');
    expect(res.byLevel.B2.map((e) => e.canonical_word)).toContain('desafío');
    expect(res.byLevel.C1.map((e) => e.canonical_word)).toContain('dilucidar');
    expect(res.byLevel.C2.map((e) => e.canonical_word)).toContain('efímero');
    expect(res.byLevel.C2.map((e) => e.canonical_word)).toContain('palimpsesto');
    expect(res.byLevel.C2.map((e) => e.canonical_word)).toContain('inmarcesible');
    expect(res.byLevel.C2.map((e) => e.canonical_word)).toContain('abigeato');
  });

  it('distributes all 2,500+ lemmas into un-capped A1–C2 official decks and builds 4 distinct distractors', () => {
    const rows = ['Level,Spanish,English,Type,Frequency rank,Source'];
    const levels = ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'];
    for (let i = 0; i < 2500; i++) {
      const lvl = levels[i % levels.length];
      rows.push(`${lvl},el termino_${i},meaning_${i},noun,${i + 1},frequency`);
    }
    const split = splitSpanishCsvByLevel(rows.join('\n'), 'scale.csv');
    const decks = buildSpanishLevelDecks(split.entries, 'owner');
    const totalInDecks = decks.reduce((sum, d) => sum + d.sense_ids.length, 0);
    expect(totalInDecks).toBe(2500);
    expect(decks.some((d) => d.sense_ids.length > 100)).toBe(true);

    const cards = buildStudyCardsForDirection(split.entries, 'es-en');
    expect(cards.length).toBe(2500);
    const opts = buildMultipleChoiceOptions(cards[500], cards, () => 0.33);
    expect(opts).toHaveLength(4);
    expect(new Set(opts.map((o) => o.translationText)).size).toBe(4);
  });
});

describe('GitHub Spanish Dataset Preservation & Preparation', () => {
  it('parses Doozan es-en.data _____ blocks and strips Wiktionary (# ...) notes', () => {
    const sample = [
      '_____',
      'casa',
      'pos: n',
      '  g: f',
      '  gloss: house',
      '_____',
      'perro',
      'pos: n',
      '  g: m',
      '  gloss: dog (# Any member of the subspecies Canis lupus familiaris (domesticated))',
    ].join('\n');

    const parsed = parseDoozanEsEnData(sample);
    expect(parsed.get('casa')?.[0]).toEqual({ pos: 'noun', gender: 'f', gloss: 'house' });
    expect(parsed.get('perro')?.[0]).toEqual({ pos: 'noun', gender: 'm', gloss: 'dog' });
  });

  it('preserves original GitHub files in data/github and prepares processed datasets in data/processed', () => {
    const root = process.cwd();
    const manifestPath = path.join(root, 'data', 'github', 'MANIFEST.json');
    const summaryPath = path.join(root, 'data', 'processed', 'spanish_github_summary.json');

    expect(fs.existsSync(manifestPath)).toBe(true);
    expect(fs.existsSync(summaryPath)).toBe(true);

    const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf-8'));
    const summary = JSON.parse(fs.readFileSync(summaryPath, 'utf-8'));

    expect(manifest.files).toHaveLength(14);
    for (const file of manifest.files) {
      expect(fs.existsSync(path.join(root, file.localPath))).toBe(true);
    }
    expect(summary.datasets.doozanCount).toBe(15000);
    expect(summary.datasets.greenantsCount).toBe(1928);
  });
});

import {
  BACKGROUND_PRESETS,
  COLOR_MODE_STORAGE_KEY,
  CUSTOMIZATION_STORAGE_KEY,
  FONT_OPTIONS,
  FONT_SAMPLE_SENTENCE,
  MAX_BACKGROUND_BYTES,
  VISUAL_THEMES,
  clampNumber,
  computeContrastForeground,
  getDefaultCustomization,
  getThemeDefaultFont,
  loadCustomizationSettings,
  loadSavedColorMode,
  normalizeHexColor,
  saveColorMode,
  saveCustomizationSettings,
  validateBackgroundImageFile,
} from '../lib/customization';

describe('Zekimo Customization System (7 Themes, Font Pairings, Validation & Persistence)', () => {
  it('defines all 7 distinct themes (no Frosted Glass) and exact theme-default font pairings', () => {
    expect(VISUAL_THEMES.map((t) => t.id)).toEqual([
      'osmo',
      'liquid-glass',
      'frutiger-aero',
      'neon',
      'retro',
      'chalkboard',
      'risograph',
    ]);
    expect(VISUAL_THEMES.some((t) => (t.id as string) === 'frosted-glass')).toBe(false);

    expect(getThemeDefaultFont('osmo')).toBe('nunito');
    expect(getThemeDefaultFont('liquid-glass')).toBe('inter');
    expect(getThemeDefaultFont('frutiger-aero')).toBe('nunito-sans');
    expect(getThemeDefaultFont('neon')).toBe('space-grotesk');
    expect(getThemeDefaultFont('retro')).toBe('space-mono');
    expect(getThemeDefaultFont('chalkboard')).toBe('patrick-hand');
    expect(getThemeDefaultFont('risograph')).toBe('space-grotesk');

    expect(FONT_OPTIONS.map((f) => f.id)).toEqual([
      'nunito',
      'inter',
      'roboto',
      'nunito-sans',
      'dm-sans',
      'space-grotesk',
      'space-mono',
      'patrick-hand',
    ]);
    for (const font of FONT_OPTIONS) {
      expect(font.license).toBe('SIL OFL 1.1');
    }
    const retroFonts = FONT_OPTIONS.filter((f) => f.isRetro);
    expect(retroFonts.map((f) => f.id)).toEqual(['space-mono']);

    expect(FONT_SAMPLE_SENTENCE).toBe('¡Hola! ¿Cómo estás? Estoy aprendiendo español.');
    expect(BACKGROUND_PRESETS.length).toBe(7);
  });

  it('clamps numeric sliders, normalizes hex colors, and picks accessible contrast foregrounds', () => {
    expect(clampNumber(10, 25, 95)).toBe(25);
    expect(clampNumber(120, 25, 95)).toBe(95);
    expect(clampNumber(62.6, 25, 95)).toBe(63);

    expect(normalizeHexColor('#ABC')).toBe('#aabbcc');
    expect(normalizeHexColor('invalid', '#0284c7')).toBe('#0284c7');

    expect(computeContrastForeground('#059669')).toBe('#ffffff');
    expect(computeContrastForeground('#facc15')).toBe('#0f172a');
  });

  it('validates local background image MIME types and 8 MB file size limit', () => {
    const validPng = new File([new Uint8Array(1024)], 'wallpaper.png', { type: 'image/png' });
    const invalidSvg = new File(['<svg />'], 'vector.svg', { type: 'image/svg+xml' });
    const oversized = new File([new Uint8Array(16)], 'huge.jpg', { type: 'image/jpeg' });
    Object.defineProperty(oversized, 'size', { value: MAX_BACKGROUND_BYTES + 1 });

    expect(validateBackgroundImageFile(validPng)).toEqual({ ok: true });
    expect(validateBackgroundImageFile(invalidSvg)).toEqual({ ok: false, reason: 'type' });
    expect(validateBackgroundImageFile(oversized)).toEqual({ ok: false, reason: 'size' });
  });

  it('persists customization, handles automatic vs manual font override, color mode, and safely migrates removed themes', () => {
    const store = new Map<string, string>();
    Object.defineProperty(globalThis, 'localStorage', {
      configurable: true,
      value: {
        getItem: (k: string) => store.get(k) ?? null,
        setItem: (k: string, v: string) => store.set(k, v),
        removeItem: (k: string) => store.delete(k),
      },
    });

    const defaults = getDefaultCustomization();
    expect(defaults.visualTheme).toBe('frutiger-aero');
    expect(defaults.fontFamily).toBe('nunito-sans');
    expect(defaults.fontOverride).toBe(false);
    expect(loadCustomizationSettings()).toEqual(defaults);

    // Automatic mode adopts the theme's default font if fontOverride is false
    saveCustomizationSettings({
      ...defaults,
      visualTheme: 'neon',
      fontFamily: 'inter',
      fontOverride: false,
      glowIntensity: 85,
      backgroundPreset: 'cyber-grid',
    });
    const autoLoaded = loadCustomizationSettings();
    expect(autoLoaded.visualTheme).toBe('neon');
    expect(autoLoaded.fontFamily).toBe('space-grotesk');
    expect(autoLoaded.glowIntensity).toBe(85);
    expect(autoLoaded.backgroundPreset).toBe('cyber-grid');

    // Manual override preserves custom font selection independently of theme
    saveCustomizationSettings({
      ...defaults,
      visualTheme: 'frutiger-aero',
      fontFamily: 'space-mono',
      fontOverride: true,
      accentColor: '#0284c7',
      glassOpacity: 40,
      blurIntensity: 24,
      borderRadius: 22,
      animationsEnabled: false,
      backgroundPreset: 'aero-horizon',
    });

    const loaded = loadCustomizationSettings();
    expect(loaded.visualTheme).toBe('frutiger-aero');
    expect(loaded.fontFamily).toBe('space-mono');
    expect(loaded.fontOverride).toBe(true);
    expect(loaded.accentColor).toBe('#0284c7');
    expect(loaded.glassOpacity).toBe(40);
    expect(loaded.blurIntensity).toBe(24);
    expect(loaded.borderRadius).toBe(22);
    expect(loaded.animationsEnabled).toBe(false);
    expect(loaded.backgroundPreset).toBe('aero-horizon');

    // Light / Dark color mode persistence
    expect(loadSavedColorMode('light')).toBe('light');
    saveColorMode('dark');
    expect(store.get(COLOR_MODE_STORAGE_KEY)).toBe('dark');
    expect(loadSavedColorMode('light')).toBe('dark');

    // Legacy removed theme ('frosted-glass') & out-of-bounds values fall back safely
    store.set(
      CUSTOMIZATION_STORAGE_KEY,
      JSON.stringify({
        visualTheme: 'frosted-glass',
        fontFamily: 'comic-sans',
        accentColor: 'not-a-hex',
        glassOpacity: 999,
        blurIntensity: -50,
        glowIntensity: 500,
        borderRadius: -8,
      }),
    );
    const sanitized = loadCustomizationSettings();
    expect(sanitized.visualTheme).toBe('frutiger-aero');
    expect(sanitized.fontFamily).toBe('nunito-sans');
    expect(sanitized.fontOverride).toBe(false);
    expect(sanitized.accentColor).toBe(defaults.accentColor);
    expect(sanitized.glassOpacity).toBe(95);
    expect(sanitized.blurIntensity).toBe(0);
    expect(sanitized.glowIntensity).toBe(100);
    expect(sanitized.borderRadius).toBe(0);
  });
});

import {
  buildFrenchLevelDecks,
  buildJapaneseLevelDecks,
  detectCsvDelimiter,
  parseFrenchCsv,
  parseJapaneseCsv,
} from '../lib/languageCsvImport';

describe('French & Japanese (Kanji) CSV Import System', () => {
  it('auto-detects comma, semicolon, and tab delimiters with UTF-8 BOM', () => {
    expect(detectCsvDelimiter('\uFEFFfrench,english,level\nbonjour,hello,A1')).toBe(',');
    expect(detectCsvDelimiter('\uFEFFfrench;english;level\nbonjour;hello;A1')).toBe(';');
    expect(detectCsvDelimiter('\uFEFFkanji\thiragana\tenglish\n日本語\tにほんご\tJapanese')).toBe('\t');
  });

  it('parses French CSV with semicolon delimiter, UTF-8 accents, A1–C2 (folding legacy A0/C3), optional fields, duplicates, and explicit invalid rows', () => {
    const csv = '\uFEFF' + [
      'french;english;turkish;level;part_of_speech;gender;plural;pronunciation;example_french;example_english;frequency_rank',
      'le cœur;heart;kalp;A0;noun;m;les cœurs;/kœʁ/;Il a un grand cœur.;He has a big heart.;120',
      'être;to be;olmak;A1;verb;;;/ɛtʁ/;Je suis prêt.;I am ready.;1',
      'le cœur;heart;kalp;A0;noun;m;les cœurs;/kœʁ/;;;121', // duplicate
      ';missing french word;eksik;A1;noun;;;;;;5', // invalid: missing french
      'façade;;;B1;noun;f;;;;;400', // invalid: missing translation
      'éphémère;ephemeral;;C3;adjective;;;;;;999', // legacy C3 folds into C2
      'merveilleux;wonderful;;Z9;adjective;;;;;;998', // invalid: unknown level
    ].join('\n');

    const res = parseFrenchCsv(csv, 'french-semicolon.csv');
    expect(res.detectedDelimiter).toBe(';');
    expect(res.structuralErrors).toHaveLength(0);
    expect(res.entries).toHaveLength(3);
    expect(res.duplicateRows).toHaveLength(1);
    expect(res.invalidRows).toHaveLength(3); // Never silently discarded
    expect(res.invalidRows.map((r) => r.rowNumber)).toEqual([5, 6, 8]);
    expect(res.originalCsv).toBe(csv);

    const coeur = res.entries[0];
    expect(coeur.canonical_word).toBe('le cœur');
    expect(coeur.cefr_level).toBe('A1');
    expect(res.entries.find((e) => e.canonical_word === 'éphémère')?.cefr_level).toBe('C2');
    expect(coeur.french_gender).toBe('m');
    expect(coeur.plural).toBe('les cœurs');
    expect(coeur.pronunciation).toBe('/kœʁ/');
    expect(coeur.turkish_translation).toBe('kalp');

    const frTrCards = buildStudyCardsForDirection(res.entries, 'fr-tr');
    expect(frTrCards).toHaveLength(2);
    expect(frTrCards[0].correctTranslation).toBe('kalp');
  });

  it('parses Japanese vocabulary and Kanji without splitting multi-kanji words, fabricating readings/JLPT, or forcing CEFR', () => {
    const tsv = '\uFEFF' + [
      'kanji\thiragana\tkatakana\tromaji\tenglish\tturkish\tjlpt_level\tpart_of_speech\tonyomi\tkunyomi\tstroke_count\texample_japanese\texample_english',
      '日本語\tにほんご\t\tnihongo\tJapanese language\tJaponca\tJLPT N5\tnoun\t\t\t\t日本語を勉強します。\tI study Japanese.',
      '図書館\tとしょかん\t\ttoshokan\tlibrary\tkütüphane\t\tnoun\t\t\t\t図書館へ行きます。\tI go to the library.',
      'コーヒー\t\tコーヒー\tkoohii\tcoffee\tkahve\tBeginner\tnoun\t\t\t\t\t',
      '日\t\t\t\tday; sun\tgün; güneş\tN5\t\tにち、じつ\tひ、び、か\t4\t日本 (nihon) = Japan\t',
      '山\t\t\t\tmountain\tdağ\tB2\tnoun\tサン\tやま\t3\t\t', // invalid: CEFR level rejected for Japanese
      '\t\t\t\tmissing word\t\tN5\tnoun\t\t\t\t\t', // invalid: missing Japanese text
    ].join('\n');

    const res = parseJapaneseCsv(tsv, 'japanese-mixed.tsv');
    expect(res.detectedDelimiter).toBe('\t');
    expect(res.structuralErrors).toHaveLength(0);
    expect(res.entries).toHaveLength(4);
    expect(res.invalidRows).toHaveLength(2);
    expect(res.vocabCount).toBe(3);
    expect(res.kanjiCount).toBe(1);

    // Multi-kanji words preserved intact (never split into individual characters)
    const nihongo = res.entries.find((e) => e.canonical_word === '日本語')!;
    expect(nihongo.entry_kind).toBe('vocab');
    expect(nihongo.hiragana).toBe('にほんご');
    expect(nihongo.jlpt_level).toBe('JLPT N5');
    expect(nihongo.cefr_level).toBeUndefined();

    // Missing JLPT level is NOT fabricated
    const toshokan = res.entries.find((e) => e.canonical_word === '図書館')!;
    expect(toshokan.entry_kind).toBe('vocab');
    expect(toshokan.jlpt_level).toBeNull();
    expect(toshokan.level_label).toBe('Unassigned');
    expect(toshokan.onyomi).toBeUndefined(); // Missing readings are never invented

    // Katakana kept; legacy "Beginner" level folds into JLPT N5
    const coffee = res.entries.find((e) => e.canonical_word === 'コーヒー')!;
    expect(coffee.katakana).toBe('コーヒー');
    expect(coffee.jlpt_level).toBe('JLPT N5');

    // Individual Kanji entry clearly distinguished from vocabulary words
    const hiKanji = res.entries.find((e) => e.canonical_word === '日')!;
    expect(hiKanji.entry_kind).toBe('kanji');
    expect(hiKanji.onyomi).toBe('にち、じつ');
    expect(hiKanji.kunyomi).toBe('ひ、び、か');
    expect(hiKanji.stroke_count).toBe(4);
    expect(hiKanji.cefr_level).toBeUndefined();

    const cards = buildStudyCardsForDirection(res.entries, 'ja-en');
    expect(cards).toHaveLength(4);
    expect(cards.find((c) => c.promptWord === '図書館')?.levelLabel).toBe('Unassigned');
    const opts = buildMultipleChoiceOptions(cards[0], cards, () => 0.25);
    expect(opts).toHaveLength(4);
    expect(opts.filter((o) => o.isCorrect)).toHaveLength(1);
  });

  it('imports the attached real French 15k and Kanji N1 CSV files cleanly and builds study cards & decks', () => {
    const root = process.cwd();
    const frenchPath = path.join(root, 'public', 'assets', 'aistudio', 'french-15k_v2.csv');
    const kanjiPath = path.join(root, 'public', 'assets', 'aistudio', 'kanji-n1_56f41f84.csv');

    const frenchRaw = fs.readFileSync(frenchPath, 'utf-8');
    const frenchParsed = parseFrenchCsv(frenchRaw, 'french-15k.csv');
    expect(frenchParsed.structuralErrors).toHaveLength(0);
    expect(frenchParsed.invalidRows).toHaveLength(0);
    expect(frenchParsed.entries.length).toBeGreaterThan(14000);
    expect(frenchParsed.originalCsv).toBe(frenchRaw);

    const anEntry = frenchParsed.entries.find((e) => e.canonical_word === "l'an (m)");
    expect(anEntry?.french_gender).toBe('m');
    expect(anEntry?.part_of_speech).toBe('noun');

    const frDecks = buildFrenchLevelDecks(frenchParsed.entries, 'owner');
    expect(frDecks.map((d) => d.cefr_level)).toEqual(['A1', 'A2', 'B1', 'B2', 'C1', 'C2']);

    const frCards = buildStudyCardsForDirection(frenchParsed.entries, 'fr-en');
    expect(frCards.length).toBe(frenchParsed.entries.length);
    const frOpts = buildMultipleChoiceOptions(frCards[100], frCards, () => 0.42);
    expect(frOpts).toHaveLength(4);
    expect(new Set(frOpts.map((o) => o.translationText.toLowerCase())).size).toBe(4);

    const kanjiRaw = fs.readFileSync(kanjiPath, 'utf-8');
    const kanjiParsed = parseJapaneseCsv(kanjiRaw, 'kanji-n1.csv');
    expect(kanjiParsed.structuralErrors).toHaveLength(0);
    expect(kanjiParsed.invalidRows).toHaveLength(0);
    expect(kanjiParsed.entries.length).toBeGreaterThan(2300);
    expect(kanjiParsed.kanjiCount).toBe(kanjiParsed.entries.length);
    expect(kanjiParsed.entries.every((e) => e.cefr_level === undefined)).toBe(true);
    expect(kanjiParsed.originalCsv).toBe(kanjiRaw);

    const sunKanji = kanjiParsed.entries.find((e) => e.canonical_word === '日');
    expect(sunKanji?.jlpt_level).toBe('JLPT N5');
    expect(sunKanji?.onyomi).toBe('にち、じつ');
    expect(sunKanji?.kunyomi).toBe('ひ、び、か');
    expect(sunKanji?.stroke_count).toBe(4);

    const jaDecks = buildJapaneseLevelDecks(kanjiParsed.entries, 'owner');
    expect(jaDecks.filter((d) => d.id.startsWith('deck-official-ja-kanji-')).map((d) => d.cefr_level)).toEqual([
      'JLPT N5',
      'JLPT N4',
      'JLPT N3',
      'JLPT N2',
      'JLPT N1',
    ]);
    expect(jaDecks.some((d) => d.id === 'deck-official-ja-kanji')).toBe(true);

    const jaCards = buildStudyCardsForDirection(kanjiParsed.entries, 'ja-en');
    expect(jaCards.length).toBe(kanjiParsed.entries.length);
    const jaOpts = buildMultipleChoiceOptions(jaCards[50], jaCards, () => 0.42);
    expect(jaOpts).toHaveLength(4);
    expect(new Set(jaOpts.map((o) => o.translationText.toLowerCase())).size).toBe(4);
  });
});
