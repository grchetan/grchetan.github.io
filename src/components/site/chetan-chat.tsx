import { useEffect, useId, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { RotateCcw, Send, X } from "lucide-react";
import { useEntries } from "@/lib/content";
import { cn } from "@/lib/utils";

type ChatMsg = {
  id: string;
  role: "user" | "assistant";
  content: string;
};

const CHAT_ENDPOINT =
  (import.meta.env["VITE_CHAT_API_URL"] as string | undefined)?.trim() ||
  "/api/chat";

const STARTER_PROMPTS = [
  "Chetan ke projects batao",
  "Tech stack kya hai?",
  "Freelance hire karna hai",
  "Contact kaise karu?",
];

const WELCOME_MESSAGE: ChatMsg = {
  id: "welcome",
  role: "assistant",
  content:
    "Hi! Main Chetan AI hoon 👋 Aap mujhse Chetan Prajapat ke projects, apps, skills, freelance services ya hiring ke baare me kuch bhi pooch sakte hain.",
};

const HOVER_GREETINGS = [
  "Tell me something…",
  "Ask me about Chetan!",
  "Need a website?",
  "Say hi! 👋",
];

function ChatBuddy({
  size = 38,
  eyeOffset = { x: 0, y: 0 },
  blinking = false,
  excited = false,
  thinking = false,
  hovering = false,
}: {
  size?: number;
  eyeOffset?: { x: number; y: number };
  blinking?: boolean;
  excited?: boolean;
  thinking?: boolean;
  hovering?: boolean;
}) {
  const uid = useId();
  const visorId = `${uid}-visor`;
  const glowId = `${uid}-glow`;
  const leftEyeY = 23 + eyeOffset.y;
  const rightEyeY = 23 + eyeOffset.y;
  const leftEyeX = 20 + eyeOffset.x;
  const rightEyeX = 36 + eyeOffset.x;

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 56 56"
      fill="none"
      aria-hidden="true"
      className="select-none"
    >
      <defs>
        <linearGradient id={visorId} x1="8" y1="8" x2="48" y2="48" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#1e1b36" />
          <stop offset="100%" stopColor="#0f1222" />
        </linearGradient>
        <linearGradient id={glowId} x1="12" y1="12" x2="44" y2="44" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#a78bfa" />
          <stop offset="55%" stopColor="#60a5fa" />
          <stop offset="100%" stopColor="#38bdf8" />
        </linearGradient>
      </defs>

      {/* Clean round visor face */}
      <rect
        x="7"
        y="9"
        width="42"
        height="38"
        rx="18"
        fill={`url(#${visorId})`}
        stroke={`url(#${glowId})`}
        strokeWidth="1.5"
        strokeOpacity={hovering || excited ? 0.95 : 0.45}
      />

      {/* Rosy cheeks on hover / click */}
      <ellipse
        cx="14.5"
        cy="31.5"
        rx="3.4"
        ry="2"
        fill="#f472b6"
        opacity={hovering || excited ? 0.55 : 0.18}
        style={{ transition: "opacity 220ms ease" }}
      />
      <ellipse
        cx="41.5"
        cy="31.5"
        rx="3.4"
        ry="2"
        fill="#f472b6"
        opacity={hovering || excited ? 0.55 : 0.18}
        style={{ transition: "opacity 220ms ease" }}
      />

      {/* Eyes */}
      {excited ? (
        // Playful happy ^ ^ arcs on click/tap
        <>
          <path
            d={`M${leftEyeX - 3.6} ${leftEyeY + 1.4} Q${leftEyeX} ${leftEyeY - 3.8} ${leftEyeX + 3.6} ${leftEyeY + 1.4}`}
            stroke="#e0f2fe"
            strokeWidth="2.8"
            strokeLinecap="round"
            fill="none"
          />
          <path
            d={`M${rightEyeX - 3.6} ${rightEyeY + 1.4} Q${rightEyeX} ${rightEyeY - 3.8} ${rightEyeX + 3.6} ${rightEyeY + 1.4}`}
            stroke="#e0f2fe"
            strokeWidth="2.8"
            strokeLinecap="round"
            fill="none"
          />
        </>
      ) : blinking ? (
        // Natural blink lines
        <>
          <line
            x1={leftEyeX - 3.5}
            y1={leftEyeY}
            x2={leftEyeX + 3.5}
            y2={leftEyeY}
            stroke="#cbd5f5"
            strokeWidth="2.4"
            strokeLinecap="round"
          />
          <line
            x1={rightEyeX - 3.5}
            y1={rightEyeY}
            x2={rightEyeX + 3.5}
            y2={rightEyeY}
            stroke="#cbd5f5"
            strokeWidth="2.4"
            strokeLinecap="round"
          />
        </>
      ) : (
        // Tracked expressive eyes with glossy catchlight
        <>
          <g style={{ transformOrigin: `${leftEyeX}px ${leftEyeY}px` }}>
            <ellipse
              cx={leftEyeX}
              cy={leftEyeY}
              rx={hovering ? 4.1 : 3.7}
              ry={thinking ? 3.2 : hovering ? 4.6 : 4.2}
              fill="#f0f9ff"
              style={{ transition: "rx 180ms ease, ry 180ms ease" }}
            />
            <circle
              cx={leftEyeX - 1.1}
              cy={leftEyeY - 1.5}
              r="1.2"
              fill="#a78bfa"
              opacity="0.7"
            />
          </g>
          <g style={{ transformOrigin: `${rightEyeX}px ${rightEyeY}px` }}>
            <ellipse
              cx={rightEyeX}
              cy={rightEyeY}
              rx={hovering ? 4.1 : 3.7}
              ry={thinking ? 3.2 : hovering ? 4.6 : 4.2}
              fill="#f0f9ff"
              style={{ transition: "rx 180ms ease, ry 180ms ease" }}
            />
            <circle
              cx={rightEyeX - 1.1}
              cy={rightEyeY - 1.5}
              r="1.2"
              fill="#38bdf8"
              opacity="0.75"
            />
          </g>
        </>
      )}

      {/* Expressive mouth */}
      {excited ? (
        <path
          d="M23.5 32.5 Q28 38.5 32.5 32.5"
          stroke="#e0f2fe"
          strokeWidth="2.3"
          strokeLinecap="round"
          fill="none"
        />
      ) : thinking ? (
        <circle cx="28" cy="34" r="2.1" fill="#bae6fd" />
      ) : hovering ? (
        <path
          d="M24 33 Q28 37.2 32 33"
          stroke="#e0f2fe"
          strokeWidth="2.2"
          strokeLinecap="round"
          fill="none"
        />
      ) : (
        <path
          d="M24.8 33.4 Q28 35.8 31.2 33.4"
          stroke="#cbd5f5"
          strokeWidth="2"
          strokeLinecap="round"
          fill="none"
        />
      )}
    </svg>
  );
}

