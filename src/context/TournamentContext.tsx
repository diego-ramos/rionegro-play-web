import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { env, IMER_CATEGORIES } from '../config/env';
import {
  AuthSession,
  BackendActaVeeduria,
  BackendMatch,
  BackendPlayer,
  BackendPublicBoard,
  BackendRosterPlayer,
  BackendTeam,
  BackendVenue,
  DemoTabId,
  EventType,
  OfflineQueuedEvent,
  PlayerCarnet,
  TeamSide,
  ThemeMode,
  UserRole,
  WhatsAppChannelModalState,
} from '../types/rionegroPlay';
import {
  ApiError,
  apiClient,
  getStoredAuth,
  verifyOfflineLogin,
} from '../services/apiClient';
import { subscribeAllPublicBoards, subscribePublicBoard } from '../services/firestoreClient';
import { sha256Hex } from '../utils/cryptoHash';

const STORAGE_KEY_OFFLINE_QUEUE = 'rionegro_play_offline_queue_v2';
const STORAGE_KEY_OFFLINE_PACK = 'rionegro_play_offline_pack_v1';

interface OfflineMatchPack {
  matches: BackendMatch[];
  rosterPlayers: BackendRosterPlayer[];
  downloadedAtISO: string | null;
}

function loadOfflinePack(): OfflineMatchPack {
  try {
    const raw = localStorage.getItem(STORAGE_KEY_OFFLINE_PACK);
    if (!raw) return { matches: [], rosterPlayers: [], downloadedAtISO: null };
    const parsed = JSON.parse(raw) as Partial<OfflineMatchPack>;
    return {
      matches: Array.isArray(parsed.matches) ? parsed.matches : [],
      rosterPlayers: Array.isArray(parsed.rosterPlayers) ? parsed.rosterPlayers : [],
      downloadedAtISO: typeof parsed.downloadedAtISO === 'string' ? parsed.downloadedAtISO : null,
    };
  } catch {
    return { matches: [], rosterPlayers: [], downloadedAtISO: null };
  }
}
const STORAGE_KEY_THEME = 'rionegro_play_theme_v1';
const STORAGE_KEY_CARNETS = 'rionegro_play_carnets_v3';
const LEGACY_STORAGE_KEY_CARNETS = 'rionegro_play_carnets_v2';
const STORAGE_KEY_CATEGORY = 'rionegro_play_selected_cat_v1';
const LIVE_SYNC_CHANNEL_NAME = 'rionegro_play_live_sync_v1';
const STORAGE_KEY_BOARD_PING = 'rionegro_play_board_sync_ping_v1';
const LIVE_POLL_INTERVAL_MS = 2000;

function buildEmptyBoard(categoriaId: string = env.defaultCategoria): BackendPublicBoard {
  return {
    torneoId: env.torneoId,
    categoriaId,
    ultimaActualizacionISO: new Date().toISOString(),
    partidosEnVivo: [],
    programacion: [],
    tablaPosiciones: [],
    rankingFairPlay: [],
    tablaGoleadores: [],
    sancionesVigentes: [],
  };
}

function getBoardContentSignature(board: BackendPublicBoard): string {
  return JSON.stringify({
    categoriaId: board.categoriaId,
    partidosEnVivo: board.partidosEnVivo,
    programacion: board.programacion,
    tablaPosiciones: board.tablaPosiciones,
    rankingFairPlay: board.rankingFairPlay,
    tablaGoleadores: board.tablaGoleadores,
    sancionesVigentes: board.sancionesVigentes,
  });
}

const CONTROL_EVENT_TYPES = new Set<string>(['INICIO_TIEMPO', 'ENTRETIEMPO', 'FIN_PARTIDO']);

function buildIncomingBoardFlash(
  prev: BackendPublicBoard,
  next: BackendPublicBoard
): FlashNotification {
  const prevById = new Map(prev.partidosEnVivo.map((m) => [m.matchId, m]));
  for (const m of next.partidosEnVivo) {
    const old = prevById.get(m.matchId);
    const nextLen = m.eventosRecientes?.length ?? 0;
    const prevLen = old?.eventosRecientes?.length ?? 0;
    if (nextLen > prevLen && nextLen > 0) {
      const ev = m.eventosRecientes[nextLen - 1];
      const isControl = CONTROL_EVENT_TYPES.has(ev.tipo.trim().toUpperCase());
      return {
        id: `live_${Date.now()}_${m.matchId}`,
        matchId: m.matchId,
        categoriaId: next.categoriaId,
        tipo: ev.tipo,
        titulo: isControl
          ? ev.tipo.replace(/_/g, ' ')
          : `${ev.tipo} · ${ev.equipo}`,
        subtitulo: isControl
          ? `${m.localTeamNombre} vs ${m.visitorTeamNombre} (Min ${ev.minuto}')`
          : `${ev.jugador || m.localTeamNombre} (Min ${ev.minuto}')`,
        timestamp: Date.now(),
      };
    }
    if (
      !old ||
      old.golesLocal !== m.golesLocal ||
      old.golesVisitante !== m.golesVisitante ||
      old.amarillasLocal !== m.amarillasLocal ||
      old.amarillasVisitante !== m.amarillasVisitante ||
      old.rojasLocal !== m.rojasLocal ||
      old.rojasVisitante !== m.rojasVisitante ||
      old.estado !== m.estado
    ) {
      return {
        id: `live_${Date.now()}_${m.matchId}`,
        matchId: m.matchId,
        categoriaId: next.categoriaId,
        tipo: 'LIVE_SCORE',
        titulo: `${m.localTeamNombre} ${m.golesLocal} - ${m.golesVisitante} ${m.visitorTeamNombre}`,
        subtitulo: `En vivo (${m.fechaTorneo || m.venueNombre}) • Tabla y Fair Play actualizados`,
        timestamp: Date.now(),
      };
    }
  }

  const prevSchedById = new Map(prev.programacion.map((m) => [m.matchId, m]));
  for (const m of next.programacion) {
    const old = prevSchedById.get(m.matchId);
    const nextLen = m.eventosRecientes?.length ?? 0;
    const prevLen = old?.eventosRecientes?.length ?? 0;
    if (
      !old ||
      old.estado !== m.estado ||
      old.golesLocal !== m.golesLocal ||
      old.golesVisitante !== m.golesVisitante ||
      old.actaFirmada !== m.actaFirmada ||
      nextLen > prevLen
    ) {
      return {
        id: `live_${Date.now()}_${m.matchId}`,
        matchId: m.matchId,
        categoriaId: next.categoriaId,
        tipo: m.estado === 'FINALIZADO' ? 'FIN_PARTIDO' : 'LIVE_SCORE',
        titulo:
          m.estado === 'FINALIZADO'
            ? `PARTIDO FINALIZADO · ${m.localTeamNombre} ${m.golesLocal} - ${m.golesVisitante} ${m.visitorTeamNombre}`
            : `${m.localTeamNombre} ${m.golesLocal} - ${m.golesVisitante} ${m.visitorTeamNombre}`,
        subtitulo: `${m.fechaTorneo || m.venueNombre} • Tabla y Fair Play actualizados`,
        timestamp: Date.now(),
      };
    }
  }

  return {
    id: `live_${Date.now()}`,
    categoriaId: next.categoriaId,
    tipo: 'LIVE_BOARD',
    titulo: 'TABLERO ACTUALIZADO EN VIVO',
    subtitulo: 'Marcadores, tabla y Fair Play sincronizados',
    timestamp: Date.now(),
  };
}

