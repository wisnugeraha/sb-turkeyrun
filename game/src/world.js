// The game's rules and state, with no drawing and no browser in it: the turkey runs on its
// own, the world scrolls, obstacles and pickups spawn ahead, the farmer closes in on every
// stumble. step() advances one fixed step and returns what happened as bit flags, so the caller
// can react without the world knowing about screens or sound. Nothing here allocates after
// createWorld returns (pools are allocated once, at boot).
import { FARMER, FIELD, LEVEL, LIVES, PICKUP, PLAYER, POOL_SIZE, RUN, WIN_DISTANCE } from './config.js';

export const KIND_FENCE = 0;
export const KIND_HAY = 1;
export const KIND_OVEN = 2;
export const KIND_PUMPKIN = 3;
export const KIND_KNIFE = 4; // hanging carving knife: duck under it, never jump into it
export const KIND_CORN = 5;
export const KIND_DRUMSTICK = 6;

export const EVENT_HIT = 1;
export const EVENT_PICKUP = 2;
export const EVENT_OVER = 4;
export const EVENT_WIN = 8;
export const EVENT_LEVEL = 16;

function overlaps(a, b) {
  return a.x < b.x + b.width && a.x + a.width > b.x && a.y < b.y + b.height && a.y + a.height > b.y;
}

