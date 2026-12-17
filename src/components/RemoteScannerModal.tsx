import React, { useCallback, useEffect, useRef, useState } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import {
  AlertTriangle,
  Camera,
  Check,
  CheckCircle2,
  Copy,
  CreditCard,
  FileText,
  Layers,
  Loader2,
  RefreshCw,
  ScanLine,
  Smartphone,
  Unlink,
  Wifi,
  WifiOff,
  X,
} from 'lucide-react';
import { ApiError, apiClient } from '../services/apiClient';
import {
  CreateScannerStationResponse,
  OperatorScannerJobView,
  OperatorScannerStationStatus,
  ScannerOperatorAction,
  ScannerTarget,
} from '../types/rionegroPlay';
import { CameraCaptureResult } from './CameraCaptureModal';

interface RemoteScannerModalProps {
  isOpen: boolean;
  mode: 'PAIR' | 'SCAN';
  station: CreateScannerStationResponse | null;
  stationStatus: OperatorScannerStationStatus | null;
  target: ScannerTarget;
  onClose: () => void;
  onConfirm: (result: CameraCaptureResult) => void;
  onFallbackLocalCamera: () => void;
  onRegenerateStation: () => Promise<void>;
  onUnpairStation: () => Promise<void>;
  onStationInvalid: () => void;
  onStatusUpdated: (status: OperatorScannerStationStatus) => void;
}

interface CachedPreviewFrame {
  frameVersion: number;
  dataUrl: string;
  sidesCount: number;
  sizeKb: number | null;
}

function buildResultFromPreview(
  target: ScannerTarget,
  preview: CachedPreviewFrame
): CameraCaptureResult {
  const base64Data = preview.dataUrl.split(',')[1] || '';
  const sidesCount: 1 | 2 = preview.sidesCount === 2 ? 2 : 1;
  const filename =
    target === 'GUARDIAN_ID'
      ? sidesCount === 2
        ? 'cedula-acudiente-3d-frente-reverso.jpg'
        : 'cedula-acudiente-3d.jpg'
      : target === 'IDENTITY'
      ? sidesCount === 2
        ? 'documento-identidad-3d-frente-reverso.jpg'
        : 'documento-identidad-3d.jpg'
      : 'certificado-eps-3d.jpg';

  const approxKb =
    preview.sizeKb && preview.sizeKb > 0
      ? preview.sizeKb
      : Math.max(1, Math.round((base64Data.length * 3) / 4 / 1024));

  return {
    dataUrl: preview.dataUrl,
    base64Data,
    mimeType: 'image/jpeg',
    sizeKb: approxKb,
    filename,
    sidesCount,
  };
}

function targetMeta(target: ScannerTarget): { title: string; subtitle: string; badge: string } {
  switch (target) {
    case 'GUARDIAN_ID':
      return {
        title: 'Escáner 3D • Cédula del Acudiente',
        subtitle: 'Alinea la cédula contra la escuadra L de la base del soporte',
        badge: 'CÉDULA ACUDIENTE (IA)',
      };
    case 'IDENTITY':
      return {
        title: 'Escáner 3D • Documento Deportista',
        subtitle: 'TI / RC / PPT • Soporta anverso + reverso unidos en 1 imagen',
        badge: 'DOCUMENTO TI / RC',
      };
    case 'EPS':
      return {
        title: 'Escáner 3D • Certificado / Carné EPS',
        subtitle: 'Coloca el carné o pantalla de consulta EPS bajo el soporte',
        badge: 'CERTIFICADO EPS',
      };
  }
}

