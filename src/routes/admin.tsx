import { createFileRoute, Link } from "@tanstack/react-router";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { motion, AnimatePresence } from "motion/react";
import {
  ArrowRight,
  Award,
  BarChart3,
  Briefcase,
  Check,
  ChevronDown,
  ChevronUp,
  Code2,
  Copy,
  CopyPlus,
  Download,
  ExternalLink,
  Eye,
  EyeOff,
  FileText,
  Flag,
  Gamepad2,
  Globe,
  ImagePlus,
  Inbox,
  LayoutGrid,
  Link2,
  Lock,
  LogOut,
  Mail,
  MailCheck,
  MessageCircle,
  MessageSquareText,
  Moon,
  PanelLeftClose,
  PanelLeftOpen,
  Pencil,
  PenLine,
  Plus,
  RefreshCw,
  Search,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Star,
  Sun,
  Trash2,
  X,
} from "lucide-react";
import { ResumeManager } from "@/components/site/resume-editor";
import { CredentialsManager } from "@/components/site/credentials-editor";
import { BlogManager } from "@/components/site/blog-editor";
import { ArcadeControlManager } from "@/components/site/arcade-control";
import { RaceControlManager } from "@/components/site/race-control";
import { AdminCopilot } from "@/components/site/admin-copilot";
import { ChatLogsPanel } from "@/components/site/chat-logs-panel";
import { WhatsAppAdminPanel } from "@/components/site/whatsapp-admin-panel";
import { handleStructuredPaste, StructuredText } from "@/components/site/rich-text";
import { useTheme } from "@/components/site/chrome";
import { ErrorBoundary } from "@/components/ui/error-boundary";
import { allEntries, type Entry } from "@/data/catalog";
import {
  getAuthClient,
  getDb,
  isFirebaseConfigured,
  uploadImage,
  uploadImageWithProgress,
  type UploadProgressInfo,
} from "@/lib/firebase";
import { fetchDownloads, type DownloadEvent, type Message } from "@/lib/content";
import adminLoginArt from "@/assets/signin.png";

import { cn } from "@/lib/utils";
import {
  deviceFromUa,
  fetchSheetStats,
  GA_MEASUREMENT_ID,
  type SheetPair,
  type SheetStats,
} from "@/lib/site-analytics";

export const Route = createFileRoute("/admin")({
  ssr: false,
  component: AdminPage,
  head: () => ({
    meta: [
      { title: "Admin — Chetan Prajapat" },
      {
        name: "description",
        content: "Private admin panel for portfolio content, messages and traffic.",
      },
      { name: "robots", content: "noindex, nofollow" },
      { property: "og:title", content: "Admin — Chetan Prajapat" },
      { property: "og:description", content: "Private admin panel." },
    ],
  }),
});

type Tab =
  | "content"
  | "arcade"
  | "race"
  | "blog"
  | "credentials"
  | "resume"
  | "inbox"
  | "chatlogs"
  | "traffic"
  | "copilot"
  | "whatsapp";

function formatBytes(bytes?: number) {
  if (!bytes) return "0 B";
  const k = 1024;
  const sizes = ["B", "KB", "MB", "GB"];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return `${(bytes / Math.pow(k, i)).toFixed(1)} ${sizes[i] ?? "B"}`;
}

const emptyForm: Entry = {
  slug: "",
  title: "",
  kind: "project",
  tag: "Full Stack",
  year: String(new Date().getFullYear()),
  summary: "",
  about: "",
  problem: "",
  solution: "",
  result: "",
  client: "",
  tech: [],
  features: [],
  images: [],
  liveUrl: "",
  repoUrl: "",
  downloadUrl: "",
  downloadLabel: "",
  featured: false,
};

const TAG_PRESETS = [
  "Full Stack",
  "Frontend",
  "Backend",
  "Mobile App",
  "UI/UX",
  "SaaS",
  "Startup",
  "Client Work",
];

const KIND_OPTIONS: {
  kind: Entry["kind"];
  label: string;
  route: string;
  icon: typeof Code2;
}[] = [
  { kind: "project", label: "Project", route: "/projects", icon: Code2 },
  { kind: "app", label: "App", route: "/apps", icon: Smartphone },
  { kind: "freelance", label: "Freelance", route: "/freelance", icon: Briefcase },
];

const input = "admin-field";

function Field({
  label,
  hint,
  children,
}: {
  label: string;
  hint?: string;
  children: React.ReactNode;
}) {
  return (
    <label className="block">
      <span className="label">{label}</span>
      {hint ? (
        <span className="mt-1 block text-[0.76rem] leading-snug text-ink-soft">
          {hint}
        </span>
      ) : null}
      {children}
    </label>
  );
}

/** Numbered, anchored studio card for multi-step publishing. */
function Step({
  id,
  n,
  title,
  hint,
  done,
  children,
}: {
  id?: string;
  n: number;
  title: string;
  hint: string;
  done?: boolean;
  children: React.ReactNode;
}) {
  return (
    <section
      id={id}
      className="scroll-mt-24 rounded-2xl border border-ink/10 bg-paper-tint/35 p-4 sm:p-5 transition-colors focus-within:border-chrome-2/40"
    >
      <div className="flex items-start gap-3">
        <span
          className={cn(
            "mt-0.5 grid size-7 shrink-0 place-items-center rounded-lg font-mono text-[0.72rem] font-semibold transition-colors",
            done
              ? "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border border-emerald-500/30"
              : "bg-ink/[0.06] text-ink border border-ink/10"
          )}
        >
          {done ? <Check className="size-3.5" strokeWidth={2} /> : n}
        </span>
        <div className="min-w-0">
          <h3 className="text-[1.02rem] font-semibold leading-tight text-ink">
            {title}
          </h3>
          <p className="mt-0.5 text-[0.79rem] leading-relaxed text-ink-soft">
            {hint}
          </p>
        </div>
      </div>
      <div className="mt-4 grid gap-4">{children}</div>
    </section>
  );
}

/* ---------------- setup notice ---------------- */

function SetupNotice() {
  return (
    <div className="plate mx-auto mt-10 max-w-2xl rounded-2xl p-7">
      <span className="label">Firebase not connected</span>
      <h2 className="mt-3 text-[1.6rem] leading-snug">
        Add your Firebase keys to unlock the admin panel
      </h2>
      <p className="mt-4 text-[0.95rem] leading-[1.8] text-ink-soft">
        Create a Firebase project, enable <strong>Authentication (Email/Password)</strong>,{" "}
        <strong>Firestore</strong> and <strong>Storage</strong>, then add these
        environment variables:
      </p>
      <pre className="mt-5 overflow-x-auto rounded-xl border border-ink/15 bg-ink/[0.05] p-4 font-mono text-[0.74rem] leading-relaxed text-ink">{`VITE_FIREBASE_API_KEY=
VITE_FIREBASE_AUTH_DOMAIN=
VITE_FIREBASE_PROJECT_ID=
VITE_FIREBASE_STORAGE_BUCKET=
VITE_FIREBASE_MESSAGING_SENDER_ID=
VITE_FIREBASE_APP_ID=`}</pre>
      <p className="caption mt-5">
        Until then the site serves the built-in catalogue, and the contact form falls back to
        opening your mail client.
      </p>
      <div className="mt-6 flex flex-wrap gap-2">
        <Link to="/" className="press-btn-outline">
          Back to site
        </Link>
      </div>
    </div>
  );
}

/* ---------------- login ---------------- */

const ADMIN_EMAILS = ["chetanprajapat340@gmail.com"];
const isAdminEmail = (email?: string | null) =>
  !!email && ADMIN_EMAILS.includes(email.trim().toLowerCase());

function Login() {
  const { dark, toggle: toggleTheme } = useTheme();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [resetting, setResetting] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      const auth = await getAuthClient();
      const { signInWithEmailAndPassword, signOut } = await import(
        "firebase/auth"
      );
      const cred = await signInWithEmailAndPassword(
        auth,
        email.trim(),
        password
      );
      if (!isAdminEmail(cred.user.email)) {
        await signOut(auth);
        toast.error("This account is not authorised for the admin panel.");
        return;
      }
    } catch {
      toast.error("Wrong email or password.");
    } finally {
      setBusy(false);
    }
  }

  async function forgotPassword() {
    const target = email.trim();
    if (!target) {
      toast.error("Enter your admin email first, then tap “Forgot password”.");
      return;
    }
    setResetting(true);
    try {
      const auth = await getAuthClient();
      const { sendPasswordResetEmail } = await import("firebase/auth");
      try {
        await sendPasswordResetEmail(auth, target, {
          url: `${window.location.origin}/admin`,
        });
      } catch {
        await sendPasswordResetEmail(auth, target);
      }
      toast.success(
        "Reset link sent successfully. Check your inbox (and spam folder)."
      );
    } catch (err: unknown) {
      console.error("Password reset error:", err);
      const code = (err as { code?: string } | null)?.code || "";
      if (code === "auth/user-not-found") {
        toast.error("No admin account found with this email address.");
      } else if (code === "auth/invalid-email") {
        toast.error("Invalid email address format. Please check and try again.");
      } else {
        toast.error(
          (err as Error | null)?.message ||
            "Could not send reset link. Check email and try again."
        );
      }
    } finally {
      setResetting(false);
    }
  }

  const fieldCls =
    "h-11 w-full rounded-xl border border-ink/12 bg-white pl-10 pr-4 text-[1rem] sm:text-[0.9rem] text-ink outline-none transition-all duration-200 placeholder:text-ink-soft/45 shadow-[inset_0_1px_2px_rgba(15,23,42,0.03)] hover:border-ink/20 focus:border-violet-500/75 focus:ring-4 focus:ring-violet-500/12 dark:border-white/12 dark:bg-[#0d0b17]/90 dark:shadow-[inset_0_1px_2px_rgba(0,0,0,0.35)] dark:hover:border-white/22 dark:focus:border-violet-400/75 dark:focus:ring-violet-400/15";

  return (
    <div className="admin-shell fixed inset-0 z-50 grid min-h-screen w-full grid-rows-[auto_1fr] overflow-y-auto bg-paper md:grid-cols-[1.06fr_1fr] md:grid-rows-1 md:overflow-hidden">
      {/* Left twilight studio showcase panel */}
      <motion.div
        initial={{ opacity: 0, x: -20 }}
        animate={{ opacity: 1, x: 0 }}
        transition={{ duration: 0.65, ease: [0.22, 1, 0.36, 1] }}
        className="relative h-36 overflow-hidden sm:h-48 md:h-auto"
      >
        <img
          src={adminLoginArt}
          alt="Control room twilight illustration"
          className="absolute inset-0 h-full w-full object-cover object-center"
          width={1024}
          height={1280}
        />
        {/* Rich twilight scrim preserves sunset colors instead of washing them white */}
        <div className="absolute inset-0 bg-gradient-to-t from-[#0b0918]/92 via-[#0b0918]/38 to-[#0b0918]/20" />
        <div className="absolute inset-0 bg-gradient-to-r from-[#0b0918]/25 via-transparent to-transparent" />

        {/* Top badge */}
        <div className="absolute left-5 top-5 md:left-9 md:top-8">
          <span className="inline-flex items-center gap-2 rounded-full border border-white/18 bg-[#0f0c1f]/55 px-3 py-1.5 text-[0.68rem] font-semibold uppercase tracking-[0.14em] text-white/95 backdrop-blur-md">
            <span className="size-1.5 rounded-full bg-emerald-400 shadow-[0_0_8px_#34d399]" />
            Studio · Live
          </span>
        </div>

        {/* Bottom editorial caption */}
        <div className="absolute bottom-4 left-5 right-5 md:bottom-10 md:left-9 md:right-9">
          <span className="hidden items-center gap-1.5 rounded-full border border-white/18 bg-white/12 px-3 py-1 text-[0.68rem] font-semibold uppercase tracking-[0.14em] text-white/95 backdrop-blur-md md:inline-flex">
            <ShieldCheck className="size-3.5 text-violet-300" /> Control Room
          </span>
          <h2 className="mt-0 font-display text-[1.45rem] font-semibold leading-tight tracking-tight text-white md:mt-3.5 md:text-[2.5rem]">
            Chetan Prajapat
          </h2>
          <p className="mt-1 hidden max-w-sm text-[0.9rem] leading-relaxed text-white/75 md:mt-2.5 md:block">
            Publish portfolio builds, track live traffic, review client enquiries and manage interactive experiences.
          </p>
          <div className="mt-5 hidden flex-wrap gap-2 md:flex">
            {["Content Studio", "Live Analytics", "Arcade Control"].map((item) => (
              <span
                key={item}
                className="rounded-lg border border-white/14 bg-white/[0.08] px-2.5 py-1 text-[0.72rem] font-medium text-white/85 backdrop-blur-md"
              >
                {item}
              </span>
            ))}
          </div>
        </div>
      </motion.div>

      {/* Right elevated sign-in workspace */}
      <div className="relative flex flex-col justify-between overflow-y-auto px-5 py-6 sm:px-10 md:py-8">
        {/* Subtle dot grid + twilight ambient halos linking right canvas to left artwork */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 opacity-60 dark:opacity-35"
          style={{
            backgroundImage:
              "radial-gradient(color-mix(in oklab, var(--ink) 12%, transparent) 1px, transparent 1px)",
            backgroundSize: "22px 22px",
            maskImage:
              "radial-gradient(ellipse 75% 70% at 50% 48%, #000 35%, transparent 100%)",
          }}
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-24 -top-24 size-80 rounded-full bg-violet-500/14 blur-3xl dark:bg-violet-500/18"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -bottom-24 -left-20 size-72 rounded-full bg-fuchsia-400/10 blur-3xl dark:bg-fuchsia-500/12"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute bottom-10 right-8 size-60 rounded-full bg-sky-400/10 blur-3xl dark:bg-sky-500/10"
        />

        {/* Minimal top bar */}
        <div className="relative z-10 flex items-center justify-between gap-3">
          <Link
            to="/"
            className="inline-flex items-center gap-1.5 rounded-full border border-ink/10 bg-white/75 px-3 py-1.5 text-[0.76rem] font-medium text-ink-soft backdrop-blur-md transition-colors hover:border-ink/20 hover:text-ink dark:border-white/10 dark:bg-white/[0.05] dark:hover:border-white/20"
          >
            ← Back to site
          </Link>

          <button
            type="button"
            onClick={toggleTheme}
            aria-label={dark ? "Switch to light mode" : "Switch to dark mode"}
            title={dark ? "Light mode" : "Dark mode"}
            className="grid size-8 place-items-center rounded-full border border-ink/10 bg-white/75 text-ink-soft backdrop-blur-md transition-colors hover:border-ink/20 hover:text-ink dark:border-white/10 dark:bg-white/[0.05] dark:hover:border-white/20 cursor-pointer"
          >
            {dark ? <Sun className="size-3.5" /> : <Moon className="size-3.5" />}
          </button>
        </div>

        {/* Centered sleek gradient-framed card */}
        <motion.div
          initial={{ opacity: 0, y: 18, scale: 0.985 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          transition={{ duration: 0.52, delay: 0.08, ease: [0.22, 1, 0.36, 1] }}
          className="relative z-10 mx-auto my-auto w-full max-w-[25.5rem] py-6 md:py-4"
        >
          {/* Crisp 1px iridescent border shell */}
          <div className="rounded-[1.35rem] bg-gradient-to-br from-violet-500/35 via-fuchsia-400/20 to-sky-400/35 p-[1px] shadow-[0_24px_60px_-22px_rgba(67,56,202,0.22),0_4px_14px_-4px_rgba(15,23,42,0.06)] dark:from-violet-400/40 dark:via-fuchsia-400/22 dark:to-sky-400/35 dark:shadow-[0_28px_70px_-20px_rgba(0,0,0,0.85),0_0_40px_-14px_rgba(139,92,246,0.28)]">
            <div className="relative overflow-hidden rounded-[calc(1.35rem-1px)] bg-white/94 p-6 backdrop-blur-xl sm:p-8 dark:bg-[#13111f]/92">
              {/* Top twilight accent hairline */}
              <span
                aria-hidden="true"
                className="pointer-events-none absolute inset-x-0 top-0 h-[2.5px] bg-gradient-to-r from-violet-500 via-fuchsia-400 to-sky-400"
              />

              {/* Brand Header Row */}
              <div className="flex items-center justify-between gap-3">
                <div className="flex min-w-0 items-center gap-3">
                  <span className="relative grid size-10 shrink-0 place-items-center rounded-xl bg-gradient-to-br from-violet-600 via-indigo-500 to-sky-500 font-display text-[1.1rem] font-semibold text-white shadow-[0_8px_20px_-6px_rgba(99,102,241,0.6)] ring-1 ring-white/25">
                    C
                    <span className="absolute -bottom-0.5 -right-0.5 size-2.5 rounded-full border-2 border-white bg-emerald-400 dark:border-[#13111f]" />
                  </span>
                  <div className="min-w-0">
                    <p className="truncate text-[0.95rem] font-semibold leading-tight text-ink">
                      Studio Access
                    </p>
                    <p className="mt-0.5 truncate text-[0.74rem] text-ink-soft">
                      Protected Console
                    </p>
                  </div>
                </div>

                <span className="inline-flex shrink-0 items-center gap-1 rounded-full border border-violet-500/20 bg-violet-500/10 px-2.5 py-1 text-[0.62rem] font-semibold uppercase tracking-[0.12em] text-violet-700 dark:border-violet-400/25 dark:bg-violet-400/12 dark:text-violet-300">
                  <Lock className="size-2.5" strokeWidth={2.2} />
                  Admin
                </span>
              </div>

              {/* Form */}
              <form onSubmit={submit} className="mt-7">
                <h1 className="text-[1.68rem] font-semibold leading-tight tracking-[-0.025em] text-ink">
                  Welcome back
                </h1>
                <p className="mt-1.5 text-[0.86rem] leading-relaxed text-ink-soft">
                  Sign in with your administrator account to unlock the workspace.
                </p>

                <div className="mt-6 space-y-4">
                  {/* Email */}
                  <div className="block">
                    <label
                      htmlFor="admin-login-email"
                      className="mb-1.5 block text-[0.7rem] font-semibold uppercase tracking-[0.1em] text-ink-soft"
                    >
                      Email address
                    </label>
                    <div className="relative">
                      <Mail
                        aria-hidden="true"
                        className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-ink-soft/65"
                        strokeWidth={1.8}
                      />
                      <input
                        id="admin-login-email"
                        type="email"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        className={fieldCls}
                        placeholder="chetanprajapat340@gmail.com"
                        autoComplete="username"
                        required
                      />
                    </div>
                  </div>

                  {/* Password */}
                  <div className="block">
                    <div className="mb-1.5 flex items-center justify-between gap-2">
                      <label
                        htmlFor="admin-login-password"
                        className="text-[0.7rem] font-semibold uppercase tracking-[0.1em] text-ink-soft"
                      >
                        Password
                      </label>
                      <button
                        type="button"
                        onClick={forgotPassword}
                        disabled={resetting}
                        className="text-[0.73rem] font-medium text-violet-600 transition-colors hover:text-violet-700 hover:underline dark:text-violet-400 dark:hover:text-violet-300 disabled:opacity-50 cursor-pointer"
                      >
                        {resetting ? "Sending link…" : "Forgot password?"}
                      </button>
                    </div>
                    <div className="relative">
                      <Lock
                        aria-hidden="true"
                        className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-ink-soft/65"
                        strokeWidth={1.8}
                      />
                      <input
                        id="admin-login-password"
                        type={showPassword ? "text" : "password"}
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        className={cn(fieldCls, "pr-11")}
                        placeholder="Enter your password"
                        autoComplete="current-password"
                        required
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword((s) => !s)}
                        aria-label={showPassword ? "Hide password" : "Show password"}
                        className="absolute right-2 top-1/2 grid size-8 -translate-y-1/2 place-items-center rounded-lg text-ink-soft transition-colors hover:bg-ink/[0.06] hover:text-ink dark:hover:bg-white/[0.08] cursor-pointer"
                      >
                        {showPassword ? (
                          <EyeOff className="size-4" strokeWidth={1.8} />
                        ) : (
                          <Eye className="size-4" strokeWidth={1.8} />
                        )}
                      </button>
                    </div>
                  </div>
                </div>

                {/* Primary CTA */}
                <button
                  type="submit"
                  disabled={busy}
                  className="group relative mt-6 flex h-11 w-full cursor-pointer items-center justify-center gap-2 overflow-hidden rounded-xl bg-gradient-to-r from-violet-600 via-indigo-600 to-sky-500 px-5 text-[0.86rem] font-semibold tracking-[0.01em] text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.24),0_14px_28px_-10px_rgba(99,102,241,0.62)] transition-all duration-200 hover:-translate-y-0.5 hover:brightness-105 hover:shadow-[inset_0_1px_0_rgba(255,255,255,0.3),0_18px_32px_-10px_rgba(99,102,241,0.72)] active:translate-y-0 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {busy ? (
                    <>
                      <RefreshCw className="size-4 animate-spin" />
                      <span>Verifying credentials…</span>
                    </>
                  ) : (
                    <>
                      <span>Sign in to Studio</span>
                      <ArrowRight
                        className="size-4 transition-transform duration-200 group-hover:translate-x-0.5"
                        strokeWidth={2}
                      />
                    </>
                  )}
                </button>
              </form>

              {/* Subtle Security Footer */}
              <div className="mt-6 flex items-center justify-center gap-1.5 border-t border-ink/8 pt-4 text-[0.72rem] text-ink-soft/85 dark:border-white/8">
                <ShieldCheck className="size-3.5 shrink-0 text-emerald-500" strokeWidth={2} />
                <span>Authorized admin only · Secured by Firebase Auth</span>
              </div>
            </div>
          </div>
        </motion.div>

        {/* Bottom spacer for clean vertical balance on desktop */}
        <p className="relative z-10 hidden text-center text-[0.7rem] text-ink-soft/60 md:block">
          © {new Date().getFullYear()} Chetan Prajapat · Control Room
        </p>
      </div>
    </div>
  );
}

