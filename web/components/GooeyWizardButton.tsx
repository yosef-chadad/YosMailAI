import { useState, type ReactNode } from "react";
import { Check, Loader2 } from "lucide-react";

interface GooeyWizardButtonProps {
  onAction: (setProgress: (pct: number) => void) => Promise<void>;
  children: ReactNode;
  doneLabel?: string;
  fullWidth?: boolean;
}

export function GooeyWizardButton({
  onAction,
  children,
  doneLabel = "האשף הורד למחשב!",
  fullWidth = false,
}: GooeyWizardButtonProps) {
  const [phase, setPhase] = useState<"idle" | "preparing" | "done">("idle");
  const [pct, setPct] = useState(0);

  const run = async () => {
    if (phase === "preparing") return;
    setPhase("preparing");
    setPct(6);
    try {
      await onAction((next) => setPct(next));
      setPct(100);
      setPhase("done");
      window.setTimeout(() => {
        setPhase("idle");
        setPct(0);
      }, 3200);
    } catch {
      setPhase("idle");
      setPct(0);
    }
  };

  return (
    <button
      type="button"
      onClick={run}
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
              אורז את האשף... <bdi className="tabular">{pct}%</bdi>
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
    </button>
  );
}
