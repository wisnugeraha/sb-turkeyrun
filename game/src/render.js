// Drawing only: the world's state and the current screen in, pixels out. The 1280x720 playfield
// is scaled to fit the window and centred, the margin filled with the backdrop colour. Everything
// is drawn with canvas shapes: a parallax farm at sunset (sky, sun, clouds, hills, barn, trees,
// fences), an animated turkey, the chasing farmer, ovens, fences, hay bales, pumpkins and the
// swinging carving knife, plus particles, the HUD and the panels.
import { FIELD, FONT, LIVES, PALETTE, WIN_DISTANCE } from './config.js';
import { KIND_CORN, KIND_DRUMSTICK, KIND_FENCE, KIND_HAY, KIND_KNIFE, KIND_OVEN, KIND_PUMPKIN } from './world.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';
export const SCREEN_WON = 'won';

function hexRgb(hex) {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function lerpColor(a, b, t) {
  const ca = hexRgb(a);
  const cb = hexRgb(b);
  const r = Math.round(ca[0] + (cb[0] - ca[0]) * t);
  const g = Math.round(ca[1] + (cb[1] - ca[1]) * t);
  const bl = Math.round(ca[2] + (cb[2] - ca[2]) * t);
  return `rgb(${r},${g},${bl})`;
}

/** A palette stop that drifts through afternoon (0) -> sunset (0.5) -> dusk (1) as distance grows. */
function dayColor(stops, t) {
  if (t <= 0.5) return lerpColor(stops[0], stops[1], t * 2);
  return lerpColor(stops[1], stops[2], (t - 0.5) * 2);
}

/** Smoothstep: the afternoon stays blue a while, dusk arrives late, no muddy middle. */
function smooth(t) {
  return t * t * (3 - 2 * t);
}

function cachedLabel(prefix) {
  let value = -1;
  let text = '';
  return function label(next) {
    if (next !== value) {
      value = next;
      text = prefix + next;
    }
    return text;
  };
}

export function createRenderer(canvas) {
  const context = canvas.getContext('2d');
  const view = { scale: 1, x: 0, y: 0 };
  const scoreLabel = cachedLabel('SCORE ');
  const distLabel = cachedLabel('');
  const levelLabel = cachedLabel('LEVEL ');
  const finalLabel = cachedLabel('Score ');
  const bestLabel = cachedLabel('Best ');
  const distFinalLabel = cachedLabel('');

  function resize() {
    const ratio = window.devicePixelRatio || 1;
    const width = Math.round(window.innerWidth * ratio);
    const height = Math.round(window.innerHeight * ratio);
    canvas.width = width;
    canvas.height = height;
    view.scale = Math.min(width / FIELD.width, height / FIELD.height);
    view.x = (width - FIELD.width * view.scale) / 2;
    view.y = (height - FIELD.height * view.scale) / 2;
  }

  const fonts = new Map();
  function text(value, x, y, size, color, align, baseline = 'alphabetic') {
    if (!fonts.has(size)) fonts.set(size, `bold ${size}px ${FONT}`);
    context.font = fonts.get(size);
    context.fillStyle = color;
    context.textAlign = align;
    context.textBaseline = baseline;
    context.fillText(value, x, y);
  }

  function textPlain(value, x, y, size, color, align, baseline = 'alphabetic') {
    if (!fonts.has('p' + size)) fonts.set('p' + size, `${size}px ${FONT}`);
    context.font = fonts.get('p' + size);
    context.fillStyle = color;
    context.textAlign = align;
    context.textBaseline = baseline;
    context.fillText(value, x, y);
  }

  function circle(x, y, r, color) {
    context.fillStyle = color;
    context.beginPath();
    context.arc(x, y, r, 0, Math.PI * 2);
    context.fill();
  }

  function ellipse(x, y, rx, ry, color, rotation = 0) {
    context.fillStyle = color;
    context.beginPath();
    context.ellipse(x, y, rx, ry, rotation, 0, Math.PI * 2);
    context.fill();
  }

  function rect(x, y, w, h, color) {
    context.fillStyle = color;
    context.fillRect(x, y, w, h);
  }

  // ---- scenery ----

  function drawScenery(state) {
    const t = smooth(state.timeOfDay);
    const grad = context.createLinearGradient(0, 0, 0, FIELD.groundY);
    grad.addColorStop(0, dayColor(PALETTE.skyTop, t));
    grad.addColorStop(1, dayColor(PALETTE.skyBottom, t));
    context.fillStyle = grad;
    context.fillRect(0, 0, FIELD.width, FIELD.groundY + 2);

    // Sun sinking as the run goes on; stars fade in at dusk.
    const sunX = 1020 - t * 620;
    const sunY = 120 + t * 150;
    circle(sunX, sunY, 46, dayColor(PALETTE.sun, t));
    circle(sunX, sunY, 58, 'rgba(255, 233, 163, 0.25)');
    if (t > 0.65) {
      context.fillStyle = `rgba(255,255,255,${(t - 0.65) * 2})`;
      for (let i = 0; i < 24; i += 1) {
        const sx = (i * 173 + 41) % FIELD.width;
        const sy = (i * 97 + 23) % 240;
        context.fillRect(sx, sy, 2.5, 2.5);
      }
    }

    // Clouds, slow parallax.
    context.fillStyle = 'rgba(255,255,255,0.85)';
    for (let i = 0; i < 6; i += 1) {
      const cx = (((i * 397 + 80 - state.scroll * 0.12) % 1500) + 1500) % 1500 - 110;
      const cy = 56 + (i % 3) * 52;
      ellipse(cx, cy, 52, 18, 'rgba(255,255,255,0.85)');
      ellipse(cx + 34, cy + 6, 38, 14, 'rgba(255,255,255,0.8)');
      ellipse(cx - 36, cy + 8, 30, 12, 'rgba(255,255,255,0.8)');
    }

    // Rolling hills, two layers.
    context.fillStyle = dayColor(PALETTE.hillFar, t);
    context.beginPath();
    context.moveTo(0, FIELD.groundY);
    for (let x = 0; x <= FIELD.width; x += 40) {
      const wx = x + state.scroll * 0.3;
      context.lineTo(x, FIELD.groundY - 90 - Math.sin(wx * 0.004) * 42 - Math.sin(wx * 0.0013) * 30);
    }
    context.lineTo(FIELD.width, FIELD.groundY);
    context.closePath();
    context.fill();
    context.fillStyle = dayColor(PALETTE.hillNear, t);
    context.beginPath();
    context.moveTo(0, FIELD.groundY);
    for (let x = 0; x <= FIELD.width; x += 40) {
      const wx = x + state.scroll * 0.55;
      context.lineTo(x, FIELD.groundY - 34 - Math.sin(wx * 0.006 + 2) * 26);
    }
    context.lineTo(FIELD.width, FIELD.groundY);
    context.closePath();
    context.fill();

    // Barn + windmill drifting by at mid parallax.
    const barnX = 1560 - ((state.scroll * 0.5) % 2600);
    if (barnX > -320 && barnX < FIELD.width + 100) {
      drawBarn(barnX, FIELD.groundY - 132);
      drawWindmill(barnX + 250, FIELD.groundY - 190, state.elapsed);
    }

    // Trees at near parallax.
    for (let i = 0; i < 5; i += 1) {
      const tx = (((i * 431 + 200 - state.scroll * 0.75) % 1600) + 1600) % 1600 - 160;
      drawTree(tx, FIELD.groundY, 0.8 + (i % 3) * 0.18, t);
    }

    // Ground: dirt with a grass lip, fence posts and tufts scrolling at full speed.
    context.fillStyle = dayColor(PALETTE.ground, t);
    context.fillRect(0, FIELD.groundY, FIELD.width, FIELD.height - FIELD.groundY);
    context.fillStyle = dayColor(PALETTE.groundDark, t);
    context.fillRect(0, FIELD.groundY + 52, FIELD.width, FIELD.height - FIELD.groundY - 52);
    context.fillStyle = dayColor(PALETTE.grass, t);
    context.fillRect(0, FIELD.groundY - 4, FIELD.width, 12);
    for (let x = -((state.scroll % 90) + 90); x < FIELD.width + 90; x += 90) {
      rect(x, FIELD.groundY - 34, 8, 34, PALETTE.fence);
      rect(x - 46, FIELD.groundY - 22, 100, 6, PALETTE.fence);
      rect(x - 46, FIELD.groundY - 12, 100, 6, PALETTE.fence);
    }
    for (let i = 0; i < 14; i += 1) {
      const gx = (((i * 173 + 50 - state.scroll) % 1400) + 1400) % 1400 - 60;
      const gy = FIELD.groundY + 24 + (i % 4) * 18;
      context.strokeStyle = dayColor(PALETTE.grass, t);
      context.lineWidth = 2;
      context.beginPath();
      context.moveTo(gx, gy);
      context.lineTo(gx - 4, gy - 9);
      context.moveTo(gx + 4, gy);
      context.lineTo(gx + 8, gy - 8);
      context.stroke();
    }
  }

  function drawBarn(x, y) {
    context.fillStyle = PALETTE.barn;
    context.fillRect(x, y, 170, 132);
    context.beginPath();
    context.moveTo(x - 8, y);
    context.lineTo(x + 85, y - 52);
    context.lineTo(x + 178, y);
    context.closePath();
    context.fillStyle = PALETTE.barnRoof;
    context.fill();
    context.fillStyle = '#f4ede0';
    context.fillRect(x + 62, y + 62, 46, 70);
    context.strokeStyle = '#7e2c22';
    context.lineWidth = 3;
    context.beginPath();
    context.moveTo(x + 62, y + 62);
    context.lineTo(x + 108, y + 132);
    context.moveTo(x + 108, y + 62);
    context.lineTo(x + 62, y + 132);
    context.stroke();
    context.fillStyle = '#ffe9a3';
    context.fillRect(x + 22, y + 24, 26, 26);
    context.fillRect(x + 122, y + 24, 26, 26);
  }

  function drawWindmill(x, y, elapsed) {
    context.strokeStyle = '#6b4a2a';
    context.lineWidth = 6;
    context.beginPath();
    context.moveTo(x - 16, y + 190);
    context.lineTo(x, y + 40);
    context.lineTo(x + 16, y + 190);
    context.moveTo(x - 26, y + 120);
    context.lineTo(x + 26, y + 120);
    context.stroke();
    const a = elapsed * 0.9;
    context.strokeStyle = '#e8e2d5';
    context.lineWidth = 7;
    for (let i = 0; i < 4; i += 1) {
      const ang = a + (i * Math.PI) / 2;
      context.beginPath();
      context.moveTo(x, y + 30);
      context.lineTo(x + Math.cos(ang) * 44, y + 30 + Math.sin(ang) * 44);
      context.stroke();
    }
    circle(x, y + 30, 8, '#8a5230');
  }

  function drawTree(x, groundY, s, t) {
    context.fillStyle = '#6b4a2a';
    context.fillRect(x - 6 * s, groundY - 70 * s, 12 * s, 70 * s);
    circle(x, groundY - 92 * s, 34 * s, dayColor(PALETTE.grass, t));
    circle(x - 24 * s, groundY - 70 * s, 24 * s, dayColor(PALETTE.grass, t));
    circle(x + 24 * s, groundY - 70 * s, 24 * s, dayColor(PALETTE.grass, t));
  }

  // ---- characters ----

  function drawTurkey(player, elapsed) {
    const cx = player.x + player.width / 2;
    const ground = FIELD.groundY;
    const airH = ground - (player.y + player.height);
    // Shadow shrinks as the turkey rises.
    const shScale = Math.max(0.4, 1 - airH / 320);
    ellipse(cx, ground + 6, 34 * shScale, 6 * shScale, 'rgba(0,0,0,0.28)');
    if (player.invulnerable > 0 && Math.floor(player.invulnerable * 10) % 2 === 0) return; // blink after a hit
    const ducking = player.ducking;
    const phase = player.runPhase;
    const bob = player.grounded && !ducking ? Math.sin(phase * 2) * 2.5 : 0;
    const bodyY = player.y + player.height - 26 + bob - (ducking ? 8 : 0);
    const bodyX = cx;

    // Tail fan, fanned behind (left), swaying with the run.
    const sway = Math.sin(phase * 2) * 0.06;
    for (let i = 0; i < 4; i += 1) {
      const ang = Math.PI * (0.72 + i * 0.17) + sway;
      const len = 44 - Math.abs(i - 1.5) * 6;
      context.save();
      context.translate(bodyX - 16, bodyY + 2);
      context.rotate(ang - Math.PI / 2);
      context.fillStyle = PALETTE.tail[i];
      context.beginPath();
      context.ellipse(0, -len / 2, 11, len / 2, 0, 0, Math.PI * 2);
      context.fill();
      context.fillStyle = 'rgba(255,255,255,0.25)';
      context.beginPath();
      context.ellipse(0, -len + 8, 5, 7, 0, 0, Math.PI * 2);
      context.fill();
      context.restore();
    }

    // Legs: scissoring run, tucked in the air, folded when ducking.
    context.strokeStyle = '#e8a33c';
    context.lineWidth = 5;
    context.lineCap = 'round';
    const legSwing = player.grounded && !ducking ? Math.sin(phase * 2) * 12 : 0;
    const footY = player.grounded ? ground : bodyY + 26;
    context.beginPath();
    context.moveTo(bodyX - 6, bodyY + 16);
    context.lineTo(bodyX - 6 + legSwing, footY);
    context.moveTo(bodyX + 8, bodyY + 16);
    context.lineTo(bodyX + 8 - legSwing, footY);
    context.stroke();

    // Body, with a darker outline so it reads against trees and hills.
    context.strokeStyle = PALETTE.playerDark;
    context.lineWidth = 2.5;
    context.beginPath();
    context.ellipse(bodyX, bodyY, 34, ducking ? 20 : 26, 0, 0, Math.PI * 2);
    context.stroke();
    ellipse(bodyX, bodyY, 34, ducking ? 20 : 26, PALETTE.player);
    ellipse(bodyX - 6, bodyY - 6, 22, 16, PALETTE.playerDark);

    // Wing: flaps hard in the air, pumps while running.
    const flap = player.grounded ? Math.sin(phase * 2) * 0.25 : -0.9 + Math.sin(elapsed * 18) * 0.25;
    context.save();
    context.translate(bodyX - 2, bodyY - 2);
    context.rotate(flap);
    ellipse(-6, 0, 20, 11, PALETTE.playerDark);
    context.restore();

    // Neck + head at the front, wattle bouncing.
    const headX = bodyX + (ducking ? 34 : 26);
    const headY = bodyY - (ducking ? 12 : 30) + (player.grounded ? Math.sin(phase * 2 + 1) * 1.5 : 0);
    context.strokeStyle = PALETTE.player;
    context.lineWidth = 9;
    context.beginPath();
    context.moveTo(bodyX + 16, bodyY - 12);
    context.lineTo(headX - 4, headY + 6);
    context.stroke();
    circle(headX, headY, 11, PALETTE.head);
    // Beak.
    context.fillStyle = PALETTE.beak;
    context.beginPath();
    context.moveTo(headX + 8, headY - 2);
    context.lineTo(headX + 22, headY + 3);
    context.lineTo(headX + 8, headY + 7);
    context.closePath();
    context.fill();
    // Wattle.
    const wob = Math.sin(elapsed * 9) * 2;
    ellipse(headX + 6, headY + 12 + wob, 4.5, 8, PALETTE.wattle);
    // Eye.
    circle(headX + 4, headY - 3, 2.4, '#1c1410');
    circle(headX + 5, headY - 4, 0.9, '#ffffff');
  }

  function drawFarmer(state) {
    const player = state.player;
    const gap = state.farmer.gap;
    const fx = player.x - gap - 56;
    if (fx < -90) return;
    const ground = FIELD.groundY;
    const phase = state.farmer.runPhase;
    const bob = Math.sin(phase * 2) * 2;
    const cx = fx + 32;
    const bodyY = ground - 52 + bob;
    // Shadow.
    ellipse(cx, ground + 6, 30, 5, 'rgba(0,0,0,0.25)');
    // Legs (overalls).
    context.strokeStyle = PALETTE.farmerOveralls;
    context.lineWidth = 8;
    context.lineCap = 'round';
    const swing = Math.sin(phase * 2) * 14;
    context.beginPath();
    context.moveTo(cx - 4, bodyY + 18);
    context.lineTo(cx - 4 + swing, ground);
    context.moveTo(cx + 6, bodyY + 18);
    context.lineTo(cx + 6 - swing, ground);
    context.stroke();
    // Body: shirt + overalls.
    ellipse(cx, bodyY, 20, 26, PALETTE.farmerShirt);
    rect(cx - 16, bodyY + 2, 32, 26, PALETTE.farmerOveralls);
    // Arm reaching forward with a pitchfork.
    context.strokeStyle = PALETTE.farmerSkin;
    context.lineWidth = 6;
    context.beginPath();
    context.moveTo(cx + 12, bodyY - 8);
    context.lineTo(cx + 34, bodyY - 2);
    context.stroke();
    context.strokeStyle = '#8a6234';
    context.lineWidth = 4;
    context.beginPath();
    context.moveTo(cx + 30, bodyY - 26);
    context.lineTo(cx + 44, bodyY + 22);
    context.stroke();
    context.strokeStyle = '#d7dde6';
    context.lineWidth = 3;
    for (let i = -1; i <= 1; i += 1) {
      context.beginPath();
      context.moveTo(cx + 44 + i * 5, bodyY + 22);
      context.lineTo(cx + 48 + i * 6, bodyY + 2);
      context.stroke();
    }
    // Head + straw hat + angry moustache.
    circle(cx + 6, bodyY - 34, 13, PALETTE.farmerSkin);
    ellipse(cx + 6, bodyY - 42, 22, 6, PALETTE.farmerHat);
    ellipse(cx + 6, bodyY - 48, 12, 7, PALETTE.farmerHat);
    context.fillStyle = '#1c1410';
    context.fillRect(cx + 10, bodyY - 38, 8, 3);
    context.fillRect(cx + 10, bodyY - 26, 10, 3);
    textPlain('!', cx + 44, bodyY - 52, 26, PALETTE.danger, 'center');
  }

  // ---- obstacles & pickups ----

  function drawObstacle(item, elapsed) {
    const x = item.x;
    const y = item.y;
    if (item.kind === KIND_FENCE) {
      context.fillStyle = PALETTE.fence;
      context.fillRect(x + 4, y, 10, item.height);
      context.fillRect(x + item.width - 14, y, 10, item.height);
      context.fillRect(x, y + 12, item.width, 9);
      context.fillRect(x, y + 38, item.width, 9);
      context.fillStyle = '#a87a44';
      context.fillRect(x, y + 12, item.width, 3);
    } else if (item.kind === KIND_HAY) {
      circle(x + item.width / 2, y + item.height / 2, 40, PALETTE.hay);
      context.strokeStyle = '#c99a2e';
      context.lineWidth = 3;
      context.beginPath();
      context.arc(x + item.width / 2, y + item.height / 2, 26, 0, Math.PI * 1.5);
      context.stroke();
      context.beginPath();
      context.arc(x + item.width / 2, y + item.height / 2, 12, Math.PI, Math.PI * 2.4);
      context.stroke();
      context.strokeStyle = '#f2d06a';
      context.beginPath();
      context.moveTo(x + 10, y + 6);
      context.lineTo(x + 2, y - 8);
      context.moveTo(x + 60, y + 10);
      context.lineTo(x + 72, y - 4);
      context.stroke();
    } else if (item.kind === KIND_OVEN) {
      rect(x, y, item.width, item.height, PALETTE.oven);
      rect(x - 6, y - 14, item.width + 12, 16, '#2c303a');
      rect(x + 14, y - 30, 18, 18, '#2c303a');
      // Glowing door, flickering.
      const flick = 0.75 + Math.sin(elapsed * 7 + item.phase) * 0.25;
      context.fillStyle = PALETTE.ovenGlow;
      context.globalAlpha = flick;
      context.beginPath();
      context.arc(x + item.width / 2, y + item.height - 26, 24, Math.PI, 0);
      context.fill();
      context.globalAlpha = 1;
      context.fillStyle = '#ffd9a0';
      context.beginPath();
      context.arc(x + item.width / 2, y + item.height - 26, 12, Math.PI, 0);
      context.fill();
      // Heat shimmer: rising smoke puffs.
      for (let i = 0; i < 3; i += 1) {
        const sy = y - 34 - ((elapsed * 22 + i * 16 + item.phase * 10) % 48);
        circle(x + 23 + i * 8, sy, 5 - i, 'rgba(255,255,255,0.35)');
      }
      textPlain('HOT!', x + item.width / 2, y + 20, 15, '#ffb37a', 'center');
    } else if (item.kind === KIND_PUMPKIN) {
      drawPumpkin(x + 26, y + item.height - 16, 24);
      drawPumpkin(x + 62, y + item.height - 14, 20);
      drawPumpkin(x + 46, y + item.height - 34, 17);
    } else if (item.kind === KIND_KNIFE) {
      const swayX = Math.sin(item.swing * 2.1) * 12;
      const topX = x + item.width / 2;
      const bladeTop = y + 34;
      context.strokeStyle = PALETTE.rope;
      context.lineWidth = 4;
      context.beginPath();
      context.moveTo(topX, 0);
      context.lineTo(topX + swayX, bladeTop);
      context.stroke();
      context.save();
      context.translate(topX + swayX, bladeTop);
      context.rotate(Math.sin(item.swing * 2.1) * 0.12);
      // Handle.
      rect(-7, 0, 14, 30, PALETTE.handle);
      circle(0, 4, 3, '#d7dde6');
      // Blade, point down, tip at 110: just above a ducking turkey's head.
      context.fillStyle = PALETTE.knife;
      context.beginPath();
      context.moveTo(-13, 30);
      context.lineTo(13, 30);
      context.lineTo(0, 110);
      context.closePath();
      context.fill();
      context.fillStyle = PALETTE.knifeEdge;
      context.beginPath();
      context.moveTo(-13, 30);
      context.lineTo(-4, 30);
      context.lineTo(0, 110);
      context.closePath();
      context.fill();
      context.restore();
    }
  }

  function drawPumpkin(cx, cy, r) {
    ellipse(cx, cy, r, r * 0.82, PALETTE.pumpkin);
    context.strokeStyle = PALETTE.pumpkinDark;
    context.lineWidth = 2;
    for (const off of [-r * 0.45, 0, r * 0.45]) {
      context.beginPath();
      context.ellipse(cx + off, cy, r * 0.22, r * 0.78, 0, 0, Math.PI * 2);
      context.stroke();
    }
    context.strokeStyle = '#5da24a';
    context.lineWidth = 4;
    context.beginPath();
    context.moveTo(cx, cy - r * 0.8);
    context.lineTo(cx + 3, cy - r * 1.05);
    context.stroke();
  }

  function drawPickup(item, elapsed) {
    const cx = item.x + item.width / 2;
    const cy = item.y + item.height / 2 + Math.sin(elapsed * 3 + item.phase) * 3;
    if (item.kind === KIND_CORN) {
      ellipse(cx, cy, 12, 17, PALETTE.corn);
      context.fillStyle = '#d9a92e';
      for (let r = -1; r <= 1; r += 1) {
        for (let c = -1; c <= 1; c += 1) circle(cx + c * 6, cy + r * 8, 1.6, '#d9a92e');
      }
      context.fillStyle = PALETTE.cornHusk;
      context.beginPath();
      context.moveTo(cx - 10, cy + 6);
      context.lineTo(cx - 18, cy + 20);
      context.lineTo(cx - 4, cy + 14);
      context.closePath();
      context.fill();
      context.beginPath();
      context.moveTo(cx + 10, cy + 6);
      context.lineTo(cx + 18, cy + 20);
      context.lineTo(cx + 4, cy + 14);
      context.closePath();
      context.fill();
    } else {
      // Golden drumstick.
      ellipse(cx - 2, cy, 15, 12, PALETTE.drumstick);
      ellipse(cx + 8, cy + 6, 5, 5, PALETTE.bone);
      context.strokeStyle = PALETTE.bone;
      context.lineWidth = 4;
      context.beginPath();
      context.moveTo(cx + 8, cy + 6);
      context.lineTo(cx + 16, cy + 12);
      context.stroke();
      circle(cx + 18, cy + 14, 4, PALETTE.bone);
      context.fillStyle = 'rgba(255,255,255,0.5)';
      context.beginPath();
      context.arc(cx - 2, cy, 15, Math.PI * 1.1, Math.PI * 1.5);
      context.stroke();
    }
    circle(cx, cy - 22, 2.5, 'rgba(255, 211, 77, 0.9)');
  }

  function drawParticles(state) {
    for (const p of state.particles) {
      if (!p.active) continue;
      const alpha = Math.max(0, p.life / p.maxLife);
      context.globalAlpha = alpha;
      if (p.kind === 1) {
        context.save();
        context.translate(p.x, p.y);
        context.rotate(p.spin * p.life);
        ellipse(0, 0, p.size, p.size * 0.45, p.color);
        context.restore();
      } else {
        circle(p.x, p.y, p.size, p.color);
      }
    }
    context.globalAlpha = 1;
  }

  function drawField(state) {
    drawScenery(state);
    for (const item of state.items) {
      if (!item.active) continue;
      if (item.kind === KIND_CORN || item.kind === KIND_DRUMSTICK) drawPickup(item, state.elapsed);
      else drawObstacle(item, state.elapsed);
    }
    drawFarmer(state);
    drawTurkey(state.player, state.elapsed);
    drawParticles(state);
  }

  // ---- HUD ----

  function drawHud(state, muted) {
    const score = Math.floor(state.score);
    const dist = Math.floor(state.distance);
    // Top bar: small caption above the big value, no overlap.
    context.fillStyle = 'rgba(24,16,10,0.45)';
    context.fillRect(0, 0, FIELD.width, 64);
    textPlain('SCORE', 24, 8, 13, PALETTE.muted, 'left', 'top');
    text(scoreLabel(score), 24, 22, 30, PALETTE.text, 'left', 'top');
    textPlain(`FREEDOM AT ${WIN_DISTANCE} m`, FIELD.width / 2, 8, 13, PALETTE.muted, 'center', 'top');
    text(distLabel(dist + ' m'), FIELD.width / 2, 22, 30, PALETTE.text, 'center', 'top');
    // Progress bar to freedom.
    const barW = 260;
    const barX = FIELD.width / 2 - barW / 2;
    rect(barX, 52, barW, 7, 'rgba(255,255,255,0.25)');
    rect(barX, 52, barW * Math.min(1, state.distance / WIN_DISTANCE), 7, PALETTE.gold);
    circle(barX + barW * Math.min(1, state.distance / WIN_DISTANCE), 55.5, 6, PALETTE.gold);
    // Lives as drumsticks + level.
    textPlain('LIVES', FIELD.width - 140, 8, 13, PALETTE.muted, 'right', 'top');
    text(levelLabel(state.level), FIELD.width - 24, 22, 26, PALETTE.text, 'right', 'top');
    for (let life = 0; life < LIVES; life += 1) {
      const lx = FIELD.width - 150 - life * 34;
      context.globalAlpha = life < state.lives ? 1 : 0.25;
      ellipse(lx, 30, 10, 8, PALETTE.drumstick);
      circle(lx + 9, 36, 3.5, PALETTE.bone);
      context.globalAlpha = 1;
    }
    // Farmer proximity meter, bottom left.
    const gapFrac = Math.min(1, state.farmer.gap / 175);
    textPlain('FARMER', 24, FIELD.height - 44, 13, PALETTE.muted, 'left');
    rect(24, FIELD.height - 36, 150, 9, 'rgba(255,255,255,0.25)');
    const gapColor = gapFrac > 0.5 ? PALETTE.gold : PALETTE.danger;
    rect(24, FIELD.height - 36, 150 * gapFrac, 9, gapColor);
    textPlain(gapFrac > 0.5 ? 'far behind' : gapFrac > 0.25 ? 'closing in!' : 'RIGHT BEHIND YOU!', 182, FIELD.height - 27, 14, gapColor, 'left');
    textPlain(muted ? 'M: sound OFF' : 'M: sound ON', FIELD.width - 24, FIELD.height - 20, 13, PALETTE.muted, 'right');
    textPlain('SPACE jump (x2)  •  ↓ duck  •  P pause', FIELD.width / 2, FIELD.height - 20, 13, PALETTE.muted, 'center');
  }

  // ---- panels ----

  function drawPanel(title, lines, prompt, accent) {
    const width = 640;
    const lineH = 32;
    const height = 150 + lines.length * lineH + 64;
    const x = (FIELD.width - width) / 2;
    const y = (FIELD.height - height) / 2;
    context.fillStyle = PALETTE.panel;
    context.fillRect(x, y, width, height);
    context.strokeStyle = accent || PALETTE.panelEdge;
    context.lineWidth = 3;
    context.strokeRect(x, y, width, height);
    text(title, FIELD.width / 2, y + 76, 52, PALETTE.text, 'center');
    for (let index = 0; index < lines.length; index += 1) {
      textPlain(lines[index], FIELD.width / 2, y + 128 + index * lineH, 21, PALETTE.muted, 'center');
    }
    text(prompt, FIELD.width / 2, y + height - 30, 24, PALETTE.gold, 'center');
  }

  /** Paint one frame: the field, then the HUD or a panel for the screen the game is on. */
  function draw(state, screen, best, bestDistance, muted) {
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.fillStyle = PALETTE.backdrop;
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.setTransform(view.scale, 0, 0, view.scale, view.x, view.y);
    drawField(state);
    if (screen === SCREEN_TITLE) {
      drawPanel(
        'TURKEY RUN',
        [
          'Thanksgiving is coming — and YOU are the main course.',
          'Outrun the farmer, leap the ovens, duck the carving knife.',
          'Grab corn and golden drumsticks. Reach 1000 m to freedom!',
          `Best score ${best}  •  Best run ${bestDistance} m`,
          '',
          'SPACE / CLICK jump (twice for a double jump)  •  ↓ or S duck',
        ],
        'Press Space or click to run for your life!',
      );
      return;
    }
    drawHud(state, muted);
    if (screen === SCREEN_PAUSED) {
      drawPanel('Paused', ['The farmer waits. The oven stays hot.'], 'Press P to keep running', PALETTE.gold);
    } else if (screen === SCREEN_OVER) {
      drawPanel(
        'CAUGHT!',
        [
          'The farmer got you. Dinner is served...',
          finalLabel(Math.floor(state.score)),
          `Distance ${Math.floor(state.distance)} m  •  ${bestLabel(best)}`,
          '',
          'Tip: duck under the swinging knives, jump the ovens early.',
        ],
        'Press Space or click to run again',
        PALETTE.danger,
      );
    } else if (screen === SCREEN_WON) {
      drawPanel(
        'ESCAPED!',
        [
          '1000 metres! The forest is yours — no oven, no knife,',
          'no farmer. This turkey lives to gobble another day.',
          finalLabel(Math.floor(state.score)),
          `${bestLabel(best)}  •  Best run ${distFinalLabel(Math.floor(state.distance))} m`,
        ],
        'Press Space or click to run again',
        PALETTE.gold,
      );
    }
  }

  resize();
  window.addEventListener('resize', resize);
  return { draw };
}
