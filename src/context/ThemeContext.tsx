import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import type { ThemeMode } from '../types/vocab';

const THEME_LOOK_RESET_KEY = 'osmo_theme_look_reset_v1';
const DEFAULT_THEME_MOVE_KEY = 'osmo_default_theme_v3';
import {
  applyCustomizationToDom,
  clampNumber,
  detectSystemReducedMotion,
  getDefaultCustomization,
  PREVIOUS_DEFAULT_THEME_IDS,
  getThemeDefaultFont,
  getThemeMeta,
  loadBackgroundImageFromIdb,
  loadCustomizationSettings,
  loadSavedColorMode,
  normalizeHexColor,
  removeBackgroundImageFromIdb,
  saveBackgroundImageToIdb,
  saveColorMode,
  saveCustomizationSettings,
  validateBackgroundImageFile,
  VISUAL_THEMES,
  type BackgroundPresetId,
  type CustomizationSettings,
  type FontFamilyId,
  type VisualThemeId,
} from '../lib/customization';

export interface CustomBackgroundMeta {
  fileName: string;
  size: number;
  mimeType: string;
}

interface ThemeContextValue {
  settings: CustomizationSettings;
  colorMode: ThemeMode;
  themeDefaultFont: FontFamilyId;
  isFontOverridden: boolean;
  customBackgroundUrl: string | null;
  customBackgroundMeta: CustomBackgroundMeta | null;
  systemReducedMotion: boolean;
  effectiveAnimations: boolean;
  setColorMode: (mode: ThemeMode) => void;
  toggleColorMode: () => void;
  setVisualTheme: (theme: VisualThemeId) => void;
  setFontFamily: (font: FontFamilyId) => void;
  restoreThemeDefaultFont: () => void;
  setAccentColor: (hex: string) => void;
  setGlassOpacity: (opacity: number) => void;
  setBlurIntensity: (blur: number) => void;
  setGlowIntensity: (glow: number) => void;
  setBorderRadius: (radius: number) => void;
  setAnimationsEnabled: (enabled: boolean) => void;
  setBackgroundPreset: (preset: BackgroundPresetId) => void;
  uploadCustomBackground: (file: File) => Promise<{ ok: true } | { ok: false; error: 'type' | 'size' | 'io' }>;
  removeCustomBackground: () => Promise<void>;
  resetToDefaults: () => Promise<void>;
}

