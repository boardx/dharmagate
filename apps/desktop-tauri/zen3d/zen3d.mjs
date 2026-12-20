import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';

import { createSongPBRMaterials } from './pbr-materials.mjs';
import { createLotusPondWaterShader, createSongMountainSkyDome } from './shaders.mjs';
import {
  buildSculptedMonk,
  buildSongZenWorld,
  buildStoneLantern,
  buildBambooCluster,
  buildSongPineTree,
  buildWaterLotus,
  makeNameTagSprite,
} from './actors-and-world.mjs';

const SKY_THEMES = {
  dawn: {
    zenith: 0x162b34, horizon: 0xb9967a, sunGlow: 0xf4c47a, mountNear: 0x1b342d, mountFar: 0x3b5954,
    fog: 0x455a56, fogDensity: 0.015, sunCol: 0xffd296, sunInt: 1.45, hemiSky: 0xb8cdc6, hemiGnd: 0x1f2b22, hemiInt: 0.62,
    waterShallow: 0x164a46, waterDeep: 0x081e22, stars: 0.15, bloom: 0.26, sunDir: [0.42, 0.24, -0.87],
  },
  noon: {
    zenith: 0x265466, horizon: 0xa6c4bc, sunGlow: 0xffe8b8, mountNear: 0x214239, mountFar: 0x4e746c,
    fog: 0x6f8e86, fogDensity: 0.011, sunCol: 0xfff0d0, sunInt: 1.75, hemiSky: 0xd0e6df, hemiGnd: 0x2b3b2f, hemiInt: 0.72,
    waterShallow: 0x1c5e56, waterDeep: 0x0c2b2c, stars: 0.0, bloom: 0.18, sunDir: [0.25, 0.62, -0.74],
  },
  dusk: {
    zenith: 0x151c2e, horizon: 0xb0684b, sunGlow: 0xf59852, mountNear: 0x182226, mountFar: 0x3a3844,
    fog: 0x3e3539, fogDensity: 0.017, sunCol: 0xff9e5c, sunInt: 1.35, hemiSky: 0xc29278, hemiGnd: 0x1b171c, hemiInt: 0.56,
    waterShallow: 0x1a3338, waterDeep: 0x0b141a, stars: 0.42, bloom: 0.36, sunDir: [-0.48, 0.18, -0.86],
  },
  night: {
    zenith: 0x060e18, horizon: 0x19313b, sunGlow: 0xbcd6ff, mountNear: 0x0b191c, mountFar: 0x162b33,
    fog: 0x0d1b20, fogDensity: 0.018, sunCol: 0x9ec0f5, sunInt: 0.95, hemiSky: 0x496978, hemiGnd: 0x0c1412, hemiInt: 0.48,
    waterShallow: 0x0e282e, waterDeep: 0x050f14, stars: 0.95, bloom: 0.48, sunDir: [0.28, 0.38, -0.88],
  },
};

const BREATH_RHYTHMS = {
  '4-4-6': { phases: [['吸气 · 澄心安住', 4], ['止息 · 明净寂照', 4], ['呼气 · 放下万缘', 6]] },
  '4-7-8': { phases: [['轻吸 · 观息入丹田', 4], ['安住 · 身心舒缓', 7], ['长呼 · 烦恼消融', 8]] },
  '5-5':   { phases: [['吸气 · 觉知当下', 5], ['呼气 · 平和自在', 5]] },
};

