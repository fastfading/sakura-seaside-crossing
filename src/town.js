import * as THREE from 'three';
import { PALETTE, PROMENADE_Y, ROAD_Y, rfToWorld } from './config.js';
import {
  box, cylinder, plane, outlineMesh, taperedTube, toon, std, basic, mulberry32, rr, TAU, clamp, lerp, smoothstep,
  glowSprite, groundGlow, canvasTex, roundRect, UNIT_BOX, UNIT_PLANE,
} from './utils.js';
import {
  stripeTexture, stopSignTexture, auxStopPlateTexture, guideSignTexture, streetNamePlateTexture, mirrorTexture,
  vendingFrontTexture, vendingSideTexture, chainlinkTexture, concreteTexture, grassTexture, houseWindowTexture,
  graffitiTexture, FONT_JP, FONT_DISPLAY,
} from './textures.js';

function roofTileTexture() {
  return canvasTex(256, 256, (ctx, W, H) => {
    const rng = mulberry32(912);
    const g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, '#5c6a8e'); g.addColorStop(1, '#3f4a70');
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    const rows = 8, rh = H / rows;
    for (let r = 0; r < rows; r++) {
      ctx.fillStyle = 'rgba(28,30,52,.5)'; ctx.fillRect(0, r * rh, W, 5);
      ctx.fillStyle = 'rgba(190,200,235,.28)'; ctx.fillRect(0, r * rh + 5, W, 4);
      const off = (r % 2) * 21;
      for (let x = -off; x < W; x += 42) {
        ctx.fillStyle = 'rgba(30,34,58,.36)'; ctx.fillRect(x, r * rh, 4, rh);
        ctx.fillStyle = 'rgba(190,200,235,.16)'; ctx.fillRect(x + 4, r * rh + 9, 3, rh - 12);
      }
    }
    for (let i = 0; i < 16; i++) { ctx.fillStyle = 'rgba(40,44,72,.25)'; ctx.beginPath(); ctx.ellipse(rr(0, W, rng), rr(0, H, rng), rr(8, 22, rng), rr(4, 10, rng), 0, 0, TAU); ctx.fill(); }
    noise(ctx, W, H, rng);
  }, { repeat: [1, 1] });
  function noise(ctx, W, H, rng) {
    for (let i = 0; i < 400; i++) { ctx.fillStyle = rng() > 0.5 ? 'rgba(255,240,230,.12)' : 'rgba(20,20,40,.16)'; ctx.fillRect(rng() * W, rng() * H, rr(1, 3, rng), rr(1, 2, rng)); }
  }
}