const ThemeContext = createContext<ThemeContextValue | null>(null);

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [settings, setSettings] = useState<CustomizationSettings>(() => {
    let loaded = loadCustomizationSettings();
    // One-time: the default look changed. Anyone still on the old default gets the new one;
    // they can switch back in Settings and it stays.
    try {
      if (typeof localStorage !== 'undefined' && !localStorage.getItem(DEFAULT_THEME_MOVE_KEY)) {
        localStorage.setItem(DEFAULT_THEME_MOVE_KEY, '1');
        if (PREVIOUS_DEFAULT_THEME_IDS.includes(loaded.visualTheme) && loaded.backgroundPreset !== 'custom-upload') {
          const defaults = getDefaultCustomization();
          loaded = {
            ...defaults,
            animationsEnabled: loaded.animationsEnabled,
            fontOverride: loaded.fontOverride,
            fontFamily: loaded.fontOverride ? loaded.fontFamily : defaults.fontFamily,
          };
          saveCustomizationSettings(loaded);
        }
      }
    } catch {
      // storage blocked: keep what we loaded
    }
    // One-time: bring back each theme's own background, colours and glass for people whose
    // saved tweaks were hiding them (bubbles, paper texture, colour blobs).
    try {
      if (typeof localStorage !== 'undefined' && !localStorage.getItem(THEME_LOOK_RESET_KEY)) {
        localStorage.setItem(THEME_LOOK_RESET_KEY, '1');
        const defaults = getDefaultCustomization();
        const meta = getThemeMeta(loaded.visualTheme);
        return {
          ...loaded,
          accentColor: meta.defaultAccent,
          borderRadius: meta.defaultRadius,
          glassOpacity: defaults.glassOpacity,
          blurIntensity: defaults.blurIntensity,
          glowIntensity: defaults.glowIntensity,
          backgroundPreset: loaded.backgroundPreset === 'custom-upload' ? loaded.backgroundPreset : 'theme-default',
        };
      }
    } catch {
      // storage blocked: keep what we loaded
    }
    return loaded;
  });
  const [colorMode, setColorModeState] = useState<ThemeMode>(() => loadSavedColorMode('light'));
  const [systemReducedMotion, setSystemReducedMotion] = useState<boolean>(() =>
    detectSystemReducedMotion(),
  );
  const [customBackgroundUrl, setCustomBackgroundUrl] = useState<string | null>(null);
  const [customBackgroundMeta, setCustomBackgroundMeta] = useState<CustomBackgroundMeta | null>(null);
  const objectUrlRef = useRef<string | null>(null);

  const replaceObjectUrl = useCallback((nextUrl: string | null) => {
    if (objectUrlRef.current && objectUrlRef.current !== nextUrl) {
      URL.revokeObjectURL(objectUrlRef.current);
    }
    objectUrlRef.current = nextUrl;
    setCustomBackgroundUrl(nextUrl);
  }, []);

  // Listen to OS/browser prefers-reduced-motion changes
  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    const mql = window.matchMedia('(prefers-reduced-motion: reduce)');
    const onChange = (e: MediaQueryListEvent) => setSystemReducedMotion(e.matches);
    setSystemReducedMotion(mql.matches);
    mql.addEventListener('change', onChange);
    return () => mql.removeEventListener('change', onChange);
  }, []);

  // Sync CSS custom properties, data attributes, dark class, and localStorage
  useEffect(() => {
    applyCustomizationToDom(settings, systemReducedMotion, colorMode);
    saveCustomizationSettings(settings);
    saveColorMode(colorMode);
  }, [settings, systemReducedMotion, colorMode]);

  // Hydrate custom background image from IndexedDB on startup
  useEffect(() => {
    let cancelled = false;
    (async () => {
      const record = await loadBackgroundImageFromIdb();
      if (cancelled) return;
      if (record) {
        const blob = new Blob([record.data], { type: record.mimeType });
        const url = URL.createObjectURL(blob);
        replaceObjectUrl(url);
        setCustomBackgroundMeta({
          fileName: record.fileName,
          size: record.size,
          mimeType: record.mimeType,
        });
        setSettings((prev) =>
          prev.hasCustomBackground ? prev : { ...prev, hasCustomBackground: true },
        );
      } else {
        setSettings((prev) => {
          if (!prev.hasCustomBackground && prev.backgroundPreset !== 'custom-upload') return prev;
          return {
            ...prev,
            hasCustomBackground: false,
            backgroundPreset:
              prev.backgroundPreset === 'custom-upload' ? 'theme-default' : prev.backgroundPreset,
          };
        });
      }
    })();

    return () => {
      cancelled = true;
      if (objectUrlRef.current) {
        URL.revokeObjectURL(objectUrlRef.current);
        objectUrlRef.current = null;
      }
    };
  }, [replaceObjectUrl]);

  const setColorMode = useCallback((mode: ThemeMode) => {
    setColorModeState(mode);
  }, []);

  const toggleColorMode = useCallback(() => {
    setColorModeState((prev) => (prev === 'dark' ? 'light' : 'dark'));
  }, []);

  const setVisualTheme = useCallback((visualTheme: VisualThemeId) => {
    setSettings((prev) => {
      const defaultAccents = new Set(VISUAL_THEMES.map((t) => t.defaultAccent.toLowerCase()));
      const defaultRadii = new Set(VISUAL_THEMES.map((t) => t.defaultRadius));
      const nextThemeMeta = getThemeMeta(visualTheme);

      const shouldAdoptSignatureAccent = defaultAccents.has(prev.accentColor.toLowerCase());
      const shouldAdoptThemeRadius = defaultRadii.has(prev.borderRadius);

      // Picking a theme shows its full look: its own background art, colours and glass.
      // (A photo you uploaded as the background stays.)
      const defaults = getDefaultCustomization();
      void shouldAdoptSignatureAccent;
      void shouldAdoptThemeRadius;
      return {
        ...prev,
        visualTheme,
        // Automatically pair with theme's default font unless user manually overrode typography
        fontFamily: prev.fontOverride ? prev.fontFamily : nextThemeMeta.defaultFont,
        accentColor: nextThemeMeta.defaultAccent,
        borderRadius: nextThemeMeta.defaultRadius,
        glassOpacity: defaults.glassOpacity,
        blurIntensity: defaults.blurIntensity,
        glowIntensity: defaults.glowIntensity,
        backgroundPreset: prev.backgroundPreset === 'custom-upload' ? prev.backgroundPreset : 'theme-default',
      };
    });
  }, []);

  const setFontFamily = useCallback((fontFamily: FontFamilyId) => {
    setSettings((prev) => ({
      ...prev,
      fontFamily,
      fontOverride: true,
    }));
  }, []);

  const restoreThemeDefaultFont = useCallback(() => {
    setSettings((prev) => ({
      ...prev,
      fontOverride: false,
      fontFamily: getThemeDefaultFont(prev.visualTheme),
    }));
  }, []);

  const setAccentColor = useCallback((hex: string) => {
    setSettings((prev) => ({
      ...prev,
      accentColor: normalizeHexColor(hex, prev.accentColor),
    }));
  }, []);

  const setGlassOpacity = useCallback((opacity: number) => {
    setSettings((prev) => ({ ...prev, glassOpacity: clampNumber(opacity, 25, 95) }));
  }, []);

  const setBlurIntensity = useCallback((blur: number) => {
    setSettings((prev) => ({ ...prev, blurIntensity: clampNumber(blur, 0, 30) }));
  }, []);

  const setGlowIntensity = useCallback((glow: number) => {
    setSettings((prev) => ({ ...prev, glowIntensity: clampNumber(glow, 0, 100) }));
  }, []);

  const setBorderRadius = useCallback((radius: number) => {
    setSettings((prev) => ({ ...prev, borderRadius: clampNumber(radius, 0, 28) }));
  }, []);

  const setAnimationsEnabled = useCallback((animationsEnabled: boolean) => {
    setSettings((prev) => ({ ...prev, animationsEnabled }));
  }, []);

  const setBackgroundPreset = useCallback((backgroundPreset: BackgroundPresetId) => {
    setSettings((prev) => ({ ...prev, backgroundPreset }));
  }, []);

  const uploadCustomBackground = useCallback(
    async (file: File): Promise<{ ok: true } | { ok: false; error: 'type' | 'size' | 'io' }> => {
      const check = validateBackgroundImageFile(file);
      if (check.ok === false) {
        return { ok: false, error: check.reason };
      }
      try {
        const saved = await saveBackgroundImageToIdb(file);
        const blob = new Blob([saved.data], { type: saved.mimeType });
        const url = URL.createObjectURL(blob);
        replaceObjectUrl(url);
        setCustomBackgroundMeta({
          fileName: saved.fileName,
          size: saved.size,
          mimeType: saved.mimeType,
        });
        setSettings((prev) => ({
          ...prev,
          hasCustomBackground: true,
          backgroundPreset: 'custom-upload',
        }));
        return { ok: true };
      } catch {
        return { ok: false, error: 'io' };
      }
    },
    [replaceObjectUrl],
  );

  const removeCustomBackground = useCallback(async () => {
    await removeBackgroundImageFromIdb();
    replaceObjectUrl(null);
    setCustomBackgroundMeta(null);
    setSettings((prev) => ({
      ...prev,
      hasCustomBackground: false,
      backgroundPreset: prev.backgroundPreset === 'custom-upload' ? 'theme-default' : prev.backgroundPreset,
    }));
  }, [replaceObjectUrl]);

  const resetToDefaults = useCallback(async () => {
    await removeBackgroundImageFromIdb();
    replaceObjectUrl(null);
    setCustomBackgroundMeta(null);
    setSettings(getDefaultCustomization());
  }, [replaceObjectUrl]);

  const themeDefaultFont = getThemeDefaultFont(settings.visualTheme);

  const value = useMemo<ThemeContextValue>(
    () => ({
      settings,
      colorMode,
      themeDefaultFont,
      isFontOverridden: settings.fontOverride,
      customBackgroundUrl,
      customBackgroundMeta,
      systemReducedMotion,
      effectiveAnimations: settings.animationsEnabled && !systemReducedMotion,
      setColorMode,
      toggleColorMode,
      setVisualTheme,
      setFontFamily,
      restoreThemeDefaultFont,
      setAccentColor,
      setGlassOpacity,
      setBlurIntensity,
      setGlowIntensity,
      setBorderRadius,
      setAnimationsEnabled,
      setBackgroundPreset,
      uploadCustomBackground,
      removeCustomBackground,
      resetToDefaults,
    }),
    [
      settings,
      colorMode,
      themeDefaultFont,
      customBackgroundUrl,
      customBackgroundMeta,
      systemReducedMotion,
      setColorMode,
      toggleColorMode,
      setVisualTheme,
      setFontFamily,
      restoreThemeDefaultFont,
      setAccentColor,
      setGlassOpacity,
      setBlurIntensity,
      setGlowIntensity,
      setBorderRadius,
      setAnimationsEnabled,
      setBackgroundPreset,
      uploadCustomBackground,
      removeCustomBackground,
      resetToDefaults,
    ],
  );

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useThemeCustomization(): ThemeContextValue {
  const ctx = useContext(ThemeContext);
  if (!ctx) {
    throw new Error('useThemeCustomization must be used within ThemeProvider');
  }
  return ctx;
}
