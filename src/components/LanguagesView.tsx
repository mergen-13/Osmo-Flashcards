import { loc } from '../lib/locale';
import { useEffect, useMemo, useState } from 'react';
import {
  ArrowRightLeft,
  BookOpen,
  ChevronLeft,
  ChevronRight,
  Download,
  FileUp,
  Globe,
  Layers,
  Play,
  Plus,
  RotateCcw,
  Search,
  Trash2,
} from 'lucide-react';
import type {
  CefrLevel,
  PartOfSpeech,
  RawVocabEntry,
  SrsStateRecord,
  StudyDirection,
  UiLanguage,
  UserProfile,
  VocabLevel,
  VocabularyDeck,
} from '../types/vocab';
import { LEVEL_DESCRIPTIONS, t } from '../lib/i18n';
import { formatIntervalLabel } from '../lib/fsrs';
import {
  buildSpanishManifest,
  splitSpanishCsvByLevel,
  type SpanishSplitResult,
} from '../lib/spanishCorpus';
import type { StoredLanguageDataset } from '../lib/languageCsvImport';
import { LanguageCsvPanel } from './LanguageCsvPanel';

type LanguageHubTrack = 'spanish' | 'english' | 'french' | 'japanese' | 'upcoming';

interface PlannedLanguageSlot {
  id: string;
  name: string;
  code: string;
  pairLabel: string;
  notes: string;
  createdAt: string;
}

const PLANNED_LANGS_KEY = 'vocabarena_planned_languages_v1';
const LEVELS: CefrLevel[] = ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'];
const BATCH_SIZE = 25;
const PAGE_SIZE = 50;

function loadPlannedLanguages(): PlannedLanguageSlot[] {
  try {
    const raw = localStorage.getItem(PLANNED_LANGS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as PlannedLanguageSlot[]) : [];
  } catch {
    return [];
  }
}

interface LanguagesViewProps {
  profile: UserProfile;
  uiLang: UiLanguage;
  spanishEntries: RawVocabEntry[];
  englishEntries: RawVocabEntry[];
  frenchEntries: RawVocabEntry[];
  japaneseEntries: RawVocabEntry[];
  frenchDatasetMeta: StoredLanguageDataset | null;
  japaneseDatasetMeta: StoredLanguageDataset | null;
  hasUploadedCorpus: boolean;
  uploadedSourceName: string | null;
  srsMap: Record<string, SrsStateRecord>;
  onStudyLanguageLevel: (
    level: VocabLevel,
    direction: StudyDirection,
    batchSenseIds?: string[],
    batchLabel?: string,
  ) => void;
  onCreateDeck: (
    deck: Omit<VocabularyDeck, 'id' | 'owner_id' | 'share_code' | 'created_at'>,
  ) => Promise<void>;
  onLoadSplitSpanishCorpus: (result: SpanishSplitResult) => Promise<void>;
  onResetUploadedCorpus: () => Promise<void>;
  onSaveLanguageDataset: (dataset: StoredLanguageDataset) => Promise<void>;
  onClearLanguageDataset: (language: 'fr' | 'ja') => Promise<void>;
  onOpenAdmin?: () => void;
  /** Opens the hub on a specific course (e.g. from the Home screen). */
  initialTrackOverride?: 'spanish' | 'english' | 'french' | 'japanese';
}

