import {
  motion,
  useMotionValue,
  useMotionValueEvent,
  useScroll,
  useSpring,
  useTransform,
} from "motion/react";
import { ArrowUpRight } from "lucide-react";
import { Link } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import portrait from "@/assets/portrait-main.jpg";
import inkTexture from "@/assets/texture-ink.jpg";
import { Magnetic, RegMark, Rule } from "@/components/site/primitives";
import { aboutParagraphs, profile } from "@/data/portfolio";
import { VisitCounter } from "@/components/site/visit-counter";
import HeroSectionTextHover from "@/components/mage-ui/hero/hero-section-text-hover";
import versionData from "../../../version.json";

const index = [
  { k: "Role", v: "Full Stack Developer" },
  { k: "Availability", v: "Available for new projects" },
  { k: "Experience", v: "40+ projects · 14 clients" },
  { k: "Status", v: "Open to opportunities" },
];

const DESKTOP_QUERY =
  "(min-width: 1024px) and (pointer: fine) and (orientation: landscape)";

export function Hero() {
  const containerRef = useRef<HTMLElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const portraitWrapperRef = useRef<HTMLDivElement>(null);
  const cardRef = useRef<HTMLDivElement>(null);
  const mobileSlotRef = useRef<HTMLDivElement>(null);

  const [isDesktop, setIsDesktop] = useState<boolean>(() =>
    typeof window !== "undefined"
      ? window.matchMedia(DESKTOP_QUERY).matches
      : true
  );
  const [heroGone, setHeroGone] = useState(false);
  const [settled, setSettled] = useState(false);
  const [mobileSettled, setMobileSettled] = useState(false);

  const [aboutPose, setAboutPose] = useState({ x: 0, y: 0, scale: 1.0 });
  const [mobilePose, setMobilePose] = useState({ x: 0, y: 0, scale: 0.85 });
  const [frameBox, setFrameBox] = useState<{
    cx: number;
    cy: number;
    w: number;
    h: number;
    sideWidth: number;
    sideEdge: number;
  } | null>(null);

  useEffect(() => {
    const mq = window.matchMedia(DESKTOP_QUERY);
    const updateMode = () => setIsDesktop(mq.matches);
    updateMode();
    mq.addEventListener("change", updateMode);
    return () => mq.removeEventListener("change", updateMode);
  }, []);

  useEffect(() => {
    const measure = () => {
      if (!stageRef.current || !portraitWrapperRef.current || !cardRef.current)
        return;

      const stageRect = stageRef.current.getBoundingClientRect();
      const wrapRect = portraitWrapperRef.current.getBoundingClientRect();
      const cardW = cardRef.current.offsetWidth || 280;
      const cardH = cardRef.current.offsetHeight || 350;

      const currentCenterX = wrapRect.left - stageRect.left + wrapRect.width / 2;
      const currentCenterY = wrapRect.top - stageRect.top + wrapRect.height / 2;

      if (isDesktop) {
        const targetScale = Math.min(
          1.04,
          Math.max(0.84, (stageRect.height * 0.43) / cardH)
        );
        const settledW = cardW * targetScale;
        const settledH = cardH * targetScale;

        const targetCenterX = stageRect.width / 2;
        const targetCenterY = Math.min(
          stageRect.height * 0.50,
          stageRect.height - settledH / 2 - 54
        );
        const clampedCenterY = Math.max(122 + settledH / 2, targetCenterY);

        // Compute guaranteed non-overlapping column width on both sides of the portrait
        const containerW = Math.min(stageRect.width, 1344);
        const gutter = stageRect.width >= 1024 ? 56 : 32;
        const frameOuterHalfW = settledW / 2 + 12 + 34;
        const availableHalf = containerW / 2 - gutter;
        const sideWidth = Math.max(210, Math.floor(availableHalf - frameOuterHalfW));
        const sideEdge = Math.floor((stageRect.width - containerW) / 2 + gutter);

        setAboutPose({
          x: targetCenterX - currentCenterX,
          y: clampedCenterY - currentCenterY,
          scale: targetScale,
        });

        setFrameBox({
          cx: targetCenterX,
          cy: clampedCenterY,
          w: settledW,
          h: settledH,
          sideWidth,
          sideEdge,
        });
      } else {
        // Mobile & Tablet: morph portrait straight into the dead-center Phase 2 slot
        if (mobileSlotRef.current) {
          const slotRect = mobileSlotRef.current.getBoundingClientRect();
          const targetCenterX =
            slotRect.left - stageRect.left + slotRect.width / 2;
          const targetCenterY =
            slotRect.top - stageRect.top + slotRect.height / 2;
          const targetScale = slotRect.width / cardW;

          setMobilePose({
            x: targetCenterX - currentCenterX,
            y: targetCenterY - currentCenterY,
            scale: targetScale,
          });
        }
        setFrameBox(null);
      }
    };

    measure();
    document.fonts?.ready.then(measure);

    let lastW = window.innerWidth;
    const onResize = () => {
      if (!isDesktop && window.innerWidth === lastW) return;
      lastW = window.innerWidth;
      measure();
    };
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, [isDesktop]);

  const { scrollYProgress } = useScroll({
    target: containerRef,
    offset: ["start start", "end end"],
  });

  // Callback transforms guarantee deterministic updates with motion@12 across fast/slow scrolls
  const heroOpacity = useTransform(scrollYProgress, (v) =>
    Math.max(0, Math.min(1, 1 - v / 0.24))
  );
  const heroInkOpacity = useTransform(heroOpacity, (o) => o * 0.14);
  const heroHeadingY = useTransform(scrollYProgress, (v) => {
    const t = Math.max(0, Math.min(1, v / 0.25));
    return `${-32 * t}%`;
  });

  const imgX = useTransform(scrollYProgress, (v) => {
    const t = Math.max(0, Math.min(1, (v - 0.16) / 0.56));
    return aboutPose.x * t;
  });
  const imgY = useTransform(scrollYProgress, (v) => {
    const t = Math.max(0, Math.min(1, (v - 0.16) / 0.56));
    return aboutPose.y * t;
  });
  const imgScale = useTransform(scrollYProgress, (v) => {
    const t = Math.max(0, Math.min(1, (v - 0.16) / 0.56));
    return 1 + (aboutPose.scale - 1) * t;
  });
  const imgTilt = useTransform(scrollYProgress, (v) => {
    const t = Math.max(0, Math.min(1, (v - 0.16) / 0.56));
    return 1.6 * (1 - t);
  });
  const rotateY = useTransform(scrollYProgress, (v) => {
    const t = Math.max(0, Math.min(1, (v - 0.14) / 0.62));
    return 180 * t;
  });
  const frontOpacity = useTransform(rotateY, (r) => (r < 90 ? 1 : 0));
  const backOpacity = useTransform(rotateY, (r) => (r < 90 ? 0 : 1));

  // Strictly non-overlapping: Phase 1 hits 0 at 0.24 & hides at >=0.26; Phase 2 begins at 0.42
  const aboutOpacity = useTransform(scrollYProgress, (v) =>
    Math.max(0, Math.min(1, (v - 0.42) / 0.28))
  );
  const aboutY = useTransform(scrollYProgress, (v) => {
    const t = Math.max(0, Math.min(1, (v - 0.42) / 0.28));
    return 28 * (1 - t);
  });

  const lastP = useRef(0);
  useMotionValueEvent(scrollYProgress, "change", (v) => {
    const up = v < lastP.current;
    lastP.current = v;

    if (isDesktop) {
      const nextGone = v >= 0.26;
      if (nextGone !== heroGone) setHeroGone(nextGone);
      const nextSettled = v >= 0.44;
      if (nextSettled !== settled) setSettled(nextSettled);
    } else {
      if (v < 0.04 || (up && v < 0.85)) {
        if (mobileSettled) setMobileSettled(false);
      } else if (!up && v > 0.07) {
        if (!mobileSettled) setMobileSettled(true);
      }
    }
  });

  // Magnetic subtle pull on Desktop once portrait has settled
  const magX = useMotionValue(0);
  const magY = useMotionValue(0);
  const pullX = useSpring(magX, { stiffness: 140, damping: 16, mass: 0.6 });
  const pullY = useSpring(magY, { stiffness: 140, damping: 16, mass: 0.6 });

  const releaseMagnet = () => {
    magX.set(0);
    magY.set(0);
  };

  const handleStagePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isDesktop || e.pointerType === "touch" || !cardRef.current) return;
    if (scrollYProgress.get() < 0.72) return releaseMagnet();
    const r = cardRef.current.getBoundingClientRect();
    const dx = e.clientX - (r.left + r.width / 2);
    const dy = e.clientY - (r.top + r.height / 2);
    const inside =
      Math.abs(dx) < r.width / 2 + 12 && Math.abs(dy) < r.height / 2 + 12;
    if (!inside) return releaseMagnet();
    const max = 14;
    magX.set(Math.max(-max, Math.min(max, dx * 0.07)));
    magY.set(Math.max(-max, Math.min(max, dy * 0.07)));
  };

  return (
    <header
      ref={containerRef}
      id="top"
      className={
        isDesktop
          ? "relative z-10 h-[230vh] w-full overflow-x-clip"
          : "relative z-10 h-[165vh] w-full overflow-x-clip"
      }
    >
      <div
        key={isDesktop ? "desktop-stage" : "mobile-stage"}
        ref={stageRef}
        onPointerMove={handleStagePointerMove}
        onPointerLeave={releaseMagnet}
        className="sticky top-0 flex h-[100svh] w-full flex-col justify-start overflow-hidden pt-22 pb-6 sm:pt-26 lg:justify-center lg:pt-28 lg:pb-3 [perspective:1400px]"
      >
        <div aria-hidden className="board pointer-events-none absolute inset-0" />

        {/* Torn ink strip belongs strictly to Phase 1 Hero so it clears cleanly before Phase 2 */}
        {isDesktop ? (
          <motion.img
            aria-hidden
            src={inkTexture}
            alt=""
            width={1280}
            height={912}
            style={{ opacity: heroInkOpacity }}
            className={`pointer-events-none absolute -left-40 top-[42%] hidden w-[34rem] rotate-[-8deg] mix-blend-screen [filter:invert(1)_hue-rotate(210deg)_saturate(1.6)_blur(1px)] lg:block ${
              heroGone ? "invisible" : ""
            }`}
          />
        ) : null}

        <div className="relative mx-auto w-full max-w-[84rem] px-5 sm:px-8 lg:px-14">
          {/* Masthead */}
          <motion.div
            {...(isDesktop
              ? {
                  style: {
                    y: heroHeadingY,
                    opacity: heroOpacity,
                  },
                }
              : {})}
            className={
              isDesktop
                ? heroGone
                  ? "pointer-events-none invisible"
                  : ""
                : `transition-all duration-300 ${
                    mobileSettled
                      ? "pointer-events-none invisible -translate-y-4 opacity-0"
                      : "opacity-100"
                  }`
            }
          >
            <div className="flex items-baseline justify-between gap-6">
              <span className="label">
                Portfolio · 2026 Edition · v{versionData.version}
              </span>
              <span className="caption hidden tracking-[0.2em] sm:block">
                Full Stack Developer
              </span>
            </div>
            <Rule className="mt-2" />
          </motion.div>

          {/* Main Grid: Name + Bio (left) | Portrait (right) */}
          <div className="relative mt-4 grid items-start gap-5 sm:mt-6 lg:mt-4 lg:grid-cols-12 lg:items-center lg:gap-6">
            {/* Hero Name + Tagline */}
            <motion.div
              {...(isDesktop
                ? {
                    style: {
                      y: heroHeadingY,
                      opacity: heroOpacity,
                    },
                  }
                : {})}
              className={`lg:col-span-8 ${
                isDesktop
                  ? heroGone
                    ? "pointer-events-none invisible"
                    : ""
                  : `transition-all duration-300 ${
                      mobileSettled
                        ? "pointer-events-none invisible -translate-y-8 opacity-0"
                        : "opacity-100"
                    }`
              }`}
            >
              <motion.p
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                transition={{ duration: 0.8, delay: 0.1 }}
                className="label"
              >
                Full Stack Developer · UI Engineer
              </motion.p>

              <h1 className="mt-3 text-[clamp(2.9rem,12vw,9.6rem)] leading-[0.86] sm:mt-4">
                <HeroSectionTextHover
                  first={
                    <span className="editorial-mask block">
                      <motion.span
                        initial={{ y: "110%" }}
                        animate={{ y: 0 }}
                        transition={{ duration: 1.0, ease: [0.16, 1, 0.3, 1] }}
                        className="block"
                      >
                        Chetan
                      </motion.span>
                    </span>
                  }
                  second={
                    <span className="editorial-mask block">
                      <motion.span
                        initial={{ y: "110%" }}
                        animate={{ y: 0 }}
                        transition={{
                          duration: 1.0,
                          delay: 0.14,
                          ease: [0.16, 1, 0.3, 1],
                        }}
                        className="chrome-text -ml-[0.02em] block italic"
                      >
                        Prajapat
                      </motion.span>
                    </span>
                  }
                />
              </h1>

              <motion.div
                initial={{ opacity: 0, y: 16 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{
                  duration: 0.85,
                  delay: 0.3,
                  ease: [0.16, 1, 0.3, 1],
                }}
                className="mt-4 max-w-md sm:mt-6 lg:mt-4"
              >
                <p className="text-[0.9rem] leading-[1.65] text-ink-soft sm:text-[1.02rem] sm:leading-[1.75]">
                  I build modern, responsive, and high-performance websites and
                  web applications. Clean code, intuitive design, and reliable
                  backend engineering.
                </p>

                <div className="mt-4 flex flex-wrap items-center gap-3 sm:mt-4">
                  <Magnetic strength={10}>
                    <Link to="/contact" className="press-btn">
                      Get in Touch{" "}
                      <ArrowUpRight className="size-3.5" strokeWidth={1.5} />
                    </Link>
                  </Magnetic>
                </div>
              </motion.div>
            </motion.div>

            {/* Animated Morphing Portrait Card */}
            <div className="relative lg:col-span-4">
              <div
                ref={portraitWrapperRef}
                className="relative mx-auto w-[11.5rem] sm:w-[14.5rem] lg:ml-auto lg:mr-0 lg:w-[19.5rem]"
              >
                <motion.div
                  {...(isDesktop
                    ? {
                        style: {
                          x: pullX,
                          y: pullY,
                          transformStyle: "preserve-3d" as const,
                        },
                      }
                    : {})}
                >
                  <motion.div
                    ref={cardRef}
                    initial={{ opacity: 0, y: 24, rotate: 3 }}
                    animate={
                      isDesktop
                        ? { opacity: 1, y: 0, rotate: 1.6 }
                        : {
                            opacity: 1,
                            x: mobileSettled ? mobilePose.x : 0,
                            y: mobileSettled ? mobilePose.y : 0,
                            scale: mobileSettled ? mobilePose.scale : 1,
                            rotate: mobileSettled ? 0 : 1.4,
                          }
                    }
                    transition={{
                      duration: isDesktop ? 1.0 : 0.52,
                      delay: isDesktop ? 0.2 : 0,
                      ease: [0.22, 1, 0.36, 1],
                    }}
                    {...(isDesktop
                      ? {
                          style: {
                            x: imgX,
                            y: imgY,
                            scale: imgScale,
                            rotate: imgTilt,
                            rotateY,
                            transformStyle: "preserve-3d" as const,
                          },
                        }
                      : {})}
                    className="relative z-20 will-change-transform"
                  >
                    {isDesktop ? (
                      <div className="relative aspect-[4/5] w-full [transform-style:preserve-3d]">
                        {/* Front Monochrome Editorial Print */}
                        <motion.figure
                          style={{ opacity: frontOpacity }}
                          className="plate card-depth absolute inset-0 p-2.5 [backface-visibility:hidden]"
                        >
                          <div className="h-[calc(100%-2rem)] overflow-hidden rounded-[calc(var(--radius-lg)-6px)]">
                            <img
                              src={portrait}
                              alt="Portrait of Chetan Prajapat, full stack developer"
                              width={1024}
                              height={1280}
                              className="h-full w-full object-cover grayscale contrast-110"
                            />
                          </div>
                          <figcaption className="mt-2.5 flex items-baseline justify-between gap-3 px-0.5 pb-0.5">
                            <span className="caption">Chetan Prajapat</span>
                            <span className="caption tracking-[0.2em]">
                              Fig. 01
                            </span>
                          </figcaption>
                        </motion.figure>

                        {/* Back Full-Color Portrait after 180-deg flip */}
                        <motion.figure
                          style={{ opacity: backOpacity, rotateY: 180 }}
                          className="plate card-depth absolute inset-0 p-2.5 [backface-visibility:hidden]"
                        >
                          <div className="h-[calc(100%-2rem)] overflow-hidden rounded-[calc(var(--radius-lg)-6px)]">
                            <img
                              src={portrait}
                              alt="Portrait of Chetan Prajapat in full color"
                              width={1024}
                              height={1280}
                              className="duotone h-full w-full object-cover transition-transform duration-700 ease-[cubic-bezier(0.16,1,0.3,1)] hover:scale-[1.03]"
                            />
                          </div>
                          <figcaption className="mt-2.5 flex items-baseline justify-between gap-3 px-0.5 pb-0.5">
                            <span className="caption">Chetan Prajapat</span>
                            <span className="caption tracking-[0.2em]">
                              Fig. 02
                            </span>
                          </figcaption>
                        </motion.figure>
                      </div>
                    ) : (
                      /* Mobile / Tablet: Smooth Photo-Developing Grayscale -> Color Crossfade */
                      <figure className="plate card-depth relative aspect-[4/5] p-2">
                        <div className="relative h-[calc(100%-1.5rem)] overflow-hidden rounded-[calc(var(--radius-lg)-6px)]">
                          <img
                            src={portrait}
                            alt="Portrait of Chetan Prajapat"
                            width={1024}
                            height={1280}
                            className="duotone h-full w-full object-cover"
                          />
                          <img
                            src={portrait}
                            alt=""
                            aria-hidden="true"
                            className={`absolute inset-0 h-full w-full object-cover grayscale contrast-110 transition-opacity duration-500 ${
                              mobileSettled ? "opacity-0" : "opacity-100"
                            }`}
                          />
                        </div>
                        <figcaption className="mt-1.5 flex items-baseline justify-between gap-2 px-0.5">
                          <span className="caption text-[0.6rem]">
                            Chetan Prajapat
                          </span>
                          <span className="caption text-[0.6rem] tracking-[0.16em]">
                            {mobileSettled ? "Fig. 02" : "Fig. 01"}
                          </span>
                        </figcaption>
                      </figure>
                    )}
                  </motion.div>
                </motion.div>

                <motion.div
                  {...(isDesktop ? { style: { opacity: heroOpacity } } : {})}
                  className={
                    isDesktop
                      ? heroGone
                        ? "pointer-events-none invisible"
                        : ""
                      : mobileSettled
                        ? "pointer-events-none invisible opacity-0"
                        : ""
                  }
                >
                  <RegMark className="absolute -left-6 top-1/2 hidden lg:block" />
                </motion.div>
              </div>
            </div>
          </div>

          {/* Colophon Index + Email (Hero Phase 1 only) */}
          <motion.div
            {...(isDesktop
              ? {
                  style: {
                    y: heroHeadingY,
                    opacity: heroOpacity,
                  },
                }
              : {})}
            className={`mt-5 hidden sm:block lg:mt-4 ${
              isDesktop
                ? heroGone
                  ? "pointer-events-none invisible"
                  : ""
                : `transition-all duration-300 ${
                    mobileSettled
                      ? "pointer-events-none invisible -translate-y-6 opacity-0"
                      : "opacity-100"
                  }`
            }`}
          >
            <Rule />
            <dl className="grid grid-cols-2 gap-x-6 lg:grid-cols-4 lg:gap-x-8">
              {index.map((row, i) => (
                <motion.div
                  key={row.k}
                  initial={{ opacity: 0, y: 14 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{
                    duration: 0.65,
                    delay: 0.45 + i * 0.07,
                    ease: [0.16, 1, 0.3, 1],
                  }}
                  className="py-2.5 lg:py-2.5"
                >
                  <dt className="label">{row.k}</dt>
                  <dd className="mt-1.5 font-mono text-[0.76rem] tracking-tight text-ink">
                    {row.v}
                  </dd>
                </motion.div>
              ))}
            </dl>
            <Rule delay={0.2} />

            <p className="caption mt-2.5 hidden lg:block">
              Available for freelance projects and full-time opportunities ·{" "}
              {profile.email}
            </p>
          </motion.div>
        </div>

        {/* ================= PHASE 2: SETTLED ABOUT PORTRAIT STAGE (DESKTOP) ================= */}
        {isDesktop && frameBox && (
          <>
            {/* Crisp Architectural Hairline Frame around centered settled portrait */}
            <motion.div
              aria-hidden
              style={{ opacity: aboutOpacity }}
              className="pointer-events-none absolute inset-0 z-10"
            >
              <div
                className="absolute border border-ink/20"
                style={{
                  left: frameBox.cx - frameBox.w / 2 - 12,
                  top: frameBox.cy - frameBox.h / 2 - 12,
                  width: frameBox.w + 24,
                  height: frameBox.h + 24,
                }}
              >
                <span className="absolute -left-[3px] -top-[3px] size-1.5 border-l border-t border-[var(--chrome-2)]" />
                <span className="absolute -bottom-[3px] -right-[3px] size-1.5 border-b border-r border-[var(--chrome-2)]" />
              </div>
            </motion.div>

            {/* Settled Desktop Copy (band rules align right above each text column cleanly) */}
            <motion.div
              style={{
                opacity: aboutOpacity,
                y: aboutY,
                pointerEvents: settled ? ("auto" as const) : ("none" as const),
              }}
              className="pointer-events-none absolute inset-0 z-10"
            >
              <h2
                className="absolute top-[13%] font-display text-[4.5rem] font-bold leading-none tracking-tight text-ink"
                style={{ left: frameBox.sideEdge }}
              >
                Hey!
              </h2>

              <div
                className="pointer-events-auto absolute bottom-[10%] flex flex-col gap-4"
                style={{
                  left: frameBox.sideEdge,
                  width: frameBox.sideWidth,
                }}
              >
                {/* Architectural wing hairline sitting strictly ABOVE left bio text */}
                <div
                  aria-hidden
                  className="pointer-events-none relative mb-1 h-px"
                  style={{
                    left: -frameBox.sideEdge,
                    width: Math.max(0, frameBox.cx - frameBox.w / 2 - 12),
                  }}
                >
                  <div className="h-full w-full bg-gradient-to-r from-transparent via-ink/20 to-ink/35" />
                  <span className="absolute -right-[3px] top-1/2 size-1.5 -translate-y-1/2 rotate-45 border border-ink/40 bg-paper" />
                </div>

                <span className="label !tracking-[0.22em] text-[var(--chrome-2)]">
                  02 / Introduction
                </span>

                <p className="font-display text-[1.42rem] font-semibold leading-[1.32] tracking-[-0.025em] text-ink">
                  <span className="font-medium text-ink-soft">I&apos;m </span>
                  <span className="font-bold text-ink">Chetan Prajapat</span>
                  <span className="font-medium text-ink-soft">, a </span>
                  <span className="chrome-text italic font-bold">
                    Full Stack Developer
                  </span>{" "}
                  building modern, scalable web products.
                </p>
                <VisitCounter active={settled} />
              </div>

              <div
                className="pointer-events-auto absolute bottom-[10%] flex flex-col gap-3.5"
                style={{
                  right: frameBox.sideEdge,
                  width: frameBox.sideWidth,
                }}
              >
                {/* Architectural wing hairline sitting strictly ABOVE right bio text */}
                <div
                  aria-hidden
                  className="pointer-events-none relative mb-1 h-px"
                  style={{
                    width: Math.max(0, frameBox.cx - frameBox.w / 2 - 12),
                    left:
                      frameBox.sideWidth +
                      frameBox.sideEdge -
                      Math.max(0, frameBox.cx - frameBox.w / 2 - 12),
                  }}
                >
                  <span className="absolute -left-[3px] top-1/2 size-1.5 -translate-y-1/2 rotate-45 border border-ink/40 bg-paper" />
                  <div className="h-full w-full bg-gradient-to-l from-transparent via-ink/20 to-ink/35" />
                </div>

                <p className="text-[0.95rem] leading-[1.7] text-ink-soft">
                  {aboutParagraphs[0]}
                </p>
                <p className="text-[0.95rem] leading-[1.7] text-ink-soft">
                  {aboutParagraphs[1]}
                </p>
                <div className="mt-1">
                  <Link to="/contact" className="press-btn-outline">
                    Get in Touch{" "}
                    <ArrowUpRight className="size-3.5" strokeWidth={1.5} />
                  </Link>
                </div>
              </div>
            </motion.div>
          </>
        )}

        {/* ================= PHASE 2: SETTLED ABOUT STAGE (MOBILE & TABLET — CENTERED PORTRAIT) ================= */}
        {!isDesktop && (
          <div
            className={`absolute inset-0 z-10 flex flex-col items-center justify-center px-4 pt-20 pb-6 text-center transition-opacity duration-500 sm:px-8 sm:pt-24 ${
              mobileSettled
                ? "pointer-events-auto opacity-100 delay-100"
                : "pointer-events-none invisible opacity-0"
            }`}
          >
            <h2
              className={`font-display text-[2.5rem] font-bold leading-none tracking-tight text-ink transition-transform duration-500 sm:text-[3.5rem] ${
                mobileSettled ? "translate-y-0" : "-translate-y-3"
              }`}
            >
              Hey!
            </h2>

            {/* Measured Centered Portrait Landing Frame + Crisp Wing Rules */}
            <div className="relative my-3.5 flex w-full items-center justify-center sm:my-5">
              <span
                aria-hidden="true"
                className="pointer-events-none h-px flex-1 bg-gradient-to-r from-transparent via-ink/20 to-ink/35"
              />
              <div
                ref={mobileSlotRef}
                aria-hidden="true"
                className="relative mx-3 aspect-[4/5] w-[9.75rem] shrink-0 border border-ink/20 sm:mx-5 sm:w-[13rem] md:w-[15rem]"
              >
                <span className="absolute -left-[3px] -top-[3px] size-1.5 border-l border-t border-[var(--chrome-2)]" />
                <span className="absolute -bottom-[3px] -right-[3px] size-1.5 border-b border-r border-[var(--chrome-2)]" />
              </div>
              <span
                aria-hidden="true"
                className="pointer-events-none h-px flex-1 bg-gradient-to-l from-transparent via-ink/20 to-ink/35"
              />
            </div>

            <div
              className={`max-w-md space-y-2.5 transition-all duration-500 sm:max-w-lg sm:space-y-3 ${
                mobileSettled ? "translate-y-0" : "translate-y-4"
              }`}
            >
              <p className="font-display text-[1.08rem] font-semibold leading-[1.32] tracking-[-0.02em] text-ink sm:text-[1.35rem]">
                <span className="font-medium text-ink-soft">I&apos;m </span>
                <span className="font-bold text-ink">Chetan Prajapat</span>
                <span className="font-medium text-ink-soft">, a </span>
                <span className="chrome-text italic font-bold">
                  Full Stack Developer
                </span>{" "}
                building modern, scalable web products.
              </p>
              <p className="hidden text-[0.86rem] leading-[1.6] text-ink-soft min-[380px]:block sm:text-[0.96rem]">
                {aboutParagraphs[0]}
              </p>
              <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1.5 sm:gap-3 sm:pt-2">
                <Link to="/contact" className="press-btn-outline">
                  Get in Touch{" "}
                  <ArrowUpRight className="size-3.5" strokeWidth={1.5} />
                </Link>
                <VisitCounter active={mobileSettled} />
              </div>
            </div>
          </div>
        )}
      </div>
    </header>
  );
}
