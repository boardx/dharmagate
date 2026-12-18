import * as THREE from 'three';

/**
 * Procedural PBR Material & Texture Lab (Song-Dynasty Architectural Materials)
 * Generates rich, zero-dependency CanvasTexture Albedo + Bump/Roughness maps so
 * every wood beam, tatami mat, stone tile, shoji screen, and bronze vessel has real tactile depth.
 */
export function createSongPBRMaterials() {
  const makeCanvas = (w, h, draw) => {
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    const ctx = c.getContext('2d');
    draw(ctx, w, h);
    const tex = new THREE.CanvasTexture(c);
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
    return tex;
  };

  // 1. Aged Cedar Wood Planks (warm Song timber with grain & plank seams)
  const cedarTex = makeCanvas(512, 512, (ctx, w, h) => {
    ctx.fillStyle = '#5a3a26';
    ctx.fillRect(0, 0, w, h);
    const planks = 6;
    const ph = h / planks;
    for (let p = 0; p < planks; p++) {
      const y0 = p * ph;
      const shade = (p % 2 === 0 ? 1 : -1) * 8 + (p * 3 % 7);
      ctx.fillStyle = `rgb(${88 + shade}, ${56 + Math.floor(shade * 0.6)}, ${36 + Math.floor(shade * 0.4)})`;
      ctx.fillRect(0, y0, w, ph - 2);
      // Wood grain fibers
      for (let i = 0; i < 42; i++) {
        const gy = y0 + (i / 42) * ph;
        ctx.strokeStyle = i % 3 === 0 ? 'rgba(32,18,10,0.26)' : 'rgba(148,104,68,0.14)';
        ctx.lineWidth = 1 + (i % 2);
        ctx.beginPath();
        ctx.moveTo(0, gy);
        for (let x = 0; x <= w; x += 32) {
          ctx.lineTo(x, gy + Math.sin(x * 0.018 + p * 1.9 + i * 0.4) * 2.2);
        }
        ctx.stroke();
      }
      // Subtle knot
      const kx = ((p * 173 + 90) % (w - 80)) + 40;
      const ky = y0 + ph * 0.5;
      const kg = ctx.createRadialGradient(kx, ky, 2, kx, ky, 16);
      kg.addColorStop(0, 'rgba(34,18,10,0.55)');
      kg.addColorStop(1, 'rgba(34,18,10,0)');
      ctx.fillStyle = kg;
      ctx.beginPath(); ctx.ellipse(kx, ky, 18, 7, 0, 0, Math.PI * 2); ctx.fill();
      // Plank seam
      ctx.fillStyle = 'rgba(18,10,6,0.72)';
      ctx.fillRect(0, y0 + ph - 2, w, 2);
    }
  });
  cedarTex.repeat.set(3, 3);

  // 2. Woven Song Tatami / Rush Mat with rich aged straw tone & dark emerald brocade border
  const tatamiTex = makeCanvas(512, 512, (ctx, w, h) => {
    ctx.fillStyle = '#978a68';
    ctx.fillRect(0, 0, w, h);
    for (let y = 0; y < h; y += 3) {
      ctx.fillStyle = y % 6 === 0 ? 'rgba(64,56,38,0.28)' : 'rgba(215,204,174,0.16)';
      ctx.fillRect(0, y, w, 1.5);
    }
    for (let x = 0; x < w; x += 16) {
      ctx.fillStyle = 'rgba(55,48,32,0.12)';
      ctx.fillRect(x, 0, 1, h);
    }
    // Rich dark Song silk brocade edge trim
    ctx.fillStyle = '#1b2b24';
    ctx.fillRect(0, 0, w, 16);
    ctx.fillRect(0, h - 16, w, 16);
    ctx.strokeStyle = 'rgba(202,164,92,0.65)';
    ctx.lineWidth = 2;
    ctx.strokeRect(5, 5, w - 10, h - 10);
  });
  tatamiTex.repeat.set(2, 2);

  // 3. Carved Courtyard Bluestone Flagstones with soft moss joints
  const stoneTex = makeCanvas(512, 512, (ctx, w, h) => {
    ctx.fillStyle = '#2f3a36';
    ctx.fillRect(0, 0, w, h);
    const cols = 4, rows = 4;
    const cw = w / cols, ch = h / rows;
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const off = (r % 2) * (cw * 0.5);
        const x = (c * cw + off) % w;
        const y = r * ch;
        const v = 54 + ((r * 7 + c * 13) % 18);
        ctx.fillStyle = `rgb(${v + 4}, ${v + 12}, ${v + 10})`;
        ctx.fillRect(x + 3, y + 3, cw - 6, ch - 6);
        // Subtle stone speckle
        for (let s = 0; s < 24; s++) {
          ctx.fillStyle = s % 2 ? 'rgba(255,255,255,0.04)' : 'rgba(0,0,0,0.08)';
          ctx.fillRect(x + 6 + ((s * 37) % (cw - 14)), y + 6 + ((s * 29) % (ch - 14)), 4, 3);
        }
        // Celadon moss along cracks
        ctx.strokeStyle = 'rgba(66,102,74,0.45)';
        ctx.lineWidth = 2;
        ctx.strokeRect(x + 2, y + 2, cw - 4, ch - 4);
      }
    }
  });
  stoneTex.repeat.set(4, 4);

  // 4. Warm Backlit Washi Shoji Lattice (Song Kumiko Woodwork)
  const shojiTex = makeCanvas(512, 512, (ctx, w, h) => {
    const grad = ctx.createRadialGradient(w * 0.5, h * 0.45, 30, w * 0.5, h * 0.5, w * 0.72);
    grad.addColorStop(0, '#fff4dc');
    grad.addColorStop(0.65, '#ebd9b5');
    grad.addColorStop(1, '#cbb48a');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);
    // Washi fibers
    for (let i = 0; i < 140; i++) {
      ctx.strokeStyle = 'rgba(255,255,255,0.22)';
      ctx.lineWidth = 1;
      const fx = (i * 73) % w, fy = (i * 41) % h;
      ctx.beginPath(); ctx.moveTo(fx, fy); ctx.lineTo(fx + 14, fy + (i % 7) - 3); ctx.stroke();
    }
    // Fine Song cedar lattice muntins
    ctx.fillStyle = '#3d281a';
    const cols = 4, rows = 6;
    for (let c = 0; c <= cols; c++) ctx.fillRect(c * (w / cols) - 3, 0, 6, h);
    for (let r = 0; r <= rows; r++) ctx.fillRect(0, r * (h / rows) - 3, w, 6);
    // Outer thicker frame
    ctx.lineWidth = 16; ctx.strokeStyle = '#2d1c12'; ctx.strokeRect(0, 0, w, h);
  });

  // 5. Song-Dynasty Ink-Wash Calligraphy Hanging Scroll
  const makeScrollTex = (glyph = '禪', subtitle = '应无所住 · 而生其心') => {
    const paintScroll = (ctx, w, h) => {
      // Silk brocade border
      ctx.fillStyle = '#36443c';
      ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = '#c9a66b';
      ctx.lineWidth = 4;
      ctx.strokeRect(18, 18, w - 36, h - 36);
      // Warm Xuan rice-paper inner canvas
      const pg = ctx.createLinearGradient(0, 44, 0, h - 44);
      pg.addColorStop(0, '#f3ebd8');
      pg.addColorStop(1, '#e6dac0');
      ctx.fillStyle = pg;
      ctx.fillRect(42, 46, w - 84, h - 92);
      // Soft Song ink-wash misty mountains at bottom of scroll
      ctx.fillStyle = 'rgba(48, 70, 62, 0.14)';
      ctx.beginPath();
      ctx.moveTo(42, h - 120);
      ctx.quadraticCurveTo(150, h - 250, 260, h - 175);
      ctx.quadraticCurveTo(370, h - 270, w - 42, h - 140);
      ctx.lineTo(w - 42, h - 46);
      ctx.lineTo(42, h - 46);
      ctx.closePath();
      ctx.fill();
      // Delicate ink-wash bamboo sprig in upper-right corner
      ctx.save();
      ctx.strokeStyle = 'rgba(42, 62, 54, 0.24)';
      ctx.fillStyle = 'rgba(42, 62, 54, 0.22)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(w - 46, 170);
      ctx.quadraticCurveTo(w - 115, 130, w - 150, 82);
      ctx.stroke();
      [[-108, 128, -0.45], [-132, 108, -0.95], [-88, 146, 0.15], [-146, 86, -0.2]].forEach(([dx, y, rot]) => {
        ctx.save();
        ctx.translate(w + dx, y);
        ctx.rotate(rot);
        ctx.beginPath();
        ctx.ellipse(0, 0, 24, 5.5, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      });
      ctx.restore();
      // Subtle sun / moon halo behind calligraphy
      const sg = ctx.createRadialGradient(w * 0.52, 275, 12, w * 0.52, 275, 135);
      sg.addColorStop(0, 'rgba(216, 172, 90, 0.22)');
      sg.addColorStop(1, 'rgba(216, 172, 90, 0)');
      ctx.fillStyle = sg;
      ctx.beginPath(); ctx.arc(w * 0.52, 275, 135, 0, Math.PI * 2); ctx.fill();

      // Authentic Chinese Brush Calligraphy Glyph (行楷/狂草毛笔水墨质感)
      ctx.save();
      ctx.translate(w * 0.53, 305);
      ctx.rotate(-0.045);
      const calliFont = '400 292px "DGBrush", "Xingkai TC", "Xingkai SC", "STXingkai", "Kaiti TC", "STKaiti", cursive, serif';
      ctx.font = calliFont;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      // 1) Wet-ink outer bleed (水墨晕染)
      ctx.shadowColor = 'rgba(18, 24, 20, 0.34)';
      ctx.shadowBlur = 9;
      ctx.fillStyle = 'rgba(20, 26, 22, 0.88)';
      ctx.fillText(glyph, 0, 0);
      // 2) Rich concentrated pine-soot ink core (松烟浓墨)
      ctx.shadowBlur = 2;
      const inkGrad = ctx.createLinearGradient(-90, -120, 90, 120);
      inkGrad.addColorStop(0, '#111613');
      inkGrad.addColorStop(0.55, '#1e2621');
      inkGrad.addColorStop(1, '#2b332d');
      ctx.fillStyle = inkGrad;
      ctx.fillText(glyph, 1.5, -1);
      // 3) Subtle dry-brush flying-white grain (飞白纸纹)
      ctx.globalCompositeOperation = 'source-atop';
      ctx.strokeStyle = 'rgba(241, 232, 212, 0.22)';
      ctx.lineWidth = 1.6;
      for (let k = 0; k < 14; k++) {
        const yOff = -110 + k * 17 + (k % 3) * 3;
        ctx.beginPath();
        ctx.moveTo(-110, yOff);
        ctx.quadraticCurveTo(0, yOff - 8, 110, yOff + 5);
        ctx.stroke();
      }
      ctx.restore();

      // Authentic Vertical Song Calligraphy Colophon (竖排落款) on left side
      const colophon = (subtitle || '應無所住而生其心').replace(/\s+/g, '');
      ctx.save();
      ctx.fillStyle = '#3a463f';
      ctx.font = '400 26px "DGBrush", "Xingkai TC", "Xingkai SC", "STXingkai", "Kaiti TC", "STKaiti", cursive, serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      const chars = [...colophon].slice(0, 12);
      chars.forEach((ch, idx) => {
        ctx.fillText(ch, 96, 172 + idx * 29);
      });
      ctx.restore();

      // Hand-carved Crimson Song Artist Seal (朱文篆印) below vertical colophon
      const sealX = 78;
      const sealY = Math.min(542, 178 + chars.length * 29 + 12);
      ctx.save();
      ctx.fillStyle = '#a33624';
      ctx.beginPath();
      ctx.roundRect(sealX, sealY, 36, 36, 4);
      ctx.fill();
      ctx.strokeStyle = '#f5ecd8';
      ctx.lineWidth = 1.6;
      ctx.strokeRect(sealX + 3.5, sealY + 3.5, 29, 29);
      ctx.fillStyle = '#f8f0df';
      ctx.font = '400 22px "DGBrush", "Kaiti TC", "STKaiti", "Songti SC", serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('禪', sealX + 18, sealY + 19);
      ctx.restore();
    };
    const canvas = document.createElement('canvas');
    canvas.width = 512; canvas.height = 768;
    const ctx = canvas.getContext('2d');
    paintScroll(ctx, 512, 768);
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
    tex.wrapS = tex.wrapT = THREE.ClampToEdgeWrapping;
    if (typeof document !== 'undefined' && document.fonts && document.fonts.load) {
      document.fonts.load('400 292px "DGBrush"').then(() => {
        ctx.clearRect(0, 0, 512, 768);
        paintScroll(ctx, 512, 768);
        tex.needsUpdate = true;
      }).catch(() => {});
    }
    return tex;
  };

  // 6. Soft Circular Bokeh Particle Texture (fixes harsh white square particles!)
  const glowSpriteTex = makeCanvas(128, 128, (ctx, w, h) => {
    const g = ctx.createRadialGradient(w / 2, h / 2, 2, w / 2, h / 2, w / 2);
    g.addColorStop(0, 'rgba(255, 250, 232, 1)');
    g.addColorStop(0.28, 'rgba(255, 226, 152, 0.82)');
    g.addColorStop(0.65, 'rgba(235, 188, 92, 0.22)');
    g.addColorStop(1, 'rgba(235, 188, 92, 0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
  });
  glowSpriteTex.wrapS = glowSpriteTex.wrapT = THREE.ClampToEdgeWrapping;

  // 7. Delicate Lotus / Blossom Petal Texture
  const petalSpriteTex = makeCanvas(128, 128, (ctx, w, h) => {
    ctx.save();
    ctx.translate(w / 2, h / 2);
    const g = ctx.createRadialGradient(0, -10, 4, 0, 0, 48);
    g.addColorStop(0, 'rgba(255, 240, 242, 0.95)');
    g.addColorStop(0.65, 'rgba(244, 186, 198, 0.78)');
    g.addColorStop(1, 'rgba(218, 140, 158, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(0, -44);
    ctx.bezierCurveTo(32, -22, 34, 24, 0, 44);
    ctx.bezierCurveTo(-34, 24, -32, -22, 0, -44);
    ctx.fill();
    ctx.restore();
  });
  petalSpriteTex.wrapS = petalSpriteTex.wrapT = THREE.ClampToEdgeWrapping;

  return {
    cedar: new THREE.MeshStandardMaterial({ map: cedarTex, roughness: 0.56, metalness: 0.06 }),
    darkTimber: new THREE.MeshStandardMaterial({ map: cedarTex, color: 0x5c3c28, roughness: 0.52, metalness: 0.08 }),
    lacquerRed: new THREE.MeshStandardMaterial({ color: 0x6f261c, roughness: 0.28, metalness: 0.14 }),
    tatami: new THREE.MeshStandardMaterial({ map: tatamiTex, roughness: 0.84, metalness: 0.02 }),
    stone: new THREE.MeshStandardMaterial({ map: stoneTex, roughness: 0.78, metalness: 0.05 }),
    terracotta: new THREE.MeshStandardMaterial({ map: stoneTex, color: 0xa4583c, roughness: 0.74, metalness: 0.04 }),
    shoji: new THREE.MeshStandardMaterial({
      map: shojiTex,
      emissive: new THREE.Color(0xd9b982),
      emissiveMap: shojiTex,
      emissiveIntensity: 0.06,
      roughness: 0.92,
      metalness: 0.0,
    }),
    bronze: new THREE.MeshStandardMaterial({ color: 0x8d6f42, roughness: 0.28, metalness: 0.86 }),
    antiqueGold: new THREE.MeshStandardMaterial({
      color: 0xe6be6e,
      emissive: new THREE.Color(0x523610),
      emissiveIntensity: 0.35,
      roughness: 0.22,
      metalness: 0.9,
    }),
    celadon: new THREE.MeshStandardMaterial({ color: 0x7da393, roughness: 0.22, metalness: 0.12 }),
    lanternGlow: new THREE.MeshStandardMaterial({
      color: 0xffefc8,
      emissive: new THREE.Color(0xffb44c),
      emissiveIntensity: 2.4,
      roughness: 0.35,
    }),
    lotusPetal: new THREE.MeshStandardMaterial({
      color: 0xffd78c,
      emissive: new THREE.Color(0xdf9b36),
      emissiveIntensity: 0.65,
      roughness: 0.32,
      metalness: 0.18,
      side: THREE.DoubleSide,
    }),
    makeScrollMaterial(glyph, subtitle) {
      return new THREE.MeshStandardMaterial({
        map: makeScrollTex(glyph, subtitle),
        roughness: 0.86,
        metalness: 0.02,
      });
    },
    glowSpriteTex,
    petalSpriteTex,
  };
}
