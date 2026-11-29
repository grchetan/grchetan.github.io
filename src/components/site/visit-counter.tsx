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

/** Live "Portfolio views" counter with scroll-reveal pop & count-up animation */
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
    const duration = 950;
    let start: number | null = null;
    const step = (t: number) => {
      if (start === null) start = t;
      const raw = Math.min((t - start) / duration, 1);
      // Cubic ease-out so final numbers lock crisply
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
      initial={{ opacity: 0, y: 14, scale: 0.9, filter: "blur(6px)" }}
      animate={
        active
          ? { opacity: 1, y: 0, scale: 1, filter: "blur(0px)" }
          : { opacity: 0, y: 14, scale: 0.9, filter: "blur(6px)" }
      }
      transition={{ type: "spring", stiffness: 280, damping: 22, delay: 0.08 }}
      className={`group relative inline-flex w-fit items-center gap-2.5 overflow-hidden rounded-full border border-[var(--chrome-2)]/30 bg-paper/85 px-4 py-2 shadow-[0_6px_24px_-8px_color-mix(in_oklab,var(--chrome-2)_45%,transparent)] backdrop-blur-md ${className}`}
    >
      <span className="relative flex size-2">
        <span className="absolute inline-flex size-full animate-ping rounded-full bg-[var(--chrome-2)] opacity-75" />
        <span className="relative inline-flex size-2 rounded-full bg-[var(--chrome-2)]" />
      </span>
      <Eye className="size-3.5 text-[var(--chrome-2)]" strokeWidth={1.8} />
      <span className="label !tracking-[0.18em] text-ink-soft">
        Portfolio views
      </span>
      <span className="font-mono text-[0.82rem] font-bold tabular-nums text-ink">
        {shown.toLocaleString()}
      </span>
    </motion.span>
  );
}
