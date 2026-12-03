import type { ThemeMode } from '../types/vocab';

export type VisualThemeId =
  | 'osmo'
  | 'liquid-glass'
  | 'frutiger-aero'
  | 'neon'
  | 'retro'
  | 'chalkboard'
  | 'risograph';

export type FontFamilyId =
  | 'nunito'
  | 'inter'
  | 'roboto'
  | 'nunito-sans'
  | 'dm-sans'
  | 'space-grotesk'
  | 'space-mono'
  | 'patrick-hand';

export type BackgroundPresetId =
  | 'theme-default'
  | 'aurora-prism'
  | 'aero-horizon'
  | 'cyber-grid'
  | 'warm-linen'
  | 'retro-crt'
  | 'midnight-depth'
  | 'custom-upload';

export interface CustomizationSettings {
  visualTheme: VisualThemeId;
  fontFamily: FontFamilyId;
  fontOverride: boolean;
  accentColor: string;
  glassOpacity: number; // 25..95 (%)
  blurIntensity: number; // 0..30 (px)
  glowIntensity: number; // 0..100 (%)
  borderRadius: number; // 0..28 (px)
  animationsEnabled: boolean;
  backgroundPreset: BackgroundPresetId;
  hasCustomBackground: boolean;
}

export interface ThemeMeta {
  id: VisualThemeId;
  nameEn: string;
  nameTr: string;
  taglineEn: string;
  taglineTr: string;
  descriptionEn: string;
  descriptionTr: string;
  defaultFont: FontFamilyId;
  defaultAccent: string;
  defaultRadius: number;
  supportsGlass: boolean;
  supportsGlow: boolean;
  supportsRadiusControl: boolean;
}

export interface FontMeta {
  id: FontFamilyId;
  name: string;
  cssFamily: string;
  displayCssFamily: string;
  weightsLabel: string;
  license: string;
  isRetro?: boolean;
  descriptionEn: string;
  descriptionTr: string;
}

export interface BackgroundPresetMeta {
  id: Exclude<BackgroundPresetId, 'custom-upload'>;
  nameEn: string;
  nameTr: string;
  descriptionEn: string;
  descriptionTr: string;
  previewCss: string;
}

export interface AccentSwatch {
  nameEn: string;
  nameTr: string;
  hex: string;
}

export const FONT_SAMPLE_SENTENCE = '¡Hola! ¿Cómo estás? Estoy aprendiendo español.';

export const CUSTOMIZATION_STORAGE_KEY = 'vocabarena_customization_v1';
export const COLOR_MODE_STORAGE_KEY = 'vocabarena_color_mode_v1';
const CUSTOM_BG_DB_NAME = 'vocabarena_customization_db';
const CUSTOM_BG_STORE_NAME = 'backgrounds';
const CUSTOM_BG_KEY = 'active-wallpaper';
export const MAX_BACKGROUND_BYTES = 8 * 1024 * 1024; // 8 MB
export const ALLOWED_IMAGE_MIME_TYPES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/gif',
  'image/avif',
]);

