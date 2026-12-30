import * as THREE from 'three';
import { CollisionWorld } from '../engine/WorldMath';
import { ProceduralTextures } from '../engine/ProceduralTextures';

export interface HousesControl {
  update: (dt: number, elapsed: number, nightFactor: number) => void;
}

interface HouseSpec {
  name: string;
  x: number;
  z: number;
  yaw: number;
  w: number;
  d: number;
  h: number;
  wallTex: 'brick_red' | 'brick_brown' | 'nordic_red' | 'alpine_cream' | 'wood_dark' | 'stone' | 'tudor';
  roofColor: string;
  accessible?: boolean;
  hasChimney?: boolean;
}

const HOUSE_SPECS: HouseSpec[] = [
  // 3 Walk-in accessible houses right along the North block!
  { name: 'Alpine Chalet', x: 0, z: -56, yaw: 0, w: 12, d: 9.5, h: 4.4, wallTex: 'alpine_cream', roofColor: '#4e3b31', accessible: true, hasChimney: true },
  { name: 'Nordic Red Cabin', x: -56, z: -56, yaw: 0, w: 11, d: 9, h: 4.0, wallTex: 'nordic_red', roofColor: '#2c333b', accessible: true, hasChimney: true },
  { name: 'Cozy Stone Cottage', x: 56, z: -56, yaw: 0, w: 11.5, d: 9, h: 4.1, wallTex: 'stone', roofColor: '#3f3530', accessible: true, hasChimney: true },

  // Additional unique exterior houses populating every residential block
  { name: 'Brick Colonial Manor', x: -62, z: -46, yaw: 0, w: 7.4, d: 6.4, h: 4.6, wallTex: 'brick_red', roofColor: '#2b3038', hasChimney: true },
  { name: 'Maple Tudor House', x: -56, z: 54, yaw: Math.PI, w: 11.8, d: 9.2, h: 4.8, wallTex: 'tudor', roofColor: '#3e302a', hasChimney: true },
  { name: 'Timber Log Cabin', x: -56, z: 68, yaw: Math.PI / 2, w: 8.6, d: 6.8, h: 3.6, wallTex: 'wood_dark', roofColor: '#3a2b22', hasChimney: true },
  { name: 'Heritage Brick Home', x: 56, z: 55, yaw: Math.PI, w: 11.2, d: 8.8, h: 4.5, wallTex: 'brick_brown', roofColor: '#2f343c', hasChimney: true },
  { name: 'Snowy Gable Villa', x: 65, z: -45, yaw: -Math.PI / 2, w: 7.0, d: 6.2, h: 4.2, wallTex: 'alpine_cream', roofColor: '#482e2a', hasChimney: true },
  { name: 'Lakeside Boathouse', x: 109, z: -6, yaw: -Math.PI / 2, w: 7.5, d: 6.0, h: 3.4, wallTex: 'nordic_red', roofColor: '#283038', hasChimney: true },
];

