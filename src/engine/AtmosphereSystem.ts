import * as THREE from 'three';
import { TimeOfDayPreset, WeatherPreset } from '../types';
import { ProceduralTextures } from './ProceduralTextures';

interface TimePalette {
  zenith: THREE.Color;
  horizon: THREE.Color;
  groundTint: THREE.Color;
  fog: THREE.Color;
  fogDensity: number;
  sunColor: THREE.Color;
  sunIntensity: number;
  sunPos: THREE.Vector3;
  hemiSky: THREE.Color;
  hemiGround: THREE.Color;
  hemiIntensity: number;
  nightFactor: number;
  exposure: number;
  clockText: string;
}

const PALETTES: Record<TimeOfDayPreset, TimePalette> = {
  morning: {
    zenith: new THREE.Color('#3b6fa8'),
    horizon: new THREE.Color('#dce9f5'),
    groundTint: new THREE.Color('#c8d8e8'),
    fog: new THREE.Color('#d2e2f2'),
    fogDensity: 0.0046,
    sunColor: new THREE.Color('#fff2dc'),
    sunIntensity: 2.35,
    sunPos: new THREE.Vector3(78, 56, 64),
    hemiSky: new THREE.Color('#c2ddf5'),
    hemiGround: new THREE.Color('#6a7b92'),
    hemiIntensity: 1.05,
    nightFactor: 0.12,
    exposure: 1.02,
    clockText: '08:30 AM',
  },
  afternoon: {
    zenith: new THREE.Color('#2d639c'),
    horizon: new THREE.Color('#c8ddf0'),
    groundTint: new THREE.Color('#bfd0e2'),
    fog: new THREE.Color('#c4d9ed'),
    fogDensity: 0.0039,
    sunColor: new THREE.Color('#fff7eb'),
    sunIntensity: 2.7,
    sunPos: new THREE.Vector3(-42, 86, 52),
    hemiSky: new THREE.Color('#cbe2fa'),
    hemiGround: new THREE.Color('#70839b'),
    hemiIntensity: 1.15,
    nightFactor: 0.08,
    exposure: 1.06,
    clockText: '02:15 PM',
  },
  sunset: {
    zenith: new THREE.Color('#1d2e5c'),
    horizon: new THREE.Color('#e88a62'),
    groundTint: new THREE.Color('#7a596c'),
    fog: new THREE.Color('#8c6d80'),
    fogDensity: 0.0052,
    sunColor: new THREE.Color('#ffaa66'),
    sunIntensity: 2.15,
    sunPos: new THREE.Vector3(-96, 22, -48),
    hemiSky: new THREE.Color('#7c769e'),
    hemiGround: new THREE.Color('#3b394c'),
    hemiIntensity: 0.85,
    nightFactor: 0.68,
    exposure: 1.1,
    clockText: '05:40 PM',
  },
  night: {
    zenith: new THREE.Color('#060b1c'),
    horizon: new THREE.Color('#1a2c4d'),
    groundTint: new THREE.Color('#0c1528'),
    fog: new THREE.Color('#101d36'),
    fogDensity: 0.0058,
    sunColor: new THREE.Color('#9abcf0'),
    sunIntensity: 1.15,
    sunPos: new THREE.Vector3(64, 72, -78),
    hemiSky: new THREE.Color('#2d4675'),
    hemiGround: new THREE.Color('#171e2d'),
    hemiIntensity: 0.72,
    nightFactor: 1.0,
    exposure: 1.28,
    clockText: '09:15 PM',
  },
};

export class AtmosphereSystem {
  public readonly sunLight: THREE.DirectionalLight;
  public readonly hemiLight: THREE.HemisphereLight;
  public readonly fog: THREE.FogExp2;
  private skyMat: THREE.ShaderMaterial;
  private stars: THREE.Points;
  private snowPoints: THREE.Points;
  private snowGeo: THREE.BufferGeometry;
  private snowPositions: Float32Array;
  private snowVelocities: Float32Array;
  private maxSnow = 8000;
  private activeSnowCount = 5200;

  public currentTime: TimeOfDayPreset = 'sunset';
  public currentWeather: WeatherPreset = 'light_snow';
  public nightFactor = 0.68;
  public windX = 1.6;
  public windZ = 0.7;
  private elapsed = 0;

