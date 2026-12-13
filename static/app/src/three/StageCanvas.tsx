import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { Line, OrbitControls, PerformanceMonitor } from '@react-three/drei';
import {
  Bloom,
  ChromaticAberration,
  EffectComposer,
  HueSaturation,
  Noise,
  ToneMapping,
  Vignette,
} from '@react-three/postprocessing';
import { BlendFunction, ToneMappingMode } from 'postprocessing';
import * as THREE from 'three';
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib';
import type { QualityTier, VerdictOverall } from '../api/types';
import { GRADE_BY_VERDICT, lerpGrade } from './grading';
import { stateColorHex, type StageGraph, type StageNode } from './layout';

export type SignatureTransitionKind = 'NONE' | 'LIGHTS_UP' | 'MATERIALISE' | 'SWEEP' | 'CRACK';

interface StageCanvasProps {
  graph: StageGraph;
  verdictOverall: VerdictOverall;
  qualityTier: QualityTier;
  selectedNodeId: string | null;
  highlightPathToGo: boolean;
  transitionCue: SignatureTransitionKind;
  storyProgress?: number; // 0..1 when driving Story Mode camera
  onSelectNode: (node: StageNode | null) => void;
}

const SPOT_CONE_VERTEX = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

// Clamp base base factor >= 0.0001 so HLSL pow(0.0, 1.8) never produces NaN on Windows GPUs.
const SPOT_CONE_FRAGMENT = /* glsl */ `
  uniform vec3 uColor;
  uniform float uOpacity;
  uniform float uTime;
  varying vec2 vUv;
  void main() {
    float safeY = clamp(vUv.y, 0.0001, 1.0);
    float fade = pow(safeY, 1.8) * 0.34 * smoothstep(0.0, 0.12, vUv.y);
    float shimmer = 0.85 + 0.15 * sin(vUv.x * 18.0 + uTime * 0.8);
    gl_FragColor = vec4(uColor, fade * uOpacity * shimmer);
  }
`;

const GHOST_SCANLINE_VERTEX = /* glsl */ `
  varying vec3 vPos;
  void main() {
    vPos = position;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const GHOST_SCANLINE_FRAGMENT = /* glsl */ `
  uniform vec3 uColor;
  uniform float uTime;
  uniform float uMaterialise;
  varying vec3 vPos;
  void main() {
    float breath = 0.30 + 0.08 * sin(uTime * 3.77); // ~0.6 Hz
    float scan = step(0.42, fract(vPos.y * 6.0 - uTime * 0.55));
    float alpha = mix(breath * (0.65 + 0.35 * scan), 0.92, uMaterialise);
    gl_FragColor = vec4(uColor, alpha);
  }
