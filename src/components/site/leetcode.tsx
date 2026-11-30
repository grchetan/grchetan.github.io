import React from "react";
import { useQuery } from "@tanstack/react-query";
import { motion } from "motion/react";
import { ArrowUpRight, CalendarCheck2, Flame, Trophy } from "lucide-react";
import { RegMark } from "@/components/site/primitives";
import {
  getCachedLeetCode,
  getLeetCodeStats,
  leetcodeDefaultStats,
  type LeetCodeStats,
} from "@/lib/leetcode.functions";
import { profile } from "@/data/portfolio";
import { cn } from "@/lib/utils";

const LEETCODE_USERNAME = "chetanprajapat07";

function LeetCodeEmblem() {
  return (
    <svg
      viewBox="0 0 24 24"
      aria-hidden="true"
      className="size-6 shrink-0"
      fill="none"
    >
      <path
        d="M13.483 2.52 5.93 10.17a3.5 3.5 0 0 0 0 4.92l4.41 4.46a3.42 3.42 0 0 0 4.86 0l2.9-2.94"
        stroke="#f59e0b"
        strokeWidth="2.4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M9.67 12.63h9.83"
        stroke="currentColor"
        strokeWidth="2.4"
        strokeLinecap="round"
        className="text-ink-soft"
      />
      <path
        d="M14.37 5.58 17.5 8.75"
        stroke="currentColor"
        strokeWidth="2.4"
        strokeLinecap="round"
        className="text-ink"
      />
    </svg>
  );
}

/** Concentric 3-ring semi-circular gauge inspired by reference aesthetic */
function SemiCircleGauge({
  total,
  maxTotal,
  easy,
  easyTotal,
  medium,
  mediumTotal,
  hard,
  hardTotal,
}: {
  total: number;
  maxTotal: number;
  easy: number;
  easyTotal: number;
  medium: number;
  mediumTotal: number;
  hard: number;
  hardTotal: number;
}) {
  const cx = 140;
  const cy = 136;

  // Concentric radii from outer (Hard) -> middle (Medium) -> inner (Easy)
  const rings = [
    {
      id: "hard",
      r: 114,
      stroke: "#e11d48",
      track: "rgba(225, 29, 72, 0.14)",
      pct: hardTotal ? Math.max(hard > 0 ? 0.045 : 0, Math.min(1, hard / hardTotal)) : 0,
      delay: 0.08,
    },
    {
      id: "medium",
      r: 95,
      stroke: "#f59e0b",
      track: "rgba(245, 158, 11, 0.16)",
      pct: mediumTotal ? Math.max(medium > 0 ? 0.055 : 0, Math.min(1, medium / mediumTotal)) : 0,
      delay: 0.16,
    },
    {
      id: "easy",
      r: 76,
      stroke: "url(#lcEasyArc)",
      track: "rgba(37, 99, 235, 0.14)",
      pct: easyTotal ? Math.max(easy > 0 ? 0.07 : 0, Math.min(1, easy / easyTotal)) : 0,
      delay: 0.24,
    },
  ];

  return (
    <div className="relative mx-auto w-full max-w-[270px]">
      <svg viewBox="0 0 280 152" className="w-full overflow-visible">
        <defs>
          <linearGradient id="lcEasyArc" x1="0%" y1="100%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#2563eb" />
            <stop offset="100%" stopColor="#06b6d4" />
          </linearGradient>
        </defs>

        {rings.map((ring) => {
          const arcLen = Math.PI * ring.r;
          const d = `M ${cx - ring.r} ${cy} A ${ring.r} ${ring.r} 0 0 1 ${cx + ring.r} ${cy}`;
          return (
            <g key={ring.id}>
              <path
                d={d}
                fill="none"
                stroke={ring.track}
                strokeWidth={10.5}
                strokeLinecap="round"
              />
              <motion.path
                d={d}
                fill="none"
                stroke={ring.stroke}
                strokeWidth={10.5}
                strokeLinecap="round"
                strokeDasharray={arcLen}
                initial={{ strokeDashoffset: arcLen }}
                whileInView={{ strokeDashoffset: arcLen * (1 - ring.pct) }}
                viewport={{ once: true }}
                transition={{
                  duration: 1.25,
                  delay: ring.delay,
                  ease: [0.16, 1, 0.3, 1],
                }}
              />
            </g>
          );
        })}
      </svg>

      {/* Center Readout inside the hollow arch */}
      <div className="pointer-events-none absolute inset-x-0 bottom-2 text-center">
        <p className="font-display text-[1.9rem] font-bold leading-none tracking-tight text-ink sm:text-[2.1rem]">
          {total}
          <span className="text-[1rem] font-normal text-ink-soft">
            /{maxTotal}
          </span>
        </p>
        <p className="mt-1 text-[0.76rem] font-medium tracking-wide text-ink-soft">
          Solved
        </p>
      </div>
    </div>
  );
}

