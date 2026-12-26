import * as THREE from 'three';

export interface ProceduralTextures {
  asphaltMap: THREE.CanvasTexture;
  concreteMap: THREE.CanvasTexture;
  dispose: () => void;
}

export function createCorridorTextures(maxAnisotropy: number): ProceduralTextures {
  // Asphalt road surface with Bengaluru ORR lane markings
  const roadCanvas = document.createElement('canvas');
  roadCanvas.width = 512;
  roadCanvas.height = 512;
  const rctx = roadCanvas.getContext('2d')!;
  rctx.fillStyle = '#202630';
  rctx.fillRect(0, 0, 512, 512);

  // Subtle aggregate grain
  for (let i = 0; i < 6500; i += 1) {
    const x = (i * 73) % 512;
    const y = ((i * 197) + Math.floor(i / 7)) % 512;
    const v = 26 + (i % 18);
    rctx.fillStyle = `rgb(${v},${v + 4},${v + 9})`;
    rctx.fillRect(x, y, 2, 2);
  }

  // Edge solid shoulder lines
  rctx.fillStyle = '#cbd5e1';
  rctx.fillRect(18, 0, 8, 512);
  rctx.fillRect(486, 0, 8, 512);

  // Center amber median double line
  rctx.fillStyle = '#d97706';
  rctx.fillRect(249, 0, 4, 512);
  rctx.fillRect(259, 0, 4, 512);

  // Dashed lane dividers
  rctx.fillStyle = '#e2e8f0';
  for (let y = 16; y < 512; y += 96) {
    rctx.fillRect(132, y, 6, 48);
    rctx.fillRect(374, y, 6, 48);
  }

  const asphaltMap = new THREE.CanvasTexture(roadCanvas);
  asphaltMap.colorSpace = THREE.SRGBColorSpace;
  asphaltMap.wrapS = THREE.RepeatWrapping;
  asphaltMap.wrapT = THREE.RepeatWrapping;
  asphaltMap.repeat.set(1, 7);
  asphaltMap.anisotropy = maxAnisotropy;

  // Concrete flyover texture
  const cCanvas = document.createElement('canvas');
  cCanvas.width = 256;
  cCanvas.height = 256;
  const cctx = cCanvas.getContext('2d')!;
  cctx.fillStyle = '#64748b';
  cctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 2000; i += 1) {
    const x = (i * 53) % 256;
    const y = (i * 113) % 256;
    const shade = 88 + (i % 24);
    cctx.fillStyle = `rgb(${shade},${shade + 8},${shade + 16})`;
    cctx.fillRect(x, y, 2, 2);
  }
  cctx.strokeStyle = 'rgba(30,41,59,0.28)';
  cctx.lineWidth = 2;
  for (let y = 0; y < 256; y += 64) {
    cctx.beginPath();
    cctx.moveTo(0, y);
    cctx.lineTo(256, y);
    cctx.stroke();
  }

  const concreteMap = new THREE.CanvasTexture(cCanvas);
  concreteMap.colorSpace = THREE.SRGBColorSpace;
  concreteMap.wrapS = THREE.RepeatWrapping;
  concreteMap.wrapT = THREE.RepeatWrapping;
  concreteMap.repeat.set(2, 6);
  concreteMap.anisotropy = maxAnisotropy;

  return {
    asphaltMap,
    concreteMap,
    dispose: () => {
      asphaltMap.dispose();
      concreteMap.dispose();
    },
  };
}

