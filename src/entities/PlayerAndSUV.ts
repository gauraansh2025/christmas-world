import * as THREE from 'three';
import { WORLD_CONFIG } from '../types';
import { CollisionWorld, getSurfaceHeight } from '../engine/WorldMath';
import { LoadedCharacterAsset, LoadedSUVAsset, ModelImporter } from './ModelImporter';
import { HumanoidParts, animateHumanoid, buildHumanoidRig } from './HumanoidRig';
import { SnowTracksSystem } from '../systems/SnowTracksSystem';

function buildPlaceholderSUVMesh(): THREE.Group {
  const g = new THREE.Group();
  const paintMat = new THREE.MeshPhysicalMaterial({
    color: '#203242',
    metalness: 0.72,
    roughness: 0.24,
    clearcoat: 0.9,
    clearcoatRoughness: 0.12,
  });
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: '#1b2b38',
    metalness: 0.2,
    roughness: 0.08,
    transparent: true,
    opacity: 0.82,
  });
  const trimMat = new THREE.MeshStandardMaterial({ color: '#1b1d20', roughness: 0.65 });
  const tireMat = new THREE.MeshStandardMaterial({ color: '#16181a', roughness: 0.92 });
  const rimMat = new THREE.MeshStandardMaterial({ color: '#b7c2cc', metalness: 0.85, roughness: 0.2 });
  const snowCapMat = new THREE.MeshStandardMaterial({ color: '#eef4fb', roughness: 0.9 });

  // Chassis
  const lower = new THREE.Mesh(new THREE.BoxGeometry(2.02, 0.72, 4.55), paintMat);
  lower.position.y = 0.78;
  lower.castShadow = true;
  lower.receiveShadow = true;
  g.add(lower);

  // Cabin
  const cabin = new THREE.Mesh(new THREE.BoxGeometry(1.86, 0.74, 2.75), paintMat);
  cabin.position.set(0, 1.48, -0.32);
  cabin.castShadow = true;
  g.add(cabin);

  // Tinted windows band
  const winBand = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.5, 2.48), glassMat);
  winBand.position.set(0, 1.48, -0.3);
  g.add(winBand);

  // Light frost/snow dusting on SUV roof
  const snowRoof = new THREE.Mesh(new THREE.BoxGeometry(1.66, 0.07, 2.3), snowCapMat);
  snowRoof.position.set(0, 1.88, -0.34);
  g.add(snowRoof);

  // Bumpers & chrome grille
  const frontB = new THREE.Mesh(new THREE.BoxGeometry(2.04, 0.28, 0.22), trimMat);
  frontB.position.set(0, 0.52, 2.25);
  g.add(frontB);
  const rearB = frontB.clone();
  rearB.position.z = -2.25;
  g.add(rearB);
  const grille = new THREE.Mesh(new THREE.BoxGeometry(1.02, 0.34, 0.08), rimMat);
  grille.position.set(0, 0.88, 2.29);
  g.add(grille);

  // Roof rails
  for (const rx of [-0.74, 0.74]) {
    const rail = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.08, 2.2), rimMat);
    rail.position.set(rx, 1.92, -0.32);
    g.add(rail);
  }

  // 4 named wheel groups so ModelImporter detects & spins/steers them automatically
  const wheelPos = [
    { name: 'wheel_fl', x: 0.96, z: 1.42 },
    { name: 'wheel_fr', x: -0.96, z: 1.42 },
    { name: 'wheel_rl', x: 0.96, z: -1.42 },
    { name: 'wheel_rr', x: -0.96, z: -1.42 },
  ];
  for (const wp of wheelPos) {
    const wg = new THREE.Group();
    wg.name = wp.name;
    wg.position.set(wp.x, 0.42, wp.z);
    const tire = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.3, 16), tireMat);
    tire.rotation.z = Math.PI / 2;
    tire.castShadow = true;
    wg.add(tire);
    const rim = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.32, 10), rimMat);
    rim.rotation.z = Math.PI / 2;
    wg.add(rim);
    g.add(wg);
  }

  return g;
}