export function createZen3DEngine(canvas, callbacks = {}) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setSize(canvas.clientWidth || window.innerWidth, canvas.clientHeight || window.innerHeight, false);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 0.92;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;

  const scene = new THREE.Scene();
  scene.fog = new THREE.FogExp2(SKY_THEMES.dawn.fog, (SKY_THEMES.dawn.fogDensity || 0.015) * 0.42);

  // Real IBL PBR Environment Reflections (bronze, gold, celadon & lacquer look authentic!)
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = 0.55;

  const camera = new THREE.PerspectiveCamera(
    46,
    (canvas.clientWidth || window.innerWidth) / Math.max(1, canvas.clientHeight || window.innerHeight),
    0.1,
    140
  );

  // Post-Processing Pipeline: RenderPass + UnrealBloomPass + OutputPass
  let composer = null;
  let bloomPass = null;
  let useBloom = true;
  try {
    composer = new EffectComposer(renderer);
    composer.addPass(new RenderPass(scene, camera));
    bloomPass = new UnrealBloomPass(
      new THREE.Vector2(canvas.clientWidth || window.innerWidth, canvas.clientHeight || window.innerHeight),
      0.26, // crisp refined strength
      0.55, // soft radius
      1.05  // HDR threshold — ONLY lanterns, lotus core, embers & halos bloom!
    );
    composer.addPass(bloomPass);
    composer.addPass(new OutputPass());
  } catch {
    composer = null;
    useBloom = false;
  }

  // Lighting Rig
  const hemiLight = new THREE.HemisphereLight(0xd8e2dc, 0x2a362c, 0.95);
  scene.add(hemiLight);

  const sunLight = new THREE.DirectionalLight(0xffd699, 2.2);
  sunLight.position.set(10, 12, -16);
  sunLight.castShadow = true;
  sunLight.shadow.mapSize.set(1024, 1024);
  sunLight.shadow.camera.near = 2;
  sunLight.shadow.camera.far = 42;
  sunLight.shadow.camera.left = -10;
  sunLight.shadow.camera.right = 10;
  sunLight.shadow.camera.top = 10;
  sunLight.shadow.camera.bottom = -10;
  sunLight.shadow.bias = -0.0005;
  scene.add(sunLight);

  // Warm interior sanctuary lantern fill so monks & scroll are richly lit without overexposure
  const altarWarmLight = new THREE.PointLight(0xffcb80, 1.15, 11, 1.5);
  altarWarmLight.position.set(0, 2.5, -1.6);
  scene.add(altarWarmLight);

  const frontFillLight = new THREE.PointLight(0xffe4b8, 0.72, 13, 1.6);
  frontFillLight.position.set(0, 2.8, 3.8);
  scene.add(frontFillLight);

  // Materials & Custom GLSL Sky + Water
  const mats = createSongPBRMaterials();
  const waterMat = createLotusPondWaterShader();
  const skyDome = createSongMountainSkyDome();
  scene.add(skyDome.mesh);

  // Soft-Bokeh Firefly & Falling Blossom Petal GPU Particles (ZERO harsh white squares!)
  const fireflyCount = 48;
  const ffPos = new Float32Array(fireflyCount * 3);
  const ffSeeds = [];
  for (let i = 0; i < fireflyCount; i++) {
    const a = Math.random() * Math.PI * 2;
    const r = 2.2 + Math.random() * 11.5;
    ffPos[i * 3] = Math.cos(a) * r;
    ffPos[i * 3 + 1] = 0.4 + Math.random() * 3.8;
    ffPos[i * 3 + 2] = Math.sin(a) * r;
    ffSeeds.push({ a, r, y: ffPos[i * 3 + 1], sp: 0.35 + Math.random() * 0.65, ph: Math.random() * Math.PI * 2 });
  }
  const ffGeo = new THREE.BufferGeometry();
  ffGeo.setAttribute('position', new THREE.BufferAttribute(ffPos, 3));
  const ffMat = new THREE.PointsMaterial({
    map: mats.glowSpriteTex,
    color: 0xffdf8c,
    size: 0.34,
    transparent: true,
    opacity: 0.88,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const fireflies = new THREE.Points(ffGeo, ffMat);
  scene.add(fireflies);

  const petalCount = 34;
  const ptPos = new Float32Array(petalCount * 3);
  for (let i = 0; i < petalCount; i++) {
    ptPos[i * 3] = (Math.random() - 0.5) * 16;
    ptPos[i * 3 + 1] = 0.5 + Math.random() * 6.5;
    ptPos[i * 3 + 2] = (Math.random() - 0.5) * 14;
  }
  const ptGeo = new THREE.BufferGeometry();
  ptGeo.setAttribute('position', new THREE.BufferAttribute(ptPos, 3));
  const ptMat = new THREE.PointsMaterial({
    map: mats.petalSpriteTex,
    color: 0xffdce4,
    size: 0.24,
    transparent: true,
    opacity: 0.72,
    depthWrite: false,
  });
  const petals = new THREE.Points(ptGeo, ptMat);
  scene.add(petals);

  // Scene Groups
  let world = null;
  let currentSpaceId = 'songfeng';
  const avatarsGroup = new THREE.Group();
  const fxGroup = new THREE.Group();
  const customPropsGroup = new THREE.Group();
  scene.add(avatarsGroup, fxGroup, customPropsGroup);

  // State
  let targetTheme = SKY_THEMES.dawn;
  let currentRhythm = '4-4-6';
  let showLotus = true;
  let quality = 'balanced';
  let ambientThrottle = false;
  let ambientAccum = 0;
  let bellSwingVel = 0;
  let bellAngle = 0;
  let incenseBoost = 0;

  let localAvatarProfile = { display_name: '青衫居士', avatar_style: 'scholar_tea', robe_color: '#2e4e42', skin_tone: '#f3d2b6', aura_color: '#96e4b8', hat_style: 'none', hand_prop: 'beads' };
  let localAvatarMesh = null;
  let aiGuideMesh = null;
  let companionMeshes = [];
  let localSeatIndex = 2;
  let localMoveTarget = null;
  const remotePeers = new Map();
  let customLayout = [];
  let activeBuildProp = null;

  // Dynamic VFX arrays (shockwave ripples, rising sky lanterns, speech bubbles)
  const ripples = [];
  const risingLanterns = [];
  const bubbles = [];

  // Smooth Damped Orbit Camera State
  const camState = {
    viewMode: 'free',
    autoWalk: false,
    yaw: 0.0,
    targetYaw: 0.0,
    pitch: 0.22,
    targetPitch: 0.22,
    dist: 6.8,
    targetDist: 6.8,
    lookAt: new THREE.Vector3(0, 1.05, -0.45),
    targetLookAt: new THREE.Vector3(0, 1.05, -0.45),
    dragging: false,
    lastX: 0,
    lastY: 0,
  };

  let currentSiteDNA = null;
  function buildSpace(spaceId, siteDNA) {
    currentSpaceId = spaceId || 'songfeng';
    if (siteDNA !== undefined) currentSiteDNA = siteDNA;
    if (world?.root) scene.remove(world.root);
    world = buildSongZenWorld(currentSpaceId, mats, waterMat, currentSiteDNA);
    scene.add(world.root);
    renderLocalAvatar();
    // No fake NPCs by default — only real connected peers (and opt-in AI guide if explicitly summoned)
    companionMeshes.forEach((m) => avatarsGroup.remove(m));
    companionMeshes = [];
    if (aiGuideMesh) {
      avatarsGroup.remove(aiGuideMesh);
      aiGuideMesh = null;
    }
  }

  function renderLocalAvatar() {
    if (localAvatarMesh) avatarsGroup.remove(localAvatarMesh);
    localAvatarMesh = buildSculptedMonk(localAvatarProfile, mats, false);
    const seat = world?.seatMeshes?.[localSeatIndex] || { x: 0, z: 1.95 };
    localAvatarMesh.position.set(seat.x, 0.25, seat.z);
    localAvatarMesh.lookAt(0, 0.25, -2.35);
    avatarsGroup.add(localAvatarMesh);
  }

  function spawnAiGuideAvatar(name = '玄奘小沙弥 ✦') {
    if (aiGuideMesh) avatarsGroup.remove(aiGuideMesh);
    aiGuideMesh = buildSculptedMonk(
      { display_name: name, avatar_style: 'little_monk', robe_color: '#4a5d4e', skin_tone: '#f3d2b6', aura_color: '#f7c96d', hat_style: 'none', hand_prop: 'lantern' },
      mats,
      true
    );
    aiGuideMesh.userData.aiName = name;
    const seat = world?.seatMeshes?.[9] || world?.seatMeshes?.[5] || { x: 1.95, z: -0.95 };
    aiGuideMesh.position.set(seat.x, 0.25, seat.z);
    aiGuideMesh.lookAt(0, 0.25, 0.6);
    avatarsGroup.add(aiGuideMesh);
  }

  function dismissAiGuideAvatar() {
    if (aiGuideMesh) {
      avatarsGroup.remove(aiGuideMesh);
      aiGuideMesh = null;
    }
  }

  function spawnGroundRipple(x, z, colorHex = 0xffe096) {
    const mat = new THREE.MeshBasicMaterial({ color: colorHex, transparent: true, opacity: 0.85, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false });
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.18, 0.26, 36), mat);
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(x, 0.23, z);
    fxGroup.add(ring);
    ripples.push({ mesh: ring, age: 0 });
  }

  function spawnSkyLantern(originPos) {
    const lan = new THREE.Group();
    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.12, 0.26, 12), mats.lanternGlow);
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.12, 0.015, 8, 16), mats.antiqueGold);
    rim.rotation.x = Math.PI / 2;
    rim.position.y = -0.12;
    lan.add(body, rim);
    lan.position.set(originPos.x + (Math.random() - 0.5) * 0.6, originPos.y + 0.85, originPos.z + (Math.random() - 0.5) * 0.6);
    fxGroup.add(lan);
    risingLanterns.push({ mesh: lan, age: 0, driftX: (Math.random() - 0.5) * 0.35, driftZ: -0.25 - Math.random() * 0.25 });
  }

  function spawnAvatarBubble(actor, text) {
    if (!actor || !text) return;
    const sp = makeNameTagSprite(String(text).slice(0, 14), true);
    sp.position.set(actor.position.x, actor.position.y + 1.82, actor.position.z);
    fxGroup.add(sp);
    bubbles.push({ sprite: sp, age: 0 });
  }

  function triggerBellVisual() {
    bellSwingVel = 0.28;
    spawnGroundRipple(1.02, -2.25, 0xffd57a);
    spawnGroundRipple(0, -2.28, 0xffe8a8);
  }

  function triggerIncenseVisual() {
    incenseBoost = 1.8;
    spawnGroundRipple(0, -2.28, 0xffb35c);
    spawnSkyLantern(new THREE.Vector3(0, 0.6, -2.28));
  }

  function triggerEmoteVisual(emoteType, actor, customLabel) {
    const target = actor || localAvatarMesh;
    if (!target) return;
    const labels = { bow: '🙏 合十礼佛', meditate: '🧘 盘腿入定', bell: '🔔 清音击磬', tea: '🍵 敬奉清茶', lantern: '🪷 放飞莲灯', incense: '🕯️ 敬上一炷香' };
    spawnAvatarBubble(target, customLabel || labels[emoteType] || '🪷 随喜');
    spawnGroundRipple(target.position.x, target.position.z, emoteType === 'lantern' ? 0xffe082 : 0x86efac);
    if (emoteType === 'lantern') spawnSkyLantern(target.position);
    if (emoteType === 'bell') triggerBellVisual();
    if (emoteType === 'incense') triggerIncenseVisual();
    target.userData.emotePulse = 1.0;
  }

  function rebuildCustomProps() {
    while (customPropsGroup.children.length) customPropsGroup.remove(customPropsGroup.children[0]);
    customLayout.forEach((item) => {
      let mesh = null;
      if (item.prop === 'lantern') mesh = buildStoneLantern(mats, false);
      else if (item.prop === 'bamboo') mesh = buildBambooCluster(3.6, 4);
      else if (item.prop === 'pine') mesh = buildSongPineTree(mats, 0.65);
      else if (item.prop === 'lotus_altar') mesh = buildWaterLotus(mats, true);
      else {
        mesh = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.36, 0.22, 16), mats.cedar);
        mesh.position.y = 0.11;
      }
      mesh.position.set(item.x || 0, 0.20, item.z || 0);
      mesh.rotation.y = item.rotY || 0;
      customPropsGroup.add(mesh);
    });
  }

  function applyQuality(q) {
    quality = q || 'balanced';
    if (quality === 'eco') {
      renderer.setPixelRatio(1);
      useBloom = false;
    } else if (quality === 'ultra') {
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
      useBloom = !!composer;
    } else {
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
      useBloom = !!composer;
    }
  }

  // Interactive Pointer Orbit, Zoom & Raycast (click seats, bell, or place props!)
  const raycaster = new THREE.Raycaster();
  const pointer = new THREE.Vector2();
  let downX = 0, downY = 0;

  canvas.addEventListener('pointerdown', (e) => {
    camState.dragging = true;
    camState.lastX = downX = e.clientX;
    camState.lastY = downY = e.clientY;
  });
  window.addEventListener('pointermove', (e) => {
    if (!camState.dragging) return;
    const dx = e.clientX - camState.lastX;
    const dy = e.clientY - camState.lastY;
    camState.lastX = e.clientX;
    camState.lastY = e.clientY;
    camState.targetYaw -= dx * 0.0055;
    camState.targetPitch = Math.max(0.05, Math.min(0.85, camState.targetPitch + dy * 0.004));
  });
  window.addEventListener('pointerup', (e) => {
    if (!camState.dragging) return;
    camState.dragging = false;
    if (Math.hypot(e.clientX - downX, e.clientY - downY) > 6) return;
    const rect = canvas.getBoundingClientRect();
    pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
    raycaster.setFromCamera(pointer, camera);
    if (!world?.root) return;
    const hits = raycaster.intersectObjects(world.root.children, true);
    for (const h of hits) {
      if (h.object.userData?.isBell) {
        triggerBellVisual();
        callbacks.onBellClick?.();
        return;
      }
      if (typeof h.object.userData?.seatIndex === 'number') {
        const idx = h.object.userData.seatIndex;
        const seat = world.seatMeshes[idx];
        if (seat) {
          localSeatIndex = idx;
          localMoveTarget = { x: seat.x, z: seat.z };
          spawnGroundRipple(seat.x, seat.z, 0x86efac);
          callbacks.onSeatClick?.(idx);
          return;
        }
      }
    }
    if (activeBuildProp && hits.length) {
      const pt = hits[0].point;
      if (Math.abs(pt.x) < 4.3 && Math.abs(pt.z) < 3.8) {
        customLayout.push({ prop: activeBuildProp, x: Number(pt.x.toFixed(2)), z: Number(pt.z.toFixed(2)), rotY: 0 });
        rebuildCustomProps();
        callbacks.onLayoutChange?.(customLayout);
      }
    }
  });
  canvas.addEventListener('wheel', (e) => {
    camState.targetDist = Math.max(3.4, Math.min(68.0, camState.targetDist + e.deltaY * 0.012));
  }, { passive: true });

  // Resize observer
  const handleResize = () => {
    const w = canvas.clientWidth || window.innerWidth;
    const h = Math.max(1, canvas.clientHeight || window.innerHeight);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    renderer.setSize(w, h, false);
    if (composer) composer.setSize(w, h);
  };
  window.addEventListener('resize', handleResize);

  // Initialize Default World
  buildSpace('songfeng');

  // Animation Loop
  const clock = new THREE.Clock();
  let lastBreathLabel = '';
  let frames = 0, fpsTimer = 0;

  function animate() {
    requestAnimationFrame(animate);
    const dt = Math.min(0.05, clock.getDelta());
    if (ambientThrottle) {
      ambientAccum += dt;
      if (ambientAccum < 0.032) return; // Smooth ~30fps low-power VisionOS glass backdrop
      ambientAccum = 0;
    }
    const t = clock.elapsedTime;

    // 1. Smoothly Interpolate Sky/Water/Fog/Lighting Theme (responsive 0.5s transition)
    const lerpCol = (c, hex) => c.lerp(new THREE.Color(hex), Math.min(1, dt * 5.2));
    lerpCol(skyDome.material.uniforms.uZenith.value, targetTheme.zenith);
    lerpCol(skyDome.material.uniforms.uHorizon.value, targetTheme.horizon);
    lerpCol(skyDome.material.uniforms.uSunGlow.value, targetTheme.sunGlow);
    lerpCol(skyDome.material.uniforms.uMountNear.value, targetTheme.mountNear);
    lerpCol(skyDome.material.uniforms.uMountFar.value, targetTheme.mountFar);
    skyDome.material.uniforms.uStars.value += (targetTheme.stars - skyDome.material.uniforms.uStars.value) * dt * 2.0;
    skyDome.material.uniforms.uTime.value = t;

    lerpCol(waterMat.uniforms.uShallowColor.value, targetTheme.waterShallow);
    lerpCol(waterMat.uniforms.uDeepColor.value, targetTheme.waterDeep);
    lerpCol(waterMat.uniforms.uSkyColor.value, targetTheme.horizon);
    lerpCol(waterMat.uniforms.uSunColor.value, targetTheme.sunGlow);
    waterMat.uniforms.uTime.value = t;

    lerpCol(scene.fog.color, targetTheme.fog);
    scene.fog.density += (targetTheme.fogDensity - scene.fog.density) * dt * 2.0;
    lerpCol(sunLight.color, targetTheme.sunCol);
    sunLight.intensity += (targetTheme.sunInt - sunLight.intensity) * dt * 2.0;
    lerpCol(hemiLight.color, targetTheme.hemiSky);
    hemiLight.intensity += (targetTheme.hemiInt - hemiLight.intensity) * dt * 2.0;
    if (bloomPass) bloomPass.strength += (targetTheme.bloom - bloomPass.strength) * dt * 2.0;

    // 2. Breath Rhythm Phase Calculation (drives Lotus + Monk Chest + Breath Label)
    const rObj = BREATH_RHYTHMS[currentRhythm] || BREATH_RHYTHMS['4-4-6'];
    const totalCycle = rObj.phases.reduce((s, p) => s + p[1], 0);
    let cyc = t % totalCycle;
    let breathFactor = 0.5;
    let curLabel = rObj.phases[0][0];
    for (let i = 0; i < rObj.phases.length; i++) {
      const [lbl, dur] = rObj.phases[i];
      if (cyc <= dur) {
        curLabel = lbl;
        const p = cyc / dur;
        breathFactor = i === 0 ? p : (i === rObj.phases.length - 1 ? 1 - p : 1);
        break;
      }
      cyc -= dur;
    }
    if (curLabel !== lastBreathLabel) {
      lastBreathLabel = curLabel;
      callbacks.onBreathPhase?.(curLabel);
    }

    // 3. Living World Animations (Lotus, Smoke, Bell, God-Rays, Koi, Cranes, Swaying Trees)
    if (world) {
      const canShowLotus = showLotus && !world.hasDeityStatue;
      world.lotusGroup.visible = canShowLotus;
      if (canShowLotus) {
        world.lotusGroup.rotation.y = t * 0.24;
        world.lotusGroup.position.y = 1.60 + Math.sin(t * 1.1) * 0.06 + breathFactor * 0.08;
        world.lotusGroup.scale.setScalar(0.92 + breathFactor * 0.16);
      }
      // Incense smoke GLSL
      if (world.smokeRibbon?.userData?.material) {
        incenseBoost = Math.max(0, incenseBoost - dt * 0.45);
        world.smokeRibbon.userData.material.uniforms.uTime.value = t;
        world.smokeRibbon.userData.material.uniforms.uIntensity.value = 1.0 + incenseBoost;
      }
      // Bell pendulum physics
      bellSwingVel += (-bellAngle * 18.0) * dt;
      bellSwingVel *= Math.pow(0.28, dt);
      bellAngle += bellSwingVel * dt * 4.5;
      if (world.bellPivot) world.bellPivot.rotation.z = bellAngle;

      // God-ray shimmer
      world.godRays.forEach(m => { m.uniforms.uTime.value = t; });
      // Stone lantern gentle candle flicker
      world.lanternLights.forEach((l, i) => { l.intensity = 2.1 + Math.sin(t * 3.4 + i * 1.7) * 0.22; });
      // Swaying bamboo & pines
      world.swayFoliage.forEach(f => { f.mesh.rotation.z = Math.sin(t * 0.75 + f.phase) * 0.028; });
      // Bobbing water lotuses
      world.floatingLotuses.forEach(fl => {
        fl.mesh.position.y = fl.baseY + Math.sin(t * 1.25 + fl.phase) * 0.025;
        fl.mesh.rotation.y = Math.sin(t * 0.3 + fl.phase) * 0.2;
      });
      // Swimming Koi fish
      world.koiList.forEach(k => {
        k.angle += k.speed * dt;
        const x = Math.cos(k.angle) * k.radius;
        const z = Math.sin(k.angle) * k.radius;
        k.mesh.position.set(x, k.y, z);
        k.mesh.rotation.y = -k.angle;
        if (k.mesh.userData.tail) k.mesh.userData.tail.rotation.y = Math.sin(t * 8.5 + k.radius) * 0.32;
      });
      // Soaring Song White Cranes
      world.cranes.forEach((c, idx) => {
        c.angle += c.speed * dt;
        const x = Math.cos(c.angle) * c.radius;
        const z = Math.sin(c.angle) * c.radius;
        c.mesh.position.set(x, c.height + Math.sin(t * 0.9 + idx) * 0.45, z);
        c.mesh.rotation.y = -c.angle;
        const flap = Math.sin(t * 3.8 + idx * 2.1) * 0.42;
        if (c.mesh.userData.leftWing) c.mesh.userData.leftWing.rotation.z = flap;
        if (c.mesh.userData.rightWing) c.mesh.userData.rightWing.rotation.z = -flap;
      });
    }

    // 4. Fireflies & Drifting Blossom Petals
    const ffAttr = ffGeo.attributes.position;
    for (let i = 0; i < fireflyCount; i++) {
      const s = ffSeeds[i];
      const a = s.a + Math.sin(t * 0.25 * s.sp + s.ph) * 0.22;
      ffAttr.setXYZ(i, Math.cos(a) * s.r, s.y + Math.sin(t * 1.1 * s.sp + s.ph) * 0.32, Math.sin(a) * s.r);
    }
    ffAttr.needsUpdate = true;

    const ptAttr = ptGeo.attributes.position;
    for (let i = 0; i < petalCount; i++) {
      let y = ptAttr.getY(i) - dt * 0.32;
      let x = ptAttr.getX(i) + Math.sin(t * 0.8 + i) * dt * 0.22;
      if (y < 0.05) { y = 6.5; x = (Math.random() - 0.5) * 16; }
      ptAttr.setXY(i, x, y);
    }
    ptAttr.needsUpdate = true;

    // 5. Monk Breathing, Cute Head/Ear Motion, Seat Movement & Emote Animations
    const animateMonk = (m, phaseOff = 0) => {
      if (!m?.userData?.body) return;
      const b = 1 + Math.sin(t * 1.1 + phaseOff) * 0.018 + breathFactor * 0.02;
      m.userData.body.scale.set(1, b, 1);
      if (m.userData.headGroup) {
        m.userData.headGroup.rotation.z = Math.sin(t * 0.85 + phaseOff) * 0.045;
        m.userData.headGroup.rotation.x = Math.sin(t * 0.55 + phaseOff * 1.3) * 0.035;
      }
      if (m.userData.earGroup) {
        m.userData.earGroup.rotation.z = Math.sin(t * 2.6 + phaseOff) * 0.04;
      }
      if (m.userData.halo) m.userData.halo.rotation.z = t * 0.35;
      if (m.userData.handLantern) m.userData.handLantern.position.y = 0.72 + Math.sin(t * 2.1 + phaseOff) * 0.04;
      if (m.userData.emotePulse > 0) {
        m.userData.emotePulse = Math.max(0, m.userData.emotePulse - dt * 1.2);
        m.userData.body.position.y = Math.sin(m.userData.emotePulse * Math.PI) * 0.14;
      }
    };
    if (localAvatarMesh) {
      if (localMoveTarget) {
        const dx = localMoveTarget.x - localAvatarMesh.position.x;
        const dz = localMoveTarget.z - localAvatarMesh.position.z;
        if (Math.hypot(dx, dz) < 0.04) {
          localAvatarMesh.position.x = localMoveTarget.x;
          localAvatarMesh.position.z = localMoveTarget.z;
          localAvatarMesh.lookAt(0, 0.25, -2.35);
          localMoveTarget = null;
          callbacks.onPoseChange?.();
        } else {
          localAvatarMesh.position.x += dx * dt * 4.5;
          localAvatarMesh.position.z += dz * dt * 4.5;
        }
      }
      animateMonk(localAvatarMesh, 0);
    }
    if (aiGuideMesh) animateMonk(aiGuideMesh, 1.4);
    companionMeshes.forEach((cm, idx) => animateMonk(cm, 2.2 + idx * 1.1));
    let remoteIdx = 0;
    remotePeers.forEach((rec) => {
      if (rec.targetPos) rec.mesh.position.lerp(rec.targetPos, Math.min(1, dt * 4.5));
      rec.mesh.lookAt(0, 0.25, -2.35);
      animateMonk(rec.mesh, (remoteIdx++) * 0.7);
    });

    // 6. VFX Lifecycles (Shockwave Ripples, Rising Sky Lanterns, Chat Bubbles)
    for (let i = ripples.length - 1; i >= 0; i--) {
      const r = ripples[i]; r.age += dt;
      r.mesh.scale.setScalar(1 + r.age * 3.8);
      r.mesh.material.opacity = Math.max(0, 0.85 * (1 - r.age / 1.4));
      if (r.age >= 1.4) { fxGroup.remove(r.mesh); ripples.splice(i, 1); }
    }
    for (let i = risingLanterns.length - 1; i >= 0; i--) {
      const l = risingLanterns[i]; l.age += dt;
      l.mesh.position.y += dt * 0.62;
      l.mesh.position.x += l.driftX * dt;
      l.mesh.position.z += l.driftZ * dt;
      l.mesh.rotation.y += dt * 0.5;
      if (l.age >= 9.0) { fxGroup.remove(l.mesh); risingLanterns.splice(i, 1); }
    }
    for (let i = bubbles.length - 1; i >= 0; i--) {
      const b = bubbles[i]; b.age += dt;
      b.sprite.position.y += dt * 0.14;
      b.sprite.material.opacity = Math.max(0, 1 - Math.max(0, b.age - 2.6) / 1.0);
      if (b.age >= 3.6) { fxGroup.remove(b.sprite); bubbles.splice(i, 1); }
    }

    // 7. Smooth Damped Orbit Camera
    if (camState.autoWalk) camState.targetYaw += dt * 0.14;
    camState.yaw += (camState.targetYaw - camState.yaw) * Math.min(1, dt * 6.0);
    camState.pitch += (camState.targetPitch - camState.pitch) * Math.min(1, dt * 6.0);
    camState.dist += (camState.targetDist - camState.dist) * Math.min(1, dt * 6.0);
    camState.lookAt.lerp(camState.targetLookAt, Math.min(1, dt * 5.0));

    const cx = camState.lookAt.x + Math.sin(camState.yaw) * Math.cos(camState.pitch) * camState.dist;
    const cy = camState.lookAt.y + Math.sin(camState.pitch) * camState.dist;
    const cz = camState.lookAt.z + Math.cos(camState.yaw) * Math.cos(camState.pitch) * camState.dist;
    camera.position.set(cx, Math.max(0.45, cy), cz);
    camera.lookAt(camState.lookAt);

    // 8. Render (Post-Processing Bloom or Fast Direct)
    if (useBloom && composer) composer.render();
    else renderer.render(scene, camera);

    // FPS Counter
    frames++; fpsTimer += dt;
    if (fpsTimer >= 1.0) {
      callbacks.onFps?.(Math.round(frames / fpsTimer));
      frames = 0; fpsTimer = 0;
    }
  }
  animate();

  return {
    setSpace(spaceId, siteDNA) { buildSpace(spaceId, siteDNA); },
    setSiteDNA(dna) { currentSiteDNA = dna || null; buildSpace(currentSpaceId, currentSiteDNA); },
    setLighting(name) { if (SKY_THEMES[name]) targetTheme = SKY_THEMES[name]; },
    setRhythm(name) { if (BREATH_RHYTHMS[name]) currentRhythm = name; },
    setShowLotus(v) { showLotus = Boolean(v); },
    setQuality(q) { applyQuality(q); },
    setAutoWalk(v) { camState.autoWalk = Boolean(v); },
    setAmbientMode(v) { ambientThrottle = Boolean(v); },
    setTabCinema(tab) {
      const presets = {
        home:     { yaw: 0.16,  pitch: 0.24, dist: 7.4,  look: [0, 1.1, -0.5],  light: 'dawn',  auto: true  },
        planet:   { yaw: -0.38, pitch: 0.30, dist: 9.6,  look: [0, 0.9, -0.2],  light: 'night', auto: true  },
        moments:  { yaw: 0.48,  pitch: 0.22, dist: 8.2,  look: [0, 1.0, -0.4],  light: 'dusk',  auto: true  },
        zen:      { yaw: 0.0,   pitch: 0.22, dist: 6.8,  look: [0, 1.05, -0.45],light: 'dawn',  auto: false },
        canon:    { yaw: 0.0,   pitch: 0.12, dist: 4.5,  look: [0, 1.55, -2.2], light: 'noon',  auto: false },
        practice: { yaw: 0.05,  pitch: 0.16, dist: 4.9,  look: [0, 1.35, -1.8], light: 'dusk',  auto: true  },
        sites:    { yaw: 0.52,  pitch: 0.36, dist: 11.4, look: [0, 0.85, 0.0],  light: 'noon',  auto: true  },
        notes:    { yaw: -0.28, pitch: 0.25, dist: 8.6,  look: [0, 1.05, -0.5], light: 'dawn',  auto: true  },
        avatar:   { yaw: 0.0,   pitch: 0.14, dist: 3.1,  look: [0, 0.85, 1.85], light: 'dawn',  auto: true  },
        models:   { yaw: -0.55, pitch: 0.28, dist: 10.2, look: [0, 1.0, -0.3],  light: 'night', auto: true  },
      };
      const p = presets[tab] || presets.home;
      camState.targetYaw = p.yaw;
      camState.targetPitch = p.pitch;
      camState.targetDist = p.dist;
      camState.targetLookAt.set(p.look[0], p.look[1], p.look[2]);
      if (SKY_THEMES[p.light]) targetTheme = SKY_THEMES[p.light];
      camState.autoWalk = p.auto;
    },
    spawnCelebrationShower() {
      for (let i = 0; i < 5; i++) {
        setTimeout(() => {
          spawnSkyLantern(new THREE.Vector3((i - 2) * 1.1, 0.5, -1.2 + (i % 2) * 0.8));
          spawnGroundRipple((i - 2) * 0.9, -0.8, 0xffe082);
        }, i * 160);
      }
    },
    setViewMode(mode) {
      camState.viewMode = mode;
      if (mode === 'cushion') {
        camState.targetYaw = 0; camState.targetPitch = 0.06; camState.targetDist = 6.2;
        camState.targetLookAt.set(0, 2.05, -2.35);
      } else if (mode === 'courtyard') {
        camState.targetYaw = 0.48; camState.targetPitch = 0.36; camState.targetDist = 22.0;
        camState.targetLookAt.set(0, 1.8, 2.0);
      } else if (mode === 'aerial') {
        camState.targetYaw = 0.62; camState.targetPitch = 0.56; camState.targetDist = 44.0;
        camState.targetLookAt.set(0, 1.2, 2.5);
      } else if (mode === 'free') {
        camState.targetYaw = 0.25; camState.targetPitch = 0.28; camState.targetDist = 28.0;
        camState.targetLookAt.set(0, 2.2, 4.0);
      } else {
        camState.targetYaw = 0; camState.targetPitch = 0.22; camState.targetDist = 6.8;
        camState.targetLookAt.set(0, 1.05, -0.45);
      }
    },
    triggerBell: triggerBellVisual,
    triggerIncense: triggerIncenseVisual,
    triggerEmote(emoteType, peerIdOpt = null, customLabel = '') {
      const actor = peerIdOpt && remotePeers.get(peerIdOpt) ? remotePeers.get(peerIdOpt).mesh : localAvatarMesh;
      triggerEmoteVisual(emoteType, actor, customLabel);
    },
    showChatBubble(text, peerIdOpt = null) {
      const actor = peerIdOpt === 'ai-host'
        ? aiGuideMesh
        : (peerIdOpt && remotePeers.get(peerIdOpt) ? remotePeers.get(peerIdOpt).mesh : localAvatarMesh);
      spawnAvatarBubble(actor, text);
      if (actor) spawnGroundRipple(actor.position.x, actor.position.z, 0xfbbf24);
    },
    setAiHostName(name) { spawnAiGuideAvatar(name || '玄奘小沙弥 ✦'); },
    sitOnSeat(idx) {
      const seat = world?.seatMeshes?.[idx];
      if (!seat) return;
      localSeatIndex = idx;
      localMoveTarget = { x: seat.x, z: seat.z };
      spawnGroundRipple(seat.x, seat.z, 0x86efac);
    },
    getPose() {
      if (localAvatarMesh) return { x: localAvatarMesh.position.x, z: localAvatarMesh.position.z, yaw: localAvatarMesh.rotation.y, seat: localSeatIndex };
      return { x: 0, z: 1.95, yaw: 0, seat: localSeatIndex };
    },
    setLocalAvatar(profile) {
      localAvatarProfile = { ...localAvatarProfile, ...profile };
      renderLocalAvatar();
    },
    upsertRemotePeer(peerId, data) {
      let rec = remotePeers.get(peerId);
      const palette = ['#3a5d4f', '#6b4c35', '#4c5f78', '#7b4e3a', '#486b5c', '#8a6238', '#525075', '#3d6e66', '#7c5348', '#4f6d4a'];
      const styles = ['scholar_tea', 'lotus_maiden', 'zen_cat', 'cloud_deer', 'jade_rabbit', 'monk_classic'];
      let h = 0; for (let i = 0; i < String(peerId).length; i++) h = (h * 31 + String(peerId).charCodeAt(i)) >>> 0;
      const baseAv = data.avatar || {};
      const enrichedAvatar = {
        display_name: baseAv.display_name || data.name || '同修',
        robe_color: baseAv.robe_color || palette[h % palette.length],
        avatar_style: baseAv.avatar_style || styles[h % styles.length],
        aura_color: baseAv.aura_color || '#96e4b8',
        ...baseAv,
      };
      const key = JSON.stringify(enrichedAvatar);
      if (!rec || rec.profileKey !== key) {
        if (rec) avatarsGroup.remove(rec.mesh);
        const mesh = buildSculptedMonk(enrichedAvatar, mats, false);
        avatarsGroup.add(mesh);
        rec = { mesh, profileKey: key, targetPos: null };
        remotePeers.set(peerId, rec);
      }
      if (data.pose) {
        const px = typeof data.pose.x === 'number' ? data.pose.x : 1.6;
        const pz = typeof data.pose.z === 'number' ? data.pose.z : 1.1;
        rec.targetPos = new THREE.Vector3(px, 0.25, pz);
        if (rec.mesh.position.lengthSq() < 0.01) rec.mesh.position.copy(rec.targetPos);
        rec.mesh.lookAt(0, 0.25, -2.35);
      }
      if (rec.mesh.userData.halo) rec.mesh.userData.halo.scale.setScalar(data.speaking ? 1.25 : 1.0);
    },
    removeRemotePeer(peerId) {
      const rec = remotePeers.get(peerId);
      if (rec) { avatarsGroup.remove(rec.mesh); remotePeers.delete(peerId); }
    },
    setBuildProp(propType) { activeBuildProp = propType || null; },
    rotateLastProp() {
      if (!customLayout.length) return;
      customLayout[customLayout.length - 1].rotY = ((customLayout[customLayout.length - 1].rotY || 0) + Math.PI / 4) % (Math.PI * 2);
      rebuildCustomProps();
      callbacks.onLayoutChange?.(customLayout);
    },
    undoProp() {
      customLayout.pop();
      rebuildCustomProps();
      callbacks.onLayoutChange?.(customLayout);
    },
    clearProps() {
      customLayout = [];
      rebuildCustomProps();
      callbacks.onLayoutChange?.(customLayout);
    },
    loadLayout(items) {
      customLayout = Array.isArray(items) ? items.slice() : [];
      rebuildCustomProps();
    },
    getLayout() { return customLayout.slice(); },
  };
}

if (typeof window !== 'undefined') {
  window.createZen3DEngine = createZen3DEngine;
}
