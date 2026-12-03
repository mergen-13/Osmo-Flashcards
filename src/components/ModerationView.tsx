import { useCallback, useEffect, useState } from 'react';
import { BarChart3, Check, EyeOff, Inbox, Loader2, MessageSquare, RotateCcw, ShieldCheck, X } from 'lucide-react';
import type { UiLanguage } from '../types/vocab';
import { t } from '../lib/i18n';
import {
  closeFeedback,
  fetchDeckReports,
  fetchDecksByStatus,
  fetchFeedback,
  fetchUsageStats,
  setDeckStatus,
  type CommunityDeck,
  type DeckReportRow,
  type FeedbackRow,
  type UsageStats,
} from '../lib/cloud';

type Tab = 'stats' | 'pending' | 'reported' | 'feedback';

/** For moderators: approve decks, handle reports, read feedback, and see whether people come back. */
export function ModerationView({ uiLang }: { uiLang: UiLanguage }) {
  const [tab, setTab] = useState<Tab>('stats');
  const [stats, setStats] = useState<UsageStats | null>(null);
  const [decks, setDecks] = useState<CommunityDeck[]>([]);
  const [reports, setReports] = useState<Record<string, DeckReportRow[]>>({});
  const [feedback, setFeedback] = useState<FeedbackRow[]>([]);
  const [open, setOpen] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setBusy(true);
    setError(null);
    try {
      if (tab === 'stats') setStats(await fetchUsageStats());
      if (tab === 'pending') setDecks(await fetchDecksByStatus('pending'));
      if (tab === 'reported') {
        const list = await fetchDecksByStatus('hidden');
        setDecks(list);
        const entries = await Promise.all(list.map(async (d) => [d.id, await fetchDeckReports(d.id)] as const));
        setReports(Object.fromEntries(entries));
      }
      if (tab === 'feedback') setFeedback(await fetchFeedback());
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }, [tab]);

  useEffect(() => {
    void load();
  }, [load]);

  const decide = async (id: string, status: 'published' | 'rejected' | 'hidden') => {
    try {
      await setDeckStatus(id, status);
      setDecks((prev) => prev.filter((d) => d.id !== id));
    } catch (e) {
      setError((e as Error).message);
    }
  };

  const tabs: Array<[Tab, string, React.ReactNode]> = [
    ['stats', t(uiLang, 'Numbers', 'Sayılar'), <BarChart3 key="s" className="h-4 w-4" aria-hidden="true" />],
    ['pending', t(uiLang, 'To review', 'İncelenecek'), <Inbox key="p" className="h-4 w-4" aria-hidden="true" />],
    ['reported', t(uiLang, 'Reported', 'Bildirilen'), <EyeOff key="r" className="h-4 w-4" aria-hidden="true" />],
    ['feedback', t(uiLang, 'Feedback', 'Geri bildirim'), <MessageSquare key="f" className="h-4 w-4" aria-hidden="true" />],
  ];

  const maxDaily = Math.max(1, ...(stats?.daily ?? []).map((d) => d.devices));

  return (
    <div className="mx-auto max-w-4xl space-y-5">
      <h1 className="font-display flex items-center gap-2 text-3xl text-slate-900 dark:text-slate-100">
        <ShieldCheck className="h-7 w-7 va-accent-text" aria-hidden="true" />
        {t(uiLang, 'Moderation', 'Moderasyon')}
      </h1>

      <div className="va-inset flex w-fit flex-wrap gap-1 p-1" role="tablist">
        {tabs.map(([key, label, icon]) => (
          <button
            key={key}
            type="button"
            role="tab"
            aria-selected={tab === key}
            onClick={() => setTab(key)}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-sm font-semibold va-radius-xs cursor-pointer ${
              tab === key ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-800 dark:text-slate-100' : 'text-slate-600 dark:text-slate-300'
            }`}
          >
            {icon}
            {label}
          </button>
        ))}
      </div>

      {error && <p className="text-sm font-semibold text-rose-600">{error}</p>}
      {busy && <Loader2 className="h-5 w-5 animate-spin text-slate-400" aria-label={t(uiLang, 'Loading', 'Yükleniyor')} />}

      {tab === 'stats' && stats && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {[
              [t(uiLang, 'Today', 'Bugün'), stats.today],
              [t(uiLang, 'Last 7 days', 'Son 7 gün'), stats.last7],
              [t(uiLang, 'Last 30 days', 'Son 30 gün'), stats.last30],
              [t(uiLang, 'New this week', 'Bu hafta yeni'), stats.new7],
              [t(uiLang, 'Came back after a week', 'Bir hafta sonra döndü'), stats.week1_return === null ? '–' : `${stats.week1_return}%`],
              [t(uiLang, 'Accounts', 'Hesaplar'), stats.accounts],
              [t(uiLang, 'Premium', 'Premium'), stats.premium],
              [t(uiLang, 'Open feedback', 'Açık geri bildirim'), stats.open_feedback],
            ].map(([label, value]) => (
              <div key={String(label)} className="va-card p-4">
                <p className="text-xs font-semibold text-slate-500">{label}</p>
                <p className="mt-1 text-2xl font-extrabold tabular-nums text-slate-900 dark:text-slate-100">{value}</p>
              </div>
            ))}
          </div>
          <div className="va-card p-4">
            <p className="mb-3 text-sm font-bold text-slate-700 dark:text-slate-200">
              {t(uiLang, 'Devices that opened Zekimo, last 30 days', 'Zekimo’yu açan cihazlar, son 30 gün')}
            </p>
            <div className="flex h-32 items-end gap-1">
              {stats.daily.map((d) => (
                <div
                  key={d.day}
                  title={`${d.day}: ${d.devices}`}
                  className="flex-1 rounded-t bg-[var(--va-accent)]"
                  style={{ height: `${Math.max(4, (d.devices / maxDaily) * 100)}%` }}
                />
              ))}
            </div>
            <p className="mt-2 text-xs text-slate-500">
              {t(
                uiLang,
                '“Came back after a week” is the number to watch: of people who first opened Zekimo 8–14 days ago, how many returned 7+ days later.',
                '“Bir hafta sonra döndü” en önemli sayı: Zekimo’yu ilk kez 8–14 gün önce açanların kaçı 7+ gün sonra geri geldi.',
              )}
            </p>
          </div>
        </div>
      )}

      {(tab === 'pending' || tab === 'reported') && !busy && decks.length === 0 && (
        <p className="text-sm text-slate-500">{t(uiLang, 'Nothing to do here. 🎉', 'Burada yapacak bir şey yok. 🎉')}</p>
      )}

      {(tab === 'pending' || tab === 'reported') &&
        decks.map((d) => (
          <article key={d.id} className="va-card space-y-3 p-4">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <h3 className="font-display text-lg text-slate-900 dark:text-slate-100">{d.title}</h3>
                <p className="text-xs text-slate-500">
                  {d.owner_name || '—'} · {d.cards.length} {t(uiLang, 'cards', 'kart')} · {d.direction} · {d.source ?? 'original'}
                  {d.report_count ? ` · ${d.report_count} ${t(uiLang, 'reports', 'bildirim')}` : ''}
                </p>
                {d.description && <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">{d.description}</p>}
              </div>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => void decide(d.id, 'published')}
                  className="va-btn-primary inline-flex items-center gap-1 px-3 py-1.5 text-xs font-bold cursor-pointer"
                >
                  {tab === 'reported' ? <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" /> : <Check className="h-3.5 w-3.5" aria-hidden="true" />}
                  {tab === 'reported' ? t(uiLang, 'Restore', 'Geri yayınla') : t(uiLang, 'Approve', 'Onayla')}
                </button>
                <button
                  type="button"
                  onClick={() => void decide(d.id, 'rejected')}
                  className="va-btn-secondary inline-flex items-center gap-1 px-3 py-1.5 text-xs font-bold text-rose-600 cursor-pointer"
                >
                  <X className="h-3.5 w-3.5" aria-hidden="true" />
                  {t(uiLang, 'Reject', 'Reddet')}
                </button>
              </div>
            </div>
            {tab === 'reported' && (reports[d.id] ?? []).length > 0 && (
              <ul className="space-y-1 rounded-lg bg-rose-50 p-3 text-sm text-rose-900 dark:bg-rose-950/40 dark:text-rose-200">
                {(reports[d.id] ?? []).map((r) => (
                  <li key={r.id}>• {r.reason}</li>
                ))}
              </ul>
            )}
            <button
              type="button"
              onClick={() => setOpen((v) => (v === d.id ? null : d.id))}
              className="text-xs font-semibold va-accent-text hover:underline cursor-pointer"
            >
              {open === d.id ? t(uiLang, 'Hide cards', 'Kartları gizle') : t(uiLang, 'Check the cards', 'Kartları kontrol et')}
            </button>
            {open === d.id && (
              <ol className="max-h-80 space-y-1 overflow-y-auto text-sm">
                {d.cards.map((c, i) => (
                  <li key={i} className="grid grid-cols-[2rem_1fr_1fr] gap-2 border-b border-slate-100 py-1 dark:border-slate-800">
                    <span className="text-xs text-slate-400 tabular-nums">{i + 1}</span>
                    <span className="text-slate-800 dark:text-slate-200">{c.front}</span>
                    <span className="text-slate-600 dark:text-slate-400">
                      {c.back}
                      {c.choices?.length ? <span className="block text-xs text-slate-400">✗ {c.choices.join(' · ')}</span> : null}
                    </span>
                  </li>
                ))}
              </ol>
            )}
          </article>
        ))}

      {tab === 'feedback' && !busy && feedback.length === 0 && (
        <p className="text-sm text-slate-500">{t(uiLang, 'No open feedback.', 'Açık geri bildirim yok.')}</p>
      )}
      {tab === 'feedback' &&
        feedback.map((f) => (
          <article key={f.id} className="va-card flex items-start justify-between gap-3 p-4">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                {f.kind} · {new Date(f.created_at).toLocaleDateString()} {f.page ? `· ${f.page}` : ''}
              </p>
              <p className="mt-1 whitespace-pre-wrap text-sm text-slate-800 dark:text-slate-200">{f.message}</p>
            </div>
            <button
              type="button"
              onClick={async () => {
                await closeFeedback(f.id);
                setFeedback((prev) => prev.filter((x) => x.id !== f.id));
              }}
              className="va-btn-secondary shrink-0 px-3 py-1.5 text-xs font-bold cursor-pointer"
            >
              {t(uiLang, 'Done', 'Tamam')}
            </button>
          </article>
        ))}
    </div>
  );
}