export const VISUAL_THEMES: ThemeMeta[] = [
  {
    id: 'osmo',
    nameEn: 'Zekimo',
    nameTr: 'Zekimo',
    taglineEn: 'Chunky · Playful · Solid',
    taglineTr: 'Tombul · Eğlenceli · Düz',
    descriptionEn:
      'Thick outlines, buttons that press down, rounded bold type. Light mode is bright, dark mode is soft charcoal.',
    descriptionTr:
      'Kalın çizgiler, basılınca içe çöken düğmeler, yuvarlak kalın yazı. Açık mod parlak, koyu mod yumuşak kömür grisi.',
    defaultFont: 'nunito',
    defaultAccent: '#F2552C',
    defaultRadius: 16,
    supportsGlass: false,
    supportsGlow: false,
    supportsRadiusControl: true,
  },
  {
    id: 'liquid-glass',
    nameEn: 'Glass',
    nameTr: 'Cam',
    taglineEn: 'Real glass · Everything see-through',
    taglineTr: 'Gerçek cam · Her şey saydam',
    descriptionEn:
      'Every surface is a pane of frosted glass with bright edges over a colourful backdrop: menus, buttons, cards and answers.',
    descriptionTr:
      'Menüler, düğmeler, kartlar ve cevaplar dahil her yüzey, renkli bir arka plan üstünde parlak kenarlı buzlu cam.',
    defaultFont: 'inter',
    defaultAccent: '#059669',
    defaultRadius: 16,
    supportsGlass: true,
    supportsGlow: false,
    supportsRadiusControl: true,
  },
  {
    id: 'frutiger-aero',
    nameEn: 'Glossy',
    nameTr: 'Parlak',
    taglineEn: 'Sky and water · Bubbly · Early-2000s',
    taglineTr: 'Gök ve su · Baloncuklu · 2000’ler',
    descriptionEn:
      'Glossy aqua, cyan, and meadow gel surfaces with flowing horizon waves, specular shine, and floating water bubbles.',
    descriptionTr:
      'Parlak aqua jel yüzeyler, akıcı ufuk dalgaları, cam yansımaları ve su damlası vurgularıyla nostaljik fütürizm.',
    defaultFont: 'nunito-sans',
    defaultAccent: '#0284c7',
    defaultRadius: 20,
    supportsGlass: true,
    supportsGlow: false,
    supportsRadiusControl: true,
  },
  {
    id: 'neon',
    nameEn: 'Neon',
    nameTr: 'Neon',
    taglineEn: 'Cyber Contrast · Luminous Edges · Tech',
    taglineTr: 'Siber Kontrast · Işıltılı Kenarlar · Teknoloji',
    descriptionEn:
      'High-contrast technological surfaces with crisp electric borders, subtle cyber-grid framing, and controlled luminous glow.',
    descriptionTr:
      'Keskin elektrik kenarlıklar, siber ızgara dokusu ve okunabilirliği koruyan ölçülü neon parlaklık.',
    defaultFont: 'space-grotesk',
    defaultAccent: '#7c3aed',
    defaultRadius: 12,
    supportsGlass: false,
    supportsGlow: true,
    supportsRadiusControl: true,
  },
  {
    id: 'retro',
    nameEn: 'Retro',
    nameTr: 'Retro',
    taglineEn: '1980s–90s Desktop · Beveled · Monospace',
    taglineTr: '1980–90’lar Masaüstü · Kabartmalı · Eş Aralıklı',
    descriptionEn:
      'Nostalgic workstation aesthetic inspired by classic desktop windows with beveled 3D borders, pixel edges, and vintage warmth.',
    descriptionTr:
      'Klasik 80’ler–90’lar masaüstü pencerelerinden ilham alan kabartmalı kenarlıklar, piksel hatlar ve nostaljik renkler.',
    defaultFont: 'space-mono',
    defaultAccent: '#b45309',
    defaultRadius: 2,
    supportsGlass: false,
    supportsGlow: false,
    supportsRadiusControl: false,
  },
  {
    id: 'chalkboard',
    nameEn: 'Chalkboard',
    nameTr: 'Kara Tahta',
    taglineEn: 'Classroom · Hand-lettered · Always dark',
    taglineTr: 'Sınıf · El yazısı · Hep koyu',
    descriptionEn: 'A green school board with chalk-white writing, dusty edges and a yellow chalk accent.',
    descriptionTr: 'Tebeşir beyazı yazılı yeşil okul tahtası, tozlu kenarlar ve sarı tebeşir vurgusu.',
    defaultFont: 'patrick-hand',
    defaultAccent: '#F4D35E',
    defaultRadius: 6,
    supportsGlass: false,
    supportsGlow: false,
    supportsRadiusControl: true,
  },
  {
    id: 'risograph',
    nameEn: 'Zine Print',
    nameTr: 'Fanzin Baskı',
    taglineEn: 'Zine print · Pink & blue ink · Grainy',
    taglineTr: 'Fanzin baskı · Pembe & mavi mürekkep · Grenli',
    descriptionEn: 'Two-colour print on rough paper, with the slightly off-register look of a hand-run printer.',
    descriptionTr: 'Pürüzlü kağıda iki renkli baskı; elle basılmış gibi hafif kaymış renkler.',
    defaultFont: 'space-grotesk',
    defaultAccent: '#FF48B0',
    defaultRadius: 4,
    supportsGlass: false,
    supportsGlow: false,
    supportsRadiusControl: true,
  },
];