`;

function compactNodeLabel(raw: string): string {
  const clean = raw.replace(/^\[Understudy Demo\]\s*/i, '').trim();
  return clean.length > 18 ? `${clean.slice(0, 17)}…` : clean;
}

function selectVisibleLabels(nodes: StageNode[], selectedNodeId: string | null): StageNode[] {
  // Keep 3D stage readable: show primary structure/actors by default plus any selected node.
  const eligible = nodes.filter(
    (n) =>
      n.id === selectedNodeId ||
      n.kind === 'CORE' ||
      n.kind === 'GHOST' ||
      n.kind === 'AUDIENCE_SEAT' ||
      n.kind === 'CLAIM' ||
      n.kind === 'PERSON',
  );
  const prioritized = [...eligible].sort((a, b) => {
    const score = (n: StageNode) =>
      n.id === selectedNodeId
        ? 100
        : n.kind === 'CORE'
          ? 90
          : n.kind === 'GHOST'
            ? 85
            : n.kind === 'AUDIENCE_SEAT'
              ? 75
              : n.kind === 'CLAIM'
                ? 65
                : 50;
    return score(b) - score(a);
  });
  const accepted: StageNode[] = [];
  for (const candidate of prioritized) {
    if (accepted.length >= 16) break;
    const tooClose = accepted.some((other) => {
      const dx = candidate.position[0] - other.position[0];
      const dz = candidate.position[2] - other.position[2];
      return Math.abs(dx) < 3.2 && Math.abs(dz) < 1.8 && candidate.id !== selectedNodeId;
    });
    if (!tooClose) accepted.push(candidate);
  }
  return accepted;
}

function DustMotes({
  count,
  speed,
  jitter,
  rise,
  colorHex,
}: {
  count: number;
  speed: number;
  jitter: number;
  rise: number;
  colorHex: string;
}) {
  const pointsRef = useRef<THREE.Points>(null);

  const positions = useMemo(() => {
    const arr = new Float32Array(count * 3);
    for (let i = 0; i < count; i += 1) {
      const r = 1.5 + ((i * 73) % 100) * 0.1;
      const theta = ((i * 137.5) % 360) * (Math.PI / 180);
      arr[i * 3] = Math.cos(theta) * r;
      arr[i * 3 + 1] = 0.3 + ((i * 29) % 55) * 0.09;
      arr[i * 3 + 2] = Math.sin(theta) * r;
    }
    return arr;
  }, [count]);

  const geom = useMemo(() => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    return g;
  }, [positions]);

  useEffect(() => () => geom.dispose(), [geom]);

  useFrame((state, delta) => {
    if (!pointsRef.current) return;
    const attr = pointsRef.current.geometry.getAttribute('position') as THREE.BufferAttribute;
    const arr = attr.array as Float32Array;
    const t = state.clock.elapsedTime;
    for (let i = 0; i < count; i += 1) {
      const ix = i * 3;
      let y = (arr[ix + 1] ?? 1) + rise * delta + Math.sin(t * speed + i) * jitter * 0.004;
      if (y > 5.5) y = 0.3;
      if (y < 0.2) y = 5.2;
      arr[ix + 1] = y;
      arr[ix] = (arr[ix] ?? 0) + Math.cos(t * speed + i * 0.7) * jitter * 0.003;
    }
    attr.needsUpdate = true;
  });

  return (
    <points ref={pointsRef} geometry={geom}>
      <pointsMaterial
        color={colorHex}
        size={0.055}
        sizeAttenuation
        transparent
        opacity={0.55}
        depthWrite={false}
      />
    </points>
  );
}

function StageNodeView({
  node,
  selected,
  dimmed,
  highlightPath,
  materialiseFactor,
  onHover,
  onSelect,
}: {
  node: StageNode;
  selected: boolean;
  dimmed: boolean;
  highlightPath: boolean;
  materialiseFactor: number;
  onHover: (id: string | null) => void;
  onSelect: (node: StageNode) => void;
}) {
  const meshRef = useRef<THREE.Mesh>(null);
  const color = stateColorHex(node.state);

  const ghostMat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        uniforms: {
          uColor: { value: new THREE.Color('#9FB4D9') },
          uTime: { value: 0 },
          uMaterialise: { value: 0 },
        },
        vertexShader: GHOST_SCANLINE_VERTEX,
        fragmentShader: GHOST_SCANLINE_FRAGMENT,
        transparent: true,
        wireframe: true,
        depthWrite: false,
      }),
    [],
  );

  useEffect(() => () => ghostMat.dispose(), [ghostMat]);

  useFrame((state) => {
    ghostMat.uniforms.uTime!.value = state.clock.elapsedTime;
    ghostMat.uniforms.uMaterialise!.value = materialiseFactor;
    if (meshRef.current && node.kind === 'CORE') {
      meshRef.current.rotation.y += 0.002;
    }
    if (meshRef.current && node.kind === 'PAGE') {
      meshRef.current.lookAt(0, node.position[1], 0);
    }
  });

  const scale = selected ? 1.28 : 1;
  const opacity = dimmed ? 0.24 : node.kind === 'GHOST' ? 0.35 : 0.94;

  return (
    <group position={node.position}>
      {node.kind === 'GHOST' ? (
        <mesh
          ref={meshRef}
          material={ghostMat}
          scale={scale}
          onPointerOver={(e) => {
            e.stopPropagation();
            onHover(node.id);
          }}
          onPointerOut={() => onHover(null)}
          onClick={(e) => {
            e.stopPropagation();
            onSelect(node);
          }}
        >
          <octahedronGeometry args={[0.38, 0]} />
        </mesh>
      ) : (
        <mesh
          ref={meshRef}
          scale={scale}
          onPointerOver={(e) => {
            e.stopPropagation();
            onHover(node.id);
          }}
          onPointerOut={() => onHover(null)}
          onClick={(e) => {
            e.stopPropagation();
            onSelect(node);
          }}
        >
          {node.kind === 'CORE' && <icosahedronGeometry args={[0.72, 1]} />}
          {node.kind === 'CLAIM' && <octahedronGeometry args={[0.34, 0]} />}
          {node.kind === 'WORK_ITEM' && <boxGeometry args={[0.34, 0.34, 0.34]} />}
          {node.kind === 'PAGE' && <planeGeometry args={[0.52, 0.68]} />}
          {node.kind === 'PERSON' && <sphereGeometry args={[0.3, 18, 18]} />}
          {node.kind === 'AUDIENCE_SEAT' && (
            <cylinderGeometry
              args={[0.42, 0.46, node.state === 'PASS' ? 0.32 : 0.16, 16, 1, node.state === 'HOLD']}
            />
          )}
          <meshStandardMaterial
            color={color}
            emissive={color}
            emissiveIntensity={selected ? 1.05 : node.state === 'HOLD' ? 0.65 : 0.45}
            roughness={0.35}
            metalness={0.25}
            transparent={dimmed || node.kind === 'AUDIENCE_SEAT'}
            opacity={opacity}
            wireframe={node.hypotheticalResolved}
            side={node.kind === 'PAGE' ? THREE.DoubleSide : THREE.FrontSide}
          />
        </mesh>
      )}

      {(selected || (highlightPath && node.onPathToGo)) && (
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.22, 0]}>
          <ringGeometry args={[0.52, 0.6, 24]} />
          <meshBasicMaterial color="#36D9FF" side={THREE.DoubleSide} />
        </mesh>
      )}
    </group>
  );
}

function StageSceneContent({
  graph,
  visibleLabels,
  labelDomMapRef,
  verdictOverall,
  qualityTier,
  selectedNodeId,
  highlightPathToGo,
  transitionCue,
  storyProgress,
  onSelectNode,
  onQualityDowngrade,
}: StageCanvasProps & {
  visibleLabels: StageNode[];
  labelDomMapRef: React.RefObject<Map<string, HTMLDivElement>>;
  onQualityDowngrade: () => void;
}) {
  const { gl, camera } = useThree();
  const controlsRef = useRef<OrbitControlsImpl | null>(null);
  const [hoveredId, setHoveredId] = useState<string | null>(null);

  const keyLightRef = useRef<THREE.DirectionalLight>(null);
  const fillLightRef = useRef<THREE.DirectionalLight>(null);
  const prevOverallRef = useRef<VerdictOverall>(verdictOverall);
  const gradeFromRef = useRef(GRADE_BY_VERDICT[verdictOverall]);
  const gradeToRef = useRef(GRADE_BY_VERDICT[verdictOverall]);
  const gradeAnimRef = useRef(1);
  const transitionTimerRef = useRef(0);
  const chromaOffsetVec = useMemo(() => new THREE.Vector2(0, 0), []);
  const projVec = useMemo(() => new THREE.Vector3(), []);

  const sweepConeRef = useRef<THREE.Mesh>(null);
  const sweepMat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        uniforms: {
          uColor: { value: new THREE.Color('#36D9FF') },
          uOpacity: { value: 0.35 },
          uTime: { value: 0 },
        },
        vertexShader: SPOT_CONE_VERTEX,
        fragmentShader: SPOT_CONE_FRAGMENT,
        transparent: true,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
      }),
    [],
  );

  useEffect(() => () => sweepMat.dispose(), [sweepMat]);

  useEffect(() => {
    if (prevOverallRef.current !== verdictOverall) {
      gradeFromRef.current = GRADE_BY_VERDICT[prevOverallRef.current];
      gradeToRef.current = GRADE_BY_VERDICT[verdictOverall];
      gradeAnimRef.current = 0;
      prevOverallRef.current = verdictOverall;
    }
  }, [verdictOverall]);

  useEffect(() => {
    if (transitionCue !== 'NONE') {
      transitionTimerRef.current = 0;
    }
  }, [transitionCue]);

  const byId = useMemo(() => new Map(graph.nodes.map((n) => [n.id, n])), [graph.nodes]);

  const activeNeighborIds = useMemo(() => {
    const focus = selectedNodeId ?? hoveredId;
    if (!focus) return null;
    const set = new Set<string>([focus]);
    for (const e of graph.edges) {
      if (e.fromId === focus) set.add(e.toId);
      if (e.toId === focus) set.add(e.fromId);
    }
    return set;
  }, [graph.edges, hoveredId, selectedNodeId]);

  const [bloomState, setBloomState] = useState({
    threshold: GRADE_BY_VERDICT[verdictOverall].bloomThreshold,
    intensity: GRADE_BY_VERDICT[verdictOverall].bloomIntensity,
    saturation: GRADE_BY_VERDICT[verdictOverall].saturation,
    dustSpeed: GRADE_BY_VERDICT[verdictOverall].dustSpeed,
    dustJitter: GRADE_BY_VERDICT[verdictOverall].dustJitter,
    dustRise: GRADE_BY_VERDICT[verdictOverall].dustRise,
    chromaActive: false,
  });

  const tmpKeyColor = useMemo(() => new THREE.Color(), []);
  const tmpFillColor = useMemo(() => new THREE.Color(), []);
  const targetLook = useMemo(() => new THREE.Vector3(0, 0.4, 1.4), []);
  const targetCam = useMemo(() => new THREE.Vector3(0, 10.0, 18.8), []);

  useFrame((state, delta) => {
    if (gradeAnimRef.current < 1) {
      gradeAnimRef.current = Math.min(1, gradeAnimRef.current + delta / 0.9);
      const interpolated = lerpGrade(
        gradeFromRef.current,
        gradeToRef.current,
        gradeAnimRef.current,
        tmpKeyColor,
        tmpFillColor,
      );
      gl.toneMappingExposure = interpolated.exposure;
      if (keyLightRef.current) {
        keyLightRef.current.color.copy(tmpKeyColor);
        keyLightRef.current.intensity = interpolated.keyIntensity;
        keyLightRef.current.position.set(...interpolated.keyPos);
      }
      if (fillLightRef.current) {
        fillLightRef.current.color.copy(tmpFillColor);
        fillLightRef.current.intensity = interpolated.fillIntensity;
      }
      const chromaActive = transitionCue !== 'NONE' && transitionTimerRef.current < 0.8;
      chromaOffsetVec.set(chromaActive ? 0.0008 : 0, 0);
      setBloomState({
        threshold: interpolated.bloomThreshold,
        intensity: interpolated.bloomIntensity,
        saturation: interpolated.saturation,
        dustSpeed: interpolated.dustSpeed,
        dustJitter: interpolated.dustJitter,
        dustRise: interpolated.dustRise,
        chromaActive,
      });
    } else if (qualityTier === 'Performance') {
      gl.toneMappingExposure = GRADE_BY_VERDICT[verdictOverall].exposure;
    }

    transitionTimerRef.current += delta;
    sweepMat.uniforms.uTime!.value = state.clock.elapsedTime;
    if (sweepConeRef.current) {
      if (transitionCue === 'SWEEP') {
        sweepConeRef.current.rotation.y = Math.sin(state.clock.elapsedTime * 1.4) * 0.8;
        sweepMat.uniforms.uOpacity!.value = 0.58;
      } else {
        sweepConeRef.current.rotation.y = 0;
        sweepMat.uniforms.uOpacity!.value = verdictOverall === 'GO' ? 0.42 : 0.24;
      }
    }

    if (typeof storyProgress === 'number') {
      const p = storyProgress;
      const angle = -0.35 + p * 1.15;
      const radius = 19.2 - p * 4.8;
      camera.position.lerp(
        targetCam.set(Math.sin(angle) * radius, 9.8 - p * 2.2, Math.cos(angle) * radius),
        0.1,
      );
      camera.lookAt(0, 0.4, 1.4);
    } else if (selectedNodeId && byId.has(selectedNodeId) && controlsRef.current) {
      const node = byId.get(selectedNodeId)!;
      targetLook.set(node.position[0], node.position[1], node.position[2]);
      controlsRef.current.target.lerp(targetLook, 0.12);
    }

    // Project collision-avoided labels smoothly into pure DOM overlay without React re-renders
    const map = labelDomMapRef.current;
    if (map) {
      camera.updateMatrixWorld();
      for (const n of visibleLabels) {
        const el = map.get(n.id);
        if (!el) continue;
        projVec.set(n.position[0], n.position[1] + 0.7, n.position[2]).project(camera);
        if (projVec.z > 1 || projVec.z < -1) {
          el.style.opacity = '0';
          continue;
        }
        const xPct = Math.min(92, Math.max(8, (projVec.x * 0.5 + 0.5) * 100));
        const yPct = Math.min(89, Math.max(10, (-projVec.y * 0.5 + 0.5) * 100));
        el.style.left = `${xPct.toFixed(2)}%`;
        el.style.top = `${yPct.toFixed(2)}%`;
        el.style.opacity = '1';
      }
    }
  });

  const materialiseFactor = transitionCue === 'MATERIALISE' ? 0.85 : 0;
  const dustCount = qualityTier === 'Cinematic' ? 900 : qualityTier === 'Balanced' ? 540 : 280;

  return (
    <>
      <PerformanceMonitor onDecline={onQualityDowngrade} />
      <color attach="background" args={['#05070C']} />
      <fog attach="fog" args={['#05070C', 18, 42]} />

      <ambientLight intensity={0.28} />
      <directionalLight
        ref={keyLightRef}
        position={GRADE_BY_VERDICT[verdictOverall].keyPos}
        intensity={GRADE_BY_VERDICT[verdictOverall].keyIntensity}
        color={GRADE_BY_VERDICT[verdictOverall].keyColor}
      />
      <directionalLight
        ref={fillLightRef}
        position={[8, 6, -6]}
        intensity={GRADE_BY_VERDICT[verdictOverall].fillIntensity}
        color={GRADE_BY_VERDICT[verdictOverall].fillColor}
      />

      {/* Procedural Stage Floor & Dais */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.05, 0]}>
        <circleGeometry args={[12.5, 64]} />
        <meshStandardMaterial color="#080B12" roughness={0.85} metalness={0.15} />
      </mesh>
      <mesh position={[0, 0.15, 0]}>
        <cylinderGeometry args={[1.45, 1.65, 0.3, 24]} />
        <meshStandardMaterial color="#101827" roughness={0.55} metalness={0.4} />
      </mesh>

      {/* Volumetric Spotlight Cone */}
      <mesh ref={sweepConeRef} position={[0, 5.2, 1.5]} material={sweepMat}>
        <coneGeometry args={[4.4, 10.2, 24, 1, true]} />
      </mesh>

      <DustMotes
        count={dustCount}
        speed={bloomState.dustSpeed}
        jitter={bloomState.dustJitter}
        rise={bloomState.dustRise}
        colorHex={GRADE_BY_VERDICT[verdictOverall].accentColor}
      />

      {/* Verified Edges */}
      {graph.edges.map((edge) => {
        const from = byId.get(edge.fromId);
        const to = byId.get(edge.toId);
        if (!from || !to) return null;
        const dimmed = activeNeighborIds
          ? !activeNeighborIds.has(from.id) && !activeNeighborIds.has(to.id)
          : false;
        const edgeColor = edge.brokenAdjacent
          ? '#FF5364'
          : edge.provenance === 'TWG'
            ? '#A78BFA'
            : transitionCue === 'LIGHTS_UP'
              ? '#48D9A0'
              : '#36D9FF';
        return (
          <Line
            key={edge.id}
            points={[from.position, to.position]}
            color={edgeColor}
            lineWidth={edge.brokenAdjacent ? 1.8 : 1}
            transparent
            opacity={dimmed ? 0.09 : edge.brokenAdjacent ? 0.78 : 0.35}
            dashed={edge.dashed}
            dashScale={4}
          />
        );
      })}

      {/* Stage Nodes */}
      {graph.nodes.map((node) => (
        <StageNodeView
          key={node.id}
          node={node}
          selected={selectedNodeId === node.id}
          dimmed={activeNeighborIds ? !activeNeighborIds.has(node.id) : false}
          highlightPath={highlightPathToGo}
          materialiseFactor={materialiseFactor}
          onHover={setHoveredId}
          onSelect={(n) => onSelectNode(n)}
        />
      ))}

      {typeof storyProgress !== 'number' && (
        <OrbitControls
          ref={controlsRef}
          target={[0, 0.4, 1.4]}
          enableDamping
          dampingFactor={0.08}
          minDistance={4}
          maxDistance={28}
          maxPolarAngle={Math.PI * 0.47}
        />
      )}

      {qualityTier !== 'Performance' && (
        <EffectComposer multisampling={0}>
          <Bloom
            blendFunction={BlendFunction.SCREEN}
            luminanceThreshold={bloomState.threshold}
            intensity={bloomState.intensity}
            mipmapBlur
          />
          <HueSaturation saturation={bloomState.saturation} />
          <Vignette offset={0.28} darkness={0.35} />
          <Noise
            blendFunction={BlendFunction.SOFT_LIGHT}
            premultiply
            opacity={qualityTier === 'Cinematic' ? 0.03 : 0.015}
          />
          {bloomState.chromaActive ? (
            <ChromaticAberration
              blendFunction={BlendFunction.NORMAL}
              offset={chromaOffsetVec}
              radialModulation={false}
              modulationOffset={0.15}
            />
          ) : (
            <></>
          )}
          <ToneMapping mode={ToneMappingMode.ACES_FILMIC} />
        </EffectComposer>
      )}
    </>
  );
}

const StageCanvas: React.FC<StageCanvasProps> = (props) => {
  const [paused, setPaused] = useState(typeof document !== 'undefined' ? document.hidden : false);
  const [adaptiveTier, setAdaptiveTier] = useState<QualityTier>(props.qualityTier);
  const containerRef = useRef<HTMLDivElement>(null);
  const labelDomMapRef = useRef<Map<string, HTMLDivElement>>(new Map());

  const visibleLabels = useMemo(
    () => selectVisibleLabels(props.graph.nodes, props.selectedNodeId),
    [props.graph.nodes, props.selectedNodeId],
  );

  useEffect(() => {
    setAdaptiveTier(props.qualityTier);
  }, [props.qualityTier]);

  useEffect(() => {
    const onVis = () => setPaused(document.hidden);
    document.addEventListener('visibilitychange', onVis);
    return () => document.removeEventListener('visibilitychange', onVis);
  }, []);

  const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.key === 'Escape') {
      props.onSelectNode(null);
      return;
    }
    if (e.key === 'Tab' && props.graph.nodes.length > 0) {
      e.preventDefault();
      const idx = props.graph.nodes.findIndex((n) => n.id === props.selectedNodeId);
      const next = props.graph.nodes[(idx + 1) % props.graph.nodes.length];
      if (next) props.onSelectNode(next);
    }
  };

  return (
    <div
      ref={containerRef}
      tabIndex={0}
      onKeyDown={handleKeyDown}
      aria-label="Interactive 3D Stage Canvas. Press Tab to cycle nodes, Escape to reset selection."
      style={{
        inlineSize: '100%',
        blockSize: '100%',
        minBlockSize: '420px',
        position: 'relative',
        backgroundColor: '#05070C',
      }}
    >
      <Canvas
        dpr={adaptiveTier === 'Cinematic' ? [1, 2] : adaptiveTier === 'Balanced' ? [1, 1.5] : 1}
        frameloop={paused ? 'never' : 'always'}
        camera={{ position: [0, 10.0, 18.8], fov: 40, near: 0.1, far: 80 }}
        gl={{
          alpha: false,
          antialias: adaptiveTier !== 'Performance',
          powerPreference: 'high-performance',
          toneMapping: THREE.ACESFilmicToneMapping,
          outputColorSpace: THREE.SRGBColorSpace,
        }}
        onPointerMissed={() => props.onSelectNode(null)}
      >
        <StageSceneContent
          {...props}
          visibleLabels={visibleLabels}
          labelDomMapRef={labelDomMapRef}
          qualityTier={adaptiveTier}
          onQualityDowngrade={() =>
            setAdaptiveTier((cur) => (cur === 'Cinematic' ? 'Balanced' : 'Performance'))
          }
        />
      </Canvas>

      {/* Projected 2D label layer without nested React roots */}
      <div
        aria-hidden="true"
        style={{
          position: 'absolute',
          inset: 0,
          overflow: 'hidden',
          pointerEvents: 'none',
        }}
      >
        {visibleLabels.map((n) => (
          <div
            key={`lbl-${n.id}`}
            ref={(el) => {
              if (el) labelDomMapRef.current.set(n.id, el);
              else labelDomMapRef.current.delete(n.id);
            }}
            style={{
              position: 'absolute',
              left: '50%',
              top: '50%',
              transform: 'translate(-50%, -50%)',
              backgroundColor: 'rgba(8, 11, 18, 0.82)',
              border: `1px solid ${props.selectedNodeId === n.id ? '#36D9FF' : 'rgba(150,185,235,0.22)'}`,
              borderRadius: '6px',
              padding: '2px 7px',
              color: '#F3F7FC',
              fontFamily: 'var(--font-mono)',
              fontSize: '10px',
              whiteSpace: 'nowrap',
              opacity: 0,
              transition: 'border-color 150ms ease',
            }}
          >
            {n.pathStepNumber ? `#${n.pathStepNumber} ` : ''}
            {compactNodeLabel(n.label)}
          </div>
        ))}
      </div>
    </div>
  );
};

export default StageCanvas;
