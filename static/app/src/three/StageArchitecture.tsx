import React, { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { LightingGradeConfig } from './grading';
import { StageEdge, StageNode } from './layout';
import {
  SPOT_CONE_FRAGMENT,
  SPOT_CONE_VERTEX,
  STAGE_FLOOR_FRAGMENT,
  STAGE_FLOOR_VERTEX,
} from './StageShaders';

export function buildCurvedEdgePoints(
  from: [number, number, number],
  to: [number, number, number],
): [number, number, number][] {
  const mx = (from[0] + to[0]) * 0.5;
  const mz = (from[2] + to[2]) * 0.5;
  const span = Math.hypot(to[0] - from[0], to[2] - from[2]);
  const my = Math.max(from[1], to[1]) + Math.min(1.15, span * 0.14);
  const pts: [number, number, number][] = [];
  const segs = 12;
  for (let i = 0; i <= segs; i += 1) {
    const t = i / segs;
    const inv = 1 - t;
    const x = inv * inv * from[0] + 2 * inv * t * mx + t * t * to[0];
    const y = inv * inv * from[1] + 2 * inv * t * my + t * t * to[1];
    const z = inv * inv * from[2] + 2 * inv * t * mz + t * t * to[2];
    pts.push([x, y, z]);
  }
  return pts;
}

export const EdgeLightPulses: React.FC<{
  edges: StageEdge[];
  nodeMap: Map<string, StageNode>;
  accentHex: string;
  lightsUpBoost: number;
}> = ({ edges, nodeMap, accentHex, lightsUpBoost }) => {
  const pointsRef = useRef<THREE.Points>(null);

  const pairs = useMemo(() => {
    const list: {
      from: [number, number, number];
      to: [number, number, number];
      broken: boolean;
    }[] = [];
    for (const e of edges) {
      const a = nodeMap.get(e.fromId);
      const b = nodeMap.get(e.toId);
      if (a && b) {
        list.push({ from: a.position, to: b.position, broken: e.brokenAdjacent });
      }
    }
    return list.slice(0, 72);
  }, [edges, nodeMap]);

  const geometry = useMemo(() => {
    const geo = new THREE.BufferGeometry();
    const positions = new Float32Array(Math.max(1, pairs.length) * 3);
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    return geo;
  }, [pairs.length]);

  useFrame(({ clock }) => {
    if (!pointsRef.current || pairs.length === 0) return;
    const posAttr = geometry.getAttribute('position') as THREE.BufferAttribute;
    const tBase = clock.elapsedTime * (0.34 + lightsUpBoost * 0.72);
    for (let i = 0; i < pairs.length; i += 1) {
      const pair = pairs[i];
      if (!pair) continue;
      const u = (tBase + i * 0.13) % 1;
      const inv = 1 - u;
      const mx = (pair.from[0] + pair.to[0]) * 0.5;
      const mz = (pair.from[2] + pair.to[2]) * 0.5;
      const span = Math.hypot(pair.to[0] - pair.from[0], pair.to[2] - pair.from[2]);
      const my = Math.max(pair.from[1], pair.to[1]) + Math.min(1.15, span * 0.14);
      posAttr.setXYZ(
        i,
        inv * inv * pair.from[0] + 2 * inv * u * mx + u * u * pair.to[0],
        inv * inv * pair.from[1] + 2 * inv * u * my + u * u * pair.to[1],
        inv * inv * pair.from[2] + 2 * inv * u * mz + u * u * pair.to[2],
      );
    }
    posAttr.needsUpdate = true;
  });

  if (pairs.length === 0) return null;

  return (
    <points ref={pointsRef} geometry={geometry}>
      <pointsMaterial
        color={accentHex}
        size={0.14}
        sizeAttenuation
        transparent
        opacity={0.82}
        depthWrite={false}
        blending={THREE.AdditiveBlending}
      />
    </points>
  );
};

export const DustMotes: React.FC<{
  count: number;
  gradeRef: React.MutableRefObject<LightingGradeConfig>;
}> = ({ count, gradeRef }) => {
  const pointsRef = useRef<THREE.Points>(null);

  const { geometry, basePositions } = useMemo(() => {
    const geo = new THREE.BufferGeometry();
    const pos = new Float32Array(count * 3);
    const base = new Float32Array(count * 3);
    for (let i = 0; i < count; i += 1) {
      const r = 1.6 + (((i * 73) % 100) / 100) * 10.8;
      const a = ((i * 137.5) % 360) * (Math.PI / 180);
      const y = 0.25 + (((i * 29) % 100) / 100) * 6.8;
      pos[i * 3] = Math.cos(a) * r;
      pos[i * 3 + 1] = y;
      pos[i * 3 + 2] = Math.sin(a) * r;
      base[i * 3] = pos[i * 3] ?? 0;
      base[i * 3 + 1] = y;
      base[i * 3 + 2] = pos[i * 3 + 2] ?? 0;
    }
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    return { geometry: geo, basePositions: base };
  }, [count]);

  useFrame(({ clock }) => {
    if (!pointsRef.current) return;
    const g = gradeRef.current;
    const t = clock.elapsedTime * g.dustSpeed;
    const posAttr = geometry.getAttribute('position') as THREE.BufferAttribute;
    for (let i = 0; i < count; i += 1) {
      const bx = basePositions[i * 3] ?? 0;
      const by = basePositions[i * 3 + 1] ?? 1;
      const bz = basePositions[i * 3 + 2] ?? 0;
      const jitter = g.dustJitter * 0.16;
      const nx = bx + Math.sin(t + i * 0.41) * (0.14 + jitter);
      const nz = bz + Math.cos(t * 0.9 + i * 0.37) * (0.14 + jitter);
      const ny = ((by + t * (0.28 + g.dustRise * 0.42)) % 6.8) + 0.25;
      posAttr.setXYZ(i, nx, ny, nz);
    }
    posAttr.needsUpdate = true;
  });

  return (
    <points ref={pointsRef} geometry={geometry}>
      <pointsMaterial
        color="#DCE9FF"
        size={0.042}
        sizeAttenuation
        transparent
        opacity={0.34}
        depthWrite={false}
      />
    </points>
  );
};

interface SpotConeFixtureProps {
  position: [number, number, number];
  targetPos: [number, number, number];
  colorHex: string;
  intensity: number;
  beamRadius: number;
  beamLength: number;
  renderCone: boolean;
}

const SpotFixtureWithBeam: React.FC<SpotConeFixtureProps> = ({
  position,
  targetPos,
  colorHex,
  intensity,
  beamRadius,
  beamLength,
  renderCone,
}) => {
  const matRef = useRef<THREE.ShaderMaterial>(null);

  const { quaternion, beamCenter } = useMemo(() => {
    const start = new THREE.Vector3(...position);
    const end = new THREE.Vector3(...targetPos);
    const dir = new THREE.Vector3().subVectors(end, start).normalize();
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, -1, 0), dir);
    const center = start.clone().addScaledVector(dir, beamLength * 0.5);
    return {
      quaternion: q,
      beamCenter: [center.x, center.y, center.z] as [number, number, number],
    };
  }, [position, targetPos, beamLength]);

  const uniforms = useMemo(
    () => ({
      uColor: { value: new THREE.Color(colorHex) },
      uIntensity: { value: intensity },
      uTime: { value: 0 },
    }),
    [],
  );

  useFrame(({ clock }) => {
    if (matRef.current) {
      matRef.current.uniforms.uColor?.value.set(colorHex);
      if (matRef.current.uniforms.uIntensity) {
        matRef.current.uniforms.uIntensity.value = intensity;
      }
      if (matRef.current.uniforms.uTime) {
        matRef.current.uniforms.uTime.value = clock.elapsedTime;
      }
    }
  });

  return (
    <group>
      {/* Par-Can spotlight housing mounted to truss */}
      <group position={position} quaternion={quaternion}>
        <mesh position={[0, 0.14, 0]}>
          <cylinderGeometry args={[0.14, 0.17, 0.42, 16]} />
          <meshStandardMaterial color="#182336" metalness={0.85} roughness={0.28} />
        </mesh>
        <mesh position={[0, -0.07, 0]} rotation={[Math.PI / 2, 0, 0]}>
          <circleGeometry args={[0.14, 16]} />
          <meshStandardMaterial
            color={colorHex}
            emissive={colorHex}
            emissiveIntensity={1.35}
            roughness={0.2}
          />
        </mesh>
      </group>

      {renderCone && (
        <mesh position={beamCenter} quaternion={quaternion}>
          <coneGeometry args={[beamRadius, beamLength, 40, 1, true]} />
          <shaderMaterial
            ref={matRef}
            vertexShader={SPOT_CONE_VERTEX}
            fragmentShader={SPOT_CONE_FRAGMENT}
            uniforms={uniforms}
            transparent
            depthWrite={false}
            side={THREE.DoubleSide}
            blending={THREE.AdditiveBlending}
          />
        </mesh>
      )}
    </group>
  );
};