export const FONT_OPTIONS: FontMeta[] = [
  {
    id: 'nunito',
    name: 'Nunito',
    cssFamily: "'Nunito', 'Nunito Sans', system-ui, -apple-system, sans-serif",
    displayCssFamily: "'Nunito', 'Nunito Sans', system-ui, -apple-system, sans-serif",
    weightsLabel: '400 · 600 · 700 · 800 · 900',
    license: 'SIL OFL 1.1',
    descriptionEn: 'Round, friendly and easy to read at a glance.',
    descriptionTr: 'Yuvarlak, samimi ve bir bakışta okunaklı.',
  },
  {
    id: 'inter',
    name: 'Inter',
    cssFamily: "'Inter', system-ui, -apple-system, sans-serif",
    displayCssFamily: "'Inter', system-ui, -apple-system, sans-serif",
    weightsLabel: '400 · 500 · 600 · 700',
    license: 'SIL OFL 1.1',
    descriptionEn: 'Clean and contemporary UI clarity.',
    descriptionTr: 'Temiz ve çağdaş arayüz netliği.',
  },
  {
    id: 'roboto',
    name: 'Roboto',
    cssFamily: "'Roboto', system-ui, -apple-system, sans-serif",
    displayCssFamily: "'Roboto', system-ui, -apple-system, sans-serif",
    weightsLabel: '400 · 500 · 600 · 700',
    license: 'SIL OFL 1.1',
    descriptionEn: 'Neutral and highly readable geometry.',
    descriptionTr: 'Nötr ve yüksek okunaklılık sunan yapı.',
  },
  {
    id: 'nunito-sans',
    name: 'Nunito Sans',
    cssFamily: "'Nunito Sans', system-ui, -apple-system, sans-serif",
    displayCssFamily: "'Nunito Sans', system-ui, -apple-system, sans-serif",
    weightsLabel: '400 · 500 · 600 · 700',
    license: 'SIL OFL 1.1',
    descriptionEn: 'Rounded and friendly proportions.',
    descriptionTr: 'Yuvarlatılmış ve sıcak harf oranları.',
  },
  {
    id: 'dm-sans',
    name: 'DM Sans',
    cssFamily: "'DM Sans', system-ui, -apple-system, sans-serif",
    displayCssFamily: "'DM Sans', system-ui, -apple-system, sans-serif",
    weightsLabel: '400 · 500 · 600 · 700',
    license: 'SIL OFL 1.1',
    descriptionEn: 'Modern and minimal low-contrast sans.',
    descriptionTr: 'Modern ve yalın düşük kontrastlı yazı tipi.',
  },
  {
    id: 'space-grotesk',
    name: 'Space Grotesk',
    cssFamily: "'Space Grotesk', system-ui, -apple-system, sans-serif",
    displayCssFamily: "'Space Grotesk', system-ui, -apple-system, sans-serif",
    weightsLabel: '400 · 500 · 600 · 700',
    license: 'SIL OFL 1.1',
    descriptionEn: 'Geometric and technological character.',
    descriptionTr: 'Geometrik ve teknolojik karakter.',
  },
  {
    id: 'space-mono',
    name: 'Space Mono',
    cssFamily: "'Space Mono', ui-monospace, SFMono-Regular, monospace",
    displayCssFamily: "'Space Mono', ui-monospace, SFMono-Regular, monospace",
    weightsLabel: '400 · 700',
    license: 'SIL OFL 1.1',
    isRetro: true,
    descriptionEn: 'Retro monospace aesthetic with sharp editorial grids.',
    descriptionTr: 'Keskin ızgara hissi veren retro eş aralıklı yazı tipi.',
  },
  {
    id: 'patrick-hand',
    name: 'Patrick Hand',
    cssFamily: "'Patrick Hand', 'Comic Neue', system-ui, sans-serif",
    displayCssFamily: "'Patrick Hand', 'Comic Neue', system-ui, sans-serif",
    weightsLabel: '400',
    license: 'SIL OFL 1.1',
    descriptionEn: 'Neat handwriting, like chalk on a board.',
    descriptionTr: 'Tahtadaki tebeşir gibi düzgün el yazısı.',
  },
];

