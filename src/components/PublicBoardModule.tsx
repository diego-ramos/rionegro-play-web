import React, { useEffect, useRef, useState } from 'react';
import {
  Award,
  Calendar,
  CheckCircle2,
  Flame,
  MapPin,
  MessageCircle,
  Navigation,
  Radio,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Trophy,
  Zap,
} from 'lucide-react';
import { useTournament } from '../context/TournamentContext';
import { BackendMatch, BackendPublicMatchSummary } from '../types/rionegroPlay';
import { whatsappPresetLinks } from '../utils/whatsappLinks';

interface EventVisualStyle {
  bannerClass: string;
  borderClass: string;
  cardHighlightClass: string;
  labelClass: string;
}

function getEventVisualStyle(tipo: string): EventVisualStyle {
  switch (tipo.trim().toUpperCase()) {
    case 'GOL':
      return {
        bannerClass: 'bg-emerald-500 text-slate-950',
        borderClass: 'border-emerald-400 shadow-emerald-500/20',
        cardHighlightClass: 'match-event-popup match-popup-gol',
        labelClass: 'text-emerald-400',
      };
    case 'AMARILLA':
      return {
        bannerClass: 'bg-amber-400 text-slate-950',
        borderClass: 'border-amber-400 shadow-amber-400/25',
        cardHighlightClass: 'match-event-popup match-popup-amarilla',
        labelClass: 'text-amber-400',
      };
    case 'ROJA':
      return {
        bannerClass: 'imer-solid-dark bg-rose-600 text-white',
        borderClass: 'border-rose-500 shadow-rose-500/25',
        cardHighlightClass: 'match-event-popup match-popup-roja',
        labelClass: 'text-rose-400',
      };
    case 'INICIO_TIEMPO':
      return {
        bannerClass: 'imer-solid-dark bg-sky-600 text-white',
        borderClass: 'border-sky-400 shadow-sky-500/20',
        cardHighlightClass: 'match-event-popup match-popup-sky',
        labelClass: 'text-sky-400',
      };
    case 'ENTRETIEMPO':
      return {
        bannerClass: 'imer-solid-dark bg-indigo-600 text-white',
        borderClass: 'border-indigo-400 shadow-indigo-500/20',
        cardHighlightClass: 'match-event-popup match-popup-indigo',
        labelClass: 'text-sky-400',
      };
    case 'FIN_PARTIDO':
      return {
        bannerClass: 'imer-solid-dark bg-[#16325C] text-white',
        borderClass: 'border-[#16325C] shadow-blue-900/25',
        cardHighlightClass: 'match-event-popup match-popup-navy',
        labelClass: 'text-sky-400',
      };
    case 'REPORTE_FAIR_PLAY':
      return {
        bannerClass: 'imer-solid-dark bg-teal-600 text-white',
        borderClass: 'border-teal-400 shadow-teal-500/20',
        cardHighlightClass: 'match-event-popup match-popup-teal',
        labelClass: 'text-emerald-400',
      };
    default:
      return {
        bannerClass: 'imer-solid-dark bg-sky-600 text-white',
        borderClass: 'border-sky-400 shadow-sky-500/20',
        cardHighlightClass: 'match-event-popup match-popup-sky',
        labelClass: 'text-sky-400',
      };
  }
}

interface ClockAnchor {
  sig: string;
  baseTotalSeconds: number;
  anchorMs: number;
}

function buildMatchClockSig(match: BackendPublicMatchSummary): string {
  const lastEv =
    match.eventosRecientes.length > 0
      ? match.eventosRecientes[match.eventosRecientes.length - 1]
      : null;
  return `${match.estado}|${match.minutoActual}|${match.eventosRecientes.length}|${
    lastEv ? `${lastEv.minuto}:${lastEv.segundo}` : ''
  }`;
}

