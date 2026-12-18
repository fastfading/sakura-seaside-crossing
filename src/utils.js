import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { PALETTE } from './config.js';

// ------------------------------------------------------------------------------
// Random helpers
// ------------------------------------------------------------------------------
export function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
export const rand = mulberry32(20260418);
export const rr = (a, b, r = rand) => a + (b - a) * r();
export const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
export const lerp = (a, b, t) => a + (b - a) * t;
export const smoothstep = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
export const damp = (cur, target, lambda, dt) => lerp(cur, target, 1 - Math.exp(-lambda * dt));
export const TAU = Math.PI * 2;

// ------------------------------------------------------------------------------
// Canvas / texture helpers
// ------------------------------------------------------------------------------
export function makeCanvas(w, h, draw) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const ctx = c.getContext('2d');
  draw(ctx, w, h);
  return c;
}
export function canvasTex(w, h, draw, opts = {}) {
  const c = makeCanvas(w, h, draw);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = opts.linear ? THREE.NoColorSpace : THREE.SRGBColorSpace;
  tex.anisotropy = opts.aniso ?? 8;
  if (opts.repeat) {
    tex.wrapS = tex.wrapT = opts.wrap ?? THREE.RepeatWrapping;
    tex.repeat.set(opts.repeat[0], opts.repeat[1]);
  }
  if (opts.wrap) { tex.wrapS = tex.wrapT = opts.wrap; }
  tex.needsUpdate = true;
  return tex;
}
export function roundRect(ctx, x, y, w, h, r) {
  r = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}
export function irregularPoly(ctx, cx, cy, r, sides, jitter, rng) {
  ctx.beginPath();
  for (let i = 0; i < sides; i++) {
    const a = (i / sides) * TAU;
    const rad = r * (1 + (rng() - 0.5) * jitter);
    const x = cx + Math.cos(a) * rad, y = cy + Math.sin(a) * rad;
    if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
  }
  ctx.closePath();
}
export function noiseSpeckle(ctx, w, h, count, rng, colors, size = [1, 3]) {
  for (let i = 0; i < count; i++) {
    ctx.fillStyle = colors[Math.floor(rng() * colors.length)];
    const s = rr(size[0], size[1], rng);
    ctx.globalAlpha = rr(0.25, 0.85, rng);
    ctx.fillRect(rng() * w, rng() * h, s, s);
  }
  ctx.globalAlpha = 1;
}

// ------------------------------------------------------------------------------
// Materials
// ------------------------------------------------------------------------------
function makeGradient(steps) {
  const data = new Uint8Array(steps);
  const tex = new THREE.DataTexture(data, steps.length, 1, THREE.RedFormat);
  tex.minFilter = tex.magFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  tex.needsUpdate = true;
  return tex;
}
export const toonGradient = makeGradient([66, 108, 156, 210, 255]);
export const toonGradientSoft = makeGradient([96, 136, 178, 220, 255]);

const toonCache = new Map();
export function toon(color, opts = {}) {
  // 'soft' picks the softer gradient palette; neither helper option must reach three.js
  const { soft = false, cache = true, ...rest } = opts;
  const useCache = cache !== false && !rest.map && !rest.emissiveMap && !rest.transparent;
  const key = useCache ? color + '|' + (soft ? 's' : 'h') + '|' + JSON.stringify(rest) : null;
  if (useCache && toonCache.has(key)) return toonCache.get(key);
  const mat = new THREE.MeshToonMaterial({
    color,
    gradientMap: soft ? toonGradientSoft : toonGradient,
    ...rest,
  });
  if (useCache) toonCache.set(key, mat);
  return mat;
}
export function std(color, opts = {}) {
  return new THREE.MeshStandardMaterial({ color, roughness: 0.55, metalness: 0.0, ...opts });
}
export function basic(color, opts = {}) {
  return new THREE.MeshBasicMaterial({ color, ...opts });
}
export function glass(opts = {}) {
  return new THREE.MeshPhysicalMaterial({
    color: 0xcfe9ff, roughness: 0.06, metalness: 0.0, transparent: true, opacity: 0.22,
    side: THREE.DoubleSide, depthWrite: false, clearcoat: 1.0, clearcoatRoughness: 0.05,
    ...opts,
  });
}

