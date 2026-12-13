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
  const emissiveBoost = selected || hovered ? 1.65 : node.state === 'HOLD' ? 1.1 : 0.78;
  const floorOffsetY = -node.position[1];
  const towerHeight = Math.max(0.34, Math.abs(floorOffsetY) + 0.04);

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
        spinARef.current.rotation.y += delta * (node.kind === 'GHOST' ? 0.65 : 0.32);
      }
      if (node.kind === 'GHOST' && spinBRef.current) {
        const s = 1 + Math.sin(clock.elapsedTime * 3.77) * 0.08;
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
      {/* Selection or Path-to-Go Beacon Halo */}
      {(selected || (highlightPath && node.onPathToGo)) && (
        <mesh
          rotation={[Math.PI / 2, 0, 0]}
          position={[0, node.kind === 'AUDIENCE_SEAT' ? -0.18 : 0, 0]}
        >
          <torusGeometry args={[node.kind === 'CORE' ? 1.18 : 0.64, 0.024, 10, 44]} />
          <meshStandardMaterial
            color="#36D9FF"
            emissive="#36D9FF"
            emissiveIntensity={selected ? 1.95 : 1.1}
            transparent
            opacity={baseOpacity}
          />
        </mesh>
      )}

      {/* CORE: Sculpted energy prism + vertical light stem onto Dais + counter-rotating chrome/cyan gimbals */}
      {node.kind === 'CORE' && (
        <group>
          <mesh position={[0, -0.34, 0]}>
            <cylinderGeometry args={[0.045, 0.085, 0.46, 16]} />
            <meshStandardMaterial
              color="#22324F"
              emissive={colorHex}
              emissiveIntensity={0.42}
              metalness={0.88}
              roughness={0.2}
            />
          </mesh>
          <mesh>
            <icosahedronGeometry args={[0.48, 0]} />
            <meshStandardMaterial
              color={colorHex}
              emissive={colorHex}
              emissiveIntensity={emissiveBoost * 1.22}
              roughness={0.18}
              metalness={0.58}
              transparent={dimmed}
              opacity={baseOpacity}
            />
          </mesh>
          <mesh ref={spinARef} rotation={[0.45, 0.2, 0]}>
            <torusGeometry args={[0.76, 0.024, 10, 48]} />
            <meshStandardMaterial
              color="#8BB8EB"
              emissive={colorHex}
              emissiveIntensity={0.38}
              metalness={0.92}
              roughness={0.18}
            />
          </mesh>
          <mesh ref={spinBRef} rotation={[-0.65, 0.4, 0.3]}>
            <torusGeometry args={[0.95, 0.017, 8, 56]} />
            <meshStandardMaterial
              color="#36D9FF"
              emissive="#36D9FF"
              emissiveIntensity={0.52}
              metalness={0.9}
              roughness={0.18}
            />
          </mesh>
        </group>
      )}

      {/* CLAIM: Crystal octahedron + chamfered chrome orbital frame + grounded floor collar */}
      {node.kind === 'CLAIM' && (
        <group>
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
          <mesh ref={spinARef}>
            <octahedronGeometry args={[0.27, 0]} />
            <meshStandardMaterial
              color={colorHex}
              emissive={colorHex}
              emissiveIntensity={emissiveBoost}
              roughness={0.18}
              metalness={0.52}
              transparent={dimmed}
              opacity={baseOpacity}
            />
          </mesh>
          <mesh rotation={[Math.PI * 0.38, 0.25, 0]}>
            <torusGeometry args={[0.39, 0.017, 8, 32]} />
            <meshStandardMaterial
              color="#9AB6DC"
              emissive={colorHex}
              emissiveIntensity={0.32}
              metalness={0.9}
              roughness={0.18}
            />
          </mesh>
        </group>
      )}

      {/* WORK_ITEM: Chamfered dark telemetry tower with recessed glowing stage-facing seam */}
      {node.kind === 'WORK_ITEM' && (
        <group rotation={[0, facingYaw, 0]}>
          <mesh position={[0, floorOffsetY * 0.5 - 0.03, 0]}>
            <boxGeometry args={[0.22, towerHeight, 0.22]} />
            <meshStandardMaterial
              color="#121D32"
              metalness={0.84}
              roughness={0.26}
              transparent={dimmed}
              opacity={baseOpacity}
            />
          </mesh>
          <mesh position={[0, floorOffsetY * 0.5 - 0.02, 0.114]}>
            <boxGeometry args={[0.045, towerHeight * 0.72, 0.015]} />
            <meshStandardMaterial
              color={colorHex}
              emissive={colorHex}
              emissiveIntensity={emissiveBoost * 0.82}
              roughness={0.2}
              transparent={dimmed}
              opacity={baseOpacity}
            />
          </mesh>
          <mesh position={[0, 0.03, 0]}>
            <boxGeometry args={[0.28, 0.07, 0.28]} />
            <meshStandardMaterial
              color={colorHex}
              emissive={colorHex}
              emissiveIntensity={emissiveBoost * 0.92}
              roughness={0.22}
              metalness={0.55}
              transparent={dimmed}
              opacity={baseOpacity}
            />
          </mesh>
        </group>
      )}

      {/* PAGE: Confluence glass-slate lectern with brushed aluminum side stanchions + header glow */}
      {node.kind === 'PAGE' && (
        <group rotation={[0, facingYaw, 0]}>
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
          <mesh position={[0, floorOffsetY + 0.02, 0]}>
            <cylinderGeometry args={[0.17, 0.21, 0.04, 16]} />
            <meshStandardMaterial
              color="#142138"
              metalness={0.86}
              roughness={0.24}
              transparent
              opacity={baseOpacity}
            />
          </mesh>
          <mesh>
            <boxGeometry args={[0.42, 0.54, 0.04]} />
            <meshStandardMaterial
              color="#142238"
              emissive={colorHex}
              emissiveIntensity={emissiveBoost * 0.34}
              roughness={0.22}
              metalness={0.7}
              transparent={dimmed}
              opacity={baseOpacity}
            />
          </mesh>
          <mesh position={[-0.22, 0, 0]}>
            <boxGeometry args={[0.03, 0.56, 0.055]} />
            <meshStandardMaterial color="#4D6891" metalness={0.9} roughness={0.2} />
          </mesh>
          <mesh position={[0.22, 0, 0]}>
            <boxGeometry args={[0.03, 0.56, 0.055]} />
            <meshStandardMaterial color="#4D6891" metalness={0.9} roughness={0.2} />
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
      )}

      {/* PERSON: Wing stepped plinth + chrome neck + lustrous specular sphere + gyro ring */}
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
          <mesh>
            <sphereGeometry args={[0.22, 22, 22]} />
            <meshStandardMaterial
              color={colorHex}
              emissive={colorHex}
              emissiveIntensity={emissiveBoost * 0.78}
              roughness={0.16}
              metalness={0.68}
              transparent={dimmed}
              opacity={baseOpacity}
            />
          </mesh>
          <mesh rotation={[Math.PI * 0.42, 0, 0]}>
            <torusGeometry args={[0.32, 0.015, 8, 32]} />
            <meshStandardMaterial color="#8FB0DB" metalness={0.9} roughness={0.18} />
          </mesh>
        </group>
      )}

      {/* AUDIENCE_SEAT: Sculpted curved theatre loge booth with rear backrest arc + deck glow */}
      {node.kind === 'AUDIENCE_SEAT' && (
        <group position={[0, -0.22, 0]} rotation={[0, facingYaw, 0]}>
          <mesh position={[0, 0, 0]}>
            <cylinderGeometry args={[0.48, 0.56, 0.13, 30]} />
            <meshStandardMaterial
              color="#141F34"
              metalness={0.86}
              roughness={0.24}
              transparent={dimmed}
              opacity={baseOpacity}
            />
          </mesh>
          <mesh position={[0, 0.1, 0]}>
            <cylinderGeometry args={[0.36, 0.42, 0.09, 26]} />
            <meshStandardMaterial
              color={colorHex}
              emissive={colorHex}
              emissiveIntensity={emissiveBoost * 0.58}
              roughness={node.state === 'PASS' ? 0.2 : 0.44}
              metalness={0.5}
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
          {/* Curved rear acoustic visor backrest cradling the loge from upstage */}
          <mesh rotation={[Math.PI / 2, 0, -Math.PI * 0.89]} position={[0, 0.22, 0]}>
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
            <mesh position={[0, 0.5, 0]} rotation={[0.22, 0, 0]}>
              <torusGeometry args={[0.33, 0.024, 10, 32]} />
              <meshStandardMaterial color="#FF5364" emissive="#FF5364" emissiveIntensity={1.75} />
            </mesh>
          )}
        </group>
      )}

      {/* GHOST: Holographic wireframe crystal + scan ring + deck sonar beacon */}
      {node.kind === 'GHOST' && (
        <group>
          <mesh position={[0, floorOffsetY * 0.5, 0]}>
            <cylinderGeometry args={[0.008, 0.012, Math.abs(floorOffsetY), 6]} />
            <meshBasicMaterial color="#9FB4D9" transparent opacity={0.24 * baseOpacity} />
          </mesh>
          <mesh rotation={[Math.PI / 2, 0, 0]} position={[0, floorOffsetY + 0.02, 0]}>
            <torusGeometry args={[0.38, 0.014, 8, 32]} />
            <meshBasicMaterial color="#9FB4D9" transparent opacity={0.38 * baseOpacity} />
          </mesh>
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
      )}
    </group>
  );
};
