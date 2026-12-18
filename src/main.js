import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { SUN_DIR, PALETTE, rfToWorld } from './config.js';
import { buildSeaside } from './seaside.js';
import { buildRailway } from './railway.js';
import { buildCrossing } from './crossing.js';
import { buildTown } from './town.js';
import { buildSakura } from './sakura.js';
import { buildGreenery } from './greenery.js';
import { buildVan } from './van.js';
import { buildTrain } from './train.js';
import { smoothstep, clamp, lerp, canvasTex, mulberry32, rr, TAU } from './utils.js';
import { createAudio, renderMusicStats } from './music.js';

// ------------------------------------------------------------------------------
// Renderer / scene / camera
// ------------------------------------------------------------------------------
const params = new URLSearchParams(location.search);
const lowQuality = params.get('quality') === 'low' || /Mobi|Android/i.test(navigator.userAgent);
const canvas = document.getElementById('stage');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, lowQuality ? 1.25 : 2));
renderer.setSize(window.innerWidth, window.innerHeight, false);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.NeutralToneMapping;
renderer.toneMappingExposure = 1.04;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = lowQuality ? THREE.PCFShadowMap : THREE.PCFSoftShadowMap;
renderer.localClippingEnabled = true;
renderer.setClearColor(0x7f6aa8, 1);

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(36, window.innerWidth / window.innerHeight, 0.1, 240);
const HOME = { pos: new THREE.Vector3(-19.6, 9.45, 23.7), target: new THREE.Vector3(0.0, -0.45, 0.2) };
function homePos() {
  const aspect = window.innerWidth / Math.max(1, window.innerHeight);
  // the hero framing is tuned for ~16:10; on narrower / portrait viewports pull the camera back
  // proportionally to the aspect so the whole square base still fits horizontally.
  const k = aspect < 1.6 ? Math.min(3.7, 1.6 / Math.max(aspect, 0.4)) : 1;
  return HOME.pos.clone().sub(HOME.target).multiplyScalar(k).add(HOME.target);
}
camera.position.copy(homePos());

const controls = new OrbitControls(camera, canvas);
controls.target.copy(HOME.target);
controls.enableDamping = true;
controls.dampingFactor = 0.075;
controls.rotateSpeed = 0.72;
controls.zoomSpeed = 0.85;
controls.panSpeed = 0.65;
controls.minDistance = 5.5;
controls.maxDistance = 140;
controls.minPolarAngle = 0.12;
controls.maxPolarAngle = Math.PI * 0.495;
controls.screenSpacePanning = true;
controls.update();

// ------------------------------------------------------------------------------
// Environment map (procedural sunset equirect) for metals & glass reflections
// ------------------------------------------------------------------------------
function makeEnvTexture() {
  return canvasTex(512, 256, (ctx, W, H) => {
    const g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0.0, '#4f529c');
    g.addColorStop(0.28, '#8b77c9');
    g.addColorStop(0.44, '#e59ab6');
    g.addColorStop(0.52, '#ffc183');
    g.addColorStop(0.56, '#ffdc9b');
    g.addColorStop(0.62, '#c98295');
    g.addColorStop(0.78, '#6e5588');
    g.addColorStop(1.0, '#3b2e55');
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    // warm sun glow
    const sx = W * 0.28, sy = H * 0.53;
    const sg = ctx.createRadialGradient(sx, sy, 2, sx, sy, 85);
    sg.addColorStop(0, 'rgba(255,248,215,1)');
    sg.addColorStop(0.18, 'rgba(255,224,160,0.92)');
    sg.addColorStop(0.5, 'rgba(255,180,120,0.35)');
    sg.addColorStop(1, 'rgba(255,170,120,0)');
    ctx.fillStyle = sg; ctx.fillRect(0, 0, W, H);
    // soft clouds
    const rng = mulberry32(77);
    for (let i = 0; i < 22; i++) {
      const x = rng() * W, y = H * (0.3 + rng() * 0.22), w = rr(30, 100, rng), h = rr(4, 13, rng);
      ctx.fillStyle = rng() > 0.5 ? 'rgba(255,220,210,0.3)' : 'rgba(110,86,150,0.22)';
      ctx.beginPath(); ctx.ellipse(x, y, w, h, 0, 0, TAU); ctx.fill();
    }
  });
}
const envTex = makeEnvTexture();
envTex.mapping = THREE.EquirectangularReflectionMapping;
envTex.colorSpace = THREE.SRGBColorSpace;
scene.environment = envTex;
scene.environmentIntensity = 0.55;

