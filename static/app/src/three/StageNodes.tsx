import React, { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { StageNode, stateColorHex } from './layout';
import { GHOST_SCANLINE_FRAGMENT, GHOST_SCANLINE_VERTEX } from './StageShaders';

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
  const spinARef = useRef<THREE.Mesh>(null);
  const spinBRef = useRef<THREE.Mesh>(null);
  const ghostMatRef = useRef<THREE.ShaderMaterial>(null);

  const colorHex = stateColorHex(node.state);
  const baseOpacity = dimmed ? 0.24 : 1;
  const emissiveBoost = selected || hovered ? 1.55 : node.state === 'HOLD' ? 1.05 : 0.72;
  const floorOffsetY = -node.position[1];

  const facingYaw = useMemo(
    () => Math.atan2(-node.position[0], -node.position[2]),
    [node.position],
  );

  const ghostUniforms = useMemo(
    () => ({
      uTime: { value: 0 },
      uColor: { value: new THREE.Color('#9FB4D9') },
    }),
    [],
  );

  useFrame(({ clock }, delta) => {
    if (ghostMatRef.current?.uniforms.uTime) {
      ghostMatRef.current.uniforms.uTime.value = clock.elapsedTime;
    }
    if (node.kind === 'CORE') {
      if (spinARef.current) {
        spinARef.current.rotation.z += delta * 0.48;
        spinARef.current.rotation.x += delta * 0.18;
      }
      if (spinBRef.current) {
        spinBRef.current.rotation.z -= delta * 0.34;
        spinBRef.current.rotation.y += delta * 0.25;
      }
    } else if (node.kind === 'CLAIM' || node.kind === 'GHOST') {
      if (spinARef.current) {
        spinARef.current.rotation.y += delta * (node.kind === 'GHOST' ? 0.6 : 0.32);
      }
      if (node.kind === 'GHOST' && spinBRef.current) {
        const s = 1 + Math.sin(clock.elapsedTime * 3.77) * 0.06;
        spinBRef.current.scale.set(s, s, s);
      }
    }
    if (crackActive && node.state === 'HOLD' && groupRef.current) {
      groupRef.current.position.y = node.position[1] + Math.sin(clock.elapsedTime * 19) * 0.025;
    } else if (groupRef.current) {
      groupRef.current.position.y = node.position[1];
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
      {/* Path-to-Go or Selection Halo */}
      {(selected || (highlightPath && node.onPathToGo)) && (
        <mesh
          rotation={[Math.PI / 2, 0, 0]}
          position={[0, node.kind === 'AUDIENCE_SEAT' ? 0.14 : 0, 0]}
        >
          <torusGeometry args={[node.kind === 'CORE' ? 1.15 : 0.62, 0.024, 10, 44]} />
          <meshStandardMaterial
            color="#36D9FF"
            emissive="#36D9FF"
            emissiveIntensity={selected ? 1.85 : 1.05}
            transparent
            opacity={baseOpacity}
          />
        </mesh>
      )}

      {/* CORE: Gyroscopic crystal core centered over the dais */}
      {node.kind === 'CORE' && (
        <group>
          <mesh>
            <icosahedronGeometry args={[0.5, 0]} />
            <meshStandardMaterial
              color={colorHex}
              emissive={colorHex}
              emissiveIntensity={emissiveBoost * 1.15}
              roughness={0.22}
              metalness={0.55}
              transparent={dimmed}
              opacity={baseOpacity}
            />
          </mesh>
          <mesh ref={spinARef} rotation={[0.45, 0.2, 0]}>
            <torusGeometry args={[0.74, 0.022, 10, 48]} />
            <meshStandardMaterial
              color="#7AA6D8"
              emissive={colorHex}
              emissiveIntensity={0.35}
              metalness={0.86}
              roughness={0.24}
            />
          </mesh>
          <mesh ref={spinBRef} rotation={[-0.65, 0.4, 0.3]}>
            <torusGeometry args={[0.92, 0.016, 8, 56]} />
            <meshStandardMaterial
              color="#36D9FF"
              emissive="#36D9FF"
              emissiveIntensity={0.4}
              metalness={0.88}
              roughness={0.22}
            />
          </mesh>
        </group>
      )}

      {/* CLAIM: Floating diamond crystal with orbital bezel + grounded drop-pin */}
      {node.kind === 'CLAIM' && (
        <group>
          <mesh position={[0, floorOffsetY * 0.5, 0]}>
            <cylinderGeometry args={[0.01, 0.02, Math.abs(floorOffsetY), 6]} />
            <meshStandardMaterial
              color="#1F2E47"
              metalness={0.7}
              roughness={0.4}
              transparent
              opacity={baseOpacity * 0.7}
            />
          </mesh>
          <mesh position={[0, floorOffsetY + 0.02, 0]}>
            <cylinderGeometry args={[0.14, 0.17, 0.04, 16]} />
            <meshStandardMaterial
              color="#10192A"
              metalness={0.8}
              roughness={0.3}
              transparent
              opacity={baseOpacity}
            />
          </mesh>
          <mesh ref={spinARef}>
            <octahedronGeometry args={[0.27, 0]} />
            <meshStandardMaterial
              color={colorHex}
              emissive={colorHex}
              emissiveIntensity={emissiveBoost}
              roughness={0.22}
              metalness={0.48}
              transparent={dimmed}
              opacity={baseOpacity}
            />
          </mesh>
          <mesh rotation={[Math.PI * 0.38, 0.25, 0]}>
            <torusGeometry args={[0.37, 0.014, 8, 32]} />
            <meshStandardMaterial
              color="#8AA4C8"
              emissive={colorHex}
              emissiveIntensity={0.28}
              metalness={0.85}
              roughness={0.25}
            />
          </mesh>
        </group>
      )}

      {/* WORK_ITEM: Grounded architectural telemetry tower rising from the stage floor */}
      {node.kind === 'WORK_ITEM' && (
        <group>
          <mesh position={[0, floorOffsetY * 0.5 - 0.03, 0]}>
            <boxGeometry args={[0.22, Math.max(0.28, Math.abs(floorOffsetY) + 0.04), 0.22]} />
            <meshStandardMaterial
              color="#0F1828"
              metalness={0.78}
              roughness={0.34}
              transparent={dimmed}
              opacity={baseOpacity}
            />
          </mesh>
          <mesh position={[0, 0.03, 0]}>
            <boxGeometry args={[0.27, 0.075, 0.27]} />
            <meshStandardMaterial
              color={colorHex}
              emissive={colorHex}
              emissiveIntensity={emissiveBoost * 0.85}
              roughness={0.28}
              metalness={0.45}
              transparent={dimmed}
              opacity={baseOpacity}
            />
          </mesh>
        </group>
      )}

      {/* PAGE: Confluence lectern & frosted dark slate slab oriented toward Core */}
      {node.kind === 'PAGE' && (
        <group rotation={[0, facingYaw, 0]}>
          <mesh position={[0, floorOffsetY * 0.5, 0]}>
            <cylinderGeometry args={[0.02, 0.03, Math.max(0.2, Math.abs(floorOffsetY)), 8]} />
            <meshStandardMaterial
              color="#182438"
              metalness={0.8}
              roughness={0.32}
              transparent
              opacity={baseOpacity * 0.8}
            />
          </mesh>
          <mesh position={[0, floorOffsetY + 0.02, 0]}>
            <cylinderGeometry args={[0.16, 0.2, 0.04, 16]} />
            <meshStandardMaterial
              color="#10192A"
              metalness={0.82}
              roughness={0.3}
              transparent
              opacity={baseOpacity}
            />
          </mesh>
          <mesh>
            <boxGeometry args={[0.42, 0.54, 0.045]} />
            <meshStandardMaterial
              color="#121E32"
              emissive={colorHex}
              emissiveIntensity={emissiveBoost * 0.28}
              roughness={0.28}
              metalness={0.62}
              transparent={dimmed}
              opacity={baseOpacity}
            />
          </mesh>
          <mesh position={[0, 0.25, 0.026]}>
            <boxGeometry args={[0.38, 0.045, 0.015]} />
            <meshStandardMaterial
              color={colorHex}
              emissive={colorHex}
              emissiveIntensity={emissiveBoost}
              roughness={0.2}
            />
          </mesh>
        </group>
      )}

      {/* PERSON: Wing beacon column + sphere + equatorial halo */}
      {node.kind === 'PERSON' && (
        <group>
          <mesh position={[0, floorOffsetY * 0.5, 0]}>
            <cylinderGeometry args={[0.028, 0.048, Math.max(0.2, Math.abs(floorOffsetY)), 10]} />
            <meshStandardMaterial
              color="#162236"
              metalness={0.82}
              roughness={0.3}
              transparent
              opacity={baseOpacity}
            />
          </mesh>
          <mesh position={[0, floorOffsetY + 0.03, 0]}>
            <cylinderGeometry args={[0.2, 0.25, 0.06, 18]} />
            <meshStandardMaterial
              color="#10192A"
              metalness={0.85}
              roughness={0.28}
              transparent
              opacity={baseOpacity}
            />
          </mesh>
          <mesh>
            <sphereGeometry args={[0.21, 20, 20]} />
            <meshStandardMaterial
              color={colorHex}
              emissive={colorHex}
              emissiveIntensity={emissiveBoost * 0.78}
              roughness={0.28}
              metalness={0.42}
              transparent={dimmed}
              opacity={baseOpacity}
            />
          </mesh>
          <mesh rotation={[Math.PI * 0.42, 0, 0]}>
            <torusGeometry args={[0.31, 0.014, 8, 32]} />
            <meshStandardMaterial color="#7C98BF" metalness={0.86} roughness={0.24} />
          </mesh>
        </group>
      )}

      {/* AUDIENCE_SEAT: Two-tier theatre seat pedestal with emissive rim and HOLD warning halo */}
      {node.kind === 'AUDIENCE_SEAT' && (
        <group position={[0, -0.22, 0]}>
          <mesh position={[0, 0, 0]}>
            <cylinderGeometry args={[0.46, 0.54, 0.14, 28]} />
            <meshStandardMaterial
              color="#101828"
              metalness={0.8}
              roughness={0.32}
              transparent={dimmed}
              opacity={baseOpacity}
            />
          </mesh>
          <mesh position={[0, 0.11, 0]}>
            <cylinderGeometry args={[0.35, 0.41, 0.1, 24]} />
            <meshStandardMaterial
              color={colorHex}
              emissive={colorHex}
              emissiveIntensity={emissiveBoost * 0.55}
              roughness={node.state === 'PASS' ? 0.26 : 0.52}
              metalness={0.4}
              transparent={node.state === 'INSUFFICIENT' || dimmed}
              opacity={node.state === 'INSUFFICIENT' ? 0.5 * baseOpacity : baseOpacity}
            />
          </mesh>
          <mesh rotation={[Math.PI / 2, 0, 0]} position={[0, 0.08, 0]}>
            <torusGeometry args={[0.44, 0.02, 8, 36]} />
            <meshStandardMaterial
              color={colorHex}
              emissive={colorHex}
              emissiveIntensity={emissiveBoost * 0.9}
            />
          </mesh>
          {node.state === 'HOLD' && (
            <mesh position={[0, 0.48, 0]} rotation={[0.25, 0, 0]}>
              <torusGeometry args={[0.32, 0.022, 10, 32]} />
              <meshStandardMaterial color="#FF5364" emissive="#FF5364" emissiveIntensity={1.65} />
            </mesh>
          )}
        </group>
      )}

      {/* GHOST: Wireframe holographic crystal + scan ring for missing context */}
      {node.kind === 'GHOST' && (
        <group>
          <mesh position={[0, floorOffsetY * 0.5, 0]}>
            <cylinderGeometry args={[0.008, 0.012, Math.abs(floorOffsetY), 6]} />
            <meshBasicMaterial color="#9FB4D9" transparent opacity={0.22 * baseOpacity} />
          </mesh>
          <mesh ref={spinARef}>
            <octahedronGeometry args={[0.3, 0]} />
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
            <torusGeometry args={[0.42, 0.012, 8, 32]} />
            <meshBasicMaterial color="#9FB4D9" transparent opacity={0.42 * baseOpacity} />
          </mesh>
        </group>
      )}
    </group>
  );
};
