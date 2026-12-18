import { chromium } from 'playwright-core';
import fs from 'node:fs';
import path from 'node:path';

const URL = process.env.URL || 'http://127.0.0.1:8787/web/index.html';
const OUT = path.resolve('shots');
fs.mkdirSync(OUT, { recursive: true });
const exe = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';

const browser = await chromium.launch({
  executablePath: exe, headless: true,
  args: ['--ignore-gpu-blocklist', '--enable-webgl', '--use-angle=metal', '--enable-unsafe-swiftshader', '--hide-scrollbars'],
});
const page = await browser.newPage({ viewport: { width: 1920, height: 1200 }, deviceScaleFactor: 1 });
const errors = [];
const warnings = [];
const failedReq = [];
page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
page.on('console', (msg) => { if (msg.type() === 'error') errors.push('console: ' + msg.text()); if (msg.type() === 'warning') warnings.push(msg.text()); });
page.on('requestfailed', (req) => failedReq.push(req.url() + ' ' + (req.failure()?.errorText || '')));
const requests = [];
page.on('request', (req) => requests.push(req.url()));

await page.goto(URL, { waitUntil: 'load' });
await page.waitForFunction(() => window.__diorama && window.__diorama.ready, null, { timeout: 30000 });
await page.waitForTimeout(800);

const domInfo = await page.evaluate(() => ({
  bodyChildren: [...document.body.children].map((e) => e.tagName + (e.id ? '#' + e.id : '')),
  text: (document.body.innerText || '').trim(),
  title: document.title,
}));
const home = await page.evaluate(() => ({
  pos: window.__diorama.camera.position.toArray(),
  tgt: window.__diorama.controls.target.toArray(),
  fps: window.__diorama.fps,
  info: window.__diorama.renderer.info.render,
}));
const musicBefore = await page.evaluate(() => window.__diorama.audioState());
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

// --- real pointer interaction test ---
await page.mouse.move(900, 600);
await page.mouse.down({ button: 'left' });
await page.mouse.move(1120, 640, { steps: 12 });
await page.mouse.up({ button: 'left' });
await page.waitForTimeout(450);
const afterRotate = await page.evaluate(() => window.__diorama.camera.position.toArray());
const rotateDelta = dist(afterRotate, home.pos);
const musicAfterGesture = await page.evaluate(() => window.__diorama.audioState());
const musicStats = await page.evaluate(() => window.__diorama.musicTest(12));

const distBeforeZoom = await page.evaluate(() => window.__diorama.camera.position.distanceTo(window.__diorama.controls.target));
await page.mouse.move(900, 600);
await page.mouse.wheel(0, -700);
await page.waitForTimeout(500);
const distAfterZoom = await page.evaluate(() => window.__diorama.camera.position.distanceTo(window.__diorama.controls.target));

const tgtBeforePan = await page.evaluate(() => window.__diorama.controls.target.toArray());
await page.mouse.move(900, 600);
await page.mouse.down({ button: 'right' });
await page.mouse.move(1030, 660, { steps: 10 });
await page.mouse.up({ button: 'right' });
await page.waitForTimeout(450);
const tgtAfterPan = await page.evaluate(() => window.__diorama.controls.target.toArray());
const panDelta = dist(tgtBeforePan, tgtAfterPan);

// double-click reset
await page.mouse.dblclick(900, 600);
await page.waitForTimeout(1100);
const afterReset = await page.evaluate(() => ({ pos: window.__diorama.camera.position.toArray(), tgt: window.__diorama.controls.target.toArray() }));
const resetDelta = dist(afterReset.pos, home.pos);

// R key reset after drag
await page.mouse.move(900, 600); await page.mouse.down(); await page.mouse.move(760, 560, { steps: 8 }); await page.mouse.up();
await page.waitForTimeout(250);
await page.keyboard.press('r');
await page.waitForTimeout(1100);
const afterR = await page.evaluate(() => window.__diorama.camera.position.toArray());
const resetRDelta = dist(afterR, home.pos);

// --- audio switches: both default ON; music OFF suspends only music; SFX OFF only SFX ---
const btn = page.locator('#music-toggle');
const sfxBtn = page.locator('#sfx-toggle');
const readMusicUI = () => page.evaluate(() => ({
  state: window.__diorama.musicState(),
  label: document.querySelector('#music-toggle .mt-state').textContent,
  pressed: document.querySelector('#music-toggle').getAttribute('aria-pressed'),
  dataOn: document.querySelector('#music-toggle').dataset.on,
  dataPlaying: document.querySelector('#music-toggle').dataset.playing,
}));
const readSfxUI = () => page.evaluate(() => ({
  state: window.__diorama.sfxState(),
  label: document.querySelector('#sfx-toggle .mt-state').textContent,
  pressed: document.querySelector('#sfx-toggle').getAttribute('aria-pressed'),
  dataOn: document.querySelector('#sfx-toggle').dataset.on,
  dataPlaying: document.querySelector('#sfx-toggle').dataset.playing,
}));
const musicOnDefault = await readMusicUI();
const sfxOnDefault = await readSfxUI();
await btn.click();
await page.waitForTimeout(800);
const musicOff = await readMusicUI();
await page.evaluate(() => { window.__diorama.reset(); window.__diorama.jumpTo(17.5); });
await page.waitForTimeout(900);
await page.screenshot({ path: path.join(OUT, '13_music_switch_off.png'), type: 'png' });
await btn.click();
await page.waitForTimeout(900);
const musicOnAgain = await readMusicUI();
await sfxBtn.click();
await page.waitForTimeout(650);
const sfxOff = await readSfxUI();
await page.evaluate(() => { window.__diorama.reset(); window.__diorama.jumpTo(17.5); });
await page.waitForTimeout(900);
await page.screenshot({ path: path.join(OUT, '14_sfx_switch_off.png'), type: 'png' });
await sfxBtn.click();
await page.waitForTimeout(900);
const sfxOnAgain = await readSfxUI();

