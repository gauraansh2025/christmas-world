import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { FBXLoader } from 'three/examples/jsm/loaders/FBXLoader.js';
import { OBJLoader } from 'three/examples/jsm/loaders/OBJLoader.js';

export interface LoadedCharacterAsset {
  root: THREE.Group;
  mixer: THREE.AnimationMixer | null;
  clips: Record<string, THREE.AnimationAction>;
  isCustomAsset: boolean;
  label: string;
}

export interface LoadedSUVAsset {
  root: THREE.Group;
  bodyGroup: THREE.Group;
  wheels: Array<{ obj: THREE.Object3D; isFront: boolean }>;
  headlights: THREE.MeshStandardMaterial[];
  brakeLights: THREE.MeshStandardMaterial[];
  reverseLights: THREE.MeshStandardMaterial[];
  spotLeft: THREE.SpotLight;
  spotRight: THREE.SpotLight;
  isCustomAsset: boolean;
  label: string;
}

function normalizeModel(obj: THREE.Object3D, targetMaxDim: number, isCharacter: boolean): THREE.Group {
  const wrapper = new THREE.Group();
  wrapper.add(obj);

  obj.traverse((child) => {
    if ((child as THREE.Mesh).isMesh) {
      const mesh = child as THREE.Mesh;
      mesh.castShadow = true;
      mesh.receiveShadow = true;
    }
  });

  const box = new THREE.Box3().setFromObject(obj);
  const size = new THREE.Vector3();
  const center = new THREE.Vector3();
  box.getSize(size);
  box.getCenter(center);

  const refDim = isCharacter ? Math.max(0.01, size.y) : Math.max(0.01, size.z, size.x);
  const scale = targetMaxDim / refDim;
  obj.scale.multiplyScalar(scale);

  // Recompute after scale so bottom sits precisely at y = 0 and centered on XZ
  wrapper.updateMatrixWorld(true);
  const scaledBox = new THREE.Box3().setFromObject(obj);
  const scaledCenter = new THREE.Vector3();
  scaledBox.getCenter(scaledCenter);

  obj.position.x -= scaledCenter.x;
  obj.position.z -= scaledCenter.z;
  obj.position.y -= scaledBox.min.y;

  // If SUV appears oriented along X instead of Z, rotate 90° so forward = +Z
  if (!isCharacter) {
    const sSize = new THREE.Vector3();
    scaledBox.getSize(sSize);
    if (sSize.x > sSize.z * 1.15) {
      obj.rotation.y += Math.PI / 2;
      wrapper.updateMatrixWorld(true);
      const rBox = new THREE.Box3().setFromObject(obj);
      const rc = new THREE.Vector3();
      rBox.getCenter(rc);
      obj.position.x -= rc.x;
      obj.position.z -= rc.z;
      obj.position.y -= rBox.min.y;
    }
  }

  return wrapper;
}

async function loadRawObject(url: string, ext: string): Promise<{ object: THREE.Object3D; animations: THREE.AnimationClip[] }> {
  const lower = ext.toLowerCase();
  if (lower === 'glb' || lower === 'gltf') {
    const loader = new GLTFLoader();
    const gltf = await loader.loadAsync(url);
    return { object: gltf.scene, animations: gltf.animations || [] };
  }
  if (lower === 'fbx') {
    const loader = new FBXLoader();
    const fbx = await loader.loadAsync(url);
    return { object: fbx, animations: fbx.animations || [] };
  }
  if (lower === 'obj') {
    const loader = new OBJLoader();
    const obj = await loader.loadAsync(url);
    return { object: obj, animations: [] };
  }
  throw new Error(`Unsupported 3D format: .${ext}`);
}

export class ModelImporter {
  /** Probe public/models/<base>.(glb|gltf|fbx|obj) silently */
  public static async tryAutoLoad(baseName: 'player' | 'suv'): Promise<{ object: THREE.Object3D; animations: THREE.AnimationClip[]; label: string } | null> {
    const exts = ['glb', 'gltf', 'fbx', 'obj'];
    for (const ext of exts) {
      const url = `./models/${baseName}.${ext}`;
      try {
        const res = await fetch(url, { method: 'HEAD' });
        if (res.ok) {
          const contentType = res.headers.get('content-type') || '';
          if (contentType.includes('text/html')) continue;
          const loaded = await loadRawObject(url, ext);
          return { ...loaded, label: `${baseName}.${ext}` };
        }
      } catch {
        // Not present — continue silently
      }
    }
    return null;
  }

  public static async loadFromFile(file: File): Promise<{ object: THREE.Object3D; animations: THREE.AnimationClip[]; label: string }> {
    const parts = file.name.split('.');
    const ext = parts.length > 1 ? parts[parts.length - 1] : 'glb';
    const blobUrl = URL.createObjectURL(file);
    try {
      const loaded = await loadRawObject(blobUrl, ext);
      return { ...loaded, label: file.name };
    } finally {
      URL.revokeObjectURL(blobUrl);
    }
  }

