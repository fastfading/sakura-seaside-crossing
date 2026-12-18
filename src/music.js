// ------------------------------------------------------------------------------
// 夕凪の踏切 — procedural dusk soundtrack (pure Web Audio, zero assets)
// A gentle 16-bar D-major loop at 76 BPM: music-box melody, broken-chord plucks,
// warm pad, soft bass, a breath of surf and occasional glass wind chimes.
// ------------------------------------------------------------------------------

import { createSfx } from './sfx.js';

const BPM = 76;
const BEAT = 60 / BPM;
const EIGHTH = BEAT / 2;
const BAR = BEAT * 4;
const LOOP_BARS = 16;
const DEFAULT_MASTER = 0.9;
const STORAGE_KEY = 'sakura-crossing-music';

// midi helpers (D major / B minor palette)
const CHORDS = {
  Gmaj9: { bass: 43, pad: [55, 59, 62, 66, 69], arp: [67, 71, 74, 78, 81] },
  A69:   { bass: 45, pad: [57, 61, 64, 66, 71], arp: [69, 73, 76, 78, 83] },
  Fsm7:  { bass: 42, pad: [54, 57, 61, 64, 69], arp: [66, 69, 73, 76, 81] },
  Bm9:   { bass: 47, pad: [59, 62, 66, 69, 73], arp: [71, 74, 78, 81, 85] },
  Em9:   { bass: 40, pad: [52, 55, 59, 62, 66], arp: [64, 67, 71, 74, 78] },
  Asus:  { bass: 45, pad: [57, 62, 64, 67, 69], arp: [69, 74, 76, 79, 81] },
  A7:    { bass: 45, pad: [57, 61, 64, 67, 69], arp: [69, 73, 76, 79, 81] },
  Dmaj9: { bass: 38, pad: [50, 54, 57, 61, 64], arp: [62, 66, 69, 73, 76] },
  D69:   { bass: 38, pad: [50, 54, 57, 59, 64], arp: [62, 66, 69, 71, 76] },
  Fsm9:  { bass: 42, pad: [54, 57, 61, 64, 68], arp: [66, 69, 73, 76, 80] },
};

// 16 bars × segments [{ c, beats }]
const PROGRESSION = [
  [{ c: 'Gmaj9', beats: 4 }],
  [{ c: 'A69', beats: 4 }],
  [{ c: 'Fsm7', beats: 4 }],
  [{ c: 'Bm9', beats: 4 }],
  [{ c: 'Em9', beats: 4 }],
  [{ c: 'Asus', beats: 2 }, { c: 'A7', beats: 2 }],
  [{ c: 'Dmaj9', beats: 4 }],
  [{ c: 'D69', beats: 4 }],
  [{ c: 'Gmaj9', beats: 4 }],
  [{ c: 'A69', beats: 4 }],
  [{ c: 'Fsm9', beats: 4 }],
  [{ c: 'Bm9', beats: 4 }],
  [{ c: 'Em9', beats: 4 }],
  [{ c: 'Asus', beats: 2 }, { c: 'A7', beats: 2 }],
  [{ c: 'Dmaj9', beats: 4 }],
  [{ c: 'Asus', beats: 4 }],
];

