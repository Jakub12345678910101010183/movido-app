/**
 * Finger / mouse signature canvas used by the web Driver workspace (proof of
 * delivery and the Movido Checks driver declaration). White background so the
 * PNG reads well on a printed record.
 */
import { forwardRef, useEffect, useImperativeHandle, useRef } from "react";
import { PenLine } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";

export interface SignaturePadHandle {
  /** data:image/png;base64,... or null when nothing was drawn. */
  toDataURL(): string | null;
  clear(): void;
}

interface Props {
  label: string;
  onChange?: (hasSignature: boolean) => void;
  ariaLabel?: string;
}

export const SignaturePad = forwardRef<SignaturePadHandle, Props>(function SignaturePad({ label, onChange, ariaLabel }, ref) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const drawing = useRef(false);
  const drawn = useRef(false);

  const paintBackground = () => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.strokeStyle = "#111827";
    ctx.lineWidth = 2;
    ctx.lineCap = "round";
  };

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    canvas.width = canvas.offsetWidth;
    canvas.height = 160;
    paintBackground();
  }, []);

  const setDrawn = (value: boolean) => {
    if (drawn.current !== value) { drawn.current = value; onChange?.(value); }
  };

  const clear = () => { paintBackground(); setDrawn(false); };

  useImperativeHandle(ref, () => ({
    toDataURL: () => (drawn.current ? canvasRef.current?.toDataURL("image/png") ?? null : null),
    clear,
  }));

  const point = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    return { x: e.clientX - rect.left, y: e.clientY - rect.top };
  };
  const down = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const ctx = canvasRef.current?.getContext("2d");
    if (!ctx) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    drawing.current = true;
    const p = point(e);
    ctx.beginPath();
    ctx.moveTo(p.x, p.y);
  };
  const move = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const ctx = canvasRef.current?.getContext("2d");
    if (!drawing.current || !ctx) return;
    const p = point(e);
    ctx.lineTo(p.x, p.y);
    ctx.stroke();
    setDrawn(true);
  };
  const up = () => { drawing.current = false; };

  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between">
        <Label className="flex items-center gap-2"><PenLine className="w-4 h-4" />{label}</Label>
        <Button type="button" variant="ghost" size="sm" onClick={clear}>Clear</Button>
      </div>
      <canvas
        ref={canvasRef}
        aria-label={ariaLabel ?? "Signature pad"}
        className="w-full h-40 rounded-lg border border-border touch-none bg-white"
        onPointerDown={down}
        onPointerMove={move}
        onPointerUp={up}
        onPointerLeave={up}
      />
    </div>
  );
});
