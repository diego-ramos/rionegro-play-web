import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  BadgeCheck,
  Loader2,
  ShieldAlert,
  ShieldCheck,
  Trophy,
  UserCheck,
  UserX,
} from 'lucide-react';
import { apiClient } from '../services/apiClient';
import { useTournament } from '../context/TournamentContext';
import { CarnetVerifyResponse } from '../types/rionegroPlay';

interface CarnetVerifyViewProps {
  carnetId: string;
  hash: string;
  onExitToBoard: () => void;
}

export const CarnetVerifyView: React.FC<CarnetVerifyViewProps> = ({
  carnetId,
  hash,
  onExitToBoard,
}) => {
  const { themeMode } = useTournament();
  const [loading, setLoading] = useState(true);
  const [data, setData] = useState<CarnetVerifyResponse | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setErrorMsg(null);
    apiClient
      .verifyCarnet(carnetId, hash)
      .then((res) => {
        if (active) setData(res);
      })
      .catch((err: unknown) => {
        if (active) {
          setErrorMsg(
            err instanceof Error ? err.message : 'No fue posible consultar el carné en el servidor.'
          );
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [carnetId, hash]);

  const isHabilitado = Boolean(data?.validSignature && data.estadoDeportivo === 'HABILITADO');
  const isInvalidSig = Boolean(data && !data.validSignature);

  const isLightImer = themeMode === 'imer-institucional';

  return (
    <div
      className={`min-h-screen flex flex-col items-center justify-center p-4 ${
        isLightImer
          ? 'theme-imer bg-[#f4f6f9] text-[#0e2a47]'
          : 'bg-slate-950 text-slate-100'
      }`}
    >
      <div className="w-full max-w-md rounded-3xl border border-slate-800 bg-slate-900 shadow-2xl overflow-hidden">
        <div className="imer-solid-dark bg-gradient-to-r from-[#16325C] via-slate-900 to-[#C20E1A] px-5 py-4 flex items-center justify-between text-white">
          <div className="flex items-center gap-2">
            <Trophy className="h-5 w-5 text-[#EFC526]" />
            <div>
              <p className="text-[10px] font-black uppercase tracking-widest text-[#EFC526]">
                Verificación en Cancha • Rionegro Play
              </p>
              <h1 className="text-sm font-black">Carné Digital Antifraude</h1>
            </div>
          </div>
          <span className="rounded-full bg-black/30 px-2.5 py-0.5 font-mono text-[10px] text-slate-200">
            {carnetId}
          </span>
        </div>

        <div className="p-6">
          {loading ? (
            <div className="flex flex-col items-center justify-center py-12 gap-3 text-slate-300">
              <Loader2 className="h-10 w-10 animate-spin text-[#009FE3]" />
              <p className="text-sm font-semibold">Validando firma criptográfica HMAC-SHA256...</p>
            </div>
          ) : errorMsg ? (
            <div className="rounded-2xl border border-rose-500/40 bg-rose-950/40 p-5 text-center space-y-3">
              <AlertTriangle className="h-10 w-10 text-rose-400 mx-auto" />
              <h2 className="text-base font-black text-rose-200">No se pudo verificar el carné</h2>
              <p className="text-xs text-rose-100/80">{errorMsg}</p>
            </div>
          ) : data ? (
            <div className="space-y-5">
              {/* Traffic-light Status Banner */}
              <div
                className={`rounded-2xl border-2 p-5 text-center ${
                  isHabilitado
                    ? 'border-emerald-400 bg-emerald-500/15 text-emerald-200'
                    : isInvalidSig
                    ? 'border-amber-400 bg-amber-500/15 text-amber-200'
                    : 'border-rose-500 bg-rose-500/20 text-rose-100'
                }`}
              >
                <div className="flex justify-center mb-2">
                  {isHabilitado ? (
                    <UserCheck className="h-12 w-12 text-emerald-400" />
                  ) : isInvalidSig ? (
                    <ShieldAlert className="h-12 w-12 text-amber-400" />
                  ) : (
                    <UserX className="h-12 w-12 text-rose-400" />
                  )}
                </div>
                <p className="text-xs font-black uppercase tracking-widest opacity-80">
                  {data.validSignature ? 'Firma Criptográfica Válida' : 'Alerta de Integridad'}
                </p>
                <h2 className="mt-1 text-xl font-black">
                  {isHabilitado
                    ? 'HABILITADO PARA JUGAR'
                    : isInvalidSig
                    ? 'FIRMA QR INVÁLIDA'
                    : `${data.estadoDeportivo} — NO HABILITADO`}
                </h2>
                <p className="mt-1.5 text-xs opacity-90">{data.motivoEstado}</p>
              </div>

              {/* Public non-sensitive sports metadata ONLY */}
              {data.validSignature && (
                <div className="rounded-2xl border border-slate-800 bg-slate-950 p-4 space-y-3 text-sm">
                  <div className="flex items-center gap-3.5 border-b border-slate-800 pb-3">
                    {data.fotoDataUrl ? (
                      <img
                        src={data.fotoDataUrl}
                        alt={`${data.nombres || ''} ${data.apellidos || ''}`}
                        className="h-20 w-20 shrink-0 rounded-2xl object-cover border-2 border-[#EFC526]/70"
                      />
                    ) : (
                      <div className="imer-solid-dark flex h-20 w-20 shrink-0 items-center justify-center rounded-2xl border-2 border-[#EFC526]/70 bg-gradient-to-br from-[#16325C] to-[#0E2A47] font-black text-2xl text-white">
                        {`${(data.nombres || '?')[0] || ''}${
                          (data.apellidos || '')[0] || ''
                        }`.toUpperCase()}
                      </div>
                    )}
                    <div className="min-w-0 flex-1">
                      <span className="text-[11px] text-slate-400 block">Deportista</span>
                      <span className="font-black text-white flex items-center gap-1.5">
                        <span className="truncate">
                          {data.nombres} {data.apellidos}
                        </span>
                        <BadgeCheck className="h-4 w-4 shrink-0 text-emerald-400" />
                      </span>
                      <span className="text-xs font-bold text-[#EFC526] block mt-0.5">
                        {data.club} • Dorsal #{data.dorsal}
                      </span>
                    </div>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-xs text-slate-400">Club</span>
                    <span className="font-bold text-slate-200">{data.club}</span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-xs text-slate-400">Dorsal</span>
                    <span className="font-mono font-black text-[#EFC526]">#{data.dorsal}</span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-xs text-slate-400">Categoría</span>
                    <span className="rounded bg-sky-500/20 px-2 py-0.5 text-xs font-bold text-sky-300">
                      {data.categoria}
                    </span>
                  </div>
                </div>
              )}

              <div className="flex items-center gap-2 rounded-xl border border-slate-800 bg-slate-950/70 p-3 text-[11px] text-slate-400">
                <ShieldCheck className="h-4 w-4 shrink-0 text-emerald-400" />
                <span>
                  Privacidad Ley 1581: esta vista pública nunca expone número de documento, EPS ni teléfonos del menor o acudiente.
                </span>
              </div>
            </div>
          ) : null}

          <button
            type="button"
            onClick={onExitToBoard}
            className="mt-6 w-full inline-flex items-center justify-center gap-2 rounded-xl bg-[#16325C] hover:bg-blue-900 px-4 py-3 text-xs font-black text-white transition cursor-pointer"
          >
            <ArrowLeft className="h-4 w-4" />
            Ir al Tablero Público del Torneo
          </button>
        </div>
      </div>
    </div>
  );
};
