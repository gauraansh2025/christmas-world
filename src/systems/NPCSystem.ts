import * as THREE from 'three';
import { HumanoidParts, animateHumanoid, buildHumanoidRig } from '../entities/HumanoidRig';
import { CollisionWorld, getSurfaceHeight } from '../engine/WorldMath';

export interface NPCEntity {
  id: number;
  parts: HumanoidParts;
  x: number;
  z: number;
  yaw: number;
  speed: number;
  isChild: boolean;
  role: 'walker' | 'group';
  waypoints: Array<{ x: number; z: number }>;
  wpIndex: number;
  pauseTimer: number;
  happyTimer: number;
  phase: number;
}

const COAT_COLORS = ['#7c2429', '#1e425e', '#264d36', '#5e432d', '#49354f', '#9c5c26', '#2e333c', '#822843'];
const PANTS_COLORS = ['#222831', '#352f2c', '#1e2c3a', '#3d3935'];
const SCARF_COLORS = ['#c42828', '#d9a441', '#2f7a4f', '#f0e8da', '#3c6ea8'];
const SKIN_COLORS = ['#e0b496', '#c68f68', '#a06c4b', '#ecc7ae', '#8d5b3d'];
const HAIR_COLORS = ['#1d1815', '#3d281b', '#6d4c32', '#262423', '#8c693e'];

// Sidewalk loops hugging the central town blocks cleanly (offset ~6.5m from road axes -32, 32)
const SIDEWALK_LOOPS: Array<Array<{ x: number; z: number }>> = [
  // Central Town Square perimeter walk
  [
    { x: -24, z: -24 }, { x: 24, z: -24 }, { x: 24, z: 24 }, { x: -24, z: 24 },
  ],
  // Inner square stroll near Giant Tree
  [
    { x: -13, z: -13 }, { x: 13, z: -13 }, { x: 13, z: 13 }, { x: -13, z: 13 },
  ],
  // Christmas Market browsing lane
  [
    { x: -56, z: -19 }, { x: -53, z: -10 }, { x: -59, z: 2 }, { x: -56, z: 18 }, { x: -52, z: 18 }, { x: -55, z: -18 },
  ],
  // North Residential sidewalk walk
  [
    { x: -25.5, z: -38.5 }, { x: 25.5, z: -38.5 }, { x: 25.5, z: -43 }, { x: -25.5, z: -43 },
  ],
  // East Blvd sidewalk past Chaiwala
  [
    { x: 38.5, z: -25 }, { x: 38.5, z: 25 }, { x: 42.5, z: 25 }, { x: 42.5, z: -25 },
  ],
  // South Garden sidewalk walk
  [
    { x: -24, z: 38.5 }, { x: 24, z: 38.5 }, { x: 24, z: 42 }, { x: -24, z: 42 },
  ],
];

export class NPCSystem {
  public npcs: NPCEntity[] = [];
  private maxNPCs = 36;
  private activeCount = 30;
  private elapsed = 0;

  constructor(private scene: THREE.Scene, private colliders: CollisionWorld) {
    for (let i = 0; i < this.maxNPCs; i++) {
      const isChild = i % 6 === 3;
      const isGroup = i < 8;
      const parts = buildHumanoidRig({
        coatColor: COAT_COLORS[i % COAT_COLORS.length],
        pantsColor: PANTS_COLORS[i % PANTS_COLORS.length],
        scarfColor: SCARF_COLORS[(i * 2) % SCARF_COLORS.length],
        skinColor: SKIN_COLORS[i % SKIN_COLORS.length],
        hairColor: HAIR_COLORS[(i * 3) % HAIR_COLORS.length],
        hatColor: i % 2 === 0 ? SCARF_COLORS[(i + 1) % SCARF_COLORS.length] : undefined,
        isChild,
      });

      let x = 0;
      let z = 0;
      let waypoints: Array<{ x: number; z: number }> = [];
      if (isGroup) {
        // Two lively talking groups (Town Square & Christmas Market)
        const gIdx = i < 4 ? 0 : 1;
        const cx = gIdx === 0 ? -9 : -56;
        const cz = gIdx === 0 ? -9 : -2;
        const ang = ((i % 4) / 4) * Math.PI * 2;
        x = cx + Math.cos(ang) * 1.45;
        z = cz + Math.sin(ang) * 1.45;
        waypoints = [{ x, z }];
        parts.root.rotation.y = Math.atan2(cx - x, cz - z);
      } else {
        const loop = SIDEWALK_LOOPS[i % SIDEWALK_LOOPS.length];
        waypoints = i % 2 === 0 ? [...loop] : [...loop].reverse();
        const startIdx = i % waypoints.length;
        const p0 = waypoints[startIdx];
        const p1 = waypoints[(startIdx + 1) % waypoints.length];
        const t = ((i * 0.37) % 0.85);
        x = p0.x + (p1.x - p0.x) * t;
        z = p0.z + (p1.z - p0.z) * t;
      }

      const y = getSurfaceHeight(x, z);
      parts.root.position.set(x, y, z);
      scene.add(parts.root);

      this.npcs.push({
        id: i,
        parts,
        x,
        z,
        yaw: parts.root.rotation.y,
        speed: isChild ? 1.55 : 1.15 + (i % 5) * 0.14,
        isChild,
        role: isGroup ? 'group' : 'walker',
        waypoints,
        wpIndex: (i + 1) % waypoints.length,
        pauseTimer: 0,
        happyTimer: 0,
        phase: i * 1.7,
      });
    }
  }