  private currZenith = new THREE.Color('#1d2e5c');
  private currHorizon = new THREE.Color('#e88a62');
  private currFog = new THREE.Color('#8c6d80');
  private currSun = new THREE.Color('#ffaa66');
  private currHemiSky = new THREE.Color('#7c769e');
  private currHemiGround = new THREE.Color('#3b394c');
  private currSunPos = new THREE.Vector3(-96, 22, -48);
  private fogMultiplier = 0.95;
  private exposureOffset = 0;

  constructor(private scene: THREE.Scene, private renderer: THREE.WebGLRenderer) {
    // Fog
    this.fog = new THREE.FogExp2('#8c6d80', 0.0052);
    scene.fog = this.fog;

    // Sky dome with Rayleigh gradient + faint winter aurora
    this.skyMat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: {
        uZenith: { value: this.currZenith.clone() },
        uHorizon: { value: this.currHorizon.clone() },
        uSunDir: { value: this.currSunPos.clone().normalize() },
        uSunColor: { value: this.currSun.clone() },
        uNight: { value: 0.68 },
        uTime: { value: 0 },
      },
      vertexShader: `
        varying vec3 vWorldDir;
        void main() {
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWorldDir = normalize(position);
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: `
        uniform vec3 uZenith;
        uniform vec3 uHorizon;
        uniform vec3 uSunDir;
        uniform vec3 uSunColor;
        uniform float uNight;
        uniform float uTime;
        varying vec3 vWorldDir;
        void main() {
          float h = clamp(vWorldDir.y, 0.0, 1.0);
          vec3 col = mix(uHorizon, uZenith, pow(h, 0.58));
          // Sun/Moon disk & atmospheric scattering halo
          float sd = max(dot(normalize(vWorldDir), normalize(uSunDir)), 0.0);
          col += uSunColor * pow(sd, 12.0) * 0.28;
          col += uSunColor * smoothstep(0.9965, 0.9992, sd) * 1.4;
          // Subtle northern lights shimmer at night
          if (uNight > 0.45 && vWorldDir.y > 0.14) {
            float wave = sin(vWorldDir.x * 7.5 + uTime * 0.22 + sin(vWorldDir.z * 5.0)) * 0.5 + 0.5;
            float band = smoothstep(0.14, 0.42, vWorldDir.y) * (1.0 - smoothstep(0.45, 0.85, vWorldDir.y));
            vec3 aurora = mix(vec3(0.08, 0.72, 0.55), vec3(0.18, 0.45, 0.85), wave);
            col += aurora * band * wave * (uNight - 0.45) * 0.26;
          }
          gl_FragColor = vec4(col, 1.0);
        }
      `,
    });
    const skyDome = new THREE.Mesh(new THREE.SphereGeometry(420, 32, 20), this.skyMat);
    scene.add(skyDome);

    // Starfield
    const starCount = 1400;
    const starPos = new Float32Array(starCount * 3);
    for (let i = 0; i < starCount; i++) {
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(0.12 + Math.random() * 0.88);
      const r = 390;
      starPos[i * 3] = Math.sin(phi) * Math.cos(theta) * r;
      starPos[i * 3 + 1] = Math.cos(phi) * r;
      starPos[i * 3 + 2] = Math.sin(phi) * Math.sin(theta) * r;
    }
    const starGeo = new THREE.BufferGeometry();
    starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
    const starMat = new THREE.PointsMaterial({
      color: '#e8f1ff',
      size: 1.4,
      transparent: true,
      opacity: 0.65,
      sizeAttenuation: false,
      depthWrite: false,
    });
    this.stars = new THREE.Points(starGeo, starMat);
    scene.add(this.stars);

    // Lighting
    this.hemiLight = new THREE.HemisphereLight('#7c769e', '#3b394c', 0.85);
    scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight('#ffaa66', 2.15);
    this.sunLight.position.copy(this.currSunPos);
    this.sunLight.castShadow = true;
    this.sunLight.shadow.mapSize.set(2048, 2048);
    this.sunLight.shadow.camera.near = 10;
    this.sunLight.shadow.camera.far = 260;
    const d = 88;
    this.sunLight.shadow.camera.left = -d;
    this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d;
    this.sunLight.shadow.camera.bottom = -d;
    this.sunLight.shadow.bias = -0.0005;
    this.sunLight.shadow.normalBias = 0.035;
    scene.add(this.sunLight);
    scene.add(this.sunLight.target);

    // Snowfall particles wrapping around player camera
    this.snowPositions = new Float32Array(this.maxSnow * 3);
    this.snowVelocities = new Float32Array(this.maxSnow * 3);
    for (let i = 0; i < this.maxSnow; i++) {
      this.snowPositions[i * 3] = (Math.random() - 0.5) * 90;
      this.snowPositions[i * 3 + 1] = Math.random() * 34;
      this.snowPositions[i * 3 + 2] = (Math.random() - 0.5) * 90;
      this.snowVelocities[i * 3] = (Math.random() - 0.5) * 0.6;
      this.snowVelocities[i * 3 + 1] = 1.6 + Math.random() * 2.2;
      this.snowVelocities[i * 3 + 2] = (Math.random() - 0.5) * 0.6;
    }
    this.snowGeo = new THREE.BufferGeometry();
    this.snowGeo.setAttribute('position', new THREE.BufferAttribute(this.snowPositions, 3));
    this.snowGeo.setDrawRange(0, this.activeSnowCount);

    const snowMat = new THREE.PointsMaterial({
      map: ProceduralTextures.softParticle(),
      color: '#ffffff',
      size: 0.28,
      transparent: true,
      opacity: 0.85,
      depthWrite: false,
      blending: THREE.NormalBlending,
    });
    this.snowPoints = new THREE.Points(this.snowGeo, snowMat);
    this.snowPoints.frustumCulled = false;
    scene.add(this.snowPoints);

    this.applyPresetInstant(this.currentTime);
  }

  public applyPresetInstant(preset: TimeOfDayPreset): void {
    this.currentTime = preset;
    const p = PALETTES[preset];
    this.currZenith.copy(p.zenith);
    this.currHorizon.copy(p.horizon);
    this.currFog.copy(p.fog);
    this.currSun.copy(p.sunColor);
    this.currHemiSky.copy(p.hemiSky);
    this.currHemiGround.copy(p.hemiGround);
    this.currSunPos.copy(p.sunPos);
    this.nightFactor = p.nightFactor;
    this.sunLight.intensity = p.sunIntensity;
    this.hemiLight.intensity = p.hemiIntensity;
    this.renderer.toneMappingExposure = p.exposure + this.exposureOffset;
    this.syncUniforms();
  }

  public setTimeOfDay(preset: TimeOfDayPreset): void {
    this.currentTime = preset;
  }

  public setWeather(weather: WeatherPreset): void {
    this.currentWeather = weather;
  }

  public setGraphicsTuning(snowCount: number, shadowSize: number, shadowsEnabled: boolean, fogMult: number, expOff: number): void {
    this.activeSnowCount = Math.min(this.maxSnow, Math.max(400, snowCount));
    this.fogMultiplier = fogMult;
    this.exposureOffset = expOff;
    this.sunLight.castShadow = shadowsEnabled;
    if (this.sunLight.shadow.mapSize.x !== shadowSize) {
      this.sunLight.shadow.mapSize.set(shadowSize, shadowSize);
      this.sunLight.shadow.map?.dispose();
      this.sunLight.shadow.map = null;
    }
  }

  public getClockText(): string {
    return PALETTES[this.currentTime].clockText;
  }

  private syncUniforms(): void {
    this.skyMat.uniforms.uZenith.value.copy(this.currZenith);
    this.skyMat.uniforms.uHorizon.value.copy(this.currHorizon);
    this.skyMat.uniforms.uSunDir.value.copy(this.currSunPos).normalize();
    this.skyMat.uniforms.uSunColor.value.copy(this.currSun);
    this.skyMat.uniforms.uNight.value = this.nightFactor;
    this.skyMat.uniforms.uTime.value = this.elapsed;

    this.fog.color.copy(this.currFog);
    this.sunLight.color.copy(this.currSun);
    this.hemiLight.color.copy(this.currHemiSky);
    this.hemiLight.groundColor.copy(this.currHemiGround);
    (this.stars.material as THREE.PointsMaterial).opacity = Math.max(0, (this.nightFactor - 0.35) * 1.35);
    this.scene.background = this.currFog;
  }

  public update(dt: number, focusPos: THREE.Vector3): void {
    this.elapsed += dt;
    const p = PALETTES[this.currentTime];
    const k = Math.min(1, dt * 1.8);

    this.currZenith.lerp(p.zenith, k);
    this.currHorizon.lerp(p.horizon, k);
    this.currFog.lerp(p.fog, k);
    this.currSun.lerp(p.sunColor, k);
    this.currHemiSky.lerp(p.hemiSky, k);
    this.currHemiGround.lerp(p.hemiGround, k);
    this.currSunPos.lerp(p.sunPos, k);
    this.nightFactor += (p.nightFactor - this.nightFactor) * k;
    this.sunLight.intensity += (p.sunIntensity - this.sunLight.intensity) * k;
    this.hemiLight.intensity += (p.hemiIntensity - this.hemiLight.intensity) * k;
    this.renderer.toneMappingExposure += (p.exposure + this.exposureOffset - this.renderer.toneMappingExposure) * k;

    // Weather tuning
    let weatherFogMult = 1.0;
    let snowDensityMult = 0.65;
    let speedMult = 1.0;
    let targetWindX = 1.2 + Math.sin(this.elapsed * 0.17) * 0.6;
    let targetWindZ = 0.5 + Math.cos(this.elapsed * 0.13) * 0.5;
    if (this.currentWeather === 'heavy_snow') {
      weatherFogMult = 1.32;
      snowDensityMult = 1.0;
      speedMult = 1.55;
      targetWindX = 3.2 + Math.sin(this.elapsed * 0.25) * 1.1;
      targetWindZ = 1.4;
    } else if (this.currentWeather === 'fog') {
      weatherFogMult = 2.35;
      snowDensityMult = 0.3;
      speedMult = 0.7;
      targetWindX = 0.4;
      targetWindZ = 0.25;
    } else if (this.currentWeather === 'blizzard') {
      weatherFogMult = 1.95;
      snowDensityMult = 1.0;
      speedMult = 2.4;
      targetWindX = 7.4 + Math.sin(this.elapsed * 0.55) * 2.2;
      targetWindZ = 3.2;
    }
    this.windX += (targetWindX - this.windX) * Math.min(1, dt * 1.5);
    this.windZ += (targetWindZ - this.windZ) * Math.min(1, dt * 1.5);

    this.fog.density = p.fogDensity * weatherFogMult * this.fogMultiplier;

    // Keep shadow frustum locked smoothly near player for crisp shadows everywhere
    this.sunLight.position.set(
      focusPos.x + this.currSunPos.x,
      focusPos.y + Math.max(20, this.currSunPos.y),
      focusPos.z + this.currSunPos.z
    );
    this.sunLight.target.position.set(focusPos.x, focusPos.y, focusPos.z);

    this.syncUniforms();

    // Update snowfall wrapping box around focusPos
    const count = Math.floor(this.activeSnowCount * snowDensityMult);
    this.snowGeo.setDrawRange(0, count);
    const halfBox = 42;
    const height = 30;
    const pos = this.snowPositions;
    const vel = this.snowVelocities;
    for (let i = 0; i < count; i++) {
      const idx = i * 3;
      pos[idx] += (this.windX + vel[idx] + Math.sin(this.elapsed * 1.4 + i) * 0.35) * dt;
      pos[idx + 1] -= vel[idx + 1] * speedMult * dt;
      pos[idx + 2] += (this.windZ + vel[idx + 2] + Math.cos(this.elapsed * 1.2 + i * 0.7) * 0.3) * dt;

      if (pos[idx + 1] < focusPos.y - 4) pos[idx + 1] += height;
      if (pos[idx + 1] > focusPos.y + height - 2) pos[idx + 1] -= height;

      let dx = pos[idx] - focusPos.x;
      if (dx > halfBox) pos[idx] -= halfBox * 2;
      else if (dx < -halfBox) pos[idx] += halfBox * 2;

      let dz = pos[idx + 2] - focusPos.z;
      if (dz > halfBox) pos[idx + 2] -= halfBox * 2;
      else if (dz < -halfBox) pos[idx + 2] += halfBox * 2;
    }
    this.snowGeo.attributes.position.needsUpdate = true;
  }
}
