import React, { useEffect, useMemo, useRef, useState } from 'react';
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
  QrCode,
  Settings,
  ShieldAlert,
  ShieldCheck,
  Upload,
  UserCheck,
  X,
} from 'lucide-react';
import { PLAYER_POSITIONS } from '../config/env';
import { useTournament } from '../context/TournamentContext';
import { apiClient } from '../services/apiClient';
import {
  ApproveInscriptionResponse,
  DocumentUploadItem,
  PlayerCarnet,
  ValidateInscriptionResponse,
} from '../types/rionegroPlay';
import { compressPortraitPhoto } from '../utils/imageCompress';
import { whatsappPresetLinks } from '../utils/whatsappLinks';

interface UploadedDocSlot {
  name: string;
  sizeKb: number;
  isPdf: boolean;
  mimeType: string;
  base64Data: string;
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

  const [acudienteNombre, setAcudienteNombre] = useState('');
  const [acudienteTelefono, setAcudienteTelefono] = useState('');
  const [clubId, setClubId] = useState('');
  const [dorsal, setDorsal] = useState('');
  const [posicion, setPosicion] = useState('');
  const [habeasAccepted, setHabeasAccepted] = useState(false);

  const [idDocSlot, setIdDocSlot] = useState<UploadedDocSlot | null>(null);
  const [epsDocSlot, setEpsDocSlot] = useState<UploadedDocSlot | null>(null);
  const [portraitDataUrl, setPortraitDataUrl] = useState('');
  const [portraitSizeKb, setPortraitSizeKb] = useState<number | null>(null);