function Heatmap({ calendar }: { calendar: LeetCodeStats["calendar"] }) {
  const weeks: LeetCodeStats["calendar"][] = [];
  for (let i = 0; i < calendar.length; i += 7) {
    weeks.push(calendar.slice(i, i + 7));
  }

  const level = (c: number) =>
    c === 0 ? 0 : c < 2 ? 1 : c < 4 ? 2 : c < 8 ? 3 : 4;

  const toneStyle = (lvl: number, isFuture?: boolean): React.CSSProperties => {
    if (isFuture) {
      return {
        background: "color-mix(in oklab, var(--ink) 4%, transparent)",
        opacity: 0.25,
      };
    }
    if (lvl === 0) {
      return {
        background: "color-mix(in oklab, var(--ink) 8%, transparent)",
      };
    }
    if (lvl === 1) {
      return {
        background: "var(--chrome-3, #06b6d4)",
        boxShadow:
          "0 0 5px color-mix(in oklab, var(--chrome-3) 35%, transparent)",
      };
    }
    if (lvl === 2) {
      return {
        background: "var(--chrome-2, #3b82f6)",
        boxShadow:
          "0 0 7px color-mix(in oklab, var(--chrome-2) 40%, transparent)",
      };
    }
    if (lvl === 3) {
      return {
        background: "var(--chrome-1, #8b5cf6)",
        boxShadow:
          "0 0 8px color-mix(in oklab, var(--chrome-1) 45%, transparent)",
      };
    }
    return {
      background: "#ec4899",
      boxShadow: "0 0 10px rgba(236,72,153,0.55)",
    };
  };

  return (
    <div className="w-full min-w-0 max-w-full overflow-x-auto pb-1 scrollbar-none">
      <div className="flex w-max gap-[3px]">
        {weeks.map((week, wi) => (
          <div key={wi} className="flex flex-col gap-[3px]">
            {week.map((day) => (
              <span
                key={day.date}
                title={
                  day.isFuture
                    ? `${day.date} (Upcoming)`
                    : `${day.date} — ${day.count} ${day.count === 1 ? "submission" : "submissions"}`
                }
                className="size-[9.5px] cursor-pointer rounded-[2px] transition-transform duration-200 hover:z-10 hover:scale-125"
                style={toneStyle(level(day.count), day.isFuture)}
              />
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}

export function LeetCodeCard({ className }: { className?: string }) {
  const cached = getCachedLeetCode();
  const { data } = useQuery({
    queryKey: ["leetcode", LEETCODE_USERNAME],
    queryFn: () => getLeetCodeStats(LEETCODE_USERNAME),
    initialData: cached ?? leetcodeDefaultStats,
    staleTime: 60_000,
    refetchOnMount: "always",
    refetchOnWindowFocus: true,
  });

  const s = data ?? leetcodeDefaultStats;
  const solvedTotal =
    (s?.easyTotal ?? 0) + (s?.mediumTotal ?? 0) + (s?.hardTotal ?? 0);

  const easyPct = s.easyTotal ? Math.round((s.easy / s.easyTotal) * 100) : 0;
  const medPct = s.mediumTotal
    ? Math.round((s.medium / s.mediumTotal) * 100)
    : 0;
  const hardPct = s.hardTotal
    ? Math.round((s.hard / s.hardTotal) * 100)
    : 0;

  const difficulties = [
    {
      label: "Easy",
      solved: s.easy,
      total: s.easyTotal,
      pct: easyPct,
      textCls: "text-sky-600 dark:text-sky-400",
      barCls: "bg-gradient-to-r from-blue-600 to-cyan-400",
    },
    {
      label: "Medium",
      solved: s.medium,
      total: s.mediumTotal,
      pct: medPct,
      textCls: "text-amber-600 dark:text-amber-400",
      barCls: "bg-amber-500",
    },
    {
      label: "Hard",
      solved: s.hard,
      total: s.hardTotal,
      pct: hardPct,
      textCls: "text-rose-600 dark:text-rose-400",
      barCls: "bg-rose-600",
    },
  ];

  return (
    <section
      id="leetcode"
      className={cn(
        "plate relative overflow-hidden p-5 sm:p-8",
        className
      )}
    >
      <RegMark className="absolute right-4 top-4" />

      {/* Header bar inspired by Sample 2 */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-ink/10 pb-4">
        <div className="flex items-center gap-3">
          <LeetCodeEmblem />
          <div className="flex items-center gap-2.5">
            <h3 className="font-display text-[1.25rem] font-bold tracking-tight text-ink sm:text-[1.4rem]">
              LeetCode
            </h3>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/25 bg-emerald-500/10 px-2.5 py-0.5 font-mono text-[0.6rem] uppercase tracking-[0.14em] text-emerald-600 dark:text-emerald-400">
              <span className="size-1.5 rounded-full bg-emerald-500 animate-pulse" />
              {s.live ? "Live" : "Cached"}
            </span>
          </div>
        </div>

        <a
          href={`https://leetcode.com/u/${LEETCODE_USERNAME}/`}
          target="_blank"
          rel="noreferrer noopener"
          className="inline-flex items-center gap-1 rounded-full border border-ink/12 bg-paper-tint/70 px-3 py-1 font-mono text-[0.7rem] text-ink-soft transition-colors hover:border-ink/30 hover:text-ink"
        >
          @{LEETCODE_USERNAME}
          <ArrowUpRight className="size-3.5" strokeWidth={1.6} />
        </a>
      </div>

      {/* Main Bento Grid: Left (Arc Gauge + 3-Col Tray) | Right (Telemetry + Heatmap) */}
      <div className="mt-6 grid min-w-0 gap-5 lg:grid-cols-12 lg:items-stretch lg:gap-6">
        {/* Left: Concentric Rainbow Semi-Circle Gauge Panel */}
        <div className="flex min-w-0 flex-col justify-between rounded-2xl border border-ink/10 bg-paper-tint/45 p-4 sm:p-6 lg:col-span-5">
          {/* Quick inline rank & stats */}
          <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-1 text-[0.76rem] text-ink-soft sm:justify-between sm:text-[0.8rem]">
            <span>
              Rank{" "}
              <strong className="font-semibold text-ink tabular-nums">
                {s.ranking ? s.ranking.toLocaleString() : "—"}
              </strong>
            </span>
            <span>
              Active{" "}
              <strong className="font-semibold text-ink tabular-nums">
                {s.activeDays}d
              </strong>
            </span>
            <span>
              Streak{" "}
              <strong className="font-semibold text-ink tabular-nums">
                {s.streak}d
              </strong>
            </span>
          </div>

          <div className="my-5">
            <SemiCircleGauge
              total={s.total}
              maxTotal={solvedTotal}
              easy={s.easy}
              easyTotal={s.easyTotal}
              medium={s.medium}
              mediumTotal={s.mediumTotal}
              hard={s.hard}
              hardTotal={s.hardTotal}
            />
          </div>

          {/* 3-Column Easy / Medium / Hard Card */}
          <div className="grid grid-cols-3 divide-x divide-ink/10 rounded-xl border border-ink/10 bg-paper p-2.5 text-center shadow-xs sm:p-3">
            {difficulties.map((d) => (
              <div key={d.label} className="min-w-0 px-1 py-0.5 sm:px-2">
                <p className={cn("text-[0.72rem] font-semibold sm:text-[0.76rem]", d.textCls)}>
                  {d.label}
                </p>
                <p className="mt-1 font-mono text-[0.74rem] font-bold tracking-tight text-ink tabular-nums sm:text-[0.86rem]">
                  {d.solved}
                  <span className="block text-[0.62rem] font-normal text-ink-soft sm:inline sm:text-[0.7rem]">
                    /{d.total}
                  </span>
                </p>
                <div className="mx-auto mt-1.5 h-1 w-8 overflow-hidden rounded-full bg-ink/10 sm:w-10">
                  <div
                    className={cn("h-full rounded-full", d.barCls)}
                    style={{ width: `${Math.max(d.solved > 0 ? 8 : 0, d.pct)}%` }}
                  />
                </div>
                <p className="mt-1 text-[0.6rem] text-ink-soft tabular-nums sm:text-[0.65rem]">
                  {d.pct}% solved
                </p>
              </div>
            ))}
          </div>
        </div>

        {/* Right: Metric Bento Cards + 52-Week Activity Heatmap */}
        <div className="flex min-w-0 flex-col justify-between gap-4 sm:gap-5 lg:col-span-7">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            <div className="col-span-2 rounded-2xl border border-ink/10 bg-paper-tint/45 p-3.5 sm:col-span-1 sm:p-4">
              <div className="flex items-center justify-between text-ink-soft">
                <span className="label">Global Rank</span>
                <Trophy className="size-3.5 text-amber-500" />
              </div>
              <p className="mt-2 font-display text-[1.2rem] font-bold leading-none text-ink sm:text-[1.45rem] tabular-nums">
                {s.ranking ? `#${s.ranking.toLocaleString()}` : "—"}
              </p>
            </div>

            <div className="rounded-2xl border border-ink/10 bg-paper-tint/45 p-3.5 sm:p-4">
              <div className="flex items-center justify-between text-ink-soft">
                <span className="label">Max Streak</span>
                <Flame className="size-3.5 text-rose-500" />
              </div>
              <p className="mt-2 font-display text-[1.2rem] font-bold leading-none text-ink sm:text-[1.45rem] tabular-nums">
                {s.streak} <span className="text-xs font-normal text-ink-soft">days</span>
              </p>
            </div>

            <div className="rounded-2xl border border-ink/10 bg-paper-tint/45 p-3.5 sm:p-4">
              <div className="flex items-center justify-between text-ink-soft">
                <span className="label">Active Days</span>
                <CalendarCheck2 className="size-3.5 text-cyan-500" />
              </div>
              <p className="mt-2 font-display text-[1.2rem] font-bold leading-none text-ink sm:text-[1.45rem] tabular-nums">
                {s.activeDays}
              </p>
            </div>
          </div>

          {/* Recessed Heatmap Tray */}
          <div className="min-w-0 flex-1 overflow-hidden rounded-2xl border border-ink/10 bg-paper-tint/45 p-4 sm:p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="label">Submission Matrix · Last 52 Weeks</span>
              <div className="flex items-center gap-1.5 text-[0.65rem] font-mono text-ink-soft">
                <span>Less</span>
                <span className="size-2 rounded-[2px] bg-ink/10" />
                <span className="size-2 rounded-[2px]" style={{ background: "var(--chrome-3, #06b6d4)" }} />
                <span className="size-2 rounded-[2px]" style={{ background: "var(--chrome-2, #3b82f6)" }} />
                <span className="size-2 rounded-[2px]" style={{ background: "var(--chrome-1, #8b5cf6)" }} />
                <span className="size-2 rounded-[2px] bg-pink-500" />
                <span>More</span>
              </div>
            </div>

            <div className="mt-4">
              {s ? <Heatmap calendar={s.calendar} /> : <div className="h-[86px]" />}
            </div>
          </div>

          <p className="caption">
            Live problem-solving data synced directly from LeetCode for{" "}
            {profile.name.split(" ")[0]}.
          </p>
        </div>
      </div>
    </section>
  );
}
