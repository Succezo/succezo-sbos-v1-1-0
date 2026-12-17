import React, { useEffect, useRef, useState, useCallback } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import {
  RotateCw,
  RotateCcw,
  Sparkles,
  Layers,
  Sun,
  Shield,
  ChevronDown,
  ChevronUp,
  Volume2,
  VolumeX,
  Grid3x3,
  Maximize2,
  Minus,
  Plus,
  RefreshCw,
} from 'lucide-react';
import { ModelType, MaterialFinish, LightingPreset } from '../types';
import { ambient3dSoundscape } from '../utils/ambient3dSoundscape';
import { save3DConfigToOfflineCache, get3DConfigFromOfflineCache } from '../utils/offlineCacheStrategy';
import {
  MIN_MODEL_SCALE,
  MAX_MODEL_SCALE,
  MODEL_SCALE_STEP,
  MIN_YAW_DEG,
  MAX_YAW_DEG,
  MIN_PITCH_DEG,
  MAX_PITCH_DEG,
  DEFAULT_STAGE_TRANSFORM,
  clampModelScale,
  clampPitchDeg,
  normalizeYawDeg,
  degToRad,
  radToDeg,
  applyWireframeToObject3D,
  disposeObject3DResources,
} from '../utils/threeStageControls';

interface ThreeStageProps {
  modelType: ModelType;
  accentColor: string;
  defaultFinish?: MaterialFinish;
  themeMode?: 'dark' | 'light';
  onModelChange?: (type: ModelType) => void;
}

