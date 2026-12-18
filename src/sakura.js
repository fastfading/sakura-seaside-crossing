import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { rfToWorld, worldToRf, WATER_Y, DECK_TOP_Y, ROAD_Y, PROMENADE_Y } from './config.js';
import {
  box, cylinder, plane, outlineMesh, taperedTube, toon, std, basic, mulberry32, rr, clamp, lerp, smoothstep, TAU,
  getOutlineMat, mergeTransformed, mat4, UNIT_BOX,
} from './utils.js';
import { paperStripTexture, petalCarpetTexture, barkTexture } from './textures.js';

// ------------------------------------------------------------------------------
// Geometry builders
// ------------------------------------------------------------------------------
function makePuffGeometry() {
  const ico = new THREE.IcosahedronGeometry(0.36, 1);
  const blobs = [
    { geo: ico, matrix: mat4([0, 0, 0], [0, 0, 0], [1, 0.92, 1]) },
    { geo: ico, matrix: mat4([0.25, 0.11, 0.08], [0.3, 0.4, 0.1], [0.86, 0.8, 0.86]) },
    { geo: ico, matrix: mat4([-0.23, 0.08, 0.15], [0.5, 0.2, 0.2], [0.82, 0.78, 0.84]) },
    { geo: ico, matrix: mat4([0.03, -0.19, -0.18], [0.1, 0.7, 0.3], [0.78, 0.72, 0.8]) },
    { geo: ico, matrix: mat4([-0.05, 0.2, -0.17], [0.2, 0.1, 0.5], [0.78, 0.8, 0.78]) },
  ];
  return mergeTransformed(blobs);
}

function singlePetalGeometry(length = 0.115, width = 0.07) {
  const s = new THREE.Shape();
  const L = length, W = width;
  s.moveTo(0, 0);
  s.bezierCurveTo(-W * 0.9, L * 0.25, -W * 1.05, L * 0.72, -W * 0.28, L * 0.94);
  s.lineTo(0, L * 0.82);
  s.lineTo(W * 0.28, L * 0.94);
  s.bezierCurveTo(W * 1.05, L * 0.72, W * 0.9, L * 0.25, 0, 0);
  // shift so that the centroid is near the origin
  const g = new THREE.ShapeGeometry(s, 6);
  g.translate(0, -L * 0.5, 0);
  return g;
}

function makeBlossomGeometry() {
  const petal = singlePetalGeometry(0.168, 0.105);
  petal.translate(0, 0.5 * 0.168, 0);
  // petal now spans from roughly center outward to +Y
  const items = [];
  for (let i = 0; i < 5; i++) {
    const m = mat4([0, 0, 0], [0.12 * (i % 2 ? 1 : -1), 0, (i / 5) * TAU], [1, 1, 1]);
    const g = petal.clone(); g.applyMatrix4(m);
    items.push(g);
  }
  const merged = mergeGeometries(items, false);
  // add vertex colors: white petals, warm yellow heart
  const count = merged.attributes.position.count;
  const col = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) { col[i * 3] = 1.0; col[i * 3 + 1] = 0.98; col[i * 3 + 2] = 0.99; }
  merged.setAttribute('color', new THREE.BufferAttribute(col, 3));
  // heart
  const heart = new THREE.CircleGeometry(0.034, 8);
  heart.translate(0, 0, 0.004);
  const hc = new Float32Array(heart.attributes.position.count * 3);
  for (let i = 0; i < heart.attributes.position.count; i++) { hc[i * 3] = 1.0; hc[i * 3 + 1] = 0.73; hc[i * 3 + 2] = 0.26; }
  heart.setAttribute('color', new THREE.BufferAttribute(hc, 3));
  return mergeGeometries([merged, heart], false);
}

// ------------------------------------------------------------------------------
// Pink colour ramp
// ------------------------------------------------------------------------------
const PINK_STOPS = [0x9e4780, 0xc86194, 0xe882ac, 0xf7a3c3, 0xffc5d8, 0xffe1ea, 0xfff2ee].map(h => new THREE.Color(h));
const BLOSSOM_COLORS = [0xfff4f1, 0xffe5ee, 0xffd3e2, 0xffbcd6, 0xffa5c9, 0xffeaf0, 0xff9fc4].map(h => new THREE.Color(h));
const PETAL_COLORS = [0xffedf2, 0xffd6e2, 0xffc1d7, 0xf9a9c6, 0xfff5f1, 0xf294b9].map(h => new THREE.Color(h));

function rampColor(t, stops = PINK_STOPS) {
  const x = clamp(t, 0, 1) * (stops.length - 1);
  const i = Math.min(stops.length - 2, Math.floor(x));
  return stops[i].clone().lerp(stops[i + 1], x - i);
}

