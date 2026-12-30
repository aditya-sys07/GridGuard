import * as THREE from 'three';
import { ProceduralTextureSet } from './textures';

export interface HouseLayoutSpec {
  id: number;
  x: number;
  z: number;
  w: number;
  h: number;
  d: number;
  wallColor: number;
  roofColor: number;
  poleX: number;
}

export const WORLD_SCALE = 0.032; // maps original ~900-unit layout cleanly into ~28m world span

export const HOUSE_SPECS: HouseLayoutSpec[] = [
  { id: 1, x: -8.5, z: -4.4, w: 3.5, h: 2.05, d: 2.85, wallColor: 0xe6d3a7, roofColor: 0xaa472f, poleX: -10.2 },
  { id: 2, x: -4.8, z: 4.4, w: 3.25, h: 1.95, d: 2.75, wallColor: 0xc2d8df, roofColor: 0x8e4230, poleX: -5.4 },
  { id: 3, x: 3.05, z: -4.4, w: 3.75, h: 2.15, d: 3.0, wallColor: 0xebd0ae, roofColor: 0xb1492e, poleX: 4.15 },
  { id: 4, x: 8.3, z: 4.4, w: 3.35, h: 2.0, d: 2.8, wallColor: 0xcde0c1, roofColor: 0x99412c, poleX: 8.6 },
];

export const POLE_XS = [-10.2, -5.4, -0.6, 4.15, 8.6];
export const SUBSTATION_POS = new THREE.Vector3(-12.8, 0, 0);
export const RISER_POLE_X = -11.25;
export const WIRE_HEIGHT = 4.75;

export interface HouseRig {
  id: number;
  group: THREE.Group;
  wallMat: THREE.MeshStandardMaterial;
  roofMat: THREE.MeshStandardMaterial;
  winMat: THREE.MeshStandardMaterial;
  meterScreenMat: THREE.MeshStandardMaterial;
  meterHousingMat: THREE.MeshStandardMaterial;
  weatherheadPos: THREE.Vector3;
  meterPos: THREE.Vector3;
  labelPos: THREE.Vector3;
  baseWallColor: THREE.Color;
  baseRoofColor: THREE.Color;
}

export interface SubstationRig {
  group: THREE.Group;
  beaconMats: THREE.MeshStandardMaterial[];
  screenMat: THREE.MeshStandardMaterial;
  hubPos: THREE.Vector3;
  labelPos: THREE.Vector3;
}

function createInsulatorGeometry(): THREE.LatheGeometry {
  const pts = [
    new THREE.Vector2(0.06, 0),
    new THREE.Vector2(0.11, 0.04),
    new THREE.Vector2(0.07, 0.09),
    new THREE.Vector2(0.12, 0.14),
    new THREE.Vector2(0.06, 0.19),
    new THREE.Vector2(0.1, 0.24),
    new THREE.Vector2(0.04, 0.3),
    new THREE.Vector2(0.02, 0.33),
  ];
  return new THREE.LatheGeometry(pts, 12);
}

function addContactShadow(
  parent: THREE.Object3D,
  tex: THREE.CanvasTexture,
  w: number,
  d: number,
  opacity = 0.5,
) {
  const mesh = new THREE.Mesh(
    new THREE.PlaneGeometry(w, d),
    new THREE.MeshBasicMaterial({
      map: tex,
      transparent: true,
      opacity,
      depthWrite: false,
    }),
  );
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.y = 0.025;
  parent.add(mesh);
}

