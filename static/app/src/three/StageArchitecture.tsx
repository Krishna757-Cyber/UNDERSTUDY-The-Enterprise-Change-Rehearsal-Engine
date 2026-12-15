import React, { useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import type { QualityTier } from '../api/types';
import cosmicStageSkyUrl from '../assets/cosmic-stage-sky.webp';
import { LightingGradeConfig } from './grading';
import { StageEdge, StageNode } from './layout';
import {
  createBrushedMetalTexture,
  createChamferCrownGeometry,
  createFresnelShroudGeometry,
  lodSegments,
} from './StageGeometry';
import {
  COSMIC_CLIFF_FRAGMENT,
  COSMIC_CLIFF_VERTEX,
  HOLO_PANEL_FRAGMENT,
  HOLO_PANEL_VERTEX,
  NEBULA_SKY_FRAGMENT,
  NEBULA_SKY_VERTEX,
  SPOT_CONE_FRAGMENT,
  SPOT_CONE_VERTEX,
  STAGE_FLOOR_FRAGMENT,
  STAGE_FLOOR_VERTEX,
  STAGE_HAZE_FRAGMENT,
  STAGE_HAZE_VERTEX,
  TRUSS_RING_FRAGMENT,
  TRUSS_RING_VERTEX,
} from './StageShaders';

export function buildCurvedEdgePoints(
  from: [number, number, number],
  to: [number, number, number],
): [number, number, number][] {
  const mx = (from[0] + to[0]) * 0.5;
  const mz = (from[2] + to[2]) * 0.5;
  const span = Math.hypot(to[0] - from[0], to[2] - from[2]);
  const my = Math.max(from[1], to[1]) + Math.min(1.18, span * 0.14);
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

const BackstageStudioEnv: React.FC = () => {
  const { gl, scene } = useThree();

  useEffect(() => {
    const pmrem = new THREE.PMREMGenerator(gl);
    const envScene = new THREE.Scene();
    envScene.background = new THREE.Color('#04060B');

    const geos: THREE.BufferGeometry[] = [];
    const mats: THREE.Material[] = [];

    const addStrip = (
      pos: [number, number, number],
      look: [number, number, number],
      size: [number, number],
      color: string,
      intensity: number,
    ) => {
      const g = new THREE.PlaneGeometry(size[0], size[1]);
      const m = new THREE.MeshBasicMaterial({
        color: new THREE.Color(color).multiplyScalar(intensity),
        side: THREE.DoubleSide,
      });
      const mesh = new THREE.Mesh(g, m);
      mesh.position.set(...pos);
      mesh.lookAt(...look);
      envScene.add(mesh);
      geos.push(g);
      mats.push(m);
    };

    addStrip([0, 10, 0], [0, 0, 0], [12, 6], '#9FC4FF', 1.85);
    addStrip([-10, 4, 6], [0, 0, 0], [5, 10], '#FFE6C4', 2.45);
    addStrip([10, 5, -5], [0, 0, 0], [5, 10], '#36D9FF', 2.3);
    addStrip([0, 3, -11], [0, 0, 0], [10, 4], '#668CFF', 1.95);

    const rt = pmrem.fromScene(envScene, 0.04);
    scene.environment = rt.texture;
    scene.environmentIntensity = 0.9;

    return () => {
      scene.environment = null;
      rt.dispose();
      pmrem.dispose();
      geos.forEach((g) => g.dispose());
      mats.forEach((m) => m.dispose());
    };
  }, [gl, scene]);

  return null;
};

const CoreGimbalRig: React.FC<{
  accentHex: string;
  sweepActive: boolean;
}> = ({ accentHex, sweepActive }) => {
  const outerRingRef = useRef<THREE.Group>(null);
  const innerRingRef = useRef<THREE.Group>(null);

  useFrame(({ clock }, delta) => {
    const t = clock.elapsedTime;
    const speedMult = sweepActive ? 2.4 : 1.0;
    if (outerRingRef.current) {
      outerRingRef.current.rotation.y += delta * 0.28 * speedMult;
      outerRingRef.current.rotation.x = Math.sin(t * 0.42) * 0.24;
    }
    if (innerRingRef.current) {
      innerRingRef.current.rotation.y -= delta * 0.44 * speedMult;
      innerRingRef.current.rotation.z = Math.cos(t * 0.55) * 0.34 + 0.32;
    }
  });

  return (
    <group position={[0, 1.05, 0]}>
      <group ref={outerRingRef}>
        <mesh rotation={[Math.PI / 2, 0, 0]}>
          <torusGeometry args={[1.68, 0.022, 10, 64]} />
          <meshStandardMaterial
            color="#94A3B8"
            emissive={accentHex}
            emissiveIntensity={0.45}
            metalness={0.92}
            roughness={0.18}
          />
        </mesh>
        {[0, Math.PI * 0.5, Math.PI, Math.PI * 1.5].map((ang) => (
          <mesh key={ang} position={[Math.cos(ang) * 1.68, 0, Math.sin(ang) * 1.68]}>
            <boxGeometry args={[0.07, 0.09, 0.07]} />
            <meshStandardMaterial
              color="#E2E8F0"
              emissive={accentHex}
              emissiveIntensity={1.25}
              metalness={0.85}
              roughness={0.2}
            />
          </mesh>
        ))}
      </group>
      <group ref={innerRingRef}>
        <mesh rotation={[Math.PI / 2, 0.35, 0]}>
          <torusGeometry args={[1.38, 0.016, 10, 56]} />
          <meshStandardMaterial
            color="#36D9FF"
            emissive="#36D9FF"
            emissiveIntensity={0.95}
            metalness={0.88}
            roughness={0.2}
          />
        </mesh>
      </group>
    </group>
  );
};

const TrussLatticeRing: React.FC = () => {
  const meshRef = useRef<THREE.InstancedMesh>(null);
  const count = 24;

  useEffect(() => {
    const mesh = meshRef.current;
    if (!mesh) return;
    const dummy = new THREE.Object3D();
    const a = new THREE.Vector3();
    const b = new THREE.Vector3();
    const dir = new THREE.Vector3();
    const up = new THREE.Vector3(0, 1, 0);

    for (let i = 0; i < count; i += 1) {
      const angA = (i / count) * Math.PI * 2;
      const angB = ((i + 0.5) / count) * Math.PI * 2;
      a.set(Math.cos(angA) * 7.8, 0, Math.sin(angA) * 7.8);
      b.set(Math.cos(angB) * 7.55, -0.26, Math.sin(angB) * 7.55);
      dir.subVectors(b, a);
      const len = dir.length();
      dummy.position.addVectors(a, b).multiplyScalar(0.5);
      dummy.quaternion.setFromUnitVectors(up, dir.normalize());
      dummy.scale.set(1, len, 1);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
    }
    mesh.instanceMatrix.needsUpdate = true;
  }, []);

  return (
    <instancedMesh ref={meshRef} args={[undefined, undefined, count]}>
      <cylinderGeometry args={[0.016, 0.016, 1, 6]} />
      <meshStandardMaterial color="#384F75" metalness={0.88} roughness={0.24} />
    </instancedMesh>
  );
};

const DaisCleatsRing: React.FC<{ metalTex: THREE.DataTexture }> = ({ metalTex }) => {
  const meshRef = useRef<THREE.InstancedMesh>(null);
  const count = 8;

  useEffect(() => {
    const mesh = meshRef.current;
    if (!mesh) return;
    const dummy = new THREE.Object3D();
    for (let i = 0; i < count; i += 1) {
      const ang = (i / count) * Math.PI * 2 + Math.PI / 8;
      dummy.position.set(Math.cos(ang) * 1.62, 0.14, Math.sin(ang) * 1.62);
      dummy.rotation.set(0, -ang, 0);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
    }
    mesh.instanceMatrix.needsUpdate = true;
  }, []);

  return (
    <instancedMesh ref={meshRef} args={[undefined, undefined, count]}>
      <boxGeometry args={[0.16, 0.06, 0.07]} />
      <meshStandardMaterial
        color="#526C96"
        metalness={0.9}
        roughness={0.22}
        bumpMap={metalTex}
        bumpScale={0.006}
      />
    </instancedMesh>
  );
};

const BackstageNebulaDome: React.FC = () => {
  const matRef = useRef<THREE.ShaderMaterial>(null);
  const uniforms = useMemo(() => ({ uTime: { value: 0 } }), []);
  useFrame(({ clock }) => {
    if (matRef.current?.uniforms.uTime) {
      matRef.current.uniforms.uTime.value = clock.elapsedTime;
    }
  });
  return (
    <mesh>
      <sphereGeometry args={[46, 32, 20]} />
      <shaderMaterial
        ref={matRef}
        vertexShader={NEBULA_SKY_VERTEX}
        fragmentShader={NEBULA_SKY_FRAGMENT}
        uniforms={uniforms}
        side={THREE.BackSide}
        depthWrite={false}
      />
    </mesh>
  );
};

const MountainHorizonRing: React.FC = () => {
  const geo = useMemo(() => {
    const segsX = 96;
    const g = new THREE.PlaneGeometry(1, 1, segsX, 4);
    const pos = g.getAttribute('position') as THREE.BufferAttribute;
    const uv = g.getAttribute('uv') as THREE.BufferAttribute;
    const radius = 21.8;
    const span = Math.PI * 1.18;
    for (let i = 0; i < pos.count; i += 1) {
      const u = uv.getX(i);
      const v = uv.getY(i);
      const ang = (u - 0.5) * span;
      // Wing peaks higher, rear center valley low so Saturn & overhead truss stay unobscured
      const wingEnv = 0.42 + 0.88 * Math.pow(Math.abs(u - 0.5) * 2.0, 1.45);
      const ridgeH =
        wingEnv *
        (0.82 +
          0.52 * Math.abs(Math.sin(u * 23.0 + 0.4)) +
          0.28 * Math.sin(u * 53.0 - 1.1) +
          0.16 * Math.cos(u * 97.0));
      const py = -0.35 + v * ridgeH;
      const px = Math.sin(ang) * radius;
      const pz = 2.6 - Math.cos(ang) * radius;
      pos.setXYZ(i, px, py, pz);
    }
    pos.needsUpdate = true;
    g.computeVertexNormals();
    return g;
  }, []);
  const uni = useMemo(() => ({ uSide: { value: -0.25 } }), []);
  useEffect(() => () => geo.dispose(), [geo]);

  return (
    <mesh geometry={geo}>
      <shaderMaterial
        vertexShader={COSMIC_CLIFF_VERTEX}
        fragmentShader={COSMIC_CLIFF_FRAGMENT}
        uniforms={uni}
        side={THREE.DoubleSide}
      />
    </mesh>
  );
};

const CosmicCycloramaBackdrop: React.FC = () => {
  const tex = useMemo(() => {
    const loader = new THREE.TextureLoader();
    const t = loader.load(cosmicStageSkyUrl);
    t.colorSpace = THREE.SRGBColorSpace;
    t.minFilter = THREE.LinearFilter;
    t.magFilter = THREE.LinearFilter;
    return t;
  }, []);

  const geo = useMemo(() => {
    const g = new THREE.PlaneGeometry(1, 1, 48, 14);
    const pos = g.getAttribute('position') as THREE.BufferAttribute;
    const uv = g.getAttribute('uv') as THREE.BufferAttribute;
    const radius = 25.0;
    const spanRad = Math.PI * 0.94; // 191-degree seamless panoramic cyclorama wrap
    const height = 18.6;
    for (let i = 0; i < pos.count; i += 1) {
      const u = uv.getX(i);
      const v = uv.getY(i);
      const ang = (u - 0.5) * spanRad;
      const bowlLift = Math.pow(Math.abs(u - 0.5) * 1.8, 2.0) * 1.45;
      const px = Math.sin(ang) * radius;
      const pz = 3.5 - Math.cos(ang) * radius;
      const py = (v - 0.5) * height + bowlLift;
      pos.setXYZ(i, px, py, pz);
    }
    pos.needsUpdate = true;
    g.computeVertexNormals();
    return g;
  }, []);

  useEffect(() => () => tex.dispose(), [tex]);
  useEffect(() => () => geo.dispose(), [geo]);

  return (
    <mesh geometry={geo} position={[0, 1.0, 0]} rotation={[-0.09, 0, 0]} renderOrder={-1}>
      <meshBasicMaterial
        map={tex}
        transparent
        opacity={0.95}
        depthWrite={false}
        fog={false}
        side={THREE.DoubleSide}
        blending={THREE.AdditiveBlending}
      />
    </mesh>
  );
};

const AmbientHoloPanels: React.FC = () => {
  const leftMatRef = useRef<THREE.ShaderMaterial>(null);
  const rightMatRef = useRef<THREE.ShaderMaterial>(null);
  const leftUni = useMemo(() => ({ uTime: { value: 0 }, uTint: { value: 0.2 } }), []);
  const rightUni = useMemo(() => ({ uTime: { value: 0 }, uTint: { value: 0.82 } }), []);

  useFrame(({ clock }) => {
    if (leftMatRef.current?.uniforms.uTime)
      leftMatRef.current.uniforms.uTime.value = clock.elapsedTime;
    if (rightMatRef.current?.uniforms.uTime)
      rightMatRef.current.uniforms.uTime.value = clock.elapsedTime;
  });

  return (
    <group>
      <mesh position={[-8.8, 3.0, -3.7]} rotation={[0.04, 0.5, 0]}>
        <planeGeometry args={[2.75, 1.65]} />
        <shaderMaterial
          ref={leftMatRef}
          vertexShader={HOLO_PANEL_VERTEX}
          fragmentShader={HOLO_PANEL_FRAGMENT}
          uniforms={leftUni}
          transparent
          depthWrite={false}
          side={THREE.DoubleSide}
          blending={THREE.AdditiveBlending}
        />
      </mesh>
      <mesh position={[8.8, 3.0, -3.7]} rotation={[0.04, -0.5, 0]}>
        <planeGeometry args={[2.75, 1.65]} />
        <shaderMaterial
          ref={rightMatRef}
          vertexShader={HOLO_PANEL_VERTEX}
          fragmentShader={HOLO_PANEL_FRAGMENT}
          uniforms={rightUni}
          transparent
          depthWrite={false}
          side={THREE.DoubleSide}
          blending={THREE.AdditiveBlending}
        />
      </mesh>
    </group>
  );
};

const DottedRigDrops: React.FC = () => {
  const ptsRef = useRef<THREE.Points>(null);
  const angles = useMemo(
    () => [-0.88, -0.72, -0.56, -0.44, -0.28, -0.12].map((a) => a * Math.PI),
    [],
  );
  const dotsPerDrop = 18;
  const total = angles.length * dotsPerDrop;

  const { geometry, basePositions } = useMemo(() => {
    const geo = new THREE.BufferGeometry();
    const pos = new Float32Array(total * 3);
    const base = new Float32Array(total * 3);
    let idx = 0;
    for (const ang of angles) {
      const rx = Math.cos(ang) * 7.68;
      const rz = Math.sin(ang) * 7.68;
      for (let d = 0; d < dotsPerDrop; d += 1) {
        const y = 1.65 + (d / (dotsPerDrop - 1)) * 4.35;
        pos[idx * 3] = rx;
        pos[idx * 3 + 1] = y;
        pos[idx * 3 + 2] = rz;
        base[idx * 3] = rx;
        base[idx * 3 + 1] = y;
        base[idx * 3 + 2] = rz;
        idx += 1;
      }
    }
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    return { geometry: geo, basePositions: base };
  }, [angles, total]);

  useEffect(() => () => geometry.dispose(), [geometry]);

  useFrame(({ clock }) => {
    if (!ptsRef.current) return;
    const posAttr = geometry.getAttribute('position') as THREE.BufferAttribute;
    const t = clock.elapsedTime * 0.45;
    for (let i = 0; i < total; i += 1) {
      const bx = basePositions[i * 3] ?? 0;
      const by = basePositions[i * 3 + 1] ?? 2;
      const bz = basePositions[i * 3 + 2] ?? 0;
      const shiftY = 1.65 + ((by - 1.65 - t + 44) % 4.35);
      posAttr.setXYZ(i, bx, shiftY, bz);
    }
    posAttr.needsUpdate = true;
  });

  return (
    <points ref={ptsRef} geometry={geometry}>
      <pointsMaterial
        color="#FFB547"
        size={0.095}
        sizeAttenuation
        transparent
        opacity={0.78}
        depthWrite={false}
        blending={THREE.AdditiveBlending}
      />
    </points>
  );
};

export const EdgeLightPulses: React.FC<{
  edges: StageEdge[];
  nodeMap: Map<string, StageNode>;
  accentHex: string;
  lightsUpBoost: number;
}> = ({ edges, nodeMap, accentHex, lightsUpBoost }) => {
  const pointsRef = useRef<THREE.Points>(null);
  const trailLen = 3;

  const pairs = useMemo(() => {
    const list: { from: [number, number, number]; to: [number, number, number] }[] = [];
    for (const e of edges) {
      const a = nodeMap.get(e.fromId);
      const b = nodeMap.get(e.toId);
      if (a && b) {
        list.push({ from: a.position, to: b.position });
      }
    }
    return list.slice(0, 68);
  }, [edges, nodeMap]);

  const geometry = useMemo(() => {
    const geo = new THREE.BufferGeometry();
    const total = Math.max(1, pairs.length) * trailLen;
    const positions = new Float32Array(total * 3);
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    return geo;
  }, [pairs.length]);

  useEffect(() => () => geometry.dispose(), [geometry]);

  useFrame(({ clock }) => {
    if (!pointsRef.current || pairs.length === 0) return;
    const posAttr = geometry.getAttribute('position') as THREE.BufferAttribute;
    const tBase = clock.elapsedTime * (0.38 + lightsUpBoost * 0.78);
    for (let i = 0; i < pairs.length; i += 1) {
      const pair = pairs[i];
      if (!pair) continue;
      const mx = (pair.from[0] + pair.to[0]) * 0.5;
      const mz = (pair.from[2] + pair.to[2]) * 0.5;
      const span = Math.hypot(pair.to[0] - pair.from[0], pair.to[2] - pair.from[2]);
      const my = Math.max(pair.from[1], pair.to[1]) + Math.min(1.18, span * 0.14);
      for (let k = 0; k < trailLen; k += 1) {
        const u = (tBase + i * 0.13 - k * 0.028 + 10) % 1;
        const inv = 1 - u;
        posAttr.setXYZ(
          i * trailLen + k,
          inv * inv * pair.from[0] + 2 * inv * u * mx + u * u * pair.to[0],
          inv * inv * pair.from[1] + 2 * inv * u * my + u * u * pair.to[1],
          inv * inv * pair.from[2] + 2 * inv * u * mz + u * u * pair.to[2],
        );
      }
    }
    posAttr.needsUpdate = true;
  });

  if (pairs.length === 0) return null;

  return (
    <points ref={pointsRef} geometry={geometry}>
      <pointsMaterial
        color={accentHex}
        size={0.13}
        sizeAttenuation
        transparent
        opacity={0.85}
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
      const r = 1.6 + (((i * 73) % 100) / 100) * 11.4;
      const a = ((i * 137.5) % 360) * (Math.PI / 180);
      const y = 0.25 + (((i * 29) % 100) / 100) * 7.0;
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

  useEffect(() => () => geometry.dispose(), [geometry]);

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
      const ny = ((by + t * (0.28 + g.dustRise * 0.42)) % 7.0) + 0.25;
      posAttr.setXYZ(i, nx, ny, nz);
    }
    posAttr.needsUpdate = true;
  });

  return (
    <points ref={pointsRef} geometry={geometry}>
      <pointsMaterial
        color="#DCE9FF"
        size={0.044}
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
  shroudGeo: THREE.LatheGeometry;
  coneSegs: number;
  motorizedSweep?: boolean;
  sweepActive?: boolean;
  driftPhase?: number;
}

const SpotFixtureWithBeam: React.FC<SpotConeFixtureProps> = ({
  position,
  targetPos,
  colorHex,
  intensity,
  beamRadius,
  beamLength,
  renderCone,
  shroudGeo,
  coneSegs,
  motorizedSweep = false,
  sweepActive = false,
  driftPhase = 0,
}) => {
  const matRef = useRef<THREE.ShaderMaterial>(null);
  const yokeRef = useRef<THREE.Group>(null);
  const startVec = useMemo(() => new THREE.Vector3(...position), [position]);
  const aimVec = useMemo(() => new THREE.Vector3(...targetPos), [targetPos]);
  const dirVec = useMemo(() => new THREE.Vector3(), []);
  const downVec = useMemo(() => new THREE.Vector3(0, -1, 0), []);
  const tmpQuat = useMemo(() => new THREE.Quaternion(), []);

  const uniforms = useMemo(
    () => ({
      uColor: { value: new THREE.Color('#36D9FF') },
      uIntensity: { value: 0.7 },
      uTime: { value: 0 },
    }),
    [],
  );

  useFrame(({ clock }) => {
    const t = clock.elapsedTime;
    if (matRef.current) {
      matRef.current.uniforms.uColor?.value.set(colorHex);
      if (matRef.current.uniforms.uIntensity) {
        matRef.current.uniforms.uIntensity.value = intensity;
      }
      if (matRef.current.uniforms.uTime) {
        matRef.current.uniforms.uTime.value = t;
      }
    }
    if (yokeRef.current) {
      if (motorizedSweep && sweepActive) {
        aimVec.set(Math.sin(t * 2.2) * 6.8, 0.55, 4.2 + Math.cos(t * 1.4) * 2.6);
      } else {
        aimVec.set(
          targetPos[0] + Math.sin(t * 0.45 + driftPhase) * 0.55,
          targetPos[1],
          targetPos[2] + Math.cos(t * 0.38 + driftPhase) * 0.45,
        );
      }
      dirVec.subVectors(aimVec, startVec).normalize();
      tmpQuat.setFromUnitVectors(downVec, dirVec);
      yokeRef.current.quaternion.slerp(tmpQuat, 0.12);
    }
  });

  return (
    <group position={position} ref={yokeRef}>
      {/* Lathe-turned Fresnel Par-Can housing + clamp yoke pivoted on truss */}
      <mesh position={[0, 0.34, 0]}>
        <cylinderGeometry args={[0.04, 0.04, 0.16, 10]} />
        <meshStandardMaterial color="#3A5075" metalness={0.88} roughness={0.22} />
      </mesh>
      <mesh geometry={shroudGeo}>
        <meshPhysicalMaterial
          color="#1C2940"
          metalness={0.86}
          roughness={0.22}
          clearcoat={0.5}
          clearcoatRoughness={0.2}
        />
      </mesh>
      <mesh position={[0, -0.095, 0]} rotation={[Math.PI / 2, 0, 0]}>
        <circleGeometry args={[0.155, 18]} />
        <meshStandardMaterial
          color={colorHex}
          emissive={colorHex}
          emissiveIntensity={1.65}
          roughness={0.18}
        />
      </mesh>

      {renderCone && (
        <mesh position={[0, -beamLength * 0.5, 0]}>
          <coneGeometry args={[beamRadius, beamLength, coneSegs, 1, true]} />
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
  qualityTier: QualityTier;
  gradeRef: React.MutableRefObject<LightingGradeConfig>;
  verdictAccentHex: string;
  keyHex: string;
  fillHex: string;
  sweepActive: boolean;
  pulseProgress: number;
  renderSpotCones: boolean;
}> = ({
  qualityTier,
  gradeRef,
  verdictAccentHex,
  keyHex,
  fillHex,
  sweepActive,
  pulseProgress,
  renderSpotCones,
}) => {
  const floorMatRef = useRef<THREE.ShaderMaterial>(null);
  const hazeMatRef = useRef<THREE.ShaderMaterial>(null);
  const trussMatRef = useRef<THREE.ShaderMaterial>(null);
  const trussUni = useMemo(() => ({ uTime: { value: 0 } }), []);

  const daisSegs = lodSegments(qualityTier, 56);
  const trussSegs = lodSegments(qualityTier, 84);
  const coneSegs = lodSegments(qualityTier, 44);

  const metalTex = useMemo(() => createBrushedMetalTexture(), []);
  const crownGeo = useMemo(() => createChamferCrownGeometry(1.08, 0.86), []);
  const shroudGeo = useMemo(
    () => createFresnelShroudGeometry(lodSegments(qualityTier, 24)),
    [qualityTier],
  );

  useEffect(() => () => metalTex.dispose(), [metalTex]);
  useEffect(() => () => crownGeo.dispose(), [crownGeo]);
  useEffect(() => () => shroudGeo.dispose(), [shroudGeo]);

  const floorUniforms = useMemo(
    () => ({
      uTime: { value: 0 },
      uKeyColor: { value: new THREE.Color('#36D9FF') },
      uAccentColor: { value: new THREE.Color('#36D9FF') },
      uKeyStrength: { value: 1.0 },
      uPulseProgress: { value: 0 },
    }),
    [],
  );

  const hazeUniforms = useMemo(
    () => ({
      uTime: { value: 0 },
      uColor: { value: new THREE.Color('#36D9FF') },
    }),
    [],
  );

  const prosceniumPillars = useMemo(() => {
    const angles = [-0.86, -0.7, -0.56, -0.44, -0.3, -0.14];
    return angles.map((a) => {
      const ang = a * Math.PI;
      return {
        key: a,
        pos: [Math.cos(ang) * 12.6, 2.4, Math.sin(ang) * 12.6] as [number, number, number],
        yaw: Math.atan2(-Math.cos(ang), -Math.sin(ang)),
      };
    });
  }, []);

  useFrame(({ clock }) => {
    const u = floorMatRef.current?.uniforms;
    if (u) {
      if (u.uTime) u.uTime.value = clock.elapsedTime;
      u.uKeyColor?.value.set(gradeRef.current.keyColor);
      u.uAccentColor?.value.set(gradeRef.current.accentColor);
      if (u.uKeyStrength) u.uKeyStrength.value = gradeRef.current.keyIntensity / 2.2;
      if (u.uPulseProgress) u.uPulseProgress.value = pulseProgress;
    }
    const hu = hazeMatRef.current?.uniforms;
    if (hu) {
      if (hu.uTime) hu.uTime.value = clock.elapsedTime;
      hu.uColor?.value.set(gradeRef.current.accentColor);
    }
    if (trussMatRef.current?.uniforms.uTime) {
      trussMatRef.current.uniforms.uTime.value = clock.elapsedTime;
    }
  });

  return (
    <group>
      <BackstageStudioEnv />
      <BackstageNebulaDome />
      <CosmicCycloramaBackdrop />
      <MountainHorizonRing />
      {renderSpotCones && <AmbientHoloPanels />}
      <DottedRigDrops />

      {/* Procedural linear-obsidian backstage deck with concentric cue rings */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.02, 0]}>
        <circleGeometry args={[13.2, daisSegs + 24]} />
        <shaderMaterial
          ref={floorMatRef}
          vertexShader={STAGE_FLOOR_VERTEX}
          fragmentShader={STAGE_FLOOR_FRAGMENT}
          uniforms={floorUniforms}
          transparent
        />
      </mesh>

      {/* Real directional cast-shadow receiver overlay */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.012, 0]} receiveShadow>
        <circleGeometry args={[12.5, daisSegs]} />
        <shadowMaterial transparent opacity={0.44} />
      </mesh>

      {/* Low-lying stage haze aura around central Dais */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.015, 0]}>
        <circleGeometry args={[8.6, daisSegs]} />
        <shaderMaterial
          ref={hazeMatRef}
          vertexShader={STAGE_HAZE_VERTEX}
          fragmentShader={STAGE_HAZE_FRAGMENT}
          uniforms={hazeUniforms}
          transparent
          depthWrite={false}
          blending={THREE.AdditiveBlending}
        />
      </mesh>

      {/* Three-tier stepped gunmetal & brushed-metal Center Dais with beveled octagonal crown */}
      <group position={[0, 0, 0]}>
        <mesh position={[0, 0.05, 0]} receiveShadow castShadow>
          <cylinderGeometry args={[1.98, 2.14, 0.14, daisSegs]} />
          <meshStandardMaterial
            color="#0C1322"
            metalness={0.82}
            roughness={0.28}
            roughnessMap={metalTex}
            bumpMap={metalTex}
            bumpScale={0.008}
          />
        </mesh>
        <mesh position={[0, 0.19, 0]} receiveShadow castShadow>
          <cylinderGeometry args={[1.46, 1.6, 0.14, daisSegs]} />
          <meshStandardMaterial
            color="#121C30"
            metalness={0.86}
            roughness={0.22}
            roughnessMap={metalTex}
          />
        </mesh>
        <mesh position={[0, 0.31, 0]} receiveShadow castShadow>
          <cylinderGeometry args={[0.94, 1.06, 0.12, daisSegs]} />
          <meshStandardMaterial color="#182740" metalness={0.9} roughness={0.18} />
        </mesh>
        <mesh position={[0, 0.395, 0]} geometry={crownGeo} castShadow receiveShadow>
          <meshPhysicalMaterial
            color="#293C5C"
            metalness={0.92}
            roughness={0.18}
            clearcoat={0.6}
            clearcoatRoughness={0.16}
            bumpMap={metalTex}
            bumpScale={0.006}
          />
        </mesh>
        <DaisCleatsRing metalTex={metalTex} />
        <mesh rotation={[Math.PI / 2, 0, 0]} position={[0, 0.27, 0]}>
          <torusGeometry args={[1.53, 0.025, 12, daisSegs + 16]} />
          <meshStandardMaterial
            color={verdictAccentHex}
            emissive={verdictAccentHex}
            emissiveIntensity={1.68}
            roughness={0.2}
          />
        </mesh>
        <mesh rotation={[Math.PI / 2, 0, 0]} position={[0, 0.38, 0]}>
          <torusGeometry args={[0.96, 0.016, 10, daisSegs]} />
          <meshStandardMaterial
            color="#36D9FF"
            emissive="#36D9FF"
            emissiveIntensity={0.58}
            roughness={0.22}
          />
        </mesh>
      </group>

      {/* Front-House Audience Riser Arcs (r = 8.95..10.05 spanning 0.12pi..0.88pi) */}
      <group>
        <mesh rotation={[Math.PI / 2, 0, Math.PI * 0.12]} position={[0, 0.03, 0]} receiveShadow>
          <torusGeometry args={[8.95, 0.05, 8, daisSegs, Math.PI * 0.76]} />
          <meshStandardMaterial color="#233452" metalness={0.86} roughness={0.25} />
        </mesh>
        <mesh rotation={[Math.PI / 2, 0, Math.PI * 0.12]} position={[0, 0.06, 0]} receiveShadow>
          <torusGeometry args={[10.05, 0.06, 8, daisSegs, Math.PI * 0.76]} />
          <meshStandardMaterial color="#1B2942" metalness={0.86} roughness={0.28} />
        </mesh>
      </group>

      {/* Rear Backstage Proscenium Fly-Tower Pylons */}
      <group>
        {prosceniumPillars.map((p) => (
          <group key={p.key} position={p.pos} rotation={[0, p.yaw, 0]}>
            <mesh castShadow>
              <cylinderGeometry args={[0.14, 0.17, 4.6, 16]} />
              <meshStandardMaterial
                color="#0D1524"
                metalness={0.84}
                roughness={0.28}
                bumpMap={metalTex}
                bumpScale={0.008}
              />
            </mesh>
            <mesh position={[0, 0, 0.095]}>
              <boxGeometry args={[0.04, 4.3, 0.015]} />
              <meshStandardMaterial
                color={verdictAccentHex}
                emissive={verdictAccentHex}
                emissiveIntensity={0.82}
                roughness={0.25}
              />
            </mesh>
          </group>
        ))}
      </group>

      {/* Overhead Circular Box-Truss Ring (y = 6.25, r = 7.8) with 24 instanced diagonals */}
      <group position={[0, 5.38, 0]}>
        <mesh rotation={[Math.PI / 2, 0, 0]}>
          <torusGeometry args={[8.0, 0.088, 12, trussSegs]} />
          <shaderMaterial
            ref={trussMatRef}
            vertexShader={TRUSS_RING_VERTEX}
            fragmentShader={TRUSS_RING_FRAGMENT}
            uniforms={trussUni}
          />
        </mesh>
        <mesh rotation={[Math.PI / 2, 0, 0]} position={[0, -0.26, 0]}>
          <torusGeometry args={[7.74, 0.056, 10, trussSegs]} />
          <meshStandardMaterial
            color="#659BFF"
            emissive="#8B5CF6"
            emissiveIntensity={1.18}
            metalness={0.86}
            roughness={0.18}
          />
        </mesh>
        <TrussLatticeRing />
        <CoreGimbalRig accentHex={verdictAccentHex} sweepActive={sweepActive} />
        {[0, 1, 2, 3, 4, 5].map((idx) => {
          const ang = (idx / 6) * Math.PI * 2 + 0.4;
          return (
            <mesh key={idx} position={[Math.cos(ang) * 7.88, -0.14, Math.sin(ang) * 7.88]}>
              <boxGeometry args={[0.22, 0.34, 0.22]} />
              <meshStandardMaterial
                color="#36D9FF"
                emissive="#36D9FF"
                emissiveIntensity={1.85}
                metalness={0.84}
                roughness={0.22}
              />
            </mesh>
          );
        })}
        {[0, Math.PI * 0.5, Math.PI, Math.PI * 1.5].map((ang) => (
          <mesh key={ang} position={[Math.cos(ang) * 7.7, 2.2, Math.sin(ang) * 7.7]}>
            <cylinderGeometry args={[0.025, 0.025, 4.4, 8]} />
            <meshStandardMaterial color="#2D4264" metalness={0.88} roughness={0.26} />
          </mesh>
        ))}
      </group>

      {/* Motorized Upstage Crown Key Spotlight (vivid amber/verdict beam onto Core) */}
      <SpotFixtureWithBeam
        position={[0, 5.08, -7.7]}
        targetPos={[0, 0.75, 0]}
        colorHex={keyHex}
        intensity={sweepActive ? 1.65 : 1.42}
        beamRadius={3.4}
        beamLength={8.9}
        renderCone={renderSpotCones}
        shroudGeo={shroudGeo}
        coneSegs={coneSegs}
        motorizedSweep
        sweepActive={sweepActive}
        driftPhase={0}
      />

      {/* Upstage Left Electric Cyan Spotlight Shaft */}
      <SpotFixtureWithBeam
        position={[-3.45, 5.08, -7.05]}
        targetPos={[-0.4, 0.8, 0.4]}
        colorHex="#36D9FF"
        intensity={1.08}
        beamRadius={3.0}
        beamLength={9.0}
        renderCone={renderSpotCones}
        shroudGeo={shroudGeo}
        coneSegs={coneSegs}
        driftPhase={2.1}
      />

      {/* Upstage Right Electric Cyan / Fill Spotlight Shaft */}
      <SpotFixtureWithBeam
        position={[3.45, 5.08, -7.05]}
        targetPos={[0.4, 0.8, 0.4]}
        colorHex={fillHex}
        intensity={1.06}
        beamRadius={3.0}
        beamLength={9.0}
        renderCone={renderSpotCones}
        shroudGeo={shroudGeo}
        coneSegs={coneSegs}
        driftPhase={4.2}
      />
    </group>
  );
};
