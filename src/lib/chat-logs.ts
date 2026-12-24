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
  deviceModel?: string;
  visitorName?: string;
  adminLabel?: string;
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
  visitorName?: string;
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

let cachedDeviceModel: string | null = null;

type NavigatorWithUaData = Navigator & {
  userAgentData?: {
    platform?: string;
    getHighEntropyValues?: (
      hints: string[],
    ) => Promise<{ model?: string; platformVersion?: string; platform?: string }>;
  };
};

/**
 * Resolves the clearest device model / OS version the browser legally exposes
 * (cached once per tab — zero network requests, zero AI credits).
 */
export async function resolveDeviceModel(): Promise<string | undefined> {
  if (cachedDeviceModel !== null) return cachedDeviceModel || undefined;
  if (typeof window === "undefined") return undefined;

  const ua = window.navigator.userAgent || "";
  const nav = window.navigator as NavigatorWithUaData;

  try {
    // Modern Chrome / Edge / Android Client Hints
    const high = await nav.userAgentData?.getHighEntropyValues?.([
      "model",
      "platformVersion",
      "platform",
    ]);
    if (high) {
      const plat = (high.platform || nav.userAgentData?.platform || "").trim();
      const ver = (high.platformVersion || "").trim();
      const model = (high.model || "").trim();
      const major = Number.parseInt(ver.split(".")[0] ?? "", 10);

      if (/android/i.test(plat)) {
        const osStr = Number.isFinite(major) && major > 0 ? `Android ${major}` : "Android";
        cachedDeviceModel = model ? `${osStr} · ${model}` : osStr;
        return cachedDeviceModel;
      }
      if (/windows/i.test(plat)) {
        cachedDeviceModel =
          Number.isFinite(major) && major >= 13
            ? "Windows 11"
            : Number.isFinite(major) && major >= 1
              ? "Windows 10"
              : "Windows";
        return cachedDeviceModel;
      }
      if (/macos/i.test(plat)) {
        const cleanVer = ver.split(".").slice(0, 2).join(".");
        cachedDeviceModel = cleanVer ? `macOS ${cleanVer}` : "macOS";
        return cachedDeviceModel;
      }
    }
  } catch {
    // Fall back to UA string parsing
  }

  // iPhone / iPad
  if (/iPhone/i.test(ua)) {
    const ios = ua.match(/OS (\d+[_.]\d+)/i)?.[1]?.replace(/_/g, ".");
    cachedDeviceModel = ios ? `iPhone · iOS ${ios}` : "iPhone";
    return cachedDeviceModel;
  }
  if (/iPad/i.test(ua)) {
    const ios = ua.match(/OS (\d+[_.]\d+)/i)?.[1]?.replace(/_/g, ".");
    cachedDeviceModel = ios ? `iPad · iOS ${ios}` : "iPad";
    return cachedDeviceModel;
  }

  // Android UA fallback (e.g. "Android 14; I2301 Build/...")
  const androidMatch = ua.match(/Android\s+([\d.]+)(?:;\s*([^;)]+?))?(?:\s+Build\/|\))/i);
  if (androidMatch) {
    const ver = androidMatch[1]?.split(".")[0];
    const model = androidMatch[2]?.trim();
    const cleanModel =
      model && !/^K$|^wv$|^en[-_]/i.test(model) ? model.slice(0, 32) : "";
    const osStr = ver ? `Android ${ver}` : "Android";
    cachedDeviceModel = cleanModel ? `${osStr} · ${cleanModel}` : osStr;
    return cachedDeviceModel;
  }

  const macMatch = ua.match(/Mac OS X (\d+[_.]\d+)/i);
  if (macMatch?.[1]) {
    cachedDeviceModel = `macOS ${macMatch[1].replace(/_/g, ".")}`;
    return cachedDeviceModel;
  }

  if (/Windows NT 10\.0/i.test(ua)) {
    cachedDeviceModel = "Windows 10/11";
    return cachedDeviceModel;
  }

  cachedDeviceModel = "";
  return undefined;
}

const NAME_STOPWORDS = new Set([
  "not",
  "here",
  "looking",
  "asking",
  "interested",
  "building",
  "just",
  "a",
  "an",
  "the",
  "fine",
  "good",
  "great",
  "bored",
  "testing",
  "back",
  "sorry",
  "admin",
  "chetan",
  "nirvaan",
  "bot",
  "ai",
  "student",
  "developer",
  "free",
  "ready",
  "sure",
  "ok",
  "okay",
  "bhai",
  "bro",
  "yaar",
  "from",
  "trying",
  "using",
  "visiting",
  "confused",
  "happy",
  "sad",
  "working",
  "noob",
  "nobda",
  "hacker",
  "gamer",
  "topper",
  "busy",
  "tired",
  "done",
  "new",
  "old",
  "cool",
  "nice",
  "doing",
  "going",
  "coming",
  "calling",
  "texting",
  "asking",
  "checking",
  "planning",
  "searching",
  "kya",
  "hai",
  "hoon",
  "hu",
  "me",
  "mein",
  "mera",
  "teri",
  "tera",
  "nahi",
  "nhi",
  "timepass",
  "sir",
  "mam",
  "boss",
  "friend",
  "dost",
]);

