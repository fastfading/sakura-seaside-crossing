import * as THREE from 'three';
import {
  RF_POS, RF_ROT, RAIL_TOP_Y, DECK_TOP_Y, GAUGE_HALF, PORTAL_X, PALETTE,
} from './config.js';
import {
  box, cylinder, plane, outlineMesh, toon, std, basic, mulberry32, rr, TAU, clamp, lerp, smoothstep, mat4,
  UNIT_BOX, UNIT_PLANE,
} from './utils.js';
import {
  brickTextures, stoneWallTexture, ballastTexture, woodGrainTexture, crossingDeckTextures,
  concreteTexture, stripeTexture, tunnelNamePlate, roadTextTexture,
} from './textures.js';

export function buildRailway(scene) {
  // ---------------------------------------------------------------------------
  // Track frame: local +X = along the rails, local +Z = across toward the sea
  // ---------------------------------------------------------------------------
  const rf = new THREE.Group();
  rf.position.copy(RF_POS);
  rf.rotation.y = RF_ROT;
  rf.name = 'trackFrame';
  scene.add(rf);
  const rng = mulberry32(77001);

  // ---------------------------------------------------------------------------
  // Ballast bed + loose ballast stones
  // ---------------------------------------------------------------------------
  const ballastMap = ballastTexture(); ballastMap.repeat.set(10, 1.6);
  const ballastGeo = new THREE.PlaneGeometry(20.8, 2.85, 54, 9);
  ballastGeo.rotateX(-Math.PI / 2);
  {
    const pos = ballastGeo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), z = pos.getZ(i), az = Math.abs(z);
      const shoulder = 1 - smoothstep(0.62, 1.36, az);
      const crown = 0.052 * shoulder + 0.012;
      const bump = (Math.sin(x * 3.7 + z * 1.9) * 0.006 + Math.sin(x * 9.1 - z * 5.3) * 0.005) * shoulder;
      pos.setY(i, crown + bump);
    }
    ballastGeo.computeVertexNormals();
  }
  const ballastMat = toon(0xffffff, { map: ballastMap });
  const ballast = new THREE.Mesh(ballastGeo, ballastMat);
  ballast.receiveShadow = true;
  ballast.castShadow = false;
  rf.add(ballast);

  // scattered 3D ballast stones
  {
    const stoneGeo = new THREE.IcosahedronGeometry(1, 0);
    const stoneMat = toon(0xffffff, { soft: true });
    const palette = [0x9b8e9a, 0xbcb0b5, 0x83798f, 0xc7ada6, 0xd5c6bb, 0x776e88, 0xa58f99, 0xddcfc4, 0x94828e, 0x6b647d].map(c => new THREE.Color(c));
    const count = 1040;
    const mesh = new THREE.InstancedMesh(stoneGeo, stoneMat, count);
    const dummy = new THREE.Object3D();
    let n = 0;
    while (n < count) {
      const side = rng() < 0.5 ? -1 : 1;
      const t = rr(-9.4, 9.4, rng);
      // mostly along the shoulders, a few between sleepers
      let s;
      if (rng() < 0.78) s = side * rr(0.62, 1.28, rng);
      else s = rr(-1.15, 1.15, rng);
      if (Math.abs(t) < 1.5 && Math.abs(s) < 1.26) continue;          // under crossing deck
      if (Math.abs(s) < 0.62 && Math.abs(s) > 0.36 && rng() < 0.6) continue; // rail zone
      const shoulder = 1 - smoothstep(0.62, 1.36, Math.abs(s));
      const base = 0.012 + 0.052 * shoulder;
      const big = rng() < 0.08;
      const sx = rr(0.03, 0.062, rng) * (big ? 1.6 : 1);
      const sy = rr(0.022, 0.045, rng) * (big ? 1.35 : 1);
      const sz = rr(0.03, 0.06, rng) * (big ? 1.5 : 1);
      dummy.position.set(t, base + sy * rr(0.15, 0.55, rng), s);
      dummy.rotation.set(rr(0, TAU, rng), rr(0, TAU, rng), rr(0, TAU, rng));
      dummy.scale.set(sx, sy, sz);
      dummy.updateMatrix();
      mesh.setMatrixAt(n, dummy.matrix);
      mesh.setColorAt(n, palette[Math.floor(rng() * palette.length)]);
      n++;
    }
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    mesh.castShadow = false; mesh.receiveShadow = true;
    rf.add(mesh);
  }

  // ---------------------------------------------------------------------------
  // Rails, sleepers, fasteners, joint bars
  // ---------------------------------------------------------------------------
  const woodMap = woodGrainTexture();
  const sleeperMats = [0x9c7e6c, 0x8f7263, 0xa88a74, 0x816762, 0x977e74, 0xb09278, 0xc39c7e].map(c => toon(c, { map: woodMap }));
  const railBaseMat = toon(0x6c514d, { soft: true });
  const railWebMat = toon(0x5b4649, { soft: true });
  const railHeadMat = toon(0x8b7066, { soft: true });
  const railShineMat = std(0xffe3bc, { metalness: 0.92, roughness: 0.18, emissive: 0x7a3f1d, emissiveIntensity: 0.45 });
  const plateMat = toon(0x4d4352, { soft: true });
  const clipMat = toon(0x6e6068, { soft: true });

  const sleeperPositions = [];
  for (let t = -9.42; t <= 9.42; t += 0.43) {
    if (Math.abs(t) < 1.34) continue;
    sleeperPositions.push(t + rr(-0.015, 0.015, rng));
  }
  const railLen = 19.55;
  for (const s of [-GAUGE_HALF, GAUGE_HALF]) {
    box(rf, railLen, 0.022, 0.122, railBaseMat, 0, 0.141, s, { cast: true });
    box(rf, railLen, 0.056, 0.038, railWebMat, 0, 0.180, s, { cast: true });
    box(rf, railLen, 0.038, 0.072, railHeadMat, 0, 0.225, s, { cast: true });
    box(rf, railLen, 0.009, 0.076, railShineMat, 0, 0.2455, s, { cast: false });
    // thin ink line on the foot shadow
    box(rf, railLen, 0.012, 0.132, toon(0x2f2435, { soft: true }), 0, 0.129, s, { cast: false });
  }
  // guard rails inside the gauge across the deck
  for (const s of [-0.34, 0.34]) {
    box(rf, 2.74, 0.028, 0.044, railWebMat, 0, 0.164, s, { cast: false });
    box(rf, 2.74, 0.036, 0.056, railHeadMat, 0, 0.195, s, { cast: false });
    box(rf, 2.74, 0.008, 0.06, railShineMat, 0, 0.215, s, { cast: false });
  }

  // sleepers
  const sleeperGeo = new THREE.BoxGeometry(0.205, 0.07, 1.62);
  sleeperPositions.forEach((t, i) => {
    const mat = sleeperMats[i % sleeperMats.length];
    const m = new THREE.Mesh(sleeperGeo, mat);
    m.position.set(t, 0.086, rr(-0.018, 0.018, rng));
    m.rotation.y = rr(-0.012, 0.012, rng);
    m.castShadow = true; m.receiveShadow = true;
    rf.add(m);
    // dark end-grain accents & weathering cuts
    if (i % 3 === 0) {
      box(rf, 0.028, 0.012, 0.22, toon(0x604a49, { soft: true }), t + rr(-0.07, 0.07, rng), 0.126, rr(-0.55, 0.55, rng), { cast: false, ry: rr(-0.2, 0.2, rng) });
    }
  });

  // tie plates, clips and spikes via instancing
  {
    const n = sleeperPositions.length;
    const plates = new THREE.InstancedMesh(UNIT_BOX, plateMat, n * 2);
    const clips = new THREE.InstancedMesh(UNIT_BOX, clipMat, n * 8);
    const bolts = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.017, 0.017, 0.02, 6), clipMat, n * 4);
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler();
    let pi = 0, ci = 0, bi = 0;
    for (const t of sleeperPositions) {
      for (const s of [-GAUGE_HALF, GAUGE_HALF]) {
        // tie plate
        q.setFromEuler(e.set(0, 0, 0));
        m4.compose(new THREE.Vector3(t, 0.13, s), q, new THREE.Vector3(0.17, 0.016, 0.23));
        plates.setMatrixAt(pi++, m4);
        // clips on both sides, 2 per side
        for (const side of [-1, 1]) {
          for (const dx of [-0.05, 0.05]) {
            q.setFromEuler(e.set(0, 0, 0));
            m4.compose(new THREE.Vector3(t + dx, 0.145, s + side * 0.085), q, new THREE.Vector3(0.038, 0.03, 0.07));
            clips.setMatrixAt(ci++, m4);
          }
        }
        // two spikes
        for (const side of [-1, 1]) {
          q.setFromEuler(e.set(0, 0, 0));
          m4.compose(new THREE.Vector3(t, 0.156, s + side * 0.075), q, new THREE.Vector3(1, 1, 1));
          bolts.setMatrixAt(bi++, m4);
        }
      }
    }
    plates.instanceMatrix.needsUpdate = true; clips.instanceMatrix.needsUpdate = true; bolts.instanceMatrix.needsUpdate = true;
    plates.castShadow = false; plates.receiveShadow = true; clips.castShadow = false; clips.receiveShadow = true; bolts.castShadow = false;
    rf.add(plates, clips, bolts);
  }

  // rail joint bars with bolt heads
  for (const jt of [-6.45, 6.45]) {
    for (const s of [-GAUGE_HALF, GAUGE_HALF]) {
      for (const side of [-1, 1]) {
        box(rf, 0.42, 0.075, 0.026, toon(0x493f4e, { soft: true }), jt, 0.18, s + side * 0.038, { cast: false });
        for (const dx of [-0.13, -0.045, 0.045, 0.13]) {
          cylinder(rf, 0.019, 0.019, 0.018, 6, clipMat, jt + dx, 0.18, s + side * 0.056, { rx: Math.PI / 2, cast: false });
        }
      }
    }
  }

  // ---------------------------------------------------------------------------
  // Crossing deck: anti-slip outer panels, grooved inner concrete panels, ramps
  // ---------------------------------------------------------------------------
  const deckTex = crossingDeckTextures();
  deckTex.inner.center.set(0.5, 0.5); deckTex.inner.rotation = Math.PI / 2;
  const deckOuterMat = std(0xffffff, { map: deckTex.outer, roughness: 0.42, metalness: 0.35 });
  const deckInnerMat = std(0xffffff, { map: deckTex.inner, roughness: 0.6, metalness: 0.08 });
  const deckSideMat = toon(0x4d4557, { soft: true });
  const panelMats = [deckSideMat, deckSideMat, deckOuterMat, deckSideMat, deckSideMat, deckSideMat];
  const innerMats = [deckSideMat, deckSideMat, deckInnerMat, deckSideMat, deckSideMat, deckSideMat];
  const segX = [-0.945, -0.315, 0.315, 0.945];
  const panelH = 0.075;
  for (const cx of segX) {
    // inner concrete panel between the rails
    const inner = new THREE.Mesh(UNIT_BOX, innerMats);
    inner.scale.set(0.60, panelH, 0.74); inner.position.set(cx, DECK_TOP_Y - panelH / 2, 0);
    inner.receiveShadow = true; inner.castShadow = false; rf.add(inner);
    for (const side of [-1, 1]) {
      const outer = new THREE.Mesh(UNIT_BOX, panelMats);
      outer.scale.set(0.60, panelH, 0.565); outer.position.set(cx, DECK_TOP_Y - panelH / 2, side * 0.868);
      outer.receiveShadow = true; outer.castShadow = false; rf.add(outer);
      // recessed bolt heads
      for (const dx of [-0.22, 0.22]) {
        for (const dz of [-0.2, 0.2]) {
          cylinder(rf, 0.019, 0.019, 0.014, 6, toon(0x3f3749), cx + dx, DECK_TOP_Y + 0.004, side * 0.868 + dz, { cast: false });
        }
      }
    }
  }
  // steel edge angles and worn yellow safety lines
  for (const side of [-1, 1]) {
    box(rf, 2.62, 0.06, 0.035, toon(0x4b4355), 0, DECK_TOP_Y - 0.02, side * 1.165, { outline: 0.018, cast: false });
    plane(rf, 2.52, 0.04, toon(0xe8c369, { soft: true }), 0, DECK_TOP_Y + 0.006, side * 1.095, { rx: -Math.PI / 2, receive: true });
    // bolts along the edge angle
    for (let x = -1.2; x <= 1.2; x += 0.4) cylinder(rf, 0.017, 0.017, 0.014, 6, clipMat, x, DECK_TOP_Y + 0.012, side * 1.165, { cast: false });
  }
  // lifting rings on the outer panels
  for (const [x, z] of [[-1.13, 1.02], [1.13, 1.02], [-1.13, -1.02], [1.13, -1.02]]) {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.045, 0.013, 5, 12, Math.PI), toon(0x4b4254));
    ring.position.set(x, DECK_TOP_Y + 0.008, z); ring.rotation.x = -Math.PI / 2; ring.rotation.z = 0;
    rf.add(ring);
  }
  // flangeway darkness strips inside/outside the rails
  for (const s of [-GAUGE_HALF, GAUGE_HALF]) {
    for (const side of [-1, 1]) box(rf, 2.6, 0.02, 0.07, basic(0x241c2d), 0, 0.142, s + side * 0.105, { cast: false, receive: false });
  }

  // ramps from path level up to the deck
  {
    const rampMat = toon(0xaba1a2, { soft: true });
    const h = DECK_TOP_Y - 0.055;
    const len = 0.42;
    const ang = Math.atan2(h, len);
    for (const side of [-1, 1]) {
      const zc = side * (1.16 + len * 0.48);
      const r = box(rf, 1.98, 0.055, len, rampMat, 0, 0.055 + h / 2 - 0.024, zc, { rx: side * ang, outline: 0.02 });
      // thin steel nosing at the deck edge
      box(rf, 2.02, 0.022, 0.065, toon(0x5d5567), 0, DECK_TOP_Y - 0.007, side * 1.165, { outline: 0.015, cast: false });
    }
    // side wedges filling path-edge to ramp (subtle curbs)
    for (const side of [-1, 1]) {
      for (const sx of [-1, 1]) {
        box(rf, 0.07, 0.10, len + 0.06, toon(0x968c95), sx * 1.03, 0.10, side * (1.16 + len * 0.48), { rx: side * ang, outline: 0.016, cast: false });
      }
    }
  }

  // ---------------------------------------------------------------------------
  // Stone-brick path (both sides of the crossing)
  // ---------------------------------------------------------------------------
  const bricks = brickTextures();
  const pathMat = std(0xffffff, { map: bricks.map, bumpMap: bricks.bump, bumpScale: 0.035, roughness: 0.35, metalness: 0.08, envMapIntensity: 1.15 });
  function pathGeometry(width, len) {
    const g = new THREE.PlaneGeometry(width, len, 1, 1);
    g.rotateX(-Math.PI / 2);
    const uv = g.attributes.uv;
    const sx = width / 1.42, sz = len / 1.42;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * sx, uv.getY(i) * sz);
    uv.needsUpdate = true;
    return g;
  }
  const coastStart = 1.54, coastEnd = 4.60, inlandStart = -1.54, inlandEnd = -5.02;
  {
    const lenC = coastEnd - coastStart;
    const pg = pathGeometry(1.92, lenC);
    const p = new THREE.Mesh(pg, pathMat);
    p.position.set(0, 0.056, (coastStart + coastEnd) / 2); p.receiveShadow = true; rf.add(p);
    const lenI = Math.abs(inlandEnd - inlandStart);
    const pgI = pathGeometry(1.92, lenI);
    const pI = new THREE.Mesh(pgI, pathMat);
    pI.position.set(0, 0.056, (inlandStart + inlandEnd) / 2); pI.receiveShadow = true; rf.add(pI);
  }
  // stone curbs along the path edges
  {
    const curbCols = [0xb2a7a5, 0xa59aa0, 0xbdb0a7, 0x998f9c, 0xc0b2a6];
    function curbs(z0, z1) {
      const dir = Math.sign(z1 - z0), total = Math.abs(z1 - z0);
      let d = 0;
      while (d < total - 0.05) {
        const len = Math.min(rr(0.34, 0.62, rng), total - d);
        for (const sx of [-1, 1]) {
          box(rf, 0.085, 0.075, len - 0.018, toon(curbCols[Math.floor(rng() * curbCols.length)], { soft: true }), sx * 1.015, 0.06, z0 + dir * (d + len / 2), { outline: 0.014, ry: rr(-0.02, 0.02, rng) });
        }
        d += len;
      }
    }
    curbs(coastStart, coastEnd - 0.05);
    curbs(inlandStart, inlandEnd + 0.04);
    // end curb pieces
    for (const sx of [-1, 1]) {
      box(rf, 0.09, 0.085, 0.12, toon(0xb0a4a3, { soft: true }), sx * 1.015, 0.062, coastEnd - 0.05, { outline: 0.014 });
    }
  }
  // drain grates across the stone path
  for (const zc of [2.35, -2.65]) {
    const gc = new THREE.Group(); gc.position.set(0, 0.058, zc); rf.add(gc);
    box(gc, 1.84, 0.025, 0.11, toon(0x554c5e), 0, 0.012, 0, { cast: false, outline: 0.012 });
    for (let k = -7; k <= 7; k++) box(gc, 0.045, 0.012, 0.078, basic(0x261e2d), k * 0.105, 0.024, 0, { cast: false, receive: false });
  }
  // painted stop line + faded "止まれ" on the coast-bound path
  {
    plane(rf, 1.7, 0.09, toon(0xf1e8dc, { soft: true }), 0, 0.059, 4.32, { rx: -Math.PI / 2, receive: true });
    const txtMat = basic(0xffffff, { map: roadTextTexture('止まれ', 'rgba(244,236,224,.82)', 768, 256), transparent: true, depthWrite: false });
    const txt = plane(rf, 1.34, 0.44, txtMat, 0, 0.062, 3.82, { rx: -Math.PI / 2 });
    // text aligned so riders approaching the road can read it
    txt.rotation.z = 0;
    txt.renderOrder = 1;
  }
  // small median drain covers / manhole accents on the inland path
  const cover = cylinder(rf, 0.16, 0.16, 0.012, 16, toon(0x635a68), 0, 0.066, -3.75, { cast: false });
  for (const r of [0.055, 0.1]) {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(r, 0.008, 5, 18), toon(0x453c4d));
    ring.rotation.x = Math.PI / 2; ring.position.set(0, 0.075, -3.75); rf.add(ring);
  }

  // ---------------------------------------------------------------------------
  // Low stone walls flanking the track
  // ---------------------------------------------------------------------------
  const stoneTex = stoneWallTexture(12);
  const capCols = [0xa9a5ae, 0x9a98a6, 0xb7aead, 0x8e8f9f, 0xaaa0a4, 0xc1b5ad, 0x9195a3];
  const wallSegments = [];
  for (const side of [-1, 1]) {
    wallSegments.push({ s: side * 1.53, t0: 1.72, t1: 9.25 });
    wallSegments.push({ s: side * 1.53, t0: -9.25, t1: -1.72 });
  }
  for (const seg of wallSegments) {
    const len = seg.t1 - seg.t0;
    const cx = (seg.t0 + seg.t1) / 2;
    const tex = stoneTex.clone(); tex.repeat.set(len / 1.25, 1); tex.needsUpdate = true;
    const wallMat = toon(0xffffff, { map: tex });
    const body = box(rf, len, 0.46, 0.27, wallMat, cx, 0.23, seg.s, { outline: 0.024 });
    // bottom plinth
    box(rf, len + 0.06, 0.09, 0.34, toon(0x726a7e, { soft: true }), cx, 0.045, seg.s, { outline: 0.018 });
    // irregular coping stones
    let t = seg.t0 + 0.02;
    while (t < seg.t1 - 0.05) {
      const w = Math.min(rr(0.3, 0.58, rng), seg.t1 - t - 0.01);
      const mat = toon(capCols[Math.floor(rng() * capCols.length)], { soft: true });
      const cap = box(rf, w - 0.018, rr(0.075, 0.105, rng), rr(0.34, 0.39, rng), mat, t + w / 2, 0.50 + rr(-0.008, 0.014, rng), seg.s + rr(-0.018, 0.018, rng), { outline: 0.022, ry: rr(-0.02, 0.02, rng) });
      t += w;
    }
    // mossy / climbing foliage tufts tucked against the wall base (small, static detail)
    for (let k = 0; k < Math.floor(len / 1.3); k++) {
      const mt = rr(seg.t0 + 0.3, seg.t1 - 0.3, rng);
      const ms = seg.s + (rng() > 0.5 ? 1 : -1) * rr(0.16, 0.22, rng);
      const moss = new THREE.Mesh(new THREE.IcosahedronGeometry(1, 0), toon(rng() > 0.5 ? 0x6f9070 : 0x829c72, { soft: true }));
      moss.scale.set(rr(0.12, 0.22, rng), rr(0.07, 0.12, rng), rr(0.1, 0.16, rng));
      moss.position.set(mt, 0.065, ms); moss.rotation.y = rng() * TAU; rf.add(moss);
    }
  }
  // gateway stone pillars at the four crossing corners
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    const px = sx * 1.70, pz = sz * 1.53;
    box(rf, 0.48, 0.72, 0.48, toon(0xa8a3ac, { soft: true }), px, 0.36, pz, { outline: 0.028 });
    box(rf, 0.58, 0.09, 0.58, toon(0xbcb3b1, { soft: true }), px, 0.765, pz, { outline: 0.024 });
    // carved inset plaque
    box(rf, 0.25, 0.3, 0.02, toon(0x8e8a99, { soft: true }), px, 0.4, pz + sz * 0.245, { outline: 0.012 });
    // little stone cap + moss
    const fin = new THREE.Mesh(new THREE.SphereGeometry(0.12, 8, 6), toon(0xb6b0b6, { soft: true }));
    fin.scale.y = 0.55; fin.position.set(px, 0.87, pz); fin.castShadow = true; rf.add(fin); outlineMesh(fin, 0.02);
  }

  // ---------------------------------------------------------------------------
  // Tunnel portals + grassy mounds at both ends of the track
  // ---------------------------------------------------------------------------
  const concreteMap = concreteTexture(5, '#b3a7a6');
  function buildPortal(side) {
    const g = new THREE.Group();
    const px = side * PORTAL_X;
    // facade with arched opening, extruded along local X
    const w = 3.45, h = 2.98, ow = 1.76, oh = 2.24;
    const shape = new THREE.Shape();
    shape.moveTo(-w / 2, 0); shape.lineTo(w / 2, 0); shape.lineTo(w / 2, h - 0.3);
    shape.quadraticCurveTo(w / 2, h, w / 2 - 0.3, h); shape.lineTo(-w / 2 + 0.3, h);
    shape.quadraticCurveTo(-w / 2, h, -w / 2, h - 0.3); shape.closePath();
    const hole = new THREE.Path();
    const r = ow / 2;
    hole.moveTo(-r, 0); hole.lineTo(-r, oh - r); hole.absarc(0, oh - r, r, Math.PI, 0, true); hole.lineTo(r, 0); hole.closePath();
    shape.holes.push(hole);
    const geo = new THREE.ExtrudeGeometry(shape, { depth: 0.42, bevelEnabled: false, curveSegments: 14 });
    const tex = concreteMap.clone(); tex.repeat.set(0.8, 0.8); tex.needsUpdate = true;
    const mat = toon(0xf2e8e0, { map: tex });
    const face = new THREE.Mesh(geo, mat);
    // rotation: shape x -> local -Z (s), extrusion -> local X
    face.rotation.y = side === 1 ? Math.PI / 2 : -Math.PI / 2;
    face.position.set(px, 0, 0);
    face.castShadow = true; face.receiveShadow = true;
    g.add(face);
    outlineMesh(face, 0.035);

    // arch stone surround ring
    const ringShape = new THREE.Shape();
    const or = r + 0.22, oy = oh - r;
    ringShape.moveTo(-or, 0); ringShape.lineTo(-or, oy); ringShape.absarc(0, oy, or, Math.PI, 0, true); ringShape.lineTo(or, 0);
    ringShape.lineTo(r, 0); ringShape.lineTo(r, oy); ringShape.absarc(0, oy, r, 0, Math.PI, false); ringShape.lineTo(-r, 0); ringShape.closePath();
    const ringGeo = new THREE.ExtrudeGeometry(ringShape, { depth: 0.1, bevelEnabled: false, curveSegments: 16 });
    const ring = new THREE.Mesh(ringGeo, toon(0xc9bbae, { soft: true }));
    ring.rotation.y = face.rotation.y;
    // place ring just in front of the facade, toward the crossing
    const frontT = side * (PORTAL_X - 0.085);
    ring.position.set(frontT, 0.0, 0);
    ring.castShadow = true; ring.receiveShadow = true; g.add(ring);
    // keystone
    const keystone = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.34, 0.34), toon(0xd6c8b8, { soft: true }));
    keystone.position.set(side * (PORTAL_X - 0.13), oh + 0.02, 0);
    keystone.castShadow = true; g.add(keystone); outlineMesh(keystone, 0.022);

    // nameplate
    const plate = new THREE.Mesh(new THREE.PlaneGeometry(1.25, 0.31), new THREE.MeshBasicMaterial({ map: tunnelNamePlate('桜ヶ浜隧道'), toneMapped: true }));
    plate.position.set(side * (PORTAL_X - 0.24), h - 0.34, 0);
    plate.rotation.y = side === 1 ? -Math.PI / 2 : Math.PI / 2;
    g.add(plate);
    // plate frame
    const frameMat = toon(0x6f6067, { soft: true });
    // hazard chevron plates on the doorway flanks
    const hazardMat = new THREE.MeshBasicMaterial({ map: stripeTexture('#f2c545', '#2c2532', 6, true) });
    for (const sz of [-1, 1]) {
      const haz = new THREE.Mesh(new THREE.PlaneGeometry(0.38, 0.24), hazardMat);
      haz.position.set(side * (PORTAL_X - 0.235), 1.28, sz * 1.36);
      haz.rotation.y = side === 1 ? -Math.PI / 2 : Math.PI / 2;
      g.add(haz);
    }

    // dark mouth backdrop (train gets clipped at the portal plane, this closes the view)
    const dark = new THREE.Mesh(new THREE.PlaneGeometry(2.1, 2.6), new THREE.MeshBasicMaterial({ color: 0x15101f, side: THREE.DoubleSide }));
    dark.position.set(side * (PORTAL_X + 0.03), 1.28, 0);
    dark.rotation.y = side === 1 ? -Math.PI / 2 : Math.PI / 2;
    g.add(dark);
    // faint interior wall hints inside the mouth so the opening reads with depth
    for (const sz of [-1, 1]) {
      box(g, 0.36, 1.4, 0.05, toon(0x2b2435, { soft: true }), side * (PORTAL_X + 0.2), 0.72, sz * 0.84, { cast: false, receive: false });
    }
    // tunnel inner floor shadow
    box(g, 0.46, 0.05, 1.9, new THREE.MeshBasicMaterial({ color: 0x171222 }), side * (PORTAL_X + 0.21), 0.06, 0, { cast: false, receive: false });

    // concrete wing walls
    const wingTex = stoneTex.clone(); wingTex.repeat.set(1.2, 0.8); wingTex.needsUpdate = true;
    for (const sz of [-1, 1]) {
      box(g, 0.75, 1.4, 0.24, toon(0xd9cdc4, { map: wingTex }), side * (PORTAL_X + 0.38), 0.7, sz * 1.86, { outline: 0.028, ry: sz * 0.18 });
    }

    // grassy mound behind the portal
    const moundMat = toon(0xffffff, { map: (() => { const t = grassTexForMound(); return t; })() });
    function grassTexForMound() {
      const t = grassTextureBase.clone(); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(1.5, 1.5); t.needsUpdate = true; return t;
    }
    function addMound(tx, ty, tz, sx, sy, sz, col) {
      const geo = new THREE.SphereGeometry(1, 20, 14);
      const m = new THREE.Mesh(geo, toon(col, { map: moundMat.map, soft: true }));
      m.position.set(side * tx, ty, tz); m.scale.set(sx, sy, sz); m.castShadow = true; m.receiveShadow = true;
      g.add(m);
      outlineMesh(m, 0.035);
      return m;
    }
    addMound(PORTAL_X + 0.5, 1.24, 0, 0.45, 1.78, 2.05, 0xdde7ce);
    for (const sz of [-1, 1]) {
      addMound(PORTAL_X + 0.25, 0.78, sz * 1.88, 0.46, 1.15, 0.62, 0xcfdabf);
    }
    // bushes / small flowering shrubs sitting on the mound
    const shrubMat = toon(0x68906f, { soft: true });
    const shrubMat2 = toon(0x7fa47c, { soft: true });
    const shrubMat3 = toon(0x8aaa7c, { soft: true });
    const shrubRng = mulberry32(side === 1 ? 881 : 882);
    for (let i = 0; i < 9; i++) {
      const szList = [-1.36, -1.02, -0.62, -0.22, 0.18, 0.56, 0.94, 1.3, 1.48];
      const sz = szList[i] + rr(-0.06, 0.06, shrubRng);
      const sx = PORTAL_X + 0.33 + rr(0.02, 0.14, shrubRng);
      const ex = (sx - (PORTAL_X + 0.5)) / 0.45, ez = sz / 2.05;
      const topAt = 1.24 + 1.78 * Math.sqrt(Math.max(0.06, 1 - ex * ex - ez * ez)) + rr(-0.08, 0.06, shrubRng);
      const sh = new THREE.Mesh(new THREE.IcosahedronGeometry(1, 1), [shrubMat, shrubMat2, shrubMat3][i % 3]);
      const sc = rr(0.2, 0.36, shrubRng);
      sh.scale.set(sc * 1.12, sc * 0.76, sc); sh.position.set(side * sx, topAt + sc * 0.42, sz);
      sh.castShadow = true; sh.rotation.y = rr(0, TAU, shrubRng); g.add(sh); outlineMesh(sh, 0.024);
      if (i % 2 === 0) {
        const fl = new THREE.Mesh(new THREE.SphereGeometry(0.075, 7, 5), toon(i === 0 ? 0xffc0d5 : i % 4 === 0 ? 0xcbb5f0 : 0xffe6ee, { soft: true }));
        fl.position.copy(sh.position).add(new THREE.Vector3(side * -0.1, sc * 0.48, 0.16)); g.add(fl);
      }
    }
    rf.add(g);
  }
  // share one grass texture for the mounds (global to this closure)
  const grassTextureBase = (() => {
    // simple grass texture built locally to avoid circular imports
    const c = document.createElement('canvas'); c.width = 256; c.height = 256; const x = c.getContext('2d');
    x.fillStyle = '#7f946c'; x.fillRect(0, 0, 256, 256);
    const r0 = mulberry32(123);
    for (let i = 0; i < 900; i++) { x.strokeStyle = ['#a8b27f', '#648665', '#b6ab7a', '#56785d'][Math.floor(r0() * 4)]; x.globalAlpha = rr(0.3, 0.8, r0); x.lineWidth = rr(1, 2, r0); const px = r0() * 256, py = r0() * 256, l = rr(3, 8, r0); x.beginPath(); x.moveTo(px, py); x.lineTo(px + rr(-3, 3, r0), py - l); x.stroke(); }
    x.globalAlpha = 1;
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; return t;
  })();
  buildPortal(1);
  buildPortal(-1);

  return { rf, sleeperPositions };
}
