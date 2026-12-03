import { getLocale, LOCALES, switchLocale } from '../lib/locale';
import { loc } from '../lib/locale';
import { useMemo, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { ArrowLeft, Check, X } from 'lucide-react';
import type { CefrLevel, DailyGoalOption, RawVocabEntry, StudyCard, StudyDirection, UiLanguage } from '../types/vocab';
import { t } from '../lib/i18n';
import { buildStudyCardsForDirection } from '../lib/vocabLoader';
import { CEFR_LEVELS } from '../lib/levels';
import { OsmoWordmark } from './OsmoLogo';
import { COURSES, COURSE_GLYPH_FONT, type CourseId } from './HomeView';
import { isScriptLanguage } from '../lib/scriptCourses';

export const ONBOARDED_KEY = 'osmo_onboarded_v1';

export function needsOnboarding(): boolean {
  try {
    return localStorage.getItem(ONBOARDED_KEY) !== '1';
  } catch {
    return false;
  }
}

export function markOnboarded() {
  try {
    localStorage.setItem(ONBOARDED_KEY, '1');
  } catch {
    // ignore
  }
}

export interface OnboardingResult {
  direction: StudyDirection;
  level: CefrLevel | 'ALL';
  dailyGoal: DailyGoalOption;
}

interface OnboardingProps {
  uiLang: UiLanguage;
  entries: RawVocabEntry[];
  loadingCourses: CourseId[];
  onChangeUiLang: (lang: UiLanguage) => void;
  onFinish: (result: OnboardingResult) => void;
  onSkip: () => void;
}

type Step = 'welcome' | 'course' | 'know' | 'check' | 'goal';

interface CheckQuestion {
  level: CefrLevel;
  card: StudyCard;
  options: string[];
}

const PER_LEVEL = 2;

function shuffle<T>(a: T[]): T[] {
  const b = [...a];
  for (let i = b.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [b[i], b[j]] = [b[j], b[i]];
  }
  return b;
}

/** Two questions per level, easiest first; four answer choices from the same level. */
function buildCheck(cards: StudyCard[]): CheckQuestion[] {
  const out: CheckQuestion[] = [];
  for (const level of CEFR_LEVELS) {
    const pool = shuffle(cards.filter((c) => c.cefrLevel === level));
    if (pool.length < 4) continue;
    for (const card of pool.slice(0, PER_LEVEL)) {
      const wrong = shuffle(pool.filter((c) => c.correctTranslation !== card.correctTranslation))
        .slice(0, 3)
        .map((c) => c.correctTranslation);
      out.push({ level, card, options: shuffle([card.correctTranslation, ...wrong]) });
    }
  }
  return out;
}

export function Onboarding({ uiLang, entries, loadingCourses, onChangeUiLang, onFinish, onSkip }: OnboardingProps) {
  const [step, setStep] = useState<Step>('welcome');
  const [courseId, setCourseId] = useState<CourseId | null>(null);
  const [level, setLevel] = useState<CefrLevel | 'ALL'>('A1');

  const course = COURSES.find((c) => c.id === courseId) ?? null;
  // Japanese (JLPT) and the reading courses have no A1–C2 levels, so they skip the level check
  const isJapanese = courseId === 'ja' || (courseId !== null && isScriptLanguage(courseId));

  // Level check state
  const [questions, setQuestions] = useState<CheckQuestion[]>([]);
  const [qIndex, setQIndex] = useState(0);
  const [picked, setPicked] = useState<string | null>(null);
  const [results, setResults] = useState<Record<string, number>>({});

  const progress = { welcome: 0.1, course: 0.3, know: 0.5, check: 0.65, goal: 0.9 }[step];

  const startCheck = () => {
    if (!course) return;
    const qs = buildCheck(buildStudyCardsForDirection(entries, course.direction));
    setQuestions(qs);
    setQIndex(0);
    setPicked(null);
    setResults({});
    setStep(qs.length ? 'check' : 'goal');
  };

  const answer = (option: string) => {
    if (picked) return;
    const q = questions[qIndex];
    const correct = option === q.card.correctTranslation;
    setPicked(option);
    const nextResults = { ...results, [q.level]: (results[q.level] ?? 0) + (correct ? 1 : 0) };
    setResults(nextResults);
    window.setTimeout(() => {
      const levelDone = qIndex + 1 >= questions.length || questions[qIndex + 1].level !== q.level;
      // Stop once someone misses both questions at a level: that's where they should start
      const failedLevel = levelDone && (nextResults[q.level] ?? 0) === 0;
      if (qIndex + 1 >= questions.length || failedLevel) {
        // Start at the first level that wasn't fully correct
        const start = CEFR_LEVELS.find((l) => questions.some((x) => x.level === l) && (nextResults[l] ?? 0) < PER_LEVEL);
        setLevel(start ?? 'C2');
        setStep('goal');
      } else {
        setQIndex(qIndex + 1);
        setPicked(null);
      }
    }, 650);
  };

  const goals: Array<{ value: DailyGoalOption; label: string; sub: string }> = [
    { value: 10, label: t(uiLang, 'Casual', 'Rahat'), sub: t(uiLang, '10 words a day', 'Günde 10 kelime') },
    { value: 20, label: t(uiLang, 'Regular', 'Düzenli'), sub: t(uiLang, '20 words a day', 'Günde 20 kelime') },
    { value: 30, label: t(uiLang, 'Serious', 'Ciddi'), sub: t(uiLang, '30 words a day', 'Günde 30 kelime') },
    { value: 50, label: t(uiLang, 'Intense', 'Yoğun'), sub: t(uiLang, '50 words a day', 'Günde 50 kelime') },
  ];

  const back = () => {
    if (step === 'course') setStep('welcome');
    else if (step === 'know') setStep('course');
    else if (step === 'check' || step === 'goal') setStep(isJapanese ? 'course' : 'know');
  };

  const choices = useMemo(() => COURSES.filter((c) => !c.deckId), []);

  return (
    <div className="fixed inset-0 z-[60] flex flex-col overflow-y-auto bg-[var(--o-page,#ffffff)] dark:bg-slate-950" role="dialog" aria-modal="true" aria-label={t(uiLang, 'Get started with Zekimo', 'Zekimo’ya başla')}>
      <div className="absolute inset-0 -z-10 bg-white dark:bg-slate-950" aria-hidden="true" />
      <div className="mx-auto flex w-full max-w-xl flex-1 flex-col px-5 pb-8 pt-4">
        <div className="flex items-center gap-3">
          {step !== 'welcome' ? (
            <button type="button" onClick={back} aria-label={t(uiLang, 'Back', 'Geri')} className="flex h-10 w-10 items-center justify-center rounded-full text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer">
              <ArrowLeft className="h-5 w-5" strokeWidth={2.5} aria-hidden="true" />
            </button>
          ) : (
            <span className="h-10 w-10" />
          )}
          <div className="h-3 flex-1 overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
            <motion.div className="va-accent-bg h-full rounded-full" animate={{ width: `${progress * 100}%` }} transition={{ type: 'spring', stiffness: 200, damping: 30 }} />
          </div>
          <button type="button" onClick={onSkip} aria-label={t(uiLang, 'Skip setup', 'Kurulumu atla')} className="flex h-10 w-10 items-center justify-center rounded-full text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer">
            <X className="h-5 w-5" strokeWidth={2.5} aria-hidden="true" />
          </button>
        </div>

        <AnimatePresence mode="wait">
          <motion.div
            key={step + (step === 'check' ? qIndex : '')}
            initial={{ opacity: 0, x: 24 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: -24 }}
            transition={{ duration: 0.22 }}
            className="flex flex-1 flex-col pt-8"
          >
            {step === 'welcome' && (
              <div className="flex flex-1 flex-col items-center justify-center text-center">
                <OsmoWordmark className="text-6xl" />
                <h1 className="mt-6 text-2xl font-extrabold text-slate-900 dark:text-slate-100">
                  {t(uiLang, 'Learn 10,000 words, a few minutes a day.', 'Günde birkaç dakikayla 10.000 kelime öğren.')}
                </h1>
                <p className="mt-2 text-slate-500">{t(uiLang, 'Ready-made flashcards. No account needed.', 'Hazır kartlar. Hesap gerekmiyor.')}</p>
                <div className="va-inset mt-8 inline-flex p-1">
                  {LOCALES.map((l) => (
                    <button key={l.id} type="button" onClick={() => switchLocale(l.id)} aria-pressed={getLocale() === l.id} className={`px-3 py-1.5 text-sm font-bold va-radius-xs cursor-pointer ${getLocale() === l.id ? 'va-accent-bg' : 'text-slate-600 dark:text-slate-300'}`}>
                      {l.name}
                    </button>
                  ))}
                </div>
                <button type="button" onClick={() => setStep('course')} className="va-btn-primary mt-auto w-full px-6 py-3.5 text-base uppercase tracking-wide cursor-pointer">
                  {t(uiLang, 'Get started', 'Başlayalım')}
                </button>
              </div>
            )}

            {step === 'course' && (
              <div className="flex flex-1 flex-col">
                <h1 className="text-2xl font-extrabold text-slate-900 dark:text-slate-100">{t(uiLang, 'What do you want to learn?', 'Ne öğrenmek istiyorsun?')}</h1>
                <div className="mt-6 grid grid-cols-2 gap-3">
                  {choices.map((c) => (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => {
                        setCourseId(c.id);
                        const noLevels = c.id === 'ja' || isScriptLanguage(c.id);
                        setLevel(noLevels ? 'ALL' : 'A1');
                        setStep(noLevels ? 'goal' : 'know');
                      }}
                      className="va-subcard flex flex-col items-center gap-2 p-5 cursor-pointer"
                    >
                      <span className="flex h-16 w-16 items-center justify-center rounded-2xl text-3xl" style={{ backgroundColor: c.bg, color: c.ink, fontFamily: COURSE_GLYPH_FONT, fontWeight: 900 }} aria-hidden="true">
                        {c.glyph}
                      </span>
                      <span className="text-base font-extrabold text-slate-900 dark:text-slate-100">{loc(c.title[uiLang])}</span>
                    </button>
                  ))}
                </div>
              </div>
            )}

            {step === 'know' && course && (
              <div className="flex flex-1 flex-col">
                <h1 className="text-2xl font-extrabold text-slate-900 dark:text-slate-100">
                  {t(uiLang, `How much ${course.title.en} do you know?`, `Ne kadar ${course.title.tr} biliyorsun?`)}
                </h1>
                <div className="mt-6 space-y-3">
                  <button type="button" onClick={() => { setLevel('A1'); setStep('goal'); }} className="va-subcard w-full p-4 text-left cursor-pointer">
                    <span className="block font-extrabold text-slate-900 dark:text-slate-100">{t(uiLang, 'I’m new to it', 'Yeni başlıyorum')}</span>
                    <span className="block text-sm text-slate-500">{t(uiLang, 'Start with the most common words', 'En sık kullanılan kelimelerle başla')}</span>
                  </button>
                  <button
                    type="button"
                    disabled={loadingCourses.includes(course.id)}
                    onClick={startCheck}
                    className="va-subcard w-full p-4 text-left disabled:opacity-60 cursor-pointer"
                  >
                    <span className="block font-extrabold text-slate-900 dark:text-slate-100">{t(uiLang, 'I know some — check my level', 'Biraz biliyorum — seviyemi ölç')}</span>
                    <span className="block text-sm text-slate-500">
                      {loadingCourses.includes(course.id)
                        ? t(uiLang, 'Loading words…', 'Kelimeler yükleniyor…')
                        : t(uiLang, 'About 10 quick questions', 'Yaklaşık 10 kısa soru')}
                    </span>
                  </button>
                </div>
              </div>
            )}

            {step === 'check' && questions[qIndex] && (
              <div className="flex flex-1 flex-col">
                <p className="text-sm font-bold text-slate-500">
                  {t(uiLang, 'What does this mean?', 'Bu ne demek?')}
                </p>
                <h1 className="mt-6 text-center text-4xl font-black text-slate-900 dark:text-slate-100">{questions[qIndex].card.promptWord}</h1>
                <div className="mt-8 grid grid-cols-2 gap-2.5">
                  {questions[qIndex].options.map((opt) => {
                    const isCorrect = opt === questions[qIndex].card.correctTranslation;
                    const state = picked ? (isCorrect ? 'right' : opt === picked ? 'wrong' : 'idle') : 'idle';
                    return (
                      <button
                        key={opt}
                        type="button"
                        onClick={() => answer(opt)}
                        className={`min-h-[64px] rounded-xl border-2 border-b-4 px-3 py-2 text-left text-base font-bold cursor-pointer ${
                          state === 'right'
                            ? 'border-emerald-500 bg-emerald-50 text-emerald-900 dark:bg-emerald-950/50 dark:text-emerald-100'
                            : state === 'wrong'
                              ? 'border-rose-500 bg-rose-50 text-rose-900 dark:bg-rose-950/50 dark:text-rose-100'
                              : 'border-slate-200 bg-white text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100'
                        }`}
                      >
                        <span className="line-clamp-2">{opt}</span>
                      </button>
                    );
                  })}
                </div>
                <button type="button" onClick={() => answer('__skip__')} className="mt-6 text-sm font-bold text-slate-500 underline-offset-2 hover:underline cursor-pointer">
                  {t(uiLang, 'I don’t know', 'Bilmiyorum')}
                </button>
              </div>
            )}

            {step === 'goal' && course && (
              <div className="flex flex-1 flex-col">
                {level !== 'ALL' && Object.keys(results).length > 0 && (
                  <p className="va-inset mb-5 flex items-center gap-2 p-3 text-sm font-bold text-slate-700 dark:text-slate-200">
                    <Check className="h-4 w-4 text-emerald-500" aria-hidden="true" />
                    {t(uiLang, `You’ll start at ${level}.`, `${level} seviyesinden başlayacaksın.`)}
                  </p>
                )}
                <h1 className="text-2xl font-extrabold text-slate-900 dark:text-slate-100">{t(uiLang, 'Pick a daily goal', 'Günlük hedef seç')}</h1>
                <p className="mt-1 text-sm text-slate-500">{t(uiLang, 'You can change it any time.', 'İstediğin zaman değiştirebilirsin.')}</p>
                <div className="mt-6 space-y-2.5">
                  {goals.map((g) => (
                    <button
                      key={g.value}
                      type="button"
                      onClick={() => {
                        markOnboarded();
                        onFinish({ direction: course.direction, level, dailyGoal: g.value });
                      }}
                      className="va-subcard flex w-full items-center justify-between p-4 text-left cursor-pointer"
                    >
                      <span className="font-extrabold text-slate-900 dark:text-slate-100">{g.label}</span>
                      <span className="text-sm font-semibold text-slate-500">{g.sub}</span>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </motion.div>
        </AnimatePresence>
      </div>
    </div>
  );
}