// original music-box melody [beat, midi, durationBeats]
const MELODY = [
  [[0, 78, 0.75], [0.75, 81, 0.5], [1.25, 83, 0.75], [2, 81, 0.5], [2.5, 78, 1], [3.5, 74, 0.5]],
  [[0, 76, 0.75], [0.75, 78, 0.5], [1.25, 81, 0.75], [2, 85, 0.5], [2.5, 83, 1], [3.5, 81, 0.5]],
  [[0, 81, 1], [1, 78, 0.5], [1.5, 76, 0.75], [2.25, 73, 0.5], [2.75, 76, 0.75], [3.5, 78, 0.5]],
  [[0, 74, 1], [1, 76, 0.5], [1.5, 78, 0.75], [2.25, 81, 0.5], [2.75, 83, 0.75], [3.5, 78, 0.5]],
  [[0, 79, 1], [1, 78, 0.5], [1.5, 76, 0.75], [2.25, 74, 0.5], [2.75, 76, 0.75], [3.5, 71, 0.5]],
  [[0, 69, 0.75], [0.75, 74, 0.5], [1.25, 76, 0.75], [2, 79, 0.5], [2.5, 76, 0.75], [3.25, 73, 0.75]],
  [[0, 74, 1], [1, 78, 0.5], [1.5, 81, 0.75], [2.25, 83, 0.5], [2.75, 81, 1], [3.75, 78, 0.25]],
  [[0, 76, 0.75], [0.75, 78, 0.5], [1.25, 81, 0.75], [2, 78, 0.5], [2.5, 76, 1], [3.5, 74, 0.5]],
  [[0, 83, 0.75], [0.75, 81, 0.5], [1.25, 78, 0.75], [2, 74, 0.5], [2.5, 76, 0.75], [3.25, 78, 0.75]],
  [[0, 81, 1], [1, 83, 0.5], [1.5, 85, 0.75], [2.25, 83, 0.5], [2.75, 81, 0.75], [3.5, 78, 0.5]],
  [[0, 80, 0.75], [0.75, 81, 0.5], [1.25, 85, 0.75], [2, 83, 0.5], [2.5, 81, 0.75], [3.25, 78, 0.75]],
  [[0, 78, 1], [1, 74, 0.5], [1.5, 76, 0.75], [2.25, 78, 0.5], [2.75, 81, 0.75], [3.5, 83, 0.5]],
  [[0, 83, 0.75], [0.75, 81, 0.5], [1.25, 79, 0.75], [2, 78, 0.5], [2.5, 76, 1], [3.5, 74, 0.5]],
  [[0, 76, 0.75], [0.75, 74, 0.5], [1.25, 69, 0.75], [2, 73, 0.5], [2.5, 76, 0.75], [3.25, 79, 0.5], [3.75, 76, 0.25]],
  [[0, 74, 1], [1, 78, 0.5], [1.5, 81, 0.75], [2.25, 78, 0.5], [2.75, 76, 0.75], [3.5, 74, 0.5]],
  [[2, 74, 0.75], [2.75, 76, 0.75], [3.5, 73, 0.5]],
];
const ARP_PATTERN = [0, 1, 2, 3, 4, 3, 2, 1];
const CHIME_NOTES = [86, 88, 90, 93, 95, 98];
const CHIME_BARS = { 1: [2.2, 90], 3: [3.1, 93], 5: [1.4, 95], 7: [2.6, 98], 9: [1.1, 93], 11: [3.0, 90], 13: [2.0, 95], 15: [3.4, 98], 0: [2.9, 93] };

const mtof = (m) => 440 * Math.pow(2, (m - 69) / 12);
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const rnd = (a, b) => a + Math.random() * (b - a);

