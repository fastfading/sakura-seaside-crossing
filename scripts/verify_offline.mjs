import { chromium } from 'playwright-core';
import { pathToFileURL } from 'node:url';
import path from 'node:path';
import fs from 'node:fs';

const file = pathToFileURL(path.resolve(process.env.TARGET || 'web/index.html')).href;
const exe = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const report = { file, desktop: {}, mobile: {} };

async function openPage(browser, opts) {
  const ctx = await browser.newContext({ ...opts, offline: true });
  const page = await ctx.newPage();
  const errors = [], warnings = [], requests = [], failed = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); if (m.type() === 'warning') warnings.push(m.text()); });
  page.on('request', (r) => requests.push(r.url()));
  page.on('requestfailed', (r) => failed.push(r.url()));
  await page.goto(file, { waitUntil: 'load' });
  await page.waitForFunction(() => window.__diorama && window.__diorama.ready, null, { timeout: 30000 });
  await page.waitForTimeout(700);
  return { ctx, page, errors, warnings, requests, failed };
}

const browser = await chromium.launch({ executablePath: exe, headless: true, args: ['--ignore-gpu-blocklist', '--enable-webgl', '--use-angle=metal', '--hide-scrollbars'] });

// desktop offline
{
  const { ctx, page, errors, warnings, requests, failed } = await openPage(browser, { viewport: { width: 1600, height: 1000 }, deviceScaleFactor: 1 });
  const dom = await page.evaluate(() => ({ children: [...document.body.children].map(e => e.tagName + (e.id ? '#' + e.id : '')), text: (document.body.innerText || '').trim() }));
  const musicBefore = await page.evaluate(() => window.__diorama.audioState());
  const before = await page.evaluate(() => window.__diorama.camera.position.toArray());
  await page.mouse.move(760, 500); await page.mouse.down(); await page.mouse.move(960, 560, { steps: 10 }); await page.mouse.up();
  await page.waitForTimeout(500);
  const musicAfter = await page.evaluate(() => window.__diorama.audioState());
  const clickBtn = async (sel) => { const box = await page.locator(sel).boundingBox(); await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2); };
  await clickBtn('#music-toggle'); await page.waitForTimeout(650);
  const musicOff = await page.evaluate(() => window.__diorama.audioState());
  await clickBtn('#music-toggle'); await page.waitForTimeout(700);
  const musicOn = await page.evaluate(() => window.__diorama.audioState());
  await clickBtn('#sfx-toggle'); await page.waitForTimeout(450);
  const sfxOff = await page.evaluate(() => window.__diorama.audioState());
  await clickBtn('#sfx-toggle'); await page.waitForTimeout(650);
  const sfxOn = await page.evaluate(() => window.__diorama.audioState());
  const after = await page.evaluate(() => window.__diorama.camera.position.toArray());
  const delta = Math.hypot(after[0] - before[0], after[1] - before[1], after[2] - before[2]);
  await page.evaluate(() => { window.__diorama.reset(); window.__diorama.jumpTo(17.5); });
  await page.waitForTimeout(1200);
  await page.screenshot({ path: 'shots/offline_desktop.png' });
  report.desktop = { dom, rotateDelta: +delta.toFixed(2), music: { before: musicBefore, afterGesture: musicAfter, musicOff, musicOn, sfxOff, sfxOn }, requests, failed, errors, warnings, fps: await page.evaluate(() => +window.__diorama.fps.toFixed(1)) };
  await ctx.close();
}

// mobile portrait offline (real touch tap unlocks audio)
{
  const { ctx, page, errors, warnings, requests, failed } = await openPage(browser, { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  await page.evaluate(() => window.__diorama.jumpTo(17.5));
  await page.waitForTimeout(900);
  const layout = await page.evaluate(() => ({ inner: [innerWidth, innerHeight], scroll: [document.documentElement.scrollWidth, document.documentElement.scrollHeight], camDist: +window.__diorama.camera.position.distanceTo(window.__diorama.controls.target).toFixed(1) }));
  await page.screenshot({ path: 'shots/offline_mobile.png' });
  const audioBeforeTap = await page.evaluate(() => window.__diorama.audioState());
  await page.touchscreen.tap(195, 470);
  await page.waitForTimeout(1100);
  const audioAfterTap = await page.evaluate(() => window.__diorama.audioState());
  report.mobile = { layout, audioBeforeTap, audioAfterTap, requests, failed, errors, warnings };
  await ctx.close();
}
await browser.close();
fs.writeFileSync('shots/verify-offline.json', JSON.stringify(report, null, 2));
console.log(JSON.stringify(report, null, 2));
