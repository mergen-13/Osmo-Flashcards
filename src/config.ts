/**
 * Site-wide settings you can change without touching components.
 * Values starting with VITE_ come from a `.env` file (see .env.example).
 */
export const APP_NAME = 'Zekimo';

/** Where the "Support Zekimo" button sends people. Set VITE_DONATE_URL to use another page. */
export const DONATE_URL = (import.meta.env.VITE_DONATE_URL as string | undefined)?.trim() || 'https://buymeacoffee.com/zekimo';
