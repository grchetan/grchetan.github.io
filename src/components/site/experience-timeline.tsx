/**
 * Interactive Vertical Experience Timeline with Scroll-Driven Sports Car
 * Preserves Vapor Chrome Light/Dark theme, Chetan's GLB -> Freelance -> Rebenok order,
 * uniform gaps between every work entry, and scale-invariant circular wheels.
 */

import { useLayoutEffect, useMemo, useRef, useState } from "react";
import {
  motion,
  useMotionValue,
  useMotionValueEvent,
  useScroll,
  useSpring,
  useTransform,
  useVelocity,
} from "motion/react";
import { ArrowUp, Briefcase, Code2, Sparkles } from "lucide-react";
import { Rule, Section, SectionHeading } from "@/components/site/primitives";
import { workExperiences, type WorkExperience } from "@/data/portfolio";

interface TimelineEntry extends WorkExperience {
  year: string;
  startLabel: string;
  endLabel: string;
  ongoing: boolean;
}

const EASE = [0.22, 1, 0.36, 1] as const;

function parseTimelineEntry(exp: WorkExperience): TimelineEntry {
  const parts = exp.duration.split(/–|-/).map((s) => s.trim());
  const startLabel = parts[0] || exp.duration;
  const endLabel = parts[1] || (exp.current ? "Present" : "");
  const yearMatch = startLabel.match(/\b(20\d{2})\b/);
  return {
    ...exp,
    year: yearMatch ? yearMatch[1]! : "2024",
    startLabel,
    endLabel,
    ongoing: Boolean(exp.current) || /present/i.test(endLabel),
  };
}

function nearestStopDelta(y: number, stops: number[]): number {
  let best = Infinity;
  for (const s of stops) {
    if (Math.abs(y - s) < Math.abs(best)) best = y - s;
  }
  return best;
}

function offsetWithin(el: HTMLElement, ancestor: HTMLElement): number {
  let top = 0;
  let node: HTMLElement | null = el;
  while (node && node !== ancestor) {
    top += node.offsetTop;
    node = node.offsetParent as HTMLElement | null;
  }
  return top;
}

/**
 * Sleek Vector Sports Car with 5-spoke circular alloy wheels rendered as
 * independent centered HTML/SVG overlays pinned inside the wheel arches
 * so wheels stay 100% attached and spin strictly around their own centers.
 */
function WheelSpokesSvg() {
  return (
    <svg viewBox="-14 -14 28 28" className="block size-full overflow-visible">
      {/* Outer Rubber Tire */}
      <circle
        cx={0}
        cy={0}
        r="10.5"
        fill="var(--color-paper)"
        stroke="var(--color-ink)"
        strokeWidth="4"
      />
      {/* High-Contrast Tread Marks so circular wheel spin reads smoothly */}
      <circle
        cx={0}
        cy={0}
        r="10.5"
        fill="none"
        stroke="var(--chrome-3)"
        strokeWidth="1.5"
        strokeDasharray="3.2 4.6"
      />
      {/* Metallic Inner Rim */}
      <circle
        cx={0}
        cy={0}
        r="6.4"
        fill="none"
        stroke="var(--chrome-2)"
        strokeWidth="1.4"
      />
      {/* 5 Crisp Alloy Spokes centered strictly around (0,0) */}
      {[0, 72, 144, 216, 288].map((deg) => (
        <line
          key={deg}
          x1="0"
          y1="0"
          x2="0"
          y2="-6.2"
          transform={`rotate(${deg})`}
          stroke="var(--color-ink)"
          strokeWidth="1.6"
          strokeLinecap="round"
        />
      ))}
      {/* Chrome Center Lock Hub */}
      <circle cx={0} cy={0} r="2.5" fill="var(--chrome-2)" />
    </svg>
  );
}