export const StageArchitecture: React.FC<{
  gradeRef: React.MutableRefObject<LightingGradeConfig>;
  verdictAccentHex: string;
  keyHex: string;
  fillHex: string;
  sweepActive: boolean;
  pulseProgress: number;
  renderSpotCones: boolean;
}> = ({
  gradeRef,
  verdictAccentHex,
  keyHex,
  fillHex,
  sweepActive,
  pulseProgress,
  renderSpotCones,
}) => {
  const floorMatRef = useRef<THREE.ShaderMaterial>(null);
  const sweepAngleRef = useRef(0);
  const [sweepTarget, setSweepTarget] = React.useState<[number, number, number]>([0, 0.85, 0]);

  const floorUniforms = useMemo(
    () => ({
      uTime: { value: 0 },
      uKeyColor: { value: new THREE.Color(keyHex) },
      uAccentColor: { value: new THREE.Color(verdictAccentHex) },
      uKeyStrength: { value: 1.0 },
      uPulseProgress: { value: 0 },
    }),
    [],
  );

  useFrame(({ clock }, delta) => {
    const u = floorMatRef.current?.uniforms;
    if (u) {
      if (u.uTime) u.uTime.value = clock.elapsedTime;
      u.uKeyColor?.value.set(gradeRef.current.keyColor);
      u.uAccentColor?.value.set(gradeRef.current.accentColor);
      if (u.uKeyStrength) u.uKeyStrength.value = gradeRef.current.keyIntensity / 2.2;
      if (u.uPulseProgress) u.uPulseProgress.value = pulseProgress;
    }
    if (sweepActive) {
      sweepAngleRef.current += delta * 2.1;
      setSweepTarget([
        Math.sin(sweepAngleRef.current) * 6.5,
        0.55,
        4.8 + Math.cos(sweepAngleRef.current * 0.7) * 2.2,
      ]);
    }
  });

  return (
    <group>
      {/* Procedural brushed-obsidian backstage deck with concentric cue rings */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.02, 0]} receiveShadow>
        <circleGeometry args={[16.2, 96]} />
        <shaderMaterial
          ref={floorMatRef}
          vertexShader={STAGE_FLOOR_VERTEX}
          fragmentShader={STAGE_FLOOR_FRAGMENT}
          uniforms={floorUniforms}
        />
      </mesh>

      {/* Three-tier stepped gunmetal & obsidian Center Dais */}
      <group position={[0, 0, 0]}>
        <mesh position={[0, 0.05, 0]} receiveShadow>
          <cylinderGeometry args={[1.92, 2.08, 0.14, 48]} />
          <meshStandardMaterial color="#0A101C" metalness={0.74} roughness={0.34} />
        </mesh>
        <mesh position={[0, 0.19, 0]} receiveShadow>
          <cylinderGeometry args={[1.42, 1.56, 0.14, 48]} />
          <meshStandardMaterial color="#0F1829" metalness={0.8} roughness={0.28} />
        </mesh>
        <mesh position={[0, 0.31, 0]} receiveShadow>
          <cylinderGeometry args={[0.92, 1.04, 0.12, 36]} />
          <meshStandardMaterial color="#152136" metalness={0.86} roughness={0.22} />
        </mesh>
        {/* Verdict emissive perimeter rail */}
        <mesh rotation={[Math.PI / 2, 0, 0]} position={[0, 0.27, 0]}>
          <torusGeometry args={[1.49, 0.024, 12, 72]} />
          <meshStandardMaterial
            color={verdictAccentHex}
            emissive={verdictAccentHex}
            emissiveIntensity={1.15}
            roughness={0.25}
          />
        </mesh>
        <mesh rotation={[Math.PI / 2, 0, 0]} position={[0, 0.38, 0]}>
          <torusGeometry args={[0.95, 0.015, 10, 56]} />
          <meshStandardMaterial
            color="#36D9FF"
            emissive="#36D9FF"
            emissiveIntensity={0.45}
            roughness={0.3}
          />
        </mesh>
      </group>

      {/* Front-House Audience Riser Arcs (r = 8.95..10.05 spanning 0.12pi..0.88pi) */}
      <group>
        <mesh rotation={[Math.PI / 2, 0, Math.PI * 0.12]} position={[0, 0.03, 0]}>
          <torusGeometry args={[8.95, 0.045, 8, 64, Math.PI * 0.76]} />
          <meshStandardMaterial color="#1A2840" metalness={0.78} roughness={0.32} />
        </mesh>
        <mesh rotation={[Math.PI / 2, 0, Math.PI * 0.12]} position={[0, 0.06, 0]}>
          <torusGeometry args={[10.05, 0.055, 8, 64, Math.PI * 0.76]} />
          <meshStandardMaterial color="#142034" metalness={0.78} roughness={0.35} />
        </mesh>
      </group>

      {/* Overhead Circular Rigging Truss Ring (y = 6.25, r = 7.8) */}
      <group position={[0, 6.25, 0]}>
        <mesh rotation={[Math.PI / 2, 0, 0]}>
          <torusGeometry args={[7.8, 0.065, 10, 72]} />
          <meshStandardMaterial
            color="#2B3F60"
            emissive="#16253E"
            emissiveIntensity={0.45}
            metalness={0.88}
            roughness={0.26}
          />
        </mesh>
        <mesh rotation={[Math.PI / 2, 0, 0]} position={[0, -0.24, 0]}>
          <torusGeometry args={[7.55, 0.038, 8, 72]} />
          <meshStandardMaterial
            color="#344B70"
            emissive="#1A2C4A"
            emissiveIntensity={0.35}
            metalness={0.86}
            roughness={0.28}
          />
        </mesh>
        {[0, 1, 2, 3, 4, 5].map((idx) => {
          const ang = (idx / 6) * Math.PI * 2 + 0.4;
          return (
            <mesh key={idx} position={[Math.cos(ang) * 7.68, -0.12, Math.sin(ang) * 7.68]}>
              <boxGeometry args={[0.14, 0.28, 0.14]} />
              <meshStandardMaterial
                color="#36D9FF"
                emissive="#36D9FF"
                emissiveIntensity={0.32}
                metalness={0.8}
                roughness={0.3}
              />
            </mesh>
          );
        })}
        {[0, Math.PI * 0.5, Math.PI, Math.PI * 1.5].map((ang) => (
          <mesh key={ang} position={[Math.cos(ang) * 7.7, 2.2, Math.sin(ang) * 7.7]}>
            <cylinderGeometry args={[0.03, 0.03, 4.4, 8]} />
            <meshStandardMaterial color="#263956" metalness={0.82} roughness={0.32} />
          </mesh>
        ))}
      </group>

      {/* Primary Overhead Key Spotlight + Volumetric Fresnel Cone (bolted on r=7.8 truss) */}
      <SpotFixtureWithBeam
        position={[-4.8, 5.95, 6.15]}
        targetPos={sweepActive ? sweepTarget : [0, 0.85, 0]}
        colorHex={keyHex}
        intensity={sweepActive ? 1.05 : 0.72}
        beamRadius={4.0}
        beamLength={9.2}
        renderCone={renderSpotCones}
      />

      {/* Secondary Rim / Fill Spotlight mounted on Rear Truss (bolted on r=7.8 truss) */}
      <SpotFixtureWithBeam
        position={[5.2, 5.95, -5.8]}
        targetPos={[0, 0.85, 0]}
        colorHex={fillHex}
        intensity={0.42}
        beamRadius={3.3}
        beamLength={9.4}
        renderCone={renderSpotCones}
      />
    </group>
  );
};
