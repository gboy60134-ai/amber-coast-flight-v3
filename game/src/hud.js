// HUD: glass-cockpit instruments over the scene — speed and altitude
// tapes, a compass strip, mission banner, fuel and damage bars, a moving
// minimap with the ring circuit, and a next-ring direction arrow.

import { VIEW, roundRect } from "./render.js";
import { clamp, headingDegrees, compassPoint, LIMITS } from "./aircraft.js";
import { RUNWAY } from "./world.js";

const INK = "#dff4ff";
const AMBER = "#ffb340";
const CYAN = "#39e6ff";

export function drawHud(ctx, view) {
  const { plane, course } = view;
  drawMissionBanner(ctx, view);
  drawCompass(ctx, plane);
  drawTape(ctx, 26, VIEW.height * 0.3, "SPD", Math.round(plane.speed), "kt", plane.speed / 240, plane.speed < LIMITS.stallKnots && plane.airborne);
  drawTape(ctx, VIEW.width - 118, VIEW.height * 0.3, "ALT", Math.round(plane.altitude * 3.28), "ft", (plane.altitude * 3.28) / 3800, false);
  drawVerticalSpeed(ctx, plane);
  drawBars(ctx, view);
  drawMinimap(ctx, view);
  drawNextRingArrow(ctx, view);
  drawCentreMessages(ctx, view);
  if (view.paused) drawPaused(ctx);
  void course;
}

function panel(ctx, x, y, width, height, radius = 14) {
  roundRect(ctx, x, y, width, height, radius);
  ctx.fillStyle = "rgba(5,22,38,.68)";
  ctx.fill();
  ctx.strokeStyle = "rgba(140,220,255,.45)";
  ctx.lineWidth = 1.4;
  ctx.stroke();
}

function drawMissionBanner(ctx, view) {
  const { course, nextRing, rings, seconds, score } = view;
  panel(ctx, 22, 18, 352, 66);
  ctx.textAlign = "left";
  ctx.fillStyle = "#ffe9b0";
  ctx.font = "800 21px 'Segoe UI', Arial, sans-serif";
  ctx.fillText(course.name.toUpperCase(), 40, 47);
  ctx.font = "600 15px 'Segoe UI', Arial, sans-serif";
  ctx.fillStyle = INK;
  const objective = nextRing < rings.length
    ? `Ring ${nextRing + 1} of ${rings.length}`
    : "Return and land on the home runway";
  ctx.fillText(objective, 40, 71);
  // Ring pips.
  rings.forEach((ring, index) => {
    const x = 252 + index * 13;
    ctx.beginPath();
    ctx.arc(x, 40, 5, 0, Math.PI * 2);
    ctx.fillStyle = index < nextRing ? "#4dff88" : index === nextRing ? AMBER : "rgba(220,245,255,.35)";
    ctx.fill();
    void ring;
  });
  panel(ctx, VIEW.width - 272, 18, 250, 66);
  ctx.textAlign = "right";
  ctx.fillStyle = "#ffe9b0";
  ctx.font = "800 24px 'Segoe UI', Arial, sans-serif";
  ctx.fillText(formatTime(seconds), VIEW.width - 42, 48);
  ctx.font = "600 15px 'Segoe UI', Arial, sans-serif";
  ctx.fillStyle = INK;
  ctx.fillText(`SCORE ${score.toLocaleString("en-US")}`, VIEW.width - 42, 72);
}

export function formatTime(seconds) {
  const whole = Math.max(0, Math.floor(seconds));
  const minutes = Math.floor(whole / 60);
  const rest = whole % 60;
  return `${minutes}:${String(rest).padStart(2, "0")}`;
}

function drawCompass(ctx, plane) {
  const width = 336;
  const x = VIEW.width / 2 - width / 2;
  const y = 18;
  panel(ctx, x, y, width, 52);
  const heading = headingDegrees(plane);
  ctx.save();
  roundRect(ctx, x + 6, y + 6, width - 12, 40, 10);
  ctx.clip();
  ctx.font = "800 17px 'Segoe UI', Arial, sans-serif";
  ctx.textAlign = "center";
  for (let offset = -60; offset <= 60; offset += 10) {
    const degrees = ((Math.round(heading / 10) * 10 + offset) % 360 + 360) % 360;
    const sx = VIEW.width / 2 + offset * 2.7;
    const cardinal = degrees % 90 === 0;
    ctx.fillStyle = cardinal ? "#ffe9b0" : "rgba(223,244,255,.75)";
    ctx.fillText(cardinal ? compassPoint(degrees) : String(Math.round(degrees / 10)), sx, y + 30);
    ctx.fillRect(sx - 1, y + 36, 2, cardinal ? 9 : 6);
  }
  ctx.restore();
  ctx.fillStyle = AMBER;
  ctx.beginPath();
  ctx.moveTo(VIEW.width / 2 - 8, y + 50);
  ctx.lineTo(VIEW.width / 2 + 8, y + 50);
  ctx.lineTo(VIEW.width / 2, y + 62);
  ctx.closePath();
  ctx.fill();
  ctx.font = "800 15px 'Segoe UI', Arial, sans-serif";
  ctx.textAlign = "center";
  ctx.fillStyle = "#ffe9b0";
  ctx.fillText(`${String(heading).padStart(3, "0")}° ${compassPoint(heading)}`, VIEW.width / 2, y + 82);
}

