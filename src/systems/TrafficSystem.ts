import * as THREE from 'three';
import { WORLD_CONFIG } from '../types';
import { TrafficLightVisual } from '../world/TerrainAndRoads';

type VehicleKind = 'sedan' | 'suv' | 'hatchback' | 'van';

interface TrafficCar {
  mesh: THREE.Group;
  wheels: THREE.Object3D[];
  brakeMats: THREE.MeshStandardMaterial[];
  headMats: THREE.MeshStandardMaterial[];
  x: number;
  z: number;
  dir: 0 | 1 | 2 | 3; // 0=+Z, 1=+X, 2=-Z, 3=-X
  speed: number;
  maxSpeed: number;
  length: number;
  turningCooldown: number;
  active: boolean;
}

const CAR_COLORS = ['#9b2323', '#1e466e', '#264d36', '#c8c8cc', '#272a30', '#b57b28', '#522f4b', '#d9d0c1'];
const DIR_VEC: Array<[number, number, number]> = [
  [0, 1, 0],          // +Z (yaw 0)
  [1, 0, Math.PI / 2],// +X
  [0, -1, Math.PI],   // -Z
  [-1, 0, -Math.PI / 2], // -X
];

function buildTrafficVehicle(kind: VehicleKind, color: string): {
  mesh: THREE.Group;
  wheels: THREE.Object3D[];
  brakeMats: THREE.MeshStandardMaterial[];
  headMats: THREE.MeshStandardMaterial[];
  length: number;
} {
  const g = new THREE.Group();
  const bodyMat = new THREE.MeshPhysicalMaterial({
    color,
    metalness: 0.58,
    roughness: 0.28,
    clearcoat: 0.78,
  });
  const glassMat = new THREE.MeshStandardMaterial({ color: '#1b2833', roughness: 0.14, metalness: 0.4 });
  const snowMat = new THREE.MeshStandardMaterial({ color: '#eef4fb', roughness: 0.9 });
  const tireMat = new THREE.MeshStandardMaterial({ color: '#17191c', roughness: 0.9 });
  const headMat = new THREE.MeshStandardMaterial({ color: '#fff2cc', emissive: '#ffdf9e', emissiveIntensity: 2.2 });
  const brakeMat = new THREE.MeshStandardMaterial({ color: '#ff2b2b', emissive: '#cc1414', emissiveIntensity: 0.75 });

  let len = 4.2;
  let w = 1.82;
  let hLow = 0.62;
  let hCab = 0.58;
  let cabLen = 2.1;
  let cabZ = -0.15;

  if (kind === 'suv') {
    len = 4.5;
    w = 1.94;
    hLow = 0.72;
    hCab = 0.7;
    cabLen = 2.65;
    cabZ = -0.25;
  } else if (kind === 'hatchback') {
    len = 3.7;
    w = 1.76;
    cabLen = 2.05;
    cabZ = -0.35;
  } else if (kind === 'van') {
    len = 4.95;
    w = 2.0;
    hLow = 0.78;
    hCab = 1.05;
    cabLen = 3.6;
    cabZ = -0.35;
  }

  const lower = new THREE.Mesh(new THREE.BoxGeometry(w, hLow, len), bodyMat);
  lower.position.y = 0.36 + hLow / 2;
  lower.castShadow = true;
  g.add(lower);

  const cabin = new THREE.Mesh(new THREE.BoxGeometry(w - 0.14, hCab, cabLen), bodyMat);
  cabin.position.set(0, 0.36 + hLow + hCab / 2 - 0.04, cabZ);
  cabin.castShadow = true;
  g.add(cabin);

  const win = new THREE.Mesh(new THREE.BoxGeometry(w - 0.08, hCab * 0.65, cabLen - 0.25), glassMat);
  win.position.set(0, 0.36 + hLow + hCab * 0.52, cabZ + (kind === 'van' ? 0.65 : 0));
  if (kind === 'van') win.scale.z = 0.55;
  g.add(win);

  // Light snow dusting on roof
  const snow = new THREE.Mesh(new THREE.BoxGeometry(w - 0.24, 0.06, cabLen - 0.28), snowMat);
  snow.position.set(0, 0.36 + hLow + hCab, cabZ);
  g.add(snow);

  // Headlights & brake lights
  for (const sx of [-w * 0.34, w * 0.34]) {
    const hl = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.14, 0.06), headMat);
    hl.position.set(sx, 0.72, len / 2 + 0.01);
    g.add(hl);
    const bl = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.14, 0.06), brakeMat);
    bl.position.set(sx, 0.76, -len / 2 - 0.01);
    g.add(bl);
  }

  const wheels: THREE.Object3D[] = [];
  for (const [wx, wz] of [
    [w * 0.48, len * 0.3],
    [-w * 0.48, len * 0.3],
    [w * 0.48, -len * 0.3],
    [-w * 0.48, -len * 0.3],
  ]) {
    const wm = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.36, 0.24, 10), tireMat);
    wm.rotation.z = Math.PI / 2;
    wm.position.set(wx, 0.36, wz);
    g.add(wm);
    wheels.push(wm);
  }

  return { mesh: g, wheels, brakeMats: [brakeMat], headMats: [headMat], length: len };
}

