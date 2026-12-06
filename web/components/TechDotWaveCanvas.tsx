import { useEffect, useRef } from "react";

/**
 * Subtle dark-gray undulating dot-matrix tech background canvas with a soft
 * white pointer spotlight so nearby dots and the matte surface gently brighten.
 */
export function TechDotWaveCanvas() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let rafId = 0;
    let width = window.innerWidth;
    let height = window.innerHeight;
    let time = 0;

    const pointer = { x: -1000, y: -1000, tx: -1000, ty: -1000, active: false };

    const handleResize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      width = window.innerWidth;
      height = window.innerHeight;
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    const handleMove = (e: MouseEvent) => {
      pointer.tx = e.clientX;
      pointer.ty = e.clientY;
      pointer.active = true;
    };

    const handleLeave = () => {
      pointer.active = false;
    };

    handleResize();
    window.addEventListener("resize", handleResize);
    window.addEventListener("mousemove", handleMove, { passive: true });
    window.addEventListener("mouseleave", handleLeave, { passive: true });

    const draw = () => {
      ctx.clearRect(0, 0, width, height);

      if (!pointer.active) {
        pointer.x += (width * 0.5 - pointer.x) * 0.015;
        pointer.y += (height * 0.28 - pointer.y) * 0.015;
      } else {
        if (pointer.x < 0) {
          pointer.x = pointer.tx;
          pointer.y = pointer.ty;
        } else {
          pointer.x += (pointer.tx - pointer.x) * 0.14;
          pointer.y += (pointer.ty - pointer.y) * 0.14;
        }
      }

      const spotRadius = pointer.active ? 250 : 210;
      const spotAlpha = pointer.active ? 0.085 : 0.025;
      const spotGrad = ctx.createRadialGradient(pointer.x, pointer.y, 0, pointer.x, pointer.y, spotRadius);
      spotGrad.addColorStop(0, `rgba(255, 255, 255, ${spotAlpha})`);
      spotGrad.addColorStop(0.45, `rgba(226, 232, 240, ${spotAlpha * 0.35})`);
      spotGrad.addColorStop(1, "rgba(18, 20, 23, 0)");
      ctx.fillStyle = spotGrad;
      ctx.fillRect(0, 0, width, height);

      const gap = width < 640 ? 28 : 30;
      const cols = Math.ceil(width / gap) + 2;
      const rows = Math.ceil(height / gap) + 2;

      for (let r = 0; r < rows; r++) {
        const baseY = r * gap;
        for (let c = 0; c < cols; c++) {
          const baseX = c * gap;
          const wave = Math.sin(c * 0.24 + time * 1.15) * 2.6 + Math.cos(r * 0.28 - time * 0.85) * 2.2;
          const px = baseX;
          const py = baseY + wave;

          const dist = Math.hypot(px - pointer.x, py - pointer.y);
          const spotlightBoost = pointer.active && dist < 210 ? Math.pow(1 - dist / 210, 1.8) : 0;
          const waveAlpha = 0.075 + (Math.sin(c * 0.22 + r * 0.18 + time * 0.9) + 1) * 0.032;
          const alpha = Math.min(0.46, waveAlpha + spotlightBoost * 0.34);
          const radius = 1.05 + spotlightBoost * 0.85;

          ctx.fillStyle =
            spotlightBoost > 0.08 ? `rgba(255, 255, 255, ${alpha})` : `rgba(195, 205, 220, ${alpha})`;
          ctx.beginPath();
          ctx.arc(px, py, radius, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      if (!reducedMotion) {
        time += 0.016;
        rafId = requestAnimationFrame(draw);
      }
    };

    draw();
    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener("resize", handleResize);
      window.removeEventListener("mousemove", handleMove);
      window.removeEventListener("mouseleave", handleLeave);
    };
  }, []);

  return <canvas ref={canvasRef} className="tech-dot-canvas" aria-hidden="true" />;
}
