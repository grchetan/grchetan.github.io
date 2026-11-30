import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { X } from "lucide-react";

type NetMood = "online" | "slow" | "offline" | "restored";

type NetInfo = {
  effectiveType?: string;
  rtt?: number;
  saveData?: boolean;
};

/**
 * Custom animated vector character ("NetBuddy") that visibly expresses
 * slow connectivity (worried brow, sweat drop, sluggish wave) or offline state (dizzy / sleeping).
 */
function NetworkCharacter({ mood }: { mood: Exclude<NetMood, "online"> }) {
  const isOffline = mood === "offline";
  const isRestored = mood === "restored";

  const ringBg = isOffline
    ? "from-rose-500/20 via-pink-500/10 to-transparent border-rose-500/30 dark:border-rose-400/30"
    : isRestored
      ? "from-emerald-500/20 via-teal-400/10 to-transparent border-emerald-500/30 dark:border-emerald-400/30"
      : "from-amber-400/25 via-orange-400/10 to-transparent border-amber-500/35 dark:border-amber-400/30";

  return (
    <div
      className={`relative grid size-11 shrink-0 place-items-center rounded-xl border bg-gradient-to-br ${ringBg}`}
      aria-hidden="true"
    >
      <motion.svg
        viewBox="0 0 44 44"
        className="size-9 overflow-visible"
        animate={
          isOffline
            ? { y: [0, 1.5, 0], rotate: [0, -3, 0] }
            : isRestored
              ? { scale: [0.92, 1.06, 1] }
              : { y: [0, -1.8, 0], rotate: [-1.5, 1.5, -1.5] }
        }
        transition={{
          duration: isRestored ? 0.5 : 2.6,
          repeat: isRestored ? 0 : Infinity,
          ease: "easeInOut",
        }}
      >
        <defs>
          <linearGradient id="netBuddyFaceSlow" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#fde047" />
            <stop offset="55%" stopColor="#fbbf24" />
            <stop offset="100%" stopColor="#f59e0b" />
          </linearGradient>
          <linearGradient id="netBuddyFaceOff" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#fda4af" />
            <stop offset="100%" stopColor="#f43f5e" />
          </linearGradient>
          <linearGradient id="netBuddyFaceOk" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#6ee7b7" />
            <stop offset="100%" stopColor="#10b981" />
          </linearGradient>
        </defs>

        {/* Character Head Sphere */}
        <circle
          cx="22"
          cy="23"
          r="15"
          fill={
            isOffline
              ? "url(#netBuddyFaceOff)"
              : isRestored
                ? "url(#netBuddyFaceOk)"
                : "url(#netBuddyFaceSlow)"
          }
          stroke="rgba(0,0,0,0.12)"
          strokeWidth="1"
        />

        {/* Subtle Top Glass Highlight */}
        <ellipse
          cx="18"
          cy="14.5"
          rx="6.5"
          ry="2.6"
          fill="rgba(255,255,255,0.38)"
          transform="rotate(-14 18 14.5)"
        />

        {isOffline ? (
          /* Offline: Dizzy X_X eyes & wavy downturned mouth */
          <g stroke="#2a0a18" strokeWidth="2.1" strokeLinecap="round" fill="none">
            <path d="M13.5 19 L17.8 23.3 M17.8 19 L13.5 23.3" />
            <path d="M26.2 19 L30.5 23.3 M30.5 19 L26.2 23.3" />
            <path d="M17.5 30 Q22 27.4 26.5 30" />
          </g>
        ) : isRestored ? (
          /* Back Online: Happy cheerful eye arcs & wide smile */
          <>
            <g stroke="#064e3b" strokeWidth="2.2" strokeLinecap="round" fill="none">
              <path d="M13.8 21.5 Q16.5 18.2 19.2 21.5" />
              <path d="M24.8 21.5 Q27.5 18.2 30.2 21.5" />
              <path d="M16.2 27 Q22 32.8 27.8 27" />
            </g>
            <circle cx="12.6" cy="25.5" r="2" fill="rgba(16,185,129,0.28)" />
            <circle cx="31.4" cy="25.5" r="2" fill="rgba(16,185,129,0.28)" />
          </>
        ) : (
          /* Slow Net: Worried brows, glossy nervous eyes, wavy stressed mouth & animated sweat drop */
          <>
            <g stroke="#451a03" strokeWidth="2" strokeLinecap="round" fill="none">
              {/* Worried upward-slanted eyebrows */}
              <path d="M12.8 18.2 Q16 15.8 19.2 17.5" />
              <path d="M31.2 18.2 Q28 15.8 24.8 17.5" />
              {/* Nervous glossy eyes */}
              <circle cx="16.4" cy="22" r="2.25" fill="#451a03" stroke="none" />
              <circle cx="27.6" cy="22" r="2.25" fill="#451a03" stroke="none" />
              {/* Crisp white eye catchlights */}
              <circle cx="15.7" cy="21.1" r="0.8" fill="#ffffff" stroke="none" />
              <circle cx="26.9" cy="21.1" r="0.8" fill="#ffffff" stroke="none" />
              {/* Wavy "phew / slow connection" mouth */}
              <path d="M16.2 29.3 Q19.1 27.1 22 29.2 T27.8 28.8" />
            </g>

            {/* Rosy strained cheek blush */}
            <circle cx="12.2" cy="25.8" r="2.2" fill="rgba(239,68,68,0.28)" />
            <circle cx="31.8" cy="25.8" r="2.2" fill="rgba(239,68,68,0.28)" />

            {/* Animated Sweat Drop sliding gently down temple */}
            <motion.path
              d="M35.5 11.2 C35.5 11.2 38.6 15.7 38.6 17.6 A3.1 3.1 0 1 1 32.4 17.6 C32.4 15.7 35.5 11.2 35.5 11.2 Z"
              fill="#38bdf8"
              stroke="#0284c7"
              strokeWidth="0.95"
              animate={{ y: [0, 3.6, 0], opacity: [0.96, 0.72, 0.96] }}
              transition={{ duration: 1.55, repeat: Infinity, ease: "easeInOut" }}
            />
          </>
        )}
      </motion.svg>
    </div>
  );
}

