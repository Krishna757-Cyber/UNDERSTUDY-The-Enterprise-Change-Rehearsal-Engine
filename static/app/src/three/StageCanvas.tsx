import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  BarChart3,
  Box,
  FileText,
  Headphones,
  Layers,
  Play,
  Rocket,
  ShieldCheck,
  UserCheck,
  Users,
} from 'lucide-react';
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
import { GRADE_BY_VERDICT, LightingGradeConfig, easeInOutCubic, lerpGrade } from './grading';
import { StageGraph, StageNode, stateColorHex } from './layout';
import {
  DustMotes,
  EdgeLightPulses,
  StageArchitecture,
  buildCurvedEdgePoints,
} from './StageArchitecture';
import { StageNodeView } from './StageNodes';

export type SignatureTransitionKind = 'NONE' | 'LIGHTS_UP' | 'MATERIALISE' | 'SWEEP' | 'CRACK';

export type CameraPreset = 'THREE_QUARTER' | 'FRONT_HOUSE' | 'TOP_PLOT' | 'DAIS_CLOSE';

const CAMERA_PRESETS: Record<
  CameraPreset,
  { pos: [number, number, number]; target: [number, number, number] }
> = {
  THREE_QUARTER: { pos: [0, 9.6, 19.2], target: [0, 0.85, 0.7] },
  FRONT_HOUSE: { pos: [0, 4.4, 17.6], target: [0, 0.9, 1.2] },
  TOP_PLOT: { pos: [0, 22.8, 3.6], target: [0, 0.4, 0.2] },
  DAIS_CLOSE: { pos: [-4.4, 3.8, 6.2], target: [0, 0.85, 0] },
};

export interface StageCanvasProps {
  graph: StageGraph;
  verdictOverall: VerdictOverall;
  qualityTier: QualityTier;
  selectedNodeId: string | null;
  highlightPathToGo: boolean;
  transitionCue: SignatureTransitionKind;
  cameraPreset?: CameraPreset;
  cameraPresetNonce?: number;
  autoOrbit?: boolean;
  storyProgress?: number; // 0..1 when driving Story Mode camera
  onSelectNode: (node: StageNode | null) => void;
}

function compactNodeLabel(raw: string): string {
  const clean = raw.replace(/^\[Understudy Demo\]\s*/i, '').trim();
  return clean.length > 21 ? `${clean.slice(0, 20)}…` : clean;
}

function renderNodeGlyph(node: StageNode, accent: string): React.ReactNode {
  const size = 12;
  const props = { size, color: accent, strokeWidth: 2, 'aria-hidden': true as const };
  if (node.kind === 'CORE') return <Layers {...props} />;
  if (node.kind === 'WORK_ITEM') return <Box {...props} />;
  if (node.kind === 'PAGE') return <FileText {...props} />;
  if (node.kind === 'PERSON') return <UserCheck {...props} />;
  if (node.kind === 'GHOST') return <AlertTriangle {...props} />;
  if (node.kind === 'CLAIM') {
    if (/release|ship|approval/i.test(node.label)) return <Rocket {...props} />;
    return <ShieldCheck {...props} />;
  }
  if (node.kind === 'AUDIENCE_SEAT') {
    if (/sales/i.test(node.label)) return <BarChart3 {...props} />;
    if (/support/i.test(node.label)) return <Headphones {...props} />;
    if (/on-call|oncall/i.test(node.label)) return <Play {...props} />;
    if (/leader/i.test(node.label)) return <Users {...props} />;
    return <Headphones {...props} />;
  }
  return <Box {...props} />;
}

