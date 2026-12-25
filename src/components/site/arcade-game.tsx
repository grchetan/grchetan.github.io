import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { Bug, Play, RotateCcw, Snowflake, Sparkles, Zap } from "lucide-react";
import { useMotionPreference } from "@/hooks/use-motion-preference";
import { cn } from "@/lib/utils";

const GRID = 16; // 4 x 4
const ROUND_SECONDS = 45;
const ROUND_MS = ROUND_SECONDS * 1000;

/**
 * Fixed 79 signals per 45s run guarantees identical maximum scoring potential
 * across every device and refresh rate:
 *   hits 1..11 (combo 1..11): 25 * (1+2+...+11) = 1,650 pts
 *   hits 12..79 (68 hits @ x12): 68 * 300       = 20,400 pts
 *   100% Accuracy Max Score                    = 22,050 pts
 */
const TOTAL_SIGNALS = 79;
const TOTAL_BUGS = 24;

function buildSpawnSchedule(count: number, startMs: number, endMs: number): number[] {
  if (count <= 1) return [startMs];
  const weights: number[] = [];
  let sum = 0;
  for (let i = 0; i < count - 1; i++) {
    const u = i / Math.max(1, count - 2);
    // Gentle ramp: slower at start (~1.24x gap), faster near end (~0.76x gap)
    const w = 1.24 - 0.48 * u;
    weights.push(w);
    sum += w;
  }
  const span = endMs - startMs;
  const times = [startMs];
  let acc = 0;
  for (const w of weights) {
    acc += (w / sum) * span;
    times.push(Math.round(startMs + acc));
  }
  return times;
}

const SIGNAL_SCHEDULE_MS = buildSpawnSchedule(TOTAL_SIGNALS, 180, 42900);
const BUG_SCHEDULE_MS = buildSpawnSchedule(TOTAL_BUGS, 1150, 42400);

type Cell = {
  id: number;
  index: number;
  kind: "signal" | "bug";
  bornAt: number;
  life: number;
};

export type RunResult = { score: number; accuracy: number; combo: number };

type Phase = "idle" | "playing" | "done";

const SHARD_ANGLES = [0, 60, 120, 180, 240, 300] as const;
const ARENA_SNOW = [
  { left: "6%", delay: "0s", dur: "6.5s", size: 3 },
  { left: "16%", delay: "1.4s", dur: "8s", size: 2 },
  { left: "27%", delay: "0.8s", dur: "7.2s", size: 3.5 },
  { left: "39%", delay: "2.3s", dur: "6.8s", size: 2.5 },
  { left: "52%", delay: "0.4s", dur: "8.4s", size: 3 },
  { left: "64%", delay: "1.9s", dur: "7.1s", size: 2 },
  { left: "75%", delay: "1.1s", dur: "6.2s", size: 3.5 },
  { left: "86%", delay: "2.7s", dur: "7.8s", size: 2.5 },
  { left: "93%", delay: "0.6s", dur: "6.9s", size: 2 },
] as const;

/**
 * "Signal Rush — Frost Edition"
 * Tap the glowing ice crystals, avoid the red bugs.
 * Combo multiplier grows on every clean hit and resets on a miss or bug tap.
 * Every 45s round spawns a deterministic 79 signals so any 100% accuracy run
 * reliably achieves the exact 22,050 max score regardless of RNG or FPS.
 */
