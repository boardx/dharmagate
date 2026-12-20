import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';

const MUSEUM_GLB_BASE = (typeof window !== 'undefined' && (window.location.hostname === '127.0.0.1' || window.location.hostname === 'localhost'))
  ? '/assets/models/'
  : 'https://dharmagate-zen-relay.boardx.workers.dev/assets/models/';
const _glbLoader = new GLTFLoader();
const _glbCache = new Map(); // filename -> Promise<THREE.Group>

function loadMuseumGlb(filename) {
  if (!_glbCache.has(filename)) {
    _glbCache.set(filename, new Promise((resolve, reject) => {
      _glbLoader.load(
        MUSEUM_GLB_BASE + filename,
        (gltf) => resolve(gltf.scene),
        undefined,
        (err) => reject(err)
      );
    }));
  }
  return _glbCache.get(filename);
}
import { createGodRayMaterial, createIncenseSmokeRibbon } from './shaders.mjs';

export function makeNameTagSprite(text, isAi = false) {
  const c = document.createElement('canvas');
  c.width = 320; c.height = 76;
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, c.width, c.height);
  const w = Math.min(300, Math.max(130, text.length * 24 + 54));
  const x = (c.width - w) / 2;
  ctx.fillStyle = isAi ? 'rgba(38, 28, 14, 0.84)' : 'rgba(14, 28, 23, 0.82)';
  ctx.strokeStyle = isAi ? 'rgba(246, 206, 120, 0.92)' : 'rgba(182, 214, 194, 0.65)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.roundRect(x, 14, w, 46, 23);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = isAi ? '#ffe3a3' : '#f4efe2';
  ctx.font = '600 24px "Songti SC", "PingFang SC", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text.slice(0, 12), c.width / 2, 37);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false }));
  sp.scale.set(1.45, 0.34, 1);
  return sp;
}

function resolveArchetype(profile = {}, isAi = false) {
  const explicit = profile.avatar_style || profile.archetype || '';
  const valid = new Set(['little_monk', 'lotus_maiden', 'scholar_tea', 'zen_cat', 'cloud_deer', 'jade_rabbit']);
  if (valid.has(explicit)) return explicit;
  if (valid.has(profile.hat_style)) return profile.hat_style;
  const nm = String(profile.display_name || '');
  if (/猫|橘/.test(nm)) return 'zen_cat';
  if (/鹿|敦煌/.test(nm)) return 'cloud_deer';
  if (/兔|月/.test(nm)) return 'jade_rabbit';
  if (/莲华|青莲|莲池|女/.test(nm)) return 'lotus_maiden';
  if (/茶|青衫|竹|文士|居士/.test(nm)) return 'scholar_tea';
  if (isAi || /沙弥|玄奘|禅僧|法师/.test(nm)) return 'little_monk';
  return 'scholar_tea';
}

function makeCuteFaceTexture(archetype, skinHex) {
  const c = document.createElement('canvas');
  c.width = 256; c.height = 256;
  const ctx = c.getContext('2d');
  // Base warm porcelain/fur skin
  const baseCol = archetype === 'zen_cat' ? '#f7d8b5'
    : archetype === 'jade_rabbit' ? '#fbf6ee'
    : archetype === 'cloud_deer' ? '#f4dfc4'
    : (skinHex || '#f3d2b6');
  ctx.fillStyle = baseCol;
  ctx.fillRect(0, 0, 256, 256);

  // Subtle top hair / fur shading for cute Chibi framing
  if (archetype === 'lotus_maiden' || archetype === 'scholar_tea') {
    ctx.fillStyle = '#232026';
    ctx.beginPath();
    ctx.rect(0, 0, 256, 98);
    ctx.fill();
    // Cute curved bangs framing the face center (u=0.5 => x=128)
    ctx.fillStyle = baseCol;
    ctx.beginPath();
    ctx.ellipse(128, 128, 52, 54, 0, 0, Math.PI * 2);
    ctx.fill();
    // Delicate wisps of bangs
    ctx.fillStyle = '#232026';
    ctx.beginPath();
    ctx.moveTo(86, 86); ctx.quadraticCurveTo(106, 108, 122, 86);
    ctx.moveTo(124, 84); ctx.quadraticCurveTo(142, 110, 168, 86);
    ctx.fill();
  } else if (archetype === 'zen_cat') {
    // Cute orange tabby forehead stripes
    ctx.fillStyle = '#de8d46';
    ctx.beginPath(); ctx.ellipse(128, 66, 62, 34, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#c46f2b';
    [-16, 0, 16].forEach((dx) => {
      ctx.beginPath(); ctx.roundRect(124 + dx, 76, 7, 22, 4); ctx.fill();
    });
  } else if (archetype === 'cloud_deer') {
    // Warm fawn crown + tiny golden forehead star
    ctx.fillStyle = '#e0b384';
    ctx.beginPath(); ctx.ellipse(128, 58, 72, 34, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#f8d26a';
    ctx.beginPath();
    ctx.moveTo(128, 92); ctx.lineTo(132, 102); ctx.lineTo(142, 105);
    ctx.lineTo(132, 108); ctx.lineTo(128, 118); ctx.lineTo(124, 108);
    ctx.lineTo(114, 105); ctx.lineTo(124, 102); ctx.closePath();
    ctx.fill();
  }

  // Soft rosy cheek blushes (腮红)
  [98, 158].forEach((cx) => {
    const rg = ctx.createRadialGradient(cx, 146, 2, cx, 146, 18);
    rg.addColorStop(0, 'rgba(244, 132, 138, 0.56)');
    rg.addColorStop(1, 'rgba(244, 132, 138, 0)');
    ctx.fillStyle = rg;
    ctx.beginPath(); ctx.arc(cx, 146, 18, 0, Math.PI * 2); ctx.fill();
  });

  // Cute expressive eyes (centered around x=128, y=130)
  ctx.strokeStyle = '#2c201b';
  ctx.lineWidth = 4.2;
  ctx.lineCap = 'round';
  if (archetype === 'zen_cat' || archetype === 'jade_rabbit' || archetype === 'lotus_maiden') {
    // Happy crescent smiling eyes (◠ ◠)
    [106, 150].forEach((ex) => {
      ctx.beginPath();
      ctx.arc(ex, 133, 9.5, Math.PI * 1.12, Math.PI * 1.88);
      ctx.stroke();
    });
  } else {
    // Serene smiling meditative eyes (˘ ˘) with warm gentle brows
    [106, 150].forEach((ex) => {
      ctx.beginPath();
      ctx.arc(ex, 126, 9.5, Math.PI * 0.15, Math.PI * 0.85);
      ctx.stroke();
    });
  }
  // Soft eyebrows
  ctx.lineWidth = 2.4;
  ctx.strokeStyle = 'rgba(72, 52, 42, 0.65)';
  ctx.beginPath();
  ctx.moveTo(96, 114); ctx.quadraticCurveTo(106, 110, 115, 114);
  ctx.moveTo(141, 114); ctx.quadraticCurveTo(150, 110, 160, 114);
  ctx.stroke();

  // Cute mouth & animal whiskers
  ctx.strokeStyle = '#8b4e3e';
  ctx.lineWidth = 3.0;
  if (archetype === 'zen_cat' || archetype === 'jade_rabbit') {
    // Tiny pink nose + cute :3 / w smile
    ctx.fillStyle = '#e88b94';
    ctx.beginPath(); ctx.ellipse(128, 141, 4.5, 3, 0, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath();
    ctx.arc(122, 147, 5.5, 0.1 * Math.PI, 0.92 * Math.PI);
    ctx.arc(134, 147, 5.5, 0.08 * Math.PI, 0.9 * Math.PI);
    ctx.stroke();
    if (archetype === 'zen_cat') {
      ctx.strokeStyle = 'rgba(74, 52, 38, 0.72)';
      ctx.lineWidth = 2;
      [-1, 1].forEach((dir) => {
        [139, 147, 155].forEach((wy, idx) => {
          ctx.beginPath();
          ctx.moveTo(128 + dir * 24, wy);
          ctx.lineTo(128 + dir * 48, wy + (idx - 1) * 4);
          ctx.stroke();
        });
      });
    }
  } else {
    // Warm peaceful smile
    ctx.beginPath();
    ctx.arc(128, 144, 8, 0.18 * Math.PI, 0.82 * Math.PI);
    ctx.stroke();
  }

  // Subtle vermilion/gold forehead urna / lotus dot for monk & lotus maiden
  if (archetype === 'little_monk') {
    ctx.fillStyle = '#d94d3a';
    ctx.beginPath(); ctx.arc(128, 108, 3.6, 0, Math.PI * 2); ctx.fill();
  } else if (archetype === 'lotus_maiden') {
    ctx.fillStyle = '#e85d75';
    ctx.beginPath();
    ctx.moveTo(128, 100); ctx.lineTo(131.5, 108); ctx.lineTo(128, 114); ctx.lineTo(124.5, 108); ctx.closePath();
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Diverse Adorable Chibi Song-Dynasty Zen Avatar Builder
 * 6 distinct archetypes: little_monk, lotus_maiden, scholar_tea, zen_cat, cloud_deer, jade_rabbit
 */
export function buildSculptedMonk(profile = {}, mats, isAi = false) {
  const g = new THREE.Group();
  const archetype = resolveArchetype(profile, isAi);
  const defaultRobe = archetype === 'lotus_maiden' ? '#568579'
    : archetype === 'zen_cat' ? '#b85a3a'
    : archetype === 'cloud_deer' ? '#3d7478'
    : archetype === 'jade_rabbit' ? '#6a8e87'
    : (isAi ? '#4a5d4e' : '#3a5d4f');
  const robeCol = new THREE.Color(profile.robe_color || defaultRobe);
  const skinCol = new THREE.Color(profile.skin_tone || '#f3d2b6');
  const auraCol = new THREE.Color(profile.aura_color || (isAi ? '#f6c86e' : '#96e4b8'));

  const robeMat = new THREE.MeshStandardMaterial({ color: robeCol, roughness: 0.68, metalness: 0.05 });
  const robeInnerMat = new THREE.MeshStandardMaterial({ color: robeCol.clone().multiplyScalar(0.72), roughness: 0.74 });
  const sashMat = new THREE.MeshStandardMaterial({ color: isAi ? 0xe4b258 : 0xcfa054, roughness: 0.36, metalness: 0.38 });
  const skinMat = new THREE.MeshStandardMaterial({ color: skinCol, roughness: 0.56, metalness: 0.02 });
  const hairMat = new THREE.MeshStandardMaterial({ color: 0x221f26, roughness: 0.45, metalness: 0.12 });
  const pinkInnerMat = new THREE.MeshStandardMaterial({ color: 0xf4a8b4, roughness: 0.6 });

  const body = new THREE.Group();
  g.add(body);

  // Cute plump cross-legged seated lotus lower robe base
  const lowerRobe = new THREE.Mesh(new THREE.CylinderGeometry(0.23, 0.44, 0.30, 22), robeMat);
  lowerRobe.position.y = 0.15;
  lowerRobe.castShadow = true;
  lowerRobe.receiveShadow = true;
  body.add(lowerRobe);

  // Left & Right folded lotus knees wrapped in fabric
  [-0.21, 0.21].forEach((kx) => {
    const knee = new THREE.Mesh(new THREE.SphereGeometry(0.155, 16, 12), robeMat);
    knee.scale.set(1.15, 0.62, 0.95);
    knee.position.set(kx, 0.105, 0.14);
    knee.castShadow = true;
    body.add(knee);
  });

  // Upper torso (slightly more compact for adorable Chibi proportions!)
  const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.165, 0.24, 0.38, 20), robeMat);
  torso.position.y = 0.45;
  torso.castShadow = true;
  body.add(torso);

  // Collar / Kasaya / Ribbon detail per archetype
  if (archetype === 'zen_cat') {
    // Crimson silk collar + shiny golden bell
    const collar = new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.026, 10, 24), new THREE.MeshStandardMaterial({ color: 0xc23b2b, roughness: 0.4 }));
    collar.rotation.x = Math.PI / 2;
    collar.position.set(0, 0.63, 0.01);
    body.add(collar);
    const bell = new THREE.Mesh(new THREE.SphereGeometry(0.042, 14, 12), mats.antiqueGold);
    bell.position.set(0, 0.60, 0.175);
    body.add(bell);
    // Cute curved orange cat tail peeking out behind
    const tail = new THREE.Mesh(new THREE.CapsuleGeometry(0.038, 0.26, 8, 12), new THREE.MeshStandardMaterial({ color: 0xde8d46, roughness: 0.62 }));
    tail.position.set(0.24, 0.22, -0.34);
    tail.rotation.set(-0.55, 0.3, -0.6);
    body.add(tail);
  } else if (archetype === 'jade_rabbit') {
    // Fluffy snowy puff tail behind
    const puff = new THREE.Mesh(new THREE.SphereGeometry(0.09, 14, 12), new THREE.MeshStandardMaterial({ color: 0xfbf6ee, roughness: 0.85 }));
    puff.position.set(0, 0.18, -0.40);
    body.add(puff);
    // Soft celadon cape shoulder collar
    const cape = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.26, 0.14, 20), new THREE.MeshStandardMaterial({ color: 0x8db6a9, roughness: 0.65 }));
    cape.position.y = 0.56;
    body.add(cape);
  } else {
    // Diagonal Kasaya stole drape (iconic Song monastic / scholar sash)
    const stole = new THREE.Mesh(new THREE.TorusGeometry(0.20, 0.030, 10, 24), sashMat);
    stole.position.set(0, 0.47, 0.01);
    stole.rotation.set(0.55, 0.22, 0.65);
    body.add(stole);
  }

  // Waist belt sash
  const belt = new THREE.Mesh(new THREE.TorusGeometry(0.215, 0.022, 8, 22), sashMat);
  belt.rotation.x = Math.PI / 2;
  belt.position.y = 0.33;
  body.add(belt);

  // Flowing celestial ribbon (披帛) for lotus_maiden & cloud_deer
  if (archetype === 'lotus_maiden' || archetype === 'cloud_deer') {
    const ribMat = new THREE.MeshStandardMaterial({
      color: archetype === 'cloud_deer' ? 0x5cc4b8 : 0xf4b6c4,
      emissive: archetype === 'cloud_deer' ? 0x1b5954 : 0x6b2838,
      emissiveIntensity: 0.25,
      roughness: 0.4,
      transparent: true,
      opacity: 0.86,
    });
    const ribbon = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.024, 10, 32, Math.PI * 1.15), ribMat);
    ribbon.position.set(0, 0.62, -0.06);
    ribbon.rotation.set(0.22, 0, -0.22);
    body.add(ribbon);
  }

  // Wide draped Song sleeves meeting at the front
  [-0.19, 0.19].forEach((sx) => {
    const sleeve = new THREE.Mesh(new THREE.CapsuleGeometry(0.08, 0.20, 6, 12), robeInnerMat);
    sleeve.position.set(sx, 0.44, 0.07);
    sleeve.rotation.set(0.45, 0, sx < 0 ? 0.48 : -0.48);
    sleeve.castShadow = true;
    body.add(sleeve);
  });

  // Hands resting in Dhyana Mudra + prayer beads or celadon teacup
  const hands = new THREE.Mesh(new THREE.SphereGeometry(0.08, 12, 10), skinMat);
  hands.scale.set(1.3, 0.65, 0.85);
  hands.position.set(0, 0.34, 0.22);
  body.add(hands);

  if (archetype === 'scholar_tea') {
    // Cute Song celadon teacup resting in hands
    const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.042, 0.065, 16), mats.celadon);
    cup.position.set(0, 0.38, 0.24);
    body.add(cup);
  } else {
    const beadRing = new THREE.Group();
    beadRing.position.set(0, 0.35, 0.24);
    const beadMat = new THREE.MeshStandardMaterial({ color: 0xdba654, roughness: 0.28, metalness: 0.45 });
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2;
      const b = new THREE.Mesh(new THREE.SphereGeometry(0.016, 8, 8), beadMat);
      b.position.set(Math.cos(a) * 0.068, Math.sin(a) * 0.025, Math.sin(a) * 0.042);
      beadRing.add(b);
    }
    body.add(beadRing);
  }

  // Adorable Chibi Head Group (with expressive face texture + archetype ears/hair/antlers!)
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 0.84, 0);
  body.add(headGroup);

  const faceTex = makeCuteFaceTexture(archetype, profile.skin_tone);
  const headMat = new THREE.MeshStandardMaterial({ map: faceTex, roughness: 0.56, metalness: 0.02 });
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.195, 24, 20), headMat);
  head.rotation.y = -Math.PI / 2; // Align UV center (u=0.5) to +Z front!
  head.castShadow = true;
  headGroup.add(head);

  const earGroup = new THREE.Group();
  headGroup.add(earGroup);

  // Archetype-specific adorable hair, ears, antlers & ornaments
  if (archetype === 'lotus_maiden') {
    // Song double hair buns (双丫髻) + golden pins + pink lotus blossom!
    [-0.14, 0.14].forEach((bx) => {
      const bun = new THREE.Mesh(new THREE.SphereGeometry(0.072, 14, 12), hairMat);
      bun.position.set(bx, 0.155, -0.02);
      headGroup.add(bun);
      const pin = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.16, 8), mats.antiqueGold);
      pin.position.set(bx, 0.155, -0.02);
      pin.rotation.z = bx < 0 ? 0.7 : -0.7;
      headGroup.add(pin);
    });
    // Mini blooming pink lotus flower ornament on left bun
    const flower = new THREE.Group();
    flower.position.set(-0.15, 0.14, 0.055);
    const petalMat = new THREE.MeshStandardMaterial({ color: 0xf79eb4, emissive: 0x6b2032, emissiveIntensity: 0.25, roughness: 0.4 });
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const pt = new THREE.Mesh(new THREE.SphereGeometry(0.026, 8, 8), petalMat);
      pt.scale.set(0.7, 1.3, 0.5);
      pt.position.set(Math.cos(a) * 0.028, Math.sin(a) * 0.028, 0);
      flower.add(pt);
    }
    const core = new THREE.Mesh(new THREE.SphereGeometry(0.018, 8, 8), mats.antiqueGold);
    flower.add(core);
    headGroup.add(flower);
  } else if (archetype === 'scholar_tea') {
    // Song scholar topknot + jade hairpin (束发玉冠)
    const knot = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.062, 0.085, 14), hairMat);
    knot.position.set(0, 0.21, -0.02);
    headGroup.add(knot);
    const crown = new THREE.Mesh(new THREE.TorusGeometry(0.056, 0.012, 8, 18), mats.antiqueGold);
    crown.rotation.x = Math.PI / 2;
    crown.position.set(0, 0.195, -0.02);
    headGroup.add(crown);
    const pin = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.19, 8), mats.celadon);
    pin.rotation.z = Math.PI / 2;
    pin.position.set(0, 0.21, -0.02);
    headGroup.add(pin);
  } else if (archetype === 'zen_cat') {
    // Pointy adorable orange cat ears with pink inner ears
    const catFurMat = new THREE.MeshStandardMaterial({ color: 0xde8d46, roughness: 0.62 });
    [-0.125, 0.125].forEach((ex) => {
      const ear = new THREE.Mesh(new THREE.ConeGeometry(0.068, 0.14, 12), catFurMat);
      ear.position.set(ex, 0.185, 0.01);
      ear.rotation.z = ex < 0 ? 0.34 : -0.34;
      earGroup.add(ear);
      const inner = new THREE.Mesh(new THREE.ConeGeometry(0.038, 0.09, 10), pinkInnerMat);
      inner.position.set(ex * 0.98, 0.18, 0.038);
      inner.rotation.z = ex < 0 ? 0.34 : -0.34;
      earGroup.add(inner);
    });
  } else if (archetype === 'cloud_deer') {
    // Adorable branching golden Dunhuang antlers + soft fawn ears
    const fawnMat = new THREE.MeshStandardMaterial({ color: 0xe0b384, roughness: 0.6 });
    [-1, 1].forEach((side) => {
      const ear = new THREE.Mesh(new THREE.SphereGeometry(0.055, 12, 10), fawnMat);
      ear.scale.set(1.5, 0.65, 0.55);
      ear.position.set(side * 0.185, 0.115, 0.0);
      ear.rotation.z = side * 0.35;
      earGroup.add(ear);
      // Main antler stem + cute branch
      const stem = new THREE.Mesh(new THREE.CapsuleGeometry(0.014, 0.17, 6, 10), mats.antiqueGold);
      stem.position.set(side * 0.095, 0.245, 0.0);
      stem.rotation.z = -side * 0.28;
      earGroup.add(stem);
      const branch = new THREE.Mesh(new THREE.CapsuleGeometry(0.011, 0.085, 6, 8), mats.antiqueGold);
      branch.position.set(side * 0.14, 0.285, 0.01);
      branch.rotation.z = -side * 0.85;
      earGroup.add(branch);
    });
  } else if (archetype === 'jade_rabbit') {
    // Tall soft white bunny ears (right ear adorably bent slightly!)
    const bunnyMat = new THREE.MeshStandardMaterial({ color: 0xfbf6ee, roughness: 0.62 });
    const leftEar = new THREE.Mesh(new THREE.CapsuleGeometry(0.044, 0.22, 8, 12), bunnyMat);
    leftEar.position.set(-0.085, 0.28, -0.01);
    leftEar.rotation.z = 0.16;
    earGroup.add(leftEar);
    const leftIn = new THREE.Mesh(new THREE.CapsuleGeometry(0.022, 0.16, 6, 10), pinkInnerMat);
    leftIn.position.set(-0.082, 0.275, 0.022);
    leftIn.rotation.z = 0.16;
    earGroup.add(leftIn);

    const rightEar = new THREE.Mesh(new THREE.CapsuleGeometry(0.044, 0.21, 8, 12), bunnyMat);
    rightEar.position.set(0.098, 0.26, 0.02);
    rightEar.rotation.set(0.28, 0, -0.34);
    earGroup.add(rightEar);
    const rightIn = new THREE.Mesh(new THREE.CapsuleGeometry(0.022, 0.15, 6, 10), pinkInnerMat);
    rightIn.position.set(0.095, 0.255, 0.048);
    rightIn.rotation.set(0.28, 0, -0.34);
    earGroup.add(rightIn);
  }

  // Optional Headgear override: Bamboo Hat (斗笠) or Song Zen Cap (僧帽)
  const hatStyle = profile.hat_style || 'none';
  if (hatStyle === 'bamboo_hat') {
    const hat = new THREE.Mesh(
      new THREE.ConeGeometry(0.42, 0.17, 24),
      new THREE.MeshStandardMaterial({ color: 0xc8a468, roughness: 0.82 })
    );
    hat.position.y = 0.20;
    hat.castShadow = true;
    headGroup.add(hat);
  } else if (hatStyle === 'zen_cap') {
    const cap = new THREE.Mesh(
      new THREE.SphereGeometry(0.202, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.54),
      robeInnerMat
    );
    cap.position.y = 0.015;
    headGroup.add(cap);
  }

  // Luminous Sacred Halo Ring behind head (subtle golden rim glow without washing out face!)
  const haloMat = new THREE.MeshStandardMaterial({
    color: auraCol,
    emissive: auraCol,
    emissiveIntensity: isAi ? 1.35 : 1.05,
    roughness: 0.25,
    metalness: 0.4,
    transparent: true,
    opacity: 0.78,
  });
  const halo = new THREE.Mesh(new THREE.TorusGeometry(0.29, 0.013, 12, 36), haloMat);
  halo.position.set(0, 0.86, -0.14);
  body.add(halo);

  // Floating Companion Charm / Lantern (moon pearl for jade_rabbit, warm lantern for AI/lantern prop)
  if (archetype === 'jade_rabbit') {
    const pearl = new THREE.Mesh(new THREE.SphereGeometry(0.065, 16, 14), mats.lanternGlow);
    pearl.position.set(0.36, 0.76, 0.18);
    body.add(pearl);
    g.userData.handLantern = pearl;
  } else if (profile.hand_prop === 'lantern' || profile.accessory === 'lantern' || isAi) {
    const lan = new THREE.Group();
    lan.position.set(0.38, 0.72, 0.18);
    const bulb = new THREE.Mesh(new THREE.CylinderGeometry(0.062, 0.052, 0.125, 12), mats.lanternGlow);
    const topCap = new THREE.Mesh(new THREE.ConeGeometry(0.082, 0.038, 12), mats.darkTimber);
    topCap.position.y = 0.078;
    lan.add(bulb, topCap);
    body.add(lan);
    g.userData.handLantern = lan;
  }

  // Name plaque
  const tag = makeNameTagSprite(profile.display_name || (isAi ? '玄奘小沙弥 ✦' : '行者'), isAi);
  tag.position.set(0, 1.44, 0);
  g.add(tag);

  g.userData.body = body;
  g.userData.headGroup = headGroup;
  g.userData.earGroup = earGroup;
  g.userData.archetype = archetype;
  g.userData.halo = halo;
  g.userData.baseY = 0;
  return g;
}

