import * as THREE from 'three';
import type { QualityTier } from '../api/types';

/**
 * Multi-tier radial LOD resolver preserving silhouettes without visual popping.
 */
export function lodSegments(tier: QualityTier, highSegments: number): number {
  const factor = tier === 'Cinematic' ? 1 : tier === 'Balanced' ? 0.75 : 0.5;
  return Math.max(8, Math.round(highSegments * factor));
}

/**
 * Generates an in-memory 64x64 procedural brushed-metal micro-grain DataTexture
 * with zero external fetches or blobs (Forge CSP compliant).
 */
export function createBrushedMetalTexture(): THREE.DataTexture {
  const size = 64;
  const data = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y += 1) {
    const streak = 148 + Math.round(Math.sin(y * 0.9) * 18 + Math.cos(y * 2.3) * 10);
    for (let x = 0; x < size; x += 1) {
      const idx = (y * size + x) * 4;
      const grain = ((x * 37 + y * 97) % 23) - 11;
      const val = Math.max(96, Math.min(235, streak + grain));
      data[idx] = val;
      data[idx + 1] = val;
      data[idx + 2] = Math.min(255, val + 6);
      data[idx + 3] = 255;
    }
  }
  const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(4, 2);
  tex.needsUpdate = true;
  return tex;
}

/**
 * Creates a hard-surface chamfered octagonal dais crown frame via ExtrudeGeometry.
 */
export function createChamferCrownGeometry(
  outerRadius = 1.12,
  innerRadius = 0.88,
): THREE.ExtrudeGeometry {
  const shape = new THREE.Shape();
  const sides = 8;
  for (let i = 0; i < sides; i += 1) {
    const a = (i / sides) * Math.PI * 2 + Math.PI / sides;
    const px = Math.cos(a) * outerRadius;
    const py = Math.sin(a) * outerRadius;
    if (i === 0) shape.moveTo(px, py);
    else shape.lineTo(px, py);
  }
  shape.closePath();

  const hole = new THREE.Path();
  for (let i = 0; i < sides; i += 1) {
    const a = (i / sides) * Math.PI * 2 + Math.PI / sides;
    const px = Math.cos(a) * innerRadius;
    const py = Math.sin(a) * innerRadius;
    if (i === 0) hole.moveTo(px, py);
    else hole.lineTo(px, py);
  }
  hole.closePath();
  shape.holes.push(hole);

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.06,
    bevelEnabled: true,
    bevelThickness: 0.022,
    bevelSize: 0.02,
    bevelSegments: 2,
  });
  geo.rotateX(Math.PI / 2);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Creates a lathe-turned hard-surface Fresnel spotlight shroud with stepped cooling fins.
 */
export function createFresnelShroudGeometry(segments = 24): THREE.LatheGeometry {
  const pts: THREE.Vector2[] = [
    new THREE.Vector2(0.01, 0.34),
    new THREE.Vector2(0.11, 0.34),
    new THREE.Vector2(0.145, 0.28),
    new THREE.Vector2(0.16, 0.22),
    new THREE.Vector2(0.14, 0.2),
    new THREE.Vector2(0.17, 0.14),
    new THREE.Vector2(0.145, 0.12),
    new THREE.Vector2(0.185, 0.04),
    new THREE.Vector2(0.205, -0.09),
    new THREE.Vector2(0.175, -0.115),
    new THREE.Vector2(0.155, -0.075),
  ];
  const geo = new THREE.LatheGeometry(pts, Math.max(12, segments));
  geo.computeVertexNormals();
  return geo;
}

function ridgeNoise2(x: number, z: number): number {
  const wx = x + Math.sin(z * 0.27 + 0.8) * 1.9 + Math.cos(x * 0.19) * 1.2;
  const wz = z + Math.cos(x * 0.23 - 0.5) * 1.7;
  const n1 = Math.sin(wx * 0.29 + Math.cos(wz * 0.24) * 1.6);
  const n2 = Math.cos(wz * 0.53 - Math.sin(wx * 0.47) * 1.3) * 0.52;
  const n3 = Math.sin(wx * 0.85 - wz * 1.17 + 1.1) * 0.26;
  const micro = Math.cos(wx * 1.93 + wz * 1.61) * 0.12;
  return 1.0 - Math.min(1.0, Math.abs(n1 + n2 + n3 + micro) * 0.56);
}

/**
 * Creates a sculpted craggy basalt ridge amphitheater flank outside the circular stage deck.
 */
export function createCosmicRidgeGeometry(side: -1 | 1): THREE.BufferGeometry {
  const segU = 38;
  const segV = 14;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let iv = 0; iv <= segV; iv += 1) {
    const v = iv / segV; // 0 = inner stage skirt -> 1 = outer ridge rim
    const r = 11.2 + v * 12.5;
    for (let iu = 0; iu <= segU; iu += 1) {
      const u = iu / segU; // 0 = rear pass -> 1 = side wing forward
      const baseAngle = side < 0 ? Math.PI * (0.66 + u * 0.46) : Math.PI * (0.32 - u * 0.44);
      const x = Math.cos(baseAngle) * r;
      const z = -Math.sin(baseAngle) * r;

      const envelope =
        Math.sin(v * Math.PI * 0.88) * Math.pow(Math.max(0.001, Math.sin(u * Math.PI)), 0.65);
      const crag =
        Math.pow(ridgeNoise2(x, z), 1.45) * 4.9 + Math.max(0, Math.sin(x * 0.9 + z * 0.8)) * 0.9;
      const y = v < 0.06 ? -0.05 : -0.04 + envelope * crag;

      positions.push(x, y, z);
      uvs.push(u, v);
    }
  }

  for (let iv = 0; iv < segV; iv += 1) {
    for (let iu = 0; iu < segU; iu += 1) {
      const a = iv * (segU + 1) + iu;
      const b = a + 1;
      const c = a + (segU + 1);
      const d = c + 1;
      if (side < 0) indices.push(a, c, b, b, c, d);
      else indices.push(a, b, c, b, d, c);
    }
  }

  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  out.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  out.setIndex(indices);
  out.computeVertexNormals();
  return out;
}