export class PlayerAndSUV {
  public playerPos = new THREE.Vector3(WORLD_CONFIG.playerSpawn.x, 0, WORLD_CONFIG.playerSpawn.z);
  public playerVelY = 0;
  public playerYaw = WORLD_CONFIG.playerSpawn.yaw;
  public playerSpeed = 0;
  public grounded = true;
  public playerAnimMode: 'idle' | 'walk' | 'wave' | 'give' = 'idle';

  public playerContainer = new THREE.Group();
  private playerAsset!: LoadedCharacterAsset;
  private placeholderRig: HumanoidParts | null = null;
  public playerModelStatus = 'Awaiting your player.glb (Dev Slot Active)';

  public suvPos = new THREE.Vector3(WORLD_CONFIG.suvSpawn.x, 0, WORLD_CONFIG.suvSpawn.z);
  public suvYaw = WORLD_CONFIG.suvSpawn.yaw;
  public suvSpeed = 0; // m/s signed
  public suvSteerAngle = 0;
  public suvContainer = new THREE.Group();
  private suvAsset!: LoadedSUVAsset;
  public suvModelStatus = 'Awaiting your suv.glb (Dev Slot Active)';

  public inVehicle = false;
  public headlightsOn = true;
  public brakeLightsOn = false;
  public reverseOn = false;

  // Suspension pitch/roll springs
  private pitchSpring = 0;
  private rollSpring = 0;
  private wheelSpin = 0;
  private animTime = 0;

  constructor(private scene: THREE.Scene, private colliders: CollisionWorld, private tracks: SnowTracksSystem) {
    this.playerPos.y = getSurfaceHeight(this.playerPos.x, this.playerPos.z);
    this.suvPos.y = getSurfaceHeight(this.suvPos.x, this.suvPos.z);

    // Mount clearly labeled temporary rig until user uploads their exact character model
    const rig = buildHumanoidRig({
      coatColor: '#1e3f5a',
      pantsColor: '#252a32',
      scarfColor: '#b8252a',
      hatColor: '#2d3748',
      hairColor: '#2c1e16',
    });
    this.placeholderRig = rig;
    this.playerAsset = {
      root: rig.root,
      mixer: null,
      clips: {},
      isCustomAsset: false,
      label: 'Dev Slot',
    };
    this.playerContainer.add(this.playerAsset.root);
    this.playerContainer.position.copy(this.playerPos);
    this.playerContainer.rotation.y = this.playerYaw;
    scene.add(this.playerContainer);

    // Mount SUV slot
    const suvMesh = buildPlaceholderSUVMesh();
    this.suvAsset = ModelImporter.wrapSUVAsset(suvMesh, 'Dev Slot', false);
    this.suvContainer.add(this.suvAsset.root);
    this.suvContainer.position.copy(this.suvPos);
    this.suvContainer.rotation.y = this.suvYaw;
    scene.add(this.suvContainer);

    // Attempt silent auto-load from public/models/player.* and public/models/suv.*
    void this.tryAutoLoadUserModels();
  }

  private async tryAutoLoadUserModels(): Promise<void> {
    const pLoaded = await ModelImporter.tryAutoLoad('player');
    if (pLoaded) {
      this.installPlayerAsset(ModelImporter.wrapCharacterAsset(pLoaded.object, pLoaded.animations, pLoaded.label, true));
    }
    const sLoaded = await ModelImporter.tryAutoLoad('suv');
    if (sLoaded) {
      this.installSUVAsset(ModelImporter.wrapSUVAsset(sLoaded.object, sLoaded.label, true));
    }
  }

  public async importPlayerFile(file: File): Promise<string> {
    const loaded = await ModelImporter.loadFromFile(file);
    this.installPlayerAsset(ModelImporter.wrapCharacterAsset(loaded.object, loaded.animations, loaded.label, true));
    return this.playerModelStatus;
  }

  public async importSUVFile(file: File): Promise<string> {
    const loaded = await ModelImporter.loadFromFile(file);
    this.installSUVAsset(ModelImporter.wrapSUVAsset(loaded.object, loaded.label, true));
    return this.suvModelStatus;
  }

