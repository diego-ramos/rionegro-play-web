import React from 'react';
import { QRCodeSVG } from 'qrcode.react';
import {
  BadgeCheck,
  ExternalLink,
  MapPin,
  MessageCircle,
  ShieldAlert,
  ShieldCheck,
  Trophy,
  X,
} from 'lucide-react';
import { env } from '../config/env';
import { useTournament } from '../context/TournamentContext';
import { whatsappPresetLinks } from '../utils/whatsappLinks';

export const WhatsAppModal: React.FC = () => {
  const { whatsAppModal, closeWhatsAppModal } = useTournament();

  if (!whatsAppModal) return null;

  const primaryUrl = whatsAppModal.enlaceUrl || whatsappPresetLinks.hola();

  const quickActions = [
    {
      label: 'Tabla y Marcador en Vivo',
      cmd: 'TABLA',
      url: whatsappPresetLinks.tabla(),
      icon: <Trophy className="h-4 w-4 text-[#EFC526]" />,
    },
    {
      label: 'Próximo Partido y Pin GPS',
      cmd: 'PARTIDO GPS',
      url: whatsappPresetLinks.partidoGps(),
      icon: <MapPin className="h-4 w-4 text-sky-400" />,
    },
    {
      label: 'Consultar Sanciones Vigentes',
      cmd: 'SANCIONES',
      url: whatsappPresetLinks.sanciones(),
      icon: <ShieldAlert className="h-4 w-4 text-rose-400" />,
    },
    {
      label: 'Solicitar mi Carné QR',
      cmd: 'CARNET <documento>',
      url: whatsappPresetLinks.carnet(),
      icon: <BadgeCheck className="h-4 w-4 text-emerald-400" />,
    },
  ];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-xs overflow-y-auto">
      <div className="my-6 w-full max-w-3xl rounded-2xl border border-emerald-500/40 bg-slate-900 shadow-2xl overflow-hidden">
        <div className="imer-solid-dark flex items-center justify-between bg-gradient-to-r from-emerald-700 via-emerald-600 to-slate-900 px-6 py-4 text-white">
          <div className="flex items-center gap-2.5">
            <div className="rounded-xl bg-white/15 p-2">
              <MessageCircle className="h-5 w-5 text-white" />
            </div>
            <div>
              <span className="text-[10px] font-black uppercase tracking-widest text-emerald-200">
                WhatsApp Cloud API • Ventana Gratuita 24h (Costo $0 · Sin Plantillas)
              </span>
              <h3 className="text-base font-black">{whatsAppModal.titulo}</h3>
            </div>
          </div>
          <button
            type="button"
            onClick={closeWhatsAppModal}
            className="rounded-lg bg-black/30 p-1.5 text-white hover:bg-black/50 cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="grid grid-cols-1 gap-6 p-6 md:grid-cols-12 items-center">
          <div className="md:col-span-5 flex flex-col items-center space-y-3">
            <div className="rounded-2xl bg-white p-4 shadow-xl">
              <QRCodeSVG value={primaryUrl} size={180} level="M" />
            </div>
            <p className="text-center text-xs text-slate-300">
              Escanea con el celular o pulsa un botón para abrir WhatsApp con la línea del piloto (
              <span className="font-mono text-emerald-300">+{env.whatsappBotPhone}</span>).
            </p>
            <a
              href={primaryUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 px-4 py-2.5 text-xs font-black text-white"
            >
              <ExternalLink className="h-4 w-4" />
              Abrir en WhatsApp Ahora
            </a>
          </div>

          <div className="md:col-span-7 space-y-3">
            <p className="text-xs text-slate-300">{whatsAppModal.subtitulo}</p>

            <div className="rounded-xl border border-slate-800 bg-slate-950 p-3 text-xs">
              <span className="text-[10px] font-bold uppercase text-slate-400 block mb-1">
                Comando sugerido:
              </span>
              <code className="font-mono font-bold text-emerald-300">
                {whatsAppModal.comandoSugerido}
              </code>
            </div>

            <div className="space-y-2">
              <span className="text-[11px] font-black uppercase tracking-wider text-slate-400">
                Accesos directos bajo demanda:
              </span>
              {quickActions.map((act) => (
                <a
                  key={act.cmd}
                  href={act.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center justify-between rounded-xl border border-slate-800 bg-slate-950 hover:border-emerald-500/50 px-3.5 py-2.5 text-xs transition"
                >
                  <span className="flex items-center gap-2 font-bold text-white">
                    {act.icon}
                    {act.label}
                  </span>
                  <span className="font-mono text-[10px] text-emerald-400 flex items-center gap-1">
                    {act.cmd}
                    <ExternalLink className="h-3 w-3" />
                  </span>
                </a>
              ))}
            </div>

            <div className="flex items-center gap-2 rounded-xl border border-emerald-500/25 bg-emerald-950/30 p-3 text-[11px] text-emerald-200">
              <ShieldCheck className="h-4 w-4 shrink-0 text-emerald-400" />
              <span>
                El usuario inicia la conversación abriendo una ventana gratuita de 24h en Meta Cloud API (Ley 1581/2012 informada en el primer mensaje).
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
