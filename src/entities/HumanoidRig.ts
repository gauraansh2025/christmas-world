import * as THREE from 'three';

export interface HumanoidParts {
  root: THREE.Group;
  body: THREE.Group;
  head: THREE.Group;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  leftLeg: THREE.Group;
  rightLeg: THREE.Group;
  handMountR: THREE.Group;
}

export interface HumanoidStyle {
  coatColor: string;
  pantsColor: string;
  skinColor?: string;
  hairColor?: string;
  bootColor?: string;
  hatColor?: string;
  scarfColor?: string;
  isSanta?: boolean;
  isChaiwala?: boolean;
  isChild?: boolean;
  scale?: number;
}

/** Articulated winter humanoid rig for Player Slot, NPCs, Santa Claus, and Chaiwala */
export function buildHumanoidRig(style: HumanoidStyle): HumanoidParts {
  const root = new THREE.Group();
  const s = style.scale ?? (style.isChild ? 0.72 : 1.0);
  const body = new THREE.Group();
  root.add(body);

  const skinMat = new THREE.MeshStandardMaterial({ color: style.skinColor ?? '#d8a98a', roughness: 0.65 });
  const coatMat = new THREE.MeshStandardMaterial({ color: style.coatColor, roughness: 0.78 });
  const pantsMat = new THREE.MeshStandardMaterial({ color: style.pantsColor, roughness: 0.85 });
  const bootMat = new THREE.MeshStandardMaterial({ color: style.bootColor ?? '#261e1b', roughness: 0.6 });
  const furMat = new THREE.MeshStandardMaterial({ color: '#f5f2ed', roughness: 0.94 });

  // Torso
  const torsoH = style.isSanta ? 0.66 : 0.62;
  const torsoW = style.isSanta ? 0.56 : 0.44;
  const torsoD = style.isSanta ? 0.44 : 0.28;
  const torso = new THREE.Mesh(new THREE.BoxGeometry(torsoW, torsoH, torsoD), coatMat);
  torso.position.y = 1.12;
  torso.castShadow = true;
  torso.receiveShadow = true;
  body.add(torso);

  // Coat skirt/hem
  const hem = new THREE.Mesh(new THREE.CylinderGeometry(torsoW * 0.58, torsoW * 0.72, 0.28, 10), coatMat);
  hem.position.y = 0.78;
  hem.castShadow = true;
  body.add(hem);

  if (style.isSanta) {
    // Jolly white fur trim & black belt with gold buckle
    const trim = new THREE.Mesh(new THREE.CylinderGeometry(0.39, 0.43, 0.1, 12), furMat);
    trim.position.y = 0.68;
    body.add(trim);
    const vTrim = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.66, 0.06), furMat);
    vTrim.position.set(0, 1.08, torsoD * 0.5);
    body.add(vTrim);
    const belt = new THREE.Mesh(
      new THREE.BoxGeometry(torsoW + 0.04, 0.11, torsoD + 0.04),
      new THREE.MeshStandardMaterial({ color: '#1b1a1a', roughness: 0.45 })
    );
    belt.position.y = 0.94;
    body.add(belt);
    const buckle = new THREE.Mesh(
      new THREE.BoxGeometry(0.16, 0.14, 0.06),
      new THREE.MeshStandardMaterial({ color: '#ffd254', metalness: 0.85, roughness: 0.22 })
    );
    buckle.position.set(0, 0.94, torsoD * 0.53);
    body.add(buckle);

    // Santa's iconic sack of toys on his back!
    const sack = new THREE.Mesh(
      new THREE.SphereGeometry(0.36, 12, 12),
      new THREE.MeshStandardMaterial({ color: '#7a2520', roughness: 0.92 })
    );
    sack.scale.set(0.95, 1.25, 0.85);
    sack.position.set(0, 1.16, -0.44);
    sack.castShadow = true;
    body.add(sack);
  }

  if (style.isChaiwala) {
    // Heritage warm waistcoat apron over sweater
    const apron = new THREE.Mesh(
      new THREE.BoxGeometry(0.42, 0.56, 0.06),
      new THREE.MeshStandardMaterial({ color: '#f0e2c8', roughness: 0.88 })
    );
    apron.position.set(0, 0.96, 0.16);
    body.add(apron);
  }

  if (style.scarfColor) {
    const scarfMat = new THREE.MeshStandardMaterial({ color: style.scarfColor, roughness: 0.88 });
    const collar = new THREE.Mesh(new THREE.TorusGeometry(0.18, 0.06, 6, 12), scarfMat);
    collar.rotation.x = Math.PI / 2;
    collar.position.y = 1.44;
    body.add(collar);
    const tail = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.34, 0.04), scarfMat);
    tail.position.set(0.12, 1.28, 0.17);
    tail.rotation.z = -0.14;
    body.add(tail);
  }

  // Head
  const head = new THREE.Group();
  head.position.set(0, 1.62, 0);
  const skull = new THREE.Mesh(new THREE.SphereGeometry(0.18, 12, 12), skinMat);
  skull.castShadow = true;
  head.add(skull);

  // Eyes & smile detail
  const eyeMat = new THREE.MeshBasicMaterial({ color: '#1b1d22' });
  for (const ex of [-0.065, 0.065]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.022, 6, 6), eyeMat);
    eye.position.set(ex, 0.03, 0.155);
    head.add(eye);
  }
  const nose = new THREE.Mesh(new THREE.SphereGeometry(0.032, 6, 6), skinMat);
  nose.position.set(0, -0.01, 0.18);
  head.add(nose);

  if (style.isSanta) {
    // Full white Santa beard & mustache
    const beard = new THREE.Mesh(new THREE.ConeGeometry(0.19, 0.34, 10), furMat);
    beard.rotation.x = Math.PI;
    beard.position.set(0, -0.15, 0.09);
    head.add(beard);
    const must = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.07, 0.08), furMat);
    must.position.set(0, -0.045, 0.16);
    head.add(must);
    // Iconic drooping Santa hat
    const brim = new THREE.Mesh(new THREE.TorusGeometry(0.18, 0.055, 8, 14), furMat);
    brim.rotation.x = Math.PI / 2;
    brim.position.y = 0.14;
    head.add(brim);
    const cap = new THREE.Mesh(new THREE.ConeGeometry(0.18, 0.44, 10), coatMat);
    cap.position.set(0, 0.34, -0.05);
    cap.rotation.x = -0.35;
    head.add(cap);
    const pom = new THREE.Mesh(new THREE.SphereGeometry(0.06, 8, 8), furMat);
    pom.position.set(0, 0.51, -0.18);
    head.add(pom);
  } else {
    const hair = new THREE.Mesh(
      new THREE.SphereGeometry(0.185, 10, 10, 0, Math.PI * 2, 0, Math.PI * 0.58),
      new THREE.MeshStandardMaterial({ color: style.hairColor ?? '#2f241d', roughness: 0.9 })
    );
    hair.position.y = 0.02;
    head.add(hair);

    if (style.hatColor) {
      const beanie = new THREE.Mesh(
        new THREE.SphereGeometry(0.195, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.55),
        new THREE.MeshStandardMaterial({ color: style.hatColor, roughness: 0.92 })
      );
      beanie.position.y = 0.055;
      head.add(beanie);
      const pom = new THREE.Mesh(new THREE.SphereGeometry(0.048, 8, 8), furMat);
      pom.position.y = 0.24;
      head.add(pom);
    }
  }
  body.add(head);

  // Arms
  const makeArm = (side: number) => {
    const g = new THREE.Group();
    g.position.set(side * (torsoW / 2 + 0.09), 1.38, 0);
    const sleeve = new THREE.Mesh(new THREE.CylinderGeometry(0.072, 0.064, 0.56, 8), coatMat);
    sleeve.position.y = -0.26;
    sleeve.castShadow = true;
    g.add(sleeve);
    const glove = new THREE.Mesh(
      new THREE.SphereGeometry(0.072, 8, 8),
      style.isSanta ? furMat : new THREE.MeshStandardMaterial({ color: '#2b2b2e', roughness: 0.75 })
    );
    glove.position.y = -0.56;
    g.add(glove);
    return g;
  };
  const leftArm = makeArm(1);
  const rightArm = makeArm(-1);
  const handMountR = new THREE.Group();
  handMountR.position.set(0, -0.56, 0.08);
  rightArm.add(handMountR);
  body.add(leftArm, rightArm);

  // Legs
  const makeLeg = (side: number) => {
    const g = new THREE.Group();
    g.position.set(side * 0.13, 0.78, 0);
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.092, 0.078, 0.68, 8), pantsMat);
    leg.position.y = -0.34;
    leg.castShadow = true;
    g.add(leg);
    const boot = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.15, 0.28), bootMat);
    boot.position.set(0, -0.71, 0.05);
    boot.castShadow = true;
    g.add(boot);
    return g;
  };
  const leftLeg = makeLeg(1);
  const rightLeg = makeLeg(-1);
  body.add(leftLeg, rightLeg);

  root.scale.setScalar(s);
  return { root, body, head, leftArm, rightArm, leftLeg, rightLeg, handMountR };
}

