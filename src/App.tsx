import React, { useState } from 'react';
import {
  Bot,
  Building2,
  KeyRound,
  LogOut,
  MessageCircle,
  Moon,
  QrCode,
  Radio,
  ScanLine,
  Settings,
  Shield,
  Smartphone,
  Sun,
  Wifi,
  WifiOff,
  Zap,
} from 'lucide-react';
import { env } from './config/env';
import { TournamentProvider, useTournament } from './context/TournamentContext';
import { AdminPanelModule } from './components/AdminPanelModule';
import { CarnetQRModule } from './components/CarnetQRModule';
import { CarnetVerifyView } from './components/CarnetVerifyView';
import { ConsentSignView } from './components/ConsentSignView';
import { InscriptionAIModule } from './components/InscriptionAIModule';
import { PublicBoardModule } from './components/PublicBoardModule';
import { RefereeConsoleModule } from './components/RefereeConsoleModule';
import { RoleLoginModal } from './components/RoleLoginModal';
import { ScannerModeView } from './components/ScannerModeView';
import { WhatsAppModal } from './components/WhatsAppModal';
import { DemoTabId } from './types/rionegroPlay';
import { whatsappPresetLinks } from './utils/whatsappLinks';

const ImerAuthorizedLogo: React.FC = () => (
  <div className="flex items-center gap-2 select-none">
    <svg viewBox="0 0 64 64" className="h-10 w-10 shrink-0" fill="none">
      <circle cx="32" cy="32" r="28" stroke="#D91A2A" strokeWidth="3.5" />
      <path d="M16 44C22 34 30 28 46 22" stroke="#D91A2A" strokeWidth="3" strokeLinecap="round" />
      <path
        d="M22 24L32 32L26 46"
        stroke="#D91A2A"
        strokeWidth="3"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle cx="35" cy="18" r="4" fill="#D91A2A" />
    </svg>
    <div className="leading-none">
      <span className="block text-2xl font-black italic tracking-tight text-[#D91A2A]">IMER</span>
      <span className="block text-[9px] font-bold uppercase tracking-widest text-slate-500">
        Rionegro • Piloto Autorizado
      </span>
    </div>
  </div>
);

