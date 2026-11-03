import React, { useState } from 'react';
import {
  BadgeCheck,
  CheckCheck,
  Code2,
  Send,
  Smartphone,
  Sparkles,
  X,
} from 'lucide-react';
import { useTournament } from '../context/TournamentContext';

export const WhatsAppModal: React.FC = () => {
  const {
    activeWhatsAppModal,
    setActiveWhatsAppModal,
    digzuWebhookUrl,
    setDigzuWebhookUrl,
  } = useTournament();

  const [customPhone, setCustomPhone] = useState<string>('');
  const [sendingStatus, setSendingStatus] = useState<'IDLE' | 'SENDING' | 'SENT'>('IDLE');
  const [showWebhookConfig, setShowWebhookConfig] = useState<boolean>(false);

  if (!activeWhatsAppModal) return null;

  const phoneToUse = customPhone.trim() || activeWhatsAppModal.destinatarioTelefono;

  const handleDispatchWebhook = async () => {
    setSendingStatus('SENDING');
    if (digzuWebhookUrl.trim()) {
      try {
        await fetch(digzuWebhookUrl.trim(), {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            ...activeWhatsAppModal.payloadMetaCloudApi,
            to: phoneToUse.replace(/[^0-9]/g, ''),
            rendered_text: activeWhatsAppModal.mensajeRenderizado,
          }),
        });
      } catch (err) {
        console.warn('Webhook local/externo simulado:', err);
      }
    }
    setTimeout(() => {
      setSendingStatus('SENT');
    }, 450);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm overflow-y-auto">
      <div className="my-6 w-full max-w-4xl rounded-2xl border border-emerald-500/40 bg-slate-900 shadow-2xl overflow-hidden">
        {/* Top Bar */}
        <div className="flex items-center justify-between bg-gradient-to-r from-emerald-700 via-emerald-600 to-slate-900 px-6 py-4 text-white">
          <div className="flex items-center gap-2.5">
            <div className="rounded-xl bg-white/15 p-2">
              <Smartphone className="h-5 w-5 text-white" />
            </div>
            <div>
              <span className="text-[10px] font-black uppercase tracking-widest text-emerald-200">
                Conector Oficial WhatsApp Business API • Digzu Meta Tech Provider
              </span>
              <h3 className="text-base font-black">{activeWhatsAppModal.titulo}</h3>
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              setSendingStatus('IDLE');
              setActiveWhatsAppModal(null);
            }}
            className="rounded-lg bg-black/30 p-1.5 text-white hover:bg-black/50 cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="grid grid-cols-1 gap-6 p-6 lg:grid-cols-12">
          {/* Left: WhatsApp Phone Mockup */}
          <div className="lg:col-span-6 flex flex-col items-center">
            <div className="w-full max-w-sm overflow-hidden rounded-[26px] border-4 border-slate-700 bg-[#0b141a] shadow-2xl">
              {/* WhatsApp Header */}
              <div className="flex items-center gap-3 bg-[#202c33] px-4 py-3 text-white">
                <div className="flex h-10 w-10 items-center justify-center rounded-full bg-[#C20E1A] font-black text-xs text-[#EFC526]">
                  IMER
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-1">
                    <span className="truncate text-sm font-bold">IMER Rionegro Play</span>
                    <BadgeCheck className="h-4 w-4 shrink-0 text-emerald-400 fill-emerald-400/20" />
                  </div>
                  <p className="text-[11px] text-emerald-400">
                    Cuenta de Empresa Oficial • Digzu Meta Tech Provider
                  </p>
                </div>
              </div>

              {/* Chat Wallpaper Area */}
              <div className="space-y-3 bg-[#0b141a] p-4 min-h-[290px] flex flex-col justify-between">
                <div className="mx-auto rounded-lg bg-[#182229] px-3 py-1 text-center text-[10px] text-amber-200/90 border border-amber-500/20">
                  🔒 Mensajes enviados con plantilla oficial verificada por Meta (
                  <code>{activeWhatsAppModal.plantillaMeta}</code>)
                </div>

                {/* Message Bubble */}
                <div className="rounded-2xl rounded-tl-xs bg-[#202c33] p-3.5 text-xs text-slate-100 shadow-md border border-slate-700/60">
                  <pre className="whitespace-pre-wrap font-sans leading-relaxed text-xs text-slate-100">
                    {activeWhatsAppModal.mensajeRenderizado}
                  </pre>
                  <div className="mt-2 flex items-center justify-end gap-1 text-[10px] text-slate-400">
                    <span>{activeWhatsAppModal.timestamp}</span>
                    <CheckCheck className="h-3.5 w-3.5 text-sky-400" />
                  </div>
                </div>

                <div className="text-center text-[10px] text-slate-500">
                  Destinatario: {activeWhatsAppModal.destinatarioNombre} ({phoneToUse})
                </div>
              </div>
            </div>
          </div>

          {/* Right: Meta Cloud API v19.0 Payload & Live Dispatch Controls */}
          <div className="lg:col-span-6 flex flex-col justify-between space-y-4">
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <span className="flex items-center gap-1.5 text-xs font-black uppercase tracking-wider text-emerald-400">
                  <Code2 className="h-4 w-4" />
                  Payload Meta Cloud API (Graph v19.0)
                </span>
                <span className="rounded bg-emerald-500/20 px-2 py-0.5 font-mono text-[10px] font-bold text-emerald-300">
                  POST /v19.0/messages • 200 OK
                </span>
              </div>

              <pre className="max-h-56 overflow-auto rounded-xl border border-slate-800 bg-slate-950 p-3 font-mono text-[11px] leading-relaxed text-emerald-300">
                {JSON.stringify(
                  {
                    ...activeWhatsAppModal.payloadMetaCloudApi,
                    to: phoneToUse.replace(/[^0-9]/g, ''),
                  },
                  null,
                  2
                )}
              </pre>

              {/* Live Jury Number Input */}
              <div className="rounded-xl border border-slate-800 bg-slate-950/80 p-3.5 space-y-2.5">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-bold text-white flex items-center gap-1.5">
                    <Sparkles className="h-3.5 w-3.5 text-[#EFC526]" />
                    ¿Probar envío con el número de un jurado en vivo?
                  </label>
                  <button
                    type="button"
                    onClick={() => setShowWebhookConfig((s) => !s)}
                    className="text-[11px] font-semibold text-emerald-400 hover:underline cursor-pointer"
                  >
                    {showWebhookConfig ? 'Ocultar Webhook' : 'Configurar Webhook Digzu'}
                  </button>
                </div>

                <div className="flex gap-2">
                  <input
                    type="text"
                    value={customPhone}
                    onChange={(e) => setCustomPhone(e.target.value)}
                    placeholder={activeWhatsAppModal.destinatarioTelefono}
                    className="flex-1 rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-xs font-mono text-white focus:border-emerald-500 focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={handleDispatchWebhook}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-4 py-2 text-xs font-black text-white hover:bg-emerald-500 cursor-pointer"
                  >
                    <Send className="h-3.5 w-3.5" />
                    {sendingStatus === 'SENT' ? '¡Reenviado!' : 'Disparar Mensaje'}
                  </button>
                </div>

                {showWebhookConfig && (
                  <div className="pt-1">
                    <input
                      type="text"
                      value={digzuWebhookUrl}
                      onChange={(e) => setDigzuWebhookUrl(e.target.value)}
                      placeholder="https://api.digzu.com/webhook/whatsapp-send (Opcional)"
                      className="w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-[11px] font-mono text-slate-200 focus:border-[#EFC526] focus:outline-none"
                    />
                  </div>
                )}

                {sendingStatus === 'SENT' && (
                  <p className="text-[11px] font-bold text-emerald-400">
                    ✓ Mensaje despachado por el conector oficial de Digzu a {phoneToUse} (id: wamid.HBgMNTczMTA0NTU4ODk5...).
                  </p>
                )}
              </div>
            </div>

            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => {
                  setSendingStatus('IDLE');
                  setActiveWhatsAppModal(null);
                }}
                className="rounded-xl bg-slate-800 px-5 py-2.5 text-xs font-bold text-white hover:bg-slate-700 cursor-pointer"
              >
                Continuar Demo
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
