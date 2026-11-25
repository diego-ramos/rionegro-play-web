import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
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
import { apiClient, getStoredAuth } from '../services/apiClient';
import { subscribePublicBoard } from '../services/firestoreClient';
import { sha256Hex } from '../utils/cryptoHash';

const STORAGE_KEY_OFFLINE_QUEUE = 'rionegro_play_offline_queue_v2';
const STORAGE_KEY_THEME = 'rionegro_play_theme_v1';
const STORAGE_KEY_CARNETS = 'rionegro_play_carnets_v3';
const LEGACY_STORAGE_KEY_CARNETS = 'rionegro_play_carnets_v2';
const STORAGE_KEY_CATEGORY = 'rionegro_play_selected_cat_v1';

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

export interface FlashNotification {
  id: string;
  tipo: string;
  titulo: string;
  subtitulo: string;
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
  selectedCategoria: string;
  setSelectedCategoria: (cat: string) => void;
  availableCategories: string[];
  publicBoard: BackendPublicBoard;
  matches: BackendMatch[];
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
    firmanteArbitro: string;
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

  const setSelectedCategoria = useCallback((cat: string) => {
    const clean = cat.trim() || env.defaultCategoria;
    setSelectedCategoriaState(clean);
    try {
      localStorage.setItem(STORAGE_KEY_CATEGORY, clean);
    } catch {
      // ignore
    }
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

      if (apiMatches.status === 'fulfilled') {
        setBackendConnected(true);
        setLastSyncLatencyMs(Math.max(15, Math.round(performance.now() - t0)));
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
        setPublicBoard(boardRes.value);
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
            fotoUrl: '',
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
  }, [selectedCategoria]);

  useEffect(() => {
    void refreshPilotData();
  }, [refreshPilotData, authSession]);

  // Firestore real-time subscription (<500ms) on public_boards
  useEffect(() => {
    const unsubscribe = subscribePublicBoard(
      env.torneoId,
      selectedCategoria,
      (board, latencyMs) => {
        setFirestoreLive(true);
        setLastSyncLatencyMs(latencyMs);
        setPublicBoard(board);
      },
      () => {
        setFirestoreLive(false);
      }
    );
    return unsubscribe;
  }, [selectedCategoria]);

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

  const activeMatch = useMemo<BackendMatch | null>(() => {
    if (matches.length === 0) return null;
    return matches.find((m) => m.id === selectedMatchId) || matches[0];
  }, [matches, selectedMatchId]);

  useEffect(() => {
    if (!activeMatch) {
      setClockTime({ minuto: 0, segundo: 0 });
      return;
    }
    setClockTime({
      minuto: activeMatch.minutoActual,
      segundo: activeMatch.segundoActual,
    });
  }, [activeMatch?.id]);

  useEffect(() => {
    if (!clockRunning || !activeMatch || activeMatch.estado === 'FINALIZADO') return;
    const interval = setInterval(() => {
      setClockTime((prev) => {
        const nextSec = prev.segundo + 1;
        if (nextSec >= 60) {
          return { minuto: prev.minuto + 1, segundo: 0 };
        }
        return { minuto: prev.minuto, segundo: nextSec };
      });
    }, 1000);
    return () => clearInterval(interval);
  }, [clockRunning, activeMatch]);

  const syncOfflineQueueNow = useCallback(async () => {
    if (isOffline || offlineQueue.length === 0) return;
    if (!authSession) return;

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
        events.forEach((e) => syncedIds.add(e.clientEventId));
        setMatches((prev) => prev.map((m) => (m.id === mId ? res.match : m)));
        if (res.publicBoard.categoriaId.toLowerCase() === selectedCategoria.toLowerCase()) {
          setPublicBoard(res.publicBoard);
        }
      }

      setOfflineQueue((prev) => prev.filter((e) => !syncedIds.has(e.clientEventId)));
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
    authSession,
    clockTime.minuto,
    clockTime.segundo,
    refreshPilotData,
    selectedCategoria,
  ]);

