import React, { useState } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import {
  AlertOctagon,
  BadgeCheck,
  CheckCircle2,
  HeartPulse,
  Lock,
  QrCode,
  ScanLine,
  Send,
  ShieldAlert,
  ShieldCheck,
  Smartphone,
  Sparkles,
  UserCheck,
  UserX,
} from 'lucide-react';
import { useTournament } from '../context/TournamentContext';

export const CarnetQRModule: React.FC = () => {
  const {
    carnets,
    selectedCarnetId,
    setSelectedCarnetId,
    triggerWhatsAppPreview,
  } = useTournament();

  const [isScanningQr, setIsScanningQr] = useState(false);
  const [scanCompleted, setScanCompleted] = useState(true);
  const [scanTimeMs, setScanTimeMs] = useState(184);

  const activeCarnet =
    carnets.find((c) => c.id === selectedCarnetId) || carnets[0];

  const isHabilitado = activeCarnet.estadoDeportivo === 'HABILITADO';

  const handleSimulateRefereeScan = () => {
    setIsScanningQr(true);
    setScanCompleted(false);
    const t0 = performance.now();
    setTimeout(() => {
      const elapsed = Math.min(320, Math.max(95, Math.round(performance.now() - t0 - 150)));
      setScanTimeMs(elapsed);
      setIsScanningQr(false);
      setScanCompleted(true);
    }, 380);
  };

  const handleSelectCarnet = (id: string) => {
    setSelectedCarnetId(id);
    handleSimulateRefereeScan();
  };

  const handleSendCarnetWhatsApp = () => {
    triggerWhatsAppPreview({
      id: `wa_wallet_${Date.now()}`,
      tipo: 'CARNET_APROBADO',
      titulo: 'Envío de Carné Digital QR al Celular del Acudiente / Delegado',
      destinatarioNombre: `${activeCarnet.acudiente} (Acudiente de ${activeCarnet.nombres})`,
      destinatarioTelefono: activeCarnet.telefonoAcudiente,
      plantillaMeta: 'imer_carnet_digital_aprobado_v1',
      timestamp: new Date().toLocaleTimeString('es-CO', { hour: '2-digit', minute: '2-digit' }),
      mensajeRenderizado: `🪪 *CARNÉ DIGITAL OFICIAL — IMER RIONEGRO PLAY*\n\n👤 *Deportista:* ${activeCarnet.nombres} ${activeCarnet.apellidos}\n🆔 *Documento:* ${activeCarnet.tipoDocumento} ${activeCarnet.numeroDocumento}\n⚽ *Club:* ${activeCarnet.club} (Dorsal #${activeCarnet.dorsal})\n🏅 *Categoría:* ${activeCarnet.categoria}\n🏥 *EPS:* ${activeCarnet.eps} (${activeCarnet.estadoEps})\n\n🚦 *Estado en Cancha:* ${
        isHabilitado ? '🟢 HABILITADO - SIN SANCIONES' : '🔴 INHABILITADO - SANCIÓN VIGENTE'
      }\n🔐 *Token QR:* \`${activeCarnet.hashCriptograficoQR}\``,
      payloadMetaCloudApi: {
        messaging_product: 'whatsapp',
        to: activeCarnet.telefonoAcudiente.replace(/[^0-9]/g, ''),
        type: 'template',
        template: {
          name: 'imer_carnet_digital_aprobado_v1',
          language: { code: 'es_CO' },
        },
        digzu_metadata: {
          provider: 'Digzu Meta Tech Provider',
          graph_version: 'v19.0',
          qr_token: activeCarnet.hashCriptograficoQR,
        },
      },
    });
  };

  const qrPayload = JSON.stringify({
    entidad: 'IMER_RIONEGRO_2026',
    doc: activeCarnet.numeroDocumento,
    jugador: `${activeCarnet.nombres} ${activeCarnet.apellidos}`,
    cat: activeCarnet.categoria,
    club: activeCarnet.club,
    estado: activeCarnet.estadoDeportivo,
    hash: activeCarnet.hashCriptograficoQR,
  });

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className="rounded-2xl border border-slate-800 bg-gradient-to-r from-slate-900 via-slate-900 to-[#C20E1A]/15 p-5 shadow-xl">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <div className="inline-flex items-center gap-2 rounded-full border border-[#EFC526]/40 bg-[#EFC526]/10 px-3 py-1 text-xs font-semibold text-[#EFC526]">
              <QrCode className="h-3.5 w-3.5" />
              MÓDULO 2 • BILLETERA / CARNÉ DIGITAL QR + VERIFICADOR EN CANCHA
            </div>
            <h2 className="mt-1 text-xl font-extrabold text-white sm:text-2xl">
              Carnetización Criptográfica Antifraude (Estilo Institucional Rionegro)
            </h2>
            <p className="text-sm text-slate-300">
              Selecciona un deportista para comparar en vivo un <span className="font-bold text-emerald-400">Jugador Habilitado</span> frente a un <span className="font-bold text-rose-400">Jugador Sancionado por Tarjeta Roja</span> al escanear el QR en cancha.
            </p>
          </div>

          <button
            type="button"
            onClick={handleSendCarnetWhatsApp}
            className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-4 py-2.5 text-xs font-extrabold text-white shadow-lg shadow-emerald-600/25 hover:bg-emerald-500 cursor-pointer"
          >
            <Send className="h-4 w-4" />
            Enviar Carné por WhatsApp Oficial (Digzu)
          </button>
        </div>

        {/* Player Selector Pills */}
        <div className="mt-4 flex flex-wrap gap-2.5">
          {carnets.map((c) => {
            const selected = c.id === activeCarnet.id;
            const ok = c.estadoDeportivo === 'HABILITADO';
            return (
              <button
                key={c.id}
                type="button"
                onClick={() => handleSelectCarnet(c.id)}
                className={`inline-flex items-center gap-2 rounded-xl border px-3.5 py-2 text-xs font-bold transition cursor-pointer ${
                  selected
                    ? ok
                      ? 'border-emerald-400 bg-emerald-500/20 text-white shadow-md shadow-emerald-500/10'
                      : 'border-rose-400 bg-rose-500/25 text-white shadow-md shadow-rose-500/10'
                    : 'border-slate-800 bg-slate-950/70 text-slate-300 hover:border-slate-700'
                }`}
              >
                {ok ? (
                  <UserCheck className="h-4 w-4 text-emerald-400" />
                ) : (
                  <UserX className="h-4 w-4 text-rose-400" />
                )}
                <span>
                  {c.nombres} {c.apellidos.split(' ')[0]} (#{c.dorsal} • {c.club})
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

      {/* Main Content: Left = Official IMER Digital Card, Right = Referee Field Scanner */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 items-start">
        {/* Left Column: Official IMER Rionegro Card (Inspired by Halcones de Rionegro Carnet) */}
        <div className="lg:col-span-7 flex flex-col items-center">
          <div className="w-full max-w-[560px] overflow-hidden rounded-[22px] border-[3px] border-[#C20E1A] bg-white text-slate-900 shadow-[0_20px_50px_rgba(194,14,26,0.28)] relative">
            {/* Decorative Institutional Circles (Halcones/Rionegro signature style) */}
            <div
              className="pointer-events-none absolute -top-44 -right-40 h-96 w-96 rounded-full opacity-15"
              style={{ background: 'linear-gradient(140deg, #C20E1A, #EFC526)' }}
            />
            <div
              className="pointer-events-none absolute -bottom-44 -left-40 h-80 w-80 rounded-full opacity-15"
              style={{ background: 'linear-gradient(140deg, #EFC526, #C20E1A)' }}
            />

            {/* Top Institutional Header */}
            <div className="relative z-10 flex items-center justify-between bg-gradient-to-r from-[#C20E1A] via-[#9e0b15] to-[#C20E1A] px-5 py-3 text-white">
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-white/15 border border-[#EFC526]/60 font-black text-sm tracking-tighter text-[#EFC526]">
                  IMER
                </div>
                <div>
                  <p className="text-[10px] font-bold uppercase tracking-widest text-[#EFC526]">
                    Alcaldía de Rionegro • Instituto Municipal de Educación Física y Recreación
                  </p>
                  <h3 className="text-sm font-black tracking-wide uppercase">
                    CARNÉ OFICIAL DEPORTISTA • TORNEO IMER 2026
                  </h3>
                </div>
              </div>
              <div className="text-right">
                <span className="rounded-md bg-[#EFC526] px-2 py-0.5 text-[10px] font-black text-slate-950 uppercase">
                  {activeCarnet.categoria}
                </span>
              </div>
            </div>

            {/* Card Body */}
            <div className="relative z-10 grid grid-cols-1 gap-4 p-5 sm:grid-cols-12">
              {/* Left Details + QR */}
              <div className="sm:col-span-8 flex flex-col justify-between space-y-3">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="rounded bg-slate-100 px-2 py-0.5 text-[10px] font-extrabold text-slate-700 uppercase">
                      Club Afiliado
                    </span>
                    <span className="text-xs font-extrabold text-[#C20E1A]">
                      {activeCarnet.club} • Dorsal #{activeCarnet.dorsal}
                    </span>
                  </div>

                  <h4 className="mt-1 text-xl font-black tracking-tight text-[#C20E1A] leading-tight">
                    {activeCarnet.nombres} {activeCarnet.apellidos}
                  </h4>

                  <div className="mt-2.5 grid grid-cols-2 gap-y-2 gap-x-3 text-xs">
                    <div>
                      <span className="block text-[10px] font-bold uppercase text-slate-400">
                        Documento Identidad
                      </span>
                      <span className="font-mono font-extrabold text-slate-800">
                        {activeCarnet.tipoDocumento} {activeCarnet.numeroDocumento}
                      </span>
                    </div>
                    <div>
                      <span className="block text-[10px] font-bold uppercase text-slate-400">
                        Fecha Nac. / Edad
                      </span>
                      <span className="font-bold text-slate-800">
                        {activeCarnet.fechaNacimiento} ({activeCarnet.edad} años)
                      </span>
                    </div>
                    <div>
                      <span className="block text-[10px] font-bold uppercase text-slate-400">
                        EPS / Seguridad Social
                      </span>
                      <span className="font-extrabold text-emerald-700">
                        {activeCarnet.eps} ({activeCarnet.estadoEps})
                      </span>
                    </div>
                    <div>
                      <span className="block text-[10px] font-bold uppercase text-slate-400">
                        RH / Posición
                      </span>
                      <span className="font-bold text-slate-800">
                        {activeCarnet.factorRh} • {activeCarnet.posicion}
                      </span>
                    </div>
                  </div>
                </div>

                {/* QR + Cryptographic Token Row */}
                <div className="flex items-center gap-3.5 rounded-xl border border-slate-200 bg-slate-50 p-2.5">
                  <div className="shrink-0 rounded-lg border border-slate-200 bg-white p-1.5 shadow-xs">
                    <QRCodeSVG
                      value={qrPayload}
                      size={78}
                      level="M"
                      fgColor={isHabilitado ? '#0f172a' : '#991b1b'}
                    />
                  </div>
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex items-center gap-1 text-[10px] font-extrabold uppercase text-slate-500">
                      <Lock className="h-3 w-3 text-[#C20E1A]" />
                      Firma Criptográfica Dinámica
                    </div>
                    <p className="truncate font-mono text-[11px] font-bold text-slate-800">
                      {activeCarnet.hashCriptograficoQR}
                    </p>
                    <p className="text-[10px] text-slate-500">
                      Acudiente: <strong className="text-slate-700">{activeCarnet.acudiente}</strong>
                    </p>
                  </div>
                </div>
              </div>

              {/* Right Photo & Stats */}
              <div className="sm:col-span-4 flex flex-col items-center justify-between">
                <div className="relative h-40 w-36 overflow-hidden rounded-2xl border-[3px] border-[#C20E1A] bg-slate-100 shadow-md">
                  <img
                    src={activeCarnet.fotoUrl}
                    alt={activeCarnet.nombres}
                    className="h-full w-full object-cover"
                  />
                  <div className="absolute top-2 right-2 rounded-full bg-[#C20E1A] px-2 py-0.5 text-xs font-black text-white shadow">
                    #{activeCarnet.dorsal}
                  </div>
                </div>

                <div className="mt-2 grid w-full grid-cols-3 gap-1 rounded-xl border border-slate-200 bg-slate-100 p-1.5 text-center">
                  <div>
                    <span className="block text-[9px] font-bold text-slate-500 uppercase">Goles</span>
                    <span className="text-xs font-black text-slate-900">{activeCarnet.golesTorneo}</span>
                  </div>
                  <div>
                    <span className="block text-[9px] font-bold text-slate-500 uppercase">TA</span>
                    <span className="text-xs font-black text-amber-600">{activeCarnet.tarjetasAmarillas}</span>
                  </div>
                  <div>
                    <span className="block text-[9px] font-bold text-slate-500 uppercase">TR</span>
                    <span className="text-xs font-black text-rose-600">{activeCarnet.tarjetasRojas}</span>
                  </div>
                </div>
              </div>
            </div>

            {/* Bottom Pulsing Status Strip */}
            <div
              className={`relative z-10 flex items-center justify-between px-5 py-2.5 text-xs font-black uppercase tracking-wider text-white ${
                isHabilitado
                  ? 'bg-gradient-to-r from-emerald-600 via-emerald-500 to-emerald-600'
                  : 'bg-gradient-to-r from-rose-700 via-rose-600 to-rose-700'
              }`}
            >
              <div className="flex items-center gap-2">
                <span className="relative flex h-3 w-3">
                  <span
                    className={`absolute inline-flex h-full w-full animate-ping rounded-full opacity-75 ${
                      isHabilitado ? 'bg-white' : 'bg-amber-300'
                    }`}
                  />
                  <span className="relative inline-flex h-3 w-3 rounded-full bg-white" />
                </span>
                <span>{activeCarnet.motivoEstado}</span>
              </div>
              <span className="font-mono text-[10px] opacity-90">{activeCarnet.vigencia}</span>
            </div>
          </div>

          <p className="mt-3 text-center text-xs text-slate-400">
            Diseño evolucionado del ecosistema <strong className="text-slate-200">Halcones de Rionegro</strong> con validación QR en tiempo real.
          </p>
        </div>

        {/* Right Column: On-Field Referee QR Scanner Simulator (< 1 second) */}
        <div className="lg:col-span-5 space-y-4">
          <div className="rounded-2xl border border-slate-800 bg-slate-900/95 p-5 shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <div className="flex items-center gap-2">
                <Smartphone className="h-5 w-5 text-[#EFC526]" />
                <h3 className="text-sm font-extrabold uppercase tracking-wider text-white">
                  Verificador Arbitral en Cancha (&lt; 1 seg)
                </h3>
              </div>
              <span className="rounded-full bg-emerald-500/15 px-2.5 py-0.5 font-mono text-[11px] font-bold text-emerald-400">
                Tiempo: {scanTimeMs}ms
              </span>
            </div>

            <button
              type="button"
              onClick={handleSimulateRefereeScan}
              className="mt-4 w-full inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#EFC526] to-amber-400 px-4 py-3 text-xs font-black uppercase tracking-wider text-slate-950 shadow-lg hover:brightness-105 cursor-pointer"
            >
              <ScanLine className="h-4 w-4" />
              Simular Escaneo del Árbitro en Cancha
            </button>

            {/* Verification Verdict Card */}
            <div className="mt-4">
              {isScanningQr ? (
                <div className="flex flex-col items-center justify-center rounded-xl border border-slate-700 bg-slate-950 py-12 text-center">
                  <ScanLine className="h-10 w-10 animate-bounce text-[#EFC526]" />
                  <p className="mt-2 text-xs font-bold text-white">
                    Leyendo código QR y validando firma criptográfica...
                  </p>
                </div>
              ) : (
                scanCompleted && (
                  <div
                    className={`rounded-xl border-2 p-4 transition-all ${
                      isHabilitado
                        ? 'border-emerald-500 bg-emerald-950/30'
                        : 'border-rose-500 bg-rose-950/40'
                    }`}
                  >
                    <div className="flex items-start gap-3">
                      {isHabilitado ? (
                        <div className="rounded-xl bg-emerald-500/20 p-2.5 text-emerald-400">
                          <ShieldCheck className="h-7 w-7" />
                        </div>
                      ) : (
                        <div className="rounded-xl bg-rose-500/20 p-2.5 text-rose-400">
                          <AlertOctagon className="h-7 w-7" />
                        </div>
                      )}
                      <div>
                        <span
                          className={`inline-block rounded px-2 py-0.5 text-[10px] font-black uppercase ${
                            isHabilitado
                              ? 'bg-emerald-500 text-slate-950'
                              : 'bg-rose-500 text-white'
                          }`}
                        >
                          {isHabilitado
                            ? 'INGRESO A CANCHA AUTORIZADO'
                            : 'ACCESO DENEGADO • JUGADOR SANCIONADO'}
                        </span>
                        <h4 className="mt-1 text-base font-extrabold text-white">
                          {activeCarnet.nombres} {activeCarnet.apellidos}
                        </h4>
                        <p className="text-xs text-slate-300">
                          {activeCarnet.club} • Dorsal #{activeCarnet.dorsal}
                        </p>
                      </div>
                    </div>

                    <div className="mt-4 space-y-2 border-t border-slate-800/80 pt-3 text-xs">
                      <div className="flex items-center justify-between">
                        <span className="flex items-center gap-1.5 text-slate-300">
                          <BadgeCheck className="h-4 w-4 text-emerald-400" />
                          Identidad Registraduría & Edad:
                        </span>
                        <span className="font-bold text-emerald-400">
                          VERIFICADA ({activeCarnet.edad} AÑOS)
                        </span>
                      </div>

                      <div className="flex items-center justify-between">
                        <span className="flex items-center gap-1.5 text-slate-300">
                          <HeartPulse className="h-4 w-4 text-emerald-400" />
                          Cobertura Médica EPS:
                        </span>
                        <span className="font-bold text-emerald-400">
                          {activeCarnet.eps} ({activeCarnet.estadoEps})
                        </span>
                      </div>

                      <div className="flex items-center justify-between">
                        <span className="flex items-center gap-1.5 text-slate-300">
                          {isHabilitado ? (
                            <CheckCircle2 className="h-4 w-4 text-emerald-400" />
                          ) : (
                            <ShieldAlert className="h-4 w-4 text-rose-400" />
                          )}
                          Tribunal Disciplinario IMER:
                        </span>
                        <span
                          className={`font-extrabold ${
                            isHabilitado ? 'text-emerald-400' : 'text-rose-400'
                          }`}
                        >
                          {isHabilitado ? 'PAZ Y SALVO (0 ROJAS)' : 'SUSPENDIDO POR ROJA'}
                        </span>
                      </div>

                      <div className="flex items-center justify-between">
                        <span className="flex items-center gap-1.5 text-slate-300">
                          <Sparkles className="h-4 w-4 text-[#EFC526]" />
                          Integridad Hash QR:
                        </span>
                        <span className="font-mono text-[11px] font-bold text-[#EFC526]">
                          HMAC-SHA256 VÁLIDO
                        </span>
                      </div>
                    </div>
                  </div>
                )
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
