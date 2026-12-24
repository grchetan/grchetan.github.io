import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import gsap from "gsap";
import { LiquidImageShader, MAX_RIPPLES } from "./LiquidImageShader";
import type { LiquidImageProps } from "./LiquidImage.types";
import { cn } from "@/lib/utils";

type RippleState = { x: number; y: number; age: number; amp: number };

// Single shared passive scroll tracker across all LiquidImage instances (zero per-card scroll listeners)
let lastScrollTs = 0;
let scrollListenerAttached = false;
function attachSharedScrollTracker() {
  if (scrollListenerAttached || typeof window === "undefined") return;
  scrollListenerAttached = true;
  window.addEventListener(
    "scroll",
    () => {
      lastScrollTs = performance.now();
    },
    { passive: true },
  );
}
function isActivelyScrolling(): boolean {
  return performance.now() - lastScrollTs < 140;
}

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
      return undefined;
    }

    attachSharedScrollTracker();

    const container = containerRef.current;
    const canvas = canvasRef.current;
    if (!container || !canvas) return undefined;

    let disposed = false;
    let renderer: THREE.WebGLRenderer | null = null;
    let scene: THREE.Scene | null = null;
    let camera: THREE.OrthographicCamera | null = null;
    let material: THREE.ShaderMaterial | null = null;
    let mesh: THREE.Mesh | null = null;
    let texture: THREE.Texture | null = null;
    let animationFrameId: number | null = null;
    let resumeTimer: number | null = null;
    let observer: IntersectionObserver | null = null;
    let resizeObserver: ResizeObserver | null = null;
    let isVisible = false;
    let isHovering = false;
    let lastDropTime = 0;
    let lastFrameTs = 0;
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

    // On-demand rAF loop: sleeps completely (0 CPU / 0 GPU) when idle or off-screen
    const scheduleFrame = () => {
      if (disposed || animationFrameId !== null) return;
      lastFrameTs = performance.now();
      animationFrameId = requestAnimationFrame(render);
    };

    const scheduleResumeAfterScroll = () => {
      if (disposed || resumeTimer !== null) return;
      const wait = Math.max(40, 150 - (performance.now() - lastScrollTs));
      resumeTimer = window.setTimeout(() => {
        resumeTimer = null;
        if (!disposed && isVisible && (isHovering || needsRender || hasActiveRipple())) {
          scheduleFrame();
        }
      }, wait);
    };

    const hasActiveRipple = () =>
      rippleStates.some((st) => st.amp > 0.002 && st.age < 3.4);

    const render = (now: number) => {
      animationFrameId = null;
      if (disposed || !isVisible || !renderer || !scene || !camera || !material) return;

      // Defer WebGL fragment rendering while scrolling so scroll stays locked at 60-120fps
      if (isActivelyScrolling() && !needsRender) {
        scheduleResumeAfterScroll();
        return;
      }

      const dt = Math.min(Math.max((now - lastFrameTs) / 1000, 0.001), 0.05);
      lastFrameTs = now;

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

      uTime.value += dt;
      uMouseVelocity.value.multiplyScalar(0.88);
      renderer.render(scene, camera);
      needsRender = false;

      // Keep animating ONLY while hovering, fading out, or ripples are alive
      if (isHovering || anyActiveRipple || uHover.value > 0.005) {
        animationFrameId = requestAnimationFrame(render);
      }
    };

    const spawnRipple = (x: number, y: number, amp: number) => {
      const state = rippleStates[writeIdx];
      if (!state) return;
      state.x = x;
      state.y = y;
      state.age = 0;
      state.amp = Math.max(0.15, Math.min(1.25, amp));
      writeIdx = (writeIdx + 1) % MAX_RIPPLES;
      needsRender = true;
      scheduleFrame();
    };

    try {
      scene = new THREE.Scene();
      camera = new THREE.OrthographicCamera(-0.5, 0.5, 0.5, -0.5, 0.1, 10);
      camera.position.z = 1;

      renderer = new THREE.WebGLRenderer({
        canvas,
        alpha: true,
        antialias: false,
        depth: false,
        stencil: false,
        powerPreference: "high-performance",
      });
      // Cap DPR at 1.25: visually crisp on HiDPI/Retina while cutting GPU fragment cost by 2.5-4x
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.25));

      const updateSize = () => {
        if (!container || !renderer) return;
        const rect = container.getBoundingClientRect();
        const width = Math.max(1, Math.round(rect.width || 300));
        const height = Math.max(1, Math.round(rect.height || 200));
        renderer.setSize(width, height, false);
        uResolution.value.set(width, height);
        needsRender = true;
        if (isVisible) scheduleFrame();
      };

      const loader = new THREE.TextureLoader();
      loader.load(
        src,
        (loadedTexture) => {
          if (disposed) {
            loadedTexture.dispose();
            return;
          }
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
            depthTest: false,
            depthWrite: false,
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
          if (disposed) return;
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

      let hoverTarget = 0;

      const startHoverGlow = () => {
        if (hoverTarget === 1) return;
        hoverTarget = 1;
        gsap.killTweensOf(uHover);
        gsap.to(uHover, {
          value: 1,
          duration: 0.45,
          ease: "power2.out",
          onUpdate: scheduleFrame,
        });
      };

      const handlePointerMove = (e: PointerEvent) => {
        // Ignore passive pointer sweeps caused by cards scrolling underneath a stationary cursor
        if (isActivelyScrolling()) return;

        isHovering = true;
        startHoverGlow();

        const pos = getLocalUv(e.clientX, e.clientY);
        const dx = pos.x - lastPos.x;
        const dy = pos.y - lastPos.y;
        const dist = Math.hypot(dx, dy);

        uMouse.value.set(pos.x, pos.y);
        uMouseVelocity.value.set(dx * 3.0, dy * 3.0);

        const now = performance.now();
        if (dist > 0.018 && now - lastDropTime > 55) {
          const speedAmp = Math.min(0.9, 0.28 + dist * 6.5);
          spawnRipple(pos.x, pos.y, speedAmp);
          lastDropTime = now;
          lastPos = pos;
        }
      };

      const handlePointerEnter = (e: PointerEvent) => {
        isHovering = true;
        if (isActivelyScrolling()) {
          scheduleResumeAfterScroll();
          return;
        }
        const pos = getLocalUv(e.clientX, e.clientY);
        lastPos = pos;
        uMouse.value.set(pos.x, pos.y);
        spawnRipple(pos.x, pos.y, 0.65);
        startHoverGlow();
        scheduleFrame();
      };

      const handlePointerLeave = () => {
        isHovering = false;
        hoverTarget = 0;
        gsap.killTweensOf(uHover);
        gsap.to(uHover, {
          value: 0,
          duration: 0.75,
          ease: "power2.out",
          onUpdate: scheduleFrame,
        });
        scheduleFrame();
      };

      const handlePointerDown = (e: PointerEvent) => {
        const pos = getLocalUv(e.clientX, e.clientY);
        spawnRipple(pos.x, pos.y, 1.15);
      };

      container.addEventListener("pointermove", handlePointerMove, { passive: true });
      container.addEventListener("pointerenter", handlePointerEnter, { passive: true });
      container.addEventListener("pointerleave", handlePointerLeave, { passive: true });
      container.addEventListener("pointerdown", handlePointerDown, { passive: true });

      observer = new IntersectionObserver(
        (entries) => {
          entries.forEach((entry) => {
            isVisible = entry.isIntersecting;
            if (isVisible && (needsRender || isHovering || hasActiveRipple())) {
              scheduleFrame();
            }
          });
        },
        { threshold: 0.05 },
      );
      observer.observe(container);

      return () => {
        disposed = true;
        if (animationFrameId !== null) cancelAnimationFrame(animationFrameId);
        if (resumeTimer !== null) window.clearTimeout(resumeTimer);
        resizeObserver?.disconnect();
        observer?.disconnect();

        container.removeEventListener("pointermove", handlePointerMove);
        container.removeEventListener("pointerenter", handlePointerEnter);
        container.removeEventListener("pointerleave", handlePointerLeave);
        container.removeEventListener("pointerdown", handlePointerDown);

        gsap.killTweensOf(uHover);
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