  const [validating, setValidating] = useState(false);
  const [approving, setApproving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [validationResult, setValidationResult] = useState<ValidateInscriptionResponse | null>(null);
  const [approvedResult, setApprovedResult] = useState<ApproveInscriptionResponse | null>(null);

  const idInputRef = useRef<HTMLInputElement | null>(null);
  const epsInputRef = useRef<HTMLInputElement | null>(null);
  const portraitInputRef = useRef<HTMLInputElement | null>(null);

  const availablePlayers = useMemo(
    () => (players.length > 0 ? players : rosterPlayers),
    [players, rosterPlayers]
  );

  const parsedDorsal = dorsal.trim() ? Number(dorsal.trim()) : NaN;
  const isDorsalValid =
    Number.isInteger(parsedDorsal) && parsedDorsal >= 1 && parsedDorsal <= 99;

  const normalizedPhone = acudienteTelefono.replace(/\D/g, '');
  const isPhoneValid = normalizedPhone.length >= 10 && normalizedPhone.length <= 15;

  const eligibleTeams = useMemo(() => {
    if (!validationResult?.categoriaAsignada) return [];
    return teams.filter(
      (t) => t.categoriaId.toLowerCase() === validationResult.categoriaAsignada.toLowerCase()
    );
  }, [teams, validationResult]);

  const selectedTeam = useMemo(() => teams.find((t) => t.id === clubId), [teams, clubId]);

  const isCategoryValid = Boolean(
    validationResult?.categoriaAsignada &&
      selectedTeam &&
      selectedTeam.categoriaId.toLowerCase() === validationResult.categoriaAsignada.toLowerCase()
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

  const readFileAsSlot = (file: File): Promise<UploadedDocSlot> =>
    new Promise((resolve, reject) => {
      const isPdf = file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf');
      const reader = new FileReader();
      reader.onload = () => {
        const dataUrl = reader.result as string;
        resolve({
          name: file.name,
          sizeKb: Math.max(1, Math.round(file.size / 1024)),
          isPdf,
          mimeType: isPdf ? 'application/pdf' : file.type || 'image/jpeg',
          base64Data: dataUrl.split(',')[1] || '',
        });
      };
      reader.onerror = reject;
      reader.readAsDataURL(file);
    });

  const handleFileChange = async (
    target: 'IDENTITY' | 'EPS',
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setErrorMsg(null);
    setApprovedResult(null);
    const slot = await readFileAsSlot(file);
    if (target === 'IDENTITY') setIdDocSlot(slot);
    else setEpsDocSlot(slot);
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

    if (!habeasAccepted || !acudienteNombre.trim()) {
      setErrorMsg(
        'Debes ingresar el nombre del acudiente/titular y aceptar la autorización de Habeas Data (Ley 1581/2012).'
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
        acudienteNombre: acudienteNombre.trim(),
        acudienteTelefono: normalizedPhone,
        clubId,
        dorsalSugerido: parsedDorsal,
        posicion: resolvedPosicion,
        files,
      });
      setValidationResult(res);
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
    if (!validationResult || !validationResult.documentoValido) return;
    setErrorMsg(null);

    if (!isCategoryValid) {
      setErrorMsg(
        `Inscripción bloqueada: debes asociar un equipo de categoría ${validationResult.categoriaAsignada}.`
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

    const resolvedPosicion = posicion.trim() || 'Sin definir';
    setApproving(true);
    try {
      const approved = await apiClient.approveInscription({
        habeasDataAccepted: true,
        tipoDocumento: validationResult.tipoDocumento || 'TI',
        numeroDocumento: validationResult.numeroDocumento || '',
        nombres: validationResult.nombres || '',
        apellidos: validationResult.apellidos || '',
        fechaNacimiento: validationResult.fechaNacimiento || '',
        clubId,
        dorsal: parsedDorsal,
        posicion: resolvedPosicion,
        epsDetectada: validationResult.epsDetectada || 'EPS VERIFICADA',
        estadoAfiliacion: validationResult.estadoAfiliacion || 'ACTIVO',
        acudienteNombre: acudienteNombre.trim(),
        acudienteTelefono: normalizedPhone,
        fotoDataUrl: portraitDataUrl || undefined,
      });

      setApprovedResult(approved);
      const localCarnet: PlayerCarnet = {
        id: approved.carnetId,
        numeroDocumento: validationResult.numeroDocumento || '',
        tipoDocumento: validationResult.tipoDocumento || 'TI',
        nombres: approved.nombres,
        apellidos: approved.apellidos,
        fechaNacimiento: validationResult.fechaNacimiento || '',
        edad: validationResult.edadCalculada,
        categoria: approved.categoriaAsignada,
        club: approved.clubNombre,
        barrio: selectedTeam?.barrio || 'Rionegro',
        dorsal: approved.dorsal,
        posicion: resolvedPosicion,
        eps: validationResult.epsDetectada || 'EPS VERIFICADA',
        estadoEps: 'ACTIVO',
        factorRh: 'O+',
        estadoDeportivo: 'HABILITADO',
        motivoEstado: 'Inscrito con IA · EPS Activa',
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
      setClubId('');
      setDorsal('');
      setPosicion('');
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
            Los PDFs e imágenes de identidad/EPS se envían cifrados vía HTTPS al backend del piloto y al lector privado Digzu sin almacenarse; opcionalmente puedes capturar la fotografía retrato del carné (depurable al finalizar el piloto).
          </p>
        </div>
        <span className="rounded-xl border border-sky-500/40 bg-sky-500/15 px-3 py-1.5 text-[11px] font-black text-sky-300">
          Rol {authSession?.role} • {authSession?.displayName}
        </span>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Left: Form & Document Upload */}
        <form
          onSubmit={handleValidate}
          className="lg:col-span-6 rounded-2xl border border-slate-800 bg-slate-900 p-5 space-y-4"
        >
          <h3 className="text-sm font-black text-white uppercase tracking-wider">
            1. Datos del Acudiente y Documentos
          </h3>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold text-slate-300 mb-1">
                Nombre del Acudiente / Titular *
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

          {/* File slots */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div
              onClick={() => idInputRef.current?.click()}
              className="rounded-xl border-2 border-dashed border-slate-700 hover:border-sky-400 bg-slate-950 p-4 text-center cursor-pointer transition"
            >
              <input
                ref={idInputRef}
                type="file"
                accept="application/pdf,image/jpeg,image/png,image/webp"
                className="hidden"
                onChange={(e) => handleFileChange('IDENTITY', e)}
              />
              <Upload className="h-6 w-6 text-sky-400 mx-auto mb-1.5" />
              <p className="text-xs font-bold text-white">
                {idDocSlot ? idDocSlot.name : 'Documento Identidad (TI / RC)'}
              </p>
              <p className="text-[11px] text-slate-400">
                {idDocSlot ? `${idDocSlot.sizeKb} KB listo` : 'PDF, JPG o PNG (máx 10MB)'}
              </p>
            </div>

            <div
              onClick={() => epsInputRef.current?.click()}
              className="rounded-xl border-2 border-dashed border-slate-700 hover:border-emerald-400 bg-slate-950 p-4 text-center cursor-pointer transition"
            >
              <input
                ref={epsInputRef}
                type="file"
                accept="application/pdf,image/jpeg,image/png,image/webp"
                className="hidden"
                onChange={(e) => handleFileChange('EPS', e)}
              />
              <FileText className="h-6 w-6 text-emerald-400 mx-auto mb-1.5" />
              <p className="text-xs font-bold text-white">
                {epsDocSlot ? epsDocSlot.name : 'Certificado EPS / ADRES'}
              </p>
              <p className="text-[11px] text-slate-400">
                {epsDocSlot ? `${epsDocSlot.sizeKb} KB listo` : 'Opcional si va en el mismo PDF'}
              </p>
            </div>
          </div>

          {/* Optional athlete portrait photo for QR Carnet */}
          <div className="rounded-xl border border-slate-800 bg-slate-950 p-3.5 space-y-2.5">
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
                    {portraitDataUrl
                      ? `Lista (${portraitSizeKb ?? 10} KB optimizada · no se envía a IA)`
                      : 'Subir o tomar foto retrato (JPG/PNG — se comprime automáticamente)'}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => portraitInputRef.current?.click()}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900 hover:border-[#EFC526] px-3 py-1.5 text-[11px] font-bold text-white cursor-pointer"
                >
                  <Camera className="h-3.5 w-3.5 text-[#EFC526]" />
                  {portraitDataUrl ? 'Cambiar' : 'Subir foto'}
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

          {/* Mandatory Ley 1581 Checkbox */}
          <label className="flex items-start gap-2.5 rounded-xl border border-slate-800 bg-slate-950 p-3 text-xs text-slate-300 cursor-pointer">
            <input
              type="checkbox"
              checked={habeasAccepted}
              onChange={(e) => setHabeasAccepted(e.target.checked)}
              className="mt-0.5 h-4 w-4 rounded border-slate-600 accent-emerald-500"
            />
            <span>
              <strong>Autorización Ley 1581 de 2012 (Habeas Data):</strong> Como titular o padre/acudiente representante del menor, autorizo de manera libre y expresa el tratamiento de los datos suministrados (incluyendo la fotografía opcional para el carné deportivo) exclusivamente para el piloto <strong>Rionegro Play</strong> (los datos personales serán depurados al finalizar el piloto conforme a la Cláusula 11ª).
            </span>
          </label>

          {errorMsg && (
            <div className="rounded-xl border border-rose-500/40 bg-rose-950/60 p-3 text-xs font-semibold text-rose-200 flex items-center gap-2">
              <AlertTriangle className="h-4 w-4 shrink-0 text-rose-400" />
              <span>{errorMsg}</span>
            </div>
          )}

          <button
            type="submit"
            disabled={validating || teams.length === 0}
            className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-[#009FE3] hover:bg-sky-400 disabled:opacity-60 px-4 py-3 text-xs font-black text-slate-950 cursor-pointer transition"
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
                      {validationResult.nombres} {validationResult.apellidos}
                    </strong>
                    {!portraitDataUrl && (
                      <span className="text-[11px] text-slate-400">
                        Sin fotografía adjunta (opcional para el carné QR)
                      </span>
                    )}
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2.5 text-xs">
                  <div>
                    <span className="text-slate-400 block">Documento</span>
                    <strong className="font-mono text-white">
                      {validationResult.tipoDocumento} {validationResult.numeroDocumento}
                    </strong>
                  </div>
                  <div>
                    <span className="text-slate-400 block">Edad / Categoría IMER</span>
                    <strong className="text-sky-300">
                      {validationResult.edadCalculada} años → {validationResult.categoriaAsignada}
                    </strong>
                  </div>
                  <div className="col-span-2">
                    <span className="text-slate-400 block">Seguridad Social (EPS)</span>
                    <strong className="text-emerald-300">
                      {validationResult.epsDetectada || 'No detectada'} ({validationResult.estadoAfiliacion})
                    </strong>
                  </div>
                </div>
              </div>

              {validationResult.alertasAntifraude.length > 0 && (
                <div className="rounded-xl border border-amber-500/40 bg-amber-950/30 p-3 text-xs text-amber-200 space-y-1">
                  <strong className="block">Alertas de Integridad:</strong>
                  {validationResult.alertasAntifraude.map((a, idx) => (
                    <p key={idx}>• {a}</p>
                  ))}
                </div>
              )}

              {validationResult.documentoValido && !approvedResult && (
                <div className="space-y-3">
                  {eligibleTeams.length === 0 ? (
                    <div className="rounded-xl border border-rose-500/50 bg-rose-950/40 p-4 text-xs text-rose-200 space-y-2.5">
                      <div className="flex items-start gap-2">
                        <ShieldAlert className="h-4 w-4 shrink-0 text-rose-400 mt-0.5" />
                        <span>
                          <strong>Inscripción bloqueada por validación de categoría IMER:</strong> el deportista tiene{' '}
                          <strong>{validationResult.edadCalculada} años</strong> (categoría{' '}
                          <strong>{validationResult.categoriaAsignada}</strong>), pero no existe ningún equipo registrado en categoría{' '}
                          <strong>{validationResult.categoriaAsignada}</strong>.{' '}
                          {isAdmin
                            ? 'Crea primero un equipo en esa categoría desde Panel Admin.'
                            : 'Solicita al administrador (ADMIN_IMER) que cree primero un equipo en esa categoría.'}
                        </span>
                      </div>
                      {isAdmin && (
                        <button
                          type="button"
                          onClick={() => setActiveTab('admin')}
                          className="inline-flex items-center gap-1.5 rounded-lg bg-[#16325C] hover:bg-blue-900 px-3 py-2 text-[11px] font-black text-white cursor-pointer"
                        >
                          <Settings className="h-3.5 w-3.5 text-[#EFC526]" />
                          Ir a Panel Admin a crear equipo {validationResult.categoriaAsignada} →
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
                                  {validationResult.edadCalculada} años → {validationResult.categoriaAsignada}
                                </strong>
                                ). Selecciona manualmente un equipo de categoría{' '}
                                <strong>{validationResult.categoriaAsignada}</strong> abajo para continuar.
                              </>
                            ) : (
                              <>
                                Debes seleccionar manualmente un equipo de categoría{' '}
                                <strong>{validationResult.categoriaAsignada}</strong> para continuar con la inscripción.
                              </>
                            )}
                          </span>
                        </div>
                      )}

                      <div>
                        <label className="block text-xs font-bold text-slate-300 mb-1">
                          Equipo habilitado ({validationResult.categoriaAsignada}) *
                        </label>
                        <select
                          value={isCategoryValid ? clubId : ''}
                          onChange={(e) => setClubId(e.target.value)}
                          className="w-full rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-xs font-bold text-white"
                        >
                          {!isCategoryValid && (
                            <option value="">
                              Selecciona un equipo de categoría {validationResult.categoriaAsignada}...
                            </option>
                          )}
                          {eligibleTeams.map((t) => (
                            <option key={t.id} value={t.id}>
                              {t.nombre} ({t.categoriaId}) — {t.barrio}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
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
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-black text-emerald-300">
                      ✅ Carné Emitido: {approvedResult.carnetId}
                    </span>
                    <span className="font-mono text-[10px] text-slate-300">
                      {approvedResult.categoriaAsignada}
                    </span>
                  </div>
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
                      href={whatsappPresetLinks.carnet(validationResult.numeroDocumento || '')}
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
                            'El acudiente o deportista inicia la conversación para recibir su enlace QR a costo $0.',
                          comandoSugerido: `CARNET ${validationResult.numeroDocumento || ''}`,
                          enlaceUrl: whatsappPresetLinks.carnet(
                            validationResult.numeroDocumento || ''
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
    </div>
  );
};
