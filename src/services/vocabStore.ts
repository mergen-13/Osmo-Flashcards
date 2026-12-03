import { baseLang, initialLocale } from '../lib/locale';
import {
  type AchievementDef,
  type CefrLevel,
  type ChallengeDef,
  type DailyGoalOption,
  type DailyStat,
  type DatasetSource,
  type DeckChallengeRecord,
  type FriendshipRecord,
  type LeaderboardRow,
  type PrivacySettings,
  type QuestionMode,
  type RawVocabEntry,
  type SrsStateRecord,
  type StudyCard,
  type StudyDirection,
  type UserProfile,
  type VocabularyDeck,
} from '../types/vocab';
import { scheduleSrsOutcome } from '../lib/fsrs';
import { cardTypable, localDayKey } from '../lib/mastery';
import { planSession } from '../lib/sessionPlanner';
import {
  buildStudyCardsForDirection,
  getStarterRawEntries,
  getStarterSource,
} from '../lib/vocabLoader';
import { buildSpanishLevelDecks } from '../lib/spanishCorpus';
import { normalizeCefrLevel, normalizeEntryLevels } from '../lib/levels';
import {
  calculateLevelFromXp,
  computeLeagueTier,
  evaluateAnswerXp,
  getStreakRequirement,
} from '../lib/xp';

export const BUILTIN_ACHIEVEMENTS: AchievementDef[] = [
  {
    code: 'first_step',
    title_en: 'First Word Mastered',
    title_tr: 'İlk Kelime',
    description_en: 'Answer your first vocabulary card correctly.',
    description_tr: 'İlk kelime kartını doğru yanıtla.',
    threshold: 1,
    xp_reward: 20,
  },
  {
    code: 'streak_3',
    title_en: '3-Day Momentum',
    title_tr: '3 Günlük Seri',
    description_en: 'Complete your daily goal 3 days in a row.',
    description_tr: 'Günlük hedefini art arda 3 gün tamamla.',
    threshold: 3,
    xp_reward: 40,
  },
  {
    code: 'streak_7',
    title_en: '7-Day Discipline',
    title_tr: '7 Günlük Disiplin',
    description_en: 'Complete your daily goal 7 days in a row.',
    description_tr: 'Günlük hedefini art arda 7 gün tamamla.',
    threshold: 7,
    xp_reward: 100,
  },
  {
    code: 'words_50',
    title_en: 'Fifty Lemmas',
    title_tr: 'Elli Sözcük',
    description_en: 'Study 50 distinct vocabulary entries.',
    description_tr: '50 farklı sözcüğü çalış.',
    threshold: 50,
    xp_reward: 75,
  },
  {
    code: 'words_200',
    title_en: 'Lexicon Builder',
    title_tr: 'Sözlük Kurucu',
    description_en: 'Study 200 distinct vocabulary entries.',
    description_tr: '200 farklı sözcüğü çalış.',
    threshold: 200,
    xp_reward: 150,
  },
  {
    code: 'social_challenger',
    title_en: 'Friendly Rival',
    title_tr: 'Dostça Rekabet',
    description_en: 'Complete a vocabulary deck challenge with a friend.',
    description_tr: 'Bir arkadaşınla deste düellosu tamamla.',
    threshold: 1,
    xp_reward: 50,
  },
];

export const BUILTIN_CHALLENGES: ChallengeDef[] = [
  {
    id: 'ch-daily-10',
    code: 'daily_10_words',
    cadence: 'daily',
    metric: 'unique_words',
    target_value: 10,
    xp_reward: 25,
    title_en: 'Study 10 unique words today',
    title_tr: 'Bugün 10 farklı kelime çalış',
  },
  {
    id: 'ch-daily-15',
    code: 'daily_15_correct',
    cadence: 'daily',
    metric: 'correct_answers',
    target_value: 15,
    xp_reward: 35,
    title_en: 'Score 15 correct answers today',
    title_tr: 'Bugün 15 doğru yanıt ver',
  },
  {
    id: 'ch-weekly-60',
    code: 'weekly_60_words',
    cadence: 'weekly',
    metric: 'unique_words',
    target_value: 60,
    xp_reward: 80,
    title_en: 'Study 60 unique words this week',
    title_tr: 'Bu hafta 60 farklı kelime çalış',
  },
  {
    id: 'ch-weekly-5',
    code: 'weekly_5_days',
    cadence: 'weekly',
    metric: 'streak_days',
    target_value: 5,
    xp_reward: 100,
    title_en: 'Hit your daily goal on 5 days this week',
    title_tr: 'Bu hafta 5 gün günlük hedefini tamamla',
  },
];

