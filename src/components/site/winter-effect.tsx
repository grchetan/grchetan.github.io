import { useEffect, useRef, useState } from "react";
import { Snowflake } from "lucide-react";
import { cn } from "@/lib/utils";

const STORAGE_KEY = "winter_snow_enabled_v1";

type Flake = {
  x: number;
  y: number;
  r: number;
  speedY: number;
  driftAmp: number;
  driftSpeed: number;
  phase: number;
  opacity: number;
  rot: number;
  rotSpeed: number;
  crystal: boolean;
  tint: boolean;
};

function drawCrystal(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  r: number,
  rot: number,
  color: string,
  alpha: number,
) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rot);
  ctx.strokeStyle = color;
  ctx.globalAlpha = alpha;
  ctx.lineWidth = Math.max(0.8, r * 0.22);
  ctx.lineCap = "round";

  for (let i = 0; i < 3; i++) {
    ctx.rotate(Math.PI / 3);
    ctx.beginPath();
    ctx.moveTo(-r, 0);
    ctx.lineTo(r, 0);
    ctx.stroke();

    // tiny side branches on larger flakes
    const b = r * 0.45;
    const pos = r * 0.58;
    ctx.beginPath();
    ctx.moveTo(pos, 0);
    ctx.lineTo(pos + b * 0.5, -b * 0.55);
    ctx.moveTo(pos, 0);
    ctx.lineTo(pos + b * 0.5, b * 0.55);
    ctx.moveTo(-pos, 0);
    ctx.lineTo(-pos - b * 0.5, -b * 0.55);
    ctx.moveTo(-pos, 0);
    ctx.lineTo(-pos - b * 0.5, b * 0.55);
    ctx.stroke();
  }
  ctx.restore();
}

/**
 * Lightweight December Winter / Frost overlay for the portfolio:
 * - Single GPU-friendly <canvas> (32 flakes mobile / 68 desktop)
 * - Auto theme-aware: glowing ice-white in dark mode, soft glacier blue-silver in light mode
 * - Auto-pauses when tab is hidden; crisp toggle pill to turn snow on/off anytime
 */