export const ACCENT_SWATCHES: AccentSwatch[] = [
  { nameEn: 'Zekimo Coral', nameTr: 'Zekimo Mercanı', hex: '#F2552C' },
  { nameEn: 'Grape', nameTr: 'Üzüm', hex: '#8E5CF7' },
  { nameEn: 'Lime', nameTr: 'Misket', hex: '#4CB71A' },
  { nameEn: 'Emerald', nameTr: 'Zümrüt', hex: '#059669' },
  { nameEn: 'Sky Blue', nameTr: 'Gök Mavisi', hex: '#0284c7' },
  { nameEn: 'Cyber Violet', nameTr: 'Siber Mor', hex: '#7c3aed' },
  { nameEn: 'Electric Cyan', nameTr: 'Elektrik Camgöbeği', hex: '#06b6d4' },
  { nameEn: 'Neon Pink', nameTr: 'Neon Pembe', hex: '#db2777' },
  { nameEn: 'Classic Navy', nameTr: 'Klasik Lacivert', hex: '#1e40af' },
  { nameEn: 'Graphite', nameTr: 'Grafit', hex: '#3f3f46' },
  { nameEn: 'Vintage Amber', nameTr: 'Retro Kehribar', hex: '#b45309' },
  { nameEn: 'Rose', nameTr: 'Gül', hex: '#e11d48' },
];

