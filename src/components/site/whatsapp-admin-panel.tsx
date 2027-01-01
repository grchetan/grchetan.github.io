import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import {
  BookOpen,
  CalendarClock,
  CheckCircle2,
  Loader2,
  MessageCircle,
  Plus,
  Power,
  QrCode,
  RefreshCw,
  Send,
  ShieldCheck,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import { cn } from "@/lib/utils";

type ContactRule = {
  id: string;
  match: string;
  topic: string;
  instruction: string;
};

type StreakState = {
  dayKey: string;
  done: boolean;
  doneReason: string;
  sentHours: number[];
};

type BotConfig = {
  enabled: boolean;
  botMode: "trigger" | "dm";
  triggerPrefix: string;
  allowedNumbers: string[];
  ignoredNumbers: string[];
  ownerStatus?: string;
  quickNotes?: string;
  ownerKnowledge?: string;
  contactRules?: ContactRule[];
  streakEnabled?: boolean;
  streakHours?: number[];
  leetcodeUser?: string;
  githubUser?: string;
};

type PaymentQrMeta = {
  enabled: boolean;
  hasQr: boolean;
  upiId: string;
  updatedAt: number;
};

type PaymentQrPayload = {
  enabled: boolean;
  upiId: string;
  mimeType: string;
  base64: string;
  updatedAt: number;
};

type FollowupItem = {
  id: string;
  source: "auto" | "admin";
  askPermission: boolean;
  status: "scheduled" | "awaiting_ok" | "sent" | "cancelled" | "failed";
  targetJid: string;
  targetPhone: string;
  targetName: string;
  summary: string;
  draftMessage: string;
  dueAt: number;
  sentAt: number;
  createdAt: number;
  lastError: string;
};

function formatIstTime(ms: number): string {
  if (!ms || !Number.isFinite(ms)) return "—";
  try {
    return new Intl.DateTimeFormat("en-IN", {
      timeZone: "Asia/Kolkata",
      day: "numeric",
      month: "short",
      hour: "numeric",
      minute: "2-digit",
      hour12: true,
    }).format(new Date(ms));
  } catch {
    return "—";
  }
}

type BotStatus = {
  connectionState: string;
  qrDataUrl: string;
  connectedUser: string;
  repliedCount: number;
  uptimeMin: number;
  keySource: string;
  streakState?: StreakState;
  paymentQr?: PaymentQrMeta;
  config: BotConfig;
};

const MAX_QR_BYTES = 420_000;
const ALLOWED_QR_MIMES = new Set(["image/png", "image/jpeg", "image/webp"]);

async function prepareHighQualityQrImage(
  file: File,
): Promise<{ mimeType: string; base64: string; dataUrl: string; preservedOriginal: boolean }> {
  const rawDataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ""));
    reader.onerror = () => reject(new Error("Could not read image file."));
    reader.readAsDataURL(file);
  });

  // 1) ZERO quality loss: if uploaded PNG/JPG/WebP already fits <= 420 KB, upload exact original bytes untouched!
  const fileMime = (file.type || "").split(";")[0].trim().toLowerCase();
  const rawBase64 = rawDataUrl.split(",")[1] || "";
  if (
    ALLOWED_QR_MIMES.has(fileMime) &&
    file.size > 0 &&
    file.size <= MAX_QR_BYTES &&
    rawBase64
  ) {
    return {
      mimeType: fileMime,
      base64: rawBase64,
      dataUrl: rawDataUrl,
      preservedOriginal: true,
    };
  }

  // 2) Only when larger than 420 KB (e.g. multi-MB screenshot): resize cleanly to crisp 1440px max
  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error("Invalid image file."));
    el.src = rawDataUrl;
  });
  const maxSides = [1440, 1080];
  for (const maxSide of maxSides) {
    const scale = Math.min(1, maxSide / Math.max(img.width || 1, img.height || 1));
    const w = Math.max(1, Math.round((img.width || 1) * scale));
    const h = Math.max(1, Math.round((img.height || 1) * scale));
    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Canvas unavailable in this browser.");
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";
    // White backdrop keeps transparent PNG QR codes sharp & scannable everywhere
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, w, h);
    ctx.drawImage(img, 0, 0, w, h);

    // Try lossless PNG first (razor-sharp black/white QR modules, zero ringing/blur!)
    const pngUrl = canvas.toDataURL("image/png");
    const pngB64 = pngUrl.split(",")[1] || "";
    const pngBytes = Math.floor((pngB64.length * 3) / 4);
    if (pngBytes > 0 && pngBytes <= MAX_QR_BYTES) {
      return { mimeType: "image/png", base64: pngB64, dataUrl: pngUrl, preservedOriginal: false };
    }

    // Next try high-quality WebP (much sharper edges on QR codes than JPEG)
    for (const q of [0.95, 0.92, 0.88]) {
      const webpUrl = canvas.toDataURL("image/webp", q);
      if (webpUrl.startsWith("data:image/webp;")) {
        const webpB64 = webpUrl.split(",")[1] || "";
        const webpBytes = Math.floor((webpB64.length * 3) / 4);
        if (webpBytes > 0 && webpBytes <= MAX_QR_BYTES) {
          return { mimeType: "image/webp", base64: webpB64, dataUrl: webpUrl, preservedOriginal: false };
        }
      }
    }

    // Final fallback: high-quality JPEG (never blurry low quality!)
    for (const q of [0.95, 0.92, 0.88]) {
      const jpgUrl = canvas.toDataURL("image/jpeg", q);
      const jpgB64 = jpgUrl.split(",")[1] || "";
      const jpgBytes = Math.floor((jpgB64.length * 3) / 4);
      if (jpgBytes > 0 && jpgBytes <= MAX_QR_BYTES) {
        return { mimeType: "image/jpeg", base64: jpgB64, dataUrl: jpgUrl, preservedOriginal: false };
      }
    }
  }
  throw new Error("Image is still too large (>420 KB). Please crop tighter around the QR code.");
}

const LEGACY_CREDS_KEY = "nirvaan_wa_admin_creds_v1";
const PREFS_KEY = "nirvaan_wa_prefs_v2"; // non-secret URL + username (persists permanently)
const SESSION_KEY = "nirvaan_wa_session_v2"; // signed 24h Bearer token (NO plaintext password!)

type SavedPrefs = {
  url: string;
  user: string;
};

type SavedSession = {
  url: string;
  user: string;
  token: string;
  expiresAt: number;
};

function loadPrefs(): SavedPrefs {
  if (typeof window === "undefined") {
    return { url: "http://localhost:3001", user: "chetan" };
  }
  try {
    const raw = window.localStorage.getItem(PREFS_KEY);
    if (!raw) return { url: "http://localhost:3001", user: "chetan" };
    const p = JSON.parse(raw) as Partial<SavedPrefs>;
    return {
      url: typeof p.url === "string" && p.url ? p.url : "http://localhost:3001",
      user: typeof p.user === "string" && p.user ? p.user : "chetan",
    };
  } catch {
    return { url: "http://localhost:3001", user: "chetan" };
  }
}

function savePrefs(prefs: SavedPrefs) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(PREFS_KEY, JSON.stringify(prefs));
  } catch {
    // ignore storage errors
  }
}

function loadSession(): SavedSession | null {
  if (typeof window === "undefined") return null;
  // Purge legacy plaintext-password storage if it ever existed in this browser
  try {
    window.localStorage.removeItem(LEGACY_CREDS_KEY);
  } catch {
    // ignore
  }
  try {
    const raw =
      window.localStorage.getItem(SESSION_KEY) ||
      window.sessionStorage.getItem(SESSION_KEY);
    if (!raw) return null;
    const p = JSON.parse(raw) as Partial<SavedSession>;
    if (
      typeof p.url !== "string" ||
      !p.url ||
      typeof p.token !== "string" ||
      !p.token ||
      typeof p.expiresAt !== "number" ||
      Date.now() > p.expiresAt
    ) {
      window.localStorage.removeItem(SESSION_KEY);
      window.sessionStorage.removeItem(SESSION_KEY);
      return null;
    }
    return {
      url: p.url,
      user: typeof p.user === "string" && p.user ? p.user : "chetan",
      token: p.token,
      expiresAt: p.expiresAt,
    };
  } catch {
    return null;
  }
}

