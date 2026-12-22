import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import {
  BarChart3,
  Check,
  Copy,
  FileText,
  Mail,
  RefreshCw,
  RotateCcw,
  Send,
  Sparkles,
  TrendingUp,
} from "lucide-react";
import { getAuthClient } from "@/lib/firebase";
import { fetchSheetStats, type SheetStats } from "@/lib/site-analytics";
import { cn } from "@/lib/utils";

type CopilotMsg = {
  id: string;
  role: "user" | "assistant";
  content: string;
};

type EntrySummary = {
  total: number;
  projects: number;
  apps: number;
  freelance: number;
  featured: number;
};

function resolveChatEndpoint(): string {
  const env = (import.meta.env["VITE_CHAT_API_URL"] as string | undefined)?.trim();
  if (env) return env;
  if (
    typeof window !== "undefined" &&
    /\.github\.io$/i.test(window.location.hostname)
  ) {
    // Canonical www host avoids 308 CORS preflight redirects on POST
    return "https://www.chetanprajapat.in/api/chat";
  }
  return "/api/chat";
}

const CHAT_ENDPOINT = resolveChatEndpoint();

const QUICK_ACTIONS = [
  {
    id: "traffic",
    label: "Analyze Traffic",
    hint: "Views, top pages & referrers",
    icon: BarChart3,
    prompt:
      "Mere live portfolio traffic snapshot ka concise analysis do: kya achha chal raha hai, kaunse pages top par hain, aur next 3 actionable improvements kya hone chahiye?",
  },
  {
    id: "growth",
    label: "Client Growth Plan",
    hint: "Get more freelance leads",
    icon: TrendingUp,
    prompt:
      "Mere published projects, unread enquiries aur views dekh kar mujhe ek crisp 7-day plan do jisse freelance client leads badhein.",
  },
  {
    id: "reply",
    label: "Draft Client Reply",
    hint: "Professional enquiry response",
    icon: Mail,
    prompt:
      "Ek clean, friendly aur professional template likho jisse main ek new freelance client enquiry ka reply de sakoon (scope, timeline aur call slot poochte hue).",
  },
  {
    id: "casestudy",
    label: "Write Case Study",
    hint: "Summary, problem & result",
    icon: FileText,
    prompt:
      "Ek high-converting portfolio project case-study template do (Short Summary, Problem, Solution, Result) jo main Content Studio me directly copy-paste kar sakoon.",
  },
];