const RionegroPlayShell: React.FC = () => {
  const {
    activeTab,
    setActiveTab,
    themeMode,
    setThemeMode,
    authSession,
    openLoginModal,
    logout,
    isOffline,
    offlineQueue,
    lastSyncLatencyMs,
    openWhatsAppModal,
  } = useTournament();

  const [verifyParams, setVerifyParams] = useState<{ carnetId: string; hash: string } | null>(() => {
    if (typeof window === 'undefined') return null;
    const params = new URLSearchParams(window.location.search);
    const id = params.get('verificar');
    if (!id) return null;
    return { carnetId: id, hash: params.get('h') || '' };
  });

  const [signParams, setSignParams] = useState<{ sessionId: string; token: string } | null>(() => {
    if (typeof window === 'undefined') return null;
    const params = new URLSearchParams(window.location.search);
    const id = params.get('firmar');
    if (!id) return null;
    return { sessionId: id, token: params.get('t') || '' };
  });

  const [scannerParams, setScannerParams] = useState<{ stationId: string; pairToken: string } | null>(() => {
    if (typeof window === 'undefined') return null;
    const params = new URLSearchParams(window.location.search);
    const id = params.get('escaner');
    if (!id) return null;
    return { stationId: id, pairToken: params.get('t') || '' };
  });
  const [scannerModeOpen, setScannerModeOpen] = useState(false);

  if (scannerParams || scannerModeOpen) {
    return (
      <>
        <ScannerModeView
          initialStationId={scannerParams?.stationId}
          initialPairToken={scannerParams?.pairToken}
          onExit={() => {
            if (scannerParams) {
              const url = new URL(window.location.href);
              url.searchParams.delete('escaner');
              url.searchParams.delete('t');
              window.history.replaceState({}, '', url.toString());
              setScannerParams(null);
            }
            setScannerModeOpen(false);
          }}
        />
        <RoleLoginModal />
      </>
    );
  }

  if (signParams) {
    return (
      <ConsentSignView
        sessionId={signParams.sessionId}
        token={signParams.token}
        onExitToBoard={() => {
          const url = new URL(window.location.href);
          url.searchParams.delete('firmar');
          url.searchParams.delete('t');
          window.history.replaceState({}, '', url.toString());
          setSignParams(null);
          setActiveTab('tablero-publico');
        }}
      />
    );
  }

  if (verifyParams) {
    return (
      <CarnetVerifyView
        carnetId={verifyParams.carnetId}
        hash={verifyParams.hash}
        onExitToBoard={() => {
          const url = new URL(window.location.href);
          url.searchParams.delete('verificar');
          url.searchParams.delete('h');
          window.history.replaceState({}, '', url.toString());
          setVerifyParams(null);
          setActiveTab('tablero-publico');
        }}
      />
    );
  }

  const isLightImer = themeMode === 'imer-institucional';

  const tabs: { id: DemoTabId; label: string; icon: React.ReactNode }[] = [
    { id: 'tablero-publico', label: 'Tablero Público', icon: <Radio className="h-4 w-4" /> },
    { id: 'inscripcion-ia', label: 'Inscripción IA', icon: <Bot className="h-4 w-4" /> },
    { id: 'carnet-qr', label: 'Carné QR', icon: <QrCode className="h-4 w-4" /> },
    { id: 'consola-arbitro', label: 'Mesa de Control', icon: <Smartphone className="h-4 w-4" /> },
    { id: 'admin', label: 'Panel Admin', icon: <Settings className="h-4 w-4" /> },
  ];

  return (
    <div
      className={`min-h-screen flex flex-col transition-colors ${
        isLightImer
          ? 'theme-imer bg-[#f4f6f9] text-[#0e2a47]'
          : 'bg-slate-950 text-slate-100'
      }`}
    >
      {/* Conditional institutional bar only when written brand authorization exists (Cláusula 7g) */}
      {env.brandAuthorizedImer && (
        <div className="bg-white border-b border-slate-200 px-4 py-2 text-slate-900">
          <div className="mx-auto max-w-[1600px] flex items-center justify-between">
            <ImerAuthorizedLogo />
            <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#16325C]">
              <Building2 className="h-4 w-4" />
              Piloto Autorizado Rio-innova 2026
            </span>
          </div>
        </div>
      )}

      <header
        className={`sticky top-0 z-40 border-b backdrop-blur-md ${
          isLightImer
            ? 'border-[#dbe2ea] bg-white/95 shadow-xs'
            : 'border-slate-800/90 bg-slate-950/95'
        }`}
      >
        <div className="mx-auto max-w-[1600px] px-4 py-3 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="imer-solid-dark flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-[#C20E1A] to-rose-700 border border-[#EFC526]">
                <Shield className="h-5 w-5 text-[#EFC526]" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <h1 className="text-lg font-black tracking-tight text-white">
                    RIONEGRO{' '}
                    <span className={isLightImer ? 'text-[#C20E1A]' : 'text-[#EFC526]'}>PLAY</span>
                  </h1>
                  <span className="rounded-md bg-sky-500/20 border border-sky-500/40 px-2 py-0.5 text-[10px] font-black uppercase text-sky-300">
                    Piloto Rio-innova 2026
                  </span>
                </div>
                <p className="text-[11px] text-slate-400">
                  Powered by <strong className="text-slate-200">Digzu</strong> · Arquitectura Serverless &amp; Offline-First
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() =>
                  setThemeMode(isLightImer ? 'estadio-dark' : 'imer-institucional')
                }
                title={
                  isLightImer
                    ? 'Cambiar a Modo Estadio (Oscuro)'
                    : 'Cambiar a Tema Claro Institucional'
                }
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs font-bold text-slate-200 hover:border-sky-400 cursor-pointer"
              >
                {isLightImer ? (
                  <>
                    <Moon className="h-3.5 w-3.5 text-[#16325C]" />
                    <span className="hidden sm:inline">Modo Estadio</span>
                  </>
                ) : (
                  <>
                    <Sun className="h-3.5 w-3.5 text-[#EFC526]" />
                    <span className="hidden sm:inline">Claro Institucional</span>
                  </>
                )}
              </button>

              <span
                className={`inline-flex items-center gap-1.5 rounded-xl border px-2.5 py-1.5 text-xs font-bold ${
                  isOffline
                    ? 'border-amber-500/40 bg-amber-500/15 text-amber-300'
                    : 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300'
                }`}
              >
                {isOffline ? <WifiOff className="h-3.5 w-3.5" /> : <Wifi className="h-3.5 w-3.5" />}
                {isOffline ? `Offline (${offlineQueue.length})` : 'Online'}
              </span>

              <span className="hidden md:inline-flex items-center gap-1 rounded-xl border border-slate-800 bg-slate-900 px-2.5 py-1.5 font-mono text-xs text-emerald-400">
                <Zap className="h-3.5 w-3.5 text-[#EFC526]" />
                {lastSyncLatencyMs}ms
              </span>

              <button
                type="button"
                onClick={() =>
                  openWhatsAppModal({
                    titulo: 'Canal WhatsApp Rionegro Play (Ventana 24h)',
                    subtitulo:
                      'Escribe primero desde tu WhatsApp para recibir tabla, ubicación GPS de la cancha, sanciones o carné QR.',
                    comandoSugerido: 'Hola',
                    enlaceUrl: whatsappPresetLinks.hola(),
                  })
                }
                className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 px-3 py-1.5 text-xs font-black text-white cursor-pointer"
              >
                <MessageCircle className="h-3.5 w-3.5" />
                WhatsApp 24h
              </button>

              {(authSession?.role === 'OPERADOR' || authSession?.role === 'ADMIN_IMER') && (
                <button
                  type="button"
                  onClick={() => setScannerModeOpen(true)}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-sky-400/50 bg-sky-500/15 hover:bg-sky-500/25 px-3 py-1.5 text-xs font-black text-sky-300 cursor-pointer"
                  title="Usar este celular como escáner cenital 3D vinculado a un PC"
                >
                  <ScanLine className="h-3.5 w-3.5" />
                  Modo Escáner 3D
                </button>
              )}

              {authSession ? (
                <div className="inline-flex items-center gap-2 rounded-xl border border-sky-500/40 bg-sky-500/15 px-3 py-1.5 text-xs font-bold text-sky-200">
                  <span>
                    {authSession.displayName} (
                    {authSession.role === 'ARBITRO'
                      ? 'Mesa / Planillero'
                      : authSession.role === 'OPERADOR'
                      ? 'Operador'
                      : 'Admin IMER'}
                    )
                  </span>
                  <button
                    type="button"
                    onClick={logout}
                    title="Cerrar sesión"
                    className="rounded p-0.5 hover:bg-black/30 text-rose-300 cursor-pointer"
                  >
                    <LogOut className="h-3.5 w-3.5" />
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => openLoginModal('ARBITRO')}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-[#EFC526]/40 bg-[#EFC526]/15 px-3 py-1.5 text-xs font-black text-[#EFC526] cursor-pointer"
                >
                  <KeyRound className="h-3.5 w-3.5" />
                  Acceso PIN
                </button>
              )}
            </div>
          </div>

          <nav className="flex items-center gap-2 overflow-x-auto pb-1">
            {tabs.map((t) => {
              const active = activeTab === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setActiveTab(t.id)}
                  className={`inline-flex shrink-0 items-center gap-2 rounded-xl px-3.5 py-2 text-xs font-extrabold transition cursor-pointer ${
                    active
                      ? isLightImer
                        ? 'imer-solid-dark bg-[#16325C] text-white border border-[#16325C] shadow-sm'
                        : 'bg-gradient-to-r from-[#C20E1A] to-rose-700 text-white border border-[#EFC526]/60'
                      : 'border border-slate-800 bg-slate-900/80 text-slate-300 hover:border-slate-700 hover:text-white'
                  }`}
                >
                  {t.icon}
                  <span>{t.label}</span>
                </button>
              );
            })}
          </nav>
        </div>
      </header>

      <main className="mx-auto w-full max-w-[1600px] flex-1 px-4 py-5">
        {activeTab === 'tablero-publico' && <PublicBoardModule />}
        {activeTab === 'inscripcion-ia' && <InscriptionAIModule />}
        {activeTab === 'carnet-qr' && <CarnetQRModule />}
        {activeTab === 'consola-arbitro' && (
          <div className="mx-auto max-w-3xl">
            <RefereeConsoleModule />
          </div>
        )}
        {activeTab === 'admin' && <AdminPanelModule />}
      </main>

      <WhatsAppModal />
      <RoleLoginModal />
    </div>
  );
};

export function App() {
  return (
    <TournamentProvider>
      <RionegroPlayShell />
    </TournamentProvider>
  );
}

export default App;