function MovingSportsCar({
  wheelRotate,
}: {
  wheelRotate: ReturnType<typeof useTransform<number, number>>;
}) {
  return (
    <div className="relative size-full" aria-hidden="true">
      <svg
        viewBox="0 0 144 72"
        className="block size-full overflow-visible drop-shadow-[0_6px_12px_rgba(0,0,0,0.22)]"
      >
        <defs>
          <linearGradient id="exp-car-paint" x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="var(--chrome-2)" />
            <stop offset="52%" stopColor="var(--chrome-1)" />
            <stop offset="100%" stopColor="var(--chrome-3)" />
          </linearGradient>
        </defs>

        {/* Rear GT Spoiler Wing */}
        <path d="M12 24 L21 24 L23 32 L15 32 Z" fill="var(--color-ink)" />
        <rect x="6" y="19" width="18" height="4.5" rx="1.8" fill="var(--chrome-2)" />

        {/* Aerodynamic Coupe Chassis */}
        <path
          d="M12 48 L15 32 L34 29 L52 16 Q75 13 96 27 L128 32 Q137 35 137 44 L133 50 L15 50 Z"
          fill="url(#exp-car-paint)"
          stroke="var(--color-ink)"
          strokeWidth="2"
          strokeLinejoin="round"
        />

        {/* Dark Glass Cabin + Pillar Split */}
        <path
          d="M47 28.5 L55 19 Q74 17 89 27.5 Z"
          fill="var(--color-ink)"
          opacity="0.9"
        />
        <line
          x1="69"
          y1="18.5"
          x2="66"
          y2="28"
          stroke="var(--chrome-1)"
          strokeWidth="1.6"
        />

        {/* Side Rocker Highlight & Intake Line */}
        <path
          d="M52 38 H88"
          stroke="var(--color-paper)"
          strokeWidth="2.2"
          strokeLinecap="round"
          opacity="0.7"
        />

        {/* Front LED Headlight & Rear Taillight Bar */}
        <rect x="129" y="36" width="7" height="4" rx="1.6" fill="#7dd3fc" />
        <rect x="12" y="35" width="4.5" height="5" rx="1.2" fill="#fb7185" />

        {/* Static Circular Wheel Arches on Chassis */}
        {[37, 107].map((cx) => (
          <circle
            key={cx}
            cx={cx}
            cy={51}
            r="14"
            fill="var(--color-paper)"
            stroke="var(--color-ink)"
            strokeWidth="1.8"
          />
        ))}
      </svg>

      {/* Pure HTML Spinning Wheel Overlays (fixed center at 50% 50% of arch!) */}
      {[25.694, 74.306].map((leftPct, idx) => (
        <div
          key={idx}
          className="pointer-events-none absolute top-[70.833%] aspect-square w-[19.44%] -translate-x-1/2 -translate-y-1/2"
          style={{ left: `${leftPct}%` }}
        >
          <motion.div style={{ rotate: wheelRotate }} className="size-full">
            <WheelSpokesSvg />
          </motion.div>
        </div>
      ))}
    </div>
  );
}

/** Car rider driving smoothly along the vertical highway line, tyres kissing the track */
function CarRider({
  y,
  stopsRef,
  still,
}: {
  y: ReturnType<typeof useTransform<number, number>>;
  stopsRef: React.MutableRefObject<number[]>;
  still: boolean;
}) {
  const velocity = useVelocity(y);
  const stillRef = useRef(still);
  stillRef.current = still;

  const travelled = useMotionValue(0);
  const lastY = useRef(0);
  useMotionValueEvent(y, "change", (v) => {
    travelled.set(travelled.get() + Math.abs(v - lastY.current));
    lastY.current = v;
  });

  // Matches 2πr circumference scaling (~68px) for authentic rolling tyre speed
  const wheelRotate = useTransform(travelled, (d) => (d / 62) * 360);

  // Heading: +1 drives downward; -1 reverses car direction cleanly on upward scroll
  const heading = useMotionValue(1);
  useMotionValueEvent(velocity, "change", (v) => {
    if (v > 35) heading.set(1);
    else if (v < -35) heading.set(-1);
  });
  const turn = useSpring(heading, { stiffness: 220, damping: 24 });

  // Gentle right weave around diamond stop markers as car passes them
  const hop = useTransform(y, (v) =>
    stillRef.current
      ? 0
      : Math.exp(-((nearestStopDelta(v, stopsRef.current) / 56) ** 2))
  );
  const hopX = useTransform(hop, (h) => h * 20);
  const tilt = useTransform([hop, velocity, turn], ([h, v, t]) =>
    stillRef.current
      ? 0
      : -(Number(h) * 8 + Math.min(Math.abs(Number(v)) / 320, 4)) *
        Math.sign(Number(t) || 1)
  );

  const trailOpacity = useTransform(velocity, (v) =>
    stillRef.current ? 0 : Math.min(Math.abs(Number(v)) / 1200, 0.88)
  );

  return (
    <motion.div
      style={{ y }}
      aria-hidden="true"
      className="pointer-events-none absolute top-0 left-[24px] z-20 -mt-[42px] -ml-[6px] h-[84px] w-[42px] lg:left-1/2 lg:-mt-[50px] lg:-ml-[7px] lg:h-[100px] lg:w-[50px]"
    >
      {/* Dynamic Speed Streak Lines */}
      <motion.div
        style={{ opacity: trailOpacity, scaleY: heading }}
        className="pointer-events-none absolute left-1/2 top-1/2 -ml-4 -mt-28 flex h-56 w-8 justify-between"
      >
        <span className="mt-4 h-12 w-[1.5px] bg-gradient-to-t from-[var(--chrome-2)] to-transparent" />
        <span className="h-16 w-[1.5px] bg-gradient-to-t from-[var(--chrome-1)] to-transparent" />
        <span className="mt-6 h-10 w-[1.5px] bg-gradient-to-t from-[var(--chrome-3)] to-transparent" />
      </motion.div>

      <motion.div
        style={{ x: hopX, rotate: tilt, originX: 0.5, originY: 0.5 }}
        className="relative size-full"
      >
        <motion.div
          style={{ scaleY: turn }}
          className="relative flex size-full items-center justify-center"
        >
          {/* Rotated 90deg clockwise so car tyres ride directly on the vertical highway line */}
          <div className="h-[42px] w-[84px] shrink-0 rotate-90 lg:h-[50px] lg:w-[100px]">
            <MovingSportsCar wheelRotate={wheelRotate} />
          </div>
        </motion.div>
      </motion.div>
    </motion.div>
  );
}