export const ThreeStage: React.FC<ThreeStageProps> = ({
  modelType,
  accentColor,
  defaultFinish = 'titanium',
  themeMode = 'dark',
  onModelChange,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const [finish, setFinish] = useState<MaterialFinish>(defaultFinish);
  const [lighting, setLighting] = useState<LightingPreset>('studio');
  const [exploded, setExploded] = useState<number>(DEFAULT_STAGE_TRANSFORM.exploded);
  const [autoRotate, setAutoRotate] = useState<boolean>(true);
  const [isControlsVisible, setIsControlsVisible] = useState<boolean>(true);
  const [isAudioActive, setIsAudioActive] = useState<boolean>(false);
  const [contextLost, setContextLost] = useState<boolean>(false);

  // Interactive transform & inspection controls (hydrated safely from offline cache)
  const [yawDeg, setYawDeg] = useState<number>(DEFAULT_STAGE_TRANSFORM.yawDeg);
  const [pitchDeg, setPitchDeg] = useState<number>(DEFAULT_STAGE_TRANSFORM.pitchDeg);
  const [scale, setScale] = useState<number>(() => {
    const cached = get3DConfigFromOfflineCache();
    return cached?.scale !== undefined ? clampModelScale(cached.scale) : DEFAULT_STAGE_TRANSFORM.scale;
  });
  const [wireframe, setWireframe] = useState<boolean>(() => {
    const cached = get3DConfigFromOfflineCache();
    return Boolean(cached?.wireframe);
  });

  // Sync default finish when prop changes
  useEffect(() => {
    setFinish(defaultFinish);
  }, [defaultFinish]);

  // Keep references to mutable 3D objects for real-time manipulation without re-initializing WebGL
  const sceneRef = useRef<THREE.Scene | null>(null);
  const modelGroupRef = useRef<THREE.Group | null>(null);
  const explodedPartsRef = useRef<{ obj: THREE.Object3D; basePos: THREE.Vector3; explodeDir: THREE.Vector3 }[]>([]);
  const lightsRef = useRef<{
    keyLight?: THREE.DirectionalLight;
    fillLight?: THREE.HemisphereLight;
    rimLight?: THREE.DirectionalLight;
  }>({});
  const materialsRef = useRef<{ [key: string]: THREE.MeshPhysicalMaterial | THREE.MeshStandardMaterial }>({});
  const animationParamsRef = useRef({
    explodedTarget: DEFAULT_STAGE_TRANSFORM.exploded,
    scaleTarget: scale,
    pointerX: 0,
    pointerY: 0,
    targetRotationY: 0,
    targetRotationX: 0,
    isDragging: false,
    previousMouseX: 0,
    previousMouseY: 0,
  });

  const finishRef = useRef<MaterialFinish>(defaultFinish);
  const autoRotateRef = useRef<boolean>(true);
  const wireframeRef = useRef<boolean>(wireframe);

  useEffect(() => {
    finishRef.current = finish;
  }, [finish]);

  useEffect(() => {
    autoRotateRef.current = autoRotate;
  }, [autoRotate]);

  // Live wireframe toggle across all meshes in the current product model without rebuilding WebGL
  useEffect(() => {
    wireframeRef.current = wireframe;
    applyWireframeToObject3D(modelGroupRef.current, wireframe);
  }, [wireframe]);

  // Live scale target synchronization for smooth damping in render loop
  useEffect(() => {
    animationParamsRef.current.scaleTarget = clampModelScale(scale);
  }, [scale]);

  // Update exploded target & modulate audio soundscape
  useEffect(() => {
    animationParamsRef.current.explodedTarget = exploded;
    ambient3dSoundscape.onExplode(exploded);
  }, [exploded]);

  // Audio trigger on finish change
  useEffect(() => {
    ambient3dSoundscape.onMaterialChange(finish);
  }, [finish]);

  // Audio trigger on model type change
  useEffect(() => {
    ambient3dSoundscape.onModelChange(modelType);
  }, [modelType]);

  // Persist 3D showcase state (including wireframe and scale) to enhanced offline cache
  useEffect(() => {
    save3DConfigToOfflineCache({
      activeModelType: modelType,
      activeFinish: finish,
      wireframe,
      scale,
    });
  }, [modelType, finish, wireframe, scale]);

  // Interactive transform handlers
  const handleYawSliderChange = useCallback((nextYaw: number) => {
    const normalized = normalizeYawDeg(nextYaw);
    setAutoRotate(false);
    setYawDeg(normalized);
    animationParamsRef.current.targetRotationY = degToRad(normalized);
    ambient3dSoundscape.onRotate(
      0.15,
      animationParamsRef.current.targetRotationX,
      animationParamsRef.current.targetRotationY
    );
  }, []);

  const handleRotateStep = useCallback((deltaDeg: number) => {
    setAutoRotate(false);
    animationParamsRef.current.targetRotationY += degToRad(deltaDeg);
    const nextYaw = normalizeYawDeg(radToDeg(animationParamsRef.current.targetRotationY));
    setYawDeg(nextYaw);
    ambient3dSoundscape.onRotate(
      0.22,
      animationParamsRef.current.targetRotationX,
      animationParamsRef.current.targetRotationY
    );
  }, []);

  const handlePitchSliderChange = useCallback((nextPitch: number) => {
    const clamped = clampPitchDeg(nextPitch);
    setAutoRotate(false);
    setPitchDeg(clamped);
    animationParamsRef.current.targetRotationX = degToRad(clamped);
    ambient3dSoundscape.onRotate(
      0.12,
      animationParamsRef.current.targetRotationX,
      animationParamsRef.current.targetRotationY
    );
  }, []);

  const handleScaleChange = useCallback((nextScale: number) => {
    setScale(clampModelScale(nextScale));
  }, []);

  const handleScaleStep = useCallback((delta: number) => {
    setScale((prev) => clampModelScale(prev + delta));
  }, []);

  const handleResetTransform = useCallback(() => {
    setYawDeg(DEFAULT_STAGE_TRANSFORM.yawDeg);
    setPitchDeg(DEFAULT_STAGE_TRANSFORM.pitchDeg);
    setScale(DEFAULT_STAGE_TRANSFORM.scale);
    setExploded(DEFAULT_STAGE_TRANSFORM.exploded);
    setWireframe(DEFAULT_STAGE_TRANSFORM.wireframe);
    setAutoRotate(true);
    animationParamsRef.current.targetRotationY = 0;
    animationParamsRef.current.targetRotationX = 0;
    animationParamsRef.current.scaleTarget = DEFAULT_STAGE_TRANSFORM.scale;
    animationParamsRef.current.explodedTarget = DEFAULT_STAGE_TRANSFORM.exploded;
  }, []);

  // Material finish properties
  const getMaterialParams = useCallback((f: MaterialFinish, isSoftware: boolean) => {
    switch (f) {
      case 'gold':
        return {
          color: new THREE.Color(0xd4af37),
          roughness: 0.18,
          metalness: 0.95,
          clearcoat: 0.8,
          clearcoatRoughness: 0.1,
          transmission: 0,
          transparent: false,
          opacity: 1,
        };
      case 'onyx':
        return {
          color: new THREE.Color(0x18181c),
          roughness: 0.12,
          metalness: 0.85,
          clearcoat: 1.0,
          clearcoatRoughness: 0.05,
          transmission: 0,
          transparent: false,
          opacity: 1,
        };
      case 'crystal':
        return {
          color: new THREE.Color(0xe0f2fe),
          roughness: 0.08,
          metalness: 0.1,
          transmission: isSoftware ? 0 : 0.92,
          transparent: true,
          opacity: isSoftware ? 0.35 : 0.9,
          ior: 1.62,
          thickness: 1.2,
        };
      case 'titanium':
      default:
        return {
          color: new THREE.Color(0x94a3b8),
          roughness: 0.22,
          metalness: 0.92,
          clearcoat: 0.5,
          clearcoatRoughness: 0.15,
          transmission: 0,
          transparent: false,
          opacity: 1,
        };
    }
  }, []);

  // Update materials when finish changes
  useEffect(() => {
    if (!materialsRef.current['primary']) return;
    const isSoftware = (window as unknown as { __isSoftwareGl?: boolean }).__isSoftwareGl ?? false;
    const params = getMaterialParams(finish, isSoftware);
    const primMat = materialsRef.current['primary'];
    primMat.color.copy(params.color);
    primMat.roughness = params.roughness;
    primMat.metalness = params.metalness;
    if (primMat instanceof THREE.MeshPhysicalMaterial) {
      primMat.clearcoat = params.clearcoat ?? 0.5;
      primMat.transmission = params.transmission ?? 0;
      primMat.transparent = params.transparent;
      primMat.opacity = params.opacity;
    }
    primMat.wireframe = wireframeRef.current;
    primMat.needsUpdate = true;
  }, [finish, getMaterialParams]);

  // Update lighting rig when lighting preset changes
  useEffect(() => {
    const { keyLight, fillLight, rimLight } = lightsRef.current;
    if (!keyLight || !fillLight || !rimLight) return;

    if (lighting === 'studio') {
      keyLight.color.setHex(0xfffaed);
      keyLight.intensity = 2.4;
      fillLight.color.setHex(0xddeeff);
      fillLight.groundColor.setHex(0x1a1a24);
      fillLight.intensity = 1.1;
      rimLight.color.setHex(0x99ccff);
      rimLight.intensity = 1.8;
    } else if (lighting === 'midnight') {
      keyLight.color.setHex(0x38bdf8);
      keyLight.intensity = 1.8;
      fillLight.color.setHex(0x0f172a);
      fillLight.groundColor.setHex(0x020617);
      fillLight.intensity = 0.6;
      rimLight.color.setHex(0x818cf8);
      rimLight.intensity = 2.6;
    } else if (lighting === 'champagne') {
      keyLight.color.setHex(0xfbbf24);
      keyLight.intensity = 2.8;
      fillLight.color.setHex(0xfef3c7);
      fillLight.groundColor.setHex(0x271f16);
      fillLight.intensity = 1.2;
      rimLight.color.setHex(0xf59e0b);
      rimLight.intensity = 2.0;
    }
  }, [lighting]);

  // Main WebGL Scene initialization
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    // Detect software WebGL
    const isSoftwareGl = (() => {
      const probeCanvas = document.createElement('canvas');
      const gl = probeCanvas.getContext('webgl2') || probeCanvas.getContext('webgl');
      if (!gl) return true;
      const ext = gl.getExtension('WEBGL_debug_renderer_info');
      const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
      const gpu = String(gl.getParameter(param));
      gl.getExtension('WEBGL_lose_context')?.loseContext();
      return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
    })();
    (window as unknown as { __isSoftwareGl?: boolean }).__isSoftwareGl = isSoftwareGl;

    const width = container.clientWidth || 800;
    const height = container.clientHeight || 580;

    // 1. Scene & Camera
    const scene = new THREE.Scene();
    sceneRef.current = scene;

    const camera = new THREE.PerspectiveCamera(38, width / height, 0.1, 100);
    camera.position.set(0, 1.25, 5.4);
    camera.lookAt(0, -0.18, 0);

    // 2. Renderer
    const renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      powerPreference: 'high-performance',
      alpha: true,
    });
    renderer.setSize(width, height);
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.15;
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    container.appendChild(renderer.domElement);

    // 3. Studio Environment Map (PMREM)
    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    scene.environment = pmremGenerator.fromScene(new RoomEnvironment(), 0.04).texture;
    pmremGenerator.dispose();

    // 4. Lighting Rig
    const keyLight = new THREE.DirectionalLight(0xfffaed, 2.4);
    keyLight.position.set(4, 6, 4);
    keyLight.castShadow = !isSoftwareGl;
    keyLight.shadow.mapSize.width = 1024;
    keyLight.shadow.mapSize.height = 1024;
    keyLight.shadow.bias = -0.0005;
    keyLight.shadow.normalBias = 0.02;
    scene.add(keyLight);

    const fillLight = new THREE.HemisphereLight(
      0xddeeff,
      themeMode === 'dark' ? 0x111122 : 0xd4d4d8,
      themeMode === 'dark' ? 1.1 : 1.35
    );
    scene.add(fillLight);

    const rimLight = new THREE.DirectionalLight(0x99ccff, 1.8);
    rimLight.position.set(-4, 3, -4);
    scene.add(rimLight);

    lightsRef.current = { keyLight, fillLight, rimLight };

    // 5. Contact Shadow Grounding Plane
    const shadowGeo = new THREE.PlaneGeometry(6, 6);
    const shadowMat = new THREE.MeshBasicMaterial({
      color: 0x000000,
      transparent: true,
      opacity: themeMode === 'dark' ? 0.45 : 0.25,
      depthWrite: false,
    });
    // Create radial gradient texture for soft grounding
    const shadowCanvas = document.createElement('canvas');
    shadowCanvas.width = 128;
    shadowCanvas.height = 128;
    const shadowCtx = shadowCanvas.getContext('2d')!;
    const grad = shadowCtx.createRadialGradient(64, 64, 0, 64, 64, 64);
    grad.addColorStop(0, 'rgba(0,0,0,1)');
    grad.addColorStop(0.5, 'rgba(0,0,0,0.4)');
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    shadowCtx.fillStyle = grad;
    shadowCtx.fillRect(0, 0, 128, 128);
    const shadowTex = new THREE.CanvasTexture(shadowCanvas);
    shadowMat.map = shadowTex;
    shadowMat.needsUpdate = true;

    const shadowPlane = new THREE.Mesh(shadowGeo, shadowMat);
    shadowPlane.rotation.x = -Math.PI / 2;
    shadowPlane.position.y = -1.18;
    scene.add(shadowPlane);

    // Subtle floor decorative halo ring
    const ringGeo = new THREE.RingGeometry(1.6, 1.62, 64);
    const ringMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(accentColor),
      transparent: true,
      opacity: 0.18,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const ringMesh = new THREE.Mesh(ringGeo, ringMat);
    ringMesh.rotation.x = -Math.PI / 2;
    ringMesh.position.y = -1.17;
    scene.add(ringMesh);

    // 6. Build Procedural Multi-Part Model Group (3-12 parts)
    const modelGroup = new THREE.Group();
    scene.add(modelGroup);
    modelGroupRef.current = modelGroup;

    const explodedParts: { obj: THREE.Object3D; basePos: THREE.Vector3; explodeDir: THREE.Vector3 }[] = [];

    // Shared procedural materials
    const primParams = getMaterialParams(finishRef.current, isSoftwareGl);
    const primaryMat = new THREE.MeshPhysicalMaterial(primParams);
    materialsRef.current['primary'] = primaryMat;

    const accentMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(accentColor),
      metalness: 0.9,
      roughness: 0.2,
    });

    const glassMat = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(0xf8fafc),
      transmission: isSoftwareGl ? 0 : 0.94,
      transparent: true,
      opacity: isSoftwareGl ? 0.35 : 0.9,
      roughness: 0.05,
      ior: 1.55,
      thickness: 0.8,
    });

    const darkCoreMat = new THREE.MeshStandardMaterial({
      color: 0x09090b,
      metalness: 0.85,
      roughness: 0.3,
    });

    // Helper to register exploded parts
    const registerPart = (mesh: THREE.Object3D, explodeDir: THREE.Vector3) => {
      modelGroup.add(mesh);
      mesh.castShadow = !isSoftwareGl;
      mesh.receiveShadow = !isSoftwareGl;
      explodedParts.push({
        obj: mesh,
        basePos: mesh.position.clone(),
        explodeDir: explodeDir.clone(),
      });
    };

    // Construct model according to modelType
    if (modelType === 'chronometer') {
      // 1. Base Casing
      const caseMesh = new THREE.Mesh(new THREE.CylinderGeometry(1.2, 1.2, 0.25, 48), primaryMat);
      registerPart(caseMesh, new THREE.Vector3(0, -0.4, 0));

      // 2. Beveled Outer Bezel Ring
      const bezelMesh = new THREE.Mesh(new THREE.TorusGeometry(1.22, 0.08, 24, 64), accentMat);
      bezelMesh.rotation.x = Math.PI / 2;
      bezelMesh.position.y = 0.12;
      registerPart(bezelMesh, new THREE.Vector3(0, 0.4, 0));

      // 3. Dial Faceplate with procedural tick marks
      const dialCanvas = document.createElement('canvas');
      dialCanvas.width = 512;
      dialCanvas.height = 512;
      const dctx = dialCanvas.getContext('2d')!;
      dctx.fillStyle = '#0f172a';
      dctx.fillRect(0, 0, 512, 512);
      dctx.strokeStyle = '#94a3b8';
      dctx.lineWidth = 3;
      dctx.translate(256, 256);
      for (let i = 0; i < 60; i++) {
        dctx.beginPath();
        const r1 = i % 5 === 0 ? 210 : 230;
        const r2 = 245;
        const angle = (i * Math.PI) / 30;
        dctx.moveTo(Math.cos(angle) * r1, Math.sin(angle) * r1);
        dctx.lineTo(Math.cos(angle) * r2, Math.sin(angle) * r2);
        dctx.stroke();
      }
      const dialTexture = new THREE.CanvasTexture(dialCanvas);
      dialTexture.colorSpace = THREE.SRGBColorSpace;
      const dialMat = new THREE.MeshStandardMaterial({
        map: dialTexture,
        roughness: 0.35,
        metalness: 0.5,
      });
      const dialMesh = new THREE.Mesh(new THREE.CylinderGeometry(1.15, 1.15, 0.04, 48), dialMat);
      dialMesh.position.y = 0.08;
      registerPart(dialMesh, new THREE.Vector3(0, 0, 0));

      // 4. Tourbillon Cage & Golden Bridge
      const tourbillonRing = new THREE.Mesh(new THREE.TorusGeometry(0.35, 0.03, 16, 32), accentMat);
      tourbillonRing.position.set(0, 0.12, 0.45);
      tourbillonRing.rotation.x = Math.PI / 2;
      registerPart(tourbillonRing, new THREE.Vector3(0, 0.2, 0.2));

      // 5. Faceted Hands
      const hourHand = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.02, 0.65), accentMat);
      hourHand.position.set(0, 0.14, -0.2);
      hourHand.rotation.y = 0.8;
      registerPart(hourHand, new THREE.Vector3(0, 0.3, 0));

      const minuteHand = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.02, 0.9), primaryMat);
      minuteHand.position.set(0, 0.16, -0.3);
      minuteHand.rotation.y = -1.2;
      registerPart(minuteHand, new THREE.Vector3(0, 0.35, 0));

      // 6. Fluted Winding Crown
      const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 0.22, 24), accentMat);
      crown.rotation.z = Math.PI / 2;
      crown.position.set(1.35, 0.02, 0);
      registerPart(crown, new THREE.Vector3(0.5, 0, 0));

      // 7. Sapphire Crystal Top Lens
      const crystalLens = new THREE.Mesh(new THREE.CylinderGeometry(1.18, 1.18, 0.06, 48), glassMat);
      crystalLens.position.y = 0.22;
      registerPart(crystalLens, new THREE.Vector3(0, 0.8, 0));

      modelGroup.rotation.x = 0.45;
    } else if (modelType === 'pavilion') {
      // Modernist Architectural Sanctuary
      // 1. Plinth Travertine Platform
      const plinth = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.14, 2.4), darkCoreMat);
      plinth.position.y = -0.5;
      registerPart(plinth, new THREE.Vector3(0, -0.4, 0));

      // 2. Cantilevered Floating Roof Slab
      const roof = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.12, 2.6), primaryMat);
      roof.position.y = 0.75;
      registerPart(roof, new THREE.Vector3(0, 0.8, 0));

      // 3. Four Titanium Slender Architectural Columns
      const colGeo = new THREE.CylinderGeometry(0.04, 0.04, 1.2, 16);
      const colPositions = [
        [-1.0, 0.1, -1.0],
        [1.0, 0.1, -1.0],
        [-1.0, 0.1, 1.0],
        [1.0, 0.1, 1.0],
      ];
      colPositions.forEach(([x, y, z]) => {
        const col = new THREE.Mesh(colGeo, accentMat);
        col.position.set(x, y, z);
        registerPart(col, new THREE.Vector3(x * 0.4, 0, z * 0.4));
      });

      // 4. Glass Curtain Wall Envelope
      const wallGeo = new THREE.BoxGeometry(1.9, 1.1, 0.04);
      const glassWall = new THREE.Mesh(wallGeo, glassMat);
      glassWall.position.set(0, 0.1, 0.8);
      registerPart(glassWall, new THREE.Vector3(0, 0, 0.6));

      // 5. Interior Golden Monolith Cube / Core
      const core = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.7, 0.7), primaryMat);
      core.position.set(0, 0.1, 0);
      core.rotation.y = Math.PI / 4;
      registerPart(core, new THREE.Vector3(0, 0.2, 0));

      modelGroup.rotation.y = 0.6;
    } else if (modelType === 'prism') {
      // Haute Couture Faceted Crystalline Sculpture
      // 1. Core Gem Prism
      const gemGeo = new THREE.IcosahedronGeometry(0.95, 0);
      const gem = new THREE.Mesh(gemGeo, glassMat);
      registerPart(gem, new THREE.Vector3(0, 0, 0));

      // 2. Interlocking Platinum Cage Rings
      const ring1 = new THREE.Mesh(new THREE.TorusGeometry(1.35, 0.04, 16, 64), primaryMat);
      ring1.rotation.x = Math.PI / 3;
      registerPart(ring1, new THREE.Vector3(0, 0.4, 0.4));

      const ring2 = new THREE.Mesh(new THREE.TorusGeometry(1.45, 0.035, 16, 64), accentMat);
      ring2.rotation.y = Math.PI / 4;
      registerPart(ring2, new THREE.Vector3(0.4, -0.3, 0));

      // 3. Orbiting Satellite Spheres
      const sphereGeo = new THREE.SphereGeometry(0.12, 24, 24);
      const sat1 = new THREE.Mesh(sphereGeo, accentMat);
      sat1.position.set(1.5, 0.4, 0);
      registerPart(sat1, new THREE.Vector3(0.7, 0.3, 0));

      const sat2 = new THREE.Mesh(sphereGeo, primaryMat);
      sat2.position.set(-1.4, -0.5, 0.4);
      registerPart(sat2, new THREE.Vector3(-0.7, -0.3, 0.3));

      // 4. Ground Plinth Base
      const base = new THREE.Mesh(new THREE.CylinderGeometry(0.8, 1.0, 0.12, 32), darkCoreMat);
      base.position.y = -1.0;
      registerPart(base, new THREE.Vector3(0, -0.6, 0));
    } else {
      // monolith (Enterprise Computing Engine)
      // 1. Central Beveled Monolith Slab
      const slabGeo = new THREE.BoxGeometry(0.9, 1.8, 0.35);
      const slab = new THREE.Mesh(slabGeo, primaryMat);
      registerPart(slab, new THREE.Vector3(0, 0, 0));

      // 2. Floating Concentric Orbit Gimbal Rings
      const orbit1 = new THREE.Mesh(new THREE.TorusGeometry(1.35, 0.03, 16, 64), accentMat);
      orbit1.rotation.x = Math.PI / 4;
      registerPart(orbit1, new THREE.Vector3(0, 0.5, 0));

      const orbit2 = new THREE.Mesh(new THREE.TorusGeometry(1.5, 0.025, 16, 64), primaryMat);
      orbit2.rotation.y = Math.PI / 3;
      registerPart(orbit2, new THREE.Vector3(0, -0.5, 0));

      // 3. Internal Pulsing Crystalline Core
      const coreGeo = new THREE.OctahedronGeometry(0.35, 0);
      const core = new THREE.Mesh(coreGeo, glassMat);
      core.position.set(0, 0, 0.22);
      registerPart(core, new THREE.Vector3(0, 0, 0.5));

      // 4. Base Server Pedestal Plate
      const basePlate = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.2, 0.1, 32), darkCoreMat);
      basePlate.position.y = -1.05;
      registerPart(basePlate, new THREE.Vector3(0, -0.4, 0));
    }

    explodedPartsRef.current = explodedParts;

    // Apply current wireframe and scale state immediately on model build/switch
    applyWireframeToObject3D(modelGroup, wireframeRef.current);
    modelGroup.scale.setScalar(animationParamsRef.current.scaleTarget);

    // 7. Interactive Pointer Drag, Mouse Parallax & WebGL Context Recovery
    let isMounted = true;
    const dom = renderer.domElement;

    const onContextLost = (e: Event) => {
      e.preventDefault();
      if (isMounted) setContextLost(true);
    };
    const onContextRestored = () => {
      if (isMounted) setContextLost(false);
    };
    dom.addEventListener('webglcontextlost', onContextLost);
    dom.addEventListener('webglcontextrestored', onContextRestored);

    const onPointerDown = (e: MouseEvent | TouchEvent) => {
      animationParamsRef.current.isDragging = true;
      const clientX = 'touches' in e ? e.touches[0].clientX : e.clientX;
      const clientY = 'touches' in e ? e.touches[0].clientY : e.clientY;
      animationParamsRef.current.previousMouseX = clientX;
      animationParamsRef.current.previousMouseY = clientY;
    };

    const onPointerMove = (e: MouseEvent | TouchEvent) => {
      const clientX = 'touches' in e ? e.touches[0].clientX : e.clientX;
      const clientY = 'touches' in e ? e.touches[0].clientY : e.clientY;

      if (animationParamsRef.current.isDragging) {
        const deltaX = clientX - animationParamsRef.current.previousMouseX;
        const deltaY = clientY - animationParamsRef.current.previousMouseY;
        animationParamsRef.current.targetRotationY += deltaX * 0.008;
        animationParamsRef.current.targetRotationX += deltaY * 0.006;
        // Clamp vertical tilt within interactive pitch bounds
        const maxPitchRad = degToRad(MAX_PITCH_DEG);
        const minPitchRad = degToRad(MIN_PITCH_DEG);
        animationParamsRef.current.targetRotationX = Math.max(
          minPitchRad,
          Math.min(maxPitchRad, animationParamsRef.current.targetRotationX)
        );

        // Modulate spatial soundscape based on pointer velocity & orientation
        const velocity = Math.hypot(deltaX, deltaY) * 0.01;
        ambient3dSoundscape.onRotate(
          velocity,
          animationParamsRef.current.targetRotationX,
          animationParamsRef.current.targetRotationY
        );

        animationParamsRef.current.previousMouseX = clientX;
        animationParamsRef.current.previousMouseY = clientY;
      }

      // Parallax tracking
      const rect = dom.getBoundingClientRect();
      const x = ((clientX - rect.left) / rect.width) * 2 - 1;
      const y = -(((clientY - rect.top) / rect.height) * 2 - 1);
      animationParamsRef.current.pointerX = x;
      animationParamsRef.current.pointerY = y;
    };

    const onPointerUp = () => {
      if (animationParamsRef.current.isDragging) {
        animationParamsRef.current.isDragging = false;
        setYawDeg(normalizeYawDeg(radToDeg(animationParamsRef.current.targetRotationY)));
        setPitchDeg(clampPitchDeg(radToDeg(animationParamsRef.current.targetRotationX)));
      }
    };

    dom.addEventListener('mousedown', onPointerDown);
    dom.addEventListener('mousemove', onPointerMove);
    window.addEventListener('mouseup', onPointerUp);
    dom.addEventListener('touchstart', onPointerDown, { passive: true });
    dom.addEventListener('touchmove', onPointerMove, { passive: true });
    window.addEventListener('touchend', onPointerUp);

    // 8. Render Loop with THREE.Timer (Page Visibility aware), Exponential Damping & Software WebGL Safe Tick
    let frameId = 0;
    const timer = new THREE.Timer();
    if (typeof document !== 'undefined') {
      timer.connect(document);
    }

    function afterDraw(cb: () => void) {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync?.(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (!isMounted) return;
        const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 60);
        }
      };
      frameId = window.setTimeout(poll, 5);
    }

    const currentExploded = { value: animationParamsRef.current.explodedTarget };
    const currentScale = { value: animationParamsRef.current.scaleTarget };

    function tick(timestamp?: number) {
      if (!isMounted) return;
      timer.update(timestamp);
      const delta = Math.min(timer.getDelta(), 0.1);

      // Smooth exploded view damping
      currentExploded.value = THREE.MathUtils.damp(
        currentExploded.value,
        animationParamsRef.current.explodedTarget,
        6,
        delta
      );

      // Apply exploded offsets
      explodedParts.forEach(({ obj, basePos, explodeDir }) => {
        obj.position.x = basePos.x + explodeDir.x * currentExploded.value * 1.5;
        obj.position.y = basePos.y + explodeDir.y * currentExploded.value * 1.5;
        obj.position.z = basePos.z + explodeDir.z * currentExploded.value * 1.5;
      });

      // Smooth framerate-independent scale damping (zero per-frame GC allocation)
      currentScale.value = THREE.MathUtils.damp(
        currentScale.value,
        animationParamsRef.current.scaleTarget,
        6,
        delta
      );
      modelGroup.scale.setScalar(currentScale.value);

      // Smooth framerate-independent rotation damping driven by THREE.Timer delta
      if (autoRotateRef.current && !animationParamsRef.current.isDragging) {
        animationParamsRef.current.targetRotationY += delta * 0.3;
      }

      modelGroup.rotation.y = THREE.MathUtils.damp(
        modelGroup.rotation.y,
        animationParamsRef.current.targetRotationY,
        5,
        delta
      );
      modelGroup.rotation.x = THREE.MathUtils.damp(
        modelGroup.rotation.x,
        animationParamsRef.current.targetRotationX,
        5,
        delta
      );

      // Subtle float wave
      const elapsed = timer.getElapsed();
      modelGroup.position.y = Math.sin(elapsed * 1.2) * 0.04;

      renderer.render(scene, camera);

      if (isSoftwareGl) {
        afterDraw(() => tick(performance.now()));
      } else {
        frameId = requestAnimationFrame(tick);
      }
    }

    tick(performance.now());

    // 9. Resize Observer
    const resizeObserver = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const { width: nw, height: nh } = entry.contentRect;
        if (nw > 0 && nh > 0) {
          camera.aspect = nw / nh;
          camera.updateProjectionMatrix();
          renderer.setSize(nw, nh);
        }
      }
    });
    resizeObserver.observe(container);

    // Cleanup
    return () => {
      isMounted = false;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      timer.dispose();
      resizeObserver.disconnect();
      dom.removeEventListener('webglcontextlost', onContextLost);
      dom.removeEventListener('webglcontextrestored', onContextRestored);
      dom.removeEventListener('mousedown', onPointerDown);
      dom.removeEventListener('mousemove', onPointerMove);
      window.removeEventListener('mouseup', onPointerUp);
      dom.removeEventListener('touchstart', onPointerDown);
      dom.removeEventListener('touchmove', onPointerMove);
      window.removeEventListener('touchend', onPointerUp);
      disposeObject3DResources(scene);
      scene.environment?.dispose();
      renderer.dispose();
      if (container.contains(dom)) {
        container.removeChild(dom);
      }
    };
  }, [modelType, accentColor, themeMode, getMaterialParams]);

  return (
    <div className="relative w-full h-[580px] lg:h-[680px] overflow-hidden select-none">
      {/* 3D Canvas Isolated Container */}
      <div
        ref={containerRef}
        className="w-full h-full cursor-grab active:cursor-grabbing"
        title="Click and drag to rotate the 3D model"
      />

      {/* WebGL Context Loss Fallback Overlay */}
      {contextLost && (
        <div className="absolute inset-0 z-30 flex items-center justify-center bg-neutral-950/90 text-neutral-100 p-6 text-center">
          <div className="max-w-xs space-y-2">
            <p className="text-sm font-semibold">3D WebGL Context Interrupted</p>
            <p className="text-xs text-neutral-400">
              Your browser temporarily paused GPU rendering. Waiting for automatic recovery.
            </p>
          </div>
        </div>
      )}

      {/* Top Floating Hint (Quiet unboxed indicator & 3D soundscape toggle) */}
      <div className="absolute top-4 left-6 z-10 flex flex-wrap items-center gap-2.5 text-xs tracking-wider uppercase text-neutral-600 dark:text-neutral-400">
        <span className="font-mono text-neutral-900 dark:text-neutral-300 font-semibold">PBR STAGE</span>
        <span aria-hidden="true">·</span>
        <span>Drag to rotate</span>
        <span aria-hidden="true">·</span>
        <span className="font-mono tabular-nums">{scale.toFixed(2)}×</span>
        {wireframe && (
          <>
            <span aria-hidden="true">·</span>
            <span className="font-mono text-amber-700 dark:text-amber-300 font-semibold">WIREFRAME</span>
          </>
        )}
        <span aria-hidden="true">·</span>
        <button
          type="button"
          onClick={async () => {
            if (!isAudioActive) {
              const started = await ambient3dSoundscape.start();
              setIsAudioActive(started);
            } else {
              ambient3dSoundscape.stop();
              setIsAudioActive(false);
            }
          }}
          className={`pointer-events-auto flex items-center gap-1.5 px-2 py-0.5 rounded text-[10px] font-mono transition-colors border cursor-pointer ${
            isAudioActive
              ? 'bg-amber-500/15 border-amber-500/40 text-amber-800 dark:text-amber-300'
              : 'bg-white/95 dark:bg-neutral-900/90 border-neutral-300 dark:border-neutral-700/80 text-neutral-700 dark:text-neutral-400 hover:text-neutral-950 dark:hover:text-white'
          }`}
          title="Toggle high-end ambient 3D acoustic soundscape (Web Audio API)"
          aria-label={isAudioActive ? 'Deactivate 3D Soundscape' : 'Activate 3D Soundscape'}
        >
          {isAudioActive ? (
            <>
              <Volume2 className="w-3 h-3 text-amber-700 dark:text-amber-300" />
              <span>3D Soundscape ON</span>
            </>
          ) : (
            <>
              <VolumeX className="w-3 h-3 text-neutral-500 dark:text-neutral-400" />
              <span>3D Soundscape OFF</span>
            </>
          )}
        </button>
      </div>

      {/* Ergonomic Collapsible Bottom Control Dock (Zero Viewport Occlusion, No Backdrop Filter over WebGL) */}
      <div
        data-testid="three-stage-control-panel"
        className={`absolute bottom-4 left-1/2 -translate-x-1/2 z-20 w-[94%] max-w-[920px] transition-transform duration-300 ease-out ${
          isControlsVisible ? 'translate-y-0' : 'translate-y-[calc(100%-34px)]'
        }`}
      >
        {/* Dock Header & Collapse Toggle */}
        <div className="flex justify-center mb-1">
          <button
            type="button"
            onClick={() => setIsControlsVisible(!isControlsVisible)}
            className="flex items-center gap-1.5 px-3 py-1 bg-white/95 dark:bg-neutral-900/95 text-neutral-800 dark:text-neutral-200 hover:text-black dark:hover:text-white border border-neutral-300 dark:border-neutral-700/80 rounded-t-md text-xs font-medium cursor-pointer transition-colors shadow-sm"
          >
            {isControlsVisible ? (
              <>
                <ChevronDown className="w-3.5 h-3.5" />
                <span>Hide 3D Dock</span>
              </>
            ) : (
              <>
                <ChevronUp className="w-3.5 h-3.5" />
                <span>Show 3D Controls</span>
              </>
            )}
          </button>
        </div>

        {/* Dock Controls Body */}
        <div className="bg-white/95 dark:bg-neutral-900/95 border border-neutral-200 dark:border-neutral-800 rounded-lg p-3 sm:p-3.5 shadow-xl dark:shadow-2xl">
          {/* Interactive Transform & Mesh Inspection Bar */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-3 pb-3 mb-3 border-b border-neutral-200 dark:border-neutral-800 text-xs">
            {/* Rotate Yaw */}
            <div className="lg:col-span-4 flex flex-col gap-1.5">
              <div className="flex items-center justify-between text-neutral-700 dark:text-neutral-300 font-medium">
                <span className="flex items-center gap-1.5">
                  <RotateCw className="w-3.5 h-3.5 text-neutral-500 dark:text-neutral-400" />
                  Rotate Yaw
                </span>
                <span
                  data-testid="three-stage-yaw-value"
                  className="font-mono tabular-nums text-[11px] text-neutral-900 dark:text-neutral-200"
                >
                  {yawDeg}°
                </span>
              </div>
              <div className="flex items-center gap-1.5 bg-neutral-100 dark:bg-neutral-950 p-1 rounded-md border border-neutral-200 dark:border-neutral-800">
                <button
                  type="button"
                  data-testid="three-stage-rotate-left"
                  onClick={() => handleRotateStep(-45)}
                  title="Rotate -45 degrees"
                  aria-label="Rotate left 45 degrees"
                  className="p-1 rounded text-neutral-600 dark:text-neutral-400 hover:bg-neutral-200 dark:hover:bg-neutral-800 hover:text-neutral-950 dark:hover:text-white cursor-pointer transition-colors shrink-0"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                </button>
                <input
                  type="range"
                  data-testid="three-stage-yaw-slider"
                  min={MIN_YAW_DEG}
                  max={MAX_YAW_DEG}
                  step={1}
                  value={yawDeg}
                  onChange={(e) => handleYawSliderChange(parseFloat(e.target.value))}
                  className="w-full accent-neutral-800 dark:accent-neutral-200 h-1.5 cursor-pointer bg-neutral-300 dark:bg-neutral-800 rounded-lg"
                  aria-label="Rotate model yaw angle"
                />
                <button
                  type="button"
                  data-testid="three-stage-rotate-right"
                  onClick={() => handleRotateStep(45)}
                  title="Rotate +45 degrees"
                  aria-label="Rotate right 45 degrees"
                  className="p-1 rounded text-neutral-600 dark:text-neutral-400 hover:bg-neutral-200 dark:hover:bg-neutral-800 hover:text-neutral-950 dark:hover:text-white cursor-pointer transition-colors shrink-0"
                >
                  <RotateCw className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  data-testid="three-stage-autorotate-toggle"
                  onClick={() => setAutoRotate(!autoRotate)}
                  aria-pressed={autoRotate}
                  title={autoRotate ? 'Pause Auto-Rotate' : 'Resume Auto-Rotate'}
                  className={`px-1.5 py-0.5 rounded text-[10px] font-mono font-medium cursor-pointer transition-colors shrink-0 border ${
                    autoRotate
                      ? 'bg-neutral-900 text-white border-neutral-900 dark:bg-amber-500/20 dark:text-amber-300 dark:border-amber-500/40'
                      : 'bg-transparent text-neutral-600 dark:text-neutral-400 border-neutral-300 dark:border-neutral-700 hover:text-neutral-950 dark:hover:text-white'
                  }`}
                >
                  Auto
                </button>
              </div>
            </div>

            {/* Rotate Pitch */}
            <div className="lg:col-span-3 flex flex-col gap-1.5">
              <div className="flex items-center justify-between text-neutral-700 dark:text-neutral-300 font-medium">
                <span>Tilt Pitch</span>
                <span
                  data-testid="three-stage-pitch-value"
                  className="font-mono tabular-nums text-[11px] text-neutral-900 dark:text-neutral-200"
                >
                  {pitchDeg}°
                </span>
              </div>
              <div className="flex items-center bg-neutral-100 dark:bg-neutral-950 px-2 py-1.5 rounded-md border border-neutral-200 dark:border-neutral-800">
                <input
                  type="range"
                  data-testid="three-stage-pitch-slider"
                  min={MIN_PITCH_DEG}
                  max={MAX_PITCH_DEG}
                  step={1}
                  value={pitchDeg}
                  onChange={(e) => handlePitchSliderChange(parseFloat(e.target.value))}
                  className="w-full accent-neutral-800 dark:accent-neutral-200 h-1.5 cursor-pointer bg-neutral-300 dark:bg-neutral-800 rounded-lg"
                  aria-label="Rotate model pitch angle"
                />
              </div>
            </div>

            {/* Model Scale */}
            <div className="lg:col-span-3 flex flex-col gap-1.5">
              <div className="flex items-center justify-between text-neutral-700 dark:text-neutral-300 font-medium">
                <span className="flex items-center gap-1.5">
                  <Maximize2 className="w-3.5 h-3.5 text-neutral-500 dark:text-neutral-400" />
                  Scale
                </span>
                <span
                  data-testid="three-stage-scale-value"
                  className="font-mono tabular-nums text-[11px] text-neutral-900 dark:text-neutral-200"
                >
                  {scale.toFixed(2)}×
                </span>
              </div>
              <div className="flex items-center gap-1.5 bg-neutral-100 dark:bg-neutral-950 p-1 rounded-md border border-neutral-200 dark:border-neutral-800">
                <button
                  type="button"
                  data-testid="three-stage-scale-dec"
                  onClick={() => handleScaleStep(-MODEL_SCALE_STEP * 2)}
                  disabled={scale <= MIN_MODEL_SCALE}
                  title="Scale down"
                  aria-label="Decrease model scale"
                  className="p-1 rounded text-neutral-600 dark:text-neutral-400 hover:bg-neutral-200 dark:hover:bg-neutral-800 hover:text-neutral-950 dark:hover:text-white disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed transition-colors shrink-0"
                >
                  <Minus className="w-3.5 h-3.5" />
                </button>
                <input
                  type="range"
                  data-testid="three-stage-scale-slider"
                  min={MIN_MODEL_SCALE}
                  max={MAX_MODEL_SCALE}
                  step={MODEL_SCALE_STEP}
                  value={scale}
                  onChange={(e) => handleScaleChange(parseFloat(e.target.value))}
                  className="w-full accent-neutral-800 dark:accent-neutral-200 h-1.5 cursor-pointer bg-neutral-300 dark:bg-neutral-800 rounded-lg"
                  aria-label="Model scale factor"
                />
                <button
                  type="button"
                  data-testid="three-stage-scale-inc"
                  onClick={() => handleScaleStep(MODEL_SCALE_STEP * 2)}
                  disabled={scale >= MAX_MODEL_SCALE}
                  title="Scale up"
                  aria-label="Increase model scale"
                  className="p-1 rounded text-neutral-600 dark:text-neutral-400 hover:bg-neutral-200 dark:hover:bg-neutral-800 hover:text-neutral-950 dark:hover:text-white disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed transition-colors shrink-0"
                >
                  <Plus className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            {/* Wireframe Mode Toggle & Reset */}
            <div className="lg:col-span-2 flex flex-col gap-1.5">
              <span className="text-neutral-700 dark:text-neutral-300 font-medium">Mesh View</span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  role="switch"
                  aria-checked={wireframe}
                  data-testid="three-stage-wireframe-toggle"
                  onClick={() => setWireframe((prev) => !prev)}
                  title={wireframe ? 'Disable wireframe mesh mode' : 'Enable wireframe mesh mode'}
                  className={`flex-1 flex items-center justify-center gap-1.5 py-1.5 px-2 rounded-md text-[11px] font-medium border cursor-pointer transition-colors ${
                    wireframe
                      ? 'bg-neutral-900 text-white border-neutral-900 dark:bg-amber-500/20 dark:text-amber-300 dark:border-amber-500/50 font-semibold'
                      : 'bg-neutral-100 dark:bg-neutral-950 text-neutral-700 dark:text-neutral-300 border-neutral-200 dark:border-neutral-800 hover:text-neutral-950 dark:hover:text-white'
                  }`}
                >
                  <Grid3x3 className="w-3.5 h-3.5 shrink-0" />
                  <span>Wire</span>
                </button>
                <button
                  type="button"
                  data-testid="three-stage-reset-btn"
                  onClick={handleResetTransform}
                  title="Reset rotation, scale, exploded view, and wireframe"
                  aria-label="Reset 3D model transform"
                  className="p-1.5 rounded-md bg-neutral-100 dark:bg-neutral-950 text-neutral-600 dark:text-neutral-400 hover:text-neutral-950 dark:hover:text-white border border-neutral-200 dark:border-neutral-800 cursor-pointer transition-colors shrink-0"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          </div>

          {/* Studio Configuration Bar */}
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-3 text-xs">
            {/* 1. Model Showcase Selector */}
            <div className="flex flex-col gap-1.5">
              <span className="text-neutral-700 dark:text-neutral-400 font-medium flex items-center gap-1.5">
                <Shield className="w-3.5 h-3.5 text-neutral-500 dark:text-neutral-400" />
                3D Showcase
              </span>
              <div className="grid grid-cols-2 gap-1 bg-neutral-100 dark:bg-neutral-950 p-1 rounded-md border border-neutral-200 dark:border-neutral-800">
                {(
                  [
                    { id: 'monolith', label: 'Engine' },
                    { id: 'chronometer', label: 'Horology' },
                    { id: 'pavilion', label: 'Sanctuary' },
                    { id: 'prism', label: 'Prism' },
                  ] as const
                ).map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => onModelChange && onModelChange(m.id)}
                    className={`py-1 px-1.5 rounded text-[11px] font-medium transition-colors cursor-pointer truncate ${
                      modelType === m.id
                        ? 'bg-neutral-900 text-white dark:bg-neutral-800 dark:text-white font-semibold'
                        : 'text-neutral-600 dark:text-neutral-400 hover:text-neutral-950 dark:hover:text-neutral-200'
                    }`}
                  >
                    {m.label}
                  </button>
                ))}
              </div>
            </div>

            {/* 2. Material Finish */}
            <div className="flex flex-col gap-1.5">
              <span className="text-neutral-700 dark:text-neutral-400 font-medium flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5 text-neutral-500 dark:text-neutral-400" />
                Physical Finish
              </span>
              <div className="grid grid-cols-2 gap-1 bg-neutral-100 dark:bg-neutral-950 p-1 rounded-md border border-neutral-200 dark:border-neutral-800">
                {(
                  [
                    { id: 'titanium', label: 'Titanium' },
                    { id: 'gold', label: 'Gold' },
                    { id: 'onyx', label: 'Onyx' },
                    { id: 'crystal', label: 'Crystal' },
                  ] as const
                ).map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setFinish(f.id)}
                    className={`py-1 px-1.5 rounded text-[11px] font-medium transition-colors cursor-pointer truncate ${
                      finish === f.id
                        ? 'bg-neutral-900 text-white dark:bg-neutral-800 dark:text-white font-semibold'
                        : 'text-neutral-600 dark:text-neutral-400 hover:text-neutral-950 dark:hover:text-neutral-200'
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>
            </div>

            {/* 3. Studio Lighting Rig */}
            <div className="flex flex-col gap-1.5">
              <span className="text-neutral-700 dark:text-neutral-400 font-medium flex items-center gap-1.5">
                <Sun className="w-3.5 h-3.5 text-neutral-500 dark:text-neutral-400" />
                Studio Rig
              </span>
              <div className="flex gap-1 bg-neutral-100 dark:bg-neutral-950 p-1 rounded-md border border-neutral-200 dark:border-neutral-800">
                {(
                  [
                    { id: 'studio', label: 'Warm' },
                    { id: 'midnight', label: 'Noir' },
                    { id: 'champagne', label: 'Glow' },
                  ] as const
                ).map((l) => (
                  <button
                    key={l.id}
                    type="button"
                    onClick={() => setLighting(l.id)}
                    className={`flex-1 py-1 rounded text-[11px] font-medium transition-colors cursor-pointer truncate ${
                      lighting === l.id
                        ? 'bg-neutral-900 text-white dark:bg-neutral-800 dark:text-white font-semibold'
                        : 'text-neutral-600 dark:text-neutral-400 hover:text-neutral-950 dark:hover:text-neutral-200'
                    }`}
                  >
                    {l.label}
                  </button>
                ))}
              </div>
            </div>

            {/* 4. Exploded Mechanism */}
            <div className="flex flex-col gap-1.5">
              <div className="flex items-center justify-between text-neutral-700 dark:text-neutral-400 font-medium">
                <span className="flex items-center gap-1.5">
                  <Layers className="w-3.5 h-3.5 text-neutral-500 dark:text-neutral-400" />
                  Exploded View
                </span>
                <span className="font-mono tabular-nums text-[11px] text-neutral-900 dark:text-neutral-300">
                  {Math.round(exploded * 100)}%
                </span>
              </div>
              <div className="flex items-center bg-neutral-100 dark:bg-neutral-950 px-2 py-1.5 rounded-md border border-neutral-200 dark:border-neutral-800">
                <input
                  type="range"
                  min="0"
                  max="1"
                  step="0.01"
                  value={exploded}
                  onChange={(e) => setExploded(parseFloat(e.target.value))}
                  className="w-full accent-neutral-800 dark:accent-neutral-200 h-1.5 cursor-pointer bg-neutral-300 dark:bg-neutral-800 rounded-lg"
                  aria-label="Exploded View Separation"
                />
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