/**
 * Song-Dynasty Curved Stone Toro Lantern with glowing paper core & warm point light
 */
export function buildStoneLantern(mats, addLight = false) {
  const g = new THREE.Group();
  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.28, 0.18, 6), mats.stone);
  base.position.y = 0.09;
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.10, 0.13, 0.72, 6), mats.stone);
  shaft.position.y = 0.54;
  const deck = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.16, 0.12, 6), mats.stone);
  deck.position.y = 0.95;
  const fireBox = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.24, 6), mats.lanternGlow);
  fireBox.position.y = 1.13;
  const roof = new THREE.Mesh(new THREE.ConeGeometry(0.36, 0.24, 6), mats.stone);
  roof.position.y = 1.34;
  const finial = new THREE.Mesh(new THREE.SphereGeometry(0.06, 10, 10), mats.antiqueGold);
  finial.position.y = 1.48;
  g.add(base, shaft, deck, fireBox, roof, finial);
  g.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  if (addLight) {
    const pt = new THREE.PointLight(0xffb960, 2.2, 8.5, 1.6);
    pt.position.y = 1.15;
    g.add(pt);
    g.userData.light = pt;
  }
  return g;
}

/**
 * Graceful Song-Dynasty Bamboo Grove (segmented culms + feathery drooping leaf blades)
 */
export function buildBambooCluster(height = 5.4, stalks = 5) {
  const g = new THREE.Group();
  const stalkMat = new THREE.MeshStandardMaterial({ color: 0x355f40, roughness: 0.44, metalness: 0.05 });
  const nodeMat = new THREE.MeshStandardMaterial({ color: 0x24422c, roughness: 0.55 });
  const leafMat = new THREE.MeshStandardMaterial({ color: 0x2a5436, roughness: 0.68, side: THREE.DoubleSide });
  for (let i = 0; i < stalks; i++) {
    const h = height * (0.76 + (i % 3) * 0.14);
    const ox = Math.cos(i * 1.45) * 0.42;
    const oz = Math.sin(i * 1.45) * 0.42;
    const stalk = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.048, h, 8), stalkMat);
    stalk.position.set(ox, h / 2, oz);
    stalk.rotation.z = (i % 2 === 0 ? 1 : -1) * 0.06;
    stalk.castShadow = true;
    g.add(stalk);
    // Bamboo culm nodes
    for (let n = 1; n <= 4; n++) {
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.044, 0.008, 6, 10), nodeMat);
      ring.rotation.x = Math.PI / 2;
      ring.position.set(ox, (h / 5) * n, oz);
      g.add(ring);
    }
    // Feathery arching bamboo leaf sprays (slender blades, never chunky cones!)
    for (let b = 0; b < 5; b++) {
      const a = (b / 5) * Math.PI * 2 + i * 0.7;
      const ly = h * (0.58 + (b % 3) * 0.14);
      const blade = new THREE.Mesh(new THREE.PlaneGeometry(0.14, 0.72), leafMat);
      blade.position.set(ox + Math.cos(a) * 0.28, ly, oz + Math.sin(a) * 0.28);
      blade.rotation.set(0.72, -a, 0.35);
      g.add(blade);
    }
  }
  return g;
}

export function buildSongPineTree(mats, scale = 1.0) {
  const g = new THREE.Group();
  const barkMat = new THREE.MeshStandardMaterial({ color: 0x4b3526, roughness: 0.88 });
  const needleMat = new THREE.MeshStandardMaterial({ color: 0x234636, roughness: 0.78 });
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.24, 3.2, 10), barkMat);
  trunk.position.y = 1.6;
  trunk.rotation.z = 0.08;
  trunk.castShadow = true;
  g.add(trunk);
  // Layered cloud-like Song pine canopies
  const pads = [
    [0.45, 3.0, 0.2, 1.4, 0.45],
    [-0.55, 2.55, -0.15, 1.25, 0.40],
    [0.08, 3.55, -0.05, 1.1, 0.38],
  ];
  pads.forEach(([x, y, z, r, h]) => {
    const pad = new THREE.Mesh(new THREE.SphereGeometry(r, 14, 10), needleMat);
    pad.scale.set(1.0, h / r, 0.88);
    pad.position.set(x, y, z);
    pad.castShadow = true;
    g.add(pad);
  });
  g.scale.setScalar(scale);
  return g;
}

/**
 * Floating Blooming Water Lily + Glowing Lotus Lantern for the Reflective Pond
 */
export function buildWaterLotus(mats, glowing = false) {
  const g = new THREE.Group();
  const padMat = new THREE.MeshStandardMaterial({ color: 0x27573d, roughness: 0.65 });
  const pad = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.38, 0.02, 18, 1, false, 0.2, Math.PI * 1.88), padMat);
  g.add(pad);

  const pMat = glowing ? mats.lotusPetal : new THREE.MeshStandardMaterial({ color: 0xf7cfd8, roughness: 0.45, side: THREE.DoubleSide });
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const petal = new THREE.Mesh(new THREE.ConeGeometry(0.085, 0.22, 5), pMat);
    petal.position.set(Math.cos(a) * 0.10, 0.08, Math.sin(a) * 0.10);
    petal.rotation.set(Math.sin(a) * 0.65, -a, -Math.cos(a) * 0.65);
    g.add(petal);
  }
  if (glowing) {
    const core = new THREE.Mesh(new THREE.SphereGeometry(0.075, 10, 10), mats.lanternGlow);
    core.position.y = 0.09;
    g.add(core);
  }
  return g;
}

/**
 * Animated Swimming Koi Fish (orange/gold/white sinuous bodies beneath the lotus pond)
 */
export function buildKoiFish(colorHex = 0xe8642c) {
  const g = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial({ color: colorHex, emissive: colorHex, emissiveIntensity: 0.22, roughness: 0.25 });
  const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.048, 0.16, 6, 10), mat);
  body.rotation.x = Math.PI / 2;
  const tail = new THREE.Mesh(new THREE.ConeGeometry(0.055, 0.14, 4), mat);
  tail.rotation.x = -Math.PI / 2;
  tail.position.z = -0.15;
  g.add(body, tail);
  g.userData.tail = tail;
  return g;
}

/**
 * Gliding Song-Dynasty White Crane with articulated flapping wings
 */
export function buildSongCrane() {
  const g = new THREE.Group();
  const whiteMat = new THREE.MeshStandardMaterial({ color: 0xfaf7ef, roughness: 0.45 });
  const darkTip = new THREE.MeshStandardMaterial({ color: 0x1c2220, roughness: 0.6 });
  const crownMat = new THREE.MeshStandardMaterial({ color: 0xc23828, roughness: 0.4 });
  const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.09, 0.36, 6, 10), whiteMat);
  body.rotation.x = Math.PI / 2;
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.048, 0.34, 8), whiteMat);
  neck.rotation.x = Math.PI / 2.25;
  neck.position.set(0, 0.05, 0.34);
  const crown = new THREE.Mesh(new THREE.SphereGeometry(0.042, 8, 8), crownMat);
  crown.position.set(0, 0.09, 0.50);

  const makeWing = (side) => {
    const pivot = new THREE.Group();
    pivot.position.set(side * 0.07, 0.02, 0.02);
    const inner = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.022, 0.22), whiteMat);
    inner.position.x = side * 0.27;
    const tip = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.018, 0.16), darkTip);
    tip.position.set(side * 0.65, 0, -0.02);
    pivot.add(inner, tip);
    return pivot;
  };
  const leftWing = makeWing(-1);
  const rightWing = makeWing(1);
  g.add(body, neck, crown, leftWing, rightWing);
  g.userData.leftWing = leftWing;
  g.userData.rightWing = rightWing;
  return g;
}

/**
 * Load & Enshrine Real CC0 Smithsonian Museum Laser-Scanned 3D Buddhist Sculptures (.glb)
 * Museum-Grade Tang-Song / Tibetan / Theravada Monumental Sanctuary:
 * - True Octagonal Carved Sumeru Throne (八角束腰须弥仰覆莲花宝座) with 32 sculpted 3D lotus petals (16 仰莲 + 16 覆莲)
 * - Double Concentric Flaming Mandorla (头光 + 身光 + 16 佛光射线 + 火焰纹 + 摩尼宝珠)
 * - Suspended Octagonal Jeweled Canopy (华盖宝伞 + 八角璎珞流苏)
 * - Museum 3-Point Sanctuary Lighting (暖金主光 + 金边轮廓背光 + 须弥莲台底光)
 * - Tradition-Specific Sacred PBR Material DNA (Han Bronze / Guanyin Dehua Jade / Tibetan Fire-Gold / Theravada Pure Gold)
 */
