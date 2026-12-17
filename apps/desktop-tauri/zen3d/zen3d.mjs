import * as THREE from 'three';

/**
 * DharmaGate Zen 3D Engine (Offline Three.js 0.187 WebGL)
 * Covers Rounds 1-9:
 * - R1: ACESFilmic WebGLRenderer, soft shadows, exponential fog, DPR scaling
 * - R2: 8 distinct parametric 3D Zen spaces across 4 contemplation scenarios
 * - R3: Procedural 4-time-of-day sky dome (dawn/noon/dusk/night) + starfield + smooth light lerp
 * - R4: Interactive 3D temple bell (click/B -> expanding golden sound rings), incense burner + smoke, stone lanterns
 * - R5: Multi-layered 3D Golden Breathing Lotus (4-4-6 / 4-7-8 / 5-5 rhythms)
 * - R6: Smooth damped orbit camera, WASD/Arrow walking, Auto-Walk meditation, 3 camera presets
 * - R7: Multi-layer spatial WebAudio (pine wind, brook/rain, singing bowl bell, wooden fish) synced with Rust API
 * - R8: Animated lotus pond ripples, swaying bamboo/pines, floating fireflies/petals
 * - R9: Quality tiers (eco/balanced/ultra), FPS telemetry, auto-dim HUD, pure mode
 */

const SKY_THEMES = {
  dawn:  { top: 0x162926, horizon: 0xc99262, fog: 0x3b4a42, sun: 0xffd19e, sunPos: [18, 11, -24], sunInt: 1.55, amb: 0x5c756b, ambInt: 0.72, stars: 0.15, lampInt: 1.4 },
  noon:  { top: 0x2a564f, horizon: 0xb7cfc4, fog: 0x7b988e, sun: 0xfff6e5, sunPos: [14, 28, -12], sunInt: 1.85, amb: 0x8ea89d, ambInt: 0.95, stars: 0.0,  lampInt: 0.3 },
  dusk:  { top: 0x18192a, horizon: 0xb86f4d, fog: 0x3a2f38, sun: 0xff9f68, sunPos: [-22, 8, -20], sunInt: 1.35, amb: 0x4c4456, ambInt: 0.62, stars: 0.45, lampInt: 2.1 },
  night: { top: 0x060d0b, horizon: 0x162b24, fog: 0x0c1814, sun: 0x9ec5e6, sunPos: [-12, 22, -26], sunInt: 0.65, amb: 0x203830, ambInt: 0.48, stars: 1.0,  lampInt: 3.0 },
};

const BREATH_RHYTHMS = {
  '4-4-6': { inhale: 4, hold: 4, exhale: 6, label: '4-4-6 止观数息' },
  '4-7-8': { inhale: 4, hold: 7, exhale: 8, label: '4-7-8 深沉安眠' },
  '5-5':   { inhale: 5, hold: 1, exhale: 5, label: '5-5 平衡安住' },
};

