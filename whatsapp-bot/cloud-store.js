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
const QR_DOC_ID = "nirvaan_payment_qr"; // Separate encrypted doc so HD QR never crowds out Signal session keys!
const QR_FILE_NAME = "payment-qr.json";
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

function docUrl(sa, docId = DOC_ID) {
  return `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
    sa.projectId
  )}/databases/(default)/documents/${COLLECTION}/${docId}`;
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
  let lastSavedQrHash = ""; // avoid re-uploading or re-deleting unchanged payment-qr.json on every Signal key rotation!
  const hashQr = (content) =>
    content ? crypto.createHash("sha256").update(content).digest("hex").slice(0, 16) : "";
  console.log(`[CloudStore] Enabled — encrypted backup active on project "${sa.projectId}".`);

  async function restoreDoc(token, docId) {
    const resp = await fetch(docUrl(sa, docId), {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (resp.status === 404) return null;
    if (!resp.ok) {
      console.warn(`[CloudStore] Restore ${docId} HTTP ${resp.status}`);
      return null;
    }
    const doc = await resp.json();
    const blob = doc?.fields?.blob?.stringValue;
    if (!blob) return null;
    return decryptObject(blob, key);
  }

  async function restore() {
    try {
      const token = await getAccessToken(sa);
      const sessionFiles = await restoreDoc(token, DOC_ID);
      const qrFiles = await restoreDoc(token, QR_DOC_ID).catch(() => null);
      if (!sessionFiles && !qrFiles) {
        console.log("[CloudStore] No existing cloud session yet — fresh QR ready.");
        return false;
      }

      fs.mkdirSync(absDir, { recursive: true });
      let count = 0;
      const writeEntries = (obj) => {
        if (!obj || typeof obj !== "object") return;
        for (const [name, content] of Object.entries(obj)) {
          // Strict basename check to prevent path traversal
          if (!name || name.includes("/") || name.includes("\\") || name.includes("..")) continue;
          if (typeof content !== "string") continue;
          fs.writeFileSync(path.join(absDir, name), content, "utf8");
          count += 1;
        }
      };
      // Restore session doc first (includes legacy payment-qr.json if migrating), then dedicated QR doc wins!
      writeEntries(sessionFiles);
      writeEntries(qrFiles);
      if (qrFiles && typeof qrFiles[QR_FILE_NAME] === "string") {
        lastSavedQrHash = hashQr(qrFiles[QR_FILE_NAME]);
      }
      console.log(`[CloudStore] Restored ${count} encrypted files from Firebase (separate QR doc active)!`);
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
      if (entry === QR_FILE_NAME) continue; // Stored in dedicated QR_DOC_ID so Signal keys always stay tiny!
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

  async function patchEncryptedDoc(token, docId, payloadObj) {
    const blob = encryptObject(payloadObj, key);
    if (blob.length > MAX_PAYLOAD_BYTES) {
      return { ok: false, tooLarge: true, size: blob.length };
    }
    const resp = await fetch(docUrl(sa, docId), {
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
      console.warn(`[CloudStore] Save ${docId} HTTP ${resp.status}: ${errText.slice(0, 120)}`);
      return { ok: false, tooLarge: false, status: resp.status };
    }
    return { ok: true, size: blob.length };
  }

  async function saveNow() {
    if (savingInFlight) {
      pendingSave = true;
      return;
    }
    savingInFlight = true;
    try {
      const token = await getAccessToken(sa);

      // 1) Save Signal session & bot configs separately (always tiny & never blocked by HD QR!)
      let sessionRes = await patchEncryptedDoc(token, DOC_ID, collectFiles(true));
      if (sessionRes.tooLarge) {
        console.warn("[CloudStore] Session large — skipping memory.json to protect Signal keys.");
        sessionRes = await patchEncryptedDoc(token, DOC_ID, collectFiles(false));
      }
      if (sessionRes.tooLarge) {
        console.warn(`[CloudStore] Encrypted session exceeded 900KB Firestore limit (${sessionRes.size}B); skipping upload.`);
      }

      // 2) Save HD payment-qr.json in its OWN encrypted Firestore doc ONLY when changed (or delete once if removed)
      const qrPath = path.join(absDir, QR_FILE_NAME);
      if (fs.existsSync(qrPath)) {
        try {
          const qrContent = fs.readFileSync(qrPath, "utf8");
          const nextHash = hashQr(qrContent);
          if (nextHash !== lastSavedQrHash) {
            const qrRes = await patchEncryptedDoc(token, QR_DOC_ID, { [QR_FILE_NAME]: qrContent });
            if (qrRes.ok) lastSavedQrHash = nextHash;
            else if (qrRes.tooLarge) {
              console.warn(`[CloudStore] Payment QR exceeded 900KB limit (${qrRes.size}B).`);
            }
          }
        } catch {
          // ignore transient QR read error
        }
      } else if (lastSavedQrHash) {
        const delResp = await fetch(docUrl(sa, QR_DOC_ID), {
          method: "DELETE",
          headers: { Authorization: `Bearer ${token}` },
        }).catch(() => null);
        if (delResp && (delResp.ok || delResp.status === 404)) {
          lastSavedQrHash = "";
        }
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
