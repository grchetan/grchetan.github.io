import { getDb, isFirebaseConfigured } from "@/lib/firebase";
import { deviceFromUa } from "@/lib/site-analytics";

export const CHAT_LOG_COLLECTION = "chat_sessions";
const MAX_LOG_MESSAGES = 40;
const MAX_TEXT_LEN = 600;

export type ChatReplyMode = "live" | "fallback" | "local";

export type ChatLogMessage = {
  role: "user" | "assistant";
  text: string;
  ts: number;
  mode?: ChatReplyMode;
};

export type ChatSessionMeta = {
  ip?: string;
  city?: string;
  country?: string;
  mode?: ChatReplyMode;
};

export type ChatSession = {
  sessionId: string;
  deviceId: string;
  ip?: string;
  city?: string;
  country?: string;
  device: string;
  browser: string;
  isMobile: boolean;
  screen: string;
  page: string;
  startedAt: number;
  lastActiveAt: number;
  durationSec: number;
  messageCount: number;
  userMessageCount: number;
  leadOpened: boolean;
  leadSubmitted: boolean;
  lastUserPrompt: string;
  lastReplyMode: ChatReplyMode;
  messages: ChatLogMessage[];
};

export type ChatSessionWriteInput = {
  sessionId: string;
  deviceId: string;
  startedAt: number;
  page: string;
  ip?: string;
  city?: string;
  country?: string;
  leadOpened: boolean;
  leadSubmitted: boolean;
  messages: ChatLogMessage[];
};

function stripUndefined<T extends Record<string, unknown>>(obj: T): T {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(obj)) {
    if (v !== undefined) out[k] = v;
  }
  return out as T;
}

export function getOrCreateDeviceId(): string {
  if (typeof window === "undefined") return "server";
  try {
    let id = window.localStorage.getItem("visitor-id");
    if (!id) {
      id = `${Math.random().toString(36).slice(2, 10)}${Date.now().toString(36)}`;
      window.localStorage.setItem("visitor-id", id);
    }
    return id.slice(0, 64);
  } catch {
    return `anon-${Date.now().toString(36)}`;
  }
}

export function createChatSessionId(deviceId: string, startedAt = Date.now()): string {
  const cleanDevice = deviceId.replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 20) || "anon";
  const rand = Math.random().toString(36).slice(2, 7);
  return `cs_${cleanDevice}_${startedAt.toString(36)}_${rand}`;
}