function broadcastBoardSync(payload: {
  categoriaId?: string;
  board?: BackendPublicBoard;
}): void {
  try {
    if (typeof BroadcastChannel !== 'undefined') {
      const ch = new BroadcastChannel(LIVE_SYNC_CHANNEL_NAME);
      ch.postMessage({ type: 'BOARD_UPDATED', ...payload, ts: Date.now() });
      ch.close();
    }
  } catch {
    // ignore BroadcastChannel failures
  }
  try {
    localStorage.setItem(
      STORAGE_KEY_BOARD_PING,
      JSON.stringify({ categoriaId: payload.categoriaId || '', ts: Date.now() })
    );
  } catch {
    // ignore storage errors
  }
}

function computeMatchClockAnchor(match: BackendMatch): {
  baseTotalSeconds: number;
  anchorMs: number;
} {
  const baseTotalSeconds = match.minutoActual * 60 + match.segundoActual;
  const lastEv =
    match.eventos && match.eventos.length > 0
      ? match.eventos[match.eventos.length - 1]
      : null;
  const evTs = lastEv?.serverTimestampISO || lastEv?.clientTimestampISO || '';
  const parsedEvMs = evTs ? Date.parse(evTs) : NaN;
  return {
    baseTotalSeconds,
    anchorMs: Number.isFinite(parsedEvMs) ? parsedEvMs : Date.now(),
  };
}

export interface FlashNotification {
  id: string;
  matchId?: string;
  categoriaId?: string;
  tipo: string;
  titulo: string;
  subtitulo: string;
  timestamp: number;
}

export interface CategoryEventPulse {
  categoriaId: string;
  tipo: string;
  timestamp: number;
}

interface TournamentContextValue {
  activeTab: DemoTabId;
  setActiveTab: (tab: DemoTabId) => void;
  themeMode: ThemeMode;
  setThemeMode: (mode: ThemeMode) => void;
  authSession: AuthSession | null;
  loginModalRole: UserRole | null;
  openLoginModal: (role?: UserRole) => void;
  closeLoginModal: () => void;
  loginWithPin: (pin: string, role: UserRole, displayName?: string) => Promise<void>;
  logout: () => void;
  backendConnected: boolean;
  firestoreLive: boolean;
  browserOnline: boolean;
  simulatedOffline: boolean;
  isOffline: boolean;
  toggleSimulatedOffline: () => void;
  syncStatus: 'IDLE' | 'SYNCING' | 'ERROR';
  lastSyncLatencyMs: number;
  lastFlash: FlashNotification | null;
  categoryPulse: CategoryEventPulse | null;
  selectedCategoria: string;
  setSelectedCategoria: (cat: string) => void;
  availableCategories: string[];
  publicBoard: BackendPublicBoard;
  matches: BackendMatch[];
  refereeMatches: BackendMatch[];
  downloadedMatchIds: string[];
  offlinePackRoster: BackendRosterPlayer[];
  offlinePackDownloadedAtISO: string | null;
  downloadMatchForOffline: (matchId: string) => Promise<void>;
  removeOfflineMatch: (matchId: string) => void;
  clearOfflineQueue: () => void;
  selectedMatchId: string;
  setSelectedMatchId: (id: string) => void;
  activeMatch: BackendMatch | null;
  venues: BackendVenue[];
  teams: BackendTeam[];
  players: BackendPlayer[];
  rosterPlayers: BackendRosterPlayer[];
  carnets: PlayerCarnet[];
  selectedCarnetId: string;
  setSelectedCarnetId: (id: string) => void;
  addLocalCarnet: (carnet: PlayerCarnet) => void;
  offlineQueue: OfflineQueuedEvent[];
  clockRunning: boolean;
  setClockRunning: React.Dispatch<React.SetStateAction<boolean>>;
  clockTime: { minuto: number; segundo: number };
  registerMatchEvent: (params: {
    lado: TeamSide;
    tipo: EventType;
    jugadorId: string;
    jugadorNombre: string;
    detalle?: string;
  }) => Promise<void>;
  syncOfflineQueueNow: () => Promise<void>;
  closeAndSignActa: (payload: {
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
  }) => Promise<BackendActaVeeduria | null>;
  refreshPilotData: () => Promise<void>;
  whatsAppModal: WhatsAppChannelModalState | null;
  openWhatsAppModal: (state: WhatsAppChannelModalState) => void;
  closeWhatsAppModal: () => void;
}

const TournamentContext = createContext<TournamentContextValue | null>(null);

