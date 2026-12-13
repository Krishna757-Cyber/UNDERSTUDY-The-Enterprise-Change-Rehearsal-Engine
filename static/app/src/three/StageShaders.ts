export const STAGE_FLOOR_VERTEX = `
  varying vec3 vWorldPos;
  varying vec2 vUv;
  void main() {
    vUv = uv;
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vWorldPos = wp.xyz;
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

export const STAGE_FLOOR_FRAGMENT = `
  uniform float uTime;
  uniform vec3 uKeyColor;
  uniform vec3 uAccentColor;
  uniform float uKeyStrength;
  uniform float uPulseProgress;
  varying vec3 vWorldPos;
  varying vec2 vUv;

  float ringBand(float r, float target, float halfWidth) {
    float d = abs(r - target);
    return 1.0 - smoothstep(halfWidth * 0.25, halfWidth, d);
  }

  float hash21(vec2 p) {
    vec2 q = fract(p * vec2(123.34, 456.21));
    q += dot(q, q + 45.32);
    return fract(q.x * q.y);
  }

  void main() {
    vec2 p = vWorldPos.xz;
    float r = length(p);
    float angle = atan(p.y, p.x);

    // Exact linear-space #05070C so outer deck blends invisibly into scene background
    vec3 voidColor = vec3(0.0015, 0.0023, 0.0056);
    float deckMask = 1.0 - smoothstep(10.6, 15.8, r);
    if (deckMask <= 0.001) {
      gl_FragColor = vec4(voidColor, 1.0);
      return;
    }

    // Brushed obsidian surface planks & radial micro-anisotropy (true linear values)
    float plankY = smoothstep(0.032, 0.0, abs(fract(p.y * 0.52) - 0.5));
    float plankX = smoothstep(0.022, 0.0, abs(fract(p.x * 0.26 + floor(p.y * 0.52) * 0.37) - 0.5));
    float seam = max(plankY * 0.65, plankX * 0.45) * (1.0 - smoothstep(7.8, 13.0, r));
    float microGrain = (hash21(floor(p * 30.0)) - 0.5) * 0.003;
    float radialSheen = 0.5 + 0.5 * cos(angle * 4.0 + r * 0.35);

    vec3 obsidianBase =
      vec3(0.0045, 0.0072, 0.0155) +
      vec3(0.0024, 0.0042, 0.0085) * radialSheen +
      microGrain;
    obsidianBase = mix(obsidianBase, vec3(0.0018, 0.0032, 0.0070), seam * 0.65);

    // Precision backstage cue-plot rings matching layout.ts radii
    float rDais = ringBand(r, 1.95, 0.042);
    float rClaim = ringBand(r, 3.20, 0.030);
    float rWork = ringBand(r, 5.20, 0.028);
    float rPage = ringBand(r, 6.80, 0.028);
    float rWing = ringBand(r, 7.40, 0.022) * smoothstep(0.25, 0.85, abs(sin(angle)));
    float rHouse = ringBand(r, 9.50, 0.038);

    float plotLines = clamp(rDais * 0.95 + rClaim * 0.65 + rWork * 0.58 + rPage * 0.55 + rWing * 0.4 + rHouse * 0.82, 0.0, 1.0);

    // 12 azimuth spokes + outer front-house degree ticks
    float sectorSpoke = smoothstep(0.015, 0.002, abs(sin(angle * 6.0))) * smoothstep(2.05, 2.5, r) * (1.0 - smoothstep(9.5, 10.2, r));
    float degreeTick = smoothstep(0.012, 0.002, abs(sin(angle * 18.0))) * ringBand(r, 9.85, 0.14);

    // Spotlight floor pools (linear intensities)
    float centerPool = exp(-pow(clamp(r / 3.4, 0.0, 8.0), 2.0));
    float keyPool = exp(-pow(clamp(length(p - vec2(-0.5, 1.4)) / 5.4, 0.0, 8.0), 2.0));

    // LIGHTS_UP outward wavefront pulse
    float pulseWave = uPulseProgress > 0.01
      ? ringBand(r, uPulseProgress * 12.2, 0.55) * (1.0 - clamp(uPulseProgress, 0.0, 1.0)) * 1.4
      : 0.0;

    vec3 steelLineColor = mix(vec3(0.035, 0.075, 0.145), uAccentColor * 0.25, 0.42);
    vec3 color = obsidianBase;
    color += uKeyColor * (keyPool * 0.022 * uKeyStrength + centerPool * 0.032 * uKeyStrength);
    color += uAccentColor * (rDais * 0.18 + centerPool * 0.018);
    color = mix(color, steelLineColor, plotLines * 0.82);
    color += steelLineColor * (sectorSpoke * 0.28 + degreeTick * 0.42);
    color += uAccentColor * pulseWave * 0.35;

    float specSheen = exp(-pow(clamp(r / 4.4, 0.0, 8.0), 2.0)) * (0.008 + 0.005 * sin(uTime * 0.4 + r));
    color += mix(uKeyColor, vec3(0.55, 0.72, 1.0), 0.35) * specSheen;

    vec3 finalCol = mix(voidColor, color, deckMask);
    gl_FragColor = vec4(finalCol, 1.0);
  }