// ------------------------------------------------------------------------------
// Sky dome
// ------------------------------------------------------------------------------
const skyUniforms = {
  uTime: { value: 0 },
  uSunDir: { value: new THREE.Vector3(0.84, 0.065, 0.53).normalize() },
  uTop: { value: new THREE.Color(0x3d4286) },
  uUpper: { value: new THREE.Color(0x6f67b8) },
  uMid: { value: new THREE.Color(0xc98cc8) },
  uHorizon: { value: new THREE.Color(0xffb489) },
  uGlow: { value: new THREE.Color(0xffd28e) },
  uBelow: { value: new THREE.Color(0x5d4d86) },
  uCloudLight: { value: new THREE.Color(0xffe2c8) },
  uCloudPink: { value: new THREE.Color(0xf29fc3) },
  uCloudShade: { value: new THREE.Color(0x7d70b9) },
};
const skyMat = new THREE.ShaderMaterial({
  uniforms: skyUniforms,
  side: THREE.BackSide,
  depthWrite: false,
  depthTest: true,
  fog: false,
  vertexShader: /* glsl */`
    varying vec3 vDir;
    void main() {
      vec4 wp = modelMatrix * vec4(position, 1.0);
      vDir = wp.xyz - cameraPosition;
      gl_Position = projectionMatrix * viewMatrix * wp;
      gl_Position.z = gl_Position.w; // keep at far plane
    }
  `,
  fragmentShader: /* glsl */`
    uniform float uTime;
    uniform vec3 uSunDir, uTop, uUpper, uMid, uHorizon, uGlow, uBelow, uCloudLight, uCloudPink, uCloudShade;
    varying vec3 vDir;

    float hash21(vec2 p) {
      p = fract(p * vec2(123.34, 456.21));
      p += dot(p, p + 45.32);
      return fract(p.x * p.y);
    }
    float vnoise(vec2 p) {
      vec2 i = floor(p), f = fract(p);
      f = f * f * (3.0 - 2.0 * f);
      return mix(mix(hash21(i), hash21(i + vec2(1, 0)), f.x), mix(hash21(i + vec2(0, 1)), hash21(i + vec2(1, 1)), f.x), f.y);
    }
    float fbm(vec2 p) {
      float v = 0.0, a = 0.5;
      for (int i = 0; i < 4; i++) { v += a * vnoise(p); p = p * 2.03 + vec2(17.1, 9.3); a *= 0.5; }
      return v;
    }

    void main() {
      vec3 d = normalize(vDir);
      float h = d.y;
      // Painterly backdrop gradient. The transition is lowered a little so that, from the
      // elevated diorama angle, the visible backdrop still reads as a full dusk sky.
      vec3 col = uBelow;
      col = mix(col, uHorizon, smoothstep(-0.58, -0.22, h));
      col = mix(col, uMid, smoothstep(-0.26, -0.1, h));
      col = mix(col, uUpper, smoothstep(-0.07, 0.07, h));
      col = mix(col, uTop, smoothstep(0.07, 0.34, h));

      // warm bloom on the seaward side of the horizon
      vec3 sunDir = normalize(uSunDir);
      float sd = max(dot(d, sunDir), 0.0);
      float sunHoriz = max(dot(normalize(vec3(d.x, 0.0001, d.z)), normalize(vec3(sunDir.x, 0.0001, sunDir.z))), 0.0);
      float bloomBand = exp(-pow((h + 0.20) * 4.6, 2.0));
      col += uGlow * pow(sunHoriz, 2.6) * bloomBand * 0.46;
      col += uGlow * pow(sunHoriz, 9.0) * bloomBand * 0.38;
      col += uGlow * (pow(sd, 120.0) * 0.35 + pow(sd, 900.0) * 0.7);
      float disc = smoothstep(0.9994, 0.9997, sd);
      col = mix(col, vec3(1.0, 0.95, 0.82), disc);

      // stylised anime cloud banks painted across the backdrop (azimuth / elevation noise)
      float az = atan(d.z, d.x);
      float t = uTime * 0.0035;
      vec2 cp = vec2(az * 1.65 + 0.35, h * 5.6 + 1.25);
      float n = fbm(cp + vec2(t, 0.0));
      float n2 = fbm(cp * 2.35 + vec2(-t * 1.3, 4.7));
      float n3 = fbm(cp * 4.6 + vec2(t * 0.8, 8.1));
      float lowerBand = smoothstep(-0.36, -0.24, h) * (1.0 - smoothstep(0.1, 0.26, h));
      float upperBand = smoothstep(-0.04, 0.06, h) * (1.0 - smoothstep(0.3, 0.52, h));
      // low, wide sunset cloud bank
      float cl1 = smoothstep(0.5, 0.58, n + n2 * 0.22) * lowerBand;
      float cl1core = smoothstep(0.6, 0.68, n + n2 * 0.16) * lowerBand;
      // against the gold horizon clouds are lit from below
      float warm = pow(sunHoriz, 1.4);
      vec3 c1 = mix(uCloudShade, uCloudPink, smoothstep(0.28, 0.72, n + 0.18 * sunHoriz));
      c1 = mix(c1, uCloudLight, clamp(cl1core * 0.75 + warm * 0.7, 0.0, 1.0));
      c1 += uGlow * warm * 0.16;
      col = mix(col, c1, cl1 * 0.82);
      // soft rim highlight along the cloud undersides
      float rim = smoothstep(0.5, 0.53, n + n2 * 0.22) * (1.0 - smoothstep(0.53, 0.58, n + n2 * 0.22)) * lowerBand;
      col = mix(col, mix(uCloudLight, uGlow, 0.55 + warm * 0.3), rim * 0.38);
      // higher lavender wisps
      float cl2 = smoothstep(0.56, 0.66, n2 * 0.7 + n3 * 0.4) * upperBand;
      vec3 c2 = mix(uUpper, uCloudPink, smoothstep(0.25, 0.75, n2 + 0.1 * sunHoriz));
      c2 = mix(c2, uCloudLight, clamp(upperBand * 0.45 * (n2 - 0.35) + warm * 0.35, 0.0, 1.0));
      col = mix(col, c2, cl2 * 0.56);
      // tiny stars toward the zenith
      float st = hash21(floor(d.xz * 230.0 + d.y * 41.0));
      col += vec3(1.0, 0.93, 0.9) * step(0.9972, st) * smoothstep(0.22, 0.6, h) * 0.5;

      gl_FragColor = vec4(col, 1.0);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }
  `,
});
const sky = new THREE.Mesh(new THREE.SphereGeometry(120, 48, 24), skyMat);
sky.frustumCulled = false;
sky.renderOrder = -10;
scene.add(sky);

