import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";

// ============================================================
// Encrypted Firebase Firestore Session Store (Zero Extra Deps!)
// Collection: wa_private_state / Document: nirvaan_session
// Security: Firestore rule `allow read, write: if false;` (Service Account ONLY)
//           + AES-256-GCM encryption + gzip compression at rest!
// ============================================================

const COLLECTION = "wa_private_state";
const DOC_ID = "nirvaan_session";
const MAX_PAYLOAD_BYTES = 900_000; // safely below Firestore's 1 MB doc limit

let cachedToken = "";
let cachedTokenExp = 0;
let saveTimer = null;
let savingInFlight = false;
let pendingSave = false;

function parseServiceAccount() {
  const raw = (process.env.FIREBASE_SERVICE_ACCOUNT_JSON || "").trim();
  if (!raw) return null;
  try {
    const json = JSON.parse(raw);
    if (
      !json ||
      typeof json.project_id !== "string" ||
      typeof json.client_email !== "string" ||
      typeof json.private_key !== "string"
    ) {
      console.warn("[CloudStore] FIREBASE_SERVICE_ACCOUNT_JSON is missing required fields.");
      return null;
    }
    return {
      projectId: json.project_id.trim(),
      clientEmail: json.client_email.trim(),
      privateKey: json.private_key.replace(/\\n/g, "\n"),
    };
  } catch {
    console.warn("[CloudStore] Could not parse FIREBASE_SERVICE_ACCOUNT_JSON.");
    return null;
  }
}

function getEncryptionKey(serviceAccount) {
  const seed = (
    process.env.WHATSAPP_STATE_KEY ||
    process.env.SESSION_SECRET ||
    process.env.ADMIN_PASSWORD ||
    process.env.ADMIN_PASSWORD_HASH ||
    serviceAccount?.privateKey ||
    ""
  ).trim();
  return crypto
    .createHash("sha256")
    .update(`nirvaan-cloud-aes256-v1|${seed}`)
    .digest(); // 32 bytes for AES-256-GCM
}