export const BACKGROUND_PRESETS: BackgroundPresetMeta[] = [
  {
    id: 'theme-default',
    nameEn: 'Theme Signature',
    nameTr: 'Tema İmzası',
    descriptionEn: 'Matches the selected theme identity automatically.',
    descriptionTr: 'Seçili temanın özgün atmosferine otomatik uyum sağlar.',
    previewCss: 'linear-gradient(135deg, #d1fae5 0%, #e0f2fe 50%, #f1f5f9 100%)',
  },
  {
    id: 'aurora-prism',
    nameEn: 'Aurora Prism',
    nameTr: 'Aurora Prizması',
    descriptionEn: 'Layered cyan, emerald, and cool sapphire light.',
    descriptionTr: 'Katmanlı camgöbeği, zümrüt ve safir ışık geçişleri.',
    previewCss:
      'radial-gradient(circle at 20% 25%, #67e8f9 0%, transparent 55%), radial-gradient(circle at 80% 75%, #6ee7b7 0%, transparent 55%), linear-gradient(135deg, #e0f2fe 0%, #f0fdfa 100%)',
  },
  {
    id: 'aero-horizon',
    nameEn: 'Sky Horizon',
    nameTr: 'Gök Ufku',
    descriptionEn: 'Cerulean sky blending into bright sunlit aqua.',
    descriptionTr: 'Parlak gökyüzü mavisinden güneşli aqua tonuna geçiş.',
    previewCss:
      'radial-gradient(circle at 30% 20%, rgba(255,255,255,0.85) 0%, transparent 45%), linear-gradient(180deg, #38bdf8 0%, #bae6fd 52%, #a7f3d0 100%)',
  },
  {
    id: 'cyber-grid',
    nameEn: 'Cyber Pulse',
    nameTr: 'Siber Nabız',
    descriptionEn: 'Electric blue, violet, and cyan atmospheric field.',
    descriptionTr: 'Elektrik mavisi, mor ve camgöbeği teknoloji atmosferi.',
    previewCss:
      'radial-gradient(circle at 20% 20%, #06b6d4 0%, transparent 50%), radial-gradient(circle at 82% 78%, #7c3aed 0%, transparent 52%), linear-gradient(135deg, #090d1f 0%, #111827 100%)',
  },
  {
    id: 'warm-linen',
    nameEn: 'Warm Stationery',
    nameTr: 'Sıcak Kağıt',
    descriptionEn: 'Restrained ivory parchment and subtle studio warmth.',
    descriptionTr: 'Ölçülü fildişi kağıt tonu ve sakin çalışma sıcaklığı.',
    previewCss: 'linear-gradient(145deg, #faf7f0 0%, #f1ece1 55%, #e7dfd0 100%)',
  },
  {
    id: 'retro-crt',
    nameEn: 'Vintage Workstation',
    nameTr: 'Klasik Masaüstü',
    descriptionEn: 'Classic 1990s putty-gray and deep terminal navy tones.',
    descriptionTr: '1990’lar masaüstü beji ve koyu terminal laciverti.',
    previewCss: 'linear-gradient(145deg, #dcd7c9 0%, #c8c1b0 55%, #b5ad99 100%)',
  },
  {
    id: 'midnight-depth',
    nameEn: 'Midnight Depth',
    nameTr: 'Gece Derinliği',
    descriptionEn: 'Deep oceanic slate with quiet luminous teal highlights.',
    descriptionTr: 'Sakin turkuaz ışık yansımalı derin okyanus gecesi.',
    previewCss:
      'radial-gradient(circle at 25% 25%, #0e7490 0%, transparent 55%), radial-gradient(circle at 80% 80%, #065f46 0%, transparent 55%), linear-gradient(135deg, #0f172a 0%, #082f49 100%)',
  },
];

export function getThemeMeta(themeId: VisualThemeId): ThemeMeta {
  return VISUAL_THEMES.find((t) => t.id === themeId) ?? VISUAL_THEMES[0];
}

export function getThemeDefaultFont(themeId: VisualThemeId): FontFamilyId {
  return getThemeMeta(themeId).defaultFont;
}

export function detectSystemReducedMotion(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return false;
  }
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/** The look a new visitor gets. */
export const DEFAULT_THEME_ID: VisualThemeId = 'liquid-glass';
/** Earlier defaults; people still on one of them are moved to the new default once (see ThemeContext). */
export const PREVIOUS_DEFAULT_THEME_IDS: VisualThemeId[] = ['frutiger-aero', 'risograph'];

export function getDefaultCustomization(): CustomizationSettings {
  const defaultTheme = VISUAL_THEMES.find((theme) => theme.id === DEFAULT_THEME_ID) ?? VISUAL_THEMES[0];
  return {
    visualTheme: defaultTheme.id,
    fontFamily: defaultTheme.defaultFont,
    fontOverride: false,
    accentColor: defaultTheme.defaultAccent,
    glassOpacity: 78,
    blurIntensity: 16,
    glowIntensity: 70,
    borderRadius: defaultTheme.defaultRadius,
    animationsEnabled: !detectSystemReducedMotion(),
    backgroundPreset: 'theme-default',
    hasCustomBackground: false,
  };
}

export function clampNumber(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.min(max, Math.max(min, Math.round(value)));
}

