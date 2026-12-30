export type GraphicsQuality = 'low' | 'medium' | 'high' | 'ultra';
export type TimeOfDayPreset = 'morning' | 'afternoon' | 'sunset' | 'night';
export type WeatherPreset = 'light_snow' | 'heavy_snow' | 'fog' | 'blizzard';
export type GamePhase = 'menu' | 'playing' | 'paused';

export interface GraphicsConfig {
  quality: GraphicsQuality;
  pixelRatio: number;
  shadowMapSize: number;
  shadowsEnabled: boolean;
  shadowType: 'basic' | 'pcfsoft';
  bloomEnabled: boolean;
  bloomStrength: number;
  snowParticleCount: number;
  treeDensity: number;
  npcCount: number;
  trafficCount: number;
  fogMultiplier: number;
  exposureOffset: number;
  viewDistance: number;
}

export const GRAPHICS_PRESETS: Record<GraphicsQuality, GraphicsConfig> = {
  low: {
    quality: 'low',
    pixelRatio: 1.0,
    shadowMapSize: 512,
    shadowsEnabled: true,
    shadowType: 'basic',
    bloomEnabled: false,
    bloomStrength: 0,
    snowParticleCount: 1600,
    treeDensity: 0.55,
    npcCount: 14,
    trafficCount: 6,
    fogMultiplier: 1.25,
    exposureOffset: 0,
    viewDistance: 280,
  },
  medium: {
    quality: 'medium',
    pixelRatio: 1.25,
    shadowMapSize: 1024,
    shadowsEnabled: true,
    shadowType: 'pcfsoft',
    bloomEnabled: true,
    bloomStrength: 0.25,
    snowParticleCount: 3200,
    treeDensity: 0.78,
    npcCount: 22,
    trafficCount: 10,
    fogMultiplier: 1.05,
    exposureOffset: 0,
    viewDistance: 360,
  },
  high: {
    quality: 'high',
    pixelRatio: 1.5,
    shadowMapSize: 2048,
    shadowsEnabled: true,
    shadowType: 'pcfsoft',
    bloomEnabled: true,
    bloomStrength: 0.38,
    snowParticleCount: 5200,
    treeDensity: 1.0,
    npcCount: 30,
    trafficCount: 14,
    fogMultiplier: 0.95,
    exposureOffset: 0.04,
    viewDistance: 460,
  },
  ultra: {
    quality: 'ultra',
    pixelRatio: 2.0,
    shadowMapSize: 2048,
    shadowsEnabled: true,
    shadowType: 'pcfsoft',
    bloomEnabled: true,
    bloomStrength: 0.5,
    snowParticleCount: 7800,
    treeDensity: 1.25,
    npcCount: 36,
    trafficCount: 16,
    fogMultiplier: 0.85,
    exposureOffset: 0.08,
    viewDistance: 520,
  },
};

export interface AudioSettings {
  master: number;
  music: number;
  sfx: number;
  ambience: number;
  muted: boolean;
}

export interface GiftItem {
  id: string;
  name: string;
  description: string;
  from: string;
  receivedAt: string;
  rarity: 'Festive' | 'Golden' | 'Legendary';
  icon: 'gift' | 'chai' | 'star' | 'bell';
}

export interface InteractionPrompt {
  key: string;
  label: string;
  sublabel?: string;
}

export interface GameHUDState {
  phase: GamePhase;
  inVehicle: boolean;
  speedKmh: number;
  gear: string;
  rpmRatio: number;
  headlightsOn: boolean;
  brakeLightsOn: boolean;
  reverseOn: boolean;
  locationName: string;
  timeOfDay: TimeOfDayPreset;
  weather: WeatherPreset;
  clockText: string;
  playerX: number;
  playerZ: number;
  playerYaw: number;
  suvX: number;
  suvZ: number;
  suvYaw: number;
  santaX: number;
  santaZ: number;
  santaState: string;
  prompt: InteractionPrompt | null;
  gifts: GiftItem[];
  chaiCount: number;
  playerModelStatus: string;
  suvModelStatus: string;
  santaSpeech: string | null;
  chaiwalaSpeech: string | null;
  santaModal: { open: boolean; gift: GiftItem | null };
  chaiToast: { open: boolean; timeLeft: number };
  fps: number;
  isBusyInteraction: boolean;
  vehicleControlsHint: boolean;
}

export interface AABBCollider {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  minZ: number;
  maxZ: number;
  tag?: string;
  blocksCamera?: boolean;
  blocksNPC?: boolean;
}

export interface MapMarker {
  id: string;
  name: string;
  x: number;
  z: number;
  category: 'landmark' | 'house' | 'shop' | 'nature' | 'parking';
}

export const WORLD_CONFIG = {
  size: 460,
  halfSize: 230,
  playableLimit: 192,
  roadCoords: [-80, -32, 32, 80] as readonly number[],
  roadWidth: 10.0,
  roadHalfWidth: 5.0,
  laneOffset: 2.5,
  sidewalkWidth: 3.0,
  sidewalkCenterOffset: 6.5, // road edge 5.0 + half sidewalk 1.5
  roadY: 0.03,
  sidewalkY: 0.14,
  lakeCenterX: 142,
  lakeCenterZ: 18,
  lakeRadiusX: 38,
  lakeRadiusZ: 56,
  lakeWaterY: -0.22,
  coveCenterX: 100,
  coveCenterZ: 32,
  bridgeMinX: 89,
  bridgeMaxX: 115,
  mountainPeakX: 0,
  mountainPeakZ: -146,
  mountainHeight: 15.5,
  chaiwalaPos: { x: 48, z: 14 },
  treeCenter: { x: 0, z: 0 },
  playerSpawn: { x: 0, z: 22, yaw: Math.PI }, // faces North (-Z) directly toward Giant Tree
  suvSpawn: { x: 14, z: 24.5, yaw: -Math.PI / 2 }, // parked right in South Plaza parking bay
};

export const MAP_MARKERS: MapMarker[] = [
  { id: 'square', name: 'Town Square & Giant Tree', x: 0, z: 0, category: 'landmark' },
  { id: 'market', name: 'Christmas Market', x: -56, z: 0, category: 'shop' },
  { id: 'chaiwala', name: 'Chaiwala Tea Stall (Free)', x: 48, z: 14, category: 'shop' },
  { id: 'lake', name: 'Frozen Lake & Pier', x: 138, z: 22, category: 'nature' },
  { id: 'bridge', name: 'Christmas Bridge', x: 102, z: 32, category: 'landmark' },
  { id: 'mountain', name: 'Mountain Viewpoint', x: 0, z: -146, category: 'landmark' },
  { id: 'forest', name: 'Whispering Pine Forest', x: -128, z: 25, category: 'nature' },
  { id: 'garden', name: 'Winter Gazebo Garden', x: 4, z: 56, category: 'nature' },
  { id: 'parking', name: 'Central Parking Lot', x: -13, z: 54, category: 'parking' },
  { id: 'chalet', name: 'Alpine Chalet (Interior)', x: 0, z: -56, category: 'house' },
  { id: 'cabin', name: 'Nordic Cabin (Interior)', x: -56, z: -56, category: 'house' },
  { id: 'cottage', name: 'Stone Cottage (Interior)', x: 56, z: -56, category: 'house' },
];