// ------------------------------------------------------------------------------
// Lights
// ------------------------------------------------------------------------------
const hemi = new THREE.HemisphereLight(0xcbb8ff, 0xffae76, 1.05);
scene.add(hemi);

const sun = new THREE.DirectionalLight(0xffbc75, 3.0);
sun.position.copy(SUN_DIR).multiplyScalar(34).add(new THREE.Vector3(0, 0, 0.2));
sun.target.position.set(0, 0.4, 0.2);
scene.add(sun, sun.target);
sun.castShadow = true;
const shadowSize = lowQuality ? 1024 : 2048;
sun.shadow.mapSize.set(shadowSize, shadowSize);
sun.shadow.camera.left = -14.5; sun.shadow.camera.right = 14.5;
sun.shadow.camera.top = 14.5; sun.shadow.camera.bottom = -14.5;
sun.shadow.camera.near = 4; sun.shadow.camera.far = 62;
sun.shadow.bias = -0.00035;
sun.shadow.normalBias = 0.035;
sun.shadow.radius = 2.2;

// cool violet fill from the camera side keeps the pink-purple shadows readable
const fill = new THREE.DirectionalLight(0x9a86ff, 0.55);
fill.position.set(-14, 10, 12);
fill.target.position.set(0, 1, 0);
scene.add(fill, fill.target);

// a touch of warm bounce from the golden sea horizon
const bounce = new THREE.DirectionalLight(0xff9c72, 0.3);
bounce.position.set(6, 1.5, 16);
bounce.target.position.set(0, 2, 0);
scene.add(bounce, bounce.target);

// ------------------------------------------------------------------------------
// World modules
// ------------------------------------------------------------------------------
const timeUniform = { value: 0 };
const seaside = buildSeaside(scene, timeUniform);
const railway = buildRailway(scene);
const crossing = buildCrossing(scene, railway.rf);
const town = buildTown(scene, railway.rf);
const sakura = buildSakura(scene);
const greenery = buildGreenery(scene, { baseA: sakura.baseA, baseB: sakura.baseB });
const van = buildVan(scene);
const train = buildTrain(scene, railway.rf);

