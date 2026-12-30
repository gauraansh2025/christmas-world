import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import {
  GRAPHICS_PRESETS,
  GameHUDState,
  GamePhase,
  GiftItem,
  GraphicsQuality,
  InteractionPrompt,
  TimeOfDayPreset,
  WeatherPreset,
} from './types';
import { CollisionWorld, getLocationName } from './engine/WorldMath';
import { AtmosphereSystem } from './engine/AtmosphereSystem';
import { buildTerrainAndRoads, WorldLightControl } from './world/TerrainAndRoads';
import { buildHouses, HousesControl } from './world/HousesBuilder';
import { buildLandmarksAndForest, LandmarksControl } from './world/LandmarksBuilder';
import { SnowTracksSystem } from './systems/SnowTracksSystem';
import { PlayerAndSUV } from './entities/PlayerAndSUV';
import { NPCSystem } from './systems/NPCSystem';
import { TrafficSystem } from './systems/TrafficSystem';
import { SantaSystem } from './systems/SantaSystem';
import { ChaiwalaSystem } from './systems/ChaiwalaSystem';
import { AudioEngine } from './audio/AudioEngine';
import { GameUI } from './ui/GameUI';

export class ChristmasGame {
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private composer: EffectComposer | null = null;
  private bloomPass: UnrealBloomPass | null = null;
  private bloomEnabled = true;

  private colliders = new CollisionWorld();
  private atmosphere: AtmosphereSystem;
  private worldLights: WorldLightControl;
  private houses: HousesControl;
  private landmarks: LandmarksControl;
  private tracks: SnowTracksSystem;
  private playerAndSUV: PlayerAndSUV;
  private npcs: NPCSystem;
  private traffic: TrafficSystem;
  private santa: SantaSystem;
  private chaiwala: ChaiwalaSystem;
  private audio = new AudioEngine();
  private ui: GameUI;

  private phase: GamePhase = 'menu';
  private graphics: GraphicsQuality = 'high';
  private gifts: GiftItem[] = [];
  private chaiCount = 0;
  private santaModal: { open: boolean; gift: GiftItem | null } = { open: false, gift: null };
  private chaiToast: { open: boolean; timeLeft: number } = { open: false, timeLeft: 0 };
  private npcCheerText: string | null = null;
  private npcCheerTimer = 0;

  // Camera orbit state
  private camYaw = 0;
  private camPitch = 0.24;
  private camDist = 6.8;
  private isDragging = false;
  private lastMouseX = 0;
  private lastMouseY = 0;
  private menuOrbitAngle = 0.45;
  private currCamPos = new THREE.Vector3(0, 12, 34);
  private currLookAt = new THREE.Vector3(0, 4, 0);

  // Input state
  private keys = new Set<string>();
  private jumpQueued = false;
  private elapsed = 0;
  private lastFrame = 0;
  private fpsAccum = 0;
  private fpsFrames = 0;
  private fpsValue = 60;
  private rafId = 0;
  private footstepCooldown = 0;

