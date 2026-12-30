import { AABBCollider, WORLD_CONFIG } from '../types';

function clamp(v: number, min: number, max: number): number {
  return v < min ? min : v > max ? max : v;
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

/** Deterministic 2D hash for terrain noise */
function hash2(x: number, y: number): number {
  const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453123;
  return s - Math.floor(s);
}

export function valueNoise2D(x: number, y: number): number {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = x - ix;
  const fy = y - iy;
  const ux = fx * fx * (3 - 2 * fx);
  const uy = fy * fy * (3 - 2 * fy);
  const a = hash2(ix, iy);
  const b = hash2(ix + 1, iy);
  const c = hash2(ix, iy + 1);
  const d = hash2(ix + 1, iy + 1);
  return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy;
}

export function fbm2D(x: number, y: number, octaves = 4): number {
  let value = 0;
  let amp = 0.5;
  let freq = 1;
  for (let i = 0; i < octaves; i++) {
    value += amp * valueNoise2D(x * freq, y * freq);
    freq *= 2.02;
    amp *= 0.5;
  }
  return value;
}

/** Returns true if (x, z) is on the main flat town road grid or the east bridge road */
export function isOnRoad(x: number, z: number, margin = 0): boolean {
  const hw = WORLD_CONFIG.roadHalfWidth + margin;
  const roads = WORLD_CONFIG.roadCoords;
  // N-S grid segments between z in [-85, 85]
  if (Math.abs(z) <= 85 + margin) {
    for (const rx of roads) {
      if (Math.abs(x - rx) <= hw) return true;
    }
  }
  // E-W grid segments between x in [-85, 85]
  if (Math.abs(x) <= 85 + margin) {
    for (const rz of roads) {
      if (Math.abs(z - rz) <= hw) return true;
    }
  }
  // East lake bridge access road along z=32 from x=80..124
  if (x >= 78 && x <= 128 && Math.abs(z - 32) <= 4.6 + margin) return true;
  // Mountain viewpoint access ramp along x=0 from z=-80..-146
  if (z <= -76 && z >= -152 && Math.abs(x) <= 4.6 + margin) return true;
  return false;
}

/** Returns true if (x, z) sits on the town grid sidewalk band */
export function isOnSidewalk(x: number, z: number): boolean {
  if (Math.abs(x) > 89 || Math.abs(z) > 89) return false;
  if (isOnRoad(x, z, -0.05)) return false;
  const inner = WORLD_CONFIG.roadHalfWidth;
  const outer = WORLD_CONFIG.roadHalfWidth + WORLD_CONFIG.sidewalkWidth;
  for (const r of WORLD_CONFIG.roadCoords) {
    if (Math.abs(x - r) >= inner && Math.abs(x - r) <= outer && Math.abs(z) <= 88) return true;
    if (Math.abs(z - r) >= inner && Math.abs(z - r) <= outer && Math.abs(x) <= 88) return true;
  }
  return false;
}

/** Signed-ish factor for the frozen river/cove flowing under the east bridge */
export function getWaterBasinDepthFactor(x: number, z: number): number {
  // Main frozen lake ellipse
  const lx = (x - WORLD_CONFIG.lakeCenterX) / WORLD_CONFIG.lakeRadiusX;
  const lz = (z - WORLD_CONFIG.lakeCenterZ) / WORLD_CONFIG.lakeRadiusZ;
  const lakeDist = Math.sqrt(lx * lx + lz * lz);
  const lakeFactor = 1 - smoothstep(0.75, 1.15, lakeDist);

  // Connecting frozen stream channel under the bridge at x = 100
  const streamX = Math.abs(x - 101 + Math.sin(z * 0.045) * 4.5);
  const streamActive = smoothstep(-58, -36, z) * (1 - smoothstep(68, 92, z));
  const streamFactor = (1 - smoothstep(6.5, 12.5, streamX)) * streamActive;

  return Math.max(lakeFactor, streamFactor * 0.85);
}

/** Drivable arched deck height for the East Christmas Bridge over the stream */
export function getBridgeSurfaceHeight(x: number, z: number): number | null {
  if (x >= WORLD_CONFIG.bridgeMinX && x <= WORLD_CONFIG.bridgeMaxX && Math.abs(z - 32) <= 4.8) {
    const t = (x - WORLD_CONFIG.bridgeMinX) / (WORLD_CONFIG.bridgeMaxX - WORLD_CONFIG.bridgeMinX);
    return 0.06 + Math.sin(t * Math.PI) * 1.65;
  }
  return null;
}

/** Single source of truth for ground elevation (terrain + bridge + mountain ramp) */
export function getTerrainHeight(x: number, z: number): number {
  // Flat town basin guarantees zero floating houses/roads/sidewalks
  const townMaxAbs = Math.max(Math.abs(x), Math.abs(z));
  const inTownFlat = 1 - smoothstep(87, 108, townMaxAbs);

  // Base rolling snow outside the town
  const rolling =
    (fbm2D((x + 400) * 0.012, (z + 400) * 0.012, 4) - 0.45) * 4.5 +
    (fbm2D((x - 120) * 0.03, (z + 200) * 0.03, 3) - 0.5) * 1.2;

  let h = rolling * (1 - inTownFlat);

  // Lake & river channel depression (protected from flattening under the stream)
  const basin = getWaterBasinDepthFactor(x, z);
  if (basin > 0) {
    const targetDepth = -1.65 * basin;
    h = h * (1 - basin) + targetDepth * basin;
  }

  // Mountain Viewpoint overlook hill in the North (-Z)
  const mx = (x - WORLD_CONFIG.mountainPeakX) / 48;
  const mz = (z - WORLD_CONFIG.mountainPeakZ) / 38;
  const mDist = Math.sqrt(mx * mx + mz * mz);
  let viewpointHill = 0;
  if (mDist < 1.35) {
    // Broad flat crest plateau around (0, -146)
    const crest = 1 - smoothstep(0.24, 1.22, mDist);
    viewpointHill = crest * WORLD_CONFIG.mountainHeight;
    // Smooth blend toward north road edge z=-85 so town stays flat
    viewpointHill *= smoothstep(-86, -104, z);
    h = Math.max(h, viewpointHill);
  }

  // Smooth drivable ramp up to the Mountain Viewpoint along x=0, z in [-80, -138]
  if (z <= -80 && z >= -142 && Math.abs(x) <= 9.5) {
    const rampT = smoothstep(-84, -134, z);
    const roadCrossBlend = 1 - smoothstep(4.2, 9.2, Math.abs(x));
    const rampH = rampT * WORLD_CONFIG.mountainHeight;
    h = h * (1 - roadCrossBlend) + rampH * roadCrossBlend;
  }

  // Outer perimeter alpine mountain ring enclosing the horizon completely
  const r = Math.hypot(x, z);
  if (r > 186) {
    const ringT = smoothstep(186, 260, r);
    const peakNoise = fbm2D(x * 0.011 + 3.1, z * 0.011 + 7.4, 5);
    const ridgeNoise = Math.abs(Math.sin(Math.atan2(z, x) * 7.0 + peakNoise * 3.5));
    const alpine = ringT * (26 + peakNoise * 58 + ridgeNoise * 22);
    // Slight scenic notch right behind the north viewpoint so sky shines nicely
    const angle = Math.atan2(z, x);
    const northNotch = Math.abs(angle + Math.PI / 2) < 0.35 ? 0.58 : 1.0;
    h = Math.max(h, alpine * northNotch);
  }

  return h;
}

/** Walkable / drivable surface height including bridge deck and frozen lake ice */
export function getSurfaceHeight(x: number, z: number): number {
  const bridgeH = getBridgeSurfaceHeight(x, z);
  if (bridgeH !== null) return bridgeH;

  const th = getTerrainHeight(x, z);
  // Frozen lake is solid walkable & drivable ice
  if (th < WORLD_CONFIG.lakeWaterY) {
    return WORLD_CONFIG.lakeWaterY;
  }
  if (isOnRoad(x, z, 0)) {
    // Keep viewpoint ramp exact, otherwise road elevation
    if (z < -85 && Math.abs(x) < 6) return Math.max(th, WORLD_CONFIG.roadY);
    if (x > 88 && Math.abs(z - 32) < 6) return Math.max(th, WORLD_CONFIG.roadY);
    return WORLD_CONFIG.roadY;
  }
  if (isOnSidewalk(x, z)) {
    return WORLD_CONFIG.sidewalkY;
  }
  return th;
}

export function getLocationName(x: number, z: number): string {
  if (Math.hypot(x, z) < 25) return 'Central Town Square';
  if (x >= -73 && x <= -39 && z >= -26 && z <= 26) return 'Christmas Market';
  if (x >= 38 && x <= 62 && z >= 4 && z <= 26) return 'Chaiwala Tea Stall';
  if (x >= 88 && x <= 116 && Math.abs(z - 32) <= 9) return 'Christmas Bridge';
  if (getWaterBasinDepthFactor(x, z) > 0.35) return 'Frozen Lake';
  if (x > 106) return 'Lakeside Shore';
  if (z < -124 && Math.abs(x) < 30) return 'Mountain Viewpoint';
  if (z < -88 && Math.abs(x) < 26) return 'Mountain Overlook Road';
  if (x >= -24 && x <= 24 && z >= 38 && z <= 74) return x < -4 ? 'Central Parking Lot' : 'Winter Gazebo Garden';
  if (z < -36 && Math.abs(x) < 84) return 'North Residential District';
  if (z > 36 && Math.abs(x) < 84) return 'South Residential District';
  if (x < -90) return 'Whispering Pine Forest';
  if (z > 90) return 'Southern Pine Woods';
  return 'Winter Town Roads';
}

/** Fast collision world supporting AABBs (including hollow walk-in houses!) */
export class CollisionWorld {
  public boxes: AABBCollider[] = [];
  public cylinders: Array<{ x: number; z: number; r: number; minY: number; maxY: number; tag?: string }> = [];

  public addBox(
    cx: number,
    cy: number,
    cz: number,
    sx: number,
    sy: number,
    sz: number,
    opts?: { tag?: string; blocksCamera?: boolean; blocksNPC?: boolean }
  ): void {
    this.boxes.push({
      minX: cx - sx / 2,
      maxX: cx + sx / 2,
      minY: cy - sy / 2,
      maxY: cy + sy / 2,
      minZ: cz - sz / 2,
      maxZ: cz + sz / 2,
      tag: opts?.tag,
      blocksCamera: opts?.blocksCamera ?? true,
      blocksNPC: opts?.blocksNPC ?? true,
    });
  }

  public addCylinder(x: number, z: number, r: number, minY = -2, maxY = 10, tag?: string): void {
    this.cylinders.push({ x, z, r, minY, maxY, tag });
  }

  /** Push a horizontal circle out of all overlapping colliders within [y, y+height] */
  public resolveCircle(
    x: number,
    z: number,
    radius: number,
    y: number,
    height = 1.75,
    ignoreTags?: Set<string>
  ): { x: number; z: number; collided: boolean; tag?: string } {
    let rx = x;
    let rz = z;
    let collided = false;
    let hitTag: string | undefined;

    for (let i = 0; i < this.boxes.length; i++) {
      const b = this.boxes[i];
      if (ignoreTags && b.tag && ignoreTags.has(b.tag)) continue;
      if (y + height <= b.minY || y >= b.maxY) continue;

      const closestX = clamp(rx, b.minX, b.maxX);
      const closestZ = clamp(rz, b.minZ, b.maxZ);
      const dx = rx - closestX;
      const dz = rz - closestZ;
      const distSq = dx * dx + dz * dz;

      if (distSq < radius * radius) {
        collided = true;
        hitTag = b.tag;
        if (distSq > 0.00001) {
          const dist = Math.sqrt(distSq);
          const push = radius - dist;
          rx += (dx / dist) * push;
          rz += (dz / dist) * push;
        } else {
          // Inside AABB: push out along nearest edge
          const left = rx - b.minX;
          const right = b.maxX - rx;
          const back = rz - b.minZ;
          const front = b.maxZ - rz;
          const m = Math.min(left, right, back, front);
          if (m === left) rx = b.minX - radius;
          else if (m === right) rx = b.maxX + radius;
          else if (m === back) rz = b.minZ - radius;
          else rz = b.maxZ + radius;
        }
      }
    }

    for (let i = 0; i < this.cylinders.length; i++) {
      const c = this.cylinders[i];
      if (ignoreTags && c.tag && ignoreTags.has(c.tag)) continue;
      if (y + height <= c.minY || y >= c.maxY) continue;
      const dx = rx - c.x;
      const dz = rz - c.z;
      const minD = radius + c.r;
      const distSq = dx * dx + dz * dz;
      if (distSq < minD * minD) {
        collided = true;
        hitTag = c.tag;
        const dist = Math.max(0.001, Math.sqrt(distSq));
        const push = minD - dist;
        rx += (dx / dist) * push;
        rz += (dz / dist) * push;
      }
    }

    // Clamp to outer world ring
    const distOrigin = Math.hypot(rx, rz);
    if (distOrigin > WORLD_CONFIG.playableLimit) {
      const s = WORLD_CONFIG.playableLimit / distOrigin;
      rx *= s;
      rz *= s;
      collided = true;
    }

    return { x: rx, z: rz, collided, tag: hitTag };
  }

  /** Line-of-sight clamp for smooth third-person camera collision */
  public resolveCameraRay(
    ox: number,
    oy: number,
    oz: number,
    tx: number,
    ty: number,
    tz: number
  ): { x: number; y: number; z: number } {
    const steps = 10;
    let bestT = 1.0;
    for (let s = 1; s <= steps; s++) {
      const t = s / steps;
      const px = ox + (tx - ox) * t;
      const py = oy + (ty - oy) * t;
      const pz = oz + (tz - oz) * t;

      // Ground check
      const ground = getSurfaceHeight(px, pz) + 0.35;
      if (py < ground) {
        bestT = Math.max(0.18, (s - 0.5) / steps);
        break;
      }

      let hit = false;
      for (let i = 0; i < this.boxes.length; i++) {
        const b = this.boxes[i];
        if (!b.blocksCamera) continue;
        if (px >= b.minX - 0.18 && px <= b.maxX + 0.18 && py >= b.minY - 0.15 && py <= b.maxY + 0.15 && pz >= b.minZ - 0.18 && pz <= b.maxZ + 0.18) {
          hit = true;
          break;
        }
      }
      if (hit) {
        bestT = Math.max(0.22, (s - 0.8) / steps);
        break;
      }
    }

    return {
      x: ox + (tx - ox) * bestT,
      y: Math.max(getSurfaceHeight(ox + (tx - ox) * bestT, oz + (tz - oz) * bestT) + 0.32, oy + (ty - oy) * bestT),
      z: oz + (tz - oz) * bestT,
    };
  }
}