export function normalizeHexColor(input: string, fallback = '#059669'): string {
  const trimmed = input.trim();
  if (/^#[0-9a-fA-F]{6}$/.test(trimmed)) return trimmed.toLowerCase();
  if (/^#[0-9a-fA-F]{3}$/.test(trimmed)) {
    const [, r, g, b] = trimmed;
    return `#${r}${r}${g}${g}${b}${b}`.toLowerCase();
  }
  return fallback;
}

export function hexToRgb(hex: string): { r: number; g: number; b: number } {
  const normalized = normalizeHexColor(hex);
  const num = parseInt(normalized.slice(1), 16);
  return {
    r: (num >> 16) & 255,
    g: (num >> 8) & 255,
    b: num & 255,
  };
}

export function darkenHex(hex: string, amount = 0.16): string {
  const { r, g, b } = hexToRgb(hex);
  const factor = Math.max(0, Math.min(1, 1 - amount));
  const toHex = (n: number) => Math.round(n * factor).toString(16).padStart(2, '0');
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
}

export function lightenHex(hex: string, amount = 0.2): string {
  const { r, g, b } = hexToRgb(hex);
  const mix = (n: number) => Math.round(n + (255 - n) * Math.max(0, Math.min(1, amount)));
  const toHex = (n: number) => mix(n).toString(16).padStart(2, '0');
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
}

/** WCAG relative luminance contrast selector so accent buttons remain readable */
export function computeContrastForeground(hex: string): '#ffffff' | '#0f172a' {
  const { r, g, b } = hexToRgb(hex);
  const srgb = [r, g, b].map((v) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
  });
  const lum = 0.2126 * srgb[0] + 0.7152 * srgb[1] + 0.0722 * srgb[2];
  return lum > 0.42 ? '#0f172a' : '#ffffff';
}

export function loadSavedColorMode(fallback: ThemeMode = 'light'): ThemeMode {
  if (typeof localStorage === 'undefined') return fallback;
  try {
    const raw = localStorage.getItem(COLOR_MODE_STORAGE_KEY);
    if (raw === 'light' || raw === 'dark') return raw;
    // Check workspace fallback if initial load
    const wsRaw = localStorage.getItem('vocabarena_workspace_v1');
    if (wsRaw) {
      const ws = JSON.parse(wsRaw) as {
        activeUserId?: string;
        profiles?: Record<string, { theme?: string }>;
      };
      const tMode = ws?.activeUserId ? ws.profiles?.[ws.activeUserId]?.theme : undefined;
      if (tMode === 'light' || tMode === 'dark') return tMode;
    }
  } catch {
    // Ignore storage read failure
  }
  return fallback;
}

export function saveColorMode(mode: ThemeMode): void {
  if (typeof localStorage === 'undefined') return;
  try {
    localStorage.setItem(COLOR_MODE_STORAGE_KEY, mode);
  } catch {
    // Ignore storage write failure
  }
}

export function loadCustomizationSettings(): CustomizationSettings {
  const fallback = getDefaultCustomization();
  if (typeof localStorage === 'undefined') return fallback;
  try {
    const raw = localStorage.getItem(CUSTOMIZATION_STORAGE_KEY);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as Partial<CustomizationSettings>;

    const validThemes = new Set<VisualThemeId>([
      'osmo',
      'liquid-glass',
      'frutiger-aero',
      'neon',
      'retro',
      'chalkboard',
      'risograph',
    ]);
    const validFonts = new Set<FontFamilyId>([
      'nunito',
      'inter',
      'roboto',
      'nunito-sans',
      'dm-sans',
      'space-grotesk',
      'space-mono',
      'patrick-hand',
    ]);
    const validPresets = new Set<BackgroundPresetId>([
      'theme-default',
      'aurora-prism',
      'aero-horizon',
      'cyber-grid',
      'warm-linen',
      'retro-crt',
      'midnight-depth',
      'custom-upload',
    ]);

    const visualTheme = validThemes.has(parsed.visualTheme as VisualThemeId)
      ? (parsed.visualTheme as VisualThemeId)
      : fallback.visualTheme;

    const themeDefaultFont = getThemeDefaultFont(visualTheme);
    const fontOverride = typeof parsed.fontOverride === 'boolean' ? parsed.fontOverride : false;
    const parsedFont = validFonts.has(parsed.fontFamily as FontFamilyId)
      ? (parsed.fontFamily as FontFamilyId)
      : themeDefaultFont;

    const fontFamily = fontOverride ? parsedFont : themeDefaultFont;

    const backgroundPreset = validPresets.has(parsed.backgroundPreset as BackgroundPresetId)
      ? (parsed.backgroundPreset as BackgroundPresetId)
      : 'theme-default';

    const themeMeta = getThemeMeta(visualTheme);

    return {
      visualTheme,
      fontFamily,
      fontOverride,
      accentColor: normalizeHexColor(String(parsed.accentColor ?? ''), themeMeta.defaultAccent),
      glassOpacity: clampNumber(Number(parsed.glassOpacity ?? fallback.glassOpacity), 25, 95),
      blurIntensity: clampNumber(Number(parsed.blurIntensity ?? fallback.blurIntensity), 0, 30),
      glowIntensity: clampNumber(Number(parsed.glowIntensity ?? fallback.glowIntensity), 0, 100),
      borderRadius: clampNumber(Number(parsed.borderRadius ?? themeMeta.defaultRadius), 0, 28),
      animationsEnabled:
        typeof parsed.animationsEnabled === 'boolean'
          ? parsed.animationsEnabled
          : fallback.animationsEnabled,
      backgroundPreset,
      hasCustomBackground: Boolean(parsed.hasCustomBackground),
    };
  } catch {
    return fallback;
  }
}

