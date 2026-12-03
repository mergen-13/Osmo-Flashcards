import { baseLang, getLocale } from './lib/locale';
import { lazy, startTransition, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { Session } from '@supabase/supabase-js';
import { Flame, Gamepad2, Heart, House, Layers, Moon, Plus, Settings, Sun, Trophy, Users } from 'lucide-react';
import type {
  CefrLevel,
  ChallengeDef,
  DailyGoalOption,
  DatasetSource,
  DeckChallengeRecord,
  PrivacySettings,
  RawVocabEntry,
  StudyCard,
  StudyDirection,
  ThemeMode,
  UiLanguage,
  UserProfile,
  VocabularyDeck,
} from './types/vocab';
import { t } from './lib/i18n';
import { CEFR_LEVELS } from './lib/levels';
import {
  BUILTIN_ACHIEVEMENTS,
  BUILTIN_CHALLENGES,
  buildLocalFriendships,
  buildLocalLeaderboard,
  buildStudyCardsForDirection,
  currentWeekKey,
  defaultPrivacy,
  loadLocalWorkspace,
  saveLocalWorkspace,
  mergeSrsMaps,
  selectSessionCards,
  submitLocalAnswer,
  type SubmitAnswerOptions,
  todayDateKey,
  liveStreak,
  type AnswerSubmissionResult,
  type LocalWorkspaceState,
} from './services/vocabStore';
import type { CustomCardInput } from './components/DecksView';
import { COURSES, COURSE_GLYPH_FONT, courseIdForDirection, HomeView, type CourseId } from './components/HomeView';
import { ThemeBackdrop } from './components/ThemeBackdrop';
import { OsmoWordmark } from './components/OsmoLogo';
import { Splash } from './components/Splash';
import { pin, pinKey } from './lib/pins';
import { DonateModal } from './components/DonateModal';
import { isNativeApp } from './lib/native';
import type { GameKind } from './components/GamesView';
import { AddMenu } from './components/AddMenu';
import { Onboarding, markOnboarded, needsOnboarding } from './components/Onboarding';
import { getImage, newImageRef, putImage } from './lib/imageStore';
import { usePrefs } from './lib/prefs';
import {
  cloudEnabled,
  getSession,
  onSessionChange,
  pullWorkspace,
  pushWorkspace,
  submitDeckForReview,
  countDeckAdd,
  fetchMyProfile,
  logActivityDay,
  type CloudProfile,
  type CommunityDeck,
} from './lib/cloud';
import { fetchAiQuota, type AiQuota } from './lib/aiDecks';
import { BUILT_IN_FRENCH, OLD_BUILT_IN_FRENCH, preloadCoursesInBackground } from './lib/coursePreload';
import { EXTRA_LANGUAGES, buildExtraLevelDecks, loadExtraLanguage } from './lib/extraLanguages';
import { SCRIPT_COURSES, isScriptLanguage, loadScriptCourse, type ScriptCourseData } from './lib/scriptCourses';
import { cleanCourseEntries } from './lib/cleanWords';
import { FeedbackModal } from './components/FeedbackModal';
import { useThemeCustomization } from './context/ThemeContext';
import {
  buildSpanishLevelDecks,
  clearSpanishCorpusFromIdb,
  fetchStaticSpanishLevel,
  fetchStaticSpanishManifest,
  loadSpanishCorpusFromIdb,
  saveSpanishCorpusToIdb,
  type SpanishSplitResult,
} from './lib/spanishCorpus';
import {
  buildFrenchLevelDecks,
  buildJapaneseLevelDecks,
  JA_KANJI_DECK_ID,
  JA_RADICALS_DECK_ID,
  clearLanguageDatasetFromIdb,
  loadLanguageDatasetFromIdb,
  saveLanguageDatasetToIdb,
  type StoredLanguageDataset,
} from './lib/languageCsvImport';

// Pages other than Home and the lesson load on first visit, so the app opens faster
const LanguagesView = lazy(() => import('./components/LanguagesView').then((m) => ({ default: m.LanguagesView })));
const DecksView = lazy(() => import('./components/DecksView').then((m) => ({ default: m.DecksView })));
const SocialView = lazy(() => import('./components/SocialView').then((m) => ({ default: m.SocialView })));
const ProgressView = lazy(() => import('./components/ProgressView').then((m) => ({ default: m.ProgressView })));
const AdminView = lazy(() => import('./components/AdminView').then((m) => ({ default: m.AdminView })));
const ModerationView = lazy(() => import('./components/ModerationView').then((m) => ({ default: m.ModerationView })));
const SettingsView = lazy(() => import('./components/SettingsView').then((m) => ({ default: m.SettingsView })));
const GamesHub = lazy(() => import('./components/GamesHub').then((m) => ({ default: m.GamesHub })));
const StudyArena = lazy(() => import('./components/StudyArena').then((m) => ({ default: m.StudyArena })));
const AuthProfileModal = lazy(() => import('./components/AuthProfileModal').then((m) => ({ default: m.AuthProfileModal })));
const GamesView = lazy(() => import('./components/GamesView').then((m) => ({ default: m.GamesView })));

type AppTab = 'home' | 'study' | 'languages' | 'decks' | 'games' | 'social' | 'progress' | 'settings' | 'admin' | 'moderation';

const VALID_TABS = new Set<AppTab>([
  'home',
  'study',
  'languages',
  'games',
  'decks',
  'social',
  'progress',
  'settings',
  'admin',
  'moderation',
]);

function readTabFromHash(): AppTab {
  if (typeof window === 'undefined') return 'home';
  const raw = window.location.hash.replace(/^#\/?/, '').toLowerCase() as AppTab;
  return VALID_TABS.has(raw) ? raw : 'home';
}

/** Returns the previous array while the new one holds exactly the same items in the same order. */
function useStableList<T>(list: T[]): T[] {
  const ref = useRef(list);
  const prev = ref.current;
  if (prev !== list && (prev.length !== list.length || prev.some((item, i) => item !== list[i]))) ref.current = list;
  return ref.current;
}

export default function App() {
  const { colorMode, setColorMode } = useThemeCustomization();
  const [workspace, setWorkspace] = useState<LocalWorkspaceState>(() => loadLocalWorkspace());
  const [activeTab, setActiveTab] = useState<AppTab>(() => readTabFromHash());
  const [levelFilter, setLevelFilter] = useState<CefrLevel | 'ALL'>('ALL');
  const [activeDeck, setActiveDeck] = useState<VocabularyDeck | null>(null);
  const [activeChallengeId, setActiveChallengeId] = useState<string | null>(null);
  const [sessionSeed, setSessionSeed] = useState(0);
  const [leaderboardPeriod, setLeaderboardPeriod] = useState<'weekly' | 'monthly'>('weekly');
  const [leaderboardScope, setLeaderboardScope] = useState<'global' | 'friends'>('friends');
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [bannerInfo, setBannerInfo] = useState<string | null>(null);
  const [spanishCorpusEntries, setSpanishCorpusEntries] = useState<RawVocabEntry[]>([]);
  const [spanishCorpusSourceName, setSpanishCorpusSourceName] = useState<string | null>(null);
  const [frenchDataset, setFrenchDataset] = useState<StoredLanguageDataset | null>(null);
  const [japaneseDataset, setJapaneseDataset] = useState<StoredLanguageDataset | null>(null);
  const [extraLangEntries, setExtraLangEntries] = useState<RawVocabEntry[]>([]);
  const [scriptCourses, setScriptCourses] = useState<ScriptCourseData[]>([]);

  // German, Italian and Portuguese: small word lists fetched once the app has settled
  useEffect(() => {
    let cancelled = false;
    const start = () => {
      // One update for all of them, so the big word lists are only re-indexed once
      void Promise.all([
        Promise.all(EXTRA_LANGUAGES.map((l) => loadExtraLanguage(l).catch(() => [] as RawVocabEntry[]))),
        // The "learn to read" courses (kana, Russian, Greek, Arabic, Hindi, Korean, Chinese)
        Promise.all(SCRIPT_COURSES.map((c) => loadScriptCourse(c).catch(() => null))),
      ]).then(([lists, loaded]) => {
        if (cancelled) return;
        startTransition(() => {
          setExtraLangEntries(cleanCourseEntries(lists.flat()));
          setScriptCourses(loaded.filter((x): x is ScriptCourseData => Boolean(x)));
          setLoadingCourses((prev) => prev.filter((c) => c !== 'de' && c !== 'it' && c !== 'pt' && !(SCRIPT_COURSES as string[]).includes(c)));
        });
      });
    };
    const w = window as Window & { requestIdleCallback?: (cb: () => void, o?: { timeout: number }) => number };
    const id = w.requestIdleCallback ? w.requestIdleCallback(start, { timeout: 2500 }) : window.setTimeout(start, 1200);
    return () => {
      cancelled = true;
      if (!w.requestIdleCallback) window.clearTimeout(id);
    };
  }, []);
  const [loadingCourses, setLoadingCourses] = useState<CourseId[]>(['fr', 'ja', 'kanji', 'radicals', 'de', 'it', 'pt', ...SCRIPT_COURSES]);
  const [browseTrack, setBrowseTrack] = useState<CourseId | null>(null);
  const [donateOpen, setDonateOpen] = useState(false);
  const [addOpen, setAddOpen] = useState(false);
  const [feedbackOpen, setFeedbackOpen] = useState(false);
  const [cloudProfile, setCloudProfile] = useState<CloudProfile | null>(null);
  const [aiQuota, setAiQuota] = useState<AiQuota | null>(null);
  const [showOnboarding, setShowOnboarding] = useState(false);
  const [builderRequest, setBuilderRequest] = useState<{ n: number; mode: 'write' | 'paste' | 'ai' | 'anki' } | null>(null);
  const [game, setGame] = useState<{ deck: VocabularyDeck; kind: GameKind } | null>(null);
  const [session, setSession] = useState<Session | null>(null);
  const syncReady = useRef(false);

  const activeProfile: UserProfile = workspace.profiles[workspace.activeUserId];
  // Menus follow the app language (see lib/locale.ts); 'en' also covers the word-list languages
  const uiLang: UiLanguage = baseLang(getLocale());
  const theme: ThemeMode = colorMode;

  const navigateTab = useCallback((next: AppTab) => {
    setActiveTab(next);
    setGame(null);
    if (typeof window !== 'undefined') {
      const targetHash = `#${next}`;
      if (window.location.hash !== targetHash) {
        window.history.pushState(null, '', targetHash);
      }
    }
  }, []);

  useEffect(() => {
    const onHashChange = () => {
      setActiveTab(readTabFromHash());
    };
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  // Persist local workspace whenever changed
  useEffect(() => {
    saveLocalWorkspace(workspace);
  }, [workspace]);

  // Optional account: guests keep everything on this device. When someone signs in,
  // their saved progress is pulled from the cloud (or this device's progress is uploaded
  // the first time), and changes are pushed back a few seconds after they happen.
  useEffect(() => {
    if (!cloudEnabled) return;
    void getSession().then(setSession);
    return onSessionChange(setSession);
  }, []);

  // One anonymous "opened today" mark per device, so we can see whether people come back
  useEffect(() => {
    if (!cloudEnabled) return;
    void logActivityDay().catch(() => undefined);
  }, [session?.user.id]);

  // Role (moderation) and plan (Premium, AI decks left) of the signed-in account
  useEffect(() => {
    if (!session) {
      setCloudProfile(null);
      setAiQuota(null);
      return;
    }
    void fetchMyProfile().then(setCloudProfile).catch(() => undefined);
    void fetchAiQuota().then(setAiQuota).catch(() => undefined);
  }, [session?.user.id]);
  const isModerator = cloudProfile?.role === 'moderator' || cloudProfile?.role === 'admin';

  useEffect(() => {
    syncReady.current = false;
    if (!session) return;
    let cancelled = false;
    (async () => {
      try {
        const remote = await pullWorkspace(session.user.id);
        if (cancelled) return;
        if (remote && typeof remote === 'object' && 'profiles' in remote) {
          // Keep answers made on this device while offline: per card, the newer review wins
          const remoteWs = remote as LocalWorkspaceState;
          const mergedSrs: LocalWorkspaceState['srsByUser'] = { ...remoteWs.srsByUser };
          for (const [uid, localMap] of Object.entries(workspace.srsByUser ?? {})) {
            if (mergedSrs[uid]) mergedSrs[uid] = mergeSrsMaps(mergedSrs[uid], localMap);
          }
          setWorkspace({ ...remoteWs, srsByUser: mergedSrs });
        } else {
          await pushWorkspace(session.user.id, workspace);
        }
        syncReady.current = true;
      } catch {
        setBannerInfo(t(uiLang, 'Could not sync your progress. It is still saved on this device.', 'İlerlemen eşitlenemedi. Bu cihazda kayıtlı duruyor.'));
      }
    })();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [session?.user.id]);

  useEffect(() => {
    if (!session || !syncReady.current) return;
    const handle = window.setTimeout(() => {
      void pushWorkspace(session.user.id, workspace).catch(() => undefined);
    }, 4000);
    return () => window.clearTimeout(handle);
  }, [workspace, session]);

  // Load persisted A1–C2 Spanish corpus from IndexedDB or static JSON shards
  useEffect(() => {
    let cancelled = false;
    (async () => {
      const idb = await loadSpanishCorpusFromIdb();
      if (!cancelled && idb && idb.entries.length > 0) {
        startTransition(() => {
          setSpanishCorpusEntries(idb.entries);
          setSpanishCorpusSourceName(idb.manifest.sourceName);
        });
        return;
      }
      const staticManifest = await fetchStaticSpanishManifest();
      if (!cancelled && staticManifest && staticManifest.totalEntries > 0) {
        const shards = await Promise.all(CEFR_LEVELS.map((lvl) => fetchStaticSpanishLevel(lvl)));
        if (!cancelled) {
          startTransition(() => {
            // the built-in list is cleaned of swear words; a list someone uploads is left as it is
            setSpanishCorpusEntries(cleanCourseEntries(shards.flat()));
            setSpanishCorpusSourceName(staticManifest.sourceName);
          });
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  // Load persisted French and Japanese datasets (with preserved original CSVs) from IndexedDB
  useEffect(() => {
    let cancelled = false;
    (async () => {
      const [fr, ja] = await Promise.all([
        loadLanguageDatasetFromIdb('fr'),
        loadLanguageDatasetFromIdb('ja'),
      ]);
      if (cancelled) return;
      // The first built-in French list had no ranks for its everyday words. It stays on screen
      // while the current list loads in the background, then gives way to it.
      const frIsOldBuiltIn = fr?.fileName === OLD_BUILT_IN_FRENCH;
      if (fr) startTransition(() => setFrenchDataset(fr));
      // The old built-in Japanese set was kanji only; swap it for the words + kanji + radicals bundle
      const jaIsOldBuiltIn = ja?.fileName === 'kanji-n1.csv';
      if (ja && !jaIsOldBuiltIn) startTransition(() => setJapaneseDataset(ja));

      // Preloaded courses: if nothing was imported yet, load the bundled French and
      // Japanese/Kanji word lists (read in a background worker so the app stays smooth).
      const { fr: frLoaded, ja: jaLoaded } = await preloadCoursesInBackground({
        base: import.meta.env.BASE_URL,
        french: !fr || frIsOldBuiltIn,
        japanese: !(ja && !jaIsOldBuiltIn),
      });
      if (cancelled) return;
      startTransition(() => {
        if (frLoaded) setFrenchDataset(frLoaded);
        if (jaLoaded) setJapaneseDataset(jaLoaded);
      });
      setLoadingCourses((prev) => prev.filter((c) => c !== 'fr' && c !== 'ja' && c !== 'kanji' && c !== 'radicals'));
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  // Handle ?invite=CODE or ?deck=SHARE_CODE deep links
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const inviteCode = params.get('invite');

    if (inviteCode) {
      const target = Object.values(workspace.profiles).find(
        (p) => p.invite_code === inviteCode && p.id !== workspace.activeUserId,
      );
      if (target) {
        setWorkspace((prev) => {
          const exists = prev.friendships.some(
            (f) =>
              (f.requester_id === prev.activeUserId && f.addressee_id === target.id) ||
              (f.requester_id === target.id && f.addressee_id === prev.activeUserId),
          );
          if (exists) return prev;
          return {
            ...prev,
            friendships: [
              ...prev.friendships,
              {
                id: `fr-${Date.now()}`,
                requester_id: prev.activeUserId,
                addressee_id: target.id,
                status: 'accepted',
              },
            ],
          };
        });
        setBannerInfo(t(uiLang, `Connected with @${target.username}!`, `@${target.username} ile bağlantı kuruldu!`));
      }
      window.history.replaceState({}, '', window.location.pathname);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const activeEntries = workspace.entries;
  const activeSources = workspace.sources;

  // Built-in lists come from film subtitles, so swear words are filtered out (see cleanWords.ts).
  // A file someone imported themselves is shown exactly as they made it.
  const frenchEntries = useMemo(() => {
    const list = frenchDataset?.entries ?? [];
    const builtIn = frenchDataset?.fileName === BUILT_IN_FRENCH || frenchDataset?.fileName === OLD_BUILT_IN_FRENCH;
    return builtIn ? cleanCourseEntries(list) : list;
  }, [frenchDataset]);
  const japaneseEntries = useMemo(() => {
    const list = japaneseDataset?.entries ?? [];
    return japaneseDataset?.fileName === 'osmo-japanese-v2' ? cleanCourseEntries(list) : list;
  }, [japaneseDataset]);

  const scriptEntries = useMemo(() => scriptCourses.flatMap((c) => c.entries), [scriptCourses]);
  const scriptDecks = useMemo(() => scriptCourses.flatMap((c) => c.decks), [scriptCourses]);

  // Spanish corpus words that the learner's own list doesn't already have (worked out once,
  // not again every time another course arrives)
  const spanishExtras = useMemo(() => {
    const seen = new Set(
      activeEntries.map(
        (e) => `${e.language}:${e.canonical_word.trim().toLowerCase()}:${e.part_of_speech}`,
      ),
    );
    const extras: RawVocabEntry[] = [];
    for (const e of spanishCorpusEntries) {
      const key = `${e.language}:${e.canonical_word.trim().toLowerCase()}:${e.part_of_speech}`;
      if (seen.has(key)) continue;
      seen.add(key);
      extras.push(e);
    }
    return extras;
  }, [activeEntries, spanishCorpusEntries]);

  const mergedEntries = useMemo(
    () => [...activeEntries, ...spanishExtras, ...frenchEntries, ...japaneseEntries, ...extraLangEntries, ...scriptEntries],
    [activeEntries, spanishExtras, frenchEntries, japaneseEntries, extraLangEntries, scriptEntries],
  );

  const spanishEntries = useStableList(
    useMemo(() => mergedEntries.filter((e) => e.language === 'es' && e.target_language === 'en'), [mergedEntries]),
  );

  const englishEntries = useStableList(
    useMemo(
      () =>
        mergedEntries.filter(
          (e) =>
            (e.language === 'en' && e.target_language === 'tr') ||
            (e.language === 'tr' && e.target_language === 'en'),
        ),
      [mergedEntries],
    ),
  );

  const activeSrsMap = workspace.srsByUser[workspace.activeUserId] ?? {};
  const activeDailyStats = workspace.dailyStatsByUser[workspace.activeUserId] ?? {};
  const activeAchievements = workspace.unlockedAchievementsByUser[workspace.activeUserId] ?? [];
  const activeClaimedChallenges = workspace.claimedChallengesByUser[workspace.activeUserId] ?? [];
  const baseDecks = workspace.decks;

  const activeDecks = useMemo(() => {
    const generatedEs = buildSpanishLevelDecks(spanishEntries, activeProfile.id);
    const generatedFr = buildFrenchLevelDecks(frenchEntries, activeProfile.id);
    const generatedJa = buildJapaneseLevelDecks(japaneseEntries, activeProfile.id);
    const generatedExtra = buildExtraLevelDecks(extraLangEntries, activeProfile.id);
    const nonGeneratedOfficial = baseDecks.filter(
      (d) =>
        !(
          d.is_official &&
          (d.id.startsWith('deck-official-es-') ||
            d.id.startsWith('deck-official-fr-') ||
            d.id.startsWith('deck-official-ja-') ||
            /^deck-official-(de|it|pt)-/.test(d.id))
        ) && !d.id.startsWith('deck-script-'),
    );
    return [...generatedEs, ...generatedFr, ...generatedJa, ...generatedExtra, ...scriptDecks, ...nonGeneratedOfficial];
  }, [baseDecks, spanishEntries, frenchEntries, japaneseEntries, extraLangEntries, scriptDecks, activeProfile.id]);

  // A shared deck link (?deck=CODE) opens that deck. Built-in decks arrive a moment after the
  // page does, so the link waits for them instead of giving up at start-up.
  const [sharedDeckCode, setSharedDeckCode] = useState<string | null>(() => {
    try {
      return new URLSearchParams(window.location.search).get('deck');
    } catch {
      return null;
    }
  });
  useEffect(() => {
    if (!sharedDeckCode) return;
    const found = activeDecks.find((d) => d.share_code === sharedDeckCode);
    if (!found) return;
    setSharedDeckCode(null);
    // someone who followed a link wants that deck, not the welcome questions
    markOnboarded();
    setShowOnboarding(false);
    setActiveDeck(found);
    setActiveChallengeId(null);
    navigateTab('study');
    setSessionSeed((n) => n + 1);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sharedDeckCode, activeDecks]);

  const activeFriendships = useMemo(
    () => buildLocalFriendships(workspace),
    [workspace],
  );
  const activeDeckChallenges = workspace.deckChallenges;

  const activeDirection = activeDeck ? activeDeck.direction : activeProfile.preferred_direction;

  // Only the words of the two languages being studied. The list keeps its identity while its
  // contents are the same, so another course finishing its download in the background neither
  // rebuilds thousands of cards nor reshuffles a lesson that is already under way.
  const directionEntries = useStableList(
    useMemo(() => {
      const [a, b] = activeDirection.split('-');
      return mergedEntries.filter((e) => e.language === a || e.language === b);
    }, [mergedEntries, activeDirection]),
  );
  const allCardsForDirection = useMemo(
    () => buildStudyCardsForDirection(directionEntries, activeDirection),
    [directionEntries, activeDirection],
  );
  // The Japanese course itself is words only; kanji and radicals have their own courses (decks)
  const courseCards = useMemo(() => {
    if (activeDeck || !activeDirection.includes('ja')) return allCardsForDirection;
    const words = allCardsForDirection.filter((c) => (c.entryKind ?? 'vocab') === 'vocab');
    return words.length > 0 ? words : allCardsForDirection;
  }, [allCardsForDirection, activeDeck, activeDirection]);

  const sessionQueueInitial = useMemo(
    () =>
      selectSessionCards(
        courseCards,
        activeSrsMap,
        activeDirection,
        levelFilter,
        activeProfile.daily_goal,
        activeDeck?.sense_ids,
      ),
    // Rebuild queue only when explicitly starting a new session, changing direction, level, or deck
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [courseCards, activeDirection, levelFilter, activeDeck?.id, sessionSeed],
  );

  const leaderboardRows = useMemo(
    () => buildLocalLeaderboard(workspace, leaderboardScope),
    [workspace, leaderboardScope],
  );

  const handleChangeDirection = async (dir: StudyDirection) => {
    setActiveDeck(null);
    setActiveChallengeId(null);
    // Japanese uses JLPT levels, not CEFR, so a CEFR filter would hide every card
    if (dir.includes('ja') || dir.split('-').some(isScriptLanguage)) setLevelFilter('ALL');
    setWorkspace((prev) => ({
      ...prev,
      profiles: {
        ...prev.profiles,
        [prev.activeUserId]: { ...prev.profiles[prev.activeUserId], preferred_direction: dir },
      },
    }));
  };

  const handleSubmitAnswer = async (
    card: StudyCard,
    selectedSenseId: string,
    responseMs: number,
    isRetry: boolean,
    answer?: SubmitAnswerOptions,
  ): Promise<AnswerSubmissionResult> => {
    const { workspace: nextWs, result } = submitLocalAnswer(
      workspace,
      card,
      selectedSenseId,
      responseMs,
      isRetry,
      answer,
    );
    setWorkspace(nextWs);
    return result;
  };

  const handleCompleteSession = async (summary: {
    totalUnique: number;
    firstAttemptCorrect: number;
    totalXp: number;
    durationMs: number;
    deckId?: string | null;
    challengeId?: string | null;
  }) => {
    if (!summary.challengeId) return;
    const scorePct = Math.round((summary.firstAttemptCorrect / Math.max(1, summary.totalUnique)) * 100);

    setWorkspace((prev) => ({
      ...prev,
      deckChallenges: prev.deckChallenges.map((c) => {
        if (c.id !== summary.challengeId) return c;
        const isChallenger = c.challenger_id === prev.activeUserId;
        const next = {
          ...c,
          challenger_score: isChallenger ? scorePct : c.challenger_score,
          challenger_time_ms: isChallenger ? summary.durationMs : c.challenger_time_ms,
          challenged_score: !isChallenger ? scorePct : c.challenged_score,
          challenged_time_ms: !isChallenger ? summary.durationMs : c.challenged_time_ms,
        };
        next.status =
          next.challenger_score !== null && next.challenged_score !== null
            ? 'completed'
            : 'pending';
        return next;
      }),
    }));
  };

  const handleChangeDailyGoal = async (goal: DailyGoalOption) => {
    setWorkspace((prev) => ({
      ...prev,
      profiles: {
        ...prev.profiles,
        [prev.activeUserId]: { ...prev.profiles[prev.activeUserId], daily_goal: goal },
      },
    }));
  };

  const handleClaimChallenge = async (ch: ChallengeDef) => {
    const periodKey = ch.cadence === 'daily' ? todayDateKey() : currentWeekKey();
    const claimKey = `${ch.code}:${periodKey}`;
    setWorkspace((prev) => {
      const uid = prev.activeUserId;
      const claimed = prev.claimedChallengesByUser[uid] ?? [];
      if (claimed.includes(claimKey)) return prev;
      const p = prev.profiles[uid];
      const nextXp = p.xp_total + ch.xp_reward;
      return {
        ...prev,
        profiles: {
          ...prev.profiles,
          [uid]: {
            ...p,
            xp_total: nextXp,
            current_level: Math.floor(Math.sqrt(nextXp / 100)) + 1,
          },
        },
        claimedChallengesByUser: {
          ...prev.claimedChallengesByUser,
          [uid]: [...claimed, claimKey],
        },
      };
    });
  };

  /** Turns hand-written front/back pairs into vocab entries so they study like any other word. */
  const buildCustomEntries = (
    deckId: string,
    direction: StudyDirection,
    level: string,
    cards: CustomCardInput[],
  ): RawVocabEntry[] => {
    const [promptLang, targetLang] = direction.split('-') as [RawVocabEntry['language'], RawVocabEntry['language']];
    const cefr = (CEFR_LEVELS as string[]).includes(level) ? (level as CefrLevel) : null;
    return cards.map((c, i) => {
      let imageRef: string | undefined;
      if (c.image?.startsWith('data:')) {
        imageRef = newImageRef();
        void putImage(imageRef, c.image);
      } else if (c.image) {
        imageRef = c.image; // web address (community decks)
      }
      return {
      id: `${deckId}-card-${i + 1}`,
      image_ref: imageRef,
      choices: c.choices?.length ? c.choices.slice(0, 3) : undefined,
      source_id: 'user-made',
      language: promptLang,
      target_language: targetLang,
      canonical_word: c.front,
      translation_text: c.back,
      part_of_speech: 'phrase',
      semantic_domain: 'custom',
      sense_index: 1,
      cefr_level: cefr,
      level_label: (cefr ? undefined : level) as RawVocabEntry['level_label'],
      example_sentence: '',
      example_translation: '',
      };
    });
  };

  const handleCreateDeck = async (
    deckInput: Omit<VocabularyDeck, 'id' | 'owner_id' | 'share_code' | 'created_at'>,
    customCards?: CustomCardInput[],
  ): Promise<VocabularyDeck> => {
    const id = `deck-${Date.now()}`;
    const customEntries = customCards?.length
      ? buildCustomEntries(id, deckInput.direction, String(deckInput.cefr_level), customCards)
      : [];
    const newDeck: VocabularyDeck = {
      ...deckInput,
      sense_ids: [...deckInput.sense_ids, ...customEntries.map((e) => e.id!)],
      id,
      owner_id: workspace.activeUserId,
      share_code: Math.random().toString(36).slice(2, 10),
      created_at: new Date().toISOString(),
    };
    setWorkspace((prev) => ({
      ...prev,
      entries: customEntries.length ? [...prev.entries, ...customEntries] : prev.entries,
      decks: [newDeck, ...prev.decks],
    }));
    return newDeck;
  };

  const handlePublishDeck = async (deck: VocabularyDeck) => {
    const studyCards = buildStudyCardsForDirection(
      mergedEntries.filter((e) => e.id && deck.sense_ids.includes(e.id)),
      deck.direction,
    );
    // Pictures are kept in IndexedDB under a short key; resolve them so they can be uploaded
    const cards = await Promise.all(
      studyCards.map(async (c) => ({
        front: c.promptWord,
        back: c.correctTranslation,
        image: c.imageRef ? await getImage(c.imageRef) : null,
        choices: c.choices,
      })),
    );
    if (cards.length === 0) throw new Error(t(uiLang, 'This deck has no cards to publish.', 'Bu destede yayınlanacak kart yok.'));
    await submitDeckForReview(deck, cards, activeProfile.display_name);
    setWorkspace((prev) => ({
      ...prev,
      decks: prev.decks.map((d) => (d.id === deck.id ? { ...d, publish_status: 'pending' } : d)),
    }));
  };

  const handleImportCommunityDeck = (cd: CommunityDeck) => {
    const localId = `community-${cd.id}`;
    if (workspace.decks.some((d) => d.id === localId)) return;
    const direction = cd.direction as StudyDirection;
    const entries = buildCustomEntries(
      localId,
      direction,
      cd.level,
      cd.cards.map((c) => ({ front: c.front, back: c.back, image: c.image_url ?? null, choices: c.choices })),
    );
    const deck: VocabularyDeck = {
      id: localId,
      owner_id: cd.owner_id,
      owner_username: cd.owner_name,
      title: cd.title,
      description: cd.description,
      direction,
      cefr_level: cd.level as VocabularyDeck['cefr_level'],
      is_public: true,
      is_official: false,
      share_code: Math.random().toString(36).slice(2, 10),
      sense_ids: entries.map((e) => e.id!),
      created_at: new Date().toISOString(),
      cover_image: cd.cover_url,
      publish_status: 'private',
    };
    setWorkspace((prev) => ({ ...prev, entries: [...prev.entries, ...entries], decks: [deck, ...prev.decks] }));
    // a deck you add shows up on Home straight away (it can be unpinned there)
    pin(pinKey('deck', localId));
    if (cd.owner_id !== 'featured') void countDeckAdd(cd.id);
  };

  // Library decks added before they had pictures pick them up once per visit
  const pictureSyncDone = useRef(false);
  useEffect(() => {
    if (pictureSyncDone.current) return;
    const ids = workspace.decks.filter((d) => d.id.startsWith('community-featured-')).map((d) => d.id);
    if (!ids.length) return;
    pictureSyncDone.current = true;
    const base = `${import.meta.env.BASE_URL}data/community/`;
    void (async () => {
      try {
        const index = (await (await fetch(`${base}index.json`)).json()) as { decks: Array<{ id: string; file: string }> };
        const pics = new Map<string, Map<string, string>>();
        for (const localId of ids) {
          const meta = index.decks.find((m) => `community-${m.id}` === localId);
          if (!meta) continue;
          const data = (await (await fetch(base + meta.file)).json()) as { cards: Array<{ front: string; image?: string }> };
          pics.set(
            localId,
            new Map(
              data.cards
                .filter((c) => c.image)
                .map((c) => [c.front, /^https?:/.test(c.image!) ? c.image! : base + c.image!] as [string, string]),
            ),
          );
        }
        setWorkspace((prev) => {
          let changed = false;
          const entries = prev.entries.map((e) => {
            const localId = ids.find((id) => e.id?.startsWith(`${id}-card-`));
            const url = localId ? pics.get(localId)?.get(e.canonical_word) : undefined;
            if (!url || e.image_ref === url) return e;
            changed = true;
            return { ...e, image_ref: url };
          });
          return changed ? { ...prev, entries } : prev;
        });
      } catch {
        /* offline: try again next visit */
      }
    })();
  }, [workspace.decks]);

  const handleChallengeFriend = async (deck: VocabularyDeck, friendId: string) => {
    const friend = workspace.profiles[friendId];
    const chId = `ch-${Date.now()}`;
    const newChallenge: DeckChallengeRecord = {
      id: chId,
      challenger_id: workspace.activeUserId,
      challenged_id: friendId,
      challenger_name: activeProfile.display_name,
      challenged_name: friend?.display_name ?? 'Friend',
      deck_id: deck.id,
      deck_title: deck.title,
      direction: deck.direction,
      challenger_score: null,
      challenger_time_ms: null,
      challenged_score: null,
      challenged_time_ms: null,
      status: 'pending',
      created_at: new Date().toISOString(),
    };
    setWorkspace((prev) => ({
      ...prev,
      deckChallenges: [newChallenge, ...prev.deckChallenges],
    }));
    setActiveDeck(deck);
    setActiveChallengeId(chId);
    navigateTab('study');
    setSessionSeed((s) => s + 1);
  };

  const handleToggleColorMode = () => {
    const nextMode: ThemeMode = theme === 'dark' ? 'light' : 'dark';
    setColorMode(nextMode);
    setWorkspace((prev) => ({
      ...prev,
      profiles: {
        ...prev.profiles,
        [prev.activeUserId]: { ...prev.profiles[prev.activeUserId], theme: nextMode },
      },
    }));
  };

  const handleUpdatePreferences = async (updates: {
    display_name: string;
    ui_language: UiLanguage;
    theme: ThemeMode;
    privacy_settings: PrivacySettings;
  }) => {
    setColorMode(updates.theme);
    setWorkspace((prev) => ({
      ...prev,
      profiles: {
        ...prev.profiles,
        [prev.activeUserId]: { ...prev.profiles[prev.activeUserId], ...updates },
      },
    }));
  };

  const navItems: Array<{ id: AppTab; label: string; icon: typeof House; color: string }> = [
    { id: 'home', label: t(uiLang, 'Learn', 'Öğren'), icon: House, color: '#F2552C' },
    { id: 'decks', label: t(uiLang, 'Decks', 'Desteler'), icon: Layers, color: '#2F9BFF' },
    { id: 'games', label: t(uiLang, 'Games', 'Oyunlar'), icon: Gamepad2, color: '#22C55E' },
    { id: 'social', label: t(uiLang, 'Community', 'Topluluk'), icon: Users, color: '#8E5CF7' },
    { id: 'progress', label: t(uiLang, 'Progress', 'İlerleme'), icon: Trophy, color: '#F5A400' },
    { id: 'settings', label: t(uiLang, 'Settings', 'Ayarlar'), icon: Settings, color: '#80848E' },
  ];

  const activeCourseId: CourseId =
    activeDeck?.id === JA_KANJI_DECK_ID
      ? 'kanji'
      : activeDeck?.id === JA_RADICALS_DECK_ID
        ? 'radicals'
        : activeDeck?.id.startsWith('deck-script-ja-')
          ? 'kana'
          : courseIdForDirection(activeDirection);

  // First visit: short setup (course, level check, daily goal). People who already studied skip it.
  useEffect(() => {
    if (!needsOnboarding()) return;
    if (sharedDeckCode) return; // arrived through a shared deck link: go straight to the deck
    if (Object.keys(activeSrsMap).length > 0) {
      markOnboarded();
      return;
    }
    setShowOnboarding(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Signed-in people already have an account: never show the first-visit setup again
  useEffect(() => {
    if (!session) return;
    markOnboarded();
    setShowOnboarding(false);
  }, [session]);
  const { navIcons } = usePrefs();
  // Lessons and games take the whole phone screen (no top bar / tab bar), like Duolingo
  const immersive = activeTab === 'study' || game !== null;
  const startCourse = (dir: StudyDirection, deckId?: string) => {
    const deck = deckId ? activeDecks.find((d) => d.id === deckId) : undefined;
    if (deck) {
      setActiveDeck(deck);
      setActiveChallengeId(null);
      setLevelFilter('ALL');
      navigateTab('study');
      setSessionSeed((s) => s + 1);
      return;
    }
    void handleChangeDirection(dir);
    setLevelFilter('ALL');
    navigateTab('study');
    setSessionSeed((s) => s + 1);
  };

  const todayGoalDone = Boolean(activeDailyStats[todayDateKey()]?.goal_completed);
  const currentStreak = liveStreak(activeProfile);
  const accountLabel = session
    ? (session.user.email ?? activeProfile.display_name)
    : activeProfile.display_name;
  const accountInitial = (accountLabel.trim()[0] ?? 'O').toUpperCase();

  return (
    <div className="relative min-h-screen text-slate-900 dark:text-slate-100">
      <ThemeBackdrop />
      <Splash />

      <div className="flex min-h-screen">
        {/* Sidebar (tablet: icons only, desktop: icons + labels) */}
        <aside className="osmo-sidebar sticky top-0 hidden h-screen w-[84px] shrink-0 flex-col px-3 py-5 md:flex lg:w-60">
          <a
            href="#home"
            onClick={(e) => {
              e.preventDefault();
              navigateTab('home');
            }}
            aria-label="Zekimo"
            className="mb-6 hidden px-3 text-[2rem] leading-none lg:block"
          >
            <OsmoWordmark />
          </a>
          <nav aria-label={t(uiLang, 'Primary Navigation', 'Ana Gezinme')} className="flex flex-col gap-1.5">
            {navItems.map((item) => {
              const Icon = item.icon;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => navigateTab(item.id)}
                  aria-current={activeTab === item.id ? 'page' : undefined}
                  title={item.label}
                  className="osmo-nav-link cursor-pointer justify-center lg:justify-start"
                >
                  <span
                    className={`osmo-nav-icon ${navIcons === 'theme' ? 'osmo-nav-icon-theme' : ''}`}
                    style={navIcons === 'colour' ? { backgroundColor: item.color } : undefined}
                  >
                    <Icon className="h-[18px] w-[18px]" strokeWidth={2.5} aria-hidden="true" />
                  </span>
                  <span className="hidden lg:inline">{item.label}</span>
                </button>
              );
            })}
          </nav>

          <div className="mt-auto flex flex-col gap-2">
            {/* The store apps may not link to outside payment pages, so this is web-only */}
            {!isNativeApp && (
            <button
              type="button"
              onClick={() => setDonateOpen(true)}
              title={t(uiLang, 'Support Zekimo', 'Zekimo’yu destekle')}
              className="va-btn-secondary inline-flex items-center justify-center gap-2 px-3 py-2.5 text-sm cursor-pointer"
            >
              <Heart className="h-4 w-4 text-rose-500" fill="currentColor" aria-hidden="true" />
              <span className="hidden lg:inline">{t(uiLang, 'Support Zekimo', 'Destekle')}</span>
            </button>
            )}
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setAuthModalOpen(true)}
                title={accountLabel}
                className="flex min-w-0 flex-1 items-center gap-2 rounded-xl p-1.5 text-left hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                <span className="va-accent-bg flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-sm font-extrabold">
                  {accountInitial}
                </span>
                <span className="hidden min-w-0 lg:block">
                  <span className="block truncate text-sm font-extrabold text-slate-900 dark:text-slate-100">
                    {activeProfile.display_name}
                  </span>
                  <span className="block truncate text-xs font-semibold text-slate-500">
                    {cloudEnabled && !session ? t(uiLang, 'Guest · sign in', 'Misafir · giriş yap') : `@${activeProfile.username}`}
                  </span>
                </span>
              </button>
              <button
                type="button"
                onClick={handleToggleColorMode}
                aria-label={
                  theme === 'dark'
                    ? t(uiLang, 'Switch to light mode', 'Açık moda geç')
                    : t(uiLang, 'Switch to dark mode', 'Koyu moda geç')
                }
                className="hidden h-9 w-9 shrink-0 items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer lg:flex"
              >
                {theme === 'light' ? <Moon className="h-4 w-4" aria-hidden="true" /> : <Sun className="h-4 w-4" aria-hidden="true" />}
              </button>
            </div>
          </div>
        </aside>

        <div className="min-w-0 flex-1">
          {/* Phone top bar */}
          <header
            className={`va-header sticky top-0 z-30 items-center justify-between gap-3 px-4 py-2 md:hidden ${
              immersive ? 'hidden' : 'flex'
            }`}
          >
            <a
              href="#home"
              onClick={(e) => {
                e.preventDefault();
                navigateTab('home');
              }}
              aria-label="Zekimo"
              className="text-2xl leading-none"
            >
              <OsmoWordmark />
            </a>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => navigateTab('progress')}
                className={`inline-flex h-9 items-center gap-1 px-2 text-sm font-extrabold tabular-nums cursor-pointer ${
                  todayGoalDone ? 'text-orange-500' : 'text-slate-400'
                }`}
                aria-label={t(uiLang, `${currentStreak} day streak`, `${currentStreak} günlük seri`)}
              >
                <Flame className="h-5 w-5" aria-hidden="true" fill={todayGoalDone ? 'currentColor' : 'none'} />
                {currentStreak}
              </button>
              {!isNativeApp && (
              <button
                type="button"
                onClick={() => setDonateOpen(true)}
                aria-label={t(uiLang, 'Support Zekimo', 'Zekimo’yu destekle')}
                className="inline-flex h-9 w-9 items-center justify-center text-rose-500 cursor-pointer"
              >
                <Heart className="h-5 w-5" fill="currentColor" aria-hidden="true" />
              </button>
              )}
              <button
                type="button"
                onClick={() => setAuthModalOpen(true)}
                aria-label={t(uiLang, 'Account', 'Hesap')}
                className="va-accent-bg inline-flex h-8 w-8 items-center justify-center rounded-full text-sm font-extrabold cursor-pointer"
              >
                {accountInitial}
              </button>
            </div>
          </header>

      <main className={`mx-auto max-w-5xl px-4 sm:px-6 md:pb-12 md:pt-8 ${immersive ? 'pb-6 pt-3' : 'pb-24 pt-4'}`}>
        <Suspense fallback={<div className="py-16 text-center text-sm font-bold text-slate-400">…</div>}>
        {bannerInfo && (
          <div className="va-card mb-6 flex items-center justify-between px-4 py-3 text-sm">
            <span>{bannerInfo}</span>
            <button
              type="button"
              onClick={() => setBannerInfo(null)}
              className="text-xs font-semibold underline cursor-pointer"
            >
              {t(uiLang, 'Dismiss', 'Kapat')}
            </button>
          </div>
        )}

        {activeTab === 'home' ? (
          <HomeView
            profile={activeProfile}
            uiLang={uiLang}
            entries={mergedEntries}
            srsMap={activeSrsMap}
            todayStat={activeDailyStats[todayDateKey()]}
            dailyStats={activeDailyStats}
            streak={currentStreak}
            loadingCourses={loadingCourses}
            onStartCourse={startCourse}
            onBrowseCourse={(id) => {
              setBrowseTrack(id);
              navigateTab('languages');
            }}
            onContinue={() => {
              navigateTab('study');
              setSessionSeed((s) => s + 1);
            }}
            onOpenDecks={() => navigateTab('decks')}
            onOpenSocial={() => navigateTab('social')}
            onOpenProgress={() => navigateTab('progress')}
            onOpenAdd={() => setAddOpen(true)}
            decks={activeDecks.filter((d) => !d.is_official)}
            onStartDeck={(deck) => {
              setActiveDeck(deck);
              setActiveChallengeId(null);
              navigateTab('study');
              setSessionSeed((s) => s + 1);
            }}
          />
        ) : activeTab === 'study' ? (
          <StudyArena
            profile={activeProfile}
            uiLang={uiLang}
            allCardsForDirection={allCardsForDirection}
            sessionQueueInitial={sessionQueueInitial}
            srsMap={activeSrsMap}
            todayStat={activeDailyStats[todayDateKey()]}
            activeDeck={activeDeck}
            activeChallengeId={activeChallengeId}
            levelFilter={levelFilter}
            onChangeDirection={(dir) => void handleChangeDirection(dir)}
            onChangeLevel={setLevelFilter}
            onClearDeck={() => {
              setActiveDeck(null);
              setActiveChallengeId(null);
            }}
            onSubmitAnswer={handleSubmitAnswer}
            onCompleteSession={(summary) => void handleCompleteSession(summary)}
            onRestartSession={() => setSessionSeed((s) => s + 1)}
            onExit={() => navigateTab('home')}
          />
        ) : activeTab === 'languages' ? (
          <LanguagesView
            key={browseTrack ?? 'default'}
            initialTrackOverride={
              browseTrack === 'es'
                ? 'spanish'
                : browseTrack === 'en'
                  ? 'english'
                  : browseTrack === 'fr'
                    ? 'french'
                    : browseTrack === 'ja' || browseTrack === 'kanji' || browseTrack === 'radicals'
                      ? 'japanese'
                      : undefined
            }
            profile={activeProfile}
            uiLang={uiLang}
            spanishEntries={spanishEntries}
            englishEntries={englishEntries}
            frenchEntries={frenchEntries}
            japaneseEntries={japaneseEntries}
            frenchDatasetMeta={frenchDataset}
            japaneseDatasetMeta={japaneseDataset}
            hasUploadedCorpus={spanishCorpusEntries.length > 0}
            uploadedSourceName={spanishCorpusSourceName}
            srsMap={activeSrsMap}
            onStudyLanguageLevel={async (level, dir, batchSenseIds, batchLabel) => {
              const isMainHudDir =
                dir === 'es-en' || dir === 'en-es' || dir === 'en-tr' || dir === 'tr-en';
              if (isMainHudDir) {
                await handleChangeDirection(dir);
                if ((CEFR_LEVELS as string[]).includes(level)) {
                  setLevelFilter(level as CefrLevel);
                }
              }
              if (batchSenseIds && batchSenseIds.length > 0) {
                setActiveDeck({
                  id: `lang-batch-${dir}-${level}-${Date.now()}`,
                  owner_id: activeProfile.id,
                  title: batchLabel ?? `${dir.toUpperCase()} ${level} Practice`,
                  description: `${level} focused study batch`,
                  direction: dir,
                  cefr_level: level,
                  is_public: false,
                  is_official: false,
                  share_code: '',
                  sense_ids: batchSenseIds,
                  created_at: new Date().toISOString(),
                });
              } else {
                setActiveDeck(null);
              }
              setActiveChallengeId(null);
              navigateTab('study');
              setSessionSeed((s) => s + 1);
            }}
            onCreateDeck={async (deck) => {
              await handleCreateDeck(deck);
            }}
            onLoadSplitSpanishCorpus={async (result: SpanishSplitResult) => {
              await saveSpanishCorpusToIdb(result.entries, result.manifest);
              setSpanishCorpusEntries(result.entries);
              setSpanishCorpusSourceName(result.manifest.sourceName);
            }}
            onResetUploadedCorpus={async () => {
              await clearSpanishCorpusFromIdb();
              setSpanishCorpusEntries([]);
              setSpanishCorpusSourceName(null);
            }}
            onSaveLanguageDataset={async (dataset: StoredLanguageDataset) => {
              await saveLanguageDatasetToIdb(dataset);
              if (dataset.language === 'fr') {
                setFrenchDataset(dataset);
              } else {
                setJapaneseDataset(dataset);
              }
            }}
            onClearLanguageDataset={async (lang: 'fr' | 'ja') => {
              await clearLanguageDatasetFromIdb(lang);
              if (lang === 'fr') {
                setFrenchDataset(null);
              } else {
                setJapaneseDataset(null);
              }
            }}
            onOpenAdmin={
              activeProfile.role === 'owner' ? () => navigateTab('admin') : undefined
            }
          />
        ) : (activeTab === 'decks' || activeTab === 'games') && game ? (
          <GamesView
            key={`${game.deck.id}-${game.kind}`}
            uiLang={uiLang}
            deck={game.deck}
            kind={game.kind}
            cards={(() => {
              const ids = new Set(game.deck.sense_ids);
              return buildStudyCardsForDirection(
                mergedEntries.filter((e) => e.id && ids.has(e.id)),
                game.deck.direction,
              );
            })()}
            onSwitch={(kind) => setGame({ deck: game.deck, kind })}
            onExit={() => setGame(null)}
          />
        ) : activeTab === 'games' ? (
          <GamesHub
            uiLang={uiLang}
            entries={mergedEntries}
            decks={activeDecks}
            srsMap={activeSrsMap}
            onPlay={(deck, kind) => {
              setGame({ deck, kind });
              window.scrollTo({ top: 0 });
            }}
          />
        ) : activeTab === 'decks' ? (
          <DecksView
            profile={activeProfile}
            uiLang={uiLang}
            decks={activeDecks}
            entries={mergedEntries}
            friends={activeFriendships}
            signedIn={Boolean(session)}
            onPublishDeck={handlePublishDeck}
            onImportCommunityDeck={handleImportCommunityDeck}
            onPlayGame={(deck, kind) => {
              setGame({ deck, kind });
              window.scrollTo({ top: 0 });
            }}
            builderRequest={builderRequest}
            onRequestSignIn={() => setAuthModalOpen(true)}
            onStartDeck={(deck) => {
              setActiveDeck(deck);
              setActiveChallengeId(null);
              navigateTab('study');
              setSessionSeed((s) => s + 1);
            }}
            onCreateDeck={handleCreateDeck}
            onChallengeFriend={handleChallengeFriend}
            onStartCourse={startCourse}
          />
        ) : activeTab === 'social' ? (
          <SocialView
            profile={activeProfile}
            uiLang={uiLang}
            decks={activeDecks}
            onImportCommunityDeck={handleImportCommunityDeck}
            onStartDeck={(deck) => {
              setActiveDeck(deck);
              setActiveChallengeId(null);
              navigateTab('study');
              setSessionSeed((s) => s + 1);
            }}
            signedIn={Boolean(session)}
            onRequestSignIn={() => setAuthModalOpen(true)}
            friendships={activeFriendships}
            deckChallenges={activeDeckChallenges}
            leaderboardPeriod={leaderboardPeriod}
            leaderboardScope={leaderboardScope}
            leaderboardRows={leaderboardRows}
            onChangeLeaderboardPeriod={setLeaderboardPeriod}
            onChangeLeaderboardScope={setLeaderboardScope}
            onSendFriendRequest={async (username) => {
              const target = Object.values(workspace.profiles).find(
                (p) => p.username === username.toLowerCase() && p.id !== workspace.activeUserId,
              );
              if (!target) {
                throw new Error(
                  t(
                    uiLang,
                    'User not found in local profiles. Add a profile in Profile settings first.',
                    'Kullanıcı yerel profillerde bulunamadı. Önce Profil ayarlarından bir profil ekleyin.',
                  ),
                );
              }
              setWorkspace((prev) => ({
                ...prev,
                friendships: [
                  ...prev.friendships,
                  {
                    id: `fr-${Date.now()}`,
                    requester_id: prev.activeUserId,
                    addressee_id: target.id,
                    status: 'pending',
                  },
                ],
              }));
            }}
            onAcceptInviteCode={async (code) => {
              const target = Object.values(workspace.profiles).find(
                (p) => p.invite_code === code && p.id !== workspace.activeUserId,
              );
              if (!target) throw new Error(t(uiLang, 'Invite code not found.', 'Davet kodu bulunamadı.'));
              setWorkspace((prev) => ({
                ...prev,
                friendships: [
                  ...prev.friendships,
                  {
                    id: `fr-${Date.now()}`,
                    requester_id: prev.activeUserId,
                    addressee_id: target.id,
                    status: 'accepted',
                  },
                ],
              }));
            }}
            onRespondFriendRequest={async (id, action) => {
              setWorkspace((prev) => ({
                ...prev,
                friendships: prev.friendships.map((f) =>
                  f.id === id ? { ...f, status: action } : f,
                ),
              }));
            }}
            onRemoveFriendship={async (id) => {
              setWorkspace((prev) => ({
                ...prev,
                friendships: prev.friendships.filter((f) => f.id !== id),
              }));
            }}
            onPlayDeckChallenge={(ch) => {
              const deck = activeDecks.find((d) => d.id === ch.deck_id);
              if (deck) {
                setActiveDeck(deck);
                setActiveChallengeId(ch.id);
                navigateTab('study');
                setSessionSeed((s) => s + 1);
              }
            }}
          />
        ) : activeTab === 'progress' ? (
          <ProgressView
            profile={activeProfile}
            uiLang={uiLang}
            srsMap={activeSrsMap}
            courseCards={courseCards}
            direction={activeDirection}
            dailyStats={activeDailyStats}
            achievements={BUILTIN_ACHIEVEMENTS}
            unlockedAchievementCodes={activeAchievements}
            challenges={BUILTIN_CHALLENGES}
            claimedChallengeKeys={activeClaimedChallenges}
            todayKey={todayDateKey()}
            weekKey={currentWeekKey()}
            onChangeDailyGoal={handleChangeDailyGoal}
            onClaimChallenge={handleClaimChallenge}
          />
        ) : activeTab === 'settings' ? (
          <SettingsView
            uiLang={uiLang}
            darkMode={theme}
            onChangeDarkMode={(mode) =>
              void handleUpdatePreferences({
                display_name: activeProfile.display_name,
                ui_language: activeProfile.ui_language,
                theme: mode,
                privacy_settings: activeProfile.privacy_settings,
              })
            }
            onBackToApp={() => navigateTab('home')}
            dailyGoal={activeProfile.daily_goal}
            onChangeDailyGoal={(goal) => void handleChangeDailyGoal(goal)}
            onChangeUiLang={(lang) =>
              void handleUpdatePreferences({
                display_name: activeProfile.display_name,
                ui_language: lang,
                theme,
                privacy_settings: activeProfile.privacy_settings,
              })
            }
            onOpenAccount={() => setAuthModalOpen(true)}
            onOpenFeedback={() => setFeedbackOpen(true)}
            onOpenModeration={isModerator ? () => navigateTab('moderation') : undefined}
            planLabel={
              session
                ? `${cloudProfile?.plan === 'premium' ? 'Premium' : t(uiLang, 'Free', 'Ücretsiz')}${
                    aiQuota ? ` · ${t(uiLang, `AI decks left: ${Math.max(0, aiQuota.limit - aiQuota.used)}/${aiQuota.limit}`, `Kalan AI destesi: ${Math.max(0, aiQuota.limit - aiQuota.used)}/${aiQuota.limit}`)}` : ''
                  }`
                : null
            }
          />
        ) : activeTab === 'moderation' ? (
          isModerator ? (
            <ModerationView uiLang={uiLang} />
          ) : (
            <p className="mx-auto max-w-md p-6 text-center text-sm text-slate-500">
              {t(uiLang, 'Moderation is for moderators. Sign in with a moderator account.', 'Moderasyon moderatörler içindir. Moderatör hesabıyla giriş yap.')}
            </p>
          )
        ) : (
          <AdminView
            uiLang={uiLang}
            entries={mergedEntries}
            sources={activeSources}
            decks={activeDecks}
            onImportEntries={async (src, newEntries) => {
              const newSource: DatasetSource = {
                id: `src-${Date.now()}`,
                name: src.name,
                license: src.license,
                source_url: src.source_url ?? null,
                attribution: src.attribution,
                word_count: newEntries.length,
                created_at: new Date().toISOString(),
              };
              setWorkspace((prev) => ({
                ...prev,
                sources: [newSource, ...prev.sources],
                entries: [
                  ...newEntries.map((e) => ({ ...e, source_id: newSource.id })),
                  ...prev.entries,
                ],
              }));
            }}
            onUpdateEntry={async (entry) => {
              setWorkspace((prev) => ({
                ...prev,
                entries: prev.entries.map((e) => (e.id === entry.id ? entry : e)),
              }));
            }}
            onDeleteEntry={async (entryId) => {
              setWorkspace((prev) => ({
                ...prev,
                entries: prev.entries.filter((e) => e.id !== entryId),
              }));
            }}
            onToggleOfficialDeck={async (deckId) => {
              setWorkspace((prev) => ({
                ...prev,
                decks: prev.decks.map((d) =>
                  d.id === deckId ? { ...d, is_official: !d.is_official } : d,
                ),
              }));
            }}
            onDeleteDeck={async (deckId) => {
              setWorkspace((prev) => ({
                ...prev,
                decks: prev.decks.filter((d) => d.id !== deckId),
              }));
            }}
          />
        )}
        </Suspense>
      </main>
        </div>
      </div>

      {/* Phone bottom tab bar */}
      <nav
        aria-label={t(uiLang, 'Primary Navigation', 'Ana Gezinme')}
        className={`osmo-tabbar fixed inset-x-0 bottom-0 z-30 md:hidden ${immersive ? 'hidden' : 'flex'}`}
      >
        {navItems.map((item) => {
          const Icon = item.icon;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => navigateTab(item.id)}
              aria-current={activeTab === item.id ? 'page' : undefined}
              aria-label={item.label}
              title={item.label}
              className="osmo-tab cursor-pointer"
            >
              <Icon className="h-7 w-7" strokeWidth={2.4} aria-hidden="true" />
            </button>
          );
        })}
      </nav>

      {authModalOpen && (
      <Suspense fallback={null}>
      <AuthProfileModal
        isOpen={authModalOpen}
        onClose={() => setAuthModalOpen(false)}
        profile={activeProfile}
        uiLang={uiLang}
        theme={theme}
        localProfiles={Object.values(workspace.profiles)}
        onSwitchLocalProfile={(userId) => {
          setWorkspace((prev) => ({ ...prev, activeUserId: userId }));
          setSessionSeed((s) => s + 1);
        }}
        onCreateLocalProfile={(username, displayName) => {
          const clean = username.toLowerCase().replace(/[^a-z0-9_]/g, '').slice(0, 20);
          if (clean.length < 3) return;
          const id = `local-${clean}-${Date.now()}`;
          const newProfile: UserProfile = {
            id,
            username: clean,
            display_name: displayName,
            role: 'member',
            ui_language: uiLang,
            preferred_direction: 'es-en',
            preferred_level: 'A1',
            daily_goal: 20,
            theme,
            invite_code: clean.slice(0, 6) + Math.random().toString(36).slice(2, 6),
            privacy_settings: defaultPrivacy(),
            xp_total: 0,
            current_level: 1,
            streak_count: 0,
            longest_streak: 0,
            last_study_date: null,
            league_tier: 'bronze',
          };
          setWorkspace((prev) => ({
            ...prev,
            activeUserId: id,
            profiles: { ...prev.profiles, [id]: newProfile },
            srsByUser: { ...prev.srsByUser, [id]: {} },
            dailyStatsByUser: { ...prev.dailyStatsByUser, [id]: {} },
          }));
        }}
        onUpdatePreferences={handleUpdatePreferences}
        onOpenAdmin={() => navigateTab('admin')}
        onOpenSettings={() => navigateTab('settings')}
        session={session}
      />
      </Suspense>
      )}

      {showOnboarding && (
        <Onboarding
          uiLang={uiLang}
          entries={mergedEntries}
          loadingCourses={loadingCourses}
          onChangeUiLang={(lang) =>
            setWorkspace((prev) => ({
              ...prev,
              profiles: {
                ...prev.profiles,
                [prev.activeUserId]: { ...prev.profiles[prev.activeUserId], ui_language: lang },
              },
            }))
          }
          onSkip={() => {
            markOnboarded();
            setShowOnboarding(false);
          }}
          onFinish={({ direction, level, dailyGoal }) => {
            markOnboarded();
            setShowOnboarding(false);
            pin(pinKey('course', courseIdForDirection(direction)));
            void handleChangeDirection(direction);
            void handleChangeDailyGoal(dailyGoal);
            setLevelFilter(level);
            navigateTab('study');
            setSessionSeed((n) => n + 1);
          }}
        />
      )}

      <DonateModal isOpen={donateOpen} onClose={() => setDonateOpen(false)} uiLang={uiLang} />

      {feedbackOpen && <FeedbackModal uiLang={uiLang} page={activeTab} onClose={() => setFeedbackOpen(false)} />}
      <AddMenu
        isOpen={addOpen}
        uiLang={uiLang}
        onClose={() => setAddOpen(false)}
        onCreateDeck={(mode) => {
          setAddOpen(false);
          navigateTab('decks');
          setBuilderRequest((prev) => ({ n: (prev?.n ?? 0) + 1, mode }));
        }}
        onBrowseDecks={() => {
          setAddOpen(false);
          navigateTab('decks');
        }}
        onAllCourses={() => {
          setAddOpen(false);
          setBrowseTrack(null);
          navigateTab('languages');
        }}
      />
    </div>
  );
}
