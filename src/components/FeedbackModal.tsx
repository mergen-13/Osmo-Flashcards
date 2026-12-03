import { useState } from 'react';
import { Loader2, MessageSquare, X } from 'lucide-react';
import type { UiLanguage } from '../types/vocab';
import { t } from '../lib/i18n';
import { cloudEnabled, sendFeedback, type FeedbackKind } from '../lib/cloud';

/** "Send feedback": ideas, bugs, wrong cards. Works without an account. */
export function FeedbackModal({ uiLang, page, onClose }: { uiLang: UiLanguage; page: string; onClose: () => void }) {
  const [kind, setKind] = useState<FeedbackKind>('idea');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const kinds: Array<[FeedbackKind, string]> = [
    ['idea', t(uiLang, 'Idea', 'Fikir')],
    ['bug', t(uiLang, 'Something broke', 'Bir şey bozuk')],
    ['content', t(uiLang, 'Wrong card / copyright', 'Yanlış kart / telif')],
    ['other', t(uiLang, 'Other', 'Diğer')],
  ];

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/45 sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="feedback-title"
      onClick={onClose}
    >
      <div
        className="va-modal w-full max-w-md space-y-4 rounded-b-none p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] sm:rounded-b-[inherit]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between">
          <h2 id="feedback-title" className="flex items-center gap-2 text-lg font-extrabold text-slate-900 dark:text-slate-100">
            <MessageSquare className="h-5 w-5 va-accent-text" aria-hidden="true" />
            {t(uiLang, 'Send feedback', 'Geri bildirim gönder')}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label={t(uiLang, 'Close', 'Kapat')}
            className="rounded-full p-1.5 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>
        {!cloudEnabled ? (
          <p className="text-sm text-slate-600 dark:text-slate-300">
            {t(uiLang, 'Feedback opens once accounts are live. Thanks for wanting to help!', 'Geri bildirim, hesaplar açılınca kullanılabilir. Yardım etmek istediğin için teşekkürler!')}
          </p>
        ) : done ? (
          <p className="text-sm font-semibold text-emerald-600">
            {t(uiLang, 'Thank you! We read every message.', 'Teşekkürler! Her mesajı okuyoruz.')}
          </p>
        ) : (
          <>
            <div className="flex flex-wrap gap-1.5">
              {kinds.map(([k, label]) => (
                <button
                  key={k}
                  type="button"
                  aria-pressed={kind === k}
                  onClick={() => setKind(k)}
                  className={`rounded-full px-3 py-1.5 text-xs font-bold cursor-pointer ${
                    kind === k ? 'va-accent-bg' : 'va-btn-secondary'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
            <textarea
              rows={5}
              maxLength={2000}
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              placeholder={t(uiLang, 'What would make Zekimo better?', 'Zekimo’yu ne daha iyi yapar?')}
              aria-label={t(uiLang, 'Message', 'Mesaj')}
              className="va-input w-full px-3 py-2 text-sm"
            />
            {error && <p className="text-sm font-semibold text-rose-600">{error}</p>}
            <button
              type="button"
              disabled={busy || message.trim().length < 3}
              onClick={async () => {
                setBusy(true);
                setError(null);
                try {
                  await sendFeedback(kind, message, page);
                  setDone(true);
                  setTimeout(onClose, 1400);
                } catch (e) {
                  setError((e as Error).message);
                } finally {
                  setBusy(false);
                }
              }}
              className="va-btn-primary inline-flex w-full items-center justify-center gap-2 px-4 py-2.5 text-sm font-bold disabled:opacity-40 cursor-pointer"
            >
              {busy && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
              {t(uiLang, 'Send', 'Gönder')}
            </button>
          </>
        )}
      </div>
    </div>
  );
}
