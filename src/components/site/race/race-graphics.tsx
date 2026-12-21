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
    envMapIntensity: 0.65,
    exposure: 1.05,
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
    envMapIntensity: 1.15,
    exposure: 1.08,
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
    envMapIntensity: 1.65,
    exposure: 1.12,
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

    // Alpine overcast-clearing sky dome inside the PMREM reflection probe
    const skyGeo = new THREE.SphereGeometry(20, 24, 16);
    const skyMat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      uniforms: {
        topCol: { value: new THREE.Color("#6e8499") },
        midCol: { value: new THREE.Color("#b4c2cd") },
        horizonCol: { value: new THREE.Color("#eae3d4") },
        groundCol: { value: new THREE.Color("#1f3530") },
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
            ? mix(mix(horizonCol, midCol, smoothstep(0.0, 0.28, y)), topCol, smoothstep(0.24, 0.85, y))
            : mix(horizonCol * 0.45, groundCol, smoothstep(0.0, -0.32, y));
          gl_FragColor = vec4(col, 1.0);
        }
      `,
    });
    envScene.add(new THREE.Mesh(skyGeo, skyMat));

    // Soft bright sunbreak through alpine clouds (produces crisp wet-puddle & hood highlights)
    const sunGeo = new THREE.CircleGeometry(4.0, 24);
    const sunMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(6.2, 5.4, 4.1) });
    const sunMesh = new THREE.Mesh(sunGeo, sunMat);
    sunMesh.position.set(10, 4.5, -13);
    sunMesh.lookAt(0, 0, 0);
    envScene.add(sunMesh);

    // Bright overcast sky reflection ribbons across upper hemisphere for realistic car paint sheen
    const stripGeo = new THREE.PlaneGeometry(16, 2.2);
    const stripMatCool = new THREE.MeshBasicMaterial({ color: new THREE.Color(2.2, 2.45, 2.75) });
    const stripMatWarm = new THREE.MeshBasicMaterial({ color: new THREE.Color(2.8, 2.55, 2.1) });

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