export interface LocalWorkspaceState {
  activeUserId: string;
  profiles: Record<string, UserProfile>;
  entries: RawVocabEntry[];
  sources: DatasetSource[];
  srsByUser: Record<string, Record<string, SrsStateRecord>>; // userId -> `${direction}:${senseId}` -> state
  dailyStatsByUser: Record<string, Record<string, DailyStat>>; // userId -> YYYY-MM-DD -> DailyStat
  awardedTodayByUser: Record<string, string[]>; // userId -> [`${date}:${direction}:${senseId}`]
  dailyBonusAwardedByUser: Record<string, string[]>; // userId -> [YYYY-MM-DD]
  unlockedAchievementsByUser: Record<string, string[]>; // userId -> code[]
  claimedChallengesByUser: Record<string, string[]>; // userId -> `${code}:${periodKey}`[]
  decks: VocabularyDeck[];
  friendships: {
    id: string;
    requester_id: string;
    addressee_id: string;
    status: 'pending' | 'accepted' | 'declined' | 'blocked';
  }[];
  deckChallenges: DeckChallengeRecord[];
}

const LOCAL_STORAGE_KEY = 'vocabarena_workspace_v1';

/** YYYY-MM-DD in the learner's own time zone, so "today" flips at their midnight, not UTC's. */
export function dateKey(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function todayDateKey(): string {
  return dateKey(new Date());
}

/** Streak as it stands right now: it is broken if the last finished goal was before yesterday. */
export function liveStreak(profile: Pick<UserProfile, 'streak_count' | 'last_study_date'>): number {
  if (!profile.last_study_date) return 0;
  const yesterday = new Date();
  yesterday.setDate(yesterday.getDate() - 1);
  const ok = profile.last_study_date === todayDateKey() || profile.last_study_date === dateKey(yesterday);
  return ok ? profile.streak_count : 0;
}

export function currentWeekKey(): string {
  const d = new Date();
  const onejan = new Date(d.getFullYear(), 0, 1);
  const week = Math.ceil(((d.getTime() - onejan.getTime()) / 86400000 + onejan.getDay() + 1) / 7);
  return `${d.getFullYear()}-W${String(week).padStart(2, '0')}`;
}

export function defaultPrivacy(): PrivacySettings {
  return {
    profile_visibility: 'friends',
    show_on_leaderboard: true,
    show_streak_to_friends: true,
    allow_friend_requests: true,
  };
}

function createInitialLocalState(): LocalWorkspaceState {
  const ownerId = 'local-owner';
  const starterEntries = getStarterRawEntries();
  const esA1Ids = starterEntries
    .filter((e) => e.language === 'es' && e.cefr_level === 'A1')
    .slice(0, 10)
    .map((e) => e.id!);
  const enTrA1Ids = starterEntries
    .filter((e) => e.language === 'en' && e.target_language === 'tr' && e.cefr_level === 'A1')
    .slice(0, 10)
    .map((e) => e.id!);

  const ownerProfile: UserProfile = {
    id: ownerId,
    username: 'owner',
    display_name: 'Learner',
    role: 'owner',
    ui_language: baseLang(initialLocale()),
    preferred_direction: 'es-en',
    preferred_level: 'A1',
    daily_goal: 20,
    theme: 'light',
    invite_code: 'ownerarena',
    privacy_settings: defaultPrivacy(),
    xp_total: 0,
    current_level: 1,
    streak_count: 0,
    longest_streak: 0,
    last_study_date: null,
    league_tier: 'bronze',
  };

  return {
    activeUserId: ownerId,
    profiles: { [ownerId]: ownerProfile },
    entries: starterEntries,
    sources: [getStarterSource()],
    srsByUser: { [ownerId]: {} },
    dailyStatsByUser: { [ownerId]: {} },
    awardedTodayByUser: { [ownerId]: [] },
    dailyBonusAwardedByUser: { [ownerId]: [] },
    unlockedAchievementsByUser: { [ownerId]: [] },
    claimedChallengesByUser: { [ownerId]: [] },
    decks: [
      ...buildSpanishLevelDecks(starterEntries, ownerId),
      {
        id: 'deck-official-entr-a1',
        owner_id: ownerId,
        owner_username: 'owner',
        title: 'English to Turkish A1 Foundations',
        description: 'High-frequency everyday English lemmas with verified Turkish translations.',
        direction: 'en-tr',
        cefr_level: 'A1',
        is_public: true,
        is_official: true,
        share_code: 'entr101',
        sense_ids: enTrA1Ids,
        created_at: new Date().toISOString(),
      },
    ],
    friendships: [],
    deckChallenges: [],
  };
}

export function loadLocalWorkspace(): LocalWorkspaceState {
  try {
    const raw = localStorage.getItem(LOCAL_STORAGE_KEY);
    if (!raw) {
      const initial = createInitialLocalState();
      localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(initial));
      return initial;
    }
    const parsed = JSON.parse(raw) as LocalWorkspaceState;
    if (!parsed.entries || parsed.entries.length === 0) {
      parsed.entries = getStarterRawEntries();
    }
    // Fold legacy A0 / C3 / "Beginner" levels into real ones and drop their old decks
    parsed.entries = parsed.entries.map(normalizeEntryLevels);
    parsed.decks = (parsed.decks ?? [])
      .filter((d) => d.id !== 'deck-official-es-a0' && d.id !== 'deck-official-es-c3')
      .map((d) => normalizeEntryLevels({ ...d, cefr_level: d.cefr_level as string }) as typeof d);
    for (const p of Object.values(parsed.profiles ?? {})) {
      p.preferred_level = normalizeCefrLevel(p.preferred_level) ?? 'A1';
      if (p.display_name === 'Arena Owner') p.display_name = 'Learner'; // old VocabArena default
    }
    if (!parsed.sources || parsed.sources.length === 0) {
      parsed.sources = [getStarterSource()];
    }
    // Hydrate official Spanish A1–C2 decks cleanly if missing from an earlier saved workspace
    const existingIds = new Set((parsed.decks ?? []).map((d) => d.id));
    const missingSpanishDecks = buildSpanishLevelDecks(parsed.entries, 'local-owner').filter(
      (d) => !existingIds.has(d.id),
    );
    if (missingSpanishDecks.length > 0) {
      parsed.decks = [...(parsed.decks ?? []), ...missingSpanishDecks];
    }
    return parsed;
  } catch {
    return createInitialLocalState();
  }
}