export const TournamentProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [activeTab, setActiveTab] = useState<DemoTabId>(() => {
    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      const tabParam = params.get('tab') as DemoTabId | null;
      if (
        tabParam &&
        ['tablero-publico', 'inscripcion-ia', 'carnet-qr', 'consola-arbitro', 'admin'].includes(tabParam)
      ) {
        return tabParam;
      }
    }
    return 'tablero-publico';
  });

  const [themeMode, setThemeModeState] = useState<ThemeMode>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY_THEME);
      if (saved === 'estadio-dark' || saved === 'imer-institucional') {
        return saved;
      }
      return 'imer-institucional';
    } catch {
      return 'imer-institucional';
    }
  });

  const setThemeMode = useCallback((mode: ThemeMode) => {
    setThemeModeState(mode);
    try {
      localStorage.setItem(STORAGE_KEY_THEME, mode);
    } catch {
      // ignore
    }
  }, []);

  const [authSession, setAuthSession] = useState<AuthSession | null>(() => getStoredAuth());
  const [loginModalRole, setLoginModalRole] = useState<UserRole | null>(null);

  const [browserOnline, setBrowserOnline] = useState<boolean>(
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );
  const [simulatedOffline, setSimulatedOffline] = useState<boolean>(false);
  const isOffline = !browserOnline || simulatedOffline;

  const [backendConnected, setBackendConnected] = useState<boolean>(false);
  const [firestoreLive, setFirestoreLive] = useState<boolean>(false);
  const [syncStatus, setSyncStatus] = useState<'IDLE' | 'SYNCING' | 'ERROR'>('IDLE');
  const [lastSyncLatencyMs, setLastSyncLatencyMs] = useState<number>(0);
  const [lastFlash, setLastFlash] = useState<FlashNotification | null>(null);
  const [categoryPulse, setCategoryPulse] = useState<CategoryEventPulse | null>(null);

  const [selectedCategoria, setSelectedCategoriaState] = useState<string>(() => {
    if (typeof window !== 'undefined') {
      const paramCat = new URLSearchParams(window.location.search).get('cat');
      if (paramCat && paramCat.trim()) {
        return paramCat.trim();
      }
    }
    try {
      const saved = localStorage.getItem(STORAGE_KEY_CATEGORY);
      if (saved && saved.trim()) return saved.trim();
    } catch {
      // ignore
    }
    return env.defaultCategoria;
  });

  const lastBoardRef = useRef<BackendPublicBoard | null>(null);
  const lastBoardSigRef = useRef<string>('');
  const categoryBoardsRef = useRef<Map<string, { sig: string; board: BackendPublicBoard }>>(
    new Map()
  );

  const recordCategoryBoard = useCallback(
    (board: BackendPublicBoard, emitPulse: boolean) => {
      const key = board.categoriaId.trim().toLowerCase();
      if (!key) return;
      const nextSig = getBoardContentSignature(board);
      const prevEntry = categoryBoardsRef.current.get(key);
      if (prevEntry && prevEntry.sig === nextSig) {
        return;
      }
      if (emitPulse && prevEntry) {
        const flash = buildIncomingBoardFlash(prevEntry.board, board);
        setCategoryPulse({
          categoriaId: board.categoriaId,
          tipo: flash.tipo,
          timestamp: Date.now(),
        });
      }
      categoryBoardsRef.current.set(key, { sig: nextSig, board });
    },
    []
  );

  const applyIncomingBoard = useCallback(
    (
      board: BackendPublicBoard,
      latencyMs: number,
      options?: { suppressFlash?: boolean }
    ) => {
      const nextSig = getBoardContentSignature(board);
      if (latencyMs > 0) {
        setLastSyncLatencyMs(latencyMs);
      }

      const prevBoard = lastBoardRef.current;
      const sameCategory =
        prevBoard !== null &&
        prevBoard.categoriaId.toLowerCase() === board.categoriaId.toLowerCase();

      if (sameCategory && lastBoardSigRef.current === nextSig) {
        return;
      }

      if (
        !options?.suppressFlash &&
        sameCategory &&
        lastBoardSigRef.current !== '' &&
        lastBoardSigRef.current !== nextSig &&
        prevBoard
      ) {
        const flash = buildIncomingBoardFlash(prevBoard, board);
        setLastFlash(flash);
        setCategoryPulse({
          categoriaId: board.categoriaId,
          tipo: flash.tipo,
          timestamp: Date.now(),
        });
      }

      recordCategoryBoard(board, false);
      lastBoardRef.current = board;
      lastBoardSigRef.current = nextSig;
      setPublicBoard(board);
    },
    [recordCategoryBoard]
  );

  const setSelectedCategoria = useCallback((cat: string) => {
    const clean = cat.trim() || env.defaultCategoria;
    setSelectedCategoriaState(clean);
    try {
      localStorage.setItem(STORAGE_KEY_CATEGORY, clean);
    } catch {
      // ignore
    }
    lastBoardRef.current = null;
    lastBoardSigRef.current = '';
    setLastFlash(null);
    setPublicBoard(buildEmptyBoard(clean));
  }, []);

  const [publicBoard, setPublicBoard] = useState<BackendPublicBoard>(() =>
    buildEmptyBoard(selectedCategoria)
  );
  const [matches, setMatches] = useState<BackendMatch[]>([]);
  const [selectedMatchId, setSelectedMatchId] = useState<string>('');
  const [venues, setVenues] = useState<BackendVenue[]>([]);
  const [teams, setTeams] = useState<BackendTeam[]>([]);
  const [players, setPlayers] = useState<BackendPlayer[]>([]);
  const [rosterPlayers, setRosterPlayers] = useState<BackendRosterPlayer[]>([]);

  const [carnets, setCarnets] = useState<PlayerCarnet[]>(() => {
    try {
      localStorage.removeItem(LEGACY_STORAGE_KEY_CARNETS);
      const saved = localStorage.getItem(STORAGE_KEY_CARNETS);
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });
  const [selectedCarnetId, setSelectedCarnetId] = useState<string>(() => carnets[0]?.id || '');

  const [offlineQueue, setOfflineQueue] = useState<OfflineQueuedEvent[]>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY_OFFLINE_QUEUE);
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });

  const [offlinePack, setOfflinePack] = useState<OfflineMatchPack>(() => loadOfflinePack());

  const [clockRunning, setClockRunning] = useState<boolean>(false);
  const [clockTime, setClockTime] = useState<{ minuto: number; segundo: number }>({
    minuto: 0,
    segundo: 0,
  });
  const [whatsAppModal, setWhatsAppModal] = useState<WhatsAppChannelModalState | null>(null);

  useEffect(() => {
    try {
      localStorage.removeItem(LEGACY_STORAGE_KEY_CARNETS);
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY_OFFLINE_QUEUE, JSON.stringify(offlineQueue));
    } catch {
      // ignore
    }
  }, [offlineQueue]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY_OFFLINE_PACK, JSON.stringify(offlinePack));
    } catch {
      // ignore
    }
  }, [offlinePack]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY_CARNETS, JSON.stringify(carnets));
    } catch {
      // ignore
    }
  }, [carnets]);

  const refreshPilotData = useCallback(async () => {
    if (!navigator.onLine) return;
    try {
      const t0 = performance.now();
      const [apiMatches, boardRes, publicTeamsRes] = await Promise.allSettled([
        apiClient.listMatches(),
        apiClient.getPublicBoard(selectedCategoria),
        apiClient.listPublicTeams(),
      ]);

      const latencyMs = Math.max(15, Math.round(performance.now() - t0));

      if (apiMatches.status === 'fulfilled') {
        setBackendConnected(true);
        setLastSyncLatencyMs(latencyMs);
        setMatches(apiMatches.value);
        setSelectedMatchId((prev) =>
          apiMatches.value.length === 0
            ? ''
            : apiMatches.value.some((m) => m.id === prev)
            ? prev
            : apiMatches.value[0].id
        );
      }

      if (boardRes.status === 'fulfilled') {
        setBackendConnected(true);
        applyIncomingBoard(boardRes.value, latencyMs, { suppressFlash: true });
      }

      if (publicTeamsRes.status === 'fulfilled') {
        setBackendConnected(true);
        setTeams(publicTeamsRes.value);
      }

      const currentAuth = getStoredAuth();
      if (currentAuth) {
        const rosterRes = await apiClient.listRefereePlayers().catch(() => null);
        if (rosterRes !== null) {
          setRosterPlayers(rosterRes);
        }
      } else {
        setRosterPlayers([]);
      }

      if (currentAuth?.role === 'ADMIN_IMER') {
        const [vRes, tRes, pRes] = await Promise.allSettled([
          apiClient.listVenues(),
          apiClient.listTeams(),
          apiClient.listPlayers(),
        ]);
        if (vRes.status === 'fulfilled') setVenues(vRes.value);
        if (tRes.status === 'fulfilled') setTeams(tRes.value);
        if (pRes.status === 'fulfilled') {
          const loadedTeams = tRes.status === 'fulfilled' ? tRes.value : [];
          const teamById = new Map(loadedTeams.map((t) => [t.id, t]));
          setPlayers(pRes.value);
          const mapped: PlayerCarnet[] = pRes.value.map((p) => ({
            id: p.id,
            numeroDocumento: p.numeroDocumento,
            tipoDocumento: p.tipoDocumento,
            nombres: p.nombres,
            apellidos: p.apellidos,
            fechaNacimiento: p.fechaNacimiento,
            edad: p.edad,
            categoria: p.categoriaId,
            club: p.clubNombre,
            barrio: teamById.get(p.clubId)?.barrio || 'Rionegro',
            dorsal: p.dorsal,
            posicion: p.posicion,
            eps: p.epsEntidad,
            estadoEps: p.epsEstado === 'ACTIVO' ? 'ACTIVO' : 'SUSPENDIDO',
            factorRh: '',
            estadoDeportivo: p.estadoDeportivo === 'HABILITADO' ? 'HABILITADO' : 'SANCIONADO',
            motivoEstado: p.motivoEstado,
            hashCriptograficoQR: p.carnetHash,
            fechaExpedicion: p.fechaExpedicionISO,
            vigencia: 'Piloto 2026',
            fotoUrl: p.fotoDataUrl || '',
            acudiente: p.acudienteNombre,
            telefonoAcudiente: p.acudienteTelefono,
            golesTorneo: p.golesTorneo,
            tarjetasAmarillas: p.tarjetasAmarillas,
            tarjetasRojas: p.tarjetasRojas,
          }));
          setCarnets(mapped);
          setSelectedCarnetId((prev) =>
            mapped.length === 0 ? '' : mapped.some((c) => c.id === prev) ? prev : mapped[0].id
          );
        }
      }
    } catch {
      // Keep current state gracefully if offline
    }
  }, [selectedCategoria, applyIncomingBoard]);

  useEffect(() => {
    void refreshPilotData();
  }, [refreshPilotData, authSession]);

  // Firestore real-time subscription (<500ms) on public_boards
  useEffect(() => {
    const unsubscribe = subscribePublicBoard(
      env.torneoId,
      selectedCategoria,
      (board, latencyMs) => {
        if (board.categoriaId.toLowerCase() !== selectedCategoria.toLowerCase()) return;
        setFirestoreLive(true);
        applyIncomingBoard(board, latencyMs);
      },
      () => {
        setFirestoreLive(false);
      }
    );
    return unsubscribe;
  }, [selectedCategoria, applyIncomingBoard]);

  // Listen to all categories in Firestore so inactive category pills pop on live events
  useEffect(() => {
    const unsubscribe = subscribeAllPublicBoards(
      env.torneoId,
      (board, isInitial) => {
        setFirestoreLive(true);
        recordCategoryBoard(board, !isInitial);
      }
    );
    return unsubscribe;
  }, [recordCategoryBoard]);

  // Cross-tab instant sync via BroadcastChannel + localStorage ping fallback
  useEffect(() => {
    let channel: BroadcastChannel | null = null;

    const fetchLatestBoard = async () => {
      if (isOffline) return;
      try {
        const t0 = performance.now();
        const board = await apiClient.getPublicBoard(selectedCategoria);
        if (board.categoriaId.toLowerCase() === selectedCategoria.toLowerCase()) {
          setBackendConnected(true);
          applyIncomingBoard(board, Math.max(15, Math.round(performance.now() - t0)));
        }
      } catch {
        // ignore transient errors; polling will retry
      }
    };

    try {
      if (typeof BroadcastChannel !== 'undefined') {
        channel = new BroadcastChannel(LIVE_SYNC_CHANNEL_NAME);
        channel.onmessage = (event: MessageEvent<{ type?: string; categoriaId?: string; board?: BackendPublicBoard }>) => {
          const data = event.data;
          if (!data || data.type !== 'BOARD_UPDATED') return;
          if (data.board) {
            setBackendConnected(true);
            if (data.board.categoriaId.toLowerCase() === selectedCategoria.toLowerCase()) {
              applyIncomingBoard(data.board, 15);
            } else {
              recordCategoryBoard(data.board, true);
            }
            return;
          }
          if (
            !data.categoriaId ||
            data.categoriaId.toLowerCase() === selectedCategoria.toLowerCase()
          ) {
            void fetchLatestBoard();
          } else {
            setCategoryPulse({
              categoriaId: data.categoriaId,
              tipo: 'LIVE_BOARD',
              timestamp: Date.now(),
            });
          }
        };
      }
    } catch {
      channel = null;
    }

    const handleStorage = (e: StorageEvent) => {
      if (e.key !== STORAGE_KEY_BOARD_PING || !e.newValue) return;
      try {
        const parsed = JSON.parse(e.newValue) as { categoriaId?: string };
        if (
          !parsed.categoriaId ||
          parsed.categoriaId.toLowerCase() === selectedCategoria.toLowerCase()
        ) {
          void fetchLatestBoard();
        }
      } catch {
        void fetchLatestBoard();
      }
    };

    window.addEventListener('storage', handleStorage);
    return () => {
      window.removeEventListener('storage', handleStorage);
      if (channel) {
        try {
          channel.close();
        } catch {
          // ignore
        }
      }
    };
  }, [selectedCategoria, isOffline, applyIncomingBoard, recordCategoryBoard]);

  // Real-time API polling fallback when Firestore client onSnapshot is not active
  useEffect(() => {
    if (firestoreLive || isOffline) return;

    let cancelled = false;
    let inFlight = false;
    let timer: ReturnType<typeof setTimeout> | null = null;

    const scheduleNext = () => {
      if (cancelled) return;
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => {
        void pollOnce();
      }, LIVE_POLL_INTERVAL_MS);
    };

    const pollOnce = async () => {
      if (cancelled) return;
      if (document.visibilityState !== 'visible' || inFlight) {
        scheduleNext();
        return;
      }
      inFlight = true;
      try {
        const t0 = performance.now();
        const board = await apiClient.getPublicBoard(selectedCategoria);
        if (
          !cancelled &&
          board.categoriaId.toLowerCase() === selectedCategoria.toLowerCase()
        ) {
          setBackendConnected(true);
          applyIncomingBoard(board, Math.max(15, Math.round(performance.now() - t0)));
        }
      } catch {
        // Keep current state gracefully if backend is temporarily unreachable
      } finally {
        inFlight = false;
        scheduleNext();
      }
    };

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible' && !cancelled) {
        if (timer) clearTimeout(timer);
        void pollOnce();
      }
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    scheduleNext();

    return () => {
      cancelled = true;
      if (timer) clearTimeout(timer);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, [selectedCategoria, firestoreLive, isOffline, applyIncomingBoard]);

  // Real browser connectivity listeners
  useEffect(() => {
    const handleOnline = () => setBrowserOnline(true);
    const handleOffline = () => setBrowserOnline(false);
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  const refereeMatches = useMemo<BackendMatch[]>(() => {
    return isOffline ? offlinePack.matches : matches;
  }, [isOffline, offlinePack.matches, matches]);

  const downloadedMatchIds = useMemo<string[]>(
    () => offlinePack.matches.map((m) => m.id),
    [offlinePack.matches]
  );

  const activeMatch = useMemo<BackendMatch | null>(() => {
    if (refereeMatches.length === 0) return null;
    return refereeMatches.find((m) => m.id === selectedMatchId) || refereeMatches[0];
  }, [refereeMatches, selectedMatchId]);

  useEffect(() => {
    if (refereeMatches.length === 0) return;
    if (!refereeMatches.some((m) => m.id === selectedMatchId)) {
      setSelectedMatchId(refereeMatches[0].id);
    }
  }, [refereeMatches, selectedMatchId]);

  const clockAnchorRef = useRef<{
    matchId: string;
    baseTotalSeconds: number;
    anchorMs: number;
  } | null>(null);
  const lastClockMatchIdRef = useRef<string>('');

  useEffect(() => {
    if (!activeMatch) {
      lastClockMatchIdRef.current = '';
      clockAnchorRef.current = null;
      setClockRunning(false);
      setClockTime({ minuto: 0, segundo: 0 });
      return;
    }
    lastClockMatchIdRef.current = activeMatch.id;
    if (activeMatch.estado === 'EN_JUEGO') {
      const anchor = computeMatchClockAnchor(activeMatch);
      clockAnchorRef.current = { matchId: activeMatch.id, ...anchor };
      const elapsedSec = Math.max(0, Math.floor((Date.now() - anchor.anchorMs) / 1000));
      const totalSec = anchor.baseTotalSeconds + elapsedSec;
      setClockTime({
        minuto: Math.floor(totalSec / 60),
        segundo: totalSec % 60,
      });
      setClockRunning(true);
      return;
    }
    clockAnchorRef.current = null;
    setClockRunning(false);
    setClockTime({
      minuto: activeMatch.minutoActual,
      segundo: activeMatch.segundoActual,
    });
  }, [activeMatch?.id, activeMatch?.estado]);

  useEffect(() => {
    if (!clockRunning || !activeMatch || activeMatch.estado !== 'EN_JUEGO') {
      if (!clockRunning) {
        clockAnchorRef.current = null;
      }
      return;
    }

    if (!clockAnchorRef.current || clockAnchorRef.current.matchId !== activeMatch.id) {
      if (lastClockMatchIdRef.current === activeMatch.id) {
        clockAnchorRef.current = {
          matchId: activeMatch.id,
          baseTotalSeconds: clockTime.minuto * 60 + clockTime.segundo,
          anchorMs: Date.now(),
        };
      } else {
        clockAnchorRef.current = {
          matchId: activeMatch.id,
          ...computeMatchClockAnchor(activeMatch),
        };
      }
    }

    const syncClock = () => {
      const anchor = clockAnchorRef.current;
      if (!anchor || anchor.matchId !== activeMatch.id) return;
      const elapsedSec = Math.max(0, Math.floor((Date.now() - anchor.anchorMs) / 1000));
      const totalSec = anchor.baseTotalSeconds + elapsedSec;
      setClockTime({
        minuto: Math.floor(totalSec / 60),
        segundo: totalSec % 60,
      });
    };

    syncClock();
    const interval = setInterval(syncClock, 1000);
    return () => clearInterval(interval);
  }, [clockRunning, activeMatch?.id, activeMatch?.estado]);

  const canReferee = authSession?.role === 'ARBITRO' || authSession?.role === 'ADMIN_IMER';

  const downloadMatchForOffline = useCallback(
    async (matchId: string) => {
      if (!canReferee) return;
      let latestMatches = matches;
      let latestRoster = rosterPlayers;
      if (!isOffline) {
        try {
          const [mRes, rRes] = await Promise.all([
            apiClient.listMatches(),
            apiClient.listRefereePlayers(),
          ]);
          latestMatches = mRes;
          latestRoster = rRes;
          setMatches(mRes);
          setRosterPlayers(rRes);
        } catch {
          // fallback to currently loaded state
        }
      }

      const targetMatch = latestMatches.find((m) => m.id === matchId);
      if (!targetMatch) return;

      setOfflinePack((prev) => {
        const nextMatches = [
          ...prev.matches.filter((m) => m.id !== matchId),
          targetMatch,
        ];
        const neededTeamIds = new Set<string>();
        nextMatches.forEach((m) => {
          neededTeamIds.add(m.localTeamId);
          neededTeamIds.add(m.visitorTeamId);
        });
        const mergedRosterMap = new Map<string, BackendRosterPlayer>();
        prev.rosterPlayers.forEach((p) => {
          if (neededTeamIds.has(p.clubId)) mergedRosterMap.set(p.id, p);
        });
        latestRoster.forEach((p) => {
          if (neededTeamIds.has(p.clubId)) mergedRosterMap.set(p.id, p);
        });
        return {
          matches: nextMatches,
          rosterPlayers: Array.from(mergedRosterMap.values()),
          downloadedAtISO: new Date().toISOString(),
        };
      });
    },
    [canReferee, isOffline, matches, rosterPlayers]
  );

  const removeOfflineMatch = useCallback((matchId: string) => {
    setOfflinePack((prev) => {
      const nextMatches = prev.matches.filter((m) => m.id !== matchId);
      const neededTeamIds = new Set<string>();
      nextMatches.forEach((m) => {
        neededTeamIds.add(m.localTeamId);
        neededTeamIds.add(m.visitorTeamId);
      });
      return {
        matches: nextMatches,
        rosterPlayers: prev.rosterPlayers.filter((p) => neededTeamIds.has(p.clubId)),
        downloadedAtISO: nextMatches.length > 0 ? prev.downloadedAtISO : null,
      };
    });
  }, []);

  const clearOfflineQueue = useCallback(() => {
    setOfflineQueue([]);
  }, []);

  const syncOfflineQueueNow = useCallback(async () => {
    if (isOffline || offlineQueue.length === 0) return;
    if (!canReferee) return;

    setSyncStatus('SYNCING');
    const grouped = new Map<string, OfflineQueuedEvent[]>();
    for (const ev of offlineQueue) {
      const list = grouped.get(ev.matchId) || [];
      list.push(ev);
      grouped.set(ev.matchId, list);
    }

    const syncedIds = new Set<string>();
    const t0 = performance.now();
    try {
      for (const [mId, events] of grouped.entries()) {
        const res = await apiClient.sendEventBatch(mId, {
          minutoActual: clockTime.minuto,
          segundoActual: clockTime.segundo,
          events: events.map((e) => ({
            clientEventId: e.clientEventId,
            minuto: e.minuto,
            segundo: e.segundo,
            tipo: e.tipo,
            lado: e.lado,
            jugadorId: e.jugadorId,
            detalle: e.detalle,
            clientTimestampISO: e.clientTimestampISO,
          })),
        });
        const matchSyncedIds = new Set<string>();
        events.forEach((e) => {
          syncedIds.add(e.clientEventId);
          matchSyncedIds.add(e.clientEventId);
        });
        setOfflineQueue((prev) => prev.filter((e) => !matchSyncedIds.has(e.clientEventId)));
        setMatches((prev) => prev.map((m) => (m.id === mId ? res.match : m)));
        setOfflinePack((prev) => ({
          ...prev,
          matches: prev.matches.map((m) => (m.id === mId ? res.match : m)),
        }));
        if (res.publicBoard.categoriaId.toLowerCase() === selectedCategoria.toLowerCase()) {
          applyIncomingBoard(res.publicBoard, Math.max(15, Math.round(performance.now() - t0)), {
            suppressFlash: true,
          });
        }
        broadcastBoardSync({
          categoriaId: res.publicBoard.categoriaId,
          board: res.publicBoard,
        });
      }

      setBackendConnected(true);
      setSyncStatus('IDLE');
      setLastSyncLatencyMs(Math.max(15, Math.round(performance.now() - t0)));
      setLastFlash({
        id: `sync_${Date.now()}`,
        tipo: 'SYNC_BATCH',
        titulo: `COLA OFFLINE SINCRONIZADA (${syncedIds.size} eventos)`,
        subtitulo: 'Eventos verificados con SHA-256 en servidor y publicados en vivo.',
        timestamp: Date.now(),
      });
      await refreshPilotData();
    } catch {
      setSyncStatus('ERROR');
    }
  }, [
    isOffline,
    offlineQueue,
    canReferee,
    clockTime.minuto,
    clockTime.segundo,
    refreshPilotData,
    selectedCategoria,
    applyIncomingBoard,
  ]);

  useEffect(() => {
    if (!isOffline && offlineQueue.length > 0 && canReferee) {
      void syncOfflineQueueNow();
    }
  }, [isOffline, offlineQueue.length, canReferee, syncOfflineQueueNow]);

  const registerMatchEvent = useCallback(
    async (params: {
      lado: TeamSide;
      tipo: EventType;
      jugadorId: string;
      jugadorNombre: string;
      detalle?: string;
    }) => {
      if (!activeMatch || !canReferee) return;
      if (params.tipo === 'GOL' || params.tipo === 'AMARILLA' || params.tipo === 'ROJA') {
        if (activeMatch.estado !== 'EN_JUEGO') return;
        if (!params.jugadorId.trim()) return;
      }

      if (
        params.tipo === 'INICIO_TIEMPO' &&
        (activeMatch.estado === 'EN_JUEGO' || activeMatch.estado === 'FINALIZADO')
      ) {
        return;
      }
      if (params.tipo === 'ENTRETIEMPO' && activeMatch.estado !== 'EN_JUEGO') {
        return;
      }
      if (
        params.tipo === 'FIN_PARTIDO' &&
        (activeMatch.estado === 'PROGRAMADO' || activeMatch.estado === 'FINALIZADO')
      ) {
        return;
      }

      if (params.tipo === 'INICIO_TIEMPO') {
        clockAnchorRef.current = {
          matchId: activeMatch.id,
          baseTotalSeconds: activeMatch.minutoActual * 60 + activeMatch.segundoActual,
          anchorMs: Date.now(),
        };
        setClockRunning(true);
      } else if (params.tipo === 'ENTRETIEMPO' || params.tipo === 'FIN_PARTIDO') {
        clockAnchorRef.current = null;
        setClockRunning(false);
      }

      const clientEventId =
        typeof crypto !== 'undefined' && crypto.randomUUID
          ? crypto.randomUUID()
          : `evt_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
      const nowIso = new Date().toISOString();
      const isControlEvent = CONTROL_EVENT_TYPES.has(params.tipo);
      const equipoNombre = isControlEvent
        ? ''
        : params.lado === 'LOCAL'
        ? activeMatch.localTeamNombre
        : activeMatch.visitorTeamNombre;
      const resolvedJugadorId = isControlEvent ? '' : params.jugadorId;
      const operatorName = authSession?.displayName?.trim() || 'Control de mesa';
      const resolvedJugadorNombre = isControlEvent
        ? operatorName
        : params.jugadorNombre;
      const hashPreview = await sha256Hex(
        `${activeMatch.id}|${clientEventId}|${params.tipo}|${params.lado}|${nowIso}`
      );

      const queued: OfflineQueuedEvent = {
        clientEventId,
        matchId: activeMatch.id,
        minuto: clockTime.minuto,
        segundo: clockTime.segundo,
        tipo: params.tipo,
        lado: params.lado,
        jugadorId: resolvedJugadorId,
        jugadorNombre: resolvedJugadorNombre,
        equipoNombre,
        detalle: params.detalle,
        clientTimestampISO: nowIso,
        hashPreview,
      };

      // Optimistic local scoreboard update (online list + downloaded offline pack)
      const applyOptimistic = (m: BackendMatch): BackendMatch => {
        if (m.id !== activeMatch.id) return m;
        const isLocal = params.lado === 'LOCAL';
        return {
          ...m,
          estado:
            params.tipo === 'INICIO_TIEMPO'
              ? 'EN_JUEGO'
              : params.tipo === 'ENTRETIEMPO'
              ? 'ENTRETIEMPO'
              : params.tipo === 'FIN_PARTIDO'
              ? 'FINALIZADO'
              : m.estado,
          minutoActual: queued.minuto,
          segundoActual: queued.segundo,
          golesLocal: m.golesLocal + (params.tipo === 'GOL' && isLocal ? 1 : 0),
          golesVisitante: m.golesVisitante + (params.tipo === 'GOL' && !isLocal ? 1 : 0),
          amarillasLocal: m.amarillasLocal + (params.tipo === 'AMARILLA' && isLocal ? 1 : 0),
          amarillasVisitante: m.amarillasVisitante + (params.tipo === 'AMARILLA' && !isLocal ? 1 : 0),
          rojasLocal: m.rojasLocal + (params.tipo === 'ROJA' && isLocal ? 1 : 0),
          rojasVisitante: m.rojasVisitante + (params.tipo === 'ROJA' && !isLocal ? 1 : 0),
          eventos: [
            ...m.eventos,
            {
              clientEventId,
              minuto: queued.minuto,
              segundo: queued.segundo,
              tipo: params.tipo,
              lado: params.lado,
              jugadorId: resolvedJugadorId,
              jugadorNombre: resolvedJugadorNombre,
              dorsal: 0,
              equipoId: isControlEvent ? '' : isLocal ? m.localTeamId : m.visitorTeamId,
              equipoNombre,
              detalle: params.detalle,
              clientTimestampISO: nowIso,
              serverTimestampISO: nowIso,
              hashCriptografico: hashPreview,
              registradoPor: operatorName,
            },
          ],
        };
      };

      setMatches((prev) => prev.map(applyOptimistic));
      setOfflinePack((prev) => ({
        ...prev,
        matches: prev.matches.map(applyOptimistic),
      }));

      if (isOffline) {
        setOfflineQueue((prev) => [...prev, queued]);
        return;
      }

      const t0 = performance.now();
      try {
        setSyncStatus('SYNCING');
        const res = await apiClient.sendEventBatch(activeMatch.id, {
          minutoActual: clockTime.minuto,
          segundoActual: clockTime.segundo,
          events: [
            {
              clientEventId,
              minuto: queued.minuto,
              segundo: queued.segundo,
              tipo: params.tipo,
              lado: params.lado,
              jugadorId: resolvedJugadorId,
              detalle: params.detalle,
              clientTimestampISO: nowIso,
            },
          ],
        });
        const latencyMs = Math.max(15, Math.round(performance.now() - t0));
        setMatches((prev) => prev.map((m) => (m.id === activeMatch.id ? res.match : m)));
        setOfflinePack((prev) => ({
          ...prev,
          matches: prev.matches.map((m) => (m.id === activeMatch.id ? res.match : m)),
        }));
        if (res.publicBoard.categoriaId.toLowerCase() === selectedCategoria.toLowerCase()) {
          applyIncomingBoard(res.publicBoard, latencyMs, { suppressFlash: true });
        }
        broadcastBoardSync({
          categoriaId: res.publicBoard.categoriaId,
          board: res.publicBoard,
        });
        setBackendConnected(true);
        setSyncStatus('IDLE');
        setLastSyncLatencyMs(latencyMs);
        setLastFlash({
          id: `flash_${Date.now()}`,
          matchId: activeMatch.id,
          categoriaId: activeMatch.categoriaId,
          tipo: params.tipo,
          titulo: isControlEvent
            ? params.tipo.replace(/_/g, ' ')
            : `${params.tipo} · ${equipoNombre}`,
          subtitulo: isControlEvent
            ? `${activeMatch.localTeamNombre} vs ${activeMatch.visitorTeamNombre} (Min ${queued.minuto}')`
            : `${resolvedJugadorNombre} (Min ${queued.minuto}')`,
          timestamp: Date.now(),
        });
        setCategoryPulse({
          categoriaId: activeMatch.categoriaId,
          tipo: params.tipo,
          timestamp: Date.now(),
        });
        if (params.tipo === 'ROJA' && params.jugadorId) {
          setCarnets((prev) =>
            prev.map((c) =>
              c.id === params.jugadorId
                ? {
                    ...c,
                    estadoDeportivo: 'SANCIONADO',
                    motivoEstado: `Tarjeta Roja directa (Min ${queued.minuto}')`,
                  }
                : c
            )
          );
          void refreshPilotData();
        }
      } catch {
        setSyncStatus('ERROR');
        setOfflineQueue((prev) => [...prev, queued]);
      }
    },
    [activeMatch, authSession?.displayName, clockTime, isOffline, canReferee, refreshPilotData, selectedCategoria, applyIncomingBoard]
  );

  const closeAndSignActa = useCallback(
    async (payload: {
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
    }) => {
      if (!activeMatch || !canReferee || activeMatch.acta?.firmada) return null;
      const updated = await apiClient.closeActa(activeMatch.id, payload);
      setMatches((prev) => prev.map((m) => (m.id === activeMatch.id ? updated : m)));
      setOfflinePack((prev) => ({
        ...prev,
        matches: prev.matches.map((m) => (m.id === activeMatch.id ? updated : m)),
      }));
      await refreshPilotData();
      const latestBoard = await apiClient.getPublicBoard(updated.categoriaId).catch(() => null);
      if (
        latestBoard &&
        latestBoard.categoriaId.toLowerCase() === selectedCategoria.toLowerCase()
      ) {
        applyIncomingBoard(latestBoard, 15, { suppressFlash: true });
      }
      broadcastBoardSync({
        categoriaId: updated.categoriaId,
        board: latestBoard || undefined,
      });
      setLastFlash({
        id: `acta_${Date.now()}`,
        matchId: activeMatch.id,
        categoriaId: updated.categoriaId,
        tipo: 'FIN_PARTIDO',
        titulo: 'ACTA OFICIAL FIRMADA Y SELLADA (SHA-256)',
        subtitulo: `${updated.localTeamNombre} ${updated.golesLocal} - ${updated.golesVisitante} ${updated.visitorTeamNombre}`,
        timestamp: Date.now(),
      });
      setCategoryPulse({
        categoriaId: updated.categoriaId,
        tipo: 'FIN_PARTIDO',
        timestamp: Date.now(),
      });
      return updated.acta;
    },
    [activeMatch, canReferee, refreshPilotData, selectedCategoria, applyIncomingBoard]
  );

  const addLocalCarnet = useCallback((carnet: PlayerCarnet) => {
    setCarnets((prev) => [carnet, ...prev.filter((c) => c.id !== carnet.id)]);
    setSelectedCarnetId(carnet.id);
  }, []);

  const loginWithPin = useCallback(
    async (pin: string, role: UserRole, displayName?: string) => {
      if (isOffline) {
        const offlineSession = await verifyOfflineLogin(pin, role, displayName);
        setAuthSession(offlineSession);
        setLoginModalRole(null);
        return;
      }
      try {
        const session = await apiClient.login(pin, role, displayName);
        setAuthSession(session);
        setLoginModalRole(null);
      } catch (err: unknown) {
        if (err instanceof ApiError && err.status === 0) {
          const offlineSession = await verifyOfflineLogin(pin, role, displayName);
          setAuthSession(offlineSession);
          setLoginModalRole(null);
          return;
        }
        throw err;
      }
    },
    [isOffline]
  );

  const logout = useCallback(() => {
    apiClient.logout();
    setAuthSession(null);
    setVenues([]);
    setPlayers([]);
    setRosterPlayers([]);
  }, []);

  const availableCategories = useMemo(() => {
    const seen = new Set<string>();
    const list: string[] = [];
    const addCat = (c?: string) => {
      const clean = (c || '').trim();
      if (!clean) return;
      if (!seen.has(clean.toLowerCase())) {
        seen.add(clean.toLowerCase());
        list.push(clean);
      }
    };
    IMER_CATEGORIES.forEach(addCat);
    teams.forEach((t) => addCat(t.categoriaId));
    matches.forEach((m) => addCat(m.categoriaId));
    addCat(selectedCategoria);
    return list;
  }, [teams, matches, selectedCategoria]);

  return (
    <TournamentContext.Provider
      value={{
        activeTab,
        setActiveTab,
        themeMode,
        setThemeMode,
        authSession,
        loginModalRole,
        openLoginModal: (role = 'ARBITRO') => setLoginModalRole(role),
        closeLoginModal: () => setLoginModalRole(null),
        loginWithPin,
        logout,
        backendConnected,
        firestoreLive,
        browserOnline,
        simulatedOffline,
        isOffline,
        toggleSimulatedOffline: () => setSimulatedOffline((v) => !v),
        syncStatus,
        lastSyncLatencyMs,
        lastFlash,
        categoryPulse,
        selectedCategoria,
        setSelectedCategoria,
        availableCategories,
        publicBoard,
        matches,
        refereeMatches,
        downloadedMatchIds,
        offlinePackRoster: offlinePack.rosterPlayers,
        offlinePackDownloadedAtISO: offlinePack.downloadedAtISO,
        downloadMatchForOffline,
        removeOfflineMatch,
        clearOfflineQueue,
        selectedMatchId,
        setSelectedMatchId,
        activeMatch,
        venues,
        teams,
        players,
        rosterPlayers,
        carnets,
        selectedCarnetId,
        setSelectedCarnetId,
        addLocalCarnet,
        offlineQueue,
        clockRunning,
        setClockRunning,
        clockTime,
        registerMatchEvent,
        syncOfflineQueueNow,
        closeAndSignActa,
        refreshPilotData,
        whatsAppModal,
        openWhatsAppModal: (state) => setWhatsAppModal(state),
        closeWhatsAppModal: () => setWhatsAppModal(null),
      }}
    >
      {children}
    </TournamentContext.Provider>
  );
};

export function useTournament(): TournamentContextValue {
  const ctx = useContext(TournamentContext);
  if (!ctx) throw new Error('useTournament must be used inside TournamentProvider');
  return ctx;
}