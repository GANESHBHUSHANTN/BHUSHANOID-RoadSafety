import { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { ChevronDown, ChevronUp, CloudRain, Pause, Play } from 'lucide-react';
import type { EvaluatedHazard } from '../types/hazard';
import {
  buildCarGroup,
  buildFlyoverGroup,
  buildHazardMarkerGroup,
  buildStreetlightGroup,
  buildTwoWheelerGroup,
  createCorridorTextures,
} from './corridor3d/models';

type CameraPreset = 'overview' | 'flyover' | 'street' | 'top';
type LightingMode = 'night' | 'dusk' | 'daylight';

interface Corridor3DViewProps {
  hazards: EvaluatedHazard[];
  selectedId: string | null;
  onSelect: (id: string) => void;
  onOpenTicket: (hazard: EvaluatedHazard) => void;
  monsoonActive: boolean;
}

const CAMERA_PRESETS: Record<CameraPreset, { pos: [number, number, number]; target: [number, number, number] }> = {
  overview: { pos: [28, 24, 42], target: [-2, 2, 0] },
  flyover: { pos: [-26, 15, 32], target: [-6, 5, -4] },
  street: { pos: [11, 4.2, 24], target: [0, 2, -6] },
  top: { pos: [0, 62, 6], target: [-2, 0, 0] },
};

const _targetVec = new THREE.Vector3();
const _camVec = new THREE.Vector3();

function mapLatLngToWorld(lat: number, lng: number): [number, number] {
  const minLat = 12.912;
  const maxLat = 13.052;
  const minLng = 77.59;
  const maxLng = 77.71;
  const z = ((maxLat - lat) / (maxLat - minLat) - 0.5) * 76;
  const x = ((lng - minLng) / (maxLng - minLng) - 0.5) * 14;
  return [Math.max(-7.5, Math.min(7.5, x)), Math.max(-38, Math.min(38, z))];
}

export function Corridor3DView({
  hazards,
  selectedId,
  onSelect,
  onOpenTicket,
  monsoonActive: externalMonsoon,
}: Corridor3DViewProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [dockOpen, setDockOpen] = useState(true);
  const [preset, setPreset] = useState<CameraPreset>('overview');
  const [lightingMode, setLightingMode] = useState<LightingMode>('night');
  const [rainOn, setRainOn] = useState(externalMonsoon);
  const [playing, setPlaying] = useState(true);

  const selectedHazard = useMemo(
    () => hazards.find((h) => h.id === selectedId) ?? hazards[0] ?? null,
    [hazards, selectedId]
  );

  // Refs synced into the WebGL loop so React updates never tear down the canvas
  const hazardsRef = useRef(hazards);
  hazardsRef.current = hazards;
  const selectedIdRef = useRef(selectedId);
  selectedIdRef.current = selectedId;
  const onSelectRef = useRef(onSelect);
  onSelectRef.current = onSelect;
  const playingRef = useRef(playing);
  playingRef.current = playing;
  const rainRef = useRef(rainOn);
  rainRef.current = rainOn;
  const lightingRef = useRef<LightingMode>(lightingMode);
  lightingRef.current = lightingMode;
  const desiredCameraRef = useRef<{ pos: [number, number, number]; target: [number, number, number] } | null>(null);
  const rebuildMarkersRef = useRef<(() => void) | null>(null);
  const applyEnvironmentRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    setRainOn(externalMonsoon);
  }, [externalMonsoon]);

  useEffect(() => {
    desiredCameraRef.current = CAMERA_PRESETS[preset];
  }, [preset]);

  useEffect(() => {
    rebuildMarkersRef.current?.();
  }, [hazards, selectedId]);

  useEffect(() => {
    applyEnvironmentRef.current?.();
  }, [lightingMode, rainOn]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'h' || e.key === 'H') {
        const tag = (e.target as HTMLElement | null)?.tagName;
        if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
        setDockOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const isSoftwareGl = (() => {
      const gl = document.createElement('canvas').getContext('webgl2');
      if (!gl) return true;
      const ext = gl.getExtension('WEBGL_debug_renderer_info');
      const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
      const gpu = String(gl.getParameter(param));
      gl.getExtension('WEBGL_lose_context')?.loseContext();
      return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
    })();

    const width = container.clientWidth || 960;
    const height = container.clientHeight || 540;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x0b1220);
    scene.fog = new THREE.FogExp2(0x0b1220, 0.011);

    const camera = new THREE.PerspectiveCamera(44, width / height, 0.5, 240);
    camera.position.set(...CAMERA_PRESETS.overview.pos);

    const renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      powerPreference: 'high-performance',
    });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.1;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.setSize(width, height);
    container.appendChild(renderer.domElement);

    // Mandatory studio environment map on every device
    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    scene.environment = pmremGenerator.fromScene(new RoomEnvironment(), 0.04).texture;
    pmremGenerator.dispose();

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.target.set(...CAMERA_PRESETS.overview.target);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.08;
    controls.maxPolarAngle = Math.PI * 0.48;
    controls.minDistance = 8;
    controls.maxDistance = 110;
    controls.addEventListener('start', () => {
      desiredCameraRef.current = null;
    });

    const maxAnisotropy = renderer.capabilities.getMaxAnisotropy();
    const textures = createCorridorTextures(maxAnisotropy);

    // Lights: warm directional key + cool HemisphereLight fill + subtle rim
    const hemiLight = new THREE.HemisphereLight(0x93c5fd, 0x1e293b, 0.75);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight(0xffedd5, 1.85);
    keyLight.position.set(28, 38, 22);
    keyLight.castShadow = !isSoftwareGl;
    keyLight.shadow.mapSize.set(1024, 1024);
    keyLight.shadow.camera.left = -45;
    keyLight.shadow.camera.right = 45;
    keyLight.shadow.camera.top = 50;
    keyLight.shadow.camera.bottom = -50;
    keyLight.shadow.bias = -0.0005;
    keyLight.shadow.normalBias = 0.02;
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0x38bdf8, 0.6);
    rimLight.position.set(-28, 18, -32);
    scene.add(rimLight);

    // Extended natural outdoor ground plane (no floating void box)
    const terrainMat = new THREE.MeshStandardMaterial({
      color: 0x141d28,
      roughness: 0.96,
      metalness: 0.02,
    });
    const terrain = new THREE.Mesh(new THREE.PlaneGeometry(340, 340), terrainMat);
    terrain.rotation.x = -Math.PI / 2;
    terrain.position.y = -0.04;
    terrain.receiveShadow = true;
    scene.add(terrain);

    // Main ORR arterial highway asphalt
    const roadMat = new THREE.MeshStandardMaterial({
      map: textures.asphaltMap,
      roughness: 0.88,
      metalness: 0.08,
    });
    const road = new THREE.Mesh(new THREE.PlaneGeometry(18, 92), roadMat);
    road.rotation.x = -Math.PI / 2;
    road.position.y = 0.01;
    road.receiveShadow = true;
    scene.add(road);

    // Sidewalks & service roads offset cleanly on Y
    const curbMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.82, metalness: 0.05 });
    const leftCurb = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.24, 92), curbMat);
    leftCurb.position.set(-9.7, 0.12, 0);
    const rightCurb = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.24, 92), curbMat);
    rightCurb.position.set(9.7, 0.12, 0);
    scene.add(leftCurb, rightCurb);

    // Elevated flyover
    const flyover = buildFlyoverGroup(textures.concreteMap);
    scene.add(flyover);

    // Urban skyline massing (stepped peripheral buildings along east tech park side)
    const buildingGeo = new THREE.BoxGeometry(1, 1, 1);
    const buildingMat = new THREE.MeshStandardMaterial({
      color: 0x1e293b,
      roughness: 0.65,
      metalness: 0.35,
    });
    const buildings = new THREE.InstancedMesh(buildingGeo, buildingMat, 26);
    const dummy = new THREE.Object3D();
    const tint = new THREE.Color();
    for (let i = 0; i < 26; i += 1) {
      const side = i % 2 === 0 ? 1 : -1;
      const bx = side > 0 ? 22 + (i % 5) * 9 : -34 - (i % 4) * 9;
      const bz = -48 + (i / 26) * 96 + ((i % 3) - 1) * 4;
      const bw = 6 + (i % 4) * 2.2;
      const bd = 7 + (i % 3) * 2.5;
      const bh = 8 + (i % 5) * 5.2;
      dummy.position.set(bx, bh / 2, bz);
      dummy.scale.set(bw, bh, bd);
      dummy.updateMatrix();
      buildings.setMatrixAt(i, dummy.matrix);
      tint.setHSL(0.58 + (i % 3) * 0.015, 0.22, 0.17 + (i % 4) * 0.03);
      buildings.setColorAt(i, tint);
    }
    buildings.computeBoundingSphere();
    scene.add(buildings);

    // Avenue trees via InstancedMesh (trunks + foliage crowns)
    const trunkGeo = new THREE.CylinderGeometry(0.18, 0.26, 2.2, 6);
    const trunkMat = new THREE.MeshStandardMaterial({ color: 0x5c4033, roughness: 0.92 });
    const crownGeo = new THREE.DodecahedronGeometry(1.55, 0);
    const crownMat = new THREE.MeshStandardMaterial({ color: 0x1f4d36, roughness: 0.85 });
    const treeCount = 24;
    const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, treeCount);
    const crowns = new THREE.InstancedMesh(crownGeo, crownMat, treeCount);
    for (let i = 0; i < treeCount; i += 1) {
      const side = i % 2 === 0 ? 12.6 : 16.0;
      const tz = -42 + Math.floor(i / 2) * 7.6;
      const scale = 0.86 + ((i * 19) % 30) / 100;
      dummy.position.set(i % 2 === 0 ? side : -22.5, 1.1 * scale, tz);
      dummy.scale.set(scale, scale, scale);
      dummy.updateMatrix();
      trunks.setMatrixAt(i, dummy.matrix);

      dummy.position.set(i % 2 === 0 ? side : -22.5, 3.0 * scale, tz);
      dummy.scale.set(scale * 1.1, scale * 0.95, scale * 1.1);
      dummy.updateMatrix();
      crowns.setMatrixAt(i, dummy.matrix);
      tint.setHSL(0.39 + (i % 4) * 0.015, 0.4, 0.22 + (i % 3) * 0.04);
      crowns.setColorAt(i, tint);
    }
    trunks.computeBoundingSphere();
    crowns.computeBoundingSphere();
    scene.add(trunks, crowns);

    // Streetlights along both sides
    const bulbMats: THREE.MeshStandardMaterial[] = [];
    for (let z = -36; z <= 36; z += 18) {
      const slLeft = buildStreetlightGroup(true);
      slLeft.group.position.set(-10.1, 0.24, z);
      scene.add(slLeft.group);
      bulbMats.push(slLeft.bulbMat);

      const slRight = buildStreetlightGroup(true);
      slRight.group.position.set(10.1, 0.24, z);
      slRight.group.rotation.y = Math.PI;
      scene.add(slRight.group);
      bulbMats.push(slRight.bulbMat);
    }

    // Moving vehicles & two-wheelers
    const actors: Array<{ group: THREE.Group; speed: number; dir: number; laneX: number }> = [];
    const carColors = [0xe2e8f0, 0x3b82f6, 0xf59e0b, 0x64748b, 0xdc2626];
    for (let i = 0; i < 6; i += 1) {
      const dir = i % 2 === 0 ? 1 : -1;
      const car = buildCarGroup(carColors[i % carColors.length]);
      const laneX = dir > 0 ? -5.8 : 5.8;
      car.position.set(laneX, 0.01, -36 + i * 14);
      car.rotation.y = dir > 0 ? 0 : Math.PI;
      scene.add(car);
      actors.push({ group: car, speed: 6 + (i % 3) * 2.2, dir, laneX });
    }
    for (let i = 0; i < 5; i += 1) {
      const dir = i % 2 === 0 ? 1 : -1;
      const bike = buildTwoWheelerGroup(i % 3 === 0 ? 0xf59e0b : 0x38bdf8);
      const laneX = dir > 0 ? -2.2 : 2.2;
      bike.position.set(laneX, 0.01, -32 + i * 15);
      bike.rotation.y = dir > 0 ? 0 : Math.PI;
      scene.add(bike);
      actors.push({ group: bike, speed: 8.5 + (i % 3) * 1.6, dir, laneX });
    }

    // Monsoon rain streaks (Instanced/Points)
    const rainCount = 420;
    const rainPos = new Float32Array(rainCount * 3);
    for (let i = 0; i < rainCount; i += 1) {
      rainPos[i * 3] = (Math.random() - 0.5) * 60;
      rainPos[i * 3 + 1] = Math.random() * 28;
      rainPos[i * 3 + 2] = (Math.random() - 0.5) * 85;
    }
    const rainGeo = new THREE.BufferGeometry();
    rainGeo.setAttribute('position', new THREE.BufferAttribute(rainPos, 3));
    const rainMat = new THREE.PointsMaterial({
      color: 0xbae6fd,
      size: 0.24,
      transparent: true,
      opacity: 0.65,
      depthWrite: false,
    });
    const rainPoints = new THREE.Points(rainGeo, rainMat);
    rainPoints.visible = rainRef.current;
    scene.add(rainPoints);

    // Hazard markers container
    const markersGroup = new THREE.Group();
    scene.add(markersGroup);
    let markerMeshes: THREE.Group[] = [];

    const rebuildMarkers = () => {
      while (markersGroup.children.length > 0) {
        const child = markersGroup.children[0];
        markersGroup.remove(child);
      }
      markerMeshes = [];
      for (const h of hazardsRef.current) {
        const [x, z] = mapLatLngToWorld(h.lat, h.lng);
        const marker = buildHazardMarkerGroup(h.risk_score, h.id, h.id === selectedIdRef.current);
        marker.position.set(x, 0.02, z);
        markersGroup.add(marker);
        markerMeshes.push(marker);
      }
    };
    rebuildMarkers();
    rebuildMarkersRef.current = rebuildMarkers;

    const applyEnvironment = () => {
      const mode = lightingRef.current;
      const wet = rainRef.current;
      rainPoints.visible = wet;
      roadMat.roughness = wet ? 0.22 : 0.88;
      roadMat.metalness = wet ? 0.45 : 0.08;

      if (mode === 'night') {
        scene.background = new THREE.Color(0x0b1220);
        (scene.fog as THREE.FogExp2).color.setHex(0x0b1220);
        (scene.fog as THREE.FogExp2).density = wet ? 0.015 : 0.01;
        keyLight.color.setHex(0xbfdbfe);
        keyLight.intensity = 1.05;
        hemiLight.color.setHex(0x38bdf8);
        hemiLight.groundColor.setHex(0x0f172a);
        hemiLight.intensity = 0.65;
        renderer.toneMappingExposure = 1.08;
        bulbMats.forEach((m) => {
          m.emissiveIntensity = 2.4;
        });
      } else if (mode === 'dusk') {
        scene.background = new THREE.Color(0x282135);
        (scene.fog as THREE.FogExp2).color.setHex(0x282135);
        (scene.fog as THREE.FogExp2).density = wet ? 0.014 : 0.009;
        keyLight.color.setHex(0xfdba74);
        keyLight.intensity = 1.9;
        hemiLight.color.setHex(0x93c5fd);
        hemiLight.groundColor.setHex(0x2d1f2d);
        hemiLight.intensity = 0.8;
        renderer.toneMappingExposure = 1.05;
        bulbMats.forEach((m) => {
          m.emissiveIntensity = 1.6;
        });
      } else {
        scene.background = new THREE.Color(0x9fb8d1);
        (scene.fog as THREE.FogExp2).color.setHex(0x9fb8d1);
        (scene.fog as THREE.FogExp2).density = wet ? 0.012 : 0.0065;
        keyLight.color.setHex(0xfff7ed);
        keyLight.intensity = 2.5;
        hemiLight.color.setHex(0xdbeafe);
        hemiLight.groundColor.setHex(0x475569);
        hemiLight.intensity = 1.1;
        renderer.toneMappingExposure = 0.96;
        bulbMats.forEach((m) => {
          m.emissiveIntensity = 0;
        });
      }
    };
    applyEnvironment();
    applyEnvironmentRef.current = applyEnvironment;

    // Pre-warm shaders once on GPU
    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    // Raycast marker click inspection
    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    const onPointerDown = (e: PointerEvent) => {
      const rect = renderer.domElement.getBoundingClientRect();
      pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointer, camera);
      const hits = raycaster.intersectObjects(markersGroup.children, true);
      for (const hit of hits) {
        const hid = hit.object.userData?.hazardId as string | undefined;
        if (hid) {
          onSelectRef.current(hid);
          return;
        }
      }
    };
    renderer.domElement.addEventListener('pointerdown', onPointerDown);

    // Resize observer
    const onResize = () => {
      const w = container.clientWidth || 960;
      const h = container.clientHeight || 540;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    const ro = new ResizeObserver(onResize);
    ro.observe(container);

    // Paced render loop (uses afterDraw on software WebGL to avoid starving the page)
    let disposed = false;
    let frameId = 0;
    let lastTime = performance.now();

    const afterDraw = (cb: () => void) => {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (disposed) {
          if (sync) gl.deleteSync(sync);
          return;
        }
        const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    };

    const tick = () => {
      if (disposed) return;
      const now = performance.now();
      const dt = Math.min(0.1, (now - lastTime) / 1000);
      lastTime = now;

      if (desiredCameraRef.current) {
        _camVec.set(...desiredCameraRef.current.pos);
        _targetVec.set(...desiredCameraRef.current.target);
        const factor = 1 - Math.exp(-5.5 * dt);
        camera.position.lerp(_camVec, factor);
        controls.target.lerp(_targetVec, factor);
        if (camera.position.distanceTo(_camVec) < 0.25 && controls.target.distanceTo(_targetVec) < 0.2) {
          desiredCameraRef.current = null;
        }
      }

      if (playingRef.current) {
        for (const actor of actors) {
          actor.group.position.z += actor.speed * actor.dir * dt;
          if (actor.group.position.z > 44) actor.group.position.z = -44;
          if (actor.group.position.z < -44) actor.group.position.z = 44;
        }
        if (rainRef.current) {
          const posAttr = rainGeo.getAttribute('position') as THREE.BufferAttribute;
          const arr = posAttr.array as Float32Array;
          for (let i = 0; i < rainCount; i += 1) {
            arr[i * 3 + 1] -= 28 * dt;
            if (arr[i * 3 + 1] < 0) arr[i * 3 + 1] = 28;
          }
          posAttr.needsUpdate = true;
        }
      }

      for (const m of markerMeshes) {
        const d = m.userData?.diamond as THREE.Mesh | undefined;
        if (d) d.rotation.y += dt * 1.4;
      }

      controls.update();
      renderer.render(scene, camera);

      if (isSoftwareGl) afterDraw(tick);
      else frameId = requestAnimationFrame(tick);
    };
    tick();

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      ro.disconnect();
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      controls.dispose();
      textures.dispose();
      rainGeo.dispose();
      rainMat.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, []);

  return (
    <section className="relative border border-slate-800 bg-[#0b1220] overflow-hidden h-[600px] sm:h-[640px]">
      {/* Dedicated WebGL container */}
      <div ref={mountRef} className="w-full h-full" />

      {/* Top-Left Spec Readout (solid rgba, NO backdrop-filter over WebGL) */}
      <div className="absolute top-4 left-4 max-w-xs border border-slate-700 bg-[#0b0f17]/90 px-4 py-3 space-y-1.5">
        <div className="text-[11px] font-mono uppercase tracking-wider text-amber-400 whitespace-nowrap">
          3D Digital Twin · ORR Flyover
        </div>
        {selectedHazard ? (
          <>
            <div className="text-sm font-semibold text-slate-50 leading-snug">
              {selectedHazard.id} · {selectedHazard.location_name}
            </div>
            <div className="text-xs text-slate-300 flex items-center justify-between gap-3">
              <span>{selectedHazard.hazard_type}</span>
              <span
                className={`font-mono font-semibold tabular-nums ${
                  selectedHazard.risk_score >= 70
                    ? 'text-red-400'
                    : selectedHazard.risk_score >= 40
                      ? 'text-amber-400'
                      : 'text-emerald-400'
                }`}
              >
                {selectedHazard.risk_score}/100 ({selectedHazard.risk_band})
              </span>
            </div>
            <button
              type="button"
              onClick={() => onOpenTicket(selectedHazard)}
              className="mt-1 px-2.5 py-1 text-xs font-medium border border-slate-600 text-slate-100 hover:border-amber-400 hover:text-amber-300 cursor-pointer"
            >
              Generate Action Ticket
            </button>
          </>
        ) : (
          <p className="text-xs text-slate-400">Click any hazard beacon to inspect risk details.</p>
        )}
      </div>

      {/* Collapsible Unified Bottom Control Dock */}
      <div
        className={`absolute left-1/2 -translate-x-1/2 bottom-4 w-[min(900px,94vw)] flex flex-col items-center transition-transform duration-200 ${
          dockOpen ? 'translate-y-0' : 'translate-y-[calc(100%-28px)]'
        }`}
      >
        <button
          type="button"
          onClick={() => setDockOpen((prev) => !prev)}
          className="px-3 py-1 text-[11px] font-mono bg-[#0f1520] border border-b-0 border-slate-700 text-slate-200 hover:text-amber-300 inline-flex items-center gap-1 cursor-pointer"
        >
          {dockOpen ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronUp className="w-3.5 h-3.5" />}
          {dockOpen ? 'Hide Controls' : 'Show Controls'}
        </button>
        <div className="w-full border border-slate-700 bg-[#0f1520]/95 px-4 py-2.5 flex flex-wrap items-center justify-between gap-3 text-xs">
          {/* Camera presets */}
          <div className="flex items-center gap-1">
            {(['overview', 'flyover', 'street', 'top'] as CameraPreset[]).map((p) => (
              <button
                key={p}
                type="button"
                onClick={() => setPreset(p)}
                className={`px-2.5 py-1 border capitalize cursor-pointer ${
                  preset === p
                    ? 'border-amber-500 bg-amber-500/15 text-amber-200'
                    : 'border-slate-700 text-slate-300 hover:border-slate-500'
                }`}
              >
                {p === 'street' ? 'Street' : p === 'top' ? 'Top' : p}
              </button>
            ))}
          </div>

          {/* Lighting mode */}
          <div className="flex items-center gap-1">
            {(['night', 'dusk', 'daylight'] as LightingMode[]).map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => setLightingMode(m)}
                className={`px-2.5 py-1 border capitalize cursor-pointer ${
                  lightingMode === m
                    ? 'border-sky-400 bg-sky-500/15 text-sky-200'
                    : 'border-slate-700 text-slate-300 hover:border-slate-500'
                }`}
              >
                {m}
              </button>
            ))}
          </div>

          {/* Monsoon & Traffic toggle */}
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setRainOn((v) => !v)}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 border cursor-pointer ${
                rainOn
                  ? 'border-sky-400 bg-sky-500/20 text-sky-200'
                  : 'border-slate-700 text-slate-300 hover:border-slate-500'
              }`}
            >
              <CloudRain className="w-3.5 h-3.5" />
              Monsoon
            </button>
            <button
              type="button"
              onClick={() => setPlaying((v) => !v)}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 border border-slate-700 text-slate-200 hover:border-amber-400 cursor-pointer"
            >
              {playing ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
              {playing ? 'Pause' : 'Play'}
            </button>
          </div>
        </div>
      </div>
    </section>
  );
}
