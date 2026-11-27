import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Calendar,
  CheckCircle2,
  Clock,
  CloudOff,
  Eraser,
  FileSignature,
  KeyRound,
  Lock,
  Pause,
  PenTool,
  Play,
  RefreshCw,
  Settings,
  Signature,
  Wifi,
  WifiOff,
  X,
} from 'lucide-react';
import { useTournament } from '../context/TournamentContext';
import { EventType, TeamSide } from '../types/rionegroPlay';

export const RefereeConsoleModule: React.FC = () => {
  const {
    authSession,
    openLoginModal,
    setActiveTab,
    themeMode,
    matches,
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

  const availablePlayers = useMemo(
    () => (rosterPlayers.length > 0 ? rosterPlayers : players),
    [rosterPlayers, players]
  );

  const canReferee = authSession?.role === 'ARBITRO' || authSession?.role === 'ADMIN_IMER';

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
  const [delegadoLocal, setDelegadoLocal] = useState('');
  const [delegadoVisitante, setDelegadoVisitante] = useState('');
  const [actaError, setActaError] = useState<string | null>(null);
  const [savingActa, setSavingActa] = useState(false);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const isDrawingRef = useRef(false);

  useEffect(() => {
    setSelectedLocalPlayerId((prev) =>
      localPlayers.length === 0
        ? ''
        : localPlayers.some((p) => p.id === prev)
        ? prev
        : localPlayers[0].id
    );
  }, [activeMatch?.id, localPlayers]);

  useEffect(() => {
    setSelectedVisitorPlayerId((prev) =>
      visitorPlayers.length === 0
        ? ''
        : visitorPlayers.some((p) => p.id === prev)
        ? prev
        : visitorPlayers[0].id
    );
  }, [activeMatch?.id, visitorPlayers]);

  const getCoords = (
    e: React.MouseEvent<HTMLCanvasElement> | React.TouchEvent<HTMLCanvasElement>
  ) => {
    const canvas = canvasRef.current;
    if (!canvas) return { x: 0, y: 0 };
    const rect = canvas.getBoundingClientRect();
    const clientX = 'touches' in e ? e.touches[0].clientX : e.clientX;
    const clientY = 'touches' in e ? e.touches[0].clientY : e.clientY;
    return {
      x: ((clientX - rect.left) * canvas.width) / rect.width,
      y: ((clientY - rect.top) * canvas.height) / rect.height,
    };
  };

  const strokeColor = themeMode === 'imer-institucional' ? '#16325C' : '#EFC526';

  const handleQuickEvent = async (lado: TeamSide, tipo: EventType) => {
    if (!activeMatch) return;
    const pId = lado === 'LOCAL' ? selectedLocalPlayerId : selectedVisitorPlayerId;
    const roster = lado === 'LOCAL' ? localPlayers : visitorPlayers;
    const found = roster.find((p) => p.id === pId);
    const pName = found
      ? `${found.nombres} ${found.apellidos}`
      : lado === 'LOCAL'
      ? activeMatch.localTeamNombre
      : activeMatch.visitorTeamNombre;
    await registerMatchEvent({ lado, tipo, jugadorId: pId, jugadorNombre: pName });
  };

  const handleSubmitActa = async () => {
    if (!activeMatch) return;
    setActaError(null);
    setSavingActa(true);
    try {
      const firmaDataUrl = canvasRef.current?.toDataURL('image/png') || '';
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
        firmanteArbitro: activeMatch.arbitroNombre,
        firmanteDelegadoLocal: delegadoLocal.trim(),
        firmanteDelegadoVisitante: delegadoVisitante.trim(),
      });
      setIsActaModalOpen(false);
    } catch (err: unknown) {
      setActaError(err instanceof Error ? err.message : 'Error al cerrar el acta');
    } finally {
      setSavingActa(false);
    }
  };

  return (
    <div className="space-y-4">
      {!canReferee && (
        <div className="rounded-2xl border border-amber-500/40 bg-amber-950/35 p-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 text-xs text-amber-100">
            <Lock className="h-5 w-5 text-amber-400 shrink-0" />
            <span>
              <strong>Autenticación Arbitral requerida:</strong>{' '}
              {authSession
                ? `tu sesión actual (${authSession.role}) es de solo lectura en cancha. Ingresa con el PIN de Árbitro o ADMIN_IMER para sincronizar goles, tarjetas y actas.`
                : 'ingresa con el PIN de Árbitro para sincronizar goles, tarjetas y actas con el servidor. Mientras tanto, los eventos quedan en cola local.'}
            </span>
          </div>
          <button
            type="button"
            onClick={() => openLoginModal('ARBITRO')}
            className="inline-flex items-center gap-1.5 rounded-xl bg-amber-400 px-3.5 py-2 text-xs font-black text-slate-950 cursor-pointer"
          >
            <KeyRound className="h-3.5 w-3.5" />
            Ingresar PIN Árbitro
          </button>
        </div>
      )}

      {!activeMatch ? (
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
      ) : (
        <div className="rounded-2xl border border-slate-800 bg-slate-900 shadow-2xl overflow-hidden">
          <div className="imer-solid-dark bg-gradient-to-r from-[#C20E1A] via-[#9e0b15] to-slate-950 px-4 py-3 text-white space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-xs font-black uppercase tracking-wider text-white">
                  Consola Arbitral Móvil (PWA Offline-First)
                </h2>
                <p className="text-[11px] text-rose-100/90">
                  {activeMatch.venueNombre} · {activeMatch.arbitroNombre}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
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
                )}
              </div>
            </div>

            {matches.length > 1 && (
              <select
                value={selectedMatchId}
                onChange={(e) => setSelectedMatchId(e.target.value)}
                className="w-full rounded-xl border border-white/20 bg-black/30 px-3 py-1.5 text-xs font-bold text-white"
              >
                {matches.map((m) => (
                  <option
                    key={m.id}
                    value={m.id}
                    className={
                      themeMode === 'imer-institucional'
                        ? 'bg-white text-[#0e2a47]'
                        : 'bg-slate-900 text-white'
                    }
                  >
                    [{m.categoriaId}] {m.localTeamNombre} vs {m.visitorTeamNombre} ({m.estado})
                  </option>
                ))}
              </select>
            )}

            {isOffline && (
              <div className="rounded-xl border border-amber-300/40 bg-amber-950/70 px-3 py-2 text-xs text-amber-100 flex items-center gap-2">
                <CloudOff className="h-4 w-4 text-amber-300 shrink-0" />
                <span>
                  Modo Offline activo: {offlineQueue.length} evento(s) guardados localmente con UUID idempotente y se enviarán automáticamente al volver la red.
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
                    onClick={() => setClockRunning((r) => !r)}
                    className="rounded-lg border border-slate-700 bg-slate-800 p-1.5 text-white cursor-pointer"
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
                {(['INICIO_TIEMPO', 'ENTRETIEMPO', 'FIN_PARTIDO'] as EventType[]).map((stateEv) => (
                  <button
                    key={stateEv}
                    type="button"
                    onClick={() => void handleQuickEvent('LOCAL', stateEv)}
                    className="rounded-lg border border-slate-700 bg-slate-900 hover:border-sky-400 px-2.5 py-1 text-[10px] font-bold text-slate-300 cursor-pointer"
                  >
                    {stateEv.replace('_', ' ')}
                  </button>
                ))}
              </div>
            </div>

            {/* Quick Actions Local / Visitor */}
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              {/* Local Controls */}
              <div className="rounded-xl border border-slate-800 bg-slate-950 p-3.5 space-y-2.5">
                <label className="block text-[11px] font-black text-rose-300">
                  Jugador Local ({activeMatch.localTeamNombre})
                </label>
                <select
                  value={selectedLocalPlayerId}
                  onChange={(e) => setSelectedLocalPlayerId(e.target.value)}
                  className="w-full rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs text-white"
                >
                  {localPlayers.length > 0 ? (
                    localPlayers.map((p) => (
                      <option key={p.id} value={p.id}>
                        #{p.dorsal} {p.nombres} {p.apellidos}
                        {p.estadoDeportivo !== 'HABILITADO' ? ` [${p.estadoDeportivo}]` : ''}
                      </option>
                    ))
                  ) : (
                    <option value="">Sin jugadores inscritos (evento de equipo)</option>
                  )}
                </select>
                <div className="grid grid-cols-3 gap-2">
                  <button
                    type="button"
                    onClick={() => void handleQuickEvent('LOCAL', 'GOL')}
                    className="rounded-lg bg-emerald-600 hover:bg-emerald-500 py-2 text-xs font-black text-white cursor-pointer"
                  >
                    ⚽ +Gol
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleQuickEvent('LOCAL', 'AMARILLA')}
                    className="rounded-lg bg-amber-400 hover:bg-amber-300 py-2 text-xs font-black text-slate-950 cursor-pointer"
                  >
                    🟨 Amarilla
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleQuickEvent('LOCAL', 'ROJA')}
                    className="rounded-lg bg-rose-600 hover:bg-rose-500 py-2 text-xs font-black text-white cursor-pointer"
                  >
                    🟥 Roja
                  </button>
                </div>
              </div>

              {/* Visitor Controls */}
              <div className="rounded-xl border border-slate-800 bg-slate-950 p-3.5 space-y-2.5">
                <label className="block text-[11px] font-black text-sky-300">
                  Jugador Visitante ({activeMatch.visitorTeamNombre})
                </label>
                <select
                  value={selectedVisitorPlayerId}
                  onChange={(e) => setSelectedVisitorPlayerId(e.target.value)}
                  className="w-full rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs text-white"
                >
                  {visitorPlayers.length > 0 ? (
                    visitorPlayers.map((p) => (
                      <option key={p.id} value={p.id}>
                        #{p.dorsal} {p.nombres} {p.apellidos}
                        {p.estadoDeportivo !== 'HABILITADO' ? ` [${p.estadoDeportivo}]` : ''}
                      </option>
                    ))
                  ) : (
                    <option value="">Sin jugadores inscritos (evento de equipo)</option>
                  )}
                </select>
                <div className="grid grid-cols-3 gap-2">
                  <button
                    type="button"
                    onClick={() => void handleQuickEvent('VISITANTE', 'GOL')}
                    className="rounded-lg bg-emerald-600 hover:bg-emerald-500 py-2 text-xs font-black text-white cursor-pointer"
                  >
                    ⚽ +Gol
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleQuickEvent('VISITANTE', 'AMARILLA')}
                    className="rounded-lg bg-amber-400 hover:bg-amber-300 py-2 text-xs font-black text-slate-950 cursor-pointer"
                  >
                    🟨 Amarilla
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleQuickEvent('VISITANTE', 'ROJA')}
                    className="rounded-lg bg-rose-600 hover:bg-rose-500 py-2 text-xs font-black text-white cursor-pointer"
                  >
                    🟥 Roja
                  </button>
                </div>
              </div>
            </div>

            <button
              type="button"
              disabled={!canReferee}
              onClick={() => setIsActaModalOpen(true)}
              className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-[#16325C] hover:bg-blue-900 disabled:opacity-50 px-4 py-3 text-xs font-black text-white cursor-pointer"
            >
              <FileSignature className="h-4 w-4 text-[#EFC526]" />
              Finalizar Partido, Veeduría y Firmar Acta Digital
            </button>

            {/* Recent Events */}
            {activeMatch.eventos.length > 0 && (
              <div className="rounded-xl border border-slate-800 bg-slate-950 p-3 space-y-1.5 max-h-48 overflow-auto">
                <span className="text-[10px] font-black uppercase text-slate-400 block">
                  Historial Inmutable del Partido
                </span>
                {[...activeMatch.eventos].reverse().map((ev) => (
                  <div
                    key={ev.clientEventId}
                    className="flex items-center justify-between text-xs border-b border-slate-800/60 pb-1"
                  >
                    <span className="text-slate-200">
                      <strong>{ev.minuto}'</strong> · {ev.tipo} · {ev.jugadorNombre} ({ev.equipoNombre})
                    </span>
                    <span className="font-mono text-[10px] text-slate-500">
                      {ev.hashCriptografico.slice(0, 12)}...
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Acta Modal */}
      {isActaModalOpen && activeMatch && (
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
                      onChange={(e) => f.set(Number(e.target.value))}
                      className="w-full rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-white"
                    />
                  </div>
                ))}
              </div>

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
                      onChange={(e) => f.set(Number(e.target.value))}
                      className="w-full rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-white"
                    />
                  </div>
                ))}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <input
                  type="text"
                  value={delegadoLocal}
                  onChange={(e) => setDelegadoLocal(e.target.value)}
                  placeholder="Nombre Delegado Local"
                  className="rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-white"
                />
                <input
                  type="text"
                  value={delegadoVisitante}
                  onChange={(e) => setDelegadoVisitante(e.target.value)}
                  placeholder="Nombre Delegado Visitante"
                  className="rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-white"
                />
              </div>

              <textarea
                rows={2}
                value={observaciones}
                onChange={(e) => setObservaciones(e.target.value)}
                placeholder="Observaciones arbitrales y de convivencia del encuentro..."
                className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-white"
              />

              <div>
                <div className="flex items-center justify-between mb-1">
                  <span className="font-bold text-slate-300 flex items-center gap-1">
                    <PenTool className="h-3.5 w-3.5 text-[#EFC526]" />
                    Firma Digital en Pantalla (dibuja con el dedo o mouse)
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      const ctx = canvasRef.current?.getContext('2d');
                      if (ctx && canvasRef.current) {
                        ctx.clearRect(0, 0, canvasRef.current.width, canvasRef.current.height);
                      }
                    }}
                    className="inline-flex items-center gap-1 text-[11px] text-slate-400 hover:text-white cursor-pointer"
                  >
                    <Eraser className="h-3 w-3" />
                    Limpiar
                  </button>
                </div>
                <canvas
                  ref={canvasRef}
                  width={480}
                  height={110}
                  onMouseDown={(e) => {
                    isDrawingRef.current = true;
                    const ctx = canvasRef.current?.getContext('2d');
                    const { x, y } = getCoords(e);
                    if (ctx) {
                      ctx.strokeStyle = strokeColor;
                      ctx.lineWidth = 2.5;
                      ctx.lineCap = 'round';
                      ctx.beginPath();
                      ctx.moveTo(x, y);
                    }
                  }}
                  onMouseMove={(e) => {
                    if (!isDrawingRef.current) return;
                    const ctx = canvasRef.current?.getContext('2d');
                    const { x, y } = getCoords(e);
                    if (ctx) {
                      ctx.lineTo(x, y);
                      ctx.stroke();
                    }
                  }}
                  onMouseUp={() => {
                    isDrawingRef.current = false;
                  }}
                  onMouseLeave={() => {
                    isDrawingRef.current = false;
                  }}
                  onTouchStart={(e) => {
                    isDrawingRef.current = true;
                    const ctx = canvasRef.current?.getContext('2d');
                    const { x, y } = getCoords(e);
                    if (ctx) {
                      ctx.strokeStyle = strokeColor;
                      ctx.lineWidth = 2.5;
                      ctx.lineCap = 'round';
                      ctx.beginPath();
                      ctx.moveTo(x, y);
                    }
                  }}
                  onTouchMove={(e) => {
                    if (!isDrawingRef.current) return;
                    const ctx = canvasRef.current?.getContext('2d');
                    const { x, y } = getCoords(e);
                    if (ctx) {
                      ctx.lineTo(x, y);
                      ctx.stroke();
                    }
                  }}
                  onTouchEnd={() => {
                    isDrawingRef.current = false;
                  }}
                  className="w-full rounded-xl border border-slate-700 bg-slate-950 touch-none cursor-crosshair"
                />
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