function computeClockAnchor(
  match: BackendPublicMatchSummary,
  backendMatch: BackendMatch | undefined,
  boardUpdatedISO: string
): ClockAnchor {
  const sig = buildMatchClockSig(match);
  const lastEv =
    match.eventosRecientes.length > 0
      ? match.eventosRecientes[match.eventosRecientes.length - 1]
      : null;

  const parsedBoardMs = Date.parse(boardUpdatedISO);
  const safeBoardMs = Number.isFinite(parsedBoardMs) ? parsedBoardMs : Date.now();

  if (
    backendMatch &&
    backendMatch.eventos.length >= match.eventosRecientes.length &&
    backendMatch.minutoActual >= match.minutoActual
  ) {
    const baseTotalSeconds = backendMatch.minutoActual * 60 + backendMatch.segundoActual;
    const lastBackendEv =
      backendMatch.eventos.length > 0
        ? backendMatch.eventos[backendMatch.eventos.length - 1]
        : null;
    const evTs =
      lastBackendEv?.serverTimestampISO || lastBackendEv?.clientTimestampISO || '';
    const parsedEvMs = evTs ? Date.parse(evTs) : NaN;
    return {
      sig,
      baseTotalSeconds,
      anchorMs: Number.isFinite(parsedEvMs) ? parsedEvMs : safeBoardMs,
    };
  }

  const lastEvSecond =
    lastEv && lastEv.minuto === match.minutoActual ? lastEv.segundo : 0;
  return {
    sig,
    baseTotalSeconds: match.minutoActual * 60 + lastEvSecond,
    anchorMs: safeBoardMs,
  };
}

