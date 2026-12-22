import { useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { MessageSquare, RotateCcw, Send, Sparkles, X } from "lucide-react";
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

  const scrollRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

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

    try {
      const payloadMessages = nextHistory
        .filter((m) => m.id !== "welcome")
        .slice(-10)
        .map(({ role, content }) => ({ role, content }));

      const resp = await fetch(CHAT_ENDPOINT, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mode: "public",
          messages: payloadMessages,
          portfolioContext,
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
    } catch {
      setMessages((prev) => [
        ...prev,
        {
          id: `e-${Date.now()}`,
          role: "assistant",
          content:
            "Network issue aa gaya — thodi der baad try karein ya contact.chetanprajapat@gmail.com par message karein.",
        },
      ]);
    } finally {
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
                <span className="relative grid size-9 shrink-0 place-items-center rounded-xl bg-gradient-to-br from-violet-600 via-indigo-500 to-sky-500 font-display text-sm font-bold text-white shadow-sm">
                  C
                  <span className="absolute -bottom-0.5 -right-0.5 size-2.5 rounded-full border-2 border-white bg-emerald-400 dark:border-[#11101d]" />
                </span>
                <div className="min-w-0">
                  <p className="truncate text-[0.9rem] font-semibold leading-tight text-ink">
                    Chetan AI
                  </p>
                  <p className="truncate text-[0.68rem] text-ink-soft">
                    Portfolio Assistant · Online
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

      {/* Floating Launcher FAB (bottom-left so it never overlaps Back-to-top on bottom-right) */}
      <button
        type="button"
        onClick={() => {
          setOpen((v) => !v);
          if (!open) window.setTimeout(() => inputRef.current?.focus(), 180);
        }}
        aria-label={open ? "Close Chetan AI" : "Open Chetan AI"}
        className="group fixed bottom-5 left-4 z-[90] flex h-12 cursor-pointer items-center gap-2 rounded-full border border-white/20 bg-gradient-to-r from-violet-600 via-indigo-600 to-sky-500 px-3.5 text-white shadow-[0_14px_34px_-10px_rgba(99,102,241,0.72)] transition-all duration-200 hover:-translate-y-0.5 hover:brightness-105 sm:bottom-6 sm:left-6 sm:px-4"
      >
        {open ? (
          <X className="size-5" strokeWidth={2.2} />
        ) : (
          <>
            <span className="relative flex size-6 items-center justify-center">
              <Sparkles className="size-4.5" strokeWidth={2} />
              <span className="absolute -right-0.5 -top-0.5 size-2 rounded-full bg-emerald-300 ring-2 ring-indigo-600" />
            </span>
            <span className="hidden text-[0.78rem] font-semibold tracking-wide sm:inline">
              Ask Chetan AI
            </span>
            <MessageSquare className="size-4 sm:hidden" strokeWidth={2} />
          </>
        )}
      </button>
    </>
  );
}
