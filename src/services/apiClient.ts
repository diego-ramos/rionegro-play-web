import { env } from '../config/env';
import { sha256Hex } from '../utils/cryptoHash';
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
  ConsentSessionStatusResponse,
  CreateConsentSessionPayload,
  CreateConsentSessionResponse,
  CreateScannerStationResponse,
  DeviceScannerPollResponse,
  DocumentUploadItem,
  OperatorScannerStationStatus,
  PairScannerStationResponse,
  PlayerConsentStatusResponse,
  PublicConsentSessionResponse,
  PurgeResultResponse,
  ScanGuardianIdResponse,
  ScannerDeviceAction,
  ScannerOperatorAction,
  ScannerTarget,
  SignConsentSessionResponse,
  UpdatePlayerPayload,
  UserRole,
  ValidateInscriptionPayload,
  ValidateInscriptionResponse,
} from '../types/rionegroPlay';

const AUTH_STORAGE_KEY = 'rionegro_play_auth_session_v1';
const OFFLINE_AUTH_STORAGE_KEY = 'rionegro_play_offline_auth_v1';

interface OfflineAuthRecord {
  role: UserRole;
  displayName: string;
  token: string;
  expiresAtMs: number;
  salt: string;
  pinHash: string;
}

function readOfflineAuthMap(): Partial<Record<UserRole, OfflineAuthRecord>> {
  try {
    const raw = localStorage.getItem(OFFLINE_AUTH_STORAGE_KEY);
    if (!raw) return {};
    return JSON.parse(raw) as Partial<Record<UserRole, OfflineAuthRecord>>;
  } catch {
    return {};
  }
}

function writeOfflineAuthMap(map: Partial<Record<UserRole, OfflineAuthRecord>>): void {
  try {
    localStorage.setItem(OFFLINE_AUTH_STORAGE_KEY, JSON.stringify(map));
  } catch {
    // ignore storage errors
  }
}

async function saveOfflineAuthCredential(
  pin: string,
  session: AuthSession
): Promise<void> {
  let salt: string;
  if (typeof crypto !== 'undefined' && crypto.randomUUID) {
    salt = crypto.randomUUID();
  } else if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
    const bytes = new Uint8Array(16);
    crypto.getRandomValues(bytes);
    salt = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
  } else {
    salt = `${Date.now()}_${Math.random().toString(36).slice(2)}`;
  }
  const pinHash = await sha256Hex(`${salt}|${session.role}|${pin}`);
  const expiresAtMs =
    session.expiresAtMs ||
    Date.now() + (session.expiresInSeconds || 12 * 3600) * 1000;
  const map = readOfflineAuthMap();
  map[session.role] = {
    role: session.role,
    displayName: session.displayName,
    token: session.token,
    expiresAtMs,
    salt,
    pinHash,
  };
  writeOfflineAuthMap(map);
}

export function hasValidOfflineAuth(role?: UserRole): boolean {
  const map = readOfflineAuthMap();
  const now = Date.now();
  if (role) {
    const rec = map[role];
    return Boolean(rec && rec.token && rec.expiresAtMs > now);
  }
  const arb = map.ARBITRO;
  const adm = map.ADMIN_IMER;
  return Boolean(
    (arb && arb.token && arb.expiresAtMs > now) ||
      (adm && adm.token && adm.expiresAtMs > now)
  );
}