// ------------------------------------------------------------------------------
// Sound: original procedural soundtrack + level-crossing sound effects.
// Both channels default to ON. Browsers (and WeChat's in-app browser) require a
// user gesture before audio may start, so the first touch / click / drag / wheel /
// key press anywhere — or a tap on the gently pulsing switch — unlocks the shared
// AudioContext. No audio files, no network requests.
// ------------------------------------------------------------------------------
const musicBtn = document.getElementById('music-toggle');
const sfxBtn = document.getElementById('sfx-toggle');
function syncAudioUI(st) {
  const m = st.music, s = st.sfx;
  musicBtn.dataset.on = String(m.enabled);
  musicBtn.dataset.playing = String(m.playing);
  musicBtn.dataset.pending = String(m.enabled && !m.playing);
  musicBtn.setAttribute('aria-pressed', String(m.enabled));
  const mState = musicBtn.querySelector('.mt-state'); if (mState) mState.textContent = m.enabled ? 'ON' : 'OFF';
  if (!m.enabled) { musicBtn.title = '背景音乐：关（点击开启）'; musicBtn.setAttribute('aria-label', '打开背景音乐'); }
  else if (m.playing) { musicBtn.title = '背景音乐：开（点击关闭）'; musicBtn.setAttribute('aria-label', '关闭背景音乐'); }
  else { musicBtn.title = '背景音乐已开启 · 轻触或拖动画面开始播放（点按此开关也可开始）'; musicBtn.setAttribute('aria-label', '背景音乐已开启，等待首次交互播放；点按开始'); }

  sfxBtn.dataset.on = String(s.enabled);
  sfxBtn.dataset.playing = String(s.active);
  sfxBtn.dataset.pending = String(s.enabled && !s.active);
  sfxBtn.setAttribute('aria-pressed', String(s.enabled));
  const sState = sfxBtn.querySelector('.mt-state'); if (sState) sState.textContent = s.enabled ? 'ON' : 'OFF';
  if (!s.enabled) { sfxBtn.title = '环境音效：关（点击开启）'; sfxBtn.setAttribute('aria-label', '打开环境音效'); }
  else if (s.active) { sfxBtn.title = '环境音效：开（点击关闭）'; sfxBtn.setAttribute('aria-label', '关闭环境音效'); }
  else { sfxBtn.title = '环境音效已开启 · 轻触或拖动画面开始播放（点按此开关也可开始）'; sfxBtn.setAttribute('aria-label', '环境音效已开启，等待首次交互播放；点按开始'); }
}
const audio = createAudio({ onChange: syncAudioUI });
syncAudioUI(audio.state());
let unlockInFlight = null;
function requestUnlock() {
  if (!unlockInFlight) unlockInFlight = audio.unlock().finally(() => { unlockInFlight = null; });
  return unlockInFlight;
}
musicBtn.addEventListener('click', (e) => {
  e.preventDefault(); e.stopPropagation();
  const m = audio.state().music;
  if (m.enabled && !m.playing) requestUnlock(); else audio.toggleMusic();
});
sfxBtn.addEventListener('click', (e) => {
  e.preventDefault(); e.stopPropagation();
  const s = audio.state().sfx;
  if (s.enabled && !s.active) requestUnlock(); else audio.toggleSfx();
});
function gestureUnlock(e) {
  if (e && e.target && e.target.closest && e.target.closest('#sound-controls')) return;
  requestUnlock();
}
for (const evName of ['pointerdown', 'pointerup', 'touchend', 'click', 'wheel']) {
  window.addEventListener(evName, gestureUnlock, { capture: true, passive: true });
}
window.addEventListener('keydown', (e) => {
  if (e.target && e.target.closest && e.target.closest('#sound-controls')) return;
  requestUnlock();
}, { capture: true });
// WeChat's webview sometimes lets audio start only after its JS bridge is ready.
function wechatAudioKick() {
  const st = audio.state();
  if ((st.music.enabled && !st.music.playing) || (st.sfx.enabled && !st.sfx.active)) requestUnlock();
}
document.addEventListener('WeixinJSBridgeReady', wechatAudioKick, false);
try {
  if (window.WeixinJSBridge && typeof window.WeixinJSBridge.invoke === 'function') {
    window.WeixinJSBridge.invoke('getNetworkType', {}, wechatAudioKick);
  }
} catch (e) { /* not inside WeChat */ }

