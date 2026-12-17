/**
 * Helpers compartidos para buscar / filtrar partidos por texto, fecha (zona
 * horaria Colombia) y estado. Usados por la Mesa de Control
 * (RefereeConsoleModule) y por el Tablero Público (PublicBoardModule).
 */

export const COLOMBIA_TZ = 'America/Bogota';

export type MatchStatusFilter = 'ALL' | 'LIVE' | 'PROGRAMADO' | 'FINALIZADO';

export function getColombiaDateKey(iso?: string): string {
  if (!iso) return '';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: COLOMBIA_TZ,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(date);
}

export function formatColombiaDateOption(dateKey: string, todayKey: string): string {
  const [y, m, d] = dateKey.split('-').map(Number);
  if (!y || !m || !d) return dateKey;
  const noonUtc = new Date(Date.UTC(y, m - 1, d, 17, 0, 0));
  const label = new Intl.DateTimeFormat('es-CO', {
    timeZone: COLOMBIA_TZ,
    weekday: 'short',
    day: '2-digit',
    month: 'short',
  }).format(noonUtc);
  return dateKey === todayKey ? `Hoy · ${label}` : label;
}

export function formatColombiaShortDateTime(iso?: string): string {
  if (!iso) return '';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  return new Intl.DateTimeFormat('es-CO', {
    timeZone: COLOMBIA_TZ,
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(date);
}

export function normalizeSearch(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

export function isLiveState(estado: string): boolean {
  return estado === 'EN_JUEGO' || estado === 'ENTRETIEMPO';
}

export function matchStatusOrder(estado: string): number {
  if (isLiveState(estado)) return 0;
  if (estado === 'PROGRAMADO') return 1;
  return 2;
}

export function matchesStatusFilter(estado: string, filter: MatchStatusFilter): boolean {
  switch (filter) {
    case 'LIVE':
      return isLiveState(estado);
    case 'PROGRAMADO':
      return estado === 'PROGRAMADO';
    case 'FINALIZADO':
      return estado === 'FINALIZADO';
    default:
      return true;
  }
}

/** En vivo primero, luego programados (más próximo primero), luego finalizados (más reciente primero). */
export function compareMatchesForListing(
  a: { estado: string; scheduledAtISO?: string },
  b: { estado: string; scheduledAtISO?: string }
): number {
  const orderDiff = matchStatusOrder(a.estado) - matchStatusOrder(b.estado);
  if (orderDiff !== 0) return orderDiff;
  const aTime = Date.parse(a.scheduledAtISO || '') || 0;
  const bTime = Date.parse(b.scheduledAtISO || '') || 0;
  return a.estado === 'FINALIZADO' ? bTime - aTime : aTime - bTime;
}
