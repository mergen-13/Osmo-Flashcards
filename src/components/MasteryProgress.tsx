import { loc } from '../lib/locale';
import { useMemo, useState } from 'react';
import { ChevronDown, Lock } from 'lucide-react';
import type { SrsStateRecord, StudyCard, StudyDirection, UiLanguage } from '../types/vocab';
import { t } from '../lib/i18n';
import { buildCurriculum, computeProgress, formatSetLabel, securePct, STAGE_LABELS } from '../lib/mastery';

interface MasteryProgressProps {
  uiLang: UiLanguage;
  cards: StudyCard[];
  direction: StudyDirection;
  srsMap: Record<string, SrsStateRecord>;
}

const STAGE_COLORS: Record<'introduced' | 'developing' | 'familiar' | 'secure', string> = {
  introduced: 'bg-slate-400/70',
  developing: 'bg-amber-400',
  familiar: 'bg-sky-500',
  secure: 'bg-emerald-500',
};

/**
 * Vocabulary-list mastery per level → chapter → set. The main number is SECURE words
 * (remembered across separate days, typed, and after a week-long gap) — merely seeing a
 * word never counts as progress.
 */
export function MasteryProgress({ uiLang, cards, direction, srsMap }: MasteryProgressProps) {
  const [openLevel, setOpenLevel] = useState<string | null>(null);

  const progress = useMemo(() => {
    const forDir = cards.filter((c) => c.direction === direction);
    const byId = new Map(forDir.map((c) => [c.senseId, c]));
    return computeProgress(buildCurriculum(forDir), byId, srsMap, direction);
  }, [cards, direction, srsMap]);

  if (progress.length === 0) return null;

  return (
    <section className="va-card p-5">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="font-display text-lg font-bold text-slate-900 dark:text-slate-100">
          {t(uiLang, 'Vocabulary mastery', 'Kelime ustalığı')}
        </h2>
        <span className="text-[11px] text-slate-500 dark:text-slate-400">
          {t(uiLang, 'Word-list progress, not an official level result', 'Kelime listesi ilerlemesi, resmi seviye sonucu değil')}
        </span>
      </div>

      <div className="mt-3 flex flex-wrap gap-3 text-[11px] text-slate-600 dark:text-slate-400">
        {(Object.keys(STAGE_COLORS) as Array<keyof typeof STAGE_COLORS>).map((k) => (
          <span key={k} className="inline-flex items-center gap-1.5">
            <span className={`h-2.5 w-2.5 rounded-full ${STAGE_COLORS[k]}`} aria-hidden="true" />
            {loc(STAGE_LABELS[k][uiLang])}
          </span>
        ))}
      </div>

      <div className="mt-4 space-y-3">
        {progress.map((lvl) => {
          const c = lvl.counts;
          const pct = securePct(c);
          const open = openLevel === lvl.level;
          return (
            <div key={lvl.level} className="va-inset p-3">
              <button
                type="button"
                onClick={() => setOpenLevel(open ? null : lvl.level)}
                aria-expanded={open}
                className="flex w-full items-center justify-between gap-3 text-left cursor-pointer"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex items-baseline justify-between gap-2">
                    <span className="font-bold text-slate-900 dark:text-slate-100">{lvl.level}</span>
                    <span className="text-xs tabular-nums text-slate-600 dark:text-slate-300">
                      {c.secure} / {c.total} · <strong>{pct.toFixed(1)}%</strong>
                    </span>
                  </div>
                  <div className="mt-1.5 flex h-2.5 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-700">
                    {(['secure', 'familiar', 'developing', 'introduced'] as const).map((k) => (
                      <div
                        key={k}
                        className={`${STAGE_COLORS[k]} h-full transition-[width] duration-700`}
                        style={{ width: `${(c[k] / Math.max(1, c.total)) * 100}%` }}
                      />
                    ))}
                  </div>
                  <div className="mt-1 text-[11px] tabular-nums text-slate-500 dark:text-slate-400">
                    {t(
                      uiLang,
                      `${c.introduced} introduced · ${c.developing} developing · ${c.familiar} familiar · ${c.secure} secure`,
                      `${c.introduced} tanıştı · ${c.developing} gelişiyor · ${c.familiar} tanıdık · ${c.secure} kalıcı`,
                    )}
                    {lvl.currentSet && <> · {t(uiLang, 'now', 'şu an')}: {formatSetLabel(lvl.currentSet.set, uiLang)}</>}
                  </div>
                </div>
                <ChevronDown
                  className={`h-4 w-4 shrink-0 text-slate-400 transition-transform ${open ? 'rotate-180' : ''}`}
                  aria-hidden="true"
                />
              </button>

              {open && (
                <div className="mt-3 space-y-2 border-t border-slate-200 pt-3 dark:border-slate-700">
                  {lvl.chapters.map((ch) => (
                    <div key={ch.chapter.chapter} className="flex items-center gap-3">
                      <span className="w-24 shrink-0 text-xs font-semibold text-slate-700 dark:text-slate-200">
                        {t(uiLang, 'Chapter', 'Bölüm')} {String(ch.chapter.chapter).padStart(2, '0')}
                      </span>
                      <div className="flex flex-1 flex-wrap gap-1.5">
                        {ch.sets.map((sp) => {
                          const share =
                            (sp.counts.developing + sp.counts.familiar + sp.counts.secure) / Math.max(1, sp.counts.total);
                          const secure = sp.counts.secure / Math.max(1, sp.counts.total);
                          return (
                            <span
                              key={sp.set.id}
                              title={`${formatSetLabel(sp.set, uiLang)} — ${Math.round(secure * 100)}% ${t(uiLang, 'secure', 'kalıcı')}, ${Math.round(share * 100)}% ${t(uiLang, 'started', 'başlandı')}`}
                              className={`relative flex h-6 w-6 items-center justify-center overflow-hidden rounded-md text-[10px] font-bold ${
                                sp.unlocked
                                  ? 'bg-slate-200 text-slate-700 dark:bg-slate-700 dark:text-slate-200'
                                  : 'bg-slate-100 text-slate-400 dark:bg-slate-800 dark:text-slate-500'
                              }`}
                            >
                              <span
                                className="absolute inset-x-0 bottom-0 bg-amber-300/70 dark:bg-amber-500/50"
                                style={{ height: `${share * 100}%` }}
                                aria-hidden="true"
                              />
                              <span
                                className="absolute inset-x-0 bottom-0 bg-emerald-500/80"
                                style={{ height: `${secure * 100}%` }}
                                aria-hidden="true"
                              />
                              <span className="relative">
                                {sp.unlocked ? sp.set.set : <Lock className="h-3 w-3" aria-hidden="true" />}
                              </span>
                            </span>
                          );
                        })}
                      </div>
                      <span className="w-12 shrink-0 text-right text-[11px] tabular-nums text-slate-500 dark:text-slate-400">
                        {securePct(ch.counts).toFixed(0)}%
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </section>
  );
}
