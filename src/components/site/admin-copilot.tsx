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
import { getAuthClient, getDb } from "@/lib/firebase";
import { type Message } from "@/lib/content";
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

const INLINE_MD_RE =
  /(\*\*[^*\n]+\*\*|__[^_\n]+__|`[^`\n]+`|\*(?!\s)[^*\n]+(?<!\s)\*|https?:\/\/[^\s)>,]+|[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}|(?<![/\w])\/(?:admin|contact|projects|apps|freelance|about|resume|arcade|race|blog)(?![\w/-]))/g;

function renderCopilotInline(text: string, prefix: string) {
  return text.split(INLINE_MD_RE).map((part, idx) => {
    if (!part) return null;
    const key = `${prefix}-${idx}`;

    if (
      (part.startsWith("**") && part.endsWith("**")) ||
      (part.startsWith("__") && part.endsWith("__"))
    ) {
      return (
        <strong key={key} className="font-semibold text-ink">
          {part.slice(2, -2)}
        </strong>
      );
    }

    if (part.startsWith("`") && part.endsWith("`")) {
      return (
        <code
          key={key}
          className="rounded-md border border-violet-500/20 bg-violet-500/[0.08] px-1.5 py-0.5 font-mono text-[0.76rem] text-violet-700 dark:border-violet-400/25 dark:bg-violet-400/12 dark:text-violet-200"
        >
          {part.slice(1, -1)}
        </code>
      );
    }

    if (part.startsWith("*") && part.endsWith("*") && part.length > 2) {
      return (
        <em key={key} className="italic text-ink/90">
          {part.slice(1, -1)}
        </em>
      );
    }

    if (/^https?:\/\//i.test(part)) {
      const cleanUrl = part.replace(/[.,;!?]+$/, "");
      const trailing = part.slice(cleanUrl.length);
      return (
        <span key={key}>
          <a
            href={cleanUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="font-medium text-violet-600 underline decoration-violet-500/40 underline-offset-2 hover:text-indigo-600 dark:text-sky-300"
          >
            {cleanUrl.replace(/^https?:\/\/(www\.)?/i, "")}
          </a>
          {trailing}
        </span>
      );
    }

    if (/^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/.test(part)) {
      return (
        <a
          key={key}
          href={`mailto:${part}`}
          className="font-medium text-violet-600 underline decoration-violet-500/40 underline-offset-2 hover:text-indigo-600 dark:text-sky-300"
        >
          {part}
        </a>
      );
    }

    if (/^\/(?:admin|contact|projects|apps|freelance|about|resume|arcade|race|blog)$/i.test(part)) {
      return (
        <span
          key={key}
          className="inline-flex items-center rounded-md border border-violet-500/20 bg-violet-500/[0.08] px-1.5 py-0.5 font-mono text-[0.75rem] font-medium text-violet-700 dark:border-violet-400/25 dark:bg-violet-400/12 dark:text-violet-200"
        >
          {part}
        </span>
      );
    }

    return <span key={key}>{part}</span>;
  });
}

type CopilotBlock =
  | { type: "h"; level: number; text: string }
  | { type: "code"; lang: string; code: string }
  | { type: "quote"; lines: string[] }
  | { type: "table"; headers: string[]; rows: string[][] }
  | { type: "ul"; items: string[] }
  | { type: "ol"; items: string[] }
  | { type: "hr" }
  | { type: "p"; lines: string[] };

function parseTableRow(line: string): string[] {
  return line
    .trim()
    .replace(/^\|/, "")
    .replace(/\|$/, "")
    .split("|")
    .map((c) => c.trim());
}

function isTableSeparator(line: string): boolean {
  return /^\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)+\|?$/.test(line.trim());
}

function parseCopilotBlocks(content: string): CopilotBlock[] {
  const lines = content.replace(/\r\n/g, "\n").split("\n");
  const blocks: CopilotBlock[] = [];
  let i = 0;

  while (i < lines.length) {
    const raw = lines[i] ?? "";
    const line = raw.trim();

    if (!line) {
      i += 1;
      continue;
    }

    // Fenced code / template block
    if (line.startsWith("```")) {
      const lang = line.slice(3).trim();
      const codeLines: string[] = [];
      i += 1;
      while (i < lines.length && !(lines[i] ?? "").trim().startsWith("```")) {
        codeLines.push(lines[i] ?? "");
        i += 1;
      }
      i += 1; // skip closing fence
      blocks.push({ type: "code", lang, code: codeLines.join("\n") });
      continue;
    }

    // Horizontal rule
    if (/^(?:---|\*\*\*|___)$/.test(line)) {
      blocks.push({ type: "hr" });
      i += 1;
      continue;
    }

    // Heading
    const headingMatch = line.match(/^(#{1,4})\s+(.+)$/);
    if (headingMatch?.[1] && headingMatch[2]) {
      blocks.push({
        type: "h",
        level: headingMatch[1].length,
        text: headingMatch[2],
      });
      i += 1;
      continue;
    }

    // Markdown table
    const nextLine = (lines[i + 1] ?? "").trim();
    if (line.includes("|") && isTableSeparator(nextLine)) {
      const headers = parseTableRow(line);
      const rows: string[][] = [];
      i += 2;
      while (i < lines.length) {
        const rowLine = (lines[i] ?? "").trim();
        if (!rowLine || !rowLine.includes("|")) break;
        rows.push(parseTableRow(rowLine));
        i += 1;
      }
      blocks.push({ type: "table", headers, rows });
      continue;
    }

    // Blockquote
    if (line.startsWith(">")) {
      const qLine = line.replace(/^>\s?/, "");
      const prev = blocks[blocks.length - 1];
      if (prev && prev.type === "quote") {
        prev.lines.push(qLine);
      } else {
        blocks.push({ type: "quote", lines: [qLine] });
      }
      i += 1;
      continue;
    }

    // Bullet list
    const bulletMatch = line.match(/^(?:•|\*|-)\s+(.+)$/);
    if (bulletMatch?.[1]) {
      const prev = blocks[blocks.length - 1];
      if (prev && prev.type === "ul") {
        prev.items.push(bulletMatch[1]);
      } else {
        blocks.push({ type: "ul", items: [bulletMatch[1]] });
      }
      i += 1;
      continue;
    }

    // Numbered list
    const numMatch = line.match(/^\d+[.)]\s+(.+)$/);
    if (numMatch?.[1]) {
      const prev = blocks[blocks.length - 1];
      if (prev && prev.type === "ol") {
        prev.items.push(numMatch[1]);
      } else {
        blocks.push({ type: "ol", items: [numMatch[1]] });
      }
      i += 1;
      continue;
    }

    // Paragraph
    const prev = blocks[blocks.length - 1];
    if (prev && prev.type === "p") {
      prev.lines.push(line);
    } else {
      blocks.push({ type: "p", lines: [line] });
    }
    i += 1;
  }

  return blocks;
}

