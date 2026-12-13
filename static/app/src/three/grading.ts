import * as THREE from 'three';
import type { VerdictOverall } from '../api/types';

export interface LightingGradeConfig {
  keyColor: string;
  keyPos: [number, number, number];
  keyIntensity: number;
  fillColor: string;
  fillIntensity: number;
  accentColor: string;
  exposure: number;
  bloomThreshold: number;
  bloomIntensity: number;
  saturation: number;
  dustSpeed: number;
  dustJitter: number;
  dustRise: number;
}

export const GRADE_BY_VERDICT: Record<VerdictOverall, LightingGradeConfig> = {
  HOLD: {
    keyColor: '#FF5364',
    keyPos: [-9, 3.6, 4.5],
    keyIntensity: 2.3,
    fillColor: '#668CFF',
    fillIntensity: 0.75,
    accentColor: '#FF5364',
    exposure: 0.85,
    bloomThreshold: 0.85,
    bloomIntensity: 0.35,
    saturation: -0.12,
    dustSpeed: 0.14,
    dustJitter: 0.45,
    dustRise: -0.02,
  },
  REVIEW: {
    keyColor: '#FFB547',
    keyPos: [0.5, 12, 2.5],
    keyIntensity: 2.4,
    fillColor: '#98A8C4',
    fillIntensity: 0.9,
    accentColor: '#FFB547',
    exposure: 0.95,
    bloomThreshold: 0.85,
    bloomIntensity: 0.45,
    saturation: 0,
    dustSpeed: 0.2,
    dustJitter: 0.08,
    dustRise: 0.04,
  },
  GO: {
    keyColor: '#FFE9C7',
    keyPos: [4, 10, 6],
    keyIntensity: 2.8,
    fillColor: '#FFE4BC',
    fillIntensity: 1.05,
    accentColor: '#48D9A0',
    exposure: 1.1,
    bloomThreshold: 0.8,
    bloomIntensity: 0.55,
    saturation: 0.08,
    dustSpeed: 0.22,
    dustJitter: 0.02,
    dustRise: 0.18,
  },
  INSUFFICIENT_EVIDENCE: {
    keyColor: '#7C8AA5',
    keyPos: [-3, 9, 5],
    keyIntensity: 1.65,
    fillColor: '#4C5B78',
    fillIntensity: 0.65,
    accentColor: '#7C8AA5',
    exposure: 0.8,
    bloomThreshold: 0.9,
    bloomIntensity: 0.25,
    saturation: -0.2,
    dustSpeed: 0.08,
    dustJitter: 0.05,
    dustRise: 0.0,
  },
};

export function easeInOutCubic(t: number): number {
  const x = Math.max(0, Math.min(1, t));
  return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
}

export function lerpGrade(
  from: LightingGradeConfig,
  to: LightingGradeConfig,
  rawT: number,
  outKeyColor: THREE.Color,
  outFillColor: THREE.Color,
): {
  exposure: number;
  keyIntensity: number;
  fillIntensity: number;
  keyPos: [number, number, number];
  bloomThreshold: number;
  bloomIntensity: number;
  saturation: number;
  dustSpeed: number;
  dustJitter: number;
  dustRise: number;
} {
  const t = easeInOutCubic(rawT);
  outKeyColor.set(from.keyColor).lerp(new THREE.Color(to.keyColor), t);
  outFillColor.set(from.fillColor).lerp(new THREE.Color(to.fillColor), t);
  const lerp = (a: number, b: number) => a + (b - a) * t;
  return {
    exposure: lerp(from.exposure, to.exposure),
    keyIntensity: lerp(from.keyIntensity, to.keyIntensity),
    fillIntensity: lerp(from.fillIntensity, to.fillIntensity),
    keyPos: [
      lerp(from.keyPos[0], to.keyPos[0]),
      lerp(from.keyPos[1], to.keyPos[1]),
      lerp(from.keyPos[2], to.keyPos[2]),
    ],
    bloomThreshold: lerp(from.bloomThreshold, to.bloomThreshold),
    bloomIntensity: lerp(from.bloomIntensity, to.bloomIntensity),
    saturation: lerp(from.saturation, to.saturation),
    dustSpeed: lerp(from.dustSpeed, to.dustSpeed),
    dustJitter: lerp(from.dustJitter, to.dustJitter),
    dustRise: lerp(from.dustRise, to.dustRise),
  };
}