export function LanguagesView({
  profile,
  uiLang,
  spanishEntries,
  englishEntries,
  frenchEntries,
  japaneseEntries,
  frenchDatasetMeta,
  japaneseDatasetMeta,
  hasUploadedCorpus,
  uploadedSourceName,
  srsMap,
  onStudyLanguageLevel,
  onCreateDeck,
  onLoadSplitSpanishCorpus,
  onResetUploadedCorpus,
  onSaveLanguageDataset,
  onClearLanguageDataset,
  onOpenAdmin,
  initialTrackOverride,
}: LanguagesViewProps) {
  const initialTrack: LanguageHubTrack = initialTrackOverride
    ? initialTrackOverride
    : profile.preferred_direction === 'en-tr' || profile.preferred_direction === 'tr-en'
      ? 'english'
      : 'spanish';

  const [activeTrack, setActiveTrack] = useState<LanguageHubTrack>(initialTrack);
  const [esDirection, setEsDirection] = useState<'es-en' | 'en-es'>(
    profile.preferred_direction === 'en-es' ? 'en-es' : 'es-en',
  );
  const [enDirection, setEnDirection] = useState<'en-tr' | 'tr-en'>(
    profile.preferred_direction === 'tr-en' ? 'tr-en' : 'en-tr',
  );

  const [selectedLevel, setSelectedLevel] = useState<CefrLevel | 'ALL'>('A1');
  const [posFilter, setPosFilter] = useState<PartOfSpeech | 'ALL'>('ALL');
  const [articleFilter, setArticleFilter] = useState<'ALL' | 'el' | 'la'>('ALL');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(0);

  // Spanish CSV splitter drawer state
  const [showSplitter, setShowSplitter] = useState(false);
  const [pendingSplit, setPendingSplit] = useState<SpanishSplitResult | null>(null);
  const [pendingFilename, setPendingFilename] = useState<string>('');
  const [busyImport, setBusyImport] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  // Planned future languages state
  const [plannedLanguages, setPlannedLanguages] = useState<PlannedLanguageSlot[]>(() =>
    loadPlannedLanguages(),
  );
  const [newLangName, setNewLangName] = useState('');
  const [newLangCode, setNewLangCode] = useState('');
  const [newLangPair, setNewLangPair] = useState('XX → EN / TR');
  const [newLangNotes, setNewLangNotes] = useState('');

  useEffect(() => {
    try {
      localStorage.setItem(PLANNED_LANGS_KEY, JSON.stringify(plannedLanguages));
    } catch {
      // Storage fallback
    }
  }, [plannedLanguages]);

  const currentDirection: StudyDirection =
    activeTrack === 'english' ? enDirection : esDirection;

  const activeLanguageEntries =
    activeTrack === 'english' ? englishEntries : spanishEntries;

  const spanishManifest = useMemo(
    () =>
      buildSpanishManifest(
        spanishEntries,
        uploadedSourceName ?? 'Zekimo Spanish A1–C2 Lexicon',
      ),
    [spanishEntries, uploadedSourceName],
  );

  const spanishTotalStudied = useMemo(() => {
    let studied = 0;
    for (const e of spanishEntries) {
      if (e.id && srsMap[`${esDirection}:${e.id}`]?.reps > 0) studied++;
    }
    return studied;
  }, [spanishEntries, srsMap, esDirection]);

  const englishTotalStudied = useMemo(() => {
    let studied = 0;
    for (const e of englishEntries) {
      if (e.id && srsMap[`${enDirection}:${e.id}`]?.reps > 0) studied++;
    }
    return studied;
  }, [englishEntries, srsMap, enDirection]);

  const frenchTotalStudied = useMemo(() => {
    let studied = 0;
    for (const e of frenchEntries) {
      if (!e.id) continue;
      if (
        srsMap[`fr-en:${e.id}`]?.reps > 0 ||
        srsMap[`en-fr:${e.id}`]?.reps > 0 ||
        srsMap[`fr-tr:${e.id}`]?.reps > 0 ||
        srsMap[`tr-fr:${e.id}`]?.reps > 0
      ) {
        studied++;
      }
    }
    return studied;
  }, [frenchEntries, srsMap]);

  const japaneseTotalStudied = useMemo(() => {
    let studied = 0;
    for (const e of japaneseEntries) {
      if (!e.id) continue;
      if (
        srsMap[`ja-en:${e.id}`]?.reps > 0 ||
        srsMap[`en-ja:${e.id}`]?.reps > 0 ||
        srsMap[`ja-tr:${e.id}`]?.reps > 0 ||
        srsMap[`tr-ja:${e.id}`]?.reps > 0
      ) {
        studied++;
      }
    }
    return studied;
  }, [japaneseEntries, srsMap]);

  // Per-level stats for whichever active language track (Spanish or English) is selected
  const levelStats = useMemo(() => {
    return LEVELS.map((lvl) => {
      const items = activeLanguageEntries.filter((e) => e.cefr_level === lvl);
      let studied = 0;
      let elCount = 0;
      let laCount = 0;
      let nounCount = 0;
      let verbCount = 0;
      let adjCount = 0;
      let minRank: number | null = null;
      let maxRank: number | null = null;

      for (const item of items) {
        if (item.part_of_speech === 'noun') nounCount++;
        if (item.part_of_speech === 'verb') verbCount++;
        if (item.part_of_speech === 'adjective') adjCount++;
        if (item.article === 'el') elCount++;
        if (item.article === 'la') laCount++;
        if (item.frequency_rank !== null && item.frequency_rank !== undefined) {
          minRank = minRank === null ? item.frequency_rank : Math.min(minRank, item.frequency_rank);
          maxRank = maxRank === null ? item.frequency_rank : Math.max(maxRank, item.frequency_rank);
        }
        if (item.id) {
          const srs = srsMap[`${currentDirection}:${item.id}`];
          if (srs && srs.reps > 0) {
            studied++;
          }
        }
      }

      return {
        level: lvl,
        items,
        count: items.length,
        nounCount,
        verbCount,
        adjCount,
        studied,
        elCount,
        laCount,
        minRank,
        maxRank,
      };
    });
  }, [activeLanguageEntries, srsMap, currentDirection]);

  const filteredEntries = useMemo(() => {
    const q = search.trim().toLowerCase();
    return activeLanguageEntries.filter((e) => {
      if (selectedLevel !== 'ALL' && e.cefr_level !== selectedLevel) return false;
      if (posFilter !== 'ALL' && e.part_of_speech !== posFilter) return false;
      if (activeTrack === 'spanish' && articleFilter !== 'ALL' && e.article !== articleFilter) {
        return false;
      }
      if (!q) return true;
      return (
        e.canonical_word.toLowerCase().includes(q) ||
        e.translation_text.toLowerCase().includes(q)
      );
    });
  }, [activeLanguageEntries, activeTrack, selectedLevel, posFilter, articleFilter, search]);

  const totalPages = Math.max(1, Math.ceil(filteredEntries.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages - 1);
  const pageItems = filteredEntries.slice(safePage * PAGE_SIZE, (safePage + 1) * PAGE_SIZE);

  const levelBatches = useMemo(() => {
    if (selectedLevel === 'ALL' || activeTrack === 'upcoming') return [];
    const list = activeLanguageEntries.filter((e) => e.cefr_level === selectedLevel && e.id);
    const batches: Array<{ index: number; start: number; end: number; senseIds: string[] }> = [];
    for (let i = 0; i < list.length; i += BATCH_SIZE) {
      const slice = list.slice(i, i + BATCH_SIZE);
      batches.push({
        index: batches.length + 1,
        start: i + 1,
        end: i + slice.length,
        senseIds: slice.map((x) => x.id!),
      });
    }
    return batches;
  }, [activeLanguageEntries, activeTrack, selectedLevel]);

  const handleSelectTrack = (track: LanguageHubTrack) => {
    setActiveTrack(track);
    setSelectedLevel('A1');
    setPosFilter('ALL');
    setArticleFilter('ALL');
    setSearch('');
    setPage(0);
  };

  const handleCsvFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const text = String(reader.result ?? '');
      const result = splitSpanishCsvByLevel(text, file.name);
      setPendingFilename(file.name);
      setPendingSplit(result);
    };
    reader.readAsText(file);
  };

  const handleConfirmSplitLoad = async () => {
    if (!pendingSplit || pendingSplit.entries.length === 0) return;
    setBusyImport(true);
    try {
      await onLoadSplitSpanishCorpus(pendingSplit);
      setStatusMsg(
        t(
          uiLang,
          `Loaded ${pendingSplit.entries.length.toLocaleString()} Spanish lemmas distributed across A1–C2.`,
          `${pendingSplit.entries.length.toLocaleString()} İspanyolca sözcük A1–C2 destelerine dağıtılıp yüklendi.`,
        ),
      );
      setPendingSplit(null);
      setShowSplitter(false);
      setPage(0);
    } finally {
      setBusyImport(false);
    }
  };

  const handleDownloadSplitBundle = () => {
    const payload = {
      manifest: spanishManifest,
      levels: LEVELS.reduce(
        (acc, lvl) => {
          acc[lvl] = spanishEntries.filter((e) => e.cefr_level === lvl);
          return acc;
        },
        {} as Record<CefrLevel, RawVocabEntry[]>,
      ),
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'spanish_a0_c3_split.json';
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleSaveLevelDeck = async (lvl: CefrLevel) => {
    const items = activeLanguageEntries
      .filter((e) => e.cefr_level === lvl && e.id)
      .map((e) => e.id!);
    if (items.length === 0) return;
    const langName = activeTrack === 'english' ? 'English' : 'Spanish';
    const langTr = activeTrack === 'english' ? 'İngilizce' : 'İspanyolca';
    const deckTitle = `${langName} ${lvl} Track`;

    await onCreateDeck({
      owner_username: profile.username,
      title: deckTitle,
      description: t(
        uiLang,
        `Canonical ${langName} ${lvl} vocabulary set (${items.length} words).`,
        `${lvl} düzeyi ${langTr} temel sözcük destesi (${items.length} kelime).`,
      ),
      direction: currentDirection,
      cefr_level: lvl,
      is_public: true,
      is_official: false,
      sense_ids: items,
    });
    setStatusMsg(
      t(
        uiLang,
        `Saved "${deckTitle}" to Shared Decks.`,
        `"${deckTitle}" Paylaşılan Destelere kaydedildi.`,
      ),
    );
  };

  const handleAddPlannedLanguage = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newLangName.trim() || !newLangCode.trim()) return;
    const slot: PlannedLanguageSlot = {
      id: `plan-${Date.now()}`,
      name: newLangName.trim(),
      code: newLangCode.trim().toUpperCase().slice(0, 5),
      pairLabel: newLangPair.trim() || 'XX → EN',
      notes: newLangNotes.trim(),
      createdAt: new Date().toISOString(),
    };
    setPlannedLanguages((prev) => [slot, ...prev]);
    setNewLangName('');
    setNewLangCode('');
    setNewLangNotes('');
    setStatusMsg(
      t(
        uiLang,
        `Added ${slot.name} (${slot.code}) to your upcoming language slots.`,
        `${slot.name} (${slot.code}) sonraki dil planına eklendi.`,
      ),
    );
  };

  const handleRemovePlannedLanguage = (id: string) => {
    setPlannedLanguages((prev) => prev.filter((item) => item.id !== id));
  };

  return (
    <div className="mx-auto max-w-6xl space-y-8">
      {/* Header & Language Hub Selector */}
      <section className="space-y-5 border-b border-slate-200 pb-6 dark:border-slate-800">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <div className="va-accent-text text-xs font-semibold uppercase tracking-wider">
              {t(uiLang, 'Language Tracks · A1–C2 Architecture', 'Dil Bölümleri · A1–C2 Yapısı')}
            </div>
            <h1 className="mt-1 font-display text-3xl font-bold tracking-tight text-slate-900 dark:text-slate-50">
              {t(uiLang, 'Languages', 'Diller')}
            </h1>
            <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-400">
              {t(
                uiLang,
                'Switch between Spanish, English, French, Japanese / Kanji, and upcoming language slots.',
                'İspanyolca, İngilizce, Fransızca, Japonca / Kanji ve sonradan eklenecek diller arasında geçiş yapın.',
              )}
            </p>
          </div>

          {profile.role === 'owner' && onOpenAdmin && (
            <button
              type="button"
              onClick={onOpenAdmin}
              className="va-btn-secondary px-3.5 py-2 text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer"
            >
              {t(uiLang, 'Admin & Corpus Importer', 'Yönetim & Veri İçe Aktar')}
            </button>
          )}
        </div>

        {/* Language Switcher Cards: Spanish | English | French | Japanese (Kanji) | Upcoming */}
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
          {/* Spanish Track Card */}
          <button
            type="button"
            onClick={() => handleSelectTrack('spanish')}
            className={`va-card flex flex-col justify-between p-5 text-left transition-colors cursor-pointer ${
              activeTrack === 'spanish' ? 'va-selected-ring' : ''
            }`}
          >
            <div>
              <div className="flex items-center justify-between gap-2">
                <span className="va-accent-text font-mono text-xs font-bold">
                  ES ↔ EN
                </span>
                <span className="text-xs font-semibold text-slate-500 dark:text-slate-400 tabular-nums">
                  {spanishEntries.length.toLocaleString()} {t(uiLang, 'lemmas', 'sözcük')}
                </span>
              </div>
              <h2 className="mt-2 font-display text-lg font-bold text-slate-900 dark:text-slate-50">
                {t(uiLang, 'Spanish · Español', 'İspanyolca · Español')}
              </h2>
              <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">
                {t(
                  uiLang,
                  'Full A1–C2 corpus with el/la gender tags and frequency progression.',
                  'el/la cinsiyet etiketleri ve frekans sıralamasıyla tam A1–C2 sözlüğü.',
                )}
              </p>
            </div>
            <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-3 text-xs text-slate-600 dark:border-slate-800 dark:text-slate-400 tabular-nums">
              <span>{t(uiLang, 'Practiced', 'Çalışılan')}</span>
              <span className="font-semibold text-slate-900 dark:text-slate-200">
                {spanishTotalStudied.toLocaleString()} / {spanishEntries.length.toLocaleString()}
              </span>
            </div>
          </button>

          {/* English Track Card */}
          <button
            type="button"
            onClick={() => handleSelectTrack('english')}
            className={`va-card flex flex-col justify-between p-5 text-left transition-colors cursor-pointer ${
              activeTrack === 'english' ? 'va-selected-ring' : ''
            }`}
          >
            <div>
              <div className="flex items-center justify-between gap-2">
                <span className="va-accent-text font-mono text-xs font-bold">
                  EN ↔ TR
                </span>
                <span className="text-xs font-semibold text-slate-500 dark:text-slate-400 tabular-nums">
                  {englishEntries.length.toLocaleString()} {t(uiLang, 'lemmas', 'sözcük')}
                </span>
              </div>
              <h2 className="mt-2 font-display text-lg font-bold text-slate-900 dark:text-slate-50">
                {t(uiLang, 'English · Türkçe', 'İngilizce · Türkçe')}
              </h2>
              <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">
                {t(
                  uiLang,
                  'Bidirectional English–Turkish vocabulary from A1 to C2.',
                  'A1’den C2’ye çift yönlü İngilizce–Türkçe sözlük.',
                )}
              </p>
            </div>
            <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-3 text-xs text-slate-600 dark:border-slate-800 dark:text-slate-400 tabular-nums">
              <span>{t(uiLang, 'Practiced', 'Çalışılan')}</span>
              <span className="font-semibold text-slate-900 dark:text-slate-200">
                {englishTotalStudied.toLocaleString()} / {englishEntries.length.toLocaleString()}
              </span>
            </div>
          </button>

          {/* French Track Card */}
          <button
            type="button"
            onClick={() => handleSelectTrack('french')}
            className={`va-card flex flex-col justify-between p-5 text-left transition-colors cursor-pointer ${
              activeTrack === 'french' ? 'va-selected-ring' : ''
            }`}
          >
            <div>
              <div className="flex items-center justify-between gap-2">
                <span className="va-accent-text font-mono text-xs font-bold">
                  FR · A1–C2
                </span>
                <span className="text-xs font-semibold text-slate-500 dark:text-slate-400 tabular-nums">
                  {frenchEntries.length.toLocaleString()} {t(uiLang, 'words', 'kelime')}
                </span>
              </div>
              <h2 className="mt-2 font-display text-lg font-bold text-slate-900 dark:text-slate-50">
                {t(uiLang, 'French · Français', 'Fransızca · Français')}
              </h2>
              <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">
                {t(
                  uiLang,
                  'CSV import with UTF-8 accents, gender, plural, and A1–C2 levels.',
                  'UTF-8 aksanlar, cinsiyet, çoğul ve A1–C2 düzeyleriyle CSV içe aktarma.',
                )}
              </p>
            </div>
            <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-3 text-xs text-slate-600 dark:border-slate-800 dark:text-slate-400 tabular-nums">
              <span>{frenchEntries.length > 0 ? t(uiLang, 'Practiced', 'Çalışılan') : t(uiLang, 'CSV Import', 'CSV Yükle')}</span>
              <span className="font-semibold text-slate-900 dark:text-slate-200">
                {frenchEntries.length > 0
                  ? `${frenchTotalStudied.toLocaleString()} / ${frenchEntries.length.toLocaleString()}`
                  : t(uiLang, 'Ready', 'Hazır')}
              </span>
            </div>
          </button>

          {/* Japanese / Kanji Track Card */}
          <button
            type="button"
            onClick={() => handleSelectTrack('japanese')}
            className={`va-card flex flex-col justify-between p-5 text-left transition-colors cursor-pointer ${
              activeTrack === 'japanese' ? 'va-selected-ring' : ''
            }`}
          >
            <div>
              <div className="flex items-center justify-between gap-2">
                <span className="va-accent-text font-mono text-xs font-bold">
                  JA · JLPT
                </span>
                <span className="text-xs font-semibold text-slate-500 dark:text-slate-400 tabular-nums">
                  {japaneseEntries.length.toLocaleString()} {t(uiLang, 'items', 'kayıt')}
                </span>
              </div>
              <h2 className="mt-2 font-display text-lg font-bold text-slate-900 dark:text-slate-50">
                {t(uiLang, 'Japanese · 日本語', 'Japonca · 日本語')}
              </h2>
              <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">
                {t(
                  uiLang,
                  'Kanji & vocabulary CSV import with kana, Onyomi/Kunyomi, and JLPT N5–N1.',
                  'Kana, Onyomi/Kunyomi ve JLPT N5–N1 destekli Kanji ve kelime CSV aktarımı.',
                )}
              </p>
            </div>
            <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-3 text-xs text-slate-600 dark:border-slate-800 dark:text-slate-400 tabular-nums">
              <span>{japaneseEntries.length > 0 ? t(uiLang, 'Practiced', 'Çalışılan') : t(uiLang, 'CSV Import', 'CSV Yükle')}</span>
              <span className="font-semibold text-slate-900 dark:text-slate-200">
                {japaneseEntries.length > 0
                  ? `${japaneseTotalStudied.toLocaleString()} / ${japaneseEntries.length.toLocaleString()}`
                  : t(uiLang, 'Ready', 'Hazır')}
              </span>
            </div>
          </button>

          {/* Upcoming / Future Languages Card */}
          <button
            type="button"
            onClick={() => handleSelectTrack('upcoming')}
            className={`va-card flex flex-col justify-between p-5 text-left transition-colors cursor-pointer ${
              activeTrack === 'upcoming' ? 'va-selected-ring' : ''
            }`}
          >
            <div>
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono text-xs font-bold text-slate-500 dark:text-slate-400">
                  + EXPANSION
                </span>
                <span className="text-xs font-semibold text-slate-500 dark:text-slate-400 tabular-nums">
                  {plannedLanguages.length} {t(uiLang, 'queued', 'planlı')}
                </span>
              </div>
              <h2 className="mt-2 font-display text-lg font-bold text-slate-900 dark:text-slate-50">
                {t(uiLang, 'Upcoming', 'Sonraki Diller')}
              </h2>
              <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">
                {t(
                  uiLang,
                  'Reserved workspace to queue new languages and attach datasets later.',
                  'İleride ekleyeceğiniz yeni dilleri ve kelime listelerini bağlamak için hazır alan.',
                )}
              </p>
            </div>
            <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-3 text-xs text-slate-600 dark:border-slate-800 dark:text-slate-400">
              <span>{t(uiLang, 'Status', 'Durum')}</span>
              <span className="font-semibold text-slate-900 dark:text-slate-200">
                {t(uiLang, 'Ready', 'Hazır')}
              </span>
            </div>
          </button>
        </div>
      </section>

      {statusMsg && (
        <div className="flex items-center justify-between rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-900 dark:border-emerald-900/60 dark:bg-emerald-950/40 dark:text-emerald-200">
          <span>{statusMsg}</span>
          <button
            type="button"
            onClick={() => setStatusMsg(null)}
            className="text-xs font-semibold underline cursor-pointer"
          >
            {t(uiLang, 'Dismiss', 'Kapat')}
          </button>
        </div>
      )}

      {/* FRENCH OR JAPANESE TRACK */}
      {activeTrack === 'french' ? (
        <LanguageCsvPanel
          language="fr"
          profile={profile}
          uiLang={uiLang}
          entries={frenchEntries}
          datasetMeta={frenchDatasetMeta}
          srsMap={srsMap}
          onSaveDataset={onSaveLanguageDataset}
          onClearDataset={() => onClearLanguageDataset('fr')}
          onStudyBatch={(level, dir, senseIds, label) =>
            onStudyLanguageLevel(level, dir, senseIds, label)
          }
          onCreateDeck={onCreateDeck}
        />
      ) : activeTrack === 'japanese' ? (
        <LanguageCsvPanel
          language="ja"
          profile={profile}
          uiLang={uiLang}
          entries={japaneseEntries}
          datasetMeta={japaneseDatasetMeta}
          srsMap={srsMap}
          onSaveDataset={onSaveLanguageDataset}
          onClearDataset={() => onClearLanguageDataset('ja')}
          onStudyBatch={(level, dir, senseIds, label) =>
            onStudyLanguageLevel(level, dir, senseIds, label)
          }
          onCreateDeck={onCreateDeck}
        />
      ) : activeTrack === 'upcoming' ? (
        <div className="space-y-6">
          <section className="va-card p-6 space-y-5">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
              <div>
                <h2 className="flex items-center gap-2 font-display text-xl font-bold text-slate-900 dark:text-slate-100">
                  <Globe className="h-5 w-5 va-accent-text" aria-hidden="true" />
                  {t(uiLang, 'Future Language Expansion Slot', 'Yeni Dil Ekleme Alanı')}
                </h2>
                <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
                  {t(
                    uiLang,
                    'Keep track of upcoming languages you want to add next (e.g. German, French, Italian, Japanese). When you upload a verified dataset later, Zekimo keeps vocabulary separate from application code.',
                    'Sonradan ekleyeceğiniz dilleri (ör. Almanca, Fransızca, İtalyanca, Japonca) burada planlayın. Yeni bir kelime listesi yüklediğinizde sözlük verisi uygulama kodundan ayrı tutulur.',
                  )}
                </p>
              </div>

              {profile.role === 'owner' && onOpenAdmin && (
                <button
                  type="button"
                  onClick={onOpenAdmin}
                  className="va-btn-primary inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <FileUp className="h-4 w-4" aria-hidden="true" />
                  {t(uiLang, 'Open CSV / JSON Importer', 'CSV / JSON İçe Aktarıcıyı Aç')}
                </button>
              )}
            </div>

            <form
              onSubmit={handleAddPlannedLanguage}
              className="va-inset grid gap-3 p-4 sm:grid-cols-12"
            >
              <div className="sm:col-span-3">
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  {t(uiLang, 'Language Name', 'Dil Adı')}
                </label>
                <input
                  type="text"
                  required
                  value={newLangName}
                  onChange={(e) => setNewLangName(e.target.value)}
                  placeholder={t(uiLang, 'e.g. German', 'ör. Almanca')}
                  className="va-input mt-1 w-full px-3 py-1.5 text-sm"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  {t(uiLang, 'ISO Code', 'Dil Kodu')}
                </label>
                <input
                  type="text"
                  required
                  maxLength={5}
                  value={newLangCode}
                  onChange={(e) => setNewLangCode(e.target.value)}
                  placeholder="DE"
                  className="va-input mt-1 w-full px-3 py-1.5 font-mono text-sm uppercase"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  {t(uiLang, 'Target Pair', 'Dil Çifti')}
                </label>
                <input
                  type="text"
                  value={newLangPair}
                  onChange={(e) => setNewLangPair(e.target.value)}
                  placeholder="DE → EN"
                  className="va-input mt-1 w-full px-3 py-1.5 font-mono text-sm"
                />
              </div>

              <div className="sm:col-span-3">
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  {t(uiLang, 'Dataset Notes', 'Liste Notu')}
                </label>
                <input
                  type="text"
                  value={newLangNotes}
                  onChange={(e) => setNewLangNotes(e.target.value)}
                  placeholder={t(uiLang, 'e.g. A1–C2 Goethe list', 'ör. A1–C2 kelime listesi')}
                  className="va-input mt-1 w-full px-3 py-1.5 text-sm"
                />
              </div>

              <div className="flex items-end sm:col-span-2">
                <button
                  type="submit"
                  className="va-btn-primary inline-flex w-full items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold cursor-pointer"
                >
                  <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                  {t(uiLang, 'Queue Language', 'Dil Ekle')}
                </button>
              </div>
            </form>

            {plannedLanguages.length === 0 ? (
              <div className="va-inset border-dashed p-8 text-center text-sm text-slate-500 dark:text-slate-400">
                {t(
                  uiLang,
                  'No upcoming languages queued yet. Add any language above whenever you want to reserve a slot.',
                  'Henüz sıraya alınmış bir dil yok. Yukarıdan yeni bir dil yuvası oluşturabilirsiniz.',
                )}
              </div>
            ) : (
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {plannedLanguages.map((item) => (
                  <article
                    key={item.id}
                    className="va-subcard flex flex-col justify-between p-4"
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <span className="va-accent-text font-mono text-xs font-bold">
                          {item.code} · {item.pairLabel}
                        </span>
                        <button
                          type="button"
                          onClick={() => handleRemovePlannedLanguage(item.id)}
                          aria-label={t(uiLang, 'Remove slot', 'Yuvayı kaldır')}
                          className="rounded p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/30 cursor-pointer"
                        >
                          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                      </div>
                      <h3 className="mt-1.5 font-display text-base font-bold text-slate-900 dark:text-slate-100">
                        {item.name}
                      </h3>
                      {item.notes && (
                        <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">{item.notes}</p>
                      )}
                    </div>
                    <div className="mt-3 border-t border-slate-200/60 pt-2 text-xs text-slate-500 dark:border-slate-700/60 dark:text-slate-400">
                      {t(uiLang, 'Awaiting canonical A1–C2 CSV/JSON upload', 'A1–C2 CSV/JSON yüklemesi bekleniyor')}
                    </div>
                  </article>
                ))}
              </div>
            )}
          </section>

          <section className="va-card p-6 space-y-2">
            <h3 className="font-display text-base font-bold text-slate-900 dark:text-slate-100">
              {t(uiLang, 'Dataset Integration Standard', 'Yeni Dil Veri Biçimi')}
            </h3>
            <p className="text-xs text-slate-600 dark:text-slate-400">
              {t(
                uiLang,
                'Every language added later follows the same canonical headword schema across A1–C2:',
                'Sonradan eklenecek her dil aynı A1–C2 temel sözcük yapısını kullanır:',
              )}
            </p>
            <div className="va-inset overflow-x-auto p-3 font-mono text-xs text-slate-700 dark:text-slate-300">
              Level,Word,Translation,Type,Frequency rank,Source · or · language,canonical_word,part_of_speech,cefr_level,target_language,translation_text
            </div>
          </section>
        </div>
      ) : (
        /* ACTIVE SPANISH OR ENGLISH TRACK */
        <>
          {/* Active Language Controls Bar */}
          <section className="va-card flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <div className="font-display text-lg font-bold text-slate-900 dark:text-slate-50">
                {activeTrack === 'spanish'
                  ? t(uiLang, 'Spanish words, A1–C2', 'İspanyolca kelimeler, A1–C2')
                  : t(uiLang, 'English–Turkish words, A1–C2', 'İngilizce–Türkçe kelimeler, A1–C2')}
              </div>
              <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-400 tabular-nums">
                {activeLanguageEntries.length.toLocaleString()}{' '}
                {t(uiLang, 'canonical lemmas', 'temel sözcük')} ·{' '}
                {activeTrack === 'spanish'
                  ? hasUploadedCorpus && uploadedSourceName
                    ? uploadedSourceName
                    : t(uiLang, 'Distributed A1–C2 Spanish Corpus', 'A1–C2 Dağıtılmış İspanyolca Sözlüğü')
                  : t(uiLang, 'Open Starter Lexicon + Imported EN–TR', 'Başlangıç & İçe Aktarılan EN–TR Sözlüğü')}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              {activeTrack === 'spanish' ? (
                <>
                  <div
                    role="group"
                    aria-label={t(uiLang, 'Spanish Study Direction', 'İspanyolca Çalışma Yönü')}
                    className="va-inset flex items-center gap-1 p-1"
                  >
                    {(['es-en', 'en-es'] as const).map((dir) => (
                      <button
                        key={dir}
                        type="button"
                        onClick={() => setEsDirection(dir)}
                        className={`va-radius-xs inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                          esDirection === dir
                            ? 'va-btn-primary shadow-sm'
                            : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-slate-100'
                        }`}
                      >
                        <ArrowRightLeft className="h-3.5 w-3.5" aria-hidden="true" />
                        {dir === 'es-en' ? 'ES → EN' : 'EN → ES'}
                      </button>
                    ))}
                  </div>

                  <button
                    type="button"
                    onClick={() => setShowSplitter((s) => !s)}
                    className="va-btn-primary inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <FileUp className="h-4 w-4" aria-hidden="true" />
                    {showSplitter
                      ? t(uiLang, 'Close CSV Splitter', 'CSV Ayırıcıyı Kapat')
                      : t(uiLang, 'Upload Another CSV', 'Başka CSV Yükle')}
                  </button>
                </>
              ) : (
                <div
                  role="group"
                  aria-label={t(uiLang, 'English Study Direction', 'İngilizce Çalışma Yönü')}
                  className="va-inset flex items-center gap-1 p-1"
                >
                  {(['en-tr', 'tr-en'] as const).map((dir) => (
                    <button
                      key={dir}
                      type="button"
                      onClick={() => setEnDirection(dir)}
                      className={`va-radius-xs inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                        enDirection === dir
                          ? 'va-btn-primary shadow-sm'
                          : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-slate-100'
                      }`}
                    >
                      <ArrowRightLeft className="h-3.5 w-3.5" aria-hidden="true" />
                      {dir === 'en-tr' ? 'EN → TR' : 'TR → EN'}
                    </button>
                  ))}
                </div>
              )}
            </div>
          </section>

          {/* Spanish CSV level splitter drawer */}
          {activeTrack === 'spanish' && showSplitter && (
            <section className="va-card p-6 space-y-4">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <h2 className="font-display text-lg font-bold text-slate-900 dark:text-slate-100">
                    {t(uiLang, 'Spanish Deck A1–C2 Partitioner', 'İspanyolca Deste A1–C2 Ayırıcı')}
                  </h2>
                  <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">
                    {t(
                      uiLang,
                      'Upload a Spanish CSV (Level, Spanish, English, Type, Frequency rank, Source) to automatically extract el/la articles, gender, and sort entries into A1 through C2.',
                      '(Level, Spanish, English, Type, Frequency rank, Source) biçimindeki CSV dosyanızı seçin; el/la artikkelleri ve A1–C2 seviye dağılımı otomatik oluşturulur.',
                    )}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={handleDownloadSplitBundle}
                    className="va-btn-secondary inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold cursor-pointer"
                  >
                    <Download className="h-3.5 w-3.5" aria-hidden="true" />
                    {t(uiLang, 'Export A1–C2 JSON', 'A1–C2 JSON İndir')}
                  </button>

                  {hasUploadedCorpus && (
                    <button
                      type="button"
                      onClick={() => void onResetUploadedCorpus()}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-rose-200 px-3 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-50 dark:border-rose-900/50 dark:text-rose-400 dark:hover:bg-rose-950/30 cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      {t(uiLang, 'Reset Custom Corpus', 'Özel Sözlüğü Sıfırla')}
                    </button>
                  )}
                </div>
              </div>

              <label className="va-inset flex cursor-pointer flex-col items-center justify-center border-2 border-dashed px-6 py-8 text-center transition-colors">
                <FileUp className="h-7 w-7 va-accent-text" aria-hidden="true" />
                <span className="mt-2 text-sm font-semibold text-slate-900 dark:text-slate-100">
                  {pendingFilename
                    ? pendingFilename
                    : t(uiLang, 'Select Spanish CSV to split A1 → C2', 'A1 → C2 ayırmak için İspanyolca CSV seçin')}
                </span>
                <span className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                  {t(
                    uiLang,
                    'Stored locally in IndexedDB so large 15,000+ decks load quickly with zero server cost.',
                    'Büyük 15.000+ kelime desteleri tarayıcınızda IndexedDB içinde hızlı ve ücretsiz saklanır.',
                  )}
                </span>
                <input
                  type="file"
                  accept=".csv,text/csv"
                  onChange={handleCsvFileChange}
                  className="hidden"
                />
              </label>

              {pendingSplit && (
                <div className="va-inset p-4 space-y-4">
                  <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                    <div className="text-sm font-bold text-slate-900 dark:text-slate-100 tabular-nums">
                      {pendingSplit.entries.length.toLocaleString()}{' '}
                      {t(uiLang, 'canonical lemmas parsed', 'temel sözcük ayrıştırıldı')} ·{' '}
                      {pendingSplit.duplicatesSkipped}{' '}
                      {t(uiLang, 'duplicates skipped', 'kopya atlandı')}
                    </div>

                    <button
                      type="button"
                      disabled={busyImport || pendingSplit.entries.length === 0}
                      onClick={() => void handleConfirmSplitLoad()}
                      className="va-btn-primary px-4 py-2 text-xs font-semibold disabled:opacity-40 cursor-pointer"
                    >
                      {busyImport
                        ? t(uiLang, 'Saving...', 'Kaydediliyor...')
                        : t(uiLang, 'Activate Spanish A1–C2 Deck', 'İspanyolca A1–C2 Destesini Etkinleştir')}
                    </button>
                  </div>

                  <div className="grid grid-cols-4 gap-2 sm:grid-cols-8">
                    {LEVELS.map((lvl) => (
                      <div
                        key={lvl}
                        className="va-subcard p-2.5 text-center"
                      >
                        <div className="va-accent-text font-mono text-xs font-bold">
                          {lvl}
                        </div>
                        <div className="mt-0.5 text-sm font-bold text-slate-900 dark:text-slate-100 tabular-nums">
                          {pendingSplit.byLevel[lvl].length.toLocaleString()}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </section>
          )}

          {/* A1–C2 level progression grid */}
          <section className="space-y-3">
            <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
              <h2 className="font-display text-lg font-bold text-slate-900 dark:text-slate-100">
                {t(uiLang, 'A1–C2 Level Decks', 'A1–C2 Seviye Desteleri')}
              </h2>
            </div>

            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {levelStats.map((stat) => {
                const pct =
                  stat.count > 0
                    ? Math.min(100, Math.round((stat.studied / stat.count) * 100))
                    : 0;
                const isSelected = selectedLevel === stat.level;

                return (
                  <article
                    key={stat.level}
                    className={`va-card flex flex-col justify-between p-5 transition-colors ${
                      isSelected ? 'va-selected-ring' : ''
                    }`}
                  >
                    <div>
                      <div className="flex items-baseline justify-between gap-2">
                        <span className="font-mono text-xl font-extrabold text-slate-900 dark:text-slate-50">
                          {stat.level}
                        </span>
                        <span className="font-mono text-xs font-semibold text-slate-500 dark:text-slate-400 tabular-nums">
                          {stat.count.toLocaleString()} {t(uiLang, 'words', 'kelime')}
                        </span>
                      </div>

                      <p className="mt-1 text-xs font-medium text-slate-700 dark:text-slate-300">
                        {loc(LEVEL_DESCRIPTIONS[stat.level][uiLang]).split('·')[1]?.trim()}
                      </p>

                      <div className="mt-3 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                        {activeTrack === 'spanish'
                          ? `${stat.nounCount} ${t(uiLang, 'nouns', 'isim')} (${stat.elCount} el / ${stat.laCount} la) · ${stat.verbCount} ${t(uiLang, 'verbs', 'fiil')}`
                          : `${stat.nounCount} ${t(uiLang, 'nouns', 'isim')} · ${stat.verbCount} ${t(uiLang, 'verbs', 'fiil')} · ${stat.adjCount} ${t(uiLang, 'adj', 'sıfat')}`}
                      </div>

                      {stat.minRank !== null && stat.maxRank !== null && (
                        <div className="mt-1 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                          {t(uiLang, 'Freq rank', 'Frekans')}: #{stat.minRank}–#{stat.maxRank}
                        </div>
                      )}

                      <div className="mt-3">
                        <div className="flex items-center justify-between text-xs text-slate-600 dark:text-slate-400 tabular-nums">
                          <span>{t(uiLang, 'Progress', 'İlerleme')}</span>
                          <span>
                            {stat.studied}/{stat.count} ({pct}%)
                          </span>
                        </div>
                        <div className="va-inset mt-1.5 h-1.5 w-full overflow-hidden rounded-full">
                          <div
                            className="va-accent-bg h-full transition-all duration-200"
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                      </div>
                    </div>

                    <div className="mt-4 flex items-center gap-2 border-t border-slate-200/60 pt-3 dark:border-slate-700/60">
                      <button
                        type="button"
                        disabled={stat.count === 0}
                        onClick={() => onStudyLanguageLevel(stat.level, currentDirection)}
                        className="va-btn-primary inline-flex flex-1 items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold disabled:opacity-40 whitespace-nowrap cursor-pointer"
                      >
                        <Play className="h-3.5 w-3.5" aria-hidden="true" />
                        {t(uiLang, 'Study', 'Çalış')}
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          setSelectedLevel(stat.level);
                          setPage(0);
                        }}
                        className="va-btn-secondary px-3 py-2 text-xs font-semibold whitespace-nowrap cursor-pointer"
                      >
                        {t(uiLang, 'Browse', 'İncele')}
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>
          </section>

          {/* Focused 25-Word Batches for Selected Level */}
          {selectedLevel !== 'ALL' && levelBatches.length > 0 && (
            <section className="va-card p-6 space-y-3">
              <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <h3 className="flex items-center gap-2 font-display text-base font-bold text-slate-900 dark:text-slate-100">
                    <Layers className="h-4 w-4 va-accent-text" aria-hidden="true" />
                    {selectedLevel} · {t(uiLang, '25-Word Practice Sets', '25 Kelimelik Çalışma Setleri')}
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {t(
                      uiLang,
                      'Study structured 25-word sets in sequence or save the level as a shareable deck for friends.',
                      'Sıralı 25 kelimelik setlerle çalışın veya seviyeyi arkadaşlarla paylaşılabilir deste olarak kaydedin.',
                    )}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => void handleSaveLevelDeck(selectedLevel)}
                  className="va-btn-secondary inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                  {t(uiLang, `Save ${selectedLevel} Deck`, `${selectedLevel} Destesini Kaydet`)}
                </button>
              </div>

              <div className="flex flex-wrap gap-2 max-h-36 overflow-y-auto pt-1">
                {levelBatches.slice(0, 48).map((batch) => (
                  <button
                    key={batch.index}
                    type="button"
                    onClick={() =>
                      onStudyLanguageLevel(
                        selectedLevel,
                        currentDirection,
                        batch.senseIds,
                        `${activeTrack === 'english' ? 'English' : 'Spanish'} ${selectedLevel} · Set ${batch.index} (#${batch.start}–${batch.end})`,
                      )
                    }
                    className="va-btn-secondary px-3 py-1.5 text-xs font-semibold tabular-nums cursor-pointer"
                  >
                    {t(uiLang, 'Set', 'Set')} {batch.index} ({batch.start}–{batch.end})
                  </button>
                ))}
              </div>
            </section>
          )}

          {/* Lexicon Explorer */}
          <section className="va-card p-6 space-y-4">
            <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
              <div>
                <h2 className="flex items-center gap-2 font-display text-lg font-bold text-slate-900 dark:text-slate-100">
                  <BookOpen className="h-5 w-5 va-accent-text" aria-hidden="true" />
                  {activeTrack === 'spanish'
                    ? t(uiLang, 'Spanish Lemma Explorer', 'İspanyolca Sözlük Tarayıcı')
                    : t(uiLang, 'English Lemma Explorer', 'İngilizce Sözlük Tarayıcı')}
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                  {filteredEntries.length.toLocaleString()}{' '}
                  {t(uiLang, 'matching canonical entries', 'eşleşen sözcük')}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <div className="relative">
                  <Search
                    className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400"
                    aria-hidden="true"
                  />
                  <input
                    type="search"
                    value={search}
                    onChange={(e) => {
                      setSearch(e.target.value);
                      setPage(0);
                    }}
                    placeholder={
                      activeTrack === 'spanish'
                        ? t(uiLang, 'Search Spanish or English...', 'İspanyolca veya İngilizce ara...')
                        : t(uiLang, 'Search English or Turkish...', 'İngilizce veya Türkçe ara...')
                    }
                    className="va-input w-56 py-1.5 pl-9 pr-3 text-sm"
                  />
                </div>

                <select
                  value={posFilter}
                  onChange={(e) => {
                    setPosFilter(e.target.value as PartOfSpeech | 'ALL');
                    setPage(0);
                  }}
                  aria-label={t(uiLang, 'Filter by part of speech', 'Sözcük türüne göre filtrele')}
                  className="va-input px-3 py-1.5 text-xs font-semibold"
                >
                  <option value="ALL">{t(uiLang, 'All POS', 'Tüm Türler')}</option>
                  <option value="noun">{t(uiLang, 'Nouns', 'İsim')}</option>
                  <option value="verb">{t(uiLang, 'Verbs', 'Fiil')}</option>
                  <option value="adjective">{t(uiLang, 'Adjectives', 'Sıfat')}</option>
                  <option value="adverb">{t(uiLang, 'Adverbs', 'Zarf')}</option>
                  <option value="phrase">{t(uiLang, 'Expressions / Other', 'İfade / Diğer')}</option>
                </select>

                {activeTrack === 'spanish' && (
                  <select
                    value={articleFilter}
                    onChange={(e) => {
                      setArticleFilter(e.target.value as 'ALL' | 'el' | 'la');
                      setPage(0);
                    }}
                    aria-label={t(uiLang, 'Filter by Spanish article', 'İspanyolca artikele göre filtrele')}
                    className="va-input px-3 py-1.5 text-xs font-semibold"
                  >
                    <option value="ALL">{t(uiLang, 'All Articles', 'Tüm Artikkeller')}</option>
                    <option value="el">el (m/sg)</option>
                    <option value="la">la (f)</option>
                  </select>
                )}

                {(selectedLevel !== 'ALL' || posFilter !== 'ALL' || articleFilter !== 'ALL' || search) && (
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedLevel('ALL');
                      setPosFilter('ALL');
                      setArticleFilter('ALL');
                      setSearch('');
                      setPage(0);
                    }}
                    className="va-btn-secondary inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold cursor-pointer"
                  >
                    <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                    {t(uiLang, 'Reset', 'Sıfırla')}
                  </button>
                )}
              </div>
            </div>

            {/* Level Segmented Selector */}
            <div className="va-inset flex flex-wrap items-center gap-1 p-1 w-fit">
              {(['ALL', ...LEVELS] as const).map((lvl) => (
                <button
                  key={lvl}
                  type="button"
                  onClick={() => {
                    setSelectedLevel(lvl);
                    setPage(0);
                  }}
                  className={`va-radius-xs px-3 py-1 text-xs font-semibold transition-colors cursor-pointer ${
                    selectedLevel === lvl
                      ? 'va-btn-primary shadow-sm'
                      : 'text-slate-600 dark:text-slate-300'
                  }`}
                >
                  {lvl === 'ALL' ? t(uiLang, 'All', 'Tümü') : lvl}
                </button>
              ))}
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-slate-200 text-xs text-slate-500 dark:border-slate-800 dark:text-slate-400">
                  <tr>
                    <th className="py-2.5 pr-4 font-semibold">{t(uiLang, 'Level', 'Düzey')}</th>
                    <th className="py-2.5 pr-4 font-semibold">
                      {activeTrack === 'spanish'
                        ? t(uiLang, 'Spanish Lemma', 'İspanyolca')
                        : t(uiLang, 'English Lemma', 'İngilizce')}
                    </th>
                    <th className="py-2.5 pr-4 font-semibold">
                      {activeTrack === 'spanish'
                        ? t(uiLang, 'English', 'İngilizce')
                        : t(uiLang, 'Turkish', 'Türkçe')}
                    </th>
                    <th className="py-2.5 pr-4 font-semibold">{t(uiLang, 'POS', 'Tür')}</th>
                    <th className="py-2.5 pr-4 font-semibold">
                      {activeTrack === 'spanish'
                        ? t(uiLang, 'Rank / Source', 'Frekans / Kaynak')
                        : t(uiLang, 'Domain', 'Alan')}
                    </th>
                    <th className="py-2.5 text-right font-semibold">{t(uiLang, 'SRS', 'Tekrar')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {pageItems.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="py-8 text-center text-sm text-slate-500 dark:text-slate-400">
                        {t(uiLang, 'No lemmas match your filters.', 'Filtrelere uyan sözcük bulunamadı.')}
                      </td>
                    </tr>
                  ) : (
                    pageItems.map((entry) => {
                      const srs = entry.id ? srsMap[`${currentDirection}:${entry.id}`] : undefined;
                      return (
                        <tr
                          key={entry.id ?? `${entry.cefr_level}-${entry.canonical_word}`}
                          className="hover:bg-slate-50 dark:hover:bg-slate-950/60"
                        >
                          <td className="va-accent-text py-2.5 pr-4 font-mono text-xs font-bold">
                            {entry.cefr_level}
                          </td>
                          <td className="py-2.5 pr-4 font-semibold text-slate-900 dark:text-slate-100">
                            {entry.article ? (
                              <span className="mr-1 font-normal text-slate-500 dark:text-slate-400">
                                {entry.article}
                              </span>
                            ) : null}
                            {entry.canonical_word}
                            {entry.gender ? (
                              <span className="ml-1.5 font-mono text-xs font-normal text-slate-400">
                                ({entry.gender})
                              </span>
                            ) : null}
                          </td>
                          <td className="py-2.5 pr-4 text-slate-700 dark:text-slate-300">
                            {entry.translation_text}
                          </td>
                          <td className="py-2.5 pr-4 text-xs capitalize text-slate-500 dark:text-slate-400">
                            {entry.part_of_speech}
                          </td>
                          <td className="py-2.5 pr-4 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                            {activeTrack === 'spanish'
                              ? entry.frequency_rank
                                ? `#${entry.frequency_rank}`
                                : 'curated'
                              : entry.semantic_domain}
                          </td>
                          <td className="py-2.5 text-right text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                            {srs
                              ? formatIntervalLabel(srs.due, uiLang)
                              : t(uiLang, 'New', 'Yeni')}
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>

            {totalPages > 1 && (
              <div className="flex items-center justify-between border-t border-slate-200/60 pt-4 text-xs text-slate-600 dark:border-slate-700/60 dark:text-slate-400 tabular-nums">
                <span>
                  {t(uiLang, 'Page', 'Sayfa')} {safePage + 1} / {totalPages}
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={safePage === 0}
                    onClick={() => setPage((p) => Math.max(0, p - 1))}
                    className="va-btn-secondary inline-flex items-center gap-1 px-3 py-1.5 font-semibold disabled:opacity-40 cursor-pointer"
                  >
                    <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
                    {t(uiLang, 'Prev', 'Önceki')}
                  </button>
                  <button
                    type="button"
                    disabled={safePage >= totalPages - 1}
                    onClick={() => setPage((p) => Math.min(totalPages - 1, p + 1))}
                    className="va-btn-secondary inline-flex items-center gap-1 px-3 py-1.5 font-semibold disabled:opacity-40 cursor-pointer"
                  >
                    {t(uiLang, 'Next', 'Sonraki')}
                    <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </div>
              </div>
            )}
          </section>
        </>
      )}
    </div>
  );
}
