// Entry point: game loop, state machine (title / play / pause / over),
// ?shot= screenshot staging, and window.__shotReady. Real play runs on
// requestAnimationFrame with a clamped dt; staged shots run the same
// simulation on a fixed tick and freeze.
import { CONFIG } from './config.js';
import { bindInput, readInput } from './input.js';
import { createWorld, startGame, stepWorld } from './world.js';
import { drawFrame } from './render.js';
import { stageShot } from './shots.js';
import { createAudio, unlockAudio, setMuted, playEvents } from './audio.js';

function boot() {
  const canvas = document.getElementById('game');
  const ctx = canvas.getContext('2d');
  const params = new URLSearchParams(window.location.search);
  const shot = params.get('shot');
  const seed = Number(params.get('seed') || CONFIG.shots.seed) || CONFIG.shots.seed;

  // Screenshot mode: stage the scene, draw once, signal readiness.
  if (shot) {
    const { info } = stageShot(ctx, shot, seed);
    window.__shotInfo = info;
    window.__shotReady = true;
    // Debug hook: ?debug=1 exposes the staged frame's facts in the DOM
    // so a headless run can report them (used by local verification only).
    if (params.get('debug') === '1') {
      const pre = document.createElement('pre');
      pre.id = 'shot-info';
      pre.textContent = JSON.stringify(info);
      document.body.appendChild(pre);
    }
    return;
  }

  // Live play.
  const input = bindInput(canvas);
  const audio = createAudio();
  let world = createWorld(seed);
  let last = performance.now();

  function frame(now) {
    const dt = Math.min(0.05, Math.max(0.001, (now - last) / 1000));
    last = now;
    const controls = readInput(input);

    if (controls.mutePressed) setMuted(audio, !audio.muted);

    if (world.status === 'title') {
      if (controls.startPressed) {
        unlockAudio(audio);
        startGame(world);
      }
    } else if (world.status === 'play') {
      if (controls.pausePressed) {
        world.status = 'pause';
      } else {
        unlockAudio(audio);
        const events = stepWorld(world, controls, dt);
        playEvents(audio, events);
      }
    } else if (world.status === 'pause') {
      if (controls.pausePressed || controls.startPressed) world.status = 'play';
      if (controls.restartPressed) world = createWorld(seed);
    } else if (world.status === 'over') {
      if (controls.restartPressed) world = createWorld(seed);
    }

    drawFrame(ctx, world);
    requestAnimationFrame(frame);
  }

  drawFrame(ctx, world);
  requestAnimationFrame(frame);
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', boot);
} else {
  boot();
}