export function buildSubstation(textures: ProceduralTextureSet): SubstationRig {
  const group = new THREE.Group();
  group.position.copy(SUBSTATION_POS);

  addContactShadow(group, textures.shadowBlob, 4.0, 4.8, 0.55);

  const concreteMat = new THREE.MeshStandardMaterial({ color: 0x7a8b8f, roughness: 0.92, metalness: 0.05 });
  const steelMat = new THREE.MeshStandardMaterial({ color: 0x52666e, roughness: 0.38, metalness: 0.72 });
  const darkMetalMat = new THREE.MeshStandardMaterial({ color: 0x26363c, roughness: 0.45, metalness: 0.78 });
  const porcelainMat = new THREE.MeshStandardMaterial({ color: 0xd9e6e4, roughness: 0.18, metalness: 0.1 });
  const copperMat = new THREE.MeshStandardMaterial({ color: 0xd09e4e, roughness: 0.28, metalness: 0.9 });
  const screenMat = new THREE.MeshStandardMaterial({
    color: 0x183c42,
    emissive: 0x9df07d,
    emissiveIntensity: 1.0,
    roughness: 0.25,
    metalness: 0.1,
  });

  // Concrete pad
  const pad = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.24, 3.0), concreteMat);
  pad.position.y = 0.12;
  pad.receiveShadow = true;
  pad.castShadow = true;
  group.add(pad);

  // Main transformer tank
  const tank = new THREE.Mesh(new THREE.BoxGeometry(1.75, 1.55, 2.25), steelMat);
  tank.position.y = 0.24 + 0.775;
  tank.castShadow = true;
  tank.receiveShadow = true;
  group.add(tank);

  // Cooling fins along sides
  const finGeo = new THREE.BoxGeometry(0.14, 1.25, 0.08);
  for (let i = -3; i <= 3; i++) {
    const finL = new THREE.Mesh(finGeo, darkMetalMat);
    finL.position.set(-0.92, 1.0, i * 0.28);
    finL.castShadow = true;
    group.add(finL);
    const finR = new THREE.Mesh(finGeo, darkMetalMat);
    finR.position.set(0.92, 1.0, i * 0.28);
    finR.castShadow = true;
    group.add(finR);
  }

  // Top conservator oil drum
  const drum = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.26, 1.5, 14), darkMetalMat);
  drum.rotation.x = Math.PI / 2;
  drum.position.set(-0.35, 2.02, 0);
  drum.castShadow = true;
  group.add(drum);

  // Three ribbed HV bushings + glowing energized orbs
  const insulatorGeo = createInsulatorGeometry();
  const beaconMats: THREE.MeshStandardMaterial[] = [];
  [-0.65, 0, 0.65].forEach((bz) => {
    const bushing = new THREE.Mesh(insulatorGeo, porcelainMat);
    bushing.position.set(0.42, 1.79, bz);
    bushing.scale.setScalar(1.35);
    bushing.castShadow = true;
    group.add(bushing);

    const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.14, 10), copperMat);
    cap.position.set(0.42, 2.28, bz);
    group.add(cap);

    const orbMat = new THREE.MeshStandardMaterial({
      color: 0xd9ff9c,
      emissive: 0xaef26d,
      emissiveIntensity: 1.8,
      roughness: 0.15,
      metalness: 0.1,
    });
    beaconMats.push(orbMat);
    const orb = new THREE.Mesh(new THREE.SphereGeometry(0.11, 12, 12), orbMat);
    orb.position.set(0.42, 2.42, bz);
    group.add(orb);
  });

  // SCADA telemetry cabinet + emissive display on road-facing side
  const cab = new THREE.Mesh(new THREE.BoxGeometry(0.88, 1.05, 0.34), darkMetalMat);
  cab.position.set(0.15, 0.78, 1.24);
  cab.castShadow = true;
  group.add(cab);

  const screen = new THREE.Mesh(new THREE.PlaneGeometry(0.62, 0.38), screenMat);
  screen.position.set(0.15, 0.94, 1.42);
  group.add(screen);

  // Corner safety bollards
  const bollardGeo = new THREE.CylinderGeometry(0.055, 0.055, 0.56, 8);
  const bollardMat = new THREE.MeshStandardMaterial({ color: 0xe3b341, roughness: 0.45, metalness: 0.35 });
  [
    [-1.1, -1.35],
    [1.1, -1.35],
    [-1.1, 1.35],
    [1.1, 1.35],
  ].forEach(([bx, bz]) => {
    const post = new THREE.Mesh(bollardGeo, bollardMat);
    post.position.set(bx, 0.52, bz);
    post.castShadow = true;
    group.add(post);
  });

  return {
    group,
    beaconMats,
    screenMat,
    hubPos: new THREE.Vector3(SUBSTATION_POS.x + 0.42, 2.42, 0),
    labelPos: new THREE.Vector3(SUBSTATION_POS.x, 3.35, 0),
  };
}

