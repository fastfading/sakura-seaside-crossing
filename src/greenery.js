import * as THREE from 'three';
import { rfToWorld, worldToRf, PALETTE } from './config.js';
import {
  box, cylinder, plane, outlineMesh, toon, std, basic, mulberry32, rr, clamp, lerp, TAU, glowSprite, groundGlow,
  canvasTex, mergeTransformed, mat4, makeCanvas,
} from './utils.js';
import { FONT_JP } from './textures.js';

function makeGrassGeometry() {
  const positions = [], uvs = [];
  const blades = 7;
  const rng = mulberry32(5566);
  for (let b = 0; b < blades; b++) {
    const ang = (b / blades) * TAU + rr(-0.3, 0.3, rng);
    const lean = rr(0.1, 0.45, rng);
    const h = rr(0.19, 0.32, rng);
    const w = rr(0.028, 0.045, rng);
    const ox = Math.cos(ang) * rr(0.01, 0.06, rng), oz = Math.sin(ang) * rr(0.01, 0.06, rng);
    const dx = Math.cos(ang), dz = Math.sin(ang);
    const px = -dz, pz = dx; // side vector
    const segs = 2;
    let prevL = null, prevR = null, prevY = 0, prevOff = 0;
    for (let s = 0; s <= segs; s++) {
      const t = s / segs;
      const y = h * t;
      const width = w * (1 - t * 0.85);
      const off = lean * h * t * t;
      const cx = ox + dx * off + px * 0, cz = oz + dz * off;
      const lx = cx - px * width / 2, lz = cz - pz * width / 2;
      const rx = cx + px * width / 2, rz = cz + pz * width / 2;
      if (s > 0) {
        positions.push(prevL[0], prevL[1], prevL[2], prevR[0], prevR[1], prevR[2], lx, y, lz);
        positions.push(prevR[0], prevR[1], prevR[2], rx, y, rz, lx, y, lz);
        uvs.push(0, prevY, 1, prevY, 0, t, 1, prevY, 1, t, 0, t);
      }
      prevL = [lx, y, lz]; prevR = [rx, y, rz]; prevY = t;
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  g.computeVertexNormals();
  return g;
}

function makeFlowerGeometry() {
  // tiny 5-petal wildflower lying mostly flat
  const petal = new THREE.CircleGeometry(0.5, 5);
  petal.scale(0.42, 0.72, 1);
  petal.translate(0, 0.52, 0);
  const items = [];
  for (let i = 0; i < 5; i++) items.push({ geo: petal, matrix: mat4([0, 0, 0], [0, 0, (i / 5) * TAU], [1, 1, 1]) });
  return mergeTransformed(items);
}

export function buildGreenery(scene, bases) {
  const group = new THREE.Group();
  group.name = 'greenery';
  scene.add(group);
  const rng = mulberry32(616161);
  const baseA = bases.baseA, baseB = bases.baseB;

  // ---------------------------------------------------------------------------
  // Grass tufts (instanced)
  // ---------------------------------------------------------------------------
  function canPlaceGrass(x, z) {
    if (z > 4.24) return false;
    if (x > 2.62 && x < 8.72 && z < -4.72) return false;       // terrace
    if (Math.abs(x) > 9.82 || Math.abs(z) > 9.82) return false;
    const l = worldToRf(x, z);
    if (Math.abs(l.z) < 1.88) return false;                    // track bed + walls
    if (Math.abs(l.x) < 1.3 && l.z > -5.3 && l.z < 4.9) return false; // stone path
    if (Math.abs(l.x) > 8.8 && Math.abs(l.z) < 2.8) return false;     // tunnel mounds
    if (l.x > 2.15 && l.x < 3.95 && l.z > -3.05 && l.z < -1.6) return false; // control box
    if (l.x > 0.95 && l.x < 1.85 && l.z > 2.5 && l.z < 3.35) return false;  // stop sign
    if (l.x > -3.7 && l.x < -2.7 && l.z > 3.05 && l.z < 4.05) return false; // curve mirror
    if (Math.hypot(x - baseA.x, z - baseA.z) < 0.52) return false;
    if (Math.hypot(x - baseB.x, z - baseB.z) < 0.52) return false;
    if (Math.hypot(x - 0.16, z + 4.82) < 0.42) return false;   // inland lamp
    if (Math.hypot(x + 8.35, z + 5.3) < 0.5) return false;     // pole 1
    if (Math.hypot(x - 9.16, z + 0.72) < 0.5) return false;    // pole 3
    if (Math.hypot(x + 5.15, z + 6.1) < 0.7) return false;     // stone lantern
    // stepping stones path
    if (distanceToPolyline(x, z, STEPPING) < 0.32) return false;
    return true;
  }
  const STEPPING = [
    [0.95, -4.66], [0.25, -4.86], [-0.45, -5.05], [-1.25, -5.24], [-2.05, -5.46],
    [-2.9, -5.68], [-3.75, -5.86], [-4.55, -6.02],
  ];
  function distanceToPolyline(x, z, pts) {
    let best = 1e9;
    for (let i = 0; i < pts.length - 1; i++) {
      const ax = pts[i][0], az = pts[i][1], bx = pts[i + 1][0], bz = pts[i + 1][1];
      const dx = bx - ax, dz = bz - az; const t = clamp(((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz), 0, 1);
      best = Math.min(best, Math.hypot(x - (ax + dx * t), z - (az + dz * t)));
    }
    return best;
  }

  const grassGeo = makeGrassGeometry();
  const grassMat = toon(0xffffff, { soft: true, side: THREE.DoubleSide });
  const grassCount = 520;
  const grass = new THREE.InstancedMesh(grassGeo, grassMat, grassCount);
  grass.frustumCulled = false; grass.castShadow = false; grass.receiveShadow = true;
  const grassCols = [0x7f9a6d, 0x6c8d66, 0x95a878, 0x8da36f, 0x5f8364, 0xa3af7f, 0x76946c].map(c => new THREE.Color(c));
  const dummy = new THREE.Object3D();
  const grassSpots = [];
  let gi = 0, tries = 0;
  // Add specific lush spots first (tree bases, wall edges, garden)
  const preferred = [];
  for (let k = 0; k < 26; k++) { const a = rng() * TAU, r = rr(0.55, 1.1, rng); preferred.push([baseA.x + Math.cos(a) * r, baseA.z + Math.sin(a) * r]); }
  for (let k = 0; k < 26; k++) { const a = rng() * TAU, r = rr(0.55, 1.2, rng); preferred.push([baseB.x + Math.cos(a) * r, baseB.z + Math.sin(a) * r]); }
  for (const [x, z] of preferred) {
    if (gi >= grassCount) break;
    if (!canPlaceGrass(x, z)) continue;
    const sc = rr(0.85, 1.45, rng);
    dummy.position.set(x, 0.012, z); dummy.rotation.set(0, rng() * TAU, 0); dummy.scale.set(sc, sc, sc); dummy.updateMatrix();
    grass.setMatrixAt(gi, dummy.matrix);
    grass.setColorAt(gi, grassCols[Math.floor(rng() * grassCols.length)].clone().multiplyScalar(rr(0.86, 1.08, rng)));
    grassSpots.push([x, z]); gi++;
  }
  while (gi < grassCount && tries < 20000) {
    tries++;
    const x = rr(-9.7, 9.7, rng), z = rr(-9.7, 4.2, rng);
    if (!canPlaceGrass(x, z)) continue;
    // density variations: a bit sparser in open center lawns
    if (rng() < 0.22) continue;
    const sc = rr(0.7, 1.35, rng);
    dummy.position.set(x, 0.012, z); dummy.rotation.set(0, rng() * TAU, 0); dummy.scale.set(sc, sc, sc); dummy.updateMatrix();
    grass.setMatrixAt(gi, dummy.matrix);
    grass.setColorAt(gi, grassCols[Math.floor(rng() * grassCols.length)].clone().multiplyScalar(rr(0.86, 1.08, rng)));
    grassSpots.push([x, z]); gi++;
  }
  grass.count = gi;
  grass.instanceMatrix.needsUpdate = true; if (grass.instanceColor) grass.instanceColor.needsUpdate = true;
  group.add(grass);

  // ---------------------------------------------------------------------------
  // Wildflowers scattered in the grass
  // ---------------------------------------------------------------------------
  {
    const fGeo = makeFlowerGeometry();
    const fMat = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide, toneMapped: true });
    const cols = [0xfff5ea, 0xffe59c, 0xffd1e2, 0xfff0c2, 0xe9d8ff, 0xffffff].map(c => new THREE.Color(c));
    const n = 120;
    const flowers = new THREE.InstancedMesh(fGeo, fMat, n);
    flowers.frustumCulled = false;
    const frng = mulberry32(30303);
    let fi = 0;
    // pick clusters near some grass tufts
    while (fi < n) {
      const spot = grassSpots[Math.floor(frng() * grassSpots.length)];
      if (!spot) break;
      const x = spot[0] + (frng() - 0.5) * 0.25, z = spot[1] + (frng() - 0.5) * 0.25;
      if (!canPlaceGrass(x, z)) continue;
      const sc = 0.14 + frng() * 0.12;
      dummy.position.set(x, 0.15 + frng() * 0.14, z);
      dummy.rotation.set(-Math.PI / 2 + (frng() - 0.5) * 0.9, frng() * TAU, (frng() - 0.5) * 0.6, 'YXZ');
      dummy.scale.set(sc, sc, sc); dummy.updateMatrix();
      flowers.setMatrixAt(fi, dummy.matrix);
      flowers.setColorAt(fi, cols[Math.floor(frng() * cols.length)]);
      fi++;
    }
    flowers.instanceMatrix.needsUpdate = true; if (flowers.instanceColor) flowers.instanceColor.needsUpdate = true;
    group.add(flowers);
  }

  // ---------------------------------------------------------------------------
  // Garden stepping stones + stone lantern in the back-left garden
  // ---------------------------------------------------------------------------
  {
    const stoneCols = [0xa9a3ab, 0xb6adb0, 0x9994a1, 0xb1a6a4];
    STEPPING.forEach(([x, z], i) => {
      const m = cylinder(group, rr(0.17, 0.23, rng), rr(0.19, 0.25, rng), 0.055, 9, toon(stoneCols[i % 4], { soft: true }), x, 0.03, z, { outline: 0.016 });
      m.scale.z = rr(0.72, 1.05, rng); m.rotation.y = rng() * TAU;
    });
    // stone lantern (toro)
    const lg = new THREE.Group();
    lg.position.set(-5.15, 0, -6.1); lg.rotation.y = -0.25;
    group.add(lg);
    const stone = toon(0xa7a4ae, { soft: true });
    const stoneDark = toon(0x858391, { soft: true });
    cylinder(lg, 0.3, 0.36, 0.16, 8, stoneDark, 0, 0.08, 0, { outline: 0.024 });
    cylinder(lg, 0.14, 0.19, 0.62, 8, stone, 0, 0.47, 0, { outline: 0.024 });
    cylinder(lg, 0.27, 0.2, 0.1, 8, stone, 0, 0.83, 0, { outline: 0.022 });
    // firebox
    box(lg, 0.34, 0.34, 0.34, stone, 0, 1.05, 0, { outline: 0.024 });
    for (const [dx, dz, ry] of [[0, 0.176, 0], [0, -0.176, Math.PI], [0.176, 0, Math.PI / 2], [-0.176, 0, -Math.PI / 2]]) {
      const p = plane(lg, 0.17, 0.2, basic(0xffd08a, { toneMapped: false }), dx, 1.06, dz);
      p.rotation.y = ry;
      // lattice bar
      box(lg, 0.015, 0.2, 0.015, stoneDark, dx * 1.06, 1.06, dz * 1.06, { cast: false });
    }
    // roof
    const roof = new THREE.Mesh(new THREE.ConeGeometry(0.42, 0.28, 4), stoneDark);
    roof.rotation.y = Math.PI / 4; roof.position.y = 1.36; roof.castShadow = true; lg.add(roof); outlineMesh(roof, 0.024);
    cylinder(lg, 0.18, 0.26, 0.06, 4, stone, 0, 1.23, 0, { ry: Math.PI / 4, outline: 0.02 });
    const fin = new THREE.Mesh(new THREE.SphereGeometry(0.085, 10, 8), stone);
    fin.position.y = 1.55; lg.add(fin); outlineMesh(fin, 0.02);
    const sp = glowSprite(0xffc27a, 0.75, 0.4); sp.position.set(0, 1.05, 0.05); lg.add(sp);
    groundGlow(group, 0xffb063, 1.3, 1.2, -5.15, 0.02, -6.1, 0.18);
  }

  // ---------------------------------------------------------------------------
  // Bushes & hydrangeas
  // ---------------------------------------------------------------------------
  const bushGreens = [0x5c8a6c, 0x709b79, 0x4b7864, 0x82a67f, 0x3f6c5d, 0x689273];
  const hydrangeaCols = [0xb49ce8, 0x8faeea, 0xf1a9cb, 0xc7b3ef, 0x9db9f2, 0xffd4e2];
  function addBush(x, z, s, rseed, flowers = false, yBase = 0) {
    const br = mulberry32(rseed);
    const bg = new THREE.Group();
    bg.position.set(x, yBase, z);
    group.add(bg);
    const n = 3 + Math.floor(br() * 3);
    for (let i = 0; i < n; i++) {
      const m = new THREE.Mesh(new THREE.IcosahedronGeometry(1, 1), toon(bushGreens[Math.floor(br() * bushGreens.length)], { soft: true }));
      const sc = s * (0.56 + br() * 0.35);
      m.scale.set(sc * 1.15, sc * 0.9, sc);
      m.position.set((i - (n - 1) / 2) * s * 0.55 + (br() - 0.5) * s * 0.2, sc * 0.68, (br() - 0.5) * s * 0.5);
      m.rotation.set(br() * 2, br() * 6, br() * 2);
      m.castShadow = true; m.receiveShadow = true; bg.add(m); outlineMesh(m, 0.022);
    }
    if (flowers) {
      const fn = 5 + Math.floor(br() * 3);
      for (let i = 0; i < fn; i++) {
        const col = hydrangeaCols[Math.floor(br() * hydrangeaCols.length)];
        const ball = new THREE.Mesh(new THREE.IcosahedronGeometry(0.105, 1), toon(col, { soft: true }));
        ball.position.set((br() - 0.5) * s * 1.55, s * (0.55 + br() * 0.48), (br() - 0.35) * s * 0.85);
        ball.scale.setScalar(0.75 + br() * 0.45); ball.castShadow = true; bg.add(ball);
        outlineMesh(ball, 0.014);
      }
    }
    return bg;
  }
  // back-left garden
  addBush(-6.55, -7.1, 0.72, 11, true);
  addBush(-5.55, -7.75, 0.55, 12, false);
  addBush(-7.75, -6.15, 0.6, 13, true);
  addBush(-4.15, -8.35, 0.52, 14, false);
  addBush(-8.75, -7.65, 0.62, 15, true);
  addBush(-6.0, -5.55, 0.46, 16, true);
  addBush(-7.2, -3.9, 0.42, 17, false);
  // left boundary
  addBush(-8.9, -2.45, 0.48, 21, true);
  addBush(-8.85, 0.55, 0.4, 22, false);
  addBush(-8.55, 2.55, 0.46, 23, true);
  addBush(-6.55, 3.62, 0.4, 24, true);
  // between control box & terrace
  addBush(4.55, -2.1, 0.44, 31, true);
  addBush(5.35, -2.05, 0.34, 32, false);
  // near right edge
  addBush(9.45, 0.55, 0.36, 41, true);
  addBush(9.35, -2.0, 0.46, 42, false);
  // right tunnel / roadside greenery
  addBush(8.2, 3.3, 0.38, 43, true);
  addBush(5.8, 3.6, 0.34, 44, true);

  // ---------------------------------------------------------------------------
  // Seagulls wheeling over the bay
  // ---------------------------------------------------------------------------
  const gulls = [];
  {
    const white = toon(0xfff5ea, { soft: true, side: THREE.DoubleSide });
    const ink = 0x4a3647;
    function makeGull(seed) {
      const g = new THREE.Group();
      const grng = mulberry32(seed);
      // body
      const body = new THREE.Mesh(new THREE.SphereGeometry(0.5, 10, 7), white);
      body.scale.set(0.62, 0.28, 0.24); g.add(body);
      // head + beak
      const head = new THREE.Mesh(new THREE.SphereGeometry(0.11, 8, 6), white); head.position.set(0.34, 0.05, 0); g.add(head);
      const beak = new THREE.Mesh(new THREE.ConeGeometry(0.035, 0.13, 5), toon(0xf4b155, { soft: true }));
      beak.rotation.z = -Math.PI / 2; beak.position.set(0.46, 0.02, 0); g.add(beak);
      // tail
      const tail = new THREE.Mesh(new THREE.ConeGeometry(0.12, 0.34, 4), white);
      tail.rotation.z = Math.PI / 2; tail.scale.z = 0.25; tail.position.set(-0.46, 0.0, 0); g.add(tail);
      // wings
      const wingShape = new THREE.Shape();
      wingShape.moveTo(0, 0); wingShape.lineTo(0.16, 0.56); wingShape.lineTo(0.02, 0.74); wingShape.lineTo(-0.26, 0.52); wingShape.lineTo(-0.2, 0.1); wingShape.closePath();
      const wingGeo = new THREE.ShapeGeometry(wingShape);
      wingGeo.rotateX(-Math.PI / 2);
      const wL = new THREE.Mesh(wingGeo, white); wL.position.set(0.04, 0.04, 0.06); g.add(wL);
      const wR = new THREE.Mesh(wingGeo, white); wR.position.set(0.04, 0.04, -0.06); wR.scale.z = -1; g.add(wR);
      return { g, wL, wR, grng };
    }
    const defs = []; // seagulls intentionally left out — the quiet sky keeps the focus on petals & clouds
    for (const d of defs) {
      const { g, wL, wR, grng } = makeGull(200 + d.seed);
      g.scale.setScalar(d.sc); group.add(g);
      gulls.push({ ...d, g, wL, wR, flutter: 2.6 + grng() * 0.9 });
    }
  }

  function update(time, dt, env = {}) {
    for (const gl of gulls) {
      const a = time * gl.sp + gl.ph;
      const x = gl.cx + Math.cos(a) * gl.r, z = gl.cz + Math.sin(a) * gl.r * 0.78;
      const y = gl.h + Math.sin(time * 0.45 + gl.ph) * 0.45;
      gl.g.position.set(x, y, z);
      const tx = -Math.sin(a) * gl.r * Math.sign(gl.sp), tz = Math.cos(a) * gl.r * 0.78 * Math.sign(gl.sp);
      gl.g.rotation.y = Math.atan2(-tz, tx);
      gl.g.rotation.z = -0.12 * Math.sign(gl.sp);
      const flap = Math.sin(time * gl.flutter + gl.ph) * 0.42 + 0.1;
      gl.wL.rotation.x = -flap; gl.wR.rotation.x = flap;
    }
  }

  return { group, update };
}