  public setActiveCount(count: number): void {
    this.activeCount = Math.min(this.maxNPCs, Math.max(8, count));
    for (let i = 0; i < this.npcs.length; i++) {
      this.npcs[i].parts.root.visible = i < this.activeCount;
    }
  }

  public cheerNPC(npc: NPCEntity, duration = 3.2): void {
    npc.happyTimer = duration;
    npc.pauseTimer = duration;
  }

  public update(dt: number, playerPos: THREE.Vector3): void {
    this.elapsed += dt;
    for (let i = 0; i < this.activeCount; i++) {
      const npc = this.npcs[i];
      if (npc.happyTimer > 0) {
        npc.happyTimer -= dt;
        animateHumanoid(npc.parts, this.elapsed + npc.phase, 0, 'wave');
        continue;
      }

      if (npc.role === 'group') {
        const distPlayer = Math.hypot(playerPos.x - npc.x, playerPos.z - npc.z);
        if (distPlayer < 4.5) {
          const targetYaw = Math.atan2(playerPos.x - npc.x, playerPos.z - npc.z);
          npc.yaw += (targetYaw - npc.yaw) * Math.min(1, dt * 3);
          npc.parts.root.rotation.y = npc.yaw;
          animateHumanoid(npc.parts, this.elapsed + npc.phase, 0, 'wave');
        } else {
          animateHumanoid(npc.parts, this.elapsed + npc.phase, 0, 'idle');
        }
        continue;
      }

      if (npc.pauseTimer > 0) {
        npc.pauseTimer -= dt;
        animateHumanoid(npc.parts, this.elapsed + npc.phase, 0, 'idle');
        continue;
      }

      const wp = npc.waypoints[npc.wpIndex];
      const dx = wp.x - npc.x;
      const dz = wp.z - npc.z;
      const dist = Math.hypot(dx, dz);

      if (dist < 0.85) {
        npc.wpIndex = (npc.wpIndex + 1) % npc.waypoints.length;
        if (Math.random() < 0.25) npc.pauseTimer = 1.2 + Math.random() * 1.8;
      } else {
        // Gentle yield if very close to player
        const pDist = Math.hypot(playerPos.x - npc.x, playerPos.z - npc.z);
        const speedNow = pDist < 1.8 ? 0.15 : npc.speed;

        const nx = dx / dist;
        const nz = dz / dist;
        const stepX = npc.x + nx * speedNow * dt;
        const stepZ = npc.z + nz * speedNow * dt;
        const res = this.colliders.resolveCircle(stepX, stepZ, 0.34, 0.1, 1.7);
        npc.x = res.x;
        npc.z = res.z;

        const targetYaw = Math.atan2(nx, nz);
        let diff = targetYaw - npc.yaw;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        npc.yaw += diff * Math.min(1, dt * 7);

        npc.parts.root.position.set(npc.x, getSurfaceHeight(npc.x, npc.z), npc.z);
        npc.parts.root.rotation.y = npc.yaw;
        animateHumanoid(npc.parts, this.elapsed + npc.phase, speedNow / 2.2, speedNow > 0.3 ? 'walk' : 'idle');
      }
    }
  }
}
