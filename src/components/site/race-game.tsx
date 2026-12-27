/**
 * Horizon Grand Prix — Next-Gen 3D Multiplayer & AI Arcade Racer
 * Highlights:
 * - Sculpted Metallic Clearcoat Hypercar 3D Model with wheel arches, GT wing, interior steering wheel & contact shadow
 * - 4 Camera Perspectives: Chase (GT Rear-3/4), Cockpit (Interior POV), Hood/Bumper, and Top-Down
 * - Balanced Speeds (180 km/h cruise / 223 km/h Nitro) with 30% Recharge Cooldown Limit
 * - Dual-Transport Netcode (WebRTC P2P + BroadcastChannel + Coalesced Cloud) with live Ping (ms)
 * - GPU-Instanced Drift Tire Smoke, Persistent Skid Marks, Sparks & Twin Afterburners
 * - Portal Fullscreen above Navbar + Zero-Leak Audio Lifecycle
 */

import { memo, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";
import { toast } from "sonner";
import type { Player } from "@/lib/arcade";
import { getValidPlayers, type RacePlayer, type RaceRoom } from "@/lib/race";
import { RaceNetSession, type NetMetrics } from "@/lib/race-net";
import { raceAudio } from "./race/race-audio";
import {
  BOOST_PADS,
  CIRCUIT_SAMPLES,
  START_GRID_POS,
  TOTAL_GATES,
  TRACK_CONFIG,
  findNearestSplinePoint,
  getStartingGridPos,
  stepCarPhysics,
  type CarPhysicsState,
  type DriveInputs,
} from "./race/race-physics";
import { Track3D } from "./race/race-track";
import { createAIRivals, updateAIRivals, type AIRival } from "./race/race-ai";
import {
  DriverNameSprite,
  RaceParticlesFX,
  type TelemetryFxSource,
} from "./race/race-effects";
import { RaceHUD, type MobileControlType } from "./race/race-hud";
import {
  GRAPHICS_PRESETS,
  RaceEnvironment,
  getInitialGraphicsQuality,
  nextGraphicsQuality,
  type GraphicsQuality,
} from "./race/race-graphics";

/** Keeps renderer tone-mapping exposure live-synced with the selected graphics preset */
function ExposureSync({ exposure }: { exposure: number }) {
  const { gl } = useThree();
  useEffect(() => {
    gl.toneMappingExposure = exposure;
  }, [gl, exposure]);
  return null;
}

export type CameraMode = "chase" | "cockpit" | "bumper" | "top";

interface CarVisualPose {
  x: number;
  z: number;
  vx?: number;
  vz?: number;
  rotation: number;
  speed: number;
  steerAngle: number;
  lateralG?: number;
  driftSlipAngle?: number;
  isDrifting: boolean;
  isBoosting: boolean;
  isBraking: boolean;
  isReversing: boolean;
}

/* =========================================================================
   SCULPTED GT3 / HYPERCAR 3D MODEL (EXTRUDED AERO BODY & 5-SPOKE WHEELS)
   ========================================================================= */

function createCarBodyGeometries() {
  // 1) Main sculpted side-profile body extruded across width, rotated so +Z is nose
  const bodyShape = new THREE.Shape();
  bodyShape.moveTo(-1.62, -0.14); // rear diffuser bottom
  bodyShape.lineTo(-1.58, 0.04);
  bodyShape.quadraticCurveTo(-1.56, 0.25, -1.36, 0.3); // rear deck tail
  bodyShape.lineTo(-0.52, 0.34); // engine deck
  bodyShape.quadraticCurveTo(-0.08, 0.34, 0.36, 0.28); // beltline
  bodyShape.quadraticCurveTo(1.08, 0.24, 1.48, 0.06); // sloping nose hood
  bodyShape.quadraticCurveTo(1.66, -0.02, 1.66, -0.14); // front splitter lip
  bodyShape.lineTo(1.22, -0.18);
  bodyShape.lineTo(-1.26, -0.18);
  bodyShape.closePath();

  const bodyGeo = new THREE.ExtrudeGeometry(bodyShape, {
    depth: 1.54,
    bevelEnabled: true,
    bevelThickness: 0.12,
    bevelSize: 0.07,
    bevelSegments: 2,
    curveSegments: 8,
  });
  bodyGeo.translate(0, 0, -0.77);
  bodyGeo.rotateY(-Math.PI / 2); // shape +X -> world +Z (forward)
  bodyGeo.computeVertexNormals();

  // 2) Sweeping teardrop fastback cabin canopy
  const canopyShape = new THREE.Shape();
  canopyShape.moveTo(-1.05, 0.24);
  canopyShape.quadraticCurveTo(-0.55, 0.68, -0.05, 0.72); // smooth fastback slope
  canopyShape.quadraticCurveTo(0.32, 0.72, 0.62, 0.34); // raked windshield
  canopyShape.lineTo(0.62, 0.22);
  canopyShape.lineTo(-1.05, 0.22);
  canopyShape.closePath();

  const canopyGeo = new THREE.ExtrudeGeometry(canopyShape, {
    depth: 0.94,
    bevelEnabled: true,
    bevelThickness: 0.1,
    bevelSize: 0.05,
    bevelSegments: 2,
    curveSegments: 8,
  });
  canopyGeo.translate(0, 0, -0.47);
  canopyGeo.rotateY(-Math.PI / 2);
  canopyGeo.computeVertexNormals();

  // 3) Sculpted wheel arch haunch (front/rear curved fender flare)
  const fenderShape = new THREE.Shape();
  fenderShape.moveTo(-0.56, -0.12);
  fenderShape.quadraticCurveTo(-0.5, 0.32, 0.0, 0.35);
  fenderShape.quadraticCurveTo(0.5, 0.32, 0.56, -0.12);
  fenderShape.lineTo(0.42, -0.12);
  fenderShape.absarc(0, -0.08, 0.38, 0, Math.PI, false);
  fenderShape.closePath();

  const fenderGeo = new THREE.ExtrudeGeometry(fenderShape, {
    depth: 0.32,
    bevelEnabled: true,
    bevelThickness: 0.04,
    bevelSize: 0.025,
    bevelSegments: 1,
    curveSegments: 8,
  });
  fenderGeo.translate(0, 0, -0.16);
  fenderGeo.rotateY(-Math.PI / 2);
  fenderGeo.computeVertexNormals();

  // 4) Swept GT Airfoil rear wing blade
  const wingShape = new THREE.Shape();
  wingShape.moveTo(-0.22, 0.02);
  wingShape.quadraticCurveTo(0, 0.08, 0.22, 0.04);
  wingShape.quadraticCurveTo(0, -0.02, -0.22, 0.02);
  const wingGeo = new THREE.ExtrudeGeometry(wingShape, {
    depth: 1.88,
    bevelEnabled: false,
    curveSegments: 6,
  });
  wingGeo.translate(0, 0, -0.94);
  wingGeo.rotateY(-Math.PI / 2);
  wingGeo.computeVertexNormals();

  return { bodyGeo, canopyGeo, fenderGeo, wingGeo };
}

let cachedRimFaceTex: THREE.CanvasTexture | null = null;
function getRimFaceTexture(): THREE.CanvasTexture | null {
  if (cachedRimFaceTex) return cachedRimFaceTex;
  if (typeof document === "undefined") return null;
  const size = 256;
  const c = document.createElement("canvas");
  c.width = size;
  c.height = size;
  const ctx = c.getContext("2d");
  if (!ctx) return null;
  const cx = size / 2;
  const cy = size / 2;

  // Deep dark barrel background
  ctx.fillStyle = "#0b0f17";
  ctx.fillRect(0, 0, size, size);

  // Subtle drilled brake rotor ring behind spokes
  ctx.beginPath();
  ctx.arc(cx, cy, 86, 0, Math.PI * 2);
  ctx.fillStyle = "#475569";
  ctx.fill();
  ctx.beginPath();
  ctx.arc(cx, cy, 62, 0, Math.PI * 2);
  ctx.fillStyle = "#1e293b";
  ctx.fill();

  // Red brake caliper glow peeking behind spokes
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, 78, -0.5, 0.5);
  ctx.lineWidth = 18;
  ctx.strokeStyle = "#ef4444";
  ctx.stroke();
  ctx.restore();

  // 5 sharp twin-spoke metallic alloy spokes
  for (let i = 0; i < 5; i++) {
    const ang = (i * Math.PI * 2) / 5;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(ang);
    ctx.fillStyle = "#e2e8f0";
    ctx.fillRect(-10, -118, 8, 92);
    ctx.fillRect(2, -118, 8, 92);
    ctx.fillStyle = "#94a3b8";
    ctx.fillRect(-2, -118, 4, 92);
    ctx.restore();
  }

  // Outer machined metallic lip ring
  ctx.beginPath();
  ctx.arc(cx, cy, 118, 0, Math.PI * 2);
  ctx.lineWidth = 12;
  ctx.strokeStyle = "#f1f5f9";
  ctx.stroke();

  // Dark tire sidewall outer ring
  ctx.beginPath();
  ctx.arc(cx, cy, 126, 0, Math.PI * 2);
  ctx.lineWidth = 10;
  ctx.strokeStyle = "#111318";
  ctx.stroke();

  // Center-lock anodized gold hub nut
  ctx.beginPath();
  ctx.arc(cx, cy, 24, 0, Math.PI * 2);
  ctx.fillStyle = "#0f172a";
  ctx.fill();
  ctx.beginPath();
  ctx.arc(cx, cy, 14, 0, Math.PI * 2);
  ctx.fillStyle = "#f59e0b";
  ctx.fill();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  cachedRimFaceTex = tex;
  return tex;
}

