export const MIN_MODEL_SCALE = 0.5;
export const MAX_MODEL_SCALE = 1.6;
export const MODEL_SCALE_STEP = 0.05;

export const MIN_YAW_DEG = -180;
export const MAX_YAW_DEG = 180;
export const MIN_PITCH_DEG = -60;
export const MAX_PITCH_DEG = 60;

export interface ThreeStageTransformState {
  yawDeg: number;
  pitchDeg: number;
  scale: number;
  wireframe: boolean;
  exploded: number;
}

export const DEFAULT_STAGE_TRANSFORM: Readonly<ThreeStageTransformState> = {
  yawDeg: 0,
  pitchDeg: 0,
  scale: 1,
  wireframe: false,
  exploded: 0,
};

export interface ThreeTextureLike {
  isTexture?: boolean;
  dispose: () => void;
}

export interface ThreeMaterialLike {
  wireframe?: boolean;
  needsUpdate: boolean;
  dispose: () => void;
  [key: string]: unknown;
}

export interface ThreeGeometryLike {
  dispose: () => void;
}

export interface ThreeObject3DLike {
  isMesh?: boolean;
  geometry?: ThreeGeometryLike;
  material?: ThreeMaterialLike | ThreeMaterialLike[];
  traverse: (callback: (object: ThreeObject3DLike) => void) => void;
}

/**
 * Clamp model scale to ergonomic inspection bounds [0.50, 1.60] with 2-decimal precision.
 */
export function clampModelScale(value: number): number {
  if (!Number.isFinite(value)) return DEFAULT_STAGE_TRANSFORM.scale;
  const clamped = Math.min(MAX_MODEL_SCALE, Math.max(MIN_MODEL_SCALE, value));
  return Math.round(clamped * 100) / 100;
}

/**
 * Clamp vertical pitch angle to [-60, 60] degrees to keep the product stage grounded.
 */
export function clampPitchDeg(deg: number): number {
  if (!Number.isFinite(deg)) return DEFAULT_STAGE_TRANSFORM.pitchDeg;
  return Math.round(Math.min(MAX_PITCH_DEG, Math.max(MIN_PITCH_DEG, deg)));
}

/**
 * Normalize horizontal yaw angle into [-180, 180] degrees.
 */
export function normalizeYawDeg(deg: number): number {
  if (!Number.isFinite(deg)) return DEFAULT_STAGE_TRANSFORM.yawDeg;
  let normalized = ((deg + 180) % 360 + 360) % 360 - 180;
  if (normalized === -180 && deg > 0) {
    normalized = 180;
  }
  const rounded = Math.round(normalized);
  return Object.is(rounded, -0) ? 0 : rounded;
}

export function degToRad(deg: number): number {
  return (deg * Math.PI) / 180;
}

export function radToDeg(rad: number): number {
  return (rad * 180) / Math.PI;
}

/**
 * Toggle wireframe mode across all meshes/materials inside a Three.js Object3D hierarchy
 * without tearing down or rebuilding the WebGL context.
 * Returns the number of unique materials updated.
 */
export function applyWireframeToObject3D(
  root: ThreeObject3DLike | null | undefined,
  enabled: boolean
): number {
  if (!root) return 0;
  const visited = new Set<ThreeMaterialLike>();

  root.traverse((node) => {
    if (!node.isMesh || !node.material) return;
    const materials = Array.isArray(node.material) ? node.material : [node.material];
    for (const mat of materials) {
      if (!mat || visited.has(mat)) continue;
      if ('wireframe' in mat) {
        mat.wireframe = enabled;
        mat.needsUpdate = true;
        visited.add(mat);
      }
    }
  });

  return visited.size;
}

const DISPOSABLE_TEXTURE_KEYS = [
  'map',
  'normalMap',
  'roughnessMap',
  'metalnessMap',
  'emissiveMap',
  'alphaMap',
  'aoMap',
  'bumpMap',
  'displacementMap',
  'clearcoatMap',
  'clearcoatNormalMap',
  'clearcoatRoughnessMap',
  'envMap',
] as const;

/**
 * Deduplicated disposal of geometries, materials, and attached textures inside a Three.js graph.
 */
export function disposeObject3DResources(root: ThreeObject3DLike | null | undefined): void {
  if (!root) return;
  const geometries = new Set<ThreeGeometryLike>();
  const materials = new Set<ThreeMaterialLike>();
  const textures = new Set<ThreeTextureLike>();

  root.traverse((node) => {
    if (!node.isMesh) return;
    if (node.geometry && typeof node.geometry.dispose === 'function') {
      geometries.add(node.geometry);
    }
    if (!node.material) return;
    const mats = Array.isArray(node.material) ? node.material : [node.material];
    for (const mat of mats) {
      if (!mat) continue;
      materials.add(mat);
      for (const key of DISPOSABLE_TEXTURE_KEYS) {
        const candidate = mat[key] as ThreeTextureLike | undefined;
        if (candidate && candidate.isTexture && typeof candidate.dispose === 'function') {
          textures.add(candidate);
        }
      }
    }
  });

  textures.forEach((tex) => tex.dispose());
  materials.forEach((mat) => mat.dispose());
  geometries.forEach((geo) => geo.dispose());
}
