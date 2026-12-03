/**
 * The phone apps (App Store / Google Play) are this same site wrapped with Capacitor.
 * A few things differ inside the app: sign-in opens the phone's browser and comes back
 * through a link that only this app answers, and there is nothing to "install".
 */
import { Capacitor } from '@capacitor/core';

export const isNativeApp = Capacitor.isNativePlatform();

/** Must match "appId" in capacitor.config.json and the scheme set by scripts/native-setup.mjs. */
export const APP_SCHEME = 'com.zekimo.app';

/** Where sign-in sends people back to inside the app. Listed in Supabase → Auth → Redirect URLs. */
export const NATIVE_AUTH_REDIRECT = `${APP_SCHEME}://auth`;
