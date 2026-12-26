import { Link } from "@tanstack/react-router";
import { motion } from "motion/react";
import { ArrowRight, ArrowUpRight, Download, Github } from "lucide-react";
import AnimatedBorderTrail from "@/components/ui/animated-border-trail";
import { ShinyButton } from "@/components/ui/shiny-button";
import { ImageWithSkeleton } from "@/components/ui/image-with-skeleton";
import { Rule } from "@/components/site/primitives";
import { StructuredText } from "@/components/site/rich-text";
import { fallbackImages, type Entry } from "@/data/catalog";
import { trackDownload } from "@/lib/content";
import { cn } from "@/lib/utils";
import { useCssReveal, useCssRevealCallback } from "@/hooks/use-css-reveal";
import { useMotionPreference } from "@/hooks/use-motion-preference";

const IS_MOBILE = typeof window !== 'undefined' && window.innerWidth < 768;

const routeFor: Record<Entry["kind"], string> = {
  project: "/projects/$slug",
  app: "/apps/$slug",
  freelance: "/freelance/$slug",
};


export function EntryCard({ entry, index = 0 }: { entry: Entry; index?: number }) {
  const { reduced } = useMotionPreference();
  const cover = entry.images[0] ?? fallbackImages[index % fallbackImages.length]!;
  const staggerDelay = reduced ? 0 : (index % 3) * 0.1;
  const cssRef = useCssReveal<HTMLElement>();

  // On mobile: plain article + CSS animation — no JS motion overhead
  if (IS_MOBILE) {
    return (
      <article
        ref={cssRef}
        data-reveal=""
        data-delay={String(Math.min((index % 3) + 1, 4)) as "1" | "2" | "3" | "4"}
        className="group flex h-full flex-col rounded-[var(--radius-lg)]"
      >
        <Link
          to={routeFor[entry.kind]}
          params={{ slug: entry.slug }}
          className="flex h-full flex-col"
          aria-label={`Open ${entry.title}`}
        >
          <AnimatedBorderTrail
            duration={`${9 + (index % 3)}s`}
            trailSize="md"
            trailColor={index % 2 ? "var(--chrome-3)" : "var(--chrome-2)"}
            className="h-full rounded-[var(--radius-lg)]"
            contentClassName="plate flex h-full flex-col overflow-hidden"
          >
            <div className="overflow-hidden rounded-t-[inherit] bg-paper-tint/30">
              <ImageWithSkeleton
                src={cover}
                alt={`${entry.title} preview`}
                liquid={entry.kind !== "app"}
                className="w-full h-auto object-contain"
                skeletonHeight="min-h-[220px]"
              />
            </div>
            <div className="flex flex-1 flex-col p-5 sm:p-6">
              <div className="flex items-center justify-between gap-3">
                <span className="label">{entry.tag}</span>
                <span className="caption">{entry.year}</span>
              </div>
              <h3 className="mt-3 text-[1.4rem] leading-tight text-ink">{entry.title}</h3>
              <p className="mt-3 flex-1 text-[0.92rem] leading-[1.75] text-ink-soft">{entry.summary}</p>
              <div className="mt-5 flex flex-wrap gap-1.5">
                {entry.tech.slice(0, 4).map((t) => (
                  <span
                    key={t}
                    className="rounded-full border border-ink/15 px-2.5 py-1 font-mono text-[0.65rem] tracking-[0.08em] text-ink-soft"
                  >
                    {t}
                  </span>
                ))}
              </div>
              <span className="mt-6 inline-flex items-center gap-2 font-mono text-[0.68rem] uppercase tracking-[0.2em] text-ink">
                View Details
                <ArrowRight className="size-3.5 transition-transform duration-300 group-hover:translate-x-1.5" strokeWidth={1.5} />
              </span>
            </div>
          </AnimatedBorderTrail>
        </Link>
        <EntryLinks entry={entry} className="px-5 pt-4 sm:px-6" />
      </article>
    );
  }

  return (
    <motion.article
      initial={reduced ? false : { opacity: 0, y: 30, scale: 0.97 }}
      whileInView={{ opacity: 1, y: 0, scale: 1 }}
      viewport={{ once: true, margin: "-30px", amount: 0.05 }}
      transition={{
        duration: reduced ? 0 : 0.6,
        delay: staggerDelay,
        ease: [0.22, 1, 0.36, 1],
      }}
      className="group flex h-full flex-col rounded-[var(--radius-lg)]"
    >
      <Link
        to={routeFor[entry.kind]}
        params={{ slug: entry.slug }}
        className="flex h-full flex-col"
        aria-label={`Open ${entry.title}`}
      >
        <AnimatedBorderTrail
          duration={`${9 + (index % 3)}s`}
          trailSize="md"
          trailColor={index % 2 ? "var(--chrome-3)" : "var(--chrome-2)"}
          className="h-full rounded-[var(--radius-lg)]"
          contentClassName="plate card-depth flex h-full flex-col overflow-hidden"
        >
          {/* Image — smooth scale on hover (apps stay crisp & original without WebGL) */}
          <div className="overflow-hidden rounded-t-[inherit] bg-paper-tint/30">
            <ImageWithSkeleton
              src={cover}
              alt={`${entry.title} preview`}
              liquid={entry.kind !== "app"}
              className="w-full h-auto object-contain transition-transform duration-700 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:scale-[1.035]"
              skeletonHeight="min-h-[220px]"
            />
          </div>

          <div className="flex flex-1 flex-col p-5 sm:p-6">
            <div className="flex items-center justify-between gap-3">
              <span className="label">{entry.tag}</span>
              <span className="caption">{entry.year}</span>
            </div>
            <h3 className="mt-3 text-[1.4rem] leading-tight text-ink">{entry.title}</h3>
            <p className="mt-3 flex-1 text-[0.92rem] leading-[1.75] text-ink-soft">{entry.summary}</p>

            {/* Tech tags — clean CSS stagger with zero IntersectionObserver overhead */}
            <div className="mt-5 flex flex-wrap gap-1.5">
              {entry.tech.slice(0, 4).map((t) => (
                <span
                  key={t}
                  className="rounded-full border border-ink/15 px-2.5 py-1 font-mono text-[0.65rem] tracking-[0.08em] text-ink-soft transition-colors hover:border-ink/30"
                >
                  {t}
                </span>
              ))}
            </div>

            <span className="mt-6 inline-flex items-center gap-2 font-mono text-[0.68rem] uppercase tracking-[0.2em] text-ink">
              View Details
              <ArrowRight className="size-3.5 transition-transform duration-300 group-hover:translate-x-1.5" strokeWidth={1.5} />
            </span>
          </div>
        </AnimatedBorderTrail>
      </Link>

      <EntryLinks entry={entry} className="px-5 pt-4 sm:px-6" />
    </motion.article>
  );
}

