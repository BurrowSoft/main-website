"use client";

import { useEffect, useRef } from "react";
import s from "./dashboard.module.css";

// One floating tooltip for every chart: shows the data-tip of the mark under the pointer.
export function Tip() {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const move = (ev: PointerEvent) => {
      const t = (ev.target as Element | null)?.closest?.("[data-tip]");
      if (!t) {
        el.style.opacity = "0";
        return;
      }
      el.textContent = t.getAttribute("data-tip");
      el.style.left = `${Math.min(ev.clientX + 12, window.innerWidth - el.offsetWidth - 8)}px`;
      el.style.top = `${ev.clientY - 30}px`;
      el.style.opacity = "1";
    };
    document.addEventListener("pointermove", move);
    return () => document.removeEventListener("pointermove", move);
  }, []);
  return <div ref={ref} className={s.tip} role="status" aria-live="polite" />;
}
