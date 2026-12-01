// The world: one state object, one step function. All rules meet here —
// spawning, movement, bullets, hazards, collisions, game-over. The
// simulation is fully deterministic for a fixed seed: no wall clock, no
// Math.random(), only the seeded RNG.
import { CONFIG, waveOf } from './config.js';
import { createRng } from './random.js';
import { createPlayer, stepPlayer, stepBullets } from './player.js';
import { stepHazards, seedDebris, spawnMine } from './enemies.js';
import { createScoreState, tickChain } from './score.js';

export function createWorld(seed) {
  const rng = createRng(seed);
  const arena = { w: CONFIG.arena.w, h: CONFIG.arena.h };
  const world = {
    seed,
    rng,
    arena,
    time: 0,
    status: 'title', // title | play | pause | over
    player: createPlayer(arena.w / 2, arena.h - 120),
    cores: [],
    mines: [],
    debris: [],
    bullets: [],
    floaters: [], // {x, y, text, color, life, maxLife}
    score: createScoreState(),
    coreTimer: 0,
    mineTimer: 2.0, // first mine arrives a beat after the start
    heavySpawnedWave: new Set(),
    deaths: 0,
    overReason: '',
  };
  // Opening: 3 cores pre-placed, the first straight ahead in a clear lane
  // so the player learns the loop in the first second.
  const px = world.player.x;
  const py = world.player.y;
  world.cores.push(
    { x: px, y: py - 200, r: CONFIG.cores.radius, phase: 0, born: 0 },
    { x: px - 180, y: py - 260, r: CONFIG.cores.radius, phase: 1.4, born: 0 },
    { x: px + 200, y: py - 300, r: CONFIG.cores.radius, phase: 2.6, born: 0 },
  );
  seedDebris(world);
  return world;
}

export function startGame(world) {
  world.status = 'play';
}

export function restartWorld(seed) {
  return createWorld(seed);
}

function addFloater(world, x, y, text, color) {
  world.floaters.push({ x, y, text, color, life: 1.1, maxLife: 1.1 });
}

// Ambient core spawns, capped so the screen never floods.
function spawnCores(world, dt) {
  world.coreTimer -= dt;
  if (world.coreTimer > 0) return;
  world.coreTimer = CONFIG.cores.spawnInterval;
  if (world.cores.length >= CONFIG.cores.maxLoose) return;
  const { rng, arena } = world;
  world.cores.push({
    x: rng.range(50, arena.w - 50),
    y: rng.range(50, arena.h - 50),
    r: CONFIG.cores.radius,
    phase: rng.range(0, Math.PI * 2),
    born: world.time,
  });
}

// A hit costs one life. The boat gets a shield and the hazards around it
// are cleared so the respawn is survivable.
function hitPlayer(world, what) {
  const p = world.player;
  if (p.invincible > 0 || !p.alive) return [];
  const s = world.score;
  s.chain = 0;
  s.chainTimer = 0;
  p.invincible = CONFIG.player.invincibleTime;
  p.x = world.arena.w / 2;
  p.y = world.arena.h - 120;
  p.vx = 0;
  p.vy = 0;
  // Clear hazards inside the safe radius so the respawn is fair.
  const clear = CONFIG.player.safeClearance;
  world.mines = world.mines.filter((m) => {
    const dx = m.x - p.x;
    const dy = m.y - p.y;
    return dx * dx + dy * dy > clear * clear;
  });
  world.deaths += 1;
  const livesLeft = CONFIG.player.lives - world.deaths;
  const events = [{ type: 'hit', x: p.x, y: p.y, what, livesLeft }];
  if (world.deaths >= CONFIG.player.lives) {
    p.alive = false;
    world.status = 'over';
    world.overReason = what;
    events.push({ type: 'over', reason: what });
  }
  return events;
}

// One simulation tick. Returns the events of this tick for sound + floaters.
export function stepWorld(world, input, dt) {
  if (world.status !== 'play') return [];
  world.time += dt;
  const events = [];

  spawnCores(world, dt);
  stepHazards(world, dt);
  events.push(...stepPlayer(world, input, dt));
  events.push(...stepBullets(world, dt));
  tickChain(world.score, dt);

  // Hazard collisions: mines and debris both cost a life.
  const p = world.player;
  if (p.alive && p.invincible <= 0) {
    for (const m of world.mines) {
      const dx = m.x - p.x;
      const dy = m.y - p.y;
      const rr = m.r + p.r - 2;
      if (dx * dx + dy * dy < rr * rr) {
        events.push(...hitPlayer(world, m.kind === 'heavy' ? 'heavy mine' : 'mine'));
        break;
      }
    }
  }
  if (p.alive && p.invincible <= 0) {
    for (const d of world.debris) {
      const dx = d.x - p.x;
      const dy = d.y - p.y;
      const rr = d.r * 0.8 + p.r - 2;
      if (dx * dx + dy * dy < rr * rr) {
        events.push(...hitPlayer(world, 'debris'));
        break;
      }
    }
  }

  // Floaters from scoring events, then age them out.
  for (const e of events) {
    if (e.type === 'pickup') addFloater(world, e.x, e.y - 14, `+${e.value}`, e.mult > 1 ? '#7df9ff' : '#ffd166');
    if (e.type === 'nearmiss') addFloater(world, e.x, e.y - 20, `NEAR MISS +${e.value}`, '#ff9f43');
    if (e.type === 'kill') addFloater(world, e.x, e.y - 16, e.heavy ? `HEAVY DOWN +${e.value}` : `+${e.value}`, '#ff6b6b');
    if (e.type === 'wave') addFloater(world, world.arena.w / 2, 120, `WAVE ${e.wave}  +${e.bonus}`, '#7CFC9A');
    if (e.type === 'hit') addFloater(world, e.x, e.y - 30, 'HULL HIT', '#ff4757');
  }
  for (let i = world.floaters.length - 1; i >= 0; i--) {
    const f = world.floaters[i];
    f.life -= dt;
    f.y -= 28 * dt;
    if (f.life <= 0) world.floaters.splice(i, 1);
  }

  return events;
}

// Wave number derived from collected cores (single source of truth for
// the HUD and the spawners).
export function currentWave(world) {
  return waveOf(world.score.coresCollected);
}