/* ---------------- content manager ---------------- */

function ContentManager({
  onItemsSync,
  resetSignal,
}: {
  onItemsSync?: (counts: {
    total: number;
    projects: number;
    apps: number;
    freelance: number;
    featured: number;
  }) => void;
  resetSignal?: number;
}) {
  const [items, setItems] = useState<(Entry & { id: string })[]>([]);
  const [form, setForm] = useState<Entry>({ ...emptyForm });
  const [techRaw, setTechRaw] = useState("");
  const [featuresRaw, setFeaturesRaw] = useState("");
  const [editing, setEditing] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [dragOver, setDragOver] = useState(false);
  const [urlInput, setUrlInput] = useState("");
  const [storyPreview, setStoryPreview] = useState(false);
  const [uploadProgress, setUploadProgress] = useState<UploadProgressInfo | null>(
    null
  );
  const [uploadBatch, setUploadBatch] = useState<{
    index: number;
    total: number;
  } | null>(null);
  const [imageMetadata, setImageMetadata] = useState<
    Record<string, { originalSize: number; compressedSize: number }>
  >({});
  const uploadCancelledRef = useRef(false);
  const [loading, setLoading] = useState(true);

  // Library filtering, sorting & safe delete state
  const [searchQuery, setSearchQuery] = useState("");
  const [kindFilter, setKindFilter] = useState<
    "all" | Entry["kind"] | "featured"
  >("all");
  const [sortBy, setSortBy] = useState<"default" | "year" | "alpha">("default");
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [togglingFeaturedId, setTogglingFeaturedId] = useState<string | null>(
    null
  );

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const db = await getDb();
      const { collection, getDocs } = await import("firebase/firestore");
      const snap = await getDocs(collection(db, "entries"));
      const mapped = snap.docs.map((d) => ({
        id: d.id,
        ...(d.data() as Entry),
      }));
      setItems(mapped);
    } catch (err) {
      console.error("[Admin] Could not load entries from Firestore:", err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    onItemsSync?.({
      total: items.length,
      projects: items.filter((i) => i.kind === "project").length,
      apps: items.filter((i) => i.kind === "app").length,
      freelance: items.filter((i) => i.kind === "freelance").length,
      featured: items.filter((i) => Boolean(i.featured)).length,
    });
  }, [items, onItemsSync]);

  function reset() {
    setForm({ ...emptyForm });
    setTechRaw("");
    setFeaturesRaw("");
    setUrlInput("");
    setEditing(null);
  }

  useEffect(() => {
    if (resetSignal && resetSignal > 0) {
      reset();
    }
  }, [resetSignal]);

  function startEdit(entry: Entry & { id: string }) {
    const { id: _id, ...rest } = entry;
    setForm({ ...emptyForm, ...rest, images: [...(rest.images ?? [])] });
    setTechRaw((rest.tech ?? []).join(", "));
    setFeaturesRaw((rest.features ?? []).join(", "));
    setEditing(entry.id);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function cloneEntry(entry: Entry & { id: string }) {
    const { id: _id, ...rest } = entry;
    setForm({
      ...emptyForm,
      ...rest,
      title: `${rest.title} Copy`,
      slug: "",
      images: [...(rest.images ?? [])],
    });
    setTechRaw((rest.tech ?? []).join(", "));
    setFeaturesRaw((rest.features ?? []).join(", "));
    setEditing(null);
    toast.info(`Cloned “${rest.title}” into editor as a new draft.`);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  /** Upload any number of images and append their URLs to the gallery. */
  async function addImages(files: FileList | null) {
    if (!files?.length) return;
    const list = Array.from(files).filter((f) => f.type.startsWith("image/"));
    if (!list.length) {
      toast.error("Please choose valid image files (PNG, JPG, WebP).");
      return;
    }
    setUploading(true);
    uploadCancelledRef.current = false;
    try {
      const urls: string[] = [];
      for (let idx = 0; idx < list.length; idx++) {
        const file = list[idx]!;
        if (uploadCancelledRef.current) break;
        setUploadBatch({ index: idx + 1, total: list.length });
        let lastInfo: UploadProgressInfo | null = null;
        const url = await uploadImageWithProgress(file, form.kind, (info) => {
          if (uploadCancelledRef.current) return;
          lastInfo = info;
          setUploadProgress(info);
        });
        if (uploadCancelledRef.current) break;

        if (
          lastInfo &&
          (lastInfo as UploadProgressInfo).originalSize &&
          (lastInfo as UploadProgressInfo).compressedSize
        ) {
          const info = lastInfo as UploadProgressInfo;
          setImageMetadata((prev) => ({
            ...prev,
            [url]: {
              originalSize: info.originalSize!,
              compressedSize: info.compressedSize!,
            },
          }));
        }
        urls.push(url);
      }
      if (uploadCancelledRef.current) {
        toast.info("Upload cancelled.");
        return;
      }
      setForm((f) => ({ ...f, images: [...f.images, ...urls] }));
      toast.success(
        `${urls.length} image${urls.length > 1 ? "s" : ""} compressed & uploaded.`
      );
    } catch (err) {
      console.error("[Storage Upload Error]", err);
      toast.error("Upload failed — check Storage rules in Firebase Console.");
    } finally {
      setUploading(false);
      setUploadProgress(null);
      setUploadBatch(null);
    }
  }

  function addImageUrl() {
    const clean = urlInput.trim();
    if (!clean) return;
    if (!/^https?:\/\/|^data:image\//i.test(clean)) {
      toast.error("Enter a valid https:// image URL.");
      return;
    }
    setForm((f) => ({ ...f, images: [...f.images, clean] }));
    setUrlInput("");
    toast.success("Image URL added.");
  }

  async function addAppBuild(file: File | null) {
    if (!file) return;
    setUploading(true);
    try {
      const url = await uploadImage(file, "app-builds");
      setForm((f) => ({ ...f, downloadUrl: url }));
      toast.success("App file uploaded.");
    } catch {
      toast.error("Upload failed — check Storage rules.");
    } finally {
      setUploading(false);
    }
  }

  function moveImage(i: number, dir: -1 | 1) {
    setForm((f) => {
      const next = [...f.images];
      const to = i + dir;
      if (to < 0 || to >= next.length) return f;
      const [row] = next.splice(i, 1);
      if (row !== undefined) {
        next.splice(to, 0, row);
      }
      return { ...f, images: next };
    });
  }

  const demoSlugs = useMemo(() => new Set(allEntries.map((e) => e.slug)), []);
  const demoCount = useMemo(
    () => items.filter((i) => demoSlugs.has(i.slug)).length,
    [items, demoSlugs]
  );

  async function removeDemoEntries() {
    setBusy(true);
    try {
      const db = await getDb();
      const { doc, deleteDoc } = await import("firebase/firestore");
      const demoItems = items.filter((i) => demoSlugs.has(i.slug));
      if (!demoItems.length) {
        toast.info("No demo entries found.");
        return;
      }
      for (const item of demoItems) {
        await deleteDoc(doc(db, "entries", item.id));
      }
      toast.success(`Removed ${demoItems.length} demo entries.`);
      if (editing && demoItems.some((i) => i.id === editing)) reset();
      await load();
    } catch (err) {
      console.error("[Remove Demo Entries Failed]:", err);
      toast.error("Failed to remove demo entries.");
    } finally {
      setBusy(false);
    }
  }

  async function toggleFeaturedQuick(entry: Entry & { id: string }) {
    setTogglingFeaturedId(entry.id);
    const next = !entry.featured;
    try {
      const db = await getDb();
      const { doc, updateDoc } = await import("firebase/firestore");
      await updateDoc(doc(db, "entries", entry.id), { featured: next });
      setItems((prev) =>
        prev.map((i) => (i.id === entry.id ? { ...i, featured: next } : i))
      );
      if (editing === entry.id) {
        setForm((f) => ({ ...f, featured: next }));
      }
      toast.success(
        next
          ? `${entry.title} featured on Home page.`
          : `${entry.title} removed from Home page.`
      );
    } catch {
      toast.error("Could not update featured status.");
    } finally {
      setTogglingFeaturedId(null);
    }
  }

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (!form.title.trim()) {
      toast.error("Title is required.");
      return;
    }
    const techArray = techRaw
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    const featuresArray = featuresRaw
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);

    const payload: Entry = {
      ...form,
      tech: techArray,
      features: featuresArray,
      slug:
        form.slug.trim() ||
        form.title
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, "-")
          .replace(/^-|-$/g, ""),
    };

    setBusy(true);
    try {
      const db = await getDb();
      if (editing) {
        const { doc, setDoc } = await import("firebase/firestore");
        await setDoc(doc(db, "entries", editing), payload);
        toast.success(`${payload.title} updated.`);
      } else {
        const { collection, addDoc } = await import("firebase/firestore");
        await addDoc(collection(db, "entries"), payload);
        toast.success(`${payload.title} published.`);
      }
      reset();
      await load();
    } catch (err) {
      console.error("[Firestore Error] Save failed:", err);
      toast.error("Save failed — check Firestore rules in Firebase Console.");
    } finally {
      setBusy(false);
    }
  }

  async function remove(id: string) {
    try {
      const db = await getDb();
      const { doc, deleteDoc } = await import("firebase/firestore");
      await deleteDoc(doc(db, "entries", id));
      setItems((prev) => prev.filter((i) => i.id !== id));
      if (editing === id) reset();
      setConfirmDeleteId(null);
      toast.success("Entry deleted.");
    } catch {
      toast.error("Delete failed.");
    }
  }

  const slugPreview =
    form.slug.trim() ||
    form.title
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "") ||
    "entry-slug";

  const liveRoutePrefix =
    form.kind === "app"
      ? "/apps"
      : form.kind === "freelance"
      ? "/freelance"
      : "/projects";

  const filteredItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = items.filter((item) => {
      if (kindFilter === "featured" && !item.featured) return false;
      if (
        kindFilter !== "all" &&
        kindFilter !== "featured" &&
        item.kind !== kindFilter
      ) {
        return false;
      }
      if (!q) return true;
      return (
        item.title.toLowerCase().includes(q) ||
        item.tag.toLowerCase().includes(q) ||
        item.slug.toLowerCase().includes(q) ||
        (item.tech ?? []).some((t) => t.toLowerCase().includes(q))
      );
    });

    if (sortBy === "alpha") {
      return [...list].sort((a, b) => a.title.localeCompare(b.title));
    }
    if (sortBy === "year") {
      return [...list].sort((a, b) => Number(b.year || 0) - Number(a.year || 0));
    }
    return list;
  }, [items, kindFilter, searchQuery, sortBy]);

  const stepProgress = [
    { id: "step-route", n: 1, label: "Route", done: Boolean(form.kind) },
    {
      id: "step-basics",
      n: 2,
      label: "Basics",
      done: Boolean(form.title.trim() && form.tag.trim()),
    },
    {
      id: "step-story",
      n: 3,
      label: "Story",
      done: Boolean(form.summary.trim() || form.about.trim()),
    },
    {
      id: "step-links",
      n: 4,
      label: "Stack",
      done: Boolean(techRaw.trim() || form.liveUrl?.trim() || form.repoUrl?.trim()),
    },
    {
      id: "step-media",
      n: 5,
      label: "Media",
      done: form.images.length > 0,
    },
  ];

  return (
    <div className="grid items-start gap-6 xl:grid-cols-12">
      {/* ─── Left: Guided Multi-Step Workbench Composer ─── */}
      <form
        onSubmit={save}
        className="plate relative min-w-0 rounded-2xl p-4 sm:p-6 xl:col-span-6"
      >
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-ink/10 pb-4">
          <div className="min-w-0">
            <span className="inline-flex items-center gap-1.5 rounded-md bg-chrome-2/12 px-2 py-0.5 text-[0.68rem] font-semibold uppercase tracking-wider text-chrome-2">
              {editing ? "Editing Live Entry" : "New Publication"}
            </span>
            <h2 className="mt-2 truncate text-[1.3rem] font-semibold text-ink">
              {editing && form.title ? form.title : "Project / App / Freelance"}
            </h2>
            <p className="mt-1 flex items-center gap-1.5 truncate text-[0.76rem] text-ink-soft">
              <Globe className="size-3.5 shrink-0 text-chrome-3" />
              <span className="truncate font-mono">
                {liveRoutePrefix}/{slugPreview}
              </span>
            </p>
          </div>
          <div className="flex items-center gap-2">
            {editing ? (
              <a
                href={`${liveRoutePrefix}/${slugPreview}`}
                target="_blank"
                rel="noreferrer noopener"
                className="press-btn-outline !py-1.5 !px-3 !text-[0.76rem]"
              >
                <ExternalLink className="size-3.5" /> View
              </a>
            ) : null}
            {editing ? (
              <button
                type="button"
                onClick={reset}
                className="press-btn-outline !py-1.5 !px-3 !text-[0.76rem]"
              >
                <X className="size-3.5" strokeWidth={1.6} /> Cancel
              </button>
            ) : null}
          </div>
        </div>

        {/* Interactive Step Navigator Chips (single scrollable row on mobile) */}
        <div className="mt-4 flex flex-nowrap gap-1.5 overflow-x-auto pb-1 scrollbar-none sm:flex-wrap sm:overflow-visible sm:pb-0">
          {stepProgress.map((s) => (
            <button
              key={s.id}
              type="button"
              onClick={() =>
                document
                  .getElementById(s.id)
                  ?.scrollIntoView({ behavior: "smooth", block: "start" })
              }
              className={cn(
                "inline-flex shrink-0 items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[0.72rem] font-medium transition-colors",
                s.done
                  ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
                  : "border-ink/10 bg-paper text-ink-soft hover:border-ink/25 hover:text-ink"
              )}
            >
              <span className="font-mono text-[0.66rem] opacity-75">
                {s.n}.
              </span>
              {s.label}
              {s.done ? <Check className="size-3" strokeWidth={2.2} /> : null}
            </button>
          ))}
        </div>

        <div className="mt-5 grid gap-4">
          <Step
            id="step-route"
            n={1}
            title="Destination & Route"
            hint="Select where this card publishes automatically on your portfolio."
            done={Boolean(form.kind)}
          >
            {/* Visual Type Segmented Cards */}
            <div className="grid grid-cols-3 gap-2.5">
              {KIND_OPTIONS.map((opt) => {
                const active = form.kind === opt.kind;
                return (
                  <button
                    key={opt.kind}
                    type="button"
                    onClick={() => setForm({ ...form, kind: opt.kind })}
                    className={cn(
                      "flex flex-col items-start gap-1 rounded-xl border p-2.5 text-left transition-all sm:p-3",
                      active
                        ? "border-chrome-2 bg-chrome-2/10 shadow-xs ring-1 ring-chrome-2/40"
                        : "border-ink/12 bg-paper hover:border-ink/25"
                    )}
                  >
                    <opt.icon
                      className={cn(
                        "size-4",
                        active ? "text-chrome-2" : "text-ink-soft"
                      )}
                      strokeWidth={1.7}
                    />
                    <span className="text-[0.84rem] font-semibold text-ink">
                      {opt.label}
                    </span>
                    <span className="text-[0.68rem] text-ink-soft">
                      {opt.route}
                    </span>
                  </button>
                );
              })}
            </div>

            <Field
              label="URL Slug"
              hint="Auto-generated from title if left empty."
            >
              <input
                value={form.slug}
                onChange={(e) => setForm({ ...form, slug: e.target.value })}
                placeholder={slugPreview}
                className={cn(input, "font-mono text-[0.8rem]")}
              />
            </Field>
          </Step>

          <Step
            id="step-basics"
            n={2}
            title="Basics"
            hint="Card title, category tag presets, year, and delivery status."
            done={Boolean(form.title.trim() && form.tag.trim())}
          >
            <Field label="Title">
              <input
                value={form.title}
                onChange={(e) => setForm({ ...form, title: e.target.value })}
                className={input}
                placeholder="SiteReady Pro"
              />
            </Field>

            <div>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="label">Quick Tag Presets</span>
              </div>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {TAG_PRESETS.map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => setForm({ ...form, tag: preset })}
                    className={cn(
                      "rounded-full border px-2.5 py-0.5 text-[0.7rem] font-medium transition-colors",
                      form.tag === preset
                        ? "border-chrome-2 bg-chrome-2 text-white"
                        : "border-ink/12 bg-paper text-ink-soft hover:border-ink/30 hover:text-ink"
                    )}
                  >
                    {preset}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid gap-3.5 sm:grid-cols-3">
              <Field label="Tag">
                <input
                  value={form.tag}
                  onChange={(e) => setForm({ ...form, tag: e.target.value })}
                  className={input}
                />
              </Field>
              <Field label="Year">
                <input
                  value={form.year}
                  onChange={(e) => setForm({ ...form, year: e.target.value })}
                  className={input}
                />
              </Field>
              <Field label="Status (optional)">
                <input
                  value={form.status ?? ""}
                  onChange={(e) => setForm({ ...form, status: e.target.value })}
                  placeholder="Live / WIP"
                  className={input}
                />
              </Field>
            </div>
          </Step>

          <Step
            id="step-story"
            n={3}
            title="Case Study Narrative"
            hint="Paste numbered lists, bullets, headings & **bold** directly — formatting is preserved live."
            done={Boolean(form.summary.trim() || form.about.trim())}
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-[0.72rem] text-ink-soft">
                Supports <code className="rounded bg-ink/[0.06] px-1 font-mono text-[0.68rem]">1.</code> numbered lists,{" "}
                <code className="rounded bg-ink/[0.06] px-1 font-mono text-[0.68rem]">-</code> bullets,{" "}
                <code className="rounded bg-ink/[0.06] px-1 font-mono text-[0.68rem]">###</code> headings &amp;{" "}
                <code className="rounded bg-ink/[0.06] px-1 font-mono text-[0.68rem]">**bold**</code>
              </p>
              <button
                type="button"
                onClick={() => setStoryPreview((v) => !v)}
                className={cn(
                  "inline-flex cursor-pointer items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[0.72rem] font-medium transition-colors",
                  storyPreview
                    ? "border-chrome-2 bg-chrome-2 text-white"
                    : "border-ink/15 bg-paper text-ink-soft hover:text-ink"
                )}
              >
                {storyPreview ? <EyeOff className="size-3.5" /> : <Eye className="size-3.5" />}
                {storyPreview ? "Back to Edit" : "Live Preview"}
              </button>
            </div>

            {storyPreview ? (
              <div className="space-y-5 rounded-xl border border-ink/12 bg-paper p-4 sm:p-5">
                {form.about.trim() ? (
                  <div>
                    <span className="label">About this project</span>
                    <StructuredText text={form.about} className="mt-2.5" />
                  </div>
                ) : null}
                {form.problem.trim() ? (
                  <div className="border-t border-ink/10 pt-4">
                    <span className="label">The Challenge</span>
                    <StructuredText text={form.problem} className="mt-2.5" />
                  </div>
                ) : null}
                {form.solution.trim() ? (
                  <div className="border-t border-ink/10 pt-4">
                    <span className="label">The Solution</span>
                    <StructuredText text={form.solution} className="mt-2.5" />
                  </div>
                ) : null}
                {!form.about.trim() && !form.problem.trim() && !form.solution.trim() ? (
                  <p className="text-[0.82rem] text-ink-soft">
                    Paste or type in About, Problem, or Solution to preview how it will look live.
                  </p>
                ) : null}
              </div>
            ) : (
              <>
                <Field label="Short summary" hint="One or two punchy sentences.">
                  <textarea
                    rows={2}
                    value={form.summary}
                    onChange={(e) => setForm({ ...form, summary: e.target.value })}
                    className={cn(input, "resize-y")}
                  />
                </Field>
                <Field
                  label="About this build"
                  hint="Paste directly from Google Docs, ChatGPT, or Notion — numbering & style stay intact."
                >
                  <textarea
                    rows={5}
                    value={form.about}
                    onChange={(e) => setForm({ ...form, about: e.target.value })}
                    onPaste={(e) =>
                      handleStructuredPaste(e, form.about, (next) =>
                        setForm((prev) => ({ ...prev, about: next }))
                      )
                    }
                    className={cn(input, "resize-y leading-relaxed")}
                    placeholder={"Overview paragraph...\n\n1. First highlight\n2. Second highlight"}
                  />
                </Field>
                <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
                  <Field label="Problem">
                    <textarea
                      rows={4}
                      value={form.problem}
                      onChange={(e) =>
                        setForm({ ...form, problem: e.target.value })
                      }
                      onPaste={(e) =>
                        handleStructuredPaste(e, form.problem, (next) =>
                          setForm((prev) => ({ ...prev, problem: next }))
                        )
                      }
                      className={cn(input, "resize-y leading-relaxed")}
                      placeholder={"1. Challenge one\n2. Challenge two"}
                    />
                  </Field>
                  <Field label="Solution">
                    <textarea
                      rows={4}
                      value={form.solution}
                      onChange={(e) =>
                        setForm({ ...form, solution: e.target.value })
                      }
                      onPaste={(e) =>
                        handleStructuredPaste(e, form.solution, (next) =>
                          setForm((prev) => ({ ...prev, solution: next }))
                        )
                      }
                      className={cn(input, "resize-y leading-relaxed")}
                      placeholder={"1. Solution step one\n2. Solution step two"}
                    />
                  </Field>
                </div>
              </>
            )}
            <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
              <Field label="Outcome / Result">
                <input
                  value={form.result ?? ""}
                  onChange={(e) => setForm({ ...form, result: e.target.value })}
                  placeholder="e.g. 40% faster checkout"
                  className={input}
                />
              </Field>
              <Field label="Client (Freelance)">
                <input
                  value={form.client ?? ""}
                  onChange={(e) => setForm({ ...form, client: e.target.value })}
                  placeholder="Client or company name"
                  className={input}
                />
              </Field>
            </div>
          </Step>

          <Step
            id="step-links"
            n={4}
            title="Tech Stack & Links"
            hint="Separate tags with commas."
            done={Boolean(
              techRaw.trim() || form.liveUrl?.trim() || form.repoUrl?.trim()
            )}
          >
            <Field label="Tech stack">
              <input
                value={techRaw}
                onChange={(e) => setTechRaw(e.target.value)}
                className={input}
                placeholder="React, TypeScript, Node.js, Firebase"
              />
            </Field>
            <Field label="Key features">
              <input
                value={featuresRaw}
                onChange={(e) => setFeaturesRaw(e.target.value)}
                className={input}
                placeholder="Auth, Dashboard, Real-time Sync"
              />
            </Field>
            <div className="grid gap-3.5 sm:grid-cols-2">
              <Field label="Live URL">
                <input
                  value={form.liveUrl ?? ""}
                  onChange={(e) =>
                    setForm({ ...form, liveUrl: e.target.value })
                  }
                  placeholder="https://…"
                  className={cn(input, "font-mono text-[0.8rem]")}
                />
              </Field>
              <Field label="GitHub Repo">
                <input
                  value={form.repoUrl ?? ""}
                  onChange={(e) =>
                    setForm({ ...form, repoUrl: e.target.value })
                  }
                  placeholder="https://github.com/…"
                  className={cn(input, "font-mono text-[0.8rem]")}
                />
              </Field>
            </div>

            {form.kind === "app" ? (
              <div className="rounded-xl border border-ink/12 bg-paper p-4">
                <span className="label">App Build File (APK / IPA / ZIP)</span>
                <label className="mt-2.5 grid cursor-pointer place-items-center rounded-xl border border-dashed border-ink/25 bg-paper-tint/50 px-5 py-5 text-center transition-colors hover:border-chrome-2/60">
                  <Download className="size-5 text-ink/45" strokeWidth={1.5} />
                  <span className="mt-2 text-[0.9rem] font-medium text-ink">
                    {uploading ? "Uploading…" : "Click to upload app package"}
                  </span>
                  <span className="caption mt-0.5">APK, AAB, IPA or ZIP</span>
                  <input
                    type="file"
                    accept=".apk,.aab,.ipa,.zip,application/octet-stream"
                    onChange={(e) => {
                      void addAppBuild(e.target.files?.[0] ?? null);
                      e.target.value = "";
                    }}
                    className="hidden"
                  />
                </label>

                <div className="mt-3 grid gap-3 sm:grid-cols-2">
                  <Field label="Download URL">
                    <input
                      value={form.downloadUrl ?? ""}
                      onChange={(e) =>
                        setForm({ ...form, downloadUrl: e.target.value })
                      }
                      placeholder="https://…"
                      className={cn(input, "font-mono text-[0.8rem]")}
                    />
                  </Field>
                  <Field label="Button label">
                    <input
                      value={form.downloadLabel ?? ""}
                      onChange={(e) =>
                        setForm({ ...form, downloadLabel: e.target.value })
                      }
                      placeholder="Download APK"
                      className={input}
                    />
                  </Field>
                </div>
              </div>
            ) : null}
          </Step>

          <Step
            id="step-media"
            n={5}
            title="Images & Gallery"
            hint="Drag & drop files, browse computer, or paste an image URL. First image acts as cover."
            done={form.images.length > 0}
          >
            {/* Working Drag-and-Drop Zone & Responsive Animated Uploader */}
            {uploading ? (
              <div
                role="status"
                aria-live="polite"
                className="relative overflow-hidden rounded-2xl border border-chrome-2/35 bg-gradient-to-br from-chrome-2/[0.06] via-paper to-chrome-3/[0.06] p-4 shadow-sm sm:p-5 dark:from-chrome-2/[0.12] dark:via-[#141222] dark:to-chrome-3/[0.08]"
              >
                {/* Top animated status accent line */}
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-x-0 top-0 h-[2px] bg-gradient-to-r from-violet-500 via-fuchsia-400 to-sky-400"
                />

                {(() => {
                  const stage = uploadProgress?.stage ?? "compressing";
                  const pct = Math.max(
                    0,
                    Math.min(100, Math.round(uploadProgress?.progress ?? 8))
                  );
                  const isConnecting =
                    stage === "uploading" &&
                    (uploadProgress?.bytesTransferred ?? 0) === 0;
                  const orig = uploadProgress?.originalSize ?? 0;
                  const comp =
                    uploadProgress?.compressedSize ||
                    uploadProgress?.totalBytes ||
                    0;
                  const savedPct =
                    orig > 0 && comp > 0 && comp < orig
                      ? Math.round(((orig - comp) / orig) * 100)
                      : 0;
                  const stageLabel =
                    stage === "compressing"
                      ? "Optimizing to WebP…"
                      : stage === "done"
                        ? "Upload complete"
                        : isConnecting
                          ? "Preparing upload…"
                          : "Uploading image…";

                  const steps = [
                    {
                      label: "Optimize",
                      active: stage === "compressing",
                      done: stage === "uploading" || stage === "done",
                    },
                    {
                      label: "Upload",
                      active: stage === "uploading",
                      done: stage === "done",
                    },
                    {
                      label: "Ready",
                      active: false,
                      done: stage === "done",
                    },
                  ];

                  return (
                    <div className="space-y-3.5">
                      {/* Header row: animated icon + stage text + live percentage */}
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex min-w-0 items-center gap-3">
                          <div className="relative grid size-10 shrink-0 place-items-center rounded-xl bg-gradient-to-br from-violet-500/18 to-sky-500/18 text-chrome-2 ring-1 ring-chrome-2/30">
                            {stage === "done" ? (
                              <Check className="size-4.5 text-emerald-500" strokeWidth={2.4} />
                            ) : (
                              <RefreshCw className="size-4 animate-spin" strokeWidth={2.2} />
                            )}
                          </div>
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                              <p className="text-[0.9rem] font-semibold leading-tight text-ink">
                                {stageLabel}
                              </p>
                              {uploadBatch && uploadBatch.total > 1 ? (
                                <span className="rounded-md bg-ink/[0.06] px-1.5 py-0.5 font-mono text-[0.62rem] font-semibold text-ink-soft">
                                  {uploadBatch.index}/{uploadBatch.total}
                                </span>
                              ) : null}
                            </div>
                            <p className="mt-0.5 truncate font-mono text-[0.7rem] text-ink-soft">
                              {uploadProgress?.fileName || "Processing selected image"}
                            </p>
                          </div>
                        </div>

                        <span className="shrink-0 font-mono text-[1rem] font-bold tabular-nums text-ink">
                          {pct}%
                        </span>
                      </div>

                      {/* 3-Step Visual Progress Pills */}
                      <div className="grid grid-cols-3 gap-1.5">
                        {steps.map((st) => (
                          <div
                            key={st.label}
                            className={cn(
                              "flex items-center justify-center gap-1 rounded-lg border px-2 py-1 text-[0.66rem] font-semibold transition-colors",
                              st.done
                                ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
                                : st.active
                                  ? "border-chrome-2/40 bg-chrome-2/12 text-chrome-2"
                                  : "border-ink/10 bg-ink/[0.02] text-ink-soft/70"
                            )}
                          >
                            {st.done ? (
                              <Check className="size-3 shrink-0" strokeWidth={2.4} />
                            ) : (
                              <span
                                className={cn(
                                  "size-1.5 shrink-0 rounded-full",
                                  st.active
                                    ? "bg-chrome-2 animate-pulse"
                                    : "bg-ink-soft/35"
                                )}
                              />
                            )}
                            <span className="truncate">{st.label}</span>
                          </div>
                        ))}
                      </div>

                      {/* GPU-Smooth Shimmer Progress Bar */}
                      <div className="space-y-1.5">
                        <div className="relative h-2.5 w-full overflow-hidden rounded-full bg-ink/10">
                          <div
                            className="relative h-full overflow-hidden rounded-full bg-gradient-to-r from-violet-600 via-indigo-500 to-sky-400 transition-[width] duration-300 ease-out"
                            style={{ width: `${Math.max(6, pct)}%` }}
                          >
                            <span
                              aria-hidden="true"
                              className="absolute inset-0 -translate-x-full bg-gradient-to-r from-transparent via-white/45 to-transparent animate-[shimmer_1.4s_ease-in-out_infinite]"
                            />
                          </div>
                        </div>

                        {/* Responsive size & transfer stats */}
                        {uploadProgress ? (
                          <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 font-mono text-[0.68rem] text-ink-soft">
                            <span className="inline-flex flex-wrap items-center gap-1.5">
                              {orig > 0 && comp > 0 ? (
                                <>
                                  <span>
                                    {formatBytes(orig)} →{" "}
                                    <strong className="font-semibold text-ink">
                                      {formatBytes(comp)}
                                    </strong>
                                  </span>
                                  {savedPct > 0 ? (
                                    <span className="rounded bg-emerald-500/12 px-1.5 py-0.2 text-[0.62rem] font-bold text-emerald-700 dark:text-emerald-300">
                                      -{savedPct}%
                                    </span>
                                  ) : null}
                                </>
                              ) : (
                                <span>{formatBytes(uploadProgress.totalBytes)}</span>
                              )}
                            </span>

                            <span className="tabular-nums">
                              {isConnecting
                                ? "Connecting…"
                                : `${formatBytes(uploadProgress.bytesTransferred)} / ${formatBytes(uploadProgress.totalBytes)}`}
                            </span>
                          </div>
                        ) : null}
                      </div>

                      {/* Footer Cancel Action */}
                      <div className="flex items-center justify-end border-t border-ink/8 pt-2.5 dark:border-white/8">
                        <button
                          type="button"
                          onClick={() => {
                            uploadCancelledRef.current = true;
                            setUploading(false);
                            setUploadProgress(null);
                            setUploadBatch(null);
                          }}
                          className="inline-flex min-h-[34px] w-full cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-destructive/35 bg-destructive/10 px-3.5 py-1.5 text-[0.72rem] font-semibold text-destructive transition-colors hover:bg-destructive/18 sm:w-auto"
                        >
                          <X className="size-3.5" strokeWidth={2} /> Cancel upload
                        </button>
                      </div>
                    </div>
                  );
                })()}
              </div>
            ) : (
              <label
                onDragOver={(e) => {
                  e.preventDefault();
                  setDragOver(true);
                }}
                onDragLeave={() => setDragOver(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setDragOver(false);
                  void addImages(e.dataTransfer.files);
                }}
                className={cn(
                  "group grid cursor-pointer place-items-center rounded-2xl border-2 border-dashed px-4 py-6 text-center transition-all duration-200 sm:px-6 sm:py-7",
                  dragOver
                    ? "border-chrome-2 bg-chrome-2/10 ring-4 ring-chrome-2/15"
                    : "border-ink/18 bg-paper hover:border-chrome-2/60 hover:bg-chrome-2/[0.03]"
                )}
              >
                <span className="grid size-11 place-items-center rounded-xl bg-chrome-2/10 text-chrome-2 ring-1 ring-chrome-2/20 transition-transform duration-200 group-hover:scale-105">
                  <ImagePlus className="size-5" strokeWidth={1.7} />
                </span>
                <span className="mt-3 text-[0.92rem] font-semibold text-ink">
                  {dragOver
                    ? "Drop images here to upload"
                    : "Drop images here or click to browse"}
                </span>
                <span className="mt-1 text-[0.76rem] text-ink-soft">
                  Auto-optimizes images to fast WebP before saving
                </span>
                <div className="mt-3 flex flex-wrap items-center justify-center gap-1.5">
                  {["PNG", "JPG", "WebP", "Multi-upload"].map((badge) => (
                    <span
                      key={badge}
                      className="rounded-md border border-ink/10 bg-paper-tint px-2 py-0.5 font-mono text-[0.62rem] font-semibold uppercase tracking-wider text-ink-soft"
                    >
                      {badge}
                    </span>
                  ))}
                </div>
                <input
                  type="file"
                  accept="image/*"
                  multiple
                  onChange={(e) => {
                    void addImages(e.target.files);
                    e.target.value = "";
                  }}
                  className="hidden"
                />
              </label>
            )}

            {/* Responsive External Image URL Bar (fixed icon overlap via !pl-10) */}
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
              <div className="relative min-w-0 flex-1">
                <Link2
                  aria-hidden="true"
                  className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-ink-soft/75"
                  strokeWidth={1.8}
                />
                <input
                  type="url"
                  value={urlInput}
                  onChange={(e) => setUrlInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      addImageUrl();
                    }
                  }}
                  placeholder="Or paste an image URL (https://…)"
                  className={cn(input, "!mt-0 !pl-10 !pr-3 text-[0.84rem]")}
                />
              </div>
              <button
                type="button"
                onClick={addImageUrl}
                className="press-btn-outline min-h-[44px] w-full shrink-0 justify-center !px-4 sm:min-h-[42px] sm:w-auto cursor-pointer"
              >
                <Plus className="size-3.5" strokeWidth={2} /> Add URL
              </button>
            </div>

            {form.images.length ? (
              <ul className="grid grid-cols-1 gap-2.5">
                {form.images.map((src, i) => {
                  const meta = imageMetadata[src];
                  return (
                    <li
                      key={`${src}-${i}`}
                      className="flex flex-col justify-between gap-3 rounded-xl border border-ink/12 bg-paper p-2.5 sm:flex-row sm:items-center"
                    >
                      <div className="flex min-w-0 flex-1 items-center gap-3">
                        <img
                          src={src}
                          alt=""
                          className="size-14 shrink-0 rounded-lg border border-ink/12 object-cover"
                        />
                        <div className="min-w-0 flex-1">
                          <span
                            className={cn(
                              "inline-flex items-center rounded-md px-2 py-0.5 text-[0.68rem] font-semibold uppercase tracking-wider",
                              i === 0
                                ? "border border-chrome-2/35 bg-chrome-2/12 text-chrome-2"
                                : "bg-ink/[0.06] text-ink-soft"
                            )}
                          >
                            {i === 0 ? "★ Cover Image" : `Image ${i + 1}`}
                          </span>
                          {meta ? (
                            <div className="mt-1 flex flex-wrap items-center gap-1.5 font-mono text-[0.7rem] text-ink-soft">
                              <span>{formatBytes(meta.originalSize)}</span>
                              <span>→</span>
                              <span className="font-semibold text-emerald-600 dark:text-emerald-400">
                                {formatBytes(meta.compressedSize)}
                              </span>
                            </div>
                          ) : (
                            <p className="caption mt-1 truncate font-mono text-[0.7rem]">
                              {src.startsWith("data:")
                                ? `WebP ~${formatBytes(Math.round((src.length * 3) / 4))}`
                                : src.split("/").pop() || src}
                            </p>
                          )}
                        </div>
                      </div>

                      <div className="flex w-full shrink-0 items-center justify-end gap-1.5 border-t border-ink/8 pt-2 sm:w-auto sm:border-t-0 sm:pt-0">
                        <button
                          type="button"
                          onClick={() => moveImage(i, -1)}
                          disabled={i === 0}
                          title="Move up"
                          className="grid size-8 place-items-center rounded-lg border border-ink/12 text-ink hover:bg-chrome-2/10 disabled:opacity-30"
                        >
                          <ChevronUp className="size-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => moveImage(i, 1)}
                          disabled={i === form.images.length - 1}
                          title="Move down"
                          className="grid size-8 place-items-center rounded-lg border border-ink/12 text-ink hover:bg-chrome-2/10 disabled:opacity-30"
                        >
                          <ChevronDown className="size-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setForm({
                              ...form,
                              images: form.images.filter((_, x) => x !== i),
                            })
                          }
                          title="Remove"
                          className="grid size-8 place-items-center rounded-lg border border-destructive/25 text-destructive hover:bg-destructive/12"
                        >
                          <Trash2 className="size-4" />
                        </button>
                      </div>
                    </li>
                  );
                })}
              </ul>
            ) : null}
          </Step>
        </div>

        {/* Bottom Studio Action Bar (static on mobile so it never overlaps inputs, sticky on desktop) */}
        <div className="mt-6 flex flex-col items-stretch justify-between gap-3 rounded-2xl border border-ink/12 bg-paper/95 p-3 shadow-sm backdrop-blur-md sm:sticky sm:bottom-3 sm:z-20 sm:flex-row sm:flex-wrap sm:items-center sm:shadow-lg">
          <label className="flex cursor-pointer items-center gap-2.5 rounded-xl px-2 py-1 text-[0.84rem] font-medium text-ink transition-colors hover:bg-ink/[0.04]">
            <input
              type="checkbox"
              checked={Boolean(form.featured)}
              onChange={(e) => setForm({ ...form, featured: e.target.checked })}
              className="size-4 accent-[var(--chrome-2)]"
            />
            <Star
              className={cn(
                "size-4",
                form.featured
                  ? "fill-amber-400 text-amber-500"
                  : "text-ink-soft"
              )}
            />
            <span>Feature on Home</span>
          </label>

          <div className="flex w-full items-center gap-2 sm:w-auto sm:justify-end">
            <button
              type="button"
              onClick={reset}
              className="press-btn-outline flex-1 justify-center !py-2 !px-3.5 sm:flex-none"
            >
              Reset
            </button>
            <button
              type="submit"
              disabled={busy}
              className="press-btn flex-1 justify-center !py-2.5 !px-5 disabled:opacity-50 sm:flex-none"
            >
              {editing ? (
                <Check className="size-4" strokeWidth={2} />
              ) : (
                <Plus className="size-4" strokeWidth={2} />
              )}
              {busy ? "Saving…" : editing ? "Save Changes" : "Publish Entry"}
            </button>
          </div>
        </div>
      </form>

      {/* ─── Right: Searchable Published Library ─── */}
      <div className="plate min-w-0 rounded-2xl p-5 sm:p-6 xl:col-span-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <span className="label">Published Catalog ({items.length})</span>
            <p className="mt-0.5 text-[0.78rem] text-ink-soft">
              One-click star to feature on Home, inspect live page, clone or edit.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {demoCount > 0 ? (
              <button
                type="button"
                onClick={() => void removeDemoEntries()}
                disabled={busy}
                className="press-btn-outline !py-1.5 !px-3 !text-[0.74rem] text-amber-600 dark:text-amber-400"
              >
                Clean Demo ({demoCount})
              </button>
            ) : null}
            <button
              type="button"
              onClick={() => void load()}
              className="press-btn-outline !py-1.5 !px-3 !text-[0.76rem]"
            >
              <RefreshCw
                className={cn("size-3.5", loading && "animate-spin")}
                strokeWidth={1.6}
              />{" "}
              Refresh
            </button>
          </div>
        </div>

        {/* Search + Sort Toolbar */}
        <div className="mt-4 flex flex-col gap-2.5 sm:flex-row">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 size-4 text-ink-soft" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search title, tag, or tech stack…"
              className={cn(input, "!mt-0 pl-9 text-[0.84rem]")}
            />
          </div>
          <select
            value={sortBy}
            onChange={(e) =>
              setSortBy(e.target.value as "default" | "year" | "alpha")
            }
            aria-label="Sort catalog"
            className={cn(input, "!mt-0 sm:w-36 text-[0.82rem]")}
          >
            <option value="default">Default order</option>
            <option value="year">Newest year</option>
            <option value="alpha">Title A → Z</option>
          </select>
        </div>

        {/* Filter Category Pills */}
        <div className="mt-3 flex flex-wrap gap-1.5 border-b border-ink/10 pb-3.5">
          {[
            { id: "all" as const, label: `All (${items.length})` },
            {
              id: "project" as const,
              label: `Projects (${items.filter((i) => i.kind === "project").length})`,
            },
            {
              id: "app" as const,
              label: `Apps (${items.filter((i) => i.kind === "app").length})`,
            },
            {
              id: "freelance" as const,
              label: `Freelance (${items.filter((i) => i.kind === "freelance").length})`,
            },
            {
              id: "featured" as const,
              label: `★ Featured (${items.filter((i) => Boolean(i.featured)).length})`,
            },
          ].map((pill) => (
            <button
              key={pill.id}
              type="button"
              onClick={() => setKindFilter(pill.id)}
              className={cn(
                "rounded-lg border px-2.5 py-1 text-[0.72rem] font-medium transition-colors",
                kindFilter === pill.id
                  ? "border-chrome-2 bg-chrome-2 text-white"
                  : "border-ink/12 bg-paper text-ink-soft hover:border-ink/25 hover:text-ink"
              )}
            >
              {pill.label}
            </button>
          ))}
        </div>

        {loading && !items.length ? (
          <div className="mt-4 space-y-3">
            {[1, 2, 3, 4].map((n) => (
              <div key={n} className="skeleton h-20 w-full rounded-xl" />
            ))}
          </div>
        ) : null}

        {!loading && filteredItems.length === 0 ? (
          <EmptyState
            icon={LayoutGrid}
            message={
              searchQuery || kindFilter !== "all"
                ? "No entries match your filter."
                : "No published entries yet."
            }
          />
        ) : null}

        <ul className="mt-4 grid gap-3">
          {filteredItems.map((item) => {
            const itemRoute =
              item.kind === "app"
                ? `/apps/${item.slug}`
                : item.kind === "freelance"
                ? `/freelance/${item.slug}`
                : `/projects/${item.slug}`;
            const isDeleting = confirmDeleteId === item.id;

            return (
              <li
                key={item.id}
                className={cn(
                  "group rounded-xl border bg-paper p-3.5 transition-all min-w-0",
                  editing === item.id
                    ? "border-chrome-2 bg-chrome-2/[0.04] ring-1 ring-chrome-2/30"
                    : "border-ink/10 hover:border-ink/25"
                )}
              >
                <div className="flex items-start gap-3.5">
                  <div className="relative size-14 shrink-0 overflow-hidden rounded-lg border border-ink/10 bg-paper-tint">
                    {item.images?.[0] ? (
                      <img
                        src={item.images[0]}
                        alt=""
                        className="size-full object-cover"
                      />
                    ) : (
                      <span className="grid size-full place-items-center text-[0.65rem] text-ink-soft">
                        No img
                      </span>
                    )}
                    <span className="absolute bottom-0.5 right-0.5 rounded bg-ink/80 px-1 text-[0.58rem] font-semibold text-paper">
                      {item.images?.length ?? 0}
                    </span>
                  </div>

                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <p className="truncate text-[0.96rem] font-semibold text-ink">
                        {item.title}
                      </p>
                      <span className="rounded-md bg-ink/[0.06] px-1.5 py-0.5 text-[0.62rem] font-semibold uppercase tracking-wider text-ink-soft">
                        {item.kind}
                      </span>
                      {item.featured ? (
                        <span className="inline-flex items-center gap-0.5 rounded-md bg-amber-500/15 px-1.5 py-0.5 text-[0.62rem] font-semibold text-amber-600 dark:text-amber-300">
                          ★ Home
                        </span>
                      ) : null}
                    </div>

                    <p className="mt-0.5 truncate text-[0.76rem] text-ink-soft">
                      {item.tag} · {item.year}
                      {item.liveUrl ? " · Live" : ""}
                      {item.repoUrl ? " · Repo" : ""}
                    </p>

                    {item.tech?.length ? (
                      <div className="mt-2 flex flex-wrap gap-1">
                        {item.tech.slice(0, 4).map((t) => (
                          <span
                            key={t}
                            className="rounded border border-ink/10 bg-paper-tint/70 px-1.5 py-0.5 text-[0.64rem] text-ink-soft"
                          >
                            {t}
                          </span>
                        ))}
                      </div>
                    ) : null}
                  </div>
                </div>

                {/* Action Bar */}
                <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-ink/8 pt-2.5">
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      disabled={togglingFeaturedId === item.id}
                      onClick={() => void toggleFeaturedQuick(item)}
                      title={
                        item.featured
                          ? "Remove from Home page"
                          : "Feature on Home page"
                      }
                      className={cn(
                        "inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[0.7rem] font-medium transition-colors",
                        item.featured
                          ? "border-amber-500/40 bg-amber-500/12 text-amber-600 dark:text-amber-300"
                          : "border-ink/12 text-ink-soft hover:text-ink"
                      )}
                    >
                      <Star
                        className={cn(
                          "size-3.5",
                          item.featured && "fill-amber-400"
                        )}
                      />
                      {item.featured ? "Featured" : "Feature"}
                    </button>

                    <a
                      href={itemRoute}
                      target="_blank"
                      rel="noreferrer noopener"
                      title="Open live page"
                      className="inline-flex items-center gap-1 rounded-lg border border-ink/12 px-2 py-1 text-[0.7rem] font-medium text-ink-soft transition-colors hover:border-ink/25 hover:text-ink"
                    >
                      <ExternalLink className="size-3" /> Live
                    </a>
                  </div>

                  {isDeleting ? (
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => void remove(item.id)}
                        className="rounded-lg bg-destructive px-2.5 py-1 text-[0.7rem] font-semibold text-white hover:opacity-90"
                      >
                        Confirm Delete
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(null)}
                        className="rounded-lg border border-ink/15 px-2.5 py-1 text-[0.7rem] text-ink-soft hover:text-ink"
                      >
                        Cancel
                      </button>
                    </div>
                  ) : (
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => cloneEntry(item)}
                        title="Duplicate as new draft"
                        className="grid size-8 place-items-center rounded-lg border border-ink/12 text-ink-soft transition-colors hover:border-ink/30 hover:text-ink"
                      >
                        <CopyPlus className="size-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => startEdit(item)}
                        title={`Edit ${item.title}`}
                        className="inline-flex items-center gap-1 rounded-lg border border-ink/15 bg-paper px-2.5 py-1 text-[0.72rem] font-medium text-ink transition-colors hover:border-chrome-2 hover:text-chrome-2"
                      >
                        <Pencil className="size-3.5" /> Edit
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(item.id)}
                        title={`Delete ${item.title}`}
                        className="grid size-8 place-items-center rounded-lg border border-ink/12 text-ink-soft transition-colors hover:border-destructive/40 hover:bg-destructive/10 hover:text-destructive"
                      >
                        <Trash2 className="size-3.5" />
                      </button>
                    </div>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      </div>
    </div>
  );
}

