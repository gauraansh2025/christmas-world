import * as THREE from 'three';
import { CollisionWorld, getTerrainHeight, getWaterBasinDepthFactor, isOnRoad } from '../engine/WorldMath';
import { ProceduralTextures } from '../engine/ProceduralTextures';

export interface LandmarksControl {
  update: (elapsed: number, nightFactor: number) => void;
  setTreeDensity: (density: number) => void;
}

export function buildLandmarksAndForest(scene: THREE.Scene, colliders: CollisionWorld): LandmarksControl {
  const cobbleTex = ProceduralTextures.cobblestone();
  const snowMat = new THREE.MeshStandardMaterial({ color: '#eef4fb', roughness: 0.9, metalness: 0.02 });
  const woodMat = new THREE.MeshStandardMaterial({
    map: ProceduralTextures.woodPlanks('#6d462d', 'lm_wood').map,
    roughness: 0.85,
  });
  const stoneMat = new THREE.MeshStandardMaterial({
    map: ProceduralTextures.stoneWall().map,
    bumpMap: ProceduralTextures.stoneWall().bumpMap,
    bumpScale: 0.06,
    roughness: 0.9,
  });

  const bulbColors = ['#ff3b3b', '#ffcf40', '#3ee06e', '#4aa8ff', '#ff70b8', '#fff0b3'];
  const bulbMats = bulbColors.map(
    (c) => new THREE.MeshStandardMaterial({ color: c, emissive: c, emissiveIntensity: 2.2, roughness: 0.18 })
  );
  const starMat = new THREE.MeshStandardMaterial({
    color: '#ffe57a',
    emissive: '#ffbc2e',
    emissiveIntensity: 3.0,
    metalness: 0.7,
    roughness: 0.2,
  });

  // 1. CENTRAL TOWN SQUARE ([-22, 22] × [-22, 22])
  const squarePlaza = new THREE.Mesh(
    new THREE.BoxGeometry(44, 0.12, 44),
    new THREE.MeshStandardMaterial({
      map: cobbleTex.map,
      bumpMap: cobbleTex.bumpMap,
      bumpScale: 0.06,
      roughness: 0.84,
    })
  );
  squarePlaza.position.set(0, 0.06, 0);
  squarePlaza.receiveShadow = true;
  scene.add(squarePlaza);

  // Raised octagonal planter around Giant Christmas Tree
  const planter = new THREE.Mesh(new THREE.CylinderGeometry(4.8, 5.2, 0.85, 8), stoneMat);
  planter.position.set(0, 0.45, 0);
  planter.receiveShadow = true;
  planter.castShadow = true;
  scene.add(planter);
  colliders.addCylinder(0, 0, 4.9, 0, 5, 'giant_tree');

  // GIANT 16.5m CHRISTMAS TREE
  const treeGroup = new THREE.Group();
  const trunk = new THREE.Mesh(
    new THREE.CylinderGeometry(0.62, 0.85, 3.0, 10),
    new THREE.MeshStandardMaterial({ color: '#452c1b', roughness: 0.95 })
  );
  trunk.position.y = 1.6;
  treeGroup.add(trunk);

  const boughMat = new THREE.MeshStandardMaterial({ color: '#144425', roughness: 0.88 });
  const tierCount = 7;
  for (let i = 0; i < tierCount; i++) {
    const t = i / (tierCount - 1);
    const radius = 5.4 - t * 4.1;
    const height = 3.6 - t * 1.1;
    const y = 3.0 + i * 1.82;
    const cone = new THREE.Mesh(new THREE.ConeGeometry(radius, height, 14), boughMat);
    cone.position.y = y;
    cone.castShadow = true;
    cone.receiveShadow = true;
    treeGroup.add(cone);

    // Snow dusting skirt on each bough tier
    const cap = new THREE.Mesh(new THREE.ConeGeometry(radius * 0.96, height * 0.42, 14), snowMat);
    cap.position.y = y + height * 0.3;
    treeGroup.add(cap);

    // Animated colored string lights + shiny ornaments ringing each tier
    const count = Math.max(8, Math.floor(24 - i * 2.5));
    for (let j = 0; j < count; j++) {
      const a = (j / count) * Math.PI * 2 + i * 0.45;
      const lr = radius * 0.9;
      const ly = y - height * 0.34;
      const bulb = new THREE.Mesh(
        new THREE.SphereGeometry(i % 2 === 0 ? 0.16 : 0.19, 8, 8),
        bulbMats[(j + i) % bulbMats.length]
      );
      bulb.position.set(Math.cos(a) * lr, ly, Math.sin(a) * lr);
      treeGroup.add(bulb);
    }
  }

  // Radiant golden star topper
  const starTop = new THREE.Mesh(new THREE.OctahedronGeometry(0.95, 0), starMat);
  starTop.position.y = 16.0;
  starTop.scale.set(1, 1.35, 0.45);
  treeGroup.add(starTop);
  const starRing = new THREE.Mesh(new THREE.TorusGeometry(1.15, 0.08, 8, 24), starMat);
  starRing.position.y = 16.0;
  treeGroup.add(starRing);

  // Big warm tree lights illuminating the square
  const treeGlowTop = new THREE.PointLight('#ffd27d', 28, 42, 1.35);
  treeGlowTop.position.set(0, 12.5, 0);
  treeGroup.add(treeGlowTop);
  const treeGlowMid = new THREE.PointLight('#ff9a52', 18, 28, 1.4);
  treeGlowMid.position.set(0, 4.5, 5.8);
  treeGroup.add(treeGlowMid);

  // Massive pile of wrapped presents around base
  const giftThemes = [
    ['#b81d2a', '#ffd25a', 'gt1'],
    ['#1d5e37', '#e6e8ec', 'gt2'],
    ['#1e468a', '#ffd76a', 'gt3'],
    ['#d49b27', '#8c1d24', 'gt4'],
    ['#6c2254', '#f4d98c', 'gt5'],
  ];
  for (let i = 0; i < 26; i++) {
    const a = (i / 26) * Math.PI * 2 + (i % 3) * 0.14;
    const dist = 5.4 + (i % 3) * 0.95;
    const gw = 0.72 + (i % 4) * 0.18;
    const gh = 0.56 + (i % 3) * 0.24;
    const theme = giftThemes[i % giftThemes.length];
    const gMesh = new THREE.Mesh(
      new THREE.BoxGeometry(gw, gh, gw * 0.92),
      new THREE.MeshStandardMaterial({
        map: ProceduralTextures.giftWrap(theme[0], theme[1], theme[2]),
        roughness: 0.45,
      })
    );
    gMesh.position.set(Math.cos(a) * dist, 0.12 + gh / 2, Math.sin(a) * dist);
    gMesh.rotation.y = a + i * 0.5;
    gMesh.castShadow = true;
    treeGroup.add(gMesh);
  }
  scene.add(treeGroup);

  // Festive holiday arches at Town Square entrances + snowmen + wooden benches
  const archMat = new THREE.MeshStandardMaterial({ color: '#1b4f2a', roughness: 0.75 });
  const entrances = [
    { x: 0, z: 18, rot: 0 },
    { x: 0, z: -18, rot: 0 },
    { x: 18, z: 0, rot: Math.PI / 2 },
    { x: -18, z: 0, rot: Math.PI / 2 },
  ];
  for (const e of entrances) {
    const ag = new THREE.Group();
    const arch = new THREE.Mesh(new THREE.TorusGeometry(3.2, 0.26, 8, 20, Math.PI), archMat);
    arch.position.y = 2.6;
    ag.add(arch);
    for (const s of [-1, 1]) {
      const col = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.22, 2.8, 8), stoneMat);
      col.position.set(s * 3.2, 1.4, 0);
      ag.add(col);
    }
    for (let k = 0; k < 9; k++) {
      const a = (k / 8) * Math.PI;
      const b = new THREE.Mesh(new THREE.SphereGeometry(0.13, 6, 6), bulbMats[k % bulbMats.length]);
      b.position.set(Math.cos(a) * 3.2, 2.6 + Math.sin(a) * 3.2, 0.26);
      ag.add(b);
    }
    ag.position.set(e.x, 0.12, e.z);
    ag.rotation.y = e.rot;
    scene.add(ag);
  }

  // Snowmen around Town Square & Winter Garden
  const addSnowman = (sx: number, sz: number, rotY: number) => {
    const sm = new THREE.Group();
    const b1 = new THREE.Mesh(new THREE.SphereGeometry(0.68, 12, 12), snowMat);
    b1.position.y = 0.62;
    b1.castShadow = true;
    sm.add(b1);
    const b2 = new THREE.Mesh(new THREE.SphereGeometry(0.48, 12, 12), snowMat);
    b2.position.y = 1.52;
    b2.castShadow = true;
    sm.add(b2);
    const b3 = new THREE.Mesh(new THREE.SphereGeometry(0.32, 12, 12), snowMat);
    b3.position.y = 2.18;
    b3.castShadow = true;
    sm.add(b3);
    // Carrot nose
    const nose = new THREE.Mesh(
      new THREE.ConeGeometry(0.06, 0.34, 8),
      new THREE.MeshStandardMaterial({ color: '#e86a17', roughness: 0.7 })
    );
    nose.rotation.x = Math.PI / 2;
    nose.position.set(0, 2.18, 0.38);
    sm.add(nose);
    // Top hat
    const hatMat = new THREE.MeshStandardMaterial({ color: '#1a1d22', roughness: 0.75 });
    const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.36, 0.06, 12), hatMat);
    brim.position.y = 2.45;
    sm.add(brim);
    const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.25, 0.42, 12), hatMat);
    crown.position.y = 2.68;
    sm.add(crown);
    // Red scarf
    const scarf = new THREE.Mesh(
      new THREE.TorusGeometry(0.3, 0.07, 6, 14),
      new THREE.MeshStandardMaterial({ color: '#c41e2a', roughness: 0.85 })
    );
    scarf.rotation.x = Math.PI / 2;
    scarf.position.y = 1.88;
    sm.add(scarf);
    // Coal eyes & buttons
    const coalMat = new THREE.MeshBasicMaterial({ color: '#141414' });
    for (const ex of [-0.11, 0.11]) {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.04, 6, 6), coalMat);
      eye.position.set(ex, 2.26, 0.27);
      sm.add(eye);
    }
    for (const by of [1.38, 1.56, 1.72]) {
      const btn = new THREE.Mesh(new THREE.SphereGeometry(0.05, 6, 6), coalMat);
      btn.position.set(0, by, 0.46);
      sm.add(btn);
    }
    const baseY = getTerrainHeight(sx, sz);
    sm.position.set(sx, baseY, sz);
    sm.rotation.y = rotY;
    scene.add(sm);
    colliders.addCylinder(sx, sz, 0.65, 0, 2.8, 'snowman');
  };
  addSnowman(-10.5, 11.5, 0.6);
  addSnowman(11.5, -10.5, -2.2);
  addSnowman(14, 58, -1.2);
  addSnowman(-44, 15, 1.4);

  // Wooden Square Benches
  const addBench = (bx: number, bz: number, rotY: number) => {
    const bg = new THREE.Group();
    const seat = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.1, 0.58), woodMat);
    seat.position.y = 0.48;
    bg.add(seat);
    const back = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.55, 0.08), woodMat);
    back.position.set(0, 0.85, -0.25);
    bg.add(back);
    for (const lx of [-0.9, 0.9]) {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.48, 0.5), stoneMat);
      leg.position.set(lx, 0.24, 0);
      bg.add(leg);
    }
    bg.position.set(bx, 0.12, bz);
    bg.rotation.y = rotY;
    scene.add(bg);
    colliders.addBox(bx, 0.5, bz, Math.abs(Math.cos(rotY)) * 2.2 + Math.abs(Math.sin(rotY)) * 0.6, 1.0, Math.abs(Math.sin(rotY)) * 2.2 + Math.abs(Math.cos(rotY)) * 0.6, { tag: 'bench', blocksCamera: false });
  };
  addBench(-8.5, 0, Math.PI / 2);
  addBench(8.5, 0, -Math.PI / 2);
  addBench(0, -9.2, 0);
  addBench(0, 9.2, Math.PI);

  // 2. CHRISTMAS MARKET (West of Town Square: x in [-70, -42], z in [-22, 22])
  const marketGround = new THREE.Mesh(
    new THREE.BoxGeometry(30, 0.12, 44),
    new THREE.MeshStandardMaterial({ map: cobbleTex.map, roughness: 0.86 })
  );
  marketGround.position.set(-56, 0.06, 0);
  marketGround.receiveShadow = true;
  scene.add(marketGround);

  const stallTitles = [
    ['HOT COCOA', '#7c2121', '#4a0f12'],
    ['ORNAMENTS', '#184d30', '#0d2b1b'],
    ['GINGERBREAD', '#7b4319', '#4f280c'],
    ['CANDLES', '#6b2038', '#3e101f'],
    ['WINTER WOOLS', '#1c3e6b', '#0f233f'],
    ['TOYS & GIFTS', '#872020', '#541212'],
    ['BAKERY', '#7d4f1a', '#4d2f0d'],
    ['WREATHS', '#1f5228', '#113017'],
  ];
  stallTitles.forEach(([title, c1, c2], idx) => {
    const col = idx < 4 ? -64 : -48;
    const row = -15 + (idx % 4) * 10;
    const rotY = idx < 4 ? Math.PI / 2 : -Math.PI / 2;
    const st = new THREE.Group();

    const base = new THREE.Mesh(new THREE.BoxGeometry(4.4, 1.05, 2.5), woodMat);
    base.position.y = 0.62;
    base.castShadow = true;
    base.receiveShadow = true;
    st.add(base);

    const counter = new THREE.Mesh(new THREE.BoxGeometry(4.65, 0.12, 0.85), woodMat);
    counter.position.set(0, 1.18, 1.18);
    st.add(counter);

    for (const px of [-2.05, 2.05]) {
      for (const pz of [-1.05, 1.05]) {
        const post = new THREE.Mesh(new THREE.BoxGeometry(0.14, 2.55, 0.14), woodMat);
        post.position.set(px, 1.85, pz);
        st.add(post);
      }
    }

    const awning = new THREE.Mesh(
      new THREE.BoxGeometry(4.9, 0.14, 3.25),
      new THREE.MeshStandardMaterial({
        map: ProceduralTextures.stripedAwning(idx % 2 === 0 ? '#a41f27' : '#1b5b33', '#f4ede2'),
        roughness: 0.82,
      })
    );
    awning.position.set(0, 3.05, 0.1);
    awning.rotation.x = 0.18;
    awning.castShadow = true;
    st.add(awning);

    const snowTop = new THREE.Mesh(new THREE.BoxGeometry(4.85, 0.12, 2.2), snowMat);
    snowTop.position.set(0, 3.2, -0.35);
    snowTop.rotation.x = 0.18;
    st.add(snowTop);

    const sign = new THREE.Mesh(
      new THREE.PlaneGeometry(3.8, 0.72),
      new THREE.MeshStandardMaterial({
        map: ProceduralTextures.marketBanner(title, c1, c2),
        emissive: '#331d12',
        emissiveIntensity: 0.65,
      })
    );
    sign.position.set(0, 2.68, 1.24);
    st.add(sign);

    // Goods / gifts / warm lantern on counter
    for (let g = 0; g < 4; g++) {
      const box = new THREE.Mesh(
        new THREE.BoxGeometry(0.42, 0.34, 0.38),
        new THREE.MeshStandardMaterial({ color: bulbColors[(idx + g) % bulbColors.length], roughness: 0.5 })
      );
      box.position.set(-1.35 + g * 0.9, 1.38, 0.85);
      st.add(box);
    }
    const lantern = new THREE.Mesh(new THREE.SphereGeometry(0.14, 8, 8), bulbMats[5]);
    lantern.position.set(0, 2.22, 1.1);
    st.add(lantern);

    st.position.set(col, 0, row);
    st.rotation.y = rotY;
    scene.add(st);
    colliders.addBox(col, 1.4, row, 2.7, 2.8, 4.6, { tag: 'market_stall' });
  });

  // Warm market firepit braziers
  const marketLights: THREE.PointLight[] = [];
  for (const bz of [-8, 8]) {
    const pit = new THREE.Mesh(new THREE.CylinderGeometry(0.85, 0.62, 0.72, 10), stoneMat);
    pit.position.set(-56, 0.44, bz);
    scene.add(pit);
    const fire = new THREE.Mesh(
      new THREE.ConeGeometry(0.48, 0.95, 8),
      new THREE.MeshBasicMaterial({ color: '#ff8a2a' })
    );
    fire.position.set(-56, 1.18, bz);
    scene.add(fire);
    const pl = new THREE.PointLight('#ff9b42', 16, 22, 1.4);
    pl.position.set(-56, 2.2, bz);
    scene.add(pl);
    marketLights.push(pl);
    colliders.addCylinder(-56, bz, 0.95, 0, 2.0, 'brazier');
  }

  // Overhead fairy light strings spanning the market lane
  for (let z = -15; z <= 15; z += 6) {
    for (let x = -62; x <= -50; x += 2.0) {
      const sag = Math.sin(((x + 62) / 12) * Math.PI) * 0.65;
      const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.11, 6, 6), bulbMats[Math.abs(Math.round(x + z)) % bulbMats.length]);
      bulb.position.set(x, 4.1 - sag, z);
      scene.add(bulb);
    }
  }

  // 3. WINTER GAZEBO GARDEN (South Block: x=8, z=56)
  const gaz = new THREE.Group();
  const gazBase = new THREE.Mesh(new THREE.CylinderGeometry(4.2, 4.5, 0.42, 8), stoneMat);
  gazBase.position.y = 0.21;
  gaz.add(gazBase);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const p = new THREE.Mesh(new THREE.BoxGeometry(0.24, 3.2, 0.24), woodMat);
    p.position.set(Math.cos(a) * 3.5, 1.85, Math.sin(a) * 3.5);
    gaz.add(p);
  }
  const gazRoof = new THREE.Mesh(new THREE.ConeGeometry(4.8, 2.3, 8), snowMat);
  gazRoof.position.y = 4.45;
  gazRoof.castShadow = true;
  gaz.add(gazRoof);
  const gazLight = new THREE.PointLight('#ffd07a', 12, 18, 1.4);
  gazLight.position.y = 2.8;
  gaz.add(gazLight);
  gaz.position.set(8, 0, 56);
  scene.add(gaz);

  // 4. INSTANCED SNOW-COVERED PINE FOREST (High performance, frustum-aware!)
  const maxTrees = 520;
  const trunkGeo = new THREE.CylinderGeometry(0.22, 0.34, 2.6, 6);
  const trunkMat = new THREE.MeshStandardMaterial({ color: '#4c3222', roughness: 0.95 });
  const cone1Geo = new THREE.ConeGeometry(2.35, 3.6, 8);
  const cone2Geo = new THREE.ConeGeometry(1.85, 3.2, 8);
  const cone3Geo = new THREE.ConeGeometry(1.25, 2.7, 8);
  const capGeo = new THREE.ConeGeometry(1.65, 1.35, 8);
  const pineMat = new THREE.MeshStandardMaterial({ color: '#1b472b', roughness: 0.88 });

  const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, maxTrees);
  const tier1 = new THREE.InstancedMesh(cone1Geo, pineMat, maxTrees);
  const tier2 = new THREE.InstancedMesh(cone2Geo, pineMat, maxTrees);
  const tier3 = new THREE.InstancedMesh(cone3Geo, pineMat, maxTrees);
  const caps = new THREE.InstancedMesh(capGeo, snowMat, maxTrees);
  trunks.castShadow = false;
  tier1.castShadow = true;
  tier1.receiveShadow = true;
  tier2.castShadow = true;
  tier3.castShadow = false;
  caps.receiveShadow = true;

  const dummy = new THREE.Object3D();
  let placed = 0;

  // Deterministic pseudo-random forest scatter avoiding roads, town blocks, lake, and mountain ramp
  const rng = (s: number) => {
    const x = Math.sin(s * 12.9898) * 43758.5453;
    return x - Math.floor(x);
  };

  let attempt = 0;
  while (placed < maxTrees && attempt < 4200) {
    attempt++;
    const x = (rng(attempt * 1.13) - 0.5) * 350;
    const z = (rng(attempt * 2.41 + 7) - 0.5) * 350;

    // Keep outside dense town center & houses
    if (Math.abs(x) < 88 && Math.abs(z) < 88) {
      // Allow a few tasteful decorative pines in gardens & corners
      const inGarden = x >= 2 && x <= 18 && z >= 42 && z <= 70 && Math.hypot(x - 8, z - 56) > 6;
      const inSECorner = x >= 44 && x <= 72 && z >= 42 && z <= 47;
      if (!inGarden && !inSECorner) continue;
    }
    if (isOnRoad(x, z, 3.2)) continue;
    if (getWaterBasinDepthFactor(x, z) > 0.08) continue;
    if (Math.hypot(x, z + 146) < 16) continue; // keep viewpoint clear
    if (Math.abs(x) < 10 && z < -80 && z > -146) continue; // keep ramp clear
    const y = getTerrainHeight(x, z);
    if (y > 28) continue;

    const scale = 0.78 + rng(attempt * 3.7) * 0.92;
    const rotY = rng(attempt * 5.3) * Math.PI * 2;

    dummy.rotation.set(0, rotY, 0);
    dummy.scale.setScalar(scale);

    dummy.position.set(x, y + 1.2 * scale, z);
    dummy.updateMatrix();
    trunks.setMatrixAt(placed, dummy.matrix);

    dummy.position.set(x, y + 3.2 * scale, z);
    dummy.updateMatrix();
    tier1.setMatrixAt(placed, dummy.matrix);

    dummy.position.set(x, y + 5.1 * scale, z);
    dummy.updateMatrix();
    tier2.setMatrixAt(placed, dummy.matrix);

    dummy.position.set(x, y + 6.9 * scale, z);
    dummy.updateMatrix();
    tier3.setMatrixAt(placed, dummy.matrix);

    dummy.position.set(x, y + 7.55 * scale, z);
    dummy.updateMatrix();
    caps.setMatrixAt(placed, dummy.matrix);

    // Colliders for inner reachable forest trees only (saves perf)
    if (Math.hypot(x, z) < 155) {
      colliders.addCylinder(x, z, 0.42 * scale, y - 1, y + 6 * scale, 'tree');
    }
    placed++;
  }

  trunks.count = placed;
  tier1.count = placed;
  tier2.count = placed;
  tier3.count = placed;
  caps.count = placed;
  scene.add(trunks, tier1, tier2, tier3, caps);

  return {
    setTreeDensity(density: number) {
      const c = Math.max(80, Math.min(placed, Math.floor(placed * Math.min(1, density / 1.0))));
      trunks.count = c;
      tier1.count = c;
      tier2.count = c;
      tier3.count = c;
      caps.count = c;
    },
    update(elapsed: number, nightFactor: number) {
      const mult = 0.5 + nightFactor * 1.45;
      starMat.emissiveIntensity = 2.1 + nightFactor * 2.2 + Math.sin(elapsed * 2.4) * 0.3;
      starTop.rotation.y = elapsed * 0.55;
      for (let i = 0; i < bulbMats.length; i++) {
        bulbMats[i].emissiveIntensity = mult * (1.2 + 0.45 * Math.sin(elapsed * 3.1 + i * 1.1));
      }
      treeGlowTop.intensity = 10 + nightFactor * 28;
      treeGlowMid.intensity = 6 + nightFactor * 18;
      gazLight.intensity = 4 + nightFactor * 14;
      for (let i = 0; i < marketLights.length; i++) {
        marketLights[i].intensity = 11 + nightFactor * 10 + Math.sin(elapsed * 9 + i * 2) * 1.8;
      }
    },
  };
}