export function detectBrowser(ua = ""): string {
  if (/Edg\//i.test(ua)) return "Edge";
  if (/OPR\/|Opera/i.test(ua)) return "Opera";
  if (/SamsungBrowser/i.test(ua)) return "Samsung";
  if (/Firefox\//i.test(ua)) return "Firefox";
  if (/Chrome\//i.test(ua) && !/Chromium/i.test(ua)) return "Chrome";
  if (/Safari\//i.test(ua) && !/Chrome\//i.test(ua)) return "Safari";
  return "Browser";
}

export function isMobileUa(ua = ""): boolean {
  return /Android|iPhone|iPad|iPod|Mobile|Opera Mini|IEMobile/i.test(ua);
}

export function formatDuration(seconds: number): string {
  const s = Math.max(0, Math.round(seconds));
  if (s < 60) return `${s}s`;
  const m = Math.floor(s / 60);
  const remS = s % 60;
  if (m < 60) return remS > 0 ? `${m}m ${remS}s` : `${m}m`;
  const h = Math.floor(m / 60);
  const remM = m % 60;
  return remM > 0 ? `${h}h ${remM}m` : `${h}h`;
}

/**
 * Fire-and-forget optimized session writer:
 * - Zero Gemini/AI calls
 * - Zero Firestore reads before writing (1 compact doc per chat session)
 * - Caps stored messages so every doc stays tiny (~4-12 KB)
 * - Silently ignores errors so visitor chat never slows down or fails
 */
export async function saveChatSessionSnapshot(
  input: ChatSessionWriteInput,
): Promise<void> {
  if (typeof window === "undefined" || !isFirebaseConfigured) return;
  if (!input.sessionId || !input.messages.length) return;

  try {
    const ua = window.navigator.userAgent || "";
    const trimmedMessages: ChatLogMessage[] = input.messages
      .slice(-MAX_LOG_MESSAGES)
      .map((m) =>
        stripUndefined({
          role: m.role,
          text: m.text.slice(0, MAX_TEXT_LEN),
          ts: m.ts,
          ...(m.mode ? { mode: m.mode } : {}),
        }),
      );

    const firstMsgTs = trimmedMessages[0]?.ts ?? input.startedAt;
    const lastMsgTs = trimmedMessages[trimmedMessages.length - 1]?.ts ?? Date.now();
    const startedAt = Math.min(input.startedAt, firstMsgTs);
    const lastActiveAt = Math.max(startedAt, lastMsgTs);
    const durationSec = Math.max(0, Math.round((lastActiveAt - startedAt) / 1000));

    let lastUserPrompt = "";
    let userMessageCount = 0;
    let lastReplyMode: ChatReplyMode = "live";
    for (const m of trimmedMessages) {
      if (m.role === "user") {
        userMessageCount += 1;
        lastUserPrompt = m.text.slice(0, 160);
      } else if (m.mode) {
        lastReplyMode = m.mode;
      }
    }

    const payload = stripUndefined({
      sessionId: input.sessionId.slice(0, 80),
      deviceId: input.deviceId.slice(0, 64),
      ...(input.ip ? { ip: input.ip.slice(0, 45) } : {}),
      ...(input.city ? { city: input.city.slice(0, 60) } : {}),
      ...(input.country ? { country: input.country.slice(0, 8) } : {}),
      device: deviceFromUa(ua),
      browser: detectBrowser(ua),
      isMobile: isMobileUa(ua),
      screen: `${window.screen.width}x${window.screen.height}`,
      page: (input.page || "/").slice(0, 120),
      startedAt,
      lastActiveAt,
      durationSec,
      messageCount: trimmedMessages.length,
      userMessageCount,
      leadOpened: Boolean(input.leadOpened),
      leadSubmitted: Boolean(input.leadSubmitted),
      lastUserPrompt,
      lastReplyMode,
      messages: trimmedMessages,
    });

    const db = await getDb();
    const { doc, setDoc } = await import("firebase/firestore");
    await setDoc(doc(db, CHAT_LOG_COLLECTION, input.sessionId), payload);
  } catch {
    // Logging must never disturb or slow down the live chat experience
  }
}

function normaliseSession(raw: Record<string, unknown>, id: string): ChatSession {
  const rawMsgs = Array.isArray(raw["messages"]) ? raw["messages"] : [];
  const messages: ChatLogMessage[] = rawMsgs
    .filter(
      (m): m is Record<string, unknown> =>
        Boolean(m) &&
        typeof m === "object" &&
        ((m as Record<string, unknown>)["role"] === "user" ||
          (m as Record<string, unknown>)["role"] === "assistant") &&
        typeof (m as Record<string, unknown>)["text"] === "string",
    )
    .map((m) => {
      const modeVal = m["mode"];
      const validMode: ChatReplyMode | undefined =
        modeVal === "live" || modeVal === "fallback" || modeVal === "local"
          ? modeVal
          : undefined;
      return {
        role: m["role"] === "user" ? "user" : "assistant",
        text: String(m["text"] ?? ""),
        ts: typeof m["ts"] === "number" ? m["ts"] : 0,
        ...(validMode ? { mode: validMode } : {}),
      };
    });

  const startedAt = typeof raw["startedAt"] === "number" ? raw["startedAt"] : 0;
  const lastActiveAt =
    typeof raw["lastActiveAt"] === "number" ? raw["lastActiveAt"] : startedAt;
  const rawMode = raw["lastReplyMode"];
  const lastReplyMode: ChatReplyMode =
    rawMode === "fallback" || rawMode === "local" ? rawMode : "live";

  const ip = typeof raw["ip"] === "string" && raw["ip"] ? raw["ip"] : undefined;
  const city = typeof raw["city"] === "string" && raw["city"] ? raw["city"] : undefined;
  const country =
    typeof raw["country"] === "string" && raw["country"] ? raw["country"] : undefined;

  return {
    sessionId: typeof raw["sessionId"] === "string" && raw["sessionId"] ? raw["sessionId"] : id,
    deviceId: typeof raw["deviceId"] === "string" && raw["deviceId"] ? raw["deviceId"] : "unknown",
    ...(ip ? { ip } : {}),
    ...(city ? { city } : {}),
    ...(country ? { country } : {}),
    device: typeof raw["device"] === "string" && raw["device"] ? raw["device"] : "Other",
    browser: typeof raw["browser"] === "string" && raw["browser"] ? raw["browser"] : "Browser",
    isMobile: Boolean(raw["isMobile"]),
    screen: typeof raw["screen"] === "string" ? raw["screen"] : "—",
    page: typeof raw["page"] === "string" && raw["page"] ? raw["page"] : "/",
    startedAt,
    lastActiveAt,
    durationSec:
      typeof raw["durationSec"] === "number"
        ? raw["durationSec"]
        : Math.max(0, Math.round((lastActiveAt - startedAt) / 1000)),
    messageCount:
      typeof raw["messageCount"] === "number" ? raw["messageCount"] : messages.length,
    userMessageCount:
      typeof raw["userMessageCount"] === "number"
        ? raw["userMessageCount"]
        : messages.filter((m) => m.role === "user").length,
    leadOpened: Boolean(raw["leadOpened"]),
    leadSubmitted: Boolean(raw["leadSubmitted"]),
    lastUserPrompt:
      typeof raw["lastUserPrompt"] === "string" ? raw["lastUserPrompt"] : "",
    lastReplyMode,
    messages,
  };
}

export async function fetchChatSessions(max = 250): Promise<ChatSession[]> {
  if (!isFirebaseConfigured) return [];
  const db = await getDb();
  const { collection, getDocs, limit, orderBy, query } = await import(
    "firebase/firestore"
  );
  const snap = await getDocs(
    query(
      collection(db, CHAT_LOG_COLLECTION),
      orderBy("lastActiveAt", "desc"),
      limit(max),
    ),
  );
  return snap.docs.map((d) =>
    normaliseSession(d.data() as Record<string, unknown>, d.id),
  );
}

export async function deleteChatSession(sessionId: string): Promise<void> {
  if (!isFirebaseConfigured) return;
  const db = await getDb();
  const { deleteDoc, doc } = await import("firebase/firestore");
  await deleteDoc(doc(db, CHAT_LOG_COLLECTION, sessionId));
}

function csvCell(val: string | number | boolean): string {
  const s = String(val).replace(/"/g, '""');
  return `"${s}"`;
}

export function exportChatSessionsCsv(sessions: ChatSession[]): void {
  const headers = [
    "Session ID",
    "Device ID",
    "IP",
    "Location",
    "OS",
    "Browser",
    "Screen",
    "Page",
    "Started At",
    "Last Active",
    "Duration (sec)",
    "User Messages",
    "Lead Opened",
    "Lead Submitted",
    "Role",
    "Time",
    "Mode",
    "Message",
  ];
  const rows: string[] = [headers.map(csvCell).join(",")];

  for (const s of sessions) {
    const loc = [s.city, s.country].filter(Boolean).join(", ");
    const msgs: ChatLogMessage[] = s.messages.length
      ? s.messages
      : [{ role: "user", text: s.lastUserPrompt, ts: s.lastActiveAt }];
    for (const m of msgs) {
      rows.push(
        [
          s.sessionId,
          s.deviceId,
          s.ip ?? "",
          loc,
          s.device,
          s.browser,
          s.screen,
          s.page,
          s.startedAt ? new Date(s.startedAt).toISOString() : "",
          s.lastActiveAt ? new Date(s.lastActiveAt).toISOString() : "",
          s.durationSec,
          s.userMessageCount,
          s.leadOpened,
          s.leadSubmitted,
          m.role,
          m.ts ? new Date(m.ts).toISOString() : "",
          m.mode ?? "",
          m.text,
        ]
          .map(csvCell)
          .join(","),
      );
    }
  }

  const blob = new Blob([rows.join("\n")], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `nirvaan-chat-logs-${new Date().toISOString().slice(0, 10)}.csv`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
