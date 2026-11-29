import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  Clock,
  Loader2,
  PenTool,
  ShieldCheck,
  Trophy,
} from 'lucide-react';
import { useTournament } from '../context/TournamentContext';
import { apiClient } from '../services/apiClient';
import { PublicConsentSessionResponse } from '../types/rionegroPlay';
import { SignaturePadCanvas } from './SignaturePadCanvas';

interface ConsentSignViewProps {
  sessionId: string;
  token: string;
  onExitToBoard: () => void;
}

export const ConsentSignView: React.FC<ConsentSignViewProps> = ({
  sessionId,
  token,
  onExitToBoard,
}) => {
  const { themeMode } = useTournament();
  const [loading, setLoading] = useState(true);
  const [session, setSession] = useState<PublicConsentSessionResponse | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [accepted, setAccepted] = useState(false);
  const [firmaDataUrl, setFirmaDataUrl] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [signedHash, setSignedHash] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setErrorMsg(null);
    apiClient
      .getPublicConsentSession(sessionId, token)
      .then((res) => {
        if (active) setSession(res);
      })
      .catch((err: unknown) => {
        if (active) {
          setErrorMsg(
            err instanceof Error
              ? err.message
              : 'No se pudo cargar la solicitud de autorización.'
          );
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [sessionId, token]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    if (!accepted) {
      setErrorMsg('Debes marcar la casilla de aceptación de la Ley 1581 de 2012.');
      return;
    }
    if (!firmaDataUrl) {
      setErrorMsg('Por favor dibuja tu firma en el recuadro antes de enviar.');
      return;
    }
    setSubmitting(true);
    try {
      const res = await apiClient.signPublicConsentSession(sessionId, {
        token,
        accepted: true,
        firmaDataUrl,
      });
      setSignedHash(res.firmaHash);
      setSession((prev) =>
        prev ? { ...prev, status: res.status, signedAtISO: res.signedAtISO } : prev
      );
    } catch (err: unknown) {
      setErrorMsg(
        err instanceof Error ? err.message : 'No fue posible registrar tu firma.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  const isLightImer = themeMode === 'imer-institucional';
  const alreadySigned =
    Boolean(signedHash) ||
    session?.status === 'SIGNED' ||
    session?.status === 'CONSUMED';

  return (
    <div
      className={`min-h-screen flex flex-col items-center justify-center p-4 ${
        isLightImer
          ? 'theme-imer bg-[#f4f6f9] text-[#0e2a47]'
          : 'bg-slate-950 text-slate-100'
      }`}
    >
      <div className="w-full max-w-lg rounded-3xl border border-slate-800 bg-slate-900 shadow-2xl overflow-hidden">
        <div className="imer-solid-dark bg-gradient-to-r from-[#16325C] via-slate-900 to-[#009FE3] px-5 py-4 flex items-center justify-between text-white">
          <div className="flex items-center gap-2.5">
            <Trophy className="h-5 w-5 text-[#EFC526]" />
            <div>
              <p className="text-[10px] font-black uppercase tracking-widest text-[#EFC526]">
                Rionegro Play • Ley 1581 de 2012
              </p>
              <h1 className="text-sm font-black">Firma Digital del Acudiente</h1>
            </div>
          </div>
          <span className="rounded-full bg-black/30 px-2.5 py-0.5 font-mono text-[10px] text-slate-200">
            {sessionId}
          </span>
        </div>

        <div className="p-5 sm:p-6 space-y-4">
          {loading ? (
            <div className="flex flex-col items-center justify-center py-12 gap-3 text-slate-300">
              <Loader2 className="h-9 w-9 animate-spin text-[#009FE3]" />
              <p className="text-xs font-semibold">Cargando solicitud de autorización...</p>
            </div>
          ) : errorMsg && !session ? (
            <div className="rounded-2xl border border-rose-500/40 bg-rose-950/40 p-5 text-center space-y-2.5">
              <AlertTriangle className="h-9 w-9 text-rose-400 mx-auto" />
              <h2 className="text-base font-black text-rose-200">Enlace de firma no disponible</h2>
              <p className="text-xs text-rose-100/90">{errorMsg}</p>
            </div>
          ) : session && alreadySigned ? (
            <div className="rounded-2xl border-2 border-emerald-500/60 bg-emerald-950/35 p-6 text-center space-y-3">
              <CheckCircle2 className="h-12 w-12 text-emerald-400 mx-auto" />
              <h2 className="text-lg font-black text-emerald-200">
                ¡Autorización Firmada y Registrada!
              </h2>
              <p className="text-xs text-slate-200">
                Gracias, <strong>{session.acudienteNombre}</strong> (
                {session.acudienteTipoDocumento} {session.acudienteNumeroDocumento}). Tu firma ya
                fue enviada automáticamente a la pantalla del operador para emitir el Carné QR.
              </p>
              {signedHash && (
                <p className="rounded-xl bg-black/25 px-3 py-1.5 font-mono text-[10px] text-emerald-300 break-all">
                  Sello SHA-256: {signedHash}
                </p>
              )}
              <p className="text-[11px] text-slate-400">
                Ya puedes cerrar esta pestaña o volver al tablero del torneo.
              </p>
            </div>
          ) : session && session.expired ? (
            <div className="rounded-2xl border border-amber-500/40 bg-amber-950/35 p-5 text-center space-y-2.5">
              <Clock className="h-10 w-10 text-amber-400 mx-auto" />
              <h2 className="text-base font-black text-amber-200">Código QR expirado</h2>
              <p className="text-xs text-amber-100/90">
                Por seguridad, los enlaces de firma vencen a los 15 minutos. Pide al operador que
                genere un nuevo código QR en su pantalla.
              </p>
            </div>
          ) : session ? (
            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="rounded-2xl border border-slate-800 bg-slate-950 p-4 space-y-2 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-slate-400">Acudiente / Titular</span>
                  <strong className="text-white text-right">{session.acudienteNombre}</strong>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-slate-400">Documento Acudiente</span>
                  <strong className="font-mono text-white">
                    {session.acudienteTipoDocumento} {session.acudienteNumeroDocumento}
                  </strong>
                </div>
                {session.deportistaResumen && (
                  <div className="flex items-center justify-between gap-2 border-t border-slate-800 pt-2">
                    <span className="text-slate-400">Deportista</span>
                    <strong className="text-sky-300 text-right">{session.deportistaResumen}</strong>
                  </div>
                )}
              </div>

              <div className="rounded-2xl border border-slate-800 bg-slate-950 p-3.5 text-xs text-slate-300 space-y-2 leading-relaxed">
                <p className="font-black text-white flex items-center gap-1.5">
                  <ShieldCheck className="h-4 w-4 text-emerald-400 shrink-0" />
                  Autorización Tratamiento de Datos (Ley 1581 de 2012)
                </p>
                <p>
                  Autorizo de manera previa, expresa e informada el tratamiento de mis datos de
                  contacto y los datos deportivos del menor representado (incluyendo fotografía
                  opcional para el Carné QR) exclusivamente para la operación del piloto{' '}
                  <strong>Rionegro Play (Torneo IMER)</strong>.
                </p>
                <p className="text-[11px] text-slate-400">
                  • Las imágenes de TI/RC y EPS no se almacenan tras la validación.<br />
                  • El Carné QR público nunca expone documentos, EPS ni teléfonos.<br />
                  • Todos los datos personales serán depurados al finalizar el piloto (Cláusula 11ª).
                </p>
              </div>

              <label className="flex items-start gap-2.5 rounded-xl border border-slate-800 bg-slate-950 p-3 text-xs text-slate-200 cursor-pointer">
                <input
                  type="checkbox"
                  checked={accepted}
                  onChange={(e) => setAccepted(e.target.checked)}
                  className="mt-0.5 h-4 w-4 rounded border-slate-600 accent-emerald-500"
                />
                <span>
                  Yo, <strong>{session.acudienteNombre}</strong> ({session.acudienteTipoDocumento}{' '}
                  {session.acudienteNumeroDocumento}), confirmo que leí y acepto esta autorización de
                  Habeas Data como titular o representante legal del menor.
                </span>
              </label>

              <SignaturePadCanvas
                value={firmaDataUrl}
                onChange={setFirmaDataUrl}
                label="Tu firma manuscrita *"
                height={170}
                disabled={submitting}
              />

              {errorMsg && (
                <div className="rounded-xl border border-rose-500/40 bg-rose-950/60 p-3 text-xs font-semibold text-rose-200 flex items-center gap-2">
                  <AlertTriangle className="h-4 w-4 shrink-0 text-rose-400" />
                  <span>{errorMsg}</span>
                </div>
              )}

              <button
                type="submit"
                disabled={submitting || !accepted || !firmaDataUrl}
                className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-60 px-4 py-3 text-xs font-black text-white cursor-pointer"
              >
                {submitting ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Registrando firma...
                  </>
                ) : (
                  <>
                    <PenTool className="h-4 w-4" />
                    Firmar y Enviar Autorización
                  </>
                )}
              </button>
            </form>
          ) : null}

          <button
            type="button"
            onClick={onExitToBoard}
            className="w-full inline-flex items-center justify-center gap-2 rounded-xl border border-slate-700 bg-slate-950 hover:border-sky-400 px-4 py-2.5 text-xs font-bold text-slate-300 transition cursor-pointer"
          >
            <ArrowLeft className="h-4 w-4" />
            Ir al Tablero Público del Torneo
          </button>
        </div>
      </div>
    </div>
  );
};
