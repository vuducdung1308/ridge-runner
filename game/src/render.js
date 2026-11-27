// The renderer: a small software 3D view over the valley, the aircraft drawn in screen
// space, and a full flight HUD. No library, no images: every pixel comes from the numbers
// in world.js and the palette in config.js.
import { MISSIONS, PALETTE, STEP, VIEW, WORLD } from './config.js';
import { heightAt, STATUS_CRASHED, STATUS_LANDED } from './world.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';

const DEG = Math.PI / 180;

function clamp(v, lo, hi) {
  return Math.min(hi, Math.max(lo, v));
}

function lerp(a, b, t) {
  return a + (b - a) * t;
}

function hexRgb(hex) {
  return [parseInt(hex.slice(1, 3), 16), parseInt(hex.slice(3, 5), 16), parseInt(hex.slice(5, 7), 16)];
}

function shade(hex, f) {
  const [r, g, b] = hexRgb(hex);
  return `rgb(${Math.round(r * f)},${Math.round(g * f)},${Math.round(b * f)})`;
}

function mixHex(a, b, t) {
  const [r1, g1, b1] = hexRgb(a);
  const [r2, g2, b2] = hexRgb(b);
  return `rgb(${Math.round(lerp(r1, r2, t))},${Math.round(lerp(g1, g2, t))},${Math.round(lerp(b1, b2, t))})`;
}

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  let width = VIEW.width;
  let height = VIEW.height;

  function resize() {
    width = canvas.clientWidth || VIEW.width;
    height = canvas.clientHeight || VIEW.height;
    canvas.width = width;
    canvas.height = height;
  }
  resize();
  window.addEventListener('resize', resize);

  // ---- camera ---------------------------------------------------------------
  function cameraFor(state) {
    const p = state.plane;
    const h = p.heading * DEG;
    const pitch = p.pitch * DEG;
    const fwd = { x: Math.sin(h) * Math.cos(pitch), y: Math.sin(pitch), z: -Math.cos(h) * Math.cos(pitch) };
    const pos = {
      x: p.x - fwd.x * 14,
      y: p.y - fwd.y * 14 + 5.2,
      z: p.z - fwd.z * 14,
    };
    const look = { x: p.x + fwd.x * 26, y: p.y + fwd.y * 26 - 0.6, z: p.z + fwd.z * 26 };
    let f = { x: look.x - pos.x, y: look.y - pos.y, z: look.z - pos.z };
    const fl = Math.hypot(f.x, f.y, f.z) || 1;
    f = { x: f.x / fl, y: f.y / fl, z: f.z / fl };
    // right = the camera's right hand: for a northward look it is east. (f x up would
    // point the other way; the cross product here keeps right, up and forward a
    // right-handed set, so the world does not render upside down.)
    let right = { x: -f.z, y: 0, z: f.x };
    const rl = Math.hypot(right.x, right.z) || 1;
    right = { x: right.x / rl, y: 0, z: right.z / rl };
    let up = {
      x: right.y * f.z - right.z * f.y,
      y: right.z * f.x - right.x * f.z,
      z: right.x * f.y - right.y * f.x,
    };
    // Lean the camera into the bank, a third as far as the aircraft, so turns feel flown.
    const cr = -p.roll * DEG * 0.35;
    const cos = Math.cos(cr);
    const sin = Math.sin(cr);
    const right2 = { x: right.x * cos - up.x * sin, y: right.y * cos - up.y * sin, z: right.z * cos - up.z * sin };
    const up2 = { x: right.x * sin + up.x * cos, y: right.y * sin + up.y * cos, z: right.z * sin + up.z * cos };
    return { pos, fwd: f, right: right2, up: up2, focal: (height / 2) / Math.tan((VIEW.fov / 2) * DEG) };
  }

  function project(cam, x, y, z) {
    const dx = x - cam.pos.x;
    const dy = y - cam.pos.y;
    const dz = z - cam.pos.z;
    const vx = dx * cam.right.x + dy * cam.right.y + dz * cam.right.z;
    const vy = dx * cam.up.x + dy * cam.up.y + dz * cam.up.z;
    let vz = dx * cam.fwd.x + dy * cam.fwd.y + dz * cam.fwd.z;
    if (vz < 0.6) return null;
    vz = Math.max(vz, 1.5);
    return { x: width / 2 + (cam.focal * vx) / vz, y: height / 2 - (cam.focal * vy) / vz, d: vz };
  }

  // A sightline from the camera to a point: true when no ridge stands between them.
  function lineOfSight(cam, x, y, z) {
    for (let t = 0.15; t < 0.95; t += 0.15) {
      const px = cam.pos.x + (x - cam.pos.x) * t;
      const py = cam.pos.y + (y - cam.pos.y) * t;
      const pz = cam.pos.z + (z - cam.pos.z) * t;
      if (py < heightAt(px, pz) + 2) return false;
    }
    return true;
  }

  // ---- sky ------------------------------------------------------------------
  function drawSky(state, cam) {
    const g = ctx.createLinearGradient(0, 0, 0, height);
    g.addColorStop(0, PALETTE.skyTop);
    g.addColorStop(0.55, PALETTE.skyMid);
    g.addColorStop(0.8, PALETTE.skyLow);
    g.addColorStop(1, PALETTE.skyLow);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, width, height);
    // The sun hangs low to the west; the far ridges sit under the horizon line.
    const sunX = width * 0.78;
    const sunY = height * 0.2;
    const glow = ctx.createRadialGradient(sunX, sunY, 4, sunX, sunY, 130);
    glow.addColorStop(0, 'rgba(255,243,196,0.95)');
    glow.addColorStop(0.25, 'rgba(255,220,140,0.55)');
    glow.addColorStop(1, 'rgba(255,220,140,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(sunX - 140, sunY - 140, 280, 280);
    ctx.fillStyle = PALETTE.sun;
    ctx.beginPath();
    ctx.arc(sunX, sunY, 26, 0, Math.PI * 2);
    ctx.fill();
    // Far ridge silhouettes, sliding sideways with the heading so they feel distant.
    const heading = state.plane.heading;
    for (let layer = 0; layer < 3; layer += 1) {
      const base = height * (0.52 + layer * 0.05);
      const amp = 26 - layer * 6;
      const shift = (((heading * 4 + layer * 220) % 900) + 900) % 900;
      ctx.fillStyle = `rgba(70, 90, 110, ${0.5 - layer * 0.13})`;
      ctx.beginPath();
      ctx.moveTo(-20, height);
      for (let x = -20; x <= width + 20; x += 60) {
        const y = base + Math.sin((x + shift + layer * 160) * 0.006) * amp + Math.sin((x + shift) * 0.017) * amp * 0.4;
        ctx.lineTo(x, y);
      }
      ctx.lineTo(width + 20, height);
      ctx.closePath();
      ctx.fill();
    }
  }

  // ---- terrain ---------------------------------------------------------------
  function terrainColor(x, z, h, slope) {
    let base;
    if (h < WORLD.waterLevel + 1.5) base = '#c2b280';
    else if (h < 34) base = PALETTE.terrainLow;
    else if (h < 62) base = PALETTE.terrainMid;
    else if (h < 92) base = PALETTE.terrainHigh;
    else if (h < 118) base = PALETTE.terrainRock;
    else base = PALETTE.terrainSnow;
    if (h < WORLD.waterLevel + 0.6) base = PALETTE.water;
    const sun = 0.82 + 0.18 * clamp(1 - slope * 2.2, 0, 1);
    return shade(base, sun);
  }

  function drawTerrain(state, cam) {
    const p = state.plane;
    const cell = WORLD.terrainCell;
    const half = WORLD.terrainHalf;
    const cx = Math.round(p.x / cell) * cell;
    const cz = Math.round(p.z / cell) * cell;
    // Heights for the grid, one row at a time; far rows are painted first.
    const rows = [];
    for (let j = half; j >= -half; j -= 1) {
      const row = [];
      for (let i = -half; i <= half; i += 1) {
        const x = cx + i * cell;
        const z = cz + j * cell;
        row.push({ x, z, h: heightAt(x, z) });
      }
      rows.push(row);
    }
    for (let r = 0; r < rows.length - 1; r += 1) {
      const rowA = rows[r];
      const rowB = rows[r + 1];
      for (let i = 0; i < rowA.length - 1; i += 1) {
        const a = rowA[i];
        const b = rowA[i + 1];
        const c = rowB[i];
        const d = rowB[i + 1];
        const pa = project(cam, a.x, a.h, a.z);
        const pb = project(cam, b.x, b.h, b.z);
        const pc = project(cam, c.x, c.h, c.z);
        const pd = project(cam, d.x, d.h, d.z);
        if (!pa || !pb || !pc || !pd) continue;
        const midH = (a.h + b.h + c.h + d.h) / 4;
        const slope = Math.abs(a.h - d.h) / (cell * 1.4);
        const col = terrainColor((a.x + d.x) / 2, (a.z + d.z) / 2, midH, slope);
        ctx.fillStyle = col;
        ctx.beginPath();
        ctx.moveTo(pa.x, pa.y);
        ctx.lineTo(pb.x, pb.y);
        ctx.lineTo(pd.x, pd.y);
        ctx.lineTo(pc.x, pc.y);
        ctx.closePath();
        ctx.fill();
      }
    }
  }

  function drawRunway(state, cam) {
    const r = WORLD.runway;
    const y = r.flat + 0.4;
    const hw = r.width / 2;
    const z0 = r.z - r.length / 2;
    const z1 = r.z + r.length / 2;
    const corners = [
      project(cam, r.x - hw, y, z0),
      project(cam, r.x + hw, y, z0),
      project(cam, r.x + hw, y, z1),
      project(cam, r.x - hw, y, z1),
    ];
    if (corners.some((c) => !c)) return;
    ctx.fillStyle = PALETTE.runway;
    ctx.beginPath();
    ctx.moveTo(corners[0].x, corners[0].y);
    for (let i = 1; i < 4; i += 1) ctx.lineTo(corners[i].x, corners[i].y);
    ctx.closePath();
    ctx.fill();
    // Centreline dashes and the two threshold bars.
    for (let z = z0 + 30; z < z1 - 10; z += 40) {
      const a = project(cam, r.x - 1.2, y + 0.1, z);
      const b = project(cam, r.x + 1.2, y + 0.1, z);
      const c = project(cam, r.x + 1.2, y + 0.1, z + 18);
      const d = project(cam, r.x - 1.2, y + 0.1, z + 18);
      if (!a || !b || !c || !d) continue;
      ctx.fillStyle = PALETTE.runwayMark;
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.lineTo(c.x, c.y);
      ctx.lineTo(d.x, d.y);
      ctx.closePath();
      ctx.fill();
    }
  }

  // ---- rings, trees, clouds ---------------------------------------------------
  function drawRing(cam, ring, isNext, passed, time) {
    const centre = project(cam, ring.x, ring.y, ring.z);
    if (!centre) return;
    const edge = project(cam, ring.x + ring.r, ring.y, ring.z);
    if (!edge) return;
    const radius = Math.abs(edge.x - centre.x);
    if (radius < 3) return;
    const seen = lineOfSight(cam, ring.x, ring.y, ring.z);
    const alpha = seen ? 1 : 0.22;
    const pulse = isNext ? 0.75 + 0.25 * Math.sin(time * 5) : 1;
    const color = passed ? PALETTE.hudOk : isNext ? PALETTE.ringNext : PALETTE.ring;
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.strokeStyle = color;
    ctx.lineWidth = Math.max(2.5, radius * (isNext ? 0.16 : 0.1) * pulse);
    ctx.shadowColor = color;
    ctx.shadowBlur = 22 * pulse;
    ctx.beginPath();
    ctx.arc(centre.x, centre.y, radius, 0, Math.PI * 2);
    ctx.stroke();
    if (isNext) {
      ctx.shadowBlur = 0;
      ctx.strokeStyle = '#fff8e0';
      ctx.lineWidth = Math.max(1.5, radius * 0.05);
      ctx.beginPath();
      ctx.arc(centre.x, centre.y, radius, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.shadowBlur = 0;
    ctx.globalAlpha = alpha * 0.12;
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(centre.x, centre.y, radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function drawTree(cam, tree) {
    const base = project(cam, tree.x, tree.y, tree.z);
    const tip = project(cam, tree.x, tree.y + tree.s, tree.z);
    if (!base || !tip || base.d < 40) return;
    if (!lineOfSight(cam, tree.x, tree.y + tree.s * 0.5, tree.z)) return;
    const w = Math.max(1.5, Math.abs(tip.y - base.y) * 0.42);
    ctx.fillStyle = '#2d5a2e';
    ctx.beginPath();
    ctx.moveTo(tip.x, tip.y);
    ctx.lineTo(base.x - w, base.y);
    ctx.lineTo(base.x + w, base.y);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#3a7038';
    ctx.beginPath();
    ctx.moveTo(tip.x, tip.y + Math.abs(tip.y - base.y) * 0.45);
    ctx.lineTo(base.x - w * 0.7, base.y - Math.abs(tip.y - base.y) * 0.25);
    ctx.lineTo(base.x + w * 0.7, base.y - Math.abs(tip.y - base.y) * 0.25);
    ctx.closePath();
    ctx.fill();
  }

  function drawCloud(cam, cloud, time) {
    const x = cloud.x + cloud.drift * time;
    const c = project(cam, x, cloud.y, cloud.z);
    if (!c || c.d > 1600) return;
    const s = cloud.s * (cam.focal / c.d) * 0.02;
    if (s < 4) return;
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.beginPath();
    ctx.ellipse(c.x, c.y, s, s * 0.42, 0, 0, Math.PI * 2);
    ctx.ellipse(c.x - s * 0.7, c.y + s * 0.1, s * 0.6, s * 0.32, 0, 0, Math.PI * 2);
    ctx.ellipse(c.x + s * 0.7, c.y + s * 0.08, s * 0.65, s * 0.34, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // ---- the aircraft ------------------------------------------------------------
  function drawPlane(state) {
    const p = state.plane;
    const cx = width / 2;
    const cy = height * 0.62;
    const s = Math.min(width, height) / 720;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(p.roll * DEG);
    ctx.scale(s, s);
    // Tail, wings, fuselage, canopy, prop: a home-built single-prop tourer, seen from
    // behind and above — tail nearest the camera at the bottom, nose away at the top.
    ctx.fillStyle = PALETTE.planeTrim;
    ctx.beginPath();
    ctx.moveTo(-8, 52);
    ctx.lineTo(-26, 78);
    ctx.lineTo(-14, 78);
    ctx.lineTo(-4, 56);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(8, 52);
    ctx.lineTo(26, 78);
    ctx.lineTo(14, 78);
    ctx.lineTo(4, 56);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = PALETTE.planeBody;
    ctx.beginPath();
    ctx.moveTo(-52, -6);
    ctx.lineTo(-16, 8);
    ctx.lineTo(16, 8);
    ctx.lineTo(52, -6);
    ctx.lineTo(16, -14);
    ctx.lineTo(-16, -14);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = PALETTE.planeTrim;
    ctx.beginPath();
    ctx.moveTo(-52, -6);
    ctx.lineTo(-16, 8);
    ctx.lineTo(-16, 0);
    ctx.lineTo(-52, -10);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(52, -6);
    ctx.lineTo(16, 8);
    ctx.lineTo(16, 0);
    ctx.lineTo(52, -10);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = PALETTE.planeBody;
    ctx.beginPath();
    ctx.ellipse(0, 6, 13, 62, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = PALETTE.planeGlass;
    ctx.beginPath();
    ctx.ellipse(0, 34, 8, 20, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = PALETTE.planeTrim;
    ctx.beginPath();
    ctx.ellipse(0, -34, 9, 16, 0, 0, Math.PI * 2);
    ctx.fill();
    // Propeller blur at the far nose, and the two navigation lights.
    ctx.fillStyle = 'rgba(220,225,230,0.5)';
    ctx.beginPath();
    ctx.ellipse(0, -56, 20, 5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ff4d4d';
    ctx.beginPath();
    ctx.arc(-52, -6, 2.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#4dff88';
    ctx.beginPath();
    ctx.arc(52, -6, 2.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // ---- HUD ----------------------------------------------------------------------
  function text(str, x, y, size = 16, color = PALETTE.hud, align = 'left', weight = 600) {
    ctx.font = `${weight} ${size}px system-ui, sans-serif`;
    ctx.fillStyle = color;
    ctx.textAlign = align;
    ctx.textBaseline = 'middle';
    ctx.fillText(str, x, y);
  }

  function drawAttitude(state) {
    const p = state.plane;
    const cx = 92;
    const cy = height - 96;
    const r = 56;
    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.clip();
    ctx.translate(cx, cy);
    ctx.rotate(-p.roll * DEG);
    const pitchPx = clamp(p.pitch, -30, 30) * 2.2;
    ctx.fillStyle = '#4a90c2';
    ctx.fillRect(-r - 4, -r - 4 - pitchPx, r * 2 + 8, r + 4 + pitchPx);
    ctx.fillStyle = '#8a6a42';
    ctx.fillRect(-r - 4, pitchPx, r * 2 + 8, r + 4 - pitchPx);
    ctx.strokeStyle = 'rgba(255,255,255,0.85)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-r, -pitchPx);
    ctx.lineTo(r, -pitchPx);
    ctx.stroke();
    ctx.lineWidth = 1;
    for (const deg of [-20, -10, 10, 20]) {
      const y = -pitchPx - deg * 2.2;
      ctx.beginPath();
      ctx.moveTo(-16, y);
      ctx.lineTo(16, y);
      ctx.stroke();
    }
    ctx.restore();
    ctx.strokeStyle = PALETTE.hud;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = PALETTE.hudWarn;
    ctx.beginPath();
    ctx.moveTo(cx - 14, cy);
    ctx.lineTo(cx - 4, cy);
    ctx.lineTo(cx, cy + 4);
    ctx.lineTo(cx + 4, cy);
    ctx.lineTo(cx + 14, cy);
    ctx.lineTo(cx + 8, cy + 8);
    ctx.lineTo(cx - 8, cy + 8);
    ctx.closePath();
    ctx.fill();
    text('ATT', cx, cy + r + 14, 11, PALETTE.hudDim, 'center');
  }

  function drawTape(x, y, h, value, unit, format) {
    ctx.fillStyle = 'rgba(8,16,26,0.55)';
    ctx.fillRect(x - 34, y - h / 2, 68, h);
    ctx.strokeStyle = 'rgba(234,246,255,0.35)';
    ctx.strokeRect(x - 34, y - h / 2, 68, h);
    text(format(value), x, y, 18, PALETTE.hud, 'center');
    text(unit, x, y + h / 2 + 14, 11, PALETTE.hudDim, 'center');
  }

  function drawCompass(state) {
    const p = state.plane;
    const cx = width / 2;
    const y = 26;
    const names = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
    ctx.fillStyle = 'rgba(8,16,26,0.55)';
    ctx.fillRect(cx - 190, 8, 380, 36);
    for (let d = -60; d <= 60; d += 15) {
      const hdg = (Math.round(p.heading + d) + 360) % 360;
      const x = cx + d * 3;
      const major = hdg % 45 === 0;
      ctx.strokeStyle = major ? PALETTE.hud : PALETTE.hudDim;
      ctx.beginPath();
      ctx.moveTo(x, y + 8);
      ctx.lineTo(x, y + (major ? 18 : 13));
      ctx.stroke();
      if (major) text(names[Math.round(hdg / 45) % 8], x, y - 6, 12, PALETTE.hud, 'center');
    }
    ctx.fillStyle = PALETTE.hudWarn;
    ctx.beginPath();
    ctx.moveTo(cx - 6, 8);
    ctx.lineTo(cx + 6, 8);
    ctx.lineTo(cx, 16);
    ctx.closePath();
    ctx.fill();
    text(`${String(Math.round(p.heading)).padStart(3, '0')}°`, cx, y + 26, 13, PALETTE.hud, 'center');
  }

  function drawBars(state) {
    const p = state.plane;
    const x = width - 210;
    const y = height - 118;
    text('THR', x, y, 12, PALETTE.hudDim);
    ctx.fillStyle = 'rgba(8,16,26,0.55)';
    ctx.fillRect(x + 40, y - 8, 150, 14);
    ctx.fillStyle = PALETTE.hudOk;
    ctx.fillRect(x + 40, y - 8, 150 * p.throttle, 14);
    text('FUEL', x, y + 26, 12, PALETTE.hudDim);
    ctx.fillStyle = 'rgba(8,16,26,0.55)';
    ctx.fillRect(x + 40, y + 18, 150, 14);
    ctx.fillStyle = state.fuel < 20 ? PALETTE.hudWarn : PALETTE.hudOk;
    ctx.fillRect(x + 40, y + 18, 150 * (state.fuel / 100), 14);
    text(`${Math.round(state.fuel)}%`, x + 198, y + 26, 12, PALETTE.hud, 'left');
    if (state.damage > 0) {
      text('DMG', x, y + 52, 12, PALETTE.hudDim);
      ctx.fillStyle = 'rgba(8,16,26,0.55)';
      ctx.fillRect(x + 40, y + 44, 150, 14);
      ctx.fillStyle = PALETTE.hudWarn;
      ctx.fillRect(x + 40, y + 44, 150 * (state.damage / 100), 14);
    }
  }

  function drawHud(state, mission) {
    const p = state.plane;
    const alt = Math.max(0, Math.round(p.y - heightAt(p.x, p.z)));
    const spd = Math.round(p.speed * 1.944);
    drawAttitude(state);
    drawTape(64, height / 2, 220, spd, 'KT', (v) => String(v));
    drawTape(width - 64, height / 2, 220, alt, 'FT AGL', (v) => String(Math.round(v * 3.281)));
    drawCompass(state);
    drawBars(state);
    // Objective and score, top left.
    text(`SCORE ${state.score}`, 24, 30, 20, PALETTE.hud);
    text(mission.name.toUpperCase(), 24, 56, 13, PALETTE.hudDim);
    if (mission.id !== 'landing') {
      text(`Rings ${state.ringsPassed} / ${state.rings.length}`, 24, 78, 15, PALETTE.ringNext);
    } else {
      text(state.status === STATUS_LANDED ? 'Landed — well flown' : 'Land on the runway', 24, 78, 15, PALETTE.ringNext);
    }
    if (mission.id === 'sprint' && mission.timeLimit > 0) {
      const left = Math.max(0, mission.timeLimit - state.time);
      text(`TIME ${Math.floor(left / 60)}:${String(Math.floor(left % 60)).padStart(2, '0')}`, 24, 100, 15, left < 30 ? PALETTE.hudWarn : PALETTE.hud);
    }
    // Next-ring pointer: a small arrow at the screen edge toward the next ring.
    if (mission.id !== 'landing' && state.nextRing < state.rings.length) {
      const ring = state.rings[state.nextRing];
      const dx = ring.x - p.x;
      const dz = ring.z - p.z;
      const bearing = (Math.atan2(dx, -dz) / DEG + 360) % 360;
      let rel = ((bearing - p.heading + 540) % 360) - 180;
      const dist = Math.round(Math.hypot(dx, dz));
      text(`NEXT RING ${dist}m ${rel > 0 ? '►' : '◄'}`, width / 2, 64, 14, PALETTE.ringNext, 'center');
    }
    // Warnings, centre top.
    const warnings = [];
    if (p.speed < 32 && !p.onGround) warnings.push('STALL');
    if (p.verticalSpeed < -9 && alt < 120) warnings.push('PULL UP');
    if (state.fuel < 20) warnings.push('LOW FUEL');
    if (warnings.length > 0 && Math.floor(state.time * 2) % 2 === 0) {
      text(warnings.join('  •  '), width / 2, 96, 20, PALETTE.hudWarn, 'center');
    }
    // Centre reticle and the pilot's message line.
    ctx.strokeStyle = 'rgba(234,246,255,0.8)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(width / 2 - 10, height * 0.62);
    ctx.lineTo(width / 2 + 10, height * 0.62);
    ctx.moveTo(width / 2, height * 0.62 - 10);
    ctx.lineTo(width / 2, height * 0.62 + 10);
    ctx.stroke();
    if (state.message && state.time < state.messageUntil) {
      text(state.message, width / 2, height - 160, 17, PALETTE.hud, 'center');
    }
  }

  function drawTitle(state, best) {
    ctx.fillStyle = 'rgba(6,12,20,0.45)';
    ctx.fillRect(0, 0, width, height);
    text('RIDGE RUNNER', width / 2, height * 0.3, 64, PALETTE.hud, 'center', 800);
    text('A chase-view flight game over the valley — rings, canyon, runway.', width / 2, height * 0.3 + 48, 18, PALETTE.hudDim, 'center', 400);
    const missions = MISSIONS;
    const y0 = height * 0.44;
    missions.forEach((m, i) => {
      const y = y0 + i * 62;
      const selected = i === state.missionIndex;
      if (selected) {
        ctx.fillStyle = 'rgba(255,176,32,0.16)';
        ctx.fillRect(width / 2 - 300, y - 24, 600, 48);
        ctx.strokeStyle = PALETTE.ring;
        ctx.strokeRect(width / 2 - 300, y - 24, 600, 48);
      }
      text(`${i + 1}. ${m.name}`, width / 2 - 280, y, 20, selected ? PALETTE.ringNext : PALETTE.hud, 'left');
      text(m.blurb, width / 2 + 40, y, 14, PALETTE.hudDim, 'left', 400);
    });
    text('Press 1, 2 or 3 to pick a mission — Enter or click to fly.', width / 2, y0 + missions.length * 62 + 20, 16, PALETTE.hud, 'center', 400);
    text('Arrows steer · Shift / Ctrl throttle · P pause · M sound', width / 2, y0 + missions.length * 62 + 48, 14, PALETTE.hudDim, 'center', 400);
    if (best > 0) text(`Best score ${best}`, width / 2, y0 + missions.length * 62 + 80, 15, PALETTE.ringNext, 'center');
  }

  function drawOver(state, best) {
    ctx.fillStyle = 'rgba(6,12,20,0.55)';
    ctx.fillRect(0, 0, width, height);
    const crashed = state.status === STATUS_CRASHED;
    text(crashed ? 'DOWN IN THE VALLEY' : 'MISSION COMPLETE', width / 2, height * 0.36, 44, crashed ? PALETTE.hudWarn : PALETTE.hudOk, 'center', 800);
    text(`Score ${state.score}   ·   Rings ${state.ringsPassed} / ${state.rings.length}   ·   Time ${Math.round(state.time)}s`, width / 2, height * 0.36 + 46, 18, PALETTE.hud, 'center', 400);
    if (state.score > best) text('New best score!', width / 2, height * 0.36 + 78, 17, PALETTE.ringNext, 'center');
    else text(`Best ${best}`, width / 2, height * 0.36 + 78, 15, PALETTE.hudDim, 'center', 400);
    text('Press Enter or click to fly again.', width / 2, height * 0.36 + 118, 16, PALETTE.hud, 'center', 400);
  }

  function drawPaused() {
    ctx.fillStyle = 'rgba(6,12,20,0.55)';
    ctx.fillRect(0, 0, width, height);
    text('PAUSED', width / 2, height / 2 - 10, 40, PALETTE.hud, 'center', 800);
    text('Press P or Enter to keep flying.', width / 2, height / 2 + 30, 16, PALETTE.hudDim, 'center', 400);
  }

  function draw(state, screen, best) {
    const mission = MISSIONS[state.missionIndex];
    const cam = cameraFor(state);
    drawSky(state, cam);
    drawTerrain(state, cam);
    drawRunway(state, cam);
    // Sprites sorted far to near: clouds, trees, then the rings on top.
    const sprites = [];
    for (const cloud of state.clouds) {
      const c = project(cam, cloud.x + cloud.drift * state.time, cloud.y, cloud.z);
      if (c) sprites.push({ d: c.d, kind: 'cloud', item: cloud });
    }
    for (const tree of state.trees) {
      const dx = tree.x - state.plane.x;
      const dz = tree.z - state.plane.z;
      if (dx * dx + dz * dz > 900 * 900) continue;
      const c = project(cam, tree.x, tree.y, tree.z);
      if (c) sprites.push({ d: c.d, kind: 'tree', item: tree });
    }
    sprites.sort((a, b) => b.d - a.d);
    for (const s of sprites) {
      if (s.kind === 'cloud') drawCloud(cam, s.item, state.time);
      else drawTree(cam, s.item);
    }
    for (let i = state.rings.length - 1; i >= 0; i -= 1) {
      const ring = state.rings[i];
      drawRing(cam, ring, i === state.nextRing, i < state.nextRing, state.time);
    }
    if (screen !== SCREEN_TITLE) drawPlane(state);
    if (screen === SCREEN_PLAY || screen === SCREEN_PAUSED) drawHud(state, mission);
    if (screen === SCREEN_TITLE) drawTitle(state, best);
    if (screen === SCREEN_OVER) drawOver(state, best);
    if (screen === SCREEN_PAUSED) drawPaused();
  }

  return { draw, resize };
}