export function buildUtilityPole(xPos: number, isRiser = false): THREE.Group {
  const group = new THREE.Group();
  group.position.set(xPos, 0, 0);

  const poleH = isRiser ? 5.0 : 4.75;
  const woodMat = new THREE.MeshStandardMaterial({ color: 0x6f5238, roughness: 0.88, metalness: 0.04 });
  const armMat = new THREE.MeshStandardMaterial({ color: 0x5c4632, roughness: 0.78, metalness: 0.1 });
  const steelMat = new THREE.MeshStandardMaterial({ color: 0x66787e, roughness: 0.35, metalness: 0.82 });
  const insulatorMat = new THREE.MeshStandardMaterial({ color: 0xdce8e6, roughness: 0.18, metalness: 0.08 });

  // Ground concrete collar
  const collar = new THREE.Mesh(
    new THREE.CylinderGeometry(0.24, 0.28, 0.22, 10),
    new THREE.MeshStandardMaterial({ color: 0x7a8a8e, roughness: 0.95 }),
  );
  collar.position.y = 0.11;
  collar.receiveShadow = true;
  group.add(collar);

  // Tapered wooden utility pole
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.16, poleH, 10), woodMat);
  pole.position.y = poleH / 2;
  pole.castShadow = true;
  pole.receiveShadow = true;
  group.add(pole);

  // Steel cross-arm & V-braces
  const armY = poleH - 0.32;
  const arm = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.16, 1.9), armMat);
  arm.position.y = armY;
  arm.castShadow = true;
  group.add(arm);

  const braceGeo = new THREE.BoxGeometry(0.05, 0.62, 0.05);
  [-0.28, 0.28].forEach((bz) => {
    const brace = new THREE.Mesh(braceGeo, steelMat);
    brace.position.set(0.09, armY - 0.26, bz);
    brace.rotation.x = bz > 0 ? -0.78 : 0.78;
    group.add(brace);
  });

  // 3 glazed porcelain insulators
  const insGeo = createInsulatorGeometry();
  [-0.72, 0, 0.72].forEach((iz) => {
    const ins = new THREE.Mesh(insGeo, insulatorMat);
    ins.position.set(0, armY + 0.08, iz);
    ins.scale.setScalar(0.85);
    group.add(ins);
  });

  return group;
}

