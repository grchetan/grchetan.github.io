import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { Bug, Play, RotateCcw, Sparkles, Zap } from "lucide-react";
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

/**
 * "Signal Rush" — tap the glowing prism signals, avoid the red bugs.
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

  return (
    <div className="rounded-[1.75rem] border border-ink/10 bg-paper-tint/60 p-4 backdrop-blur-xl sm:p-6">
      {/* hud */}
      <div className="mb-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
        {[
          { label: "Score", value: score.toLocaleString(), icon: Sparkles },
          { label: "Combo", value: `x${combo}`, icon: Zap },
          { label: "Accuracy", value: `${accuracy}%`, icon: null },
          { label: "Time", value: `${left}s`, icon: null },
        ].map((s) => (
          <div key={s.label} className="rounded-2xl border border-ink/10 bg-paper/70 px-3 py-2">
            <p className="font-mono text-[0.6rem] uppercase tracking-[0.18em] text-ink-soft">{s.label}</p>
            <p className="font-display text-xl leading-tight text-ink">{s.value}</p>
          </div>
        ))}
      </div>

      {/* board */}
      <div className="relative">
        <div className="grid grid-cols-4 gap-2 sm:gap-3">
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
                aria-label={cell ? (cell.kind === "bug" ? "Bug — avoid" : "Signal — tap") : "Empty tile"}
                className={cn(
                  "relative aspect-square overflow-hidden rounded-2xl border transition-colors touch-none select-none active:scale-95",
                  cell
                    ? cell.kind === "bug"
                      ? "border-[var(--prism-red)]/50 bg-[var(--prism-red)]/15"
                      : "border-[var(--prism-blue)]/50 bg-[var(--prism-blue)]/12"
                    : "border-ink/10 bg-paper/50",
                )}
              >
                <AnimatePresence>
                  {cell && (
                    <motion.span
                      key={cell.id}
                      initial={reduced ? { opacity: 1 } : { scale: 0.5, opacity: 0 }}
                      animate={reduced ? { opacity: 1 } : { scale: 1, opacity: 1 }}
                      exit={reduced ? { opacity: 0 } : { scale: 0.6, opacity: 0 }}
                      transition={{ duration: 0.18 }}
                      className="absolute inset-1.5 grid place-items-center rounded-xl"
                      style={{
                        backgroundImage:
                          cell.kind === "bug"
                            ? "linear-gradient(140deg, var(--prism-red), var(--prism-pink))"
                            : "linear-gradient(140deg, var(--prism-yellow), var(--prism-pink) 45%, var(--prism-blue))",
                      }}
                    >
                      {cell.kind === "bug" ? (
                        <Bug className="size-5 text-paper" strokeWidth={2.2} />
                      ) : (
                        <Sparkles className="size-5 text-paper" strokeWidth={2.2} />
                      )}
                    </motion.span>
                  )}
                </AnimatePresence>

                <AnimatePresence>
                  {hit && (
                    <motion.span
                      key={hit.id}
                      initial={{ y: 6, opacity: 0 }}
                      animate={{ y: -10, opacity: 1 }}
                      exit={{ opacity: 0 }}
                      className={cn(
                        "pointer-events-none absolute inset-0 grid place-items-center font-mono text-sm font-bold",
                        hit.good ? "text-ink" : "text-[var(--prism-red)]",
                      )}
                    >
                      {hit.value}
                    </motion.span>
                  )}
                </AnimatePresence>
              </button>
            );
          })}
        </div>

        {/* overlays */}
        {phase !== "playing" && (
          <div className="absolute inset-0 grid place-items-center rounded-2xl bg-paper/85 backdrop-blur-sm">
            <div className="max-w-xs px-4 text-center">
              {phase === "idle" ? (
                <>
                  <h3 className="font-display text-2xl text-ink">Signal Rush</h3>
                  <p className="mt-2 text-sm text-ink-soft">
                    Tap the prism signals, dodge the red bugs. {ROUND_SECONDS} seconds, combo multiplier up to x12.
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
                  "mt-4 inline-flex items-center gap-2 rounded-full px-5 py-2.5 font-mono text-[0.7rem] uppercase tracking-[0.18em] text-paper transition hover:opacity-90 active:scale-95",
                  disabled
                    ? "bg-ink/75 border border-ink/20 shadow-md cursor-pointer"
                    : "bg-ink"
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
