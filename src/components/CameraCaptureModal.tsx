import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  Camera,
  Check,
  CreditCard,
  FileText,
  Flashlight,
  FlashlightOff,
  Loader2,
  RefreshCw,
  RotateCw,
  ScanLine,
  ShieldCheck,
  SwitchCamera,
  User,
  X,
} from 'lucide-react';
import {
  compressDocumentImage,
  compressPortraitDataUrl,
  mergeDocumentSides,
  rotateImageDataUrl90,
} from '../utils/imageCompress';

export type CameraCaptureMode = 'IDENTITY' | 'EPS' | 'PORTRAIT';

export interface CameraCaptureResult {
  dataUrl: string;
  base64Data: string;
  mimeType: 'image/jpeg';
  sizeKb: number;
  filename: string;
  sidesCount?: 1 | 2;
}

interface CameraCaptureModalProps {
  isOpen: boolean;
  mode: CameraCaptureMode;
  onClose: () => void;
  onConfirm: (result: CameraCaptureResult) => void;
}

type ModalStage = 'live' | 'preview-single' | 'preview-both';
type CaptureSide = 'front' | 'back';
type IdentityGuideShape = 'card' | 'page';

interface ModeCopy {
  title: string;
  subtitle: string;
  liveHint: string;
  confirmSingleLabel: string;
  accentBadge: string;
}

const MODE_COPY: Record<CameraCaptureMode, ModeCopy> = {
  IDENTITY: {
    title: 'Escanear Documento de Identidad',
    subtitle: 'Tarjeta de Identidad (TI), Registro Civil (RC), Cédula o PPT',
    liveHint: 'Enfoca el documento completo con buena luz y evita reflejos sobre el plástico.',
    confirmSingleLabel: 'Usar solo esta cara',
    accentBadge: 'DOCUMENTO TI / RC',
  },
  EPS: {
    title: 'Escanear Certificado EPS / ADRES',
    subtitle: 'Hoja impresa, carné EPS o pantalla del celular del acudiente',
    liveHint: 'Asegúrate de que el nombre del deportista, la EPS y el estado ACTIVO sean legibles.',
    confirmSingleLabel: 'Usar certificado EPS',
    accentBadge: 'CERTIFICADO EPS',
  },
  PORTRAIT: {
    title: 'Tomar Fotografía del Deportista',
    subtitle: 'Foto retrato cuadrada 1:1 para el Carné QR oficial',
    liveHint: 'Centra el rostro y los hombros dentro del recuadro con buena iluminación frontal.',
    confirmSingleLabel: 'Usar fotografía en Carné',
    accentBadge: 'RETRATO CARNÉ QR',
  },
};

