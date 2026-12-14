import React, { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { StageNode, stateColorHex } from './layout';
import {
  FLOOR_GLOW_PAD_FRAGMENT,
  CORE_ORB_FRAGMENT,
  CORE_ORB_VERTEX,
  FLOOR_GLOW_PAD_VERTEX,
  GHOST_SCANLINE_FRAGMENT,
  GHOST_SCANLINE_VERTEX,
} from './StageShaders';

const FloorGlowPad: React.FC<{
  y: number;
  radius: number;
  colorHex: string;
  intensity: number;
}> = ({ y, radius, colorHex, intensity }) => {
  const matRef = useRef<THREE.ShaderMaterial>(null);
  const uniforms = useMemo(
    () => ({
      uColor: { value: new THREE.Color('#36D9FF') },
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
    <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, y, 0]}>
      <circleGeometry args={[radius, 32]} />
      <shaderMaterial
        ref={matRef}
        vertexShader={FLOOR_GLOW_PAD_VERTEX}
        fragmentShader={FLOOR_GLOW_PAD_FRAGMENT}
        uniforms={uniforms}
        transparent
        depthWrite={false}
        blending={THREE.AdditiveBlending}
      />
    </mesh>
  );
};

export interface StageNodeViewProps {
  node: StageNode;
  selected: boolean;
  hovered: boolean;
  dimmed: boolean;
  highlightPath: boolean;
  crackActive: boolean;
  onHover: (id: string | null) => void;
  onSelect: (node: StageNode) => void;
}

export const StageNodeView: React.FC<StageNodeViewProps> = ({
  node,
  selected,
  hovered,
  dimmed,
  highlightPath,
  crackActive,
  onHover,
  onSelect,
}) => {
  const groupRef = useRef<THREE.Group>(null);
  const floatBodyRef = useRef<THREE.Group>(null);
  const spinARef = useRef<THREE.Mesh>(null);
  const spinBRef = useRef<THREE.Mesh>(null);
  const spinCRef = useRef<THREE.Mesh>(null);
  const sonarRef = useRef<THREE.Mesh>(null);
  const beaconMatRef = useRef<THREE.MeshStandardMaterial>(null);
  const ghostMatRef = useRef<THREE.ShaderMaterial>(null);
  const coreOrbMatRef = useRef<THREE.ShaderMaterial>(null);

  const pillarPalette = ['#F59E0B', '#A855F7', '#36D9FF'] as const;
  const colorHex =
    node.kind === 'WORK_ITEM' && node.state === 'INSUFFICIENT'
      ? pillarPalette[
          Math.abs(Math.round(node.position[0] * 10 + node.position[2] * 7)) % pillarPalette.length
        ]!
      : stateColorHex(node.state);
  const baseOpacity = dimmed ? 0.24 : 1;
  const emissiveBoost = selected || hovered ? 1.7 : node.state === 'HOLD' ? 1.15 : 0.8;
  const floorOffsetY = -node.position[1];
  const towerHeight = Math.max(0.34, Math.abs(floorOffsetY) + 0.04);

  const facingYaw = useMemo(
    () => Math.atan2(-node.position[0], -node.position[2]),
    [node.position],
  );
  const phaseOffset = useMemo(() => {
    let h = 0;
    for (let i = 0; i < node.id.length; i += 1) {
      h = (h * 31 + node.id.charCodeAt(i)) % 628;
    }
    return h / 100;
  }, [node.id]);

  const coreOrbUniforms = useMemo(
    () => ({
      uTime: { value: 0 },
      uStateColor: { value: new THREE.Color('#FF5364') },
    }),
    [],
  );

  const ghostUniforms = useMemo(
    () => ({
      uTime: { value: 0 },
      uColor: { value: new THREE.Color('#9FB4D9') },
    }),
    [],
  );

  useFrame(({ clock }, delta) => {
    const t = clock.elapsedTime;
    const clampedDelta = Math.min(0.05, delta);

    if (ghostMatRef.current?.uniforms.uTime) {
      ghostMatRef.current.uniforms.uTime.value = t;
    }
    if (coreOrbMatRef.current) {
      if (coreOrbMatRef.current.uniforms.uTime) {
        coreOrbMatRef.current.uniforms.uTime.value = t;
      }
      coreOrbMatRef.current.uniforms.uStateColor?.value.set(colorHex);
    }

    if (groupRef.current) {
      const targetScale = selected || hovered ? 1.12 : 1;
      const curScale = groupRef.current.scale.x;
      const nextScale = curScale + (targetScale - curScale) * 0.14;
      groupRef.current.scale.setScalar(nextScale);

      if (crackActive && node.state === 'HOLD') {
        groupRef.current.position.y = node.position[1] + Math.sin(t * 19) * 0.028;
      } else {
        groupRef.current.position.y = node.position[1];
      }
    }

    if (node.kind === 'CORE') {
      if (floatBodyRef.current) {
        floatBodyRef.current.position.y = Math.sin(t * 1.45) * 0.05;
      }
      if (spinARef.current) {
        spinARef.current.rotation.z += clampedDelta * 0.52;
        spinARef.current.rotation.x += clampedDelta * 0.22;
      }
      if (spinBRef.current) {
        spinBRef.current.rotation.z -= clampedDelta * 0.36;
        spinBRef.current.rotation.y += clampedDelta * 0.28;
      }
      if (spinCRef.current) {
        spinCRef.current.rotation.y += clampedDelta * 0.44;
      }
      if (sonarRef.current) {
        const u = (t * 0.45) % 1;
        sonarRef.current.position.y = -0.44 + u * 0.82;
        const sc = 1.0 - u * 0.35;
        sonarRef.current.scale.set(sc, sc, 1);
      }
      if (beaconMatRef.current) {
        beaconMatRef.current.emissiveIntensity = emissiveBoost * (1.1 + 0.22 * Math.sin(t * 2.1));
      }
    } else if (node.kind === 'CLAIM') {
      if (floatBodyRef.current) {
        floatBodyRef.current.position.y = Math.sin(t * 1.5 + phaseOffset) * 0.055;
      }
      if (spinARef.current) {
        spinARef.current.rotation.y += clampedDelta * 0.42;
      }
      if (spinBRef.current) {
        spinBRef.current.rotation.z -= clampedDelta * 0.3;
      }
    } else if (node.kind === 'PAGE') {
      if (floatBodyRef.current) {
        floatBodyRef.current.position.y = Math.sin(t * 1.15 + phaseOffset) * 0.03;
      }
    } else if (node.kind === 'PERSON') {
      if (floatBodyRef.current) {
        floatBodyRef.current.position.y = Math.sin(t * 1.35 + phaseOffset) * 0.038;
      }
      if (spinARef.current) {
        spinARef.current.rotation.z += clampedDelta * 0.55;
      }
    } else if (node.kind === 'WORK_ITEM') {
      if (beaconMatRef.current) {
        const wave = 0.72 + 0.28 * Math.sin(t * 2.2 - facingYaw * 2.0);
        beaconMatRef.current.emissiveIntensity = emissiveBoost * wave;
      }
    } else if (node.kind === 'AUDIENCE_SEAT') {
      if (spinARef.current) {
        spinARef.current.position.y = 0.52 + Math.sin(t * 2.4 + phaseOffset) * 0.045;
        spinARef.current.rotation.z += clampedDelta * 0.85;
      }
    } else if (node.kind === 'GHOST') {
      if (floatBodyRef.current) {
        floatBodyRef.current.position.y = Math.sin(t * 1.8 + phaseOffset) * 0.06;
      }
      if (spinARef.current) {
        spinARef.current.rotation.y += clampedDelta * 0.72;
        spinARef.current.rotation.x += clampedDelta * 0.18;
      }
      if (spinBRef.current) {
        const s = 1 + Math.sin(t * 3.77) * 0.09;
        spinBRef.current.scale.set(s, s, s);
      }
      if (sonarRef.current) {
        const u = (t * 0.6 + phaseOffset * 0.1) % 1;
        const ringScale = 0.7 + u * 1.15;
        sonarRef.current.scale.set(ringScale, ringScale, 1);
      }
    }
  });

  const handleClick = (e: { stopPropagation: () => void }) => {
    e.stopPropagation();
    onSelect(node);
  };

  return (
    <group
      ref={groupRef}
      position={node.position}
      onClick={handleClick}
      onPointerOver={(e) => {
        e.stopPropagation();
        onHover(node.id);
      }}
      onPointerOut={() => onHover(null)}
    >
      {/* Selection or Path-to-Go Beacon Halo */}
      {(selected || (highlightPath && node.onPathToGo)) && (
        <mesh
          rotation={[Math.PI / 2, 0, 0]}
          position={[0, node.kind === 'AUDIENCE_SEAT' ? -0.18 : 0, 0]}
        >
          <torusGeometry args={[node.kind === 'CORE' ? 1.2 : 0.66, 0.025, 10, 44]} />
          <meshStandardMaterial
            color="#36D9FF"
            emissive="#36D9FF"
            emissiveIntensity={selected ? 1.95 : 1.15}
            transparent
            opacity={baseOpacity}
          />
        </mesh>
      )}

      {/* CORE: Sculpted kinetic astrolabe core + 3 counter-rotating gimbals + rising field ring */}
      {node.kind === 'CORE' && (
        <group>
          <mesh position={[0, -0.34, 0]} castShadow>
            <cylinderGeometry args={[0.045, 0.085, 0.46, 16]} />
            <meshStandardMaterial
              color="#22324F"
              emissive={colorHex}
              emissiveIntensity={0.42}
              metalness={0.88}
              roughness={0.2}
            />
          </mesh>
          <mesh ref={sonarRef} rotation={[Math.PI / 2, 0, 0]} position={[0, -0.2, 0]}>
            <torusGeometry args={[0.42, 0.012, 8, 40]} />
            <meshBasicMaterial color="#36D9FF" transparent opacity={0.45 * baseOpacity} />
          </mesh>
          <group ref={floatBodyRef}>
            <FloorGlowPad
              y={-0.78}
              radius={1.9}
              colorHex={colorHex}
              intensity={dimmed ? 0.25 : 1.55}
            />
            <mesh castShadow>
              <sphereGeometry args={[0.5, 32, 32]} />
              <shaderMaterial
                ref={coreOrbMatRef}
                vertexShader={CORE_ORB_VERTEX}
                fragmentShader={CORE_ORB_FRAGMENT}
                uniforms={coreOrbUniforms}
                transparent={dimmed}
                opacity={baseOpacity}
              />
            </mesh>
            <mesh>
              <icosahedronGeometry args={[0.51, 1]} />
              <meshBasicMaterial
                color="#F5D0FE"
                wireframe
                transparent
                opacity={0.34 * baseOpacity}
              />
            </mesh>
            <mesh>
              <sphereGeometry args={[0.56, 20, 20]} />
              <meshBasicMaterial
                color="#36D9FF"
                wireframe
                transparent
                opacity={0.1 * baseOpacity}
              />
            </mesh>
            <mesh ref={spinARef} rotation={[0.45, 0.2, 0]}>
              <torusGeometry args={[0.76, 0.024, 10, 48]} />
              <meshStandardMaterial
                color="#8BB8EB"
                emissive={colorHex}
                emissiveIntensity={0.38}
                metalness={0.92}
                roughness={0.16}
              />
            </mesh>
            <mesh ref={spinBRef} rotation={[-0.65, 0.4, 0.3]}>
              <torusGeometry args={[0.94, 0.017, 8, 56]} />
              <meshStandardMaterial
                color="#36D9FF"
                emissive="#36D9FF"
                emissiveIntensity={0.55}
                metalness={0.9}
                roughness={0.16}
              />
            </mesh>
            <mesh ref={spinCRef} rotation={[Math.PI * 0.48, 0.15, 0]}>
              <torusGeometry args={[1.08, 0.012, 8, 60]} />
              <meshStandardMaterial
                color="#A6C4EB"
                emissive={colorHex}
                emissiveIntensity={0.25}
                metalness={0.92}
                roughness={0.2}
              />
            </mesh>
          </group>
        </group>
      )}

      {/* CLAIM: Hovering diamond crystal + counter-rotating chrome bezel + deck glow */}
      {node.kind === 'CLAIM' && (
        <group>
          <FloorGlowPad
            y={floorOffsetY + 0.012}
            radius={0.48}
            colorHex={colorHex}
            intensity={dimmed ? 0.15 : 0.65}
          />
          <mesh position={[0, floorOffsetY * 0.5, 0]}>
            <cylinderGeometry args={[0.012, 0.022, Math.abs(floorOffsetY), 8]} />
            <meshStandardMaterial
              color="#2A3F63"
              metalness={0.86}
              roughness={0.24}
              transparent
              opacity={baseOpacity * 0.85}
            />
          </mesh>
          <mesh rotation={[Math.PI / 2, 0, 0]} position={[0, floorOffsetY + 0.015, 0]}>
            <torusGeometry args={[0.21, 0.014, 8, 24]} />
            <meshStandardMaterial
              color={colorHex}
              emissive={colorHex}
              emissiveIntensity={0.55}
              metalness={0.84}
              roughness={0.22}
              transparent
              opacity={baseOpacity}
            />
          </mesh>
          <group ref={floatBodyRef}>
            <mesh ref={spinARef} castShadow>
              <octahedronGeometry args={[0.27, 0]} />
              <meshPhysicalMaterial
                color={colorHex}
                emissive={colorHex}
                emissiveIntensity={emissiveBoost}
                roughness={0.14}
                metalness={0.48}
                clearcoat={0.9}
                clearcoatRoughness={0.12}
                transparent={dimmed}
                opacity={baseOpacity}
              />
            </mesh>
            <mesh ref={spinBRef} rotation={[Math.PI * 0.38, 0.25, 0]}>
              <torusGeometry args={[0.39, 0.017, 8, 32]} />
              <meshStandardMaterial
                color="#9AB6DC"
                emissive={colorHex}
                emissiveIntensity={0.32}
                metalness={0.92}
                roughness={0.16}
              />
            </mesh>
          </group>
        </group>
      )}

      {/* WORK_ITEM: Sleek cylindrical smoked-glass telemetry column + glowing neon cap & base halos */}
      {node.kind === 'WORK_ITEM' && (
        <group rotation={[0, facingYaw, 0]}>
          <FloorGlowPad
            y={floorOffsetY + 0.014}
            radius={0.82}
            colorHex={colorHex}
            intensity={dimmed ? 0.22 : 1.52}
          />
          <mesh position={[0, floorOffsetY + 0.03, 0]} rotation={[Math.PI / 2, 0, 0]}>
            <torusGeometry args={[0.19, 0.022, 10, 28]} />
            <meshStandardMaterial
              color={colorHex}
              emissive={colorHex}
              emissiveIntensity={emissiveBoost * 1.1}
            />
          </mesh>
          <mesh position={[0, floorOffsetY * 0.5 - 0.02, 0]} castShadow receiveShadow>
            <cylinderGeometry args={[0.135, 0.155, towerHeight, 22]} />
            <meshPhysicalMaterial
              color="#101B36"
              emissive={colorHex}
              emissiveIntensity={0.18}
              metalness={0.72}
              roughness={0.14}
              clearcoat={0.95}
              clearcoatRoughness={0.08}
              transparent={dimmed}
              opacity={baseOpacity}
            />
          </mesh>
          <mesh position={[0, floorOffsetY * 0.5 - 0.02, 0.14]}>
            <boxGeometry args={[0.024, towerHeight * 0.78, 0.016]} />
            <meshStandardMaterial
              ref={beaconMatRef}
              color={colorHex}
              emissive={colorHex}
              emissiveIntensity={emissiveBoost * 1.55}
              roughness={0.18}
              transparent={dimmed}
              opacity={baseOpacity}
            />
          </mesh>
          <mesh position={[0, 0.04, 0]} castShadow>
            <cylinderGeometry args={[0.165, 0.165, 0.055, 22]} />
            <meshStandardMaterial
              color={colorHex}
              emissive={colorHex}
              emissiveIntensity={emissiveBoost * 1.38}
              roughness={0.16}
              metalness={0.45}
              transparent={dimmed}
              opacity={baseOpacity}
            />
          </mesh>
          <mesh position={[0, 0.072, 0]} rotation={[Math.PI / 2, 0, 0]}>
            <torusGeometry args={[0.17, 0.018, 10, 28]} />
            <meshStandardMaterial
              color={colorHex}
              emissive={colorHex}
              emissiveIntensity={emissiveBoost * 1.7}
            />
          </mesh>
        </group>
      )}

      {/* PAGE: Floating Confluence clearcoat glass holo-lectern over pedestal projector */}
      {node.kind === 'PAGE' && (
        <group rotation={[0, facingYaw, 0]}>
          <FloorGlowPad
            y={floorOffsetY + 0.012}
            radius={0.55}
            colorHex={colorHex}
            intensity={dimmed ? 0.15 : 0.65}
          />
          <mesh position={[0, floorOffsetY * 0.5, 0]}>
            <cylinderGeometry args={[0.02, 0.032, Math.max(0.2, Math.abs(floorOffsetY)), 8]} />
            <meshStandardMaterial
              color="#253959"
              metalness={0.86}
              roughness={0.24}
              transparent
              opacity={baseOpacity * 0.85}
            />
          </mesh>
          <mesh position={[0, floorOffsetY + 0.02, 0]} receiveShadow>
            <cylinderGeometry args={[0.17, 0.21, 0.04, 16]} />
            <meshStandardMaterial
              color="#142138"
              metalness={0.86}
              roughness={0.24}
              transparent
              opacity={baseOpacity}
            />
          </mesh>
          <group ref={floatBodyRef}>
            <mesh castShadow>
              <boxGeometry args={[0.42, 0.54, 0.04]} />
              <meshPhysicalMaterial
                color="#142238"
                emissive={colorHex}
                emissiveIntensity={emissiveBoost * 0.36}
                roughness={0.14}
                metalness={0.55}
                clearcoat={0.95}
                clearcoatRoughness={0.1}
                transparent={dimmed}
                opacity={baseOpacity}
              />
            </mesh>
            <mesh position={[-0.22, 0, 0]}>
              <boxGeometry args={[0.03, 0.56, 0.055]} />
              <meshStandardMaterial color="#4D6891" metalness={0.92} roughness={0.18} />
            </mesh>
            <mesh position={[0.22, 0, 0]}>
              <boxGeometry args={[0.03, 0.56, 0.055]} />
              <meshStandardMaterial color="#4D6891" metalness={0.92} roughness={0.18} />
            </mesh>
            <mesh position={[0, 0.24, 0.024]}>
              <boxGeometry args={[0.38, 0.048, 0.015]} />
              <meshStandardMaterial
                color={colorHex}
                emissive={colorHex}
                emissiveIntensity={emissiveBoost}
                roughness={0.18}
              />
            </mesh>
          </group>
        </group>
      )}

      {/* PERSON: Wing pedestal + hovering specular sphere + rotating gyroscope halo */}
      {node.kind === 'PERSON' && (
        <group>
          <mesh position={[0, floorOffsetY * 0.5, 0]}>
            <cylinderGeometry args={[0.03, 0.05, Math.max(0.2, Math.abs(floorOffsetY)), 10]} />
            <meshStandardMaterial
              color="#223452"
              metalness={0.88}
              roughness={0.22}
              transparent
              opacity={baseOpacity}
            />
          </mesh>
          <mesh position={[0, floorOffsetY + 0.03, 0]}>
            <cylinderGeometry args={[0.21, 0.26, 0.06, 18]} />
            <meshStandardMaterial
              color="#142138"
              metalness={0.88}
              roughness={0.22}
              transparent
              opacity={baseOpacity}
            />
          </mesh>
          <group ref={floatBodyRef}>
            <mesh castShadow>
              <sphereGeometry args={[0.22, 22, 22]} />
              <meshPhysicalMaterial
                color={colorHex}
                emissive={colorHex}
                emissiveIntensity={emissiveBoost * 0.78}
                roughness={0.14}
                metalness={0.62}
                clearcoat={0.85}
                clearcoatRoughness={0.12}
                transparent={dimmed}
                opacity={baseOpacity}
              />
            </mesh>
            <mesh ref={spinARef} rotation={[Math.PI * 0.42, 0, 0]}>
              <torusGeometry args={[0.33, 0.015, 8, 32]} />
              <meshStandardMaterial color="#8FB0DB" metalness={0.92} roughness={0.16} />
            </mesh>
          </group>
        </group>
      )}

      {/* AUDIENCE_SEAT: Sculpted curved theatre loge booth + luminous deck puddle */}
      {node.kind === 'AUDIENCE_SEAT' && (
        <group position={[0, -0.22, 0]} rotation={[0, facingYaw, 0]}>
          <FloorGlowPad
            y={-0.115}
            radius={1.52}
            colorHex={colorHex}
            intensity={dimmed ? 0.25 : 1.88}
          />
          <mesh position={[0, 0, 0]} castShadow receiveShadow>
            <cylinderGeometry args={[0.48, 0.56, 0.13, 30]} />
            <meshStandardMaterial
              color="#141F34"
              metalness={0.86}
              roughness={0.24}
              transparent={dimmed}
              opacity={baseOpacity}
            />
          </mesh>
          <mesh position={[0, 0.1, 0]} castShadow>
            <cylinderGeometry args={[0.36, 0.42, 0.09, 26]} />
            <meshPhysicalMaterial
              color={colorHex}
              emissive={colorHex}
              emissiveIntensity={emissiveBoost * 1.35}
              roughness={node.state === 'PASS' ? 0.18 : 0.38}
              metalness={0.5}
              clearcoat={0.7}
              clearcoatRoughness={0.15}
              transparent={node.state === 'INSUFFICIENT' || dimmed}
              opacity={node.state === 'INSUFFICIENT' ? 0.5 * baseOpacity : baseOpacity}
            />
          </mesh>
          <mesh rotation={[Math.PI / 2, 0, 0]} position={[0, 0.075, 0]}>
            <torusGeometry args={[0.45, 0.022, 8, 36]} />
            <meshStandardMaterial
              color={colorHex}
              emissive={colorHex}
              emissiveIntensity={emissiveBoost * 0.95}
              metalness={0.78}
              roughness={0.22}
            />
          </mesh>
          <mesh rotation={[Math.PI / 2, 0, -Math.PI * 0.89]} position={[0, 0.22, 0]} castShadow>
            <torusGeometry args={[0.47, 0.046, 8, 24, Math.PI * 0.78]} />
            <meshStandardMaterial
              color="#223352"
              emissive={colorHex}
              emissiveIntensity={0.28}
              metalness={0.88}
              roughness={0.22}
            />
          </mesh>
          {node.state === 'HOLD' && (
            <mesh ref={spinARef} position={[0, 0.52, 0]} rotation={[0.22, 0, 0]}>
              <torusGeometry args={[0.33, 0.024, 10, 32]} />
              <meshStandardMaterial color="#FF5364" emissive="#FF5364" emissiveIntensity={1.8} />
            </mesh>
          )}
        </group>
      )}

      {/* GHOST: Hovering wireframe holographic crystal + expanding deck sonar ripple */}
      {node.kind === 'GHOST' && (
        <group>
          <mesh position={[0, floorOffsetY * 0.5, 0]}>
            <cylinderGeometry args={[0.008, 0.012, Math.abs(floorOffsetY), 6]} />
            <meshBasicMaterial color="#9FB4D9" transparent opacity={0.24 * baseOpacity} />
          </mesh>
          <mesh
            ref={sonarRef}
            rotation={[Math.PI / 2, 0, 0]}
            position={[0, floorOffsetY + 0.02, 0]}
          >
            <torusGeometry args={[0.34, 0.014, 8, 32]} />
            <meshBasicMaterial color="#9FB4D9" transparent opacity={0.38 * baseOpacity} />
          </mesh>
          <group ref={floatBodyRef}>
            <mesh ref={spinARef}>
              <octahedronGeometry args={[0.31, 0]} />
              <shaderMaterial
                ref={ghostMatRef}
                vertexShader={GHOST_SCANLINE_VERTEX}
                fragmentShader={GHOST_SCANLINE_FRAGMENT}
                uniforms={ghostUniforms}
                transparent
                depthWrite={false}
                wireframe
              />
            </mesh>
            <mesh ref={spinBRef} rotation={[Math.PI * 0.45, 0, 0]}>
              <torusGeometry args={[0.44, 0.013, 8, 32]} />
              <meshBasicMaterial color="#9FB4D9" transparent opacity={0.46 * baseOpacity} />
            </mesh>
          </group>
        </group>
      )}
    </group>
  );
};