/** Animated 3-bar signal strength indicator */
function SignalBars({ mood }: { mood: Exclude<NetMood, "online"> }) {
  const isOffline = mood === "offline";
  const isRestored = mood === "restored";

  return (
    <span className="inline-flex items-end gap-[2.5px]" aria-hidden="true">
      <span
        className={`w-[3px] rounded-full transition-colors ${
          isOffline
            ? "h-1.5 bg-rose-500/40"
            : isRestored
              ? "h-1.5 bg-emerald-500"
              : "h-1.5 bg-amber-500 animate-pulse"
        }`}
      />
      <span
        className={`w-[3px] rounded-full transition-colors ${
          isOffline
            ? "h-2.5 bg-rose-500/25"
            : isRestored
              ? "h-2.5 bg-emerald-500"
              : "h-2.5 bg-ink/15 dark:bg-white/15"
        }`}
      />
      <span
        className={`w-[3px] rounded-full transition-colors ${
          isOffline
            ? "h-3.5 bg-rose-500/20"
            : isRestored
              ? "h-3.5 bg-emerald-500"
              : "h-3.5 bg-ink/15 dark:bg-white/15"
        }`}
      />
    </span>
  );
}

export function NetworkStatusWatcher() {
  const [isOffline, setIsOffline] = useState(false);
  const [isSlow, setIsSlow] = useState(false);
  const [netLabel, setNetLabel] = useState<string | null>(null);
  const [justRestored, setJustRestored] = useState(false);
  const [dismissed, setDismissed] = useState(false);
  const hadIssueRef = useRef(false);

  useEffect(() => {
    let restoreTimer: ReturnType<typeof setTimeout> | undefined;

    if (import.meta.env.DEV) {
      const preview = new URLSearchParams(window.location.search).get("net");
      if (preview === "offline") {
        setIsOffline(true);
        setIsSlow(false);
        setJustRestored(false);
        setDismissed(false);
        return;
      }
      if (preview === "slow") {
        setIsOffline(false);
        setIsSlow(true);
        setNetLabel("2G · 1150ms");
        setJustRestored(false);
        setDismissed(false);
        return;
      }
      if (preview === "restored") {
        setIsOffline(false);
        setIsSlow(false);
        setJustRestored(true);
        setDismissed(false);
        return;
      }
    }

    const checkConnection = () => {
      const offline = !navigator.onLine;
      setIsOffline(offline);

      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const nav = navigator as any;
      const connection: NetInfo | undefined =
        nav.connection || nav.mozConnection || nav.webkitConnection;

      let slow = false;
      let detail: string | null = null;
      if (connection) {
        slow = Boolean(
          connection.saveData ||
            connection.effectiveType === "2g" ||
            connection.effectiveType === "slow-2g" ||
            (typeof connection.rtt === "number" && connection.rtt > 800)
        );
        if (connection.effectiveType && slow) {
          detail = `${connection.effectiveType.toUpperCase()}${
            typeof connection.rtt === "number" && connection.rtt > 0
              ? ` · ${connection.rtt}ms`
              : ""
          }`;
        }
      }

      setIsSlow(slow);
      setNetLabel(detail);

      if (offline || slow) {
        hadIssueRef.current = true;
        setJustRestored(false);
        setDismissed(false);
      } else if (hadIssueRef.current) {
        hadIssueRef.current = false;
        setJustRestored(true);
        setDismissed(false);
        clearTimeout(restoreTimer);
        restoreTimer = setTimeout(() => setJustRestored(false), 2800);
      }
    };

    checkConnection();
    window.addEventListener("online", checkConnection);
    window.addEventListener("offline", checkConnection);

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const connection = (navigator as any).connection;
    if (connection?.addEventListener) {
      connection.addEventListener("change", checkConnection);
    }

    return () => {
      clearTimeout(restoreTimer);
      window.removeEventListener("online", checkConnection);
      window.removeEventListener("offline", checkConnection);
      if (connection?.removeEventListener) {
        connection.removeEventListener("change", checkConnection);
      }
    };
  }, []);

  const mood: NetMood = isOffline
    ? "offline"
    : isSlow
      ? "slow"
      : justRestored
        ? "restored"
        : "online";

  const visible = !dismissed && mood !== "online";

  const title =
    mood === "offline"
      ? "You’re offline"
      : mood === "restored"
        ? "Connection restored"
        : "Slow network detected";

  const subtitle =
    mood === "offline"
      ? "Showing cached view until reconnected"
      : mood === "restored"
        ? "Back to full speed"
        : netLabel
          ? `High latency (${netLabel}) · optimizing load`
          : "Hang tight — optimizing assets for your net";

  const accentBar =
    mood === "offline"
      ? "from-rose-500/80 via-pink-500/60 to-transparent"
      : mood === "restored"
        ? "from-emerald-500/80 via-teal-400/60 to-transparent"
        : "from-amber-400/90 via-chrome-2/70 to-chrome-3/60";

  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-5 z-[9998] flex justify-center px-3">
      <AnimatePresence>
        {visible ? (
          <motion.aside
            key={`network-${mood}`}
            role="status"
            aria-live="polite"
            initial={{ opacity: 0, y: 18, scale: 0.95 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 14, scale: 0.95 }}
            transition={{ duration: 0.38, ease: [0.16, 1, 0.3, 1] }}
            className="pointer-events-auto relative w-fit max-w-full overflow-hidden rounded-2xl border border-ink/12 bg-paper/94 px-3.5 py-2.5 text-ink shadow-[0_14px_40px_-10px_rgba(15,23,42,0.18),0_2px_6px_rgba(15,23,42,0.06)] backdrop-blur-xl dark:border-white/14 dark:bg-[#11131f]/94 dark:shadow-[0_18px_48px_-10px_rgba(0,0,0,0.78),0_0_24px_-6px_rgba(129,140,248,0.22)]"
          >
            {/* Subtle top iridescent / status hairline */}
            <span
              aria-hidden="true"
              className={`pointer-events-none absolute inset-x-0 top-0 h-[2px] bg-gradient-to-r ${accentBar}`}
            />

            <div className="flex items-center gap-3">
              <NetworkCharacter mood={mood} />

              <div className="min-w-0 flex-1 pr-1">
                <div className="flex items-center gap-2">
                  <span className="whitespace-nowrap text-[0.82rem] font-semibold tracking-tight text-ink">
                    {title}
                  </span>
                  <SignalBars mood={mood} />
                </div>
                <p className="mt-0.5 truncate text-[0.7rem] leading-snug text-ink-soft">
                  {subtitle}
                </p>
              </div>

              <button
                type="button"
                onClick={() => setDismissed(true)}
                aria-label="Dismiss network status"
                title="Dismiss"
                className="grid size-7 shrink-0 cursor-pointer place-items-center rounded-full border border-ink/12 text-ink-soft transition-colors hover:border-ink/25 hover:bg-ink/[0.06] hover:text-ink dark:border-white/14 dark:hover:border-white/28 dark:hover:bg-white/[0.08]"
              >
                <X className="size-3.5" strokeWidth={1.75} />
              </button>
            </div>
          </motion.aside>
        ) : null}
      </AnimatePresence>
    </div>
  );
}

export default NetworkStatusWatcher;
