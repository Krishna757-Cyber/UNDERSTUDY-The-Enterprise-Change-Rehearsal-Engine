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

    float deckMask = 1.0 - smoothstep(10.4, 12.8, r);
    if (deckMask <= 0.002) {
      discard;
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
    vec3 goldCol = mix(vec3(1.0, 0.48, 0.06), uAccentColor, 0.22);
    vec3 cyanCol = vec3(0.08, 0.72, 1.0);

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
      rHouseLine * 1.24 * arcModA +
      rHouseCorona * 0.26 * arcModA +
      rWorkLine * 0.82 * arcModB +
      rWorkCorona * 0.18 * arcModB +
      rDaisLine * 1.18 +
      rClaimLine * 0.48 +
      sectorSpoke * 0.18
    );

    // Electric cyan inner Dais blueprint rings, Work ring fill, and azimuth spokes
    color += cyanCol * (
      rDaisLine * 0.78 +
      rDaisCorona * 0.16 +
      rCompLine * 0.72 +
      rClaimLine * 0.66 +
      rWorkLine * 0.42 * (1.0 - arcModB * 0.45) +
      rPageLine * 0.52 +
      sectorSpoke * 0.26 +
      innerTick * 0.36 +
      outerTick * 0.44 +
      sweepBeam * 0.09
    );

    color += uAccentColor * (pulseWave * 0.48 + rDaisCorona * 0.04);

    float rimBevel = exp(-pow(clamp((r - 10.45) / 0.14, -4.0, 4.0), 2.0));
    vec3 bezelCol = mix(goldCol, cyanCol, 0.5 + 0.5 * sin(angle * 2.0 - uTime * 0.15));
    color += bezelCol * rimBevel * 0.46;
    gl_FragColor = vec4(color, deckMask);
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

  float hash31(vec3 p) {
    p = fract(p * vec3(443.897, 441.423, 437.195));
    p += dot(p, p.yzx + 19.19);
    return fract((p.x + p.y) * p.z);
  }

  float noise3(vec3 p) {
    vec3 i = floor(p);
    vec3 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    float n000 = hash31(i + vec3(0.0, 0.0, 0.0));
    float n100 = hash31(i + vec3(1.0, 0.0, 0.0));
    float n010 = hash31(i + vec3(0.0, 1.0, 0.0));
    float n110 = hash31(i + vec3(1.0, 1.0, 0.0));
    float n001 = hash31(i + vec3(0.0, 0.0, 1.0));
    float n101 = hash31(i + vec3(1.0, 0.0, 1.0));
    float n011 = hash31(i + vec3(0.0, 1.0, 1.0));
    float n111 = hash31(i + vec3(1.0, 1.0, 1.0));
    float nx00 = mix(n000, n100, f.x);
    float nx10 = mix(n010, n110, f.x);
    float nx01 = mix(n001, n101, f.x);
    float nx11 = mix(n011, n111, f.x);
    return mix(mix(nx00, nx10, f.y), mix(nx01, nx11, f.y), f.z);
  }

  float fbmNeb(vec3 p) {
    float v = 0.0;
    float amp = 0.52;
    for (int i = 0; i < 4; i++) {
      v += amp * noise3(p);
      p = p * 2.05 + vec3(3.1, 1.7, 2.3);
      amp *= 0.5;
    }
    return v;
  }

  float pinpointStars(vec3 d, float scale, float densityThresh, float twinkleTime) {
    vec3 sp = d * scale;
    vec3 cell = floor(sp);
    vec3 f = fract(sp) - 0.5;
    float h = hash31(cell);
    float exists = step(densityThresh, h);
    vec3 jitter = vec3(hash31(cell + 7.1), hash31(cell + 13.7), hash31(cell + 29.3)) * 0.42 - 0.21;
    float dist = length(f - jitter);
    float disc = 1.0 - smoothstep(0.04, 0.24, dist);
    float twinkle = 0.6 + 0.4 * sin(twinkleTime * 1.8 + h * 62.83);
    return exists * disc * twinkle;
  }

  void main() {
    vec3 d = normalize(vDir);
    float skyMask = smoothstep(-0.18, 0.06, d.y);

    // Domain-warped cosmic nebula clouds over deep midnight cosmos
    vec3 p = d * 2.9 + vec3(uTime * 0.005, 0.0, uTime * 0.004);
    vec3 q = vec3(
      fbmNeb(p),
      fbmNeb(p + vec3(5.2, 1.3, 2.8)),
      fbmNeb(p + vec3(1.7, 9.2, 4.1))
    );
    float cloudMain = fbmNeb(p + 2.05 * q);
    float cloudFine = fbmNeb(p * 2.5 - 1.45 * q);

    float wisp = pow(clamp(cloudMain * 1.05 - 0.22, 0.0001, 1.0), 2.15);
    float filament = pow(clamp(1.0 - abs(cloudFine * 2.0 - 1.0), 0.0001, 1.0), 3.4);

    vec3 deepCosmos = vec3(0.0018, 0.0025, 0.0095);
    vec3 amethystNeb = vec3(0.32, 0.045, 0.72);
    vec3 coralRift = vec3(0.82, 0.22, 0.16);
    vec3 sapphireCyan = vec3(0.025, 0.28, 0.78);
    vec3 tealGlow = vec3(0.05, 0.58, 0.96);

    float leftWeight = smoothstep(0.35, -0.75, d.x);
    float rightWeight = smoothstep(-0.35, 0.75, d.x);
    float horizonGlow = exp(-pow(clamp((d.y + 0.01) / 0.11, -5.0, 5.0), 2.0));

    vec3 nebulaCol = deepCosmos;
    nebulaCol += amethystNeb * wisp * (0.02 + 0.05 * leftWeight);
    nebulaCol += sapphireCyan * wisp * (0.02 + 0.05 * rightWeight);

    // Circular pinpoint star clusters (zero square artifacts)
    float s1 = pinpointStars(d, 130.0, 0.975, uTime);
    float s2 = pinpointStars(d, 64.0, 0.991, uTime * 0.7);

    // Crisp Saturn Ringed Planet in upper-right clear cosmic sky above mountain ridge
    vec3 pDir = normalize(vec3(0.45, 0.036, -0.892));
    float pDist = length(d - pDir);
    float planetDisc = 1.0 - smoothstep(0.044, 0.048, pDist);
    vec3 pNorm = normalize(vec3((d.x - pDir.x), (d.y - pDir.y), 0.044));
    float sunDot = clamp(dot(pNorm, normalize(vec3(-0.68, 0.45, 0.58))) * 0.9 + 0.18, 0.02, 1.0);
    float bands = 0.72 + 0.28 * sin((d.y - pDir.y) * 115.0 + (d.x - pDir.x) * 32.0);
    vec3 planetBody = mix(vec3(0.03, 0.05, 0.14), vec3(0.42, 0.66, 0.98), sunDot * bands);
    float atmRim = smoothstep(0.032, 0.046, pDist) * planetDisc * sunDot;
    planetBody += vec3(0.28, 0.75, 1.05) * atmRim;

    vec3 rp = d - pDir;
    float tiltR = abs(rp.y * 2.9 - rp.x * 1.15);
    float radR = length(rp);
    float ringBand1 = (1.0 - smoothstep(0.004, 0.009, tiltR)) * smoothstep(0.054, 0.060, radR) * (1.0 - smoothstep(0.078, 0.086, radR));
    float ringBand2 = (1.0 - smoothstep(0.003, 0.008, tiltR)) * smoothstep(0.090, 0.094, radR) * (1.0 - smoothstep(0.106, 0.114, radR));
    float ringFrontMask = mix(1.0, 1.0 - planetDisc, step(0.0, rp.y));

    // Soft distant moon halo behind left basalt peaks
    vec3 mDir = normalize(vec3(-0.56, 0.075, -0.825));
    float mDist = length(d - mDir);
    float moonHalo = exp(-clamp(mDist * 16.0, 0.0, 16.0)) * 0.24;

    vec3 col = mix(deepCosmos * 0.4, nebulaCol, skyMask);
    col += vec3(0.84, 0.92, 1.0) * (s1 * 0.95 + s2 * 1.65) * skyMask;
    col += vec3(0.58, 0.25, 0.92) * moonHalo;
    col += vec3(0.18, 0.10, 0.34) * horizonGlow * 0.08;

    gl_FragColor = vec4(col, 1.0);
  }