export function saveLocalWorkspace(state: LocalWorkspaceState): void {
  try {
    localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Storage quota fallback
  }
}

export interface AnswerSubmissionResult {
  isCorrect: boolean;
  xpAwarded: number;
  xpTotal: number;
  currentLevel: number;
  streakCount: number;
  leagueTier: UserProfile['league_tier'];
  uniqueToday: number;
  goalCompleted: boolean;
  nextSrs: SrsStateRecord;
  newlyUnlockedAchievements: string[];
}

export interface SubmitAnswerOptions {
  mode?: QuestionMode;
  /** Typed answer accepted with a small slip (accent / typo / another meaning of the word). */
  nearMiss?: boolean;
}

export const TYPED_RECALL_BONUS_XP = 5;

export function submitLocalAnswer(
  workspace: LocalWorkspaceState,
  card: StudyCard,
  selectedSenseId: string,
  responseMs: number,
  isRetryInSession: boolean,
  answer: SubmitAnswerOptions = {},
): { workspace: LocalWorkspaceState; result: AnswerSubmissionResult } {
  const uid = workspace.activeUserId;
  const profile = workspace.profiles[uid];
  const today = todayDateKey();
  const srsKey = `${card.direction}:${card.senseId}`;
  const userSrs = { ...(workspace.srsByUser[uid] ?? {}) };
  const prevSrs = userSrs[srsKey];
  const isCorrect = selectedSenseId === card.senseId;
  // Exact typed recall is strong evidence; multiple choice and typed near misses are weaker
  const credit: QuestionMode = answer.mode === 'typed' && !answer.nearMiss ? 'typed' : 'choice';

  const nextSrs = scheduleSrsOutcome(
    prevSrs,
    card.senseId,
    card.direction,
    isCorrect,
    new Date(),
    isRetryInSession,
    { credit, typable: cardTypable(card) },
  );
  userSrs[srsKey] = nextSrs;

  const awardedKeys = new Set(workspace.awardedTodayByUser[uid] ?? []);
  const senseTodayKey = `${today}:${card.direction}:${card.senseId}`;
  const alreadyAwardedToday = awardedKeys.has(senseTodayKey);

  const userDaily = { ...(workspace.dailyStatsByUser[uid] ?? {}) };
  const prevStat: DailyStat = userDaily[today] ?? {
    stat_date: today,
    words_studied: 0,
    unique_words_studied: 0,
    correct_answers: 0,
    total_answers: 0,
    xp_earned: 0,
    goal_target: profile.daily_goal,
    goal_completed: false,
  };

  // Track unique senses studied today via a per-day key prefix in awardedKeys or separate count
  const studiedTodayPrefix = `studied:${today}:`;
  const studiedKey = `${studiedTodayPrefix}${card.senseId}`;
  const isNewUniqueToday = !awardedKeys.has(studiedKey);
  if (isNewUniqueToday) {
    awardedKeys.add(studiedKey);
  }
  const uniqueToday = Array.from(awardedKeys).filter((k) => k.startsWith(studiedTodayPrefix)).length;

  const dailyBonuses = new Set(workspace.dailyBonusAwardedByUser[uid] ?? []);
  const bonusAlreadyAwarded = dailyBonuses.has(today);

  const xpEval = evaluateAnswerXp({
    isCorrect,
    isRetryInSession,
    wasPreviouslyCorrect: Boolean(prevSrs?.first_correct_awarded),
    alreadyAwardedTodayForSense: alreadyAwardedToday,
    uniqueWordsTodayAfter: uniqueToday,
    dailyGoal: profile.daily_goal,
    dailyGoalBonusAlreadyAwarded: bonusAlreadyAwarded,
  });

  // Typing the word from memory is worth more than picking it
  if (xpEval.answerXp > 0 && credit === 'typed') {
    xpEval.answerXp += TYPED_RECALL_BONUS_XP;
    xpEval.totalXpAwarded += TYPED_RECALL_BONUS_XP;
  }

  if (xpEval.answerXp > 0) {
    awardedKeys.add(senseTodayKey);
  }

  let newStreak = profile.streak_count;
  let newLongest = profile.longest_streak;
  let newLastDate = profile.last_study_date;

  if (xpEval.goalCompleted && !bonusAlreadyAwarded) {
    dailyBonuses.add(today);
    const y = new Date();
    y.setDate(y.getDate() - 1);
    const yesterday = dateKey(y);
    if (profile.last_study_date === yesterday) {
      newStreak = profile.streak_count + 1;
    } else if (profile.last_study_date !== today) {
      newStreak = 1;
    }
    newLongest = Math.max(profile.longest_streak, newStreak);
    newLastDate = today;
  }

  const nextStat: DailyStat = {
    stat_date: today,
    words_studied: prevStat.words_studied + 1,
    unique_words_studied: uniqueToday,
    correct_answers: prevStat.correct_answers + (isCorrect ? 1 : 0),
    total_answers: prevStat.total_answers + 1,
    xp_earned: prevStat.xp_earned + xpEval.totalXpAwarded,
    goal_target: profile.daily_goal,
    goal_completed: xpEval.goalCompleted,
  };
  userDaily[today] = nextStat;

  // Achievement checks
  const unlocked = new Set(workspace.unlockedAchievementsByUser[uid] ?? []);
  const newlyUnlocked: string[] = [];
  let achievementBonusXp = 0;

  const totalUniqueStudiedAllTime = Object.keys(userSrs).length;
  const checkUnlock = (code: string, condition: boolean) => {
    if (condition && !unlocked.has(code)) {
      unlocked.add(code);
      newlyUnlocked.push(code);
      const def = BUILTIN_ACHIEVEMENTS.find((a) => a.code === code);
      if (def) achievementBonusXp += def.xp_reward;
    }
  };

  checkUnlock('first_step', isCorrect);
  checkUnlock('streak_3', newStreak >= 3);
  checkUnlock('streak_7', newStreak >= 7);
  checkUnlock('words_50', totalUniqueStudiedAllTime >= 50);
  checkUnlock('words_200', totalUniqueStudiedAllTime >= 200);

  const nextXpTotal = profile.xp_total + xpEval.totalXpAwarded + achievementBonusXp;
  const nextLevel = calculateLevelFromXp(nextXpTotal);
  const nextLeague = computeLeagueTier(nextXpTotal);

  const nextProfile: UserProfile = {
    ...profile,
    xp_total: nextXpTotal,
    current_level: nextLevel,
    streak_count: newStreak,
    longest_streak: newLongest,
    last_study_date: newLastDate,
    league_tier: nextLeague,
  };

  const nextWorkspace: LocalWorkspaceState = {
    ...workspace,
    profiles: { ...workspace.profiles, [uid]: nextProfile },
    srsByUser: { ...workspace.srsByUser, [uid]: userSrs },
    dailyStatsByUser: { ...workspace.dailyStatsByUser, [uid]: userDaily },
    awardedTodayByUser: { ...workspace.awardedTodayByUser, [uid]: Array.from(awardedKeys) },
    dailyBonusAwardedByUser: { ...workspace.dailyBonusAwardedByUser, [uid]: Array.from(dailyBonuses) },
    unlockedAchievementsByUser: { ...workspace.unlockedAchievementsByUser, [uid]: Array.from(unlocked) },
  };

  void responseMs;

  return {
    workspace: nextWorkspace,
    result: {
      isCorrect,
      xpAwarded: xpEval.totalXpAwarded + achievementBonusXp,
      xpTotal: nextXpTotal,
      currentLevel: nextLevel,
      streakCount: newStreak,
      leagueTier: nextLeague,
      uniqueToday,
      goalCompleted: xpEval.goalCompleted,
      nextSrs,
      newlyUnlockedAchievements: newlyUnlocked,
    },
  };
}