function drawTape(ctx, x, y, label, value, unit, fraction, alarm) {
  const width = 92;
  const height = 258;
  panel(ctx, x, y, width, height);
  ctx.textAlign = "center";
  ctx.fillStyle = "rgba(223,244,255,.8)";
  ctx.font = "800 14px 'Segoe UI', Arial, sans-serif";
  ctx.fillText(label, x + width / 2, y + 26);
  // Moving scale.
  const centreY = y + height / 2;
  ctx.save();
  roundRect(ctx, x + 8, y + 36, width - 16, height - 92, 10);
  ctx.clip();
  const step = label === "SPD" ? 20 : 200;
  const base = Math.floor(value / step) * step;
  ctx.font = "600 13px 'Segoe UI', Arial, sans-serif";
  for (let i = -4; i <= 4; i += 1) {
    const tickValue = base + i * step;
    if (tickValue < 0) continue;
    const ty = centreY - ((tickValue - value) / step) * 34;
    ctx.strokeStyle = "rgba(223,244,255,.55)";
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(x + 14, ty);
    ctx.lineTo(x + 30, ty);
    ctx.stroke();
    ctx.fillStyle = "rgba(223,244,255,.85)";
    ctx.textAlign = "left";
    ctx.fillText(String(tickValue), x + 34, ty + 4);
  }
  ctx.restore();
  // Value window.
  roundRect(ctx, x + 8, centreY - 24, width - 16, 48, 10);
  ctx.fillStyle = alarm ? "rgba(160,30,30,.85)" : "rgba(8,44,70,.92)";
  ctx.fill();
  ctx.strokeStyle = alarm ? "#ff7788" : CYAN;
  ctx.lineWidth = 1.6;
  ctx.stroke();
  ctx.textAlign = "center";
  ctx.fillStyle = "#ffffff";
  ctx.font = "800 27px 'Segoe UI', Arial, sans-serif";
  ctx.fillText(String(value), x + width / 2, centreY + 4);
  ctx.font = "700 12px 'Segoe UI', Arial, sans-serif";
  ctx.fillStyle = INK;
  ctx.fillText(unit, x + width / 2, centreY + 19);
  // Fill bar at the foot.
  roundRect(ctx, x + 12, y + height - 34, width - 24, 10, 5);
  ctx.fillStyle = "rgba(255,255,255,.16)";
  ctx.fill();
  roundRect(ctx, x + 12, y + height - 34, (width - 24) * clamp(fraction, 0, 1), 10, 5);
  ctx.fillStyle = alarm ? "#ff5566" : CYAN;
  ctx.fill();
}

function drawVerticalSpeed(ctx, plane) {
  const x = VIEW.width - 118;
  const y = VIEW.height * 0.3 + 272;
  panel(ctx, x, y, 92, 54);
  ctx.textAlign = "center";
  ctx.font = "800 12px 'Segoe UI', Arial, sans-serif";
  ctx.fillStyle = "rgba(223,244,255,.8)";
  ctx.fillText("V/S FT/MIN", x + 46, y + 19);
  const fpm = Math.round(plane.verticalSpeed * 196.85 / 10) * 10;
  ctx.font = "800 19px 'Segoe UI', Arial, sans-serif";
  ctx.fillStyle = fpm < -800 ? "#ff8896" : "#ffe9b0";
  ctx.fillText(`${fpm > 0 ? "+" : ""}${fpm}`, x + 46, y + 43);
}

