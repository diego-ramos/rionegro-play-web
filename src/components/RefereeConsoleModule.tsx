import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Calendar,
  CheckCircle2,
  Clock,
  CloudOff,
  Download,
  Eraser,
  FileSignature,
  KeyRound,
  Lock,
  Pause,
  PenTool,
  Play,
  RefreshCw,
  Search,
  Settings,
  Signature,
  Trash2,
  Wifi,
  WifiOff,
  X,
} from 'lucide-react';
import { useTournament } from '../context/TournamentContext';
import { hasValidOfflineAuth } from '../services/apiClient';
import { EventType, TeamSide } from '../types/rionegroPlay';

const COLOMBIA_TZ = 'America/Bogota';

function getColombiaDateKey(iso?: string): string {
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

function formatColombiaDateOption(dateKey: string, todayKey: string): string {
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

function formatColombiaShortDateTime(iso?: string): string {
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

function normalizeSearch(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

function matchStatusOrder(estado: string): number {
  if (estado === 'EN_JUEGO' || estado === 'ENTRETIEMPO') return 0;
  if (estado === 'PROGRAMADO') return 1;
  return 2;
}

export const RefereeConsoleModule: React.FC = () => {
  const {
    authSession,
    openLoginModal,
    setActiveTab,
    themeMode,
    refereeMatches,
    downloadedMatchIds,
    offlinePackRoster,
    downloadMatchForOffline,
    removeOfflineMatch,
    clearOfflineQueue,
    selectedMatchId,
    setSelectedMatchId,
    activeMatch,
    players,
    rosterPlayers,
    isOffline,
    browserOnline,
    simulatedOffline,
    toggleSimulatedOffline,
    offlineQueue,
    syncOfflineQueueNow,
    syncStatus,
    clockRunning,
    setClockRunning,
    clockTime,
    registerMatchEvent,
    closeAndSignActa,
  } = useTournament();

  const availablePlayers = useMemo(() => {
    if (isOffline) return offlinePackRoster;
    return rosterPlayers.length > 0 ? rosterPlayers : players;
  }, [isOffline, offlinePackRoster, rosterPlayers, players]);

  const canReferee = authSession?.role === 'ARBITRO' || authSession?.role === 'ADMIN_IMER';
  const [downloadingOffline, setDownloadingOffline] = useState(false);

  const [matchSearch, setMatchSearch] = useState('');
  const [matchDateFilter, setMatchDateFilter] = useState('');
  const [matchStatusFilter, setMatchStatusFilter] = useState<
    'ALL' | 'LIVE' | 'PROGRAMADO' | 'FINALIZADO'
  >('ALL');

  const todayDateKey = useMemo(() => getColombiaDateKey(new Date().toISOString()), []);

  const availableMatchDates = useMemo(() => {
    const counts = new Map<string, number>();
    refereeMatches.forEach((m) => {
      const key = getColombiaDateKey(m.scheduledAtISO);
      if (key) {
        counts.set(key, (counts.get(key) || 0) + 1);
      }
    });
    return Array.from(counts.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([dateKey, count]) => ({
        dateKey,
        count,
        label: formatColombiaDateOption(dateKey, todayDateKey),
      }));
  }, [refereeMatches, todayDateKey]);

  const statusCounts = useMemo(() => {
    let live = 0;
    let scheduled = 0;
    let finished = 0;
    refereeMatches.forEach((m) => {
      if (m.estado === 'EN_JUEGO' || m.estado === 'ENTRETIEMPO') live++;
      else if (m.estado === 'PROGRAMADO') scheduled++;
      else finished++;
    });
    return { live, scheduled, finished };
  }, [refereeMatches]);

  const filteredMatches = useMemo(() => {
    const q = normalizeSearch(matchSearch);
    return [...refereeMatches]
      .filter((m) => {
        if (matchDateFilter && getColombiaDateKey(m.scheduledAtISO) !== matchDateFilter) {
          return false;
        }
        if (matchStatusFilter === 'LIVE') {
          if (m.estado !== 'EN_JUEGO' && m.estado !== 'ENTRETIEMPO') return false;
        } else if (matchStatusFilter === 'PROGRAMADO') {
          if (m.estado !== 'PROGRAMADO') return false;
        } else if (matchStatusFilter === 'FINALIZADO') {
          if (m.estado !== 'FINALIZADO') return false;
        }
        if (q) {
          const haystack = normalizeSearch(
            `${m.categoriaId} ${m.localTeamNombre} ${m.visitorTeamNombre} ${m.venueNombre} ${m.arbitroNombre} ${m.fechaTorneo}`
          );
          if (!haystack.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => {
        const orderDiff = matchStatusOrder(a.estado) - matchStatusOrder(b.estado);
        if (orderDiff !== 0) return orderDiff;
        const aTime = Date.parse(a.scheduledAtISO || '') || 0;
        const bTime = Date.parse(b.scheduledAtISO || '') || 0;
        return a.estado === 'FINALIZADO' ? bTime - aTime : aTime - bTime;
      });
  }, [refereeMatches, matchDateFilter, matchStatusFilter, matchSearch]);

  const hasActiveMatchFilters = Boolean(
    matchSearch.trim() || matchDateFilter || matchStatusFilter !== 'ALL'
  );

  useEffect(() => {
    if (
      filteredMatches.length > 0 &&
      !filteredMatches.some((m) => m.id === selectedMatchId)
    ) {
      setSelectedMatchId(filteredMatches[0].id);
    }
  }, [filteredMatches, selectedMatchId, setSelectedMatchId]);

  const localPlayers = useMemo(
    () =>
      activeMatch
        ? availablePlayers.filter((p) => p.clubId === activeMatch.localTeamId)
        : [],
    [availablePlayers, activeMatch]
  );

  const visitorPlayers = useMemo(
    () =>
      activeMatch
        ? availablePlayers.filter((p) => p.clubId === activeMatch.visitorTeamId)
        : [],
    [availablePlayers, activeMatch]
  );

  const [selectedLocalPlayerId, setSelectedLocalPlayerId] = useState('');
  const [selectedVisitorPlayerId, setSelectedVisitorPlayerId] = useState('');

  const [isActaModalOpen, setIsActaModalOpen] = useState(false);
  const [barraLocal, setBarraLocal] = useState(5);
  const [ctLocal, setCtLocal] = useState(5);
  const [barraVisitante, setBarraVisitante] = useState(5);
  const [ctVisitante, setCtVisitante] = useState(5);
  const [arbPuntualidad, setArbPuntualidad] = useState(5);
  const [arbImparcialidad, setArbImparcialidad] = useState(5);
  const [arbPedagogia, setArbPedagogia] = useState(5);
  const [observaciones, setObservaciones] = useState('');
  const [firmantePlanillero, setFirmantePlanillero] = useState('');
  const [firmanteArbitro, setFirmanteArbitro] = useState('');
  const [samePersonRole, setSamePersonRole] = useState(false);
  const [delegadoLocal, setDelegadoLocal] = useState('');
  const [delegadoLocalAusente, setDelegadoLocalAusente] = useState(false);
  const [delegadoVisitante, setDelegadoVisitante] = useState('');
  const [delegadoVisitanteAusente, setDelegadoVisitanteAusente] = useState(false);
  const [hasPlanilleroSig, setHasPlanilleroSig] = useState(false);
  const [hasArbitroSig, setHasArbitroSig] = useState(false);
  const [actaError, setActaError] = useState<string | null>(null);
  const [savingActa, setSavingActa] = useState(false);

  const planilleroCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const arbitroCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const drawingPadRef = useRef<'planillero' | 'arbitro' | null>(null);

  const CONTROL_EVENTS = new Set<string>(['INICIO_TIEMPO', 'ENTRETIEMPO', 'FIN_PARTIDO']);
  const ABSENT_DELEGATE_LABEL = 'NO ASISTIÓ / REHUSÓ FIRMAR';

  const clearSignaturePad = (pad: 'planillero' | 'arbitro') => {
    const canvas = pad === 'planillero' ? planilleroCanvasRef.current : arbitroCanvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (ctx && canvas) {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
    }
    if (pad === 'planillero') {
      setHasPlanilleroSig(false);
    } else {
      setHasArbitroSig(false);
    }
  };

  useEffect(() => {
    if (isActaModalOpen && activeMatch) {
      const defaultPlanillero = authSession?.displayName?.trim() || '';
      const defaultArbitro = activeMatch.arbitroNombre?.trim() || '';
      setFirmantePlanillero(defaultPlanillero);
      setFirmanteArbitro(defaultArbitro);
      setSamePersonRole(
        Boolean(
          defaultPlanillero &&
            defaultArbitro &&
            defaultPlanillero.toLowerCase() === defaultArbitro.toLowerCase()
        )
      );
      setDelegadoLocal('');
      setDelegadoLocalAusente(false);
      setDelegadoVisitante('');
      setDelegadoVisitanteAusente(false);
      setHasPlanilleroSig(false);
      setHasArbitroSig(false);
      setActaError(null);
      requestAnimationFrame(() => {
        clearSignaturePad('planillero');
        clearSignaturePad('arbitro');
      });
    }
  }, [isActaModalOpen, activeMatch, authSession?.displayName]);

  useEffect(() => {
    setSelectedLocalPlayerId('');
    setSelectedVisitorPlayerId('');
  }, [activeMatch?.id]);

  useEffect(() => {
    setSelectedLocalPlayerId((prev) =>
      prev && localPlayers.some((p) => p.id === prev) ? prev : ''
    );
  }, [localPlayers]);

  useEffect(() => {
    setSelectedVisitorPlayerId((prev) =>
      prev && visitorPlayers.some((p) => p.id === prev) ? prev : ''
    );
  }, [visitorPlayers]);

  const getPadCoords = (
    canvas: HTMLCanvasElement | null,
    e: React.MouseEvent<HTMLCanvasElement> | React.TouchEvent<HTMLCanvasElement>
  ) => {
    if (!canvas) return { x: 0, y: 0 };
    const rect = canvas.getBoundingClientRect();
    const clientX = 'touches' in e ? e.touches[0].clientX : e.clientX;
    const clientY = 'touches' in e ? e.touches[0].clientY : e.clientY;
    return {
      x: ((clientX - rect.left) * canvas.width) / rect.width,
      y: ((clientY - rect.top) * canvas.height) / rect.height,
    };
  };

  const signatureInkColor = '#16325C';

  const startSignatureStroke = (
    pad: 'planillero' | 'arbitro',
    e: React.MouseEvent<HTMLCanvasElement> | React.TouchEvent<HTMLCanvasElement>
  ) => {
    const canvas = pad === 'planillero' ? planilleroCanvasRef.current : arbitroCanvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    drawingPadRef.current = pad;
    const { x, y } = getPadCoords(canvas, e);
    ctx.strokeStyle = signatureInkColor;
    ctx.lineWidth = 2.5;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + 0.1, y + 0.1);
    ctx.stroke();
    if (pad === 'planillero') {
      setHasPlanilleroSig(true);
    } else {
      setHasArbitroSig(true);
    }
  };

  const moveSignatureStroke = (
    pad: 'planillero' | 'arbitro',
    e: React.MouseEvent<HTMLCanvasElement> | React.TouchEvent<HTMLCanvasElement>
  ) => {
    if (drawingPadRef.current !== pad) return;
    const canvas = pad === 'planillero' ? planilleroCanvasRef.current : arbitroCanvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    const { x, y } = getPadCoords(canvas, e);
    ctx.lineTo(x, y);
    ctx.stroke();
  };

  const endSignatureStroke = () => {
    drawingPadRef.current = null;
  };

  const handleQuickEvent = async (lado: TeamSide, tipo: EventType) => {
    if (!activeMatch) return;
    if (CONTROL_EVENTS.has(tipo)) {
      await registerMatchEvent({
        lado,
        tipo,
        jugadorId: '',
        jugadorNombre: authSession?.displayName?.trim() || 'Control de mesa',
      });
      return;
    }
    const pId = lado === 'LOCAL' ? selectedLocalPlayerId : selectedVisitorPlayerId;
    const roster = lado === 'LOCAL' ? localPlayers : visitorPlayers;
    const found = roster.find((p) => p.id === pId);
    if (!pId || !found) return;
    const pName = `${found.nombres} ${found.apellidos}`;
    if (lado === 'LOCAL') {
      setSelectedLocalPlayerId('');
    } else {
      setSelectedVisitorPlayerId('');
    }
    await registerMatchEvent({ lado, tipo, jugadorId: pId, jugadorNombre: pName });
  };

  const handleSubmitActa = async () => {
    if (!activeMatch || activeMatch.acta?.firmada) return;
    const planilleroVal = firmantePlanillero.trim();
    const arbitroVal = samePersonRole ? planilleroVal : firmanteArbitro.trim();
    const delLocalVal = delegadoLocalAusente ? ABSENT_DELEGATE_LABEL : delegadoLocal.trim();
    const delVisitVal = delegadoVisitanteAusente ? ABSENT_DELEGATE_LABEL : delegadoVisitante.trim();

    if (!planilleroVal || !arbitroVal) {
      setActaError(
        'Indica el nombre del Planillero / Mesa y del Árbitro Central (si es la misma persona, activa la casilla de ambos roles).'
      );
      return;
    }
    if (!delLocalVal || !delVisitVal) {
      setActaError(
        'Ingresa el nombre de ambos delegados (Local y Visitante) o marca la casilla "No asistió / rehusó firmar" cuando corresponda.'
      );
      return;
    }
    if (!hasPlanilleroSig) {
      setActaError('La firma digital del Planillero / Mesa de Control es obligatoria.');
      return;
    }
    if (!samePersonRole && !hasArbitroSig) {
      setActaError(
        'La firma digital del Árbitro Central es obligatoria (o marca que la misma persona cumplió ambos roles).'
      );
      return;
    }

    setActaError(null);
    setSavingActa(true);
    try {
      const firmaPlanilleroDataUrl = planilleroCanvasRef.current?.toDataURL('image/png') || '';
      const firmaDataUrl = samePersonRole
        ? firmaPlanilleroDataUrl
        : arbitroCanvasRef.current?.toDataURL('image/png') || '';

      await closeAndSignActa({
        comportamientoBarraLocal: barraLocal,
        comportamientoBarraVisitante: barraVisitante,
        comportamientoCTLocal: ctLocal,
        comportamientoCTVisitante: ctVisitante,
        arbitroPuntualidad: arbPuntualidad,
        arbitroImparcialidad: arbImparcialidad,
        arbitroTratoPedagogico: arbPedagogia,
        comentarioDelegados: 'Evaluación registrada en cierre de acta.',
        observacionesArbitro: observaciones.trim(),
        firmaDataUrl,
        firmaPlanilleroDataUrl,
        firmanteArbitro: arbitroVal,
        firmantePlanillero: planilleroVal,
        firmanteDelegadoLocal: delLocalVal,
        firmanteDelegadoVisitante: delVisitVal,
      });
      setIsActaModalOpen(false);
    } catch (err: unknown) {
      setActaError(err instanceof Error ? err.message : 'Error al cerrar el acta');
    } finally {
      setSavingActa(false);
    }
  };

  const isActiveMatchDownloaded = Boolean(
    activeMatch && downloadedMatchIds.includes(activeMatch.id)
  );

  const handleDownloadOffline = async () => {
    if (!activeMatch || isOffline) return;
    setDownloadingOffline(true);
    try {
      await downloadMatchForOffline(activeMatch.id);
    } finally {
      setDownloadingOffline(false);
    }
  };

  if (!canReferee) {
    const offlineReady = hasValidOfflineAuth();
    return (
      <div className="mx-auto max-w-xl rounded-2xl border border-slate-800 bg-slate-900 p-8 text-center space-y-4 shadow-2xl">
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl border border-amber-500/40 bg-amber-950/35 text-amber-400">
          <Lock className="h-7 w-7" />
        </div>
        <div className="space-y-1.5">
          <span className="text-[10px] font-black uppercase tracking-widest text-sky-400">
            Mesa de Control y Planilla Digital • Acceso Protegido
          </span>
          <h2 className="text-lg font-black text-white">Autenticación de Mesa / Planillero Requerida</h2>
          <p className="text-xs sm:text-sm text-slate-300">
            {authSession
              ? `Tu sesión actual (${authSession.role}) no tiene permisos para operar la planilla en cancha. Ingresa con el PIN de Mesa / Planillero o Administrador IMER para abrir la consola y registrar eventos.`
              : 'Por seguridad e integridad de las actas, debes autenticarte con tu nombre y PIN de Mesa / Planillero antes de ver partidos, nóminas o registrar goles y tarjetas.'}
          </p>
        </div>

        {offlineReady && (
          <div className="rounded-xl border border-emerald-500/35 bg-emerald-950/35 px-3.5 py-2.5 text-xs text-emerald-200 flex items-center justify-center gap-2">
            <CheckCircle2 className="h-4 w-4 text-emerald-400 shrink-0" />
            <span>
              Sesión offline guardada en este dispositivo
              {downloadedMatchIds.length > 0
                ? ` (${downloadedMatchIds.length} partido(s) descargado(s))`
                : ''}
              : puedes autenticarte con tu PIN incluso sin señal.
            </span>
          </div>
        )}

        {isOffline && !offlineReady && (
          <div className="rounded-xl border border-amber-500/40 bg-amber-950/40 px-3.5 py-2.5 text-xs text-amber-200 flex items-center justify-center gap-2">
            <CloudOff className="h-4 w-4 text-amber-400 shrink-0" />
            <span>
              Sin conexión y sin sesión previa en este dispositivo. Conéctate a internet para tu primer ingreso y descarga el partido antes de ir a cancha.
            </span>
          </div>
        )}

        <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
          <button
            type="button"
            onClick={() => openLoginModal('ARBITRO')}
            className="inline-flex items-center gap-2 rounded-xl bg-amber-400 hover:bg-amber-300 px-5 py-2.5 text-xs font-black text-slate-950 cursor-pointer"
          >
            <KeyRound className="h-4 w-4" />
            Ingresar PIN Mesa / Planillero
          </button>
          {simulatedOffline && (
            <button
              type="button"
              onClick={toggleSimulatedOffline}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-800 px-4 py-2.5 text-xs font-bold text-slate-200 cursor-pointer"
            >
              <Wifi className="h-4 w-4 text-emerald-400" />
              Desactivar Simulación Offline
            </button>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {!activeMatch ? (
        isOffline ? (
          <div className="rounded-2xl border border-amber-500/40 bg-slate-900 p-8 text-center space-y-4 shadow-xl">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl border border-amber-500/40 bg-amber-950/35 text-amber-400">
              <CloudOff className="h-7 w-7" />
            </div>
            <h2 className="text-lg font-black text-white">
              Modo Offline sin partidos descargados
            </h2>
            <p className="text-xs sm:text-sm text-slate-300 max-w-lg mx-auto">
              En modo sin señal solo se muestran los partidos que hayas descargado previamente en este dispositivo (junto con sus nóminas de jugadores). Conéctate a internet, selecciona tu partido y pulsa <strong>Descargar Offline</strong>.
            </p>
            {simulatedOffline && (
              <button
                type="button"
                onClick={toggleSimulatedOffline}
                className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 px-4 py-2.5 text-xs font-black text-white cursor-pointer"
              >
                <Wifi className="h-4 w-4" />
                Volver a Online (desactivar corte)
              </button>
            )}
          </div>
        ) : (
        <div className="rounded-2xl border border-slate-800 bg-slate-900 p-8 text-center space-y-4 shadow-xl">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl border border-slate-700 bg-slate-950 text-[#EFC526]">
            <Calendar className="h-7 w-7" />
          </div>
          <h2 className="text-lg font-black text-white">No hay partidos programados todavía</h2>
          <p className="text-xs sm:text-sm text-slate-300">
            Crea cancha, equipos y programa al menos un partido en <strong>Panel Admin</strong> para iniciar la planilla arbitral offline-first.
          </p>
          <button
            type="button"
            onClick={() => setActiveTab('admin')}
            className="inline-flex items-center gap-2 rounded-xl bg-[#16325C] px-4 py-2.5 text-xs font-black text-white cursor-pointer"
          >
            <Settings className="h-4 w-4 text-[#EFC526]" />
            Ir a Panel Admin
          </button>
        </div>
        )
      ) : (
        <div className="rounded-2xl border border-slate-800 bg-slate-900 shadow-2xl overflow-hidden">
          <div className="imer-solid-dark bg-gradient-to-r from-[#C20E1A] via-[#9e0b15] to-slate-950 px-4 py-3 text-white space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-xs font-black uppercase tracking-wider text-white">
                  Mesa de Control y Planilla Digital (PWA Offline-First)
                </h2>
                <p className="text-[11px] text-rose-100/90">
                  {activeMatch.venueNombre} · Planillero:{' '}
                  <strong>{authSession?.displayName || 'Mesa de Control'}</strong> · Árbitro:{' '}
                  <strong>{activeMatch.arbitroNombre || 'Por confirmar'}</strong>
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {!isOffline && (
                  <div className="inline-flex items-center gap-1">
                    <button
                      type="button"
                      disabled={downloadingOffline}
                      onClick={() => void handleDownloadOffline()}
                      className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-extrabold cursor-pointer ${
                        isActiveMatchDownloaded
                          ? 'border-sky-300/60 bg-sky-600 text-white'
                          : 'border-white/30 bg-black/30 hover:bg-black/45 text-white'
                      }`}
                      title={
                        isActiveMatchDownloaded
                          ? 'Partido y nóminas guardados localmente. Haz clic para actualizar la copia offline.'
                          : 'Guardar este partido y sus nóminas localmente para dirigir sin internet.'
                      }
                    >
                      {isActiveMatchDownloaded ? (
                        <CheckCircle2 className="h-3.5 w-3.5" />
                      ) : (
                        <Download className="h-3.5 w-3.5" />
                      )}
                      {downloadingOffline
                        ? 'Descargando...'
                        : isActiveMatchDownloaded
                        ? 'Descargado Offline'
                        : 'Descargar Offline'}
                    </button>
                    {isActiveMatchDownloaded && (
                      <button
                        type="button"
                        onClick={() => removeOfflineMatch(activeMatch.id)}
                        className="rounded-xl border border-white/25 bg-black/30 hover:bg-rose-600 p-1.5 text-white cursor-pointer"
                        title="Quitar este partido del almacenamiento offline"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                )}

                <button
                  type="button"
                  onClick={toggleSimulatedOffline}
                  className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-extrabold cursor-pointer ${
                    isOffline
                      ? 'border-amber-300 bg-amber-500 text-slate-950'
                      : 'border-emerald-300/60 bg-emerald-600 text-white'
                  }`}
                >
                  {isOffline ? <WifiOff className="h-3.5 w-3.5" /> : <Wifi className="h-3.5 w-3.5" />}
                  {!browserOnline
                    ? 'SIN SEÑAL REAL (OFFLINE)'
                    : simulatedOffline
                    ? 'SIMULACIÓN OFFLINE ACTIVA'
                    : 'ONLINE • Simular Corte'}
                </button>

                {offlineQueue.length > 0 && !isOffline && (
                  <div className="inline-flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => void syncOfflineQueueNow()}
                      disabled={syncStatus === 'SYNCING'}
                      className="inline-flex items-center gap-1 rounded-xl bg-[#EFC526] px-3 py-1.5 text-xs font-black text-slate-950 cursor-pointer"
                    >
                      <RefreshCw
                        className={`h-3.5 w-3.5 ${syncStatus === 'SYNCING' ? 'animate-spin' : ''}`}
                      />
                      Sincronizar ({offlineQueue.length})
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        if (
                          window.confirm(
                            `¿Descartar los ${offlineQueue.length} evento(s) pendientes en cola local?`
                          )
                        ) {
                          clearOfflineQueue();
                        }
                      }}
                      className="rounded-xl border border-white/25 bg-black/30 hover:bg-rose-600 p-1.5 text-white cursor-pointer"
                      title="Descartar cola local pendiente"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                )}
              </div>
            </div>

            {refereeMatches.length > 1 && (
              <div className="space-y-2">
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-12">
                  <div className="relative sm:col-span-5">
                    <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-300" />
                    <input
                      type="text"
                      value={matchSearch}
                      onChange={(e) => setMatchSearch(e.target.value)}
                      placeholder="Buscar equipo, categoría, cancha..."
                      className="w-full rounded-xl border border-white/20 bg-black/30 pl-8 pr-7 py-1.5 text-xs text-white placeholder:text-slate-300/75 outline-none focus:border-sky-300"
                    />
                    {matchSearch && (
                      <button
                        type="button"
                        onClick={() => setMatchSearch('')}
                        title="Limpiar búsqueda"
                        className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-300 hover:text-white cursor-pointer"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>

                  <div className="relative sm:col-span-4">
                    <Calendar className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-300" />
                    <select
                      aria-label="Filtrar partidos por fecha"
                      value={matchDateFilter}
                      onChange={(e) => setMatchDateFilter(e.target.value)}
                      className="w-full rounded-xl border border-white/20 bg-black/30 pl-8 pr-2.5 py-1.5 text-xs font-bold text-white outline-none focus:border-sky-300"
                    >
                      <option
                        value=""
                        className={
                          themeMode === 'imer-institucional'
                            ? 'bg-white text-[#0e2a47]'
                            : 'bg-slate-900 text-white'
                        }
                      >
                        Todas las fechas ({refereeMatches.length})
                      </option>
                      {availableMatchDates.map((d) => (
                        <option
                          key={d.dateKey}
                          value={d.dateKey}
                          className={
                            themeMode === 'imer-institucional'
                              ? 'bg-white text-[#0e2a47]'
                              : 'bg-slate-900 text-white'
                          }
                        >
                          {d.label} ({d.count})
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="sm:col-span-3">
                    <select
                      aria-label="Filtrar partidos por estado"
                      value={matchStatusFilter}
                      onChange={(e) =>
                        setMatchStatusFilter(
                          e.target.value as 'ALL' | 'LIVE' | 'PROGRAMADO' | 'FINALIZADO'
                        )
                      }
                      className="w-full rounded-xl border border-white/20 bg-black/30 px-2.5 py-1.5 text-xs font-bold text-white outline-none focus:border-sky-300"
                    >
                      <option
                        value="ALL"
                        className={
                          themeMode === 'imer-institucional'
                            ? 'bg-white text-[#0e2a47]'
                            : 'bg-slate-900 text-white'
                        }
                      >
                        Todos ({refereeMatches.length})
                      </option>
                      <option
                        value="LIVE"
                        className={
                          themeMode === 'imer-institucional'
                            ? 'bg-white text-[#0e2a47]'
                            : 'bg-slate-900 text-white'
                        }
                      >
                        En juego ({statusCounts.live})
                      </option>
                      <option
                        value="PROGRAMADO"
                        className={
                          themeMode === 'imer-institucional'
                            ? 'bg-white text-[#0e2a47]'
                            : 'bg-slate-900 text-white'
                        }
                      >
                        Programados ({statusCounts.scheduled})
                      </option>
                      <option
                        value="FINALIZADO"
                        className={
                          themeMode === 'imer-institucional'
                            ? 'bg-white text-[#0e2a47]'
                            : 'bg-slate-900 text-white'
                        }
                      >
                        Finalizados ({statusCounts.finished})
                      </option>
                    </select>
                  </div>
                </div>

                {filteredMatches.length > 0 ? (
                  <div className="space-y-1">
                    <select
                      value={selectedMatchId}
                      onChange={(e) => setSelectedMatchId(e.target.value)}
                      className="w-full rounded-xl border border-white/20 bg-black/30 px-3 py-1.5 text-xs font-bold text-white"
                    >
                      {filteredMatches.map((m) => {
                        const dt = formatColombiaShortDateTime(m.scheduledAtISO);
                        return (
                          <option
                            key={m.id}
                            value={m.id}
                            className={
                              themeMode === 'imer-institucional'
                                ? 'bg-white text-[#0e2a47]'
                                : 'bg-slate-900 text-white'
                            }
                          >
                            [{m.categoriaId}] {m.localTeamNombre} vs {m.visitorTeamNombre}
                            {dt ? ` · ${dt}` : ''} · {m.estado}
                            {m.acta?.firmada ? ' [ACTA ✓]' : ''}
                            {downloadedMatchIds.includes(m.id) ? ' • [Offline ✓]' : ''}
                          </option>
                        );
                      })}
                    </select>
                    {hasActiveMatchFilters && (
                      <div className="flex items-center justify-between px-1 text-[10px] text-rose-100/85">
                        <span>
                          Mostrando {filteredMatches.length} de {refereeMatches.length} partido(s)
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            setMatchSearch('');
                            setMatchDateFilter('');
                            setMatchStatusFilter('ALL');
                          }}
                          className="font-bold underline hover:text-white cursor-pointer"
                        >
                          Limpiar filtros
                        </button>
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-300/40 bg-amber-950/60 px-3 py-2 text-xs text-amber-100">
                    <span>No hay partidos que coincidan con el filtro seleccionado.</span>
                    <button
                      type="button"
                      onClick={() => {
                        setMatchSearch('');
                        setMatchDateFilter('');
                        setMatchStatusFilter('ALL');
                      }}
                      className="rounded-lg bg-amber-400 px-2.5 py-1 text-[11px] font-black text-slate-950 cursor-pointer"
                    >
                      Limpiar filtros
                    </button>
                  </div>
                )}
              </div>
            )}

            {isOffline && (
              <div className="rounded-xl border border-amber-300/40 bg-amber-950/70 px-3 py-2 text-xs text-amber-100 flex items-center gap-2">
                <CloudOff className="h-4 w-4 text-amber-300 shrink-0" />
                <span>
                  Modo Offline activo ({refereeMatches.length} partido(s) descargado(s)): {offlineQueue.length} evento(s) guardados localmente con UUID idempotente y se enviarán automáticamente al volver la red.
                </span>
              </div>
            )}
          </div>

          <div className="p-4 space-y-4">
            {/* Scoreboard & Clock */}
            <div className="rounded-2xl border border-slate-800 bg-slate-950 p-4 space-y-3">
              <div className="flex items-center justify-between text-xs text-slate-400">
                <div className="flex items-center gap-2">
                  <span className="rounded bg-sky-500/20 px-1.5 py-0.5 text-[10px] font-black text-sky-300">
                    {activeMatch.categoriaId}
                  </span>
                  <span>{activeMatch.fechaTorneo}</span>
                </div>
                <div className="flex items-center gap-2">
                  <span className="inline-flex items-center gap-1 rounded-full border border-emerald-500/40 bg-emerald-500/15 px-2.5 py-0.5 font-mono font-black text-emerald-300">
                    <Clock className="h-3 w-3" />
                    {activeMatch.estado === 'FINALIZADO'
                      ? 'FINALIZADO'
                      : `${clockTime.minuto}:${String(clockTime.segundo).padStart(2, '0')} · ${
                          activeMatch.estado
                        }`}
                  </span>
                  <button
                    type="button"
                    disabled={activeMatch.estado !== 'EN_JUEGO'}
                    onClick={() => setClockRunning((r) => !r)}
                    className="rounded-lg border border-slate-700 bg-slate-800 p-1.5 text-white cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
                  >
                    {clockRunning ? (
                      <Pause className="h-3.5 w-3.5" />
                    ) : (
                      <Play className="h-3.5 w-3.5" />
                    )}
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-11 items-center gap-2 text-center">
                <div className="col-span-4 text-left">
                  <span className="text-[10px] font-bold text-rose-400">LOCAL</span>
                  <h3 className="text-sm sm:text-base font-black text-white">
                    {activeMatch.localTeamNombre}
                  </h3>
                </div>
                <div className="col-span-3 flex items-center justify-center gap-2">
                  <span className="flex h-12 w-11 items-center justify-center rounded-xl border border-slate-700 bg-slate-900 font-mono text-2xl font-black text-white">
                    {activeMatch.golesLocal}
                  </span>
                  <span className="text-slate-500 font-black">:</span>
                  <span className="flex h-12 w-11 items-center justify-center rounded-xl border border-slate-700 bg-slate-900 font-mono text-2xl font-black text-white">
                    {activeMatch.golesVisitante}
                  </span>
                </div>
                <div className="col-span-4 text-right">
                  <span className="text-[10px] font-bold text-sky-400">VISITANTE</span>
                  <h3 className="text-sm sm:text-base font-black text-white">
                    {activeMatch.visitorTeamNombre}
                  </h3>
                </div>
              </div>

              <div className="flex flex-wrap justify-center gap-2 pt-1">
                {(['INICIO_TIEMPO', 'ENTRETIEMPO', 'FIN_PARTIDO'] as EventType[]).map((stateEv) => {
                  const estado = activeMatch.estado;
                  const isCurrent =
                    (stateEv === 'INICIO_TIEMPO' && estado === 'EN_JUEGO') ||
                    (stateEv === 'ENTRETIEMPO' && estado === 'ENTRETIEMPO') ||
                    (stateEv === 'FIN_PARTIDO' && estado === 'FINALIZADO');
                  const isDisabled =
                    stateEv === 'INICIO_TIEMPO'
                      ? estado === 'EN_JUEGO' || estado === 'FINALIZADO'
                      : stateEv === 'ENTRETIEMPO'
                      ? estado !== 'EN_JUEGO'
                      : estado === 'PROGRAMADO' || estado === 'FINALIZADO';

                  const activeStyle =
                    stateEv === 'INICIO_TIEMPO'
                      ? 'imer-solid-dark border-emerald-500 bg-emerald-600 text-white cursor-default'
                      : stateEv === 'ENTRETIEMPO'
                      ? 'border-amber-400 bg-amber-400 text-slate-950 cursor-default'
                      : 'imer-solid-dark border-[#16325C] bg-[#16325C] text-white cursor-default';

                  return (
                    <button
                      key={stateEv}
                      type="button"
                      disabled={isDisabled}
                      onClick={() => void handleQuickEvent('LOCAL', stateEv)}
                      className={`rounded-lg border px-2.5 py-1 text-[10px] font-bold transition ${
                        isCurrent
                          ? activeStyle
                          : 'border-slate-700 bg-slate-900 text-slate-300 hover:border-sky-400 cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed disabled:hover:border-slate-700'
                      }`}
                    >
                      {stateEv.replace('_', ' ')}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Quick Actions Local / Visitor */}
            {activeMatch.estado !== 'EN_JUEGO' && (
              <div className="rounded-xl border border-amber-500/35 bg-amber-950/35 px-3.5 py-2 text-xs font-semibold text-amber-200 flex items-center gap-2">
                <Lock className="h-4 w-4 text-amber-400 shrink-0" />
                <span>
                  {activeMatch.estado === 'PROGRAMADO'
                    ? 'Partido programado: pulsa INICIO TIEMPO para iniciar el partido y habilitar goles y tarjetas.'
                    : activeMatch.estado === 'ENTRETIEMPO'
                    ? 'Partido en entretiempo: pulsa INICIO TIEMPO para reanudar el juego y volver a registrar goles o tarjetas.'
                    : 'Partido finalizado: el registro de goles y tarjetas está bloqueado.'}
                </span>
              </div>
            )}

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              {/* Local Controls */}
              <div className="rounded-xl border border-slate-800 bg-slate-950 p-3.5 space-y-2.5">
                <label className="block text-[11px] font-black text-rose-300">
                  Jugador Local ({activeMatch.localTeamNombre})
                </label>
                <select
                  value={selectedLocalPlayerId}
                  onChange={(e) => setSelectedLocalPlayerId(e.target.value)}
                  disabled={activeMatch.estado !== 'EN_JUEGO'}
                  className="w-full rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs text-white disabled:opacity-50"
                >
                  {localPlayers.length > 0 ? (
                    <>
                      <option value="">-- Seleccionar deportista --</option>
                      {localPlayers.map((p) => (
                        <option key={p.id} value={p.id}>
                          #{p.dorsal} {p.nombres} {p.apellidos}
                          {p.estadoDeportivo !== 'HABILITADO' ? ` [${p.estadoDeportivo}]` : ''}
                        </option>
                      ))}
                    </>
                  ) : (
                    <option value="">Sin jugadores inscritos en este equipo</option>
                  )}
                </select>
                <div className="grid grid-cols-3 gap-2">
                  <button
                    type="button"
                    disabled={activeMatch.estado !== 'EN_JUEGO' || !selectedLocalPlayerId}
                    onClick={() => void handleQuickEvent('LOCAL', 'GOL')}
                    className="rounded-lg bg-emerald-600 hover:bg-emerald-500 py-2 text-xs font-black text-white cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
                  >
                    ⚽ +Gol
                  </button>
                  <button
                    type="button"
                    disabled={activeMatch.estado !== 'EN_JUEGO' || !selectedLocalPlayerId}
                    onClick={() => void handleQuickEvent('LOCAL', 'AMARILLA')}
                    className="rounded-lg bg-amber-400 hover:bg-amber-300 py-2 text-xs font-black text-slate-950 cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
                  >
                    🟨 Amarilla
                  </button>
                  <button
                    type="button"
                    disabled={activeMatch.estado !== 'EN_JUEGO' || !selectedLocalPlayerId}
                    onClick={() => void handleQuickEvent('LOCAL', 'ROJA')}
                    className="rounded-lg bg-rose-600 hover:bg-rose-500 py-2 text-xs font-black text-white cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
                  >
                    🟥 Roja
                  </button>
                </div>
                {localPlayers.length === 0 && (
                  <p className="text-[11px] text-amber-300">
                    No hay deportistas cargados para este equipo; inscribe jugadores o actualiza la descarga offline para registrar goles/tarjetas.
                  </p>
                )}
              </div>

              {/* Visitor Controls */}
              <div className="rounded-xl border border-slate-800 bg-slate-950 p-3.5 space-y-2.5">
                <label className="block text-[11px] font-black text-sky-300">
                  Jugador Visitante ({activeMatch.visitorTeamNombre})
                </label>
                <select
                  value={selectedVisitorPlayerId}
                  onChange={(e) => setSelectedVisitorPlayerId(e.target.value)}
                  disabled={activeMatch.estado !== 'EN_JUEGO'}
                  className="w-full rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs text-white disabled:opacity-50"
                >
                  {visitorPlayers.length > 0 ? (
                    <>
                      <option value="">-- Seleccionar deportista --</option>
                      {visitorPlayers.map((p) => (
                        <option key={p.id} value={p.id}>
                          #{p.dorsal} {p.nombres} {p.apellidos}
                          {p.estadoDeportivo !== 'HABILITADO' ? ` [${p.estadoDeportivo}]` : ''}
                        </option>
                      ))}
                    </>
                  ) : (
                    <option value="">Sin jugadores inscritos en este equipo</option>
                  )}
                </select>
                <div className="grid grid-cols-3 gap-2">
                  <button
                    type="button"
                    disabled={activeMatch.estado !== 'EN_JUEGO' || !selectedVisitorPlayerId}
                    onClick={() => void handleQuickEvent('VISITANTE', 'GOL')}
                    className="rounded-lg bg-emerald-600 hover:bg-emerald-500 py-2 text-xs font-black text-white cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
                  >
                    ⚽ +Gol
                  </button>
                  <button
                    type="button"
                    disabled={activeMatch.estado !== 'EN_JUEGO' || !selectedVisitorPlayerId}
                    onClick={() => void handleQuickEvent('VISITANTE', 'AMARILLA')}
                    className="rounded-lg bg-amber-400 hover:bg-amber-300 py-2 text-xs font-black text-slate-950 cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
                  >
                    🟨 Amarilla
                  </button>
                  <button
                    type="button"
                    disabled={activeMatch.estado !== 'EN_JUEGO' || !selectedVisitorPlayerId}
                    onClick={() => void handleQuickEvent('VISITANTE', 'ROJA')}
                    className="rounded-lg bg-rose-600 hover:bg-rose-500 py-2 text-xs font-black text-white cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
                  >
                    🟥 Roja
                  </button>
                </div>
                {visitorPlayers.length === 0 && (
                  <p className="text-[11px] text-amber-300">
                    No hay deportistas cargados para este equipo; inscribe jugadores o actualiza la descarga offline para registrar goles/tarjetas.
                  </p>
                )}
              </div>
            </div>

            {activeMatch.acta?.firmada ? (
              <div className="rounded-xl border border-emerald-500/45 bg-emerald-950/40 px-4 py-3 text-xs text-emerald-100 space-y-1">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-2 font-black text-emerald-300">
                    <CheckCircle2 className="h-4 w-4 text-emerald-400 shrink-0" />
                    Acta Oficial Firmada y Sellada (No modificable)
                  </span>
                  <span className="font-mono text-[10px] text-emerald-300/90">
                    SHA-256: {activeMatch.acta.hashActa.slice(0, 16)}...
                  </span>
                </div>
                <p className="text-[11px] text-emerald-200/90">
                  Árbitro Central: <strong>{activeMatch.acta.firmanteArbitro || activeMatch.arbitroNombre}</strong>
                  {activeMatch.acta.firmantePlanillero ? (
                    <>
                      {' · '}Planillero / Mesa:{' '}
                      <strong>{activeMatch.acta.firmantePlanillero}</strong>
                    </>
                  ) : null}
                </p>
              </div>
            ) : (
              <button
                type="button"
                disabled={!canReferee || isOffline}
                onClick={() => setIsActaModalOpen(true)}
                className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-[#16325C] hover:bg-blue-900 disabled:opacity-50 disabled:cursor-not-allowed px-4 py-3 text-xs font-black text-white cursor-pointer"
              >
                <FileSignature className="h-4 w-4 text-[#EFC526]" />
                {isOffline
                  ? 'Finalizar Partido y Firmar Acta (requiere conexión para sellar)'
                  : 'Finalizar Partido, Veeduría y Firmar Acta Digital'}
              </button>
            )}

            {/* Recent Events */}
            {activeMatch.eventos.length > 0 && (
              <div className="rounded-xl border border-slate-800 bg-slate-950 p-3 space-y-1.5 max-h-48 overflow-auto">
                <span className="text-[10px] font-black uppercase text-slate-400 block">
                  Historial Inmutable del Partido
                </span>
                {[...activeMatch.eventos].reverse().map((ev) => {
                  const isControl = CONTROL_EVENTS.has(ev.tipo);
                  return (
                    <div
                      key={ev.clientEventId}
                      className="flex items-center justify-between gap-2 text-xs border-b border-slate-800/60 pb-1"
                    >
                      <span className="text-slate-200">
                        <strong>{ev.minuto}'</strong> · {ev.tipo.replace(/_/g, ' ')} ·{' '}
                        {isControl
                          ? `Control de mesa (${ev.registradoPor || authSession?.displayName || 'Planillero'})`
                          : ev.equipoNombre
                          ? `${ev.jugadorNombre} (${ev.equipoNombre})`
                          : ev.jugadorNombre}
                        {!isControl && ev.registradoPor ? (
                          <span className="text-[10px] text-slate-400">
                            {' '}· Mesa: {ev.registradoPor}
                          </span>
                        ) : null}
                      </span>
                      <span className="shrink-0 font-mono text-[10px] text-slate-500">
                        {ev.hashCriptografico.slice(0, 12)}...
                      </span>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Acta Modal */}
      {isActaModalOpen && activeMatch && !activeMatch.acta?.firmada && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 overflow-y-auto">
          <div className="my-6 w-full max-w-2xl rounded-2xl border border-slate-700 bg-slate-900 text-slate-100 shadow-2xl overflow-hidden">
            <div className="imer-solid-dark flex items-center justify-between bg-[#16325C] px-5 py-4 text-white">
              <div className="flex items-center gap-2">
                <Signature className="h-5 w-5 text-[#EFC526]" />
                <h3 className="text-sm font-black text-white">
                  Cierre de Acta y Veeduría Recíproca
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setIsActaModalOpen(false)}
                className="rounded-lg bg-black/25 p-1 text-white cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="p-5 space-y-4 text-xs">
              <div className="rounded-xl border border-slate-800 bg-slate-950/70 p-3 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-[11px] font-black uppercase tracking-wider text-sky-300">
                    Responsables del Partido (Trazabilidad Oficial)
                  </span>
                  <label className="inline-flex items-center gap-1.5 text-[11px] font-bold text-slate-300 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={samePersonRole}
                      onChange={(e) => {
                        const checked = e.target.checked;
                        setSamePersonRole(checked);
                        if (checked) {
                          setFirmanteArbitro(firmantePlanillero.trim());
                        }
                      }}
                      className="rounded border-slate-600 accent-sky-500 cursor-pointer"
                    />
                    La misma persona cumple ambos roles
                  </label>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-[11px] font-bold text-slate-300 mb-1">
                      Planillero / Mesa de Control *
                    </label>
                    <input
                      type="text"
                      required
                      value={firmantePlanillero}
                      onChange={(e) => {
                        const val = e.target.value;
                        setFirmantePlanillero(val);
                        if (samePersonRole) {
                          setFirmanteArbitro(val);
                        }
                      }}
                      placeholder="Nombre completo del planillero"
                      className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-slate-300 mb-1">
                      Árbitro Central *
                    </label>
                    <input
                      type="text"
                      required
                      disabled={samePersonRole}
                      value={samePersonRole ? firmantePlanillero : firmanteArbitro}
                      onChange={(e) => setFirmanteArbitro(e.target.value)}
                      placeholder="Nombre completo del árbitro central"
                      className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-white disabled:opacity-60"
                    />
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {[
                  { label: 'Barra Local (1-5)', val: barraLocal, set: setBarraLocal },
                  { label: 'CT Local (1-5)', val: ctLocal, set: setCtLocal },
                  { label: 'Barra Visit. (1-5)', val: barraVisitante, set: setBarraVisitante },
                  { label: 'CT Visit. (1-5)', val: ctVisitante, set: setCtVisitante },
                ].map((f) => (
                  <div key={f.label}>
                    <label className="block text-[11px] font-bold text-slate-400 mb-1">
                      {f.label}
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={5}
                      value={f.val}
                      onChange={(e) => {
                        const n = Number(e.target.value);
                        f.set(Number.isFinite(n) ? Math.min(5, Math.max(1, Math.round(n))) : 1);
                      }}
                      className="w-full rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-white"
                    />
                  </div>
                ))}
              </div>

              <div className="space-y-1.5">
                <span className="block text-[10px] font-black uppercase tracking-wider text-slate-400">
                  Veeduría al Árbitro Central (Mesa / Delegados, 1-5)
                </span>
                <div className="grid grid-cols-3 gap-2">
                  {[
                    { label: 'Puntualidad Árbitro', val: arbPuntualidad, set: setArbPuntualidad },
                    { label: 'Imparcialidad', val: arbImparcialidad, set: setArbImparcialidad },
                    { label: 'Trato Pedagógico', val: arbPedagogia, set: setArbPedagogia },
                  ].map((f) => (
                    <div key={f.label}>
                      <label className="block text-[11px] font-bold text-slate-400 mb-1">
                        {f.label}
                      </label>
                      <input
                        type="number"
                        min={1}
                        max={5}
                        value={f.val}
                        onChange={(e) => {
                          const n = Number(e.target.value);
                          f.set(Number.isFinite(n) ? Math.min(5, Math.max(1, Math.round(n))) : 1);
                        }}
                        className="w-full rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-white"
                      />
                    </div>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <label className="text-[11px] font-bold text-slate-300">
                      Delegado Local ({activeMatch.localTeamNombre}) *
                    </label>
                    <label className="inline-flex items-center gap-1 text-[10px] text-slate-400 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={delegadoLocalAusente}
                        onChange={(e) => setDelegadoLocalAusente(e.target.checked)}
                        className="rounded border-slate-600 accent-amber-500 cursor-pointer"
                      />
                      No asistió / rehusó
                    </label>
                  </div>
                  <input
                    type="text"
                    required={!delegadoLocalAusente}
                    disabled={delegadoLocalAusente}
                    value={delegadoLocalAusente ? ABSENT_DELEGATE_LABEL : delegadoLocal}
                    onChange={(e) => setDelegadoLocal(e.target.value)}
                    placeholder="Nombre completo Delegado Local"
                    className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-white disabled:opacity-60"
                  />
                </div>
                <div className="space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <label className="text-[11px] font-bold text-slate-300">
                      Delegado Visitante ({activeMatch.visitorTeamNombre}) *
                    </label>
                    <label className="inline-flex items-center gap-1 text-[10px] text-slate-400 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={delegadoVisitanteAusente}
                        onChange={(e) => setDelegadoVisitanteAusente(e.target.checked)}
                        className="rounded border-slate-600 accent-amber-500 cursor-pointer"
                      />
                      No asistió / rehusó
                    </label>
                  </div>
                  <input
                    type="text"
                    required={!delegadoVisitanteAusente}
                    disabled={delegadoVisitanteAusente}
                    value={delegadoVisitanteAusente ? ABSENT_DELEGATE_LABEL : delegadoVisitante}
                    onChange={(e) => setDelegadoVisitante(e.target.value)}
                    placeholder="Nombre completo Delegado Visitante"
                    className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-white disabled:opacity-60"
                  />
                </div>
              </div>

              <textarea
                rows={2}
                value={observaciones}
                onChange={(e) => setObservaciones(e.target.value)}
                placeholder="Observaciones arbitrales y de convivencia del encuentro..."
                className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-white"
              />

              <div className={`grid grid-cols-1 gap-3 ${samePersonRole ? '' : 'sm:grid-cols-2'}`}>
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <span className="font-bold text-slate-300 flex items-center gap-1 text-[11px]">
                      <PenTool className="h-3.5 w-3.5 text-[#EFC526]" />
                      {samePersonRole
                        ? 'Firma Planillero y Árbitro Central *'
                        : 'Firma Planillero / Mesa *'}
                    </span>
                    <button
                      type="button"
                      onClick={() => clearSignaturePad('planillero')}
                      className="inline-flex items-center gap-1 text-[11px] text-slate-400 hover:text-white cursor-pointer"
                    >
                      <Eraser className="h-3 w-3" />
                      Limpiar
                    </button>
                  </div>
                  <canvas
                    ref={planilleroCanvasRef}
                    width={440}
                    height={115}
                    style={{ backgroundColor: '#ffffff' }}
                    onMouseDown={(e) => startSignatureStroke('planillero', e)}
                    onMouseMove={(e) => moveSignatureStroke('planillero', e)}
                    onMouseUp={endSignatureStroke}
                    onMouseLeave={endSignatureStroke}
                    onTouchStart={(e) => startSignatureStroke('planillero', e)}
                    onTouchMove={(e) => moveSignatureStroke('planillero', e)}
                    onTouchEnd={endSignatureStroke}
                    className={`w-full rounded-xl border touch-none cursor-crosshair ${
                      hasPlanilleroSig ? 'border-emerald-500' : 'border-slate-500'
                    }`}
                  />
                  <span className="mt-1 block text-[10px] text-slate-400">
                    {hasPlanilleroSig
                      ? '✓ Firma registrada'
                      : 'Obligatoria: dibuja la firma con el dedo o mouse'}
                  </span>
                </div>

                {!samePersonRole && (
                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <span className="font-bold text-slate-300 flex items-center gap-1 text-[11px]">
                        <PenTool className="h-3.5 w-3.5 text-[#EFC526]" />
                        Firma Árbitro Central *
                      </span>
                      <button
                        type="button"
                        onClick={() => clearSignaturePad('arbitro')}
                        className="inline-flex items-center gap-1 text-[11px] text-slate-400 hover:text-white cursor-pointer"
                      >
                        <Eraser className="h-3 w-3" />
                        Limpiar
                      </button>
                    </div>
                    <canvas
                      ref={arbitroCanvasRef}
                      width={440}
                      height={115}
                      style={{ backgroundColor: '#ffffff' }}
                      onMouseDown={(e) => startSignatureStroke('arbitro', e)}
                      onMouseMove={(e) => moveSignatureStroke('arbitro', e)}
                      onMouseUp={endSignatureStroke}
                      onMouseLeave={endSignatureStroke}
                      onTouchStart={(e) => startSignatureStroke('arbitro', e)}
                      onTouchMove={(e) => moveSignatureStroke('arbitro', e)}
                      onTouchEnd={endSignatureStroke}
                      className={`w-full rounded-xl border touch-none cursor-crosshair ${
                        hasArbitroSig ? 'border-emerald-500' : 'border-slate-500'
                      }`}
                    />
                    <span className="mt-1 block text-[10px] text-slate-400">
                      {hasArbitroSig
                        ? '✓ Firma registrada'
                        : 'Obligatoria: firma del árbitro central al cierre'}
                    </span>
                  </div>
                )}
              </div>

              {actaError && (
                <div className="rounded-lg border border-rose-500/40 bg-rose-950/60 p-2.5 text-rose-200 font-semibold">
                  {actaError}
                </div>
              )}

              <button
                type="button"
                disabled={savingActa}
                onClick={handleSubmitActa}
                className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 px-4 py-3 text-xs font-black text-white cursor-pointer"
              >
                <CheckCircle2 className="h-4 w-4" />
                {savingActa ? 'Sellando Acta...' : 'Confirmar Cierre y Publicar Resultado Oficial'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};