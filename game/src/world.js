// The world: the valley's shape, the runway, the ring course, and the aircraft's flight.
// Everything a frame needs to know lives in `state`; `step` moves it forward by STEP seconds
// under the pilot's controls, and reports what happened as event bits.
import { MISSIONS, PLANE, RINGS, SCORES, STEP, WORLD } from './config.js';
import { createRandom, fbm, smoothstep } from './random.js';

export const EVENT_RING = 1;
export const EVENT_LAND = 2;
export const EVENT_CRASH = 4;
export const EVENT_FUEL_LOW = 8;
export const EVENT_MISSION = 16;
export const EVENT_TIMEOUT = 32;

export const STATUS_FLYING = 'flying';
export const STATUS_LANDED = 'landed';
export const STATUS_CRASHED = 'crashed';

const DEG = Math.PI / 180;
const G = 9.81;

/** Height of the land at (x, z): rolling fractal hills, flattened by the runway and the lake. */
export function heightAt(x, z) {
  const hills = fbm(x, z, 260, 4, WORLD.seed) * 52;
  const ridges = fbm(x + 900, z - 400, 520, 3, WORLD.seed + 7) * 38;
  let h = 8 + hills + ridges;
  // The runway sits on a graded strip: blend the hills down to the strip's flat height,
  // wide enough that the valley floor reads as a valley, not a cliff beside the strip.
  const r = WORLD.runway;
  const dx = Math.abs(x - r.x);
  const dz = Math.abs(z - r.z);
  const along = Math.max(0, dz - r.length / 2);
  const across = Math.max(0, dx - r.width / 2);
  const dRunway = Math.hypot(along, across);
  const flat = smoothstep(320, 60, dRunway);
  h = h * (1 - flat) + r.flat * flat;
  // The lake: a shallow bowl of water to the east.
  const l = WORLD.lake;
  const dl = Math.hypot((x - l.x) / l.rx, (z - l.z) / l.rz);
  const bowl = smoothstep(1.15, 0.55, dl);
  h = h * (1 - bowl) + 1.5 * bowl;
  return h;
}

function ringPositions() {
  return RINGS.map((ring, i) => {
    const next = RINGS[(i + 1) % RINGS.length];
    const dx = next.x - ring.x;
    const dz = next.z - ring.z;
    const len = Math.hypot(dx, dz) || 1;
    return {
      ...ring,
      y: heightAt(ring.x, ring.z) + ring.alt,
      nx: dx / len,
      nz: dz / len,
    };
  });
}

function makeTrees(random) {
  const trees = [];
  let guard = 0;
  while (trees.length < WORLD.treeCount && guard < 4000) {
    guard += 1;
    const x = random.range(-950, 950);
    const z = random.range(-950, 950);
    const r = WORLD.runway;
    if (Math.abs(x - r.x) < r.width / 2 + 30 && Math.abs(z - r.z) < r.length / 2 + 30) continue;
    const h = heightAt(x, z);
    if (h < WORLD.waterLevel + 1) continue;
    if (fbm(x, z, 90, 2, WORLD.seed + 31) < 0.45) continue;
    trees.push({ x, z, y: h, s: random.range(7, 13) });
  }
  return trees;
}

function makeClouds(random) {
  const clouds = [];
  for (let i = 0; i < WORLD.cloudCount; i += 1) {
    clouds.push({
      x: random.range(-1400, 1400),
      y: random.range(WORLD.cloudMinY, WORLD.cloudMaxY),
      z: random.range(-1400, 1400),
      s: random.range(60, 150),
      drift: random.range(2, 6),
    });
  }
  return clouds;
}