  private installPlayerAsset(asset: LoadedCharacterAsset): void {
    this.playerContainer.remove(this.playerAsset.root);
    this.playerAsset = asset;
    this.placeholderRig = null;
    this.playerContainer.add(asset.root);
    this.playerModelStatus = `Exact Asset Loaded: ${asset.label}`;
  }

  private installSUVAsset(asset: LoadedSUVAsset): void {
    this.suvContainer.remove(this.suvAsset.root);
    this.suvAsset = asset;
    this.suvContainer.add(asset.root);
    this.suvModelStatus = `Exact Asset Loaded: ${asset.label}`;
  }

  public distanceToSUV(): number {
    return Math.hypot(this.playerPos.x - this.suvPos.x, this.playerPos.z - this.suvPos.z);
  }

  public toggleVehicle(): boolean {
    if (!this.inVehicle) {
      if (this.distanceToSUV() > 4.2) return false;
      this.inVehicle = true;
      this.playerContainer.visible = false;
      return true;
    } else {
      // Exit beside driver door safely
      const rightX = Math.cos(this.suvYaw);
      const rightZ = -Math.sin(this.suvYaw);
      const ex = this.suvPos.x + rightX * 1.95;
      const ez = this.suvPos.z + rightZ * 1.95;
      const resolved = this.colliders.resolveCircle(ex, ez, 0.42, this.suvPos.y, 1.75);
      this.playerPos.set(resolved.x, getSurfaceHeight(resolved.x, resolved.z), resolved.z);
      this.playerYaw = this.suvYaw;
      this.playerContainer.visible = true;
      this.inVehicle = false;
      this.brakeLightsOn = false;
      this.reverseOn = false;
      return true;
    }
  }

  public toggleHeadlights(): void {
    this.headlightsOn = !this.headlightsOn;
  }

  public getFocusPosition(): THREE.Vector3 {
    return this.inVehicle ? this.suvPos : this.playerPos;
  }

