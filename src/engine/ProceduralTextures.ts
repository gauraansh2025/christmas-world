import * as THREE from 'three';

function makeCanvas(size: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  return [c, ctx];
}

function finalizeTexture(
  canvas: HTMLCanvasElement,
  repeatX = 1,
  repeatY = 1,
  colorSpace: THREE.ColorSpace = THREE.SRGBColorSpace
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.colorSpace = colorSpace;
  tex.anisotropy = 8;
  tex.needsUpdate = true;
  return tex;
}

export interface PBRTextureSet {
  map: THREE.CanvasTexture;
  bumpMap?: THREE.CanvasTexture;
  roughnessMap?: THREE.CanvasTexture;
  emissiveMap?: THREE.CanvasTexture;
}

/** Seeded PRNG for deterministic high-quality textures */
function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export class ProceduralTextures {
  private static cache = new Map<string, PBRTextureSet | THREE.CanvasTexture>();

  public static snow(): PBRTextureSet {
    const key = 'snow';
    if (this.cache.has(key)) return this.cache.get(key) as PBRTextureSet;
    const size = 512;
    const [diffC, diff] = makeCanvas(size);
    const [bumpC, bump] = makeCanvas(size);
    const [roughC, rough] = makeCanvas(size);
    const rng = mulberry32(101);

    diff.fillStyle = '#e7edf6';
    diff.fillRect(0, 0, size, size);
    bump.fillStyle = '#808080';
    bump.fillRect(0, 0, size, size);
    rough.fillStyle = '#c8c8c8';
    rough.fillRect(0, 0, size, size);

    // Soft wind drifts
    for (let i = 0; i < 42; i++) {
      const x = rng() * size;
      const y = rng() * size;
      const rx = 60 + rng() * 110;
      const ry = 22 + rng() * 44;
      const g = diff.createRadialGradient(x, y, 4, x, y, rx);
      g.addColorStop(0, 'rgba(255,255,255,0.42)');
      g.addColorStop(1, 'rgba(205,218,236,0)');
      diff.save();
      diff.translate(x, y);
      diff.scale(1, ry / rx);
      diff.fillStyle = g;
      diff.beginPath();
      diff.arc(0, 0, rx, 0, Math.PI * 2);
      diff.fill();
      diff.restore();

      const bg = bump.createRadialGradient(x, y, 4, x, y, rx);
      bg.addColorStop(0, 'rgba(235,235,235,0.35)');
      bg.addColorStop(1, 'rgba(110,110,110,0)');
      bump.save();
      bump.translate(x, y);
      bump.scale(1, ry / rx);
      bump.fillStyle = bg;
      bump.beginPath();
      bump.arc(0, 0, rx, 0, Math.PI * 2);
      bump.fill();
      bump.restore();
    }

    // Fine crystalline sparkle
    for (let i = 0; i < 7500; i++) {
      const x = rng() * size;
      const y = rng() * size;
      const sparkle = rng() > 0.96;
      diff.fillStyle = sparkle ? '#ffffff' : rng() > 0.5 ? 'rgba(255,255,255,0.45)' : 'rgba(182,198,220,0.32)';
      diff.fillRect(x, y, sparkle ? 2 : 1.5, sparkle ? 2 : 1.5);
      bump.fillStyle = rng() > 0.5 ? 'rgba(220,220,220,0.35)' : 'rgba(60,60,60,0.35)';
      bump.fillRect(x, y, 2, 2);
      if (sparkle) {
        rough.fillStyle = '#202020';
        rough.fillRect(x, y, 2, 2);
      }
    }

    const set: PBRTextureSet = {
      map: finalizeTexture(diffC, 22, 22, THREE.SRGBColorSpace),
      bumpMap: finalizeTexture(bumpC, 22, 22, THREE.NoColorSpace),
      roughnessMap: finalizeTexture(roughC, 22, 22, THREE.NoColorSpace),
    };
    this.cache.set(key, set);
    return set;
  }

  public static asphalt(): PBRTextureSet {
    const key = 'asphalt';
    if (this.cache.has(key)) return this.cache.get(key) as PBRTextureSet;
    const size = 512;
    const [diffC, diff] = makeCanvas(size);
    const [bumpC, bump] = makeCanvas(size);
    const [roughC, rough] = makeCanvas(size);
    const rng = mulberry32(202);

    diff.fillStyle = '#2f343c';
    diff.fillRect(0, 0, size, size);
    bump.fillStyle = '#808080';
    bump.fillRect(0, 0, size, size);
    rough.fillStyle = '#9a9a9a';
    rough.fillRect(0, 0, size, size);

    // Aggregate speckle & frost patches
    for (let i = 0; i < 16000; i++) {
      const x = rng() * size;
      const y = rng() * size;
      const v = 35 + Math.floor(rng() * 34);
      diff.fillStyle = `rgb(${v},${v + 2},${v + 6})`;
      diff.fillRect(x, y, 2, 2);
      const b = 80 + Math.floor(rng() * 96);
      bump.fillStyle = `rgb(${b},${b},${b})`;
      bump.fillRect(x, y, 2, 2);
    }

    // Damp glossy wheel polish tracks + light slush frost
    const track1 = diff.createLinearGradient(size * 0.15, 0, size * 0.35, 0);
    track1.addColorStop(0, 'rgba(18,20,25,0)');
    track1.addColorStop(0.5, 'rgba(16,18,24,0.42)');
    track1.addColorStop(1, 'rgba(18,20,25,0)');
    diff.fillStyle = track1;
    diff.fillRect(0, 0, size, size);

    rough.fillStyle = 'rgba(52,52,52,0.65)';
    rough.fillRect(size * 0.18, 0, size * 0.14, size);
    rough.fillRect(size * 0.68, 0, size * 0.14, size);

    // Slush/snow dust along edges
    const edgeL = diff.createLinearGradient(0, 0, 72, 0);
    edgeL.addColorStop(0, 'rgba(220,230,245,0.75)');
    edgeL.addColorStop(1, 'rgba(220,230,245,0)');
    diff.fillStyle = edgeL;
    diff.fillRect(0, 0, 72, size);

    const edgeR = diff.createLinearGradient(size, 0, size - 72, 0);
    edgeR.addColorStop(0, 'rgba(220,230,245,0.75)');
    edgeR.addColorStop(1, 'rgba(220,230,245,0)');
    diff.fillStyle = edgeR;
    diff.fillRect(size - 72, 0, 72, size);

    // Subtle yellow double-dashed center marker baked clean? No, draw markings separately for junctions
    const set: PBRTextureSet = {
      map: finalizeTexture(diffC, 1, 2, THREE.SRGBColorSpace),
      bumpMap: finalizeTexture(bumpC, 1, 2, THREE.NoColorSpace),
      roughnessMap: finalizeTexture(roughC, 1, 2, THREE.NoColorSpace),
    };
    this.cache.set(key, set);
    return set;
  }

  public static cobblestone(): PBRTextureSet {
    const key = 'cobble';
    if (this.cache.has(key)) return this.cache.get(key) as PBRTextureSet;
    const size = 512;
    const [diffC, diff] = makeCanvas(size);
    const [bumpC, bump] = makeCanvas(size);
    const rng = mulberry32(303);

    // Snow mortar bed
    diff.fillStyle = '#c8d2de';
    diff.fillRect(0, 0, size, size);
    bump.fillStyle = '#2c2c2c';
    bump.fillRect(0, 0, size, size);

    const rows = 8;
    const cols = 6;
    const rw = size / cols;
    const rh = size / rows;
    for (let r = 0; r < rows; r++) {
      const off = r % 2 === 0 ? 0 : rw * 0.5;
      for (let c = -1; c <= cols; c++) {
        const x = c * rw + off + 4;
        const y = r * rh + 4;
        const w = rw - 8;
        const h = rh - 8;
        const shade = 82 + Math.floor(rng() * 44);
        const warm = Math.floor((rng() - 0.35) * 16);
        diff.fillStyle = `rgb(${shade + warm},${shade + Math.floor(warm * 0.5)},${shade + 8})`;
        diff.beginPath();
        diff.roundRect(x, y, w, h, 8);
        diff.fill();

        // Frost dusting on random stones
        if (rng() > 0.55) {
          diff.fillStyle = `rgba(225,235,248,${0.25 + rng() * 0.35})`;
          diff.beginPath();
          diff.roundRect(x + 2, y + 2, w - 4, h * 0.55, 6);
          diff.fill();
        }

        const bv = 165 + Math.floor(rng() * 65);
        bump.fillStyle = `rgb(${bv},${bv},${bv})`;
        bump.beginPath();
        bump.roundRect(x, y, w, h, 8);
        bump.fill();
      }
    }

    const set: PBRTextureSet = {
      map: finalizeTexture(diffC, 7, 7, THREE.SRGBColorSpace),
      bumpMap: finalizeTexture(bumpC, 7, 7, THREE.NoColorSpace),
    };
    this.cache.set(key, set);
    return set;
  }

  public static brick(tint = '#8a3e32', key = 'brick_red'): PBRTextureSet {
    if (this.cache.has(key)) return this.cache.get(key) as PBRTextureSet;
    const size = 512;
    const [diffC, diff] = makeCanvas(size);
    const [bumpC, bump] = makeCanvas(size);
    const rng = mulberry32(key.length * 91 + tint.charCodeAt(1));

    diff.fillStyle = '#c4c8cc';
    diff.fillRect(0, 0, size, size);
    bump.fillStyle = '#383838';
    bump.fillRect(0, 0, size, size);

    const baseColor = new THREE.Color(tint);
    const rows = 16;
    const cols = 8;
    const bw = size / cols;
    const bh = size / rows;
    for (let r = 0; r < rows; r++) {
      const off = r % 2 === 0 ? 0 : bw * 0.5;
      for (let c = -1; c <= cols; c++) {
        const col = baseColor.clone().offsetHSL((rng() - 0.5) * 0.03, (rng() - 0.5) * 0.1, (rng() - 0.5) * 0.1);
        diff.fillStyle = `#${col.getHexString()}`;
        diff.fillRect(c * bw + off + 2, r * bh + 2, bw - 4, bh - 4);
        const bv = 155 + Math.floor(rng() * 75);
        bump.fillStyle = `rgb(${bv},${bv},${bv})`;
        bump.fillRect(c * bw + off + 2, r * bh + 2, bw - 4, bh - 4);
      }
    }

    const set: PBRTextureSet = {
      map: finalizeTexture(diffC, 2, 1.5, THREE.SRGBColorSpace),
      bumpMap: finalizeTexture(bumpC, 2, 1.5, THREE.NoColorSpace),
    };
    this.cache.set(key, set);
    return set;
  }

  public static woodPlanks(baseHex = '#6c4830', key = 'wood_planks', vertical = false): PBRTextureSet {
    if (this.cache.has(key)) return this.cache.get(key) as PBRTextureSet;
    const size = 512;
    const [diffC, diff] = makeCanvas(size);
    const [bumpC, bump] = makeCanvas(size);
    const rng = mulberry32(key.length * 137 + baseHex.charCodeAt(2));
    const base = new THREE.Color(baseHex);

    const count = 10;
    const step = size / count;
    for (let i = 0; i < count; i++) {
      const c = base.clone().offsetHSL((rng() - 0.5) * 0.025, (rng() - 0.5) * 0.08, (rng() - 0.5) * 0.09);
      diff.fillStyle = `#${c.getHexString()}`;
      bump.fillStyle = `rgb(${155 + Math.floor(rng() * 50)},${155 + Math.floor(rng() * 50)},${155 + Math.floor(rng() * 50)})`;
      if (vertical) {
        diff.fillRect(i * step + 1, 0, step - 2, size);
        bump.fillRect(i * step + 1, 0, step - 2, size);
      } else {
        diff.fillRect(0, i * step + 1, size, step - 2);
        bump.fillRect(0, i * step + 1, size, step - 2);
      }
      // Subtle grain
      diff.fillStyle = 'rgba(0,0,0,0.09)';
      for (let g = 0; g < 18; g++) {
        if (vertical) diff.fillRect(i * step + rng() * step, 0, 1.5, size);
        else diff.fillRect(0, i * step + rng() * step, size, 1.5);
      }
    }

    const set: PBRTextureSet = {
      map: finalizeTexture(diffC, 2, 2, THREE.SRGBColorSpace),
      bumpMap: finalizeTexture(bumpC, 2, 2, THREE.NoColorSpace),
    };
    this.cache.set(key, set);
    return set;
  }

  public static stoneWall(): PBRTextureSet {
    const key = 'stone_wall';
    if (this.cache.has(key)) return this.cache.get(key) as PBRTextureSet;
    const size = 512;
    const [diffC, diff] = makeCanvas(size);
    const [bumpC, bump] = makeCanvas(size);
    const rng = mulberry32(414);

    diff.fillStyle = '#5c6068';
    diff.fillRect(0, 0, size, size);
    bump.fillStyle = '#303030';
    bump.fillRect(0, 0, size, size);

    for (let r = 0; r < 10; r++) {
      let x = -20 + (r % 2) * 35;
      const y = r * 52;
      while (x < size) {
        const w = 48 + rng() * 64;
        const h = 44 + rng() * 6;
        const v = 98 + Math.floor(rng() * 58);
        diff.fillStyle = `rgb(${v + 4},${v + 2},${v})`;
        diff.beginPath();
        diff.roundRect(x + 3, y + 3, w - 6, h - 4, 6);
        diff.fill();

        const b = 150 + Math.floor(rng() * 85);
        bump.fillStyle = `rgb(${b},${b},${b})`;
        bump.beginPath();
        bump.roundRect(x + 3, y + 3, w - 6, h - 4, 6);
        bump.fill();
        x += w;
      }
    }

    const set: PBRTextureSet = {
      map: finalizeTexture(diffC, 2, 1.5, THREE.SRGBColorSpace),
      bumpMap: finalizeTexture(bumpC, 2, 1.5, THREE.NoColorSpace),
    };
    this.cache.set(key, set);
    return set;
  }

  public static ice(): PBRTextureSet {
    const key = 'frozen_ice';
    if (this.cache.has(key)) return this.cache.get(key) as PBRTextureSet;
    const size = 512;
    const [diffC, diff] = makeCanvas(size);
    const [roughC, rough] = makeCanvas(size);
    const [bumpC, bump] = makeCanvas(size);
    const rng = mulberry32(505);

    const g = diff.createLinearGradient(0, 0, size, size);
    g.addColorStop(0, '#79a8c4');
    g.addColorStop(0.5, '#5b8fad');
    g.addColorStop(1, '#84b2cc');
    diff.fillStyle = g;
    diff.fillRect(0, 0, size, size);

    rough.fillStyle = '#1f1f1f';
    rough.fillRect(0, 0, size, size);
    bump.fillStyle = '#808080';
    bump.fillRect(0, 0, size, size);

    // Frosted patches
    for (let i = 0; i < 36; i++) {
      const x = rng() * size;
      const y = rng() * size;
      const rad = 25 + rng() * 90;
      const fg = diff.createRadialGradient(x, y, 2, x, y, rad);
      fg.addColorStop(0, 'rgba(225,240,252,0.52)');
      fg.addColorStop(1, 'rgba(225,240,252,0)');
      diff.fillStyle = fg;
      diff.beginPath();
      diff.arc(x, y, rad, 0, Math.PI * 2);
      diff.fill();

      const rg = rough.createRadialGradient(x, y, 2, x, y, rad);
      rg.addColorStop(0, 'rgba(180,180,180,0.65)');
      rg.addColorStop(1, 'rgba(30,30,30,0)');
      rough.fillStyle = rg;
      rough.beginPath();
      rough.arc(x, y, rad, 0, Math.PI * 2);
      rough.fill();
    }

    // Sharp crystalline ice cracks
    diff.strokeStyle = 'rgba(232,246,255,0.72)';
    bump.strokeStyle = '#ffffff';
    for (let i = 0; i < 24; i++) {
      let cx = rng() * size;
      let cy = rng() * size;
      let ang = rng() * Math.PI * 2;
      diff.lineWidth = 0.8 + rng() * 1.4;
      bump.lineWidth = 1.5;
      diff.beginPath();
      bump.beginPath();
      diff.moveTo(cx, cy);
      bump.moveTo(cx, cy);
      for (let s = 0; s < 5; s++) {
        ang += (rng() - 0.5) * 0.9;
        cx += Math.cos(ang) * (16 + rng() * 34);
        cy += Math.sin(ang) * (16 + rng() * 34);
        diff.lineTo(cx, cy);
        bump.lineTo(cx, cy);
      }
      diff.stroke();
      bump.stroke();
    }

    const set: PBRTextureSet = {
      map: finalizeTexture(diffC, 5, 6, THREE.SRGBColorSpace),
      roughnessMap: finalizeTexture(roughC, 5, 6, THREE.NoColorSpace),
      bumpMap: finalizeTexture(bumpC, 5, 6, THREE.NoColorSpace),
    };
    this.cache.set(key, set);
    return set;
  }

  public static warmWindow(): PBRTextureSet {
    const key = 'warm_window';
    if (this.cache.has(key)) return this.cache.get(key) as PBRTextureSet;
    const size = 256;
    const [c, ctx] = makeCanvas(size);

    const g = ctx.createRadialGradient(size / 2, size * 0.52, 10, size / 2, size * 0.5, size * 0.72);
    g.addColorStop(0, '#fff3cd');
    g.addColorStop(0.55, '#f2b866');
    g.addColorStop(1, '#7c4b22');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, size, size);

    // Subtle curtain drapes
    ctx.fillStyle = 'rgba(130, 52, 42, 0.55)';
    ctx.fillRect(0, 0, 34, size);
    ctx.fillRect(size - 34, 0, 34, size);

    // Mullion frame
    ctx.fillStyle = '#3e2c21';
    ctx.fillRect(0, 0, size, 12);
    ctx.fillRect(0, size - 12, size, 12);
    ctx.fillRect(0, 0, 12, size);
    ctx.fillRect(size - 12, 0, 12, size);
    ctx.fillRect(size / 2 - 5, 0, 10, size);
    ctx.fillRect(0, size / 2 - 5, size, 10);

    const tex = finalizeTexture(c, 1, 1, THREE.SRGBColorSpace);
    const set: PBRTextureSet = { map: tex, emissiveMap: tex };
    this.cache.set(key, set);
    return set;
  }

  public static chaiwalaSign(): THREE.CanvasTexture {
    const key = 'chaiwala_sign';
    if (this.cache.has(key)) return this.cache.get(key) as THREE.CanvasTexture;
    const c = document.createElement('canvas');
    c.width = 1024;
    c.height = 256;
    const ctx = c.getContext('2d')!;

    // Deep heritage maroon background
    const bg = ctx.createLinearGradient(0, 0, 0, 256);
    bg.addColorStop(0, '#5a1216');
    bg.addColorStop(1, '#36090c');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, 1024, 256);

    // Ornamental gold borders
    ctx.strokeStyle = '#f2b84b';
    ctx.lineWidth = 10;
    ctx.strokeRect(14, 14, 996, 228);
    ctx.strokeStyle = '#ffd988';
    ctx.lineWidth = 3;
    ctx.strokeRect(28, 28, 968, 200);

    // Decorative corner dots / lights
    for (let x = 44; x < 990; x += 52) {
      ctx.fillStyle = '#ffe59c';
      ctx.beginPath();
      ctx.arc(x, 22, 4, 0, Math.PI * 2);
      ctx.arc(x, 234, 4, 0, Math.PI * 2);
      ctx.fill();
    }

    // Steaming tea cup icon left & right
    const drawCup = (cx: number) => {
      ctx.fillStyle = '#ffd36b';
      ctx.beginPath();
      ctx.roundRect(cx - 24, 106, 48, 56, [4, 4, 14, 14]);
      ctx.fill();
      ctx.strokeStyle = '#ffd36b';
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.arc(cx + 26, 134, 12, -Math.PI / 2, Math.PI / 2);
      ctx.stroke();
      ctx.fillRect(cx - 32, 166, 64, 7);
      // steam wisps
      ctx.lineWidth = 4;
      for (const sx of [-10, 4, 16]) {
        ctx.beginPath();
        ctx.moveTo(cx + sx, 96);
        ctx.quadraticCurveTo(cx + sx + 8, 78, cx + sx - 4, 62);
        ctx.stroke();
      }
    };
    drawCup(122);
    drawCup(902);

    // Main title
    ctx.fillStyle = '#ffdf88';
    ctx.font = '800 94px Georgia, serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('CHAIWALA', 512, 108);

    // Tagline
    ctx.fillStyle = '#fff0cc';
    ctx.font = '600 32px Inter, Arial, sans-serif';
    ctx.fillText('HOT MASALA CHAI  •  ₹0 FREE FOR ALL', 512, 186);

    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 8;
    tex.needsUpdate = true;
    this.cache.set(key, tex);
    return tex;
  }

  public static marketBanner(label: string, color1: string, color2: string): THREE.CanvasTexture {
    const key = `banner_${label}`;
    if (this.cache.has(key)) return this.cache.get(key) as THREE.CanvasTexture;
    const c = document.createElement('canvas');
    c.width = 512;
    c.height = 128;
    const ctx = c.getContext('2d')!;
    const g = ctx.createLinearGradient(0, 0, 512, 128);
    g.addColorStop(0, color1);
    g.addColorStop(1, color2);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 512, 128);
    ctx.strokeStyle = '#f5d27a';
    ctx.lineWidth = 6;
    ctx.strokeRect(8, 8, 496, 112);
    ctx.fillStyle = '#fff8e8';
    ctx.font = '700 44px Georgia, serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, 256, 66);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    this.cache.set(key, tex);
    return tex;
  }

  public static stripedAwning(c1 = '#a41f27', c2 = '#f5efe6'): THREE.CanvasTexture {
    const key = `awning_${c1}_${c2}`;
    if (this.cache.has(key)) return this.cache.get(key) as THREE.CanvasTexture;
    const [c, ctx] = makeCanvas(256);
    const stripes = 8;
    const w = 256 / stripes;
    for (let i = 0; i < stripes; i++) {
      ctx.fillStyle = i % 2 === 0 ? c1 : c2;
      ctx.fillRect(i * w, 0, w, 256);
    }
    const tex = finalizeTexture(c, 1, 1, THREE.SRGBColorSpace);
    this.cache.set(key, tex);
    return tex;
  }

  public static softParticle(): THREE.CanvasTexture {
    const key = 'soft_particle';
    if (this.cache.has(key)) return this.cache.get(key) as THREE.CanvasTexture;
    const [c, ctx] = makeCanvas(64);
    const g = ctx.createRadialGradient(32, 32, 2, 32, 32, 30);
    g.addColorStop(0, 'rgba(255,255,255,1)');
    g.addColorStop(0.4, 'rgba(240,246,255,0.72)');
    g.addColorStop(1, 'rgba(220,235,255,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 64, 64);
    const tex = new THREE.CanvasTexture(c);
    tex.needsUpdate = true;
    this.cache.set(key, tex);
    return tex;
  }

  public static giftWrap(primary: string, ribbon: string, key: string): THREE.CanvasTexture {
    if (this.cache.has(key)) return this.cache.get(key) as THREE.CanvasTexture;
    const [c, ctx] = makeCanvas(128);
    ctx.fillStyle = primary;
    ctx.fillRect(0, 0, 128, 128);
    ctx.fillStyle = ribbon;
    ctx.fillRect(54, 0, 20, 128);
    ctx.fillRect(0, 54, 128, 20);
    ctx.fillStyle = 'rgba(255,255,255,0.12)';
    for (let y = 10; y < 128; y += 26) {
      for (let x = 10; x < 128; x += 26) {
        ctx.beginPath();
        ctx.arc(x, y, 3, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    const tex = finalizeTexture(c, 1, 1, THREE.SRGBColorSpace);
    this.cache.set(key, tex);
    return tex;
  }
}
