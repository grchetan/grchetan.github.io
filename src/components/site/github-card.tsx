import React, { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { motion } from "motion/react";
import {
  Activity,
  ArrowUpRight,
  Flame,
  FolderGit2,
  GitCommitHorizontal,
  Trophy,
  Users,
} from "lucide-react";
import { RegMark } from "@/components/site/primitives";
import { getGitHubStats, type GitHubStats } from "@/lib/github.functions";
import { profile } from "@/data/portfolio";
import { cn } from "@/lib/utils";

const GITHUB_USERNAME = "grchetan";

function GitHubMark() {
  return (
    <svg
      viewBox="0 0 24 24"
      aria-hidden="true"
      className="size-6 shrink-0 text-ink"
      fill="currentColor"
    >
      <path d="M12 .5C5.65.5.5 5.65.5 12a11.5 11.5 0 0 0 7.86 10.92c.58.1.79-.25.79-.56v-2.16c-3.2.7-3.87-1.36-3.87-1.36-.52-1.33-1.28-1.68-1.28-1.68-1.04-.72.08-.7.08-.7 1.15.08 1.76 1.18 1.76 1.18 1.03 1.76 2.7 1.25 3.36.96.1-.74.4-1.25.73-1.54-2.55-.29-5.24-1.28-5.24-5.68 0-1.25.45-2.28 1.18-3.08-.12-.29-.51-1.46.11-3.05 0 0 .97-.31 3.17 1.18a11 11 0 0 1 5.76 0c2.2-1.49 3.17-1.18 3.17-1.18.62 1.59.23 2.76.11 3.05.73.8 1.18 1.83 1.18 3.08 0 4.41-2.7 5.39-5.27 5.67.42.36.79 1.07.79 2.15v3.19c0 .31.21.67.8.56A11.5 11.5 0 0 0 23.5 12C23.5 5.65 18.35.5 12 .5Z" />
    </svg>
  );
}

/** Emerald-tinted 52-week contribution matrix unique to GitHub */
function EmeraldHeatmap({ calendar }: { calendar: GitHubStats["calendar"] }) {
  const weeks: GitHubStats["calendar"][] = [];
  for (let i = 0; i < calendar.length; i += 7) {
    weeks.push(calendar.slice(i, i + 7));
  }

  const toneStyle = (lvl: number): React.CSSProperties => {
    if (lvl === 0) return { background: "color-mix(in oklab, var(--ink) 8%, transparent)" };
    if (lvl === 1) return { background: "rgba(16, 185, 129, 0.30)" };
    if (lvl === 2) return { background: "rgba(16, 185, 129, 0.55)" };
    if (lvl === 3) return { background: "rgba(16, 185, 129, 0.80)" };
    return {
      background: "#10b981",
      boxShadow: "0 0 8px rgba(16, 185, 129, 0.55)",
    };
  };

  return (
    <div className="w-full min-w-0 max-w-full overflow-x-auto pb-1 scrollbar-none">
      <div className="flex w-max gap-[3px]">
        {weeks.map((w, wi) => (
          <div key={wi} className="grid grid-rows-7 gap-[3px]">
            {w.map((d, di) => (
              <span
                key={`${wi}-${di}`}
                style={toneStyle(d.level)}
                className="size-[9.5px] cursor-pointer rounded-[2px] transition-transform duration-200 hover:scale-125"
                title={`${d.date}: ${d.count} ${d.count === 1 ? "contribution" : "contributions"}`}
              />
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}

const MONTH_SHORT = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

export function GitHubCard({ className }: { className?: string }) {
  const { data } = useQuery({
    queryKey: ["github", GITHUB_USERNAME],
    queryFn: () => getGitHubStats(GITHUB_USERNAME),
    staleTime: 60_000,
  });

  const s = data;

  // Compute monthly commit/contribution velocity across the last 12 months
  const monthlyVelocity = useMemo(() => {
    const cal = s?.calendar ?? [];
    if (!cal.length) return [];
    const byMonth = new Map<string, number>();
    for (const day of cal) {
      const ym = day.date.slice(0, 7);
      byMonth.set(ym, (byMonth.get(ym) ?? 0) + day.count);
    }
    return [...byMonth.entries()]
      .sort(([a], [b]) => a.localeCompare(b))
      .slice(-12)
      .map(([ym, total]) => {
        const monthIdx = Number(ym.slice(5, 7)) - 1;
        return {
          key: ym,
          shortLabel: MONTH_SHORT[monthIdx]?.charAt(0) ?? "",
          fullLabel: `${MONTH_SHORT[monthIdx] ?? ym} ${ym.slice(0, 4)}`,
          total,
        };
      });
  }, [s?.calendar]);

  const peakMonth = Math.max(1, ...monthlyVelocity.map((m) => m.total));
  const avgPerActive = s && s.activeDays > 0
    ? (s.totalContributions / s.activeDays).toFixed(1)
    : "—";

  return (
    <section
      id="github-stats"
      className={cn(
        "plate relative overflow-hidden p-5 sm:p-8",
        className
      )}
    >
      <RegMark className="absolute right-4 top-4" />

      {/* Header bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-ink/10 pb-4">
        <div className="flex items-center gap-3">
          <GitHubMark />
          <div className="flex items-center gap-2.5">
            <h3 className="font-display text-[1.25rem] font-bold tracking-tight text-ink sm:text-[1.4rem]">
              GitHub
            </h3>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/25 bg-emerald-500/10 px-2.5 py-0.5 font-mono text-[0.6rem] uppercase tracking-[0.14em] text-emerald-600 dark:text-emerald-400">
              <GitCommitHorizontal className="size-3" />
              {s?.live ? "Open Source" : "Synced"}
            </span>
          </div>
        </div>

        <a
          href={`https://github.com/${GITHUB_USERNAME}`}
          target="_blank"
          rel="noreferrer noopener"
          className="inline-flex items-center gap-1 rounded-full border border-ink/12 bg-paper-tint/70 px-3 py-1 font-mono text-[0.7rem] text-ink-soft transition-colors hover:border-ink/30 hover:text-ink"
        >
          @{GITHUB_USERNAME}
          <ArrowUpRight className="size-3.5" strokeWidth={1.6} />
        </a>
      </div>

      {/* Unique Developer Cockpit Grid */}
      <div className="mt-6 grid min-w-0 gap-5 lg:grid-cols-12 lg:items-stretch lg:gap-6">
        {/* Left: Commit Velocity 12-Month Spark-Bars + Streak Duo */}
        <div className="flex min-w-0 flex-col justify-between gap-4 rounded-2xl border border-ink/10 bg-paper-tint/45 p-4 sm:gap-5 sm:p-6 lg:col-span-5">
          <div>
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <span className="label">Annual Contributions</span>
              <span className="rounded-md bg-emerald-500/12 px-2 py-0.5 font-mono text-[0.64rem] font-semibold text-emerald-600 dark:text-emerald-400">
                ~{avgPerActive}/day avg
              </span>
            </div>
            <p className="mt-2 font-display text-[2.1rem] font-bold leading-none tracking-tight text-ink sm:text-[2.3rem] tabular-nums">
              {s ? s.totalContributions.toLocaleString() : "—"}
            </p>
          </div>

          {/* 12-Month Commit Velocity Bar Chart (fixed explicit bar track height!) */}
          <div className="min-w-0 rounded-xl border border-ink/10 bg-paper p-3.5">
            <div className="flex items-center justify-between gap-2 text-[0.66rem] font-mono text-ink-soft">
              <span>MONTHLY VELOCITY</span>
              <span>Peak: {peakMonth}</span>
            </div>
            <div className="mt-3 flex items-end gap-1.5 pt-4">
              {monthlyVelocity.length ? (
                monthlyVelocity.map((m, idx) => (
                  <div
                    key={m.key}
                    className="group relative flex min-w-0 flex-1 flex-col items-center gap-1.5"
                    title={`${m.fullLabel}: ${m.total} contributions`}
                  >
                    <span className="pointer-events-none absolute -top-5 rounded bg-ink px-1 py-0.5 font-mono text-[0.58rem] font-semibold text-paper opacity-0 transition-opacity group-hover:opacity-100 whitespace-nowrap z-10">
                      {m.total}
                    </span>
                    <div className="flex h-16 w-full items-end">
                      <motion.div
                        initial={{ scaleY: 0 }}
                        whileInView={{ scaleY: 1 }}
                        viewport={{ once: true }}
                        transition={{
                          duration: 0.7,
                          delay: idx * 0.03,
                          ease: [0.16, 1, 0.3, 1],
                        }}
                        style={{
                          transformOrigin: "bottom",
                          height: `${Math.max(10, (m.total / peakMonth) * 100)}%`,
                        }}
                        className="w-full rounded-t bg-gradient-to-t from-emerald-600 via-emerald-500 to-teal-400 transition-opacity group-hover:opacity-80"
                      />
                    </div>
                    <span className="font-mono text-[0.58rem] text-ink-soft">
                      {m.shortLabel}
                    </span>
                  </div>
                ))
              ) : (
                <div className="h-20 w-full rounded bg-ink/5" />
              )}
            </div>
          </div>

          {/* Dual Streak Cards */}
          <div className="grid grid-cols-2 gap-2.5 sm:gap-3">
            <div className="min-w-0 rounded-xl border border-ink/10 bg-paper p-3 sm:p-3.5">
              <div className="flex items-center justify-between gap-1 text-ink-soft">
                <span className="label truncate">Current Streak</span>
                <Flame className="size-3.5 shrink-0 text-emerald-500" />
              </div>
              <p className="mt-1.5 font-display text-[1.2rem] font-bold leading-none text-ink sm:text-[1.25rem] tabular-nums">
                {s ? `${s.currentStreak}d` : "—"}
              </p>
            </div>

            <div className="min-w-0 rounded-xl border border-ink/10 bg-paper p-3 sm:p-3.5">
              <div className="flex items-center justify-between gap-1 text-ink-soft">
                <span className="label truncate">Best Streak</span>
                <Trophy className="size-3.5 shrink-0 text-amber-500" />
              </div>
              <p className="mt-1.5 font-display text-[1.2rem] font-bold leading-none text-ink sm:text-[1.25rem] tabular-nums">
                {s ? `${s.longestStreak}d` : "—"}
              </p>
            </div>
          </div>
        </div>

        {/* Right: Repo Bento KPIs + 52-Week Emerald Contribution Grid */}
        <div className="flex min-w-0 flex-col justify-between gap-4 sm:gap-5 lg:col-span-7">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            <div className="min-w-0 rounded-2xl border border-ink/10 bg-paper-tint/45 p-3.5 sm:p-4">
              <div className="flex items-center justify-between gap-1 text-ink-soft">
                <span className="label truncate">Public Repos</span>
                <FolderGit2 className="size-3.5 shrink-0 text-emerald-500" />
              </div>
              <p className="mt-2 font-display text-[1.2rem] font-bold leading-none text-ink sm:text-[1.45rem] tabular-nums">
                {s?.publicRepos ?? "—"}
              </p>
            </div>

            <div className="min-w-0 rounded-2xl border border-ink/10 bg-paper-tint/45 p-3.5 sm:p-4">
              <div className="flex items-center justify-between gap-1 text-ink-soft">
                <span className="label truncate">Active Days</span>
                <Activity className="size-3.5 shrink-0 text-teal-500" />
              </div>
              <p className="mt-2 font-display text-[1.2rem] font-bold leading-none text-ink sm:text-[1.45rem] tabular-nums">
                {s?.activeDays ?? "—"}
              </p>
            </div>

            <div className="col-span-2 min-w-0 rounded-2xl border border-ink/10 bg-paper-tint/45 p-3.5 sm:col-span-1 sm:p-4">
              <div className="flex items-center justify-between gap-1 text-ink-soft">
                <span className="label truncate">Followers</span>
                <Users className="size-3.5 shrink-0 text-sky-500" />
              </div>
              <p className="mt-2 font-display text-[1.2rem] font-bold leading-none text-ink sm:text-[1.45rem] tabular-nums">
                {s?.followers ?? "—"}
              </p>
            </div>
          </div>

          {/* Recessed GitHub Contribution Graph */}
          <div className="min-w-0 flex-1 overflow-hidden rounded-2xl border border-ink/10 bg-paper-tint/45 p-4 sm:p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="label">Contribution Graph · 52 Weeks</span>
              <div className="flex items-center gap-1.5 text-[0.65rem] font-mono text-ink-soft">
                <span>Less</span>
                <span className="size-2 rounded-[2px] bg-ink/10" />
                <span className="size-2 rounded-[2px]" style={{ background: "rgba(16,185,129,0.3)" }} />
                <span className="size-2 rounded-[2px]" style={{ background: "rgba(16,185,129,0.55)" }} />
                <span className="size-2 rounded-[2px]" style={{ background: "rgba(16,185,129,0.8)" }} />
                <span className="size-2 rounded-[2px] bg-emerald-500" />
                <span>More</span>
              </div>
            </div>

            <div className="mt-4">
              {s?.calendar?.length ? (
                <EmeraldHeatmap calendar={s.calendar} />
              ) : (
                <div className="h-[86px]" />
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="caption">
              Open-source commit velocity synced from GitHub for{" "}
              {profile.name.split(" ")[0]}.
            </p>
            <a
              href={`https://github.com/${GITHUB_USERNAME}?tab=repositories`}
              target="_blank"
              rel="noreferrer noopener"
              className="caption inline-flex items-center gap-1 text-ink hover:underline"
            >
              Browse repositories
              <ArrowUpRight className="size-3" />
            </a>
          </div>
        </div>
      </div>
    </section>
  );
}