/**
 * Extracts a visitor's self-introduced name from natural English/Hinglish messages
 * (e.g. "mera naam Rahul hai", "I'm Priya Sharma", "my name is Amit").
 */
export function extractVisitorName(rawText: string): string | undefined {
  const text = rawText.trim();
  if (!text || text.length > 160) return undefined;

  const patterns = [
    /\b(?:mera\s+(?:naam|name)|my\s+name\s+is|call\s+me)\s+([a-zA-Z]{2,18}(?:\s+[a-zA-Z]{2,18})?)(?=\s+(?:hai|he|h|hu|hoon|from|and|here)\b|[.,!?\s]*$)/i,
    /\b(?:i\s+am|i'm|im|myself|this\s+is|main|mai)\s+([a-zA-Z]{2,18}(?:\s+[a-zA-Z]{2,18})?)(?=\s+(?:hoon|hu|bol|speaking|here|from|and)\b|[.,!?\s]*$)/i,
  ];

  for (const re of patterns) {
    const match = text.match(re)?.[1]?.trim();
    if (!match) continue;
    const words = match.split(/\s+/).slice(0, 2);
    if (words.some((w) => NAME_STOPWORDS.has(w.toLowerCase()))) continue;
    return words
      .map((w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase())
      .join(" ");
  }
  return undefined;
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

    const deviceModel = await resolveDeviceModel();

    const payload = stripUndefined({
      sessionId: input.sessionId.slice(0, 80),
      deviceId: input.deviceId.slice(0, 64),
      ...(deviceModel ? { deviceModel: deviceModel.slice(0, 60) } : {}),
      ...(input.visitorName ? { visitorName: input.visitorName.slice(0, 48) } : {}),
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
    // Merge preserves any adminLabel Chetan set on this session from /admin
    await setDoc(doc(db, CHAT_LOG_COLLECTION, input.sessionId), payload, {
      merge: true,
    });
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

  const deviceModel =
    typeof raw["deviceModel"] === "string" && raw["deviceModel"]
      ? raw["deviceModel"]
      : undefined;
  const visitorName =
    typeof raw["visitorName"] === "string" && raw["visitorName"]
      ? raw["visitorName"]
      : undefined;
  const adminLabel =
    typeof raw["adminLabel"] === "string" && raw["adminLabel"]
      ? raw["adminLabel"]
      : undefined;
  const ip = typeof raw["ip"] === "string" && raw["ip"] ? raw["ip"] : undefined;
  const city = typeof raw["city"] === "string" && raw["city"] ? raw["city"] : undefined;
  const country =
    typeof raw["country"] === "string" && raw["country"] ? raw["country"] : undefined;

  return {
    sessionId: typeof raw["sessionId"] === "string" && raw["sessionId"] ? raw["sessionId"] : id,
    deviceId: typeof raw["deviceId"] === "string" && raw["deviceId"] ? raw["deviceId"] : "unknown",
    ...(deviceModel ? { deviceModel } : {}),
    ...(visitorName ? { visitorName } : {}),
    ...(adminLabel ? { adminLabel } : {}),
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

/**
 * Sets a private admin nickname/label across all loaded sessions belonging to one deviceId.
 * Uses existing chat_sessions rules (no new Firestore rule required).
 */
export async function updateDeviceAdminLabel(
  sessionIds: string[],
  label: string,
): Promise<void> {
  if (!isFirebaseConfigured || !sessionIds.length) return;
  const clean = label.trim().slice(0, 48);
  const db = await getDb();
  const { doc, writeBatch } = await import("firebase/firestore");
  const batch = writeBatch(db);
  for (const id of sessionIds.slice(0, 400)) {
    batch.update(doc(db, CHAT_LOG_COLLECTION, id), { adminLabel: clean });
  }
  await batch.commit();
}

function csvCell(val: string | number | boolean): string {
  const s = String(val).replace(/"/g, '""');
  return `"${s}"`;
}

export function exportChatSessionsCsv(sessions: ChatSession[]): void {
  const headers = [
    "Session ID",
    "Device ID",
    "Name / Label",
    "Device Model",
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
    const displayName = s.adminLabel || s.visitorName || "";
    const msgs: ChatLogMessage[] = s.messages.length
      ? s.messages
      : [{ role: "user", text: s.lastUserPrompt, ts: s.lastActiveAt }];
    for (const m of msgs) {
      rows.push(
        [
          s.sessionId,
          s.deviceId,
          displayName,
          s.deviceModel ?? "",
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
