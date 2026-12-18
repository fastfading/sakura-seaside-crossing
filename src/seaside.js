import * as THREE from 'three';
import {
  BASE_HALF, BASE_BOTTOM, SEA_EDGE_Z, WATER_Y, SEABED_Y, ROAD_NEAR_Z, ROAD_FAR_Z, ROAD_MID_Z, ROAD_Y,
  PROMENADE_Y, PATH_ZJ, PALETTE, SUN_DIR,
} from './config.js';
import {
  box, cylinder, plane, outlineMesh, toon, std, basic, mulberry32, rr, TAU, smoothstep, lerp, clamp,
  UNIT_PLANE, UNIT_BOX,
} from './utils.js';
import {
  soilSideTexture, grassTexture, seabedTexture, asphaltTexture, sidewalkTexture, quayBlockTexture,
  brassPlaqueTexture, roadTextTexture, brickTextures,
} from './textures.js';

const HALF = BASE_HALF;

// ------------------------------------------------------------------------------
// Water surface shader
// ------------------------------------------------------------------------------
const waterVert = /* glsl */`
uniform float uTime;
varying vec3 vWorld;
void main() {
  vec4 wp = modelMatrix * vec4(position, 1.0);
  float wave = sin(wp.x * 1.45 + uTime * 1.15) * 0.018
             + sin(wp.z * 3.1 - uTime * 1.65 + wp.x * 0.7) * 0.012
             + sin(wp.x * 3.4 + wp.z * 2.1 - uTime * 2.05) * 0.006;
  wp.y += wave;
  vWorld = wp.xyz;
  gl_Position = projectionMatrix * viewMatrix * wp;
}
`;
const waterFrag = /* glsl */`
uniform float uTime;
uniform vec3 uShallow, uMid, uDeep, uSkyTop, uHorizon, uSunColor, uSunDir, uFoam;
uniform vec3 uRipples[4];
uniform float uShoreZ, uFarZ;
varying vec3 vWorld;

float hash21(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}
float vnoise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash21(i), hash21(i + vec2(1,0)), f.x), mix(hash21(i + vec2(0,1)), hash21(i + vec2(1,1)), f.x), f.y);
}
float waveH(vec2 p) {
  return sin(p.x * 2.8 + p.y * 3.1 + uTime * 1.3) * 0.5
       + sin(p.x * 5.1 - p.y * 4.3 - uTime * 1.8) * 0.3
       + sin(p.x * 9.0 + p.y * 7.0 + uTime * 2.3) * 0.2;
}

void main() {
  vec2 p = vWorld.xz;
  float depth = clamp((p.y - uShoreZ) / (uFarZ - uShoreZ), 0.0, 1.0);
  // gentle procedural perturbation of the wave normal
  vec2 np = p * vec2(2.6, 3.5);
  float nx = vnoise(np + vec2(uTime * 0.24, 1.3)) - 0.5;
  float nz = vnoise(np + vec2(4.7, -uTime * 0.21)) - 0.5;
  float e = 0.07;
  float h0 = waveH(p);
  float hx = waveH(p + vec2(e, 0.0));
  float hz = waveH(p + vec2(0.0, e));
  vec3 N = normalize(vec3(-(hx - h0) * 2.0 + nx * 0.34, 1.0, -(hz - h0) * 2.0 + nz * 0.34));
  vec3 V = normalize(cameraPosition - vWorld);
  float fres = pow(1.0 - clamp(dot(N, V), 0.0, 1.0), 2.6);

  // layered body colour : clear aqua by the quay deepening to dusk blue
  float d1 = smoothstep(0.0, 0.32, depth);
  float d2 = smoothstep(0.2, 0.86, depth);
  vec3 col = mix(uShallow, uMid, d1);
  col = mix(col, uDeep, d2 * 0.86);
  // broad, soft toon swell ribbons
  float contour = waveH(p * 1.15 + vec2(uTime * 0.07, 0.0));
  float band1 = smoothstep(0.52, 0.58, contour) * (1.0 - smoothstep(0.67, 0.72, contour));
  col += vec3(0.09, 0.16, 0.17) * band1 * (0.3 + 0.35 * depth);
  col -= vec3(0.018, 0.028, 0.01) * smoothstep(0.27, 0.31, contour) * (1.0 - smoothstep(0.38, 0.43, contour));
  // shallow water caustic net near the quay & stairs
  float ca = abs(sin(p.x * 4.6 + p.y * 3.4 + uTime * 0.65 + sin(p.y * 3.6) * 1.3));
  float ca2 = abs(sin(p.x * 2.3 - p.y * 5.4 - uTime * 0.5 + 1.2));
  float net = smoothstep(0.82, 0.97, ca * ca2) * (1.0 - smoothstep(0.04, 0.38, depth));
  col += vec3(0.55, 0.86, 0.80) * net * 0.34;

  // dusk reflection : warm horizon toward the seaward / sunward side, lavender elsewhere
  vec3 R = reflect(-V, N);
  float skyMix = smoothstep(-0.2, 0.7, R.x * 0.45 + R.z * 0.3 + 0.38);
  vec3 skyRef = mix(uSkyTop, uHorizon, skyMix);
  skyRef = mix(skyRef, uSunColor, smoothstep(0.2, 0.9, R.x) * 0.55);
  col = mix(col, skyRef, clamp(fres * 0.58, 0.0, 0.55));
  // a broad painterly sheet of sunset colour floating on the open water
  float warmMirror = smoothstep(0.04, 0.46, depth) * (1.0 - smoothstep(0.78, 1.0, depth));
  float sunSideX = smoothstep(-0.6, 0.75, p.x / 10.0);
  vec3 warmCol = mix(vec3(0.95, 0.6, 0.55), vec3(1.0, 0.78, 0.52), sunSideX);
  float mirrorNoise = 0.55 + 0.45 * vnoise(p * vec2(1.2, 2.2) + vec2(-uTime * 0.12, uTime * 0.08));
  col = mix(col, warmCol, warmMirror * (0.08 + 0.16 * sunSideX) * mirrorNoise);

  // sun path : a few broad golden glints and slender ribbons, never noisy speckles
  vec3 R2 = reflect(-V, N);
  float sd = max(dot(R2, normalize(uSunDir)), 0.0);
  float spec = pow(sd, 14.0) * 0.42 + pow(sd, 55.0) * 0.55;
  vec2 gp = p * vec2(1.55, 3.0) + vec2(-uTime * 0.38, uTime * 0.16);
  float gN = vnoise(gp + vec2(sin(gp.y * 1.5 + uTime * 0.55) * 0.55, 0.0));
  float gMask = smoothstep(-0.22, 0.5, p.x / 10.0 + (p.y - uShoreZ) * 0.05) * smoothstep(0.1, 0.42, depth);
  float glint = smoothstep(0.66, 0.79, gN) * gMask;
  float ribbon = smoothstep(0.78, 0.9, vnoise(p * vec2(3.2, 8.2) + vec2(-uTime * 0.5, uTime * 0.12))) * gMask;
  vec3 glintCol = mix(uSunColor, vec3(1.0, 0.78, 0.55), 0.42);
  col += glintCol * (spec * 0.74 + glint * 0.28 + ribbon * 0.34);

  // occasional ripples
  float ripple = 0.0;
  for (int i = 0; i < 4; i++) {
    vec3 rp = uRipples[i];
    if (rp.z >= 0.0 && rp.z < 3.0) {
      float dist = length(p - rp.xy);
      float radius = rp.z * 0.62 + 0.04;
      float fade = (1.0 - smoothstep(2.15, 3.0, rp.z));
      float ring1 = 1.0 - smoothstep(0.0, 0.06, abs(dist - radius));
      float ring2 = 1.0 - smoothstep(0.0, 0.045, abs(dist - radius * 0.62));
      ripple += (ring1 + ring2 * 0.55) * fade;
    }
  }
  ripple = clamp(ripple, 0.0, 1.0);
  col = mix(col, vec3(0.9, 0.98, 1.0), ripple * 0.68);
  col += uSunColor * ripple * 0.16;

  // small lapping foam line against the quay
  float wob = sin(p.x * 4.2 + uTime * 1.05) * 0.009 + sin(p.x * 9.5 - uTime * 1.6) * 0.005;
  float shore = depth + wob;
  float foam1 = 1.0 - smoothstep(0.016, 0.048, shore);
  float lace = smoothstep(0.5, 0.8, sin(p.x * 18.0 + uTime * 1.35) * sin(p.x * 6.0 - uTime * 0.9 + 1.2));
  float foam2 = (1.0 - smoothstep(0.048, 0.09, shore)) * lace * 0.5;
  float foam = clamp(foam1 + foam2, 0.0, 1.0);
  col = mix(col, uFoam, foam * 0.82);

  float alpha = mix(0.52, 0.87, smoothstep(0.0, 0.5, depth));
  alpha = clamp(alpha + fres * 0.12 + glint * 0.14 + ribbon * 0.16 + ripple * 0.2 + foam * 0.48, 0.0, 0.95);
  gl_FragColor = vec4(col, alpha);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;

const cutawayVert = /* glsl */`
varying vec2 vUv;
varying vec3 vWorld;
void main() {
  vUv = uv;
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vWorld = wp.xyz;
  gl_Position = projectionMatrix * viewMatrix * wp;
}
`;
const cutawayFrag = /* glsl */`
uniform float uTime;
uniform vec3 uTop, uMid, uDeep, uFoam, uSunColor;
uniform float uDepth;
varying vec2 vUv;
varying vec3 vWorld;

