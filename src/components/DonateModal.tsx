import { Heart, X } from 'lucide-react';
import type { UiLanguage } from '../types/vocab';
import { t } from '../lib/i18n';
import { DONATE_URL } from '../config';

interface DonateModalProps {
  isOpen: boolean;
  onClose: () => void;
  uiLang: UiLanguage;
}

export function DonateModal({ isOpen, onClose, uiLang }: DonateModalProps) {
  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="donate-title"
      onClick={onClose}
    >
      <div className="va-modal w-full max-w-md p-6" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-start justify-between gap-4">
          <h2 id="donate-title" className="font-display text-2xl text-slate-900 dark:text-slate-100">
            {t(uiLang, 'Keep Zekimo free', 'Zekimo’yu ücretsiz tut')}
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="rounded-md p-1 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            aria-label={t(uiLang, 'Close', 'Kapat')}
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <p className="mt-3 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
          {t(
            uiLang,
            'Zekimo is built by a couple of students. There are no ads and every deck is free. If it has helped you learn, a small donation pays for the servers and keeps it that way.',
            'Zekimo’yu birkaç öğrenci geliştiriyor. Reklam yok, her deste ücretsiz. Öğrenmene yardımı olduysa küçük bir bağış sunucu masraflarını karşılar ve böyle kalmasını sağlar.',
          )}
        </p>

        {DONATE_URL ? (
          <a
            href={DONATE_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="va-btn-primary mt-6 inline-flex w-full items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold"
          >
            <Heart className="h-4 w-4" aria-hidden="true" />
            {t(uiLang, 'Buy us a coffee', 'Bize bir kahve ısmarla')}
          </a>
        ) : (
          <p className="va-inset mt-6 px-4 py-3 text-sm text-slate-600 dark:text-slate-300">
            {t(
              uiLang,
              'Donations open soon. Thanks for thinking of it!',
              'Bağışlar yakında açılıyor. Düşündüğün için teşekkürler!',
            )}
          </p>
        )}
      </div>
    </div>
  );
}
