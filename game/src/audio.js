// Synthesized sound effects, WebAudio only — no audio files. All sounds
// are short oscillator/noise envelopes. Audio starts only after a user
// gesture (unlockAudio), and M toggles mute.
export function createAudio() {
  return { ctx: null, muted: false, master: null };
}

export function unlockAudio(handle) {
  if (handle.ctx) {
    if (handle.ctx.state === 'suspended') handle.ctx.resume();
    return;
  }
  try {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    handle.ctx = new Ctx();
    handle.master = handle.ctx.createGain();
    handle.master.gain.value = 0.35;
    handle.master.connect(handle.ctx.destination);
  } catch {
    handle.ctx = null;
  }
}

export function setMuted(handle, muted) {
  handle.muted = muted;
  if (handle.master) handle.master.gain.value = muted ? 0 : 0.35;
}

function tone(handle, freq, dur, type, vol, slideTo) {
  if (!handle.ctx || handle.muted) return;
  const t = handle.ctx.currentTime;
  const o = handle.ctx.createOscillator();
  const g = handle.ctx.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, t);
  if (slideTo) o.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t + dur);
  g.gain.setValueAtTime(vol, t);
  g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  o.connect(g);
  g.connect(handle.master);
  o.start(t);
  o.stop(t + dur + 0.02);
}

function noise(handle, dur, vol, filterFreq) {
  if (!handle.ctx || handle.muted) return;
  const t = handle.ctx.currentTime;
  const len = Math.max(1, Math.floor(handle.ctx.sampleRate * dur));
  const buf = handle.ctx.createBuffer(1, len, handle.ctx.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = handle.ctx.createBufferSource();
  src.buffer = buf;
  const f = handle.ctx.createBiquadFilter();
  f.type = 'lowpass';
  f.frequency.value = filterFreq;
  const g = handle.ctx.createGain();
  g.gain.setValueAtTime(vol, t);
  g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  src.connect(f);
  f.connect(g);
  g.connect(handle.master);
  src.start(t);
}

// One event -> one sound. The chain pitch rises with the multiplier so a
// hot streak is audible.
export function playEvents(handle, events) {
  if (!handle.ctx || handle.muted) return;
  for (const e of events) {
    if (e.type === 'pickup') {
      const base = 520 + (e.mult - 1) * 90 + Math.min(e.chain, 12) * 12;
      tone(handle, base, 0.12, 'sine', 0.5, base * 1.6);
    } else if (e.type === 'nearmiss') {
      noise(handle, 0.25, 0.35, 2600);
      tone(handle, 880, 0.18, 'triangle', 0.3, 1320);
    } else if (e.type === 'fire') {
      tone(handle, 980, 0.08, 'square', 0.16, 320);
    } else if (e.type === 'kill') {
      noise(handle, 0.35, 0.5, 900);
      tone(handle, 160, 0.3, 'sawtooth', 0.3, 40);
    } else if (e.type === 'break') {
      noise(handle, 0.2, 0.35, 1400);
    } else if (e.type === 'hit') {
      noise(handle, 0.5, 0.6, 500);
      tone(handle, 110, 0.45, 'sawtooth', 0.4, 30);
    } else if (e.type === 'wave') {
      tone(handle, 392, 0.16, 'triangle', 0.35);
      setTimeout(() => tone(handle, 587, 0.22, 'triangle', 0.35), 140);
    } else if (e.type === 'over') {
      tone(handle, 220, 0.5, 'triangle', 0.4, 110);
      tone(handle, 165, 0.7, 'triangle', 0.35, 82);
    }
  }
}
