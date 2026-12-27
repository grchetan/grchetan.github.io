/**
 * Horizon Grand Prix — Realistic 1,920m International Circuit World
 * Features:
 * - Procedural Twilight-Daylight Gradient Sky Dome + Crisp Horizon Glow (never dark void!)
 * - High-Resolution Procedural Asphalt & Turf Grass CanvasTextures
 * - 26m Wide Ribbon Tarmac + Gravel Runoffs + Continuous White Track Borders
 * - Continuous Full-Circuit FIA Armco Safety Barriers + Neon Corner Guide Rails (InstancedMesh)
 * - Automatic Curvature-Detected Red & White Rumble Kerbs (InstancedMesh)
 * - 150m / 100m / 50m Braking Distance Markers at Major Corners
 * - Main Pit Complex, Race Control Tower, Spectator Grandstands & Stadium Floodlights
 * - 180+ Automatically Track-Cleared Pine Trees & Horizon Skyline
 * - Static World Memoized to eliminate re-renders; only active Checkpoint Arch updates
 */

import { memo, useEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import {
  BOOST_PADS,
  CIRCUIT_SAMPLES,
  SAMPLE_COUNT,
  TRACK_CONFIG,
  TRACK_GATES,
  type TrackGate,
} from "./race-physics";
import { GRAPHICS_PRESETS, type GraphicsQuality } from "./race-graphics";

/* ── Procedural Canvas Textures ──────────────────────────────────────── */

function createAsphaltPBR(size: 512 | 1024, anisotropy: number): {
  map: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
} | null {
  if (typeof document === "undefined") return null;

  const albedoCanvas = document.createElement("canvas");
  albedoCanvas.width = size;
  albedoCanvas.height = size;
  const aCtx = albedoCanvas.getContext("2d");

  const roughCanvas = document.createElement("canvas");
  roughCanvas.width = size;
  roughCanvas.height = size;
  const rCtx = roughCanvas.getContext("2d");

  const bumpCanvas = document.createElement("canvas");
  bumpCanvas.width = size;
  bumpCanvas.height = size;
  const bCtx = bumpCanvas.getContext("2d");

  if (!aCtx || !rCtx || !bCtx) return null;

  const s = size / 512;

  // 1. Albedo base — rich weathered racing tarmac
  aCtx.fillStyle = "#262d3a";
  aCtx.fillRect(0, 0, size, size);

  const groove = aCtx.createLinearGradient(0, 0, size, 0);
  groove.addColorStop(0, "rgba(12, 16, 24, 0.22)");
  groove.addColorStop(0.28, "rgba(9, 13, 20, 0.42)");
  groove.addColorStop(0.5, "rgba(38, 46, 60, 0.14)");
  groove.addColorStop(0.72, "rgba(9, 13, 20, 0.42)");
  groove.addColorStop(1, "rgba(12, 16, 24, 0.22)");
  aCtx.fillStyle = groove;
  aCtx.fillRect(0, 0, size, size);

  // 2. Roughness base — darker = smoother specular reflection along tire grooves
  rCtx.fillStyle = "#c8c8c8"; // ~0.78 roughness outer asphalt
  rCtx.fillRect(0, 0, size, size);
  const rGroove = rCtx.createLinearGradient(0, 0, size, 0);
  rGroove.addColorStop(0, "rgba(180,180,180,0.4)");
  rGroove.addColorStop(0.28, "rgba(70,70,70,0.72)"); // glossy rubberized lane!
  rGroove.addColorStop(0.5, "rgba(195,195,195,0.35)");
  rGroove.addColorStop(0.72, "rgba(70,70,70,0.72)");
  rGroove.addColorStop(1, "rgba(180,180,180,0.4)");
  rCtx.fillStyle = rGroove;
  rCtx.fillRect(0, 0, size, size);

  // 3. Bump base
  bCtx.fillStyle = "#808080";
  bCtx.fillRect(0, 0, size, size);

  // Fine mineral asphalt aggregate grain across all 3 PBR maps
  const grains = Math.round(7000 * s * s * 0.65);
  for (let i = 0; i < grains; i++) {
    const x = Math.random() * size;
    const y = Math.random() * size;
    const sz = Math.random() > 0.72 ? 2.2 * s : 1.3 * s;
    const bright = Math.random() > 0.5;
    aCtx.fillStyle = bright
      ? `rgba(255,255,255,${0.02 + Math.random() * 0.048})`
      : `rgba(0,0,0,${0.06 + Math.random() * 0.09})`;
    aCtx.fillRect(x, y, sz, sz);

    const rv = bright ? 215 : 115;
    rCtx.fillStyle = `rgba(${rv},${rv},${rv},0.18)`;
    rCtx.fillRect(x, y, sz, sz);

    const bv = bright ? 210 : 50;
    bCtx.fillStyle = `rgba(${bv},${bv},${bv},0.35)`;
    bCtx.fillRect(x, y, sz, sz);
  }

  // Subtle longitudinal tire streak polish marks
  for (let i = 0; i < 40; i++) {
    const laneCenter = i % 2 === 0 ? size * 0.28 : size * 0.72;
    const x = laneCenter + (Math.random() - 0.5) * size * 0.22;
    aCtx.fillStyle = "rgba(8,10,16,0.08)";
    aCtx.fillRect(x, 0, (2 + Math.random() * 3) * s, size);
    rCtx.fillStyle = "rgba(55,55,55,0.22)";
    rCtx.fillRect(x, 0, (2 + Math.random() * 3) * s, size);
  }

  // Realistic organic wet-asphalt rainwater puddles (mirror-smooth roughness ~0.08!)
  for (let i = 0; i < 18; i++) {
    const px = Math.random() * size;
    const py = Math.random() * size;
    const rx = (28 + Math.random() * 54) * s;
    const ry = (42 + Math.random() * 88) * s;

    // Slight darkening inside wet patch on albedo
    aCtx.save();
    aCtx.translate(px, py);
    aCtx.scale(rx, ry);
    const ag = aCtx.createRadialGradient(0, 0, 0.15, 0, 0, 1);
    ag.addColorStop(0, "rgba(6, 9, 14, 0.34)");
    ag.addColorStop(0.68, "rgba(6, 9, 14, 0.22)");
    ag.addColorStop(1, "rgba(6, 9, 14, 0)");
    aCtx.fillStyle = ag;
    aCtx.beginPath();
    aCtx.arc(0, 0, 1, 0, Math.PI * 2);
    aCtx.fill();
    aCtx.restore();

    // Very dark roughness value = crisp sky & sunbreak specular reflection in puddle!
    rCtx.save();
    rCtx.translate(px, py);
    rCtx.scale(rx, ry);
    const rg = rCtx.createRadialGradient(0, 0, 0.2, 0, 0, 1);
    rg.addColorStop(0, "rgba(18, 18, 18, 0.92)");
    rg.addColorStop(0.7, "rgba(28, 28, 28, 0.78)");
    rg.addColorStop(1, "rgba(28, 28, 28, 0)");
    rCtx.fillStyle = rg;
    rCtx.beginPath();
    rCtx.arc(0, 0, 1, 0, Math.PI * 2);
    rCtx.fill();
    rCtx.restore();

    // Smooth flat bump inside water puddle
    bCtx.save();
    bCtx.translate(px, py);
    bCtx.scale(rx, ry);
    const bg = bCtx.createRadialGradient(0, 0, 0.2, 0, 0, 1);
    bg.addColorStop(0, "rgba(128, 128, 128, 0.85)");
    bg.addColorStop(1, "rgba(128, 128, 128, 0)");
    bCtx.fillStyle = bg;
    bCtx.beginPath();
    bCtx.arc(0, 0, 1, 0, Math.PI * 2);
    bCtx.fill();
    bCtx.restore();
  }

  const configure = (canvas: HTMLCanvasElement, isColor: boolean) => {
    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(1, 55);
    tex.anisotropy = anisotropy;
    if (isColor) tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  };

  return {
    map: configure(albedoCanvas, true),
    roughnessMap: configure(roughCanvas, false),
    bumpMap: configure(bumpCanvas, false),
  };
}

function createCityWindowTexture(): THREE.CanvasTexture | null {
  if (typeof document === "undefined") return null;
  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = 512;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;

  ctx.fillStyle = "#040710";
  ctx.fillRect(0, 0, 256, 512);

  for (let y = 16; y < 496; y += 14) {
    for (let x = 12; x < 244; x += 18) {
      if (Math.random() < 0.42) {
        const tint = Math.random();
        ctx.fillStyle =
          tint < 0.55
            ? `rgba(253,224,71,${0.35 + Math.random() * 0.5})`
            : tint < 0.85
              ? `rgba(125,211,252,${0.35 + Math.random() * 0.5})`
              : `rgba(244,114,182,${0.35 + Math.random() * 0.45})`;
        ctx.fillRect(x, y, 10, 6);
      }
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createTurfTexture(): THREE.CanvasTexture | null {
  if (typeof document === "undefined") return null;
  const canvas = document.createElement("canvas");
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;

  // Circuit emerald turf base with realistic mowed lawn stripes
  ctx.fillStyle = "#173726";
  ctx.fillRect(0, 0, 512, 512);

  ctx.fillStyle = "#1c432e";
  for (let i = 0; i < 8; i += 2) {
    ctx.fillRect(i * 64, 0, 64, 512);
  }

  for (let i = 0; i < 5000; i++) {
    const x = Math.random() * 512;
    const y = Math.random() * 512;
    ctx.fillStyle =
      Math.random() > 0.5
        ? "rgba(74, 222, 128, 0.04)"
        : "rgba(5, 20, 12, 0.09)";
    ctx.fillRect(x, y, 2, 2);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(55, 55);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createDistanceBoardTexture(meters: string): THREE.CanvasTexture | null {
  if (typeof document === "undefined") return null;
  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = 128;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;

  ctx.fillStyle = "#f8fafc";
  ctx.fillRect(0, 0, 256, 128);
  ctx.strokeStyle = "#dc2626";
  ctx.lineWidth = 10;
  ctx.strokeRect(8, 8, 240, 112);

  ctx.fillStyle = "#0f172a";
  ctx.font = "900 72px ui-monospace, SFMono-Regular, monospace";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(meters, 128, 66);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createBillboardTexture(
  title: string,
  accent: string
): THREE.CanvasTexture | null {
  if (typeof document === "undefined") return null;
  const canvas = document.createElement("canvas");
  canvas.width = 512;
  canvas.height = 128;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;

  ctx.fillStyle = "#090f1d";
  ctx.fillRect(0, 0, 512, 128);
  ctx.strokeStyle = accent;
  ctx.lineWidth = 6;
  ctx.strokeRect(5, 5, 502, 118);

  ctx.fillStyle = accent;
  ctx.font = "900 42px system-ui, -apple-system, sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(title, 256, 66);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/* ── Atmospheric Golden-Hour Twilight Sky Dome with Animated FBM Clouds ─ */

function HorizonSkyDome({ cloudsEnabled }: { cloudsEnabled: boolean }) {
  const matRef = useRef<THREE.ShaderMaterial | null>(null);

  const skyMat = useMemo(() => {
    const mat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: {
        uTime: { value: 0 },
        uClouds: { value: cloudsEnabled ? 1.0 : 0.0 },
        topColor: { value: new THREE.Color("#52687e") },
        midColor: { value: new THREE.Color("#8ea2b3") },
        duskColor: { value: new THREE.Color("#c9d0d6") },
        horizonColor: { value: new THREE.Color("#ece4d4") },
        sunGlowColor: { value: new THREE.Color("#fde6bd") },
        sunDir: { value: new THREE.Vector3(0.46, 0.21, -0.86).normalize() },
      },
      vertexShader: `
        varying vec3 vWorldPos;
        void main() {
          vec4 worldPos = modelMatrix * vec4(position, 1.0);
          vWorldPos = normalize(worldPos.xyz);
          gl_Position = projectionMatrix * viewMatrix * worldPos;
        }
      `,
      fragmentShader: `
        uniform float uTime;
        uniform float uClouds;
        uniform vec3 topColor;
        uniform vec3 midColor;
        uniform vec3 duskColor;
        uniform vec3 horizonColor;
        uniform vec3 sunGlowColor;
        uniform vec3 sunDir;
        varying vec3 vWorldPos;

        float hash(vec2 p) {
          return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
        }

        float noise(vec2 p) {
          vec2 i = floor(p);
          vec2 f = fract(p);
          f = f * f * (3.0 - 2.0 * f);
          float a = hash(i);
          float b = hash(i + vec2(1.0, 0.0));
          float c = hash(i + vec2(0.0, 1.0));
          float d = hash(i + vec2(1.0, 1.0));
          return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
        }

        float fbm(vec2 p) {
          float v = 0.0;
          float amp = 0.5;
          for (int i = 0; i < 4; i++) {
            v += amp * noise(p);
            p *= 2.04;
            amp *= 0.5;
          }
          return v;
        }

        void main() {
          float h = clamp(vWorldPos.y, 0.0, 1.0);
          vec3 col = mix(horizonColor, duskColor, smoothstep(0.0, 0.14, h));
          col = mix(col, midColor, smoothstep(0.09, 0.34, h));
          col = mix(col, topColor, smoothstep(0.28, 0.8, h));

          float sunDot = max(dot(vWorldPos, sunDir), 0.0);
          col += sunGlowColor * pow(sunDot, 7.0) * 0.34;
          col += vec3(1.0, 0.82, 0.55) * pow(sunDot, 42.0) * 0.45;
          col += vec3(1.0, 0.96, 0.88) * pow(sunDot, 320.0) * 1.15;

          if (uClouds > 0.5 && h > 0.03) {
            vec2 cloudUv = vWorldPos.xz / (h + 0.28) * 1.65 + vec2(uTime * 0.008, uTime * 0.003);
            float c = fbm(cloudUv);
            float density = smoothstep(0.42, 0.8, c) * smoothstep(0.03, 0.16, h) * (1.0 - smoothstep(0.68, 0.98, h));
            vec3 cloudDark = vec3(0.42, 0.47, 0.54);
            vec3 cloudLit = mix(vec3(0.84, 0.86, 0.88), vec3(1.0, 0.96, 0.86), pow(sunDot, 2.5));
            vec3 cloudCol = mix(cloudDark, cloudLit, smoothstep(0.44, 0.84, c) * 0.55 + pow(sunDot, 2.2) * 0.48);
            col = mix(col, cloudCol, density * 0.68);
          }

          gl_FragColor = vec4(col, 1.0);
        }
      `,
    });
    return mat;
  }, [cloudsEnabled]);

  matRef.current = skyMat;

  useFrame((_, rawDelta) => {
    if (cloudsEnabled && matRef.current?.uniforms["uTime"]) {
      matRef.current.uniforms["uTime"].value += Math.min(0.05, rawDelta);
    }
  });

  useEffect(() => () => skyMat.dispose(), [skyMat]);

  return (
    <mesh material={skyMat}>
      <sphereGeometry args={[950, 40, 24]} />
    </mesh>
  );
}

/* ── Jagged Snow-Capped Alpine Mountain Ring (STRADA Passo Sera Vibe) ── */

function AlpineMountainRing() {
  const geo = useMemo(() => {
    const segs = 128;
    const rings = 8;
    const positions: number[] = [];
    const colors: number[] = [];
    const indices: number[] = [];

    const colPine = new THREE.Color("#263b33");
    const colCliff = new THREE.Color("#3a424d");
    const colSnow = new THREE.Color("#edf2f7");
    const tmp = new THREE.Color();

    for (let r = 0; r <= rings; r++) {
      const rt = r / rings;
      const baseRadius = 460 + rt * 320;
      for (let s = 0; s <= segs; s++) {
        const ang = (s / segs) * Math.PI * 2;
        const ridge =
          Math.sin(ang * 7.0 + 0.4) * 0.5 +
          Math.sin(ang * 13.0 - 1.1) * 0.3 +
          Math.sin(ang * 23.0 + 2.3) * 0.2;
        const jag = Math.abs(Math.sin(ang * 19.0 + rt * 3.1));
        const envelope = Math.sin(rt * Math.PI) ** 0.8;
        const height = Math.max(
          -6,
          envelope * (125 + ridge * 95 + jag * 78) - (1 - rt) * 18
        );
        const radius = baseRadius + Math.sin(ang * 9.0 + rt * 4.0) * 28;

        positions.push(Math.cos(ang) * radius, height, Math.sin(ang) * radius);

        const snowMix = THREE.MathUtils.smoothstep(height, 78, 138);
        const cliffMix = THREE.MathUtils.smoothstep(height, 14, 62);
        tmp.copy(colPine).lerp(colCliff, cliffMix).lerp(colSnow, snowMix);
        colors.push(tmp.r, tmp.g, tmp.b);
      }
    }

    const row = segs + 1;
    for (let r = 0; r < rings; r++) {
      for (let s = 0; s < segs; s++) {
        const a = r * row + s;
        const b = a + 1;
        const c = a + row;
        const d = c + 1;
        indices.push(a, c, b, b, c, d);
      }
    }

    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
    g.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
    g.setIndex(indices);
    g.computeVertexNormals();
    return g;
  }, []);

  useEffect(() => () => geo.dispose(), [geo]);

  return (
    <mesh geometry={geo}>
      <meshStandardMaterial
        vertexColors
        roughness={0.88}
        metalness={0.04}
        flatShading
      />
    </mesh>
  );
}

/* ── Emerald-Teal Alpine Lake (Lago di Sera) + Distant White Sailboats ── */

function LagoDiSera({ envMapIntensity }: { envMapIntensity: number }) {
  const sailboats = useMemo(
    () => [
      { x: -395, z: -260, s: 1.1, rot: 0.4 },
      { x: -425, z: -180, s: 0.9, rot: -0.2 },
      { x: -360, z: -310, s: 0.85, rot: 1.1 },
      { x: -455, z: -115, s: 1.0, rot: 0.7 },
    ],
    []
  );

  return (
    <group>
      {/* Calm Reflective Emerald-Teal Water Plane flanking left mountain valley */}
      <mesh position={[-540, -0.32, -80]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[520, 1200]} />
        <meshPhysicalMaterial
          color="#1e6466"
          roughness={0.1}
          metalness={0.15}
          clearcoat={1}
          clearcoatRoughness={0.08}
          envMapIntensity={envMapIntensity * 1.1}
        />
      </mesh>
      {/* Tiny crisp white alpine sailboats dotting the lake */}
      {sailboats.map((b, i) => (
        <group key={i} position={[b.x, 0.2, b.z]} rotation={[0, b.rot, 0]} scale={b.s}>
          <mesh position={[0, 0, 0]}>
            <boxGeometry args={[2.2, 0.7, 5.2]} />
            <meshStandardMaterial color="#f8fafc" roughness={0.4} />
          </mesh>
          <mesh position={[0, 3.6, 0]}>
            <coneGeometry args={[2.1, 6.8, 3]} />
            <meshStandardMaterial color="#f1f5f9" roughness={0.65} side={THREE.DoubleSide} />
          </mesh>
        </group>
      ))}
    </group>
  );
}

/* ── Ribbon Buffer Geometry Builder ─────────────────────────────────── */

function buildTrackRibbon(
  leftOffset: number,
  rightOffset: number,
  y: number,
  uvRepeatY = 1
): THREE.BufferGeometry {
  const N = SAMPLE_COUNT;
  const vertices: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let i = 0; i <= N; i++) {
    const sp = CIRCUIT_SAMPLES[i % N]!;
    vertices.push(
      sp.x + sp.normalX * leftOffset,
      y,
      sp.z + sp.normalZ * leftOffset
    );
    vertices.push(
      sp.x + sp.normalX * rightOffset,
      y,
      sp.z + sp.normalZ * rightOffset
    );
    const v = (i / N) * uvRepeatY;
    uvs.push(0, v, 1, v);
  }

  for (let i = 0; i < N; i++) {
    const i2 = i * 2;
    indices.push(i2, i2 + 1, i2 + 2);
    indices.push(i2 + 1, i2 + 3, i2 + 2);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(vertices, 3));
  geo.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/* ── Track Architecture Components ───────────────────────────────────── */

function CyberGateArch({
  gate,
  isTarget,
  width,
}: {
  gate: TrackGate;
  isTarget: boolean;
  width: number;
}) {
  const gateW = width * 2;
  const gateH = 7.0;
  const pillarColor = isTarget ? "#10b981" : "#334155";
  const glowColor = isTarget ? "#34d399" : "#38bdf8";

  // Gate 0 is covered by the main Start/Finish Gantry
  if (gate.index === 0) return null;

  return (
    <group position={[gate.x, 0, gate.z]} rotation={[0, gate.forwardAngle, 0]}>
      <mesh position={[-width - 1.2, gateH / 2, 0]}>
        <boxGeometry args={[0.8, gateH, 0.8]} />
        <meshStandardMaterial color="#0f172a" metalness={0.8} roughness={0.3} />
      </mesh>
      <mesh position={[-width - 1.2, gateH / 2, 0]}>
        <boxGeometry args={[0.9, gateH * 0.9, 0.25]} />
        <meshBasicMaterial color={pillarColor} />
      </mesh>

      <mesh position={[width + 1.2, gateH / 2, 0]}>
        <boxGeometry args={[0.8, gateH, 0.8]} />
        <meshStandardMaterial color="#0f172a" metalness={0.8} roughness={0.3} />
      </mesh>
      <mesh position={[width + 1.2, gateH / 2, 0]}>
        <boxGeometry args={[0.9, gateH * 0.9, 0.25]} />
        <meshBasicMaterial color={pillarColor} />
      </mesh>

      <mesh position={[0, gateH + 0.35, 0]}>
        <boxGeometry args={[gateW + 3.2, 0.7, 0.8]} />
        <meshStandardMaterial color="#090d16" metalness={0.85} roughness={0.25} />
      </mesh>
      <mesh position={[0, gateH + 0.35, 0]}>
        <boxGeometry args={[gateW + 2.2, 0.28, 0.92]} />
        <meshBasicMaterial color={glowColor} />
      </mesh>

      {isTarget && (
        <mesh position={[0, gateH / 2, 0]}>
          <planeGeometry args={[gateW, gateH - 0.3]} />
          <meshBasicMaterial
            color="#34d399"
            transparent
            opacity={0.22}
            side={THREE.DoubleSide}
            depthWrite={false}
          />
        </mesh>
      )}
    </group>
  );
}

function BrakingBoard({
  position,
  rotation,
  meters,
}: {
  position: [number, number, number];
  rotation: [number, number, number];
  meters: string;
}) {
  const tex = useMemo(() => createDistanceBoardTexture(meters), [meters]);
  useEffect(() => () => tex?.dispose(), [tex]);

  return (
    <group position={position} rotation={rotation}>
      <mesh position={[-0.7, 1.3, 0]}>
        <cylinderGeometry args={[0.08, 0.08, 2.6, 6]} />
        <meshStandardMaterial color="#64748b" />
      </mesh>
      <mesh position={[0.7, 1.3, 0]}>
        <cylinderGeometry args={[0.08, 0.08, 2.6, 6]} />
        <meshStandardMaterial color="#64748b" />
      </mesh>
      <mesh position={[0, 2.4, 0]}>
        <boxGeometry args={[2.3, 1.25, 0.14]} />
        <meshBasicMaterial map={tex} color={tex ? "#ffffff" : "#f8fafc"} />
      </mesh>
    </group>
  );
}

function SponsorBillboard({
  position,
  rotation,
  title,
  accent,
}: {
  position: [number, number, number];
  rotation: [number, number, number];
  title: string;
  accent: string;
}) {
  const tex = useMemo(
    () => createBillboardTexture(title, accent),
    [title, accent]
  );
  useEffect(() => () => tex?.dispose(), [tex]);

  return (
    <group position={position} rotation={rotation}>
      <mesh position={[-5.5, 3.2, 0]}>
        <cylinderGeometry args={[0.25, 0.32, 6.4, 8]} />
        <meshStandardMaterial color="#334155" metalness={0.8} />
      </mesh>
      <mesh position={[5.5, 3.2, 0]}>
        <cylinderGeometry args={[0.25, 0.32, 6.4, 8]} />
        <meshStandardMaterial color="#334155" metalness={0.8} />
      </mesh>
      <mesh position={[0, 6.6, 0]}>
        <boxGeometry args={[14, 3.5, 0.5]} />
        <meshStandardMaterial color="#0f172a" metalness={0.85} />
      </mesh>
      <mesh position={[0, 6.6, 0.28]}>
        <planeGeometry args={[13.4, 3.1]} />
        <meshBasicMaterial map={tex} side={THREE.DoubleSide} />
      </mesh>
    </group>
  );
}

function StadiumGrandstand({
  position,
  rotation,
}: {
  position: [number, number, number];
  rotation: [number, number, number];
}) {
  return (
    <group position={position} rotation={rotation}>
      <mesh position={[0, 5.2, -6]}>
        <boxGeometry args={[92, 10.4, 16]} />
        <meshStandardMaterial color="#1e293b" roughness={0.75} />
      </mesh>
      {[0, 2.0, 4.0, 6.0, 8.0].map((ty, idx) => (
        <mesh key={idx} position={[0, ty + 1.5, -idx * 2.3]}>
          <boxGeometry args={[88, 0.65, 2.0]} />
          <meshStandardMaterial color={idx % 2 === 0 ? "#0284c7" : "#0369a1"} />
        </mesh>
      ))}
      <mesh position={[0, 12.2, -5]}>
        <boxGeometry args={[96, 0.75, 18]} />
        <meshStandardMaterial color="#0f172a" metalness={0.85} />
      </mesh>
      <mesh position={[0, 12.2, 4.2]}>
        <boxGeometry args={[96, 0.28, 0.35]} />
        <meshBasicMaterial color="#38bdf8" />
      </mesh>
    </group>
  );
}

function RaceControlTower({
  position,
}: {
  position: [number, number, number];
}) {
  return (
    <group position={position}>
      <mesh position={[0, 12, 0]}>
        <cylinderGeometry args={[3.2, 4.2, 24, 12]} />
        <meshStandardMaterial color="#1e293b" metalness={0.7} roughness={0.35} />
      </mesh>
      <mesh position={[0, 25.5, 0]}>
        <cylinderGeometry args={[7.2, 5.4, 4.2, 16]} />
        <meshStandardMaterial color="#0f172a" metalness={0.9} roughness={0.15} />
      </mesh>
      <mesh position={[0, 25.6, 0]}>
        <cylinderGeometry args={[7.35, 7.35, 1.8, 16]} />
        <meshBasicMaterial color="#38bdf8" transparent opacity={0.45} />
      </mesh>
      <mesh position={[0, 28.4, 0]}>
        <cylinderGeometry args={[0.25, 0.4, 4, 8]} />
        <meshStandardMaterial color="#94a3b8" />
      </mesh>
      <mesh position={[0, 30.6, 0]}>
        <sphereGeometry args={[0.45, 8, 8]} />
        <meshBasicMaterial color="#ef4444" />
      </mesh>
    </group>
  );
}

function SpeedBoostPad({
  x,
  z,
  angle,
}: {
  x: number;
  z: number;
  angle: number;
}) {
  return (
    <group
      position={[x, 0.06, z]}
      rotation={[-Math.PI / 2, 0, -angle + Math.PI / 2]}
    >
      <mesh>
        <planeGeometry args={[14, 6.2]} />
        <meshBasicMaterial color="#0284c7" transparent opacity={0.36} />
      </mesh>
      {[-3.2, 0, 3.2].map((offset, i) => (
        <group key={i} position={[offset, 0, 0.02]}>
          <mesh rotation={[0, 0, -Math.PI / 4]} position={[-0.35, 0.72, 0]}>
            <boxGeometry args={[1.6, 0.38, 0.02]} />
            <meshBasicMaterial color="#38bdf8" />
          </mesh>
          <mesh rotation={[0, 0, Math.PI / 4]} position={[-0.35, -0.72, 0]}>
            <boxGeometry args={[1.6, 0.38, 0.02]} />
            <meshBasicMaterial color="#38bdf8" />
          </mesh>
        </group>
      ))}
    </group>
  );
}

function TurnChevronSign({
  x,
  z,
  angle,
}: {
  x: number;
  z: number;
  angle: number;
}) {
  return (
    <group position={[x, 3.6, z]} rotation={[0, angle, 0]}>
      <mesh>
        <planeGeometry args={[9.5, 2.6]} />
        <meshBasicMaterial color="#090f1d" side={THREE.DoubleSide} />
      </mesh>
      <mesh position={[0, 0, 0.02]}>
        <planeGeometry args={[9.8, 2.9]} />
        <meshBasicMaterial color="#f59e0b" wireframe side={THREE.DoubleSide} />
      </mesh>
      {[-3.2, -1.1, 1.1, 3.2].map((cx, i) => (
        <group key={i} position={[cx, 0, 0.06]}>
          <mesh rotation={[0, 0, -Math.PI / 4]} position={[-0.32, 0.42, 0]}>
            <boxGeometry args={[1.1, 0.3, 0.06]} />
            <meshBasicMaterial color="#fbbf24" />
          </mesh>
          <mesh rotation={[0, 0, Math.PI / 4]} position={[-0.32, -0.42, 0]}>
            <boxGeometry args={[1.1, 0.3, 0.06]} />
            <meshBasicMaterial color="#fbbf24" />
          </mesh>
        </group>
      ))}
    </group>
  );
}

/* ── Memoized Static Circuit World (Zero Per-Frame Re-renders!) ───────── */

const StaticCircuitWorld = memo(function StaticCircuitWorld({
  quality,
}: {
  quality: GraphicsQuality;
}) {
  const preset = GRAPHICS_PRESETS[quality];
  const W = TRACK_CONFIG.halfWidth; // 13

  const asphaltPbr = useMemo(
    () => createAsphaltPBR(preset.asphaltSize, preset.anisotropy),
    [preset.asphaltSize, preset.anisotropy]
  );
  const turfTex = useMemo(() => {
    const tex = createTurfTexture();
    if (tex) tex.anisotropy = preset.anisotropy;
    return tex;
  }, [preset.anisotropy]);
  const cityWindowTex = useMemo(
    () => (preset.cityGlow ? createCityWindowTexture() : null),
    [preset.cityGlow]
  );

  useEffect(() => {
    return () => {
      asphaltPbr?.map.dispose();
      asphaltPbr?.roughnessMap.dispose();
      asphaltPbr?.bumpMap.dispose();
      turfTex?.dispose();
      cityWindowTex?.dispose();
    };
  }, [asphaltPbr, turfTex, cityWindowTex]);

  // Geometries for road, asphalt apron, gravel shoulders, white edge markings, and dark rubber groove
  const geometries = useMemo(() => {
    const road = buildTrackRibbon(-W, W, 0.04, 1);
    const apron = buildTrackRibbon(-(W + 1.8), W + 1.8, 0.025, 1);
    const gravel = buildTrackRibbon(-(W + 4.4), W + 4.4, 0.008, 1);
    const leftLine = buildTrackRibbon(-(W - 0.12), -(W - 0.62), 0.055, 1);
    const rightLine = buildTrackRibbon(W - 0.62, W - 0.12, 0.055, 1);
    const racingLine = buildTrackRibbon(-3.4, 3.4, 0.046, 1);
    return { road, apron, gravel, leftLine, rightLine, racingLine };
  }, [W]);

  useEffect(() => {
    return () => {
      geometries.road.dispose();
      geometries.apron.dispose();
      geometries.gravel.dispose();
      geometries.leftLine.dispose();
      geometries.rightLine.dispose();
      geometries.racingLine.dispose();
    };
  }, [geometries]);

  // Precompute Instanced transforms for:
  // 1) Continuous left & right Armco metallic barriers (720 segments)
  // 2) Top neon guide strip along corner barriers
  // 3) Curvature-detected Red & White FIA Rumble Kerbs
  // 4) Centerline dashes
  // 5) Track-cleared Cypress trees + Horizon skyline towers
  const instancedData = useMemo(() => {
    const dummy = new THREE.Object3D();

    const barrierMats: THREE.Matrix4[] = [];
    const barrierPostMats: THREE.Matrix4[] = [];
    const lampPoleMats: THREE.Matrix4[] = [];
    const lampHeadMats: THREE.Matrix4[] = [];
    const cornerRailMats: THREE.Matrix4[] = [];
    const redKerbMats: THREE.Matrix4[] = [];
    const whiteKerbMats: THREE.Matrix4[] = [];
    const dashMats: THREE.Matrix4[] = [];

    for (let i = 0; i < SAMPLE_COUNT; i++) {
      const sp = CIRCUIT_SAMPLES[i]!;
      const next = CIRCUIT_SAMPLES[(i + 1) % SAMPLE_COUNT]!;
      const segLen = Math.hypot(next.x - sp.x, next.z - sp.z) + 0.55;
      const midX = (sp.x + next.x) * 0.5;
      const midZ = (sp.z + next.z) * 0.5;
      const angle = Math.atan2(next.x - sp.x, next.z - sp.z);

      // Realistic double-rail galvanized Armco barriers with upright steel I-posts
      for (const side of [-1, 1]) {
        const bx = midX + sp.normalX * side * (W + 2.55);
        const bz = midZ + sp.normalZ * side * (W + 2.55);
        // Upper W-beam rail
        dummy.position.set(bx, 0.92, bz);
        dummy.rotation.set(0, angle, 0);
        dummy.scale.set(0.18, 0.34, segLen);
        dummy.updateMatrix();
        barrierMats.push(dummy.matrix.clone());
        // Lower W-beam rail
        dummy.position.set(bx, 0.44, bz);
        dummy.scale.set(0.18, 0.28, segLen);
        dummy.updateMatrix();
        barrierMats.push(dummy.matrix.clone());

        // Steel upright post every segment
        const px = sp.x + sp.normalX * side * (W + 2.68);
        const pz = sp.z + sp.normalZ * side * (W + 2.68);
        dummy.position.set(px, 0.58, pz);
        dummy.rotation.set(0, sp.headingAngle, 0);
        dummy.scale.set(0.14, 1.16, 0.14);
        dummy.updateMatrix();
        barrierPostMats.push(dummy.matrix.clone());

        if (sp.isCorner && i % 2 === 0) {
          dummy.position.set(bx, 1.24, bz);
          dummy.scale.set(0.22, 0.14, segLen * 0.9);
          dummy.updateMatrix();
          cornerRailMats.push(dummy.matrix.clone());
        }

        // Tall sleek trackside light poles around straights & outer corners
        if (i % 20 === 0 && (side === 1 || !sp.isCorner)) {
          const lx = sp.x + sp.normalX * side * (W + 3.6);
          const lz = sp.z + sp.normalZ * side * (W + 3.6);
          dummy.position.set(lx, 5.2, lz);
          dummy.rotation.set(0, sp.headingAngle, 0);
          dummy.scale.set(0.18, 10.4, 0.18);
          dummy.updateMatrix();
          lampPoleMats.push(dummy.matrix.clone());

          dummy.position.set(
            sp.x + sp.normalX * side * (W + 2.3),
            10.2,
            sp.z + sp.normalZ * side * (W + 2.3)
          );
          dummy.scale.set(2.4, 0.18, 0.55);
          dummy.updateMatrix();
          lampHeadMats.push(dummy.matrix.clone());
        }
      }

      // Red & White FIA Rumble Kerbs on every curve!
      if (sp.isCorner) {
        for (const side of [-1, 1]) {
          const kx = sp.x + sp.normalX * side * (W + 0.45);
          const kz = sp.z + sp.normalZ * side * (W + 0.45);
          dummy.position.set(kx, 0.09, kz);
          dummy.rotation.set(0, sp.headingAngle, 0);
          dummy.scale.set(1.3, 0.18, segLen * 0.95);
          dummy.updateMatrix();
          if (i % 2 === 0) redKerbMats.push(dummy.matrix.clone());
          else whiteKerbMats.push(dummy.matrix.clone());
        }
      }

      // Centerline dashes
      if (i % 2 === 0) {
        dummy.position.set(sp.x, 0.055, sp.z);
        dummy.rotation.set(-Math.PI / 2, 0, -sp.headingAngle + Math.PI / 2);
        dummy.scale.set(2.8, 0.38, 1);
        dummy.updateMatrix();
        dashMats.push(dummy.matrix.clone());
      }
    }

    // Track-cleared Stylized Trackside Trees (two-tier fuller evergreen silhouette)
    const treeTrunkMats: THREE.Matrix4[] = [];
    const treeCrownMats: THREE.Matrix4[] = [];
    const bollardMats: THREE.Matrix4[] = [];
    const bollardCapMats: THREE.Matrix4[] = [];
    const rockMats: THREE.Matrix4[] = [];
    let seed = 4219;
    const rand = () => {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    };

    // White & red European roadside reflector bollards spaced evenly along both shoulders
    for (let i = 0; i < SAMPLE_COUNT; i += 8) {
      const sp = CIRCUIT_SAMPLES[i]!;
      for (const side of [-1, 1]) {
        const bx = sp.x + sp.normalX * side * (W + 1.45);
        const bz = sp.z + sp.normalZ * side * (W + 1.45);
        dummy.position.set(bx, 0.52, bz);
        dummy.rotation.set(0, sp.headingAngle, 0);
        dummy.scale.set(0.18, 1.04, 0.14);
        dummy.updateMatrix();
        bollardMats.push(dummy.matrix.clone());

        dummy.position.set(bx, 0.82, bz);
        dummy.scale.set(0.2, 0.24, 0.16);
        dummy.updateMatrix();
        bollardCapMats.push(dummy.matrix.clone());
      }
    }

    // Craggy mossy boulders lining alpine hillsides & shoulders
    for (let r = 0; r < 110; r++) {
      const idx = Math.floor(rand() * SAMPLE_COUNT);
      const sp = CIRCUIT_SAMPLES[idx]!;
      const side = rand() > 0.3 ? 1 : -1;
      const dist = W + 6.5 + rand() * 18;
      const rx = sp.x + sp.normalX * side * dist;
      const rz = sp.z + sp.normalZ * side * dist;
      if (Math.abs(rx - 40) < 62 && Math.abs(rz - -215) < 28) continue;
      if (rx < -305) continue; // keep lake shore clear
      const s = 1.4 + rand() * 3.8;
      dummy.position.set(rx, s * 0.42, rz);
      dummy.rotation.set(rand() * 0.4, rand() * Math.PI * 2, rand() * 0.4);
      dummy.scale.set(s * (0.9 + rand() * 0.7), s * (0.65 + rand() * 0.9), s * (0.9 + rand() * 0.6));
      dummy.updateMatrix();
      rockMats.push(dummy.matrix.clone());
    }

    for (let t = 0; t < 290; t++) {
      const tx = (rand() - 0.5) * 860;
      const tz = (rand() - 0.5) * 720;
      if (tx < -305) continue; // leave emerald lake clear
      // Clear check against all track samples
      let minDist = Infinity;
      for (let i = 0; i < SAMPLE_COUNT; i += 3) {
        const sp = CIRCUIT_SAMPLES[i]!;
        const d = Math.hypot(tx - sp.x, tz - sp.z);
        if (d < minDist) minDist = d;
      }
      if (minDist < W + 16) continue;
      // Also avoid Pit Grandstand box area
      if (Math.abs(tx - 40) < 60 && Math.abs(tz - -215) < 25) continue;

      const s = 0.9 + rand() * 1.1;
      dummy.position.set(tx, 1.8 * s, tz);
      dummy.rotation.set(0, rand() * Math.PI * 2, 0);
      dummy.scale.set(0.55 * s, 3.6 * s, 0.55 * s);
      dummy.updateMatrix();
      treeTrunkMats.push(dummy.matrix.clone());

      // Lower lush evergreen tier
      dummy.position.set(tx, 5.4 * s, tz);
      dummy.scale.set(2.9 * s, 5.4 * s, 2.9 * s);
      dummy.updateMatrix();
      treeCrownMats.push(dummy.matrix.clone());

      // Upper tapered alpine pine tier
      dummy.position.set(tx, 8.2 * s, tz);
      dummy.scale.set(2.0 * s, 4.8 * s, 2.0 * s);
      dummy.updateMatrix();
      treeCrownMats.push(dummy.matrix.clone());
    }

    // Horizon City Skyline Silhouettes (far outside track)
    const skylineMats: THREE.Matrix4[] = [];
    for (let k = 0; k < 44; k++) {
      const ang = (k / 44) * Math.PI * 2 + rand() * 0.08;
      const radius = 560 + rand() * 140;
      const w = 22 + rand() * 26;
      const h = 45 + rand() * 110;
      dummy.position.set(Math.cos(ang) * radius, h * 0.5, Math.sin(ang) * radius);
      dummy.rotation.set(0, ang, 0);
      dummy.scale.set(w, h, w * 0.8);
      dummy.updateMatrix();
      skylineMats.push(dummy.matrix.clone());
    }

    // Compute Braking Boards positions cleanly ahead of Turn 1 (sample 32..38) & Hairpin (214..220)
    const boardAt = (idx: number, side: number) => {
      const sp = CIRCUIT_SAMPLES[idx % SAMPLE_COUNT]!;
      return {
        pos: [
          sp.x + sp.normalX * side * (W + 4.2),
          0,
          sp.z + sp.normalZ * side * (W + 4.2),
        ] as [number, number, number],
        rot: [0, sp.headingAngle + Math.PI, 0] as [number, number, number],
      };
    };

    const brakingBoards = [
      { ...boardAt(30, -1), meters: "150" },
      { ...boardAt(36, -1), meters: "100" },
      { ...boardAt(42, -1), meters: "50" },
      { ...boardAt(200, -1), meters: "150" },
      { ...boardAt(206, -1), meters: "100" },
      { ...boardAt(212, -1), meters: "50" },
    ];

    // Turn Chevron Signs outside heavy turns
    const chevronAt = (idx: number, side: number) => {
      const sp = CIRCUIT_SAMPLES[idx % SAMPLE_COUNT]!;
      return {
        x: sp.x + sp.normalX * side * (W + 5.2),
        z: sp.z + sp.normalZ * side * (W + 5.2),
        angle: sp.headingAngle + (side > 0 ? -Math.PI * 0.72 : Math.PI * 0.72),
      };
    };
    const chevrons = [
      chevronAt(52, 1),
      chevronAt(126, -1),
      chevronAt(234, 1),
      chevronAt(312, 1),
    ];

    return {
      barrierMats,
      barrierPostMats,
      lampPoleMats,
      lampHeadMats,
      cornerRailMats,
      redKerbMats,
      whiteKerbMats,
      dashMats,
      treeTrunkMats,
      treeCrownMats,
      bollardMats,
      bollardCapMats,
      rockMats,
      skylineMats,
      brakingBoards,
      chevrons,
    };
  }, [W]);

  const applyMatrices =
    (matrices: THREE.Matrix4[]) => (mesh: THREE.InstancedMesh | null) => {
      if (!mesh) return;
      for (let i = 0; i < matrices.length; i++) {
        mesh.setMatrixAt(i, matrices[i]!);
      }
      mesh.instanceMatrix.needsUpdate = true;
    };

  return (
    <group>
      {/* Sky Dome */}
      <HorizonSkyDome cloudsEnabled={preset.cloudsEnabled} />

      {/* 360° Snow-Capped Alpine Mountain Peaks */}
      <AlpineMountainRing />

      {/* Calm Reflective Emerald-Teal Lake + White Sailboats */}
      <LagoDiSera envMapIntensity={preset.envMapIntensity} />

      {/* Mossy Alpine Turf Ground */}
      <mesh
        rotation={[-Math.PI / 2, 0, 0]}
        position={[180, -0.05, 0]}
        receiveShadow={preset.shadows}
      >
        <planeGeometry args={[1020, 2000]} />
        <meshStandardMaterial
          map={turfTex}
          color={turfTex ? "#d4e0d5" : "#223b2c"}
          roughness={0.94}
          metalness={0.02}
        />
      </mesh>

      {/* Gravel / Runoff Border Belt Under Track */}
      <mesh geometry={geometries.gravel} receiveShadow={preset.shadows}>
        <meshStandardMaterial color="#585f66" roughness={0.94} />
      </mesh>

      {/* Smooth Asphalt Shoulder Apron */}
      <mesh geometry={geometries.apron} receiveShadow={preset.shadows}>
        <meshStandardMaterial color="#343b46" roughness={0.86} metalness={0.08} />
      </mesh>

      {/* Wet PBR Asphalt with Specular Rainwater Puddle Reflections */}
      <mesh geometry={geometries.road} receiveShadow={preset.shadows}>
        <meshStandardMaterial
          map={asphaltPbr?.map ?? null}
          roughnessMap={asphaltPbr?.roughnessMap ?? null}
          bumpMap={asphaltPbr?.bumpMap ?? null}
          bumpScale={preset.id === "ultra" ? 0.085 : 0.045}
          color={asphaltPbr ? "#ffffff" : "#252b36"}
          roughness={asphaltPbr ? 1 : 0.35}
          metalness={0.14}
          envMapIntensity={preset.envMapIntensity * 1.15}
        />
      </mesh>

      {/* Subtle Rubberized Center Racing Groove */}
      <mesh geometry={geometries.racingLine} receiveShadow={preset.shadows}>
        <meshStandardMaterial
          color="#131822"
          transparent
          opacity={0.28}
          roughness={0.42}
          depthWrite={false}
        />
      </mesh>

      {/* Continuous Crisp European White Track Boundary Lines */}
      <mesh geometry={geometries.leftLine} receiveShadow={preset.shadows}>
        <meshStandardMaterial color="#e8edf2" roughness={0.6} />
      </mesh>
      <mesh geometry={geometries.rightLine} receiveShadow={preset.shadows}>
        <meshStandardMaterial color="#e8edf2" roughness={0.6} />
      </mesh>

      {/* Instanced European Dashed White Centerline */}
      <instancedMesh
        ref={applyMatrices(instancedData.dashMats)}
        args={[undefined, undefined, instancedData.dashMats.length]}
      >
        <planeGeometry args={[1, 1]} />
        <meshStandardMaterial color="#e2e8f0" roughness={0.62} />
      </instancedMesh>

      {/* Instanced Weathered Galvanized Steel Armco Double-Beam Guardrails + Upright Posts */}
      <instancedMesh
        ref={applyMatrices(instancedData.barrierMats)}
        args={[undefined, undefined, instancedData.barrierMats.length]}
        castShadow={preset.shadows}
        receiveShadow={preset.shadows}
      >
        <boxGeometry args={[1, 1, 1]} />
        <meshStandardMaterial
          color="#a8b3c2"
          metalness={0.76}
          roughness={0.3}
          envMapIntensity={preset.envMapIntensity * 1.0}
        />
      </instancedMesh>
      <instancedMesh
        ref={applyMatrices(instancedData.barrierPostMats)}
        args={[undefined, undefined, instancedData.barrierPostMats.length]}
      >
        <boxGeometry args={[1, 1, 1]} />
        <meshStandardMaterial color="#475569" metalness={0.7} roughness={0.42} />
      </instancedMesh>
      <instancedMesh
        ref={applyMatrices(instancedData.lampPoleMats)}
        args={[undefined, undefined, instancedData.lampPoleMats.length]}
      >
        <boxGeometry args={[1, 1, 1]} />
        <meshStandardMaterial color="#334155" metalness={0.72} roughness={0.4} />
      </instancedMesh>
      <instancedMesh
        ref={applyMatrices(instancedData.lampHeadMats)}
        args={[undefined, undefined, instancedData.lampHeadMats.length]}
      >
        <boxGeometry args={[1, 1, 1]} />
        <meshBasicMaterial color="#fef3c7" />
      </instancedMesh>

      {/* Subtle Warm Amber Corner Reflectors on Guardrails (replaces loud cyan neon strip) */}
      <instancedMesh
        ref={applyMatrices(instancedData.cornerRailMats)}
        args={[undefined, undefined, instancedData.cornerRailMats.length]}
      >
        <boxGeometry args={[1, 1, 1]} />
        <meshStandardMaterial
          color="#fbbf24"
          emissive="#f59e0b"
          emissiveIntensity={0.55}
          roughness={0.3}
        />
      </instancedMesh>

      {/* European White & Red Roadside Reflector Bollards */}
      <instancedMesh
        ref={applyMatrices(instancedData.bollardMats)}
        args={[undefined, undefined, instancedData.bollardMats.length]}
        castShadow={preset.shadows}
      >
        <boxGeometry args={[1, 1, 1]} />
        <meshStandardMaterial color="#f1f5f9" roughness={0.5} />
      </instancedMesh>
      <instancedMesh
        ref={applyMatrices(instancedData.bollardCapMats)}
        args={[undefined, undefined, instancedData.bollardCapMats.length]}
      >
        <boxGeometry args={[1, 1, 1]} />
        <meshStandardMaterial
          color="#dc2626"
          emissive="#991b1b"
          emissiveIntensity={0.35}
          roughness={0.35}
        />
      </instancedMesh>

      {/* Craggy Mossy Alpine Boulders */}
      <instancedMesh
        ref={applyMatrices(instancedData.rockMats)}
        args={[undefined, undefined, instancedData.rockMats.length]}
        castShadow={preset.shadows}
        receiveShadow={preset.shadows}
      >
        <dodecahedronGeometry args={[1, 0]} />
        <meshStandardMaterial color="#3c444d" roughness={0.92} flatShading />
      </instancedMesh>

      {/* Instanced Alternating Red & White FIA Rumble Kerbs */}
      <instancedMesh
        ref={applyMatrices(instancedData.redKerbMats)}
        args={[undefined, undefined, instancedData.redKerbMats.length]}
        receiveShadow={preset.shadows}
      >
        <boxGeometry args={[1, 1, 1]} />
        <meshStandardMaterial color="#ef4444" roughness={0.42} />
      </instancedMesh>
      <instancedMesh
        ref={applyMatrices(instancedData.whiteKerbMats)}
        args={[undefined, undefined, instancedData.whiteKerbMats.length]}
        receiveShadow={preset.shadows}
      >
        <boxGeometry args={[1, 1, 1]} />
        <meshStandardMaterial color="#f8fafc" roughness={0.42} />
      </instancedMesh>

      {/* Instanced Trackside Pine Trees */}
      <instancedMesh
        ref={applyMatrices(instancedData.treeTrunkMats)}
        args={[undefined, undefined, instancedData.treeTrunkMats.length]}
        castShadow={preset.shadows}
      >
        <cylinderGeometry args={[0.35, 0.55, 1, 6]} />
        <meshStandardMaterial color="#451a03" roughness={0.95} />
      </instancedMesh>
      <instancedMesh
        ref={applyMatrices(instancedData.treeCrownMats)}
        args={[undefined, undefined, instancedData.treeCrownMats.length]}
        castShadow={preset.shadows}
      >
        <coneGeometry args={[1, 1, 7]} />
        <meshStandardMaterial color="#14532d" roughness={0.82} />
      </instancedMesh>

      {/* Distant Horizon Glowing City Skyline */}
      <instancedMesh
        ref={applyMatrices(instancedData.skylineMats)}
        args={[undefined, undefined, instancedData.skylineMats.length]}
      >
        <boxGeometry args={[1, 1, 1]} />
        <meshStandardMaterial
          color="#131e33"
          roughness={0.55}
          metalness={0.45}
          emissive={preset.cityGlow ? "#ffffff" : "#000000"}
          emissiveMap={cityWindowTex}
          emissiveIntensity={preset.cityGlow ? 0.95 : 0}
        />
      </instancedMesh>

      {/* ================= START / FINISH LINE, GRID BOXES & F1 GANTRY ================= */}
      <group position={[0, 0.06, -190]} rotation={[0, Math.PI / 2, 0]}>
        {/* Checkered Start / Finish Line */}
        {[-10.5, -7.5, -4.5, -1.5, 1.5, 4.5, 7.5, 10.5].map((cx, i) => (
          <group key={i} position={[cx, 0, 0]}>
            <mesh position={[-0.75, 0, 0]} rotation={[-Math.PI / 2, 0, 0]}>
              <planeGeometry args={[1.5, 1.8]} />
              <meshBasicMaterial color={i % 2 === 0 ? "#ffffff" : "#090d16"} />
            </mesh>
            <mesh position={[0.75, 0, 0]} rotation={[-Math.PI / 2, 0, 0]}>
              <planeGeometry args={[1.5, 1.8]} />
              <meshBasicMaterial color={i % 2 === 0 ? "#090d16" : "#ffffff"} />
            </mesh>
          </group>
        ))}

        {/* Staggered White Starting Grid Boxes */}
        {[0, 1, 2, 3, 4, 5].map((slot) => {
          const row = Math.floor(slot / 2);
          const col = slot % 2;
          const gx = col === 0 ? -4.2 : 4.2;
          const gz = -(8 + row * 9.5 + col * 3.2);
          return (
            <group key={slot} position={[gx, 0.01, gz]}>
              <mesh position={[0, 0, 1.4]} rotation={[-Math.PI / 2, 0, 0]}>
                <planeGeometry args={[2.2, 0.25]} />
                <meshBasicMaterial color="#e2e8f0" />
              </mesh>
              <mesh position={[-1.0, 0, 0.7]} rotation={[-Math.PI / 2, 0, 0]}>
                <planeGeometry args={[0.25, 1.6]} />
                <meshBasicMaterial color="#e2e8f0" />
              </mesh>
              <mesh position={[1.0, 0, 0.7]} rotation={[-Math.PI / 2, 0, 0]}>
                <planeGeometry args={[0.25, 1.6]} />
                <meshBasicMaterial color="#e2e8f0" />
              </mesh>
            </group>
          );
        })}

        {/* Main Start / Finish Gantry Bridge */}
        <mesh position={[-W - 2.0, 4.6, 0]}>
          <boxGeometry args={[1.4, 9.2, 1.4]} />
          <meshStandardMaterial color="#0f172a" metalness={0.85} />
        </mesh>
        <mesh position={[W + 2.0, 4.6, 0]}>
          <boxGeometry args={[1.4, 9.2, 1.4]} />
          <meshStandardMaterial color="#0f172a" metalness={0.85} />
        </mesh>
        <mesh position={[0, 9.4, 0]}>
          <boxGeometry args={[W * 2 + 5.6, 1.6, 1.8]} />
          <meshStandardMaterial color="#090d16" metalness={0.85} />
        </mesh>
        <mesh position={[0, 9.4, 0.94]}>
          <planeGeometry args={[W * 2 + 3.2, 0.55]} />
          <meshBasicMaterial color="#38bdf8" />
        </mesh>
        {/* 5 Illuminated Green Launch Lights */}
        {[-4, -2, 0, 2, 4].map((lx, idx) => (
          <mesh key={idx} position={[lx, 8.8, -0.95]}>
            <sphereGeometry args={[0.32, 10, 10]} />
            <meshBasicMaterial color="#22c55e" />
          </mesh>
        ))}
      </group>

      {/* ================= SPEED BOOST PADS ================= */}
      {BOOST_PADS.map((pad, idx) => (
        <SpeedBoostPad key={idx} x={pad.x} z={pad.z} angle={pad.angle} />
      ))}

      {/* ================= BRAKING BOARDS & TURN CHEVRONS ================= */}
      {instancedData.brakingBoards.map((b, i) => (
        <BrakingBoard key={i} position={b.pos} rotation={b.rot} meters={b.meters} />
      ))}
      {instancedData.chevrons.map((c, i) => (
        <TurnChevronSign key={i} x={c.x} z={c.z} angle={c.angle} />
      ))}

      {/* ================= GRANDSTANDS, RACE TOWER & BILLBOARDS ================= */}
      <StadiumGrandstand position={[35, 0, -218]} rotation={[0, 0, 0]} />
      <StadiumGrandstand position={[55, 0, 256]} rotation={[0, Math.PI, 0]} />
      <RaceControlTower position={[30, 0, -158]} />

      <SponsorBillboard
        position={[320, 0, -130]}
        rotation={[0, -Math.PI / 2.6, 0]}
        title="CHETAN GRAND PRIX"
        accent="#38bdf8"
      />
      <SponsorBillboard
        position={[195, 0, 175]}
        rotation={[0, -Math.PI * 0.75, 0]}
        title="NITRO OVERDRIVE"
        accent="#fbbf24"
      />
      <SponsorBillboard
        position={[-288, 0, 80]}
        rotation={[0, Math.PI / 2, 0]}
        title="HORIZON CIRCUIT"
        accent="#ec4899"
      />
    </group>
  );
});

export function Track3D({
  activeGate,
  quality = "ultra",
}: {
  activeGate: number;
  quality?: GraphicsQuality;
}) {
  const W = TRACK_CONFIG.halfWidth;
  return (
    <group>
      <StaticCircuitWorld quality={quality} />
      {TRACK_GATES.map((gate) => (
        <CyberGateArch
          key={gate.index}
          gate={gate}
          isTarget={gate.index === activeGate}
          width={W}
        />
      ))}
    </group>
  );
}
