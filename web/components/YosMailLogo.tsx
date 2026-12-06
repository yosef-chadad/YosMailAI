import { useEffect, useState } from "react";

interface YosMailLogoProps {
  variant?: "hero" | "nav" | "company";
}

const SPARKS = [
  { id: 1, x: "6%", y: "14%", size: 13, delay: "0s", tone: "#e5e7eb" },
  { id: 2, x: "23%", y: "4%", size: 10, delay: "0.14s", tone: "#39a89d" },
  { id: 3, x: "48%", y: "-4%", size: 14, delay: "0.08s", tone: "#ffffff" },
  { id: 4, x: "71%", y: "6%", size: 11, delay: "0.22s", tone: "#3b74b8" },
  { id: 5, x: "91%", y: "12%", size: 15, delay: "0.1s", tone: "#e5e7eb" },
  { id: 6, x: "14%", y: "88%", size: 10, delay: "0.26s", tone: "#3b74b8" },
  { id: 7, x: "60%", y: "94%", size: 12, delay: "0.18s", tone: "#39a89d" },
  { id: 8, x: "94%", y: "84%", size: 11, delay: "0.3s", tone: "#ffffff" },
];

/**
 * Transparent YosmailAI! & Yos! logos from exact user artwork cutouts:
 * - variant="nav": static transparent '/yos-mailai-logo.png'
 * - variant="company": static transparent company mark '/yos-company-logo.png'
 * - variant="hero": 20s cycle animating the 4 transparent cutouts ('Y' -> 'Yos!' -> opens gap -> 'mailAI' -> sparks)
 */
export function YosMailLogo({ variant = "hero" }: YosMailLogoProps) {
  const [cycle, setCycle] = useState(0);
  const [step, setStep] = useState<"y" | "yos" | "open" | "typing" | "sparks" | "hold">(
    variant === "hero" ? "y" : "hold"
  );

  useEffect(() => {
    if (variant !== "hero") return;

    let cancelled = false;
    const timers: number[] = [];

    setStep("y");
    timers.push(window.setTimeout(() => !cancelled && setStep("yos"), 650));
    timers.push(window.setTimeout(() => !cancelled && setStep("open"), 1500));
    timers.push(window.setTimeout(() => !cancelled && setStep("typing"), 2150));
    timers.push(window.setTimeout(() => !cancelled && setStep("sparks"), 3550));
    timers.push(window.setTimeout(() => !cancelled && setStep("hold"), 5000));
    timers.push(window.setTimeout(() => !cancelled && setCycle((c) => c + 1), 20000));

    return () => {
      cancelled = true;
      timers.forEach(clearTimeout);
    };
  }, [variant, cycle]);

  if (variant === "nav") {
    return (
      <img
        src="/yos-mailai-logo.png"
        alt="YosmailAI!"
        className="yos-logo-img-nav"
        draggable={false}
      />
    );
  }

  if (variant === "company") {
    return (
      <img
        src="/yos-company-logo.png"
        alt="Yos!"
        className="yos-logo-img-company"
        draggable={false}
      />
    );
  }

  const showOs = step !== "y";
  const showGap = step === "open" || step === "typing" || step === "sparks" || step === "hold";
  const showMailAI = step === "typing" || step === "sparks" || step === "hold";
  const showSparks = step === "sparks";

  return (
    <div
      key={cycle}
      className="yos-logo-stage"
      dir="ltr"
      aria-label="YosmailAI!"
      title="לחץ להפעלה מחדש של אנימציית הלוגו (חוזר אוטומטית כל 20 שניות)"
      onClick={() => setCycle((c) => c + 1)}
    >
      <div className="yos-slice-row">
        <img src="/logo-part-y.png" alt="" className="yos-slice-img yos-pop-in" draggable={false} />

        <div className={`yos-slice-slot ${showOs ? "is-visible" : ""}`}>
          <img
            src="/logo-part-os.png"
            alt=""
            className={`yos-slice-img yos-wipe ${showOs ? "is-revealed" : ""}`}
            draggable={false}
          />
        </div>

        <div className={`yos-slice-slot is-mid ${showGap ? "is-visible" : ""}`}>
          <img
            src="/logo-part-mailai.png"
            alt=""
            className={`yos-slice-img yos-wipe-slow ${showMailAI ? "is-revealed" : ""}`}
            draggable={false}
          />
        </div>

        <div className={`yos-slice-slot is-bang ${showOs ? "is-visible" : ""}`}>
          <img src="/logo-part-bang.png" alt="" className="yos-slice-img" draggable={false} />
        </div>

        {showSparks && (
          <div className="yos-sparks-layer" aria-hidden="true">
            {SPARKS.map((sp) => (
              <svg
                key={sp.id}
                viewBox="0 0 24 24"
                className="yos-spark anim-spark"
                style={{
                  left: sp.x,
                  top: sp.y,
                  width: sp.size,
                  height: sp.size,
                  color: sp.tone,
                  animationDelay: sp.delay,
                }}
              >
                <path
                  fill="currentColor"
                  d="M12 1L14.3 9.7L23 12L14.3 14.3L12 23L9.7 14.3L1 12L9.7 9.7L12 1Z"
                />
              </svg>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
