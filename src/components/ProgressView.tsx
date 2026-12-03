import { loc } from '../lib/locale';
import { Award, CheckCircle2, Flame, Target, TrendingUp } from 'lucide-react';
import type {
  AchievementDef,
  ChallengeDef,
  DailyGoalOption,
  DailyStat,
  SrsStateRecord,
  StudyCard,
  StudyDirection,
  UiLanguage,
  UserProfile,
} from '../types/vocab';
import { LEAGUE_LABELS, t } from '../lib/i18n';
import { getStreakRequirement, xpBoundsForLevel } from '../lib/xp';
import { dateKey } from '../services/vocabStore';
import { LeagueEmblem } from './LeagueEmblem';
import { MasteryProgress } from './MasteryProgress';

interface ProgressViewProps {
  profile: UserProfile;
  uiLang: UiLanguage;
  srsMap: Record<string, SrsStateRecord>;
  /** Cards of the current course, for level → chapter → set mastery. */
  courseCards?: StudyCard[];
  direction?: StudyDirection;
  dailyStats: Record<string, DailyStat>;
  achievements: AchievementDef[];
  unlockedAchievementCodes: string[];
  challenges: ChallengeDef[];
  claimedChallengeKeys: string[];
  todayKey: string;
  weekKey: string;
  onChangeDailyGoal: (goal: DailyGoalOption) => Promise<void>;
  onClaimChallenge: (challenge: ChallengeDef) => Promise<void>;
}

const GOAL_OPTIONS: { value: DailyGoalOption; en: string; tr: string }[] = [
  { value: 10, en: '10 words', tr: '10 kelime' },
  { value: 20, en: '20 words', tr: '20 kelime' },
  { value: 30, en: '30 words', tr: '30 kelime' },
  { value: 50, en: '50 words', tr: '50 kelime' },
  { value: 0, en: 'Unlimited', tr: 'Sınırsız' },
];