export function buildHouses(scene: THREE.Scene, colliders: CollisionWorld): HousesControl {
  const snowRoofMat = new THREE.MeshStandardMaterial({ color: '#eef4fb', roughness: 0.9, metalness: 0.02 });
  const stoneFoundMat = new THREE.MeshStandardMaterial({
    map: ProceduralTextures.stoneWall().map,
    bumpMap: ProceduralTextures.stoneWall().bumpMap,
    bumpScale: 0.06,
    roughness: 0.9,
  });
  const winTex = ProceduralTextures.warmWindow();
  const winMat = new THREE.MeshStandardMaterial({
    map: winTex.map,
    emissive: '#ffb85c',
    emissiveMap: winTex.emissiveMap,
    emissiveIntensity: 0.95,
    roughness: 0.2,
  });
  const doorMat = new THREE.MeshStandardMaterial({ color: '#4d281a', roughness: 0.72 });
  const woodFloorMat = new THREE.MeshStandardMaterial({
    map: ProceduralTextures.woodPlanks('#7d5232', 'floor_oak').map,
    roughness: 0.76,
  });
  const trimMat = new THREE.MeshStandardMaterial({ color: '#ebe6dc', roughness: 0.7 });
  const wreathMat = new THREE.MeshStandardMaterial({ color: '#1b5c2d', roughness: 0.8 });
  const ribbonMat = new THREE.MeshStandardMaterial({ color: '#c41e2a', roughness: 0.5 });

  const bulbPalette = ['#ff4242', '#ffd447', '#3ce074', '#4caeff', '#ff79c6'];
  const stringMats = bulbPalette.map(
    (c) => new THREE.MeshStandardMaterial({ color: c, emissive: c, emissiveIntensity: 1.8, roughness: 0.2 })
  );

  // Rising chimney smoke particle puffs
  const smokePuffs: Array<{ mesh: THREE.Mesh; baseX: number; baseY: number; baseZ: number; phase: number; speed: number }> = [];
  const smokeGeo = new THREE.SphereGeometry(0.45, 7, 7);
  const smokeMat = new THREE.MeshBasicMaterial({ color: '#d7e0eb', transparent: true, opacity: 0.34, depthWrite: false });

  const interiorLights: THREE.PointLight[] = [];

  for (const spec of HOUSE_SPECS) {
    // Skip tiny overlapping auxiliary houses if too close to main block center
    if (spec.name === 'Brick Colonial Manor' || spec.name === 'Snowy Gable Villa') continue;

    const group = new THREE.Group();
    group.position.set(spec.x, 0, spec.z);
    group.rotation.y = spec.yaw;

    // Wall material per style
    let wallMat: THREE.MeshStandardMaterial;
    if (spec.wallTex === 'brick_red') {
      const t = ProceduralTextures.brick('#8a3c30', 'brick_r');
      wallMat = new THREE.MeshStandardMaterial({ map: t.map, bumpMap: t.bumpMap, bumpScale: 0.06, roughness: 0.86 });
    } else if (spec.wallTex === 'brick_brown') {
      const t = ProceduralTextures.brick('#6f4938', 'brick_b');
      wallMat = new THREE.MeshStandardMaterial({ map: t.map, bumpMap: t.bumpMap, bumpScale: 0.06, roughness: 0.86 });
    } else if (spec.wallTex === 'nordic_red') {
      const t = ProceduralTextures.woodPlanks('#942828', 'nordic_r', true);
      wallMat = new THREE.MeshStandardMaterial({ map: t.map, bumpMap: t.bumpMap, bumpScale: 0.05, roughness: 0.78 });
    } else if (spec.wallTex === 'wood_dark') {
      const t = ProceduralTextures.woodPlanks('#5a3925', 'log_dark', false);
      wallMat = new THREE.MeshStandardMaterial({ map: t.map, bumpMap: t.bumpMap, bumpScale: 0.07, roughness: 0.82 });
    } else if (spec.wallTex === 'stone') {
      const t = ProceduralTextures.stoneWall();
      wallMat = new THREE.MeshStandardMaterial({ map: t.map, bumpMap: t.bumpMap, bumpScale: 0.08, roughness: 0.88 });
    } else if (spec.wallTex === 'tudor') {
      wallMat = new THREE.MeshStandardMaterial({ color: '#e6dfd1', roughness: 0.88 });
    } else {
      wallMat = new THREE.MeshStandardMaterial({ color: '#e7dac6', roughness: 0.85 });
    }

    const { w, d, h } = spec;
    const baseY = 0.25;

    // Foundation slab
    const found = new THREE.Mesh(new THREE.BoxGeometry(w + 0.35, 0.5, d + 0.35), stoneFoundMat);
    found.position.y = 0.2;
    found.receiveShadow = true;
    found.castShadow = true;
    group.add(found);

    if (spec.accessible) {
      // Hollow walk-in walls (front door faces local +Z)
      const t = 0.35;
      const doorW = 2.0;
      const sideW = (w - doorW) / 2;

      // Floor inside
      const floor = new THREE.Mesh(new THREE.BoxGeometry(w - 0.1, 0.1, d - 0.1), woodFloorMat);
      floor.position.y = baseY + 0.22;
      floor.receiveShadow = true;
      group.add(floor);

      // Back wall (-Z)
      const backW = new THREE.Mesh(new THREE.BoxGeometry(w, h, t), wallMat);
      backW.position.set(0, baseY + h / 2, -d / 2 + t / 2);
      backW.castShadow = true;
      backW.receiveShadow = true;
      group.add(backW);

      // Left & Right walls
      const leftW = new THREE.Mesh(new THREE.BoxGeometry(t, h, d), wallMat);
      leftW.position.set(-w / 2 + t / 2, baseY + h / 2, 0);
      leftW.castShadow = true;
      leftW.receiveShadow = true;
      group.add(leftW);

      const rightW = new THREE.Mesh(new THREE.BoxGeometry(t, h, d), wallMat);
      rightW.position.set(w / 2 - t / 2, baseY + h / 2, 0);
      rightW.castShadow = true;
      rightW.receiveShadow = true;
      group.add(rightW);

      // Split Front wall with open doorway
      const fLeft = new THREE.Mesh(new THREE.BoxGeometry(sideW, h, t), wallMat);
      fLeft.position.set(-w / 2 + sideW / 2, baseY + h / 2, d / 2 - t / 2);
      fLeft.castShadow = true;
      group.add(fLeft);

      const fRight = new THREE.Mesh(new THREE.BoxGeometry(sideW, h, t), wallMat);
      fRight.position.set(w / 2 - sideW / 2, baseY + h / 2, d / 2 - t / 2);
      fRight.castShadow = true;
      group.add(fRight);

      const fTop = new THREE.Mesh(new THREE.BoxGeometry(doorW, h - 2.6, t), wallMat);
      fTop.position.set(0, baseY + 2.6 + (h - 2.6) / 2, d / 2 - t / 2);
      group.add(fTop);

      // Open door leaf swung inside
      const openDoor = new THREE.Mesh(new THREE.BoxGeometry(1.1, 2.5, 0.1), doorMat);
      openDoor.position.set(-0.95, baseY + 1.45, d / 2 - 0.72);
      openDoor.rotation.y = Math.PI * 0.42;
      group.add(openDoor);

      // World-space hollow colliders respecting yaw (0 on all 3 accessible houses!)
      colliders.addBox(spec.x, baseY + h / 2, spec.z - d / 2 + t / 2, w, h, t, { tag: 'house_wall' });
      colliders.addBox(spec.x - w / 2 + t / 2, baseY + h / 2, spec.z, t, h, d, { tag: 'house_wall' });
      colliders.addBox(spec.x + w / 2 - t / 2, baseY + h / 2, spec.z, t, h, d, { tag: 'house_wall' });
      colliders.addBox(spec.x - w / 2 + sideW / 2, baseY + h / 2, spec.z + d / 2 - t / 2, sideW, h, t, { tag: 'house_wall' });
      colliders.addBox(spec.x + w / 2 - sideW / 2, baseY + h / 2, spec.z + d / 2 - t / 2, sideW, h, t, { tag: 'house_wall' });

      // FURNISHED INTERIOR!
      buildInterior(group, w, d, baseY + 0.27, colliders, spec.x, spec.z, interiorLights);
    } else {
      // Solid exterior body
      const body = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), wallMat);
      body.position.y = baseY + h / 2;
      body.castShadow = true;
      body.receiveShadow = true;
      group.add(body);

      // Recessed Front Door
      const door = new THREE.Mesh(new THREE.BoxGeometry(1.25, 2.35, 0.14), doorMat);
      door.position.set(0, baseY + 1.2, d / 2 + 0.05);
      group.add(door);

      // Rotated AABB collider
      const cos = Math.abs(Math.cos(spec.yaw));
      const sin = Math.abs(Math.sin(spec.yaw));
      const bx = w * cos + d * sin;
      const bz = w * sin + d * cos;
      colliders.addBox(spec.x, baseY + h / 2, spec.z, bx + 0.2, h + 1.5, bz + 0.2, { tag: 'house' });
    }

    // Tudor timber framing details
    if (spec.wallTex === 'tudor') {
      const beamMat = new THREE.MeshStandardMaterial({ color: '#3b2416', roughness: 0.8 });
      for (const ox of [-w / 2 + 0.2, -w / 4, w / 4, w / 2 - 0.2]) {
        const beam = new THREE.Mesh(new THREE.BoxGeometry(0.22, h, d + 0.1), beamMat);
        beam.position.set(ox, baseY + h / 2, 0);
        group.add(beam);
      }
      const cross = new THREE.Mesh(new THREE.BoxGeometry(w + 0.12, 0.22, d + 0.12), beamMat);
      cross.position.set(0, baseY + h * 0.56, 0);
      group.add(cross);
    }

    // Front Porch & Steps
    const porch = new THREE.Mesh(new THREE.BoxGeometry(3.8, 0.34, 1.9), stoneFoundMat);
    porch.position.set(0, 0.2, d / 2 + 0.95);
    porch.receiveShadow = true;
    group.add(porch);
    const porchRoof = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.18, 2.2), snowRoofMat);
    porchRoof.position.set(0, baseY + 2.85, d / 2 + 0.95);
    porchRoof.rotation.x = 0.14;
    porchRoof.castShadow = true;
    group.add(porchRoof);
    for (const px of [-1.75, 1.75]) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.18, 2.65, 0.18), trimMat);
      post.position.set(px, baseY + 1.45, d / 2 + 1.75);
      group.add(post);
    }

    // Christmas Wreath above front door
    const wreath = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.12, 8, 16), wreathMat);
    wreath.position.set(0, baseY + 2.98, d / 2 + 2.02);
    group.add(wreath);
    const bow = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.22, 0.12), ribbonMat);
    bow.position.set(0, baseY + 2.58, d / 2 + 2.08);
    group.add(bow);

    // Warm Glowing Windows (front, back, sides)
    const addWindow = (wx: number, wy: number, wz: number, rotY = 0) => {
      const wg = new THREE.Group();
      const pane = new THREE.Mesh(new THREE.BoxGeometry(1.55, 1.5, 0.12), winMat);
      wg.add(pane);
      const sill = new THREE.Mesh(new THREE.BoxGeometry(1.75, 0.14, 0.28), snowRoofMat);
      sill.position.y = -0.8;
      wg.add(sill);
      wg.position.set(wx, wy, wz);
      wg.rotation.y = rotY;
      group.add(wg);
    };
    const wy = baseY + h * 0.5;
    addWindow(-w * 0.31, wy, d / 2 + 0.05);
    addWindow(w * 0.31, wy, d / 2 + 0.05);
    addWindow(-w * 0.28, wy, -d / 2 - 0.05, Math.PI);
    addWindow(w * 0.28, wy, -d / 2 - 0.05, Math.PI);
    addWindow(-w / 2 - 0.05, wy, 0, -Math.PI / 2);
    addWindow(w / 2 + 0.05, wy, 0, Math.PI / 2);

    // Pitched Gable Roof + Thick Snow Cap
    const roofH = 2.8;
    const roofOver = 0.7;
    const halfSpan = d / 2 + roofOver;
    const slopeLen = Math.hypot(halfSpan, roofH);
    const slopeAng = Math.atan2(roofH, halfSpan);
    const darkRoofMat = new THREE.MeshStandardMaterial({ color: spec.roofColor, roughness: 0.85 });

    for (const side of [-1, 1]) {
      const plane = new THREE.Mesh(new THREE.BoxGeometry(w + roofOver * 2, 0.22, slopeLen), darkRoofMat);
      plane.position.set(0, baseY + h + roofH / 2 - 0.06, side * (halfSpan / 2));
      plane.rotation.x = side * slopeAng;
      plane.castShadow = true;
      group.add(plane);

      const snowSlab = new THREE.Mesh(new THREE.BoxGeometry(w + roofOver * 2 + 0.08, 0.24, slopeLen + 0.12), snowRoofMat);
      snowSlab.position.set(0, baseY + h + roofH / 2 + 0.12, side * (halfSpan / 2));
      snowSlab.rotation.x = side * slopeAng;
      snowSlab.receiveShadow = true;
      group.add(snowSlab);
    }

    // Gable triangular end walls
    const gableShape = new THREE.Shape();
    gableShape.moveTo(-d / 2, 0);
    gableShape.lineTo(d / 2, 0);
    gableShape.lineTo(0, roofH);
    gableShape.closePath();
    const gableGeo = new THREE.ShapeGeometry(gableShape);
    for (const side of [-1, 1]) {
      const gable = new THREE.Mesh(gableGeo, wallMat);
      gable.position.set(side * (w / 2 - 0.01), baseY + h - 0.05, 0);
      gable.rotation.y = side > 0 ? Math.PI / 2 : -Math.PI / 2;
      group.add(gable);
    }

    // Hanging outdoor Christmas eaves lights along front fascia
    const bulbCount = 12;
    for (let i = 0; i < bulbCount; i++) {
      const bx = -w / 2 + 0.4 + (i / (bulbCount - 1)) * (w - 0.8);
      const b = new THREE.Mesh(new THREE.SphereGeometry(0.11, 6, 6), stringMats[i % stringMats.length]);
      b.position.set(bx, baseY + h - 0.12 - Math.sin((i / bulbCount) * Math.PI * 3) * 0.08, d / 2 + roofOver - 0.12);
      group.add(b);
    }

    // Brick Chimney + rising smoke particles
    if (spec.hasChimney) {
      const chim = new THREE.Mesh(
        new THREE.BoxGeometry(1.1, roofH + 2.1, 1.1),
        new THREE.MeshStandardMaterial({ map: ProceduralTextures.brick('#7a3529', 'chim').map, roughness: 0.9 })
      );
      chim.position.set(w * 0.3, baseY + h + roofH * 0.52, -d * 0.22);
      chim.castShadow = true;
      group.add(chim);
      const chimCap = new THREE.Mesh(new THREE.BoxGeometry(1.32, 0.22, 1.32), snowRoofMat);
      chimCap.position.set(w * 0.3, baseY + h + roofH * 0.52 + (roofH + 2.1) / 2 + 0.08, -d * 0.22);
      group.add(chimCap);

      // Compute world chimney top for smoke puffs
      const worldChim = new THREE.Vector3(w * 0.3, baseY + h + roofH + 1.8, -d * 0.22)
        .applyAxisAngle(new THREE.Vector3(0, 1, 0), spec.yaw)
        .add(new THREE.Vector3(spec.x, 0, spec.z));
      for (let s = 0; s < 4; s++) {
        const puff = new THREE.Mesh(smokeGeo, smokeMat);
        puff.position.set(worldChim.x, worldChim.y + s * 1.4, worldChim.z);
        scene.add(puff);
        smokePuffs.push({
          mesh: puff,
          baseX: worldChim.x,
          baseY: worldChim.y,
          baseZ: worldChim.z,
          phase: s * 0.25 + Math.random(),
          speed: 0.32 + Math.random() * 0.1,
        });
      }
    }

    // Walkway path to front sidewalk
    const walkway = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.08, 5.2), stoneFoundMat);
    walkway.position.set(0, 0.06, d / 2 + 4.1);
    walkway.receiveShadow = true;
    group.add(walkway);

    // Outdoor decorative garden snowman in front yard
    const yardSnow = new THREE.Mesh(new THREE.SphereGeometry(0.42, 10, 10), snowRoofMat);
    yardSnow.position.set(-w * 0.34, 0.38, d / 2 + 3.0);
    group.add(yardSnow);
    const yardHead = new THREE.Mesh(new THREE.SphereGeometry(0.26, 10, 10), snowRoofMat);
    yardHead.position.set(-w * 0.34, 0.94, d / 2 + 3.0);
    group.add(yardHead);

    scene.add(group);
  }

  return {
    update(dt: number, elapsed: number, nightFactor: number) {
      // Twinkle house lights & warm window glow
      winMat.emissiveIntensity = 0.45 + nightFactor * 1.35;
      for (let i = 0; i < stringMats.length; i++) {
        stringMats[i].emissiveIntensity =
          (0.65 + nightFactor * 1.9) * (0.82 + 0.28 * Math.sin(elapsed * 3.5 + i * 1.3));
      }
      for (const pl of interiorLights) {
        pl.intensity = 10 + Math.sin(elapsed * 7.5) * 1.2 + nightFactor * 5;
      }
      // Rising chimney smoke drifting gently eastward in winter wind
      for (const sp of smokePuffs) {
        sp.phase = (sp.phase + dt * sp.speed) % 1;
        const t = sp.phase;
        sp.mesh.position.set(
          sp.baseX + t * 3.8 + Math.sin(elapsed + t * 4) * 0.35,
          sp.baseY + t * 6.5,
          sp.baseZ + t * 1.4
        );
        const s = 0.55 + t * 1.75;
        sp.mesh.scale.setScalar(s);
      }
    },
  };
}