// ------------------------------------------------------------------------------
// Inverted-hull outlines (view-space, so thickness stays constant under scaling)
// ------------------------------------------------------------------------------
const outlineVert = /* glsl */`
#include <common>
#include <clipping_planes_pars_vertex>
uniform float uThickness;
void main() {
  vec4 mvPosition = vec4(position, 1.0);
  vec3 objectNormal = normal;
  #ifdef USE_INSTANCING
    mvPosition = instanceMatrix * mvPosition;
    objectNormal = mat3(instanceMatrix) * objectNormal;
  #endif
  mvPosition = modelViewMatrix * mvPosition;
  vec3 viewNormal = normalize(normalMatrix * objectNormal);
  mvPosition.xyz += viewNormal * uThickness;
  gl_Position = projectionMatrix * mvPosition;
  #include <clipping_planes_vertex>
}
`;
const outlineFrag = /* glsl */`
#include <common>
#include <clipping_planes_pars_fragment>
uniform vec3 uColor;
void main() {
  #include <clipping_planes_fragment>
  gl_FragColor = vec4(uColor, 1.0);
  #include <colorspace_fragment>
}
`;
const outlineCache = new Map();
export function getOutlineMat(thickness = 0.022, color = PALETTE.ink, clippingPlanes = null) {
  const key = thickness.toFixed(4) + '|' + color + '|' + (clippingPlanes ? 'clip' + clippingPlanes.length : '');
  if (outlineCache.has(key)) return outlineCache.get(key);
  const mat = new THREE.ShaderMaterial({
    uniforms: { uThickness: { value: thickness }, uColor: { value: new THREE.Color(color) } },
    vertexShader: outlineVert,
    fragmentShader: outlineFrag,
    side: THREE.BackSide,
    clipping: true,
    toneMapped: false,
  });
  if (clippingPlanes) mat.clippingPlanes = clippingPlanes;
  outlineCache.set(key, mat);
  return mat;
}
/** Add an inverted hull child. Works for any regular mesh, including scaled ones. */
export function outlineMesh(mesh, thickness = 0.022, color = PALETTE.ink, clippingPlanes = null, skipShadow = true) {
  const hull = new THREE.Mesh(mesh.geometry, getOutlineMat(thickness, color, clippingPlanes));
  hull.castShadow = false; hull.receiveShadow = false;
  hull.frustumCulled = mesh.frustumCulled;
  hull.renderOrder = mesh.renderOrder;
  mesh.add(hull);
  return hull;
}
export function setShadow(obj, cast = true, receive = true) {
  obj.traverse((o) => {
    if (o.isMesh) {
      if (cast && o.userData.noCast !== true) o.castShadow = true;
      if (receive) o.receiveShadow = true;
    }
  });
  return obj;
}

// ------------------------------------------------------------------------------
// Geometry helpers
// ------------------------------------------------------------------------------
export const UNIT_BOX = new THREE.BoxGeometry(1, 1, 1);
export const UNIT_PLANE = new THREE.PlaneGeometry(1, 1);
export const UNIT_CYL = new THREE.CylinderGeometry(0.5, 0.5, 1, 12);

export function box(parent, w, h, d, mat, x = 0, y = 0, z = 0, opts = {}) {
  const m = new THREE.Mesh(UNIT_BOX, mat);
  m.scale.set(w, h, d);
  m.position.set(x, y, z);
  if (opts.rx) m.rotation.x = opts.rx;
  if (opts.ry) m.rotation.y = opts.ry;
  if (opts.rz) m.rotation.z = opts.rz;
  m.castShadow = opts.cast ?? true;
  m.receiveShadow = opts.receive ?? true;
  if (opts.name) m.name = opts.name;
  if (parent) parent.add(m);
  if (opts.outline) outlineMesh(m, typeof opts.outline === 'number' ? opts.outline : 0.022, opts.outlineColor ?? PALETTE.ink, opts.clip ?? null);
  return m;
}

export function cylinder(parent, rt, rb, h, seg, mat, x = 0, y = 0, z = 0, opts = {}) {
  const geo = new THREE.CylinderGeometry(rt, rb, h, seg, opts.hSeg ?? 1, opts.open ?? false, opts.thetaStart ?? 0, opts.thetaLength ?? TAU);
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  if (opts.rx) m.rotation.x = opts.rx;
  if (opts.ry) m.rotation.y = opts.ry;
  if (opts.rz) m.rotation.z = opts.rz;
  m.castShadow = opts.cast ?? true;
  m.receiveShadow = opts.receive ?? true;
  if (parent) parent.add(m);
  if (opts.outline) outlineMesh(m, typeof opts.outline === 'number' ? opts.outline : 0.02, opts.outlineColor ?? PALETTE.ink, opts.clip ?? null);
  return m;
}

export function plane(parent, w, h, mat, x = 0, y = 0, z = 0, opts = {}) {
  const m = new THREE.Mesh(opts.geo ?? UNIT_PLANE, mat);
  m.scale.set(w, h, 1);
  m.position.set(x, y, z);
  if (opts.rx) m.rotation.x = opts.rx;
  if (opts.ry) m.rotation.y = opts.ry;
  if (opts.rz) m.rotation.z = opts.rz;
  m.castShadow = opts.cast ?? false;
  m.receiveShadow = opts.receive ?? false;
  if (opts.name) m.name = opts.name;
  if (parent) parent.add(m);
  return m;
}

