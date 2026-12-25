import { useEffect, useId, useMemo, useRef, useState, type FormEvent } from "react";
import { AnimatePresence, motion } from "motion/react";
import { CheckCircle2, Loader2, RotateCcw, Send, X } from "lucide-react";
import { submitMessage, useEntries } from "@/lib/content";
import {
  createChatSessionId,
  extractVisitorName,
  getOrCreateDeviceId,
  saveChatSessionSnapshot,
  type ChatLogMessage,
  type ChatReplyMode,
  type ChatSessionMeta,
} from "@/lib/chat-logs";
import { isFirebaseConfigured } from "@/lib/firebase";
import { cn } from "@/lib/utils";

type ChatMsg = {
  id: string;
  role: "user" | "assistant";
  content: string;
  showLeadForm?: boolean;
  retryText?: string;
};

const LEAD_INTENT_RE =
  /\b(website\s*(?:banw|bana|build|chahiye|need|want|develop)|web\s*app\s*(?:banw|bana|build|chahiye|need)|app\s*(?:banw|bana|build|chahiye|need)|(?:need|want|build)\s+(?:a\s+|an\s+|my\s+)?(?:website|web\s*app|app|portfolio|landing\s*page)|landing\s*page|ecommerce|e-commerce|dashboard\s*(?:banw|bana|chahiye)|hire|freelance|quote|pricing|price|cost|budget|project\s*(?:discuss|start|karna|chahiye)|collab|contact\s*form|book\s*call|get\s*in\s*touch|reach\s*out|work\s*with\s*chetan)\b/i;

const PROJECT_TYPES = [
  "Website Development",
  "Full Stack Web App",
  "Landing Page",
  "Business Website",
  "Admin Dashboard",
  "Website Redesign",
  "Hiring / Full-Time Role",
  "Other",
] as const;

const BUDGET_OPTIONS = [
  "Under ₹15k",
  "₹15k – ₹35k",
  "₹35k – ₹75k",
  "₹75k+",
  "Discuss on call",
] as const;

function resolveChatEndpoints(): string[] {
  const env = (import.meta.env["VITE_CHAT_API_URL"] as string | undefined)?.trim();
  if (env) return [env];
  if (
    typeof window !== "undefined" &&
    /\.github\.io$/i.test(window.location.hostname)
  ) {
    // Canonical www host first to avoid 308 CORS preflight redirects on POST
    return [
      "https://www.chetanprajapat.in/api/chat",
      "https://chetanprajapat.in/api/chat",
    ];
  }
  return ["/api/chat"];
}

const CHAT_ENDPOINTS = resolveChatEndpoints();

let localFallbackCursor = 0;

function pickVaried(list: readonly string[]): string {
  const chosen = list[localFallbackCursor % list.length] ?? list[0] ?? "";
  localFallbackCursor += 1;
  return chosen;
}

function buildLocalFallback(raw: string): string | null {
  const q = raw.trim().toLowerCase();
  if (!q) return null;
  if (/\b(api|gemini|openai|gpt|claude|llm|vercel|kisne\s*banaya|kaise\s*banaya|kese\s*bnaya|who\s*made\s*you|how\s*were\s*you\s*built)\b/i.test(q)) {
    return pickVaried([
      "Mujhe **Chetan Prajapat** ne apne **custom portfolio data par trained model** ke roop me design aur integrate kiya hai. Aap unke **projects**, **skills**, ya **hiring** ke baare me poochh sakte hain!",
      "Main **Chetan Prajapat** ke custom portfolio data par trained assistant hoon — unke kaam, stack ya freelance inquiries ke baare me kuch bhi poochho!",
    ]);
  }
  if (
    /\b(fuck+|fucking|shit+|bitch|asshole|motherfucker|mc|bc|madarchod|behenchod|bhosdike|chutiya|no+b+[a-z]*|bakw+a+s+|bek+a+r+|stupid|useless|faltu)\b/i.test(
      q
    )
  ) {
    if (/[\u0900-\u097F]/.test(raw)) {
      return "दूसरों को judge करने में वक्त लगाने से अच्छा कुछ नया सीख लो भाई — ये सब बोलने से घर नहीं चलेगा।";
    }
    const isEnglish =
      /\b(who|what|why|how|is|are|your|you|fuck|shit|stupid|useless|noob)\b/i.test(q) &&
      !/\b(kya|hai|bhai|tera|teri|uski|uska|nahi|kar|nobda|noobde|bakwas|faltu|koi)\b/i.test(q);
    return isEnglish
      ? pickVaried([
          "Spending your energy judging others won't get you far — learn something useful instead. Check `/projects` or `/arcade` when you're ready.",
          "Focus on sharpening your own skills rather than tossing insults around. Whenever you want to talk tech, I'm here.",
          "Sharp words don't build anything — real skills do. Browse `/projects` if you want to see actual work.",
          "Better to level up your own craft than camp in a chatbox throwing shade. Try beating the `/arcade` board instead!",
        ])
      : pickVaried([
          "Doosron ko judge karne mein time lagayega to wahin atak jayega bhai. Isse achha kuch naya seekh le ya `/projects` aur `/arcade` dekh le!",
          "Itni energy khud ko improve karne me lagayega to zyada kaam aayega — ye sab bolne se ghar nahi chalta!",
          "Same line dobara maar ke kya milega bhai? Kuch real poochh ya `/arcade` me high score try kar!",
          "Talk is cheap, skills pay the bills — ek baar `/projects` dekh ke aa, shayad kuch naya seekhne ko mil jaye!",
        ]);
  }
  if (
    /\b(animesh|bhusan|bhushan|bushan|vishal|chakradhari|aditya|patil|gaurav|kachawa|kachhwa|kachwa|murshid|dost|friend|friends|yaar|squad)\b/i.test(
      q
    )
  ) {
    const askAnimesh = /\banimesh\b/i.test(q);
    const askBhushan = /\b(bhusan|bhushan|bushan)\b/i.test(q);
    const askVishal = /\b(vishal|chakradhari)\b/i.test(q);
    const askAditya = /\b(aditya|patil)\b/i.test(q);
    const askGaurav = /\b(gaurav|kachawa|kachhwa|kachwa)\b/i.test(q);
    const askMurshid = /\bmurshid\b/i.test(q);

    const replies: string[] = [];
    if (askAnimesh) {
      replies.push(
        "Ohho **Animesh**! 😂 Poora din **Jonathan** ke highlights dekh ke gamer banne ke chakkar me **room se bahar hi nahi nikalta** — par gameplay abhi bhi lobby starter level par hai!"
      );
    }
    if (askBhushan) {
      replies.push(
        "Arre **Bhushan** — certified **nobda hacker**! 😎 Green terminal kholke movie wala attitude dikhata hai, par reality me **hota kuch hai nahi**!"
      );
    }
    if (askVishal) {
      replies.push(
        "Oho **Vishal Chakradhari**! **Game developer** hai par **internship** abhi `loading...` par atki hai, aur ladkiyon ke saamne full flex mode on rehta hai! 😂"
      );
    }
    if (askAditya) {
      replies.push(
        "Arre **Aditya Patil** — ultimate **topper**! 🧠 Ek hi baar padh ke sab yaad, aur exam se pehle full acting: **\"Bhai maine kuch nahi padha!\"**"
      );
    }
    if (askGaurav) {
      replies.push(
        "Aagaye **Gaurav Kachawa** — gym bro jo hamesha bolta hai **\"mera weight kam ho gaya hai yaar\"** aur Chetan ko **\"teri body achhi hai\"**! 💪"
      );
    }
    if (askMurshid) {
      replies.push(
        "Lo bhai **Murshid**! 🎮 **BGMI WOW mode** me roz Chetan ko **1v1** challenge deta hai — aur har baar haar ke wapas jata hai!"
      );
    }

    if (replies.length > 0) {
      return replies.join("\n\n");
    }

    return pickVaried([
      "Haan bilkul, Chetan ke ache dost hain! Kisi specific dost ke baare me jaanna hai to **naam batao** 😉",
      "Haan hai na! Khud se naam nahi bataunga — **naam bolo** kiske baare me poochhna hai! 😄",
    ]);
  }
  if (/\b(naam?\s*nahi\s*pata|name\s*nahi\s*pta|nahi\s*pata\s*tum\s*batao|you\s*tell\s*me|tum\s*batao)\b/i.test(q)) {
    return "Main khud se kisi ka naam ya hint nahi bata sakta 😉 Agar kisi ko jaante ho to uska naam bolo — warna Chetan ke `/projects` ya freelance work ke baare me poochh sakte ho!";
  }
  if (/\b(gf|girlfriend|crush|shaadi|love\s*life|salary|phone|mobile)\b/i.test(q)) {
    return "Chetan ki personal details private hain, isliye wo share nahi kar sakta. Unke **projects**, **skills**, ya kisi kaam ke liye contact.chetanprajapat@gmail.com par connect kar sakte hain!";
  }
  if (/\b(sorry|sry|maaf|galti|my\s*bad)\b/i.test(q)) {
    return "Koi baat nahi bhai, sab cool hai! Chalo ab fresh start karte hain — Chetan ke **projects**, **skills**, ya kisi kaam ke baare me poochhna hai?";
  }
  if (/\b(kya+\s*ho\s*gya|kya+\s*hua|what\s*happened|are\s*you\s*ok|theek\s*ho|thik\s*ho)\b/i.test(q)) {
    return "Sab bilkul theek hai! Bas thoda network delay tha — batao, main kaise help kar sakta hoon?";
  }
  if (/\b(name|naam|who\s*are\s*you|kaun\s*ho|tum\s*kaun|nirvaan)\b/i.test(q)) {
    return pickVaried([
      "I'm **NIRVAAN**, the portfolio assistant for **Chetan Prajapat** — Full Stack Web Developer & UI Engineer (Indore). Ask me about his projects, skills, or hiring!",
      "Mera naam **NIRVAAN** hai, aur is portfolio ke creator hain **Chetan Prajapat** (`chetanprajapat.in`). Unke kaam, services, ya hiring ke baare me poochh sakte ho!",
    ]);
  }
  if (/^(h+i+|h+y+|h+l+o+|h+e+l+o+i*|h+e+y+|yo+|sup|namaste|namaskar|hola|bro|bhai)\b|\b(kya+\s*haal|kaise\s*ho|how\s*are\s*you)\b/i.test(q)) {
    return pickVaried([
      "Hello! I'm **NIRVAAN**. Ask me about **Chetan's projects**, **tech stack**, **website & content services**, or **hiring**!",
      "Hey! Welcome 👋 What would you like to explore today — `/projects`, skills, or a website inquiry?",
    ]);
  }
  if (/^(ok+|okay|k|hmm+|acha|achha|accha|cool|nice|alright|got\s*it|kya+|what\??)$/i.test(q)) {
    return pickVaried([
      "Haan bolo! **Chetan ke projects**, **tech stack**, ya koi **website/app** inquiry discuss karni hai?",
      "Cool! Kuch aur jaanna ho to poochho — ya `/projects`, `/arcade`, aur `/resume` explore kar sakte ho.",
      "Ji bataiye — kisi project, skill, ya hiring ke baare me help chahiye?",
    ]);
  }
  if (/\b(timepass|time\s*pass|bored|bor\s*ho|kuch\s*nahi|kuch\s*nhi|nothing|bas\s*aise|kya+\s*bol\s*rha|kya+\s*bol\s*raha)\b/i.test(q)) {
    return pickVaried([
      "Timepass ke liye bhi sahi jagah aaye ho — `/arcade` me high score tod ke dikhao ya `/race` me ek lap maar lo!",
      "Bore ho rahe ho? `/arcade` try karo — warna batao Chetan ke `/projects` ya tech stack me kya dekhna hai!",
    ]);
  }
  if (/\b(thanks|thank\s*you|thx|shukriya|dhanyawad|bye|tata|see\s*ya)\b/i.test(q)) {
    return pickVaried([
      "Most welcome! Kabhi bhi zarurat ho to yahan poochh lena, ya email karein: contact.chetanprajapat@gmail.com",
      "Glad to help! Take care — aur kabhi website ya project banwana ho to `/contact` open hai!",
    ]);
  }
  if (/\b(tech|stack|skill|skills|react|node|firebase|supabase|mongodb)\b/i.test(q)) {
    return "**Chetan Prajapat** modern full-stack web engineering par kaam karte hain:\n- **Frontend:** React, Next.js, TypeScript, Tailwind CSS\n- **Backend:** Node.js, Express.js, Java, REST APIs, JWT\n- **Database & Cloud:** MongoDB, MySQL, Firebase, Supabase, Vercel";
  }
  if (/\b(project|projects|app|apps|work|sitereadypro|virar|shree|eduprime)\b/i.test(q)) {
    return "**Chetan Prajapat** ne **40+ projects** aur **14+ freelance builds** deliver kiye hain:\n- **SiteReadyPro** — web agency platform (founded 2025)\n- **Virar Special** — ordering app (**+22% AOV**)\n- **Shree Interiors** — SEO website (**2 → 18 leads/mo**)\nMore: `/projects`, `/apps`, `/freelance`.";
  }
  if (/\b(service|services|content|seo|redesign|maintenance|portfolio\s*website)\b/i.test(q)) {
    return "**Chetan Prajapat** builds modern, conversion-focused web products and content systems:\n- **Websites & Content:** Business sites, portfolios, landing pages, SEO optimization & redesigns\n- **Full Stack Apps:** Custom web apps, admin dashboards, e-commerce & LMS portals\n- **Get Started:** Visit `/contact` or tell me **\"I need a website\"** to open the quick inquiry form!";
  }
  if (/\b(contact|email|mail|resume|cv|hire|linkedin|github)\b/i.test(q)) {
    return "**Chetan Prajapat** se directly connect karein:\n- **Email:** contact.chetanprajapat@gmail.com\n- **Quick Form:** `/contact` page\n- **Resume:** `/resume`";
  }
  return null;
}

