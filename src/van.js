import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { ROAD_Y } from './config.js';
import {
  box, cylinder, plane, outlineMesh, toon, std, basic, mulberry32, rr, TAU, clamp, lerp, smoothstep,
  glowSprite, groundGlow, canvasTex, roundRect,
} from './utils.js';
import { FONT_JP, FONT_DISPLAY, mirrorTexture } from './textures.js';

function rboxGeo(w, h, d, r, seg = 3) {
  return new RoundedBoxGeometry(w, h, d, seg, r);
}
function rbox(parent, w, h, d, r, mat, x, y, z, opts = {}) {
  const m = new THREE.Mesh(rboxGeo(w, h, d, Math.min(r, w / 2 - 0.001, h / 2 - 0.001, d / 2 - 0.001), opts.seg ?? 3), mat);
  m.position.set(x, y, z);
  if (opts.rx) m.rotation.x = opts.rx;
  if (opts.ry) m.rotation.y = opts.ry;
  if (opts.rz) m.rotation.z = opts.rz;
  m.castShadow = opts.cast ?? true; m.receiveShadow = opts.receive ?? true;
  parent.add(m);
  if (opts.outline) outlineMesh(m, typeof opts.outline === 'number' ? opts.outline : 0.024);
  return m;
}
function cbox(parent, w, h, d, mat, x, y, z, opts = {}) {
  return box(parent, w, h, d, mat, x, y, z, opts);
}

