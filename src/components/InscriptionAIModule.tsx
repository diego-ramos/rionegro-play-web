import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Bot,
  Camera,
  CheckCircle2,
  FileCheck2,
  FileText,
  KeyRound,
  Loader2,
  Lock,
  MessageCircle,
  Pencil,
  QrCode,
  ScanLine,
  Settings,
  ShieldAlert,
  ShieldCheck,
  Smartphone,
  Unlink,
  Upload,
  UserCheck,
  Wifi,
  WifiOff,
  X,
} from 'lucide-react';
import { computeImerCategoryFromBirthDate, PLAYER_POSITIONS } from '../config/env';
import { useTournament } from '../context/TournamentContext';
import { ApiError, apiClient } from '../services/apiClient';
import {
  ApproveInscriptionResponse,
  CreateScannerStationResponse,
  DocumentUploadItem,
  HabeasDataMethod,
  OperatorScannerStationStatus,
  PlayerCarnet,
  ScannerTarget,
  ValidateInscriptionResponse,
} from '../types/rionegroPlay';
import { compressDocumentImage, compressPortraitPhoto } from '../utils/imageCompress';
import { whatsappPresetLinks } from '../utils/whatsappLinks';
import {
  CameraCaptureModal,
  CameraCaptureMode,
  CameraCaptureResult,
} from './CameraCaptureModal';
import { HabeasConsentSection } from './HabeasConsentSection';
import { RemoteScannerModal } from './RemoteScannerModal';

const PC_SCANNER_STATION_KEY = 'rp_pc_scanner_station_v1';