export async function verifyOfflineLogin(
  pin: string,
  role: UserRole,
  displayName?: string
): Promise<AuthSession> {
  const map = readOfflineAuthMap();
  const rec = map[role];
  if (!rec || !rec.token) {
    throw new Error(
      'Sin conexión: debes autenticarte al menos una vez con internet en este dispositivo para habilitar el ingreso offline.'
    );
  }
  if (rec.expiresAtMs <= Date.now()) {
    delete map[role];
    writeOfflineAuthMap(map);
    throw new Error(
      'Tu sesión offline expiró. Conéctate a internet para renovar el acceso con tu PIN.'
    );
  }
  const candidateHash = await sha256Hex(`${rec.salt}|${role}|${pin}`);
  if (candidateHash !== rec.pinHash) {
    throw new Error('PIN incorrecto (verificación offline).');
  }
  const restored: AuthSession = {
    token: rec.token,
    role: rec.role,
    displayName: displayName?.trim() || rec.displayName,
    expiresAtMs: rec.expiresAtMs,
  };
  saveStoredAuth(restored);
  return restored;
}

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
    if (!parsed?.token || !parsed?.role) return null;
    if (parsed.expiresAtMs && parsed.expiresAtMs <= Date.now()) {
      localStorage.removeItem(AUTH_STORAGE_KEY);
      return null;
    }
    return parsed;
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
    const sessionWithExpiry: AuthSession = {
      ...res,
      expiresAtMs: Date.now() + (res.expiresInSeconds || 12 * 3600) * 1000,
    };
    saveStoredAuth(sessionWithExpiry);
    await saveOfflineAuthCredential(pin, sessionWithExpiry);
    return sessionWithExpiry;
  },

  logout(): void {
    saveStoredAuth(null);
  },

  async scanGuardianId(files: DocumentUploadItem[]): Promise<ScanGuardianIdResponse> {
    return request('/api/inscriptions/scan-guardian-id', {
      method: 'POST',
      auth: true,
      body: JSON.stringify({ files }),
    });
  },

  async createConsentSession(
    payload: CreateConsentSessionPayload
  ): Promise<CreateConsentSessionResponse> {
    return request('/api/consents/sessions', {
      method: 'POST',
      auth: true,
      body: JSON.stringify(payload),
    });
  },

  async getConsentSessionStatus(sessionId: string): Promise<ConsentSessionStatusResponse> {
    return request(`/api/consents/sessions/${encodeURIComponent(sessionId)}/status`, {
      auth: true,
      cache: 'no-store',
    });
  },

  async getPublicConsentSession(
    sessionId: string,
    token: string
  ): Promise<PublicConsentSessionResponse> {
    const query = new URLSearchParams({ t: token }).toString();
    return request(`/api/consents/sessions/${encodeURIComponent(sessionId)}?${query}`, {
      cache: 'no-store',
    });
  },

  async signPublicConsentSession(
    sessionId: string,
    payload: { token: string; accepted: boolean; firmaDataUrl: string }
  ): Promise<SignConsentSessionResponse> {
    return request(`/api/consents/sessions/${encodeURIComponent(sessionId)}/sign`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  async getPlayerConsentStatus(carnetId: string): Promise<PlayerConsentStatusResponse> {
    return request(`/api/inscriptions/${encodeURIComponent(carnetId)}/consent-status`, {
      auth: true,
      cache: 'no-store',
    });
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
      firmaPlanilleroDataUrl: string;
      firmanteArbitro: string;
      firmantePlanillero: string;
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

  async updateMatch(
    matchId: string,
    payload: {
      categoriaId: string;
      localTeamId: string;
      visitorTeamId: string;
      venueId: string;
      scheduledAtISO: string;
      fechaTorneo: string;
      arbitroNombre: string;
      veedorImer?: string;
    }
  ): Promise<BackendMatch> {
    return request(`/api/admin/matches/${encodeURIComponent(matchId)}`, {
      method: 'PUT',
      auth: true,
      body: JSON.stringify(payload),
    });
  },

  async deleteMatch(
    matchId: string
  ): Promise<{ ok: boolean; deletedMatchId: string }> {
    return request(`/api/admin/matches/${encodeURIComponent(matchId)}`, {
      method: 'DELETE',
      auth: true,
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

  async createScannerStation(stationLabel?: string): Promise<CreateScannerStationResponse> {
    return request('/api/scanner/stations', {
      method: 'POST',
      auth: true,
      body: JSON.stringify(stationLabel ? { stationLabel } : {}),
    });
  },

  async getScannerStationStatus(
    stationId: string,
    operatorSecret: string,
    knownFrameVersion?: number | null
  ): Promise<OperatorScannerStationStatus> {
    const query =
      knownFrameVersion !== undefined && knownFrameVersion !== null
        ? `?knownFrameVersion=${encodeURIComponent(String(knownFrameVersion))}`
        : '';
    return request(`/api/scanner/stations/${encodeURIComponent(stationId)}${query}`, {
      auth: true,
      cache: 'no-store',
      headers: {
        'X-Station-Secret': operatorSecret,
      },
    });
  },

  async deleteScannerStation(stationId: string, operatorSecret: string): Promise<void> {
    await request(`/api/scanner/stations/${encodeURIComponent(stationId)}`, {
      method: 'DELETE',
      auth: true,
      headers: {
        'X-Station-Secret': operatorSecret,
      },
    });
  },

  async startScannerJob(
    stationId: string,
    operatorSecret: string,
    payload: { target: ScannerTarget; label?: string }
  ): Promise<OperatorScannerStationStatus> {
    return request(`/api/scanner/stations/${encodeURIComponent(stationId)}/jobs`, {
      method: 'POST',
      auth: true,
      headers: {
        'X-Station-Secret': operatorSecret,
      },
      body: JSON.stringify(payload),
    });
  },

  async sendScannerOperatorCommand(
    stationId: string,
    operatorSecret: string,
    jobId: string,
    action: ScannerOperatorAction
  ): Promise<OperatorScannerStationStatus> {
    return request(
      `/api/scanner/stations/${encodeURIComponent(stationId)}/jobs/${encodeURIComponent(jobId)}/command`,
      {
        method: 'POST',
        auth: true,
        headers: {
          'X-Station-Secret': operatorSecret,
        },
        body: JSON.stringify({ action }),
      }
    );
  },

  async ackScannerJob(
    stationId: string,
    operatorSecret: string,
    jobId: string
  ): Promise<void> {
    await request(
      `/api/scanner/stations/${encodeURIComponent(stationId)}/jobs/${encodeURIComponent(jobId)}/ack`,
      {
        method: 'POST',
        auth: true,
        headers: {
          'X-Station-Secret': operatorSecret,
        },
      }
    );
  },

  async pairScannerByCode(
    stationCode: string,
    deviceLabel?: string
  ): Promise<PairScannerStationResponse> {
    return request('/api/scanner/stations/pair-by-code', {
      method: 'POST',
      auth: true,
      body: JSON.stringify({ stationCode, deviceLabel }),
    });
  },

  async pairScannerByToken(
    stationId: string,
    pairToken: string,
    deviceLabel?: string
  ): Promise<PairScannerStationResponse> {
    return request(`/api/scanner/stations/${encodeURIComponent(stationId)}/pair-by-token`, {
      method: 'POST',
      body: JSON.stringify({ pairToken, deviceLabel }),
    });
  },

  async pollScannerDevice(
    stationId: string,
    deviceToken: string
  ): Promise<DeviceScannerPollResponse> {
    return request(`/api/scanner/stations/${encodeURIComponent(stationId)}/device-poll`, {
      cache: 'no-store',
      headers: {
        'X-Scanner-Device-Token': deviceToken,
      },
    });
  },

  async uploadScannerFrame(
    stationId: string,
    deviceToken: string,
    jobId: string,
    payload: {
      side: 'FRONT' | 'BACK';
      shutterSeq: number;
      imageDataUrl: string;
      mergedDataUrl?: string;
      sizeKb?: number;
    }
  ): Promise<DeviceScannerPollResponse> {
    return request(
      `/api/scanner/stations/${encodeURIComponent(stationId)}/jobs/${encodeURIComponent(jobId)}/frame`,
      {
        method: 'POST',
        headers: {
          'X-Scanner-Device-Token': deviceToken,
        },
        body: JSON.stringify(payload),
      }
    );
  },

  async sendScannerDeviceCommand(
    stationId: string,
    deviceToken: string,
    jobId: string,
    action: ScannerDeviceAction
  ): Promise<DeviceScannerPollResponse> {
    return request(
      `/api/scanner/stations/${encodeURIComponent(stationId)}/jobs/${encodeURIComponent(jobId)}/device-command`,
      {
        method: 'POST',
        headers: {
          'X-Scanner-Device-Token': deviceToken,
        },
        body: JSON.stringify({ action }),
      }
    );
  },
};
