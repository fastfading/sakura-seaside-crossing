import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { RF_POS, RAIL_TOP_Y, PORTAL_X, PALETTE } from './config.js';
import {
  box, cylinder, plane, outlineMesh, toon, std, basic, mulberry32, rr, TAU, clamp, lerp, smoothstep,
  glowSprite, canvasTex, roundRect, getOutlineMat, UNIT_BOX,
} from './utils.js';
import { ledTexture, stripeTexture, FONT_JP, FONT_DISPLAY, FONT_SERIF } from './textures.js';

export function buildTrain(scene, rf) {
  // World-space clipping planes so the train glides out of / into the tunnel mouths.
  const cosR = Math.cos(rf.rotation.y), sinR = Math.sin(rf.rotation.y);
  const u = new THREE.Vector3(cosR, 0, -sinR); // local +X in world
  const proj = u.dot(RF_POS);
  const clipPlanes = [
    new THREE.Plane(u.clone(), PORTAL_X - proj),
    new THREE.Plane(u.clone().negate(), PORTAL_X + proj),
  ];

  const trainRoot = new THREE.Group();
  trainRoot.name = 'train';
  rf.add(trainRoot);

  const R = RAIL_TOP_Y + 0.225; // wheel centre height
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0xd4ebff, roughness: 0.04, metalness: 0.0, transparent: true, opacity: 0.125,
    side: THREE.DoubleSide, depthWrite: false, clearcoat: 1.0, clearcoatRoughness: 0.04,
  });
  const headMat = basic(0xffe6b0, { toneMapped: false });
  const headOn = new THREE.Color(0xfff2c8), headOff = new THREE.Color(0x9f917c);
  const tailMat = basic(0xff4d58, { toneMapped: false });
  const roofMat = toon(0xe5dccf, { soft: true });
  const cream = toon(0xf9ecda, { soft: true });
  const creamLight = toon(0xfff4e2, { soft: true });
  const creamDark = toon(0xe2d1ba, { soft: true });
  const roseStripe = toon(0xc86f80, { soft: true });
  const maroon = toon(0x7d4450, { soft: true });
  const goldStripe = toon(0xecc47f, { soft: true });
  const dark = toon(0x403844, { soft: true });
  const darkSteel = toon(0x4c4757, { soft: true });
  const steel = std(0xb9b4c0, { metalness: 0.85, roughness: 0.24 });
  const chrome = std(0xf1ebe2, { metalness: 0.9, roughness: 0.16, emissive: 0x2c2218, emissiveIntensity: 0.15 });
  const floorMat = toon(0x8f776d, { soft: true });
  const interiorWall = toon(0xf2e0c7, { soft: true });
  const seatRose = toon(0xcf7b88, { soft: true });
  const seatTeal = toon(0x7ea79e, { soft: true });
  const seatTrim = toon(0xfff0db, { soft: true });
  const deskMat = toon(0x4d4453, { soft: true });
  const deskTop = toon(0x5d5262, { soft: true });
  const driverSeatMat = toon(0x586b83, { soft: true });
  const ivory = toon(0xfff3df, { soft: true });
  const strapMat = toon(0x4f958d, { soft: true });
  const lampStrip = basic(0xffeec0, { toneMapped: false });
  const gaugeMat = basic(0xffd684, { toneMapped: false });
  const screenMat = basic(0x8de5d6, { toneMapped: false });

  // local helpers with clipping-aware outlines
  function tbox(parent, w, h, d, mat, x, y, z, opts = {}) {
    const m = box(parent, w, h, d, mat, x, y, z, { ...opts, clip: opts.outline ? clipPlanes : null, outlineColor: opts.outlineColor ?? PALETTE.ink });
    return m;
  }
  function tcyl(parent, rt, rb, h, seg, mat, x, y, z, opts = {}) {
    return cylinder(parent, rt, rb, h, seg, mat, x, y, z, { ...opts, clip: opts.outline ? clipPlanes : null });
  }
  function trbox(parent, w, h, d, r, mat, x, y, z, opts = {}) {
    const m = new THREE.Mesh(new RoundedBoxGeometry(w, h, d, opts.seg ?? 3, Math.min(r, w / 2 - .001, h / 2 - .001, d / 2 - .001)), mat);
    m.position.set(x, y, z);
    if (opts.rx) m.rotation.x = opts.rx;
    if (opts.ry) m.rotation.y = opts.ry;
    if (opts.rz) m.rotation.z = opts.rz;
    m.castShadow = opts.cast ?? true; m.receiveShadow = opts.receive ?? true;
    parent.add(m);
    if (opts.outline) outlineMesh(m, typeof opts.outline === 'number' ? opts.outline : 0.02, PALETTE.ink, clipPlanes);
    return m;
  }

  // Window / pillar layout across one car side (rear -> front), total = 4.50
  const parts = [
    { p: 0.13 }, { w: 0.30 }, { p: 0.10 }, { w: 0.46 }, { p: 0.10 }, { w: 0.63 }, { p: 0.10 }, { w: 0.63 },
    { p: 0.10 }, { w: 0.63 }, { p: 0.10 }, { w: 0.46 }, { p: 0.10 }, { w: 0.50 }, { p: 0.16 },
  ];
  const pillars = [], windows = [];
  {
    let x = -2.25;
    for (const pt of parts) {
      if (pt.p) pillars.push({ x0: x, x1: x + pt.p, c: x + pt.p / 2, w: pt.p });
      else windows.push({ x0: x, x1: x + pt.w, c: x + pt.w / 2, w: pt.w });
      x += pt.p || pt.w;
    }
  }
  const doorWindows = [windows[1], windows[5]];

  function logoTexture() {
    return canvasTex(768, 96, (ctx, W, H) => {
      ctx.clearRect(0, 0, W, H);
      // sakura mark
      ctx.save(); ctx.translate(58, 48); ctx.fillStyle = '#b35a72';
      for (let i = 0; i < 5; i++) { ctx.save(); ctx.rotate((i / 5) * TAU); ctx.beginPath(); ctx.ellipse(0, -22, 11, 21, 0, 0, TAU); ctx.fill(); ctx.restore(); }
      ctx.fillStyle = '#fff2dc'; ctx.beginPath(); ctx.arc(0, 0, 7, 0, TAU); ctx.fill(); ctx.restore();
      ctx.fillStyle = '#8e465a'; ctx.textBaseline = 'middle';
      ctx.font = '800 48px ' + FONT_SERIF; ctx.textAlign = 'left';
      ctx.fillText('さくら海岸線', 112, 48);
      ctx.font = '700 26px ' + FONT_DISPLAY; ctx.fillStyle = '#a25b6c';
      ctx.fillText('SAKURA COAST LINE', 436, 52);
      ctx.fillStyle = '#c98f58'; ctx.fillRect(112, 78, 570, 4);
    });
  }
  const logoMat = new THREE.MeshBasicMaterial({ map: logoTexture(), transparent: true, alphaTest: 0.08, toneMapped: true, side: THREE.DoubleSide });

  function destTexture(text, sub) { return ledTexture(text, '#ffd27a', sub, 512, 128); }

  // -----------------------------------------------------------------------------
  // One railcar (nose toward +X; rear car is rotated 180° when placed)
  // -----------------------------------------------------------------------------
  const glows = [];
  const cars = [];
  function buildCar(opts = {}) {
    const g = new THREE.Group();
    const rowXs = [0.84, 0.24, -0.36, -0.96];

    // ---- underframe, floor, hollow lower body ---------------------------------
    tbox(g, 4.34, 0.15, 1.04, darkSteel, 0, 0.555, 0, { outline: 0.022 });
    tbox(g, 4.38, 0.13, 1.22, creamDark, 0, 0.62, 0, { outline: 0.018 });
    tbox(g, 4.26, 0.02, 1.17, floorMat, 0, 0.688, 0, { cast: false, receive: true });
    // warm aisle runner
    tbox(g, 3.0, 0.012, 0.3, toon(0xb08f82, { soft: true }), 0.05, 0.702, 0, { cast: false, receive: false });

    // lower side walls (hollow interior!)
    for (const sz of [-1, 1]) {
      tbox(g, 4.32, 0.42, 0.085, cream, 0, 0.89, sz * 0.6575, { outline: 0.022 });
      // exterior waist stripes
      tbox(g, 4.25, 0.10, 0.014, roseStripe, 0, 0.735, sz * 0.705, { cast: false });
      tbox(g, 4.25, 0.018, 0.012, goldStripe, 0, 0.796, sz * 0.709, { cast: false });
      tbox(g, 4.27, 0.042, 0.016, maroon, 0, 0.663, sz * 0.704, { cast: false });
      // inner lining wall
      tbox(g, 4.16, 0.39, 0.025, interiorWall, 0, 0.89, sz * 0.603, { cast: false, receive: true });
      // dark rubber sill strip under the glass
      tbox(g, 4.24, 0.024, 0.022, dark, 0, 1.088, sz * 0.694, { cast: false });
    }
    // end lower walls + rounded corner pillars
    tbox(g, 0.085, 0.42, 1.24, cream, 2.185, 0.89, 0, { outline: 0.022 });
    tbox(g, 0.085, 0.42, 1.24, cream, -2.185, 0.89, 0, { outline: 0.022 });
    // wrap the waist stripes around the ends
    tbox(g, 0.014, 0.10, 0.98, roseStripe, 2.231, 0.735, 0, { cast: false });
    tbox(g, 0.012, 0.018, 0.98, goldStripe, 2.235, 0.796, 0, { cast: false });
    tbox(g, 0.014, 0.10, 0.98, roseStripe, -2.231, 0.735, 0, { cast: false });
    tbox(g, 0.012, 0.018, 0.98, goldStripe, -2.235, 0.796, 0, { cast: false });
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      tcyl(g, 0.086, 0.086, 0.425, 10, cream, sx * 2.155, 0.89, sz * 0.613, { outline: 0.02 });
      // rose stripe wrap on the corner post (thin band)
      tcyl(g, 0.089, 0.089, 0.10, 10, roseStripe, sx * 2.155, 0.735, sz * 0.613, {});
    }

    // ---- letterboard & roof ----------------------------------------------------
    tbox(g, 4.50, 0.25, 1.34, creamLight, 0, 1.745, 0, { outline: 0.024 });
    // rain gutters
    for (const sz of [-1, 1]) tbox(g, 4.4, 0.022, 0.03, dark, 0, 1.872, sz * 0.652, { cast: false });
    const roof = trbox(g, 4.54, 0.25, 1.34, 0.11, roofMat, 0, 1.99, 0, { outline: 0.026, seg: 4 });
    // roof-mounted AC units & vents
    for (const ax of [-1.05, 1.05]) {
      trbox(g, 0.9, 0.075, 0.72, 0.03, toon(0xdcd6cd, { soft: true }), ax, 2.148, 0, { outline: 0.016, seg: 2 });
      for (const dz of [-0.2, 0, 0.2]) tbox(g, 0.6, 0.012, 0.035, dark, ax, 2.19, dz, { cast: false });
    }
    trbox(g, 0.46, 0.04, 0.5, 0.02, toon(0xcfc7bd, { soft: true }), 0.0, 2.13, 0, { outline: 0.014, seg: 2 });
    for (const vx of [-0.42, 0.42]) {
      const vent = new THREE.Mesh(new THREE.SphereGeometry(0.085, 10, 6, 0, TAU, 0, Math.PI / 2), toon(0xb9b3b2, { soft: true }));
      vent.scale.y = 0.7; vent.position.set(vx, 2.115, 0.25); g.add(vent);
    }

    // ---- side windows, pillars, doors ------------------------------------------
    for (const sz of [-1, 1]) {
      // pillars
      for (const p of pillars) {
        tbox(g, p.w - 0.004, 0.55, 0.068, creamLight, p.c, 1.36, sz * 0.657, { outline: 0.018 });
      }
      // continuous glass panes per opening
      for (const w of windows) {
        const gl = plane(g, w.w - 0.008, 0.515, glassMat, w.c, 1.36, sz * 0.664);
        if (sz < 0) gl.rotation.y = Math.PI;
        gl.renderOrder = 8;
      }
      // dark top trim under the letterboard & little drip rail
      tbox(g, 4.26, 0.02, 0.02, dark, 0, 1.632, sz * 0.698, { cast: false });
      // door panels + seams (two doors per side)
      for (const w of doorWindows) {
        const dc = w.c, dw = w.w + 0.18;
        // slightly recessed door panel finish on the lower body
        tbox(g, dw, 0.40, 0.012, toon(0xf2e3ce, { soft: true }), dc, 0.89, sz * 0.706, { cast: false });
        // door seams
        for (const ex of [dc - dw / 2, dc + dw / 2]) {
          tbox(g, 0.016, 1.0, 0.012, dark, ex, 1.13, sz * 0.705, { cast: false });
        }
        tbox(g, dw, 0.016, 0.014, dark, dc, 1.675, sz * 0.705, { cast: false });
        // rose stripe on door panel
        tbox(g, dw - 0.02, 0.10, 0.012, roseStripe, dc, 0.735, sz * 0.713, { cast: false });
        // door open button
        const btn = new THREE.Mesh(new THREE.CircleGeometry(0.028, 10), basic(0xff8c6a, { toneMapped: false }));
        btn.position.set(dc + (sz > 0 ? 0.02 : 0.02), 1.02, sz * 0.715); if (sz < 0) btn.rotation.y = Math.PI; g.add(btn);
      }
      // small pink sakura pinstripe emblem near the ends
      // side logo on the letterboard
      const logo = plane(g, 0.96, 0.12, logoMat, -0.115, 1.747, sz * 0.677);
      if (sz < 0) logo.rotation.y = Math.PI;
    }

    // ---- rounded cab nose (+X) --------------------------------------------------
    // upper nose frame
    tbox(g, 0.11, 0.55, 0.17, creamLight, 2.19, 1.36, 0.575, { outline: 0.022 });
    tbox(g, 0.11, 0.55, 0.17, creamLight, 2.19, 1.36, -0.575, { outline: 0.022 });
    tbox(g, 0.11, 0.085, 1.34, creamLight, 2.19, 1.64, 0, { outline: 0.022 });
    tbox(g, 0.11, 0.075, 1.34, cream, 2.19, 1.085, 0, { outline: 0.02 });
    // rounded corners between side pillars and nose posts
    tcyl(g, 0.072, 0.072, 0.55, 10, creamLight, 2.155, 1.36, 0.63, { outline: 0.016 });
    tcyl(g, 0.072, 0.072, 0.55, 10, creamLight, 2.155, 1.36, -0.63, { outline: 0.016 });
    // windshield glass
    {
      const gl = plane(g, 0.97, 0.46, glassMat, 2.248, 1.36, 0, { ry: Math.PI / 2 });
      gl.renderOrder = 8;
      // rubber seal frame
      tbox(g, 0.014, 0.024, 0.995, dark, 2.253, 1.596, 0, { cast: false });
      tbox(g, 0.014, 0.024, 0.995, dark, 2.253, 1.123, 0, { cast: false });
      for (const sz of [-1, 1]) tbox(g, 0.014, 0.47, 0.024, dark, 2.253, 1.36, sz * 0.489, { cast: false });
      // wipers
      tbox(g, 0.014, 0.016, 0.34, dark, 2.264, 1.15, 0.22, { rx: -0.2, cast: false });
      tbox(g, 0.014, 0.016, 0.34, dark, 2.264, 1.15, -0.22, { rx: 0.2, cast: false });
      tbox(g, 0.016, 0.045, 0.045, dark, 2.264, 1.13, 0.32, { cast: false });
      tbox(g, 0.016, 0.045, 0.045, dark, 2.264, 1.13, -0.32, { cast: false });
    }
    // destination LED display
    tbox(g, 0.065, 0.25, 0.94, dark, 2.24, 1.747, 0, { outline: 0.02 });
    {
      const destMat = new THREE.MeshBasicMaterial({ map: destTexture(opts.dest ?? '桜ヶ浜', opts.destSub ?? '普通'), toneMapped: false });
      const dest = plane(g, 0.84, 0.195, destMat, 2.276, 1.747, 0, { ry: Math.PI / 2 });
    }
    // headlights & tail lamps on the nose
    for (const sz of [-1, 1]) {
      // headlight
      tcyl(g, 0.095, 0.095, 0.055, 16, chrome, 2.238, 0.925, sz * 0.415, { rz: Math.PI / 2, outline: 0.02 });
      const hb = new THREE.Mesh(new THREE.TorusGeometry(0.083, 0.015, 6, 20), chrome);
      hb.rotation.y = Math.PI / 2; hb.position.set(2.268, 0.925, sz * 0.415); g.add(hb);
      const hl = new THREE.Mesh(new THREE.CircleGeometry(0.074, 18), headMat);
      hl.rotation.y = Math.PI / 2; hl.position.set(2.271, 0.925, sz * 0.415); g.add(hl);
      // tail lamp (small, slightly inboard/below)
      tcyl(g, 0.058, 0.058, 0.04, 12, chrome, 2.236, 0.79, sz * 0.465, { rz: Math.PI / 2, outline: 0.016 });
      const tl = new THREE.Mesh(new THREE.CircleGeometry(0.044, 14), tailMat);
      tl.rotation.y = Math.PI / 2; tl.position.set(2.26, 0.79, sz * 0.465); g.add(tl);
      // amber marker
      const mk = new THREE.Mesh(new THREE.CircleGeometry(0.026, 10), basic(0xff9e50, { toneMapped: false }));
      mk.rotation.y = Math.PI / 2; mk.position.set(2.232, 0.84, sz * 0.33); g.add(mk);
    }
    // nose number plate
    {
      const numTex = canvasTex(512, 160, (ctx, W, H) => {
        ctx.fillStyle = '#f5efdf'; roundRect(ctx, 0, 0, W, H, 14); ctx.fill();
        ctx.strokeStyle = '#5c4a58'; ctx.lineWidth = 8; roundRect(ctx, 6, 6, W - 12, H - 12, 10); ctx.stroke();
        ctx.fillStyle = '#3e3344'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.font = '800 40px ' + FONT_JP; ctx.fillText('桜ヶ浜海岸線', W / 2, 44);
        ctx.font = '900 74px ' + FONT_DISPLAY; ctx.fillText(opts.number ?? 'キハ 1205', W / 2, 112);
      });
      const plate = plane(g, 0.37, 0.115, new THREE.MeshBasicMaterial({ map: numTex, toneMapped: true }), 2.235, 0.79, 0.0, { ry: Math.PI / 2 });
    }
    // chrome nose trim
    tbox(g, 0.02, 0.022, 0.88, chrome, 2.231, 0.865, 0, { cast: false });
    // front pilot / snowplough skirt + hazard chevrons + coupler
    trbox(g, 0.10, 0.30, 1.10, 0.045, darkSteel, 2.205, 0.47, 0, { outline: 0.022 });
    {
      const hz = new THREE.MeshBasicMaterial({ map: stripeTexture('#f2c545', '#2b2532', 6, true) });
      const hzPlane = plane(g, 0.95, 0.175, hz, 2.258, 0.49, 0, { ry: Math.PI / 2 });
    }
    tcyl(g, 0.055, 0.055, 0.22, 10, darkSteel, 2.33, 0.45, 0, { rz: Math.PI / 2, outline: 0.016 });
    const couplerHead = tbox(g, 0.1, 0.14, 0.18, darkSteel, 2.44, 0.45, 0, { outline: 0.018 });
    for (const sz of [-0.1, 0.1]) {
      const hose = tcyl(g, 0.022, 0.022, 0.3, 6, dark, 2.26, 0.42, sz, { rz: Math.PI / 2, cast: false });
    }
    // under-nose headlight glow sprites (visibility handled in update)
    for (const sz of [-1, 1]) {
      const sp = glowSprite(0xffd27a, 1.0, 0.0);
      sp.position.set(2.38, 0.925, sz * 0.415); g.add(sp);
      glows.push({ sp, localX: 2.38, car: g });
      // small red tail glows
      const tsp = glowSprite(0xff5c5c, 0.42, 0.35);
      tsp.position.set(2.31, 0.79, sz * 0.465); g.add(tsp);
      glows.push({ sp: tsp, localX: 2.31, car: g, tail: true });
    }

    // ---- inner end (-X): gangway door & small windows ---------------------------
    tbox(g, 0.10, 0.55, 1.34, creamLight, -2.19, 1.36, 0, { outline: 0.022 });
    tbox(g, 0.035, 0.95, 0.68, toon(0xe9d9c2, { soft: true }), -2.245, 1.14, 0, { outline: 0.018 });
    tbox(g, 0.02, 0.03, 0.72, dark, -2.268, 1.61, 0, { cast: false });
    for (const sz of [-1, 1]) {
      const gw = plane(g, 0.24, 0.30, glassMat, -2.266, 1.33, sz * 0.17, { ry: -Math.PI / 2 });
      gw.renderOrder = 8;
      tbox(g, 0.018, 0.34, 0.02, dark, -2.268, 1.33, sz * 0.02, { cast: false });
      tbox(g, 0.018, 0.34, 0.02, dark, -2.268, 1.33, sz * 0.32, { cast: false });
      tbox(g, 0.018, 0.02, 0.32, dark, -2.268, 1.49, sz * 0.17, { cast: false });
      tbox(g, 0.018, 0.02, 0.32, dark, -2.268, 1.17, sz * 0.17, { cast: false });
      // grab handle beside gangway door
      tcyl(g, 0.02, 0.02, 0.34, 8, chrome, -2.275, 1.12, sz * 0.41, { outline: 0.012 });
    }

    // ---- interior: floor-level fittings -----------------------------------------
    // ceiling light strips along the aisle (basic material = always glowing)
    for (const sz of [-1, 1]) tbox(g, 3.35, 0.015, 0.075, lampStrip, 0, 1.608, sz * 0.29, { cast: false, receive: false });
    // seat rows: 2 + 2 transverse seating
    rowXs.forEach((rx, ri) => {
      const seatMat = ri % 2 === 0 ? seatRose : seatTeal;
      for (const sz of [-1, 1]) {
        const z = sz * 0.4;
        tbox(g, 0.3, 0.16, 0.3, dark, rx + 0.03, 0.78, z, { cast: false });
        trbox(g, 0.40, 0.10, 0.46, 0.045, seatMat, rx, 0.945, z, { outline: 0.016 });
        trbox(g, 0.10, 0.40, 0.46, 0.045, seatMat, rx - 0.235, 1.165, z, { rz: 0.1, outline: 0.016 });
        trbox(g, 0.115, 0.082, 0.47, 0.03, seatTrim, rx - 0.265, 1.382, z, { rz: 0.1, outline: 0.014 });
        // armrest / side grab handle
        tbox(g, 0.018, 0.018, 0.08, chrome, rx + 0.02, 1.015, z + sz * 0.21, { cast: false });
      }
    });
    // little straw hat left on a seat (rear car only) — a quiet summer touch
    if (opts.hat) {
      const hat = new THREE.Group();
      hat.position.set(rowXs[1] - 0.02, 1.0, 0.4);
      hat.rotation.set(0.12, 0.3, -0.12);
      g.add(hat);
      const straw = toon(0xf0d28b, { soft: true });
      const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.19, 0.025, 18), straw);
      brim.castShadow = true; hat.add(brim); outlineMesh(brim, 0.016, PALETTE.ink, clipPlanes);
      const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.1, 0.085, 16), straw);
      crown.position.y = 0.055; crown.castShadow = true; hat.add(crown); outlineMesh(crown, 0.016, PALETTE.ink, clipPlanes);
      const ribbon = new THREE.Mesh(new THREE.CylinderGeometry(0.102, 0.103, 0.03, 16, 1, true), toon(0xc8586a, { soft: true }));
      ribbon.position.y = 0.025; hat.add(ribbon);
      const bow = new THREE.Mesh(new THREE.SphereGeometry(0.038, 8, 6), toon(0xc8586a, { soft: true }));
      bow.scale.set(1.2, 0.65, 0.5); bow.position.set(0, 0.03, 0.1); hat.add(bow);
    }

    // overhead hanging straps
    for (const sz of [-1, 1]) {
      const bar = tcyl(g, 0.017, 0.017, 2.35, 7, chrome, -0.12, 1.578, sz * 0.21, { rz: Math.PI / 2, cast: false });
      for (const sx of [-1.08, -0.7, -0.32, 0.06, 0.44, 0.82]) {
        tcyl(g, 0.008, 0.008, 0.1, 5, strapMat, sx, 1.528, sz * 0.21, { cast: false });
        const ring = new THREE.Mesh(new THREE.TorusGeometry(0.062, 0.015, 6, 16), strapMat);
        ring.position.set(sx, 1.432, sz * 0.21); ring.rotation.z = (sz > 0 ? 1 : -1) * 0.12;
        g.add(ring);
      }
    }
    // vertical chrome grab poles at doorways
    for (const [px, pz] of [[1.04, 0.54], [1.04, -0.54], [-1.17, 0.54], [-1.17, -0.54]]) {
      tcyl(g, 0.021, 0.021, 0.92, 8, chrome, px, 1.15, pz, { outline: 0.012 });
    }

    // ---- driver cab (at +X nose) ------------------------------------------------
    // driver seat on the left (-Z when facing +X)
    const cabZ = -0.235;
    {
      const dz = cabZ;
      tcyl(g, 0.065, 0.08, 0.28, 8, darkSteel, 1.64, 0.83, dz, { outline: 0.014 });
      trbox(g, 0.33, 0.095, 0.33, 0.04, driverSeatMat, 1.65, 0.97, dz, { outline: 0.016 });
      trbox(g, 0.09, 0.4, 0.33, 0.04, driverSeatMat, 1.5, 1.17, dz, { rz: 0.11, outline: 0.016 });
      trbox(g, 0.105, 0.075, 0.34, 0.028, seatTrim, 1.475, 1.385, dz, { rz: 0.11, outline: 0.012 });
    }
    // driver desk
    tbox(g, 0.16, 0.36, 1.08, deskMat, 2.08, 0.855, -0.02, { outline: 0.018 });
    tbox(g, 0.34, 0.065, 1.06, deskTop, 2.0, 1.055, -0.02, { rz: -0.2, outline: 0.016 });
    // instrument binnacle facing the driver (and visible from above / front)
    tbox(g, 0.07, 0.15, 0.34, dark, 2.055, 1.095, cabZ, { rz: -0.2, outline: 0.013 });
    for (const [gz, col] of [[-0.06, gaugeMat], [0.02, gaugeMat], [0.1, screenMat]]) {
      const dial = new THREE.Mesh(new THREE.CircleGeometry(gz === 0.1 ? 0.034 : 0.03, 12), col);
      dial.position.set(2.005, 1.135, cabZ + gz); dial.rotation.set(-0.2, -Math.PI / 2, 0, 'YXZ'); g.add(dial);
    }
    // top-of-desk glowing panels (catch the eye through the windshield)
    tbox(g, 0.17, 0.012, 0.20, basic(0x7fe0d1, { toneMapped: false }), 1.985, 1.1, 0.14, { rz: -0.2, cast: false });
    tbox(g, 0.10, 0.012, 0.11, basic(0xffd98a, { toneMapped: false }), 1.99, 1.1, -0.02, { rz: -0.2, cast: false });
    // master controller & brake handles
    tcyl(g, 0.026, 0.032, 0.16, 8, dark, 1.97, 1.13, -0.115, { rz: -0.35, outline: 0.012 });
    const knob = new THREE.Mesh(new THREE.SphereGeometry(0.043, 10, 8), toon(0xd8a95d, { soft: true }));
    knob.position.set(1.945, 1.205, -0.115); g.add(knob); outlineMesh(knob, 0.014, PALETTE.ink, clipPlanes);
    tcyl(g, 0.024, 0.03, 0.15, 8, dark, 1.97, 1.12, -0.02, { rz: -0.45, outline: 0.012 });
    // small cab side console + rear-view monitor
    trbox(g, 0.06, 0.2, 0.18, 0.02, dark, 2.07, 1.0, 0.38, { outline: 0.014 });
    const mon = plane(g, 0.14, 0.1, basic(0x8bdfd6, { toneMapped: false }), 2.036, 1.008, 0.38, { ry: -Math.PI / 2, rz: 0 });
    // partition grab rail & mirror
    tcyl(g, 0.02, 0.02, 0.9, 8, chrome, 1.44, 1.14, 0.5, { outline: 0.012 });
    tcyl(g, 0.02, 0.02, 0.9, 8, chrome, 1.44, 1.14, -0.5, { outline: 0.012 });
    tbox(g, 0.02, 0.06, 0.22, dark, 2.18, 1.53, 0, { outline: 0.012 });
    tbox(g, 0.07, 0.03, 0.36, cream, 2.12, 1.575, 0, { rz: -0.25, cast: false });

    // warm interior light for this car
    const inner = new THREE.PointLight(0xffd0a0, 3.4, 3.0, 2.0);
    inner.position.set(0, 1.38, 0);
    g.add(inner);

    // ---- bogies, wheels, underfloor equipment ----------------------------------
    for (const bx of [-1.36, 1.36]) {
      tbox(g, 1.08, 0.11, 0.76, darkSteel, bx, 0.41, 0, { outline: 0.018 });
      for (const sz of [-1, 1]) {
        tbox(g, 1.1, 0.14, 0.07, darkSteel, bx, 0.48, sz * 0.565, { outline: 0.016 });
        for (const dx of [-0.28, 0.28]) {
          // coil springs
          tcyl(g, 0.052, 0.052, 0.14, 8, std(0x797380, { metalness: 0.6, roughness: 0.35 }), bx + dx, 0.55, sz * 0.57, { outline: 0.014 });
          tcyl(g, 0.062, 0.062, 0.028, 8, darkSteel, bx + dx, 0.55, sz * 0.57, {});
        }
        for (const dx of [-0.4, 0.4]) {
          const w = new THREE.Mesh(new THREE.CylinderGeometry(0.222, 0.222, 0.075, 20), toon(0x3c3846, { soft: true }));
          w.rotation.x = Math.PI / 2; w.position.set(bx + dx, R, sz * 0.48); w.castShadow = true; g.add(w);
          outlineMesh(w, 0.018, PALETTE.ink, clipPlanes);
          // steel tyre tread highlight ring
          const tread = new THREE.Mesh(new THREE.TorusGeometry(0.188, 0.014, 5, 20), steel);
          tread.position.set(bx + dx, R, sz * 0.521); g.add(tread);
          const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.085, 0.085, 12), std(0x777280, { metalness: 0.65, roughness: 0.3 }));
          hub.rotation.x = Math.PI / 2; hub.position.set(bx + dx, R, sz * 0.485); g.add(hub);
          // brake shoe
          tbox(g, 0.06, 0.11, 0.05, dark, bx + dx + 0.17, R + 0.01, sz * 0.48, { cast: false });
        }
      }
    }
    // fuel tank, engine box & air tanks under the floor
    trbox(g, 1.08, 0.24, 0.62, 0.06, toon(0x5e5866, { soft: true }), -0.42, 0.41, 0.03, { outline: 0.018 });
    trbox(g, 0.82, 0.25, 0.68, 0.055, toon(0x696372, { soft: true }), 0.58, 0.41, -0.02, { outline: 0.018 });
    for (let k = 0; k < 4; k++) tbox(g, 0.55, 0.02, 0.012, dark, 0.58, 0.46 - k * 0.04, 0.325, { cast: false });
    for (const [sx, sz] of [[0.35, 0.355], [-0.55, -0.34]]) {
      tcyl(g, 0.10, 0.10, 0.72, 12, toon(0x88818f, { soft: true }), sx, 0.41, sz, { rz: Math.PI / 2, outline: 0.016 });
    }
    // small step under each door
    for (const w of doorWindows) tbox(g, 0.42, 0.035, 0.12, darkSteel, w.c, 0.5, 0.62, { outline: 0.014 });
    for (const w of doorWindows) tbox(g, 0.42, 0.035, 0.12, darkSteel, w.c, 0.5, -0.62, { outline: 0.014 });

    return g;
  }

  const frontCar = buildCar({ dest: '桜ヶ浜', destSub: '普通', number: 'キハ 1205', hat: false });
  frontCar.position.x = 2.39;
  trainRoot.add(frontCar);
  const rearCar = buildCar({ dest: '桜ヶ浜', destSub: '普通', number: 'キハ 1206', hat: true });
  rearCar.position.x = -2.39;
  rearCar.rotation.y = Math.PI;
  trainRoot.add(rearCar);
  cars.push({ g: frontCar, isFront: true }, { g: rearCar, isFront: false });

  // gangway bellows + coupling between the cars
  {
    const bell = trbox(trainRoot, 0.32, 0.98, 0.88, 0.07, toon(0x4b4653, { soft: true }), 0, 1.3, 0, { outline: 0.02, seg: 2 });
    for (let i = 0; i < 4; i++) tbox(trainRoot, 0.032, 0.99, 0.9, toon(0x5a5464, { soft: true }), -0.12 + i * 0.08, 1.3, 0, { cast: false });
    tbox(trainRoot, 0.44, 0.06, 0.72, darkSteel, 0, 0.64, 0, { outline: 0.018 });
    tcyl(trainRoot, 0.05, 0.05, 0.42, 8, darkSteel, 0, 0.5, 0.1, { rz: Math.PI / 2 });
    tcyl(trainRoot, 0.04, 0.04, 0.36, 7, darkSteel, 0, 0.5, -0.12, { rz: Math.PI / 2 });
  }
  // front headlight spot light (single, centered, attached to the leading car)
  const trainHeadLight = new THREE.PointLight(0xffd18a, 0, 5.5, 2.0);
  trainHeadLight.position.set(2.7, 0.95, 0);
  frontCar.add(trainHeadLight);

  // enable clipping on every train material
  const seen = new Set();
  trainRoot.traverse((o) => {
    if (!o.isMesh) return;
    const mats = Array.isArray(o.material) ? o.material : [o.material];
    for (const m of mats) {
      if (!m || seen.has(m) || m.isSpriteMaterial) continue;
      seen.add(m);
      if (m.clippingPlanes !== clipPlanes) {
        m.clippingPlanes = clipPlanes;
        m.clipShadows = true;
        m.needsUpdate = true;
      } else {
        m.clipShadows = true;
      }
    }
    if (o.castShadow === undefined) return;
  });
  // hulls use a dedicated outline material per thickness already created with clipPlanes

  let trainT = -12.26;
  trainRoot.visible = false;
  function update(time, dt, env = {}) {
    const active = !!env.trainActive;
    trainRoot.visible = active;
    if (env.trainT !== undefined) trainT = env.trainT;
    trainRoot.position.x = trainT;
    if (!active) return;
    const k = env.trainLight ?? 1;
    headMat.color.copy(headOff).lerp(headOn, k);
    trainHeadLight.intensity = 10.5 * k;
    // sprites: hide if their own world-local x lies outside the portals
    for (const gl of glows) {
      const carX = gl.car === frontCar ? 2.39 : -2.39;
      const dir = gl.car === frontCar ? 1 : -1; // rear car is rotated 180°
      const localX = trainT + carX + dir * gl.localX;
      const inside = localX > -PORTAL_X + 0.3 && localX < PORTAL_X - 0.3;
      gl.sp.visible = inside;
      if (!gl.tail) gl.sp.material.opacity = 0.86 * k;
    }
  }

  return { trainRoot, update, frontCar, rearCar, clipPlanes };
}