  public update(
    dt: number,
    input: { fwd: number; right: number; sprint: boolean; jump: boolean; brake: boolean },
    camYaw: number,
    nightFactor: number,
    freezeMovement: boolean
  ): { footstepped: boolean; collidedCar: boolean } {
    this.animTime += dt;
    let footstepped = false;
    let collidedCar = false;

    if (!this.inVehicle) {
      // --- THIRD-PERSON CHARACTER CONTROLLER ---
      const moveX = freezeMovement ? 0 : input.right;
      const moveZ = freezeMovement ? 0 : input.fwd;
      const hasInput = Math.abs(moveX) > 0.05 || Math.abs(moveZ) > 0.05;

      const targetSpeed = hasInput ? (input.sprint ? 6.6 : 3.2) : 0;
      this.playerSpeed += (targetSpeed - this.playerSpeed) * Math.min(1, dt * 10);

      if (hasInput) {
        // Move relative to camera yaw
        const forwardX = -Math.sin(camYaw);
        const forwardZ = -Math.cos(camYaw);
        const rightX = Math.cos(camYaw);
        const rightZ = -Math.sin(camYaw);
        const dirX = forwardX * moveZ + rightX * moveX;
        const dirZ = forwardZ * moveZ + rightZ * moveX;
        const len = Math.max(0.001, Math.hypot(dirX, dirZ));
        const nx = dirX / len;
        const nz = dirZ / len;

        const targetYaw = Math.atan2(nx, nz);
        let diff = targetYaw - this.playerYaw;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        this.playerYaw += diff * Math.min(1, dt * 12);

        const nextX = this.playerPos.x + nx * this.playerSpeed * dt;
        const nextZ = this.playerPos.z + nz * this.playerSpeed * dt;
        const res = this.colliders.resolveCircle(nextX, nextZ, 0.36, this.playerPos.y, 1.72);
        this.playerPos.x = res.x;
        this.playerPos.z = res.z;

        // Avoid walking straight through the SUV
        const dx = this.playerPos.x - this.suvPos.x;
        const dz = this.playerPos.z - this.suvPos.z;
        const sd = Math.hypot(dx, dz);
        if (sd < 1.95 && sd > 0.001) {
          this.playerPos.x = this.suvPos.x + (dx / sd) * 1.95;
          this.playerPos.z = this.suvPos.z + (dz / sd) * 1.95;
        }
      }

      // Jump & gravity
      const groundY = getSurfaceHeight(this.playerPos.x, this.playerPos.z);
      if (input.jump && this.grounded && !freezeMovement) {
        this.playerVelY = 6.2;
        this.grounded = false;
      }
      this.playerVelY -= 16.5 * dt;
      this.playerPos.y += this.playerVelY * dt;
      if (this.playerPos.y <= groundY) {
        this.playerPos.y = groundY;
        this.playerVelY = 0;
        this.grounded = true;
      }

      // Footprints & footstep audio trigger
      if (this.grounded && this.playerSpeed > 0.9) {
        const prevDist = this.playerSpeed * dt;
        if (prevDist > 0.001) {
          this.tracks.stampFootprint(this.playerPos.x, this.playerPos.z, this.playerYaw);
          if (Math.sin(this.animTime * (6.5 + this.playerSpeed * 0.9)) > 0.95) {
            footstepped = true;
          }
        }
      }

      this.playerContainer.position.copy(this.playerPos);
      this.playerContainer.rotation.y = this.playerYaw;

      if (this.placeholderRig) {
        animateHumanoid(
          this.placeholderRig,
          this.animTime,
          this.playerSpeed / 6.2,
          this.playerAnimMode === 'idle' && this.playerSpeed > 0.4 ? 'walk' : this.playerAnimMode
        );
      } else if (this.playerAsset.mixer) {
        this.playerAsset.mixer.update(dt);
        const speedNorm = this.playerSpeed / 6.2;
        const { idle, walk, run } = this.playerAsset.clips;
        if (walk && run && idle) {
          if (speedNorm > 0.6) {
            idle.weight = 0;
            walk.weight = 0.1;
            run.weight = 0.9;
            if (!run.isRunning()) run.play();
          } else if (speedNorm > 0.1) {
            idle.weight = 0;
            walk.weight = 1;
            run.weight = 0;
            if (!walk.isRunning()) walk.play();
          } else {
            idle.weight = 1;
            walk.weight = 0;
            run.weight = 0;
          }
        }
      }

      // SUV parked softly: keep headlights softly on at night
      this.brakeLightsOn = false;
      this.reverseOn = false;
    } else {
      // --- REALISTIC SUV DRIVING PHYSICS ---
      const throttle = freezeMovement ? 0 : input.fwd;
      const steerInput = freezeMovement ? 0 : -input.right;
      const maxFwd = 22.0; // ~79 km/h town max
      const maxRev = -7.5;
      const accel = 11.2;
      const brakeDecel = 19.0;

      if (input.brake) {
        this.brakeLightsOn = true;
        if (Math.abs(this.suvSpeed) < 0.25) this.suvSpeed = 0;
        else this.suvSpeed -= Math.sign(this.suvSpeed) * brakeDecel * dt;
      } else if (throttle > 0.05) {
        if (this.suvSpeed < 0) {
          this.brakeLightsOn = true;
          this.suvSpeed += brakeDecel * dt;
        } else {
          this.brakeLightsOn = false;
          this.suvSpeed += throttle * accel * (1 - this.suvSpeed / (maxFwd * 1.15)) * dt;
        }
      } else if (throttle < -0.05) {
        if (this.suvSpeed > 0.4) {
          this.brakeLightsOn = true;
          this.suvSpeed -= brakeDecel * dt;
        } else {
          this.brakeLightsOn = false;
          this.suvSpeed += throttle * (accel * 0.65) * dt;
        }
      } else {
        this.brakeLightsOn = false;
        // Rolling winter snow drag
        this.suvSpeed *= Math.max(0, 1 - dt * 1.35);
        if (Math.abs(this.suvSpeed) < 0.06) this.suvSpeed = 0;
      }
      this.suvSpeed = Math.max(maxRev, Math.min(maxFwd, this.suvSpeed));
      this.reverseOn = this.suvSpeed < -0.15;

      // Speed-sensitive steering
      const targetSteer = steerInput * (0.52 / (1 + Math.abs(this.suvSpeed) * 0.045));
      this.suvSteerAngle += (targetSteer - this.suvSteerAngle) * Math.min(1, dt * 8);

      const prevSpeed = this.suvSpeed;
      if (Math.abs(this.suvSpeed) > 0.08) {
        const turnDir = this.suvSpeed >= 0 ? 1 : -1;
        this.suvYaw += this.suvSteerAngle * (Math.abs(this.suvSpeed) * 0.22) * turnDir * dt;
      }

      const fwdX = Math.sin(this.suvYaw);
      const fwdZ = Math.cos(this.suvYaw);
      const nextX = this.suvPos.x + fwdX * this.suvSpeed * dt;
      const nextZ = this.suvPos.z + fwdZ * this.suvSpeed * dt;
      const res = this.colliders.resolveCircle(nextX, nextZ, 1.45, this.suvPos.y, 1.85);
      if (res.collided) {
        collidedCar = Math.abs(this.suvSpeed) > 2.2;
        this.suvSpeed *= 0.35;
      }
      this.suvPos.x = res.x;
      this.suvPos.z = res.z;
      this.suvPos.y = getSurfaceHeight(this.suvPos.x, this.suvPos.z);

      // Pitch & roll suspension feel
      const longAccel = (this.suvSpeed - prevSpeed) / Math.max(0.001, dt);
      const targetPitch = THREE.MathUtils.clamp(-longAccel * 0.0065, -0.065, 0.065);
      const targetRoll = THREE.MathUtils.clamp(this.suvSteerAngle * this.suvSpeed * 0.009, -0.08, 0.08);
      this.pitchSpring += (targetPitch - this.pitchSpring) * Math.min(1, dt * 6.5);
      this.rollSpring += (targetRoll - this.rollSpring) * Math.min(1, dt * 6.5);

      // Sync player position silently to SUV cabin
      this.playerPos.copy(this.suvPos);

      // Stamp realistic twin snow tyre tracks
      if (Math.abs(this.suvSpeed) > 0.5) {
        this.tracks.stampTyreTracks(this.suvPos.x, this.suvPos.z, this.suvYaw, 0.92);
      }

      // Spin & steer detected wheels
      this.wheelSpin += (this.suvSpeed * dt) / 0.42;
      for (const w of this.suvAsset.wheels) {
        w.obj.rotation.order = 'YXZ';
        w.obj.rotation.x = this.wheelSpin;
        w.obj.rotation.y = w.isFront ? this.suvSteerAngle * 0.85 : 0;
      }
    }

    // Align SUV pitch slightly to terrain/bridge/mountain ramp slope!
    const fH = getSurfaceHeight(this.suvPos.x + Math.sin(this.suvYaw) * 1.6, this.suvPos.z + Math.cos(this.suvYaw) * 1.6);
    const bH = getSurfaceHeight(this.suvPos.x - Math.sin(this.suvYaw) * 1.6, this.suvPos.z - Math.cos(this.suvYaw) * 1.6);
    const terrainPitch = -Math.atan2(fH - bH, 3.2);

    this.suvContainer.position.copy(this.suvPos);
    this.suvContainer.rotation.y = this.suvYaw;
    this.suvAsset.bodyGroup.rotation.x = terrainPitch + this.pitchSpring;
    this.suvAsset.bodyGroup.rotation.z = this.rollSpring;

    // Update headlight, brake light & reverse light states
    const hlOn = this.headlightsOn && (this.inVehicle || nightFactor > 0.35);
    const hlIntensity = hlOn ? (18 + nightFactor * 44) : 0;
    this.suvAsset.spotLeft.intensity = hlIntensity;
    this.suvAsset.spotRight.intensity = hlIntensity;
    for (const m of this.suvAsset.headlights) m.emissiveIntensity = hlOn ? 3.4 : 0.15;
    for (const m of this.suvAsset.brakeLights) m.emissiveIntensity = this.brakeLightsOn ? 4.2 : 0.85;
    for (const m of this.suvAsset.reverseLights) m.emissiveIntensity = this.reverseOn ? 3.8 : 0.0;

    return { footstepped, collidedCar };
  }
}