/** Live / repo / download buttons — shown wherever an entry is listed. */
export function EntryLinks({
  entry,
  className,
  solidFirst = false,
}: {
  entry: Entry;
  className?: string;
  solidFirst?: boolean;
}) {
  const download = entry.kind === "app" ? entry.downloadUrl : undefined;
  if (!entry.liveUrl && !entry.repoUrl && !download) return null;
  const primary = solidFirst ? "press-btn" : "press-btn-outline";

  return (
    <div className={cn("flex flex-row flex-wrap items-center gap-2", className)}>
      {download ? (
        <a
          href={download}
          target="_blank"
          rel="noreferrer noopener"
          download
          onClick={() => {
            void trackDownload({
              slug: entry.slug,
              title: entry.title,
              kind: entry.kind,
              label: entry.downloadLabel || "Download app",
              url: download,
            });
          }}
          className="press-btn"
        >
          {entry.downloadLabel || "Download app"} <Download className="size-3.5" strokeWidth={1.5} />
        </a>
      ) : null}

      {entry.liveUrl ? (
        <ShinyButton as="a" href={entry.liveUrl} target="_blank" rel="noreferrer noopener" variant="cyan">
          Live preview <ArrowUpRight className="size-3.5" strokeWidth={1.5} />
        </ShinyButton>
      ) : null}
      {entry.repoUrl ? (
        <a href={entry.repoUrl} target="_blank" rel="noreferrer noopener" className="press-btn-outline">
          <Github className="size-3.5" strokeWidth={1.5} /> GitHub repo
        </a>
      ) : null}
    </div>
  );
}