function saveSession(next: SavedSession | null) {
  if (typeof window === "undefined") return;
  try {
    window.sessionStorage.removeItem(SESSION_KEY);
    if (!next) window.localStorage.removeItem(SESSION_KEY);
    else window.localStorage.setItem(SESSION_KEY, JSON.stringify(next));
  } catch {
    // ignore storage errors
  }
}

export function WhatsAppAdminPanel() {
  const [url, setUrl] = useState("http://localhost:3001");
  const [user, setUser] = useState("chetan");
  const [pass, setPass] = useState("");
  const [token, setToken] = useState<string | null>(null);
  const [status, setStatus] = useState<BotStatus | null>(null);
  const [config, setConfig] = useState<BotConfig>({
    enabled: true,
    botMode: "dm",
    triggerPrefix: "!ai",
    allowedNumbers: [],
    ignoredNumbers: [],
    ownerStatus: "",
    quickNotes: "",
    contactRules: [],
    streakEnabled: true,
    streakHours: [8, 11, 14, 20, 23],
    leetcodeUser: "chetanprajapat07",
    githubUser: "grchetan",
  });
  const [hoursInput, setHoursInput] = useState("8, 11, 14, 20, 23");
  const [allowedInput, setAllowedInput] = useState("");
  const [ignoredInput, setIgnoredInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [qrEnabled, setQrEnabled] = useState(false);
  const [qrUpiId, setQrUpiId] = useState("");
  const [qrDataUrl, setQrDataUrl] = useState("");
  const [qrHasSaved, setQrHasSaved] = useState(false);
  const [qrPending, setQrPending] = useState<{ mimeType: string; base64: string } | null>(null);
  const [qrUploading, setQrUploading] = useState(false);
  const [qrSaving, setQrSaving] = useState(false);
  const [followups, setFollowups] = useState<FollowupItem[]>([]);
  const [fuLoading, setFuLoading] = useState(false);
  const [fuSaving, setFuSaving] = useState(false);
  const [fuPhone, setFuPhone] = useState("");
  const [fuName, setFuName] = useState("");
  const [fuDateTime, setFuDateTime] = useState("");
  const [fuMessage, setFuMessage] = useState("");
  const [fuAskPermission, setFuAskPermission] = useState(false);
  const [fuAiRewrite, setFuAiRewrite] = useState(true);

  const cleanBase = useCallback(
    () => url.trim().replace(/\/+$/, ""),
    [url],
  );

  const fetchFollowups = useCallback(async (baseUrl: string, bearer: string) => {
    setFuLoading(true);
    try {
      const resp = await fetch(`${baseUrl}/api/followups`, {
        headers: { Authorization: `Bearer ${bearer}` },
      });
      if (!resp.ok) return;
      const data = (await resp.json().catch(() => ({}))) as {
        ok?: boolean;
        items?: FollowupItem[];
      };
      if (Array.isArray(data.items)) setFollowups(data.items);
    } catch {
      // ignore if bot server is restarting
    } finally {
      setFuLoading(false);
    }
  }, []);

  const fetchPaymentQr = useCallback(async (baseUrl: string, bearer: string) => {
    try {
      const resp = await fetch(`${baseUrl}/api/payment-qr`, {
        headers: { Authorization: `Bearer ${bearer}` },
      });
      if (!resp.ok) return;
      const qr = (await resp.json().catch(() => ({}))) as Partial<PaymentQrPayload>;
      setQrEnabled(Boolean(qr.enabled));
      setQrUpiId(typeof qr.upiId === "string" ? qr.upiId : "");
      if (typeof qr.base64 === "string" && qr.base64) {
        const mime = typeof qr.mimeType === "string" && qr.mimeType ? qr.mimeType : "image/jpeg";
        setQrDataUrl(`data:${mime};base64,${qr.base64}`);
        setQrHasSaved(true);
      } else {
        setQrDataUrl("");
        setQrHasSaved(false);
      }
      setQrPending(null);
    } catch {
      // ignore if bot server is restarting or older version
    }
  }, []);

  const fetchStatusWithToken = useCallback(
    async (baseUrl: string, bearer: string, silent = false) => {
      if (!silent) {
        setLoading(true);
        setError(null);
      }
      try {
        const resp = await fetch(`${baseUrl}/api/status`, {
          headers: { Authorization: `Bearer ${bearer}` },
        });
        const data = (await resp.json().catch(() => ({}))) as Partial<BotStatus> & {
          error?: string;
        };
        if (resp.status === 401) {
          saveSession(null);
          setToken(null);
          setStatus(null);
          if (!silent) setError("Session expired — please sign in again.");
          return;
        }
        if (!resp.ok) {
          if (!silent) setError(data.error || `Request failed (${resp.status})`);
          return;
        }
        if (typeof data.connectionState === "string" && data.config) {
          setStatus(data as BotStatus);
          if (!silent) {
            const hrs = Array.isArray(data.config.streakHours) && data.config.streakHours.length
              ? data.config.streakHours
              : [8, 11, 14, 20, 23];
            setHoursInput(hrs.join(", "));
            setConfig({
              ...data.config,
              ownerStatus: typeof data.config.ownerStatus === "string" ? data.config.ownerStatus : "",
              quickNotes: typeof data.config.quickNotes === "string" ? data.config.quickNotes : "",
              ownerKnowledge: typeof data.config.ownerKnowledge === "string" ? data.config.ownerKnowledge : "",
              contactRules: Array.isArray(data.config.contactRules) ? data.config.contactRules : [],
              streakEnabled: typeof data.config.streakEnabled === "boolean" ? data.config.streakEnabled : true,
              streakHours: hrs,
              leetcodeUser: typeof data.config.leetcodeUser === "string" ? data.config.leetcodeUser : "chetanprajapat07",
              githubUser: typeof data.config.githubUser === "string" ? data.config.githubUser : "grchetan",
            });
            void fetchPaymentQr(baseUrl, bearer);
            void fetchFollowups(baseUrl, bearer);
          }
        }
      } catch {
        if (!silent) {
          setError(
            "Could not reach the bot server. Check that your Render URL is live.",
          );
        }
      } finally {
        if (!silent) setLoading(false);
      }
    },
    [fetchPaymentQr, fetchFollowups],
  );

  // Restore saved Bot URL, username & signed 24h token (never a plaintext password!)
  useEffect(() => {
    const prefs = loadPrefs();
    setUrl(prefs.url);
    setUser(prefs.user);
    const s = loadSession();
    if (!s) return;
    setUrl(s.url);
    setUser(s.user);
    setToken(s.token);
    void fetchStatusWithToken(s.url, s.token, false);
  }, [fetchStatusWithToken]);

  const connectAndFetch = useCallback(async () => {
    const base = cleanBase();
    if (token && !pass) {
      savePrefs({ url: base, user: user.trim() });
      await fetchStatusWithToken(base, token, false);
      return;
    }
    if (!base || !pass) {
      setError("Enter your Bot Server URL and ADMIN_PASSWORD first.");
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const loginResp = await fetch(`${base}/api/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ user: user.trim(), password: pass }),
      });
      const loginData = (await loginResp.json().catch(() => ({}))) as {
        ok?: boolean;
        token?: string;
        expiresAt?: number;
        error?: string;
      };
      if (!loginResp.ok || !loginData.token || !loginData.expiresAt) {
        setError(loginData.error || `Sign-in failed (${loginResp.status})`);
        return;
      }
      // Save non-secret URL/user permanently + signed 24h token (zero plaintext password!)
      savePrefs({ url: base, user: user.trim() });
      setPass("");
      setToken(loginData.token);
      saveSession({
        url: base,
        user: user.trim(),
        token: loginData.token,
        expiresAt: loginData.expiresAt,
      });
      await fetchStatusWithToken(base, loginData.token, false);
    } catch {
      setError(
        "Could not reach the bot server. Check your Bot Server URL (no trailing slash).",
      );
    } finally {
      setLoading(false);
    }
  }, [cleanBase, token, pass, user, fetchStatusWithToken]);

  async function signOutPanel() {
    const base = cleanBase();
    const activeToken = token;
    saveSession(null);
    setToken(null);
    setStatus(null);
    setPass("");
    setQrDataUrl("");
    setQrPending(null);
    setQrHasSaved(false);
    setQrEnabled(false);
    setQrUpiId("");
    setFollowups([]);
    setFuPhone("");
    setFuName("");
    setFuDateTime("");
    setFuMessage("");
    setFuAskPermission(false);
    if (activeToken && base) {
      try {
        await fetch(`${base}/api/logout-admin`, {
          method: "POST",
          headers: { Authorization: `Bearer ${activeToken}` },
        });
      } catch {
        // ignore
      }
    }
    toast.success("Admin bot session locked.");
  }

  // Auto-refresh QR / linking state every 3s while connecting or waiting to scan
  useEffect(() => {
    const st = status?.connectionState;
    if (
      !token ||
      (st !== "starting" &&
        st !== "reconnecting" &&
        st !== "qr" &&
        st !== "logged_out")
    ) {
      return;
    }
    const id = window.setInterval(() => {
      void fetchStatusWithToken(cleanBase(), token, true);
    }, 3000);
    return () => window.clearInterval(id);
  }, [status?.connectionState, token, cleanBase, fetchStatusWithToken]);

  async function pushConfigLive(nextCfg: BotConfig, successMsg: string): Promise<boolean> {
    if (!token) return false;
    setSaving(true);
    try {
      const resp = await fetch(`${cleanBase()}/api/config`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(nextCfg),
      });
      const data = (await resp.json().catch(() => ({}))) as {
        ok?: boolean;
        config?: BotConfig;
        error?: string;
      };
      if (resp.status === 401) {
        saveSession(null);
        setToken(null);
        setStatus(null);
        toast.error("Session expired — sign in again.");
        return false;
      }
      if (!resp.ok || !data.ok) {
        toast.error(data.error || "Could not save settings.");
        return false;
      }
      if (data.config) {
        const hrs = Array.isArray(data.config.streakHours) && data.config.streakHours.length
          ? data.config.streakHours
          : [8, 11, 14, 20, 23];
        setHoursInput(hrs.join(", "));
        const synced: BotConfig = {
          ...data.config,
          ownerStatus: typeof data.config.ownerStatus === "string" ? data.config.ownerStatus : "",
          quickNotes: typeof data.config.quickNotes === "string" ? data.config.quickNotes : "",
          ownerKnowledge: typeof data.config.ownerKnowledge === "string" ? data.config.ownerKnowledge : "",
          contactRules: Array.isArray(data.config.contactRules) ? data.config.contactRules : [],
          streakEnabled: typeof data.config.streakEnabled === "boolean" ? data.config.streakEnabled : true,
          streakHours: hrs,
          leetcodeUser: typeof data.config.leetcodeUser === "string" ? data.config.leetcodeUser : "chetanprajapat07",
          githubUser: typeof data.config.githubUser === "string" ? data.config.githubUser : "grchetan",
        };
        setConfig(synced);
        setStatus((prev) => (prev ? { ...prev, config: synced } : null));
      }
      toast.success(successMsg);
      return true;
    } catch {
      toast.error("Failed to reach bot server.");
      return false;
    } finally {
      setSaving(false);
    }
  }

  async function saveConfig() {
    await pushConfigLive(config, "WhatsApp bot settings saved live!");
  }

  async function addScheduledFollowup() {
    if (!token) return;
    const digits = fuPhone.replace(/\D/g, "");
    if (digits.length < 7 || digits.length > 15) {
      toast.error("Enter a valid WhatsApp number (10 digits or with country code).");
      return;
    }
    if (!fuDateTime) {
      toast.error("Choose a date & time (IST).");
      return;
    }
    if (!fuMessage.trim()) {
      toast.error("Enter the message to send.");
      return;
    }
    setFuSaving(true);
    try {
      const resp = await fetch(`${cleanBase()}/api/followups`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          targetPhone: digits,
          targetName: fuName.trim(),
          summary: fuMessage.trim().slice(0, 120),
          draftMessage: fuMessage.trim(),
          dueAtIst: fuDateTime,
          askPermission: fuAskPermission,
          aiRewrite: fuAiRewrite,
        }),
      });
      const data = (await resp.json().catch(() => ({}))) as {
        ok?: boolean;
        aiRewritten?: boolean;
        items?: FollowupItem[];
        error?: string;
      };
      if (resp.status === 401) {
        saveSession(null);
        setToken(null);
        setStatus(null);
        toast.error("Session expired — sign in again.");
        return;
      }
      if (!resp.ok || !data.ok) {
        toast.error(data.error || "Could not schedule follow-up.");
        return;
      }
      if (Array.isArray(data.items)) setFollowups(data.items);
      setFuPhone("");
      setFuName("");
      setFuMessage("");
      setFuDateTime("");
      toast.success(
        fuAiRewrite && data.aiRewritten
          ? "AI polished & scheduled! Preview it below."
          : fuAiRewrite && !data.aiRewritten
            ? "Scheduled (AI rewrite unavailable — check text below!)."
            : fuAskPermission
              ? "Follow-up saved (will ask your OK first)!"
              : "Follow-up scheduled (will send automatically at set time)!",
      );
    } catch {
      toast.error("Failed to reach bot server.");
    } finally {
      setFuSaving(false);
    }
  }

  async function runFollowupAction(id: string, action: "send_now" | "cancel" | "delete") {
    if (!token) return;
    if (action === "delete" && !window.confirm(`Delete follow-up #${id}?`)) return;
    setFuSaving(true);
    try {
      const resp = await fetch(`${cleanBase()}/api/followups/action`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ id, action }),
      });
      const data = (await resp.json().catch(() => ({}))) as {
        ok?: boolean;
        items?: FollowupItem[];
        error?: string;
      };
      if (resp.status === 401) {
        saveSession(null);
        setToken(null);
        setStatus(null);
        toast.error("Session expired — sign in again.");
        return;
      }
      if (!resp.ok || !data.ok) {
        toast.error(data.error || `Action failed for #${id}.`);
        return;
      }
      if (Array.isArray(data.items)) setFollowups(data.items);
      toast.success(
        action === "send_now"
          ? `Sent #${id} now!`
          : action === "cancel"
            ? `Cancelled #${id}.`
            : `Deleted #${id}.`,
      );
    } catch {
      toast.error("Failed to reach bot server.");
    } finally {
      setFuSaving(false);
    }
  }

  async function savePaymentQrLive(
    payload: { enabled: boolean; upiId: string; mimeType?: string; base64?: string },
    successMsg: string,
  ): Promise<boolean> {
    if (!token) return false;
    setQrSaving(true);
    try {
      const resp = await fetch(`${cleanBase()}/api/payment-qr`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(payload),
      });
      const data = (await resp.json().catch(() => ({}))) as {
        ok?: boolean;
        paymentQr?: PaymentQrMeta;
        error?: string;
      };
      if (resp.status === 401) {
        saveSession(null);
        setToken(null);
        setStatus(null);
        toast.error("Session expired — sign in again.");
        return false;
      }
      if (!resp.ok || !data.ok) {
        toast.error(data.error || "Could not save payment QR.");
        return false;
      }
      if (data.paymentQr) {
        setQrEnabled(data.paymentQr.enabled);
        setQrUpiId(data.paymentQr.upiId);
        setQrHasSaved(data.paymentQr.hasQr);
        setStatus((prev) => (prev ? { ...prev, paymentQr: data.paymentQr } : null));
      }
      if (payload.base64) {
        setQrPending(null);
      }
      toast.success(successMsg);
      return true;
    } catch {
      toast.error("Failed to reach bot server.");
      return false;
    } finally {
      setQrSaving(false);
    }
  }

  async function handleQrFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setQrUploading(true);
    try {
      const processed = await prepareHighQualityQrImage(file);
      setQrDataUrl(processed.dataUrl);
      setQrPending({ mimeType: processed.mimeType, base64: processed.base64 });
      const ok = await savePaymentQrLive(
        {
          enabled: qrHasSaved ? qrEnabled : true,
          upiId: qrUpiId.trim(),
          mimeType: processed.mimeType,
          base64: processed.base64,
        },
        processed.preservedOriginal
          ? "Original HD QR uploaded untouched (zero quality loss)!"
          : `HD QR uploaded (${processed.mimeType.replace("image/", "").toUpperCase()})!`,
      );
      if (!ok) {
        toast.info("Tap Save QR to retry uploading.");
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not process QR image.");
    } finally {
      setQrUploading(false);
    }
  }

  async function removePaymentQrLive() {
    if (!token) return;
    if (!window.confirm("Remove your saved payment QR from the bot server?")) return;
    setQrSaving(true);
    try {
      const resp = await fetch(`${cleanBase()}/api/payment-qr/delete`, {
        method: "POST",
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!resp.ok) {
        toast.error("Could not remove payment QR.");
        return;
      }
      setQrEnabled(false);
      setQrUpiId("");
      setQrDataUrl("");
      setQrHasSaved(false);
      setQrPending(null);
      setStatus((prev) =>
        prev
          ? {
              ...prev,
              paymentQr: { enabled: false, hasQr: false, upiId: "", updatedAt: 0 },
            }
          : null,
      );
      toast.success("Payment QR removed from server.");
    } catch {
      toast.error("Failed to reach bot server.");
    } finally {
      setQrSaving(false);
    }
  }

  async function softReconnect() {
    if (!token) return;
    try {
      const resp = await fetch(`${cleanBase()}/api/reconnect`, {
        method: "POST",
        headers: { Authorization: `Bearer ${token}` },
      });
      if (resp.status === 401) {
        saveSession(null);
        setToken(null);
        setStatus(null);
        toast.error("Session expired — sign in again.");
        return;
      }
      if (!resp.ok) {
        toast.error("Could not reconnect.");
        return;
      }
      setStatus((prev) =>
        prev ? { ...prev, connectionState: "reconnecting" } : null,
      );
      toast.success("Reconnecting WhatsApp (no QR needed)...");
      window.setTimeout(
        () => void fetchStatusWithToken(cleanBase(), token, true),
        2500,
      );
    } catch {
      toast.error("Failed to reach bot server.");
    }
  }

  async function repairSessionsNoQr() {
    if (!token) return;
    if (
      !window.confirm(
        "Reset stale encryption sessions (NO QR needed — stays logged in, all settings/QR/follow-ups stay safe)?",
      )
    ) {
      return;
    }
    try {
      const resp = await fetch(`${cleanBase()}/api/repair-sessions`, {
        method: "POST",
        headers: { Authorization: `Bearer ${token}` },
      });
      if (resp.status === 401) {
        saveSession(null);
        setToken(null);
        setStatus(null);
        toast.error("Session expired — sign in again.");
        return;
      }
      const data = (await resp.json().catch(() => ({}))) as {
        ok?: boolean;
        removed?: number;
        error?: string;
      };
      if (!resp.ok || !data.ok) {
        toast.error(data.error || "Could not repair sessions.");
        return;
      }
      setStatus((prev) =>
        prev ? { ...prev, connectionState: "reconnecting" } : null,
      );
      toast.success(
        `Repaired ${data.removed ?? 0} stale session files — reconnecting with NO QR!`,
      );
      window.setTimeout(
        () => void fetchStatusWithToken(cleanBase(), token, true),
        2500,
      );
    } catch {
      toast.error("Failed to reach bot server.");
    }
  }

  async function disconnectAndRelink() {
    if (!token) return;
    if (!window.confirm("Disconnect WhatsApp and generate a fresh QR code?")) return;
    try {
      const resp = await fetch(`${cleanBase()}/logout`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
          Accept: "application/json",
        },
      });
      if (!resp.ok) {
        toast.error("Could not disconnect.");
        return;
      }
      setStatus((prev) =>
        prev
          ? { ...prev, connectionState: "reconnecting", qrDataUrl: "", connectedUser: "" }
          : null,
      );
      toast.success("Logged out! Generating a fresh QR code automatically...");
      window.setTimeout(
        () => void fetchStatusWithToken(cleanBase(), token, true),
        2000,
      );
    } catch {
      toast.error("Failed to reach bot server.");
    }
  }

  function addNumber(kind: "allowedNumbers" | "ignoredNumbers", raw: string) {
    const clean = raw.replace(/\D/g, "");
    if (clean.length < 7 || clean.length > 15) {
      toast.error("Enter a valid number (10 digits or with country code).");
      return;
    }
    if (config[kind].includes(clean)) {
      if (kind === "allowedNumbers") setAllowedInput("");
      else setIgnoredInput("");
      return;
    }
    const nextCfg: BotConfig = { ...config, [kind]: [...config[kind], clean] };
    setConfig(nextCfg);
    if (kind === "allowedNumbers") setAllowedInput("");
    else setIgnoredInput("");
    // Auto-save immediately so blocking/allowing takes effect in 0 seconds!
    void pushConfigLive(
      nextCfg,
      kind === "ignoredNumbers"
        ? `Blocked ${clean} live!`
        : `Allowed ${clean} live!`,
    );
  }

  function removeNumber(kind: "allowedNumbers" | "ignoredNumbers", num: string) {
    const nextCfg: BotConfig = {
      ...config,
      [kind]: config[kind].filter((n) => n !== num),
    };
    setConfig(nextCfg);
    void pushConfigLive(
      nextCfg,
      kind === "ignoredNumbers"
        ? `Unblocked ${num} live!`
        : `Removed ${num} from allowed list!`,
    );
  }

  const stateColor =
    status?.connectionState === "connected"
      ? "border-emerald-500/35 bg-emerald-500/12 text-emerald-700 dark:text-emerald-300"
      : status?.connectionState === "qr"
        ? "border-amber-500/35 bg-amber-500/12 text-amber-700 dark:text-amber-300"
        : "border-ink/15 bg-paper text-ink-soft";

  return (
    <div className="space-y-5">
      {/* Server Connection Card */}
      <div className="plate space-y-4 rounded-2xl p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <div className="flex items-center gap-2">
              <MessageCircle className="size-4 text-chrome-2" />
              <h2 className="text-[1.05rem] font-semibold text-ink">
                NIRVAAN WhatsApp Bot
              </h2>
            </div>
            <p className="mt-0.5 text-[0.75rem] text-ink-soft">
              Private control panel for your WhatsApp assistant.
            </p>
          </div>
          <span className="inline-flex items-center gap-1 rounded-md border border-emerald-500/25 bg-emerald-500/10 px-2 py-1 text-[0.68rem] font-semibold text-emerald-700 dark:text-emerald-300">
            <ShieldCheck className="size-3.5" /> Protected
          </span>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <label className="block">
            <span className="label">Bot URL</span>
            <input
              type="url"
              value={url}
              onChange={(e) => setUrl(e.target.value)}
              placeholder="https://your-bot-url"
              className="admin-field"
            />
          </label>
          <label className="block">
            <span className="label">Username</span>
            <input
              type="text"
              value={user}
              onChange={(e) => setUser(e.target.value)}
              placeholder="Username"
              className="admin-field"
            />
          </label>
          <label className="block">
            <span className="label">Password</span>
            <input
              type="password"
              value={pass}
              onChange={(e) => setPass(e.target.value)}
              placeholder="Enter password"
              onKeyDown={(e) => {
                if (e.key === "Enter") void connectAndFetch();
              }}
              className="admin-field"
            />
          </label>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={loading}
            onClick={() => void connectAndFetch()}
            className="press-btn"
          >
            {loading ? (
              <Loader2 className="size-4 animate-spin" />
            ) : (
              <RefreshCw className="size-3.5" />
            )}
            {token ? "Refresh Status" : "Connect & Sign In"}
          </button>
          {token ? (
            <button
              type="button"
              onClick={() => void signOutPanel()}
              className="press-btn-outline"
            >
              Lock Session
            </button>
          ) : null}
          {status ? (
            <span
              className={cn(
                "rounded-md border px-2.5 py-1 text-[0.72rem] font-semibold uppercase tracking-wider",
                stateColor,
              )}
            >
              {status.connectionState}
            </span>
          ) : null}
        </div>

        {error ? (
          <p className="rounded-lg border border-rose-500/30 bg-rose-500/[0.06] px-3 py-2 text-[0.78rem] text-rose-600 dark:text-rose-400">
            {error}
          </p>
        ) : null}
      </div>

      {/* Live Status + QR + Controls */}
      {status ? (
        <div className="grid gap-5 lg:grid-cols-12">
          {/* Left: QR / Link Status */}
          <div className="plate space-y-4 rounded-2xl p-4 sm:p-5 lg:col-span-5">
            <div className="grid grid-cols-2 gap-2.5">
              <div className="rounded-xl border border-ink/10 bg-paper p-3">
                <span className="text-[0.65rem] font-semibold uppercase tracking-wider text-ink-soft">
                  Replies Sent
                </span>
                <p className="mt-1 font-display text-[1.4rem] font-bold leading-none text-ink">
                  {status.repliedCount}
                </p>
              </div>
              <div className="rounded-xl border border-ink/10 bg-paper p-3">
                <span className="text-[0.65rem] font-semibold uppercase tracking-wider text-ink-soft">
                  Uptime
                </span>
                <p className="mt-1 font-display text-[1.4rem] font-bold leading-none text-ink">
                  {status.uptimeMin}m
                </p>
              </div>
            </div>

            {status.connectionState === "qr" && status.qrDataUrl ? (
              <div className="space-y-3 text-center">
                <div className="mx-auto inline-block rounded-xl border border-ink/12 bg-white p-3">
                  <img
                    src={status.qrDataUrl}
                    alt="WhatsApp QR Code"
                    className="mx-auto size-56"
                  />
                </div>
                <p className="text-[0.78rem] text-ink-soft">
                  Open <strong>WhatsApp → Linked Devices → Link a Device</strong> and scan.
                </p>
              </div>
            ) : status.connectionState === "connected" ? (
              <div className="flex items-start gap-2.5 rounded-xl border border-emerald-500/30 bg-emerald-500/[0.08] p-3.5 text-[0.82rem]">
                <CheckCircle2 className="mt-0.5 size-4.5 shrink-0 text-emerald-600 dark:text-emerald-400" />
                <div>
                  <p className="font-semibold text-ink">
                    Connected: {status.connectedUser || "WhatsApp Linked"}
                  </p>
                  <p className="text-[0.75rem] text-ink-soft">
                    Groups, status &amp; newsletters are always ignored automatically.
                  </p>
                </div>
              </div>
            ) : (
              <p className="text-[0.82rem] text-ink-soft">
                Waiting for WhatsApp socket — click Refresh Status in a few seconds.
              </p>
            )}

            <div className="space-y-2">
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => void softReconnect()}
                  className="inline-flex w-full cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-ink/15 bg-paper px-2.5 py-2 text-[0.74rem] font-semibold text-ink transition-colors hover:bg-paper-tint"
                >
                  <RefreshCw className="size-3.5" /> Reconnect
                </button>
                <button
                  type="button"
                  onClick={() => void repairSessionsNoQr()}
                  className="inline-flex w-full cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-amber-500/35 bg-amber-500/10 px-2.5 py-2 text-[0.74rem] font-semibold text-amber-700 transition-colors hover:bg-amber-500/15 dark:text-amber-300"
                >
                  <ShieldCheck className="size-3.5" /> Repair Keys
                </button>
              </div>
              <button
                type="button"
                onClick={() => void disconnectAndRelink()}
                className="inline-flex w-full cursor-pointer items-center justify-center gap-2 rounded-lg border border-rose-500/30 bg-rose-500/[0.08] px-3 py-2 text-[0.78rem] font-semibold text-rose-600 transition-colors hover:bg-rose-500/15 dark:text-rose-400"
              >
                <Trash2 className="size-3.5" /> Logout / Link New Number (QR)
              </button>
            </div>
          </div>

          {/* Right: Live Numbers & Mode Manager */}
          <div className="plate space-y-4 rounded-2xl p-4 sm:p-5 lg:col-span-7">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-ink/10 pb-3">
              <h3 className="text-[0.98rem] font-semibold text-ink">
                Live Access &amp; Number Control
              </h3>
              <button
                type="button"
                disabled={saving}
                onClick={() => {
                  const nextEnabled = !config.enabled;
                  const nextCfg: BotConfig = { ...config, enabled: nextEnabled };
                  void pushConfigLive(
                    nextCfg,
                    nextEnabled ? "Bot resumed LIVE!" : "Bot paused LIVE!",
                  );
                }}
                className={cn(
                  "inline-flex cursor-pointer items-center gap-1.5 rounded-lg border px-3 py-1.5 text-[0.74rem] font-semibold transition-colors disabled:opacity-60",
                  config.enabled
                    ? "border-emerald-500/35 bg-emerald-500/12 text-emerald-700 dark:text-emerald-300"
                    : "border-rose-500/35 bg-rose-500/12 text-rose-600 dark:text-rose-400",
                )}
              >
                <Power className="size-3.5" />
                {config.enabled ? "Bot ON" : "Bot PAUSED"}
              </button>
            </div>

            {/* Live Owner Status / Away Note (Phone-friendly, instant!) */}
            <div className="space-y-2 rounded-xl border border-ink/10 bg-paper p-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="label !mb-0">
                  Live Status / Away Note (For Everyone)
                </span>
                <span
                  className={cn(
                    "rounded-md border px-2 py-0.5 text-[0.65rem] font-semibold uppercase tracking-wider",
                    (config.ownerStatus || "").trim()
                      ? "border-amber-500/35 bg-amber-500/12 text-amber-700 dark:text-amber-300"
                      : "border-ink/12 bg-paper text-ink-soft",
                  )}
                >
                  {(config.ownerStatus || "").trim() ? "Active" : "Normal Mode"}
                </span>
              </div>
              <p className="text-[0.72rem] text-ink-soft">
                Add a short away note. AI will reply naturally based on who is texting. Leave empty for normal mode.
              </p>
              <input
                type="text"
                value={config.ownerStatus || ""}
                onChange={(e) =>
                  setConfig((prev) => ({
                    ...prev,
                    ownerStatus: e.target.value,
                  }))
                }
                placeholder="e.g. Busy until 4 PM — will reply later"
                maxLength={240}
                className="admin-field !mt-1"
              />
              <div className="flex flex-wrap gap-1.5 pt-0.5">
                {[
                  { label: "Clear", val: "" },
                  { label: "At the gym", val: "At the gym, will be free shortly." },
                  { label: "Busy working", val: "Busy with work, will reply once free." },
                  { label: "In class", val: "In class right now, free by evening." },
                  { label: "Sleeping", val: "Sleeping right now, will reply after waking up." },
                ].map((preset) => (
                  <button
                    key={preset.label}
                    type="button"
                    onClick={() =>
                      setConfig((prev) => ({ ...prev, ownerStatus: preset.val }))
                    }
                    className={cn(
                      "cursor-pointer rounded-md border px-2 py-1 text-[0.68rem] font-medium transition-colors",
                      preset.val === ""
                        ? "border-rose-500/25 text-rose-600 hover:bg-rose-500/10 dark:text-rose-400"
                        : "border-ink/12 bg-paper text-ink-soft hover:border-ink/30 hover:text-ink",
                    )}
                  >
                    {preset.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <span className="label">Reply Mode</span>
                <div className="mt-2 grid grid-cols-2 gap-1.5 rounded-xl border border-ink/12 bg-paper p-1">
                  {(
                    [
                      { id: "trigger", label: "Trigger Only" },
                      { id: "dm", label: "Auto DM" },
                    ] as const
                  ).map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() =>
                        setConfig((prev) => ({ ...prev, botMode: m.id }))
                      }
                      className={cn(
                        "cursor-pointer rounded-lg py-1.5 text-[0.74rem] font-medium transition-colors",
                        config.botMode === m.id
                          ? "bg-chrome-2 text-white"
                          : "text-ink-soft hover:text-ink",
                      )}
                    >
                      {m.label}
                    </button>
                  ))}
                </div>
              </div>

              <label className="block">
                <span className="label">Trigger Prefix</span>
                <input
                  type="text"
                  value={config.triggerPrefix}
                  onChange={(e) =>
                    setConfig((prev) => ({
                      ...prev,
                      triggerPrefix: e.target.value,
                    }))
                  }
                  placeholder="!ai"
                  maxLength={20}
                  className="admin-field"
                />
              </label>
            </div>

            {/* Allowed Numbers */}
            <div className="space-y-2">
              <span className="label">
                Allowed Numbers ({config.allowedNumbers.length || "All DMs"})
              </span>
              <p className="text-[0.72rem] text-ink-soft">
                Add numbers (with country code, e.g. <code className="font-mono">919876543210</code>) so AI replies ONLY to them. Leave empty to allow all 1-on-1 DMs.
              </p>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={allowedInput}
                  onChange={(e) => setAllowedInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      addNumber("allowedNumbers", allowedInput);
                    }
                  }}
                  placeholder="919876543210"
                  className="admin-field !mt-0 flex-1"
                />
                <button
                  type="button"
                  onClick={() => addNumber("allowedNumbers", allowedInput)}
                  className="press-btn-outline shrink-0"
                >
                  <Plus className="size-3.5" /> Add
                </button>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {config.allowedNumbers.map((num) => (
                  <span
                    key={num}
                    className="inline-flex items-center gap-1 rounded-md border border-emerald-500/30 bg-emerald-500/10 px-2 py-1 font-mono text-[0.72rem] text-emerald-700 dark:text-emerald-300"
                  >
                    {num}
                    <button
                      type="button"
                      onClick={() => removeNumber("allowedNumbers", num)}
                      className="cursor-pointer opacity-70 hover:opacity-100"
                      aria-label={`Remove ${num}`}
                    >
                      <X className="size-3" />
                    </button>
                  </span>
                ))}
              </div>
            </div>

            {/* Ignored Numbers */}
            <div className="space-y-2">
              <span className="label">
                Ignored / Blocked Numbers ({config.ignoredNumbers.length})
              </span>
              <p className="text-[0.72rem] text-ink-soft">
                Exclude family, teachers, or personal contacts so AI never auto-replies to them.
              </p>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={ignoredInput}
                  onChange={(e) => setIgnoredInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      addNumber("ignoredNumbers", ignoredInput);
                    }
                  }}
                  placeholder="919999999999"
                  className="admin-field !mt-0 flex-1"
                />
                <button
                  type="button"
                  onClick={() => addNumber("ignoredNumbers", ignoredInput)}
                  className="press-btn-outline shrink-0"
                >
                  <Plus className="size-3.5" /> Block
                </button>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {config.ignoredNumbers.map((num) => (
                  <span
                    key={num}
                    className="inline-flex items-center gap-1 rounded-md border border-rose-500/30 bg-rose-500/10 px-2 py-1 font-mono text-[0.72rem] text-rose-700 dark:text-rose-300"
                  >
                    {num}
                    <button
                      type="button"
                      onClick={() => removeNumber("ignoredNumbers", num)}
                      className="cursor-pointer opacity-70 hover:opacity-100"
                      aria-label={`Unblock ${num}`}
                    >
                      <X className="size-3" />
                    </button>
                  </span>
                ))}
              </div>
            </div>

            {/* Single Quick AI Notes Box (Write freely in mix language!) */}
            <div className="space-y-2 rounded-xl border border-ink/10 bg-paper p-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="label !mb-0">
                  Quick AI Notes (Per Person · Higher Priority)
                </span>
                <div className="flex items-center gap-2">
                  <span className="font-mono text-[0.65rem] text-ink-soft">
                    {(config.quickNotes || "").length}/1200
                  </span>
                  {(config.quickNotes || "").trim() ? (
                    <button
                      type="button"
                      onClick={() =>
                        setConfig((prev) => ({ ...prev, quickNotes: "" }))
                      }
                      className="cursor-pointer rounded border border-rose-500/25 px-1.5 py-0.5 text-[0.65rem] font-medium text-rose-600 hover:bg-rose-500/10 dark:text-rose-400"
                    >
                      Clear
                    </button>
                  ) : null}
                </div>
              </div>
              <p className="text-[0.72rem] text-ink-soft">
                Separate multiple people with commas or new lines. Overrides the global status for that name or number — replies naturally in their language.
              </p>
              <div className="space-y-1 rounded-lg border border-ink/10 bg-paper-tint/50 px-2.5 py-2 text-[0.68rem] leading-snug text-ink-soft">
                <p>
                  <strong className="text-ink">Direct (on first &ldquo;Hi&rdquo;):</strong>{" "}
                  <code className="font-mono">9876543210: directly say I went to sleep</code>
                </p>
                <p>
                  <strong className="text-ink">Topic-based (only when asked):</strong>{" "}
                  <code className="font-mono">Friend A: if asking for keys, say stop by the room</code>
                </p>
              </div>
              <textarea
                rows={4}
                value={config.quickNotes || ""}
                onChange={(e) =>
                  setConfig((prev) => ({
                    ...prev,
                    quickNotes: e.target.value,
                  }))
                }
                placeholder="e.g. 9876543210: directly say I'm sleeping, Friend A: if asking about keys say stop by the room"
                maxLength={1200}
                className="admin-field !mt-1 resize-y leading-relaxed"
              />
            </div>

            {/* Payment QR Auto-Send (Encrypted on bot server — never on GitHub!) */}
            <div className="space-y-2.5 rounded-xl border border-ink/10 bg-paper p-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="label !mb-0 inline-flex items-center gap-1.5">
                  <QrCode className="size-3.5 text-accent" />
                  Payment QR Auto-Send
                </span>
                <button
                  type="button"
                  disabled={qrSaving || qrUploading || (!qrHasSaved && !qrEnabled)}
                  onClick={() => {
                    const nextOn = !qrEnabled;
                    setQrEnabled(nextOn);
                    void savePaymentQrLive(
                      { enabled: nextOn, upiId: qrUpiId.trim() },
                      nextOn
                        ? "Payment QR auto-send ON (live)!"
                        : "Payment QR auto-send OFF (live)!",
                    ).then((ok) => {
                      if (!ok) setQrEnabled(!nextOn);
                    });
                  }}
                  className={cn(
                    "cursor-pointer rounded-md border px-2 py-0.5 text-[0.65rem] font-semibold uppercase tracking-wider transition-colors disabled:opacity-50",
                    qrEnabled && qrHasSaved
                      ? "border-emerald-500/35 bg-emerald-500/12 text-emerald-700 dark:text-emerald-300"
                      : "border-ink/15 bg-paper text-ink-soft",
                  )}
                >
                  {qrEnabled && qrHasSaved ? "ON" : "OFF"}
                </button>
              </div>
              <p className="text-[0.72rem] text-ink-soft">
                Automatically sends your QR image when someone asks to pay you (e.g. &ldquo;QR bhej do&rdquo;, &ldquo;UPI?&rdquo;). Encrypted privately on your bot server — never committed to GitHub.
              </p>
              <div className="flex flex-col gap-3 sm:flex-row sm:items-start">
                <div className="flex size-24 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-ink/15 bg-white p-1">
                  {qrDataUrl ? (
                    <img
                      src={qrDataUrl}
                      alt="Payment QR preview"
                      className="size-full object-contain"
                    />
                  ) : (
                    <QrCode className="size-8 text-slate-300" />
                  )}
                </div>
                <div className="min-w-0 flex-1 space-y-2">
                  <label className="block">
                    <span className="text-[0.64rem] font-semibold uppercase tracking-wider text-ink-soft">
                      UPI ID (Optional)
                    </span>
                    <input
                      type="text"
                      value={qrUpiId}
                      onChange={(e) => setQrUpiId(e.target.value)}
                      placeholder="e.g. name@upi"
                      maxLength={80}
                      className="admin-field !mt-1"
                    />
                  </label>
                  <div className="flex flex-wrap gap-2">
                    <label className="press-btn-outline cursor-pointer !py-1.5 text-xs">
                      {qrUploading ? (
                        <Loader2 className="size-3.5 animate-spin" />
                      ) : (
                        <Upload className="size-3.5" />
                      )}
                      {qrHasSaved ? "Replace QR" : "Upload QR"}
                      <input
                        type="file"
                        accept="image/png,image/jpeg,image/webp"
                        className="sr-only"
                        disabled={qrUploading || qrSaving}
                        onChange={(e) => void handleQrFileChange(e)}
                      />
                    </label>
                    <button
                      type="button"
                      disabled={qrSaving || qrUploading}
                      onClick={() =>
                        void savePaymentQrLive(
                          qrPending
                            ? {
                                enabled: qrEnabled,
                                upiId: qrUpiId.trim(),
                                mimeType: qrPending.mimeType,
                                base64: qrPending.base64,
                              }
                            : { enabled: qrEnabled, upiId: qrUpiId.trim() },
                          "Payment QR settings saved live!",
                        )
                      }
                      className="press-btn !py-1.5 text-xs"
                    >
                      {qrSaving ? (
                        <Loader2 className="size-3.5 animate-spin" />
                      ) : (
                        <CheckCircle2 className="size-3.5" />
                      )}
                      Save QR
                    </button>
                    {qrHasSaved || qrDataUrl ? (
                      <button
                        type="button"
                        disabled={qrSaving || qrUploading}
                        onClick={() => void removePaymentQrLive()}
                        className="cursor-pointer rounded-lg border border-rose-500/30 bg-rose-500/10 px-2.5 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-500/15 disabled:opacity-50 dark:text-rose-300"
                      >
                        <Trash2 className="size-3.5" />
                      </button>
                    ) : null}
                  </div>
                </div>
              </div>
            </div>

            {/* Personal Knowledge Base (Encrypted in Firebase — NEVER on GitHub!) */}
            <div className="space-y-2 rounded-xl border border-ink/10 bg-paper p-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="label !mb-0 inline-flex items-center gap-1.5">
                  <BookOpen className="size-3.5 text-accent" />
                  Personal Knowledge (About You)
                </span>
                <div className="flex items-center gap-2">
                  <span className="font-mono text-[0.65rem] text-ink-soft">
                    {(config.ownerKnowledge || "").length}/3000
                  </span>
                  <label className="cursor-pointer rounded border border-ink/15 px-1.5 py-0.5 text-[0.65rem] font-medium text-ink-soft hover:bg-paper-tint hover:text-ink">
                    Import .txt
                    <input
                      type="file"
                      accept=".txt,.md,text/plain,text/markdown"
                      className="sr-only"
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        e.target.value = "";
                        if (!file) return;
                        const reader = new FileReader();
                        reader.onload = () => {
                          const text = String(reader.result || "").trim().slice(0, 3000);
                          if (!text) {
                            toast.error("File is empty.");
                            return;
                          }
                          setConfig((prev) => ({ ...prev, ownerKnowledge: text }));
                          toast.success("Loaded! Tap Save to encrypt & apply live.");
                        };
                        reader.onerror = () => toast.error("Could not read file.");
                        reader.readAsText(file);
                      }}
                    />
                  </label>
                  {(config.ownerKnowledge || "").trim() ? (
                    <button
                      type="button"
                      onClick={() =>
                        setConfig((prev) => ({ ...prev, ownerKnowledge: "" }))
                      }
                      className="cursor-pointer rounded border border-rose-500/25 px-1.5 py-0.5 text-[0.65rem] font-medium text-rose-600 hover:bg-rose-500/10 dark:text-rose-400"
                    >
                      Clear
                    </button>
                  ) : null}
                </div>
              </div>
              <p className="text-[0.72rem] text-ink-soft">
                Add facts AI should know about you (your UPI ID, laptop, phone, college, email, services, etc.). Encrypted privately in your Firebase database — never committed to GitHub.
              </p>
              <textarea
                rows={4}
                value={config.ownerKnowledge || ""}
                onChange={(e) =>
                  setConfig((prev) => ({
                    ...prev,
                    ownerKnowledge: e.target.value,
                  }))
                }
                placeholder={"Example:\n- My UPI ID: yourname@bank\n- Laptop: ...\n- Phone: ...\n- College: ...\n- Services: React, Node, Full-stack websites"}
                maxLength={3000}
                className="admin-field !mt-1 resize-y leading-relaxed"
              />
            </div>

            {/* Scheduled Follow-Ups & Auto-Memory (Encrypted in Firebase!) */}
            <div className="space-y-3 rounded-xl border border-ink/10 bg-paper p-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="label !mb-0 inline-flex items-center gap-1.5">
                  <CalendarClock className="size-3.5 text-accent" />
                  Scheduled Follow-Ups &amp; Auto-Memory
                </span>
                <button
                  type="button"
                  disabled={fuLoading}
                  onClick={() => token && void fetchFollowups(cleanBase(), token)}
                  className="cursor-pointer rounded border border-ink/15 p-1 text-ink-soft hover:bg-paper-tint hover:text-ink disabled:opacity-50"
                  aria-label="Refresh follow-ups"
                >
                  <RefreshCw className={cn("size-3", fuLoading && "animate-spin")} />
                </button>
              </div>
              <p className="text-[0.72rem] text-ink-soft">
                Manual schedules send automatically at the exact IST time. Auto-captured promises from chats always ask your <strong>OK</strong> on self-chat first before messaging anyone.
              </p>

              <div className="space-y-2 rounded-lg border border-ink/10 bg-paper-tint/40 p-2.5">
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                  <input
                    type="text"
                    value={fuPhone}
                    onChange={(e) => setFuPhone(e.target.value)}
                    placeholder="Phone (e.g. 9876543210)"
                    className="admin-field !mt-0"
                  />
                  <input
                    type="text"
                    value={fuName}
                    onChange={(e) => setFuName(e.target.value)}
                    placeholder="Name (optional)"
                    maxLength={80}
                    className="admin-field !mt-0"
                  />
                  <input
                    type="datetime-local"
                    value={fuDateTime}
                    onChange={(e) => setFuDateTime(e.target.value)}
                    className="admin-field !mt-0"
                    title="IST Date & Time"
                  />
                </div>
                <textarea
                  rows={2}
                  value={fuMessage}
                  onChange={(e) => setFuMessage(e.target.value)}
                  placeholder="Write in your own words (e.g. ask for ₹500 urgently on my QR) — AI polishes it automatically!"
                  maxLength={500}
                  className="admin-field !mt-0 resize-y"
                />
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-3">
                    <label className="inline-flex cursor-pointer items-center gap-1.5 text-[0.7rem] text-ink-soft">
                      <input
                        type="checkbox"
                        checked={fuAiRewrite}
                        onChange={(e) => setFuAiRewrite(e.target.checked)}
                        className="size-3.5 accent-accent"
                      />
                      Smart AI rewrite (preview below)
                    </label>
                    <label className="inline-flex cursor-pointer items-center gap-1.5 text-[0.7rem] text-ink-soft">
                      <input
                        type="checkbox"
                        checked={fuAskPermission}
                        onChange={(e) => setFuAskPermission(e.target.checked)}
                        className="size-3.5 accent-accent"
                      />
                      Ask my OK on self-chat first
                    </label>
                  </div>
                  <button
                    type="button"
                    disabled={fuSaving}
                    onClick={() => void addScheduledFollowup()}
                    className="press-btn !py-1.5 text-xs"
                  >
                    {fuSaving ? (
                      <Loader2 className="size-3.5 animate-spin" />
                    ) : (
                      <Plus className="size-3.5" />
                    )}
                    Schedule Follow-Up
                  </button>
                </div>
              </div>

              {followups.length > 0 ? (
                <div className="max-h-64 space-y-2 overflow-y-auto pr-0.5">
                  {followups.map((item) => {
                    const badgeClass =
                      item.status === "awaiting_ok"
                        ? "border-amber-500/35 bg-amber-500/12 text-amber-700 dark:text-amber-300"
                        : item.status === "scheduled"
                          ? "border-sky-500/35 bg-sky-500/12 text-sky-700 dark:text-sky-300"
                          : item.status === "sent"
                            ? "border-emerald-500/35 bg-emerald-500/12 text-emerald-700 dark:text-emerald-300"
                            : item.status === "failed"
                              ? "border-rose-500/35 bg-rose-500/12 text-rose-700 dark:text-rose-300"
                              : "border-ink/15 bg-paper text-ink-soft";
                    const statusLabel =
                      item.status === "awaiting_ok"
                        ? "Waiting OK"
                        : item.status === "scheduled"
                          ? "Scheduled"
                          : item.status === "sent"
                            ? "Sent"
                            : item.status === "failed"
                              ? "Failed"
                              : "Cancelled";
                    return (
                      <div
                        key={item.id}
                        className="space-y-1 rounded-lg border border-ink/10 bg-paper-tint/30 p-2.5 text-[0.72rem]"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-1.5">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="font-mono text-[0.65rem] font-bold text-ink">
                              #{item.id}
                            </span>
                            <span className={cn("rounded border px-1.5 py-0.5 text-[0.6rem] font-semibold uppercase tracking-wide", badgeClass)}>
                              {statusLabel}
                            </span>
                            <span className="rounded border border-ink/10 px-1.5 py-0.5 text-[0.6rem] font-medium uppercase text-ink-soft">
                              {item.source === "auto" ? "Auto-Memory" : "Manual"}
                            </span>
                          </div>
                          <span className="font-mono text-[0.62rem] text-ink-soft">
                            {formatIstTime(item.dueAt)} IST
                          </span>
                        </div>
                        <p className="font-medium text-ink">
                          {item.targetName
                            ? `${item.targetName}${item.targetPhone ? ` (${item.targetPhone})` : ""}`
                            : item.targetPhone || item.targetJid}
                        </p>
                        <p className="text-ink-soft leading-snug">
                          &ldquo;{item.draftMessage}&rdquo;
                        </p>
                        {item.lastError ? (
                          <p className="text-[0.65rem] text-rose-600 dark:text-rose-400">
                            {item.lastError}
                          </p>
                        ) : null}
                        <div className="flex flex-wrap gap-1.5 pt-1">
                          {item.status === "scheduled" || item.status === "awaiting_ok" || item.status === "failed" ? (
                            <button
                              type="button"
                              disabled={fuSaving}
                              onClick={() => void runFollowupAction(item.id, "send_now")}
                              className="inline-flex cursor-pointer items-center gap-1 rounded border border-emerald-500/30 bg-emerald-500/10 px-2 py-0.5 text-[0.65rem] font-semibold text-emerald-700 hover:bg-emerald-500/15 disabled:opacity-50 dark:text-emerald-300"
                            >
                              <Send className="size-2.5" /> Send Now
                            </button>
                          ) : null}
                          {item.status === "scheduled" || item.status === "awaiting_ok" ? (
                            <button
                              type="button"
                              disabled={fuSaving}
                              onClick={() => void runFollowupAction(item.id, "cancel")}
                              className="cursor-pointer rounded border border-ink/15 px-2 py-0.5 text-[0.65rem] font-medium text-ink-soft hover:bg-paper-tint disabled:opacity-50"
                            >
                              Cancel
                            </button>
                          ) : null}
                          <button
                            type="button"
                            disabled={fuSaving}
                            onClick={() => void runFollowupAction(item.id, "delete")}
                            className="inline-flex cursor-pointer items-center gap-1 rounded border border-rose-500/25 px-2 py-0.5 text-[0.65rem] font-medium text-rose-600 hover:bg-rose-500/10 disabled:opacity-50 dark:text-rose-400"
                          >
                            <Trash2 className="size-2.5" /> Delete
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <p className="text-[0.68rem] italic text-ink-soft">
                  No follow-ups saved yet. Promises mentioned in chats will appear here automatically.
                </p>
              )}
            </div>

            {/* Daily Streak Guardian (LeetCode + GitHub Auto-Check — 0 AI credits!) */}
            <div className="space-y-2.5 rounded-xl border border-ink/10 bg-paper p-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="label !mb-0">
                  Daily Streak Reminder (Self-Chat)
                </span>
                <div className="flex items-center gap-1.5">
                  {status.streakState?.done ? (
                    <span className="rounded-md border border-emerald-500/35 bg-emerald-500/12 px-2 py-0.5 text-[0.65rem] font-semibold uppercase tracking-wider text-emerald-700 dark:text-emerald-300">
                      Done Today
                    </span>
                  ) : null}
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => {
                      const nextStreak = !(config.streakEnabled ?? true);
                      const nextCfg: BotConfig = {
                        ...config,
                        streakEnabled: nextStreak,
                      };
                      void pushConfigLive(
                        nextCfg,
                        nextStreak
                          ? "Daily streak reminder ON (live)!"
                          : "Daily streak reminder OFF (live)!",
                      );
                    }}
                    className={cn(
                      "cursor-pointer rounded-md border px-2 py-0.5 text-[0.65rem] font-semibold uppercase tracking-wider transition-colors",
                      (config.streakEnabled ?? true)
                        ? "border-emerald-500/35 bg-emerald-500/12 text-emerald-700 dark:text-emerald-300"
                        : "border-ink/15 bg-paper text-ink-soft",
                    )}
                  >
                    {(config.streakEnabled ?? true) ? "ON" : "OFF"}
                  </button>
                </div>
              </div>
              <p className="text-[0.72rem] text-ink-soft">
                Auto-checks LeetCode &amp; GitHub before messaging your own chat. Skips automatically if both are done, resets daily at 4:00 AM IST, or reply <strong>yes</strong> / <strong>done</strong> to stop for the day.
              </p>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                <label className="block">
                  <span className="text-[0.64rem] font-semibold uppercase tracking-wider text-ink-soft">
                    Hours (24h IST)
                  </span>
                  <input
                    type="text"
                    value={hoursInput}
                    onChange={(e) => {
                      const val = e.target.value;
                      setHoursInput(val);
                      const parsed = Array.from(
                        new Set(
                          val
                            .split(/[\s,;]+/)
                            .map((x) => Number(x.trim()))
                            .filter((n) => Number.isInteger(n) && n >= 0 && n <= 23),
                        ),
                      ).sort((a, b) => a - b);
                      if (parsed.length) {
                        setConfig((prev) => ({ ...prev, streakHours: parsed }));
                      }
                    }}
                    placeholder="8, 11, 14, 20, 23"
                    className="admin-field !mt-1"
                  />
                </label>
                <label className="block">
                  <span className="text-[0.64rem] font-semibold uppercase tracking-wider text-ink-soft">
                    LeetCode User
                  </span>
                  <input
                    type="text"
                    value={config.leetcodeUser || ""}
                    onChange={(e) =>
                      setConfig((prev) => ({ ...prev, leetcodeUser: e.target.value }))
                    }
                    placeholder="username"
                    className="admin-field !mt-1"
                  />
                </label>
                <label className="block">
                  <span className="text-[0.64rem] font-semibold uppercase tracking-wider text-ink-soft">
                    GitHub User
                  </span>
                  <input
                    type="text"
                    value={config.githubUser || ""}
                    onChange={(e) =>
                      setConfig((prev) => ({ ...prev, githubUser: e.target.value }))
                    }
                    placeholder="username"
                    className="admin-field !mt-1"
                  />
                </label>
              </div>
            </div>

            {(() => {
              const savedCfg = status.config;
              const isDirty =
                config.enabled !== savedCfg.enabled ||
                config.botMode !== savedCfg.botMode ||
                config.triggerPrefix !== savedCfg.triggerPrefix ||
                (config.ownerStatus || "") !== (savedCfg.ownerStatus || "") ||
                (config.quickNotes || "") !== (savedCfg.quickNotes || "") ||
                (config.ownerKnowledge || "") !== (savedCfg.ownerKnowledge || "") ||
                (config.streakEnabled ?? true) !== (savedCfg.streakEnabled ?? true) ||
                (config.leetcodeUser || "") !== (savedCfg.leetcodeUser || "") ||
                (config.githubUser || "") !== (savedCfg.githubUser || "") ||
                JSON.stringify(config.streakHours || [8, 11, 14, 20, 23]) !==
                  JSON.stringify(savedCfg.streakHours || [8, 11, 14, 20, 23]) ||
                JSON.stringify(config.allowedNumbers) !== JSON.stringify(savedCfg.allowedNumbers) ||
                JSON.stringify(config.ignoredNumbers) !== JSON.stringify(savedCfg.ignoredNumbers);
              return (
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => void saveConfig()}
                  className={cn(
                    "press-btn w-full justify-center",
                    isDirty && "!bg-amber-600 hover:!bg-amber-700 !text-white",
                  )}
                >
                  {saving ? (
                    <Loader2 className="size-4 animate-spin" />
                  ) : (
                    <CheckCircle2 className="size-4" />
                  )}
                  {isDirty
                    ? "Save Unsaved Changes Live"
                    : "All Settings Saved Live"}
                </button>
              );
            })()}
          </div>
        </div>
      ) : null}
    </div>
  );
}
