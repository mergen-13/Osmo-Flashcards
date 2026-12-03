import { loc } from '../lib/locale';
import { playSfx } from '../lib/sfx';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useImage } from '../lib/imageStore';
import { StrokeOrder } from './StrokeOrder';
import {
  ArrowRight,
  CheckCircle2,
  Eye,
  EyeOff,
  Lock,
  Flame,
  Info,
  Keyboard,
  RotateCcw,
  Sparkles,
  Target,
  TrendingUp,
  SlidersHorizontal,
  Trophy,
  Volume2,
  VolumeX,
  X,
  XCircle,
} from 'lucide-react';
import type {
  CefrLevel,
  DailyStat,
  MasteryStage,
  MultipleChoiceOption,
  QuestionMode,
  SrsStateRecord,
  StudyCard,
  StudyDirection,
  UiLanguage,
  UserProfile,
  VocabLanguage,
  VocabularyDeck,
} from '../types/vocab';
import { isSpeechSupported, loadAutoSpeak, saveAutoSpeak, speak } from '../lib/speech';
import { buildMultipleChoiceOptions, requeueMissedCard } from '../lib/distractors';
import { formatIntervalLabel } from '../lib/fsrs';
import { gradeReadingAnswer, gradeTypedAnswer, type TypedGrade } from '../lib/answerCheck';
import { isReadingKind, isScriptLanguage } from '../lib/scriptCourses';
import {
  buildCurriculum,
  cardTypable,
  computeProgress,
  formatSetLabel,
  isSecure,
  levelOf,
  masteryStage,
  nextMilestonePct,
  pickQuestionMode,
  securePct,
  STAGE_LABELS,
  stageRank,
} from '../lib/mastery';
import { DIRECTION_LABELS, t } from '../lib/i18n';
import { formatSpanishWithArticle } from '../lib/vocabLoader';
import { getStreakRequirement } from '../lib/xp';
import type { AnswerSubmissionResult } from '../services/vocabStore';
import { HudDropdown, type HudDropdownOption } from './HudDropdown';

const ALL_LEVELS: Array<CefrLevel | 'ALL'> = ['ALL', 'A1', 'A2', 'B1', 'B2', 'C1', 'C2'];
const HUD_DIRECTIONS: StudyDirection[] = [
  'es-en',
  'en-es',
  'fr-en',
  'en-fr',
  'ja-en',
  'en-ja',
  'en-tr',
  'tr-en',
  'fr-tr',
  'tr-fr',
  'ja-tr',
  'tr-ja',
];

const FOREIGN_LANGS: VocabLanguage[] = ['es', 'fr', 'ja', 'de', 'it', 'pt', 'ru', 'el', 'ar', 'hi', 'ko', 'zh'];

/** What happened to one word during this session (for the summary screen). */
interface SessionWordLog {
  card: StudyCard;
  isNew: boolean;
  stageBefore: MasteryStage;
  stageAfter: MasteryStage;
  wrong: boolean;
}

const TYPED_WRONG_ID = '__typed_wrong__';

/** Special letters under the typing box, so nobody needs a Spanish or French keyboard. */
const ACCENT_KEYS: Partial<Record<string, string[]>> = {
  es: ['á', 'é', 'í', 'ó', 'ú', 'ñ', 'ü', '¿', '¡'],
  fr: ['é', 'è', 'ê', 'à', 'â', 'ç', 'ô', 'î', 'ï', 'ù', 'û', 'ë', 'œ'],
  de: ['ä', 'ö', 'ü', 'ß'],
  it: ['à', 'è', 'é', 'ì', 'ò', 'ù'],
  pt: ['á', 'â', 'ã', 'à', 'ç', 'é', 'ê', 'í', 'ó', 'ô', 'õ', 'ú'],
  tr: ['ç', 'ğ', 'ı', 'İ', 'ö', 'ş', 'ü'],
};

/** The language being learned on this card (the one worth hearing pronounced). */
function learningLanguageOf(card: StudyCard): VocabLanguage {
  if (FOREIGN_LANGS.includes(card.promptLanguage)) return card.promptLanguage;
  if (FOREIGN_LANGS.includes(card.targetLanguage)) return card.targetLanguage;
  return card.promptLanguage === 'en' ? 'en' : card.targetLanguage;
}

/** Reading courses: is there something worth showing next to the answer (how it's read, what it means)? */
function hasReadingFacts(card: StudyCard): boolean {
  if (isReadingKind(card.entryKind)) return Boolean(card.definitionNote || card.exampleSentence);
  const scriptCard = isScriptLanguage(card.promptLanguage) || isScriptLanguage(card.targetLanguage);
  return scriptCard && Boolean(card.pronunciation || card.definitionNote);
}