/** Ultra-fast 3-mesh wheel (75% fewer draw calls than 11-mesh wheel, looks super crisp!) */
function AlloyWheel({
  radius,
  width,
  side,
}: {
  radius: number;
  width: number;
  side: -1 | 1;
}) {
  const rimTex = useMemo(() => getRimFaceTexture(), []);
  return (
    <group>
      {/* Tire cylinder */}
      <mesh rotation={[0, 0, Math.PI / 2]}>
        <cylinderGeometry args={[radius, radius, width, 18]} />
        <meshStandardMaterial color="#111318" roughness={0.86} metalness={0.05} />
      </mesh>
      {/* High-detail metallic 5-spoke rim face disc (rotates cleanly around X axle!) */}
      <mesh
        position={[side * (width * 0.505), 0, 0]}
        rotation={[0, side > 0 ? Math.PI / 2 : -Math.PI / 2, 0]}
      >
        <circleGeometry args={[radius * 0.88, 20]} />
        <meshStandardMaterial
          map={rimTex}
          color={rimTex ? "#ffffff" : "#cbd5e1"}
          metalness={0.82}
          roughness={0.22}
        />
      </mesh>
    </group>
  );
}

let sharedCarGeos: ReturnType<typeof createCarBodyGeometries> | null = null;
function getSharedCarGeos() {
  if (!sharedCarGeos) sharedCarGeos = createCarBodyGeometries();
  return sharedCarGeos;
}

function createGroundShadowTexture(): THREE.CanvasTexture | null {
  if (typeof document === "undefined") return null;
  const canvas = document.createElement("canvas");
  canvas.width = 128;
  canvas.height = 256;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;
  const grad = ctx.createRadialGradient(64, 128, 18, 64, 128, 64);
  grad.addColorStop(0, "rgba(0,0,0,0.72)");
  grad.addColorStop(0.55, "rgba(0,0,0,0.42)");
  grad.addColorStop(1, "rgba(0,0,0,0)");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 256);
  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  return tex;
}