/** New words per day for each daily goal (the goal itself counts all words studied). */
export function dailyNewWordTarget(dailyGoal: DailyGoalOption): number {
  switch (dailyGoal) {
    case 10:
      return 8;
    case 20:
      return 10;
    case 30:
      return 15;
    case 50:
      return 20;
    default:
      return 15; // unlimited
  }
}

/** Number of cards in this direction first met today. */
export function newWordsIntroducedToday(srsMap: Record<string, SrsStateRecord>, direction: StudyDirection, now = new Date()): number {
  const today = localDayKey(now);
  let n = 0;
  for (const [key, st] of Object.entries(srsMap)) {
    if (!key.startsWith(`${direction}:`)) continue;
    const seen = st.first_seen ?? (st.reps <= 1 ? st.last_review : null);
    if (seen && localDayKey(new Date(seen)) === today) n++;
  }
  return n;
}

export function selectSessionCards(
  allCards: StudyCard[],
  srsMap: Record<string, SrsStateRecord>,
  direction: StudyDirection,
  levelFilter: CefrLevel | 'ALL',
  dailyGoal: DailyGoalOption,
  deckSenseIds?: string[],
): StudyCard[] {
  let candidates = allCards.filter((c) => c.direction === direction);

  if (deckSenseIds && deckSenseIds.length > 0) {
    const idSet = new Set(deckSenseIds);
    candidates = candidates.filter((c) => idSet.has(c.senseId));
  } else if (levelFilter !== 'ALL') {
    candidates = candidates.filter(
      (c) => c.cefrLevel === levelFilter || c.levelLabel === levelFilter,
    );
  }

  const sessionLimit = dailyGoal === 0 ? 15 : Math.min(dailyGoal, 20);
  const now = Date.now();
  const remainingNewToday = Math.max(0, dailyNewWordTarget(dailyGoal) - newWordsIntroducedToday(srsMap, direction));
  const anythingDue = candidates.some((c) => {
    const st = srsMap[`${direction}:${c.senseId}`];
    return st && new Date(st.due).getTime() <= now;
  });
  // With reviews waiting, new words are limited to today's new-word target. With nothing
  // due (a brand-new learner, or everything reviewed) the session is filled with new words,
  // so it is never empty and the daily goal can be reached in one sitting.
  const maxNew = anythingDue ? remainingNewToday : Math.max(remainingNewToday, sessionLimit);

  return planSession(candidates, srsMap, direction, { sessionLimit, maxNew, now }).map((p) => p.card);
}