/** Diamond Highway Stop Node centered along the vertical road */
function RoadStopNode({
  index,
  isCurrent,
  y,
  stopsRef,
  nodeRef,
}: {
  index: number;
  isCurrent: boolean;
  y: ReturnType<typeof useTransform<number, number>>;
  stopsRef: React.MutableRefObject<number[]>;
  nodeRef: (el: HTMLSpanElement | null) => void;
}) {
  const lit = useTransform(y, (v) =>
    v >= (stopsRef.current[index] ?? Infinity) - 12 ? 1 : 0
  );
  const ringScale = useTransform(lit, (l) => 0.82 + l * 0.22);

  const Icon = isCurrent ? Sparkles : index === 1 ? Code2 : Briefcase;

  return (
    <span
      ref={nodeRef}
      className="relative z-10 flex size-9 rotate-45 items-center justify-center border border-ink/25 bg-paper shadow-md lg:size-11"
    >
      <Icon
        className={`size-4 -rotate-45 ${
          isCurrent ? "text-[var(--chrome-2)]" : "text-ink"
        }`}
        strokeWidth={1.8}
      />
      <motion.span
        style={{ opacity: lit, scale: ringScale }}
        className="pointer-events-none absolute -inset-2 border-2 border-[var(--chrome-2)] shadow-[0_0_14px_var(--chrome-2)]"
      />
    </span>
  );
}

function ScrollPctReadout({
  scrollYProgress,
}: {
  scrollYProgress: ReturnType<typeof useScroll>["scrollYProgress"];
}) {
  const [scrollPct, setScrollPct] = useState(0);

  useMotionValueEvent(scrollYProgress, "change", (v) => {
    const next = Math.round(Math.max(0, Math.min(1, v)) * 100);
    setScrollPct((prev) => (prev === next ? prev : next));
  });

  return <span>Scroll {scrollPct}%</span>;
}