export function buildHouse(spec: HouseLayoutSpec, textures: ProceduralTextureSet): HouseRig {
  const group = new THREE.Group();
  group.position.set(spec.x, 0, spec.z);

  const roadDir = spec.z < 0 ? 1 : -1;
  addContactShadow(group, textures.shadowBlob, spec.w * 1.48, spec.d * 1.55, 0.52);

  const wallMat = new THREE.MeshStandardMaterial({
    color: spec.wallColor,
    roughness: 0.88,
    metalness: 0.02,
  });
  const roofMat = new THREE.MeshStandardMaterial({
    color: spec.roofColor,
    map: textures.roofTile,
    roughness: 0.72,
    metalness: 0.06,
  });
  const plinthMat = new THREE.MeshStandardMaterial({ color: 0x7d8a8a, roughness: 0.94, metalness: 0.03 });
  const trimMat = new THREE.MeshStandardMaterial({ color: 0xf0ece0, roughness: 0.65, metalness: 0.05 });
  const doorMat = new THREE.MeshStandardMaterial({ color: 0x4b3626, roughness: 0.72, metalness: 0.08 });
  const frameMat = new THREE.MeshStandardMaterial({ color: 0x382d24, roughness: 0.65, metalness: 0.15 });
  const brassMat = new THREE.MeshStandardMaterial({ color: 0xdab254, roughness: 0.25, metalness: 0.9 });
  const winMat = new THREE.MeshStandardMaterial({
    color: 0xffe08a,
    emissive: 0xffc64f,
    emissiveIntensity: 0.95,
    roughness: 0.2,
    metalness: 0.15,
  });
  const meterHousingMat = new THREE.MeshStandardMaterial({
    color: 0x26444b,
    roughness: 0.3,
    metalness: 0.75,
  });
  const meterScreenMat = new THREE.MeshStandardMaterial({
    color: 0xbaf382,
    emissive: 0x9ef060,
    emissiveIntensity: 1.55,
    roughness: 0.2,
    metalness: 0.1,
  });

  // Concrete foundation plinth
  const plinthH = 0.22;
  const plinth = new THREE.Mesh(
    new THREE.BoxGeometry(spec.w + 0.18, plinthH, spec.d + 0.18),
    plinthMat,
  );
  plinth.position.y = plinthH / 2;
  plinth.receiveShadow = true;
  plinth.castShadow = true;
  group.add(plinth);

  // Main walls
  const body = new THREE.Mesh(new THREE.BoxGeometry(spec.w, spec.h, spec.d), wallMat);
  body.position.y = plinthH + spec.h / 2;
  body.castShadow = true;
  body.receiveShadow = true;
  group.add(body);

  // Beveled gable roof extruded along X
  const roofH = 1.18;
  const overhangZ = 0.28;
  const overhangX = 0.22;
  const gableShape = new THREE.Shape();
  gableShape.moveTo(-(spec.d / 2 + overhangZ), 0);
  gableShape.lineTo(spec.d / 2 + overhangZ, 0);
  gableShape.lineTo(0, roofH);
  gableShape.closePath();

  const roofGeo = new THREE.ExtrudeGeometry(gableShape, {
    depth: spec.w + overhangX * 2,
    bevelEnabled: true,
    bevelThickness: 0.04,
    bevelSize: 0.04,
    bevelSegments: 2,
  });
  roofGeo.translate(0, 0, -(spec.w + overhangX * 2) / 2);
  roofGeo.rotateY(Math.PI / 2);
  const roof = new THREE.Mesh(roofGeo, roofMat);
  roof.position.y = plinthH + spec.h;
  roof.castShadow = true;
  roof.receiveShadow = true;
  group.add(roof);

  // Contrasting fascia trim & ridge cap
  const ridge = new THREE.Mesh(
    new THREE.BoxGeometry(spec.w + overhangX * 2 + 0.08, 0.1, 0.16),
    trimMat,
  );
  ridge.position.y = plinthH + spec.h + roofH + 0.04;
  group.add(ridge);

  // Brick chimney
  const chimney = new THREE.Mesh(
    new THREE.BoxGeometry(0.42, 0.85, 0.42),
    new THREE.MeshStandardMaterial({ color: 0x7a4236, roughness: 0.88 }),
  );
  chimney.position.set(-spec.w * 0.26, plinthH + spec.h + roofH * 0.72, -roadDir * 0.55);
  chimney.castShadow = true;
  group.add(chimney);

  // Doors & warm emissive windows on BOTH front and rear faces
  [1, -1].forEach((sgn) => {
    const faceZ = sgn * (spec.d / 2 + 0.015);

    // Front door + frame + brass knob + step stoop
    const doorX = -spec.w * 0.24;
    const doorFrame = new THREE.Mesh(new THREE.BoxGeometry(0.76, 1.18, 0.08), frameMat);
    doorFrame.position.set(doorX, plinthH + 0.59, faceZ);
    group.add(doorFrame);

    const door = new THREE.Mesh(new THREE.BoxGeometry(0.62, 1.08, 0.1), doorMat);
    door.position.set(doorX, plinthH + 0.55, faceZ + sgn * 0.02);
    group.add(door);

    const knob = new THREE.Mesh(new THREE.SphereGeometry(0.04, 8, 8), brassMat);
    knob.position.set(doorX + 0.2, plinthH + 0.52, faceZ + sgn * 0.085);
    group.add(knob);

    const step = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.14, 0.42), plinthMat);
    step.position.set(doorX, 0.07, faceZ + sgn * 0.2);
    step.receiveShadow = true;
    group.add(step);

    // Two windows with dark frames & sills
    [
      [spec.w * 0.08, 0.74, 0.64],
      [spec.w * 0.34, 0.56, 0.64],
    ].forEach(([wx, ww, wh]) => {
      const wf = new THREE.Mesh(new THREE.BoxGeometry(ww + 0.14, wh + 0.14, 0.08), frameMat);
      wf.position.set(wx, plinthH + spec.h * 0.62, faceZ);
      group.add(wf);

      const pane = new THREE.Mesh(new THREE.PlaneGeometry(ww, wh), winMat);
      pane.position.set(wx, plinthH + spec.h * 0.62, faceZ + sgn * 0.05);
      if (sgn < 0) pane.rotation.y = Math.PI;
      group.add(pane);

      const sill = new THREE.Mesh(new THREE.BoxGeometry(ww + 0.2, 0.07, 0.14), trimMat);
      sill.position.set(wx, plinthH + spec.h * 0.62 - wh / 2 - 0.08, faceZ + sgn * 0.04);
      group.add(sill);
    });

    // Road-facing smart meter housing, glowing LCD, and vertical conduit pipe
    if (sgn === roadDir) {
      const mx = spec.w * 0.24;
      const my = plinthH + 0.68;
      const meter = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.62, 0.18), meterHousingMat);
      meter.position.set(mx, my, faceZ + sgn * 0.09);
      meter.castShadow = true;
      group.add(meter);

      const lcd = new THREE.Mesh(new THREE.PlaneGeometry(0.46, 0.24), meterScreenMat);
      lcd.position.set(mx, my + 0.06, faceZ + sgn * 0.185);
      if (sgn < 0) lcd.rotation.y = Math.PI;
      group.add(lcd);

      const conduit = new THREE.Mesh(
        new THREE.CylinderGeometry(0.032, 0.032, spec.h - 0.72, 6),
        frameMat,
      );
      conduit.position.set(mx, plinthH + spec.h * 0.66, faceZ + sgn * 0.06);
      group.add(conduit);

      // Garden path glowing bollard
      const bollard = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.07, 0.42, 8), frameMat);
      bollard.position.set(doorX + 0.68, 0.21, faceZ + sgn * 0.65);
      group.add(bollard);
      const lamp = new THREE.Mesh(
        new THREE.CylinderGeometry(0.058, 0.058, 0.12, 8),
        new THREE.MeshStandardMaterial({
          color: 0xffeeb0,
          emissive: 0xffc857,
          emissiveIntensity: 1.6,
        }),
      );
      lamp.position.set(doorX + 0.68, 0.44, faceZ + sgn * 0.65);
      group.add(lamp);
    }
  });

  // Service drop weatherhead bracket mounted on road-facing eave
  const weatherheadLocal = new THREE.Vector3(0.25, plinthH + spec.h + 0.18, roadDir * (spec.d / 2 + 0.08));
  const whBracket = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.34, 8), frameMat);
  whBracket.position.copy(weatherheadLocal);
  group.add(whBracket);

  return {
    id: spec.id,
    group,
    wallMat,
    roofMat,
    winMat,
    meterScreenMat,
    meterHousingMat,
    weatherheadPos: weatherheadLocal.clone().add(group.position),
    meterPos: new THREE.Vector3(
      spec.x + spec.w * 0.24,
      plinthH + 0.72,
      spec.z + roadDir * (spec.d / 2 + 0.2),
    ),
    labelPos: new THREE.Vector3(spec.x, plinthH + spec.h + roofH + 0.95, spec.z),
    baseWallColor: new THREE.Color(spec.wallColor),
    baseRoofColor: new THREE.Color(spec.roofColor),
  };
}