export const PublicBoardModule: React.FC = () => {
  const {
    publicBoard,
    selectedCategoria,
    setSelectedCategoria,
    availableCategories,
    teams,
    matches,
    themeMode,
    firestoreLive,
    backendConnected,
    lastSyncLatencyMs,
    lastFlash,
    openWhatsAppModal,
  } = useTournament();

  const [flashClass, setFlashClass] = useState('');
  const [highlightedMatch, setHighlightedMatch] = useState<{
    matchId: string;
    className: string;
  } | null>(null);

  const visibleFlash =
    lastFlash &&
    (!lastFlash.categoriaId ||
      lastFlash.categoriaId.toLowerCase() === selectedCategoria.toLowerCase())
      ? lastFlash
      : null;

  useEffect(() => {
    if (!visibleFlash) {
      setFlashClass('');
      setHighlightedMatch(null);
      return;
    }
    const style = getEventVisualStyle(visibleFlash.tipo);
    setFlashClass(style.borderClass);
    setHighlightedMatch(
      visibleFlash.matchId
        ? { matchId: visibleFlash.matchId, className: style.cardHighlightClass }
        : null
    );
    const timer = setTimeout(() => {
      setFlashClass('');
      setHighlightedMatch(null);
    }, 2400);
    return () => clearTimeout(timer);
  }, [visibleFlash, selectedCategoria]);

  const liveMatches = publicBoard.partidosEnVivo;
  const fallbackMatch = liveMatches.length === 0 ? publicBoard.programacion[0] || null : null;
  const hasRunningLiveMatch = liveMatches.some((m) => m.estado === 'EN_JUEGO');

  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const clockAnchorsRef = useRef<Map<string, ClockAnchor>>(new Map());

  useEffect(() => {
    const activeIds = new Set<string>();
    for (const m of publicBoard.partidosEnVivo) {
      if (m.estado !== 'EN_JUEGO') continue;
      activeIds.add(m.matchId);
      const sig = buildMatchClockSig(m);
      const existing = clockAnchorsRef.current.get(m.matchId);
      if (!existing || existing.sig !== sig) {
        const backendMatch = matches.find((bm) => bm.id === m.matchId);
        clockAnchorsRef.current.set(
          m.matchId,
          computeClockAnchor(m, backendMatch, publicBoard.ultimaActualizacionISO)
        );
      }
    }
    for (const key of clockAnchorsRef.current.keys()) {
      if (!activeIds.has(key)) {
        clockAnchorsRef.current.delete(key);
      }
    }
  }, [publicBoard.partidosEnVivo, publicBoard.ultimaActualizacionISO, matches]);

  useEffect(() => {
    if (!hasRunningLiveMatch) return;
    setNowMs(Date.now());
    const interval = setInterval(() => {
      setNowMs(Date.now());
    }, 1000);
    return () => clearInterval(interval);
  }, [hasRunningLiveMatch]);

  const getMapsLink = (url: string | null, lat: number | null, lng: number | null) => {
    if (url) return url;
    if (lat != null && lng != null) {
      return `https://www.google.com/maps/search/?api=1&query=${lat},${lng}`;
    }
    return null;
  };

  const renderMatchCard = (match: BackendPublicMatchSummary) => {
    const mapsUrl = getMapsLink(match.venueMapsUrl, match.venueLat, match.venueLng);
    const isLive = match.estado === 'EN_JUEGO' || match.estado === 'ENTRETIEMPO';
    const lastEvent =
      match.eventosRecientes.length > 0
        ? match.eventosRecientes[match.eventosRecientes.length - 1]
        : null;

    const isHighlighted = highlightedMatch?.matchId === match.matchId;

    let displayMin = match.minutoActual;
    let displaySec = 0;
    if (match.estado === 'EN_JUEGO') {
      const sig = buildMatchClockSig(match);
      const existing = clockAnchorsRef.current.get(match.matchId);
      const anchor =
        existing && existing.sig === sig
          ? existing
          : computeClockAnchor(
              match,
              matches.find((bm) => bm.id === match.matchId),
              publicBoard.ultimaActualizacionISO
            );
      const elapsedSec = Math.max(0, Math.floor((nowMs - anchor.anchorMs) / 1000));
      const totalSec = anchor.baseTotalSeconds + elapsedSec;
      displayMin = Math.floor(totalSec / 60);
      displaySec = totalSec % 60;
    }

    return (
      <div
        key={match.matchId}
        className={`rounded-2xl border bg-gradient-to-b from-slate-950 to-slate-900 p-4 space-y-3 transition-all duration-300 ${
          isHighlighted ? highlightedMatch.className : 'border-slate-800'
        }`}
      >
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 font-bold text-emerald-400">
              <Radio className={`h-3.5 w-3.5 ${isLive ? 'animate-pulse' : ''}`} />
              {match.estado === 'FINALIZADO'
                ? 'PARTIDO FINALIZADO'
                : match.estado === 'ENTRETIEMPO'
                ? `ENTRETIEMPO • MIN ${match.minutoActual}'`
                : match.estado === 'PROGRAMADO'
                ? `PROGRAMADO • ${match.fechaTorneo}`
                : `EN JUEGO • MINUTO ${displayMin}'`}
            </span>
            {match.estado === 'EN_JUEGO' && (
              <span className="rounded bg-emerald-500/15 px-1.5 py-0.5 font-mono text-[11px] font-black tabular-nums text-emerald-300">
                {String(displayMin).padStart(2, '0')}:{String(displaySec).padStart(2, '0')}
              </span>
            )}
            {match.estado !== 'PROGRAMADO' && match.fechaTorneo && (
              <span className="rounded bg-slate-800 px-2 py-0.5 text-[10px] font-bold text-slate-300">
                {match.fechaTorneo}
              </span>
            )}
          </div>
          <div className="flex items-center gap-2">
            <span className="inline-flex items-center gap-1 text-[11px] text-slate-300">
              <MapPin className="h-3.5 w-3.5 text-[#EFC526]" />
              {match.venueNombre}
            </span>
            {mapsUrl && (
              <a
                href={mapsUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 rounded-lg border border-sky-500/40 bg-sky-500/15 hover:bg-sky-500/25 px-2.5 py-1 text-[11px] font-bold text-sky-300"
              >
                <Navigation className="h-3 w-3" />
                Cómo llegar (GPS)
              </a>
            )}
          </div>
        </div>

        <div className="grid grid-cols-11 items-center gap-2 text-center py-1">
          <div className="col-span-4 text-left">
            <h3 className="text-sm sm:text-base font-black text-white">
              {match.localTeamNombre}
            </h3>
            <div className="mt-1 flex gap-1.5 text-[10px]">
              <span className="rounded bg-amber-400/20 px-1.5 py-0.5 font-bold text-amber-300">
                🟨 {match.amarillasLocal}
              </span>
              <span className="rounded bg-rose-500/20 px-1.5 py-0.5 font-bold text-rose-300">
                🟥 {match.rojasLocal}
              </span>
            </div>
          </div>

          <div className="col-span-3 flex items-center justify-center gap-2">
            <span className="flex h-12 w-11 items-center justify-center rounded-xl border border-emerald-500/40 bg-slate-950 font-mono text-2xl font-black text-emerald-400">
              {match.golesLocal}
            </span>
            <span className="text-xs font-black text-slate-500">VS</span>
            <span className="flex h-12 w-11 items-center justify-center rounded-xl border border-sky-500/40 bg-slate-950 font-mono text-2xl font-black text-sky-400">
              {match.golesVisitante}
            </span>
          </div>

          <div className="col-span-4 text-right">
            <h3 className="text-sm sm:text-base font-black text-white">
              {match.visitorTeamNombre}
            </h3>
            <div className="mt-1 flex justify-end gap-1.5 text-[10px]">
              <span className="rounded bg-amber-400/20 px-1.5 py-0.5 font-bold text-amber-300">
                🟨 {match.amarillasVisitante}
              </span>
              <span className="rounded bg-rose-500/20 px-1.5 py-0.5 font-bold text-rose-300">
                🟥 {match.rojasVisitante}
              </span>
            </div>
          </div>
        </div>

        {isLive && lastEvent && (
          <div className="flex items-center justify-between gap-2 rounded-xl border border-slate-800 bg-slate-900/70 px-3 py-1.5 text-[11px] text-slate-300">
            <span className="truncate">
              <strong className={getEventVisualStyle(lastEvent.tipo).labelClass}>
                {lastEvent.minuto}&apos; {lastEvent.tipo}
              </strong>
              {' · '}
              {lastEvent.jugador} ({lastEvent.equipo})
            </span>
            <span className="shrink-0 font-mono text-[10px] text-slate-400">
              {match.eventosRecientes.length} ev.
            </span>
          </div>
        )}

        {match.actaFirmada && (
          <div className="flex items-center gap-2 rounded-xl border border-emerald-500/40 bg-emerald-950/40 px-3 py-1.5 text-[11px] font-bold text-emerald-200">
            <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" />
            Acta Arbitral y Veeduría Firmada Digitalmente
          </div>
        )}
      </div>
    );
  };

  return (
    <div
      className={`rounded-2xl border bg-slate-900/95 shadow-2xl overflow-hidden transition-all duration-300 ${
        flashClass || 'border-slate-800'
      }`}
    >
      {/* Top Broadcast Bar */}
      <div className="imer-solid-dark bg-gradient-to-r from-[#C20E1A] via-[#9e0b15] to-slate-950 px-4 py-3 text-white flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <span className="relative flex h-3 w-3">
            <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-75" />
            <span className="relative inline-flex h-3 w-3 rounded-full bg-emerald-400" />
          </span>
          <div>
            <h2 className="text-xs font-black uppercase tracking-wider text-white flex items-center gap-1.5">
              <span>TABLERO PÚBLICO EN TIEMPO REAL</span>
              <span className="rounded bg-[#EFC526] px-1.5 py-0.5 text-[10px] font-black text-slate-950">
                {publicBoard.categoriaId}
              </span>
            </h2>
            <p className="text-[11px] text-rose-100/90">
              {firestoreLive
                ? 'Firestore onSnapshot En Vivo (< 500ms)'
                : backendConnected
                ? 'Sincronización en Vivo vía rionegro-play-api (auto cada 2s)'
                : 'Modo Vista Previa Local (sin conexión al backend)'}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1 rounded-lg bg-black/35 border border-emerald-400/40 px-2.5 py-1 font-mono text-[11px] font-bold text-emerald-300">
            <Zap className="h-3 w-3 text-[#EFC526]" />
            {lastSyncLatencyMs}ms
          </span>
          <button
            type="button"
            onClick={() =>
              openWhatsAppModal({
                titulo: 'Consultar Torneo por WhatsApp (Ventana 24h)',
                subtitulo:
                  'Envía un comando desde tu WhatsApp para recibir tabla, ubicación GPS de la cancha, sanciones o tu carné QR al instante.',
                comandoSugerido: 'TABLA',
                enlaceUrl: whatsappPresetLinks.tabla(),
              })
            }
            className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 px-3 py-1.5 text-[11px] font-black text-white cursor-pointer"
          >
            <MessageCircle className="h-3.5 w-3.5" />
            Consultar por WhatsApp (24h Gratis)
          </button>
        </div>
      </div>

      {/* Category Selector */}
      <div className="border-b border-slate-800 bg-slate-950/80 px-4 py-2.5 flex flex-wrap items-center justify-between gap-2">
        <span className="text-[11px] font-black uppercase tracking-wider text-slate-400">
          Categorías del Torneo
        </span>
        <div className="flex flex-wrap items-center gap-1.5">
          {availableCategories.map((cat) => {
            const active = cat.toLowerCase() === selectedCategoria.toLowerCase();
            const hasActivity =
              teams.some((t) => t.categoriaId.toLowerCase() === cat.toLowerCase()) ||
              matches.some((m) => m.categoriaId.toLowerCase() === cat.toLowerCase());
            return (
              <button
                key={cat}
                type="button"
                onClick={() => setSelectedCategoria(cat)}
                className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-extrabold transition cursor-pointer ${
                  active
                    ? themeMode === 'imer-institucional'
                      ? 'imer-solid-dark bg-[#16325C] text-white'
                      : 'bg-[#EFC526] text-slate-950'
                    : 'border border-slate-800 bg-slate-900 text-slate-300 hover:border-sky-400'
                }`}
              >
                <span>{cat}</span>
                {hasActivity && (
                  <span
                    className={`inline-flex h-2 w-2 rounded-full ${
                      active ? 'bg-emerald-400' : 'bg-emerald-500'
                    }`}
                    title="Categoría con equipos o partidos registrados"
                  />
                )}
              </button>
            );
          })}
        </div>
      </div>

      {visibleFlash && (
        <div
          className={`${
            getEventVisualStyle(visibleFlash.tipo).bannerClass
          } px-4 py-2 flex items-center justify-between text-xs font-black transition-colors duration-200`}
        >
          <span className="flex items-center gap-2">
            <Sparkles className="h-4 w-4 shrink-0" />
            {visibleFlash.titulo} — {visibleFlash.subtitulo}
          </span>
          <span className="font-mono text-[10px]">{lastSyncLatencyMs}ms</span>
        </div>
      )}

      <div className="p-4 space-y-5">
        {/* Live / Upcoming Matches + GPS */}
        {liveMatches.length > 1 ? (
          <div className="space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="inline-flex items-center gap-2 text-xs font-black uppercase tracking-wider text-emerald-400">
                <span className="h-2 w-2 rounded-full bg-emerald-400 animate-pulse" />
                Partidos en Vivo Simultáneos ({liveMatches.length})
              </span>
              <span className="text-[11px] text-slate-400">
                Marcadores y tarjetas sincronizados en tiempo real
              </span>
            </div>
            <div className="grid grid-cols-1 gap-3.5 xl:grid-cols-2">
              {liveMatches.map(renderMatchCard)}
            </div>
          </div>
        ) : liveMatches.length === 1 ? (
          renderMatchCard(liveMatches[0])
        ) : fallbackMatch ? (
          renderMatchCard(fallbackMatch)
        ) : (
          <div className="rounded-xl border border-slate-800 bg-slate-950 p-6 text-center text-xs text-slate-400">
            No hay partidos programados todavía en esta categoría.
          </div>
        )}

        {/* Standings Table */}
        <div className="rounded-xl border border-slate-800 bg-slate-950/90 overflow-hidden">
          <div className="flex items-center justify-between border-b border-slate-800 bg-slate-900/80 px-3.5 py-2.5">
            <h3 className="flex items-center gap-2 text-xs font-black uppercase tracking-wider text-white">
              <Trophy className="h-4 w-4 text-[#EFC526]" />
              Tabla de Posiciones
            </h3>
            <span className="text-[10px] font-semibold text-slate-400">
              +3 Victoria • +1 Empate • Fair Play
            </span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-800 bg-slate-950 text-[10px] font-bold uppercase text-slate-400">
                  <th className="py-2 pl-3 pr-1">Pos</th>
                  <th className="py-2 px-2">Club</th>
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
                {publicBoard.tablaPosiciones.length === 0 ? (
                  <tr>
                    <td colSpan={10} className="py-6 px-4 text-center text-xs text-slate-400">
                      Aún no hay equipos ni partidos registrados en esta categoría ({publicBoard.categoriaId}).
                    </td>
                  </tr>
                ) : (
                  publicBoard.tablaPosiciones.map((row) => (
                    <tr
                      key={row.equipoId}
                      className={row.enVivoAhora ? 'bg-emerald-500/10' : 'hover:bg-slate-900/60'}
                    >
                      <td className="py-2 pl-3 pr-1 font-mono font-black">
                        <span
                          className={`inline-flex h-5 w-5 items-center justify-center rounded text-[11px] ${
                            row.pos === 1
                              ? 'bg-[#EFC526] text-slate-950'
                              : 'bg-slate-800 text-slate-200'
                          }`}
                        >
                          {row.pos}
                        </span>
                      </td>
                      <td className="py-2 px-2">
                        <span className="font-bold text-white block">{row.equipo}</span>
                        <span className="text-[10px] text-slate-400">{row.barrio}</span>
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
                      <td className="py-2 px-1.5 text-center font-mono font-bold text-slate-200">
                        {row.dg > 0 ? `+${row.dg}` : row.dg}
                      </td>
                      <td className="py-2 px-2 text-center font-mono text-sm font-black text-[#EFC526]">
                        {row.pts}
                      </td>
                      <td className="py-2 pl-1.5 pr-3 text-right">
                        <span className="inline-flex items-center gap-1 rounded bg-emerald-500/15 px-2 py-0.5 font-mono text-xs font-bold text-emerald-300">
                          <ShieldCheck className="h-3 w-3" />
                          {row.puntosFairPlay}
                        </span>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* Scorers, Fair Play & Sanctions */}
        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          <div className="rounded-xl border border-slate-800 bg-slate-950 p-3.5 space-y-2">
            <h3 className="flex items-center gap-1.5 text-xs font-black uppercase text-white">
              <Flame className="h-4 w-4 text-orange-400" />
              Goleadores
            </h3>
            {publicBoard.tablaGoleadores.length === 0 ? (
              <p className="text-xs text-slate-400">Sin goles registrados aún.</p>
            ) : (
              publicBoard.tablaGoleadores.slice(0, 5).map((g) => (
                <div
                  key={`${g.jugadorId}-${g.dorsal}`}
                  className="flex items-center justify-between rounded-lg border border-slate-800 bg-slate-900/70 px-2.5 py-1.5 text-xs"
                >
                  <div className="min-w-0">
                    <p className="truncate font-bold text-white">
                      {g.pos}. {g.jugador}
                    </p>
                    <p className="truncate text-[10px] text-slate-400">{g.equipo}</p>
                  </div>
                  <span className="font-mono font-black text-[#EFC526]">{g.goles}</span>
                </div>
              ))
            )}
          </div>

          <div className="rounded-xl border border-slate-800 bg-slate-950 p-3.5 space-y-2">
            <h3 className="flex items-center gap-1.5 text-xs font-black uppercase text-white">
              <Award className="h-4 w-4 text-emerald-400" />
              Juego Limpio (Fair Play)
            </h3>
            {publicBoard.rankingFairPlay.length === 0 ? (
              <p className="text-xs text-slate-400">Sin registros de Fair Play aún.</p>
            ) : (
              publicBoard.rankingFairPlay.slice(0, 5).map((f, idx) => (
                <div
                  key={f.equipoId}
                  className="flex items-center justify-between rounded-lg border border-slate-800 bg-slate-900/70 px-2.5 py-1.5 text-xs"
                >
                  <span className="truncate font-bold text-white">
                    {idx + 1}. {f.equipo}
                  </span>
                  <span className="font-mono font-black text-emerald-400">{f.puntosFairPlay}</span>
                </div>
              ))
            )}
          </div>

          <div className="rounded-xl border border-slate-800 bg-slate-950 p-3.5 space-y-2">
            <h3 className="flex items-center gap-1.5 text-xs font-black uppercase text-white">
              <ShieldAlert className="h-4 w-4 text-rose-400" />
              Sanciones Vigentes
            </h3>
            {publicBoard.sancionesVigentes.length === 0 ? (
              <p className="text-xs text-emerald-300">Sin jugadores sancionados.</p>
            ) : (
              publicBoard.sancionesVigentes.map((s) => (
                <div
                  key={s.carnetId}
                  className="rounded-lg border border-rose-500/30 bg-rose-950/30 px-2.5 py-1.5 text-xs"
                >
                  <p className="font-bold text-rose-200">
                    {s.jugador} (#{s.dorsal} · {s.equipo})
                  </p>
                  <p className="text-[10px] text-rose-300/80">{s.motivoEstado}</p>
                </div>
              ))
            )}
          </div>
        </div>

        {/* Schedule + GPS */}
        {publicBoard.programacion.length > 0 && (
          <div className="rounded-xl border border-slate-800 bg-slate-950 p-3.5 space-y-2.5">
            <h3 className="flex items-center gap-2 text-xs font-black uppercase text-white">
              <Calendar className="h-4 w-4 text-sky-400" />
              Programación del Piloto y Ubicación GPS
            </h3>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {publicBoard.programacion.map((m) => {
                const maps = getMapsLink(m.venueMapsUrl, m.venueLat, m.venueLng);
                const isLive = m.estado === 'EN_JUEGO' || m.estado === 'ENTRETIEMPO';
                const isHighlighted = highlightedMatch?.matchId === m.matchId;
                return (
                  <div
                    key={m.matchId}
                    className={`rounded-xl border p-3 text-xs flex items-center justify-between gap-2 transition-all duration-300 ${
                      isHighlighted
                        ? `${highlightedMatch.className} ${
                            isLive ? 'bg-emerald-950/30' : 'bg-slate-900/70'
                          }`
                        : isLive
                        ? 'border-emerald-500/40 bg-emerald-950/30'
                        : 'border-slate-800 bg-slate-900/70'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <p className="font-bold text-white">
                          {m.localTeamNombre} vs {m.visitorTeamNombre}
                        </p>
                        {m.estado !== 'PROGRAMADO' && (
                          <span className="rounded bg-slate-800 px-1.5 py-0.5 font-mono text-[10px] font-black text-emerald-400">
                            {m.golesLocal} - {m.golesVisitante}
                          </span>
                        )}
                        {isLive && (
                          <span className="rounded bg-emerald-500/20 px-1.5 py-0.5 text-[10px] font-black text-emerald-300">
                            EN VIVO
                          </span>
                        )}
                      </div>
                      <p className="text-[11px] text-slate-400">
                        {m.fechaTorneo} · {m.venueNombre} · {m.estado}
                      </p>
                    </div>
                    {maps && (
                      <a
                        href={maps}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="shrink-0 inline-flex items-center gap-1 rounded-lg border border-sky-500/40 bg-sky-500/15 px-2.5 py-1.5 text-[11px] font-bold text-sky-300"
                      >
                        <Navigation className="h-3 w-3" />
                        GPS
                      </a>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
