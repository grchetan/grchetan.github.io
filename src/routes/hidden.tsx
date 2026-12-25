import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useCallback, useEffect, useRef, useState } from "react";
import { motion, AnimatePresence } from "motion/react";
import {
  ArrowLeft,
  CheckCircle2,
  Gamepad2,
  Lock,
  ShieldAlert,
  Sparkles,
  Terminal,
  Unlock,
  Zap,
} from "lucide-react";
import { Section } from "@/components/site/primitives";
import { SiteShell } from "@/components/site/shell";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/hidden")({
  component: HiddenVaultPage,
  head: () => ({
    meta: [
      { title: "Vault 04 — Restricted | Chetan Prajapat" },
      {
        name: "description",
        content: "You weren't supposed to find this route.",
      },
      { name: "robots", content: "noindex, nofollow" },
      { property: "og:title", content: "You found a hidden room." },
      { property: "og:description", content: "Enter at your own curiosity." },
    ],
  }),
});

type LogLine = {
  id: number;
  kind: "cmd" | "out" | "accent" | "warn";
  text: string;
};

const BADGE_KEY = "cp_hidden_vault_badge_v1";
const GLITCH_BEST_KEY = "cp_hidden_glitch_best_ms_v1";
const GLITCH_SCORE_KEY = "cp_hidden_glitch_score_v1";

const QUICK_COMMANDS = [
  "help",
  "whoami",
  "skills",
  "roast",
  "joke",
  "status",
  "matrix",
  "unlock",
  "date",
  "clear",
] as const;

const JOKES = [
  "Why do programmers prefer dark mode? Because light attracts bugs.",
  "There are 10 types of people: those who understand binary, and those who don't.",
  "A SQL query walks into a bar, sees two tables, and asks: 'Can I JOIN you?'",
  "Works on my machine — therefore we are shipping my machine.",
  "99 little bugs in the code. Fix one, patch it around... 127 little bugs in the code.",
];

const ROASTS = [
  "Snooping on /hidden instead of shipping code? Respect the curiosity, question the priorities.",
  "You guessed a secret URL and still didn't press Ctrl+K? Bold strategy.",
  "Congratulations, you found the one page with zero bugs... because it's mostly Easter eggs.",
  "Most people stop at /projects. You went off-road. I like it.",
];

const INITIAL_LOGS: LogLine[] = [
  { id: 1, kind: "warn", text: "[!] UNLISTED ROUTE DETECTED: /hidden (Vault 04)" },
  { id: 2, kind: "out", text: "You stepped past the 404 screen. Welcome to the backstage." },
  { id: 3, kind: "accent", text: "Type 'help' or tap a command below. Try 'unlock' if you dare." },
];

function formatIstClock(d: Date): string {
  try {
    return new Intl.DateTimeFormat("en-IN", {
      timeZone: "Asia/Kolkata",
      weekday: "short",
      day: "2-digit",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      hour12: true,
    }).format(d);
  } catch {
    return d.toLocaleString();
  }
}

