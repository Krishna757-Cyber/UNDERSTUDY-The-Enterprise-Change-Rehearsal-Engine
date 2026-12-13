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
    return 1.0 - smoothstep(halfWidth * 0.2, halfWidth, d);
  }

  float ringCorona(float r, float target, float spread) {
    float d = (r - target) / max(spread, 0.001);
    return exp(-clamp(d * d, 0.0, 24.0));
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
    float deckMask = 1.0 - smoothstep(11.2, 16.6, r);
    if (deckMask <= 0.001) {
      gl_FragColor = vec4(voidColor, 1.0);
      return;
    }

    // Polished dark obsidian deck + radial brush grain
    float microGrain = (hash21(floor(p * 34.0)) - 0.5) * 0.0022;
    float radialAniso = 0.5 + 0.5 * cos(angle * 4.0 + r * 0.28);
    float finePlank = smoothstep(0.025, 0.0, abs(fract(r * 0.65) - 0.5)) * 0.25;

    vec3 obsidianBase =
      vec3(0.0032, 0.0056, 0.0135) +
      vec3(0.0022, 0.0038, 0.0085) * radialAniso +
      microGrain;
    obsidianBase *= (1.0 - finePlank);

    // Target-matched dual palette: Golden Amber (#FFB547 linear) + Electric Cyan (#36D9FF linear)
    vec3 goldCol = mix(vec3(0.95, 0.45, 0.06), uAccentColor, 0.25);
    vec3 cyanCol = vec3(0.06, 0.58, 0.98);

    // Modulated orbital arc highlights rotating serenely along the floor rings
    float arcModA = 0.42 + 0.58 * pow(clamp(0.5 + 0.5 * cos(angle * 2.0 - uTime * 0.18), 0.0001, 1.0), 1.8);
    float arcModB = 0.38 + 0.62 * pow(clamp(0.5 + 0.5 * sin(angle * 3.0 + uTime * 0.14), 0.0001, 1.0), 1.6);

    // Crisp luminous rings + soft wide bloom-catching coronas
    float rDaisLine = ringBand(r, 1.98, 0.042);
    float rDaisCorona = ringCorona(r, 1.98, 0.26);

    float rCompLine = ringBand(r, 2.55, 0.022);
    float rClaimLine = ringBand(r, 3.20, 0.026);

    float rWorkLine = ringBand(r, 5.20, 0.032);
    float rWorkCorona = ringCorona(r, 5.20, 0.34);

    float rPageLine = ringBand(r, 6.80, 0.024);

    float rHouseLine = ringBand(r, 9.50, 0.048);
    float rHouseCorona = ringCorona(r, 9.50, 0.55);

    // Radial azimuth spoke guides + vernier ticks
    float sectorSpoke = smoothstep(0.014, 0.002, abs(sin(angle * 6.0))) * smoothstep(2.05, 2.5, r) * (1.0 - smoothstep(9.5, 10.2, r));
    float innerTick = smoothstep(0.018, 0.002, abs(sin(angle * 24.0))) * ringBand(r, 2.25, 0.11);
    float outerTick = smoothstep(0.012, 0.002, abs(sin(angle * 18.0))) * ringBand(r, 9.88, 0.14);

    // Live gentle rotational radar sweep
    float sweepPhase = angle - uTime * 0.26;
    float sweepBeam = pow(clamp(0.5 + 0.5 * cos(sweepPhase), 0.0001, 1.0), 16.0) * smoothstep(2.1, 3.4, r) * (1.0 - smoothstep(9.4, 10.6, r));

    // Spotlight floor pools
    float centerPool = exp(-pow(clamp(r / 3.2, 0.0, 8.0), 2.0));
    vec2 keyCenter = vec2(-0.7 + sin(uTime * 0.32) * 0.35, 1.4 + cos(uTime * 0.25) * 0.3);
    float keyPool = exp(-pow(clamp(length((p - keyCenter) * vec2(0.85, 1.2)) / 4.4, 0.0, 8.0), 2.0));

    float pulseWave = uPulseProgress > 0.01
      ? ringBand(r, uPulseProgress * 12.6, 0.58) * (1.0 - clamp(uPulseProgress, 0.0, 1.0)) * 1.8
      : 0.0;

    vec3 color = obsidianBase;
    // Key spotlight pool + center core warmth
    color += mix(goldCol, uKeyColor, 0.5) * (keyPool * 0.032 * uKeyStrength + centerPool * 0.065 * uKeyStrength);

    // Golden-amber outer House & inner Dais arcs (bright enough to trigger delicate selective bloom)
    color += goldCol * (
      rHouseLine * 0.52 * arcModA +
      rHouseCorona * 0.095 * arcModA +
      rWorkLine * 0.22 * arcModB +
      rWorkCorona * 0.045 * arcModB +
      rDaisLine * 0.38
    );

    // Electric cyan inner Dais blueprint rings, Work ring fill, and azimuth spokes
    color += cyanCol * (
      rDaisLine * 0.42 +
      rDaisCorona * 0.07 +
      rCompLine * 0.34 +
      rClaimLine * 0.32 +
      rWorkLine * 0.20 * (1.0 - arcModB * 0.5) +
      rPageLine * 0.24 +
      sectorSpoke * 0.14 +
      innerTick * 0.22 +
      outerTick * 0.28 +
      sweepBeam * 0.055
    );

    color += uAccentColor * (pulseWave * 0.48 + rDaisCorona * 0.04);

    vec3 finalCol = mix(voidColor, color, deckMask);
    gl_FragColor = vec4(finalCol, 1.0);
  }
