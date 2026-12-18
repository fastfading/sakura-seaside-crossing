import * as THREE from 'three';
import { canvasTex, makeCanvas, mulberry32, rr, roundRect, irregularPoly, noiseSpeckle, TAU, clamp } from './utils.js';

export const FONT_JP = '"Hiragino Maru Gothic ProN","Hiragino Sans","Hiragino Kaku Gothic ProN","Yu Gothic","YuGothic","Noto Sans CJK JP","Noto Sans JP",sans-serif';
export const FONT_SERIF = '"Hiragino Mincho ProN","Yu Mincho","YuMincho","Noto Serif CJK JP","Noto Serif JP",serif';
export const FONT_DISPLAY = '"Arial Black","Impact","Helvetica Neue",sans-serif';

function tex(w, h, draw, opts) { return canvasTex(w, h, draw, opts); }

// ------------------------------------------------------------------------------
// Ground / architecture textures
// ------------------------------------------------------------------------------
export function brickTextures() {
  const cols = 6, rows = 12, W = 512, H = 512;
  const rng = mulberry32(4411);
  const palette = ['#b9a7a3', '#ab9b9b', '#c4b2a8', '#a58f94', '#cbb8ab', '#9f949f', '#bfa59e', '#b3a59a', '#c9b3aa'];
  const layout = [];
  for (let r = 0; r < rows; r++) {
    const bw = W / cols, bh = H / rows;
    const off = (r % 2) * bw * 0.5;
    for (let c = -1; c <= cols; c++) {
      const x = c * bw + off + rr(-2, 2, rng), y = r * bh + rr(-1.4, 1.4, rng);
      const col = palette[Math.floor(rng() * palette.length)];
      const shade = rr(0.86, 1.06, rng);
      layout.push({ x, y, w: bw - 5, h: bh - 5, col, shade, moss: rng() < 0.14, seed: Math.floor(rng() * 1e6) });
    }
  }
  const bump = makeCanvas(W, H, (ctx) => {
    ctx.fillStyle = '#3a3a3a'; ctx.fillRect(0, 0, W, H);
    for (const b of layout) {
      ctx.fillStyle = '#c9c9c9';
      roundRect(ctx, b.x + 2, b.y + 2, b.w - 4, b.h - 4, 5); ctx.fill();
      ctx.fillStyle = '#e6e6e6';
      roundRect(ctx, b.x + 6, b.y + 6, b.w - 12, b.h - 13, 5); ctx.fill();
    }
  });
  const map = makeCanvas(W, H, (ctx) => {
    ctx.fillStyle = '#56454f'; ctx.fillRect(0, 0, W, H);
    for (const b of layout) {
      ctx.save();
      const g = ctx.createLinearGradient(b.x, b.y, b.x + b.w, b.y + b.h);
      g.addColorStop(0, b.col); g.addColorStop(1, '#8e7d85');
      ctx.fillStyle = b.col;
      roundRect(ctx, b.x + 2, b.y + 2, b.w - 4, b.h - 4, 5); ctx.fill();
      ctx.globalAlpha = 0.25; ctx.fillStyle = b.shade > 1 ? '#fff0df' : '#4a3642';
      roundRect(ctx, b.x + 3, b.y + 3, b.w - 6, (b.h - 6) * 0.45, 5); ctx.fill();
      ctx.globalAlpha = 1;
      // top-left edge highlight, bottom-right shade
      ctx.strokeStyle = 'rgba(255,238,220,.38)'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(b.x + 7, b.y + b.h - 8); ctx.lineTo(b.x + 7, b.y + 7); ctx.lineTo(b.x + b.w - 8, b.y + 7); ctx.stroke();
      ctx.strokeStyle = 'rgba(44,28,44,.36)';
      ctx.beginPath(); ctx.moveTo(b.x + b.w - 6, b.y + 8); ctx.lineTo(b.x + b.w - 6, b.y + b.h - 6); ctx.lineTo(b.x + 8, b.y + b.h - 6); ctx.stroke();
      if (b.moss) {
        ctx.fillStyle = 'rgba(110,140,104,.55)';
        const r2 = mulberry32(b.seed);
        for (let i = 0; i < 10; i++) { ctx.beginPath(); ctx.arc(b.x + rr(8, b.w - 8, r2), b.y + rr(8, b.h - 8, r2), rr(2, 6, r2), 0, TAU); ctx.fill(); }
      }
      // tiny chips
      const r2 = mulberry32(b.seed + 1);
      ctx.globalAlpha = 0.35;
      for (let i = 0; i < 5; i++) { ctx.fillStyle = r2() > 0.5 ? '#fff3e3' : '#5b4650'; ctx.fillRect(b.x + rr(6, b.w - 8, r2), b.y + rr(6, b.h - 8, r2), rr(2, 7, r2), rr(1, 3, r2)); }
      ctx.restore();
    }
    // fine grain
    const r3 = mulberry32(7);
    noiseSpeckle(ctx, W, H, 2200, r3, ['rgba(255,235,215,.25)', 'rgba(50,35,45,.28)'], [1, 2]);
  });
  const mapTex = new THREE.CanvasTexture(map); mapTex.colorSpace = THREE.SRGBColorSpace; mapTex.wrapS = mapTex.wrapT = THREE.RepeatWrapping; mapTex.anisotropy = 16;
  const bumpTex = new THREE.CanvasTexture(bump); bumpTex.wrapS = bumpTex.wrapT = THREE.RepeatWrapping; bumpTex.anisotropy = 8;
  return { map: mapTex, bump: bumpTex };
}

export function stoneWallTexture(seed = 1) {
  return tex(512, 256, (ctx, W, H) => {
    const rng = mulberry32(seed * 91 + 5);
    ctx.fillStyle = '#55485a'; ctx.fillRect(0, 0, W, H);
    const rows = 5, rh = H / rows;
    const cols = ['#a5a4ad', '#9595a2', '#b4aba9', '#8b8d9c', '#aba0a1', '#9d98ab', '#c0b5ad', '#89909a'];
    for (let r = 0; r < rows; r++) {
      const off = (r % 2) * 0.22 + rr(-0.02, 0.02, rng);
      const n = 6;
      for (let c = -1; c <= n; c++) {
        const cw = W / n;
        const cx = (c + off) * cw + rr(-8, 8, rng), cy = r * rh + rh * 0.5 + rr(-5, 5, rng);
        const rx = cw * rr(0.46, 0.58, rng), ry = rh * rr(0.4, 0.49, rng);
        ctx.save();
        ctx.translate(cx, cy);
        ctx.rotate(rr(-0.09, 0.09, rng));
        const base = cols[Math.floor(rng() * cols.length)];
        ctx.fillStyle = base;
        irregularPoly(ctx, 0, 0, 1, 7, 0.26, rng);
        ctx.save(); ctx.scale(rx, ry); ctx.restore();
        // draw scaled polygon manually
        ctx.beginPath();
        const N = 8;
        for (let i = 0; i < N; i++) {
          const a = (i / N) * TAU;
          const k = 1 + (rng() - 0.5) * 0.24;
          const px = Math.cos(a) * rx * k, py = Math.sin(a) * ry * k;
          if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
        }
        ctx.closePath();
        ctx.fillStyle = base; ctx.fill();
        ctx.strokeStyle = 'rgba(44,32,50,.55)'; ctx.lineWidth = 3; ctx.stroke();
        // highlight upper-left
        ctx.save(); ctx.clip();
        const g = ctx.createLinearGradient(-rx, -ry, rx, ry);
        g.addColorStop(0, 'rgba(255,242,228,.42)'); g.addColorStop(0.5, 'rgba(255,235,230,.06)'); g.addColorStop(1, 'rgba(36,26,44,.38)');
        ctx.fillStyle = g;
        ctx.fillRect(-rx * 1.2, -ry * 1.2, rx * 2.4, ry * 2.4);
        // moss touches
        if (rng() < 0.35) {
          ctx.fillStyle = 'rgba(104,132,104,.45)';
          for (let i = 0; i < 4; i++) { ctx.beginPath(); ctx.arc(rr(-rx, rx, rng), ry * rr(0.3, 0.85, rng), rr(3, 8, rng), 0, TAU); ctx.fill(); }
        }
        ctx.restore();
        ctx.restore();
      }
    }
    const r2 = mulberry32(seed + 3);
    noiseSpeckle(ctx, W, H, 900, r2, ['rgba(255,245,235,.2)', 'rgba(30,20,35,.25)'], [1, 2.5]);
  }, { repeat: [1, 1] });
}

