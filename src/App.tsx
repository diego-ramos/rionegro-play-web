import React from 'react';
import {
  Bot,
  Columns2,
  ExternalLink,
  QrCode,
  Radio,
  RotateCcw,
  Shield,
  Smartphone,
  Sparkles,
  Zap,
} from 'lucide-react';
import { TournamentProvider, useTournament } from './context/TournamentContext';
import { InscriptionAIModule } from './components/InscriptionAIModule';
import { CarnetQRModule } from './components/CarnetQRModule';
import { RefereeConsoleModule } from './components/RefereeConsoleModule';
import { PublicBoardModule } from './components/PublicBoardModule';
import { WhatsAppModal } from './components/WhatsAppModal';
import { DemoTabId } from './types/rionegroPlay';

const RionegroPlayDashboard: React.FC = () => {
  const {
    activeTab,
    setActiveTab,
    lastSyncLatencyMs,
    isOfflineMode,
    offlineQueue,
    resetDemoTo1v1,
  } = useTournament();

  const tabs: { id: DemoTabId; label: string; badge?: string; icon: React.ReactNode }[] = [
    {
      id: 'split-screen',
      label: '⚡ Pantalla Dividida (Árbitro + Público)',
      badge: 'JURADO',
      icon: <Columns2 className="h-4 w-4" />,
    },
    {
      id: 'inscripcion-ia',
      label: '1. Inscripción IA',
      badge: 'Cero Papel',
      icon: <Bot className="h-4 w-4" />,
    },
    {
      id: 'carnet-qr',
      label: '2. Carné QR',
      badge: 'Antifraude',
      icon: <QrCode className="h-4 w-4" />,
    },
    {
      id: 'consola-arbitro',
      label: '3. App Árbitro',
      badge: isOfflineMode ? `Offline (${offlineQueue.length})` : 'Veeduría',
      icon: <Smartphone className="h-4 w-4" />,
    },
    {
      id: 'tablero-publico',
      label: '4. Tablero Público',
      badge: '< 500ms',
      icon: <Radio className="h-4 w-4" />,
    },
  ];

  const openSecondWindowForProjector = () => {
    const url = new URL(window.location.href);
    url.searchParams.set('tab', 'tablero-publico');
    window.open(url.toString(), '_blank', 'noopener,noreferrer');
  };

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col">
      {/* Top Institutional Header & Demo Control Bar */}
      <header className="sticky top-0 z-40 border-b border-slate-800/90 bg-slate-950/95 backdrop-blur-md">
        <div className="mx-auto max-w-[1600px] px-4 py-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            {/* Brand Identity */}
            <div className="flex items-center gap-3">
              <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-gradient-to-br from-[#C20E1A] to-rose-700 border-2 border-[#EFC526] shadow-lg shadow-[#C20E1A]/25">
                <Shield className="h-6 w-6 text-[#EFC526]" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <h1 className="text-lg font-black tracking-tight text-white sm:text-xl">
                    RIONEGRO <span className="text-[#EFC526]">PLAY</span>
                  </h1>
                  <span className="rounded-md bg-[#C20E1A]/25 border border-[#C20E1A]/50 px-2 py-0.5 text-[10px] font-black uppercase tracking-wider text-rose-300">
                    Río-Innova 2026 • Reto 2 IMER
                  </span>
                </div>
                <p className="text-xs text-slate-400">
                  Ecosistema en Tiempo Real Torneo IMER • Powered by{' '}
                  <strong className="text-slate-200">Digzu (Meta Tech Provider)</strong>
                </p>
              </div>
            </div>

            {/* Right Controls: Telemetry + Multi-Window + Reset Demo */}
            <div className="flex flex-wrap items-center gap-2">
              <div className="hidden xl:flex items-center gap-2 rounded-xl border border-slate-800 bg-slate-900 px-3 py-1.5 text-xs">
                <Zap className="h-3.5 w-3.5 text-emerald-400" />
                <span className="text-slate-400">Latencia Real-Time:</span>
                <span className="font-mono font-bold text-emerald-400">
                  {lastSyncLatencyMs}ms (&lt; 500ms)
                </span>
              </div>

              <button
                type="button"
                onClick={openSecondWindowForProjector}
                className="hidden sm:inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-xs font-bold text-slate-300 hover:border-slate-500 hover:text-white cursor-pointer"
                title="Abre una segunda ventana conectada por BroadcastChannel para proyectar en segunda pantalla"
              >
                <ExternalLink className="h-3.5 w-3.5 text-[#EFC526]" />
                Abrir 2da Ventana Sincronizada
              </button>

              <button
                type="button"
                onClick={resetDemoTo1v1}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[#EFC526]/50 bg-[#EFC526]/15 px-3.5 py-2 text-xs font-black text-[#EFC526] hover:bg-[#EFC526]/25 transition cursor-pointer"
                title="Devuelve el marcador a 1 - 1 (minuto 38') listo para iniciar la presentación ante el jurado"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Reset Demo (1 - 1)
              </button>
            </div>
          </div>

          {/* Navigation Switcher Tabs */}
          <nav className="mt-3 flex items-center gap-2 overflow-x-auto pb-1">
            {tabs.map((t) => {
              const isActive = activeTab === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setActiveTab(t.id)}
                  className={`inline-flex shrink-0 items-center gap-2 rounded-xl px-3.5 py-2 text-xs font-extrabold transition cursor-pointer ${
                    isActive
                      ? 'bg-gradient-to-r from-[#C20E1A] to-rose-700 text-white shadow-lg shadow-[#C20E1A]/30 border border-[#EFC526]/60'
                      : 'border border-slate-800 bg-slate-900/80 text-slate-300 hover:border-slate-700 hover:text-white'
                  }`}
                >
                  {t.icon}
                  <span>{t.label}</span>
                  {t.badge && (
                    <span
                      className={`rounded px-1.5 py-0.5 text-[10px] font-black uppercase ${
                        isActive
                          ? 'bg-[#EFC526] text-slate-950'
                          : 'bg-slate-800 text-slate-400'
                      }`}
                    >
                      {t.badge}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>
        </div>
      </header>

      {/* Main Content Area */}
      <main className="mx-auto w-full max-w-[1600px] flex-1 px-4 py-5">
        {activeTab === 'split-screen' && (
          <div className="space-y-4">
            {/* Pitch Guide Strip for Jury Presentation */}
            <div className="rounded-2xl border border-[#EFC526]/30 bg-gradient-to-r from-slate-900 via-[#C20E1A]/15 to-slate-900 px-4 py-3 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <Sparkles className="h-5 w-5 shrink-0 text-[#EFC526]" />
                <p className="text-xs sm:text-sm text-slate-200">
                  <strong className="text-[#EFC526]">Modo Demostración Jurado (&lt; 500ms):</strong>{' '}
                  Registra un <strong>+ Gol</strong> o <strong>Tarjeta</strong> en la Consola del Árbitro (izquierda) y observa cómo cambian al instante el{' '}
                  <strong className="text-emerald-400">1er Puesto de la Tabla, Goleadores y Fair Play</strong> en el Tablero Ciudadano (derecha).
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setActiveTab('inscripcion-ia')}
                  className="rounded-lg border border-slate-700 bg-slate-800/90 px-3 py-1.5 text-xs font-bold text-slate-200 hover:border-[#EFC526] hover:text-white cursor-pointer"
                >
                  Ir a Inscripción IA →
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab('carnet-qr')}
                  className="rounded-lg border border-slate-700 bg-slate-800/90 px-3 py-1.5 text-xs font-bold text-slate-200 hover:border-[#EFC526] hover:text-white cursor-pointer"
                >
                  Ir a Carné QR →
                </button>
              </div>
            </div>

            {/* Split View Grid */}
            <div className="grid grid-cols-1 gap-5 xl:grid-cols-12 items-start">
              <div className="xl:col-span-5">
                <RefereeConsoleModule compact />
              </div>
              <div className="xl:col-span-7">
                <PublicBoardModule compact />
              </div>
            </div>
          </div>
        )}

        {activeTab === 'inscripcion-ia' && <InscriptionAIModule />}
        {activeTab === 'carnet-qr' && <CarnetQRModule />}
        {activeTab === 'consola-arbitro' && (
          <div className="mx-auto max-w-3xl">
            <RefereeConsoleModule />
          </div>
        )}
        {activeTab === 'tablero-publico' && (
          <div className="mx-auto max-w-5xl">
            <PublicBoardModule />
          </div>
        )}
      </main>

      {/* Official WhatsApp Business API Modal (Digzu Meta Tech Provider) */}
      <WhatsAppModal />
    </div>
  );
};

export function App() {
  return (
    <TournamentProvider>
      <RionegroPlayDashboard />
    </TournamentProvider>
  );
}

export default App;
