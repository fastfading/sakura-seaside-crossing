// ------------------------------------------------------------------------------
// 夕凪の踏切 — procedural level-crossing sound effects (pure Web Audio)
// Alarm bell ("kan-kon" alternating with the lamps), barrier motor + relay/clunk,
// train rumble, bogie clacks and a two-tone air horn — all scheduled from the
// same timeline that drives the 3D diorama.
// ------------------------------------------------------------------------------

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const smoothstep = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

function makeOut(ctx, graph, pan = 0, wet = 0.2) {
  const g = ctx.createGain(); g.gain.value = 1;
  let tail = g;
  if (ctx.createStereoPanner) {
    const p = ctx.createStereoPanner(); p.pan.value = clamp(pan, -1, 1);
    g.connect(p); tail = p;
  }
  tail.connect(graph.sfx.dry);
  if (wet > 0) {
    const send = ctx.createGain(); send.gain.value = wet;
    tail.connect(send); send.connect(graph.reverb);
  }
  return g;
}

export function createSfx() {
  const s = {
    ready: false, ctx: null, graph: null, white: null, brown: null,
    waves: {},
    // persistent voices
    trainGain: null, trainPan: null, motorGain: null, mOsc: [], filteredTrain: null,
    // sequencing state
    lastAlarmIdx: -1, prevMoving: false, prevDir: 0, prevTrainActive: false, prevFront: -99,
    hornDone: false, clackTimer: 0.15, clackCount: 0, tickTimer: 0, needsSync: true,
    counts: { alarm: 0, horn: 0, clacks: 0, clunks: 0, relay: 0 },
  };

  function makeNoiseBuffer(ctx, seconds, brown) {
    const len = Math.floor(ctx.sampleRate * seconds);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = buf.getChannelData(0);
    if (brown) {
      let b = 0;
      for (let i = 0; i < len; i++) { b = (b + 0.02 * (Math.random() * 2 - 1)) / 1.02; d[i] = b * 3.2; }
    } else {
      for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    }
    return buf;
  }

  function makeWave(ctx) {
    const wave = (imag) => ctx.createPeriodicWave(new Float32Array(imag.length), new Float32Array(imag), { disableNormalization: false });
    return {
      // bright, slightly inharmonic metallic bell used for the crossing alarm
      strike: wave([0, 1, 0.42, 0.5, 0.24, 0.3, 0.15, 0.16, 0.08, 0.07, 0.04, 0.025]),
    };
  }

  function ensure(ctx, graph) {
    if (s.ready && s.ctx === ctx) return;
    s.ctx = ctx; s.graph = graph; s.ready = true; s.needsSync = true;
    s.white = makeNoiseBuffer(ctx, 1.4, false);
    s.brown = makeNoiseBuffer(ctx, 3.8, true);
    s.waves = makeWave(ctx);
    const t0 = ctx.currentTime + 0.03;

    // ---- train rumble / hum (continuous, gain automated from timeline) ----
    const trainPan = ctx.createStereoPanner ? ctx.createStereoPanner() : null;
    const trainGain = ctx.createGain(); trainGain.gain.value = 0;
    const trainMix = ctx.createGain(); trainMix.gain.value = 1;
    trainMix.connect(trainGain);
    if (trainPan) { trainGain.connect(trainPan); trainPan.connect(graph.sfx.dry); } else trainGain.connect(graph.sfx.dry);
    const trainSend = ctx.createGain(); trainSend.gain.value = 0.22;
    (trainPan || trainGain).connect(trainSend); trainSend.connect(graph.reverb);
    // brown noise rumble
    const nSrc = ctx.createBufferSource(); nSrc.buffer = s.brown; nSrc.loop = true;
    const nLp = ctx.createBiquadFilter(); nLp.type = 'lowpass'; nLp.frequency.value = 250; nLp.Q.value = 0.4;
    const nG = ctx.createGain(); nG.gain.value = 0.95;
    nSrc.connect(nLp); nLp.connect(nG); nG.connect(trainMix); nSrc.start(t0);
    // faint rail rattle
    const rSrc = ctx.createBufferSource(); rSrc.buffer = s.white; rSrc.loop = true;
    const rBp = ctx.createBiquadFilter(); rBp.type = 'bandpass'; rBp.frequency.value = 780; rBp.Q.value = 0.75;
    const rG = ctx.createGain(); rG.gain.value = 0.115;
    rSrc.connect(rBp); rBp.connect(rG); rG.connect(trainMix); rSrc.start(t0);
    // low electric/diesel hum
    for (const [type, freq, gain, lp] of [['sawtooth', 47, 0.16, 190], ['triangle', 94, 0.085, 300], ['sine', 141, 0.035, 420]]) {
      const o = ctx.createOscillator(); o.type = type; o.frequency.value = freq;
      const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = lp; f.Q.value = 0.3;
      const g = ctx.createGain(); g.gain.value = gain;
      o.connect(f); f.connect(g); g.connect(trainMix); o.start(t0);
    }
    s.trainGain = trainGain; s.trainPan = trainPan;

    // ---- barrier motor whine (continuous, gain automated when the gate moves) ----
    const motorGain = ctx.createGain(); motorGain.gain.value = 0;
    const motorBp = ctx.createBiquadFilter(); motorBp.type = 'bandpass'; motorBp.frequency.value = 560; motorBp.Q.value = 0.85;
    const motorLp = ctx.createBiquadFilter(); motorLp.type = 'lowpass'; motorLp.frequency.value = 1900; motorLp.Q.value = 0.3;
    const motorSend = ctx.createGain(); motorSend.gain.value = 0.08;
    motorBp.connect(motorLp); motorLp.connect(motorGain); motorGain.connect(graph.sfx.dry);
    motorGain.connect(motorSend); motorSend.connect(graph.reverb);
    const m1 = ctx.createOscillator(); m1.type = 'sawtooth'; m1.frequency.value = 88;
    const m2 = ctx.createOscillator(); m2.type = 'square'; m2.frequency.value = 177.8;
    const m3 = ctx.createOscillator(); m3.type = 'triangle'; m3.frequency.value = 44;
    const m1g = ctx.createGain(); m1g.gain.value = 0.55; const m2g = ctx.createGain(); m2g.gain.value = 0.22; const m3g = ctx.createGain(); m3g.gain.value = 0.6;
    m1.connect(m1g); m1g.connect(motorBp); m2.connect(m2g); m2g.connect(motorBp); m3.connect(m3g); m3g.connect(motorBp);
    m1.start(t0); m2.start(t0); m3.start(t0);
    s.motorGain = motorGain; s.mOsc = [m1, m2, m3];
  }

  // ---- one-shot voices ---------------------------------------------------------
  function alarmStrike(ctx, graph, idx, intensity, pan) {
    const high = idx % 2 === 0;
    const f = high ? 1270 : 1085;
    const t = ctx.currentTime + 0.008;
    const out = makeOut(ctx, graph, pan, 0.26);
    const peak = Math.max(0.0002, 0.072 * intensity);
    // metallic "kan" body (inharmonic periodic wave)
    const o = ctx.createOscillator(); o.setPeriodicWave(s.waves.strike); o.frequency.value = f;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(peak, t + 0.004);
    g.gain.exponentialRampToValueAtTime(peak * 0.34, t + 0.042);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.245);
    o.connect(g); g.connect(out); o.start(t); o.stop(t + 0.28);
    // low bell body
    const ob = ctx.createOscillator(); ob.type = 'sine'; ob.frequency.setValueAtTime(f * 0.5, t); ob.frequency.exponentialRampToValueAtTime(f * 0.46, t + 0.12);
    const gb = ctx.createGain();
    gb.gain.setValueAtTime(0.0001, t); gb.gain.exponentialRampToValueAtTime(peak * 0.42, t + 0.005); gb.gain.exponentialRampToValueAtTime(0.0001, t + 0.19);
    ob.connect(gb); gb.connect(out); ob.start(t); ob.stop(t + 0.22);
    // striker click transient
    const n = ctx.createBufferSource(); n.buffer = s.white;
    const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 2900; bp.Q.value = 1.1;
    const gn = ctx.createGain(); gn.gain.setValueAtTime(peak * 0.62, t); gn.gain.exponentialRampToValueAtTime(0.0001, t + 0.028);
    n.connect(bp); bp.connect(gn); gn.connect(out); n.start(t, Math.random() * 0.8, 0.05);
  }

  function relayClick(ctx, graph, pan = 0, level = 1) {
    const t = ctx.currentTime + 0.004;
    const out = makeOut(ctx, graph, pan, 0.12);
    const n = ctx.createBufferSource(); n.buffer = s.white;
    const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 2100; bp.Q.value = 1.4;
    const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.02 * level, t + 0.002); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.035);
    n.connect(bp); bp.connect(g); g.connect(out); n.start(t, Math.random() * 0.8, 0.06);
    const o = ctx.createOscillator(); o.type = 'triangle'; o.frequency.setValueAtTime(170, t); o.frequency.exponentialRampToValueAtTime(110, t + 0.03);
    const og = ctx.createGain(); og.gain.setValueAtTime(0.0001, t); og.gain.exponentialRampToValueAtTime(0.015 * level, t + 0.003); og.gain.exponentialRampToValueAtTime(0.0001, t + 0.05);
    o.connect(og); og.connect(out); o.start(t); o.stop(t + 0.07);
  }

  function gateClunk(ctx, graph, down) {
    const t = ctx.currentTime + 0.006;
    const out = makeOut(ctx, graph, 0, 0.16);
    const o = ctx.createOscillator(); o.type = 'sine'; o.frequency.setValueAtTime(down ? 96 : 110, t); o.frequency.exponentialRampToValueAtTime(down ? 50 : 66, t + 0.13);
    const og = ctx.createGain(); og.gain.setValueAtTime(0.0001, t); og.gain.exponentialRampToValueAtTime(down ? 0.085 : 0.055, t + 0.005); og.gain.exponentialRampToValueAtTime(0.0001, t + 0.22);
    o.connect(og); og.connect(out); o.start(t); o.stop(t + 0.26);
    const n = ctx.createBufferSource(); n.buffer = s.white;
    const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = down ? 460 : 620; bp.Q.value = 0.9;
    const ng = ctx.createGain(); ng.gain.setValueAtTime(0.0001, t); ng.gain.exponentialRampToValueAtTime(down ? 0.032 : 0.022, t + 0.004); ng.gain.exponentialRampToValueAtTime(0.0001, t + 0.085);
    n.connect(bp); bp.connect(ng); ng.connect(out); n.start(t, Math.random() * 0.8, 0.12);
    // little latch click
    const c = ctx.createBufferSource(); c.buffer = s.white;
    const hp = ctx.createBiquadFilter(); hp.type = 'bandpass'; hp.frequency.value = 2400; hp.Q.value = 1.6;
    const cg = ctx.createGain(); cg.gain.setValueAtTime(0.026, t + 0.055); cg.gain.exponentialRampToValueAtTime(0.0001, t + 0.09);
    c.connect(hp); hp.connect(cg); cg.connect(out); c.start(t + 0.055, Math.random() * 0.8, 0.06);
  }

  function clack(ctx, graph, t, strength, pan, second) {
    const out = makeOut(ctx, graph, pan, 0.14);
    // thud (low sine pitch drop)
    const o = ctx.createOscillator(); o.type = 'sine'; o.frequency.setValueAtTime(second ? 82 : 73, t); o.frequency.exponentialRampToValueAtTime(47, t + 0.085);
    const og = ctx.createGain(); og.gain.setValueAtTime(0.0001, t); og.gain.exponentialRampToValueAtTime(0.1 * strength, t + 0.004); og.gain.exponentialRampToValueAtTime(0.0001, t + 0.16);
    o.connect(og); og.connect(out); o.start(t); o.stop(t + 0.19);
    // track noise thump
    const n = ctx.createBufferSource(); n.buffer = s.white;
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = second ? 380 : 300; lp.Q.value = 0.5;
    const ng = ctx.createGain(); ng.gain.setValueAtTime(0.0001, t); ng.gain.exponentialRampToValueAtTime(0.075 * strength, t + 0.004); ng.gain.exponentialRampToValueAtTime(0.0001, t + 0.085);
    n.connect(lp); lp.connect(ng); ng.connect(out); n.start(t, Math.random() * 0.6, 0.14);
    // steel rail clink
    const c = ctx.createBufferSource(); c.buffer = s.white;
    const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 2300; bp.Q.value = 2.0;
    const cg = ctx.createGain(); cg.gain.setValueAtTime(0.0001, t); cg.gain.exponentialRampToValueAtTime(0.015 * strength, t + 0.002); cg.gain.exponentialRampToValueAtTime(0.0001, t + 0.04);
    c.connect(bp); bp.connect(cg); cg.connect(out); c.start(t, Math.random() * 0.6, 0.06);
  }
  function trainClack(ctx, graph, strength, pan) {
    const t = ctx.currentTime + 0.006;
    clack(ctx, graph, t, strength, pan, false);
    clack(ctx, graph, t + 0.108, strength * 0.72, pan, true);
  }

  function horn(ctx, graph, pan) {
    const base = ctx.currentTime + 0.03;
    const blast = (t0, dur, level) => {
      const out = makeOut(ctx, graph, pan, 0.3);
      const env = ctx.createGain();
      const peak = 0.06 * level;
      env.gain.setValueAtTime(0.0001, t0);
      env.gain.exponentialRampToValueAtTime(peak, t0 + 0.065);
      env.gain.setValueAtTime(peak, t0 + dur - 0.1);
      env.gain.exponentialRampToValueAtTime(0.0001, t0 + dur + 0.22);
      const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.Q.value = 1.0;
      lp.frequency.setValueAtTime(620, t0); lp.frequency.exponentialRampToValueAtTime(base === t0 ? 1450 : 1380, t0 + 0.13);
      lp.frequency.setValueAtTime(1400, t0 + Math.max(0.16, dur - 0.12)); lp.frequency.exponentialRampToValueAtTime(640, t0 + dur + 0.16);
      lp.connect(env); env.connect(out);
      // plaintive, reedy air-horn chord (C# minor voicing) with a slow beating
      const freqs = [277.18, 329.63, 415.30];
      const levels = [0.5, 0.44, 0.27];
      freqs.forEach((f, i) => {
        for (const det of [-4, 5]) {
          const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = f; o.detune.value = det + (i - 1) * 2;
          const g = ctx.createGain(); g.gain.value = levels[i] * 0.5;
          o.connect(g); g.connect(lp); o.start(t0); o.stop(t0 + dur + 0.3);
        }
      });
    };
    blast(base, 0.95, 1.0);
    blast(base + 1.24, 0.42, 0.92);
  }

  // called from the main loop while SFX are audible
  function update(ctx, graph, simTime, dt, env) {
    if (!env || !ctx || ctx.state !== 'running') return;
    ensure(ctx, graph);
    const now = ctx.currentTime;
    const moving = !!env.gateMoving;
    const dir = env.gateDir || 0;
    const gate = env.gate ?? 0;
    const wasSync = s.needsSync;

    if (wasSync) {
      s.needsSync = false;
      s.lastAlarmIdx = Math.floor(simTime / 0.48);
      s.prevMoving = moving; s.prevDir = dir; s.prevTrainActive = !!env.trainActive; s.prevFront = env.frontT ?? -99;
      s.prevGate = gate;
      s.hornDone = !!env.trainActive && (env.frontT ?? -99) > -5.0;
      s.clackTimer = 0.16; s.tickTimer = 0.1;
      s.trainGain.gain.setTargetAtTime(0, now, 0.05);
      s.motorGain.gain.setTargetAtTime(0, now, 0.05);
    }

    // ---- 1. crossing alarm: alternating metallic strikes, synced to lamps ----
    const aIdx = Math.floor(simTime / 0.48);
    if (aIdx !== s.lastAlarmIdx) {
      if (env.warn > 0.1) {
        alarmStrike(ctx, graph, aIdx, clamp(env.warn, 0, 1), aIdx % 2 === 0 ? -0.3 : 0.3);
        s.counts.alarm++;
      }
      s.lastAlarmIdx = aIdx;
    }

    // ---- 2. barrier motor + relay / end-stop clunk ----
    if (moving) {
      const targetF = dir < 0 ? 96 - 22 * gate : 76 + 18 * gate;
      s.mOsc[0].frequency.setTargetAtTime(targetF, now, 0.12);
      s.mOsc[1].frequency.setTargetAtTime(targetF * 2.02, now, 0.12);
      s.mOsc[2].frequency.setTargetAtTime(targetF * 0.5, now, 0.12);
      s.motorGain.gain.setTargetAtTime(0.85, now, 0.07);
      // soft ratchet ticks while the arm travels
      s.tickTimer -= dt;
      if (s.tickTimer <= 0) { s.tickTimer = 0.155; relayClick(ctx, graph, 0.05, 0.35); }
    } else {
      s.motorGain.gain.setTargetAtTime(0, now, 0.1);
      s.tickTimer = 0.08;
    }
    if (!wasSync) {
      if (moving && !s.prevMoving) { relayClick(ctx, graph, 0.0, 0.9); s.counts.relay++; }
      if (!moving && s.prevMoving) {
        if (s.prevDir < 0 && gate > 0.94) { gateClunk(ctx, graph, true); s.counts.clunks++; }
        else if (s.prevDir > 0 && gate < 0.06) { gateClunk(ctx, graph, false); s.counts.clunks++; }
      }
    }

    // ---- 3. train: air horn, rumble, bogie clacks ----
    const active = !!env.trainActive;
    const trainT = env.trainT ?? 0;
    const presence = active ? smoothstep(-14.9, -11.4, trainT) * (1 - smoothstep(11.4, 14.9, trainT)) : 0;
    const near = 1 - Math.min(1, Math.abs(trainT) / 10);
    const pan = clamp(env.trainPan ?? 0, -0.8, 0.8);

    if (active && !s.prevTrainActive) { s.hornDone = false; }
    if (!active && s.prevTrainActive) { s.hornDone = false; }
    if (active && !s.hornDone && s.prevFront < -5.2 && (env.frontT ?? -99) >= -5.2 && s.prevFront > -9.6) {
      horn(ctx, graph, pan);
      s.counts.horn++;
      s.hornDone = true;
    }

    s.trainGain.gain.setTargetAtTime(active ? presence * (0.033 + 0.032 * near) : 0, now, 0.16);
    if (s.trainPan) s.trainPan.pan.setTargetAtTime(pan, now, 0.12);

    if (active && presence > 0.12) {
      s.clackTimer -= dt;
      if (s.clackTimer <= 0) {
        s.clackTimer = 0.61;
        s.clackCount++;
        const cadence = 0.68 + 0.32 * Math.abs(Math.sin(s.clackCount * 1.7 + 0.5));
        const strength = presence * cadence * (0.8 + 0.2 * near);
        trainClack(ctx, graph, strength, pan);
        s.counts.clacks++;
      }
    } else {
      s.clackTimer = Math.min(s.clackTimer, 0.12);
    }

    // remember this frame's state (do not retrigger while inactive)
    s.prevMoving = moving; s.prevDir = dir; s.prevGate = gate;
    s.prevTrainActive = active; s.prevFront = env.frontT ?? -99;
  }

  function reset() { s.needsSync = true; s.hornDone = false; s.clackTimer = 0.16; }

  function counts() { return { ...s.counts }; }
  return { update, reset, counts, get ready() { return s.ready; } };
}