export function concreteTexture(seed = 1, base = '#b7ada9') {
  return tex(512, 512, (ctx, W, H) => {
    const rng = mulberry32(seed * 37 + 11);
    ctx.fillStyle = base; ctx.fillRect(0, 0, W, H);
    // blotches
    for (let i = 0; i < 90; i++) {
      ctx.globalAlpha = rr(0.03, 0.09, rng);
      ctx.fillStyle = rng() > 0.5 ? '#5d5260' : '#fff0dd';
      ctx.beginPath(); ctx.ellipse(rng() * W, rng() * H, rr(20, 110, rng), rr(10, 60, rng), rr(0, 3, rng), 0, TAU); ctx.fill();
    }
    ctx.globalAlpha = 1;
    // form seams
    ctx.strokeStyle = 'rgba(75,60,74,.35)'; ctx.lineWidth = 2;
    for (const x of [W * 0.5]) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, H); ctx.stroke(); }
    for (const y of [H * 0.5]) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke(); }
    // hairline cracks
    ctx.strokeStyle = 'rgba(66,52,66,.35)'; ctx.lineWidth = 1.4;
    for (let i = 0; i < 4; i++) {
      let x = rng() * W, y = rng() * H;
      ctx.beginPath(); ctx.moveTo(x, y);
      for (let k = 0; k < 6; k++) { x += rr(-22, 26, rng); y += rr(10, 34, rng); ctx.lineTo(x, y); }
      ctx.stroke();
    }
    // drip stains
    for (let i = 0; i < 9; i++) {
      const x = rng() * W, len = rr(40, 190, rng);
      const g = ctx.createLinearGradient(0, 0, 0, len);
      g.addColorStop(0, 'rgba(64,52,68,.28)'); g.addColorStop(1, 'rgba(64,52,68,0)');
      ctx.fillStyle = g; ctx.fillRect(x, 0, rr(2, 7, rng), len);
    }
    noiseSpeckle(ctx, W, H, 1800, rng, ['rgba(255,240,225,.22)', 'rgba(50,38,52,.25)'], [1, 2.5]);
  }, { repeat: [1, 1] });
}

export function asphaltTexture() {
  return tex(512, 512, (ctx, W, H) => {
    const rng = mulberry32(811);
    ctx.fillStyle = '#5c566a'; ctx.fillRect(0, 0, W, H);
    for (let i = 0; i < 70; i++) {
      ctx.globalAlpha = rr(0.04, 0.1, rng);
      ctx.fillStyle = rng() > 0.5 ? '#2e2a3d' : '#b3a6b7';
      ctx.beginPath(); ctx.ellipse(rng() * W, rng() * H, rr(20, 100, rng), rr(10, 50, rng), rr(0, 3, rng), 0, TAU); ctx.fill();
    }
    ctx.globalAlpha = 1;
    const r2 = mulberry32(19);
    noiseSpeckle(ctx, W, H, 5200, r2, ['#7b7488', '#4b4658', '#8d8297', '#3d394b', '#a699a9'], [1, 3]);
    // subtle tar cracks
    ctx.strokeStyle = 'rgba(34,28,45,.35)'; ctx.lineWidth = 1.3;
    for (let i = 0; i < 3; i++) {
      let x = rng() * W, y = rng() * H; ctx.beginPath(); ctx.moveTo(x, y);
      for (let k = 0; k < 5; k++) { x += rr(-30, 30, rng); y += rr(8, 28, rng); ctx.lineTo(x, y); }
      ctx.stroke();
    }
  }, { repeat: [1, 1] });
}

export function ballastTexture() {
  return tex(512, 512, (ctx, W, H) => {
    const rng = mulberry32(9001);
    ctx.fillStyle = '#8d7f88'; ctx.fillRect(0, 0, W, H);
    const cols = ['#b8aeb3', '#d6c6c1', '#9a8e9e', '#786f80', '#c5a8a3', '#e0d2c6', '#887b8f', '#a8949a', '#6c6478', '#c9b0b8', '#b0928d'];
    for (let i = 0; i < 1500; i++) {
      const x = rng() * W, y = rng() * H, r = rr(3, 12, rng);
      ctx.save(); ctx.translate(x, y); ctx.rotate(rr(0, TAU, rng));
      ctx.fillStyle = 'rgba(46,34,50,.45)';
      ctx.beginPath(); ctx.ellipse(1.8, 2.4, r * 0.95, r * 0.7, 0, 0, TAU); ctx.fill();
      ctx.fillStyle = cols[Math.floor(rng() * cols.length)];
      ctx.beginPath();
      const n = 5 + Math.floor(rng() * 3);
      for (let k = 0; k < n; k++) {
        const a = (k / n) * TAU, kk = rr(0.7, 1.05, rng);
        const px = Math.cos(a) * r * kk, py = Math.sin(a) * r * 0.72 * kk;
        if (k === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
      }
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = 'rgba(255,238,220,.28)';
      ctx.beginPath(); ctx.ellipse(-r * 0.25, -r * 0.25, r * 0.38, r * 0.22, -0.5, 0, TAU); ctx.fill();
      ctx.restore();
    }
    noiseSpeckle(ctx, W, H, 2000, rng, ['rgba(50,38,52,.3)', 'rgba(255,238,220,.22)'], [1, 3]);
  }, { repeat: [1, 1] });
}

export function grassTexture() {
  return tex(512, 512, (ctx, W, H) => {
    const rng = mulberry32(3402);
    ctx.fillStyle = '#80936b'; ctx.fillRect(0, 0, W, H);
    for (let i = 0; i < 46; i++) {
      ctx.globalAlpha = rr(0.08, 0.2, rng);
      ctx.fillStyle = ['#9f9c70', '#6d8967', '#ae9a77', '#5f8063', '#b5a072'][Math.floor(rng() * 5)];
      ctx.beginPath(); ctx.ellipse(rng() * W, rng() * H, rr(30, 100, rng), rr(22, 70, rng), rr(0, 3, rng), 0, TAU); ctx.fill();
    }
    ctx.globalAlpha = 1;
    const bladeCols = ['#a4b37d', '#6b8f66', '#577b60', '#bcc58a', '#99a873', '#4f735b', '#c2b382'];
    for (let i = 0; i < 2200; i++) {
      const x = rng() * W, y = rng() * H, len = rr(4, 12, rng), ang = rr(-0.6, 0.6, rng);
      ctx.strokeStyle = bladeCols[Math.floor(rng() * bladeCols.length)];
      ctx.globalAlpha = rr(0.35, 0.85, rng); ctx.lineWidth = rr(1, 2.6, rng); ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(x, y); ctx.quadraticCurveTo(x + Math.sin(ang) * len * 0.5, y - len * 0.7, x + Math.sin(ang) * len, y - len); ctx.stroke();
    }
    ctx.globalAlpha = 1;
    // tiny clover dots
    for (let i = 0; i < 140; i++) {
      ctx.fillStyle = ['#e9dcae', '#f4d6d8', '#fff0d2', '#c8d3a0'][Math.floor(rng() * 4)];
      ctx.globalAlpha = rr(0.4, 0.85, rng);
      ctx.beginPath(); ctx.arc(rng() * W, rng() * H, rr(1.2, 2.8, rng), 0, TAU); ctx.fill();
    }
    ctx.globalAlpha = 1;
  }, { repeat: [1, 1] });
}

export function sidewalkTexture() {
  return tex(256, 256, (ctx, W, H) => {
    const rng = mulberry32(508);
    ctx.fillStyle = '#7e7280'; ctx.fillRect(0, 0, W, H);
    const cols = 4, rows = 4, cw = W / cols, rh = H / rows;
    const pal = ['#c8bcb7', '#bdb1b0', '#d2c4bb', '#b7aab0', '#c4b6ac', '#cfc2b8'];
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
      ctx.fillStyle = pal[Math.floor(rng() * pal.length)];
      roundRect(ctx, c * cw + 2.5, r * rh + 2.5, cw - 5, rh - 5, 4); ctx.fill();
      ctx.fillStyle = 'rgba(255,240,225,.16)';
      ctx.fillRect(c * cw + 5, r * rh + 5, cw - 10, 4);
    }
    noiseSpeckle(ctx, W, H, 350, mulberry32(2), ['rgba(70,55,70,.22)', 'rgba(255,240,225,.25)'], [1, 2]);
  }, { repeat: [1, 1] });
}

