/**
 * The language of the app itself (menus, buttons, messages): not the decks.
 *
 * English and Turkish are written next to each other in the code: t(uiLang, 'Start', 'Başla').
 * Other languages are word lists in src/locales/<code>.json, keyed by the English text.
 * Anything not in a list yet shows in English, so a list can grow a few lines at a time.
 * A new visitor gets the language of their phone or browser; everyone can change it in
 * Account → Interface Language.
 */
export type Locale = 'en' | 'tr' | 'fr' | 'de';

export const LOCALES: Array<{ id: Locale; name: string }> = [
  { id: 'en', name: 'English' },
  { id: 'tr', name: 'Türkçe' },
  { id: 'fr', name: 'Français' },
  { id: 'de', name: 'Deutsch' },
];

const KEY = 'osmo_locale_v1';
const isLocale = (x: unknown): x is Locale => LOCALES.some((l) => l.id === x);

let current: Locale = 'en';
let dict: Record<string, string> | null = null;

const LISTS: Partial<Record<Locale, () => Promise<{ default: Record<string, string> }>>> = {
  fr: () => import('../locales/fr.json'),
  de: () => import('../locales/de.json'),
};

/** The first language of the phone or browser that we have, else English. */
export function detectLocale(): Locale {
  try {
    const wanted = navigator.languages?.length ? navigator.languages : [navigator.language];
    for (const tag of wanted) {
      const code = String(tag).toLowerCase().split('-')[0];
      if (isLocale(code)) return code;
    }
  } catch {
    // no navigator (tests): English
  }
  return 'en';
}

export function savedLocale(): Locale | null {
  try {
    const raw = localStorage.getItem(KEY);
    return isLocale(raw) ? raw : null;
  } catch {
    return null;
  }
}

export function saveLocale(next: Locale) {
  try {
    localStorage.setItem(KEY, next);
  } catch {
    // storage unavailable: lasts for this visit
  }
}

export function getLocale(): Locale {
  return current;
}

/** English or Turkish: what the code's own two-language texts should use for this locale. */
export function baseLang(locale: Locale): 'en' | 'tr' {
  return locale === 'tr' ? 'tr' : 'en';
}

/** Loads the word list (if this language has one) and makes it the app's language. */
export async function applyLocale(next: Locale): Promise<void> {
  current = next;
  dict = null;
  const load = LISTS[next];
  if (load) {
    try {
      dict = (await load()).default;
    } catch {
      dict = null; // offline on first use: English until it can be fetched
    }
  }
  try {
    document.documentElement.lang = next;
  } catch {
    // no document (tests)
  }
}

/** English text → the app's language, or the same English when it is not translated yet. */
export function loc(en: string): string {
  return dict ? (dict[en] ?? en) : en;
}

/** What a brand-new visitor starts with. */
export function initialLocale(): Locale {
  const saved = savedLocale();
  if (saved) return saved;
  // Someone who chose Turkish before this setting existed keeps Turkish
  try {
    const ws = JSON.parse(localStorage.getItem('vocabarena_workspace_v1') ?? 'null') as {
      activeUserId?: string;
      profiles?: Record<string, { ui_language?: string }>;
    } | null;
    if (ws?.activeUserId && ws.profiles?.[ws.activeUserId]?.ui_language === 'tr') return 'tr';
  } catch {
    // unreadable storage: fall through to the device language
  }
  return detectLocale();
}

/** Used by the language pickers: remember the choice and start the app again in it. */
export function switchLocale(next: Locale) {
  saveLocale(next);
  window.location.reload();
}
