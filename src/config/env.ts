const rawEnv =
  (import.meta as unknown as { env?: Record<string, string | undefined> & { DEV?: boolean } }).env ??
  {};

const explicitApiUrl = (rawEnv.VITE_API_BASE_URL || '').trim().replace(/\/+$/, '');
const isLocalTarget =
  !explicitApiUrl || /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(explicitApiUrl);
const isBrowserLanOrHttps =
  typeof window !== 'undefined' &&
  (window.location.protocol === 'https:' ||
    !/^(localhost|127\.0\.0\.1)$/i.test(window.location.hostname));
const shouldUseViteProxy = Boolean(rawEnv.DEV && (isLocalTarget || isBrowserLanOrHttps));
const apiBaseUrl = shouldUseViteProxy ? '' : explicitApiUrl || 'http://localhost:8080';

const firebaseConfig = {
  apiKey: (rawEnv.VITE_FIREBASE_API_KEY || '').trim(),
  authDomain: (rawEnv.VITE_FIREBASE_AUTH_DOMAIN || '').trim(),
  projectId: (rawEnv.VITE_FIREBASE_PROJECT_ID || '').trim(),
  appId: (rawEnv.VITE_FIREBASE_APP_ID || '').trim(),
};

export const IMER_CATEGORIES = [
  'Sub-8',
  'Sub-10',
  'Sub-12',
  'Sub-14',
  'Sub-16',
  'Sub-18',
] as const;

export const PLAYER_POSITIONS = [
  'Arquero',
  'Defensa',
  'Lateral',
  'Volante',
  'Mediocampista',
  'Extremo',
  'Delantero',
] as const;

export const TOURNAMENT_YEAR = 2026;

export function computeImerCategoryFromBirthDate(
  birthDateIso: string,
  tournamentYear = TOURNAMENT_YEAR
): { age: number; categoryId: string } | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(birthDateIso.trim());
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const parsed = new Date(Date.UTC(year, month - 1, day));
  if (
    parsed.getUTCFullYear() !== year ||
    parsed.getUTCMonth() !== month - 1 ||
    parsed.getUTCDate() !== day
  ) {
    return null;
  }

  const age = tournamentYear - year;
  if (age < 5 || age > 18) {
    return { age, categoryId: 'FUERA_DE_RANGO' };
  }
  if (age <= 8) return { age, categoryId: 'Sub-8' };
  if (age <= 10) return { age, categoryId: 'Sub-10' };
  if (age <= 12) return { age, categoryId: 'Sub-12' };
  if (age <= 14) return { age, categoryId: 'Sub-14' };
  if (age <= 16) return { age, categoryId: 'Sub-16' };
  return { age, categoryId: 'Sub-18' };
}

export const env = {
  apiBaseUrl,
  torneoId: (rawEnv.VITE_TORNEO_ID || 'imer_2026_piloto').trim(),
  defaultCategoria: (rawEnv.VITE_DEFAULT_CATEGORIA || 'Sub-12').trim(),
  whatsappBotPhone: (rawEnv.VITE_WHATSAPP_BOT_PHONE || '573206510835').replace(/[^0-9]/g, ''),
  brandAuthorizedImer: (rawEnv.VITE_BRAND_AUTHORIZED_IMER || 'false').toLowerCase() === 'true',
  googleMapsApiKey: (rawEnv.VITE_GOOGLE_MAPS_API_KEY || '').trim(),
  hasGoogleMapsApiKey: Boolean((rawEnv.VITE_GOOGLE_MAPS_API_KEY || '').trim()),
  firebaseConfig,
  isFirebaseConfigured: Boolean(
    firebaseConfig.apiKey && firebaseConfig.projectId && firebaseConfig.appId
  ),
};