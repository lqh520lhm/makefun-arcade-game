// Hazards: drifting mines, the armored heavy mine, and debris blocks.
// Spawning, drift and shape live here; collision resolution lives in
// world.js so the rules stay in one place.
import { CONFIG, mineSpawnInterval, mineSpeed, debrisTarget } from './config.js';

function edgeSpawn(rng, arena, margin) {
  // Mines arrive from a random arena edge, drifting inward.
  const side = rng.int(0, 3);
  if (side === 0) return { x: -margin, y: rng.range(40, arena.h - 40), vx: 1, vy: 0 };
  if (side === 1) return { x: arena.w + margin, y: rng.range(40, arena.h - 40), vx: -1, vy: 0 };
  if (side === 2) return { x: rng.range(40, arena.w - 40), y: -margin, vx: 0, vy: 1 };
  return { x: rng.range(40, arena.w - 40), y: arena.h + margin, vx: 0, vy: -1 };
}

export function spawnMine(world) {
  const { rng, arena } = world;
  const from = edgeSpawn(rng, arena, 30);
  const speed = mineSpeed(world.score.wave);
  const ang = rng.angle();
  const drift = 0.45; // blend edge-inward with a random drift so paths vary
  world.mines.push({
    kind: 'mine',
    x: from.x, y: from.y,
    vx: (from.vx * (1 - drift) + Math.cos(ang) * drift) * speed,
    vy: (from.vy * (1 - drift) + Math.sin(ang) * drift) * speed,
    r: CONFIG.mines.radius,
    rot: rng.angle(),
    spin: rng.range(-0.8, 0.8),
    skimmed: false, // near-miss paid once per mine
    born: world.time,
  });
}

export function spawnHeavy(world) {
  const { rng, arena } = world;
  const from = edgeSpawn(rng, arena, 40);
  const speed = CONFIG.heavy.speed;
  world.mines.push({
    kind: 'heavy',
    x: from.x, y: from.y,
    vx: from.vx * speed,
    vy: from.vy * speed,
    r: CONFIG.heavy.radius,
    hp: CONFIG.heavy.hp,
    maxHp: CONFIG.heavy.hp,
    rot: rng.angle(),
    spin: rng.range(-0.3, 0.3),
    skimmed: false,
    born: world.time,
  });
}

export function spawnDebris(world, x, y) {
  const { rng } = world;
  const ang = rng.angle();
  const sp = CONFIG.debris.driftSpeed * rng.range(0.5, 1.2);
  world.debris.push({
    x, y,
    vx: Math.cos(ang) * sp,
    vy: Math.sin(ang) * sp,
    r: CONFIG.debris.radius * rng.range(0.85, 1.15),
    rot: rng.angle(),
    spin: rng.range(-0.4, 0.4),
    w: rng.range(34, 52), // slab silhouette, slightly rectangular
    h: rng.range(26, 40),
  });
}

export function seedDebris(world) {
  const { rng, arena } = world;
  const n = debrisTarget(1);
  for (let i = 0; i < n; i++) {
    // Keep the opening lane clear: no debris near the start position.
    let x = 0;
    let y = 0;
    for (let tries = 0; tries < 12; tries++) {
      x = rng.range(90, arena.w - 90);
      y = rng.range(90, arena.h - 90);
      const dx = x - world.player.x;
      const dy = y - world.player.y;
      if (dx * dx + dy * dy > 220 * 220) break;
    }
    spawnDebris(world, x, y);
  }
}

// Per-tick hazard maintenance: spawn timers, drift, spin, culling.
export function stepHazards(world, dt) {
  const wave = world.score.wave;
  world.mineTimer -= dt;
  if (world.mineTimer <= 0) {
    world.mineTimer = mineSpawnInterval(wave);
    const live = world.mines.length;
    if (live < CONFIG.mines.maxLive) spawnMine(world);
  }
  if (wave % CONFIG.heavy.everyWave === 0 && !world.heavySpawnedWave.has(wave)) {
    world.heavySpawnedWave.add(wave);
    spawnHeavy(world);
  }
  const target = debrisTarget(wave);
  while (world.debris.length < target) {
    spawnDebris(world, world.rng.range(60, world.arena.w - 60), world.rng.range(60, world.arena.h - 60));
  }

  const drift = (e) => {
    e.x += e.vx * dt;
    e.y += e.vy * dt;
    e.rot += e.spin * dt;
    // Soft bounce off the arena walls so hazards stay in play.
    if (e.x < e.r) { e.x = e.r; e.vx = Math.abs(e.vx); }
    if (e.x > world.arena.w - e.r) { e.x = world.arena.w - e.r; e.vx = -Math.abs(e.vx); }
    if (e.y < e.r) { e.y = e.r; e.vy = Math.abs(e.vy); }
    if (e.y > world.arena.h - e.r) { e.y = world.arena.h - e.r; e.vy = -Math.abs(e.vy); }
  };
  for (const m of world.mines) drift(m);
  for (const d of world.debris) drift(d);
}