  constructor(private canvas: HTMLCanvasElement, uiLayer: HTMLElement) {
    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      powerPreference: 'high-performance',
    });
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.1;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(58, window.innerWidth / window.innerHeight, 0.2, 520);

    // Optional Bloom Post-Processing
    try {
      this.composer = new EffectComposer(this.renderer);
      this.composer.addPass(new RenderPass(this.scene, this.camera));
      this.bloomPass = new UnrealBloomPass(
        new THREE.Vector2(window.innerWidth, window.innerHeight),
        0.34,
        0.65,
        0.84
      );
      this.composer.addPass(this.bloomPass);
    } catch {
      this.composer = null;
      this.bloomEnabled = false;
    }

    // Core Systems
    this.atmosphere = new AtmosphereSystem(this.scene, this.renderer);
    this.worldLights = buildTerrainAndRoads(this.scene, this.colliders);
    this.houses = buildHouses(this.scene, this.colliders);
    this.landmarks = buildLandmarksAndForest(this.scene, this.colliders);
    this.tracks = new SnowTracksSystem(this.scene);
    this.playerAndSUV = new PlayerAndSUV(this.scene, this.colliders, this.tracks);
    this.npcs = new NPCSystem(this.scene, this.colliders);
    this.traffic = new TrafficSystem(this.scene, this.worldLights.trafficLights);

    this.santa = new SantaSystem(
      this.scene,
      this.colliders,
      this.npcs,
      (gift) => {
        this.gifts = [gift, ...this.gifts];
        this.santaModal = { open: true, gift };
        this.audio.playBells();
        this.audio.speakLine(
          'Ho Ho Ho! Merry Christmas! This special gift is for you. Have a wonderful Christmas!',
          0.72,
          0.9
        );
      },
      () => this.audio.playBells()
    );

    this.chaiwala = new ChaiwalaSystem(
      this.scene,
      this.colliders,
      () => {
        this.chaiCount++;
        this.chaiToast = { open: true, timeLeft: 4.5 };
        this.audio.playBells();
      },
      () => {
        this.audio.playChaiPour();
        this.audio.speakLine('Aaiye! Garma garam chai piijiye!', 0.95, 0.98);
      }
    );

    // UI
    this.ui = new GameUI(uiLayer, {
      onPlay: () => {
        this.audio.unlock();
        this.phase = 'playing';
        this.audio.playBells();
      },
      onResume: () => {
        this.phase = 'playing';
      },
      onRestartMenu: () => {
        this.phase = 'menu';
      },
      onSetGraphics: (q) => this.applyGraphics(q),
      onSetTime: (t: TimeOfDayPreset) => this.atmosphere.setTimeOfDay(t),
      onSetWeather: (w: WeatherPreset) => this.atmosphere.setWeather(w),
      onSetAudio: (a) => this.audio.applySettings(a),
      onImportPlayer: (f) => {
        void this.playerAndSUV.importPlayerFile(f);
      },
      onImportSUV: (f) => {
        void this.playerAndSUV.importSUVFile(f);
      },
      onCloseSantaModal: () => {
        this.santaModal = { open: false, gift: null };
        this.santa.resetForNextGift();
      },
      onTogglePause: () => this.togglePause(),
    });

    this.applyGraphics('high');
    this.bindInputs();

    // Expose read-only hook for automated browser inspection & testing
    (window as unknown as Record<string, unknown>).__CW__ = {
      getState: () => this.buildHUDState(),
      setTime: (t: TimeOfDayPreset) => this.atmosphere.setTimeOfDay(t),
      setWeather: (w: WeatherPreset) => this.atmosphere.setWeather(w),
      teleport: (x: number, z: number) => {
        if (this.playerAndSUV.inVehicle) {
          this.playerAndSUV.suvPos.set(x, 0.2, z);
          this.playerAndSUV.playerPos.set(x, 0.2, z);
        } else {
          this.playerAndSUV.playerPos.set(x, 0.2, z);
        }
      },
      triggerChai: () => this.chaiwala.startServing(),
    };

    this.lastFrame = performance.now();
    this.rafId = requestAnimationFrame((now) => this.loop(now));
  }

  private applyGraphics(quality: GraphicsQuality): void {
    this.graphics = quality;
    const cfg = GRAPHICS_PRESETS[quality];
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, cfg.pixelRatio));
    this.renderer.shadowMap.enabled = cfg.shadowsEnabled;
    this.renderer.shadowMap.type = cfg.shadowType === 'pcfsoft' ? THREE.PCFSoftShadowMap : THREE.BasicShadowMap;
    this.camera.far = cfg.viewDistance;
    this.camera.updateProjectionMatrix();

    this.bloomEnabled = cfg.bloomEnabled && this.composer !== null;
    if (this.bloomPass) this.bloomPass.strength = cfg.bloomStrength;

    this.atmosphere.setGraphicsTuning(
      cfg.snowParticleCount,
      cfg.shadowMapSize,
      cfg.shadowsEnabled,
      cfg.fogMultiplier,
      cfg.exposureOffset
    );
    this.landmarks.setTreeDensity(cfg.treeDensity);
    this.npcs.setActiveCount(cfg.npcCount);
    this.traffic.setActiveCount(cfg.trafficCount);
  }

  private togglePause(): void {
    if (this.santaModal.open) return;
    if (this.ui.hasOpenDrawer()) {
      this.ui.closeDrawers();
      return;
    }
    if (this.phase === 'playing') this.phase = 'paused';
    else if (this.phase === 'paused') this.phase = 'playing';
  }

  private bindInputs(): void {
    window.addEventListener('resize', () => {
      const w = window.innerWidth;
      const h = window.innerHeight;
      this.camera.aspect = w / h;
      this.camera.updateProjectionMatrix();
      this.renderer.setSize(w, h);
      this.composer?.setSize(w, h);
      this.bloomPass?.resolution.set(w, h);
    });

    window.addEventListener('keydown', (e) => {
      const code = e.code;
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(code)) {
        if (this.phase === 'playing') e.preventDefault();
      }
      this.keys.add(code);

      if (code === 'Escape') {
        this.togglePause();
        return;
      }
      if (this.phase !== 'playing') return;

      this.audio.unlock();
      if (code === 'Space' && !this.playerAndSUV.inVehicle) this.jumpQueued = true;
      if (code === 'KeyF') {
        this.playerAndSUV.toggleVehicle();
      }
      if (code === 'KeyL' && this.playerAndSUV.inVehicle) {
        this.playerAndSUV.toggleHeadlights();
      }
      if (code === 'KeyE') {
        if (!this.playerAndSUV.inVehicle && this.chaiwala.isPlayerNear(this.playerAndSUV.playerPos)) {
          this.chaiwala.startServing();
        } else if (this.playerAndSUV.distanceToSUV() < 4.2 || this.playerAndSUV.inVehicle) {
          this.playerAndSUV.toggleVehicle();
        }
      }
      if (code === 'KeyI') this.ui.toggleDrawer('inventory');
      if (code === 'KeyM') this.ui.toggleDrawer('map');
      if (code === 'KeyO') this.ui.toggleDrawer('settings');
    });

    window.addEventListener('keyup', (e) => this.keys.delete(e.code));

    this.canvas.addEventListener('mousedown', (e) => {
      if (this.phase !== 'playing') return;
      this.audio.unlock();
      this.isDragging = true;
      this.lastMouseX = e.clientX;
      this.lastMouseY = e.clientY;
    });
    window.addEventListener('mouseup', () => (this.isDragging = false));
    window.addEventListener('mousemove', (e) => {
      if (!this.isDragging || this.phase !== 'playing') return;
      const dx = e.clientX - this.lastMouseX;
      const dy = e.clientY - this.lastMouseY;
      this.lastMouseX = e.clientX;
      this.lastMouseY = e.clientY;
      this.camYaw -= dx * 0.0065;
      this.camPitch = THREE.MathUtils.clamp(this.camPitch + dy * 0.0045, 0.04, 0.92);
    });
    this.canvas.addEventListener(
      'wheel',
      (e) => {
        if (this.phase !== 'playing') return;
        this.camDist = THREE.MathUtils.clamp(this.camDist + e.deltaY * 0.006, 3.8, 16.0);
      },
      { passive: true }
    );
  }

  private getCurrentPrompt(): InteractionPrompt | null {
    if (this.phase !== 'playing') return null;
    if (this.playerAndSUV.inVehicle) return null;
    if (this.chaiwala.isPlayerNear(this.playerAndSUV.playerPos) && !this.chaiwala.isServing) {
      return {
        key: 'E',
        label: 'PRESS E TO DRINK CHAI',
        sublabel: 'Free Hot Masala Chai · ₹0',
      };
    }
    if (this.playerAndSUV.distanceToSUV() < 4.2) {
      return {
        key: 'F',
        label: 'DRIVE YOUR SUV',
        sublabel: 'Enter vehicle',
      };
    }
    return null;
  }

  private buildHUDState(): GameHUDState {
    const focus = this.playerAndSUV.getFocusPosition();
    const speedKmh = this.playerAndSUV.suvSpeed * 3.6;
    let gear = 'P';
    if (this.playerAndSUV.inVehicle) {
      if (this.playerAndSUV.suvSpeed < -0.2) gear = 'R';
      else if (Math.abs(this.playerAndSUV.suvSpeed) < 0.25) gear = 'N';
      else if (Math.abs(speedKmh) < 18) gear = '1';
      else if (Math.abs(speedKmh) < 36) gear = '2';
      else if (Math.abs(speedKmh) < 55) gear = '3';
      else gear = '4';
    }

    return {
      phase: this.phase,
      inVehicle: this.playerAndSUV.inVehicle,
      speedKmh,
      gear,
      rpmRatio: Math.min(1, Math.abs(speedKmh) / 76),
      headlightsOn: this.playerAndSUV.headlightsOn,
      brakeLightsOn: this.playerAndSUV.brakeLightsOn,
      reverseOn: this.playerAndSUV.reverseOn,
      locationName: getLocationName(focus.x, focus.z),
      timeOfDay: this.atmosphere.currentTime,
      weather: this.atmosphere.currentWeather,
      clockText: this.atmosphere.getClockText(),
      playerX: this.playerAndSUV.playerPos.x,
      playerZ: this.playerAndSUV.playerPos.z,
      playerYaw: this.playerAndSUV.playerYaw,
      suvX: this.playerAndSUV.suvPos.x,
      suvZ: this.playerAndSUV.suvPos.z,
      suvYaw: this.playerAndSUV.suvYaw,
      santaX: this.santa.pos.x,
      santaZ: this.santa.pos.z,
      santaState: this.santa.getStateLabel(),
      prompt: this.getCurrentPrompt(),
      gifts: this.gifts,
      chaiCount: this.chaiCount,
      playerModelStatus: this.playerAndSUV.playerModelStatus,
      suvModelStatus: this.playerAndSUV.suvModelStatus,
      santaSpeech: this.santa.speech || this.npcCheerText,
      chaiwalaSpeech: this.chaiwala.speech,
      santaModal: this.santaModal,
      chaiToast: this.chaiToast,
      fps: this.fpsValue,
      isBusyInteraction: this.chaiwala.isServing || this.santa.state === 'giving_player',
      vehicleControlsHint: this.playerAndSUV.inVehicle,
    };
  }

  private loop(now: number): void {
    const rawDt = (now - this.lastFrame) / 1000;
    this.lastFrame = now;
    const dt = Math.min(0.05, Math.max(0.001, rawDt));
    this.elapsed += dt;

    // FPS tracking
    this.fpsAccum += dt;
    this.fpsFrames++;
    if (this.fpsAccum >= 0.5) {
      this.fpsValue = Math.round(this.fpsFrames / this.fpsAccum);
      this.fpsAccum = 0;
      this.fpsFrames = 0;
    }

    if (this.chaiToast.open) {
      this.chaiToast.timeLeft -= dt;
      if (this.chaiToast.timeLeft <= 0) this.chaiToast = { open: false, timeLeft: 0 };
    }
    if (this.npcCheerTimer > 0) {
      this.npcCheerTimer -= dt;
      if (this.npcCheerTimer <= 0) this.npcCheerText = null;
    }
    this.footstepCooldown = Math.max(0, this.footstepCooldown - dt);

    const simulateWorld = this.phase === 'menu' || this.phase === 'playing';
    const freezePlayer = this.phase !== 'playing' || this.santaModal.open || this.chaiwala.isServing || this.ui.hasOpenDrawer();

    if (simulateWorld) {
      const fwd = (this.keys.has('KeyW') || this.keys.has('ArrowUp') ? 1 : 0) - (this.keys.has('KeyS') || this.keys.has('ArrowDown') ? 1 : 0);
      const right = (this.keys.has('KeyD') || this.keys.has('ArrowRight') ? 1 : 0) - (this.keys.has('KeyA') || this.keys.has('ArrowLeft') ? 1 : 0);

      const { footstepped } = this.playerAndSUV.update(
        dt,
        {
          fwd,
          right,
          sprint: this.keys.has('ShiftLeft') || this.keys.has('ShiftRight'),
          jump: this.jumpQueued,
          brake: this.keys.has('Space'),
        },
        this.camYaw,
        this.atmosphere.nightFactor,
        freezePlayer
      );
      this.jumpQueued = false;

      if (footstepped && this.footstepCooldown <= 0) {
        this.audio.playSnowFootstep();
        this.footstepCooldown = 0.28;
      }

      const focus = this.playerAndSUV.getFocusPosition();
      this.npcs.update(dt, this.playerAndSUV.playerPos);
      this.traffic.update(dt, this.playerAndSUV.playerPos, this.playerAndSUV.suvPos, this.atmosphere.nightFactor);

      const { npcSpeech } = this.santa.update(
        dt,
        this.playerAndSUV.playerPos,
        this.playerAndSUV.inVehicle,
        this.santaModal.open || this.chaiwala.isServing
      );
      if (npcSpeech && !this.npcCheerText) {
        this.npcCheerText = npcSpeech;
        this.npcCheerTimer = 2.8;
      }

      this.chaiwala.update(dt, this.atmosphere.nightFactor);
      this.houses.update(dt, this.elapsed, this.atmosphere.nightFactor);
      this.landmarks.update(this.elapsed, this.atmosphere.nightFactor);
      this.worldLights.nightFactorUpdate(this.atmosphere.nightFactor, this.elapsed);
      this.atmosphere.update(dt, focus);

      // Music zones: Central Square & Christmas Market
      const nearMusic = Math.hypot(focus.x, focus.z) < 32 || Math.hypot(focus.x + 56, focus.z) < 28;
      this.audio.update(
        dt,
        Math.hypot(this.atmosphere.windX, this.atmosphere.windZ),
        this.playerAndSUV.inVehicle,
        this.playerAndSUV.suvSpeed,
        nearMusic && this.phase === 'playing'
      );

      // Smooth Camera Update
      if (this.phase === 'menu') {
        this.menuOrbitAngle += dt * 0.14;
        const rad = 32;
        this.camera.position.set(
          Math.cos(this.menuOrbitAngle) * rad,
          12.5 + Math.sin(this.menuOrbitAngle * 0.6) * 2.2,
          Math.sin(this.menuOrbitAngle) * rad
        );
        this.camera.lookAt(0, 5.2, 0);
      } else {
        // Gentle chase auto-align behind SUV while driving and not dragging mouse
        if (this.playerAndSUV.inVehicle && !this.isDragging && Math.abs(this.playerAndSUV.suvSpeed) > 1.2) {
          const desiredYaw = this.playerAndSUV.suvYaw + Math.PI;
          let diff = desiredYaw - this.camYaw;
          while (diff > Math.PI) diff -= Math.PI * 2;
          while (diff < -Math.PI) diff += Math.PI * 2;
          this.camYaw += diff * Math.min(1, dt * 2.8);
        }

        const targetOffsetY = this.playerAndSUV.inVehicle ? 1.8 : 1.55;
        const targetDist = this.playerAndSUV.inVehicle ? Math.max(7.2, this.camDist + 1.8) : this.camDist;
        const desiredCamX = focus.x + Math.sin(this.camYaw) * Math.cos(this.camPitch) * targetDist;
        const desiredCamY = focus.y + targetOffsetY + Math.sin(this.camPitch) * targetDist;
        const desiredCamZ = focus.z + Math.cos(this.camYaw) * Math.cos(this.camPitch) * targetDist;

        const safe = this.colliders.resolveCameraRay(
          focus.x,
          focus.y + targetOffsetY,
          focus.z,
          desiredCamX,
          desiredCamY,
          desiredCamZ
        );
        this.currCamPos.lerp(new THREE.Vector3(safe.x, safe.y, safe.z), Math.min(1, dt * 9));
        this.currLookAt.lerp(new THREE.Vector3(focus.x, focus.y + targetOffsetY * 0.9, focus.z), Math.min(1, dt * 11));
        this.camera.position.copy(this.currCamPos);
        this.camera.lookAt(this.currLookAt);
      }
    }

    // Render frame
    if (this.bloomEnabled && this.composer) {
      this.composer.render();
    } else {
      this.renderer.render(this.scene, this.camera);
    }

    this.ui.render(this.buildHUDState());
    this.rafId = requestAnimationFrame((t) => this.loop(t));
  }

  public dispose(): void {
    cancelAnimationFrame(this.rafId);
  }
}
