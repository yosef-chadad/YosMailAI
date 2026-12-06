import { useEffect, useRef, useState, type ReactNode } from "react";
import { Check, Loader2 } from "lucide-react";

interface VenomActionButtonProps {
  href?: string;
  onAction?: (setProgress: (pct: number) => void) => Promise<void>;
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

const THREAD_SEEDS = [
  { rootSpread: -1.0, width: 1.4, sway: 4.5, phase: 0.2, speed: 0.0046, p1: 0.34, p2: 0.7 },
  { rootSpread: -0.84, width: 2.3, sway: -3.8, phase: 1.1, speed: 0.0052, p1: 0.28, p2: 0.65 },
  { rootSpread: -0.68, width: 1.2, sway: 5.0, phase: 2.3, speed: 0.0061, p1: 0.4, p2: 0.76 },
  { rootSpread: -0.52, width: 2.9, sway: -3.2, phase: 0.8, speed: 0.0044, p1: 0.31, p2: 0.68 },
  { rootSpread: -0.37, width: 1.5, sway: 4.1, phase: 3.4, speed: 0.0058, p1: 0.26, p2: 0.62 },
  { rootSpread: -0.22, width: 3.2, sway: -2.6, phase: 1.9, speed: 0.0042, p1: 0.36, p2: 0.74 },
  { rootSpread: -0.09, width: 1.3, sway: 3.5, phase: 4.1, speed: 0.0064, p1: 0.3, p2: 0.64 },
  { rootSpread: 0.06, width: 2.6, sway: -2.4, phase: 2.7, speed: 0.0049, p1: 0.38, p2: 0.75 },
  { rootSpread: 0.21, width: 1.5, sway: 3.6, phase: 3.8, speed: 0.0045, p1: 0.35, p2: 0.71 },
  { rootSpread: 0.36, width: 3.0, sway: -3.4, phase: 1.6, speed: 0.0062, p1: 0.29, p2: 0.67 },
  { rootSpread: 0.52, width: 1.3, sway: 4.4, phase: 4.9, speed: 0.0047, p1: 0.39, p2: 0.76 },
  { rootSpread: 0.68, width: 2.5, sway: -3.9, phase: 2.0, speed: 0.0059, p1: 0.32, p2: 0.69 },
  { rootSpread: 0.84, width: 1.2, sway: 4.8, phase: 5.4, speed: 0.0043, p1: 0.25, p2: 0.61 },
  { rootSpread: 1.0, width: 1.6, sway: -4.4, phase: 0.9, speed: 0.0051, p1: 0.33, p2: 0.71 },
];

/**
 * Tight chewing-gum bundle of sticky pitch-black Venom symbiote filaments:
 * - Zero wide cone & zero hollow cyan rings; 16 crisp black strands pinched into a taut bundle
 * - Supports direct native <a> downloads (iPhone Safari + Edge safe) OR custom async action
 */
export function VenomActionButton({
  href,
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
  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (timerRef.current) window.clearInterval(timerRef.current);
    };
  }, []);

  useEffect(() => {
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduced) return;

    const canvas = canvasRef.current;
    const wrap = wrapRef.current;
    if (!canvas || !wrap) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let raf = 0;
    const pad = 250;
    const reachRadius = compact ? 190 : 240;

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
          strength: Math.min(1, Math.pow(proximity, 0.52)),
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
        const anchorX = Math.max(pad + 20, Math.min(pad + rect.width - 20, tx));
        const anchorY = Math.max(pad + 14, Math.min(pad + rect.height - 14, ty));
        const dx = tx - anchorX;
        const dy = ty - anchorY;
        const span = Math.hypot(dx, dy);

        if (span > 4) {
          const nx = -dy / span;
          const ny = dx / span;

          ctx.save();
          ctx.shadowColor = "rgba(0, 0, 0, 0.72)";
          ctx.shadowBlur = 4;

          // Slim pinched central gum spine (lets individual filaments stay clearly visible)
          const rootR = (compact ? 6 : 8) * (0.45 + 0.55 * smoothStrength);
          const waistR = (compact ? 1.0 : 1.3) * (0.35 + 0.65 * smoothStrength);
          const tipR = (compact ? 4.2 : 5.8) * (0.45 + 0.55 * smoothStrength);

          const midX = (anchorX + tx) * 0.5 + nx * Math.sin(t * 0.004) * 3.5 * smoothStrength;
          const midY = (anchorY + ty) * 0.5 + ny * Math.sin(t * 0.004) * 3.5 * smoothStrength;

          ctx.fillStyle = `rgba(3, 4, 6, ${Math.min(1, smoothStrength * 1.15)})`;
          ctx.beginPath();
          ctx.moveTo(anchorX + nx * rootR, anchorY + ny * rootR);
          ctx.bezierCurveTo(
            anchorX + dx * 0.2 + nx * (rootR * 0.48),
            anchorY + dy * 0.2 + ny * (rootR * 0.48),
            midX + nx * waistR,
            midY + ny * waistR,
            tx + nx * (tipR * 0.62),
            ty + ny * (tipR * 0.62)
          );
          ctx.arc(tx, ty, tipR, Math.atan2(ny, nx), Math.atan2(-ny, -nx), false);
          ctx.bezierCurveTo(
            midX - nx * waistR,
            midY - ny * waistR,
            anchorX + dx * 0.2 - nx * (rootR * 0.48),
            anchorY + dy * 0.2 - ny * (rootR * 0.48),
            anchorX - nx * rootR,
            anchorY - ny * rootR
          );
          ctx.closePath();
          ctx.fill();

          // Dense tight bundle ("aguda") of 14 stretched chewing-gum symbiote filaments
          const spreadSpan = compact ? 15 : 22;
          const midPoints: { x: number; y: number }[] = [];
          for (const th of THREAD_SEEDS) {
            const rootOff = th.rootSpread * spreadSpan;
            const sx = anchorX + nx * rootOff;
            const sy = anchorY + ny * rootOff;
            const wave = Math.sin(t * th.speed + th.phase) * th.sway * smoothStrength;
            const wave2 = Math.cos(t * th.speed * 1.35 + th.phase) * (th.sway * 0.55) * smoothStrength;

            const pinch1Off = rootOff * 0.54 + wave;
            const pinch2Off = rootOff * 0.38 - wave2;
            const tipOff = th.rootSpread * (compact ? 3.2 : 4.6);

            const c1x = anchorX + dx * th.p1 + nx * pinch1Off;
            const c1y = anchorY + dy * th.p1 + ny * pinch1Off;
            const c2x = anchorX + dx * th.p2 + nx * pinch2Off;
            const c2y = anchorY + dy * th.p2 + ny * pinch2Off;
            const ex = tx + nx * tipOff;
            const ey = ty + ny * tipOff;

            midPoints.push({ x: (c1x + c2x) * 0.5, y: (c1y + c2y) * 0.5 });

            ctx.strokeStyle = `rgba(3, 4, 6, ${Math.min(1, smoothStrength * 1.05)})`;
            ctx.lineWidth = (compact ? th.width * 0.78 : th.width) * smoothStrength;
            ctx.lineCap = "round";
            ctx.beginPath();
            ctx.moveTo(sx, sy);
            ctx.bezierCurveTo(c1x, c1y, c2x, c2y, ex, ey);
            ctx.stroke();
          }

          // Cross-webbing fibers inside the tight gum bundle
          for (let i = 0; i < midPoints.length - 2; i += 2) {
            const a = midPoints[i];
            const b = midPoints[i + 2];
            ctx.strokeStyle = `rgba(3, 4, 6, ${0.88 * smoothStrength})`;
            ctx.lineWidth = (compact ? 1.0 : 1.4) * smoothStrength;
            ctx.beginPath();
            ctx.moveTo(a.x, a.y);
            ctx.quadraticCurveTo(midX, midY, b.x, b.y);
            ctx.stroke();
          }

          // Tiny stretched gum droplets clinging tightly along the bundle
          for (let i = 0; i < 4; i++) {
            const frac = 0.24 + i * 0.18;
            const gx = anchorX + dx * frac + nx * Math.sin(t * 0.0055 + i * 1.9) * (4.5 * smoothStrength);
            const gy = anchorY + dy * frac + ny * Math.cos(t * 0.0055 + i * 1.9) * (4.5 * smoothStrength);
            const gr = (compact ? 2.0 : 2.8) * smoothStrength;
            ctx.fillStyle = "rgba(3, 4, 6, 0.98)";
            ctx.beginPath();
            ctx.arc(gx, gy, gr, 0, Math.PI * 2);
            ctx.fill();
          }

          ctx.shadowBlur = 0;
          ctx.strokeStyle = `rgba(255, 255, 255, ${0.1 * smoothStrength})`;
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.moveTo(anchorX + dx * 0.18, anchorY + dy * 0.18);
          ctx.quadraticCurveTo(midX, midY, tx - nx * 1.5, ty - ny * 1.5);
          ctx.stroke();

          ctx.fillStyle = `rgba(255, 255, 255, ${0.22 * smoothStrength})`;
          ctx.beginPath();
          ctx.ellipse(tx - tipR * 0.3, ty - tipR * 0.3, tipR * 0.28, tipR * 0.16, -0.5, 0, Math.PI * 2);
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

  const spawnSplash = (clientX: number, clientY: number) => {
    const rect = wrapRef.current?.getBoundingClientRect();
    if (!rect) return;
    const ox = clientX - rect.left;
    const oy = clientY - rect.top;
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
  };

  const handleAnchorClick = (e: React.MouseEvent<HTMLAnchorElement>) => {
    spawnSplash(e.clientX, e.clientY);
    if (phase === "preparing") return;
    setPhase("preparing");
    setPct(14);
    if (timerRef.current) window.clearInterval(timerRef.current);
    let current = 14;
    timerRef.current = window.setInterval(() => {
      current += 22;
      if (current >= 100) {
        if (timerRef.current) window.clearInterval(timerRef.current);
        setPct(100);
        setPhase("done");
        window.setTimeout(() => {
          setPhase("idle");
          setPct(0);
        }, 2800);
      } else {
        setPct(current);
      }
    }, 80);
  };

  const handleButtonClick = async (e: React.MouseEvent<HTMLButtonElement>) => {
    if (disabled || phase === "preparing") return;
    spawnSplash(e.clientX, e.clientY);
    if (!onAction) return;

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

  const innerContent = (
    <>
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
    </>
  );

  return (
    <div ref={wrapRef} className={`venom-wrap ${className}`}>
      <canvas ref={canvasRef} className="venom-canvas" aria-hidden="true" />
      {href ? (
        <a
          href={href}
          download=""
          target="_blank"
          rel="noopener noreferrer"
          onClick={handleAnchorClick}
          className={`venom-btn is-${phase} ${compact ? "is-compact" : ""}`}
          style={{
            transform: `translate3d(${offset.x.toFixed(1)}px, ${offset.y.toFixed(1)}px, 0)`,
          }}
          aria-live="polite"
        >
          {innerContent}
        </a>
      ) : (
        <button
          type="button"
          onClick={handleButtonClick}
          disabled={disabled || phase === "preparing"}
          className={`venom-btn is-${phase} ${compact ? "is-compact" : ""}`}
          style={{
            transform: `translate3d(${offset.x.toFixed(1)}px, ${offset.y.toFixed(1)}px, 0)`,
          }}
          aria-live="polite"
        >
          {innerContent}
        </button>
      )}
    </div>
  );
}