// --- timeline checks ---
const timeline = {};
await page.evaluate(() => window.__diorama.jumpTo(3.0)); await page.waitForTimeout(260);
timeline.preWarn = await page.evaluate(() => window.__diorama.getCars());
await page.evaluate(() => window.__diorama.jumpTo(5.2)); await page.waitForTimeout(260);
timeline.lowering = await page.evaluate(() => window.__diorama.getCars());
await page.evaluate(() => window.__diorama.jumpTo(9.0)); await page.waitForTimeout(420);
timeline.crossing = await page.evaluate(() => window.__diorama.getCars());
await page.evaluate(() => window.__diorama.jumpTo(14.2)); await page.waitForTimeout(260);
timeline.rising = await page.evaluate(() => window.__diorama.getCars());
await page.evaluate(() => window.__diorama.jumpTo(17.5)); await page.waitForTimeout(420);
timeline.idle = await page.evaluate(() => window.__diorama.getCars());
// --- SFX timeline triggers: alarm strikes, horn as train approaches, wheel clacks, gate clunks ---
await page.evaluate(() => window.__diorama.jumpTo(2.45)); await page.waitForTimeout(750);
await page.evaluate(() => window.__diorama.jumpTo(4.35)); await page.waitForTimeout(450);
await page.evaluate(() => window.__diorama.jumpTo(6.98)); await page.waitForTimeout(450);
await page.evaluate(() => window.__diorama.jumpTo(7.0)); await page.waitForTimeout(950);
await page.evaluate(() => window.__diorama.jumpTo(8.6)); await page.waitForTimeout(950);
await page.evaluate(() => window.__diorama.jumpTo(13.6)); await page.waitForTimeout(500);
await page.evaluate(() => window.__diorama.jumpTo(16.25)); await page.waitForTimeout(500);
const sfxCounts = await page.evaluate(() => window.__diorama.sfxCounts());
const audioAfterTimeline = await page.evaluate(() => window.__diorama.audioState());
const fpsLater = await page.evaluate(() => window.__diorama.fps);

// --- screenshots at several camera angles / phases ---
async function shot(name, jump, orbit, wait = 700) {
  if (jump !== null) await page.evaluate((v) => window.__diorama.jumpTo(v), jump);
  if (orbit) await page.evaluate((o) => window.__diorama.setOrbit(o.theta, o.phi, o.dist, o.target), orbit);
  await page.waitForTimeout(wait);
  await page.screenshot({ path: path.join(OUT, name), type: 'png' });
}
await page.evaluate(() => { window.__diorama.reset(); });
await shot('01_hero_idle_dusk.png', 17.6, null, 1200);
await shot('02_hero_train_crossing.png', 9.15, { theta: 129.6, phi: 72.2, dist: 32.3, target: [0.0, -0.45, 0.2] }, 700);
await shot('03_crossing_closeup.png', 17.6, { theta: 126, phi: 64, dist: 13.5, target: [0.3, 1.25, 0.3] }, 700);
await shot('04_train_interior_closeup.png', 9.1, { theta: 124, phi: 71, dist: 6.6, target: [0.0, 1.45, 0.2] }, 520);
await shot('05_van_closeup.png', 17.6, { theta: 142, phi: 75, dist: 4.4, target: [6.45, 0.98, 5.05] }, 700);
await shot('06_sea_cutaway.png', 17.6, { theta: 108, phi: 73, dist: 12.5, target: [0.8, -0.1, 7.6] }, 700);
await shot('07_back_garden.png', 17.6, { theta: 305, phi: 64, dist: 33, target: [0.0, 0.2, 0.2] }, 700);
await shot('08_sunset_side.png', 17.6, { theta: 58, phi: 68, dist: 33, target: [0.0, 0.3, 0.2] }, 700);
await shot('09_topdown.png', 17.6, { theta: 128, phi: 42, dist: 34, target: [0.0, 0.0, 0.2] }, 700);
await shot('10_chimes_trunk.png', 17.6, { theta: 118, phi: 80, dist: 4.6, target: [-1.05, 2.35, -2.46] }, 700);
await shot('11_train_nose.png', 8.05, { theta: 118, phi: 75, dist: 5.2, target: [-1.6, 1.3, -0.45] }, 420);
await page.evaluate(() => { window.__diorama.reset(); });
await shot('12_hero_golden_hour.png', 0.0, null, 0.05);

const result = {
  domInfo, home: { fps: home.fps, info: home.info },
  interactions: { rotateDelta: +rotateDelta.toFixed(3), distBeforeZoom: +distBeforeZoom.toFixed(2), distAfterZoom: +distAfterZoom.toFixed(2), panDelta: +panDelta.toFixed(3), resetDelta: +resetDelta.toFixed(3), resetRDelta: +resetRDelta.toFixed(3) },
  music: { beforeGesture: musicBefore, afterGesture: musicAfterGesture, stats: musicStats, default: musicOnDefault, off: musicOff, onAgain: musicOnAgain },
  sfx: { default: sfxOnDefault, off: sfxOff, onAgain: sfxOnAgain, countsAfterTimeline: sfxCounts, stateAfterTimeline: audioAfterTimeline },
  timeline,
  fpsLater: +fpsLater.toFixed(1),
  requests,
  failedReq,
  errors,
  warnings,
};
fs.writeFileSync(path.join(OUT, 'verify-report.json'), JSON.stringify(result, null, 2));
console.log(JSON.stringify(result, null, 2));
await browser.close();
