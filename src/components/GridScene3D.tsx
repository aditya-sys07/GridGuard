import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { AttackType, GridAnalysis, GridReading, fmt } from '../utils/gridLogic';
import { CameraFocusPreset } from '../utils/presentationSteps';
import { createProceduralTextures } from './three/textures';
import {
  HOUSE_SPECS,
  HouseRig,
  POLE_XS,
  RISER_POLE_X,
  SUBSTATION_POS,
  WIRE_HEIGHT,
  buildHouse,
  buildPerimeterTrees,
  buildSubstation,
  buildUtilityPole,
} from './three/gridModels';

interface GridScene3DProps {
  reading: GridReading;
  analysis: GridAnalysis;
  attack: AttackType;
  autoSpin: boolean;
  showLabels: boolean;
  resetCameraSignal: number;
  selectedTargetId: number;
  focusPreset?: CameraFocusPreset;
  focusSignal?: number;
  scanActive?: boolean;
}

interface EnergyWireRig {
  curve: THREE.CatmullRomCurve3;
  tubeMat: THREE.MeshStandardMaterial;
  pulses: Array<{ group: THREE.Group; phase: number; mat: THREE.MeshBasicMaterial }>;
  houseId: number | null;
}

interface TelemetryRig {
  houseId: number;
  curve: THREE.CatmullRomCurve3;
  arcMat: THREE.LineBasicMaterial;
  packet: THREE.Mesh;
  packetMat: THREE.MeshBasicMaterial;
  burstRing: THREE.Mesh;
  burstMat: THREE.MeshBasicMaterial;
  speed: number;
  phaseOffset: number;
}

interface PowerBarRig {
  houseId: number;
  expectedBar: THREE.Mesh;
  expectedCap: THREE.Mesh;
  reportedBar: THREE.Mesh;
  reportedMat: THREE.MeshStandardMaterial;
  reportedCap: THREE.Mesh;
  reportedCapMat: THREE.MeshBasicMaterial;
  currentReportedScale: number;
  currentExpectedScale: number;
}

interface ShockwaveRing {
  mesh: THREE.Mesh;
  mat: THREE.MeshBasicMaterial;
  active: boolean;
  age: number;
  duration: number;
  maxScale: number;
}

const DEFAULT_CAM_POS = new THREE.Vector3(6.5, 11.8, 22.8);
const DEFAULT_TARGET = new THREE.Vector3(-1.2, 1.5, 0);

const _tmpVec = new THREE.Vector3();
const _tmpProj = new THREE.Vector3();
const _tmpCamGoal = new THREE.Vector3();
const _tmpTargetGoal = new THREE.Vector3();
const _tmpOffset = new THREE.Vector3();
const _badWallColor = new THREE.Color(0xd96159);
const _badRoofColor = new THREE.Color(0xea493e);
const _nominalWireCol = new THREE.Color(0xbce8e2);
const _feederAlertCol = new THREE.Color(0xffc970);
const _badWireCol = new THREE.Color(0xff6b5c);
const _nominalPulseCol = new THREE.Color(0xe6ff99);
const _badPulseCol = new THREE.Color(0xff725c);
const _barOkColor = new THREE.Color(0x52f2c2);
const _barBadColor = new THREE.Color(0xff4a42);
const _barOkCap = new THREE.Color(0xc5ffdc);
const _barBadCap = new THREE.Color(0xff9b94);

/**
 * Clean, teacher-friendly interactive 3D mini power grid.
 * Keeps ONLY purposeful physics animations:
 * - Current flow pulses along feeder & service wires
 * - Smart-meter telemetry packets (& red rejection ring on fake shutdown)
 * - Paired 3D power bar gauges (true V/R physics vs reported reading)
 * - Clean red lock ring & translucent shield dome on compromised house
 * - Sequential KCL scan cone during the guided candidate-test step
 */