function buildSacredDeityStatue(siteDNA, mats) {
  const dna = siteDNA || { deityType: 'shakyamuni_chan_stone', deityMat: 'gold' };
  const dtype = String(dna.deityType || 'shakyamuni_chan_stone');
  const dmat = String(dna.deityMat || 'gold');

  const glbFile = dtype === 'amitabha_pureland'
    ? 'amitabha-paradise.glb'
    : (dtype === 'avalokiteshvara_lotus' || dtype === 'avalokiteshvara_thousand' || dtype === 'maitreya_joyful')
      ? 'buddhas-gathering.glb'
      : 'seated-buddha-intact.glb';

  // Detect Buddhist tradition for authentic iconography & PBR finish
  const isTibetTrad = dmat === 'tibetan_gold' || /tibet|vajra|gompa|potala|jokhang|manjushri/i.test(dtype);
  const isGuanyinTrad = dmat === 'jade' || /avalokiteshvara|guanyin/i.test(dtype);
  const isTheravadaTrad = dmat === 'emerald' || /theravada|thai|sukhothai|emerald/i.test(dtype);

  // Curated Museum PBR Sanctuary Materials
  const burnishedGold = new THREE.MeshStandardMaterial({
    color: isTheravadaTrad ? 0xffd54f : isTibetTrad ? 0xf2b938 : 0xe6b84c,
    roughness: isTheravadaTrad ? 0.19 : 0.24,
    metalness: 0.86,
  });
  const deepBronzeGold = new THREE.MeshStandardMaterial({
    color: 0xb8862d,
    roughness: 0.36,
    metalness: 0.78,
  });
  const lotusGold = new THREE.MeshStandardMaterial({
    color: isGuanyinTrad ? 0xf3efe4 : 0xf2c65a,
    emissive: isGuanyinTrad ? 0x1d2622 : 0x3a2204,
    emissiveIntensity: 0.22,
    roughness: isGuanyinTrad ? 0.22 : 0.26,
    metalness: isGuanyinTrad ? 0.18 : 0.82,
  });
  const lotusTipGold = new THREE.MeshStandardMaterial({
    color: 0xffe082,
    emissive: 0x5c3a06,
    emissiveIntensity: 0.32,
    roughness: 0.20,
    metalness: 0.90,
  });
  const throneBodyMat = dmat === 'stone'
    ? new THREE.MeshStandardMaterial({ color: 0x8f8d86, roughness: 0.84, metalness: 0.06 })
    : isGuanyinTrad
      ? new THREE.MeshStandardMaterial({ color: 0xdce6e0, roughness: 0.28, metalness: 0.08 })
      : isTibetTrad
        ? new THREE.MeshStandardMaterial({ color: 0x5e1414, roughness: 0.34, metalness: 0.16 })
        : isTheravadaTrad
          ? new THREE.MeshStandardMaterial({ color: 0x4d2c18, roughness: 0.36, metalness: 0.32 })
          : new THREE.MeshStandardMaterial({ color: 0x6b1d18, roughness: 0.36, metalness: 0.14 });

  const jewelAccentMatA = isTibetTrad
    ? new THREE.MeshStandardMaterial({ color: 0x1a428a, emissive: 0x071636, emissiveIntensity: 0.45, roughness: 0.22, metalness: 0.25 }) // Lapis Lazuli
    : isGuanyinTrad
      ? new THREE.MeshStandardMaterial({ color: 0x8ae0c2, emissive: 0x13382b, emissiveIntensity: 0.35, roughness: 0.20, metalness: 0.15 }) // Celadon Jade
      : new THREE.MeshStandardMaterial({ color: 0xf6cf65, emissive: 0x4f3006, emissiveIntensity: 0.38, roughness: 0.22, metalness: 0.86 }); // Gilded Boss

  const jewelAccentMatB = isTibetTrad
    ? new THREE.MeshStandardMaterial({ color: 0x1f9a9c, emissive: 0x062d2e, emissiveIntensity: 0.45, roughness: 0.24, metalness: 0.20 }) // Turquoise
    : jewelAccentMatA;

  const haloColor = dmat === 'emerald' ? 0x9ef0c0 : dmat === 'jade' ? 0xdff7ff : dmat === 'stone' ? 0xf5ecd6 : 0xffe49e;
  const bodyAuraMat = new THREE.MeshBasicMaterial({ color: haloColor, transparent: true, opacity: 0.22, side: THREE.DoubleSide, depthWrite: false });
  const headAuraMat = new THREE.MeshBasicMaterial({ color: haloColor, transparent: true, opacity: 0.36, side: THREE.DoubleSide, depthWrite: false });
  const rayMat = new THREE.MeshStandardMaterial({
    color: 0xffdf80,
    emissive: 0xc98a1e,
    emissiveIntensity: 0.65,
    roughness: 0.22,
    metalness: 0.85,
  });
  const jewelGlowMat = new THREE.MeshStandardMaterial({
    color: 0xfff0b8,
    emissive: 0xffb830,
    emissiveIntensity: 1.45, // soft HDR bloom on the mani-jewel
    roughness: 0.12,
    metalness: 0.35,
  });
  const silkCanopyMat = new THREE.MeshStandardMaterial({
    color: isGuanyinTrad ? 0x265e4f : isTheravadaTrad ? 0xa86b18 : 0x7c1c18,
    roughness: 0.52,
    metalness: 0.18,
    side: THREE.DoubleSide,
  });

  const g = new THREE.Group();
  g.position.set(0, 0.18, -3.35);

  // ═══════════════════════════════════════════════════════════════════════════
  // 1. TRUE OCTAGONAL CARVED SUMERU THRONE (八角束腰须弥仰覆莲花宝座, y = 0..1.18)
  //    Compact max radius 1.68m -> clean >0.30m walkway clearance from front altar!
  // ═══════════════════════════════════════════════════════════════════════════
  const throne = new THREE.Group();

  // Tier 1: Stepped Octagonal Base (圭角 + 下枋)
  const basePlinth = new THREE.Mesh(new THREE.CylinderGeometry(1.60, 1.68, 0.16, 8), throneBodyMat);
  basePlinth.position.y = 0.08;
  basePlinth.receiveShadow = true;
  const baseBevel = new THREE.Mesh(new THREE.CylinderGeometry(1.48, 1.58, 0.07, 8), deepBronzeGold);
  baseBevel.position.y = 0.195;
  const lowerFrieze = new THREE.Mesh(new THREE.CylinderGeometry(1.38, 1.44, 0.08, 8), throneBodyMat);
  lowerFrieze.position.y = 0.27;
  throne.add(basePlinth, baseBevel, lowerFrieze);

  // Tier 2: Recessed Octagonal Waist (束腰) with 8 Golden Corner Colonnettes & Relief Panels (壶门浮雕)
  const waistCore = new THREE.Mesh(new THREE.CylinderGeometry(1.16, 1.16, 0.36, 8), throneBodyMat);
  waistCore.position.y = 0.49;
  throne.add(waistCore);

  const colGeo = new THREE.CylinderGeometry(0.052, 0.058, 0.36, 10);
  const collarGeo = new THREE.TorusGeometry(0.066, 0.015, 8, 14);
  const plaqueGeo = new THREE.BoxGeometry(0.54, 0.21, 0.04);
  const bossGeo = new THREE.SphereGeometry(0.062, 12, 10);

  for (let i = 0; i < 8; i++) {
    // 8 Golden Corner Colonnettes at octagon vertices
    const va = (i / 8) * Math.PI * 2 + Math.PI / 8;
    const vx = Math.cos(va) * 1.21;
    const vz = Math.sin(va) * 1.21;
    const col = new THREE.Mesh(colGeo, burnishedGold);
    col.position.set(vx, 0.49, vz);
    const topCollar = new THREE.Mesh(collarGeo, deepBronzeGold);
    topCollar.rotation.x = Math.PI / 2;
    topCollar.position.set(vx, 0.65, vz);
    const botCollar = topCollar.clone();
    botCollar.position.y = 0.33;
    throne.add(col, topCollar, botCollar);

    // 8 Relief Panels & Jewel Bosses on octagon faces
    const fa = (i / 8) * Math.PI * 2;
    const fx = Math.cos(fa) * 1.11;
    const fz = Math.sin(fa) * 1.11;
    const plaque = new THREE.Mesh(plaqueGeo, deepBronzeGold);
    plaque.position.set(fx, 0.49, fz);
    plaque.rotation.y = -fa + Math.PI / 2;
    const boss = new THREE.Mesh(bossGeo, i % 2 === 0 ? jewelAccentMatA : jewelAccentMatB);
    boss.scale.set(1.15, 0.85, 0.55);
    boss.position.set(Math.cos(fa) * 1.14, 0.49, Math.sin(fa) * 1.14);
    boss.rotation.y = -fa + Math.PI / 2;
    throne.add(plaque, boss);
  }

  // Tier 3: Upper Cornice (上枋 + 莲座承盘)
  const corniceLower = new THREE.Mesh(new THREE.CylinderGeometry(1.42, 1.24, 0.08, 8), deepBronzeGold);
  corniceLower.position.y = 0.71;
  const corniceUpper = new THREE.Mesh(new THREE.CylinderGeometry(1.46, 1.42, 0.07, 8), throneBodyMat);
  corniceUpper.position.y = 0.785;
  const corniceRim = new THREE.Mesh(new THREE.CylinderGeometry(1.48, 1.48, 0.025, 8), burnishedGold);
  corniceRim.position.y = 0.83;
  throne.add(corniceLower, corniceUpper, corniceRim);

  // Tier 4: Double-Tier Sculpted 3D Lotus Petals (16 瓣仰莲 + 16 瓣覆莲 + 连珠纹)
  const lotusCore = new THREE.Mesh(new THREE.CylinderGeometry(1.20, 1.10, 0.31, 24), deepBronzeGold);
  lotusCore.position.y = 0.99;
  const lotusSeatPad = new THREE.Mesh(new THREE.CylinderGeometry(1.18, 1.22, 0.06, 24), burnishedGold);
  lotusSeatPad.position.y = 1.15;
  lotusSeatPad.receiveShadow = true;
  throne.add(lotusCore, lotusSeatPad);

  // Reusable sculpted cupped-and-pointed 3D lotus petal geometry
  const petalGeo = new THREE.SphereGeometry(0.18, 10, 10);
  const pPos = petalGeo.attributes.position;
  for (let i = 0; i < pPos.count; i++) {
    const px = pPos.getX(i);
    const py = pPos.getY(i);
    const pz = pPos.getZ(i);
    const ny = Math.max(0, Math.min(1, (py + 0.18) / 0.36)); // clamped [0, 1] to prevent Math.pow(neg, frac) = NaN!
    // Taper width sharply toward tip, broaden belly at middle, flatten thickness, gentle outward cup
    const widthProfile = Math.sin(Math.pow(ny, 0.72) * Math.PI);
    const newX = px * (0.25 + 1.05 * widthProfile);
    const newY = py * 1.45;
    const cupZ = pz * 0.36 - Math.pow(ny, 1.8) * 0.045;
    pPos.setXYZ(i, newX, newY, cupZ);
  }
  petalGeo.computeVertexNormals();
  const petalTipGeo = new THREE.ConeGeometry(0.055, 0.10, 6);
  const pearlGeo = new THREE.SphereGeometry(0.032, 8, 8);

  // 16 Downward-Curving Petals (覆莲) — staggered by PI/16
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2 + Math.PI / 16;
    const rad = i % 2 === 0 ? 1.22 : 1.26;
    const pGroup = new THREE.Group();
    pGroup.position.set(Math.cos(a) * rad, 0.90, Math.sin(a) * rad);
    pGroup.rotation.y = -a + Math.PI / 2;
    const petal = new THREE.Mesh(petalGeo, lotusGold);
    petal.rotation.x = 2.32; // curving gracefully outward & downward
    const tip = new THREE.Mesh(petalTipGeo, lotusTipGold);
    tip.position.set(0, -0.17, 0.17);
    tip.rotation.x = 2.42;
    pGroup.add(petal, tip);
    throne.add(pGroup);
  }

  // 16 Upward-Curving Petals (仰莲) cradling the Buddha statue + 16 Pearl Beads (连珠纹)
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2;
    const rad = i % 2 === 0 ? 1.18 : 1.23;
    const pGroup = new THREE.Group();
    pGroup.position.set(Math.cos(a) * rad, 1.07, Math.sin(a) * rad);
    pGroup.rotation.y = -a + Math.PI / 2;
    const petal = new THREE.Mesh(petalGeo, lotusGold);
    petal.rotation.x = 0.44; // curving gracefully upward around the Buddha
    const tip = new THREE.Mesh(petalTipGeo, lotusTipGold);
    tip.position.set(0, 0.21, 0.10);
    tip.rotation.x = 0.35;
    pGroup.add(petal, tip);
    throne.add(pGroup);

    // Gilded pearl bead nestled at the lotus waist
    const pa = a + Math.PI / 16;
    const pearl = new THREE.Mesh(pearlGeo, lotusTipGold);
    pearl.position.set(Math.cos(pa) * 1.21, 0.985, Math.sin(pa) * 1.21);
    throne.add(pearl);
  }

  g.add(throne);

  // ═══════════════════════════════════════════════════════════════════════════
  // 2. SACRED DOUBLE CONCENTRIC FLAMING MANDORLA (头光 + 身光 + 火焰宝珠背光)
  //    Cleanly behind the Buddha at z = -0.78, apex jewel at y = 4.48 (< 4.65 canopy!)
  // ═══════════════════════════════════════════════════════════════════════════
  const mandorla = new THREE.Group();
  mandorla.position.set(0, 0, -0.78);

  // Body Mandorla (身光 — sacred oval proportion)
  const bodyHaloGroup = new THREE.Group();
  bodyHaloGroup.position.set(0, 2.38, 0);
  bodyHaloGroup.scale.set(1.0, 1.14, 1.0);

  const outerBodyRing = new THREE.Mesh(new THREE.TorusGeometry(1.56, 0.068, 12, 56), burnishedGold);
  const innerBodyRing = new THREE.Mesh(new THREE.TorusGeometry(1.36, 0.028, 10, 48), deepBronzeGold);
  const bodyAura = new THREE.Mesh(new THREE.CircleGeometry(1.35, 48), bodyAuraMat);
  bodyAura.position.z = -0.02;
  bodyHaloGroup.add(outerBodyRing, innerBodyRing, bodyAura);

  // 24 Filigree Pearl Beads between outer & inner body rings
  const haloPearlGeo = new THREE.SphereGeometry(0.036, 8, 8);
  for (let i = 0; i < 24; i++) {
    const a = (i / 24) * Math.PI * 2;
    const bp = new THREE.Mesh(haloPearlGeo, lotusTipGold);
    bp.position.set(Math.cos(a) * 1.46, Math.sin(a) * 1.46, 0.02);
    bodyHaloGroup.add(bp);
  }

  // 21 Sculpted 3D Flame / Cloud Finials (火焰纹) crowning the outer arch
  const flameGeo = new THREE.ConeGeometry(0.085, 0.30, 6);
  for (let i = 0; i < 21; i++) {
    const t = i / 20;
    const a = -Math.PI * 0.22 + t * (Math.PI * 1.44);
    const flame = new THREE.Mesh(flameGeo, i % 3 === 0 ? lotusTipGold : burnishedGold);
    const r = 1.66;
    flame.position.set(Math.cos(a) * r, Math.sin(a) * r, 0.01);
    // Point radially outward with a slight upward sacred flame curl
    const curl = Math.cos(a) * 0.28;
    flame.rotation.z = a - Math.PI / 2 + curl;
    flame.scale.set(1.0, 0.85 + Math.sin(t * Math.PI) * 0.42, 0.55);
    bodyHaloGroup.add(flame);
  }
  mandorla.add(bodyHaloGroup);

  // Crown Wish-Fulfilling Mani Jewel (摩尼宝珠) atop the Body Mandorla apex (y = 4.30..4.48)
  const maniGroup = new THREE.Group();
  maniGroup.position.set(0, 4.24, 0.02);
  const maniCradle = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.08, 0.09, 10), burnishedGold);
  const maniJewel = new THREE.Mesh(new THREE.OctahedronGeometry(0.13, 1), jewelGlowMat);
  maniJewel.scale.set(0.82, 1.38, 0.82);
  maniJewel.position.y = 0.14;
  maniGroup.add(maniCradle, maniJewel);
  mandorla.add(maniGroup);

  // Inner Head Halo (头光 — concentric filigree rings + 16 fine radial golden light rays behind Buddha's head)
  const headHaloGroup = new THREE.Group();
  headHaloGroup.position.set(0, 3.34, 0.06);
  const headOuterRing = new THREE.Mesh(new THREE.TorusGeometry(0.76, 0.036, 10, 40), burnishedGold);
  const headMidRing = new THREE.Mesh(new THREE.TorusGeometry(0.60, 0.020, 8, 36), lotusTipGold);
  const headInnerRing = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.014, 8, 32), deepBronzeGold);
  const headAura = new THREE.Mesh(new THREE.CircleGeometry(0.74, 36), headAuraMat);
  headAura.position.z = -0.02;
  headHaloGroup.add(headOuterRing, headMidRing, headInnerRing, headAura);

  // 16 Fine Radial Golden Light Rays (十六道佛光射线)
  const longRayGeo = new THREE.CylinderGeometry(0.007, 0.020, 0.56, 6);
  const shortRayGeo = new THREE.CylinderGeometry(0.006, 0.016, 0.38, 6);
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2;
    const isLong = i % 2 === 0;
    const ray = new THREE.Mesh(isLong ? longRayGeo : shortRayGeo, rayMat);
    const dist = isLong ? 0.48 : 0.40;
    ray.position.set(Math.cos(a) * dist, Math.sin(a) * dist, 0.01);
    ray.rotation.z = a - Math.PI / 2;
    headHaloGroup.add(ray);
  }
  mandorla.add(headHaloGroup);
  g.add(mandorla);

  // ═══════════════════════════════════════════════════════════════════════════
  // 3. SUSPENDED OCTAGONAL JEWELED CANOPY (华盖宝伞 + 八角璎珞流苏, y = 4.65)
  //    Floats gracefully 0.75m above the Buddha's ushnisha (y = 3.90) — ZERO overlap!
  // ═══════════════════════════════════════════════════════════════════════════
  const canopy = new THREE.Group();
  canopy.position.set(0, 4.65, 0.02);

  // Inner carved octagonal soffit (藻井)
  const soffit = new THREE.Mesh(new THREE.CylinderGeometry(0.92, 0.92, 0.04, 8), deepBronzeGold);
  soffit.position.y = 0.02;
  // Octagonal brocade silk valance skirt (帷幔)
  const valance = new THREE.Mesh(new THREE.CylinderGeometry(1.16, 1.22, 0.18, 8, 1, true), silkCanopyMat);
  valance.position.y = 0.04;
  const valanceGoldTop = new THREE.Mesh(new THREE.TorusGeometry(1.16, 0.026, 8, 8), burnishedGold);
  valanceGoldTop.rotation.x = Math.PI / 2;
  valanceGoldTop.rotation.z = Math.PI / 8;
  valanceGoldTop.position.y = 0.13;
  const valanceGoldBot = new THREE.Mesh(new THREE.TorusGeometry(1.21, 0.024, 8, 8), lotusTipGold);
  valanceGoldBot.rotation.x = Math.PI / 2;
  valanceGoldBot.rotation.z = Math.PI / 8;
  valanceGoldBot.position.y = -0.05;

  // Double-tier octagonal parasol crown + golden lotus finial (宝顶)
  const canopyTier1 = new THREE.Mesh(new THREE.ConeGeometry(1.28, 0.30, 8), silkCanopyMat);
  canopyTier1.position.y = 0.28;
  const canopyTier2 = new THREE.Mesh(new THREE.ConeGeometry(0.74, 0.22, 8), burnishedGold);
  canopyTier2.position.y = 0.48;
  const canopySpire = new THREE.Mesh(new THREE.SphereGeometry(0.095, 12, 10), jewelGlowMat);
  canopySpire.scale.set(0.85, 1.35, 0.85);
  canopySpire.position.y = 0.64;
  canopy.add(soffit, valance, valanceGoldTop, valanceGoldBot, canopyTier1, canopyTier2, canopySpire);

  // 8 Delicate Hanging Golden Bead Tassels (璎珞流苏) at octagon corners
  const cordGeo = new THREE.CylinderGeometry(0.007, 0.007, 0.42, 6);
  const beadGeo = new THREE.SphereGeometry(0.024, 8, 8);
  const tasselBellGeo = new THREE.ConeGeometry(0.036, 0.11, 8);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
    const tx = Math.cos(a) * 1.18;
    const tz = Math.sin(a) * 1.18;
    const tassel = new THREE.Group();
    tassel.position.set(tx, -0.05, tz);
    const cord = new THREE.Mesh(cordGeo, burnishedGold);
    cord.position.y = -0.21;
    const b1 = new THREE.Mesh(beadGeo, lotusTipGold);
    b1.position.y = -0.10;
    const b2 = new THREE.Mesh(beadGeo, i % 2 === 0 ? jewelAccentMatA : jewelAccentMatB);
    b2.position.y = -0.22;
    const b3 = new THREE.Mesh(beadGeo, lotusTipGold);
    b3.position.y = -0.34;
    const bell = new THREE.Mesh(tasselBellGeo, burnishedGold);
    bell.position.y = -0.45;
    tassel.add(cord, b1, b2, b3, bell);
    canopy.add(tassel);
  }
  g.add(canopy);

  // ═══════════════════════════════════════════════════════════════════════════
  // 4. FLANKING GOLDEN TEMPLE LAMPS & MUSEUM 3-POINT SANCTUARY LIGHTING
  // ═══════════════════════════════════════════════════════════════════════════
  [-3.45, 3.45].forEach((lx) => {
    const lampBase = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.26, 0.22, 8), deepBronzeGold);
    lampBase.position.set(lx, 0.11, 0.65);
    const lampStand = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.14, 2.55, 12), burnishedGold);
    lampStand.position.set(lx, 1.40, 0.65);
    const lampTray = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.14, 0.10, 8), burnishedGold);
    lampTray.position.set(lx, 2.68, 0.65);
    const lampFlame = new THREE.Mesh(new THREE.SphereGeometry(0.22, 14, 14), mats.lanternGlow);
    lampFlame.position.set(lx, 2.86, 0.65);
    g.add(lampBase, lampStand, lampTray, lampFlame);
  });

  // Museum 3-Point Sanctuary Lighting (三点庄严佛龛布光)
  // 1) Warm Gilded Key Light on Buddha's face & mudra
  const keyLight = new THREE.SpotLight(0xffe2ad, 6.2, 15, Math.PI * 0.28, 0.58, 1.2);
  keyLight.position.set(1.65, 4.45, 2.95);
  keyLight.target.position.set(0, 2.65, 0.06);
  g.add(keyLight, keyLight.target);

  // 2) Dual Golden Rim Lights tracing the bronze robe folds & mandorla filigree
  const rimLightL = new THREE.PointLight(0xffbe5e, 3.8, 10, 1.4);
  rimLightL.position.set(-1.95, 3.75, -1.15);
  const rimLightR = new THREE.PointLight(0xffd282, 2.4, 10, 1.4);
  rimLightR.position.set(1.95, 3.55, -1.05);
  g.add(rimLightL, rimLightR);

  // 3) Soft Warm Pedestal Uplight illuminating the 32-petal lotus throne & mudra
  const uplight = new THREE.PointLight(0xffcb74, 2.6, 8.0, 1.5);
  uplight.position.set(0, 1.25, 1.75);
  g.add(uplight);

  // ═══════════════════════════════════════════════════════════════════════════
  // 4B. 2500-YEAR ICONOGRAPHY & SECT-SPECIFIC SANCTUARY EMBLEMS (ZERO OVERLAP!)
  // ═══════════════════════════════════════════════════════════════════════════
  const paradigm = siteDNA?.paradigm || '';
  if (paradigm === 'contemporary_minimal') {
    // Ando "Hill of the Buddha" / Water-Moon Sky-Oculus Light Ring (露天圆顶天光光环)
    const oculusMat = new THREE.MeshStandardMaterial({ color: 0xd6d2c8, roughness: 0.72, metalness: 0.08 });
    const oculusRing = new THREE.Mesh(new THREE.TorusGeometry(2.45, 0.16, 14, 48), oculusMat);
    oculusRing.rotation.x = Math.PI / 2;
    oculusRing.position.set(0, 4.92, 0.06);
    const skyBeam = new THREE.Mesh(
      new THREE.CylinderGeometry(2.15, 2.45, 4.2, 32, 1, true),
      new THREE.MeshBasicMaterial({ color: 0xfff8e6, transparent: true, opacity: 0.055, side: THREE.DoubleSide, depthWrite: false })
    );
    skyBeam.position.set(0, 2.85, 0.06);
    g.add(oculusRing, skyBeam);
  }
  if (dtype === 'samantabhadra_elephant') {
    // Flanking Carved White-Jade Elephant Pedestal Guardians (峨眉普贤 · 六牙白象护座)
    const ivoryMat = new THREE.MeshStandardMaterial({ color: 0xf4f0e4, roughness: 0.32, metalness: 0.06 });
    [-1.72, 1.72].forEach((ex) => {
      const eg = new THREE.Group();
      eg.position.set(ex, 0.34, 0.56);
      const body = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.34, 0.62), ivoryMat);
      body.position.y = 0.24;
      const head = new THREE.Mesh(new THREE.SphereGeometry(0.18, 12, 10), ivoryMat);
      head.position.set(0, 0.34, 0.34);
      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.032, 0.30, 8), ivoryMat);
      trunk.position.set(0, 0.18, 0.46); trunk.rotation.x = 0.32;
      const saddle = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.08, 0.36), burnishedGold);
      saddle.position.y = 0.42;
      eg.add(body, head, trunk, saddle);
      g.add(eg);
    });
  } else if (dtype === 'manjushri_lion') {
    // Flanking Azure-Gold Dharma Lion Guardians (五台文殊 · 青毛狮子护座)
    const azureLion = new THREE.MeshStandardMaterial({ color: 0x2b5d7a, roughness: 0.36, metalness: 0.28 });
    [-1.72, 1.72].forEach((lx) => {
      const lg = new THREE.Group();
      lg.position.set(lx, 0.34, 0.56);
      const body = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.30, 0.58), azureLion);
      body.position.y = 0.22;
      const mane = new THREE.Mesh(new THREE.DodecahedronGeometry(0.22, 0), burnishedGold);
      mane.position.set(0, 0.36, 0.30);
      lg.add(body, mane);
      g.add(lg);
    });
  } else if (dtype === 'ksitigarbha_staff') {
    // Nine-Ring Khakkhara Staff (九环锡杖) & Luminous Cintamani Jewel (摩尼宝珠)
    const staff = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.036, 2.85, 10), burnishedGold);
    staff.position.set(1.78, 1.55, 0.32);
    const finial = new THREE.Mesh(new THREE.TorusGeometry(0.18, 0.025, 8, 20), brightGold);
    finial.position.set(1.78, 3.05, 0.32);
    const pearlBase = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.20, 0.36, 12), burnishedGold);
    pearlBase.position.set(-1.78, 0.36, 0.32);
    const pearl = new THREE.Mesh(new THREE.SphereGeometry(0.18, 16, 16), haloGlowMat);
    pearl.position.set(-1.78, 0.72, 0.32);
    g.add(staff, finial, pearlBase, pearl);
  } else if (dtype === 'avalokiteshvara_lotus' || dtype === 'avalokiteshvara_thousand') {
    // White-Jade Pure-Water Willow Vase (白玉净瓶) + Thousand-Ray Radiance for Dazu/Putuo
    const vaseMat = new THREE.MeshPhysicalMaterial({ color: 0xf6f4ec, roughness: 0.16, clearcoat: 0.8 });
    const vaseBody = new THREE.Mesh(new THREE.SphereGeometry(0.18, 16, 14), vaseMat);
    vaseBody.scale.set(0.9, 1.35, 0.9);
    vaseBody.position.set(-1.74, 0.42, 0.48);
    const vaseNeck = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.07, 0.32, 12), vaseMat);
    vaseNeck.position.set(-1.74, 0.72, 0.48);
    g.add(vaseBody, vaseNeck);
    if (dtype === 'avalokiteshvara_thousand') {
      for (let r = 0; r < 24; r++) {
        const a = (r / 24) * Math.PI * 2;
        const ray = new THREE.Mesh(new THREE.BoxGeometry(0.028, 0.72, 0.014), brightGold);
        ray.position.set(Math.cos(a) * 1.92, 2.52 + Math.sin(a) * 1.92, -0.58);
        ray.rotation.z = a - Math.PI / 2;
        g.add(ray);
      }
    }
  } else if (dtype === 'vairocana_mahavairocana') {
    // Dual-Realm Cosmic Mandala Geometric Halo (胎藏/金刚界曼荼罗光轮)
    const mandalaRing = new THREE.Mesh(new THREE.TorusGeometry(2.12, 0.045, 8, 8), brightGold);
    mandalaRing.position.set(0, 2.52, -0.56);
    g.add(mandalaRing);
  }
  if (isTibetTrad) {
    // Row of 7 Warm Flickering Golden Butter Lamps (藏传酥油灯阵) + Clerestory Light Shaft
    for (let b = -3; b <= 3; b++) {
      const lampCup = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.045, 0.14, 10), burnishedGold);
      lampCup.position.set(b * 0.34, 0.25, 1.48);
      const flame = new THREE.Mesh(new THREE.SphereGeometry(0.036, 8, 8), haloGlowMat);
      flame.position.set(b * 0.34, 0.35, 1.48);
      g.add(lampCup, flame);
    }
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // 5. ASYNC MOUNT OF INTACT REAL CC0 SMITHSONIAN MUSEUM SEATED BUDDHA (.glb)
  // ═══════════════════════════════════════════════════════════════════════════
  const mountNode = new THREE.Group();
  mountNode.position.set(0, 1.18, 0.06);
  g.add(mountNode);

  loadMuseumGlb(glbFile).then((template) => {
    const clone = template.clone(true);
    clone.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(clone);
    const size = new THREE.Vector3();
    const center = new THREE.Vector3();
    box.getSize(size);
    box.getCenter(center);

    // Monumental 2.72m Seated Buddha (ushnisha reaches y = 3.90m, 0.75m below canopy!)
    const isRelief = glbFile === 'amitabha-paradise.glb' || glbFile === 'buddhas-gathering.glb';
    const scale = isRelief
      ? (3.10 / (Math.max(size.x, size.y) || 1))
      : (2.72 / (size.y || 1));

    const wrapper = new THREE.Group();
    clone.scale.setScalar(scale);
    clone.position.set(-center.x * scale, -box.min.y * scale, -center.z * scale);
    wrapper.add(clone);

    // Tradition-Specific Museum PBR Material DNA (sculpted 3D light/shadow depth instead of flat emissive!)
    const tintMap = {
      gold:         { color: 0xf4c75c, emissive: 0x3b2304, emissiveIntensity: 0.34, metalness: 0.64, roughness: 0.27, physical: false }, // Tang-Song Gilded Bronze
      tibetan_gold: { color: 0xf6bc36, emissive: 0x422503, emissiveIntensity: 0.34, metalness: 0.74, roughness: 0.22, physical: false }, // Tibetan Burnished Fire-Gold
      emerald:      { color: 0x3ec98c, emissive: 0x0a2e1e, emissiveIntensity: 0.26, metalness: 0.14, roughness: 0.18, physical: true, clearcoat: 0.85, clearcoatRoughness: 0.14 }, // Emerald Buddha
      jade:         { color: 0xf6f3ea, emissive: 0x1e2824, emissiveIntensity: 0.24, metalness: 0.08, roughness: 0.20, physical: true, clearcoat: 0.70, clearcoatRoughness: 0.18 }, // Dehua White-Jade / Ivory Guanyin
      theravada:    { color: 0xffd54f, emissive: 0x472d04, emissiveIntensity: 0.32, metalness: 0.82, roughness: 0.18, physical: false }, // Sukhothai Pure Gold
      dark_wood:    { color: 0xa47c58, emissive: 0x22140a, emissiveIntensity: 0.22, metalness: 0.18, roughness: 0.44, physical: false },
      sandstone:    { color: 0xe8caa4, emissive: 0x261b0e, emissiveIntensity: 0.20, metalness: 0.06, roughness: 0.62, physical: false },
      stone:        { color: 0xe4e0d5, emissive: 0x22201a, emissiveIntensity: 0.20, metalness: 0.06, roughness: 0.66, physical: false },
    };
    const matKey = isTheravadaTrad && dmat === 'gold' ? 'theravada' : dmat;
    const finish = tintMap[matKey] || tintMap.gold;
    let meshCount = 0;
    clone.traverse((child) => {
      if (child.isMesh) {
        meshCount++;
        const oldMat = child.material;
        const matParams = {
          color: new THREE.Color(finish.color),
          emissive: new THREE.Color(finish.emissive),
          emissiveIntensity: finish.emissiveIntensity,
          metalness: finish.metalness,
          roughness: finish.roughness,
          map: oldMat?.map || null,
          normalMap: oldMat?.normalMap || null,
          side: THREE.DoubleSide,
        };
        if (finish.physical) {
          matParams.clearcoat = finish.clearcoat || 0.7;
          matParams.clearcoatRoughness = finish.clearcoatRoughness || 0.18;
        }
        child.material = finish.physical
          ? new THREE.MeshPhysicalMaterial(matParams)
          : new THREE.MeshStandardMaterial(matParams);
        child.castShadow = true;
        child.receiveShadow = true;
      }
    });
    mountNode.clear();
    mountNode.add(wrapper);
    console.log('[DharmaGate GLB] Enshrined', glbFile, { meshes: meshCount, scale: +scale.toFixed(5), size: [size.x.toFixed(2), size.y.toFixed(2), size.z.toFixed(2)] });
  }).catch((err) => {
    console.error('[DharmaGate GLB] Failed to load', glbFile, err);
  });

  return g;
}