export function barkTexture() {
  return canvasTex(256, 128, (ctx, W, H) => {
    const rng = mulberry32(4321);
    ctx.fillStyle = '#d8cac2'; ctx.fillRect(0, 0, W, H);
    for (let i = 0; i < 46; i++) {
      const y = rng() * H, amp = rr(1.5, 5, rng), freq = rr(0.03, 0.09, rng), ph = rng() * 6;
      ctx.strokeStyle = rng() > 0.45 ? 'rgba(92,70,68,' + rr(0.22, 0.5, rng).toFixed(2) + ')' : 'rgba(255,240,226,' + rr(0.16, 0.4, rng).toFixed(2) + ')';
      ctx.lineWidth = rr(0.8, 3.2, rng);
      ctx.beginPath();
      for (let x = -4; x <= W + 4; x += 8) {
        const yy = y + Math.sin(x * freq + ph) * amp + Math.sin(x * 0.19 + i) * 1.2;
        if (x === -4) ctx.moveTo(x, yy); else ctx.lineTo(x, yy);
      }
      ctx.stroke();
    }
    // knots / bark swirls
    for (let k = 0; k < 4; k++) {
      const kx = rr(20, W - 20, rng), ky = rr(18, H - 18, rng);
      for (let r = 2.5; r <= 9; r += 2.4) {
        ctx.strokeStyle = 'rgba(86,64,62,.42)'; ctx.lineWidth = 1.6;
        ctx.beginPath(); ctx.ellipse(kx, ky, r * 1.5, r * 0.8, 0.2, 0, TAU); ctx.stroke();
      }
      ctx.fillStyle = 'rgba(74,54,54,.5)'; ctx.beginPath(); ctx.ellipse(kx, ky, 3, 1.8, 0.2, 0, TAU); ctx.fill();
    }
    noiseSpeckle(ctx, W, H, 420, mulberry32(17), ['rgba(80,60,60,.22)', 'rgba(255,242,228,.2)', 'rgba(110,130,100,.16)'], [1, 2.2]);
  }, { repeat: [1, 1], wrap: THREE.RepeatWrapping });
}

export function woodGrainTexture() {
  return tex(128, 256, (ctx, W, H) => {
    const rng = mulberry32(606);
    ctx.fillStyle = '#ddd2c8'; ctx.fillRect(0, 0, W, H);
    for (let i = 0; i < 42; i++) {
      const x = rng() * W;
      ctx.strokeStyle = rng() > 0.5 ? 'rgba(88,70,66,.42)' : 'rgba(255,248,235,.36)';
      ctx.lineWidth = rr(1, 3.2, rng);
      ctx.beginPath(); ctx.moveTo(x, 0);
      for (let y = 0; y <= H; y += 24) ctx.lineTo(x + Math.sin(y * 0.045 + i) * rr(2, 7, rng) + rr(-2, 2, rng), y);
      ctx.stroke();
    }
    for (let k = 0; k < 3; k++) {
      const x = rng() * W, y = rng() * H;
      ctx.strokeStyle = 'rgba(80,60,55,.5)'; ctx.lineWidth = 2;
      for (let r = 3; r < 12; r += 2.5) { ctx.beginPath(); ctx.ellipse(x, y, r * 0.55, r, 0, 0, TAU); ctx.stroke(); }
    }
    noiseSpeckle(ctx, W, H, 400, rng, ['rgba(80,60,60,.25)', 'rgba(255,245,230,.2)'], [1, 2]);
  }, { repeat: [1, 1] });
}

export function soilSideTexture() {
  return tex(1024, 128, (ctx, W, H) => {
    const rng = mulberry32(771);
    // layers: topsoil, clay, gravelly earth, bedrock
    const g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, '#6f594c'); g.addColorStop(0.22, '#7d5f4e'); g.addColorStop(0.48, '#8e6c58'); g.addColorStop(0.72, '#75616b'); g.addColorStop(1, '#5a4c5e');
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    // wavy strata
    for (let l = 0; l < 7; l++) {
      const yBase = H * (0.14 + l * 0.125);
      ctx.beginPath(); ctx.moveTo(0, yBase);
      for (let x = 0; x <= W; x += 32) ctx.lineTo(x, yBase + Math.sin(x * 0.013 + l * 1.7) * 5 + rr(-1.5, 1.5, rng));
      ctx.lineTo(W, H); ctx.lineTo(0, H); ctx.closePath();
      ctx.fillStyle = l % 2 ? 'rgba(190,150,112,.16)' : 'rgba(70,50,62,.18)'; ctx.fill();
    }
    // embedded stones
    for (let i = 0; i < 70; i++) {
      const x = rng() * W, y = rr(H * 0.22, H * 0.95, rng), r = rr(3, 10, rng);
      ctx.fillStyle = 'rgba(50,38,48,.5)'; ctx.beginPath(); ctx.ellipse(x + 1.5, y + 2, r, r * 0.68, rng() * 3, 0, TAU); ctx.fill();
      ctx.fillStyle = ['#b5a8a6', '#9d929b', '#c2ae9f', '#918a98'][Math.floor(rng() * 4)];
      ctx.beginPath(); ctx.ellipse(x, y, r, r * 0.65, rng() * 3, 0, TAU); ctx.fill();
      ctx.fillStyle = 'rgba(255,238,220,.28)'; ctx.beginPath(); ctx.ellipse(x - r * 0.25, y - r * 0.2, r * 0.45, r * 0.22, rng() * 3, 0, TAU); ctx.fill();
    }
    // roots
    ctx.strokeStyle = 'rgba(60,42,42,.45)'; ctx.lineWidth = 1.6;
    for (let i = 0; i < 12; i++) {
      let x = rng() * W, y = 0; ctx.beginPath(); ctx.moveTo(x, y);
      for (let k = 0; k < 6; k++) { x += rr(-18, 18, rng); y += rr(6, 15, rng); ctx.lineTo(x, y); }
      ctx.stroke();
    }
    noiseSpeckle(ctx, W, H, 1200, rng, ['rgba(255,235,210,.18)', 'rgba(40,30,42,.25)'], [1, 2.2]);
    // topsoil lip
    ctx.fillStyle = '#5d7f5c'; ctx.fillRect(0, 0, W, 7);
    ctx.fillStyle = '#4f6f52'; for (let x = 0; x < W; x += 9) ctx.fillRect(x, 0, 5, rr(3, 7, rng));
  }, { repeat: [1, 1] });
}

export function seabedTexture() {
  return tex(512, 256, (ctx, W, H) => {
    const rng = mulberry32(1024);
    const g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, '#d7c2a3'); g.addColorStop(0.5, '#c0ad98'); g.addColorStop(1, '#a49493');
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    // sand ripple bands
    for (let i = 0; i < 22; i++) {
      ctx.strokeStyle = 'rgba(255,244,220,.25)'; ctx.lineWidth = rr(2, 6, rng);
      ctx.beginPath();
      const y = (i / 22) * H + rr(-5, 5, rng);
      ctx.moveTo(0, y);
      for (let x = 0; x <= W; x += 24) ctx.lineTo(x, y + Math.sin(x * 0.04 + i) * 6);
      ctx.stroke();
    }
    for (let i = 0; i < 90; i++) {
      const x = rng() * W, y = rng() * H, r = rr(2, 7, rng);
      ctx.fillStyle = 'rgba(50,40,50,.35)'; ctx.beginPath(); ctx.ellipse(x + 1, y + 1.5, r, r * 0.6, rng() * 3, 0, TAU); ctx.fill();
      ctx.fillStyle = ['#b7a9a2', '#9d9298', '#d3c2ae', '#8e848f'][Math.floor(rng() * 4)];
      ctx.beginPath(); ctx.ellipse(x, y, r, r * 0.6, rng() * 3, 0, TAU); ctx.fill();
    }
    noiseSpeckle(ctx, W, H, 700, rng, ['rgba(255,240,220,.2)', 'rgba(40,30,45,.2)'], [1, 2]);
  }, { repeat: [1, 1] });
}

export function quayBlockTexture() {
  return tex(512, 128, (ctx, W, H) => {
    const rng = mulberry32(303);
    ctx.fillStyle = '#5b4f62'; ctx.fillRect(0, 0, W, H);
    const rows = 3, rh = H / rows, cols = 6, cw = W / cols;
    for (let r = 0; r < rows; r++) for (let c = -1; c <= cols; c++) {
      const x = c * cw + (r % 2) * cw * 0.5;
      ctx.fillStyle = ['#b1a6a5', '#a2979c', '#bcafa7', '#9a919c'][Math.floor(rng() * 4)];
      roundRect(ctx, x + 2, r * rh + 2, cw - 4, rh - 4, 3); ctx.fill();
      ctx.fillStyle = 'rgba(255,240,225,.15)'; ctx.fillRect(x + 4, r * rh + 4, cw - 8, 3);
    }
    // algae / waterline stain at bottom
    const g = ctx.createLinearGradient(0, H * 0.45, 0, H);
    g.addColorStop(0, 'rgba(70,105,92,0)'); g.addColorStop(1, 'rgba(56,105,88,.72)');
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    noiseSpeckle(ctx, W, H, 500, rng, ['rgba(255,240,225,.18)', 'rgba(30,30,40,.25)'], [1, 2]);
  }, { repeat: [1, 1] });
}

