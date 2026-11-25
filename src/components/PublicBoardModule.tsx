import React, { useEffect, useState } from 'react';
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
import { whatsappPresetLinks } from '../utils/whatsappLinks';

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

  useEffect(() => {
    if (!lastFlash) return;
    setFlashClass('border-emerald-400 shadow-emerald-500/20');
    const timer = setTimeout(() => setFlashClass(''), 1600);
    return () => clearTimeout(timer);
  }, [lastFlash]);

  const featuredMatch =
    publicBoard.partidosEnVivo[0] || publicBoard.programacion[0] || null;

  const getMapsLink = (url: string | null, lat: number | null, lng: number | null) => {
    if (url) return url;
    if (lat != null && lng != null) {
      return `https://www.google.com/maps/search/?api=1&query=${lat},${lng}`;
    }
    return null;
  };

  const featuredMapsUrl = featuredMatch
    ? getMapsLink(featuredMatch.venueMapsUrl, featuredMatch.venueLat, featuredMatch.venueLng)
    : null;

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
                ? 'Conectado a rionegro-play-api'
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

      {lastFlash && (
        <div className="bg-emerald-500 text-slate-950 px-4 py-2 flex items-center justify-between text-xs font-black">
          <span className="flex items-center gap-2">
            <Sparkles className="h-4 w-4" />
            {lastFlash.titulo} — {lastFlash.subtitulo}
          </span>
          <span className="font-mono text-[10px]">{lastSyncLatencyMs}ms</span>
        </div>
      )}

      <div className="p-4 space-y-5">
        {/* Featured Live / Upcoming Match + GPS Button */}
        {featuredMatch ? (
          <div className="rounded-2xl border border-slate-800 bg-gradient-to-b from-slate-950 to-slate-900 p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="inline-flex items-center gap-1.5 font-bold text-emerald-400">
                <Radio className="h-3.5 w-3.5 animate-pulse" />
                {featuredMatch.estado === 'FINALIZADO'
                  ? 'PARTIDO FINALIZADO'
                  : featuredMatch.estado === 'PROGRAMADO'
                  ? `PROGRAMADO • ${featuredMatch.fechaTorneo}`
                  : `EN JUEGO • MINUTO ${featuredMatch.minutoActual}'`}
              </span>
              <div className="flex items-center gap-2">
                <span className="inline-flex items-center gap-1 text-[11px] text-slate-300">
                  <MapPin className="h-3.5 w-3.5 text-[#EFC526]" />
                  {featuredMatch.venueNombre}
                </span>
                {featuredMapsUrl && (
                  <a
                    href={featuredMapsUrl}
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
                  {featuredMatch.localTeamNombre}
                </h3>
                <div className="mt-1 flex gap-1.5 text-[10px]">
                  <span className="rounded bg-amber-400/20 px-1.5 py-0.5 font-bold text-amber-300">
                    🟨 {featuredMatch.amarillasLocal}
                  </span>
                  <span className="rounded bg-rose-500/20 px-1.5 py-0.5 font-bold text-rose-300">
                    🟥 {featuredMatch.rojasLocal}
                  </span>
                </div>
              </div>

              <div className="col-span-3 flex items-center justify-center gap-2">
                <span className="flex h-12 w-11 items-center justify-center rounded-xl border border-emerald-500/40 bg-slate-950 font-mono text-2xl font-black text-emerald-400">
                  {featuredMatch.golesLocal}
                </span>
                <span className="text-xs font-black text-slate-500">VS</span>
                <span className="flex h-12 w-11 items-center justify-center rounded-xl border border-sky-500/40 bg-slate-950 font-mono text-2xl font-black text-sky-400">
                  {featuredMatch.golesVisitante}
                </span>
              </div>

              <div className="col-span-4 text-right">
                <h3 className="text-sm sm:text-base font-black text-white">
                  {featuredMatch.visitorTeamNombre}
                </h3>
                <div className="mt-1 flex justify-end gap-1.5 text-[10px]">
                  <span className="rounded bg-amber-400/20 px-1.5 py-0.5 font-bold text-amber-300">
                    🟨 {featuredMatch.amarillasVisitante}
                  </span>
                  <span className="rounded bg-rose-500/20 px-1.5 py-0.5 font-bold text-rose-300">
                    🟥 {featuredMatch.rojasVisitante}
                  </span>
                </div>
              </div>
            </div>

            {featuredMatch.actaFirmada && (
              <div className="flex items-center gap-2 rounded-xl border border-emerald-500/40 bg-emerald-950/40 px-3 py-1.5 text-[11px] font-bold text-emerald-200">
                <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" />
                Acta Arbitral y Veeduría Firmada Digitalmente
              </div>
            )}
          </div>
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
                return (
                  <div
                    key={m.matchId}
                    className="rounded-xl border border-slate-800 bg-slate-900/70 p-3 text-xs flex items-center justify-between gap-2"
                  >
                    <div>
                      <p className="font-bold text-white">
                        {m.localTeamNombre} vs {m.visitorTeamNombre}
                      </p>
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