function readStoredPcStation(): CreateScannerStationResponse | null {
  try {
    const raw = sessionStorage.getItem(PC_SCANNER_STATION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as CreateScannerStationResponse;
    if (!parsed?.stationId || !parsed?.operatorSecret) return null;
    if (parsed.expiresAtISO && Date.parse(parsed.expiresAtISO) <= Date.now()) {
      sessionStorage.removeItem(PC_SCANNER_STATION_KEY);
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

function saveStoredPcStation(station: CreateScannerStationResponse | null): void {
  try {
    if (station) {
      sessionStorage.setItem(PC_SCANNER_STATION_KEY, JSON.stringify(station));
    } else {
      sessionStorage.removeItem(PC_SCANNER_STATION_KEY);
    }
  } catch {
    // ignore storage errors
  }
}

interface UploadedDocSlot {
  name: string;
  sizeKb: number;
  isPdf: boolean;
  mimeType: string;
  base64Data: string;
  previewDataUrl?: string;
  sidesCount?: 1 | 2;
  fromCamera?: boolean;
}

export const InscriptionAIModule: React.FC = () => {
  const {
    authSession,
    openLoginModal,
    teams,
    players,
    rosterPlayers,
    addLocalCarnet,
    refreshPilotData,
    setActiveTab,
    openWhatsAppModal,
  } = useTournament();

  const canInscribe = authSession?.role === 'OPERADOR' || authSession?.role === 'ADMIN_IMER';
  const isAdmin = authSession?.role === 'ADMIN_IMER';

  const [enrollmentMode, setEnrollmentMode] = useState<'IA' | 'MANUAL'>('IA');

  const [acudienteTipoDoc, setAcudienteTipoDoc] = useState('CC');
  const [acudienteNumDoc, setAcudienteNumDoc] = useState('');
  const [acudienteNombre, setAcudienteNombre] = useState('');
  const [acudienteTelefono, setAcudienteTelefono] = useState('');
  const [scanningGuardianId, setScanningGuardianId] = useState(false);
  const [guardianScanNote, setGuardianScanNote] = useState<string | null>(null);

  const [clubId, setClubId] = useState('');
  const [dorsal, setDorsal] = useState('');
  const [posicion, setPosicion] = useState('');
  const [sexo, setSexo] = useState<'' | 'M' | 'F' | 'NB'>('');

  const [habeasAccepted, setHabeasAccepted] = useState(false);
  const [habeasMethod, setHabeasMethod] = useState<HabeasDataMethod>('FIRMA_EN_PANTALLA');
  const [habeasFirmaDataUrl, setHabeasFirmaDataUrl] = useState('');
  const [consentSessionId, setConsentSessionId] = useState('');
  const [waPreAuthConfirmed, setWaPreAuthConfirmed] = useState(false);
  const [waPreAuthPhone, setWaPreAuthPhone] = useState('');
  const [waPreAuthMessageId, setWaPreAuthMessageId] = useState('');
  const [consentResetSignal, setConsentResetSignal] = useState(0);

  // Editable athlete fields (used both for AI correction and Manual contingency mode)
  const [editingAiFields, setEditingAiFields] = useState(false);
  const [docTipo, setDocTipo] = useState('TI');
  const [docNumero, setDocNumero] = useState('');
  const [athleteNombres, setAthleteNombres] = useState('');
  const [athleteApellidos, setAthleteApellidos] = useState('');
  const [athleteFechaNac, setAthleteFechaNac] = useState('');
  const [athleteEps, setAthleteEps] = useState('');
  const [motivoManual, setMotivoManual] = useState('Documento físico verificado en mesa');
  const [lastApprovedDocNumber, setLastApprovedDocNumber] = useState('');

  const [idDocSlot, setIdDocSlot] = useState<UploadedDocSlot | null>(null);
  const [epsDocSlot, setEpsDocSlot] = useState<UploadedDocSlot | null>(null);
  const [portraitDataUrl, setPortraitDataUrl] = useState('');
  const [portraitSizeKb, setPortraitSizeKb] = useState<number | null>(null);
  const [cameraModalTarget, setCameraModalTarget] = useState<
    'IDENTITY' | 'EPS' | 'PORTRAIT' | 'GUARDIAN_ID' | null
  >(null);

  const [scannerStation, setScannerStation] = useState<CreateScannerStationResponse | null>(() =>
    readStoredPcStation()
  );
  const [scannerStatus, setScannerStatus] = useState<OperatorScannerStationStatus | null>(null);
  const [scannerModalMode, setScannerModalMode] = useState<'PAIR' | 'SCAN' | null>(null);
  const [scannerTarget, setScannerTarget] = useState<ScannerTarget>('IDENTITY');
  const [scannerBusy, setScannerBusy] = useState(false);

  const isScannerReady = Boolean(scannerStation && scannerStatus?.paired);

  const [validating, setValidating] = useState(false);
  const [approving, setApproving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [validationResult, setValidationResult] = useState<ValidateInscriptionResponse | null>(null);
  const [approvedResult, setApprovedResult] = useState<ApproveInscriptionResponse | null>(null);

  const idInputRef = useRef<HTMLInputElement | null>(null);
  const epsInputRef = useRef<HTMLInputElement | null>(null);
  const portraitInputRef = useRef<HTMLInputElement | null>(null);
  const guardianIdInputRef = useRef<HTMLInputElement | null>(null);

  const availablePlayers = useMemo(
    () => (players.length > 0 ? players : rosterPlayers),
    [players, rosterPlayers]
  );

  const parsedDorsal = dorsal.trim() ? Number(dorsal.trim()) : NaN;
  const isDorsalValid =
    Number.isInteger(parsedDorsal) && parsedDorsal >= 1 && parsedDorsal <= 99;

  const normalizedPhone = acudienteTelefono.replace(/\D/g, '');
  const isPhoneValid = normalizedPhone.length >= 10 && normalizedPhone.length <= 15;

  const normalizedGuardianDoc = acudienteNumDoc.replace(/[^0-9A-Za-z]/g, '').toUpperCase();
  const isGuardianDocValid =
    normalizedGuardianDoc.length >= 5 && normalizedGuardianDoc.length <= 20;

  const isConsentEvidenceReady =
    habeasMethod === 'FIRMA_EN_PANTALLA'
      ? Boolean(habeasFirmaDataUrl)
      : habeasMethod === 'FIRMA_QR_MOVIL'
      ? Boolean(consentSessionId && habeasFirmaDataUrl)
      : Boolean(consentSessionId && waPreAuthConfirmed);

  const isPreAuthUnlocked = habeasAccepted && isConsentEvidenceReady;

  const derivedFromBirth = useMemo(
    () => computeImerCategoryFromBirthDate(athleteFechaNac),
    [athleteFechaNac]
  );

  const activeCategory = useMemo(() => {
    if (enrollmentMode === 'MANUAL') {
      return derivedFromBirth && derivedFromBirth.categoryId !== 'FUERA_DE_RANGO'
        ? derivedFromBirth.categoryId
        : '';
    }
    if (editingAiFields && derivedFromBirth) {
      return derivedFromBirth.categoryId !== 'FUERA_DE_RANGO'
        ? derivedFromBirth.categoryId
        : '';
    }
    return validationResult?.categoriaAsignada || '';
  }, [enrollmentMode, editingAiFields, derivedFromBirth, validationResult]);

  const activeAge = useMemo(() => {
    if (enrollmentMode === 'MANUAL' || editingAiFields) {
      return derivedFromBirth?.age ?? -1;
    }
    return validationResult?.edadCalculada ?? -1;
  }, [enrollmentMode, editingAiFields, derivedFromBirth, validationResult]);

  const isBirthOutOfRange =
    (enrollmentMode === 'MANUAL' || editingAiFields) &&
    derivedFromBirth?.categoryId === 'FUERA_DE_RANGO';

  const eligibleTeams = useMemo(() => {
    if (!activeCategory) return [];
    return teams.filter(
      (t) => t.categoriaId.toLowerCase() === activeCategory.toLowerCase()
    );
  }, [teams, activeCategory]);

  const selectedTeam = useMemo(() => teams.find((t) => t.id === clubId), [teams, clubId]);

  const isCategoryValid = Boolean(
    activeCategory &&
      selectedTeam &&
      selectedTeam.categoriaId.toLowerCase() === activeCategory.toLowerCase()
  );

  const teamTakenPlayers = useMemo(
    () => availablePlayers.filter((p) => p.clubId === clubId),
    [availablePlayers, clubId]
  );

  const dorsalConflictPlayer = isDorsalValid
    ? teamTakenPlayers.find((p) => p.dorsal === parsedDorsal)
    : undefined;

  const sortedTakenDorsals = useMemo(
    () => [...new Set(teamTakenPlayers.map((p) => p.dorsal))].sort((a, b) => a - b),
    [teamTakenPlayers]
  );

  useEffect(() => {
    if (clubId !== '' && !teams.some((t) => t.id === clubId)) {
      setClubId('');
    }
  }, [teams, clubId]);

  const handleStationInvalid = useCallback(() => {
    saveStoredPcStation(null);
    setScannerStation(null);
    setScannerStatus(null);
    setScannerModalMode((prev) => (prev === 'SCAN' ? null : prev));
  }, []);

  // Poll station heartbeat while idle so PC always shows whether the 3D phone stand is online
  useEffect(() => {
    if (!canInscribe || !scannerStation || scannerModalMode !== null) {
      return;
    }
    let cancelled = false;
    let timerId: number | null = null;

    const refreshStatus = async () => {
      try {
        const status = await apiClient.getScannerStationStatus(
          scannerStation.stationId,
          scannerStation.operatorSecret,
          null
        );
        if (cancelled) return;
        setScannerStatus(status);
      } catch (err: unknown) {
        if (cancelled) return;
        if (err instanceof ApiError && (err.status === 401 || err.status === 404)) {
          handleStationInvalid();
          return;
        }
      }
      if (!cancelled) {
        timerId = window.setTimeout(() => void refreshStatus(), 4000);
      }
    };

    void refreshStatus();
    return () => {
      cancelled = true;
      if (timerId !== null) window.clearTimeout(timerId);
    };
  }, [canInscribe, scannerStation, scannerModalMode, handleStationInvalid]);

  const handleOpenPairScanner = async () => {
    setErrorMsg(null);
    if (scannerStation) {
      setScannerModalMode('PAIR');
      return;
    }
    setScannerBusy(true);
    try {
      const created = await apiClient.createScannerStation(
        authSession?.displayName || 'Operador'
      );
      saveStoredPcStation(created);
      setScannerStation(created);
      setScannerStatus(null);
      setScannerModalMode('PAIR');
    } catch (err: unknown) {
      setErrorMsg(
        err instanceof Error ? err.message : 'No se pudo crear la estación de escaneo 3D.'
      );
    } finally {
      setScannerBusy(false);
    }
  };

  const handleRegenerateStation = async () => {
    setErrorMsg(null);
    if (scannerStation) {
      void apiClient
        .deleteScannerStation(scannerStation.stationId, scannerStation.operatorSecret)
        .catch(() => undefined);
    }
    const created = await apiClient.createScannerStation(
      authSession?.displayName || 'Operador'
    );
    saveStoredPcStation(created);
    setScannerStation(created);
    setScannerStatus(null);
  };

  const handleUnpairStation = async () => {
    if (scannerStation) {
      void apiClient
        .deleteScannerStation(scannerStation.stationId, scannerStation.operatorSecret)
        .catch(() => undefined);
    }
    saveStoredPcStation(null);
    setScannerStation(null);
    setScannerStatus(null);
    setScannerModalMode(null);
  };

  const triggerDocumentCapture = (target: ScannerTarget, forceLocal = false) => {
    if (!forceLocal && isScannerReady) {
      setScannerTarget(target);
      setScannerModalMode('SCAN');
      return;
    }
    setCameraModalTarget(target);
  };

  const handleQrSigned = useCallback((sessionId: string, firmaDataUrl: string) => {
    setConsentSessionId(sessionId);
    setHabeasFirmaDataUrl(firmaDataUrl);
    setWaPreAuthConfirmed(false);
    setWaPreAuthPhone('');
    setWaPreAuthMessageId('');
    setErrorMsg(null);
  }, []);

  const handleWhatsappPreAuthorized = useCallback(
    (sessionId: string, waPhone: string, waMessageId: string) => {
      setConsentSessionId(sessionId);
      setHabeasFirmaDataUrl('');
      setWaPreAuthConfirmed(true);
      setWaPreAuthPhone(waPhone);
      setWaPreAuthMessageId(waMessageId);
      const trimmedWa = waPhone.trim();
      // Only auto-fill phone input if Meta sent a standard dialable number (never overwrite with a BSUID like CO.1627...)
      if (/^\d{10,15}$/.test(trimmedWa)) {
        setAcudienteTelefono((prev) => (prev.trim() ? prev : trimmedWa));
      }
      setErrorMsg(null);
    },
    []
  );

  const handleRemoteSessionCleared = useCallback(() => {
    setConsentSessionId('');
    setHabeasFirmaDataUrl('');
    setWaPreAuthConfirmed(false);
    setWaPreAuthPhone('');
    setWaPreAuthMessageId('');
  }, []);

  const handleMethodChange = (next: HabeasDataMethod) => {
    setHabeasMethod(next);
    setConsentSessionId('');
    setHabeasFirmaDataUrl('');
    setWaPreAuthConfirmed(false);
    setWaPreAuthPhone('');
    setWaPreAuthMessageId('');
  };

  const readFileAsSlot = async (file: File): Promise<UploadedDocSlot> => {
    const isPdf = file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf');
    if (!isPdf) {
      const compressed = await compressDocumentImage(file);
      return {
        name: file.name,
        sizeKb: compressed.sizeKb,
        isPdf: false,
        mimeType: compressed.mimeType,
        base64Data: compressed.base64Data,
        previewDataUrl: compressed.dataUrl,
        sidesCount: 1,
        fromCamera: false,
      };
    }

    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => {
        const dataUrl = reader.result as string;
        resolve({
          name: file.name,
          sizeKb: Math.max(1, Math.round(file.size / 1024)),
          isPdf: true,
          mimeType: 'application/pdf',
          base64Data: dataUrl.split(',')[1] || '',
        });
      };
      reader.onerror = () => reject(new Error('No se pudo leer el archivo PDF seleccionado.'));
      reader.readAsDataURL(file);
    });
  };

  const handleFileChange = async (
    target: 'IDENTITY' | 'EPS',
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setErrorMsg(null);
    setApprovedResult(null);
    try {
      const slot = await readFileAsSlot(file);
      if (target === 'IDENTITY') setIdDocSlot(slot);
      else setEpsDocSlot(slot);
    } catch (err: unknown) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'No se pudo procesar el documento seleccionado.'
      );
    }
  };

  const handleClearDocSlot = (target: 'IDENTITY' | 'EPS') => {
    if (target === 'IDENTITY') {
      setIdDocSlot(null);
      if (idInputRef.current) idInputRef.current.value = '';
    } else {
      setEpsDocSlot(null);
      if (epsInputRef.current) epsInputRef.current.value = '';
    }
  };

  const runGuardianIdScan = async (
    mimeType: string,
    base64Data: string,
    filename?: string
  ) => {
    setErrorMsg(null);
    setGuardianScanNote(null);
    setScanningGuardianId(true);
    try {
      const res = await apiClient.scanGuardianId([
        {
          role: 'IDENTITY',
          mimeType,
          contentBase64: base64Data,
          filename: filename || 'cedula-acudiente.jpg',
        },
      ]);
      if (res.tipoDocumento) {
        const cleanType = res.tipoDocumento.toUpperCase();
        if (['CC', 'CE', 'PPT', 'TI'].includes(cleanType)) {
          setAcudienteTipoDoc(cleanType);
        }
      }
      if (res.numeroDocumento) {
        setAcudienteNumDoc(res.numeroDocumento);
      }
      if (res.nombreCompleto) {
        setAcudienteNombre(res.nombreCompleto);
      }
      setGuardianScanNote(
        res.documentoValido
          ? `Datos del acudiente leídos con IA (${Math.round(res.confianzaIA * 100)}%) — verifica antes de continuar.`
          : 'La IA leyó datos parciales del documento del acudiente; completa o corrige manualmente.'
      );
    } catch (err: unknown) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'No se pudo leer el documento del acudiente con IA. Puedes digitarlo manualmente.'
      );
    } finally {
      setScanningGuardianId(false);
    }
  };

  const handleGuardianFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const slot = await readFileAsSlot(file);
      await runGuardianIdScan(slot.mimeType, slot.base64Data, slot.name);
    } catch (err: unknown) {
      setErrorMsg(
        err instanceof Error ? err.message : 'No se pudo leer el archivo del acudiente.'
      );
    }
  };

  const applyCapturedDocument = (
    activeTarget: 'IDENTITY' | 'EPS' | 'PORTRAIT' | 'GUARDIAN_ID' | null,
    result: CameraCaptureResult
  ) => {
    setErrorMsg(null);
    setApprovedResult(null);

    if (activeTarget === 'GUARDIAN_ID') {
      void runGuardianIdScan(result.mimeType, result.base64Data, result.filename);
      return;
    }

    if (activeTarget === 'IDENTITY') {
      setIdDocSlot({
        name:
          result.sidesCount === 2
            ? 'Documento (Frente + Reverso)'
            : 'Documento escaneado (Cámara)',
        sizeKb: result.sizeKb,
        isPdf: false,
        mimeType: result.mimeType,
        base64Data: result.base64Data,
        previewDataUrl: result.dataUrl,
        sidesCount: result.sidesCount ?? 1,
        fromCamera: true,
      });
      if (idInputRef.current) idInputRef.current.value = '';
    } else if (activeTarget === 'EPS') {
      setEpsDocSlot({
        name: 'Certificado EPS (Cámara)',
        sizeKb: result.sizeKb,
        isPdf: false,
        mimeType: result.mimeType,
        base64Data: result.base64Data,
        previewDataUrl: result.dataUrl,
        sidesCount: 1,
        fromCamera: true,
      });
      if (epsInputRef.current) epsInputRef.current.value = '';
    } else if (activeTarget === 'PORTRAIT') {
      setPortraitDataUrl(result.dataUrl);
      setPortraitSizeKb(result.sizeKb);
      if (portraitInputRef.current) portraitInputRef.current.value = '';
    }
  };

  const handleCameraConfirm = (result: CameraCaptureResult) => {
    const activeTarget = cameraModalTarget;
    setCameraModalTarget(null);
    applyCapturedDocument(activeTarget, result);
  };

  const handleRemoteScannerConfirm = (result: CameraCaptureResult) => {
    const activeTarget = scannerTarget;
    setScannerModalMode(null);
    applyCapturedDocument(activeTarget, result);
  };

  const handlePortraitChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setErrorMsg(null);
    setApprovedResult(null);
    try {
      const compressed = await compressPortraitPhoto(file);
      setPortraitDataUrl(compressed.dataUrl);
      setPortraitSizeKb(compressed.sizeKb);
    } catch (err: unknown) {
      setErrorMsg(
        err instanceof Error ? err.message : 'No se pudo procesar la fotografía del deportista.'
      );
    }
  };

  const handleClearPortrait = () => {
    setPortraitDataUrl('');
    setPortraitSizeKb(null);
    if (portraitInputRef.current) portraitInputRef.current.value = '';
  };

  const handleValidate = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setApprovedResult(null);

    if (teams.length === 0) {
      setErrorMsg('No hay equipos registrados aún. Crea primero los equipos en Panel Admin.');
      return;
    }

    if (!clubId) {
      setErrorMsg('Debes seleccionar el Club / Escuela del deportista.');
      return;
    }

    if (!habeasAccepted || !acudienteNombre.trim() || !isGuardianDocValid) {
      setErrorMsg(
        'Debes ingresar el documento (mín. 5 caracteres) y nombre completo del acudiente, y marcar la certificación de autorización Ley 1581/2012.'
      );
      return;
    }

    if (!isConsentEvidenceReady) {
      setErrorMsg(
        habeasMethod === 'WHATSAPP_24H'
          ? 'Autorización previa requerida: genera el QR de WhatsApp y espera a que el acudiente envíe AUTORIZO antes de procesar los documentos del menor con IA.'
          : habeasMethod === 'FIRMA_QR_MOVIL'
          ? 'Autorización previa requerida: genera el QR de firma móvil y espera la firma del acudiente antes de procesar los documentos del menor con IA.'
          : 'Autorización previa requerida: registra la firma manuscrita del acudiente en pantalla antes de procesar los documentos del menor con IA.'
      );
      return;
    }

    if (!isPhoneValid) {
      setErrorMsg(
        'El teléfono / WhatsApp del acudiente es obligatorio y debe tener entre 10 y 15 dígitos (ej. 3001234567 o 573001234567).'
      );
      return;
    }

    if (!isDorsalValid) {
      setErrorMsg('El dorsal es obligatorio y debe ser un número entero entre 1 y 99.');
      return;
    }

    const files: DocumentUploadItem[] = [];
    if (idDocSlot) {
      files.push({
        role: epsDocSlot ? 'IDENTITY' : 'COMBINED',
        mimeType: idDocSlot.mimeType,
        contentBase64: idDocSlot.base64Data,
        filename: idDocSlot.name,
      });
    }
    if (epsDocSlot) {
      files.push({
        role: 'EPS',
        mimeType: epsDocSlot.mimeType,
        contentBase64: epsDocSlot.base64Data,
        filename: epsDocSlot.name,
      });
    }

    if (files.length === 0) {
      setErrorMsg('Adjunta al menos 1 documento (Tarjeta de Identidad / Registro Civil y/o EPS).');
      return;
    }

    const resolvedPosicion = posicion.trim() || 'Sin definir';
    setValidating(true);
    try {
      const res = await apiClient.validateInscription({
        habeasDataAccepted: true,
        acudienteTipoDocumento: acudienteTipoDoc,
        acudienteNumeroDocumento: normalizedGuardianDoc,
        acudienteNombre: acudienteNombre.trim(),
        acudienteTelefono: normalizedPhone,
        clubId,
        dorsalSugerido: parsedDorsal,
        posicion: resolvedPosicion,
        files,
        habeasDataMetodo: habeasMethod,
        habeasDataFirmaDataUrl:
          habeasMethod === 'FIRMA_EN_PANTALLA' ? habeasFirmaDataUrl || undefined : undefined,
        consentSessionId:
          habeasMethod === 'FIRMA_QR_MOVIL' || habeasMethod === 'WHATSAPP_24H'
            ? consentSessionId || undefined
            : undefined,
      });
      setValidationResult(res);
      setEditingAiFields(false);
      setDocTipo(res.tipoDocumento || 'TI');
      setDocNumero(res.numeroDocumento || '');
      setAthleteNombres(res.nombres || '');
      setAthleteApellidos(res.apellidos || '');
      setAthleteFechaNac(res.fechaNacimiento || '');
      setAthleteEps(res.epsDetectada || '');
      setSexo(
        res.sexo === 'M' || res.sexo === 'F' || res.sexo === 'NB' ? res.sexo : ''
      );
    } catch (err: unknown) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'Error validando documentos con el servidor del piloto.'
      );
    } finally {
      setValidating(false);
    }
  };

  const handleApprove = async () => {
    const isManual = enrollmentMode === 'MANUAL';
    if (!isManual && (!validationResult || (!validationResult.documentoValido && !editingAiFields))) {
      return;
    }
    setErrorMsg(null);

    const finalTipoDoc = (isManual || editingAiFields ? docTipo : validationResult?.tipoDocumento) || 'TI';
    const finalNumDoc = (isManual || editingAiFields ? docNumero : validationResult?.numeroDocumento || '').trim();
    const finalNombres = (isManual || editingAiFields ? athleteNombres : validationResult?.nombres || '').trim();
    const finalApellidos = (isManual || editingAiFields ? athleteApellidos : validationResult?.apellidos || '').trim();
    const finalFechaNac = (isManual || editingAiFields ? athleteFechaNac : validationResult?.fechaNacimiento || '').trim();
    const finalEps = (isManual || editingAiFields ? athleteEps : validationResult?.epsDetectada || '').trim() || 'EPS VERIFICADA';

    if (!habeasAccepted || !acudienteNombre.trim() || !isGuardianDocValid) {
      setErrorMsg(
        'Debes ingresar el documento (mín. 5 caracteres) y nombre completo del acudiente, y marcar la certificación de autorización Ley 1581/2012.'
      );
      return;
    }

    if (!isConsentEvidenceReady) {
      setErrorMsg(
        habeasMethod === 'WHATSAPP_24H'
          ? 'Autorización previa requerida: genera el QR de WhatsApp y espera la confirmación AUTORIZO del acudiente antes de emitir el carné.'
          : habeasMethod === 'FIRMA_QR_MOVIL'
          ? 'Genera el código QR y espera a que el acudiente firme desde el celular antes de emitir el carné (o cambia de método digital).'
          : 'Registra la firma manuscrita del acudiente en pantalla antes de emitir el carné (o cambia a Firma con QR / WhatsApp).'
      );
      return;
    }
    if (!finalNumDoc || !finalNombres || !finalFechaNac) {
      setErrorMsg('Número de documento, nombres y fecha de nacimiento son obligatorios.');
      return;
    }
    if (isBirthOutOfRange || !activeCategory) {
      setErrorMsg('La fecha de nacimiento es inválida o está fuera del rango IMER (5 a 18 años).');
      return;
    }
    if (!isCategoryValid) {
      setErrorMsg(
        `Inscripción bloqueada: debes asociar un equipo de categoría ${activeCategory}.`
      );
      return;
    }
    if (!isPhoneValid) {
      setErrorMsg(
        'El teléfono / WhatsApp del acudiente es obligatorio y debe tener entre 10 y 15 dígitos (ej. 3001234567 o 573001234567).'
      );
      return;
    }
    if (!isDorsalValid) {
      setErrorMsg('El dorsal es obligatorio y debe ser un número entero entre 1 y 99.');
      return;
    }
    if (dorsalConflictPlayer) {
      setErrorMsg(
        `El dorsal #${parsedDorsal} ya está ocupado por ${dorsalConflictPlayer.nombres} ${dorsalConflictPlayer.apellidos} en este equipo. Elige otro dorsal.`
      );
      return;
    }

    const aiWasModified =
      !isManual &&
      Boolean(
        validationResult &&
          (finalTipoDoc !== (validationResult.tipoDocumento || 'TI') ||
            finalNumDoc !== (validationResult.numeroDocumento || '') ||
            finalNombres !== (validationResult.nombres || '') ||
            finalApellidos !== (validationResult.apellidos || '') ||
            finalFechaNac !== (validationResult.fechaNacimiento || '') ||
            finalEps !== (validationResult.epsDetectada || 'EPS VERIFICADA'))
      );

    const resolvedPosicion = posicion.trim() || 'Sin definir';
    setApproving(true);
    try {
      const approved = await apiClient.approveInscription({
        habeasDataAccepted: true,
        tipoDocumento: finalTipoDoc,
        numeroDocumento: finalNumDoc,
        nombres: finalNombres,
        apellidos: finalApellidos,
        fechaNacimiento: finalFechaNac,
        sexo: sexo || undefined,
        clubId,
        dorsal: parsedDorsal,
        posicion: resolvedPosicion,
        epsDetectada: finalEps,
        estadoAfiliacion: isManual ? 'ACTIVO' : validationResult?.estadoAfiliacion || 'ACTIVO',
        acudienteTipoDocumento: acudienteTipoDoc,
        acudienteNumeroDocumento: normalizedGuardianDoc,
        acudienteNombre: acudienteNombre.trim(),
        acudienteTelefono: normalizedPhone,
        fotoDataUrl: portraitDataUrl || undefined,
        origenValidacion: isManual ? 'MANUAL' : aiWasModified ? 'IA_EDITADA' : 'IA',
        motivoManual: isManual ? motivoManual : undefined,
        habeasDataMetodo: habeasMethod,
        habeasDataFirmaDataUrl:
          habeasMethod === 'FIRMA_EN_PANTALLA' || habeasMethod === 'FIRMA_QR_MOVIL'
            ? habeasFirmaDataUrl || undefined
            : undefined,
        consentSessionId:
          habeasMethod === 'FIRMA_QR_MOVIL' || habeasMethod === 'WHATSAPP_24H'
            ? consentSessionId || undefined
            : undefined,
      });

      setApprovedResult(approved);
      setLastApprovedDocNumber(finalNumDoc);
      const localCarnet: PlayerCarnet = {
        id: approved.carnetId,
        numeroDocumento: finalNumDoc,
        tipoDocumento: finalTipoDoc,
        nombres: approved.nombres,
        apellidos: approved.apellidos,
        fechaNacimiento: finalFechaNac,
        edad: activeAge > 0 ? activeAge : 12,
        categoria: approved.categoriaAsignada,
        club: approved.clubNombre,
        barrio: selectedTeam?.barrio || 'Rionegro',
        dorsal: approved.dorsal,
        posicion: resolvedPosicion,
        eps: finalEps,
        estadoEps: 'ACTIVO',
        factorRh: 'O+',
        estadoDeportivo: 'HABILITADO',
        motivoEstado: isManual
          ? `Inscripción manual (${motivoManual}) · EPS Activa`
          : 'Inscrito con IA · EPS Activa',
        hashCriptograficoQR: approved.carnetHash,
        fechaExpedicion: new Date().toISOString(),
        vigencia: 'Piloto 2026',
        fotoUrl: portraitDataUrl,
        acudiente: acudienteNombre.trim(),
        telefonoAcudiente: normalizedPhone,
        golesTorneo: 0,
        tarjetasAmarillas: 0,
        tarjetasRojas: 0,
      };
      addLocalCarnet(localCarnet);
      setAcudienteTipoDoc('CC');
      setAcudienteNumDoc('');
      setAcudienteNombre('');
      setAcudienteTelefono('');
      setGuardianScanNote(null);
      setHabeasAccepted(false);
      setHabeasFirmaDataUrl('');
      setConsentSessionId('');
      setWaPreAuthConfirmed(false);
      setWaPreAuthPhone('');
      setWaPreAuthMessageId('');
      setConsentResetSignal((n) => n + 1);
      setClubId('');
      setDorsal('');
      setPosicion('');
      setSexo('');
      setEditingAiFields(false);
      if (isManual) {
        setDocTipo('TI');
        setDocNumero('');
        setAthleteNombres('');
        setAthleteApellidos('');
        setAthleteFechaNac('');
        setAthleteEps('');
      }
      setIdDocSlot(null);
      setEpsDocSlot(null);
      if (idInputRef.current) idInputRef.current.value = '';
      if (epsInputRef.current) epsInputRef.current.value = '';
      handleClearPortrait();
      await refreshPilotData();
    } catch (err: unknown) {
      setErrorMsg(
        err instanceof Error ? err.message : 'No fue posible aprobar la inscripción.'
      );
    } finally {
      setApproving(false);
    }
  };

  if (!canInscribe) {
    return (
      <div className="mx-auto max-w-xl rounded-2xl border border-slate-800 bg-slate-900 p-8 text-center space-y-4">
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-sky-500/15 border border-sky-500/40 text-sky-400">
          <Lock className="h-7 w-7" />
        </div>
        <h2 className="text-xl font-black text-white">Inscripción Cero Papel con IA</h2>
        <p className="text-sm text-slate-300">
          {authSession ? (
            <>
              Tu sesión actual (<strong>{authSession.role}</strong>) no tiene permiso para matricular deportistas. Ingresa con rol <strong>OPERADOR</strong> o <strong>ADMIN_IMER</strong> para validar documentos y emitir carnés QR.
            </>
          ) : (
            <>
              Esta sección requiere rol <strong>OPERADOR</strong> o <strong>ADMIN_IMER</strong> para proteger la cuota de IA, validar documentos (TI / RC + EPS) y emitir carnés QR oficiales.
            </>
          )}
        </p>
        <div className="flex flex-wrap justify-center gap-3">
          <button
            type="button"
            onClick={() => openLoginModal('OPERADOR')}
            className="inline-flex items-center gap-2 rounded-xl bg-[#009FE3] hover:bg-sky-400 px-5 py-3 text-xs font-black text-slate-950 cursor-pointer"
          >
            <KeyRound className="h-4 w-4" />
            Ingresar con PIN OPERADOR
          </button>
          <button
            type="button"
            onClick={() => openLoginModal('ADMIN_IMER')}
            className="inline-flex items-center gap-2 rounded-xl bg-[#16325C] hover:bg-blue-900 px-5 py-3 text-xs font-black text-white cursor-pointer"
          >
            <KeyRound className="h-4 w-4 text-[#EFC526]" />
            Ingresar como ADMIN_IMER
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="rounded-2xl border border-slate-800 bg-gradient-to-r from-slate-900 via-slate-900 to-sky-950/40 p-5 shadow-xl flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="inline-flex items-center gap-2 rounded-full border border-sky-400/40 bg-sky-500/10 px-3 py-1 text-xs font-bold text-sky-300">
            <Bot className="h-3.5 w-3.5" />
            MÓDULO 1 • INSCRIPCIÓN CERO PAPEL CON IA (BACKEND SERVIDOR)
          </div>
          <h2 className="mt-2 text-xl sm:text-2xl font-black text-white">
            Validación Documental TI / RC + EPS con Consentimiento Ley 1581
          </h2>
          <p className="mt-1 text-xs sm:text-sm text-slate-300">
            Escanea el documento físico (incluso frente + reverso), el certificado EPS y la foto retrato directo con la cámara del dispositivo —o sube archivos PDF/imagen—: viajan cifrados por HTTPS sin guardarse en galería ni en el servidor (Ley 1581).
          </p>
        </div>
        <span className="rounded-xl border border-sky-500/40 bg-sky-500/15 px-3 py-1.5 text-[11px] font-black text-sky-300">
          Rol {authSession?.role} • {authSession?.displayName}
        </span>
      </div>

      {/* Mode Switch: AI Primary vs Manual Contingency */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-800 bg-slate-900 p-3">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => {
              setEnrollmentMode('IA');
              setErrorMsg(null);
              setApprovedResult(null);
            }}
            className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-black cursor-pointer transition ${
              enrollmentMode === 'IA'
                ? 'bg-[#009FE3] text-slate-950'
                : 'border border-slate-700 bg-slate-950 text-slate-300 hover:border-sky-400'
            }`}
          >
            <Bot className="h-3.5 w-3.5" />
            Validación con IA (Principal)
          </button>
          <button
            type="button"
            onClick={() => {
              setEnrollmentMode('MANUAL');
              setErrorMsg(null);
              setApprovedResult(null);
              setEditingAiFields(false);
            }}
            className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-black cursor-pointer transition ${
              enrollmentMode === 'MANUAL'
                ? 'bg-amber-400 text-slate-950'
                : 'border border-slate-700 bg-slate-950 text-slate-300 hover:border-amber-400'
            }`}
          >
            <Pencil className="h-3.5 w-3.5" />
            Registro Manual (Contingencia)
          </button>
        </div>
        <span className="text-[11px] text-slate-400">
          {enrollmentMode === 'IA'
            ? 'Flujo recomendado: lectura automática de TI/RC + EPS con IA'
            : 'Plan B auditable: aplica las mismas reglas IMER de edad, categoría y dorsal'}
        </span>
      </div>

      {/* Overhead 3D Stand Remote Scanner Pairing Bar */}
      <div className="rounded-2xl border border-slate-800 bg-slate-900 px-4 py-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <div
            className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border ${
              isScannerReady && scannerStatus?.mobileOnline
                ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-400'
                : scannerStation
                ? 'border-amber-500/40 bg-amber-500/15 text-amber-300'
                : 'border-sky-500/40 bg-sky-500/15 text-sky-400'
            }`}
          >
            <Smartphone className="h-4 w-4" />
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-black text-white">
                Estación Escáner Cenital 3D
              </span>
              {scannerStation && (
                <span className="rounded-md bg-slate-950 border border-slate-700 px-2 py-0.5 font-mono text-[11px] font-black text-[#EFC526]">
                  {scannerStation.stationCode}
                </span>
              )}
              {scannerStation && (
                <span
                  className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-black ${
                    isScannerReady && scannerStatus?.mobileOnline
                      ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300'
                      : isScannerReady
                      ? 'border-amber-500/40 bg-amber-500/15 text-amber-300'
                      : 'border-sky-500/40 bg-sky-500/15 text-sky-300'
                  }`}
                >
                  {isScannerReady && scannerStatus?.mobileOnline ? (
                    <>
                      <Wifi className="h-3 w-3" />
                      Móvil en línea
                    </>
                  ) : isScannerReady ? (
                    <>
                      <WifiOff className="h-3 w-3" />
                      Móvil en espera
                    </>
                  ) : (
                    'Esperando vínculo QR'
                  )}
                </span>
              )}
            </div>
            <p className="text-[11px] text-slate-400">
              {isScannerReady
                ? 'Celular fijo en soporte 3D listo para disparo remoto desde este PC (cédula, TI/RC y carné EPS).'
                : 'Opcional: vincula un celular en soporte cenital 3D para disparar fotos nítidas desde el PC sin vibración.'}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            disabled={scannerBusy}
            onClick={() => void handleOpenPairScanner()}
            className="inline-flex items-center gap-1.5 rounded-xl border border-sky-500/40 bg-sky-500/15 hover:bg-sky-500/25 px-3 py-2 text-xs font-black text-sky-300 cursor-pointer disabled:opacity-50"
          >
            {scannerBusy ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <QrCode className="h-3.5 w-3.5" />
            )}
            {scannerStation ? 'Ver QR / Código' : 'Vincular Escáner 3D'}
          </button>
          {scannerStation && (
            <button
              type="button"
              onClick={() => void handleUnpairStation()}
              className="inline-flex items-center gap-1 rounded-xl border border-rose-500/40 bg-rose-950/35 hover:bg-rose-900/50 px-2.5 py-2 text-xs font-bold text-rose-300 cursor-pointer"
              title="Desvincular estación escáner 3D"
            >
              <Unlink className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      </div>

      {enrollmentMode === 'MANUAL' ? (
        <div className="rounded-2xl border border-slate-800 bg-slate-900 p-5 space-y-4">
          <div className="rounded-xl border border-amber-500/40 bg-amber-950/35 px-3.5 py-2.5 text-xs text-amber-200 flex items-start gap-2">
            <AlertTriangle className="h-4 w-4 shrink-0 text-amber-400 mt-0.5" />
            <span>
              <strong>Modo Contingencia Manual:</strong> úsalo cuando un documento físico sea ilegible/manuscrito para la IA o ante una contingencia de red. Queda constancia auditable del operador (<strong>{authSession?.displayName}</strong>) y se aplican las mismas validaciones de categoría IMER, dorsal único y Habeas Data.
            </span>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            <div className="lg:col-span-3">
              <label className="block text-xs font-bold text-slate-300 mb-1">
                Motivo del Registro Manual (Trazabilidad) *
              </label>
              <select
                value={motivoManual}
                onChange={(e) => setMotivoManual(e.target.value)}
                className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white"
              >
                <option value="Documento físico verificado en mesa">
                  Documento físico verificado presencialmente en mesa
                </option>
                <option value="Documento borroso o manuscrito ilegible para IA">
                  Documento borroso o manuscrito ilegible para IA
                </option>
                <option value="Contingencia temporal del servicio IA">
                  Contingencia temporal de red / servicio IA
                </option>
                <option value="Validación administrativa IMER">
                  Validación administrativa IMER
                </option>
              </select>
            </div>

            <div className="sm:col-span-2 lg:col-span-3 rounded-xl border border-slate-800 bg-slate-950/70 p-3.5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-black text-white uppercase tracking-wider">
                  1. Datos del Acudiente / Representante Legal *
                </span>
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    disabled={scanningGuardianId}
                    onClick={() => triggerDocumentCapture('GUARDIAN_ID')}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-sky-500/40 bg-sky-500/15 hover:bg-sky-500/25 px-2.5 py-1 text-[11px] font-bold text-sky-300 cursor-pointer disabled:opacity-50"
                  >
                    {scanningGuardianId ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <ScanLine className="h-3.5 w-3.5" />
                    )}
                    {isScannerReady
                      ? 'Escáner 3D (Cédula IA)'
                      : 'Escanear cédula (IA · Opcional)'}
                  </button>
                  {isScannerReady && (
                    <button
                      type="button"
                      disabled={scanningGuardianId}
                      onClick={() => triggerDocumentCapture('GUARDIAN_ID', true)}
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-900 hover:border-sky-400 px-2 py-1 text-[11px] font-bold text-slate-300 cursor-pointer disabled:opacity-50"
                      title="Usar cámara de este dispositivo"
                    >
                      <Camera className="h-3 w-3" />
                    </button>
                  )}
                  <button
                    type="button"
                    disabled={scanningGuardianId}
                    onClick={() => guardianIdInputRef.current?.click()}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-900 hover:border-sky-400 px-2.5 py-1 text-[11px] font-bold text-slate-300 cursor-pointer disabled:opacity-50"
                  >
                    <Upload className="h-3 w-3" />
                    Archivo
                  </button>
                </div>
              </div>
              {guardianScanNote && (
                <p className="text-[11px] font-semibold text-emerald-300">{guardianScanNote}</p>
              )}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-300 mb-1">
                    Tipo Doc. Acudiente *
                  </label>
                  <select
                    value={acudienteTipoDoc}
                    onChange={(e) => setAcudienteTipoDoc(e.target.value)}
                    className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white"
                  >
                    {['CC', 'CE', 'PPT', 'TI'].map((t) => (
                      <option key={t} value={t}>
                        {t}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-300 mb-1">
                    Nro. Doc. Acudiente *
                  </label>
                  <input
                    type="text"
                    required
                    value={acudienteNumDoc}
                    onChange={(e) => setAcudienteNumDoc(e.target.value)}
                    placeholder="Ej. 70555888"
                    className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm font-mono text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-300 mb-1">
                    Nombre Acudiente / Titular *
                  </label>
                  <input
                    type="text"
                    required
                    value={acudienteNombre}
                    onChange={(e) => setAcudienteNombre(e.target.value)}
                    placeholder="Ej. Laura Restrepo"
                    className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-300 mb-1">
                    Teléfono / WhatsApp *
                  </label>
                  <input
                    type="tel"
                    inputMode="tel"
                    required
                    value={acudienteTelefono}
                    onChange={(e) => setAcudienteTelefono(e.target.value)}
                    placeholder="Ej. 3001234567"
                    className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white"
                  />
                </div>
              </div>
            </div>

            <div className="sm:col-span-2 lg:col-span-3">
              <HabeasConsentSection
                method={habeasMethod}
                onMethodChange={handleMethodChange}
                accepted={habeasAccepted}
                onAcceptedChange={setHabeasAccepted}
                acudienteTipoDoc={acudienteTipoDoc}
                acudienteNumDoc={acudienteNumDoc}
                acudienteNombre={acudienteNombre}
                deportistaResumen={`${athleteNombres} ${athleteApellidos}`.trim() || undefined}
                firmaDataUrl={habeasFirmaDataUrl}
                onFirmaDataUrlChange={setHabeasFirmaDataUrl}
                consentSessionId={consentSessionId}
                waPreAuthConfirmed={waPreAuthConfirmed}
                waPreAuthPhone={waPreAuthPhone}
                waPreAuthMessageId={waPreAuthMessageId}
                onQrSigned={handleQrSigned}
                onWhatsappPreAuthorized={handleWhatsappPreAuthorized}
                onRemoteSessionCleared={handleRemoteSessionCleared}
                resetSignal={consentResetSignal}
              />
            </div>

            <div className="sm:col-span-2 lg:col-span-3 flex flex-wrap items-center justify-between gap-2 border-t border-slate-800 pt-3">
              <span className="text-xs font-black text-white uppercase tracking-wider">
                2. Datos del Deportista y Equipo
              </span>
              {isPreAuthUnlocked ? (
                <span className="inline-flex items-center gap-1 rounded-full border border-emerald-500/40 bg-emerald-500/15 px-2.5 py-0.5 text-[10px] font-black text-emerald-300">
                  <CheckCircle2 className="h-3 w-3" />
                  Autorización previa lista
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 rounded-full border border-amber-500/40 bg-amber-500/15 px-2.5 py-0.5 text-[10px] font-black text-amber-300">
                  <Lock className="h-3 w-3" />
                  Completa primero la autorización previa arriba
                </span>
              )}
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-300 mb-1">
                Tipo Documento *
              </label>
              <select
                value={docTipo}
                onChange={(e) => setDocTipo(e.target.value)}
                className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white"
              >
                {['TI', 'RC', 'CC', 'PPT', 'CE'].map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-300 mb-1">
                Número Documento *
              </label>
              <input
                type="text"
                required
                value={docNumero}
                onChange={(e) => setDocNumero(e.target.value)}
                placeholder="Sin puntos ni guiones"
                className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm font-mono text-white"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-300 mb-1">
                Fecha de Nacimiento *
              </label>
              <input
                type="date"
                required
                value={athleteFechaNac}
                onChange={(e) => setAthleteFechaNac(e.target.value)}
                className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white"
              />
              {athleteFechaNac && (
                <span
                  className={`mt-1 block text-[11px] font-bold ${
                    isBirthOutOfRange ? 'text-rose-300' : 'text-sky-300'
                  }`}
                >
                  {isBirthOutOfRange
                    ? `Fuera de rango IMER (${activeAge} años · 5 a 18 años)`
                    : activeCategory
                    ? `${activeAge} años → Categoría ${activeCategory}`
                    : 'Fecha inválida'}
                </span>
              )}
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-300 mb-1">Nombres *</label>
              <input
                type="text"
                required
                value={athleteNombres}
                onChange={(e) => setAthleteNombres(e.target.value)}
                placeholder="Ej. MATÍAS"
                className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-300 mb-1">Apellidos *</label>
              <input
                type="text"
                required
                value={athleteApellidos}
                onChange={(e) => setAthleteApellidos(e.target.value)}
                placeholder="Ej. GÓMEZ RESTREPO"
                className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-300 mb-1">
                Sexo (según documento)
              </label>
              <select
                value={sexo}
                onChange={(e) => setSexo(e.target.value as '' | 'M' | 'F' | 'NB')}
                className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white"
              >
                <option value="">Sin especificar</option>
                <option value="F">Femenino (F)</option>
                <option value="M">Masculino (M)</option>
                <option value="NB">No binario (NB)</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-300 mb-1">
                EPS / Seguridad Social (Activa) *
              </label>
              <input
                type="text"
                required
                value={athleteEps}
                onChange={(e) => setAthleteEps(e.target.value)}
                placeholder="Ej. SURA EPS, Nueva EPS"
                className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-300 mb-1">
                Equipo habilitado {activeCategory ? `(${activeCategory})` : ''} *
              </label>
              <select
                value={isCategoryValid ? clubId : ''}
                disabled={!activeCategory || eligibleTeams.length === 0}
                onChange={(e) => setClubId(e.target.value)}
                className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white disabled:opacity-55"
              >
                <option value="">
                  {!activeCategory
                    ? 'Ingresa primero la fecha de nacimiento...'
                    : eligibleTeams.length === 0
                    ? `Sin equipos en ${activeCategory}`
                    : `Selecciona un equipo ${activeCategory}...`}
                </option>
                {eligibleTeams.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.nombre} ({t.categoriaId}) — {t.barrio}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-300 mb-1">
                Dorsal (1-99) *
              </label>
              <input
                type="number"
                min={1}
                max={99}
                step={1}
                required
                value={dorsal}
                onChange={(e) => setDorsal(e.target.value)}
                placeholder="Ej. 10"
                className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-300 mb-1">Posición</label>
              <select
                value={posicion}
                onChange={(e) => setPosicion(e.target.value)}
                className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white"
              >
                <option value="">Sin definir (opcional)</option>
                {PLAYER_POSITIONS.map((pos) => (
                  <option key={pos} value={pos}>
                    {pos}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {isCategoryValid && sortedTakenDorsals.length > 0 && (
            <p className="text-[11px] text-slate-400">
              Dorsales ocupados en este equipo:{' '}
              <span className="font-mono font-bold text-slate-200">
                {sortedTakenDorsals.map((n) => `#${n}`).join(', ')}
              </span>
            </p>
          )}

          {isCategoryValid && dorsalConflictPlayer && (
            <div className="rounded-xl border border-rose-500/50 bg-rose-950/40 px-3 py-2 text-xs font-bold text-rose-200 flex items-center gap-2">
              <AlertTriangle className="h-4 w-4 shrink-0 text-rose-400" />
              <span>
                El dorsal #{parsedDorsal} ya está ocupado por {dorsalConflictPlayer.nombres}{' '}
                {dorsalConflictPlayer.apellidos} en este equipo.
              </span>
            </div>
          )}

          {/* Optional portrait photo in manual mode */}
          <div
            className={`rounded-xl border border-slate-800 bg-slate-950 p-3.5 flex flex-wrap items-center justify-between gap-3 transition ${
              !isPreAuthUnlocked ? 'opacity-60' : ''
            }`}
          >
            <input
              ref={portraitInputRef}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              className="hidden"
              onChange={handlePortraitChange}
            />
            <div className="flex items-center gap-3 min-w-0">
              {portraitDataUrl ? (
                <img
                  src={portraitDataUrl}
                  alt="Vista previa retrato del deportista"
                  className="h-12 w-12 shrink-0 rounded-xl object-cover border-2 border-[#EFC526]/70"
                />
              ) : (
                <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border border-dashed border-slate-700 bg-slate-900 text-[#EFC526]">
                  <Camera className="h-5 w-5" />
                </div>
              )}
              <div className="min-w-0">
                <p className="text-xs font-bold text-white">
                  Fotografía del Deportista para Carné QR (Opcional)
                </p>
                <p className="text-[11px] text-slate-400">
                  {!isPreAuthUnlocked
                    ? 'Completa la autorización previa Ley 1581 arriba para capturar la foto'
                    : portraitDataUrl
                    ? `Lista (${portraitSizeKb ?? 10} KB optimizada)`
                    : 'Subir o tomar foto retrato (JPG/PNG)'}
                </p>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                disabled={!isPreAuthUnlocked}
                onClick={() => setCameraModalTarget('PORTRAIT')}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#16325C] hover:bg-blue-900 disabled:opacity-50 disabled:cursor-not-allowed px-3 py-1.5 text-[11px] font-black text-white cursor-pointer"
              >
                <Camera className="h-3.5 w-3.5 text-[#EFC526]" />
                {portraitDataUrl ? 'Tomar otra' : 'Tomar foto'}
              </button>
              <button
                type="button"
                disabled={!isPreAuthUnlocked}
                onClick={() => portraitInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900 hover:border-[#EFC526] disabled:opacity-50 disabled:cursor-not-allowed px-3 py-1.5 text-[11px] font-bold text-white cursor-pointer"
              >
                <Upload className="h-3.5 w-3.5 text-sky-400" />
                Subir archivo
              </button>
              {portraitDataUrl && (
                <button
                  type="button"
                  onClick={handleClearPortrait}
                  className="inline-flex items-center gap-1 rounded-lg border border-rose-500/40 bg-rose-500/10 hover:bg-rose-500/20 px-2.5 py-1.5 text-[11px] font-bold text-rose-300 cursor-pointer"
                >
                  <X className="h-3.5 w-3.5" />
                  Quitar
                </button>
              )}
            </div>
          </div>

          {errorMsg && (
            <div className="rounded-xl border border-rose-500/40 bg-rose-950/60 p-3 text-xs font-semibold text-rose-200 flex items-center gap-2">
              <AlertTriangle className="h-4 w-4 shrink-0 text-rose-400" />
              <span>{errorMsg}</span>
            </div>
          )}

          <button
            type="button"
            disabled={
              approving ||
              !habeasAccepted ||
              !isConsentEvidenceReady ||
              !isGuardianDocValid ||
              !acudienteNombre.trim() ||
              !isPhoneValid ||
              !docNumero.trim() ||
              !athleteNombres.trim() ||
              !athleteFechaNac ||
              isBirthOutOfRange ||
              !isCategoryValid ||
              !isDorsalValid ||
              Boolean(dorsalConflictPlayer)
            }
            onClick={handleApprove}
            className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-60 px-4 py-3 text-xs font-black text-white cursor-pointer"
          >
            {approving ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <UserCheck className="h-4 w-4" />
            )}
            Registrar Deportista (Contingencia) y Emitir Carné QR
          </button>

          {approvedResult && (
            <div className="rounded-xl border border-emerald-500/40 bg-emerald-950/40 p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="font-black text-emerald-300">
                  ✅ Carné Emitido (Contingencia): {approvedResult.carnetId} — {approvedResult.nombres}{' '}
                  {approvedResult.apellidos}
                </span>
                <span className="font-mono text-[10px] text-slate-300">
                  {approvedResult.categoriaAsignada}
                </span>
              </div>

              {approvedResult.habeasDataMetodo === 'WHATSAPP_24H' && (
                <div className="rounded-xl border border-emerald-500/35 bg-slate-950/80 px-3 py-2 text-xs text-emerald-200 flex items-center gap-2">
                  <CheckCircle2 className="h-4 w-4 text-emerald-400 shrink-0" />
                  <span>
                    Autorización previa Ley 1581 registrada desde WhatsApp.{' '}
                    {approvedResult.whatsappCarnetDispatched
                      ? 'El Carné QR fue despachado automáticamente a su chat (ventana 24h · $0).'
                      : 'Puede solicitar su Carné QR en cualquier momento sin costo.'}
                  </span>
                </div>
              )}

              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => setActiveTab('carnet-qr')}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#EFC526] px-3 py-2 text-xs font-black text-slate-950 cursor-pointer"
                >
                  <QrCode className="h-3.5 w-3.5" />
                  Ver Carné QR
                </button>
                <a
                  href={whatsappPresetLinks.carnet(lastApprovedDocNumber)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 px-3 py-2 text-xs font-black text-white"
                >
                  <MessageCircle className="h-3.5 w-3.5" />
                  Recibir Carné en mi WhatsApp (24h Gratis)
                </a>
              </div>
            </div>
          )}
        </div>
      ) : (
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Left: Form & Document Upload */}
        <form
          onSubmit={handleValidate}
          className="lg:col-span-6 rounded-2xl border border-slate-800 bg-slate-900 p-5 space-y-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-black text-white uppercase tracking-wider">
              1. Datos del Acudiente y Documentos
            </h3>
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                disabled={scanningGuardianId}
                onClick={() => triggerDocumentCapture('GUARDIAN_ID')}
                className="inline-flex items-center gap-1.5 rounded-lg border border-sky-500/40 bg-sky-500/15 hover:bg-sky-500/25 px-2.5 py-1 text-[11px] font-bold text-sky-300 cursor-pointer disabled:opacity-50"
              >
                {scanningGuardianId ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <ScanLine className="h-3.5 w-3.5" />
                )}
                {isScannerReady
                  ? 'Escáner 3D cédula (IA)'
                  : 'Escanear cédula acudiente (IA)'}
              </button>
              {isScannerReady && (
                <button
                  type="button"
                  disabled={scanningGuardianId}
                  onClick={() => triggerDocumentCapture('GUARDIAN_ID', true)}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-950 hover:border-sky-400 px-2 py-1 text-[11px] font-bold text-slate-300 cursor-pointer disabled:opacity-50"
                  title="Usar cámara local de este dispositivo"
                >
                  <Camera className="h-3 w-3" />
                </button>
              )}
              <button
                type="button"
                disabled={scanningGuardianId}
                onClick={() => guardianIdInputRef.current?.click()}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-950 hover:border-sky-400 px-2 py-1 text-[11px] font-bold text-slate-300 cursor-pointer disabled:opacity-50"
                title="Subir foto/PDF de cédula del acudiente (opcional)"
              >
                <Upload className="h-3 w-3" />
              </button>
            </div>
          </div>

          {guardianScanNote && (
            <div className="rounded-xl border border-emerald-500/35 bg-emerald-950/35 px-3 py-2 text-[11px] font-semibold text-emerald-200 flex items-center gap-2">
              <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-400" />
              <span>{guardianScanNote}</span>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold text-slate-300 mb-1">
                Documento del Acudiente / Titular *
              </label>
              <div className="flex gap-1.5">
                <select
                  value={acudienteTipoDoc}
                  onChange={(e) => setAcudienteTipoDoc(e.target.value)}
                  className="w-20 rounded-xl border border-slate-700 bg-slate-950 px-2 py-2 text-sm text-white"
                  aria-label="Tipo de documento del acudiente"
                >
                  {['CC', 'CE', 'PPT', 'TI'].map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </select>
                <input
                  type="text"
                  required
                  value={acudienteNumDoc}
                  onChange={(e) => setAcudienteNumDoc(e.target.value)}
                  placeholder="Ej. 70555888"
                  className="flex-1 min-w-0 rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm font-mono text-white"
                />
              </div>
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-300 mb-1">
                Nombre Completo del Acudiente *
              </label>
              <input
                type="text"
                required
                value={acudienteNombre}
                onChange={(e) => setAcudienteNombre(e.target.value)}
                placeholder="Ej. Laura Restrepo"
                className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-bold text-slate-300 mb-1">
                Teléfono / WhatsApp del Acudiente *
              </label>
              <input
                type="tel"
                inputMode="tel"
                required
                value={acudienteTelefono}
                onChange={(e) => setAcudienteTelefono(e.target.value)}
                placeholder="Ej. 3001234567 o 573001234567"
                className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white"
              />
            </div>
          </div>

          {/* Ley 1581 Pre-Authorization Section — ABOVE athlete team & documents (prior consent required) */}
          <HabeasConsentSection
            method={habeasMethod}
            onMethodChange={handleMethodChange}
            accepted={habeasAccepted}
            onAcceptedChange={setHabeasAccepted}
            acudienteTipoDoc={acudienteTipoDoc}
            acudienteNumDoc={acudienteNumDoc}
            acudienteNombre={acudienteNombre}
            deportistaResumen={
              `${athleteNombres || validationResult?.nombres || ''} ${
                athleteApellidos || validationResult?.apellidos || ''
              }`.trim() || undefined
            }
            firmaDataUrl={habeasFirmaDataUrl}
            onFirmaDataUrlChange={setHabeasFirmaDataUrl}
            consentSessionId={consentSessionId}
            waPreAuthConfirmed={waPreAuthConfirmed}
            waPreAuthPhone={waPreAuthPhone}
            waPreAuthMessageId={waPreAuthMessageId}
            onQrSigned={handleQrSigned}
            onWhatsappPreAuthorized={handleWhatsappPreAuthorized}
            onRemoteSessionCleared={handleRemoteSessionCleared}
            resetSignal={consentResetSignal}
          />

          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-800 pt-3">
            <span className="text-xs font-black text-white uppercase tracking-wider">
              Equipo y Documentos del Deportista
            </span>
            {isPreAuthUnlocked ? (
              <span className="inline-flex items-center gap-1 rounded-full border border-emerald-500/40 bg-emerald-500/15 px-2.5 py-0.5 text-[10px] font-black text-emerald-300">
                <CheckCircle2 className="h-3 w-3" />
                Autorización previa lista
              </span>
            ) : (
              <span className="inline-flex items-center gap-1 rounded-full border border-amber-500/40 bg-amber-500/15 px-2.5 py-0.5 text-[10px] font-black text-amber-300">
                <Lock className="h-3 w-3" />
                Requiere autorización previa arriba
              </span>
            )}
          </div>

          {teams.length === 0 && (
            <div className="rounded-xl border border-amber-500/40 bg-amber-950/35 p-3 text-xs text-amber-200 flex flex-wrap items-center justify-between gap-2">
              <span>
                {isAdmin ? (
                  <>
                    No hay equipos registrados aún. Crea los equipos en <strong>Panel Admin</strong> antes de inscribir deportistas.
                  </>
                ) : (
                  <>
                    No hay equipos registrados aún. Solicita al administrador (<strong>ADMIN_IMER</strong>) que cree los equipos antes de inscribir deportistas.
                  </>
                )}
              </span>
              {isAdmin && (
                <button
                  type="button"
                  onClick={() => setActiveTab('admin')}
                  className="rounded-lg bg-[#16325C] px-3 py-1.5 text-[11px] font-black text-white cursor-pointer"
                >
                  Ir a Panel Admin →
                </button>
              )}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="sm:col-span-1">
              <label className="block text-xs font-bold text-slate-300 mb-1">
                Club / Escuela *
              </label>
              <select
                value={clubId}
                onChange={(e) => setClubId(e.target.value)}
                required
                disabled={teams.length === 0}
                className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white disabled:opacity-60"
              >
                <option value="">
                  {teams.length === 0 ? 'Sin equipos creados' : 'Selecciona un equipo...'}
                </option>
                {teams.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.nombre} ({t.categoriaId})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-300 mb-1">
                Dorsal (1-99) *
              </label>
              <input
                type="number"
                min={1}
                max={99}
                step={1}
                required
                placeholder="Ej. 7"
                value={dorsal}
                onChange={(e) => setDorsal(e.target.value)}
                className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-300 mb-1">Posición</label>
              <select
                value={posicion}
                onChange={(e) => setPosicion(e.target.value)}
                className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white"
              >
                <option value="">Sin definir (opcional)</option>
                {PLAYER_POSITIONS.map((pos) => (
                  <option key={pos} value={pos}>
                    {pos}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {dorsalConflictPlayer && (
            <div className="rounded-xl border border-amber-500/40 bg-amber-950/35 px-3 py-2 text-[11px] font-semibold text-amber-200 flex items-center gap-2">
              <AlertTriangle className="h-4 w-4 shrink-0 text-amber-400" />
              <span>
                El dorsal #{parsedDorsal} ya está asignado a {dorsalConflictPlayer.nombres}{' '}
                {dorsalConflictPlayer.apellidos} en este equipo.
              </span>
            </div>
          )}

          {/* File / Camera slots — gated by prior Ley 1581 authorization */}
          <div
            className={`grid grid-cols-1 sm:grid-cols-2 gap-3 transition ${
              !isPreAuthUnlocked ? 'opacity-60' : ''
            }`}
          >
            {/* Identity document slot */}
            <div
              className={`rounded-xl border-2 border-dashed bg-slate-950 p-3.5 flex flex-col justify-between gap-3 transition ${
                idDocSlot
                  ? 'border-sky-500/70'
                  : 'border-slate-700 hover:border-sky-400/80'
              }`}
            >
              <input
                ref={idInputRef}
                type="file"
                accept="application/pdf,image/jpeg,image/png,image/webp"
                className="hidden"
                onChange={(e) => handleFileChange('IDENTITY', e)}
              />

              <div className="flex items-start gap-2.5 min-w-0">
                {idDocSlot?.previewDataUrl ? (
                  <img
                    src={idDocSlot.previewDataUrl}
                    alt="Vista previa documento de identidad"
                    className="h-12 w-14 shrink-0 rounded-lg object-cover border border-sky-500/50 bg-slate-900"
                  />
                ) : (
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-sky-500/15 border border-sky-500/35 text-sky-400">
                    <FileCheck2 className="h-5 w-5" />
                  </div>
                )}
                <div className="min-w-0 flex-1">
                  <div className="flex items-start justify-between gap-1.5">
                    <p className="text-xs font-bold text-white leading-tight break-words">
                      {idDocSlot ? idDocSlot.name : 'Documento Identidad (TI / RC)'}
                    </p>
                    {idDocSlot && (
                      <button
                        type="button"
                        onClick={() => handleClearDocSlot('IDENTITY')}
                        className="shrink-0 rounded-md border border-rose-500/40 bg-rose-500/10 hover:bg-rose-500/20 p-1 text-rose-300 cursor-pointer"
                        title="Quitar documento"
                        aria-label="Quitar documento de identidad"
                      >
                        <X className="h-3 w-3" />
                      </button>
                    )}
                  </div>
                  <p className="mt-0.5 text-[11px] text-slate-400">
                    {!isPreAuthUnlocked
                      ? 'Completa primero la autorización previa arriba'
                      : idDocSlot
                      ? `${idDocSlot.sizeKb} KB listo${
                          idDocSlot.sidesCount === 2 ? ' • 2 caras unidas' : ''
                        }`
                      : 'Escanea frente/reverso o sube PDF/JPG'}
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap gap-1.5">
                <button
                  type="button"
                  disabled={!isPreAuthUnlocked}
                  onClick={() => triggerDocumentCapture('IDENTITY')}
                  className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#009FE3] hover:bg-sky-400 disabled:opacity-50 disabled:cursor-not-allowed px-2.5 py-2 text-[11px] font-black text-slate-950 cursor-pointer transition"
                >
                  {isScannerReady ? (
                    <ScanLine className="h-3.5 w-3.5" />
                  ) : (
                    <Camera className="h-3.5 w-3.5" />
                  )}
                  {isScannerReady
                    ? idDocSlot
                      ? 'Re-escanear 3D'
                      : 'Escáner 3D'
                    : idDocSlot
                    ? 'Re-escanear'
                    : 'Usar cámara'}
                </button>
                {isScannerReady && (
                  <button
                    type="button"
                    disabled={!isPreAuthUnlocked}
                    onClick={() => triggerDocumentCapture('IDENTITY', true)}
                    className="inline-flex items-center justify-center gap-1 rounded-lg border border-slate-700 bg-slate-900 hover:border-sky-400 disabled:opacity-50 disabled:cursor-not-allowed px-2.5 py-2 text-[11px] font-bold text-slate-200 cursor-pointer transition"
                    title="Usar cámara de este dispositivo (ideal para Registro Civil tamaño carta)"
                  >
                    <Camera className="h-3.5 w-3.5 text-sky-400" />
                  </button>
                )}
                <button
                  type="button"
                  disabled={!isPreAuthUnlocked}
                  onClick={() => idInputRef.current?.click()}
                  className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900 hover:border-sky-400 disabled:opacity-50 disabled:cursor-not-allowed px-2.5 py-2 text-[11px] font-bold text-white cursor-pointer transition"
                >
                  <Upload className="h-3.5 w-3.5 text-sky-400" />
                  Subir archivo
                </button>
              </div>
            </div>

            {/* EPS document slot */}
            <div
              className={`rounded-xl border-2 border-dashed bg-slate-950 p-3.5 flex flex-col justify-between gap-3 transition ${
                epsDocSlot
                  ? 'border-emerald-500/70'
                  : 'border-slate-700 hover:border-emerald-400/80'
              }`}
            >
              <input
                ref={epsInputRef}
                type="file"
                accept="application/pdf,image/jpeg,image/png,image/webp"
                className="hidden"
                onChange={(e) => handleFileChange('EPS', e)}
              />

              <div className="flex items-start gap-2.5 min-w-0">
                {epsDocSlot?.previewDataUrl ? (
                  <img
                    src={epsDocSlot.previewDataUrl}
                    alt="Vista previa certificado EPS"
                    className="h-12 w-14 shrink-0 rounded-lg object-cover border border-emerald-500/50 bg-slate-900"
                  />
                ) : (
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-500/15 border border-emerald-500/35 text-emerald-400">
                    <FileText className="h-5 w-5" />
                  </div>
                )}
                <div className="min-w-0 flex-1">
                  <div className="flex items-start justify-between gap-1.5">
                    <p className="text-xs font-bold text-white leading-tight break-words">
                      {epsDocSlot ? epsDocSlot.name : 'Certificado EPS / ADRES'}
                    </p>
                    {epsDocSlot && (
                      <button
                        type="button"
                        onClick={() => handleClearDocSlot('EPS')}
                        className="shrink-0 rounded-md border border-rose-500/40 bg-rose-500/10 hover:bg-rose-500/20 p-1 text-rose-300 cursor-pointer"
                        title="Quitar certificado EPS"
                        aria-label="Quitar certificado EPS"
                      >
                        <X className="h-3 w-3" />
                      </button>
                    )}
                  </div>
                  <p className="mt-0.5 text-[11px] text-slate-400">
                    {!isPreAuthUnlocked
                      ? 'Completa primero la autorización previa arriba'
                      : epsDocSlot
                      ? `${epsDocSlot.sizeKb} KB listo`
                      : 'Escanea papel/pantalla o sube PDF'}
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap gap-1.5">
                <button
                  type="button"
                  disabled={!isPreAuthUnlocked}
                  onClick={() => triggerDocumentCapture('EPS')}
                  className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 disabled:cursor-not-allowed px-2.5 py-2 text-[11px] font-black text-white cursor-pointer transition"
                >
                  {isScannerReady ? (
                    <ScanLine className="h-3.5 w-3.5" />
                  ) : (
                    <Camera className="h-3.5 w-3.5" />
                  )}
                  {isScannerReady
                    ? epsDocSlot
                      ? 'Re-escanear 3D'
                      : 'Escáner 3D'
                    : epsDocSlot
                    ? 'Re-escanear'
                    : 'Usar cámara'}
                </button>
                {isScannerReady && (
                  <button
                    type="button"
                    disabled={!isPreAuthUnlocked}
                    onClick={() => triggerDocumentCapture('EPS', true)}
                    className="inline-flex items-center justify-center gap-1 rounded-lg border border-slate-700 bg-slate-900 hover:border-emerald-400 disabled:opacity-50 disabled:cursor-not-allowed px-2.5 py-2 text-[11px] font-bold text-slate-200 cursor-pointer transition"
                    title="Usar cámara de este dispositivo (útil para hoja tamaño carta)"
                  >
                    <Camera className="h-3.5 w-3.5 text-emerald-400" />
                  </button>
                )}
                <button
                  type="button"
                  disabled={!isPreAuthUnlocked}
                  onClick={() => epsInputRef.current?.click()}
                  className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900 hover:border-emerald-400 disabled:opacity-50 disabled:cursor-not-allowed px-2.5 py-2 text-[11px] font-bold text-white cursor-pointer transition"
                >
                  <Upload className="h-3.5 w-3.5 text-emerald-400" />
                  Subir archivo
                </button>
              </div>
            </div>
          </div>

          {/* Optional athlete portrait photo for QR Carnet */}
          <div
            className={`rounded-xl border border-slate-800 bg-slate-950 p-3.5 space-y-2.5 transition ${
              !isPreAuthUnlocked ? 'opacity-60' : ''
            }`}
          >
            <input
              ref={portraitInputRef}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              className="hidden"
              onChange={handlePortraitChange}
            />
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                {portraitDataUrl ? (
                  <img
                    src={portraitDataUrl}
                    alt="Vista previa retrato del deportista"
                    className="h-14 w-14 shrink-0 rounded-xl object-cover border-2 border-[#EFC526]/70"
                  />
                ) : (
                  <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-xl border border-dashed border-slate-700 bg-slate-900 text-[#EFC526]">
                    <Camera className="h-5 w-5" />
                  </div>
                )}
                <div className="min-w-0">
                  <p className="text-xs font-bold text-white">
                    Fotografía del Deportista para Carné QR (Opcional)
                  </p>
                  <p className="text-[11px] text-slate-400">
                    {!isPreAuthUnlocked
                      ? 'Completa primero la autorización previa Ley 1581 arriba'
                      : portraitDataUrl
                      ? `Lista (${portraitSizeKb ?? 10} KB optimizada · no se envía a IA)`
                      : 'Toma la foto en vivo o súbela (se recorta y comprime automáticamente)'}
                  </p>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  disabled={!isPreAuthUnlocked}
                  onClick={() => setCameraModalTarget('PORTRAIT')}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#16325C] hover:bg-blue-900 disabled:opacity-50 disabled:cursor-not-allowed px-3 py-1.5 text-[11px] font-black text-white cursor-pointer"
                >
                  <Camera className="h-3.5 w-3.5 text-[#EFC526]" />
                  {portraitDataUrl ? 'Tomar otra' : 'Tomar foto'}
                </button>
                <button
                  type="button"
                  disabled={!isPreAuthUnlocked}
                  onClick={() => portraitInputRef.current?.click()}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900 hover:border-[#EFC526] disabled:opacity-50 disabled:cursor-not-allowed px-3 py-1.5 text-[11px] font-bold text-white cursor-pointer"
                >
                  <Upload className="h-3.5 w-3.5 text-sky-400" />
                  Subir archivo
                </button>
                {portraitDataUrl && (
                  <button
                    type="button"
                    onClick={handleClearPortrait}
                    className="inline-flex items-center gap-1 rounded-lg border border-rose-500/40 bg-rose-500/10 hover:bg-rose-500/20 px-2.5 py-1.5 text-[11px] font-bold text-rose-300 cursor-pointer"
                  >
                    <X className="h-3.5 w-3.5" />
                    Quitar
                  </button>
                )}
              </div>
            </div>
          </div>

          {errorMsg && (
            <div className="rounded-xl border border-rose-500/40 bg-rose-950/60 p-3 text-xs font-semibold text-rose-200 flex items-center gap-2">
              <AlertTriangle className="h-4 w-4 shrink-0 text-rose-400" />
              <span>{errorMsg}</span>
            </div>
          )}

          <button
            type="submit"
            disabled={validating || teams.length === 0 || !isPreAuthUnlocked}
            className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-[#009FE3] hover:bg-sky-400 disabled:opacity-60 disabled:cursor-not-allowed px-4 py-3 text-xs font-black text-slate-950 cursor-pointer transition"
          >
            {validating ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                Validando con IA en servidor...
              </>
            ) : (
              <>
                <FileCheck2 className="h-4 w-4" />
                Validar Documentación con IA
              </>
            )}
          </button>
        </form>

        {/* Right: AI Result & Carnet Approval */}
        <div className="lg:col-span-6 rounded-2xl border border-slate-800 bg-slate-900 p-5 space-y-4">
          <h3 className="text-sm font-black text-white uppercase tracking-wider">
            2. Resultado de Validación y Emisión de Carné QR
          </h3>

          {!validationResult ? (
            <div className="rounded-2xl border border-dashed border-slate-800 bg-slate-950/60 p-10 text-center text-xs text-slate-400 space-y-2">
              <ShieldCheck className="h-10 w-10 text-slate-600 mx-auto" />
              <p>
                Completa el consentimiento de Habeas Data, adjunta el documento del deportista y presiona <strong>Validar Documentación con IA</strong>.
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              <div
                className={`rounded-xl border p-4 ${
                  validationResult.documentoValido
                    ? 'border-emerald-500/40 bg-emerald-950/35 text-emerald-100'
                    : 'border-rose-500/40 bg-rose-950/35 text-rose-100'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="flex items-center gap-2 text-sm font-black">
                    {validationResult.documentoValido ? (
                      <CheckCircle2 className="h-5 w-5 text-emerald-400" />
                    ) : (
                      <ShieldAlert className="h-5 w-5 text-rose-400" />
                    )}
                    {validationResult.documentoValido
                      ? 'DOCUMENTACIÓN VÁLIDA PARA INSCRIPCIÓN'
                      : 'INSCRIPCIÓN RECHAZADA / CON OBSERVACIONES'}
                  </span>
                  <span className="rounded bg-black/35 px-2 py-0.5 font-mono text-[10px]">
                    {validationResult.modelUsed} • {Math.round(validationResult.confianzaIA * 100)}%
                  </span>
                </div>
                {validationResult.motivoRechazo && (
                  <p className="mt-1.5 text-xs text-rose-200">{validationResult.motivoRechazo}</p>
                )}
              </div>

              <div className="rounded-xl border border-slate-800 bg-slate-950 p-4 space-y-3">
                <div className="flex items-center gap-3 border-b border-slate-800 pb-3">
                  {portraitDataUrl ? (
                    <img
                      src={portraitDataUrl}
                      alt={`${validationResult.nombres || ''} ${validationResult.apellidos || ''}`}
                      className="h-14 w-14 shrink-0 rounded-xl object-cover border-2 border-[#EFC526]/70"
                    />
                  ) : (
                    <div className="imer-solid-dark flex h-14 w-14 shrink-0 items-center justify-center rounded-xl border border-slate-700 bg-[#16325C] text-base font-black text-white">
                      {`${(validationResult.nombres || '?')[0] || ''}${
                        (validationResult.apellidos || '')[0] || ''
                      }`.toUpperCase()}
                    </div>
                  )}
                  <div className="min-w-0 flex-1 text-xs">
                    <span className="text-slate-400 block">Deportista</span>
                    <strong className="text-white block truncate">
                      {editingAiFields ? athleteNombres : validationResult.nombres}{' '}
                      {editingAiFields ? athleteApellidos : validationResult.apellidos}
                    </strong>
                    {!portraitDataUrl && (
                      <span className="text-[11px] text-slate-400">
                        Sin fotografía adjunta (opcional para el carné QR)
                      </span>
                    )}
                  </div>
                  {!approvedResult && (
                    <button
                      type="button"
                      onClick={() => setEditingAiFields((prev) => !prev)}
                      className={`inline-flex shrink-0 items-center gap-1 rounded-lg border px-2.5 py-1 text-[11px] font-bold cursor-pointer ${
                        editingAiFields
                          ? 'border-amber-400 bg-amber-500/20 text-amber-200'
                          : 'border-slate-700 bg-slate-900 text-slate-200 hover:border-sky-400'
                      }`}
                    >
                      <Pencil className="h-3 w-3" />
                      {editingAiFields ? 'Listo' : 'Corregir datos'}
                    </button>
                  )}
                </div>

                {editingAiFields ? (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
                    <div>
                      <label className="text-[10px] font-bold text-slate-400 block mb-1">
                        Nombres *
                      </label>
                      <input
                        type="text"
                        value={athleteNombres}
                        onChange={(e) => setAthleteNombres(e.target.value)}
                        className="w-full rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs text-white"
                      />
                    </div>
                    <div>
                      <label className="text-[10px] font-bold text-slate-400 block mb-1">
                        Apellidos
                      </label>
                      <input
                        type="text"
                        value={athleteApellidos}
                        onChange={(e) => setAthleteApellidos(e.target.value)}
                        className="w-full rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs text-white"
                      />
                    </div>
                    <div>
                      <label className="text-[10px] font-bold text-slate-400 block mb-1">
                        Tipo / Número Documento *
                      </label>
                      <div className="flex gap-1.5">
                        <select
                          value={docTipo}
                          onChange={(e) => setDocTipo(e.target.value)}
                          className="w-20 rounded-lg border border-slate-700 bg-slate-900 px-2 py-1.5 text-xs text-white"
                        >
                          {['TI', 'RC', 'CC', 'PPT', 'CE'].map((t) => (
                            <option key={t} value={t}>
                              {t}
                            </option>
                          ))}
                        </select>
                        <input
                          type="text"
                          value={docNumero}
                          onChange={(e) => setDocNumero(e.target.value)}
                          className="flex-1 rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs font-mono text-white"
                        />
                      </div>
                    </div>
                    <div>
                      <label className="text-[10px] font-bold text-slate-400 block mb-1">
                        Fecha Nacimiento *
                      </label>
                      <input
                        type="date"
                        value={athleteFechaNac}
                        onChange={(e) => setAthleteFechaNac(e.target.value)}
                        className="w-full rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs text-white"
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <label className="text-[10px] font-bold text-slate-400 block mb-1">
                        EPS / Seguridad Social
                      </label>
                      <input
                        type="text"
                        value={athleteEps}
                        onChange={(e) => setAthleteEps(e.target.value)}
                        className="w-full rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs text-white"
                      />
                    </div>
                  </div>
                ) : (
                  <div className="grid grid-cols-2 gap-2.5 text-xs">
                    <div>
                      <span className="text-slate-400 block">Documento</span>
                      <strong className="font-mono text-white">
                        {docTipo} {docNumero}
                      </strong>
                    </div>
                    <div>
                      <span className="text-slate-400 block">Edad / Categoría IMER</span>
                      <strong className={isBirthOutOfRange ? 'text-rose-300' : 'text-sky-300'}>
                        {isBirthOutOfRange
                          ? `${activeAge} años → FUERA DE RANGO`
                          : `${activeAge} años → ${activeCategory || validationResult.categoriaAsignada}`}
                      </strong>
                    </div>
                    <div>
                      <span className="text-slate-400 block">Sexo (según documento)</span>
                      <strong className="text-white">
                        {sexo === 'F'
                          ? 'Femenino (F)'
                          : sexo === 'M'
                          ? 'Masculino (M)'
                          : sexo === 'NB'
                          ? 'No binario (NB)'
                          : 'Sin detectar (editable abajo)'}
                      </strong>
                    </div>
                    <div>
                      <span className="text-slate-400 block">Seguridad Social (EPS)</span>
                      <strong className="text-emerald-300">
                        {athleteEps || validationResult.epsDetectada || 'No detectada'} ({validationResult.estadoAfiliacion})
                      </strong>
                    </div>
                  </div>
                )}
              </div>

              {validationResult.alertasAntifraude.length > 0 && (
                <div className="rounded-xl border border-amber-500/40 bg-amber-950/30 p-3 text-xs text-amber-200 space-y-1">
                  <strong className="block">Alertas de Integridad:</strong>
                  {validationResult.alertasAntifraude.map((a, idx) => (
                    <p key={idx}>• {a}</p>
                  ))}
                </div>
              )}

              {(validationResult.documentoValido || editingAiFields) && !approvedResult && (
                <div className="space-y-3">
                  {eligibleTeams.length === 0 ? (
                    <div className="rounded-xl border border-rose-500/50 bg-rose-950/40 p-4 text-xs text-rose-200 space-y-2.5">
                      <div className="flex items-start gap-2">
                        <ShieldAlert className="h-4 w-4 shrink-0 text-rose-400 mt-0.5" />
                        <span>
                          <strong>Inscripción bloqueada por validación de categoría IMER:</strong> el deportista tiene{' '}
                          <strong>{activeAge} años</strong> (categoría{' '}
                          <strong>{activeCategory || 'FUERA DE RANGO'}</strong>), pero no existe ningún equipo registrado en esa categoría.{' '}
                          {isAdmin
                            ? 'Crea primero un equipo en esa categoría desde Panel Admin.'
                            : 'Solicita al administrador (ADMIN_IMER) que cree primero un equipo en esa categoría.'}
                        </span>
                      </div>
                      {isAdmin && activeCategory && (
                        <button
                          type="button"
                          onClick={() => setActiveTab('admin')}
                          className="inline-flex items-center gap-1.5 rounded-lg bg-[#16325C] hover:bg-blue-900 px-3 py-2 text-[11px] font-black text-white cursor-pointer"
                        >
                          <Settings className="h-3.5 w-3.5 text-[#EFC526]" />
                          Ir a Panel Admin a crear equipo {activeCategory} →
                        </button>
                      )}
                    </div>
                  ) : (
                    <div className="rounded-xl border border-slate-800 bg-slate-950 p-3.5 space-y-3">
                      {!isCategoryValid && (
                        <div className="rounded-lg border border-rose-500/50 bg-rose-950/40 px-3 py-2 text-[11px] font-bold text-rose-200 flex items-start gap-2">
                          <AlertTriangle className="h-4 w-4 shrink-0 text-rose-400 mt-0.5" />
                          <span>
                            {selectedTeam ? (
                              <>
                                El equipo seleccionado (
                                <strong>
                                  {selectedTeam.nombre} ({selectedTeam.categoriaId})
                                </strong>
                                ) no corresponde a la categoría del deportista (
                                <strong>
                                  {activeAge} años → {activeCategory}
                                </strong>
                                ). Selecciona manualmente un equipo de categoría{' '}
                                <strong>{activeCategory}</strong> abajo para continuar.
                              </>
                            ) : (
                              <>
                                Debes seleccionar manualmente un equipo de categoría{' '}
                                <strong>{activeCategory}</strong> para continuar con la inscripción.
                              </>
                            )}
                          </span>
                        </div>
                      )}

                      <div>
                        <label className="block text-xs font-bold text-slate-300 mb-1">
                          Equipo habilitado ({activeCategory}) *
                        </label>
                        <select
                          value={isCategoryValid ? clubId : ''}
                          onChange={(e) => setClubId(e.target.value)}
                          className="w-full rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-xs font-bold text-white"
                        >
                          {!isCategoryValid && (
                            <option value="">
                              Selecciona un equipo de categoría {activeCategory}...
                            </option>
                          )}
                          {eligibleTeams.map((t) => (
                            <option key={t.id} value={t.id}>
                              {t.nombre} ({t.categoriaId}) — {t.barrio}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                        <div>
                          <label className="block text-[11px] font-bold text-slate-400 mb-1">
                            Sexo (según documento)
                          </label>
                          <select
                            value={sexo}
                            onChange={(e) =>
                              setSexo(e.target.value as '' | 'M' | 'F' | 'NB')
                            }
                            className="w-full rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-xs text-white"
                          >
                            <option value="">Sin especificar</option>
                            <option value="F">Femenino (F)</option>
                            <option value="M">Masculino (M)</option>
                            <option value="NB">No binario (NB)</option>
                          </select>
                        </div>
                        <div>
                          <label className="block text-[11px] font-bold text-slate-400 mb-1">
                            Dorsal (1-99) *
                          </label>
                          <input
                            type="number"
                            min={1}
                            max={99}
                            step={1}
                            required
                            placeholder="Ej. 7"
                            value={dorsal}
                            onChange={(e) => setDorsal(e.target.value)}
                            className="w-full rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-xs text-white"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] font-bold text-slate-400 mb-1">
                            Posición
                          </label>
                          <select
                            value={posicion}
                            onChange={(e) => setPosicion(e.target.value)}
                            className="w-full rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-xs text-white"
                          >
                            <option value="">Sin definir (opcional)</option>
                            {PLAYER_POSITIONS.map((pos) => (
                              <option key={pos} value={pos}>
                                {pos}
                              </option>
                            ))}
                          </select>
                        </div>
                      </div>

                      {isCategoryValid && sortedTakenDorsals.length > 0 && (
                        <p className="text-[11px] text-slate-400">
                          Dorsales ocupados en este equipo:{' '}
                          <span className="font-mono font-bold text-slate-200">
                            {sortedTakenDorsals.map((n) => `#${n}`).join(', ')}
                          </span>
                        </p>
                      )}

                      {isCategoryValid && dorsalConflictPlayer && (
                        <div className="rounded-lg border border-rose-500/50 bg-rose-950/40 px-3 py-2 text-[11px] font-bold text-rose-200 flex items-start gap-2">
                          <AlertTriangle className="h-4 w-4 shrink-0 text-rose-400 mt-0.5" />
                          <span>
                            El dorsal #{parsedDorsal} ya está ocupado por{' '}
                            {dorsalConflictPlayer.nombres} {dorsalConflictPlayer.apellidos} en este equipo. Elige otro dorsal.
                          </span>
                        </div>
                      )}

                      {!isDorsalValid && (
                        <div className="rounded-lg border border-rose-500/50 bg-rose-950/40 px-3 py-2 text-[11px] font-bold text-rose-200 flex items-start gap-2">
                          <AlertTriangle className="h-4 w-4 shrink-0 text-rose-400 mt-0.5" />
                          <span>Ingresa un dorsal obligatorio entre 1 y 99.</span>
                        </div>
                      )}

                      {!isGuardianDocValid && (
                        <div className="rounded-lg border border-rose-500/50 bg-rose-950/40 px-3 py-2 text-[11px] font-bold text-rose-200 flex items-start gap-2">
                          <AlertTriangle className="h-4 w-4 shrink-0 text-rose-400 mt-0.5" />
                          <span>
                            Ingresa el número de documento del acudiente (mínimo 5 caracteres) en el paso 1.
                          </span>
                        </div>
                      )}

                      {!isConsentEvidenceReady && (
                        <div className="rounded-lg border border-amber-500/50 bg-amber-950/40 px-3 py-2 text-[11px] font-bold text-amber-200 flex items-start gap-2">
                          <AlertTriangle className="h-4 w-4 shrink-0 text-amber-400 mt-0.5" />
                          <span>
                            {habeasMethod === 'WHATSAPP_24H'
                              ? 'Pendiente de autorización previa por WhatsApp: genera el QR en el paso 1 y espera que el acudiente envíe AUTORIZO.'
                              : habeasMethod === 'FIRMA_QR_MOVIL'
                              ? 'Pendiente de firma móvil: genera el QR en el paso 1 para que el acudiente firme desde celular.'
                              : 'Pendiente de firma: solicita al acudiente firmar en el recuadro del paso 1 (o cambia a Firma con QR / WhatsApp).'}
                          </span>
                        </div>
                      )}

                      {!isPhoneValid && (
                        <div className="rounded-lg border border-rose-500/50 bg-rose-950/40 px-3 py-2 text-[11px] font-bold text-rose-200 flex items-start gap-2">
                          <AlertTriangle className="h-4 w-4 shrink-0 text-rose-400 mt-0.5" />
                          <span>
                            Ingresa un teléfono / WhatsApp válido del acudiente (10 a 15 dígitos).
                          </span>
                        </div>
                      )}
                    </div>
                  )}

                  {errorMsg && (
                    <div className="rounded-xl border border-rose-500/40 bg-rose-950/60 p-3 text-xs font-semibold text-rose-200 flex items-center gap-2">
                      <AlertTriangle className="h-4 w-4 shrink-0 text-rose-400" />
                      <span>{errorMsg}</span>
                    </div>
                  )}

                  <button
                    type="button"
                    disabled={
                      approving ||
                      !habeasAccepted ||
                      !isConsentEvidenceReady ||
                      !isGuardianDocValid ||
                      !isCategoryValid ||
                      !isDorsalValid ||
                      !isPhoneValid ||
                      Boolean(dorsalConflictPlayer)
                    }
                    onClick={handleApprove}
                    className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-60 px-4 py-3 text-xs font-black text-white cursor-pointer"
                  >
                    {approving ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <UserCheck className="h-4 w-4" />
                    )}
                    Aprobar e Inscribir (Emitir Carné QR HMAC-SHA256)
                  </button>
                </div>
              )}

              {approvedResult && (
                <div className="rounded-xl border border-emerald-500/40 bg-emerald-950/40 p-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="font-black text-emerald-300">
                      ✅ Carné Emitido: {approvedResult.carnetId}
                    </span>
                    <span className="font-mono text-[10px] text-slate-300">
                      {approvedResult.categoriaAsignada}
                      {approvedResult.habeasDataMetodo
                        ? ` • ${approvedResult.habeasDataMetodo}`
                        : ''}
                    </span>
                  </div>

                  {approvedResult.habeasDataMetodo === 'WHATSAPP_24H' && (
                    <div className="rounded-xl border border-emerald-500/35 bg-slate-950/80 px-3 py-2 text-xs text-emerald-200 flex items-center gap-2">
                      <CheckCircle2 className="h-4 w-4 text-emerald-400 shrink-0" />
                      <span>
                        Autorización previa Ley 1581 registrada desde WhatsApp.{' '}
                        {approvedResult.whatsappCarnetDispatched
                          ? 'El Carné QR fue despachado automáticamente a su chat (ventana 24h · $0).'
                          : 'Puede consultar o reenviar el Carné QR por WhatsApp sin costo.'}
                      </span>
                    </div>
                  )}

                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => setActiveTab('carnet-qr')}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-[#EFC526] px-3 py-2 text-xs font-black text-slate-950 cursor-pointer"
                    >
                      <QrCode className="h-3.5 w-3.5" />
                      Ver Carné QR
                    </button>
                    <a
                      href={whatsappPresetLinks.carnet(
                        lastApprovedDocNumber || validationResult.numeroDocumento || ''
                      )}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 px-3 py-2 text-xs font-black text-white"
                    >
                      <MessageCircle className="h-3.5 w-3.5" />
                      Recibir Carné en mi WhatsApp (24h Gratis)
                    </a>
                    <button
                      type="button"
                      onClick={() =>
                        openWhatsAppModal({
                          titulo: 'Solicitar Carné Digital por WhatsApp (Ventana 24h)',
                          subtitulo:
                            'El acudiente o deportista inicia la conversación para recibir su Carné QR a costo $0.',
                          comandoSugerido: `CARNET ${lastApprovedDocNumber || validationResult.numeroDocumento || ''}`,
                          enlaceUrl: whatsappPresetLinks.carnet(
                            lastApprovedDocNumber || validationResult.numeroDocumento || ''
                          ),
                        })
                      }
                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-xs font-bold text-slate-200 cursor-pointer"
                    >
                      Ver QR / Instrucciones Bot
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
      )}

      <input
        ref={guardianIdInputRef}
        type="file"
        accept="application/pdf,image/jpeg,image/png,image/webp"
        className="hidden"
        onChange={handleGuardianFileChange}
      />

      <CameraCaptureModal
        isOpen={cameraModalTarget !== null}
        mode={
          cameraModalTarget === 'GUARDIAN_ID'
            ? 'IDENTITY'
            : ((cameraModalTarget ?? 'IDENTITY') as CameraCaptureMode)
        }
        onClose={() => setCameraModalTarget(null)}
        onConfirm={handleCameraConfirm}
      />

      <RemoteScannerModal
        isOpen={scannerModalMode !== null}
        mode={scannerModalMode ?? 'PAIR'}
        station={scannerStation}
        stationStatus={scannerStatus}
        target={scannerTarget}
        onClose={() => setScannerModalMode(null)}
        onConfirm={handleRemoteScannerConfirm}
        onFallbackLocalCamera={() => setCameraModalTarget(scannerTarget)}
        onRegenerateStation={handleRegenerateStation}
        onUnpairStation={handleUnpairStation}
        onStationInvalid={handleStationInvalid}
        onStatusUpdated={setScannerStatus}
      />
    </div>
  );
};
