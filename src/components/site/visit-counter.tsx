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
 * Sharp 0px geometry (no border-radius, no box-shadow, no live pulse circle),
 * corner registration brackets, vertical hairline divider & GPU-smooth count-up.
 */
export function VisitCounter({
  className = "",
  active = true,
}: {
  className?: string;
  active?: boolean;
}) {
  const [total, setTotal] = useState<number | null>(() => readInitialTotal());
  const [shown, setShown] = useState<number>(() => readInitialTotal() ?? 0);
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
    if (total === null || !active) return;
    if (frame.current) cancelAnimationFrame(frame.current);
    const duration = 900;
    let start: number | null = null;
    const step = (t: number) => {
      if (start === null) start = t;
      const raw = Math.min((t - start) / duration, 1);
      const progress = 1 - (1 - raw) ** 3;
      setShown(Math.floor(progress * total));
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
      initial={{ opacity: 0, y: 12 }}
      animate={active ? { opacity: 1, y: 0 } : { opacity: 0, y: 12 }}
      transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1], delay: 0.06 }}
      className={`group relative inline-flex w-fit items-stretch border border-ink/25 bg-paper/95 transition-colors duration-200 hover:border-[var(--chrome-2)] ${className}`}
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

      {/* Right segment: Tabular count strip */}
      <span className="inline-flex items-center bg-ink/[0.04] px-3 py-1.5 font-mono text-[0.8rem] font-bold tracking-tight tabular-nums text-ink">
        {shown.toLocaleString()}
      </span>
    </motion.span>
  );
}
