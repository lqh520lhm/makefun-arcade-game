// Star Salvage — all tuning numbers live here. Change balance by editing
// this file only; every other module reads from CONFIG.
export const CONFIG = {
  arena: { w: 1280, h: 720 },

  player: {
    radius: 16,
    speed: 260, // px/s
    fireCooldown: 0.25, // s between shots
    bulletSpeed: 520,
    bulletRange: 460,
    bulletRadius: 4,
    lives: 3,
    invincibleTime: 1.4, // s of shield after a hit
    safeClearance: 160, // px of hazard-free space around the boat after a hit
  },

  cores: {
    radius: 10,
    value: 10,
    spawnInterval: 1.2, // s between ambient spawns
    maxLoose: 6, // stop ambient spawning while this many lie uncollected
    startCount: 3, // pre-placed at game start, first one in a clear lane
    firstLaneY: 360,
  },

  mines: {
    radius: 14,
    spawnInterval: 3.0, // s at wave 1
    spawnStep: 0.2, // s faster per wave after the first
    spawnFloor: 1.5,
    speed: 55, // px/s at wave 1
    speedStep: 9, // px/s per wave
    speedCap: 110,
    maxLive: 10,
    killValue: 15, // flat, no multiplier
    nearMissClearance: 24, // hull-edge px: closer than this without touching
    nearMissValue: 25, // x multiplier
  },

  heavy: {
    radius: 26,
    hp: 4,
    speed: 35,
    coreBurst: 3, // cores released when destroyed
    everyWave: 5, // one heavy per 5th wave
  },

  debris: {
    radius: 22,
    startCount: 4,
    perWave: 1,
    maxCount: 10,
    driftSpeed: 18,
    coreBurst: 2, // cores released when shot apart
  },

  chain: {
    window: 3.5, // s between pickups to keep the chain alive
    // chain length -> multiplier
    steps: [
      { at: 3, mult: 2 },
      { at: 6, mult: 3 },
      { at: 9, mult: 4 },
      { at: 12, mult: 5 },
    ],
    maxMult: 5,
  },

  wave: {
    coresPerWave: 20, // pickups to advance one wave
    bonus: 100, // flat bonus on wave completion
  },

  shots: {
    seed: 7,
    // autopilot steering (only used by ?shot= scenes, never in real play)
    autopilot: { avoidRadius: 90, fireRange: 320 },
  },
};

export function waveOf(coresCollected) {
  return Math.floor(coresCollected / CONFIG.wave.coresPerWave) + 1;
}

export function multiplierFor(chain) {
  let mult = 1;
  for (const step of CONFIG.chain.steps) {
    if (chain >= step.at) mult = step.mult;
  }
  return mult;
}

export function mineSpawnInterval(wave) {
  return Math.max(
    CONFIG.mines.spawnFloor,
    CONFIG.mines.spawnInterval - CONFIG.mines.spawnStep * (wave - 1),
  );
}

export function mineSpeed(wave) {
  return Math.min(
    CONFIG.mines.speedCap,
    CONFIG.mines.speed + CONFIG.mines.speedStep * (wave - 1),
  );
}

export function debrisTarget(wave) {
  return Math.min(
    CONFIG.debris.maxCount,
    CONFIG.debris.startCount + CONFIG.debris.perWave * (wave - 1),
  );
}