export function WinterEffect() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [enabled, setEnabled] = useState(true);

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(STORAGE_KEY);
      if (saved === "0") setEnabled(false);
    } catch {
      // ignore
    }
  }, []);

  const toggleSnow = () => {
    setEnabled((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem(STORAGE_KEY, next ? "1" : "0");
      } catch {
        // ignore
      }
      return next;
    });
  };

  useEffect(() => {
    if (!enabled) return undefined;
    const canvas = canvasRef.current;
    if (!canvas) return undefined;
    const ctx = canvas.getContext("2d");
    if (!ctx) return undefined;

    let raf = 0;
    let width = window.innerWidth;
    let height = window.innerHeight;
    let dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    let lastTs = performance.now();
    let hidden = document.hidden;

    const isMobile = width < 768;
    const count = isMobile ? 32 : 68;

    const makeFlake = (randomY = true): Flake => {
      const near = Math.random() < 0.22;
      const crystal = near && Math.random() < 0.65;
      return {
        x: Math.random() * width,
        y: randomY ? Math.random() * height : -16 - Math.random() * 40,
        r: crystal ? 3.8 + Math.random() * 2.8 : near ? 2.4 + Math.random() * 1.6 : 1.1 + Math.random() * 1.8,
        speedY: near ? 38 + Math.random() * 28 : 18 + Math.random() * 22,
        driftAmp: 12 + Math.random() * 24,
        driftSpeed: 0.4 + Math.random() * 0.7,
        phase: Math.random() * Math.PI * 2,
        opacity: near ? 0.5 + Math.random() * 0.35 : 0.28 + Math.random() * 0.32,
        rot: Math.random() * Math.PI * 2,
        rotSpeed: (Math.random() - 0.5) * 0.9,
        crystal,
        tint: Math.random() < 0.42,
      };
    };

    const flakes: Flake[] = Array.from({ length: count }, () => makeFlake(true));

    const resize = () => {
      width = window.innerWidth;
      height = window.innerHeight;
      dpr = Math.min(window.devicePixelRatio || 1, width < 768 ? 1 : 1.5);
      canvas.width = Math.max(1, Math.round(width * dpr));
      canvas.height = Math.max(1, Math.round(height * dpr));
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    resize();

    const frame = (now: number) => {
      if (hidden) {
        raf = 0;
        return;
      }
      const dt = Math.min(Math.max((now - lastTs) / 1000, 0.001), 0.05);
      lastTs = now;
      const t = now * 0.001;
      const dark = document.documentElement.classList.contains("dark");

      ctx.clearRect(0, 0, width, height);

      for (let i = 0; i < flakes.length; i++) {
        const f = flakes[i];
        if (!f) continue;
        f.y += f.speedY * dt;
        const swayX = f.x + Math.sin(t * f.driftSpeed + f.phase) * f.driftAmp;
        f.rot += f.rotSpeed * dt;

        if (f.y > height + 18) {
          flakes[i] = makeFlake(false);
          continue;
        }

        const color = dark
          ? f.tint
            ? "#bae6fd"
            : "#f0f9ff"
          : f.tint
            ? "#38bdf8"
            : "#64748b";
        const alpha = dark ? f.opacity : f.opacity * 0.58;

        if (f.crystal) {
          drawCrystal(ctx, swayX, f.y, f.r, f.rot, color, alpha);
        } else {
          ctx.beginPath();
          ctx.fillStyle = color;
          ctx.globalAlpha = alpha;
          ctx.arc(swayX, f.y, f.r, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      ctx.globalAlpha = 1;
      raf = requestAnimationFrame(frame);
    };

    const onVisibility = () => {
      hidden = document.hidden;
      if (!hidden && !raf) {
        lastTs = performance.now();
        raf = requestAnimationFrame(frame);
      }
    };

    window.addEventListener("resize", resize, { passive: true });
    document.addEventListener("visibilitychange", onVisibility);
    raf = requestAnimationFrame(frame);

    return () => {
      if (raf) cancelAnimationFrame(raf);
      window.removeEventListener("resize", resize);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [enabled]);

  return (
    <>
      {enabled ? (
        <>
          {/* Delicate top glacial frost mist */}
          <div
            aria-hidden="true"
            className="pointer-events-none fixed inset-x-0 top-0 z-[44] h-20 bg-gradient-to-b from-sky-300/22 via-sky-200/8 to-transparent dark:from-sky-300/14 dark:via-cyan-400/5"
          />
          <canvas
            ref={canvasRef}
            aria-hidden="true"
            className="pointer-events-none fixed inset-0 z-[45] h-full w-full"
          />
        </>
      ) : null}

      {/* Compact Snow Toggle Pill (tucked cleanly above scroll-to-top button) */}
      <button
        type="button"
        onClick={toggleSnow}
        aria-label={enabled ? "Turn off winter snow" : "Turn on winter snow"}
        title={enabled ? "Winter mode ON (click to pause)" : "Winter mode OFF (click to enable)"}
        className={cn(
          "fixed bottom-20 right-4 z-[60] grid size-10 cursor-pointer place-items-center rounded-full border transition-all duration-200 sm:bottom-22 sm:right-6",
          enabled
            ? "border-sky-400/50 bg-white/90 text-sky-600 shadow-[0_8px_22px_-8px_rgba(56,189,248,0.45)] hover:scale-105 dark:border-sky-300/40 dark:bg-[#0f172a]/90 dark:text-sky-300"
            : "border-ink/15 bg-white/80 text-ink-soft shadow-sm hover:text-ink dark:border-white/15 dark:bg-[#12121e]/85",
        )}
      >
        <Snowflake
          className={cn("size-4 transition-transform duration-500", enabled && "animate-[spin_10s_linear_infinite]")}
          strokeWidth={1.8}
        />
      </button>
    </>
  );
}