const BREAK_MESSAGE =
  "Abhi main thoda break par hoon ☕ Thodi der baad milte hain!";

const STARTER_PROMPTS = [
  "I need a website",
  "Hire Chetan",
  "Explore Chetan's projects",
  "Tech stack & skills",
  "Services & content",
  "Contact info",
];

const CHAT_STORAGE_KEY = "nirvaan_chat_v1";
const CHAT_SESSION_KEY = "nirvaan_session_v1";
const CHAT_MEMORY_TTL_MS = 60 * 60 * 1000; // 1 hour temporary browser memory

type StoredSessionState = {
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
  turns: ChatLogMessage[];
};

function loadStoredSessionState(): StoredSessionState | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(CHAT_SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<StoredSessionState> & {
      savedAt?: number;
    };
    if (
      typeof parsed.savedAt !== "number" ||
      Date.now() - parsed.savedAt > CHAT_MEMORY_TTL_MS ||
      typeof parsed.sessionId !== "string" ||
      typeof parsed.deviceId !== "string" ||
      typeof parsed.startedAt !== "number"
    ) {
      window.localStorage.removeItem(CHAT_SESSION_KEY);
      return null;
    }
    const turns = Array.isArray(parsed.turns)
      ? parsed.turns.filter(
          (t): t is ChatLogMessage =>
            Boolean(t) &&
            (t.role === "user" || t.role === "assistant") &&
            typeof t.text === "string" &&
            typeof t.ts === "number"
        )
      : [];
    return {
      sessionId: parsed.sessionId,
      deviceId: parsed.deviceId,
      ...(typeof parsed.visitorName === "string" ? { visitorName: parsed.visitorName } : {}),
      startedAt: parsed.startedAt,
      page: typeof parsed.page === "string" ? parsed.page : window.location.pathname,
      ...(typeof parsed.ip === "string" ? { ip: parsed.ip } : {}),
      ...(typeof parsed.city === "string" ? { city: parsed.city } : {}),
      ...(typeof parsed.country === "string" ? { country: parsed.country } : {}),
      leadOpened: Boolean(parsed.leadOpened),
      leadSubmitted: Boolean(parsed.leadSubmitted),
      turns: turns.slice(-40),
    };
  } catch {
    return null;
  }
}

function saveStoredSessionState(state: StoredSessionState) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(
      CHAT_SESSION_KEY,
      JSON.stringify({ ...state, savedAt: Date.now() })
    );
  } catch {
    // Ignore storage quota/private browsing errors
  }
}

