import * as THREE from "three";

export const MAX_RIPPLES = 10;

export const LiquidImageShader = {
  uniforms: {
    uTexture: { value: null },
    uTime: { value: 0 },
    uStrength: { value: 0.7 },
    uHoverStrength: { value: 1.0 },
    uRippleStrength: { value: 1.0 },
    uMouse: { value: new THREE.Vector2(0.5, 0.5) },
    uMouseVelocity: { value: new THREE.Vector2(0, 0) },
    uHover: { value: 0 },
    uResolution: { value: new THREE.Vector2(1, 1) },
    uRipples: {
      value: Array.from(
        { length: MAX_RIPPLES },
        () => new THREE.Vector4(0.5, 0.5, 99.0, 0.0),
      ),
    },
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;

    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: /* glsl */ `
    #define MAX_RIPPLES 10

    uniform sampler2D uTexture;
    uniform float uTime;
    uniform float uStrength;
    uniform float uHoverStrength;
    uniform float uRippleStrength;
    uniform vec2 uMouse;
    uniform vec2 uMouseVelocity;
    uniform float uHover;
    uniform vec2 uResolution;
    uniform vec4 uRipples[MAX_RIPPLES];

    varying vec2 vUv;

    // Fast 2D Simplex Noise — gently bends wave fronts (called only ONCE per pixel for silky 60fps)
    vec3 permute(vec3 x) { return mod(((x * 34.0) + 1.0) * x, 289.0); }

    float snoise(vec2 v) {
      const vec4 C = vec4(
        0.211324865405187, 0.366025403784439,
        -0.577350269189626, 0.024390243902439
      );
      vec2 i = floor(v + dot(v, C.yy));
      vec2 x0 = v - i + dot(i, C.xx);
      vec2 i1 = (x0.x > x0.y) ? vec2(1.0, 0.0) : vec2(0.0, 1.0);
      vec4 x12 = x0.xyxy + C.xxzz;
      x12.xy -= i1;
      i = mod(i, 289.0);
      vec3 p = permute(
        permute(i.y + vec3(0.0, i1.y, 1.0)) + i.x + vec3(0.0, i1.x, 1.0)
      );
      vec3 m = max(
        0.5 - vec3(dot(x0, x0), dot(x12.xy, x12.xy), dot(x12.zw, x12.zw)),
        0.0
      );
      m = m * m;
      m = m * m;
      vec3 x = 2.0 * fract(p * C.www) - 1.0;
      vec3 h = abs(x) - 0.5;
      vec3 ox = floor(x + 0.5);
      vec3 a0 = x - ox;
      m *= 1.79284291400159 - 0.85373472095314 * (a0 * a0 + h * h);
      vec3 g;
      g.x = a0.x * x0.x + h.x * x0.y;
      g.yz = a0.yz * x12.xz + h.yz * x12.yw;
      return 130.0 * dot(m, g);
    }

    // Crystal-clear water ripple heightfield (zero gelatin blobs, zero hard circles)
    float waterHeight(vec2 p, vec2 asp, float organicOffset) {
      float h = 0.0;

      for (int i = 0; i < MAX_RIPPLES; i++) {
        vec4 r = uRipples[i];
        float age = r.z;
        float amp = r.w;
        if (amp <= 0.002 || age > 2.8) continue;

        vec2 center = r.xy * asp;
        vec2 diff = p - center;
        float dist = length(diff);

        // Smooth outward travelling wave front with gentle organic bend
        float waveRadius = age * 0.36;
        float ringDist = (dist + organicOffset * 0.012) - waveRadius;

        // Soft wide Gaussian packet envelope — smooth clear water crests, never sharp plastic ridges
        float spread = 0.062 + age * 0.075;
        float envelope = exp(-(ringDist * ringDist) / (2.0 * spread * spread));

        float fadeIn = smoothstep(0.0, 0.07, age);
        float fadeOut = exp(-age * 1.55);

        // Broad natural water frequency (keeps text readable & smooth, never melted)
        float wave = sin(ringDist * 30.0 - age * 4.2);

        h += wave * envelope * fadeIn * fadeOut * amp;
      }

      return h;
    }

    void main() {
      vec2 uv = vUv;
      vec2 asp = vec2(uResolution.x / max(uResolution.y, 1.0), 1.0);
      vec2 p = uv * asp;

      // Pin borders cleanly so card edges stay razor-sharp
      float edgeX = smoothstep(0.0, 0.05, uv.x) * smoothstep(1.0, 0.95, uv.x);
      float edgeY = smoothstep(0.0, 0.05, uv.y) * smoothstep(1.0, 0.95, uv.y);
      float edgeFactor = edgeX * edgeY;

      // Single fast noise sample gently bends wave fronts without warping idle water
      float organicOffset = snoise(p * 3.2 + vec2(uTime * 0.22, -uTime * 0.18));

      // Real surface normal via finite differences
      float eps = 0.009;
      float hC = waterHeight(p, asp, organicOffset);
      float hX = waterHeight(p + vec2(eps, 0.0), asp, organicOffset);
      float hY = waterHeight(p + vec2(0.0, eps), asp, organicOffset);
      vec2 grad = vec2(hX - hC, hY - hC) / eps;

      // Clean, restrained refraction (crystal-clear water, zero torn text or waxy lumps)
      float amp = 0.00042 * uStrength * uRippleStrength;
      vec2 refractOffset = clamp(grad * amp * edgeFactor, vec2(-0.0095), vec2(0.0095));
      vec2 distortedUv = clamp(uv + refractOffset, vec2(0.001), vec2(0.999));

      // Barely-there jewel dispersion along wave direction (no harsh orange/blue text fringes)
      vec2 disp = refractOffset * 0.075;
      float r = texture2D(uTexture, clamp(distortedUv + disp, vec2(0.001), vec2(0.999))).r;
      float g = texture2D(uTexture, distortedUv).g;
      float b = texture2D(uTexture, clamp(distortedUv - disp, vec2(0.001), vec2(0.999))).b;
      float a = texture2D(uTexture, distortedUv).a;
      vec3 color = vec3(r, g, b);

      // Subtle, realistic clear-water specular glint (no milky white plastic wrap over bright UI)
      vec3 normal = normalize(vec3(-grad.x * 0.022 * edgeFactor, -grad.y * 0.022 * edgeFactor, 1.0));
      vec3 lightDir = normalize(vec3(0.3, 0.45, 0.85));
      vec3 halfVec = normalize(lightDir + vec3(0.0, 0.0, 1.0));

      float waveEnergy = clamp(length(grad) * 0.02 * edgeFactor, 0.0, 1.0);
      float spec = pow(max(dot(normal, halfVec), 0.0), 64.0) * 0.14 * waveEnergy;
      float trough = clamp(-hC * 0.028 * edgeFactor, 0.0, 0.028);

      color = color * (1.0 - trough) + vec3(0.95, 0.98, 1.0) * spec;

      gl_FragColor = vec4(color, a);
    }
  `,
};
