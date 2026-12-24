import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import gsap from "gsap";
import { LiquidImageShader, MAX_RIPPLES } from "./LiquidImageShader";
import type { LiquidImageProps } from "./LiquidImage.types";
import { cn } from "@/lib/utils";

type RippleState = { x: number; y: number; age: number; amp: number };

export function LiquidImage({
  src,
  alt = "",
  className,
  intensity = 0.9,
  hoverStrength = 1.0,
  rippleStrength = 1.0,
  skeletonHeight = "min-h-[260px]",
  onLoad,
  onError,
}: LiquidImageProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [isLoaded, setIsLoaded] = useState(false);
  const [hasError, setHasError] = useState(false);
  const [isWebGLSupported, setIsWebGLSupported] = useState(true);

  // Mobile / Touch / Reduced Motion detection — COMPLETELY DISABLE WebGL on phones, iPads & touch devices
  const isMobileOrReducedMotion =
    typeof window !== "undefined" &&
    (window.matchMedia("(max-width: 1023px)").matches ||
      window.matchMedia("(pointer: coarse)").matches ||
      window.matchMedia("(prefers-reduced-motion: reduce)").matches ||
      window.innerWidth < 1024);

  useEffect(() => {
    if (isMobileOrReducedMotion) {
      setIsWebGLSupported(false);
      onLoad?.();
      return;
    }

    const container = containerRef.current;
    const canvas = canvasRef.current;
    if (!container || !canvas) return;

    let renderer: THREE.WebGLRenderer | null = null;
    let scene: THREE.Scene | null = null;
    let camera: THREE.OrthographicCamera | null = null;
    let material: THREE.ShaderMaterial | null = null;
    let mesh: THREE.Mesh | null = null;
    let texture: THREE.Texture | null = null;
    let animationFrameId: number | null = null;
    let observer: IntersectionObserver | null = null;
    let resizeObserver: ResizeObserver | null = null;
    let isVisible = false;
    let isHovering = false;
    let lastDropTime = 0;
    let lastPos = { x: 0.5, y: 0.5 };
    let writeIdx = 0;
    let needsRender = true;

    const rippleStates: RippleState[] = Array.from({ length: MAX_RIPPLES }, () => ({
      x: 0.5,
      y: 0.5,
      age: 99,
      amp: 0,
    }));
    const rippleUniforms = Array.from(
      { length: MAX_RIPPLES },
      () => new THREE.Vector4(0.5, 0.5, 99, 0),
    );
    const uTime = { value: 0 };
    const uHover = { value: 0 };
    const uMouse = { value: new THREE.Vector2(0.5, 0.5) };
    const uMouseVelocity = { value: new THREE.Vector2(0, 0) };
    const uResolution = { value: new THREE.Vector2(1, 1) };

    const spawnRipple = (x: number, y: number, amp: number) => {
      const state = rippleStates[writeIdx];
      if (!state) return;
      state.x = x;
      state.y = y;
      state.age = 0;
      state.amp = Math.max(0.15, Math.min(1.25, amp));
      writeIdx = (writeIdx + 1) % MAX_RIPPLES;
      needsRender = true;
    };

    try {
      scene = new THREE.Scene();
      camera = new THREE.OrthographicCamera(-0.5, 0.5, 0.5, -0.5, 0.1, 10);
      camera.position.z = 1;

      renderer = new THREE.WebGLRenderer({
        canvas,
        alpha: true,
        antialias: true,
        powerPreference: "high-performance",
      });
      renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));

      const updateSize = () => {
        if (!container || !renderer) return;
        const rect = container.getBoundingClientRect();
        const width = rect.width || 300;
        const height = rect.height || 200;
        renderer.setSize(width, height, false);
        uResolution.value.set(width, height);
        needsRender = true;
      };

      const loader = new THREE.TextureLoader();
      loader.load(
        src,
        (loadedTexture) => {
          texture = loadedTexture;
          texture.generateMipmaps = true;
          texture.minFilter = THREE.LinearMipmapLinearFilter;
          texture.magFilter = THREE.LinearFilter;

          material = new THREE.ShaderMaterial({
            uniforms: {
              uTexture: { value: texture },
              uTime,
              uStrength: { value: intensity },
              uHoverStrength: { value: hoverStrength },
              uRippleStrength: { value: rippleStrength },
              uMouse,
              uMouseVelocity,
              uHover,
              uResolution,
              uRipples: { value: rippleUniforms },
            },
            vertexShader: LiquidImageShader.vertexShader,
            fragmentShader: LiquidImageShader.fragmentShader,
            transparent: true,
          });

          const geometry = new THREE.PlaneGeometry(1, 1, 1, 1);
          mesh = new THREE.Mesh(geometry, material);
          scene?.add(mesh);

          updateSize();
          setIsLoaded(true);
          onLoad?.();
        },
        undefined,
        () => {
          setHasError(true);
          setIsWebGLSupported(false);
          onError?.();
        },
      );

      resizeObserver = new ResizeObserver(updateSize);
      resizeObserver.observe(container);

      const getLocalUv = (clientX: number, clientY: number) => {
        const rect = container.getBoundingClientRect();
        return {
          x: Math.max(0, Math.min(1, (clientX - rect.left) / (rect.width || 1))),
          y: Math.max(0, Math.min(1, 1.0 - (clientY - rect.top) / (rect.height || 1))),
        };
      };

      const handlePointerMove = (e: PointerEvent) => {
        const pos = getLocalUv(e.clientX, e.clientY);
        const dx = pos.x - lastPos.x;
        const dy = pos.y - lastPos.y;
        const dist = Math.hypot(dx, dy);

        uMouse.value.set(pos.x, pos.y);
        uMouseVelocity.value.set(dx * 3.0, dy * 3.0);

        const now = performance.now();
        // Spawn organic water wakes as pointer glides (spaced cleanly so ripples never stack harshly)
        if (dist > 0.018 && now - lastDropTime > 55) {
          const speedAmp = Math.min(0.9, 0.28 + dist * 6.5);
          spawnRipple(pos.x, pos.y, speedAmp);
          lastDropTime = now;
          lastPos = pos;
        }
        needsRender = true;
      };

      const handlePointerEnter = (e: PointerEvent) => {
        isHovering = true;
        const pos = getLocalUv(e.clientX, e.clientY);
        lastPos = pos;
        uMouse.value.set(pos.x, pos.y);
        spawnRipple(pos.x, pos.y, 0.65);
        gsap.to(uHover, { value: 1, duration: 0.45, ease: "power2.out" });
        needsRender = true;
      };

      const handlePointerLeave = () => {
        isHovering = false;
        gsap.to(uHover, { value: 0, duration: 0.75, ease: "power2.out" });
        needsRender = true;
      };

      const handlePointerDown = (e: PointerEvent) => {
        const pos = getLocalUv(e.clientX, e.clientY);
        spawnRipple(pos.x, pos.y, 1.15);
        needsRender = true;
      };

      container.addEventListener("pointermove", handlePointerMove);
      container.addEventListener("pointerenter", handlePointerEnter);
      container.addEventListener("pointerleave", handlePointerLeave);
      container.addEventListener("pointerdown", handlePointerDown);

      const clock = new THREE.Clock();

      const render = () => {
        const dt = Math.min(clock.getDelta(), 0.05);
        let anyActiveRipple = false;

        for (let i = 0; i < MAX_RIPPLES; i++) {
          const st = rippleStates[i];
          const uni = rippleUniforms[i];
          if (!st || !uni) continue;
          if (st.amp > 0.002 && st.age < 3.4) {
            st.age += dt;
            if (st.age >= 3.4) st.amp = 0;
            else anyActiveRipple = true;
            uni.set(st.x, st.y, st.age, st.amp);
          } else {
            uni.set(st.x, st.y, 99, 0);
          }
        }

        if (isVisible && renderer && scene && camera && material) {
          if (isHovering || anyActiveRipple || uHover.value > 0.005 || needsRender) {
            uTime.value += dt;
            uMouseVelocity.value.multiplyScalar(0.88);
            renderer.render(scene, camera);
            needsRender = false;
          }
        }
        animationFrameId = requestAnimationFrame(render);
      };

      observer = new IntersectionObserver(
        (entries) => {
          entries.forEach((entry) => {
            isVisible = entry.isIntersecting;
            if (isVisible) needsRender = true;
          });
        },
        { threshold: 0.05 },
      );
      observer.observe(container);

      render();

      return () => {
        if (animationFrameId) cancelAnimationFrame(animationFrameId);
        resizeObserver?.disconnect();
        observer?.disconnect();

        container.removeEventListener("pointermove", handlePointerMove);
        container.removeEventListener("pointerenter", handlePointerEnter);
        container.removeEventListener("pointerleave", handlePointerLeave);
        container.removeEventListener("pointerdown", handlePointerDown);

        texture?.dispose();
        material?.dispose();
        mesh?.geometry.dispose();
        renderer?.dispose();
      };
    } catch {
      setIsWebGLSupported(false);
      return undefined;
    }
  }, [src, intensity, hoverStrength, rippleStrength, isMobileOrReducedMotion]);

  if (!isWebGLSupported || hasError || isMobileOrReducedMotion) {
    return (
      <img
        src={src}
        alt={alt}
        className={cn("w-full h-auto object-contain block mx-auto rounded-[inherit]", className)}
        loading="lazy"
        decoding="async"
        onLoad={onLoad}
        onError={onError}
      />
    );
  }

  return (
    <div
      ref={containerRef}
      className={cn("relative overflow-hidden w-full h-full cursor-pointer", className)}
    >
      {!isLoaded && (
        <div
          className={cn(
            "w-full rounded-[var(--radius-lg)] bg-paper-tint/40 animate-pulse",
            skeletonHeight,
          )}
        />
      )}
      <canvas
        ref={canvasRef}
        className={cn(
          "w-full h-full block transition-opacity duration-500",
          isLoaded ? "opacity-100" : "opacity-0",
        )}
      />
    </div>
  );
}