`;

export const SPOT_CONE_VERTEX = `
  varying vec2 vUv;
  varying vec3 vViewNormal;
  varying vec3 vViewPos;
  void main() {
    vUv = uv;
    vViewNormal = normalize(normalMatrix * normal);
    vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
    vViewPos = -mvPos.xyz;
    gl_Position = projectionMatrix * mvPos;
  }
`;

export const SPOT_CONE_FRAGMENT = `
  uniform vec3 uColor;
  uniform float uIntensity;
  uniform float uTime;
  varying vec2 vUv;
  varying vec3 vViewNormal;
  varying vec3 vViewPos;
  void main() {
    vec3 n = normalize(vViewNormal);
    vec3 v = normalize(vViewPos);
    float fresnel = pow(clamp(abs(dot(n, v)), 0.0001, 1.0), 1.35);
    float topCap = smoothstep(1.0, 0.96, vUv.y);
    float lengthFalloff = pow(clamp(vUv.y, 0.0001, 1.0), 1.55) * smoothstep(0.02, 0.28, vUv.y);
    float mist = 0.88 + 0.12 * sin(vUv.y * 12.0 - uTime * 0.75 + vUv.x * 12.56);
    float alpha = fresnel * topCap * lengthFalloff * uIntensity * mist * 0.18;
    gl_FragColor = vec4(uColor, clamp(alpha, 0.0, 0.28));
  }
`;

export const GHOST_SCANLINE_VERTEX = `
  varying vec3 vPos;
  varying vec3 vNormal;
  varying vec3 vViewDir;
  void main() {
    vPos = position;
    vNormal = normalize(normalMatrix * normal);
    vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
    vViewDir = normalize(-mvPos.xyz);
    gl_Position = projectionMatrix * mvPos;
  }
`;

export const GHOST_SCANLINE_FRAGMENT = `
  uniform float uTime;
  uniform vec3 uColor;
  varying vec3 vPos;
  varying vec3 vNormal;
  varying vec3 vViewDir;
  void main() {
    float scan = 0.5 + 0.5 * sin(vPos.y * 20.0 - uTime * 3.8);
    float breath = 0.72 + 0.28 * sin(uTime * 3.77); // ~0.6 Hz
    float rim = pow(clamp(1.0 - abs(dot(normalize(vNormal), normalize(vViewDir))), 0.0001, 1.0), 1.8);
    float alpha = (0.14 + 0.24 * scan + 0.30 * rim) * breath;
    gl_FragColor = vec4(uColor, clamp(alpha, 0.06, 0.62));
  }
`;