/** Fresh state: the aircraft on the runway threshold, engine warm, mission briefed. */
export function createWorld(random) {
  const rings = ringPositions();
  const trees = makeTrees(random);
  const clouds = makeClouds(random);
  const state = {
    random,
    rings,
    trees,
    clouds,
    missionIndex: 0,
    status: STATUS_FLYING,
    time: 0,
    score: 0,
    best: 0,
    ringsPassed: 0,
    nextRing: 0,
    fuel: PLANE.fuelStart,
    damage: 0,
    fuelWarned: false,
    hasFlown: false,
    message: '',
    messageUntil: 0,
    plane: {
      x: WORLD.runway.x,
      y: WORLD.runway.flat + 2,
      z: WORLD.runway.z + WORLD.runway.length / 2 - 30,
      heading: 0,
      pitch: 0,
      roll: 0,
      speed: 0,
      throttle: 0,
      verticalSpeed: 0,
      onGround: true,
    },
  };

  function reset(missionIndex = 0) {
    state.missionIndex = missionIndex;
    state.status = STATUS_FLYING;
    state.time = 0;
    state.score = 0;
    state.ringsPassed = 0;
    state.nextRing = 0;
    state.fuel = PLANE.fuelStart;
    state.damage = 0;
    state.fuelWarned = false;
    state.hasFlown = false;
    state.message = '';
    state.messageUntil = 0;
    const mission = MISSIONS[missionIndex];
    if (mission.id === 'landing') {
      // Touchdown starts on final: 900 m out, 120 m up, lined up on the strip, flying north.
      state.plane = {
        x: WORLD.runway.x,
        y: WORLD.runway.flat + 120,
        z: WORLD.runway.z + WORLD.runway.length / 2 + 900,
        heading: 0,
        pitch: -4,
        roll: 0,
        speed: 55,
        throttle: 0.35,
        verticalSpeed: -4,
        onGround: false,
      };
    } else {
      state.plane = {
        x: WORLD.runway.x,
        y: WORLD.runway.flat + 2,
        z: WORLD.runway.z + WORLD.runway.length / 2 - 30,
        heading: 0,
        pitch: 0,
        roll: 0,
        speed: 0,
        throttle: 0,
        verticalSpeed: 0,
        onGround: true,
      };
    }
  }

  function say(text, seconds = 3) {
    state.message = text;
    state.messageUntil = state.time + seconds;
  }

  /**
   * One fixed step. `ctrl` is { pitch: -1..1 (up positive), roll: -1..1 (right positive),
   * throttle: -1..1 }. Returns event bits for what happened this step.
   */
  function step(dt, ctrl) {
    const p = state.plane;
    const mission = MISSIONS[state.missionIndex];
    let events = 0;
    if (state.status !== STATUS_FLYING) return events;
    state.time += dt;

    // Throttle and speed: the engine pulls toward its target, drag holds it back.
    p.throttle = Math.min(1, Math.max(0, p.throttle + ctrl.throttle * dt * 0.7));
    if (state.fuel <= 0) p.throttle = 0;
    const targetSpeed = PLANE.minSpeed + p.throttle * (PLANE.maxSpeed - PLANE.minSpeed);
    p.speed += (targetSpeed - p.speed) * Math.min(1, dt * 0.55);

    // Attitude: roll and pitch chase the stick, softened near the stall.
    const authority = p.speed < PLANE.stallSpeed ? 0.45 + 0.55 * (p.speed / PLANE.stallSpeed) : 1;
    const rollTarget = ctrl.roll * 62;
    const pitchTarget = ctrl.pitch * 24;
    p.roll += (rollTarget - p.roll) * Math.min(1, dt * 3.2) * authority;
    p.pitch += (pitchTarget - p.pitch) * Math.min(1, dt * 2.4) * authority;

    // A banked turn: the nose follows the bank, faster when the bank is deep.
    // Coordinated-turn rate g * tan(roll) / speed, in degrees per second.
    p.heading += (Math.tan(p.roll * DEG) * G * 1.6) / Math.max(22, p.speed) * dt * (180 / Math.PI);
    p.heading = (p.heading + 360) % 360;

    // Lift and sink: pitch trades speed for height; too slow and she settles, nose down.
    const hRad = p.heading * DEG;
    const pRad = p.pitch * DEG;
    const forward = { x: Math.sin(hRad) * Math.cos(pRad), y: Math.sin(pRad), z: -Math.cos(hRad) * Math.cos(pRad) };
    let sink = 0;
    if (p.speed < PLANE.stallSpeed) {
      sink = (PLANE.stallSpeed - p.speed) * 0.35;
      p.pitch -= (PLANE.stallSpeed - p.speed) * 0.35 * dt;
    }
    p.verticalSpeed = forward.y * p.speed - sink;
    const prev = { x: p.x, y: p.y, z: p.z };
    const wasOnGround = p.onGround;
    p.x += forward.x * p.speed * dt;
    p.y += p.verticalSpeed * dt;
    p.z += forward.z * p.speed * dt;

    // Fuel: the engine drinks with the throttle; empty means gliding home.
    state.fuel = Math.max(0, state.fuel - (PLANE.fuelBurnIdle + p.throttle * PLANE.fuelBurnFull) * dt);
    if (state.fuel < 20 && !state.fuelWarned) {
      state.fuelWarned = true;
      events |= EVENT_FUEL_LOW;
      say('LOW FUEL — find the runway', 4);
    }

    // The rings: crossing the next ring's plane inside its circle counts. The crossing is
    // tested by the sign of the distance along the ring's facing changing, either way —
    // the aircraft meets each ring from the side its course comes from.
    if (mission.id !== 'landing' && state.nextRing < rings.length) {
      const ring = rings[state.nextRing];
      const dPrev = (prev.x - ring.x) * ring.nx + (prev.z - ring.z) * ring.nz;
      const dNow = (p.x - ring.x) * ring.nx + (p.z - ring.z) * ring.nz;
      const crossed = (dPrev < 0) !== (dNow < 0) || dNow === 0;
      if (crossed) {
        const dx = p.x - ring.x;
        const dy = p.y - ring.y;
        const dz = p.z - ring.z;
        const radial = Math.hypot(dx * ring.nz - dz * ring.nx, dy);
        if (radial < ring.r) {
          state.ringsPassed += 1;
          state.nextRing += 1;
          state.score += SCORES.ring;
          events |= EVENT_RING;
          say(`Ring ${state.ringsPassed} of ${rings.length} — +${SCORES.ring}`, 2.5);
          if (state.nextRing >= rings.length) {
            state.score += SCORES.mission;
            if (mission.id === 'sprint') state.score += Math.max(0, Math.round((mission.timeLimit - state.time) * SCORES.timeBonus));
            events |= EVENT_MISSION;
            say(`Course complete — +${SCORES.mission} bonus`, 4);
          }
        }
      }
    }

    // The clock: the sprint ends when it runs out.
    if (mission.id === 'sprint' && mission.timeLimit > 0 && state.time > mission.timeLimit && state.nextRing < rings.length) {
      state.status = STATUS_CRASHED;
      events |= EVENT_TIMEOUT;
      say("Time up — the canyon keeps its rings", 4);
      return events;
    }

    // The ground: a runway is for rolling, not for crashing on. While the wheels are on the
    // strip the aircraft rolls and, once fast with the nose up, lifts off. A gentle arrival
    // on the strip is a landing; anything else into the ground is a crash.
    const ground = heightAt(p.x, p.z);
    if (p.y <= ground + 1.6) {
      const r = WORLD.runway;
      const onStrip = Math.abs(p.x - r.x) < r.width / 2 && Math.abs(p.z - r.z) < r.length / 2;
      if (wasOnGround) {
        // Rolling: bleed speed only when the throttle is low; hold the nose down until
        // fast, then let the stick rotate her off the strip.
        if (p.throttle < 0.3) p.speed = Math.max(0, p.speed - 20 * dt);
        if (p.speed < 30) p.pitch = Math.min(p.pitch, 2);
        if (p.speed > 34 && p.pitch > 3) {
          p.onGround = false;
          state.hasFlown = true;
          p.y = ground + 2.2;
        } else {
          p.y = ground + 1.6;
          p.roll *= 0.9;
          if (state.hasFlown && p.speed < 10 && mission.id !== 'landing') {
            state.status = STATUS_LANDED;
            events |= EVENT_LAND;
            say('On the ground. Press Enter to fly again.', 4);
          }
        }
      } else if (onStrip && p.verticalSpeed > -4.5 && Math.abs(p.roll) < 14 && p.speed < 58) {
        // Touchdown: wheels down, still flying, rolling out.
        p.y = ground + 1.6;
        p.onGround = true;
        p.pitch = 0;
        p.roll *= 0.9;
        if (mission.id === 'landing') {
          state.status = STATUS_LANDED;
          state.score += SCORES.landing;
          events |= EVENT_LAND | EVENT_MISSION;
          say(`Touchdown — +${SCORES.landing}. Beautifully flown.`, 5);
        }
      } else {
        state.status = STATUS_CRASHED;
        state.damage = 100;
        events |= EVENT_CRASH;
        say(p.speed > 60 ? 'Terrain strike — too fast, too low.' : 'Down in the valley. The ridge wins this one.', 5);
      }
    } else if (p.y > ground + 4.5) {
      // Clearly airborne now — the wheels left the ground for good.
      p.onGround = false;
      state.hasFlown = true;
    }
    return events;
  }

  return { state, reset, step, say };
}