function encryptObject(obj, key) {
  const jsonBuf = Buffer.from(JSON.stringify(obj), "utf8");
  const compressed = zlib.gzipSync(jsonBuf);
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", key, iv);
  const encrypted = Buffer.concat([cipher.update(compressed), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${iv.toString("base64")}.${tag.toString("base64")}.${encrypted.toString("base64")}`;
}

function decryptObject(blob, key) {
  const parts = String(blob || "").split(".");
  if (parts.length !== 3) throw new Error("Invalid encrypted blob format");
  const iv = Buffer.from(parts[0], "base64");
  const tag = Buffer.from(parts[1], "base64");
  const data = Buffer.from(parts[2], "base64");
  const decipher = crypto.createDecipheriv("aes-256-gcm", key, iv);
  decipher.setAuthTag(tag);
  const compressed = Buffer.concat([decipher.update(data), decipher.final()]);
  const jsonBuf = zlib.gunzipSync(compressed);
  return JSON.parse(jsonBuf.toString("utf8"));
}

async function getAccessToken(sa) {
  const nowSec = Math.floor(Date.now() / 1000);
  if (cachedToken && nowSec < cachedTokenExp - 120) return cachedToken;

  const header = Buffer.from(JSON.stringify({ alg: "RS256", typ: "JWT" })).toString("base64url");
  const payload = Buffer.from(
    JSON.stringify({
      iss: sa.clientEmail,
      scope: "https://www.googleapis.com/auth/datastore",
      aud: "https://oauth2.googleapis.com/token",
      iat: nowSec,
      exp: nowSec + 3600,
    })
  ).toString("base64url");

  const signer = crypto.createSign("RSA-SHA256");
  signer.update(`${header}.${payload}`);
  const signature = signer.sign(sa.privateKey, "base64url");
  const assertion = `${header}.${payload}.${signature}`;

  const resp = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
      assertion,
    }),
  });
  if (!resp.ok) {
    const errText = await resp.text().catch(() => "");
    throw new Error(`OAuth token failed (${resp.status}): ${errText.slice(0, 120)}`);
  }
  const data = await resp.json();
  cachedToken = data.access_token;
  cachedTokenExp = nowSec + Number(data.expires_in || 3600);
  return cachedToken;
}

function docUrl(sa) {
  return `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
    sa.projectId
  )}/databases/(default)/documents/${COLLECTION}/${DOC_ID}`;
}

export function createCloudStore(authDir) {
  const sa = parseServiceAccount();
  if (!sa) {
    console.log("[CloudStore] Disabled (add FIREBASE_SERVICE_ACCOUNT_JSON to persist across Render deploys).");
    return {
      enabled: false,
      restore: async () => false,
      scheduleSave: () => {},
      saveNow: async () => {},
    };
  }

  const key = getEncryptionKey(sa);
  const absDir = path.resolve(authDir);
  console.log(`[CloudStore] Enabled — encrypted backup active on project "${sa.projectId}".`);

  async function restore() {
    try {
      const token = await getAccessToken(sa);
      const resp = await fetch(docUrl(sa), {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (resp.status === 404) {
        console.log("[CloudStore] No existing cloud session yet — fresh QR ready.");
        return false;
      }
      if (!resp.ok) {
        console.warn(`[CloudStore] Restore HTTP ${resp.status}`);
        return false;
      }
      const doc = await resp.json();
      const blob = doc?.fields?.blob?.stringValue;
      if (!blob) return false;

      const files = decryptObject(blob, key);
      if (!files || typeof files !== "object") return false;

      fs.mkdirSync(absDir, { recursive: true });
      let count = 0;
      for (const [name, content] of Object.entries(files)) {
        // Strict basename check to prevent path traversal
        if (!name || name.includes("/") || name.includes("\\") || name.includes("..")) continue;
        if (typeof content !== "string") continue;
        fs.writeFileSync(path.join(absDir, name), content, "utf8");
        count += 1;
      }
      console.log(`[CloudStore] Restored ${count} encrypted files from Firebase!`);
      return count > 0;
    } catch (err) {
      console.warn("[CloudStore] Restore failed (fresh QR will be generated):", err?.message || err);
      return false;
    }
  }

  function collectFiles(includeMemory = true) {
    const out = {};
    if (!fs.existsSync(absDir)) return out;
    for (const entry of fs.readdirSync(absDir)) {
      if (!entry.endsWith(".json")) continue;
      if (!includeMemory && entry === "memory.json") continue;
      const full = path.join(absDir, entry);
      try {
        if (!fs.statSync(full).isFile()) continue;
        out[entry] = fs.readFileSync(full, "utf8");
      } catch {
        // ignore unreadable file
      }
    }
    return out;
  }

  async function saveNow() {
    if (savingInFlight) {
      pendingSave = true;
      return;
    }
    savingInFlight = true;
    try {
      let blob = encryptObject(collectFiles(true), key);
      if (blob.length > MAX_PAYLOAD_BYTES) {
        console.warn("[CloudStore] Payload large — skipping memory.json to protect session.");
        blob = encryptObject(collectFiles(false), key);
      }
      if (blob.length > MAX_PAYLOAD_BYTES) {
        console.warn("[CloudStore] Encrypted session exceeded 900KB Firestore limit; skipping upload.");
        return;
      }

      const token = await getAccessToken(sa);
      const resp = await fetch(docUrl(sa), {
        method: "PATCH",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          fields: {
            blob: { stringValue: blob },
            updatedAt: { integerValue: String(Date.now()) },
          },
        }),
      });
      if (!resp.ok) {
        const errText = await resp.text().catch(() => "");
        console.warn(`[CloudStore] Save HTTP ${resp.status}: ${errText.slice(0, 120)}`);
      }
    } catch (err) {
      console.warn("[CloudStore] Save failed:", err?.message || err);
    } finally {
      savingInFlight = false;
      if (pendingSave) {
        pendingSave = false;
        scheduleSave();
      }
    }
  }

  function scheduleSave(delayMs = 4000) {
    if (saveTimer) return;
    saveTimer = setTimeout(() => {
      saveTimer = null;
      void saveNow();
    }, delayMs);
  }

  return {
    enabled: true,
    restore,
    scheduleSave,
    saveNow,
  };
}
