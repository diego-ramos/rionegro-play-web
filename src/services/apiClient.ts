import { env } from '../config/env';
import {
  ApproveInscriptionPayload,
  ApproveInscriptionResponse,
  AuthSession,
  BackendActaSummary,
  BackendMatch,
  BackendPlayer,
  BackendPublicBoard,
  BackendRosterPlayer,
  BackendTeam,
  BackendVenue,
  CarnetVerifyResponse,
  PurgeResultResponse,
  UpdatePlayerPayload,
  UserRole,
  ValidateInscriptionPayload,
  ValidateInscriptionResponse,
} from '../types/rionegroPlay';

const AUTH_STORAGE_KEY = 'rionegro_play_auth_session_v1';

export class ApiError extends Error {
  readonly status: number;
  readonly code: string;

  constructor(status: number, code: string, message: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

export function getStoredAuth(): AuthSession | null {
  try {
    const raw = localStorage.getItem(AUTH_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as AuthSession;
    return parsed?.token && parsed?.role ? parsed : null;
  } catch {
    return null;
  }
}

export function saveStoredAuth(session: AuthSession | null): void {
  try {
    if (session) {
      localStorage.setItem(AUTH_STORAGE_KEY, JSON.stringify(session));
    } else {
      localStorage.removeItem(AUTH_STORAGE_KEY);
    }
  } catch {
    // ignore storage errors
  }
}

async function request<T>(
  path: string,
  options: RequestInit & { auth?: boolean } = {}
): Promise<T> {
  const { auth = false, headers: customHeaders, ...rest } = options;
  const headers: Record<string, string> = {
    ...(customHeaders as Record<string, string>),
  };

  if (rest.body && !headers['Content-Type']) {
    headers['Content-Type'] = 'application/json';
  }

  if (auth) {
    const session = getStoredAuth();
    if (session?.token) {
      headers['Authorization'] = `Bearer ${session.token}`;
    }
  }

  let response: Response;
  try {
    response = await fetch(`${env.apiBaseUrl}${path}`, {
      ...rest,
      headers,
    });
  } catch {
    throw new ApiError(0, 'NETWORK_ERROR', 'No hay conexión con el servidor del piloto');
  }

  const contentType = response.headers.get('content-type') || '';
  if (!response.ok) {
    let code = `HTTP_${response.status}`;
    let msg = response.statusText || 'Error en la petición';
    if (contentType.includes('application/json')) {
      try {
        const errJson = (await response.json()) as { error?: string; message?: string };
        if (errJson.error) code = errJson.error;
        if (errJson.message) msg = errJson.message;
      } catch {
        // ignore parse failure
      }
    }
    if (response.status === 401 && auth) {
      saveStoredAuth(null);
    }
    throw new ApiError(response.status, code, msg);
  }

  if (contentType.includes('text/csv')) {
    return (await response.text()) as unknown as T;
  }

  return (await response.json()) as T;
}

export const apiClient = {
  async health(): Promise<{ status: string; service: string; torneoId: string }> {
    return request('/api/health');
  },

  async login(pin: string, role: UserRole, displayName?: string): Promise<AuthSession> {
    const res = await request<AuthSession>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ pin, role, displayName }),
    });
    saveStoredAuth(res);
    return res;
  },

  logout(): void {
    saveStoredAuth(null);
  },

  async validateInscription(
    payload: ValidateInscriptionPayload
  ): Promise<ValidateInscriptionResponse> {
    return request('/api/inscriptions/validate', {
      method: 'POST',
      auth: true,
      body: JSON.stringify(payload),
    });
  },

  async approveInscription(
    payload: ApproveInscriptionPayload
  ): Promise<ApproveInscriptionResponse> {
    return request('/api/inscriptions/approve', {
      method: 'POST',
      auth: true,
      body: JSON.stringify(payload),
    });
  },

  async verifyCarnet(carnetId: string, hash: string): Promise<CarnetVerifyResponse> {
    const query = new URLSearchParams({ h: hash }).toString();
    return request(`/api/carnets/verify/${encodeURIComponent(carnetId)}?${query}`);
  },

  async getPublicBoard(categoriaId: string): Promise<BackendPublicBoard> {
    return request(`/api/public/board/${encodeURIComponent(categoriaId)}`, {
      cache: 'no-store',
    });
  },

  async listMatches(): Promise<BackendMatch[]> {
    return request('/api/matches', { cache: 'no-store' });
  },

  async listPublicTeams(): Promise<BackendTeam[]> {
    return request('/api/public/teams');
  },

  async listRefereePlayers(): Promise<BackendRosterPlayer[]> {
    return request('/api/referee/players', { auth: true });
  },

  async sendEventBatch(
    matchId: string,
    payload: {
      minutoActual: number;
      segundoActual: number;
      events: Array<{
        clientEventId: string;
        minuto: number;
        segundo: number;
        tipo: string;
        lado: string;
        jugadorId: string;
        detalle?: string;
        clientTimestampISO: string;
      }>;
    }
  ): Promise<{
    matchId: string;
    processedCount: number;
    duplicateCount: number;
    match: BackendMatch;
    publicBoard: BackendPublicBoard;
  }> {
    return request(`/api/matches/${encodeURIComponent(matchId)}/events/batch`, {
      method: 'POST',
      auth: true,
      body: JSON.stringify(payload),
    });
  },

  async closeActa(
    matchId: string,
    payload: {
      comportamientoBarraLocal: number;
      comportamientoBarraVisitante: number;
      comportamientoCTLocal: number;
      comportamientoCTVisitante: number;
      arbitroPuntualidad: number;
      arbitroImparcialidad: number;
      arbitroTratoPedagogico: number;
      comentarioDelegados: string;
      observacionesArbitro: string;
      firmaDataUrl: string;
      firmanteArbitro: string;
      firmanteDelegadoLocal: string;
      firmanteDelegadoVisitante: string;
    }
  ): Promise<BackendMatch> {
    return request(`/api/matches/${encodeURIComponent(matchId)}/close-acta`, {
      method: 'POST',
      auth: true,
      body: JSON.stringify(payload),
    });
  },

  async listVenues(): Promise<BackendVenue[]> {
    return request('/api/admin/venues', { auth: true });
  },

  async upsertVenue(payload: {
    id?: string;
    nombre: string;
    direccion: string;
    lat: number;
    lng: number;
    googleMapsUrl?: string;
  }): Promise<BackendVenue> {
    return request('/api/admin/venues', {
      method: 'POST',
      auth: true,
      body: JSON.stringify(payload),
    });
  },

  async deleteVenue(venueId: string): Promise<{ ok: boolean; deletedVenueId: string }> {
    return request(`/api/admin/venues/${encodeURIComponent(venueId)}`, {
      method: 'DELETE',
      auth: true,
    });
  },

  async listTeams(): Promise<BackendTeam[]> {
    return request('/api/admin/teams', { auth: true });
  },

  async upsertTeam(payload: {
    id?: string;
    nombre: string;
    barrio: string;
    colorPrimario?: string;
    colorSecundario?: string;
    categoriaId: string;
  }): Promise<BackendTeam> {
    return request('/api/admin/teams', {
      method: 'POST',
      auth: true,
      body: JSON.stringify(payload),
    });
  },

  async deleteTeam(teamId: string): Promise<{ ok: boolean; deletedTeamId: string }> {
    return request(`/api/admin/teams/${encodeURIComponent(teamId)}`, {
      method: 'DELETE',
      auth: true,
    });
  },

  async listPlayers(): Promise<BackendPlayer[]> {
    return request('/api/admin/players', { auth: true });
  },

  async updatePlayer(playerId: string, payload: UpdatePlayerPayload): Promise<BackendPlayer> {
    return request(`/api/admin/players/${encodeURIComponent(playerId)}`, {
      method: 'PUT',
      auth: true,
      body: JSON.stringify(payload),
    });
  },

  async updatePlayerStatus(
    playerId: string,
    estadoDeportivo: 'HABILITADO' | 'SANCIONADO' | 'INHABILITADO',
    motivoEstado: string
  ): Promise<BackendPlayer> {
    return request(`/api/admin/players/${encodeURIComponent(playerId)}/status`, {
      method: 'PATCH',
      auth: true,
      body: JSON.stringify({ estadoDeportivo, motivoEstado }),
    });
  },

  async deletePlayer(playerId: string): Promise<{ ok: boolean; deletedPlayerId: string }> {
    return request(`/api/admin/players/${encodeURIComponent(playerId)}`, {
      method: 'DELETE',
      auth: true,
    });
  },

  async upsertMatch(payload: {
    id?: string;
    categoriaId: string;
    localTeamId: string;
    visitorTeamId: string;
    venueId: string;
    scheduledAtISO: string;
    fechaTorneo: string;
    arbitroNombre: string;
    veedorImer?: string;
  }): Promise<BackendMatch> {
    return request('/api/admin/matches', {
      method: 'POST',
      auth: true,
      body: JSON.stringify(payload),
    });
  },

  async listActas(): Promise<BackendActaSummary[]> {
    return request('/api/admin/actas', { auth: true });
  },

  async exportJson(): Promise<Record<string, unknown>> {
    return request('/api/admin/export?format=json', { auth: true });
  },

  async exportCsv(): Promise<string> {
    return request('/api/admin/export?format=csv', { auth: true });
  },

  async purgePilotData(): Promise<PurgeResultResponse> {
    return request('/api/admin/purge-pilot-data', {
      method: 'DELETE',
      auth: true,
    });
  },
};