/** Cozy furnished walk-in interior for accessible homes */
function buildInterior(
  houseGroup: THREE.Group,
  w: number,
  d: number,
  floorY: number,
  colliders: CollisionWorld,
  wx: number,
  wz: number,
  interiorLights: THREE.PointLight[]
): void {
  const sofaMat = new THREE.MeshStandardMaterial({ color: '#7c2429', roughness: 0.85 });
  const woodMat = new THREE.MeshStandardMaterial({ color: '#5c3c24', roughness: 0.72 });
  const bedSheetMat = new THREE.MeshStandardMaterial({ color: '#274c3f', roughness: 0.86 });
  const pillowMat = new THREE.MeshStandardMaterial({ color: '#f3eee4', roughness: 0.85 });
  const rugMat = new THREE.MeshStandardMaterial({ color: '#8f2930', roughness: 0.96 });
  const kitchenMat = new THREE.MeshStandardMaterial({ color: '#d8d0c5', roughness: 0.65 });
  const stoveMat = new THREE.MeshStandardMaterial({ color: '#2d3238', metalness: 0.6, roughness: 0.4 });
  const pineMat = new THREE.MeshStandardMaterial({ color: '#1b5028', roughness: 0.85 });

  // Warm interior pendant light
  const pl = new THREE.PointLight('#ffbd72', 14, 15, 1.3);
  pl.position.set(0, floorY + 3.1, 0);
  houseGroup.add(pl);
  interiorLights.push(pl);

  // Rug in living center
  const rug = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.04, 2.8), rugMat);
  rug.position.set(-1.4, floorY + 0.02, 0.5);
  houseGroup.add(rug);

  // Sofa facing fireplace/tree
  const sofaBase = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.48, 0.95), sofaMat);
  sofaBase.position.set(-2.2, floorY + 0.24, 1.2);
  houseGroup.add(sofaBase);
  const sofaBack = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.65, 0.24), sofaMat);
  sofaBack.position.set(-2.2, floorY + 0.62, 1.58);
  houseGroup.add(sofaBack);
  colliders.addBox(wx - 2.2, floorY + 0.45, wz + 1.2, 2.6, 0.9, 0.95, { tag: 'furniture', blocksCamera: false });

  // Coffee table
  const table = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.42, 0.72), woodMat);
  table.position.set(-2.2, floorY + 0.21, -0.05);
  houseGroup.add(table);

  // Glowing Hearth Fireplace against back wall
  const fp = new THREE.Mesh(
    new THREE.BoxGeometry(2.2, 2.0, 0.8),
    new THREE.MeshStandardMaterial({ color: '#5c5955', roughness: 0.9 })
  );
  fp.position.set(-2.2, floorY + 1.0, -d / 2 + 0.75);
  houseGroup.add(fp);
  const fireGlow = new THREE.Mesh(
    new THREE.BoxGeometry(1.1, 0.68, 0.42),
    new THREE.MeshBasicMaterial({ color: '#ff8a2a' })
  );
  fireGlow.position.set(-2.2, floorY + 0.45, -d / 2 + 1.02);
  houseGroup.add(fireGlow);

  // Kitchen counter along right wall
  const counter = new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.92, 4.2), kitchenMat);
  counter.position.set(w / 2 - 0.9, floorY + 0.46, 0.6);
  houseGroup.add(counter);
  const cooktop = new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.08, 1.1), stoveMat);
  cooktop.position.set(w / 2 - 0.9, floorY + 0.96, 1.4);
  houseGroup.add(cooktop);
  colliders.addBox(wx + w / 2 - 0.9, floorY + 0.5, wz + 0.6, 1.0, 1.0, 4.2, { tag: 'furniture', blocksCamera: false });

  // Bed in back-right cozy nook
  const bedFrame = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.36, 2.4), woodMat);
  bedFrame.position.set(w / 2 - 1.9, floorY + 0.18, -d / 2 + 1.85);
  houseGroup.add(bedFrame);
  const mattress = new THREE.Mesh(new THREE.BoxGeometry(2.05, 0.32, 2.25), bedSheetMat);
  mattress.position.set(w / 2 - 1.9, floorY + 0.48, -d / 2 + 1.85);
  houseGroup.add(mattress);
  const pillow1 = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.18, 0.46), pillowMat);
  pillow1.position.set(w / 2 - 2.38, floorY + 0.72, -d / 2 + 1.08);
  houseGroup.add(pillow1);
  const pillow2 = pillow1.clone();
  pillow2.position.x = w / 2 - 1.42;
  houseGroup.add(pillow2);

  // Dining table in front-right area
  const dTable = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.78, 1.1), woodMat);
  dTable.position.set(2.2, floorY + 0.39, 1.5);
  houseGroup.add(dTable);

  // Indoor Mini Christmas Tree + gifts!
  for (let i = 0; i < 4; i++) {
    const tier = new THREE.Mesh(new THREE.ConeGeometry(0.95 - i * 0.19, 1.0, 9), pineMat);
    tier.position.set(-w / 2 + 1.6, floorY + 0.72 + i * 0.52, -d / 2 + 1.6);
    houseGroup.add(tier);
  }
  const star = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.18),
    new THREE.MeshBasicMaterial({ color: '#ffd95e' })
  );
  star.position.set(-w / 2 + 1.6, floorY + 2.86, -d / 2 + 1.6);
  houseGroup.add(star);
  const g1 = new THREE.Mesh(
    new THREE.BoxGeometry(0.45, 0.36, 0.45),
    new THREE.MeshStandardMaterial({ map: ProceduralTextures.giftWrap('#b81d2a', '#ffd25a', 'ig1') })
  );
  g1.position.set(-w / 2 + 2.1, floorY + 0.18, -d / 2 + 1.9);
  houseGroup.add(g1);
}
