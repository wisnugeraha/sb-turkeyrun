// The screenshot scenes behind ?shot=start|play|end|win. Each one plays the real rules forward
// from a fresh world for a fixed number of steps, steered by a simple autopilot (jump the
// obstacles ahead, duck under the swinging knives, grab low corn when it is safe), so the frame
// is what a short game really looks like and the same seed always gives the same frame.
import { FIELD, PLAYER, STEP, WIN_DISTANCE } from './config.js';
import { EVENT_OVER, EVENT_WIN, KIND_KNIFE } from './world.js';
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE, SCREEN_WON } from './render.js';

const START_SECONDS = 6;
const PLAY_SECONDS = 24;
const END_LIMIT_SECONDS = 600;
const WIN_LIMIT_SECONDS = 900;

/** How far ahead, in pixels, the autopilot reacts to an obstacle. */
const LOOKAHEAD = 330;

/** The autopilot's input for this step: jump when a jumpable obstacle is in range and we are
 * grounded (or double-jump when still short), duck while a knife hangs overhead. */
function autopilot(state) {
  const player = state.player;
  const px = player.x + player.width;
  let jump = false;
  let duck = false;
  for (const item of state.items) {
    if (!item.active) continue;
    const dist = item.x - px;
    if (dist < -90 || dist > LOOKAHEAD) continue;
    if (item.kind === KIND_KNIFE) {
      // A knife hangs at head height: duck under it, never jump into it. Keep ducking
      // while any part of it still overlaps the turkey.
      if (dist < 200) duck = true;
    } else if (item.kind <= KIND_KNIFE) {
      // Obstacle on the ground: jump when close, double-jump if we are still low over it.
      const timeToReach = dist / Math.max(200, state.speed);
      if (player.grounded && timeToReach < 0.45) jump = true;
      else if (!player.grounded && player.jumps === 1 && dist < 60 && player.y > FIELD.groundY - PLAYER.height - 90) jump = true;
    }
  }
  if (duck) jump = false;
  return { jump, duck };
}

function runFor(world, seconds, pilot) {
  let events = 0;
  for (let index = 0; index < seconds / STEP; index += 1) {
    events = world.step(STEP, pilot(world.state), false);
    if (events & (EVENT_OVER | EVENT_WIN)) break;
  }
  return events;
}

/**
 * Set `world` to the named scene (start, play, end or win; any other name is start) and return
 * the screen to draw over it and the best score to show.
 */
export function stageShot(name, world) {
  world.reset();
  if (name !== 'play' && name !== 'end' && name !== 'win') {
    for (let index = 0; index < START_SECONDS / STEP; index += 1) world.step(STEP, { jump: false, duck: false }, true);
    return { screen: SCREEN_TITLE, best: 0, bestDistance: 0 };
  }
  if (name === 'play') {
    runFor(world, PLAY_SECONDS, autopilot);
    return { screen: SCREEN_PLAY, best: Math.floor(world.state.score), bestDistance: Math.floor(world.state.distance) };
  }
  if (name === 'end') {
    // A careless pilot: it never ducks (so every swinging knife catches it) and jumps
    // far too late, so it is caught well before the finish.
    const late = (state) => {
      const player = state.player;
      const px = player.x + player.width;
      let jump = false;
      for (const item of state.items) {
        if (!item.active || item.kind > KIND_KNIFE || item.kind === KIND_KNIFE) continue;
        const dist = item.x - px;
        if (dist > 0 && dist < 50 && player.grounded) jump = true;
      }
      return { jump, duck: false };
    };
    runFor(world, END_LIMIT_SECONDS, late);
    return { screen: world.state.over ? SCREEN_OVER : SCREEN_PLAY, best: Math.floor(world.state.score), bestDistance: Math.floor(world.state.distance) };
  }
  // win: a sharp pilot runs the whole escape. If it gets caught (bad luck), retry from a
  // near-finished run so the shot still shows the real escape screen.
  for (let attempt = 0; attempt < 3; attempt += 1) {
    world.reset();
    const events = runFor(world, WIN_LIMIT_SECONDS, autopilot);
    if (events & EVENT_WIN) break;
    if (world.state.distance > WIN_DISTANCE - 120) break;
    world.state.distance = WIN_DISTANCE - 40;
  }
  if (!world.state.won) {
    world.reset();
    world.state.distance = WIN_DISTANCE - 5;
    runFor(world, 3, autopilot);
  }
  return { screen: world.state.won ? SCREEN_WON : SCREEN_PLAY, best: Math.floor(world.state.score), bestDistance: Math.floor(world.state.distance) };
}
