// Screenshot staging: ?shot=<scene>&seed=7 replays the REAL simulation
// with a simple autopilot, freezes the frame, and draws it. No staged
// pixels — every element on screen passed through the same stepWorld the
// player plays. Staging never touches score or spawn logic.
import { CONFIG } from './config.js';
import { createWorld, startGame, stepWorld } from './world.js';
import { blankFrame } from './input.js';
import { drawFrame } from './render.js';
import { currentMultiplier } from './score.js';

const DT = 1 / 60;
const MAX_TICKS = 60 * 180; // 3 minutes of simulated play, worst case

function nearest(world, list) {
  const p = world.player;
  let best = null;
  let bestD = Infinity;
  for (const e of list) {
    const dx = e.x - p.x;
    const dy = e.y - p.y;
    const d = dx * dx + dy * dy;
    if (d < bestD) {
      bestD = d;
      best = e;
    }
  }
  return best;
}

// Autopilot: chase the nearest core, veer off mines that get close, and
// shoot the nearest regular mine in range. In kamikaze mode it steers
// INTO the nearest mine and never fires (used for the game-over shot).
// In skim mode it steers AT the nearest mine and veers off at the last
// moment, so near misses happen on purpose. `chainCap` (play shots only)
// makes the pilot cool off once the chain reaches the cap: it steers away
// from cores until the chain expires, so the multiplier stays stageable
// instead of racing to x5 before wave 2.
function autopilotFrame(world, mode, chainCap, noFire) {
  const p = world.player;
  const frame = blankFrame();
  const cooling = chainCap !== undefined && world.score.chain >= chainCap;
  const target = mode === 'kamikaze'
    ? nearest(world, world.mines)
    : mode === 'skim'
      ? (nearest(world, world.mines) || nearest(world, world.cores))
      : nearest(world, world.cores);
  if (!target) return frame;

  let dx;
  let dy;
  if (cooling) {
    // Steer to the arena corner farthest from the nearest core.
    const corners = [[70, 70], [1210, 70], [70, 650], [1210, 650]];
    let best = corners[0];
    let bestD = -1;
    const nc = nearest(world, world.cores);
    for (const c of corners) {
      const d = nc ? (c[0] - nc.x) ** 2 + (c[1] - nc.y) ** 2 : 0;
      if (d > bestD) {
        bestD = d;
        best = c;
      }
    }
    dx = best[0] - p.x;
    dy = best[1] - p.y;
  } else if (mode === 'skim') {
    // Steer at a waypoint 42 px to the side of the nearest mine, so the
    // closest approach lands inside the near-miss band (30–54 px centre
    // distance) without ever touching the hull.
    const m = nearest(world, world.mines);
    if (m) {
      const tx = m.x - p.x;
      const ty = m.y - p.y;
      const tl = Math.hypot(tx, ty) || 1;
      const px = -ty / tl;
      const py = tx / tl;
      // Pick the side that keeps the boat nearer the nearest core.
      const nc = nearest(world, world.cores);
      const side = nc ? Math.sign((nc.x - p.x) * px + (nc.y - p.y) * py) || 1 : 1;
      dx = m.x + px * 42 * side - p.x;
      dy = m.y + py * 42 * side - p.y;
    } else {
      const nc = nearest(world, world.cores);
      dx = nc ? nc.x - p.x : 0;
      dy = nc ? nc.y - p.y : 0;
    }
  } else {
    dx = target.x - p.x;
    dy = target.y - p.y;
  }
  const dl = Math.hypot(dx, dy) || 1;
  dx /= dl;
  dy /= dl;

  if (mode !== 'kamikaze') {
    // Radial push with a strong gain and quadratic falloff: at the band
    // edge the push is small, but it grows fast enough that the boat
    // skirts the hazard instead of closing the last few pixels into it.
    // Chase band 60 px (the boat still passes through the 30–54 px
    // near-miss window); skim keeps a 40 px last-ditch band; debris 80 px.
    const repel = (hx, hy, radius, gain) => {
      const mx = p.x - hx;
      const my = p.y - hy;
      const md = Math.hypot(mx, my);
      if (md < radius && md > 0.01) {
        const w = (radius - md) / radius;
        const f = w * w * gain;
        dx += (mx / md) * f;
        dy += (my / md) * f;
      }
    };
    for (const m of world.mines) repel(m.x, m.y, m.kind === 'heavy' ? 90 : (mode === 'skim' ? 40 : 60), 3.0);
    for (const d of world.debris) repel(d.x, d.y, 80, 3.0);
    if (cooling) for (const c of world.cores) repel(c.x, c.y, 140, 2.0);
    const nl = Math.hypot(dx, dy) || 1;
    dx /= nl;
    dy /= nl;
  }

  frame.up = dy < -0.25;
  frame.down = dy > 0.25;
  frame.left = dx < -0.25;
  frame.right = dx > 0.25;

  // Aim + fire at the nearest regular mine in range (never the heavy:
  // the late-game shot needs it alive). Skim mode holds fire — the mine
  // has to stay alive to be skimmed past.
  const shootable = world.mines.filter((m) => m.kind !== 'heavy');
  const prey = nearest(world, shootable);
  if (prey && mode === 'chase' && !noFire) {
    const pdx = prey.x - p.x;
    const pdy = prey.y - p.y;
    if (Math.hypot(pdx, pdy) < CONFIG.shots.autopilot.fireRange) {
      frame.aimX = prey.x;
      frame.aimY = prey.y;
      frame.fireHeld = true;
    } else {
      frame.aimX = target.x;
      frame.aimY = target.y;
    }
  } else {
    frame.aimX = target.x;
    frame.aimY = target.y;
  }
  return frame;
}

