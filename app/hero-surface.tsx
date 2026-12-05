"use client";

import type { PointerEvent, ReactNode } from "react";

export function HeroSurface({ children }: { children: ReactNode }) {
  function followPointer(event: PointerEvent<HTMLElement>) {
    if (event.pointerType !== "mouse") return;

    const hero = event.currentTarget;
    const bounds = hero.getBoundingClientRect();
    hero.style.setProperty("--hero-pointer-x", `${event.clientX - bounds.left}px`);
    hero.style.setProperty("--hero-pointer-y", `${event.clientY - bounds.top}px`);
    hero.dataset.pointerActive = "true";
  }

  function clearPointer(event: PointerEvent<HTMLElement>) {
    delete event.currentTarget.dataset.pointerActive;
  }

  return (
    <section
      className="doc-hero"
      aria-labelledby="hero-title"
      onPointerEnter={followPointer}
      onPointerMove={followPointer}
      onPointerLeave={clearPointer}
      onPointerCancel={clearPointer}
    >
      <div className="doc-hero-wash" aria-hidden="true" />
      <div className="doc-hero-spotlight" aria-hidden="true" />
      {children}
    </section>
  );
}
