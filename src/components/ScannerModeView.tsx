import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  Camera,
  CheckCircle2,
  CreditCard,
  FileText,
  Flashlight,
  FlashlightOff,
  KeyRound,
  Layers,
  Loader2,
  LogOut,
  QrCode,
  Radio,
  RefreshCw,
  RotateCw,
  ScanLine,
  Send,
  ShieldCheck,
  Smartphone,
  SwitchCamera,
  ZoomIn,
} from 'lucide-react';
import { useTournament } from '../context/TournamentContext';
import { ApiError, apiClient } from '../services/apiClient';
import {
  DeviceScannerJobView,
  ScannerDeviceAction,
} from '../types/rionegroPlay';
import { compressDocumentImage, mergeDocumentSides } from '../utils/imageCompress';

interface ScannerModeViewProps {
  initialStationId?: string;
  initialPairToken?: string;
  onExit: () => void;
}

interface PairedDeviceSession {
  stationId: string;
  stationCode: string;
  operatorName: string;
  deviceToken: string;
  expiresAtISO: string;
}

type RotationDeg = 0 | 90 | 180 | 270;
type ZoomLevel = 1 | 1.25 | 1.5 | 1.75 | 2;
type GuideOrientation = 'portrait' | 'landscape';

interface ScannerStandPrefs {
  rotationDeg: RotationDeg;
  zoom: ZoomLevel;
  selectedDeviceId: string;
  torchDesired: boolean;
  guideOrientation: GuideOrientation;
}

interface WakeLockSentinelLike {
  released?: boolean;
  release: () => Promise<void>;
}

interface NavigatorWakeLockLike {
  request: (type: 'screen') => Promise<WakeLockSentinelLike>;
}

const DEVICE_SESSION_KEY = 'rp_scanner_device_session_v1';
const STAND_PREFS_KEY = 'rp_scanner_3d_prefs_v1';
const ZOOM_STEPS: ZoomLevel[] = [1, 1.25, 1.5, 1.75, 2];

function defaultGuideOrientation(): GuideOrientation {
  if (typeof window !== 'undefined' && window.innerHeight >= window.innerWidth) {
    return 'portrait';
  }
  return 'landscape';
}

function readStandPrefs(): ScannerStandPrefs {
  const fallbackOrientation = defaultGuideOrientation();
  try {
    const raw = localStorage.getItem(STAND_PREFS_KEY);
    if (!raw) {
      return {
        rotationDeg: 0,
        zoom: 1,
        selectedDeviceId: '',
        torchDesired: false,
        guideOrientation: fallbackOrientation,
      };
    }
    const parsed = JSON.parse(raw) as Partial<ScannerStandPrefs>;
    const rot = parsed.rotationDeg;
    const validRot: RotationDeg =
      rot === 90 || rot === 180 || rot === 270 ? rot : 0;
    const z = parsed.zoom;
    const validZoom: ZoomLevel = ZOOM_STEPS.includes(z as ZoomLevel) ? (z as ZoomLevel) : 1;
    const validGuide: GuideOrientation =
      parsed.guideOrientation === 'portrait' || parsed.guideOrientation === 'landscape'
        ? parsed.guideOrientation
        : fallbackOrientation;
    return {
      rotationDeg: validRot,
      zoom: validZoom,
      selectedDeviceId: typeof parsed.selectedDeviceId === 'string' ? parsed.selectedDeviceId : '',
      torchDesired: Boolean(parsed.torchDesired),
      guideOrientation: validGuide,
    };
  } catch {
    return {
      rotationDeg: 0,
      zoom: 1,
      selectedDeviceId: '',
      torchDesired: false,
      guideOrientation: fallbackOrientation,
    };
  }
}

function saveStandPrefs(prefs: ScannerStandPrefs): void {
  try {
    localStorage.setItem(STAND_PREFS_KEY, JSON.stringify(prefs));
  } catch {
    // ignore storage quota errors
  }
}