export class TrafficSystem {
  private cars: TrafficCar[] = [];
  private activeCount = 14;
  private signalTimer = 0;
  private signalPhase: 'ns_green' | 'ns_yellow' | 'ew_green' | 'ew_yellow' = 'ns_green';

  constructor(private scene: THREE.Scene, private trafficLights: TrafficLightVisual[]) {
    const kinds: VehicleKind[] = ['sedan', 'suv', 'hatchback', 'van'];
    const roads = WORLD_CONFIG.roadCoords;

    // Spawn 16 cars cleanly in exact right-hand lanes across all 4x4 grid avenues
    const total = 16;
    for (let i = 0; i < total; i++) {
      const kind = kinds[i % kinds.length];
      const color = CAR_COLORS[i % CAR_COLORS.length];
      const built = buildTrafficVehicle(kind, color);
      const dir = (i % 4) as 0 | 1 | 2 | 3;
      const roadIdx = Math.floor(i / 4) % roads.length;
      const axis = roads[roadIdx];
      const laneOff = WORLD_CONFIG.laneOffset;
      const progress = -68 + ((i * 29) % 128);

      let x = 0;
      let z = 0;
      if (dir === 0) { x = axis - laneOff; z = progress; } // +Z right lane
      else if (dir === 2) { x = axis + laneOff; z = progress; } // -Z right lane
      else if (dir === 1) { x = progress; z = axis + laneOff; } // +X right lane
      else { x = progress; z = axis - laneOff; } // -X right lane

      built.mesh.position.set(x, WORLD_CONFIG.roadY, z);
      built.mesh.rotation.y = DIR_VEC[dir][2];
      scene.add(built.mesh);

      this.cars.push({
        mesh: built.mesh,
        wheels: built.wheels,
        brakeMats: built.brakeMats,
        headMats: built.headMats,
        x,
        z,
        dir,
        speed: 6.5,
        maxSpeed: kind === 'van' ? 7.2 : 8.5 + (i % 3) * 0.8,
        length: built.length,
        turningCooldown: 0,
        active: true,
      });
    }
  }

  public setActiveCount(count: number): void {
    this.activeCount = Math.min(this.cars.length, Math.max(4, count));
    for (let i = 0; i < this.cars.length; i++) {
      this.cars[i].active = i < this.activeCount;
      this.cars[i].mesh.visible = i < this.activeCount;
    }
  }

  private updateTrafficSignals(dt: number): void {
    this.signalTimer += dt;
    if (this.signalPhase === 'ns_green' && this.signalTimer > 10) {
      this.signalPhase = 'ns_yellow';
      this.signalTimer = 0;
    } else if (this.signalPhase === 'ns_yellow' && this.signalTimer > 2.5) {
      this.signalPhase = 'ew_green';
      this.signalTimer = 0;
    } else if (this.signalPhase === 'ew_green' && this.signalTimer > 10) {
      this.signalPhase = 'ew_yellow';
      this.signalTimer = 0;
    } else if (this.signalPhase === 'ew_yellow' && this.signalTimer > 2.5) {
      this.signalPhase = 'ns_green';
      this.signalTimer = 0;
    }

    const nsG = this.signalPhase === 'ns_green';
    const nsY = this.signalPhase === 'ns_yellow';
    const nsR = !nsG && !nsY;
    const ewG = this.signalPhase === 'ew_green';
    const ewY = this.signalPhase === 'ew_yellow';
    const ewR = !ewG && !ewY;

    for (const tl of this.trafficLights) {
      tl.nsGreen.color.set(nsG ? '#29f06a' : '#0b2e16');
      tl.nsYellow.color.set(nsY ? '#ffcf33' : '#332b00');
      tl.nsRed.color.set(nsR ? '#ff2b2b' : '#2b0d0d');

      tl.ewGreen.color.set(ewG ? '#29f06a' : '#0b2e16');
      tl.ewYellow.color.set(ewY ? '#ffcf33' : '#332b00');
      tl.ewRed.color.set(ewR ? '#ff2b2b' : '#2b0d0d');
    }
  }