export function crossingDeckTextures() {
  // dark steel anti-slip checker plate
  const rng = mulberry32(222);
  const outer = makeCanvas(256, 256, (ctx, W, H) => {
    const g = ctx.createLinearGradient(0, 0, W, H); g.addColorStop(0, '#6d6677'); g.addColorStop(1, '#514b5d');
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    // diamond anti-slip pattern
    ctx.strokeStyle = 'rgba(238,220,205,.3)'; ctx.lineWidth = 3; ctx.lineCap = 'round';
    for (let y = 0; y < H + 16; y += 22) for (let x = 0; x < W + 16; x += 22) {
      const ox = (Math.floor(y / 22) % 2) * 11;
      ctx.beginPath(); ctx.moveTo(x + ox - 5, y + 4); ctx.lineTo(x + ox + 5, y - 4); ctx.stroke();
    }
    ctx.strokeStyle = 'rgba(30,22,38,.3)'; ctx.lineWidth = 2;
    for (let y = 2; y < H + 16; y += 22) for (let x = 0; x < W + 16; x += 22) {
      const ox = (Math.floor(y / 22) % 2) * 11;
      ctx.beginPath(); ctx.moveTo(x + ox - 4, y + 6); ctx.lineTo(x + ox + 6, y - 2); ctx.stroke();
    }
    // border seam
    ctx.strokeStyle = 'rgba(36,28,44,.6)'; ctx.lineWidth = 8; ctx.strokeRect(3, 3, W - 6, H - 6);
    ctx.strokeStyle = 'rgba(255,230,210,.22)'; ctx.lineWidth = 2; ctx.strokeRect(9, 9, W - 18, H - 18);
    noiseSpeckle(ctx, W, H, 380, rng, ['rgba(255,235,215,.18)', 'rgba(30,22,38,.25)'], [1, 2]);
  });
  // inner concrete panel
  const inner = makeCanvas(256, 256, (ctx, W, H) => {
    const r2 = mulberry32(444);
    const g = ctx.createLinearGradient(0, 0, W, H); g.addColorStop(0, '#a79da3'); g.addColorStop(1, '#89808e');
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    // longitudinal grooves
    for (let x = 34; x < W; x += 44) {
      ctx.fillStyle = 'rgba(48,38,55,.45)'; ctx.fillRect(x, 14, 6, H - 28);
      ctx.fillStyle = 'rgba(255,238,220,.28)'; ctx.fillRect(x + 6, 14, 2.5, H - 28);
    }
    ctx.strokeStyle = 'rgba(44,34,50,.6)'; ctx.lineWidth = 8; ctx.strokeRect(3, 3, W - 6, H - 6);
    for (const [x, y] of [[22, 22], [W - 22, 22], [22, H - 22], [W - 22, H - 22]]) {
      ctx.fillStyle = '#514a5a'; ctx.beginPath(); ctx.arc(x, y, 8, 0, TAU); ctx.fill();
      ctx.fillStyle = '#c5b8b5'; ctx.beginPath(); ctx.arc(x - 2, y - 2, 3.5, 0, TAU); ctx.fill();
    }
    noiseSpeckle(ctx, W, H, 450, r2, ['rgba(255,235,215,.2)', 'rgba(40,32,50,.22)'], [1, 2]);
  });
  const mk = (c) => { const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; };
  return { outer: mk(outer), inner: mk(inner) };
}

export function chainlinkTexture() {
  const t = tex(128, 128, (ctx, W, H) => {
    ctx.clearRect(0, 0, W, H);
    ctx.lineWidth = 2.4; ctx.lineCap = 'round';
    for (let i = -1; i < 9; i++) {
      ctx.strokeStyle = 'rgba(224,222,228,.95)';
      ctx.beginPath(); ctx.moveTo(i * 32, 0); ctx.lineTo(i * 32 + H, H); ctx.stroke();
      ctx.strokeStyle = 'rgba(135,137,150,.95)';
      ctx.beginPath(); ctx.moveTo(i * 32, H); ctx.lineTo(i * 32 + H, 0); ctx.stroke();
    }
  }, { repeat: [1, 1], wrap: THREE.RepeatWrapping });
  return t;
}