function seeded(seed) {
  let a = seed >>> 0;
  return () => { a |= 0; a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

// ---- graph & instruments ------------------------------------------------------
function makeWaves(ctx) {
  const wave = (real, imag) => ctx.createPeriodicWave(new Float32Array(real), new Float32Array(imag), { disableNormalization: false });
  return {
    musicBox: wave([0, 0, 0, 0, 0, 0, 0, 0], [0, 1, 0.22, 0.075, 0.03, 0.015, 0.008, 0]),
    bell: wave([0, 0, 0, 0, 0, 0, 0, 0], [0, 1, 0.34, 0.15, 0.06, 0.03, 0.015, 0.01]),
    pluck: wave([0, 0, 0, 0, 0, 0, 0, 0], [0, 1, 0.44, 0.22, 0.11, 0.055, 0.028, 0.014]),
  };
}

function makeImpulse(ctx, seconds = 2.9, decay = 2.6) {
  const rate = ctx.sampleRate, len = Math.floor(rate * seconds);
  const buf = ctx.createBuffer(2, len, rate);
  for (let ch = 0; ch < 2; ch++) {
    const data = buf.getChannelData(ch);
    let lp = 0;
    const r = seeded(ch ? 9127 : 4421);
    for (let i = 0; i < len; i++) {
      const white = r() * 2 - 1;
      lp += (white - lp) * 0.34;
      const tail = Math.pow(1 - i / len, decay);
      data[i] = lp * tail * 0.92;
    }
  }
  return buf;
}

function startOcean(ctx, dry, reverb) {
  const secs = 5;
  const buf = ctx.createBuffer(1, Math.floor(ctx.sampleRate * secs), ctx.sampleRate);
  const data = buf.getChannelData(0);
  let brown = 0;
  for (let i = 0; i < data.length; i++) {
    const white = Math.random() * 2 - 1;
    brown = (brown + 0.02 * white) / 1.02;
    data[i] = brown * 3.3;
  }
  const src = ctx.createBufferSource(); src.buffer = buf; src.loop = true;
  const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 560; lp.Q.value = 0.25;
  const hp = ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 95; hp.Q.value = 0.2;
  const g = ctx.createGain(); g.gain.value = 0.022;
  const send = ctx.createGain(); send.gain.value = 0.35;
  src.connect(lp); lp.connect(hp); hp.connect(g); g.connect(dry); g.connect(send); send.connect(reverb);
  // slow tide swell
  const lfo = ctx.createOscillator(); lfo.type = 'sine'; lfo.frequency.value = 0.075;
  const lfoGain = ctx.createGain(); lfoGain.gain.value = 0.015;
  lfo.connect(lfoGain); lfoGain.connect(g.gain);
  const lfo2 = ctx.createOscillator(); lfo2.type = 'sine'; lfo2.frequency.value = 0.12;
  const lfo2Gain = ctx.createGain(); lfo2Gain.gain.value = 0.005;
  lfo2.connect(lfo2Gain); lfo2Gain.connect(g.gain);
  src.start(0); lfo.start(0); lfo2.start(0);
  return { src, g };
}

function buildGraph(ctx) {
  const comp = ctx.createDynamicsCompressor();
  comp.threshold.value = -14; comp.knee.value = 18; comp.ratio.value = 2.6; comp.attack.value = 0.015; comp.release.value = 0.32;
  const master = ctx.createGain(); master.gain.value = 0.0001;
  master.connect(comp); comp.connect(ctx.destination);
  const dry = ctx.createGain(); dry.gain.value = 0.94; dry.connect(master);
  const reverb = ctx.createConvolver(); reverb.buffer = makeImpulse(ctx);
  const wet = ctx.createGain(); wet.gain.value = 0.36; reverb.connect(wet); wet.connect(master);
  // independent SFX bus feeding the same compressor and receiving the same hall tail
  const sfxMaster = ctx.createGain(); sfxMaster.gain.value = 0.0001; sfxMaster.connect(comp);
  const sfxDry = ctx.createGain(); sfxDry.gain.value = 0.94; sfxDry.connect(sfxMaster);
  const sfxWet = ctx.createGain(); sfxWet.gain.value = 0.34; reverb.connect(sfxWet); sfxWet.connect(sfxMaster);
  const ocean = startOcean(ctx, dry, reverb);
  return { comp, master, dry, reverb, wet, ocean, waves: makeWaves(ctx), sfx: { master: sfxMaster, dry: sfxDry } };
}

function output(ctx, graph, pan = 0, wet = 0.25) {
  const gain = ctx.createGain(); gain.gain.value = 1;
  let tail = gain;
  if (ctx.createStereoPanner) {
    const p = ctx.createStereoPanner(); p.pan.value = clamp(pan, -1, 1);
    gain.connect(p); tail = p;
  }
  tail.connect(graph.dry);
  if (wet > 0) {
    const send = ctx.createGain(); send.gain.value = wet;
    tail.connect(send); send.connect(graph.reverb);
  }
  return gain;
}

function leadBell(ctx, graph, t, midi, vel, dur, pan = 0, echo = false) {
  const f = mtof(midi);
  const osc = ctx.createOscillator(); osc.setPeriodicWave(echo ? graph.waves.bell : graph.waves.musicBox);
  osc.frequency.value = f;
  const g = output(ctx, graph, pan, echo ? 0.6 : 0.34);
  const peak = Math.max(0.0002, vel * 0.3);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(peak, t + 0.007);
  g.gain.exponentialRampToValueAtTime(peak * 0.32, t + 0.14);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  osc.connect(g); osc.start(t); osc.stop(t + dur + 0.05);
}

function pluck(ctx, graph, t, midi, vel, dur, pan = 0) {
  const osc = ctx.createOscillator(); osc.setPeriodicWave(graph.waves.pluck);
  osc.frequency.value = mtof(midi);
  const g = output(ctx, graph, pan, 0.27);
  const peak = Math.max(0.0002, vel * 0.24);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(peak, t + 0.008);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  osc.connect(g); osc.start(t); osc.stop(t + dur + 0.04);
}

function padNote(ctx, graph, t, midi, durSec, attack, release, peak, pan) {
  const f = mtof(midi);
  const out = output(ctx, graph, pan, 0.42);
  const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 760 + Math.random() * 90; lp.Q.value = 0.35;
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.linearRampToValueAtTime(peak, t + attack);
  g.gain.setValueAtTime(peak, t + durSec);
  g.gain.linearRampToValueAtTime(0.0001, t + durSec + release);
  lp.connect(g); g.connect(out);
  for (const det of [-7, 7]) {
    const osc = ctx.createOscillator(); osc.type = 'sawtooth'; osc.frequency.value = f; osc.detune.value = det;
    osc.connect(lp); osc.start(t); osc.stop(t + durSec + release + 0.06);
  }
}

function bassNote(ctx, graph, t, midi, durSec, vel) {
  const f = mtof(midi);
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(vel * 0.15, t + 0.028);
  g.gain.exponentialRampToValueAtTime(vel * 0.075, t + Math.min(0.6, durSec * 0.7));
  g.gain.setValueAtTime(vel * 0.075, Math.max(t + 0.1, t + durSec - 0.12));
  g.gain.exponentialRampToValueAtTime(0.0001, t + durSec);
  const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 280; lp.Q.value = 0.25;
  lp.connect(g); g.connect(graph.dry);
  const send = ctx.createGain(); send.gain.value = 0.06; g.connect(send); send.connect(graph.reverb);
  for (const [type, mul, lvl] of [['sine', 1, 1], ['triangle', 2, 0.18]]) {
    const osc = ctx.createOscillator(); osc.type = type; osc.frequency.value = f * mul;
    const og = ctx.createGain(); og.gain.value = lvl; osc.connect(og); og.connect(lp);
    osc.start(t); osc.stop(t + durSec + 0.04);
  }
}

function chime(ctx, graph, t, midi, vel, pan) {
  const osc = ctx.createOscillator(); osc.setPeriodicWave(graph.waves.bell);
  osc.frequency.value = mtof(midi);
  const g = output(ctx, graph, pan, 0.7);
  const peak = Math.max(0.0002, vel * 0.26);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(peak, t + 0.006);
  g.gain.exponentialRampToValueAtTime(0.0001, t + 2.6);
  osc.connect(g); osc.start(t); osc.stop(t + 2.65);
}

// ---- composition ---------------------------------------------------------------
function scheduleBar(ctx, graph, barIdx, t0, humanize = true) {
  const h = () => (humanize ? rnd(-0.007, 0.007) : 0);
  const bar = PROGRESSION[((barIdx % LOOP_BARS) + LOOP_BARS) % LOOP_BARS];
  let beatPos = 0;
  for (const seg of bar) {
    const chord = CHORDS[seg.c];
    const segT = t0 + beatPos * BEAT;
    const segDur = seg.beats * BEAT;
    // warm pad
    chord.pad.forEach((m, i) => {
      padNote(ctx, graph, segT + h(), m, segDur - 0.06, beatPos === 0 ? 0.9 : 0.38, 1.25, 0.021, (i - 2) * 0.22);
    });
    // soft bass pulse
    if (seg.beats >= 4) {
      bassNote(ctx, graph, segT, chord.bass, 1.86 * BEAT, 0.92);
      bassNote(ctx, graph, segT + 2 * BEAT, chord.bass, 1.78 * BEAT, 0.58);
    } else {
      bassNote(ctx, graph, segT, chord.bass, segDur - 0.1, 0.84);
    }
    // broken-chord plucks (8th notes)
    const steps = seg.beats * 2;
    for (let s = 0; s < steps; s++) {
      const eighthGlobal = Math.round(beatPos * 2) + s;
      const note = chord.arp[ARP_PATTERN[eighthGlobal % ARP_PATTERN.length]];
      const accent = s === 0 ? 1.08 : (eighthGlobal % 2 === 0 ? 0.9 : 0.78);
      const pan = (eighthGlobal % 2 === 0 ? -0.25 : 0.25);
      pluck(ctx, graph, segT + s * EIGHTH + h(), note, 0.205 * accent * rnd(0.94, 1.06), 0.92, pan);
    }
    beatPos += seg.beats;
  }
  // music-box melody + gentle echo
  for (const [beat, midi, durBeats] of MELODY[((barIdx % LOOP_BARS) + LOOP_BARS) % LOOP_BARS]) {
    const t = t0 + beat * BEAT + h();
    const accent = beat === 0 ? 1.0 : (beat % 1 === 0 ? 0.86 : 0.95);
    const vel = 0.29 * accent * rnd(0.94, 1.04);
    const pan = rnd(-0.2, 0.2);
    const dur = Math.max(0.85, durBeats * BEAT * 1.65);
    leadBell(ctx, graph, t, midi, vel, dur, pan, false);
    leadBell(ctx, graph, t + 1.5 * EIGHTH, midi, vel * 0.25, Math.max(0.7, dur * 0.75), -pan * 1.5, true);
  }
  // sparse glass wind-chime sparkles, tied to the bar so the loop breathes predictably
  const ck = ((barIdx % LOOP_BARS) + LOOP_BARS) % LOOP_BARS;
  const defs = CHIME_BARS[ck];
  if (defs) {
    const [beat, midi] = defs;
    chime(ctx, graph, t0 + beat * BEAT, midi, 0.075, ck % 2 ? 0.42 : -0.42);
    if (ck % 4 === 1) chime(ctx, graph, t0 + (beat + 0.5) * BEAT, CHIME_NOTES[(ck + 1) % CHIME_NOTES.length], 0.045, 0.12);
  }
}

// offline render for QA (returns loudness stats, no audio device needed)
export async function renderMusicStats(seconds = 22) {
  const OAC = window.OfflineAudioContext || window.webkitOfflineAudioContext;
  if (!OAC) return null;
  const sr = 44100, frames = Math.ceil(seconds * sr);
  const ctx = new OAC(2, frames, sr);
  const graph = buildGraph(ctx);
  graph.master.gain.value = DEFAULT_MASTER;
  const bars = Math.ceil(seconds / BAR) + 1;
  for (let b = 0; b < bars; b++) scheduleBar(ctx, graph, b, 0.06 + b * BAR, false);
  const buf = await ctx.startRendering();
  let peak = 0, sum = 0, count = 0;
  const l = buf.getChannelData(0), r = buf.getChannelData(1);
  const rmsPerSec = [];
  for (let s = 0; s < Math.floor(seconds); s++) {
    let ss = 0, n = 0;
    for (let i = s * sr; i < Math.min((s + 1) * sr, l.length); i += 4) {
      const a = l[i], b = r[i];
      peak = Math.max(peak, Math.abs(a), Math.abs(b));
      const e = (a * a + b * b) * 0.5;
      sum += e; count++; ss += e; n++;
    }
    rmsPerSec.push(+Math.sqrt(ss / Math.max(1, n)).toFixed(4));
  }
  return { seconds, peak: +peak.toFixed(3), rms: +Math.sqrt(sum / Math.max(1, count)).toFixed(4), rmsPerSec };
}

// ---- realtime controller: music + level-crossing SFX share one context --------
export function createAudio(opts = {}) {
  const onChange = opts.onChange || (() => {});
  const SFX_KEY = 'sakura-crossing-sfx';
  let musicEnabled = true, sfxEnabled = true;
  try {
    musicEnabled = localStorage.getItem(STORAGE_KEY) !== '0';
    sfxEnabled = localStorage.getItem(SFX_KEY) !== '0';
  } catch (e) { /* file:// or privacy mode */ }
  let ctx = null, graph = null, timer = null, suspendTimer = null;
  let started = false, musicPlaying = false, sfxActive = false, barIdx = 0, nextBarTime = 0;
  const sfx = createSfx();

  function hasEnabled() { return musicEnabled || sfxEnabled; }
  function state() {
    return {
      started,
      ctxState: ctx ? ctx.state : 'none',
      music: { enabled: musicEnabled, playing: musicPlaying, pending: musicEnabled && !musicPlaying },
      sfx: { enabled: sfxEnabled, active: sfxActive, pending: sfxEnabled && !sfxActive },
    };
  }
  function emit() { onChange(state()); }
  function persist() {
    try {
      if (window.localStorage) {
        localStorage.setItem(STORAGE_KEY, musicEnabled ? '1' : '0');
        localStorage.setItem(SFX_KEY, sfxEnabled ? '1' : '0');
      }
    } catch (e) { /* ignore */ }
  }

  function scheduleAhead() {
    if (!ctx || !graph || !musicPlaying) return;
    if (ctx.state !== 'running') return;
    const now = ctx.currentTime;
    if (nextBarTime < now - 0.15) { nextBarTime = now + 0.06; } // recover after a throttled tab timer
    while (nextBarTime < now + 0.8) {
      scheduleBar(ctx, graph, barIdx, Math.max(nextBarTime, now + 0.03), true);
      nextBarTime += BAR;
      barIdx++;
    }
  }

  async function ensureContext() {
    clearTimeout(suspendTimer); suspendTimer = null;
    try {
      if (!ctx) {
        // ask iOS 17+ Safari to treat Web Audio as media playback (helps with the ring/silent switch)
        try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch (e) { /* optional API */ }
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return false;
        ctx = new AC({ latencyHint: 'interactive' });
        graph = buildGraph(ctx);
      }
      if (ctx.state === 'suspended' || ctx.state === 'interrupted') {
        try { await ctx.resume(); } catch (e) { /* still blocked until next gesture */ }
      }
      return ctx.state === 'running';
    } catch (e) { return false; }
  }

  async function startMusic() {
    if (musicPlaying) return true;
    const ok = await ensureContext();
    if (!ok) { emit(); return false; }
    const now = ctx.currentTime;
    const g = graph.master.gain;
    g.cancelScheduledValues(now);
    g.setValueAtTime(Math.max(0.0001, g.value), now);
    g.linearRampToValueAtTime(DEFAULT_MASTER, now + 2.0);
    musicPlaying = true; started = true;
    barIdx = 0; nextBarTime = now + 0.12;
    scheduleAhead();
    clearInterval(timer);
    timer = setInterval(scheduleAhead, 90);
    emit();
    return true;
  }

  function stopMusic() {
    clearInterval(timer); timer = null;
    musicPlaying = false;
    if (ctx && graph) {
      const now = ctx.currentTime;
      const g = graph.master.gain;
      g.cancelScheduledValues(now);
      g.setValueAtTime(Math.max(0.0001, g.value), now);
      g.linearRampToValueAtTime(0.0001, now + 0.38);
    }
    scheduleSuspend(); emit();
  }

  async function startSfx() {
    if (sfxActive) return true;
    const ok = await ensureContext();
    if (!ok) { emit(); return false; }
    const now = ctx.currentTime;
    const g = graph.sfx.master.gain;
    g.cancelScheduledValues(now);
    g.setValueAtTime(Math.max(0.0001, g.value), now);
    g.linearRampToValueAtTime(1.0, now + 1.0);
    sfxActive = true; started = true;
    sfx.reset();
    emit();
    return true;
  }

  function stopSfx() {
    sfxActive = false;
    if (ctx && graph) {
      const now = ctx.currentTime;
      const g = graph.sfx.master.gain;
      g.cancelScheduledValues(now);
      g.setValueAtTime(Math.max(0.0001, g.value), now);
      g.linearRampToValueAtTime(0.0001, now + 0.24);
    }
    scheduleSuspend(); emit();
  }

  function scheduleSuspend() {
    clearTimeout(suspendTimer);
    suspendTimer = setTimeout(() => {
      if (!hasEnabled() && ctx && ctx.state === 'running') ctx.suspend().catch(() => {});
    }, 650);
  }

  async function setMusic(v) {
    musicEnabled = !!v; persist();
    if (musicEnabled) await startMusic(); else stopMusic();
    return musicEnabled;
  }
  async function setSfx(v) {
    sfxEnabled = !!v; persist();
    if (sfxEnabled) await startSfx(); else stopSfx();
    return sfxEnabled;
  }
  async function toggleMusic() { return setMusic(!musicEnabled); }
  async function toggleSfx() { return setSfx(!sfxEnabled); }

  // Called from every user gesture (and once from WeChat's bridge if present).
  // Safe to call repeatedly: it only resumes / starts whatever is enabled but silent.
  async function unlock() {
    if (!hasEnabled()) return state();
    const ok = await ensureContext();
    if (!ok) { emit(); return state(); }
    if (musicEnabled && !musicPlaying) await startMusic();
    if (sfxEnabled && !sfxActive) await startSfx();
    return state();
  }

  // Called every animation frame; the crossing SFX follow the same timeline as the 3D scene.
  function updateSfx(simTime, dt, env) {
    if (!sfxActive || !ctx || !graph || ctx.state !== 'running') return;
    sfx.update(ctx, graph, simTime, dt, env);
  }

  return {
    unlock, toggleMusic, toggleSfx, setMusic, setSfx, state, updateSfx,
    sfxCounts() { return sfx.counts(); },
    get musicEnabled() { return musicEnabled; },
    get musicPlaying() { return musicPlaying; },
    get sfxEnabled() { return sfxEnabled; },
    get sfxActive() { return sfxActive; },
  };
}