function resolvePillAccent(node: StageNode, isFocused: boolean): string {
  if (isFocused) return '#36D9FF';
  if (node.pathStepNumber === 1 && node.kind === 'CLAIM') return '#A78BFA';
  if (node.state === 'HOLD') {
    if (node.kind === 'CORE') return '#EC4899';
    if (node.kind === 'CLAIM') return '#F43F5E';
    return '#FF5364';
  }
  if (node.state === 'PASS' && node.kind === 'AUDIENCE_SEAT') return '#34D399';
  if (node.state === 'PASS') return '#48D9A0';
  if (node.state === 'GHOST') return '#9FB4D9';
  if (node.state === 'REVIEW') {
    if (node.kind === 'CORE' || node.kind === 'CLAIM') return '#FFB547';
    if (node.kind === 'AUDIENCE_SEAT' && /leader/i.test(node.label)) return '#A78BFA';
    return '#36D9FF';
  }
  if (node.kind === 'CLAIM' && /release|approval/i.test(node.label)) return '#A78BFA';
  if (node.kind === 'AUDIENCE_SEAT') {
    if (/support/i.test(node.label)) return '#A78BFA';
    return '#36D9FF';
  }
  return stateColorHex(node.state);
}

function selectVisibleLabels(
  nodes: StageNode[],
  selectedNodeId: string | null,
  hoveredId: string | null,
): StageNode[] {
  const eligible = nodes.filter(
    (n) =>
      n.id === selectedNodeId ||
      n.id === hoveredId ||
      n.kind === 'CORE' ||
      n.kind === 'GHOST' ||
      n.kind === 'AUDIENCE_SEAT' ||
      n.kind === 'CLAIM' ||
      n.kind === 'PERSON',
  );
  const rank = (n: StageNode): number => {
    if (n.id === selectedNodeId) return 110;
    if (n.id === hoveredId) return 105;
    if (n.kind === 'CORE') return 95;
    if (n.kind === 'GHOST') return 85;
    if (n.kind === 'AUDIENCE_SEAT') return 75;
    if (n.kind === 'CLAIM') return 65;
    if (n.kind === 'PERSON') return 55;
    return 40;
  };
  return [...eligible].sort((a, b) => rank(b) - rank(a)).slice(0, 18);
}

