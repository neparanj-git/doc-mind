"use client";

import { useEffect, useState } from "react";

const SEEN_KEY = "docmind:theatre-intro";
const INTRO_DURATION_MS = 1550;

export function LandingIntro() {
  const [visible, setVisible] = useState(true);

  useEffect(() => {
    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    if (motion.matches) {
      setVisible(false);
      return;
    }

    try {
      if (sessionStorage.getItem(SEEN_KEY) === "seen") {
        setVisible(false);
        return;
      }
    } catch {
      // The reveal works without browser storage.
    }

    function dismiss() {
      setVisible(false);
      try {
        sessionStorage.setItem(SEEN_KEY, "seen");
      } catch {
        // The reveal works without browser storage.
      }
    }

    const timer = window.setTimeout(dismiss, INTRO_DURATION_MS);
    const controls = new AbortController();

    window.addEventListener("pointerdown", dismiss, { signal: controls.signal, once: true });
    window.addEventListener("keydown", dismiss, { signal: controls.signal, once: true });
    motion.addEventListener("change", dismiss, { signal: controls.signal });

    return () => {
      window.clearTimeout(timer);
      controls.abort();
    };
  }, []);

  if (!visible) return null;

  return (
    <div className="doc-intro" aria-hidden="true">
      <div className="doc-intro-curtain doc-intro-curtain-top" />
      <div className="doc-intro-curtain doc-intro-curtain-bottom" />
      <div className="doc-intro-center">
        <div className="doc-intro-word">
          {Array.from("DocMind", (letter, index) => (
            <span key={letter} style={{ animationDelay: `${120 + index * 72}ms` }}>{letter}</span>
          ))}
        </div>
        <div className="doc-intro-rule" />
      </div>
    </div>
  );
}
