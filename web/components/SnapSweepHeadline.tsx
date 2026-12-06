import { useEffect, useState } from "react";

const PHRASES = [
  {
    source: "Your inbox. Powered by Gemini on your PC.",
    hebrew: "תיבת המייל שלך. עם מענה חכם של Gemini.",
  },
  {
    source: "Pick a 4-digit code or configure directly in app.",
    hebrew: "מגדירים קוד באתר או ישירות באשף ההתקנה.",
  },
  {
    source: "Encrypted with Windows DPAPI. Zero cloud secrets.",
    hebrew: "הסיסמאות נשמרות מוצפנות רק במחשב שלך.",
  },
];

export function SnapSweepHeadline() {
  const [index, setIndex] = useState(0);
  const [scanPct, setScanPct] = useState(18);

  useEffect(() => {
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reducedMotion) {
      setScanPct(100);
      return;
    }

    let rafId = 0;
    let start = performance.now();
    const cycleMs = 4600;

    const tick = (now: number) => {
      const elapsed = now - start;
      if (elapsed >= cycleMs) {
        start = now;
        setIndex((i) => (i + 1) % PHRASES.length);
        setScanPct(0);
      } else {
        const p = elapsed / cycleMs;
        let nextPct = 100;
        if (p < 0.58) {
          const t = p / 0.58;
          nextPct = 100 * (1 - Math.pow(1 - t, 2.2));
        } else if (p > 0.88) {
          nextPct = 100 * (1 - (p - 0.88) / 0.12);
        }
        setScanPct(nextPct);
      }
      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, []);

  const current = PHRASES[index];

  return (
    <div className="snap-sweep-wrap" aria-live="polite">
      <div className="snap-sweep-box" dir="ltr">
        <span className="snap-sweep-source" style={{ clipPath: `inset(0 0 0 ${scanPct}%)` }}>
          {current.source}
        </span>
        <span
          className="snap-sweep-hebrew"
          dir="rtl"
          style={{ clipPath: `inset(0 ${100 - scanPct}% 0 0)` }}
        >
          {current.hebrew}
        </span>
        <span className="snap-sweep-bar" style={{ left: `${scanPct}%` }} aria-hidden="true" />
      </div>
    </div>
  );
}
