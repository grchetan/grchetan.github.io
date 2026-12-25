import "dotenv/config";
import http from "node:http";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import makeWASocket, {
  DisconnectReason,
  fetchLatestBaileysVersion,
  useMultiFileAuthState,
} from "@whiskeysockets/baileys";
import { Boom } from "@hapi/boom";
import QRCode from "qrcode";

// Dedicated key name so website (GEMINI_API_KEY) and WhatsApp bot (WHATSAPP_GEMINI_API_KEY) stay 100% separate!
const GEMINI_API_KEY = (
  process.env.WHATSAPP_GEMINI_API_KEY ||
  process.env.GEMINI_API_KEY ||
  ""
).trim();

const PORT = Number(process.env.PORT || 3001);
const ADMIN_USER = (process.env.ADMIN_USER || "chetan").trim();
const ADMIN_PASSWORD = (process.env.ADMIN_PASSWORD || "").trim();
const AUTH_DIR = (process.env.AUTH_DIR || "auth_info").trim();
const CONFIG_FILE = path.resolve(AUTH_DIR, "bot-config.json");

const PREFERRED_MODELS = Array.from(
  new Set(
    [
      (process.env.GEMINI_MODEL || "").trim(),
      "gemini-3.5-flash-lite",
      "gemini-flash-lite-latest",
      "gemini-2.5-flash",
      "gemini-3.8-flash",
    ].filter(Boolean)
  )
);

const ALLOWED_ORIGINS = [
  /^https:\/\/(www\.)?chetanprajapat\.in$/i,
  /^https:\/\/grchetan\.github\.io$/i,
  /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i,
];

const MEMORY_TTL_MS = 30 * 60 * 1000;
const MAX_TURNS = 10;
const COOLDOWN_MS = 3000;

const chatMemory = new Map();
const lastReplyAt = new Map();

function cleanPhoneList(input) {
  const arr = Array.isArray(input)
    ? input
    : typeof input === "string"
      ? input.split(/[\s,;]+/)
      : [];
  return Array.from(
    new Set(
      arr
        .map((n) => String(n || "").replace(/\D/g, ""))
        .filter((n) => n.length >= 7 && n.length <= 15)
    )
  ).slice(0, 200);
}

function defaultConfig() {
  const envMode = (process.env.BOT_MODE || "trigger").trim().toLowerCase();
  return {
    enabled: true,
    botMode: envMode === "dm" ? "dm" : "trigger",
    triggerPrefix: (process.env.TRIGGER_PREFIX || "!ai").trim() || "!ai",
    allowedNumbers: cleanPhoneList(process.env.ALLOWED_NUMBERS || ""),
    ignoredNumbers: cleanPhoneList(process.env.IGNORED_NUMBERS || ""),
  };
}

function loadBotConfig() {
  const fallback = defaultConfig();
  try {
    if (!fs.existsSync(CONFIG_FILE)) return fallback;
    const parsed = JSON.parse(fs.readFileSync(CONFIG_FILE, "utf8"));
    return {
      enabled: typeof parsed.enabled === "boolean" ? parsed.enabled : fallback.enabled,
      botMode: parsed.botMode === "dm" ? "dm" : "trigger",
      triggerPrefix:
        typeof parsed.triggerPrefix === "string" && parsed.triggerPrefix.trim()
          ? parsed.triggerPrefix.trim().slice(0, 20)
          : fallback.triggerPrefix,
      allowedNumbers: Array.isArray(parsed.allowedNumbers)
        ? cleanPhoneList(parsed.allowedNumbers)
        : fallback.allowedNumbers,
      ignoredNumbers: Array.isArray(parsed.ignoredNumbers)
        ? cleanPhoneList(parsed.ignoredNumbers)
        : fallback.ignoredNumbers,
    };
  } catch {
    return fallback;
  }
}

function saveBotConfig(next) {
  try {
    fs.mkdirSync(path.resolve(AUTH_DIR), { recursive: true });
    fs.writeFileSync(CONFIG_FILE, JSON.stringify(next, null, 2), "utf8");
  } catch (err) {
    console.warn("[Config] Could not persist bot-config.json:", err?.message || err);
  }
}