float hash21(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}
void main() {
  float x = vWorld.x + vWorld.z * 0.71;  // continuous along all three cut faces
  float down = 1.0 - vUv.y;              // 0 at the waterline, 1 at the seabed
  vec3 col = mix(uTop, uMid, smoothstep(0.0, 0.5, down));
  col = mix(col, uDeep, smoothstep(0.36, 1.0, down));

  // soft diagonal light shafts slanting through the water
  float shaft = sin(x * 1.9 + down * 4.2 + sin(x * 0.7 + uTime * 0.3) * 1.2 + uTime * 0.2);
  shaft = smoothstep(0.5, 1.0, shaft) * (1.0 - down * 0.72);
  float shaft2 = sin(x * 3.7 - down * 6.4 + uTime * 0.34 + 1.7);
  shaft2 = smoothstep(0.7, 1.0, shaft2) * (1.0 - down * 0.86);
  col += uSunColor * (shaft * 0.18 + shaft2 * 0.11);

  // delicate caustic threads drifting near the surface
  float ca = abs(sin(x * 3.6 + down * 7.5 + uTime * 0.8 + sin(x * 1.6 + uTime * 0.3) * 1.4));
  float ca2 = abs(sin(x * 2.2 - down * 9.0 - uTime * 0.55 + 1.9));
  float caustic = smoothstep(0.86, 0.99, ca * ca2) * (1.0 - smoothstep(0.35, 0.8, down));
  col = mix(col, vec3(0.84, 1.0, 0.96), caustic * 0.42);

  // sparse little bubbles rising in the glassy cross-section
  vec2 gp = vec2(x * 4.6, down * 8.0 + uTime * 0.5);
  vec2 gi = floor(gp); vec2 gf = fract(gp) - 0.5;
  float h = hash21(gi);
  vec2 off = vec2((hash21(gi + 7.1) - 0.5) * 0.45, (hash21(gi + 2.7) - 0.5) * 0.3 + sin(uTime * 1.1 + h * 20.0) * 0.06);
  float bub = (1.0 - smoothstep(0.035, 0.075, length(gf - off))) * step(0.86, h);
  col = mix(col, vec3(0.92, 1.0, 1.0), bub * 0.6);

  // bright meniscus at the waterline, a soft sandy glow at the bottom
  float topLine = smoothstep(0.05, 0.0, down);
  float waveLine = smoothstep(0.026, 0.0, abs(down - (0.022 + 0.008 * sin(x * 5.2 + uTime * 1.5))));
  col = mix(col, uFoam, clamp(topLine * 0.5 + waveLine * 0.62, 0.0, 0.9));
  col = mix(col, vec3(0.6, 0.65, 0.56), smoothstep(0.9, 1.0, down) * 0.4);

  // crystal-clear cutaway: lower alpha lets the fish and seabed read through
  float alpha = mix(0.3, 0.55, smoothstep(0.0, 1.0, down));
  alpha += caustic * 0.1 + shaft * 0.06 + bub * 0.22 + topLine * 0.3 + waveLine * 0.2;
  gl_FragColor = vec4(col, clamp(alpha, 0.0, 0.88));
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;

export function buildSeaside(scene, timeUniform) {
  const group = new THREE.Group();
  group.name = 'seaside';
  scene.add(group);

  const ripples = [
    new THREE.Vector3(0, 0, -1), new THREE.Vector3(0, 0, -1), new THREE.Vector3(0, 0, -1), new THREE.Vector3(0, 0, -1),
  ];
  let rippleCursor = 0;
  function addRipple(x, z) {
    ripples[rippleCursor].set(x, z, 0);
    rippleCursor = (rippleCursor + 1) % ripples.length;
  }

  // ---------------------------------------------------------------------------
  // Base slab + soil sides + aftermarket display plinth
  // ---------------------------------------------------------------------------
  const soilTex = soilSideTexture();
  const soilMat = new THREE.MeshBasicMaterial({ map: soilTex, color: 0xe1d4dc });
  const landSlabGeo = new THREE.BoxGeometry(20, -BASE_BOTTOM, SEA_EDGE_Z + 10);
  const baseMats = [
    soilMat, soilMat,
    new THREE.MeshBasicMaterial({ color: 0x6c7d61 }),
    new THREE.MeshBasicMaterial({ color: 0x3c313f }),
    new THREE.MeshBasicMaterial({ color: 0x7a5c54 }), soilMat,
  ];
  const landSlab = new THREE.Mesh(landSlabGeo, baseMats);
  landSlab.position.set(0, BASE_BOTTOM / 2, (SEA_EDGE_Z - 10) / 2);
  landSlab.receiveShadow = false;
  group.add(landSlab);

  // ground top (grass / earth)
  const grassMap = grassTexture(); grassMap.repeat.set(5.2, 4.2);
  const groundMat = toon(0xffffff, { map: grassMap, cache: false });
  const groundTop = plane(group, 20, SEA_EDGE_Z + 10, groundMat, 0, 0.001, (SEA_EDGE_Z - 10) / 2, { rx: -Math.PI / 2, receive: true });
  groundTop.renderOrder = 0;

  // seabed below the water column
  const seabedMap = seabedTexture(); seabedMap.repeat.set(5.5, 1.3);
  const seabedBase = new THREE.Mesh(UNIT_BOX, new THREE.MeshBasicMaterial({ color: 0xc2b09a }));
  seabedBase.scale.set(20, SEABED_Y - BASE_BOTTOM, 10 - SEA_EDGE_Z);
  seabedBase.position.set(0, (SEABED_Y + BASE_BOTTOM) / 2, (SEA_EDGE_Z + 10) / 2);
  group.add(seabedBase);
  const seabedTop = plane(group, 20, 10 - SEA_EDGE_Z, basic(0xffffff, { map: seabedMap }), 0, SEABED_Y + 0.004, (SEA_EDGE_Z + 10) / 2, { rx: -Math.PI / 2 });
  seabedTop.receiveShadow = false;

  // seabed side cross-section (front + sides)
  const bedSideMat = new THREE.MeshBasicMaterial({ map: soilTex, color: 0xb8b6ce });
  const frontBed = plane(group, 20, SEABED_Y - BASE_BOTTOM, bedSideMat, 0, (SEABED_Y + BASE_BOTTOM) / 2, 10.002, { ry: 0 });
  frontBed.material.map = soilTex;
  // tint with an underwater blue overlay
  const tintFront = plane(group, 20, SEABED_Y - BASE_BOTTOM, new THREE.MeshBasicMaterial({ color: 0x3b7196, transparent: true, opacity: 0.42, depthWrite: false }), 0, (SEABED_Y + BASE_BOTTOM) / 2, 10.006);
  for (const sx of [-1, 1]) {
    const p = plane(group, 10 - SEA_EDGE_Z, SEABED_Y - BASE_BOTTOM, bedSideMat, sx * 10.002, (SEABED_Y + BASE_BOTTOM) / 2, (SEA_EDGE_Z + 10) / 2, { ry: sx * Math.PI / 2 });
    plane(group, 10 - SEA_EDGE_Z, SEABED_Y - BASE_BOTTOM, new THREE.MeshBasicMaterial({ color: 0x3b7196, transparent: true, opacity: 0.42, depthWrite: false }), sx * 10.006, (SEABED_Y + BASE_BOTTOM) / 2, (SEA_EDGE_Z + 10) / 2, { ry: sx * Math.PI / 2 });
  }

  // collector's display plinth (dark lacquer with a thin brass edge and nameplate)
  const plinthMat = toon(0x2e2338, { soft: true });
  const plinth = box(group, 20.52, 0.36, 20.52, plinthMat, 0, BASE_BOTTOM - 0.18, 0, { outline: 0.035 });
  // beveled upper lip
  box(group, 20.62, 0.055, 20.62, toon(0x3a2b43, { soft: true }), 0, BASE_BOTTOM - 0.028, 0, { outline: 0.02 });
  const brassMat = std(0xd9ac62, { metalness: 0.85, roughness: 0.3, emissive: 0x4a2b10, emissiveIntensity: 0.25 });
  box(group, 20.55, 0.028, 20.55, brassMat, 0, BASE_BOTTOM - 0.075, 0, { cast: false });
  // bottom shadow line / foot
  box(group, 20.4, 0.06, 20.4, toon(0x231a2b, { soft: true }), 0, BASE_BOTTOM - 0.375, 0, { outline: 0.03 });
  // brass plaque on front face of plinth
  const plaque = plane(group, 2.55, 0.27, new THREE.MeshBasicMaterial({ map: brassPlaqueTexture(), toneMapped: false }), 0.25, BASE_BOTTOM - 0.185, 10.262);
  // tiny plaque rivets
  for (const dx of [-1.3, 1.3]) {
    cylinder(group, 0.018, 0.018, 0.016, 8, brassMat, 0.25 + dx, BASE_BOTTOM - 0.185, 10.268, { rx: Math.PI / 2, cast: false });
  }
  // side thickness plates on plinth (small brass corner caps)
  for (const sx of [-1, 1]) {
    box(group, 0.08, 0.38, 0.08, brassMat, sx * 10.22, BASE_BOTTOM - 0.18, 10.22, { cast: false, outline: 0.015 });
    box(group, 0.08, 0.38, 0.08, brassMat, sx * 10.22, BASE_BOTTOM - 0.18, -10.22, { cast: false, outline: 0.015 });
  }

  // ---------------------------------------------------------------------------
  // Water: surface, transparent cross-section planes, seabed details, fish
  // ---------------------------------------------------------------------------
  const waterGeo = new THREE.PlaneGeometry(20, 10 - SEA_EDGE_Z + 0.04, 150, 34);
  waterGeo.rotateX(-Math.PI / 2);
  const cShallow = new THREE.Color(0x8ee8dd), cMid = new THREE.Color(0x3cb4cb), cDeep = new THREE.Color(0x2761ad);
  const cSkyTop = new THREE.Color(0x9a8ee0), cHorizon = new THREE.Color(0xffbc95), cSun = new THREE.Color(0xffd391);
  const cFoam = new THREE.Color(0xfff4e6);
  const waterUniforms = {
    uTime: { value: 0 },
    uShallow: { value: cShallow }, uMid: { value: cMid }, uDeep: { value: cDeep },
    uSkyTop: { value: cSkyTop }, uHorizon: { value: cHorizon }, uSunColor: { value: cSun },
    uSunDir: { value: SUN_DIR.clone() }, uFoam: { value: cFoam },
    uRipples: { value: ripples }, uShoreZ: { value: SEA_EDGE_Z + 0.03 }, uFarZ: { value: 10.0 },
  };
  const waterMat = new THREE.ShaderMaterial({
    uniforms: waterUniforms, vertexShader: waterVert, fragmentShader: waterFrag,
    transparent: true, depthWrite: false, side: THREE.DoubleSide,
  });
  const water = new THREE.Mesh(waterGeo, waterMat);
  water.position.set(0, WATER_Y, (SEA_EDGE_Z + 10) / 2);
  water.renderOrder = 2;
  group.add(water);

  const depthH = WATER_Y - SEABED_Y;
  const cutUniforms = (isFront) => ({
    uTime: waterUniforms.uTime,
    uTop: { value: new THREE.Color(0x7fe0dc) }, uMid: { value: new THREE.Color(0x2f9cc5) }, uDeep: { value: new THREE.Color(0x1d3f83) },
    uFoam: { value: cFoam }, uSunColor: { value: cSun }, uDepth: { value: depthH },
  });
  const cutMatFront = new THREE.ShaderMaterial({ uniforms: cutUniforms(true), vertexShader: cutawayVert, fragmentShader: cutawayFrag, transparent: true, depthWrite: false, side: THREE.DoubleSide });
  const frontCut = plane(group, 20, depthH, cutMatFront, 0, (WATER_Y + SEABED_Y) / 2, 10.012);
  frontCut.renderOrder = 4;
  const cutMatL = new THREE.ShaderMaterial({ uniforms: cutUniforms(false), vertexShader: cutawayVert, fragmentShader: cutawayFrag, transparent: true, depthWrite: false, side: THREE.DoubleSide });
  const leftCut = plane(group, 10 - SEA_EDGE_Z, depthH, cutMatL, -10.012, (WATER_Y + SEABED_Y) / 2, (SEA_EDGE_Z + 10) / 2, { ry: -Math.PI / 2 });
  leftCut.renderOrder = 4;
  const cutMatR = new THREE.ShaderMaterial({ uniforms: cutUniforms(false), vertexShader: cutawayVert, fragmentShader: cutawayFrag, transparent: true, depthWrite: false, side: THREE.DoubleSide });
  const rightCut = plane(group, 10 - SEA_EDGE_Z, depthH, cutMatR, 10.012, (WATER_Y + SEABED_Y) / 2, (SEA_EDGE_Z + 10) / 2, { ry: Math.PI / 2 });
  rightCut.renderOrder = 4;
  // glass highlights along the top cut edge
  const edgeGlowMat = new THREE.MeshBasicMaterial({ color: 0xf5f1e8, transparent: true, opacity: 0.7, toneMapped: false });
  box(group, 20.02, 0.018, 0.022, edgeGlowMat, 0, WATER_Y + 0.012, 10.022, { cast: false, receive: false });
  for (const sx of [-1, 1]) box(group, 0.022, 0.018, 10 - SEA_EDGE_Z, edgeGlowMat, sx * 10.022, WATER_Y + 0.012, (SEA_EDGE_Z + 10) / 2, { cast: false, receive: false });
  // thin dark frame line where the water meets the seabed cutaway
  box(group, 20.02, 0.025, 0.022, basic(0x27395a), 0, SEABED_Y + 0.005, 10.014, { cast: false, receive: false });

  // seabed dressing: pebbles, seaweed, starfish (visible through clear water)
  const seaRng = mulberry32(6161);
  const pebbleGeo = new THREE.DodecahedronGeometry(1, 0);
  const pebbleMats = [toon(0x8f8798), toon(0xa899a0), toon(0x75839a), toon(0xb8a496)];
  for (let i = 0; i < 16; i++) {
    const peb = new THREE.Mesh(pebbleGeo, pebbleMats[i % pebbleMats.length]);
    const s = rr(0.07, 0.2, seaRng);
    peb.scale.set(s * rr(0.8, 1.5, seaRng), s * rr(0.4, 0.7, seaRng), s * rr(0.8, 1.4, seaRng));
    peb.position.set(rr(-9, 9, seaRng), SEABED_Y + s * 0.22, rr(6.6, 9.75, seaRng));
    peb.rotation.y = rr(0, TAU, seaRng);
    group.add(peb);
  }
  // rounded boulders near the quay
  for (const [x, z, s] of [[-7.6, 7.0, 0.28], [-6.9, 7.25, 0.2], [5.8, 7.1, 0.25], [6.45, 7.25, 0.18], [8.4, 8.7, 0.3], [-2.7, 9.2, 0.24]]) {
    const rock = new THREE.Mesh(new THREE.IcosahedronGeometry(1, 1), toon(0x7b7d94, { soft: true }));
    rock.scale.set(s * 1.3, s * 0.72, s);
    rock.position.set(x, SEABED_Y + s * 0.42, z);
    rock.rotation.set(rr(-0.2, 0.2, seaRng), rr(0, TAU, seaRng), 0);
    group.add(rock);
  }
  // seaweed ribbons
  const weedMat = toon(0x4f9c8c, { soft: true, side: THREE.DoubleSide });
  const weedMat2 = toon(0x6fbb9d, { soft: true, side: THREE.DoubleSide });
  for (const [x, z] of [[-5.4, 8.7], [-5.1, 8.9], [2.9, 8.1], [3.15, 8.35], [7.6, 9.1], [-8.7, 8.0]]) {
    for (let k = 0; k < 3; k++) {
      const h = rr(0.35, 0.65, seaRng);
      const blade = new THREE.Mesh(new THREE.ConeGeometry(0.055, h, 5), k % 2 ? weedMat : weedMat2);
      blade.position.set(x + rr(-0.12, 0.12, seaRng), SEABED_Y + h / 2, z + rr(-0.1, 0.1, seaRng));
      blade.rotation.z = rr(-0.25, 0.25, seaRng);
      blade.rotation.x = rr(-0.15, 0.15, seaRng);
      group.add(blade);
    }
  }
  // little orange starfish on the sand
  {
    const pts = [];
    for (let i = 0; i < 10; i++) { const a = (i / 10) * TAU, rad = i % 2 ? 0.055 : 0.15; pts.push(new THREE.Vector2(Math.cos(a) * rad, Math.sin(a) * rad)); }
    const shape = new THREE.Shape(pts);
    const star = new THREE.Mesh(new THREE.ShapeGeometry(shape), basic(0xffa36a));
    star.rotation.x = -Math.PI / 2; star.rotation.z = 0.4;
    star.position.set(1.15, SEABED_Y + 0.02, 8.75);
    group.add(star);
  }
  // a few shell dots
  for (let i = 0; i < 8; i++) {
    const shell = new THREE.Mesh(new THREE.SphereGeometry(0.055, 8, 5, 0, TAU, 0, Math.PI / 2), basic(i % 2 ? 0xffe9dc : 0xffd0d8));
    shell.scale.set(1, 0.45, 0.8);
    shell.position.set(rr(-8, 8, seaRng), SEABED_Y + 0.01, rr(7.5, 9.8, seaRng));
    group.add(shell);
  }

  // small swimming fish (visible through the clear water / cutaway)
  const fishes = [];
  function makeFish(color, len = 0.3) {
    const f = new THREE.Group();
    const mat = toon(color, { soft: true });
    const body = new THREE.Mesh(new THREE.SphereGeometry(0.5, 10, 7), mat);
    body.scale.set(len, len * 0.42, len * 0.26);
    f.add(body);
    const tail = new THREE.Mesh(new THREE.ConeGeometry(len * 0.3, len * 0.48, 4), mat);
    tail.rotation.z = Math.PI / 2; tail.scale.set(1, 1, 0.35);
    tail.position.x = -len * 0.68;
    f.add(tail);
    const dorsal = new THREE.Mesh(new THREE.ConeGeometry(len * 0.16, len * 0.26, 3), mat);
    dorsal.position.set(-0.02, len * 0.22, 0); dorsal.scale.z = 0.4;
    f.add(dorsal);
    const eyeW = new THREE.Mesh(new THREE.SphereGeometry(len * 0.07, 6, 5), basic(0xfff8ee));
    eyeW.position.set(len * 0.3, len * 0.08, len * 0.11); f.add(eyeW);
    const eyeB = new THREE.Mesh(new THREE.SphereGeometry(len * 0.035, 6, 5), basic(0x2a2030));
    eyeB.position.set(len * 0.33, len * 0.08, len * 0.135); f.add(eyeB);
    f.userData.tail = tail;
    return f;
  }
  const fishDefs = [
    { c: 0xff9f6e, l: 0.34, baseX: -5.2, range: 1.5, y: -0.62, z: 9.5, sp: 0.42, ph: 0.0 },
    { c: 0xffd27a, l: 0.26, baseX: -4.3, range: 1.9, y: -0.38, z: 9.15, sp: 0.33, ph: 2.1 },
    { c: 0x9ed8ef, l: 0.28, baseX: 0.4, range: 2.4, y: -0.55, z: 9.6, sp: 0.36, ph: 4.0 },
    { c: 0xffb6c8, l: 0.22, baseX: 3.8, range: 1.3, y: -0.72, z: 9.3, sp: 0.47, ph: 1.2 },
    { c: 0xffe0a8, l: 0.25, baseX: 6.0, range: 1.6, y: -0.32, z: 9.45, sp: 0.3, ph: 3.3 },
  ];
  for (const d of fishDefs) {
    const f = makeFish(d.c, d.l);
    f.position.set(d.baseX, d.y, d.z);
    group.add(f);
    fishes.push({ mesh: f, ...d });
  }

  // ---------------------------------------------------------------------------
  // Quay wall, coastal road, promenade, stairs, railing
  // ---------------------------------------------------------------------------
  // coastal road slab
  const roadSlab = box(group, 20, 0.07, ROAD_FAR_Z - ROAD_NEAR_Z, toon(0x5d566c), 0, ROAD_Y - 0.035, ROAD_MID_Z, { cast: false });
  const asphaltMap = asphaltTexture(); asphaltMap.repeat.set(9, 0.62);
  const asphaltMat = std(0xffffff, { map: asphaltMap, roughness: 0.38, metalness: 0.12 });
  const roadTop = plane(group, 20, ROAD_FAR_Z - ROAD_NEAR_Z, asphaltMat, 0, ROAD_Y + 0.001, ROAD_MID_Z, { rx: -Math.PI / 2, receive: true });
  // slight glossy overlay to catch the low sun
  const roadSheen = plane(group, 20, ROAD_FAR_Z - ROAD_NEAR_Z, new THREE.MeshBasicMaterial({ color: 0xffb178, transparent: true, opacity: 0.06, blending: THREE.AdditiveBlending, depthWrite: false }), 0, ROAD_Y + 0.004, ROAD_MID_Z, { rx: -Math.PI / 2 });

  // pavers for the seaside promenade
  const walkSlab = box(group, 20, 0.075, 0.56, toon(0xb6a8a6), 0, 0.037, 5.9, { cast: false });
  const walkMap = sidewalkTexture(); walkMap.repeat.set(23, 0.64);
  const walkMat = std(0xffffff, { map: walkMap, roughness: 0.62, metalness: 0.02 });
  plane(group, 20, 0.53, walkMat, 0, PROMENADE_Y + 0.001, 5.895, { rx: -Math.PI / 2, receive: true });
  // curb between road and promenade
  box(group, 20, 0.105, 0.075, toon(0xc9bcb8), 0, 0.04, 5.645, { outline: 0.015, cast: false });

  // quay wall face + cap
  const quayMap = quayBlockTexture(); quayMap.repeat.set(11, 1);
  const quayMat = toon(0xffffff, { map: quayMap, cache: false });
  const quayWall = box(group, 20, 0.30, 0.12, quayMat, 0, -0.04, 6.19, { outline: 0.025 });
  box(group, 20, 0.055, 0.21, toon(0xcfc3bc), 0, 0.092, 6.155, { outline: 0.018 });
  // waterline algae strip
  box(group, 20, 0.035, 0.012, new THREE.MeshBasicMaterial({ color: 0x426d68, transparent: true, opacity: 0.75 }), 0, -0.165, 6.254, { cast: false, receive: false });

  // stairs to the water aligned with the little stone path
  {
    const stairMat = toon(0xbfb4ae);
    const edgeMat = toon(0x978d95);
    for (let i = 0; i < 4; i++) {
      const top = 0.045 - i * 0.047;
      const zc = 6.3 + i * 0.13;
      box(group, 1.16, 0.11, 0.15, stairMat, PATH_ZJ, top - 0.055, zc, { outline: 0.018 });
      box(group, 1.18, 0.025, 0.035, edgeMat, PATH_ZJ, top - 0.003, zc - 0.062, { outline: 0.012 });
    }
    for (const sx of [-1, 1]) {
      box(group, 0.115, 0.42, 0.66, toon(0xb3a7a5), PATH_ZJ + sx * 0.66, -0.06, 6.44, { rx: 0, outline: 0.02 });
      const cap = new THREE.Mesh(new THREE.SphereGeometry(0.1, 12, 8), toon(0xe9dfd2));
      cap.position.set(PATH_ZJ + sx * 0.66, 0.155, 6.15);
      cap.scale.y = 1.15; group.add(cap);
      outlineMesh(cap, 0.018);
    }
    // rope handrail posts
    for (const sx of [-1, 1]) {
      const post = cylinder(group, 0.035, 0.045, 0.42, 10, toon(0xf3eadc), PATH_ZJ + sx * 0.66, 0.33, 6.15, { outline: 0.016 });
      const knob = new THREE.Mesh(new THREE.SphereGeometry(0.055, 10, 8), toon(0xe9a35c));
      knob.position.set(PATH_ZJ + sx * 0.66, 0.56, 6.15); group.add(knob);
    }
  }

  // seaside guard rail (white painted pipe rail, with a gap at the stairs)
  const railMat = toon(0xf5efe3, { soft: true });
  const railAccent = toon(0x9fb7b5, { soft: true });
  function railSection(x0, x1) {
    const z = 6.12;
    const len = x1 - x0;
    for (const [y, r, mat] of [[0.62, 0.028, railMat], [0.38, 0.023, railMat], [0.18, 0.021, railAccent]]) {
      const bar = cylinder(group, r, r, len, 8, mat, (x0 + x1) / 2, y, z, { rz: Math.PI / 2, cast: true });
    }
    const n = Math.max(1, Math.round(len / 0.72));
    for (let i = 0; i <= n; i++) {
      const x = x0 + (len * i) / n;
      cylinder(group, 0.033, 0.036, 0.64, 8, railMat, x, 0.37, z, { cast: true });
      const cap = new THREE.Mesh(new THREE.SphereGeometry(0.048, 8, 6), railMat);
      cap.position.set(x, 0.70, z); group.add(cap);
      cylinder(group, 0.05, 0.05, 0.035, 8, railAccent, x, 0.11, z, { cast: false });
    }
    // faint outline on the top rail only
    const topHull = cylinder(group, 0.06, 0.06, len, 8, new THREE.MeshBasicMaterial({ color: PALETTE.ink, side: THREE.BackSide }), (x0 + x1) / 2, 0.62, z + 0.012, { rz: Math.PI / 2, cast: false, receive: false });
    topHull.scale.set(1, 1, 0.35);
  }
  railSection(-9.75, PATH_ZJ - 0.78);
  railSection(PATH_ZJ + 0.78, 9.75);

  // small gap bollards at the stair entry
  for (const sx of [-1, 1]) {
    cylinder(group, 0.055, 0.065, 0.46, 10, toon(0xf3eadc), PATH_ZJ + sx * 0.8, 0.29, 6.1, { outline: 0.016 });
    const cap = new THREE.Mesh(new THREE.SphereGeometry(0.07, 10, 8), toon(0xe9a35c));
    cap.position.set(PATH_ZJ + sx * 0.8, 0.545, 6.1); group.add(cap);
  }

  // road markings -----------------------------------------------------------------
  const paintMat = toon(0xf6efe4, { soft: true, cache: true });
  const paintDim = toon(0xe1d9d2, { soft: true });
  // edge lines
  const edgeL = plane(group, 19.4, 0.035, paintDim, 0, ROAD_Y + 0.006, 4.475, { rx: -Math.PI / 2, receive: true });
  const edgeR = plane(group, 19.4, 0.035, paintDim, 0, ROAD_Y + 0.006, 5.545, { rx: -Math.PI / 2, receive: true });
  // dashed centre line (skips the zebra crossing and the little no-stop zone near it)
  for (let x = -9.45; x <= 9.45; x += 1.25) {
    if (Math.abs(x - PATH_ZJ) < 1.55) continue;
    plane(group, 0.58, 0.036, paintMat, x, ROAD_Y + 0.006, ROAD_MID_Z + 0.03, { rx: -Math.PI / 2, receive: true });
  }
  // zebra crossing
  const zebraZ0 = ROAD_NEAR_Z + 0.06, zebraZ1 = ROAD_FAR_Z - 0.06;
  const barCount = 6, barT = 0.095, gapZ = (zebraZ1 - zebraZ0 - barCount * barT) / (barCount - 1);
  for (let i = 0; i < barCount; i++) {
    const z = zebraZ0 + i * (barT + gapZ) + barT / 2;
    plane(group, 1.55, barT, paintMat, PATH_ZJ, ROAD_Y + 0.007, z, { rx: -Math.PI / 2, receive: true });
  }
  // stop line + painted 止まれ on the coast-bound approach
  plane(group, 0.075, 0.56, paintMat, PATH_ZJ - 1.12, ROAD_Y + 0.007, ROAD_MID_Z - 0.29, { rx: -Math.PI / 2, receive: true });
  const tomareMat = basic(0xffffff, { map: roadTextTexture('止まれ', 'rgba(246,238,228,.9)', 768, 256), transparent: true, depthWrite: false, toneMapped: true });
  const tomare = plane(group, 1.42, 0.42, tomareMat, PATH_ZJ - 2.15, ROAD_Y + 0.009, ROAD_MID_Z - 0.28, { rx: -Math.PI / 2 });
  tomare.renderOrder = 1;
  const tomare2 = plane(group, 1.2, 0.36, basic(0xffffff, { map: roadTextTexture('徐行', 'rgba(246,238,228,.75)', 512, 256), transparent: true, depthWrite: false }), 5.2, ROAD_Y + 0.009, ROAD_MID_Z + 0.28, { rx: -Math.PI / 2 });
  tomare2.rotation.z = Math.PI; // readable for the other direction; still a nice road marking
  tomare2.renderOrder = 1;
  // asphalt patches & repair seams
  plane(group, 1.1, 0.5, new THREE.MeshBasicMaterial({ color: 0x4b4559, transparent: true, opacity: 0.35, depthWrite: false }), -6.4, ROAD_Y + 0.004, 5.18, { rx: -Math.PI / 2 });
  plane(group, 0.9, 0.36, new THREE.MeshBasicMaterial({ color: 0x777086, transparent: true, opacity: 0.25, depthWrite: false }), 1.4, ROAD_Y + 0.004, 4.8, { rx: -Math.PI / 2 });
  // manhole cover
  {
    const mh = cylinder(group, 0.17, 0.17, 0.014, 24, toon(0x5b5262), 3.65, ROAD_Y + 0.012, 5.02, { cast: false });
    for (const r of [0.06, 0.11]) {
      const ring = new THREE.Mesh(new THREE.TorusGeometry(r, 0.009, 5, 24), toon(0x3d3545));
      ring.rotation.x = Math.PI / 2; ring.position.set(3.65, ROAD_Y + 0.022, 5.02); group.add(ring);
    }
    for (let i = 0; i < 4; i++) {
      const bar = box(group, 0.03, 0.01, 0.25, toon(0x463d4e), 3.65, ROAD_Y + 0.021, 5.02, { ry: i * Math.PI / 4, cast: false });
    }
  }
  // drainage grate along the curb
  for (const x of [-7.2, 2.3, 7.0]) {
    const gr = box(group, 0.36, 0.015, 0.1, toon(0x4b4254), x, ROAD_Y + 0.01, 5.6, { cast: false });
    for (let k = -2; k <= 2; k++) box(group, 0.025, 0.02, 0.085, basic(0x1f1826), x + k * 0.06, ROAD_Y + 0.014, 5.6, { cast: false, receive: false });
  }

  // ---------------------------------------------------------------------------
  // Seawall bench, little moored rowboat and a bobbing buoy
  // ---------------------------------------------------------------------------
  const woodBrown = toon(0xa56845, { map: null, soft: true });
  const bench = new THREE.Group();
  bench.position.set(-4.72, PROMENADE_Y, 5.94);
  group.add(bench);
  const ironMat = toon(0x4a4152, { soft: true });
  for (const sx of [-0.62, 0.62]) {
    // side frame silhouette
    box(bench, 0.055, 0.44, 0.055, ironMat, sx, 0.22, -0.1, { outline: 0.016 });
    box(bench, 0.055, 0.88, 0.055, ironMat, sx, 0.44, 0.14, { outline: 0.016, rx: -0.13 });
    box(bench, 0.06, 0.055, 0.4, ironMat, sx, 0.43, 0.01, { outline: 0.016 });
    box(bench, 0.06, 0.055, 0.36, ironMat, sx, 0.66, 0.04, { outline: 0.016, rz: 0 });
    // armrest
    box(bench, 0.065, 0.05, 0.38, ironMat, sx, 0.58, 0.02, { outline: 0.014 });
  }
  const slatMat = toon(0xb97952, { soft: true });
  for (let i = 0; i < 4; i++) {
    box(bench, 1.44, 0.04, 0.085, slatMat, 0, 0.455, -0.135 + i * 0.095, { outline: 0.016 });
  }
  for (let i = 0; i < 3; i++) {
    box(bench, 1.44, 0.09, 0.035, slatMat, 0, 0.63 + i * 0.115, 0.16 + i * 0.018, { outline: 0.015, rx: -0.13 });
  }
  // bench legs feet
  for (const sx of [-0.62, 0.62]) for (const sz of [-0.1, 0.14]) box(bench, 0.09, 0.035, 0.09, ironMat, sx, 0.02, sz, { outline: 0.012 });

  // moored rowboat
  const boat = new THREE.Group();
  {
    const hullGeo = new THREE.SphereGeometry(1, 16, 8, 0, TAU, Math.PI / 2, Math.PI / 2);
    const hull = new THREE.Mesh(hullGeo, toon(0x74a9b3, { soft: true, side: THREE.DoubleSide }));
    hull.scale.set(0.86, 0.28, 0.38);
    hull.add(new THREE.Mesh(hullGeo, new THREE.MeshBasicMaterial({ color: PALETTE.ink, side: THREE.BackSide }))).children[0].scale.set(1.03, 1.05, 1.04);
    boat.add(hull);
    // inner wood floor
    const floor = new THREE.Mesh(new THREE.CircleGeometry(0.72, 16), toon(0xd7b58d, { soft: true }));
    floor.rotation.x = -Math.PI / 2; floor.scale.set(1, 0.42, 1); floor.position.y = 0.01; boat.add(floor);
    // rim (torus scaled)
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.82, 0.045, 6, 26), toon(0xe8d6bc, { soft: true }));
    rim.rotation.x = Math.PI / 2; rim.scale.set(1, 0.38, 1); rim.position.y = 0.02; boat.add(rim);
    outlineMesh(rim, 0.018);
    // two thwarts
    for (const x of [-0.32, 0.26]) box(boat, 0.11, 0.035, 0.54, toon(0xc99568, { soft: true }), x, 0.03, 0, { outline: 0.014 });
    // oar
    const oar = cylinder(boat, 0.02, 0.028, 1.15, 7, toon(0xd9b07e), 0.1, 0.075, 0.1, { rz: Math.PI / 2 - 0.18, outline: 0.012 });
    box(boat, 0.3, 0.025, 0.12, toon(0xd9b07e), 0.66, 0.17, 0.1, { rz: -0.18, outline: 0.012 });
    // mooring rope
    const rope = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([
      new THREE.Vector3(0.7, 0.08, 0.02), new THREE.Vector3(1.2, 0.02, 0.15), new THREE.Vector3(1.65, -0.02, 0.58),
    ]), 12, 0.012, 5), toon(0xd8c29a));
    boat.add(rope);
    boat.position.set(-7.15, WATER_Y + 0.045, 7.45);
    boat.rotation.y = 0.55;
    group.add(boat);
    // cleat on quay
    cylinder(group, 0.04, 0.04, 0.1, 8, ironMat, -5.6, 0.15, 6.13, {});
    box(group, 0.16, 0.035, 0.05, ironMat, -5.6, 0.205, 6.13, { ry: 0.3 });
  }

  // round red-white buoy bobbing out in the bay
  const buoy = new THREE.Group();
  {
    const b1 = new THREE.Mesh(new THREE.SphereGeometry(0.16, 14, 10), toon(0xe7626a, { soft: true }));
    b1.position.y = 0.05; buoy.add(b1); outlineMesh(b1, 0.02);
    const band = new THREE.Mesh(new THREE.CylinderGeometry(0.162, 0.162, 0.075, 14, 1, true), toon(0xf7efe0, { soft: true, side: THREE.DoubleSide }));
    band.position.y = 0.055; buoy.add(band);
    cylinder(buoy, 0.022, 0.028, 0.34, 7, toon(0xded4c8), 0, 0.33, 0, { outline: 0.013 });
    const top = new THREE.Mesh(new THREE.SphereGeometry(0.05, 10, 8), toon(0xffd36f, { soft: true }));
    top.position.y = 0.52; buoy.add(top);
    buoy.position.set(4.9, WATER_Y + 0.01, 8.25);
    group.add(buoy);
  }

  // small stylised foam line decals around the stairs and mooring (in addition to shader foam)
  const foamRingMat = new THREE.MeshBasicMaterial({ color: 0xfff7ea, transparent: true, opacity: 0.6, depthWrite: false });
  for (const [x, z, w, d] of [[PATH_ZJ, 6.55, 1.45, 0.045], [-7.0, 7.25, 1.5, 0.04], [-6.4, 7.85, 1.1, 0.035], [4.9, 8.25, 0.52, 0.04]]) {
    const f = plane(group, w, d, foamRingMat, x, WATER_Y + 0.024, z, { rx: -Math.PI / 2 });
    f.renderOrder = 3;
  }

  // ---------------------------------------------------------------------------
  // Update
  // ---------------------------------------------------------------------------
  let rippleTimer = 0.8;
  let lastT = 0;
  const rippleRng = mulberry32(991);
  function update(time, dt) {
    waterUniforms.uTime.value = time;
    for (const r of ripples) if (r.z >= 0) r.z += dt;
    rippleTimer -= dt;
    if (rippleTimer <= 0) {
      const x = rr(-8.5, 8.5, rippleRng);
      const z = rr(7.0, 9.5, rippleRng);
      addRipple(x, z);
      rippleTimer = rr(1.8, 3.8, rippleRng);
    }
    // fish
    for (const f of fishes) {
      const a = time * f.sp + f.ph;
      const x = f.baseX + Math.sin(a) * f.range;
      f.mesh.position.x = x;
      f.mesh.position.y = f.y + Math.sin(time * 1.3 + f.ph) * 0.035;
      f.mesh.rotation.y = Math.cos(a) > 0 ? 0 : Math.PI;
      f.mesh.rotation.z = Math.sin(time * 2.1 + f.ph) * 0.06;
      if (f.mesh.userData.tail) f.mesh.userData.tail.rotation.y = Math.sin(time * 9 * f.sp * 4 + f.ph) * 0.55;
    }
    // boat & buoy rocking
    boat.position.y = WATER_Y + 0.045 + Math.sin(time * 0.9) * 0.018;
    boat.rotation.z = Math.sin(time * 0.75 + 0.4) * 0.035;
    boat.rotation.x = Math.sin(time * 0.55 + 1.2) * 0.045;
    buoy.position.y = WATER_Y + 0.012 + Math.sin(time * 1.15 + 0.6) * 0.03;
    buoy.rotation.z = Math.sin(time * 0.95) * 0.08;
    buoy.rotation.x = Math.sin(time * 0.75 + 1.0) * 0.07;
  }

  return { group, update, addRipple, waterUniforms };
}
