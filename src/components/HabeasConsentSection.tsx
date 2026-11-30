import React, { useCallback, useEffect, useRef, useState } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import {
  AlertTriangle,
  CheckCircle2,
  Copy,
  ExternalLink,
  Loader2,
  MessageCircle,
  PenTool,
  QrCode,
  RefreshCw,
  ShieldCheck,
  Smartphone,
} from 'lucide-react';
import { apiClient } from '../services/apiClient';
import {
  CreateConsentSessionResponse,
  HabeasDataMethod,
} from '../types/rionegroPlay';
import { buildWhatsAppUrl } from '../utils/whatsappLinks';
import { SignaturePadCanvas } from './SignaturePadCanvas';

interface HabeasConsentSectionProps {
  method: HabeasDataMethod;
  onMethodChange: (next: HabeasDataMethod) => void;
  accepted: boolean;
  onAcceptedChange: (checked: boolean) => void;
  acudienteTipoDoc: string;
  acudienteNumDoc: string;
  acudienteNombre: string;
  deportistaResumen?: string;
  firmaDataUrl: string;
  onFirmaDataUrlChange: (dataUrl: string) => void;
  consentSessionId: string;
  waPreAuthConfirmed: boolean;
  waPreAuthPhone: string;
  waPreAuthMessageId: string;
  onQrSigned: (sessionId: string, firmaDataUrl: string, firmaHash: string) => void;
  onWhatsappPreAuthorized: (
    sessionId: string,
    waPhone: string,
    waMessageId: string,
    firmaHash: string
  ) => void;
  onRemoteSessionCleared: () => void;
  resetSignal: number;
}

const METHOD_OPTIONS: Array<{
  id: HabeasDataMethod;
  label: string;
  shortHint: string;
  icon: React.ReactNode;
}> = [
  {
    id: 'FIRMA_EN_PANTALLA',
    label: 'Firma aquí',
    shortHint: 'Tablet / celular táctil',
    icon: <PenTool className="h-3.5 w-3.5" />,
  },
  {
    id: 'FIRMA_QR_MOVIL',
    label: 'Firmar con QR',
    shortHint: 'Canvas móvil desde PC',
    icon: <Smartphone className="h-3.5 w-3.5" />,
  },
  {
    id: 'WHATSAPP_24H',
    label: 'WhatsApp 24h ($0)',
    shortHint: 'QR previo AUTORIZO',
    icon: <MessageCircle className="h-3.5 w-3.5" />,
  },
];

