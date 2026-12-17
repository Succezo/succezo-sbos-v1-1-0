import React, { useEffect, useRef } from 'react';
import * as THREE from 'three';

interface KineticWavefieldProps {
  accentColor: string;
  themeMode?: 'dark' | 'light';
}

export const KineticWavefield: React.FC<KineticWavefieldProps> = ({
  accentColor,
  themeMode = 'dark',
}) => {
  const mountRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    // Software WebGL detection
    const isSoftwareGl = (() => {
      const probe = document.createElement('canvas');
      const gl = probe.getContext('webgl2') || probe.getContext('webgl');
      if (!gl) return true;
      const ext = gl.getExtension('WEBGL_debug_renderer_info');
      const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
      const gpu = String(gl.getParameter(param));
      gl.getExtension('WEBGL_lose_context')?.loseContext();
      return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
    })();

    const width = container.clientWidth || window.innerWidth;
    const height = container.clientHeight || 500;

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(55, width / height, 0.1, 100);
    camera.position.set(0, 8, 16);
    camera.lookAt(0, 0, 0);

    const renderer = new THREE.WebGLRenderer({
      alpha: true,
      antialias: !isSoftwareGl,
      powerPreference: 'low-power',
    });
    renderer.setSize(width, height);
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 1.5));
    container.appendChild(renderer.domElement);

    // Grid of particles for the wave
    const cols = isSoftwareGl ? 36 : 64;
    const rows = isSoftwareGl ? 24 : 48;
    const count = cols * rows;
    const positions = new Float32Array(count * 3);
    const initialY = new Float32Array(count);

    let idx = 0;
    const spacingX = 0.55;
    const spacingZ = 0.55;
    const offsetX = (cols * spacingX) / 2;
    const offsetZ = (rows * spacingZ) / 2;

    for (let i = 0; i < cols; i++) {
      for (let j = 0; j < rows; j++) {
        const x = i * spacingX - offsetX;
        const z = j * spacingZ - offsetZ;
        const y = Math.sin(x * 0.4) * Math.cos(z * 0.4) * 0.6;
        positions[idx * 3] = x;
        positions[idx * 3 + 1] = y;
        positions[idx * 3 + 2] = z;
        initialY[idx] = y;
        idx++;
      }
    }

    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));

    // Particle texture
    const pCanvas = document.createElement('canvas');
    pCanvas.width = 32;
    pCanvas.height = 32;
    const pctx = pCanvas.getContext('2d')!;
    const pgrad = pctx.createRadialGradient(16, 16, 0, 16, 16, 16);
    pgrad.addColorStop(0, 'rgba(255,255,255,1)');
    pgrad.addColorStop(0.4, 'rgba(255,255,255,0.6)');
    pgrad.addColorStop(1, 'rgba(255,255,255,0)');
    pctx.fillStyle = pgrad;
    pctx.fillRect(0, 0, 32, 32);
    const particleTex = new THREE.CanvasTexture(pCanvas);

    const material = new THREE.PointsMaterial({
      size: isSoftwareGl ? 0.22 : 0.28,
      map: particleTex,
      transparent: true,
      color: new THREE.Color(accentColor),
      opacity: themeMode === 'dark' ? 0.35 : 0.28,
      blending: themeMode === 'dark' ? THREE.AdditiveBlending : THREE.NormalBlending,
      depthWrite: false,
    });

    const particles = new THREE.Points(geometry, material);
    particles.rotation.x = -0.3;
    scene.add(particles);

    // Pointer parallax
    let mouseX = 0;
    let mouseY = 0;
    let targetX = 0;
    let targetY = 0;

    const onPointerMove = (e: MouseEvent) => {
      const rx = (e.clientX / window.innerWidth) * 2 - 1;
      const ry = -(e.clientY / window.innerHeight) * 2 + 1;
      targetX = rx * 0.4;
      targetY = ry * 0.3;
    };
    window.addEventListener('mousemove', onPointerMove);

    let frameId = 0;
    const timer = new THREE.Timer();
    if (typeof document !== 'undefined') {
      timer.connect(document);
    }
    let isMounted = true;
    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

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
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    }

    function tick(timestamp?: number) {
      if (!isMounted) return;
      timer.update(timestamp);
      const delta = Math.min(timer.getDelta(), 0.1);
      const t = timer.getElapsed();
      const posAttr = geometry.attributes.position;
      const array = posAttr.array as Float32Array;

      // Mathematical kinetic wave calculation driven by THREE.Timer elapsed time
      for (let i = 0; i < count; i++) {
        const x = array[i * 3];
        const z = array[i * 3 + 2];
        array[i * 3 + 1] =
          initialY[i] +
          Math.sin(x * 0.5 + t * 1.4) * 0.45 +
          Math.cos(z * 0.5 + t * 1.1) * 0.45;
      }
      posAttr.needsUpdate = true;

      // Framerate-independent parallax damping driven by THREE.Timer delta
      mouseX = THREE.MathUtils.damp(mouseX, targetX, 4, delta);
      mouseY = THREE.MathUtils.damp(mouseY, targetY, 4, delta);
      particles.rotation.y = mouseX * 0.5;
      particles.rotation.x = -0.3 + mouseY * 0.2;

      renderer.render(scene, camera);

      if (prefersReducedMotion) return;
      if (isSoftwareGl) {
        afterDraw(() => tick(performance.now()));
      } else {
        frameId = requestAnimationFrame(tick);
      }
    }

    tick(performance.now());

    const handleResize = () => {
      if (!container) return;
      const nw = container.clientWidth || window.innerWidth;
      const nh = container.clientHeight || 500;
      camera.aspect = nw / nh;
      camera.updateProjectionMatrix();
      renderer.setSize(nw, nh);
      if (prefersReducedMotion) {
        renderer.render(scene, camera);
      }
    };
    window.addEventListener('resize', handleResize);

    return () => {
      isMounted = false;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      timer.dispose();
      window.removeEventListener('mousemove', onPointerMove);
      window.removeEventListener('resize', handleResize);
      geometry.dispose();
      material.dispose();
      particleTex.dispose();
      renderer.dispose();
      if (container.contains(renderer.domElement)) {
        container.removeChild(renderer.domElement);
      }
    };
  }, [accentColor, themeMode]);

  return (
    <div
      ref={mountRef}
      className="absolute inset-0 pointer-events-none overflow-hidden opacity-70 z-0"
      aria-hidden="true"
    />
  );
};