// ------------------------------------------------------------------------------
// Sign / art textures
// ------------------------------------------------------------------------------
export function graffitiTexture() {
  return tex(1280, 400, (ctx, W, H) => {
    const rng = mulberry32(1987);
    // concrete wall base
    const bg = ctx.createLinearGradient(0, 0, 0, H);
    bg.addColorStop(0, '#b9ada6'); bg.addColorStop(0.55, '#ada2a1'); bg.addColorStop(1, '#988e96');
    ctx.fillStyle = bg; ctx.fillRect(0, 0, W, H);
    // formwork seams and marks
    ctx.strokeStyle = 'rgba(70,58,72,.28)'; ctx.lineWidth = 3;
    for (const x of [W * 0.25, W * 0.5, W * 0.75]) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, H); ctx.stroke(); }
    ctx.beginPath(); ctx.moveTo(0, H * 0.48); ctx.lineTo(W, H * 0.48); ctx.stroke();
    for (let i = 0; i < 5; i++) {
      const x = rr(40, W - 40, rng), y = rr(20, H - 20, rng), r = rr(4, 8, rng);
      ctx.fillStyle = 'rgba(67,55,68,.5)'; ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill();
    }
    for (let i = 0; i < 14; i++) {
      const x = rng() * W, len = rr(50, 210, rng);
      const g = ctx.createLinearGradient(0, 0, 0, len);
      g.addColorStop(0, 'rgba(66,52,68,.32)'); g.addColorStop(1, 'rgba(66,52,68,0)');
      ctx.fillStyle = g; ctx.fillRect(x, 0, rr(3, 9, rng), len);
    }
    // moss along the bottom
    const mg = ctx.createLinearGradient(0, H * 0.72, 0, H);
    mg.addColorStop(0, 'rgba(92,124,96,0)'); mg.addColorStop(1, 'rgba(77,112,86,.62)');
    ctx.fillStyle = mg; ctx.fillRect(0, H * 0.7, W, H * 0.3);

    // ---- mural: sun, wave, bubble letters ----
    ctx.save();
    // sun disc
    let g = ctx.createRadialGradient(1000, 160, 10, 1000, 160, 140);
    g.addColorStop(0, '#ffe59c'); g.addColorStop(0.55, '#ffc069'); g.addColorStop(1, '#ff8b68');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(1000, 150, 118, 0, TAU); ctx.fill();
    ctx.strokeStyle = 'rgba(255,236,190,.65)'; ctx.lineWidth = 6; ctx.beginPath(); ctx.arc(1000, 150, 130, 0, TAU); ctx.stroke();
    // radiating little marks
    ctx.strokeStyle = 'rgba(255,238,196,.7)'; ctx.lineWidth = 7; ctx.lineCap = 'round';
    for (let i = 0; i < 10; i++) { const a = -2.5 + i * 0.36; ctx.beginPath(); ctx.moveTo(1000 + Math.cos(a) * 148, 150 + Math.sin(a) * 148); ctx.lineTo(1000 + Math.cos(a) * 172, 150 + Math.sin(a) * 172); ctx.stroke(); }

    // teal wave sweeping across the right side
    ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    const drawWave = () => {
      ctx.beginPath();
      ctx.moveTo(690, 388);
      ctx.bezierCurveTo(760, 340, 800, 270, 860, 232);
      ctx.bezierCurveTo(905, 200, 940, 140, 1000, 160);
      ctx.bezierCurveTo(960, 190, 985, 238, 1040, 212);
      ctx.bezierCurveTo(1100, 185, 1150, 220, 1180, 262);
      ctx.bezierCurveTo(1215, 312, 1240, 350, 1290, 384);
      ctx.lineTo(690, 388); ctx.closePath();
    };
    ctx.strokeStyle = '#2f3f66'; ctx.lineWidth = 22; drawWave(); ctx.stroke();
    g = ctx.createLinearGradient(760, 180, 1200, 400);
    g.addColorStop(0, '#3ba3b9'); g.addColorStop(0.55, '#66cfc8'); g.addColorStop(1, '#2f7fa5');
    ctx.fillStyle = g; drawWave(); ctx.fill();
    // wave lines
    ctx.strokeStyle = 'rgba(234,255,250,.85)'; ctx.lineWidth = 10;
    ctx.beginPath(); ctx.moveTo(840, 344); ctx.bezierCurveTo(900, 300, 910, 248, 965, 208); ctx.stroke();
    ctx.strokeStyle = 'rgba(28,74,120,.55)'; ctx.lineWidth = 9;
    ctx.beginPath(); ctx.moveTo(905, 364); ctx.bezierCurveTo(960, 330, 1010, 300, 1080, 320); ctx.stroke();
    // foam curls
    const foam = [[912, 198, 22], [948, 164, 16], [1002, 140, 20], [976, 186, 14], [1040, 188, 18], [1108, 220, 16], [1150, 262, 14], [1066, 224, 11]];
    for (const [x, y, r] of foam) {
      ctx.fillStyle = '#f5fffb'; ctx.strokeStyle = '#2f3f66'; ctx.lineWidth = 8;
      ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill(); ctx.stroke();
    }
    ctx.restore();

    // ---- SAKURA bubble letters ----
    ctx.save();
    ctx.translate(36, 4);
    ctx.transform(1, 0, -0.14, 0.96, 0, 0);
    ctx.font = '900 176px ' + FONT_DISPLAY;
    ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic';
    const bx = 445, by = 284;
    ctx.lineJoin = 'round';
    // drop shadow / dark outline
    ctx.strokeStyle = '#33243f'; ctx.lineWidth = 36; ctx.strokeText('SAKURA', bx + 7, by + 9);
    ctx.strokeStyle = '#33243f'; ctx.lineWidth = 34; ctx.strokeText('SAKURA', bx, by);
    // outer cream outline
    ctx.strokeStyle = '#fff4e8'; ctx.lineWidth = 18; ctx.strokeText('SAKURA', bx, by);
    // fill gradient
    g = ctx.createLinearGradient(0, by - 140, 0, by + 12);
    g.addColorStop(0, '#fff3f6'); g.addColorStop(0.38, '#ffc3d8'); g.addColorStop(0.72, '#ff8fb8'); g.addColorStop(1, '#ef5f98');
    ctx.fillStyle = g; ctx.fillText('SAKURA', bx, by);
    // inner shine strokes
    ctx.strokeStyle = 'rgba(255,255,255,.55)'; ctx.lineWidth = 5;
    ctx.strokeText('SAKURA', bx - 4, by - 5);
    // letter inner shadow line at bottom
    ctx.strokeStyle = 'rgba(160,45,110,.32)'; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.moveTo(190, by - 10); ctx.quadraticCurveTo(460, by + 6, 770, by - 12); ctx.stroke();
    ctx.restore();

    // sub text
    ctx.save();
    ctx.font = '900 46px ' + FONT_DISPLAY;
    ctx.textAlign = 'left'; ctx.lineJoin = 'round';
    ctx.strokeStyle = '#33243f'; ctx.lineWidth = 12; ctx.strokeText('LINE', 160, 350);
    ctx.fillStyle = '#ffe9a8'; ctx.fillText('LINE', 160, 350);
    ctx.font = '700 34px ' + FONT_JP;
    ctx.strokeStyle = '#33243f'; ctx.lineWidth = 9; ctx.strokeText('海へ つづく さくら坂', 296, 348);
    ctx.fillStyle = '#fff5ea'; ctx.fillText('海へ つづく さくら坂', 296, 348);
    // little arrow
    ctx.strokeStyle = '#ffe9a8'; ctx.lineWidth = 9; ctx.beginPath(); ctx.moveTo(120, 310); ctx.lineTo(156, 310); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(144, 296); ctx.lineTo(160, 310); ctx.lineTo(144, 324); ctx.stroke();
    ctx.restore();

    // sakura flowers & sparkles
    const flower = (x, y, r, rot, col1, col2) => {
      ctx.save(); ctx.translate(x, y); ctx.rotate(rot);
      ctx.fillStyle = '#33243f'; ctx.beginPath(); ctx.arc(0, 0, r * 1.1, 0, TAU); ctx.fill();
      for (let i = 0; i < 5; i++) {
        ctx.save(); ctx.rotate((i / 5) * TAU);
        ctx.fillStyle = col1;
        ctx.beginPath(); ctx.moveTo(0, -r * 0.18);
        ctx.bezierCurveTo(-r * 0.72, -r * 0.45, -r * 0.55, -r * 1.12, -r * 0.1, -r * 0.86);
        ctx.lineTo(0, -r * 0.68); ctx.lineTo(r * 0.1, -r * 0.86);
        ctx.bezierCurveTo(r * 0.55, -r * 1.12, r * 0.72, -r * 0.45, 0, -r * 0.18);
        ctx.fill();
        ctx.fillStyle = col2;
        ctx.beginPath(); ctx.ellipse(0, -r * 0.6, r * 0.22, r * 0.3, 0, 0, TAU); ctx.fill();
        ctx.restore();
      }
      ctx.fillStyle = '#ffd96b'; ctx.beginPath(); ctx.arc(0, 0, r * 0.2, 0, TAU); ctx.fill();
      ctx.restore();
    };
    flower(1232, 70, 42, 0.3, '#ffd1e0', '#ff9fc2');
    flower(690, 76, 32, -0.2, '#fff0f5', '#ffb5cf');
    flower(52, 86, 38, 0.5, '#ffbdd5', '#ff8bb3');
    flower(872, 96, 24, 0.9, '#fff1d4', '#ffd27e');
    // sparkles & hearts
    const star = (x, y, r, col) => {
      ctx.save(); ctx.translate(x, y); ctx.fillStyle = col; ctx.strokeStyle = '#33243f'; ctx.lineWidth = 6; ctx.lineJoin = 'round';
      ctx.beginPath();
      for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU, k = i % 2 ? 0.34 : 1; const px = Math.cos(a) * r * k, py = Math.sin(a) * r * k; if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py); }
      ctx.closePath(); ctx.fill(); ctx.stroke(); ctx.restore();
    };
    star(45, 200, 26, '#ffe38b'); star(810, 30, 20, '#fff2c2'); star(640, 356, 22, '#ffe38b'); star(1216, 200, 20, '#fff2c2'); star(300, 34, 16, '#ffe38b');
    // paint drips
    ctx.fillStyle = '#ff8fb8';
    for (const [x, y, len] of [[300, 336, 38], [502, 342, 28], [692, 340, 46]]) {
      roundRect(ctx, x, y - 8, 11, len, 5); ctx.fill();
      ctx.beginPath(); ctx.arc(x + 5.5, y + len - 5, 9, 0, TAU); ctx.fill();
    }
    // paint splatter dots
    const r3 = mulberry32(55);
    for (let i = 0; i < 70; i++) {
      ctx.globalAlpha = rr(0.25, 0.7, r3);
      ctx.fillStyle = ['#ff9fc2', '#ffe38b', '#7fd8d2', '#fff3e8', '#b695e8'][Math.floor(r3() * 5)];
      ctx.beginPath(); ctx.arc(rr(40, W - 40, r3), rr(30, H - 30, r3), rr(2, 8, r3), 0, TAU); ctx.fill();
    }
    ctx.globalAlpha = 1;
    // fine spray grain overlay
    noiseSpeckle(ctx, W, H, 1000, r3, ['rgba(255,255,255,.12)', 'rgba(40,28,50,.1)'], [1, 2]);
  });
}

export function stopSignTexture() {
  return canvasTex(256, 256, (ctx, W, H) => {
    ctx.clearRect(0, 0, W, H);
    ctx.lineJoin = 'round';
    const tri = (s, inset) => {
      ctx.beginPath();
      ctx.moveTo(W / 2, inset);
      ctx.lineTo(W - inset * 0.55, H - inset);
      ctx.lineTo(inset * 0.55, H - inset);
      ctx.closePath();
    };
    tri(1, 12); ctx.fillStyle = '#f7f1e8'; ctx.fill();
    tri(1, 26); ctx.fillStyle = '#d6384b'; ctx.fill();
    ctx.fillStyle = '#fff6ee';
    ctx.font = '900 48px ' + FONT_JP; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText('止まれ', W / 2, H * 0.62);
    ctx.font = '700 20px ' + FONT_JP;
    ctx.fillText('STOP', W / 2, H * 0.79);
  });
}

export function auxStopPlateTexture() {
  return canvasTex(256, 96, (ctx, W, H) => {
    ctx.fillStyle = '#f6efe4'; roundRect(ctx, 2, 2, W - 4, H - 4, 8); ctx.fill();
    ctx.strokeStyle = '#c9384a'; ctx.lineWidth = 6; roundRect(ctx, 7, 7, W - 14, H - 14, 6); ctx.stroke();
    ctx.fillStyle = '#c9384a'; ctx.font = '800 40px ' + FONT_JP; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText('踏切あり', W / 2, H / 2 + 2);
  });
}