export function animateHumanoid(
  parts: HumanoidParts,
  time: number,
  speedRatio: number,
  mode: 'idle' | 'walk' | 'wave' | 'give' | 'pour' = 'idle'
): void {
  if (mode === 'wave') {
    parts.leftArm.rotation.x = Math.sin(time * 2) * 0.05;
    parts.rightArm.rotation.x = -2.45;
    parts.rightArm.rotation.z = -0.35 + Math.sin(time * 8.5) * 0.4;
    parts.leftLeg.rotation.x = 0;
    parts.rightLeg.rotation.x = 0;
    parts.body.position.y = Math.sin(time * 3) * 0.015;
    return;
  }
  if (mode === 'give') {
    parts.leftArm.rotation.x = -1.05;
    parts.rightArm.rotation.x = -1.2;
    parts.rightArm.rotation.z = 0;
    parts.body.position.y = 0;
    parts.leftLeg.rotation.x = 0;
    parts.rightLeg.rotation.x = 0;
    return;
  }
  if (mode === 'pour') {
    parts.rightArm.rotation.x = -1.25 + Math.sin(time * 4.5) * 0.28;
    parts.rightArm.rotation.z = 0.2 + Math.sin(time * 4.5) * 0.25;
    parts.leftArm.rotation.x = -0.65;
    parts.body.position.y = Math.sin(time * 3) * 0.01;
    return;
  }

  parts.rightArm.rotation.z = 0;
  if (speedRatio > 0.05 || mode === 'walk') {
    const freq = 6.5 + speedRatio * 4.8;
    const amp = 0.16 + speedRatio * 0.52;
    const swing = Math.sin(time * freq) * amp;
    parts.leftLeg.rotation.x = swing;
    parts.rightLeg.rotation.x = -swing;
    parts.leftArm.rotation.x = -swing * 0.78;
    parts.rightArm.rotation.x = swing * 0.78;
    parts.body.position.y = Math.abs(Math.cos(time * freq)) * 0.045 * speedRatio;
  } else {
    parts.leftLeg.rotation.x *= 0.85;
    parts.rightLeg.rotation.x *= 0.85;
    parts.leftArm.rotation.x = Math.sin(time * 1.8) * 0.04;
    parts.rightArm.rotation.x = -Math.sin(time * 1.8) * 0.04;
    parts.body.position.y = Math.sin(time * 2.1) * 0.012;
  }
}
