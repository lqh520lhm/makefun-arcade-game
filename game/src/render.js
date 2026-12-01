// All drawing: the arena, the boat, hazards, cores, bullets, floaters,
// and the HUD. Flat vector shapes with neon strokes on a deep-space
// field; amber = collectible, red = danger, cyan = the player. Nothing
// here touches game state — it only reads it.
import { CONFIG } from './config.js';
import { currentMultiplier, chainFraction } from './score.js';

const W = 1280;
const H = 720;

function starfield(ctx, seed) {
  // Deterministic stars from a tiny hash, no RNG state needed.
  ctx.save();
  for (let i = 0; i < 130; i++) {
    const h = (Math.sin(i * 127.1 + seed * 311.7) * 43758.5453) % 1;
    const x = Math.abs(h) * W;
    const y = Math.abs(Math.sin(i * 269.5 + seed * 71.3)) * H;
    const a = 0.25 + Math.abs(Math.sin(i * 13.7)) * 0.5;
    const r = 0.6 + Math.abs(Math.sin(i * 7.3)) * 1.1;
    ctx.globalAlpha = a;
    ctx.fillStyle = '#cfe8ff';
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawBackground(ctx, world) {
  const g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, '#0a0e1f');
  g.addColorStop(0.55, '#0b1024');
  g.addColorStop(1, '#0a0e1a');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);
  starfield(ctx, world.seed);
  // Faint salvage-field grid so motion reads at a glance.
  ctx.strokeStyle = 'rgba(90,140,255,0.05)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let x = 80; x < W; x += 160) {
    ctx.moveTo(x, 0);
    ctx.lineTo(x, H);
  }
  for (let y = 80; y < H; y += 160) {
    ctx.moveTo(0, y);
    ctx.lineTo(W, y);
  }
  ctx.stroke();
}

function drawCore(ctx, c, time) {
  const pulse = 1 + Math.sin(time * 3 + c.phase) * 0.12;
  const r = c.r * pulse;
  ctx.save();
  ctx.translate(c.x, c.y);
  ctx.shadowColor = '#ffb020';
  ctx.shadowBlur = 14;
  ctx.fillStyle = '#ffb020';
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.shadowBlur = 0;
  ctx.fillStyle = '#ffe9a8';
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.45, 0, Math.PI * 2);
  ctx.fill();
  // Hex ring so cores read as salvage, not dots.
  ctx.strokeStyle = 'rgba(255,176,32,0.85)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + c.phase * 0.2;
    const px = Math.cos(a) * (r + 5);
    const py = Math.sin(a) * (r + 5);
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.stroke();
  ctx.restore();
}

function drawMine(ctx, m) {
  ctx.save();
  ctx.translate(m.x, m.y);
  ctx.rotate(m.rot);
  const heavy = m.kind === 'heavy';
  const r = m.r;
  ctx.shadowColor = '#ff3b30';
  ctx.shadowBlur = heavy ? 22 : 14;
  // Spiked body.
  ctx.fillStyle = heavy ? '#7a1010' : '#3d0d0d';
  ctx.strokeStyle = '#ff3b30';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  const spikes = heavy ? 10 : 8;
  for (let i = 0; i < spikes * 2; i++) {
    const a = (i / (spikes * 2)) * Math.PI * 2;
    const rr = i % 2 === 0 ? r + 7 : r * 0.72;
    const px = Math.cos(a) * rr;
    const py = Math.sin(a) * rr;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.shadowBlur = 0;
  ctx.fillStyle = '#ff3b30';
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.55, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#ffd2d0';
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.2, 0, Math.PI * 2);
  ctx.fill();
  if (heavy) {
    // Four armor segments: visible HP, one per hit.
    ctx.strokeStyle = '#ffb020';
    ctx.lineWidth = 4;
    for (let i = 0; i < m.maxHp; i++) {
      const a0 = (i / m.maxHp) * Math.PI * 2;
      const a1 = a0 + (Math.PI * 2) / m.maxHp - 0.25;
      ctx.beginPath();
      ctx.arc(0, 0, r + 13, a0, a1);
      ctx.strokeStyle = i < m.hp ? '#ffb020' : 'rgba(255,176,32,0.25)';
      ctx.stroke();
    }
  }
  ctx.restore();
}