function loadStoredMessages(): ChatMsg[] {
  if (typeof window === "undefined") return [WELCOME_MESSAGE];
  try {
    const raw = window.localStorage.getItem(CHAT_STORAGE_KEY);
    if (!raw) return [WELCOME_MESSAGE];
    const parsed = JSON.parse(raw) as { savedAt?: number; messages?: unknown };
    if (
      typeof parsed.savedAt !== "number" ||
      Date.now() - parsed.savedAt > CHAT_MEMORY_TTL_MS ||
      !Array.isArray(parsed.messages)
    ) {
      window.localStorage.removeItem(CHAT_STORAGE_KEY);
      return [WELCOME_MESSAGE];
    }
    const valid = parsed.messages.filter(
      (m): m is ChatMsg =>
        Boolean(m) &&
        typeof m === "object" &&
        typeof (m as ChatMsg).id === "string" &&
        ((m as ChatMsg).role === "user" || (m as ChatMsg).role === "assistant") &&
        typeof (m as ChatMsg).content === "string" &&
        !(m as ChatMsg).id.startsWith("e-")
    );
    return valid.length ? valid.slice(-30) : [WELCOME_MESSAGE];
  } catch {
    return [WELCOME_MESSAGE];
  }
}

function saveStoredMessages(list: ChatMsg[]) {
  if (typeof window === "undefined") return;
  try {
    const clean = list
      .filter((m) => !m.id.startsWith("e-") && m.content !== BREAK_MESSAGE)
      .slice(-30)
      .map((m) => ({
        id: m.id,
        role: m.role,
        content: m.content,
      }));
    window.localStorage.setItem(
      CHAT_STORAGE_KEY,
      JSON.stringify({ savedAt: Date.now(), messages: clean })
    );
  } catch {
    // Ignore storage quota/private browsing errors
  }
}

const WELCOME_MESSAGE: ChatMsg = {
  id: "welcome",
  role: "assistant",
  content:
    "Hello! I'm **NIRVAAN**, **Chetan Prajapat**'s portfolio assistant. Ask me about his **projects**, **skills**, **website & content services**, or **hiring**.",
};

const HOVER_GREETINGS = [
  "Tell me something…",
  "Ask me about Chetan!",
  "Need a website?",
  "Say hi! 👋",
];

function ChatBuddy({
  size = 44,
  eyeOffset = { x: 0, y: 0 },
  blinking = false,
  excited = false,
  thinking = false,
  hovering = false,
  typing = false,
}: {
  size?: number;
  eyeOffset?: { x: number; y: number };
  blinking?: boolean;
  excited?: boolean;
  thinking?: boolean;
  hovering?: boolean;
  typing?: boolean;
}) {
  const uid = useId();
  const visorId = `${uid}-visor`;
  const glowId = `${uid}-glow`;
  const irisId = `${uid}-iris`;
  const hatId = `${uid}-hat`;
  const scarfId = `${uid}-scarf`;

  // Big clear eye & pupil parallax so cursor & typing tracking is unmistakable on laptop & phone
  const headX = eyeOffset.x * 0.42;
  const headY = eyeOffset.y * 0.34 + (typing ? 1.5 : 0);
  const headRotate = eyeOffset.x * 1.45;
  const leftEyeX = 19.5 + eyeOffset.x * 0.85;
  const leftEyeY = 26 + eyeOffset.y * 0.78;
  const rightEyeX = 36.5 + eyeOffset.x * 0.85;
  const rightEyeY = 26 + eyeOffset.y * 0.78;
  const pupilDx = eyeOffset.x * 0.62;
  const pupilDy = eyeOffset.y * 0.52;

  return (
    <motion.svg
      width={size}
      height={size}
      viewBox="0 -8 56 64"
      fill="none"
      aria-hidden="true"
      className="select-none overflow-visible"
      animate={
        excited
          ? { scale: [1, 1.15, 0.96, 1], rotate: [0, -8, 8, 0] }
          : thinking
            ? { y: [0, -1.8, 0], rotate: [-4, 4, -4] }
            : typing
              ? { y: [0, 1.8, 0], rotate: headRotate * 1.1, scale: 1.04 }
              : { x: headX, y: headY, rotate: headRotate, scale: hovering ? 1.05 : 1 }
      }
      transition={
        excited
          ? { duration: 0.48, ease: [0.16, 1, 0.3, 1] }
          : thinking
            ? { duration: 1.25, repeat: Infinity, ease: "easeInOut" }
            : typing
              ? { duration: 0.18, ease: "easeOut" }
              : { type: "spring", stiffness: 260, damping: 20, mass: 0.5 }
      }
    >
      <defs>
        <linearGradient id={visorId} x1="6" y1="6" x2="50" y2="50" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#17203d" />
          <stop offset="100%" stopColor="#090d1f" />
        </linearGradient>
        <linearGradient id={glowId} x1="8" y1="8" x2="48" y2="48" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#bae6fd" />
          <stop offset="50%" stopColor="#60a5fa" />
          <stop offset="100%" stopColor="#38bdf8" />
        </linearGradient>
        <linearGradient id={irisId} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#0ea5e9" />
          <stop offset="100%" stopColor="#6366f1" />
        </linearGradient>
        <linearGradient id={hatId} x1="12" y1="-6" x2="44" y2="14" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#ef4444" />
          <stop offset="60%" stopColor="#dc2626" />
          <stop offset="100%" stopColor="#991b1b" />
        </linearGradient>
        <linearGradient id={scarfId} x1="10" y1="42" x2="46" y2="52" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#ef4444" />
          <stop offset="50%" stopColor="#dc2626" />
          <stop offset="100%" stopColor="#0284c7" />
        </linearGradient>
      </defs>

      {/* Cozy Winter Scarf wrapped under the chin */}
      <g>
        {/* Scarf hanging tail */}
        <motion.path
          d="M36 45 L42 54 L35 55 L32 46 Z"
          fill="#dc2626"
          stroke="#7f1d1d"
          strokeWidth="0.8"
          animate={{ rotate: thinking || excited || typing ? [-5, 5, -5] : [-2, 2, -2] }}
          transition={{ duration: typing ? 0.5 : 2.8, repeat: Infinity, ease: "easeInOut" }}
          style={{ transformOrigin: "34px 46px" }}
        />
        <line x1="35" y1="51.2" x2="40" y2="50.5" stroke="#f8fafc" strokeWidth="1.8" strokeLinecap="round" />
        {/* Main scarf collar */}
        <rect
          x="13"
          y="41.5"
          width="30"
          height="7.5"
          rx="3.75"
          fill={`url(#${scarfId})`}
          stroke="#f8fafc"
          strokeWidth="1"
          strokeOpacity="0.5"
        />
        {/* Crisp white knitted stripe across scarf */}
        <line x1="18" y1="45.2" x2="23" y2="45.2" stroke="#f8fafc" strokeWidth="1.6" strokeLinecap="round" opacity="0.9" />
        <line x1="27" y1="45.2" x2="32" y2="45.2" stroke="#bae6fd" strokeWidth="1.6" strokeLinecap="round" opacity="0.9" />
      </g>

      {/* Wide rounded visor face with crisp frosty border */}
      <rect
        x="4"
        y="8"
        width="48"
        height="40"
        rx="20"
        fill={`url(#${visorId})`}
        stroke={`url(#${glowId})`}
        strokeWidth={hovering || excited || typing ? "2.1" : "1.7"}
        strokeOpacity={hovering || excited || typing ? 0.98 : 0.72}
      />

      {/* Cozy Red Winter Topi / Santa Beanie sitting on top of head */}
      <g>
        {/* Hat body swooping playfully to the right */}
        <path
          d="M11 11 C13 -4, 34 -7, 45 2 C48 4.5, 49 7, 46 9 L44 12 L12 12 Z"
          fill={`url(#${hatId})`}
          stroke="#7f1d1d"
          strokeWidth="0.9"
        />
        {/* Subtle frosty highlight curve on hat */}
        <path
          d="M17 6 C21 -1, 32 -1.5, 38 2"
          stroke="#fca5a5"
          strokeWidth="1.4"
          strokeLinecap="round"
          opacity="0.55"
        />
        {/* Fluffy white winter trim cuff */}
        <rect
          x="8.5"
          y="7.5"
          width="39"
          height="6.8"
          rx="3.4"
          fill="#f8fafc"
          stroke="#cbd5e1"
          strokeWidth="0.8"
        />
        {/* Bouncing fluffy pom-pom */}
        <motion.circle
          cx="47.5"
          cy="4.5"
          r="4.2"
          fill="#f8fafc"
          stroke="#bae6fd"
          strokeWidth="0.9"
          animate={
            excited || typing
              ? { y: [0, -2.5, 0], x: [0, 1, 0] }
              : { y: [0, -0.8, 0] }
          }
          transition={{ duration: typing ? 0.25 : excited ? 0.35 : 2.2, repeat: typing ? 0 : Infinity }}
        />
      </g>

      {/* Rosy cold-weather cheeks */}
      <ellipse
        cx="12.5"
        cy="34.5"
        rx="4"
        ry="2.3"
        fill="#fb7185"
        opacity={hovering || excited || typing ? 0.65 : 0.34}
        style={{ transition: "opacity 200ms ease" }}
      />
      <ellipse
        cx="43.5"
        cy="34.5"
        rx="4"
        ry="2.3"
        fill="#fb7185"
        opacity={hovering || excited || typing ? 0.65 : 0.34}
        style={{ transition: "opacity 200ms ease" }}
      />

      {/* Eyes */}
      {excited ? (
        <>
          <path
            d={`M${leftEyeX - 5} ${leftEyeY + 2} Q${leftEyeX} ${leftEyeY - 5.2} ${leftEyeX + 5} ${leftEyeY + 2}`}
            stroke="#e0f2fe"
            strokeWidth="3.2"
            strokeLinecap="round"
            fill="none"
          />
          <path
            d={`M${rightEyeX - 5} ${rightEyeY + 2} Q${rightEyeX} ${rightEyeY - 5.2} ${rightEyeX + 5} ${rightEyeY + 2}`}
            stroke="#e0f2fe"
            strokeWidth="3.2"
            strokeLinecap="round"
            fill="none"
          />
        </>
      ) : blinking ? (
        <>
          <line
            x1={leftEyeX - 5}
            y1={leftEyeY}
            x2={leftEyeX + 5}
            y2={leftEyeY}
            stroke="#e0f2fe"
            strokeWidth="2.8"
            strokeLinecap="round"
          />
          <line
            x1={rightEyeX - 5}
            y1={rightEyeY}
            x2={rightEyeX + 5}
            y2={rightEyeY}
            stroke="#e0f2fe"
            strokeWidth="2.8"
            strokeLinecap="round"
          />
        </>
      ) : (
        <>
          {[
            { ex: leftEyeX, ey: leftEyeY },
            { ex: rightEyeX, ey: rightEyeY },
          ].map(({ ex, ey }, idx) => (
            <motion.g
              key={idx}
              animate={
                thinking
                  ? { x: [-2.4, 2.4, -2.4], y: [0, -1, 0] }
                  : { x: 0, y: 0 }
              }
              transition={
                thinking
                  ? { duration: 1.15, repeat: Infinity, ease: "easeInOut" }
                  : { duration: 0.2 }
              }
            >
              <ellipse
                cx={ex}
                cy={ey}
                rx={hovering || typing ? 6.4 : 6.0}
                ry={thinking ? 5.2 : hovering || typing ? 6.9 : 6.4}
                fill="#f8fafc"
                style={{ transition: "rx 160ms ease, ry 160ms ease" }}
              />
              <circle
                cx={ex + pupilDx * 0.85}
                cy={ey + pupilDy * 0.85}
                r="3.45"
                fill={`url(#${irisId})`}
              />
              <circle
                cx={ex + pupilDx}
                cy={ey + pupilDy}
                r="2.15"
                fill="#090915"
              />
              <circle
                cx={ex + pupilDx - 1.1}
                cy={ey + pupilDy - 1.2}
                r="1.05"
                fill="#ffffff"
              />
            </motion.g>
          ))}
        </>
      )}

      {/* Expressive mouth */}
      {excited ? (
        <path
          d="M22.5 35.8 Q28 42.2 33.5 35.8"
          stroke="#e0f2fe"
          strokeWidth="2.6"
          strokeLinecap="round"
          fill="none"
        />
      ) : thinking ? (
        <circle cx="28" cy="37.4" r="2.3" fill="#bae6fd" />
      ) : hovering || typing ? (
        <path
          d="M23 36.2 Q28 40.6 33 36.2"
          stroke="#e0f2fe"
          strokeWidth="2.4"
          strokeLinecap="round"
          fill="none"
        />
      ) : (
        <path
          d="M24 36.6 Q28 39.4 32 36.6"
          stroke="#bae6fd"
          strokeWidth="2.2"
          strokeLinecap="round"
          fill="none"
        />
      )}
    </motion.svg>
  );
}

