// Renderer: a hand-built pseudo-3D canvas scene. World points are rotated
// into camera space and projected with one focal length; the ground is a
// projected tile field, scenery is shaded billboards sorted far-to-near,
// and the aeroplane is drawn as a detailed chase-view sprite with a
// spinning propeller, nav lights and boost flames.

import { RUNWAY, terrainHeight } from "./world.js";
import { clamp } from "./aircraft.js";

export const VIEW = { width: 1280, height: 800, focal: 820 };

export function makeProjector(plane, cameraMode) {
  const sinH = Math.sin(plane.heading);
  const cosH = Math.cos(plane.heading);
  const camAlt = plane.altitude + (cameraMode === "cockpit" ? 3 : 14);
  const horizon = VIEW.height * 0.46 + plane.pitch * 330;
  const roll = -plane.bank * 0.55;
  const cosR = Math.cos(roll);
  const sinR = Math.sin(roll);
  return function project(x, y, z) {
    const dx = x - plane.x;
    const dz = z - plane.z;
    const forward = dx * sinH + dz * cosH;
    const right = dx * cosH - dz * sinH;
    if (forward < 8) return null;
    const scale = VIEW.focal / forward;
    let sx = VIEW.width / 2 + right * scale;
    let sy = horizon - (y - camAlt) * scale;
    const cx = VIEW.width / 2;
    const cy = VIEW.height / 2;
    const rx = sx - cx;
    const ry = sy - cy;
    sx = cx + rx * cosR - ry * sinR;
    sy = cy + rx * sinR + ry * cosR;
    return { x: sx, y: sy, scale, forward, right };
  };
}

export function drawScene(ctx, view) {
  const { course, plane, time } = view;
  const palette = course.palette;
  const project = makeProjector(plane, view.cameraMode);
  drawSky(ctx, palette, plane, time, course);
  drawFarRidges(ctx, palette, plane, course);
  drawGround(ctx, view, project);
  drawRunway(ctx, view, project);
  drawProps(ctx, view, project);
  drawRings(ctx, view, project);
  drawClouds(ctx, view, project);
  if (view.cameraMode === "cockpit") drawCockpit(ctx, view);
  else drawAircraft(ctx, view);
  drawVignette(ctx, palette);
}

function drawSky(ctx, palette, plane, time, course) {
  const gradient = ctx.createLinearGradient(0, 0, 0, VIEW.height * 0.72);
  gradient.addColorStop(0, palette.skyTop);
  gradient.addColorStop(0.55, palette.skyMid);
  gradient.addColorStop(1, palette.skyLow);
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);

  if (palette.night > 0.3) {
    ctx.fillStyle = "rgba(255,255,255,.85)";
    for (let i = 0; i < 130; i += 1) {
      const sx = (i * 173.3 - plane.heading * 420) % VIEW.width;
      const sy = (i * 97.7) % 340;
      const twinkle = 0.45 + 0.55 * Math.abs(Math.sin(time * 1.4 + i));
      ctx.globalAlpha = twinkle * palette.night;
      ctx.fillRect((sx + VIEW.width) % VIEW.width, sy, i % 7 === 0 ? 2.4 : 1.4, 1.4);
    }
    ctx.globalAlpha = 1;
  }
  if (course.id === "peaks") drawAurora(ctx, time, plane.heading);

  // Sun (or moon) rides at a fixed bearing so turns swing it across the sky.
  const sunBearing = course.id === "city" ? 0.7 : course.id === "canyon" ? -0.55 : 0.35;
  let delta = sunBearing - plane.heading;
  while (delta > Math.PI) delta -= Math.PI * 2;
  while (delta < -Math.PI) delta += Math.PI * 2;
  const sunX = VIEW.width / 2 + Math.tan(delta) * VIEW.focal;
  const sunY = VIEW.height * (course.id === "city" ? 0.16 : 0.3) + plane.pitch * 300;
  if (sunX > -260 && sunX < VIEW.width + 260) {
    const glow = ctx.createRadialGradient(sunX, sunY, 8, sunX, sunY, 240);
    glow.addColorStop(0, palette.sunGlow);
    glow.addColorStop(1, "rgba(255,255,255,0)");
    ctx.fillStyle = glow;
    ctx.fillRect(sunX - 250, sunY - 250, 500, 500);
    ctx.beginPath();
    ctx.arc(sunX, sunY, course.id === "city" ? 34 : 46, 0, Math.PI * 2);
    ctx.fillStyle = palette.sun;
    ctx.fill();
    if (course.id === "city") {
      ctx.beginPath();
      ctx.arc(sunX + 16, sunY - 8, 30, 0, Math.PI * 2);
      ctx.fillStyle = palette.skyTop;
      ctx.globalAlpha = 0.55;
      ctx.fill();
      ctx.globalAlpha = 1;
    }
  }
}