// ------------------------------------------------------------------------------
// Build
// ------------------------------------------------------------------------------
export function buildSakura(scene) {
  const group = new THREE.Group();
  group.name = 'sakura';
  scene.add(group);

  const puffGeo = makePuffGeometry();
  const blossomGeo = makeBlossomGeometry();
  const barkMap = barkTexture(); barkMap.repeat.set(1.4, 1);
  const barkMat = toon(0x9c7f7a, { map: barkMap, soft: true });
  const barkLight = toon(0xbb9a8b, { map: barkMap, soft: true });
  const puffMat = toon(0xffffff, { soft: true });
  const blossomMat = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide, toneMapped: true });
  const trees = [];
  const chimes = [];

  // ---------------------------------------------------------------------------
  // Wind chimes (blue-purple glass with paper strips)
  // ---------------------------------------------------------------------------
  const chimeGlassColors = [0x6c7dff, 0x7b63ea, 0x5c8ef4, 0x8f6cf0, 0x5a9bf0, 0x7368f2];
  let chimeKind = 0;
  function createChime(parent, anchor, idx) {
    const g = new THREE.Group();
    g.position.copy(anchor);
    parent.add(g);
    const swing = new THREE.Group();
    g.add(swing);
    const phase = idx * 1.37 + 0.4;
    const stringMat = toon(0xf0e8dc, { soft: true });
    const stringLen = 0.24;
    // hanging cord
    cylinder(swing, 0.008, 0.008, stringLen, 5, stringMat, 0, -stringLen / 2, 0, { cast: false });
    // tiny top ring
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.024, 0.008, 4, 10), toon(0xcfd3ff, { soft: true }));
    ring.position.y = 0.005; swing.add(ring);
    // glass bell (lathe)
    const bellTop = -stringLen;
    const profile = [
      new THREE.Vector2(0.032, 0.0), new THREE.Vector2(0.06, -0.028), new THREE.Vector2(0.108, -0.082),
      new THREE.Vector2(0.146, -0.145), new THREE.Vector2(0.166, -0.205), new THREE.Vector2(0.158, -0.218),
    ];
    const bellGeo = new THREE.LatheGeometry(profile, 18);
    const glassCol = chimeGlassColors[idx % chimeGlassColors.length];
    const glassMat = new THREE.MeshPhysicalMaterial({
      color: glassCol, roughness: 0.06, metalness: 0.0, transparent: true, opacity: 0.62,
      side: THREE.DoubleSide, depthWrite: false, clearcoat: 1.0, clearcoatRoughness: 0.04,
      emissive: 0x2b2088, emissiveIntensity: 0.28, toneMapped: false,
    });
    const bell = new THREE.Mesh(bellGeo, glassMat);
    bell.position.y = bellTop; bell.renderOrder = 2; swing.add(bell);
    // decorated rim
    const rimMat = basic(0xbfc6ff, { toneMapped: false });
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.163, 0.012, 6, 24), rimMat);
    rim.rotation.x = Math.PI / 2; rim.position.y = bellTop - 0.21; swing.add(rim);
    const rim2 = new THREE.Mesh(new THREE.TorusGeometry(0.118, 0.006, 5, 20), basic(0x9ba6ff, { toneMapped: false }));
    rim2.rotation.x = Math.PI / 2; rim2.position.y = bellTop - 0.1; swing.add(rim2);
    // highlight glaze on the front-left of the bell
    const gl = new THREE.Mesh(new THREE.SphereGeometry(0.03, 8, 6), new THREE.MeshBasicMaterial({ color: 0xf4f3ff, transparent: true, opacity: 0.7, toneMapped: false }));
    gl.scale.set(0.55, 2.4, 0.3); gl.position.set(-0.075, bellTop - 0.125, 0.115); gl.rotation.z = 0.32; gl.renderOrder = 3; swing.add(gl);
    const gl2 = gl.clone(); gl2.scale.set(0.35, 0.9, 0.25); gl2.position.set(-0.11, bellTop - 0.2, 0.1); gl2.rotation.z = 0.45; swing.add(gl2);
    // clapper glass bead
    const bead = new THREE.Mesh(new THREE.SphereGeometry(0.036, 10, 8), glassMat);
    bead.position.y = bellTop - 0.145; bead.renderOrder = 2; swing.add(bead);
    // clapper cord + paper strip
    const cordLen = 0.19;
    cylinder(swing, 0.007, 0.007, cordLen + 0.18, 5, stringMat, 0, bellTop - 0.13 - (cordLen + 0.18) / 2, 0, { cast: false });
    const strip = new THREE.Group();
    strip.position.set(0, bellTop - 0.32, 0);
    swing.add(strip);
    const paperMat = new THREE.MeshBasicMaterial({ map: paperStripTexture(chimeKind++), side: THREE.DoubleSide, toneMapped: true });
    const paper = new THREE.Mesh(new THREE.PlaneGeometry(0.108, 0.27), paperMat);
    paper.position.y = -0.135; strip.add(paper);
    // tiny wooden/paper top bar
    cylinder(strip, 0.01, 0.01, 0.075, 5, stringMat, 0, 0, 0, { rz: Math.PI / 2, cast: false });
    chimes.push({ swing, strip, phase, baseZ: rr(0.045, 0.08), baseX: rr(0.035, 0.06) });
    return g;
  }

  // ---------------------------------------------------------------------------
  // Sakura tree builder
  // ---------------------------------------------------------------------------
  function createSakura(cfg) {
    const { base, fork, crown, rx, ry, rz, seed, swayPhase, lowBranchEnd, windBias } = cfg;
    const trng = mulberry32(seed);
    const tree = new THREE.Group();
    tree.position.copy(base);
    group.add(tree);

    // --- trunk & roots (static) ---
    const trunkPts = [
      new THREE.Vector3(0, 0, 0),
      new THREE.Vector3(fork.x * 0.12, 0.62, fork.z * 0.2),
      new THREE.Vector3(fork.x * 0.58, 1.3, fork.z * 0.62),
      new THREE.Vector3(fork.x, fork.y, fork.z),
    ];
    const trunkGeo = taperedTube(trunkPts, [0.47, 0.4, 0.32, 0.255], 11, 20);
    const trunk = new THREE.Mesh(trunkGeo, barkMat);
    trunk.castShadow = true; trunk.receiveShadow = true; tree.add(trunk); outlineMesh(trunk, 0.036);
    // roots
    const rootAngles = [-0.55, 0.45, 1.35, 2.45, 3.35, 4.45, 5.45];
    for (const a of rootAngles) {
      const len = rr(0.72, 1.02, trng), lift = rr(0.03, 0.1, trng);
      const dx = Math.cos(a), dz = Math.sin(a);
      const pts = [
        new THREE.Vector3(dx * 0.16, 0.34, dz * 0.16),
        new THREE.Vector3(dx * 0.42, 0.18 + lift * 0.3, dz * 0.42),
        new THREE.Vector3(dx * (len * 0.72), 0.07 + lift * 0.2, dz * (len * 0.72)),
        new THREE.Vector3(dx * len, -0.01, dz * len),
      ];
      const root = new THREE.Mesh(taperedTube(pts, [0.19, 0.14, 0.085, 0.03], 7, 14), barkMat);
      root.castShadow = true; root.receiveShadow = true; tree.add(root);
      outlineMesh(root, 0.028);
    }
    // knot bumps & base moss
    for (let i = 0; i < 2; i++) {
      const k = new THREE.Mesh(new THREE.SphereGeometry(0.11, 8, 6), barkLight);
      k.scale.set(0.7, 1.25, 0.55); k.position.set(fork.x * 0.45 + (i ? 0.22 : -0.2), 0.9 + i * 0.42, fork.z * 0.4 + 0.23); k.castShadow = true; tree.add(k);
    }
    const moss = new THREE.Mesh(new THREE.SphereGeometry(1, 10, 6), toon(0x6f906e, { soft: true }));
    moss.scale.set(0.46, 0.12, 0.42); moss.position.set(-0.18, 0.07, 0.2); tree.add(moss);

    // --- swaying crown group pivoting at the fork ---
    const crownSway = new THREE.Group();
    crownSway.position.copy(fork);
    tree.add(crownSway);
    const origin = new THREE.Vector3(0, 0, 0);
    const CC = crown.clone().sub(fork); // crown center relative to fork
    // collar at fork
    const collar = new THREE.Mesh(new THREE.SphereGeometry(0.34, 10, 8), barkMat);
    collar.scale.set(1.0, 0.85, 1.0); collar.castShadow = true; crownSway.add(collar); outlineMesh(collar, 0.03);

    // lobes
    const lobeRng = mulberry32(seed + 101);
    const ringDefs = [
      { elev: 0.95, count: 1, rad: 0.0, r: 0.95, start: 0.0 },
      { elev: 0.55, count: 5, rad: 0.61, r: 0.9, start: 0.25 },
      { elev: 0.08, count: 7, rad: 0.89, r: 1.0, start: 0.6 },
      { elev: -0.36, count: 5, rad: 0.74, r: 0.82, start: 0.12 },
    ];
    const lobes = [];
    ringDefs.forEach((ring, ri) => {
      for (let k = 0; k < ring.count; k++) {
        const ang = ring.start + (k / ring.count) * TAU + (lobeRng() - 0.5) * 0.22;
        const rad = ring.rad * (0.93 + lobeRng() * 0.14);
        const pos = new THREE.Vector3(
          CC.x + Math.cos(ang) * rx * rad + (lobeRng() - 0.5) * 0.16,
          CC.y + ring.elev * ry + (lobeRng() - 0.5) * 0.18,
          CC.z + Math.sin(ang) * rz * rad + (lobeRng() - 0.5) * 0.16
        );
        lobes.push({ pos, r: ring.r * (0.92 + lobeRng() * 0.17), ring: ri, ang });
      }
    });

    // branches & twigs
    const branchGroup = new THREE.Group(); crownSway.add(branchGroup);
    lobes.forEach((lobe, li) => {
      const end = lobe.pos.clone();
      const j = () => (lobeRng() - 0.5);
      const pts = [
        new THREE.Vector3(end.x * 0.03, -0.08, end.z * 0.03),
        new THREE.Vector3(end.x * 0.2 + j() * 0.25, 0.84 + j() * 0.2, end.z * 0.2 + j() * 0.25),
        new THREE.Vector3(end.x * 0.62 + j() * 0.3, end.y * 0.8 + 0.25 + j() * 0.2, end.z * 0.62 + j() * 0.3),
        new THREE.Vector3(end.x, end.y - 0.12, end.z),
      ];
      const r0 = 0.195 - Math.max(0, end.y) * 0.022;
      const geo = taperedTube(pts, [r0, r0 * 0.72, r0 * 0.44, 0.048], 7, 18);
      const m = new THREE.Mesh(geo, barkMat); m.castShadow = true; m.receiveShadow = true; branchGroup.add(m);
      outlineMesh(m, 0.024);
      // a secondary twig for depth
      const mid = new THREE.Vector3().lerpVectors(pts[2], pts[3], 0.35);
      const twEnd = end.clone().add(new THREE.Vector3(j() * 1.5, -0.15 + lbSign(lobe, li) * 0.35, j() * 1.5));
      const tpts = [mid, new THREE.Vector3().lerpVectors(mid, twEnd, 0.45).add(new THREE.Vector3(j() * 0.2, 0.22, j() * 0.2)), twEnd];
      const twig = new THREE.Mesh(taperedTube(tpts, [0.058, 0.036, 0.018], 6, 12), barkMat);
      twig.castShadow = true; branchGroup.add(twig); outlineMesh(twig, 0.018);
      lobe.twigs = lobe.twigs || [];
      lobe.twigs.push(twEnd);
    });

    // dedicated low branch carrying the wind chimes
    const e = lowBranchEnd.clone().sub(fork);
    const lowPts = [
      new THREE.Vector3(-0.02, -0.1, 0.02),
      new THREE.Vector3(e.x * 0.24, 0.52, e.z * 0.24),
      new THREE.Vector3(e.x * 0.62, e.y * 0.8 + 0.08, e.z * 0.62),
      new THREE.Vector3(e.x * 0.88, e.y * 0.97, e.z * 0.88),
      e.clone(),
    ];
    const lowCurve = new THREE.CatmullRomCurve3(lowPts, false, 'catmullrom', 0.5);
    const lowGeo = taperedTube(lowPts, [0.145, 0.115, 0.08, 0.052, 0.03], 8, 24);
    const lowBranch = new THREE.Mesh(lowGeo, barkMat); lowBranch.castShadow = true; branchGroup.add(lowBranch); outlineMesh(lowBranch, 0.024);
    // twig forking off the low branch
    const forkPt = lowCurve.getPointAt(0.48);
    const sideTwigEnd = new THREE.Vector3(e.x * 0.62 + 0.45, e.y * 0.95 + 0.25, e.z * 0.62 - 0.35);
    const sideTwig = new THREE.Mesh(taperedTube([forkPt, forkPt.clone().lerp(sideTwigEnd, 0.5).add(new THREE.Vector3(0.1, 0.2, 0)), sideTwigEnd], [0.06, 0.038, 0.02], 6, 12), barkMat);
    sideTwig.castShadow = true; branchGroup.add(sideTwig); outlineMesh(sideTwig, 0.018);

    // stray spreading branches that reach outside the main crown silhouette
    const strayTips = [];
    const strayDefs = cfg.strays || [];
    for (const sd of strayDefs) {
      const end = new THREE.Vector3(CC.x + sd.fx * rx, CC.y + sd.fy * ry, CC.z + sd.fz * rz);
      const jx = (lobeRng() - 0.5) * 0.2, jz = (lobeRng() - 0.5) * 0.2;
      const spts = [
        new THREE.Vector3(-0.02, -0.12, 0.02),
        new THREE.Vector3(end.x * 0.22 + jx, end.y * 0.42 + 0.35, end.z * 0.22 + jz),
        new THREE.Vector3(end.x * 0.6 - jx, Math.max(end.y * 0.72, 0.9) + 0.28, end.z * 0.6 + jz),
        new THREE.Vector3(end.x * 0.88, end.y * 0.93 + 0.06, end.z * 0.88),
        end.clone(),
      ];
      const geo = taperedTube(spts, [0.155, 0.115, 0.075, 0.048, 0.028], 7, 22);
      const bm = new THREE.Mesh(geo, barkMat); bm.castShadow = true; bm.receiveShadow = true; branchGroup.add(bm); outlineMesh(bm, 0.024);
      const sCurve = new THREE.CatmullRomCurve3(spts, false, 'catmullrom', 0.5);
      // a forking twig near the end
      const fp = sCurve.getPointAt(0.72);
      const sideEnd = end.clone().add(new THREE.Vector3(-Math.sign(end.x || 1) * 0.45, 0.38, 0.3 * Math.sign(end.z || 1)));
      const twig = new THREE.Mesh(taperedTube([fp, fp.clone().lerp(sideEnd, 0.5).add(new THREE.Vector3(0, 0.2, 0)), sideEnd], [0.055, 0.034, 0.02], 6, 10), barkMat);
      twig.castShadow = true; branchGroup.add(twig); outlineMesh(twig, 0.018);
      strayTips.push({ end, sideEnd, curve: sCurve });
    }

    // ---- blossom puffs (instanced) ----
    const puffData = [];
    const perLobe = 24;
    for (const lobe of lobes) {
      for (let k = 0; k < perLobe; k++) {
        // uniform-ish random direction
        let dx, dy, dz, len;
        do { dx = lobeRng() * 2 - 1; dy = lobeRng() * 2 - 1; dz = lobeRng() * 2 - 1; len = Math.hypot(dx, dy, dz); } while (len > 1 || len < 0.05);
        dx /= len; dy /= len; dz /= len;
        const rad = lobe.r * (0.28 + 0.74 * Math.pow(lobeRng(), 0.52));
        const pos = new THREE.Vector3(lobe.pos.x + dx * rad * 0.95, lobe.pos.y + dy * rad * 0.82, lobe.pos.z + dz * rad * 0.95);
        const scale = (0.6 + lobeRng() * 0.48) * (0.92 + lobes.length % 2 * 0.03);
        const inner = rad < lobe.r * 0.5;
        puffData.push({ pos, scale, inner, lobe });
      }
      // a few puffs around the twig tips
      for (const tw of lobe.twigs) {
        for (let k = 0; k < 2; k++) {
          const pos = tw.clone().add(new THREE.Vector3((lobeRng() - 0.5) * 0.55, (lobeRng() - 0.5) * 0.45, (lobeRng() - 0.5) * 0.55));
          puffData.push({ pos, scale: 0.48 + lobeRng() * 0.3, inner: false, lobe, twig: true });
        }
      }
    }
    // blossom clusters clothing the stray branches
    for (const st of strayTips) {
      for (let k = 0; k < 11; k++) {
        const pos = st.end.clone().add(new THREE.Vector3((lobeRng() - 0.5) * 1.15, (lobeRng() - 0.5) * 0.8 + 0.08, (lobeRng() - 0.5) * 1.15));
        puffData.push({ pos, scale: 0.6 + lobeRng() * 0.36, inner: false, lobe: null, stray: true });
      }
      for (let k = 0; k < 4; k++) {
        const pos = st.sideEnd.clone().add(new THREE.Vector3((lobeRng() - 0.5) * 0.72, (lobeRng() - 0.5) * 0.6, (lobeRng() - 0.5) * 0.72));
        puffData.push({ pos, scale: 0.52 + lobeRng() * 0.3, inner: false, lobe: null, stray: true });
      }
    }
    // leafy puffs along the chime branch (to make it feel part of the crown)
    const branchPuffSpots = [
      [lowCurve.getPointAt(0.72), 0.42], [lowCurve.getPointAt(0.86), 0.46], [lowCurve.getPointAt(0.97).clone().add(new THREE.Vector3(0.12, 0.24, 0.06)), 0.48],
      [sideTwigEnd, 0.5], [sideTwigEnd.clone().add(new THREE.Vector3(-0.25, 0.18, 0.2)), 0.4],
    ];
    for (const [pt, sc] of branchPuffSpots) {
      for (let k = 0; k < 3; k++) {
        const pos = pt.clone().add(new THREE.Vector3((lobeRng() - 0.5) * 0.42, (lobeRng() - 0.35) * 0.36, (lobeRng() - 0.5) * 0.42));
        puffData.push({ pos, scale: sc * (0.82 + lobeRng() * 0.32), inner: false, lobe: null, twig: true });
      }
    }

    const puffCount = puffData.length;
    const puffs = new THREE.InstancedMesh(puffGeo, puffMat, puffCount);
    puffs.frustumCulled = false; puffs.castShadow = true; puffs.receiveShadow = true;
    const hull = new THREE.InstancedMesh(puffGeo, getOutlineMat(0.0115, 0x5a2d50), puffCount);
    hull.frustumCulled = false; hull.castShadow = false; hull.receiveShadow = false;
    const dummy = new THREE.Object3D();
    puffData.forEach((pd, i) => {
      dummy.position.copy(pd.pos);
      dummy.rotation.set(lobeRng() * TAU, lobeRng() * TAU, lobeRng() * TAU);
      dummy.scale.setScalar(pd.scale * 1.0);
      dummy.updateMatrix();
      puffs.setMatrixAt(i, dummy.matrix);
      hull.setMatrixAt(i, dummy.matrix);
      // colour layering by height, sun side & a bit of serendipity
      const dx = (pd.pos.x - CC.x) / (rx + 1.0), dy = (pd.pos.y - CC.y) / (ry + 1.1), dz = (pd.pos.z - CC.z) / (rz + 1.0);
      let f = 0.56 + 0.3 * dy + 0.27 * dx + 0.1 * dz + (lobeRng() - 0.5) * 0.34;
      if (pd.inner) f -= 0.11;
      if (pd.twig && !pd.stray && pd.pos.y < CC.y + 0.4) f -= 0.16;
      f = Math.round(clamp(f, 0, 1) * 12) / 12; // subtle paint-like bands
      puffs.setColorAt(i, rampColor(f));
    });
    puffs.instanceMatrix.needsUpdate = true; hull.instanceMatrix.needsUpdate = true;
    if (puffs.instanceColor) puffs.instanceColor.needsUpdate = true;
    crownSway.add(puffs, hull);

    // ---- five-petal hero blossoms (instanced, facing outward) ----
    const blossomCount = 290;
    const blossoms = new THREE.InstancedMesh(blossomGeo, blossomMat, blossomCount);
    blossoms.frustumCulled = false; blossoms.castShadow = false; blossoms.receiveShadow = false;
    const q = new THREE.Quaternion(), up = new THREE.Vector3(0, 0, 1), tmp = new THREE.Vector3(), target = new THREE.Vector3();
    const mat = new THREE.Matrix4(), scl = new THREE.Vector3(), posV = new THREE.Vector3();
    const blosRng = mulberry32(seed + 303);
    let bi = 0;
    while (bi < blossomCount) {
      const lobe = lobes[Math.floor(blosRng() * lobes.length)];
      let dx = blosRng() * 2 - 1, dy = blosRng() * 2 - 1, dz = blosRng() * 2 - 1;
      const l = Math.hypot(dx, dy, dz); if (l < 0.1) continue; dx /= l; dy /= l; dz /= l;
      // bias toward the top, sunward side and the camera-facing side
      dy = Math.abs(dy) * 0.7 + dy * 0.3 + 0.18; dx += 0.12; dz += 0.12;
      const dl = Math.hypot(dx, dy, dz); dx /= dl; dy /= dl; dz /= dl;
      const rad = lobe.r * (0.84 + blosRng() * 0.16);
      posV.set(lobe.pos.x + dx * rad, lobe.pos.y + dy * rad * 0.86 + 0.16, lobe.pos.z + dz * rad);
      // a few blossoms along twigs and the low branch
      if (bi % 6 === 0) {
        const pt = lowCurve.getPointAt(0.55 + blosRng() * 0.42);
        posV.set(pt.x + (blosRng() - 0.5) * 0.5, pt.y + blosRng() * 0.25, pt.z + (blosRng() - 0.5) * 0.5);
      }
      tmp.set(dx, dy, dz).normalize();
      q.setFromUnitVectors(up, tmp);
      const roll = new THREE.Quaternion().setFromAxisAngle(tmp, blosRng() * TAU);
      q.premultiply(roll);
      const sc = (0.62 + blosRng() * 0.6) * (bi % 6 === 0 ? 0.9 : 1.0);
      scl.set(sc, sc, sc);
      mat.compose(posV, q, scl);
      blossoms.setMatrixAt(bi, mat);
      blossoms.setColorAt(bi, BLOSSOM_COLORS[Math.floor(blosRng() * BLOSSOM_COLORS.length)].clone().lerp(new THREE.Color(0xfff7f2), blosRng() * 0.25));
      bi++;
    }
    blossoms.instanceMatrix.needsUpdate = true; if (blossoms.instanceColor) blossoms.instanceColor.needsUpdate = true;
    crownSway.add(blossoms);

    // ---- hanging chimes along the low branch ----
    const chimeTs = [0.56, 0.78, 0.96];
    chimeTs.forEach((t, i) => {
      const p = lowCurve.getPointAt(t);
      p.y -= 0.055;
      p.x += (i - 1) * 0.03;
      createChime(crownSway, p, chimes.length);
    });

    trees.push({
      tree, crownSway, phase: swayPhase, windBias, base, crownCenter: crown.clone(), rx, ry, rz, CC, seed,
    });
    return { tree, lobes, crownCenter: crown, base, rx, ry, rz, puffData };
  }

  function lbSign(lobe, li) { return (li % 3 === 0) ? 1 : -1; }

  // Tree A — inland/back-left of the crossing
  const baseA = rfToWorld(-3.1, 0, -2.25);
  const cfgA = {
    base: baseA, fork: new THREE.Vector3(0.34, 2.08, 0.22),
    crown: new THREE.Vector3(0.78, 5.55, 0.52),
    rx: 2.18, ry: 1.25, rz: 1.96, seed: 1107, swayPhase: 0.2,
    lowBranchEnd: new THREE.Vector3(1.34, 3.12, 1.15), windBias: 1.0,
    strays: [{ fx: -1.38, fy: -0.38, fz: -0.55 }, { fx: 1.22, fy: -0.72, fz: 0.82 }],
  };
  // Tree B — coast/front-right of the crossing
  const baseB = rfToWorld(3.1, 0, 2.25);
  const cfgB = {
    base: baseB, fork: new THREE.Vector3(0.16, 2.12, 0.08),
    crown: new THREE.Vector3(0.58, 5.66, -0.12),
    rx: 2.2, ry: 1.26, rz: 1.94, seed: 2203, swayPhase: 2.1,
    lowBranchEnd: new THREE.Vector3(-0.48, 3.22, 0.58), windBias: 1.0,
    strays: [{ fx: 1.35, fy: -0.55, fz: -0.2 }, { fx: -1.22, fy: -0.18, fz: 0.38 }],
  };
  const treeA = createSakura(cfgA);
  const treeB = createSakura(cfgB);

  // ---------------------------------------------------------------------------
  // Petal carpet decals & scattered fallen petals
  // ---------------------------------------------------------------------------
  for (const [tree, seed] of [[treeA, 5], [treeB, 9]]) {
    const cc = tree.crownCenter.clone().add(tree.base);
    const mat = new THREE.MeshBasicMaterial({ map: petalCarpetTexture(seed), transparent: true, depthWrite: false, opacity: 0.93, toneMapped: true });
    const m = new THREE.Mesh(new THREE.PlaneGeometry(6.5, 6.0), mat);
    m.rotation.x = -Math.PI / 2; m.rotation.z = (seed % 2 ? 0.25 : -0.3);
    m.position.set(cc.x - 0.35, 0.012, cc.z + 0.15);
    m.renderOrder = 1; group.add(m);
  }

  function groundTopForPetal(x, z) {
    if (z > 6.14) return null;
    if (z > 5.64) return PROMENADE_Y + 0.014;
    if (z > 4.40) return ROAD_Y + 0.014;
    const l = worldToRf(x, z);
    const ax = Math.abs(l.x), az = Math.abs(l.z);
    if (ax > 9.45 && az < 1.9) return null; // inside tunnel
    if (x > 2.68 && x < 8.64 && z < -4.82) return null; // terrace
    // crossing deck
    if (ax < 1.31 && az < 1.17) return DECK_TOP_Y + 0.012;
    // path surfaces
    if (ax < 0.985 && ((l.z > 1.5 && l.z < 4.62) || (l.z < -1.5 && l.z > -5.05))) return 0.068 + 0.01;
    // low wall copings
    if (az > 1.38 && az < 1.7 && ax > 1.72 && ax < 9.2) return 0.57 + 0.012;
    // track bed: ballast / sleepers / rail
    if (az < 1.36) {
      if (az > 0.62) return 0.09 + 0.035 + 0.01;
      return 0.125 + 0.035 + 0.006;
    }
    return 0.024;
  }

  const petalFlatGeo = singlePetalGeometry(0.118, 0.074);
  petalFlatGeo.rotateX(-Math.PI / 2);
  const petalFlatMat = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide, toneMapped: true });
  const groundCount = 960;
  const groundPetals = new THREE.InstancedMesh(petalFlatGeo, petalFlatMat, groundCount);
  groundPetals.frustumCulled = false; groundPetals.receiveShadow = false;
  {
    const prng = mulberry32(424242);
    const dummy = new THREE.Object3D();
    let n = 0, guard = 0;
    while (n < groundCount && guard < 12000) {
      guard++;
      let x, z;
      const r = prng();
      if (r < 0.38) { // under tree A
        x = -2.0 + (prng() - 0.5) * 6.0; z = -2.2 + (prng() - 0.5) * 5.8;
      } else if (r < 0.74) { // under tree B
        x = 2.2 + (prng() - 0.5) * 6.4; z = 2.9 + (prng() - 0.5) * 5.8;
      } else if (r < 0.9) { // along the path and crossing
        const s = -5.0 + prng() * 9.4, t = (prng() - 0.5) * 2.6;
        const p = rfToWorld(t, 0, s); x = p.x; z = p.z;
      } else { // scattered on road / promenade / grass
        x = (prng() - 0.5) * 19; z = -8 + prng() * 14;
      }
      if (x < -9.85 || x > 9.85 || z < -9.85) continue;
      const y = groundTopForPetal(x, z);
      if (y === null) continue;
      // fewer petals on the low walls, more on deck and path
      dummy.position.set(x, y, z);
      dummy.rotation.set((prng() - 0.5) * 0.3, prng() * TAU, (prng() - 0.5) * 0.3, 'YXZ');
      const sc = 0.64 + prng() * 0.58;
      dummy.scale.set(sc, 1, sc);
      dummy.updateMatrix();
      groundPetals.setMatrixAt(n, dummy.matrix);
      groundPetals.setColorAt(n, PETAL_COLORS[Math.floor(prng() * PETAL_COLORS.length)].clone().multiplyScalar(0.88 + prng() * 0.16));
      n++;
    }
    groundPetals.userData.count = n;
    // hide unused instances
    for (let i = n; i < groundCount; i++) { dummy.position.set(0, -5, 0); dummy.scale.setScalar(0.0001); dummy.updateMatrix(); groundPetals.setMatrixAt(i, dummy.matrix); }
    groundPetals.instanceMatrix.needsUpdate = true; if (groundPetals.instanceColor) groundPetals.instanceColor.needsUpdate = true;
  }
  group.add(groundPetals);

  // floating petals on the sea
  const floatCount = 34;
  const floatingPetals = new THREE.InstancedMesh(petalFlatGeo, petalFlatMat.clone(), floatCount);
  floatingPetals.frustumCulled = false;
  const floatData = [];
  {
    const frng = mulberry32(9090);
    const dummy = new THREE.Object3D();
    for (let i = 0; i < floatCount; i++) {
      const x = (frng() - 0.5) * 18.6, z = 6.35 + frng() * 3.2 + (frng() > 0.6 ? frng() * 0.3 : 0);
      const sc = 0.8 + frng() * 0.9;
      floatData.push({ x, z, sc, phase: frng() * TAU, rot: frng() * TAU, spin: (frng() - 0.5) * 0.35, yaw: frng() * TAU });
      dummy.position.set(x, WATER_Y + 0.03, z);
      dummy.rotation.set(0, frng() * TAU, 0);
      dummy.scale.set(sc, 1, sc);
      dummy.updateMatrix(); floatingPetals.setMatrixAt(i, dummy.matrix);
      floatingPetals.setColorAt(i, PETAL_COLORS[Math.floor(frng() * PETAL_COLORS.length)]);
    }
    floatingPetals.instanceMatrix.needsUpdate = true; if (floatingPetals.instanceColor) floatingPetals.instanceColor.needsUpdate = true;
  }
  group.add(floatingPetals);

  // ---------------------------------------------------------------------------
  // Falling petals (instanced, continuously drifting from the crowns)
  // ---------------------------------------------------------------------------
  const petal3DGeo = singlePetalGeometry(0.105, 0.066);
  petal3DGeo.translate(0, 0.052, 0);
  // give the petal a subtle curl
  {
    const p = petal3DGeo.attributes.position;
    for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i); p.setZ(i, (x * x) * 6.5 - (y * y) * 0.6); }
    petal3DGeo.computeVertexNormals();
  }
  const fallCount = 235;
  const fallMat = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide, toneMapped: true });
  const falling = new THREE.InstancedMesh(petal3DGeo, fallMat, fallCount);
  falling.frustumCulled = false;
  const fallData = [];
  const fallRng = mulberry32(778899);
  const fallCenters = [
    { base: baseA, crown: treeA.crownCenter, rx: cfgA.rx, rz: cfgA.rz },
    { base: baseB, crown: treeB.crownCenter, rx: cfgB.rx, rz: cfgB.rz },
  ];
  function resetFalling(p, initial = false) {
    const c = fallRng() < 0.52 ? fallCenters[0] : fallCenters[1];
    const cx = c.base.x + c.crown.x, cz = c.base.z + c.crown.z;
    p.x = cx + (fallRng() - 0.5) * (c.rx * 2.2);
    p.z = cz + (fallRng() - 0.5) * (c.rz * 2.2);
    p.y = initial ? 0.3 + fallRng() * 7.2 : 4.6 + fallRng() * 3.2;
    p.vy = -(0.26 + fallRng() * 0.3);
    p.vx = -(0.22 + fallRng() * 0.28);
    p.vz = (fallRng() - 0.45) * 0.16;
    p.phase = fallRng() * TAU;
    p.sway = 0.12 + fallRng() * 0.22;
    p.rx = fallRng() * TAU; p.ry = fallRng() * TAU; p.rz = fallRng() * TAU;
    p.srx = (fallRng() - 0.5) * 3.2; p.sry = (fallRng() - 0.5) * 3.0; p.srz = (fallRng() - 0.5) * 2.2;
    p.scale = 0.78 + fallRng() * 0.56;
    p.col = PETAL_COLORS[Math.floor(fallRng() * PETAL_COLORS.length)];
  }
  {
    const dummy = new THREE.Object3D();
    for (let i = 0; i < fallCount; i++) {
      const p = {}; resetFalling(p, true); fallData.push(p);
      falling.setColorAt(i, p.col);
    }
    falling.instanceColor.needsUpdate = true;
  }
  group.add(falling);

  // ---------------------------------------------------------------------------
  // Wake petals — kicked up from the track by the passing train
  // ---------------------------------------------------------------------------
  const wakeCount = 130;
  const wakeMat = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide, toneMapped: true });
  const wake = new THREE.InstancedMesh(petal3DGeo, wakeMat, wakeCount);
  wake.frustumCulled = false;
  const wakeData = [];
  {
    const dummy = new THREE.Object3D(); dummy.position.set(0, -10, 0); dummy.scale.setScalar(0.0001); dummy.updateMatrix();
    for (let i = 0; i < wakeCount; i++) {
      wakeData.push({ active: false, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, rx: 0, ry: 0, rz: 0, srx: 0, sry: 0, srz: 0, life: 0, maxLife: 1, scale: 1, phase: 0, groundY: 0.1 });
      wake.setMatrixAt(i, dummy.matrix);
      wake.setColorAt(i, PETAL_COLORS[i % PETAL_COLORS.length]);
    }
    wake.instanceMatrix.needsUpdate = true; wake.instanceColor.needsUpdate = true;
  }
  group.add(wake);
  const wakeRng = mulberry32(121212);
  let wakeCursor = 0;
  function spawnWake(localT, localS, burst = 1, forward = 1) {
    const p = wakeData[wakeCursor];
    const idx = wakeCursor; wakeCursor = (wakeCursor + 1) % wakeCount;
    const w = rfToWorld(localT, 0, localS);
    const l = worldToRf(w.x, w.z);
    const y = groundTopForPetal(w.x, w.z) ?? 0.08;
    const fwd = new THREE.Vector3(0.952, 0, 0.305).multiplyScalar(forward);
    const across = new THREE.Vector3(-0.305, 0, 0.952).multiplyScalar(wakeRng() < 0.5 ? -1 : 1);
    const speed = 0.8 + wakeRng() * 1.35;
    p.active = true; p.x = w.x + (wakeRng() - 0.5) * 0.25; p.y = y + 0.02; p.z = w.z + (wakeRng() - 0.5) * 0.25;
    p.vx = fwd.x * (0.5 + wakeRng() * 1.3) * forward + across.x * (0.35 + wakeRng() * 1.1) + 0.1;
    p.vz = fwd.z * (0.5 + wakeRng() * 1.3) * forward + across.z * (0.35 + wakeRng() * 1.1);
    p.vy = (0.9 + wakeRng() * 1.75) * (0.8 + burst * 0.25);
    p.rx = wakeRng() * TAU; p.ry = wakeRng() * TAU; p.rz = wakeRng() * TAU;
    p.srx = (wakeRng() - 0.5) * 10; p.sry = (wakeRng() - 0.5) * 9; p.srz = (wakeRng() - 0.5) * 8;
    p.life = 0; p.maxLife = 1.3 + wakeRng() * 1.1; p.scale = 0.82 + wakeRng() * 0.56; p.phase = wakeRng() * TAU; p.groundY = y;
    return idx;
  }

  // ---------------------------------------------------------------------------
  // Update
  // ---------------------------------------------------------------------------
  const tmpDummy = new THREE.Object3D();
  const camPos = new THREE.Vector3();
  let prevFront = -99, prevRear = -99, prevActive = false;
  function nearCam(x, y, z, env) {
    if (!env.camera) return 1;
    camPos.copy(env.camera.position);
    const dx = x - camPos.x, dy = y - camPos.y, dz = z - camPos.z;
    return smoothstep(0.9, 2.1, Math.sqrt(dx * dx + dy * dy + dz * dz));
  }
  function update(time, dt, env = {}) {
    // tree crown sway
    for (const tr of trees) {
      const s = Math.sin(time * 0.78 + tr.phase), s2 = Math.sin(time * 1.64 + tr.phase * 1.4 + 0.7);
      tr.crownSway.rotation.z = (s * 0.0145 + s2 * 0.0045) * tr.windBias;
      tr.crownSway.rotation.x = Math.sin(time * 0.61 + tr.phase + 1.1) * 0.011 * tr.windBias;
      tr.crownSway.rotation.y = Math.sin(time * 0.47 + tr.phase + 2.0) * 0.006;
    }
    // wind chimes
    for (const c of chimes) {
      const s1 = Math.sin(time * 1.65 + c.phase), s2 = Math.sin(time * 2.35 + c.phase * 1.7 + 0.4), s3 = Math.sin(time * 0.9 + c.phase * 0.5);
      c.swing.rotation.z = s1 * c.baseZ + s2 * 0.022;
      c.swing.rotation.x = s3 * c.baseX + Math.sin(time * 1.95 + c.phase * 1.2) * 0.02;
      c.strip.rotation.x = Math.sin(time * 2.7 + c.phase) * 0.24 + Math.sin(time * 4.2 + c.phase * 2.0) * 0.07;
      c.strip.rotation.z = Math.sin(time * 2.1 + c.phase + 0.8) * 0.12;
    }
    // falling petals
    for (let i = 0; i < fallCount; i++) {
      const p = fallData[i];
      p.y += p.vy * dt;
      p.x += (p.vx + Math.sin(time * 1.15 + p.phase) * p.sway) * dt;
      p.z += (p.vz + Math.cos(time * 0.95 + p.phase * 1.3) * p.sway * 0.55) * dt;
      p.rx += p.srx * dt; p.ry += p.sry * dt; p.rz += p.srz * dt;
      // landing checks
      let landed = p.y < 0.085;
      if (!landed && p.z > 6.13 && p.y < WATER_Y + 0.04) landed = true;
      if (landed || p.x < -9.9 || p.x > 9.9 || p.z < -9.9 || p.z > 9.9) resetFalling(p, false);
      tmpDummy.position.set(p.x, p.y, p.z);
      tmpDummy.rotation.set(p.rx + Math.sin(time * 1.8 + p.phase) * 0.4, p.ry, p.rz + Math.cos(time * 1.3 + p.phase) * 0.35);
      tmpDummy.scale.setScalar(p.scale * nearCam(p.x, p.y, p.z, env));
      tmpDummy.updateMatrix();
      falling.setMatrixAt(i, tmpDummy.matrix);
    }
    falling.instanceMatrix.needsUpdate = true;

    // floating petals bob on the swell
    for (let i = 0; i < floatCount; i++) {
      const f = floatData[i];
      tmpDummy.position.set(f.x + Math.sin(time * 0.45 + f.phase) * 0.06, WATER_Y + 0.028 + Math.sin(time * 1.25 + f.phase) * 0.014, f.z + Math.cos(time * 0.37 + f.phase) * 0.05);
      tmpDummy.rotation.set(0.05 * Math.sin(time + f.phase), f.yaw + time * f.spin, 0.06 * Math.cos(time * 1.1 + f.phase));
      tmpDummy.scale.set(f.sc, 1, f.sc);
      tmpDummy.updateMatrix();
      floatingPetals.setMatrixAt(i, tmpDummy.matrix);
    }
    floatingPetals.instanceMatrix.needsUpdate = true;

    // wake petals
    const train = env.train || {};
    const active = !!train.active;
    const front = train.frontT ?? 0, rear = train.rearT ?? 0, trainDir = train.dir ?? 1;
    if (active) {
      // big burst whenever the nose or tail crosses the crossing centre
      const crossed = (a, b) => (a < 0 && b >= 0) || (a > 0 && b <= 0);
      if (crossed(prevFront, front)) {
        for (let k = 0; k < 34; k++) spawnWake((wakeRng() - 0.5) * 2.6, (wakeRng() - 0.5) * 2.2, 1.5, trainDir);
      }
      if (crossed(prevRear, rear)) {
        for (let k = 0; k < 16; k++) spawnWake((wakeRng() - 0.5) * 2.4, (wakeRng() - 0.5) * 2.0, 1.1, trainDir);
      }
      // continuous gentle kick-up near the moving train ends
      const emitP = 0.72 * dt * 60;
      for (const key of ['frontT', 'rearT', 'midT']) {
        const tx = key === 'frontT' ? front : key === 'rearT' ? rear : (front + rear) / 2;
        if (tx < -9.4 || tx > 9.4) continue;
        if (wakeRng() < emitP * 0.18) {
          const s = (wakeRng() - 0.5) * 2.52;
          if (Math.abs(s) < 2.52) spawnWake(tx + trainDir * (wakeRng() * 0.8), s, 0.8, trainDir);
        }
      }
    }
    prevFront = active ? front : -99; prevRear = active ? rear : -99; prevActive = active;
    for (let i = 0; i < wakeCount; i++) {
      const p = wakeData[i];
      if (!p.active) { tmpDummy.position.set(0, -12, 0); tmpDummy.scale.setScalar(0.0001); tmpDummy.updateMatrix(); wake.setMatrixAt(i, tmpDummy.matrix); continue; }
      p.life += dt;
      if (p.life >= p.maxLife) { p.active = false; tmpDummy.position.set(0, -12, 0); tmpDummy.scale.setScalar(0.0001); tmpDummy.updateMatrix(); wake.setMatrixAt(i, tmpDummy.matrix); continue; }
      // physics with drag + turbulent swirl
      p.vy -= 2.7 * dt;
      const drag = Math.exp(-0.95 * dt);
      p.vx *= drag; p.vz *= drag; p.vy *= Math.exp(-0.4 * dt);
      p.x += (p.vx + Math.sin(p.life * 6.2 + p.phase) * 0.28) * dt;
      p.z += (p.vz + Math.cos(p.life * 5.3 + p.phase) * 0.24) * dt;
      p.y += p.vy * dt;
      if (p.y < p.groundY + 0.035) { p.y = p.groundY + 0.035; p.vy = 0; p.vx *= 0.55; p.vz *= 0.55; p.srx *= 0.5; p.sry *= 0.5; p.srz *= 0.5; }
      p.rx += p.srx * dt; p.ry += p.sry * dt; p.rz += p.srz * dt;
      const fade = Math.min(1, (p.maxLife - p.life) / 0.25) * nearCam(p.x, p.y, p.z, env);
      tmpDummy.position.set(p.x, p.y, p.z);
      tmpDummy.rotation.set(p.rx, p.ry, p.rz);
      tmpDummy.scale.setScalar(p.scale * fade);
      tmpDummy.updateMatrix();
      wake.setMatrixAt(i, tmpDummy.matrix);
    }
    wake.instanceMatrix.needsUpdate = true;
  }

  return { group, update, trees, chimes, baseA, baseB };
}