  useEffect(() => {
    if (!isOffline && offlineQueue.length > 0 && authSession) {
      void syncOfflineQueueNow();
    }
  }, [isOffline, offlineQueue.length, authSession, syncOfflineQueueNow]);

  const registerMatchEvent = useCallback(
    async (params: {
      lado: TeamSide;
      tipo: EventType;
      jugadorId: string;
      jugadorNombre: string;
      detalle?: string;
    }) => {
      if (!activeMatch) return;

      const clientEventId =
        typeof crypto !== 'undefined' && crypto.randomUUID
          ? crypto.randomUUID()
          : `evt_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
      const nowIso = new Date().toISOString();
      const equipoNombre =
        params.lado === 'LOCAL' ? activeMatch.localTeamNombre : activeMatch.visitorTeamNombre;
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
        jugadorId: params.jugadorId,
        jugadorNombre: params.jugadorNombre,
        equipoNombre,
        detalle: params.detalle,
        clientTimestampISO: nowIso,
        hashPreview,
      };

      // Optimistic local scoreboard update
      setMatches((prev) =>
        prev.map((m) => {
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
                jugadorId: params.jugadorId,
                jugadorNombre: params.jugadorNombre,
                dorsal: 0,
                equipoId: isLocal ? m.localTeamId : m.visitorTeamId,
                equipoNombre,
                detalle: params.detalle,
                clientTimestampISO: nowIso,
                serverTimestampISO: nowIso,
                hashCriptografico: hashPreview,
              },
            ],
          };
        })
      );

      if (isOffline || !authSession) {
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
              jugadorId: params.jugadorId,
              detalle: params.detalle,
              clientTimestampISO: nowIso,
            },
          ],
        });
        setMatches((prev) => prev.map((m) => (m.id === activeMatch.id ? res.match : m)));
        if (res.publicBoard.categoriaId.toLowerCase() === selectedCategoria.toLowerCase()) {
          setPublicBoard(res.publicBoard);
        }
        setBackendConnected(true);
        setSyncStatus('IDLE');
        setLastSyncLatencyMs(Math.max(15, Math.round(performance.now() - t0)));
        setLastFlash({
          id: `flash_${Date.now()}`,
          tipo: params.tipo,
          titulo: `${params.tipo} · ${equipoNombre}`,
          subtitulo: `${params.jugadorNombre} (Min ${queued.minuto}')`,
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
    [activeMatch, clockTime, isOffline, authSession, refreshPilotData, selectedCategoria]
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
      firmanteArbitro: string;
      firmanteDelegadoLocal: string;
      firmanteDelegadoVisitante: string;
    }) => {
      if (!activeMatch) return null;
      const updated = await apiClient.closeActa(activeMatch.id, payload);
      setMatches((prev) => prev.map((m) => (m.id === activeMatch.id ? updated : m)));
      await refreshPilotData();
      setLastFlash({
        id: `acta_${Date.now()}`,
        tipo: 'FIN_PARTIDO',
        titulo: 'ACTA OFICIAL FIRMADA Y SELLADA (SHA-256)',
        subtitulo: `${updated.localTeamNombre} ${updated.golesLocal} - ${updated.golesVisitante} ${updated.visitorTeamNombre}`,
        timestamp: Date.now(),
      });
      return updated.acta;
    },
    [activeMatch, refreshPilotData]
  );

  const addLocalCarnet = useCallback((carnet: PlayerCarnet) => {
    setCarnets((prev) => [carnet, ...prev.filter((c) => c.id !== carnet.id)]);
    setSelectedCarnetId(carnet.id);
  }, []);

  const loginWithPin = useCallback(async (pin: string, role: UserRole, displayName?: string) => {
    const session = await apiClient.login(pin, role, displayName);
    setAuthSession(session);
    setLoginModalRole(null);
  }, []);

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
        selectedCategoria,
        setSelectedCategoria,
        availableCategories,
        publicBoard,
        matches,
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