// The screenshot scenes behind ?shot=start|play|rings|landing. Each one flies the real rules
// forward from a fresh world for a fixed number of steps, steered by a simple autopilot that
// aims at the next ring (or holds the glide slope for the landing), so every frame is what a
// short flight really looks like and the same seed always gives the same frame.
import { MISSIONS, STEP } from './config.js';
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE } from './render.js';

const DEG = Math.PI / 180;

/**
 * The autopilot's stick: bank toward the heading to the target, pitch toward the height
 * above or below it, and work the throttle — fast on a straight, slow when the turn is
 * wide, so the turn tightens enough to meet the ring. Pure geometry, no luck.
 */
function autopilot(state) {
  const p = state.plane;
  const mission = MISSIONS[state.missionIndex];
  let target;
  if (mission.id === 'landing') {
    // The landing flies the glide to the threshold, then down the strip to the middle:
    // aiming at one fixed point past the threshold makes her orbit it forever.
    target = p.z > 380 ? { x: 0, y: 14, z: 330 } : { x: 0, y: 14, z: 0 };
  } else {
    const ring = state.rings[Math.min(state.nextRing, state.rings.length - 1)];
    target = ring;
  }
  const dx = target.x - p.x;
  const dz = target.z - p.z;
  const dy = target.y - p.y;
  const dist = Math.hypot(dx, dz);
  // Very close to the aim point, hold the heading: chasing a point under the nose
  // only makes her circle it. And low over the strip on final, hold the heading too —
  // she is already where she needs to be, and only needs to sink.
  const onFinal = mission.id === 'landing' && p.z < 380 && p.y < 25;
  const wantHeading = onFinal || dist < 50 ? p.heading : (Math.atan2(dx, -dz) / DEG + 360) % 360;
  let rel = ((wantHeading - p.heading + 540) % 360) - 180;
  const roll = Math.max(-1, Math.min(1, rel / 28));
  let wantPitch = Math.max(-14, Math.min(12, (Math.atan2(dy, Math.max(40, dist)) / DEG) * 0.9));
  // The landing aims at the threshold, then down the strip, and flares only once low —
  // an early flare floats her over the whole runway.
  if (mission.id === 'landing') {
    if (p.y < 18) wantPitch = -2;
    else wantPitch = Math.max(-8, Math.min(4, wantPitch));
  }
  const pitch = Math.max(-1, Math.min(1, (wantPitch - p.pitch) / 4));
  // Throttle is a delta toward a wanted setting: hold approach speed on the glide,
  // ease off only in the flare; on the rings, slow down for a wide turn.
  let wantThrottle;
  if (mission.id === 'landing') wantThrottle = p.y < 18 ? 0.15 : 0.35;
  else if (Math.abs(rel) > 40) wantThrottle = 0.35;
  else if (dist < 250) wantThrottle = 0.5;
  else wantThrottle = 0.75;
  const throttle = Math.max(-1, Math.min(1, (wantThrottle - p.throttle) * 2));
  return { pitch, roll, throttle };
}

function flySeconds(world, seconds, pilot) {
  const steps = Math.round(seconds / STEP);
  for (let i = 0; i < steps; i += 1) {
    const events = world.step(STEP, pilot(world.state));
    if (world.state.status !== 'flying') break;
  }
}

/**
 * Set `world` to the named scene and return the screen to draw over it and the best score
 * to show. Unknown names stage the title scene.
 */
export function stageShot(name, world) {
  if (name === 'landing') {
    world.reset(2);
    flySeconds(world, 26, autopilot);
    return { screen: SCREEN_PLAY, best: 0 };
  }
  if (name === 'rings') {
    // 26 s: closing on ring 3, nearly aligned, the ring big ahead — the rings frame.
    world.reset(0);
    flySeconds(world, 26, autopilot);
    return { screen: SCREEN_PLAY, best: 0 };
  }
  if (name === 'play') {
    // 21 s: just past ring 1, wings nearly level, ring 2 dead ahead — the cover frame.
    world.reset(0);
    flySeconds(world, 21, autopilot);
    return { screen: SCREEN_PLAY, best: 0 };
  }
  if (name === 'end') {
    world.reset(0);
    flySeconds(world, 400, autopilot);
    const over = world.state.status !== 'flying';
    return { screen: over ? SCREEN_OVER : SCREEN_PLAY, best: world.state.score };
  }
  world.reset(0);
  flySeconds(world, 5, autopilot);
  return { screen: SCREEN_TITLE, best: 0 };
}
