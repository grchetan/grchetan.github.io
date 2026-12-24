import { useEffect, useId, useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";

export type ContactBuddyField =
  | "name"
  | "email"
  | "phone"
  | "purpose"
  | "budget"
  | "message"
  | null;

type ReactionKind = "wave" | "tickle" | "idea" | "peek";

const REACTIONS: ReadonlyArray<{ kind: ReactionKind; line: string }> = [
  { kind: "wave", line: "Hey! Say hi 👋" },
  { kind: "tickle", line: "Ooh, tickles! 😄" },
  { kind: "idea", line: "Tell Chetan your idea!" },
  { kind: "peek", line: "Watching you type 👀" },
];

export function ContactBuddy({
  activeEl,
  activeField,
  typingTick,
  sending,
  celebrating,
}: {
  activeEl: HTMLElement | null;
  activeField: ContactBuddyField;
  typingTick: number;
  sending: boolean;
  celebrating: boolean;
}) {
  const uid = useId();
  const visorId = `${uid}-visor`;
  const rimId = `${uid}-rim`;
  const hoodId = `${uid}-hood`;
  const irisId = `${uid}-iris`;

  const wrapRef = useRef<HTMLButtonElement>(null);
  const reactionTimerRef = useRef<number | null>(null);
  const tapNodTimerRef = useRef<number | null>(null);

  const [eyeOffset, setEyeOffset] = useState({ x: 0, y: 1.6 });
  const [blinking, setBlinking] = useState(false);
  const [reaction, setReaction] = useState<ReactionKind | null>(null);
  const [reactionIdx, setReactionIdx] = useState(0);
  const [bubbleText, setBubbleText] = useState<string | null>(null);
  const [keyBounce, setKeyBounce] = useState(false);

  // Natural idle blinking
  useEffect(() => {
    let waitTimer: number | undefined;
    let openTimer: number | undefined;
    const schedule = () => {
      waitTimer = window.setTimeout(() => {
        setBlinking(true);
        openTimer = window.setTimeout(() => {
          setBlinking(false);
          schedule();
        }, 135);
      }, 2800 + Math.random() * 2800);
    };
    schedule();
    return () => {
      if (waitTimer) window.clearTimeout(waitTimer);
      if (openTimer) window.clearTimeout(openTimer);
      if (reactionTimerRef.current) window.clearTimeout(reactionTimerRef.current);
      if (tapNodTimerRef.current) window.clearTimeout(tapNodTimerRef.current);
    };
  }, []);

  // Look directly toward the active input field (and sweep slightly right as the user types!)
  useEffect(() => {
    if (!activeEl || !wrapRef.current) return;

    const buddyRect = wrapRef.current.getBoundingClientRect();
    const fieldRect = activeEl.getBoundingClientRect();
    const bx = buddyRect.left + buddyRect.width / 2;
    const by = buddyRect.top + buddyRect.height * 0.48;

    // Estimate horizontal reading position inside the focused input/textarea
    let charRatio = 0.25;
    if (
      activeEl instanceof HTMLInputElement ||
      activeEl instanceof HTMLTextAreaElement
    ) {
      const len = activeEl.value.length;
      const denom = activeEl instanceof HTMLTextAreaElement ? 60 : 28;
      charRatio = Math.min(0.88, Math.max(0.14, len / denom));
    }

    const tx = fieldRect.left + fieldRect.width * charRatio;
    const ty =
      activeEl instanceof HTMLTextAreaElement
        ? fieldRect.top + Math.min(fieldRect.height * 0.45, 54)
        : fieldRect.top + fieldRect.height / 2;

    const dx = tx - bx;
    const dy = ty - by;
    const dist = Math.hypot(dx, dy) || 1;
    const strength = Math.min(1, dist / 90);

    setEyeOffset({
      x: (dx / dist) * 4.4 * strength,
      y: Math.max(0.8, (dy / dist) * 3.4 * strength),
    });
  }, [activeEl, activeField, typingTick]);

  // Tiny excited nod / finger tap pulse while typing
  useEffect(() => {
    if (typingTick <= 0) return;
    setKeyBounce(true);
    if (tapNodTimerRef.current) window.clearTimeout(tapNodTimerRef.current);
    tapNodTimerRef.current = window.setTimeout(() => setKeyBounce(false), 120);
  }, [typingTick]);

  // Desktop pointer eye tracking whenever user is NOT focused inside a form field
  useEffect(() => {
    if (activeField || celebrating || sending) return;
    const finePointer = window.matchMedia?.("(pointer: fine)").matches ?? false;
    if (!finePointer) return;

    let raf = 0;
    const onMove = (e: PointerEvent) => {
      if (raf) return;
      raf = window.requestAnimationFrame(() => {
        raf = 0;
        const el = wrapRef.current;
        if (!el) return;
        const r = el.getBoundingClientRect();
        const dx = e.clientX - (r.left + r.width / 2);
        const dy = e.clientY - (r.top + r.height * 0.46);
        const dist = Math.hypot(dx, dy);
        if (dist < 1) {
          setEyeOffset({ x: 0, y: 1 });
          return;
        }
        const strength = Math.min(1, dist / 80);
        setEyeOffset({
          x: (dx / dist) * 4.4 * strength,
          y: (dy / dist) * 3.2 * strength,
        });
      });
    };

    const onLeave = () => setEyeOffset({ x: 0, y: 1.4 });
    window.addEventListener("pointermove", onMove, { passive: true });
    window.addEventListener("pointerleave", onLeave);
    return () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerleave", onLeave);
      if (raf) window.cancelAnimationFrame(raf);
    };
  }, [activeField, celebrating, sending]);

  // Celebration bubble on successful form submission
  useEffect(() => {
    if (!celebrating) return;
    setBubbleText("Message sent! 🎉");
    const t = window.setTimeout(() => setBubbleText(null), 2600);
    return () => window.clearTimeout(t);
  }, [celebrating]);

  function handleTap() {
    const next = REACTIONS[reactionIdx % REACTIONS.length] ?? REACTIONS[0]!;
    setReactionIdx((i) => (i + 1) % REACTIONS.length);
    setReaction(next.kind);
    setBubbleText(next.line);
    if (reactionTimerRef.current) window.clearTimeout(reactionTimerRef.current);
    reactionTimerRef.current = window.setTimeout(() => {
      setReaction(null);
      setBubbleText(null);
    }, 1500);
  }

  const isHappy = celebrating || reaction === "wave" || reaction === "idea";
  const isSurprised = reaction === "tickle";
  const isPeeking = reaction === "peek";

  const headX = eyeOffset.x * 0.45;
  const headY = eyeOffset.y * 0.25 + (keyBounce ? 1.4 : 0);
  const headRotate = eyeOffset.x * 1.4;

  const leftEyeX = 43.5 + eyeOffset.x * 0.85;
  const leftEyeY = 44.5 + eyeOffset.y * 0.72;
  const rightEyeX = 64.5 + eyeOffset.x * 0.85;
  const rightEyeY = 44.5 + eyeOffset.y * 0.72;
  const pupilDx = eyeOffset.x * 0.65;
  const pupilDy = eyeOffset.y * 0.55;

  return (
    <div className="pointer-events-none absolute -top-[69px] left-1/2 z-20 -translate-x-1/2 select-none sm:-top-[74px] sm:left-auto sm:right-14 sm:translate-x-0">
      {/* Tiny reactive speech bubble */}
      <AnimatePresence>
        {bubbleText ? (
          <motion.div
            key={bubbleText}
            initial={{ opacity: 0, y: 8, scale: 0.9 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 4, scale: 0.92 }}
            transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
            className="pointer-events-none absolute -top-8 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-full border border-neutral-900/15 bg-white px-3 py-1 text-[0.7rem] font-semibold text-neutral-900 shadow-[0_8px_20px_-8px_rgba(0,0,0,0.22)] dark:border-white/20 dark:bg-[#171528] dark:text-white"
          >
            {bubbleText}
          </motion.div>
        ) : null}
      </AnimatePresence>

      {/* Interactive perched character with hands gripping the form card's top border */}
      <motion.button
        ref={wrapRef}
        type="button"
        onClick={handleTap}
        aria-label="Say hi to Chetan's contact buddy"
        whileHover={{ y: -2 }}
        whileTap={{ scale: 0.95, y: 2 }}
        animate={
          celebrating
            ? { y: [0, -11, 0, -6, 0], rotate: [0, -5, 5, -3, 0] }
            : reaction === "tickle"
              ? { rotate: [0, -7, 7, -5, 5, 0], scale: [1, 1.05, 1] }
              : reaction === "wave"
                ? { y: [0, -6, 0], rotate: [0, -4, 4, 0] }
                : reaction === "peek"
                  ? { y: [0, 3, -3, 0] }
                  : { y: [0, -1.5, 0] }
        }
        transition={
          celebrating
            ? { duration: 0.9, ease: "easeInOut" }
            : reaction
              ? { duration: 0.45, ease: [0.16, 1, 0.3, 1] }
              : { duration: 3.4, repeat: Infinity, ease: "easeInOut" }
        }
        className="pointer-events-auto relative block h-[88px] w-[108px] cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-chrome-2 sm:h-[94px] sm:w-[116px]"
      >
        <svg
          viewBox="0 0 108 94"
          fill="none"
          aria-hidden="true"
          className="h-full w-full overflow-visible drop-shadow-[0_10px_18px_rgba(15,23,42,0.18)] dark:drop-shadow-[0_12px_22px_rgba(0,0,0,0.62)]"
        >
          <defs>
            <linearGradient id={visorId} x1="22" y1="16" x2="86" y2="70" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#1e1b3a" />
              <stop offset="100%" stopColor="#090d1b" />
            </linearGradient>
            <linearGradient id={rimId} x1="18" y1="14" x2="90" y2="68" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#a78bfa" />
              <stop offset="50%" stopColor="#60a5fa" />
              <stop offset="100%" stopColor="#38bdf8" />
            </linearGradient>
            <linearGradient id={hoodId} x1="28" y1="60" x2="80" y2="86" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#2c2852" />
              <stop offset="100%" stopColor="#16142c" />
            </linearGradient>
            <linearGradient id={irisId} x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#7c3aed" />
              <stop offset="100%" stopColor="#0284c7" />
            </linearGradient>
          </defs>

          {/* Soft contact shadow sitting directly on top border of the form card */}
          <ellipse cx="54" cy="74" rx="34" ry="4.5" fill="#0f172a" opacity="0.2" />

          {/* Cozy little shoulders peeking behind the card top edge */}
          <path
            d="M27 76 C27 62, 37 58, 54 58 C71 58, 81 62, 81 76 Z"
            fill={`url(#${hoodId})`}
            stroke={`url(#${rimId})`}
            strokeWidth="1.5"
            strokeOpacity="0.45"
          />

          {/* Head + Earbuds/Antenna + Face (tilts smoothly toward cursor or typing field) */}
          <motion.g
            animate={{ x: headX, y: headY, rotate: headRotate }}
            transition={{ type: "spring", stiffness: 280, damping: 20, mass: 0.45 }}
            style={{ transformOrigin: "54px 48px" }}
          >
            {/* Tiny playful antenna stem + glowing dot */}
            <line x1="54" y1="15" x2="54" y2="21" stroke="#8b5cf6" strokeWidth="2.4" strokeLinecap="round" />
            <motion.circle
              cx="54"
              cy="12"
              r="3.8"
              fill={celebrating ? "#34d399" : "#38bdf8"}
              animate={
                celebrating || sending
                  ? { scale: [1, 1.38, 1], opacity: [0.9, 1, 0.9] }
                  : { scale: [1, 1.12, 1] }
              }
              transition={{ duration: sending ? 0.65 : 2.2, repeat: Infinity }}
              style={{ transformOrigin: "54px 12px" }}
            />

            {/* Side ear caps */}
            <rect x="19" y="37" width="8" height="16" rx="4" fill="#2c2852" stroke="#818cf8" strokeWidth="1.2" />
            <rect x="81" y="37" width="8" height="16" rx="4" fill="#2c2852" stroke="#38bdf8" strokeWidth="1.2" />

            {/* Rounded obsidian visor head */}
            <rect
              x="25"
              y="20"
              width="58"
              height="48"
              rx="23"
              fill={`url(#${visorId})`}
              stroke={`url(#${rimId})`}
              strokeWidth={activeField || isHappy || isSurprised ? "2.1" : "1.7"}
              strokeOpacity={activeField || isHappy || isSurprised ? 0.95 : 0.62}
            />

            {/* Subtle top glass reflection */}
            <path
              d="M37 26 Q54 22 71 26"
              stroke="#ffffff"
              strokeWidth="1.6"
              strokeLinecap="round"
              opacity="0.16"
            />

            {/* Rosy cheeks */}
            <ellipse
              cx="35"
              cy="53.5"
              rx="4.2"
              ry="2.2"
              fill="#f472b6"
              opacity={isHappy || isSurprised || activeField ? 0.56 : 0.24}
              style={{ transition: "opacity 220ms ease" }}
            />
            <ellipse
              cx="73"
              cy="53.5"
              rx="4.2"
              ry="2.2"
              fill="#f472b6"
              opacity={isHappy || isSurprised || activeField ? 0.56 : 0.24}
              style={{ transition: "opacity 220ms ease" }}
            />

            {/* Eyes */}
            {isHappy ? (
              <>
                <path
                  d={`M${leftEyeX - 5.5} ${leftEyeY + 2} Q${leftEyeX} ${leftEyeY - 5.6} ${leftEyeX + 5.5} ${leftEyeY + 2}`}
                  stroke="#e0f2fe"
                  strokeWidth="3.3"
                  strokeLinecap="round"
                  fill="none"
                />
                <path
                  d={`M${rightEyeX - 5.5} ${rightEyeY + 2} Q${rightEyeX} ${rightEyeY - 5.6} ${rightEyeX + 5.5} ${rightEyeY + 2}`}
                  stroke="#e0f2fe"
                  strokeWidth="3.3"
                  strokeLinecap="round"
                  fill="none"
                />
              </>
            ) : blinking && !isSurprised ? (
              <>
                <line
                  x1={leftEyeX - 5.2}
                  y1={leftEyeY}
                  x2={leftEyeX + 5.2}
                  y2={leftEyeY}
                  stroke="#e0f2fe"
                  strokeWidth="2.9"
                  strokeLinecap="round"
                />
                <line
                  x1={rightEyeX - 5.2}
                  y1={rightEyeY}
                  x2={rightEyeX + 5.2}
                  y2={rightEyeY}
                  stroke="#e0f2fe"
                  strokeWidth="2.9"
                  strokeLinecap="round"
                />
              </>
            ) : (
              <>
                {[
                  { ex: leftEyeX, ey: leftEyeY },
                  { ex: rightEyeX, ey: rightEyeY },
                ].map(({ ex, ey }, i) => (
                  <motion.g
                    key={i}
                    animate={
                      sending
                        ? { x: [-2.8, 2.8, -2.8] }
                        : isPeeking
                          ? { y: [0, -1.5, 0] }
                          : { x: 0, y: 0 }
                    }
                    transition={
                      sending
                        ? { duration: 1.0, repeat: Infinity, ease: "easeInOut" }
                        : { duration: 0.2 }
                    }
                  >
                    <ellipse
                      cx={ex}
                      cy={ey}
                      rx={isSurprised ? 7.2 : 6.6}
                      ry={isSurprised ? 7.6 : activeField ? 7.0 : 6.6}
                      fill="#f8fafc"
                    />
                    <circle
                      cx={ex + pupilDx * 0.85}
                      cy={ey + pupilDy * 0.85}
                      r={isSurprised ? 3.2 : 3.7}
                      fill={`url(#${irisId})`}
                    />
                    <circle
                      cx={ex + pupilDx}
                      cy={ey + pupilDy}
                      r={isSurprised ? 1.9 : 2.3}
                      fill="#090915"
                    />
                    <circle
                      cx={ex + pupilDx - 1.2}
                      cy={ey + pupilDy - 1.3}
                      r="1.15"
                      fill="#ffffff"
                    />
                  </motion.g>
                ))}
              </>
            )}

            {/* Mouth */}
            {isHappy ? (
              <path
                d="M47 55 Q54 62.5 61 55"
                stroke="#e0f2fe"
                strokeWidth="2.8"
                strokeLinecap="round"
                fill="none"
              />
            ) : isSurprised || sending ? (
              <circle cx="54" cy="57" r="2.7" fill="#bae6fd" />
            ) : activeField ? (
              <path
                d="M49 56 Q54 59.5 59 56"
                stroke="#e0f2fe"
                strokeWidth="2.4"
                strokeLinecap="round"
                fill="none"
              />
            ) : (
              <path
                d="M49.5 56 Q54 58.6 58.5 56"
                stroke="#cbd5f5"
                strokeWidth="2.2"
                strokeLinecap="round"
                fill="none"
              />
            )}
          </motion.g>

          {/* Left hand/paw physically gripping OVER the top border of the contact form card */}
          <motion.g
            animate={
              celebrating
                ? { y: [0, -14, -4, -12, 0], rotate: [0, -28, 12, -22, 0] }
                : reaction === "wave"
                  ? { y: [0, -10, 0], rotate: [0, -26, 8, -18, 0] }
                  : keyBounce
                    ? { y: [0, 1.8, 0] }
                    : { y: 0, rotate: 0 }
            }
            transition={{ duration: celebrating ? 0.85 : reaction === "wave" ? 0.55 : 0.14 }}
            style={{ transformOrigin: "30px 76px" }}
          >
            <ellipse cx="29" cy="80" rx="10.5" ry="7" fill="#0f172a" opacity="0.18" />
            <rect
              x="19"
              y="69"
              width="20"
              height="13.5"
              rx="6.75"
              fill="#f8fafc"
              stroke="#1e1b3a"
              strokeWidth="2"
            />
            <line x1="25.5" y1="73" x2="25.5" y2="81.5" stroke="#1e1b3a" strokeWidth="1.4" strokeLinecap="round" opacity="0.45" />
            <line x1="32.5" y1="73" x2="32.5" y2="81.5" stroke="#1e1b3a" strokeWidth="1.4" strokeLinecap="round" opacity="0.45" />
          </motion.g>

          {/* Right hand/paw physically gripping OVER the top border of the contact form card */}
          <motion.g
            animate={
              celebrating
                ? { y: [0, -14, -4, -12, 0], rotate: [0, 28, -12, 22, 0] }
                : keyBounce
                  ? { y: [0, 1.8, 0] }
                  : { y: 0, rotate: 0 }
            }
            transition={{ duration: celebrating ? 0.85 : 0.14, delay: keyBounce ? 0.04 : 0 }}
            style={{ transformOrigin: "78px 76px" }}
          >
            <ellipse cx="79" cy="80" rx="10.5" ry="7" fill="#0f172a" opacity="0.18" />
            <rect
              x="69"
              y="69"
              width="20"
              height="13.5"
              rx="6.75"
              fill="#f8fafc"
              stroke="#1e1b3a"
              strokeWidth="2"
            />
            <line x1="75.5" y1="73" x2="75.5" y2="81.5" stroke="#1e1b3a" strokeWidth="1.4" strokeLinecap="round" opacity="0.45" />
            <line x1="82.5" y1="73" x2="82.5" y2="81.5" stroke="#1e1b3a" strokeWidth="1.4" strokeLinecap="round" opacity="0.45" />
          </motion.g>
        </svg>
      </motion.button>
    </div>
  );
}