/* ---------------- inbox ---------------- */

function InboxPanel({
  onUnreadChange,
}: {
  onUnreadChange?: (count: number) => void;
}) {
  const [messages, setMessages] = useState<Message[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<"all" | "unread" | "read" | "replied">("all");
  const [queryText, setQueryText] = useState("");
  const [replyFor, setReplyFor] = useState<string | null>(null);
  const [replyText, setReplyText] = useState("");
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [copiedEmail, setCopiedEmail] = useState<string | null>(null);
  const [markingAll, setMarkingAll] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const db = await getDb();
      const { collection, getDocs, orderBy, query } = await import(
        "firebase/firestore"
      );
      const snap = await getDocs(
        query(collection(db, "messages"), orderBy("createdAt", "desc"))
      );
      setMessages(
        snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<Message, "id">),
        }))
      );
    } catch (err) {
      console.error("[Admin] Could not load messages from Firestore:", err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  // True unread = neither read nor replied yet
  useEffect(() => {
    onUnreadChange?.(messages.filter((m) => !m.read && !m.replied).length);
  }, [messages, onUnreadChange]);

  async function markRead(m: Message, nextRead: boolean) {
    try {
      const db = await getDb();
      const { doc, updateDoc } = await import("firebase/firestore");
      const now = Date.now();
      await updateDoc(doc(db, "messages", m.id), {
        read: nextRead,
        ...(nextRead ? { readAt: now } : {}),
      });
      setMessages((prev) =>
        prev.map((x) =>
          x.id === m.id
            ? nextRead
              ? { ...x, read: true, readAt: now }
              : { ...x, read: false }
            : x
        )
      );
      toast.success(nextRead ? "Marked as read." : "Marked as unread.");
    } catch {
      toast.error("Could not update read status.");
    }
  }

  async function markAllRead() {
    const targets = messages.filter((m) => !m.read && !m.replied);
    if (!targets.length) return;
    setMarkingAll(true);
    try {
      const db = await getDb();
      const { doc, writeBatch } = await import("firebase/firestore");
      const batch = writeBatch(db);
      const now = Date.now();
      for (const m of targets) {
        batch.update(doc(db, "messages", m.id), { read: true, readAt: now });
      }
      await batch.commit();
      setMessages((prev) =>
        prev.map((x) =>
          !x.read && !x.replied ? { ...x, read: true, readAt: now } : x
        )
      );
      toast.success(`Marked ${targets.length} message(s) as read.`);
    } catch {
      toast.error("Could not mark all as read.");
    } finally {
      setMarkingAll(false);
    }
  }

  async function toggleReplied(m: Message) {
    const next = !m.replied;
    try {
      const db = await getDb();
      const { doc, updateDoc } = await import("firebase/firestore");
      await updateDoc(doc(db, "messages", m.id), {
        replied: next,
        ...(next ? { read: true, readAt: Date.now() } : {}),
      });
      setMessages((prev) =>
        prev.map((x) =>
          x.id === m.id
            ? next
              ? { ...x, replied: true, read: true, readAt: Date.now() }
              : { ...x, replied: false }
            : x
        )
      );
      toast.success(next ? "Marked as replied." : "Marked as pending reply.");
    } catch {
      toast.error("Could not update status.");
    }
  }

  async function sendReply(m: Message) {
    try {
      const db = await getDb();
      const { doc, updateDoc } = await import("firebase/firestore");
      await updateDoc(doc(db, "messages", m.id), {
        read: true,
        readAt: Date.now(),
        replied: true,
        reply: replyText,
      });
      window.location.href = `mailto:${m.email}?subject=${encodeURIComponent(
        `Re: your enquiry — Chetan Prajapat`
      )}&body=${encodeURIComponent(replyText)}`;
      setReplyFor(null);
      setReplyText("");
      await load();
    } catch {
      toast.error("Could not save the reply.");
    }
  }

  async function remove(id: string) {
    try {
      const db = await getDb();
      const { doc, deleteDoc } = await import("firebase/firestore");
      await deleteDoc(doc(db, "messages", id));
      setMessages((p) => p.filter((m) => m.id !== id));
      setConfirmDeleteId(null);
      toast.success("Message removed.");
    } catch {
      toast.error("Could not delete message.");
    }
  }

  function copyEmail(email: string) {
    void navigator.clipboard?.writeText(email);
    setCopiedEmail(email);
    toast.success("Email copied to clipboard.");
    setTimeout(() => setCopiedEmail(null), 1800);
  }

  const unreadCount = useMemo(
    () => messages.filter((m) => !m.read && !m.replied).length,
    [messages]
  );
  const readCount = useMemo(
    () => messages.filter((m) => Boolean(m.read) && !m.replied).length,
    [messages]
  );
  const repliedCount = useMemo(
    () => messages.filter((m) => Boolean(m.replied)).length,
    [messages]
  );

  const visible = useMemo(() => {
    const q = queryText.trim().toLowerCase();
    return messages.filter((m) => {
      if (filter === "unread" && (m.read || m.replied)) return false;
      if (filter === "read" && (!m.read || m.replied)) return false;
      if (filter === "replied" && !m.replied) return false;
      if (!q) return true;
      return (
        m.name.toLowerCase().includes(q) ||
        m.email.toLowerCase().includes(q) ||
        m.message.toLowerCase().includes(q)
      );
    });
  }, [messages, filter, queryText]);

  return (
    <div className="space-y-5">
      {/* Inbox Toolbar */}
      <div className="plate flex flex-col gap-3 rounded-2xl p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5">
        <div className="flex flex-wrap items-center gap-2">
          {[
            { id: "all" as const, label: `All (${messages.length})` },
            { id: "unread" as const, label: `Unread (${unreadCount})` },
            { id: "read" as const, label: `Read (${readCount})` },
            { id: "replied" as const, label: `Replied (${repliedCount})` },
          ].map((pill) => (
            <button
              key={pill.id}
              type="button"
              onClick={() => setFilter(pill.id)}
              className={cn(
                "rounded-lg border px-3 py-1.5 text-[0.76rem] font-medium transition-colors",
                filter === pill.id
                  ? "border-chrome-2 bg-chrome-2 text-white"
                  : "border-ink/12 bg-paper text-ink-soft hover:text-ink"
              )}
            >
              {pill.label}
            </button>
          ))}
          {unreadCount > 0 ? (
            <button
              type="button"
              disabled={markingAll}
              onClick={() => void markAllRead()}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-sky-500/30 bg-sky-500/10 px-3 py-1.5 text-[0.74rem] font-semibold text-sky-700 transition-colors hover:bg-sky-500/20 disabled:opacity-50 dark:text-sky-300"
            >
              <Check className="size-3.5" />
              {markingAll ? "Marking…" : "Mark all read"}
            </button>
          ) : null}
        </div>

        <div className="flex items-center gap-2">
          <div className="relative flex-1 sm:w-64">
            <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 size-4 text-ink-soft" />
            <input
              type="search"
              value={queryText}
              onChange={(e) => setQueryText(e.target.value)}
              placeholder="Search sender or message…"
              className={cn(input, "!mt-0 pl-9 text-[0.82rem]")}
            />
          </div>
          <button
            type="button"
            onClick={() => void load()}
            className="press-btn-outline !py-2 !px-3.5"
          >
            <RefreshCw
              className={cn("size-3.5", loading && "animate-spin")}
              strokeWidth={1.6}
            />{" "}
            Refresh
          </button>
        </div>
      </div>

      {!loading && visible.length === 0 ? (
        <div className="plate rounded-2xl p-8">
          <EmptyState
            icon={Inbox}
            message={
              queryText || filter !== "all"
                ? "No messages match this filter."
                : "Your inbox is clean — no client messages yet."
            }
          />
        </div>
      ) : null}

      <div className="grid gap-4">
        {visible.map((m) => (
          <article key={m.id} className="plate rounded-2xl p-5 sm:p-6">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div className="flex items-start gap-3.5 min-w-0">
                <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-gradient-to-br from-chrome-2/20 to-chrome-3/20 font-semibold text-ink">
                  {m.name.trim().charAt(0).toUpperCase() || "?"}
                </span>
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="text-[1.04rem] font-semibold text-ink">
                      {m.name}
                    </p>
                    <span
                      className={cn(
                        "inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[0.66rem] font-semibold uppercase tracking-wider",
                        m.replied
                          ? "bg-emerald-500/12 text-emerald-600 dark:text-emerald-400"
                          : m.read
                            ? "bg-sky-500/12 text-sky-700 dark:text-sky-300"
                            : "bg-amber-500/15 text-amber-700 dark:text-amber-300"
                      )}
                    >
                      {m.replied ? "Replied" : m.read ? "Read" : "New"}
                    </span>
                  </div>

                  <div className="mt-1 flex flex-wrap items-center gap-2 text-[0.8rem] text-ink-soft">
                    <button
                      type="button"
                      onClick={() => copyEmail(m.email)}
                      className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 hover:bg-ink/[0.06] hover:text-ink"
                      title="Copy email"
                    >
                      {m.email}
                      {copiedEmail === m.email ? (
                        <Check className="size-3 text-emerald-500" />
                      ) : (
                        <Copy className="size-3 opacity-60" />
                      )}
                    </button>
                    {m.phone ? <span>· {m.phone}</span> : null}
                  </div>

                  {m.purpose || m.budget ? (
                    <div className="mt-2.5 flex flex-wrap gap-1.5">
                      {m.purpose ? (
                        <span className="rounded-lg border border-chrome-2/25 bg-chrome-2/10 px-2.5 py-0.5 text-[0.7rem] font-medium text-ink">
                          {m.purpose}
                        </span>
                      ) : null}
                      {m.budget ? (
                        <span className="rounded-lg border border-chrome-3/30 bg-chrome-3/12 px-2.5 py-0.5 text-[0.7rem] font-medium text-ink">
                          Budget: {m.budget}
                        </span>
                      ) : null}
                    </div>
                  ) : null}
                </div>
              </div>

              <span className="caption shrink-0">
                {new Date(m.createdAt).toLocaleString()}
              </span>
            </div>

            <div className="mt-4 rounded-xl border border-ink/8 bg-paper-tint/45 p-4 text-[0.94rem] leading-[1.75] text-ink">
              {m.message}
            </div>

            {m.reply ? (
              <p className="mt-3 rounded-lg border-l-2 border-emerald-500 bg-emerald-500/5 px-3 py-2 text-[0.82rem] text-ink-soft">
                <strong className="text-ink">Your reply note:</strong> {m.reply}
              </p>
            ) : null}

            {replyFor === m.id ? (
              <div className="mt-4">
                <textarea
                  rows={3}
                  value={replyText}
                  onChange={(e) => setReplyText(e.target.value)}
                  placeholder="Type your reply… (saves note & opens email client)"
                  className={cn(input, "resize-none")}
                />
                <div className="mt-3 flex gap-2">
                  <button
                    type="button"
                    onClick={() => void sendReply(m)}
                    className="press-btn"
                  >
                    Send reply
                  </button>
                  <button
                    type="button"
                    onClick={() => setReplyFor(null)}
                    className="press-btn-outline"
                  >
                    Cancel
                  </button>
                </div>
              </div>
            ) : (
              <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      if (!m.read && !m.replied) void markRead(m, true);
                      setReplyFor(m.id);
                      setReplyText(m.reply ?? "");
                    }}
                    className="press-btn !py-2 !px-4"
                  >
                    Reply
                  </button>
                  {!m.replied ? (
                    <button
                      type="button"
                      onClick={() => void markRead(m, !m.read)}
                      className="press-btn-outline !py-2 !px-3.5"
                    >
                      <Check className="size-3.5" />
                      {m.read ? "Mark unread" : "Mark read"}
                    </button>
                  ) : null}
                  <button
                    type="button"
                    onClick={() => void toggleReplied(m)}
                    className="press-btn-outline !py-2 !px-3.5"
                  >
                    <MailCheck className="size-3.5" />
                    {m.replied ? "Reopen" : "Mark replied"}
                  </button>
                </div>

                {confirmDeleteId === m.id ? (
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => void remove(m.id)}
                      className="rounded-lg bg-destructive px-3 py-1.5 text-[0.74rem] font-semibold text-white"
                    >
                      Confirm Delete
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteId(null)}
                      className="rounded-lg border border-ink/15 px-2.5 py-1.5 text-[0.74rem] text-ink-soft"
                    >
                      Cancel
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setConfirmDeleteId(m.id)}
                    className="press-btn-outline !py-2 !px-3.5 text-destructive hover:border-destructive/40"
                  >
                    <Trash2 className="size-3.5" /> Delete
                  </button>
                )}
              </div>
            )}
          </article>
        ))}
      </div>
    </div>
  );
}

