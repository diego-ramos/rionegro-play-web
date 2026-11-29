import React, { useEffect, useRef, useState } from 'react';
import { CheckCircle2, Eraser, PenTool } from 'lucide-react';

interface SignaturePadCanvasProps {
  value: string;
  onChange: (dataUrl: string) => void;
  label?: string;
  height?: number;
  disabled?: boolean;
  resetSignal?: number;
}

export const SignaturePadCanvas: React.FC<SignaturePadCanvasProps> = ({
  value,
  onChange,
  label = 'Firma manuscrita del acudiente',
  height = 132,
  disabled = false,
  resetSignal = 0,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const drawingRef = useRef(false);
  const [hasStroke, setHasStroke] = useState(Boolean(value));

  const paintWhiteBackground = (canvas: HTMLCanvasElement) => {
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
  };

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    paintWhiteBackground(canvas);
    if (!value) {
      setHasStroke(false);
    }
  }, [resetSignal]);

  useEffect(() => {
    if (!value) {
      const canvas = canvasRef.current;
      if (canvas) {
        paintWhiteBackground(canvas);
      }
      setHasStroke(false);
    }
  }, [value]);

  const getCoords = (
    canvas: HTMLCanvasElement,
    e: React.MouseEvent<HTMLCanvasElement> | React.TouchEvent<HTMLCanvasElement>
  ) => {
    const rect = canvas.getBoundingClientRect();
    const clientX = 'touches' in e ? e.touches[0].clientX : e.clientX;
    const clientY = 'touches' in e ? e.touches[0].clientY : e.clientY;
    return {
      x: ((clientX - rect.left) * canvas.width) / rect.width,
      y: ((clientY - rect.top) * canvas.height) / rect.height,
    };
  };

  const handleStart = (
    e: React.MouseEvent<HTMLCanvasElement> | React.TouchEvent<HTMLCanvasElement>
  ) => {
    if (disabled) return;
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    if ('touches' in e) {
      e.preventDefault();
    }
    if (!hasStroke) {
      paintWhiteBackground(canvas);
    }
    const { x, y } = getCoords(canvas, e);
    drawingRef.current = true;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineWidth = 2.6;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = '#0e2a47';
    // Draw a subtle dot so even short taps register
    ctx.lineTo(x + 0.2, y + 0.2);
    ctx.stroke();
    setHasStroke(true);
  };

  const handleMove = (
    e: React.MouseEvent<HTMLCanvasElement> | React.TouchEvent<HTMLCanvasElement>
  ) => {
    if (!drawingRef.current || disabled) return;
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    if ('touches' in e) {
      e.preventDefault();
    }
    const { x, y } = getCoords(canvas, e);
    ctx.lineTo(x, y);
    ctx.stroke();
  };

  const handleEnd = () => {
    if (!drawingRef.current) return;
    drawingRef.current = false;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const dataUrl = canvas.toDataURL('image/png');
    onChange(dataUrl);
  };

  const handleClear = () => {
    const canvas = canvasRef.current;
    if (canvas) {
      paintWhiteBackground(canvas);
    }
    setHasStroke(false);
    onChange('');
  };

  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 text-[11px] font-bold text-slate-300">
          <PenTool className="h-3.5 w-3.5 text-[#EFC526]" />
          {label}
        </span>
        {hasStroke && !disabled && (
          <button
            type="button"
            onClick={handleClear}
            className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-900 hover:border-rose-400 px-2 py-0.5 text-[11px] font-bold text-slate-300 cursor-pointer"
          >
            <Eraser className="h-3 w-3" />
            Limpiar
          </button>
        )}
      </div>

      <div className="relative overflow-hidden rounded-xl border-2 border-dashed border-slate-600">
        <canvas
          ref={canvasRef}
          width={520}
          height={height}
          style={{ backgroundColor: '#ffffff' }}
          onMouseDown={handleStart}
          onMouseMove={handleMove}
          onMouseUp={handleEnd}
          onMouseLeave={handleEnd}
          onTouchStart={handleStart}
          onTouchMove={handleMove}
          onTouchEnd={handleEnd}
          className={`block w-full touch-none select-none ${
            disabled ? 'opacity-60 cursor-not-allowed' : 'cursor-crosshair'
          }`}
        />
        {!hasStroke && (
          <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center px-4 text-center">
            <span className="text-xs font-bold" style={{ color: '#64748b' }}>
              Dibuja tu firma aquí con el dedo o lápiz táctil
            </span>
            <div
              className="mt-5 w-4/5 border-b border-dashed"
              style={{ borderColor: '#cbd5e1' }}
            />
          </div>
        )}
      </div>

      <div className="flex items-center justify-between text-[11px]">
        {hasStroke ? (
          <span className="inline-flex items-center gap-1 font-bold text-emerald-400">
            <CheckCircle2 className="h-3.5 w-3.5" />
            Firma capturada lista para sellar con SHA-256
          </span>
        ) : (
          <span className="text-slate-400">
            Trazo obligatorio para constancia de autorización Ley 1581.
          </span>
        )}
      </div>
    </div>
  );
};
