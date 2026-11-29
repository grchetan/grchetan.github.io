import { motion } from "motion/react";
import { Eye } from "lucide-react";
import { useEffect, useRef, useState } from "react";

import { fetchSheetStats } from "@/lib/site-analytics";

const CACHE_KEY = "portfolio-views-total";
let cachedTotal: number | null = null;

function readInitialTotal(): number | null {
  if (cachedTotal !== null) return cachedTotal;
  if (typeof window === "undefined") return null;
  try {
    const raw = window.sessionStorage.getItem(CACHE_KEY);
    if (raw) {
      const n = Number(raw);
      if (Number.isFinite(n) && n > 0) {
        cachedTotal = n;
        return n;
      }
    }
  } catch {
    // ignore storage failures
  }
  return null;
}

/**
 * Architectural Stamp "Portfolio views" Counter
 * Updates digits directly via ref DOM node so count-up runs with ZERO React re-renders.
 */
export function VisitCounter({
  className = "",
  active = true,
}: {
  className?: string;
  active?: boolean;
}) {
  const [total, setTotal] = useState<number | null>(() => readInitialTotal());
  const numRef = useRef<HTMLSpanElement>(null);
  const frame = useRef<number>(0);

  useEffect(() => {
    let alive = true;
    fetchSheetStats()
      .then((s) => {
        if (!alive) return;
        cachedTotal = s.total;
        try {
          window.sessionStorage.setItem(CACHE_KEY, String(s.total));
        } catch {
          // ignore
        }
        setTotal(s.total);
      })
      .catch(() => {});
    return () => {
      alive = false;
      if (frame.current) cancelAnimationFrame(frame.current);
    };
  }, []);

  useEffect(() => {
    if (total === null || !active || !numRef.current) return;
    if (frame.current) cancelAnimationFrame(frame.current);
    const el = numRef.current;
    const duration = 850;
    let start: number | null = null;
    const step = (t: number) => {
      if (start === null) start = t;
      const raw = Math.min((t - start) / duration, 1);
      const progress = 1 - (1 - raw) ** 3;
      el.textContent = Math.floor(progress * total).toLocaleString();
      if (raw < 1) frame.current = requestAnimationFrame(step);
    };
    frame.current = requestAnimationFrame(step);
    return () => {
      if (frame.current) cancelAnimationFrame(frame.current);
    };
  }, [total, active]);

  if (total === null) {
    return null;
  }

  return (
    <motion.span
      initial={{ opacity: 0, y: 10 }}
      animate={active ? { opacity: 1, y: 0 } : { opacity: 0, y: 10 }}
      transition={{ duration: 0.4, ease: [0.22, 1, 0.36, 1], delay: 0.05 }}
      className={`group relative inline-flex w-fit items-stretch border border-ink/25 bg-paper transition-colors duration-200 hover:border-[var(--chrome-2)] ${className}`}
    >
      {/* Sharp architectural corner registration brackets */}
      <span
        aria-hidden
        className="pointer-events-none absolute -left-[1px] -top-[1px] size-1.5 border-l-2 border-t-2 border-[var(--chrome-2)]"
      />
      <span
        aria-hidden
        className="pointer-events-none absolute -bottom-[1px] -right-[1px] size-1.5 border-b-2 border-r-2 border-[var(--chrome-2)]"
      />

      {/* Left segment: Icon + Label */}
      <span className="inline-flex items-center gap-2 border-r border-ink/15 px-3 py-1.5">
        <Eye className="size-3.5 text-[var(--chrome-2)]" strokeWidth={1.7} />
        <span className="label !tracking-[0.2em] text-ink-soft">
          Portfolio views
        </span>
      </span>

      {/* Right segment: Tabular count strip updated in-place */}
      <span
        ref={numRef}
        className="inline-flex items-center bg-ink/[0.04] px-3 py-1.5 font-mono text-[0.8rem] font-bold tracking-tight tabular-nums text-ink"
      >
        {total.toLocaleString()}
      </span>
    </motion.span>
  );
}