/** Tube along a curve with varying radius. points: Vector3[], radii: number[] (same length) */
export function taperedTube(points, radii, radialSegments = 7, tubularSegments = 24, closed = false) {
  const curve = new THREE.CatmullRomCurve3(points, closed, 'catmullrom', 0.5);
  const frames = curve.computeFrenetFrames(tubularSegments, closed);
  const pos = [], norm = [], uv = [], idx = [];
  const P = new THREE.Vector3(), N = new THREE.Vector3(), B = new THREE.Vector3();
  const len = points.length;
  for (let i = 0; i <= tubularSegments; i++) {
    const t = i / tubularSegments;
    curve.getPointAt(t, P);
    const ft = t * (len - 1);
    const i0 = Math.floor(ft), i1 = Math.min(len - 1, i0 + 1);
    const rad = lerp(radii[i0], radii[i1], ft - i0);
    N.copy(frames.normals[i]); B.copy(frames.binormals[i]);
    for (let j = 0; j <= radialSegments; j++) {
      const a = (j / radialSegments) * TAU;
      const sin = Math.sin(a), cos = -Math.cos(a);
      const nx = cos * N.x + sin * B.x, ny = cos * N.y + sin * B.y, nz = cos * N.z + sin * B.z;
      pos.push(P.x + rad * nx, P.y + rad * ny, P.z + rad * nz);
      norm.push(nx, ny, nz);
      uv.push(t, j / radialSegments);
    }
  }
  for (let i = 0; i < tubularSegments; i++) {
    for (let j = 0; j < radialSegments; j++) {
      const a = i * (radialSegments + 1) + j, b = a + 1, c = (i + 1) * (radialSegments + 1) + j, d = c + 1;
      idx.push(a, c, b, b, c, d);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(norm, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeBoundingSphere();
  return g;
}

/** Merge geometries after baking a matrix into each. */
export function mergeTransformed(items) {
  const geos = [];
  for (const { geo, matrix } of items) {
    const g = geo.clone();
    if (matrix) g.applyMatrix4(matrix);
    geos.push(g);
  }
  // normalize attributes: keep position, normal, uv only
  for (const g of geos) {
    for (const name of Object.keys(g.attributes)) {
      if (!['position', 'normal', 'uv'].includes(name)) g.deleteAttribute(name);
    }
    if (!g.attributes.uv) {
      const n = g.attributes.position.count;
      g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(n * 2), 2));
    }
    if (!g.index) {
      // mergeGeometries requires consistent indexed/non-indexed
    }
  }
  return mergeGeometries(geos, false);
}

export function mat4(pos = [0, 0, 0], euler = [0, 0, 0], scale = [1, 1, 1]) {
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(euler[0], euler[1], euler[2], 'YXZ'));
  m.compose(new THREE.Vector3(...pos), q, new THREE.Vector3(...(Array.isArray(scale) ? scale : [scale, scale, scale])));
  return m;
}

export function makeGlowTexture(inner = 'rgba(255,225,170,1)', outer = 'rgba(255,170,90,0)') {
  return canvasTex(128, 128, (ctx, w, h) => {
    const g = ctx.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2);
    g.addColorStop(0, inner);
    g.addColorStop(0.28, inner);
    g.addColorStop(0.6, outer.replace(/[\d.]+\)$/, '0.35)'));
    g.addColorStop(1, outer);
    ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
  });
}

export function glowSprite(color, size = 1.0, opacity = 0.8) {
  // Soft additive billboard glow without relying on texture per color
  const mat = new THREE.SpriteMaterial({
    map: glowTex, color, transparent: true, opacity,
    blending: THREE.AdditiveBlending, depthWrite: false, depthTest: true,
    toneMapped: false,
  });
  const s = new THREE.Sprite(mat);
  s.scale.setScalar(size);
  return s;
}
export const glowTex = (() => {
  if (typeof document === 'undefined') return null;
  return canvasTex(128, 128, (ctx, w, h) => {
    const g = ctx.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2);
    g.addColorStop(0, 'rgba(255,255,255,1)');
    g.addColorStop(0.18, 'rgba(255,255,255,0.85)');
    g.addColorStop(0.45, 'rgba(255,255,255,0.28)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
  });
})();

/** A flat shadow/glow decal lying on the ground. */
export function groundGlow(parent, color, w, d, x, y, z, opacity = 0.55) {
  const mat = new THREE.MeshBasicMaterial({ map: glowTex, color, transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false });
  const m = new THREE.Mesh(UNIT_PLANE, mat);
  m.rotation.x = -Math.PI / 2;
  m.scale.set(w, d, 1);
  m.position.set(x, y, z);
  m.renderOrder = 3;
  parent.add(m);
  return m;
}

export function catmull(points, t) {
  const curve = new THREE.CatmullRomCurve3(points, false, 'catmullrom', 0.5);
  return curve.getPointAt(clamp(t, 0, 1));
}