export const CameraCaptureModal: React.FC<CameraCaptureModalProps> = ({
  isOpen,
  mode,
  onClose,
  onConfirm,
}) => {
  const [stage, setStage] = useState<ModalStage>('live');
  const [capturingSide, setCapturingSide] = useState<CaptureSide>('front');
  const [identityGuide, setIdentityGuide] = useState<IdentityGuideShape>('card');

  const [facingMode, setFacingMode] = useState<'environment' | 'user'>('environment');
  const [activeFacingMode, setActiveFacingMode] = useState<'environment' | 'user'>('environment');
  const [videoDevices, setVideoDevices] = useState<MediaDeviceInfo[]>([]);
  const [selectedDeviceId, setSelectedDeviceId] = useState<string>('');
  const [cameraRetryNonce, setCameraRetryNonce] = useState(0);

  const [cameraStarting, setCameraStarting] = useState(false);
  const [cameraReady, setCameraReady] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [torchSupported, setTorchSupported] = useState(false);
  const [torchOn, setTorchOn] = useState(false);

  const [frontDataUrl, setFrontDataUrl] = useState<string>('');
  const [backDataUrl, setBackDataUrl] = useState<string>('');
  const [portraitSizeKb, setPortraitSizeKb] = useState<number | null>(null);
  const [processing, setProcessing] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const nativeFallbackInputRef = useRef<HTMLInputElement | null>(null);

  const copy = MODE_COPY[mode];

  const stopCamera = useCallback(() => {
    const activeStream = streamRef.current;
    if (activeStream) {
      activeStream.getTracks().forEach((track) => {
        try {
          track.stop();
        } catch {
          // ignore track stop failure
        }
      });
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setCameraReady(false);
    setTorchSupported(false);
    setTorchOn(false);
  }, []);

  // Reset modal internal state whenever opened or mode switches
  useEffect(() => {
    if (!isOpen) {
      stopCamera();
      return;
    }
    setStage('live');
    setCapturingSide('front');
    setIdentityGuide('card');
    setFacingMode('environment');
    setSelectedDeviceId('');
    setFrontDataUrl('');
    setBackDataUrl('');
    setPortraitSizeKb(null);
    setCameraError(null);
    setActionError(null);
    setProcessing(false);
  }, [isOpen, mode, stopCamera]);

  // Close on Escape key
  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !processing) {
        stopCamera();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose, processing, stopCamera]);

  // Manage live camera MediaStream lifecycle
  useEffect(() => {
    if (!isOpen || stage !== 'live') {
      stopCamera();
      return;
    }

    let cancelled = false;

    const startStream = async () => {
      stopCamera();
      setCameraStarting(true);
      setCameraError(null);

      if (typeof window === 'undefined' || !window.isSecureContext) {
        setCameraStarting(false);
        setCameraError(
          'La cámara en vivo requiere conexión segura HTTPS (o localhost). Usa el botón "Cámara nativa / galería" abajo como alternativa.'
        );
        return;
      }

      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        setCameraStarting(false);
        setCameraError(
          'Este navegador no expone cámara en vivo directa. Usa "Cámara nativa / galería" para capturar la foto.'
        );
        return;
      }

      const tryConstraints = async (): Promise<MediaStream> => {
        const primaryVideo: MediaTrackConstraints = selectedDeviceId
          ? {
              deviceId: { exact: selectedDeviceId },
              width: { ideal: 1920 },
              height: { ideal: 1080 },
            }
          : {
              facingMode: { ideal: facingMode },
              width: { ideal: 1920 },
              height: { ideal: 1080 },
            };

        try {
          return await navigator.mediaDevices.getUserMedia({
            video: primaryVideo,
            audio: false,
          });
        } catch (err: unknown) {
          const errName = err instanceof Error ? err.name : '';
          if (
            errName === 'OverconstrainedError' ||
            errName === 'ConstraintNotSatisfiedError' ||
            errName === 'NotFoundError'
          ) {
            try {
              return await navigator.mediaDevices.getUserMedia({
                video: { facingMode: { ideal: facingMode } },
                audio: false,
              });
            } catch {
              return await navigator.mediaDevices.getUserMedia({
                video: true,
                audio: false,
              });
            }
          }
          throw err;
        }
      };

      try {
        const stream = await tryConstraints();
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }

        streamRef.current = stream;

        const track = stream.getVideoTracks()[0];
        if (track && typeof track.getSettings === 'function') {
          const settingsFacing = track.getSettings().facingMode;
          if (settingsFacing === 'user' || settingsFacing === 'environment') {
            setActiveFacingMode(settingsFacing);
          } else {
            setActiveFacingMode(facingMode);
          }
        } else {
          setActiveFacingMode(facingMode);
        }
        if (track && typeof track.getCapabilities === 'function') {
          try {
            const caps = track.getCapabilities() as { torch?: boolean };
            setTorchSupported(Boolean(caps?.torch));
          } catch {
            setTorchSupported(false);
          }
        }

        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          try {
            await videoRef.current.play();
          } catch {
            // Autoplay promise may reject silently until metadata loads
          }
        }

        if (navigator.mediaDevices.enumerateDevices) {
          try {
            const devices = await navigator.mediaDevices.enumerateDevices();
            if (!cancelled) {
              setVideoDevices(devices.filter((d) => d.kind === 'videoinput'));
            }
          } catch {
            // Device enumeration optional
          }
        }

        if (!cancelled) {
          setCameraReady(true);
        }
      } catch (err: unknown) {
        if (cancelled) return;
        const errName = err instanceof Error ? err.name : '';
        if (errName === 'NotAllowedError' || errName === 'PermissionDeniedError') {
          setCameraError(
            'Permiso de cámara denegado. Habilita el acceso a la cámara en tu navegador o usa el botón "Cámara nativa / galería".'
          );
        } else if (errName === 'NotFoundError' || errName === 'DevicesNotFoundError') {
          setCameraError(
            'No se detectó ninguna cámara disponible en este dispositivo. Puedes usar "Cámara nativa / galería" o subir un archivo.'
          );
        } else if (errName === 'NotReadableError' || errName === 'TrackStartError') {
          setCameraError(
            'La cámara está siendo usada por otra aplicación. Ciérrala y presiona "Reintentar", o usa "Cámara nativa / galería".'
          );
        } else {
          setCameraError(
            'No fue posible iniciar la cámara en vivo. Puedes reintentar o usar "Cámara nativa / galería".'
          );
        }
      } finally {
        if (!cancelled) {
          setCameraStarting(false);
        }
      }
    };

    void startStream();

    return () => {
      cancelled = true;
      stopCamera();
    };
  }, [isOpen, stage, facingMode, selectedDeviceId, cameraRetryNonce, stopCamera]);

  const handleToggleTorch = async () => {
    const track = streamRef.current?.getVideoTracks()[0];
    if (!track || !torchSupported) return;
    const nextState = !torchOn;
    try {
      await track.applyConstraints({
        advanced: [{ torch: nextState } as MediaTrackConstraintSet],
      });
      setTorchOn(nextState);
    } catch {
      setTorchSupported(false);
    }
  };

  const handleSwitchCamera = () => {
    setActionError(null);
    const hasRearAndFrontLabels =
      videoDevices.some((d) => /back|rear|trasera|environment/i.test(d.label)) &&
      videoDevices.some((d) => /front|user|frontal|facetime/i.test(d.label));

    // On multi-lens phones (wide/macro/ultrawide), flip facingMode cleanly instead of cycling rear lenses
    if (hasRearAndFrontLabels || videoDevices.length < 2) {
      setSelectedDeviceId('');
      setFacingMode((prev) => (prev === 'environment' ? 'user' : 'environment'));
      return;
    }

    // On desktops/laptops with multiple webcams (integrated + USB), cycle explicit deviceId
    const currentTrackId = streamRef.current?.getVideoTracks()[0]?.getSettings?.().deviceId;
    const currentIdx = videoDevices.findIndex(
      (d) => d.deviceId === (selectedDeviceId || currentTrackId)
    );
    const nextDevice = videoDevices[(currentIdx + 1) % videoDevices.length];
    if (nextDevice?.deviceId) {
      setSelectedDeviceId(nextDevice.deviceId);
      return;
    }
    setSelectedDeviceId('');
    setFacingMode((prev) => (prev === 'environment' ? 'user' : 'environment'));
  };

  const handleCapturedImageDataUrl = async (rawDataUrl: string) => {
    setActionError(null);
    setProcessing(true);
    try {
      if (mode === 'PORTRAIT') {
        const compressed = await compressPortraitDataUrl(rawDataUrl);
        setFrontDataUrl(compressed.dataUrl);
        setPortraitSizeKb(compressed.sizeKb);
        setStage('preview-single');
        return;
      }

      const compressedDoc = await compressDocumentImage(rawDataUrl, {
        maxDimension: 1600,
        quality: 0.86,
      });

      if (mode === 'IDENTITY' && capturingSide === 'back') {
        setBackDataUrl(compressedDoc.dataUrl);
        setStage('preview-both');
      } else {
        setFrontDataUrl(compressedDoc.dataUrl);
        setStage(backDataUrl ? 'preview-both' : 'preview-single');
      }
    } catch (err: unknown) {
      setActionError(
        err instanceof Error ? err.message : 'No se pudo procesar la captura de cámara.'
      );
    } finally {
      setProcessing(false);
    }
  };

  const handleSnapPhoto = async () => {
    const video = videoRef.current;
    if (!video || !video.videoWidth || !video.videoHeight) {
      setActionError('Espera un instante a que la cámara termine de enfocar.');
      return;
    }

    const vw = video.videoWidth;
    const vh = video.videoHeight;
    const canvas = document.createElement('canvas');

    if (mode === 'PORTRAIT') {
      // Exact centered square crop matching the 1:1 viewfinder
      const side = Math.min(vw, vh);
      const sx = Math.max(0, Math.floor((vw - side) / 2));
      const sy = Math.max(0, Math.floor((vh - side) / 2));
      const outSide = Math.min(side, 720);
      canvas.width = outSide;
      canvas.height = outSide;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        setActionError('No se pudo capturar el fotograma de la cámara.');
        return;
      }
      ctx.drawImage(video, sx, sy, side, side, 0, 0, outSide, outSide);
    } else {
      // Full-frame capture for documents so corners/digits are never clipped
      const maxDim = 1800;
      const scale = Math.max(vw, vh) > maxDim ? maxDim / Math.max(vw, vh) : 1;
      canvas.width = Math.max(1, Math.round(vw * scale));
      canvas.height = Math.max(1, Math.round(vh * scale));
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        setActionError('No se pudo capturar el fotograma de la cámara.');
        return;
      }
      ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    }

    const rawDataUrl = canvas.toDataURL('image/jpeg', 0.92);
    await handleCapturedImageDataUrl(rawDataUrl);
  };

  const handleNativeFallbackChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setActionError(null);
    setProcessing(true);
    try {
      const objectUrl = URL.createObjectURL(file);
      try {
        if (mode === 'PORTRAIT') {
          const compressed = await compressPortraitDataUrl(objectUrl);
          setFrontDataUrl(compressed.dataUrl);
          setPortraitSizeKb(compressed.sizeKb);
          setStage('preview-single');
        } else {
          const compressedDoc = await compressDocumentImage(file, {
            maxDimension: 1600,
            quality: 0.86,
          });
          if (mode === 'IDENTITY' && capturingSide === 'back') {
            setBackDataUrl(compressedDoc.dataUrl);
            setStage('preview-both');
          } else {
            setFrontDataUrl(compressedDoc.dataUrl);
            setStage(backDataUrl ? 'preview-both' : 'preview-single');
          }
        }
      } finally {
        URL.revokeObjectURL(objectUrl);
      }
    } catch (err: unknown) {
      setActionError(
        err instanceof Error ? err.message : 'No se pudo procesar la foto seleccionada.'
      );
    } finally {
      setProcessing(false);
    }
  };

  const handleRotateSide = async (side: CaptureSide) => {
    const targetUrl = side === 'front' ? frontDataUrl : backDataUrl;
    if (!targetUrl || processing) return;
    setProcessing(true);
    setActionError(null);
    try {
      const rotated = await rotateImageDataUrl90(targetUrl);
      if (side === 'front') setFrontDataUrl(rotated);
      else setBackDataUrl(rotated);
    } catch (err: unknown) {
      setActionError(err instanceof Error ? err.message : 'No se pudo rotar la imagen.');
    } finally {
      setProcessing(false);
    }
  };

  const handleConfirmSingle = async () => {
    if (!frontDataUrl || processing) return;
    setProcessing(true);
    setActionError(null);
    try {
      if (mode === 'PORTRAIT') {
        const portrait = await compressPortraitDataUrl(frontDataUrl);
        stopCamera();
        onConfirm({
          dataUrl: portrait.dataUrl,
          base64Data: portrait.dataUrl.split(',')[1] || '',
          mimeType: 'image/jpeg',
          sizeKb: portrait.sizeKb,
          filename: 'foto-deportista-camara.jpg',
        });
        return;
      }

      const compressed = await compressDocumentImage(frontDataUrl, {
        maxDimension: 1600,
        quality: 0.86,
      });
      stopCamera();
      onConfirm({
        dataUrl: compressed.dataUrl,
        base64Data: compressed.base64Data,
        mimeType: 'image/jpeg',
        sizeKb: compressed.sizeKb,
        filename:
          mode === 'IDENTITY'
            ? 'documento-identidad-camara.jpg'
            : 'certificado-eps-camara.jpg',
        sidesCount: 1,
      });
    } catch (err: unknown) {
      setActionError(err instanceof Error ? err.message : 'Error preparando la captura.');
    } finally {
      setProcessing(false);
    }
  };

  const handleConfirmBothSides = async () => {
    if (!frontDataUrl || !backDataUrl || processing) return;
    setProcessing(true);
    setActionError(null);
    try {
      const merged = await mergeDocumentSides(frontDataUrl, backDataUrl);
      stopCamera();
      onConfirm({
        dataUrl: merged.dataUrl,
        base64Data: merged.base64Data,
        mimeType: 'image/jpeg',
        sizeKb: merged.sizeKb,
        filename: 'documento-identidad-frente-reverso.jpg',
        sidesCount: 2,
      });
    } catch (err: unknown) {
      setActionError(
        err instanceof Error ? err.message : 'No se pudieron unir ambas caras del documento.'
      );
    } finally {
      setProcessing(false);
    }
  };

  const handleClose = () => {
    if (processing) return;
    stopCamera();
    onClose();
  };

  if (!isOpen) return null;

  const isPortraitMirrored = mode === 'PORTRAIT' && activeFacingMode === 'user';

  return (
    <div
      className="fixed inset-0 z-[80] flex items-center justify-center bg-black/80 p-3 sm:p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-label={copy.title}
    >
      <input
        ref={nativeFallbackInputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp,image/*"
        capture={facingMode === 'user' ? 'user' : 'environment'}
        className="hidden"
        onChange={handleNativeFallbackChange}
      />

      <div className="my-auto w-full max-w-xl rounded-2xl border border-slate-700 bg-slate-900 text-slate-100 shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="imer-solid-dark flex items-center justify-between gap-3 bg-[#16325C] px-4 py-3.5 text-white">
          <div className="min-w-0">
            <div className="inline-flex items-center gap-1.5 text-[10px] font-black uppercase tracking-wider text-[#EFC526]">
              {mode === 'IDENTITY' ? (
                <CreditCard className="h-3.5 w-3.5" />
              ) : mode === 'EPS' ? (
                <FileText className="h-3.5 w-3.5" />
              ) : (
                <User className="h-3.5 w-3.5" />
              )}
              <span>
                {copy.accentBadge}
                {mode === 'IDENTITY' && stage === 'live'
                  ? capturingSide === 'front'
                    ? ' • PASO 1: FRENTE (ANVERSO)'
                    : ' • PASO 2: REVERSO (RESPALDO)'
                  : ''}
              </span>
            </div>
            <h3 className="truncate text-sm font-black text-white">{copy.title}</h3>
            <p className="truncate text-[11px] text-slate-200">{copy.subtitle}</p>
          </div>
          <button
            type="button"
            onClick={handleClose}
            disabled={processing}
            className="shrink-0 rounded-lg bg-black/25 hover:bg-black/40 p-1.5 text-white cursor-pointer disabled:opacity-50"
            aria-label="Cerrar cámara"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="p-4 space-y-3.5 max-h-[84vh] overflow-y-auto">
          {/* Mode-specific top helper bar when live */}
          {stage === 'live' && mode === 'IDENTITY' && (
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="inline-flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setIdentityGuide('card')}
                  className={`rounded-lg px-2.5 py-1 text-[11px] font-bold cursor-pointer transition ${
                    identityGuide === 'card'
                      ? 'bg-[#009FE3] text-slate-950'
                      : 'border border-slate-700 bg-slate-950 text-slate-300 hover:border-sky-400'
                  }`}
                >
                  Tarjeta (TI / CC)
                </button>
                <button
                  type="button"
                  onClick={() => setIdentityGuide('page')}
                  className={`rounded-lg px-2.5 py-1 text-[11px] font-bold cursor-pointer transition ${
                    identityGuide === 'page'
                      ? 'bg-[#009FE3] text-slate-950'
                      : 'border border-slate-700 bg-slate-950 text-slate-300 hover:border-sky-400'
                  }`}
                >
                  Hoja completa (RC)
                </button>
              </div>

              {capturingSide === 'back' && frontDataUrl && (
                <div className="flex items-center gap-2 rounded-lg border border-emerald-500/40 bg-emerald-950/35 px-2.5 py-1 text-[11px] font-bold text-emerald-300">
                  <img
                    src={frontDataUrl}
                    alt="Frente capturado"
                    className="h-6 w-9 rounded object-cover border border-emerald-400/50"
                  />
                  <span>Frente listo ✓</span>
                  <button
                    type="button"
                    onClick={() => setStage(backDataUrl ? 'preview-both' : 'preview-single')}
                    className="underline text-[10px] cursor-pointer"
                  >
                    Ver
                  </button>
                </div>
              )}
            </div>
          )}

          {/* LIVE CAMERA STAGE */}
          {stage === 'live' && (
            <>
              <div
                className={`imer-solid-dark relative mx-auto overflow-hidden rounded-2xl border border-slate-700 ${
                  mode === 'PORTRAIT'
                    ? 'aspect-square max-w-[340px] w-full'
                    : 'aspect-[4/3] w-full'
                }`}
                style={{ backgroundColor: '#020617' }}
              >
                <video
                  ref={videoRef}
                  autoPlay
                  playsInline
                  muted
                  onLoadedMetadata={() => setCameraReady(true)}
                  className={`h-full w-full object-cover ${
                    isPortraitMirrored ? '-scale-x-100' : ''
                  }`}
                />

                {/* Framing overlays */}
                {cameraReady && !cameraError && (
                  <div className="pointer-events-none absolute inset-0 flex items-center justify-center p-4">
                    {mode === 'PORTRAIT' ? (
                      <div className="relative h-full w-full rounded-2xl border-2 border-dashed border-[#EFC526]/85 flex flex-col items-center justify-center">
                        {/* Subtle head & shoulders guide */}
                        <svg
                          viewBox="0 0 200 200"
                          className="h-4/5 w-4/5 text-white/35"
                          fill="none"
                          aria-hidden="true"
                        >
                          <circle
                            cx="100"
                            cy="74"
                            r="36"
                            stroke="currentColor"
                            strokeWidth="2.5"
                            strokeDasharray="6 5"
                          />
                          <path
                            d="M36 184 C42 138, 66 122, 100 122 C134 122, 158 138, 164 184"
                            stroke="currentColor"
                            strokeWidth="2.5"
                            strokeDasharray="6 5"
                          />
                        </svg>
                        <span className="absolute bottom-2 rounded-full bg-black/65 px-2.5 py-0.5 text-[10px] font-bold text-white">
                          Encuadre 1:1 para Carné QR
                        </span>
                      </div>
                    ) : mode === 'IDENTITY' && identityGuide === 'card' ? (
                      <div className="relative w-[88%] aspect-[1.58/1] rounded-xl border-2 border-sky-400/90 shadow-[0_0_0_9999px_rgba(2,6,23,0.45)]">
                        <span className="absolute -top-6 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-full bg-black/75 px-3 py-0.5 text-[10px] font-black text-sky-200">
                          {capturingSide === 'front'
                            ? 'FRENTE / ANVERSO DEL DOCUMENTO'
                            : 'REVERSO / RESPALDO (FECHA DE NACIMIENTO)'}
                        </span>
                      </div>
                    ) : (
                      <div className="relative h-[88%] w-[90%] rounded-xl border-2 border-dashed border-emerald-400/85 shadow-[0_0_0_9999px_rgba(2,6,23,0.35)]">
                        <span className="absolute -top-6 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-full bg-black/75 px-3 py-0.5 text-[10px] font-black text-emerald-200">
                          {mode === 'EPS'
                            ? 'CERTIFICADO EPS / PANTALLA ADRES'
                            : 'DOCUMENTO COMPLETO (REGISTRO CIVIL)'}
                        </span>
                      </div>
                    )}
                  </div>
                )}

                {/* Loading state */}
                {cameraStarting && !cameraError && (
                  <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-slate-950/85 text-white">
                    <Loader2 className="h-7 w-7 animate-spin text-[#009FE3]" />
                    <span className="text-xs font-bold text-slate-200">
                      Activando cámara del dispositivo...
                    </span>
                  </div>
                )}

                {/* Error fallback overlay */}
                {cameraError && (
                  <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-slate-950/95 p-5 text-center text-white">
                    <AlertTriangle className="h-8 w-8 text-amber-400" />
                    <p className="text-xs font-semibold text-slate-200 max-w-sm">
                      {cameraError}
                    </p>
                    <div className="flex flex-wrap justify-center gap-2">
                      <button
                        type="button"
                        onClick={() => setCameraRetryNonce((n) => n + 1)}
                        className="inline-flex items-center gap-1.5 rounded-xl border border-slate-600 bg-slate-800 hover:bg-slate-700 px-3.5 py-2 text-xs font-bold text-white cursor-pointer"
                      >
                        <RefreshCw className="h-3.5 w-3.5" />
                        Reintentar cámara
                      </button>
                      <button
                        type="button"
                        onClick={() => nativeFallbackInputRef.current?.click()}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-[#009FE3] hover:bg-sky-400 px-3.5 py-2 text-xs font-black text-slate-950 cursor-pointer"
                      >
                        <Camera className="h-3.5 w-3.5" />
                        Cámara nativa / galería
                      </button>
                    </div>
                  </div>
                )}
              </div>

              {/* Camera selector when PC / tablet exposes multiple labeled cameras */}
              {videoDevices.length >= 2 && videoDevices.some((d) => d.label) && !cameraError && (
                <div className="flex items-center gap-2">
                  <label className="text-[11px] font-bold text-slate-400 shrink-0">
                    Cámara:
                  </label>
                  <select
                    value={selectedDeviceId}
                    onChange={(e) => setSelectedDeviceId(e.target.value)}
                    className="flex-1 rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-xs text-white"
                  >
                    <option value="">
                      Automática ({facingMode === 'environment' ? 'Trasera' : 'Frontal'})
                    </option>
                    {videoDevices.map((dev, idx) => (
                      <option key={dev.deviceId || idx} value={dev.deviceId}>
                        {dev.label || `Cámara ${idx + 1}`}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <p className="text-[11px] text-slate-400 text-center">{copy.liveHint}</p>

              {/* Live action controls */}
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={handleSwitchCamera}
                    disabled={cameraStarting || processing}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-950 hover:border-sky-400 px-3 py-2 text-xs font-bold text-white cursor-pointer disabled:opacity-50"
                    title="Alternar entre cámara trasera y frontal"
                  >
                    <SwitchCamera className="h-4 w-4 text-sky-400" />
                    <span className="hidden sm:inline">Cambiar</span>
                  </button>

                  {torchSupported && (
                    <button
                      type="button"
                      onClick={handleToggleTorch}
                      className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-bold cursor-pointer ${
                        torchOn
                          ? 'border-amber-400 bg-amber-400 text-slate-950'
                          : 'border-slate-700 bg-slate-950 text-white hover:border-amber-400'
                      }`}
                      title="Activar o apagar linterna"
                    >
                      {torchOn ? (
                        <FlashlightOff className="h-4 w-4" />
                      ) : (
                        <Flashlight className="h-4 w-4 text-amber-400" />
                      )}
                      <span className="hidden sm:inline">Luz</span>
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => nativeFallbackInputRef.current?.click()}
                    disabled={processing}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-950 hover:border-slate-500 px-3 py-2 text-xs font-bold text-slate-300 cursor-pointer disabled:opacity-50"
                    title="Abrir la app de cámara nativa del teléfono o seleccionar imagen"
                  >
                    <ScanLine className="h-3.5 w-3.5" />
                    <span className="hidden sm:inline">Nativa</span>
                  </button>
                </div>

                <button
                  type="button"
                  onClick={handleSnapPhoto}
                  disabled={!cameraReady || Boolean(cameraError) || processing}
                  className="inline-flex items-center gap-2 rounded-xl bg-[#009FE3] hover:bg-sky-400 disabled:opacity-50 px-5 py-2.5 text-xs font-black text-slate-950 cursor-pointer shadow-lg"
                >
                  {processing ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Camera className="h-4 w-4" />
                  )}
                  {mode === 'IDENTITY' && capturingSide === 'back'
                    ? 'Capturar Reverso'
                    : mode === 'PORTRAIT'
                    ? 'Tomar Foto'
                    : 'Capturar'}
                </button>
              </div>
            </>
          )}

          {/* SINGLE CAPTURE PREVIEW STAGE */}
          {stage === 'preview-single' && frontDataUrl && (
            <div className="space-y-3.5">
              <div
                className="imer-solid-dark relative mx-auto overflow-hidden rounded-2xl border border-slate-700 flex items-center justify-center p-2"
                style={{ backgroundColor: '#020617' }}
              >
                <img
                  src={frontDataUrl}
                  alt="Vista previa de captura"
                  className={
                    mode === 'PORTRAIT'
                      ? 'h-56 w-56 rounded-2xl object-cover border-2 border-[#EFC526]'
                      : 'max-h-[340px] w-auto rounded-lg object-contain'
                  }
                />
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="text-slate-300 font-semibold">
                  {mode === 'PORTRAIT'
                    ? `Vista previa del Carné QR (${portraitSizeKb ?? 12} KB optimizada)`
                    : 'Verifica que el texto sea nítido y sin reflejos antes de continuar.'}
                </span>
                <div className="flex items-center gap-1.5">
                  {mode !== 'PORTRAIT' && (
                    <button
                      type="button"
                      onClick={() => handleRotateSide('front')}
                      disabled={processing}
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-950 hover:border-sky-400 px-2.5 py-1.5 text-[11px] font-bold text-white cursor-pointer disabled:opacity-50"
                    >
                      <RotateCw className="h-3.5 w-3.5 text-sky-400" />
                      Rotar 90°
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      setCapturingSide('front');
                      setStage('live');
                    }}
                    disabled={processing}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-950 hover:border-amber-400 px-2.5 py-1.5 text-[11px] font-bold text-white cursor-pointer disabled:opacity-50"
                  >
                    <RefreshCw className="h-3.5 w-3.5 text-amber-400" />
                    Repetir
                  </button>
                </div>
              </div>

              {mode === 'IDENTITY' && (
                <div className="rounded-xl border border-sky-500/35 bg-sky-950/40 p-3 text-xs text-slate-200 flex flex-wrap items-center justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    <p className="font-black text-sky-300">
                      ¿Es Tarjeta de Identidad (TI) o Cédula de dos caras?
                    </p>
                    <p className="text-[11px] text-slate-300">
                      Si la fecha de nacimiento o el sexo están al respaldo, captura el reverso: los uniremos automáticamente en un solo archivo para la IA.
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={processing}
                    onClick={() => {
                      setCapturingSide('back');
                      setStage('live');
                    }}
                    className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-[#009FE3] hover:bg-sky-400 px-3.5 py-2 text-xs font-black text-slate-950 cursor-pointer disabled:opacity-50"
                  >
                    <Camera className="h-4 w-4" />
                    + Capturar reverso
                  </button>
                </div>
              )}

              <div className="flex flex-wrap items-center justify-end gap-2 pt-1 border-t border-slate-800">
                <button
                  type="button"
                  onClick={handleClose}
                  disabled={processing}
                  className="rounded-xl border border-slate-700 bg-slate-950 px-4 py-2 text-xs font-bold text-slate-300 cursor-pointer disabled:opacity-50"
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  onClick={handleConfirmSingle}
                  disabled={processing}
                  className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-60 px-4 py-2 text-xs font-black text-white cursor-pointer"
                >
                  {processing ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Check className="h-4 w-4" />
                  )}
                  {copy.confirmSingleLabel}
                </button>
              </div>
            </div>
          )}

          {/* TWO-SIDE IDENTITY PREVIEW STAGE (FRONT + BACK) */}
          {stage === 'preview-both' && frontDataUrl && backDataUrl && (
            <div className="space-y-3.5">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {/* Front card */}
                <div className="rounded-xl border border-slate-700 bg-slate-950 p-2.5 space-y-2">
                  <div className="flex items-center justify-between text-[11px] font-black text-sky-300">
                    <span>1. ANVERSO (FRENTE)</span>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => handleRotateSide('front')}
                        disabled={processing}
                        className="rounded border border-slate-700 px-1.5 py-0.5 text-[10px] font-bold text-slate-200 hover:border-sky-400 cursor-pointer"
                        title="Rotar frente 90°"
                      >
                        <RotateCw className="h-3 w-3" />
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setCapturingSide('front');
                          setStage('live');
                        }}
                        disabled={processing}
                        className="rounded border border-slate-700 px-1.5 py-0.5 text-[10px] font-bold text-slate-200 hover:border-amber-400 cursor-pointer"
                      >
                        Repetir
                      </button>
                    </div>
                  </div>
                  <div
                    className="imer-solid-dark flex h-40 items-center justify-center overflow-hidden rounded-lg"
                    style={{ backgroundColor: '#020617' }}
                  >
                    <img
                      src={frontDataUrl}
                      alt="Frente del documento"
                      className="max-h-full max-w-full object-contain"
                    />
                  </div>
                </div>

                {/* Back card */}
                <div className="rounded-xl border border-slate-700 bg-slate-950 p-2.5 space-y-2">
                  <div className="flex items-center justify-between text-[11px] font-black text-emerald-300">
                    <span>2. REVERSO (RESPALDO)</span>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => handleRotateSide('back')}
                        disabled={processing}
                        className="rounded border border-slate-700 px-1.5 py-0.5 text-[10px] font-bold text-slate-200 hover:border-sky-400 cursor-pointer"
                        title="Rotar reverso 90°"
                      >
                        <RotateCw className="h-3 w-3" />
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setCapturingSide('back');
                          setStage('live');
                        }}
                        disabled={processing}
                        className="rounded border border-slate-700 px-1.5 py-0.5 text-[10px] font-bold text-slate-200 hover:border-amber-400 cursor-pointer"
                      >
                        Repetir
                      </button>
                    </div>
                  </div>
                  <div
                    className="imer-solid-dark flex h-40 items-center justify-center overflow-hidden rounded-lg"
                    style={{ backgroundColor: '#020617' }}
                  >
                    <img
                      src={backDataUrl}
                      alt="Reverso del documento"
                      className="max-h-full max-w-full object-contain"
                    />
                  </div>
                </div>
              </div>

              <p className="text-[11px] text-slate-400 text-center">
                Al confirmar, ambas caras se combinarán en una sola imagen JPEG optimizada para la lectura IA de nombre, número y fecha de nacimiento.
              </p>

              <div className="flex flex-wrap items-center justify-end gap-2 pt-1 border-t border-slate-800">
                <button
                  type="button"
                  onClick={handleClose}
                  disabled={processing}
                  className="rounded-xl border border-slate-700 bg-slate-950 px-4 py-2 text-xs font-bold text-slate-300 cursor-pointer disabled:opacity-50"
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  onClick={handleConfirmBothSides}
                  disabled={processing}
                  className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-60 px-4 py-2 text-xs font-black text-white cursor-pointer"
                >
                  {processing ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Check className="h-4 w-4" />
                  )}
                  Unir Frente + Reverso y Usar
                </button>
              </div>
            </div>
          )}

          {actionError && (
            <div className="rounded-xl border border-rose-500/40 bg-rose-950/60 p-3 text-xs font-semibold text-rose-200 flex items-center gap-2">
              <AlertTriangle className="h-4 w-4 shrink-0 text-rose-400" />
              <span>{actionError}</span>
            </div>
          )}

          {/* Privacy guarantee footer */}
          <div className="flex items-center gap-2 rounded-xl border border-slate-800 bg-slate-950 px-3 py-2 text-[11px] text-slate-400">
            <ShieldCheck className="h-4 w-4 shrink-0 text-emerald-400" />
            <span>
              {mode === 'PORTRAIT'
                ? 'La fotografía se recorta y optimiza en tu navegador exclusivamente para el Carné QR del piloto (Ley 1581).'
                : 'Captura directa en memoria RAM: la foto del documento no se guarda en tu galería ni en Descargas (Ley 1581).'}
            </span>
          </div>
        </div>
      </div>
    </div>
  );
};