// ------------------------------------------------------------------------------
// Timeline: idle → warning → gate down → cream train passes → gate up → idle
// ------------------------------------------------------------------------------
const CYCLE = 27.0;
function timeline(simTime) {
  const T = ((simTime % CYCLE) + CYCLE) % CYCLE;
  let warn = 0;
  if (T >= 2.2 && T <= 13.5) {
    warn = smoothstep(2.2, 2.45, T) * (1 - smoothstep(13.15, 13.5, T));
  }
  let gate = 0;
  if (T >= 4.2 && T < 6.9) gate = smoothstep(0, 1, (T - 4.2) / 2.7);
  else if (T >= 6.9 && T < 13.5) gate = 1;
  else if (T >= 13.5 && T < 16.1) gate = 1 - smoothstep(0, 1, (T - 13.5) / 2.6);
  else gate = 0;
  const trainStart = 5.6, speed = 3.35, startX = -14.9;
  let trainActive = false, trainT = -15;
  if (T >= trainStart && T < 15.2) {
    const tt = startX + (T - trainStart) * speed;
    if (tt < 14.95) { trainActive = true; trainT = tt; }
  }
  const lampFlip = Math.floor(simTime / 0.48) % 2;
  const dusk = smoothstep(0.5, 5.8, simTime) * (0.97 + 0.03 * smoothstep(6, 9, simTime));
  return { T, warn, gate, trainActive, trainT, lampFlip, dusk };
}

// ------------------------------------------------------------------------------
// Animation loop
// ------------------------------------------------------------------------------
let simTime = 0;
let lastNow = performance.now();
let debugJump = null;
let frames = 0, fpsAccum = 0, fpsTimer = 0, measuredFps = 0;
const state = { ready: false, firstFrameAt: 0 };
let resetAnim = null;
const _camRight = new THREE.Vector3(), _toTrain = new THREE.Vector3();

function step(now) {
  const rawDt = Math.min(0.05, Math.max(0.001, (now - lastNow) / 1000));
  lastNow = now;
  if (debugJump !== null) { simTime = debugJump; debugJump = null; }
  simTime += rawDt;
  const dt = rawDt;
  const t = simTime;
  const tl = timeline(t);
  timeUniform.value = t;
  skyUniforms.uTime.value = t;

  // sky follows the camera so the diorama always floats under the same dusk dome
  sky.position.copy(camera.position);

  // timeline → train positions
  const trainT = tl.trainT;
  const env = {
    dusk: tl.dusk,
    trainActive: tl.trainActive,
  };

  // modules
  crossing.update(t, dt, {
    gate: tl.gate, warning: tl.warn, lampFlip: tl.lampFlip, trainSide: -1, moving: tl.trainActive,
  });
  town.update(t, dt, { dusk: tl.dusk });
  seaside.update(t, dt);
  greenery.update(t, dt, {});
  van.update(t, dt, { dusk: tl.dusk });
  train.update(t, dt, {
    trainActive: tl.trainActive, trainT, trainLight: 1.0,
  });
  sakura.update(t, dt, {
    train: tl.trainActive ? { active: true, frontT: trainT + 4.9, rearT: trainT - 4.9, midT: trainT, dir: 1 } : { active: false },
    camera,
  });

  // smooth reset animation (R key / double click)
  if (resetAnim) {
    resetAnim.t = Math.min(1, resetAnim.t + rawDt / 0.65);
    const e = resetAnim.t * resetAnim.t * (3 - 2 * resetAnim.t);
    camera.position.lerpVectors(resetAnim.p0, resetAnim.p1, e);
    controls.target.lerpVectors(resetAnim.t0, HOME.target, e);
    if (resetAnim.t >= 1) resetAnim = null;
  }

  // clamp pan target inside the diorama
  controls.target.x = clamp(controls.target.x, -5.5, 5.5);
  controls.target.y = clamp(controls.target.y, -0.8, 5.2);
  controls.target.z = clamp(controls.target.z, -5.5, 5.5);
  controls.update();

  // sound effects follow the same timeline; pan the train by where it sits on screen
  const gateMoving = (tl.T >= 4.2 && tl.T < 6.9) || (tl.T >= 13.5 && tl.T < 16.1);
  const gateDir = (tl.T >= 4.2 && tl.T < 6.9) ? -1 : ((tl.T >= 13.5 && tl.T < 16.1) ? 1 : 0);
  let trainPan = 0;
  if (tl.trainActive) {
    camera.updateMatrixWorld();
    const tw = rfToWorld(trainT, 0.8, 0);
    _camRight.setFromMatrixColumn(camera.matrixWorld, 0);
    _toTrain.subVectors(tw, camera.position); _toTrain.y = 0; _toTrain.normalize();
    trainPan = clamp(_toTrain.dot(_camRight) * 1.25, -0.75, 0.75);
  }
  audio.updateSfx(t, dt, {
    warn: tl.warn, gate: tl.gate, gateMoving, gateDir,
    trainActive: tl.trainActive, trainT, frontT: trainT + 4.9, trainPan,
  });

  // subtle exposure deepening as the lamps come up
  renderer.toneMappingExposure = lerp(1.06, 1.0, smoothstep(0.2, 1.0, tl.dusk));

  renderer.render(scene, camera);

  frames++;
  fpsAccum += rawDt; fpsTimer += rawDt;
  if (fpsTimer > 1.0) { measuredFps = frames / fpsAccum; frames = 0; fpsAccum = 0; fpsTimer = 0; }
  if (!state.ready) { state.ready = true; state.firstFrameAt = now; }
  requestAnimationFrame(step);
}
requestAnimationFrame(step);