export function guideSignTexture() {
  return canvasTex(640, 360, (ctx, W, H) => {
    ctx.fillStyle = '#f4eee4'; roundRect(ctx, 0, 0, W, H, 22); ctx.fill();
    ctx.fillStyle = '#2d67b5'; roundRect(ctx, 9, 9, W - 18, H - 18, 16); ctx.fill();
    ctx.strokeStyle = 'rgba(238,247,255,.9)'; ctx.lineWidth = 5; roundRect(ctx, 20, 20, W - 40, H - 40, 10); ctx.stroke();
    ctx.fillStyle = '#fff8ee'; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
    ctx.font = '800 58px ' + FONT_JP;
    ctx.fillText('桜ヶ浜駅', 62, 102);
    ctx.font = '700 32px ' + FONT_JP;
    ctx.fillText('Sakura-hama Sta.', 64, 152);
    // arrow
    ctx.strokeStyle = '#fff8ee'; ctx.lineWidth = 12; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    ctx.beginPath(); ctx.moveTo(70, 220); ctx.lineTo(250, 220); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(218, 188); ctx.lineTo(252, 220); ctx.lineTo(218, 252); ctx.stroke();
    ctx.fillStyle = '#ffe49a'; ctx.font = '700 42px ' + FONT_JP;
    ctx.fillText('海岸通り', 286, 222);
    // small sakura emblem
    ctx.save(); ctx.translate(560, 90); ctx.fillStyle = '#ffc7d9';
    for (let i = 0; i < 5; i++) { ctx.save(); ctx.rotate((i / 5) * TAU); ctx.beginPath(); ctx.ellipse(0, -22, 12, 21, 0, 0, TAU); ctx.fill(); ctx.restore(); }
    ctx.fillStyle = '#ffe49a'; ctx.beginPath(); ctx.arc(0, 0, 8, 0, TAU); ctx.fill(); ctx.restore();
    // divider line
    ctx.strokeStyle = 'rgba(238,247,255,.55)'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(60, 178); ctx.lineTo(580, 178); ctx.stroke();
    // bottom small text
    ctx.fillStyle = 'rgba(240,248,255,.85)'; ctx.font = '600 26px ' + FONT_JP;
    ctx.fillText('桜ヶ浜町  ←  海岸線 1.2 km', 62, 300);
  });
}

export function streetNamePlateTexture() {
  return canvasTex(384, 112, (ctx, W, H) => {
    ctx.fillStyle = '#f7f0e3'; roundRect(ctx, 0, 0, W, H, 10); ctx.fill();
    ctx.fillStyle = '#387a83'; roundRect(ctx, 6, 6, W - 12, H - 12, 7); ctx.fill();
    ctx.fillStyle = '#fff6e8'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.font = '800 50px ' + FONT_JP; ctx.fillText('さくら坂', W / 2, 48);
    ctx.font = '600 18px ' + FONT_JP; ctx.fillText('Sakura-zaka  /  Seaside Line', W / 2, 86);
  });
}

export function crossingNamePlate() {
  return canvasTex(512, 160, (ctx, W, H) => {
    ctx.fillStyle = '#cfc9c7'; roundRect(ctx, 0, 0, W, H, 8); ctx.fill();
    ctx.strokeStyle = '#76717d'; ctx.lineWidth = 5; roundRect(ctx, 5, 5, W - 10, H - 10, 6); ctx.stroke();
    ctx.fillStyle = '#f3ece2'; roundRect(ctx, 14, 14, W - 28, H - 28, 4); ctx.fill();
    ctx.fillStyle = '#3a3343'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.font = '800 40px ' + FONT_JP; ctx.fillText('桜ヶ浜第三踏切', W / 2, 54);
    ctx.font = '600 21px ' + FONT_JP; ctx.fillText('SAKURAHAMA No.3 LEVEL CROSSING', W / 2, 98);
    ctx.font = '700 18px ' + FONT_JP; ctx.fillStyle = '#7a3648'; ctx.fillText('海岸線 42.3 km ・ 自動警報装置', W / 2, 128);
    // rivets
    for (const [x, y] of [[20, 20], [W - 20, 20], [20, H - 20], [W - 20, H - 20]]) { ctx.fillStyle = '#77717f'; ctx.beginPath(); ctx.arc(x, y, 5, 0, TAU); ctx.fill(); }
  });
}

export function braillePlateTexture() {
  return canvasTex(128, 128, (ctx, W, H) => {
    ctx.fillStyle = '#d8b34e'; ctx.fillRect(0, 0, W, H);
    ctx.strokeStyle = '#5b492e'; ctx.lineWidth = 5; ctx.strokeRect(4, 4, W - 8, H - 8);
    ctx.fillStyle = '#5b492e'; ctx.font = '800 44px ' + FONT_JP; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText('踏切', W / 2, 46);
    ctx.font = '700 18px ' + FONT_JP; ctx.fillText('注意', W / 2, 92);
  });
}

export function warningStickerTexture() {
  return canvasTex(256, 256, (ctx, W, H) => {
    ctx.clearRect(0, 0, W, H);
    ctx.fillStyle = '#ffd84f'; ctx.beginPath(); ctx.moveTo(W / 2, 16); ctx.lineTo(W - 18, H - 24); ctx.lineTo(18, H - 24); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = '#33283a'; ctx.lineWidth = 14; ctx.lineJoin = 'round'; ctx.stroke();
    ctx.fillStyle = '#33283a'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.font = '900 86px ' + FONT_DISPLAY; ctx.fillText('!', W / 2, H * 0.55);
    ctx.font = '800 28px ' + FONT_JP; ctx.fillStyle = '#fff7e0';
    ctx.fillText('高圧注意', W / 2, H - 44);
  });
}

