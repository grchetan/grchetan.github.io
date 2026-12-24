import * as THREE from "three";

export const MAX_RIPPLES = 16;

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
    #define MAX_RIPPLES 16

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

    // 2D Simplex Noise — gently bends wave fronts so ripples feel organic, never sterile circles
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

    // Physical-style water heightfield: organic expanding wave packets + natural interference
    float waterHeight(vec2 p, vec2 asp, vec2 nWarp, float ambientFlow) {
      float h = 0.0;

      for (int i = 0; i < MAX_RIPPLES; i++) {
        vec4 r = uRipples[i];
        float age = r.z;
        float amp = r.w;
        if (amp <= 0.002 || age > 3.2) continue;

        vec2 center = r.xy * asp;
        vec2 diff = (p + nWarp * 0.022) - center;
        float dist = length(diff);

        // Travelling wave front speed with gentle natural damping
        float waveRadius = age * 0.34;
        float ringDist = dist - waveRadius;

        // Soft Gaussian packet envelope (multiple smooth crests, NO hard ring edge)
        float spread = 0.045 + age * 0.065;
        float envelope = exp(-(ringDist * ringDist) / (2.0 * spread * spread));

        // Natural exponential time fade + soft ramp-in at t=0 so drops never pop
        float fadeIn = smoothstep(0.0, 0.08, age);
        float fadeOut = exp(-age * 1.48);

        // Subtle organic phase modulation breaks perfect geometric circles (safe at dist=0)
        float angle = dist > 0.0001 ? atan(diff.y, diff.x) : 0.0;
        float asym = 1.0 + 0.16 * sin(angle * 3.0 + age * 1.8 + float(i) * 1.7);
        float wave = sin(ringDist * 46.0 - age * 5.2);

        h += wave * envelope * fadeIn * fadeOut * amp * asym;
      }

      // Soft ambient surface shimmer only while hovering (zero hard circular mask)
      h += ambientFlow * 0.16 * uHover;

      return h;
    }

    void main() {
      vec2 uv = vUv;
      vec2 asp = vec2(uResolution.x / max(uResolution.y, 1.0), 1.0);
      vec2 p = uv * asp;

      // Pin borders cleanly so frame edges never warp or tear
      float edgeX = smoothstep(0.0, 0.055, uv.x) * smoothstep(1.0, 0.945, uv.x);
      float edgeY = smoothstep(0.0, 0.055, uv.y) * smoothstep(1.0, 0.945, uv.y);
      float edgeFactor = edgeX * edgeY;

      // Organic domain warp computed once per pixel (fast on GPU & eliminates robotic circles)
      float n1 = snoise(p * 3.6 + vec2(uTime * 0.28, -uTime * 0.22));
      float n2 = snoise(p * 6.4 - vec2(uTime * 0.34, uTime * 0.27));
      vec2 nWarp = vec2(n1, n2);
      float ambientFlow = snoise(p * 4.5 + nWarp * 0.45 + vec2(uTime * 0.25, uTime * 0.18));

      // Real surface normal via finite differences of the heightfield
      float eps = 0.008;
      float hC = waterHeight(p, asp, nWarp, ambientFlow);
      float hX = waterHeight(p + vec2(eps, 0.0), asp, nWarp, ambientFlow);
      float hY = waterHeight(p + vec2(0.0, eps), asp, nWarp, ambientFlow);
      vec2 grad = vec2(hX - hC, hY - hC) / eps;

      // Gentle, realistic refraction amplitude (smooth fluid bend, zero torn text)
      float amp = 0.00055 * uStrength * uRippleStrength;
      vec2 refractOffset = clamp(grad * amp * edgeFactor, vec2(-0.016), vec2(0.016));
      vec2 distortedUv = clamp(uv + refractOffset, vec2(0.001), vec2(0.999));

      // Subtle liquid chromatic dispersion strictly along the refraction direction
      vec2 disp = refractOffset * 0.12;
      float r = texture2D(uTexture, clamp(distortedUv + disp, vec2(0.001), vec2(0.999))).r;
      float g = texture2D(uTexture, distortedUv).g;
      float b = texture2D(uTexture, clamp(distortedUv - disp, vec2(0.001), vec2(0.999))).b;
      float a = texture2D(uTexture, distortedUv).a;
      vec3 color = vec3(r, g, b);

      // Physical specular sunlight glint across moving wave crests (makes water read as REAL liquid)
      vec3 normal = normalize(vec3(-grad.x * 0.035 * edgeFactor, -grad.y * 0.035 * edgeFactor, 1.0));
      vec3 lightDir1 = normalize(vec3(0.32, 0.48, 0.82));
      vec3 lightDir2 = normalize(vec3(-0.38, -0.22, 0.90));
      vec3 viewDir = vec3(0.0, 0.0, 1.0);

      float waveEnergy = clamp(length(grad) * 0.028 * edgeFactor, 0.0, 1.0);
      float spec1 = pow(max(dot(normal, normalize(lightDir1 + viewDir)), 0.0), 48.0);
      float spec2 = pow(max(dot(normal, normalize(lightDir2 + viewDir)), 0.0), 22.0);
      float highlight = (spec1 * 0.28 + spec2 * 0.08) * waveEnergy;

      // Crisp micro-shadow inside wave troughs for 3D depth without darkening the whole image
      float trough = clamp(-hC * 0.055 * edgeFactor, 0.0, 0.045);
      color = color * (1.0 - trough) + vec3(0.94, 0.97, 1.0) * highlight;

      gl_FragColor = vec4(color, a);
    }
  `,
};