export function saveCustomizationSettings(settings: CustomizationSettings): void {
  if (typeof localStorage === 'undefined') return;
  try {
    localStorage.setItem(CUSTOMIZATION_STORAGE_KEY, JSON.stringify(settings));
  } catch {
    // Ignore storage quota errors cleanly
  }
}

export function applyCustomizationToDom(
  settings: CustomizationSettings,
  systemReducedMotion = false,
  colorMode?: ThemeMode,
): void {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  const fontMeta = FONT_OPTIONS.find((f) => f.id === settings.fontFamily) ?? FONT_OPTIONS[0];
  const themeMeta = getThemeMeta(settings.visualTheme);
  const { r, g, b } = hexToRgb(settings.accentColor);
  const effectiveAnimations = settings.animationsEnabled && !systemReducedMotion;

  if (colorMode) {
    // Chalkboard and Neon are always dark, whatever the light/dark switch says
  root.classList.toggle(
      'dark',
      colorMode === 'dark' ||
        settings.visualTheme === 'chalkboard' ||
        settings.visualTheme === 'neon',
    );
  }

  root.setAttribute('data-va-theme', settings.visualTheme);
  root.setAttribute('data-va-font', settings.fontFamily);
  root.setAttribute('data-va-animations', effectiveAnimations ? 'on' : 'off');

  root.style.setProperty('--va-font-sans', fontMeta.cssFamily);
  root.style.setProperty('--va-font-display', fontMeta.displayCssFamily);
  root.style.setProperty('--font-sans', fontMeta.cssFamily);
  root.style.setProperty('--font-display', fontMeta.displayCssFamily);

  root.style.setProperty('--va-accent', settings.accentColor);
  root.style.setProperty('--va-accent-hover', darkenHex(settings.accentColor, 0.14));
  root.style.setProperty('--va-accent-light', lightenHex(settings.accentColor, 0.25));
  root.style.setProperty('--va-accent-soft', `rgba(${r}, ${g}, ${b}, 0.14)`);
  root.style.setProperty('--va-accent-border', `rgba(${r}, ${g}, ${b}, 0.45)`);
  root.style.setProperty('--va-accent-rgb', `${r}, ${g}, ${b}`);
  root.style.setProperty('--va-accent-contrast', computeContrastForeground(settings.accentColor));

  const alpha = (settings.glassOpacity / 100).toFixed(2);
  const insetAlpha = Math.max(0.2, Math.min(0.92, settings.glassOpacity / 100 - 0.08)).toFixed(2);
  root.style.setProperty('--va-glass-alpha', alpha);
  root.style.setProperty('--va-glass-inset-alpha', insetAlpha);
  root.style.setProperty('--va-blur', themeMeta.supportsGlass ? `${settings.blurIntensity}px` : '0px');
  root.style.setProperty('--va-glow-factor', (settings.glowIntensity / 100).toFixed(2));

  const effectiveRadius = themeMeta.supportsRadiusControl ? settings.borderRadius : themeMeta.defaultRadius;
  root.style.setProperty('--va-radius', `${effectiveRadius}px`);
  root.style.setProperty(
    '--va-radius-sm',
    `${effectiveRadius === 0 ? 0 : Math.max(2, Math.round(effectiveRadius * 0.62))}px`,
  );
  root.style.setProperty(
    '--va-radius-xs',
    `${effectiveRadius === 0 ? 0 : Math.max(2, Math.round(effectiveRadius * 0.42))}px`,
  );
}