export const HabeasConsentSection: React.FC<HabeasConsentSectionProps> = ({
  method,
  onMethodChange,
  accepted,
  onAcceptedChange,
  acudienteTipoDoc,
  acudienteNumDoc,
  acudienteNombre,
  deportistaResumen,
  firmaDataUrl,
  onFirmaDataUrlChange,
  consentSessionId,
  waPreAuthConfirmed,
  waPreAuthPhone,
  waPreAuthMessageId,
  onQrSigned,
  onWhatsappPreAuthorized,
  onRemoteSessionCleared,
  resetSignal,
}) => {
  const [remoteSession, setRemoteSession] = useState<CreateConsentSessionResponse | null>(null);
  const [sessionLoading, setSessionLoading] = useState(false);
  const [manualPolling, setManualPolling] = useState(false);
  const [sessionError, setSessionError] = useState<string | null>(null);
  const [confirmedHash, setConfirmedHash] = useState<string | null>(null);
  const [sessionExpired, setSessionExpired] = useState(false);
  const activeSessionKeyRef = useRef<string>('');
  activeSessionKeyRef.current = remoteSession ? `${method}:${remoteSession.sessionId}` : '';
  const [copiedLink, setCopiedLink] = useState(false);

  const normalizedGuardianDoc = acudienteNumDoc.replace(/[^0-9A-Za-z]/g, '');
  const canGenerateSession =
    acudienteNombre.trim().length >= 2 && normalizedGuardianDoc.length >= 5;

  // Reset internal session state on full form reset
  useEffect(() => {
    setRemoteSession(null);
    setSessionError(null);
    setConfirmedHash(null);
    setSessionExpired(false);
    setCopiedLink(false);
  }, [resetSignal]);

  // Clear local QR session when switching between methods
  useEffect(() => {
    if (remoteSession && remoteSession.channel !== method) {
      setRemoteSession(null);
      setSessionError(null);
      setConfirmedHash(null);
      setSessionExpired(false);
    }
  }, [method, remoteSession]);

  const isRemoteMethod = method === 'FIRMA_QR_MOVIL' || method === 'WHATSAPP_24H';
  const isQrSigned = method === 'FIRMA_QR_MOVIL' && Boolean(consentSessionId && firmaDataUrl);
  const isWaConfirmed = method === 'WHATSAPP_24H' && Boolean(consentSessionId && waPreAuthConfirmed);
  const isRemoteCompleted = isQrSigned || isWaConfirmed;

  const applyRemoteStatus = useCallback(
    (
      sessionId: string,
      targetMethod: HabeasDataMethod,
      st: Awaited<ReturnType<typeof apiClient.getConsentSessionStatus>>
    ) => {
      if (activeSessionKeyRef.current !== `${targetMethod}:${sessionId}`) {
        return;
      }
      if (st.status === 'SIGNED') {
        if (targetMethod === 'FIRMA_QR_MOVIL' && st.firmaDataUrl) {
          setConfirmedHash(st.firmaHash || 'OK');
          onQrSigned(sessionId, st.firmaDataUrl, st.firmaHash || '');
          onAcceptedChange(true);
        } else if (targetMethod === 'WHATSAPP_24H' && st.whatsappPhone) {
          setConfirmedHash(st.firmaHash || 'OK');
          onWhatsappPreAuthorized(
            sessionId,
            st.whatsappPhone,
            st.whatsappMessageId || 'OK',
            st.firmaHash || ''
          );
          onAcceptedChange(true);
        }
      } else if (st.expired) {
        setSessionExpired(true);
      }
    },
    [onAcceptedChange, onQrSigned, onWhatsappPreAuthorized]
  );

  // Poll active remote pre-authorization session (mobile canvas OR WhatsApp AUTORIZO)
  useEffect(() => {
    if (!isRemoteMethod || !remoteSession || isRemoteCompleted || sessionExpired) {
      return;
    }

    let cancelled = false;
    const sessionId = remoteSession.sessionId;
    const currentMethod = method;
    const poll = async () => {
      try {
        const st = await apiClient.getConsentSessionStatus(sessionId);
        if (cancelled) return;
        applyRemoteStatus(sessionId, currentMethod, st);
      } catch {
        // Ignore transient network poll failures
      }
    };

    const intervalId = window.setInterval(poll, 2200);
    return () => {
      cancelled = true;
      window.clearInterval(intervalId);
    };
  }, [
    isRemoteMethod,
    method,
    remoteSession,
    isRemoteCompleted,
    sessionExpired,
    applyRemoteStatus,
  ]);

  const handleGenerateSession = async (targetChannel: 'FIRMA_QR_MOVIL' | 'WHATSAPP_24H') => {
    setSessionError(null);
    setSessionExpired(false);
    setConfirmedHash(null);
    onRemoteSessionCleared();

    if (!canGenerateSession) {
      setSessionError(
        'Completa primero el documento (mín. 5 caracteres) y nombre completo del acudiente antes de generar el QR de autorización.'
      );
      return;
    }

    setSessionLoading(true);
    try {
      const created = await apiClient.createConsentSession({
        channel: targetChannel,
        acudienteTipoDocumento: acudienteTipoDoc || 'CC',
        acudienteNumeroDocumento: normalizedGuardianDoc,
        acudienteNombre: acudienteNombre.trim(),
        deportistaResumen: deportistaResumen?.trim() || undefined,
      });
      setRemoteSession(created);
    } catch (err: unknown) {
      setSessionError(
        err instanceof Error
          ? err.message
          : 'No fue posible generar la solicitud de autorización previa.'
      );
    } finally {
      setSessionLoading(false);
    }
  };

  const handleManualPoll = async () => {
    if (!remoteSession || manualPolling) return;
    const sessionId = remoteSession.sessionId;
    const currentMethod = method;
    setSessionError(null);
    setManualPolling(true);
    try {
      const st = await apiClient.getConsentSessionStatus(sessionId);
      applyRemoteStatus(sessionId, currentMethod, st);
    } catch (err: unknown) {
      setSessionError(
        err instanceof Error ? err.message : 'Error consultando el estado de la autorización.'
      );
    } finally {
      setManualPolling(false);
    }
  };

  const effectiveSignUrl =
    remoteSession && method === 'FIRMA_QR_MOVIL'
      ? typeof window !== 'undefined'
        ? `${window.location.origin}/?firmar=${encodeURIComponent(
            remoteSession.sessionId
          )}&t=${encodeURIComponent(remoteSession.token)}`
        : remoteSession.signUrl
      : '';

  const effectiveWaUrl =
    remoteSession && method === 'WHATSAPP_24H'
      ? buildWhatsAppUrl(remoteSession.waCommandText)
      : '';

  const activeQrUrl = method === 'WHATSAPP_24H' ? effectiveWaUrl : effectiveSignUrl;

  const handleCopyUrl = async () => {
    if (!activeQrUrl) return;
    try {
      await navigator.clipboard.writeText(activeQrUrl);
      setCopiedLink(true);
      window.setTimeout(() => setCopiedLink(false), 1800);
    } catch {
      // ignore clipboard errors
    }
  };

  const checkboxCopy =
    method === 'WHATSAPP_24H'
      ? 'Certifico como operador que el acudiente identificado arriba fue informado de la política de tratamiento de datos (Ley 1581 de 2012, finalidad exclusiva del piloto Rionegro Play y depuración al cierre por Cláusula 11ª) y otorgó su autorización previa mediante confirmación desde su WhatsApp.'
      : 'Certifico como operador que el acudiente identificado arriba fue informado de la política de tratamiento de datos (Ley 1581 de 2012, finalidad exclusiva del piloto Rionegro Play y depuración al cierre por Cláusula 11ª) y otorgó su autorización previa mediante firma manuscrita digital.';

  return (
    <div className="rounded-xl border border-slate-800 bg-slate-950 p-3.5 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 text-xs font-black text-white">
          <ShieldCheck className="h-4 w-4 text-emerald-400" />
          Autorización Previa Ley 1581 de 2012 (Cero Papel) *
        </span>
        <span className="text-[10px] font-bold text-slate-400">
          Requerida antes de procesar datos del menor
        </span>
      </div>

      {/* 3 Digital Zero-Paper Consent Methods */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-1.5">
        {METHOD_OPTIONS.map((opt) => {
          const active = method === opt.id;
          return (
            <button
              key={opt.id}
              type="button"
              onClick={() => {
                onMethodChange(opt.id);
                setSessionError(null);
              }}
              className={`rounded-xl border px-2.5 py-2 text-left transition cursor-pointer ${
                active
                  ? 'border-sky-400 bg-sky-500/15 text-white'
                  : 'border-slate-800 bg-slate-900 text-slate-300 hover:border-slate-600'
              }`}
            >
              <div className="flex items-center gap-1.5 text-[11px] font-black">
                <span className={active ? 'text-sky-400' : 'text-slate-400'}>{opt.icon}</span>
                <span className="truncate">{opt.label}</span>
              </div>
              <p className="mt-0.5 text-[10px] text-slate-400 truncate">{opt.shortHint}</p>
            </button>
          );
        })}
      </div>

      {/* Method 1: On-screen touch signature */}
      {method === 'FIRMA_EN_PANTALLA' && (
        <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-3">
          <SignaturePadCanvas
            value={firmaDataUrl}
            onChange={(url) => {
              onFirmaDataUrlChange(url);
              if (url && !accepted) onAcceptedChange(true);
            }}
            label="Firma del acudiente en esta pantalla *"
            height={128}
            resetSignal={resetSignal}
          />
        </div>
      )}

      {/* Method 2: Mobile QR signature for desktop/PC operators */}
      {method === 'FIRMA_QR_MOVIL' && (
        <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-3 space-y-3">
          {isQrSigned ? (
            <div className="space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-xs font-black text-emerald-300">
                  <CheckCircle2 className="h-4 w-4 text-emerald-400" />
                  Firma previa recibida desde celular y sellada
                </span>
                <button
                  type="button"
                  onClick={() => handleGenerateSession('FIRMA_QR_MOVIL')}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1 text-[11px] font-bold text-slate-300 hover:border-sky-400 cursor-pointer"
                >
                  <RefreshCw className="h-3 w-3" />
                  Firmar de nuevo
                </button>
              </div>
              <div
                className="flex items-center justify-center rounded-xl border border-emerald-500/40 p-2"
                style={{ backgroundColor: '#ffffff' }}
              >
                <img
                  src={firmaDataUrl}
                  alt="Firma del acudiente recibida desde celular"
                  className="max-h-24 w-auto object-contain"
                />
              </div>
              {confirmedHash && (
                <p className="font-mono text-[10px] text-slate-400 truncate">
                  Sesión {consentSessionId} · SHA-256: {confirmedHash}
                </p>
              )}
            </div>
          ) : remoteSession && !sessionExpired ? (
            <div className="flex flex-col sm:flex-row items-center gap-4">
              <div
                className="shrink-0 rounded-2xl border border-slate-300 p-2.5"
                style={{ backgroundColor: '#ffffff' }}
              >
                <QRCodeSVG value={effectiveSignUrl} size={142} level="M" />
              </div>
              <div className="min-w-0 flex-1 space-y-2 text-xs">
                <p className="font-black text-white flex items-center gap-1.5">
                  <Loader2 className="h-3.5 w-3.5 animate-spin text-[#009FE3] shrink-0" />
                  Esperando firma previa desde el celular...
                </p>
                <p className="text-[11px] text-slate-300">
                  El acudiente escanea este QR con su cámara (o usa un móvil de mesa) para leer la
                  autorización y firmar con el dedo antes de validar los documentos del menor.
                </p>
                <div className="flex flex-wrap gap-1.5 pt-1">
                  <button
                    type="button"
                    disabled={manualPolling}
                    onClick={handleManualPoll}
                    className="inline-flex items-center gap-1 rounded-lg bg-[#009FE3] hover:bg-sky-400 disabled:opacity-60 px-2.5 py-1.5 text-[11px] font-black text-slate-950 cursor-pointer"
                  >
                    <RefreshCw className={`h-3 w-3 ${manualPolling ? 'animate-spin' : ''}`} />
                    Verificar firma
                  </button>
                  <button
                    type="button"
                    onClick={handleCopyUrl}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-[11px] font-bold text-slate-200 cursor-pointer"
                  >
                    <Copy className="h-3 w-3" />
                    {copiedLink ? '¡Copiado!' : 'Copiar enlace'}
                  </button>
                  <a
                    href={effectiveSignUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-[11px] font-bold text-sky-300"
                  >
                    <ExternalLink className="h-3 w-3" />
                    Abrir
                  </a>
                </div>
              </div>
            </div>
          ) : (
            <div className="flex flex-wrap items-center justify-between gap-3 text-xs">
              <div className="min-w-0 flex-1">
                <p className="font-bold text-white">
                  {sessionExpired
                    ? 'El QR anterior expiró (15 min)'
                    : '¿Inscribiendo desde un PC sin pantalla táctil?'}
                </p>
                <p className="text-[11px] text-slate-400">
                  Genera un QR temporal de un solo uso para que el acudiente firme con el dedo desde
                  un celular antes de escanear o validar los datos del menor.
                </p>
              </div>
              <button
                type="button"
                disabled={sessionLoading}
                onClick={() => handleGenerateSession('FIRMA_QR_MOVIL')}
                className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-[#16325C] hover:bg-blue-900 disabled:opacity-60 px-3.5 py-2 text-xs font-black text-white cursor-pointer"
              >
                {sessionLoading ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <QrCode className="h-4 w-4 text-[#EFC526]" />
                )}
                Generar QR de Firma
              </button>
            </div>
          )}

          {sessionError && (
            <div className="rounded-lg border border-rose-500/40 bg-rose-950/50 px-3 py-2 text-[11px] font-semibold text-rose-200 flex items-center gap-2">
              <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-rose-400" />
              <span>{sessionError}</span>
            </div>
          )}
        </div>
      )}

      {/* Method 3: Pre-authorization via Free Inbound 24h WhatsApp (BEFORE processing minor's docs!) */}
      {method === 'WHATSAPP_24H' && (
        <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-3 space-y-3">
          {isWaConfirmed ? (
            <div className="rounded-xl border border-emerald-500/45 bg-emerald-950/35 p-3 space-y-1.5 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 font-black text-emerald-300">
                  <CheckCircle2 className="h-4 w-4 text-emerald-400" />
                  ¡Autorización previa confirmada por WhatsApp!
                </span>
                <button
                  type="button"
                  onClick={() => handleGenerateSession('WHATSAPP_24H')}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-950 px-2 py-0.5 text-[10px] font-bold text-slate-300 cursor-pointer"
                >
                  <RefreshCw className="h-3 w-3" />
                  Nuevo QR
                </button>
              </div>
              <p className="text-[11px] text-slate-200">
                Confirmado desde{' '}
                <strong>
                  {/^\d{10,15}$/.test(waPreAuthPhone.trim())
                    ? `+${waPreAuthPhone.trim()}`
                    : `ID WhatsApp ${waPreAuthPhone.trim()}`}
                </strong>{' '}
                · ID Meta: <span className="font-mono">{waPreAuthMessageId}</span>. Ya puedes
                capturar y validar los documentos del deportista: al aprobar, le enviaremos
                automáticamente el <strong>Carné QR</strong> a este mismo WhatsApp sin costo ($0).
              </p>
              {confirmedHash && (
                <p className="font-mono text-[10px] text-slate-400 truncate">
                  Sello SHA-256: {confirmedHash}
                </p>
              )}
            </div>
          ) : remoteSession && !sessionExpired ? (
            <div className="flex flex-col sm:flex-row items-center gap-4">
              <div
                className="shrink-0 rounded-2xl border border-slate-300 p-2.5"
                style={{ backgroundColor: '#ffffff' }}
              >
                <QRCodeSVG value={effectiveWaUrl} size={146} level="M" />
              </div>
              <div className="min-w-0 flex-1 space-y-2 text-xs">
                <p className="font-black text-white flex items-center gap-1.5">
                  <Loader2 className="h-3.5 w-3.5 animate-spin text-emerald-400 shrink-0" />
                  Esperando envío de AUTORIZO {remoteSession.waCode}...
                </p>
                <p className="text-[11px] text-slate-300">
                  El acudiente escanea este QR con su celular y pulsa <strong>Enviar</strong> en
                  WhatsApp (<code className="font-mono font-bold">AUTORIZO {remoteSession.waCode}</code>
                  ). Al confirmar se habilita la validación IA y queda abierta la ventana gratuita
                  de 24h ($0) para entregarle el Carné QR automáticamente.
                </p>
                <div className="flex flex-wrap gap-1.5 pt-1">
                  <button
                    type="button"
                    disabled={manualPolling}
                    onClick={handleManualPoll}
                    className="inline-flex items-center gap-1 rounded-lg bg-[#009FE3] hover:bg-sky-400 disabled:opacity-60 px-2.5 py-1.5 text-[11px] font-black text-slate-950 cursor-pointer"
                  >
                    <RefreshCw className={`h-3 w-3 ${manualPolling ? 'animate-spin' : ''}`} />
                    Verificar WhatsApp
                  </button>
                  <a
                    href={effectiveWaUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 px-2.5 py-1.5 text-[11px] font-black text-white"
                  >
                    <MessageCircle className="h-3.5 w-3.5" />
                    Abrir WhatsApp
                  </a>
                  <button
                    type="button"
                    onClick={handleCopyUrl}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-[11px] font-bold text-slate-200 cursor-pointer"
                  >
                    <Copy className="h-3 w-3" />
                    {copiedLink ? '¡Copiado!' : 'Copiar enlace'}
                  </button>
                </div>
              </div>
            </div>
          ) : (
            <div className="flex flex-wrap items-center justify-between gap-3 text-xs">
              <div className="min-w-0 flex-1">
                <p className="font-bold text-white">
                  {sessionExpired
                    ? 'El código QR anterior expiró (15 min)'
                    : 'Autorización previa gratuita por WhatsApp (ventana 24h · $0)'}
                </p>
                <p className="text-[11px] text-slate-400">
                  Genera un QR con código único{' '}
                  <code className="font-mono">AUTORIZO RP-XXXXXX</code>. El acudiente lo envía antes
                  de procesar los documentos del menor y recibe el Carné QR automáticamente al
                  finalizar.
                </p>
              </div>
              <button
                type="button"
                disabled={sessionLoading}
                onClick={() => handleGenerateSession('WHATSAPP_24H')}
                className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-60 px-3.5 py-2 text-xs font-black text-white cursor-pointer"
              >
                {sessionLoading ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <MessageCircle className="h-4 w-4" />
                )}
                Generar QR WhatsApp ($0)
              </button>
            </div>
          )}

          {sessionError && (
            <div className="rounded-lg border border-rose-500/40 bg-rose-950/50 px-3 py-2 text-[11px] font-semibold text-rose-200 flex items-center gap-2">
              <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-rose-400" />
              <span>{sessionError}</span>
            </div>
          )}
        </div>
      )}

      {/* Honest Operator Certification Checkbox */}
      <label className="flex items-start gap-2.5 rounded-xl border border-slate-800 bg-slate-900/70 p-2.5 text-xs text-slate-300 cursor-pointer">
        <input
          type="checkbox"
          checked={accepted}
          onChange={(e) => onAcceptedChange(e.target.checked)}
          className="mt-0.5 h-4 w-4 rounded border-slate-600 accent-emerald-500"
        />
        <span>{checkboxCopy}</span>
      </label>
    </div>
  );
};
