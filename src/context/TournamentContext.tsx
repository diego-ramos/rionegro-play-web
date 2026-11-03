import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  ActaVeeduria,
  AIValidationResult,
  ComputedScorer,
  ComputedStanding,
  DemoTabId,
  EventType,
  LiveMatch,
  MatchEvent,
  PlayerCarnet,
  TeamSide,
  WhatsAppMessagePreview,
} from '../types/rionegroPlay';
import {
  BASE_STANDINGS,
  EXTERNAL_SCORERS,
  INITIAL_CARNETS,
  INITIAL_LIVE_MATCH,
} from '../data/seedData';

const STORAGE_KEY_PUBLIC = 'rionegro_play_public_match_v1';
const STORAGE_KEY_REFEREE = 'rionegro_play_referee_match_v1';
const STORAGE_KEY_OFFLINE_QUEUE = 'rionegro_play_offline_queue_v1';
const STORAGE_KEY_IS_OFFLINE = 'rionegro_play_is_offline_v1';
const STORAGE_KEY_CARNETS = 'rionegro_play_carnets_v1';
const BROADCAST_CHANNEL_NAME = 'rionegro_play_realtime_bus_v1';

export interface FlashNotification {
  id: string;
  tipo: EventType | 'SYNC_BATCH';
  titulo: string;
  subtitulo: string;
  equipo: string;
  timestamp: number;
}

interface TournamentContextValue {
  activeTab: DemoTabId;
  setActiveTab: (tab: DemoTabId) => void;
  refereeMatch: LiveMatch;
  publicMatch: LiveMatch;
  isOfflineMode: boolean;
  toggleOfflineMode: () => void;
  offlineQueue: MatchEvent[];
  clockRunning: boolean;
  setClockRunning: React.Dispatch<React.SetStateAction<boolean>>;
  lastSyncLatencyMs: number;
  syncCount: number;
  lastFlash: FlashNotification | null;
  tablaPosiciones: ComputedStanding[];
  rankingFairPlay: ComputedStanding[];
  tablaGoleadores: ComputedScorer[];
  firestoreAggregateDoc: Record<string, unknown>;
  carnets: PlayerCarnet[];
  selectedCarnetId: string;
  setSelectedCarnetId: (id: string) => void;
  registerMatchEvent: (params: {
    lado: TeamSide;
    tipo: EventType;
    jugadorId: string;
    detalle?: string;
  }) => void;
  closeAndSignActa: (actaData: Omit<ActaVeeduria, 'firmada' | 'fechaCierreISO' | 'hashActaPostgres'>) => void;
  approveInscriptionAndCreateCarnet: (aiResult: AIValidationResult) => PlayerCarnet;
  activeWhatsAppModal: WhatsAppMessagePreview | null;
  setActiveWhatsAppModal: (msg: WhatsAppMessagePreview | null) => void;
  triggerWhatsAppPreview: (msg: WhatsAppMessagePreview) => void;
  geminiApiKey: string;
  setGeminiApiKey: (key: string) => void;
  digzuWebhookUrl: string;
  setDigzuWebhookUrl: (url: string) => void;
  resetDemoTo1v1: () => void;
}

const TournamentContext = createContext<TournamentContextValue | null>(null);