export function AdminCopilot({
  entrySummary,
  unreadMessages,
  totalViews,
}: {
  entrySummary: EntrySummary | null;
  unreadMessages: number;
  totalViews: number | null;
}) {
  const [messages, setMessages] = useState<CopilotMsg[]>([
    {
      id: "copilot-welcome",
      role: "assistant",
      content:
        "Studio Copilot ready hai! Main aapke live traffic metrics, published entries, aur client workflows ko analyze karke actionable suggestions, project descriptions, aur client replies draft kar sakta hoon. Upar se koi Quick Action choose karein ya neeche direct poochein.",
    },
  ]);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [sheetStats, setSheetStats] = useState<SheetStats | null>(null);
  const [loadingStats, setLoadingStats] = useState(false);

  const scrollRef = useRef<HTMLDivElement>(null);

  const loadSnapshot = useCallback(async () => {
    setLoadingStats(true);
    try {
      const s = await fetchSheetStats();
      setSheetStats(s);
    } catch {
      // non-fatal — copilot still works with remaining admin metrics
    } finally {
      setLoadingStats(false);
    }
  }, []);

  useEffect(() => {
    void loadSnapshot();
  }, [loadSnapshot]);

  useEffect(() => {
    scrollRef.current?.scrollTo({
      top: scrollRef.current.scrollHeight,
      behavior: "smooth",
    });
  }, [messages, busy]);

  const adminContext = useMemo(() => {
    const lines: string[] = [];
    if (entrySummary) {
      lines.push(
        `Published entries: ${entrySummary.total} total (${entrySummary.projects} projects, ${entrySummary.apps} apps, ${entrySummary.freelance} freelance, ${entrySummary.featured} featured on Home).`
      );
    }
    lines.push(`Unread inbox enquiries: ${unreadMessages}.`);
    if (sheetStats) {
      lines.push(
        `Traffic tracker: ${sheetStats.total} total views, ${sheetStats.unique ?? "N/A"} unique visitors, ${sheetStats.last7 ?? "N/A"} last 7 days, ${sheetStats.today ?? "N/A"} today.`
      );
      if (sheetStats.pages.length) {
        lines.push(
          `Top pages: ${sheetStats.pages
            .slice(0, 6)
            .map((p) => `${p.key} (${p.count})`)
            .join(", ")}.`
        );
      }
      if (sheetStats.referrers.length) {
        lines.push(
          `Top referrers: ${sheetStats.referrers
            .slice(0, 6)
            .map((r) => `${r.key} (${r.count})`)
            .join(", ")}.`
        );
      }
    } else if (totalViews !== null) {
      lines.push(`Total recorded views: ${totalViews}.`);
    }
    return lines.join("\n");
  }, [entrySummary, unreadMessages, sheetStats, totalViews]);

  async function sendPrompt(raw: string) {
    const text = raw.trim();
    if (!text || busy) return;

    const userMsg: CopilotMsg = {
      id: `u-${Date.now()}`,
      role: "user",
      content: text,
    };
    const nextHistory = [...messages, userMsg];
    setMessages(nextHistory);
    setInput("");
    setBusy(true);

    try {
      const auth = await getAuthClient();
      const idToken = await auth.currentUser?.getIdToken();
      if (!idToken) {
        toast.error("Admin session expired. Please sign in again.");
        setBusy(false);
        return;
      }

      const payloadMessages = nextHistory
        .filter((m) => m.id !== "copilot-welcome")
        .slice(-12)
        .map(({ role, content }) => ({ role, content }));

      const resp = await fetch(CHAT_ENDPOINT, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${idToken}`,
        },
        body: JSON.stringify({
          mode: "admin",
          messages: payloadMessages,
          adminContext,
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
              "Could not reach /api/chat. Verify GEMINI_API_KEY and FIREBASE_API_KEY in Vercel environment variables.",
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
            "Request failed — check network connection or verify your Vercel /api/chat deployment.",
        },
      ]);
    } finally {
      setBusy(false);
    }
  }

  async function copyText(id: string, text: string) {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      toast.success("Copied!");
      window.setTimeout(() => setCopiedId((cur) => (cur === id ? null : cur)), 1800);
    } catch {
      toast.error("Copy failed.");
    }
  }

  return (
    <div className="grid gap-6 xl:grid-cols-12">
      {/* Left: Quick Actions + Live Data Context */}
      <div className="space-y-4 xl:col-span-4">
        <div className="plate rounded-2xl p-5">
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-md bg-chrome-2/12 px-2 py-0.5 text-[0.68rem] font-semibold uppercase tracking-wider text-chrome-2">
              <Sparkles className="size-3" /> Live Context
            </span>
            <button
              type="button"
              onClick={() => void loadSnapshot()}
              disabled={loadingStats}
              className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-ink/12 px-2.5 py-1 text-[0.72rem] font-medium text-ink-soft transition-colors hover:text-ink disabled:opacity-50"
            >
              <RefreshCw
                className={cn("size-3", loadingStats && "animate-spin")}
              />
              Refresh
            </button>
          </div>

          <div className="mt-4 grid grid-cols-2 gap-2.5">
            {[
              {
                label: "Published",
                value: entrySummary ? String(entrySummary.total) : "—",
              },
              { label: "Unread Inbox", value: String(unreadMessages) },
              {
                label: "Total Views",
                value: (sheetStats?.total ?? totalViews)?.toLocaleString() ?? "—",
              },
              {
                label: "Last 7 Days",
                value:
                  typeof sheetStats?.last7 === "number"
                    ? sheetStats.last7.toLocaleString()
                    : "—",
              },
            ].map((item) => (
              <div
                key={item.label}
                className="rounded-xl border border-ink/10 bg-paper-tint/50 px-3 py-2.5"
              >
                <p className="text-[0.65rem] font-semibold uppercase tracking-wider text-ink-soft">
                  {item.label}
                </p>
                <p className="mt-1 font-display text-[1.15rem] font-bold leading-none text-ink">
                  {item.value}
                </p>
              </div>
            ))}
          </div>
        </div>

        <div className="plate rounded-2xl p-5">
          <h3 className="text-[0.95rem] font-semibold text-ink">
            Quick Actions
          </h3>
          <p className="mt-0.5 text-[0.76rem] text-ink-soft">
            One-click prompts using your live studio metrics.
          </p>

          <div className="mt-3.5 grid gap-2">
            {QUICK_ACTIONS.map((qa) => (
              <button
                key={qa.id}
                type="button"
                disabled={busy}
                onClick={() => void sendPrompt(qa.prompt)}
                className="group flex w-full cursor-pointer items-start gap-3 rounded-xl border border-ink/10 bg-paper p-3 text-left transition-all hover:border-chrome-2/45 hover:bg-chrome-2/[0.05] disabled:opacity-50"
              >
                <span className="mt-0.5 grid size-8 shrink-0 place-items-center rounded-lg bg-chrome-2/12 text-chrome-2">
                  <qa.icon className="size-4" strokeWidth={1.8} />
                </span>
                <span className="min-w-0">
                  <span className="block text-[0.84rem] font-semibold text-ink">
                    {qa.label}
                  </span>
                  <span className="block text-[0.72rem] text-ink-soft">
                    {qa.hint}
                  </span>
                </span>
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Right: Copilot Chat Workspace */}
      <div className="plate flex h-[36rem] flex-col overflow-hidden rounded-2xl xl:col-span-8">
        <div className="flex items-center justify-between gap-2 border-b border-ink/10 px-5 py-3.5">
          <div className="flex min-w-0 items-center gap-2.5">
            <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-gradient-to-br from-violet-600 via-indigo-500 to-sky-500 text-white shadow-sm">
              <Sparkles className="size-4" />
            </span>
            <div className="min-w-0">
              <h3 className="truncate text-[0.95rem] font-semibold text-ink">
                Studio Copilot
              </h3>
              <p className="truncate text-[0.72rem] text-ink-soft">
                Private analytics, copywriting & reply assistant
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setMessages((prev) => prev.slice(0, 1))}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-ink/12 px-2.5 py-1.5 text-[0.74rem] font-medium text-ink-soft transition-colors hover:text-ink"
          >
            <RotateCcw className="size-3.5" /> Clear
          </button>
        </div>

        <div
          ref={scrollRef}
          className="flex-1 space-y-4 overflow-y-auto px-5 py-4"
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
                    "max-w-[88%] rounded-2xl px-4 py-3 text-[0.86rem] leading-relaxed",
                    isUser
                      ? "bg-gradient-to-br from-violet-600 to-indigo-600 text-white shadow-sm"
                      : "border border-ink/10 bg-paper-tint/70 text-ink"
                  )}
                >
                  <p className="whitespace-pre-wrap break-words">{m.content}</p>
                  {!isUser && m.id !== "copilot-welcome" ? (
                    <button
                      type="button"
                      onClick={() => void copyText(m.id, m.content)}
                      className="mt-2.5 inline-flex cursor-pointer items-center gap-1 rounded-md border border-ink/12 bg-paper px-2 py-0.5 text-[0.68rem] font-medium text-ink-soft transition-colors hover:text-ink"
                    >
                      {copiedId === m.id ? (
                        <>
                          <Check className="size-3 text-emerald-500" /> Copied
                        </>
                      ) : (
                        <>
                          <Copy className="size-3" /> Copy
                        </>
                      )}
                    </button>
                  ) : null}
                </div>
              </div>
            );
          })}

          {busy ? (
            <div className="flex justify-start">
              <div className="inline-flex items-center gap-2 rounded-2xl border border-ink/10 bg-paper-tint/70 px-4 py-3 text-[0.8rem] text-ink-soft">
                <RefreshCw className="size-3.5 animate-spin text-chrome-2" />
                Analyzing & drafting…
              </div>
            </div>
          ) : null}
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            void sendPrompt(input);
          }}
          className="flex flex-col gap-2 border-t border-ink/10 bg-paper-tint/30 p-3.5 sm:flex-row sm:items-center"
        >
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Ask about traffic, paste a client message, or describe a new project…"
            className="admin-field !mt-0 min-w-0 flex-1 text-[0.86rem]"
          />
          <button
            type="submit"
            disabled={busy || !input.trim()}
            className="press-btn min-h-[42px] shrink-0 justify-center disabled:opacity-50 cursor-pointer"
          >
            <Send className="size-3.5" /> Ask
          </button>
        </form>
      </div>
    </div>
  );
}
