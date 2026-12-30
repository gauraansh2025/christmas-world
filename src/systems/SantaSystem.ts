import * as THREE from 'three';
import { GiftItem } from '../types';
import { HumanoidParts, animateHumanoid, buildHumanoidRig } from '../entities/HumanoidRig';
import { CollisionWorld, getSurfaceHeight } from '../engine/WorldMath';
import { NPCSystem } from './NPCSystem';
import { ProceduralTextures } from '../engine/ProceduralTextures';

type SantaState = 'roaming' | 'giving_npc' | 'approaching_player' | 'greeting_player' | 'giving_player' | 'cooldown';

const GIFT_POOL: Array<Omit<GiftItem, 'id' | 'receivedAt'>> = [
  {
    name: 'Golden Star Snowglobe',
    description: 'A glowing musical snowglobe crafted in the North Pole workshop.',
    from: 'Santa Claus',
    rarity: 'Legendary',
    icon: 'star',
  },
  {
    name: 'Crimson Velvet Gift Box',
    description: 'Wrapped with gold ribbon and filled with warm Christmas wishes and treats.',
    from: 'Santa Claus',
    rarity: 'Golden',
    icon: 'gift',
  },
  {
    name: 'Silver Sleigh Bell',
    description: 'Rings softly with the magic of Christmas Eve.',
    from: 'Santa Claus',
    rarity: 'Festive',
    icon: 'bell',
  },
];

const SANTA_ROUTE: Array<{ x: number; z: number }> = [
  { x: 0, z: 12 },
  { x: 10, z: 6 },
  { x: 12, z: -8 },
  { x: 0, z: -13 },
  { x: -12, z: -8 },
  { x: -12, z: 8 },
  { x: -24, z: 10 },
  { x: -24, z: -12 },
  { x: -53, z: -10 },
  { x: -54, z: 8 },
  { x: -24, z: 16 },
  { x: 24, z: 16 },
  { x: 24, z: -10 },
];

export class SantaSystem {
  public parts: HumanoidParts;
  public pos = new THREE.Vector3(-8, 0, 11);
  public yaw = 0;
  public state: SantaState = 'roaming';
  public speech: string | null = null;

  private routeIdx = 0;
  private heldGift: THREE.Mesh;
  private stateTimer = 0;
  private playerGiftGiven = false;
  private playerGiftCooldown = 0;
  private npcGiftCooldown = 5;
  private elapsed = 0;
  private auraLight: THREE.PointLight;
  private giftIdx = 0;

  constructor(
    private scene: THREE.Scene,
    private colliders: CollisionWorld,
    private npcSystem: NPCSystem,
    private onGivePlayerGift: (gift: GiftItem) => void,
    private onBellSound: () => void
  ) {
    this.parts = buildHumanoidRig({
      coatColor: '#b81a24',
      pantsColor: '#a61720',
      bootColor: '#1b1a1c',
      skinColor: '#eabca2',
      isSanta: true,
      scale: 1.12,
    });

    // Wrapped gift Santa pulls out of his sack when gifting
    this.heldGift = new THREE.Mesh(
      new THREE.BoxGeometry(0.42, 0.36, 0.42),
      new THREE.MeshStandardMaterial({
        map: ProceduralTextures.giftWrap('#d4242b', '#ffd254', 'santa_gift'),
        emissive: '#42200a',
        emissiveIntensity: 0.45,
        roughness: 0.4,
      })
    );
    this.heldGift.position.set(0, -0.05, 0.16);
    this.heldGift.visible = false;
    this.parts.handMountR.add(this.heldGift);

    // Warm festive golden aura so players can always spot Santa strolling at night
    this.auraLight = new THREE.PointLight('#ffd27d', 7, 12, 1.5);
    this.auraLight.position.set(0, 1.9, 0);
    this.parts.root.add(this.auraLight);

    this.pos.y = getSurfaceHeight(this.pos.x, this.pos.z);
    this.parts.root.position.copy(this.pos);
    scene.add(this.parts.root);
  }

  public getStateLabel(): string {
    if (this.state === 'approaching_player') return 'Walking to you';
    if (this.state === 'greeting_player') return 'Waving at you';
    if (this.state === 'giving_player') return 'Giving gift!';
    if (this.state === 'giving_npc') return 'Gifting townsfolk';
    return 'Spreading cheer';
  }

  public resetForNextGift(): void {
    this.playerGiftCooldown = 45; // Can receive another surprise gift after 45s!
  }