function drawBars(ctx, view) {
  const { plane } = view;
  const x = 26;
  const y = VIEW.height - 118;
  panel(ctx, x, y, 300, 96);
  bar(ctx, x + 18, y + 16, 264, "THROTTLE", plane.throttle, CYAN, `${Math.round(plane.throttle * 100)}%`);
  bar(ctx, x + 18, y + 44, 264, "FUEL", plane.fuel / 100, plane.fuel < 18 ? "#ff5566" : AMBER, `${Math.round(plane.fuel)}`);
  bar(ctx, x + 18, y + 72, 264, "HULL", 1 - plane.damage / 100, plane.damage > 55 ? "#ff5566" : "#4dff88", plane.gearDown ? "GEAR ▼" : "GEAR ▲");
}

function bar(ctx, x, y, width, label, fraction, colour, value) {
  ctx.textAlign = "left";
  ctx.font = "800 11.5px 'Segoe UI', Arial, sans-serif";
  ctx.fillStyle = "rgba(223,244,255,.85)";
  ctx.fillText(label, x, y + 4);
  roundRect(ctx, x + 74, y - 7, width - 128, 13, 6);
  ctx.fillStyle = "rgba(255,255,255,.15)";
  ctx.fill();
  roundRect(ctx, x + 74, y - 7, (width - 128) * clamp(fraction, 0, 1), 13, 6);
  ctx.fillStyle = colour;
  ctx.fill();
  ctx.textAlign = "right";
  ctx.fillStyle = "#ffe9b0";
  ctx.font = "800 12.5px 'Segoe UI', Arial, sans-serif";
  ctx.fillText(value, x + width, y + 4);
}

function drawMinimap(ctx, view) {
  const size = 196;
  const x = VIEW.width - size - 26;
  const y = VIEW.height - size - 24;
  panel(ctx, x, y, size, size, 16);
  ctx.save();
  roundRect(ctx, x + 6, y + 6, size - 12, size - 12, 12);
  ctx.clip();
  ctx.fillStyle = view.course.id === "city" ? "rgba(10,28,54,.9)" : "rgba(16,52,66,.72)";
  ctx.fillRect(x, y, size, size);
  const xs = view.rings.map((ring) => ring.x).concat([0, view.plane.x]);
  const zs = view.rings.map((ring) => ring.z).concat([0, view.plane.z]);
  const minX = Math.min(...xs) - 260;
  const maxX = Math.max(...xs) + 260;
  const minZ = Math.min(...zs) - 320;
  const maxZ = Math.max(...zs) + 320;
  const scale = Math.min((size - 30) / (maxX - minX), (size - 30) / (maxZ - minZ));
  const midX = (minX + maxX) / 2;
  const midZ = (minZ + maxZ) / 2;
  const toMap = (wx, wz) => [x + size / 2 + (wx - midX) * scale, y + size / 2 - (wz - midZ) * scale];
  // Coastline / river hint.
  if (view.course.id === "coast") {
    ctx.fillStyle = "rgba(31,157,180,.75)";
    const [shoreX] = toMap(620, 0);
    ctx.fillRect(shoreX, y, x + size - shoreX, size);
  }
  // Circuit line through the rings.
  ctx.strokeStyle = "rgba(255,255,255,.4)";
  ctx.lineWidth = 1.6;
  ctx.setLineDash([5, 5]);
  ctx.beginPath();
  const [startX, startY] = toMap(0, 0);
  ctx.moveTo(startX, startY);
  for (const ring of view.rings) {
    const [rx, ry] = toMap(ring.x, ring.z);
    ctx.lineTo(rx, ry);
  }
  ctx.lineTo(startX, startY);
  ctx.stroke();
  ctx.setLineDash([]);
  view.rings.forEach((ring, index) => {
    const [rx, ry] = toMap(ring.x, ring.z);
    ctx.beginPath();
    ctx.arc(rx, ry, index === view.nextRing ? 7 : 5, 0, Math.PI * 2);
    ctx.strokeStyle = index < view.nextRing ? "#4dff88" : index === view.nextRing ? AMBER : CYAN;
    ctx.lineWidth = 2.4;
    ctx.stroke();
  });
  // Runway.
  const [rwyX, rwyY] = toMap(RUNWAY.x, (RUNWAY.zNear + RUNWAY.zFar) / 2);
  ctx.fillStyle = "#e8f4ff";
  ctx.fillRect(rwyX - 2.5, rwyY - 16, 5, 32);
  // Aircraft triangle.
  const [px, py] = toMap(view.plane.x, view.plane.z);
  ctx.save();
  ctx.translate(px, py);
  ctx.rotate(view.plane.heading);
  ctx.fillStyle = "#ffffff";
  ctx.strokeStyle = AMBER;
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(0, -10);
  ctx.lineTo(7, 8);
  ctx.lineTo(0, 4);
  ctx.lineTo(-7, 8);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.restore();
  ctx.restore();
  ctx.textAlign = "left";
  ctx.font = "800 11px 'Segoe UI', Arial, sans-serif";
  ctx.fillStyle = "rgba(223,244,255,.85)";
  ctx.fillText("CHART", x + 14, y + 20);
  ctx.textAlign = "right";
  ctx.fillText("N ↑", x + size - 14, y + 20);
}