/* ---------------- reusable analytics table ---------------- */

type TableColumn = {
  header: string;
  align?: "left" | "right";
  width?: string;
  numeric?: boolean;
};

function DataTable({
  title,
  subtitle,
  columns,
  rows,
  empty = "No data yet.",
  maxHeight = "20rem",
  loading = false,
}: {
  title: string;
  subtitle?: string;
  columns: TableColumn[];
  rows: { key: string; cells: React.ReactNode[] }[];
  empty?: string;
  maxHeight?: string;
  loading?: boolean;
}) {
  return (
    <div className="plate min-w-0 overflow-hidden rounded-2xl p-4 sm:p-6">
      <span className="label">{title}</span>
      {subtitle ? <p className="caption mt-1">{subtitle}</p> : null}

      <div className="admin-table-scroll mt-4" style={{ maxHeight }}>
        <table className="admin-table">
          <thead>
            <tr>
              {columns.map((c) => (
                <th
                  key={c.header}
                  scope="col"
                  className={c.align === "right" ? "text-right" : "text-left"}
                  style={c.width ? { width: c.width } : undefined}
                >
                  {c.header}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <TableSkeletonRows columns={columns.length} />
            ) : (
              rows.map((r) => (
                <tr key={r.key}>
                  {r.cells.map((cell, i) => (
                    <td
                      key={i}
                      className={cn(
                        columns[i]?.align === "right"
                          ? "text-right"
                          : "text-left",
                        columns[i]?.numeric ? "tabular-nums text-ink-soft" : ""
                      )}
                    >
                      {cell}
                    </td>
                  ))}
                </tr>
              ))
            )}
            {!loading && !rows.length ? (
              <tr>
                <td colSpan={columns.length}>
                  <div className="empty-state">
                    <span className="empty-state-icon">
                      <BarChart3 className="size-5" strokeWidth={1.5} />
                    </span>
                    <p className="caption">{empty}</p>
                  </div>
                </td>
              </tr>
            ) : null}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function TableSkeletonRows({
  columns,
  rows = 5,
}: {
  columns: number;
  rows?: number;
}) {
  return (
    <>
      {Array.from({ length: rows }).map((_, r) => (
        <tr key={r}>
          {Array.from({ length: columns }).map((_, c) => (
            <td key={c}>
              <div
                className="skeleton"
                style={{
                  height: "0.85rem",
                  width: c === 0 ? "78%" : c === columns - 1 ? "60%" : "45%",
                  opacity: 1 - r * 0.12,
                }}
              />
            </td>
          ))}
        </tr>
      ))}
    </>
  );
}

function StatCardSkeleton({ count = 4 }: { count?: number }) {
  return (
    <div className="grid gap-4 sm:grid-cols-4">
      {Array.from({ length: count }).map((_, i) => (
        <div key={i} className="plate rounded-2xl p-5">
          <div className="skeleton h-3 w-24" />
          <div className="skeleton mt-4 h-8 w-16" />
        </div>
      ))}
    </div>
  );
}

function ChartSkeleton({ height = "11rem" }: { height?: string }) {
  return (
    <div className="plate rounded-2xl p-6">
      <div className="skeleton mb-4 h-4 w-32" />
      <div className="skeleton w-full rounded-lg" style={{ height }} />
    </div>
  );
}

function EmptyState({
  message = "No data yet.",
  icon: Icon = BarChart3,
}: {
  message?: string;
  icon?: typeof BarChart3;
}) {
  return (
    <div className="empty-state">
      <span className="empty-state-icon">
        <Icon className="size-5" strokeWidth={1.5} />
      </span>
      <p className="caption">{message}</p>
    </div>
  );
}

function readErrorMessage(err: unknown) {
  const code = (err as { code?: string } | null)?.code ?? "";
  if (
    code.includes("permission-denied") ||
    code.includes("unauthenticated")
  )
    return "Firestore rules block reading this collection. Allow authenticated reads for it in Firebase → Firestore → Rules.";
  if (code.includes("failed-precondition"))
    return "Firestore needs an index for this query. Open the browser console and follow the index link.";
  if (code.includes("unavailable"))
    return "Could not reach Firebase. Check your internet connection and retry.";
  return (
    (err as Error | null)?.message ||
    "Something went wrong while loading this data."
  );
}

function ErrorNotice({
  message,
  onRetry,
}: {
  message: string;
  onRetry: () => void;
}) {
  return (
    <div className="plate mt-6 rounded-2xl p-6">
      <p className="text-sm text-ink">{message}</p>
      <button onClick={onRetry} className="press-btn-outline mt-4">
        <RefreshCw className="size-3.5" strokeWidth={1.5} /> Try again
      </button>
    </div>
  );
}

function ShareBar({ value, peak }: { value: number; peak: number }) {
  return (
    <span className="block h-1.5 w-full min-w-16 rounded-full bg-ink/10 overflow-hidden">
      <span
        className="block h-full rounded-full bg-gradient-to-r from-chrome-2 to-chrome-3"
        style={{ width: `${Math.max(2, (value / peak) * 100)}%` }}
      />
    </span>
  );
}

function InteractiveBarChart({
  title,
  items,
  gradient = "from-chrome-2 to-chrome-3",
  emptyMessage,
}: {
  title: string;
  items: { label: string; count: number }[];
  gradient?: string;
  emptyMessage: string;
}) {
  const peak = Math.max(1, ...items.map((d) => d.count));
  return (
    <div className="plate mt-6 rounded-2xl p-5 sm:p-6">
      <div className="flex items-center justify-between gap-2">
        <span className="label">{title}</span>
        <span className="caption">Peak: {peak.toLocaleString()}</span>
      </div>
      {items.some((d) => d.count > 0) ? (
        <div className="admin-table-scroll mt-6 flex h-44 items-end gap-2 border-0 pt-6 pb-1 sm:overflow-visible">
          {items.map((d) => (
            <div
              key={d.label}
              className="group relative flex min-w-6 flex-1 flex-col items-center gap-2"
            >
              <span className="pointer-events-none -top-6 absolute rounded-md bg-ink px-1.5 py-0.5 text-[0.62rem] font-semibold text-paper opacity-0 shadow-sm transition-opacity group-hover:opacity-100 whitespace-nowrap z-10">
                {d.count.toLocaleString()}
              </span>
              <div
                className={cn(
                  "w-full rounded-t-md bg-gradient-to-t transition-opacity group-hover:opacity-85",
                  gradient
                )}
                style={{
                  height: `${(d.count / peak) * 100}%`,
                  minHeight: d.count ? 6 : 2,
                }}
              />
              <span className="caption text-[0.58rem]">{d.label}</span>
            </div>
          ))}
        </div>
      ) : (
        <EmptyState message={emptyMessage} />
      )}
    </div>
  );
}

/* ---------------- google sheet analytics ---------------- */

function StatBlock({ title, rows }: { title: string; rows: SheetPair[] }) {
  const peak = Math.max(1, ...rows.map((r) => r.count));
  return (
    <DataTable
      title={title}
      columns={[
        { header: "Source", width: "45%" },
        { header: "Views", align: "right", numeric: true, width: "18%" },
        { header: "Share", width: "37%" },
      ]}
      rows={rows.slice(0, 12).map((r) => ({
        key: r.key || "direct",
        cells: [
          <span
            className="block max-w-[16rem] truncate text-ink"
            title={r.key || "direct"}
          >
            {r.key || "direct"}
          </span>,
          r.count,
          <ShareBar value={r.count} peak={peak} />,
        ],
      }))}
    />
  );
}

function SheetAnalyticsReport({
  onTotalLoaded,
}: {
  onTotalLoaded?: (total: number) => void;
}) {
  const [stats, setStats] = useState<SheetStats | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetchSheetStats();
      setStats(res);
      if (typeof res?.total === "number") onTotalLoaded?.(res.total);
    } catch {
      setError("Could not reach the Google Sheet analytics endpoint.");
    } finally {
      setLoading(false);
    }
  }, [onTotalLoaded]);

  useEffect(() => {
    void load();
  }, [load]);

  const days = (stats?.days ?? []).slice(-21).map((d) => ({
    label: d.key,
    count: d.count,
  }));

  return (
    <div className="mt-8">
      <div className="flex items-center justify-between gap-3">
        <div>
          <span className="label">Google Sheet analytics</span>
          <p className="caption mt-1">
            Live counts from Apps Script visit tracker · GA4 {GA_MEASUREMENT_ID}
          </p>
        </div>
        <button
          onClick={() => void load()}
          className="press-btn-outline"
          disabled={loading}
        >
          <RefreshCw
            className={cn("size-3.5", loading && "animate-spin")}
            strokeWidth={1.5}
          />{" "}
          Refresh
        </button>
      </div>

      {error ? (
        <div className="mt-4 rounded-xl border border-red-500/20 bg-red-500/10 p-4">
          <p className="caption text-red-600">{error}</p>
        </div>
      ) : null}

      {loading && !stats ? (
        <div className="mt-6 space-y-6">
          <StatCardSkeleton count={4} />
          <ChartSkeleton height="11rem" />
        </div>
      ) : null}

      {stats ? (
        <>
          <div className="mt-5 grid gap-4 sm:grid-cols-4">
            {[
              { k: "Sheet total views", v: stats.total },
              { k: "Today", v: stats.today },
              { k: "Last 7 days", v: stats.last7 },
              { k: "Last 30 days", v: stats.month },
            ].map((s) => (
              <div key={s.k} className="plate rounded-2xl p-5">
                <span className="label">{s.k}</span>
                <p className="mt-3 font-display text-[2rem] leading-none text-ink">
                  {typeof s.v === "number" ? s.v.toLocaleString() : "—"}
                </p>
              </div>
            ))}
          </div>

          <InteractiveBarChart
            title="Views by day"
            items={days}
            emptyMessage="No daily view data yet."
          />

          <div className="mt-6 grid gap-6 sm:grid-cols-2">
            <StatBlock title="Top pages" rows={stats.pages} />
            <StatBlock title="Top referrers" rows={stats.referrers} />
          </div>

          <div className="mt-6 grid gap-6 sm:grid-cols-2">
            {stats.devices.length ? (
              <StatBlock title="Platforms" rows={stats.devices} />
            ) : null}
            <DataTable
              title="Recent visits"
              columns={[
                { header: "Page", width: "34%" },
                { header: "When", width: "30%" },
                { header: "Referrer", width: "22%" },
                { header: "Platform", width: "14%" },
              ]}
              empty="No recent visits recorded."
              rows={stats.recent.slice(0, 40).map((v, i) => ({
                key: `${v.time}-${i}`,
                cells: [
                  <span
                    className="block max-w-[12rem] truncate"
                    title={v.page || "/"}
                  >
                    {v.page || "/"}
                  </span>,
                  <span className="whitespace-nowrap text-ink-soft">
                    {new Date(v.time).toLocaleString()}
                  </span>,
                  <span className="block max-w-[10rem] truncate text-ink-soft">
                    {v.ref || "direct"}
                  </span>,
                  <span className="whitespace-nowrap text-ink-soft">
                    {deviceFromUa(v.ua)}
                  </span>,
                ],
              }))}
            />
          </div>
        </>
      ) : null}
    </div>
  );
}

