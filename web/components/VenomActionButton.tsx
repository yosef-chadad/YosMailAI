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
  { rootSpread: -0.92, width: 10.5, sway: 18, phase: 0.4, speed: 0.0042, pullBias: 0.25 },
  { rootSpread: -0.62, width: 6.5, sway: -22, phase: 1.7, speed: 0.0056, pullBias: 0.52 },
  { rootSpread: -0.35, width: 12.0, sway: 14, phase: 2.5, speed: 0.0048, pullBias: 0.38 },
  { rootSpread: -0.1, width: 4.2, sway: -16, phase: 3.9, speed: 0.0063, pullBias: 0.68 },
  { rootSpread: 0.14, width: 8.5, sway: 20, phase: 0.9, speed: 0.0051, pullBias: 0.44 },
  { rootSpread: 0.38, width: 11.5, sway: -15, phase: 2.1, speed: 0.0045, pullBias: 0.32 },
  { rootSpread: 0.66, width: 5.5, sway: 24, phase: 4.4, speed: 0.0059, pullBias: 0.58 },
  { rootSpread: 0.95, width: 9.0, sway: -19, phase: 5.2, speed: 0.0049, pullBias: 0.28 },
];

/**
 * Thick solid pitch-black Venom symbiote magnetic button/anchor:
 * - Zero hollow cyan circle outlines; pure solid pitch-black flared trunk + 8 tangled threads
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
          ctx.shadowColor = "rgba(0, 0, 0, 0.85)";
          ctx.shadowBlur = 12;

          const rootR = (compact ? 36 : 52) * (0.45 + 0.55 * smoothStrength);
          const waistR = (compact ? 11 : 17) * (0.35 + 0.65 * smoothStrength);
          const tipR = (compact ? 13 : 19) * (0.42 + 0.58 * smoothStrength);

          const midX = (anchorX + tx) * 0.5 + nx * Math.sin(t * 0.004) * 7 * smoothStrength;
          const midY = (anchorY + ty) * 0.5 + ny * Math.sin(t * 0.004) * 7 * smoothStrength;

          ctx.fillStyle = `rgba(3, 4, 6, ${Math.min(1, smoothStrength * 1.15)})`;
          ctx.beginPath();
          ctx.moveTo(anchorX + nx * rootR, anchorY + ny * rootR);
          ctx.bezierCurveTo(
            anchorX + dx * 0.22 + nx * (rootR * 0.55),
            anchorY + dy * 0.22 + ny * (rootR * 0.55),
            midX + nx * waistR,
            midY + ny * waistR,
            tx + nx * (tipR * 0.72),
            ty + ny * (tipR * 0.72)
          );
          ctx.arc(tx, ty, tipR, Math.atan2(ny, nx), Math.atan2(-ny, -nx), false);
          ctx.bezierCurveTo(
            midX - nx * waistR,
            midY - ny * waistR,
            anchorX + dx * 0.22 - nx * (rootR * 0.55),
            anchorY + dy * 0.22 - ny * (rootR * 0.55),
            anchorX - nx * rootR,
            anchorY - ny * rootR
          );
          ctx.closePath();
          ctx.fill();

          const spreadSpan = compact ? 52 : 76;
          for (const th of THREAD_SEEDS) {
            const sx = anchorX + nx * (th.rootSpread * spreadSpan);
            const sy = anchorY + ny * (th.rootSpread * spreadSpan);
            const wave = Math.sin(t * th.speed + th.phase) * th.sway * smoothStrength;
            const wave2 = Math.cos(t * th.speed * 1.3 + th.phase) * (th.sway * 0.65) * smoothStrength;

            const c1x = sx + dx * th.pullBias + nx * wave;
            const c1y = sy + dy * th.pullBias + ny * wave;
            const c2x = sx + dx * Math.min(0.92, th.pullBias + 0.34) - nx * wave2;
            const c2y = sy + dy * Math.min(0.92, th.pullBias + 0.34) - ny * wave2;

            ctx.strokeStyle = `rgba(3, 4, 6, ${Math.min(1, smoothStrength * 1.08)})`;
            ctx.lineWidth = (compact ? th.width * 0.72 : th.width) * smoothStrength;
            ctx.lineCap = "round";
            ctx.beginPath();
            ctx.moveTo(sx, sy);
            ctx.bezierCurveTo(c1x, c1y, c2x, c2y, tx + nx * (th.rootSpread * 5), ty + ny * (th.rootSpread * 5));
            ctx.stroke();

            if (th.pullBias > 0.36) {
              const bx = (c1x + c2x) * 0.5;
              const by = (c1y + c2y) * 0.5;
              ctx.lineWidth = Math.max(2.2, th.width * 0.45 * smoothStrength);
              ctx.beginPath();
              ctx.moveTo(bx, by);
              ctx.quadraticCurveTo(
                midX + nx * wave2 * 0.6,
                midY + ny * wave2 * 0.6,
                anchorX + dx * 0.72,
                anchorY + dy * 0.72
              );
              ctx.stroke();
            }
          }

          for (let i = 0; i < 4; i++) {
            const frac = 0.28 + i * 0.17;
            const gx = anchorX + dx * frac + nx * Math.sin(t * 0.0055 + i * 1.8) * (13 * smoothStrength);
            const gy = anchorY + dy * frac + ny * Math.cos(t * 0.0055 + i * 1.8) * (13 * smoothStrength);
            const gr = (compact ? 6.5 : 9.5) * smoothStrength;
            ctx.fillStyle = "rgba(3, 4, 6, 0.98)";
            ctx.beginPath();
            ctx.arc(gx, gy, gr, 0, Math.PI * 2);
            ctx.fill();
          }

          ctx.shadowBlur = 0;
          ctx.fillStyle = `rgba(255, 255, 255, ${0.22 * smoothStrength})`;
          ctx.beginPath();
          ctx.ellipse(tx - tipR * 0.32, ty - tipR * 0.34, tipR * 0.25, tipR * 0.14, -0.5, 0, Math.PI * 2);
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
