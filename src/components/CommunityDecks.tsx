import { useEffect, useState } from 'react';
import { Download, EyeOff, Flag, Globe, Search, Sparkles, Users } from 'lucide-react';
import type { StudyDirection, UiLanguage, VocabularyDeck } from '../types/vocab';
import { DIRECTION_LABELS, t } from '../lib/i18n';
import { cloudEnabled, fetchCommunityDecks, type CommunityDeck, type CommunitySort } from '../lib/cloud';
import { RatingBadge, ReportDeckModal } from './CommunityModals';

const HIDDEN_AUTHORS_KEY = 'osmo_hidden_authors_v1';

/** Decks other learners published (online). Search, sort by rating, add, report. */
export function CommunityDecks({
  uiLang,
  decks,
  signedIn,
  onImportCommunityDeck,
  onRequestSignIn,
}: {
  uiLang: UiLanguage;
  decks: VocabularyDeck[];
  signedIn: boolean;
  onImportCommunityDeck: (deck: CommunityDeck) => void;
  onRequestSignIn: () => void;
}) {
  const [communityDecks, setCommunityDecks] = useState<CommunityDeck[]>([]);
  const [communityState, setCommunityState] = useState<'idle' | 'loading' | 'error'>('idle');
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [query, setQuery] = useState('');
  const [sort, setSort] = useState<CommunitySort>('top');
  const [reportId, setReportId] = useState<string | null>(null);

  // Search after a short pause in typing
  useEffect(() => {
    const h = window.setTimeout(() => setQuery(search), 350);
    return () => window.clearTimeout(h);
  }, [search]);

  useEffect(() => {
    if (!cloudEnabled) return;
    let cancelled = false;
    setCommunityState('loading');
    fetchCommunityDecks({ search: query, sort })
      .then((list) => {
        if (cancelled) return;
        setCommunityDecks(list);
        setCommunityState('idle');
      })
      .catch(() => !cancelled && setCommunityState('error'));
    return () => {
      cancelled = true;
    };
  }, [query, sort]);

  // People you have hidden: none of their decks are shown to you again (kept on this device)
  const [hiddenAuthors, setHiddenAuthors] = useState<string[]>(() => {
    try {
      const raw = JSON.parse(localStorage.getItem(HIDDEN_AUTHORS_KEY) ?? '[]') as unknown;
      return Array.isArray(raw) ? raw.filter((x): x is string => typeof x === 'string') : [];
    } catch {
      return [];
    }
  });
  const saveHidden = (next: string[]) => {
    setHiddenAuthors(next);
    try {
      localStorage.setItem(HIDDEN_AUTHORS_KEY, JSON.stringify(next));
    } catch {
      // storage unavailable: hidden for this visit only
    }
  };

  const visible = communityDecks.filter(
    (cd) => !decks.some((d) => d.id === `community-${cd.id}`) && !hiddenAuthors.includes(cd.owner_id),
  );

  return (
    <section className="space-y-3">
      <h2 className="font-display flex items-center gap-2 text-xl text-slate-900 dark:text-slate-100">
        <Globe className="h-5 w-5 va-accent-text" aria-hidden="true" />
        {t(uiLang, 'Community decks', 'Topluluk desteleri')}
      </h2>
      {statusMsg && <p className="text-sm font-semibold text-emerald-600">{statusMsg}</p>}

      {!cloudEnabled ? (
        <div className="va-card p-5 text-sm text-slate-600 dark:text-slate-300">
          {t(
            uiLang,
            'Soon you’ll be able to search decks other learners made, rate them and share yours. Every published deck is reviewed first.',
            'Yakında diğer öğrencilerin yaptığı desteleri arayıp puanlayabilecek ve kendininkini paylaşabileceksin. Yayınlanan her deste önce incelenir.',
          )}
        </div>
      ) : (
        <>
          <div className="flex flex-col gap-2 sm:flex-row">
            <label className="va-input flex flex-1 items-center gap-2 px-3 py-2">
              <Search className="h-4 w-4 shrink-0 text-slate-400" aria-hidden="true" />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={t(uiLang, 'Search: anatomy, JLPT N3, history dates…', 'Ara: anatomi, JLPT N3, tarih…')}
                aria-label={t(uiLang, 'Search community decks', 'Topluluk destelerinde ara')}
                className="w-full bg-transparent text-sm outline-none"
              />
            </label>
            <div className="va-inset inline-flex shrink-0 p-1" role="tablist" aria-label={t(uiLang, 'Sort', 'Sırala')}>
              {(
                [
                  ['top', t(uiLang, 'Top rated', 'En iyi')],
                  ['popular', t(uiLang, 'Most added', 'En çok eklenen')],
                  ['new', t(uiLang, 'New', 'Yeni')],
                ] as Array<[CommunitySort, string]>
              ).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  role="tab"
                  aria-selected={sort === key}
                  onClick={() => setSort(key)}
                  className={`px-3 py-1.5 text-xs font-semibold va-radius-xs cursor-pointer ${
                    sort === key ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-800 dark:text-slate-100' : 'text-slate-600 dark:text-slate-300'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          {communityState === 'loading' && communityDecks.length === 0 ? (
            <p className="text-sm text-slate-500">{t(uiLang, 'Loading…', 'Yükleniyor…')}</p>
          ) : communityState === 'error' ? (
            <p className="text-sm text-slate-500">{t(uiLang, 'Couldn’t load community decks.', 'Topluluk desteleri yüklenemedi.')}</p>
          ) : visible.length === 0 ? (
            <p className="text-sm text-slate-500">
              {query
                ? t(uiLang, 'Nothing found. Try another word, or make this deck yourself.', 'Bir şey bulunamadı. Başka bir kelime dene ya da bu desteyi sen yap.')
                : t(uiLang, 'No community decks yet. Be the first to publish one.', 'Henüz topluluk destesi yok. İlk yayınlayan sen ol.')}
            </p>
          ) : (
            <div className="grid gap-3 md:grid-cols-2">
              {visible.map((cd) => (
                <article key={cd.id} className="va-card flex flex-col overflow-hidden">
                  {cd.cover_url && <img src={cd.cover_url} alt="" className="h-32 w-full object-cover" loading="lazy" />}
                  <div className="flex flex-1 flex-col p-4">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                      <RatingBadge avg={cd.rating_avg} count={cd.rating_count} uiLang={uiLang} />
                      {Boolean(cd.add_count) && (
                        <span className="inline-flex items-center gap-1 text-xs font-semibold text-slate-500">
                          <Users className="h-3.5 w-3.5" aria-hidden="true" />
                          {cd.add_count}
                        </span>
                      )}
                      {cd.source === 'ai' && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-sky-100 px-2 py-0.5 text-[11px] font-bold text-sky-800 dark:bg-sky-950/60 dark:text-sky-300">
                          <Sparkles className="h-3 w-3" aria-hidden="true" />
                          AI
                        </span>
                      )}
                    </div>
                    <h3 className="font-display mt-1.5 text-lg text-slate-900 dark:text-slate-100">{cd.title}</h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      {DIRECTION_LABELS[cd.direction as StudyDirection]?.[uiLang] ?? cd.direction} · {cd.cards.length}{' '}
                      {t(uiLang, 'cards', 'kart')}
                      {cd.owner_name ? ` · ${cd.owner_name}` : ''}
                    </p>
                    {cd.description && <p className="mt-1 line-clamp-2 text-sm text-slate-600 dark:text-slate-400">{cd.description}</p>}
                    <div className="mt-auto flex items-center gap-2 pt-3">
                      <button
                        type="button"
                        onClick={() => {
                          onImportCommunityDeck(cd);
                          setStatusMsg(t(uiLang, `“${cd.title}” added to your Home screen.`, `“${cd.title}” ana ekranına eklendi.`));
                        }}
                        className="va-btn-primary inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold cursor-pointer"
                      >
                        <Download className="h-3.5 w-3.5" aria-hidden="true" />
                        {t(uiLang, 'Add', 'Ekle')}
                      </button>
                      <button
                        type="button"
                        onClick={() => (signedIn ? setReportId(cd.id) : onRequestSignIn())}
                        className="ml-auto inline-flex items-center gap-1 text-xs text-slate-500 hover:text-rose-600 cursor-pointer"
                      >
                        <Flag className="h-3.5 w-3.5" aria-hidden="true" />
                        {t(uiLang, 'Report', 'Bildir')}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          saveHidden([...hiddenAuthors, cd.owner_id]);
                          setStatusMsg(
                            t(uiLang, 'You won’t see decks from this person again.', 'Bu kişinin destelerini artık görmeyeceksin.'),
                          );
                        }}
                        className="inline-flex items-center gap-1 text-xs text-slate-500 hover:text-rose-600 cursor-pointer"
                      >
                        <EyeOff className="h-3.5 w-3.5" aria-hidden="true" />
                        {t(uiLang, 'Block', 'Engelle')}
                      </button>
                    </div>
                  </div>
                </article>
              ))}
            </div>
          )}
          {hiddenAuthors.length > 0 && (
            <button type="button" onClick={() => saveHidden([])} className="text-xs text-slate-500 underline cursor-pointer">
              {t(uiLang, `Show the ${hiddenAuthors.length} people you blocked again`, `Engellediğin ${hiddenAuthors.length} kişiyi tekrar göster`)}
            </button>
          )}
          <p className="text-xs text-slate-500">
            {t(
              uiLang,
              'Rate a deck from Your decks after you’ve studied it (the ☆ button).',
              'Bir desteyi çalıştıktan sonra Destelerin bölümünden puanla (☆ düğmesi).',
            )}
          </p>
        </>
      )}
      {reportId && <ReportDeckModal uiLang={uiLang} deckId={reportId} onClose={() => setReportId(null)} />}
    </section>
  );
}