/* ── Subtle Matrix / Glyph Canvas Backdrop ── */
function MatrixBackdrop({ turbo }: { turbo: boolean }) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const chars = "01CHETANNIRVAAN<>/{}[]#$";
    let w = 0;
    let h = 0;
    let drops: number[] = [];
    let rafId = 0;
    let last = 0;

    const resize = () => {
      const parent = canvas.parentElement;
      if (!parent) return;
      w = parent.clientWidth;
      h = parent.clientHeight;
      const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      canvas.width = Math.max(1, Math.floor(w * dpr));
      canvas.height = Math.max(1, Math.floor(h * dpr));
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const cols = Math.max(12, Math.floor(w / 22));
      drops = Array.from({ length: cols }, (_, i) => ((i * 7) % 24) * -1);
    };

    resize();
    window.addEventListener("resize", resize);

    const draw = (ts: number) => {
      rafId = window.requestAnimationFrame(draw);
      if (document.hidden) return;
      const interval = turbo ? 45 : 95;
      if (ts - last < interval) return;
      last = ts;

      const isDark = document.documentElement.classList.contains("dark");
      ctx.fillStyle = isDark ? "rgba(7, 9, 18, 0.14)" : "rgba(255, 255, 255, 0.16)";
      ctx.fillRect(0, 0, w, h);

      ctx.fillStyle = isDark
        ? turbo
          ? "rgba(52, 211, 153, 0.42)"
          : "rgba(148, 163, 184, 0.24)"
        : turbo
          ? "rgba(16, 185, 129, 0.34)"
          : "rgba(15, 23, 42, 0.11)";
      ctx.font = "12px ui-monospace, SFMono-Regular, Menlo, monospace";

      for (let i = 0; i < drops.length; i++) {
        const yIdx = drops[i] ?? 0;
        const ch = chars[Math.floor(Math.random() * chars.length)] ?? "0";
        ctx.fillText(ch, i * 22, yIdx * 18);
        if (yIdx * 18 > h && Math.random() > (turbo ? 0.94 : 0.975)) {
          drops[i] = 0;
        } else {
          drops[i] = yIdx + 1;
        }
      }
    };

    rafId = window.requestAnimationFrame(draw);
    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener("resize", resize);
    };
  }, [turbo]);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 h-full w-full"
    />
  );
}