export function createWorld(random) {
  const player = {
    x: PLAYER.x, y: FIELD.groundY - PLAYER.height, width: PLAYER.width, height: PLAYER.height,
    vy: 0, grounded: true, jumps: 0, ducking: false, invulnerable: 0, runPhase: 0,
  };
  const farmer = { gap: FARMER.startGap, runPhase: 0 };
  const items = [];
  for (let index = 0; index < POOL_SIZE; index += 1) {
    items.push({ active: false, kind: KIND_FENCE, x: 0, y: 0, width: 0, height: 0, swing: 0, phase: random() * 6.28, bob: 0 });
  }
  const particles = [];
  for (let index = 0; index < POOL_SIZE; index += 1) {
    particles.push({ active: false, x: 0, y: 0, vx: 0, vy: 0, life: 0, maxLife: 1, size: 3, color: '#ffffff', kind: 0, spin: 0 });
  }
  const state = {
    player, farmer, items, particles,
    score: 0, lives: LIVES, level: 1, elapsed: 0,
    distance: 0, speed: RUN.baseSpeed, scroll: 0,
    obstacleTimer: 0, pickupTimer: 0, dustTimer: 0, leafTimer: 0,
    won: false, over: false, timeOfDay: 0,
  };

  function reset() {
    player.x = PLAYER.x;
    player.y = FIELD.groundY - PLAYER.height;
    player.vy = 0;
    player.grounded = true;
    player.jumps = 0;
    player.ducking = false;
    player.invulnerable = 0;
    player.runPhase = 0;
    farmer.gap = FARMER.startGap;
    farmer.runPhase = 0;
    for (const item of items) item.active = false;
    for (const p of particles) p.active = false;
    state.score = 0;
    state.lives = LIVES;
    state.level = 1;
    state.elapsed = 0;
    state.distance = 0;
    state.speed = RUN.baseSpeed;
    state.scroll = 0;
    state.obstacleTimer = 620; // pixels of scroll before the first obstacle
    state.pickupTimer = 0.6;
    state.dustTimer = 0;
    state.leafTimer = 0;
    state.won = false;
    state.over = false;
    state.timeOfDay = 0;
  }

  function freeItem() {
    for (let index = 0; index < items.length; index += 1) if (!items[index].active) return items[index];
    return null;
  }

  function freeParticle() {
    for (let index = 0; index < particles.length; index += 1) if (!particles[index].active) return particles[index];
    return null;
  }

  function burst(x, y, count, colors, kind, speed, up) {
    for (let n = 0; n < count; n += 1) {
      const p = freeParticle();
      if (p === null) return;
      p.active = true;
      p.x = x + (random() - 0.5) * 24;
      p.y = y + (random() - 0.5) * 16;
      p.vx = (random() - 0.5) * speed;
      p.vy = -(random() * up + 20);
      p.maxLife = 0.5 + random() * 0.5;
      p.life = p.maxLife;
      p.size = 3 + random() * 5;
      p.color = colors[Math.floor(random() * colors.length)];
      p.kind = kind;
      p.spin = (random() - 0.5) * 12;
    }
  }

  /** Public so the renderer-side effects (via main) can ask for them through events; kept here for the world itself. */
  function spawnObstacle() {
    const item = freeItem();
    if (item === null) return;
    const roll = random();
    item.active = true;
    item.phase = random() * 6.28;
    item.bob = 0;
    if (roll < 0.24) {
      item.kind = KIND_FENCE; item.width = 58; item.height = 72;
    } else if (roll < 0.44) {
      item.kind = KIND_HAY; item.width = 84; item.height = 78;
    } else if (roll < 0.60) {
      item.kind = KIND_OVEN; item.width = 100; item.height = 88;
    } else if (roll < 0.78) {
      item.kind = KIND_PUMPKIN; item.width = 92; item.height = 46;
    } else {
      item.kind = KIND_KNIFE; item.width = 26; item.height = 150;
    }
    item.x = FIELD.width + 40;
    // Knives hang from above: their box is head-height. Everything else sits on the ground.
    item.y = item.kind === KIND_KNIFE ? FIELD.groundY - item.height : FIELD.groundY - item.height;
    item.swing = 0;
  }

  function spawnPickup() {
    const item = freeItem();
    if (item === null) return;
    const drumstick = random() < 0.3;
    item.active = true;
    item.kind = drumstick ? KIND_DRUMSTICK : KIND_CORN;
    item.width = drumstick ? 40 : 30;
    item.height = drumstick ? 40 : 34;
    item.x = FIELD.width + 40 + random() * 160;
    // Corn sits low (run through it) or mid-air; drumsticks hang high (jump for them).
    item.y = drumstick
      ? FIELD.groundY - 190 - random() * 40
      : (random() < 0.55 ? FIELD.groundY - 40 : FIELD.groundY - 130 - random() * 40);
    item.phase = random() * 6.28;
    item.swing = 0;
    item.bob = 0;
  }

  function obstacleGap() {
    // Keep a time gap that fits one full jump at any speed: ~0.95 s of scroll plus slack.
    return Math.max(420, state.speed * 0.95 + random() * 160);
  }

  function playerBox() {
    // Forgiving hitbox: shave a few pixels off each side so near-misses feel fair.
    const h = player.ducking ? PLAYER.duckHeight : PLAYER.height;
    return { x: player.x + 8, y: player.y + (PLAYER.height - h) + 4, width: player.width - 16, height: h - 4 };
  }

  /**
   * One fixed step. `input` is { jump: boolean (one-shot), duck: boolean (held) }.
   * With `harmless` set (the title screen's backdrop) the turkey runs, things scroll by,
   * but nothing touches the player and nothing scores.
   */
  function step(dt, input, harmless) {
    let events = 0;
    if (state.over || state.won) return events;
    state.elapsed += dt;
    const level = Math.min(LEVEL.max, 1 + Math.floor(state.elapsed / LEVEL.seconds));
    if (level !== state.level) {
      state.level = level;
      events |= EVENT_LEVEL;
    }
    state.speed = Math.min(RUN.maxSpeed, RUN.baseSpeed + RUN.speedPerLevel * (state.level - 1));
    state.distance += (state.speed * dt) / RUN.pxPerMetre;
    state.scroll += state.speed * dt;
    state.timeOfDay = Math.min(1, state.distance / WIN_DISTANCE);

    // --- player vertical motion ---
    if (input.jump && player.grounded) {
      player.vy = -PLAYER.jumpVelocity;
      player.grounded = false;
      player.jumps = 1;
      player.ducking = false;
    } else if (input.jump && !player.grounded && player.jumps === 1) {
      player.vy = -PLAYER.doubleJumpVelocity;
      player.jumps = 2;
      burst(player.x + 30, player.y + PLAYER.height, 6, ['#fff6e8', '#d8c9a8'], 0, 120, 60);
    }
    player.ducking = input.duck && player.grounded;
    if (!player.grounded) {
      player.vy += PLAYER.gravity * dt;
      player.y += player.vy * dt;
      if (player.y >= FIELD.groundY - PLAYER.height) {
        player.y = FIELD.groundY - PLAYER.height;
        player.vy = 0;
        player.grounded = true;
        player.jumps = 0;
        burst(player.x + 30, FIELD.groundY, 5, ['#c9b18a', '#b98a4e'], 0, 90, 40);
      }
    }
    if (player.invulnerable > 0) player.invulnerable = Math.max(0, player.invulnerable - dt);
    if (player.grounded && !player.ducking) player.runPhase += dt * state.speed * 0.055;
    farmer.runPhase += dt * state.speed * 0.055;

    // --- spawning ---
    state.obstacleTimer -= state.speed * dt;
    if (state.obstacleTimer <= 0) {
      spawnObstacle();
      state.obstacleTimer = obstacleGap();
    }
    state.pickupTimer -= dt;
    if (state.pickupTimer <= 0) {
      spawnPickup();
      state.pickupTimer = PICKUP.interval + random() * PICKUP.intervalJitter;
    }

    // --- ambient dust while running, drifting leaves ---
    state.dustTimer -= dt;
    if (state.dustTimer <= 0 && player.grounded && !harmless) {
      const p = freeParticle();
      if (p !== null) {
        p.active = true; p.x = player.x + 8; p.y = FIELD.groundY - 4;
        p.vx = -state.speed * 0.25 - random() * 30; p.vy = -20 - random() * 30;
        p.maxLife = 0.45; p.life = p.maxLife; p.size = 3 + random() * 3;
        p.color = '#c9b18a'; p.kind = 0; p.spin = 0;
      }
      state.dustTimer = 0.09;
    }
    state.leafTimer -= dt;
    if (state.leafTimer <= 0) {
      const p = freeParticle();
      if (p !== null) {
        p.active = true; p.x = FIELD.width + 20; p.y = 60 + random() * 260;
        p.vx = -(60 + random() * 60); p.vy = 25 + random() * 35;
        p.maxLife = 6; p.life = p.maxLife; p.size = 5 + random() * 4;
        p.color = ['#d2691e', '#e8a33c', '#a0522d'][Math.floor(random() * 3)];
        p.kind = 1; p.spin = (random() - 0.5) * 6;
      }
      state.leafTimer = 0.7 + random() * 1.2;
    }

    // --- items: scroll, swing, collide ---
    const box = playerBox();
    for (let index = 0; index < items.length; index += 1) {
      const item = items[index];
      if (!item.active) continue;
      item.x -= state.speed * dt;
      item.swing += dt;
      if (item.x + item.width < -60) {
        item.active = false;
        if (item.kind <= KIND_KNIFE && !harmless) state.score += 2; // dodged it
        continue;
      }
      if (harmless) continue;
      // The knife's blade hangs at head height: its tip (item.y + 110) sits just above a
      // ducking turkey's head but below a standing one's, so ducking clears it and standing
      // (or jumping into it) does not.
      const knifeBox = item.kind === KIND_KNIFE
        ? { x: item.x + 6, y: item.y + 30, width: item.width - 12, height: 80 }
        : { x: item.x + 5, y: item.y + 10, width: item.width - 10, height: item.height - 10 };
      const hitBox = knifeBox;
      if (!overlaps(box, hitBox)) {
        // Pickups are collected on touch, not on overlap-with-obstacle rules.
        if ((item.kind === KIND_CORN || item.kind === KIND_DRUMSTICK) && overlaps(box, item)) {
          item.active = false;
          const points = item.kind === KIND_CORN ? PICKUP.cornPoints : PICKUP.drumstickPoints;
          state.score += points;
          events |= EVENT_PICKUP;
          burst(item.x + item.width / 2, item.y + item.height / 2, 8, ['#ffd34d', '#f2c94c', '#fff6e8'], 0, 160, 140);
        }
        continue;
      }
      if (item.kind === KIND_CORN || item.kind === KIND_DRUMSTICK) {
        item.active = false;
        const points = item.kind === KIND_CORN ? PICKUP.cornPoints : PICKUP.drumstickPoints;
        state.score += points;
        events |= EVENT_PICKUP;
        burst(item.x + item.width / 2, item.y + item.height / 2, 8, ['#ffd34d', '#f2c94c', '#fff6e8'], 0, 160, 140);
      } else if (player.invulnerable === 0) {
        item.active = false;
        state.lives -= 1;
        player.invulnerable = PLAYER.invulnerable;
        farmer.gap = Math.max(FARMER.minGap, farmer.gap - FARMER.lungePerHit);
        events |= EVENT_HIT;
        burst(player.x + 32, player.y + 20, 14, ['#a0522d', '#d2691e', '#e8a33c', '#fff6e8'], 1, 260, 260);
        if (state.lives === 0) {
          state.over = true;
          events |= EVENT_OVER;
          break;
        }
      }
    }

    // --- particles ---
    for (let index = 0; index < particles.length; index += 1) {
      const p = particles[index];
      if (!p.active) continue;
      p.life -= dt;
      if (p.life <= 0) { p.active = false; continue; }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      if (p.kind === 1) { p.vy += 12 * dt; p.x += Math.sin(p.life * 6 + p.spin) * 18 * dt; }
      else p.vy += 60 * dt;
    }

    // --- score from distance, and the win (no scoring on the title backdrop) ---
    if (!harmless) state.score += (state.speed * dt) / RUN.pxPerMetre;
    if (!harmless && state.distance >= WIN_DISTANCE) {
      state.won = true;
      events |= EVENT_WIN;
    }
    return events;
  }

  reset();
  return { state, reset, step };
}