export function ExperienceTimeline({ figure = "02" }: { figure?: string } = {}) {
  const trackRef = useRef<HTMLDivElement>(null);
  const nodeRefs = useRef<(HTMLSpanElement | null)[]>([]);
  const heightRef = useRef(1);
  const stopsRef = useRef<number[]>([]);

  // Maintain GLB -> Freelance -> Rebenok chronological flow as requested
  const timeline = useMemo(() => workExperiences.map(parseTimelineEntry), []);

  const { scrollYProgress } = useScroll({
    target: trackRef,
    offset: ["start center", "end center"],
  });
  const progress = useSpring(scrollYProgress, {
    stiffness: 140,
    damping: 28,
    mass: 0.5,
  });
  const carY = useTransform(progress, (p) => p * heightRef.current);

  useLayoutEffect(() => {
    const track = trackRef.current;
    if (!track) return;
    const measure = () => {
      heightRef.current = track.offsetHeight;
      stopsRef.current = nodeRefs.current.map((n) =>
        n ? offsetWithin(n, track) + n.offsetHeight / 2 : Infinity
      );
      progress.set(progress.get() + 1e-6);
    };
    measure();
    document.fonts?.ready.then(measure);
    const ro = new ResizeObserver(measure);
    ro.observe(track);
    return () => ro.disconnect();
  }, [progress]);

  return (
    <Section id="experience" className="pt-0 overflow-x-clip">
      <div className="flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
        <SectionHeading
          eyebrow="Work Experience"
          figure={figure}
          title="Work Experience"
          description="Professional experience across software internships, freelance client projects, and full-stack development."
        />
        <span className="inline-flex self-start items-center gap-2 rounded-lg border border-dashed border-ink/25 bg-paper-tint/60 px-3.5 py-2 font-mono text-[0.7rem] uppercase tracking-[0.14em] text-ink-soft sm:self-end">
          Scroll to roll along ↓
        </span>
      </div>

      {/* Interactive Highway Timeline Track */}
      <div
        ref={trackRef}
        className="relative mt-14 pt-20 pb-28 lg:mt-20 lg:pt-24 lg:pb-32"
      >
        {/* Center Vertical Dashed Road Line (Left at 24px on mobile/tablet, 50% center on desktop) */}
        <div
          aria-hidden="true"
          className="absolute inset-y-0 left-[24px] w-[2px] -ml-px lg:left-1/2"
          style={{
            backgroundImage:
              "linear-gradient(to bottom, color-mix(in oklab, var(--color-ink) 26%, transparent) 60%, transparent 0)",
            backgroundSize: "2px 10px",
          }}
        >
          {/* Highlighted Chrome Track Trail behind the car */}
          <motion.div
            style={{ scaleY: progress, originY: 0 }}
            className="absolute inset-0 bg-gradient-to-b from-[var(--chrome-2)] via-[var(--chrome-1)] to-[var(--chrome-3)] will-change-transform"
          />
        </div>

        {/* Starting Cap */}
        <div
          aria-hidden="true"
          className="absolute -top-1.5 left-[24px] -ml-1.5 flex items-center gap-6 lg:left-1/2 lg:gap-14"
        >
          <span className="relative size-3 rounded-full border-2 border-ink bg-paper">
            <span className="absolute right-full top-1/2 -mt-px h-[2px] w-4 bg-ink lg:w-12" />
          </span>
          <span className="font-mono text-[0.7rem] font-semibold uppercase tracking-[0.16em] text-[var(--chrome-2)] whitespace-nowrap">
            Drop in · {timeline[0]?.year ?? "2026"}
          </span>
        </div>

        {/* Equal-Gap Highway Rows: Alternating Left / Right on Desktop, Uniform Left Rail on Mobile & Tablet */}
        <div className="relative flex flex-col gap-12 lg:gap-14">
          {timeline.map((exp, i) => {
            const isLeft = i % 2 === 0;
            const isCurrent = Boolean(exp.current);

            return (
              <div
                key={exp.company}
                className="group relative grid grid-cols-[48px_minmax(0,1fr)] items-center gap-x-4 lg:grid-cols-[minmax(0,1fr)_128px_minmax(0,1fr)] lg:gap-x-0"
              >
                {/* Diamond Stop Node Dead Center on the Highway Column */}
                <div className="col-start-1 row-start-1 flex items-center justify-center lg:col-start-2">
                  <RoadStopNode
                    index={i}
                    isCurrent={isCurrent}
                    y={carY}
                    stopsRef={stopsRef}
                    nodeRef={(el) => {
                      nodeRefs.current[i] = el;
                    }}
                  />
                </div>

                {/* Card Container */}
                <div
                  className={`relative col-start-2 row-start-1 min-w-0 ${
                    isLeft
                      ? "lg:col-start-1 lg:justify-self-end lg:w-full lg:max-w-[530px]"
                      : "lg:col-start-3 lg:justify-self-start lg:w-full lg:max-w-[530px]"
                  }`}
                >
                  {/* Dashed Connector Arm from Card to Diamond Stop */}
                  <span
                    aria-hidden="true"
                    className={`pointer-events-none absolute top-1/2 hidden w-[33px] -translate-y-1/2 border-t border-dashed border-ink/30 transition-colors duration-300 group-hover:border-[var(--chrome-2)] lg:block ${
                      isLeft ? "-right-[33px]" : "-left-[33px]"
                    }`}
                  />
                  <span
                    aria-hidden="true"
                    className="pointer-events-none absolute -left-[14px] top-1/2 w-[14px] -translate-y-1/2 border-t border-dashed border-ink/30 lg:hidden"
                  />

                  <motion.article
                    initial={{ opacity: 0, y: 24 }}
                    whileInView={{ opacity: 1, y: 0 }}
                    viewport={{ once: true, margin: "-60px" }}
                    transition={{ duration: 0.7, ease: EASE }}
                  >
                    {/* Outlined Year + Tilted Badge */}
                    <div className="mb-3 flex items-end justify-between gap-3">
                      <span
                        className="font-display text-[clamp(2.4rem,9vw,4.2rem)] font-bold leading-[0.82] tracking-[-0.05em] text-transparent transition-colors duration-300"
                        style={{
                          WebkitTextStroke:
                            "1.5px color-mix(in oklab, var(--color-ink) 28%, transparent)",
                        }}
                      >
                        {exp.year}
                      </span>

                      <span
                        className={`mb-1 -rotate-2 rounded-sm px-2.5 py-1 font-mono text-[0.64rem] font-bold uppercase tracking-[0.12em] shadow-sm transition-transform duration-300 group-hover:rotate-1 group-hover:-translate-y-0.5 ${
                          isCurrent
                            ? "bg-gradient-to-r from-[var(--chrome-2)] to-[var(--chrome-3)] text-slate-950"
                            : "bg-ink text-paper"
                        }`}
                      >
                        {exp.badge ?? "Experience"}
                      </span>
                    </div>

                    {/* Company + Role Header */}
                    <div className="relative flex items-start justify-between gap-4 border-y border-ink/15 py-3.5">
                      <div>
                        <h3 className="font-display text-[clamp(1.25rem,2.4vw,1.65rem)] font-bold tracking-tight text-ink">
                          {exp.company}
                        </h3>
                        <p className="mt-1 font-mono text-[0.78rem] text-ink-soft">
                          {exp.role}
                        </p>
                      </div>

                      <div className="flex shrink-0 flex-col items-end font-mono text-[0.66rem] uppercase tracking-[0.1em] text-ink-soft">
                        <span>{exp.startLabel}</span>
                        {exp.ongoing ? (
                          <span className="mt-1 inline-flex items-center gap-1.5 font-bold text-[var(--chrome-2)]">
                            <span className="size-1.5 animate-pulse rounded-full bg-[var(--chrome-2)]" />
                            {exp.endLabel || "Present"}
                          </span>
                        ) : (
                          <span className="mt-1 text-ink-soft">
                            {exp.endLabel}
                          </span>
                        )}
                      </div>
                    </div>

                    {/* Experience Body Card */}
                    <div className="plate-tint relative mt-3.5 p-5 sm:p-6">
                      <p className="text-[0.95rem] leading-[1.7] text-ink-soft">
                        {exp.description}
                      </p>

                      <Rule className="my-4" />

                      <ul className="flex flex-wrap gap-2">
                        {exp.technologies.map((tech) => (
                          <li
                            key={tech}
                            className="rounded-md border border-ink/15 bg-paper/60 px-2.5 py-1 font-mono text-[0.66rem] font-semibold uppercase tracking-[0.08em] text-ink/85 transition-colors group-hover:border-[var(--chrome-2)]/40"
                          >
                            {tech}
                          </li>
                        ))}
                      </ul>
                    </div>
                  </motion.article>
                </div>
              </div>
            );
          })}
        </div>

        {/* End of Track Cap */}
        <div className="absolute -bottom-2 left-[24px] -ml-2 flex items-center gap-6 lg:left-1/2 lg:gap-12">
          <span className="relative size-4 rounded-full bg-[var(--chrome-2)]">
            <span className="absolute inset-0 animate-ping rounded-full border border-[var(--chrome-2)]" />
          </span>
          <div className="flex flex-col">
            <span className="font-display text-lg font-bold tracking-tight text-ink">
              Still rolling
            </span>
            <span className="font-mono text-[0.68rem] uppercase tracking-[0.14em] text-ink-soft">
              {timeline[timeline.length - 1]?.year ?? "2022"} → Present
            </span>
          </div>
        </div>

        {/* Scroll-Driven Moving Sports Car */}
        <CarRider y={carY} stopsRef={stopsRef} still={false} />
      </div>

      {/* Bottom Scroll Progress & Back to Top */}
      <div className="mt-4 flex items-center justify-between font-mono text-[0.68rem] uppercase tracking-[0.14em] text-ink-soft">
        <ScrollPctReadout scrollYProgress={scrollYProgress} />
        <button
          type="button"
          onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })}
          className="inline-flex items-center gap-1.5 transition-colors hover:text-ink"
        >
          Back to top <ArrowUp className="size-3.5" />
        </button>
      </div>
    </Section>
  );
}
