import React, { useEffect, useState } from 'react';
import {
  Activity,
  ArrowDownRight,
  ArrowUpRight,
  Award,
  CheckCircle2,
  Code2,
  Database,
  Flame,
  MapPin,
  Minus,
  Radio,
  ShieldCheck,
  Sparkles,
  Trophy,
  Zap,
} from 'lucide-react';
import { useTournament } from '../context/TournamentContext';

interface PublicBoardProps {
  compact?: boolean;
}

export const PublicBoardModule: React.FC<PublicBoardProps> = ({ compact = false }) => {
  const {
    publicMatch,
    lastSyncLatencyMs,
    syncCount,
    lastFlash,
    tablaPosiciones,
    rankingFairPlay,
    tablaGoleadores,
    firestoreAggregateDoc,
  } = useTournament();

  const [showFirestoreDoc, setShowFirestoreDoc] = useState<boolean>(false);
  const [flashClass, setFlashClass] = useState<string>('');

  useEffect(() => {
    if (!lastFlash) return;
    if (lastFlash.tipo === 'GOL' || lastFlash.tipo === 'SYNC_BATCH') {
      setFlashClass('animate-goal-flash border-emerald-400');
    } else {
      setFlashClass('animate-card-flash border-amber-400');
    }
    const timer = setTimeout(() => {
      setFlashClass('');
    }, 1500);
    return () => clearTimeout(timer);
  }, [lastFlash]);

  return (
    <div
      className={`rounded-2xl border bg-slate-900/95 shadow-2xl overflow-hidden transition-all duration-300 ${
        flashClass || 'border-slate-800'
      }`}
    >
      {/* Top Broadcast Bar */}
      <div className="bg-gradient-to-r from-[#C20E1A] via-[#9e0b15] to-slate-950 px-4 py-3 text-white flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <span className="relative flex h-3 w-3">
            <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-75" />
            <span className="relative inline-flex h-3 w-3 rounded-full bg-emerald-400" />
          </span>
          <div>
            <h3 className="text-xs font-black uppercase tracking-wider text-white flex items-center gap-1.5">
              <span>TABLERO PÚBLICO IMER EN TIEMPO REAL</span>
              <span className="rounded bg-[#EFC526] px-1.5 py-0.5 text-[10px] font-black text-slate-950">
                SUB-12 MASCULINO
              </span>
            </h3>
            <p className="text-[11px] text-rose-100/90 flex items-center gap-1">
              <MapPin className="h-3 w-3 text-[#EFC526]" />
              {publicMatch.cancha} • 1 Lectura Agregada = Costo Cloud $0
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <span className="inline-flex items-center gap-1 rounded-lg bg-black/35 border border-emerald-400/40 px-2.5 py-1 font-mono text-[11px] font-bold text-emerald-300">
            <Zap className="h-3 w-3 text-[#EFC526]" />
            Sync #{syncCount} • {lastSyncLatencyMs}ms (&lt; 500ms)
          </span>

          <button
            type="button"
            onClick={() => setShowFirestoreDoc((v) => !v)}
            className="inline-flex items-center gap-1 rounded-lg bg-black/40 border border-white/20 px-2.5 py-1 text-[11px] font-bold text-[#EFC526] hover:bg-black/60 cursor-pointer"
          >
            <Database className="h-3 w-3" />
            {showFirestoreDoc ? 'Ocultar JSON Firestore' : 'Ver Doc Agregado'}
          </button>
        </div>
      </div>

      {/* Live Event Stadium Flash Banner */}
      {lastFlash && (
        <div
          key={lastFlash.id}
          className={`px-4 py-2.5 flex items-center justify-between gap-2 border-b transition-all ${
            lastFlash.tipo === 'GOL' || lastFlash.tipo === 'SYNC_BATCH'
              ? 'bg-gradient-to-r from-emerald-600 via-emerald-500 to-teal-600 text-slate-950 border-emerald-300'
              : lastFlash.tipo === 'ROJA'
              ? 'bg-gradient-to-r from-rose-700 via-rose-600 to-rose-700 text-white border-rose-400'
              : lastFlash.tipo === 'AMARILLA'
              ? 'bg-gradient-to-r from-amber-500 via-amber-400 to-amber-500 text-slate-950 border-amber-200'
              : 'bg-gradient-to-r from-purple-700 via-indigo-600 to-purple-700 text-white border-purple-400'
          }`}
        >
          <div className="flex items-center gap-2 min-w-0">
            <Sparkles className="h-4 w-4 shrink-0" />
            <div className="truncate">
              <span className="text-xs font-black uppercase tracking-wide mr-2">
                {lastFlash.titulo}
              </span>
              <span className="text-xs font-bold opacity-95">{lastFlash.subtitulo}</span>
            </div>
          </div>
          <span className="shrink-0 rounded bg-black/20 px-2 py-0.5 font-mono text-[10px] font-black">
            RECALCULADO EN {lastSyncLatencyMs}ms
          </span>
        </div>
      )}

      <div className="p-4 space-y-4">
        {/* Firestore Aggregate Document Inspector (if toggled) */}
        {showFirestoreDoc && (
          <div className="rounded-xl border border-[#EFC526]/40 bg-slate-950 p-3">
            <div className="mb-1.5 flex items-center justify-between text-xs">
              <span className="flex items-center gap-1.5 font-mono font-bold text-[#EFC526]">
                <Code2 className="h-4 w-4" />
                Ruta Firestore: torneos/imer_2026/categorias/sub_12_masculino
              </span>
              <span className="text-[11px] text-emerald-400">
                3.000 padres = 1 documento reactivo
              </span>
            </div>
            <pre className="max-h-48 overflow-auto rounded-lg bg-slate-900/90 p-2.5 font-mono text-[10px] text-emerald-300">
              {JSON.stringify(firestoreAggregateDoc, null, 2)}
            </pre>
          </div>
        )}

        {/* Live Match Stadium Scoreboard */}
        <div className="rounded-2xl border border-slate-800 bg-gradient-to-b from-slate-950 to-slate-900 p-4 shadow-inner">
          <div className="flex items-center justify-between text-xs mb-2">
            <span className="inline-flex items-center gap-1.5 font-bold text-emerald-400">
              <Radio className="h-3.5 w-3.5 animate-pulse" />
              {publicMatch.estado === 'FINALIZADO'
                ? 'PARTIDO FINALIZADO • ACTA AUDITADA'
                : `EN JUEGO • MINUTO ${publicMatch.minutoActual}'`}
            </span>
            <span className="text-[11px] text-slate-400">
              Juez: {publicMatch.arbitro.split('(')[0]}
            </span>
          </div>

          <div className="grid grid-cols-11 items-center gap-2 text-center">
            <div className="col-span-4 text-left">
              <h4 className="text-sm sm:text-base font-black text-white leading-tight">
                {publicMatch.equipoLocal.nombre}
              </h4>
              <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[10px]">
                <span className="rounded bg-amber-400/20 px-1.5 py-0.5 font-bold text-amber-300">
                  🟨 {publicMatch.equipoLocal.amarillas}
                </span>
                <span className="rounded bg-rose-500/20 px-1.5 py-0.5 font-bold text-rose-300">
                  🟥 {publicMatch.equipoLocal.rojas}
                </span>
              </div>
            </div>

            <div className="col-span-3 flex items-center justify-center gap-2">
              <span className="flex h-12 w-11 items-center justify-center rounded-xl border border-emerald-500/40 bg-slate-950 font-mono text-2xl font-black text-emerald-400 shadow">
                {publicMatch.equipoLocal.goles}
              </span>
              <span className="text-xs font-black text-slate-500">VS</span>
              <span className="flex h-12 w-11 items-center justify-center rounded-xl border border-sky-500/40 bg-slate-950 font-mono text-2xl font-black text-sky-400 shadow">
                {publicMatch.equipoVisitante.goles}
              </span>
            </div>

            <div className="col-span-4 text-right">
              <h4 className="text-sm sm:text-base font-black text-white leading-tight">
                {publicMatch.equipoVisitante.nombre}
              </h4>
              <div className="mt-1 flex flex-wrap items-center justify-end gap-1.5 text-[10px]">
                <span className="rounded bg-amber-400/20 px-1.5 py-0.5 font-bold text-amber-300">
                  🟨 {publicMatch.equipoVisitante.amarillas}
                </span>
                <span className="rounded bg-rose-500/20 px-1.5 py-0.5 font-bold text-rose-300">
                  🟥 {publicMatch.equipoVisitante.rojas}
                </span>
              </div>
            </div>
          </div>

          {publicMatch.acta?.firmada && (
            <div className="mt-3 flex items-center justify-between rounded-xl border border-emerald-500/40 bg-emerald-950/40 px-3 py-1.5 text-[11px] text-emerald-200">
              <span className="flex items-center gap-1.5 font-bold">
                <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" />
                Acta Arbitral y Veeduría Firmada Digitalmente
              </span>
              <span className="font-mono text-[10px] text-[#EFC526]">
                {publicMatch.acta.hashActaPostgres}
              </span>
            </div>
          )}
        </div>

        {/* LIVE STANDINGS TABLE (TABLA DE POSICIONES EN TIEMPO REAL) */}
        <div className="rounded-xl border border-slate-800 bg-slate-950/90 overflow-hidden">
          <div className="flex items-center justify-between border-b border-slate-800 bg-slate-900/80 px-3.5 py-2.5">
            <h4 className="flex items-center gap-2 text-xs font-black uppercase tracking-wider text-white">
              <Trophy className="h-4 w-4 text-[#EFC526]" />
              Tabla de Posiciones en Vivo (Recálculo Instantáneo)
            </h4>
            <span className="text-[10px] font-semibold text-slate-400">
              +3 Victoria • +1 Empate • Fair Play Desempate
            </span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-800/80 bg-slate-950 text-[10px] font-bold uppercase text-slate-400">
                  <th className="py-2 pl-3 pr-1">Pos</th>
                  <th className="py-2 px-2">Club / Barrio Rionegro</th>
                  <th className="py-2 px-1.5 text-center">PJ</th>
                  <th className="py-2 px-1.5 text-center hidden sm:table-cell">PG</th>
                  <th className="py-2 px-1.5 text-center hidden sm:table-cell">PE</th>
                  <th className="py-2 px-1.5 text-center hidden sm:table-cell">PP</th>
                  <th className="py-2 px-1.5 text-center">GF:GC</th>
                  <th className="py-2 px-1.5 text-center">DG</th>
                  <th className="py-2 px-2 text-center text-[#EFC526]">PTS</th>
                  <th className="py-2 pl-1.5 pr-3 text-right">Fair Play</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/60">
                {tablaPosiciones.map((row) => (
                  <tr
                    key={row.equipoId}
                    className={`transition-colors ${
                      row.enVivoAhora
                        ? 'bg-emerald-500/10 hover:bg-emerald-500/15'
                        : 'hover:bg-slate-900/60'
                    }`}
                  >
                    <td className="py-2 pl-3 pr-1 font-mono font-black">
                      <div className="flex items-center gap-1">
                        <span
                          className={`inline-flex h-5 w-5 items-center justify-center rounded-md text-[11px] ${
                            row.pos === 1
                              ? 'bg-[#EFC526] text-slate-950 font-black'
                              : row.pos <= 4
                              ? 'bg-slate-800 text-white'
                              : 'text-slate-400'
                          }`}
                        >
                          {row.pos}
                        </span>
                        {row.cambioPos === 'UP' && (
                          <ArrowUpRight className="h-3.5 w-3.5 text-emerald-400" />
                        )}
                        {row.cambioPos === 'DOWN' && (
                          <ArrowDownRight className="h-3.5 w-3.5 text-rose-400" />
                        )}
                        {row.cambioPos === 'SAME' && (
                          <Minus className="h-3 w-3 text-slate-600" />
                        )}
                      </div>
                    </td>

                    <td className="py-2 px-2">
                      <div className="flex items-center gap-1.5">
                        <span className="font-bold text-white">{row.equipo}</span>
                        {row.enVivoAhora && (
                          <span className="rounded bg-emerald-500/20 border border-emerald-500/40 px-1.5 py-0.2 text-[9px] font-black text-emerald-300">
                            EN VIVO
                          </span>
                        )}
                      </div>
                      <span className="block text-[10px] text-slate-400">{row.barrio}</span>
                    </td>

                    <td className="py-2 px-1.5 text-center font-mono text-slate-300">{row.pj}</td>
                    <td className="py-2 px-1.5 text-center font-mono text-slate-400 hidden sm:table-cell">
                      {row.pg}
                    </td>
                    <td className="py-2 px-1.5 text-center font-mono text-slate-400 hidden sm:table-cell">
                      {row.pe}
                    </td>
                    <td className="py-2 px-1.5 text-center font-mono text-slate-400 hidden sm:table-cell">
                      {row.pp}
                    </td>
                    <td className="py-2 px-1.5 text-center font-mono text-slate-300">
                      {row.gf}:{row.gc}
                    </td>
                    <td
                      className={`py-2 px-1.5 text-center font-mono font-bold ${
                        row.dg > 0
                          ? 'text-emerald-400'
                          : row.dg < 0
                          ? 'text-rose-400'
                          : 'text-slate-400'
                      }`}
                    >
                      {row.dg > 0 ? `+${row.dg}` : row.dg}
                    </td>
                    <td className="py-2 px-2 text-center font-mono text-sm font-black text-[#EFC526]">
                      {row.pts}
                    </td>
                    <td className="py-2 pl-1.5 pr-3 text-right">
                      <span
                        className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 font-mono text-xs font-bold ${
                          row.puntosFairPlay >= 96
                            ? 'bg-emerald-500/15 text-emerald-300'
                            : row.puntosFairPlay >= 90
                            ? 'bg-amber-500/15 text-amber-300'
                            : 'bg-rose-500/20 text-rose-300'
                        }`}
                      >
                        <ShieldCheck className="h-3 w-3" />
                        {row.puntosFairPlay}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* Bottom 2-Column Grid: Goleadores + Ranking Juego Limpio / Feed */}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {/* Tabla de Goleadores */}
          <div className="rounded-xl border border-slate-800 bg-slate-950/90 p-3">
            <div className="mb-2 flex items-center justify-between">
              <h4 className="flex items-center gap-1.5 text-xs font-black uppercase tracking-wider text-white">
                <Flame className="h-4 w-4 text-orange-400" />
                Bota de Oro (Goleadores)
              </h4>
              <span className="text-[10px] text-slate-400">Tiempo Real</span>
            </div>

            <div className="space-y-1.5">
              {tablaGoleadores.slice(0, compact ? 4 : 5).map((g) => (
                <div
                  key={`${g.equipo}-${g.dorsal}`}
                  className={`flex items-center justify-between rounded-lg border px-2.5 py-1.5 text-xs ${
                    g.pos === 1
                      ? 'border-[#EFC526]/40 bg-[#EFC526]/10'
                      : 'border-slate-800/80 bg-slate-900/60'
                  }`}
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <span
                      className={`flex h-5 w-5 shrink-0 items-center justify-center rounded text-[10px] font-black ${
                        g.pos === 1
                          ? 'bg-[#EFC526] text-slate-950'
                          : 'bg-slate-800 text-slate-300'
                      }`}
                    >
                      {g.pos}
                    </span>
                    <div className="truncate">
                      <p className="truncate font-bold text-white">
                        {g.jugador}{' '}
                        <span className="font-mono text-[10px] text-slate-400">#{g.dorsal}</span>
                      </p>
                      <p className="truncate text-[10px] text-slate-400">{g.equipo}</p>
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    {g.golesHoy > 0 && (
                      <span className="rounded bg-emerald-500/20 px-1.5 py-0.5 text-[9px] font-bold text-emerald-300">
                        +{g.golesHoy} hoy
                      </span>
                    )}
                    <span className="font-mono text-sm font-black text-white">
                      {g.goles} <span className="text-[10px] font-normal text-slate-400">goles</span>
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Ranking de Juego Limpio (Paz Deportiva) */}
          <div className="rounded-xl border border-slate-800 bg-slate-950/90 p-3">
            <div className="mb-2 flex items-center justify-between">
              <h4 className="flex items-center gap-1.5 text-xs font-black uppercase tracking-wider text-emerald-400">
                <Award className="h-4 w-4 text-emerald-400" />
                Ranking Juego Limpio (Fair Play)
              </h4>
              <span className="text-[10px] text-slate-400">TA: -2 • TR: -5</span>
            </div>

            <div className="space-y-1.5">
              {rankingFairPlay.slice(0, compact ? 4 : 5).map((fp, idx) => (
                <div
                  key={fp.equipoId}
                  className="flex items-center justify-between rounded-lg border border-slate-800/80 bg-slate-900/60 px-2.5 py-1.5 text-xs"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="font-mono text-[11px] font-bold text-emerald-400">
                      #{idx + 1}
                    </span>
                    <span className="truncate font-semibold text-white">{fp.equipo}</span>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    {(fp.amarillasPartido > 0 || fp.rojasPartido > 0) && (
                      <span className="text-[10px] text-amber-300 font-mono">
                        {fp.amarillasPartido > 0 ? `${fp.amarillasPartido}🟨` : ''}
                        {fp.rojasPartido > 0 ? ` ${fp.rojasPartido}🟥` : ''}
                      </span>
                    )}
                    <span className="rounded bg-emerald-500/20 px-2 py-0.5 font-mono text-xs font-black text-emerald-300">
                      {fp.puntosFairPlay} pts
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Live Match Feed Minuto a Minuto */}
        <div className="rounded-xl border border-slate-800 bg-slate-950/90 p-3">
          <div className="mb-2 flex items-center justify-between text-xs">
            <span className="flex items-center gap-1.5 font-bold uppercase tracking-wider text-slate-300">
              <Activity className="h-3.5 w-3.5 text-[#EFC526]" />
              Minuto a Minuto en Vivo (Sincronizado desde Cancha)
            </span>
            <span className="text-[10px] font-mono text-slate-400">
              {publicMatch.eventosRecientes.length} eventos
            </span>
          </div>

          <div className="space-y-1.5 max-h-32 overflow-y-auto">
            {publicMatch.eventosRecientes.map((ev) => (
              <div
                key={ev.id}
                className="flex items-center justify-between gap-2 rounded-lg border border-slate-800/80 bg-slate-900/50 px-2.5 py-1.5 text-xs"
              >
                <div className="flex items-center gap-2 min-w-0">
                  <span className="font-mono font-black text-[#EFC526]">{ev.minuto}'</span>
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
                  <span className="truncate font-bold text-white">{ev.jugador}</span>
                  <span className="truncate text-[11px] text-slate-400">
                    — {ev.equipo}
                  </span>
                </div>
                <span className="hidden sm:inline font-mono text-[10px] text-slate-500">
                  {ev.detalle}
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};