export function EntryGrid({ entries, isLoading, className }: { entries: Entry[]; isLoading?: boolean; className?: string }) {
  if (isLoading) {
    return (
      <div className={cn("grid gap-6 sm:grid-cols-2 lg:grid-cols-3", className)}>
        {[1, 2, 3].map((n) => (
          <div key={n} className="plate flex h-72 flex-col justify-between p-6 border border-ink/10 overflow-hidden">
            {/* image placeholder */}
            <div className="relative h-40 w-full rounded-xl overflow-hidden bg-zinc-200 dark:bg-zinc-700">
              <div className="absolute inset-0 -translate-x-full bg-gradient-to-r from-transparent via-white/50 dark:via-white/10 to-transparent animate-[skeletonShimmer_1.6s_ease-in-out_infinite]" />
            </div>
            <div className="space-y-2 pt-4">
              <div className="relative h-4 w-1/3 rounded overflow-hidden bg-zinc-200 dark:bg-zinc-700">
                <div className="absolute inset-0 -translate-x-full bg-gradient-to-r from-transparent via-white/50 dark:via-white/10 to-transparent animate-[skeletonShimmer_1.6s_ease-in-out_0.15s_infinite]" />
              </div>
              <div className="relative h-3 w-2/3 rounded overflow-hidden bg-zinc-200/70 dark:bg-zinc-700/70">
                <div className="absolute inset-0 -translate-x-full bg-gradient-to-r from-transparent via-white/50 dark:via-white/10 to-transparent animate-[skeletonShimmer_1.6s_ease-in-out_0.3s_infinite]" />
              </div>
            </div>
          </div>
        ))}
      </div>
    );
  }
  if (!entries.length) {
    return (
      <div className={cn("flex flex-col items-center justify-center gap-4 rounded-3xl border border-dashed border-ink/15 bg-paper-tint/20 px-6 py-20 text-center", className)}>
        <span className="text-3xl">📂</span>
        <p className="font-mono text-[0.72rem] uppercase tracking-[0.2em] text-ink-soft">No projects found</p>
        <p className="max-w-xs text-[0.88rem] leading-relaxed text-ink-soft/70">Check back soon for new projects and updates.</p>
      </div>
    );
  }
  return (
    <div className={cn("grid gap-6 sm:grid-cols-2 lg:grid-cols-3", className)}>
      {entries.map((e, i) => (
        <EntryCard key={`${e.kind}-${e.slug}`} entry={e} index={i} />
      ))}
    </div>
  );
}

/* ---------------- alternating left/right showcase ---------------- */

