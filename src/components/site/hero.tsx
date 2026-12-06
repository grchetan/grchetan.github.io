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

function HeroMasthead() {
  return (
    <>
      <div className="flex items-baseline justify-between gap-6">
        <span className="label">
          Portfolio · 2026 Edition · v{versionData.version}
        </span>
        <span className="caption hidden tracking-[0.2em] sm:block">
          Full Stack Developer
        </span>
      </div>
      <Rule className="mt-2" />
    </>
  );
}

function HeroHeadline() {
  return (
    <>
      <motion.p
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ duration: 0.7, delay: 0.08 }}
        className="label"
      >
        Full Stack Developer · UI Engineer
      </motion.p>

      <h1 className="mt-2.5 text-[clamp(2.75rem,11.5vw,9.6rem)] leading-[0.86] sm:mt-4">
        <HeroSectionTextHover
          first={
            <span className="editorial-mask block">
              <motion.span
                initial={{ y: "110%" }}
                animate={{ y: 0 }}
                transition={{ duration: 0.9, ease: [0.16, 1, 0.3, 1] }}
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
                  duration: 0.9,
                  delay: 0.12,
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
    </>
  );
}

function HeroBioAndCta() {
  return (
    <motion.div
      initial={{ opacity: 0, y: 14 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{
        duration: 0.75,
        delay: 0.24,
        ease: [0.16, 1, 0.3, 1],
      }}
    >
      <p className="text-[0.88rem] leading-[1.6] text-ink-soft sm:text-[1.02rem] sm:leading-[1.75]">
        I build modern, responsive, and high-performance websites and web
        applications. Clean code, intuitive design, and reliable backend
        engineering.
      </p>

      <div className="mt-3.5 flex flex-wrap items-center justify-center gap-3 lg:mt-4 lg:justify-start">
        <Magnetic strength={10}>
          <Link to="/contact" className="press-btn">
            Get in Touch{" "}
            <ArrowUpRight className="size-3.5" strokeWidth={1.5} />
          </Link>
        </Magnetic>
      </div>
    </motion.div>
  );
}

function HeroColophon() {
  return (
    <>
      <Rule />
      <dl className="grid grid-cols-2 gap-x-6 lg:grid-cols-4 lg:gap-x-8">
        {index.map((row, i) => (
          <motion.div
            key={row.k}
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{
              duration: 0.65,
              delay: 0.4 + i * 0.06,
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
    </>
  );
}

function DesktopHero() {
  const containerRef = useRef<HTMLElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const portraitWrapperRef = useRef<HTMLDivElement>(null);
  const cardRef = useRef<HTMLDivElement>(null);

  const [heroGone, setHeroGone] = useState(false);
  const [settled, setSettled] = useState(false);

  const [aboutPose, setAboutPose] = useState({ x: 0, y: 0, scale: 1.0 });
  const [frameBox, setFrameBox] = useState<{
    cx: number;
    cy: number;
    w: number;
    h: number;
    sideWidth: number;
    sideEdge: number;
  } | null>(null);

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

      const targetScale = Math.min(
        1.04,
        Math.max(0.84, (stageRect.height * 0.43) / cardH)
      );
      const settledW = cardW * targetScale;
      const settledH = cardH * targetScale;

      const targetCenterX = stageRect.width / 2;
      const targetCenterY = Math.min(
        stageRect.height * 0.5,
        stageRect.height - settledH / 2 - 54
      );
      const clampedCenterY = Math.max(122 + settledH / 2, targetCenterY);

      const containerW = Math.min(stageRect.width, 1344);
      const gutter = stageRect.width >= 1024 ? 56 : 32;
      const frameOuterHalfW = settledW / 2 + 12 + 34;
      const availableHalf = containerW / 2 - gutter;
      const sideWidth = Math.max(
        210,
        Math.floor(availableHalf - frameOuterHalfW)
      );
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
    };

    const rafMeasure = () => requestAnimationFrame(measure);
    measure();
    document.fonts?.ready.then(rafMeasure);

    const ro = new ResizeObserver(rafMeasure);
    if (stageRef.current) ro.observe(stageRef.current);
    window.addEventListener("resize", rafMeasure, { passive: true });
    return () => {
      ro.disconnect();
      window.removeEventListener("resize", rafMeasure);
    };
  }, []);

  const { scrollYProgress } = useScroll({
    target: containerRef,
    offset: ["start start", "end end"],
  });

  // Smooth scroll progress for desktop scrubbing so steppy mouse wheels still glide silky
  const desktopProgress = useSpring(scrollYProgress, {
    stiffness: 260,
    damping: 32,
    mass: 0.25,
    restDelta: 0.0005,
  });

  const heroOpacity = useTransform(desktopProgress, (v) =>
    Math.max(0, Math.min(1, 1 - v / 0.24))
  );
  const heroInkOpacity = useTransform(heroOpacity, (o) => o * 0.14);
  const heroHeadingY = useTransform(desktopProgress, (v) => {
    const t = Math.max(0, Math.min(1, v / 0.25));
    return `${-32 * t}%`;
  });

  const imgX = useTransform(desktopProgress, (v) => {
    const t = Math.max(0, Math.min(1, (v - 0.16) / 0.56));
    return aboutPose.x * t;
  });
  const imgY = useTransform(desktopProgress, (v) => {
    const t = Math.max(0, Math.min(1, (v - 0.16) / 0.56));
    return aboutPose.y * t;
  });
  const imgScale = useTransform(desktopProgress, (v) => {
    const t = Math.max(0, Math.min(1, (v - 0.16) / 0.56));
    return 1 + (aboutPose.scale - 1) * t;
  });
  const imgTilt = useTransform(desktopProgress, (v) => {
    const t = Math.max(0, Math.min(1, (v - 0.16) / 0.56));
    return 1.6 * (1 - t);
  });
  const rotateY = useTransform(desktopProgress, (v) => {
    const t = Math.max(0, Math.min(1, (v - 0.14) / 0.62));
    return 180 * t;
  });
  const frontOpacity = useTransform(rotateY, (r) => (r < 90 ? 1 : 0));
  const backOpacity = useTransform(rotateY, (r) => (r < 90 ? 0 : 1));

  // Strictly non-overlapping: Phase 1 hits 0 at 0.24 & hides at >=0.26; Phase 2 begins at 0.42
  const aboutOpacity = useTransform(desktopProgress, (v) =>
    Math.max(0, Math.min(1, (v - 0.42) / 0.28))
  );
  const aboutY = useTransform(desktopProgress, (v) => {
    const t = Math.max(0, Math.min(1, (v - 0.42) / 0.28));
    return 28 * (1 - t);
  });

  useMotionValueEvent(scrollYProgress, "change", (v) => {
    const nextGone = v >= 0.26;
    if (nextGone !== heroGone) setHeroGone(nextGone);
    const nextSettled = v >= 0.44;
    if (nextSettled !== settled) setSettled(nextSettled);
  });

  const magX = useMotionValue(0);
  const magY = useMotionValue(0);
  const pullX = useSpring(magX, { stiffness: 140, damping: 16, mass: 0.6 });
  const pullY = useSpring(magY, { stiffness: 140, damping: 16, mass: 0.6 });

  const releaseMagnet = () => {
    magX.set(0);
    magY.set(0);
  };

  const handleStagePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType === "touch" || !cardRef.current) return;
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

  const phase1VisibilityClass = heroGone ? "pointer-events-none invisible" : "";

  return (
    <header
      ref={containerRef}
      id="top"
      className="relative z-10 h-[230vh] w-full overflow-x-clip"
    >
      <div
        ref={stageRef}
        onPointerMove={handleStagePointerMove}
        onPointerLeave={releaseMagnet}
        className="sticky top-0 flex h-[100dvh] min-h-[100svh] w-full flex-col justify-center overflow-hidden pt-28 pb-3 [perspective:1400px]"
      >
        <div aria-hidden className="board pointer-events-none absolute inset-0" />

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

        <div className="relative mx-auto block w-full max-w-[84rem] px-14">
          <motion.div
            style={{ y: heroHeadingY, opacity: heroOpacity }}
            className={phase1VisibilityClass}
          >
            <HeroMasthead />
          </motion.div>

          <div className="relative mt-4 grid grid-cols-12 grid-rows-[auto_auto] items-center gap-x-6 gap-y-4">
            <motion.div
              style={{ y: heroHeadingY, opacity: heroOpacity }}
              className={`col-span-8 col-start-1 row-start-1 self-end ${phase1VisibilityClass}`}
            >
              <HeroHeadline />
            </motion.div>

            <motion.div
              style={{ y: heroHeadingY, opacity: heroOpacity }}
              className={`col-span-8 col-start-1 row-start-2 flex max-w-md flex-col items-start self-start text-left ${phase1VisibilityClass}`}
            >
              <HeroBioAndCta />
            </motion.div>

            <div className="relative col-span-4 col-start-9 row-span-2 row-start-1 self-center">
              <div
                ref={portraitWrapperRef}
                className="relative ml-auto mr-0 w-[19.5rem]"
              >
                <motion.div
                  style={{
                    x: pullX,
                    y: pullY,
                    transformStyle: "preserve-3d",
                  }}
                >
                  <motion.div
                    ref={cardRef}
                    initial={{ opacity: 0, y: 24, rotate: 3 }}
                    animate={{ opacity: 1, y: 0, rotate: 1.6 }}
                    transition={{
                      duration: 1.0,
                      delay: 0.2,
                      ease: [0.22, 1, 0.36, 1],
                    }}
                    style={{
                      x: imgX,
                      y: imgY,
                      scale: imgScale,
                      rotate: imgTilt,
                      rotateY,
                      transformStyle: "preserve-3d",
                    }}
                    className="relative z-20 will-change-transform"
                  >
                    <div className="relative aspect-[4/5] w-full [transform-style:preserve-3d]">
                      <motion.figure
                        style={{ opacity: frontOpacity }}
                        className="plate card-depth !backdrop-blur-none !bg-paper absolute inset-0 p-2.5 [backface-visibility:hidden]"
                      >
                        <div className="h-[calc(100%-2rem)] overflow-hidden rounded-[calc(var(--radius-lg)-6px)]">
                          <img
                            src={portrait}
                            alt="Portrait of Chetan Prajapat, full stack developer"
                            width={1024}
                            height={1280}
                            decoding="async"
                            fetchPriority="high"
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

                      <motion.figure
                        style={{ opacity: backOpacity, rotateY: 180 }}
                        className="plate card-depth !backdrop-blur-none !bg-paper absolute inset-0 p-2.5 [backface-visibility:hidden]"
                      >
                        <div className="h-[calc(100%-2rem)] overflow-hidden rounded-[calc(var(--radius-lg)-6px)]">
                          <img
                            src={portrait}
                            alt="Portrait of Chetan Prajapat in full color"
                            width={1024}
                            height={1280}
                            decoding="async"
                            className="duotone h-full w-full object-cover transition-transform duration-700 ease-[cubic-bezier(0.16,1,0.3,1)] hover:scale-[1.03]"
                          />
                        </div>
                        <figcaption className="mt-2.5 flex items-baseline justify-between gap-3 px-0.5 pb-0.5">
                          <span className="caption">Chetan Prajapat</span>
                        </figcaption>
                      </motion.figure>
                    </div>
                  </motion.div>
                </motion.div>

                <motion.div
                  style={{ opacity: heroOpacity }}
                  className={phase1VisibilityClass}
                >
                  <RegMark className="absolute -left-6 top-1/2 hidden lg:block" />
                </motion.div>
              </div>
            </div>
          </div>

          <motion.div
            style={{ y: heroHeadingY, opacity: heroOpacity }}
            className={`mt-4 block ${phase1VisibilityClass}`}
          >
            <HeroColophon />
          </motion.div>
        </div>

        {frameBox && (
          <>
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
      </div>
    </header>
  );
}

/**
 * Mobile / Tablet Hero:
 * - Static 100svh sticky stage eliminates iOS Safari 100dvh URL-bar resize reflows mid-swipe.
 * - Compact 132svh scroll runway removes the old ~840px frozen dead zone on iPhone 16.
 * - Zero JS useSpring / useTransform loops while scrolling; pure GPU CoreAnimation CSS morph.
 */
function MobileHero() {
  const containerRef = useRef<HTMLElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const portraitWrapperRef = useRef<HTMLDivElement>(null);
  const cardRef = useRef<HTMLDivElement>(null);
  const mobileSlotRef = useRef<HTMLDivElement>(null);
  const mobileSettledRef = useRef(false);
  const lastDimsRef = useRef({ w: 0, h: 0 });

  const [mobileCounterActive, setMobileCounterActive] = useState(false);

  useEffect(() => {
    const measure = (force = false) => {
      if (
        !stageRef.current ||
        !portraitWrapperRef.current ||
        !cardRef.current ||
        !mobileSlotRef.current
      ) {
        return;
      }

      const vw = window.innerWidth;
      const vh = window.innerHeight;
      // On iOS Safari, address-bar collapse changes innerHeight by ~60-90px during scroll.
      // Ignore minor height jitter unless width/orientation changed so touch scroll stays 0-reflow.
      if (
        !force &&
        lastDimsRef.current.w === vw &&
        Math.abs(lastDimsRef.current.h - vh) < 120
      ) {
        return;
      }
      lastDimsRef.current = { w: vw, h: vh };

      const stageRect = stageRef.current.getBoundingClientRect();
      const wrapRect = portraitWrapperRef.current.getBoundingClientRect();
      const slotRect = mobileSlotRef.current.getBoundingClientRect();
      const cardW = cardRef.current.offsetWidth || 168;

      const currentCenterX = wrapRect.left - stageRect.left + wrapRect.width / 2;
      const currentCenterY = wrapRect.top - stageRect.top + wrapRect.height / 2;
      const targetCenterX = slotRect.left - stageRect.left + slotRect.width / 2;
      const targetCenterY = slotRect.top - stageRect.top + slotRect.height / 2;
      const targetScale = slotRect.width / cardW;

      stageRef.current.style.setProperty(
        "--mx",
        `${(targetCenterX - currentCenterX).toFixed(2)}px`
      );
      stageRef.current.style.setProperty(
        "--my",
        `${(targetCenterY - currentCenterY).toFixed(2)}px`
      );
      stageRef.current.style.setProperty("--ms", `${targetScale.toFixed(4)}`);
    };

    const rafMeasure = () => requestAnimationFrame(() => measure(false));
    measure(true);
    document.fonts?.ready.then(() => requestAnimationFrame(() => measure(true)));

    const onOrientationChange = () =>
      requestAnimationFrame(() => measure(true));

    const ro = new ResizeObserver(rafMeasure);
    if (stageRef.current) ro.observe(stageRef.current);
    window.addEventListener("orientationchange", onOrientationChange, {
      passive: true,
    });

    return () => {
      ro.disconnect();
      window.removeEventListener("orientationchange", onOrientationChange);
    };
  }, []);

  const { scrollYProgress } = useScroll({
    target: containerRef,
    offset: ["start start", "end end"],
  });

  useMotionValueEvent(scrollYProgress, "change", (v) => {
    const el = containerRef.current;
    if (!el) return;
    if (!mobileSettledRef.current && v >= 0.12) {
      mobileSettledRef.current = true;
      el.setAttribute("data-settled", "true");
      setMobileCounterActive(true);
    } else if (mobileSettledRef.current && v <= 0.04) {
      mobileSettledRef.current = false;
      el.removeAttribute("data-settled");
      setMobileCounterActive(false);
    }
  });

  return (
    <header
      ref={containerRef}
      id="top"
      className="relative z-10 h-[132svh] w-full overflow-x-clip"
    >
      <div
        ref={stageRef}
        className="sticky top-0 flex h-[100svh] w-full flex-col justify-start overflow-hidden pt-[74px] pb-5 sm:pt-24 [perspective:1200px]"
      >
        <div aria-hidden className="board pointer-events-none absolute inset-0" />

        <div className="relative mx-auto flex w-full max-w-[84rem] flex-1 flex-col px-5 sm:px-8">
          <div className="hero-mobile-phase1">
            <HeroMasthead />
          </div>

          <div className="relative mt-3 flex flex-1 flex-col gap-3 sm:mt-5">
            <div className="hero-mobile-phase1 order-1">
              <HeroHeadline />
            </div>

            <div className="hero-mobile-phase1 order-3 mx-auto flex w-full max-w-md flex-col items-center text-center">
              <HeroBioAndCta />
            </div>

            <div className="order-2 relative my-auto py-1">
              <div
                ref={portraitWrapperRef}
                className="relative mx-auto w-[min(10.5rem,23svh)] sm:w-[13.5rem]"
              >
                <div ref={cardRef} className="hero-mobile-card relative z-20">
                  <figure className="plate card-depth !backdrop-blur-none !bg-paper relative aspect-[4/5] p-2">
                    <div className="relative h-[calc(100%-1.5rem)] overflow-hidden rounded-[calc(var(--radius-lg)-6px)]">
                      <img
                        src={portrait}
                        alt="Portrait of Chetan Prajapat"
                        width={1024}
                        height={1280}
                        decoding="async"
                        fetchPriority="high"
                        className="duotone h-full w-full object-cover [backface-visibility:hidden] [transform:translateZ(0)]"
                      />
                      <img
                        src={portrait}
                        alt=""
                        aria-hidden="true"
                        decoding="async"
                        fetchPriority="high"
                        className="hero-mobile-gray absolute inset-0 h-full w-full object-cover grayscale contrast-110"
                      />
                    </div>
                    <figcaption className="mt-1.5 flex items-baseline justify-between gap-2 px-0.5">
                      <span className="caption whitespace-nowrap text-[9.5px] sm:text-[0.65rem]">
                        Chetan Prajapat
                      </span>
                      <span className="hero-mobile-fig1 caption whitespace-nowrap text-[9.5px] tracking-[0.12em] sm:text-[0.65rem] sm:tracking-[0.16em]">
                        Fig. 01
                      </span>
                    </figcaption>
                  </figure>
                </div>
              </div>
            </div>
          </div>

          <div className="hero-mobile-phase1 mt-5 hidden sm:block">
            <HeroColophon />
          </div>
        </div>

        <div className="hero-mobile-phase2 absolute inset-0 z-10 flex flex-col items-center px-5 pt-[74px] pb-[4.25rem] text-center sm:px-8 sm:pt-[92px] sm:pb-14">
          <span className="label !tracking-[0.22em] text-[var(--chrome-2)]">
            02 / About Me
          </span>

          <h2 className="hero-mobile-copy mt-1 font-display text-[2.35rem] font-bold leading-none tracking-tight text-ink sm:mt-1.5 sm:text-[3.4rem]">
            Hey!
          </h2>

          <div className="relative mt-3 mb-2 flex w-full shrink-0 items-center justify-center sm:mt-5 sm:mb-4">
            <span
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-0 top-1/2 h-px bg-gradient-to-r from-transparent via-ink/15 to-transparent"
            />
            <div
              ref={mobileSlotRef}
              aria-hidden="true"
              className="relative aspect-[4/5] w-[min(10.25rem,23svh)] shrink-0 sm:w-[12.75rem] md:w-[14rem]"
            />
          </div>

          <div className="hero-mobile-copy mt-auto w-full max-w-sm space-y-3 pt-7 sm:max-w-lg sm:space-y-4 sm:pt-10">
            <p className="font-display text-[1.05rem] font-semibold leading-[1.38] tracking-[-0.02em] text-ink sm:text-[1.35rem]">
              <span className="font-medium text-ink-soft">I&apos;m </span>
              <span className="font-bold text-ink">Chetan Prajapat</span>
              <span className="font-medium text-ink-soft">, a </span>
              <span className="chrome-text italic font-bold">
                Full Stack Developer
              </span>{" "}
              building modern, scalable web products.
            </p>

            <p className="text-[0.84rem] leading-[1.62] text-ink-soft sm:text-[0.95rem]">
              {aboutParagraphs[0]}
            </p>

            <div className="flex flex-wrap items-center justify-center gap-3 pt-1 sm:pt-2">
              <Link to="/contact" className="press-btn-outline">
                Get in Touch{" "}
                <ArrowUpRight className="size-3.5" strokeWidth={1.5} />
              </Link>
              <VisitCounter active={mobileCounterActive} />
            </div>
          </div>
        </div>
      </div>
    </header>
  );
}

export function Hero() {
  const [isDesktop, setIsDesktop] = useState<boolean>(() =>
    typeof window !== "undefined"
      ? window.matchMedia(DESKTOP_QUERY).matches
      : true
  );

  useEffect(() => {
    const mq = window.matchMedia(DESKTOP_QUERY);
    const updateMode = () => setIsDesktop(mq.matches);
    updateMode();
    mq.addEventListener("change", updateMode);
    return () => mq.removeEventListener("change", updateMode);
  }, []);

  return isDesktop ? <DesktopHero /> : <MobileHero />;
}
