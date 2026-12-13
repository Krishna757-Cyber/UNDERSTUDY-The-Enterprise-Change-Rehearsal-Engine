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
    return 1.0 - smoothstep(halfWidth * 0.22, halfWidth, d);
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

    // Exact linear #05070C outer background match
    vec3 voidColor = vec3(0.0015, 0.0023, 0.0056);
    float deckMask = 1.0 - smoothstep(10.8, 16.4, r);
    if (deckMask <= 0.001) {
      gl_FragColor = vec4(voidColor, 1.0);
      return;
    }

    // Brushed obsidian plank decking + concentric architectural polish
    float plankY = smoothstep(0.028, 0.0, abs(fract(p.y * 0.56) - 0.5));
    float plankX = smoothstep(0.020, 0.0, abs(fract(p.x * 0.28 + floor(p.y * 0.56) * 0.37) - 0.5));
    float seam = max(plankY * 0.65, plankX * 0.45) * (1.0 - smoothstep(8.2, 13.5, r));
    float microGrain = (hash21(floor(p * 34.0)) - 0.5) * 0.0028;
    float radialAniso = 0.5 + 0.5 * cos(angle * 4.0 + r * 0.28);
    float brushSheen = 0.5 + 0.5 * sin(r * 18.0 + angle * 2.0);

    vec3 obsidianBase =
      vec3(0.0040, 0.0066, 0.0145) +
      vec3(0.0026, 0.0044, 0.0092) * radialAniso +
      vec3(0.0008, 0.0014, 0.0032) * brushSheen +
      microGrain;
    obsidianBase = mix(obsidianBase, vec3(0.0016, 0.0028, 0.0064), seam * 0.72);

    // Precision plot rings (1.98 Dais, 2.28 Compass, 3.20 Claims, 5.20 Work, 6.80 Pages, 7.40 Wings, 9.50 House)
    float rDais = ringBand(r, 1.98, 0.044);
    float rCompass = ringBand(r, 2.28, 0.018);
    float rClaim = ringBand(r, 3.20, 0.030);
    float rWork = ringBand(r, 5.20, 0.026);
    float rPage = ringBand(r, 6.80, 0.026);
    float rWing = ringBand(r, 7.40, 0.022) * smoothstep(0.25, 0.85, abs(sin(angle)));
    float rHouse = ringBand(r, 9.50, 0.040);

    float plotLines = clamp(
      rDais * 1.0 + rCompass * 0.55 + rClaim * 0.68 + rWork * 0.58 + rPage * 0.55 + rWing * 0.42 + rHouse * 0.88,
      0.0,
      1.0
    );

    // Radial azimuth rigging spokes & vernier degree ticks
    float sectorSpoke = smoothstep(0.014, 0.002, abs(sin(angle * 6.0))) * smoothstep(2.05, 2.5, r) * (1.0 - smoothstep(9.5, 10.2, r));
    float innerTick = smoothstep(0.018, 0.002, abs(sin(angle * 24.0))) * ringBand(r, 2.15, 0.11);
    float outerTick = smoothstep(0.012, 0.002, abs(sin(angle * 18.0))) * ringBand(r, 9.88, 0.14);

    // Live gentle rotational cue radar sweep across rings
    float sweepPhase = angle - uTime * 0.24;
    float sweepBeam = pow(clamp(0.5 + 0.5 * cos(sweepPhase), 0.0001, 1.0), 14.0) * smoothstep(2.1, 3.4, r) * (1.0 - smoothstep(9.4, 10.6, r));

    // Animated key & rim floor pools (subtle breathing motion)
    vec2 keyCenter = vec2(-0.8 + sin(uTime * 0.35) * 0.45, 1.6 + cos(uTime * 0.28) * 0.35);
    float centerPool = exp(-pow(clamp(r / 3.3, 0.0, 8.0), 2.0));
    float keyPool = exp(-pow(clamp(length((p - keyCenter) * vec2(0.85, 1.25)) / 4.6, 0.0, 8.0), 2.0));
    float rimPool = exp(-pow(clamp(length((p - vec2(1.1, -1.2)) * vec2(1.1, 0.85)) / 4.2, 0.0, 8.0), 2.0));

    float ringReflection =
      ringBand(r, 3.20, 0.38) * 0.016 +
      ringBand(r, 5.20, 0.34) * 0.010 +
      ringBand(r, 9.50, 0.52) * 0.018;

    float pulseWave = uPulseProgress > 0.01
      ? ringBand(r, uPulseProgress * 12.6, 0.58) * (1.0 - clamp(uPulseProgress, 0.0, 1.0)) * 1.6
      : 0.0;

    vec3 steelLineColor = mix(vec3(0.042, 0.088, 0.175), uAccentColor * 0.32, 0.45);
    vec3 color = obsidianBase;
    color += uKeyColor * (keyPool * 0.026 * uKeyStrength + centerPool * 0.038 * uKeyStrength);
    color += vec3(0.022, 0.048, 0.105) * rimPool * 0.34;
    color += uAccentColor * (rDais * 0.24 + centerPool * 0.024 + ringReflection + sweepBeam * 0.028);
    color = mix(color, steelLineColor, plotLines * 0.86);
    color += steelLineColor * (sectorSpoke * 0.34 + innerTick * 0.44 + outerTick * 0.5);
    color += uAccentColor * pulseWave * 0.4;

    float floorSpec = exp(-pow(clamp(r / 4.5, 0.0, 8.0), 2.0)) * (0.011 + 0.006 * sin(uTime * 0.45 + r));
    color += mix(uKeyColor, vec3(0.65, 0.80, 1.0), 0.38) * floorSpec;

    vec3 finalCol = mix(voidColor, color, deckMask);
    gl_FragColor = vec4(finalCol, 1.0);
  }
