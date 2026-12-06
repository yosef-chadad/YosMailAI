import { useEffect, useRef, useState, type ReactNode } from "react";
import { Check, Loader2 } from "lucide-react";

interface VenomActionButtonProps {
  onAction: (setProgress: (pct: number) => void) => Promise<void>;
  children: ReactNode;
  doneLabel?: string;
  compact?: boolean;
  className?: string;
  disabled?: boolean;
}

interface Drop {
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  life: number;
}

/**
 * Thick sticky black Venom liquid magnetic button (~220px proximity detection,
 * specular highlights, click droplets splash + live morphing progress readout).
 */
export function VenomActionButton({
  onAction,
  children,
  doneLabel = "ההורדה החלה!",
  compact = false,
  className = "",
  disabled = false,
}: VenomActionButtonProps) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const [phase, setPhase] = useState<"idle" | "preparing" | "done">("idle");
  const [pct, setPct] = useState(0);

  const pointerRef = useRef({ x: 0, y: 0, active: false, strength: 0 });
  const dropsRef = useRef<Drop[]>([]);

  useEffect(() => {
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduced) return;

    const canvas = canvasRef.current;
    const wrap = wrapRef.current;
    if (!canvas || !wrap) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let raf = 0;
    const pad = 230;
    const reachRadius = compact ? 175 : 220;

    const resize = () => {
      const rect = wrap.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = (rect.width + pad * 2) * dpr;
      canvas.height = (rect.height + pad * 2) * dpr;
      canvas.style.width = `${rect.width + pad * 2}px`;
      canvas.style.height = `${rect.height + pad * 2}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    window.addEventListener("resize", resize);

    const onWindowPointerMove = (e: PointerEvent) => {
      const rect = wrap.getBoundingClientRect();
      const relX = e.clientX - rect.left;
      const relY = e.clientY - rect.top;
      const clampedX = Math.max(0, Math.min(rect.width, relX));
      const clampedY = Math.max(0, Math.min(rect.height, relY));
      const dist = Math.hypot(relX - clampedX, relY - clampedY);

      if (dist <= reachRadius) {
        const proximity = 1 - dist / reachRadius;
        pointerRef.current = {
          x: relX,
          y: relY,
          active: true,
          strength: Math.min(1, Math.pow(proximity, 0.55)),
        };
        const pull = proximity * (compact ? 0.55 : 0.72);
        const dx = Math.max(-13, Math.min(13, ((relX - rect.width / 2) / rect.width) * 18 * pull));
        const dy = Math.max(-10, Math.min(10, ((relY - rect.height / 2) / rect.height) * 14 * pull));
        setOffset({ x: dx, y: dy });
      } else if (pointerRef.current.active) {
        pointerRef.current.active = false;
        pointerRef.current.strength = 0;
        setOffset({ x: 0, y: 0 });
      }
    };

    const onWindowBlur = () => {
      pointerRef.current.active = false;
      pointerRef.current.strength = 0;
      setOffset({ x: 0, y: 0 });
    };

    window.addEventListener("pointermove", onWindowPointerMove, { passive: true });
    window.addEventListener("blur", onWindowBlur);

    let smoothStrength = 0;
    let smoothX = 0;
    let smoothY = 0;

    const tick = (t: number) => {
      const rect = wrap.getBoundingClientRect();
      const w = rect.width + pad * 2;
      const h = rect.height + pad * 2;
      ctx.clearRect(0, 0, w, h);

      const p = pointerRef.current;
      const targetStrength = p.active ? p.strength : 0;
      smoothStrength += (targetStrength - smoothStrength) * 0.16;
      smoothX += (p.x - smoothX) * 0.24;
      smoothY += (p.y - smoothY) * 0.24;

      if (smoothStrength > 0.025) {
        const tx = smoothX + pad;
        const ty = smoothY + pad;
        const anchorX = Math.max(pad + 22, Math.min(pad + rect.width - 22, tx));
        const anchorY = Math.max(pad + 14, Math.min(pad + rect.height - 14, ty));
        const dx = tx - anchorX;
        const dy = ty - anchorY;
        const span = Math.hypot(dx, dy);

        if (span > 4) {
          const nx = -dy / span;
          const ny = dx / span;
          const rootR = (compact ? 24 : 36) * (0.45 + 0.55 * smoothStrength);
          const waistR = (compact ? 9 : 14) * (0.35 + 0.65 * smoothStrength);
          const tipR = (compact ? 11 : 16) * (0.4 + 0.6 * smoothStrength);
          const wobble1 = Math.sin(t * 0.0045) * 9 * smoothStrength;
          const wobble2 = Math.cos(t * 0.0052) * 8 * smoothStrength;
          const midX = (anchorX + tx) * 0.5 + nx * wobble1;
          const midY = (anchorY + ty) * 0.5 + ny * wobble1;

          ctx.save();
          ctx.beginPath();
          ctx.moveTo(anchorX + nx * rootR, anchorY + ny * rootR);
          ctx.bezierCurveTo(
            anchorX + dx * 0.3 + nx * (rootR * 0.65),
            anchorY + dy * 0.3 + ny * (rootR * 0.65),
            midX + nx * waistR,
            midY + ny * waistR,
            tx + nx * (tipR * 0.72),
            ty + ny * (tipR * 0.72)
          );
          ctx.arc(tx, ty, tipR, Math.atan2(ny, nx), Math.atan2(-ny, -nx), false);
          ctx.bezierCurveTo(
            midX - nx * waistR,
            midY - ny * waistR,
            anchorX + dx * 0.3 - nx * (rootR * 0.65),
            anchorY + dy * 0.3 - ny * (rootR * 0.65),
            anchorX - nx * rootR,
            anchorY - ny * rootR
          );
          ctx.closePath();

          ctx.shadowColor = "rgba(44, 175, 168, 0.42)";
          ctx.shadowBlur = 16;
          ctx.fillStyle = `rgba(3, 4, 6, ${0.98 * smoothStrength})`;
          ctx.fill();

          ctx.shadowBlur = 0;
          ctx.strokeStyle = `rgba(145, 224, 224, ${0.32 * smoothStrength})`;
          ctx.lineWidth = 1.6;
          ctx.stroke();

          for (let b = 1; b <= 3; b++) {
            const frac = b / 4;
            const bx = anchorX + dx * frac + nx * Math.sin(t * 0.006 + b * 2.1) * (10 * smoothStrength);
            const by = anchorY + dy * frac + ny * Math.cos(t * 0.006 + b * 1.9) * (10 * smoothStrength);
            const br = (compact ? 7 : 10.5) * (1 - frac * 0.25) * smoothStrength;
            ctx.fillStyle = `rgba(4, 5, 8, ${0.96 * smoothStrength})`;
            ctx.beginPath();
            ctx.arc(bx, by, br, 0, Math.PI * 2);
            ctx.fill();
            ctx.strokeStyle = `rgba(180, 235, 240, ${0.24 * smoothStrength})`;
            ctx.lineWidth = 1.1;
            ctx.stroke();
          }

          for (const side of [-1, 1]) {
            const sx = anchorX + nx * (rootR * 0.85 * side);
            const sy = anchorY + ny * (rootR * 0.85 * side);
            const cx = midX + nx * ((waistR + 18) * side + wobble2 * 0.5);
            const cy = midY + ny * ((waistR + 18) * side + wobble2 * 0.5);

            ctx.strokeStyle = `rgba(3, 4, 6, ${0.94 * smoothStrength})`;
            ctx.lineWidth = (compact ? 5.5 : 8.5) * smoothStrength;
            ctx.lineCap = "round";
            ctx.beginPath();
            ctx.moveTo(sx, sy);
            ctx.quadraticCurveTo(cx, cy, tx, ty);
            ctx.stroke();

            ctx.strokeStyle = `rgba(210, 245, 248, ${0.26 * smoothStrength})`;
            ctx.lineWidth = 1.3 * smoothStrength;
            ctx.beginPath();
            ctx.moveTo(sx + 1, sy - 1);
            ctx.quadraticCurveTo(cx + 1, cy - 1, tx, ty);
            ctx.stroke();
          }

          ctx.fillStyle = `rgba(255, 255, 255, ${0.46 * smoothStrength})`;
          ctx.beginPath();
          ctx.ellipse(tx - tipR * 0.3, ty - tipR * 0.32, tipR * 0.32, tipR * 0.18, -0.5, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }
      }

      const nextDrops: Drop[] = [];
      for (const d of dropsRef.current) {
        d.x += d.vx;
        d.y += d.vy;
        d.vy += 0.18;
        d.life -= 0.028;
        if (d.life > 0) {
          ctx.fillStyle = `rgba(3, 4, 6, ${d.life * 0.98})`;
          ctx.beginPath();
          ctx.arc(d.x + pad, d.y + pad, d.r * d.life, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = `rgba(110, 224, 220, ${d.life * 0.55})`;
          ctx.lineWidth = 1.2;
          ctx.stroke();
          nextDrops.push(d);
        }
      }
      dropsRef.current = nextDrops;
      raf = requestAnimationFrame(tick);
    };

    raf = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("resize", resize);
      window.removeEventListener("pointermove", onWindowPointerMove);
      window.removeEventListener("blur", onWindowBlur);
    };
  }, [compact]);

  const handleClick = async (e: React.MouseEvent<HTMLButtonElement>) => {
    if (disabled || phase === "preparing") return;
    const rect = wrapRef.current?.getBoundingClientRect();
    if (rect) {
      const ox = e.clientX - rect.left;
      const oy = e.clientY - rect.top;
      for (let i = 0; i < 16; i++) {
        const ang = (Math.PI * 2 * i) / 16 + Math.random() * 0.35;
        const spd = 2.8 + Math.random() * 3.4;
        dropsRef.current.push({
          x: ox,
          y: oy,
          vx: Math.cos(ang) * spd,
          vy: Math.sin(ang) * spd - 1.4,
          r: 6.5 + Math.random() * 3.0,
          life: 1.0,
        });
      }
    }

    setPhase("preparing");
    setPct(5);
    try {
      await onAction((next) => setPct(next));
      setPct(100);
      setPhase("done");
      window.setTimeout(() => {
        setPhase("idle");
        setPct(0);
      }, 3000);
    } catch {
      setPhase("idle");
      setPct(0);
    }
  };

  return (
    <div ref={wrapRef} className={`venom-wrap ${className}`}>
      <canvas ref={canvasRef} className="venom-canvas" aria-hidden="true" />
      <button
        type="button"
        onClick={handleClick}
        disabled={disabled || phase === "preparing"}
        className={`venom-btn is-${phase} ${compact ? "is-compact" : ""}`}
        style={{
          transform: `translate3d(${offset.x.toFixed(1)}px, ${offset.y.toFixed(1)}px, 0)`,
        }}
        aria-live="polite"
      >
        <span className="btn-beam-ring" aria-hidden="true" />
        <span
          className="venom-progress-fill"
          style={{ transform: `scaleX(${phase === "idle" ? 0 : pct / 100})` }}
          aria-hidden="true"
        />
        <span className="venom-btn-inner">
          {phase === "idle" && children}
          {phase === "preparing" && (
            <>
              <Loader2 size={compact ? 15 : 17} className="spin-icon" />
              <span>
                מכין הורדה... <bdi className="tabular">{pct}%</bdi>
              </span>
            </>
          )}
          {phase === "done" && (
            <>
              <Check size={compact ? 15 : 17} strokeWidth={2.2} />
              <span>{doneLabel}</span>
            </>
          )}
        </span>
      </button>
    </div>
  );
}
