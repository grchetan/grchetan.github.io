/**
 * Horizon Grand Prix — Graphics Quality Presets & Procedural Studio/Twilight PMREM Environment
 * Zero extra dependencies: pure Three.js PMREMGenerator creates rich golden-hour sky +
 * stadium floodlight reflections so clearcoat hypercars, windshields & barriers shimmer realistically.
 */

import { useEffect } from "react";
import { useThree } from "@react-three/fiber";
import * as THREE from "three";

export type GraphicsQuality = "perf" | "balanced" | "ultra";

export interface GraphicsPreset {
  id: GraphicsQuality;
  label: string;
  shortLabel: string;
  dpr: [number, number];
  shadows: boolean;
  shadowMapSize: number;
  anisotropy: number;
  envMapIntensity: number;
  exposure: number;
  cloudsEnabled: boolean;
  cityGlow: boolean;
  headlightBeams: boolean;
  speedLines: boolean;
  asphaltSize: 512 | 1024;
}

export const GRAPHICS_ORDER: GraphicsQuality[] = ["perf", "balanced", "ultra"];

export const GRAPHICS_PRESETS: Record<GraphicsQuality, GraphicsPreset> = {
  perf: {
    id: "perf",
    label: "Performance",
    shortLabel: "PERF",
    dpr: [1, 1.15],
    shadows: false,
    shadowMapSize: 512,
    anisotropy: 2,
    envMapIntensity: 0.45,
    exposure: 1.08,
    cloudsEnabled: false,
    cityGlow: false,
    headlightBeams: false,
    speedLines: false,
    asphaltSize: 512,
  },
  balanced: {
    id: "balanced",
    label: "Balanced",
    shortLabel: "BAL",
    dpr: [1, 1.5],
    shadows: true,
    shadowMapSize: 1024,
    anisotropy: 8,
    envMapIntensity: 1.05,
    exposure: 1.16,
    cloudsEnabled: true,
    cityGlow: true,
    headlightBeams: true,
    speedLines: true,
    asphaltSize: 512,
  },
  ultra: {
    id: "ultra",
    label: "Ultra",
    shortLabel: "ULTRA",
    dpr: [1, 2],
    shadows: true,
    shadowMapSize: 2048,
    anisotropy: 16,
    envMapIntensity: 1.55,
    exposure: 1.24,
    cloudsEnabled: true,
    cityGlow: true,
    headlightBeams: true,
    speedLines: true,
    asphaltSize: 1024,
  },
};

export function getInitialGraphicsQuality(): GraphicsQuality {
  if (typeof window === "undefined") return "balanced";
  try {
    const saved = localStorage.getItem("race-graphics-quality");
    if (saved === "perf" || saved === "balanced" || saved === "ultra") {
      return saved;
    }
  } catch {
    // ignore storage access issues
  }
  const isDesktopFine =
    window.innerWidth >= 1024 &&
    window.matchMedia("(pointer: fine)").matches;
  return isDesktopFine ? "ultra" : "balanced";
}

export function nextGraphicsQuality(current: GraphicsQuality): GraphicsQuality {
  const idx = GRAPHICS_ORDER.indexOf(current);
  return GRAPHICS_ORDER[(idx + 1) % GRAPHICS_ORDER.length]!;
}

/**
 * Generates a realistic twilight-golden-hour + overhead floodlight PMREM environment map
 * entirely in memory using Three.js. Gives metallic clearcoat cars crisp sky & sun highlights.
 */
export function RaceEnvironment({ quality }: { quality: GraphicsQuality }) {
  const { gl, scene } = useThree();
  const preset = GRAPHICS_PRESETS[quality];

  useEffect(() => {
    const pmrem = new THREE.PMREMGenerator(gl);
    pmrem.compileEquirectangularShader();

    const envScene = new THREE.Scene();

    // Gradient sky dome sphere inside the environment probe
    const skyGeo = new THREE.SphereGeometry(20, 24, 16);
    const skyMat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      uniforms: {
        topCol: { value: new THREE.Color("#0c1f3d") },
        midCol: { value: new THREE.Color("#2b5688") },
        horizonCol: { value: new THREE.Color("#f59e6a") },
        groundCol: { value: new THREE.Color("#162522") },
      },
      vertexShader: `
        varying vec3 vPos;
        void main() {
          vPos = normalize(position);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform vec3 topCol;
        uniform vec3 midCol;
        uniform vec3 horizonCol;
        uniform vec3 groundCol;
        varying vec3 vPos;
        void main() {
          float y = vPos.y;
          vec3 col = y >= 0.0
            ? mix(mix(horizonCol, midCol, smoothstep(0.0, 0.25, y)), topCol, smoothstep(0.22, 0.8, y))
            : mix(horizonCol * 0.55, groundCol, smoothstep(0.0, -0.35, y));
          gl_FragColor = vec4(col, 1.0);
        }
      `,
    });
    envScene.add(new THREE.Mesh(skyGeo, skyMat));

    // Bright Golden-Hour Sun Light Panel
    const sunGeo = new THREE.CircleGeometry(3.2, 20);
    const sunMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(6.5, 4.2, 2.2) });
    const sunMesh = new THREE.Mesh(sunGeo, sunMat);
    sunMesh.position.set(8, 5, -14);
    sunMesh.lookAt(0, 0, 0);
    envScene.add(sunMesh);

    // Overhead Cool Stadium Floodlight Strips (creates signature motorsport car highlights!)
    const stripGeo = new THREE.PlaneGeometry(14, 1.4);
    const stripMatCool = new THREE.MeshBasicMaterial({ color: new THREE.Color(2.4, 3.1, 4.2) });
    const stripMatWarm = new THREE.MeshBasicMaterial({ color: new THREE.Color(3.2, 2.2, 1.6) });

    const leftStrip = new THREE.Mesh(stripGeo, stripMatCool);
    leftStrip.position.set(-11, 7, 0);
    leftStrip.lookAt(0, 0, 0);
    envScene.add(leftStrip);

    const rightStrip = new THREE.Mesh(stripGeo, stripMatWarm);
    rightStrip.position.set(11, 6.5, 2);
    rightStrip.lookAt(0, 0, 0);
    envScene.add(rightStrip);

    const topStrip = new THREE.Mesh(new THREE.PlaneGeometry(10, 2.2), stripMatCool);
    topStrip.position.set(0, 14, 0);
    topStrip.rotation.x = Math.PI / 2;
    envScene.add(topStrip);

    const rt = pmrem.fromScene(envScene, 0.035);
    const prevEnv = scene.environment;
    const prevIntensity = scene.environmentIntensity;
    scene.environment = rt.texture;
    scene.environmentIntensity = preset.envMapIntensity;

    return () => {
      scene.environment = prevEnv;
      scene.environmentIntensity = prevIntensity;
      rt.dispose();
      pmrem.dispose();
      skyGeo.dispose();
      skyMat.dispose();
      sunGeo.dispose();
      sunMat.dispose();
      stripGeo.dispose();
      stripMatCool.dispose();
      stripMatWarm.dispose();
      topStrip.geometry.dispose();
    };
  }, [gl, scene, preset.envMapIntensity]);

  return null;
}