  public update(dt: number, playerPos: THREE.Vector3, inVehicle: boolean, isBusy: boolean): { npcSpeech: string | null } {
    this.elapsed += dt;
    this.playerGiftCooldown = Math.max(0, this.playerGiftCooldown - dt);
    this.npcGiftCooldown = Math.max(0, this.npcGiftCooldown - dt);
    let npcSpeech: string | null = null;

    const distToPlayer = Math.hypot(playerPos.x - this.pos.x, playerPos.z - this.pos.z);

    // Trigger natural walk toward player (never teleports!) when close enough on foot
    if (
      this.state === 'roaming' &&
      !inVehicle &&
      !isBusy &&
      (!this.playerGiftGiven || this.playerGiftCooldown <= 0) &&
      distToPlayer < 13.5 &&
      distToPlayer > 2.2
    ) {
      this.state = 'approaching_player';
      this.speech = 'Ho Ho Ho! There you are!';
      this.onBellSound();
    }

    const moveToward = (tx: number, tz: number, speed: number): number => {
      const dx = tx - this.pos.x;
      const dz = tz - this.pos.z;
      const d = Math.hypot(dx, dz);
      if (d > 0.08) {
        const nx = dx / d;
        const nz = dz / d;
        const res = this.colliders.resolveCircle(
          this.pos.x + nx * speed * dt,
          this.pos.z + nz * speed * dt,
          0.42,
          this.pos.y,
          1.9
        );
        this.pos.x = res.x;
        this.pos.z = res.z;
        const targetYaw = Math.atan2(nx, nz);
        let diff = targetYaw - this.yaw;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        this.yaw += diff * Math.min(1, dt * 8);
      }
      return d;
    };

    if (this.state === 'approaching_player') {
      this.heldGift.visible = false;
      const d = moveToward(playerPos.x, playerPos.z, 2.35);
      animateHumanoid(this.parts, this.elapsed, 0.72, 'walk');
      if (inVehicle || distToPlayer > 22) {
        this.state = 'roaming';
        this.speech = null;
      } else if (d <= 2.4) {
        this.state = 'greeting_player';
        this.stateTimer = 1.6;
        this.speech = 'Ho Ho Ho! Merry Christmas! This special gift is for you. Have a wonderful Christmas!';
        this.onBellSound();
      }
    } else if (this.state === 'greeting_player') {
      this.stateTimer -= dt;
      this.yaw = Math.atan2(playerPos.x - this.pos.x, playerPos.z - this.pos.z);
      animateHumanoid(this.parts, this.elapsed, 0, 'wave');
      if (this.stateTimer <= 0) {
        this.state = 'giving_player';
        this.stateTimer = 2.6;
        this.heldGift.visible = true;
        const template = GIFT_POOL[this.giftIdx % GIFT_POOL.length];
        this.giftIdx++;
        const gift: GiftItem = {
          ...template,
          id: `gift_${Date.now()}`,
          receivedAt: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        };
        this.playerGiftGiven = true;
        this.onGivePlayerGift(gift);
      }
    } else if (this.state === 'giving_player') {
      this.stateTimer -= dt;
      this.yaw = Math.atan2(playerPos.x - this.pos.x, playerPos.z - this.pos.z);
      animateHumanoid(this.parts, this.elapsed, 0, 'give');
      if (this.stateTimer <= 0) {
        this.heldGift.visible = false;
        this.state = 'cooldown';
        this.stateTimer = 5.5;
        this.playerGiftCooldown = 50;
      }
    } else if (this.state === 'cooldown') {
      this.stateTimer -= dt;
      animateHumanoid(this.parts, this.elapsed, 0, 'wave');
      if (this.stateTimer <= 0) {
        this.speech = null;
        this.state = 'roaming';
      }
    } else if (this.state === 'giving_npc') {
      this.stateTimer -= dt;
      this.heldGift.visible = true;
      animateHumanoid(this.parts, this.elapsed, 0, 'give');
      npcSpeech = 'Merry Christmas, Santa!';
      if (this.stateTimer <= 0) {
        this.heldGift.visible = false;
        this.speech = null;
        this.state = 'roaming';
        this.npcGiftCooldown = 14;
      }
    } else {
      // Roaming along Town Square & Market sidewalks
      this.heldGift.visible = false;
      const wp = SANTA_ROUTE[this.routeIdx];
      const d = moveToward(wp.x, wp.z, 1.85);
      animateHumanoid(this.parts, this.elapsed, 0.56, 'walk');
      if (d < 1.1) {
        this.routeIdx = (this.routeIdx + 1) % SANTA_ROUTE.length;
      }

      // Approach nearby NPCs and hand them presents too!
      if (this.npcGiftCooldown <= 0) {
        for (const npc of this.npcSystem.npcs) {
          if (!npc.parts.root.visible) continue;
          const nd = Math.hypot(npc.x - this.pos.x, npc.z - this.pos.z);
          if (nd < 3.1) {
            this.yaw = Math.atan2(npc.x - this.pos.x, npc.z - this.pos.z);
            this.npcSystem.cheerNPC(npc, 3.6);
            this.state = 'giving_npc';
            this.stateTimer = 3.2;
            this.speech = 'Ho Ho Ho! Merry Christmas!';
            if (distToPlayer < 18) this.onBellSound();
            break;
          }
        }
      }
    }

    this.pos.y = getSurfaceHeight(this.pos.x, this.pos.z);
    this.parts.root.position.copy(this.pos);
    this.parts.root.rotation.y = this.yaw;
    this.auraLight.intensity = 5.5 + Math.sin(this.elapsed * 3) * 1.2;

    return { npcSpeech };
  }
}
