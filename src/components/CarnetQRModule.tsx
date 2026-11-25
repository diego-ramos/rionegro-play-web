import React from 'react';
import { QRCodeSVG } from 'qrcode.react';
import {
  AlertOctagon,
  BadgeCheck,
  Bot,
  ExternalLink,
  HeartPulse,
  Lock,
  MessageCircle,
  QrCode,
  Settings,
  ShieldCheck,
  UserCheck,
  UserX,
} from 'lucide-react';
import { useTournament } from '../context/TournamentContext';
import { whatsappPresetLinks } from '../utils/whatsappLinks';

export const CarnetQRModule: React.FC = () => {
  const {
    carnets,
    selectedCarnetId,
    setSelectedCarnetId,
    openWhatsAppModal,
    setActiveTab,
  } = useTournament();

  const activeCarnet = carnets.find((c) => c.id === selectedCarnetId) || carnets[0] || null;

  if (!activeCarnet) {
    return (
      <div className="mx-auto max-w-2xl rounded-2xl border border-slate-800 bg-slate-900 p-8 text-center space-y-4 shadow-xl">
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl border border-slate-700 bg-slate-950 text-[#EFC526]">
          <QrCode className="h-7 w-7" />
        </div>
        <h2 className="text-xl font-black text-white">Sin carnés digitales emitidos todavía</h2>
        <p className="text-xs sm:text-sm text-slate-300">
          Cuando apruebes un deportista en <strong>Inscripción IA</strong> o consultes los inscritos desde <strong>Panel Admin</strong>, aquí se mostrará su carné oficial firmado con <strong>HMAC-SHA256</strong> listo para escaneo con cámara normal.
        </p>
        <div className="flex flex-wrap justify-center gap-3 pt-2">
          <button
            type="button"
            onClick={() => setActiveTab('inscripcion-ia')}
            className="inline-flex items-center gap-2 rounded-xl bg-[#009FE3] px-4 py-2.5 text-xs font-black text-slate-950 cursor-pointer"
          >
            <Bot className="h-4 w-4" />
            Ir a Inscripción IA
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('admin')}
            className="inline-flex items-center gap-2 rounded-xl border border-slate-700 bg-slate-950 px-4 py-2.5 text-xs font-bold text-slate-200 cursor-pointer"
          >
            <Settings className="h-4 w-4" />
            Ir a Panel Admin
          </button>
        </div>
      </div>
    );
  }

  const isHabilitado = activeCarnet.estadoDeportivo === 'HABILITADO';
  const initials = `${(activeCarnet.nombres || '?')[0] || ''}${
    (activeCarnet.apellidos || '')[0] || ''
  }`.toUpperCase();

  const origin =
    typeof window !== 'undefined' ? window.location.origin : 'https://rionegroplay.digzu.co';
  const verifyUrl = `${origin}/?verificar=${encodeURIComponent(activeCarnet.id)}&h=${encodeURIComponent(
    activeCarnet.hashCriptograficoQR
  )}`;

  return (
    <div className="space-y-6">
      <div className="rounded-2xl border border-slate-800 bg-gradient-to-r from-slate-900 via-slate-900 to-[#C20E1A]/15 p-5 shadow-xl">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <div className="inline-flex items-center gap-2 rounded-full border border-[#EFC526]/40 bg-[#EFC526]/10 px-3 py-1 text-xs font-semibold text-[#EFC526]">
              <QrCode className="h-3.5 w-3.5" />
              MÓDULO 2 • CARNÉ DIGITAL QR + VERIFICACIÓN POR CÁMARA NATIVA
            </div>
            <h2 className="mt-1 text-xl font-extrabold text-white sm:text-2xl">
              Carnetización Antifraude HMAC-SHA256
            </h2>
            <p className="text-xs sm:text-sm text-slate-300">
              El QR codifica la URL directa de verificación para que cualquier árbitro lo escanee con la <strong>cámara normal de su celular</strong> y valide el estado deportivo en tiempo real.
            </p>
          </div>

          <div className="flex flex-wrap gap-2">
            <a
              href={verifyUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 rounded-xl border border-sky-400/40 bg-sky-500/15 px-3.5 py-2.5 text-xs font-extrabold text-sky-200 hover:bg-sky-500/25"
            >
              <ExternalLink className="h-4 w-4" />
              Abrir Vista /verificar
            </a>
            <button
              type="button"
              onClick={() =>
                openWhatsAppModal({
                  titulo: 'Solicitar Carné en WhatsApp (Ventana Gratuita 24h)',
                  subtitulo:
                    'El acudiente o jugador inicia el chat para recibir su enlace de carné sin plantillas pagas.',
                  comandoSugerido: `CARNET ${activeCarnet.numeroDocumento}`,
                  enlaceUrl: whatsappPresetLinks.carnet(activeCarnet.numeroDocumento),
                })
              }
              className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-4 py-2.5 text-xs font-extrabold text-white shadow-lg shadow-emerald-600/25 hover:bg-emerald-500 cursor-pointer"
            >
              <MessageCircle className="h-4 w-4" />
              Pedir por WhatsApp (24h Gratis)
            </button>
          </div>
        </div>

        <div className="mt-4 flex flex-wrap gap-2.5">
          {carnets.map((c) => {
            const selected = c.id === activeCarnet.id;
            const ok = c.estadoDeportivo === 'HABILITADO';
            return (
              <button
                key={c.id}
                type="button"
                onClick={() => setSelectedCarnetId(c.id)}
                className={`inline-flex items-center gap-2 rounded-xl border px-3.5 py-2 text-xs font-bold transition cursor-pointer ${
                  selected
                    ? ok
                      ? 'border-emerald-400 bg-emerald-500/20 text-white'
                      : 'border-rose-400 bg-rose-500/25 text-white'
                    : 'border-slate-800 bg-slate-950/70 text-slate-300 hover:border-slate-700'
                }`}
              >
                {ok ? (
                  <UserCheck className="h-4 w-4 text-emerald-400" />
                ) : (
                  <UserX className="h-4 w-4 text-rose-400" />
                )}
                <span>
                  {c.nombres} {(c.apellidos || '').split(' ')[0]} (#{c.dorsal} • {c.club})
                </span>
                <span
                  className={`rounded px-1.5 py-0.5 text-[10px] font-extrabold ${
                    ok ? 'bg-emerald-500/30 text-emerald-200' : 'bg-rose-500/30 text-rose-200'
                  }`}
                >
                  {ok ? 'HABILITADO' : 'SANCIONADO'}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 items-start">
        {/* Digital Carnet Card */}
        <div className="lg:col-span-6 flex justify-center">
          <div
            className={`w-full max-w-md overflow-hidden rounded-3xl border-2 shadow-2xl ${
              isHabilitado
                ? 'border-emerald-500/60 bg-slate-900'
                : 'border-rose-500/80 bg-slate-950'
            }`}
          >
            <div className="imer-solid-dark bg-gradient-to-r from-[#C20E1A] via-[#9b0b15] to-[#16325C] px-5 py-3.5 text-white flex items-center justify-between">
              <div>
                <span className="text-[10px] font-black uppercase tracking-widest text-[#EFC526]">
                  RIONEGRO PLAY • PILOTO TORNEO
                </span>
                <h3 className="text-sm font-black text-white">CARNÉ DIGITAL OFICIAL</h3>
              </div>
              <span className="rounded-lg bg-black/30 px-2 py-1 font-mono text-xs font-black text-[#EFC526]">
                {activeCarnet.categoria}
              </span>
            </div>

            <div className="p-5 space-y-4">
              <div className="flex items-center gap-4">
                {activeCarnet.fotoUrl ? (
                  <img
                    src={activeCarnet.fotoUrl}
                    alt={`${activeCarnet.nombres} ${activeCarnet.apellidos}`}
                    className="h-20 w-20 rounded-2xl object-cover border-2 border-slate-700"
                  />
                ) : (
                  <div className="imer-solid-dark flex h-20 w-20 shrink-0 items-center justify-center rounded-2xl border-2 border-[#EFC526]/70 bg-gradient-to-br from-[#16325C] to-[#0E2A47] font-black text-2xl text-white">
                    {initials}
                  </div>
                )}
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5">
                    <h4 className="truncate text-base font-black text-white">
                      {activeCarnet.nombres} {activeCarnet.apellidos}
                    </h4>
                    <BadgeCheck className="h-4 w-4 shrink-0 text-emerald-400" />
                  </div>
                  <p className="text-xs font-bold text-[#EFC526]">
                    {activeCarnet.club} • Dorsal #{activeCarnet.dorsal}
                  </p>
                  <p className="mt-1 flex items-center gap-1 text-[11px] text-slate-300">
                    <HeartPulse className="h-3.5 w-3.5 text-emerald-400" />
                    EPS: {activeCarnet.eps} ({activeCarnet.estadoEps})
                  </p>
                </div>
              </div>

              <div
                className={`rounded-xl border px-3.5 py-2.5 flex items-center justify-between text-xs font-black ${
                  isHabilitado
                    ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300'
                    : 'border-rose-500/60 bg-rose-500/20 text-rose-200'
                }`}
              >
                <span className="flex items-center gap-2">
                  {isHabilitado ? (
                    <ShieldCheck className="h-4 w-4 text-emerald-400" />
                  ) : (
                    <AlertOctagon className="h-4 w-4 text-rose-400" />
                  )}
                  {activeCarnet.estadoDeportivo}
                </span>
                <span className="text-[10px] font-semibold opacity-90">
                  {activeCarnet.motivoEstado}
                </span>
              </div>

              <div className="rounded-2xl border border-slate-200 bg-white p-4 flex flex-col items-center gap-2">
                <QRCodeSVG value={verifyUrl} size={172} level="M" />
                <span className="font-mono text-[10px] font-bold text-slate-700 break-all text-center">
                  {activeCarnet.id}
                </span>
              </div>

              <div className="flex items-center justify-between text-[10px] text-slate-400 font-mono border-t border-slate-800 pt-3">
                <span className="flex items-center gap-1">
                  <Lock className="h-3 w-3 text-[#EFC526]" />
                  HMAC-SHA256
                </span>
                <span className="truncate max-w-[220px]">{activeCarnet.hashCriptograficoQR}</span>
              </div>
            </div>
          </div>
        </div>

        {/* Camera Scan Instructions */}
        <div className="lg:col-span-6 rounded-2xl border border-slate-800 bg-slate-900 p-5 space-y-4">
          <h3 className="text-sm font-black text-white uppercase tracking-wider">
            Verificación Rápida en Cancha (Sin App Nativa)
          </h3>
          <ol className="space-y-2.5 text-xs text-slate-300 list-decimal list-inside">
            <li>El jugador o acudiente presenta este código QR en su celular (o impreso).</li>
            <li>
              El árbitro apunta con la <strong>cámara normal</strong> de su teléfono y abre la URL codificada:
              <code className="mt-1 block rounded-lg bg-slate-950 border border-slate-800 p-2 font-mono text-[11px] text-sky-300 break-all">
                {verifyUrl}
              </code>
            </li>
            <li>
              El backend verifica la firma HMAC-SHA256 en Firestore y muestra el semáforo en vivo (<strong>HABILITADO</strong> o <strong>SANCIONADO</strong>) <strong>sin exponer número de documento ni EPS</strong>.
            </li>
          </ol>
        </div>
      </div>
    </div>
  );
};