function hasFloater(world, prefix) {
  return world.floaters.some((f) => f.text.startsWith(prefix));
}

// A near-miss floater in the central play area (not overlapping the HUD):
// the play shot freezes on it, so it has to read at a glance.
function hasCentralFloater(world, prefix) {
  return world.floaters.some((f) => f.text.startsWith(prefix)
    && f.x > 200 && f.x < 1080 && f.y > 150 && f.y < 600);
}

function runUntil(world, mode, done, maxTicks, chainCap, noFire) {
  for (let t = 0; t < maxTicks; t++) {
    if (world.status !== 'play') break;
    stepWorld(world, autopilotFrame(world, mode, chainCap, noFire), DT);
    if (done(world)) return true;
  }
  return done(world);
}

// Stage one scene, draw it, and report what the frame shows. For the
// play/late scenes the autopilot must survive long enough to meet the
// conditions; if it dies first, retry with a fresh seed offset (up to 5
// tries) and keep the first run that meets them.
export function stageShot(ctx, shotId, seed) {
  if (shotId === 'title') {
    const world = createWorld(seed);
    drawFrame(ctx, world);
    return { world, info: { shot: shotId, seed, usedSeed: seed, score: 0, wave: 1, chain: 0 } };
  }

  const conditions = {
    // Play: chase to wave 2 at x3, then skim until a fresh NEAR MISS
    // floater is on screen (the boat banking past a mine toward a core).
    play: null,
    late: (w) => w.score.wave >= 6 && w.score.chain >= 12 && w.mines.some((m) => m.kind === 'heavy'),
    over: null,
  }[shotId] || (() => true);

  let world = null;
  let usedSeed = seed;
  let ok = false;
  for (let attempt = 0; attempt < 5 && !ok; attempt++) {
    usedSeed = seed + attempt * 1000;
    world = createWorld(usedSeed);
    startGame(world);
    if (shotId === 'play') {
      // Full health for the cover-style play shot: all 3 hull pips lit.
      // Chain capped at 7 while chasing so the multiplier sits at x3
      // when wave 2 lands instead of racing to x5.
      const reached = runUntil(world, 'chase',
        (w) => w.score.wave >= 2 && w.score.chain >= 6 && w.deaths === 0, 60 * 90, 7);
      ok = reached && world.status === 'play' && runUntil(world, 'skim',
        (w) => hasCentralFloater(w, 'NEAR MISS') && currentMultiplier(w.score) === 3 && w.deaths === 0, 60 * 20);
    } else if (shotId === 'over') {
      // Build a real run first (wave 2, 300+ points), then ram mines so
      // the game-over screen shows a run worth reading.
      const built = runUntil(world, 'chase',
        (w) => w.score.wave >= 2 && w.score.score >= 300, 60 * 90);
      ok = built && world.status === 'play' && runUntil(world, 'kamikaze',
        (w) => w.status === 'over', 60 * 60);
    } else {
      // Late: no firing, so mines pile up to the cap and the frame reads
      // as the dense wave-6 field it is supposed to be.
      ok = runUntil(world, 'chase', conditions, MAX_TICKS, undefined, true);
    }
  }

  drawFrame(ctx, world);
  const info = {
    shot: shotId,
    seed,
    usedSeed,
    metConditions: ok,
    score: world.score.score,
    wave: world.score.wave,
    chain: world.score.chain,
    mult: currentMultiplier(world.score),
    cores: world.score.coresCollected,
    bestChain: world.score.bestChain,
    nearMisses: world.score.nearMisses,
    mines: world.mines.length,
    heavyAlive: world.mines.some((m) => m.kind === 'heavy'),
    status: world.status,
  };
  return { world, info };
}