export function buildPerimeterTrees(): THREE.Group {
  const group = new THREE.Group();
  const positions: Array<[number, number, number]> = [
    [-16.5, -7.8, 1.15],
    [-15.2, -10.4, 0.9],
    [-11.8, -9.8, 1.05],
    [-6.2, -10.2, 0.95],
    [-1.4, -8.5, 1.25],
    [7.8, -9.6, 1.1],
    [11.4, -8.2, 1.3],
    [14.2, -6.5, 0.95],
    [13.6, -2.5, 1.05],
    [13.4, 4.8, 1.2],
    [12.2, 8.8, 0.95],
    [5.2, 9.6, 1.1],
    [0.8, 8.8, 0.92],
    [-9.8, 9.4, 1.15],
    [-13.8, 8.2, 1.0],
    [-15.8, 5.2, 1.22],
    [-17.2, -1.8, 1.05],
    [-3.5, -12.2, 1.0],
    [4.4, -12.8, 1.15],
    [-8.6, 12.6, 1.08],
    [3.8, 12.4, 1.12],
    [15.8, 1.5, 1.2],
  ];

  const trunkGeo = new THREE.CylinderGeometry(0.11, 0.17, 1.0, 7);
  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x523c2a, roughness: 0.92 });
  const coneGeoA = new THREE.ConeGeometry(0.85, 1.85, 7);
  const coneGeoB = new THREE.ConeGeometry(0.62, 1.45, 7);
  const foliageMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.82, metalness: 0.02 });

  const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, positions.length);
  const lower = new THREE.InstancedMesh(coneGeoA, foliageMat, positions.length);
  const upper = new THREE.InstancedMesh(coneGeoB, foliageMat, positions.length);
  trunks.castShadow = true;
  lower.castShadow = true;
  upper.castShadow = true;

  const dummy = new THREE.Object3D();
  const color = new THREE.Color();
  const palette = [0x1f4f3f, 0x28614c, 0x1b4538, 0x2f684e];

  positions.forEach(([x, z, s], i) => {
    dummy.position.set(x, 0.5 * s, z);
    dummy.rotation.set(0, i * 1.1, 0);
    dummy.scale.set(s, s, s);
    dummy.updateMatrix();
    trunks.setMatrixAt(i, dummy.matrix);

    dummy.position.set(x, 1.55 * s, z);
    dummy.scale.set(s, s, s);
    dummy.updateMatrix();
    lower.setMatrixAt(i, dummy.matrix);

    dummy.position.set(x, 2.55 * s, z);
    dummy.scale.set(s, s, s);
    dummy.updateMatrix();
    upper.setMatrixAt(i, dummy.matrix);

    color.setHex(palette[i % palette.length]);
    lower.setColorAt(i, color);
    color.offsetHSL(0.01, 0.02, 0.04);
    upper.setColorAt(i, color);
  });

  trunks.instanceMatrix.needsUpdate = true;
  lower.instanceMatrix.needsUpdate = true;
  upper.instanceMatrix.needsUpdate = true;
  if (lower.instanceColor) lower.instanceColor.needsUpdate = true;
  if (upper.instanceColor) upper.instanceColor.needsUpdate = true;
  trunks.computeBoundingSphere();
  lower.computeBoundingSphere();
  upper.computeBoundingSphere();

  group.add(trunks, lower, upper);
  return group;
}
