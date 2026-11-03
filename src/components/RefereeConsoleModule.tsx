import React, { useEffect, useRef, useState } from 'react';
import {
  CheckCircle2,
  Clock,
  CloudOff,
  Eraser,
  FileSignature,
  Pause,
  PenTool,
  Play,
  RefreshCw,
  Shield,
  Signature,
  Star,
  Trophy,
  Wifi,
  WifiOff,
  Zap,
} from 'lucide-react';
import { useTournament } from '../context/TournamentContext';
import { EventType, TeamSide } from '../types/rionegroPlay';

interface RefereeConsoleProps {
  compact?: boolean;
}

export const RefereeConsoleModule: React.FC<RefereeConsoleProps> = ({ compact = false }) => {
  const {
    refereeMatch,
    isOfflineMode,
    toggleOfflineMode,
    offlineQueue,
    clockRunning,
    setClockRunning,
    registerMatchEvent,
    closeAndSignActa,
    resetDemoTo1v1,
  } = useTournament();

  const [selectedLocalPlayerId, setSelectedLocalPlayerId] = useState<string>(
    refereeMatch.equipoLocal.nomina[0]?.id || 'jug_l1'
  );
  const [selectedVisitorPlayerId, setSelectedVisitorPlayerId] = useState<string>(
    refereeMatch.equipoVisitante.nomina[0]?.id || 'jug_v1'
  );

  // Modal Cierre de Acta y Veeduría state
  const [isActaModalOpen, setIsActaModalOpen] = useState<boolean>(false);
  const [barraLocal, setBarraLocal] = useState<number>(5);
  const [ctLocal, setCtLocal] = useState<number>(5);
  const [barraVisitante, setBarraVisitante] = useState<number>(4);
  const [ctVisitante, setCtVisitante] = useState<number>(5);
  const [arbPuntualidad, setArbPuntualidad] = useState<number>(5);
  const [arbImparcialidad, setArbImparcialidad] = useState<number>(5);
  const [arbPedagogia, setArbPedagogia] = useState<number>(5);
  const [observaciones, setObservaciones] = useState<string>(
    'Encuentro disputado con ejemplar espíritu deportivo en Campo Santander. Padres de familia respetaron las zonas pedagógicas IMER.'
  );
  const [hasSignature, setHasSignature] = useState<boolean>(false);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const isDrawingRef = useRef<boolean>(false);

  // Draw initial demo signature helper
  const drawDemoSignature = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.strokeStyle = '#EFC526';
    ctx.lineWidth = 2.6;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    ctx.beginPath();
    ctx.moveTo(28, 70);
    ctx.bezierCurveTo(55, 20, 85, 95, 115, 42);
    ctx.bezierCurveTo(140, 15, 160, 82, 195, 50);
    ctx.bezierCurveTo(220, 30, 250, 68, 290, 44);
    ctx.stroke();

    ctx.font = 'italic 11px Inter, sans-serif';
    ctx.fillStyle = '#94a3b8';
    ctx.fillText('Firmado: Carlos Mario Gómez (Juez Central IMER) + Delegados', 24, 96);
    setHasSignature(true);
  };

  useEffect(() => {
    if (isActaModalOpen) {
      setTimeout(() => {
        drawDemoSignature();
      }, 80);
    }
  }, [isActaModalOpen]);

  const clearSignature = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    setHasSignature(false);
  };

  const getCanvasCoords = (
    e: React.MouseEvent<HTMLCanvasElement> | React.TouchEvent<HTMLCanvasElement>
  ) => {
    const canvas = canvasRef.current;
    if (!canvas) return { x: 0, y: 0 };
    const rect = canvas.getBoundingClientRect();
    if ('touches' in e) {
      const t = e.touches[0];
      return {
        x: ((t.clientX - rect.left) * canvas.width) / rect.width,
        y: ((t.clientY - rect.top) * canvas.height) / rect.height,
      };
    }
    return {
      x: ((e.clientX - rect.left) * canvas.width) / rect.width,
      y: ((e.clientY - rect.top) * canvas.height) / rect.height,
    };
  };

  const startDrawing = (
    e: React.MouseEvent<HTMLCanvasElement> | React.TouchEvent<HTMLCanvasElement>
  ) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    isDrawingRef.current = true;
    const { x, y } = getCanvasCoords(e);
    ctx.strokeStyle = '#EFC526';
    ctx.lineWidth = 2.5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(x, y);
    setHasSignature(true);
  };

  const draw = (
    e: React.MouseEvent<HTMLCanvasElement> | React.TouchEvent<HTMLCanvasElement>
  ) => {
    if (!isDrawingRef.current) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const { x, y } = getCanvasCoords(e);
    ctx.lineTo(x, y);
    ctx.stroke();
  };

  const stopDrawing = () => {
    isDrawingRef.current = false;
  };

  const handleQuickAction = (lado: TeamSide, tipo: EventType) => {
    const jugadorId = lado === 'LOCAL' ? selectedLocalPlayerId : selectedVisitorPlayerId;
    registerMatchEvent({ lado, tipo, jugadorId });
  };

  const handleSubmitActa = () => {
    const firmaDataUrl = canvasRef.current?.toDataURL('image/png') || '';
    closeAndSignActa({
      comportamientoBarraLocal: barraLocal,
      comportamientoCTLocal: ctLocal,
      comportamientoBarraVisitante: barraVisitante,
      comportamientoCTVisitante: ctVisitante,
      evaluacionArbitroPorDelegados: {
        puntualidad: arbPuntualidad,
        imparcialidad: arbImparcialidad,
        tratoPedagogico: arbPedagogia,
        comentarioDelegados: 'Excelente manejo pedagógico de la categoría Sub-12.',
      },
      observacionesArbitro: observaciones,
      firmaDataUrl,
      firmanteArbitro: refereeMatch.arbitro,
      firmanteDelegadoLocal: 'Prof. Andrés Restrepo (Leones Rionegro)',
      firmanteDelegadoVisitante: 'Prof. Jorge Londoño (Talentos San Antonio)',
    });
    setIsActaModalOpen(false);
  };

  return (
    <div className="rounded-2xl border border-slate-800 bg-slate-900/95 shadow-2xl overflow-hidden">
      {/* Top Referee App Header */}
      <div className="bg-gradient-to-r from-slate-950 via-slate-900 to-slate-950 border-b border-slate-800 px-4 py-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="inline-flex h-7 w-7 items-center justify-center rounded-lg bg-[#C20E1A] text-xs font-black text-white">
              REF
            </span>
            <div>
              <h3 className="text-xs font-black uppercase tracking-wider text-white">
                Consola Arbitral Móvil (Offline-First)
              </h3>
              <p className="text-[11px] text-slate-400">
                {refereeMatch.cancha} • {refereeMatch.arbitro.split('(')[0]}
              </p>
            </div>
          </div>

          {/* Offline-First Signal Switch */}
          <button
            type="button"
            onClick={toggleOfflineMode}
            className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-extrabold transition cursor-pointer ${
              isOfflineMode
                ? 'border-amber-400 bg-amber-500/20 text-amber-300 animate-pulse'
                : 'border-emerald-500/50 bg-emerald-500/15 text-emerald-300 hover:bg-emerald-500/25'
            }`}
            title="Activa o desactiva la simulación de caída de internet en la cancha"
          >
            {isOfflineMode ? (
              <>
                <WifiOff className="h-3.5 w-3.5 text-amber-400" />
                <span>MODO OFFLINE ({offlineQueue.length} en cola) • Reconectar</span>
              </>
            ) : (
              <>
                <Wifi className="h-3.5 w-3.5 text-emerald-400" />
                <span>ONLINE 5G • Simular Corte de Señal</span>
              </>
            )}
          </button>
        </div>

        {/* Offline Queue Warning Banner */}
        {isOfflineMode && (
          <div className="mt-2.5 flex items-center justify-between rounded-xl border border-amber-500/40 bg-amber-950/60 px-3 py-2 text-xs text-amber-200">
            <div className="flex items-center gap-2">
              <CloudOff className="h-4 w-4 shrink-0 text-amber-400" />
              <span>
                <strong>Corte de red activo:</strong> Los goles/tarjetas se guardan en{' '}
                <code className="text-amber-300">IndexedDB/LocalStorage</code> con sello SHA-256. El Tablero Público se actualizará de golpe al reconectar.
              </span>
            </div>
            <button
              type="button"
              onClick={toggleOfflineMode}
              className="ml-2 shrink-0 rounded-lg bg-amber-400 px-2.5 py-1 text-[11px] font-black text-slate-950 hover:bg-amber-300 cursor-pointer"
            >
              Sincronizar ({offlineQueue.length})
            </button>
          </div>
        )}
      </div>

      {/* Main Match Score & Timer Display */}
      <div className="p-4 space-y-4">
        <div className="rounded-2xl border border-slate-800 bg-slate-950 p-3.5 shadow-inner">
          <div className="flex items-center justify-between text-xs text-slate-400 mb-2">
            <span className="font-semibold text-slate-300">{refereeMatch.fechaTorneo}</span>
            <div className="flex items-center gap-2">
              <span
                className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 font-mono text-xs font-black ${
                  refereeMatch.estado === 'FINALIZADO'
                    ? 'bg-purple-500/20 text-purple-300 border border-purple-500/40'
                    : 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                }`}
              >
                <Clock className="h-3 w-3" />
                {refereeMatch.estado === 'FINALIZADO'
                  ? 'FINALIZADO'
                  : `${refereeMatch.minutoActual}:${String(refereeMatch.segundoActual).padStart(2, '0')} • 2T`}
              </span>
              <button
                type="button"
                onClick={() => setClockRunning((r) => !r)}
                className="rounded-lg border border-slate-700 bg-slate-800 p-1 text-slate-300 hover:text-white cursor-pointer"
                title={clockRunning ? 'Pausar cronómetro' : 'Reanudar cronómetro'}
              >
                {clockRunning ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
              </button>
            </div>
          </div>

          {/* Scoreboard Row */}
          <div className="grid grid-cols-11 items-center gap-2 text-center py-1">
            <div className="col-span-4 text-left">
              <span className="inline-block rounded bg-[#C20E1A]/20 border border-[#C20E1A]/40 px-1.5 py-0.5 text-[10px] font-bold text-rose-300">
                LOCAL
              </span>
              <h4 className="mt-0.5 text-sm sm:text-base font-black text-white leading-tight">
                {refereeMatch.equipoLocal.nombre}
              </h4>
              <p className="text-[11px] text-slate-400">
                TA: {refereeMatch.equipoLocal.amarillas} • TR: {refereeMatch.equipoLocal.rojas}
              </p>
            </div>

            <div className="col-span-3 flex items-center justify-center gap-2">
              <span className="flex h-12 w-11 items-center justify-center rounded-xl border border-slate-700 bg-slate-900 font-mono text-2xl font-black text-white shadow">
                {refereeMatch.equipoLocal.goles}
              </span>
              <span className="font-black text-slate-500">:</span>
              <span className="flex h-12 w-11 items-center justify-center rounded-xl border border-slate-700 bg-slate-900 font-mono text-2xl font-black text-white shadow">
                {refereeMatch.equipoVisitante.goles}
              </span>
            </div>

            <div className="col-span-4 text-right">
              <span className="inline-block rounded bg-sky-500/20 border border-sky-500/40 px-1.5 py-0.5 text-[10px] font-bold text-sky-300">
                VISITANTE
              </span>
              <h4 className="mt-0.5 text-sm sm:text-base font-black text-white leading-tight">
                {refereeMatch.equipoVisitante.nombre}
              </h4>
              <p className="text-[11px] text-slate-400">
                TA: {refereeMatch.equipoVisitante.amarillas} • TR: {refereeMatch.equipoVisitante.rojas}
              </p>
            </div>
          </div>
        </div>

        {/* Two-Column Action Pad: Local vs Visitante */}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {/* LOCAL TEAM CONTROLS */}
          <div className="rounded-xl border border-rose-500/30 bg-gradient-to-b from-[#C20E1A]/10 to-slate-950 p-3 space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-extrabold uppercase text-rose-300">
                {refereeMatch.equipoLocal.nombre}
              </span>
              <span className="text-[10px] font-mono text-slate-400">Jugador activo:</span>
            </div>

            <select
              value={selectedLocalPlayerId}
              onChange={(e) => setSelectedLocalPlayerId(e.target.value)}
              className="w-full rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs font-semibold text-white focus:border-[#EFC526] focus:outline-none"
            >
              {refereeMatch.equipoLocal.nomina.map((p) => (
                <option key={p.id} value={p.id}>
                  #{p.numero} {p.nombre} ({p.posicion})
                </option>
              ))}
            </select>

            <button
              type="button"
              disabled={refereeMatch.estado === 'FINALIZADO'}
              onClick={() => handleQuickAction('LOCAL', 'GOL')}
              className="w-full flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-emerald-600 to-emerald-500 px-3 py-2.5 text-xs font-black uppercase text-white shadow-lg shadow-emerald-600/20 hover:brightness-110 active:scale-[0.99] transition cursor-pointer disabled:opacity-40"
            >
              <Trophy className="h-4 w-4" />
              + GOL LOCAL (Leones)
            </button>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                disabled={refereeMatch.estado === 'FINALIZADO'}
                onClick={() => handleQuickAction('LOCAL', 'AMARILLA')}
                className="flex items-center justify-center gap-1.5 rounded-lg border border-amber-400/50 bg-amber-400/15 px-2.5 py-2 text-[11px] font-bold text-amber-300 hover:bg-amber-400/25 transition cursor-pointer disabled:opacity-40"
              >
                <span className="inline-block h-3 w-2.5 rounded-xs bg-amber-400" />
                Amarilla (-2 FP)
              </button>

              <button
                type="button"
                disabled={refereeMatch.estado === 'FINALIZADO'}
                onClick={() => handleQuickAction('LOCAL', 'ROJA')}
                className="flex items-center justify-center gap-1.5 rounded-lg border border-rose-500/50 bg-rose-500/20 px-2.5 py-2 text-[11px] font-bold text-rose-300 hover:bg-rose-500/30 transition cursor-pointer disabled:opacity-40"
              >
                <span className="inline-block h-3 w-2.5 rounded-xs bg-rose-500" />
                Roja (-5 FP)
              </button>
            </div>
          </div>

          {/* VISITOR TEAM CONTROLS */}
          <div className="rounded-xl border border-sky-500/30 bg-gradient-to-b from-sky-500/10 to-slate-950 p-3 space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-extrabold uppercase text-sky-300">
                {refereeMatch.equipoVisitante.nombre}
              </span>
              <span className="text-[10px] font-mono text-slate-400">Jugador activo:</span>
            </div>

            <select
              value={selectedVisitorPlayerId}
              onChange={(e) => setSelectedVisitorPlayerId(e.target.value)}
              className="w-full rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs font-semibold text-white focus:border-[#EFC526] focus:outline-none"
            >
              {refereeMatch.equipoVisitante.nomina.map((p) => (
                <option key={p.id} value={p.id}>
                  #{p.numero} {p.nombre} ({p.posicion})
                </option>
              ))}
            </select>

            <button
              type="button"
              disabled={refereeMatch.estado === 'FINALIZADO'}
              onClick={() => handleQuickAction('VISITANTE', 'GOL')}
              className="w-full flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-sky-600 to-sky-500 px-3 py-2.5 text-xs font-black uppercase text-white shadow-lg shadow-sky-600/20 hover:brightness-110 active:scale-[0.99] transition cursor-pointer disabled:opacity-40"
            >
              <Trophy className="h-4 w-4" />
              + GOL VISITANTE (Talentos)
            </button>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                disabled={refereeMatch.estado === 'FINALIZADO'}
                onClick={() => handleQuickAction('VISITANTE', 'AMARILLA')}
                className="flex items-center justify-center gap-1.5 rounded-lg border border-amber-400/50 bg-amber-400/15 px-2.5 py-2 text-[11px] font-bold text-amber-300 hover:bg-amber-400/25 transition cursor-pointer disabled:opacity-40"
              >
                <span className="inline-block h-3 w-2.5 rounded-xs bg-amber-400" />
                Amarilla (-2 FP)
              </button>

              <button
                type="button"
                disabled={refereeMatch.estado === 'FINALIZADO'}
                onClick={() => handleQuickAction('VISITANTE', 'ROJA')}
                className="flex items-center justify-center gap-1.5 rounded-lg border border-rose-500/50 bg-rose-500/20 px-2.5 py-2 text-[11px] font-bold text-rose-300 hover:bg-rose-500/30 transition cursor-pointer disabled:opacity-40"
              >
                <span className="inline-block h-3 w-2.5 rounded-xs bg-rose-500" />
                Roja (-5 FP)
              </button>
            </div>
          </div>
        </div>

        {/* Close Match & Sign Acta Veeduría Button */}
        <div className="flex flex-wrap items-center gap-2 pt-1">
          <button
            type="button"
            onClick={() => setIsActaModalOpen(true)}
            className="flex-1 inline-flex items-center justify-center gap-2 rounded-xl border border-[#EFC526]/60 bg-gradient-to-r from-[#C20E1A] via-[#9e0b15] to-[#C20E1A] px-4 py-3 text-xs font-black uppercase tracking-wider text-white shadow-lg shadow-[#C20E1A]/25 hover:brightness-110 cursor-pointer"
          >
            <FileSignature className="h-4 w-4 text-[#EFC526]" />
            {refereeMatch.estado === 'FINALIZADO'
              ? 'Ver / Editar Acta Firmada y Veeduría Fair Play'
              : 'Finalizar Partido y Firmar Acta (Veeduría + Fair Play)'}
          </button>

          {refereeMatch.estado === 'FINALIZADO' && (
            <button
              type="button"
              onClick={resetDemoTo1v1}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-800 px-3 py-3 text-xs font-bold text-slate-200 hover:bg-slate-700 cursor-pointer"
            >
              <RefreshCw className="h-3.5 w-3.5 text-[#EFC526]" />
              Reabrir 1-1
            </button>
          )}
        </div>

        {/* Cryptographic Event Log on Referee Device */}
        <div className="rounded-xl border border-slate-800 bg-slate-950/90 p-3">
          <div className="mb-2 flex items-center justify-between text-[11px]">
            <span className="font-bold uppercase tracking-wider text-slate-400">
              Bitácora Local del Juez (Sello SHA-256 por Evento)
            </span>
            <span className="font-mono text-emerald-400">
              {refereeMatch.eventosRecientes.length} eventos
            </span>
          </div>

          <div className={`space-y-1.5 overflow-y-auto ${compact ? 'max-h-36' : 'max-h-52'}`}>
            {refereeMatch.eventosRecientes.map((ev) => (
              <div
                key={ev.id}
                className="flex items-center justify-between gap-2 rounded-lg border border-slate-800/90 bg-slate-900/70 px-2.5 py-1.5 text-xs"
              >
                <div className="flex items-center gap-2 min-w-0">
                  <span className="font-mono font-bold text-[#EFC526]">{ev.minuto}'</span>
                  <span
                    className={`rounded px-1.5 py-0.5 text-[10px] font-black ${
                      ev.tipo === 'GOL'
                        ? 'bg-emerald-500/20 text-emerald-300'
                        : ev.tipo === 'AMARILLA'
                        ? 'bg-amber-400/20 text-amber-300'
                        : ev.tipo === 'ROJA'
                        ? 'bg-rose-500/20 text-rose-300'
                        : 'bg-purple-500/20 text-purple-300'
                    }`}
                  >
                    {ev.tipo}
                  </span>
                  <span className="truncate font-semibold text-white">{ev.jugador}</span>
                  <span className="hidden sm:inline truncate text-[11px] text-slate-400">
                    ({ev.equipo})
                  </span>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  <span className="hidden md:inline font-mono text-[10px] text-slate-500">
                    {ev.hashCriptografico}
                  </span>
                  {ev.sincronizado ? (
                    <span className="inline-flex items-center gap-1 rounded bg-emerald-500/15 px-1.5 py-0.5 text-[10px] font-bold text-emerald-400">
                      <Zap className="h-2.5 w-2.5" /> Sync
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 rounded bg-amber-500/20 px-1.5 py-0.5 text-[10px] font-bold text-amber-300">
                      Cola Offline
                    </span>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* MODAL DE CIERRE DE ACTA, VEEDURÍA RECÍPROCA Y FIRMA DIGITAL */}
      {isActaModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm overflow-y-auto">
          <div className="my-8 w-full max-w-2xl rounded-2xl border border-slate-700 bg-slate-900 shadow-2xl overflow-hidden">
            {/* Modal Header */}
            <div className="bg-gradient-to-r from-[#C20E1A] via-[#9e0b15] to-slate-900 px-6 py-4 text-white flex items-center justify-between">
              <div>
                <span className="text-[10px] font-black uppercase tracking-widest text-[#EFC526]">
                  Trazabilidad y Paz Deportiva • Reto 2 Río-Innova
                </span>
                <h3 className="text-lg font-black">
                  Cierre de Acta Arbitral, Veeduría y Evaluación Fair Play
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setIsActaModalOpen(false)}
                className="rounded-lg bg-black/30 px-3 py-1 text-xs font-bold text-slate-200 hover:bg-black/50 cursor-pointer"
              >
                Cerrar ✕
              </button>
            </div>

            <div className="p-6 space-y-5 max-h-[82vh] overflow-y-auto">
              {/* Section 1: Referee Evaluates Teams' Bars & Coaching Staff (Impacts Fair Play Table) */}
              <div className="rounded-xl border border-slate-800 bg-slate-950/80 p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <h4 className="flex items-center gap-2 text-xs font-black uppercase tracking-wider text-[#EFC526]">
                    <Shield className="h-4 w-4" />
                    1. Evaluación de Paz Deportiva (Impacta Tabla General Fair Play)
                  </h4>
                  <span className="text-[11px] text-emerald-400 font-semibold">
                    Recálculo directo en Posiciones
                  </span>
                </div>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  {/* Local Team Fair Play Evaluation */}
                  <div className="rounded-lg border border-slate-800 bg-slate-900 p-3 space-y-2">
                    <p className="text-xs font-extrabold text-rose-300">
                      {refereeMatch.equipoLocal.nombre} (Local)
                    </p>
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-slate-300">Barras / Padres en Tribuna:</span>
                      <div className="flex gap-1">
                        {[1, 2, 3, 4, 5].map((n) => (
                          <button
                            key={n}
                            type="button"
                            onClick={() => setBarraLocal(n)}
                            className={`p-0.5 cursor-pointer ${
                              n <= barraLocal ? 'text-[#EFC526]' : 'text-slate-600'
                            }`}
                          >
                            <Star className="h-4 w-4 fill-current" />
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="flex items-center justify-between text-xs">
                      <span className="text-slate-300">Cuerpo Técnico:</span>
                      <div className="flex gap-1">
                        {[1, 2, 3, 4, 5].map((n) => (
                          <button
                            key={n}
                            type="button"
                            onClick={() => setCtLocal(n)}
                            className={`p-0.5 cursor-pointer ${
                              n <= ctLocal ? 'text-[#EFC526]' : 'text-slate-600'
                            }`}
                          >
                            <Star className="h-4 w-4 fill-current" />
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>

                  {/* Visitor Team Fair Play Evaluation */}
                  <div className="rounded-lg border border-slate-800 bg-slate-900 p-3 space-y-2">
                    <p className="text-xs font-extrabold text-sky-300">
                      {refereeMatch.equipoVisitante.nombre} (Visitante)
                    </p>
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-slate-300">Barras / Padres en Tribuna:</span>
                      <div className="flex gap-1">
                        {[1, 2, 3, 4, 5].map((n) => (
                          <button
                            key={n}
                            type="button"
                            onClick={() => setBarraVisitante(n)}
                            className={`p-0.5 cursor-pointer ${
                              n <= barraVisitante ? 'text-[#EFC526]' : 'text-slate-600'
                            }`}
                          >
                            <Star className="h-4 w-4 fill-current" />
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="flex items-center justify-between text-xs">
                      <span className="text-slate-300">Cuerpo Técnico:</span>
                      <div className="flex gap-1">
                        {[1, 2, 3, 4, 5].map((n) => (
                          <button
                            key={n}
                            type="button"
                            onClick={() => setCtVisitante(n)}
                            className={`p-0.5 cursor-pointer ${
                              n <= ctVisitante ? 'text-[#EFC526]' : 'text-slate-600'
                            }`}
                          >
                            <Star className="h-4 w-4 fill-current" />
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              {/* Section 2: Reciprocal Evaluation (Delegates evaluate the Referee) */}
              <div className="rounded-xl border border-slate-800 bg-slate-950/80 p-4 space-y-3">
                <h4 className="text-xs font-black uppercase tracking-wider text-sky-400">
                  2. Evaluación Recíproca de Veeduría (Delegados califican al Árbitro)
                </h4>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3 text-xs">
                  <div className="rounded-lg border border-slate-800 bg-slate-900 p-2.5">
                    <span className="block text-slate-400 mb-1">Puntualidad y Protocolo</span>
                    <div className="flex gap-1">
                      {[1, 2, 3, 4, 5].map((n) => (
                        <button
                          key={n}
                          type="button"
                          onClick={() => setArbPuntualidad(n)}
                          className={`cursor-pointer ${
                            n <= arbPuntualidad ? 'text-emerald-400' : 'text-slate-600'
                          }`}
                        >
                          <Star className="h-4 w-4 fill-current" />
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="rounded-lg border border-slate-800 bg-slate-900 p-2.5">
                    <span className="block text-slate-400 mb-1">Imparcialidad Técnica</span>
                    <div className="flex gap-1">
                      {[1, 2, 3, 4, 5].map((n) => (
                        <button
                          key={n}
                          type="button"
                          onClick={() => setArbImparcialidad(n)}
                          className={`cursor-pointer ${
                            n <= arbImparcialidad ? 'text-emerald-400' : 'text-slate-600'
                          }`}
                        >
                          <Star className="h-4 w-4 fill-current" />
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="rounded-lg border border-slate-800 bg-slate-900 p-2.5">
                    <span className="block text-slate-400 mb-1">Trato Pedagógico Sub-12</span>
                    <div className="flex gap-1">
                      {[1, 2, 3, 4, 5].map((n) => (
                        <button
                          key={n}
                          type="button"
                          onClick={() => setArbPedagogia(n)}
                          className={`cursor-pointer ${
                            n <= arbPedagogia ? 'text-emerald-400' : 'text-slate-600'
                          }`}
                        >
                          <Star className="h-4 w-4 fill-current" />
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                <textarea
                  rows={2}
                  value={observaciones}
                  onChange={(e) => setObservaciones(e.target.value)}
                  className="w-full rounded-lg border border-slate-700 bg-slate-900 p-2.5 text-xs text-white focus:border-[#EFC526] focus:outline-none"
                  placeholder="Observaciones del encuentro para el Tribunal IMER..."
                />
              </div>

              {/* Section 3: Digital Canvas Signature */}
              <div className="rounded-xl border border-slate-800 bg-slate-950/80 p-4 space-y-2.5">
                <div className="flex items-center justify-between">
                  <h4 className="flex items-center gap-2 text-xs font-black uppercase tracking-wider text-white">
                    <PenTool className="h-4 w-4 text-[#EFC526]" />
                    3. Firma Digital en Pantalla (Juez Central y Delegados)
                  </h4>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={drawDemoSignature}
                      className="inline-flex items-center gap-1 rounded-lg border border-[#EFC526]/40 bg-[#EFC526]/10 px-2.5 py-1 text-[11px] font-bold text-[#EFC526] hover:bg-[#EFC526]/20 cursor-pointer"
                    >
                      <Signature className="h-3.5 w-3.5" />
                      Autocompletar Firma
                    </button>
                    <button
                      type="button"
                      onClick={clearSignature}
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-800 px-2.5 py-1 text-[11px] font-semibold text-slate-300 hover:text-white cursor-pointer"
                    >
                      <Eraser className="h-3.5 w-3.5" />
                      Limpiar
                    </button>
                  </div>
                </div>

                <canvas
                  ref={canvasRef}
                  width={560}
                  height={110}
                  onMouseDown={startDrawing}
                  onMouseMove={draw}
                  onMouseUp={stopDrawing}
                  onMouseLeave={stopDrawing}
                  onTouchStart={startDrawing}
                  onTouchMove={draw}
                  onTouchEnd={stopDrawing}
                  className="w-full h-28 rounded-xl border-2 border-dashed border-slate-700 bg-slate-900 cursor-crosshair touch-none"
                />
              </div>

              {/* Submit Button */}
              <div className="flex items-center justify-end gap-3 pt-1">
                <button
                  type="button"
                  onClick={() => setIsActaModalOpen(false)}
                  className="rounded-xl border border-slate-700 bg-slate-800 px-4 py-2.5 text-xs font-bold text-slate-300 hover:text-white cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  disabled={!hasSignature}
                  onClick={handleSubmitActa}
                  className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-emerald-600 to-emerald-500 px-5 py-2.5 text-xs font-black uppercase tracking-wider text-white shadow-lg shadow-emerald-600/25 hover:brightness-110 cursor-pointer disabled:opacity-40"
                >
                  <CheckCircle2 className="h-4 w-4" />
                  Firmar Acta Inmutable y Notificar por WhatsApp Oficial
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