export function SignalRush({
  onFinish,
  disabled,
  onDisabledClick,
}: {
  onFinish: (result: RunResult) => void;
  disabled?: boolean;
  onDisabledClick?: () => void;
}) {
  const { reduced } = useMotionPreference();
  const [phase, setPhase] = useState<Phase>("idle");
  const [left, setLeft] = useState(ROUND_SECONDS);
  const [cells, setCells] = useState<Cell[]>([]);
  const [score, setScore] = useState(0);
  const [combo, setCombo] = useState(1);
  const [bestCombo, setBestCombo] = useState(1);
  const [hits, setHits] = useState(0);
  const [attempts, setAttempts] = useState(0);
  const [flash, setFlash] = useState<{ id: number; index: number; value: string; good: boolean } | null>(null);

  const seqRef = useRef(0);
  const phaseRef = useRef<Phase>("idle");
  phaseRef.current = phase;

  // Authoritative refs eliminate stale closures, StrictMode double-writes, and frame races
  const cellsRef = useRef<Cell[]>([]);
  const scoreRef = useRef(0);
  const comboRef = useRef(1);
  const bestComboRef = useRef(1);
  const hitsRef = useRef(0);
  const missedRef = useRef(0);
  const bugTapsRef = useRef(0);
  const reportedRef = useRef(false);

  const syncHudStats = useCallback(() => {
    setScore(scoreRef.current);
    setCombo(comboRef.current);
    setBestCombo(bestComboRef.current);
    setHits(hitsRef.current);
    setAttempts(hitsRef.current + missedRef.current + bugTapsRef.current);
  }, []);

  const reset = useCallback(() => {
    seqRef.current = 0;
    cellsRef.current = [];
    scoreRef.current = 0;
    comboRef.current = 1;
    bestComboRef.current = 1;
    hitsRef.current = 0;
    missedRef.current = 0;
    bugTapsRef.current = 0;
    reportedRef.current = false;
    setCells([]);
    setScore(0);
    setCombo(1);
    setBestCombo(1);
    setHits(0);
    setAttempts(0);
    setLeft(ROUND_SECONDS);
    setFlash(null);
  }, []);

  const start = useCallback(() => {
    reset();
    setPhase("playing");
  }, [reset]);

  /* Single monotonic loop: deterministic signal + bug schedule and countdown */
  useEffect(() => {
    if (phase !== "playing") return;

    const roundStart = performance.now();
    let raf = 0;
    let signalIdx = 0;
    let bugIdx = 0;
    let lastSec = ROUND_SECONDS;

    const pickFreeTile = (current: Cell[], preferFreeFromBugs: boolean): number | null => {
      const taken = new Set(current.map((c) => c.index));
      const free = Array.from({ length: GRID }, (_, i) => i).filter((i) => !taken.has(i));
      if (free.length > 0) {
        return free[Math.floor(Math.random() * free.length)]!;
      }
      if (preferFreeFromBugs) {
        const bugCell = current.find((c) => c.kind === "bug");
        if (bugCell) return bugCell.index;
      }
      return null;
    };

    const loop = (now: number) => {
      if (phaseRef.current !== "playing") return;

      const elapsed = now - roundStart;
      const nextSec = Math.max(0, Math.ceil((ROUND_MS - elapsed) / 1000));
      if (nextSec !== lastSec) {
        lastSec = nextSec;
        setLeft(nextSec);
      }

      const progress = Math.min(1, Math.max(0, elapsed / ROUND_MS));
      const current = cellsRef.current;
      let boardChanged = false;
      let statsChanged = false;

      // 1. Expire finished cells
      const next: Cell[] = [];
      let missedNow = 0;
      for (const c of current) {
        if (now - c.bornAt < c.life) {
          next.push(c);
        } else {
          boardChanged = true;
          if (c.kind === "signal") missedNow += 1;
        }
      }
      if (missedNow > 0) {
        missedRef.current += missedNow;
        comboRef.current = 1;
        statsChanged = true;
      }

      // 2. Always spawn all scheduled signals so every run has identical 79-signal capacity
      while (signalIdx < SIGNAL_SCHEDULE_MS.length && elapsed >= SIGNAL_SCHEDULE_MS[signalIdx]!) {
        signalIdx += 1;
        const tileIdx = pickFreeTile(next, true);
        if (tileIdx === null) continue;
        // Evict bug if reusing its tile
        const filteredIdx = next.findIndex((c) => c.index === tileIdx);
        if (filteredIdx !== -1) next.splice(filteredIdx, 1);
        seqRef.current += 1;
        next.push({
          id: seqRef.current,
          index: tileIdx,
          kind: "signal",
          bornAt: now,
          life: Math.round(1650 - progress * 500), // 1650ms -> 1150ms
        });
        boardChanged = true;
      }

      // 3. Spawn scheduled bug distractors without crowding active signals
      while (bugIdx < BUG_SCHEDULE_MS.length && elapsed >= BUG_SCHEDULE_MS[bugIdx]!) {
        bugIdx += 1;
        if (next.length >= 7) continue;
        const tileIdx = pickFreeTile(next, false);
        if (tileIdx === null) continue;
        seqRef.current += 1;
        next.push({
          id: seqRef.current,
          index: tileIdx,
          kind: "bug",
          bornAt: now,
          life: 1100,
        });
        boardChanged = true;
      }

      // 4. Finalize any lingering un-tapped signals when time runs out
      if (elapsed >= ROUND_MS) {
        const lingeringSignals = next.filter((c) => c.kind === "signal").length;
        if (lingeringSignals > 0) {
          missedRef.current += lingeringSignals;
          statsChanged = true;
        }
        cellsRef.current = [];
        setCells([]);
        if (statsChanged) syncHudStats();

        phaseRef.current = "done";
        setPhase("done");
        setLeft(0);
        if (!reportedRef.current) {
          reportedRef.current = true;
          const totalAttempts = hitsRef.current + missedRef.current + bugTapsRef.current;
          const finalAccuracy = totalAttempts > 0 ? (hitsRef.current / totalAttempts) * 100 : 0;
          syncHudStats();
          onFinish({
            score: scoreRef.current,
            accuracy: finalAccuracy,
            combo: bestComboRef.current,
          });
        }
        return;
      }

      if (boardChanged) {
        cellsRef.current = next;
        setCells(next);
      }
      if (statsChanged) syncHudStats();

      raf = requestAnimationFrame(loop);
    };

    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [phase, onFinish, syncHudStats]);

  const tap = (cell: Cell) => {
    if (phaseRef.current !== "playing") return;
    const nextCells = cellsRef.current.filter((c) => c.id !== cell.id);
    // Ignore duplicate pointer/click fires if this cell was already resolved on the current frame
    if (nextCells.length === cellsRef.current.length) return;
    cellsRef.current = nextCells;
    setCells(nextCells);

    if (cell.kind === "bug") {
      bugTapsRef.current += 1;
      comboRef.current = 1;
      scoreRef.current = Math.max(0, scoreRef.current - 40);
      syncHudStats();
      setFlash({ id: cell.id, index: cell.index, value: "-40", good: false });
      return;
    }

    const gained = 25 * comboRef.current;
    hitsRef.current += 1;
    scoreRef.current += gained;
    comboRef.current = Math.min(comboRef.current + 1, 12);
    bestComboRef.current = Math.max(bestComboRef.current, comboRef.current);
    syncHudStats();
    setFlash({ id: cell.id, index: cell.index, value: `+${gained}`, good: true });
  };

  useEffect(() => {
    if (!flash) return;
    const t = window.setTimeout(() => setFlash(null), 480);
    return () => window.clearTimeout(t);
  }, [flash]);

  const accuracy = attempts > 0 ? Math.round((hits / attempts) * 100) : 0;
  const tiles = useMemo(() => Array.from({ length: GRID }, (_, i) => i), []);
  const frostHot = combo >= 6;
  const frozenStreak = combo >= 10;

  return (
    <div
      className={cn(
        "relative mx-auto w-full max-w-[34rem] select-none overflow-hidden rounded-[1.75rem] border p-3.5 backdrop-blur-xl transition-all duration-300 sm:p-5",
        "bg-gradient-to-b from-sky-50/90 via-white/80 to-indigo-50/75 border-sky-300/45 shadow-[0_18px_48px_-20px_rgba(14,165,233,0.28)]",
        "dark:from-[#0b1628]/95 dark:via-[#0f172a]/92 dark:to-[#0d1224]/95 dark:border-sky-400/25 dark:shadow-[0_22px_60px_-20px_rgba(14,165,233,0.35)]",
        frostHot &&
          "border-cyan-400/80 shadow-[0_0_38px_-6px_rgba(34,211,238,0.45)] dark:border-cyan-300/70 dark:shadow-[0_0_42px_-6px_rgba(56,189,248,0.5)]",
      )}
    >
      {/* Top icy crystal hairline sheen */}
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-[3px] bg-gradient-to-r from-sky-300 via-white to-cyan-400 opacity-85"
      />

      {/* Subtle ambient drifting snow inside the arena (pure GPU CSS transform, zero game-loop overhead) */}
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
        {ARENA_SNOW.map((f, idx) => (
          <span
            key={idx}
            className="absolute -top-3 rounded-full bg-sky-400/50 dark:bg-sky-100/60"
            style={{
              left: f.left,
              width: f.size,
              height: f.size,
              animation: `arenaSnowFall ${f.dur} linear ${f.delay} infinite`,
            }}
          />
        ))}
      </div>

      {/* Winter Season Header Strip */}
      <div className="relative z-10 mb-3 flex items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 rounded-full border border-sky-400/35 bg-sky-400/12 px-2.5 py-0.5 font-mono text-[0.6rem] font-semibold uppercase tracking-[0.18em] text-sky-700 dark:border-sky-300/30 dark:bg-sky-400/15 dark:text-sky-200">
          <Snowflake className="size-3 animate-[spin_9s_linear_infinite]" />
          Frost Edition · Dec 2026
        </span>
        {frozenStreak ? (
          <span className="inline-flex items-center gap-1 rounded-full bg-gradient-to-r from-cyan-500 to-sky-500 px-2.5 py-0.5 font-mono text-[0.58rem] font-bold uppercase tracking-wider text-white shadow-[0_0_16px_rgba(34,211,238,0.5)] animate-pulse">
            ❄ Frozen Streak
          </span>
        ) : null}
      </div>

      {/* hud — compact single row on mobile & desktop so full 4x4 board always fits in viewport */}
      <div className="relative z-10 mb-3 grid grid-cols-4 gap-1.5 sm:gap-2">
        {[
          { label: "Score", value: score.toLocaleString(), icon: Sparkles },
          { label: "Combo", value: `x${combo}`, icon: Zap },
          { label: "Acc", value: `${accuracy}%`, icon: null },
          { label: "Time", value: `${left}s`, icon: null },
        ].map((s) => (
          <div
            key={s.label}
            className={cn(
              "rounded-xl border px-2 py-1.5 text-center backdrop-blur-sm transition-colors sm:rounded-2xl sm:px-3 sm:py-2 sm:text-left",
              s.label === "Combo" && frostHot
                ? "border-cyan-400/55 bg-cyan-400/12 dark:border-cyan-300/45 dark:bg-cyan-400/15"
                : "border-sky-300/35 bg-white/75 dark:border-sky-200/12 dark:bg-white/[0.04]",
            )}
          >
            <p className="font-mono text-[0.54rem] uppercase tracking-[0.14em] text-ink-soft sm:text-[0.6rem] sm:tracking-[0.18em]">
              {s.label}
            </p>
            <p className="truncate font-display text-[1rem] leading-tight text-ink sm:text-xl">
              {s.value}
            </p>
          </div>
        ))}
      </div>

      {/* board — auto-scales cleanly to both width and viewport height (fits 100% on laptop & phone) */}
      <div
        className="relative z-10 mx-auto w-full"
        style={{ maxWidth: "min(100%, 420px, max(240px, calc(100dvh - 18.5rem)))" }}
      >
        <div className="grid grid-cols-4 gap-2 sm:gap-2.5">
          {tiles.map((i) => {
            const cell = cells.find((c) => c.index === i);
            const hit = flash?.index === i ? flash : null;
            return (
              <button
                key={i}
                type="button"
                disabled={phase !== "playing" || !cell}
                onPointerDown={(e) => {
                  if (cell && phase === "playing") {
                    e.preventDefault();
                    tap(cell);
                  }
                }}
                onClick={(e) => {
                  if (cell && phase === "playing" && e.detail === 0) {
                    tap(cell);
                  }
                }}
                aria-label={cell ? (cell.kind === "bug" ? "Bug — avoid" : "Ice crystal — tap") : "Empty tile"}
                className={cn(
                  "relative aspect-square overflow-hidden rounded-2xl border transition-all duration-150 touch-none select-none active:scale-95",
                  cell
                    ? cell.kind === "bug"
                      ? "border-rose-500/60 bg-rose-500/15 shadow-[0_0_20px_-6px_rgba(244,63,94,0.45)]"
                      : "border-cyan-400/70 bg-sky-400/15 shadow-[0_0_22px_-6px_rgba(56,189,248,0.55)]"
                    : "border-sky-300/30 bg-white/60 dark:border-sky-200/12 dark:bg-sky-950/35",
                  hit && !hit.good && "border-rose-500/80 bg-rose-500/20",
                )}
              >
                <AnimatePresence>
                  {cell && (
                    <motion.span
                      key={cell.id}
                      initial={reduced ? { opacity: 1 } : { scale: 0.45, rotate: -18, opacity: 0 }}
                      animate={reduced ? { opacity: 1 } : { scale: 1, rotate: 0, opacity: 1 }}
                      exit={reduced ? { opacity: 0 } : { scale: 1.25, opacity: 0 }}
                      transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
                      className="absolute inset-1.5 grid place-items-center rounded-xl shadow-inner"
                      style={{
                        backgroundImage:
                          cell.kind === "bug"
                            ? "linear-gradient(140deg, #ef4444, #e11d48 65%, #9f1239)"
                            : "linear-gradient(140deg, #67e8f9, #0ea5e9 52%, #4f46e5)",
                      }}
                    >
                      {cell.kind === "bug" ? (
                        <Bug className="size-5.5 text-white drop-shadow" strokeWidth={2.2} />
                      ) : (
                        <Snowflake className="size-6 text-white drop-shadow-[0_0_8px_rgba(255,255,255,0.8)]" strokeWidth={2.1} />
                      )}
                    </motion.span>
                  )}
                </AnimatePresence>

                {/* Ice crystal shatter burst particles on hit */}
                <AnimatePresence>
                  {hit && (
                    <motion.span
                      key={hit.id}
                      initial={{ opacity: 1 }}
                      animate={{ opacity: 1 }}
                      exit={{ opacity: 0 }}
                      className="pointer-events-none absolute inset-0 grid place-items-center"
                    >
                      {hit.good && !reduced
                        ? SHARD_ANGLES.map((deg) => {
                            const rad = (deg * Math.PI) / 180;
                            return (
                              <motion.span
                                key={deg}
                                initial={{ x: 0, y: 0, scale: 1, opacity: 1 }}
                                animate={{
                                  x: Math.cos(rad) * 28,
                                  y: Math.sin(rad) * 28,
                                  scale: 0.2,
                                  opacity: 0,
                                  rotate: deg + 45,
                                }}
                                transition={{ duration: 0.38, ease: "easeOut" }}
                                className="absolute size-2 rotate-45 rounded-[1px] bg-gradient-to-br from-white via-cyan-300 to-sky-500 shadow-[0_0_8px_rgba(56,189,248,0.8)]"
                              />
                            );
                          })
                        : null}
                      <motion.span
                        initial={{ y: 6, scale: 0.9, opacity: 0 }}
                        animate={{ y: -12, scale: 1.08, opacity: 1 }}
                        exit={{ opacity: 0 }}
                        transition={{ duration: 0.3 }}
                        className={cn(
                          "relative z-10 font-mono text-sm font-extrabold drop-shadow-sm",
                          hit.good
                            ? "text-sky-700 dark:text-cyan-200"
                            : "text-rose-600 dark:text-rose-400",
                        )}
                      >
                        {hit.value}
                      </motion.span>
                    </motion.span>
                  )}
                </AnimatePresence>
              </button>
            );
          })}
        </div>

        {/* overlays */}
        {phase !== "playing" && (
          <div className="absolute inset-0 grid place-items-center rounded-2xl border border-sky-300/35 bg-white/82 backdrop-blur-md dark:border-sky-300/20 dark:bg-[#0b1526]/86">
            <div className="max-w-xs px-4 text-center">
              <div className="mx-auto mb-3 grid size-12 place-items-center rounded-2xl border border-sky-400/40 bg-gradient-to-br from-cyan-400/20 to-sky-500/20 text-sky-600 shadow-[0_0_24px_-4px_rgba(56,189,248,0.45)] dark:text-cyan-300">
                <Snowflake className="size-6 animate-[spin_8s_linear_infinite]" strokeWidth={1.8} />
              </div>
              {phase === "idle" ? (
                <>
                  <h3 className="font-display text-2xl text-ink">Signal Rush · Frost</h3>
                  <p className="mt-2 text-sm text-ink-soft">
                    Shatter the glowing ice crystals, dodge the red bugs. {ROUND_SECONDS}s round, combo up to x12.
                  </p>
                </>
              ) : (
                <>
                  <h3 className="font-display text-2xl text-ink">Run complete</h3>
                  <p className="mt-2 text-sm text-ink-soft">
                    {score.toLocaleString()} points · {accuracy}% accuracy · best combo x{bestCombo}
                  </p>
                </>
              )}
              <button
                type="button"
                onClick={() => {
                  if (disabled && onDisabledClick) {
                    onDisabledClick();
                  } else {
                    start();
                  }
                }}
                className={cn(
                  "mt-4 inline-flex cursor-pointer items-center gap-2 rounded-full border border-sky-400/50 px-5 py-2.5 font-mono text-[0.7rem] font-semibold uppercase tracking-[0.18em] text-white shadow-[0_8px_24px_-8px_rgba(14,165,233,0.65)] transition hover:brightness-110 active:scale-95",
                  disabled
                    ? "bg-slate-600/80"
                    : "bg-gradient-to-r from-sky-500 via-cyan-500 to-indigo-500",
                )}
              >
                {phase === "idle" ? <Play className="size-3.5" /> : <RotateCcw className="size-3.5" />}
                {phase === "idle" ? "Start run" : "Play again"}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
