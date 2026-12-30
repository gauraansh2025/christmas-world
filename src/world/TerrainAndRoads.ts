import * as THREE from 'three';
import { WORLD_CONFIG } from '../types';
import {
  CollisionWorld,
  getBridgeSurfaceHeight,
  getTerrainHeight,
  getWaterBasinDepthFactor,
} from '../engine/WorldMath';
import { ProceduralTextures } from '../engine/ProceduralTextures';

export interface TrafficLightVisual {
  id: string;
  x: number;
  z: number;
  nsRed: THREE.MeshBasicMaterial;
  nsYellow: THREE.MeshBasicMaterial;
  nsGreen: THREE.MeshBasicMaterial;
  ewRed: THREE.MeshBasicMaterial;
  ewYellow: THREE.MeshBasicMaterial;
  ewGreen: THREE.MeshBasicMaterial;
}

export interface WorldLightControl {
  nightFactorUpdate: (nf: number, elapsed: number) => void;
  trafficLights: TrafficLightVisual[];
}

export function buildTerrainAndRoads(scene: THREE.Scene, colliders: CollisionWorld): WorldLightControl {
  const snowTex = ProceduralTextures.snow();
  const asphaltTex = ProceduralTextures.asphalt();
  const stoneTex = ProceduralTextures.stoneWall();
  const woodTex = ProceduralTextures.woodPlanks('#6d4b31', 'bridge_wood');
  const iceTex = ProceduralTextures.ice();

  const nightMaterials: Array<{ mat: THREE.MeshStandardMaterial; baseEmissive: number }> = [];
  const nightPointLights: Array<{ light: THREE.PointLight; baseIntensity: number }> = [];
  const trafficLights: TrafficLightVisual[] = [];

  // 1. TERRAIN MESH with vertex-color slope/height shading
  const segs = 136;
  const terrainGeo = new THREE.PlaneGeometry(WORLD_CONFIG.size + 260, WORLD_CONFIG.size + 260, segs, segs);
  terrainGeo.rotateX(-Math.PI / 2);
  const posAttr = terrainGeo.attributes.position as THREE.BufferAttribute;
  const colors = new Float32Array(posAttr.count * 3);

  const cSnow = new THREE.Color('#eef4fc');
  const cRock = new THREE.Color('#4a5059');
  const cIceShore = new THREE.Color('#b4cadf');
  const cTmp = new THREE.Color();

  for (let i = 0; i < posAttr.count; i++) {
    const x = posAttr.getX(i);
    const z = posAttr.getZ(i);
    const y = getTerrainHeight(x, z);
    posAttr.setY(i, y);
  }
  terrainGeo.computeVertexNormals();
  const normAttr = terrainGeo.attributes.normal as THREE.BufferAttribute;

  for (let i = 0; i < posAttr.count; i++) {
    const x = posAttr.getX(i);
    const y = posAttr.getY(i);
    const z = posAttr.getZ(i);
    const ny = normAttr.getY(i);
    const basin = getWaterBasinDepthFactor(x, z);

    cTmp.copy(cSnow);
    // Steep slopes show exposed alpine rock
    if (ny < 0.84) {
      const rockT = Math.min(1, (0.84 - ny) / 0.28);
      cTmp.lerp(cRock, rockT * 0.85);
    }
    // Slight blue-grey tint near frozen shoreline
    if (basin > 0.2 && y < 0.2) {
      cTmp.lerp(cIceShore, Math.min(1, basin * 0.65));
    }
    // Higher peaks catch pure bright snow
    if (y > 42 && ny > 0.72) {
      cTmp.lerp(new THREE.Color('#f7fbff'), 0.6);
    }

    colors[i * 3] = cTmp.r;
    colors[i * 3 + 1] = cTmp.g;
    colors[i * 3 + 2] = cTmp.b;
  }
  terrainGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));

  const terrainMat = new THREE.MeshStandardMaterial({
    map: snowTex.map,
    bumpMap: snowTex.bumpMap,
    bumpScale: 0.08,
    roughnessMap: snowTex.roughnessMap,
    roughness: 0.88,
    metalness: 0.04,
    vertexColors: true,
  });
  const terrain = new THREE.Mesh(terrainGeo, terrainMat);
  terrain.receiveShadow = true;
  scene.add(terrain);

  // 2. FROZEN LAKE & CONNECTING STREAM ICE SURFACE
  const lakeGroup = new THREE.Group();
  const iceMat = new THREE.MeshPhysicalMaterial({
    map: iceTex.map,
    roughnessMap: iceTex.roughnessMap,
    bumpMap: iceTex.bumpMap,
    bumpScale: 0.06,
    color: '#b8dcf0',
    roughness: 0.16,
    metalness: 0.1,
    clearcoat: 0.9,
    clearcoatRoughness: 0.12,
    reflectivity: 0.9,
  });
  const icePlane = new THREE.Mesh(new THREE.PlaneGeometry(102, 148), iceMat);
  icePlane.rotation.x = -Math.PI / 2;
  icePlane.position.set(132, WORLD_CONFIG.lakeWaterY, 16);
  icePlane.receiveShadow = true;
  lakeGroup.add(icePlane);

  // Wooden pier extending onto frozen lake
  const pierMat = new THREE.MeshStandardMaterial({
    map: woodTex.map,
    bumpMap: woodTex.bumpMap,
    bumpScale: 0.04,
    roughness: 0.86,
  });
  const pierDeck = new THREE.Mesh(new THREE.BoxGeometry(16, 0.28, 3.6), pierMat);
  pierDeck.position.set(119, 0.36, 12);
  pierDeck.castShadow = true;
  pierDeck.receiveShadow = true;
  lakeGroup.add(pierDeck);
  for (const px of [112, 117, 122, 126.5]) {
    for (const pz of [10.4, 13.6]) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.16, 1.5, 8), pierMat);
      post.position.set(px, 0.55, pz);
      post.castShadow = true;
      lakeGroup.add(post);
      if (px === 126.5 || px === 117) {
        const bulbMat = new THREE.MeshStandardMaterial({
          color: '#ffe8b8',
          emissive: '#ffaa44',
          emissiveIntensity: 2.0,
          roughness: 0.25,
        });
        nightMaterials.push({ mat: bulbMat, baseEmissive: 2.2 });
        const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.16, 8, 8), bulbMat);
        bulb.position.set(px, 1.38, pz);
        lakeGroup.add(bulb);
      }
    }
  }
  // Snow cap rim on pier
  const pierSnow = new THREE.Mesh(
    new THREE.BoxGeometry(15.8, 0.06, 0.6),
    new THREE.MeshStandardMaterial({ color: '#edf3fa', roughness: 0.9 })
  );
  pierSnow.position.set(119, 0.52, 10.4);
  lakeGroup.add(pierSnow);
  const pierSnow2 = pierSnow.clone();
  pierSnow2.position.z = 13.6;
  lakeGroup.add(pierSnow2);
  scene.add(lakeGroup);

  // 3. ROAD NETWORK (flat, precision aligned to WORLD_CONFIG.roadCoords)
  const roadMat = new THREE.MeshStandardMaterial({
    map: asphaltTex.map,
    bumpMap: asphaltTex.bumpMap,
    bumpScale: 0.04,
    roughnessMap: asphaltTex.roughnessMap,
    roughness: 0.68,
    metalness: 0.08,
  });
  const sidewalkMat = new THREE.MeshStandardMaterial({
    color: '#c6ced9',
    roughness: 0.85,
    metalness: 0.04,
  });
  const curbMat = new THREE.MeshStandardMaterial({
    color: '#8f98a6',
    roughness: 0.8,
  });
  const yellowLineMat = new THREE.MeshBasicMaterial({ color: '#e5b84b' });
  const whiteLineMat = new THREE.MeshBasicMaterial({ color: '#dce4ef' });

  const roadGroup = new THREE.Group();
  const gridMin = -85;
  const gridMax = 85;
  const gridLen = gridMax - gridMin;

  // N-S roads
  for (const rx of WORLD_CONFIG.roadCoords) {
    const rMesh = new THREE.Mesh(new THREE.BoxGeometry(WORLD_CONFIG.roadWidth, 0.06, gridLen), roadMat);
    rMesh.position.set(rx, WORLD_CONFIG.roadY - 0.03, 0);
    rMesh.receiveShadow = true;
    roadGroup.add(rMesh);

    // Sidewalks in segments between intersections
    const segBounds = [
      [-85, -85],
      [-74.8, -37.2],
      [-26.8, 26.8],
      [37.2, 74.8],
    ];
    for (const [z0, z1] of segBounds) {
      if (z1 - z0 < 4) continue;
      const len = z1 - z0;
      const cz = (z0 + z1) / 2;
      for (const side of [-1, 1]) {
        // Leave opening for east bridge road on x=80 at z=32
        const sx = rx + side * WORLD_CONFIG.sidewalkCenterOffset;
        const sw = new THREE.Mesh(new THREE.BoxGeometry(WORLD_CONFIG.sidewalkWidth, 0.14, len), sidewalkMat);
        sw.position.set(sx, WORLD_CONFIG.sidewalkY / 2, cz);
        sw.receiveShadow = true;
        roadGroup.add(sw);
      }
      // Dashed yellow centerlines
      for (let z = z0 + 2.5; z < z1 - 2; z += 5.2) {
        const dash = new THREE.Mesh(new THREE.PlaneGeometry(0.16, 2.5), yellowLineMat);
        dash.rotation.x = -Math.PI / 2;
        dash.position.set(rx, WORLD_CONFIG.roadY + 0.012, z);
        roadGroup.add(dash);
      }
      // Crosswalk zebra stripes at both ends
      for (const endZ of [z0 + 1.3, z1 - 1.3]) {
        for (let ox = -3.8; ox <= 3.8; ox += 1.25) {
          const bar = new THREE.Mesh(new THREE.PlaneGeometry(0.65, 2.1), whiteLineMat);
          bar.rotation.x = -Math.PI / 2;
          bar.position.set(rx + ox, WORLD_CONFIG.roadY + 0.013, endZ);
          roadGroup.add(bar);
        }
      }
    }
  }

  // E-W roads
  for (const rz of WORLD_CONFIG.roadCoords) {
    const rMesh = new THREE.Mesh(new THREE.BoxGeometry(gridLen, 0.06, WORLD_CONFIG.roadWidth), roadMat);
    rMesh.position.set(0, WORLD_CONFIG.roadY - 0.028, rz);
    rMesh.receiveShadow = true;
    roadGroup.add(rMesh);

    const segBounds = [
      [-74.8, -37.2],
      [-26.8, 26.8],
      [37.2, 74.8],
    ];
    for (const [x0, x1] of segBounds) {
      const len = x1 - x0;
      const cx = (x0 + x1) / 2;
      for (const side of [-1, 1]) {
        const sz = rz + side * WORLD_CONFIG.sidewalkCenterOffset;
        const sw = new THREE.Mesh(new THREE.BoxGeometry(len, 0.14, WORLD_CONFIG.sidewalkWidth), sidewalkMat);
        sw.position.set(cx, WORLD_CONFIG.sidewalkY / 2, sz);
        sw.receiveShadow = true;
        roadGroup.add(sw);
      }
      for (let x = x0 + 2.5; x < x1 - 2; x += 5.2) {
        const dash = new THREE.Mesh(new THREE.PlaneGeometry(2.5, 0.16), yellowLineMat);
        dash.rotation.x = -Math.PI / 2;
        dash.position.set(x, WORLD_CONFIG.roadY + 0.014, rz);
        roadGroup.add(dash);
      }
      for (const endX of [x0 + 1.3, x1 - 1.3]) {
        for (let oz = -3.8; oz <= 3.8; oz += 1.25) {
          const bar = new THREE.Mesh(new THREE.PlaneGeometry(2.1, 0.65), whiteLineMat);
          bar.rotation.x = -Math.PI / 2;
          bar.position.set(endX, WORLD_CONFIG.roadY + 0.014, rz + oz);
          roadGroup.add(bar);
        }
      }
    }
  }

  // Smooth corner sidewalk aprons at intersections
  for (const rx of WORLD_CONFIG.roadCoords) {
    for (const rz of WORLD_CONFIG.roadCoords) {
      for (const sx of [-1, 1]) {
        for (const sz of [-1, 1]) {
          const pad = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.14, 3.2), curbMat);
          pad.position.set(
            rx + sx * WORLD_CONFIG.sidewalkCenterOffset,
            WORLD_CONFIG.sidewalkY / 2,
            rz + sz * WORLD_CONFIG.sidewalkCenterOffset
          );
          pad.receiveShadow = true;
          roadGroup.add(pad);
        }
      }
    }
  }

  // 4. PARKING AREAS (Central Parking Lot + South Square SUV Apron)
  const apronMat = roadMat;
  // SUV spawn apron right beside South Square
  const suvBay = new THREE.Mesh(new THREE.BoxGeometry(14, 0.07, 6.2), apronMat);
  suvBay.position.set(14, 0.02, 24.5);
  suvBay.receiveShadow = true;
  roadGroup.add(suvBay);
  for (const lx of [9.5, 18.5]) {
    const line = new THREE.Mesh(new THREE.PlaneGeometry(0.14, 5.2), whiteLineMat);
    line.rotation.x = -Math.PI / 2;
    line.position.set(lx, 0.06, 24.5);
    roadGroup.add(line);
  }
  // Larger public parking lot inside South Block West
  const lot = new THREE.Mesh(new THREE.BoxGeometry(18, 0.07, 22), apronMat);
  lot.position.set(-13, 0.025, 55);
  lot.receiveShadow = true;
  roadGroup.add(lot);
  for (let lz = 47; lz <= 63; lz += 4.0) {
    const stallLine = new THREE.Mesh(new THREE.PlaneGeometry(5.2, 0.14), whiteLineMat);
    stallLine.rotation.x = -Math.PI / 2;
    stallLine.position.set(-18, 0.065, lz);
    roadGroup.add(stallLine);
    const stallLine2 = stallLine.clone();
    stallLine2.position.x = -8;
    roadGroup.add(stallLine2);
  }

  // 5. EAST CHRISTMAS BRIDGE (x = 89..115, z = 32)
  const bridgeGroup = new THREE.Group();
  const stoneMat = new THREE.MeshStandardMaterial({
    map: stoneTex.map,
    bumpMap: stoneTex.bumpMap,
    bumpScale: 0.08,
    roughness: 0.9,
  });
  // Approach tarmac from x=85 to 89 and x=115 to 124
  const appL = new THREE.Mesh(new THREE.BoxGeometry(5, 0.08, 8.6), roadMat);
  appL.position.set(87, 0.03, 32);
  appL.receiveShadow = true;
  bridgeGroup.add(appL);
  const appR = new THREE.Mesh(new THREE.BoxGeometry(11, 0.12, 8.6), roadMat);
  appR.position.set(119.5, 0.06, 32);
  appR.receiveShadow = true;
  bridgeGroup.add(appR);

  // Segmented arched timber-stone deck matching getBridgeSurfaceHeight()
  const deckSegs = 22;
  const bMin = WORLD_CONFIG.bridgeMinX;
  const bMax = WORLD_CONFIG.bridgeMaxX;
  const dx = (bMax - bMin) / deckSegs;
  for (let i = 0; i < deckSegs; i++) {
    const x0 = bMin + i * dx;
    const x1 = x0 + dx;
    const xm = (x0 + x1) * 0.5;
    const y0 = getBridgeSurfaceHeight(x0, 32) ?? 0.06;
    const y1 = getBridgeSurfaceHeight(x1, 32) ?? 0.06;
    const ym = (y0 + y1) * 0.5;
    const slope = Math.atan2(y1 - y0, dx);
    const segLen = Math.hypot(dx, y1 - y0) + 0.14;

    const plank = new THREE.Mesh(new THREE.BoxGeometry(segLen, 0.42, 9.2), pierMat);
    plank.position.set(xm, ym - 0.21, 32);
    plank.rotation.z = slope;
    plank.castShadow = true;
    plank.receiveShadow = true;
    bridgeGroup.add(plank);

    // Side stone parapets / railings
    for (const side of [-1, 1]) {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(segLen, 0.95, 0.45), stoneMat);
      rail.position.set(xm, ym + 0.48, 32 + side * 4.55);
      rail.rotation.z = slope;
      rail.castShadow = true;
      bridgeGroup.add(rail);
    }

    // Arch underside pillars near ends
    if (i === 1 || i === deckSegs - 2) {
      for (const side of [-1, 1]) {
        const pillar = new THREE.Mesh(new THREE.BoxGeometry(1.8, 3.2, 2.0), stoneMat);
        pillar.position.set(xm, ym - 1.5, 32 + side * 3.8);
        pillar.castShadow = true;
        bridgeGroup.add(pillar);
      }
    }
  }
  // Colliders for bridge side walls
  colliders.addBox((bMin + bMax) / 2, 1.4, 32 - 4.75, bMax - bMin, 3.4, 0.55, { tag: 'bridge_rail' });
  colliders.addBox((bMin + bMax) / 2, 1.4, 32 + 4.75, bMax - bMin, 3.4, 0.55, { tag: 'bridge_rail' });

  // Glowing bridge posts
  for (const px of [90.5, 98, 106, 113.5]) {
    const py = getBridgeSurfaceHeight(px, 32) ?? 0.5;
    for (const side of [-1, 1]) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.42, 2.2, 0.42), stoneMat);
      post.position.set(px, py + 1.0, 32 + side * 4.55);
      post.castShadow = true;
      bridgeGroup.add(post);

      const lampMat = new THREE.MeshStandardMaterial({
        color: '#fff1cc',
        emissive: '#ffaa3b',
        emissiveIntensity: 2.2,
      });
      nightMaterials.push({ mat: lampMat, baseEmissive: 2.4 });
      const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.24, 10, 10), lampMat);
      lamp.position.set(px, py + 2.25, 32 + side * 4.55);
      bridgeGroup.add(lamp);
    }
  }
  scene.add(bridgeGroup);

  // 6. MOUNTAIN VIEWPOINT RAMP & OBSERVATION DECK (x=0, z=-146, y=15.5)
  const vpGroup = new THREE.Group();
  const rampSegs = 18;
  for (let i = 0; i < rampSegs; i++) {
    const z0 = -83 - i * 3.1;
    const z1 = z0 - 3.1;
    const zm = (z0 + z1) * 0.5;
    const y0 = getTerrainHeight(0, z0) + 0.04;
    const y1 = getTerrainHeight(0, z1) + 0.04;
    const ym = (y0 + y1) * 0.5;
    const dz = Math.abs(z1 - z0);
    const segLen = Math.hypot(dz, y1 - y0) + 0.3;
    const pitch = Math.atan2(y1 - y0, dz);
    const strip = new THREE.Mesh(new THREE.BoxGeometry(7.2, 0.14, segLen), roadMat);
    strip.position.set(0, ym - 0.04, zm);
    strip.rotation.x = pitch;
    strip.receiveShadow = true;
    vpGroup.add(strip);
  }
  const deckY = getTerrainHeight(0, -146);
  const deck = new THREE.Mesh(new THREE.CylinderGeometry(11.5, 12.2, 1.4, 24), stoneMat);
  deck.position.set(0, deckY - 0.4, -146);
  deck.receiveShadow = true;
  deck.castShadow = true;
  vpGroup.add(deck);

  // Railing around north half of observation deck
  for (let a = -Math.PI * 0.1; a <= Math.PI * 1.1; a += Math.PI / 9) {
    const rx = Math.cos(a) * 10.7;
    const rz = -146 + Math.sin(a) * 10.7;
    const p = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 1.25, 8), pierMat);
    p.position.set(rx, deckY + 0.85, rz);
    vpGroup.add(p);
  }
  // Glowing golden viewpoint star arch facing the town
  const archGold = new THREE.MeshStandardMaterial({
    color: '#ffd978',
    emissive: '#ffaa22',
    emissiveIntensity: 1.8,
    metalness: 0.7,
    roughness: 0.25,
  });
  nightMaterials.push({ mat: archGold, baseEmissive: 2.2 });
  const vpArch = new THREE.Mesh(new THREE.TorusGeometry(3.8, 0.18, 10, 32, Math.PI), archGold);
  vpArch.position.set(0, deckY + 2.8, -137);
  vpGroup.add(vpArch);
  const vpBrazier = new THREE.Mesh(new THREE.CylinderGeometry(0.65, 0.42, 0.9, 10), stoneMat);
  vpBrazier.position.set(0, deckY + 0.7, -146);
  vpGroup.add(vpBrazier);
  const vpFire = new THREE.Mesh(
    new THREE.ConeGeometry(0.42, 0.95, 8),
    new THREE.MeshBasicMaterial({ color: '#ff9033' })
  );
  vpFire.position.set(0, deckY + 1.45, -146);
  vpGroup.add(vpFire);
  const vpLight = new THREE.PointLight('#ff9a42', 4.0, 26, 1.4);
  vpLight.position.set(0, deckY + 2.2, -146);
  vpGroup.add(vpLight);
  scene.add(vpGroup);

  scene.add(roadGroup);

  // 7. STREETLIGHTS lining roads (emissive + sparse real PointLights for strong GPU perf)
  const poleMat = new THREE.MeshStandardMaterial({ color: '#263038', metalness: 0.75, roughness: 0.35 });
  const lampGroup = new THREE.Group();
  const streetPositions: Array<{ x: number; z: number; light: boolean }> = [];
  for (const r of WORLD_CONFIG.roadCoords) {
    for (const d of [-60, -14, 14, 60]) {
      streetPositions.push({ x: r + 7.2, z: d, light: Math.abs(r) === 32 && Math.abs(d) === 14 });
      streetPositions.push({ x: d, z: r + 7.2, light: Math.abs(r) === 32 && Math.abs(d) === 14 });
    }
  }
  const sharedBulbMat = new THREE.MeshStandardMaterial({
    color: '#fff3d4',
    emissive: '#ffb84d',
    emissiveIntensity: 2.2,
    roughness: 0.2,
  });
  nightMaterials.push({ mat: sharedBulbMat, baseEmissive: 2.8 });

  for (const sp of streetPositions) {
    const g = new THREE.Group();
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.14, 5.4, 8), poleMat);
    pole.position.y = 2.7;
    pole.castShadow = false;
    g.add(pole);

    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.12, 0.12), poleMat);
    arm.position.set(0.35, 5.2, 0);
    g.add(arm);

    const cap = new THREE.Mesh(new THREE.ConeGeometry(0.34, 0.26, 8), poleMat);
    cap.position.set(0.65, 5.38, 0);
    g.add(cap);

    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.2, 10, 10), sharedBulbMat);
    bulb.position.set(0.65, 5.1, 0);
    g.add(bulb);

    // Cute festive red wreath/bow on inner boulevard lamps
    const wreath = new THREE.Mesh(
      new THREE.TorusGeometry(0.28, 0.08, 6, 12),
      new THREE.MeshStandardMaterial({ color: '#1e542a', roughness: 0.8 })
    );
    wreath.position.set(0, 3.6, 0.16);
    g.add(wreath);

    const baseY = getTerrainHeight(sp.x, sp.z);
    g.position.set(sp.x, baseY, sp.z);
    lampGroup.add(g);
    colliders.addCylinder(sp.x, sp.z, 0.22, 0, 5.5, 'lamp');

    if (sp.light) {
      const pl = new THREE.PointLight('#ffbd69', 14, 24, 1.5);
      pl.position.set(sp.x + 0.65, baseY + 5.0, sp.z);
      scene.add(pl);
      nightPointLights.push({ light: pl, baseIntensity: 18 });
    }
  }
  scene.add(lampGroup);

  // 8. TRAFFIC LIGHTS at the 4 inner square intersections
  const housingMat = new THREE.MeshStandardMaterial({ color: '#1f252b', metalness: 0.55, roughness: 0.4 });
  const innerJunctions = [
    [-32, -32],
    [32, -32],
    [-32, 32],
    [32, 32],
  ];
  for (const [jx, jz] of innerJunctions) {
    const nsRed = new THREE.MeshBasicMaterial({ color: '#ff2b2b' });
    const nsYellow = new THREE.MeshBasicMaterial({ color: '#332b00' });
    const nsGreen = new THREE.MeshBasicMaterial({ color: '#0b2e16' });
    const ewRed = new THREE.MeshBasicMaterial({ color: '#2b0d0d' });
    const ewYellow = new THREE.MeshBasicMaterial({ color: '#332b00' });
    const ewGreen = new THREE.MeshBasicMaterial({ color: '#29f06a' });

    const makeSignalPole = (px: number, pz: number, rotY: number, isNS: boolean) => {
      const sg = new THREE.Group();
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.14, 4.8, 8), poleMat);
      post.position.y = 2.4;
      sg.add(post);
      const box = new THREE.Mesh(new THREE.BoxGeometry(0.42, 1.15, 0.34), housingMat);
      box.position.set(0, 4.2, 0.25);
      sg.add(box);
      const mats = isNS ? [nsRed, nsYellow, nsGreen] : [ewRed, ewYellow, ewGreen];
      [0.32, 0, -0.32].forEach((oy, idx) => {
        const lens = new THREE.Mesh(new THREE.CircleGeometry(0.12, 12), mats[idx]);
        lens.position.set(0, 4.2 + oy, 0.43);
        sg.add(lens);
      });
      sg.position.set(px, 0.14, pz);
      sg.rotation.y = rotY;
      scene.add(sg);
      colliders.addCylinder(px, pz, 0.24, 0, 5.0, 'traffic_pole');
    };

    makeSignalPole(jx + 5.8, jz + 5.8, Math.PI, true);
    makeSignalPole(jx - 5.8, jz - 5.8, 0, true);
    makeSignalPole(jx + 5.8, jz - 5.8, -Math.PI / 2, false);
    makeSignalPole(jx - 5.8, jz + 5.8, Math.PI / 2, false);

    trafficLights.push({
      id: `${jx}_${jz}`,
      x: jx,
      z: jz,
      nsRed,
      nsYellow,
      nsGreen,
      ewRed,
      ewYellow,
      ewGreen,
    });
  }

  return {
    trafficLights,
    nightFactorUpdate(nf: number, elapsed: number) {
      const glow = 0.25 + nf * 1.15;
      for (const m of nightMaterials) {
        m.mat.emissiveIntensity = m.baseEmissive * glow;
      }
      for (const pl of nightPointLights) {
        pl.light.intensity = pl.baseIntensity * (0.2 + nf * 1.1);
      }
      // Subtle flicker on mountain viewpoint brazier
      vpFire.scale.set(
        1 + Math.sin(elapsed * 9) * 0.08,
        1 + Math.sin(elapsed * 13) * 0.14,
        1 + Math.cos(elapsed * 10) * 0.08
      );
      vpLight.intensity = 3.2 + Math.sin(elapsed * 11) * 0.9;
    },
  };
}