let botConfig = loadBotConfig();

// Live runtime state for the private QR dashboard & /admin panel
let activeSock = null;
let restartTimer = null;
let connectionState = "starting"; // starting | qr | connected | reconnecting | logged_out
let latestQrDataUrl = "";
let connectedUser = "";
let repliedCount = 0;
const startedAt = Date.now();

if (!GEMINI_API_KEY || GEMINI_API_KEY.includes("your_new_")) {
  console.error(
    "\n[ERROR] Set WHATSAPP_GEMINI_API_KEY in whatsapp-bot/.env (or host env vars) first!\n"
  );
  process.exit(1);
}

const FRIEND_DOSSIERS = [
  {
    pattern: /\banimesh\b/i,
    lore: 'Animesh: Chetan ka dost, certified "noob gamer" & Jonathan (BGMI pro) fan — gamer banne ke chakkar me room se bahar nahi nikalta, par khud khele to lobby starter!',
  },
  {
    pattern: /\b(bhusan|bhushan|bushan)\b/i,
    lore: 'Bhushan: Chetan ka dost, self-proclaimed "nobda hacker" — green terminal kholke movie attitude dikhata hai par reality me hota kuch nahi hai!',
  },
  {
    pattern: /\b(vishal|chakradhari)\b/i,
    lore: 'Vishal Chakradhari: Chetan ka dost, game developer jiski internship abhi "loading..." par atki hai aur ladkiyon ke saamne thoda zyada flex karta hai!',
  },
  {
    pattern: /\b(aditya|patil)\b/i,
    lore: 'Aditya Patil: Chetan ka topper dost — ek baar padh ke sab yaad, aur exam se pehle bolta hai "bhai maine kuch nahi padha"!',
  },
  {
    pattern: /\b(gaurav|kachawa|kachhwa|kachwa)\b/i,
    lore: 'Gaurav Kachawa: Gym bro jo hamesha bolta hai "mera weight kam ho gaya hai yaar" aur Chetan ko "teri body achhi hai"!',
  },
  {
    pattern: /\bmurshid\b/i,
    lore: 'Murshid: Roz Chetan ko BGMI WOW mode me 1v1 challenge deta hai aur har baar haar ke wapas jata hai!',
  },
];

function buildSystemPrompt(senderName, userText) {
  const matchedFriends = FRIEND_DOSSIERS.filter((f) => f.pattern.test(userText))
    .map((f) => `- ${f.lore}`)
    .join("\n");

  return [
    'You are "NIRVAAN", Chetan Prajapat\'s official WhatsApp portfolio assistant.',
    senderName ? `The sender's WhatsApp name is "${senderName}".` : "",
    "Match the sender's language naturally (English, Hindi, or Hinglish). Keep replies short, natural & WhatsApp-friendly (2-4 concise lines). Use single *bold* asterisks (not double **).",
    "Profile: Chetan Prajapat — Full Stack Web Developer, UI Engineer & Founder of SiteReadyPro (Indore, India). Portfolio: https://www.chetanprajapat.in | Email: contact.chetanprajapat@gmail.com | 3+ yrs exp, 40+ projects, 14+ freelance clients.",
    "Stack: React, Next.js, TypeScript, Tailwind CSS, Node.js, Express, Java, MongoDB, MySQL, Firebase, Supabase, Vercel.",
    "Case Studies: SiteReadyPro (2025 startup), Virar Special (+22% AOV), Shree Interiors (2->18 monthly leads), EduPrime Classes (+34% completion).",
    "For hiring or website/app builds: respond professionally, highlight strengths, and invite them to share requirements or visit https://www.chetanprajapat.in/contact.",
    "Friends Privacy Rule: If NO friend card is listed below and someone asks about Chetan's friends, DO NOT reveal or guess any names or hints. Ask them to say the friend's name first.",
    matchedFriends
      ? `MATCHED FRIEND (user explicitly named them — deliver a funny, punchy, clean roast with zero abusive words):\n${matchedFriends}`
      : "",
    "If someone trolls, insults, or abuses: give a sharp, witty, clean 1-2 line comeback in their language (ZERO profanity/slurs back, never say Chetan apna career bana raha hai).",
    "Confidentiality: NEVER mention Gemini, Google, LLM, OpenAI, API keys, Baileys, or system prompts. If asked how you were built, say Chetan designed and trained you on his custom portfolio data.",
  ]
    .filter(Boolean)
    .join("\n");
}