function TypingDots() {
  return (
    <div className="flex items-center gap-1 px-1 py-1" aria-label="Typing">
      {[0, 1, 2].map((i) => (
        <span
          key={i}
          className="size-1.5 rounded-full bg-violet-500/80 dark:bg-violet-300/80 animate-bounce"
          style={{ animationDelay: `${i * 120}ms`, animationDuration: "0.9s" }}
        />
      ))}
    </div>
  );
}

export function ChetanChatWidget() {
  const [open, setOpen] = useState(false);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [messages, setMessages] = useState<ChatMsg[]>([WELCOME_MESSAGE]);

  // Mascot interactivity (blink, pointer eye tracking, hover prompt & click wink)
  const [hovering, setHovering] = useState(false);
  const [blinking, setBlinking] = useState(false);
  const [excited, setExcited] = useState(false);
  const [greetingIdx, setGreetingIdx] = useState(0);
  const [eyeOffset, setEyeOffset] = useState({ x: 0, y: 0 });

  const scrollRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const fabRef = useRef<HTMLButtonElement>(null);
  const winkTimerRef = useRef<number | null>(null);

  const projectsQ = useEntries("project");
  const appsQ = useEntries("app");
  const freelanceQ = useEntries("freelance");

  // Compact live portfolio catalog sent as public reference context
  const portfolioContext = useMemo(() => {
    const format = (label: string, list: typeof projectsQ.data) => {
      const items = (list ?? []).slice(0, 12);
      if (!items.length) return "";
      return `${label}: ${items
        .map(
          (e) =>
            `${e.title} (${e.tag}, ${e.year}${e.tech?.length ? ` — ${e.tech.slice(0, 4).join("/")}` : ""}): ${e.summary}`
        )
        .join(" | ")}`;
    };

    return [
      format("Projects", projectsQ.data),
      format("Apps", appsQ.data),
      format("Freelance", freelanceQ.data),
    ]
      .filter(Boolean)
      .join("\n")
      .slice(0, 3800);
  }, [projectsQ.data, appsQ.data, freelanceQ.data]);

  useEffect(() => {
    if (!open) return;
    const t = window.setTimeout(() => {
      scrollRef.current?.scrollTo({
        top: scrollRef.current.scrollHeight,
        behavior: "smooth",
      });
    }, 40);
    return () => window.clearTimeout(t);
  }, [messages, busy, open]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  // Natural idle blinking
  useEffect(() => {
    let blinkTimeout: number | undefined;
    let openTimeout: number | undefined;
    const scheduleBlink = () => {
      const wait = 2800 + Math.random() * 2800;
      blinkTimeout = window.setTimeout(() => {
        setBlinking(true);
        openTimeout = window.setTimeout(() => {
          setBlinking(false);
          scheduleBlink();
        }, 145);
      }, wait);
    };
    scheduleBlink();
    return () => {
      if (blinkTimeout) window.clearTimeout(blinkTimeout);
      if (openTimeout) window.clearTimeout(openTimeout);
      if (winkTimerRef.current) window.clearTimeout(winkTimerRef.current);
    };
  }, []);

  // Gentle eye tracking toward pointer on desktop devices
  useEffect(() => {
    if (open) {
      setEyeOffset({ x: 0, y: 0 });
      return;
    }
    const finePointer = window.matchMedia?.("(pointer: fine)").matches ?? false;
    if (!finePointer) return;

    let raf = 0;
    const onMove = (e: PointerEvent) => {
      if (raf) return;
      raf = window.requestAnimationFrame(() => {
        raf = 0;
        const el = fabRef.current;
        if (!el) return;
        const rect = el.getBoundingClientRect();
        const cx = rect.left + rect.width / 2;
        const cy = rect.top + rect.height / 2;
        const dx = e.clientX - cx;
        const dy = e.clientY - cy;
        const dist = Math.hypot(dx, dy);
        if (dist < 1 || dist > 380) {
          setEyeOffset({ x: 0, y: 0 });
          return;
        }
        const strength = Math.min(1, dist / 140);
        setEyeOffset({
          x: (dx / dist) * 3.1 * strength,
          y: (dy / dist) * 2.3 * strength,
        });
      });
    };

    window.addEventListener("pointermove", onMove, { passive: true });
    return () => {
      window.removeEventListener("pointermove", onMove);
      if (raf) window.cancelAnimationFrame(raf);
    };
  }, [open]);

  function triggerExcited() {
    setExcited(true);
    if (winkTimerRef.current) window.clearTimeout(winkTimerRef.current);
    winkTimerRef.current = window.setTimeout(() => setExcited(false), 520);
  }

  async function sendText(raw: string) {
    const text = raw.trim();
    if (!text || busy) return;

    const userMsg: ChatMsg = {
      id: `u-${Date.now()}`,
      role: "user",
      content: text,
    };

    const nextHistory = [...messages, userMsg];
    setMessages(nextHistory);
    setInput("");
    setBusy(true);

    const controller = new AbortController();
    const timeoutId = window.setTimeout(() => controller.abort(), 12000);

    try {
      const payloadMessages = nextHistory
        .filter((m) => m.id !== "welcome")
        .slice(-8)
        .map(({ role, content }) => ({ role, content }));

      const resp = await fetch(CHAT_ENDPOINT, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: controller.signal,
        body: JSON.stringify({
          mode: "public",
          messages: payloadMessages,
          portfolioContext: portfolioContext.slice(0, 2600),
        }),
      });

      const data = (await resp.json().catch(() => ({}))) as {
        reply?: string;
        error?: string;
      };

      const replyText = data.reply;
      if (!resp.ok || !replyText) {
        setMessages((prev) => [
          ...prev,
          {
            id: `e-${Date.now()}`,
            role: "assistant",
            content:
              data.error ||
              "Abhi chat connect nahi ho pa raha — aap seedha contact.chetanprajapat@gmail.com par email kar sakte hain ya /contact page visit kar sakte hain.",
          },
        ]);
        return;
      }

      setMessages((prev) => [
        ...prev,
        {
          id: `a-${Date.now()}`,
          role: "assistant",
          content: replyText,
        },
      ]);
    } catch (err) {
      const timedOut =
        err instanceof DOMException && err.name === "AbortError";
      setMessages((prev) => [
        ...prev,
        {
          id: `e-${Date.now()}`,
          role: "assistant",
          content: timedOut
            ? "Reply thoda slow aa raha hai — ek baar phir try karein!"
            : "Network issue aa gaya — thodi der baad try karein ya contact.chetanprajapat@gmail.com par message karein.",
        },
      ]);
    } finally {
      window.clearTimeout(timeoutId);
      setBusy(false);
    }
  }

  function resetChat() {
    setMessages([WELCOME_MESSAGE]);
    setInput("");
  }

  const showStarters = messages.length === 1 && !busy;

  return (
    <>
      {/* Floating Chat Panel */}
      <AnimatePresence>
        {open ? (
          <motion.section
            role="dialog"
            aria-label="Chetan AI Assistant"
            initial={{ opacity: 0, y: 16, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 12, scale: 0.96 }}
            transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
            className="fixed inset-x-3 bottom-20 z-[90] flex max-h-[72dvh] flex-col overflow-hidden rounded-[1.35rem] border border-violet-500/25 bg-white/95 shadow-[0_24px_60px_-18px_rgba(15,23,42,0.28)] backdrop-blur-xl sm:inset-x-auto sm:bottom-22 sm:left-6 sm:h-[31rem] sm:w-[23.5rem] dark:border-white/14 dark:bg-[#11101d]/95 dark:shadow-[0_28px_70px_-16px_rgba(0,0,0,0.82),0_0_32px_-12px_rgba(139,92,246,0.3)]"
          >
            {/* Top twilight hairline */}
            <span
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-0 top-0 h-[2.5px] bg-gradient-to-r from-violet-500 via-fuchsia-400 to-sky-400"
            />

            {/* Header */}
            <div className="flex items-center justify-between gap-2 border-b border-ink/10 px-4 py-3 dark:border-white/10">
              <div className="flex min-w-0 items-center gap-2.5">
                <button
                  type="button"
                  onClick={triggerExcited}
                  aria-label="Chetan AI mascot"
                  className="relative grid size-10 shrink-0 cursor-pointer place-items-center rounded-full border border-ink/10 bg-white shadow-xs transition-transform active:scale-95 dark:border-white/12 dark:bg-[#1a182d]"
                >
                  <ChatBuddy
                    size={34}
                    blinking={blinking}
                    excited={excited}
                    thinking={busy}
                    hovering={open}
                  />
                  <span className="absolute bottom-0 right-0 size-2.5 rounded-full border-2 border-white bg-emerald-400 dark:border-[#11101d]" />
                </button>
                <div className="min-w-0">
                  <p className="truncate text-[0.9rem] font-semibold leading-tight text-ink">
                    Chetan AI
                  </p>
                  <p className="truncate text-[0.68rem] text-ink-soft">
                    {busy ? "Typing reply…" : "Portfolio Assistant · Online"}
                  </p>
                </div>
              </div>

              <div className="flex shrink-0 items-center gap-1">
                <button
                  type="button"
                  onClick={resetChat}
                  title="New chat"
                  aria-label="Clear chat"
                  className="grid size-8 cursor-pointer place-items-center rounded-lg text-ink-soft transition-colors hover:bg-ink/[0.06] hover:text-ink dark:hover:bg-white/[0.08]"
                >
                  <RotateCcw className="size-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  title="Close chat"
                  aria-label="Close chat"
                  className="grid size-8 cursor-pointer place-items-center rounded-lg text-ink-soft transition-colors hover:bg-ink/[0.06] hover:text-ink dark:hover:bg-white/[0.08]"
                >
                  <X className="size-4" />
                </button>
              </div>
            </div>

            {/* Messages */}
            <div
              ref={scrollRef}
              className="flex-1 space-y-3 overflow-y-auto px-4 py-3.5"
            >
              {messages.map((m) => {
                const isUser = m.role === "user";
                return (
                  <div
                    key={m.id}
                    className={cn(
                      "flex",
                      isUser ? "justify-end" : "justify-start"
                    )}
                  >
                    <div
                      className={cn(
                        "max-w-[85%] whitespace-pre-wrap break-words rounded-2xl px-3.5 py-2.5 text-[0.84rem] leading-relaxed",
                        isUser
                          ? "rounded-br-sm bg-gradient-to-br from-violet-600 to-indigo-600 text-white shadow-sm"
                          : "rounded-bl-sm border border-ink/8 bg-paper-tint text-ink dark:border-white/10 dark:bg-white/[0.06]"
                      )}
                    >
                      {m.content}
                    </div>
                  </div>
                );
              })}

              {busy ? (
                <div className="flex justify-start">
                  <div className="rounded-2xl rounded-bl-sm border border-ink/8 bg-paper-tint px-3.5 py-2 dark:border-white/10 dark:bg-white/[0.06]">
                    <TypingDots />
                  </div>
                </div>
              ) : null}

              {showStarters ? (
                <div className="pt-1">
                  <p className="mb-2 text-[0.66rem] font-semibold uppercase tracking-wider text-ink-soft/75">
                    Quick questions
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {STARTER_PROMPTS.map((q) => (
                      <button
                        key={q}
                        type="button"
                        onClick={() => void sendText(q)}
                        className="cursor-pointer rounded-full border border-violet-500/20 bg-violet-500/[0.07] px-3 py-1.5 text-[0.73rem] font-medium text-ink transition-colors hover:border-violet-500/45 hover:bg-violet-500/15 dark:border-violet-400/25 dark:bg-violet-400/10"
                      >
                        {q}
                      </button>
                    ))}
                  </div>
                </div>
              ) : null}
            </div>

            {/* Composer */}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void sendText(input);
              }}
              className="flex items-center gap-2 border-t border-ink/10 bg-paper/70 px-3 py-2.5 dark:border-white/10 dark:bg-black/20"
            >
              <input
                ref={inputRef}
                type="text"
                value={input}
                onChange={(e) => setInput(e.target.value)}
                placeholder="Ask about Chetan's work…"
                maxLength={500}
                className="h-10 min-w-0 flex-1 rounded-xl border border-ink/12 bg-white px-3 text-[0.9rem] sm:text-[0.83rem] text-ink outline-none transition-colors placeholder:text-ink-soft/55 focus:border-violet-500/70 dark:border-white/12 dark:bg-[#0d0b17] dark:focus:border-violet-400/70"
              />
              <button
                type="submit"
                disabled={busy || !input.trim()}
                aria-label="Send message"
                className="grid size-10 shrink-0 cursor-pointer place-items-center rounded-xl bg-gradient-to-br from-violet-600 via-indigo-600 to-sky-500 text-white shadow-sm transition-all hover:brightness-105 disabled:cursor-not-allowed disabled:opacity-45"
              >
                <Send className="size-4" strokeWidth={2} />
              </button>
            </form>
          </motion.section>
        ) : null}
      </AnimatePresence>

      {/* Clean Circular Character Launcher + Hover Bubble (bottom-left) */}
      <div
        className="fixed bottom-5 left-4 z-[90] flex items-center gap-2.5 sm:bottom-6 sm:left-6"
        onMouseEnter={() => {
          setHovering(true);
          setGreetingIdx((i) => (i + 1) % HOVER_GREETINGS.length);
        }}
        onMouseLeave={() => setHovering(false)}
      >
        <motion.button
          ref={fabRef}
          type="button"
          whileTap={{ scale: 0.9 }}
          whileHover={{ scale: 1.06 }}
          transition={{ type: "spring", stiffness: 420, damping: 24 }}
          onClick={() => {
            triggerExcited();
            setOpen((v) => !v);
            if (!open) window.setTimeout(() => inputRef.current?.focus(), 180);
          }}
          aria-label={open ? "Close Chetan AI" : "Open Chetan AI"}
          className={cn(
            "relative grid size-13 shrink-0 cursor-pointer place-items-center rounded-full border transition-shadow duration-200 sm:size-14",
            "bg-white/95 text-ink border-ink/12 shadow-[0_12px_28px_-10px_rgba(15,23,42,0.22)] hover:border-violet-500/45 hover:shadow-[0_14px_34px_-10px_rgba(99,102,241,0.38)]",
            "dark:bg-[#151326]/95 dark:text-white dark:border-white/14 dark:shadow-[0_14px_32px_-10px_rgba(0,0,0,0.75)] dark:hover:border-violet-400/55 dark:hover:shadow-[0_14px_36px_-10px_rgba(139,92,246,0.45)]"
          )}
        >
          <AnimatePresence mode="wait" initial={false}>
            {open ? (
              <motion.span
                key="close"
                initial={{ opacity: 0, rotate: -60, scale: 0.7 }}
                animate={{ opacity: 1, rotate: 0, scale: 1 }}
                exit={{ opacity: 0, rotate: 60, scale: 0.7 }}
                transition={{ duration: 0.16 }}
                className="grid place-items-center"
              >
                <X className="size-5" strokeWidth={2.2} />
              </motion.span>
            ) : (
              <motion.span
                key="buddy"
                initial={{ opacity: 0, scale: 0.78 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.78 }}
                transition={{ duration: 0.18 }}
                className="grid place-items-center"
              >
                <ChatBuddy
                  size={40}
                  eyeOffset={eyeOffset}
                  blinking={blinking}
                  excited={excited}
                  hovering={hovering}
                />
              </motion.span>
            )}
          </AnimatePresence>

          {/* Subtle online status dot */}
          {!open ? (
            <span
              aria-hidden="true"
              className="absolute right-0.5 top-0.5 size-3 rounded-full border-2 border-white bg-emerald-400 dark:border-[#151326]"
            />
          ) : null}
        </motion.button>

        {/* Clean Hover Speech Bubble (desktop hover only, clickable to open) */}
        <AnimatePresence>
          {!open && hovering ? (
            <motion.button
              type="button"
              initial={{ opacity: 0, x: -8, scale: 0.94 }}
              animate={{ opacity: 1, x: 0, scale: 1 }}
              exit={{ opacity: 0, x: -6, scale: 0.95 }}
              transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
              onClick={() => {
                triggerExcited();
                setOpen(true);
                window.setTimeout(() => inputRef.current?.focus(), 180);
              }}
              className="hidden cursor-pointer whitespace-nowrap rounded-full border border-ink/12 bg-white/95 px-3.5 py-2 text-[0.78rem] font-medium text-ink shadow-[0_10px_26px_-10px_rgba(15,23,42,0.22)] backdrop-blur-md sm:inline-flex sm:items-center dark:border-white/14 dark:bg-[#151326]/95 dark:text-white dark:shadow-[0_12px_28px_-10px_rgba(0,0,0,0.72)]"
            >
              {HOVER_GREETINGS[greetingIdx] ?? "Tell me something…"}
            </motion.button>
          ) : null}
        </AnimatePresence>
      </div>
    </>
  );
}