function drawNextRingArrow(ctx, view) {
  const target = view.nextRing < view.rings.length
    ? view.rings[view.nextRing]
    : { x: RUNWAY.x, z: RUNWAY.touchdownZ, altitude: 0 };
  const dx = target.x - view.plane.x;
  const dz = target.z - view.plane.z;
  const distance = Math.hypot(dx, dz);
  const bearing = Math.atan2(dx, dz);
  let relative = bearing - view.plane.heading;
  while (relative > Math.PI) relative -= Math.PI * 2;
  while (relative < -Math.PI) relative += Math.PI * 2;
  const cx = VIEW.width / 2;
  const cy = 128;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(relative);
  ctx.fillStyle = AMBER;
  ctx.shadowColor = AMBER;
  ctx.shadowBlur = 12;
  ctx.beginPath();
  ctx.moveTo(0, -17);
  ctx.lineTo(11, 9);
  ctx.lineTo(0, 3);
  ctx.lineTo(-11, 9);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
  ctx.textAlign = "center";
  ctx.font = "800 14px 'Segoe UI', Arial, sans-serif";
  ctx.fillStyle = "#ffe9b0";
  const label = view.nextRing < view.rings.length ? "NEXT RING" : "RUNWAY";
  ctx.fillText(`${label} ${(distance / 1000).toFixed(2)} km`, cx, cy + 34);
}

function drawCentreMessages(ctx, view) {
  const { plane } = view;
  ctx.textAlign = "center";
  if (view.message && view.time < view.messageUntil) {
    ctx.font = "800 30px 'Segoe UI', Arial, sans-serif";
    const width = ctx.measureText(view.message).width + 44;
    panel(ctx, VIEW.width / 2 - width / 2, VIEW.height * 0.235, width, 52, 16);
    ctx.fillStyle = "#ffe9b0";
    ctx.fillText(view.message, VIEW.width / 2, VIEW.height * 0.235 + 36);
  }
  if (plane.airborne && plane.speed < LIMITS.stallKnots && Math.sin(view.time * 7) > -0.2) {
    ctx.font = "900 34px 'Segoe UI', Arial, sans-serif";
    ctx.fillStyle = "#ff5566";
    ctx.shadowColor = "#ff2244";
    ctx.shadowBlur = 16;
    ctx.fillText("⚠ STALL — NOSE DOWN, ADD POWER", VIEW.width / 2, VIEW.height * 0.3);
    ctx.shadowBlur = 0;
  }
  if (plane.fuel < 15 && plane.airborne) {
    ctx.font = "800 20px 'Segoe UI', Arial, sans-serif";
    ctx.fillStyle = "#ffb340";
    ctx.fillText("LOW FUEL — PLAN YOUR LANDING", VIEW.width / 2, VIEW.height * 0.345);
  }
  if (!plane.airborne && !view.finished && view.phase === "takeoff") {
    ctx.font = "700 19px 'Segoe UI', Arial, sans-serif";
    ctx.fillStyle = "rgba(238,247,255,.95)";
    ctx.fillText("W throttle up · hold ↑ past 68 kt to lift off · G gear", VIEW.width / 2, VIEW.height - 34);
  }
}

function drawPaused(ctx) {
  ctx.fillStyle = "rgba(4,14,24,.55)";
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  panel(ctx, VIEW.width / 2 - 210, VIEW.height / 2 - 92, 420, 184, 20);
  ctx.textAlign = "center";
  ctx.fillStyle = "#ffe9b0";
  ctx.font = "900 40px 'Segoe UI', Arial, sans-serif";
  ctx.fillText("PAUSED", VIEW.width / 2, VIEW.height / 2 - 28);
  ctx.font = "600 17px 'Segoe UI', Arial, sans-serif";
  ctx.fillStyle = INK;
  ctx.fillText("P resume · R restart · C camera · M mute", VIEW.width / 2, VIEW.height / 2 + 12);
  ctx.fillText("W/S throttle · arrows pitch & bank · Space boost", VIEW.width / 2, VIEW.height / 2 + 42);
}
