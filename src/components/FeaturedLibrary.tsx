import { useEffect, useState } from 'react';
import { Check, Layers, Plus, Play } from 'lucide-react';
import type { StudyDirection, UiLanguage, VocabularyDeck } from '../types/vocab';
import { t } from '../lib/i18n';
import type { CommunityDeck } from '../lib/cloud';
import { iconUrl } from '../lib/pins';

/** Hand-picked decks shipped with the site (public/data/community): exam words, anatomy … */
export interface FeaturedDeckMeta {
  id: string;
  file: string;
  title: string;
  description: string;
  direction: StudyDirection;
  level: string;
  author: string;
  count: number;
  cover?: string;
  icon?: string;
  category?: string;
}

const BASE = `${import.meta.env.BASE_URL}data/community/`;

interface FeaturedLibraryProps {
  uiLang: UiLanguage;
  decks: VocabularyDeck[];
  onImportCommunityDeck: (deck: CommunityDeck) => void;
  onStartDeck?: (deck: VocabularyDeck) => void;
  /** Only show decks for one study direction (Decks page filter) */
  filterDir?: StudyDirection | 'ALL';
  /** Only show decks whose name or description contains this (Decks page search) */
  query?: string;
}

const fold = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

export function FeaturedLibrary({ uiLang, decks, onImportCommunityDeck, onStartDeck, filterDir = 'ALL', query = '' }: FeaturedLibraryProps) {
  const [featured, setFeatured] = useState<FeaturedDeckMeta[] | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetch(`${BASE}index.json`)
      .then((r) => (r.ok ? r.json() : { decks: [] }))
      .then((data: { decks?: FeaturedDeckMeta[] }) => setFeatured(data.decks ?? []))
      .catch(() => setFeatured([]));
  }, []);

  const add = async (meta: FeaturedDeckMeta) => {
    setBusyId(meta.id);
    setError(null);
    try {
      const res = await fetch(BASE + meta.file);
      if (!res.ok) throw new Error(t(uiLang, 'Could not load that deck.', 'Bu deste yüklenemedi.'));
      const data = (await res.json()) as {
        cards: Array<{ front: string; back: string; image?: string; choices?: string[] }>;
      };
      onImportCommunityDeck({
        id: meta.id,
        owner_id: 'featured',
        owner_name: meta.author,
        title: meta.title,
        description: meta.description,
        direction: meta.direction,
        level: meta.level,
        cover_url: meta.cover ? BASE + meta.cover : null,
        cards: data.cards.map((c) => ({
          front: c.front,
          back: c.back,
          image_url: c.image ? (/^https?:/.test(c.image) ? c.image : BASE + c.image) : null,
          choices: c.choices,
        })),
        status: 'published',
        report_count: 0,
        created_at: new Date().toISOString(),
      });
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusyId(null);
    }
  };

  if (featured === null) return null;
  // Once you add a deck it lives in your Decks, so the Library only shows what you haven't added
  const q = fold(query.trim());
  const list = featured.filter(
    (f) =>
      (filterDir === 'ALL' || f.direction === filterDir) &&
      !decks.some((d) => d.id === `community-${f.id}`) &&
      (!q || fold(`${f.title} ${f.description ?? ''} ${f.category ?? ''}`).includes(q)),
  );
  if (list.length === 0 && q) return null;
  if (list.length === 0) {
    return (
      <p className="text-sm text-slate-500">
        {t(uiLang, 'You have added everything here. More is on the way.', 'Buradaki her şeyi ekledin. Daha fazlası yolda.')}
      </p>
    );
  }

  const groups: Array<{ key: string; label: string; items: FeaturedDeckMeta[] }> = [
    { key: 'anatomy', label: t(uiLang, 'Anatomy', 'Anatomi'), items: [] },
    { key: 'biology', label: t(uiLang, 'Biology', 'Biyoloji'), items: [] },
    { key: 'other', label: t(uiLang, 'More', 'Diğer'), items: [] },
  ];
  for (const f of list) (groups.find((g) => g.key === f.category) ?? groups[2]).items.push(f);
  const shown = groups.filter((g) => g.items.length);

  return (
    <div className="space-y-4">
      {error && <p className="text-sm font-semibold text-rose-600">{error}</p>}
      {shown.map((g) => (
      <section key={g.key} className="space-y-2">
      {shown.length > 1 && <h3 className="text-xs font-bold uppercase tracking-wide text-slate-500">{g.label}</h3>}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {g.items.map((f) => {
          const added = decks.find((d) => d.id === `community-${f.id}`);
          return (
            <article key={f.id} className="va-card flex flex-row items-center overflow-hidden p-0 sm:flex-col sm:items-stretch">
              <div className="flex shrink-0 items-center justify-center pl-4 sm:h-28 sm:pl-0">
                <img src={iconUrl(f.icon ?? '1f4da')} alt="" loading="lazy" className="h-10 w-10 sm:h-16 sm:w-16" />
              </div>
              <div className="flex min-w-0 flex-1 items-center gap-3 p-3 sm:p-4">
                <div className="min-w-0 flex-1">
                  <h3 className="truncate text-base font-bold text-slate-900 dark:text-slate-100" title={f.description}>
                    {f.title}
                  </h3>
                  <p className="flex items-center gap-1 text-xs font-semibold text-slate-500">
                    <Layers className="h-3.5 w-3.5" aria-hidden="true" />
                    {f.count}
                    <span aria-hidden="true">·</span>
                    {f.level}
                  </p>
                </div>
                {added ? (
                  onStartDeck ? (
                    <button
                      type="button"
                      onClick={() => onStartDeck(added)}
                      className="va-btn-primary inline-flex shrink-0 items-center gap-1 px-3 py-2 text-xs font-semibold cursor-pointer"
                    >
                      <Play className="h-3.5 w-3.5" aria-hidden="true" />
                      {t(uiLang, 'Study', 'Çalış')}
                    </button>
                  ) : (
                    <span className="inline-flex shrink-0 items-center gap-1 text-xs font-bold text-emerald-600">
                      <Check className="h-4 w-4" aria-hidden="true" />
                      {t(uiLang, 'Added', 'Eklendi')}
                    </span>
                  )
                ) : (
                  <button
                    type="button"
                    disabled={busyId === f.id}
                    onClick={() => void add(f)}
                    className="va-btn-secondary inline-flex shrink-0 items-center gap-1 px-3 py-2 text-xs font-semibold disabled:opacity-50 cursor-pointer"
                  >
                    <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                    {t(uiLang, 'Add', 'Ekle')}
                  </button>
                )}
              </div>
            </article>
          );
        })}
      </div>
      </section>
      ))}
    </div>
  );
}
