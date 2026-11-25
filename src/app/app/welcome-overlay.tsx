"use client";

import { useEffect, useRef, useState } from "react";
import { markWelcomeSeen } from "./onboarding-actions";

/**
 * One-time animated welcome shown on a principal's very first login. Fades in a
 * warm greeting, then dismisses itself (auto after a few seconds, or on click)
 * to reveal the "Počnite ovdje" checklist underneath. Marks itself seen on mount
 * so it never plays twice. Purely decorative — if JS is off, the checklist is
 * already rendered behind it.
 */
export function WelcomeOverlay({
  name,
  schoolName,
}: {
  name: string | null;
  schoolName: string | null;
}) {
  const [visible, setVisible] = useState(true);
  const [leaving, setLeaving] = useState(false);
  const marked = useRef(false);

  // Record that the welcome has played (once), so the next login skips it.
  useEffect(() => {
    if (marked.current) return;
    marked.current = true;
    void markWelcomeSeen();
  }, []);

  // Auto-dismiss after the sequence finishes.
  useEffect(() => {
    const t = setTimeout(() => dismiss(), 4600);
    return () => clearTimeout(t);
  }, []);

  function dismiss() {
    setLeaving(true);
    setTimeout(() => setVisible(false), 450);
  }

  if (!visible) return null;

  const greeting = name ? `Dobrodošli, ${name}!` : "Dobrodošli!";

  return (
    <div
      className={`wc-overlay ${leaving ? "wc-leaving" : ""}`}
      role="dialog"
      aria-label="Dobrodošlica"
      onClick={dismiss}
    >
      <style>{`
        .wc-overlay {
          position: fixed; inset: 0; z-index: 70;
          display: flex; flex-direction: column;
          align-items: center; justify-content: center;
          gap: 0.35rem; padding: 2rem;
          text-align: center; cursor: pointer;
          background:
            radial-gradient(120% 120% at 50% 0%, var(--accent-weak) 0%, transparent 55%),
            linear-gradient(180deg, var(--surface) 0%, var(--bg) 100%);
          animation: wc-in 0.45s ease both;
        }
        .wc-overlay.wc-leaving { animation: wc-out 0.45s ease both; }
        .wc-eyebrow {
          font-size: 0.72rem; font-weight: 600; letter-spacing: 0.18em;
          text-transform: uppercase; color: var(--gold);
          opacity: 0; animation: wc-rise 0.6s ease 0.25s both;
        }
        .wc-name {
          font-family: var(--font-serif, Georgia, serif);
          font-size: clamp(1.9rem, 6vw, 3.1rem); font-weight: 600;
          line-height: 1.1; letter-spacing: -0.01em; color: var(--ink);
          text-wrap: balance; max-width: 18ch;
          opacity: 0; animation: wc-rise 0.7s ease 0.45s both;
        }
        .wc-rule {
          height: 2px; width: 0; margin: 0.65rem 0 0.2rem;
          background: var(--gold); border-radius: 2px;
          animation: wc-grow 0.6s ease 0.95s both;
        }
        .wc-school {
          font-size: 0.95rem; color: var(--muted); max-width: 32ch;
          opacity: 0; animation: wc-rise 0.7s ease 1.1s both;
        }
        .wc-sub {
          margin-top: 0.75rem; font-size: 0.9rem; color: var(--faint);
          opacity: 0; animation: wc-rise 0.7s ease 1.5s both;
        }
        .wc-cta {
          margin-top: 1.5rem; border-radius: 0.6rem;
          background: var(--accent); color: var(--accent-ink);
          padding: 0.6rem 1.4rem; font-size: 0.9rem; font-weight: 600;
          border: none; cursor: pointer;
          opacity: 0; animation: wc-rise 0.7s ease 1.9s both;
        }
        @keyframes wc-in { from { opacity: 0; } to { opacity: 1; } }
        @keyframes wc-out { from { opacity: 1; } to { opacity: 0; } }
        @keyframes wc-rise {
          from { opacity: 0; transform: translateY(0.6rem); }
          to { opacity: 1; transform: translateY(0); }
        }
        @keyframes wc-grow { from { width: 0; } to { width: 3.5rem; } }
        @media (prefers-reduced-motion: reduce) {
          .wc-overlay, .wc-overlay * { animation-duration: 0.01s !important; }
        }
      `}</style>

      <span className="wc-eyebrow">e‑Ravnatelj</span>
      <h1 className="wc-name">{greeting}</h1>
      <div className="wc-rule" />
      {schoolName ? <p className="wc-school">{schoolName}</p> : null}
      <p className="wc-sub">Pripremili smo vam nekoliko koraka za početak.</p>
      <button type="button" className="wc-cta" onClick={dismiss}>
        Započnimo →
      </button>
    </div>
  );
}
