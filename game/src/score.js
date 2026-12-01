// Scoring: pickups, chain multiplier, near-miss bonus, wave bonus.
// The multiplier applies to core pickups and near-miss awards only —
// mine kills and wave bonuses stay flat, so routing for cores stays the
// central decision. Pure data, no rendering here.
import { CONFIG, multiplierFor } from './config.js';

export function createScoreState() {
  return {
    score: 0,
    coresCollected: 0,
    chain: 0,
    chainTimer: 0, // s left before the chain expires
    bestChain: 0,
    wave: 1,
    waveCores: 0, // cores collected inside the current wave
    nearMisses: 0,
    minesKilled: 0,
    debrisBroken: 0,
  };
}

export function currentMultiplier(score) {
  return multiplierFor(score.chain);
}

// One core pickup. Returns the events the frame should show/sound.
export function applyPickup(score, x, y) {
  score.coresCollected += 1;
  score.waveCores += 1;
  score.chain += 1;
  score.chainTimer = CONFIG.chain.window;
  if (score.chain > score.bestChain) score.bestChain = score.chain;
  const mult = currentMultiplier(score);
  const value = CONFIG.cores.value * mult;
  score.score += value;
  const events = [{ type: 'pickup', x, y, value, mult, chain: score.chain }];
  if (score.waveCores >= CONFIG.wave.coresPerWave) {
    score.wave += 1;
    score.waveCores = 0;
    score.score += CONFIG.wave.bonus;
    events.push({ type: 'wave', wave: score.wave, bonus: CONFIG.wave.bonus });
  }
  return events;
}

export function applyNearMiss(score, x, y) {
  const mult = currentMultiplier(score);
  const value = CONFIG.mines.nearMissValue * mult;
  score.score += value;
  score.nearMisses += 1;
  return [{ type: 'nearmiss', x, y, value, mult }];
}

export function applyKill(score, x, y, heavy) {
  const value = CONFIG.mines.killValue;
  score.score += value;
  score.minesKilled += 1;
  return [{ type: 'kill', x, y, value, heavy }];
}

// Chain timer ticks down in real time; expiring resets the chain.
export function tickChain(score, dt) {
  if (score.chain > 0) {
    score.chainTimer -= dt;
    if (score.chainTimer <= 0) {
      score.chain = 0;
      score.chainTimer = 0;
    }
  }
}

// Fraction of the chain window left, for the draining HUD bar.
export function chainFraction(score) {
  if (score.chain <= 0) return 0;
  return Math.max(0, score.chainTimer / CONFIG.chain.window);
}