export function GridScene3D({
  reading,
  analysis,
  attack,
  autoSpin,
  showLabels,
  resetCameraSignal,
  selectedTargetId,
  focusPreset = 'wide',
  focusSignal = 0,
  scanActive = false,
}: GridScene3DProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const labelElsRef = useRef<Record<string, HTMLDivElement | null>>({});

  const stateRef = useRef({
    reading,
    analysis,
    attack,
    autoSpin,
    showLabels,
    selectedTargetId,
    focusPreset,
    scanActive,
  });
  const camGoalRef = useRef<{ active: boolean; preset: CameraFocusPreset }>({
    active: false,
    preset: focusPreset,
  });
  const fxTriggerRef = useRef<{
    lastDetected: boolean;
    lastCulprit: number | null;
    lastAttack: AttackType;
    attackPulse: number;
    restorePulse: number;
  }>({
    lastDetected: analysis.detected,
    lastCulprit: analysis.culprit,
    lastAttack: attack,
    attackPulse: 0,
    restorePulse: 0,
  });

  useEffect(() => {
    const fx = fxTriggerRef.current;
    if (analysis.detected && analysis.culprit) {
      if (!fx.lastDetected || fx.lastCulprit !== analysis.culprit || fx.lastAttack !== attack) {
        fx.attackPulse += 1;
      }
    } else if (fx.lastDetected && !analysis.detected) {
      fx.restorePulse += 1;
    }
    fx.lastDetected = analysis.detected;
    fx.lastCulprit = analysis.culprit;
    fx.lastAttack = attack;

    stateRef.current = {
      reading,
      analysis,
      attack,
      autoSpin,
      showLabels,
      selectedTargetId,
      focusPreset,
      scanActive,
    };
  }, [reading, analysis, attack, autoSpin, showLabels, selectedTargetId, focusPreset, scanActive]);

  useEffect(() => {
    if (resetCameraSignal > 0) {
      camGoalRef.current = { active: true, preset: 'wide' };
    }
  }, [resetCameraSignal]);

  useEffect(() => {
    if (focusSignal > 0) {
      camGoalRef.current = { active: true, preset: focusPreset };
    }
  }, [focusPreset, focusSignal]);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    const isSoftwareGl = (() => {
      try {
        const probe = document.createElement('canvas').getContext('webgl2');
        if (!probe) return true;
        const ext = probe.getExtension('WEBGL_debug_renderer_info');
        const param = ext ? ext.UNMASKED_RENDERER_WEBGL : probe.RENDERER;
        const gpu = String(probe.getParameter(param));
        probe.getExtension('WEBGL_lose_context')?.loseContext();
        return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
      } catch {
        return true;
      }
    })();

    const renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      powerPreference: 'high-performance',
    });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.12;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    renderer.domElement.dataset.testid = 'grid-scene-canvas';
    renderer.domElement.setAttribute(
      'aria-label',
      'Interactive 3D mini power grid showing substation, poles, four houses, current flow, and physics-based attack detection',
    );
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x0c242b);
    scene.fog = new THREE.FogExp2(0x0c242b, 0.0215);

    const pmrem = new THREE.PMREMGenerator(renderer);
    const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = envTex;
    pmrem.dispose();

    const width = Math.max(320, container.clientWidth);
    const height = Math.max(180, container.clientHeight);
    renderer.setSize(width, height, false);

    const camera = new THREE.PerspectiveCamera(38, width / height, 0.5, 160);
    camera.position.copy(DEFAULT_CAM_POS);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.target.copy(DEFAULT_TARGET);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.06;
    controls.minDistance = 9;
    controls.maxDistance = 42;
    controls.minPolarAngle = 0.22;
    controls.maxPolarAngle = Math.PI * 0.46;
    controls.update();

    const cancelAutoCam = () => {
      camGoalRef.current.active = false;
    };
    controls.addEventListener('start', cancelAutoCam);

    // Clean balanced studio 3-point lighting
    const hemi = new THREE.HemisphereLight(0x88d4dc, 0x1a332b, 0.68);
    scene.add(hemi);

    const keyLight = new THREE.DirectionalLight(0xffeed6, 2.05);
    keyLight.position.set(14, 24, 16);
    keyLight.castShadow = !isSoftwareGl;
    if (keyLight.castShadow) {
      keyLight.shadow.mapSize.set(1024, 1024);
      keyLight.shadow.camera.left = -20;
      keyLight.shadow.camera.right = 20;
      keyLight.shadow.camera.top = 18;
      keyLight.shadow.camera.bottom = -18;
      keyLight.shadow.camera.near = 4;
      keyLight.shadow.camera.far = 60;
      keyLight.shadow.bias = -0.0005;
      keyLight.shadow.normalBias = 0.02;
    }
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0x74d8e8, 0.65);
    rimLight.position.set(-18, 11, -14);
    scene.add(rimLight);

    const alertLight = new THREE.PointLight(0xff3c30, 0, 12, 1.6);
    scene.add(alertLight);

    const textures = createProceduralTextures(renderer.capabilities.getMaxAnisotropy());

    // Grounded terrain & road
    const outerGround = new THREE.Mesh(
      new THREE.CircleGeometry(75, 48),
      new THREE.MeshStandardMaterial({ color: 0x163231, roughness: 0.96, metalness: 0.02 }),
    );
    outerGround.rotation.x = -Math.PI / 2;
    outerGround.position.y = -0.06;
    outerGround.receiveShadow = true;
    scene.add(outerGround);

    const turf = new THREE.Mesh(
      new THREE.BoxGeometry(31, 0.12, 16.5),
      new THREE.MeshStandardMaterial({ map: textures.grass, roughness: 0.92, metalness: 0.02 }),
    );
    turf.position.y = -0.04;
    turf.receiveShadow = true;
    scene.add(turf);

    const road = new THREE.Mesh(
      new THREE.PlaneGeometry(31, 2.35),
      new THREE.MeshStandardMaterial({
        map: textures.asphalt,
        roughness: 0.85,
        metalness: 0.05,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -1,
      }),
    );
    road.rotation.x = -Math.PI / 2;
    road.position.y = 0.03;
    road.receiveShadow = true;
    scene.add(road);

    // Substation, utility poles, four houses, and trees
    const substation = buildSubstation(textures);
    scene.add(substation.group);

    scene.add(buildUtilityPole(RISER_POLE_X, true));
    POLE_XS.forEach((px) => scene.add(buildUtilityPole(px, false)));

    const houses: HouseRig[] = HOUSE_SPECS.map((spec) => {
      const rig = buildHouse(spec, textures);
      scene.add(rig.group);
      return rig;
    });

    scene.add(buildPerimeterTrees());

    // Overhead catenary wires with clear current-flow pulses
    const energyWires: EnergyWireRig[] = [];
    const pulseCoreGeo = new THREE.SphereGeometry(0.11, 8, 8);
    const pulseTailGeo = new THREE.SphereGeometry(0.065, 6, 6);

    const addEnergyWire = (
      points: THREE.Vector3[],
      radius: number,
      pulseCount: number,
      houseId: number | null,
    ) => {
      const curve = new THREE.CatmullRomCurve3(points);
      const tubeGeo = new THREE.TubeGeometry(curve, Math.max(18, points.length * 6), radius, 6, false);
      const tubeMat = new THREE.MeshStandardMaterial({
        color: _nominalWireCol.clone(),
        emissive: 0x3b7d75,
        emissiveIntensity: 0.3,
        roughness: 0.35,
        metalness: 0.72,
      });
      scene.add(new THREE.Mesh(tubeGeo, tubeMat));

      const pulses: EnergyWireRig['pulses'] = [];
      for (let i = 0; i < pulseCount; i++) {
        const g = new THREE.Group();
        const mat = new THREE.MeshBasicMaterial({
          color: _nominalPulseCol.clone(),
          transparent: true,
          opacity: 0.95,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        });
        g.add(new THREE.Mesh(pulseCoreGeo, mat));
        const halo = new THREE.Mesh(pulseTailGeo, mat);
        halo.scale.setScalar(2.1);
        g.add(halo);
        scene.add(g);
        pulses.push({ group: g, phase: i / pulseCount, mat });
      }

      energyWires.push({ curve, tubeMat, pulses, houseId });
    };

    const feederPts: THREE.Vector3[] = [];
    const poleStops = [
      new THREE.Vector3(SUBSTATION_POS.x + 0.42, 2.42, 0),
      new THREE.Vector3(RISER_POLE_X, WIRE_HEIGHT + 0.08, 0),
      ...POLE_XS.map((px) => new THREE.Vector3(px, WIRE_HEIGHT - 0.12, 0)),
    ];
    for (let i = 0; i < poleStops.length - 1; i++) {
      const a = poleStops[i];
      const b = poleStops[i + 1];
      feederPts.push(a);
      const mid = a.clone().lerp(b, 0.5);
      mid.y -= i === 0 ? 0.38 : 0.44;
      feederPts.push(mid);
    }
    feederPts.push(poleStops[poleStops.length - 1]);
    addEnergyWire(feederPts, 0.048, 7, null);

    HOUSE_SPECS.forEach((spec, idx) => {
      const rig = houses[idx];
      const p0 = new THREE.Vector3(spec.poleX, WIRE_HEIGHT - 0.12, 0);
      const p2 = rig.weatherheadPos.clone();
      const mid = p0.clone().lerp(p2, 0.5);
      mid.y -= 0.42;
      addEnergyWire([p0, mid, p2], 0.036, 3, spec.id);
    });

    // Clean telemetry packet arcs from each smart meter to substation
    const telemetryRigs: TelemetryRig[] = [];
    const packetGeo = new THREE.OctahedronGeometry(0.17, 0);
    const burstGeo = new THREE.RingGeometry(0.18, 0.3, 18);

    houses.forEach((rig, idx) => {
      const start = rig.meterPos.clone();
      const end = substation.hubPos.clone();
      const mid = start.clone().lerp(end, 0.5);
      mid.y += 4.0 + (idx % 2) * 1.1;
      const curve = new THREE.CatmullRomCurve3([start, mid, end]);
      const arcGeo = new THREE.BufferGeometry().setFromPoints(curve.getPoints(28));
      const arcMat = new THREE.LineBasicMaterial({
        color: 0x9de6d8,
        transparent: true,
        opacity: 0.18,
      });
      scene.add(new THREE.Line(arcGeo, arcMat));

      const packetMat = new THREE.MeshBasicMaterial({
        color: 0xc5f38a,
        transparent: true,
        opacity: 0.95,
      });
      const packet = new THREE.Mesh(packetGeo, packetMat);
      scene.add(packet);

      const burstMat = new THREE.MeshBasicMaterial({
        color: 0xff5b52,
        transparent: true,
        opacity: 0,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const burstRing = new THREE.Mesh(burstGeo, burstMat);
      burstRing.visible = false;
      scene.add(burstRing);

      telemetryRigs.push({
        houseId: rig.id,
        curve,
        arcMat,
        packet,
        packetMat,
        burstRing,
        burstMat,
        speed: 0.25 + (idx % 3) * 0.03,
        phaseOffset: idx * 0.25,
      });
    });

    // Paired 3D power bar gauges beside each house (Physics V/R vs Reported reading)
    const barUnitGeo = new THREE.BoxGeometry(0.42, 1, 0.42);
    barUnitGeo.translate(0, 0.5, 0);
    const barCapGeo = new THREE.BoxGeometry(0.5, 0.12, 0.5);
    const barPadGeo = new THREE.BoxGeometry(1.36, 0.12, 0.78);
    const barPadMat = new THREE.MeshStandardMaterial({
      color: 0x0c242b,
      emissive: 0x164a52,
      emissiveIntensity: 0.42,
      roughness: 0.4,
      metalness: 0.7,
    });
    const expectedBarMat = new THREE.MeshStandardMaterial({
      color: 0x0b9a6f,
      emissive: 0x14b880,
      emissiveIntensity: 0.35,
      transparent: true,
      opacity: 0.5,
      roughness: 0.3,
      metalness: 0.2,
    });
    const expectedCapMat = new THREE.MeshBasicMaterial({
      color: 0x8ef5c4,
      transparent: true,
      opacity: 0.96,
    });
    const MAX_BAR_HEIGHT = 4.0;
    const powerBars: PowerBarRig[] = houses.map((hr) => {
      const sideSign = hr.id % 2 === 1 ? -1 : 1;
      const g = new THREE.Group();
      g.position.set(
        hr.group.position.x + sideSign * 2.58,
        0.04,
        hr.group.position.z + (hr.group.position.z < 0 ? 0.55 : -0.55),
      );
      g.add(new THREE.Mesh(barPadGeo, barPadMat));

      const expectedBar = new THREE.Mesh(barUnitGeo, expectedBarMat);
      expectedBar.position.set(-0.28, 0.06, 0);
      expectedBar.scale.set(1, 2.0, 1);
      g.add(expectedBar);

      const expectedCap = new THREE.Mesh(barCapGeo, expectedCapMat);
      expectedCap.position.set(-0.28, 2.06, 0);
      g.add(expectedCap);

      const reportedMat = new THREE.MeshStandardMaterial({
        color: _barOkColor.clone(),
        emissive: _barOkColor.clone(),
        emissiveIntensity: 0.75,
        roughness: 0.26,
        metalness: 0.35,
      });
      const reportedBar = new THREE.Mesh(barUnitGeo, reportedMat);
      reportedBar.position.set(0.28, 0.06, 0);
      reportedBar.scale.set(1, 2.0, 1);
      g.add(reportedBar);

      const reportedCapMat = new THREE.MeshBasicMaterial({
        color: _barOkCap.clone(),
        transparent: true,
        opacity: 0.98,
      });
      const reportedCap = new THREE.Mesh(barCapGeo, reportedCapMat);
      reportedCap.position.set(0.28, 2.06, 0);
      g.add(reportedCap);

      scene.add(g);
      return {
        houseId: hr.id,
        expectedBar,
        expectedCap,
        reportedBar,
        reportedMat,
        reportedCap,
        reportedCapMat,
        currentReportedScale: 2.0,
        currentExpectedScale: 2.0,
      };
    });

    // Clean translucent protection dome over compromised house
    const shieldGroup = new THREE.Group();
    const shieldWire = new THREE.Mesh(
      new THREE.IcosahedronGeometry(3.15, 1),
      new THREE.MeshBasicMaterial({
        color: 0xff9d94,
        wireframe: true,
        transparent: true,
        opacity: 0.32,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    );
    const shieldShell = new THREE.Mesh(
      new THREE.IcosahedronGeometry(3.08, 1),
      new THREE.MeshBasicMaterial({
        color: 0xff524a,
        transparent: true,
        opacity: 0.08,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    );
    shieldGroup.add(shieldWire, shieldShell);
    shieldGroup.visible = false;
    scene.add(shieldGroup);

    // Clean red target ring on ground beneath compromised house
    const alertRing = new THREE.Mesh(
      new THREE.RingGeometry(2.65, 2.9, 48),
      new THREE.MeshBasicMaterial({
        color: 0xff524a,
        transparent: true,
        opacity: 0.85,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    );
    alertRing.rotation.x = -Math.PI / 2;
    alertRing.position.y = 0.08;
    alertRing.visible = false;
    scene.add(alertRing);

    // Subtle lime selection ring under target house when grid is normal
    const targetRing = new THREE.Mesh(
      new THREE.RingGeometry(2.55, 2.72, 48),
      new THREE.MeshBasicMaterial({
        color: 0xbaf382,
        transparent: true,
        opacity: 0.38,
        side: THREE.DoubleSide,
        depthWrite: false,
      }),
    );
    targetRing.rotation.x = -Math.PI / 2;
    targetRing.position.y = 0.06;
    scene.add(targetRing);

    // Gentle KCL scan cone shown only during Step 3 guided walkthrough
    const scanConeGroup = new THREE.Group();
    const scanConeMat = new THREE.MeshBasicMaterial({
      color: 0x5ff5da,
      transparent: true,
      opacity: 0.16,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const scanCone = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 2.35, 7.2, 24, 1, true), scanConeMat);
    scanCone.position.y = 3.6;
    const scanBaseRingMat = new THREE.MeshBasicMaterial({
      color: 0x70ffe8,
      transparent: true,
      opacity: 0.78,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const scanBaseRing = new THREE.Mesh(new THREE.RingGeometry(2.15, 2.42, 36), scanBaseRingMat);
    scanBaseRing.rotation.x = -Math.PI / 2;
    scanBaseRing.position.y = 0.09;
    scanConeGroup.add(scanCone, scanBaseRing);
    scanConeGroup.visible = false;
    scene.add(scanConeGroup);

    // Single gentle shockwave on attack / restore event
    const shockwaves: ShockwaveRing[] = [0, 1].map(() => {
      const mat = new THREE.MeshBasicMaterial({
        color: 0xff524a,
        transparent: true,
        opacity: 0,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const mesh = new THREE.Mesh(new THREE.RingGeometry(0.85, 1.0, 48), mat);
      mesh.rotation.x = -Math.PI / 2;
      mesh.position.y = 0.11;
      mesh.visible = false;
      scene.add(mesh);
      return { mesh, mat, active: false, age: 0, duration: 1.35, maxScale: 10 };
    });

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    const resizeObserver = new ResizeObserver(() => {
      const w = Math.max(320, container.clientWidth);
      const h = Math.max(180, container.clientHeight);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h, false);
    });
    resizeObserver.observe(container);

    let frameId = 0;
    let disposed = false;
    let lastTime = performance.now();
    let elapsed = 0;
    let seenAttackPulse = fxTriggerRef.current.attackPulse;
    let seenRestorePulse = fxTriggerRef.current.restorePulse;
    let shieldScale = 0.01;

    const triggerWave = (idx: number, x: number, z: number, colorHex: number, maxScale: number) => {
      const w = shockwaves[idx];
      if (!w) return;
      w.mesh.position.set(x, 0.12, z);
      w.mat.color.setHex(colorHex);
      w.maxScale = maxScale;
      w.age = 0;
      w.active = true;
      w.mesh.visible = true;
    };

    const projectLabel = (key: string, worldPos: THREE.Vector3, visible: boolean, text: string, bad = false, amber = false) => {
      const el = labelElsRef.current[key];
      if (!el) return;
      if (!visible) {
        el.style.opacity = '0';
        return;
      }
      _tmpProj.copy(worldPos).project(camera);
      if (_tmpProj.z > 1 || _tmpProj.z < -1) {
        el.style.opacity = '0';
        return;
      }
      const w = container.clientWidth;
      const h = container.clientHeight;
      const sx = (_tmpProj.x * 0.5 + 0.5) * w;
      const sy = (-_tmpProj.y * 0.5 + 0.5) * h;
      const cx = Math.max(58, Math.min(w - 58, sx));
      const cy = Math.max(18, Math.min(h - 18, sy));
      el.style.transform = `translate3d(${cx}px, ${cy}px, 0) translate(-50%, -50%)`;
      el.style.opacity = '1';
      el.textContent = text;
      if (bad) {
        el.style.backgroundColor = 'rgba(130, 20, 20, 0.94)';
        el.style.borderColor = '#ff9a91';
        el.style.color = '#ffe2de';
      } else if (amber) {
        el.style.backgroundColor = 'rgba(7, 29, 35, 0.9)';
        el.style.borderColor = '#ffb35c';
        el.style.color = '#ffd59a';
      } else {
        el.style.backgroundColor = 'rgba(7, 29, 35, 0.88)';
        el.style.borderColor = 'rgba(205, 244, 242, 0.58)';
        el.style.color = '#e6fff7';
      }
    };

    const afterDraw = (cb: () => void) => {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync?.(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      if (!sync) {
        frameId = window.setTimeout(cb, 80);
        return;
      }
      gl.flush();
      const poll = () => {
        if (disposed) {
          gl.deleteSync(sync);
          return;
        }
        const status = gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (status === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    };

    const tick = () => {
      if (disposed) return;
      const now = performance.now();
      const dt = Math.min(0.08, Math.max(0.001, (now - lastTime) / 1000));
      lastTime = now;
      elapsed += dt;

      const {
        reading: curReading,
        analysis: curRes,
        attack: curAttack,
        autoSpin: curSpin,
        showLabels: curLabels,
        selectedTargetId: curTarget,
        scanActive: curScanActive,
      } = stateRef.current;
      const comp = curRes.detected ? curRes.culprit : null;

      renderer.domElement.dataset.state = comp ? 'attack' : 'normal';
      renderer.domElement.dataset.culprit = comp ? String(comp) : 'none';

      if (fxTriggerRef.current.attackPulse !== seenAttackPulse) {
        seenAttackPulse = fxTriggerRef.current.attackPulse;
        if (comp) {
          const hr = houses[comp - 1];
          if (hr) triggerWave(0, hr.group.position.x, hr.group.position.z, 0xff4f45, 9.5);
        }
      }
      if (fxTriggerRef.current.restorePulse !== seenRestorePulse) {
        seenRestorePulse = fxTriggerRef.current.restorePulse;
        triggerWave(1, SUBSTATION_POS.x, 0, 0x8ef5b4, 24);
      }

      // Smooth camera glide or gentle orbit
      if (camGoalRef.current.active) {
        const preset = camGoalRef.current.preset;
        if (preset === 'targetHouse') {
          const hr = houses[(comp ?? curTarget) - 1] ?? houses[2];
          const hx = hr.group.position.x;
          const hz = hr.group.position.z;
          _tmpTargetGoal.set(hx + (hr.id % 2 === 1 ? -0.6 : 0.6), 1.65, hz);
          _tmpCamGoal.set(hx + 4.8, 6.2, hz + (hz < 0 ? 11.2 : 10.6));
        } else if (preset === 'scan') {
          _tmpTargetGoal.set(-0.6, 1.15, 0);
          _tmpCamGoal.set(3.2, 14.6, 20.8);
        } else if (preset === 'substation') {
          _tmpTargetGoal.set(-5.8, 2.0, -0.6);
          _tmpCamGoal.set(-2.5, 8.2, 17.8);
        } else {
          _tmpCamGoal.copy(DEFAULT_CAM_POS);
          _tmpTargetGoal.copy(DEFAULT_TARGET);
        }
        const dampRate = prefersReducedMotion ? 20 : 4.2;
        camera.position.x = THREE.MathUtils.damp(camera.position.x, _tmpCamGoal.x, dampRate, dt);
        camera.position.y = THREE.MathUtils.damp(camera.position.y, _tmpCamGoal.y, dampRate, dt);
        camera.position.z = THREE.MathUtils.damp(camera.position.z, _tmpCamGoal.z, dampRate, dt);
        controls.target.x = THREE.MathUtils.damp(controls.target.x, _tmpTargetGoal.x, dampRate, dt);
        controls.target.y = THREE.MathUtils.damp(controls.target.y, _tmpTargetGoal.y, dampRate, dt);
        controls.target.z = THREE.MathUtils.damp(controls.target.z, _tmpTargetGoal.z, dampRate, dt);
        if (camera.position.distanceTo(_tmpCamGoal) < 0.08 && controls.target.distanceTo(_tmpTargetGoal) < 0.08) {
          camGoalRef.current.active = false;
        }
      } else if (curSpin && !prefersReducedMotion) {
        _tmpOffset.copy(camera.position).sub(controls.target);
        const angle = dt * 0.1;
        const cosA = Math.cos(angle);
        const sinA = Math.sin(angle);
        const nx = _tmpOffset.x * cosA + _tmpOffset.z * sinA;
        const nz = -_tmpOffset.x * sinA + _tmpOffset.z * cosA;
        _tmpOffset.x = nx;
        _tmpOffset.z = nz;
        camera.position.copy(controls.target).add(_tmpOffset);
      }

      controls.update();

      // Substation status beacons
      substation.beaconMats.forEach((m) => {
        m.emissive.setHex(comp ? 0xffb35c : 0xaef26d);
        m.emissiveIntensity = 1.4;
      });
      substation.screenMat.emissive.setHex(comp ? 0xff6258 : 0x9df07d);

      // House colors & smart meter screens
      houses.forEach((hr) => {
        const isBad = comp === hr.id;
        hr.wallMat.color.lerp(isBad ? _badWallColor : hr.baseWallColor, Math.min(1, dt * 8));
        hr.roofMat.color.lerp(isBad ? _badRoofColor : hr.baseRoofColor, Math.min(1, dt * 8));
        if (isBad) {
          hr.winMat.emissive.setHex(0xff3c30);
          hr.winMat.emissiveIntensity = 1.35;
          hr.meterScreenMat.color.setHex(0xff6b61);
          hr.meterScreenMat.emissive.setHex(0xff3b30);
          hr.meterScreenMat.emissiveIntensity = 1.8;
          hr.meterHousingMat.color.setHex(0x6e1f1f);
        } else {
          hr.winMat.emissive.setHex(0xffc64f);
          hr.winMat.emissiveIntensity = 0.9;
          hr.meterScreenMat.color.setHex(0xbaf382);
          hr.meterScreenMat.emissive.setHex(0x9ef060);
          hr.meterScreenMat.emissiveIntensity = 1.45;
          hr.meterHousingMat.color.setHex(0x26444b);
        }
      });

      // Clean alert ring & dome around compromised house
      if (comp) {
        const hr = houses[comp - 1];
        if (hr) {
          alertLight.position.set(hr.group.position.x, 3.6, hr.group.position.z + (hr.group.position.z < 0 ? 1.8 : -1.8));
          alertLight.intensity = 9;
          alertRing.visible = true;
          alertRing.position.set(hr.group.position.x, 0.08, hr.group.position.z);
          shieldGroup.visible = true;
          shieldGroup.position.set(hr.group.position.x, 1.3, hr.group.position.z);
          shieldScale = THREE.MathUtils.damp(shieldScale, 1.0, 5.5, dt);
          shieldGroup.scale.setScalar(shieldScale);
          if (!prefersReducedMotion) shieldGroup.rotation.y = elapsed * 0.25;
          targetRing.visible = false;
        }
      } else {
        alertLight.intensity = THREE.MathUtils.damp(alertLight.intensity, 0, 6, dt);
        alertRing.visible = false;
        shieldScale = THREE.MathUtils.damp(shieldScale, 0.01, 7, dt);
        shieldGroup.scale.setScalar(shieldScale);
        if (shieldScale < 0.05) shieldGroup.visible = false;
        const targetHouse = houses[curTarget - 1];
        if (targetHouse) {
          targetRing.visible = true;
          targetRing.position.set(targetHouse.group.position.x, 0.06, targetHouse.group.position.z);
        }
      }

      // Wire current-flow pulses
      energyWires.forEach((wire) => {
        const isBad = wire.houseId !== null && comp === wire.houseId;
        const isFeeder = wire.houseId === null;
        if (isBad) {
          wire.tubeMat.color.copy(_badWireCol);
          wire.tubeMat.emissive.setHex(0xff3c30);
          wire.tubeMat.emissiveIntensity = 1.0;
        } else if (isFeeder && comp) {
          wire.tubeMat.color.copy(_feederAlertCol);
          wire.tubeMat.emissive.setHex(0xc97b1e);
          wire.tubeMat.emissiveIntensity = 0.55;
        } else {
          wire.tubeMat.color.copy(_nominalWireCol);
          wire.tubeMat.emissive.setHex(0x3b7d75);
          wire.tubeMat.emissiveIntensity = 0.3;
        }
        const speed = isFeeder ? 0.14 : isBad ? 0.42 : 0.26;
        wire.pulses.forEach((p) => {
          const u = ((elapsed * speed + p.phase) % 1 + 1) % 1;
          wire.curve.getPoint(u, p.group.position);
          p.mat.color.copy(isBad ? _badPulseCol : isFeeder && comp ? _feederAlertCol : _nominalPulseCol);
          p.group.scale.setScalar(isBad ? 1.25 : 1.0);
        });
      });

      // Telemetry packets & fake-shutdown rejection burst
      telemetryRigs.forEach((tr) => {
        const isBad = comp === tr.houseId;
        const isShutdownIntercept = isBad && curAttack === 'fakeShutdown';
        tr.arcMat.color.setHex(isBad ? 0xff6258 : 0x9de6d8);
        tr.arcMat.opacity = isBad ? 0.4 : 0.16;

        const rawU = (elapsed * (isBad ? tr.speed * 1.4 : tr.speed) + tr.phaseOffset) % 1;
        if (isShutdownIntercept && rawU > 0.7) {
          const p = (rawU - 0.7) / 0.3;
          tr.packet.visible = false;
          tr.burstRing.visible = true;
          tr.curve.getPoint(0.7, tr.burstRing.position);
          tr.burstRing.lookAt(camera.position);
          tr.burstRing.scale.setScalar(1 + p * 4.2);
          tr.burstMat.opacity = (1 - p) * 0.85;
        } else {
          tr.packet.visible = true;
          tr.burstRing.visible = false;
          tr.curve.getPoint(rawU, tr.packet.position);
          tr.packet.rotation.y = elapsed * 3;
          tr.packetMat.color.setHex(isBad ? 0xff5a50 : 0xc5f38a);
          tr.packet.scale.setScalar(isBad ? 1.25 : 1.0);
        }
      });

      // Paired 3D power bar gauges (Physics V/R vs Reported reading)
      curReading.meters.forEach((m) => {
        const pb = powerBars[m.id - 1];
        if (!pb) return;
        const isBad = comp === m.id;
        const targetExpH = Math.max(0.18, (m.expected / 7.0) * MAX_BAR_HEIGHT);
        const targetRepH = Math.max(0.14, (Math.max(0, m.reported) / 7.0) * MAX_BAR_HEIGHT);
        pb.currentExpectedScale = THREE.MathUtils.damp(pb.currentExpectedScale, targetExpH, 8, dt);
        pb.currentReportedScale = THREE.MathUtils.damp(pb.currentReportedScale, targetRepH, 8, dt);
        pb.expectedBar.scale.set(1, pb.currentExpectedScale, 1);
        pb.expectedCap.position.y = 0.08 + pb.currentExpectedScale;
        pb.reportedBar.scale.set(1, pb.currentReportedScale, 1);
        pb.reportedCap.position.y = 0.08 + pb.currentReportedScale;
        pb.reportedMat.color.lerp(isBad ? _barBadColor : _barOkColor, Math.min(1, dt * 8));
        pb.reportedMat.emissive.lerp(isBad ? _barBadColor : _barOkColor, Math.min(1, dt * 8));
        pb.reportedMat.emissiveIntensity = isBad ? 1.35 : 0.72;
        pb.reportedCapMat.color.lerp(isBad ? _barBadCap : _barOkCap, Math.min(1, dt * 8));
      });

      // Sequential KCL scan cone only during Step 3 guided presentation
      if (curScanActive) {
        const scanIdx = Math.floor((elapsed * 0.9) % 4);
        const curHr = houses[scanIdx];
        if (curHr) {
          const isBad = comp === curHr.id;
          scanConeGroup.visible = true;
          scanConeGroup.position.x = THREE.MathUtils.damp(scanConeGroup.position.x, curHr.group.position.x, 7, dt);
          scanConeGroup.position.z = THREE.MathUtils.damp(scanConeGroup.position.z, curHr.group.position.z, 7, dt);
          const col = isBad ? 0xff4f45 : 0x56f5d8;
          scanConeMat.color.setHex(col);
          scanConeMat.opacity = isBad ? 0.22 : 0.14;
          scanBaseRingMat.color.setHex(col);
        }
      } else {
        scanConeGroup.visible = false;
      }

      // Single shockwave ripple on attack / restore
      shockwaves.forEach((sw) => {
        if (!sw.active) return;
        sw.age += dt;
        const t = sw.age / sw.duration;
        if (t >= 1) {
          sw.active = false;
          sw.mesh.visible = false;
          return;
        }
        const eased = 1 - Math.pow(1 - t, 3);
        sw.mesh.scale.set(1 + eased * sw.maxScale, 1 + eased * sw.maxScale, 1);
        sw.mat.opacity = (1 - t) * 0.75;
      });

      renderer.render(scene, camera);

      projectLabel('substation', substation.labelPos, curLabels, 'Substation · 230 V');
      projectLabel(
        'feeder',
        _tmpVec.set(RISER_POLE_X, WIRE_HEIGHT + 1.05, 0),
        curLabels,
        `Feeder ${fmt(curReading.feeder)} A`,
        false,
        Boolean(comp),
      );
      curReading.meters.forEach((m) => {
        const hr = houses[m.id - 1];
        if (!hr) return;
        const isBad = comp === m.id;
        projectLabel(
          `h${m.id}`,
          hr.labelPos,
          curLabels,
          `H${m.id} · ${fmt(m.reported)} A${isBad ? ' — Compromised' : ''}`,
          isBad,
          false,
        );
      });

      if (isSoftwareGl) afterDraw(tick);
      else frameId = requestAnimationFrame(tick);
    };

    if (isSoftwareGl) frameId = window.setTimeout(tick, 16);
    else frameId = requestAnimationFrame(tick);

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      resizeObserver.disconnect();
      controls.removeEventListener('start', cancelAutoCam);
      controls.dispose();
      textures.dispose();
      envTex.dispose();
      pulseCoreGeo.dispose();
      pulseTailGeo.dispose();
      packetGeo.dispose();
      burstGeo.dispose();
      barUnitGeo.dispose();
      barCapGeo.dispose();
      barPadGeo.dispose();
      barPadMat.dispose();
      expectedBarMat.dispose();
      expectedCapMat.dispose();
      scene.traverse((obj) => {
        if (obj instanceof THREE.Mesh || obj instanceof THREE.Line) {
          obj.geometry?.dispose();
          if (Array.isArray(obj.material)) obj.material.forEach((m) => m.dispose());
          else obj.material?.dispose();
        }
      });
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, []);

  const labelKeys = ['substation', 'feeder', 'h1', 'h2', 'h3', 'h4'];

  return (
    <div className="relative w-full aspect-[2.15/1] overflow-hidden bg-[#0c242b]">
      <div ref={mountRef} className="absolute inset-0 cursor-grab active:cursor-grabbing" />
      <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true">
        {labelKeys.map((key) => (
          <div
            key={key}
            ref={(el) => {
              labelElsRef.current[key] = el;
            }}
            className="absolute left-0 top-0 rounded-md border px-2 py-0.5 text-[11px] font-bold tracking-tight whitespace-nowrap opacity-0 transition-opacity duration-150"
          />
        ))}
      </div>
    </div>
  );
}
