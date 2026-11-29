import React, { useEffect, useState } from 'react';
import { ClipboardCheck, CloudOff, KeyRound, Loader2, ShieldCheck, UserCheck, X } from 'lucide-react';
import { useTournament } from '../context/TournamentContext';
import { hasValidOfflineAuth } from '../services/apiClient';
import { UserRole } from '../types/rionegroPlay';

export const RoleLoginModal: React.FC = () => {
  const { loginModalRole, closeLoginModal, loginWithPin, isOffline } = useTournament();
  const [role, setRole] = useState<UserRole>('ARBITRO');
  const [pin, setPin] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (loginModalRole) {
      setRole(loginModalRole);
      setPin('');
      setErrorMsg(null);
    }
  }, [loginModalRole]);

  if (!loginModalRole) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setLoading(true);
    try {
      await loginWithPin(pin, role, displayName.trim() || undefined);
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Error al iniciar sesión');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-xs">
      <div className="w-full max-w-md rounded-2xl border border-slate-700 bg-slate-900 text-slate-100 shadow-2xl overflow-hidden">
        <div className="imer-solid-dark flex items-center justify-between bg-[#16325C] px-5 py-4 text-white">
          <div className="flex items-center gap-2">
            <KeyRound className="h-5 w-5 text-[#EFC526]" />
            <div>
              <h3 className="text-sm font-black">Acceso Autorizado del Piloto</h3>
              <p className="text-[11px] text-blue-200">Autenticación JWT por rol operativo</p>
            </div>
          </div>
          <button
            type="button"
            onClick={closeLoginModal}
            className="rounded-lg bg-black/25 p-1.5 text-white hover:bg-black/45 cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4">
          <div className="grid grid-cols-3 gap-2">
            <button
              type="button"
              onClick={() => setRole('OPERADOR')}
              className={`rounded-xl border px-2.5 py-2.5 text-[11px] font-extrabold transition cursor-pointer ${
                role === 'OPERADOR'
                  ? 'border-amber-400 bg-amber-500/20 text-amber-200'
                  : 'border-slate-700 bg-slate-950 text-slate-400'
              }`}
            >
              <ClipboardCheck className="h-4 w-4 mx-auto mb-1" />
              Operador Inscripción
            </button>
            <button
              type="button"
              onClick={() => setRole('ARBITRO')}
              className={`rounded-xl border px-2.5 py-2.5 text-[11px] font-extrabold transition cursor-pointer ${
                role === 'ARBITRO'
                  ? 'border-emerald-400 bg-emerald-500/20 text-emerald-200'
                  : 'border-slate-700 bg-slate-950 text-slate-400'
              }`}
            >
              <UserCheck className="h-4 w-4 mx-auto mb-1" />
              Mesa / Planillero
            </button>
            <button
              type="button"
              onClick={() => setRole('ADMIN_IMER')}
              className={`rounded-xl border px-2.5 py-2.5 text-[11px] font-extrabold transition cursor-pointer ${
                role === 'ADMIN_IMER'
                  ? 'border-sky-400 bg-sky-500/20 text-sky-200'
                  : 'border-slate-700 bg-slate-950 text-slate-400'
              }`}
            >
              <ShieldCheck className="h-4 w-4 mx-auto mb-1" />
              Admin Piloto / IMER
            </button>
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-300 mb-1">
              {role === 'ARBITRO'
                ? 'Nombre del Planillero / Operador de Mesa *'
                : 'Nombre del Operador (opcional)'}
            </label>
            <input
              type="text"
              required={role === 'ARBITRO'}
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              placeholder={
                role === 'ADMIN_IMER'
                  ? 'Coordinador Piloto IMER'
                  : role === 'OPERADOR'
                  ? 'Operador de Matrículas'
                  : 'Ej. Laura Restrepo (Planillero)'
              }
              className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white outline-none focus:border-sky-400"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-300 mb-1">PIN de Acceso *</label>
            <input
              type="password"
              required
              value={pin}
              onChange={(e) => setPin(e.target.value)}
              placeholder="Ingresa el PIN asignado"
              className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm font-mono text-white outline-none focus:border-sky-400"
            />
          </div>

          {isOffline && (
            <div className="rounded-xl border border-amber-500/40 bg-amber-950/40 px-3 py-2 text-xs text-amber-100 flex items-start gap-2">
              <CloudOff className="h-4 w-4 text-amber-400 shrink-0 mt-0.5" />
              <span>
                {hasValidOfflineAuth(role)
                  ? 'Modo Offline activo: tu PIN se verificará localmente contra la sesión previamente autenticada en este dispositivo.'
                  : 'Modo Offline activo: no existe una sesión previa guardada para este rol en este dispositivo. Requiere conexión para el primer ingreso.'}
              </span>
            </div>
          )}

          {errorMsg && (
            <div className="rounded-xl border border-rose-500/40 bg-rose-950/60 px-3 py-2 text-xs font-semibold text-rose-200">
              {errorMsg}
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-60 px-4 py-2.5 text-xs font-black text-white cursor-pointer"
          >
            {loading && <Loader2 className="h-4 w-4 animate-spin" />}
            Ingresar como{' '}
            {role === 'ADMIN_IMER'
              ? 'Admin Piloto'
              : role === 'OPERADOR'
              ? 'Operador'
              : 'Planillero / Mesa'}
          </button>
        </form>
      </div>
    </div>
  );
};