export function buildVan(scene) {
  const van = new THREE.Group();
  van.name = 'retroVan';
  van.position.set(6.42, ROAD_Y, 5.04);
  van.rotation.y = Math.PI + 0.035;
  scene.add(van);

  // ---- palette ---------------------------------------------------------------
  const yellow = toon(0xf2ad32, { soft: true });
  const yellowDark = toon(0xd58d25, { soft: true });
  const cream = toon(0xfff1d9, { soft: true });
  const creamDark = toon(0xe6d2b4, { soft: true });
  const dark = toon(0x3a303c, { soft: true });
  const tireMat = toon(0x2c2733, { soft: true });
  const whitewall = toon(0xf6efe2, { soft: true });
  const chrome = std(0xf1e8dc, { metalness: 0.88, roughness: 0.18, emissive: 0x3b2a1c, emissiveIntensity: 0.18 });
  const chromeDark = std(0x9a949f, { metalness: 0.8, roughness: 0.25 });
  const seatPink = toon(0xdf7f8d, { soft: true });
  const seatMint = toon(0x7eaaa2, { soft: true });
  const seatTrim = toon(0xffead4, { soft: true });
  const floorMat = toon(0x8a6c61, { soft: true });
  const dashBrown = toon(0x5a4249, { soft: true });
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0xc4e4ff, roughness: 0.04, metalness: 0.0, transparent: true, opacity: 0.15,
    side: THREE.DoubleSide, depthWrite: false, clearcoat: 1.0, clearcoatRoughness: 0.04,
  });
  const glassShine = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.1, depthWrite: false, side: THREE.DoubleSide, toneMapped: false });

  // ---- lower body ------------------------------------------------------------
  rbox(van, 2.72, 0.62, 0.86, 0.15, yellow, 0, 0.55, 0, { outline: 0.03, seg: 4 });
  // subtly darker sill / rocker
  rbox(van, 2.55, 0.1, 0.885, 0.045, yellowDark, 0, 0.305, 0, { outline: 0.018 });
  // cream + chrome beltline
  for (const sz of [-1, 1]) {
    cbox(van, 2.62, 0.05, 0.025, chrome, 0, 0.895, sz * 0.428, { outline: 0.014 });
    cbox(van, 2.5, 0.055, 0.018, cream, 0, 0.62, sz * 0.432, {});
  }
  // front & rear cream belt strips
  cbox(van, 0.025, 0.05, 0.8, chrome, 1.36, 0.895, 0, { outline: 0.014 });
  cbox(van, 0.025, 0.05, 0.8, chrome, -1.36, 0.895, 0, { outline: 0.014 });

  // ---- roof & upper frame ----------------------------------------------------
  rbox(van, 2.6, 0.16, 0.84, 0.075, cream, 0, 1.44, 0, { outline: 0.028, seg: 4 });
  // little roof ribs
  for (const rx of [-0.68, 0, 0.68]) rbox(van, 0.055, 0.026, 0.92, 0.012, creamDark, rx, 1.52, 0, { outline: 0.012, cast: false });

  // side pillars (cream upper cabin frame)
  const pillarZ = 0.41;
  const pillarH = 0.52, pillarY = 1.12;
  const pillarsX = [[1.18, 1.32], [0.34, 0.43], [-0.47, -0.38], [-1.33, -1.13]];
  for (const sz of [-1, 1]) {
    for (const [x0, x1] of pillarsX) {
      cbox(van, x1 - x0, pillarH, 0.065, cream, (x0 + x1) / 2, pillarY, sz * pillarZ, { outline: 0.02 });
    }
    // sill trim beneath the glazing
    cbox(van, 2.62, 0.055, 0.075, cream, 0, 0.895, sz * pillarZ, { outline: 0.018 });
  }
  // roof-side cant rails (cream, slightly overhanging)
  for (const sz of [-1, 1]) cbox(van, 2.6, 0.075, 0.09, cream, 0, 1.34, sz * 0.402, { outline: 0.02 });

  // side windows: front door / middle / rear
  const sideWins = [
    { x0: 0.43, x1: 1.18, split: 0.96 },
    { x0: -0.38, x1: 0.34, split: null },
    { x0: -1.13, x1: -0.47, split: null },
  ];
  for (const sz of [-1, 1]) {
    for (const wdef of sideWins) {
      const w = wdef.x1 - wdef.x0, cx = (wdef.x0 + wdef.x1) / 2;
      const gl = plane(van, w, 0.425, glassMat, cx, 1.14, sz * 0.418);
      if (sz < 0) gl.rotation.y = Math.PI;
      gl.renderOrder = 5;
      // subtle diagonal glass sheen
      const sheen = plane(van, 0.09, 0.46, glassShine, cx - w * 0.18, 1.14, sz * 0.422, { rz: -0.5 });
      if (sz < 0) sheen.rotation.y = Math.PI;
      sheen.renderOrder = 6;
      if (wdef.split !== null) {
        const sx = wdef.split;
        cbox(van, 0.03, 0.45, 0.045, dark, sx, 1.14, sz * 0.412, { outline: 0.01 });
      }
    }
    // door seams
    for (const sx of [0.27, -0.5]) cbox(van, 0.014, 0.47, 0.012, dark, sx, 0.585, sz * 0.435, { cast: false });
    // door handles
    rbox(van, 0.17, 0.032, 0.035, 0.014, chrome, 0.82, 0.815, sz * 0.45, { outline: 0.013 });
    rbox(van, 0.17, 0.032, 0.035, 0.014, chrome, 0.08, 0.815, sz * 0.45, { outline: 0.013 });
    // amber side marker on front fender
    const mk = new THREE.Mesh(new THREE.SphereGeometry(0.032, 8, 6), basic(0xff9f45, { toneMapped: false }));
    mk.scale.set(1.4, 0.7, 0.6); mk.position.set(1.12, 0.63, sz * 0.436); van.add(mk);
  }

  // front upper structure (split windshield!)
  cbox(van, 0.085, 0.54, 0.1, cream, 1.29, 1.12, 0.38, { outline: 0.022 });
  cbox(van, 0.085, 0.54, 0.1, cream, 1.29, 1.12, -0.38, { outline: 0.022 });
  cbox(van, 0.085, 0.085, 0.86, cream, 1.29, 1.355, 0, { outline: 0.022 });
  cbox(van, 0.075, 0.08, 0.82, cream, 1.32, 0.9, 0, { outline: 0.018 });
  cbox(van, 0.075, 0.47, 0.06, cream, 1.3, 1.13, 0, { outline: 0.018 });
  for (const sz of [-1, 1]) {
    const gl = plane(van, 0.3, 0.4, glassMat, 1.326, 1.13, sz * 0.18, { ry: Math.PI / 2 });
    gl.renderOrder = 5;
    const sheen = plane(van, 0.065, 0.43, glassShine, 1.33, 1.13, sz * 0.2, { ry: Math.PI / 2, rx: 0.55 });
    sheen.renderOrder = 6;
  }
  // wipers
  for (const sz of [-1, 1]) cbox(van, 0.016, 0.014, 0.27, dark, 1.338, 0.955, sz * 0.16, { rx: sz * 0.16, rz: -0.06 });

  // rear upper structure with a single big hatch window
  cbox(van, 0.085, 0.54, 0.1, cream, -1.29, 1.12, 0.38, { outline: 0.022 });
  cbox(van, 0.085, 0.54, 0.1, cream, -1.29, 1.12, -0.38, { outline: 0.022 });
  cbox(van, 0.085, 0.085, 0.86, cream, -1.29, 1.355, 0, { outline: 0.022 });
  cbox(van, 0.075, 0.08, 0.82, cream, -1.32, 0.9, 0, { outline: 0.018 });
  {
    const gl = plane(van, 0.67, 0.39, glassMat, -1.327, 1.13, 0, { ry: -Math.PI / 2 });
    gl.renderOrder = 5;
    const sheen = plane(van, 0.075, 0.43, glassShine, -1.332, 1.13, 0.16, { ry: -Math.PI / 2, rx: -0.5 });
    sheen.renderOrder = 6;
  }

  // ---- interior --------------------------------------------------------------
  // floor + rubber mat + little carpet runner
  cbox(van, 2.54, 0.025, 0.78, floorMat, 0, 0.868, 0, { cast: false, receive: true });
  cbox(van, 1.1, 0.012, 0.3, toon(0xc7a397, { soft: true }), -0.05, 0.886, 0, { cast: false, receive: false });
  // interior side sills (dark warm trim)
  for (const sz of [-1, 1]) cbox(van, 2.56, 0.045, 0.03, toon(0x6e514c, { soft: true }), 0, 0.885, sz * 0.392, { cast: false });
  // inner ceiling
  cbox(van, 2.36, 0.022, 0.74, toon(0xf5e3c8, { soft: true }), 0, 1.352, 0, { cast: false, receive: true });
  // ceiling lamp
  const lampDome = new THREE.Mesh(new THREE.SphereGeometry(0.06, 10, 6, 0, TAU, 0, Math.PI / 2), basic(0xffe7b6, { toneMapped: false }));
  lampDome.scale.set(1.5, 0.5, 1); lampDome.rotation.x = Math.PI; lampDome.position.set(-0.05, 1.343, 0); van.add(lampDome);

  // front seats (driver on +Z = left-hand drive, passenger on -Z)
  function frontSeat(z, col) {
    const g = new THREE.Group(); g.position.set(0, 0, z); van.add(g);
    cbox(g, 0.3, 0.07, 0.24, dark, 0.46, 0.905, 0, { cast: false });
    rbox(g, 0.34, 0.115, 0.3, 0.048, col, 0.47, 0.955, 0, { outline: 0.018 });
    rbox(g, 0.115, 0.42, 0.3, 0.048, col, 0.31, 1.13, 0, { rz: 0.14, outline: 0.018 });
    // cream headrest cover
    rbox(g, 0.125, 0.085, 0.306, 0.038, seatTrim, 0.335, 1.29, 0, { rz: 0.14, outline: 0.014 });
    rbox(g, 0.132, 0.035, 0.31, 0.02, seatTrim, 0.32, 1.13, 0, { rz: 0.14, cast: false });
    return g;
  }
  frontSeat(0.215, seatPink);
  frontSeat(-0.215, seatPink);
  // rear bench
  cbox(van, 0.34, 0.08, 0.68, dark, -0.74, 0.905, 0, { cast: false });
  rbox(van, 0.4, 0.115, 0.69, 0.048, seatMint, -0.73, 0.958, 0, { outline: 0.018 });
  rbox(van, 0.115, 0.4, 0.69, 0.048, seatMint, -0.9, 1.12, 0, { rz: 0.13, outline: 0.018 });
  rbox(van, 0.125, 0.08, 0.696, 0.036, seatTrim, -0.875, 1.28, 0, { rz: 0.13, outline: 0.014 });
  // split line on rear bench
  cbox(van, 0.012, 0.35, 0.01, toon(0x5f8a84, { soft: true }), -0.885, 1.1, 0, { rz: 0.13, cast: false });

  // dashboard
  rbox(van, 0.25, 0.07, 0.78, 0.035, dashBrown, 1.13, 1.025, 0, { outline: 0.018 });
  cbox(van, 0.05, 0.17, 0.78, yellow, 1.185, 0.95, 0, { outline: 0.018 });
  // instrument binnacle (faces the driver, toward -X)
  const instMat = basic(0x2e2731, { toneMapped: true });
  const inst = plane(van, 0.26, 0.12, instMat, 1.155, 1.042, -0.215, { ry: -Math.PI / 2, rz: 0 });
  // gauges (driver side, left = -Z)
  for (const dz of [-0.06, 0.055]) {
    const dial = new THREE.Mesh(new THREE.CircleGeometry(0.036, 14), basic(0xfff2d8, { toneMapped: true }));
    dial.position.set(1.15, 1.045, -0.215 + dz); dial.rotation.y = -Math.PI / 2; van.add(dial);
    cbox(van, 0.004, 0.03, 0.006, basic(0x3a2a35), 1.147, 1.05, -0.215 + dz, { rz: 0.5, cast: false });
  }
  // glovebox seam + latch (passenger side, +Z)
  cbox(van, 0.012, 0.13, 0.012, toon(0x47363f, { soft: true }), 1.205, 0.945, 0.25, { cast: false });
  cbox(van, 0.12, 0.012, 0.012, toon(0x47363f, { soft: true }), 1.155, 1.005, 0.25, { ry: Math.PI / 2, cast: false });
  cbox(van, 0.045, 0.02, 0.03, chrome, 1.208, 0.985, 0.25, { cast: false });

  // steering wheel
  {
    const wheel = new THREE.Group();
    wheel.position.set(0.95, 1.1, -0.215);
    wheel.rotation.set(0, Math.PI / 2, -0.28);
    van.add(wheel);
    const rimMat = toon(0x4a3740, { soft: true });
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.118, 0.018, 7, 22), rimMat); wheel.add(rim);
    outlineMesh(rim, 0.014);
    // centre pad + 3 spokes
    const hub = cylinder(wheel, 0.04, 0.04, 0.035, 10, rimMat, 0, 0, 0, { rx: Math.PI / 2, outline: 0.014 });
    cbox(wheel, 0.21, 0.022, 0.018, rimMat, 0, 0, 0, { cast: false, outline: 0.01 });
    cbox(wheel, 0.16, 0.022, 0.018, rimMat, 0, -0.07, 0, { rz: 0.9, cast: false, outline: 0.01 });
    // horn ring
    const horn = new THREE.Mesh(new THREE.TorusGeometry(0.042, 0.008, 5, 14), chrome);
    horn.position.z = -0.022; wheel.add(horn);
    // column & stalks
    const col = cylinder(van, 0.034, 0.04, 0.28, 8, dashBrown, 1.06, 1.08, -0.215, { rz: Math.PI / 2 - 0.2, outline: 0.016 });
    cbox(van, 0.018, 0.018, 0.16, dark, 1.065, 1.075, -0.31, { ry: 0.5, cast: false });
    const stalk = cylinder(van, 0.012, 0.016, 0.17, 6, dark, 1.05, 1.07, -0.34, { rz: Math.PI / 2, cast: false });
  }
  // rear-view mirror & sun visors
  cbox(van, 0.022, 0.06, 0.2, dark, 1.22, 1.295, 0, { outline: 0.012 });
  cbox(van, 0.04, 0.035, 0.03, dark, 1.24, 1.335, 0, { cast: false });
  for (const sz of [-1, 1]) rbox(van, 0.02, 0.095, 0.28, 0.012, creamDark, 1.19, 1.31, sz * 0.2, { rz: 0.12, cast: false, outline: 0.012 });
  // tiny potted succulent on the dash (passenger side)
  cylinder(van, 0.032, 0.042, 0.06, 8, toon(0xc77b5d, { soft: true }), 1.125, 1.09, 0.15, { outline: 0.012 });
  for (let k = 0; k < 3; k++) {
    const leaf = new THREE.Mesh(new THREE.SphereGeometry(0.038, 7, 5), toon(0x6fa47a, { soft: true }));
    leaf.scale.set(0.7, 1.2, 0.7); leaf.position.set(1.125 + (k - 1) * 0.025, 1.14 + (k === 1 ? 0.025 : 0), 0.15 + (k - 1) * 0.028); leaf.rotation.z = (k - 1) * 0.45; van.add(leaf);
  }
  // wicker basket in the cargo bay
  rbox(van, 0.22, 0.2, 0.4, 0.04, toon(0xbf9164, { soft: true }), -1.15, 0.985, 0, { outline: 0.018 });
  for (const yy of [0.93, 1.01, 1.06]) cbox(van, 0.225, 0.014, 0.405, toon(0x98704e, { soft: true }), -1.15, yy, 0, { cast: false });

  // warm interior light (only really visible through the open glass)
  const innerLight = new THREE.PointLight(0xffc78f, 2.6, 2.2, 2.0);
  innerLight.position.set(0.0, 1.24, 0); van.add(innerLight);

  // ---- front details ---------------------------------------------------------
  // headlights
  const lensOff = new THREE.Color(0xdcc7a2), lensOn = new THREE.Color(0xffdf9a);
  const headMat = basic(0xdcc7a2, { toneMapped: false });
  const headGlows = [], headLights = [];
  for (const sz of [-1, 1]) {
    cylinder(van, 0.108, 0.108, 0.055, 16, chrome, 1.36, 0.7, sz * 0.285, { rz: Math.PI / 2, outline: 0.022 });
    const bezel = new THREE.Mesh(new THREE.TorusGeometry(0.098, 0.02, 7, 20), chrome);
    bezel.rotation.y = Math.PI / 2; bezel.position.set(1.392, 0.7, sz * 0.285); van.add(bezel);
    const lens = new THREE.Mesh(new THREE.CircleGeometry(0.084, 20), headMat);
    lens.rotation.y = Math.PI / 2; lens.position.set(1.393, 0.7, sz * 0.285); van.add(lens);
    // subtle inner reflector rings
    const r1 = new THREE.Mesh(new THREE.TorusGeometry(0.048, 0.006, 5, 16), basic(0xdcc49b, { toneMapped: false }));
    r1.rotation.y = Math.PI / 2; r1.position.set(1.396, 0.7, sz * 0.285); van.add(r1);
    const sp = glowSprite(0xffc56a, 0.5, 0.0); sp.position.set(1.43, 0.7, sz * 0.285); van.add(sp); headGlows.push(sp);
    const pl = new THREE.PointLight(0xffbf70, 0, 3.4, 2.0); pl.position.set(1.95, 0.65, sz * 0.26); van.add(pl); headLights.push(pl);
    // amber indicator below
    const ind = new THREE.Mesh(new THREE.SphereGeometry(0.046, 10, 7), basic(0xff9b43, { toneMapped: false }));
    ind.scale.set(0.55, 1, 1); ind.position.set(1.362, 0.565, sz * 0.32); van.add(ind); outlineMesh(ind, 0.016);
  }
  // front emblem (sakura badge) and chrome trim
  cylinder(van, 0.09, 0.09, 0.03, 18, chrome, 1.365, 0.71, 0, { rz: Math.PI / 2, outline: 0.02 });
  {
    const emblemTex = canvasTex(128, 128, (ctx, W, H) => {
      ctx.fillStyle = '#fff3dc'; ctx.beginPath(); ctx.arc(64, 64, 62, 0, TAU); ctx.fill();
      ctx.fillStyle = '#e8869f';
      for (let i = 0; i < 5; i++) { ctx.save(); ctx.translate(64, 64); ctx.rotate((i / 5) * TAU); ctx.beginPath(); ctx.ellipse(0, -26, 12, 24, 0, 0, TAU); ctx.fill(); ctx.restore(); }
      ctx.fillStyle = '#ffd05a'; ctx.beginPath(); ctx.arc(64, 64, 9, 0, TAU); ctx.fill();
    });
    const badge = new THREE.Mesh(new THREE.CircleGeometry(0.072, 20), new THREE.MeshBasicMaterial({ map: emblemTex, toneMapped: true }));
    badge.rotation.y = Math.PI / 2; badge.position.set(1.382, 0.71, 0); van.add(badge);
  }
  // small chrome V trim lines (retro face)
  for (const sz of [-1, 1]) cbox(van, 0.022, 0.026, 0.36, chrome, 1.368, 0.78, sz * 0.2, { ry: -sz * 0.38, cast: false });
  cbox(van, 0.026, 0.03, 0.7, chrome, 1.372, 0.79, 0, { cast: false });

  // front & rear bumpers
  for (const sx of [-1, 1]) {
    rbox(van, 0.13, 0.115, 1.0, 0.055, cream, sx * 1.42, 0.385, 0, { outline: 0.024 });
    for (const sz of [-1, 1]) rbox(van, 0.09, 0.2, 0.075, 0.032, chrome, sx * 1.47, 0.395, sz * 0.23, { outline: 0.02 });
    cbox(van, 0.135, 0.024, 0.86, chromeDark, sx * 1.42, 0.445, 0, {});
  }
  // license plates
  const plateTex = (txt) => canvasTex(512, 160, (ctx, W, H) => {
    ctx.fillStyle = '#f4f0dd'; roundRect(ctx, 0, 0, W, H, 14); ctx.fill();
    ctx.strokeStyle = '#436b5a'; ctx.lineWidth = 8; roundRect(ctx, 6, 6, W - 12, H - 12, 10); ctx.stroke();
    ctx.fillStyle = '#345a4c'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.font = '800 38px ' + FONT_JP; ctx.fillText('桜ヶ浜 500', W / 2, 40);
    ctx.font = '900 84px ' + FONT_JP; ctx.fillText(txt, W / 2, 108);
  });
  const fp = plane(van, 0.4, 0.125, new THREE.MeshBasicMaterial({ map: plateTex('さ 12-34'), toneMapped: true }), 1.491, 0.39, 0, { ry: Math.PI / 2 });
  fp.renderOrder = 2;
  const rp = plane(van, 0.4, 0.125, new THREE.MeshBasicMaterial({ map: plateTex('さ 12-34'), toneMapped: true }), -1.442, 0.5, 0.02, { ry: -Math.PI / 2 });

  // side mirrors
  for (const sz of [-1, 1]) {
    const mg = new THREE.Group(); mg.position.set(1.24, 1.02, sz * 0.5); van.add(mg);
    cylinder(mg, 0.014, 0.014, 0.12, 6, chrome, 0, -0.03, -sz * 0.04, { rz: 0.5, rx: 0, cast: false });
    const shell = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, 0.04, 16), chrome);
    shell.rotation.z = Math.PI / 2; shell.position.set(0, 0.02, 0); mg.add(shell); outlineMesh(shell, 0.018);
    const face = new THREE.Mesh(new THREE.CircleGeometry(0.062, 18), new THREE.MeshBasicMaterial({ map: mirrorTexture(), toneMapped: false }));
    face.position.set(-0.022, 0.02, 0); face.rotation.y = -Math.PI / 2; mg.add(face);
  }

  // ---- wheels ----------------------------------------------------------------
  const wheels = [];
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    const x = sx * 0.86, z = sz * 0.45;
    const wheel = new THREE.Group(); wheel.position.set(x, 0.245, z); van.add(wheel);
    const tire = new THREE.Mesh(new THREE.CylinderGeometry(0.238, 0.238, 0.155, 22), tireMat);
    tire.rotation.x = Math.PI / 2; tire.castShadow = true; tire.receiveShadow = true; wheel.add(tire); outlineMesh(tire, 0.024);
    // whitewall + hubcap on the outer face
    const outer = sz * 0.08;
    const ww = new THREE.Mesh(new THREE.TorusGeometry(0.158, 0.021, 7, 24), whitewall);
    ww.position.z = outer + 0.004; wheel.add(ww);
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.108, 0.112, 0.036, 18), chrome);
    cap.rotation.x = Math.PI / 2; cap.position.z = outer + 0.012; wheel.add(cap); outlineMesh(cap, 0.018);
    const boss = new THREE.Mesh(new THREE.SphereGeometry(0.045, 12, 8), chrome);
    boss.scale.z = 0.55; boss.position.z = outer + 0.045; wheel.add(boss);
    for (let k = 0; k < 5; k++) {
      const a = (k / 5) * TAU;
      const lug = new THREE.Mesh(new THREE.SphereGeometry(0.015, 6, 4), chromeDark);
      lug.position.set(Math.cos(a) * 0.07, Math.sin(a) * 0.07, outer + 0.035); wheel.add(lug);
    }
    // dark wheel arch on body
    const arch = new THREE.Mesh(new THREE.TorusGeometry(0.272, 0.03, 6, 18, Math.PI), toon(0x43333b, { soft: true }));
    arch.position.set(x, 0.245, sz * 0.434); van.add(arch);
    wheels.push(wheel);
  }

  // ---- rear details ----------------------------------------------------------
  const tailMat = basic(0x8e2730, { toneMapped: false });
  const tailR = 0x8e2730, tailOn = 0xff4f5c;
  for (const sz of [-1, 1]) {
    const bez = cylinder(van, 0.07, 0.07, 0.035, 14, chrome, -1.365, 0.68, sz * 0.29, { rz: Math.PI / 2, outline: 0.018 });
    const tl = new THREE.Mesh(new THREE.CircleGeometry(0.052, 16), tailMat);
    tl.rotation.y = -Math.PI / 2; tl.position.set(-1.386, 0.68, sz * 0.29); van.add(tl);
  }
  // engine hatch vents
  for (let i = 0; i < 4; i++) cbox(van, 0.016, 0.022, 0.42, dark, -1.364, 0.56 + i * 0.045, 0, { cast: false });
  // rear hatch handle & emblem
  cbox(van, 0.035, 0.04, 0.24, chrome, -1.36, 0.86, 0, { outline: 0.013 });
  cylinder(van, 0.07, 0.07, 0.03, 16, chrome, -1.365, 0.76, 0, { rz: Math.PI / 2, outline: 0.018 });

  // ---- roof rack + retro luggage --------------------------------------------
  {
    const rackMat = toon(0x4b4454, { soft: true });
    for (const sz of [-1, 1]) {
      cylinder(van, 0.022, 0.022, 2.1, 7, rackMat, 0, 1.585, sz * 0.27, { rz: Math.PI / 2, outline: 0.012 });
      for (const lx of [-0.82, 0.82]) cylinder(van, 0.02, 0.02, 0.075, 6, rackMat, lx, 1.555, sz * 0.27, { outline: 0.01 });
    }
    for (const lx of [-0.82, -0.28, 0.28, 0.82]) cylinder(van, 0.017, 0.017, 0.64, 6, rackMat, lx, 1.588, 0, { rx: Math.PI / 2, outline: 0.01 });
    // vintage suitcase
    const suitMat = toon(0x76a8a2, { soft: true });
    rbox(van, 0.62, 0.2, 0.36, 0.05, suitMat, 0.3, 1.69, 0, { outline: 0.022 });
    for (const sx of [-0.16, 0.16]) cbox(van, 0.05, 0.215, 0.375, toon(0x9a6c4e, { soft: true }), 0.3 + sx, 1.69, 0, { outline: 0.012 });
    cbox(van, 0.18, 0.035, 0.03, toon(0x9a6c4e, { soft: true }), 0.3, 1.81, 0, { outline: 0.012 });
    // rolled picnic blanket
    const rollMat = toon(0xe28ea3, { soft: true });
    const roll = new THREE.Mesh(new THREE.CylinderGeometry(0.082, 0.082, 0.56, 14), rollMat);
    roll.rotation.x = Math.PI / 2; roll.position.set(-0.42, 1.672, 0); roll.castShadow = true; van.add(roll); outlineMesh(roll, 0.022);
    for (const sz of [-0.18, 0.18]) {
      const strap = new THREE.Mesh(new THREE.TorusGeometry(0.085, 0.014, 5, 16), toon(0xfff0dc, { soft: true }));
      strap.rotation.x = 0; strap.rotation.y = 0; strap.position.set(-0.42, 1.672, sz); van.add(strap);
      strap.rotation.x = 0; strap.rotation.z = 0;
    }
    // little tied bundle at the back of the rack
    const bundle = new THREE.Mesh(new THREE.SphereGeometry(0.14, 10, 7), toon(0xd8c19a, { soft: true }));
    bundle.scale.set(1.0, 0.62, 0.86); bundle.position.set(-0.82, 1.63, 0.04); bundle.castShadow = true; van.add(bundle); outlineMesh(bundle, 0.02);
  }

  // ---- light pool ahead of the van -------------------------------------------
  const beamGlow = groundGlow(scene, 0xffc27a, 2.4, 1.25, 6.42 - 2.0, ROAD_Y + 0.016, 5.0, 0.0);
  beamGlow.rotation.z = 0.03;

  // parking line under the van? small chalk marks maybe skip
  let lastDusk = -1;
  function update(time, dt, env = {}) {
    const dusk = env.dusk ?? 1;
    // headlights warm up a little after the street lamps (the "lights gradually turn on" beat)
    const k = smoothstep(0.28, 1.0, dusk);
    const flicker = 0.94 + 0.06 * Math.sin(time * 9.0) * (k < 0.99 ? 1 : 0);
    headMat.color.copy(lensOff).lerp(lensOn, k * flicker);
    for (const sp of headGlows) sp.material.opacity = 0.5 * k;
    for (const l of headLights) l.intensity = 4.2 * k;
    beamGlow.material.opacity = 0.24 * k;
    // tail lamps glow softly at dusk
    tailMat.color.setHex(tailR).lerp(new THREE.Color(tailOn), 0.45 + 0.35 * k);
    innerLight.intensity = 2.2 + 0.8 * k;
    // the parked van has a barely noticeable idle rock (keeps it feeling toy-like)
    van.position.y = ROAD_Y + Math.sin(time * 1.6) * 0.0015;
  }

  return { van, update };
}