export function ProgressView({
  profile,
  uiLang,
  srsMap,
  courseCards,
  direction,
  dailyStats,
  achievements,
  unlockedAchievementCodes,
  challenges,
  claimedChallengeKeys,
  todayKey,
  weekKey,
  onChangeDailyGoal,
  onClaimChallenge,
}: ProgressViewProps) {
  const { currentFloor, nextThreshold } = xpBoundsForLevel(profile.current_level);
  const levelPct = Math.min(
    100,
    Math.round(((profile.xp_total - currentFloor) / Math.max(1, nextThreshold - currentFloor)) * 100),
  );

  const srsValues = Object.values(srsMap);
  const nowMs = Date.now();
  const dueCount = srsValues.filter((s) => new Date(s.due).getTime() <= nowMs).length;
  const masteredCount = srsValues.filter((s) => s.scheduled_days >= 7).length;

  // Build last 7 days array
  const last7Days = Array.from({ length: 7 }, (_, i) => {
    const d = new Date();
    d.setDate(d.getDate() - (6 - i));
    const key = dateKey(d);
    const stat = dailyStats[key];
    return {
      key,
      label: d.toLocaleDateString(uiLang === 'tr' ? 'tr-TR' : 'en-US', { weekday: 'short' }),
      words: stat?.unique_words_studied ?? 0,
      xp: stat?.xp_earned ?? 0,
      completed: stat?.goal_completed ?? false,
    };
  });

  const maxDayWords = Math.max(10, ...last7Days.map((d) => d.words));

  const getChallengeProgress = (ch: ChallengeDef): number => {
    if (ch.cadence === 'daily') {
      const stat = dailyStats[todayKey];
      if (!stat) return 0;
      return ch.metric === 'unique_words' ? stat.unique_words_studied : stat.correct_answers;
    }
    if (ch.metric === 'unique_words') {
      return last7Days.reduce((sum, d) => sum + d.words, 0);
    }
    return last7Days.filter((d) => d.completed).length;
  };

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      {/* Top KPI Row */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="va-card p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
              {t(uiLang, 'Level & XP', 'Seviye ve XP')}
            </span>
            <LeagueEmblem tier={profile.league_tier} size={24} />
          </div>
          <div className="mt-2 font-display text-2xl font-bold text-slate-900 dark:text-slate-100 tabular-nums">
            {t(uiLang, 'Lvl', 'Sv')} {profile.current_level} · {profile.xp_total} XP
          </div>
          <div className="va-inset mt-2 h-1.5 w-full overflow-hidden rounded-full">
            <div className="va-accent-bg h-full" style={{ width: `${levelPct}%` }} />
          </div>
          <div className="mt-1.5 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
            {loc(LEAGUE_LABELS[profile.league_tier][uiLang])} · {nextThreshold - profile.xp_total} XP{' '}
            {t(uiLang, 'to next level', 'sonraki seviyeye')}
          </div>
        </div>

        <div className="va-card p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
              {t(uiLang, 'Current Streak', 'Güncel Seri')}
            </span>
            <Flame className="h-4 w-4 text-amber-500" aria-hidden="true" />
          </div>
          <div className="mt-2 font-display text-2xl font-bold text-slate-900 dark:text-slate-100 tabular-nums">
            {profile.streak_count} {t(uiLang, 'days', 'gün')}
          </div>
          <div className="mt-2 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
            {t(uiLang, 'Longest streak', 'En uzun seri')}: {profile.longest_streak}{' '}
            {t(uiLang, 'days', 'gün')}
          </div>
        </div>

        <div className="va-card p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
              {t(uiLang, 'Words in your memory', 'FSRS Hafıza Bankası')}
            </span>
            <TrendingUp className="h-4 w-4 va-accent-text" aria-hidden="true" />
          </div>
          <div className="mt-2 font-display text-2xl font-bold text-slate-900 dark:text-slate-100 tabular-nums">
            {srsValues.length} {t(uiLang, 'tracked', 'takipte')}
          </div>
          <div className="mt-2 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
            {masteredCount} {t(uiLang, 'mastered (7d+)', 'pekişmiş (7g+)')} · {dueCount}{' '}
            {t(uiLang, 'due now', 'tekrar bekliyor')}
          </div>
        </div>

        <div className="va-card p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
              {t(uiLang, 'Badges Unlocked', 'Açılan Rozetler')}
            </span>
            <Award className="h-4 w-4 va-accent-text" aria-hidden="true" />
          </div>
          <div className="mt-2 font-display text-2xl font-bold text-slate-900 dark:text-slate-100 tabular-nums">
            {unlockedAchievementCodes.length} / {achievements.length}
          </div>
          <div className="mt-2 text-xs text-slate-500 dark:text-slate-400">
            {t(uiLang, 'Earned through real recall', 'Gerçek tekrarlarla kazanılır')}
          </div>
        </div>
      </div>

      {courseCards && direction && courseCards.length > 0 && (
        <MasteryProgress uiLang={uiLang} cards={courseCards} direction={direction} srsMap={srsMap} />
      )}

      {/* Daily Goal Selector & 7-Day Activity Chart */}
      <div className="grid gap-6 lg:grid-cols-12">
        <section className="lg:col-span-5 va-card p-6">
          <h2 className="flex items-center gap-2 font-display text-lg font-bold text-slate-900 dark:text-slate-100">
            <Target className="h-5 w-5 va-accent-text" aria-hidden="true" />
            {t(uiLang, 'Daily Study Target', 'Günlük Çalışma Hedefi')}
          </h2>
          <p className="mt-1.5 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
            {t(
              uiLang,
              'Choose how many unique words complete your daily goal. Unlimited mode never caps your study and secures your streak after 10 unique words in a day.',
              'Günlük hedefini kaç farklı kelimenin tamamlayacağını seç. Sınırsız modda çalışma limiti yoktur ve günde 10 farklı kelime çalışınca serin korunur.',
            )}
          </p>

          <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-3">
            {GOAL_OPTIONS.map((opt) => {
              const active = profile.daily_goal === opt.value;
              return (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => void onChangeDailyGoal(opt.value)}
                  className={`px-3 py-2.5 text-xs font-semibold transition-colors cursor-pointer ${
                    active
                      ? 'va-btn-primary'
                      : 'va-subcard text-slate-700 dark:text-slate-200'
                  }`}
                >
                  {loc(opt[uiLang])}
                </button>
              );
            })}
          </div>

          <div className="va-inset mt-4 p-3 text-xs text-slate-600 dark:text-slate-400 tabular-nums">
            {t(uiLang, 'Active streak threshold', 'Aktif seri eşiği')}:{' '}
            <strong className="text-slate-900 dark:text-slate-100">
              {getStreakRequirement(profile.daily_goal)} {t(uiLang, 'unique words / day', 'farklı kelime / gün')}
            </strong>
          </div>
        </section>

        <section className="lg:col-span-7 va-card p-6">
          <h2 className="font-display text-lg font-bold text-slate-900 dark:text-slate-100">
            {t(uiLang, 'Your last 7 days', '7 Günlük Kelime Aktivitesi')}
          </h2>
          <div className="mt-5 grid grid-cols-7 gap-3 items-end h-44 pt-4">
            {last7Days.map((day) => {
              const heightPct = Math.max(6, Math.round((day.words / maxDayWords) * 100));
              return (
                <div key={day.key} className="flex flex-col items-center gap-2 h-full justify-end">
                  <span className="font-mono text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                    {day.words}
                  </span>
                  <div className="va-inset flex w-full max-w-[36px] flex-1 items-end p-1">
                    <div
                      className={`va-radius-xs w-full transition-all duration-200 ${
                        day.completed ? 'va-accent-bg' : 'bg-slate-400/70 dark:bg-slate-600'
                      }`}
                      style={{ height: `${heightPct}%` }}
                    />
                  </div>
                  <span className="text-xs font-medium text-slate-600 dark:text-slate-400">
                    {day.label}
                  </span>
                </div>
              );
            })}
          </div>
        </section>
      </div>

      {/* Daily & Weekly Challenges + Achievement Badges */}
      <div className="grid gap-6 lg:grid-cols-12">
        <section className="lg:col-span-6 va-card p-6">
          <h2 className="font-display text-lg font-bold text-slate-900 dark:text-slate-100">
            {t(uiLang, 'Daily & Weekly Challenges', 'Günlük ve Haftalık Görevler')}
          </h2>
          <div className="mt-4 space-y-3">
            {challenges.map((ch) => {
              const periodKey = ch.cadence === 'daily' ? todayKey : weekKey;
              const claimKey = `${ch.code}:${periodKey}`;
              const claimed = claimedChallengeKeys.includes(claimKey);
              const progress = getChallengeProgress(ch);
              const pct = Math.min(100, Math.round((progress / ch.target_value) * 100));
              const canClaim = progress >= ch.target_value && !claimed;

              return (
                <div
                  key={ch.id}
                  className="va-subcard p-4"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <div className="text-xs text-slate-500 dark:text-slate-400">
                        {ch.cadence === 'daily'
                          ? t(uiLang, 'Daily', 'Günlük')
                          : t(uiLang, 'Weekly', 'Haftalık')}{' '}
                        · +{ch.xp_reward} XP
                      </div>
                      <div className="mt-0.5 text-sm font-semibold text-slate-900 dark:text-slate-100">
                        {uiLang === 'tr' ? ch.title_tr : ch.title_en}
                      </div>
                    </div>

                    {claimed ? (
                      <span className="inline-flex items-center gap-1 text-xs font-semibold va-accent-text">
                        <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                        {t(uiLang, 'Claimed', 'Alındı')}
                      </span>
                    ) : (
                      <button
                        type="button"
                        disabled={!canClaim}
                        onClick={() => void onClaimChallenge(ch)}
                        className="va-btn-primary px-3 py-1.5 text-xs font-semibold disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
                      >
                        {t(uiLang, 'Claim XP', 'XP Al')}
                      </button>
                    )}
                  </div>

                  <div className="mt-3 flex items-center gap-3">
                    <div className="va-inset h-1.5 flex-1 overflow-hidden rounded-full">
                      <div className="va-accent-bg h-full" style={{ width: `${pct}%` }} />
                    </div>
                    <span className="font-mono text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                      {Math.min(progress, ch.target_value)} / {ch.target_value}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        <section className="lg:col-span-6 va-card p-6">
          <h2 className="font-display text-lg font-bold text-slate-900 dark:text-slate-100">
            {t(uiLang, 'Badges', 'Başarı Rozetleri')}
          </h2>
          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            {achievements.map((ach) => {
              const unlocked = unlockedAchievementCodes.includes(ach.code);
              return (
                <div
                  key={ach.code}
                  className={`va-subcard p-4 transition-colors ${
                    unlocked
                      ? 'va-selected-ring'
                      : 'opacity-65'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-slate-500 dark:text-slate-400 tabular-nums">
                      +{ach.xp_reward} XP
                    </span>
                    {unlocked && (
                      <CheckCircle2 className="h-4 w-4 va-accent-text" aria-hidden="true" />
                    )}
                  </div>
                  <div className="mt-1.5 text-sm font-bold text-slate-900 dark:text-slate-100">
                    {uiLang === 'tr' ? ach.title_tr : ach.title_en}
                  </div>
                  <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">
                    {uiLang === 'tr' ? ach.description_tr : ach.description_en}
                  </p>
                </div>
              );
            })}
          </div>
        </section>
      </div>
    </div>
  );
}
