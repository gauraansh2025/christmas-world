import * as THREE from 'three';
import { WORLD_CONFIG } from '../types';
import { CollisionWorld } from '../engine/WorldMath';
import { ProceduralTextures } from '../engine/ProceduralTextures';
import { HumanoidParts, animateHumanoid, buildHumanoidRig } from '../entities/HumanoidRig';

export class ChaiwalaSystem {
  public pos = new THREE.Vector3(WORLD_CONFIG.chaiwalaPos.x, 0, WORLD_CONFIG.chaiwalaPos.z);
  public speech: string | null = null;
  public isServing = false;

  private chaiwalaNPC: HumanoidParts;
  private kettleGroup: THREE.Group;
  private pourStream: THREE.Mesh;
  private steamPuffs: Array<{ mesh: THREE.Mesh; phase: number; ox: number; oz: number }> = [];
  private serveTimer = 0;
  private elapsed = 0;
  private glowLight: THREE.PointLight;
  private flameMesh: THREE.Mesh;

  constructor(
    private scene: THREE.Scene,
    colliders: CollisionWorld,
    private onChaiReceived: () => void,
    private onPourSound: () => void
  ) {
    const g = new THREE.Group();
    g.position.copy(this.pos);
    // Face West (-X) directly toward Main Blvd & Central Town Square so players spot it effortlessly!
    g.rotation.y = -Math.PI / 2;

    const woodMat = new THREE.MeshStandardMaterial({
      map: ProceduralTextures.woodPlanks('#7a4f2d', 'chai_wood').map,
      roughness: 0.85,
    });
    const metalMat = new THREE.MeshStandardMaterial({ color: '#58616b', metalness: 0.72, roughness: 0.35 });
    const brassMat = new THREE.MeshStandardMaterial({ color: '#d4a64c', metalness: 0.82, roughness: 0.28 });
    const glassMat = new THREE.MeshPhysicalMaterial({
      color: '#e8c499',
      roughness: 0.14,
      transparent: true,
      opacity: 0.82,
    });
    const snowMat = new THREE.MeshStandardMaterial({ color: '#eef4fb', roughness: 0.9 });

    // Wooden platform base
    const base = new THREE.Mesh(new THREE.BoxGeometry(6.6, 0.22, 4.4), woodMat);
    base.position.y = 0.11;
    base.receiveShadow = true;
    g.add(base);

    // Front counter (local +Z)
    const counterBase = new THREE.Mesh(new THREE.BoxGeometry(5.6, 1.0, 1.05), woodMat);
    counterBase.position.set(0, 0.72, 1.15);
    counterBase.castShadow = true;
    counterBase.receiveShadow = true;
    g.add(counterBase);

    const counterTop = new THREE.Mesh(
      new THREE.BoxGeometry(5.9, 0.12, 1.28),
      new THREE.MeshStandardMaterial({ color: '#9c7856', roughness: 0.52 })
    );
    counterTop.position.set(0, 1.28, 1.15);
    g.add(counterTop);

    // Back wall of stall with spice shelves
    const backWall = new THREE.Mesh(new THREE.BoxGeometry(6.0, 2.7, 0.22), woodMat);
    backWall.position.set(0, 1.55, -1.65);
    backWall.castShadow = true;
    g.add(backWall);

    // Support pillars
    for (const px of [-2.85, 2.85]) {
      for (const pz of [-1.55, 1.65]) {
        const post = new THREE.Mesh(new THREE.BoxGeometry(0.16, 2.95, 0.16), metalMat);
        post.position.set(px, 1.68, pz);
        post.castShadow = true;
        g.add(post);
      }
    }

    // Slanted corrugated roof + thick snow blanket
    const roof = new THREE.Mesh(new THREE.BoxGeometry(6.9, 0.18, 4.6), metalMat);
    roof.position.set(0, 3.16, 0.08);
    roof.rotation.x = 0.14;
    roof.castShadow = true;
    g.add(roof);

    const roofSnow = new THREE.Mesh(new THREE.BoxGeometry(6.75, 0.16, 3.8), snowMat);
    roofSnow.position.set(0, 3.3, -0.22);
    roofSnow.rotation.x = 0.14;
    g.add(roofSnow);

    // Iconic illuminated CHAIWALA signboard
    const signBoard = new THREE.Mesh(
      new THREE.BoxGeometry(5.6, 1.28, 0.18),
      new THREE.MeshStandardMaterial({ color: '#38090c', roughness: 0.6 })
    );
    signBoard.position.set(0, 3.76, 1.68);
    g.add(signBoard);

    const signFace = new THREE.Mesh(
      new THREE.PlaneGeometry(5.45, 1.16),
      new THREE.MeshStandardMaterial({
        map: ProceduralTextures.chaiwalaSign(),
        emissiveMap: ProceduralTextures.chaiwalaSign(),
        emissive: '#ffd280',
        emissiveIntensity: 0.95,
        roughness: 0.3,
      })
    );
    signFace.position.set(0, 3.76, 1.78);
    g.add(signFace);

    // Hanging warm amber bulb garland under canopy
    const bulbMat = new THREE.MeshStandardMaterial({
      color: '#ffefc2',
      emissive: '#ffaa38',
      emissiveIntensity: 2.8,
      roughness: 0.2,
    });
    for (let i = -2.4; i <= 2.4; i += 0.8) {
      const b = new THREE.Mesh(new THREE.SphereGeometry(0.11, 8, 8), bulbMat);
      b.position.set(i, 2.75, 1.85);
      g.add(b);
    }

    // Stove burner with animated blue-orange flame
    const stove = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.22, 0.72), metalMat);
    stove.position.set(-1.35, 1.44, 1.08);
    g.add(stove);
    this.flameMesh = new THREE.Mesh(
      new THREE.ConeGeometry(0.24, 0.34, 8),
      new THREE.MeshBasicMaterial({ color: '#ff8a2a' })
    );
    this.flameMesh.position.set(-1.35, 1.65, 1.08);
    g.add(this.flameMesh);

    // Brass / steel steaming Kettle
    this.kettleGroup = new THREE.Group();
    this.kettleGroup.position.set(-1.35, 1.84, 1.08);
    const kBody = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.3, 0.38, 12), brassMat);
    this.kettleGroup.add(kBody);
    const kSpout = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.07, 0.32, 8), brassMat);
    kSpout.rotation.z = -Math.PI / 3.2;
    kSpout.position.set(0.28, 0.06, 0);
    this.kettleGroup.add(kSpout);
    const kHandle = new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.03, 6, 12, Math.PI), metalMat);
    kHandle.position.y = 0.2;
    this.kettleGroup.add(kHandle);
    g.add(this.kettleGroup);

    // Pouring chai liquid stream (visible during serve animation!)
    this.pourStream = new THREE.Mesh(
      new THREE.CylinderGeometry(0.025, 0.032, 0.48, 6),
      new THREE.MeshBasicMaterial({ color: '#c47a35' })
    );
    this.pourStream.position.set(-0.92, 1.56, 1.08);
    this.pourStream.visible = false;
    g.add(this.pourStream);

    // Cutting chai glasses rack + milk cans + tea spice jars
    for (let i = 0; i < 6; i++) {
      const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.048, 0.16, 8), glassMat);
      cup.position.set(-0.65 + i * 0.22, 1.42, 1.18);
      g.add(cup);
    }
    // Milk stainless containers
    for (const mx of [1.45, 2.02]) {
      const can = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.2, 0.52, 10), metalMat);
      can.position.set(mx, 1.6, 1.05);
      g.add(can);
    }
    // Spice jars (ginger, cardamom, sugar, tea leaves)
    const jarColors = ['#7c3e18', '#3c6e3b', '#f2eee4', '#3b2416'];
    jarColors.forEach((jc, idx) => {
      const jar = new THREE.Mesh(
        new THREE.CylinderGeometry(0.11, 0.11, 0.26, 8),
        new THREE.MeshStandardMaterial({ color: jc, roughness: 0.4 })
      );
      jar.position.set(-1.8 + idx * 0.65, 2.1, -1.35);
      g.add(jar);
    });

    // Wooden customer bench beside stall
    const bench = new THREE.Mesh(new THREE.BoxGeometry(2.8, 0.1, 0.5), woodMat);
    bench.position.set(0, 0.48, 2.95);
    g.add(bench);

    // Cozy warm amber shop illumination
    this.glowLight = new THREE.PointLight('#ffaa4a', 26, 22, 1.3);
    this.glowLight.position.set(0, 2.55, 1.35);
    g.add(this.glowLight);

    // Rising kettle steam particles
    const steamGeo = new THREE.SphereGeometry(0.18, 7, 7);
    const steamMat = new THREE.MeshBasicMaterial({
      color: '#ffffff',
      transparent: true,
      opacity: 0.42,
      depthWrite: false,
    });
    for (let i = 0; i < 10; i++) {
      const p = new THREE.Mesh(steamGeo, steamMat);
      g.add(p);
      this.steamPuffs.push({ mesh: p, phase: i * 0.1, ox: (i % 3 - 1) * 0.08, oz: (Math.random() - 0.5) * 0.12 });
    }

    // Realistic Chaiwala NPC standing warmly behind counter
    this.chaiwalaNPC = buildHumanoidRig({
      coatColor: '#6b3822',
      pantsColor: '#2e2b29',
      skinColor: '#b57b52',
      hairColor: '#1f1b18',
      hatColor: '#7c4820',
      scarfColor: '#e8a838',
      isChaiwala: true,
    });
    this.chaiwalaNPC.root.position.set(0.15, 0.22, -0.15);
    g.add(this.chaiwalaNPC.root);

    scene.add(g);
    // Stall collider (solid counter & back structure)
    colliders.addBox(this.pos.x, 1.7, this.pos.z, 3.8, 3.4, 5.8, { tag: 'chaiwala_stall' });
  }

  public isPlayerNear(playerPos: THREE.Vector3): boolean {
    // Customer stands in front of stall (west side of stall x ≈ 44.5)
    return Math.hypot(playerPos.x - (this.pos.x - 3.6), playerPos.z - this.pos.z) < 4.3;
  }

  public startServing(): void {
    if (this.isServing) return;
    this.isServing = true;
    this.serveTimer = 3.6;
    this.speech = 'Aaiye! Garma garam chai piijiye!';
    this.onPourSound();
  }

  public update(dt: number, nightFactor: number): void {
    this.elapsed += dt;
    this.glowLight.intensity = 18 + nightFactor * 16 + Math.sin(this.elapsed * 8) * 1.1;
    this.flameMesh.scale.set(
      1 + Math.sin(this.elapsed * 16) * 0.1,
      1 + Math.sin(this.elapsed * 21) * 0.18,
      1
    );

    if (this.isServing) {
      this.serveTimer -= dt;
      if (this.serveTimer > 1.3) {
        // Pouring phase!
        this.kettleGroup.rotation.z = -0.78 + Math.sin(this.elapsed * 6) * 0.08;
        this.kettleGroup.position.set(-1.12, 2.02, 1.08);
        this.pourStream.visible = true;
        animateHumanoid(this.chaiwalaNPC, this.elapsed, 0, 'pour');
      } else if (this.serveTimer > 0) {
        // Handing glass phase!
        this.kettleGroup.rotation.z = 0;
        this.kettleGroup.position.set(-1.35, 1.84, 1.08);
        this.pourStream.visible = false;
        animateHumanoid(this.chaiwalaNPC, this.elapsed, 0, 'give');
      } else {
        this.isServing = false;
        this.speech = null;
        this.onChaiReceived();
      }
    } else {
      this.kettleGroup.rotation.z = 0;
      this.kettleGroup.position.set(-1.35, 1.84, 1.08);
      this.pourStream.visible = false;
      animateHumanoid(this.chaiwalaNPC, this.elapsed, 0, 'idle');
    }

    // Continuous rising kettle steam (extra lush when pouring!)
    const speed = this.isServing ? 0.95 : 0.45;
    for (const sp of this.steamPuffs) {
      sp.phase = (sp.phase + dt * speed) % 1;
      const t = sp.phase;
      sp.mesh.position.set(
        -1.3 + sp.ox + t * 0.45 + Math.sin(this.elapsed * 3 + t * 5) * 0.08,
        2.06 + t * 1.45,
        1.08 + sp.oz
      );
      const s = 0.5 + t * (this.isServing ? 2.2 : 1.5);
      sp.mesh.scale.setScalar(s);
    }
  }
}