function StageSceneContent({
  graph,
  verdictOverall,
  qualityTier,
  selectedNodeId,
  hoveredId,
  setHoveredId,
  highlightPathToGo,
  transitionCue,
  cameraPreset = 'THREE_QUARTER',
  cameraPresetNonce = 0,
  autoOrbit = false,
  storyProgress,
  visibleLabels,
  labelDomMapRef,
  onSelectNode,
  onQualityDowngrade,
}: StageCanvasProps & {
  hoveredId: string | null;
  setHoveredId: (id: string | null) => void;
  visibleLabels: StageNode[];
  labelDomMapRef: React.RefObject<Map<string, HTMLDivElement>>;
  onQualityDowngrade: () => void;
}) {
  const { gl, camera } = useThree();
  const controlsRef = useRef<OrbitControlsImpl | null>(null);

  const keyLightRef = useRef<THREE.DirectionalLight>(null);
  const fillLightRef = useRef<THREE.DirectionalLight>(null);
  const rimLightRef = useRef<THREE.PointLight>(null);

  const prevOverallRef = useRef<VerdictOverall>(verdictOverall);
  const gradeFromRef = useRef<LightingGradeConfig>(GRADE_BY_VERDICT[verdictOverall]);
  const gradeToRef = useRef<LightingGradeConfig>(GRADE_BY_VERDICT[verdictOverall]);
  const gradeCurrentRef = useRef<LightingGradeConfig>({ ...GRADE_BY_VERDICT[verdictOverall] });
  const gradeAnimRef = useRef(1);
  const transitionTimerRef = useRef(2);
  const chromaOffsetVec = useMemo(() => new THREE.Vector2(0, 0), []);
  const projVec = useMemo(() => new THREE.Vector3(), []);
  const flightActiveRef = useRef(typeof storyProgress !== 'number');
  const flightPosVec = useMemo(() => new THREE.Vector3(0, 9.6, 19.2), []);
  const flightTargetVec = useMemo(() => new THREE.Vector3(0, 0.85, 0.7), []);

  useEffect(() => {
    if (cameraPresetNonce > 0 && typeof storyProgress !== 'number') {
      const cfg = CAMERA_PRESETS[cameraPreset];
      flightPosVec.set(...cfg.pos);
      flightTargetVec.set(...cfg.target);
      flightActiveRef.current = true;
    }
  }, [cameraPreset, cameraPresetNonce, storyProgress, flightPosVec, flightTargetVec]);

  useEffect(() => {
    document.body.style.cursor = hoveredId ? 'pointer' : 'auto';
    return () => {
      document.body.style.cursor = 'auto';
    };
  }, [hoveredId]);

  useEffect(() => {
    if (prevOverallRef.current !== verdictOverall) {
      gradeFromRef.current = { ...gradeCurrentRef.current };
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

  const curvedEdges = useMemo(
    () =>
      graph.edges
        .map((edge) => {
          const from = byId.get(edge.fromId);
          const to = byId.get(edge.toId);
          if (!from || !to) return null;
          return {
            edge,
            from,
            to,
            points: buildCurvedEdgePoints(from.position, to.position),
          };
        })
        .filter((x): x is NonNullable<typeof x> => x !== null),
    [graph.edges, byId],
  );

  const [bloomState, setBloomState] = useState({
    threshold: GRADE_BY_VERDICT[verdictOverall].bloomThreshold,
    intensity: GRADE_BY_VERDICT[verdictOverall].bloomIntensity,
    saturation: GRADE_BY_VERDICT[verdictOverall].saturation,
    chromaActive: false,
  });

  const tmpKeyColor = useMemo(() => new THREE.Color(), []);
  const tmpFillColor = useMemo(() => new THREE.Color(), []);
  const tmpAccentFrom = useMemo(() => new THREE.Color(), []);
  const tmpAccentTo = useMemo(() => new THREE.Color(), []);
  const targetLook = useMemo(() => new THREE.Vector3(0, 0.5, 1.2), []);
  const targetCam = useMemo(() => new THREE.Vector3(0, 10.4, 19.6), []);

  useFrame((_, delta) => {
    transitionTimerRef.current += delta;

    if (gradeAnimRef.current < 1) {
      gradeAnimRef.current = Math.min(1, gradeAnimRef.current + delta / 0.9);
      const interpolated = lerpGrade(
        gradeFromRef.current,
        gradeToRef.current,
        gradeAnimRef.current,
        tmpKeyColor,
        tmpFillColor,
      );
      const tEase = easeInOutCubic(gradeAnimRef.current);
      const accentHex = `#${tmpAccentFrom
        .set(gradeFromRef.current.accentColor)
        .lerp(tmpAccentTo.set(gradeToRef.current.accentColor), tEase)
        .getHexString()}`;
      gradeCurrentRef.current = {
        ...interpolated,
        keyColor: `#${tmpKeyColor.getHexString()}`,
        fillColor: `#${tmpFillColor.getHexString()}`,
        accentColor: accentHex,
      };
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
      if (rimLightRef.current) {
        rimLightRef.current.color.set(accentHex);
      }
      const chromaActive = transitionCue !== 'NONE' && transitionTimerRef.current < 0.8;
      chromaOffsetVec.set(chromaActive ? 0.0008 : 0, 0);
      setBloomState({
        threshold: interpolated.bloomThreshold,
        intensity: interpolated.bloomIntensity,
        saturation: interpolated.saturation,
        chromaActive,
      });
    } else if (qualityTier === 'Performance') {
      gl.toneMappingExposure = GRADE_BY_VERDICT[verdictOverall].exposure;
    }

    if (typeof storyProgress === 'number') {
      const p = storyProgress;
      const angle = 0.14 + p * 0.82;
      const radius = 19.6 - p * 4.8;
      camera.position.lerp(
        targetCam.set(Math.sin(angle) * radius, 10.2 - p * 2.3, Math.cos(angle) * radius),
        0.1,
      );
      camera.lookAt(0, 0.5, 1.2);
    } else if (flightActiveRef.current && controlsRef.current) {
      camera.position.lerp(flightPosVec, 0.1);
      controlsRef.current.target.lerp(flightTargetVec, 0.12);
      controlsRef.current.update();
      if (
        camera.position.distanceTo(flightPosVec) < 0.08 &&
        controlsRef.current.target.distanceTo(flightTargetVec) < 0.06
      ) {
        flightActiveRef.current = false;
      }
    } else if (selectedNodeId && byId.has(selectedNodeId) && controlsRef.current) {
      const node = byId.get(selectedNodeId)!;
      targetLook.set(node.position[0], node.position[1], node.position[2]);
      controlsRef.current.target.lerp(targetLook, 0.12);
    }

    // True character-width 2D screen-space collision avoidance + Story Mode card masking
    const map = labelDomMapRef.current;
    if (map) {
      camera.updateMatrixWorld();
      const placed: { x: number; y: number; halfW: number }[] = [];
      const inStory = typeof storyProgress === 'number';
      for (const n of visibleLabels) {
        const el = map.get(n.id);
        if (!el) continue;
        const yOff = n.kind === 'CORE' ? 1.48 : n.kind === 'AUDIENCE_SEAT' ? 0.56 : 0.68;
        projVec.set(n.position[0], n.position[1] + yOff, n.position[2]).project(camera);
        if (projVec.z > 1 || projVec.z < -1) {
          el.style.opacity = '0';
          continue;
        }
        const labelLen = compactNodeLabel(n.label).length + (n.pathStepNumber ? 3 : 0);
        const halfW = Math.min(14, Math.max(4.8, labelLen * 0.36 + 2.2));
        const xPct = Math.min(97 - halfW, Math.max(halfW + 3, (projVec.x * 0.5 + 0.5) * 100));
        let yPct = Math.min(82, Math.max(14, (-projVec.y * 0.5 + 0.5) * 100));
        const isPriority = n.id === selectedNodeId || n.id === hoveredId || n.kind === 'CORE';
        if (inStory && n.kind === 'CORE' && n.id !== selectedNodeId && n.id !== hoveredId) {
          el.style.opacity = '0';
          continue;
        }
        // Only mask non-priority labels inside the Story Mode card bounds so the Core and bottom seats stay visible
        const cueRightPct = window.innerWidth < 1360 ? 44 : 40;
        if (inStory && !isPriority && xPct - halfW < cueRightPct && yPct > 44 && yPct < 92) {
          el.style.opacity = '0';
          continue;
        }
        const overlaps = (cx: number, cy: number) =>
          placed.some(
            (p) => Math.abs(p.x - cx) < p.halfW + halfW + 1.4 && Math.abs(p.y - cy) < 6.8,
          );

        if (overlaps(xPct, yPct)) {
          const nudgedY = Math.max(9, yPct - 7.2);
          if (!overlaps(xPct, nudgedY)) {
            yPct = nudgedY;
          } else if (!isPriority) {
            el.style.opacity = '0';
            continue;
          }
        }
        placed.push({ x: xPct, y: yPct, halfW });
        el.style.left = `${xPct.toFixed(2)}%`;
        el.style.top = `${yPct.toFixed(2)}%`;
        el.style.opacity = '1';
      }
    }
  });

  const activeGrade = GRADE_BY_VERDICT[verdictOverall];
  const dustCount = qualityTier === 'Cinematic' ? 750 : qualityTier === 'Balanced' ? 460 : 240;
  const lightsUpBoost =
    transitionCue === 'LIGHTS_UP' && transitionTimerRef.current < 1.4
      ? 1 - transitionTimerRef.current / 1.4
      : 0;
  const pulseProgress =
    transitionCue === 'LIGHTS_UP' && transitionTimerRef.current < 1.35
      ? transitionTimerRef.current / 1.35
      : 0;

  return (
    <>
      <PerformanceMonitor onDecline={onQualityDowngrade} />
      <color attach="background" args={['#05070C']} />
      <fog attach="fog" args={['#05070C', 20, 46]} />

      <hemisphereLight args={['#B8D0F8', '#080D18', 0.34]} />
      <ambientLight intensity={0.22} />
      <directionalLight
        ref={keyLightRef}
        castShadow
        shadow-mapSize={[1024, 1024]}
        shadow-camera-left={-12}
        shadow-camera-right={12}
        shadow-camera-top={12}
        shadow-camera-bottom={-12}
        shadow-bias={-0.0005}
        shadow-normalBias={0.02}
        position={activeGrade.keyPos}
        intensity={activeGrade.keyIntensity}
        color={activeGrade.keyColor}
      />
      <directionalLight
        ref={fillLightRef}
        position={[8, 6, -6]}
        intensity={activeGrade.fillIntensity}
        color={activeGrade.fillColor}
      />
      <pointLight
        ref={rimLightRef}
        position={[0, 2.2, 0]}
        intensity={0.95}
        distance={14}
        decay={2}
        color={activeGrade.accentColor}
      />

      <StageArchitecture
        qualityTier={qualityTier}
        gradeRef={gradeCurrentRef}
        verdictAccentHex={stateColorHex(
          verdictOverall === 'GO'
            ? 'PASS'
            : verdictOverall === 'HOLD'
              ? 'HOLD'
              : verdictOverall === 'REVIEW'
                ? 'REVIEW'
                : 'INSUFFICIENT',
        )}
        keyHex={activeGrade.keyColor}
        fillHex={activeGrade.fillColor}
        sweepActive={transitionCue === 'SWEEP'}
        pulseProgress={pulseProgress}
        renderSpotCones={qualityTier !== 'Performance'}
      />

      <DustMotes count={dustCount} gradeRef={gradeCurrentRef} />

      <EdgeLightPulses
        edges={graph.edges}
        nodeMap={byId}
        accentHex={transitionCue === 'LIGHTS_UP' ? '#48D9A0' : activeGrade.accentColor}
        lightsUpBoost={lightsUpBoost}
      />

      {/* Curved Architectural Graph Edges */}
      {curvedEdges.map(({ edge, from, to, points }) => {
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
            points={points}
            color={edgeColor}
            lineWidth={edge.brokenAdjacent ? 1.85 : 0.85}
            transparent
            opacity={dimmed ? 0.08 : edge.brokenAdjacent ? 0.92 : 0.44}
            dashed={edge.dashed}
            dashScale={4}
          />
        );
      })}

      {/* Procedural Multi-Part Stage Nodes */}
      {graph.nodes.map((node) => (
        <StageNodeView
          key={node.id}
          node={node}
          selected={selectedNodeId === node.id}
          hovered={hoveredId === node.id}
          dimmed={activeNeighborIds ? !activeNeighborIds.has(node.id) : false}
          highlightPath={highlightPathToGo}
          crackActive={transitionCue === 'CRACK'}
          onHover={setHoveredId}
          onSelect={(n) => onSelectNode(n)}
        />
      ))}

      {typeof storyProgress !== 'number' && (
        <OrbitControls
          ref={controlsRef}
          target={[0, 0.85, 0.7]}
          enableDamping
          dampingFactor={0.08}
          autoRotate={Boolean(autoOrbit && !selectedNodeId)}
          autoRotateSpeed={0.55}
          minDistance={4}
          maxDistance={28}
          maxPolarAngle={Math.PI * 0.47}
          onStart={() => {
            flightActiveRef.current = false;
          }}
        />
      )}

      {qualityTier !== 'Performance' && (
        <EffectComposer multisampling={0}>
          <Bloom
            blendFunction={BlendFunction.SCREEN}
            luminanceThreshold={Math.min(0.64, bloomState.threshold)}
            intensity={bloomState.intensity * 1.48}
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
  const [contextLost, setContextLost] = useState(false);
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const labelDomMapRef = useRef<Map<string, HTMLDivElement>>(new Map());

  const visibleLabels = useMemo(
    () => selectVisibleLabels(props.graph.nodes, props.selectedNodeId, hoveredId),
    [props.graph.nodes, props.selectedNodeId, hoveredId],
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
        minBlockSize: props.storyProgress !== undefined ? '340px' : '420px',
        position: 'relative',
        backgroundColor: '#05070C',
      }}
    >
      <Canvas
        shadows
        dpr={adaptiveTier === 'Cinematic' ? [1, 2] : adaptiveTier === 'Balanced' ? [1, 1.5] : 1}
        frameloop={paused ? 'never' : 'always'}
        camera={{
          position: props.storyProgress !== undefined ? [0, 9.6, 19.2] : [0, 11.4, 22.4],
          fov: 40,
          near: 0.1,
          far: 80,
        }}
        gl={{
          alpha: false,
          antialias: adaptiveTier !== 'Performance',
          powerPreference: 'high-performance',
          toneMapping: THREE.ACESFilmicToneMapping,
          outputColorSpace: THREE.SRGBColorSpace,
        }}
        onPointerMissed={() => props.onSelectNode(null)}
        onCreated={({ gl }) => {
          const dom = gl.domElement;
          dom.addEventListener('webglcontextlost', (ev) => {
            ev.preventDefault();
            setContextLost(true);
          });
          dom.addEventListener('webglcontextrestored', () => {
            setContextLost(false);
          });
        }}
      >
        <StageSceneContent
          {...props}
          hoveredId={hoveredId}
          setHoveredId={setHoveredId}
          visibleLabels={visibleLabels}
          labelDomMapRef={labelDomMapRef}
          qualityTier={adaptiveTier}
          onQualityDowngrade={() =>
            setAdaptiveTier((cur) => (cur === 'Cinematic' ? 'Balanced' : 'Performance'))
          }
        />
      </Canvas>

      {contextLost && (
        <div
          role="status"
          style={{
            position: 'absolute',
            inset: 0,
            zIndex: 20,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            backgroundColor: 'rgba(5, 7, 12, 0.86)',
            color: '#F3F7FC',
            fontSize: '13px',
            padding: '16px',
            textAlign: 'center',
          }}
        >
          WebGL context paused by GPU. Switch to 2D Plot or reload to restore 3D Stage.
        </div>
      )}

      {/* Projected 2D label layer with screen-space collision avoidance */}
      <div
        aria-hidden="true"
        style={{
          position: 'absolute',
          inset: 0,
          overflow: 'hidden',
          pointerEvents: 'none',
        }}
      >
        {visibleLabels.map((n) => {
          const stateHex = stateColorHex(n.state);
          const isFocused = props.selectedNodeId === n.id || hoveredId === n.id;
          const accentHex = resolvePillAccent(n, isFocused);
          const useDotOnly = n.kind === 'PERSON';
          return (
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
                transform: 'translate(-50%, -88%)',
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                opacity: 0,
              }}
            >
              <div
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '7px',
                  background: `linear-gradient(135deg, ${accentHex}54 0%, rgba(16, 20, 52, 0.90) 75%)`,
                  backdropFilter: 'blur(12px)',
                  borderWidth: '1.75px',
                  borderStyle: n.state === 'GHOST' ? 'dashed' : 'solid',
                  borderColor: accentHex,
                  borderRadius: '999px',
                  padding: '4px 12px 4px 7px',
                  color: '#FFFFFF',
                  fontFamily: 'var(--font-ui)',
                  fontSize: '11.5px',
                  fontWeight: 600,
                  letterSpacing: '0.01em',
                  whiteSpace: 'nowrap',
                  boxShadow: `0 0 26px ${accentHex}84, inset 0 1px 0 rgba(255,255,255,0.34)`,
                  transition: 'border-color 150ms ease, box-shadow 150ms ease',
                }}
              >
                {useDotOnly ? (
                  <span
                    style={{
                      inlineSize: '7px',
                      blockSize: '7px',
                      borderRadius: '50%',
                      backgroundColor: stateHex,
                      boxShadow: `0 0 8px ${stateHex}`,
                      flexShrink: 0,
                    }}
                  />
                ) : (
                  <span
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      inlineSize: '20px',
                      blockSize: '20px',
                      borderRadius: '50%',
                      backgroundColor: `${accentHex}34`,
                      border: `1px solid ${accentHex}66`,
                      flexShrink: 0,
                    }}
                  >
                    {renderNodeGlyph(n, '#F8FAFC')}
                  </span>
                )}
                <span>
                  {n.pathStepNumber ? `#${n.pathStepNumber} ` : ''}
                  {compactNodeLabel(n.label)}
                </span>
              </div>
              <div
                style={{
                  inlineSize: '1.5px',
                  blockSize: n.kind === 'CORE' ? '16px' : '12px',
                  background: `linear-gradient(180deg, ${accentHex}, ${accentHex}33)`,
                  boxShadow: `0 0 6px ${accentHex}88`,
                }}
              />
              <span
                style={{
                  inlineSize: '5px',
                  blockSize: '5px',
                  borderRadius: '50%',
                  backgroundColor: accentHex,
                  boxShadow: `0 0 8px ${accentHex}`,
                }}
              />
            </div>
          );
        })}
      </div>
    </div>
  );
};

export default StageCanvas;