function createPlateTexture(text = "CP 518 GT"): THREE.CanvasTexture | null {
  if (typeof document === "undefined") return null;
  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = 64;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;

  ctx.fillStyle = "#f1f5f9";
  ctx.fillRect(0, 0, 256, 64);
  ctx.fillStyle = "#1d4ed8";
  ctx.fillRect(0, 0, 32, 64);
  ctx.strokeStyle = "#0f172a";
  ctx.lineWidth = 4;
  ctx.strokeRect(2, 2, 252, 60);

  ctx.fillStyle = "#0f172a";
  ctx.font = "800 32px ui-monospace, SFMono-Regular, monospace";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(text, 144, 34);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

const HyperRaceCar = memo(function HyperRaceCar({
  color,
  getPose,
  playerName,
  isRemote = false,
  isCockpitView = false,
  castShadow = false,
  headlightBeams = true,
}: {
  color: string;
  getPose: () => CarVisualPose | null;
  playerName?: string;
  isRemote?: boolean;
  isCockpitView?: boolean;
  castShadow?: boolean;
  headlightBeams?: boolean;
}) {
  const carGroup = useRef<THREE.Group>(null);
  const frontLeftSteer = useRef<THREE.Group>(null);
  const frontRightSteer = useRef<THREE.Group>(null);
  const frontLeftSpin = useRef<THREE.Group>(null);
  const frontRightSpin = useRef<THREE.Group>(null);
  const rearLeftWheel = useRef<THREE.Group>(null);
  const rearRightWheel = useRef<THREE.Group>(null);
  const interiorWheelRef = useRef<THREE.Group>(null);
  const brakeBarMat = useRef<THREE.MeshBasicMaterial>(null);
  const reverseLightMat = useRef<THREE.MeshBasicMaterial>(null);
  const nitroOuterLeft = useRef<THREE.Mesh>(null);
  const nitroOuterRight = useRef<THREE.Mesh>(null);
  const nitroCoreLeft = useRef<THREE.Mesh>(null);
  const nitroCoreRight = useRef<THREE.Mesh>(null);
  const nitroGlow = useRef<THREE.PointLight>(null);

  const carGeos = useMemo(() => getSharedCarGeos(), []);
  const shadowTex = useMemo(() => createGroundShadowTexture(), []);
  const plateTex = useMemo(() => createPlateTexture("HRZN GT3"), []);
  useEffect(() => {
    return () => {
      shadowTex?.dispose();
      plateTex?.dispose();
    };
  }, [shadowTex, plateTex]);

  const smoothPos = useRef<THREE.Vector3 | null>(null);
  const smoothRot = useRef<number | null>(null);
  const wheelRollAngle = useRef(0);

  useFrame((_, rawDelta) => {
    const pose = getPose();
    if (!carGroup.current || !pose) return;
    const delta = Math.min(0.05, rawDelta);

    if (isRemote) {
      if (!smoothPos.current) {
        smoothPos.current = new THREE.Vector3(pose.x, 0.38, pose.z);
        smoothRot.current = pose.rotation;
      } else {
        const factor = 1 - Math.exp(-delta * 16);
        smoothPos.current.lerp(
          new THREE.Vector3(pose.x, 0.38, pose.z),
          factor
        );
        let angleDelta = pose.rotation - (smoothRot.current ?? pose.rotation);
        while (angleDelta < -Math.PI) angleDelta += Math.PI * 2;
        while (angleDelta > Math.PI) angleDelta -= Math.PI * 2;
        smoothRot.current =
          (smoothRot.current ?? pose.rotation) + angleDelta * factor;
      }
      carGroup.current.position.copy(smoothPos.current);
      carGroup.current.rotation.y = smoothRot.current ?? pose.rotation;
    } else {
      carGroup.current.position.set(pose.x, 0.38, pose.z);
      carGroup.current.rotation.y = pose.rotation;

      // Real suspension body roll (from lateral G!) + acceleration squat / brake nose-dive
      const latG = pose.lateralG ?? (pose.steerAngle * pose.speed) / 28;
      const rollTarget = THREE.MathUtils.clamp(latG * 0.055, -0.1, 0.1);
      const pitchTarget =
        (pose.isBraking ? 0.055 : pose.isBoosting ? -0.052 : Math.abs(pose.speed) > 12 ? -0.012 : 0);
      carGroup.current.rotation.z = THREE.MathUtils.lerp(
        carGroup.current.rotation.z,
        rollTarget,
        Math.min(1, delta * 11)
      );
      carGroup.current.rotation.x = THREE.MathUtils.lerp(
        carGroup.current.rotation.x,
        pitchTarget,
        Math.min(1, delta * 11)
      );
      // Slight downward squat under kerb vibration or boost
      const squatY = 0.37 - (pose.isBoosting ? 0.025 : 0) - Math.abs(latG) * 0.008;
      carGroup.current.position.y = squatY;
    }

    // Pure separated Steering (Y on outer knuckle) & Axle Rolling (X on inner hub) — ZERO gimbal wobble!
    wheelRollAngle.current += (pose.speed * delta) / 0.34;
    if (frontLeftSteer.current) frontLeftSteer.current.rotation.y = -pose.steerAngle;
    if (frontRightSteer.current) frontRightSteer.current.rotation.y = -pose.steerAngle;
    if (frontLeftSpin.current) frontLeftSpin.current.rotation.x = wheelRollAngle.current;
    if (frontRightSpin.current) frontRightSpin.current.rotation.x = wheelRollAngle.current;
    if (rearLeftWheel.current) rearLeftWheel.current.rotation.x = wheelRollAngle.current;
    if (rearRightWheel.current) rearRightWheel.current.rotation.x = wheelRollAngle.current;

    // Interior cockpit steering wheel rotation
    if (interiorWheelRef.current) {
      interiorWheelRef.current.rotation.z = pose.steerAngle * 2.2;
    }

    // Rear full-width glowing LED tail light bar + reverse indicator
    if (brakeBarMat.current) {
      brakeBarMat.current.color.set(pose.isBraking ? "#ff1744" : "#dc2626");
    }
    if (reverseLightMat.current) {
      reverseLightMat.current.color.set(pose.isReversing ? "#ffffff" : "#1e293b");
    }

    // Twin Nitro Afterburner Flames
    if (
      nitroOuterLeft.current &&
      nitroOuterRight.current &&
      nitroCoreLeft.current &&
      nitroCoreRight.current
    ) {
      if (pose.isBoosting) {
        const f = 1.0 + (Math.random() - 0.5) * 0.35;
        nitroOuterLeft.current.scale.set(f, f, f * 2.4);
        nitroOuterRight.current.scale.set(f, f, f * 2.4);
        nitroCoreLeft.current.scale.set(f * 0.68, f * 0.68, f * 2.0);
        nitroCoreRight.current.scale.set(f * 0.68, f * 0.68, f * 2.0);
        nitroOuterLeft.current.visible = true;
        nitroOuterRight.current.visible = true;
        nitroCoreLeft.current.visible = true;
        nitroCoreRight.current.visible = true;
        if (nitroGlow.current) nitroGlow.current.intensity = 3.2;
      } else {
        nitroOuterLeft.current.visible = false;
        nitroOuterRight.current.visible = false;
        nitroCoreLeft.current.visible = false;
        nitroCoreRight.current.visible = false;
        if (nitroGlow.current) nitroGlow.current.intensity = 0;
      }
    }
  });

  return (
    <group ref={carGroup}>
      {isRemote && playerName && (
        <DriverNameSprite name={playerName} color={color} />
      )}

      {/* Grounded Ambient Contact Shadow */}
      <mesh position={[0, -0.32, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[2.75, 4.65]} />
        <meshBasicMaterial
          map={shadowTex}
          transparent
          opacity={0.9}
          depthWrite={false}
        />
      </mesh>

      {/* Sculpted Beveled GT3 Main Fuselage (fast glossy standard material for locked 60 FPS) */}
      <mesh
        geometry={carGeos.bodyGeo}
        castShadow={castShadow}
        receiveShadow={castShadow}
      >
        <meshStandardMaterial
          color={color}
          metalness={0.78}
          roughness={0.18}
        />
      </mesh>

      {/* Center Matte-Carbon Hood Duct & Racing Stripe */}
      <mesh position={[0, 0.275, 0.96]} rotation={[0.145, 0, 0]}>
        <boxGeometry args={[0.38, 0.02, 1.02]} />
        <meshStandardMaterial color="#0b1019" metalness={0.5} roughness={0.35} />
      </mesh>

      {/* Sculpted Widebody Rounded Wheel Arch Fenders (Front + Rear) — fast standard material */}
      <mesh geometry={carGeos.fenderGeo} position={[-0.79, 0.0, 1.02]}>
        <meshStandardMaterial color={color} metalness={0.72} roughness={0.24} />
      </mesh>
      <mesh geometry={carGeos.fenderGeo} position={[0.79, 0.0, 1.02]}>
        <meshStandardMaterial color={color} metalness={0.72} roughness={0.24} />
      </mesh>
      <mesh geometry={carGeos.fenderGeo} position={[-0.81, 0.02, -0.96]} scale={[1.08, 1.08, 1.06]}>
        <meshStandardMaterial color={color} metalness={0.72} roughness={0.24} />
      </mesh>
      <mesh geometry={carGeos.fenderGeo} position={[0.81, 0.02, -0.96]} scale={[1.08, 1.08, 1.06]}>
        <meshStandardMaterial color={color} metalness={0.72} roughness={0.24} />
      </mesh>

      {/* Carbon Aero Side Skirts & Recessed Side Air Intakes */}
      <mesh position={[-0.84, -0.17, 0.02]}>
        <boxGeometry args={[0.2, 0.05, 1.3]} />
        <meshStandardMaterial color="#090d16" roughness={0.38} metalness={0.65} />
      </mesh>
      <mesh position={[0.84, -0.17, 0.02]}>
        <boxGeometry args={[0.2, 0.05, 1.3]} />
        <meshStandardMaterial color="#090d16" roughness={0.38} metalness={0.65} />
      </mesh>
      <mesh position={[-0.84, 0.05, -0.25]}>
        <boxGeometry args={[0.06, 0.24, 0.62]} />
        <meshStandardMaterial color="#05070c" roughness={0.5} />
      </mesh>
      <mesh position={[0.84, 0.05, -0.25]}>
        <boxGeometry args={[0.06, 0.24, 0.62]} />
        <meshStandardMaterial color="#05070c" roughness={0.5} />
      </mesh>

      {/* Sculpted Carbon Front Splitter & Dive Planes */}
      <mesh position={[0, -0.21, 1.66]}>
        <boxGeometry args={[1.88, 0.045, 0.34]} />
        <meshStandardMaterial color="#0a0e17" metalness={0.72} roughness={0.32} />
      </mesh>
      <mesh position={[-0.92, -0.13, 1.56]} rotation={[0.08, 0.2, 0]}>
        <boxGeometry args={[0.04, 0.14, 0.32]} />
        <meshStandardMaterial color={color} metalness={0.8} roughness={0.2} />
      </mesh>
      <mesh position={[0.92, -0.13, 1.56]} rotation={[0.08, -0.2, 0]}>
        <boxGeometry args={[0.04, 0.14, 0.32]} />
        <meshStandardMaterial color={color} metalness={0.8} roughness={0.2} />
      </mesh>

      {/* Rear Carbon Diffuser + 4 Vertical Aero Fins */}
      <mesh position={[0, -0.16, -1.66]}>
        <boxGeometry args={[1.56, 0.14, 0.24]} />
        <meshStandardMaterial color="#05070c" roughness={0.45} metalness={0.5} />
      </mesh>
      {[-0.52, -0.18, 0.18, 0.52].map((fx, i) => (
        <mesh key={i} position={[fx, -0.14, -1.72]}>
          <boxGeometry args={[0.035, 0.18, 0.26]} />
          <meshStandardMaterial color="#111827" metalness={0.7} roughness={0.35} />
        </mesh>
      ))}

      {/* Darkened Rear Engine Bay Louvers */}
      <mesh position={[0, 0.31, -0.96]} rotation={[-0.08, 0, 0]}>
        <boxGeometry args={[0.94, 0.04, 0.78]} />
        <meshStandardMaterial color="#0f172a" metalness={0.85} roughness={0.25} />
      </mesh>

      {/* Sweeping Teardrop Glass Canopy (clearer in Cockpit POV!) */}
      <mesh geometry={carGeos.canopyGeo}>
        <meshStandardMaterial
          color="#0a1624"
          metalness={0.48}
          roughness={0.08}
          transparent
          opacity={isCockpitView ? 0.16 : 0.8}
        />
      </mesh>

      {/* Interior Dashboard Cowl, Cluster & Rotating GT Wheel (visible in Cockpit) */}
      <mesh position={[0, 0.27, 0.34]}>
        <boxGeometry args={[0.96, 0.14, 0.28]} />
        <meshStandardMaterial color="#0f172a" roughness={0.72} />
      </mesh>
      <mesh position={[0, 0.33, 0.2]} rotation={[-0.28, 0, 0]}>
        <planeGeometry args={[0.36, 0.08]} />
        <meshBasicMaterial color="#e2e8f0" />
      </mesh>
      <group ref={interiorWheelRef} position={[0, 0.36, 0.14]}>
        <mesh rotation={[0.2, 0, 0]}>
          <torusGeometry args={[0.125, 0.02, 8, 22]} />
          <meshStandardMaterial color="#1e293b" roughness={0.5} />
        </mesh>
        <mesh position={[0, 0.12, 0]}>
          <boxGeometry args={[0.025, 0.025, 0.025]} />
          <meshBasicMaterial color="#ef4444" />
        </mesh>
        <mesh>
          <boxGeometry args={[0.21, 0.032, 0.02]} />
          <meshStandardMaterial color="#475569" metalness={0.8} />
        </mesh>
      </group>

      {/* Sculpted Carbon Roof Scoop */}
      <mesh position={[0, 0.74, -0.26]}>
        <boxGeometry args={[0.22, 0.07, 0.42]} />
        <meshStandardMaterial color="#0b1019" metalness={0.8} roughness={0.22} />
      </mesh>

      {/* Aerodynamic Wing Mirrors */}
      <mesh position={[-0.78, 0.37, 0.32]} rotation={[0, 0.2, 0]}>
        <boxGeometry args={[0.22, 0.06, 0.1]} />
        <meshStandardMaterial color={color} metalness={0.75} roughness={0.22} />
      </mesh>
      <mesh position={[0.78, 0.37, 0.32]} rotation={[0, -0.2, 0]}>
        <boxGeometry args={[0.22, 0.06, 0.1]} />
        <meshStandardMaterial color={color} metalness={0.75} roughness={0.22} />
      </mesh>

      {/* Swan-Neck Airfoil Carbon GT Rear Wing */}
      <group position={[0, 0.66, -1.48]}>
        <mesh position={[-0.42, -0.2, 0.04]} rotation={[-0.22, 0, 0]}>
          <boxGeometry args={[0.045, 0.44, 0.14]} />
          <meshStandardMaterial color="#0f172a" metalness={0.85} roughness={0.28} />
        </mesh>
        <mesh position={[0.42, -0.2, 0.04]} rotation={[-0.22, 0, 0]}>
          <boxGeometry args={[0.045, 0.44, 0.14]} />
          <meshStandardMaterial color="#0f172a" metalness={0.85} roughness={0.28} />
        </mesh>
        <mesh geometry={carGeos.wingGeo} rotation={[0.08, 0, 0]}>
          <meshStandardMaterial color="#0a0e17" metalness={0.82} roughness={0.22} />
        </mesh>
        <mesh position={[-0.96, 0.0, 0]}>
          <boxGeometry args={[0.032, 0.24, 0.46]} />
          <meshStandardMaterial color={color} metalness={0.75} roughness={0.22} />
        </mesh>
        <mesh position={[0.96, 0.0, 0]}>
          <boxGeometry args={[0.032, 0.24, 0.46]} />
          <meshStandardMaterial color={color} metalness={0.75} roughness={0.22} />
        </mesh>
      </group>

      {/* Sharp Dual-Blade LED DRL Headlights */}
      <mesh position={[-0.64, 0.14, 1.54]} rotation={[0, 0.15, -0.1]}>
        <boxGeometry args={[0.34, 0.055, 0.08]} />
        <meshBasicMaterial color="#e0f2fe" />
      </mesh>
      <mesh position={[0.64, 0.14, 1.54]} rotation={[0, -0.15, 0.1]}>
        <boxGeometry args={[0.34, 0.055, 0.08]} />
        <meshBasicMaterial color="#e0f2fe" />
      </mesh>
      {headlightBeams && (
        <>
          <mesh position={[-0.6, -0.28, 6.8]} rotation={[-Math.PI / 2, 0, 0]}>
            <planeGeometry args={[2.1, 10.6]} />
            <meshBasicMaterial
              color="#bae6fd"
              transparent
              opacity={0.14}
              blending={THREE.AdditiveBlending}
              depthWrite={false}
            />
          </mesh>
          <mesh position={[0.6, -0.28, 6.8]} rotation={[-Math.PI / 2, 0, 0]}>
            <planeGeometry args={[2.1, 10.6]} />
            <meshBasicMaterial
              color="#bae6fd"
              transparent
              opacity={0.14}
              blending={THREE.AdditiveBlending}
              depthWrite={false}
            />
          </mesh>
        </>
      )}

      {/* Full-Width Glowing Red LED Tail-Light Bar + European License Plate */}
      <mesh position={[0, 0.14, -1.61]}>
        <boxGeometry args={[1.52, 0.055, 0.05]} />
        <meshBasicMaterial ref={brakeBarMat} color="#dc2626" />
      </mesh>
      <mesh position={[0, 0.14, -1.638]} rotation={[0, Math.PI, 0]}>
        <planeGeometry args={[1.44, 0.024]} />
        <meshBasicMaterial color="#fca5a5" transparent opacity={0.92} />
      </mesh>
      {plateTex && (
        <mesh position={[0, -0.02, -1.618]} rotation={[0, Math.PI, 0]}>
          <planeGeometry args={[0.56, 0.14]} />
          <meshStandardMaterial map={plateTex} roughness={0.45} />
        </mesh>
      )}
      <mesh position={[0, 0.04, -1.61]}>
        <boxGeometry args={[0.24, 0.032, 0.04]} />
        <meshBasicMaterial ref={reverseLightMat} color="#1e293b" />
      </mesh>

      {/* Twin Titanium Exhausts + Afterburner Flames */}
      <pointLight
        ref={nitroGlow}
        position={[0, 0, -2.1]}
        color="#38bdf8"
        distance={14}
        intensity={0}
      />
      {[-0.26, 0.26].map((ex, i) => (
        <group key={i} position={[ex, -0.08, -1.63]}>
          <mesh rotation={[Math.PI / 2, 0, 0]}>
            <cylinderGeometry args={[0.075, 0.075, 0.18, 12]} />
            <meshStandardMaterial color="#64748b" metalness={0.95} roughness={0.15} />
          </mesh>
          <mesh
            ref={i === 0 ? nitroOuterLeft : nitroOuterRight}
            position={[0, 0, -0.35]}
            rotation={[-Math.PI / 2, 0, 0]}
            visible={false}
          >
            <coneGeometry args={[0.13, 0.68, 12]} />
            <meshBasicMaterial color="#0ea5e9" transparent opacity={0.85} />
          </mesh>
          <mesh
            ref={i === 0 ? nitroCoreLeft : nitroCoreRight}
            position={[0, 0, -0.24]}
            rotation={[-Math.PI / 2, 0, 0]}
            visible={false}
          >
            <coneGeometry args={[0.075, 0.48, 10]} />
            <meshBasicMaterial color="#ffffff" />
          </mesh>
        </group>
      ))}

      {/* 4 Multi-Spoke Wheels (Nested Steer Knuckle -> Spin Hub so front wheels NEVER wobble!) */}
      <group ref={frontLeftSteer} position={[-0.88, -0.09, 1.02]}>
        <group ref={frontLeftSpin}>
          <AlloyWheel radius={0.34} width={0.28} side={-1} />
        </group>
      </group>
      <group ref={frontRightSteer} position={[0.88, -0.09, 1.02]}>
        <group ref={frontRightSpin}>
          <AlloyWheel radius={0.34} width={0.28} side={1} />
        </group>
      </group>
      <group ref={rearLeftWheel} position={[-0.91, -0.08, -0.96]}>
        <AlloyWheel radius={0.37} width={0.32} side={-1} />
      </group>
      <group ref={rearRightWheel} position={[0.91, -0.08, -0.96]}>
        <AlloyWheel radius={0.37} width={0.32} side={1} />
      </group>
    </group>
  );
});

/* =========================================================================
   CINEMATIC 4-MODE CAMERA RIG (CHASE, COCKPIT, HOOD, TOP)
   ========================================================================= */

function CyberCameraRig({
  getTarget,
  mode,
}: {
  getTarget: () => {
    x: number;
    z: number;
    vx: number;
    vz: number;
    rotation: number;
    speed: number;
    steerAngle: number;
    lateralG: number;
    driftSlipAngle: number;
    isBoosting: boolean;
    isDrifting: boolean;
    isOnKerb: boolean;
  };
  mode: CameraMode;
}) {
  const { camera } = useThree();
  const currentPos = useRef(
    new THREE.Vector3(START_GRID_POS.x - 8, 3.2, START_GRID_POS.z)
  );
  const currentLookAt = useRef(
    new THREE.Vector3(START_GRID_POS.x + 14, 1.0, START_GRID_POS.z)
  );
  const smoothCamAngle = useRef<number | null>(null);

  useFrame((_, rawDelta) => {
    const delta = Math.min(0.05, rawDelta);
    const target = getTarget();
    const speed = Math.hypot(target.vx, target.vz);
    const speedRatio = Math.min(1.25, speed / TRACK_CONFIG.maxSpeedForward);

    const sinR = Math.sin(target.rotation);
    const cosR = Math.cos(target.rotation);

    const desiredPos = new THREE.Vector3();
    const desiredLook = new THREE.Vector3(target.x, 0.9, target.z);

    if (mode === "chase") {
      // Velocity-aware Chase Camera: lags behind heading during real drifts so you SEE the rear kicking out!
      const travelAngle =
        speed > 6 ? Math.atan2(target.vx, target.vz) : target.rotation;
      let diff = travelAngle - target.rotation;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      const blendAngle = target.rotation + diff * (target.isDrifting ? 0.58 : 0.32);

      if (smoothCamAngle.current === null) {
        smoothCamAngle.current = blendAngle;
      } else {
        let angErr = blendAngle - smoothCamAngle.current;
        while (angErr > Math.PI) angErr -= Math.PI * 2;
        while (angErr < -Math.PI) angErr += Math.PI * 2;
        smoothCamAngle.current += angErr * (1 - Math.exp(-delta * 6.5));
      }

      const sinC = Math.sin(smoothCamAngle.current);
      const cosC = Math.cos(smoothCamAngle.current);
      const dist = 6.2 + speedRatio * 1.55 + (target.isBoosting ? 0.85 : 0);
      const height = 2.24 - speedRatio * 0.14;
      // Subtle lateral offset from real lateral G force during hard cornering
      const gShift = THREE.MathUtils.clamp(target.lateralG * 0.42, -0.75, 0.75);
      desiredPos.set(
        target.x - sinC * dist - cosC * gShift,
        height,
        target.z - cosC * dist + sinC * gShift
      );
      desiredLook.set(
        target.x + sinR * 12 + target.vx * 0.12,
        0.95,
        target.z + cosR * 12 + target.vz * 0.12
      );
    } else if (mode === "cockpit") {
      // True Driver Interior POV looking over rotating steering wheel & sculpted hood
      desiredPos.set(target.x - sinR * 0.14, 0.9, target.z - cosR * 0.14);
      desiredLook.set(target.x + sinR * 18, 0.74, target.z + cosR * 18);
    } else if (mode === "bumper") {
      desiredPos.set(target.x + sinR * 0.85, 0.86, target.z + cosR * 0.85);
      desiredLook.set(target.x + sinR * 20, 0.78, target.z + cosR * 20);
    } else {
      desiredPos.set(target.x, 58, target.z - 0.1);
      desiredLook.set(target.x, 0, target.z);
    }

    if (mode === "cockpit" || mode === "bumper") {
      currentPos.current.copy(desiredPos);
      currentLookAt.current.copy(desiredLook);
    } else {
      const lerpRate = 1 - Math.exp(-delta * 11.5);
      currentPos.current.lerp(desiredPos, lerpRate);
      currentLookAt.current.lerp(desiredLook, lerpRate);
    }

    camera.position.copy(currentPos.current);
    camera.lookAt(currentLookAt.current);

    const persCam = camera as THREE.PerspectiveCamera;
    if (persCam.fov !== undefined) {
      const baseFov = mode === "cockpit" ? 72 : 60;
      const targetFov = target.isBoosting
        ? baseFov + 10
        : target.isDrifting
          ? baseFov + 4 + speedRatio * 5
          : baseFov + speedRatio * 6;
      const nextFov = THREE.MathUtils.lerp(
        persCam.fov,
        targetFov,
        Math.min(1, delta * 8)
      );
      if (Math.abs(nextFov - persCam.fov) > 0.05) {
        persCam.fov = nextFov;
        persCam.updateProjectionMatrix();
      }
    }

    if (
      target.isBoosting ||
      target.isOnKerb ||
      (speedRatio > 0.88 && mode === "chase")
    ) {
      const shakeAmt = target.isBoosting ? 0.04 : target.isOnKerb ? 0.038 : 0.012;
      camera.position.x += (Math.random() - 0.5) * shakeAmt;
      camera.position.y += (Math.random() - 0.5) * shakeAmt;
    }
  });

  return null;
}

function PhysicsTick({ onStep }: { onStep: (delta: number) => void }) {
  useFrame((_, delta) => onStep(delta));
  return null;
}

/* =========================================================================
   MAIN EXPORTED COMPONENT: RACE GAME
   ========================================================================= */

export function RaceGame({
  player,
  room,
  onExit,
  onFinish,
}: {
  player: Player;
  room: RaceRoom;
  onExit: () => void;
  onFinish: (totalTime: number, bestLap: number) => void;
}) {
  const validPlayers = useMemo(() => getValidPlayers(room), [room]);
  const mySlotIndex = Math.max(
    0,
    validPlayers.findIndex((p) => p.id === player.id)
  );
  const localPlayer = room.players[player.id] ?? validPlayers[0];
  const initialSpawn = useMemo(
    () => getStartingGridPos(room.code === "SOLO" ? 0 : mySlotIndex),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [room.code]
  );

  const initialNearest = useMemo(
    () => findNearestSplinePoint(initialSpawn.x, initialSpawn.z).index,
    [initialSpawn.x, initialSpawn.z]
  );

  const isMultiplayer = room.code !== "SOLO";
  // Never spawn bots by default in Multiplayer rooms — host can opt-in explicitly!
  const withAI = isMultiplayer
    ? Boolean(room.settings?.withAI)
    : (room.settings?.withAI ?? true);

  const physicsRef = useRef<CarPhysicsState>({
    x: initialSpawn.x,
    z: initialSpawn.z,
    vx: 0,
    vz: 0,
    yawRate: 0,
    lateralGrip: TRACK_CONFIG.gripNormal,
    lateralG: 0,
    rotation: initialSpawn.rotation,
    speed: 0,
    steerAngle: 0,
    isDrifting: false,
    isBoosting: false,
    isBoostCooldown: false,
    isBraking: false,
    isReversing: false,
    isOnKerb: false,
    driftSlipAngle: 0,
    driftScore: 0,
    nitroPercent: 100,
    currentGear: "N",
    kmh: 0,
    checkpoint: 0,
    lap: 1,
    progress: -6,
    isWrongWay: false,
    nearestSampleIdx: initialNearest,
  });

  const fxStateRef = useRef<TelemetryFxSource>({
    x: initialSpawn.x,
    z: initialSpawn.z,
    rotation: initialSpawn.rotation,
    speed: 0,
    isDrifting: false,
    isBraking: false,
    isBoosting: false,
    barrierHitAt: 0,
  });

  const inputsRef = useRef<DriveInputs>({
    gas: false,
    brake: false,
    left: false,
    right: false,
    steerValue: undefined,
    drift: false,
    nitro: false,
  });

  const [controlsMode, setControlsMode] = useState<"keyboard" | "touch">(
    "keyboard"
  );
  const [mobileControlType, setMobileControlType] =
    useState<MobileControlType>(() => {
      if (typeof window !== "undefined") {
        const saved = localStorage.getItem("race_mobile_steer");
        if (saved === "pad" || saved === "wheel" || saved === "tilt")
          return saved;
      }
      return "pad";
    });
  const [cameraMode, setCameraMode] = useState<CameraMode>("chase");
  const [graphicsQuality, setGraphicsQuality] = useState<GraphicsQuality>(
    () => getInitialGraphicsQuality()
  );
  const graphicsPreset = GRAPHICS_PRESETS[graphicsQuality];
  const [isMuted, setIsMuted] = useState(raceAudio.isMuted);
  // Default autoDrive OFF so GAS/Accelerator, Brake, Drift & Nitro pedals are ALL clearly visible on mobile!
  const [autoDrive, setAutoDrive] = useState(false);
  const [isLandscape, setIsLandscape] = useState(false);
  const [showRotatePrompt, setShowRotatePrompt] = useState(false);
  const [isPortraitMobile, setIsPortraitMobile] = useState(false);
  const [mounted, setMounted] = useState(false);

  const [activeKeys, setActiveKeys] = useState({
    gas: false,
    brake: false,
    left: false,
    right: false,
    drift: false,
    nitro: false,
  });

  const [netMetrics, setNetMetrics] = useState<NetMetrics>({
    pingMs: room.code === "SOLO" ? 0 : null,
    transport: room.code === "SOLO" ? "solo" : "cloud",
    p2pConnectedCount: 0,
    totalRemoteCount: 0,
  });

  const [hudState, setHudState] = useState({
    speedKmh: 0,
    gear: "N",
    nitroPercent: 100,
    isBoosting: false,
    isBoostCooldown: false,
    driftScore: 0,
    lap: 1,
    activeGate: 1,
    totalTimeMs: 0,
    bestLapMs: null as number | null,
    bannerText: null as string | null,
    rank: 1,
    isWrongWay: false,
  });

  const bannerTimerRef = useRef<number | null>(null);
  const showBanner = useCallback((msg: string) => {
    setHudState((prev) => ({ ...prev, bannerText: msg }));
    if (bannerTimerRef.current) window.clearTimeout(bannerTimerRef.current);
    bannerTimerRef.current = window.setTimeout(() => {
      setHudState((prev) => ({ ...prev, bannerText: null }));
    }, 2400);
  }, []);

  const aiBotsRef = useRef<AIRival[]>(createAIRivals());
  const [aiBotsHUD, setAiBotsHUD] = useState<AIRival[]>(aiBotsRef.current);
  const prevRankRef = useRef<number>(1);

  const startTimeRef = useRef<number>(Date.now());
  const lapStartRef = useRef<number>(Date.now());
  const bestLapRef = useRef<number>(Infinity);
  const finishedRef = useRef(false);
  const lastHudUpdateRef = useRef(0);
  const lastBoostPadSoundRef = useRef(0);

  const netRef = useRef<RaceNetSession | null>(null);

  useEffect(() => {
    setMounted(true);
    raceAudio.startSession();
    showBanner("LIGHTS OUT — GO!");
    raceAudio.playCountdownBeep(true);

    return () => {
      if (bannerTimerRef.current) window.clearTimeout(bannerTimerRef.current);
      raceAudio.endSession();
    };
  }, [showBanner]);

  useEffect(() => {
    const net = new RaceNetSession(room.code, player.id, (m) => {
      setNetMetrics(m);
    });
    netRef.current = net;
    return () => {
      net.dispose();
      netRef.current = null;
    };
  }, [room.code, player.id]);

  useEffect(() => {
    netRef.current?.syncRoom(room);
  }, [room]);

  useEffect(() => {
    const isMobile =
      /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(
        navigator.userAgent
      ) ||
      "ontouchstart" in window ||
      navigator.maxTouchPoints > 0;
    if (isMobile) {
      setControlsMode("touch");
      const checkOrient = () => {
        const portrait = window.innerHeight > window.innerWidth;
        setIsPortraitMobile(portrait);
      };
      checkOrient();
      // Show pre-race Landscape Auto-Rotate & Permission prompt immediately if opening in portrait
      if (window.innerHeight > window.innerWidth) {
        setShowRotatePrompt(true);
      }
      window.addEventListener("resize", checkOrient);
      window.addEventListener("orientationchange", checkOrient);
      return () => {
        window.removeEventListener("resize", checkOrient);
        window.removeEventListener("orientationchange", checkOrient);
      };
    }
    return undefined;
  }, []);

  const handleEnableLandscapeAndStart = useCallback(async () => {
    setShowRotatePrompt(false);
    setIsLandscape(true);
    startTimeRef.current = Date.now();
    lapStartRef.current = Date.now();
    raceAudio.resume();
    try {
      await document.documentElement.requestFullscreen?.();
      if (window.screen?.orientation && "lock" in window.screen.orientation) {
        await (
          window.screen.orientation as unknown as {
            lock: (o: string) => Promise<void>;
          }
        )
          .lock("landscape")
          .catch(() => {});
      }
    } catch {
      // iOS Safari may not support orientation.lock; CSS fullscreen landscape still engages
    }
    // Optional iOS gyroscope permission request right inside the user gesture
    if (
      mobileControlType === "tilt" &&
      typeof DeviceOrientationEvent !== "undefined" &&
      typeof (
        DeviceOrientationEvent as unknown as {
          requestPermission?: () => Promise<string>;
        }
      ).requestPermission === "function"
    ) {
      try {
        const res = await (
          DeviceOrientationEvent as unknown as {
            requestPermission: () => Promise<string>;
          }
        ).requestPermission();
        if (res !== "granted") {
          setMobileControlType("pad");
          localStorage.setItem("race_mobile_steer", "pad");
        }
      } catch {
        // ignore if unsupported
      }
    }
  }, [mobileControlType]);

  const handleCycleMobileControl = useCallback(async () => {
    const nextOrder: MobileControlType[] = ["pad", "wheel", "tilt"];
    const next =
      nextOrder[(nextOrder.indexOf(mobileControlType) + 1) % nextOrder.length]!;

    if (
      next === "tilt" &&
      typeof DeviceOrientationEvent !== "undefined" &&
      typeof (
        DeviceOrientationEvent as unknown as {
          requestPermission?: () => Promise<string>;
        }
      ).requestPermission === "function"
    ) {
      try {
        const res = await (
          DeviceOrientationEvent as unknown as {
            requestPermission: () => Promise<string>;
          }
        ).requestPermission();
        if (res !== "granted") {
          toast.error("Gyroscope permission denied — switched to Touch Pad.");
          setMobileControlType("pad");
          localStorage.setItem("race_mobile_steer", "pad");
          return;
        }
      } catch {
        toast.info("Tilt sensor unavailable on this device.");
      }
    }

    inputsRef.current.steerValue = undefined;
    inputsRef.current.left = false;
    inputsRef.current.right = false;
    setMobileControlType(next);
    localStorage.setItem("race_mobile_steer", next);
    toast.success(`Steering mode: ${next.toUpperCase()}`);
  }, [mobileControlType]);

  useEffect(() => {
    if (controlsMode !== "touch" || mobileControlType !== "tilt") return;

    const onOrientation = (e: DeviceOrientationEvent) => {
      const angle =
        window.screen?.orientation?.angle ??
        (window.orientation as number) ??
        0;
      const isLand = Math.abs(angle) === 90;
      const rawTilt = isLand ? (e.beta ?? 0) : (e.gamma ?? 0);
      const signed = angle === -90 || angle === 270 ? -rawTilt : rawTilt;

      if (Math.abs(signed) < 4) {
        inputsRef.current.steerValue = 0;
      } else {
        inputsRef.current.steerValue = Math.max(-1, Math.min(1, signed / 28));
      }
    };

    window.addEventListener("deviceorientation", onOrientation);
    return () => {
      window.removeEventListener("deviceorientation", onOrientation);
      inputsRef.current.steerValue = undefined;
    };
  }, [controlsMode, mobileControlType]);

  const handleToggleRotateScreen = useCallback(async () => {
    if (!isLandscape) {
      setIsLandscape(true);
      try {
        await document.documentElement.requestFullscreen?.();
        if (window.screen?.orientation && "lock" in window.screen.orientation) {
          await (
            window.screen.orientation as unknown as {
              lock: (o: string) => Promise<void>;
            }
          )
            .lock("landscape")
            .catch(() => {});
        }
      } catch {}
    } else {
      setIsLandscape(false);
      try {
        if (document.fullscreenElement) {
          await document.exitFullscreen?.();
        }
        window.screen?.orientation?.unlock?.();
      } catch {}
    }
  }, [isLandscape]);

  const handleCycleGraphics = useCallback(() => {
    setGraphicsQuality((prev) => {
      const next = nextGraphicsQuality(prev);
      try {
        localStorage.setItem("race-graphics-quality", next);
      } catch {
        // ignore storage restrictions
      }
      showBanner(`GRAPHICS: ${GRAPHICS_PRESETS[next].label.toUpperCase()}`);
      return next;
    });
  }, [showBanner]);

  const handleCycleCamera = useCallback(() => {
    setCameraMode((prev) => {
      const next: CameraMode =
        prev === "chase"
          ? "cockpit"
          : prev === "cockpit"
            ? "bumper"
            : prev === "bumper"
              ? "top"
              : "chase";
      showBanner(`CAMERA: ${next.toUpperCase()}`);
      return next;
    });
  }, [showBanner]);

  const handleResetCar = useCallback(() => {
    const cur = physicsRef.current;
    const sp = CIRCUIT_SAMPLES[cur.nearestSampleIdx] ?? CIRCUIT_SAMPLES[0]!;
    physicsRef.current = {
      ...cur,
      x: sp.x,
      z: sp.z,
      vx: 0,
      vz: 0,
      yawRate: 0,
      lateralGrip: TRACK_CONFIG.gripNormal,
      lateralG: 0,
      rotation: sp.headingAngle,
      speed: 0,
      steerAngle: 0,
      driftSlipAngle: 0,
      isDrifting: false,
      isBoosting: false,
      isBraking: false,
      isReversing: false,
    };
    raceAudio.playBarrierImpact();
    showBanner("CAR RESET ON TRACK");
  }, [showBanner]);

  useEffect(() => {
    const syncActiveKeys = () => {
      const r = inputsRef.current;
      setActiveKeys({
        gas: r.gas,
        brake: r.brake,
        left: r.left,
        right: r.right,
        drift: r.drift,
        nitro: r.nitro,
      });
    };

    const onKeyDown = (e: KeyboardEvent) => {
      raceAudio.resume();
      const k = e.key.toLowerCase();

      if (
        ["arrowup", "arrowdown", "arrowleft", "arrowright", " "].includes(k)
      ) {
        e.preventDefault();
      }

      if (k === "arrowup" || k === "w") inputsRef.current.gas = true;
      if (k === "arrowdown" || k === "s") inputsRef.current.brake = true;
      if (k === "arrowleft" || k === "a") inputsRef.current.left = true;
      if (k === "arrowright" || k === "d") inputsRef.current.right = true;
      if (k === " " || k === "space" || k === "spacebar")
        inputsRef.current.drift = true;
      if (k === "shift") inputsRef.current.nitro = true;
      if (k === "r") handleResetCar();
      if (k === "c") handleCycleCamera();
      if (k === "m") setIsMuted(raceAudio.toggleMute());

      syncActiveKeys();
    };

    const onKeyUp = (e: KeyboardEvent) => {
      const k = e.key.toLowerCase();
      if (k === "arrowup" || k === "w") inputsRef.current.gas = false;
      if (k === "arrowdown" || k === "s") inputsRef.current.brake = false;
      if (k === "arrowleft" || k === "a") inputsRef.current.left = false;
      if (k === "arrowright" || k === "d") inputsRef.current.right = false;
      if (k === " " || k === "space" || k === "spacebar")
        inputsRef.current.drift = false;
      if (k === "shift") inputsRef.current.nitro = false;

      syncActiveKeys();
    };

    const onBlur = () => {
      inputsRef.current = {
        gas: false,
        brake: false,
        left: false,
        right: false,
        steerValue: undefined,
        drift: false,
        nitro: false,
      };
      syncActiveKeys();
      raceAudio.stopCarLoops();
    };

    window.addEventListener("keydown", onKeyDown, { passive: false });
    window.addEventListener("keyup", onKeyUp);
    window.addEventListener("blur", onBlur);

    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
      window.removeEventListener("blur", onBlur);
    };
  }, [handleResetCar, handleCycleCamera]);

  const onPhysicsStep = useCallback(
    (delta: number) => {
      if (finishedRef.current) return;
      if (showRotatePrompt && isPortraitMobile) return;

      const current = physicsRef.current;
      const rawInputs = inputsRef.current;
      const inputs: DriveInputs = { ...rawInputs };

      if (autoDrive && controlsMode === "touch" && !rawInputs.brake) {
        inputs.gas = true;
      }

      const { next, gateCrossed, lapIncremented, barrierHit } = stepCarPhysics(
        current,
        inputs,
        delta
      );

      // Speed Boost Pads
      const nowPerf = performance.now();
      for (const pad of BOOST_PADS) {
        if (Math.hypot(next.x - pad.x, next.z - pad.z) < 7.5) {
          next.speed = Math.min(
            next.speed + delta * 36,
            TRACK_CONFIG.maxSpeedForward * TRACK_CONFIG.nitroBoostMultiplier
          );
          next.nitroPercent = Math.min(100, next.nitroPercent + delta * 35);
          next.isBoosting = true;
          if (nowPerf - lastBoostPadSoundRef.current > 450) {
            lastBoostPadSoundRef.current = nowPerf;
            raceAudio.playSpeedPadWhoosh();
            showBanner("⚡ TURBO PAD BOOST!");
          }
          break;
        }
      }

      physicsRef.current = next;
      fxStateRef.current = {
        x: next.x,
        z: next.z,
        rotation: next.rotation,
        speed: next.speed,
        isDrifting: next.isDrifting,
        isBraking: next.isBraking,
        isBoosting: next.isBoosting,
        barrierHitAt: barrierHit ? nowPerf : fxStateRef.current.barrierHitAt,
      };

      if (barrierHit) {
        raceAudio.playBarrierImpact();
      } else if (next.isOnKerb) {
        raceAudio.playKerbRumble(next.speed);
      }

      const now = Date.now();

      if (gateCrossed) {
        raceAudio.playCheckpointBeep(next.checkpoint === 0);

        if (lapIncremented) {
          const lapTime = now - lapStartRef.current;
          lapStartRef.current = now;

          if (next.lap > 1) {
            const isBest = lapTime < bestLapRef.current;
            bestLapRef.current = Math.min(bestLapRef.current, lapTime);
            setHudState((prev) => ({
              ...prev,
              bestLapMs: bestLapRef.current,
            }));
            showBanner(
              `LAP ${next.lap - 1}: ${(lapTime / 1000).toFixed(2)}s ${
                isBest ? "⚡ NEW BEST" : ""
              }`
            );
          }
        }
      }

      const totalTime = now - startTimeRef.current;
      const maxLaps = room.settings?.laps ?? 3;
      if (next.lap > maxLaps && !finishedRef.current) {
        finishedRef.current = true;
        raceAudio.playFinishFanfareAndStop();
        netRef.current?.publishLocalPose(
          {
            x: next.x,
            z: next.z,
            rotation: next.rotation,
            speed: next.speed,
            steerAngle: next.steerAngle,
            lap: next.lap,
            checkpoint: next.checkpoint,
            progress: next.progress,
            isBoosting: next.isBoosting,
            isDrifting: next.isDrifting,
            isBraking: next.isBraking,
          },
          true
        );
        onFinish(
          totalTime,
          bestLapRef.current === Infinity ? totalTime : bestLapRef.current
        );
        return;
      }

      if (withAI) {
        aiBotsRef.current = updateAIRivals(
          aiBotsRef.current,
          delta,
          next.x,
          next.z
        );
      }

      raceAudio.updateCarSound(
        next.speed,
        TRACK_CONFIG.maxSpeedForward,
        inputs.gas,
        next.isBoosting
      );
      raceAudio.updateDrift(next.isDrifting, next.speed);
      raceAudio.updateNitro(next.isBoosting);

      netRef.current?.publishLocalPose(
        {
          x: next.x,
          z: next.z,
          rotation: next.rotation,
          speed: next.speed,
          steerAngle: next.steerAngle,
          lap: next.lap,
          checkpoint: next.checkpoint,
          progress: next.progress,
          isBoosting: next.isBoosting,
          isDrifting: next.isDrifting,
          isBraking: next.isBraking,
        },
        gateCrossed
      );

      if (now - lastHudUpdateRef.current > 100) {
        lastHudUpdateRef.current = now;

        const remotePoses = Array.from(
          netRef.current?.getAllRemotePoses().values() ?? []
        );
        const allProgress = [
          { isMe: true, progress: next.progress },
          ...(withAI
            ? aiBotsRef.current.map((b) => ({
                isMe: false,
                progress: b.progress,
              }))
            : []),
          ...remotePoses.map((rp) => ({
            isMe: false,
            progress: rp.progress,
          })),
        ].sort((a, b) => b.progress - a.progress);

        const rank = Math.max(1, allProgress.findIndex((r) => r.isMe) + 1);

        if (rank < prevRankRef.current && totalTime > 4000) {
          raceAudio.playOvertakeChime();
          showBanner(`⚡ OVERTAKE → P${rank}!`);
        }
        prevRankRef.current = rank;

        setHudState((prev) => ({
          ...prev,
          speedKmh: next.kmh,
          gear: next.currentGear,
          nitroPercent: next.nitroPercent,
          isBoosting: next.isBoosting,
          isBoostCooldown: next.isBoostCooldown,
          driftScore: next.driftScore,
          lap: next.lap,
          activeGate: (next.checkpoint + 1) % TOTAL_GATES,
          totalTimeMs: totalTime,
          rank,
          isWrongWay: next.isWrongWay,
        }));

        if (withAI) {
          setAiBotsHUD([...aiBotsRef.current]);
        }
      }
    },
    [
      autoDrive,
      controlsMode,
      withAI,
      showRotatePrompt,
      isPortraitMobile,
      onFinish,
      room.settings?.laps,
      showBanner,
    ]
  );

  const getLocalCarPose = useCallback((): CarVisualPose => {
    const s = physicsRef.current;
    return {
      x: s.x,
      z: s.z,
      vx: s.vx ?? 0,
      vz: s.vz ?? 0,
      rotation: s.rotation,
      speed: s.speed,
      steerAngle: s.steerAngle,
      lateralG: s.lateralG ?? 0,
      driftSlipAngle: s.driftSlipAngle,
      isDrifting: s.isDrifting,
      isBoosting: s.isBoosting,
      isBraking: s.isBraking,
      isReversing: s.isReversing,
    };
  }, []);

  const getCameraTarget = useCallback(() => {
    const s = physicsRef.current;
    return {
      x: s.x,
      z: s.z,
      vx: s.vx ?? Math.sin(s.rotation) * s.speed,
      vz: s.vz ?? Math.cos(s.rotation) * s.speed,
      rotation: s.rotation,
      speed: s.speed,
      steerAngle: s.steerAngle,
      lateralG: s.lateralG ?? 0,
      driftSlipAngle: s.driftSlipAngle,
      isBoosting: s.isBoosting,
      isDrifting: s.isDrifting,
      isOnKerb: s.isOnKerb,
    };
  }, []);

  const getPlayerFx = useCallback(() => fxStateRef.current, []);

  const getRemotePoseCallback = useCallback(
    (rp: RacePlayer) => (): CarVisualPose => {
      const netPose = netRef.current?.getRemotePose(rp.id);
      if (!netPose) {
        return {
          x: rp.x,
          z: rp.z,
          rotation: rp.rotation,
          speed: rp.speed,
          steerAngle: rp.steerAngle ?? 0,
          isDrifting: Boolean(rp.isDrifting),
          isBoosting: Boolean(rp.isBoosting),
          isBraking: Boolean(rp.isBraking),
          isReversing: rp.speed < -0.5,
        };
      }
      const leadSec = Math.min(
        0.16,
        Math.max(0, (performance.now() - netPose.receivedAt) / 1000)
      );
      return {
        x: netPose.x + Math.sin(netPose.rotation) * netPose.speed * leadSec,
        z: netPose.z + Math.cos(netPose.rotation) * netPose.speed * leadSec,
        rotation: netPose.rotation,
        speed: netPose.speed,
        steerAngle: netPose.steerAngle,
        isDrifting: netPose.isDrifting,
        isBoosting: netPose.isBoosting,
        isBraking: netPose.isBraking,
        isReversing: netPose.speed < -0.5,
      };
    },
    []
  );

  const getBotPoseCallback = useCallback(
    (idx: number) => (): CarVisualPose | null => {
      const b = aiBotsRef.current[idx];
      if (!b) return null;
      return {
        x: b.x,
        z: b.z,
        rotation: b.rotation,
        speed: b.speed,
        steerAngle: b.steerAngle,
        isDrifting: false,
        isBoosting: b.isBoosting,
        isBraking: b.isBraking,
        isReversing: false,
      };
    },
    []
  );

  const remotePlayersList = useMemo(
    () => validPlayers.filter((p) => p.id !== player.id),
    [validPlayers, player.id]
  );

  // Cached per-racer pose getters so memo(HyperRaceCar) never re-renders on HUD ticks!
  const remotePoseGetters = useMemo(() => {
    const map = new Map<string, () => CarVisualPose>();
    for (const rp of remotePlayersList) {
      map.set(rp.id, getRemotePoseCallback(rp));
    }
    return map;
  }, [remotePlayersList, getRemotePoseCallback]);

  const botPoseGetters = useMemo(
    () => aiBotsRef.current.map((_, idx) => getBotPoseCallback(idx)),
    [getBotPoseCallback]
  );

  const handleExit = useCallback(() => {
    raceAudio.endSession();
    if (document.fullscreenElement) {
      document.exitFullscreen?.().catch(() => {});
    }
    window.screen?.orientation?.unlock?.();
    onExit();
  }, [onExit]);

  const gameViewport = (
    <div
      className={
        isLandscape
          ? "fixed inset-0 z-[9990] h-[100dvh] w-screen bg-[#0c1a30] select-none touch-none overflow-hidden"
          : "relative w-full overflow-hidden rounded-[1.75rem] sm:rounded-[2.2rem] border border-cyan-500/30 bg-[#0c1a30] shadow-[0_0_60px_rgba(6,182,212,0.22)] select-none touch-none"
      }
      onClick={() => raceAudio.resume()}
    >
      {/* 3D WebGL Canvas */}
      <div
        className={
          isLandscape
            ? "h-[100dvh] w-screen"
            : "h-[68vh] min-h-[460px] sm:h-[76vh] sm:min-h-[540px] w-full"
        }
      >
        <Canvas
          key={`race-canvas-${graphicsPreset.shadows ? "sh" : "nosh"}-${graphicsPreset.shadowMapSize}`}
          shadows={graphicsPreset.shadows}
          camera={{
            position: [initialSpawn.x - 8, 3.2, initialSpawn.z],
            fov: 60,
            near: 0.3,
            far: 1050,
          }}
          gl={{
            powerPreference: "high-performance",
            antialias: graphicsQuality !== "perf",
            toneMapping: THREE.ACESFilmicToneMapping,
            toneMappingExposure: graphicsPreset.exposure,
          }}
          dpr={graphicsPreset.dpr}
        >
          <ExposureSync exposure={graphicsPreset.exposure} />
          <RaceEnvironment quality={graphicsQuality} />
          <color attach="background" args={["#a8b7c2"]} />
          <fog attach="fog" args={["#b8c5cd", 195, 790]} />
          <hemisphereLight args={["#e4edf2", "#263d34", 1.15]} />
          <directionalLight
            position={[180, 145, -230]}
            intensity={2.6}
            color="#fff3dc"
            castShadow={graphicsPreset.shadows}
            shadow-mapSize={[graphicsPreset.shadowMapSize, graphicsPreset.shadowMapSize]}
            shadow-camera-left={-360}
            shadow-camera-right={360}
            shadow-camera-top={360}
            shadow-camera-bottom={-360}
            shadow-camera-near={40}
            shadow-camera-far={900}
            shadow-bias={-0.0004}
          />
          <directionalLight position={[-140, 95, 160]} intensity={0.85} color="#cbdce8" />

          <PhysicsTick onStep={onPhysicsStep} />
          <Track3D activeGate={hudState.activeGate} quality={graphicsQuality} />
          <RaceParticlesFX getPlayerFx={getPlayerFx} />

          {/* Local Player Hypercar */}
          <HyperRaceCar
            color={localPlayer?.car.color ?? "#38bdf8"}
            getPose={getLocalCarPose}
            isCockpitView={cameraMode === "cockpit"}
            castShadow={graphicsPreset.shadows}
            headlightBeams={graphicsPreset.headlightBeams}
          />

          {/* Remote Multiplayer Human Racers */}
          {remotePlayersList.map((rp) => (
            <HyperRaceCar
              key={rp.id}
              color={rp.car.color}
              isRemote
              getPose={remotePoseGetters.get(rp.id) ?? getLocalCarPose}
              playerName={rp.name}
              castShadow={graphicsPreset.shadows}
              headlightBeams={graphicsPreset.headlightBeams}
            />
          ))}

          {/* Autonomous AI Rivals */}
          {withAI &&
            aiBotsRef.current.map((bot, idx) => (
              <HyperRaceCar
                key={bot.id}
                color={bot.color}
                isRemote
                getPose={botPoseGetters[idx] ?? getLocalCarPose}
                playerName={bot.name}
                castShadow={graphicsPreset.shadows}
                headlightBeams={graphicsPreset.headlightBeams}
              />
            ))}

          <CyberCameraRig getTarget={getCameraTarget} mode={cameraMode} />
        </Canvas>
      </div>

      {/* Pro Responsive Heads-Up Display */}
      <RaceHUD
        speedKmh={hudState.speedKmh}
        gear={hudState.gear}
        nitroPercent={hudState.nitroPercent}
        isBoosting={hudState.isBoosting}
        isBoostCooldown={hudState.isBoostCooldown}
        lap={hudState.lap}
        maxLaps={room.settings?.laps ?? 3}
        totalTimeMs={hudState.totalTimeMs}
        bestLapMs={hudState.bestLapMs}
        bannerText={hudState.bannerText}
        rank={hudState.rank}
        totalRacers={
          1 + remotePlayersList.length + (withAI ? aiBotsRef.current.length : 0)
        }
        isWrongWay={hudState.isWrongWay}
        cameraMode={cameraMode}
        graphicsQuality={graphicsQuality}
        isMuted={isMuted}
        controlsMode={controlsMode}
        mobileControlType={mobileControlType}
        autoDrive={autoDrive}
        isLandscape={isLandscape}
        driftScore={hudState.driftScore}
        pingMs={netMetrics.pingMs}
        transport={netMetrics.transport}
        isMultiplayer={isMultiplayer}
        activeKeys={activeKeys}
        playerPos={{
          x: physicsRef.current.x,
          z: physicsRef.current.z,
          rotation: physicsRef.current.rotation,
        }}
        remoteRacers={remotePlayersList.map((rp) => {
          const live = netRef.current?.getRemotePose(rp.id);
          return {
            id: rp.id,
            color: rp.car.color,
            x: live?.x ?? rp.x,
            z: live?.z ?? rp.z,
          };
        })}
        aiBots={withAI ? aiBotsHUD : []}
        onExitRace={handleExit}
        onToggleCamera={handleCycleCamera}
        onCycleGraphics={handleCycleGraphics}
        onToggleMute={() => setIsMuted(raceAudio.toggleMute())}
        onResetCar={handleResetCar}
        onToggleControlsMode={() =>
          setControlsMode((m) => (m === "keyboard" ? "touch" : "keyboard"))
        }
        onToggleAutoDrive={() => setAutoDrive((prev) => !prev)}
        onCycleMobileControl={handleCycleMobileControl}
        onToggleRotateScreen={handleToggleRotateScreen}
        onAnalogSteer={(val) => {
          inputsRef.current.steerValue = val;
        }}
        onTouchGasChange={(v) => {
          inputsRef.current.gas = v;
        }}
        onTouchBrakeChange={(v) => {
          inputsRef.current.brake = v;
        }}
        onTouchLeftChange={(v) => {
          inputsRef.current.left = v;
        }}
        onTouchRightChange={(v) => {
          inputsRef.current.right = v;
        }}
        onTouchDriftChange={(v) => {
          inputsRef.current.drift = v;
        }}
        onTouchNitroChange={(v) => {
          inputsRef.current.nitro = v;
        }}
      />

      {/* Pre-Race Mobile Landscape Auto-Rotate & Permission Prompt */}
      {showRotatePrompt && isPortraitMobile && (
        <div className="absolute inset-0 z-50 flex items-center justify-center bg-slate-950/88 p-5 backdrop-blur-md">
          <div className="w-full max-w-xs rounded-2xl border border-white/15 bg-[#0f1623] p-6 text-center shadow-2xl">
            <div className="mx-auto flex size-12 items-center justify-center rounded-xl border border-white/15 bg-white/5 text-white">
              <svg
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.8"
                strokeLinecap="round"
                strokeLinejoin="round"
                className="size-6"
              >
                <rect x="4" y="6" width="16" height="10" rx="2" />
                <path d="M9 20h6" />
                <path d="m16 2 3 3-3 3" />
              </svg>
            </div>
            <h3 className="mt-4 font-display text-lg font-bold text-white">
              Rotate for Best Drive
            </h3>
            <p className="mt-1.5 text-xs leading-relaxed text-slate-300">
              Switch to landscape fullscreen for wider track view and ergonomic
              steering, gas, brake & drift controls.
            </p>
            <div className="mt-5 grid gap-2">
              <button
                type="button"
                onClick={() => void handleEnableLandscapeAndStart()}
                className="w-full rounded-xl bg-white px-4 py-3 font-mono text-xs font-bold uppercase tracking-wider text-slate-950 transition active:scale-95"
              >
                Rotate & Play Fullscreen
              </button>
              <button
                type="button"
                onClick={() => {
                  startTimeRef.current = Date.now();
                  lapStartRef.current = Date.now();
                  setShowRotatePrompt(false);
                }}
                className="w-full rounded-xl border border-white/15 bg-white/5 px-4 py-2.5 font-mono text-[0.68rem] font-semibold uppercase tracking-wider text-slate-300 transition active:scale-95"
              >
                Continue in Portrait
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );

  if (isLandscape && mounted) {
    return createPortal(gameViewport, document.body);
  }

  return gameViewport;
}