/** Composite 8-part passenger car grounded at y = 0 */
export function buildCarGroup(bodyHex: number): THREE.Group {
  const g = new THREE.Group();
  const bodyMat = new THREE.MeshStandardMaterial({ color: bodyHex, metalness: 0.65, roughness: 0.25 });
  const glassMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.85, roughness: 0.12 });
  const wheelMat = new THREE.MeshStandardMaterial({ color: 0x111827, metalness: 0.1, roughness: 0.85 });
  const headMat = new THREE.MeshStandardMaterial({ color: 0xfef3c7, emissive: 0xfde68a, emissiveIntensity: 1.6 });
  const tailMat = new THREE.MeshStandardMaterial({ color: 0xef4444, emissive: 0xdc2626, emissiveIntensity: 1.4 });

  const chassis = new THREE.Mesh(new THREE.BoxGeometry(1.75, 0.58, 3.8), bodyMat);
  chassis.position.y = 0.58;
  chassis.castShadow = true;
  g.add(chassis);

  const cabin = new THREE.Mesh(new THREE.BoxGeometry(1.48, 0.52, 2.0), glassMat);
  cabin.position.set(0, 1.08, -0.15);
  cabin.castShadow = true;
  g.add(cabin);

  const roof = new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.08, 1.7), bodyMat);
  roof.position.set(0, 1.36, -0.15);
  g.add(roof);

  const wheelGeo = new THREE.CylinderGeometry(0.32, 0.32, 0.22, 12);
  wheelGeo.rotateZ(Math.PI / 2);
  const wheelOffsets: Array<[number, number]> = [
    [-0.86, 1.15],
    [0.86, 1.15],
    [-0.86, -1.15],
    [0.86, -1.15],
  ];
  for (const [wx, wz] of wheelOffsets) {
    const w = new THREE.Mesh(wheelGeo, wheelMat);
    w.position.set(wx, 0.32, wz);
    g.add(w);
  }

  const headGeo = new THREE.BoxGeometry(0.32, 0.14, 0.08);
  const hl = new THREE.Mesh(headGeo, headMat);
  hl.position.set(-0.55, 0.62, 1.9);
  const hr = new THREE.Mesh(headGeo, headMat);
  hr.position.set(0.55, 0.62, 1.9);
  g.add(hl, hr);

  const tl = new THREE.Mesh(headGeo, tailMat);
  tl.position.set(-0.55, 0.62, -1.9);
  const tr = new THREE.Mesh(headGeo, tailMat);
  tr.position.set(0.55, 0.62, -1.9);
  g.add(tl, tr);

  return g;
}

/** Composite 7-part two-wheeler (scooter/bike + rider silhouette) grounded at y = 0 */
export function buildTwoWheelerGroup(accentHex: number): THREE.Group {
  const g = new THREE.Group();
  const metalMat = new THREE.MeshStandardMaterial({ color: accentHex, metalness: 0.7, roughness: 0.3 });
  const rubberMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, metalness: 0.05, roughness: 0.9 });
  const riderMat = new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.1, roughness: 0.75 });
  const helmetMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.4, roughness: 0.25 });
  const lampMat = new THREE.MeshStandardMaterial({ color: 0xfef08a, emissive: 0xfacc15, emissiveIntensity: 1.5 });

  const wheelGeo = new THREE.CylinderGeometry(0.28, 0.28, 0.12, 10);
  wheelGeo.rotateZ(Math.PI / 2);
  const fw = new THREE.Mesh(wheelGeo, rubberMat);
  fw.position.set(0, 0.28, 0.65);
  const rw = new THREE.Mesh(wheelGeo, rubberMat);
  rw.position.set(0, 0.28, -0.62);
  g.add(fw, rw);

  const frame = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.38, 1.35), metalMat);
  frame.position.set(0, 0.56, 0);
  frame.castShadow = true;
  g.add(frame);

  const handlebar = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.68, 6), metalMat);
  handlebar.rotation.z = Math.PI / 2;
  handlebar.position.set(0, 0.98, 0.45);
  g.add(handlebar);

  const lamp = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.12, 0.08), lampMat);
  lamp.position.set(0, 0.9, 0.68);
  g.add(lamp);

  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.58, 0.28), riderMat);
  torso.position.set(0, 1.08, -0.05);
  torso.rotation.x = 0.22;
  g.add(torso);

  const helmet = new THREE.Mesh(new THREE.SphereGeometry(0.16, 10, 8), helmetMat);
  helmet.position.set(0, 1.52, 0.05);
  g.add(helmet);

  return g;
}

/** Composite 5-part highway streetlight grounded at y = 0 */
export function buildStreetlightGroup(lit: boolean): { group: THREE.Group; bulbMat: THREE.MeshStandardMaterial } {
  const g = new THREE.Group();
  const poleMat = new THREE.MeshStandardMaterial({ color: 0x475569, metalness: 0.78, roughness: 0.35 });
  const baseMat = new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.2, roughness: 0.8 });
  const bulbMat = new THREE.MeshStandardMaterial({
    color: lit ? 0xfef3c7 : 0x64748b,
    emissive: lit ? 0xf59e0b : 0x000000,
    emissiveIntensity: lit ? 2.2 : 0,
    roughness: 0.2,
  });

  const plinth = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.36, 0.5, 8), baseMat);
  plinth.position.y = 0.25;
  g.add(plinth);

  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.13, 8.2, 8), poleMat);
  pole.position.y = 4.55;
  pole.castShadow = true;
  g.add(pole);

  const arm = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.1, 0.12), poleMat);
  arm.position.set(1.1, 8.55, 0);
  arm.rotation.z = 0.08;
  g.add(arm);

  const head = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.14, 0.34), poleMat);
  head.position.set(2.25, 8.64, 0);
  g.add(head);

  const lens = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.05, 0.26), bulbMat);
  lens.position.set(2.25, 8.56, 0);
  g.add(lens);

  return { group: g, bulbMat };
}