/* ---------------- traffic ---------------- */

type Visit = {
  path: string;
  visitor: string;
  referrer: string;
  createdAt: number;
};

function TrafficPanel({
  onViewsLoaded,
}: {
  onViewsLoaded?: (total: number) => void;
}) {
  const [subTab, setSubTab] = useState<
    "all" | "visits" | "sheet" | "downloads"
  >("all");
  const [visits, setVisits] = useState<Visit[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const db = await getDb();
      const { collection, getDocs, orderBy, query, limit } = await import(
        "firebase/firestore"
      );
      const snap = await getDocs(
        query(collection(db, "visits"), orderBy("createdAt", "desc"), limit(2000))
      );
      setVisits(snap.docs.map((d) => d.data() as Visit));
    } catch (err) {
      console.error("[admin] traffic load failed", err);
      setError(readErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const stats = useMemo(() => {
    const day = 86_400_000;
    const now = Date.now();
    const unique = new Set(visits.map((v) => v.visitor)).size;
    const last7 = visits.filter((v) => now - v.createdAt < 7 * day).length;
    const today = visits.filter((v) => now - v.createdAt < day).length;

    const byPath = new Map<string, number>();
    const byRef = new Map<string, number>();
    for (const v of visits) {
      byPath.set(v.path, (byPath.get(v.path) ?? 0) + 1);
      byRef.set(
        v.referrer || "direct",
        (byRef.get(v.referrer || "direct") ?? 0) + 1
      );
    }

    const days: { label: string; count: number }[] = [];
    for (let i = 13; i >= 0; i--) {
      const start = now - (i + 1) * day;
      const end = now - i * day;
      days.push({
        label: new Date(end).toLocaleDateString(undefined, {
          day: "2-digit",
          month: "short",
        }),
        count: visits.filter(
          (v) => v.createdAt >= start && v.createdAt < end
        ).length,
      });
    }

    const top = (m: Map<string, number>) =>
      [...m.entries()].sort((a, b) => b[1] - a[1]).slice(0, 8);
    return {
      total: visits.length,
      unique,
      last7,
      today,
      paths: top(byPath),
      refs: top(byRef),
      days,
    };
  }, [visits]);

  return (
    <div className="space-y-6">
      {/* Sub-navigation bar inside Traffic Studio */}
      <div className="plate flex flex-wrap items-center justify-between gap-3 rounded-2xl p-4">
        <div className="flex flex-wrap gap-1.5">
          {[
            { id: "all" as const, label: "All Reports" },
            { id: "visits" as const, label: "Firestore Visits" },
            { id: "sheet" as const, label: "Google Sheet Stats" },
            { id: "downloads" as const, label: "App Downloads" },
          ].map((s) => (
            <button
              key={s.id}
              type="button"
              onClick={() => setSubTab(s.id)}
              className={cn(
                "rounded-lg border px-3 py-1.5 text-[0.76rem] font-medium transition-colors",
                subTab === s.id
                  ? "border-chrome-2 bg-chrome-2 text-white"
                  : "border-ink/12 bg-paper text-ink-soft hover:text-ink"
              )}
            >
              {s.label}
            </button>
          ))}
        </div>

        <button
          onClick={() => void load()}
          className="press-btn-outline !py-1.5 !px-3.5"
          disabled={loading}
        >
          <RefreshCw
            className={cn("size-3.5", loading && "animate-spin")}
            strokeWidth={1.5}
          />{" "}
          Refresh Firestore
        </button>
      </div>

      {subTab === "all" || subTab === "visits" ? (
        <div>
          {loading ? (
            <div className="space-y-6">
              <StatCardSkeleton count={4} />
              <ChartSkeleton height="11rem" />
            </div>
          ) : error ? (
            <ErrorNotice message={error} onRetry={() => void load()} />
          ) : (
            <>
              <div className="grid gap-4 sm:grid-cols-4">
                {[
                  { k: "Total views", v: stats.total },
                  { k: "Unique visitors", v: stats.unique },
                  { k: "Last 7 days", v: stats.last7 },
                  { k: "Today", v: stats.today },
                ].map((s) => (
                  <div key={s.k} className="plate rounded-2xl p-5">
                    <span className="label">{s.k}</span>
                    <p className="mt-3 font-display text-[2rem] leading-none text-ink">
                      {s.v.toLocaleString()}
                    </p>
                  </div>
                ))}
              </div>

              <InteractiveBarChart
                title="Last 14 days"
                items={stats.days}
                emptyMessage="No visits in the last 14 days."
              />

              <div className="mt-6 grid gap-6 sm:grid-cols-2">
                {[
                  { title: "Top pages", rows: stats.paths },
                  { title: "Top referrers", rows: stats.refs },
                ].map((block) => {
                  const blockPeak = Math.max(
                    1,
                    ...block.rows.map(([, v]) => v)
                  );
                  return (
                    <DataTable
                      key={block.title}
                      title={block.title}
                      columns={[
                        {
                          header:
                            block.title === "Top pages" ? "Page" : "Referrer",
                          width: "45%",
                        },
                        {
                          header: "Views",
                          align: "right",
                          numeric: true,
                          width: "18%",
                        },
                        { header: "Share", width: "37%" },
                      ]}
                      empty={
                        block.title === "Top pages"
                          ? "No page views recorded yet."
                          : "No referrer data yet."
                      }
                      rows={block.rows.map(([k, v]) => ({
                        key: k,
                        cells: [
                          <span className="block max-w-[16rem] truncate" title={k}>
                            {k}
                          </span>,
                          v,
                          <ShareBar value={v} peak={blockPeak} />,
                        ],
                      }))}
                    />
                  );
                })}
              </div>
            </>
          )}
        </div>
      ) : null}

      {subTab === "all" || subTab === "sheet" ? (
        <SheetAnalyticsReport
          onTotalLoaded={(total) => onViewsLoaded?.(total)}
        />
      ) : null}

      {subTab === "all" || subTab === "downloads" ? <DownloadsReport /> : null}
    </div>
  );
}

/* ---------------- download events ---------------- */

function DownloadsReport() {
  const [events, setEvents] = useState<DownloadEvent[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setEvents(await fetchDownloads());
    } catch (err) {
      console.error("[admin] downloads load failed", err);
      setError(readErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const stats = useMemo(() => {
    const day = 86_400_000;
    const now = Date.now();
    const byItem = new Map<
      string,
      { title: string; count: number; unique: Set<string> }
    >();
    for (const e of events) {
      const row = byItem.get(e.slug) ?? {
        title: e.title || e.slug,
        count: 0,
        unique: new Set<string>(),
      };
      row.count += 1;
      row.unique.add(e.visitor);
      byItem.set(e.slug, row);
    }
    const days: { label: string; count: number }[] = [];
    for (let i = 13; i >= 0; i--) {
      const start = now - (i + 1) * day;
      const end = now - i * day;
      days.push({
        label: new Date(end).toLocaleDateString(undefined, {
          day: "2-digit",
          month: "short",
        }),
        count: events.filter(
          (e) => e.createdAt >= start && e.createdAt < end
        ).length,
      });
    }
    return {
      total: events.length,
      last7: events.filter((e) => now - e.createdAt < 7 * day).length,
      today: events.filter((e) => now - e.createdAt < day).length,
      items: [...byItem.entries()].sort((a, b) => b[1].count - a[1].count).slice(0, 10),
      days,
      recent: events.slice(0, 12),
    };
  }, [events]);

  return (
    <div className="mt-8">
      <div className="flex items-center justify-between gap-3">
        <span className="label">App / file downloads</span>
        <button
          onClick={() => void load()}
          className="press-btn-outline"
          disabled={loading}
        >
          <RefreshCw
            className={cn("size-3.5", loading && "animate-spin")}
            strokeWidth={1.5}
          />{" "}
          Refresh
        </button>
      </div>

      {loading ? (
        <div className="mt-6 space-y-6">
          <StatCardSkeleton count={3} />
          <ChartSkeleton height="9rem" />
        </div>
      ) : error ? (
        <ErrorNotice message={error} onRetry={() => void load()} />
      ) : (
        <>
          <div className="mt-5 grid gap-4 sm:grid-cols-3">
            {[
              { k: "Total downloads", v: stats.total },
              { k: "Last 7 days", v: stats.last7 },
              { k: "Today", v: stats.today },
            ].map((s) => (
              <div key={s.k} className="plate rounded-2xl p-5">
                <span className="label">{s.k}</span>
                <p className="mt-3 font-display text-[2rem] leading-none text-ink">
                  {s.v.toLocaleString()}
                </p>
              </div>
            ))}
          </div>

          <InteractiveBarChart
            title="Downloads · last 14 days"
            items={stats.days}
            gradient="from-chrome-1 to-chrome-2"
            emptyMessage="No downloads in the last 14 days."
          />

          <div className="mt-6 grid gap-6 sm:grid-cols-2">
            <DataTable
              title="Most downloaded"
              columns={[
                { header: "Item", width: "52%" },
                { header: "Downloads", align: "right", numeric: true, width: "24%" },
                { header: "Users", align: "right", numeric: true, width: "24%" },
              ]}
              empty="No downloads recorded yet."
              rows={stats.items.map(([slug, row]) => ({
                key: slug,
                cells: [
                  <span className="block max-w-[14rem] truncate" title={row.title}>
                    {row.title}
                  </span>,
                  row.count,
                  row.unique.size,
                ],
              }))}
            />

            <DataTable
              title="Recent activity"
              columns={[
                { header: "Item", width: "30%" },
                { header: "When", width: "28%" },
                { header: "Referrer", width: "22%" },
                { header: "Path", width: "20%" },
              ]}
              empty="Nothing downloaded yet."
              rows={stats.recent.map((e, i) => ({
                key: `${e.slug}-${e.createdAt}-${i}`,
                cells: [
                  <span className="block max-w-[11rem] truncate" title={e.title}>
                    {e.title}
                  </span>,
                  <span className="whitespace-nowrap text-ink-soft">
                    {new Date(e.createdAt).toLocaleString()}
                  </span>,
                  <span className="block max-w-[9rem] truncate text-ink-soft">
                    {e.referrer || "direct"}
                  </span>,
                  <span className="block max-w-[9rem] truncate text-ink-soft">
                    {e.path}
                  </span>,
                ],
              }))}
            />
          </div>
        </>
      )}
    </div>
  );
}

/* ---------------- main shell ---------------- */

type NavGroup = {
  group: string;
  items: {
    id: Tab;
    label: string;
    hint: string;
    icon: typeof LayoutGrid;
  }[];
};

const NAV_GROUPS: NavGroup[] = [
  {
    group: "Studio",
    items: [
      { id: "content", label: "Content", hint: "Projects & apps", icon: LayoutGrid },
      { id: "blog", label: "Blog", hint: "Posts & drafts", icon: PenLine },
      { id: "credentials", label: "Credentials", hint: "Certificates", icon: Award },
      { id: "resume", label: "Resume", hint: "Editor + PDF", icon: FileText },
    ],
  },
  {
    group: "Interactive",
    items: [
      { id: "arcade", label: "Arcade", hint: "Signal Rush", icon: Gamepad2 },
      { id: "race", label: "Race", hint: "Multiplayer rooms", icon: Flag },
    ],
  },
  {
    group: "Audience",
    items: [
      { id: "inbox", label: "Inbox", hint: "Messages", icon: Inbox },
      { id: "chatlogs", label: "AI Chats", hint: "NIRVAAN logs", icon: MessageSquareText },
      { id: "traffic", label: "Traffic", hint: "Visitors", icon: BarChart3 },
    ],
  },
  {
    group: "Assistant",
    items: [
      { id: "copilot", label: "AI Copilot", hint: "Insights & drafts", icon: Sparkles },
      { id: "whatsapp", label: "WhatsApp", hint: "Baileys bot", icon: MessageCircle },
    ],
  },
];

const ALL_TABS = NAV_GROUPS.flatMap((g) => g.items);

function AdminPage() {
  const { dark, toggle: toggleTheme } = useTheme();
  const [user, setUser] = useState<string | null>(null);
  const [checked, setChecked] = useState(false);
  const [tab, setTab] = useState<Tab>("content");
  const [collapsed, setCollapsed] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [paletteQuery, setPaletteQuery] = useState("");
  const [newEntrySignal, setNewEntrySignal] = useState(0);

  // Overview KPI telemetry synced from active collections / Sheet tracker
  const [entrySummary, setEntrySummary] = useState<{
    total: number;
    projects: number;
    apps: number;
    freelance: number;
    featured: number;
  } | null>(null);
  const [unreadMessages, setUnreadMessages] = useState<number>(0);
  const [totalViews, setTotalViews] = useState<number | null>(null);

  useEffect(() => {
    if (!isFirebaseConfigured) {
      setChecked(true);
      return;
    }
    let unsub = () => {};
    void (async () => {
      const auth = await getAuthClient();
      const { onAuthStateChanged, signOut } = await import("firebase/auth");
      unsub = onAuthStateChanged(auth, (u) => {
        if (u && !isAdminEmail(u.email)) {
          setUser(null);
          setChecked(true);
          void signOut(auth);
          return;
        }
        setUser(u?.email ?? null);
        setChecked(true);
      });
    })();
    return () => unsub();
  }, []);

  // Preload lightweight inbox unread count & Sheet total views for top KPI cards
  useEffect(() => {
    if (!user) return;
    void fetchSheetStats()
      .then((s) => {
        if (typeof s?.total === "number") setTotalViews(s.total);
      })
      .catch(() => {});

    void (async () => {
      try {
        const db = await getDb();
        const { collection, getDocs } = await import("firebase/firestore");
        const snap = await getDocs(collection(db, "messages"));
        // True unread = neither marked read nor replied yet
        setUnreadMessages(
          snap.docs.filter((d) => {
            const data = d.data();
            return !data["read"] && !data["replied"];
          }).length
        );
      } catch {
        // ignore
      }
    })();
  }, [user]);

  // Ctrl+K / Cmd+K Quick Studio Jump
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key.toLowerCase() === "k" && (e.metaKey || e.ctrlKey)) {
        e.preventDefault();
        setPaletteOpen((v) => !v);
      } else if (e.key === "Escape") {
        setPaletteOpen(false);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  async function signOutNow() {
    const auth = await getAuthClient();
    const { signOut } = await import("firebase/auth");
    await signOut(auth);
  }

  if (!isFirebaseConfigured) {
    return (
      <div className="admin-shell min-h-screen px-5 py-16 sm:px-8">
        <SetupNotice />
      </div>
    );
  }

  if (!checked) {
    return (
      <div className="admin-shell relative flex min-h-screen flex-col items-center justify-center overflow-hidden">
        <div className="relative flex flex-col items-center gap-5 text-center">
          <div className="relative flex h-14 w-14 items-center justify-center">
            <div className="absolute inset-0 animate-spin rounded-full border-[3px] border-chrome-2/15 border-t-chrome-2" />
            <div className="h-3 w-3 animate-pulse rounded-full bg-chrome-2" />
          </div>
          <div className="space-y-1.5">
            <h2 className="font-display text-sm font-bold uppercase tracking-[0.22em] text-ink">
              Verifying Session
            </h2>
            <p className="font-mono text-[11px] text-ink-soft">
              Connecting to studio console…
            </p>
          </div>
        </div>
      </div>
    );
  }

  if (!user) {
    return <Login />;
  }

  const activeTab = ALL_TABS.find((t) => t.id === tab)!;

  return (
    <div className="admin-shell min-h-screen bg-paper text-ink transition-colors duration-300 lg:h-dvh lg:overflow-hidden">
      {/* ── Mobile Sticky Bar (hidden on lg+) ── */}
      <div className="sticky top-0 z-40 border-b border-ink/10 bg-paper/92 backdrop-blur-md lg:hidden">
        <div className="flex items-center justify-between gap-2 px-3 py-2.5">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-gradient-to-br from-chrome-2 to-chrome-3 font-display text-[0.95rem] text-white">
              C
            </span>
            <div className="min-w-0">
              <p className="truncate text-[0.86rem] font-semibold leading-tight text-ink">
                {activeTab.label} Studio
              </p>
              <p className="truncate text-[0.68rem] text-ink-soft">
                Control Room
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => {
                setTab("content");
                setNewEntrySignal((s) => s + 1);
              }}
              className="grid size-8 place-items-center rounded-lg bg-chrome-2 text-white"
              title="New entry"
            >
              <Plus className="size-4" />
            </button>
            <button
              onClick={toggleTheme}
              className="grid size-8 place-items-center rounded-lg border border-ink/12 bg-card text-ink"
              title={dark ? "Switch to Light Mode" : "Switch to Dark Mode"}
            >
              {dark ? <Sun className="size-4" /> : <Moon className="size-4" />}
            </button>
            <Link
              to="/"
              className="grid size-8 place-items-center rounded-lg border border-ink/12 bg-card text-ink-soft"
              title="View live site"
            >
              <ExternalLink className="size-3.5" />
            </Link>
            <button
              onClick={() => void signOutNow()}
              className="grid size-8 place-items-center rounded-lg border border-ink/12 bg-card text-ink-soft hover:text-destructive"
              title="Sign out"
            >
              <LogOut className="size-3.5" />
            </button>
          </div>
        </div>

        {/* Scrollable Pill Tabs */}
        <div className="flex gap-1.5 overflow-x-auto px-3 pb-2.5 scrollbar-none">
          {ALL_TABS.map((t) => (
            <button
              key={t.id}
              onClick={() => setTab(t.id)}
              className={cn(
                "relative flex shrink-0 items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-[0.74rem] font-medium transition-colors",
                tab === t.id
                  ? "border-chrome-2 bg-chrome-2 text-white"
                  : "border-ink/10 bg-card text-ink-soft hover:text-ink"
              )}
            >
              <t.icon className="size-3.5" strokeWidth={1.7} />
              {t.label}
              {t.id === "inbox" && unreadMessages > 0 ? (
                <span
                  className={cn(
                    "rounded-full px-1.5 py-0.2 text-[0.62rem] font-bold",
                    tab === t.id
                      ? "bg-white text-chrome-2"
                      : "bg-amber-500 text-white"
                  )}
                >
                  {unreadMessages}
                </span>
              ) : null}
            </button>
          ))}
        </div>
      </div>

      {/* ── Desktop Studio Grid (independent sidebar + workspace scroll on lg+) ── */}
      <div
        className={cn(
          "mx-auto grid w-full max-w-[96rem] gap-5 px-3 py-4 sm:gap-6 sm:px-6 lg:h-full lg:px-8 lg:py-5",
          collapsed
            ? "lg:grid-cols-[4.75rem_minmax(0,1fr)]"
            : "lg:grid-cols-[15.5rem_minmax(0,1fr)]"
        )}
      >
        {/* Grouped Collapsible Sidebar (lg+) — scrolls independently */}
        <aside className="hidden lg:block lg:h-full lg:min-h-0">
          <div className="plate flex flex-col overflow-hidden rounded-2xl p-3.5 lg:h-full">
            {/* Brand + Collapse Toggle */}
            <div className="flex items-center justify-between gap-2 px-1">
              <div className="flex items-center gap-2.5 min-w-0">
                <span className="relative grid size-9 shrink-0 place-items-center rounded-xl bg-gradient-to-br from-chrome-2 to-chrome-3 font-display text-[1rem] text-white shadow-sm">
                  C
                  <span className="absolute -bottom-0.5 -right-0.5 size-2.5 rounded-full border-2 border-paper bg-emerald-500" />
                </span>
                {!collapsed ? (
                  <div className="min-w-0">
                    <p className="truncate text-[0.9rem] font-semibold text-ink">
                      Control Room
                    </p>
                    <p className="truncate text-[0.68rem] text-ink-soft">
                      {user}
                    </p>
                  </div>
                ) : null}
              </div>

              <button
                type="button"
                onClick={() => setCollapsed((c) => !c)}
                title={collapsed ? "Expand sidebar" : "Collapse sidebar"}
                className="grid size-7 shrink-0 place-items-center rounded-lg text-ink-soft transition-colors hover:bg-ink/[0.06] hover:text-ink"
              >
                {collapsed ? (
                  <PanelLeftOpen className="size-4" />
                ) : (
                  <PanelLeftClose className="size-4" />
                )}
              </button>
            </div>

            {/* Grouped Navigation (independent scroll inside Control Room) */}
            <nav
              data-lenis-prevent=""
              data-lenis-prevent-wheel=""
              className="mt-5 space-y-4 overscroll-contain lg:min-h-0 lg:flex-1 lg:overflow-y-auto lg:pr-1 [scrollbar-width:thin]"
            >
              {NAV_GROUPS.map((group) => (
                <div key={group.group}>
                  {!collapsed ? (
                    <span className="px-2.5 text-[0.64rem] font-semibold uppercase tracking-widest text-ink-soft/70">
                      {group.group}
                    </span>
                  ) : null}
                  <div className="mt-1.5 grid gap-1">
                    {group.items.map((t) => {
                      const active = tab === t.id;
                      return (
                        <button
                          key={t.id}
                          onClick={() => setTab(t.id)}
                          title={collapsed ? `${t.label} — ${t.hint}` : undefined}
                          className={cn(
                            "group relative flex items-center gap-3 rounded-xl px-2.5 py-2 text-left transition-all",
                            active
                              ? "bg-chrome-2/12 text-ink font-semibold"
                              : "text-ink-soft hover:bg-ink/[0.04] hover:text-ink"
                          )}
                        >
                          {active ? (
                            <span className="absolute left-0 top-2 bottom-2 w-0.5 rounded-r bg-chrome-2" />
                          ) : null}
                          <span
                            className={cn(
                              "grid size-8 shrink-0 place-items-center rounded-lg border transition-colors",
                              active
                                ? "border-transparent bg-gradient-to-br from-chrome-2 to-chrome-3 text-white shadow-xs"
                                : "border-ink/10 bg-paper text-ink-soft group-hover:text-ink"
                            )}
                          >
                            <t.icon className="size-4" strokeWidth={1.6} />
                          </span>
                          {!collapsed ? (
                            <span className="min-w-0 flex-1">
                              <span className="block truncate text-[0.82rem] leading-tight">
                                {t.label}
                              </span>
                              <span className="block truncate text-[0.68rem] font-normal text-ink-soft">
                                {t.hint}
                              </span>
                            </span>
                          ) : null}
                          {!collapsed &&
                          t.id === "inbox" &&
                          unreadMessages > 0 ? (
                            <span className="rounded-full bg-amber-500 px-1.5 py-0.5 text-[0.64rem] font-bold text-white">
                              {unreadMessages}
                            </span>
                          ) : null}
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))}
            </nav>

            {/* Footer Controls */}
            <div className="mt-4 shrink-0 grid gap-1.5 border-t border-ink/10 pt-3">
              <Link
                to="/"
                title="View live portfolio"
                className={cn(
                  "flex items-center gap-2.5 rounded-xl border border-ink/10 px-2.5 py-2 text-[0.8rem] font-medium text-ink-soft transition-colors hover:border-ink/25 hover:text-ink",
                  collapsed && "justify-center px-0"
                )}
              >
                <ExternalLink className="size-4 shrink-0" />
                {!collapsed ? <span>View Live Site</span> : null}
              </Link>
              <button
                onClick={() => void signOutNow()}
                title="Sign out"
                className={cn(
                  "flex items-center gap-2.5 rounded-xl border border-ink/10 px-2.5 py-2 text-[0.8rem] font-medium text-ink-soft transition-colors hover:border-destructive/30 hover:bg-destructive/10 hover:text-destructive",
                  collapsed && "justify-center px-0"
                )}
              >
                <LogOut className="size-4 shrink-0" />
                {!collapsed ? <span>Sign out</span> : null}
              </button>
            </div>
          </div>
        </aside>

        {/* ── Main Studio Canvas (scrolls independently on lg+) ── */}
        <main
          data-lenis-prevent=""
          data-lenis-prevent-wheel=""
          className="min-w-0 overscroll-contain lg:h-full lg:min-h-0 lg:overflow-y-auto lg:pr-1.5 lg:pb-6 [scrollbar-width:thin]"
        >
          {/* Top Command Header */}
          <header className="plate flex flex-wrap items-center justify-between gap-4 rounded-2xl px-5 py-4 sm:px-6">
            <div className="min-w-0">
              <div className="flex items-center gap-2 text-[0.72rem] font-medium text-ink-soft">
                <span>Control Room</span>
                <span>/</span>
                <span className="text-ink">{activeTab.hint}</span>
                <span className="inline-flex items-center gap-1 rounded-full border border-emerald-500/25 bg-emerald-500/10 px-2 py-0.5 text-[0.62rem] font-semibold uppercase tracking-wider text-emerald-600 dark:text-emerald-400">
                  <span className="size-1.5 rounded-full bg-emerald-500 animate-pulse" />
                  {isFirebaseConfigured ? "Live" : "Local"}
                </span>
              </div>
              <h1 className="mt-1.5 truncate font-display text-[1.65rem] leading-tight sm:text-[2rem]">
                {activeTab.label} <span className="chrome-text">studio</span>
              </h1>
            </div>

            <div className="hidden lg:flex items-center gap-2">
              <button
                type="button"
                onClick={() => setPaletteOpen(true)}
                className="inline-flex items-center gap-2 rounded-xl border border-ink/12 bg-paper px-3 py-2 text-[0.78rem] text-ink-soft transition-colors hover:border-ink/25 hover:text-ink"
              >
                <Search className="size-3.5" />
                <span>Quick Jump</span>
                <kbd className="rounded border border-ink/12 bg-paper-tint px-1.5 py-0.5 font-mono text-[0.65rem]">
                  Ctrl K
                </kbd>
              </button>

              <button
                type="button"
                onClick={() => {
                  setTab("content");
                  setNewEntrySignal((s) => s + 1);
                }}
                className="press-btn !py-2 !px-3.5 !text-[0.78rem]"
              >
                <Plus className="size-4" /> New Entry
              </button>

              <button
                onClick={toggleTheme}
                className="grid size-9 place-items-center rounded-xl border border-ink/12 bg-paper text-ink transition-colors hover:border-chrome-2 hover:text-chrome-2"
                title={dark ? "Switch to Light Mode" : "Switch to Dark Mode"}
              >
                {dark ? <Sun className="size-4" /> : <Moon className="size-4" />}
              </button>
            </div>
          </header>

          {/* Executive KPI Strip */}
          <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
            <button
              type="button"
              onClick={() => setTab("content")}
              className="plate group rounded-2xl p-4 text-left transition-all hover:border-chrome-2/40"
            >
              <div className="flex items-center justify-between text-ink-soft">
                <span className="text-[0.72rem] font-semibold uppercase tracking-wider">
                  Published
                </span>
                <LayoutGrid className="size-4 text-chrome-2" />
              </div>
              <p className="mt-2 font-display text-[1.5rem] font-bold leading-none text-ink">
                {entrySummary ? entrySummary.total : "—"}
              </p>
              <p className="mt-1 text-[0.7rem] text-ink-soft">
                {entrySummary
                  ? `${entrySummary.projects}P · ${entrySummary.apps}A · ${entrySummary.freelance}F`
                  : "Projects, Apps & Clients"}
              </p>
            </button>

            <button
              type="button"
              onClick={() => setTab("content")}
              className="plate group rounded-2xl p-4 text-left transition-all hover:border-chrome-2/40"
            >
              <div className="flex items-center justify-between text-ink-soft">
                <span className="text-[0.72rem] font-semibold uppercase tracking-wider">
                  Featured
                </span>
                <Sparkles className="size-4 text-amber-500" />
              </div>
              <p className="mt-2 font-display text-[1.5rem] font-bold leading-none text-ink">
                {entrySummary ? entrySummary.featured : "—"}
              </p>
              <p className="mt-1 text-[0.7rem] text-ink-soft">
                Shown on Home showcase
              </p>
            </button>

            <button
              type="button"
              onClick={() => setTab("inbox")}
              className="plate group rounded-2xl p-4 text-left transition-all hover:border-chrome-2/40"
            >
              <div className="flex items-center justify-between text-ink-soft">
                <span className="text-[0.72rem] font-semibold uppercase tracking-wider">
                  Unread Inbox
                </span>
                <Inbox
                  className={cn(
                    "size-4",
                    unreadMessages > 0 ? "text-amber-500" : "text-ink-soft"
                  )}
                />
              </div>
              <p className="mt-2 font-display text-[1.5rem] font-bold leading-none text-ink">
                {unreadMessages}
              </p>
              <p className="mt-1 text-[0.7rem] text-ink-soft">
                {unreadMessages > 0
                  ? "Requires reply"
                  : "All messages replied"}
              </p>
            </button>

            <button
              type="button"
              onClick={() => setTab("traffic")}
              className="plate group rounded-2xl p-4 text-left transition-all hover:border-chrome-2/40"
            >
              <div className="flex items-center justify-between text-ink-soft">
                <span className="text-[0.72rem] font-semibold uppercase tracking-wider">
                  Total Views
                </span>
                <BarChart3 className="size-4 text-chrome-3" />
              </div>
              <p className="mt-2 font-display text-[1.5rem] font-bold leading-none text-ink">
                {totalViews !== null ? totalViews.toLocaleString() : "—"}
              </p>
              <p className="mt-1 text-[0.7rem] text-ink-soft">
                Portfolio analytics tracker
              </p>
            </button>
          </div>

          {/* Active Workspace Content */}
          <div className="mt-6">
            {tab === "content" ? (
              <ErrorBoundary>
                <ContentManager
                  onItemsSync={setEntrySummary}
                  resetSignal={newEntrySignal}
                />
              </ErrorBoundary>
            ) : null}
            {tab === "arcade" ? (
              <ErrorBoundary>
                <ArcadeControlManager />
              </ErrorBoundary>
            ) : null}
            {tab === "race" ? (
              <ErrorBoundary>
                <RaceControlManager />
              </ErrorBoundary>
            ) : null}
            {tab === "blog" ? (
              <ErrorBoundary>
                <BlogManager />
              </ErrorBoundary>
            ) : null}
            {tab === "credentials" ? (
              <ErrorBoundary>
                <CredentialsManager />
              </ErrorBoundary>
            ) : null}
            {tab === "resume" ? (
              <ErrorBoundary>
                <ResumeManager />
              </ErrorBoundary>
            ) : null}
            {tab === "inbox" ? (
              <ErrorBoundary>
                <InboxPanel onUnreadChange={setUnreadMessages} />
              </ErrorBoundary>
            ) : null}
            {tab === "chatlogs" ? (
              <ErrorBoundary>
                <ChatLogsPanel />
              </ErrorBoundary>
            ) : null}
            {tab === "traffic" ? (
              <ErrorBoundary>
                <TrafficPanel onViewsLoaded={setTotalViews} />
              </ErrorBoundary>
            ) : null}
            {tab === "copilot" ? (
              <ErrorBoundary>
                <AdminCopilot
                  entrySummary={entrySummary}
                  unreadMessages={unreadMessages}
                  totalViews={totalViews}
                />
              </ErrorBoundary>
            ) : null}
            {tab === "whatsapp" ? (
              <ErrorBoundary>
                <WhatsAppAdminPanel />
              </ErrorBoundary>
            ) : null}
          </div>
        </main>
      </div>

      {/* ── Ctrl+K Quick Switcher Modal ── */}
      <AnimatePresence>
        {paletteOpen ? (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setPaletteOpen(false)}
            className="fixed inset-0 z-50 grid place-items-start justify-center bg-black/45 px-4 pt-20 backdrop-blur-xs"
          >
            <motion.div
              initial={{ opacity: 0, y: -12, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -8, scale: 0.98 }}
              onClick={(e) => e.stopPropagation()}
              className="plate w-full max-w-md overflow-hidden rounded-2xl border border-ink/15 p-3 shadow-2xl"
            >
              <div className="flex items-center gap-2 border-b border-ink/10 px-2 pb-2.5">
                <Search className="size-4 text-ink-soft" />
                <input
                  autoFocus
                  value={paletteQuery}
                  onChange={(e) => setPaletteQuery(e.target.value)}
                  placeholder="Jump to studio tab or action…"
                  className="w-full bg-transparent text-sm text-ink outline-none placeholder:text-ink-soft/60"
                />
                <button
                  type="button"
                  onClick={() => setPaletteOpen(false)}
                  className="rounded px-1.5 py-0.5 text-xs text-ink-soft hover:bg-ink/5"
                >
                  Esc
                </button>
              </div>
              <div className="mt-2 grid gap-1 max-h-72 overflow-y-auto">
                {ALL_TABS.filter((t) =>
                  `${t.label} ${t.hint}`
                    .toLowerCase()
                    .includes(paletteQuery.trim().toLowerCase())
                ).map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => {
                      setTab(t.id);
                      setPaletteOpen(false);
                      setPaletteQuery("");
                    }}
                    className={cn(
                      "flex items-center justify-between rounded-xl px-3 py-2 text-left text-sm transition-colors",
                      tab === t.id
                        ? "bg-chrome-2/12 text-ink font-semibold"
                        : "text-ink-soft hover:bg-ink/[0.05] hover:text-ink"
                    )}
                  >
                    <span className="flex items-center gap-2.5">
                      <t.icon className="size-4 text-chrome-2" />
                      <span>{t.label} Studio</span>
                    </span>
                    <span className="text-xs opacity-70">{t.hint}</span>
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => {
                    setTab("content");
                    setNewEntrySignal((s) => s + 1);
                    setPaletteOpen(false);
                    setPaletteQuery("");
                  }}
                  className="flex items-center gap-2.5 rounded-xl px-3 py-2 text-left text-sm text-chrome-2 hover:bg-chrome-2/10"
                >
                  <Plus className="size-4" />
                  <span>Create New Project / App / Freelance Entry</span>
                </button>
              </div>
            </motion.div>
          </motion.div>
        ) : null}
      </AnimatePresence>
    </div>
  );
}
