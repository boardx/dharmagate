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

  // Shared Dynamic References
  let lanternLights = [];
  let swayObjects = [];
  let waterMesh = null;
  let bellMesh = null;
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
  const moteMat = new THREE.PointsMaterial({ color: 0xf7e2b2, size: 0.09, transparent: true, opacity: 0.7 });
  const motes = new THREE.Points(moteGeo, moteMat);
  scene.add(motes);

  // Incense smoke particles above burner (x=0, z=-1.6)
  const smokeCount = 28;
  const smokePos = new Float32Array(smokeCount * 3);
  for (let i = 0; i < smokeCount; i++) {
    smokePos[i * 3] = (Math.random() - 0.5) * 0.08;
    smokePos[i * 3 + 1] = 0.6 + Math.random() * 1.6;
    smokePos[i * 3 + 2] = -1.6 + (Math.random() - 0.5) * 0.08;
  }
  const smokeGeo = new THREE.BufferGeometry();
  smokeGeo.setAttribute('position', new THREE.BufferAttribute(smokePos, 3));
  const smokeMat = new THREE.PointsMaterial({ color: 0xdce4de, size: 0.14, transparent: true, opacity: 0.32 });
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
    paper: new THREE.MeshStandardMaterial({ color: 0xf7e7c4, emissive: 0xd9a14a, emissiveIntensity: 0.85 }),
    water: new THREE.MeshStandardMaterial({ color: 0x1e443e, roughness: 0.14, metalness: 0.45, transparent: true, opacity: 0.88 }),
  };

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

    addMeditationAltar();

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

  // Click raycasting on 3D bell
  const raycaster = new THREE.Raycaster();
  const pointer = new THREE.Vector2();
  canvas.addEventListener('click', (e) => {
    if (!bellMesh) return;
    pointer.x = (e.clientX / window.innerWidth) * 2 - 1;
    pointer.y = -(e.clientY / window.innerHeight) * 2 + 1;
    raycaster.setFromCamera(pointer, camera);
    const hits = raycaster.intersectObject(bellMesh);
    if (hits.length) {
      triggerBellVisual();
      callbacks.onBellClick?.();
    }
  });

  // Round 6: Smooth Camera, Orbit, WASD Walking, Auto-Walk & 3 Presets
  const camState = {
    yaw: 0, targetYaw: 0, pitch: 0.08, targetPitch: 0.08,
    posX: 0, posZ: 4.8, posY: 1.55,
    dragging: false, lastX: 0, lastY: 0,
    autoWalk: false, viewMode: 'cushion',
    keys: new Set(),
  };

  canvas.addEventListener('pointerdown', (e) => { camState.dragging = true; camState.lastX = e.clientX; camState.lastY = e.clientY; });
  window.addEventListener('pointerup', () => { camState.dragging = false; });
  window.addEventListener('pointermove', (e) => {
    if (!camState.dragging) return;
    camState.targetYaw -= (e.clientX - camState.lastX) * 0.0045;
    camState.targetPitch = Math.max(-0.45, Math.min(0.65, camState.targetPitch - (e.clientY - camState.lastY) * 0.003));
    camState.lastX = e.clientX; camState.lastY = e.clientY;
    callbacks.onPoseChange?.(camState.posX, camState.posZ, camState.yaw);
  });
  canvas.addEventListener('wheel', (e) => {
    camState.posZ = Math.max(-18, Math.min(14, camState.posZ + e.deltaY * 0.005));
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

    // Expanding golden bell waves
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

    // Smooth camera + WASD / Auto-Walk (Round 6)
    camState.yaw += (camState.targetYaw - camState.yaw) * Math.min(1, dt * 6);
    camState.pitch += (camState.targetPitch - camState.pitch) * Math.min(1, dt * 6);
    const speed = 2.6 * dt;
    let moved = false;
    if (camState.keys.has('w') || camState.keys.has('arrowup') || camState.autoWalk) {
      camState.posX -= Math.sin(camState.yaw) * speed * (camState.autoWalk ? 0.45 : 1);
      camState.posZ -= Math.cos(camState.yaw) * speed * (camState.autoWalk ? 0.45 : 1);
      if (camState.posZ < -20) camState.posZ = 4.5;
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
    const bob = moved ? Math.sin(t * 4.5) * 0.035 : Math.sin(t * 0.7) * 0.012;
    camera.position.set(camState.posX, camState.posY + bob, camState.posZ);
    camera.rotation.order = 'YXZ';
    camera.rotation.y = camState.yaw;
    camera.rotation.x = camState.pitch;

    renderer.render(scene, camera);

    // FPS counter
    fpsFrames++;
    const now = performance.now();
    if (now - fpsLast >= 1000) {
      fpsValue = Math.round((fpsFrames * 1000) / (now - fpsLast));
      fpsFrames = 0; fpsLast = now;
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
    getPose() { return { x: camState.posX, z: camState.posZ, yaw: camState.yaw }; },
  };
}

if (typeof window !== 'undefined') {
  window.createZen3DEngine = createZen3DEngine;
}