export function createZen3DEngine(canvas, callbacks = {}) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.08;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;

  const scene = new THREE.Scene();
  scene.fog = new THREE.FogExp2(0x3b4a42, 0.022);

  const camera = new THREE.PerspectiveCamera(52, window.innerWidth / window.innerHeight, 0.1, 160);
  camera.position.set(0, 1.55, 5.2);

  // Lights
  const hemiLight = new THREE.HemisphereLight(0x8ea89d, 0x1c2822, 0.75);
  scene.add(hemiLight);

  const dirLight = new THREE.DirectionalLight(0xffd19e, 1.55);
  dirLight.position.set(18, 11, -24);
  dirLight.castShadow = true;
  dirLight.shadow.mapSize.set(1024, 1024);
  dirLight.shadow.camera.near = 2;
  dirLight.shadow.camera.far = 70;
  const d = 18;
  dirLight.shadow.camera.left = -d;
  dirLight.shadow.camera.right = d;
  dirLight.shadow.camera.top = d;
  dirLight.shadow.camera.bottom = -d;
  scene.add(dirLight);

  // Procedural Sky Dome (Round 3)
  const skyGeo = new THREE.SphereGeometry(110, 32, 20);
  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: {
      uTop: { value: new THREE.Color(SKY_THEMES.dawn.top) },
      uHorizon: { value: new THREE.Color(SKY_THEMES.dawn.horizon) },
    },
    vertexShader: `varying vec3 vPos; void main(){ vPos = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
    fragmentShader: `uniform vec3 uTop; uniform vec3 uHorizon; varying vec3 vPos;
      void main(){ float h = clamp(normalize(vPos).y * 1.4, 0.0, 1.0);
      vec3 col = mix(uHorizon, uTop, pow(h, 0.65)); gl_FragColor = vec4(col, 1.0); }`,
  });
  const skyDome = new THREE.Mesh(skyGeo, skyMat);
  scene.add(skyDome);

  // Starfield (visible at dusk/night)
  const starCount = 450;
  const starPos = new Float32Array(starCount * 3);
  for (let i = 0; i < starCount; i++) {
    const theta = Math.random() * Math.PI * 2;
    const phi = Math.random() * Math.PI * 0.45;
    const r = 92;
    starPos[i * 3] = r * Math.sin(phi) * Math.cos(theta);
    starPos[i * 3 + 1] = r * Math.cos(phi) + 4;
    starPos[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta);
  }
  const starGeo = new THREE.BufferGeometry();
  starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
  const starMat = new THREE.PointsMaterial({ color: 0xf4e8c8, size: 0.65, transparent: true, opacity: 0.15 });
  const stars = new THREE.Points(starGeo, starMat);
  scene.add(stars);

  // Sun / Moon Disc
  const sunDisc = new THREE.Mesh(
    new THREE.SphereGeometry(2.4, 24, 24),
    new THREE.MeshBasicMaterial({ color: 0xffe4b8 })
  );
  scene.add(sunDisc);

  // World Container (rebuilt per Zen Space)
  const worldGroup = new THREE.Group();
  scene.add(worldGroup);

  // User-placed Custom Sanctuary Props Group (Step 4 Builder)
  const customPropsGroup = new THREE.Group();
  scene.add(customPropsGroup);
  let customLayout = [];

  // Local & Remote 3D Avatars Group (Step 3 & 5)
  const avatarsGroup = new THREE.Group();
  scene.add(avatarsGroup);
  let localAvatarMesh = null;
  let localAvatarProfile = {
    display_name: '行者', robe_color: '#3a5443', skin_tone: '#e8c4a2',
    hat_style: 'none', accessory: 'beads', aura_color: '#dfbd7e', posture: 'sit',
  };
  const remotePeers = new Map();

  // Shared Dynamic References
  let lanternLights = [];
  let swayObjects = [];
  let waterMesh = null;
  let bellMesh = null;
  let groundMesh = null;
  const bellWaves = [];

  // Interactive 3D Golden Breathing Lotus (Round 5)
  const lotusGroup = new THREE.Group();
  lotusGroup.position.set(0, 1.48, -1.6);
  const lotusPetals = [];
  const petalMat = new THREE.MeshStandardMaterial({
    color: 0xe6c47f, emissive: 0x8f6626, emissiveIntensity: 0.45,
    roughness: 0.35, metalness: 0.2, transparent: true, opacity: 0.88, side: THREE.DoubleSide,
  });
  for (let ring = 0; ring < 2; ring++) {
    const count = ring === 0 ? 8 : 12;
    const scale = ring === 0 ? 0.28 : 0.42;
    for (let i = 0; i < count; i++) {
      const pGeo = new THREE.SphereGeometry(scale, 12, 10);
      pGeo.scale(0.45, 1.0, 0.18);
      pGeo.translate(0, scale * 0.85, 0);
      const p = new THREE.Mesh(pGeo, petalMat);
      const holder = new THREE.Group();
      holder.rotation.y = (i / count) * Math.PI * 2 + ring * 0.26;
      p.rotation.x = ring === 0 ? 0.45 : 0.75;
      holder.add(p);
      lotusGroup.add(holder);
      lotusPetals.push({ mesh: p, baseTilt: ring === 0 ? 0.35 : 0.65, ring });
    }
  }
  const lotusCore = new THREE.Mesh(
    new THREE.SphereGeometry(0.14, 16, 16),
    new THREE.MeshBasicMaterial({ color: 0xfff0c2 })
  );
  lotusGroup.add(lotusCore);
  const lotusLight = new THREE.PointLight(0xffd78c, 1.2, 6);
  lotusGroup.add(lotusLight);
  scene.add(lotusGroup);

  // Floating Incense Smoke & Fireflies / Petals (Round 4 & 8)
  const moteCount = 120;
  const motePos = new Float32Array(moteCount * 3);
  const moteSpeeds = new Float32Array(moteCount);
  for (let i = 0; i < moteCount; i++) {
    motePos[i * 3] = (Math.random() - 0.5) * 24;
    motePos[i * 3 + 1] = Math.random() * 7 + 0.3;
    motePos[i * 3 + 2] = (Math.random() - 0.5) * 24;
    moteSpeeds[i] = 0.003 + Math.random() * 0.006;
  }
  const moteGeo = new THREE.BufferGeometry();
  moteGeo.setAttribute('position', new THREE.BufferAttribute(motePos, 3));
  const moteMat = new THREE.PointsMaterial({ color: 0xf3d48a, size: 0.085, transparent: true, opacity: 0.62, blending: THREE.AdditiveBlending, depthWrite: false });
  const motes = new THREE.Points(moteGeo, moteMat);
  scene.add(motes);

  // Incense smoke particles above burner (x=0, z=-1.6) — Song-Dynasty spiraling sandalwood wisps
  const smokeCount = 42;
  const smokePos = new Float32Array(smokeCount * 3);
  for (let i = 0; i < smokeCount; i++) {
    smokePos[i * 3] = (Math.random() - 0.5) * 0.08;
    smokePos[i * 3 + 1] = 0.6 + Math.random() * 2.1;
    smokePos[i * 3 + 2] = -1.6 + (Math.random() - 0.5) * 0.08;
  }
  const smokeGeo = new THREE.BufferGeometry();
  smokeGeo.setAttribute('position', new THREE.BufferAttribute(smokePos, 3));
  const smokeMat = new THREE.PointsMaterial({ color: 0xeee8d8, size: 0.13, transparent: true, opacity: 0.34, depthWrite: false });
  const smokePoints = new THREE.Points(smokeGeo, smokeMat);
  scene.add(smokePoints);

  // Materials Library
  const mats = {
    wood: new THREE.MeshStandardMaterial({ color: 0x4b3324, roughness: 0.78 }),
    redWood: new THREE.MeshStandardMaterial({ color: 0x6b2c22, roughness: 0.7 }),
    stone: new THREE.MeshStandardMaterial({ color: 0x69706b, roughness: 0.9 }),
    sand: new THREE.MeshStandardMaterial({ color: 0xd7d1be, roughness: 0.95 }),
    brick: new THREE.MeshStandardMaterial({ color: 0x8f4e37, roughness: 0.88 }),
    moss: new THREE.MeshStandardMaterial({ color: 0x2f5339, roughness: 0.92 }),
    bamboo: new THREE.MeshStandardMaterial({ color: 0x3b6e45, roughness: 0.55 }),
    gold: new THREE.MeshStandardMaterial({ color: 0xd4a950, roughness: 0.3, metalness: 0.65 }),
    cushion: new THREE.MeshStandardMaterial({ color: 0x3a5443, roughness: 0.85 }),
    paper: new THREE.MeshStandardMaterial({ color: 0xece3cf, emissive: 0xc29855, emissiveIntensity: 0.38, roughness: 0.85 }),
    water: new THREE.MeshStandardMaterial({ color: 0x1e443e, roughness: 0.14, metalness: 0.45, transparent: true, opacity: 0.88 }),
  };

  function addTeaTable(parent, x, z, rotY = 0) {
    const g = new THREE.Group();
    const top = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.08, 0.65), mats.wood);
    top.position.y = 0.34; top.castShadow = true; top.receiveShadow = true; g.add(top);
    for (const lx of [-0.48, 0.48]) for (const lz of [-0.24, 0.24]) {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.34, 0.07), mats.wood);
      leg.position.set(lx, 0.17, lz); g.add(leg);
    }
    const pot = new THREE.Mesh(new THREE.SphereGeometry(0.11, 14, 12), mats.brick);
    pot.scale.set(1.1, 0.8, 1.1); pot.position.set(-0.18, 0.46, 0); g.add(pot);
    for (const cx of [0.14, 0.32]) {
      const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.035, 0.06, 12), mats.paper);
      cup.position.set(cx, 0.41, 0.08); g.add(cup);
    }
    g.position.set(x, 0, z); g.rotation.y = rotY; parent.add(g);
    return g;
  }

  function addFoldingScreen(parent, x, z, rotY = 0) {
    const g = new THREE.Group();
    for (let i = -1; i <= 1; i++) {
      const panel = new THREE.Mesh(new THREE.BoxGeometry(0.72, 1.85, 0.05), mats.paper);
      panel.position.set(i * 0.7, 0.95, Math.abs(i) * 0.14);
      panel.rotation.y = i * -0.25; panel.castShadow = true; g.add(panel);
      const frame = new THREE.Mesh(new THREE.BoxGeometry(0.76, 1.9, 0.03), mats.wood);
      frame.position.copy(panel.position); frame.rotation.copy(panel.rotation); g.add(frame);
    }
    g.position.set(x, 0, z); g.rotation.y = rotY; parent.add(g);
    return g;
  }

  function addZenInteriorRoom() {
    // Real tactile wooden interior room ("屋里体验"): planked floor, woven tatami mat, timber walls, rafters, lattice windows & volumetric sunbeams
    const roomW = 9.2, roomD = 8.4, roomH = 3.8;
    const floor = new THREE.Mesh(new THREE.BoxGeometry(roomW, 0.18, roomD), mats.wood);
    floor.position.set(0, 0.09, -0.4); floor.receiveShadow = true; worldGroup.add(floor);
    // Plank seam strips
    for (let x = -4.2; x <= 4.2; x += 0.6) {
      const seam = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.19, roomD), mats.stone);
      seam.position.set(x, 0.092, -0.4); worldGroup.add(seam);
    }
    // Woven Tatami Mat (草席)
    const tatami = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.05, 2.8), mats.sand);
    tatami.position.set(0, 0.20, 0.6); tatami.receiveShadow = true; worldGroup.add(tatami);

    // Back Sanctuary Wall + Hanging Calligraphy Scroll (禅字挂轴)
    const backWall = new THREE.Mesh(new THREE.BoxGeometry(roomW, roomH, 0.22), mats.paper);
    backWall.position.set(0, roomH / 2 + 0.1, -4.5); backWall.receiveShadow = true; worldGroup.add(backWall);
    const scrollCanvas = document.createElement('canvas');
    scrollCanvas.width = 256; scrollCanvas.height = 512;
    const sc = scrollCanvas.getContext('2d');
    sc.fillStyle = '#efe5cf'; sc.fillRect(0, 0, 256, 512);
    sc.strokeStyle = '#6b4f2b'; sc.lineWidth = 10; sc.strokeRect(10, 10, 236, 492);
    sc.fillStyle = '#1f2b24'; sc.font = 'bold 148px "Songti SC", Georgia, serif'; sc.textAlign = 'center';
    sc.fillText('禪', 128, 295);
    sc.font = '24px "Songti SC", serif'; sc.fillStyle = '#7a5a2d'; sc.fillText('安 住 當 下', 128, 390);
    const scrollTex = new THREE.CanvasTexture(scrollCanvas);
    const scrollMesh = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 2.15), new THREE.MeshStandardMaterial({ map: scrollTex, roughness: 0.9 }));
    scrollMesh.position.set(0, 2.15, -4.36); worldGroup.add(scrollMesh);

    // Left & Right Lattice Shoji Windows (花格木窗) with warm volumetric light shafts
    for (const side of [-1, 1]) {
      const wx = side * (roomW / 2 - 0.08);
      for (const z of [-4.4, -1.6, 1.2, 3.6]) {
        const post = new THREE.Mesh(new THREE.BoxGeometry(0.18, roomH, 0.18), mats.wood);
        post.position.set(wx, roomH / 2 + 0.1, z); post.castShadow = true; worldGroup.add(post);
      }
      const lowerWall = new THREE.Mesh(new THREE.BoxGeometry(0.16, 1.0, roomD), mats.wood);
      lowerWall.position.set(wx, 0.6, -0.4); worldGroup.add(lowerWall);
      // Translucent shoji window screen
      const shoji = new THREE.Mesh(
        new THREE.BoxGeometry(0.05, 1.9, 5.4),
        new THREE.MeshStandardMaterial({ color: 0xf7ebd2, emissive: 0xd9a864, emissiveIntensity: 0.25, transparent: true, opacity: 0.58 })
      );
      shoji.position.set(wx, 2.05, -1.2); worldGroup.add(shoji);
      // Lattice mullions
      for (let ly = 1.3; ly <= 2.8; ly += 0.45) {
        const bar = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.04, 5.4), mats.wood);
        bar.position.set(wx, ly, -1.2); worldGroup.add(bar);
      }
    }
    // Overhead Exposed Roof Rafters (房梁)
    for (let z = -4.2; z <= 3.6; z += 1.95) {
      const rafter = new THREE.Mesh(new THREE.BoxGeometry(roomW, 0.22, 0.2), mats.wood);
      rafter.position.set(0, roomH, z); rafter.castShadow = true; worldGroup.add(rafter);
    }
    // Soft Volumetric Sunbeam Slanting Through Window
    const beamMat = new THREE.MeshBasicMaterial({ color: 0xffe4b0, transparent: true, opacity: 0.07, side: THREE.DoubleSide, depthWrite: false });
    const sunBeam = new THREE.Mesh(new THREE.PlaneGeometry(3.6, 5.2), beamMat);
    sunBeam.position.set(-1.6, 1.8, -0.5); sunBeam.rotation.set(0.3, 0.6, -0.55);
    worldGroup.add(sunBeam);

    // Interior Tea Table & Folding Screen
    addTeaTable(worldGroup, -2.6, 0.4, 0.35);
    addFoldingScreen(worldGroup, 2.8, -2.5, -0.4);
  }

  // Step 3: Articulated 3D Zen Avatar Mesh (Sit / Walk Postures + Custom Robe/Hat/Accessory/Aura)
  function buildAvatarMesh(profile) {
    const g = new THREE.Group();
    const robeMat = new THREE.MeshStandardMaterial({ color: profile.robe_color || '#3a5443', roughness: 0.82 });
    const skinMat = new THREE.MeshStandardMaterial({ color: profile.skin_tone || '#e8c4a2', roughness: 0.68 });
    const auraColor = new THREE.Color(profile.aura_color || '#dfbd7e');
    const isSit = profile.posture !== 'walk';

    // Body / Robe
    if (isSit) {
      // Cross-legged meditation base
      const legs = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.44, 0.22, 18), robeMat);
      legs.position.y = 0.22; legs.castShadow = true; g.add(legs);
      const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.28, 0.52, 16), robeMat);
      torso.position.y = 0.56; torso.castShadow = true; g.add(torso);
    } else {
      const robe = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.32, 1.18, 16), robeMat);
      robe.position.y = 0.6; robe.castShadow = true; g.add(robe);
    }

    const headY = isSit ? 0.96 : 1.34;
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.16, 18, 16), skinMat);
    head.position.y = headY; head.castShadow = true; g.add(head);

    // Hat / Hair Style
    if (profile.hat_style === 'bamboo_hat') {
      const hat = new THREE.Mesh(new THREE.ConeGeometry(0.38, 0.16, 20), mats.sand);
      hat.position.y = headY + 0.14; g.add(hat);
    } else if (profile.hat_style === 'zen_cap') {
      const cap = new THREE.Mesh(new THREE.SphereGeometry(0.165, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.55), robeMat);
      cap.position.y = headY + 0.02; g.add(cap);
    }

    // Aura Halo Ring behind head
    const halo = new THREE.Mesh(
      new THREE.TorusGeometry(0.26, 0.015, 10, 32),
      new THREE.MeshBasicMaterial({ color: auraColor, transparent: true, opacity: 0.65 })
    );
    halo.position.set(0, headY, -0.14); g.add(halo);

    // Accessory (beads / lantern / scroll)
    if (profile.accessory === 'lantern') {
      const l = new THREE.Mesh(new THREE.SphereGeometry(0.09, 12, 12), mats.paper);
      l.position.set(0.28, isSit ? 0.52 : 0.95, 0.16); g.add(l);
      const pl = new THREE.PointLight(0xffd28a, 0.9, 4);
      pl.position.copy(l.position); g.add(pl);
    } else if (profile.accessory === 'scroll') {
      const sc = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.34, 10), mats.paper);
      sc.rotation.z = Math.PI / 2; sc.position.set(0, isSit ? 0.44 : 0.92, 0.24); g.add(sc);
    } else {
      const beads = new THREE.Mesh(new THREE.TorusGeometry(0.11, 0.016, 8, 18), mats.gold);
      beads.rotation.x = Math.PI / 2.2; beads.position.set(0, isSit ? 0.68 : 1.06, 0.15); g.add(beads);
    }

    // Floating Nameplate (Apple-grade sleek rounded dark-gold pill)
    const nc = document.createElement('canvas'); nc.width = 256; nc.height = 64;
    const nctx = nc.getContext('2d');
    nctx.fillStyle = 'rgba(12,20,17,0.78)';
    nctx.beginPath();
    if (nctx.roundRect) nctx.roundRect(24, 14, 208, 36, 18);
    else nctx.rect(24, 14, 208, 36);
    nctx.fill();
    nctx.strokeStyle = 'rgba(218,176,105,0.65)'; nctx.lineWidth = 1.5; nctx.stroke();
    nctx.fillStyle = '#f5efe0'; nctx.font = '500 20px "PingFang SC", -apple-system, sans-serif'; nctx.textAlign = 'center';
    nctx.fillText((profile.display_name || '行者').slice(0, 10), 128, 39);
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(nc), transparent: true, depthTest: false }));
    sprite.scale.set(0.86, 0.22, 1); sprite.position.y = headY + 0.38;
    g.add(sprite);

    g.userData.halo = halo;
    g.userData.posture = profile.posture;
    return g;
  }

  function renderLocalAvatar() {
    if (localAvatarMesh) avatarsGroup.remove(localAvatarMesh);
    localAvatarMesh = buildAvatarMesh(localAvatarProfile);
    localAvatarMesh.position.set(0, 0.16, 1.3);
    avatarsGroup.add(localAvatarMesh);
  }

  // Step 4: Sanctuary Builder Prop Spawner
  function spawnCustomProp(item) {
    let mesh;
    const { type, x, z, rotY = 0 } = item;
    if (type === 'cushion') {
      mesh = new THREE.Mesh(new THREE.CylinderGeometry(0.48, 0.54, 0.16, 20), mats.cushion);
      mesh.position.set(x, 0.22, z);
    } else if (type === 'lantern') {
      const g = new THREE.Group();
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.15, 0.9, 6), mats.stone);
      post.position.y = 0.45; g.add(post);
      const box = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.3, 0.3), mats.paper);
      box.position.y = 1.05; g.add(box);
      const pl = new THREE.PointLight(0xffca7a, 1.4, 8); pl.position.y = 1.05; g.add(pl);
      g.position.set(x, 0.15, z); mesh = g;
    } else if (type === 'burner') {
      mesh = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.14, 0.28, 18), mats.gold);
      mesh.position.set(x, 0.29, z);
    } else if (type === 'tea_table') {
      mesh = addTeaTable(customPropsGroup, x, z, rotY);
      mesh.position.y = 0.16;
      return mesh;
    } else if (type === 'screen') {
      mesh = addFoldingScreen(customPropsGroup, x, z, rotY);
      mesh.position.y = 0.16;
      return mesh;
    } else if (type === 'lotus_altar') {
      const g = new THREE.Group();
      const base = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.55, 0.55, 16), mats.wood);
      base.position.y = 0.28; g.add(base);
      const lotus = new THREE.Mesh(new THREE.SphereGeometry(0.28, 16, 12), mats.gold);
      lotus.scale.set(1.2, 0.65, 1.2); lotus.position.y = 0.7; g.add(lotus);
      g.position.set(x, 0.16, z); mesh = g;
    } else if (type === 'pine') {
      const g = new THREE.Group();
      const t = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.16, 2.2, 8), mats.wood); t.position.y = 1.1; g.add(t);
      const f = new THREE.Mesh(new THREE.ConeGeometry(1.1, 1.8, 8), mats.moss); f.position.y = 2.4; g.add(f);
      g.position.set(x, 0.15, z); mesh = g;
    } else {
      const g = new THREE.Group();
      for (let i = 0; i < 4; i++) {
        const b = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.05, 3.8, 8), mats.bamboo);
        b.position.set((i - 1.5) * 0.18, 1.9, (i % 2) * 0.15); g.add(b);
      }
      g.position.set(x, 0.15, z); mesh = g;
    }
    mesh.rotation.y = rotY;
    customPropsGroup.add(mesh);
    return mesh;
  }

  function rebuildCustomProps() {
    while (customPropsGroup.children.length) customPropsGroup.remove(customPropsGroup.children[0]);
    for (const item of customLayout) spawnCustomProp(item);
  }

  function addLantern(x, z) {
    const g = new THREE.Group();
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.3, 0.35, 6), mats.stone);
    base.position.y = 0.175; base.castShadow = true; g.add(base);
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.14, 0.75, 6), mats.stone);
    post.position.y = 0.72; post.castShadow = true; g.add(post);
    const box = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.32, 0.32), mats.paper);
    box.position.y = 1.24; g.add(box);
    const roof = new THREE.Mesh(new THREE.ConeGeometry(0.38, 0.25, 6), mats.stone);
    roof.position.y = 1.52; roof.castShadow = true; g.add(roof);
    const light = new THREE.PointLight(0xffc978, 1.6, 9);
    light.position.y = 1.26; g.add(light);
    lanternLights.push(light);
    g.position.set(x, 0, z);
    worldGroup.add(g);
  }

  function addMeditationAltar() {
    // Cushion (蒲团)
    const cushion = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.62, 0.16, 24), mats.cushion);
    cushion.position.set(0, 0.08, 1.3); cushion.receiveShadow = true; cushion.castShadow = true;
    worldGroup.add(cushion);
    // Low wooden table
    const table = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.36, 0.65), mats.wood);
    table.position.set(0, 0.18, -1.6); table.castShadow = true; table.receiveShadow = true;
    worldGroup.add(table);
    // Bronze Incense Burner (香炉)
    const burner = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.13, 0.2, 18), mats.gold);
    burner.position.set(0, 0.46, -1.6); burner.castShadow = true;
    worldGroup.add(burner);

    // Round 1 (Soul 3D Party): 6 interactive glowing lotus seats around the incense altar
    seatMeshes.length = 0;
    const seatCoords = [
      [-1.75, -0.35], [-1.35, 1.05], [0, 1.55],
      [1.35, 1.05], [1.75, -0.35], [0, -0.55],
    ];
    seatCoords.forEach(([sx, sz], idx) => {
      const seatGroup = new THREE.Group();
      const pad = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.48, 0.14, 24), mats.cushion);
      pad.position.y = 0.07; pad.receiveShadow = true; pad.castShadow = true;
      pad.userData.seatIndex = idx;
      seatGroup.add(pad);
      const rim = new THREE.Mesh(
        new THREE.TorusGeometry(0.45, 0.022, 10, 32),
        new THREE.MeshBasicMaterial({ color: 0xdfbd7e, transparent: true, opacity: 0.65 })
      );
      rim.rotation.x = Math.PI / 2; rim.position.y = 0.15;
      rim.userData.seatIndex = idx;
      seatGroup.add(rim);
      seatGroup.position.set(sx, 0.12, sz);
      seatGroup.userData.seatIndex = idx;
      worldGroup.add(seatGroup);
      seatMeshes.push({ group: seatGroup, pad, rim, x: sx, z: sz, index: idx });
    });
    // Interactive 3D Singing Bowl Bell (案前引磬)
    const bell = new THREE.Mesh(new THREE.SphereGeometry(0.15, 20, 14, 0, Math.PI * 2, Math.PI * 0.35, Math.PI * 0.65), mats.gold);
    bell.position.set(0.45, 0.46, -1.55); bell.castShadow = true;
    bell.userData.isBell = true;
    worldGroup.add(bell);
    bellMesh = bell;
  }

  function addPineTree(x, z, scale = 1) {
    const g = new THREE.Group();
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.12 * scale, 0.2 * scale, 2.8 * scale, 8), mats.wood);
    trunk.position.y = 1.4 * scale; trunk.castShadow = true; g.add(trunk);
    for (let i = 0; i < 3; i++) {
      const foliage = new THREE.Mesh(new THREE.ConeGeometry((1.4 - i * 0.3) * scale, 1.4 * scale, 8), mats.moss);
      foliage.position.y = (2.4 + i * 0.9) * scale; foliage.castShadow = true; g.add(foliage);
    }
    g.position.set(x, 0, z);
    worldGroup.add(g);
    swayObjects.push({ obj: g, phase: Math.random() * 6.28, amp: 0.018 });
  }

  function addBamboo(x, z) {
    const h = 4.5 + Math.random() * 3.0;
    const stalk = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.06, h, 8), mats.bamboo);
    stalk.position.set(x, h / 2, z); stalk.castShadow = true;
    worldGroup.add(stalk);
    swayObjects.push({ obj: stalk, phase: Math.random() * 6.28, amp: 0.032 });
  }

  // Round 2: Distinct 3D Architecture per Zen Space
  function buildSpace(spaceId) {
    while (worldGroup.children.length) worldGroup.remove(worldGroup.children[0]);
    lanternLights = [];
    swayObjects = [];
    waterMesh = null;
    bellMesh = null;

    // Distant mountain ring (every sanctuary)
    for (let i = 0; i < 16; i++) {
      const ang = (i / 16) * Math.PI * 2;
      const dist = 38 + (i % 3) * 9;
      const mh = 8 + (i * 7 % 11);
      const mtn = new THREE.Mesh(new THREE.ConeGeometry(12 + (i % 4) * 3, mh, 7), mats.moss);
      mtn.position.set(Math.cos(ang) * dist, mh * 0.42, Math.sin(ang) * dist);
      worldGroup.add(mtn);
    }

    // Ground plane tailored to scenario
    const groundMat = spaceId === 'zen-dry-garden' ? mats.sand
      : spaceId === 'zen-nalanda-m9' ? mats.brick
      : spaceId === 'zen-chan-hall' || spaceId === 'zen-sutra-library' ? mats.wood
      : mats.moss;
    const ground = new THREE.Mesh(new THREE.CircleGeometry(42, 48), groundMat);
    ground.rotation.x = -Math.PI / 2;
    ground.receiveShadow = true;
    worldGroup.add(ground);
    groundMesh = ground;

    addMeditationAltar();
    if (['zen-pine-hermitage', 'zen-chan-hall', 'zen-sutra-library'].includes(spaceId)) {
      addZenInteriorRoom();
    }

    if (spaceId === 'zen-dry-garden') {
      // Karesansui raked ripples & Zen boulders
      for (let r = 2.5; r <= 9.5; r += 1.0) {
        const ring = new THREE.Mesh(new THREE.RingGeometry(r, r + 0.06, 48), mats.stone);
        ring.rotation.x = -Math.PI / 2; ring.position.y = 0.01; worldGroup.add(ring);
      }
      [[ -3.2, -4.5, 1.1 ], [ 3.6, -5.2, 0.85 ], [ 0.5, -7.0, 1.3 ]].forEach(([x, z, s]) => {
        const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(s, 1), mats.stone);
        rock.scale.set(1.3, 0.72, 1.0); rock.position.set(x, s * 0.4, z); rock.castShadow = true; worldGroup.add(rock);
      });
      addLantern(-3.4, -1.8); addLantern(3.4, -1.8);
      addPineTree(-7, -8, 1.2); addPineTree(7, -9, 1.1);
    } else if (spaceId === 'zen-nalanda-m9') {
      // Nalanda M9 brick monastery courtyard & stupa
      const stupaBase = new THREE.Mesh(new THREE.BoxGeometry(3.2, 1.1, 3.2), mats.brick);
      stupaBase.position.set(0, 0.55, -7.2); stupaBase.castShadow = true; worldGroup.add(stupaBase);
      const stupaDome = new THREE.Mesh(new THREE.SphereGeometry(1.25, 24, 16, 0, Math.PI * 2, 0, Math.PI / 2), mats.brick);
      stupaDome.position.set(0, 1.1, -7.2); stupaDome.castShadow = true; worldGroup.add(stupaDome);
      for (let x = -8; x <= 8; x += 4) {
        for (const z of [-10, 6]) {
          const pillar = new THREE.Mesh(new THREE.BoxGeometry(0.65, 3.6, 0.65), mats.brick);
          pillar.position.set(x, 1.8, z); pillar.castShadow = true; worldGroup.add(pillar);
        }
      }
      addLantern(-2.8, -3.5); addLantern(2.8, -3.5);
    } else if (spaceId === 'zen-baoguo-corridor') {
      // Red-pillar walking corridor
      const floor = new THREE.Mesh(new THREE.BoxGeometry(4.4, 0.14, 34), mats.stone);
      floor.position.set(0, 0.07, -10); floor.receiveShadow = true; worldGroup.add(floor);
      for (let z = 4; z >= -24; z -= 4) {
        for (const x of [-2.1, 2.1]) {
          const col = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.18, 3.8, 12), mats.redWood);
          col.position.set(x, 1.9, z); col.castShadow = true; worldGroup.add(col);
        }
        const beam = new THREE.Mesh(new THREE.BoxGeometry(4.8, 0.22, 0.26), mats.wood);
        beam.position.set(0, 3.8, z); worldGroup.add(beam);
        if (z % 8 === 0) addLantern(z % 16 === 0 ? -1.8 : 1.8, z);
      }
    } else if (spaceId === 'zen-bamboo-path') {
      // Stepping stone path + swaying bamboo grove
      for (let z = 4; z >= -22; z -= 1.35) {
        const stone = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.5, 0.08, 12), mats.stone);
        stone.position.set(Math.sin(z * 0.3) * 0.35, 0.04, z); stone.receiveShadow = true; worldGroup.add(stone);
      }
      for (let i = 0; i < 48; i++) {
        const side = i % 2 === 0 ? -1 : 1;
        addBamboo(side * (2.2 + Math.random() * 6.5), 4 - Math.random() * 28);
      }
      addLantern(-2.2, -3.5); addLantern(2.2, -10.5);
    } else if (spaceId === 'zen-chan-hall') {
      // Grand meditation hall with sangha cushions & glowing lotus lamps
      for (let row = 0; row < 3; row++) {
        for (const x of [-3.4, -1.7, 1.7, 3.4]) {
          const z = -2.5 - row * 2.2;
          const c = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.46, 0.14, 16), mats.cushion);
          c.position.set(x, 0.07, z); worldGroup.add(c);
          const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.09, 10, 10), mats.paper);
          lamp.position.set(x, 0.32, z - 0.55); worldGroup.add(lamp);
        }
      }
      addLantern(-4.5, -2); addLantern(4.5, -2);
    } else if (spaceId === 'zen-lotus-pavilion') {
      // Animated Lotus Pond + wooden deck
      const deck = new THREE.Mesh(new THREE.BoxGeometry(5.6, 0.25, 5.2), mats.wood);
      deck.position.set(0, 0.12, 0.2); deck.receiveShadow = true; worldGroup.add(deck);
      const waterGeo = new THREE.PlaneGeometry(36, 36, 32, 32);
      waterMesh = new THREE.Mesh(waterGeo, mats.water);
      waterMesh.rotation.x = -Math.PI / 2; waterMesh.position.y = 0.03;
      worldGroup.add(waterMesh);
      for (let i = 0; i < 14; i++) {
        const ang = (i / 14) * Math.PI * 2;
        const r = 4.2 + (i % 3) * 2.1;
        const pad = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.45, 0.03, 16), mats.moss);
        pad.position.set(Math.cos(ang) * r, 0.05, Math.sin(ang) * r - 2.0);
        worldGroup.add(pad);
      }
      addLantern(-2.5, -2.0); addLantern(2.5, -2.0);
    } else if (spaceId === 'zen-sutra-library') {
      // Sutra repository shelves & warm study lanterns
      for (const x of [-4.2, 4.2]) {
        const shelf = new THREE.Mesh(new THREE.BoxGeometry(0.6, 3.6, 7.5), mats.wood);
        shelf.position.set(x, 1.8, -3.0); shelf.castShadow = true; worldGroup.add(shelf);
      }
      addLantern(-2.6, -2.2); addLantern(2.6, -2.2);
    } else {
      // Default: Pine Wind Hermitage (松风茅蓬)
      const deck = new THREE.Mesh(new THREE.BoxGeometry(6.0, 0.22, 5.5), mats.wood);
      deck.position.set(0, 0.11, -0.2); deck.receiveShadow = true; worldGroup.add(deck);
      for (const x of [-2.8, 2.8]) {
        for (const z of [-2.8, 2.2]) {
          const post = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.14, 3.4, 10), mats.wood);
          post.position.set(x, 1.7, z); post.castShadow = true; worldGroup.add(post);
        }
      }
      addLantern(-3.2, -3.2); addLantern(3.2, -3.2);
      for (let i = 0; i < 12; i++) {
        const ang = (i / 12) * Math.PI * 2;
        addPineTree(Math.cos(ang) * (8 + (i % 3) * 2.5), Math.sin(ang) * (8 + (i % 2) * 3) - 3, 0.9 + (i % 3) * 0.25);
      }
    }
  }

  // Round 1: Interactive 6 lotus seats, click-to-move, incense beam & ground ripples
  const seatMeshes = [];
  const groundRipples = [];
  const incenseBeams = [];
  const floatingLanterns = [];
  const chatBubbles = [];
  let activeEmote = null; // { type, age, duration }
  let incenseStickCount = 0;
  let localMoveTarget = null;
  let localSeatIndex = 2;

  // Round 2: 3D Floating Chat/Emote Bubble above any Avatar (CanvasTexture Sprite)
  function spawnAvatarBubble(targetMesh, text) {
    if (!targetMesh || !text) return;
    const label = String(text).slice(0, 26);
    const cv = document.createElement('canvas');
    cv.width = 512; cv.height = 128;
    const ctx = cv.getContext('2d');
    if (ctx) {
      ctx.fillStyle = 'rgba(20, 34, 29, 0.88)';
      ctx.strokeStyle = 'rgba(223, 189, 126, 0.85)';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.roundRect(14, 18, 484, 88, 28);
      ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#f6f1e6';
      ctx.font = 'bold 30px "PingFang SC", "Noto Sans SC", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(label, 256, 62);
    }
    const tex = new THREE.CanvasTexture(cv);
    const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, opacity: 1, depthTest: false });
    const sp = new THREE.Sprite(mat);
    sp.scale.set(2.15, 0.54, 1);
    sp.position.set(targetMesh.position.x, targetMesh.position.y + 1.85, targetMesh.position.z);
    scene.add(sp);
    chatBubbles.push({ sprite: sp, target: targetMesh, age: 0, tex, mat });
  }

  // Round 2: 3D Sky/Water Lotus Lantern release (光遇级放灯仪式)
  function spawnFloatingLantern(originX = 0, originZ = 0) {
    const g = new THREE.Group();
    const base = new THREE.Mesh(
      new THREE.CylinderGeometry(0.18, 0.12, 0.08, 14),
      new THREE.MeshStandardMaterial({ color: 0xf6c478, emissive: 0xd98a2b, emissiveIntensity: 0.9 })
    );
    g.add(base);
    const flame = new THREE.Mesh(
      new THREE.SphereGeometry(0.08, 12, 10),
      new THREE.MeshBasicMaterial({ color: 0xfff0b8 })
    );
    flame.position.y = 0.1; g.add(flame);
    const pl = new THREE.PointLight(0xffcb74, 1.4, 5);
    pl.position.y = 0.14; g.add(pl);
    g.position.set(originX + (Math.random() - 0.5) * 0.5, 0.45, originZ + (Math.random() - 0.5) * 0.5);
    scene.add(g);
    floatingLanterns.push({ group: g, age: 0, driftX: (Math.random() - 0.5) * 0.25, driftZ: -0.18 - Math.random() * 0.2 });
  }

  function triggerEmoteVisual(emoteType, actorMesh = null, customLabel = '') {
    const target = actorMesh || localAvatarMesh;
    const labels = {
      bow: '🙏 合十礼佛',
      meditate: '🧘 盘腿入定',
      incense: '🕯️ 敬上心香',
      bell: '🔔 击磬回向',
      tea: '🍵 奉茶结缘',
      lantern: '🪷 放莲花灯',
    };
    const bubbleText = customLabel || labels[emoteType] || '🙏 随喜赞叹';
    if (target) {
      spawnAvatarBubble(target, bubbleText);
      spawnGroundRipple(target.position.x, target.position.z, emoteType === 'lantern' ? 0xfbbf24 : 0xffe099);
    }
    if (emoteType === 'incense') triggerIncenseVisual();
    if (emoteType === 'bell') triggerBellVisual();
    if (emoteType === 'lantern') {
      spawnFloatingLantern(target ? target.position.x : 0, target ? target.position.z : 0);
    }
    if (target === localAvatarMesh) {
      activeEmote = { type: emoteType, age: 0, duration: 2.0 };
    }
  }

  function spawnGroundRipple(x, z, colorHex = 0xffe099) {
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(0.08, 0.14, 32),
      new THREE.MeshBasicMaterial({ color: colorHex, transparent: true, opacity: 0.92, side: THREE.DoubleSide })
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(x, 0.23, z);
    scene.add(ring);
    groundRipples.push({ mesh: ring, age: 0 });
  }

  function triggerIncenseVisual() {
    // Plant a glowing incense stick inside the bronze burner (x=0, z=-1.6)
    incenseStickCount = (incenseStickCount + 1) % 12;
    const angle = (incenseStickCount / 12) * Math.PI * 2;
    const ox = Math.cos(angle) * 0.055;
    const oz = Math.sin(angle) * 0.055;
    const stick = new THREE.Mesh(
      new THREE.CylinderGeometry(0.008, 0.008, 0.34, 8),
      new THREE.MeshStandardMaterial({ color: 0x7c4a28, roughness: 0.8 })
    );
    stick.position.set(ox, 0.68, -1.6 + oz);
    worldGroup.add(stick);
    const ember = new THREE.Mesh(
      new THREE.SphereGeometry(0.018, 10, 10),
      new THREE.MeshBasicMaterial({ color: 0xff6b2b })
    );
    ember.position.set(ox, 0.85, -1.6 + oz);
    worldGroup.add(ember);
    // Golden ascending prayer pillar
    const beam = new THREE.Mesh(
      new THREE.CylinderGeometry(0.06, 0.24, 2.8, 20, 1, true),
      new THREE.MeshBasicMaterial({ color: 0xffdf96, transparent: true, opacity: 0.55, side: THREE.DoubleSide, depthWrite: false })
    );
    beam.position.set(0, 1.85, -1.6);
    scene.add(beam);
    incenseBeams.push({ mesh: beam, age: 0 });
    spawnGroundRipple(0, -1.6, 0xffc966);
  }

  // Round 4: Bell Strike Visual Wave
  function triggerBellVisual() {
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(0.14, 0.22, 36),
      new THREE.MeshBasicMaterial({ color: 0xffe099, transparent: true, opacity: 0.9, side: THREE.DoubleSide })
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(0.45, 0.52, -1.55);
    scene.add(ring);
    bellWaves.push({ mesh: ring, age: 0 });
  }

  // Click raycasting on 3D bell, 6 lotus seats, ground click-to-move, OR Sanctuary Builder prop
  let activeBuildProp = null;
  const raycaster = new THREE.Raycaster();
  const pointer = new THREE.Vector2();
  let pointerDownX = 0, pointerDownY = 0;

  canvas.addEventListener('click', (e) => {
    // Ignore drag-release so camera orbit never accidentally clicks/moves
    if (Math.hypot(e.clientX - pointerDownX, e.clientY - pointerDownY) > 6) return;
    pointer.x = (e.clientX / window.innerWidth) * 2 - 1;
    pointer.y = -(e.clientY / window.innerHeight) * 2 + 1;
    raycaster.setFromCamera(pointer, camera);

    if (activeBuildProp && groundMesh) {
      const gHits = raycaster.intersectObject(groundMesh);
      if (gHits.length) {
        const pt = gHits[0].point;
        const item = { type: activeBuildProp, x: Number(pt.x.toFixed(2)), z: Number(pt.z.toFixed(2)), rotY: 0 };
        customLayout.push(item);
        spawnCustomProp(item);
        callbacks.onLayoutChange?.(customLayout);
        return;
      }
    }
    if (bellMesh) {
      const hits = raycaster.intersectObject(bellMesh);
      if (hits.length) {
        triggerBellVisual();
        callbacks.onBellClick?.();
        return;
      }
    }
    // Check click on any of the 6 lotus seats
    if (seatMeshes.length) {
      const pads = seatMeshes.map(s => s.pad);
      const sHits = raycaster.intersectObjects(pads, false);
      if (sHits.length) {
        const idx = sHits[0].object.userData.seatIndex;
        const seat = seatMeshes[idx];
        if (seat) {
          localSeatIndex = idx;
          localMoveTarget = { x: seat.x, z: seat.z, faceAltar: true };
          spawnGroundRipple(seat.x, seat.z, 0x86efac);
          callbacks.onSeatClick?.(idx, seat.x, seat.z);
          return;
        }
      }
    }
    // Smooth 3D game Click-to-Move on ground
    if (groundMesh) {
      const gHits = raycaster.intersectObject(groundMesh);
      if (gHits.length) {
        const pt = gHits[0].point;
        const cx = Math.max(-7.2, Math.min(7.2, pt.x));
        const cz = Math.max(-6.2, Math.min(7.8, pt.z));
        localMoveTarget = { x: cx, z: cz, faceAltar: false };
        spawnGroundRipple(cx, cz, 0xffe099);
      }
    }
  });

  // Round 6 + Round 1 Game Upgrade: Smooth Damped Camera, Orbit, Zoom, WASD & Boundary Clamp
  const camState = {
    yaw: 0, targetYaw: 0, pitch: 0.08, targetPitch: 0.08,
    posX: 0, posZ: 4.8, posY: 1.55,
    zoomOffset: 0, targetZoomOffset: 0,
    dragging: false, lastX: 0, lastY: 0,
    autoWalk: false, viewMode: 'cushion',
    keys: new Set(),
  };

  canvas.addEventListener('pointerdown', (e) => {
    camState.dragging = true;
    camState.lastX = e.clientX; camState.lastY = e.clientY;
    pointerDownX = e.clientX; pointerDownY = e.clientY;
  });
  window.addEventListener('pointerup', () => { camState.dragging = false; });
  window.addEventListener('pointermove', (e) => {
    if (!camState.dragging) return;
    camState.targetYaw -= (e.clientX - camState.lastX) * 0.0045;
    camState.targetPitch = Math.max(-0.45, Math.min(0.65, camState.targetPitch - (e.clientY - camState.lastY) * 0.003));
    camState.lastX = e.clientX; camState.lastY = e.clientY;
    callbacks.onPoseChange?.(camState.posX, camState.posZ, camState.yaw);
  });
  canvas.addEventListener('wheel', (e) => {
    camState.targetZoomOffset = Math.max(-3.2, Math.min(5.5, camState.targetZoomOffset + e.deltaY * 0.0045));
  }, { passive: true });
  window.addEventListener('keydown', (e) => {
    if (['INPUT', 'TEXTAREA'].includes(document.activeElement?.tagName)) return;
    camState.keys.add(e.key.toLowerCase());
  });
  window.addEventListener('keyup', (e) => camState.keys.delete(e.key.toLowerCase()));

  // Runtime state
  let targetTheme = SKY_THEMES.dawn;
  let currentRhythm = '4-4-6';
  let quality = 'balanced';
  let showLotus = true;
  let fpsFrames = 0, fpsLast = performance.now(), fpsValue = 60;

  function applyQuality(q) {
    quality = q;
    const dpr = q === 'eco' ? 1 : q === 'ultra' ? Math.min(window.devicePixelRatio, 2) : Math.min(window.devicePixelRatio, 1.5);
    renderer.setPixelRatio(dpr);
    renderer.shadowMap.enabled = q !== 'eco';
    renderer.setSize(window.innerWidth, window.innerHeight, false);
  }
  window.addEventListener('resize', () => {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    applyQuality(quality);
  });
  applyQuality('balanced');
  buildSpace('zen-pine-hermitage');
  renderLocalAvatar();

  // Round 5: Permanent 3D AI Guide Avatar seated at Seat 5 (x=0, z=-0.55) facing the guests
  let aiGuideMesh = null;
  function spawnAiGuideAvatar(name = '玄奘小沙弥 ✦') {
    if (aiGuideMesh) avatarsGroup.remove(aiGuideMesh);
    aiGuideMesh = buildAvatarMesh({
      display_name: name,
      robe_color: '#2e4e42',
      skin_tone: '#edd0b4',
      aura_color: '#fbbf24',
      hat_style: 'none',
      accessory: 'scroll',
      posture: 'sit',
    });
    aiGuideMesh.position.set(1.42, 0.16, -0.95);
    aiGuideMesh.rotation.y = -0.35; // serene right-front dharma seat facing guests without blocking altar
    // Golden Song lotus dharma ring under AI Guide
    const guideRing = new THREE.Mesh(
      new THREE.RingGeometry(0.46, 0.54, 32),
      new THREE.MeshBasicMaterial({ color: 0xdfbd7e, transparent: true, opacity: 0.52, side: THREE.DoubleSide })
    );
    guideRing.rotation.x = -Math.PI / 2;
    guideRing.position.y = 0.02;
    aiGuideMesh.add(guideRing);
    avatarsGroup.add(aiGuideMesh);
  }
  spawnAiGuideAvatar();

  // Round 25: Graceful 3D Song White Crane Companion & Dusk/Night Fireflies
  const craneGroup = new THREE.Group();
  const craneWhite = new THREE.MeshStandardMaterial({ color: 0xf7f4eb, roughness: 0.55 });
  const craneBlack = new THREE.MeshStandardMaterial({ color: 0x1e2421, roughness: 0.7 });
  const craneRed = new THREE.MeshBasicMaterial({ color: 0xb83b28 });
  const craneBody = new THREE.Mesh(new THREE.SphereGeometry(0.16, 12, 10), craneWhite);
  craneBody.scale.set(0.8, 0.75, 1.8); craneGroup.add(craneBody);
  const craneNeck = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.045, 0.34, 8), craneWhite);
  craneNeck.position.set(0, 0.14, 0.28); craneNeck.rotation.x = 0.55; craneGroup.add(craneNeck);
  const craneHead = new THREE.Mesh(new THREE.SphereGeometry(0.055, 10, 8), craneWhite);
  craneHead.position.set(0, 0.28, 0.4); craneGroup.add(craneHead);
  const craneCrown = new THREE.Mesh(new THREE.SphereGeometry(0.028, 8, 8), craneRed);
  craneCrown.position.set(0, 0.33, 0.4); craneGroup.add(craneCrown);
  const wingGeo = new THREE.BoxGeometry(0.62, 0.025, 0.24);
  wingGeo.translate(0.31, 0, 0);
  const wingL = new THREE.Mesh(wingGeo, craneWhite);
  const wingR = new THREE.Mesh(wingGeo.clone().scale(-1, 1, 1), craneWhite);
  const tipL = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.028, 0.24), craneBlack);
  tipL.position.set(0.54, 0, 0); wingL.add(tipL);
  const tipR = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.028, 0.24), craneBlack);
  tipR.position.set(-0.54, 0, 0); wingR.add(tipR);
  craneGroup.add(wingL, wingR);
  craneGroup.position.set(3.5, 3.2, -2.0);
  scene.add(craneGroup);

  const fireflyCount = 24;
  const fireflyPos = new Float32Array(fireflyCount * 3);
  for (let i = 0; i < fireflyCount; i++) {
    fireflyPos[i * 3] = (Math.random() - 0.5) * 12;
    fireflyPos[i * 3 + 1] = 0.5 + Math.random() * 2.6;
    fireflyPos[i * 3 + 2] = (Math.random() - 0.5) * 10 - 1;
  }
  const fireflyGeo = new THREE.BufferGeometry();
  fireflyGeo.setAttribute('position', new THREE.BufferAttribute(fireflyPos, 3));
  const fireflyMat = new THREE.PointsMaterial({ color: 0xffe484, size: 0.12, transparent: true, opacity: 0.72, blending: THREE.AdditiveBlending, depthWrite: false });
  const fireflies = new THREE.Points(fireflyGeo, fireflyMat);
  scene.add(fireflies);

  // Round 5: Drifting golden lotus petals / Bodhi leaves
  const petalCount = 36;
  const petalPos = new Float32Array(petalCount * 3);
  for (let i = 0; i < petalCount; i++) {
    petalPos[i * 3] = (Math.random() - 0.5) * 14;
    petalPos[i * 3 + 1] = 1.5 + Math.random() * 5.5;
    petalPos[i * 3 + 2] = (Math.random() - 0.5) * 14;
  }
  const petalGeo = new THREE.BufferGeometry();
  petalGeo.setAttribute('position', new THREE.BufferAttribute(petalPos, 3));
  const driftPetalMat = new THREE.PointsMaterial({ color: 0xf7c98b, size: 0.14, transparent: true, opacity: 0.78 });
  const petals = new THREE.Points(petalGeo, driftPetalMat);
  scene.add(petals);
  let lowFpsStreak = 0;

  // Animation Loop
  const tmpColor = new THREE.Color();
  const clock = new THREE.Clock();
  function animate() {
    requestAnimationFrame(animate);
    const dt = Math.min(clock.getDelta(), 0.05);
    const t = clock.elapsedTime;

    // Smooth sky & lighting transitions (Round 3)
    skyMat.uniforms.uTop.value.lerp(tmpColor.setHex(targetTheme.top), dt * 2.2);
    skyMat.uniforms.uHorizon.value.lerp(tmpColor.setHex(targetTheme.horizon), dt * 2.2);
    scene.fog.color.lerp(tmpColor.setHex(targetTheme.fog), dt * 2.2);
    dirLight.color.lerp(tmpColor.setHex(targetTheme.sun), dt * 2.2);
    dirLight.intensity += (targetTheme.sunInt - dirLight.intensity) * dt * 2.2;
    dirLight.position.lerp(new THREE.Vector3(...targetTheme.sunPos), dt * 2.0);
    sunDisc.position.copy(dirLight.position).normalize().multiplyScalar(85);
    hemiLight.intensity += (targetTheme.ambInt - hemiLight.intensity) * dt * 2.2;
    starMat.opacity += (targetTheme.stars - starMat.opacity) * dt * 2.0;

    // Warm lantern flicker
    for (let i = 0; i < lanternLights.length; i++) {
      lanternLights[i].intensity = targetTheme.lampInt * (0.92 + Math.sin(t * 3.1 + i * 1.7) * 0.08);
    }

    // Swaying pines & bamboo (Round 8)
    for (const item of swayObjects) {
      item.obj.rotation.z = Math.sin(t * 0.9 + item.phase) * item.amp;
    }

    // Lotus pond ripples (Round 8)
    if (waterMesh) {
      const pos = waterMesh.geometry.attributes.position;
      for (let i = 0; i < pos.count; i++) {
        const vx = pos.getX(i), vy = pos.getY(i);
        pos.setZ(i, Math.sin(vx * 0.55 + t * 1.3) * 0.03 + Math.cos(vy * 0.5 + t * 1.1) * 0.03);
      }
      pos.needsUpdate = true;
    }

    // 3D Golden Breathing Lotus (Round 5)
    lotusGroup.visible = showLotus;
    if (showLotus) {
      const r = BREATH_RHYTHMS[currentRhythm] || BREATH_RHYTHMS['4-4-6'];
      const total = r.inhale + r.hold + r.exhale;
      const cyc = t % total;
      let breath = 0, phaseLabel = '吸气 · 觉知气息';
      if (cyc < r.inhale) { breath = cyc / r.inhale; phaseLabel = '吸气 · 觉知气息'; }
      else if (cyc < r.inhale + r.hold) { breath = 1; phaseLabel = '止息 · 澄明寂静'; }
      else { breath = 1 - (cyc - r.inhale - r.hold) / r.exhale; phaseLabel = '呼气 · 放下杂念'; }
      callbacks.onBreathPhase?.(phaseLabel, breath);

      lotusGroup.rotation.y = t * 0.14;
      lotusGroup.position.y = 1.45 + Math.sin(t * 0.9) * 0.05 + breath * 0.08;
      lotusLight.intensity = 0.8 + breath * 1.2;
      for (const p of lotusPetals) {
        p.mesh.rotation.x = p.baseTilt + breath * (p.ring === 0 ? 0.35 : 0.48);
      }
    }

    // Incense smoke & floating fireflies
    const sp = smokeGeo.attributes.position;
    for (let i = 0; i < smokeCount; i++) {
      let y = sp.getY(i) + dt * 0.28;
      if (y > 2.3) y = 0.55;
      sp.setY(i, y);
      sp.setX(i, Math.sin(t * 1.2 + y * 3.0 + i) * 0.08 * (y - 0.5));
    }
    sp.needsUpdate = true;

    const mp = moteGeo.attributes.position;
    for (let i = 0; i < moteCount; i++) {
      let y = mp.getY(i) + moteSpeeds[i];
      if (y > 7.5) y = 0.3;
      mp.setY(i, y);
    }
    mp.needsUpdate = true;

    // Drifting falling lotus petals
    const pp = petalGeo.attributes.position;
    for (let i = 0; i < petalCount; i++) {
      let py = pp.getY(i) - dt * 0.24;
      let px = pp.getX(i) + Math.sin(t * 0.9 + i) * dt * 0.18;
      if (py < 0.2) { py = 6.5; px = (Math.random() - 0.5) * 14; }
      pp.setY(i, py); pp.setX(i, px);
    }
    pp.needsUpdate = true;

    // Gentle hover halo breathing for the 3D AI Guide Avatar
    if (aiGuideMesh) {
      aiGuideMesh.position.y = 0.16 + Math.sin(t * 1.4) * 0.03;
    }
    // Round 25: Graceful Song white crane gliding & firefly bobbing
    const craneAngle = t * 0.26;
    craneGroup.position.set(Math.cos(craneAngle) * 4.2, 3.15 + Math.sin(t * 1.1) * 0.22, Math.sin(craneAngle) * 3.4 - 1.5);
    craneGroup.rotation.y = -craneAngle;
    const flap = Math.sin(t * 3.8) * 0.34;
    wingL.rotation.z = flap;
    wingR.rotation.z = -flap;
    const fp = fireflyGeo.attributes.position;
    for (let i = 0; i < fireflyCount; i++) {
      fp.setY(i, 0.6 + ((i * 0.19) % 2.2) + Math.sin(t * 1.7 + i) * 0.24);
    }
    fp.needsUpdate = true;
    fireflyMat.opacity = 0.45 + 0.38 * Math.abs(Math.sin(t * 1.3));

    // Expanding golden bell waves, ground ripples & ascending incense prayer beams
    for (let i = bellWaves.length - 1; i >= 0; i--) {
      const bw = bellWaves[i];
      bw.age += dt;
      const s = 1 + bw.age * 7.5;
      bw.mesh.scale.set(s, s, 1);
      bw.mesh.material.opacity = Math.max(0, 0.9 - bw.age * 0.45);
      if (bw.age > 2.1) {
        scene.remove(bw.mesh);
        bw.mesh.geometry.dispose();
        bw.mesh.material.dispose();
        bellWaves.splice(i, 1);
      }
    }
    for (let i = groundRipples.length - 1; i >= 0; i--) {
      const gr = groundRipples[i];
      gr.age += dt;
      const s = 1 + gr.age * 5.2;
      gr.mesh.scale.set(s, s, 1);
      gr.mesh.material.opacity = Math.max(0, 0.92 - gr.age * 1.1);
      if (gr.age > 0.9) {
        scene.remove(gr.mesh);
        gr.mesh.geometry.dispose();
        gr.mesh.material.dispose();
        groundRipples.splice(i, 1);
      }
    }
    for (let i = incenseBeams.length - 1; i >= 0; i--) {
      const ib = incenseBeams[i];
      ib.age += dt;
      ib.mesh.position.y = 1.85 + ib.age * 0.72;
      ib.mesh.scale.set(1 + ib.age * 0.3, 1 + ib.age * 0.22, 1 + ib.age * 0.3);
      ib.mesh.material.opacity = Math.max(0, 0.58 - ib.age * 0.16);
      if (ib.age > 3.6) {
        scene.remove(ib.mesh);
        ib.mesh.geometry.dispose();
        ib.mesh.material.dispose();
        incenseBeams.splice(i, 1);
      }
    }
    // Floating 3D Lotus Lanterns rising with gentle Song evening breeze
    for (let i = floatingLanterns.length - 1; i >= 0; i--) {
      const fl = floatingLanterns[i];
      fl.age += dt;
      fl.group.position.y += dt * 0.4;
      fl.group.position.x += (fl.driftX + Math.sin(fl.age * 2.1 + i) * 0.18) * dt;
      fl.group.position.z += fl.driftZ * dt;
      fl.group.rotation.y += dt * 0.8;
      if (fl.age > 11) {
        scene.remove(fl.group);
        floatingLanterns.splice(i, 1);
      }
    }
    // Floating 3D Chat/Emote Bubbles
    for (let i = chatBubbles.length - 1; i >= 0; i--) {
      const cb = chatBubbles[i];
      cb.age += dt;
      if (cb.target) {
        cb.sprite.position.set(cb.target.position.x, cb.target.position.y + 1.85 + cb.age * 0.08, cb.target.position.z);
      }
      if (cb.age > 3.2) cb.mat.opacity = Math.max(0, 1 - (cb.age - 3.2) / 1.2);
      if (cb.age > 4.4) {
        scene.remove(cb.sprite);
        cb.tex.dispose();
        cb.mat.dispose();
        chatBubbles.splice(i, 1);
      }
    }
    // Local Avatar Emote Animation (bow / meditate levitate / tea / lantern)
    if (activeEmote && localAvatarMesh) {
      activeEmote.age += dt;
      const p = activeEmote.age / activeEmote.duration;
      if (activeEmote.type === 'bow') {
        localAvatarMesh.rotation.x = Math.sin(p * Math.PI) * 0.34;
      } else if (activeEmote.type === 'meditate') {
        localAvatarMesh.position.y = 0.16 + Math.sin(p * Math.PI) * 0.22;
      } else if (activeEmote.type === 'tea' || activeEmote.type === 'lantern') {
        localAvatarMesh.position.y = 0.16 + Math.sin(p * Math.PI * 2) * 0.08;
      }
      if (activeEmote.age >= activeEmote.duration) {
        localAvatarMesh.rotation.x = 0;
        localAvatarMesh.position.y = 0.16;
        activeEmote = null;
      }
    }

    // Smooth remote peer interpolation
    for (const [, rec] of remotePeers) {
      if (rec.targetPos) {
        rec.mesh.position.lerp(rec.targetPos, Math.min(1, dt * 6.5));
      }
      if (typeof rec.targetYaw === 'number') {
        rec.mesh.rotation.y += (rec.targetYaw - rec.mesh.rotation.y) * Math.min(1, dt * 6.5);
      }
    }

    // Smooth local Avatar click-to-move walking & lotus seat alignment
    if (localMoveTarget && localAvatarMesh) {
      const dx = localMoveTarget.x - localAvatarMesh.position.x;
      const dz = localMoveTarget.z - localAvatarMesh.position.z;
      const dist = Math.hypot(dx, dz);
      if (dist > 0.06) {
        const step = Math.min(dist, dt * 3.8);
        localAvatarMesh.position.x += (dx / dist) * step;
        localAvatarMesh.position.z += (dz / dist) * step;
        const targetRot = Math.atan2(dx, dz);
        localAvatarMesh.rotation.y += (targetRot - localAvatarMesh.rotation.y) * Math.min(1, dt * 8);
        localAvatarMesh.position.y = 0.2 + Math.abs(Math.sin(t * 9)) * 0.06;
      } else {
        localAvatarMesh.position.set(localMoveTarget.x, 0.16, localMoveTarget.z);
        if (localMoveTarget.faceAltar) {
          localAvatarMesh.rotation.y = Math.atan2(0 - localMoveTarget.x, -1.6 - localMoveTarget.z);
        }
        callbacks.onPoseChange?.(localAvatarMesh.position.x, localAvatarMesh.position.z, localAvatarMesh.rotation.y);
        localMoveTarget = null;
      }
    }

    // Smooth camera + WASD / Auto-Walk + Zoom Damping + Boundary Clamping
    camState.yaw += (camState.targetYaw - camState.yaw) * Math.min(1, dt * 7);
    camState.pitch += (camState.targetPitch - camState.pitch) * Math.min(1, dt * 7);
    camState.zoomOffset += (camState.targetZoomOffset - camState.zoomOffset) * Math.min(1, dt * 7);
    const speed = 2.8 * dt;
    let moved = false;
    if (camState.keys.has('w') || camState.keys.has('arrowup') || camState.autoWalk) {
      camState.posX -= Math.sin(camState.yaw) * speed * (camState.autoWalk ? 0.45 : 1);
      camState.posZ -= Math.cos(camState.yaw) * speed * (camState.autoWalk ? 0.45 : 1);
      moved = true;
    }
    if (camState.keys.has('s') || camState.keys.has('arrowdown')) {
      camState.posX += Math.sin(camState.yaw) * speed;
      camState.posZ += Math.cos(camState.yaw) * speed;
      moved = true;
    }
    if (camState.keys.has('a') || camState.keys.has('arrowleft')) {
      camState.posX -= Math.cos(camState.yaw) * speed;
      camState.posZ += Math.sin(camState.yaw) * speed;
      moved = true;
    }
    if (camState.keys.has('d') || camState.keys.has('arrowright')) {
      camState.posX += Math.cos(camState.yaw) * speed;
      camState.posZ -= Math.sin(camState.yaw) * speed;
      moved = true;
    }
    // Keep camera inside sanctuary courtyard boundaries
    camState.posX = Math.max(-7.5, Math.min(7.5, camState.posX));
    camState.posZ = Math.max(-6.5, Math.min(10.5, camState.posZ));
    if (moved && localAvatarMesh) {
      localAvatarMesh.position.x += (camState.posX - Math.sin(camState.yaw) * 1.9 - localAvatarMesh.position.x) * Math.min(1, dt * 5);
      localAvatarMesh.position.z += (camState.posZ - Math.cos(camState.yaw) * 1.9 - localAvatarMesh.position.z) * Math.min(1, dt * 5);
    }
    const zoomX = Math.sin(camState.yaw) * camState.zoomOffset;
    const zoomZ = Math.cos(camState.yaw) * camState.zoomOffset;
    const bob = moved ? Math.sin(t * 4.5) * 0.032 : Math.sin(t * 0.7) * 0.01;
    camera.position.set(camState.posX + zoomX, camState.posY + bob, camState.posZ + zoomZ);
    camera.rotation.order = 'YXZ';
    camera.rotation.y = camState.yaw;
    camera.rotation.x = camState.pitch;

    renderer.render(scene, camera);

    // FPS counter + automatic smooth eco fallback if FPS < 28 for 3 consecutive seconds
    fpsFrames++;
    const now = performance.now();
    if (now - fpsLast >= 1000) {
      fpsValue = Math.round((fpsFrames * 1000) / (now - fpsLast));
      fpsFrames = 0; fpsLast = now;
      if (fpsValue > 0 && fpsValue < 28 && quality !== 'eco') {
        lowFpsStreak++;
        if (lowFpsStreak >= 3) { applyQuality('eco'); lowFpsStreak = 0; }
      } else {
        lowFpsStreak = 0;
      }
      callbacks.onFps?.(fpsValue);
    }
  }
  animate();

  return {
    setSpace(spaceId) { buildSpace(spaceId); },
    setLighting(name) { if (SKY_THEMES[name]) targetTheme = SKY_THEMES[name]; },
    setRhythm(name) { if (BREATH_RHYTHMS[name]) currentRhythm = name; },
    setShowLotus(v) { showLotus = Boolean(v); },
    setQuality(q) { applyQuality(q); },
    setAutoWalk(v) { camState.autoWalk = Boolean(v); },
    setViewMode(mode) {
      camState.viewMode = mode;
      if (mode === 'cushion') { camState.posX = 0; camState.posZ = 2.6; camState.posY = 1.25; camState.targetYaw = 0; camState.targetPitch = 0.04; }
      else if (mode === 'courtyard') { camState.posX = 0; camState.posZ = 8.2; camState.posY = 3.4; camState.targetYaw = 0; camState.targetPitch = -0.22; }
      else { camState.posX = 0; camState.posZ = 4.8; camState.posY = 1.6; camState.targetYaw = 0; camState.targetPitch = 0.05; }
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
      const seat = seatMeshes[idx];
      if (!seat) return;
      localSeatIndex = idx;
      localMoveTarget = { x: seat.x, z: seat.z, faceAltar: true };
      spawnGroundRipple(seat.x, seat.z, 0x86efac);
    },
    getPose() {
      if (localAvatarMesh) return { x: localAvatarMesh.position.x, z: localAvatarMesh.position.z, yaw: localAvatarMesh.rotation.y, seat: localSeatIndex };
      return { x: camState.posX, z: camState.posZ, yaw: camState.yaw, seat: localSeatIndex };
    },
    // Step 3: Avatar API
    setLocalAvatar(profile) {
      localAvatarProfile = { ...localAvatarProfile, ...profile };
      renderLocalAvatar();
    },
    upsertRemotePeer(peerId, data) {
      let rec = remotePeers.get(peerId);
      if (!rec || rec.profileKey !== JSON.stringify(data.avatar || {})) {
        if (rec) avatarsGroup.remove(rec.mesh);
        const mesh = buildAvatarMesh(data.avatar || { display_name: data.name || '同修', robe_color: '#6b4c35', posture: 'sit' });
        avatarsGroup.add(mesh);
        rec = { mesh, profileKey: JSON.stringify(data.avatar || {}), targetPos: null, targetYaw: 0 };
        remotePeers.set(peerId, rec);
      }
      if (data.pose) {
        rec.targetPos = new THREE.Vector3(data.pose.x || 1.6, 0.16, data.pose.z || 1.1);
        rec.targetYaw = data.pose.yaw || 0;
        if (rec.mesh.position.lengthSq() < 0.01) {
          rec.mesh.position.copy(rec.targetPos);
          rec.mesh.rotation.y = rec.targetYaw;
        }
      }
      if (rec.mesh.userData.halo) {
        rec.mesh.userData.halo.scale.setScalar(data.speaking ? 1.25 : 1.0);
      }
    },
    removeRemotePeer(peerId) {
      const rec = remotePeers.get(peerId);
      if (rec) { avatarsGroup.remove(rec.mesh); remotePeers.delete(peerId); }
    },
    // Step 4: Sanctuary Builder API
    setBuildProp(propType) { activeBuildProp = propType || null; },
    rotateLastProp() {
      if (!customLayout.length) return;
      customLayout[customLayout.length - 1].rotY = ((customLayout[customLayout.length - 1].rotY || 0) + Math.PI / 4) % (Math.PI * 2);
      rebuildCustomProps();
      callbacks.onLayoutChange?.(customLayout);
    },
    undoProp() {
      if (!customLayout.length) return;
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