/* ── Main Hidden Route ── */
function HiddenVaultPage() {
  const navigate = useNavigate();
  const [logs, setLogs] = useState<LogLine[]>(INITIAL_LOGS);
  const [input, setInput] = useState("");
  const [turbo, setTurbo] = useState(false);
  const [unlocked, setUnlocked] = useState(false);
  const [badgeEarned, setBadgeEarned] = useState(false);
  const [clockText, setClockText] = useState(() => formatIstClock(new Date()));
  const [sessionSec, setSessionSec] = useState(0);

  // Reflex mini-game state
  const [glitchPos, setGlitchPos] = useState<{ x: number; y: number }>({ x: 46, y: 42 });
  const [glitchScore, setGlitchScore] = useState(0);
  const [bestMs, setBestMs] = useState<number | null>(null);
  const [lastMs, setLastMs] = useState<number | null>(null);
  const spawnedAtRef = useRef<number>(Date.now());
  const jokeIdxRef = useRef(0);
  const roastIdxRef = useRef(0);
  const nextIdRef = useRef(10);
  const endRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    try {
      if (window.localStorage.getItem(BADGE_KEY) === "1") {
        setBadgeEarned(true);
      }
      const savedBest = Number(window.localStorage.getItem(GLITCH_BEST_KEY) || 0);
      if (savedBest > 0) setBestMs(savedBest);
      const savedScore = Number(window.localStorage.getItem(GLITCH_SCORE_KEY) || 0);
      if (savedScore > 0) setGlitchScore(savedScore);
    } catch {
      // ignore storage errors
    }
  }, []);

  useEffect(() => {
    const id = window.setInterval(() => {
      setClockText(formatIstClock(new Date()));
      setSessionSec((s) => s + 1);
    }, 1000);
    return () => window.clearInterval(id);
  }, []);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }, [logs.length]);

  const awardBadge = useCallback(() => {
    setBadgeEarned(true);
    try {
      window.localStorage.setItem(BADGE_KEY, "1");
    } catch {
      // ignore
    }
  }, []);

  const pushLines = useCallback((items: Omit<LogLine, "id">[]) => {
    setLogs((prev) => {
      const additions = items.map((item) => {
        const id = nextIdRef.current++;
        return { ...item, id };
      });
      return [...prev, ...additions].slice(-60);
    });
  }, []);

  const runCommand = useCallback(
    (raw: string) => {
      const cmd = raw.trim().toLowerCase();
      if (!cmd) return;

      if (cmd === "clear") {
        setLogs([
          { id: nextIdRef.current++, kind: "out", text: "Terminal cleared. Type 'help' to list commands." },
        ]);
        setInput("");
        return;
      }

      const entries: Omit<LogLine, "id">[] = [{ kind: "cmd", text: `$ ${raw.trim()}` }];

      switch (cmd) {
        case "help":
          entries.push(
            { kind: "accent", text: "Available commands:" },
            { kind: "out", text: "  whoami    — classified dev profile" },
            { kind: "out", text: "  skills    — core stack bars" },
            { kind: "out", text: "  status    — live browser telemetry" },
            { kind: "out", text: "  roast     — polite slap for snooping" },
            { kind: "out", text: "  joke      — clean dev humor" },
            { kind: "out", text: "  matrix    — toggle backdrop rain speed" },
            { kind: "out", text: "  unlock    — open the secret vault card" },
            { kind: "out", text: "  date      — live IST date & clock" },
            { kind: "out", text: "  arcade / projects / home — warp out" },
            { kind: "out", text: "  clear     — reset console" },
          );
          break;
        case "whoami":
          entries.push(
            { kind: "accent", text: "Chetan Prajapat // Full Stack Developer & UI Engineer" },
            { kind: "out", text: "Base: Indore, India · Founder: SiteReadyPro" },
            { kind: "out", text: "Fuel: Late-night builds, clean UI & zero unnecessary bloat." },
          );
          break;
        case "skills":
          entries.push(
            { kind: "accent", text: "Core stack telemetry:" },
            { kind: "out", text: "  React / Next.js / TS   [█████████░] 92%" },
            { kind: "out", text: "  Tailwind / Motion UI   [█████████░] 90%" },
            { kind: "out", text: "  Node / Express / APIs  [████████░░] 86%" },
            { kind: "out", text: "  Firebase / MongoDB     [████████░░] 84%" },
          );
          break;
        case "status": {
          const vw = typeof window !== "undefined" ? window.innerWidth : 0;
          const vh = typeof window !== "undefined" ? window.innerHeight : 0;
          entries.push(
            { kind: "accent", text: `Session: ${sessionSec}s · Viewport: ${vw}×${vh}` },
            { kind: "out", text: `Matrix mode: ${turbo ? "TURBO" : "CALM"} · Vault: ${unlocked ? "UNLOCKED" : "LOCKED"}` },
            { kind: "out", text: `Badge: ${badgeEarned ? "VAULT EXPLORER ✓" : "Locked (try 'unlock' or catch 5 glitches)"}` },
          );
          break;
        }
        case "joke": {
          const line = JOKES[jokeIdxRef.current % JOKES.length] ?? JOKES[0] ?? "";
          jokeIdxRef.current += 1;
          entries.push({ kind: "out", text: line });
          break;
        }
        case "roast": {
          const line = ROASTS[roastIdxRef.current % ROASTS.length] ?? ROASTS[0] ?? "";
          roastIdxRef.current += 1;
          entries.push({ kind: "warn", text: line });
          break;
        }
        case "matrix":
          setTurbo((t) => {
            const next = !t;
            pushLines([
              { kind: "accent", text: `Matrix backdrop switched to ${next ? "TURBO ⚡" : "CALM"}.` },
            ]);
            return next;
          });
          setInput("");
          pushLines(entries);
          return;
        case "unlock":
          setUnlocked(true);
          awardBadge();
          entries.push(
            { kind: "accent", text: ">>> ACCESS GRANTED — Vault 04 unlocked." },
            { kind: "out", text: "Badge earned: VAULT EXPLORER (saved in this browser)." },
          );
          break;
        case "date":
          entries.push({ kind: "accent", text: `IST Clock: ${formatIstClock(new Date())}` });
          break;
        case "arcade":
          void navigate({ to: "/arcade" });
          return;
        case "projects":
          void navigate({ to: "/projects" });
          return;
        case "home":
          void navigate({ to: "/" });
          return;
        default:
          entries.push({
            kind: "warn",
            text: `Unknown command '${cmd}'. Type 'help' to see what actually works.`,
          });
      }

      pushLines(entries);
      setInput("");
    },
    [awardBadge, badgeEarned, navigate, pushLines, sessionSec, turbo, unlocked],
  );

  function catchGlitch() {
    const now = Date.now();
    const diff = Math.max(40, now - spawnedAtRef.current);
    setLastMs(diff);
    setBestMs((prev) => {
      const next = prev === null ? diff : Math.min(prev, diff);
      try {
        window.localStorage.setItem(GLITCH_BEST_KEY, String(next));
      } catch {
        // ignore
      }
      return next;
    });
    setGlitchScore((prev) => {
      const next = prev + 1;
      try {
        window.localStorage.setItem(GLITCH_SCORE_KEY, String(next));
      } catch {
        // ignore
      }
      if (next >= 5) awardBadge();
      return next;
    });
    setGlitchPos({
      x: 12 + Math.floor(Math.random() * 72),
      y: 16 + Math.floor(Math.random() * 64),
    });
    spawnedAtRef.current = now;
  }

  return (
    <SiteShell>
      <div className="relative overflow-hidden border-b border-ink/10">
        <MatrixBackdrop turbo={turbo} />

        <Section className="relative z-10 py-14 sm:py-20">
          {/* Header Row */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-2 border border-ink/20 bg-paper/90 px-3 py-1 font-mono text-[0.68rem] font-semibold uppercase tracking-[0.16em] text-ink backdrop-blur-sm">
                <span className="size-1.5 rounded-full bg-emerald-500 animate-pulse" />
                Vault 04 · /hidden
              </span>
              {badgeEarned ? (
                <span className="inline-flex items-center gap-1.5 border border-emerald-500/35 bg-emerald-500/12 px-2.5 py-1 font-mono text-[0.66rem] font-semibold uppercase tracking-[0.12em] text-emerald-700 dark:text-emerald-300">
                  <CheckCircle2 className="size-3.5" /> Vault Explorer
                </span>
              ) : (
                <span className="inline-flex items-center gap-1.5 border border-ink/15 bg-paper/85 px-2.5 py-1 font-mono text-[0.66rem] font-medium uppercase tracking-[0.12em] text-ink-soft">
                  <Lock className="size-3" /> Unlisted
                </span>
              )}
            </div>

            <span className="border border-ink/15 bg-paper/85 px-3 py-1 font-mono text-[0.7rem] text-ink-soft backdrop-blur-sm">
              {clockText} IST
            </span>
          </div>

          {/* Hero Title */}
          <motion.div
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
            className="mt-7 max-w-2xl"
          >
            <h1 className="font-display text-[2.25rem] font-semibold leading-[1.06] tracking-[-0.035em] text-ink sm:text-[3.4rem]">
              You found the <span className="chrome-text">hidden room.</span>
            </h1>
            <p className="mt-3 text-[0.96rem] leading-relaxed text-ink-soft sm:text-[1.05rem]">
              This route isn&apos;t in the navbar and isn&apos;t indexed by Google.
              Poke around the console, catch a glitch, or unlock the backstage note.
            </p>
          </motion.div>

          {/* Main Grid: Terminal + Mini-Game */}
          <div className="mt-9 grid gap-5 lg:grid-cols-12">
            {/* Interactive Terminal */}
            <div className="border border-ink/20 bg-paper/95 shadow-[0_18px_50px_-24px_rgba(0,0,0,0.22)] backdrop-blur-md lg:col-span-7 dark:border-white/15 dark:bg-[#090c14]/95">
              {/* Terminal Top Bar */}
              <div className="flex items-center justify-between gap-2 border-b border-ink/12 px-4 py-2.5 dark:border-white/10">
                <div className="flex items-center gap-2 font-mono text-[0.72rem] font-medium text-ink">
                  <Terminal className="size-3.5" />
                  <span>vault@chetanprajapat.in:~</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <span className="size-2.5 border border-ink/25 bg-rose-400/80" />
                  <span className="size-2.5 border border-ink/25 bg-amber-400/80" />
                  <span className="size-2.5 border border-ink/25 bg-emerald-400/80" />
                </div>
              </div>

              {/* Console Output */}
              <div className="h-[19rem] overflow-y-auto px-4 py-3.5 font-mono text-[0.78rem] leading-relaxed sm:h-[21rem] sm:text-[0.81rem]">
                {logs.map((line) => (
                  <p
                    key={line.id}
                    className={cn(
                      "whitespace-pre-wrap break-words py-0.5",
                      line.kind === "cmd" && "font-semibold text-ink",
                      line.kind === "out" && "text-ink-soft",
                      line.kind === "accent" && "text-emerald-700 dark:text-emerald-400",
                      line.kind === "warn" && "text-amber-700 dark:text-amber-400",
                    )}
                  >
                    {line.text}
                  </p>
                ))}
                <div ref={endRef} />
              </div>

              {/* Input Row */}
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  runCommand(input);
                }}
                className="flex items-center gap-2 border-t border-ink/12 px-4 py-2.5 dark:border-white/10"
              >
                <span className="font-mono text-[0.82rem] font-semibold text-emerald-600 dark:text-emerald-400">
                  $
                </span>
                <input
                  type="text"
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  placeholder="Type a command (try: help, unlock, roast)..."
                  autoComplete="off"
                  spellCheck={false}
                  className="min-w-0 flex-1 bg-transparent font-mono text-[0.82rem] text-ink outline-none placeholder:text-ink-soft/50"
                />
                <button
                  type="submit"
                  className="cursor-pointer border border-ink bg-ink px-3 py-1 font-mono text-[0.72rem] font-semibold uppercase tracking-wider text-paper transition-opacity hover:opacity-85"
                >
                  Run
                </button>
              </form>

              {/* Mobile-friendly 1-tap chips */}
              <div className="flex flex-wrap gap-1.5 border-t border-ink/10 px-4 py-2.5 dark:border-white/10">
                {QUICK_COMMANDS.map((cmd) => (
                  <button
                    key={cmd}
                    type="button"
                    onClick={() => runCommand(cmd)}
                    className={cn(
                      "cursor-pointer border px-2 py-1 font-mono text-[0.68rem] transition-colors",
                      cmd === "unlock"
                        ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-700 hover:bg-emerald-500/20 dark:text-emerald-300"
                        : "border-ink/15 bg-paper text-ink-soft hover:border-ink/40 hover:text-ink dark:border-white/12 dark:bg-white/[0.03]",
                    )}
                  >
                    {cmd}
                  </button>
                ))}
              </div>
            </div>

            {/* Right Column: Catch the Glitch + Secret Unlock Card */}
            <div className="flex flex-col gap-5 lg:col-span-5">
              {/* Mini-Game */}
              <div className="border border-ink/20 bg-paper/95 p-4 backdrop-blur-md dark:border-white/15 dark:bg-[#090c14]/95">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Zap className="size-4 text-ink" />
                    <h2 className="font-mono text-[0.76rem] font-semibold uppercase tracking-[0.14em] text-ink">
                      Catch The Glitch
                    </h2>
                  </div>
                  <span className="font-mono text-[0.68rem] text-ink-soft">
                    Hits: <strong className="text-ink">{glitchScore}</strong>
                    {bestMs !== null ? ` · Best: ${bestMs}ms` : ""}
                  </span>
                </div>

                <div className="relative mt-3 h-44 w-full overflow-hidden border border-ink/15 bg-paper-tint/70 dark:border-white/12 dark:bg-black/40">
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-0 opacity-30"
                    style={{
                      backgroundImage:
                        "linear-gradient(to right, currentColor 1px, transparent 1px), linear-gradient(to bottom, currentColor 1px, transparent 1px)",
                      backgroundSize: "24px 24px",
                    }}
                  />
                  <motion.button
                    type="button"
                    onClick={catchGlitch}
                    animate={{
                      left: `${glitchPos.x}%`,
                      top: `${glitchPos.y}%`,
                    }}
                    transition={{ type: "spring", stiffness: 360, damping: 24 }}
                    className="absolute -translate-x-1/2 -translate-y-1/2 cursor-pointer border border-emerald-500 bg-emerald-500/15 px-2.5 py-1 font-mono text-[0.7rem] font-bold tracking-wider text-emerald-700 shadow-sm hover:bg-emerald-500 hover:text-white dark:text-emerald-300 dark:hover:text-black"
                  >
                    [GLITCH]
                  </motion.button>
                </div>

                <p className="mt-2.5 font-mono text-[0.7rem] text-ink-soft">
                  {lastMs !== null
                    ? `Last reflex: ${lastMs}ms — catch 5 glitches to unlock the Vault Explorer badge.`
                    : "Tap [GLITCH] as fast as you can. 5 hits unlocks the secret badge."}
                </p>
              </div>

              {/* Secret Vault Card */}
              <AnimatePresence mode="wait">
                {unlocked ? (
                  <motion.div
                    key="vault-open"
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0 }}
                    className="border border-emerald-500/45 bg-emerald-500/[0.06] p-4 backdrop-blur-md"
                  >
                    <div className="flex items-center gap-2 font-mono text-[0.72rem] font-semibold uppercase tracking-[0.14em] text-emerald-700 dark:text-emerald-300">
                      <Unlock className="size-4" />
                      <span>Backstage Unlocked</span>
                    </div>
                    <p className="mt-2 text-[0.86rem] leading-relaxed text-ink">
                      Respect for actually exploring! Every page here is built from scratch —
                      from WebGL water ripples and winter canvas snow to a live AI assistant.
                    </p>
                    <div className="mt-3 flex flex-wrap gap-2">
                      <Link
                        to="/arcade"
                        className="inline-flex items-center gap-1.5 border border-ink bg-ink px-3 py-1.5 font-mono text-[0.72rem] font-semibold uppercase tracking-wider text-paper hover:opacity-85"
                      >
                        <Gamepad2 className="size-3.5" /> Play Arcade
                      </Link>
                      <Link
                        to="/contact"
                        className="inline-flex items-center gap-1.5 border border-ink/25 bg-paper px-3 py-1.5 font-mono text-[0.72rem] font-semibold uppercase tracking-wider text-ink hover:border-ink"
                      >
                        <Sparkles className="size-3.5" /> Say Hi
                      </Link>
                    </div>
                  </motion.div>
                ) : (
                  <motion.div
                    key="vault-locked"
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    className="flex flex-1 flex-col justify-between border border-ink/15 bg-paper/90 p-4 backdrop-blur-md dark:border-white/12 dark:bg-[#090c14]/90"
                  >
                    <div>
                      <div className="flex items-center gap-2 font-mono text-[0.72rem] font-semibold uppercase tracking-[0.14em] text-ink-soft">
                        <ShieldAlert className="size-4 text-amber-500" />
                        <span>Vault Status: Locked</span>
                      </div>
                      <p className="mt-2 text-[0.84rem] leading-relaxed text-ink-soft">
                        Run <code className="border border-ink/15 px-1.5 py-0.5 font-mono text-[0.74rem] text-ink">unlock</code> in the console or tap the button below to claim the secret badge.
                      </p>
                    </div>
                    <div className="mt-4 flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => runCommand("unlock")}
                        className="cursor-pointer border border-ink bg-ink px-3 py-1.5 font-mono text-[0.72rem] font-semibold uppercase tracking-wider text-paper transition-opacity hover:opacity-85"
                      >
                        Unlock Vault
                      </button>
                      <Link
                        to="/"
                        className="inline-flex items-center gap-1.5 border border-ink/20 px-3 py-1.5 font-mono text-[0.72rem] font-medium uppercase tracking-wider text-ink-soft hover:border-ink/45 hover:text-ink"
                      >
                        <ArrowLeft className="size-3.5" /> Go Home
                      </Link>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          </div>
        </Section>
      </div>
    </SiteShell>
  );
}
