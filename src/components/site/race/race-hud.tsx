/**
 * Horizon Grand Prix — Pro Motorsport HUD & Responsive Multi-Mode Controls
 * Features:
 * - Nitro Cooldown / Limit status bar (`READY` / `BOOST` / `COOLING`)
 * - 1-Tap `TOUCH / KEYS` switcher + Responsive Live Key & Touch Controls on all screen sizes
 * - 3 Mobile Steering Modes: Slide Touch Pad, Virtual Analog Wheel, Tilt Gyroscope
 * - Compact Mobile Telemetry Strip + Desktop Digital Cluster + 1.92km Circuit Radar
 */

import { useMemo, useRef, useState } from "react";
import {
  Trophy,
  Camera,
  Volume2,
  VolumeX,
  RotateCcw,
  Flame,
  ArrowUp,
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  Zap,
  Maximize2,
  Minimize2,
  LogOut,
  Wifi,
  Gauge,
  Compass,
  Gamepad2,
  Keyboard,
  Sparkles,
} from "lucide-react";
import { CIRCUIT_SAMPLES, SAMPLE_COUNT, TRACK_CONFIG } from "./race-physics";
import type { AIRival } from "./race-ai";
import type { TransportKind } from "@/lib/race-net";
import type { CameraMode } from "../race-game";
import { GRAPHICS_PRESETS, type GraphicsQuality } from "./race-graphics";

export type MobileControlType = "pad" | "wheel" | "tilt";

export interface HUDProps {
  speedKmh: number;
  gear: string;
  nitroPercent: number;
  isBoosting: boolean;
  isBoostCooldown: boolean;
  lap: number;
  maxLaps: number;
  totalTimeMs: number;
  bestLapMs: number | null;
  bannerText: string | null;
  rank: number;
  totalRacers: number;
  isWrongWay: boolean;
  cameraMode: CameraMode;
  graphicsQuality: GraphicsQuality;
  isMuted: boolean;
  controlsMode: "keyboard" | "touch";
  mobileControlType: MobileControlType;
  autoDrive: boolean;
  isLandscape: boolean;
  driftScore: number;
  pingMs: number | null;
  transport: TransportKind;
  isMultiplayer: boolean;
  activeKeys: {
    gas: boolean;
    brake: boolean;
    left: boolean;
    right: boolean;
    drift: boolean;
    nitro: boolean;
  };
  playerPos: { x: number; z: number; rotation: number };
  remoteRacers: { id: string; color: string; x: number; z: number }[];
  aiBots: AIRival[];
  onExitRace: () => void;
  onToggleCamera: () => void;
  onCycleGraphics: () => void;
  onToggleMute: () => void;
  onResetCar: () => void;
  onToggleControlsMode: () => void;
  onToggleAutoDrive: () => void;
  onCycleMobileControl: () => void;
  onToggleRotateScreen: () => void;
  onAnalogSteer: (value: number | undefined) => void;
  onTouchGasChange: (active: boolean) => void;
  onTouchBrakeChange: (active: boolean) => void;
  onTouchLeftChange: (active: boolean) => void;
  onTouchRightChange: (active: boolean) => void;
  onTouchDriftChange: (active: boolean) => void;
  onTouchNitroChange: (active: boolean) => void;
}

function triggerHaptic(ms = 12) {
  if (typeof navigator !== "undefined" && navigator.vibrate) {
    try {
      navigator.vibrate(ms);
    } catch {}
  }
}

function MultiTouchPedal({
  label,
  className,
  activeClassName,
  disabled = false,
  onActiveChange,
  children,
}: {
  label: string;
  className: string;
  activeClassName: string;
  disabled?: boolean;
  onActiveChange: (active: boolean) => void;
  children: React.ReactNode;
}) {
  const [pressed, setPressed] = useState(false);
  const pointerIdRef = useRef<number | null>(null);

  const activate = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (disabled) return;
    e.preventDefault();
    e.stopPropagation();
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {}
    pointerIdRef.current = e.pointerId;
    if (!pressed) {
      setPressed(true);
      triggerHaptic(12);
    }
    onActiveChange(true);
  };

  const deactivate = (e?: React.PointerEvent<HTMLButtonElement>) => {
    if (
      e &&
      pointerIdRef.current !== null &&
      e.pointerId !== pointerIdRef.current
    ) {
      return;
    }
    if (e) {
      try {
        e.currentTarget.releasePointerCapture(e.pointerId);
      } catch {}
    }
    pointerIdRef.current = null;
    setPressed(false);
    onActiveChange(false);
  };

  return (
    <button
      type="button"
      aria-label={label}
      className={`${className} touch-none select-none transition-transform duration-75 ${
        pressed && !disabled ? `${activeClassName} scale-95` : ""
      }`}
      onPointerDown={activate}
      onPointerUp={deactivate}
      onPointerCancel={deactivate}
      onLostPointerCapture={() => {
        if (pointerIdRef.current !== null) deactivate();
      }}
      onContextMenu={(e) => e.preventDefault()}
    >
      {children}
    </button>
  );
}

