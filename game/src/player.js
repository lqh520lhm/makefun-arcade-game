// The salvage boat "Rivet": movement, aiming, firing, and the two
// proximity rules that make the game — picking up cores and skimming
// mines. Collision with a hazard costs a life; that is resolved in
// world.js, which owns the shared state.
import { CONFIG } from './config.js';
import { applyPickup, applyNearMiss, applyKill } from './score.js';

export function createPlayer(x, y) {
  return {
    x, y,
    vx: 0, vy: 0,
    r: CONFIG.player.radius,
    angle: -Math.PI / 2, // facing up at spawn
    fireTimer: 0,
    invincible: 0, // s of shield left
    alive: true,
  };
}

export function stepPlayer(world, input, dt) {
  const p = world.player;
  const events = [];
  if (!p.alive) return events;

  // Movement: WASD / arrows, normalized diagonal, clamped to the arena.
  let mx = (input.right ? 1 : 0) - (input.left ? 1 : 0);
  let my = (input.down ? 1 : 0) - (input.up ? 1 : 0);
  const len = Math.hypot(mx, my);
  if (len > 0) {
    mx /= len;
    my /= len;
    p.vx = mx * CONFIG.player.speed;
    p.vy = my * CONFIG.player.speed;
  } else {
    p.vx = 0;
    p.vy = 0;
  }
  p.x = Math.max(p.r, Math.min(world.arena.w - p.r, p.x + p.vx * dt));
  p.y = Math.max(p.r, Math.min(world.arena.h - p.r, p.y + p.vy * dt));

  // Aim at the mouse; the boat's nose follows the aim.
  const dx = input.aimX - p.x;
  const dy = input.aimY - p.y;
  if (dx * dx + dy * dy > 4) p.angle = Math.atan2(dy, dx);

  // Fire: click or Space, 0.25 s cooldown, bullets fly straight.
  p.fireTimer -= dt;
  if ((input.fireHeld || input.firePressed) && p.fireTimer <= 0) {
    p.fireTimer = CONFIG.player.fireCooldown;
    world.bullets.push({
      x: p.x + Math.cos(p.angle) * (p.r + 6),
      y: p.y + Math.sin(p.angle) * (p.r + 6),
      vx: Math.cos(p.angle) * CONFIG.player.bulletSpeed,
      vy: Math.sin(p.angle) * CONFIG.player.bulletSpeed,
      r: CONFIG.player.bulletRadius,
      travelled: 0,
    });
    events.push({ type: 'fire', x: p.x, y: p.y });
  }

  if (p.invincible > 0) p.invincible -= dt;

  // Pick up cores: touching one banks it and feeds the chain.
  for (let i = world.cores.length - 1; i >= 0; i--) {
    const c = world.cores[i];
    const ddx = c.x - p.x;
    const ddy = c.y - p.y;
    const rr = p.r + c.r;
    if (ddx * ddx + ddy * ddy < rr * rr) {
      world.cores.splice(i, 1);
      events.push(...applyPickup(world.score, c.x, c.y));
    }
  }

  // Near miss: hull-edge clearance under 24 px, no touch, once per mine.
  // The gap is measured edge to edge, so it reads as a real close shave.
  for (const m of world.mines) {
    if (m.skimmed) continue;
    const ddx = m.x - p.x;
    const ddy = m.y - p.y;
    const dist = Math.hypot(ddx, ddy);
    const clearance = dist - p.r - m.r;
    if (clearance > 0 && clearance < CONFIG.mines.nearMissClearance) {
      m.skimmed = true;
      events.push(...applyNearMiss(world.score, m.x, m.y));
    }
  }

  return events;
}

// Bullet flight + hits. A bullet that hits a mine or debris destroys it;
// debris shatters into 2 cores, a heavy mine into 3.
export function stepBullets(world, dt) {
  const events = [];
  for (let i = world.bullets.length - 1; i >= 0; i--) {
    const b = world.bullets[i];
    b.x += b.vx * dt;
    b.y += b.vy * dt;
    b.travelled += CONFIG.player.bulletSpeed * dt;
    let dead = b.travelled > CONFIG.player.bulletRange
      || b.x < 0 || b.x > world.arena.w || b.y < 0 || b.y > world.arena.h;

    if (!dead) {
      for (let j = world.mines.length - 1; j >= 0; j--) {
        const m = world.mines[j];
        const ddx = m.x - b.x;
        const ddy = m.y - b.y;
        const rr = m.r + b.r;
        if (ddx * ddx + ddy * ddy < rr * rr) {
          dead = true;
          if (m.kind === 'heavy') {
            m.hp -= 1;
            events.push({ type: 'hit', x: b.x, y: b.y, hp: m.hp });
            if (m.hp <= 0) {
              world.mines.splice(j, 1);
              burstCores(world, m.x, m.y, CONFIG.heavy.coreBurst);
              events.push(...applyKill(world.score, m.x, m.y, true));
            }
          } else {
            world.mines.splice(j, 1);
            events.push(...applyKill(world.score, m.x, m.y, false));
          }
          break;
        }
      }
    }
    if (!dead) {
      for (let j = world.debris.length - 1; j >= 0; j--) {
        const d = world.debris[j];
        const ddx = d.x - b.x;
        const ddy = d.y - b.y;
        const rr = d.r + b.r;
        if (ddx * ddx + ddy * ddy < rr * rr) {
          dead = true;
          world.debris.splice(j, 1);
          world.score.debrisBroken += 1;
          burstCores(world, d.x, d.y, CONFIG.debris.coreBurst);
          events.push({ type: 'break', x: d.x, y: d.y });
          break;
        }
      }
    }
    if (dead) world.bullets.splice(i, 1);
  }
  return events;
}

function burstCores(world, x, y, n) {
  for (let i = 0; i < n; i++) {
    const a = world.rng.angle();
    const d = world.rng.range(14, 34);
    world.cores.push({
      x: Math.max(16, Math.min(world.arena.w - 16, x + Math.cos(a) * d)),
      y: Math.max(16, Math.min(world.arena.h - 16, y + Math.sin(a) * d)),
      r: CONFIG.cores.radius,
      phase: world.rng.range(0, Math.PI * 2),
      born: world.time,
    });
  }
}