function drawDebris(ctx, d) {
  ctx.save();
  ctx.translate(d.x, d.y);
  ctx.rotate(d.rot);
  ctx.fillStyle = '#2b3245';
  ctx.strokeStyle = '#8b98b8';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.rect(-d.w / 2, -d.h / 2, d.w, d.h);
  ctx.fill();
  ctx.stroke();
  // Torn plate lines and a rivet, so it reads as wreckage.
  ctx.strokeStyle = 'rgba(139,152,184,0.6)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(-d.w / 2 + 6, -d.h / 2 + 8);
  ctx.lineTo(d.w / 2 - 10, d.h / 2 - 6);
  ctx.moveTo(-d.w / 2 + 12, d.h / 2 - 4);
  ctx.lineTo(d.w / 2 - 6, -d.h / 2 + 10);
  ctx.stroke();
  ctx.fillStyle = '#c8d2e8';
  ctx.beginPath();
  ctx.arc(-d.w / 4, -d.h / 4, 2, 0, Math.PI * 2);
  ctx.arc(d.w / 4, d.h / 4, 2, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawPlayer(ctx, p, time) {
  ctx.save();
  ctx.translate(p.x, p.y);
  // Twin wake behind the boat.
  ctx.strokeStyle = 'rgba(53,224,255,0.35)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  const bx = -Math.cos(p.angle);
  const by = -Math.sin(p.angle);
  ctx.moveTo(bx * 18 - by * 8, by * 18 + bx * 8);
  ctx.lineTo(bx * 44 - by * 14, by * 44 + bx * 14);
  ctx.moveTo(bx * 18 + by * 8, by * 18 - bx * 8);
  ctx.lineTo(bx * 44 + by * 14, by * 44 - bx * 14);
  ctx.stroke();
  ctx.rotate(p.angle);
  const shield = p.invincible > 0;
  if (shield) {
    ctx.globalAlpha = 0.5 + Math.sin(time * 18) * 0.25;
    ctx.strokeStyle = '#7df9ff';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(0, 0, p.r + 10, 0, Math.PI * 2);
    ctx.stroke();
    ctx.globalAlpha = 1;
  }
  // Workboat silhouette: blunt bow, offset crane, neon hull.
  ctx.shadowColor = '#35e0ff';
  ctx.shadowBlur = 14;
  ctx.fillStyle = '#0e3a4a';
  ctx.strokeStyle = '#35e0ff';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(p.r + 6, 0);
  ctx.lineTo(p.r * 0.2, -p.r * 0.85);
  ctx.lineTo(-p.r * 0.8, -p.r * 0.7);
  ctx.lineTo(-p.r, 0);
  ctx.lineTo(-p.r * 0.8, p.r * 0.7);
  ctx.lineTo(p.r * 0.2, p.r * 0.85);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.shadowBlur = 0;
  // Crane arm on the port side.
  ctx.strokeStyle = '#ffb020';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(-4, -6);
  ctx.lineTo(-16, -16);
  ctx.lineTo(-20, -8);
  ctx.stroke();
  // Cockpit.
  ctx.fillStyle = '#bff6ff';
  ctx.beginPath();
  ctx.arc(4, 0, 5, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawBullets(ctx, bullets) {
  ctx.save();
  ctx.strokeStyle = '#fff3b0';
  ctx.shadowColor = '#ffe66d';
  ctx.shadowBlur = 8;
  ctx.lineWidth = 3;
  ctx.lineCap = 'round';
  for (const b of bullets) {
    ctx.beginPath();
    ctx.moveTo(b.x - b.vx * 0.016, b.y - b.vy * 0.016);
    ctx.lineTo(b.x, b.y);
    ctx.stroke();
  }
  ctx.restore();
}

function drawFloaters(ctx, floaters) {
  ctx.save();
  ctx.textAlign = 'center';
  ctx.font = 'bold 20px "Segoe UI", system-ui, sans-serif';
  for (const f of floaters) {
    ctx.globalAlpha = Math.max(0, f.life / f.maxLife);
    ctx.lineWidth = 4;
    ctx.strokeStyle = 'rgba(4,8,20,0.9)';
    ctx.strokeText(f.text, f.x, f.y);
    ctx.fillStyle = f.color;
    ctx.fillText(f.text, f.x, f.y);
  }
  ctx.restore();
}

function hullPips(ctx, lives, maxLives) {
  for (let i = 0; i < maxLives; i++) {
    const x = 36 + i * 34;
    const y = 34;
    ctx.save();
    ctx.translate(x, y);
    ctx.fillStyle = i < lives ? '#35e0ff' : 'rgba(53,224,255,0.18)';
    ctx.strokeStyle = '#35e0ff';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(12, 0);
    ctx.lineTo(2, -8);
    ctx.lineTo(-9, -6);
    ctx.lineTo(-11, 0);
    ctx.lineTo(-9, 6);
    ctx.lineTo(2, 8);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }
  ctx.fillStyle = '#9fd8e8';
  ctx.font = 'bold 15px "Segoe UI", system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('HULL', 30, 62);
}

function drawHud(ctx, world) {
  const s = world.score;
  const mult = currentMultiplier(s);
  const lives = CONFIG.player.lives - world.deaths;
  ctx.save();
  // Top center: score + multiplier + chain bar.
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 34px "Segoe UI", system-ui, sans-serif';
  ctx.lineWidth = 5;
  ctx.strokeStyle = 'rgba(4,8,20,0.85)';
  ctx.strokeText(String(s.score).padStart(6, '0'), W / 2, 40);
  ctx.fillText(String(s.score).padStart(6, '0'), W / 2, 40);
  ctx.font = 'bold 18px "Segoe UI", system-ui, sans-serif';
  if (mult > 1) {
    ctx.fillStyle = '#7df9ff';
    ctx.fillText(`CHAIN ${s.chain} · x${mult}`, W / 2, 66);
  } else if (s.chain > 0) {
    ctx.fillStyle = '#9fd8e8';
    ctx.fillText(`CHAIN ${s.chain}`, W / 2, 66);
  }
  if (s.chain > 0) {
    const frac = chainFraction(s);
    ctx.fillStyle = 'rgba(125,249,255,0.25)';
    ctx.fillRect(W / 2 - 70, 74, 140, 6);
    ctx.fillStyle = '#7df9ff';
    ctx.fillRect(W / 2 - 70, 74, 140 * frac, 6);
  }
  // Top left: hull pips.
  hullPips(ctx, Math.max(0, lives), CONFIG.player.lives);
  // Top right: wave + in-wave progress.
  ctx.textAlign = 'right';
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 22px "Segoe UI", system-ui, sans-serif';
  ctx.fillText(`WAVE ${s.wave}`, W - 30, 40);
  ctx.fillStyle = '#9fd8e8';
  ctx.font = 'bold 15px "Segoe UI", system-ui, sans-serif';
  ctx.fillText(`${s.waveCores}/${CONFIG.wave.coresPerWave} CORES`, W - 30, 62);
  // Bottom left: chain timer label; bottom right: hints.
  ctx.textAlign = 'left';
  ctx.fillStyle = 'rgba(159,216,232,0.85)';
  ctx.font = '15px "Segoe UI", system-ui, sans-serif';
  ctx.fillText('WASD move · mouse aim · click / SPACE fire · P pause · M mute', 24, H - 18);
  ctx.textAlign = 'right';
  ctx.fillText('Skim mines for bonus — don\'t touch them', W - 24, H - 18);
  ctx.restore();
}

function panel(ctx, x, y, w, h) {
  ctx.save();
  ctx.fillStyle = 'rgba(6,12,28,0.82)';
  ctx.strokeStyle = 'rgba(53,224,255,0.55)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.rect(x, y, w, h);
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}

function drawTitle(ctx, world) {
  ctx.save();
  ctx.fillStyle = 'rgba(4,8,20,0.55)';
  ctx.fillRect(0, 0, W, H);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#35e0ff';
  ctx.font = 'bold 64px "Segoe UI", system-ui, sans-serif';
  ctx.shadowColor = '#35e0ff';
  ctx.shadowBlur = 26;
  ctx.fillText('STAR SALVAGE', W / 2, 190);
  ctx.shadowBlur = 0;
  ctx.fillStyle = '#ffb020';
  ctx.font = 'bold 26px "Segoe UI", system-ui, sans-serif';
  ctx.fillText('— 星骸打捞 —', W / 2, 232);
  ctx.fillStyle = '#ffffff';
  ctx.font = '20px "Segoe UI", system-ui, sans-serif';
  ctx.fillText('Collect cores. Skim mines to score. Don\'t touch anything red.', W / 2, 300);
  // The boat, big, beside the one instruction.
  const demo = { x: W / 2, y: 390, r: 30, angle: -Math.PI / 2, invincible: 0 };
  drawPlayer(ctx, demo, world.time);
  ctx.fillStyle = '#9fd8e8';
  ctx.font = '17px "Segoe UI", system-ui, sans-serif';
  ctx.fillText('WASD / arrows — fly   ·   mouse — aim   ·   click / SPACE — fire', W / 2, 470);
  ctx.fillText('P — pause   ·   R — restart   ·   M — mute', W / 2, 498);
  hullPips(ctx, 3, 3);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 24px "Segoe UI", system-ui, sans-serif';
  ctx.fillText('ENTER or CLICK to launch', W / 2, 590);
  ctx.restore();
}

function drawPause(ctx) {
  ctx.save();
  ctx.fillStyle = 'rgba(4,8,20,0.6)';
  ctx.fillRect(0, 0, W, H);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 48px "Segoe UI", system-ui, sans-serif';
  ctx.fillText('PAUSED', W / 2, 340);
  ctx.font = '20px "Segoe UI", system-ui, sans-serif';
  ctx.fillStyle = '#9fd8e8';
  ctx.fillText('Press P to resume · R to restart', W / 2, 390);
  ctx.restore();
}

function drawOver(ctx, world) {
  const s = world.score;
  ctx.save();
  ctx.fillStyle = 'rgba(4,8,20,0.62)';
  ctx.fillRect(0, 0, W, H);
  panel(ctx, W / 2 - 320, 130, 640, 420);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ff4757';
  ctx.font = 'bold 58px "Segoe UI", system-ui, sans-serif';
  ctx.shadowColor = '#ff4757';
  ctx.shadowBlur = 22;
  ctx.fillText('GAME OVER', W / 2, 215);
  ctx.shadowBlur = 0;
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 22px "Segoe UI", system-ui, sans-serif';
  ctx.fillText('FINAL SCORE', W / 2, 275);
  ctx.font = 'bold 56px "Segoe UI", system-ui, sans-serif';
  ctx.fillText(String(s.score), W / 2, 340);
  ctx.fillStyle = '#9fd8e8';
  ctx.font = '20px "Segoe UI", system-ui, sans-serif';
  ctx.fillText(`Wave reached: ${s.wave}      Cores salvaged: ${s.coresCollected}`, W / 2, 392);
  ctx.fillText(`Best chain: ${s.bestChain} cores      Near misses: ${s.nearMisses}      Mines destroyed: ${s.minesKilled}`, W / 2, 424);
  ctx.fillStyle = '#ff9f43';
  ctx.font = '18px "Segoe UI", system-ui, sans-serif';
  ctx.fillText(`Lost to: ${world.overReason}`, W / 2, 462);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 24px "Segoe UI", system-ui, sans-serif';
  ctx.fillText('Press R — salvage again', W / 2, 516);
  ctx.restore();
}

// One frame: background, entities, floaters, HUD, then the state overlay.
export function drawFrame(ctx, world) {
  drawBackground(ctx, world);
  for (const c of world.cores) drawCore(ctx, c, world.time);
  for (const d of world.debris) drawDebris(ctx, d);
  for (const m of world.mines) drawMine(ctx, m);
  drawBullets(ctx, world.bullets);
  // On the title screen the demo boat in drawTitle is the boat; the real
  // player stays hidden so it never overlaps the launch prompt.
  if (world.player.alive && world.status !== 'title') drawPlayer(ctx, world.player, world.time);
  drawFloaters(ctx, world.floaters);
  if (world.status === 'title') {
    drawTitle(ctx, world);
  } else if (world.status === 'pause') {
    drawHud(ctx, world);
    drawPause(ctx);
  } else if (world.status === 'over') {
    drawHud(ctx, world);
    drawOver(ctx, world);
  } else {
    drawHud(ctx, world);
  }
}
