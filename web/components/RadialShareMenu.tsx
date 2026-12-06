import { useState } from "react";
import { Check, Copy, ExternalLink, Download, Share2, X } from "lucide-react";

interface RadialShareMenuProps {
  siteUrl: string;
  githubUrl: string;
  onDirectWizard: () => void;
}

export function RadialShareMenu({ siteUrl, githubUrl, onDirectWizard }: RadialShareMenuProps) {
  const [open, setOpen] = useState(false);
  const [status, setStatus] = useState<"idle" | "copied">("idle");
  const [statusLabel, setStatusLabel] = useState("שיתוף וקישורים מהירים");

  const copySite = async () => {
    try {
      await navigator.clipboard.writeText(siteUrl);
    } catch {}
    setStatus("copied");
    setStatusLabel("קישור האתר הועתק");
    setOpen(false);
    window.setTimeout(() => {
      setStatus("idle");
      setStatusLabel("שיתוף וקישורים מהירים");
    }, 2400);
  };

  return (
    <div className={`radial-shell ${open ? "is-open" : ""}`}>
      <div className="radial-stage">
        <button
          type="button"
          className="radial-orbit-btn pos-1"
          title="העתק קישור לדף YosmailAI!"
          aria-label="העתק קישור לדף"
          tabIndex={open ? 0 : -1}
          onClick={copySite}
        >
          <Copy size={17} strokeWidth={1.6} />
        </button>

        <button
          type="button"
          className="radial-orbit-btn pos-2"
          title="הורד אשף התקנה עצמאי"
          aria-label="הורד אשף התקנה עצמאי"
          tabIndex={open ? 0 : -1}
          onClick={() => {
            setOpen(false);
            onDirectWizard();
          }}
        >
          <Download size={17} strokeWidth={1.6} />
        </button>

        <a
          href={githubUrl}
          target="_blank"
          rel="noreferrer"
          className="radial-orbit-btn pos-3"
          title="פתח את המאגר ב-GitHub"
          aria-label="פתח את המאגר ב-GitHub"
          tabIndex={open ? 0 : -1}
          onClick={() => setOpen(false)}
        >
          <ExternalLink size={17} strokeWidth={1.6} />
        </a>

        <button
          type="button"
          className={`radial-core ${status === "copied" ? "is-done" : ""}`}
          aria-expanded={open}
          aria-label="תפריט פעולות ושיתוף מהיר"
          onClick={() => setOpen((v) => !v)}
        >
          {status === "copied" ? (
            <Check size={20} strokeWidth={2.2} />
          ) : open ? (
            <X size={20} strokeWidth={1.8} />
          ) : (
            <Share2 size={19} strokeWidth={1.7} />
          )}
        </button>
      </div>

      <span className={`radial-status ${status === "copied" ? "is-done" : ""}`}>{statusLabel}</span>
    </div>
  );
}
