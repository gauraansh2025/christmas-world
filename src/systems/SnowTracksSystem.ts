import * as THREE from 'three';
import { getSurfaceHeight } from '../engine/WorldMath';

/** Instanced pooled footprints & vehicle tyre tracks pressed into snow */
export class SnowTracksSystem {
  private footprints: THREE.InstancedMesh;
  private footIdx = 0;
  private maxFeet = 420;

  private tracks: THREE.InstancedMesh;
  private trackIdx = 0;
  private maxTracks = 700;

  private dummy = new THREE.Object3D();
  private lastFootX = 9999;
  private lastFootZ = 9999;
  private footSide = 1;
  private lastTrackX = 9999;
  private lastTrackZ = 9999;

  constructor(scene: THREE.Scene) {
    // Footprints
    const footGeo = new THREE.PlaneGeometry(0.18, 0.34);
    footGeo.rotateX(-Math.PI / 2);
    const footMat = new THREE.MeshStandardMaterial({
      color: '#9db1c9',
      roughness: 0.92,
      metalness: 0.0,
      transparent: true,
      opacity: 0.56,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
    });
    this.footprints = new THREE.InstancedMesh(footGeo, footMat, this.maxFeet);
    this.footprints.frustumCulled = false;
    this.dummy.position.set(0, -100, 0);
    this.dummy.scale.setScalar(0.001);
    this.dummy.updateMatrix();
    for (let i = 0; i < this.maxFeet; i++) this.footprints.setMatrixAt(i, this.dummy.matrix);
    this.footprints.instanceMatrix.needsUpdate = true;
    scene.add(this.footprints);

    // Vehicle tyre tracks
    const trackGeo = new THREE.PlaneGeometry(0.32, 0.85);
    trackGeo.rotateX(-Math.PI / 2);
    const trackMat = new THREE.MeshStandardMaterial({
      color: '#7388a1',
      roughness: 0.86,
      metalness: 0.02,
      transparent: true,
      opacity: 0.48,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
    });
    this.tracks = new THREE.InstancedMesh(trackGeo, trackMat, this.maxTracks);
    this.tracks.frustumCulled = false;
    for (let i = 0; i < this.maxTracks; i++) this.tracks.setMatrixAt(i, this.dummy.matrix);
    this.tracks.instanceMatrix.needsUpdate = true;
    scene.add(this.tracks);
  }

  public stampFootprint(x: number, z: number, yaw: number): void {
    if (Math.hypot(x - this.lastFootX, z - this.lastFootZ) < 0.72) return;
    this.lastFootX = x;
    this.lastFootZ = z;

    const sideOffset = 0.14 * this.footSide;
    this.footSide *= -1;
    const fx = x + Math.cos(yaw) * sideOffset;
    const fz = z - Math.sin(yaw) * sideOffset;
    const y = getSurfaceHeight(fx, fz) + 0.025;

    this.dummy.position.set(fx, y, fz);
    this.dummy.rotation.set(0, yaw, 0);
    this.dummy.scale.set(1, 1, 1);
    this.dummy.updateMatrix();
    this.footprints.setMatrixAt(this.footIdx, this.dummy.matrix);
    this.footprints.instanceMatrix.needsUpdate = true;
    this.footIdx = (this.footIdx + 1) % this.maxFeet;
  }

  public stampTyreTracks(x: number, z: number, yaw: number, halfTrack = 0.88): void {
    if (Math.hypot(x - this.lastTrackX, z - this.lastTrackZ) < 0.72) return;
    this.lastTrackX = x;
    this.lastTrackZ = z;

    const rightX = Math.cos(yaw);
    const rightZ = -Math.sin(yaw);
    for (const s of [-1, 1]) {
      const tx = x + rightX * halfTrack * s;
      const tz = z + rightZ * halfTrack * s;
      const y = getSurfaceHeight(tx, tz) + 0.024;
      this.dummy.position.set(tx, y, tz);
      this.dummy.rotation.set(0, yaw, 0);
      this.dummy.scale.set(1, 1, 1);
      this.dummy.updateMatrix();
      this.tracks.setMatrixAt(this.trackIdx, this.dummy.matrix);
      this.trackIdx = (this.trackIdx + 1) % this.maxTracks;
    }
    this.tracks.instanceMatrix.needsUpdate = true;
  }
}