export function EntryShowcase({ entries, isLoading, className }: { entries: Entry[]; isLoading?: boolean; className?: string }) {
  const { reduced } = useMotionPreference();
  if (isLoading) {
    return (
      <div className={cn("space-y-12", className)}>
        {[1, 2].map((n) => (
          <div key={n} className="grid gap-8 lg:grid-cols-12 plate p-8 border border-ink/10 overflow-hidden">
            {/* image block */}
            <div className="lg:col-span-7 relative h-64 rounded-2xl overflow-hidden bg-zinc-200 dark:bg-zinc-700">
              <div className="absolute inset-0 -translate-x-full bg-gradient-to-r from-transparent via-white/50 dark:via-white/10 to-transparent animate-[skeletonShimmer_1.6s_ease-in-out_infinite]" />
            </div>
            {/* text block */}
            <div className="lg:col-span-5 space-y-4 pt-4">
              <div className="relative h-3 w-1/4 rounded overflow-hidden bg-zinc-200 dark:bg-zinc-700">
                <div className="absolute inset-0 -translate-x-full bg-gradient-to-r from-transparent via-white/50 dark:via-white/10 to-transparent animate-[skeletonShimmer_1.6s_ease-in-out_0.1s_infinite]" />
              </div>
              <div className="relative h-7 w-3/4 rounded-lg overflow-hidden bg-zinc-200 dark:bg-zinc-700">
                <div className="absolute inset-0 -translate-x-full bg-gradient-to-r from-transparent via-white/50 dark:via-white/10 to-transparent animate-[skeletonShimmer_1.6s_ease-in-out_0.2s_infinite]" />
              </div>
              <div className="relative h-16 w-full rounded-xl overflow-hidden bg-zinc-200/70 dark:bg-zinc-700/70">
                <div className="absolute inset-0 -translate-x-full bg-gradient-to-r from-transparent via-white/50 dark:via-white/10 to-transparent animate-[skeletonShimmer_1.6s_ease-in-out_0.35s_infinite]" />
              </div>
              <div className="flex gap-2 pt-2">
                {[1,2,3].map((t) => (
                  <div key={t} className="relative h-5 w-14 rounded-full overflow-hidden bg-zinc-200/60 dark:bg-zinc-700/60">
                    <div className="absolute inset-0 -translate-x-full bg-gradient-to-r from-transparent via-white/50 dark:via-white/10 to-transparent animate-[skeletonShimmer_1.6s_ease-in-out_0.45s_infinite]" />
                  </div>
                ))}
              </div>
            </div>
          </div>
        ))}
      </div>
    );
  }
  if (!entries.length) {
    return (
      <div className={cn("flex flex-col items-center justify-center gap-4 rounded-3xl border border-dashed border-ink/15 bg-paper-tint/20 px-6 py-24 text-center", className)}>
        <span className="text-4xl">📂</span>
        <p className="font-mono text-[0.72rem] uppercase tracking-[0.2em] text-ink-soft">No projects found</p>
        <p className="max-w-sm text-[0.9rem] leading-relaxed text-ink-soft/70">No entries in this section yet. Check back soon for updates.</p>
      </div>
    );
  }

  return (
    <div className={cn("space-y-20 md:space-y-28", className)}>
      {entries.map((entry, i) => {
        const flip = i % 2 === 1;
        const cover = entry.images[0] ?? fallbackImages[i % fallbackImages.length]!;
        const isApp = entry.kind === "app";

        return (
          <motion.article
            key={`${entry.kind}-${entry.slug}`}
            initial={reduced ? { opacity: 1, y: 0 } : { opacity: 0, y: 26 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, margin: "-70px" }}
            transition={{ duration: reduced ? 0 : 0.7, ease: [0.16, 1, 0.3, 1] }}
            className="grid items-center gap-8 lg:grid-cols-12 lg:gap-12"
          >
            {/* Image plate — mobile apps render straight, frameless & 100% original (no WebGL/tilt/card border) */}
            <div className={cn(isApp ? "lg:col-span-5 flex justify-center" : "lg:col-span-7", flip ? "lg:order-2" : "")}>
              <motion.div
                initial={
                  isApp
                    ? reduced
                      ? { opacity: 1, y: 0 }
                      : { opacity: 0, y: 24, scale: 0.98 }
                    : reduced
                      ? { opacity: 1, y: 0, rotate: flip ? -2.2 : 2.2, scale: 1 }
                      : { opacity: 0, y: 40, rotate: flip ? 4.5 : -4.5, scale: 0.94 }
                }
                whileInView={
                  isApp
                    ? { opacity: 1, y: 0, scale: 1 }
                    : { opacity: 1, y: 0, rotate: flip ? -2.2 : 2.2, scale: 1 }
                }
                viewport={{ once: true, margin: "-70px" }}
                transition={{ duration: reduced ? 0 : 0.8, ease: [0.16, 1, 0.3, 1] }}
                className={cn("will-change-transform w-full", isApp ? "max-w-[360px]" : "")}
                {...(reduced ? {} : isApp ? { whileHover: { y: -4 } } : { whileHover: { rotate: 0, y: -6 } })}
              >
                {isApp ? (
                  <Link
                    to={routeFor[entry.kind]}
                    params={{ slug: entry.slug }}
                    aria-label={`Open ${entry.title}`}
                    className="group block"
                  >
                    <ImageWithSkeleton
                      src={cover}
                      alt={`${entry.title} preview`}
                      liquid={false}
                      className="block mx-auto h-auto w-full object-contain"
                      skeletonHeight="min-h-[280px]"
                    />
                  </Link>
                ) : (
                  <Link
                    to={routeFor[entry.kind]}
                    params={{ slug: entry.slug }}
                    aria-label={`Open ${entry.title}`}
                    className="group block rounded-[var(--radius-lg)]"
                  >
                    <AnimatedBorderTrail
                      duration={flip ? "9s" : "7s"}
                      trailSize="lg"
                      trailColor={flip ? "var(--chrome-3)" : "var(--chrome-2)"}
                      className="overflow-hidden rounded-[var(--radius-lg)]"
                      contentClassName="plate overflow-hidden p-2 flex justify-center items-center"
                    >
                      <ImageWithSkeleton
                        src={cover}
                        alt={`${entry.title} preview`}
                        className="block mx-auto h-auto w-full max-h-[480px] rounded-[calc(var(--radius-lg)-0.35rem)] object-contain transition-transform duration-700 ease-out"
                        skeletonHeight="min-h-[220px]"
                      />
                    </AnimatedBorderTrail>
                  </Link>
                )}
              </motion.div>
            </div>

            {/* Text panel */}
            <motion.div
              className={cn("min-w-0", isApp ? "lg:col-span-7" : "lg:col-span-5", flip ? "lg:order-1" : "")}
              initial={reduced ? { opacity: 1, y: 0 } : { opacity: 0, y: 20 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, margin: "-70px" }}
              transition={{ duration: reduced ? 0 : 0.7, delay: 0.15, ease: [0.16, 1, 0.3, 1] }}
            >
              <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1">
                <span className="label">{entry.tag}</span>
                <span className="caption">{entry.year}</span>
                {entry.status ? <span className="caption">{entry.status}</span> : null}
              </div>
              <Rule className="mt-3" />
              <h3 className="mt-5 text-[clamp(1.7rem,3.2vw,2.5rem)] leading-[1.05] text-ink">{entry.title}</h3>
              <p className="mt-4 text-[0.95rem] leading-[1.8] text-ink-soft">{entry.summary}</p>
              {entry.tech.length > 0 || entry.features.length > 0 ? (
                <dl className="mt-6 space-y-3">
                  {entry.tech.length > 0 ? (
                    <div className="flex gap-5 border-t border-ink/10 pt-3">
                      <dt className="label w-16 shrink-0 pt-1">Stack</dt>
                      <dd className="caption min-w-0 text-ink">{entry.tech.join(" · ")}</dd>
                    </div>
                  ) : null}
                  {entry.features.length > 0 ? (
                    <div className="flex gap-5 border-t border-ink/10 pt-3">
                      <dt className="label w-16 shrink-0 pt-1">Features</dt>
                      <dd className="caption min-w-0 text-ink">{entry.features.slice(0, 4).join(" · ")}</dd>
                    </div>
                  ) : null}
                </dl>
              ) : null}
              <div className="mt-7 flex flex-wrap items-center gap-3">
                <ShinyButton as={Link} to={routeFor[entry.kind]} params={{ slug: entry.slug }} variant="purple">
                  View Details <ArrowRight className="size-3.5" strokeWidth={1.5} />
                </ShinyButton>
                <EntryLinks entry={entry} />
              </div>
            </motion.div>
          </motion.article>
        );
      })}
    </div>
  );
}