// ------------------------------------------------------------------------------
// Resize / pointer styling / optional reset
// ------------------------------------------------------------------------------
function onResize() {
  const w = window.innerWidth, h = window.innerHeight;
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, lowQuality ? 1.25 : 2));
  renderer.setSize(w, h, false);
}
window.addEventListener('resize', onResize);
canvas.addEventListener('pointerdown', () => { canvas.style.cursor = 'grabbing'; });
window.addEventListener('pointerup', () => { canvas.style.cursor = 'grab'; });
window.addEventListener('keydown', (e) => {
  if (e.key === 'r' || e.key === 'R') resetView();
});
canvas.addEventListener('dblclick', resetView);

function resetView() {
  resetAnim = { t: 0, p0: camera.position.clone(), t0: controls.target.clone(), p1: homePos() };
}

// ------------------------------------------------------------------------------
// Debug / QA API (no UI, accessible from the console)
// ------------------------------------------------------------------------------
window.__diorama = {
  get ready() { return state.ready; },
  get fps() { return measuredFps; },
  get simTime() { return simTime; },
  getCars() { return { frontT: timeline(simTime).trainT + 4.9, rearT: timeline(simTime).trainT - 4.9, active: timeline(simTime).trainActive, cycleT: timeline(simTime).T, gate: timeline(simTime).gate, warn: timeline(simTime).warn, dusk: timeline(simTime).dusk }; },
  jumpTo(sec) { debugJump = sec; },
  setView(pos, target) { camera.position.set(pos[0], pos[1], pos[2]); if (target) controls.target.set(target[0], target[1], target[2]); controls.update(); },
  setOrbit(thetaDeg, phiDeg, dist, target) {
    const th = thetaDeg * Math.PI / 180, ph = phiDeg * Math.PI / 180;
    const ty = target ? target[0] : controls.target.x, tz = target ? target[1] : controls.target.y, tw = target ? target[2] : controls.target.z;
    const tar = new THREE.Vector3(ty, tz, tw);
    camera.position.set(tar.x + dist * Math.sin(ph) * Math.cos(th), tar.y + dist * Math.cos(ph), tar.z + dist * Math.sin(ph) * Math.sin(th));
    controls.target.copy(tar); controls.update();
  },
  reset() { camera.position.copy(homePos()); controls.target.copy(HOME.target); controls.update(); },
  audioState() { return audio.state(); },
  musicState() { const s = audio.state(); return { ...s.music, started: s.started, ctxState: s.ctxState }; },
  sfxState() { const s = audio.state(); return { ...s.sfx, started: s.started, ctxState: s.ctxState }; },
  musicToggle() { return audio.toggleMusic(); },
  sfxToggle() { return audio.toggleSfx(); },
  sfxCounts() { return audio.sfxCounts(); },
  musicTest(sec = 22) { return renderMusicStats(sec); },
  renderer, scene, camera, controls,
};