/**
 * Build One of Iconic Living 3D Buddhist Worlds with Unique Per-Site Architectural & Deity DNA
 */
export function buildSongZenWorld(spaceId, mats, waterMat, siteDNA = null) {
  const root = new THREE.Group();
  const id = String(spaceId || 'songfeng').toLowerCase();
  const isBamboo = id.includes('zhulin') || id.includes('bamboo') || id.includes('tea');
  const isLotus = id.includes('yueye') || id.includes('lotus') || id.includes('pure') || id.includes('night');
  const isCloud = id.includes('cloud') || id.includes('mountain') || id.includes('emei');
  const isNalanda = id.includes('nalanda') || id.includes('sutra') || id.includes('india');
  const isLibrary = id.includes('ci_en') || id.includes('library') || id.includes('canon');
  const isKyoto = id.includes('kyoto') || id.includes('karesansui') || id.includes('japan_zen');
  const isKoya = id.includes('koya') || id.includes('shingon');
  const isTibet = id.includes('tibet') || id.includes('gompa') || id.includes('vajra');
  const isSea = id.includes('sea_') || id.includes('theravada') || id.includes('thai') || id.includes('forest');
  const isMinimal = id.includes('water_moon') || id.includes('minimal') || id.includes('contemporary');
  const isGrandHall = id.includes('grand_buddha') || id.includes('daxiong') || id.includes('main_hall');
  const isChanHall = id.includes('chan_meditation') || id.includes('chantang') || id.includes('sodo');
  const isDharmaHall = id.includes('dharma_lecture') || id.includes('fatang') || id.includes('debate');
  const isMountainGate = id.includes('mountain_gate') || id.includes('shanmen') || id.includes('kora');
  const isRefectory = id.includes('refectory') || id.includes('wuguan') || id.includes('tea_hall');

  const scrollMeta = isGrandHall ? ['佛', '大雄宝殿 · 世尊垂慈']
    : isChanHall ? ['靜', '禅堂三默 · 东西广单 · 跑香止观']
    : isDharmaHall ? ['法', '法堂升座 · 正法久住']
    : isMountainGate ? ['門', '三解脱门 · 空无相无作']
    : isRefectory ? ['齋', '食存五观 · 吃茶去']
    : isMinimal ? ['月', '空中花 · 水中月 · 当代境教']
    : isBamboo ? ['茶', '吃茶去 · 翠竹听泉']
    : isLotus ? ['蓮', '池中莲花 · 微妙香洁']
    : isCloud ? ['空', '云海观心 · 澄明寂静']
    : isNalanda ? ['法', '缘起中道 · 正知正见']
    : isLibrary ? ['慧', '深入经藏 · 智慧如海']
    : isKyoto ? ['寂', '枯山水庭 · 独坐大雄峰']
    : isKoya ? ['密', '高野古杉 · 阿字本不生']
    : isTibet ? ['覺', '雪域扎仓 · 悲智双运']
    : isSea ? ['念', '南传森林 · 正念止观']
    : ['禪', '应无所住 · 而生其心'];

  // 1. World Surroundings per Tradition (Water / Cloud Sea / Nalanda / Kyoto Raked Sand / Koya Cedar Forest / Tibet Snow Plateau / SEA Palm Grove)
  if (isMinimal) {
    // Contemporary Minimalist Water-Moon Reflecting Pool (台湾法鼓山农禅寺水月道场 · 镜面黑石水池)
    const mirrorWater = new THREE.Mesh(
      new THREE.PlaneGeometry(78, 78),
      new THREE.MeshPhysicalMaterial({ color: 0x0e1918, roughness: 0.08, metalness: 0.35, clearcoat: 0.95, clearcoatRoughness: 0.06 })
    );
    mirrorWater.rotation.x = -Math.PI / 2;
    mirrorWater.position.y = -0.22;
    mirrorWater.receiveShadow = true;
    root.add(mirrorWater);
  } else if (isKyoto) {
    // Kyoto Karesansui Raked White Gravel Sea + Mossy Rock Islands + Crimson Japanese Maples!
    const sandMat = new THREE.MeshStandardMaterial({ color: 0xd9d5c9, roughness: 0.96, metalness: 0.0 });
    const gravel = new THREE.Mesh(new THREE.PlaneGeometry(78, 78), sandMat);
    gravel.rotation.x = -Math.PI / 2;
    gravel.position.y = -0.24;
    gravel.receiveShadow = true;
    root.add(gravel);
    // Engawa (缘侧灰空间) wide hinoki-wood veranda deck framing the raked gravel garden!
    const hinokiMat = new THREE.MeshStandardMaterial({ color: 0xc4a47c, roughness: 0.62 });
    const engawaL = new THREE.Mesh(new THREE.BoxGeometry(1.45, 0.16, 9.6), hinokiMat);
    engawaL.position.set(-5.35, 0.06, 0.3);
    const engawaR = engawaL.clone(); engawaR.position.x = 5.35;
    const engawaF = new THREE.Mesh(new THREE.BoxGeometry(12.2, 0.16, 1.45), hinokiMat);
    engawaF.position.set(0, 0.06, 4.95);
    root.add(engawaL, engawaR, engawaF);
    // Concentric raked gravel ripple rings around 3 mossy boulder islands
    const ringMat = new THREE.MeshBasicMaterial({ color: 0xb5afa0, transparent: true, opacity: 0.65, side: THREE.DoubleSide });
    const mossMat = new THREE.MeshStandardMaterial({ color: 0x3b6344, roughness: 0.9 });
    const rockMat = new THREE.MeshStandardMaterial({ color: 0x4b4f4d, roughness: 0.85 });
    [[-7.8, -1.5, 1.3], [7.6, -2.2, 1.1], [0.5, -8.5, 1.5]].forEach(([rx, rz, sc]) => {
      const moss = new THREE.Mesh(new THREE.CylinderGeometry(1.5 * sc, 1.8 * sc, 0.28, 16), mossMat);
      moss.position.set(rx, -0.14, rz);
      const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(0.95 * sc, 0), rockMat);
      rock.scale.set(1.1, 1.4, 0.85);
      rock.position.set(rx, 0.55 * sc, rz);
      root.add(moss, rock);
      [2.2, 2.8, 3.4].forEach((rr) => {
        const ring = new THREE.Mesh(new THREE.RingGeometry(rr * sc - 0.06, rr * sc, 36), ringMat);
        ring.rotation.x = -Math.PI / 2;
        ring.position.set(rx, -0.22, rz);
        root.add(ring);
      });
    });
    // Crimson Japanese Autumn Maples (红叶枫树)
    const mapleMat = new THREE.MeshStandardMaterial({ color: 0xb83828, roughness: 0.72 });
    [[-6.8, -5.2], [6.8, -5.0], [-7.5, 3.2]].forEach(([mx, mz]) => {
      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.22, 3.2, 8), mats.darkTimber);
      trunk.position.set(mx, 1.3, mz);
      const fol1 = new THREE.Mesh(new THREE.SphereGeometry(1.65, 12, 10), mapleMat);
      fol1.scale.set(1.4, 0.55, 1.2); fol1.position.set(mx, 3.1, mz);
      const fol2 = new THREE.Mesh(new THREE.SphereGeometry(1.25, 12, 10), new THREE.MeshStandardMaterial({ color: 0xd95838, roughness: 0.7 }));
      fol2.scale.set(1.3, 0.48, 1.1); fol2.position.set(mx + 0.7, 2.6, mz + 0.5);
      root.add(trunk, fol1, fol2);
    });
  } else if (isKoya) {
    // Mount Koya Shingon Ancient Cedar Forest Floor + Mossy Torii Gate + Stone Lantern Avenue!
    const forestFloor = new THREE.Mesh(new THREE.PlaneGeometry(78, 78), new THREE.MeshStandardMaterial({ color: 0x1f3628, roughness: 0.94 }));
    forestFloor.rotation.x = -Math.PI / 2;
    forestFloor.position.y = -0.25;
    root.add(forestFloor);
    const cedarBark = new THREE.MeshStandardMaterial({ color: 0x3b2a1e, roughness: 0.88 });
    const cedarLeaf = new THREE.MeshStandardMaterial({ color: 0x1c4530, roughness: 0.82 });
    for (let i = 0; i < 20; i++) {
      const a = (i / 20) * Math.PI * 2;
      if (Math.sin(a) > 0.7 && Math.abs(Math.cos(a)) < 0.4) continue;
      const r = 7.4 + (i % 3) * 2.4;
      const cx = Math.cos(a) * r, cz = Math.sin(a) * r;
      const tr = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.34, 8.5, 10), cedarBark);
      tr.position.set(cx, 3.9, cz);
      const cn = new THREE.Mesh(new THREE.ConeGeometry(1.9, 5.2, 8), cedarLeaf);
      cn.position.set(cx, 7.6, cz);
      root.add(tr, cn);
    }
    // Iconic Vermilion Shingon Sanctuary Gate placed cleanly in rear courtyard (z = -8.6) — ZERO overlap with central Buddha halo!
    const gateL = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.24, 5.2, 12), mats.lacquerRed);
    gateL.position.set(-2.6, 2.5, -8.6);
    const gateR = gateL.clone(); gateR.position.x = 2.6;
    const beamTop = new THREE.Mesh(new THREE.BoxGeometry(7.2, 0.32, 0.42), mats.lacquerRed);
    beamTop.position.set(0, 5.05, -8.6);
    const beamSub = new THREE.Mesh(new THREE.BoxGeometry(6.0, 0.2, 0.26), mats.antiqueGold);
    beamSub.position.set(0, 4.35, -8.6);
    root.add(gateL, gateR, beamTop, beamSub);
  } else if (isTibet) {
    // Tibetan Plateau Snow-Capped Highlands + Five-Color Prayer Flags + Golden Prayer Wheels!
    const plateau = new THREE.Mesh(new THREE.PlaneGeometry(78, 78), new THREE.MeshStandardMaterial({ color: 0x6b5c4c, roughness: 0.92 }));
    plateau.rotation.x = -Math.PI / 2;
    plateau.position.y = -0.25;
    root.add(plateau);
    // Distant snow-capped Himalayan peaks
    const snowMat = new THREE.MeshStandardMaterial({ color: 0xebeef2, roughness: 0.78 });
    [[-14, -18, 9], [-5, -22, 11], [6, -21, 10], [16, -17, 8.5]].forEach(([px, pz, ph]) => {
      const pk = new THREE.Mesh(new THREE.ConeGeometry(ph * 0.72, ph, 6), snowMat);
      pk.position.set(px, ph * 0.45 - 0.5, pz);
      root.add(pk);
    });
    // 5-Color Tibetan Prayer Flag Strands (蓝白红绿黄五色风马经幡) placed cleanly behind sanctuary (z = -5.8) — ZERO overlap with Buddha!
    const flagColors = [0x2b6cb0, 0xf7fafc, 0xc53030, 0x2f855a, 0xd69e2e];
    [[-5.2, -5.8, 5.2, -5.8], [-5.2, -5.8, -5.2, 3.8], [5.2, -5.8, 5.2, 3.8]].forEach(([x1, z1, x2, z2]) => {
      for (let i = 0; i < 10; i++) {
        const t = (i + 0.5) / 10;
        const fx = x1 + (x2 - x1) * t, fz = z1 + (z2 - z1) * t;
        const sag = Math.sin(t * Math.PI) * 0.42;
        const flag = new THREE.Mesh(
          new THREE.PlaneGeometry(0.42, 0.34),
          new THREE.MeshStandardMaterial({ color: flagColors[i % 5], side: THREE.DoubleSide, roughness: 0.75 })
        );
        flag.position.set(fx, 4.75 - sag, fz);
        if (Math.abs(x1 - x2) < 0.1) flag.rotation.y = Math.PI / 2;
        root.add(flag);
      }
    });
    // Golden Prayer Wheels row along right terrace edge
    for (let w = 0; w < 5; w++) {
      const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 0.44, 14), mats.antiqueGold);
      wheel.position.set(4.55, 0.85, -1.8 + w * 0.9);
      root.add(wheel);
    }
    // Authentic Inward-Battered Tibetan Stone Fortress Walls (梯形内倾厚石白墙红檐 + 辟邪黑窗框 + 法轮双鹿金顶)
    const tibetWhite = new THREE.MeshStandardMaterial({ color: 0xf0ece0, roughness: 0.82 });
    const tibetCrimson = new THREE.MeshStandardMaterial({ color: 0x7c1f1a, roughness: 0.68 });
    const tibetBlack = new THREE.MeshStandardMaterial({ color: 0x18181b, roughness: 0.85 });
    [[-5.25, 0.0, Math.PI / 2], [5.25, 0.0, Math.PI / 2]].forEach(([wx, wz, ry]) => {
      const wall = new THREE.Mesh(new THREE.BoxGeometry(8.6, 3.6, 0.55), tibetWhite);
      wall.position.set(wx, 1.75, wz);
      wall.rotation.y = ry;
      const frieze = new THREE.Mesh(new THREE.BoxGeometry(8.7, 0.58, 0.62), tibetCrimson);
      frieze.position.set(wx, 3.72, wz);
      frieze.rotation.y = ry;
      root.add(wall, frieze);
      [-2.2, 0.2, 2.4].forEach((wzOff) => {
        const winFrame = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.86, 0.66), tibetBlack);
        winFrame.position.set(wx, 2.35, wzOff);
        winFrame.rotation.y = ry;
        root.add(winFrame);
      });
    });
    // Golden Dharma Wheel flanked by Two Kneeling Deer (法轮双鹿金顶) crowning rear roof ridge
    const dWheel = new THREE.Mesh(new THREE.TorusGeometry(0.48, 0.07, 10, 20), mats.antiqueGold);
    dWheel.position.set(0, 6.25, -3.95);
    [-0.85, 0.85].forEach((dx) => {
      const deer = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.52, 8), mats.antiqueGold);
      deer.position.set(dx, 6.02, -3.95);
      root.add(deer);
    });
    root.add(dWheel);
  } else if (isSea) {
    // Southeast Asian Theravada Forest Monastery: Lush Emerald Meadow + 8 Bai Sema Boundary Stones + 3-Tier Glazed Roof + Chedi!
    const meadow = new THREE.Mesh(new THREE.PlaneGeometry(78, 78), new THREE.MeshStandardMaterial({ color: 0x294d34, roughness: 0.9 }));
    meadow.rotation.x = -Math.PI / 2;
    meadow.position.y = -0.25;
    root.add(meadow);
    // 8 Authentic Leaf-Shaped Boundary Stones (八块叶形界石 Bai Sema) marking sacred Sīmā结界 around Ubosot!
    const semaStone = new THREE.MeshStandardMaterial({ color: 0xe9e2cf, roughness: 0.55, metalness: 0.08 });
    for (let s = 0; s < 8; s++) {
      const a = (s / 8) * Math.PI * 2 + Math.PI / 8;
      const sx = Math.cos(a) * 6.05, sz = 0.25 + Math.sin(a) * 5.45;
      const sg = new THREE.Group();
      sg.position.set(sx, 0.0, sz);
      sg.rotation.y = -a + Math.PI / 2;
      const plinth = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.38, 0.42, 8), mats.antiqueGold);
      plinth.position.y = 0.21;
      const leaf = new THREE.Mesh(new THREE.ConeGeometry(0.26, 0.92, 6), semaStone);
      leaf.scale.set(1.0, 1.0, 0.32);
      leaf.position.y = 0.86;
      sg.add(plinth, leaf);
      root.add(sg);
    }
    // White-and-Gold Theravada Chedi Bell Stupa placed cleanly in rear courtyard (z = -10.2) — ZERO overlap with central Buddha!
    const whiteStucco = new THREE.MeshStandardMaterial({ color: 0xf4f0e6, roughness: 0.58 });
    const chediBase = new THREE.Mesh(new THREE.CylinderGeometry(1.4, 1.9, 1.1, 16), whiteStucco);
    chediBase.position.set(0, 0.65, -10.2);
    const chediBell = new THREE.Mesh(new THREE.SphereGeometry(1.2, 20, 14, 0, Math.PI * 2, 0, Math.PI * 0.6), whiteStucco);
    chediBell.position.set(0, 1.2, -10.2);
    const chediSpire = new THREE.Mesh(new THREE.ConeGeometry(0.42, 2.8, 16), mats.antiqueGold);
    chediSpire.position.set(0, 3.35, -10.2);
    root.add(chediBase, chediBell, chediSpire);
    // Tropical Palm Trees around clearing
    const palmLeaf = new THREE.MeshStandardMaterial({ color: 0x3b7a44, roughness: 0.68, side: THREE.DoubleSide });
    [[-6.6, -4.2], [6.6, -4.2], [-7.2, 2.4], [7.2, 2.4]].forEach(([px, pz]) => {
      const tr = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.24, 5.4, 8), mats.cedar);
      tr.position.set(px, 2.4, pz);
      root.add(tr);
      for (let f = 0; f < 6; f++) {
        const a = (f / 6) * Math.PI * 2;
        const frond = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.05, 0.42), palmLeaf);
        frond.position.set(px + Math.cos(a) * 0.9, 5.05, pz + Math.sin(a) * 0.9);
        frond.rotation.set(0, -a, -0.35);
        root.add(frond);
      }
    });
  } else if (!isCloud && !isNalanda) {
    const waterGeo = new THREE.PlaneGeometry(78, 78, 56, 56);
    const water = new THREE.Mesh(waterGeo, waterMat);
    water.rotation.x = -Math.PI / 2;
    water.position.y = -0.22;
    water.receiveShadow = true;
    root.add(water);
  } else if (isCloud) {
    // High-altitude drifting golden-white cloud sea ringing the distant mountain cliff BELOW & OUTSIDE all 1,016 seats
    const cloudMat = new THREE.MeshStandardMaterial({
      color: 0xf4eee2,
      emissive: 0x6b563a,
      emissiveIntensity: 0.22,
      transparent: true,
      opacity: 0.46,
      depthWrite: false,
      roughness: 0.96,
    });
    for (let i = 0; i < 24; i++) {
      const a = (i / 24) * Math.PI * 2;
      const r = 46 + (i % 4) * 6.5;
      const puff = new THREE.Mesh(new THREE.SphereGeometry(5.5 + (i % 4) * 1.4, 14, 10), cloudMat);
      puff.scale.set(2.2, 0.28, 1.5);
      puff.position.set(Math.cos(a) * r, -5.2 - (i % 3) * 1.4, Math.sin(a) * r);
      root.add(puff);
    }
  } else if (isNalanda) {
    // Warm ancient Indian sandstone monastery courtyard expanse
    const sandGround = new THREE.Mesh(
      new THREE.PlaneGeometry(78, 78),
      new THREE.MeshStandardMaterial({ color: 0x7c503a, roughness: 0.92, metalness: 0.02 })
    );
    sandGround.rotation.x = -Math.PI / 2;
    sandGround.position.y = -0.26;
    sandGround.receiveShadow = true;
    root.add(sandGround);
  }

  // 2. Distinct Platform Geometry per World!
  if (isCloud) {
    // Circular Emei Golden Summit carved marble cliff terrace
    const marbleMat = new THREE.MeshStandardMaterial({ color: 0xd9d2c3, roughness: 0.62, metalness: 0.08 });
    const deck = new THREE.Mesh(new THREE.CylinderGeometry(5.5, 6.0, 0.46, 36), marbleMat);
    deck.position.set(0, -0.05, 0.2);
    deck.receiveShadow = true;
    root.add(deck);
    const goldRim = new THREE.Mesh(new THREE.TorusGeometry(5.52, 0.06, 10, 48), mats.antiqueGold);
    goldRim.rotation.x = Math.PI / 2;
    goldRim.position.set(0, 0.19, 0.2);
    root.add(goldRim);
    // Circular stone balustrade posts around summit rim
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2;
      if (Math.sin(a) > 0.72) continue; // Keep front entrance open
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.11, 0.78, 10), marbleMat);
      post.position.set(Math.cos(a) * 5.25, 0.55, 0.2 + Math.sin(a) * 5.25);
      const cap = new THREE.Mesh(new THREE.SphereGeometry(0.11, 10, 10), mats.antiqueGold);
      cap.position.set(Math.cos(a) * 5.25, 0.98, 0.2 + Math.sin(a) * 5.25);
      root.add(post, cap);
    }
  } else if (isLotus) {
    // Open-air Octagonal White-Jade Lotus Island on moonlit lake
    const jadeMat = new THREE.MeshStandardMaterial({ color: 0xcbd8d2, roughness: 0.42, metalness: 0.12 });
    const deck = new THREE.Mesh(new THREE.CylinderGeometry(5.3, 5.7, 0.38, 8), jadeMat);
    deck.position.set(0, -0.04, 0.25);
    deck.receiveShadow = true;
    root.add(deck);
    // Giant Glowing Full Moon rising over the lake horizon!
    const moon = new THREE.Mesh(
      new THREE.SphereGeometry(2.6, 28, 24),
      new THREE.MeshBasicMaterial({ color: 0xfff3d1 })
    );
    moon.position.set(0, 5.6, -22);
    root.add(moon);
    // Ring of 10 giant luminous pink-gold blooming 3D lotus flowers around the island
    const pinkLotusMat = new THREE.MeshStandardMaterial({ color: 0xffb3c6, emissive: 0xd96688, emissiveIntensity: 0.55, roughness: 0.35, side: THREE.DoubleSide });
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2 + 0.2;
      const lx = Math.cos(a) * 7.2, lz = 0.2 + Math.sin(a) * 6.8;
      const lg = new THREE.Group();
      lg.position.set(lx, -0.14, lz);
      const pad = new THREE.Mesh(new THREE.CylinderGeometry(0.85, 0.85, 0.04, 16), new THREE.MeshStandardMaterial({ color: 0x2a5c46, roughness: 0.7 }));
      lg.add(pad);
      for (let k = 0; k < 8; k++) {
        const ka = (k / 8) * Math.PI * 2;
        const pet = new THREE.Mesh(new THREE.ConeGeometry(0.18, 0.48, 5), pinkLotusMat);
        pet.position.set(Math.cos(ka) * 0.28, 0.16, Math.sin(ka) * 0.28);
        pet.rotation.set(Math.sin(ka) * 0.72, -ka, -Math.cos(ka) * 0.72);
        lg.add(pet);
      }
      const core = new THREE.Mesh(new THREE.SphereGeometry(0.16, 12, 12), mats.lanternGlow);
      core.position.y = 0.18;
      lg.add(core);
      root.add(lg);
    }
  } else {
    // Classic Song Cedar / Nalanda Terracotta / Ci-En Lacquer Courtyard Deck
    const deckGeo = new THREE.BoxGeometry(9.6, 0.42, 8.2);
    const deck = new THREE.Mesh(deckGeo, isNalanda ? mats.terracotta : mats.cedar);
    deck.position.set(0, -0.05, 0.3);
    deck.receiveShadow = true;
    root.add(deck);
    const plinth = new THREE.Mesh(new THREE.BoxGeometry(10.1, 0.45, 8.7), isNalanda ? mats.terracotta : mats.stone);
    plinth.position.set(0, -0.35, 0.3);
    root.add(plinth);
  }

  // Woven Song Tatami / Silk Meditation Carpet at center
  const carpet = new THREE.Mesh(
    isCloud || isLotus ? new THREE.CylinderGeometry(3.5, 3.55, 0.04, 28) : new THREE.BoxGeometry(6.6, 0.04, 5.2),
    mats.tatami
  );
  carpet.position.set(0, 0.17, 0.55);
  carpet.receiveShadow = true;
  root.add(carpet);

  // Side timber railings (for pavilion/bamboo/nalanda/library)
  if (!isCloud && !isLotus) {
    const railMat = isNalanda ? mats.terracotta : (isLibrary ? mats.lacquerRed : mats.darkTimber);
    [[-4.65, 0.3, 0, 8.0], [4.65, 0.3, 0, 8.0]].forEach(([rx, rz, rotY, len]) => {
      const topRail = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.08, len), railMat);
      topRail.position.set(rx, 0.78, rz);
      topRail.rotation.y = rotY;
      root.add(topRail);
      for (let p = -3.6; p <= 3.6; p += 1.8) {
        const post = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.68, 0.10), railMat);
        post.position.set(rx, 0.45, rz + p);
        root.add(post);
      }
    });
  }

  // 3. Distinct Architectural Superstructure per World!
  if (isCloud) {
    // 3-Tier Shimmering Golden Summit Pagoda (峨眉金顶宝塔) placed cleanly in rear courtyard (z=-10.2) — ZERO overlap with central Buddha!
    const pagoda = new THREE.Group();
    pagoda.position.set(0, 0.18, -10.2);
    const base = new THREE.Mesh(new THREE.CylinderGeometry(1.55, 1.8, 0.7, 8), mats.stone);
    base.position.y = 0.35;
    pagoda.add(base);
    [0, 1, 2].forEach((tier) => {
      const y = 1.05 + tier * 1.15;
      const s = 1 - tier * 0.22;
      const body = new THREE.Mesh(new THREE.CylinderGeometry(1.05 * s, 1.15 * s, 0.85, 8), mats.lacquerRed);
      body.position.y = y;
      const eave = new THREE.Mesh(new THREE.ConeGeometry(1.75 * s, 0.55, 8), mats.antiqueGold);
      eave.position.y = y + 0.58;
      pagoda.add(body, eave);
    });
    const spire = new THREE.Mesh(new THREE.ConeGeometry(0.16, 1.15, 12), mats.antiqueGold);
    spire.position.y = 4.65;
    pagoda.add(spire);
    root.add(pagoda);
  } else if (isMinimal) {
    // Contemporary Minimalist Fair-Faced Concrete & Suspended Teak Water-Moon Pavilion (姚仁喜水月道场 + 镂空《金刚经》光影长廊)
    const concreteMat = new THREE.MeshStandardMaterial({ color: 0x9fa39e, roughness: 0.78, metalness: 0.04 });
    const teakMat = new THREE.MeshStandardMaterial({ color: 0x8b623f, roughness: 0.56, metalness: 0.05 });
    const glassMat = new THREE.MeshPhysicalMaterial({ color: 0xdceae6, transparent: true, opacity: 0.24, roughness: 0.08, metalness: 0.12, clearcoat: 0.9 });
    // Suspended Floating Teak-Wood Upper Box (无柱透明大殿上方悬浮木盒)
    const floatingBox = new THREE.Mesh(new THREE.BoxGeometry(9.2, 1.35, 7.6), teakMat);
    floatingBox.position.set(0, 6.25, 0.15);
    const roofSlab = new THREE.Mesh(new THREE.BoxGeometry(10.6, 0.24, 9.0), concreteMat);
    roofSlab.position.set(0, 7.05, 0.15);
    root.add(floatingBox, roofSlab);
    // Subtle corner glass fins (transparent column-free lower sanctuary)
    [[-4.45, -3.55], [4.45, -3.55], [-4.45, 3.75], [4.45, 3.75]].forEach(([gx, gz]) => {
      const fin = new THREE.Mesh(new THREE.BoxGeometry(0.08, 5.4, 0.55), glassMat);
      fin.position.set(gx, 2.88, gz);
      root.add(fin);
    });
    // Fair-Faced Concrete Perforated Sutra Colonnade (清水混凝土镂空经文光影长廊) flanking left & right
    [-5.85, 5.85].forEach((cx) => {
      const lintel = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.36, 9.4), concreteMat);
      lintel.position.set(cx, 3.95, 0.2);
      root.add(lintel);
      for (let z = -3.8; z <= 4.0; z += 1.56) {
        const pier = new THREE.Mesh(new THREE.BoxGeometry(0.38, 3.85, 0.42), concreteMat);
        pier.position.set(cx, 1.95, z);
        root.add(pier);
        const lightSlit = new THREE.Mesh(
          new THREE.PlaneGeometry(0.65, 2.6),
          new THREE.MeshBasicMaterial({ color: 0xffe9b8, transparent: true, opacity: 0.16, side: THREE.DoubleSide })
        );
        lightSlit.rotation.y = Math.PI / 2;
        lightSlit.position.set(cx > 0 ? cx - 0.24 : cx + 0.24, 2.0, z + 0.78);
        root.add(lightSlit);
      }
    });
  } else if (isNalanda) {
    // Authentic Ancient Indian Terracotta Brick Mahastupa (那烂陀大佛塔) + Pradakshina Circumambulation Ring + Sanchi Torana Gate!
    const stupa = new THREE.Group();
    stupa.position.set(0, 0.18, -10.0);
    const sBase1 = new THREE.Mesh(new THREE.BoxGeometry(3.8, 0.85, 2.8), mats.terracotta);
    sBase1.position.y = 0.42;
    const sBase2 = new THREE.Mesh(new THREE.BoxGeometry(2.9, 0.7, 2.2), mats.terracotta);
    sBase2.position.y = 1.18;
    const dome = new THREE.Mesh(new THREE.SphereGeometry(1.32, 24, 18, 0, Math.PI * 2, 0, Math.PI * 0.56), mats.terracotta);
    dome.position.y = 1.5;
    const harmika = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.42, 0.68), mats.antiqueGold);
    harmika.position.y = 2.95;
    const umbrella = new THREE.Mesh(new THREE.ConeGeometry(0.55, 1.1, 16), mats.antiqueGold);
    umbrella.position.y = 3.7;
    stupa.add(sBase1, sBase2, dome, harmika, umbrella);
    root.add(stupa);
    // Pradakshina Clockwise Circumambulation Path Ring (顺时针右绕道)
    const pradRing = new THREE.Mesh(
      new THREE.RingGeometry(5.6, 6.45, 48),
      new THREE.MeshStandardMaterial({ color: 0xb9825c, roughness: 0.82, side: THREE.DoubleSide })
    );
    pradRing.rotation.x = -Math.PI / 2;
    pradRing.position.set(0, -0.21, 0.25);
    root.add(pradRing);
    // Sanchi/Nalanda Carved Sandstone Torana Gateway (z = -6.8, cleanly clear of Buddha!)
    [-1.85, 1.85].forEach((tx) => {
      const tCol = new THREE.Mesh(new THREE.BoxGeometry(0.36, 4.4, 0.36), mats.terracotta);
      tCol.position.set(tx, 2.15, -6.8);
      root.add(tCol);
    });
    [3.55, 4.15, 4.72].forEach((ty) => {
      const architrave = new THREE.Mesh(new THREE.BoxGeometry(4.95, 0.24, 0.30), mats.terracotta);
      architrave.position.set(0, ty, -6.8);
      root.add(architrave);
    });
    // Silk Road Grotto Cave Vault Arch + Coffered Caisson Ceiling (敦煌莫高窟第249窟/大足石窟穹隆藻井)
    if (siteDNA?.paradigm === 'silk_road_grotto') {
      const caveMat = new THREE.MeshStandardMaterial({ color: 0x8b674d, roughness: 0.88, side: THREE.DoubleSide });
      const vault = new THREE.Mesh(new THREE.CylinderGeometry(5.8, 5.8, 8.6, 24, 1, true, 0, Math.PI), caveMat);
      vault.rotation.z = Math.PI / 2;
      vault.rotation.y = Math.PI / 2;
      vault.position.set(0, 3.2, -0.2);
      const caisson = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.22, 3.2), mats.antiqueGold);
      caisson.position.set(0, 7.65, -1.2);
      root.add(vault, caisson);
    }
    // Flanking red-brick sandstone pillars (open-air archaeological cloister!)
    [[-4.2, -3.2], [4.2, -3.2], [-4.2, 0.4], [4.2, 0.4], [-4.2, 3.6], [4.2, 3.6]].forEach(([px, pz]) => {
      const col = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.26, 3.4, 12), mats.terracotta);
      col.position.set(px, 1.85, pz);
      const cap = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.24, 0.7), mats.stone);
      cap.position.set(px, 3.6, pz);
      root.add(col, cap);
    });
  } else if (isBamboo) {
    // Dense 360° Emerald Bamboo Grove + Light Open Slatted Bamboo Tea Pergola!
    const bambooMat = new THREE.MeshStandardMaterial({ color: 0x3b7a4c, roughness: 0.48, metalness: 0.05 });
    const bambooLeafMat = new THREE.MeshStandardMaterial({ color: 0x2c663b, roughness: 0.72 });
    for (let i = 0; i < 28; i++) {
      const a = (i / 28) * Math.PI * 2;
      if (Math.sin(a) > 0.68 && Math.abs(Math.cos(a)) < 0.45) continue; // Keep camera corridor clear
      const r = 5.4 + (i % 3) * 1.4;
      const h = 5.2 + (i % 4) * 1.1;
      const bx = Math.cos(a) * r, bz = 0.2 + Math.sin(a) * r;
      const stalk = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.085, h, 8), bambooMat);
      stalk.position.set(bx, h * 0.5 - 0.2, bz);
      stalk.rotation.z = Math.sin(i * 1.7) * 0.06;
      const canopy = new THREE.Mesh(new THREE.SphereGeometry(0.85, 10, 8), bambooLeafMat);
      canopy.scale.set(1.4, 0.5, 1.2);
      canopy.position.set(bx, h - 0.5, bz);
      root.add(stalk, canopy);
    }
    // Light slatted bamboo pergola beams overhead (lets sky & sunbeams filter through!)
    [[-4.2, -3.2], [4.2, -3.2], [-4.2, 3.6], [4.2, 3.6]].forEach(([px, pz]) => {
      const col = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.13, 3.9, 10), bambooMat);
      col.position.set(px, 2.1, pz);
      root.add(col);
    });
    for (let z = -3.0; z <= 3.4; z += 1.05) {
      const slat = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 9.0, 8), bambooMat);
      slat.rotation.z = Math.PI / 2;
      slat.position.set(0, 4.05, z);
      root.add(slat);
    }
  } else if (isLotus) {
    // Open-air Moonlit Lotus Island: 4 delicate jade lantern pillars (no roof blocking the moon!)
    [[-3.6, -2.8], [3.6, -2.8], [-3.6, 2.8], [3.6, 2.8]].forEach(([px, pz]) => {
      const col = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.12, 2.4, 12), mats.stone);
      col.position.set(px, 1.35, pz);
      const orb = new THREE.Mesh(new THREE.SphereGeometry(0.20, 14, 14), mats.lanternGlow);
      orb.position.set(px, 2.65, pz);
      root.add(col, orb);
    });
  } else {
    // Classic Song-Liao Column-Reduction Pavilion (`songfeng` / `ci_en`) OR Thai 3-Tier Glazed Ubosot (`isSea`)
    const colMat = isSea ? mats.antiqueGold : (isLibrary ? mats.lacquerRed : mats.darkTimber);
    // 4 outer corner pillars only (辽宋减柱造 · 无柱大跨度礼佛空间!)
    const pillarPositions = [
      [-4.35, -3.65], [4.35, -3.65],
      [-4.35, 3.85], [4.35, 3.85],
    ];
    pillarPositions.forEach(([px, pz]) => {
      const baseStone = new THREE.Mesh(new THREE.CylinderGeometry(0.21, 0.26, 0.16, 12), mats.stone);
      baseStone.position.set(px, 0.22, pz);
      const col = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.16, 5.45, isSea ? 8 : 16), colMat);
      col.position.set(px, 2.98, pz);
      col.castShadow = true;
      // Layered Yingzao Fashi Dougong Bracket Set (《营造法式》材分三层叠涩斗拱)
      const b1 = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.14, 0.46), isLibrary ? mats.antiqueGold : mats.lacquerRed);
      b1.position.set(px, 5.58, pz);
      const b2 = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.14, 0.66), mats.antiqueGold);
      b2.position.set(px, 5.72, pz);
      const b3 = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.12, 0.84), isLibrary ? mats.lacquerRed : mats.darkTimber);
      b3.position.set(px, 5.85, pz);
      root.add(baseStone, col, b1, b2, b3);
    });
    if (isSea) {
      // 3-Tier Steep Thai Orange-Green Glazed-Tile Roof (三层橙绿琉璃瓦陡峭叠檐) + Golden Chofah Finials (天鹰脊饰)
      const thaiOrange = new THREE.MeshStandardMaterial({ color: 0xc85a22, roughness: 0.32, metalness: 0.25 });
      const thaiGreen = new THREE.MeshStandardMaterial({ color: 0x1d6b47, roughness: 0.34, metalness: 0.22 });
      const tier1 = new THREE.Mesh(new THREE.ConeGeometry(8.4, 1.5, 4), thaiGreen);
      tier1.rotation.y = Math.PI / 4; tier1.position.set(0, 6.45, 0.25);
      const tier2 = new THREE.Mesh(new THREE.ConeGeometry(6.6, 1.6, 4), thaiOrange);
      tier2.rotation.y = Math.PI / 4; tier2.position.set(0, 7.35, 0.25);
      const tier3 = new THREE.Mesh(new THREE.ConeGeometry(4.4, 1.5, 4), mats.antiqueGold);
      tier3.rotation.y = Math.PI / 4; tier3.position.set(0, 8.35, 0.25);
      // Golden Chofah horn finials at front & rear ridge ends
      [-2.1, 2.6].forEach((cz) => {
        const chofah = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.95, 8), mats.antiqueGold);
        chofah.position.set(0, 9.15, cz);
        chofah.rotation.x = cz > 0 ? 0.38 : -0.38;
        root.add(chofah);
      });
      root.add(tier1, tier2, tier3);
    } else {
      // Juzhe Concave Sweeping Roof (《营造法式》举折凹曲线双坡歇山顶: 下缓上陡)
      const roofMat = isLibrary ? mats.lacquerRed : mats.darkTimber;
      const roofLowerEave = new THREE.Mesh(new THREE.ConeGeometry(8.5, 1.25, 4), roofMat);
      roofLowerEave.rotation.y = Math.PI / 4;
      roofLowerEave.position.set(0, 6.45, 0.25);
      roofLowerEave.castShadow = true;
      const roofUpperSteep = new THREE.Mesh(new THREE.ConeGeometry(5.6, 1.75, 4), roofMat);
      roofUpperSteep.rotation.y = Math.PI / 4;
      roofUpperSteep.position.set(0, 7.45, 0.25);
      const roofRidge = new THREE.Mesh(new THREE.BoxGeometry(4.4, 0.18, 0.24), mats.antiqueGold);
      roofRidge.position.set(0, 8.35, 0.25);
      root.add(roofLowerEave, roofUpperSteep, roofRidge);
    }
    if (isLibrary) {
      // Double-tier Imperial Sutra Library upper roof + 4 hanging palace silk lanterns + towering golden scroll shelves!
      const roofUpper = new THREE.Mesh(new THREE.ConeGeometry(4.6, 1.35, 4), mats.antiqueGold);
      roofUpper.rotation.y = Math.PI / 4;
      roofUpper.position.set(0, 8.20, 0.25);
      root.add(roofUpper);
      [[-4.05, -3.35], [4.05, -3.35], [-4.15, -1.1], [4.15, -1.1]].forEach(([sx, sz]) => {
        const shelf = new THREE.Mesh(new THREE.BoxGeometry(1.5, 2.8, 0.48), mats.lacquerRed);
        shelf.position.set(sx, 1.55, sz);
        root.add(shelf);
        for (let row = 0; row < 4; row++) {
          const scrollBar = new THREE.Mesh(new THREE.BoxGeometry(1.32, 0.16, 0.52), mats.antiqueGold);
          scrollBar.position.set(sx, 0.65 + row * 0.58, sz);
          root.add(scrollBar);
        }
      });
      [[-2.8, 1.6], [2.8, 1.6], [-2.8, -1.6], [2.8, -1.6]].forEach(([lx, lz]) => {
        const cord = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 1.1, 6), mats.antiqueGold);
        cord.position.set(lx, 3.85, lz);
        const globe = new THREE.Mesh(new THREE.SphereGeometry(0.24, 14, 12), mats.lanternGlow);
        globe.scale.set(1, 1.3, 1);
        globe.position.set(lx, 3.15, lz);
        root.add(cord, globe);
      });
    }
  }

  const hasDeityStatue = isGrandHall || (!isChanHall && !isDharmaHall && !isMountainGate && !isRefectory);

  // Back Focal Screen & Hanging Scroll ONLY in non-Buddha-statue halls (e.g. Chan Hall / Dharma Lecture Hall) so it NEVER clips behind the Buddha halo!
  if (!hasDeityStatue && !isCloud && !isNalanda && !isLotus && !isGrandHall && !isMountainGate) {
    const backFrame = new THREE.Mesh(new THREE.BoxGeometry(4.3, 3.4, 0.14), isLibrary ? mats.lacquerRed : mats.darkTimber);
    backFrame.position.set(0, 1.9, -3.38);
    const backShoji = new THREE.Mesh(new THREE.PlaneGeometry(4.0, 3.1), mats.shoji);
    backShoji.position.set(0, 1.9, -3.30);
    root.add(backFrame, backShoji);

    const scrollMesh = new THREE.Mesh(new THREE.PlaneGeometry(1.52, 2.28), mats.makeScrollMaterial(scrollMeta[0], scrollMeta[1]));
    scrollMesh.position.set(0, 2.08, -3.21);
    const scrollRodTop = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, 1.66, 12), mats.antiqueGold);
    scrollRodTop.rotation.z = Math.PI / 2;
    scrollRodTop.position.set(0, 3.24, -3.20);
    const scrollRodBot = scrollRodTop.clone();
    scrollRodBot.position.set(0, 0.92, -3.20);
    root.add(scrollMesh, scrollRodTop, scrollRodBot);
  }

  // Distinct Purpose-Built 3D Hall Interiors/Exteriors per Functional Space & Site DNA!
  // Enshrine real intact Museum Buddhist statue in EVERY main sanctuary/hall (all 81 sites + default Zen hall!)
  if (hasDeityStatue) {
    // 1. GRAND BUDDHA HALL / ALL 81 SITE SANCTUARIES — Real CC0 Smithsonian Museum Sacred Statue!
    const deityStatue = buildSacredDeityStatue(siteDNA, mats);
    root.add(deityStatue);
    if (isGrandHall) {
      const pillarCol = new THREE.MeshStandardMaterial({ color: siteDNA?.pillarColor || 0x7c2922, roughness: 0.55 });
      [-3.7, 3.7].forEach((px) => {
        const pillar = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.27, 5.2, 16), pillarCol);
        pillar.position.set(px, 2.6, -3.95);
        root.add(pillar);
      });
    }
  } else if (isChanHall) {
    // 2. CHAN MEDITATION HALL (禅堂 · 东西广单 + 环形跑香道 + 圣僧文殊龛 + 钟板)
    const benchMat = new THREE.MeshStandardMaterial({ color: 0x5c3e26, roughness: 0.72 });
    const matTop = new THREE.MeshStandardMaterial({ color: 0xc2b28a, roughness: 0.88 });
    // East & West Guangdan raised meditation benches (东西广单)
    [-3.75, 3.75].forEach((bx) => {
      const bench = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.56, 5.6), benchMat);
      bench.position.set(bx, 0.46, 0.35);
      const pad = new THREE.Mesh(new THREE.BoxGeometry(1.05, 0.06, 5.45), matTop);
      pad.position.set(bx, 0.77, 0.35);
      root.add(bench, pad);
    });
    // Central circular Walking-Meditation Track (环形跑香道)
    const track = new THREE.Mesh(new THREE.RingGeometry(1.55, 2.45, 36), new THREE.MeshStandardMaterial({ color: 0x7b5a3c, roughness: 0.65, side: THREE.DoubleSide }));
    track.rotation.x = -Math.PI / 2;
    track.position.set(0, 0.215, 0.55);
    // Hanging Wooden Zhongban & Xiangban board (钟板与香板)
    const zhongban = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.85, 0.06), benchMat);
    zhongban.position.set(-2.9, 2.15, -2.85);
    root.add(track, zhongban);
  } else if (isDharmaHall) {
    // 3. DHARMA LECTURE HALL (法堂与照堂 · 住持升座狮子座 + 红木讲经案)
    const dais = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.65, 2.1), mats.lacquerRed);
    dais.position.set(0, 0.52, -2.55);
    const throneBack = new THREE.Mesh(new THREE.BoxGeometry(1.6, 1.9, 0.14), mats.antiqueGold);
    throneBack.position.set(0, 1.75, -3.15);
    const lectern = new THREE.Mesh(new THREE.BoxGeometry(1.45, 0.78, 0.65), mats.darkTimber);
    lectern.position.set(0, 1.24, -1.92);
    const sutraBook = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.07, 0.36), mats.antiqueGold);
    sutraBook.position.set(0, 1.66, -1.92);
    root.add(dais, throneBack, lectern, sutraBook);
  } else if (isMountainGate) {
    // 4. MOUNTAIN GATE & CLOISTER (山门与回廊 · 三解脱门石牌坊)
    const gate = new THREE.Group();
    gate.position.set(0, 0.18, -3.6);
    [-3.2, -1.1, 1.1, 3.2].forEach((gx) => {
      const col = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.22, 4.4, 12), mats.lacquerRed);
      col.position.set(gx, 2.2, 0);
      gate.add(col);
    });
    const lintel = new THREE.Mesh(new THREE.BoxGeometry(7.6, 0.45, 0.55), mats.darkTimber);
    lintel.position.set(0, 4.2, 0);
    const eave = new THREE.Mesh(new THREE.BoxGeometry(8.4, 0.35, 1.45), mats.antiqueGold);
    eave.position.set(0, 4.62, 0);
    gate.add(lintel, eave);
    root.add(gate);
  } else if (isRefectory) {
    // 5. FIVE-CONTEMPLATIONS REFECTORY & TEA HALL (五观斋堂与客堂 · 长条过堂斋桌 + 茶席)
    const tblMat = new THREE.MeshStandardMaterial({ color: 0x6c4c30, roughness: 0.7 });
    const bowlMat = new THREE.MeshStandardMaterial({ color: 0xdbe6de, roughness: 0.32, metalness: 0.1 });
    [-2.4, 2.4].forEach((tx) => {
      const tbl = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.62, 4.6), tblMat);
      tbl.position.set(tx, 0.50, 0.45);
      root.add(tbl);
      [-1.4, -0.45, 0.45, 1.4].forEach((bz) => {
        const bwl = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.08, 0.09, 12), bowlMat);
        bwl.position.set(tx, 0.85, 0.45 + bz);
        root.add(bwl);
      });
    });
  }

  // 4. Sculpted Bronze Offering Altar Ensemble placed cleanly IN FRONT of the Sumeru Pedestal (z = -1.02, zero overlap with z = -3.35 Buddha!)
  const altarZ = hasDeityStatue ? -1.02 : -2.35;
  const altarTable = new THREE.Mesh(new THREE.BoxGeometry(2.55, 0.56, 0.68), mats.darkTimber);
  altarTable.position.set(0, 0.44, altarZ);
  altarTable.castShadow = true;
  altarTable.receiveShadow = true;
  const altarTrim = new THREE.Mesh(new THREE.BoxGeometry(2.64, 0.05, 0.74), mats.antiqueGold);
  altarTrim.position.set(0, 0.73, altarZ);
  root.add(altarTable, altarTrim);

  // Tripod Bronze Incense Burner (青铜三足鼎炉) on front offering table
  const censerGroup = new THREE.Group();
  censerGroup.position.set(0, 0.76, altarZ + 0.04);
  const bowl = new THREE.Mesh(new THREE.SphereGeometry(0.20, 18, 14, 0, Math.PI * 2, Math.PI * 0.32, Math.PI * 0.68), mats.bronze);
  bowl.position.y = 0.18;
  const rim = new THREE.Mesh(new THREE.TorusGeometry(0.18, 0.022, 10, 24), mats.antiqueGold);
  rim.rotation.x = Math.PI / 2;
  rim.position.y = 0.22;
  const ember = new THREE.Mesh(new THREE.SphereGeometry(0.045, 10, 10), mats.lanternGlow);
  ember.position.y = 0.28;
  // Incense sticks
  [-0.035, 0, 0.035].forEach((ix) => {
    const stick = new THREE.Mesh(new THREE.CylinderGeometry(0.005, 0.005, 0.22, 6), mats.lacquerRed);
    stick.position.set(ix, 0.32, 0);
    stick.rotation.z = ix * 1.4;
    censerGroup.add(stick);
  });
  const smokeRibbon = createIncenseSmokeRibbon();
  smokeRibbon.position.set(0, 0.36, 0);
  if (hasDeityStatue) {
    smokeRibbon.scale.set(0.45, 0.34, 0.45);
  } else {
    smokeRibbon.scale.setScalar(0.65);
  }
  censerGroup.add(bowl, rim, ember, smokeRibbon);
  root.add(censerGroup);

  // Interactive Hanging Bronze Temple Bell on carved wooden frame (right side of front offering table)
  const bellRig = new THREE.Group();
  bellRig.position.set(0.95, 0.76, altarZ + 0.04);
  const bellPostL = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.026, 0.56, 8), mats.darkTimber);
  bellPostL.position.set(-0.20, 0.28, 0);
  const bellPostR = bellPostL.clone(); bellPostR.position.x = 0.20;
  const bellBar = new THREE.Mesh(new THREE.BoxGeometry(0.50, 0.045, 0.055), mats.antiqueGold);
  bellBar.position.y = 0.56;
  const bellPivot = new THREE.Group();
  bellPivot.position.set(0, 0.52, 0);
  const bellBody = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.145, 0.26, 20), mats.bronze);
  bellBody.position.y = -0.19;
  bellBody.userData.isBell = true;
  bellPivot.add(bellBody);
  bellRig.add(bellPostL, bellPostR, bellBar, bellPivot);
  root.add(bellRig);

  // Celadon Tea Set (left side of front offering table)
  const teapot = new THREE.Mesh(new THREE.SphereGeometry(0.10, 14, 12), mats.celadon);
  teapot.scale.set(1.1, 0.82, 1.1);
  teapot.position.set(-0.88, 0.84, altarZ + 0.04);
  const cup1 = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.028, 0.06, 12), mats.celadon);
  cup1.position.set(-0.66, 0.80, altarZ + 0.10);
  const cup2 = cup1.clone(); cup2.position.set(-1.08, 0.80, altarZ + 0.10);
  root.add(teapot, cup1, cup2);

  // Floating Breathing Golden Lotus (only in non-Buddha halls, or gracefully low on the offering table so it NEVER overlaps the Buddha!)
  const lotusGroup = new THREE.Group();
  lotusGroup.position.set(0, hasDeityStatue ? 0.82 : 1.62, hasDeityStatue ? altarZ - 0.18 : -2.28);
  lotusGroup.visible = !hasDeityStatue;
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    const p = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.30, 5), mats.lotusPetal);
    p.position.set(Math.cos(a) * 0.20, 0.04, Math.sin(a) * 0.20);
    p.rotation.set(Math.sin(a) * 0.72, -a, -Math.cos(a) * 0.72);
    lotusGroup.add(p);
  }
  const lotusCore = new THREE.Mesh(new THREE.SphereGeometry(0.10, 14, 14), mats.lanternGlow);
  lotusGroup.add(lotusCore);
  root.add(lotusGroup);

  // 5. 10 Harmonious Interactive Lotus Meditation Seats (two-tier crescent supporting up to 10 practitioners!)
  const seatCoords = [
    [-2.55, 0.15], [-1.70, 1.25], [-0.55, 1.85], [0.55, 1.85], [1.70, 1.25],
    [2.55, 0.15], [-2.20, 2.35], [-0.85, 2.85], [0.85, 2.85], [2.20, 2.35],
  ];
  const seatMeshes = [];
  seatCoords.forEach(([sx, sz], idx) => {
    const sg = new THREE.Group();
    sg.position.set(sx, 0.20, sz);
    const cushion = new THREE.Mesh(
      new THREE.CylinderGeometry(0.46, 0.50, 0.11, 24),
      new THREE.MeshStandardMaterial({ color: idx === 5 ? 0x4f3b22 : 0x263b32, roughness: 0.82 })
    );
    cushion.receiveShadow = true;
    cushion.userData.seatIndex = idx;
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(0.50, 0.018, 10, 32),
      idx === 5 ? mats.antiqueGold : new THREE.MeshStandardMaterial({ color: 0xcab07a, emissive: 0x5c4318, emissiveIntensity: 0.45 })
    );
    ring.rotation.x = Math.PI / 2;
    ring.position.y = 0.01;
    sg.add(cushion, ring);
    root.add(sg);
    seatMeshes.push({ x: sx, z: sz, group: sg, mesh: cushion });
  });

  // 6. Subtle Volumetric Golden God-Rays Framing the Pavilion (never washing out the calligraphy scroll!)
  const godRays = [];
  const rayConfigs = [
    [-3.1, 3.8, -1.2, -0.34, 0.075],
    [3.1, 3.7, -0.9, -0.32, 0.068],
  ];
  rayConfigs.forEach(([rx, ry, rz, rotZ, op]) => {
    const mat = createGodRayMaterial(isLotus ? 0xaed2ff : 0xffdda0, op);
    const cone = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 1.65, 6.2, 18, 1, true), mat);
    cone.position.set(rx, ry - 1.2, rz);
    cone.rotation.z = rotZ;
    cone.rotation.x = 0.14;
    root.add(cone);
    godRays.push(mat);
  });

  // 7. Surrounding Living Song Courtyard: Stone Lanterns, Curved Wooden Bridge, Bamboo/Pines, Water Lilies, Koi & Cranes
  const lanternLights = [];
  [[-4.9, -3.8], [4.9, -3.8], [-5.2, 4.1], [5.2, 4.1]].forEach(([lx, lz], i) => {
    const lan = buildStoneLantern(mats, i < 2);
    lan.position.set(lx, -0.18, lz);
    root.add(lan);
    if (lan.userData.light) lanternLights.push(lan.userData.light);
  });

  // Curved Song Wooden Moon-Bridge leading out over the lotus pond
  if (!isCloud) {
    for (let i = 0; i < 9; i++) {
      const t = (i / 8) - 0.5;
      const archY = Math.cos(t * Math.PI) * 0.55 - 0.12;
      const plank = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.08, 0.55), mats.cedar);
      plank.position.set(0, archY, 4.75 + i * 0.56);
      plank.rotation.x = Math.sin(t * Math.PI) * 0.22;
      root.add(plank);
    }
  }

  // Living Swaying Bamboo Groves & Song Pines framing the courtyard vista
  const swayFoliage = [];
  const treeSpots = isBamboo
    ? [[-6.5, -2.5], [-7.2, 1.2], [-6.2, 4.6], [6.5, -2.5], [7.2, 1.2], [6.2, 4.6], [-4.5, -6.2], [4.5, -6.2]]
    : [[-7.2, -3.2], [7.2, -3.2], [-7.8, 2.6], [7.8, 2.6], [-5.6, -6.8], [5.6, -6.8]];
  treeSpots.forEach(([tx, tz], idx) => {
    const plant = (isBamboo || idx % 2 === 0)
      ? buildBambooCluster(5.8 + (idx % 3) * 0.8, 6)
      : buildSongPineTree(mats, 1.05 + (idx % 2) * 0.25);
    plant.position.set(tx, -0.25, tz);
    root.add(plant);
    swayFoliage.push({ mesh: plant, phase: idx * 0.9 });
  });

  // Floating Blooming Water Lilies & Glowing Lotus Lanterns on the Pond
  const floatingLotuses = [];
  if (!isCloud) {
    const lotusCount = isLotus ? 20 : 12;
    for (let i = 0; i < lotusCount; i++) {
      const a = (i / lotusCount) * Math.PI * 2 + 0.3;
      const dist = 6.2 + (i % 4) * 2.1;
      const x = Math.cos(a) * dist;
      const z = Math.sin(a) * dist;
      if (Math.abs(x) < 1.3 && z > 4.0) continue; // keep bridge clear
      const isGlow = isLotus || i % 2 === 0;
      const l = buildWaterLotus(mats, isGlow);
      l.position.set(x, -0.20, z);
      root.add(l);
      floatingLotuses.push({ mesh: l, baseY: -0.20, phase: i * 0.7 });
    }
  }

  // Swimming Koi Fish beneath the water surface
  const koiList = [];
  if (!isCloud) {
    const koiColors = [0xf06428, 0xf6b946, 0xf2ece1, 0xe84d2c, 0xffa63b, 0xf5d682];
    for (let i = 0; i < 6; i++) {
      const koi = buildKoiFish(koiColors[i]);
      root.add(koi);
      koiList.push({
        mesh: koi,
        radius: 5.8 + (i % 3) * 1.8,
        speed: 0.16 + (i % 3) * 0.05,
        angle: (i / 6) * Math.PI * 2,
        y: -0.34,
      });
    }
  }

  // 2 Gliding Song White Cranes soaring gracefully above the mountains
  const cranes = [];
  for (let i = 0; i < 2; i++) {
    const crane = buildSongCrane();
    root.add(crane);
    cranes.push({
      mesh: crane,
      radius: 13.5 + i * 4.5,
      height: 5.6 + i * 1.8,
      speed: 0.12 + i * 0.03,
      angle: i * Math.PI,
    });
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // TEMPLE ARCHITECT 10-ROUND MONUMENTAL 1,000+ SEAT THREE-RING CAMPUS ENGINE
  // Eliminates tiny-room illusion: 1,016 real visible GPU-instanced cushions,
  // tradition-specific monumental main landmark, 60m perimeter cloister,
  // flanking Bell & Drum Towers, Grand Mountain Gate, and 360° Sacred Valley!
  // ═══════════════════════════════════════════════════════════════════════════
  const grandCampus = new THREE.Group();
  const stonePlazaMat = new THREE.MeshStandardMaterial({
    color: isTibet ? 0xb9aa96 : isNalanda ? 0x8e4b36 : isKyoto ? 0xcfc9bc : 0x565e59,
    roughness: 0.9, metalness: 0.05,
  });
  const roofTileMat = new THREE.MeshStandardMaterial({
    color: siteDNA?.roofColor || (isSea ? 0xd9a83e : isTibet ? 0x7b241c : isNalanda ? 0x9c452d : 0x26332f),
    roughness: isSea ? 0.28 : 0.65, metalness: isSea ? 0.78 : 0.15,
  });
  const pillarMat = siteDNA?.pillarColor
    ? new THREE.MeshStandardMaterial({ color: siteDNA.pillarColor, roughness: 0.62 })
    : isTibet
      ? new THREE.MeshStandardMaterial({ color: 0xe6dfd3, roughness: 0.85 })
      : isSea
        ? new THREE.MeshStandardMaterial({ color: 0x7c4a26, roughness: 0.6 })
        : isNalanda
          ? new THREE.MeshStandardMaterial({ color: 0x9e432b, roughness: 0.88 })
          : mats.lacquerRed;

  // Ring 2 & Ring 3 Stepped Stone Courtyard Terraces (radius 25m & 44m)
  const midPlaza = new THREE.Mesh(new THREE.CylinderGeometry(24.5, 25.4, 0.34, 48), stonePlazaMat);
  midPlaza.position.set(0, -0.44, 2.0);
  midPlaza.receiveShadow = true;
  grandCampus.add(midPlaza);

  const outerTerrace = new THREE.Mesh(new THREE.CylinderGeometry(42.0, 43.2, 0.3, 64), new THREE.MeshStandardMaterial({ color: 0x28352f, roughness: 0.92 }));
  outerTerrace.position.set(0, -0.62, 2.0);
  grandCampus.add(outerTerrace);

  // 1,006 GPU-Instanced Meditation Cushions across Ring 2 (240 seats) & Ring 3 (766 seats)
  // Combined with Inner Sanctum (10 seats) = 1,016 REAL visible 3D meditation seats!
  const instPositions = [];
  // Ring 2: 5 concentric courtyard arcs (radius 10.2m to 21.8m)
  for (let row = 0; row < 5; row++) {
    const r = 10.4 + row * 2.75;
    const count = 36 + row * 6; // 36+42+48+54+60 = 240 seats
    for (let i = 0; i < count; i++) {
      const a = -Math.PI * 0.14 + (i / (count - 1)) * (Math.PI * 1.28);
      const x = Math.cos(a) * r;
      const z = Math.sin(a) * r + 1.8;
      if (Math.abs(x) < 1.9 && z > 2.0) continue; // central ceremonial walkway
      instPositions.push({ x, y: -0.22, z });
    }
  }
  // Ring 3: 7 grand cloister & lotus-terrace arcs (radius 26.2m to 40.2m)
  for (let row = 0; row < 7; row++) {
    const r = 26.2 + row * 2.25;
    const count = 92 + row * 6; // ~770 seats
    for (let i = 0; i < count; i++) {
      const a = -Math.PI * 0.22 + (i / (count - 1)) * (Math.PI * 1.44);
      const x = Math.cos(a) * r;
      const z = Math.sin(a) * r + 2.0;
      if (Math.abs(x) < 2.6 && z > 2.0) continue; // grand mountain-gate avenue
      instPositions.push({ x, y: -0.42, z });
    }
  }

  const cushionGeo = new THREE.CylinderGeometry(0.46, 0.52, 0.14, 14);
  const cushionMat = new THREE.MeshStandardMaterial({ color: 0x264b3b, roughness: 0.82, metalness: 0.05 });
  const rimGeo = new THREE.TorusGeometry(0.49, 0.032, 6, 16);
  const rimMat = new THREE.MeshStandardMaterial({ color: 0xd9b979, roughness: 0.45, metalness: 0.55 });
  const cushionInst = new THREE.InstancedMesh(cushionGeo, cushionMat, instPositions.length);
  const rimInst = new THREE.InstancedMesh(rimGeo, rimMat, instPositions.length);
  const dummy = new THREE.Object3D();
  instPositions.forEach((p, idx) => {
    dummy.position.set(p.x, p.y, p.z);
    dummy.rotation.set(0, 0, 0);
    dummy.updateMatrix();
    cushionInst.setMatrixAt(idx, dummy.matrix);
    dummy.position.set(p.x, p.y + 0.05, p.z);
    dummy.rotation.set(Math.PI / 2, 0, 0);
    dummy.updateMatrix();
    rimInst.setMatrixAt(idx, dummy.matrix);
  });
  cushionInst.instanceMatrix.needsUpdate = true;
  rimInst.instanceMatrix.needsUpdate = true;
  grandCampus.add(cushionInst, rimInst);

  // Monumental Bronze Incense Cauldron (大雄宝殿青铜大香炉) on Central Axis
  const cauldron = new THREE.Group();
  const cBase = new THREE.Mesh(new THREE.CylinderGeometry(1.15, 1.45, 0.7, 16), stonePlazaMat);
  cBase.position.y = 0.05;
  const cBody = new THREE.Mesh(new THREE.CylinderGeometry(0.92, 0.72, 1.35, 20), mats.antiqueGold);
  cBody.position.y = 1.05;
  const cRim = new THREE.Mesh(new THREE.TorusGeometry(0.94, 0.11, 10, 24), mats.antiqueGold);
  cRim.rotation.x = Math.PI / 2;
  cRim.position.y = 1.72;
  const cGlow = new THREE.Mesh(new THREE.CircleGeometry(0.84, 20), new THREE.MeshBasicMaterial({ color: 0xffc864, transparent: true, opacity: 0.75 }));
  cGlow.rotation.x = -Math.PI / 2;
  cGlow.position.y = 1.73;
  cauldron.add(cBase, cBody, cRim, cGlow);
  cauldron.position.set(0, -0.25, 8.6);
  grandCampus.add(cauldron);

  // Tradition-Specific Monumental Mega-Landmark rising behind Inner Hall (z = -17)
  const landmarkGroup = new THREE.Group();
  landmarkGroup.position.set(0, -0.35, -17.5);
  if (isMinimal) {
    // Contemporary Minimalist Water-Moon Concrete Hall (清水混凝土水镜倒影 + 镂空经文光影长廊)
    const concreteMat = new THREE.MeshStandardMaterial({ color: 0xbcbab3, roughness: 0.88, metalness: 0.04 });
    const teakMat = new THREE.MeshStandardMaterial({ color: 0x7c5c3e, roughness: 0.72, metalness: 0.05 });
    const glassMat = new THREE.MeshStandardMaterial({ color: 0xcfe8ee, roughness: 0.12, metalness: 0.25, transparent: true, opacity: 0.42 });
    const sunGlowMat = new THREE.MeshBasicMaterial({ color: 0xffe6b3, transparent: true, opacity: 0.78 });
    // Mirror reflection pool
    const pool = new THREE.Mesh(new THREE.PlaneGeometry(42, 22), waterMat);
    pool.rotation.x = -Math.PI / 2;
    pool.position.set(0, 0.08, 6.5);
    landmarkGroup.add(pool);
    // Transparent lower glass volume + cantilevered upper concrete/teak box ("悬浮于水池之上")
    const lowerGlass = new THREE.Mesh(new THREE.BoxGeometry(22, 3.6, 10), glassMat);
    lowerGlass.position.y = 1.9;
    const upperBox = new THREE.Mesh(new THREE.BoxGeometry(26, 4.4, 11.4), concreteMat);
    upperBox.position.y = 6.0;
    const teakInset = new THREE.Mesh(new THREE.BoxGeometry(23.2, 3.6, 11.55), teakMat);
    teakInset.position.y = 6.0;
    landmarkGroup.add(lowerGlass, upperBox, teakInset);
    // Cutout Sutra Light-Shadow Wall (预制板镂空《金刚经》《心经》光影投影条)
    for (let sx = -10; sx <= 10; sx += 2.0) {
      const ray = new THREE.Mesh(new THREE.PlaneGeometry(0.45, 3.0), sunGlowMat);
      ray.position.set(sx, 6.0, 5.82);
      landmarkGroup.add(ray);
    }
  } else if (isTibet) {
    // Monumental Tibetan Great White Stupa + Tapered Inward-Sloping Battered Walls (内倾厚墙 + 灰红白三色条纹)
    const whiteWall = new THREE.MeshStandardMaterial({ color: 0xebe5d9, roughness: 0.84 });
    const ochreBand = new THREE.MeshStandardMaterial({ color: 0x8b261d, roughness: 0.76 });
    const greyBand = new THREE.MeshStandardMaterial({ color: 0x5c626a, roughness: 0.86 });
    const base1 = new THREE.Mesh(new THREE.CylinderGeometry(9.6, 11.2, 5.2, 4), whiteWall);
    base1.rotation.y = Math.PI / 4;
    base1.scale.set(1.3, 1, 0.82);
    base1.position.y = 2.6;
    const band1 = new THREE.Mesh(new THREE.BoxGeometry(15.4, 0.9, 10.2), ochreBand);
    band1.position.y = 5.35;
    // Sakya/Tibetan vertical tri-color stripe accents (灰/红/白)
    [-4.8, -3.2, -1.6, 1.6, 3.2, 4.8].forEach((bx, bi) => {
      const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.9, 4.6, 0.25), bi % 3 === 0 ? greyBand : bi % 3 === 1 ? ochreBand : whiteWall);
      stripe.position.set(bx, 2.5, 5.2);
      landmarkGroup.add(stripe);
    });
    const dome = new THREE.Mesh(new THREE.SphereGeometry(4.2, 24, 18), whiteWall);
    dome.scale.set(1, 1.12, 1);
    dome.position.y = 9.0;
    const spire = new THREE.Mesh(new THREE.ConeGeometry(1.5, 6.2, 16), mats.antiqueGold);
    spire.position.y = 15.4;
    landmarkGroup.add(base1, band1, dome, spire);
  } else if (isSea) {
    // Towering Golden Theravada Chedi + 8 Leaf-Shaped Bai Sema Boundary Stones (八块叶形界石结界)
    const goldMat = new THREE.MeshStandardMaterial({ color: 0xe6b84c, roughness: 0.22, metalness: 0.85 });
    const semaMat = new THREE.MeshStandardMaterial({ color: 0xd8d1be, roughness: 0.75 });
    const plinth = new THREE.Mesh(new THREE.CylinderGeometry(6.8, 8.2, 3.2, 8), goldMat);
    plinth.position.y = 1.6;
    const bell = new THREE.Mesh(new THREE.ConeGeometry(5.2, 11.5, 24), goldMat);
    bell.position.y = 8.8;
    const finial = new THREE.Mesh(new THREE.ConeGeometry(0.9, 6.5, 12), goldMat);
    finial.position.y = 17.2;
    landmarkGroup.add(plinth, bell, finial);
    // 8 Authentic Bai Sema (界石) encircling the sacred Ubosot Sima boundary
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      const sema = new THREE.Group();
      const ped = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.7, 0.9), semaMat);
      ped.position.y = 0.35;
      const leaf = new THREE.Mesh(new THREE.ConeGeometry(0.48, 1.8, 4), semaMat);
      leaf.scale.set(1.0, 1.0, 0.35);
      leaf.position.y = 1.5;
      const trim = new THREE.Mesh(new THREE.ConeGeometry(0.24, 0.55, 4), goldMat);
      trim.position.y = 2.45;
      sema.add(ped, leaf, trim);
      sema.position.set(Math.cos(a) * 14.5, -0.3, Math.sin(a) * 14.5);
      sema.lookAt(0, 0.8, 0);
      grandCampus.add(sema);
    }
  } else if (isKyoto || isKoya) {
    // Five-Story Wooden Pagoda (五重塔) + Wide Engawa Veranda Grey-Space
    for (let tier = 0; tier < 5; tier++) {
      const w = 7.4 - tier * 1.05;
      const y = 1.8 + tier * 3.1;
      const core = new THREE.Mesh(new THREE.BoxGeometry(w * 0.62, 2.4, w * 0.62), pillarMat);
      core.position.y = y;
      const eave = new THREE.Mesh(new THREE.ConeGeometry(w * 0.86, 1.45, 4), roofTileMat);
      eave.rotation.y = Math.PI / 4;
      eave.position.y = y + 1.45;
      landmarkGroup.add(core, eave);
    }
    const sorin = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.28, 4.2, 10), mats.antiqueGold);
    sorin.position.y = 19.2;
    landmarkGroup.add(sorin);
  } else if (isNalanda) {
    // Ancient Indian Hemispherical Stupa Dome + Stepped Red-Brick Plinth
    const brickMat = new THREE.MeshStandardMaterial({ color: 0xa44930, roughness: 0.9 });
    for (let t = 0; t < 3; t++) {
      const sz = 14 - t * 2.4;
      const step = new THREE.Mesh(new THREE.BoxGeometry(sz, 2.2, sz), brickMat);
      step.position.y = 1.1 + t * 2.1;
      landmarkGroup.add(step);
    }
    const stupaTop = new THREE.Mesh(new THREE.SphereGeometry(4.4, 24, 16, 0, Math.PI * 2, 0, Math.PI / 2), brickMat);
    stupaTop.position.y = 6.4;
    const harmika = new THREE.Mesh(new THREE.BoxGeometry(2.2, 1.2, 2.2), mats.antiqueGold);
    harmika.position.y = 11.2;
    landmarkGroup.add(stupaTop, harmika);
  } else {
    // Grand Three-Tiered Song Dynasty Timber Main Hall (重檐歇山大雄宝殿 · 减柱造)
    const platform = new THREE.Mesh(new THREE.BoxGeometry(24, 1.8, 12), stonePlazaMat);
    platform.position.y = 0.9;
    const hallBody = new THREE.Mesh(new THREE.BoxGeometry(20, 6.2, 9.2), new THREE.MeshStandardMaterial({ color: 0x3b2820, roughness: 0.78 }));
    hallBody.position.y = 4.9;
    for (let px = -9; px <= 9; px += 3) {
      const col = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.36, 6.4, 12), pillarMat);
      col.position.set(px, 5.0, 4.8);
      landmarkGroup.add(col);
    }
    const roof1 = new THREE.Mesh(new THREE.ConeGeometry(16.2, 3.8, 4), roofTileMat);
    roof1.scale.set(1.25, 1, 0.72);
    roof1.rotation.y = Math.PI / 4;
    roof1.position.y = 9.6;
    const roof2 = new THREE.Mesh(new THREE.ConeGeometry(11.4, 3.4, 4), roofTileMat);
    roof2.scale.set(1.25, 1, 0.72);
    roof2.rotation.y = Math.PI / 4;
    roof2.position.y = 12.6;
    const ridgeGold = new THREE.Mesh(new THREE.BoxGeometry(8.5, 0.45, 0.45), mats.antiqueGold);
    ridgeGold.position.y = 14.3;
    landmarkGroup.add(platform, hallBody, roof1, roof2, ridgeGold);
  }
  grandCampus.add(landmarkGroup);

  // Culturally Authentic Flanking & Entrance Structures ("该有什么就该有，没有的就不要有")
  if (isMinimal) {
    // Low Minimalist Concrete Entrance Threshold (去装饰化迂回入场光影门廊)
    const cMat = new THREE.MeshStandardMaterial({ color: 0xbcbab3, roughness: 0.9 });
    const wallL = new THREE.Mesh(new THREE.BoxGeometry(9.0, 3.4, 0.5), cMat);
    wallL.position.set(-7.5, 1.4, 31.0);
    const wallR = new THREE.Mesh(new THREE.BoxGeometry(9.0, 3.4, 0.5), cMat);
    wallR.position.set(7.5, 1.4, 31.0);
    grandCampus.add(wallL, wallR);
  } else if (isSea) {
    // Flanking Forest Kuti Monastic Huts (12x7 kheup 传统南传林间僧舍)
    const teakMat = new THREE.MeshStandardMaterial({ color: 0x6b4c33, roughness: 0.85 });
    const thatchMat = new THREE.MeshStandardMaterial({ color: 0x8b6e3f, roughness: 0.92 });
    [[-24, 14], [24, 14]].forEach(([kx, kz]) => {
      const kuti = new THREE.Group();
      const body = new THREE.Mesh(new THREE.BoxGeometry(4.0, 2.4, 2.35), teakMat);
      body.position.y = 1.6;
      const roof = new THREE.Mesh(new THREE.ConeGeometry(3.4, 1.8, 4), thatchMat);
      roof.rotation.y = Math.PI / 4;
      roof.position.y = 3.6;
      kuti.add(body, roof);
      kuti.position.set(kx, -0.4, kz);
      grandCampus.add(kuti);
    });
  } else if (isTibet) {
    // Flanking Kora Prayer-Wheel Pavilions (转经筒亭) — NO Chinese Bell/Drum Towers
    const whiteW = new THREE.MeshStandardMaterial({ color: 0xe8e2d5, roughness: 0.85 });
    [[-24, 14], [24, 14]].forEach(([kx, kz]) => {
      const pav = new THREE.Group();
      const base = new THREE.Mesh(new THREE.BoxGeometry(5.0, 3.2, 5.0), whiteW);
      base.position.y = 1.6;
      const wheel = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.1, 2.6, 16), mats.antiqueGold);
      wheel.position.y = 4.4;
      pav.add(base, wheel);
      pav.position.set(kx, -0.4, kz);
      grandCampus.add(pav);
    });
  } else if (isNalanda) {
    // Authentic Indian Stone Torana Gateway (桑奇风格印度石牌楼) — NO Chinese Bell/Drum Towers
    const sandStone = new THREE.MeshStandardMaterial({ color: 0xc2986b, roughness: 0.88 });
    const torana = new THREE.Group();
    [-2.4, 2.4].forEach((gx) => {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.65, 6.8, 0.65), sandStone);
      post.position.set(gx, 3.2, 0);
      torana.add(post);
    });
    [4.6, 5.5, 6.4].forEach((gy) => {
      const architrave = new THREE.Mesh(new THREE.BoxGeometry(8.2, 0.45, 0.55), sandStone);
      architrave.position.set(0, gy, 0);
      torana.add(architrave);
    });
    torana.position.set(0, -0.5, 31.5);
    grandCampus.add(torana);
  } else if (isKyoto) {
    // Japanese Stone Lanterns (石灯笼) framing the Karesansui entrance — NO Chinese Bell/Drum Towers
    const stoneM = new THREE.MeshStandardMaterial({ color: 0x7a7d79, roughness: 0.9 });
    [[-8.5, 28], [8.5, 28]].forEach(([lx, lz]) => {
      const toro = new THREE.Group();
      const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.45, 3.4, 8), stoneM);
      shaft.position.y = 1.7;
      const cap = new THREE.Mesh(new THREE.ConeGeometry(1.3, 0.9, 6), stoneM);
      cap.position.y = 3.85;
      toro.add(shaft, cap);
      toro.position.set(lx, -0.4, lz);
      grandCampus.add(toro);
    });
  } else {
    // Authentic Han Chinese Twin Flanking Bell Tower & Drum Tower (钟楼 · 鼓楼) + Mountain Gate (山门)
    [[-26, 16], [26, 16]].forEach(([tx, tz]) => {
      const tower = new THREE.Group();
      const tb = new THREE.Mesh(new THREE.BoxGeometry(5.6, 5.2, 5.6), stonePlazaMat);
      tb.position.y = 2.6;
      const tHall = new THREE.Mesh(new THREE.BoxGeometry(4.4, 3.6, 4.4), pillarMat);
      tHall.position.y = 7.0;
      const tRoof = new THREE.Mesh(new THREE.ConeGeometry(4.8, 2.8, 4), roofTileMat);
      tRoof.rotation.y = Math.PI / 4;
      tRoof.position.y = 10.1;
      tower.add(tb, tHall, tRoof);
      tower.position.set(tx, -0.5, tz);
      grandCampus.add(tower);
    });

    const mGate = new THREE.Group();
    [-5.2, -2.0, 2.0, 5.2].forEach((gx) => {
      const gp = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.34, 7.2, 10), pillarMat);
      gp.position.set(gx, 3.4, 0);
      mGate.add(gp);
    });
    const gBeam = new THREE.Mesh(new THREE.BoxGeometry(12.8, 0.75, 0.9), roofTileMat);
    gBeam.position.set(0, 6.9, 0);
    const gRoof = new THREE.Mesh(new THREE.BoxGeometry(14.0, 0.55, 2.4), mats.antiqueGold);
    gRoof.position.set(0, 7.55, 0);
    mGate.add(gBeam, gRoof);
    mGate.position.set(0, -0.5, 32.5);
    grandCampus.add(mGate);
  }

  // 360° Encircling Sacred Mountain Valley Silhouettes (radius 76m–92m)
  const mtnMat = new THREE.MeshStandardMaterial({
    color: isTibet ? 0x4b5663 : isCloud ? 0x2b433c : 0x1c2f27,
    roughness: 0.95, metalness: 0.02,
  });
  for (let i = 0; i < 18; i++) {
    const a = (i / 18) * Math.PI * 2;
    const dist = 76 + (i % 3) * 8;
    const h = 24 + (i % 4) * 11;
    const peak = new THREE.Mesh(new THREE.ConeGeometry(22 + (i % 3) * 6, h, 7), mtnMat);
    peak.position.set(Math.cos(a) * dist, h * 0.42 - 3.5, Math.sin(a) * dist);
    grandCampus.add(peak);
  }

  root.add(grandCampus);

  return {
    root,
    seatMeshes,
    lotusGroup,
    hasDeityStatue,
    bellPivot,
    smokeRibbon,
    censerPos: new THREE.Vector3(0, 1.18, -2.28),
    godRays,
    lanternLights,
    swayFoliage,
    floatingLotuses,
    koiList,
    cranes,
    totalSeats: 10 + instPositions.length,
  };
}