  public update(dt: number, playerPos: THREE.Vector3, suvPos: THREE.Vector3, nightFactor: number): void {
    this.updateTrafficSignals(dt);
    const roads = WORLD_CONFIG.roadCoords;
    const laneOff = WORLD_CONFIG.laneOffset;

    for (let i = 0; i < this.cars.length; i++) {
      const car = this.cars[i];
      if (!car.active) continue;
      car.turningCooldown = Math.max(0, car.turningCooldown - dt);

      const [vx, vz, yaw] = DIR_VEC[car.dir];
      let shouldStop = false;

      // 1. Check Red/Yellow Light ahead at inner square intersections
      const isNS = car.dir === 0 || car.dir === 2;
      const mustStopSignal = isNS ? this.signalPhase !== 'ns_green' : this.signalPhase !== 'ew_green';
      if (mustStopSignal) {
        for (const tl of this.trafficLights) {
          const dx = tl.x - car.x;
          const dz = tl.z - car.z;
          const fwd = dx * vx + dz * vz;
          const lat = Math.abs(dx * -vz + dz * vx);
          if (lat < 4.0 && fwd > 5.8 && fwd < 12.0) {
            shouldStop = true;
            break;
          }
        }
      }

      // 2. Safe following distance behind other AI vehicles
      for (let j = 0; j < this.cars.length; j++) {
        if (i === j || !this.cars[j].active) continue;
        const other = this.cars[j];
        const dx = other.x - car.x;
        const dz = other.z - car.z;
        const fwd = dx * vx + dz * vz;
        const lat = Math.abs(dx * -vz + dz * vx);
        if (lat < 2.2 && fwd > 0 && fwd < 8.8) {
          shouldStop = true;
          break;
        }
      }

      // 3. Yield safely to player & player's SUV!
      for (const obs of [playerPos, suvPos]) {
        const dx = obs.x - car.x;
        const dz = obs.z - car.z;
        const fwd = dx * vx + dz * vz;
        const lat = Math.abs(dx * -vz + dz * vx);
        if (lat < 2.6 && fwd > 0 && fwd < 9.5) {
          shouldStop = true;
          break;
        }
      }

      const targetSpeed = shouldStop ? 0 : car.maxSpeed;
      car.speed += (targetSpeed - car.speed) * Math.min(1, dt * (shouldStop ? 6.5 : 2.2));
      car.x += vx * car.speed * dt;
      car.z += vz * car.speed * dt;

      // 4. Clean corner turning at outer bounds OR random legal turns at grid intersections
      const nearBoundary = Math.abs(car.x) > 81.5 || Math.abs(car.z) > 81.5;
      if (car.turningCooldown <= 0) {
        let nearX = -999;
        let nearZ = -999;
        for (const r of roads) {
          if (Math.abs(car.x - r) < 3.1) nearX = r;
          if (Math.abs(car.z - r) < 3.1) nearZ = r;
        }
        if (nearX !== -999 && nearZ !== -999) {
          // Turn cleanly if heading off map edge, or 35% chance to turn around town
          const goingOut =
            (car.dir === 0 && nearZ >= 80) ||
            (car.dir === 2 && nearZ <= -80) ||
            (car.dir === 1 && nearX >= 80) ||
            (car.dir === 3 && nearX <= -80);

          if (goingOut || nearBoundary || Math.random() < 0.35) {
            const candidates: Array<0 | 1 | 2 | 3> = [];
            if (nearZ < 80) candidates.push(0);
            if (nearX < 80) candidates.push(1);
            if (nearZ > -80) candidates.push(2);
            if (nearX > -80) candidates.push(3);
            const opposite = ((car.dir + 2) % 4) as 0 | 1 | 2 | 3;
            const filtered = candidates.filter((d) => d !== opposite);
            const chosen = filtered[Math.floor(Math.random() * filtered.length)] ?? candidates[0];
            car.dir = chosen;
            // Snap cleanly onto target right-hand lane
            if (chosen === 0) car.x = nearX - laneOff;
            else if (chosen === 2) car.x = nearX + laneOff;
            else if (chosen === 1) car.z = nearZ + laneOff;
            else car.z = nearZ - laneOff;
            car.turningCooldown = 2.8;
          }
        }
      }

      // Smooth clamp safeguard so traffic never leaves the road network
      car.x = THREE.MathUtils.clamp(car.x, -83.5, 83.5);
      car.z = THREE.MathUtils.clamp(car.z, -83.5, 83.5);

      car.mesh.position.set(car.x, WORLD_CONFIG.roadY, car.z);
      car.mesh.rotation.y = yaw;
      for (const wm of car.wheels) wm.rotation.x += (car.speed * dt) / 0.36;
      for (const bm of car.brakeMats) bm.emissiveIntensity = shouldStop || car.speed < 0.8 ? 3.5 : 0.7;
      for (const hm of car.headMats) hm.emissiveIntensity = 1.2 + nightFactor * 2.6;
    }
  }
}