function drawAurora(ctx, time, heading) {
  ctx.save();
  ctx.globalCompositeOperation = "lighter";
  for (let band = 0; band < 3; band += 1) {
    ctx.beginPath();
    for (let x = -40; x <= VIEW.width + 40; x += 32) {
      const wave = Math.sin(x * 0.006 + time * 0.35 + band * 1.7 - heading * 2) * 34;
      const y = 66 + band * 42 + wave;
      if (x === -40) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    for (let x = VIEW.width + 40; x >= -40; x -= 32) {
      const wave = Math.sin(x * 0.006 + time * 0.35 + band * 1.7 - heading * 2) * 34;
      ctx.lineTo(x, 150 + band * 42 + wave);
    }
    ctx.closePath();
    const gradient = ctx.createLinearGradient(0, 40, 0, 240);
    gradient.addColorStop(0, "rgba(90,255,190,0)");
    gradient.addColorStop(0.5, `rgba(90,255,190,${0.11 - band * 0.03})`);
    gradient.addColorStop(1, "rgba(90,180,255,0)");
    ctx.fillStyle = gradient;
    ctx.fill();
  }
  ctx.restore();
}

function drawFarRidges(ctx, palette, plane, course) {
  const layers = [
    { base: 0.44, amp: 74, color: palette.far, speed: 260, seed: 3 },
    { base: 0.475, amp: 52, color: palette.mid, speed: 460, seed: 11 },
  ];
  for (const layer of layers) {
    ctx.beginPath();
    ctx.moveTo(-20, VIEW.height);
    for (let x = -20; x <= VIEW.width + 20; x += 26) {
      const world = x + plane.heading * layer.speed + layer.seed * 900;
      const ridge = Math.abs(Math.sin(world * 0.004)) * layer.amp
        + Math.abs(Math.sin(world * 0.011 + 2)) * layer.amp * 0.45;
      const y = VIEW.height * layer.base - ridge + plane.pitch * 300;
      ctx.lineTo(x, y);
      if (course.id === "peaks" && layer.seed === 3) {
        ctx.lineTo(x + 8, y + 16);
      }
    }
    ctx.lineTo(VIEW.width + 20, VIEW.height);
    ctx.closePath();
    ctx.fillStyle = layer.color;
    ctx.globalAlpha = layer.seed === 3 ? 0.75 : 0.92;
    ctx.fill();
    ctx.globalAlpha = 1;
  }
}

function tileColour(course, palette, gx, gz) {
  const checker = ((gx + gz) % 2 + 2) % 2 === 0;
  if (course.id === "coast") {
    if (gx * 160 > 620) return checker ? palette.water : "#2399ad";
    if (gx * 160 > 430) return checker ? "#e8d29a" : "#e2c98e";
    return checker ? palette.groundA : palette.groundB;
  }
  if (course.id === "canyon") {
    return checker ? "#c47a49" : "#bb7143";
  }
  if (course.id === "city") {
    if (gz * 160 > 2500) return checker ? palette.water : "#123a63";
    return checker ? palette.groundA : palette.groundB;
  }
  return checker ? palette.groundA : palette.groundB;
}

function drawGround(ctx, view, project) {
  const { course, plane } = view;
  const palette = course.palette;
  ctx.fillStyle = palette.groundB;
  ctx.fillRect(0, VIEW.height * 0.44, VIEW.width, VIEW.height * 0.56);
  const step = 160;
  const minGx = Math.floor((plane.x - 3000) / step);
  const maxGx = Math.ceil((plane.x + 3000) / step);
  const minGz = Math.floor((plane.z - 500) / step);
  const maxGz = Math.ceil((plane.z + 4600) / step);
  const tiles = [];
  for (let gz = minGz; gz <= maxGz; gz += 1) {
    for (let gx = minGx; gx <= maxGx; gx += 1) {
      const corners = [
        project(gx * step, 0, gz * step),
        project((gx + 1) * step, 0, gz * step),
        project((gx + 1) * step, 0, (gz + 1) * step),
        project(gx * step, 0, (gz + 1) * step),
      ];
      if (corners.some((corner) => !corner)) continue;
      const depth = corners[0].forward;
      if (depth > 4600) continue;
      if (corners.every((c) => c.x < -80 || c.x > VIEW.width + 80)) continue;
      tiles.push({ corners, depth, colour: tileColour(course, palette, gx, gz) });
    }
  }
  tiles.sort((a, b) => b.depth - a.depth);
  for (const tile of tiles) {
    ctx.beginPath();
    tile.corners.forEach((corner, index) => {
      if (index === 0) ctx.moveTo(corner.x, corner.y);
      else ctx.lineTo(corner.x, corner.y);
    });
    ctx.closePath();
    ctx.fillStyle = tile.colour;
    ctx.fill();
    if (view.course.id === "city") {
      ctx.strokeStyle = "rgba(255,190,90,.38)";
      ctx.lineWidth = 1;
      ctx.stroke();
    }
  }
  // Distance haze melts the tile field into the horizon.
  const haze = ctx.createLinearGradient(0, VIEW.height * 0.4, 0, VIEW.height * 0.66);
  haze.addColorStop(0, palette.fog);
  haze.addColorStop(1, "rgba(255,255,255,0)");
  ctx.fillStyle = haze;
  ctx.fillRect(0, VIEW.height * 0.4, VIEW.width, VIEW.height * 0.3);
}

function drawRunway(ctx, view, project) {
  const corners = [
    project(-RUNWAY.halfWidth, 0.4, RUNWAY.zNear),
    project(RUNWAY.halfWidth, 0.4, RUNWAY.zNear),
    project(RUNWAY.halfWidth, 0.4, RUNWAY.zFar),
    project(-RUNWAY.halfWidth, 0.4, RUNWAY.zFar),
  ];
  if (corners.some((corner) => !corner)) {
    // Standing on the strip: draw it as a ground wedge under the nose.
    if (Math.abs(view.plane.x) < 120 && view.plane.z > RUNWAY.zNear - 200 && view.plane.z < RUNWAY.zFar) {
      drawRunwayWedge(ctx, view);
    }
    return;
  }
  ctx.beginPath();
  corners.forEach((corner, index) => index === 0 ? ctx.moveTo(corner.x, corner.y) : ctx.lineTo(corner.x, corner.y));
  ctx.closePath();
  ctx.fillStyle = "#2b3138";
  ctx.fill();
  ctx.strokeStyle = "rgba(255,255,255,.85)";
  ctx.lineWidth = 2;
  ctx.stroke();
  // Threshold piano keys and centreline dashes.
  ctx.fillStyle = "#f4f7fa";
  for (let i = -3; i <= 3; i += 1) {
    if (i === 0) continue;
    quad(ctx, project, i * 6 - 1.6, RUNWAY.zNear + 14, i * 6 + 1.6, RUNWAY.zNear + 58);
  }
  for (let z = RUNWAY.zNear + 90; z < RUNWAY.zFar - 40; z += 72) {
    quad(ctx, project, -1.1, z, 1.1, z + 38);
  }
  // Edge lights and a green threshold bar.
  for (let z = RUNWAY.zNear; z <= RUNWAY.zFar; z += 80) {
    for (const side of [-1, 1]) {
      const point = project(side * (RUNWAY.halfWidth + 3), 1.2, z);
      if (!point) continue;
      glowDot(ctx, point.x, point.y, Math.max(1.6, point.scale * 1.4), "#ffd166");
    }
  }
  for (let x = -RUNWAY.halfWidth; x <= RUNWAY.halfWidth; x += 8) {
    const point = project(x, 1.2, RUNWAY.zNear);
    if (point) glowDot(ctx, point.x, point.y, Math.max(1.8, point.scale * 1.6), "#4dff88");
  }
  // PAPI-style approach lights beside the touchdown zone.
  ["#ffffff", "#ffffff", "#ff4444", "#ff4444"].forEach((colour, index) => {
    const point = project(-RUNWAY.halfWidth - 12 - index * 5, 1.6, RUNWAY.touchdownZ);
    if (point) glowDot(ctx, point.x, point.y, Math.max(2, point.scale * 2), colour);
  });
}

function quad(ctx, project, x1, z1, x2, z2) {
  const corners = [project(x1, 0.6, z1), project(x2, 0.6, z1), project(x2, 0.6, z2), project(x1, 0.6, z2)];
  if (corners.some((corner) => !corner)) return;
  ctx.beginPath();
  corners.forEach((corner, index) => index === 0 ? ctx.moveTo(corner.x, corner.y) : ctx.lineTo(corner.x, corner.y));
  ctx.closePath();
  ctx.fill();
}

function drawRunwayWedge(ctx, view) {
  const horizon = VIEW.height * 0.46 + view.plane.pitch * 330;
  const drift = -view.plane.x * 6 - Math.sin(view.plane.heading) * 500;
  ctx.beginPath();
  ctx.moveTo(VIEW.width / 2 - 430 + drift * 0.2, VIEW.height);
  ctx.lineTo(VIEW.width / 2 + 430 + drift * 0.2, VIEW.height);
  ctx.lineTo(VIEW.width / 2 + 46 + drift, horizon + 26);
  ctx.lineTo(VIEW.width / 2 - 46 + drift, horizon + 26);
  ctx.closePath();
  ctx.fillStyle = "#2b3138";
  ctx.fill();
  ctx.strokeStyle = "rgba(255,255,255,.9)";
  ctx.lineWidth = 3;
  ctx.stroke();
  ctx.fillStyle = "#f4f7fa";
  const travel = (view.plane.z % 72 + 72) % 72;
  for (let i = 0; i < 7; i += 1) {
    const t = (i * 72 - travel) / 460;
    if (t < 0 || t > 1) continue;
    const y = VIEW.height - t * (VIEW.height - horizon - 40);
    const w = 16 * (1 - t) + 2;
    const x = VIEW.width / 2 + drift * (0.2 + t * 0.8);
    ctx.fillRect(x - w / 2, y - 26 * (1 - t) - 4, w, 26 * (1 - t) + 4);
  }
  for (let i = 0; i < 8; i += 1) {
    const t = i / 8;
    const y = VIEW.height - t * (VIEW.height - horizon - 30);
    const spread = 430 * (1 - t) + 46 * t;
    glowDot(ctx, VIEW.width / 2 - spread + drift * (0.2 + t * 0.8), y, 4 - t * 2, "#ffd166");
    glowDot(ctx, VIEW.width / 2 + spread + drift * (0.2 + t * 0.8), y, 4 - t * 2, "#ffd166");
  }
}

function glowDot(ctx, x, y, radius, colour) {
  ctx.save();
  ctx.shadowColor = colour;
  ctx.shadowBlur = radius * 4;
  ctx.beginPath();
  ctx.arc(x, y, radius, 0, Math.PI * 2);
  ctx.fillStyle = colour;
  ctx.fill();
  ctx.restore();
}

function drawProps(ctx, view, project) {
  const visible = [];
  for (const prop of view.props) {
    const base = project(prop.x, 0, prop.z);
    if (!base || base.forward > 4300) continue;
    if (base.x < -320 || base.x > VIEW.width + 320 || base.y < -80) continue;
    visible.push({ prop, base });
  }
  visible.sort((a, b) => b.base.forward - a.base.forward);
  for (const { prop, base } of visible) drawProp(ctx, view, prop, base);
}

function drawProp(ctx, view, prop, base) {
  const palette = view.course.palette;
  const w = Math.max(2, prop.width * base.scale);
  const h = Math.max(3, prop.height * base.scale);
  const x = base.x;
  const y = base.y;
  ctx.save();
  if (prop.kind === "pine") {
    ctx.fillStyle = "#5a4030";
    ctx.fillRect(x - w * 0.05, y - h * 0.18, w * 0.1, h * 0.18);
    ctx.fillStyle = view.course.id === "peaks" ? "#2c5a52" : palette.prop;
    for (let tier = 0; tier < 3; tier += 1) {
      const tierW = w * (1 - tier * 0.24);
      const tierY = y - h * (0.14 + tier * 0.27);
      ctx.beginPath();
      ctx.moveTo(x - tierW / 2, tierY);
      ctx.lineTo(x + tierW / 2, tierY);
      ctx.lineTo(x, tierY - h * 0.42);
      ctx.closePath();
      ctx.fill();
    }
    if (view.course.id === "peaks") {
      ctx.fillStyle = "rgba(255,255,255,.85)";
      ctx.beginPath();
      ctx.moveTo(x - w * 0.14, y - h * 0.88);
      ctx.lineTo(x + w * 0.14, y - h * 0.88);
      ctx.lineTo(x, y - h * 1.08);
      ctx.closePath();
      ctx.fill();
    }
  } else if (prop.kind === "palm") {
    ctx.strokeStyle = "#7a5a38";
    ctx.lineWidth = Math.max(1.5, w * 0.09);
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.quadraticCurveTo(x + w * 0.18, y - h * 0.6, x + w * 0.34, y - h);
    ctx.stroke();
    ctx.strokeStyle = "#2e8a57";
    for (let frond = 0; frond < 6; frond += 1) {
      const angle = -0.4 - frond * 0.42;
      ctx.beginPath();
      ctx.moveTo(x + w * 0.34, y - h);
      ctx.quadraticCurveTo(
        x + w * 0.34 + Math.cos(angle) * w * 0.7, y - h + Math.sin(angle) * h * 0.34 - h * 0.12,
        x + w * 0.34 + Math.cos(angle) * w * 1.05, y - h + Math.sin(angle) * h * 0.4 + h * 0.1,
      );
      ctx.stroke();
    }
  } else if (prop.kind === "mesa" || prop.kind === "peak") {
    const topW = w * (prop.kind === "mesa" ? 0.62 : 0.06);
    const gradient = ctx.createLinearGradient(x, y - h, x, y);
    gradient.addColorStop(0, prop.kind === "mesa" ? "#d18a55" : "#dfeef7");
    gradient.addColorStop(1, prop.kind === "mesa" ? "#8a4a2e" : "#7fa8c4");
    ctx.fillStyle = gradient;
    ctx.beginPath();
    ctx.moveTo(x - w / 2, y);
    ctx.lineTo(x - topW / 2, y - h);
    ctx.lineTo(x + topW / 2, y - h);
    ctx.lineTo(x + w / 2, y);
    ctx.closePath();
    ctx.fill();
    if (prop.kind === "mesa") {
      ctx.strokeStyle = "rgba(90,40,20,.45)";
      ctx.lineWidth = Math.max(1, h * 0.03);
      for (let strata = 1; strata <= 3; strata += 1) {
        const sy = y - (h * strata) / 4;
        const inset = (w - topW) / 2 * (strata / 4);
        ctx.beginPath();
        ctx.moveTo(x - w / 2 + inset, sy);
        ctx.lineTo(x + w / 2 - inset, sy);
        ctx.stroke();
      }
    } else {
      ctx.fillStyle = "rgba(255,255,255,.95)";
      ctx.beginPath();
      ctx.moveTo(x - w * 0.16, y - h * 0.72);
      ctx.lineTo(x + w * 0.16, y - h * 0.72);
      ctx.lineTo(x, y - h);
      ctx.closePath();
      ctx.fill();
    }
  } else if (prop.kind === "tower" || prop.kind === "block") {
    const gradient = ctx.createLinearGradient(x - w / 2, y, x + w / 2, y);
    gradient.addColorStop(0, "#0d1d33");
    gradient.addColorStop(0.55, "#1d3a5f");
    gradient.addColorStop(1, "#0a1728");
    ctx.fillStyle = gradient;
    ctx.fillRect(x - w / 2, y - h, w, h);
    ctx.fillStyle = prop.hue > 0.6 ? "#39e6ff" : "#ffb340";
    ctx.globalAlpha = 0.85;
    ctx.fillRect(x - w / 2, y - h, w, Math.max(1.5, h * 0.012));
    ctx.globalAlpha = 1;
    const cols = Math.max(2, Math.floor(w / 9));
    const rows = Math.max(3, Math.floor(h / 13));
    for (let row = 0; row < rows; row += 1) {
      for (let col = 0; col < cols; col += 1) {
        const lit = Math.sin(prop.lit * 91 + row * 7.3 + col * 3.1) > -0.15;
        if (!lit) continue;
        ctx.fillStyle = (row + col) % 5 === 0 ? "#bfefff" : "#ffd98a";
        ctx.fillRect(
          x - w / 2 + 3 + col * ((w - 6) / cols),
          y - h + 6 + row * ((h - 10) / rows),
          Math.max(1.4, w / cols - 4), Math.max(1.6, h / rows - 5),
        );
      }
    }
    if (prop.kind === "tower" && h > 60) glowDot(ctx, x, y - h - 3, 2.4, "#ff5566");
  } else if (prop.kind === "house" || prop.kind === "cabin") {
    ctx.fillStyle = prop.kind === "cabin" ? "#6b4a33" : "#f2e4c8";
    ctx.fillRect(x - w / 2, y - h * 0.55, w, h * 0.55);
    ctx.fillStyle = prop.kind === "cabin" ? "#4a3222" : "#c2513f";
    ctx.beginPath();
    ctx.moveTo(x - w * 0.62, y - h * 0.55);
    ctx.lineTo(x + w * 0.62, y - h * 0.55);
    ctx.lineTo(x, y - h);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = "#ffd98a";
    ctx.fillRect(x - w * 0.12, y - h * 0.42, w * 0.24, h * 0.26);
  } else if (prop.kind === "crane") {
    ctx.strokeStyle = "#ffb340";
    ctx.lineWidth = Math.max(1.5, w * 0.06);
    ctx.beginPath();
    ctx.moveTo(x, y); ctx.lineTo(x, y - h);
    ctx.lineTo(x + w * 1.5, y - h);
    ctx.moveTo(x, y - h); ctx.lineTo(x - w * 0.6, y - h);
    ctx.moveTo(x + w * 1.2, y - h); ctx.lineTo(x + w * 1.2, y - h * 0.55);
    ctx.stroke();
    glowDot(ctx, x, y - h - 2, 2, "#ff5566");
  } else if (prop.kind === "cactus") {
    ctx.strokeStyle = "#2e7d4f";
    ctx.lineWidth = Math.max(2, w * 0.22);
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(x, y); ctx.lineTo(x, y - h);
    ctx.moveTo(x, y - h * 0.55); ctx.lineTo(x - w * 0.5, y - h * 0.55); ctx.lineTo(x - w * 0.5, y - h * 0.8);
    ctx.moveTo(x, y - h * 0.7); ctx.lineTo(x + w * 0.5, y - h * 0.7); ctx.lineTo(x + w * 0.5, y - h * 0.95);
    ctx.stroke();
  } else if (prop.kind === "buoy") {
    ctx.fillStyle = "#e64533";
    ctx.beginPath();
    ctx.moveTo(x - w * 0.4, y);
    ctx.lineTo(x + w * 0.4, y);
    ctx.lineTo(x, y - h);
    ctx.closePath();
    ctx.fill();
    glowDot(ctx, x, y - h - 2, 2.2, "#ffe27a");
  } else if (prop.kind === "lamp") {
    ctx.strokeStyle = "rgba(20,30,40,.85)";
    ctx.lineWidth = Math.max(1.2, w * 0.07);
    ctx.beginPath();
    ctx.moveTo(x, y); ctx.lineTo(x, y - h);
    ctx.stroke();
    glowDot(ctx, x, y - h, Math.max(1.8, w * 0.14), palette.night > 0.3 ? "#ffe9a8" : "#fff6d8");
  } else { // rock
    ctx.fillStyle = view.course.id === "peaks" ? "#9db8c9" : "#8a5a40";
    ctx.beginPath();
    ctx.moveTo(x - w / 2, y);
    ctx.lineTo(x - w * 0.2, y - h);
    ctx.lineTo(x + w * 0.3, y - h * 0.75);
    ctx.lineTo(x + w / 2, y);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}

function drawRings(ctx, view, project) {
  const { rings, nextRing, time } = view;
  const drawn = [];
  rings.forEach((ring, index) => {
    const centre = project(ring.x, ring.altitude, ring.z);
    if (!centre || centre.forward > 5200) return;
    if (index < nextRing && centre.forward > 1700) return;
    drawn.push({ ring, index, centre });
  });
  drawn.sort((a, b) => b.centre.forward - a.centre.forward);
  for (const { ring, index, centre } of drawn) {
    const radiusPx = Math.max(7, ring.radius * centre.scale);
    const isNext = index === nextRing;
    const passed = index < nextRing;
    const pulse = isNext ? 1 + Math.sin(time * 4.2) * 0.045 : 1;
    const colour = passed ? "#4dff88" : isNext ? "#ffb340" : view.course.palette.accent;
    ctx.save();
    ctx.globalAlpha = passed ? 0.18 : 1;
    ctx.shadowColor = colour;
    ctx.shadowBlur = isNext ? 34 : 18;
    ctx.beginPath();
    ctx.arc(centre.x, centre.y, radiusPx * pulse, 0, Math.PI * 2);
    ctx.strokeStyle = colour;
    ctx.lineWidth = clamp(radiusPx * 0.13, 3, 17);
    ctx.stroke();
    ctx.shadowBlur = 0;
    ctx.beginPath();
    ctx.arc(centre.x, centre.y, radiusPx * pulse * 0.9, 0, Math.PI * 2);
    ctx.strokeStyle = "rgba(255,255,255,.9)";
    ctx.lineWidth = clamp(radiusPx * 0.035, 1, 4);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(centre.x, centre.y, radiusPx * pulse, 0, Math.PI * 2);
    ctx.fillStyle = isNext ? "rgba(255,179,64,.10)" : "rgba(120,220,255,.06)";
    ctx.fill();
    // Beacon studs around the rim, chasing on the active ring.
    const studs = 12;
    for (let stud = 0; stud < studs; stud += 1) {
      const angle = (stud / studs) * Math.PI * 2 + (isNext ? time * 1.6 : 0);
      const sx = centre.x + Math.cos(angle) * radiusPx * pulse;
      const sy = centre.y + Math.sin(angle) * radiusPx * pulse;
      glowDot(ctx, sx, sy, clamp(radiusPx * 0.045, 1.4, 5), stud % 3 === 0 ? "#ffffff" : colour);
    }
    if (isNext && radiusPx > 26) {
      ctx.fillStyle = "rgba(6,28,44,.72)";
      const label = `RING ${index + 1}`;
      ctx.font = "800 15px 'Segoe UI', Arial, sans-serif";
      const width = ctx.measureText(label).width + 20;
      roundRect(ctx, centre.x - width / 2, centre.y - radiusPx * pulse - 34, width, 24, 12);
      ctx.fill();
      ctx.fillStyle = "#ffe9b0";
      ctx.textAlign = "center";
      ctx.fillText(label, centre.x, centre.y - radiusPx * pulse - 17);
    }
    ctx.restore();
  }
}

function drawClouds(ctx, view, project) {
  const { plane, time } = view;
  ctx.save();
  for (let i = 0; i < 15; i += 1) {
    const wx = ((i * 977) % 5200) - 2600 + Math.sin(time * 0.02 + i) * 60;
    const wz = plane.z + ((i * 613) % 4200) + 500;
    const wy = 680 + (i % 5) * 120;
    const point = project(plane.x + wx * 0.4, wy, wz);
    if (!point || point.forward > 4600) continue;
    const w = clamp(190 * point.scale, 30, 340);
    ctx.globalAlpha = view.course.palette.night > 0.6 ? 0.14 : 0.34;
    ctx.fillStyle = "#ffffff";
    for (const [ox, oy, r] of [[0, 0, 0.5], [-0.42, 0.08, 0.36], [0.44, 0.06, 0.4], [0.08, -0.16, 0.38]]) {
      ctx.beginPath();
      ctx.ellipse(point.x + ox * w, point.y + oy * w * 0.4, w * r, w * r * 0.42, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();
}

function drawAircraft(ctx, view) {
  const { plane, time } = view;
  const cx = VIEW.width / 2;
  const bob = Math.sin(time * 2.1) * 3 * clamp(plane.speed / 120, 0, 1);
  const cy = VIEW.height * 0.665 + bob - plane.pitch * 46;
  const size = 0.94;

  // Ground shadow when low over the field.
  if (plane.altitude < 320) {
    const shadowScale = clamp(1 - plane.altitude / 420, 0.25, 1);
    ctx.save();
    ctx.globalAlpha = 0.3 * shadowScale;
    ctx.fillStyle = "#06202e";
    ctx.beginPath();
    ctx.ellipse(cx + plane.bank * 90, VIEW.height * 0.93, 190 * shadowScale, 26 * shadowScale, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(plane.bank * 0.82);
  ctx.scale(size, size);

  if (view.boosting) {
    for (const side of [-1, 1]) {
      const flame = ctx.createLinearGradient(side * 118, 34, side * 118, 150);
      flame.addColorStop(0, "rgba(140,230,255,.95)");
      flame.addColorStop(0.4, "rgba(255,170,60,.85)");
      flame.addColorStop(1, "rgba(255,80,40,0)");
      ctx.fillStyle = flame;
      ctx.beginPath();
      ctx.moveTo(side * 104, 36);
      ctx.lineTo(side * 132, 36);
      ctx.lineTo(side * 118 + Math.sin(time * 40 + side) * 5, 138 + Math.random() * 18);
      ctx.closePath();
      ctx.fill();
    }
  }

  // Main wing with dihedral, aileron lines and tip tanks.
  const wing = ctx.createLinearGradient(0, -6, 0, 44);
  wing.addColorStop(0, "#fdf6e3");
  wing.addColorStop(0.55, "#f3dfae");
  wing.addColorStop(1, "#d9b878");
  ctx.fillStyle = wing;
  ctx.beginPath();
  ctx.moveTo(-252, 6);
  ctx.lineTo(-64, -16);
  ctx.lineTo(64, -16);
  ctx.lineTo(252, 6);
  ctx.lineTo(238, 34);
  ctx.lineTo(58, 22);
  ctx.lineTo(-58, 22);
  ctx.lineTo(-238, 34);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = "rgba(90,60,20,.45)";
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.strokeStyle = "rgba(20,110,130,.75)";
  ctx.lineWidth = 7;
  ctx.beginPath();
  ctx.moveTo(-244, 12); ctx.lineTo(-70, -8);
  ctx.moveTo(244, 12); ctx.lineTo(70, -8);
  ctx.stroke();
  ctx.strokeStyle = "rgba(90,60,20,.5)";
  ctx.lineWidth = 1.6;
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(side * 150, -2); ctx.lineTo(side * 146, 28);
    ctx.moveTo(side * 205, 2); ctx.lineTo(side * 198, 31);
    ctx.stroke();
    // Tip tank.
    ctx.fillStyle = "#14707f";
    ctx.beginPath();
    ctx.ellipse(side * 250, 16, 15, 11, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  // Nav lights: red port, green starboard, blinking strobe.
  glowDot(ctx, -252, 12, 5, "#ff4455");
  glowDot(ctx, 252, 12, 5, "#33ff88");
  if (Math.sin(time * 5) > 0.72) glowDot(ctx, 0, -64, 4.5, "#ffffff");

  // Tailplane and fin with the Zephyr stripe.
  ctx.fillStyle = "#f3dfae";
  ctx.beginPath();
  ctx.moveTo(-96, 74); ctx.lineTo(96, 74); ctx.lineTo(78, 94); ctx.lineTo(-78, 94);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = "rgba(90,60,20,.4)";
  ctx.stroke();
  const fin = ctx.createLinearGradient(0, -70, 0, 80);
  fin.addColorStop(0, "#1b8aa0");
  fin.addColorStop(1, "#0e5566");
  ctx.fillStyle = fin;
  ctx.beginPath();
  ctx.moveTo(-11, 82);
  ctx.lineTo(-6, -92);
  ctx.quadraticCurveTo(0, -110, 11, -95);
  ctx.lineTo(15, 82);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = "#ffb340";
  ctx.beginPath();
  ctx.moveTo(-7, -84); ctx.lineTo(12, -89); ctx.lineTo(13, -70); ctx.lineTo(-6, -65);
  ctx.closePath();
  ctx.fill();

  // Fuselage tapering toward the viewer, cheatline stripes along the flank.
  const body = ctx.createLinearGradient(-58, 0, 58, 0);
  body.addColorStop(0, "#cdb27e");
  body.addColorStop(0.32, "#fdf6e3");
  body.addColorStop(0.55, "#fffdf4");
  body.addColorStop(1, "#c9ab72");
  ctx.fillStyle = body;
  ctx.beginPath();
  ctx.moveTo(-30, -66);
  ctx.quadraticCurveTo(-58, -10, -52, 58);
  ctx.quadraticCurveTo(-46, 96, 0, 100);
  ctx.quadraticCurveTo(46, 96, 52, 58);
  ctx.quadraticCurveTo(58, -10, 30, -66);
  ctx.quadraticCurveTo(0, -82, -30, -66);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = "rgba(90,60,20,.35)";
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.strokeStyle = "#14707f";
  ctx.lineWidth = 8;
  ctx.beginPath();
  ctx.moveTo(-50, 30); ctx.quadraticCurveTo(-54, 66, -34, 90);
  ctx.moveTo(50, 30); ctx.quadraticCurveTo(54, 66, 34, 90);
  ctx.stroke();
  ctx.strokeStyle = "#ffb340";
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(-47, 44); ctx.quadraticCurveTo(-50, 72, -32, 93);
  ctx.moveTo(47, 44); ctx.quadraticCurveTo(50, 72, 32, 93);
  ctx.stroke();

  // Canopy glass with a sky reflection streak.
  const canopy = ctx.createLinearGradient(-30, -70, 30, 6);
  canopy.addColorStop(0, "#bfeaff");
  canopy.addColorStop(0.45, "#2e7fa8");
  canopy.addColorStop(1, "#123f5c");
  ctx.fillStyle = canopy;
  ctx.beginPath();
  ctx.moveTo(-27, -18);
  ctx.quadraticCurveTo(-30, -64, 0, -70);
  ctx.quadraticCurveTo(30, -64, 27, -18);
  ctx.quadraticCurveTo(14, -2, 0, -2);
  ctx.quadraticCurveTo(-14, -2, -27, -18);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = "rgba(10,40,60,.8)";
  ctx.lineWidth = 2.4;
  ctx.stroke();
  ctx.strokeStyle = "rgba(255,255,255,.75)";
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(-16, -58); ctx.quadraticCurveTo(-20, -34, -14, -16);
  ctx.stroke();
  ctx.strokeStyle = "rgba(10,40,60,.65)";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(0, -70); ctx.lineTo(0, -3);
  ctx.stroke();

  // Propeller disc and blades ahead of the nose.
  ctx.save();
  ctx.translate(0, -78);
  ctx.beginPath();
  ctx.ellipse(0, 0, 118, 15, 0, 0, Math.PI * 2);
  ctx.fillStyle = "rgba(30,40,50,.16)";
  ctx.fill();
  ctx.strokeStyle = "rgba(255,255,255,.35)";
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.rotate(Math.sin(plane.propAngle) * 0.12);
  ctx.fillStyle = "rgba(24,30,38,.85)";
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.ellipse(side * 58, 0, 58, 6.5, side * 0.05, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#ffb340";
    ctx.beginPath();
    ctx.ellipse(side * 108, side * -3, 9, 5.5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "rgba(24,30,38,.85)";
  }
  ctx.beginPath();
  ctx.ellipse(0, 0, 13, 10, 0, 0, Math.PI * 2);
  ctx.fillStyle = "#e64533";
  ctx.fill();
  ctx.restore();

  // Landing gear when lowered.
  if (plane.gearDown) {
    ctx.strokeStyle = "#33414e";
    ctx.lineWidth = 6;
    for (const side of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(side * 38, 78); ctx.lineTo(side * 52, 118);
      ctx.stroke();
      ctx.fillStyle = "#141a20";
      ctx.beginPath();
      ctx.ellipse(side * 54, 124, 10, 14, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#cfd8e0";
      ctx.beginPath();
      ctx.arc(side * 54, 126, 5, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.beginPath();
    ctx.moveTo(0, 66); ctx.lineTo(0, 104);
    ctx.stroke();
    ctx.fillStyle = "#141a20";
    ctx.beginPath();
    ctx.ellipse(0, 112, 9, 13, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawCockpit(ctx, view) {
  const { plane } = view;
  ctx.save();
  // Windshield pillars and glareshield.
  ctx.fillStyle = "#10161d";
  ctx.beginPath();
  ctx.moveTo(0, VIEW.height);
  ctx.lineTo(0, VIEW.height * 0.52);
  ctx.quadraticCurveTo(VIEW.width * 0.24, VIEW.height * 0.68, VIEW.width * 0.3, VIEW.height);
  ctx.closePath();
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(VIEW.width, VIEW.height);
  ctx.lineTo(VIEW.width, VIEW.height * 0.52);
  ctx.quadraticCurveTo(VIEW.width * 0.76, VIEW.height * 0.68, VIEW.width * 0.7, VIEW.height);
  ctx.closePath();
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(VIEW.width * 0.2, VIEW.height);
  ctx.quadraticCurveTo(VIEW.width * 0.5, VIEW.height * 0.66, VIEW.width * 0.8, VIEW.height);
  ctx.closePath();
  const panel = ctx.createLinearGradient(0, VIEW.height * 0.7, 0, VIEW.height);
  panel.addColorStop(0, "#232e3a");
  panel.addColorStop(1, "#0c1219");
  ctx.fillStyle = panel;
  ctx.fill();
  ctx.strokeStyle = "rgba(140,220,255,.35)";
  ctx.lineWidth = 2;
  ctx.stroke();
  // Three lit steam gauges: airspeed, attitude, altimeter.
  drawGauge(ctx, VIEW.width * 0.4, VIEW.height * 0.87, 62, "KNOTS", plane.speed / 240, `${Math.round(plane.speed)}`);
  drawAttitude(ctx, VIEW.width * 0.5, VIEW.height * 0.855, 68, plane);
  drawGauge(ctx, VIEW.width * 0.6, VIEW.height * 0.87, 62, "ALT FT", (plane.altitude * 3.28) / 3800, `${Math.round(plane.altitude * 3.28)}`);
  // Yoke that moves with bank and pitch.
  ctx.save();
  ctx.translate(VIEW.width / 2 + plane.bank * 36, VIEW.height * 0.965 - plane.pitch * 22);
  ctx.rotate(plane.bank * 0.7);
  ctx.strokeStyle = "#05080c";
  ctx.lineWidth = 15;
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(-86, -26); ctx.quadraticCurveTo(0, 22, 86, -26);
  ctx.stroke();
  ctx.fillStyle = "#ffb340";
  ctx.beginPath();
  ctx.arc(0, 2, 11, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  ctx.restore();
}

function drawGauge(ctx, x, y, radius, label, fraction, value) {
  ctx.beginPath();
  ctx.arc(x, y, radius, 0, Math.PI * 2);
  ctx.fillStyle = "#0a141f";
  ctx.fill();
  ctx.strokeStyle = "#8fe3ff";
  ctx.lineWidth = 2.5;
  ctx.stroke();
  for (let tick = 0; tick <= 10; tick += 1) {
    const angle = Math.PI * 0.75 + (tick / 10) * Math.PI * 1.5;
    ctx.strokeStyle = "rgba(220,245,255,.8)";
    ctx.lineWidth = tick % 5 === 0 ? 3 : 1.6;
    ctx.beginPath();
    ctx.moveTo(x + Math.cos(angle) * radius * 0.8, y + Math.sin(angle) * radius * 0.8);
    ctx.lineTo(x + Math.cos(angle) * radius * 0.94, y + Math.sin(angle) * radius * 0.94);
    ctx.stroke();
  }
  const needle = Math.PI * 0.75 + clamp(fraction, 0, 1) * Math.PI * 1.5;
  ctx.strokeStyle = "#ffb340";
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.lineTo(x + Math.cos(needle) * radius * 0.78, y + Math.sin(needle) * radius * 0.78);
  ctx.stroke();
  ctx.fillStyle = "#dff4ff";
  ctx.font = "700 13px 'Segoe UI', Arial, sans-serif";
  ctx.textAlign = "center";
  ctx.fillText(label, x, y + radius * 0.52);
  ctx.font = "800 19px 'Segoe UI', Arial, sans-serif";
  ctx.fillStyle = "#ffe9b0";
  ctx.fillText(value, x, y + radius * 0.3);
}

function drawAttitude(ctx, x, y, radius, plane) {
  ctx.save();
  ctx.beginPath();
  ctx.arc(x, y, radius, 0, Math.PI * 2);
  ctx.clip();
  ctx.translate(x, y);
  ctx.rotate(-plane.bank);
  ctx.fillStyle = "#3f9fd8";
  ctx.fillRect(-radius, -radius + plane.pitch * radius, radius * 2, radius);
  ctx.fillStyle = "#8a5a33";
  ctx.fillRect(-radius, plane.pitch * radius, radius * 2, radius);
  ctx.strokeStyle = "#ffffff";
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(-radius, plane.pitch * radius);
  ctx.lineTo(radius, plane.pitch * radius);
  ctx.stroke();
  ctx.restore();
  ctx.beginPath();
  ctx.arc(x, y, radius, 0, Math.PI * 2);
  ctx.strokeStyle = "#8fe3ff";
  ctx.lineWidth = 2.5;
  ctx.stroke();
  ctx.strokeStyle = "#ffd166";
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(x - 34, y); ctx.lineTo(x - 10, y); ctx.lineTo(x, y + 8); ctx.lineTo(x + 10, y); ctx.lineTo(x + 34, y);
  ctx.stroke();
}

function drawVignette(ctx, palette) {
  const gradient = ctx.createRadialGradient(
    VIEW.width / 2, VIEW.height / 2, VIEW.height * 0.42,
    VIEW.width / 2, VIEW.height / 2, VIEW.height * 0.95,
  );
  gradient.addColorStop(0, "rgba(0,0,0,0)");
  gradient.addColorStop(1, palette.night > 0.5 ? "rgba(0,0,10,.42)" : "rgba(20,30,40,.26)");
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
}

export function roundRect(ctx, x, y, width, height, radius) {
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + width, y, x + width, y + height, radius);
  ctx.arcTo(x + width, y + height, x, y + height, radius);
  ctx.arcTo(x, y + height, x, y, radius);
  ctx.arcTo(x, y, x + width, y, radius);
  ctx.closePath();
}