/* ---------------- detail page body ---------------- */

export function EntryDetail({ entry, backTo, backLabel }: { entry: Entry; backTo: string; backLabel: string }) {
  const { reduced } = useMotionPreference();
  const images = entry.images.length ? entry.images : [fallbackImages[0]!];

  const hasTech = entry.tech && entry.tech.length > 0;
  const hasFeatures = entry.features && entry.features.length > 0;
  const hasLinks = !!(entry.liveUrl || entry.repoUrl || (entry.kind === "app" ? entry.downloadUrl : undefined));
  const hasSidebarCard = hasTech || hasFeatures || hasLinks;

  return (
    <div className="relative z-10 px-5 pb-24 sm:px-8 lg:px-14">
      <div className="mx-auto w-full max-w-[84rem]">
        <Link
          to={backTo}
          className="caption inline-flex items-center gap-2 text-ink transition-opacity hover:opacity-60"
        >
          ← {backLabel}
        </Link>

        <div className="mt-6 flex flex-wrap items-baseline gap-x-5 gap-y-2">
          <span className="label">{entry.tag}</span>
          <span className="caption">{entry.year}</span>
          {entry.client ? <span className="caption">Client — {entry.client}</span> : null}
          {entry.status ? (
            <span className="rounded-full border border-chrome-1/50 bg-chrome-1/10 px-3 py-1 font-mono text-[0.65rem] uppercase tracking-[0.18em] text-ink">
              {entry.status}
            </span>
          ) : null}
        </div>

        <h1 className="mt-5 max-w-4xl text-[clamp(2.4rem,6vw,4.4rem)]">{entry.title}</h1>
        <p className="mt-6 max-w-2xl text-[1.05rem] leading-[1.85] text-ink-soft">{entry.summary}</p>

        {/* gallery */}
        <div className={cn("mt-12 grid gap-8 justify-items-center", entry.kind === "app" ? "grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 max-w-5xl mx-auto" : "grid-cols-1")}>
          {images.map((src, i) => (
            <motion.figure
              key={`${src}-${i}`}
              initial={reduced ? { opacity: 1, y: 0 } : { opacity: 0, y: 24 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, margin: "-60px" }}
              transition={{ duration: reduced ? 0 : 0.8, delay: i * 0.08 }}
              className={cn(
                entry.kind === "app"
                  ? "max-w-[340px] w-full flex justify-center items-center"
                  : "plate overflow-hidden p-2 flex justify-center items-center w-full"
              )}
            >
              <ImageWithSkeleton
                src={src}
                alt={`${entry.title} screen ${i + 1}`}
                liquid={false}
                className={cn(
                  "block mx-auto h-auto w-full object-contain",
                  entry.kind === "app"
                    ? ""
                    : "rounded-[calc(var(--radius-lg)-0.35rem)] max-h-[640px]"
                )}
                skeletonHeight={entry.kind === "app" ? "min-h-[280px]" : "min-h-[220px]"}
              />
            </motion.figure>
          ))}
        </div>

        {/* narrative */}
        <div className="mt-16 grid gap-12 lg:grid-cols-12">
          <div className="lg:col-span-7">
            {entry.about?.trim() ? (
              <section>
                <span className="label">About this project</span>
                <Rule className="mt-3" />
                <StructuredText text={entry.about} className="mt-5" />
              </section>
            ) : null}

            {entry.problem?.trim() ? (
              <section className={cn(entry.about?.trim() ? "mt-12" : "")}>
                <span className="label">The Challenge</span>
                <Rule className="mt-3" />
                <StructuredText text={entry.problem} className="mt-5" />
              </section>
            ) : null}

            {entry.solution?.trim() ? (
              <section className={cn((entry.about?.trim() || entry.problem?.trim()) ? "mt-12" : "")}>
                <span className="label">The Solution</span>
                <Rule className="mt-3" />
                <StructuredText text={entry.solution} className="mt-5" />
              </section>
            ) : null}

            {entry.result?.trim() ? (
              <section className={cn((entry.about?.trim() || entry.problem?.trim() || entry.solution?.trim()) ? "mt-12" : "")}>
                <span className="label">The Outcome</span>
                <Rule className="mt-3" />
                <StructuredText text={entry.result} tone="ink" className="mt-5" />
              </section>
            ) : null}
          </div>

          <aside className="lg:col-span-5">
            {hasSidebarCard ? (
              <div className="plate-tint p-6">
                {hasTech ? (
                  <>
                    <span className="label">Technologies Used</span>
                    <Rule className="mt-3" />
                    <div className="mt-4 flex flex-wrap gap-2">
                      {entry.tech.map((t) => (
                        <span
                          key={t}
                          className="rounded-full border border-ink/15 bg-ink/[0.04] px-3 py-1.5 font-mono text-[0.68rem] tracking-[0.06em] text-ink"
                        >
                          {t}
                        </span>
                      ))}
                    </div>
                  </>
                ) : null}

                {hasFeatures ? (
                  <>
                    <span className={cn("label block", hasTech ? "mt-8" : "")}>Features</span>
                    <Rule className="mt-3" />
                    <ul className="mt-3">
                      {entry.features.map((f) => (
                        <li key={f} className="border-b border-ink/10 py-3 text-[0.92rem] text-ink-soft last:border-b-0">
                          {f}
                        </li>
                      ))}
                    </ul>
                  </>
                ) : null}

                {hasLinks ? (
                  <EntryLinks entry={entry} className={cn(hasTech || hasFeatures ? "mt-7" : "")} solidFirst />
                ) : null}
              </div>
            ) : null}

            <div className="plate-tint mt-6 p-6">
              <span className="label">Interested in working together?</span>
              <p className="mt-3 text-[0.95rem] leading-relaxed text-ink-soft">
                Let's discuss your requirements, timeline, and how I can help build your project.
              </p>
              <Link to="/contact" className="press-btn mt-5">
                Get in Touch <ArrowRight className="size-3.5" strokeWidth={1.5} />
              </Link>
            </div>
          </aside>
        </div>
      </div>
    </div>
  );
}