const INLINE_TOKEN_RE =
  /(\*\*[^*\n]+\*\*|__[^_\n]+__|`[^`\n]+`|\*(?!\s)[^*\n]+(?<!\s)\*|https?:\/\/[^\s)>,]+|[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}|(?<![/\w])\/(?:contact|projects|apps|freelance|about|resume|arcade|race|blog)(?![\w/-]))/g;

function renderInline(text: string, keyPrefix: string) {
  const parts = text.split(INLINE_TOKEN_RE);
  return parts.map((part, idx) => {
    if (!part) return null;
    const key = `${keyPrefix}-${idx}`;

    if (
      (part.startsWith("**") && part.endsWith("**")) ||
      (part.startsWith("__") && part.endsWith("__"))
    ) {
      return (
        <strong
          key={key}
          className="font-semibold text-ink dark:text-white"
        >
          {part.slice(2, -2)}
        </strong>
      );
    }

    if (part.startsWith("*") && part.endsWith("*") && part.length > 2) {
      return (
        <em key={key} className="italic text-ink/90 dark:text-white/90">
          {part.slice(1, -1)}
        </em>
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

    if (/^https?:\/\//i.test(part)) {
      const cleanUrl = part.replace(/[.,;!?]+$/, "");
      const trailing = part.slice(cleanUrl.length);
      return (
        <span key={key}>
          <a
            href={cleanUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="font-medium text-violet-600 underline decoration-violet-500/40 underline-offset-2 transition-colors hover:text-indigo-600 dark:text-sky-300 dark:decoration-sky-300/40"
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
          className="font-medium text-violet-600 underline decoration-violet-500/40 underline-offset-2 transition-colors hover:text-indigo-600 dark:text-sky-300 dark:decoration-sky-300/40"
        >
          {part}
        </a>
      );
    }

    if (/^\/(?:contact|projects|apps|freelance|about|resume|arcade|race|blog)$/i.test(part)) {
      return (
        <a
          key={key}
          href={part}
          className="inline-flex items-center rounded-md border border-violet-500/20 bg-violet-500/[0.08] px-1.5 py-0.5 text-[0.76rem] font-medium text-violet-700 transition-colors hover:bg-violet-500/15 dark:border-violet-400/25 dark:bg-violet-400/12 dark:text-violet-200"
        >
          {part}
        </a>
      );
    }

    return <span key={key}>{part}</span>;
  });
}

function RichMessage({ content }: { content: string }) {
  const lines = content.replace(/\r\n/g, "\n").split("\n");
  const blocks: Array<
    | { type: "p"; lines: string[] }
    | { type: "ul"; items: string[] }
    | { type: "ol"; items: string[] }
    | { type: "h"; text: string }
  > = [];

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) continue;

    const headingMatch = line.match(/^#{1,3}\s+(.+)$/);
    if (headingMatch?.[1]) {
      blocks.push({ type: "h", text: headingMatch[1] });
      continue;
    }

    const bulletMatch = line.match(/^(?:•|\*|-)\s+(.+)$/);
    if (bulletMatch?.[1]) {
      const prev = blocks[blocks.length - 1];
      if (prev && prev.type === "ul") {
        prev.items.push(bulletMatch[1]);
      } else {
        blocks.push({ type: "ul", items: [bulletMatch[1]] });
      }
      continue;
    }

    const numMatch = line.match(/^\d+[.)]\s+(.+)$/);
    if (numMatch?.[1]) {
      const prev = blocks[blocks.length - 1];
      if (prev && prev.type === "ol") {
        prev.items.push(numMatch[1]);
      } else {
        blocks.push({ type: "ol", items: [numMatch[1]] });
      }
      continue;
    }

    const prev = blocks[blocks.length - 1];
    if (prev && prev.type === "p") {
      prev.lines.push(line);
    } else {
      blocks.push({ type: "p", lines: [line] });
    }
  }

  return (
    <div className="space-y-3 text-[0.855rem] leading-[1.7] tracking-[-0.005em] text-ink/90 dark:text-white/92">
      {blocks.map((block, bIdx) => {
        if (block.type === "h") {
          return (
            <p
              key={`b-${bIdx}`}
              className="pt-0.5 text-[0.8rem] font-semibold uppercase tracking-[0.04em] text-sky-700 dark:text-sky-300"
            >
              {renderInline(block.text, `h-${bIdx}`)}
            </p>
          );
        }

        if (block.type === "ul") {
          return (
            <ul key={`b-${bIdx}`} className="space-y-2 pl-0.5">
              {block.items.map((item, iIdx) => (
                <li key={`li-${bIdx}-${iIdx}`} className="flex items-start gap-2.5">
                  <span
                    aria-hidden="true"
                    className="mt-[0.55rem] size-1.5 shrink-0 rotate-45 rounded-[1px] bg-gradient-to-br from-sky-400 to-indigo-500"
                  />
                  <span className="min-w-0 flex-1">
                    {renderInline(item, `ul-${bIdx}-${iIdx}`)}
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
                  <span className="mt-0.5 grid size-5 shrink-0 place-items-center rounded-md border border-sky-400/30 bg-sky-500/10 font-mono text-[0.65rem] font-bold text-sky-700 dark:border-sky-300/25 dark:bg-sky-400/15 dark:text-sky-200">
                    {iIdx + 1}
                  </span>
                  <span className="min-w-0 flex-1">
                    {renderInline(item, `ol-${bIdx}-${iIdx}`)}
                  </span>
                </li>
              ))}
            </ol>
          );
        }

        return (
          <p key={`b-${bIdx}`} className="space-y-1.5 break-words">
            {block.lines.map((l, lIdx) => (
              <span key={`p-${bIdx}-${lIdx}`} className={lIdx > 0 ? "block pt-1" : "block"}>
                {renderInline(l, `p-${bIdx}-${lIdx}`)}
              </span>
            ))}
          </p>
        );
      })}
    </div>
  );
}

function LeadCaptureCard({
  onSubmitted,
  onDismiss,
}: {
  onSubmitted: (name: string) => void;
  onDismiss: () => void;
}) {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [projectType, setProjectType] = useState<string>(PROJECT_TYPES[0]);
  const [budget, setBudget] = useState("");
  const [details, setDetails] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [errMsg, setErrMsg] = useState<string | null>(null);
  const [doneName, setDoneName] = useState<string | null>(null);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    const cleanName = name.trim();
    const cleanEmail = email.trim();
    const cleanPhone = phone.trim();
    const cleanDetails = details.trim();

    if (!cleanName || cleanName.length < 2) {
      setErrMsg("Please enter your name.");
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      setErrMsg("Please enter a valid email address.");
      return;
    }
    if (!cleanDetails || cleanDetails.length < 5) {
      setErrMsg("Please share a brief idea about your project.");
      return;
    }

    setErrMsg(null);
    setSubmitting(true);
    try {
      if (!isFirebaseConfigured) {
        setErrMsg("Form offline hai — please email contact.chetanprajapat@gmail.com.");
        return;
      }

      const payload: {
        name: string;
        email: string;
        phone?: string;
        purpose: string;
        budget?: string;
        message: string;
      } = {
        name: cleanName,
        email: cleanEmail,
        purpose: `${projectType} (via NIRVAAN)`,
        message: cleanDetails,
      };
      if (cleanPhone) payload.phone = cleanPhone;
      if (budget) payload.budget = budget;

      const ok = await submitMessage(payload);
      if (!ok) {
        setErrMsg("Submit nahi ho paaya — please use /contact or email directly.");
        return;
      }
      setDoneName(cleanName);
      onSubmitted(cleanName);
    } catch {
      setErrMsg("Submit failed — please try /contact or contact.chetanprajapat@gmail.com.");
    } finally {
      setSubmitting(false);
    }
  }

  if (doneName) {
    return (
      <div className="mt-2 rounded-2xl border border-emerald-500/30 bg-emerald-500/[0.08] p-3.5 text-[0.8rem] text-ink dark:border-emerald-400/30 dark:bg-emerald-500/10 dark:text-white">
        <div className="flex items-start gap-2.5">
          <CheckCircle2 className="mt-0.5 size-4.5 shrink-0 text-emerald-600 dark:text-emerald-400" />
          <div className="min-w-0 space-y-1">
            <p className="font-semibold">Inquiry received, {doneName}!</p>
            <p className="text-[0.75rem] leading-relaxed text-ink-soft dark:text-white/75">
              Aapki details directly Chetan ke admin inbox me save ho gayi hain. Wo jald hi aapse email/phone par contact karenge.
            </p>
          </div>
        </div>
      </div>
    );
  }

  const fieldCls =
    "w-full rounded-lg border border-ink/12 bg-white px-2.5 py-2 text-[0.82rem] sm:text-[0.76rem] text-ink outline-none transition-colors placeholder:text-ink-soft/55 focus:border-violet-500/70 dark:border-white/12 dark:bg-[#0e0c1a] dark:text-white dark:focus:border-violet-400/70";

  return (
    <form
      onSubmit={(e) => void handleSubmit(e)}
      className="mt-2 space-y-2 rounded-2xl border border-violet-500/25 bg-white/95 p-3 shadow-[0_8px_24px_-12px_rgba(99,102,241,0.22)] dark:border-violet-400/25 dark:bg-[#171528]/95"
    >
      <div className="flex items-center justify-between gap-2 pb-0.5">
        <p className="text-[0.74rem] font-semibold tracking-tight text-violet-700 dark:text-violet-300">
          Quick Project Inquiry
        </p>
        <button
          type="button"
          onClick={onDismiss}
          className="cursor-pointer rounded px-1.5 py-0.5 text-[0.68rem] text-ink-soft transition-colors hover:bg-ink/5 hover:text-ink dark:hover:bg-white/10"
        >
          Hide
        </button>
      </div>

      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
        <input
          type="text"
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="Your name *"
          maxLength={80}
          className={fieldCls}
        />
        <input
          type="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="Email address *"
          maxLength={120}
          className={fieldCls}
        />
      </div>

      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
        <input
          type="tel"
          value={phone}
          onChange={(e) => setPhone(e.target.value)}
          placeholder="Phone / WhatsApp (opt.)"
          maxLength={24}
          className={fieldCls}
        />
        <select
          value={projectType}
          onChange={(e) => setProjectType(e.target.value)}
          aria-label="Project type"
          className={fieldCls}
        >
          {PROJECT_TYPES.map((t) => (
            <option key={t} value={t}>
              {t}
            </option>
          ))}
        </select>
      </div>

      <select
        value={budget}
        onChange={(e) => setBudget(e.target.value)}
        aria-label="Estimated budget"
        className={fieldCls}
      >
        <option value="">Budget range (optional)</option>
        {BUDGET_OPTIONS.map((b) => (
          <option key={b} value={b}>
            {b}
          </option>
        ))}
      </select>

      <textarea
        value={details}
        onChange={(e) => setDetails(e.target.value)}
        placeholder="Briefly describe your website, app, or role requirement… *"
        rows={2}
        maxLength={600}
        className={cn(fieldCls, "resize-none")}
      />

      {errMsg ? (
        <p className="text-[0.71rem] font-medium text-rose-600 dark:text-rose-400">
          {errMsg}
        </p>
      ) : null}

      <div className="flex items-center justify-between gap-2 pt-0.5">
        <a
          href="/contact"
          className="text-[0.7rem] font-medium text-ink-soft underline decoration-ink/25 underline-offset-2 transition-colors hover:text-ink dark:text-white/65 dark:hover:text-white"
        >
          Full /contact form
        </a>
        <button
          type="submit"
          disabled={submitting}
          className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-gradient-to-r from-violet-600 via-indigo-600 to-sky-500 px-3 py-1.5 text-[0.74rem] font-semibold text-white shadow-xs transition-all hover:brightness-105 disabled:cursor-not-allowed disabled:opacity-60"
        >
          {submitting ? (
            <>
              <Loader2 className="size-3.5 animate-spin" /> Sending…
            </>
          ) : (
            <>
              <Send className="size-3" /> Send Inquiry
            </>
          )}
        </button>
      </div>
    </form>
  );
}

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
  const [waitPhase, setWaitPhase] = useState<"typing" | "slow" | "retry">("typing");
  const [messages, setMessages] = useState<ChatMsg[]>([WELCOME_MESSAGE]);
  const hydratedRef = useRef(false);
  const sessionRef = useRef<StoredSessionState | null>(null);

  function ensureSession(): StoredSessionState {
    if (sessionRef.current) return sessionRef.current;
    const restored = loadStoredSessionState();
    if (restored) {
      sessionRef.current = restored;
      return restored;
    }
    const deviceId = getOrCreateDeviceId();
    const startedAt = Date.now();
    const fresh: StoredSessionState = {
      sessionId: createChatSessionId(deviceId, startedAt),
      deviceId,
      startedAt,
      page: typeof window !== "undefined" ? window.location.pathname : "/",
      leadOpened: false,
      leadSubmitted: false,
      turns: [],
    };
    sessionRef.current = fresh;
    return fresh;
  }

  function recordChatTurn(
    userText: string,
    userTs: number,
    assistantText: string,
    mode: ChatReplyMode,
    meta?: ChatSessionMeta | undefined,
    leadOpenedFlag?: boolean | undefined,
    leadSubmittedFlag?: boolean | undefined,
    explicitVisitorName?: string | undefined
  ) {
    const s = ensureSession();
    if (meta?.ip) s.ip = meta.ip;
    if (meta?.city) s.city = meta.city;
    if (meta?.country) s.country = meta.country;
    if (leadOpenedFlag) s.leadOpened = true;
    if (leadSubmittedFlag) s.leadSubmitted = true;

    // Prefer explicit inquiry form name; otherwise auto-detect self-introduction
    if (explicitVisitorName?.trim()) {
      s.visitorName = explicitVisitorName.trim().slice(0, 48);
    } else if (!s.visitorName && userText) {
      const guessed = extractVisitorName(userText);
      if (guessed) s.visitorName = guessed;
    }

    const nowTs = Date.now();
    if (userText) {
      s.turns.push({ role: "user", text: userText, ts: userTs });
    }
    if (assistantText) {
      s.turns.push({ role: "assistant", text: assistantText, ts: nowTs, mode });
    }
    s.turns = s.turns.slice(-40);
    saveStoredSessionState(s);

    // Strictly fire-and-forget: never blocks UI or waits on Firestore
    void saveChatSessionSnapshot({
      sessionId: s.sessionId,
      deviceId: s.deviceId,
      ...(s.visitorName ? { visitorName: s.visitorName } : {}),
      startedAt: s.startedAt,
      page: s.page,
      ...(s.ip ? { ip: s.ip } : {}),
      ...(s.city ? { city: s.city } : {}),
      ...(s.country ? { country: s.country } : {}),
      leadOpened: s.leadOpened,
      leadSubmitted: s.leadSubmitted,
      messages: s.turns,
    });
  }

  // Restore temporary 1-hour chat memory on client mount
  useEffect(() => {
    const restored = loadStoredMessages();
    if (restored.length > 1) {
      setMessages(restored);
    }
    sessionRef.current = loadStoredSessionState();
    hydratedRef.current = true;
  }, []);

  // Persist conversation for 1 hour (auto-clears after 60 min inactivity or New Chat)
  useEffect(() => {
    if (!hydratedRef.current) return;
    if (messages.length <= 1) return;
    saveStoredMessages(messages);
  }, [messages]);

  // Periodically expire stale 1-hour memory when chat is reopened
  useEffect(() => {
    if (!open || !hydratedRef.current) return;
    try {
      const raw = window.localStorage.getItem(CHAT_STORAGE_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw) as { savedAt?: number };
      if (
        typeof parsed.savedAt === "number" &&
        Date.now() - parsed.savedAt > CHAT_MEMORY_TTL_MS
      ) {
        window.localStorage.removeItem(CHAT_STORAGE_KEY);
        window.localStorage.removeItem(CHAT_SESSION_KEY);
        sessionRef.current = null;
        setMessages([WELCOME_MESSAGE]);
      }
    } catch {
      // ignore
    }
  }, [open]);

  // Mascot interactivity (blink, pointer & typing eye tracking, mobile idle look, wink)
  const [hovering, setHovering] = useState(false);
  const [blinking, setBlinking] = useState(false);
  const [excited, setExcited] = useState(false);
  const [inputFocused, setInputFocused] = useState(false);
  const [typingPulse, setTypingPulse] = useState(false);
  const [greetingIdx, setGreetingIdx] = useState(0);
  const [eyeOffset, setEyeOffset] = useState({ x: 0, y: 0 });

  const scrollRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const fabRef = useRef<HTMLButtonElement>(null);
  const headerBuddyRef = useRef<HTMLButtonElement>(null);
  const winkTimerRef = useRef<number | null>(null);
  const typingTimerRef = useRef<number | null>(null);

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

  // Natural idle blinking
  useEffect(() => {
    let blinkTimeout: number | undefined;
    let openTimeout: number | undefined;
    const scheduleBlink = () => {
      const wait = 2800 + Math.random() * 2800;
      blinkTimeout = window.setTimeout(() => {
        setBlinking(true);
        openTimeout = window.setTimeout(() => {
          setBlinking(false);
          scheduleBlink();
        }, 145);
      }, wait);
    };
    scheduleBlink();
    return () => {
      if (blinkTimeout) window.clearTimeout(blinkTimeout);
      if (openTimeout) window.clearTimeout(openTimeout);
      if (winkTimerRef.current) window.clearTimeout(winkTimerRef.current);
      if (typingTimerRef.current) window.clearTimeout(typingTimerRef.current);
    };
  }, []);

  // Typing eye-tracking: works identically on mobile keyboards & desktop!
  useEffect(() => {
    if (!open || !inputFocused) return;
    const progress = Math.min(1, input.length / 26);
    setEyeOffset({
      x: -2.4 + progress * 4.8,
      y: 2.8,
    });
  }, [open, inputFocused, input.length]);

  // Lively idle glance animation for mobile/touch users (no mouse pointer)
  useEffect(() => {
    const finePointer = window.matchMedia?.("(pointer: fine)").matches ?? false;
    if (finePointer || inputFocused || busy) return undefined;
    const glances = [
      { x: 0, y: 0 },
      { x: 2.6, y: -0.6 },
      { x: -2.6, y: 0.4 },
      { x: 1.4, y: 2.0 },
      { x: 0, y: -1.1 },
    ];
    let idx = 0;
    const interval = window.setInterval(() => {
      idx = (idx + 1) % glances.length;
      const g = glances[idx];
      if (g) setEyeOffset(g);
    }, 2400);
    return () => window.clearInterval(interval);
  }, [inputFocused, busy]);

  // Live full-screen eye tracking toward pointer (when not actively typing)
  useEffect(() => {
    if (inputFocused) return undefined;
    const finePointer = window.matchMedia?.("(pointer: fine)").matches ?? false;
    if (!finePointer) return undefined;

    let raf = 0;
    const onMove = (e: PointerEvent) => {
      if (raf) return;
      raf = window.requestAnimationFrame(() => {
        raf = 0;
        const el = open ? headerBuddyRef.current : fabRef.current;
        if (!el) return;
        const rect = el.getBoundingClientRect();
        const cx = rect.left + rect.width / 2;
        const cy = rect.top + rect.height / 2;
        const dx = e.clientX - cx;
        const dy = e.clientY - cy;
        const dist = Math.hypot(dx, dy);
        if (dist < 1) {
          setEyeOffset({ x: 0, y: 0 });
          return;
        }
        const strength = Math.min(1, dist / 65);
        setEyeOffset({
          x: (dx / dist) * 4.5 * strength,
          y: (dy / dist) * 3.3 * strength,
        });
      });
    };

    const onLeave = () => setEyeOffset({ x: 0, y: 0 });

    window.addEventListener("pointermove", onMove, { passive: true });
    window.addEventListener("pointerleave", onLeave);
    return () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerleave", onLeave);
      if (raf) window.cancelAnimationFrame(raf);
    };
  }, [open]);

  function triggerExcited() {
    setExcited(true);
    if (winkTimerRef.current) window.clearTimeout(winkTimerRef.current);
    winkTimerRef.current = window.setTimeout(() => setExcited(false), 520);
  }

  async function sendText(raw: string, replaceErrorId?: string) {
    const text = raw.trim();
    if (!text || busy) return;

    const baseMessages = replaceErrorId
      ? messages.filter((m) => m.id !== replaceErrorId)
      : messages;

    const userTs = Date.now();
    const nextHistory = replaceErrorId
      ? baseMessages
      : [
          ...baseMessages,
          {
            id: `u-${userTs}`,
            role: "user" as const,
            content: text,
          },
        ];

    setMessages(nextHistory);
    if (!replaceErrorId) setInput("");
    setBusy(true);
    setWaitPhase("typing");

    const slowTimer = window.setTimeout(() => setWaitPhase("slow"), 6000);

    // Strip welcome & error/break bubbles so the model never mimics failed replies
    const payloadMessages = nextHistory
      .filter(
        (m) =>
          m.id !== "welcome" &&
          !m.id.startsWith("e-") &&
          m.content !== BREAK_MESSAGE
      )
      .slice(-14)
      .map(({ role, content }) => ({ role, content }));

    const requestBody = JSON.stringify({
      mode: "public",
      messages: payloadMessages,
      portfolioContext: portfolioContext.slice(0, 1400),
    });

    const postOnce = async (endpoint: string, timeoutMs: number) => {
      const controller = new AbortController();
      const timer = window.setTimeout(() => controller.abort(), timeoutMs);
      try {
        return await fetch(endpoint, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          signal: controller.signal,
          body: requestBody,
        });
      } finally {
        window.clearTimeout(timer);
      }
    };

    try {
      let resp: Response | null = null;

      // Pass 1 across canonical endpoints, then 1 automatic retry for slow/transient hiccups
      for (let pass = 0; pass < 2 && !resp; pass++) {
        if (pass === 1) {
          setWaitPhase("retry");
          await new Promise((r) => window.setTimeout(r, 750));
        }
        for (const endpoint of CHAT_ENDPOINTS) {
          try {
            const attempt = await postOnce(endpoint, pass === 0 ? 14000 : 18000);
            if (
              pass === 0 &&
              (attempt.status === 502 ||
                attempt.status === 503 ||
                attempt.status === 504)
            ) {
              continue;
            }
            resp = attempt;
            break;
          } catch {
            // Try next endpoint or silent retry on slow mobile network
          }
        }
      }

      if (!resp) {
        throw new Error("All chat endpoints unreachable");
      }

      const data = (await resp.json().catch(() => ({}))) as {
        reply?: string;
        openLeadForm?: boolean;
        error?: string;
        meta?: ChatSessionMeta;
      };

      const wantLeadForm = Boolean(data.openLeadForm) || LEAD_INTENT_RE.test(text);
      const replyText = data.reply;
      if (!resp.ok || !replyText) {
        const local = buildLocalFallback(text);
        const finalReply = local ?? data.error ?? BREAK_MESSAGE;
        setMessages((prev) => [
          ...prev,
          {
            id: local ? `a-${Date.now()}` : `e-${Date.now()}`,
            role: "assistant",
            content: finalReply,
            ...(wantLeadForm ? { showLeadForm: true } : {}),
            ...(!local ? { retryText: text } : {}),
          },
        ]);
        recordChatTurn(
          replaceErrorId ? "" : text,
          userTs,
          finalReply,
          local ? "local" : "fallback",
          data.meta,
          wantLeadForm
        );
        return;
      }

      setMessages((prev) => [
        ...prev,
        {
          id: `a-${Date.now()}`,
          role: "assistant",
          content: replyText,
          ...(wantLeadForm ? { showLeadForm: true } : {}),
        },
      ]);
      recordChatTurn(
        replaceErrorId ? "" : text,
        userTs,
        replyText,
        data.meta?.mode === "fallback" ? "fallback" : "live",
        data.meta,
        wantLeadForm
      );
      triggerExcited();
    } catch {
      const wantLeadForm = LEAD_INTENT_RE.test(text);
      const local = buildLocalFallback(text);
      const finalReply = wantLeadForm
        ? "Aap neeche diya gaya **Quick Project Inquiry** form fill kar dijiye — aapki details seedha Chetan ke inbox me save ho jayengi, ya email karein: contact.chetanprajapat@gmail.com"
        : (local ?? BREAK_MESSAGE);
      setMessages((prev) => [
        ...prev,
        {
          id: local || wantLeadForm ? `a-${Date.now()}` : `e-${Date.now()}`,
          role: "assistant",
          content: finalReply,
          ...(wantLeadForm ? { showLeadForm: true } : {}),
          ...(!local && !wantLeadForm ? { retryText: text } : {}),
        },
      ]);
      recordChatTurn(
        replaceErrorId ? "" : text,
        userTs,
        finalReply,
        "local",
        undefined,
        wantLeadForm
      );
    } finally {
      window.clearTimeout(slowTimer);
      setBusy(false);
      setWaitPhase("typing");
    }
  }

  function resetChat() {
    setMessages([WELCOME_MESSAGE]);
    setInput("");
    sessionRef.current = null;
    try {
      window.localStorage.removeItem(CHAT_STORAGE_KEY);
      window.localStorage.removeItem(CHAT_SESSION_KEY);
    } catch {
      // ignore
    }
  }

  const showStarters = messages.length === 1 && !busy;

  return (
    <>
      {/* Floating Chat Panel */}
      <AnimatePresence>
        {open ? (
          <motion.section
            role="dialog"
            aria-label="NIRVAAN Assistant"
            data-lenis-prevent=""
            data-lenis-prevent-wheel=""
            data-lenis-prevent-touch=""
            onWheel={(e) => e.stopPropagation()}
            onTouchMove={(e) => e.stopPropagation()}
            initial={{ opacity: 0, y: 16, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 12, scale: 0.96 }}
            transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
            className="fixed inset-x-3 bottom-20 z-[90] flex max-h-[72dvh] flex-col overflow-hidden overscroll-contain rounded-[1.35rem] border border-sky-300/45 bg-white/95 shadow-[0_24px_60px_-18px_rgba(14,165,233,0.22),0_12px_30px_-16px_rgba(15,23,42,0.24)] backdrop-blur-xl sm:inset-x-auto sm:bottom-22 sm:left-6 sm:h-[31rem] sm:w-[24rem] dark:border-sky-300/22 dark:bg-[#0d1324]/95 dark:shadow-[0_28px_70px_-16px_rgba(0,0,0,0.85),0_0_32px_-10px_rgba(56,189,248,0.28)]"
          >
            {/* Frosty ice hairline accent */}
            <span
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-0 top-0 h-[3px] bg-gradient-to-r from-sky-300 via-white to-cyan-400"
            />

            {/* Header */}
            <div className="relative flex items-center justify-between gap-2 overflow-hidden border-b border-sky-200/60 bg-gradient-to-r from-sky-50/80 via-white/60 to-indigo-50/60 px-4 py-3 dark:border-sky-300/15 dark:from-sky-950/50 dark:via-[#0f172a]/50 dark:to-indigo-950/35">
              <div className="flex min-w-0 items-center gap-2.5">
                <button
                  ref={headerBuddyRef}
                  type="button"
                  onClick={triggerExcited}
                  aria-label="NIRVAAN mascot"
                  className="relative grid size-11 shrink-0 cursor-pointer place-items-center rounded-full border border-sky-300/45 bg-white shadow-xs transition-transform active:scale-95 dark:border-sky-300/25 dark:bg-[#131b31]"
                >
                  <ChatBuddy
                    size={40}
                    eyeOffset={eyeOffset}
                    blinking={blinking}
                    excited={excited}
                    thinking={busy}
                    hovering={open}
                    typing={typingPulse}
                  />
                  <span className="absolute bottom-0 right-0 size-2.5 rounded-full border-2 border-white bg-emerald-400 dark:border-[#0d1324]" />
                </button>
                <div className="min-w-0">
                  <p className="truncate text-[0.9rem] font-semibold leading-tight text-ink">
                    NIRVAAN
                  </p>
                  <p className="truncate text-[0.68rem] text-ink-soft">
                    {busy
                      ? waitPhase === "retry"
                        ? "Reconnecting…"
                        : waitPhase === "slow"
                          ? "Slow network · working…"
                          : "Typing reply…"
                      : typingPulse
                        ? "Watching you type…"
                        : "❄ Winter Edition · Online"}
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

            {/* Messages (isolated from page Lenis / scroll chaining + sleek thin scrollbar) */}
            <div
              ref={scrollRef}
              data-lenis-prevent=""
              data-lenis-prevent-wheel=""
              data-lenis-prevent-touch=""
              onWheel={(e) => e.stopPropagation()}
              onTouchMove={(e) => e.stopPropagation()}
              className="flex-1 space-y-3 overflow-y-auto overscroll-contain px-4 py-3.5 [scrollbar-width:thin] [scrollbar-color:rgba(139,92,246,0.35)_transparent] [&::-webkit-scrollbar]:w-1.5 [&::-webkit-scrollbar-track]:bg-transparent [&::-webkit-scrollbar-thumb]:rounded-full [&::-webkit-scrollbar-thumb]:bg-violet-500/30 hover:[&::-webkit-scrollbar-thumb]:bg-violet-500/50"
            >
              {messages.map((m) => {
                const isUser = m.role === "user";
                return (
                  <div
                    key={m.id}
                    className={cn(
                      "flex flex-col",
                      isUser ? "items-end" : "items-start"
                    )}
                  >
                    <div
                      className={cn(
                        "break-words rounded-2xl",
                        isUser
                          ? "max-w-[82%] whitespace-pre-wrap rounded-br-sm bg-gradient-to-br from-sky-600 via-indigo-600 to-violet-600 px-3.5 py-2.5 text-[0.84rem] leading-relaxed text-white shadow-sm"
                          : "max-w-[92%] rounded-bl-sm border border-sky-200/80 border-l-2 border-l-sky-400/75 bg-white/95 px-4 py-3 text-ink shadow-[0_4px_14px_-8px_rgba(14,165,233,0.22)] dark:border-sky-300/18 dark:border-l-sky-400/70 dark:bg-white/[0.055]"
                      )}
                    >
                      {isUser ? m.content : <RichMessage content={m.content} />}
                      {!isUser && m.retryText ? (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => {
                            if (m.retryText) void sendText(m.retryText, m.id);
                          }}
                          className="mt-2 inline-flex cursor-pointer items-center gap-1 rounded-full border border-violet-500/25 bg-violet-500/[0.08] px-2.5 py-1 text-[0.7rem] font-medium text-violet-700 transition-colors hover:bg-violet-500/15 disabled:opacity-50 dark:border-violet-400/30 dark:bg-violet-400/10 dark:text-violet-200"
                        >
                          <RotateCcw className="size-3" /> Retry
                        </button>
                      ) : null}
                    </div>
                    {!isUser && m.showLeadForm ? (
                      <div className="w-full max-w-[96%]">
                        <LeadCaptureCard
                          onDismiss={() =>
                            setMessages((prev) =>
                              prev.map((item) =>
                                item.id === m.id
                                  ? {
                                      id: item.id,
                                      role: item.role,
                                      content: item.content,
                                    }
                                  : item
                              )
                            )
                          }
                          onSubmitted={(leadName) => {
                            const ack = `Thank you **${leadName}**! Aapki project inquiry Chetan ke inbox me pahunch gayi hai. Agar koi urgent update ho to direct email karein: contact.chetanprajapat@gmail.com`;
                            setMessages((prev) => [
                              ...prev,
                              {
                                id: `lead-ok-${Date.now()}`,
                                role: "assistant",
                                content: ack,
                              },
                            ]);
                            recordChatTurn("", Date.now(), ack, "local", undefined, true, true, leadName);
                          }}
                        />
                      </div>
                    ) : null}
                  </div>
                );
              })}

              {busy ? (
                <div className="flex justify-start">
                  <div className="flex items-center gap-2 rounded-2xl rounded-bl-sm border border-ink/8 bg-paper-tint px-3.5 py-2 dark:border-white/10 dark:bg-white/[0.06]">
                    <TypingDots />
                    {waitPhase !== "typing" ? (
                      <span className="text-[0.7rem] text-ink-soft">
                        {waitPhase === "retry"
                          ? "Reconnecting…"
                          : "Slow net · still working…"}
                      </span>
                    ) : null}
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
                onFocus={() => setInputFocused(true)}
                onBlur={() => {
                  setInputFocused(false);
                  setTypingPulse(false);
                }}
                onChange={(e) => {
                  setInput(e.target.value);
                  setTypingPulse(true);
                  if (typingTimerRef.current) window.clearTimeout(typingTimerRef.current);
                  typingTimerRef.current = window.setTimeout(() => setTypingPulse(false), 180);
                }}
                placeholder="Ask about Chetan's work…"
                maxLength={500}
                className="h-10 min-w-0 flex-1 rounded-xl border border-sky-300/45 bg-white px-3 text-[0.9rem] sm:text-[0.83rem] text-ink outline-none transition-colors placeholder:text-ink-soft/55 focus:border-sky-500/80 dark:border-sky-300/20 dark:bg-[#0a1020] dark:focus:border-sky-400/75"
              />
              <button
                type="submit"
                disabled={busy || !input.trim()}
                aria-label="Send message"
                className="grid size-10 shrink-0 cursor-pointer place-items-center rounded-xl bg-gradient-to-br from-sky-500 via-indigo-600 to-violet-600 text-white shadow-sm transition-all hover:brightness-105 disabled:cursor-not-allowed disabled:opacity-45"
              >
                <Send className="size-4" strokeWidth={2} />
              </button>
            </form>
          </motion.section>
        ) : null}
      </AnimatePresence>

      {/* Clean Circular Character Launcher + Hover Bubble (bottom-left) */}
      <div
        className="fixed bottom-5 left-4 z-[90] flex items-center gap-2.5 sm:bottom-6 sm:left-6"
        onMouseEnter={() => {
          setHovering(true);
          setGreetingIdx((i) => (i + 1) % HOVER_GREETINGS.length);
        }}
        onMouseLeave={() => setHovering(false)}
      >
        <motion.button
          ref={fabRef}
          type="button"
          animate={open ? { y: 0 } : { y: [0, -3, 0] }}
          transition={
            open
              ? { duration: 0.2 }
              : { duration: 3.2, repeat: Infinity, ease: "easeInOut" }
          }
          whileTap={{ scale: 0.88 }}
          whileHover={{ scale: 1.08 }}
          onClick={() => {
            triggerExcited();
            setOpen((v) => !v);
            if (!open) window.setTimeout(() => inputRef.current?.focus(), 180);
          }}
          aria-label={open ? "Close NIRVAAN" : "Open NIRVAAN"}
          className={cn(
            "relative grid size-14 shrink-0 cursor-pointer place-items-center rounded-full border transition-shadow duration-200 sm:size-15",
            "bg-white/95 text-ink border-ink/12 shadow-[0_12px_28px_-10px_rgba(15,23,42,0.22)] hover:border-violet-500/50 hover:shadow-[0_16px_38px_-10px_rgba(99,102,241,0.44)]",
            "dark:bg-[#151326]/95 dark:text-white dark:border-white/14 dark:shadow-[0_14px_32px_-10px_rgba(0,0,0,0.75)] dark:hover:border-violet-400/55 dark:hover:shadow-[0_16px_40px_-10px_rgba(139,92,246,0.5)]"
          )}
        >
          {/* Soft ambient pulse ring when idle & closed */}
          {!open ? (
            <motion.span
              aria-hidden="true"
              className="pointer-events-none absolute -inset-1 rounded-full border border-violet-500/35 dark:border-violet-400/35"
              animate={
                hovering
                  ? { scale: [1, 1.24], opacity: [0.65, 0] }
                  : { scale: [1, 1.16], opacity: [0.35, 0] }
              }
              transition={{
                duration: hovering ? 1.1 : 2.6,
                repeat: Infinity,
                ease: "easeOut",
              }}
            />
          ) : null}

          <AnimatePresence mode="wait" initial={false}>
            {open ? (
              <motion.span
                key="close"
                initial={{ opacity: 0, rotate: -60, scale: 0.7 }}
                animate={{ opacity: 1, rotate: 0, scale: 1 }}
                exit={{ opacity: 0, rotate: 60, scale: 0.7 }}
                transition={{ duration: 0.16 }}
                className="grid place-items-center"
              >
                <X className="size-5" strokeWidth={2.2} />
              </motion.span>
            ) : (
              <motion.span
                key="buddy"
                initial={{ opacity: 0, scale: 0.78 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.78 }}
                transition={{ duration: 0.18 }}
                className="grid place-items-center"
              >
                <ChatBuddy
                  size={48}
                  eyeOffset={eyeOffset}
                  blinking={blinking}
                  excited={excited}
                  hovering={hovering}
                  typing={typingPulse}
                />
              </motion.span>
            )}
          </AnimatePresence>

          {/* Subtle online status dot */}
          {!open ? (
            <span
              aria-hidden="true"
              className="absolute right-0.5 top-0.5 size-3 rounded-full border-2 border-white bg-emerald-400 dark:border-[#151326]"
            />
          ) : null}
        </motion.button>

        {/* Clean Hover Speech Bubble (desktop hover only, clickable to open) */}
        <AnimatePresence>
          {!open && hovering ? (
            <motion.button
              type="button"
              initial={{ opacity: 0, x: -8, scale: 0.94 }}
              animate={{ opacity: 1, x: 0, scale: 1 }}
              exit={{ opacity: 0, x: -6, scale: 0.95 }}
              transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
              onClick={() => {
                triggerExcited();
                setOpen(true);
                window.setTimeout(() => inputRef.current?.focus(), 180);
              }}
              className="hidden cursor-pointer whitespace-nowrap rounded-full border border-ink/12 bg-white/95 px-3.5 py-2 text-[0.78rem] font-medium text-ink shadow-[0_10px_26px_-10px_rgba(15,23,42,0.22)] backdrop-blur-md sm:inline-flex sm:items-center dark:border-white/14 dark:bg-[#151326]/95 dark:text-white dark:shadow-[0_12px_28px_-10px_rgba(0,0,0,0.72)]"
            >
              {HOVER_GREETINGS[greetingIdx] ?? "Tell me something…"}
            </motion.button>
          ) : null}
        </AnimatePresence>
      </div>
    </>
  );
}