export function buildTown(scene, rf) {
  const group = new THREE.Group();
  group.name = 'town';
  scene.add(group);
  const rng = mulberry32(55021);

  // ---------------------------------------------------------------------------
  // Yellow / black guard pipes flanking the zebra crossing
  // ---------------------------------------------------------------------------
  const yellow = toon(0xf3c63e, { soft: true });
  const yellowBright = toon(0xffd65a, { soft: true });
  const black = toon(0x2b2532, { soft: true });
  const steelDark = toon(0x4c4555, { soft: true });
  const steel = toon(0x8b8793, { soft: true });

  function guardPipe(x0, x1, z, y0 = 0) {
    const g = new THREE.Group();
    g.position.set(0, y0, 0);
    group.add(g);
    const len = x1 - x0;
    // horizontal double rails with alternating yellow / black bands
    for (const [yy, r] of [[0.62, 0.042], [0.34, 0.034]]) {
      const n = Math.max(2, Math.round(len / 0.27));
      const seg = len / n;
      for (let i = 0; i < n; i++) {
        const mat = i % 2 === 0 ? yellowBright : black;
        cylinder(g, r, r, seg + 0.004, 9, mat, x0 + seg * (i + 0.5), yy, z, { rz: Math.PI / 2, outline: i % 2 === 0 ? 0.016 : 0.01 });
      }
      // end balls
      for (const x of [x0 - 0.01, x1 + 0.01]) {
        const cap = new THREE.Mesh(new THREE.SphereGeometry(r * 1.18, 9, 7), yellowBright);
        cap.position.set(x, yy, z); g.add(cap);
      }
    }
    // posts
    const posts = 3;
    for (let i = 0; i < posts; i++) {
      const x = x0 + (len * i) / (posts - 1);
      cylinder(g, 0.052, 0.056, 0.7, 10, yellow, x, 0.35, z, { outline: 0.018 });
      for (const [yy, hh] of [[0.16, 0.2], [0.48, 0.16]]) cylinder(g, 0.055, 0.055, hh, 10, black, x, yy, z, { outline: 0.011 });
      const cap = new THREE.Mesh(new THREE.SphereGeometry(0.07, 10, 8), yellowBright);
      cap.position.set(x, 0.72, z); g.add(cap); outlineMesh(cap, 0.016);
      // reflector
      const refl = new THREE.Mesh(new THREE.CircleGeometry(0.038, 12), basic(0xff8a5a, { toneMapped: false }));
      refl.position.set(x, 0.6, z + 0.068); g.add(refl);
    }
    // ground plates
    for (let i = 0; i < posts; i++) {
      const x = x0 + (len * i) / (posts - 1);
      cylinder(g, 0.1, 0.12, 0.06, 10, toon(0xaba2a4, { soft: true }), x, 0.03, z, { outline: 0.014 });
    }
  }
  guardPipe(-3.42, -2.26, 4.3, 0.0);
  guardPipe(-0.52, 0.96, 4.3, 0.0);

  // ---------------------------------------------------------------------------
  // Stop sign + auxiliary plate (facing coast-bound traffic)
  // ---------------------------------------------------------------------------
  {
    const g = new THREE.Group();
    g.position.set(1.38, 0, 2.92);
    rf.add(g);
    cylinder(g, 0.13, 0.16, 0.12, 12, toon(0xa9a1a6, { soft: true }), 0, 0.06, 0, { outline: 0.018 });
    cylinder(g, 0.032, 0.036, 2.55, 9, toon(0x9b9ba8, { soft: true }), 0, 1.35, 0, { outline: 0.016 });
    // triangle backing plate (closely matching the sign silhouette)
    const triShape = new THREE.Shape();
    triShape.moveTo(0, 0.36); triShape.lineTo(0.33, -0.26); triShape.lineTo(-0.33, -0.26); triShape.closePath();
    const back = new THREE.Mesh(new THREE.ExtrudeGeometry(triShape, { depth: 0.026, bevelEnabled: false }), toon(0x7d7b88, { soft: true }));
    back.position.set(0, 2.28, -0.025); back.castShadow = true; g.add(back); outlineMesh(back, 0.02);
    const face = plane(g, 0.72, 0.72, new THREE.MeshBasicMaterial({ map: stopSignTexture(), transparent: true, alphaTest: 0.15, toneMapped: true }), 0, 2.28, 0.012);
    // aux plate
    box(g, 0.6, 0.235, 0.028, toon(0x807e8a, { soft: true }), 0, 1.76, -0.01, { outline: 0.018 });
    plane(g, 0.56, 0.21, new THREE.MeshBasicMaterial({ map: auxStopPlateTexture(), toneMapped: true }), 0, 1.76, 0.008);
    // two mounting brackets
    for (const yy of [2.02, 2.42]) box(g, 0.16, 0.035, 0.055, steelDark, 0, yy, -0.04, {});
    // a little round flashing beacon on top
    cylinder(g, 0.095, 0.105, 0.07, 12, steelDark, 0, 2.74, 0, { outline: 0.018 });
    const lens = new THREE.Mesh(new THREE.SphereGeometry(0.085, 12, 8), basic(0xffd36b, { toneMapped: false }));
    lens.position.set(0, 2.82, 0); g.add(lens); outlineMesh(lens, 0.018);
    cylinder(g, 0.11, 0.1, 0.035, 12, steelDark, 0, 2.89, 0, { outline: 0.014 });
    const bsp = glowSprite(0xffc46b, 0.5, 0.45); bsp.position.set(0, 2.82, 0.06); g.add(bsp);
  }

  // ---------------------------------------------------------------------------
  // Orange convex curve mirror
  // ---------------------------------------------------------------------------
  {
    const g = new THREE.Group();
    g.position.set(-3.22, 0, 3.58);
    g.rotation.y = 0.07;
    rf.add(g);
    const orange = toon(0xe9894f, { soft: true });
    cylinder(g, 0.15, 0.18, 0.16, 12, toon(0xaaa1a5, { soft: true }), 0, 0.08, 0, { outline: 0.02 });
    // pole with reflective white bands
    cylinder(g, 0.052, 0.062, 2.7, 12, orange, 0, 1.43, 0, { outline: 0.022 });
    for (const yy of [0.72, 1.62]) cylinder(g, 0.064, 0.064, 0.14, 12, toon(0xf5efe2, { soft: true }), 0, yy, 0, { outline: 0.014 });
    // mirror head
    const head = new THREE.Group();
    head.position.set(0, 2.56, 0.04);
    head.rotation.x = -0.07;
    g.add(head);
    const housing = new THREE.Mesh(new THREE.CylinderGeometry(0.44, 0.44, 0.095, 28), orange);
    housing.rotation.x = Math.PI / 2; housing.castShadow = true; head.add(housing); outlineMesh(housing, 0.028);
    // back cover bulge
    const back = new THREE.Mesh(new THREE.SphereGeometry(0.42, 20, 10, 0, TAU, 0, Math.PI / 2), orange);
    back.rotation.x = -Math.PI / 2; back.scale.y = 0.32; back.position.z = -0.02; head.add(back);
    // mirror face
    const face = new THREE.Mesh(new THREE.CircleGeometry(0.36, 28), new THREE.MeshBasicMaterial({ map: mirrorTexture(), toneMapped: false }));
    face.position.z = 0.051; head.add(face);
    // rim ring
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.375, 0.024, 7, 30), toon(0xfff0dc, { soft: true }));
    rim.position.z = 0.052; head.add(rim);
    // sun visor hood above mirror
    const visor = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.45, 0.18, 20, 1, true, Math.PI * 1.1, Math.PI * 0.8), new THREE.MeshToonMaterial({ color: 0xe9894f, side: THREE.DoubleSide, gradientMap: orange.gradientMap }));
    visor.rotation.x = Math.PI / 2; visor.position.set(0, 0.02, 0.09); visor.castShadow = true; head.add(visor);
    // brackets
    box(head, 0.075, 0.18, 0.1, steelDark, 0, -0.46, -0.02, { outline: 0.016 });
    // little plate
    plane(g, 0.26, 0.09, new THREE.MeshBasicMaterial({ map: canvasTex(256, 88, (ctx, W, H) => { ctx.fillStyle = '#fbf2e5'; roundRect(ctx, 0, 0, W, H, 8); ctx.fill(); ctx.fillStyle = '#b15a3e'; ctx.font = '800 46px ' + FONT_JP; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('カーブ注意', W / 2, H / 2 + 2); }), toneMapped: true }), 0, 1.98, 0.064);
  }

  // ---------------------------------------------------------------------------
  // Blue seaside direction sign + street name plate
  // ---------------------------------------------------------------------------
  {
    const g = new THREE.Group();
    g.position.set(-8.22, PROMENADE_Y, 5.86);
    g.rotation.y = -0.4;
    group.add(g);
    for (const sx of [-0.56, 0.56]) {
      cylinder(g, 0.04, 0.046, 2.85, 10, toon(0x9a9aa6, { soft: true }), sx, 1.43, 0, { outline: 0.018 });
      cylinder(g, 0.09, 0.11, 0.08, 10, toon(0x8c8895, { soft: true }), sx, 0.04, 0, { outline: 0.014 });
    }
    box(g, 1.69, 0.99, 0.06, toon(0x6f7d92, { soft: true }), 0, 2.32, -0.02, { outline: 0.026 });
    plane(g, 1.62, 0.92, new THREE.MeshBasicMaterial({ map: guideSignTexture(), toneMapped: true }), 0, 2.32, 0.016);
    // street name plate under the main sign
    box(g, 0.8, 0.25, 0.04, toon(0x6f7d92, { soft: true }), 0, 1.68, 0.0, { outline: 0.018 });
    plane(g, 0.76, 0.22, new THREE.MeshBasicMaterial({ map: streetNamePlateTexture(), toneMapped: true }), 0, 1.68, 0.025);
  }

  // ---------------------------------------------------------------------------
  // Street lamps (shared warm glass material, fade in with dusk)
  // ---------------------------------------------------------------------------
  const lampGlassMat = basic(0x5a4b4a, { toneMapped: false });
  const lampOff = new THREE.Color(0x5a4b4a), lampOn = new THREE.Color(0xffe7b0);
  const streetLamps = [];

  function makeLantern(parent, x, y, z, scale = 1) {
    const lg = new THREE.Group();
    lg.position.set(x, y, z); lg.scale.setScalar(scale); parent.add(lg);
    const iron = toon(0x3d3a4a, { soft: true });
    // chain
    cylinder(lg, 0.022, 0.022, 0.16, 6, iron, 0, 0.22, 0, { outline: 0.012 });
    // top shade cone + cap
    const shade = new THREE.Mesh(new THREE.ConeGeometry(0.25, 0.2, 12, 1, true), new THREE.MeshToonMaterial({ color: 0x414658, side: THREE.DoubleSide, gradientMap: iron.gradientMap }));
    shade.position.y = 0.09; shade.castShadow = true; lg.add(shade);
    cylinder(lg, 0.045, 0.07, 0.08, 10, iron, 0, 0.2, 0, { outline: 0.016 });
    const knob = new THREE.Mesh(new THREE.SphereGeometry(0.055, 10, 8), toon(0xc9a35c, { soft: true }));
    knob.position.y = 0.255; lg.add(knob); outlineMesh(knob, 0.016);
    // glass globe (slightly elongated)
    const globe = new THREE.Mesh(new THREE.SphereGeometry(0.17, 16, 12), lampGlassMat);
    globe.scale.set(0.92, 1.18, 0.92); globe.position.y = -0.08; lg.add(globe);
    // inner filament core (brighter when lit, same material parent trick: overlay small basic sphere color later handled by shared material)
    // metal ribs around globe
    for (let i = 0; i < 4; i++) {
      const rib = new THREE.Mesh(new THREE.TorusGeometry(0.172, 0.013, 5, 14, Math.PI), iron);
      rib.rotation.y = (i / 4) * Math.PI; rib.scale.y = 1.22;
      rib.position.y = -0.08; lg.add(rib);
    }
    // bottom finial
    cylinder(lg, 0.04, 0.06, 0.06, 10, iron, 0, -0.305, 0, { outline: 0.014 });
    const drop = new THREE.Mesh(new THREE.SphereGeometry(0.045, 8, 6), toon(0xd5aa62, { soft: true }));
    drop.position.y = -0.355; lg.add(drop);
    // warm halo sprite
    const sp = glowSprite(0xffc27a, 1.15, 0.0);
    sp.position.set(0, -0.08, 0); lg.add(sp);
    return { group: lg, glow: sp };
  }

  function buildLamp(pos, poleH, armDir, armReach, poleColor, scale = 1) {
    const g = new THREE.Group();
    g.position.copy(pos);
    group.add(g);
    const pMat = toon(poleColor, { soft: true });
    const iron = toon(0x383b4a, { soft: true });
    // stepped cast-iron base
    cylinder(g, 0.17, 0.21, 0.12, 14, iron, 0, 0.06, 0, { outline: 0.022 });
    cylinder(g, 0.135, 0.165, 0.24, 14, pMat, 0, 0.22, 0, { outline: 0.022 });
    cylinder(g, 0.10, 0.115, 0.1, 14, toon(0xbf9a5c, { soft: true }), 0, 0.38, 0, { outline: 0.016 });
    // tapered shaft
    cylinder(g, 0.055, 0.088, poleH, 12, pMat, 0, 0.43 + poleH / 2, 0, { outline: 0.022 });
    // rings on shaft
    for (const yy of [0.55, 1.0, 0.43 + poleH - 0.25]) cylinder(g, 0.092, 0.092, 0.055, 12, toon(0xbf9a5c, { soft: true }), 0, yy, 0, { outline: 0.014 });
    // curved arm
    const top = 0.43 + poleH;
    const dx = armDir.x, dz = armDir.z;
    const pts = [
      new THREE.Vector3(0, top - 0.28, 0),
      new THREE.Vector3(dx * armReach * 0.22, top + 0.12, dz * armReach * 0.22),
      new THREE.Vector3(dx * armReach * 0.58, top + 0.22, dz * armReach * 0.58),
      new THREE.Vector3(dx * armReach * 0.86, top + 0.10, dz * armReach * 0.86),
      new THREE.Vector3(dx * armReach, top - 0.04, dz * armReach),
    ];
    const armGeo = taperedTube(pts, [0.052, 0.048, 0.042, 0.036, 0.03], 8, 20);
    const arm = new THREE.Mesh(armGeo, pMat); arm.castShadow = true; g.add(arm); outlineMesh(arm, 0.02);
    // scroll bracket
    const scroll = new THREE.Mesh(new THREE.TorusGeometry(0.17, 0.024, 6, 14, Math.PI * 1.35), pMat);
    scroll.position.set(dx * 0.16, top - 0.1, dz * 0.16); scroll.rotation.y = Math.atan2(dx, dz); scroll.rotation.z = 0.4;
    g.add(scroll);
    const lanternPos = new THREE.Vector3(dx * armReach, top - 0.04, dz * armReach);
    const lan = makeLantern(g, lanternPos.x, lanternPos.y, lanternPos.z, scale);
    // light
    const light = new THREE.PointLight(0xffb45e, 0, 6.8, 2.0);
    light.position.set(lanternPos.x, lanternPos.y - 0.1, lanternPos.z);
    g.add(light);
    // pool of light on the ground below
    const gg = groundGlow(group, 0xffb063, 2.3, 2.1, pos.x + lanternPos.x * 0.85, 0.085, pos.z + lanternPos.z * 0.85, 0.0);
    gg.renderOrder = 2;
    streetLamps.push({ glow: lan.glow, light, groundGlow: gg, phase: streetLamps.length * 1.7 });
    return g;
  }

  // lamp 1 — on the promenade left of the bench, arm over the coastal road
  buildLamp(new THREE.Vector3(-6.38, PROMENADE_Y, 5.9), 3.15, new THREE.Vector3(0, -1), 0.66, 0x3f4a54, 1.0);
  // lamp 2 — inland near the stone path / control box side
  buildLamp(new THREE.Vector3(0.16, 0.0, -4.82), 3.05, new THREE.Vector3(0.78, 0.62), 0.62, 0x4b4054, 0.95);

  // ---------------------------------------------------------------------------
  // Traffic signal at the right end of the coastal road (with integrated lamp 3)
  // ---------------------------------------------------------------------------
  const signalState = { active: 0, glows: [], lensMats: [], colorsOn: [0x4be8b6, 0xffd35a, 0xff5c66], colorsOff: [0x143c3d, 0x493b20, 0x4b2129] };
  {
    const g = new THREE.Group();
    g.position.set(8.66, 0, 5.88);
    group.add(g);
    const pMat = toon(0x8e8b97, { soft: true });
    cylinder(g, 0.16, 0.2, 0.2, 14, toon(0xaba2a6, { soft: true }), 0, 0.1, 0, { outline: 0.024 });
    cylinder(g, 0.062, 0.086, 4.05, 12, pMat, 0, 2.2, 0, { outline: 0.026 });
    // hazard band near base
    const wrap = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.092, 0.42, 12, 1, true), new THREE.MeshBasicMaterial({ map: stripeTexture('#f3c63e', '#2b2532', 6, true), side: THREE.DoubleSide }));
    wrap.position.set(0, 0.95, 0); g.add(wrap);
    // horizontal arm reaching over the road (-Z) and slight -X toward the camera side
    cylinder(g, 0.044, 0.05, 1.12, 10, pMat, 0, 3.38, -0.52, { rx: Math.PI / 2, outline: 0.022 });
    cylinder(g, 0.028, 0.032, 0.9, 8, pMat, 0, 3.04, -0.26, { rx: Math.PI / 2 - 0.56, outline: 0.018 });
    // signal housing faces -X
    const sx = -0.23, sy = 3.38, sz = -0.84;
    box(g, 0.22, 0.37, 1.02, toon(0x3e3a4c, { soft: true }), sx, sy, sz, { outline: 0.03 });
    box(g, 0.32, 0.045, 1.1, toon(0x343042, { soft: true }), sx - 0.01, sy + 0.205, sz, { outline: 0.02 });
    // hanger bracket
    box(g, 0.06, 0.2, 0.08, toon(0x4c4759, { soft: true }), sx + 0.02, sy + 0.26, sz, { outline: 0.018 });
    for (let i = 0; i < 3; i++) {
      const zc = sz + (i - 1) * 0.315;
      // lens barrel
      cylinder(g, 0.125, 0.125, 0.1, 16, toon(0x2b2733, { soft: true }), sx - 0.13, sy, zc, { rz: Math.PI / 2, outline: 0.022 });
      // visor brow
      box(g, 0.16, 0.035, 0.3, toon(0x2e2a37, { soft: true }), sx - 0.21, sy + 0.13, zc, { outline: 0.016 });
      // lens
      const lensMat = new THREE.MeshBasicMaterial({ color: signalState.colorsOff[i], toneMapped: false });
      const lens = new THREE.Mesh(new THREE.CircleGeometry(0.092, 20), lensMat);
      lens.position.set(sx - 0.181, sy, zc); lens.rotation.y = -Math.PI / 2; g.add(lens);
      const sp = glowSprite(signalState.colorsOn[i], 0.62, 0.0);
      sp.position.set(sx - 0.25, sy, zc); g.add(sp);
      signalState.lensMats.push(lensMat); signalState.glows.push(sp);
    }
    // street lamp arm on top of the signal pole
    const topY = 4.25, armReach = 0.92;
    const pts = [
      new THREE.Vector3(0, topY - 0.2, 0),
      new THREE.Vector3(0, topY + 0.22, -0.22),
      new THREE.Vector3(0, topY + 0.34, -armReach * 0.62),
      new THREE.Vector3(0, topY + 0.26, -armReach * 0.9),
      new THREE.Vector3(0, topY + 0.12, -armReach),
    ];
    const armGeo = taperedTube(pts, [0.048, 0.045, 0.04, 0.034, 0.028], 8, 18);
    const arm = new THREE.Mesh(armGeo, pMat); arm.castShadow = true; g.add(arm); outlineMesh(arm, 0.02);
    const lan = makeLantern(g, 0, topY + 0.12, -armReach, 0.92);
    const light = new THREE.PointLight(0xffb45e, 0, 6.8, 2.0);
    light.position.set(0, topY + 0.0, -armReach); g.add(light);
    const gg = groundGlow(group, 0xffb063, 2.3, 2.1, 8.66, 0.085, 5.88 - armReach * 0.85, 0.0);
    streetLamps.push({ glow: lan.glow, light, groundGlow: gg, phase: 4.1 });
  }

  // ---------------------------------------------------------------------------
  // Utility poles & swaying overhead wires
  // ---------------------------------------------------------------------------
  const wires = [];
  const wireMat = basic(0x30263b, { toneMapped: false });
  const insulWhite = toon(0xf0e9df, { soft: true });

  function buildPole(base, height, upperArmAxis, lowerArmAxis, opts = {}) {
    const g = new THREE.Group();
    g.position.copy(base);
    group.add(g);
    const poleMat = toon(opts.color ?? 0x908b97, { soft: true });
    // base collar
    cylinder(g, 0.2, 0.24, 0.28, 12, toon(0xb1a8a9, { soft: true }), 0, 0.14, 0, { outline: 0.024 });
    // tapered concrete shaft
    cylinder(g, 0.078, 0.145, height, 12, poleMat, 0, height / 2, 0, { outline: 0.028 });
    // two subtle form bands
    for (const yy of [height * 0.36, height * 0.68]) cylinder(g, 0.108 - yy * 0.006, 0.108 - yy * 0.006, 0.05, 12, toon(0x777382, { soft: true }), 0, yy, 0, {});
    // yellow / black hazard bands near the bottom
    for (let i = 0; i < 4; i++) {
      const y = 0.5 + i * 0.17;
      cylinder(g, 0.151 - i * 0.007, 0.153 - i * 0.007, 0.17, 12, i % 2 === 0 ? yellow : black, 0, y, 0, { outline: i % 2 === 0 ? 0.014 : 0.008 });
    }
    // climbing pegs
    for (let i = 0; i < 7; i++) {
      const yy = 1.65 + i * 0.34;
      const side = i % 2 === 0 ? 1 : -1;
      const peg = cylinder(g, 0.018, 0.018, 0.26, 6, steelDark, side * 0.12, yy, 0, { rz: Math.PI / 2, cast: false });
    }
    // pole number plate
    const plate = plane(g, 0.23, 0.13, new THREE.MeshBasicMaterial({ map: canvasTex(256, 144, (ctx, W, H) => {
      ctx.fillStyle = '#f2ecdf'; roundRect(ctx, 0, 0, W, H, 8); ctx.fill();
      ctx.strokeStyle = '#44566c'; ctx.lineWidth = 8; roundRect(ctx, 5, 5, W - 10, H - 10, 6); ctx.stroke();
      ctx.fillStyle = '#2f3d52'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.font = '800 56px ' + FONT_JP; ctx.fillText(opts.label ?? '桜浜 12', W / 2, H / 2 - 4);
      ctx.font = '700 24px ' + FONT_DISPLAY; ctx.fillText('SAKURAHAMA', W / 2, H - 28);
    }), toneMapped: true }), 0, 1.95, 0.125);
    if (opts.transformers) {
      // grey drum transformer mounted on the pole
      const tx = 0.34, ty = height - 1.35;
      const drum = cylinder(g, 0.235, 0.235, 0.7, 16, toon(0x7d8592, { soft: true }), tx, ty, 0, { outline: 0.028 });
      for (const dy of [-0.2, 0, 0.2]) cylinder(g, 0.255, 0.255, 0.045, 16, toon(0x646b7b, { soft: true }), tx, ty + dy, 0, { outline: 0.014 });
      cylinder(g, 0.26, 0.26, 0.06, 16, toon(0x596070, { soft: true }), tx, ty + 0.37, 0, { outline: 0.018 });
      for (const dx of [-0.1, 0.1]) {
        cylinder(g, 0.035, 0.045, 0.2, 8, insulWhite, tx + dx, ty + 0.5, 0, { outline: 0.014 });
        cylinder(g, 0.055, 0.055, 0.035, 8, toon(0x7a5a52, { soft: true }), tx + dx, ty + 0.43, 0, {});
      }
      box(g, 0.45, 0.07, 0.09, steelDark, 0.15, ty + 0.2, 0, { outline: 0.018 });
      box(g, 0.45, 0.07, 0.09, steelDark, 0.15, ty - 0.2, 0, { outline: 0.018 });
      // cables running down from transformer
      cylinder(g, 0.022, 0.022, 1.2, 6, basic(0x2f2639), 0.21, ty - 0.7, 0.05, {});
    }
    // crossarms
    function addArm(yLocal, axis) {
      const armG = new THREE.Group();
      armG.position.set(0, yLocal, 0);
      armG.rotation.y = Math.atan2(-axis.z, axis.x);
      g.add(armG);
      const armMat = toon(0x67606e, { soft: true });
      box(armG, 1.86, 0.085, 0.085, armMat, 0, 0, 0, { outline: 0.024 });
      // braces
      for (const sx of [-0.45, 0.45]) {
        cylinder(armG, 0.024, 0.024, 0.58, 6, armMat, sx * 0.55, -0.15, 0, { rz: sx > 0 ? 0.9 : -0.9, outline: 0.012 });
      }
      // insulators + world attachment points
      const attach = [];
      for (const ox of [-0.72, 0, 0.72]) {
        cylinder(armG, 0.035, 0.048, 0.07, 8, toon(0x7c655c, { soft: true }), ox, 0.075, 0, { outline: 0.014 });
        // stacked porcelain ribs
        for (let k = 0; k < 3; k++) cylinder(armG, 0.065 - k * 0.006, 0.07 - k * 0.006, 0.038, 10, insulWhite, ox, 0.115 + k * 0.045, 0, { outline: 0.014 });
        cylinder(armG, 0.03, 0.035, 0.055, 8, toon(0x7c655c, { soft: true }), ox, 0.27, 0, {});
        // world point: local arm coords (ox, yLocal + 0.3, 0) → world
        const wx = ox * Math.cos(armG.rotation.y);
        const wz = -ox * Math.sin(armG.rotation.y);
        attach.push(new THREE.Vector3(base.x + wx, base.y + yLocal + 0.305, base.z + wz));
      }
      return attach;
    }
    const upperAttach = addArm(height - 0.55, upperArmAxis);
    const lowerAttach = addArm(height - 1.15, lowerArmAxis);
    // communication cable bracket & attachments near pole body
    box(g, 0.34, 0.06, 0.06, steelDark, 0, height - 1.85, 0.05, { outline: 0.016 });
    const commAttach = [-0.11, 0.11].map(ox => new THREE.Vector3(base.x + ox, base.y + height - 1.82, base.z + 0.08));
    // top cap + small lightning rod
    const cap = new THREE.Mesh(new THREE.ConeGeometry(0.1, 0.16, 10), toon(0x777282, { soft: true }));
    cap.position.set(0, height + 0.08, 0); g.add(cap); outlineMesh(cap, 0.018);
    cylinder(g, 0.016, 0.02, 0.6, 6, steelDark, 0, height + 0.4, 0, { outline: 0.01 });
    return { group: g, upperAttach, lowerAttach, commAttach, height, base };
  }

  const P1 = buildPole(new THREE.Vector3(-8.35, 0, -5.3), 6.42, new THREE.Vector3(0.209, 0, 0.978), new THREE.Vector3(0.247, 0, -0.969), { label: '桜浜 12' });
  const P2 = buildPole(new THREE.Vector3(8.05, 1.52, -8.72), 5.06, new THREE.Vector3(0.209, 0, 0.978), new THREE.Vector3(0.985, 0, -0.136), { label: '桜浜 14', transformers: false });
  const P3 = buildPole(new THREE.Vector3(9.16, 0, -0.72), 6.36, new THREE.Vector3(0.985, 0, -0.136), new THREE.Vector3(0.247, 0, -0.969), { label: '海浜 3', transformers: true });

  function addWire(a, b, sag, radius = 0.016) {
    const rel = new THREE.Vector3().subVectors(b, a);
    const mid = rel.clone().multiplyScalar(0.5); mid.y -= sag;
    const curve = new THREE.QuadraticBezierCurve3(new THREE.Vector3(0, 0, 0), mid, rel);
    const geo = new THREE.TubeGeometry(curve, 22, radius, 5, false);
    const mesh = new THREE.Mesh(geo, wireMat);
    mesh.castShadow = false; mesh.frustumCulled = false;
    const pivot = new THREE.Group(); pivot.position.copy(a); pivot.add(mesh); group.add(pivot);
    wires.push({ pivot, phase: rr(0, TAU, rng), speed: rr(0.65, 1.05, rng), amp: rr(0.0011, 0.0021, rng), phaseY: rr(0, TAU, rng) });
  }
  // spans: P1-P2 upper, P2-P3 (P2 lower → P3 upper), P3-P1 lower
  for (let i = 0; i < 3; i++) addWire(P1.upperAttach[i], P2.upperAttach[i], 0.62 + i * 0.05, 0.016);
  for (let i = 0; i < 3; i++) addWire(P2.lowerAttach[i], P3.upperAttach[i], 0.72 + i * 0.04, 0.016);
  for (let i = 0; i < 3; i++) addWire(P3.lowerAttach[i], P1.lowerAttach[i], 1.15 + i * 0.06, 0.016);
  // thicker bundled communication cables
  for (let i = 0; i < 2; i++) addWire(P1.commAttach[i], P2.commAttach[i], 0.92, 0.023);
  for (let i = 0; i < 2; i++) addWire(P2.commAttach[i], P3.commAttach[i], 1.05, 0.022);
  for (let i = 0; i < 2; i++) addWire(P3.commAttach[i], P1.commAttach[i], 1.35, 0.023);

  // ---------------------------------------------------------------------------
  // Raised terrace with retaining wall, graffiti, chain-link fence, vending machine & little house
  // ---------------------------------------------------------------------------
  const TX0 = 2.75, TX1 = 8.58, TZ0 = -9.84, TZ1 = -4.90, TOP_Y = 1.52;
  const TW = TX1 - TX0, TD = TZ1 - TZ0, TCX = (TX0 + TX1) / 2, TCZ = (TZ1 + TZ0) / 2;

  // retaining wall / terrace body
  const wallConcrete = concreteTexture(8, '#b8aaa4'); wallConcrete.repeat.set(2.6, 1.0);
  const terraceMat = toon(0xffffff, { map: wallConcrete });
  box(group, TW, TOP_Y, TD, terraceMat, TCX, TOP_Y / 2, TCZ, { outline: 0.038 });
  // top ground
  const topGrass = grassTexture(); topGrass.repeat.set(2.6, 2.4);
  plane(group, TW - 0.04, TD - 0.04, toon(0xd8c9ba, { map: topGrass }), TCX, TOP_Y + 0.004, TCZ, { rx: -Math.PI / 2, receive: true });
  // coping along the front edge
  const copingMat = toon(0xc7b9ac, { soft: true });
  box(group, TW + 0.12, 0.105, 0.36, copingMat, TCX, TOP_Y + 0.018, TZ1 + 0.03, { outline: 0.024 });
  box(group, 0.3, 0.105, TD, copingMat, TX1 - 0.01, TOP_Y + 0.018, TCZ, { outline: 0.024 });
  // expansion joints / buttresses on the wall ends
  box(group, 0.28, TOP_Y, 0.14, toon(0xa99c9a, { soft: true }), TX0 + 0.105, TOP_Y / 2, TZ1 + 0.065, { outline: 0.02 });
  box(group, 0.28, TOP_Y, 0.14, toon(0xa99c9a, { soft: true }), TX1 - 0.105, TOP_Y / 2, TZ1 + 0.065, { outline: 0.02 });
  // drain pipe at right end
  {
    const pipeMat = toon(0x6e7d83, { soft: true });
    const pipe = cylinder(group, 0.045, 0.045, TOP_Y + 0.06, 8, pipeMat, 8.43, (TOP_Y + 0.06) / 2 + 0.02, TZ1 + 0.085, { outline: 0.018 });
    box(group, 0.16, 0.05, 0.64, steelDark, 8.43, TOP_Y - 0.04, TZ1 + 0.09, { outline: 0.016 });
    // rear downspout & wall cap so the reverse side is finished too
    cylinder(group, 0.045, 0.045, TOP_Y + 0.06, 8, pipeMat, 2.95, (TOP_Y + 0.06) / 2 + 0.02, TZ0 - 0.08, { outline: 0.018 });
    box(group, TW + 0.1, 0.1, 0.3, copingMat, TCX, TOP_Y + 0.015, TZ0 - 0.02, { outline: 0.024 });
    // rear terrace shrubs (seen from the back garden side)
    const rearRng = mulberry32(7171);
    const rearGreens = [0x5c8a6c, 0x719c7a, 0x4d7b65, 0x85a982];
    for (const [bx, bz, bs] of [[3.4, -9.25, 0.44], [4.25, -9.45, 0.34], [5.2, -9.3, 0.4], [6.25, -9.52, 0.3], [7.45, -9.3, 0.42], [8.15, -9.5, 0.28]]) {
      const m = new THREE.Mesh(new THREE.IcosahedronGeometry(1, 1), toon(rearGreens[Math.floor(rearRng() * rearGreens.length)], { soft: true }));
      m.scale.set(bs * 1.2, bs * 0.9, bs); m.position.set(bx, TOP_Y + bs * 0.55, bz); m.rotation.y = rearRng() * TAU; m.castShadow = true; group.add(m); outlineMesh(m, 0.024);
    }
  }

  // graffiti mural decal
  const graffiti = plane(group, 4.28, 1.34, new THREE.MeshBasicMaterial({ map: graffitiTexture(), toneMapped: true }), 6.14, 0.77, TZ1 + 0.014);
  graffiti.renderOrder = 1;

  // chain-link fence on top of the wall (front + right return)
  const chainTexBase = chainlinkTexture();
  function addFence(x0, x1, y, z, alongX = true) {
    const len = x1 - x0, H = 0.84;
    const tex = chainTexBase.clone(); tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(len / 0.34, H / 0.34); tex.needsUpdate = true;
    const mat = new THREE.MeshBasicMaterial({ map: tex, transparent: true, alphaTest: 0.22, side: THREE.DoubleSide, color: 0xdfe1ea, toneMapped: false });
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(len, H), mat);
    if (alongX) { mesh.position.set((x0 + x1) / 2, y + H / 2, z); }
    else { mesh.rotation.y = Math.PI / 2; mesh.position.set(x0, y + H / 2, (z + x1) / 2).set(x0, y + H / 2, z); }
    mesh.castShadow = false; mesh.renderOrder = 1;
    group.add(mesh);
    // rails + posts
    const postMat = toon(0x68717d, { soft: true });
    const n = Math.max(1, Math.round(len / 1.3));
    for (let i = 0; i <= n; i++) {
      const p = x0 + (len * i) / n;
      if (alongX) cylinder(group, 0.03, 0.034, H + 0.12, 7, postMat, p, y + H / 2 + 0.02, z, { outline: 0.016 });
      else cylinder(group, 0.03, 0.034, H + 0.12, 7, postMat, x0, y + H / 2 + 0.02, p, { outline: 0.016 });
    }
    for (const yy of [y + H, y + H * 0.48, y + 0.03]) {
      if (alongX) cylinder(group, 0.027, 0.027, len, 7, postMat, (x0 + x1) / 2, yy, z, { rz: Math.PI / 2 });
      else cylinder(group, 0.027, 0.027, len, 7, postMat, x0, yy, z + len / 2, { rx: Math.PI / 2 });
    }
  }
  // x0,z0 etc: front fence from TX0+.25 to TX1-.1 at z=TZ1+0.04
  {
    // build front fence with explicit placement (reuse code inline for clarity)
    const x0 = TX0 + 0.23, x1 = TX1 - 0.1, z = TZ1 + 0.065, y = TOP_Y + 0.07, H = 0.84, len = x1 - x0;
    const tex = chainTexBase.clone(); tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.repeat.set(len / 0.34, H / 0.34); tex.needsUpdate = true;
    const mat = new THREE.MeshBasicMaterial({ map: tex, transparent: true, alphaTest: 0.22, side: THREE.DoubleSide, color: 0xdfe1ea, toneMapped: false, depthWrite: false });
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(len, H), mat);
    mesh.position.set((x0 + x1) / 2, y + H / 2, z); mesh.renderOrder = 2; group.add(mesh);
    const postMat = toon(0x68717d, { soft: true });
    const n = 4;
    for (let i = 0; i <= n; i++) cylinder(group, 0.032, 0.036, H + 0.14, 7, postMat, x0 + (len * i) / n, y + H / 2 + 0.02, z, { outline: 0.018 });
    for (const yy of [y + H, y + H * 0.5, y + 0.02]) cylinder(group, 0.028, 0.028, len + 0.04, 7, postMat, (x0 + x1) / 2, yy, z, { rz: Math.PI / 2, outline: 0.012 });
    // right return fence along +x edge
    const z0 = TZ1 + 0.12, z1 = -6.35, l2 = Math.abs(z1 - z0), zc = (z0 + z1) / 2, Hh = 0.84;
    const tex2 = chainTexBase.clone(); tex2.wrapS = tex2.wrapT = THREE.RepeatWrapping; tex2.repeat.set(l2 / 0.34, Hh / 0.34); tex2.needsUpdate = true;
    const mat2 = new THREE.MeshBasicMaterial({ map: tex2, transparent: true, alphaTest: 0.22, side: THREE.DoubleSide, color: 0xdfe1ea, toneMapped: false, depthWrite: false });
    const m2 = new THREE.Mesh(new THREE.PlaneGeometry(l2, Hh), mat2);
    m2.rotation.y = -Math.PI / 2; m2.position.set(TX1 - 0.04, y + Hh / 2, zc); m2.renderOrder = 2; group.add(m2);
    for (let i = 0; i <= 2; i++) cylinder(group, 0.032, 0.036, Hh + 0.14, 7, postMat, TX1 - 0.04, y + Hh / 2 + 0.02, z0 + (z1 - z0) * i / 2, { outline: 0.018 });
    for (const yy of [y + Hh, y + Hh * 0.5, y + 0.02]) cylinder(group, 0.028, 0.028, l2 + 0.04, 7, postMat, TX1 - 0.04, yy, zc, { rx: Math.PI / 2, outline: 0.012 });
  }

  // ---- little house on the terrace ----
  {
    const hg = new THREE.Group();
    hg.position.set(6.15, TOP_Y + 0.01, -7.62);
    group.add(hg);
    const cream = toon(0xecdcc5, { soft: true });
    const wood = toon(0x6e4c47, { soft: true });
    const roofTex = roofTileTexture(); roofTex.repeat.set(3, 1.1);
    const roofMat = toon(0xffffff, { map: roofTex });
    const slate = toon(0x3b4669, { soft: true });
    // body
    box(hg, 2.56, 1.52, 2.16, cream, 0, 0.76, 0, { outline: 0.032 });
    box(hg, 2.6, 0.18, 2.2, toon(0x7a6560, { soft: true }), 0, 0.09, 0, { outline: 0.02 });
    // timber posts & beams on front face
    for (const x of [-1.25, -0.02, 1.25]) box(hg, 0.1, 1.5, 0.08, wood, x, 0.77, 1.09, { outline: 0.018 });
    box(hg, 2.56, 0.1, 0.08, wood, 0, 1.46, 1.09, { outline: 0.018 });
    box(hg, 2.56, 0.09, 0.08, wood, 0, 0.26, 1.09, { outline: 0.018 });
    // glowing main window (left bay)
    const wx = -0.62, wy = 0.9, ww = 0.96, wh = 0.72;
    box(hg, ww + 0.14, wh + 0.14, 0.065, wood, wx, wy, 1.1, { outline: 0.02 });
    const winMat = new THREE.MeshBasicMaterial({ map: houseWindowTexture(), toneMapped: false });
    plane(hg, ww, wh, winMat, wx, wy, 1.137);
    // mullions
    box(hg, 0.035, wh, 0.035, wood, wx, wy, 1.145, { cast: false });
    box(hg, ww, 0.035, 0.035, wood, wx, wy, 1.145, { cast: false });
    // sill + little flower box
    box(hg, 1.14, 0.06, 0.13, wood, wx, wy - wh / 2 - 0.08, 1.16, { outline: 0.016 });
    box(hg, 0.92, 0.1, 0.12, toon(0x7c8e78, { soft: true }), wx, wy - wh / 2 - 0.16, 1.19, { outline: 0.014 });
    for (let i = 0; i < 5; i++) {
      const fl = new THREE.Mesh(new THREE.SphereGeometry(0.055, 7, 5), toon([0xffb2cc, 0xffd9e5, 0xff96b8, 0xffe6a8][i % 4], { soft: true }));
      fl.position.set(wx - 0.34 + i * 0.17, wy - wh / 2 - 0.07, 1.2 + (i % 2) * 0.03); hg.add(fl);
    }
    // door + small lit pane
    box(hg, 0.5, 1.2, 0.06, toon(0x77534a, { soft: true }), 0.62, 0.72, 1.1, { outline: 0.02 });
    for (let k = -1; k <= 1; k++) box(hg, 0.018, 1.1, 0.014, toon(0x5a3c39, { soft: true }), 0.62 + k * 0.13, 0.72, 1.135, { cast: false });
    box(hg, 0.3, 0.32, 0.03, wood, 0.62, 1.04, 1.13, { outline: 0.014 });
    plane(hg, 0.24, 0.26, basic(0xffd591, { toneMapped: false }), 0.62, 1.04, 1.15);
    const knob = new THREE.Mesh(new THREE.SphereGeometry(0.035, 8, 6), toon(0xd4ad64, { soft: true }));
    knob.position.set(0.82, 0.72, 1.16); hg.add(knob);
    // door step
    box(hg, 0.72, 0.09, 0.3, toon(0xb1a5a1, { soft: true }), 0.62, 0.06, 1.26, { outline: 0.016 });
    // gable triangles
    for (const sx of [-1, 1]) {
      const shape = new THREE.Shape();
      shape.moveTo(-1.08, 1.52); shape.lineTo(1.08, 1.52); shape.lineTo(0, 2.36); shape.closePath();
      const gable = new THREE.Mesh(new THREE.ShapeGeometry(shape), cream);
      gable.rotation.y = sx > 0 ? Math.PI / 2 : -Math.PI / 2;
      gable.scale.x = sx; // keep orientation without mirroring artifact
      gable.position.set(sx * 1.22, 0, 0); gable.castShadow = true; hg.add(gable);
      // gable vent slats
      const vent = box(hg, 0.05, 0.32, 0.38, wood, sx * 1.26, 1.86, 0, { outline: 0.016 });
    }
    // roof slopes
    const angle = Math.atan2(0.84, 1.38);
    for (const side of [-1, 1]) {
      const slab = box(hg, 3.02, 0.09, 1.64, roofMat, 0, 1.52 + 0.42, side * 0.72, { rx: side * angle, outline: 0.03 });
    }
    // ridge cap
    cylinder(hg, 0.1, 0.1, 3.08, 10, slate, 0, 2.39, 0, { rz: Math.PI / 2, outline: 0.026 });
    for (const sx of [-1, 1]) {
      const cap = new THREE.Mesh(new THREE.SphereGeometry(0.11, 10, 8), slate);
      cap.position.set(sx * 1.54, 2.39, 0); hg.add(cap); outlineMesh(cap, 0.02);
    }
    // eave fascia boards
    for (const side of [-1, 1]) box(hg, 3.04, 0.07, 0.06, wood, 0, 1.555, side * 1.4, { outline: 0.016 });

    // ---- rear & side dressing so the house reads from every orbit angle ----
    // back timber frame
    for (const x of [-1.25, 0.02, 1.25]) box(hg, 0.1, 1.5, 0.08, wood, x, 0.77, -1.09, { outline: 0.018 });
    box(hg, 2.56, 0.1, 0.08, wood, 0, 1.46, -1.09, { outline: 0.018 });
    box(hg, 2.56, 0.09, 0.08, wood, 0, 0.26, -1.09, { outline: 0.018 });
    // rear window (left bay)
    box(hg, 0.86, 0.7, 0.06, wood, -0.62, 0.94, -1.1, { outline: 0.02 });
    {
      const rwin = plane(hg, 0.72, 0.56, new THREE.MeshBasicMaterial({ map: houseWindowTexture(), toneMapped: false }), -0.62, 0.94, -1.136);
      rwin.rotation.y = Math.PI; rwin.rotation.z = Math.PI * 0.5;
      box(hg, 0.035, 0.56, 0.035, wood, -0.62, 0.94, -1.145, { cast: false });
      box(hg, 0.72, 0.035, 0.035, wood, -0.62, 0.94, -1.145, { cast: false });
      box(hg, 0.86, 0.055, 0.11, wood, -0.62, 0.56, -1.14, { outline: 0.016 });
    }
    // rear wooden door with small frosted pane
    box(hg, 0.52, 1.22, 0.06, toon(0x6e4c47, { soft: true }), 0.62, 0.73, -1.1, { outline: 0.02 });
    for (let k = -1; k <= 1; k++) box(hg, 0.018, 1.1, 0.014, toon(0x573b38, { soft: true }), 0.62 + k * 0.13, 0.73, -1.135, { cast: false });
    box(hg, 0.3, 0.3, 0.03, wood, 0.62, 1.07, -1.128, { outline: 0.014 });
    plane(hg, 0.24, 0.24, basic(0xffd28c, { toneMapped: false }), 0.62, 1.07, -1.148, { ry: Math.PI });
    // side windows on both gable ends
    for (const sx of [-1, 1]) {
      const sxp = sx * 1.25;
      box(hg, 0.065, 0.68, 0.88, wood, sxp + sx * 0.01, 0.95, -0.12, { outline: 0.02 });
      const sw = plane(hg, 0.72, 0.52, new THREE.MeshBasicMaterial({ color: sx > 0 ? 0xffd08b : 0xf3b77e, toneMapped: false }), sxp + sx * 0.052, 0.95, -0.12, { ry: sx > 0 ? Math.PI / 2 : -Math.PI / 2 });
      // mullions
      box(hg, 0.03, 0.54, 0.035, wood, sxp + sx * 0.06, 0.95, -0.12, { cast: false });
      box(hg, 0.03, 0.035, 0.74, wood, sxp + sx * 0.06, 0.95, -0.12, { cast: false });
      box(hg, 0.12, 0.055, 0.94, wood, sxp + sx * 0.07, 0.58, -0.12, { outline: 0.016 });
    }
    // little outdoor AC unit tucked beside the house on the terrace
    box(hg, 0.52, 0.4, 0.28, toon(0xd7d2cb, { soft: true }), 1.72, 0.3, -0.5, { outline: 0.02 });
    const acFan = new THREE.Mesh(new THREE.CircleGeometry(0.14, 16), toon(0x8a8894, { soft: true }));
    acFan.position.set(1.72, 0.3, -0.642); acFan.rotation.y = Math.PI; hg.add(acFan);
    for (let k = 0; k < 3; k++) box(hg, 0.24, 0.014, 0.02, steelDark, 1.72, 0.23 + k * 0.045, -0.648, { cast: false });
    // little TV antenna
    cylinder(hg, 0.02, 0.025, 1.05, 6, steelDark, -0.72, 2.88, -0.1, { outline: 0.012 });
    for (let i = 0; i < 4; i++) cylinder(hg, 0.013, 0.013, 0.5 - i * 0.05, 5, steelDark, -0.72, 3.1 + i * 0.1, -0.1, { rz: Math.PI / 2 });
    // tiny warm point light spilling from window (fades with dusk too)
    const wl = new THREE.PointLight(0xffb766, 0, 4.5, 2.0);
    wl.position.set(6.15 - 0.62, TOP_Y + 0.9, -7.62 + 1.45); group.add(wl);
    streetLamps.push({ glow: null, light: wl, groundGlow: null, baseIntensity: 8.0, phase: 2.4 });
  }

  // ---- retro vending machine in front of the wall ----
  {
    const vg = new THREE.Group();
    vg.position.set(3.38, 0, -4.6);
    group.add(vg);
    const red = toon(0xd85662, { soft: true });
    const cream = toon(0xf0e3ce, { soft: true });
    box(vg, 1.12, 0.065, 0.64, toon(0xa9a1a5, { soft: true }), 0, 0.032, -0.02, { outline: 0.02 });
    const body = box(vg, 0.98, 1.78, 0.46, red, 0, 0.06 + 0.89, 0, { outline: 0.032 });
    box(vg, 1.02, 0.07, 0.5, cream, 0, 1.87, 0, { outline: 0.022 });
    // feet
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) cylinder(vg, 0.045, 0.05, 0.08, 8, steelDark, sx * 0.4, 0.04, sz * 0.16, { outline: 0.014 });
    // bright front graphic
    const front = plane(vg, 0.9, 1.7, new THREE.MeshBasicMaterial({ map: vendingFrontTexture(), toneMapped: true }), 0, 0.97, 0.233);
    // side graphics
    const sideTex = vendingSideTexture();
    for (const sx of [-1, 1]) {
      const side = plane(vg, 0.42, 1.68, new THREE.MeshBasicMaterial({ map: sideTex, toneMapped: true }), sx * 0.492, 0.97, 0, { ry: sx * Math.PI / 2 });
    }
    // protruding coin panel & delivery slot trims
    box(vg, 0.2, 0.36, 0.035, toon(0xcfc2b3, { soft: true }), 0.31, 0.52, 0.25, { outline: 0.016 });
    box(vg, 0.3, 0.12, 0.04, toon(0x3d3440, { soft: true }), -0.15, 0.27, 0.25, { outline: 0.016 });
    // top mini roof sign
    box(vg, 0.62, 0.11, 0.07, cream, 0, 1.95, 0.03, { outline: 0.018 });
    plane(vg, 0.54, 0.085, new THREE.MeshBasicMaterial({ map: canvasTex(256, 48, (ctx, W, H) => { ctx.fillStyle = '#f6ebd8'; ctx.fillRect(0, 0, W, H); ctx.fillStyle = '#c64f64'; ctx.font = '900 34px ' + FONT_JP; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('DRINK ・ さくら', W / 2, H / 2 + 2); }), toneMapped: true }), 0, 1.95, 0.068);
    // soft light pooling in front of the machine
    const gg = groundGlow(group, 0xffb6a4, 1.9, 1.25, 3.38, 0.075, -3.95, 0.24);
    gg.rotation.x = -Math.PI / 2;
    const vl = new THREE.PointLight(0xffc0a2, 5.0, 3.4, 2.0);
    vl.position.set(3.38, 1.1, -4.0); group.add(vl);
  }

  // ---- climbing ivy on the wall's right edge + pots behind the fence ----
  {
    const ivyMats = [toon(0x4f7f6a, { soft: true }), toon(0x669572, { soft: true }), toon(0x3f6d61, { soft: true })];
    const ivyRng = mulberry32(31415);
    for (let i = 0; i < 16; i++) {
      const m = new THREE.Mesh(new THREE.IcosahedronGeometry(1, 1), ivyMats[i % 3]);
      const s = rr(0.12, 0.24, ivyRng);
      m.scale.set(s, s * rr(0.8, 1.3, ivyRng), s * 0.7);
      const onTop = i < 5;
      if (onTop) m.position.set(rr(7.85, 8.5, ivyRng), TOP_Y + rr(0.18, 0.34, ivyRng), TZ1 + rr(0.04, 0.3, ivyRng));
      else m.position.set(rr(8.2, 8.5, ivyRng), rr(0.95, 1.4, ivyRng) - (i - 5) * rr(0.06, 0.12, ivyRng), TZ1 + rr(0.08, 0.15, ivyRng));
      m.rotation.set(ivyRng() * 3, ivyRng() * 3, 0); m.castShadow = true; group.add(m);
    }
    // greenery behind the fence
    const bushMats = [toon(0x5f8c70, { soft: true }), toon(0x78a17c, { soft: true }), toon(0x4c7967, { soft: true }), toon(0x8aa87d, { soft: true })];
    for (let i = 0; i < 10; i++) {
      const m = new THREE.Mesh(new THREE.IcosahedronGeometry(1, 1), bushMats[i % bushMats.length]);
      const s = rr(0.24, 0.44, ivyRng);
      m.scale.set(s * 1.25, s * 0.9, s);
      m.position.set(3.25 + i * 0.48 + rr(-0.15, 0.15, ivyRng), TOP_Y + s * 0.55 + rr(0, 0.12, ivyRng), -5.28 + rr(-0.22, 0.24, ivyRng));
      m.rotation.y = rr(0, TAU, ivyRng); m.castShadow = true; group.add(m);
      outlineMesh(m, 0.026);
      // hydrangea-like flower clusters
      if (i % 2 === 1) {
        const col = [0xb298e6, 0x8fb2ee, 0xf0a9cc, 0xc4b2f0][i % 4];
        for (let k = 0; k < 4; k++) {
          const fl = new THREE.Mesh(new THREE.IcosahedronGeometry(0.085, 1), toon(col, { soft: true }));
          fl.position.copy(m.position).add(new THREE.Vector3(rr(-0.2, 0.2, ivyRng), s * 0.55 + rr(0, 0.1, ivyRng), rr(0.05, 0.24, ivyRng)));
          fl.castShadow = true; group.add(fl);
        }
      }
    }
    // potted plants on the terrace near the house
    for (const [px, pz] of [[4.6, TZ1 - 0.38], [7.7, TZ1 - 0.42]]) {
      cylinder(group, 0.16, 0.12, 0.26, 10, toon(0xc47c62, { soft: true }), px, TOP_Y + 0.13, pz, { outline: 0.018 });
      for (let k = 0; k < 3; k++) {
        const b = new THREE.Mesh(new THREE.IcosahedronGeometry(1, 1), bushMats[(k + 1) % 4]);
        const s = 0.18 - k * 0.025;
        b.scale.set(s, s * 1.1, s); b.position.set(px + (k - 1) * 0.1, TOP_Y + 0.38 + k * 0.08, pz + (k % 2) * 0.03);
        group.add(b);
      }
    }
  }

  // ---------------------------------------------------------------------------
  // Update
  // ---------------------------------------------------------------------------
  function update(time, dt, env = {}) {
    const dusk = env.dusk ?? 1;
    // lamps fade in smoothly with individual flicker at the start
    for (const l of streetLamps) {
      const k = clamp(dusk * 1.06 - (l.phase ?? 0) * 0.025, 0, 1);
      const on = smoothstep(0.02, 1.0, k);
      if (l.light) l.light.intensity = (l.baseIntensity ?? 16) * on;
      if (l.glow) l.glow.material.opacity = 0.84 * on;
      if (l.groundGlow) l.groundGlow.material.opacity = 0.34 * on;
    }
    lampGlassMat.color.copy(lampOff).lerp(lampOn, smoothstep(0.0, 0.85, dusk));
    // traffic signal cycle: green → yellow → red
    const cyc = (time + 2.0) % 18.0;
    const active = cyc < 8.0 ? 0 : cyc < 10.3 ? 1 : 2;
    signalState.active = active;
    for (let i = 0; i < 3; i++) {
      const on = i === active ? 1 : 0;
      signalState.lensMats[i].color.setHex(signalState.colorsOff[i]).lerp(new THREE.Color(signalState.colorsOn[i]), on);
      signalState.glows[i].material.opacity = on * (0.5 + 0.06 * Math.sin(time * 3.1 + i));
    }
    // overhead wires: gentle pendulum sway anchored at the start pole
    for (const w of wires) {
      const s = Math.sin(time * w.speed + w.phase), c = Math.cos(time * w.speed * 0.83 + w.phaseY);
      w.pivot.rotation.z = s * w.amp;
      w.pivot.rotation.x = c * w.amp * 0.65;
    }
  }

  return { update, streetLamps, signalState };
}
