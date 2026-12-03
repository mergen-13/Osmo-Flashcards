import { useEffect, useState } from 'react';
import type { Session } from '@supabase/supabase-js';
import { LogOut, Mail, Moon, Settings, Sun, Trash2, X } from 'lucide-react';
import type {
  PrivacySettings,
  ThemeMode,
  UiLanguage,
  UserProfile,
} from '../types/vocab';
import { t } from '../lib/i18n';
import { appleSignInAvailable, cloudEnabled, deleteMyAccount, signInWithApple, signInWithEmail, signInWithGoogle, signOut } from '../lib/cloud';

interface AuthProfileModalProps {
  isOpen: boolean;
  onClose: () => void;
  profile: UserProfile;
  uiLang: UiLanguage;
  theme: ThemeMode;
  localProfiles: UserProfile[];
  onSwitchLocalProfile: (userId: string) => void;
  onCreateLocalProfile: (username: string, displayName: string) => void;
  onUpdatePreferences: (updates: {
    display_name: string;
    ui_language: UiLanguage;
    theme: ThemeMode;
    privacy_settings: PrivacySettings;
  }) => Promise<void>;
  onOpenAdmin?: () => void;
  onOpenSettings?: () => void;
  session?: Session | null;
}

export function AuthProfileModal({
  isOpen,
  onClose,
  profile,
  uiLang,
  theme,
  localProfiles,
  onSwitchLocalProfile,
  onCreateLocalProfile,
  onUpdatePreferences,
  onOpenAdmin,
  onOpenSettings,
  session = null,
}: AuthProfileModalProps) {
  const [email, setEmail] = useState('');
  const [authMsg, setAuthMsg] = useState<string | null>(null);
  const [authBusy, setAuthBusy] = useState(false);
  // "Continue with Apple" shows up once it is switched on in Supabase
  const [appleOn, setAppleOn] = useState(false);
  useEffect(() => {
    let alive = true;
    void appleSignInAvailable().then((on) => alive && setAppleOn(on));
    return () => {
      alive = false;
    };
  }, []);
  const [displayName, setDisplayName] = useState(profile.display_name);
  const [privacy, setPrivacy] = useState<PrivacySettings>(profile.privacy_settings);
  const [localUsername, setLocalUsername] = useState('');
  const [localDisplayName, setLocalDisplayName] = useState('');
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  if (!isOpen) return null;

  const handleSavePrefs = async () => {
    await onUpdatePreferences({
      display_name: displayName.trim() || profile.display_name,
      ui_language: uiLang,
      theme,
      privacy_settings: privacy,
    });
    setStatusMsg(t(uiLang, 'Preferences saved.', 'Tercihler kaydedildi.'));
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-label={t(uiLang, 'Account and Preferences', 'Hesap ve Tercihler')}
    >
      <div className="va-modal max-h-[90vh] w-full max-w-xl overflow-y-auto p-6 shadow-xl">
        <div className="flex items-center justify-between border-b border-slate-100 pb-4 dark:border-slate-800">
          <div>
            <h2 className="font-display text-lg font-bold text-slate-900 dark:text-slate-100">
              {t(uiLang, 'Your account', 'Hesabın')}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {session
                ? t(uiLang, 'Progress syncs to your account', 'İlerlemen hesabına eşitlenir')
                : t(uiLang, 'Saved on this device', 'Bu cihazda kayıtlı')}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            aria-label={t(uiLang, 'Close', 'Kapat')}
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="mt-5 space-y-6">
          {/* Optional account */}
          <div className="va-inset space-y-3 p-4">
            {!cloudEnabled ? (
              <p className="text-sm text-slate-600 dark:text-slate-300">
                {t(
                  uiLang,
                  'You’re studying as a guest — no account needed. Accounts for syncing between devices and publishing decks are coming soon.',
                  'Misafir olarak çalışıyorsun — hesap gerekmiyor. Cihazlar arası eşitleme ve deste yayınlamak için hesaplar yakında geliyor.',
                )}
              </p>
            ) : session ? (
              <div className="flex flex-wrap items-center justify-between gap-3">
                <p className="text-sm text-slate-700 dark:text-slate-200">
                  {t(uiLang, 'Signed in as', 'Giriş yapıldı:')}{' '}
                  <strong>{session.user.email}</strong>
                </p>
                <button
                  type="button"
                  onClick={() => void signOut()}
                  className="va-btn-secondary inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold cursor-pointer"
                >
                  <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
                  {t(uiLang, 'Sign out', 'Çıkış yap')}
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    const ok = window.confirm(
                      t(
                        uiLang,
                        'Delete your account? Your synced progress, published decks, ratings and pictures will be removed for good. Progress on this device stays.',
                        'Hesabın silinsin mi? Eşitlenen ilerlemen, yayınladığın desteler, puanların ve resimlerin kalıcı olarak silinir. Bu cihazdaki ilerleme kalır.',
                      ),
                    );
                    if (!ok) return;
                    try {
                      await deleteMyAccount();
                      setAuthMsg(t(uiLang, 'Your account was deleted.', 'Hesabın silindi.'));
                    } catch (err) {
                      setAuthMsg((err as Error).message);
                    }
                  }}
                  className="inline-flex w-full items-center gap-1.5 text-xs font-semibold text-rose-600 hover:underline cursor-pointer"
                >
                  <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  {t(uiLang, 'Delete account', 'Hesabı sil')}
                </button>
                {authMsg && <p className="w-full text-xs text-slate-600 dark:text-slate-300">{authMsg}</p>}
              </div>
            ) : (
              <>
                <p className="text-sm text-slate-600 dark:text-slate-300">
                  {t(
                    uiLang,
                    'An account is optional. Sign in to keep your progress on every device and to publish your own decks.',
                    'Hesap isteğe bağlı. İlerlemeni her cihazda görmek ve kendi destelerini yayınlamak için giriş yap.',
                  )}
                </p>
                <button
                  type="button"
                  onClick={() => void signInWithGoogle().catch((err: Error) => setAuthMsg(err.message))}
                  className="va-btn-primary inline-flex w-full items-center justify-center gap-2 px-3 py-2.5 text-sm font-bold cursor-pointer"
                >
                  <svg viewBox="0 0 48 48" className="h-4 w-4 rounded-full bg-white p-[1px]" aria-hidden="true">
                    <path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z" />
                    <path fill="#FF3D00" d="M6.3 14.7l6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" />
                    <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-7.9l-6.5 5C9.5 39.6 16.2 44 24 44z" />
                    <path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z" />
                  </svg>
                  {t(uiLang, 'Continue with Google', 'Google ile devam et')}
                </button>
                {appleOn && (
                  <button
                    type="button"
                    onClick={() => void signInWithApple().catch((err: Error) => setAuthMsg(err.message))}
                    className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-black px-3 py-2.5 text-sm font-bold text-white cursor-pointer dark:bg-white dark:text-black"
                  >
                    {t(uiLang, 'Continue with Apple', 'Apple ile devam et')}
                  </button>
                )}
                <p className="text-center text-xs text-slate-400">{t(uiLang, 'or with your email', 'ya da e-postanla')}</p>
                <form
                  className="flex gap-2"
                  onSubmit={async (e) => {
                    e.preventDefault();
                    if (!email.includes('@')) return;
                    setAuthBusy(true);
                    try {
                      await signInWithEmail(email.trim());
                      setAuthMsg(t(uiLang, 'Check your inbox for a sign-in link.', 'Giriş bağlantısı için e-postanı kontrol et.'));
                    } catch (err) {
                      setAuthMsg((err as Error).message);
                    } finally {
                      setAuthBusy(false);
                    }
                  }}
                >
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder={t(uiLang, 'you@example.com', 'sen@ornek.com')}
                    className="va-input min-w-0 flex-1 px-3 py-2 text-sm"
                    autoComplete="email"
                  />
                  <button
                    type="submit"
                    disabled={authBusy}
                    className="va-btn-primary inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold disabled:opacity-50 cursor-pointer"
                  >
                    <Mail className="h-3.5 w-3.5" aria-hidden="true" />
                    {t(uiLang, 'Email me a link', 'Bağlantı gönder')}
                  </button>
                </form>
                {authMsg && <p className="text-xs text-slate-600 dark:text-slate-300">{authMsg}</p>}
                <p className="text-[11px] text-slate-500">
                  {t(uiLang, 'By continuing you agree to the ', 'Devam ederek ')}
                  <a href={`${import.meta.env.BASE_URL}terms.html`} className="underline" target="_blank" rel="noreferrer">
                    {t(uiLang, 'Terms', 'Koşulları')}
                  </a>
                  {t(uiLang, ' and ', ' ve ')}
                  <a href={`${import.meta.env.BASE_URL}privacy.html`} className="underline" target="_blank" rel="noreferrer">
                    {t(uiLang, 'Privacy policy', 'Gizlilik politikasını')}
                  </a>
                  {t(uiLang, '.', ' kabul etmiş olursun.')}
                </p>
              </>
            )}
          </div>

          {/* Display Language & Light/Dark Theme */}
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <span className="block text-xs font-semibold text-slate-600 dark:text-slate-400">
                {t(uiLang, 'Interface Language', 'Arayüz Dili')}
              </span>
              <div className="mt-1.5 flex rounded-lg bg-slate-100 p-1 dark:bg-slate-800">
                {(['en', 'tr'] as UiLanguage[]).map((lang) => (
                  <button
                    key={lang}
                    type="button"
                    onClick={() =>
                      void onUpdatePreferences({
                        display_name: displayName,
                        ui_language: lang,
                        theme,
                        privacy_settings: privacy,
                      })
                    }
                    className={`flex-1 rounded-md py-1.5 text-xs font-semibold cursor-pointer ${
                      uiLang === lang
                        ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-950 dark:text-slate-100'
                        : 'text-slate-600 dark:text-slate-400'
                    }`}
                  >
                    {lang === 'en' ? 'English' : 'Türkçe'}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <span className="block text-xs font-semibold text-slate-600 dark:text-slate-400">
                {t(uiLang, 'Appearance Theme', 'Görünüm Teması')}
              </span>
              <div className="mt-1.5 flex rounded-lg bg-slate-100 p-1 dark:bg-slate-800">
                <button
                  type="button"
                  onClick={() =>
                    void onUpdatePreferences({
                      display_name: displayName,
                      ui_language: uiLang,
                      theme: 'light',
                      privacy_settings: privacy,
                    })
                  }
                  className={`flex flex-1 items-center justify-center gap-1.5 rounded-md py-1.5 text-xs font-semibold cursor-pointer ${
                    theme === 'light'
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  <Sun className="h-3.5 w-3.5" aria-hidden="true" />
                  {t(uiLang, 'Light', 'Açık')}
                </button>
                <button
                  type="button"
                  onClick={() =>
                    void onUpdatePreferences({
                      display_name: displayName,
                      ui_language: uiLang,
                      theme: 'dark',
                      privacy_settings: privacy,
                    })
                  }
                  className={`flex flex-1 items-center justify-center gap-1.5 rounded-md py-1.5 text-xs font-semibold cursor-pointer ${
                    theme === 'dark'
                      ? 'bg-slate-950 text-slate-100 shadow-sm'
                      : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  <Moon className="h-3.5 w-3.5" aria-hidden="true" />
                  {t(uiLang, 'Dark', 'Koyu')}
                </button>
              </div>
            </div>
          </div>

          {/* Local Browser Profiles Switcher */}
          <div className="va-inset p-4 space-y-3">
            <div className="text-xs font-semibold text-slate-700 dark:text-slate-300">
              {t(uiLang, 'Profiles on this device', 'Bu cihazdaki profiller')}
            </div>
            <div className="flex flex-wrap gap-2">
              {localProfiles.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => onSwitchLocalProfile(p.id)}
                  className={`px-3 py-1.5 text-xs font-semibold cursor-pointer va-radius-sm ${
                    p.id === profile.id
                      ? 'va-btn-primary'
                      : 'va-btn-secondary'
                  }`}
                >
                  @{p.username} ({p.role})
                </button>
              ))}
            </div>
            <div className="flex gap-2 pt-1">
              <input
                value={localUsername}
                onChange={(e) => setLocalUsername(e.target.value)}
                placeholder={t(uiLang, 'New local username', 'Yeni yerel kullanıcı adı')}
                className="va-input min-w-0 flex-1 px-2.5 py-1.5 text-xs"
              />
              <input
                value={localDisplayName}
                onChange={(e) => setLocalDisplayName(e.target.value)}
                placeholder={t(uiLang, 'Display name', 'Görünen ad')}
                className="va-input min-w-0 flex-1 px-2.5 py-1.5 text-xs"
              />
              <button
                type="button"
                onClick={() => {
                  if (localUsername.trim().length >= 3) {
                    onCreateLocalProfile(
                      localUsername.trim(),
                      localDisplayName.trim() || localUsername.trim(),
                    );
                    setLocalUsername('');
                    setLocalDisplayName('');
                  }
                }}
                className="va-btn-primary px-3 py-1.5 text-xs font-semibold cursor-pointer"
              >
                {t(uiLang, 'Add', 'Ekle')}
              </button>
            </div>
          </div>

          {/* Profile Display Name & Privacy Controls */}
          <div className="space-y-3 border-t border-slate-100 pt-4 dark:border-slate-800">
            <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
              {t(uiLang, 'Profile & Privacy Controls', 'Profil ve Gizlilik Ayarları')}
            </h3>

            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400">
                  {t(uiLang, 'Display Name', 'Görünen Ad')}
                </label>
                <input
                  type="text"
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  className="va-input mt-1 w-full px-3 py-1.5 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400">
                  {t(uiLang, 'Profile Visibility', 'Profil Görünürlüğü')}
                </label>
                <select
                  value={privacy.profile_visibility}
                  onChange={(e) =>
                    setPrivacy({
                      ...privacy,
                      profile_visibility: e.target.value as PrivacySettings['profile_visibility'],
                    })
                  }
                  className="va-input mt-1 w-full px-3 py-1.5 text-sm"
                >
                  <option value="friends">{t(uiLang, 'Friends Only', 'Yalnızca Arkadaşlar')}</option>
                  <option value="public">{t(uiLang, 'Public Learners', 'Tüm Öğrenciler')}</option>
                  <option value="private">{t(uiLang, 'Private (Only Me)', 'Gizli (Yalnızca Ben)')}</option>
                </select>
              </div>
            </div>

            <div className="space-y-2 text-xs text-slate-700 dark:text-slate-300">
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={privacy.show_on_leaderboard}
                  onChange={(e) => setPrivacy({ ...privacy, show_on_leaderboard: e.target.checked })}
                  className="h-4 w-4 va-range"
                />
                {t(uiLang, 'Appear on global leaderboards', 'Genel liderlik tablosunda görün')}
              </label>
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={privacy.show_streak_to_friends}
                  onChange={(e) => setPrivacy({ ...privacy, show_streak_to_friends: e.target.checked })}
                  className="h-4 w-4 va-range"
                />
                {t(uiLang, 'Show streak count to friends', 'Arkadaşlara seri sayısını göster')}
              </label>
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={privacy.allow_friend_requests}
                  onChange={(e) => setPrivacy({ ...privacy, allow_friend_requests: e.target.checked })}
                  className="h-4 w-4 va-range"
                />
                {t(uiLang, 'Allow incoming friend requests & invite joins', 'Gelen arkadaşlık isteklerine izin ver')}
              </label>
            </div>

            {statusMsg && <p className="text-xs font-medium text-emerald-700 dark:text-emerald-400">{statusMsg}</p>}

            <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
              <div className="flex flex-wrap items-center gap-2">
                {import.meta.env.DEV && profile.role === 'owner' && onOpenAdmin && (
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onOpenAdmin();
                    }}
                    className="va-btn-secondary px-3.5 py-2 text-xs font-semibold cursor-pointer"
                  >
                    {t(uiLang, 'Open Vocabulary Admin', 'Kelime Yönetimi (Admin)')}
                  </button>
                )}
                {onOpenSettings && (
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onOpenSettings();
                    }}
                    className="va-btn-secondary inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold cursor-pointer"
                  >
                    <Settings className="h-3.5 w-3.5" aria-hidden="true" />
                    {t(uiLang, 'Theme & Fonts', 'Tema ve Yazı Tipleri')}
                  </button>
                )}
              </div>
              <button
                type="button"
                onClick={() => void handleSavePrefs()}
                className="va-btn-primary px-4 py-2 text-xs font-semibold cursor-pointer"
              >
                {t(uiLang, 'Save Preferences', 'Tercihleri Kaydet')}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