`;

export const NEBULA_SKY_VERTEX = `
  varying vec3 vDir;
  void main() {
    vDir = normalize(position);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

export const NEBULA_SKY_FRAGMENT = `
  uniform float uTime;
  varying vec3 vDir;

  float fbm(vec3 p) {
    float v = 0.0;
    float a = 0.5;
    for (int i = 0; i < 4; i++) {
      v += a * (0.5 + 0.5 * sin(p.x * 2.1 + cos(p.y * 2.5 + p.z * 1.9)));
      p = p * 1.85 + vec3(1.7, 2.3, 0.9);
      a *= 0.5;
    }
    return v;
  }

  float starHash(vec3 p) {
    p = fract(p * vec3(443.897, 441.423, 437.195));
    p += dot(p, p.yzx + 19.19);
    return fract((p.x + p.y) * p.z);
  }

  void main() {
    vec3 d = normalize(vDir);
    float skyMask = smoothstep(-0.16, 0.24, d.y);
    float bandA = fbm(d * 2.5 + vec3(uTime * 0.009, 0.0, uTime * 0.006));
    float bandB = fbm(d * 4.2 - vec3(0.0, uTime * 0.008, uTime * 0.01));
    float wispA = pow(clamp(bandA, 0.0001, 1.0), 2.1);
    float wispB = pow(clamp(bandB, 0.0001, 1.0), 3.2);

    vec3 voidBg = vec3(0.0018, 0.0024, 0.0065);
    vec3 leftViolet = vec3(0.18, 0.03, 0.44);
    vec3 rightCyan = vec3(0.02, 0.16, 0.48);
    vec3 goldDust = vec3(0.28, 0.10, 0.02);

    float lrBlend = smoothstep(-0.75, 0.75, d.x);
    vec3 nebColor = mix(leftViolet, rightCyan, lrBlend);

    // Subtle crisp starfield points
    vec3 starCell = floor(d * 190.0);
    float sVal = starHash(starCell);
    float star = smoothstep(0.992, 0.9995, sVal) * (0.45 + 0.55 * sin(uTime * 1.6 + sVal * 62.8));

    // Distant ringed planet on upper right horizon
    vec3 pDir = normalize(vec3(0.68, 0.23, -0.69));
    float pDist = length(d - pDir);
    float planet = 1.0 - smoothstep(0.048, 0.053, pDist);
    float planetShade = clamp(dot(normalize(d - pDir + vec3(0.02, 0.015, 0.0)), vec3(-0.6, 0.5, 0.6)) + 0.5, 0.1, 1.0);
    vec3 rp = d - pDir;
    float ringPlane = abs(rp.y * 2.8 - rp.x * 0.95);
    float ringRad = length(rp);
    float satRing = (1.0 - smoothstep(0.006, 0.012, ringPlane)) * smoothstep(0.058, 0.068, ringRad) * (1.0 - smoothstep(0.098, 0.112, ringRad));

    // Dark cosmic ridge silhouettes along horizon edges
    float ridgeH = 0.03 + 0.085 * fbm(vec3(d.x * 5.0, 1.2, d.z * 5.0)) * pow(clamp(abs(d.x), 0.0001, 1.0), 1.4);
    float ridgeMask = 1.0 - smoothstep(ridgeH - 0.01, ridgeH + 0.01, d.y);

    vec3 col = voidBg + nebColor * (wispA * 0.68 + wispB * 0.45) * skyMask;
    col += goldDust * wispB * (1.0 - skyMask * 0.4) * 0.35;
    col += vec3(0.75, 0.88, 1.0) * star * skyMask * 0.72;
    col += vec3(0.18, 0.42, 0.85) * planet * planetShade * 0.55;
    col += vec3(0.32, 0.66, 0.98) * satRing * 0.38;
    col = mix(col, voidBg * 0.7 + vec3(0.008, 0.014, 0.038) * wispB, ridgeMask * 0.82 * step(d.y, 0.16));

    gl_FragColor = vec4(col, 1.0);
  }
`;

export const TRUSS_RING_VERTEX = `
  varying vec3 vLocalPos;
  varying vec3 vNormalDir;
  void main() {
    vLocalPos = position;
    vNormalDir = normalize(normalMatrix * normal);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

export const TRUSS_RING_FRAGMENT = `
  uniform float uTime;
  varying vec3 vLocalPos;
  varying vec3 vNormalDir;
  void main() {
    float ang = atan(vLocalPos.y, vLocalPos.x);
    float wave = 0.5 + 0.5 * sin(ang * 2.0 + uTime * 0.45);
    vec3 cyanCol = vec3(0.18, 0.84, 1.0);
    vec3 violetCol = vec3(0.68, 0.34, 1.0);
    vec3 base = mix(cyanCol, violetCol, wave);
    float rim = 0.55 + 0.45 * abs(vNormalDir.z);
    float pulse = 0.92 + 0.16 * sin(ang * 6.0 - uTime * 1.4);
    gl_FragColor = vec4(base * (1.28 * rim * pulse), 1.0);
  }
`;

export const HOLO_PANEL_VERTEX = `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

export const HOLO_PANEL_FRAGMENT = `
  uniform float uTime;
  uniform float uTint;
  varying vec2 vUv;
  void main() {
    vec2 uv = vUv;
    float edgeX = smoothstep(0.0, 0.035, uv.x) * (1.0 - smoothstep(0.965, 1.0, uv.x));
    float edgeY = smoothstep(0.0, 0.05, uv.y) * (1.0 - smoothstep(0.95, 1.0, uv.y));
    float frame = (1.0 - edgeX * edgeY);

    // Subtle animated spectral bars inside holographic window
    float cols = 12.0;
    float cid = floor(uv.x * cols);
    float colFrac = fract(uv.x * cols);
    float barH = 0.18 + 0.48 * fract(sin(cid * 12.9898 + uTint * 7.1) * 43758.5453) * (0.75 + 0.25 * sin(uTime * 1.3 + cid));
    float inBar = step(0.22, colFrac) * step(colFrac, 0.78) * step(0.16, uv.y) * step(uv.y, 0.16 + barH);

    // Header bar
    float headerBar = step(0.84, uv.y) * step(uv.y, 0.90) * step(0.08, uv.x) * step(uv.x, 0.62);
    float scan = 0.85 + 0.15 * sin(uv.y * 85.0 - uTime * 2.0);

    vec3 tintCol = mix(vec3(0.22, 0.82, 1.0), vec3(0.65, 0.45, 1.0), uTint);
    vec3 bg = vec3(0.02, 0.04, 0.10) * 0.55;
    vec3 col = bg + tintCol * (frame * 0.85 + inBar * 0.52 + headerBar * 0.45) * scan;
    float alpha = clamp(0.16 + frame * 0.48 + inBar * 0.36 + headerBar * 0.32, 0.0, 0.68);
    gl_FragColor = vec4(col, alpha);
  }
`;

export const FLOOR_GLOW_PAD_VERTEX = `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

export const FLOOR_GLOW_PAD_FRAGMENT = `
  uniform vec3 uColor;
  uniform float uIntensity;
  uniform float uTime;
  varying vec2 vUv;
  void main() {
    float d = length(vUv - vec2(0.5)) * 2.0;
    float coreGlow = exp(-clamp(d * d * 5.2, 0.0, 20.0));
    float ring = exp(-pow(clamp((d - 0.62) / 0.14, -4.0, 4.0), 2.0)) * 0.55;
    float pulse = 0.88 + 0.12 * sin(uTime * 2.2);
    float edgeFade = 1.0 - smoothstep(0.65, 1.0, d);
    float alpha = (coreGlow * 0.42 + ring) * edgeFade * uIntensity * pulse;
    gl_FragColor = vec4(uColor * 1.4, clamp(alpha, 0.0, 0.72));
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
    float alpha = fresnel * topCap * lengthFalloff * uIntensity * mist * 0.26;
    gl_FragColor = vec4(uColor, clamp(alpha, 0.0, 0.36));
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