export function validateBackgroundImageFile(file: File): { ok: true } | { ok: false; reason: 'type' | 'size' } {
  const mime = file.type.toLowerCase();
  const hasValidExt = /\.(jpe?g|png|webp|gif|avif)$/i.test(file.name);
  if (!ALLOWED_IMAGE_MIME_TYPES.has(mime) && !(mime === '' && hasValidExt)) {
    return { ok: false, reason: 'type' };
  }
  if (file.size <= 0 || file.size > MAX_BACKGROUND_BYTES) {
    return { ok: false, reason: 'size' };
  }
  return { ok: true };
}

export interface StoredBackgroundRecord {
  data: ArrayBuffer;
  mimeType: string;
  fileName: string;
  size: number;
  updatedAt: string;
}

function openCustomizationDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB unavailable'));
      return;
    }
    const req = indexedDB.open(CUSTOM_BG_DB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(CUSTOM_BG_STORE_NAME)) {
        db.createObjectStore(CUSTOM_BG_STORE_NAME);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function saveBackgroundImageToIdb(file: File): Promise<StoredBackgroundRecord> {
  const data = await file.arrayBuffer();
  const mimeType = file.type || 'image/png';
  const record: StoredBackgroundRecord = {
    data,
    mimeType,
    fileName: file.name,
    size: file.size,
    updatedAt: new Date().toISOString(),
  };
  const db = await openCustomizationDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(CUSTOM_BG_STORE_NAME, 'readwrite');
    const store = tx.objectStore(CUSTOM_BG_STORE_NAME);
    store.put(record, CUSTOM_BG_KEY);
    tx.oncomplete = () => {
      db.close();
      resolve(record);
    };
    tx.onerror = () => {
      db.close();
      reject(tx.error);
    };
  });
}

export async function loadBackgroundImageFromIdb(): Promise<StoredBackgroundRecord | null> {
  if (typeof indexedDB === 'undefined') return null;
  try {
    const db = await openCustomizationDb();
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(CUSTOM_BG_STORE_NAME, 'readonly');
      const store = tx.objectStore(CUSTOM_BG_STORE_NAME);
      const req = store.get(CUSTOM_BG_KEY);
      req.onsuccess = () => {
        db.close();
        resolve((req.result as StoredBackgroundRecord | undefined) ?? null);
      };
      req.onerror = () => {
        db.close();
        reject(req.error);
      };
    });
  } catch {
    return null;
  }
}

export async function removeBackgroundImageFromIdb(): Promise<void> {
  if (typeof indexedDB === 'undefined') return;
  try {
    const db = await openCustomizationDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(CUSTOM_BG_STORE_NAME, 'readwrite');
      const store = tx.objectStore(CUSTOM_BG_STORE_NAME);
      store.delete(CUSTOM_BG_KEY);
      tx.oncomplete = () => {
        db.close();
        resolve();
      };
      tx.onerror = () => {
        db.close();
        reject(tx.error);
      };
    });
  } catch {
    // Ignore IDB errors
  }
}