function readDeviceSession(): PairedDeviceSession | null {
  try {
    const raw = sessionStorage.getItem(DEVICE_SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as PairedDeviceSession;
    if (!parsed?.stationId || !parsed?.deviceToken) return null;
    if (parsed.expiresAtISO && Date.parse(parsed.expiresAtISO) <= Date.now()) {
      sessionStorage.removeItem(DEVICE_SESSION_KEY);
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

function saveDeviceSession(session: PairedDeviceSession | null): void {
  try {
    if (session) {
      sessionStorage.setItem(DEVICE_SESSION_KEY, JSON.stringify(session));
    } else {
      sessionStorage.removeItem(DEVICE_SESSION_KEY);
    }
  } catch {
    // ignore storage errors
  }
}

function targetTitle(target: DeviceScannerJobView['target']): string {
  switch (target) {
    case 'GUARDIAN_ID':
      return 'Cédula del Acudiente';
    case 'IDENTITY':
      return 'Documento Deportista (TI / RC)';
    case 'EPS':
      return 'Certificado / Carné EPS';
    default:
      return 'Documento';
  }
}

export const ScannerModeView: React.FC<ScannerModeViewProps> = ({
  initialStationId,
  initialPairToken,
  onExit,
}) => {
  const { authSession, openLoginModal } = useTournament();
  const canPairByCode =
    authSession?.role === 'OPERADOR' || authSession?.role === 'ADMIN_IMER';

  const [pairedSession, setPairedSession] = useState<PairedDeviceSession | null>(() =>
    readDeviceSession()
  );
  const [pairCodeInput, setPairCodeInput] = useState('');
  const [pairing, setPairing] = useState(false);
  const [pairError, setPairError] = useState<string | null>(null);

  const [prefs, setPrefs] = useState<ScannerStandPrefs>(() => readStandPrefs());
  const prefsRef = useRef(prefs);
  prefsRef.current = prefs;

  const [videoDevices, setVideoDevices] = useState<MediaDeviceInfo[]>([]);
  const [cameraStarting, setCameraStarting] = useState(false);
  const [cameraReady, setCameraReady] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [cameraRetryNonce, setCameraRetryNonce] = useState(0);
  const [torchSupported, setTorchSupported] = useState(false);
  const [hwZoomRange, setHwZoomRange] = useState<{ min: number; max: number } | null>(null);
  const [hwZoomActive, setHwZoomActive] = useState(false);
  const [wakeLockActive, setWakeLockActive] = useState(false);

  const [activeJob, setActiveJob] = useState<DeviceScannerJobView | null>(null);
  const [pollError, setPollError] = useState<string | null>(null);
  const [captureBusy, setCaptureBusy] = useState(false);
  const [shutterFlash, setShutterFlash] = useState(false);

  const [frontLocalUrl, setFrontLocalUrl] = useState('');
  const [mergedLocalUrl, setMergedLocalUrl] = useState('');
  const [lastSizeKb, setLastSizeKb] = useState<number | null>(null);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const wakeLockRef = useRef<WakeLockSentinelLike | null>(null);
  const currentJobIdRef = useRef<string>('');
  const lastHandledShutterSeqRef = useRef<number>(0);
  const capturingRef = useRef<boolean>(false);
  const frontLocalUrlRef = useRef<string>('');
  frontLocalUrlRef.current = frontLocalUrl;

  const updatePrefs = useCallback((updater: (prev: ScannerStandPrefs) => ScannerStandPrefs) => {
    setPrefs((prev) => {
      const next = updater(prev);
      saveStandPrefs(next);
      return next;
    });
  }, []);

  const stopCamera = useCallback(() => {
    const activeStream = streamRef.current;
    if (activeStream) {
      activeStream.getTracks().forEach((track) => {
        try {
          track.stop();
        } catch {
          // ignore
        }
      });
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setCameraReady(false);
    setTorchSupported(false);
    setHwZoomRange(null);
    setHwZoomActive(false);
  }, []);

  // Auto-pair when opened via QR /?escaner=<stationId>&t=<pairToken>
  useEffect(() => {
    if (!initialStationId || !initialPairToken) return;
    let cancelled = false;
    setPairing(true);
    setPairError(null);
    apiClient
      .pairScannerByToken(initialStationId, initialPairToken, 'Celular Soporte 3D (QR)')
      .then((res) => {
        if (cancelled) return;
        const next: PairedDeviceSession = {
          stationId: res.stationId,
          stationCode: res.stationCode,
          operatorName: res.operatorName,
          deviceToken: res.deviceToken,
          expiresAtISO: res.expiresAtISO,
        };
        saveDeviceSession(next);
        setPairedSession(next);
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        setPairError(
          err instanceof Error
            ? err.message
            : 'No fue posible vincular este celular con el QR escaneado.'
        );
      })
      .finally(() => {
        if (!cancelled) setPairing(false);
      });
    return () => {
      cancelled = true;
    };
  }, [initialStationId, initialPairToken]);

  // Keep screen awake on the 3D stand
  useEffect(() => {
    if (!pairedSession) {
      if (wakeLockRef.current) {
        void wakeLockRef.current.release().catch(() => undefined);
        wakeLockRef.current = null;
      }
      setWakeLockActive(false);
      return;
    }

    let cancelled = false;
    const acquireWakeLock = async () => {
      const navWithLock = navigator as Navigator & { wakeLock?: NavigatorWakeLockLike };
      if (!navWithLock.wakeLock || typeof navWithLock.wakeLock.request !== 'function') {
        return;
      }
      try {
        const sentinel = await navWithLock.wakeLock.request('screen');
        if (cancelled) {
          void sentinel.release().catch(() => undefined);
          return;
        }
        wakeLockRef.current = sentinel;
        setWakeLockActive(true);
      } catch {
        setWakeLockActive(false);
      }
    };

    void acquireWakeLock();
    const onVisibilityChange = () => {
      if (document.visibilityState === 'visible' && !cancelled) {
        void acquireWakeLock();
      }
    };
    document.addEventListener('visibilitychange', onVisibilityChange);

    return () => {
      cancelled = true;
      document.removeEventListener('visibilitychange', onVisibilityChange);
      if (wakeLockRef.current) {
        void wakeLockRef.current.release().catch(() => undefined);
        wakeLockRef.current = null;
      }
      setWakeLockActive(false);
    };
  }, [pairedSession]);

  // Continuous rear camera lifecycle while paired
  useEffect(() => {
    if (!pairedSession) {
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
        setCameraError('La cámara en vivo requiere conexión segura HTTPS (o localhost).');
        return;
      }

      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        setCameraStarting(false);
        setCameraError('Este navegador no soporta cámara en vivo (getUserMedia).');
        return;
      }

      const tryConstraints = async (): Promise<MediaStream> => {
        const deviceId = prefsRef.current.selectedDeviceId;
        const primary: MediaTrackConstraints = deviceId
          ? {
              deviceId: { exact: deviceId },
              width: { ideal: 1920 },
              height: { ideal: 1080 },
            }
          : {
              facingMode: { ideal: 'environment' },
              width: { ideal: 1920 },
              height: { ideal: 1080 },
            };
        try {
          return await navigator.mediaDevices.getUserMedia({ video: primary, audio: false });
        } catch {
          try {
            return await navigator.mediaDevices.getUserMedia({
              video: { facingMode: { ideal: 'environment' } },
              audio: false,
            });
          } catch {
            return await navigator.mediaDevices.getUserMedia({ video: true, audio: false });
          }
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

        if (track && typeof track.getCapabilities === 'function') {
          try {
            const caps = track.getCapabilities() as {
              torch?: boolean;
              zoom?: { min?: number; max?: number };
            };
            const hasTorch = Boolean(caps?.torch);
            setTorchSupported(hasTorch);

            if (hasTorch && prefsRef.current.torchDesired) {
              try {
                await track.applyConstraints({
                  advanced: [{ torch: true } as MediaTrackConstraintSet],
                });
              } catch {
                // ignore torch auto-enable failure
              }
            }

            if (
              caps?.zoom &&
              typeof caps.zoom.min === 'number' &&
              typeof caps.zoom.max === 'number' &&
              caps.zoom.max > caps.zoom.min
            ) {
              setHwZoomRange({ min: caps.zoom.min, max: caps.zoom.max });
            } else {
              setHwZoomRange(null);
            }
          } catch {
            setTorchSupported(false);
            setHwZoomRange(null);
          }
        }

        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          try {
            await videoRef.current.play();
          } catch {
            // autoplay promise may settle after metadata
          }
        }

        if (navigator.mediaDevices.enumerateDevices) {
          try {
            const devices = await navigator.mediaDevices.enumerateDevices();
            if (!cancelled) {
              setVideoDevices(devices.filter((d) => d.kind === 'videoinput'));
            }
          } catch {
            // optional
          }
        }

        if (!cancelled) {
          setCameraReady(true);
        }
      } catch (err: unknown) {
        if (cancelled) return;
        const errName = err instanceof Error ? err.name : '';
        if (errName === 'NotAllowedError' || errName === 'PermissionDeniedError') {
          setCameraError('Permiso de cámara denegado. Habilítalo en el navegador y presiona Reintentar.');
        } else if (errName === 'NotReadableError' || errName === 'TrackStartError') {
          setCameraError('La cámara está ocupada por otra app. Ciérrala y presiona Reintentar.');
        } else {
          setCameraError('No se pudo inicializar la cámara trasera.');
        }
      } finally {
        if (!cancelled) setCameraStarting(false);
      }
    };

    void startStream();

    return () => {
      cancelled = true;
      stopCamera();
    };
  }, [pairedSession, prefs.selectedDeviceId, cameraRetryNonce, stopCamera]);

  // Apply hardware zoom when supported & prefs.zoom changes
  useEffect(() => {
    const track = streamRef.current?.getVideoTracks()[0];
    if (!track || !cameraReady) return;
    if (!hwZoomRange) {
      setHwZoomActive(false);
      return;
    }
    const targetZoom = Math.min(hwZoomRange.max, Math.max(hwZoomRange.min, prefs.zoom));
    track
      .applyConstraints({
        advanced: [{ zoom: targetZoom } as MediaTrackConstraintSet],
      })
      .then(() => {
        setHwZoomActive(true);
      })
      .catch(() => {
        setHwZoomActive(false);
      });
  }, [cameraReady, hwZoomRange, prefs.zoom]);

  const handleToggleTorch = async () => {
    const track = streamRef.current?.getVideoTracks()[0];
    if (!track || !torchSupported) return;
    const next = !prefs.torchDesired;
    try {
      await track.applyConstraints({
        advanced: [{ torch: next } as MediaTrackConstraintSet],
      });
      updatePrefs((prev) => ({ ...prev, torchDesired: next }));
    } catch {
      setTorchSupported(false);
    }
  };

  const handleCycleLens = () => {
    if (videoDevices.length < 2) return;
    const currentTrackId = streamRef.current?.getVideoTracks()[0]?.getSettings?.().deviceId;
    const activeId = prefs.selectedDeviceId || currentTrackId || '';
    const idx = videoDevices.findIndex((d) => d.deviceId === activeId);
    const nextDevice = videoDevices[(idx + 1) % videoDevices.length];
    if (nextDevice?.deviceId) {
      updatePrefs((prev) => ({ ...prev, selectedDeviceId: nextDevice.deviceId }));
    }
  };

  const executeCapture = useCallback(
    async (job: DeviceScannerJobView, triggeredShutterSeq: number) => {
      if (capturingRef.current) return;
      const video = videoRef.current;
      if (!video || !video.videoWidth || !video.videoHeight) {
        setPollError('La cámara aún está enfocando. Intenta nuevamente.');
        return;
      }
      if (!pairedSession) return;

      capturingRef.current = true;
      setCaptureBusy(true);
      setPollError(null);
      setShutterFlash(true);
      window.setTimeout(() => setShutterFlash(false), 180);

      try {
        const vw = video.videoWidth;
        const vh = video.videoHeight;
        const effectiveDigitalZoom = hwZoomActive ? 1 : prefsRef.current.zoom;
        const cropW = Math.max(1, Math.round(vw / effectiveDigitalZoom));
        const cropH = Math.max(1, Math.round(vh / effectiveDigitalZoom));
        const sx = Math.max(0, Math.floor((vw - cropW) / 2));
        const sy = Math.max(0, Math.floor((vh - cropH) / 2));

        const maxDim = 1800;
        const scale = Math.max(cropW, cropH) > maxDim ? maxDim / Math.max(cropW, cropH) : 1;
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(cropW * scale));
        canvas.height = Math.max(1, Math.round(cropH * scale));
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          throw new Error('No se pudo capturar el fotograma de la cámara.');
        }
        ctx.drawImage(video, sx, sy, cropW, cropH, 0, 0, canvas.width, canvas.height);

        const rawDataUrl = canvas.toDataURL('image/jpeg', 0.92);
        const compressed = await compressDocumentImage(rawDataUrl, {
          maxDimension: 1600,
          quality: 0.86,
          rotationDeg: prefsRef.current.rotationDeg,
        });

        const isBackCapture = job.status === 'ARMED_BACK';
        if (isBackCapture) {
          const existingFront = frontLocalUrlRef.current;
          if (!existingFront) {
            setPollError('Se perdió el anverso local tras recargar. Reinicia la captura.');
            await apiClient.sendScannerDeviceCommand(
              pairedSession.stationId,
              pairedSession.deviceToken,
              job.jobId,
              'RETAKE_FRONT'
            );
            return;
          }
          const merged = await mergeDocumentSides(existingFront, compressed.dataUrl);
          setMergedLocalUrl(merged.dataUrl);
          setLastSizeKb(merged.sizeKb);
          const updated = await apiClient.uploadScannerFrame(
            pairedSession.stationId,
            pairedSession.deviceToken,
            job.jobId,
            {
              side: 'BACK',
              shutterSeq: triggeredShutterSeq,
              imageDataUrl: compressed.dataUrl,
              mergedDataUrl: merged.dataUrl,
              sizeKb: merged.sizeKb,
            }
          );
          setActiveJob(updated.activeJob);
        } else {
          setFrontLocalUrl(compressed.dataUrl);
          setMergedLocalUrl('');
          setLastSizeKb(compressed.sizeKb);
          const updated = await apiClient.uploadScannerFrame(
            pairedSession.stationId,
            pairedSession.deviceToken,
            job.jobId,
            {
              side: 'FRONT',
              shutterSeq: triggeredShutterSeq,
              imageDataUrl: compressed.dataUrl,
              sizeKb: compressed.sizeKb,
            }
          );
          setActiveJob(updated.activeJob);
        }
        try {
          navigator.vibrate?.(35);
        } catch {
          // ignore
        }
      } catch (err: unknown) {
        setPollError(
          err instanceof Error ? err.message : 'Error al capturar y enviar la imagen.'
        );
      } finally {
        capturingRef.current = false;
        setCaptureBusy(false);
      }
    },
    [hwZoomActive, pairedSession]
  );

  // Adaptive polling for PC scan commands & remote shutter
  useEffect(() => {
    if (!pairedSession) return;
    let cancelled = false;
    let timeoutId: number | null = null;

    const pollOnce = async () => {
      try {
        const res = await apiClient.pollScannerDevice(
          pairedSession.stationId,
          pairedSession.deviceToken
        );
        if (cancelled) return;
        setPollError(null);
        const job = res.activeJob;
        setActiveJob(job);

        if (!job) {
          if (currentJobIdRef.current) {
            currentJobIdRef.current = '';
            lastHandledShutterSeqRef.current = 0;
            setFrontLocalUrl('');
            setMergedLocalUrl('');
            setLastSizeKb(null);
          }
        } else {
          if (currentJobIdRef.current !== job.jobId) {
            currentJobIdRef.current = job.jobId;
            lastHandledShutterSeqRef.current = job.capturedShutterSeq;
            setFrontLocalUrl('');
            setMergedLocalUrl('');
            setLastSizeKb(null);
            try {
              navigator.vibrate?.(60);
            } catch {
              // ignore
            }
          } else if (job.status === 'ARMED_FRONT' && frontLocalUrlRef.current) {
            setFrontLocalUrl('');
            setMergedLocalUrl('');
            setLastSizeKb(null);
          }

          if (
            (job.status === 'ARMED_FRONT' || job.status === 'ARMED_BACK') &&
            job.requestedShutterSeq > lastHandledShutterSeqRef.current &&
            !capturingRef.current
          ) {
            lastHandledShutterSeqRef.current = job.requestedShutterSeq;
            void executeCapture(job, job.requestedShutterSeq);
          }
        }

        const nextDelayMs = job ? 850 : 1800;
        timeoutId = window.setTimeout(() => void pollOnce(), nextDelayMs);
      } catch (err: unknown) {
        if (cancelled) return;
        if (err instanceof ApiError && (err.status === 401 || err.status === 404)) {
          saveDeviceSession(null);
          setPairedSession(null);
          setActiveJob(null);
          setPairError(
            'La vinculación con el PC se cerró o expiró. Escanea un nuevo QR o ingresa el código de la estación.'
          );
          return;
        }
        setPollError(err instanceof Error ? err.message : 'Reconectando con la estación PC...');
        timeoutId = window.setTimeout(() => void pollOnce(), 2500);
      }
    };

    void pollOnce();
    return () => {
      cancelled = true;
      if (timeoutId !== null) window.clearTimeout(timeoutId);
    };
  }, [pairedSession, executeCapture]);

  const handlePairByCode = async (e: React.FormEvent) => {
    e.preventDefault();
    setPairError(null);
    if (!pairCodeInput.trim()) {
      setPairError('Ingresa el código de 4 caracteres mostrado en el PC.');
      return;
    }
    setPairing(true);
    try {
      const res = await apiClient.pairScannerByCode(
        pairCodeInput.trim(),
        'Celular Soporte 3D'
      );
      const next: PairedDeviceSession = {
        stationId: res.stationId,
        stationCode: res.stationCode,
        operatorName: res.operatorName,
        deviceToken: res.deviceToken,
        expiresAtISO: res.expiresAtISO,
      };
      saveDeviceSession(next);
      setPairedSession(next);
      setPairCodeInput('');
    } catch (err: unknown) {
      setPairError(
        err instanceof Error ? err.message : 'No fue posible vincular con ese código.'
      );
    } finally {
      setPairing(false);
    }
  };

  const handleUnpair = () => {
    stopCamera();
    saveDeviceSession(null);
    setPairedSession(null);
    setActiveJob(null);
    setFrontLocalUrl('');
    setMergedLocalUrl('');
    setLastSizeKb(null);
  };

  const handleDeviceAction = async (action: ScannerDeviceAction) => {
    if (!pairedSession || !activeJob || captureBusy) return;
    setPollError(null);
    setCaptureBusy(true);
    try {
      if (action === 'RETAKE_FRONT') {
        setFrontLocalUrl('');
        setMergedLocalUrl('');
        setLastSizeKb(null);
      } else if (action === 'RETAKE_BACK') {
        setMergedLocalUrl('');
      }
      const updated = await apiClient.sendScannerDeviceCommand(
        pairedSession.stationId,
        pairedSession.deviceToken,
        activeJob.jobId,
        action
      );
      setActiveJob(updated.activeJob);
    } catch (err: unknown) {
      setPollError(err instanceof Error ? err.message : 'No se pudo enviar la acción al PC.');
    } finally {
      setCaptureBusy(false);
    }
  };

  const handleManualSnap = () => {
    if (!activeJob || captureBusy) return;
    if (activeJob.status !== 'ARMED_FRONT' && activeJob.status !== 'ARMED_BACK') return;
    const nextSeq = Math.max(activeJob.requestedShutterSeq, lastHandledShutterSeqRef.current) + 1;
    lastHandledShutterSeqRef.current = nextSeq;
    void executeCapture(activeJob, nextSeq);
  };

  const handleExit = () => {
    stopCamera();
    onExit();
  };

  const isPreviewState =
    activeJob?.status === 'PREVIEW_FRONT' ||
    activeJob?.status === 'PREVIEW_BOTH' ||
    activeJob?.status === 'READY_FOR_PC';
  const activePreviewUrl =
    activeJob?.status === 'PREVIEW_BOTH' || (activeJob?.status === 'READY_FOR_PC' && mergedLocalUrl)
      ? mergedLocalUrl || frontLocalUrl
      : frontLocalUrl;

  const digitalPreviewScale = hwZoomActive ? 1 : prefs.zoom;
  const previewTransformStyle: React.CSSProperties = {
    transform: `rotate(${prefs.rotationDeg}deg) scale(${digitalPreviewScale})`,
    transformOrigin: 'center center',
  };

  return (
    <div
      className="imer-solid-dark min-h-screen flex flex-col text-white"
      style={{ backgroundColor: '#020617' }}
    >
      {/* Top Bar */}
      <header
        className="sticky top-0 z-30 border-b border-slate-800 px-4 py-3 flex items-center justify-between gap-3"
        style={{ backgroundColor: '#16325C' }}
      >
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#EFC526] text-slate-950">
            <ScanLine className="h-5 w-5" />
          </div>
          <div className="min-w-0">
            <h1 className="truncate text-sm font-black text-white">
              Modo Escáner Cenital 3D
            </h1>
            <p className="truncate text-[11px] text-blue-100">
              {pairedSession
                ? `Estación ${pairedSession.stationCode} • ${pairedSession.operatorName}`
                : 'Rionegro Play • Captura remota sin papel'}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {pairedSession && (
            <button
              type="button"
              onClick={handleUnpair}
              className="inline-flex items-center gap-1 rounded-lg border border-rose-400/40 bg-rose-950/50 px-2.5 py-1.5 text-[11px] font-bold text-rose-200 hover:bg-rose-900/60 cursor-pointer"
              title="Desvincular este celular"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Desvincular</span>
            </button>
          )}
          <button
            type="button"
            onClick={handleExit}
            className="inline-flex items-center gap-1 rounded-lg bg-black/30 hover:bg-black/50 px-3 py-1.5 text-xs font-bold text-white cursor-pointer"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Salir
          </button>
        </div>
      </header>

      <main className="mx-auto w-full max-w-2xl flex-1 p-4 flex flex-col gap-4">
        {!pairedSession ? (
          <div className="my-auto rounded-2xl border border-slate-800 bg-slate-900/95 p-5 sm:p-6 space-y-5 shadow-2xl">
            <div className="text-center space-y-2">
              <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-[#009FE3]/20 border border-[#009FE3]/40 text-[#009FE3]">
                <Smartphone className="h-7 w-7" />
              </div>
              <h2 className="text-lg font-black text-white">
                Vincular Celular al Soporte 3D
              </h2>
              <p className="text-xs text-slate-300 max-w-md mx-auto">
                Coloca este celular en el soporte cenital 3D sobre la mesa. Puedes escanear el{' '}
                <strong>QR de la estación</strong> desde tu cámara o ingresar el código corto mostrado en el PC.
              </p>
            </div>

            {pairing && (
              <div className="rounded-xl border border-sky-500/40 bg-sky-950/40 p-4 flex items-center justify-center gap-2 text-xs font-bold text-sky-200">
                <Loader2 className="h-4 w-4 animate-spin" />
                Vinculando con la estación del PC...
              </div>
            )}

            {pairError && (
              <div className="rounded-xl border border-rose-500/40 bg-rose-950/60 p-3 text-xs font-semibold text-rose-200 flex items-start gap-2">
                <AlertTriangle className="h-4 w-4 shrink-0 text-rose-400 mt-0.5" />
                <span>{pairError}</span>
              </div>
            )}

            {canPairByCode ? (
              <form onSubmit={handlePairByCode} className="space-y-3">
                <label className="block text-xs font-bold text-slate-300">
                  Código de Estación (PC)
                </label>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={pairCodeInput}
                    onChange={(e) => setPairCodeInput(e.target.value.toUpperCase())}
                    placeholder="Ej. ESC-4829 o 4829"
                    maxLength={10}
                    className="flex-1 min-w-0 rounded-xl border border-slate-700 bg-slate-950 px-4 py-3 text-center text-base font-mono font-black tracking-widest text-white uppercase"
                  />
                  <button
                    type="submit"
                    disabled={pairing}
                    className="rounded-xl bg-[#009FE3] hover:bg-sky-400 disabled:opacity-60 px-5 py-3 text-xs font-black text-slate-950 cursor-pointer"
                  >
                    Vincular
                  </button>
                </div>
                <p className="text-[11px] text-slate-400">
                  Autenticado como <strong>{authSession?.displayName}</strong> ({authSession?.role}).
                </p>
              </form>
            ) : (
              <div className="rounded-xl border border-slate-800 bg-slate-950 p-4 space-y-3 text-center">
                <p className="text-xs text-slate-300">
                  ¿No tienes el QR a la mano? Inicia sesión con PIN{' '}
                  <strong>OPERADOR</strong> para vincular por código corto.
                </p>
                <div className="flex flex-wrap justify-center gap-2">
                  <button
                    type="button"
                    onClick={() => openLoginModal('OPERADOR')}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-[#009FE3] hover:bg-sky-400 px-4 py-2.5 text-xs font-black text-slate-950 cursor-pointer"
                  >
                    <KeyRound className="h-4 w-4" />
                    Ingresar PIN Operador
                  </button>
                  <button
                    type="button"
                    onClick={() => openLoginModal('ADMIN_IMER')}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-900 px-4 py-2.5 text-xs font-bold text-slate-200 cursor-pointer"
                  >
                    PIN Admin IMER
                  </button>
                </div>
                <p className="text-[11px] text-slate-500 flex items-center justify-center gap-1.5">
                  <QrCode className="h-3.5 w-3.5 text-sky-400" />
                  O apunta la cámara nativa del celular al QR en el PC.
                </p>
              </div>
            )}
          </div>
        ) : (
          <>
            {/* Status + Stand Health Banner */}
            <div className="rounded-2xl border border-slate-800 bg-slate-900/90 p-3.5 flex flex-wrap items-center justify-between gap-2.5">
              <div className="flex items-center gap-2.5 min-w-0">
                <span
                  className={`inline-flex h-2.5 w-2.5 shrink-0 rounded-full ${
                    activeJob ? 'bg-amber-400 animate-pulse' : 'bg-emerald-400 animate-pulse'
                  }`}
                />
                <div className="min-w-0">
                  <p className="text-xs font-black text-white">
                    {activeJob
                      ? `Solicitud activa: ${targetTitle(activeJob.target)}`
                      : `Estación ${pairedSession.stationCode} lista • Esperando orden del PC...`}
                  </p>
                  <p className="text-[11px] text-slate-400">
                    {activeJob
                      ? activeJob.status === 'ARMED_FRONT'
                        ? 'Alinea el ANVERSO (frente) en la escuadra L de la base'
                        : activeJob.status === 'ARMED_BACK'
                        ? 'Voltea la tarjeta al REVERSO dentro de la escuadra L'
                        : activeJob.status === 'PREVIEW_FRONT'
                        ? 'Anverso capturado • Puedes enviar o capturar el reverso'
                        : activeJob.status === 'PREVIEW_BOTH'
                        ? 'Anverso y reverso listos para enviar al PC'
                        : 'Entregando captura al PC...'
                      : 'Deja este celular quieto en el soporte 3D. Se activará solo al solicitar un escaneo en el PC.'}
                  </p>
                </div>
              </div>

              <span
                className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[10px] font-black ${
                  wakeLockActive
                    ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300'
                    : 'border-slate-700 bg-slate-950 text-slate-300'
                }`}
              >
                <Radio className="h-3 w-3" />
                {wakeLockActive ? 'Pantalla fija activa' : 'En línea'}
              </span>
            </div>

            {pollError && (
              <div className="rounded-xl border border-amber-500/40 bg-amber-950/60 p-3 text-xs font-semibold text-amber-200 flex items-center gap-2">
                <AlertTriangle className="h-4 w-4 shrink-0 text-amber-400" />
                <span>{pollError}</span>
              </div>
            )}

            {/* Continuous Camera Viewfinder (stays alive across captures) */}
            <div className="rounded-2xl border border-slate-800 bg-slate-900/90 overflow-hidden shadow-xl">
              <div
                className={`relative w-full flex items-center justify-center overflow-hidden ${
                  prefs.guideOrientation === 'portrait'
                    ? 'aspect-[3/4] max-h-[68vh]'
                    : 'aspect-[4/3]'
                }`}
                style={{ backgroundColor: '#000000' }}
              >
                {cameraError ? (
                  <div className="p-5 text-center space-y-3 max-w-sm">
                    <AlertTriangle className="h-9 w-9 text-amber-400 mx-auto" />
                    <p className="text-xs font-semibold text-slate-200">{cameraError}</p>
                    <button
                      type="button"
                      onClick={() => setCameraRetryNonce((n) => n + 1)}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-[#009FE3] px-4 py-2 text-xs font-black text-slate-950 cursor-pointer"
                    >
                      <RefreshCw className="h-3.5 w-3.5" />
                      Reintentar cámara
                    </button>
                  </div>
                ) : (
                  <>
                    <div
                      className="h-full w-full flex items-center justify-center transition-transform duration-150"
                      style={previewTransformStyle}
                    >
                      <video
                        ref={videoRef}
                        autoPlay
                        playsInline
                        muted
                        className="h-full w-full object-contain"
                      />
                    </div>

                    {/* 3D Cenital L-Square & Grid Overlay */}
                    <div className="pointer-events-none absolute inset-0 flex items-center justify-center p-5">
                      <div
                        className={`relative rounded-xl border-2 border-dashed border-sky-400/75 shadow-[0_0_0_9999px_rgba(2,6,23,0.32)] ${
                          prefs.guideOrientation === 'portrait'
                            ? 'w-[60%] max-w-[260px] aspect-[1/1.586]'
                            : 'w-[84%] max-w-md aspect-[1.586/1]'
                        }`}
                      >
                        {/* Corner L-square ("Escuadra L") matching the 3D-printed base */}
                        <span className="absolute -top-0.5 -left-0.5 h-8 w-8 border-t-4 border-l-4 border-[#EFC526] rounded-tl-md" />
                        <span className="absolute -bottom-0.5 -right-0.5 h-6 w-6 border-b-4 border-r-4 border-sky-400 rounded-br-md" />
                        <div
                          className={`absolute inset-0 opacity-25 ${
                            prefs.guideOrientation === 'portrait'
                              ? 'grid grid-cols-3 grid-rows-4'
                              : 'grid grid-cols-4 grid-rows-3'
                          }`}
                        >
                          {Array.from({ length: 12 }).map((_, i) => (
                            <div key={i} className="border border-slate-300/40" />
                          ))}
                        </div>
                        <span className="absolute top-1.5 left-2 rounded bg-black/75 px-1.5 py-0.5 text-[10px] font-black text-[#EFC526]">
                          Escuadra L
                        </span>
                      </div>
                    </div>

                    {shutterFlash && (
                      <div className="pointer-events-none absolute inset-0 bg-white/80 transition-opacity" />
                    )}

                    {cameraStarting && (
                      <div className="absolute inset-0 bg-black/70 flex flex-col items-center justify-center gap-2 text-xs font-bold text-slate-200">
                        <Loader2 className="h-6 w-6 animate-spin text-[#009FE3]" />
                        Iniciando cámara cenital...
                      </div>
                    )}

                    {/* Top badge */}
                    <div className="pointer-events-none absolute top-2.5 left-2.5 right-2.5 flex items-center justify-between gap-2">
                      <span className="rounded-lg bg-black/75 px-2.5 py-1 text-[10px] font-black uppercase tracking-wider text-sky-300">
                        {prefs.rotationDeg}° • {prefs.zoom}x{hwZoomActive ? ' (óptico)' : ''}
                      </span>
                      {activeJob && (
                        <span className="rounded-lg bg-[#16325C]/90 border border-[#EFC526]/50 px-2.5 py-1 text-[10px] font-black text-[#EFC526]">
                          {activeJob.target === 'IDENTITY' ? (
                            <CreditCard className="inline h-3 w-3 mr-1" />
                          ) : (
                            <FileText className="inline h-3 w-3 mr-1" />
                          )}
                          {activeJob.status === 'ARMED_BACK' ? 'REVERSO' : 'ANVERSO'}
                        </span>
                      )}
                    </div>
                  </>
                )}
              </div>

              {/* 3D Stand Calibration Bar (persisted in localStorage) */}
              <div className="border-t border-slate-800 bg-slate-950/90 px-3 py-2.5 flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() =>
                      updatePrefs((prev) => ({
                        ...prev,
                        guideOrientation:
                          prev.guideOrientation === 'portrait' ? 'landscape' : 'portrait',
                      }))
                    }
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-900 hover:border-sky-400 px-2.5 py-1.5 text-[11px] font-bold text-slate-200 cursor-pointer"
                    title="Cambiar orientación del recuadro guía (Vertical / Horizontal)"
                  >
                    <CreditCard className="h-3.5 w-3.5 text-emerald-400" />
                    Recuadro: {prefs.guideOrientation === 'portrait' ? 'Vertical' : 'Horizontal'}
                  </button>

                  <button
                    type="button"
                    onClick={() =>
                      updatePrefs((prev) => ({
                        ...prev,
                        rotationDeg: ((prev.rotationDeg + 90) % 360) as RotationDeg,
                      }))
                    }
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-900 hover:border-sky-400 px-2.5 py-1.5 text-[11px] font-bold text-slate-200 cursor-pointer"
                    title="Girar imagen capturada 90°"
                  >
                    <RotateCw className="h-3.5 w-3.5 text-sky-400" />
                    Girar ({prefs.rotationDeg}°)
                  </button>

                  <button
                    type="button"
                    onClick={() =>
                      updatePrefs((prev) => {
                        const idx = ZOOM_STEPS.indexOf(prev.zoom);
                        const nextZoom = ZOOM_STEPS[(idx + 1) % ZOOM_STEPS.length];
                        return { ...prev, zoom: nextZoom };
                      })
                    }
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-900 hover:border-sky-400 px-2.5 py-1.5 text-[11px] font-bold text-slate-200 cursor-pointer"
                  >
                    <ZoomIn className="h-3.5 w-3.5 text-[#EFC526]" />
                    Zoom {prefs.zoom}x
                  </button>

                  {torchSupported && (
                    <button
                      type="button"
                      onClick={handleToggleTorch}
                      className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-[11px] font-bold cursor-pointer ${
                        prefs.torchDesired
                          ? 'border-amber-400 bg-amber-500/20 text-amber-200'
                          : 'border-slate-700 bg-slate-900 text-slate-200'
                      }`}
                    >
                      {prefs.torchDesired ? (
                        <Flashlight className="h-3.5 w-3.5 text-amber-300" />
                      ) : (
                        <FlashlightOff className="h-3.5 w-3.5 text-slate-400" />
                      )}
                      Luz {prefs.torchDesired ? 'ON' : 'OFF'}
                    </button>
                  )}

                  {videoDevices.length > 1 && (
                    <button
                      type="button"
                      onClick={handleCycleLens}
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-900 hover:border-sky-400 px-2.5 py-1.5 text-[11px] font-bold text-slate-200 cursor-pointer"
                      title="Cambiar lente de cámara trasera"
                    >
                      <SwitchCamera className="h-3.5 w-3.5 text-emerald-400" />
                      Lente
                    </button>
                  )}
                </div>

                <span className="text-[10px] text-slate-400">
                  Calibración 3D guardada localmente
                </span>
              </div>
            </div>

            {/* Active Job Action Panel */}
            {activeJob ? (
              <div className="rounded-2xl border border-slate-800 bg-slate-900/95 p-4 space-y-3">
                {(activeJob.status === 'ARMED_FRONT' || activeJob.status === 'ARMED_BACK') && (
                  <div className="space-y-2.5">
                    <button
                      type="button"
                      disabled={!cameraReady || captureBusy}
                      onClick={handleManualSnap}
                      className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-[#009FE3] hover:bg-sky-400 disabled:opacity-50 px-5 py-4 text-sm font-black text-slate-950 cursor-pointer shadow-lg"
                    >
                      {captureBusy ? (
                        <Loader2 className="h-5 w-5 animate-spin" />
                      ) : (
                        <Camera className="h-5 w-5" />
                      )}
                      {activeJob.status === 'ARMED_BACK'
                        ? 'Capturar REVERSO ahora'
                        : 'Capturar ANVERSO ahora'}
                    </button>
                    <p className="text-center text-[11px] text-slate-400">
                      También puedes disparar sin vibración usando el botón remoto en el PC.
                    </p>
                  </div>
                )}

                {isPreviewState && activePreviewUrl && (
                  <div className="space-y-3">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-black text-emerald-300 flex items-center gap-1.5">
                        <CheckCircle2 className="h-4 w-4" />
                        {activeJob.status === 'PREVIEW_BOTH'
                          ? 'Frente + Reverso listos'
                          : 'Captura lista'}
                      </span>
                      {lastSizeKb && (
                        <span className="font-mono text-[11px] text-slate-400">
                          {lastSizeKb} KB JPEG
                        </span>
                      )}
                    </div>

                    <div
                      className="rounded-xl border border-slate-800 p-2 flex justify-center"
                      style={{ backgroundColor: '#020617' }}
                    >
                      <img
                        src={activePreviewUrl}
                        alt="Vista previa documento escaneado"
                        className="max-h-56 w-auto rounded-lg object-contain"
                      />
                    </div>

                    {activeJob.status === 'READY_FOR_PC' ? (
                      <div className="rounded-xl border border-emerald-500/40 bg-emerald-950/50 p-3 text-center text-xs font-bold text-emerald-200">
                        <Loader2 className="inline h-4 w-4 animate-spin mr-1.5" />
                        Enviado al formulario del PC...
                      </div>
                    ) : (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        <button
                          type="button"
                          disabled={captureBusy}
                          onClick={() => void handleDeviceAction('COMMIT')}
                          className="sm:col-span-2 inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 px-4 py-3.5 text-sm font-black text-white cursor-pointer"
                        >
                          <Send className="h-4 w-4" />
                          {activeJob.status === 'PREVIEW_BOTH'
                            ? 'Enviar Frente + Reverso al PC'
                            : 'Enviar al PC (1 cara)'}
                        </button>

                        {activeJob.status === 'PREVIEW_FRONT' && (
                          <button
                            type="button"
                            disabled={captureBusy}
                            onClick={() => void handleDeviceAction('ARM_BACK')}
                            className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#16325C] hover:bg-blue-900 disabled:opacity-50 px-3 py-2.5 text-xs font-black text-white cursor-pointer"
                          >
                            <Layers className="h-4 w-4 text-[#EFC526]" />
                            + Capturar Reverso
                          </button>
                        )}

                        <button
                          type="button"
                          disabled={captureBusy}
                          onClick={() =>
                            void handleDeviceAction(
                              activeJob.status === 'PREVIEW_BOTH' ? 'RETAKE_BACK' : 'RETAKE_FRONT'
                            )
                          }
                          className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-700 bg-slate-950 hover:border-amber-400 disabled:opacity-50 px-3 py-2.5 text-xs font-bold text-slate-200 cursor-pointer"
                        >
                          <RefreshCw className="h-3.5 w-3.5" />
                          {activeJob.status === 'PREVIEW_BOTH' ? 'Repetir Reverso' : 'Repetir'}
                        </button>

                        {activeJob.status === 'PREVIEW_BOTH' && (
                          <button
                            type="button"
                            disabled={captureBusy}
                            onClick={() => void handleDeviceAction('RETAKE_FRONT')}
                            className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-700 bg-slate-950 hover:border-rose-400 disabled:opacity-50 px-3 py-2.5 text-xs font-bold text-slate-300 cursor-pointer"
                          >
                            Reiniciar ambas caras
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                )}
              </div>
            ) : (
              <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-4 text-center space-y-1.5">
                <p className="text-xs font-bold text-slate-200">
                  Coloca el documento boca arriba pegado a la escuadra <strong>L</strong> de tu soporte 3D.
                </p>
                <p className="text-[11px] text-slate-400 flex items-center justify-center gap-1.5">
                  <ShieldCheck className="h-3.5 w-3.5 text-emerald-400 shrink-0" />
                  Cero archivos guardados en este celular o en Firestore (Ley 1581).
                </p>
              </div>
            )}
          </>
        )}
      </main>
    </div>
  );
};