/**
 * Merges two copies of the same learner's card states (e.g. this device and the cloud):
 * per card, the copy with the most recent review wins, so studying offline on two
 * devices never throws away the newer answers.
 */
export function mergeSrsMaps(
  a: Record<string, SrsStateRecord> = {},
  b: Record<string, SrsStateRecord> = {},
): Record<string, SrsStateRecord> {
  const out: Record<string, SrsStateRecord> = { ...a };
  for (const [key, st] of Object.entries(b)) {
    const mine = out[key];
    if (!mine) {
      out[key] = st;
      continue;
    }
    const tm = mine.last_review ? new Date(mine.last_review).getTime() : 0;
    const tb = st.last_review ? new Date(st.last_review).getTime() : 0;
    if (tb > tm || (tb === tm && (st.reps ?? 0) > (mine.reps ?? 0))) out[key] = st;
  }
  return out;
}

export function buildLocalLeaderboard(
  workspace: LocalWorkspaceState,
  scope: 'global' | 'friends',
): LeaderboardRow[] {
  const uid = workspace.activeUserId;
  const friendIds = new Set<string>([uid]);

  for (const f of workspace.friendships) {
    if (f.status === 'accepted') {
      if (f.requester_id === uid) friendIds.add(f.addressee_id);
      if (f.addressee_id === uid) friendIds.add(f.requester_id);
    }
  }

  return Object.values(workspace.profiles)
    .filter((p) => {
      if (scope === 'friends') return friendIds.has(p.id);
      return p.id === uid || p.privacy_settings.show_on_leaderboard;
    })
    .map((p) => ({
      user_id: p.id,
      username: p.username,
      display_name: p.display_name,
      league_tier: p.league_tier,
      current_level: p.current_level,
      streak_count:
        p.id === uid || p.privacy_settings.show_streak_to_friends ? p.streak_count : 0,
      period_xp: p.xp_total,
      is_self: p.id === uid,
    }))
    .sort((a, b) => b.period_xp - a.period_xp);
}

export function buildLocalFriendships(workspace: LocalWorkspaceState): FriendshipRecord[] {
  const uid = workspace.activeUserId;
  return workspace.friendships
    .filter((f) => f.requester_id === uid || f.addressee_id === uid)
    .map((f) => {
      const otherId = f.requester_id === uid ? f.addressee_id : f.requester_id;
      const other = workspace.profiles[otherId];
      return {
        id: f.id,
        requester_id: f.requester_id,
        addressee_id: f.addressee_id,
        status: f.status,
        direction: f.requester_id === uid ? 'outgoing' : 'incoming',
        friend_profile: {
          id: other?.id ?? otherId,
          username: other?.username ?? 'learner',
          display_name: other?.display_name ?? 'Learner',
          xp_total: other?.xp_total ?? 0,
          current_level: other?.current_level ?? 1,
          streak_count: other?.streak_count ?? 0,
          league_tier: other?.league_tier ?? 'bronze',
          privacy_settings: other?.privacy_settings ?? defaultPrivacy(),
        },
      };
    });
}

export { buildStudyCardsForDirection, getStreakRequirement };