/** Composite 6-part Bengaluru ORR elevated flyover section */
export function buildFlyoverGroup(concreteMap: THREE.CanvasTexture): THREE.Group {
  const g = new THREE.Group();
  const concreteMat = new THREE.MeshStandardMaterial({
    map: concreteMap,
    color: 0x94a3b8,
    roughness: 0.85,
    metalness: 0.05,
  });
  const barrierMat = new THREE.MeshStandardMaterial({
    color: 0x475569,
    roughness: 0.78,
    metalness: 0.1,
  });
  const deckRoadMat = new THREE.MeshStandardMaterial({
    color: 0x1e2530,
    roughness: 0.9,
    metalness: 0.05,
  });

  // Main elevated deck slab spanning across corridor
  const deck = new THREE.Mesh(new THREE.BoxGeometry(10.5, 1.0, 92), concreteMat);
  deck.position.set(-14, 7.6, 0);
  deck.castShadow = true;
  deck.receiveShadow = true;
  g.add(deck);

  const deckSurface = new THREE.Mesh(new THREE.BoxGeometry(9.6, 0.08, 92), deckRoadMat);
  deckSurface.position.set(-14, 8.14, 0);
  deckSurface.receiveShadow = true;
  g.add(deckSurface);

  // Side jersey barriers
  const leftBarrier = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.9, 92), barrierMat);
  leftBarrier.position.set(-19.0, 8.55, 0);
  const rightBarrier = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.9, 92), barrierMat);
  rightBarrier.position.set(-9.0, 8.55, 0);
  g.add(leftBarrier, rightBarrier);

  // Piers + flared pier caps along z
  const pierZ = [-36, -18, 0, 18, 36];
  for (const z of pierZ) {
    const cap = new THREE.Mesh(new THREE.BoxGeometry(8.6, 1.1, 2.2), concreteMat);
    cap.position.set(-14, 6.6, z);
    cap.castShadow = true;
    g.add(cap);

    const col = new THREE.Mesh(new THREE.CylinderGeometry(1.15, 1.32, 6.1, 10), concreteMat);
    col.position.set(-14, 3.05, z);
    col.castShadow = true;
    g.add(col);
  }

  return g;
}

/** Composite 4-part hazard beacon marker anchored flush at y = 0 */
export function buildHazardMarkerGroup(riskScore: number, hazardId: string, selected: boolean): THREE.Group {
  const g = new THREE.Group();
  const colorHex = riskScore >= 70 ? 0xef4444 : riskScore >= 40 ? 0xf59e0b : 0x10b981;
  const ringMat = new THREE.MeshStandardMaterial({
    color: colorHex,
    emissive: colorHex,
    emissiveIntensity: selected ? 1.5 : 0.75,
    roughness: 0.25,
    metalness: 0.35,
  });
  const baseMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.65, metalness: 0.5 });

  // Ground halo disc
  const pad = new THREE.Mesh(new THREE.CylinderGeometry(selected ? 2.1 : 1.45, selected ? 2.3 : 1.6, 0.08, 16), ringMat);
  pad.position.y = 0.04;
  pad.userData = { hazardId };
  g.add(pad);

  // Pedestal base
  const plinth = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.65, 0.4, 8), baseMat);
  plinth.position.y = 0.28;
  plinth.userData = { hazardId };
  g.add(plinth);

  // Vertical mast
  const mastHeight = 2.0 + (riskScore / 100) * 3.0;
  const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, mastHeight, 6), baseMat);
  mast.position.y = 0.48 + mastHeight / 2;
  mast.userData = { hazardId };
  g.add(mast);

  // Floating diamond beacon
  const diamond = new THREE.Mesh(new THREE.OctahedronGeometry(selected ? 0.85 : 0.62, 0), ringMat);
  diamond.position.y = 0.7 + mastHeight;
  diamond.userData = { hazardId };
  g.add(diamond);

  g.userData = { hazardId, diamond };
  return g;
}