export const RemoteScannerModal: React.FC<RemoteScannerModalProps> = ({
  isOpen,
  mode,
  station,
  stationStatus,
  target,
  onClose,
  onConfirm,
  onFallbackLocalCamera,
  onRegenerateStation,
  onUnpairStation,
  onStationInvalid,
  onStatusUpdated,
}) => {
  const [copiedLink, setCopiedLink] = useState(false);
  const [regenerating, setRegenerating] = useState(false);

  const [jobStarting, setJobStarting] = useState(false);
  const [commandBusy, setCommandBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [activeJob, setActiveJob] = useState<OperatorScannerJobView | null>(null);
  const [cachedPreview, setCachedPreview] = useState<CachedPreviewFrame | null>(null);

  const knownFrameVersionRef = useRef<number | null>(null);
  const previewRef = useRef<CachedPreviewFrame | null>(null);
  const deliveredJobIdRef = useRef<string>('');
  const activeJobIdRef = useRef<string>('');
  activeJobIdRef.current = activeJob?.jobId || '';

  const pairUrl = station
    ? `${window.location.origin}/?escaner=${encodeURIComponent(station.stationId)}&t=${encodeURIComponent(station.pairToken)}`
    : '';
  const isLoopbackHost =
    typeof window !== 'undefined' &&
    /^(localhost|127\.0\.0\.1)$/i.test(window.location.hostname);

  const deliverAndAck = useCallback(
    async (job: OperatorScannerJobView, preview: CachedPreviewFrame) => {
      if (!station || deliveredJobIdRef.current === job.jobId) return;
      deliveredJobIdRef.current = job.jobId;
      const result = buildResultFromPreview(target, preview);
      try {
        await apiClient.ackScannerJob(station.stationId, station.operatorSecret, job.jobId);
      } catch {
        // best-effort ack
      }
      onConfirm(result);
    },
    [onConfirm, station, target]
  );

  // Start remote scan job when opening in SCAN mode
  useEffect(() => {
    if (!isOpen || mode !== 'SCAN' || !station) {
      return;
    }

    let cancelled = false;
    setErrorMsg(null);
    setActiveJob(null);
    setCachedPreview(null);
    knownFrameVersionRef.current = null;
    previewRef.current = null;
    deliveredJobIdRef.current = '';
    setJobStarting(true);

    const meta = targetMeta(target);
    apiClient
      .startScannerJob(station.stationId, station.operatorSecret, {
        target,
        label: meta.badge,
      })
      .then((status) => {
        if (cancelled) return;
        onStatusUpdated(status);
        setActiveJob(status.activeJob);
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        if (err instanceof ApiError && (err.status === 401 || err.status === 404)) {
          onStationInvalid();
          return;
        }
        setErrorMsg(
          err instanceof Error
            ? err.message
            : 'No se pudo iniciar la orden de escaneo en el soporte.'
        );
      })
      .finally(() => {
        if (!cancelled) setJobStarting(false);
      });

    return () => {
      cancelled = true;
    };
  }, [isOpen, mode, station, target, onStationInvalid, onStatusUpdated]);

  // Poll station status in both PAIR and SCAN modes while modal is open
  useEffect(() => {
    if (!isOpen || !station) return;
    let cancelled = false;
    let timerId: number | null = null;

    const pollIntervalMs = mode === 'SCAN' ? 900 : 1800;

    const poll = async () => {
      try {
        const status = await apiClient.getScannerStationStatus(
          station.stationId,
          station.operatorSecret,
          mode === 'SCAN' ? knownFrameVersionRef.current : null
        );
        if (cancelled) return;
        onStatusUpdated(status);

        if (mode === 'SCAN') {
          const job = status.activeJob;
          setActiveJob(job);

          if (job) {
            if (job.status === 'ARMED_FRONT') {
              previewRef.current = null;
              setCachedPreview(null);
            } else if (job.status === 'ARMED_BACK') {
              previewRef.current = null;
              setCachedPreview(null);
            }

            if (job.imageIncluded && job.imageDataUrl) {
              const nextPreview: CachedPreviewFrame = {
                frameVersion: job.frameVersion,
                dataUrl: job.imageDataUrl,
                sidesCount: job.sidesCount,
                sizeKb: job.sizeKb,
              };
              knownFrameVersionRef.current = job.frameVersion;
              previewRef.current = nextPreview;
              setCachedPreview(nextPreview);
            }

            if (
              job.status === 'READY_FOR_PC' &&
              previewRef.current &&
              previewRef.current.frameVersion === job.frameVersion
            ) {
              void deliverAndAck(job, previewRef.current);
              return;
            }
          }
        }
      } catch (err: unknown) {
        if (cancelled) return;
        if (err instanceof ApiError && (err.status === 401 || err.status === 404)) {
          onStationInvalid();
          return;
        }
      }
      if (!cancelled) {
        timerId = window.setTimeout(() => void poll(), pollIntervalMs);
      }
    };

    void poll();
    return () => {
      cancelled = true;
      if (timerId !== null) window.clearTimeout(timerId);
    };
  }, [isOpen, mode, station, deliverAndAck, onStationInvalid, onStatusUpdated]);

  const handleOperatorAction = useCallback(
    async (action: ScannerOperatorAction) => {
      if (!station || !activeJob || commandBusy) return;
      setErrorMsg(null);
      setCommandBusy(true);
      try {
        if (action === 'RETAKE_FRONT') {
          knownFrameVersionRef.current = null;
          previewRef.current = null;
          setCachedPreview(null);
        } else if (action === 'RETAKE_BACK' || action === 'ARM_BACK') {
          knownFrameVersionRef.current = null;
          previewRef.current = null;
          setCachedPreview(null);
        }
        const status = await apiClient.sendScannerOperatorCommand(
          station.stationId,
          station.operatorSecret,
          activeJob.jobId,
          action
        );
        onStatusUpdated(status);
        setActiveJob(status.activeJob);
      } catch (err: unknown) {
        setErrorMsg(
          err instanceof Error
            ? err.message
            : 'No se pudo enviar la orden al celular escáner.'
        );
      } finally {
        setCommandBusy(false);
      }
    },
    [activeJob, commandBusy, onStatusUpdated, station]
  );

  const handleClose = useCallback(() => {
    if (mode === 'SCAN' && station && activeJobIdRef.current && !deliveredJobIdRef.current) {
      void apiClient
        .sendScannerOperatorCommand(
          station.stationId,
          station.operatorSecret,
          activeJobIdRef.current,
          'CANCEL'
        )
        .catch(() => undefined);
    }
    onClose();
  }, [mode, onClose, station]);

  // Keyboard shortcut in SCAN mode: Space or Enter triggers Remote Shutter when armed
  useEffect(() => {
    if (!isOpen || mode !== 'SCAN') return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        handleClose();
        return;
      }
      if (
        (e.code === 'Space' || e.key === 'Enter') &&
        (activeJob?.status === 'ARMED_FRONT' || activeJob?.status === 'ARMED_BACK') &&
        !commandBusy &&
        !jobStarting
      ) {
        const tag = (e.target as HTMLElement | null)?.tagName;
        if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
        e.preventDefault();
        void handleOperatorAction('CAPTURE');
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, mode, activeJob?.status, commandBusy, jobStarting, handleOperatorAction, handleClose]);

  if (!isOpen || !station) return null;

  const meta = targetMeta(target);
  const mobileOnline = Boolean(stationStatus?.mobileOnline);
  const paired = Boolean(stationStatus?.paired);
  const shutterWaiting =
    activeJob &&
    activeJob.requestedShutterSeq > activeJob.capturedShutterSeq &&
    (activeJob.status === 'ARMED_FRONT' || activeJob.status === 'ARMED_BACK');

  return (
    <div
      className="fixed inset-0 z-[80] flex items-center justify-center bg-black/80 p-3 sm:p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-label={mode === 'PAIR' ? 'Vincular Escáner 3D' : meta.title}
    >
      <div className="my-auto w-full max-w-xl rounded-2xl border border-slate-700 bg-slate-900 text-slate-100 shadow-2xl overflow-hidden">
        {/* Header */}
        <div
          className="imer-solid-dark flex items-center justify-between gap-3 px-4 py-3.5 text-white"
          style={{ backgroundColor: '#16325C' }}
        >
          <div className="min-w-0">
            <div className="inline-flex items-center gap-1.5 text-[10px] font-black uppercase tracking-wider text-[#EFC526]">
              {mode === 'PAIR' ? (
                <Smartphone className="h-3.5 w-3.5" />
              ) : target === 'EPS' ? (
                <FileText className="h-3.5 w-3.5" />
              ) : (
                <CreditCard className="h-3.5 w-3.5" />
              )}
              <span>
                {mode === 'PAIR'
                  ? `ESTACIÓN ${station.stationCode} • SOPORTE CENITAL 3D`
                  : `${meta.badge} • ${station.stationCode}`}
              </span>
            </div>
            <h3 className="truncate text-sm font-black text-white">
              {mode === 'PAIR' ? 'Vincular Celular como Escáner 3D' : meta.title}
            </h3>
            <p className="truncate text-[11px] text-slate-200">
              {mode === 'PAIR'
                ? 'Escanea el QR con el celular del soporte o ingresa el código corto'
                : meta.subtitle}
            </p>
          </div>
          <button
            type="button"
            onClick={handleClose}
            className="shrink-0 rounded-lg bg-black/25 hover:bg-black/40 p-1.5 text-white cursor-pointer"
            aria-label="Cerrar modal escáner"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {mode === 'PAIR' ? (
          <div className="p-5 space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-12 gap-4 items-center">
              <div className="sm:col-span-5 flex flex-col items-center">
                <div
                  className="rounded-2xl border-2 border-slate-200 p-3 shadow-md"
                  style={{ backgroundColor: '#ffffff' }}
                >
                  <QRCodeSVG value={pairUrl} size={168} level="M" />
                </div>
              </div>

              <div className="sm:col-span-7 space-y-3">
                <div className="rounded-xl border border-slate-700 bg-slate-950 p-3 text-center">
                  <span className="block text-[10px] font-bold uppercase tracking-wider text-slate-400">
                    Código manual de estación
                  </span>
                  <span className="mt-1 block text-2xl font-mono font-black tracking-widest text-[#EFC526]">
                    {station.stationCode}
                  </span>
                </div>

                <div
                  className={`rounded-xl border px-3 py-2.5 text-xs flex items-center gap-2 ${
                    paired && mobileOnline
                      ? 'border-emerald-500/40 bg-emerald-950/40 text-emerald-200'
                      : paired
                      ? 'border-amber-500/40 bg-amber-950/40 text-amber-200'
                      : 'border-sky-500/40 bg-sky-950/35 text-sky-200'
                  }`}
                >
                  {paired && mobileOnline ? (
                    <>
                      <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
                      <span>
                        <strong>¡Celular vinculado y en línea!</strong> Déjalo en el soporte 3D y cierra esta ventana para empezar a escanear.
                      </span>
                    </>
                  ) : paired ? (
                    <>
                      <WifiOff className="h-4 w-4 shrink-0 text-amber-400" />
                      <span>
                        Celular vinculado pero en segundo plano. Abre la pestaña del Modo Escáner en el móvil.
                      </span>
                    </>
                  ) : (
                    <>
                      <Loader2 className="h-4 w-4 shrink-0 animate-spin text-sky-400" />
                      <span>
                        Esperando que el celular escanee este QR o ingrese{' '}
                        <strong className="font-mono">{station.stationCode}</strong>...
                      </span>
                    </>
                  )}
                </div>

                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      void navigator.clipboard?.writeText(pairUrl);
                      setCopiedLink(true);
                      window.setTimeout(() => setCopiedLink(false), 1800);
                    }}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-950 hover:border-sky-400 px-3 py-1.5 text-[11px] font-bold text-slate-200 cursor-pointer"
                  >
                    {copiedLink ? (
                      <Check className="h-3.5 w-3.5 text-emerald-400" />
                    ) : (
                      <Copy className="h-3.5 w-3.5 text-sky-400" />
                    )}
                    {copiedLink ? 'Enlace copiado' : 'Copiar enlace QR'}
                  </button>

                  <button
                    type="button"
                    disabled={regenerating}
                    onClick={async () => {
                      setRegenerating(true);
                      try {
                        await onRegenerateStation();
                      } finally {
                        setRegenerating(false);
                      }
                    }}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-950 hover:border-amber-400 px-3 py-1.5 text-[11px] font-bold text-slate-300 cursor-pointer disabled:opacity-50"
                  >
                    <RefreshCw className={`h-3.5 w-3.5 ${regenerating ? 'animate-spin' : ''}`} />
                    Nuevo código
                  </button>

                  {paired && (
                    <button
                      type="button"
                      onClick={() => void onUnpairStation()}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-rose-500/40 bg-rose-950/40 hover:bg-rose-900/50 px-3 py-1.5 text-[11px] font-bold text-rose-300 cursor-pointer"
                    >
                      <Unlink className="h-3.5 w-3.5" />
                      Desvincular
                    </button>
                  )}
                </div>
              </div>
            </div>

            {isLoopbackHost && (
              <div className="rounded-xl border border-amber-500/40 bg-amber-950/35 px-3 py-2 text-[11px] text-amber-200 flex items-start gap-2">
                <AlertTriangle className="h-4 w-4 shrink-0 text-amber-400 mt-0.5" />
                <span>
                  El navegador del PC está abierto en <strong>localhost</strong>. Para escanear este QR desde el celular en la misma Wi-Fi, abre la app en el PC usando la dirección <strong>Network</strong> (<code className="font-mono">https://192.168.x.x:5173</code>).
                </span>
              </div>
            )}

            <div className="flex items-center justify-end gap-2 border-t border-slate-800 pt-3">
              <button
                type="button"
                onClick={handleClose}
                className={`rounded-xl px-4 py-2 text-xs font-black cursor-pointer ${
                  paired && mobileOnline
                    ? 'bg-emerald-600 hover:bg-emerald-500 text-white'
                    : 'border border-slate-700 bg-slate-950 text-slate-200'
                }`}
              >
                {paired && mobileOnline ? 'Listo, ir al formulario' : 'Cerrar'}
              </button>
            </div>
          </div>
        ) : (
          <div className="p-5 space-y-4">
            {/* Connection strip */}
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-800 bg-slate-950 px-3 py-2 text-xs">
              <span
                className={`inline-flex items-center gap-1.5 font-bold ${
                  mobileOnline ? 'text-emerald-300' : 'text-amber-300'
                }`}
              >
                {mobileOnline ? (
                  <Wifi className="h-3.5 w-3.5 text-emerald-400" />
                ) : (
                  <WifiOff className="h-3.5 w-3.5 text-amber-400" />
                )}
                {mobileOnline
                  ? 'Soporte 3D conectado y en espera de disparo'
                  : 'Sin latido reciente del celular — verifica pantalla encendida'}
              </span>
              <button
                type="button"
                onClick={() => {
                  handleClose();
                  onFallbackLocalCamera();
                }}
                className="text-[11px] font-bold text-sky-400 hover:underline cursor-pointer"
              >
                Usar cámara de este PC
              </button>
            </div>

            {errorMsg && (
              <div className="rounded-xl border border-rose-500/40 bg-rose-950/60 p-3 text-xs font-semibold text-rose-200 flex items-center gap-2">
                <AlertTriangle className="h-4 w-4 shrink-0 text-rose-400" />
                <span>{errorMsg}</span>
              </div>
            )}

            {jobStarting || !activeJob ? (
              <div className="rounded-2xl border border-slate-800 bg-slate-950 p-8 flex flex-col items-center justify-center gap-2 text-xs font-bold text-slate-300">
                <Loader2 className="h-7 w-7 animate-spin text-[#009FE3]" />
                Activando cámara en el celular del soporte 3D...
              </div>
            ) : activeJob.status === 'ARMED_FRONT' || activeJob.status === 'ARMED_BACK' ? (
              <div className="rounded-2xl border border-slate-800 bg-slate-950 p-5 text-center space-y-4">
                <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-[#009FE3]/15 border border-[#009FE3]/40 text-[#009FE3]">
                  <ScanLine className="h-7 w-7" />
                </div>
                <div className="space-y-1">
                  <h4 className="text-sm font-black text-white">
                    {activeJob.status === 'ARMED_BACK'
                      ? 'Paso 2: Voltea el documento al REVERSO'
                      : 'Paso 1: Coloca el ANVERSO en la escuadra "L"'}
                  </h4>
                  <p className="text-xs text-slate-400">
                    Dispara desde aquí (sin tocar ni vibrar el celular) o presiona{' '}
                    <strong>Capturar</strong> en la pantalla del móvil.
                  </p>
                </div>

                <button
                  type="button"
                  disabled={!mobileOnline || commandBusy || Boolean(shutterWaiting)}
                  onClick={() => void handleOperatorAction('CAPTURE')}
                  className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-[#009FE3] hover:bg-sky-400 disabled:opacity-50 px-5 py-3.5 text-sm font-black text-slate-950 cursor-pointer shadow-lg"
                >
                  {commandBusy || shutterWaiting ? (
                    <Loader2 className="h-5 w-5 animate-spin" />
                  ) : (
                    <Camera className="h-5 w-5" />
                  )}
                  {shutterWaiting
                    ? 'Capturando en soporte 3D...'
                    : activeJob.status === 'ARMED_BACK'
                    ? 'Capturar REVERSO ahora (Remoto)'
                    : 'Capturar ANVERSO ahora (Remoto)'}
                </button>
                <p className="text-[10px] text-slate-500">
                  Atajo de teclado: presiona <kbd className="rounded border border-slate-700 px-1.5 py-0.5 text-slate-300">Espacio</kbd> para disparar
                </p>
              </div>
            ) : (
              <div className="space-y-3">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-black text-emerald-300 flex items-center gap-1.5">
                    <CheckCircle2 className="h-4 w-4" />
                    {activeJob.status === 'PREVIEW_BOTH'
                      ? 'Anverso + Reverso capturados y unidos'
                      : 'Vista previa recibida del soporte 3D'}
                  </span>
                  {cachedPreview?.sizeKb && (
                    <span className="font-mono text-[11px] text-slate-400">
                      {cachedPreview.sizeKb} KB JPEG
                    </span>
                  )}
                </div>

                <div
                  className="rounded-xl border border-slate-800 p-3 flex items-center justify-center min-h-[220px]"
                  style={{ backgroundColor: '#020617' }}
                >
                  {cachedPreview?.dataUrl ? (
                    <img
                      src={cachedPreview.dataUrl}
                      alt="Vista previa recibida del escáner 3D"
                      className="max-h-[340px] w-auto rounded-lg object-contain"
                    />
                  ) : (
                    <div className="flex items-center gap-2 text-xs text-slate-400">
                      <Loader2 className="h-4 w-4 animate-spin text-sky-400" />
                      Descargando captura optimizada...
                    </div>
                  )}
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      disabled={commandBusy}
                      onClick={() =>
                        void handleOperatorAction(
                          activeJob.status === 'PREVIEW_BOTH' ? 'RETAKE_BACK' : 'RETAKE_FRONT'
                        )
                      }
                      className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-950 hover:border-amber-400 px-3 py-2 text-xs font-bold text-slate-200 cursor-pointer disabled:opacity-50"
                    >
                      <RefreshCw className="h-3.5 w-3.5" />
                      {activeJob.status === 'PREVIEW_BOTH' ? 'Repetir Reverso' : 'Repetir Anverso'}
                    </button>

                    {activeJob.status === 'PREVIEW_FRONT' && (
                      <button
                        type="button"
                        disabled={commandBusy || !cachedPreview}
                        onClick={() => void handleOperatorAction('ARM_BACK')}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-[#16325C] hover:bg-blue-900 px-3.5 py-2 text-xs font-black text-white cursor-pointer disabled:opacity-50"
                      >
                        <Layers className="h-3.5 w-3.5 text-[#EFC526]" />
                        + Voltear y capturar Reverso
                      </button>
                    )}

                    {activeJob.status === 'PREVIEW_BOTH' && (
                      <button
                        type="button"
                        disabled={commandBusy}
                        onClick={() => void handleOperatorAction('RETAKE_FRONT')}
                        className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-950 hover:border-rose-400 px-3 py-2 text-xs font-bold text-slate-300 cursor-pointer disabled:opacity-50"
                      >
                        Reiniciar ambas caras
                      </button>
                    )}
                  </div>

                  <button
                    type="button"
                    disabled={commandBusy || !cachedPreview}
                    onClick={() => {
                      if (cachedPreview) {
                        void deliverAndAck(activeJob, cachedPreview);
                      }
                    }}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 px-4 py-2 text-xs font-black text-white cursor-pointer"
                  >
                    <Check className="h-4 w-4" />
                    {activeJob.status === 'PREVIEW_BOTH'
                      ? 'Confirmar Frente + Reverso'
                      : 'Usar este documento'}
                  </button>
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