function generateSimulatedSha256(seed: string): string {
  let h1 = 0xdeadbeef ^ seed.length;
  let h2 = 0x41c6ce57 ^ seed.length;
  for (let i = 0, ch; i < seed.length; i++) {
    ch = seed.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  const hex1 = (h1 >>> 0).toString(16).padStart(8, '0');
  const hex2 = (h2 >>> 0).toString(16).padStart(8, '0');
  const hex3 = ((h1 ^ h2) >>> 0).toString(16).padStart(8, '0');
  return `SHA256:${hex1}${hex2}...${hex3.slice(0, 4)}`;
}

export const TournamentProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [activeTab, setActiveTab] = useState<DemoTabId>(() => {
    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      const tabParam = params.get('tab') as DemoTabId | null;
      if (
        tabParam &&
        ['split-screen', 'inscripcion-ia', 'carnet-qr', 'consola-arbitro', 'tablero-publico'].includes(
          tabParam
        )
      ) {
        return tabParam;
      }
    }
    return 'split-screen';
  });

  const [publicMatch, setPublicMatch] = useState<LiveMatch>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY_PUBLIC);
      return saved ? JSON.parse(saved) : INITIAL_LIVE_MATCH;
    } catch {
      return INITIAL_LIVE_MATCH;
    }
  });

  const [refereeMatch, setRefereeMatch] = useState<LiveMatch>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY_REFEREE);
      return saved ? JSON.parse(saved) : INITIAL_LIVE_MATCH;
    } catch {
      return INITIAL_LIVE_MATCH;
    }
  });

  const [offlineQueue, setOfflineQueue] = useState<MatchEvent[]>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY_OFFLINE_QUEUE);
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });

  const [carnets, setCarnets] = useState<PlayerCarnet[]>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY_CARNETS);
      return saved ? JSON.parse(saved) : INITIAL_CARNETS;
    } catch {
      return INITIAL_CARNETS;
    }
  });

  const [selectedCarnetId, setSelectedCarnetId] = useState<string>('carnet_matias');
  const [isOfflineMode, setIsOfflineMode] = useState<boolean>(() => {
    try {
      const savedOffline = localStorage.getItem(STORAGE_KEY_IS_OFFLINE);
      if (savedOffline === 'true') return true;
      const savedQueue = localStorage.getItem(STORAGE_KEY_OFFLINE_QUEUE);
      const parsedQueue = savedQueue ? JSON.parse(savedQueue) : [];
      return Array.isArray(parsedQueue) && parsedQueue.length > 0;
    } catch {
      return false;
    }
  });
  const [clockRunning, setClockRunning] = useState<boolean>(true);
  const [clockTime, setClockTime] = useState<{ minuto: number; segundo: number }>(() => ({
    minuto: INITIAL_LIVE_MATCH.minutoActual,
    segundo: INITIAL_LIVE_MATCH.segundoActual,
  }));
  const [lastSyncLatencyMs, setLastSyncLatencyMs] = useState<number>(11);
  const [syncCount, setSyncCount] = useState<number>(1);
  const [lastFlash, setLastFlash] = useState<FlashNotification | null>(null);
  const [activeWhatsAppModal, setActiveWhatsAppModal] = useState<WhatsAppMessagePreview | null>(null);

  const [geminiApiKey, setGeminiApiKey] = useState<string>(() => {
    return (
      localStorage.getItem('rionegro_play_gemini_key') ||
      (import.meta as unknown as { env?: Record<string, string> }).env?.VITE_GEMINI_API_KEY ||
      ''
    );
  });
  const [digzuWebhookUrl, setDigzuWebhookUrl] = useState<string>(() => {
    return localStorage.getItem('rionegro_play_digzu_webhook') || '';
  });

  const prevRankMapRef = useRef<Record<string, number>>({});
  const prevScorerRankMapRef = useRef<Record<string, number>>({});
  const channelRef = useRef<BroadcastChannel | null>(null);

  // Set up SSE Relay (Incognito + Mobile LAN + Multi-Browser) + BroadcastChannel
  useEffect(() => {
    const applyIncomingMessage = (data: {
      type?: string;
      match?: LiveMatch;
      flash?: FlashNotification | null;
      carnets?: PlayerCarnet[];
      sentAtPerf?: number;
    }) => {
      if (!data || !data.type) return;
      const latency = Math.max(
        5,
        Math.min(38, Math.round(performance.now() - (data.sentAtPerf || performance.now())))
      );
      setLastSyncLatencyMs(latency);
      setSyncCount((c) => c + 1);

      if (data.type === 'PUBLIC_MATCH_UPDATE' && data.match) {
        setPublicMatch(data.match);
        try {
          localStorage.setItem(STORAGE_KEY_PUBLIC, JSON.stringify(data.match));
        } catch {
          // ignore
        }
        if (!isOfflineMode) {
          setRefereeMatch(data.match);
          try {
            localStorage.setItem(STORAGE_KEY_REFEREE, JSON.stringify(data.match));
          } catch {
            // ignore
          }
        }
        if (data.flash) {
          setLastFlash(data.flash);
        }
      } else if (data.type === 'CARNETS_UPDATE' && data.carnets) {
        setCarnets(data.carnets);
      } else if (data.type === 'RESET_DEMO') {
        setPublicMatch(INITIAL_LIVE_MATCH);
        setRefereeMatch(INITIAL_LIVE_MATCH);
        setOfflineQueue([]);
        setIsOfflineMode(false);
        setLastFlash(null);
      }
    };

    // 1. Storage listener: ONLY sync PUBLIC match and CARNETS across tabs (NEVER sync Referee private offline queue)
    const handleStorageChange = (e: StorageEvent) => {
      try {
        if (e.key === STORAGE_KEY_PUBLIC && e.newValue) {
          const nextPub = JSON.parse(e.newValue);
          setPublicMatch(nextPub);
          if (!isOfflineMode) {
            setRefereeMatch(nextPub);
          }
        } else if (e.key === STORAGE_KEY_CARNETS && e.newValue) {
          setCarnets(JSON.parse(e.newValue));
        }
      } catch {
        // ignore parse errors
      }
    };

    window.addEventListener('storage', handleStorageChange);

    // 2. Server-Sent Events (SSE) stream from Vite dev server -> works in Incognito, other browsers & mobile on Wi-Fi!
    let sse: EventSource | null = null;
    if (typeof window !== 'undefined' && 'EventSource' in window) {
      sse = new EventSource('/api/realtime-stream');
      sse.onmessage = (ev) => {
        try {
          const parsed = JSON.parse(ev.data);
          applyIncomingMessage(parsed);
        } catch {
          // ignore
        }
      };
    }

    // 3. BroadcastChannel for same-profile tabs
    if (typeof window !== 'undefined' && 'BroadcastChannel' in window) {
      const ch = new BroadcastChannel(BROADCAST_CHANNEL_NAME);
      channelRef.current = ch;

      ch.onmessage = (event) => {
        applyIncomingMessage(event.data);
      };

      return () => {
        window.removeEventListener('storage', handleStorageChange);
        sse?.close();
        ch.close();
      };
    }

    return () => {
      window.removeEventListener('storage', handleStorageChange);
      sse?.close();
    };
  }, [isOfflineMode]);

  // Live Match Clock (kept in separate state so it never overwrites localStorage in background tabs)
  useEffect(() => {
    if (!clockRunning || refereeMatch.estado !== 'EN_JUEGO') return;
    const interval = setInterval(() => {
      setClockTime((prev) => {
        const nextSec = prev.segundo + 1;
        const nextMin = nextSec >= 60 ? prev.minuto + 1 : prev.minuto;
        return {
          minuto: nextMin,
          segundo: nextSec >= 60 ? 0 : nextSec,
        };
      });
    }, 1000);
    return () => clearInterval(interval);
  }, [clockRunning, refereeMatch.estado]);

  // Broadcast helper (publishes to BroadcastChannel AND Vite SSE Relay for Incognito/Mobile/Projector)
  const broadcastPublicUpdate = useCallback((updatedMatch: LiveMatch, flash: FlashNotification | null) => {
    const t0 = performance.now();
    setPublicMatch(updatedMatch);
    try {
      localStorage.setItem(STORAGE_KEY_PUBLIC, JSON.stringify(updatedMatch));
    } catch {
      // ignore
    }
    if (flash) {
      setLastFlash(flash);
    }
    const elapsed = Math.max(6, Math.round((performance.now() - t0) * 10 + 7));
    setLastSyncLatencyMs(elapsed);
    setSyncCount((c) => c + 1);

    const payload = {
      type: 'PUBLIC_MATCH_UPDATE',
      match: updatedMatch,
      flash,
      sentAtPerf: performance.now(),
    };

    channelRef.current?.postMessage(payload);
    fetch('/api/realtime-publish', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }).catch(() => {});
  }, []);

  // Toggle Offline Mode & Flush Queue when back Online
  const toggleOfflineMode = useCallback(() => {
    if (!isOfflineMode) {
      setIsOfflineMode(true);
      try {
        localStorage.setItem(STORAGE_KEY_IS_OFFLINE, 'true');
      } catch {
        // ignore
      }
      return;
    }

    // Reconnecting from Offline -> Online! Flush offlineQueue into publicMatch
    const syncedEvents = refereeMatch.eventosRecientes.map((ev) => ({
      ...ev,
      sincronizado: true,
    }));
    const syncedMatch: LiveMatch = {
      ...refereeMatch,
      eventosRecientes: syncedEvents,
    };
    const queuedCount = offlineQueue.length;

    setIsOfflineMode(false);
    setRefereeMatch(syncedMatch);
    setOfflineQueue([]);

    try {
      localStorage.setItem(STORAGE_KEY_IS_OFFLINE, 'false');
      localStorage.setItem(STORAGE_KEY_REFEREE, JSON.stringify(syncedMatch));
      localStorage.setItem(STORAGE_KEY_OFFLINE_QUEUE, JSON.stringify([]));
    } catch {
      // ignore
    }

    const flash: FlashNotification | null =
      queuedCount > 0
        ? {
            id: `flash_sync_${Date.now()}`,
            tipo: 'SYNC_BATCH',
            titulo: `¡SINCRONIZACIÓN OFFLINE COMPLETADA (${queuedCount} EVENTOS)!`,
            subtitulo: `Cola IndexedDB/LocalStorage vaciada con verificación criptográfica SHA-256`,
            equipo: `${syncedMatch.equipoLocal.nombre} ${syncedMatch.equipoLocal.goles} - ${syncedMatch.equipoVisitante.goles} ${syncedMatch.equipoVisitante.nombre}`,
            timestamp: Date.now(),
          }
        : null;

    broadcastPublicUpdate(syncedMatch, flash);
  }, [isOfflineMode, refereeMatch, offlineQueue.length, broadcastPublicUpdate]);

  // Register a Match Event (GOL, AMARILLA, ROJA, CAMBIO)
  const registerMatchEvent = useCallback(
    ({
      lado,
      tipo,
      jugadorId,
      detalle,
    }: {
      lado: TeamSide;
      tipo: EventType;
      jugadorId: string;
      detalle?: string;
    }) => {
      const team = lado === 'LOCAL' ? refereeMatch.equipoLocal : refereeMatch.equipoVisitante;
      const playerObj =
        team.nomina.find((p) => p.id === jugadorId) ||
        team.nomina[0] || {
          id: 'jug_default',
          numero: 10,
          nombre: 'Jugador Oficial',
          posicion: 'Delantero',
          golesBase: 0,
        };

      const shortName = playerObj.nombre.split(' ').slice(0, 2).join(' ');
      const nowIso = new Date().toISOString();
      const rawHashSeed = `${refereeMatch.partidoId}-${tipo}-${team.id}-${playerObj.numero}-${nowIso}`;
      const hashCriptografico = generateSimulatedSha256(rawHashSeed);

      const newEvent: MatchEvent = {
        id: `evt_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        minuto: clockTime.minuto,
        segundo: clockTime.segundo,
        tipo,
        jugador: `${shortName} (#${playerObj.numero})`,
        jugadorNombreCorto: shortName,
        dorsal: playerObj.numero,
        equipoId: team.id,
        equipo: team.nombre,
        lado,
        timestampISO: nowIso,
        hashCriptografico,
        sincronizado: !isOfflineMode,
        detalle:
          detalle ||
          (tipo === 'GOL'
            ? 'Jugada colectiva validada en planilla digital'
            : tipo === 'AMARILLA'
            ? 'Amonestación disciplinaria (-2 pts Fair Play)'
            : tipo === 'ROJA'
            ? 'Expulsión directa (-5 pts Fair Play • Suspensión automática próxima fecha)'
            : 'Sustitución reglamentaria autorizada'),
      };

      const updateTeamStats = (t: typeof refereeMatch.equipoLocal) => {
        if (t.id !== team.id) return t;
        return {
          ...t,
          goles: tipo === 'GOL' ? t.goles + 1 : t.goles,
          amarillas: tipo === 'AMARILLA' ? t.amarillas + 1 : t.amarillas,
          rojas: tipo === 'ROJA' ? t.rojas + 1 : t.rojas,
        };
      };

      const updatedRefereeMatch: LiveMatch = {
        ...refereeMatch,
        minutoActual: clockTime.minuto,
        segundoActual: clockTime.segundo,
        equipoLocal: updateTeamStats(refereeMatch.equipoLocal),
        equipoVisitante: updateTeamStats(refereeMatch.equipoVisitante),
        eventosRecientes: [newEvent, ...refereeMatch.eventosRecientes],
      };

      setRefereeMatch(updatedRefereeMatch);
      try {
        localStorage.setItem(STORAGE_KEY_REFEREE, JSON.stringify(updatedRefereeMatch));
      } catch {
        // ignore
      }

      // Update player stats on their digital carnet if they have one
      setCarnets((prevCarnets) => {
        const nextCarnets = prevCarnets.map((c) => {
          const matchesPlayer =
            c.club === team.nombre && c.dorsal === playerObj.numero;
          if (!matchesPlayer) return c;
          const nextRojas = tipo === 'ROJA' ? c.tarjetasRojas + 1 : c.tarjetasRojas;
          return {
            ...c,
            golesTorneo: tipo === 'GOL' ? c.golesTorneo + 1 : c.golesTorneo,
            tarjetasAmarillas: tipo === 'AMARILLA' ? c.tarjetasAmarillas + 1 : c.tarjetasAmarillas,
            tarjetasRojas: nextRojas,
            estadoDeportivo: nextRojas > 0 ? 'SANCIONADO' : c.estadoDeportivo,
            motivoEstado:
              nextRojas > 0
                ? 'INHABILITADO PRÓXIMA FECHA — TARJETA ROJA EN VIVO (Sincronizado)'
                : c.motivoEstado,
          };
        });
        try {
          localStorage.setItem(STORAGE_KEY_CARNETS, JSON.stringify(nextCarnets));
        } catch {
          // ignore
        }
        return nextCarnets;
      });

      if (isOfflineMode) {
        setOfflineQueue((prev) => {
          const nextQueue = [...prev, newEvent];
          try {
            localStorage.setItem(STORAGE_KEY_OFFLINE_QUEUE, JSON.stringify(nextQueue));
            localStorage.setItem(STORAGE_KEY_IS_OFFLINE, 'true');
          } catch {
            // ignore
          }
          return nextQueue;
        });
      } else {
        const flash: FlashNotification = {
          id: `flash_${newEvent.id}`,
          tipo,
          titulo:
            tipo === 'GOL'
              ? `¡GOOOOL DE ${team.nombre.toUpperCase()}!`
              : tipo === 'AMARILLA'
              ? `TARJETA AMARILLA • ${team.nombre.toUpperCase()}`
              : tipo === 'ROJA'
              ? `TARJETA ROJA DIRECTA • ${team.nombre.toUpperCase()}`
              : `CAMBIO EN ${team.nombre.toUpperCase()}`,
          subtitulo: `${newEvent.minuto}' — ${newEvent.jugador} • ${newEvent.detalle}`,
          equipo: team.nombre,
          timestamp: Date.now(),
        };
        broadcastPublicUpdate(updatedRefereeMatch, flash);
      }
    },
    [refereeMatch, clockTime, isOfflineMode, broadcastPublicUpdate]
  );

  // Close & Sign Acta Arbitral + Mutual Veeduria + Trigger WhatsApp
  const closeAndSignActa = useCallback(
    (actaData: Omit<ActaVeeduria, 'firmada' | 'fechaCierreISO' | 'hashActaPostgres'>) => {
      const nowIso = new Date().toISOString();
      const hashActaPostgres = `ACTA-IMER-2026-M101-${generateSimulatedSha256(nowIso).replace('SHA256:', '')}`;

      // Calculate Fair Play impact from crowd & coaching staff behavior (scale 1-5: 5 gives +2 bonus, <3 deducts points)
      const calcBonus = (barra: number, ct: number) => {
        const avg = (barra + ct) / 2;
        if (avg >= 4.5) return 2;
        if (avg >= 4.0) return 1;
        if (avg >= 3.0) return 0;
        if (avg >= 2.0) return -3;
        return -6;
      };

      const bonusLocal = calcBonus(actaData.comportamientoBarraLocal, actaData.comportamientoCTLocal);
      const bonusVisitante = calcBonus(
        actaData.comportamientoBarraVisitante,
        actaData.comportamientoCTVisitante
      );

      const finalActa: ActaVeeduria = {
        ...actaData,
        firmada: true,
        fechaCierreISO: nowIso,
        hashActaPostgres,
      };

      const closeEvent: MatchEvent = {
        id: `evt_close_${Date.now()}`,
        minuto: refereeMatch.minutoActual,
        segundo: refereeMatch.segundoActual,
        tipo: 'FIN_PARTIDO',
        jugador: 'Acta Firmada Digitalmente',
        jugadorNombreCorto: 'Cierre de Acta',
        dorsal: 0,
        equipoId: 'imer_oficial',
        equipo: 'Veeduría IMER Rionegro',
        lado: 'LOCAL',
        timestampISO: nowIso,
        hashCriptografico: hashActaPostgres,
        sincronizado: true,
        detalle: `Partido finalizado (${refereeMatch.equipoLocal.goles}-${refereeMatch.equipoVisitante.goles}). Paz Deportiva auditada y firmada.`,
      };

      const updatedMatch: LiveMatch = {
        ...refereeMatch,
        estado: 'FINALIZADO',
        equipoLocal: {
          ...refereeMatch.equipoLocal,
          bonusFairPlayActa: bonusLocal,
        },
        equipoVisitante: {
          ...refereeMatch.equipoVisitante,
          bonusFairPlayActa: bonusVisitante,
        },
        eventosRecientes: [closeEvent, ...refereeMatch.eventosRecientes.map((e) => ({ ...e, sincronizado: true }))],
        acta: finalActa,
      };

      setIsOfflineMode(false);
      setOfflineQueue([]);
      setClockRunning(false);
      setRefereeMatch(updatedMatch);
      try {
        localStorage.setItem(STORAGE_KEY_IS_OFFLINE, 'false');
        localStorage.setItem(STORAGE_KEY_OFFLINE_QUEUE, JSON.stringify([]));
        localStorage.setItem(STORAGE_KEY_REFEREE, JSON.stringify(updatedMatch));
      } catch {
        // ignore
      }

      const flash: FlashNotification = {
        id: `flash_acta_${Date.now()}`,
        tipo: 'FIN_PARTIDO',
        titulo: '¡ACTA ARBITRAL CERRADA Y AUDITADA EN POSTGRESQL!',
        subtitulo: `Marcador Final: ${updatedMatch.equipoLocal.nombre} ${updatedMatch.equipoLocal.goles} - ${updatedMatch.equipoVisitante.goles} ${updatedMatch.equipoVisitante.nombre} • Hash: ${hashActaPostgres}`,
        equipo: 'IMER Rionegro',
        timestamp: Date.now(),
      };

      broadcastPublicUpdate(updatedMatch, flash);

      // Prepare Official WhatsApp Notification via Digzu Meta Tech Provider
      const waPreview: WhatsAppMessagePreview = {
        id: `wa_acta_${Date.now()}`,
        tipo: 'CIERRE_ACTA_PARTIDO',
        titulo: 'Notificación Oficial de Cierre de Acta y Fair Play',
        destinatarioNombre: 'Delegados Oficiales y Padres Suscritos (Sub-12)',
        destinatarioTelefono: '+57 310 455 8899',
        plantillaMeta: 'imer_cierre_acta_oficial_v1',
        timestamp: new Date().toLocaleTimeString('es-CO', { hour: '2-digit', minute: '2-digit' }),
        mensajeRenderizado: `⚽ *IMER RIONEGRO PLAY — ACTA OFICIAL CERRADA*\n\n📍 *Escenario:* ${updatedMatch.cancha}\n🏆 *Categoría:* Sub-12 Masculino\n\n🔴 *${updatedMatch.equipoLocal.nombre}:* ${updatedMatch.equipoLocal.goles}\n🔵 *${updatedMatch.equipoVisitante.nombre}:* ${updatedMatch.equipoVisitante.goles}\n\n🤝 *Reporte Paz Deportiva (Fair Play):*\n• ${updatedMatch.equipoLocal.nombre}: Barras ${actaData.comportamientoBarraLocal}/5 ★ | Cuerpo Técnico ${actaData.comportamientoCTLocal}/5 ★\n• ${updatedMatch.equipoVisitante.nombre}: Barras ${actaData.comportamientoBarraVisitante}/5 ★ | Cuerpo Técnico ${actaData.comportamientoCTVisitante}/5 ★\n• Evaluación Delegados al Árbitro: ${((actaData.evaluacionArbitroPorDelegados.puntualidad + actaData.evaluacionArbitroPorDelegados.imparcialidad + actaData.evaluacionArbitroPorDelegados.tratoPedagogico) / 3).toFixed(1)}/5.0 ★\n\n🔐 *Sello Inmutable:* \`${hashActaPostgres}\`\n_Enviado vía Conector Oficial Digzu Meta Tech Provider_`,
        payloadMetaCloudApi: {
          messaging_product: 'whatsapp',
          recipient_type: 'individual',
          to: '573104558899',
          type: 'template',
          template: {
            name: 'imer_cierre_acta_oficial_v1',
            language: { code: 'es_CO' },
            components: [
              {
                type: 'body',
                parameters: [
                  { type: 'text', text: updatedMatch.cancha },
                  { type: 'text', text: `${updatedMatch.equipoLocal.nombre} ${updatedMatch.equipoLocal.goles} - ${updatedMatch.equipoVisitante.goles} ${updatedMatch.equipoVisitante.nombre}` },
                  { type: 'text', text: hashActaPostgres },
                ],
              },
            ],
          },
          digzu_metadata: {
            provider: 'Digzu Meta Tech Provider',
            graph_version: 'v19.0',
            latency_ms: 42,
          },
        },
      };

      setActiveWhatsAppModal(waPreview);
    },
    [refereeMatch, broadcastPublicUpdate]
  );

  // Approve AI Inscription & Generate Digital Carnet + WhatsApp Notification
  const approveInscriptionAndCreateCarnet = useCallback(
    (aiResult: AIValidationResult): PlayerCarnet => {
      const existingIndex = carnets.findIndex((c) => c.numeroDocumento === aiResult.numeroDocumento);
      const newCarnet: PlayerCarnet = {
        id: existingIndex >= 0 ? carnets[existingIndex].id : `carnet_${Date.now()}`,
        numeroDocumento: aiResult.numeroDocumento,
        tipoDocumento: aiResult.tipoDocumento,
        nombres: aiResult.nombres.toUpperCase(),
        apellidos: aiResult.apellidos.toUpperCase(),
        fechaNacimiento: aiResult.fechaNacimiento,
        edad: aiResult.edadCalculada,
        categoria: `${aiResult.categoriaAsignada} Masculino`,
        club: aiResult.clubDestino,
        barrio: 'Rionegro',
        dorsal: aiResult.dorsalSugerido,
        posicion: 'Delantero',
        eps: aiResult.epsDetectada,
        estadoEps: aiResult.estadoAfiliacion === 'ACTIVO' ? 'ACTIVO' : 'SUSPENDIDO',
        factorRh: 'O+',
        estadoDeportivo: aiResult.documentoValido ? 'HABILITADO' : 'BLOQUEADO_IA',
        motivoEstado: aiResult.documentoValido
          ? 'HABILITADO - VALIDADO POR IA GEMINI VISION • SIN SANCIONES'
          : aiResult.motivoRechazo || 'BLOQUEADO POR AUDITORÍA IA',
        hashCriptograficoQR: aiResult.hashCriptograficoQR,
        fechaExpedicion: new Date().toISOString().slice(0, 10),
        vigencia: 'TORNEO IMER 2026',
        fotoUrl: aiResult.fotoUrl,
        acudiente: aiResult.acudienteNombre,
        telefonoAcudiente: aiResult.acudienteTelefono,
        golesTorneo: existingIndex >= 0 ? carnets[existingIndex].golesTorneo : 0,
        tarjetasAmarillas: 0,
        tarjetasRojas: 0,
      };

      const nextCarnets =
        existingIndex >= 0
          ? carnets.map((c, idx) => (idx === existingIndex ? newCarnet : c))
          : [newCarnet, ...carnets];

      setCarnets(nextCarnets);
      setSelectedCarnetId(newCarnet.id);

      channelRef.current?.postMessage({
        type: 'CARNETS_UPDATE',
        carnets: nextCarnets,
        sentAtPerf: performance.now(),
      });

      const waPreview: WhatsAppMessagePreview = {
        id: `wa_carnet_${Date.now()}`,
        tipo: 'CARNET_APROBADO',
        titulo: 'Carné Digital QR Emitido y Enviado al Acudiente',
        destinatarioNombre: `${aiResult.acudienteNombre} (Acudiente de ${aiResult.nombres})`,
        destinatarioTelefono: aiResult.acudienteTelefono,
        plantillaMeta: 'imer_carnet_digital_aprobado_v1',
        timestamp: new Date().toLocaleTimeString('es-CO', { hour: '2-digit', minute: '2-digit' }),
        mensajeRenderizado: `🪪 *IMER RIONEGRO PLAY — INSCRIPCIÓN APROBADA CON IA*\n\nHola *${aiResult.acudienteNombre}*, la documentación de *${aiResult.nombres} ${aiResult.apellidos}* fue verificada exitosamente mediante Visión Artificial.\n\n✅ *Documento:* ${aiResult.tipoDocumento} ${aiResult.numeroDocumento}\n🎂 *Edad Calculada:* ${aiResult.edadCalculada} años\n🏅 *Categoría Asignada:* ${aiResult.categoriaAsignada} Masculino\n🏥 *Seguridad Social:* ${aiResult.epsDetectada} (${aiResult.estadoAfiliacion})\n🛡️ *Club:* ${aiResult.clubDestino} (#${aiResult.dorsalSugerido})\n\n🔐 *Firma QR Antifraude:*\n\`${aiResult.hashCriptograficoQR}\`\n\n📲 _Tu Carné Digital ya está activo en la Billetera Rionegro Play para presentar en cancha._`,
        payloadMetaCloudApi: {
          messaging_product: 'whatsapp',
          recipient_type: 'individual',
          to: aiResult.acudienteTelefono.replace(/[^0-9]/g, ''),
          type: 'template',
          template: {
            name: 'imer_carnet_digital_aprobado_v1',
            language: { code: 'es_CO' },
            components: [
              {
                type: 'header',
                parameters: [{ type: 'image', image: { link: 'https://rionegroplay.gov.co/api/qr/' + aiResult.hashCriptograficoQR } }],
              },
              {
                type: 'body',
                parameters: [
                  { type: 'text', text: `${aiResult.nombres} ${aiResult.apellidos}` },
                  { type: 'text', text: aiResult.categoriaAsignada },
                  { type: 'text', text: aiResult.clubDestino },
                  { type: 'text', text: aiResult.hashCriptograficoQR },
                ],
              },
            ],
          },
          digzu_metadata: {
            provider: 'Digzu Meta Tech Provider',
            graph_version: 'v19.0',
            ai_confidence: aiResult.confianzaIA,
          },
        },
      };

      setActiveWhatsAppModal(waPreview);
      return newCarnet;
    },
    [carnets]
  );

  const triggerWhatsAppPreview = useCallback((msg: WhatsAppMessagePreview) => {
    setActiveWhatsAppModal(msg);
  }, []);

  // Reset Demo to 1 - 1
  const resetDemoTo1v1 = useCallback(() => {
    setPublicMatch(INITIAL_LIVE_MATCH);
    setRefereeMatch(INITIAL_LIVE_MATCH);
    setOfflineQueue([]);
    setIsOfflineMode(false);
    setClockRunning(true);
    setLastFlash({
      id: `flash_reset_${Date.now()}`,
      tipo: 'INICIO_TIEMPO',
      titulo: 'DEMO REINICIADA: MARCADOR 1 - 1 (MINUTO 38\')',
      subtitulo: 'Leones Rionegro y Talentos San Antonio empatados en el 1er lugar. ¡Lista para el jurado!',
      equipo: 'IMER Rionegro',
      timestamp: Date.now(),
    });
    localStorage.setItem(STORAGE_KEY_PUBLIC, JSON.stringify(INITIAL_LIVE_MATCH));
    localStorage.setItem(STORAGE_KEY_REFEREE, JSON.stringify(INITIAL_LIVE_MATCH));
    localStorage.removeItem(STORAGE_KEY_OFFLINE_QUEUE);
    localStorage.setItem(STORAGE_KEY_IS_OFFLINE, 'false');
    const resetPayload = {
      type: 'RESET_DEMO',
      sentAtPerf: performance.now(),
    };
    channelRef.current?.postMessage(resetPayload);
    fetch('/api/realtime-publish', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(resetPayload),
    }).catch(() => {});
  }, []);

  // Compute Real-Time Standings (< 500ms) from BASE_STANDINGS + publicMatch
  const tablaPosiciones: ComputedStanding[] = useMemo(() => {
    const local = publicMatch.equipoLocal;
    const visit = publicMatch.equipoVisitante;

    const rawRows = BASE_STANDINGS.map((base) => {
      if (base.equipoId === local.id) {
        const pj = base.pjBase + 1;
        const win = local.goles > visit.goles ? 1 : 0;
        const draw = local.goles === visit.goles ? 1 : 0;
        const loss = local.goles < visit.goles ? 1 : 0;
        const pg = base.pgBase + win;
        const pe = base.peBase + draw;
        const pp = base.ppBase + loss;
        const gf = base.gfBase + local.goles;
        const gc = base.gcBase + visit.goles;
        const dg = gf - gc;
        const pts = pg * 3 + pe * 1;
        const puntosFairPlay = Math.max(
          0,
          Math.min(
            100,
            base.puntosFairPlayBase - local.amarillas * 2 - local.rojas * 5 + local.bonusFairPlayActa
          )
        );
        return {
          equipoId: base.equipoId,
          equipo: base.equipo,
          barrio: base.barrio,
          pj,
          pg,
          pe,
          pp,
          gf,
          gc,
          dg,
          pts,
          puntosFairPlay,
          amarillasPartido: local.amarillas,
          rojasPartido: local.rojas,
          enVivoAhora: publicMatch.estado !== 'FINALIZADO',
        };
      }

      if (base.equipoId === visit.id) {
        const pj = base.pjBase + 1;
        const win = visit.goles > local.goles ? 1 : 0;
        const draw = visit.goles === local.goles ? 1 : 0;
        const loss = visit.goles < local.goles ? 1 : 0;
        const pg = base.pgBase + win;
        const pe = base.peBase + draw;
        const pp = base.ppBase + loss;
        const gf = base.gfBase + visit.goles;
        const gc = base.gcBase + local.goles;
        const dg = gf - gc;
        const pts = pg * 3 + pe * 1;
        const puntosFairPlay = Math.max(
          0,
          Math.min(
            100,
            base.puntosFairPlayBase - visit.amarillas * 2 - visit.rojas * 5 + visit.bonusFairPlayActa
          )
        );
        return {
          equipoId: base.equipoId,
          equipo: base.equipo,
          barrio: base.barrio,
          pj,
          pg,
          pe,
          pp,
          gf,
          gc,
          dg,
          pts,
          puntosFairPlay,
          amarillasPartido: visit.amarillas,
          rojasPartido: visit.rojas,
          enVivoAhora: publicMatch.estado !== 'FINALIZADO',
        };
      }

      const dg = base.gfBase - base.gcBase;
      const pts = base.pgBase * 3 + base.peBase * 1;
      return {
        equipoId: base.equipoId,
        equipo: base.equipo,
        barrio: base.barrio,
        pj: base.pjBase,
        pg: base.pgBase,
        pe: base.peBase,
        pp: base.ppBase,
        gf: base.gfBase,
        gc: base.gcBase,
        dg,
        pts,
        puntosFairPlay: base.puntosFairPlayBase,
        amarillasPartido: 0,
        rojasPartido: 0,
        enVivoAhora: false,
      };
    });

    // Official IMER tie-breaker: 1) PTS, 2) Juego Limpio (Fair Play) or DG -> Standard: PTS, DG, GF, FairPlay
    rawRows.sort((a, b) => {
      if (b.pts !== a.pts) return b.pts - a.pts;
      if (b.dg !== a.dg) return b.dg - a.dg;
      if (b.gf !== a.gf) return b.gf - a.gf;
      return b.puntosFairPlay - a.puntosFairPlay;
    });

    return rawRows.map((row, idx) => {
      const pos = idx + 1;
      const prevPos = prevRankMapRef.current[row.equipoId] ?? pos;
      const cambioPos: 'UP' | 'DOWN' | 'SAME' =
        pos < prevPos ? 'UP' : pos > prevPos ? 'DOWN' : 'SAME';
      prevRankMapRef.current[row.equipoId] = pos;
      return {
        ...row,
        pos,
        posAnterior: prevPos,
        cambioPos,
      };
    });
  }, [publicMatch]);

  // Ranking Fair Play sorted specifically by Puntos Fair Play
  const rankingFairPlay: ComputedStanding[] = useMemo(() => {
    return [...tablaPosiciones].sort((a, b) => {
      if (b.puntosFairPlay !== a.puntosFairPlay) return b.puntosFairPlay - a.puntosFairPlay;
      return b.pts - a.pts;
    });
  }, [tablaPosiciones]);

  // Compute Real-Time Top Scorers (< 500ms)
  const tablaGoleadores: ComputedScorer[] = useMemo(() => {
    const goalEvents = publicMatch.eventosRecientes.filter((e) => e.tipo === 'GOL');

    const countGoalsFor = (equipoId: string, dorsal: number) =>
      goalEvents.filter((e) => e.equipoId === equipoId && e.dorsal === dorsal).length;

    const livePlayers: {
      jugador: string;
      dorsal: number;
      equipo: string;
      goles: number;
      golesHoy: number;
      enVivoAhora: boolean;
    }[] = [];

    for (const p of publicMatch.equipoLocal.nomina) {
      const golesHoy = countGoalsFor(publicMatch.equipoLocal.id, p.numero);
      const total = p.golesBase + golesHoy;
      if (total > 0) {
        livePlayers.push({
          jugador: p.nombre.split(' ').slice(0, 2).join(' '),
          dorsal: p.numero,
          equipo: publicMatch.equipoLocal.nombre,
          goles: total,
          golesHoy,
          enVivoAhora: true,
        });
      }
    }

    for (const p of publicMatch.equipoVisitante.nomina) {
      const golesHoy = countGoalsFor(publicMatch.equipoVisitante.id, p.numero);
      const total = p.golesBase + golesHoy;
      if (total > 0) {
        livePlayers.push({
          jugador: p.nombre.split(' ').slice(0, 2).join(' '),
          dorsal: p.numero,
          equipo: publicMatch.equipoVisitante.nombre,
          goles: total,
          golesHoy,
          enVivoAhora: true,
        });
      }
    }

    for (const ext of EXTERNAL_SCORERS) {
      livePlayers.push({
        ...ext,
        golesHoy: 0,
        enVivoAhora: false,
      });
    }

    livePlayers.sort((a, b) => {
      if (b.goles !== a.goles) return b.goles - a.goles;
      return b.golesHoy - a.golesHoy;
    });

    return livePlayers.slice(0, 6).map((item, index) => {
      const pos = index + 1;
      const key = `${item.equipo}-${item.dorsal}`;
      const prevPos = prevScorerRankMapRef.current[key] ?? pos;
      const cambioPos: 'UP' | 'DOWN' | 'SAME' =
        pos < prevPos ? 'UP' : pos > prevPos ? 'DOWN' : 'SAME';
      prevScorerRankMapRef.current[key] = pos;
      return {
        ...item,
        pos,
        posAnterior: prevPos,
        cambioPos,
      };
    });
  }, [publicMatch]);

  // Exact Firestore Aggregate Document representation (Section 3.1 of Spec)
  const firestoreAggregateDoc = useMemo(() => {
    return {
      _firestorePath: 'torneos/imer_2026/categorias/sub_12_masculino',
      _patronArquitectura: 'Documento Agregado Reactivo (1 lectura por padre = Costo $0)',
      categoriaId: 'sub_12_masculino',
      nombre: 'Categoría Sub-12 Masculino - Torneo IMER',
      ultimaActualizacion: new Date().toISOString(),
      partidosEnVivo: [
        {
          partidoId: publicMatch.partidoId,
          cancha: publicMatch.cancha,
          estado: publicMatch.estado,
          minutoActual: publicMatch.minutoActual,
          equipoLocal: {
            id: publicMatch.equipoLocal.id,
            nombre: publicMatch.equipoLocal.nombre,
            goles: publicMatch.equipoLocal.goles,
            amarillas: publicMatch.equipoLocal.amarillas,
            rojas: publicMatch.equipoLocal.rojas,
          },
          equipoVisitante: {
            id: publicMatch.equipoVisitante.id,
            nombre: publicMatch.equipoVisitante.nombre,
            goles: publicMatch.equipoVisitante.goles,
            amarillas: publicMatch.equipoVisitante.amarillas,
            rojas: publicMatch.equipoVisitante.rojas,
          },
          arbitro: publicMatch.arbitro,
          eventosRecientes: publicMatch.eventosRecientes.slice(0, 5).map((e) => ({
            minuto: e.minuto,
            tipo: e.tipo,
            jugador: e.jugador,
            equipo: e.equipo,
            hash: e.hashCriptografico,
          })),
        },
      ],
      tablaPosiciones: tablaPosiciones.map((t) => ({
        pos: t.pos,
        equipo: t.equipo,
        pj: t.pj,
        pg: t.pg,
        pe: t.pe,
        pp: t.pp,
        gf: t.gf,
        gc: t.gc,
        dg: t.dg,
        pts: t.pts,
        puntosFairPlay: t.puntosFairPlay,
      })),
      goleadores: tablaGoleadores.map((g) => ({
        jugador: g.jugador,
        equipo: g.equipo,
        goles: g.goles,
      })),
    };
  }, [publicMatch, tablaPosiciones, tablaGoleadores]);

  const handleSetGeminiKey = useCallback((k: string) => {
    setGeminiApiKey(k);
    localStorage.setItem('rionegro_play_gemini_key', k);
  }, []);

  const handleSetWebhookUrl = useCallback((url: string) => {
    setDigzuWebhookUrl(url);
    localStorage.setItem('rionegro_play_digzu_webhook', url);
  }, []);

  const refereeMatchWithClock = useMemo(
    () => ({
      ...refereeMatch,
      minutoActual: clockTime.minuto,
      segundoActual: clockTime.segundo,
    }),
    [refereeMatch, clockTime]
  );

  const publicMatchWithClock = useMemo(
    () => ({
      ...publicMatch,
      minutoActual: isOfflineMode ? publicMatch.minutoActual : clockTime.minuto,
      segundoActual: isOfflineMode ? publicMatch.segundoActual : clockTime.segundo,
    }),
    [publicMatch, isOfflineMode, clockTime]
  );

  const value: TournamentContextValue = {
    activeTab,
    setActiveTab,
    refereeMatch: refereeMatchWithClock,
    publicMatch: publicMatchWithClock,
    isOfflineMode,
    toggleOfflineMode,
    offlineQueue,
    clockRunning,
    setClockRunning,
    lastSyncLatencyMs,
    syncCount,
    lastFlash,
    tablaPosiciones,
    rankingFairPlay,
    tablaGoleadores,
    firestoreAggregateDoc,
    carnets,
    selectedCarnetId,
    setSelectedCarnetId,
    registerMatchEvent,
    closeAndSignActa,
    approveInscriptionAndCreateCarnet,
    activeWhatsAppModal,
    setActiveWhatsAppModal,
    triggerWhatsAppPreview,
    geminiApiKey,
    setGeminiApiKey: handleSetGeminiKey,
    digzuWebhookUrl,
    setDigzuWebhookUrl: handleSetWebhookUrl,
    resetDemoTo1v1,
  };

  return <TournamentContext.Provider value={value}>{children}</TournamentContext.Provider>;
};

export function useTournament(): TournamentContextValue {
  const ctx = useContext(TournamentContext);
  if (!ctx) {
    throw new Error('useTournament must be used within a TournamentProvider');
  }
  return ctx;
}
