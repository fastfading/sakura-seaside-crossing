import * as THREE from 'three';
import { PALETTE } from './config.js';
import {
  box, cylinder, plane, outlineMesh, toon, std, basic, mulberry32, rr, TAU, clamp, lerp, smoothstep,
  glowSprite, UNIT_BOX, canvasTex, roundRect,
} from './utils.js';
import {
  stripeTexture, crossingNamePlate, warningStickerTexture,
} from './textures.js';

function arrowTexture(dir = 'left') {
  return canvasTex(128, 64, (ctx, W, H) => {
    ctx.clearRect(0, 0, W, H);
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    if (dir === 'left') {
      ctx.moveTo(10, 32); ctx.lineTo(50, 8); ctx.lineTo(50, 23); ctx.lineTo(118, 23);
      ctx.lineTo(118, 41); ctx.lineTo(50, 41); ctx.lineTo(50, 56); ctx.closePath();
    } else {
      ctx.moveTo(118, 32); ctx.lineTo(78, 8); ctx.lineTo(78, 23); ctx.lineTo(10, 23);
      ctx.lineTo(10, 41); ctx.lineTo(78, 41); ctx.lineTo(78, 56); ctx.closePath();
    }
    ctx.fill();
  });
}

export function buildCrossing(scene, rf) {
  const yellow = toon(0xf3c63e, { soft: true });
  const yellowBright = toon(0xffd65a, { soft: true });
  const black = toon(0x2b2532, { soft: true });
  const blackSoft = toon(0x3a3341, { soft: true });
  const poleWhite = toon(0xd9d4d2, { soft: true });
  const steelDark = toon(0x4c4555, { soft: true });
  const steelLight = toon(0x8a858f, { soft: true });
  const concrete = toon(0xaaa2a5, { soft: true });

  const hazardMat = new THREE.MeshBasicMaterial({ map: stripeTexture('#f4c63e', '#2b2532', 6, true) });

  // ---------------------------------------------------------------------------
  // Alternating red warning lamp materials + glow sprites
  // ---------------------------------------------------------------------------
  const WARN_OFF = 0x5c1a27, WARN_ON = 0xff3d4e;
  const lampMats = [0, 1].map(() => new THREE.MeshBasicMaterial({ color: WARN_OFF, toneMapped: false }));
  const alarmGlows = [[], []];
  const tipMat = new THREE.MeshBasicMaterial({ color: WARN_OFF, toneMapped: false });
  const tipGlows = [];

  function buildAlarmPost(x, z) {
    const g = new THREE.Group();
    g.position.set(x, 0, z);
    rf.add(g);

    // concrete footing
    cylinder(g, 0.24, 0.27, 0.18, 14, concrete, 0, 0.09, 0, { outline: 0.02 });
    box(g, 0.5, 0.06, 0.5, toon(0xbdb5b4, { soft: true }), 0, 0.03, 0, { outline: 0.018 });

    // banded yellow/black lower pole
    const bandH = 0.215, bandR = 0.082;
    for (let i = 0; i < 7; i++) {
      cylinder(g, bandR, bandR + 0.003, bandH, 12, i % 2 === 0 ? yellow : black, 0, 0.19 + bandH * (i + 0.5), 0, { outline: i % 2 === 0 ? 0.017 : 0 });
    }
    // upper pale pole
    cylinder(g, 0.058, 0.075, 2.15, 12, poleWhite, 0, 1.72 + 1.075, 0, { outline: 0.018 });
    // collar between the two sections
    cylinder(g, 0.105, 0.105, 0.07, 12, steelDark, 0, 1.72, 0, { outline: 0.014 });
    // finial
    const fin = new THREE.Mesh(new THREE.SphereGeometry(0.095, 12, 9), yellow);
    fin.position.set(0, 3.91, 0); g.add(fin); outlineMesh(fin, 0.02);
    cylinder(g, 0.045, 0.07, 0.12, 10, yellow, 0, 3.83, 0, {});

    // small junction box + conduit on the pole
    box(g, 0.21, 0.30, 0.15, toon(0x8f9998, { soft: true }), 0.0, 0.9, 0.13, { outline: 0.016 });
    cylinder(g, 0.026, 0.026, 0.36, 7, toon(0x725e5e), 0.06, 0.58, 0.11, {});
    box(g, 0.13, 0.025, 0.02, basic(0xf5efe2), 0, 0.92, 0.21, { cast: false });

    // ---- lamp housing (axis across the road, along local Z) ----
    const lampY = 2.56;
    box(g, 1.0, 0.33, 0.2, blackSoft, 0, lampY, 0, { outline: 0.028 });
    box(g, 1.08, 0.06, 0.24, toon(0x4b4452, { soft: true }), 0, lampY + 0.18, 0, { outline: 0.02 });
    for (let i = 0; i < 2; i++) {
      const lx = i === 0 ? -0.26 : 0.26;
      // cylindrical lamp barrel
      cylinder(g, 0.155, 0.155, 0.25, 16, black, lx, lampY, 0, { rx: Math.PI / 2, outline: 0.022 });
      // rim rings on both faces
      for (const side of [-1, 1]) {
        const rim = new THREE.Mesh(new THREE.TorusGeometry(0.13, 0.02, 6, 20), steelDark);
        rim.position.set(lx, lampY, side * 0.13); g.add(rim);
        // glowing red lens
        const lens = new THREE.Mesh(new THREE.CircleGeometry(0.112, 20), lampMats[i]);
        lens.position.set(lx, lampY, side * 0.131);
        if (side < 0) lens.rotation.y = Math.PI;
        g.add(lens);
        // subtle glass highlight arc
        const hi = new THREE.Mesh(new THREE.RingGeometry(0.065, 0.082, 12, 1, Math.PI * 0.95, Math.PI * 0.55), new THREE.MeshBasicMaterial({ color: 0xffd7d2, transparent: true, opacity: 0.55, depthWrite: false }));
        hi.position.set(lx, lampY, side * 0.135); if (side < 0) hi.rotation.y = Math.PI; g.add(hi);
        // black visor hood over the top half, projecting forward
        const hood = new THREE.Mesh(
          new THREE.CylinderGeometry(0.185, 0.158, 0.21, 16, 1, true, Math.PI * 0.5, Math.PI * 1.02),
          new THREE.MeshToonMaterial({ color: 0x2a2431, side: THREE.DoubleSide, gradientMap: black.gradientMap })
        );
        hood.rotation.x = Math.PI / 2;
        hood.position.set(lx, lampY + 0.015, side * 0.255);
        hood.castShadow = true; g.add(hood);
        const hoodHull = new THREE.Mesh(hood.geometry, black);
        // rim of the hood
        const rimHood = new THREE.Mesh(new THREE.TorusGeometry(0.176, 0.014, 5, 20, Math.PI * 1.02), black);
        rimHood.position.set(lx, lampY + 0.015, side * 0.36);
        rimHood.rotation.z = 0; rimHood.rotation.x = 0; rimHood.rotation.y = 0;
        rimHood.rotation.z = Math.PI * 0.0;
        rimHood.rotation.x = Math.PI * 0.5;
        rimHood.rotation.z = Math.PI / 2 + Math.PI * 0.01;
        // simpler: small projecting brow
        box(g, 0.3, 0.035, 0.2, black, lx, lampY + 0.14, side * 0.24, { rx: side * 0.08, outline: 0.016 });
        // glow sprite
        const sp = glowSprite(0xff5260, 0.72, 0.0);
        sp.position.set(lx, lampY, side * 0.19);
        g.add(sp);
        alarmGlows[i].push(sp);
      }
    }

    // ---- train direction indicator (two amber arrows) ----
    const indY = 3.02;
    box(g, 0.74, 0.27, 0.16, blackSoft, 0, indY, 0, { outline: 0.024 });
    box(g, 0.8, 0.045, 0.2, steelDark, 0, indY + 0.155, 0, { outline: 0.016 });
    const arrowMats = {
      left: new THREE.MeshBasicMaterial({ map: arrowTexture('left'), transparent: true, alphaTest: 0.2, color: 0x5b4630, toneMapped: false, side: THREE.DoubleSide }),
      right: new THREE.MeshBasicMaterial({ map: arrowTexture('right'), transparent: true, alphaTest: 0.2, color: 0x5b4630, toneMapped: false, side: THREE.DoubleSide }),
    };
    const arrowGlows = { left: [], right: [] };
    for (const side of [-1, 1]) {
      const al = plane(g, 0.30, 0.15, arrowMats.left, -0.17, indY, side * 0.085);
      if (side < 0) al.rotation.y = Math.PI;
      const ar = plane(g, 0.30, 0.15, arrowMats.right, 0.17, indY, side * 0.085);
      if (side < 0) ar.rotation.y = Math.PI;
      const gl = glowSprite(0xffc24d, 0.5, 0.0); gl.position.set(-0.17, indY, side * 0.13); g.add(gl); arrowGlows.left.push(gl);
      const gr = glowSprite(0xffc24d, 0.5, 0.0); gr.position.set(0.17, indY, side * 0.13); g.add(gr); arrowGlows.right.push(gr);
    }
    g.userData.arrowMats = arrowMats;
    g.userData.arrowGlows = arrowGlows;

    // ---- crossbuck (yellow / black X) ----
    const crossY = 3.44;
    const stripeMat = toon(0xffffff, { map: stripeTexture('#f6c93f', '#2b2532', 5, true) });
    for (const ang of [Math.PI / 4, -Math.PI / 4]) {
      const arm = box(g, 1.22, 0.155, 0.045, stripeMat, 0, crossY, ang > 0 ? 0.035 : -0.035, { rz: ang, outline: 0.022 });
    }
    // central bolt
    cylinder(g, 0.055, 0.055, 0.12, 8, steelLight, 0, crossY, 0, { rx: Math.PI / 2, outline: 0.014 });

    // ---- alarm bell / horn speaker on top ----
    const hornMat = toon(0x3a333f, { soft: true, side: THREE.DoubleSide });
    const horn = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.045, 0.28, 12, 1, true), hornMat);
    horn.rotation.x = Math.PI / 2 - 0.25; horn.rotation.z = 0.0;
    horn.position.set(0.02, 3.7, 0.16); horn.castShadow = true; g.add(horn);
    outlineMesh(horn, 0.016);
    cylinder(g, 0.06, 0.06, 0.12, 10, blackSoft, 0, 3.7, 0.02, { rx: Math.PI / 2, outline: 0.016 });
    const bell = new THREE.Mesh(new THREE.SphereGeometry(0.095, 12, 8), toon(0xa9793f, { soft: true }));
    bell.position.set(-0.22, 3.59, 0.02); g.add(bell); outlineMesh(bell, 0.018);

    return g;
  }

  const postA = buildAlarmPost(1.78, 2.12);
  const postB = buildAlarmPost(-1.78, -2.12);
  const postArrows = [postA.userData.arrowMats, postB.userData.arrowMats];
  const postArrowGlows = [postA.userData.arrowGlows, postB.userData.arrowGlows];

  // extra little warning sign plates attached to each pole
  for (const post of [postA, postB]) {
    const plateTex = canvasTex(128, 256, (ctx, W, H) => {
      ctx.fillStyle = '#f5efe2'; roundRect(ctx, 0, 0, W, H, 10); ctx.fill();
      ctx.strokeStyle = '#c53d4e'; ctx.lineWidth = 8; roundRect(ctx, 6, 6, W - 12, H - 12, 8); ctx.stroke();
      ctx.fillStyle = '#3a3042'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.font = '800 64px "Hiragino Sans","Yu Gothic",sans-serif';
      ctx.fillText('踏', W / 2, 64); ctx.fillText('切', W / 2, 132);
      ctx.fillStyle = '#c53d4e'; ctx.font = '800 44px "Hiragino Sans","Yu Gothic",sans-serif';
      ctx.fillText('注意', W / 2, 204);
    });
    const sign = plane(post, 0.19, 0.38, new THREE.MeshBasicMaterial({ map: plateTex, side: THREE.DoubleSide }), 0.0, 1.32, 0.105);
  }

  // ---------------------------------------------------------------------------
  // Barrier machines & arms
  // ---------------------------------------------------------------------------
  const barriers = [];
  function buildBarrier(x, z, flip) {
    const root = new THREE.Group();
    root.position.set(x, 0, z);
    root.rotation.y = flip ? Math.PI : 0;
    rf.add(root);

    // concrete pad
    box(root, 0.56, 0.08, 0.56, toon(0xb5adae, { soft: true }), 0, 0.04, 0, { outline: 0.02 });
    // pedestal post with hazard wrap
    box(root, 0.27, 0.9, 0.27, yellow, 0, 0.53, 0, { outline: 0.03 });
    const wrap = new THREE.Mesh(UNIT_BOX, hazardMat);
    wrap.scale.set(0.285, 0.24, 0.285); wrap.position.set(0, 0.44, 0); root.add(wrap);
    // top motor housing
    box(root, 0.4, 0.56, 0.4, yellowBright, 0, 1.22, 0, { outline: 0.032 });
    box(root, 0.44, 0.07, 0.44, blackSoft, 0, 1.53, 0, { outline: 0.022 });
    // hazard / caution panels on housing faces
    for (const side of [-1, 1]) {
      const p = plane(root, 0.28, 0.3, new THREE.MeshBasicMaterial({ map: stripeTexture('#2b2532', '#f6c93f', 4, true) }), 0, 1.2, side * 0.203, {});
      if (side < 0) p.rotation.y = Math.PI;
    }
    // small latch bolts
    for (const [dx, dy] of [[-0.15, 1.41], [0.15, 1.41], [-0.15, 1.0], [0.15, 1.0]]) cylinder(root, 0.018, 0.018, 0.02, 6, steelDark, dx, dy, 0.205, { rx: Math.PI / 2, cast: false });
    // manual crank wheel
    const crank = new THREE.Mesh(new THREE.TorusGeometry(0.08, 0.018, 5, 14), steelDark);
    crank.position.set(-0.225, 1.1, 0.1); crank.rotation.y = Math.PI / 2; root.add(crank);
    box(root, 0.035, 0.035, 0.14, steelDark, -0.23, 1.1, 0.06, {});
    // little ID plate
    box(root, 0.18, 0.05, 0.012, basic(0xf1e9dc), 0.06, 1.4, 0.204, { cast: false });

    // pivot hub (rotation axis = local Z)
    const pivotY = 1.46;
    const hub = cylinder(root, 0.17, 0.17, 0.34, 16, steelDark, 0, pivotY, 0.08, { rx: Math.PI / 2, outline: 0.024 });
    cylinder(root, 0.09, 0.09, 0.38, 12, steelLight, 0, pivotY, 0.08, { rx: Math.PI / 2, outline: 0.016 });

    const pivot = new THREE.Group();
    pivot.position.set(0, pivotY, 0.08);
    root.add(pivot);
    // counterweight behind the pivot
    box(pivot, 0.42, 0.16, 0.12, steelDark, -0.3, 0, 0, { outline: 0.022 });
    cylinder(pivot, 0.085, 0.085, 0.14, 10, concrete, -0.52, 0, 0, { outline: 0.02 });

    // striped arm made of tapered segments (length 2.95 along +X)
    const armLen = 2.95, segLen = 0.36875, nSeg = 8;
    for (let i = 0; i < nSeg; i++) {
      const x0 = i * segLen;
      const r0 = lerp(0.062, 0.036, x0 / armLen), r1 = lerp(0.062, 0.036, (x0 + segLen) / armLen);
      const seg = cylinder(pivot, r1, r0, segLen + 0.006, 10, i % 2 === 0 ? yellowBright : black, x0 + segLen / 2, 0, 0, { rz: Math.PI / 2, outline: i % 2 === 0 ? 0.018 : 0.012 });
    }
    // reflective bands on the arm
    const reflectMat = std(0xfff2d8, { metalness: 0.75, roughness: 0.22, emissive: 0x6e4e24, emissiveIntensity: 0.35 });
    const reflectRed = std(0xff7d74, { metalness: 0.4, roughness: 0.3, emissive: 0x7a1d1d, emissiveIntensity: 0.45 });
    for (const [fx, mat, len] of [[0.8, reflectMat, 0.115], [1.54, reflectRed, 0.095], [2.22, reflectMat, 0.115]]) {
      const rr0 = lerp(0.064, 0.038, fx / armLen) + 0.008;
      cylinder(pivot, rr0, rr0, len, 10, mat, fx * armLen, 0, 0, { rz: Math.PI / 2, outline: 0.012 });
    }
    // hanging caution plate under the arm (sways a bit with the gate)
    const armPlate = new THREE.Group();
    armPlate.position.set(1.18, -0.07, 0.02);
    pivot.add(armPlate);
    box(armPlate, 0.44, 0.16, 0.025, yellowBright, 0, -0.1, 0, { outline: 0.018 });
    box(armPlate, 0.38, 0.11, 0.03, basic(0x2b2532), 0, -0.1, 0.005, { cast: false });
    const txt = canvasTex(256, 72, (ctx, W, H) => {
      ctx.fillStyle = '#f6c93f'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.font = '800 38px "Hiragino Sans","Yu Gothic",sans-serif'; ctx.fillText('踏切注意', W / 2, H / 2 + 2);
    });
    for (const sd of [-1, 1]) {
      const p = plane(armPlate, 0.37, 0.10, new THREE.MeshBasicMaterial({ map: txt, toneMapped: false }), 0, -0.1, sd * 0.017);
      if (sd < 0) p.rotation.y = Math.PI;
    }
    armPlate.userData.sway = true;

    // tip red lamp + tiny hood
    const tipX = armLen - 0.02;
    cylinder(pivot, 0.075, 0.065, 0.1, 12, blackSoft, tipX, 0, 0, { rz: Math.PI / 2, outline: 0.02 });
    const tipLens = new THREE.Mesh(new THREE.SphereGeometry(0.072, 12, 8), tipMat);
    tipLens.scale.set(1.25, 1, 1); tipLens.position.set(tipX + 0.075, 0, 0); pivot.add(tipLens);
    outlineMesh(tipLens, 0.018);
    const tipCap = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.14, 12, 1, true, Math.PI * 0.5, Math.PI), black);
    tipCap.rotation.z = Math.PI / 2; tipCap.position.set(tipX + 0.045, 0.02, 0); tipCap.castShadow = true; pivot.add(tipCap);
    for (const sd of [-1, 1]) {
      const sp = glowSprite(0xff5660, 0.62, 0.0);
      sp.position.set(tipX + 0.13, 0, sd * 0.03); pivot.add(sp); tipGlows.push(sp);
    }
    // base ladder rungs / cable conduit
    box(root, 0.055, 0.62, 0.055, toon(0x76717e, { soft: true }), 0.17, 0.31, 0.12, { outline: 0.014 });

    const raised = 1.44;
    pivot.rotation.z = raised;
    barriers.push({ root, pivot, raised, flip, armPlate });
    return root;
  }
  buildBarrier(-1.78, 2.12, false);   // coast side, arm spans toward +X
  buildBarrier(1.78, -2.12, true);    // inland side, arm spans toward -X

  // ---------------------------------------------------------------------------
  // Signal control cabinet near the inland barrier
  // ---------------------------------------------------------------------------
  {
    const g = new THREE.Group();
    g.position.set(3.05, 0, -2.2);
    rf.add(g);
    const cabinetMat = toon(0x7e9490, { soft: true });
    const cabinetLight = toon(0x93a6a0, { soft: true });
    const darkSteel = toon(0x4d4658, { soft: true });
    // concrete plinth
    box(g, 1.12, 0.15, 0.56, toon(0xb0a7a9, { soft: true }), 0, 0.075, 0, { outline: 0.022 });
    box(g, 0.98, 0.07, 0.44, toon(0x948c96, { soft: true }), 0, 0.18, 0, { outline: 0.016 });
    // cabinet body
    box(g, 1.04, 1.58, 0.46, cabinetMat, 0, 1.0, 0, { outline: 0.032 });
    // slightly sloped rain cap
    box(g, 1.16, 0.075, 0.58, darkSteel, 0, 1.825, 0, { outline: 0.024 });
    box(g, 1.06, 0.055, 0.5, darkSteel, 0, 1.875, 0, { outline: 0.02 });
    // door inset
    const doorZ = 0.235;
    box(g, 0.93, 1.44, 0.022, cabinetLight, 0, 1.0, doorZ, { outline: 0.018 });
    // door seam (dark thin frame)
    const seamMat = basic(0x3f3948);
    box(g, 0.955, 0.016, 0.012, seamMat, 0, 1.725, doorZ + 0.014, { cast: false });
    box(g, 0.955, 0.016, 0.012, seamMat, 0, 0.28, doorZ + 0.014, { cast: false });
    box(g, 0.016, 1.46, 0.012, seamMat, -0.475, 1.0, doorZ + 0.014, { cast: false });
    box(g, 0.016, 1.46, 0.012, seamMat, 0.475, 1.0, doorZ + 0.014, { cast: false });
    // hinges
    for (const hy of [0.5, 1.48]) {
      cylinder(g, 0.028, 0.028, 0.15, 8, darkSteel, -0.505, hy, doorZ + 0.02, { outline: 0.012 });
    }
    // handle + lock
    box(g, 0.05, 0.2, 0.055, darkSteel, 0.405, 1.03, doorZ + 0.045, { outline: 0.016 });
    box(g, 0.09, 0.035, 0.035, steelLight, 0.40, 1.06, doorZ + 0.085, {});
    cylinder(g, 0.02, 0.02, 0.025, 8, darkSteel, 0.40, 0.92, doorZ + 0.03, { rx: Math.PI / 2, cast: false });
    // nameplate
    const plate = plane(g, 0.62, 0.195, new THREE.MeshBasicMaterial({ map: crossingNamePlate(), toneMapped: true }), -0.06, 1.52, doorZ + 0.016);
    // warning sticker
    const sticker = plane(g, 0.24, 0.24, new THREE.MeshBasicMaterial({ map: warningStickerTexture(), transparent: true, alphaTest: 0.2, toneMapped: true }), 0.28, 1.22, doorZ + 0.016);
    // louver vents (slats)
    for (let i = 0; i < 5; i++) {
      box(g, 0.42, 0.022, 0.018, darkSteel, -0.13, 0.62 + i * 0.055, doorZ + 0.018, { cast: false });
    }
    // pilot lamps + tiny labels
    const pilotMats = [basic(0x63e69b, { toneMapped: false }), basic(0xff6d76, { toneMapped: false })];
    for (let i = 0; i < 2; i++) {
      cylinder(g, 0.03, 0.03, 0.022, 10, pilotMats[i], 0.07 + i * 0.12, 0.39, doorZ + 0.022, { rx: Math.PI / 2, cast: false });
      box(g, 0.08, 0.045, 0.01, basic(0xf4eee2), 0.07 + i * 0.12, 0.32, doorZ + 0.018, { cast: false });
    }
    // side vents and cable conduits
    for (let i = 0; i < 4; i++) box(g, 0.016, 0.022, 0.28, darkSteel, 0.525, 0.56 + i * 0.065, 0.02, { cast: false });
    for (const cz of [-0.12, 0.1]) {
      cylinder(g, 0.04, 0.04, 1.0, 9, toon(0x7c7480, { soft: true }), 0.0, 0.09, -0.29 + cz * 0.5, { rx: 0, outline: 0.014 });
      cylinder(g, 0.032, 0.032, 0.4, 8, toon(0x7c7480, { soft: true }), -0.25, 0.02, -0.3, { rz: Math.PI / 2, outline: 0.012 });
    }
    // a little ground meter box beside the cabinet
    box(g, 0.26, 0.34, 0.18, toon(0x8f9998, { soft: true }), 0.78, 0.17, 0.05, { outline: 0.02 });
    cylinder(g, 0.028, 0.028, 0.38, 7, toon(0x6f6874), 0.78, 0.52, 0.05, { outline: 0.012 });
  }

  // arrow material references for update
  const leftArrowMats = postArrows.map(a => a.left);
  const rightArrowMats = postArrows.map(a => a.right);
  const arrowOn = new THREE.Color(0xffd35c), arrowOff = new THREE.Color(0x5b4630);

  // ---------------------------------------------------------------------------
  // Update
  // ---------------------------------------------------------------------------
  function update(time, dt, env = {}) {
    const { gate = 0, warning = 0, lampFlip = 0, trainSide = -1, moving = false } = env;
    // gate 0 = up, 1 = down
    for (const b of barriers) {
      const g = clamp(gate, 0, 1);
      // ease at the ends for a realistic slow descent
      const e = g * g * (3 - 2 * g);
      b.pivot.rotation.z = lerp(b.raised, -0.035, e);
      if (b.armPlate) {
        b.armPlate.rotation.z = Math.sin(time * 2.2 + (b.flip ? 1.4 : 0)) * 0.035 * (g > 0.25 && g < 0.75 ? 1.6 : 0.5);
        b.armPlate.rotation.x = Math.sin(time * 1.7 + 0.6) * 0.03;
      }
    }
    // warning lamps: alternate flashing when warning > 0
    const phase = lampFlip ? 1 : 0;
    for (let i = 0; i < 2; i++) {
      let on = 0;
      if (warning > 0.01) {
        const pulse = 0.82 + 0.18 * Math.sin(time * 15 + i * 1.7);
        on = i === phase ? warning * pulse : 0;
      }
      lampMats[i].color.setHex(WARN_OFF).lerp(new THREE.Color(WARN_ON), on);
      for (const sp of alarmGlows[i]) sp.material.opacity = on * 0.78;
    }
    // arm tip lamps: on whenever the gate is down/moving or warning is active, gentle breathing
    const tipOn = Math.max(warning * 0.85, clamp(gate * 1.5, 0, 1) * 0.95);
    const tipPulse = 0.8 + 0.2 * Math.sin(time * 6.5);
    tipMat.color.setHex(WARN_OFF).lerp(new THREE.Color(WARN_ON), tipOn * tipPulse);
    for (const sp of tipGlows) sp.material.opacity = tipOn * 0.7;
    // direction indicator arrows: the arrow pointing toward the approaching train flashes
    for (const mat of leftArrowMats) mat.color.copy(trainSide < 0 ? arrowOn : arrowOff);
    for (const mat of rightArrowMats) mat.color.copy(trainSide > 0 ? arrowOn : arrowOff);
    if (warning > 0.01) {
      const flash = (Math.sin(time * 12.2) > 0 ? 1 : 0.35) * warning;
      (trainSide < 0 ? leftArrowMats : rightArrowMats).forEach(m => m.color.setHex(0xffd35c).multiplyScalar(0.45 + 0.55 * flash));
      for (const ag of postArrowGlows) {
        for (const l of ag.left) l.material.opacity = trainSide < 0 ? 0.55 * flash : 0.0;
        for (const r of ag.right) r.material.opacity = trainSide > 0 ? 0.55 * flash : 0.0;
      }
    } else {
      for (const ag of postArrowGlows) {
        for (const l of ag.left) l.material.opacity = 0.0;
        for (const r of ag.right) r.material.opacity = 0.0;
      }
    }
  }

  return { update, barriers };
}
