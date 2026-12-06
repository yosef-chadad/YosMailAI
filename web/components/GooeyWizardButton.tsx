import { useEffect, useRef, useState, type ReactNode } from "react";
import { Check, Loader2 } from "lucide-react";

interface GooeyWizardButtonProps {
  href: string;
  children: ReactNode;
  doneLabel?: string;
  fullWidth?: boolean;
}

export function GooeyWizardButton({
  href,
  children,
  doneLabel = "האשף ירד למחשב!",
  fullWidth = false,
}: GooeyWizardButtonProps) {
  const [phase, setPhase] = useState<"idle" | "preparing" | "done">("idle");
  const [pct, setPct] = useState(0);
  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (timerRef.current) window.clearInterval(timerRef.current);
    };
  }, []);

  const trigger = () => {
    if (phase === "preparing") return;
    setPhase("preparing");
    setPct(12);
    if (timerRef.current) window.clearInterval(timerRef.current);
    let cur = 12;
    timerRef.current = window.setInterval(() => {
      cur += 22;
      if (cur >= 100) {
        if (timerRef.current) window.clearInterval(timerRef.current);
        setPct(100);
        setPhase("done");
        window.setTimeout(() => {
          setPhase("idle");
          setPct(0);
        }, 3200);
      } else {
        setPct(cur);
      }
    }, 85);
  };

  return (
    <a
      href={href}
      download=""
      target="_blank"
      rel="noopener noreferrer"
      onClick={trigger}
      className={`gooey-btn is-${phase} ${fullWidth ? "is-full" : ""}`}
      aria-live="polite"
    >
      <span className="btn-beam-ring btn-beam-ring--blue" aria-hidden="true" />
      <span
        className="gooey-fill"
        style={{ transform: `scaleX(${phase === "idle" ? 0 : pct / 100})` }}
        aria-hidden="true"
      />
      <span className="gooey-content">
        {phase === "idle" && children}
        {phase === "preparing" && (
          <>
            <Loader2 size={17} className="spin-icon" />
            <span>
              מוריד את האשף... <bdi className="tabular">{pct}%</bdi>
            </span>
          </>
        )}
        {phase === "done" && (
          <>
            <Check size={17} strokeWidth={2.2} />
            <span>{doneLabel}</span>
          </>
        )}
      </span>
    </a>
  );
}
