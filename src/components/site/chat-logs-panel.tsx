import { useCallback, useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import {
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Copy,
  Download,
  Globe,
  Laptop,
  MessageSquareText,
  Pencil,
  RefreshCw,
  Search,
  Smartphone,
  Sparkles,
  Trash2,
  Users,
  X,
} from "lucide-react";
import {
  deleteChatSession,
  exportChatSessionsCsv,
  fetchChatSessions,
  formatDuration,
  updateDeviceAdminLabel,
  type ChatSession,
} from "@/lib/chat-logs";
import { cn } from "@/lib/utils";

type FilterKey =
  | "all"
  | "returning"
  | "lead_intent"
  | "lead_sent"
  | "mobile"
  | "desktop"
  | "fallback";

type ViewMode = "sessions" | "devices";

type DeviceGroup = {
  deviceId: string;
  displayName?: string;
  isAdminLabel: boolean;
  latestModel?: string;
  sessions: ChatSession[];
  sessionCount: number;
  totalUserMsgs: number;
  totalDurationSec: number;
  firstSeen: number;
  lastSeen: number;
  latestIp?: string;
  latestLoc?: string;
  latestOs: string;
  latestBrowser: string;
  isMobile: boolean;
  anyLeadOpened: boolean;
  anyLeadSubmitted: boolean;
};

function shortTime(ts: number): string {
  if (!ts) return "—";
  return new Date(ts).toLocaleString(undefined, {
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function clockTime(ts: number): string {
  if (!ts) return "";
  return new Date(ts).toLocaleTimeString(undefined, {
    hour: "2-digit",
    minute: "2-digit",
  });
}

function readErr(err: unknown): string {
  if (err && typeof err === "object") {
    const code = (err as { code?: string }).code;
    if (code === "permission-denied") {
      return "Firestore permission denied on 'chat_sessions'. Add the security rule shown below in Firebase Console.";
    }
    const msg = (err as { message?: string }).message;
    if (msg) return msg;
  }
  return "Could not load chat sessions.";
}

const RULES_SNIPPET = `match /chat_sessions/{sessionId} {
  allow create, update: if request.resource.data.messages.size() <= 40;
  allow read, delete: if request.auth != null
    && request.auth.token.email == 'chetanprajapat340@gmail.com';
}`;

export function ChatLogsPanel() {
  const [sessions, setSessions] = useState<ChatSession[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [queryText, setQueryText] = useState("");
  const [filter, setFilter] = useState<FilterKey>("all");
  const [viewMode, setViewMode] = useState<ViewMode>("sessions");
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [renamingDeviceId, setRenamingDeviceId] = useState<string | null>(null);
  const [labelDraft, setLabelDraft] = useState("");
  const [savingLabel, setSavingLabel] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const rows = await fetchChatSessions(250);
      setSessions(rows);
    } catch (err) {
      setError(readErr(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const deviceSessionCounts = useMemo(() => {
    const map = new Map<string, number>();
    for (const s of sessions) {
      map.set(s.deviceId, (map.get(s.deviceId) ?? 0) + 1);
    }
    return map;
  }, [sessions]);

  // Share any adminLabel or auto-captured visitorName across all sessions of the same device
  const deviceDisplayMap = useMemo(() => {
    const map = new Map<string, { name: string; isAdmin: boolean }>();
    for (const s of sessions) {
      if (s.adminLabel?.trim()) {
        map.set(s.deviceId, { name: s.adminLabel.trim(), isAdmin: true });
      }
    }
    for (const s of sessions) {
      if (!map.has(s.deviceId) && s.visitorName?.trim()) {
        map.set(s.deviceId, { name: s.visitorName.trim(), isAdmin: false });
      }
    }
    return map;
  }, [sessions]);

  const stats = useMemo(() => {
    const totalSessions = sessions.length;
    const totalQuestions = sessions.reduce((acc, s) => acc + s.userMessageCount, 0);
    const uniqueDevices = deviceSessionCounts.size;
    let returningDevices = 0;
    for (const count of deviceSessionCounts.values()) {
      if (count >= 2) returningDevices += 1;
    }
    const avgDurationSec = totalSessions
      ? Math.round(
          sessions.reduce((acc, s) => acc + s.durationSec, 0) / totalSessions,
        )
      : 0;
    const leadIntents = sessions.filter((s) => s.leadOpened).length;
    const leadsSent = sessions.filter((s) => s.leadSubmitted).length;

    return {
      totalSessions,
      totalQuestions,
      uniqueDevices,
      returningDevices,
      avgDurationSec,
      leadIntents,
      leadsSent,
    };
  }, [sessions, deviceSessionCounts]);

  const filteredSessions = useMemo(() => {
    const q = queryText.trim().toLowerCase();
    return sessions.filter((s) => {
      if (filter === "returning" && (deviceSessionCounts.get(s.deviceId) ?? 0) < 2) {
        return false;
      }
      if (filter === "lead_intent" && !s.leadOpened && !s.leadSubmitted) return false;
      if (filter === "lead_sent" && !s.leadSubmitted) return false;
      if (filter === "mobile" && !s.isMobile) return false;
      if (filter === "desktop" && s.isMobile) return false;
      if (
        filter === "fallback" &&
        s.lastReplyMode !== "fallback" &&
        s.lastReplyMode !== "local" &&
        !s.messages.some((m) => m.mode === "fallback" || m.mode === "local")
      ) {
        return false;
      }

      if (!q) return true;

      const displayName = deviceDisplayMap.get(s.deviceId)?.name ?? "";
      if (
        s.deviceId.toLowerCase().includes(q) ||
        s.sessionId.toLowerCase().includes(q) ||
        displayName.toLowerCase().includes(q) ||
        (s.adminLabel ?? "").toLowerCase().includes(q) ||
        (s.visitorName ?? "").toLowerCase().includes(q) ||
        (s.deviceModel ?? "").toLowerCase().includes(q) ||
        (s.ip ?? "").toLowerCase().includes(q) ||
        (s.city ?? "").toLowerCase().includes(q) ||
        (s.country ?? "").toLowerCase().includes(q) ||
        s.device.toLowerCase().includes(q) ||
        s.browser.toLowerCase().includes(q) ||
        s.page.toLowerCase().includes(q) ||
        s.lastUserPrompt.toLowerCase().includes(q)
      ) {
        return true;
      }
      return s.messages.some((m) => m.text.toLowerCase().includes(q));
    });
  }, [sessions, queryText, filter, deviceSessionCounts, deviceDisplayMap]);

  const deviceGroups = useMemo<DeviceGroup[]>(() => {
    const map = new Map<string, ChatSession[]>();
    for (const s of filteredSessions) {
      const list = map.get(s.deviceId);
      if (list) list.push(s);
      else map.set(s.deviceId, [s]);
    }
    const groups: DeviceGroup[] = [];
    for (const [deviceId, list] of map.entries()) {
      const sorted = [...list].sort((a, b) => b.lastActiveAt - a.lastActiveAt);
      const latest = sorted[0];
      if (!latest) continue;
      const oldest = sorted[sorted.length - 1] ?? latest;
      const latestWithIp = sorted.find((x) => x.ip);
      const latestLocStr = [
        sorted.find((x) => x.city)?.city,
        sorted.find((x) => x.country)?.country,
      ]
        .filter(Boolean)
        .join(", ");
      const ipVal = latestWithIp?.ip;
      const modelVal = sorted.find((x) => x.deviceModel)?.deviceModel;
      const displayInfo = deviceDisplayMap.get(deviceId);
      groups.push({
        deviceId,
        ...(displayInfo ? { displayName: displayInfo.name } : {}),
        isAdminLabel: Boolean(displayInfo?.isAdmin),
        ...(modelVal ? { latestModel: modelVal } : {}),
        sessions: sorted,
        sessionCount: sorted.length,
        totalUserMsgs: sorted.reduce((acc, x) => acc + x.userMessageCount, 0),
        totalDurationSec: sorted.reduce((acc, x) => acc + x.durationSec, 0),
        firstSeen: oldest.startedAt || oldest.lastActiveAt,
        lastSeen: latest.lastActiveAt,
        ...(ipVal ? { latestIp: ipVal } : {}),
        ...(latestLocStr ? { latestLoc: latestLocStr } : {}),
        latestOs: latest.device,
        latestBrowser: latest.browser,
        isMobile: latest.isMobile,
        anyLeadOpened: sorted.some((x) => x.leadOpened),
        anyLeadSubmitted: sorted.some((x) => x.leadSubmitted),
      });
    }
    return groups.sort((a, b) => b.lastSeen - a.lastSeen);
  }, [filteredSessions, deviceDisplayMap]);

  async function saveDeviceLabel(deviceId: string) {
    const ids = sessions.filter((s) => s.deviceId === deviceId).map((s) => s.sessionId);
    if (!ids.length) return;
    setSavingLabel(true);
    try {
      const clean = labelDraft.trim().slice(0, 48);
      await updateDeviceAdminLabel(ids, clean);
      setSessions((prev) =>
        prev.map((s) => {
          if (s.deviceId !== deviceId) return s;
          if (!clean) {
            const { adminLabel: _old, ...rest } = s;
            return rest;
          }
          return { ...s, adminLabel: clean };
        }),
      );
      setRenamingDeviceId(null);
      setLabelDraft("");
      toast.success(clean ? `Labeled as "${clean}"` : "Label cleared");
    } catch (err) {
      toast.error(readErr(err));
    } finally {
      setSavingLabel(false);
    }
  }

  async function handleDelete(sessionId: string) {
    if (!window.confirm("Delete this chat session permanently?")) return;
    setDeletingId(sessionId);
    try {
      await deleteChatSession(sessionId);
      setSessions((prev) => prev.filter((s) => s.sessionId !== sessionId));
      if (expandedId === sessionId) setExpandedId(null);
      toast.success("Chat session deleted.");
    } catch (err) {
      toast.error(readErr(err));
    } finally {
      setDeletingId(null);
    }
  }

  function copyText(value: string, label: string) {
    void navigator.clipboard
      ?.writeText(value)
      .then(() => toast.success(`${label} copied`))
      .catch(() => toast.error("Copy failed"));
  }

  const filterChips: { id: FilterKey; label: string }[] = [
    { id: "all", label: "All" },
    { id: "returning", label: "Returning" },
    { id: "lead_intent", label: "Lead Intent" },
    { id: "lead_sent", label: "Lead Sent" },
    { id: "mobile", label: "Mobile" },
    { id: "desktop", label: "Desktop" },
    { id: "fallback", label: "Fallback" },
  ];

  return (
    <div className="space-y-5">
      {/* Header Controls */}
      <div className="plate flex flex-col gap-3 rounded-2xl px-4 py-4 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between sm:px-5">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <MessageSquareText className="size-4 shrink-0 text-chrome-2" />
            <h2 className="truncate text-[1rem] font-semibold text-ink sm:text-[1.05rem]">
              NIRVAAN Conversation Logs
            </h2>
          </div>
          <p className="mt-0.5 text-[0.74rem] leading-snug text-ink-soft sm:text-[0.76rem]">
            Saved in Firestore (<code className="font-mono text-[0.7rem]">chat_sessions</code>) · 1 doc/session · 0 AI credits · latest 250.
          </p>
        </div>

        <div className="flex w-full items-center gap-2 sm:w-auto">
          <button
            type="button"
            disabled={!filteredSessions.length}
            onClick={() => {
              exportChatSessionsCsv(filteredSessions);
              toast.success("Exported CSV.");
            }}
            className="press-btn-outline flex-1 justify-center !py-1.5 !px-3 !text-[0.74rem] disabled:opacity-50 sm:flex-none sm:!text-[0.76rem]"
          >
            <Download className="size-3.5" /> Export CSV
          </button>
          <button
            type="button"
            disabled={loading}
            onClick={() => void load()}
            className="press-btn-outline flex-1 justify-center !py-1.5 !px-3 !text-[0.74rem] sm:flex-none sm:!text-[0.76rem]"
          >
            <RefreshCw className={cn("size-3.5", loading && "animate-spin")} />
            Refresh
          </button>
        </div>
      </div>

      {/* KPI Summary */}
      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 sm:gap-3 lg:grid-cols-6">
        {[
          { label: "Sessions", value: stats.totalSessions, icon: MessageSquareText },
          { label: "Questions", value: stats.totalQuestions, icon: Sparkles },
          { label: "Unique Devices", value: stats.uniqueDevices, icon: Users },
          { label: "Returning", value: stats.returningDevices, icon: RefreshCw },
          {
            label: "Avg Duration",
            value: formatDuration(stats.avgDurationSec),
            icon: Clock,
          },
          {
            label: "Leads / Sent",
            value: `${stats.leadIntents} / ${stats.leadsSent}`,
            icon: CheckCircle2,
          },
        ].map((k) => (
          <div key={k.label} className="plate rounded-2xl p-3.5 sm:p-4">
            <div className="flex items-center justify-between gap-1 text-ink-soft">
              <span className="truncate text-[0.62rem] font-semibold uppercase tracking-wider sm:text-[0.66rem]">
                {k.label}
              </span>
              <k.icon className="size-3.5 shrink-0 text-chrome-2" />
            </div>
            <p className="mt-2 font-display text-[1.25rem] font-bold leading-none text-ink sm:text-[1.4rem]">
              {loading ? "—" : k.value}
            </p>
          </div>
        ))}
      </div>

      {/* Error State with Firestore Rule Helper */}
      {error ? (
        <div className="plate rounded-2xl border border-rose-500/30 bg-rose-500/[0.06] p-5 text-[0.82rem]">
          <p className="font-semibold text-rose-600 dark:text-rose-400">{error}</p>
          {error.includes("permission") ? (
            <div className="mt-3">
              <p className="text-[0.75rem] text-ink-soft">
                Paste this inside your Firestore rules in Firebase Console:
              </p>
              <pre className="mt-2 overflow-x-auto rounded-xl border border-ink/12 bg-paper p-3 font-mono text-[0.72rem] text-ink">
                {RULES_SNIPPET}
              </pre>
            </div>
          ) : null}
        </div>
      ) : null}

      {/* Search + Filter + View Mode */}
      <div className="plate space-y-3 rounded-2xl p-3.5 sm:p-4">
        <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center">
          <div className="relative w-full min-w-0 flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-ink-soft" />
            <input
              type="text"
              value={queryText}
              onChange={(e) => setQueryText(e.target.value)}
              placeholder="Search chats, device, IP, OS…"
              className="admin-field !mt-0 !pl-9 !pr-8 !py-2 !text-[0.82rem]"
            />
            {queryText ? (
              <button
                type="button"
                onClick={() => setQueryText("")}
                aria-label="Clear search"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-0.5 text-ink-soft hover:bg-ink/10 hover:text-ink"
              >
                <X className="size-3.5" />
              </button>
            ) : null}
          </div>

          <div className="flex w-full rounded-xl border border-ink/12 bg-paper p-0.5 sm:inline-flex sm:w-auto">
            {(
              [
                { id: "sessions", label: "Sessions" },
                { id: "devices", label: "By Device / IP" },
              ] as const
            ).map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => setViewMode(m.id)}
                className={cn(
                  "flex-1 cursor-pointer rounded-lg px-3 py-1.5 text-[0.74rem] font-medium transition-colors sm:flex-none",
                  viewMode === m.id
                    ? "bg-chrome-2 text-white"
                    : "text-ink-soft hover:text-ink",
                )}
              >
                {m.label}
              </button>
            ))}
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap gap-1.5">
            {filterChips.map((c) => (
              <button
                key={c.id}
                type="button"
                onClick={() => setFilter(c.id)}
                className={cn(
                  "cursor-pointer rounded-full border px-2.5 py-1 text-[0.72rem] font-medium transition-colors",
                  filter === c.id
                    ? "border-chrome-2 bg-chrome-2 text-white"
                    : "border-ink/12 bg-paper text-ink-soft hover:border-ink/25 hover:text-ink",
                )}
              >
                {c.label}
              </button>
            ))}
          </div>
          <span className="text-[0.72rem] text-ink-soft">
            {viewMode === "sessions"
              ? `${filteredSessions.length} session${filteredSessions.length === 1 ? "" : "s"}`
              : `${deviceGroups.length} device${deviceGroups.length === 1 ? "" : "s"}`}
          </span>
        </div>
      </div>

      {/* Content */}
      {loading ? (
        <div className="space-y-3">
          {[0, 1, 2, 3].map((i) => (
            <div
              key={i}
              className="plate h-24 animate-pulse rounded-2xl bg-ink/[0.04]"
            />
          ))}
        </div>
      ) : filteredSessions.length === 0 ? (
        <div className="plate rounded-2xl p-10 text-center">
          <MessageSquareText className="mx-auto size-8 text-ink-soft/45" />
          <p className="mt-3 text-[0.92rem] font-semibold text-ink">
            {sessions.length === 0
              ? "No NIRVAAN chats recorded yet"
              : "No matching chats found"}
          </p>
          <p className="mt-1 text-[0.78rem] text-ink-soft">
            {sessions.length === 0
              ? "Once visitors chat with NIRVAAN on the live site, their full Q&A, device, IP & duration will show up here automatically."
              : "Try clearing the search query or switching filters."}
          </p>
        </div>
      ) : viewMode === "devices" ? (
        <div className="space-y-3">
          {deviceGroups.map((g) => (
            <div key={g.deviceId} className="plate rounded-2xl p-4 sm:p-5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    {g.isMobile ? (
                      <Smartphone className="size-4 text-chrome-2" />
                    ) : (
                      <Laptop className="size-4 text-chrome-2" />
                    )}
                    {g.displayName ? (
                      <span
                        className={cn(
                          "rounded-md px-2 py-0.5 text-[0.76rem] font-semibold",
                          g.isAdminLabel
                            ? "bg-chrome-2/12 text-chrome-2"
                            : "bg-emerald-500/12 text-emerald-700 dark:text-emerald-300",
                        )}
                      >
                        {g.displayName}
                      </span>
                    ) : null}
                    <button
                      type="button"
                      onClick={() => copyText(g.deviceId, "Device ID")}
                      className="cursor-pointer rounded bg-ink/[0.06] px-2 py-0.5 font-mono text-[0.74rem] font-semibold text-ink hover:bg-ink/10"
                      title="Copy Device ID"
                    >
                      {g.deviceId.slice(0, 14)}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setRenamingDeviceId(g.deviceId);
                        setLabelDraft(g.isAdminLabel ? (g.displayName ?? "") : "");
                      }}
                      className="inline-flex cursor-pointer items-center gap-1 rounded-md border border-ink/12 bg-paper px-1.5 py-0.5 text-[0.66rem] text-ink-soft hover:text-ink"
                      title="Set custom name for this device"
                    >
                      <Pencil className="size-2.5" /> {g.isAdminLabel ? "Rename" : "Add name"}
                    </button>
                    {g.sessionCount >= 2 ? (
                      <span className="rounded-full border border-violet-500/30 bg-violet-500/12 px-2 py-0.5 text-[0.66rem] font-semibold text-violet-700 dark:text-violet-300">
                        Returning · {g.sessionCount} visits
                      </span>
                    ) : (
                      <span className="rounded-full border border-ink/12 bg-paper px-2 py-0.5 text-[0.66rem] text-ink-soft">
                        1 visit
                      </span>
                    )}
                    {g.anyLeadSubmitted ? (
                      <span className="rounded-full border border-emerald-500/30 bg-emerald-500/12 px-2 py-0.5 text-[0.66rem] font-semibold text-emerald-700 dark:text-emerald-300">
                        Lead Sent
                      </span>
                    ) : g.anyLeadOpened ? (
                      <span className="rounded-full border border-amber-500/30 bg-amber-500/12 px-2 py-0.5 text-[0.66rem] font-semibold text-amber-700 dark:text-amber-300">
                        Lead Intent
                      </span>
                    ) : null}
                  </div>
                  <p className="text-[0.74rem] text-ink-soft">
                    {g.latestModel || g.latestOs} · {g.latestBrowser}
                    {g.latestIp ? ` · IP: ${g.latestIp}` : ""}
                    {g.latestLoc ? ` (${g.latestLoc})` : ""}
                  </p>
                  {renamingDeviceId === g.deviceId ? (
                    <div className="mt-2 flex flex-wrap items-center gap-1.5">
                      <input
                        autoFocus
                        type="text"
                        value={labelDraft}
                        onChange={(e) => setLabelDraft(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") void saveDeviceLabel(g.deviceId);
                          if (e.key === "Escape") setRenamingDeviceId(null);
                        }}
                        placeholder="e.g. Animesh / Client Rahul"
                        maxLength={48}
                        className="admin-field !mt-0 !w-48 !py-1 !text-[0.74rem]"
                      />
                      <button
                        type="button"
                        disabled={savingLabel}
                        onClick={() => void saveDeviceLabel(g.deviceId)}
                        className="press-btn !py-1 !px-2.5 !text-[0.72rem]"
                      >
                        {savingLabel ? "…" : "Save"}
                      </button>
                      <button
                        type="button"
                        onClick={() => setRenamingDeviceId(null)}
                        className="press-btn-outline !py-1 !px-2.5 !text-[0.72rem]"
                      >
                        Cancel
                      </button>
                    </div>
                  ) : null}
                  <p className="text-[0.72rem] text-ink-soft/80">
                    First seen: {shortTime(g.firstSeen)} · Last seen: {shortTime(g.lastSeen)}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <div className="flex items-center gap-3 rounded-xl border border-ink/10 bg-paper px-3 py-1.5 text-[0.73rem]">
                    <span>
                      <strong className="text-ink">{g.totalUserMsgs}</strong>{" "}
                      <span className="text-ink-soft">msgs</span>
                    </span>
                    <span>
                      <strong className="text-ink">
                        {formatDuration(g.totalDurationSec)}
                      </strong>{" "}
                      <span className="text-ink-soft">total</span>
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setQueryText(g.deviceId);
                      setViewMode("sessions");
                    }}
                    className="press-btn-outline !py-1.5 !px-3 !text-[0.74rem]"
                  >
                    View Chats
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div className="space-y-3">
          {filteredSessions.map((s) => {
            const expanded = expandedId === s.sessionId;
            const totalVisits = deviceSessionCounts.get(s.deviceId) ?? 1;
            const loc = [s.city, s.country].filter(Boolean).join(", ");
            const displayInfo = deviceDisplayMap.get(s.deviceId);
            return (
              <div
                key={s.sessionId}
                className="plate overflow-hidden rounded-2xl transition-colors"
              >
                {/* Row Header */}
                <button
                  type="button"
                  onClick={() => setExpandedId(expanded ? null : s.sessionId)}
                  className="flex w-full cursor-pointer flex-wrap items-start justify-between gap-3 px-4 py-3.5 text-left transition-colors hover:bg-ink/[0.025] sm:px-5"
                >
                  <div className="min-w-0 flex-1 space-y-1.5">
                    <div className="flex flex-wrap items-center gap-1.5">
                      {s.isMobile ? (
                        <Smartphone className="size-3.5 shrink-0 text-chrome-2" />
                      ) : (
                        <Laptop className="size-3.5 shrink-0 text-chrome-2" />
                      )}
                      {displayInfo ? (
                        <span
                          className={cn(
                            "rounded-md px-1.5 py-0.5 text-[0.72rem] font-semibold",
                            displayInfo.isAdmin
                              ? "bg-chrome-2/12 text-chrome-2"
                              : "bg-emerald-500/12 text-emerald-700 dark:text-emerald-300",
                          )}
                        >
                          {displayInfo.name}
                        </span>
                      ) : null}
                      <span
                        className={cn(
                          "font-mono text-[0.72rem]",
                          displayInfo ? "text-ink-soft" : "font-semibold text-ink",
                        )}
                      >
                        {s.deviceId.slice(0, 10)}
                      </span>
                      {totalVisits >= 2 ? (
                        <span className="rounded-full border border-violet-500/30 bg-violet-500/12 px-2 py-0.5 text-[0.64rem] font-semibold text-violet-700 dark:text-violet-300">
                          {totalVisits}× device
                        </span>
                      ) : null}
                      {s.leadSubmitted ? (
                        <span className="rounded-full border border-emerald-500/30 bg-emerald-500/12 px-2 py-0.5 text-[0.64rem] font-semibold text-emerald-700 dark:text-emerald-300">
                          Lead Sent
                        </span>
                      ) : s.leadOpened ? (
                        <span className="rounded-full border border-amber-500/30 bg-amber-500/12 px-2 py-0.5 text-[0.64rem] font-semibold text-amber-700 dark:text-amber-300">
                          Lead Intent
                        </span>
                      ) : null}
                      {s.lastReplyMode !== "live" ? (
                        <span className="rounded-full border border-sky-500/30 bg-sky-500/12 px-2 py-0.5 text-[0.64rem] font-medium text-sky-700 dark:text-sky-300">
                          {s.lastReplyMode}
                        </span>
                      ) : null}
                      <span className="text-[0.7rem] text-ink-soft">
                        {s.deviceModel || s.device} · {s.browser}
                        {s.ip ? ` · ${s.ip}` : ""}
                        {loc ? ` (${loc})` : ""}
                      </span>
                    </div>

                    <p className="truncate text-[0.86rem] font-medium text-ink">
                      {s.lastUserPrompt || "(no prompt text)"}
                    </p>
                  </div>

                  <div className="flex shrink-0 items-center gap-3 text-[0.72rem] text-ink-soft">
                    <div className="text-right">
                      <p className="font-medium text-ink">
                        {s.userMessageCount} Q · {formatDuration(s.durationSec)}
                      </p>
                      <p className="text-[0.68rem]">{shortTime(s.lastActiveAt)}</p>
                    </div>
                    {expanded ? (
                      <ChevronUp className="size-4" />
                    ) : (
                      <ChevronDown className="size-4" />
                    )}
                  </div>
                </button>

                {/* Expanded Thread */}
                {expanded ? (
                  <div className="border-t border-ink/10 bg-paper-tint/30 px-4 py-4 sm:px-5">
                    {/* Metadata bar */}
                    <div className="mb-3 flex flex-wrap items-center justify-between gap-2 text-[0.72rem] text-ink-soft">
                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                        <span className="inline-flex items-center gap-1">
                          <Globe className="size-3" /> Page: <strong>{s.page}</strong>
                        </span>
                        <span>Screen: {s.screen}</span>
                        <span>Started: {shortTime(s.startedAt)}</span>
                        <span>Duration: {formatDuration(s.durationSec)}</span>
                        {s.ip ? <span>IP: {s.ip}</span> : null}
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            setRenamingDeviceId(s.deviceId);
                            setLabelDraft(displayInfo?.isAdmin ? displayInfo.name : "");
                          }}
                          className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-ink/12 bg-paper px-2 py-1 text-[0.7rem] text-ink-soft hover:text-ink"
                        >
                          <Pencil className="size-3" /> {displayInfo?.isAdmin ? "Rename" : "Add name"}
                        </button>
                        <button
                          type="button"
                          onClick={() => copyText(s.deviceId, "Device ID")}
                          className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-ink/12 bg-paper px-2 py-1 text-[0.7rem] text-ink-soft hover:text-ink"
                        >
                          <Copy className="size-3" /> Copy ID
                        </button>
                        <button
                          type="button"
                          onClick={() => setQueryText(s.deviceId)}
                          className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-ink/12 bg-paper px-2 py-1 text-[0.7rem] text-ink-soft hover:text-ink"
                        >
                          <Users className="size-3" /> Same device
                        </button>
                        <button
                          type="button"
                          disabled={deletingId === s.sessionId}
                          onClick={() => void handleDelete(s.sessionId)}
                          className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-rose-500/25 bg-rose-500/[0.06] px-2 py-1 text-[0.7rem] text-rose-600 hover:bg-rose-500/15 disabled:opacity-50 dark:text-rose-400"
                        >
                          <Trash2 className="size-3" /> Delete
                        </button>
                      </div>
                    </div>

                    {/* Inline Rename Input */}
                    {renamingDeviceId === s.deviceId ? (
                      <div className="mb-3 flex flex-wrap items-center gap-2 rounded-xl border border-chrome-2/25 bg-paper p-2.5">
                        <input
                          autoFocus
                          type="text"
                          value={labelDraft}
                          onChange={(e) => setLabelDraft(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === "Enter") void saveDeviceLabel(s.deviceId);
                            if (e.key === "Escape") setRenamingDeviceId(null);
                          }}
                          placeholder="Name this user/device (e.g. Animesh / Client Rahul)"
                          maxLength={48}
                          className="admin-field !mt-0 min-w-[12rem] flex-1 !py-1.5 !text-[0.76rem]"
                        />
                        <button
                          type="button"
                          disabled={savingLabel}
                          onClick={() => void saveDeviceLabel(s.deviceId)}
                          className="press-btn !py-1.5 !px-3 !text-[0.74rem]"
                        >
                          {savingLabel ? "Saving…" : "Save"}
                        </button>
                        <button
                          type="button"
                          onClick={() => setRenamingDeviceId(null)}
                          className="press-btn-outline !py-1.5 !px-3 !text-[0.74rem]"
                        >
                          Cancel
                        </button>
                      </div>
                    ) : null}

                    {/* Q&A Transcript */}
                    <div className="max-h-96 space-y-2.5 overflow-y-auto pr-1 [scrollbar-width:thin]">
                      {s.messages.map((m, idx) => {
                        const isUser = m.role === "user";
                        return (
                          <div
                            key={`${s.sessionId}-${idx}`}
                            className={cn(
                              "flex flex-col",
                              isUser ? "items-end" : "items-start",
                            )}
                          >
                            <div
                              className={cn(
                                "max-w-[88%] whitespace-pre-wrap break-words rounded-2xl px-3.5 py-2 text-[0.8rem] leading-relaxed",
                                isUser
                                  ? "rounded-br-sm bg-gradient-to-br from-violet-600 to-indigo-600 text-white"
                                  : "rounded-bl-sm border border-ink/10 bg-paper text-ink",
                              )}
                            >
                              {m.text}
                            </div>
                            <span className="mt-0.5 px-1 text-[0.65rem] text-ink-soft">
                              {isUser ? "Visitor" : "NIRVAAN"}
                              {m.ts ? ` · ${clockTime(m.ts)}` : ""}
                              {!isUser && m.mode ? ` · ${m.mode}` : ""}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                ) : null}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