function SlideSteerPad({
  onLeftChange,
  onRightChange,
  onAnalogSteer,
}: {
  onLeftChange: (v: boolean) => void;
  onRightChange: (v: boolean) => void;
  onAnalogSteer: (v: number | undefined) => void;
}) {
  // Independent pointer-captured Left / Right steering buttons (zero conflicting analog/digital glitch!)
  const handleSide = (side: "left" | "right", active: boolean) => {
    onAnalogSteer(undefined);
    if (side === "left") {
      onLeftChange(active);
    } else {
      onRightChange(active);
    }
  };

  return (
    <div className="pointer-events-auto flex items-center gap-2 touch-none select-none">
      <MultiTouchPedal
        label="Steer Left"
        className="flex h-16 w-16 sm:h-20 sm:w-20 items-center justify-center rounded-2xl border border-white/20 bg-slate-950/65 text-white shadow-xl backdrop-blur-md"
        activeClassName="border-white bg-white/90 text-slate-950"
        onActiveChange={(active) => handleSide("left", active)}
      >
        <ArrowLeft className="size-7 sm:size-8" strokeWidth={2.5} />
      </MultiTouchPedal>
      <MultiTouchPedal
        label="Steer Right"
        className="flex h-16 w-16 sm:h-20 sm:w-20 items-center justify-center rounded-2xl border border-white/20 bg-slate-950/65 text-white shadow-xl backdrop-blur-md"
        activeClassName="border-white bg-white/90 text-slate-950"
        onActiveChange={(active) => handleSide("right", active)}
      >
        <ArrowRight className="size-7 sm:size-8" strokeWidth={2.5} />
      </MultiTouchPedal>
    </div>
  );
}

function VirtualSteeringWheel({
  onAnalogSteer,
}: {
  onAnalogSteer: (v: number | undefined) => void;
}) {
  const wheelRef = useRef<HTMLDivElement>(null);
  const pointerIdRef = useRef<number | null>(null);
  const centerXRef = useRef(0);
  const [steerVal, setSteerVal] = useState(0);

  const updateFromX = (clientX: number) => {
    const deltaX = clientX - centerXRef.current;
    // Slight deadzone for crisp straight-line stability + smooth progressive curve
    const raw = Math.max(-1, Math.min(1, deltaX / 54));
    const curved = Math.sign(raw) * Math.pow(Math.abs(raw), 1.15);
    setSteerVal(curved);
    onAnalogSteer(Math.abs(curved) < 0.04 ? 0 : curved);
  };

  const resetWheel = (e?: React.PointerEvent<HTMLDivElement>) => {
    if (
      e &&
      pointerIdRef.current !== null &&
      e.pointerId !== pointerIdRef.current
    ) {
      return;
    }
    if (e) {
      try {
        e.currentTarget.releasePointerCapture(e.pointerId);
      } catch {}
    }
    pointerIdRef.current = null;
    setSteerVal(0);
    onAnalogSteer(undefined);
  };

  const deg = steerVal * 78;

  return (
    <div
      ref={wheelRef}
      aria-label="Virtual Steering Wheel"
      className="pointer-events-auto relative flex size-28 sm:size-34 items-center justify-center rounded-full border border-white/20 bg-slate-950/60 shadow-2xl backdrop-blur-md touch-none select-none cursor-grab active:cursor-grabbing"
      onPointerDown={(e) => {
        e.preventDefault();
        e.stopPropagation();
        try {
          e.currentTarget.setPointerCapture(e.pointerId);
        } catch {}
        pointerIdRef.current = e.pointerId;
        const rect = wheelRef.current?.getBoundingClientRect();
        centerXRef.current = rect ? rect.left + rect.width / 2 : e.clientX;
        triggerHaptic(10);
        updateFromX(e.clientX);
      }}
      onPointerMove={(e) => {
        if (pointerIdRef.current !== e.pointerId) return;
        e.preventDefault();
        updateFromX(e.clientX);
      }}
      onPointerUp={resetWheel}
      onPointerCancel={resetWheel}
      onLostPointerCapture={() => {
        if (pointerIdRef.current !== null) resetWheel();
      }}
      onContextMenu={(e) => e.preventDefault()}
    >
      <div
        className="relative flex size-22 sm:size-28 items-center justify-center rounded-full border-[6px] border-slate-200/85 bg-slate-900/50 transition-transform duration-75"
        style={{ transform: `rotate(${deg}deg)` }}
      >
        <div className="absolute -top-1 h-2.5 w-2 rounded-sm bg-rose-500" />
        <div className="h-2.5 w-full bg-slate-300/80" />
        <div className="absolute bottom-1 h-8 w-3 rounded-b bg-slate-300/80" />
        <div className="absolute size-7 rounded-full border border-white/40 bg-slate-950 flex items-center justify-center">
          <div className="size-2 rounded-full bg-white/80" />
        </div>
      </div>
    </div>
  );
}