  public static wrapCharacterAsset(
    object: THREE.Object3D,
    animations: THREE.AnimationClip[],
    label: string,
    isCustomAsset: boolean
  ): LoadedCharacterAsset {
    const root = normalizeModel(object, 1.78, true);
    let mixer: THREE.AnimationMixer | null = null;
    const clips: Record<string, THREE.AnimationAction> = {};

    if (animations.length > 0) {
      mixer = new THREE.AnimationMixer(object);
      for (const clip of animations) {
        const name = clip.name.toLowerCase();
        const action = mixer.clipAction(clip);
        if (name.includes('idle') || name.includes('stand')) clips.idle = action;
        else if (name.includes('run') || name.includes('sprint')) clips.run = action;
        else if (name.includes('walk')) clips.walk = action;
        else if (name.includes('jump')) clips.jump = action;
        else if (name.includes('wave') || name.includes('greet')) clips.wave = action;
      }
      if (!clips.idle && animations[0]) clips.idle = mixer.clipAction(animations[0]);
      if (clips.idle) clips.idle.play();
    }

    return { root, mixer, clips, isCustomAsset, label };
  }

  public static wrapSUVAsset(object: THREE.Object3D, label: string, isCustomAsset: boolean): LoadedSUVAsset {
    const root = new THREE.Group();
    const bodyGroup = normalizeModel(object, 4.65, false);
    root.add(bodyGroup);

    // Auto-detect wheel meshes for rotation/steering
    const wheels: Array<{ obj: THREE.Object3D; isFront: boolean }> = [];
    bodyGroup.traverse((child) => {
      const nm = child.name.toLowerCase();
      if (nm.includes('wheel') || nm.includes('tyre') || nm.includes('tire') || nm.includes('rim')) {
        if (child.parent && !child.parent.name.toLowerCase().includes('wheel')) {
          const wp = new THREE.Vector3();
          child.getWorldPosition(wp);
          wheels.push({ obj: child, isFront: wp.z > 0.2 || nm.includes('front') || nm.includes('fl') || nm.includes('fr') });
        }
      }
    });

    // Attach crisp functional headlights, brake lights, reverse lights & spotlight cones
    const hlMatL = new THREE.MeshStandardMaterial({ color: '#fff8e0', emissive: '#ffebba', emissiveIntensity: 3.0 });
    const hlMatR = hlMatL.clone();
    const blMatL = new THREE.MeshStandardMaterial({ color: '#ff2b2b', emissive: '#cc1414', emissiveIntensity: 0.9 });
    const blMatR = blMatL.clone();
    const rlMatL = new THREE.MeshStandardMaterial({ color: '#eef4ff', emissive: '#ffffff', emissiveIntensity: 0.0 });
    const rlMatR = rlMatL.clone();

    const addLightMesh = (x: number, y: number, z: number, mat: THREE.MeshStandardMaterial, sx = 0.34, sy = 0.16) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, 0.08), mat);
      m.position.set(x, y, z);
      bodyGroup.add(m);
    };

    if (!isCustomAsset) {
      // Positioned snugly on the SUV shell
      addLightMesh(0.72, 0.94, 2.29, hlMatL);
      addLightMesh(-0.72, 0.94, 2.29, hlMatR);
      addLightMesh(0.74, 1.04, -2.28, blMatL);
      addLightMesh(-0.74, 1.04, -2.28, blMatR);
      addLightMesh(0.56, 0.88, -2.28, rlMatL, 0.2, 0.11);
      addLightMesh(-0.56, 0.88, -2.28, rlMatR, 0.2, 0.11);
    }

    const spotLeft = new THREE.SpotLight('#fff3d4', 32, 48, Math.PI / 5, 0.55, 1.2);
    spotLeft.position.set(0.72, 0.96, 2.35);
    const targetL = new THREE.Object3D();
    targetL.position.set(0.72, 0.1, 18);
    root.add(targetL);
    spotLeft.target = targetL;
    root.add(spotLeft);

    const spotRight = new THREE.SpotLight('#fff3d4', 32, 48, Math.PI / 5, 0.55, 1.2);
    spotRight.position.set(-0.72, 0.96, 2.35);
    const targetR = new THREE.Object3D();
    targetR.position.set(-0.72, 0.1, 18);
    root.add(targetR);
    spotRight.target = targetR;
    root.add(spotRight);

    return {
      root,
      bodyGroup,
      wheels,
      headlights: [hlMatL, hlMatR],
      brakeLights: [blMatL, blMatR],
      reverseLights: [rlMatL, rlMatR],
      spotLeft,
      spotRight,
      isCustomAsset,
      label,
    };
  }
}