export function vendingFrontTexture() {
  return canvasTex(384, 768, (ctx, W, H) => {
    const rng = mulberry32(7712);
    // frame
    ctx.fillStyle = '#e6d9c7'; roundRect(ctx, 0, 0, W, H, 26); ctx.fill();
    // header
    let g = ctx.createLinearGradient(0, 0, 0, 150);
    g.addColorStop(0, '#f7f0df'); g.addColorStop(1, '#efdcc5');
    ctx.fillStyle = g; roundRect(ctx, 14, 14, W - 28, 140, 18); ctx.fill();
    ctx.fillStyle = '#d94e68'; ctx.font = '900 58px ' + FONT_JP; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText('さくらサイダー', W / 2, 66);
    ctx.font = '700 24px ' + FONT_JP; ctx.fillStyle = '#5d7b88';
    ctx.fillText('Sakura Cider ・ 冷たい一杯', W / 2, 116);
    // little blossom
    ctx.save(); ctx.translate(W - 54, 50); ctx.fillStyle = '#ffacc8';
    for (let i = 0; i < 5; i++) { ctx.save(); ctx.rotate((i / 5) * TAU); ctx.beginPath(); ctx.ellipse(0, -15, 9, 16, 0, 0, TAU); ctx.fill(); ctx.restore(); }
    ctx.fillStyle = '#ffe38b'; ctx.beginPath(); ctx.arc(0, 0, 6, 0, TAU); ctx.fill(); ctx.restore();

    // glowing display window
    const wx = 26, wy = 170, ww = W - 52, wh = 420;
    g = ctx.createLinearGradient(0, wy, 0, wy + wh);
    g.addColorStop(0, '#fff9dc'); g.addColorStop(1, '#ffedbd');
    ctx.fillStyle = g; roundRect(ctx, wx, wy, ww, wh, 14); ctx.fill();
    ctx.strokeStyle = '#9e8e82'; ctx.lineWidth = 7; roundRect(ctx, wx, wy, ww, wh, 14); ctx.stroke();
    const rowH = wh / 3;
    const canCols = ['#f27ba5', '#73c5d6', '#f5bd55', '#8fc98a', '#b195e0', '#f08e66', '#e85a6b', '#78b6e8'];
    for (let r = 0; r < 3; r++) {
      const sy = wy + 16 + r * rowH;
      // shelf
      ctx.fillStyle = 'rgba(128,108,92,.32)'; ctx.fillRect(wx + 10, sy + rowH - 46, ww - 20, 7);
      for (let c = 0; c < 7; c++) {
        const cx = wx + 38 + c * 48, ch = 88 + (c % 2) * 10, cy = sy + rowH - 52;
        const col = canCols[(r * 3 + c * 2 + Math.floor(rng() * 3)) % canCols.length];
        // can/bottle body
        ctx.fillStyle = 'rgba(70,50,55,.22)'; roundRect(ctx, cx - 16 + 3, cy - ch + 4, 32, ch, 9); ctx.fill();
        ctx.fillStyle = col; roundRect(ctx, cx - 16, cy - ch, 32, ch, 9); ctx.fill();
        ctx.fillStyle = 'rgba(255,255,255,.65)'; roundRect(ctx, cx - 10, cy - ch + 12, 6, ch - 30, 3); ctx.fill();
        // label band
        ctx.fillStyle = 'rgba(255,248,232,.9)'; ctx.fillRect(cx - 16, cy - ch * 0.62, 32, ch * 0.28);
        ctx.fillStyle = col; ctx.beginPath(); ctx.arc(cx, cy - ch * 0.48, 6, 0, TAU); ctx.fill();
        // cap
        ctx.fillStyle = '#fdf6ea'; roundRect(ctx, cx - 12, cy - ch - 8, 24, 10, 4); ctx.fill();
        // price button
        const lit = rng() > 0.3;
        ctx.fillStyle = lit ? '#ff6f61' : '#7fb9d8'; roundRect(ctx, cx - 13, cy + 6, 26, 10, 4); ctx.fill();
      }
    }
    // lower ad panel
    g = ctx.createLinearGradient(0, 604, 0, 706);
    g.addColorStop(0, '#ffd3df'); g.addColorStop(1, '#f7a8c2');
    ctx.fillStyle = g; roundRect(ctx, 22, 604, W - 44, 102, 12); ctx.fill();
    ctx.fillStyle = '#fff7ee'; ctx.font = '900 40px ' + FONT_JP; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
    ctx.fillText('春限定', 46, 638); ctx.font = '800 30px ' + FONT_JP; ctx.fillStyle = '#8a3556'; ctx.fillText('桜ソーダ', 46, 678);
    // bottle illustration
    ctx.save(); ctx.translate(W - 92, 654); ctx.rotate(0.15);
    ctx.fillStyle = '#ffffff'; roundRect(ctx, -22, -42, 44, 88, 14); ctx.fill();
    ctx.fillStyle = '#f78fb4'; roundRect(ctx, -22, -14, 44, 40, 4); ctx.fill();
    ctx.fillStyle = '#f7f1e6'; roundRect(ctx, -12, -58, 24, 20, 5); ctx.fill();
    ctx.restore();

    // coin / note columns & dispenser
    ctx.fillStyle = '#efe4d1'; roundRect(ctx, 30, 716, 70, 34, 6); ctx.fill();
    ctx.fillStyle = '#4a3d47'; ctx.fillRect(48, 723, 34, 5); ctx.beginPath(); ctx.arc(110, 733, 5, 0, TAU); ctx.fill();
    ctx.fillStyle = '#3d3440'; roundRect(ctx, 132, 724, 96, 24, 6); ctx.fill();
    ctx.fillStyle = '#b7ab9f'; ctx.fillRect(150, 734, 60, 5);
    ctx.fillStyle = '#c9bdb2'; roundRect(ctx, W - 82, 714, 52, 38, 7); ctx.fill();
    ctx.fillStyle = '#6b5c63'; ctx.font = '700 19px ' + FONT_JP; ctx.textAlign = 'center'; ctx.fillText('返却', W - 56, 734);
    // screw dots
    for (const [x, y] of [[16, 16], [W - 16, 16], [16, H - 16], [W - 16, H - 16]]) { ctx.fillStyle = '#8e8182'; ctx.beginPath(); ctx.arc(x, y, 4, 0, TAU); ctx.fill(); }
  });
}

export function mirrorTexture() {
  return canvasTex(256, 256, (ctx, W, H) => {
    ctx.save(); ctx.beginPath(); ctx.arc(128, 128, 127, 0, TAU); ctx.clip();
    const g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, '#8b98df'); g.addColorStop(0.38, '#d7a9d8'); g.addColorStop(0.62, '#ffc48f'); g.addColorStop(0.72, '#ffe6af'); g.addColorStop(1, '#6c7ba8');
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    // horizon sea band
    ctx.fillStyle = 'rgba(87,131,178,.75)'; ctx.fillRect(0, 168, W, 88);
    ctx.fillStyle = 'rgba(255,226,167,.75)'; ctx.beginPath(); ctx.ellipse(172, 168, 60, 8, 0, 0, TAU); ctx.fill();
    // clouds
    ctx.fillStyle = 'rgba(255,235,228,.8)';
    for (const [x, y, s] of [[56, 70, 1.0], [190, 100, 0.8], [110, 50, 0.6]]) {
      ctx.beginPath(); ctx.ellipse(x, y, 40 * s, 11 * s, 0, 0, TAU); ctx.ellipse(x + 24 * s, y - 7 * s, 24 * s, 8 * s, 0, 0, TAU); ctx.fill();
    }
    // reflected sakura blob / utility pole silhouette
    ctx.strokeStyle = 'rgba(64,48,80,.55)'; ctx.lineWidth = 4; ctx.beginPath(); ctx.moveTo(38, 168); ctx.lineTo(38, 92); ctx.stroke();
    ctx.fillStyle = 'rgba(242,152,180,.85)'; ctx.beginPath(); ctx.arc(64, 138, 28, 0, TAU); ctx.fill();
    // glass highlight
    ctx.strokeStyle = 'rgba(255,255,255,.5)'; ctx.lineWidth = 10; ctx.beginPath(); ctx.arc(112, 118, 96, -2.5, -1.9); ctx.stroke();
    ctx.restore();
  });
}

export function paperStripTexture(kind = 0) {
  const data = [
    { bg: '#f9efdf', ink: '#315c8a', text: '夕凪', accent: '#e69bb8' },
    { bg: '#f4e9dd', ink: '#b54660', text: '風鈴', accent: '#6e8ec8' },
    { bg: '#fbf2e0', ink: '#3e6a67', text: '夏', accent: '#e8a65a' },
  ];
  const d = data[kind % data.length];
  return canvasTex(128, 320, (ctx, W, H) => {
    ctx.fillStyle = d.bg; ctx.fillRect(0, 0, W, H);
    ctx.strokeStyle = d.accent; ctx.lineWidth = 5; ctx.strokeRect(9, 9, W - 18, H - 18);
    ctx.fillStyle = 'rgba(255,255,255,.45)'; ctx.fillRect(18, 18, W - 36, H - 36);
    ctx.fillStyle = d.ink; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    if (d.text.length === 1) { ctx.font = '800 82px ' + FONT_SERIF; ctx.fillText(d.text, W / 2, H * 0.46); }
    else { ctx.font = '800 62px ' + FONT_SERIF; ctx.fillText(d.text[0], W / 2, H * 0.35); ctx.fillText(d.text[1], W / 2, H * 0.65); }
    ctx.fillStyle = d.accent; ctx.beginPath(); ctx.arc(W / 2, H - 34, 7, 0, TAU); ctx.fill();
  });
}

export function brassPlaqueTexture() {
  return canvasTex(1024, 192, (ctx, W, H) => {
    const g = ctx.createLinearGradient(0, 0, W, H);
    g.addColorStop(0, '#b98a48'); g.addColorStop(0.3, '#f3d38c'); g.addColorStop(0.55, '#c79a54'); g.addColorStop(0.8, '#f7dfa4'); g.addColorStop(1, '#a9793e');
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    ctx.strokeStyle = 'rgba(72,44,22,.65)'; ctx.lineWidth = 6; ctx.strokeRect(12, 12, W - 24, H - 24);
    ctx.strokeStyle = 'rgba(255,240,200,.5)'; ctx.lineWidth = 2; ctx.strokeRect(20, 20, W - 40, H - 40);
    ctx.fillStyle = '#432b1d'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.font = '800 66px ' + FONT_SERIF;
    ctx.fillText('夕凪の踏切', W / 2, 78);
    ctx.font = '700 25px ' + FONT_JP;
    ctx.fillText('桜ヶ浜海岸線 ・ 第三踏切  ―  1/150 DIORAMA', W / 2, 138);
    for (const [x, y] of [[36, 36], [W - 36, 36], [36, H - 36], [W - 36, H - 36]]) { ctx.fillStyle = '#6a482c'; ctx.beginPath(); ctx.arc(x, y, 7, 0, TAU); ctx.fill(); ctx.fillStyle = 'rgba(255,235,190,.5)'; ctx.beginPath(); ctx.arc(x - 2, y - 2, 2.5, 0, TAU); ctx.fill(); }
  });
}