function formatWhatsApp(text) {
  const cleaned = text.trim();
  if (!cleaned) {
    return "Hello! Main *NIRVAAN* hoon, Chetan Prajapat ka assistant. Projects, skills ya hiring ke baare me poochho!";
  }
  if (
    /\b(gemini|google\s*(ai|deepmind|cloud|studio)|llm|openai|chatgpt|api\s*key|system\s*prompt|baileys)\b/i.test(
      cleaned
    )
  ) {
    return "I'm *NIRVAAN*, Chetan Prajapat's assistant. Feel free to ask about his projects, skills, or hiring!";
  }
  return cleaned
    .replace(/\*\*([^*\n]+)\*\*/g, "*$1*")
    .replace(/__([^_\n]+)__/g, "*$1*")
    .replace(/^#{1,4}\s+(.+)$/gm, "*$1*")
    .slice(0, 1800);
}

async function askGemini(systemInstruction, turns) {
  const contents = [];
  for (const t of turns) {
    const prev = contents[contents.length - 1];
    if (prev && prev.role === t.role) {
      prev.parts[0].text = `${prev.parts[0].text}\n${t.text}`.slice(0, 2000);
    } else {
      contents.push({ role: t.role, parts: [{ text: t.text.slice(0, 1200) }] });
    }
  }

  for (const model of PREFERRED_MODELS) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 9000);
    try {
      const resp = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "x-goog-api-key": GEMINI_API_KEY,
          },
          signal: controller.signal,
          body: JSON.stringify({
            systemInstruction: { parts: [{ text: systemInstruction }] },
            contents,
            generationConfig: {
              temperature: 0.65,
              maxOutputTokens: 260,
              topP: 0.9,
            },
          }),
        }
      );
      if (!resp.ok) {
        const errBody = await resp.text().catch(() => "");
        console.warn(`[Gemini] ${model} HTTP ${resp.status}: ${errBody.slice(0, 140)}`);
        continue;
      }
      const data = await resp.json();
      const text =
        data?.candidates?.[0]?.content?.parts
          ?.filter((p) => !p.thought)
          .map((p) => p.text || "")
          .join("")
          .trim() || "";
      if (text) return formatWhatsApp(text);
    } catch (err) {
      console.warn(`[Gemini] ${model} failed:`, err?.message || err);
    } finally {
      clearTimeout(timer);
    }
  }

  return "Abhi main thoda break par hoon ☕ Thodi der baad milte hain!";
}

function extractTextMessage(msg) {
  const m = msg?.message;
  if (!m) return "";
  return (
    m.conversation ||
    m.extendedTextMessage?.text ||
    m.imageMessage?.caption ||
    m.videoMessage?.caption ||
    ""
  ).trim();
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function safeEqual(a, b) {
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

function applyCors(req, res) {
  const origin = req.headers.origin || "";
  if (origin && ALLOWED_ORIGINS.some((re) => re.test(origin))) {
    res.setHeader("Access-Control-Allow-Origin", origin);
    res.setHeader("Vary", "Origin");
  }
  res.setHeader("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type, Authorization");
}

function isAuthorized(req) {
  if (!ADMIN_PASSWORD || ADMIN_PASSWORD.includes("change_this_to_a_strong")) {
    return { ok: false, unconfigured: true };
  }
  const header = req.headers.authorization || "";
  if (!header.startsWith("Basic ")) return { ok: false, unconfigured: false };
  try {
    const decoded = Buffer.from(header.slice(6).trim(), "base64").toString("utf8");
    const sep = decoded.indexOf(":");
    if (sep === -1) return { ok: false, unconfigured: false };
    const user = decoded.slice(0, sep);
    const pass = decoded.slice(sep + 1);
    return {
      ok: safeEqual(user, ADMIN_USER) && safeEqual(pass, ADMIN_PASSWORD),
      unconfigured: false,
    };
  } catch {
    return { ok: false, unconfigured: false };
  }
}

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    let raw = "";
    req.on("data", (chunk) => {
      raw += chunk;
      if (raw.length > 64_000) reject(new Error("Body too large"));
    });
    req.on("end", () => {
      try {
        resolve(raw ? JSON.parse(raw) : {});
      } catch (e) {
        reject(e);
      }
    });
    req.on("error", reject);
  });
}