export function RaceHUD({
  speedKmh,
  gear,
  nitroPercent,
  isBoosting,
  isBoostCooldown,
  lap,
  maxLaps,
  totalTimeMs,
  bestLapMs,
  bannerText,
  rank,
  totalRacers,
  isWrongWay,
  cameraMode,
  graphicsQuality,
  isMuted,
  controlsMode,
  mobileControlType,
  autoDrive,
  isLandscape,
  driftScore,
  pingMs,
  transport,
  isMultiplayer,
  activeKeys,
  playerPos,
  remoteRacers,
  aiBots,
  onExitRace,
  onToggleCamera,
  onCycleGraphics,
  onToggleMute,
  onResetCar,
  onToggleControlsMode,
  onToggleAutoDrive,
  onCycleMobileControl,
  onToggleRotateScreen,
  onAnalogSteer,
  onTouchGasChange,
  onTouchBrakeChange,
  onTouchLeftChange,
  onTouchRightChange,
  onTouchDriftChange,
  onTouchNitroChange,
}: HUDProps) {
  const formatTimer = (ms: number) => {
    const s = ms / 1000;
    const m = Math.floor(s / 60);
    const sec = (s % 60).toFixed(2).padStart(5, "0");
    return `${m}:${sec}`;
  };

  const radarData = useMemo(() => {
    const N = SAMPLE_COUNT;
    let minX = Infinity;
    let maxX = -Infinity;
    let minZ = Infinity;
    let maxZ = -Infinity;
    for (let i = 0; i < N; i++) {
      const sp = CIRCUIT_SAMPLES[i]!;
      if (sp.x < minX) minX = sp.x;
      if (sp.x > maxX) maxX = sp.x;
      if (sp.z < minZ) minZ = sp.z;
      if (sp.z > maxZ) maxZ = sp.z;
    }
    const pad = 38;
    const vbX = minX - pad;
    const vbY = minZ - pad;
    const vbW = maxX - minX + pad * 2;
    const vbH = maxZ - minZ + pad * 2;

    let d = `M ${CIRCUIT_SAMPLES[0]!.x.toFixed(1)} ${CIRCUIT_SAMPLES[0]!.z.toFixed(1)}`;
    for (let i = 2; i < N; i += 2) {
      const sp = CIRCUIT_SAMPLES[i]!;
      d += ` L ${sp.x.toFixed(1)} ${sp.z.toFixed(1)}`;
    }
    d += " Z";

    const s0 = CIRCUIT_SAMPLES[0]!;
    return {
      path: d,
      viewBox: `${vbX.toFixed(1)} ${vbY.toFixed(1)} ${vbW.toFixed(1)} ${vbH.toFixed(1)}`,
      startX: s0.x,
      startZ: s0.z,
      startNx: s0.normalX,
      startNz: s0.normalZ,
    };
  }, []);

  const pingColorClass =
    pingMs === null
      ? "text-slate-400 border-white/10"
      : pingMs <= 65
        ? "text-emerald-400 border-emerald-500/35"
        : pingMs <= 150
          ? "text-amber-400 border-amber-500/35"
          : "text-rose-400 border-rose-500/35";

  const transportLabel =
    transport === "p2p"
      ? "P2P"
      : transport === "local"
        ? "LOCAL"
        : transport === "cloud"
          ? "CLOUD"
          : "SOLO";

  const nitroLabel = isBoosting
    ? "BOOST"
    : isBoostCooldown
      ? `WAIT ${nitroPercent}/${TRACK_CONFIG.nitroMinThreshold}%`
      : `${nitroPercent}%`;

  return (
    <>
      {/* ---------------- HIGH SPEED & NITRO RADIAL WARP + STREAKS ---------------- */}
      {speedKmh > 160 && GRAPHICS_PRESETS[graphicsQuality].speedLines && (
        <div className="pointer-events-none absolute inset-0 z-10 overflow-hidden">
          <div
            className="absolute inset-0 transition-opacity duration-200"
            style={{
              opacity: Math.min(0.68, (speedKmh - 160) / 95),
              background: isBoosting
                ? "radial-gradient(circle at center, transparent 46%, rgba(56, 189, 248, 0.28) 84%, rgba(251, 191, 36, 0.22) 100%)"
                : "radial-gradient(circle at center, transparent 54%, rgba(6, 182, 212, 0.22) 100%)",
            }}
          />
          {isBoosting && (
            <div
              className="absolute inset-[-25%] opacity-25 mix-blend-screen"
              style={{
                background:
                  "repeating-conic-gradient(from 0deg at 50% 50%, transparent 0deg 6deg, rgba(186,230,253,0.45) 6.5deg 7.2deg, transparent 7.6deg 14deg)",
                maskImage:
                  "radial-gradient(circle at center, transparent 36%, #000 72%)",
              }}
            />
          )}
        </div>
      )}

      {/* ---------------- FLOATING EVENT & DRIFT SCORE BADGES ---------------- */}
      <div className="pointer-events-none absolute inset-x-0 top-16 sm:top-20 z-25 flex flex-col items-center gap-2 px-4">
        {isWrongWay && (
          <div className="animate-pulse rounded-full border border-rose-400/70 bg-rose-600/85 px-4 py-1.5 text-center font-mono text-[0.7rem] font-black uppercase tracking-widest text-white shadow-[0_0_25px_rgba(244,63,94,0.75)] backdrop-blur-xl">
            ⚠️ WRONG WAY — TURN AROUND
          </div>
        )}
        {bannerText && (
          <div className="rounded-2xl border border-emerald-400/60 bg-slate-950/85 px-4 py-1.5 font-mono text-xs sm:text-sm font-black tracking-wider text-emerald-300 shadow-[0_0_24px_rgba(16,185,129,0.4)] backdrop-blur-xl animate-bounce">
            {bannerText}
          </div>
        )}
        {driftScore > 0 && speedKmh > 30 && (
          <div className="flex items-center gap-1.5 rounded-full border border-amber-400/50 bg-slate-950/75 px-3 py-1 font-mono text-[0.65rem] font-black uppercase tracking-wider text-amber-300 backdrop-blur-md">
            <Flame className="size-3.5 text-amber-400" />
            Drift: {driftScore.toLocaleString()}
          </div>
        )}
      </div>

      {/* ---------------- TOP HUD TELEMETRY & ACTION BAR (STRADA MINIMAL) ---------------- */}
      <div className="pointer-events-none absolute inset-x-3 top-3 sm:inset-x-5 sm:top-4 z-30 flex items-start justify-between gap-2">
        {/* Top-Left: Subtle Alpine Route Waypoint + Lap / Time */}
        <div className="flex flex-col gap-1.5 shrink-0">
          <div className="pointer-events-auto rounded-2xl border border-white/12 bg-slate-950/50 px-3 py-2 backdrop-blur-md shadow-lg">
            <p className="font-sans text-[0.58rem] font-medium uppercase tracking-[0.22em] text-white/70 leading-none">
              Horizon Pass
            </p>
            <div className="mt-1 flex items-center gap-1.5">
              <span className="inline-block size-2 rotate-45 border border-amber-300 bg-amber-400/90 shadow-[0_0_8px_rgba(251,191,36,0.6)]" />
              <span className="font-sans text-xs sm:text-sm font-semibold text-white tracking-tight">
                Lago di Sera
              </span>
              <span className="ml-1 font-mono text-[0.65rem] tabular-nums text-white/75">
                {formatTimer(totalTimeMs)}
              </span>
            </div>
            {bestLapMs ? (
              <p className="mt-0.5 font-mono text-[0.55rem] tabular-nums text-amber-300/90">
                Best {(bestLapMs / 1000).toFixed(2)}s
              </p>
            ) : null}
          </div>

          {isMultiplayer && (
            <div
              className={`pointer-events-auto inline-flex w-fit items-center gap-1.5 rounded-xl border bg-slate-950/60 px-2.5 py-1 font-mono text-[0.58rem] font-bold backdrop-blur-md shadow ${pingColorClass}`}
            >
              <Wifi className="size-3" />
              <span>{pingMs !== null ? `${pingMs} ms` : "... ms"}</span>
              <span className="rounded bg-white/10 px-1 py-0.2 text-[0.5rem] text-slate-300">
                {transportLabel}
              </span>
            </div>
          )}
        </div>

        {/* Center: Live Standings, Lap & Mobile Speed/Gear */}
        <div className="pointer-events-auto flex items-center gap-2 rounded-2xl border border-white/15 bg-slate-950/80 px-3 py-1.5 sm:px-4 sm:py-2 backdrop-blur-xl shadow-xl">
          <div className="flex items-center gap-1">
            <Trophy className="size-3.5 text-amber-400" />
            <span className="font-mono text-base sm:text-xl font-black text-white">
              P{rank}
            </span>
            <span className="font-mono text-[0.6rem] text-slate-400">
              /{totalRacers}
            </span>
          </div>

          <div className="h-4 w-px bg-white/15" />

          <div className="font-mono text-[0.65rem] sm:text-xs font-bold text-slate-200">
            LAP{" "}
            <span className="text-cyan-400 font-extrabold">
              {Math.min(lap, maxLaps)}
            </span>
            /{maxLaps}
          </div>

          <div className="flex sm:hidden items-center gap-1 border-l border-white/15 pl-2 font-mono text-xs font-black text-cyan-300">
            {speedKmh}
            <span className="text-[0.48rem] text-slate-400">KMH</span>
          </div>
        </div>

        {/* Right: Action Controls + Camera/Touch Switchers */}
        <div className="pointer-events-auto flex flex-col items-end gap-1.5">
          <div className="flex items-center gap-1 sm:gap-1.5">
            <button
              type="button"
              onClick={() => {
                triggerHaptic();
                onToggleRotateScreen();
              }}
              aria-label="Toggle Fullscreen"
              title="Fullscreen / Rotate"
              className="flex h-8 sm:h-9 items-center gap-1 rounded-xl border border-cyan-400/45 bg-cyan-950/80 px-2 sm:px-2.5 text-cyan-300 shadow-lg backdrop-blur-xl active:scale-90 transition-all hover:bg-cyan-900"
            >
              {isLandscape ? (
                <Minimize2 className="size-3.5" />
              ) : (
                <Maximize2 className="size-3.5" />
              )}
              <span className="hidden md:inline font-mono text-[0.58rem] font-bold uppercase">
                {isLandscape ? "Exit Full" : "Full"}
              </span>
            </button>

            <button
              type="button"
              onClick={() => {
                triggerHaptic();
                onResetCar();
              }}
              aria-label="Reset Car"
              title="Reset Car (R)"
              className="flex size-8 sm:size-9 items-center justify-center rounded-xl border border-white/15 bg-slate-950/80 text-slate-300 shadow-lg backdrop-blur-xl active:scale-90 transition-all hover:text-white"
            >
              <RotateCcw className="size-3.5" />
            </button>

            <button
              type="button"
              onClick={() => {
                triggerHaptic();
                onToggleCamera();
              }}
              aria-label="Switch Camera"
              title={`Camera: ${cameraMode.toUpperCase()} (C)`}
              className="flex h-8 sm:h-9 items-center gap-1 rounded-xl border border-white/15 bg-slate-950/80 px-2 text-slate-300 shadow-lg backdrop-blur-xl active:scale-90 transition-all hover:text-white"
            >
              <Camera className="size-3.5 text-cyan-400" />
              <span className="hidden sm:inline font-mono text-[0.56rem] font-bold uppercase">
                {cameraMode}
              </span>
            </button>

            <button
              type="button"
              onClick={() => {
                triggerHaptic();
                onToggleMute();
              }}
              aria-label="Toggle Mute"
              title="Mute / Unmute (M)"
              className="flex size-8 sm:size-9 items-center justify-center rounded-xl border border-white/15 bg-slate-950/80 text-slate-300 shadow-lg backdrop-blur-xl active:scale-90 transition-all hover:text-white"
            >
              {isMuted ? (
                <VolumeX className="size-3.5 text-rose-400" />
              ) : (
                <Volume2 className="size-3.5 text-cyan-400" />
              )}
            </button>

            <button
              type="button"
              onClick={() => {
                triggerHaptic();
                onExitRace();
              }}
              aria-label="Exit Race"
              title="Exit Race"
              className="flex h-8 sm:h-9 items-center gap-1 rounded-xl border border-rose-500/45 bg-rose-950/85 px-2 sm:px-2.5 text-rose-300 shadow-lg backdrop-blur-xl active:scale-90 transition-all hover:bg-rose-900 hover:text-white"
            >
              <LogOut className="size-3.5" />
              <span className="hidden sm:inline font-mono text-[0.58rem] font-bold uppercase">
                Exit
              </span>
            </button>
          </div>

          {/* 2nd Row: Responsive Mode Toggle (Graphics Quality + Touch <-> Keys + Auto-Gas + Steer Mode) */}
          <div className="flex flex-wrap items-center justify-end gap-1.5">
            <button
              type="button"
              onClick={() => {
                triggerHaptic();
                onCycleGraphics();
              }}
              aria-label="Switch Graphics Quality"
              title={`Graphics: ${GRAPHICS_PRESETS[graphicsQuality].label} (tap to cycle)`}
              className={`flex items-center gap-1 rounded-xl border px-2 py-1 font-mono text-[0.55rem] font-bold uppercase backdrop-blur-xl transition-all active:scale-90 ${
                graphicsQuality === "ultra"
                  ? "border-amber-400/55 bg-amber-950/75 text-amber-300 shadow-[0_0_12px_rgba(251,191,36,0.25)]"
                  : graphicsQuality === "balanced"
                    ? "border-cyan-400/45 bg-slate-950/80 text-cyan-300"
                    : "border-white/15 bg-slate-950/80 text-slate-300"
              }`}
            >
              <Sparkles className="size-3" />
              <span>{GRAPHICS_PRESETS[graphicsQuality].shortLabel}</span>
            </button>

            <button
              type="button"
              onClick={() => {
                triggerHaptic();
                onToggleControlsMode();
              }}
              className="flex items-center gap-1 rounded-xl border border-white/15 bg-slate-950/80 px-2 py-1 font-mono text-[0.55rem] font-bold uppercase text-slate-200 backdrop-blur-xl transition-all active:scale-90"
            >
              {controlsMode === "touch" ? (
                <Gamepad2 className="size-3 text-cyan-400" />
              ) : (
                <Keyboard className="size-3 text-cyan-400" />
              )}
              <span>{controlsMode === "touch" ? "Touch UI" : "Keys UI"}</span>
            </button>

            {controlsMode === "touch" && (
              <>
                <button
                  type="button"
                  onClick={() => {
                    triggerHaptic();
                    onToggleAutoDrive();
                  }}
                  className={`flex items-center gap-1 rounded-xl border px-2 py-1 font-mono text-[0.55rem] font-bold uppercase backdrop-blur-xl transition-all active:scale-90 ${
                    autoDrive
                      ? "border-emerald-400/50 bg-emerald-950/80 text-emerald-300"
                      : "border-white/15 bg-slate-950/80 text-slate-400"
                  }`}
                >
                  <Zap className="size-3" />
                  <span>Auto: {autoDrive ? "ON" : "OFF"}</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    triggerHaptic();
                    onCycleMobileControl();
                  }}
                  className="flex items-center gap-1 rounded-xl border border-cyan-400/45 bg-slate-950/85 px-2 py-1 font-mono text-[0.55rem] font-bold uppercase text-cyan-300 backdrop-blur-xl transition-all active:scale-90"
                >
                  {mobileControlType === "wheel" ? (
                    <Gauge className="size-3" />
                  ) : mobileControlType === "tilt" ? (
                    <Compass className="size-3" />
                  ) : (
                    <Gamepad2 className="size-3" />
                  )}
                  <span>{mobileControlType.toUpperCase()}</span>
                </button>
              </>
            )}
          </div>
        </div>
      </div>

      {/* ---------------- STRADA-STYLE CIRCULAR RPM TACHOMETER & SPEED CLUSTER (BOTTOM RIGHT DESKTOP) ---------------- */}
      {(() => {
        const gearNum = gear === "N" || gear === "R" ? 1 : Math.max(1, Number(gear) || 1);
        const gearRatioMax = [0, 52, 88, 126, 162, 196, 232][Math.min(6, gearNum)] ?? 220;
        const gearRatioMin = [0, 0, 38, 72, 108, 142, 174][Math.min(6, gearNum)] ?? 0;
        const rawRpm =
          speedKmh <= 2
            ? 0.9
            : Math.min(
                7.9,
                Math.max(
                  1.1,
                  1.4 + ((speedKmh - gearRatioMin) / Math.max(24, gearRatioMax - gearRatioMin)) * 6.2
                )
              );
        // Arc spans -135deg (0 RPM) to +135deg (8 RPM)
        const needleDeg = -135 + (rawRpm / 8) * 270;
        const r = 60;
        const cx = 74;
        const cy = 74;
        const nitroCircumference = 2 * Math.PI * 66;
        const nitroArc = (nitroPercent / 100) * (nitroCircumference * 0.25);

        return (
          <div className="pointer-events-none absolute bottom-4 right-5 z-20 hidden sm:flex items-end">
            <div className="relative flex size-[148px] items-center justify-center rounded-full border border-white/15 bg-[#0b1019]/70 backdrop-blur-md shadow-[0_18px_48px_-12px_rgba(0,0,0,0.65)]">
              <svg viewBox="0 0 148 148" className="absolute inset-0 size-full">
                {/* Outer slim nitro progress arc along bottom right */}
                <circle
                  cx={cx}
                  cy={cy}
                  r={66}
                  fill="none"
                  stroke={isBoostCooldown ? "#f59e0b" : isBoosting ? "#38bdf8" : "#e2e8f0"}
                  strokeWidth={2.5}
                  strokeLinecap="round"
                  strokeOpacity={0.85}
                  strokeDasharray={`${nitroArc} ${nitroCircumference}`}
                  transform={`rotate(45 ${cx} ${cy})`}
                />

                {/* 0..8 RPM Radial Ticks (redline at 7..8) */}
                {Array.from({ length: 33 }, (_, i) => {
                  const val = i / 4;
                  const major = i % 4 === 0;
                  const rad = ((-225 + (val / 8) * 270) * Math.PI) / 180;
                  const inner = major ? r - 11 : r - 6;
                  const x1 = cx + Math.cos(rad) * inner;
                  const y1 = cy + Math.sin(rad) * inner;
                  const x2 = cx + Math.cos(rad) * (r - 1);
                  const y2 = cy + Math.sin(rad) * (r - 1);
                  const isRedline = val >= 7;
                  return (
                    <line
                      key={i}
                      x1={x1}
                      y1={y1}
                      x2={x2}
                      y2={y2}
                      stroke={isRedline ? "#ef4444" : major ? "#f8fafc" : "rgba(255,255,255,0.4)"}
                      strokeWidth={major ? 1.8 : 1}
                      strokeLinecap="round"
                    />
                  );
                })}

                {/* Digit labels 0..8 */}
                {[0, 1, 2, 3, 4, 5, 6, 7, 8].map((n) => {
                  const rad = ((-225 + (n / 8) * 270) * Math.PI) / 180;
                  const lx = cx + Math.cos(rad) * (r - 20);
                  const ly = cy + Math.sin(rad) * (r - 20) + 3;
                  return (
                    <text
                      key={n}
                      x={lx}
                      y={ly}
                      textAnchor="middle"
                      fontSize="8.5"
                      fontFamily="ui-sans-serif, system-ui, sans-serif"
                      fontWeight={600}
                      fill={n >= 7 ? "#f87171" : "rgba(255,255,255,0.72)"}
                    >
                      {n}
                    </text>
                  );
                })}

                {/* Orange RPM Indicator Needle */}
                <g transform={`rotate(${needleDeg} ${cx} ${cy})`}>
                  <line
                    x1={cx}
                    y1={cy - 46}
                    x2={cx}
                    y2={cy - 59}
                    stroke="#f97316"
                    strokeWidth="2.8"
                    strokeLinecap="round"
                  />
                </g>
              </svg>

              {/* Center Boxed Gear + Speed + Unit + Mode */}
              <div className="relative z-10 flex flex-col items-center pt-1">
                <span className="inline-flex h-5 min-w-5 items-center justify-center rounded border border-white/30 bg-white/10 px-1 font-mono text-[0.68rem] font-bold text-white leading-none">
                  {gear}
                </span>
                <span className="mt-1 font-sans text-[2.15rem] font-medium leading-none tracking-tight text-white tabular-nums">
                  {speedKmh}
                </span>
                <span className="mt-1 font-sans text-[0.55rem] font-semibold uppercase tracking-[0.2em] text-white/60">
                  KM/H
                </span>
                <span
                  className={`mt-1.5 font-sans text-[0.52rem] font-bold uppercase tracking-[0.2em] ${
                    isBoostCooldown
                      ? "text-amber-300"
                      : isBoosting
                        ? "text-sky-300 animate-pulse"
                        : "text-white/75"
                  }`}
                >
                  {isBoostCooldown ? "COOLING" : isBoosting ? "BOOST" : `NITRO ${nitroPercent}%`}
                </span>
              </div>
            </div>
          </div>
        );
      })()}

      {/* ---------------- CLEAN AUTO-CENTERED CIRCUIT MINIMAP WITH DIRECTIONAL ARROW ---------------- */}
      <div
        className={`pointer-events-none z-20 ${
          controlsMode === "touch"
            ? "absolute left-3 top-20 sm:left-4 sm:top-24"
            : "hidden sm:block absolute bottom-4 left-5"
        }`}
      >
        <div className="relative flex size-[88px] sm:size-[126px] items-center justify-center overflow-hidden rounded-2xl border border-white/15 bg-[#0b111b]/70 shadow-[0_14px_38px_-10px_rgba(0,0,0,0.65)] backdrop-blur-md">
          <svg
            className="relative z-[1] size-[80px] sm:size-[116px]"
            viewBox={radarData.viewBox}
            preserveAspectRatio="xMidYMid meet"
          >
            {/* Outer dark track border */}
            <path
              d={radarData.path}
              fill="none"
              stroke="rgba(15,23,42,0.92)"
              strokeWidth="34"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            {/* Clean bright asphalt center line */}
            <path
              d={radarData.path}
              fill="none"
              stroke="rgba(226,232,240,0.85)"
              strokeWidth="12"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            {/* Accurate Start / Finish Line from CIRCUIT_SAMPLES[0] */}
            <line
              x1={radarData.startX - radarData.startNx * 18}
              y1={radarData.startZ - radarData.startNz * 18}
              x2={radarData.startX + radarData.startNx * 18}
              y2={radarData.startZ + radarData.startNz * 18}
              stroke="#ef4444"
              strokeWidth="10"
              strokeLinecap="round"
            />

            {remoteRacers.map((rp) => (
              <circle
                key={rp.id}
                cx={rp.x}
                cy={rp.z}
                r="14"
                fill={rp.color}
                stroke="#0f172a"
                strokeWidth="4"
              />
            ))}

            {aiBots.map((bot) => (
              <circle
                key={bot.id}
                cx={bot.x}
                cy={bot.z}
                r="12"
                fill={bot.color}
                stroke="#0f172a"
                strokeWidth="3.5"
              />
            ))}

            {/* Crisp directional triangle arrow showing exact car heading */}
            <g
              transform={`translate(${playerPos.x.toFixed(1)} ${playerPos.z.toFixed(1)}) rotate(${(180 - (playerPos.rotation * 180) / Math.PI).toFixed(1)})`}
            >
              <polygon
                points="0,-24 16,18 0,9 -16,18"
                fill="#38bdf8"
                stroke="#ffffff"
                strokeWidth="4"
                strokeLinejoin="round"
              />
            </g>
          </svg>
        </div>
      </div>

      {/* ---------------- MOBILE TOUCH DRIVE CONTROLS ---------------- */}
      {controlsMode === "touch" && (
        <div
          className="pointer-events-none absolute inset-x-3 sm:inset-x-5 bottom-3 sm:bottom-5 z-30 flex items-end justify-between gap-2 touch-none select-none"
          style={{ paddingBottom: "env(safe-area-inset-bottom, 0px)" }}
        >
          {/* Left Side: Steering */}
          <div className="flex items-end">
            {mobileControlType === "wheel" ? (
              <VirtualSteeringWheel onAnalogSteer={onAnalogSteer} />
            ) : mobileControlType === "tilt" ? (
              <div className="pointer-events-auto flex items-center gap-2 rounded-xl border border-white/20 bg-slate-950/70 px-3 py-2 font-mono text-[0.62rem] font-semibold uppercase text-white backdrop-blur-md">
                <Compass className="size-4 text-white/80" />
                <span>Tilt Active</span>
              </div>
            ) : (
              <SlideSteerPad
                onLeftChange={onTouchLeftChange}
                onRightChange={onTouchRightChange}
                onAnalogSteer={onAnalogSteer}
              />
            )}
          </div>

          {/* Right Side: Ergonomic 2-Row Arc — Drift + Nitro on top, Brake + BIG Gas Accelerator below */}
          <div className="pointer-events-auto flex flex-col items-end gap-2 touch-none select-none">
            {/* Top Row: DRIFT & NITRO (Always Visible!) */}
            <div className="flex items-center gap-2">
              <MultiTouchPedal
                label="Drift / Handbrake"
                className="flex h-11 sm:h-12 px-3.5 sm:px-4 items-center justify-center rounded-xl border border-amber-400/55 bg-slate-950/70 font-mono text-[0.62rem] sm:text-[0.68rem] font-bold uppercase tracking-wider text-amber-300 shadow-lg backdrop-blur-md"
                activeClassName="bg-amber-400 text-slate-950 border-amber-300"
                onActiveChange={onTouchDriftChange}
              >
                DRIFT
              </MultiTouchPedal>

              <MultiTouchPedal
                label="Nitro Boost"
                disabled={isBoostCooldown}
                className={`flex h-11 sm:h-12 min-w-[4.5rem] px-3 items-center justify-center gap-1 rounded-xl border font-mono text-[0.6rem] sm:text-[0.64rem] font-bold uppercase tracking-wider shadow-lg backdrop-blur-md ${
                  isBoostCooldown
                    ? "border-amber-500/35 bg-slate-950/70 text-amber-300/80"
                    : "border-sky-300/55 bg-slate-950/75 text-sky-200"
                }`}
                activeClassName="bg-sky-300 text-slate-950 border-white"
                onActiveChange={onTouchNitroChange}
              >
                <Flame
                  className={`size-3.5 shrink-0 ${
                    isBoostCooldown ? "text-amber-400" : "text-sky-300"
                  }`}
                />
                <span>{nitroLabel}</span>
              </MultiTouchPedal>
            </div>

            {/* Bottom Row: BRAKE & BIG GAS ACCELERATOR */}
            <div className="flex items-end gap-2">
              <MultiTouchPedal
                label="Brake and Reverse"
                className="flex h-16 w-16 sm:h-18 sm:w-18 flex-col items-center justify-center rounded-2xl border border-rose-400/55 bg-slate-950/70 text-rose-200 shadow-xl backdrop-blur-md"
                activeClassName="bg-rose-500 text-white border-rose-200"
                onActiveChange={onTouchBrakeChange}
              >
                <ArrowDown className="size-5 sm:size-6" strokeWidth={2.5} />
                <span className="mt-0.5 font-mono text-[0.54rem] font-bold uppercase tracking-wider">
                  Brake
                </span>
              </MultiTouchPedal>

              <MultiTouchPedal
                label="Gas Accelerator"
                className={`flex h-22 w-18 sm:h-26 sm:w-22 flex-col items-center justify-center rounded-2xl border shadow-xl backdrop-blur-md ${
                  autoDrive
                    ? "border-emerald-400/55 bg-emerald-950/60 text-emerald-200"
                    : "border-white/35 bg-white/15 text-white"
                }`}
                activeClassName="bg-emerald-400 text-slate-950 border-emerald-200"
                onActiveChange={onTouchGasChange}
              >
                <ArrowUp className="size-7 sm:size-8" strokeWidth={2.6} />
                <span className="mt-0.5 font-mono text-[0.58rem] font-bold uppercase tracking-wider">
                  {autoDrive ? "Auto" : "Gas"}
                </span>
              </MultiTouchPedal>
            </div>
          </div>
        </div>
      )}

      {/* ---------------- RESPONSIVE INTERACTIVE DESKTOP CONTROLS DECK ---------------- */}
      {controlsMode === "keyboard" && (
        <div className="pointer-events-none absolute bottom-4 left-1/2 -translate-x-1/2 z-20 hidden sm:flex items-center gap-2.5 rounded-2xl border border-white/15 bg-slate-950/80 px-3.5 py-2 backdrop-blur-xl shadow-2xl">
          {/* Interactive Directional Keys */}
          <div className="pointer-events-auto flex items-center gap-1">
            {[
              { label: "←", active: activeKeys.left, onSet: onTouchLeftChange },
              { label: "↑", active: activeKeys.gas, onSet: onTouchGasChange },
              { label: "↓", active: activeKeys.brake, onSet: onTouchBrakeChange },
              { label: "→", active: activeKeys.right, onSet: onTouchRightChange },
            ].map((k) => (
              <button
                key={k.label}
                type="button"
                onMouseDown={() => k.onSet(true)}
                onMouseUp={() => k.onSet(false)}
                onMouseLeave={() => k.onSet(false)}
                className={`flex size-7 items-center justify-center rounded-lg border font-mono text-xs font-black transition-all ${
                  k.active
                    ? "border-cyan-300 bg-cyan-400 text-slate-950 scale-95 shadow-[0_0_12px_rgba(34,211,238,0.6)]"
                    : "border-white/15 bg-slate-900/90 text-slate-300 hover:border-white/30"
                }`}
              >
                {k.label}
              </button>
            ))}
          </div>

          <div className="h-5 w-px bg-white/15" />

          {/* Interactive Drift & Nitro Keys */}
          <div className="pointer-events-auto flex items-center gap-1.5 font-mono text-[0.65rem] font-bold">
            <button
              type="button"
              onMouseDown={() => onTouchDriftChange(true)}
              onMouseUp={() => onTouchDriftChange(false)}
              onMouseLeave={() => onTouchDriftChange(false)}
              className={`rounded-lg border px-2.5 py-1 transition-all ${
                activeKeys.drift
                  ? "border-amber-300 bg-amber-400 text-slate-950 shadow-[0_0_12px_rgba(251,191,36,0.6)]"
                  : "border-amber-500/40 bg-amber-500/15 text-amber-300"
              }`}
            >
              SPACE · DRIFT
            </button>

            <button
              type="button"
              onMouseDown={() => onTouchNitroChange(true)}
              onMouseUp={() => onTouchNitroChange(false)}
              onMouseLeave={() => onTouchNitroChange(false)}
              className={`rounded-lg border px-2.5 py-1 transition-all ${
                isBoostCooldown
                  ? "border-amber-500/40 bg-amber-950/70 text-amber-300"
                  : activeKeys.nitro || isBoosting
                    ? "border-cyan-200 bg-cyan-400 text-slate-950 shadow-[0_0_14px_rgba(34,211,238,0.7)]"
                    : "border-cyan-500/45 bg-cyan-500/15 text-cyan-300"
              }`}
            >
              SHIFT · {isBoostCooldown ? `WAIT ${nitroPercent}%` : "NITRO"}
            </button>
          </div>

          <span className="hidden lg:inline font-mono text-[0.62rem] text-slate-400 pl-1">
            <b className="text-white">C</b> Cam · <b className="text-white">R</b> Reset
          </span>
        </div>
      )}
    </>
  );
}