/** The lines shown with a reading-course card: its sound hint, its reading, or what the word means. */
function readingFacts(card: StudyCard, uiLang: UiLanguage) {
  if (!hasReadingFacts(card)) return null;
  const note = card.definitionNote;
  if (card.entryKind === 'reading') {
    return note ? (
      <p className="mt-2 text-sm font-semibold text-slate-700 dark:text-slate-200">
        <span className="font-normal text-slate-500 dark:text-slate-400">{t(uiLang, 'It means', 'Anlamı')}: </span>
        {note}
      </p>
    ) : null;
  }
  if (card.entryKind === 'letter') {
    return note ? <p className="mt-2 text-sm text-slate-700 dark:text-slate-200">{note}</p> : null;
  }
  return (
    <>
      {card.pronunciation && (
        <p className="mt-2 text-base font-bold text-slate-700 dark:text-slate-200">
          <span className="text-sm font-normal text-slate-500 dark:text-slate-400">{t(uiLang, 'Read', 'Okunuşu')}: </span>
          {card.pronunciation}
        </p>
      )}
      {note && <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">{note}</p>}
    </>
  );
}

/** Text to pronounce for a card's word in the learning language. */
function spokenWordFor(card: StudyCard): string {
  if (card.spokenText) return card.spokenText;
  const lang = learningLanguageOf(card);
  const promptIsLearning = card.promptLanguage === lang;
  if (lang === 'ja' && card.entryKind === 'radical' && card.hiragana) {
    return card.hiragana.split('/')[0].trim();
  }
  if (lang === 'ja' && card.hiragana && card.entryKind !== 'kanji') {
    return promptIsLearning ? card.promptWord : card.correctTranslation;
  }
  if (promptIsLearning) {
    return card.spanishSide === 'prompt'
      ? formatSpanishWithArticle(card.promptWord, card.spanishArticle, true)
      : card.promptWord;
  }
  return card.spanishSide === 'target'
    ? formatSpanishWithArticle(card.correctTranslation, card.spanishArticle, true)
    : card.correctTranslation;
}

interface StudyArenaProps {
  profile: UserProfile;
  uiLang: UiLanguage;
  allCardsForDirection: StudyCard[];
  sessionQueueInitial: StudyCard[];
  srsMap: Record<string, SrsStateRecord>;
  todayStat?: DailyStat;
  activeDeck?: VocabularyDeck | null;
  activeChallengeId?: string | null;
  levelFilter: CefrLevel | 'ALL';
  onChangeDirection: (dir: StudyDirection) => void;
  onChangeLevel: (lvl: CefrLevel | 'ALL') => void;
  onClearDeck: () => void;
  onSubmitAnswer: (
    card: StudyCard,
    selectedSenseId: string,
    responseMs: number,
    isRetry: boolean,
    answer?: { mode: QuestionMode; nearMiss?: boolean },
  ) => Promise<AnswerSubmissionResult>;
  onCompleteSession: (summary: {
    totalUnique: number;
    firstAttemptCorrect: number;
    totalXp: number;
    durationMs: number;
    deckId?: string | null;
    challengeId?: string | null;
  }) => void;
  onRestartSession: () => void;
  /** Leaves the lesson (phone close button). */
  onExit?: () => void;
}

export function StudyArena({
  profile,
  uiLang,
  allCardsForDirection,
  sessionQueueInitial,
  srsMap,
  todayStat,
  activeDeck,
  activeChallengeId,
  levelFilter,
  onChangeDirection,
  onChangeLevel,
  onClearDeck,
  onSubmitAnswer,
  onCompleteSession,
  onRestartSession,
  onExit,
}: StudyArenaProps) {
  const [queue, setQueue] = useState<StudyCard[]>(sessionQueueInitial);
  const [retrySet, setRetrySet] = useState<Set<string>>(new Set());
  const [selectedOption, setSelectedOption] = useState<MultipleChoiceOption | null>(null);
  const [answerResult, setAnswerResult] = useState<AnswerSubmissionResult | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [infoHeld, setInfoHeld] = useState(false);
  const [infoToggled, setInfoToggled] = useState(false);
  // Phone: lesson settings (direction, audio, level) stay tucked away until asked for
  const [showSettings, setShowSettings] = useState(false);
  const [sessionXp, setSessionXp] = useState(0);
  const [firstAttemptCorrect, setFirstAttemptCorrect] = useState(0);
  const [uniqueAttempted, setUniqueAttempted] = useState<Set<string>>(new Set());
  const [sessionFinished, setSessionFinished] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [autoSpeak, setAutoSpeak] = useState<boolean>(() => loadAutoSpeak());
  const speechOk = isSpeechSupported();
  // Adaptive learning: new-word introductions, typed questions, session log
  const [introduced, setIntroduced] = useState<Set<string>>(new Set());
  const [typedValue, setTypedValue] = useState('');
  const [typedGrade, setTypedGrade] = useState<(TypedGrade & { otherSense?: boolean }) | null>(null);
  const [answerCounts, setAnswerCounts] = useState({ total: 0, correct: 0, wrong: 0 });
  const modeHistoryRef = useRef<QuestionMode[]>([]);
  const typedStatsRef = useRef({ asked: 0, right: 0 });
  const sessionLogRef = useRef<Map<string, SessionWordLog>>(new Map());
  const typedInputRef = useRef<HTMLInputElement>(null);

  const cardStartRef = useRef<number>(Date.now());
  const sessionStartRef = useRef<number>(Date.now());

  useEffect(() => {
    setQueue(sessionQueueInitial);
    setRetrySet(new Set());
    setSelectedOption(null);
    setAnswerResult(null);
    setInfoHeld(false);
    setInfoToggled(false);
    setSessionXp(0);
    setFirstAttemptCorrect(0);
    setUniqueAttempted(new Set());
    setSessionFinished(false);
    setErrorMsg(null);
    setIntroduced(new Set());
    setTypedValue('');
    setTypedGrade(null);
    setAnswerCounts({ total: 0, correct: 0, wrong: 0 });
    modeHistoryRef.current = [];
    typedStatsRef.current = { asked: 0, right: 0 };
    sessionLogRef.current = new Map();
    cardStartRef.current = Date.now();
    sessionStartRef.current = Date.now();
  }, [sessionQueueInitial, profile.preferred_direction, levelFilter, activeDeck?.id]);

  const currentCard = queue[0] ?? null;
  const isCurrentRetry = currentCard ? retrySet.has(currentCard.senseId) : false;
  const currentState = currentCard ? srsMap[`${currentCard.direction}:${currentCard.senseId}`] : undefined;
  // Brand-new words are shown with their meaning first (not in scored friend challenges)
  const needsIntro = Boolean(
    currentCard &&
      !currentState &&
      !activeChallengeId &&
      !isCurrentRetry &&
      !selectedOption &&
      !introduced.has(currentCard.senseId),
  );

  // The direction menu always includes the course being studied (and its reverse), so the
  // button never shows a different language than the one on screen
  const hudDirections = useMemo(() => {
    const current = activeDeck ? activeDeck.direction : profile.preferred_direction;
    if (HUD_DIRECTIONS.includes(current)) return HUD_DIRECTIONS;
    const [a, b] = current.split('-');
    const reverse = `${b}-${a}` as StudyDirection;
    return [current, ...(reverse in DIRECTION_LABELS && reverse !== current ? [reverse] : []), ...HUD_DIRECTIONS];
  }, [activeDeck, profile.preferred_direction]);

  // Mostly multiple choice; words already answered right are sometimes asked as typed recall
  const questionMode: QuestionMode = useMemo(() => {
    if (!currentCard || activeChallengeId) return 'choice';
    return pickQuestionMode(currentCard, currentState, {
      previousModes: modeHistoryRef.current,
      typedAsked: typedStatsRef.current.asked,
      typedRight: typedStatsRef.current.right,
      isRetry: isCurrentRetry,
    });
    // Decide once per question (not again when the answer updates the card's state)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentCard?.senseId, queue.length, isCurrentRetry, activeChallengeId]);

  // Other meanings of the same word (e.g. banco = bank / bench): typing one of those isn't "wrong"
  const siblingAnswers = useMemo(() => {
    if (!currentCard) return [];
    return allCardsForDirection
      // picture cards often share one question ("Who is this?"); those are different cards, not other meanings
      .filter((c) => !currentCard.imageRef && c.promptWord === currentCard.promptWord && c.senseId !== currentCard.senseId)
      .map((c) => c.correctTranslation);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentCard?.senseId, allCardsForDirection]);

  const promptSpokenText = currentCard
    ? currentCard.spanishSide === 'prompt'
      ? formatSpanishWithArticle(currentCard.promptWord, currentCard.spanishArticle, true)
      : currentCard.promptWord
    : '';

  const speakPrompt = useCallback(() => {
    if (!currentCard) return;
    // Letters say an example word, pinyin says its characters: always in the language being learned
    if (currentCard.spokenText && currentCard.promptLanguage === learningLanguageOf(currentCard)) {
      speak(currentCard.spokenText, currentCard.promptLanguage);
    } else speak(promptSpokenText, currentCard.promptLanguage);
  }, [currentCard, promptSpokenText]);

  const speakLearningWord = useCallback(() => {
    if (!currentCard) return;
    speak(spokenWordFor(currentCard), learningLanguageOf(currentCard));
  }, [currentCard]);

  // Auto-pronounce new prompts (only when the prompt itself is in the language being learned,
  // so audio never gives away the answer).
  useEffect(() => {
    if (!autoSpeak || !currentCard || sessionFinished) return;
    if (currentCard.promptLanguage !== learningLanguageOf(currentCard)) return;
    const id = window.setTimeout(speakPrompt, 250);
    return () => window.clearTimeout(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentCard?.senseId, queue.length, autoSpeak, sessionFinished]);

  // After answering a card whose prompt was in the learner's own language, say the answer aloud.
  useEffect(() => {
    if (!autoSpeak || !currentCard || !selectedOption) return;
    if (currentCard.promptLanguage === learningLanguageOf(currentCard)) return;
    speakLearningWord();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedOption]);

  const options = useMemo(() => {
    if (!currentCard) return [];
    return buildMultipleChoiceOptions(currentCard, allCardsForDirection);
    // Recompute only when the current card index/id or retry turn changes
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentCard?.senseId, queue.length, allCardsForDirection]);

  function logAnswer(
    card: StudyCard,
    res: AnswerSubmissionResult,
    mode: QuestionMode,
    stateBefore: SrsStateRecord | undefined,
  ) {
    modeHistoryRef.current = [...modeHistoryRef.current, mode].slice(-4);
    setAnswerCounts((c) => ({
      total: c.total + 1,
      correct: c.correct + (res.isCorrect ? 1 : 0),
      wrong: c.wrong + (res.isCorrect ? 0 : 1),
    }));
    const typable = cardTypable(card);
    const prev = sessionLogRef.current.get(card.senseId);
    sessionLogRef.current.set(card.senseId, {
      card,
      isNew: prev ? prev.isNew : !stateBefore,
      stageBefore: prev ? prev.stageBefore : masteryStage(stateBefore, typable),
      stageAfter: masteryStage(res.nextSrs, typable),
      wrong: (prev?.wrong ?? false) || !res.isCorrect,
    });
  }

  const handleSelectOption = useCallback(
    async (opt: MultipleChoiceOption) => {
      if (!currentCard || selectedOption || isSubmitting) return;
      setIsSubmitting(true);
      setErrorMsg(null);
      const responseMs = Math.max(150, Date.now() - cardStartRef.current);

      try {
        const res = await onSubmitAnswer(currentCard, opt.senseId, responseMs, isCurrentRetry, { mode: 'choice' });
        setSelectedOption(opt);
        setAnswerResult(res);
        setSessionXp((prev) => prev + res.xpAwarded);
        logAnswer(currentCard, res, 'choice', currentState);
        playSfx(res.isCorrect ? 'good' : 'bad');

        if (!isCurrentRetry) {
          setUniqueAttempted((prev) => new Set(prev).add(currentCard.senseId));
          if (res.isCorrect) {
            setFirstAttemptCorrect((prev) => prev + 1);
          }
        }
      } catch (err) {
        setErrorMsg(
          err instanceof Error
            ? err.message
            : t(uiLang, "Couldn't save that answer. Try again.", 'Bu cevap kaydedilemedi. Tekrar dene.'),
        );
      } finally {
        setIsSubmitting(false);
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [currentCard, selectedOption, isSubmitting, onSubmitAnswer, isCurrentRetry, uiLang, currentState],
  );

  const handleSubmitTyped = useCallback(
    async (giveUp = false) => {
      if (!currentCard || selectedOption || isSubmitting) return;
      const raw = giveUp ? '' : typedValue;
      if (!giveUp && !raw.trim()) return;
      setIsSubmitting(true);
      setErrorMsg(null);
      const responseMs = Math.max(150, Date.now() - cardStartRef.current);

      // Readings ("restoran", "shi") are compared loosely; single letters only forgive missing accents
      let grade: TypedGrade & { otherSense?: boolean } = isReadingKind(currentCard.entryKind)
        ? gradeReadingAnswer(
            raw,
            currentCard.correctTranslation,
            currentCard.entryKind === 'letter' ? null : learningLanguageOf(currentCard),
            currentCard.altAnswers,
          )
        : gradeTypedAnswer(raw, currentCard.correctTranslation, {
            otherAnswers: options.filter((o) => !o.isCorrect).map((o) => o.translationText),
            extraAccepted: currentCard.altAnswers,
          });
      if (grade.verdict === 'wrong' && raw.trim() && !isReadingKind(currentCard.entryKind)) {
        for (const sib of siblingAnswers) {
          if (gradeTypedAnswer(raw, sib).verdict !== 'wrong') {
            grade = { verdict: 'near', expected: grade.expected, otherSense: true };
            break;
          }
        }
      }
      const ok = grade.verdict !== 'wrong';
      const chosenId = ok ? currentCard.senseId : TYPED_WRONG_ID;

      try {
        const res = await onSubmitAnswer(currentCard, chosenId, responseMs, isCurrentRetry, {
          mode: 'typed',
          nearMiss: grade.verdict === 'near',
        });
        typedStatsRef.current = {
          asked: typedStatsRef.current.asked + 1,
          right: typedStatsRef.current.right + (ok ? 1 : 0),
        };
        setTypedGrade(grade);
        setSelectedOption({
          senseId: chosenId,
          label: '',
          translationText: raw,
          promptWord: '',
          spanishArticle: null,
          spanishSide: null,
          isCorrect: ok,
        });
        setAnswerResult(res);
        setSessionXp((prev) => prev + res.xpAwarded);
        logAnswer(currentCard, res, 'typed', currentState);
        playSfx(res.isCorrect ? 'good' : 'bad');
        typedInputRef.current?.blur();
        if (!isCurrentRetry) {
          setUniqueAttempted((prev) => new Set(prev).add(currentCard.senseId));
          if (res.isCorrect) setFirstAttemptCorrect((prev) => prev + 1);
        }
      } catch (err) {
        setErrorMsg(
          err instanceof Error
            ? err.message
            : t(uiLang, "Couldn't save that answer. Try again.", 'Bu cevap kaydedilemedi. Tekrar dene.'),
        );
      } finally {
        setIsSubmitting(false);
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [currentCard, selectedOption, isSubmitting, typedValue, options, siblingAnswers, onSubmitAnswer, isCurrentRetry, uiLang, currentState],
  );

  /** "Got it" on a new word: it is quizzed after a couple of other cards. */
  const handleIntroDone = useCallback(() => {
    if (!currentCard) return;
    setIntroduced((prev) => new Set(prev).add(currentCard.senseId));
    setQueue((q) => {
      if (q.length <= 1) return q;
      const [first, ...rest] = q;
      const at = Math.min(2, rest.length);
      return [...rest.slice(0, at), first, ...rest.slice(at)];
    });
    cardStartRef.current = Date.now();
  }, [currentCard]);

  // Put the cursor in the answer box for typed questions
  useEffect(() => {
    if (questionMode === 'typed' && !selectedOption && !needsIntro) {
      const id = window.setTimeout(() => typedInputRef.current?.focus(), 60);
      return () => window.clearTimeout(id);
    }
  }, [questionMode, selectedOption, needsIntro, currentCard?.senseId, queue.length]);

  const handleContinue = useCallback(() => {
    if (!currentCard || !selectedOption || !answerResult) return;

    const rest = queue.slice(1);
    let nextQueue = rest;

    if (!answerResult.isCorrect && !isCurrentRetry) {
      // Missed words return once, after 3 other questions. A second miss is left to the
      // scheduler (it comes back in a later session), so a session can never loop forever.
      nextQueue = requeueMissedCard(rest, currentCard, 3);
      setRetrySet((prev) => new Set(prev).add(currentCard.senseId));
    } else if (isCurrentRetry) {
      setRetrySet((prev) => {
        const copy = new Set(prev);
        copy.delete(currentCard.senseId);
        return copy;
      });
    }

    setSelectedOption(null);
    setAnswerResult(null);
    setTypedValue('');
    setTypedGrade(null);
    setInfoHeld(false);
    setInfoToggled(false);
    cardStartRef.current = Date.now();

    if (nextQueue.length === 0) {
      setSessionFinished(true);
      playSfx('done');
      onCompleteSession({
        totalUnique: Math.max(1, uniqueAttempted.size),
        firstAttemptCorrect,
        totalXp: sessionXp,
        durationMs: Date.now() - sessionStartRef.current,
        deckId: activeDeck?.id ?? null,
        challengeId: activeChallengeId ?? null,
      });
    } else {
      setQueue(nextQueue);
    }
  }, [
    currentCard,
    selectedOption,
    answerResult,
    queue,
    isCurrentRetry,
    onCompleteSession,
    uniqueAttempted.size,
    firstAttemptCorrect,
    sessionXp,
    activeDeck?.id,
    activeChallengeId,
  ]);

  // Keyboard shortcuts: 1-4 or A-D to answer, Enter/Space to continue, I to toggle info
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLTextAreaElement ||
        e.target instanceof HTMLSelectElement ||
        (e.target instanceof HTMLElement && Boolean(e.target.closest('[data-hud-dropdown="true"]')))
      ) {
        return;
      }

      if (e.key.toLowerCase() === 'i') {
        e.preventDefault();
        setInfoToggled((prev) => !prev);
        return;
      }

      if (e.key.toLowerCase() === 'p') {
        e.preventDefault();
        if (selectedOption) speakLearningWord();
        else speakPrompt();
        return;
      }

      if (selectedOption) {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          handleContinue();
        }
        return;
      }

      if (needsIntro) {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          handleIntroDone();
        }
        return;
      }

      if (questionMode === 'typed') return;

      const keyMap: Record<string, number> = {
        '1': 0,
        a: 0,
        '2': 1,
        b: 1,
        '3': 2,
        c: 2,
        '4': 3,
        d: 3,
      };
      const idx = keyMap[e.key.toLowerCase()];
      if (idx !== undefined && options[idx]) {
        e.preventDefault();
        void handleSelectOption(options[idx]);
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [selectedOption, options, handleContinue, handleSelectOption, speakPrompt, speakLearningWord, needsIntro, handleIntroDone, questionMode]);

  const cardImage = useImage(currentCard?.imageRef);
  const dailyThreshold = getStreakRequirement(profile.daily_goal);
  const uniqueToday = todayStat?.unique_words_studied ?? 0;
  const dailyPct = Math.min(100, Math.round((uniqueToday / dailyThreshold) * 100));
  const showInfoPanel = infoHeld || infoToggled || Boolean(selectedOption);

  const totalUniqueSession = Math.max(sessionQueueInitial.length, uniqueAttempted.size);
  const completedCount = Math.max(0, totalUniqueSession - queue.length);

  // Result + Continue. On phones it is portalled to <body> and pinned to the bottom of the
  // screen (glass cards create their own containing block, so position: fixed can't live inside them).
  const renderResultBar = (pinned: boolean) => {
    if (!answerResult) return null;
    const tone = answerResult.isCorrect
      ? 'border-emerald-300 bg-emerald-50 dark:border-emerald-800 dark:bg-emerald-950'
      : 'border-rose-300 bg-rose-50 dark:border-rose-800 dark:bg-rose-950';
    return (
      <div
        className={
          pinned
            ? `fixed inset-x-0 bottom-0 z-50 flex items-center justify-between gap-3 border-t-2 px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] ${tone}`
            : 'flex items-center justify-between gap-3'
        }
      >
                  <div className="flex items-center gap-2.5">
                    {answerResult.isCorrect ? (
                      <CheckCircle2 className="h-5 w-5 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
                    ) : (
                      <XCircle className="h-5 w-5 text-rose-600 dark:text-rose-400" aria-hidden="true" />
                    )}
                    <div>
                      <div className="text-sm font-bold text-slate-900 dark:text-slate-100">
                        {typedGrade?.otherSense
                          ? t(uiLang, `That's another meaning — here: ${typedGrade.expected}`, `Bu başka bir anlamı — burada: ${typedGrade.expected}`)
                          : typedGrade?.verdict === 'near'
                            ? t(uiLang, `Almost — it's spelled “${typedGrade.expected}”`, `Neredeyse — doğrusu “${typedGrade.expected}”`)
                            : answerResult.isCorrect
                              ? t(uiLang, 'Correct', 'Doğru')
                              : t(uiLang, "Not quite — it'll come back soon", 'Yanlış — Kısa süre sonra tekrar sorulacak')}
                      </div>
                      <div className="text-xs text-slate-600 dark:text-slate-400 tabular-nums">
                        {t(uiLang, 'Next review', 'Sonraki tekrar')}:{' '}
                        {formatIntervalLabel(answerResult.nextSrs.due, uiLang)}
                        {answerResult.xpAwarded > 0 && (
                          <>
                            <span className="mx-1.5" aria-hidden="true">·</span>
                            <span className="font-semibold text-emerald-700 dark:text-emerald-400">
                              +{answerResult.xpAwarded} XP
                            </span>
                          </>
                        )}
                      </div>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={handleContinue}
                    className="va-btn-primary inline-flex items-center justify-center gap-2 px-6 py-3 text-sm font-extrabold uppercase tracking-wide whitespace-nowrap shrink-0 cursor-pointer lg:px-5 lg:py-2.5 lg:normal-case lg:tracking-normal"
                  >
                    {t(uiLang, 'Continue', 'Devam Et')}
                    <ArrowRight className="h-4 w-4" aria-hidden="true" />
                  </button>
                      </div>
    );
  };

  const sessionPct = Math.min(100, Math.round((completedCount / Math.max(1, totalUniqueSession)) * 100));

  // End-of-session summary (computed once, from what actually happened)
  const summary = useMemo(() => {
    if (!sessionFinished) return null;
    const logs = Array.from(sessionLogRef.current.values());
    const introducedCount = logs.filter((l) => l.isNew).length;
    const weakWords = logs.filter((l) => l.wrong).map((l) => l.card);
    const promoted = logs.filter(
      (l) => stageRank(l.stageAfter) > stageRank(l.stageBefore) && stageRank(l.stageAfter) >= stageRank('developing'),
    ).length;
    const newlySecured = logs.filter((l) => isSecure(l.stageAfter) && !isSecure(l.stageBefore)).length;
    const direction = logs[0]?.card.direction;

    let scope: {
      name: string;
      total: number;
      secure: number;
      pct: number;
      setLabel: string | null;
      setPct: number;
      isLevel: boolean;
    } | null = null;

    if (direction) {
      let scopeCards: StudyCard[];
      let name: string;
      let isLevel = true;
      if (activeDeck) {
        const ids = new Set(activeDeck.sense_ids);
        scopeCards = allCardsForDirection.filter((c) => ids.has(c.senseId));
        name = activeDeck.title;
        isLevel = false;
      } else {
        const tally = new Map<string, number>();
        for (const l of logs) tally.set(levelOf(l.card), (tally.get(levelOf(l.card)) ?? 0) + 1);
        name = Array.from(tally.entries()).sort((a, b) => b[1] - a[1])[0][0];
        scopeCards = allCardsForDirection.filter((c) => levelOf(c) === name);
      }
      if (scopeCards.length) {
        const byId = new Map(scopeCards.map((c) => [c.senseId, c]));
        const progress = computeProgress(buildCurriculum(scopeCards), byId, srsMap, direction);
        const total = progress.reduce((n, p) => n + p.counts.total, 0);
        const secure = progress.reduce((n, p) => n + p.counts.secure, 0);
        const cur = progress.find((p) => p.currentSet)?.currentSet ?? null;
        scope = {
          name,
          total,
          secure,
          pct: total ? (secure / total) * 100 : 0,
          setLabel: cur ? formatSetLabel(cur.set, uiLang) : null,
          setPct: cur
            ? Math.round(
                ((cur.counts.developing + cur.counts.familiar + cur.counts.secure) / Math.max(1, cur.counts.total)) * 100,
              )
            : 100,
          isLevel,
        };
      }
    }

    return {
      introducedCount,
      reviewedCount: logs.length - introducedCount,
      weakWords,
      promoted,
      newlySecured,
      scope,
      minutes: Math.max(1, Math.round((Date.now() - sessionStartRef.current) / 60000)),
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sessionFinished]);

  return (
    <div className={`mx-auto max-w-5xl space-y-4 lg:space-y-6 ${selectedOption ? 'pb-28 lg:pb-0' : ''}`}>
      {/* Lesson bar: close · progress · settings, like a Duolingo lesson (phones and desktop) */}
      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={onExit}
          aria-label={t(uiLang, 'Close lesson', 'Dersi kapat')}
          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-slate-500 hover:bg-slate-200/60 dark:hover:bg-slate-800 cursor-pointer"
        >
          <X className="h-6 w-6" strokeWidth={2.75} aria-hidden="true" />
        </button>
        <div className="h-4 flex-1 overflow-hidden rounded-full bg-slate-200 dark:bg-slate-700">
          <div
            className="va-accent-bg h-full rounded-full shadow-[inset_0_-4px_0_rgba(0,0,0,0.12)] transition-[width] duration-300"
            style={{ width: `${Math.max(sessionPct, 3)}%` }}
          />
        </div>
        <span className="shrink-0 text-sm font-extrabold text-slate-500 tabular-nums">
          {Math.min(completedCount + 1, Math.max(1, totalUniqueSession))}/{totalUniqueSession}
        </span>
        <button
          type="button"
          onClick={() => setShowSettings((v) => !v)}
          aria-expanded={showSettings}
          aria-label={t(uiLang, 'Lesson settings', 'Ders ayarları')}
          className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full cursor-pointer ${
            showSettings ? 'va-accent-text bg-slate-200/70 dark:bg-slate-800' : 'text-slate-500'
          }`}
        >
          <SlidersHorizontal className="h-5 w-5" strokeWidth={2.5} aria-hidden="true" />
        </button>
      </div>

      {/* Study Configuration & Daily Goal Bar */}
      <section className={`va-card p-4 ${showSettings ? '' : 'hidden'}`}>
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-wrap items-center gap-2">
            <HudDropdown<StudyDirection>
              ariaLabel={t(uiLang, 'Language Direction', 'Dil Yönü')}
              triggerPrefix={t(uiLang, 'Direction', 'Yön')}
              value={activeDeck ? activeDeck.direction : profile.preferred_direction}
              options={hudDirections.map<HudDropdownOption<StudyDirection>>((dir) => ({
                value: dir,
                label: DIRECTION_LABELS[dir].short,
                subtitle: loc(DIRECTION_LABELS[dir][uiLang]),
              }))}
              onSelect={(dir) => onChangeDirection(dir)}
              minMenuWidthClass="min-w-[196px]"
            />

            {speechOk && (
              <button
                type="button"
                onClick={() => {
                  setAutoSpeak((prev) => {
                    saveAutoSpeak(!prev);
                    return !prev;
                  });
                }}
                aria-pressed={autoSpeak}
                title={t(uiLang, 'Auto-pronounce words (P to play)', 'Kelimeleri otomatik seslendir (P ile çal)')}
                className={`va-radius-sm inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold whitespace-nowrap cursor-pointer ${
                  autoSpeak ? 'va-btn-primary' : 'va-btn-secondary'
                }`}
              >
                {autoSpeak ? (
                  <Volume2 className="h-3.5 w-3.5" aria-hidden="true" />
                ) : (
                  <VolumeX className="h-3.5 w-3.5" aria-hidden="true" />
                )}
                {t(uiLang, 'Audio', 'Ses')}
              </button>
            )}

            {!activeDeck && !profile.preferred_direction.includes('ja') && !profile.preferred_direction.split('-').some(isScriptLanguage) && (
              <HudDropdown<CefrLevel | 'ALL'>
                ariaLabel={t(uiLang, 'Level Filter', 'Seviye Filtresi')}
                triggerPrefix={t(uiLang, 'Level', 'Düzey')}
                value={levelFilter}
                options={ALL_LEVELS.map<HudDropdownOption<CefrLevel | 'ALL'>>((lvl) => ({
                  value: lvl,
                  label: lvl === 'ALL' ? t(uiLang, 'All', 'Tümü') : lvl,
                }))}
                onSelect={(lvl) => onChangeLevel(lvl)}
                minMenuWidthClass="min-w-[136px]"
              />
            )}
          </div>

          <div className="flex items-center gap-4 text-xs text-slate-600 dark:text-slate-400">
            <div className="flex items-center gap-1.5 font-semibold text-amber-600 dark:text-amber-400 tabular-nums">
              <Flame className="h-4 w-4" aria-hidden="true" />
              <span>
                {profile.streak_count} {t(uiLang, 'day streak', 'gün seri')}
              </span>
            </div>
            <span aria-hidden="true">·</span>
            <div className="flex items-center gap-2 tabular-nums">
              <span>
                {t(uiLang, 'Daily goal', 'Günlük hedef')}:{' '}
                <strong className="text-slate-900 dark:text-slate-100">
                  {uniqueToday}/{dailyThreshold}
                </strong>
                {profile.daily_goal === 0
                  ? ` (${t(uiLang, 'Unlimited · 10 for streak', 'Sınırsız · seri için 10')})`
                  : ''}
              </span>
              <div className="h-2 w-20 overflow-hidden rounded-full bg-slate-200/80 dark:bg-slate-800">
                <div
                  className="va-accent-bg h-full transition-transform duration-200"
                  style={{ width: `${dailyPct}%` }}
                />
              </div>
            </div>
          </div>
        </div>

        {activeDeck && (
          <div className="mt-3 flex items-center justify-between border-t border-slate-200 pt-3 text-xs dark:border-slate-800">
            <div className="text-slate-600 dark:text-slate-300">
              <span className="font-semibold text-slate-900 dark:text-slate-100">
                {activeDeck.title}
              </span>
              <span className="mx-2" aria-hidden="true">·</span>
              <span>{loc(DIRECTION_LABELS[activeDeck.direction][uiLang])}</span>
              {activeChallengeId && (
                <>
                  <span className="mx-2" aria-hidden="true">·</span>
                  <span className="font-semibold text-emerald-700 dark:text-emerald-400">
                    {t(uiLang, 'Friend challenge on', 'Arkadaş Deste Düellosu Aktif')}
                  </span>
                </>
              )}
            </div>
            <button
              type="button"
              onClick={onClearDeck}
              className="font-medium text-slate-600 underline-offset-2 hover:text-slate-900 hover:underline dark:text-slate-400 dark:hover:text-slate-100 cursor-pointer"
            >
              {t(uiLang, 'Exit deck', 'Desteden çık')}
            </button>
          </div>
        )}
      </section>

      {/* Main Study Viewport */}
      {sessionFinished ? (
        <section className="va-card p-8 text-center">
          <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-full bg-emerald-50 text-emerald-600 dark:bg-emerald-950/60 dark:text-emerald-400">
            <Trophy className="h-7 w-7" aria-hidden="true" />
          </div>
          <h2 className="text-2xl font-bold text-slate-900 dark:text-slate-100 text-balance">
            {t(uiLang, 'Lesson done!', 'Oturum Tamamlandı')}
          </h2>
          {summary && (
            <>
              <div className="mx-auto mt-6 grid max-w-xl grid-cols-3 gap-4 border-y border-slate-200 py-5 sm:grid-cols-6 dark:border-slate-800">
                {[
                  { v: summary.introducedCount, en: 'New words', tr: 'Yeni kelime' },
                  { v: summary.reviewedCount, en: 'Reviewed', tr: 'Tekrar' },
                  { v: answerCounts.correct, en: 'Correct', tr: 'Doğru' },
                  { v: summary.weakWords.length, en: 'Need practice', tr: 'Çalışılacak' },
                  { v: summary.promoted, en: 'Moved up', tr: 'Seviye atladı' },
                  { v: `+${sessionXp}`, en: 'XP', tr: 'XP', accent: true },
                ].map((stat) => (
                  <div key={stat.en}>
                    <div
                      className={`text-2xl font-bold tabular-nums ${
                        stat.accent ? 'text-amber-600 dark:text-amber-400' : 'text-slate-900 dark:text-slate-100'
                      }`}
                    >
                      {stat.v}
                    </div>
                    <div className="text-xs text-slate-500 dark:text-slate-400">{t(uiLang, stat.en, stat.tr)}</div>
                  </div>
                ))}
              </div>

              <p className="mt-3 text-xs text-slate-500 tabular-nums dark:text-slate-400">
                {t(
                  uiLang,
                  `${answerCounts.total} questions · ${answerCounts.wrong} missed · ${summary.minutes} min`,
                  `${answerCounts.total} soru · ${answerCounts.wrong} yanlış · ${summary.minutes} dk`,
                )}
              </p>

              {summary.scope && (
                <div className="va-inset mx-auto mt-5 max-w-xl p-4 text-left">
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-slate-100">
                      <TrendingUp className="h-4 w-4 va-accent-text" aria-hidden="true" />
                      {summary.scope.isLevel
                        ? t(uiLang, `${summary.scope.name} vocabulary`, `${summary.scope.name} kelimeleri`)
                        : summary.scope.name}
                    </div>
                    <div className="text-sm font-extrabold tabular-nums text-slate-700 dark:text-slate-200">
                      {summary.scope.pct.toFixed(1)}%
                    </div>
                  </div>
                  <div className="mt-2 h-3 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-700">
                    <div
                      className="va-accent-bg h-full rounded-full transition-[width] duration-1000 ease-out"
                      style={{ width: `${Math.max(1, summary.scope.pct)}%` }}
                    />
                  </div>
                  <div className="mt-1.5 flex flex-wrap justify-between gap-2 text-xs text-slate-600 tabular-nums dark:text-slate-400">
                    <span>
                      {t(
                        uiLang,
                        `${summary.scope.secure} / ${summary.scope.total} securely learned`,
                        `${summary.scope.secure} / ${summary.scope.total} kalıcı öğrenildi`,
                      )}
                    </span>
                    {summary.newlySecured > 0 && (
                      <span className="font-semibold text-emerald-700 dark:text-emerald-400">
                        {t(uiLang, `+${summary.newlySecured} newly secured`, `+${summary.newlySecured} yeni kalıcı`)}
                      </span>
                    )}
                  </div>

                  {summary.scope.setLabel && (
                    <div className="mt-3 border-t border-slate-200 pt-3 dark:border-slate-700">
                      <div className="flex items-center justify-between text-xs font-semibold text-slate-600 dark:text-slate-300">
                        <span>{summary.scope.setLabel}</span>
                        <span className="tabular-nums">{summary.scope.setPct}%</span>
                      </div>
                      <div className="mt-1 h-2 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-700">
                        <div
                          className="h-full rounded-full bg-emerald-500 transition-[width] duration-1000 ease-out"
                          style={{ width: `${Math.max(2, summary.scope.setPct)}%` }}
                        />
                      </div>
                      <div className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                        {t(uiLang, 'Next set opens at 80%', 'Sonraki set %80’de açılır')}
                      </div>
                    </div>
                  )}

                  <div className="mt-3 flex items-center gap-2 text-xs font-semibold text-slate-700 dark:text-slate-200">
                    <Target className="h-4 w-4 text-amber-500" aria-hidden="true" />
                    {t(
                      uiLang,
                      `Next milestone: ${nextMilestonePct(summary.scope.pct)}% of ${summary.scope.name}`,
                      `Sonraki hedef: ${summary.scope.name} için %${nextMilestonePct(summary.scope.pct)}`,
                    )}
                  </div>
                  {summary.scope.isLevel && (
                    <p className="mt-2 text-[11px] text-slate-500 dark:text-slate-400">
                      {t(
                        uiLang,
                        'Progress through this word list — not an official CEFR result.',
                        'Bu kelime listesindeki ilerleme — resmi bir CEFR sonucu değildir.',
                      )}
                    </p>
                  )}
                </div>
              )}

              {summary.weakWords.length > 0 && (
                <div className="mx-auto mt-4 max-w-xl text-left">
                  <div className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                    {t(uiLang, 'You’ll see this again soon', 'Yakında tekrar sorulacak')}
                  </div>
                  <div className="mt-1.5 flex flex-wrap gap-1.5">
                    {summary.weakWords.slice(0, 10).map((c) => (
                      <span
                        key={c.senseId}
                        className="rounded-full bg-rose-50 px-2.5 py-1 text-xs font-semibold text-rose-800 dark:bg-rose-950/50 dark:text-rose-200"
                      >
                        {c.promptWord} = {c.correctTranslation}
                      </span>
                    ))}
                  </div>
                </div>
              )}
            </>
          )}

          <div className="mt-6 flex justify-center gap-3">
            <button
              type="button"
              onClick={onRestartSession}
              className="va-btn-primary inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold cursor-pointer"
            >
              <RotateCcw className="h-4 w-4" aria-hidden="true" />
              {t(uiLang, 'Do another lesson', 'Yeni Oturum Başlat')}
            </button>
          </div>
        </section>
      ) : !currentCard ? (
        <section className="va-card p-8 text-center">
          <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100">
            {t(uiLang, 'No words match this filter', 'Bu filtreye uygun kelime kartı bulunamadı')}
          </h2>
          <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">
            {t(
              uiLang,
              'Try selecting "All" levels or import additional vocabulary in the Admin workspace.',
              '"Tümü" düzeyini seçin veya Yönetim ekranından ek kelime verisi içe aktarın.',
            )}
          </p>
          <button
            type="button"
            onClick={() => onChangeLevel('ALL')}
            className="va-btn-primary mt-4 px-4 py-2 text-sm font-semibold cursor-pointer"
          >
            {t(uiLang, 'Show All Levels', 'Tüm Düzeyleri Göster')}
          </button>
        </section>
      ) : (
        <div className="grid gap-6 lg:grid-cols-12">
          {/* Primary Flashcard Stage */}
          <section className="va-card lg:col-span-8 p-4 sm:p-8">
            {/* Progress & Metadata Kicker */}
            <div className="hidden items-center justify-between gap-4 lg:flex">
              <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                <span>{DIRECTION_LABELS[currentCard.direction].short}</span>
                <span aria-hidden="true">·</span>
                <span className="font-semibold text-slate-700 dark:text-slate-200">
                  {currentCard.entryKind === 'radical' ? t(uiLang, 'Kanji building block', 'Kanji parçası') : currentCard.levelLabel}
                </span>
                {isCurrentRetry && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="font-semibold text-amber-600 dark:text-amber-400">
                      {t(uiLang, 'Practice again (no XP)', 'Oturum tekrarı (0 XP)')}
                    </span>
                  </>
                )}
                {currentState && !isCurrentRetry && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span>{loc(STAGE_LABELS[masteryStage(currentState, cardTypable(currentCard))][uiLang])}</span>
                  </>
                )}
              </div>
              <div className="text-sm font-extrabold text-slate-500 dark:text-slate-400 tabular-nums">
                {Math.min(completedCount + 1, totalUniqueSession)} / {totalUniqueSession}
              </div>
            </div>

            <div className="mt-3 hidden h-4 w-full overflow-hidden rounded-full bg-slate-200 lg:block dark:bg-slate-700">
              <div
                className="va-accent-bg h-full rounded-full shadow-[inset_0_-4px_0_rgba(0,0,0,0.12)] transition-[width] duration-300"
                style={{
                  width: `${Math.min(100, Math.round((completedCount / Math.max(1, totalUniqueSession)) * 100))}%`,
                }}
              />
            </div>

            {/* Prompt Word + Hold-to-Reveal Trigger */}
            <div className="my-3 flex flex-col items-center text-center sm:my-8">
              {cardImage && (
                <figure className="mb-3 flex flex-col items-center">
                  <img
                    src={cardImage}
                    alt=""
                    onError={(e) => {
                      e.currentTarget.style.display = 'none';
                    }}
                    className="max-h-52 w-auto max-w-full rounded-xl bg-white object-contain sm:max-h-72"
                  />
                  {cardImage.includes('/servier/') && (
                    <figcaption className="mt-1 text-[10px] opacity-60">
                      <a href="https://smart.servier.com" target="_blank" rel="noreferrer" className="underline-offset-2 hover:underline">
                        Servier Medical Art
                      </a>{' '}
                      · CC BY 4.0
                    </figcaption>
                  )}
                </figure>
              )}
              <button
                type="button"
                onPointerDown={() => setInfoHeld(true)}
                onPointerUp={() => setInfoHeld(false)}
                onPointerLeave={() => setInfoHeld(false)}
                onPointerCancel={() => setInfoHeld(false)}
                onClick={() => setInfoToggled((prev) => !prev)}
                aria-expanded={showInfoPanel}
                aria-label={t(
                  uiLang,
                  'Press and hold or click to inspect word grammar and example context',
                  'Kelime bilgisini ve örnek cümleyi görmek için basılı tutun veya tıklayın',
                )}
                className="group select-none rounded-xl px-6 py-4 transition-colors hover:bg-slate-50/70 focus-visible:outline-2 focus-visible:outline-[var(--va-accent)] dark:hover:bg-slate-800/60 cursor-pointer"
              >
                {/* Japanese words: the reading sits above the word, like furigana */}
                {currentCard.promptLanguage === 'ja' &&
                  (currentCard.entryKind ?? 'vocab') === 'vocab' &&
                  currentCard.hiragana &&
                  currentCard.hiragana !== currentCard.promptWord && (
                    <span className="mb-1 block text-base font-bold text-slate-500 sm:text-lg dark:text-slate-400">
                      {currentCard.hiragana}
                    </span>
                  )}
                <span
                  lang={currentCard.promptLanguage}
                  className={`block font-display font-black tracking-tight text-slate-900 [overflow-wrap:anywhere] dark:text-slate-50 ${
                    currentCard.entryKind === 'letter' && currentCard.promptWord.length <= 5
                      ? 'text-6xl leading-tight sm:text-7xl'
                      : currentCard.promptWord.length > 14
                        ? 'text-3xl sm:text-4xl'
                        : 'text-4xl sm:text-5xl'
                  }`}
                >
                  {currentCard.spanishSide === 'prompt'
                    ? formatSpanishWithArticle(
                        currentCard.promptWord,
                        currentCard.spanishArticle,
                        true,
                      )
                    : currentCard.promptWord}
                </span>
                <span className="mt-2 inline-flex items-center gap-1.5 text-slate-400 group-hover:text-slate-600 sm:mt-3 dark:group-hover:text-slate-200">
                  <Eye className="h-4 w-4" aria-hidden="true" />
                  <kbd className="hidden rounded border border-current px-1 text-[10px] font-bold leading-4 sm:inline">I</kbd>
                </span>
              </button>
              {speechOk && (
                <button
                  type="button"
                  onClick={speakPrompt}
                  aria-label={t(uiLang, 'Play pronunciation', 'Telaffuzu dinle')}
                  title={t(uiLang, 'Play pronunciation (P)', 'Telaffuzu dinle (P)')}
                  className="va-btn-secondary mt-2 inline-flex h-11 w-11 items-center justify-center rounded-full cursor-pointer"
                >
                  <Volume2 className="h-5 w-5" aria-hidden="true" />
                </button>
              )}
            </div>

            {needsIntro ? (
              /* New word: meaning first, quiz a little later */
              <div className="va-inset mx-auto max-w-xl p-5 text-center">
                <div className="mb-2 inline-flex items-center gap-1.5 rounded-full bg-amber-100 px-3 py-1 text-xs font-extrabold uppercase tracking-wide text-amber-800 dark:bg-amber-950/60 dark:text-amber-300">
                  <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                  {currentCard.entryKind === 'letter' ? t(uiLang, 'New letter', 'Yeni harf') : t(uiLang, 'New word', 'Yeni kelime')}
                </div>
                <div className="text-2xl font-black text-slate-900 sm:text-3xl dark:text-slate-50">
                  {currentCard.spanishSide === 'target'
                    ? formatSpanishWithArticle(currentCard.correctTranslation, currentCard.spanishArticle, true)
                    : currentCard.correctTranslation}
                </div>
                {readingFacts(currentCard, uiLang)}
                {currentCard.exampleSentence && (
                  <p className="mt-3 text-sm text-slate-600 dark:text-slate-300">
                    <span lang={learningLanguageOf(currentCard)}>{currentCard.exampleSentence}</span>
                    {currentCard.exampleTranslation && (
                      <span className="mt-1 block text-slate-500 dark:text-slate-400">{currentCard.exampleTranslation}</span>
                    )}
                  </p>
                )}
                <button
                  type="button"
                  onClick={handleIntroDone}
                  className="va-btn-primary mt-5 inline-flex items-center justify-center gap-2 px-6 py-3 text-sm font-extrabold uppercase tracking-wide cursor-pointer"
                >
                  {t(uiLang, 'Got it', 'Anladım')}
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
            ) : questionMode === 'typed' ? (
              /* Typed recall */
              <form
                className="mx-auto max-w-xl"
                onSubmit={(e) => {
                  e.preventDefault();
                  void handleSubmitTyped();
                }}
              >
                <label htmlFor="osmo-typed-answer" className="mb-2 flex items-center justify-center gap-1.5 text-xs font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                  <Keyboard className="h-4 w-4" aria-hidden="true" />
                  {currentCard.entryKind === 'letter'
                    ? t(uiLang, 'Type the sound', 'Sesini yaz')
                    : currentCard.entryKind === 'reading'
                      ? t(uiLang, 'Type how you read it', 'Nasıl okunduğunu yaz')
                      : t(uiLang, 'Type the answer', 'Cevabı yaz')}
                </label>
                <input
                  id="osmo-typed-answer"
                  ref={typedInputRef}
                  value={typedValue}
                  onChange={(e) => setTypedValue(e.target.value)}
                  disabled={Boolean(selectedOption) || isSubmitting}
                  autoComplete="off"
                  autoCorrect="off"
                  autoCapitalize="off"
                  spellCheck={false}
                  lang={currentCard.targetLanguage}
                  className={`va-subcard w-full border-2 border-b-4 px-4 py-3 text-center text-lg font-bold text-slate-900 outline-none focus:border-[var(--va-accent)] dark:text-slate-100 va-radius-sm ${
                    selectedOption
                      ? selectedOption.isCorrect
                        ? 'border-emerald-600 bg-emerald-50 dark:border-emerald-500 dark:bg-emerald-950/50'
                        : 'border-rose-600 bg-rose-50 dark:border-rose-500 dark:bg-rose-950/50'
                      : ''
                  }`}
                />
                {!selectedOption && ACCENT_KEYS[currentCard.targetLanguage] && (
                  <div className="mt-2 flex flex-wrap justify-center gap-1">
                    {ACCENT_KEYS[currentCard.targetLanguage].map((ch) => (
                      <button
                        key={ch}
                        type="button"
                        onMouseDown={(e) => e.preventDefault()}
                        onClick={() => {
                          const el = typedInputRef.current;
                          const start = el?.selectionStart ?? typedValue.length;
                          const end = el?.selectionEnd ?? typedValue.length;
                          setTypedValue(typedValue.slice(0, start) + ch + typedValue.slice(end));
                          requestAnimationFrame(() => {
                            el?.focus();
                            el?.setSelectionRange(start + ch.length, start + ch.length);
                          });
                        }}
                        className="va-btn-secondary h-8 min-w-8 px-1.5 text-base font-bold cursor-pointer"
                      >
                        {ch}
                      </button>
                    ))}
                  </div>
                )}
                {!selectedOption && (
                  <div className="mt-3 flex items-center justify-between gap-3">
                    <button
                      type="button"
                      onClick={() => void handleSubmitTyped(true)}
                      disabled={isSubmitting}
                      className="text-sm font-semibold text-slate-500 underline-offset-2 hover:underline cursor-pointer"
                    >
                      {t(uiLang, "I don't know", 'Bilmiyorum')}
                    </button>
                    <button
                      type="submit"
                      disabled={isSubmitting || !typedValue.trim()}
                      className="va-btn-primary inline-flex items-center gap-2 px-6 py-2.5 text-sm font-extrabold uppercase tracking-wide cursor-pointer disabled:opacity-50"
                    >
                      {t(uiLang, 'Check', 'Kontrol et')}
                    </button>
                  </div>
                )}
              </form>
            ) : (
            /* 4 Multiple-Choice Answers */
            <div className="grid grid-cols-2 gap-2.5 sm:gap-3">
              {options.map((opt) => {
                const isSelected = selectedOption?.senseId === opt.senseId;
                const isRevealed = Boolean(selectedOption);

                let buttonStyle =
                  'va-subcard text-slate-900 hover:border-[var(--va-accent)] dark:text-slate-100';

                if (isRevealed) {
                  if (opt.isCorrect) {
                    buttonStyle =
                      'border-emerald-600 bg-emerald-50 text-emerald-950 dark:border-emerald-500 dark:bg-emerald-950/50 dark:text-emerald-100';
                  } else if (isSelected && !opt.isCorrect) {
                    buttonStyle =
                      'border-rose-600 bg-rose-50 text-rose-950 dark:border-rose-500 dark:bg-rose-950/50 dark:text-rose-100';
                  } else {
                    buttonStyle =
                      'va-subcard opacity-60';
                  }
                }

                return (
                  <button
                    key={opt.senseId}
                    type="button"
                    disabled={Boolean(selectedOption) || isSubmitting}
                    onClick={() => void handleSelectOption(opt)}
                    className={`flex min-h-[72px] items-center justify-between gap-2 border-2 border-b-4 px-3 py-2.5 sm:min-h-[64px] sm:gap-3 sm:px-4 sm:py-3 text-left transition-all duration-100 active:translate-y-0.5 active:border-b-2 focus-visible:outline-2 focus-visible:outline-[var(--va-accent)] cursor-pointer disabled:cursor-default va-radius-sm ${buttonStyle}`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span className="hidden h-8 w-8 shrink-0 items-center justify-center rounded-lg border-2 border-slate-200 text-sm font-extrabold text-slate-400 sm:flex dark:border-slate-600">
                        {opt.label}
                      </span>
                      <span className="line-clamp-2 break-words text-base font-bold leading-snug sm:text-lg">
                        {opt.spanishSide === 'target' && isRevealed
                          ? formatSpanishWithArticle(opt.translationText, opt.spanishArticle, true)
                          : opt.translationText}
                      </span>
                    </div>

                    {isRevealed && opt.isCorrect && (
                      <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
                    )}
                    {isRevealed && isSelected && !opt.isCorrect && (
                      <XCircle className="h-5 w-5 shrink-0 text-rose-600 dark:text-rose-400" aria-hidden="true" />
                    )}
                  </button>
                );
              })}
            </div>
            )}

            {errorMsg && (
              <p className="mt-4 text-sm font-medium text-rose-600 dark:text-rose-400" role="alert">
                {errorMsg}
              </p>
            )}

            {/* Post-Answer Feedback + All 4 Opposite-Language Translations */}
            {selectedOption && answerResult && (
              <div className="mt-4 sm:mt-6">
                {createPortal(<div className="lg:hidden">{renderResultBar(true)}</div>, document.body)}
                <div className="mb-4 hidden lg:block">{renderResultBar(false)}</div>
                {hasReadingFacts(currentCard) && (
                  <div className="va-inset mb-3 p-4 text-center lg:mt-4">
                    {readingFacts(currentCard, uiLang)}
                    {currentCard.entryKind === 'letter' && currentCard.exampleSentence && (
                      <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">
                        <span lang={learningLanguageOf(currentCard)}>{currentCard.exampleSentence}</span>
                        {currentCard.exampleTranslation ? ` · ${currentCard.exampleTranslation}` : ''}
                      </p>
                    )}
                  </div>
                )}

                {questionMode === 'typed' ? (
                  <div className="va-inset p-4 lg:mt-4 text-center">
                    <div className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                      {t(uiLang, 'Answer', 'Cevap')}
                    </div>
                    <div className="mt-1 text-lg font-extrabold text-emerald-800 dark:text-emerald-300">
                      {currentCard.spanishSide === 'target'
                        ? formatSpanishWithArticle(currentCard.correctTranslation, currentCard.spanishArticle, true)
                        : currentCard.correctTranslation}
                    </div>
                    {selectedOption.translationText && !selectedOption.isCorrect && (
                      <div className="mt-1 text-sm text-slate-500 line-through dark:text-slate-400">
                        {selectedOption.translationText}
                      </div>
                    )}
                  </div>
                ) : (
                /* Translation of ALL 4 Options in Opposite Language */
                <div className="va-inset p-4 lg:mt-4">
                  <div className="mb-2 text-xs font-semibold text-slate-500 dark:text-slate-400">
                    {t(uiLang, 'All four choices translated', 'Dört şıkkın karşılıkları')}
                  </div>
                  <div className="grid gap-2 sm:grid-cols-2">
                    {options.map((opt) => {
                      const leftWord =
                        opt.spanishSide === 'target'
                          ? formatSpanishWithArticle(opt.translationText, opt.spanishArticle, true)
                          : opt.translationText;
                      const rightWord =
                        opt.spanishSide === 'prompt'
                          ? formatSpanishWithArticle(opt.promptWord, opt.spanishArticle, true)
                          : opt.promptWord;
                      return (
                        <div
                          key={opt.senseId}
                          className={`flex items-center justify-between rounded-lg px-3 py-2 text-sm ${
                            opt.isCorrect
                              ? 'bg-emerald-100/70 font-semibold text-emerald-950 dark:bg-emerald-950/60 dark:text-emerald-100'
                              : 'bg-white text-slate-700 dark:bg-slate-900 dark:text-slate-300'
                          }`}
                        >
                          <span>{leftWord}</span>
                          <span className="text-slate-400" aria-hidden="true">=</span>
                          <span className="inline-flex items-center gap-1.5">
                            {rightWord}
                            {speechOk && (
                              <button
                                type="button"
                                onClick={() => {
                                  const lang = learningLanguageOf(currentCard);
                                  speak(
                                    lang === currentCard.promptLanguage ? rightWord : leftWord,
                                    lang,
                                  );
                                }}
                                aria-label={t(uiLang, 'Play pronunciation', 'Telaffuzu dinle')}
                                className="opacity-60 hover:opacity-100 cursor-pointer"
                              >
                                <Volume2 className="h-3.5 w-3.5" aria-hidden="true" />
                              </button>
                            )}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </div>
                )}
              </div>
            )}
          </section>

          {/* Word Information & SRS Inspector Side Panel */}
          <aside className={`lg:col-span-4 space-y-4 ${infoHeld || infoToggled ? '' : 'hidden'} lg:block`}>
            <div className={showInfoPanel ? 'va-card p-6' : ''}>
              <div className="flex items-center justify-between">
                <h3 className={`items-center gap-2 text-slate-500 ${showInfoPanel ? 'flex' : 'hidden'}`} aria-label={t(uiLang, 'Word details', 'Kelime ayrıntıları')}>
                  <Info className="h-5 w-5" aria-hidden="true" />
                </h3>
                <button
                  type="button"
                  onClick={() => setInfoToggled((prev) => !prev)}
                  aria-label={showInfoPanel ? t(uiLang, 'Hide details', 'Ayrıntıları gizle') : t(uiLang, 'Show details (I)', 'Ayrıntıları göster (I)')}
                  title={showInfoPanel ? t(uiLang, 'Hide details', 'Ayrıntıları gizle') : t(uiLang, 'Show details (I)', 'Ayrıntıları göster (I)')}
                  className={`inline-flex items-center justify-center rounded-full cursor-pointer ${
                    showInfoPanel
                      ? 'va-accent-text h-9 w-9 hover:bg-slate-200/50 dark:hover:bg-slate-700/50'
                      : 'va-btn-secondary h-11 w-11'
                  }`}
                >
                  {showInfoPanel ? <EyeOff className="h-5 w-5" aria-hidden="true" /> : <Info className="h-5 w-5" aria-hidden="true" />}
                </button>
              </div>

              {showInfoPanel ? (
                <div className="mt-4 space-y-3 text-sm">
                  <div className="grid grid-cols-2 gap-3 border-b border-slate-100 pb-3 dark:border-slate-800">
                    <div>
                      <div className="text-xs text-slate-500 dark:text-slate-400">
                        {currentCard.corpusSource === 'osmo' ? t(uiLang, 'Card', 'Kart') : t(uiLang, 'Part of Speech', 'Sözcük Türü')}
                      </div>
                      <div className="font-semibold capitalize text-slate-900 dark:text-slate-100">
                        {currentCard.corpusSource === 'osmo'
                          ? currentCard.entryKind === 'letter'
                            ? t(uiLang, 'Letter', 'Harf')
                            : currentCard.entryKind === 'reading'
                              ? t(uiLang, 'Sound it out', 'Sesli oku')
                              : t(uiLang, 'Word', 'Kelime')
                          : currentCard.partOfSpeech}
                      </div>
                    </div>
                    <div>
                      <div className="text-xs text-slate-500 dark:text-slate-400">
                        {t(uiLang, 'Level', 'Düzey')}
                      </div>
                      <div className="font-semibold text-slate-900 dark:text-slate-100">
                        {currentCard.entryKind === 'radical' ? t(uiLang, 'Radical', 'Radikal') : currentCard.levelLabel}
                      </div>
                    </div>
                  </div>

                  {currentCard.spanishSide && currentCard.partOfSpeech === 'noun' && (
                    <div className="border-b border-slate-100 pb-3 dark:border-slate-800">
                      <div className="text-xs text-slate-500 dark:text-slate-400">
                        {t(uiLang, 'Spanish Article & Gender', 'İspanyolca Artikel ve Cinsiyet')}
                      </div>
                      <div className="font-semibold text-slate-900 dark:text-slate-100">
                        {currentCard.spanishArticle ?? '—'} ·{' '}
                        {currentCard.spanishGender === 'f'
                          ? t(uiLang, 'Feminine', 'Dişil')
                          : currentCard.spanishGender === 'm'
                            ? t(uiLang, 'Masculine', 'Eril')
                            : '—'}
                      </div>
                    </div>
                  )}

                  {(currentCard.frenchGender || currentCard.plural || currentCard.pronunciation) && (
                    <div className="space-y-1.5 border-b border-slate-100 pb-3 dark:border-slate-800">
                      {currentCard.frenchGender && (
                        <div>
                          <div className="text-xs text-slate-500 dark:text-slate-400">
                            {t(uiLang, 'Gender', 'Cinsiyet')}
                          </div>
                          <div className="font-semibold text-slate-900 dark:text-slate-100">
                            {currentCard.frenchGender === 'f'
                              ? t(uiLang, 'Feminine (f)', 'Dişil (f)')
                              : currentCard.frenchGender === 'm'
                                ? t(uiLang, 'Masculine (m)', 'Eril (m)')
                                : t(uiLang, 'Masculine / Feminine (m/f)', 'Eril / Dişil (m/f)')}
                          </div>
                        </div>
                      )}
                      {currentCard.plural && (
                        <div>
                          <div className="text-xs text-slate-500 dark:text-slate-400">
                            {t(uiLang, 'Plural', 'Çoğul')}
                          </div>
                          <div className="font-semibold text-slate-900 dark:text-slate-100">
                            {currentCard.plural}
                          </div>
                        </div>
                      )}
                      {currentCard.pronunciation && (
                        <div>
                          <div className="text-xs text-slate-500 dark:text-slate-400">
                            {t(uiLang, 'Pronunciation', 'Telaffuz')}
                          </div>
                          <div className="font-mono text-xs font-semibold text-slate-900 dark:text-slate-100">
                            {currentCard.pronunciation}
                          </div>
                        </div>
                      )}
                    </div>
                  )}

                  {(currentCard.promptLanguage === 'ja' || currentCard.targetLanguage === 'ja') && (
                    <div className="space-y-2 border-b border-slate-100 pb-3 dark:border-slate-800">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-xs text-slate-500 dark:text-slate-400">
                          {t(uiLang, 'Type', 'Kayıt Türü')}
                        </span>
                        <span className="font-semibold text-slate-900 dark:text-slate-100">
                          {currentCard.entryKind === 'kanji'
                            ? t(uiLang, 'Kanji', 'Kanji')
                            : currentCard.entryKind === 'radical'
                              ? t(uiLang, 'Radical (kanji building block)', 'Radikal (kanji parçası)')
                              : currentCard.entryKind === 'letter'
                                ? t(uiLang, 'Kana (sound letter)', 'Kana (ses harfi)')
                                : t(uiLang, 'Word', 'Kelime')}
                          {currentCard.strokeCount ? ` · ${currentCard.strokeCount} ${t(uiLang, 'strokes', 'çizgi')}` : ''}
                        </span>
                      </div>

                      <StrokeOrder
                        uiLang={uiLang}
                        kana={isReadingKind(currentCard.entryKind)}
                        text={
                          currentCard.kanji ||
                          (currentCard.promptLanguage === 'ja' ? currentCard.promptWord : currentCard.correctTranslation)
                        }
                      />

                      {currentCard.hiragana && (
                        <div>
                          <div className="text-xs text-slate-500 dark:text-slate-400">
                            {currentCard.entryKind === 'radical' ? t(uiLang, 'Japanese name', 'Japonca adı') : t(uiLang, 'Reading', 'Okunuş')}
                          </div>
                          <div className="font-semibold text-slate-900 dark:text-slate-100">
                            {currentCard.hiragana}
                          </div>
                        </div>
                      )}
                      {currentCard.katakana && (
                        <div>
                          <div className="text-xs text-slate-500 dark:text-slate-400">Katakana</div>
                          <div className="font-semibold text-slate-900 dark:text-slate-100">
                            {currentCard.katakana}
                          </div>
                        </div>
                      )}
                      {currentCard.romaji && (
                        <div>
                          <div className="text-xs text-slate-500 dark:text-slate-400">Romaji</div>
                          <div className="font-mono text-xs font-semibold text-slate-900 dark:text-slate-100">
                            {currentCard.romaji}
                          </div>
                        </div>
                      )}
                      {currentCard.onyomi && (
                        <div>
                          <div className="text-xs text-slate-500 dark:text-slate-400">Onyomi</div>
                          <div className="font-semibold text-slate-900 dark:text-slate-100">
                            {currentCard.onyomi}
                            {currentCard.onyomiNote ? (
                              <span className="ml-1.5 text-xs font-normal text-slate-500 dark:text-slate-400">
                                ({currentCard.onyomiNote})
                              </span>
                            ) : null}
                          </div>
                        </div>
                      )}
                      {currentCard.kunyomi && (
                        <div>
                          <div className="text-xs text-slate-500 dark:text-slate-400">Kunyomi</div>
                          <div className="font-semibold text-slate-900 dark:text-slate-100">
                            {currentCard.kunyomi}
                            {currentCard.kunyomiNote ? (
                              <span className="ml-1.5 text-xs font-normal text-slate-500 dark:text-slate-400">
                                ({currentCard.kunyomiNote})
                              </span>
                            ) : null}
                          </div>
                        </div>
                      )}
                    </div>
                  )}

                  {(currentCard.frequencyRank || currentCard.corpusSource) && currentCard.corpusSource !== 'osmo' && (
                    <div className="border-b border-slate-100 pb-3 dark:border-slate-800">
                      <div className="text-xs text-slate-500 dark:text-slate-400">
                        {t(uiLang, 'Word details', 'Veri Kümesi Bilgisi')}
                      </div>
                      <div className="font-semibold text-slate-900 dark:text-slate-100 tabular-nums">
                        {currentCard.corpusSource ? currentCard.corpusSource : 'lexicon'}
                        {currentCard.frequencyRank ? ` · #${currentCard.frequencyRank}` : ''}
                      </div>
                    </div>
                  )}

                  <div>
                    <div className="text-xs text-slate-500 dark:text-slate-400">
                      {currentCard.entryKind === 'radical'
                        ? t(uiLang, 'Kanji that use it', 'Bunu kullanan kanjiler')
                        : currentCard.entryKind === 'kanji'
                          ? t(uiLang, 'Example words', 'Örnek kelimeler')
                          : t(uiLang, 'Example', 'Örnek')}
                    </div>
                    <p className="mt-1 text-slate-800 dark:text-slate-200 leading-relaxed">
                      {currentCard.exampleSentence ||
                        t(
                          uiLang,
                          'No example sentence attached to this frequency entry.',
                          'Bu frekans kaydında örnek cümle bulunmuyor.',
                        )}
                    </p>
                  </div>

                  {/* CRITICAL: Never expose example translation before answer submission */}
                  {selectedOption && currentCard.exampleTranslation ? (
                    <div className="border-t border-slate-100 pt-3 dark:border-slate-800">
                      <div className="text-xs text-slate-500 dark:text-slate-400">
                        {t(uiLang, 'Example Translation', 'Örnek Çevirisi')}
                      </div>
                      <p className="mt-1 text-slate-700 dark:text-slate-300 leading-relaxed">
                        {currentCard.exampleTranslation}
                      </p>
                    </div>
                  ) : !selectedOption ? (
                    <p className="flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
                      <Lock className="h-3.5 w-3.5" aria-hidden="true" />
                      {t(uiLang, 'Answer hidden', 'Cevap gizli')}
                    </p>
                  ) : null}
                </div>
              ) : null}
            </div>

          </aside>
        </div>
      )}
    </div>
  );
}