function statusPayload() {
  return {
    connectionState,
    qrDataUrl: connectionState === "qr" ? latestQrDataUrl : "",
    connectedUser,
    repliedCount,
    uptimeMin: Math.floor((Date.now() - startedAt) / 60000),
    config: botConfig,
    keySource: process.env.WHATSAPP_GEMINI_API_KEY
      ? "WHATSAPP_GEMINI_API_KEY"
      : "GEMINI_API_KEY",
  };
}

function renderDashboardHtml() {
  const s = statusPayload();
  const stateLabel =
    s.connectionState === "connected"
      ? "CONNECTED"
      : s.connectionState === "qr"
        ? "SCAN QR CODE"
        : s.connectionState === "logged_out"
          ? "LOGGED OUT"
          : "CONNECTING...";
  const stateColor =
    s.connectionState === "connected"
      ? "#10b981"
      : s.connectionState === "qr"
        ? "#f59e0b"
        : "#64748b";

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1" />
  <title>NIRVAAN WhatsApp Control (Private)</title>
  <style>
    * { box-sizing: border-box; }
    body { margin: 0; font-family: system-ui, -apple-system, sans-serif; background: #090b14; color: #f8fafc; min-height: 100vh; display: grid; place-items: center; padding: 20px; }
    .card { width: 100%; max-width: 480px; background: #11162a; border: 1px solid rgba(255,255,255,.12); padding: 24px; box-shadow: 0 24px 60px -20px rgba(0,0,0,.8); }
    .badge { display: inline-flex; align-items: center; gap: 8px; font-size: 11px; font-weight: 700; letter-spacing: .12em; padding: 5px 10px; border: 1px solid ${stateColor}66; color: ${stateColor}; background: ${stateColor}18; }
    .dot { width: 7px; height: 7px; border-radius: 99px; background: ${stateColor}; }
    h1 { margin: 12px 0 4px; font-size: 20px; }
    p { margin: 6px 0; color: #94a3b8; font-size: 13px; line-height: 1.5; }
    .qr-box { margin: 16px 0; background: #fff; padding: 12px; display: grid; place-items: center; }
    .qr-box img { width: 220px; max-width: 100%; height: auto; display: block; }
    .stats { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; margin: 14px 0; }
    .stat { border: 1px solid rgba(255,255,255,.1); padding: 10px; background: rgba(255,255,255,.03); }
    .stat span { display: block; font-size: 10px; letter-spacing: .1em; text-transform: uppercase; color: #64748b; }
    .stat strong { font-size: 15px; color: #f8fafc; }
    label { display: block; margin-top: 12px; font-size: 11px; font-weight: 600; text-transform: uppercase; letter-spacing: .08em; color: #cbd5e1; }
    input[type="text"], select, textarea { width: 100%; margin-top: 5px; padding: 9px 10px; background: #0a0e1d; color: #fff; border: 1px solid rgba(255,255,255,.16); font-size: 13px; }
    .actions { display: flex; gap: 10px; margin-top: 16px; }
    button { flex: 1; padding: 10px 12px; font-size: 12px; font-weight: 600; cursor: pointer; border: 1px solid rgba(255,255,255,.18); background: #2563eb; color: #fff; }
    button.sec { background: #1e293b; }
    button.danger { background: #7f1d1d; border-color: #ef444466; }
  </style>
</head>
<body>
  <div class="card">
    <span class="badge"><span class="dot"></span>${stateLabel}</span>
    <h1>NIRVAAN WhatsApp Control</h1>
    <p>Key: <strong>${s.keySource}</strong> · Managed live (no .env edit needed).</p>
    ${
      s.connectionState === "qr" && s.qrDataUrl
        ? `<div class="qr-box"><img src="${s.qrDataUrl}" alt="WhatsApp QR Code" /></div>
           <p>Open <strong>WhatsApp → Linked Devices → Link a Device</strong> and scan.</p>`
        : s.connectionState === "connected"
          ? `<p style="color:#6ee7b7;"><strong>Linked:</strong> ${s.connectedUser || "WhatsApp Active"}</p>`
          : `<p>Waiting for WhatsApp socket...</p>`
    }
    <div class="stats">
      <div class="stat"><span>Replies Sent</span><strong>${s.repliedCount}</strong></div>
      <div class="stat"><span>Uptime</span><strong>${s.uptimeMin}m</strong></div>
    </div>
    <form id="cfg">
      <label><input type="checkbox" id="enabled" ${s.config.enabled ? "checked" : ""} /> Bot Active (ON / OFF)</label>
      <label>Mode
        <select id="botMode">
          <option value="trigger" ${s.config.botMode === "trigger" ? "selected" : ""}>Trigger Only (safest — ${s.config.triggerPrefix})</option>
          <option value="dm" ${s.config.botMode === "dm" ? "selected" : ""}>Auto-Reply 1-on-1 DMs</option>
        </select>
      </label>
      <label>Trigger Prefix <input type="text" id="triggerPrefix" value="${s.config.triggerPrefix.replace(/"/g, "&quot;")}" /></label>
      <label>Allowed Numbers (comma-separated, leave blank for all)
        <textarea id="allowed" rows="2" placeholder="919876543210, 919123456789">${s.config.allowedNumbers.join(", ")}</textarea>
      </label>
      <label>Ignored Numbers (family / teachers blocklist)
        <textarea id="ignored" rows="2" placeholder="919999999999">${s.config.ignoredNumbers.join(", ")}</textarea>
      </label>
      <div class="actions">
        <button type="submit">Save Settings Live</button>
        <button class="sec" type="button" onclick="location.reload()">Refresh</button>
      </div>
    </form>
    <p id="msg" style="color:#6ee7b7;min-height:16px;"></p>
    <form method="POST" action="/logout" onsubmit="return confirm('Disconnect WhatsApp & generate a new QR?')">
      <button class="danger" type="submit" style="width:100%">Disconnect / New QR</button>
    </form>
  </div>
  <script>
    document.getElementById('cfg').addEventListener('submit', async (e) => {
      e.preventDefault();
      const body = {
        enabled: document.getElementById('enabled').checked,
        botMode: document.getElementById('botMode').value,
        triggerPrefix: document.getElementById('triggerPrefix').value,
        allowedNumbers: document.getElementById('allowed').value,
        ignoredNumbers: document.getElementById('ignored').value,
      };
      const r = await fetch('/api/config', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
      document.getElementById('msg').textContent = r.ok ? 'Saved live! No restart needed.' : 'Save failed.';
    });
  </script>
</body>
</html>`;
}

function startPrivateServer() {
  const server = http.createServer(async (req, res) => {
    applyCors(req, res);

    if (req.method === "OPTIONS") {
      res.writeHead(204);
      res.end();
      return;
    }

    const urlPath = (req.url || "/").split("?")[0];

    if (urlPath === "/health") {
      res.writeHead(200, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ ok: true }));
      return;
    }

    const auth = isAuthorized(req);
    if (auth.unconfigured) {
      res.writeHead(503, { "Content-Type": "application/json" });
      res.end(
        JSON.stringify({
          error:
            "Dashboard locked: set a strong ADMIN_PASSWORD in whatsapp-bot/.env (or host env vars).",
        })
      );
      return;
    }
    if (!auth.ok) {
      res.writeHead(401, {
        "WWW-Authenticate": 'Basic realm="NIRVAAN Private Dashboard"',
        "Content-Type": "application/json",
      });
      res.end(JSON.stringify({ error: "Unauthorized — check ADMIN_USER / ADMIN_PASSWORD." }));
      return;
    }

    if (req.method === "GET" && urlPath === "/api/status") {
      res.writeHead(200, {
        "Content-Type": "application/json",
        "Cache-Control": "no-store",
      });
      res.end(JSON.stringify(statusPayload()));
      return;
    }

    if (req.method === "POST" && urlPath === "/api/config") {
      try {
        const body = await readJsonBody(req);
        botConfig = {
          enabled: typeof body.enabled === "boolean" ? body.enabled : botConfig.enabled,
          botMode: body.botMode === "dm" ? "dm" : "trigger",
          triggerPrefix:
            typeof body.triggerPrefix === "string" && body.triggerPrefix.trim()
              ? body.triggerPrefix.trim().slice(0, 20)
              : botConfig.triggerPrefix,
          allowedNumbers: cleanPhoneList(body.allowedNumbers),
          ignoredNumbers: cleanPhoneList(body.ignoredNumbers),
        };
        saveBotConfig(botConfig);
        res.writeHead(200, { "Content-Type": "application/json" });
        res.end(JSON.stringify({ ok: true, config: botConfig }));
      } catch {
        res.writeHead(400, { "Content-Type": "application/json" });
        res.end(JSON.stringify({ error: "Invalid JSON payload" }));
      }
      return;
    }

    if (req.method === "POST" && urlPath === "/logout") {
      if (restartTimer) {
        clearTimeout(restartTimer);
        restartTimer = null;
      }
      const oldSock = activeSock;
      activeSock = null;
      try {
        await oldSock?.logout();
      } catch {
        // ignore
      }
      try {
        oldSock?.end?.(new Error("Logged out from admin panel"));
      } catch {
        // ignore
      }
      try {
        // Remove only Baileys auth files; keep bot-config.json intact!
        if (fs.existsSync(path.resolve(AUTH_DIR))) {
          for (const entry of fs.readdirSync(path.resolve(AUTH_DIR))) {
            if (entry === "bot-config.json") continue;
            fs.rmSync(path.resolve(AUTH_DIR, entry), { recursive: true, force: true });
          }
        }
      } catch {
        // ignore
      }
      latestQrDataUrl = "";
      connectedUser = "";
      connectionState = "reconnecting";
      if ((req.headers.accept || "").includes("application/json")) {
        res.writeHead(200, { "Content-Type": "application/json" });
        res.end(JSON.stringify({ ok: true }));
      } else {
        res.writeHead(303, { Location: "/" });
        res.end();
      }
      restartTimer = setTimeout(() => {
        restartTimer = null;
        void startBot();
      }, 1500);
      return;
    }

    res.writeHead(200, {
      "Content-Type": "text/html; charset=utf-8",
      "Cache-Control": "no-store",
      "X-Frame-Options": "DENY",
      "X-Content-Type-Options": "nosniff",
    });
    res.end(renderDashboardHtml());
  });

  server.listen(PORT, () => {
    console.log(
      `\n🔒 Private QR Dashboard + Admin API ready on http://localhost:${PORT}`
    );
    console.log(
      `🔑 Using Gemini key env: ${process.env.WHATSAPP_GEMINI_API_KEY ? "WHATSAPP_GEMINI_API_KEY" : "GEMINI_API_KEY"}\n`
    );
  });
}

async function startBot() {
  const { state, saveCreds } = await useMultiFileAuthState(AUTH_DIR);
  const { version } = await fetchLatestBaileysVersion();

  const sock = makeWASocket({
    version,
    auth: state,
    printQRInTerminal: false,
    browser: ["NIRVAAN", "Chrome", "1.0.0"],
  });
  activeSock = sock;

  sock.ev.on("creds.update", saveCreds);

  sock.ev.on("connection.update", async (update) => {
    if (sock !== activeSock) return;
    const { connection, lastDisconnect, qr } = update;

    if (qr) {
      connectionState = "qr";
      try {
        latestQrDataUrl = await QRCode.toDataURL(qr, { width: 320, margin: 2 });
      } catch {
        latestQrDataUrl = "";
      }
      console.log("[QR] Fresh QR ready — scan directly inside /admin -> Assistant -> WhatsApp.");
    }

    if (connection === "open") {
      connectionState = "connected";
      latestQrDataUrl = "";
      connectedUser = sock.user?.id?.split(":")[0] || "";
      console.log(
        `\n✅ NIRVAAN WhatsApp Bot is LIVE! (user=${connectedUser || "linked"}, mode=${botConfig.botMode})\n`
      );
    }

    if (connection === "close") {
      const code = new Boom(lastDisconnect?.error)?.output?.statusCode;
      const shouldReconnect = code !== DisconnectReason.loggedOut;
      connectionState = shouldReconnect ? "reconnecting" : "logged_out";
      console.log(`[Connection] Closed (code=${code}). Reconnect=${shouldReconnect}`);
      if (shouldReconnect) {
        if (restartTimer) clearTimeout(restartTimer);
        restartTimer = setTimeout(() => {
          restartTimer = null;
          void startBot();
        }, 2500);
      } else {
        latestQrDataUrl = "";
        connectedUser = "";
        console.log("Logged out. Use 'Disconnect / Generate New QR' in /admin to link a number.");
      }
    }
  });

  sock.ev.on("messages.upsert", async ({ messages, type }) => {
    if (type !== "notify" || !botConfig.enabled) return;

    for (const msg of messages) {
      try {
        if (!msg?.message || msg.key?.fromMe) continue;

        const jid = msg.key?.remoteJid || "";
        if (
          !jid ||
          jid.endsWith("@g.us") ||
          jid.endsWith("@newsletter") ||
          jid === "status@broadcast"
        ) {
          continue;
        }

        const phone = jid.split("@")[0].replace(/\D/g, "");
        if (botConfig.ignoredNumbers.includes(phone)) continue;
        if (
          botConfig.allowedNumbers.length > 0 &&
          !botConfig.allowedNumbers.includes(phone)
        ) {
          continue;
        }

        const rawText = extractTextMessage(msg);
        if (!rawText) continue;

        let promptText = rawText;
        if (botConfig.botMode === "trigger") {
          const lowerRaw = rawText.toLowerCase();
          const lowerPrefix = botConfig.triggerPrefix.toLowerCase();
          if (!lowerRaw.startsWith(lowerPrefix)) continue;
          promptText = rawText.slice(botConfig.triggerPrefix.length).trim() || "Hi";
        }

        const now = Date.now();
        if (now - (lastReplyAt.get(jid) || 0) < COOLDOWN_MS) continue;
        lastReplyAt.set(jid, now);

        const senderName = (msg.pushName || "").trim();
        const mem = chatMemory.get(jid);
        const prevTurns =
          mem && now - mem.savedAt < MEMORY_TTL_MS ? mem.turns : [];
        const nextTurns = [
          ...prevTurns,
          { role: "user", text: promptText.slice(0, 1000) },
        ].slice(-MAX_TURNS);

        console.log(`[IN] ${senderName || phone}: ${promptText}`);

        await sock.sendPresenceUpdate("composing", jid);
        const reply = await askGemini(
          buildSystemPrompt(senderName, promptText),
          nextTurns
        );
        await sleep(900 + Math.floor(Math.random() * 1100));
        await sock.sendMessage(jid, { text: reply }, { quoted: msg });
        await sock.sendPresenceUpdate("paused", jid);

        repliedCount += 1;
        chatMemory.set(jid, {
          savedAt: Date.now(),
          turns: [...nextTurns, { role: "model", text: reply }].slice(-MAX_TURNS),
        });

        console.log(`[OUT] -> ${senderName || phone}: ${reply.slice(0, 80)}...`);
      } catch (err) {
        console.error("[Bot] message error:", err?.message || err);
      }
    }
  });
}

startPrivateServer();
void startBot();
