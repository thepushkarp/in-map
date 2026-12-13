"use client";

import { useEffect, useRef } from "react";
import { drawMotif } from "@/lib/motif-symbol";
import type { MotifId } from "@/lib/motifs";

export type MotifCanvasProps = {
  motif: MotifId;
  size?: number;
  className?: string;
};

export function MotifCanvas({ motif, size = 32, className }: MotifCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const dpr = typeof window !== "undefined" ? Math.min(window.devicePixelRatio || 1, 3) : 1;
    const px = Math.round(size * dpr);
    if (canvas.width !== px || canvas.height !== px) {
      canvas.width = px;
      canvas.height = px;
    }

    ctx.save();
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, size, size);
    ctx.translate(size / 2, size / 2);
    drawMotif(ctx, motif, size * 0.78);
    ctx.restore();
  }, [motif, size]);

  return (
    <canvas
      ref={canvasRef}
      width={size}
      height={size}
      style={{ width: size, height: size, display: "block", flexShrink: 0 }}
      className={className}
      aria-hidden="true"
    />
  );
}