export function roadTextTexture(text = '止まれ', color = 'rgba(246,238,228,.92)', w = 512, h = 256, vertical = false) {
  return canvasTex(w, h, (ctx, W, H) => {
    ctx.clearRect(0, 0, W, H);
    ctx.fillStyle = color; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    if (vertical) {
      ctx.font = '900 112px ' + FONT_JP;
      const chars = [...text];
      chars.forEach((ch, i) => ctx.fillText(ch, W / 2, (i + 0.5) * H / chars.length));
    } else {
      ctx.font = '900 ' + Math.floor(H * 0.74) + 'px ' + FONT_JP;
      ctx.fillText(text, W / 2, H / 2 + 4);
    }
    // worn-out speckles
    const rng = mulberry32(71);
    ctx.globalCompositeOperation = 'destination-out';
    for (let i = 0; i < 500; i++) { ctx.globalAlpha = rr(0.2, 0.75, rng); ctx.fillRect(rng() * W, rng() * H, rr(1, 5, rng), rr(1, 3, rng)); }
    ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1;
  });
}

export function ledTexture(text, color = '#ffd27a', sub = '', w = 512, h = 128) {
  return canvasTex(w, h, (ctx, W, H) => {
    ctx.fillStyle = '#17141b'; ctx.fillRect(0, 0, W, H);
    // LED dot matrix texture overlay
    ctx.fillStyle = color; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.font = '900 ' + Math.floor(H * (sub ? 0.52 : 0.68)) + 'px ' + FONT_JP;
    ctx.fillText(text, W / 2, sub ? H * 0.4 : H * 0.52);
    if (sub) { ctx.font = '700 ' + Math.floor(H * 0.24) + 'px ' + FONT_JP; ctx.fillStyle = 'rgba(255,230,190,.85)'; ctx.fillText(sub, W / 2, H * 0.8); }
    // scan grid
    ctx.globalCompositeOperation = 'destination-out';
    ctx.fillStyle = 'rgba(0,0,0,.55)';
    for (let y = 0; y < H; y += 4) ctx.fillRect(0, y, W, 1.5);
    for (let x = 0; x < W; x += 4) ctx.fillRect(x, 0, 1.5, H);
    ctx.globalCompositeOperation = 'source-over';
  });
}

export function chainLink() { return chainlinkTexture(); }

export function stripeTexture(colorA = '#f5c648', colorB = '#2c2532', count = 8, diagonal = true) {
  return canvasTex(256, 256, (ctx, W, H) => {
    ctx.fillStyle = colorA; ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = colorB;
    if (diagonal) {
      ctx.save(); ctx.translate(W / 2, H / 2); ctx.rotate(-Math.PI / 4);
      const step = 300 / count;
      for (let i = -count * 2; i < count * 2; i += 2) ctx.fillRect(i * step * 0.5, -300, step * 0.5, 600);
      ctx.restore();
    } else {
      const step = H / count;
      for (let i = 0; i < count; i += 2) ctx.fillRect(0, i * step, W, step);
    }
    noiseSpeckle(ctx, W, H, 160, mulberry32(3), ['rgba(255,255,255,.12)', 'rgba(0,0,0,.12)'], [1, 3]);
  }, { repeat: [1, 1], wrap: THREE.RepeatWrapping });
}

export function tunnelNamePlate(text = '桜ヶ浜隧道') {
  return canvasTex(512, 128, (ctx, W, H) => {
    ctx.fillStyle = '#e8ddcb'; roundRect(ctx, 0, 0, W, H, 10); ctx.fill();
    ctx.strokeStyle = '#5c4e5c'; ctx.lineWidth = 6; roundRect(ctx, 6, 6, W - 12, H - 12, 8); ctx.stroke();
    ctx.fillStyle = '#3d3344'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.font = '800 58px ' + FONT_SERIF; ctx.fillText(text, W / 2, H / 2 - 4);
  });
}

export function vendingSideTexture() {
  return canvasTex(256, 256, (ctx, W, H) => {
    const g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, '#d95a63'); g.addColorStop(1, '#b63e52');
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = 'rgba(255,238,214,.9)'; ctx.fillRect(0, 30, W, 26);
    ctx.fillStyle = '#ffe3b5'; ctx.font = '800 44px ' + FONT_JP; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText('さくら', W / 2, 128);
    ctx.fillStyle = 'rgba(255,240,225,.75)'; ctx.font = '700 22px ' + FONT_JP;
    ctx.fillText('SODA', W / 2, 174);
    // sakura emblem
    ctx.save(); ctx.translate(W / 2, 218); ctx.fillStyle = '#ffe1ec';
    for (let i = 0; i < 5; i++) { ctx.save(); ctx.rotate((i / 5) * TAU); ctx.beginPath(); ctx.ellipse(0, -13, 8, 14, 0, 0, TAU); ctx.fill(); ctx.restore(); }
    ctx.restore();
  });
}


// Create a soft petal carpet decal map.
export function petalCarpetTexture(seed = 5) {
  return canvasTex(512, 512, (ctx, W, H) => {
    const rng = mulberry32(seed);
    ctx.clearRect(0, 0, W, H);
    // soft blush haze toward the center
    let g = ctx.createRadialGradient(W / 2, H / 2, 20, W / 2, H / 2, W * 0.5);
    g.addColorStop(0, 'rgba(255,205,220,.48)'); g.addColorStop(0.55, 'rgba(255,188,210,.26)'); g.addColorStop(1, 'rgba(255,190,215,0)');
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    const cols = ['#ffe5ec', '#ffc6d8', '#ffadc9', '#f795b8', '#fff1f0', '#e888b2'];
    for (let i = 0; i < 780; i++) {
      const a = rng() * TAU, rad = Math.sqrt(rng()) * W * 0.46;
      const x = W / 2 + Math.cos(a) * rad, y = H / 2 + Math.sin(a) * rad * 0.92;
      const fall = 1 - rad / (W * 0.5);
      ctx.globalAlpha = clamp(fall * 1.25 + rr(-0.15, 0.25, rng), 0.15, 0.95);
      ctx.fillStyle = cols[Math.floor(rng() * cols.length)];
      ctx.save(); ctx.translate(x, y); ctx.rotate(rng() * TAU);
      const s = rr(3.5, 9, rng);
      ctx.beginPath(); ctx.moveTo(0, -s); ctx.quadraticCurveTo(s * 0.9, -s * 0.2, 0, s); ctx.quadraticCurveTo(-s * 0.9, -s * 0.2, 0, -s); ctx.fill();
      ctx.restore();
    }
    ctx.globalAlpha = 1;
  });
}

export function houseWindowTexture() {
  return canvasTex(256, 256, (ctx, W, H) => {
    const g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, '#ffe9ad'); g.addColorStop(0.6, '#ffd38e'); g.addColorStop(1, '#f2a878');
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    // shoji-like grid and warm silhouette curtain
    ctx.fillStyle = 'rgba(210,120,95,.32)'; ctx.beginPath(); ctx.moveTo(0, H); ctx.lineTo(0, 120); ctx.quadraticCurveTo(70, 100, 118, 150); ctx.lineTo(118, H); ctx.fill();
    ctx.fillStyle = 'rgba(120,68,82,.55)';
    ctx.fillRect(W / 2 - 5, 0, 10, H); ctx.fillRect(0, H / 2 - 5, W, 10);
    ctx.fillStyle = 'rgba(255,255,255,.35)'; ctx.fillRect(16, 16, W - 32, 6);
  });
}

export function glassCandyTexture() {
  return canvasTex(128, 128, (ctx, W, H) => {
    ctx.clearRect(0, 0, W, H);
    const g = ctx.createLinearGradient(0, 0, W, 0);
    g.addColorStop(0, '#6f7cff'); g.addColorStop(0.45, '#b7a2ff'); g.addColorStop(1, '#5a66ea');
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = 'rgba(255,255,255,.55)';
    for (let i = 0; i < 9; i++) { ctx.beginPath(); ctx.arc(rr(10, W - 10, mulberry32(i + 2)), rr(10, H - 10, mulberry32(i + 5)), rr(2, 5, mulberry32(i + 9)), 0, TAU); ctx.fill(); }
  });
}

export function cloudTexture() {
  return canvasTex(512, 256, (ctx, W, H) => {
    ctx.clearRect(0, 0, W, H);
    const rng = mulberry32(982);
    for (let k = 0; k < 4; k++) {
      const baseY = 80 + k * 38;
      for (let i = 0; i < 7; i++) {
        const x = rng() * W, rw = rr(60, 140, rng), rh = rr(16, 34, rng);
        const g = ctx.createLinearGradient(0, baseY - rh, 0, baseY + rh);
        g.addColorStop(0, 'rgba(255,235,225,.85)'); g.addColorStop(1, 'rgba(206,150,205,.3)');
        ctx.fillStyle = g; ctx.beginPath(); ctx.ellipse(x, baseY, rw, rh, 0, 0, TAU); ctx.fill();
      }
    }
  });
}