`;

export const STAGE_HAZE_VERTEX = `
  varying vec2 vWorldXZ;
  void main() {
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vWorldXZ = wp.xz;
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

export const STAGE_HAZE_FRAGMENT = `
  uniform vec3 uColor;
  uniform float uTime;
  varying vec2 vWorldXZ;
  void main() {
    float r = length(vWorldXZ);
    float innerFade = smoothstep(1.35, 2.35, r);
    float outerFade = 1.0 - smoothstep(3.0, 8.6, r);
    float angle = atan(vWorldXZ.y, vWorldXZ.x);
    float drift = 0.82 + 0.18 * sin(angle * 3.0 + uTime * 0.42 + r * 0.9);
    float alpha = innerFade * outerFade * drift * 0.10;
    gl_FragColor = vec4(uColor, clamp(alpha, 0.0, 0.14));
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
    float fresnel = pow(clamp(abs(dot(n, v)), 0.0001, 1.0), 1.32);
    float topCap = smoothstep(1.0, 0.955, vUv.y);
    float lengthFalloff = pow(clamp(vUv.y, 0.0001, 1.0), 1.48) * smoothstep(0.02, 0.28, vUv.y);
    float mist = 0.86 + 0.14 * sin(vUv.y * 11.0 - uTime * 0.85 + vUv.x * 12.56);
    float alpha = fresnel * topCap * lengthFalloff * uIntensity * mist * 0.22;
    gl_FragColor = vec4(uColor, clamp(alpha, 0.0, 0.32));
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
    float scan = 0.5 + 0.5 * sin(vPos.y * 22.0 - uTime * 3.8);
    float breath = 0.72 + 0.28 * sin(uTime * 3.77); // ~0.6 Hz
    float rim = pow(clamp(1.0 - abs(dot(normalize(vNormal), normalize(vViewDir))), 0.0001, 1.0), 1.75);
    float alpha = (0.14 + 0.26 * scan + 0.34 * rim) * breath;
    gl_FragColor = vec4(uColor, clamp(alpha, 0.06, 0.66));
  }
`;