function CopilotRichMessage({
  content,
  onCopyBlock,
}: {
  content: string;
  onCopyBlock: (text: string) => void;
}) {
  const blocks = useMemo(() => parseCopilotBlocks(content), [content]);

  return (
    <div className="space-y-3 text-[0.86rem] leading-[1.65] text-ink/90">
      {blocks.map((block, bIdx) => {
        if (block.type === "hr") {
          return <hr key={`b-${bIdx}`} className="border-ink/10" />;
        }

        if (block.type === "h") {
          return (
            <div
              key={`b-${bIdx}`}
              className={cn(
                "flex items-center gap-2 pt-1",
                block.level <= 2 && "border-b border-ink/10 pb-1.5"
              )}
            >
              <span
                aria-hidden="true"
                className="h-3.5 w-1 shrink-0 rounded-full bg-gradient-to-b from-violet-500 to-sky-400"
              />
              <p
                className={cn(
                  "font-semibold tracking-tight text-ink",
                  block.level <= 2 ? "text-[0.9rem]" : "text-[0.83rem] text-violet-700 dark:text-violet-300"
                )}
              >
                {renderCopilotInline(block.text, `h-${bIdx}`)}
              </p>
            </div>
          );
        }

        if (block.type === "code") {
          return (
            <div
              key={`b-${bIdx}`}
              className="overflow-hidden rounded-xl border border-ink/12 bg-[#141324] text-slate-100 shadow-xs"
            >
              <div className="flex items-center justify-between gap-2 border-b border-white/10 bg-white/[0.04] px-3 py-1.5">
                <span className="font-mono text-[0.66rem] uppercase tracking-wider text-violet-300">
                  {block.lang || "template"}
                </span>
                <button
                  type="button"
                  onClick={() => onCopyBlock(block.code)}
                  className="inline-flex cursor-pointer items-center gap-1 rounded-md border border-white/15 bg-white/[0.06] px-2 py-0.5 text-[0.66rem] font-medium text-white/85 transition-colors hover:bg-white/15"
                >
                  <Copy className="size-2.5" /> Copy block
                </button>
              </div>
              <pre className="overflow-x-auto whitespace-pre-wrap break-words px-3.5 py-2.5 font-mono text-[0.77rem] leading-relaxed text-slate-100">
                {block.code}
              </pre>
            </div>
          );
        }

        if (block.type === "quote") {
          return (
            <blockquote
              key={`b-${bIdx}`}
              className="rounded-r-xl border-l-[3px] border-violet-500 bg-violet-500/[0.06] px-3.5 py-2.5 text-[0.83rem] text-ink/90 dark:border-violet-400 dark:bg-violet-400/10"
            >
              {block.lines.map((l, lIdx) => (
                <p key={`q-${bIdx}-${lIdx}`} className={lIdx > 0 ? "mt-1" : undefined}>
                  {renderCopilotInline(l, `q-${bIdx}-${lIdx}`)}
                </p>
              ))}
            </blockquote>
          );
        }

        if (block.type === "table") {
          return (
            <div
              key={`b-${bIdx}`}
              className="overflow-x-auto rounded-xl border border-ink/12 bg-paper"
            >
              <table className="w-full min-w-[260px] border-collapse text-left text-[0.79rem]">
                <thead>
                  <tr className="border-b border-ink/10 bg-violet-500/[0.07] dark:bg-violet-400/10">
                    {block.headers.map((h, hIdx) => (
                      <th
                        key={`th-${bIdx}-${hIdx}`}
                        className="px-3 py-2 font-semibold text-ink"
                      >
                        {renderCopilotInline(h, `th-${bIdx}-${hIdx}`)}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {block.rows.map((row, rIdx) => (
                    <tr
                      key={`tr-${bIdx}-${rIdx}`}
                      className="border-b border-ink/8 last:border-b-0"
                    >
                      {row.map((cell, cIdx) => (
                        <td
                          key={`td-${bIdx}-${rIdx}-${cIdx}`}
                          className="px-3 py-2 text-ink/85"
                        >
                          {renderCopilotInline(cell, `td-${bIdx}-${rIdx}-${cIdx}`)}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          );
        }

        if (block.type === "ul") {
          return (
            <ul key={`b-${bIdx}`} className="space-y-1.5 pl-0.5">
              {block.items.map((item, iIdx) => (
                <li key={`ul-${bIdx}-${iIdx}`} className="flex items-start gap-2.5">
                  <span
                    aria-hidden="true"
                    className="mt-[0.55rem] size-1.5 shrink-0 rounded-full bg-gradient-to-br from-violet-500 to-sky-400"
                  />
                  <span className="min-w-0 flex-1">
                    {renderCopilotInline(item, `ul-${bIdx}-${iIdx}`)}
                  </span>
                </li>
              ))}
            </ul>
          );
        }

        if (block.type === "ol") {
          return (
            <ol key={`b-${bIdx}`} className="space-y-2 pl-0.5">
              {block.items.map((item, iIdx) => (
                <li key={`ol-${bIdx}-${iIdx}`} className="flex items-start gap-2.5">
                  <span className="mt-0.5 grid size-5 shrink-0 place-items-center rounded-md bg-violet-500/12 font-mono text-[0.68rem] font-bold text-violet-700 dark:bg-violet-400/15 dark:text-violet-200">
                    {iIdx + 1}
                  </span>
                  <span className="min-w-0 flex-1">
                    {renderCopilotInline(item, `ol-${bIdx}-${iIdx}`)}
                  </span>
                </li>
              ))}
            </ol>
          );
        }

        return (
          <p key={`b-${bIdx}`} className="break-words">
            {block.lines.map((l, lIdx) => (
              <span key={`p-${bIdx}-${lIdx}`}>
                {lIdx > 0 ? <br /> : null}
                {renderCopilotInline(l, `p-${bIdx}-${lIdx}`)}
              </span>
            ))}
          </p>
        );
      })}
    </div>
  );
}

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
  const [inboxSnap, setInboxSnap] = useState<{
    unreadNew: number;
    readPending: number;
    replied: number;
    todayTotal: number;
    unreadList: Array<{
      name: string;
      purpose: string;
      budget: string;
      when: string;
    }>;
  } | null>(null);
  const [loadingStats, setLoadingStats] = useState(false);

  const scrollRef = useRef<HTMLDivElement>(null);

  const loadSnapshot = useCallback(async () => {
    setLoadingStats(true);
    try {
      const [statsRes, msgsRes] = await Promise.allSettled([
        fetchSheetStats(),
        (async () => {
          const db = await getDb();
          const { collection, getDocs, orderBy, query } = await import(
            "firebase/firestore"
          );
          const snap = await getDocs(
            query(collection(db, "messages"), orderBy("createdAt", "desc"))
          );
          return snap.docs.map((d) => ({
            id: d.id,
            ...(d.data() as Omit<Message, "id">),
          }));
        })(),
      ]);

      if (statsRes.status === "fulfilled") {
        setSheetStats(statsRes.value);
      }

      if (msgsRes.status === "fulfilled") {
        const list = msgsRes.value;
        const startOfToday = new Date();
        startOfToday.setHours(0, 0, 0, 0);
        const todayMs = startOfToday.getTime();

        const unread = list.filter((m) => !m.read && !m.replied);
        const readPending = list.filter((m) => Boolean(m.read) && !m.replied);
        const replied = list.filter((m) => Boolean(m.replied));
        const todayTotal = list.filter((m) => m.createdAt >= todayMs).length;

        setInboxSnap({
          unreadNew: unread.length,
          readPending: readPending.length,
          replied: replied.length,
          todayTotal,
          unreadList: unread.slice(0, 5).map((m) => ({
            name: m.name,
            purpose: m.purpose || "General enquiry",
            budget: m.budget || "Not specified",
            when: new Date(m.createdAt).toLocaleString(),
          })),
        });
      }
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
    if (inboxSnap) {
      lines.push(
        `Inbox status (exact): ${inboxSnap.unreadNew} NEW UNREAD enquiries, ${inboxSnap.readPending} already READ (awaiting reply — do NOT report these as new!), ${inboxSnap.replied} replied, ${inboxSnap.todayTotal} received today.`
      );
      if (inboxSnap.unreadList.length) {
        lines.push(
          `Latest NEW UNREAD enquiries:\n${inboxSnap.unreadList
            .map((m) => `- ${m.name} | ${m.purpose} | Budget: ${m.budget} | ${m.when}`)
            .join("\n")}`
        );
      } else {
        lines.push(
          "No new unread enquiries right now — Chetan has already read all existing messages."
        );
      }
    } else {
      lines.push(`Unread inbox enquiries: ${unreadMessages}.`);
    }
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
  }, [entrySummary, inboxSnap, unreadMessages, sheetStats, totalViews]);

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
              {
                label: "Unread New",
                value: String(inboxSnap ? inboxSnap.unreadNew : unreadMessages),
              },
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
          data-lenis-prevent=""
          data-lenis-prevent-wheel=""
          data-lenis-prevent-touch=""
          onWheel={(e) => e.stopPropagation()}
          onTouchMove={(e) => e.stopPropagation()}
          className="flex-1 space-y-4 overflow-y-auto overscroll-contain px-5 py-4 [scrollbar-width:thin] [scrollbar-color:rgba(139,92,246,0.35)_transparent] [&::-webkit-scrollbar]:w-1.5 [&::-webkit-scrollbar-track]:bg-transparent [&::-webkit-scrollbar-thumb]:rounded-full [&::-webkit-scrollbar-thumb]:bg-violet-500/30 hover:[&::-webkit-scrollbar-thumb]:bg-violet-500/50"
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
                    "rounded-2xl px-4 py-3 text-[0.86rem] leading-relaxed",
                    isUser
                      ? "max-w-[82%] whitespace-pre-wrap break-words rounded-br-sm bg-gradient-to-br from-violet-600 to-indigo-600 text-white shadow-sm"
                      : "w-full max-w-[94%] rounded-bl-sm border border-ink/10 bg-paper-tint/70 text-ink shadow-[0_2px_12px_-6px_rgba(15,23,42,0.12)] sm:w-auto sm:min-w-[14rem]"
                  )}
                >
                  {isUser ? (
                    <p className="whitespace-pre-wrap break-words">{m.content}</p>
                  ) : (
                    <CopilotRichMessage
                      content={m.content}
                      onCopyBlock={(txt) => void copyText(`${m.id}-blk`, txt)}
                    />
                  )}
                  {!isUser && m.id !== "copilot-welcome" ? (
                    <div className="mt-3 flex items-center justify-end border-t border-ink/8 pt-2">
                      <button
                        type="button"
                        onClick={() => void copyText(m.id, m.content)}
                        className="inline-flex cursor-pointer items-center gap-1 rounded-md border border-ink/12 bg-paper px-2.5 py-1 text-[0.68rem] font-medium text-ink-soft transition-colors hover:border-violet-500/35 hover:text-ink"
                      >
                        {copiedId === m.id ? (
                          <>
                            <Check className="size-3 text-emerald-500" /> Copied
                          </>
                        ) : (
                          <>
                            <Copy className="size-3" /> Copy reply
                          </>
                        )}
                      </button>
                    </div>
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