`;

export const COSMIC_CLIFF_VERTEX = `
  varying vec3 vNormalDir;
  varying vec3 vWorldPos;
  void main() {
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vWorldPos = wp.xyz;
    vNormalDir = normalize(mat3(modelMatrix) * normal);
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

export const COSMIC_CLIFF_FRAGMENT = `
  uniform float uSide;
  varying vec3 vNormalDir;
  varying vec3 vWorldPos;

  void main() {
    vec3 N = normalize(gl_FrontFacing ? vNormalDir : -vNormalDir);
    vec3 V = normalize(cameraPosition - vWorldPos);
    float fresnel = pow(clamp(1.0 - max(dot(N, V), 0.0), 0.0001, 1.0), 5.2);

    // Deep obsidian volcanic basalt rock facets
    float strata = 0.5 + 0.5 * sin(vWorldPos.y * 6.5 + vWorldPos.x * 1.8 + vWorldPos.z * 1.4);
    vec3 obsidian = vec3(0.0022, 0.0032, 0.0085) + vec3(0.0020, 0.0030, 0.0075) * strata;

    // Razor-sharp grazing rim catchlight from left-magenta / right-cyan cosmos
    vec3 sideRim = uSide < 0.0 ? vec3(0.58, 0.22, 1.0) : vec3(0.14, 0.68, 1.02);
    float peakCrest = smoothstep(0.55, 0.94, N.y) * smoothstep(1.4, 3.2, vWorldPos.y);
    float footMist = exp(-clamp(vWorldPos.y * 0.9, 0.0, 8.0)) * 0.04;

    vec3 col = obsidian + sideRim * (fresnel * 0.52 + peakCrest * 0.28) + vec3(0.14, 0.08, 0.34) * footMist;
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
    vec3 cyanCol = vec3(0.06, 0.46, 0.98);
    vec3 violetCol = vec3(0.48, 0.12, 0.95);
    vec3 base = mix(cyanCol, violetCol, wave);
    float rim = 0.48 + 0.52 * abs(vNormalDir.z);
    float pulse = 0.92 + 0.12 * sin(ang * 6.0 - uTime * 1.4);
    gl_FragColor = vec4(base * (1.34 * rim * pulse), 1.0);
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

    // Left pane: crisp 18-column bar histogram; Right pane: stacked telemetry code lines
    float isCode = step(0.5, uTint);
    float cols = 18.0;
    float cid = floor(uv.x * cols);
    float colFrac = fract(uv.x * cols);
    float barH = 0.14 + 0.52 * fract(sin(cid * 12.9898 + 2.3) * 43758.5453) * (0.82 + 0.18 * sin(uTime * 1.2 + cid));
    float inBar = smoothstep(0.16, 0.24, colFrac) * (1.0 - smoothstep(0.76, 0.84, colFrac))
      * step(0.12, uv.y) * step(uv.y, 0.12 + barH) * step(0.06, uv.x) * step(uv.x, 0.94);

    float rows = 10.0;
    float rid = floor(uv.y * rows);
    float rowFrac = fract(uv.y * rows);
    float lineLen = 0.32 + 0.54 * fract(sin(rid * 31.7 + 1.9) * 29483.13);
    float indent = 0.08 + 0.10 * mod(rid, 3.0);
    float inCode = smoothstep(0.28, 0.36, rowFrac) * (1.0 - smoothstep(0.64, 0.72, rowFrac))
      * step(indent, uv.x) * step(uv.x, min(0.92, indent + lineLen)) * step(0.12, uv.y) * step(uv.y, 0.80);

    float gfx = mix(inBar, inCode, isCode);
    float headerBar = step(0.84, uv.y) * step(uv.y, 0.90) * step(0.07, uv.x) * step(uv.x, 0.52);
    float scan = 0.94 + 0.06 * sin(uv.y * 85.0 - uTime * 1.6);

    vec3 tintCol = mix(vec3(0.20, 0.78, 1.0), vec3(0.56, 0.44, 1.0), uTint);
    vec3 bg = vec3(0.015, 0.032, 0.095);
    vec3 col = bg + tintCol * (frame * 0.98 + gfx * 0.78 + headerBar * 0.55) * scan;
    float alpha = clamp(0.18 + frame * 0.52 + gfx * 0.42 + headerBar * 0.34, 0.0, 0.68);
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

export const CORE_ORB_VERTEX = `
  varying vec3 vNormalDir;
  varying vec3 vViewDir;
  varying vec3 vLocalPos;
  void main() {
    vLocalPos = position;
    vNormalDir = normalize(normalMatrix * normal);
    vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
    vViewDir = normalize(-mvPos.xyz);
    gl_Position = projectionMatrix * mvPos;
  }
`;

export const CORE_ORB_FRAGMENT = `
  uniform float uTime;
  uniform vec3 uStateColor;
  varying vec3 vNormalDir;
  varying vec3 vViewDir;
  varying vec3 vLocalPos;

  void main() {
    vec3 N = normalize(vNormalDir);
    vec3 V = normalize(vViewDir);
    float fresnel = pow(clamp(1.0 - max(dot(N, V), 0.0), 0.0001, 1.0), 2.1);

    // Multi-frequency turbulent plasma ribbons over sphere
    float p1 = sin(vLocalPos.x * 6.5 + uTime * 1.8) * cos(vLocalPos.y * 5.8 - uTime * 1.4);
    float p2 = sin(vLocalPos.z * 7.2 - uTime * 2.1) * cos(vLocalPos.x * 4.5 + uTime * 1.1);
    float swirl = 0.5 + 0.5 * sin((p1 + p2) * 3.2 + uTime * 1.3);

    vec3 hotCore = mix(vec3(1.0, 0.58, 0.16), uStateColor, 0.35);
    vec3 magentaArc = vec3(0.95, 0.28, 0.88);
    vec3 cyanRim = vec3(0.24, 0.86, 1.0);

    vec3 col = mix(magentaArc * 0.95, hotCore * 1.35, swirl);
    col = mix(col, cyanRim * 1.45, fresnel * 0.72);
    float corePulse = 1.05 + 0.22 * sin(uTime * 2.6 + p1 * 2.0);
    gl_FragColor = vec4(col * corePulse, 1.0);
  }
`;
