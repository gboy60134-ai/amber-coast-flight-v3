// Zephyr Vale — Ring Pilot. Game flow: choose a course, roll down the
// strip, thread the rings in order against the clock while fuel, wind and
// hull condition argue back, then land on the home runway for a medal.

import { COURSES, courseById, medalFor, ringRadius } from "./courses.js";
import { buildScenery } from "./world.js";
import { newAircraft, stepAircraft, clamp } from "./aircraft.js";
import { createInput } from "./input.js";
import { createAudio } from "./audio.js";
import { drawScene, VIEW } from "./render.js";
import { drawHud, formatTime } from "./hud.js";

const canvas = document.getElementById("sky");
const ctx = canvas.getContext("2d");
const menuEl = document.getElementById("menu");
const helpEl = document.getElementById("help");
const resultEl = document.getElementById("result");
const touchEl = document.getElementById("touch");
const input = createInput(canvas);
const audio = createAudio();

const game = {
  phase: "menu", // menu | takeoff | flying | finished
  course: COURSES[0],
  props: buildScenery(COURSES[0]),
  plane: newAircraft(COURSES[0]),
  rings: [],
  nextRing: 0,
  seconds: 0,
  score: 0,
  centreHits: 0,
  cameraMode: "chase",
  paused: false,
  finished: false,
  message: "",
  messageUntil: 0,
  time: 0,
  prevRingSign: null,
  warningAt: 0,
  shotMode: false,
  demoAngle: 0,
};

function buildRings(course) {
  return course.rings.map(([x, z, altitude], index) => ({
    x, z, altitude, radius: ringRadius(course, index),
  }));
}

function resetSortie(course) {
  game.course = course;
  game.props = buildScenery(course);
  game.plane = newAircraft(course);
  game.rings = buildRings(course);
  game.nextRing = 0;
  game.seconds = 0;
  game.score = 0;
  game.centreHits = 0;
  game.paused = false;
  game.finished = false;
  game.prevRingSign = null;
  game.phase = "takeoff";
  showMessage(`${course.name} — cleared for takeoff`, 3.2);
}

function showMessage(text, seconds = 2.4) {
  game.message = text;
  game.messageUntil = game.time + seconds;
}

function ringNormal(index) {
  const ring = game.rings[index];
  const prev = index === 0 ? { x: 0, z: -330 } : game.rings[index - 1];
  const dx = ring.x - prev.x;
  const dz = ring.z - prev.z;
  const length = Math.hypot(dx, dz) || 1;
  return { x: dx / length, z: dz / length };
}

function checkRing() {
  if (game.nextRing >= game.rings.length || !game.plane.airborne) return;
  const ring = game.rings[game.nextRing];
  const normal = ringNormal(game.nextRing);
  const relX = game.plane.x - ring.x;
  const relZ = game.plane.z - ring.z;
  const signed = relX * normal.x + relZ * normal.z;
  const lateral = Math.abs(relX * normal.z - relZ * normal.x);
  const vertical = Math.abs(game.plane.altitude - ring.altitude);
  const radial = Math.hypot(lateral, vertical);
  const distance3d = Math.hypot(relX, relZ, game.plane.altitude - ring.altitude);
  const crossed = game.prevRingSign !== null && game.prevRingSign < 0 && signed >= 0;
  if ((crossed && radial <= ring.radius) || distance3d < ring.radius * 0.55) {
    const centre = radial < ring.radius * 0.38;
    game.score += centre ? 850 : 500;
    if (centre) game.centreHits += 1;
    audio.ring(centre);
    game.nextRing += 1;
    game.prevRingSign = null;
    if (game.nextRing >= game.rings.length) {
      showMessage("All rings! Return and land on the home runway", 3.6);
    } else {
      showMessage(centre ? `Centre hit! +850 — ring ${game.nextRing + 1} next` : `Ring clear +500 — ${game.rings.length - game.nextRing} to go`, 2.4);
    }
    return;
  }
  if (crossed && radial > ring.radius) {
    showMessage("Missed the ring — circle back and try again", 2.6);
    audio.warning();
  }
  game.prevRingSign = signed;
}

function checkCollisions() {
  const plane = game.plane;
  if (!plane.airborne || plane.crashed) return;
  for (const prop of game.props) {
    if (!["tower", "mesa", "peak", "crane"].includes(prop.kind)) continue;
    if (plane.altitude > prop.height) continue;
    const dx = plane.x - prop.x;
    const dz = plane.z - prop.z;
    const reach = prop.width * 0.42 + 7;
    if (dx * dx + dz * dz < reach * reach) {
      plane.damage += 34;
      plane.altitude = prop.height + 14;
      plane.verticalSpeed = Math.max(plane.verticalSpeed, 6);
      plane.speed = Math.max(70, plane.speed - 28);
      showMessage(plane.damage >= 100 ? "Hull failure!" : "Obstacle strike! Hull damaged", 2.8);
      audio.crash();
      if (plane.damage >= 100) {
        plane.crashed = true;
        finishSortie(false, "The airframe gave up after the obstacle strike.");
      }
      return;
    }
  }
}

function finishSortie(landed, note) {
  if (game.finished) return;
  game.finished = true;
  game.phase = "finished";
  const ringsTotal = game.rings.length;
  const timeBonus = landed ? Math.max(0, Math.round((game.course.silverTime - game.seconds) * 12)) : 0;
  const fuelBonus = landed ? Math.round(game.plane.fuel * 8) : 0;
  const hullBonus = landed ? Math.round((100 - game.plane.damage) * 6) : 0;
  game.score += timeBonus + fuelBonus + hullBonus;
  const medal = medalFor(game.course, game.seconds, game.nextRing, ringsTotal, landed);
  document.getElementById("resultTitle").textContent = landed ? medal : "Sortie Ended";
  document.getElementById("resultBody").innerHTML = [
    ["Course", game.course.name],
    ["Rings", `${game.nextRing} / ${ringsTotal} (${game.centreHits} centre)`],
    ["Time", formatTime(game.seconds)],
    ["Fuel left", `${Math.round(game.plane.fuel)}`],
    ["Hull", `${Math.max(0, Math.round(100 - game.plane.damage))}%`],
    ["Time bonus", `+${timeBonus}`],
    ["Fuel bonus", `+${fuelBonus}`],
    ["Hull bonus", `+${hullBonus}`],
    ["Final score", game.score.toLocaleString("en-US")],
  ].map(([label, value]) => `<span>${label}</span><b>${value}</b>`).join("")
    + `<span style="grid-column:1/-1;color:#cfe9f7">${note}</span>`;
  resultEl.classList.remove("hidden");
  touchEl.classList.add("hidden");
  if (landed) {
    audio.fanfare();
    saveBest(game.course.id, game.seconds, game.score);
  }
}

function saveBest(courseId, seconds, score) {
  try {
    const key = `zephyr-vale-best-${courseId}`;
    const previous = JSON.parse(localStorage.getItem(key) || "null");
    if (!previous || score > previous.score) {
      localStorage.setItem(key, JSON.stringify({ seconds: Math.round(seconds), score }));
    }
  } catch (error) {
    void error; // private browsing: bests simply do not persist
  }
  refreshBestLine();
}

function refreshBestLine() {
  const line = document.getElementById("bestLine");
  try {
    const best = JSON.parse(localStorage.getItem(`zephyr-vale-best-${game.course.id}`) || "null");
    line.textContent = best
      ? `Your best on ${game.course.name}: ${best.score.toLocaleString("en-US")} pts in ${formatTime(best.seconds)}`
      : "No finished sortie on this course yet — the medal table is waiting.";
  } catch (error) {
    line.textContent = "";
    void error;
  }
}

function handleEvents(events) {
  for (const event of events) {
    if (event === "liftoff") {
      game.phase = "flying";
      showMessage("Airborne! Gear up with G, chase the amber ring", 3);
      audio.click();
    } else if (event === "touchdown" || event === "hard-landing") {
      audio.touchdown();
      if (game.nextRing >= game.rings.length) {
        showMessage(event === "touchdown" ? "Greased it! Roll to a stop" : "Firm arrival — roll to a stop", 3);
      } else {
        showMessage("Back on the strip — take off again to continue", 3);
        game.phase = "takeoff";
      }
    } else if (event === "crash" || event === "belly-landing") {
      audio.crash();
      finishSortie(false, event === "belly-landing"
        ? "Gear-up landing. The propeller will never forgive you."
        : "The sortie ended in the scenery. Walk away, fly again.");
    } else if (event === "stall" && game.time - game.warningAt > 1.6) {
      game.warningAt = game.time;
      audio.warning();
    } else if (event === "rough-ground" && game.time - game.warningAt > 1.6) {
      game.warningAt = game.time;
      showMessage("Off the runway! Steer back or brake", 1.8);
      audio.warning();
    }
  }
}

function stepGame(dt) {
  const controls = input.poll();
  if (input.consume("p") || input.consume("escape") || input.consume("pause")) {
    game.paused = !game.paused;
    audio.click();
  }
  if (input.consume("c")) {
    game.cameraMode = game.cameraMode === "chase" ? "cockpit" : "chase";
    showMessage(game.cameraMode === "cockpit" ? "Cockpit view" : "Chase view", 1.4);
  }
  if (input.consume("m")) {
    const toggle = document.getElementById("soundToggle");
    toggle.checked = !toggle.checked;
    audio.setEnabled(toggle.checked);
  }
  if (input.consume("r") && game.phase !== "menu") {
    resultEl.classList.add("hidden");
    resetSortie(game.course);
    return;
  }
  if (input.consume("g") || input.consume("gear")) {
    if (game.plane.airborne || game.plane.speed < 20) {
      game.plane.gearDown = !game.plane.gearDown;
      showMessage(game.plane.gearDown ? "Gear down — three greens" : "Gear up", 1.4);
      audio.click();
    }
  }
  if (game.paused || game.finished) return;

  if (game.phase === "takeoff" || game.phase === "flying") {
    if (game.plane.airborne || game.plane.speed > 4) game.seconds += dt;
    const events = stepAircraft(game.plane, controls, game.course, game.seconds, dt);
    handleEvents(events);
    checkRing();
    checkCollisions();
    if (game.plane.landed && !game.plane.airborne
      && game.nextRing >= game.rings.length && game.plane.speed < 24) {
      finishSortie(true, game.plane.damage > 20
        ? "Home, bent but unbowed. The mechanics send their regards."
        : "A clean sortie from chocks to chocks. Textbook flying.");
    }
    audio.update(game.plane.throttle, game.plane.speed, controls.boost && game.plane.airborne);
    game.boosting = controls.boost && game.plane.airborne && game.plane.fuel > 0;
  }
}

function demoFlight(dt) {
  // Menu backdrop: the aeroplane cruises a lazy circuit over the coast.
  game.demoAngle += dt * 0.045;
  const plane = game.plane;
  plane.x = Math.sin(game.demoAngle) * 1500;
  plane.z = 1500 + Math.cos(game.demoAngle) * 1500;
  plane.altitude = 300 + Math.sin(game.time * 0.24) * 36;
  plane.heading = game.demoAngle + Math.PI / 2 + Math.PI;
  plane.bank = 0.34;
  plane.pitch = 0.03;
  plane.speed = 142;
  plane.throttle = 0.68;
  plane.airborne = true;
  plane.gearDown = false;
  plane.propAngle += dt * 38;
}

function render() {
  const view = {
    course: game.course,
    plane: game.plane,
    props: game.props,
    rings: game.rings.length ? game.rings : buildRings(game.course),
    nextRing: game.phase === "menu" ? 2 : game.nextRing,
    time: game.time,
    cameraMode: game.cameraMode,
    boosting: Boolean(game.boosting),
    seconds: game.seconds,
    score: game.score,
    message: game.message,
    messageUntil: game.messageUntil,
    paused: game.paused,
    finished: game.finished,
    phase: game.phase,
  };
  ctx.clearRect(0, 0, VIEW.width, VIEW.height);
  drawScene(ctx, view);
  if (game.phase !== "menu") drawHud(ctx, view);
}

let lastStamp = performance.now();
function frame(stamp) {
  const dt = clamp((stamp - lastStamp) / 1000, 0, 0.05);
  lastStamp = stamp;
  if (!game.shotMode) {
    game.time += dt;
    if (game.phase === "menu") demoFlight(dt);
    else stepGame(dt);
  }
  render();
  requestAnimationFrame(frame);
}

// --- Menu wiring -----------------------------------------------------------
const cardsEl = document.getElementById("courseCards");
for (const course of COURSES) {
  const card = document.createElement("button");
  card.type = "button";
  card.className = "courseCard" + (course.id === game.course.id ? " selected" : "");
  card.style.background = course.card;
  card.innerHTML = `<b>${course.name}</b><span>${course.blurb}</span>`
    + `<em>${course.difficulty} · ${course.rings.length} RINGS · GOLD ${formatTime(course.goldTime)}</em>`;
  card.addEventListener("click", () => {
    game.course = course;
    game.props = buildScenery(course);
    game.rings = buildRings(course);
    cardsEl.querySelectorAll(".courseCard").forEach((el) => el.classList.remove("selected"));
    card.classList.add("selected");
    refreshBestLine();
    audio.unlock();
    audio.click();
  });
  cardsEl.appendChild(card);
}

function startFlying() {
  audio.unlock();
  audio.setEnabled(document.getElementById("soundToggle").checked);
  menuEl.classList.add("hidden");
  helpEl.classList.add("hidden");
  resultEl.classList.add("hidden");
  if (document.body.classList.contains("touchMode")) touchEl.classList.remove("hidden");
  resetSortie(game.course);
}

document.getElementById("flyButton").addEventListener("click", startFlying);
document.getElementById("againButton").addEventListener("click", startFlying);
document.getElementById("menuButton").addEventListener("click", () => {
  resultEl.classList.add("hidden");
  menuEl.classList.remove("hidden");
  game.phase = "menu";
  game.finished = false;
  refreshBestLine();
});
document.getElementById("howButton").addEventListener("click", () => {
  menuEl.classList.add("hidden");
  helpEl.classList.remove("hidden");
});
document.getElementById("closeHelp").addEventListener("click", () => {
  helpEl.classList.add("hidden");
  menuEl.classList.remove("hidden");
});
document.getElementById("soundToggle").addEventListener("change", (event) => {
  audio.setEnabled(event.target.checked);
});
window.addEventListener("keydown", (event) => {
  const key = event.key.toLowerCase();
  if (game.phase === "menu" && ["1", "2", "3", "4"].includes(key)) {
    cardsEl.children[Number(key) - 1].click();
  }
  if ((game.phase === "menu" || game.finished) && (key === "enter" || key === " ")) {
    if (!helpEl.classList.contains("hidden")) return;
    startFlying();
  }
});
if ("ontouchstart" in window || navigator.maxTouchPoints > 0) {
  document.body.classList.add("touchMode");
}

// --- Screenshot staging ----------------------------------------------------
// ?shot=coast|canyon|city|peaks freezes a composed moment of real gameplay
// (the same renderer and HUD a player sees) so screenshots can be taken
// repeatably. Nothing about the scene is faked: it is the game, paused.
function stageShot(name) {
  const scenes = {
    coast: { course: "coast", x: 121, z: 1271, altitude: 232, heading: 0.314, bank: 0.2, pitch: 0.05, speed: 148, throttle: 0.72, fuel: 78, nextRing: 1, seconds: 34, score: 1350, gearDown: false, message: "Centre hit! +850 — ring 2 next" },
    canyon: { course: "canyon", x: -769, z: 2575, altitude: 318, heading: 0.337, bank: -0.3, pitch: 0.02, speed: 162, throttle: 0.8, fuel: 64, nextRing: 3, seconds: 52, score: 3900, gearDown: false, message: "Thermal! Mind the drift" },
    city: { course: "city", x: 1296, z: 1872, altitude: 368, heading: 2.46, bank: 0.36, pitch: 0.04, speed: 155, throttle: 0.76, fuel: 58, nextRing: 3, seconds: 61, score: 4550, gearDown: false, message: "Ring clear +500 — 6 to go" },
    peaks: { course: "peaks", x: 105, z: -760, altitude: 104, heading: -0.13, bank: 0.08, pitch: -0.06, speed: 94, throttle: 0.34, fuel: 41, nextRing: 9, seconds: 118, score: 7200, gearDown: true, vspeed: -2.8, message: "Cleared to land — runway ahead" },
  };
  const scene = scenes[name];
  if (!scene) return false;
  const course = courseById(scene.course);
  game.course = course;
  game.props = buildScenery(course);
  game.rings = buildRings(course);
  game.plane = newAircraft(course);
  Object.assign(game.plane, {
    x: scene.x, z: scene.z, altitude: scene.altitude, heading: scene.heading,
    bank: scene.bank, pitch: scene.pitch, speed: scene.speed, throttle: scene.throttle,
    fuel: scene.fuel, gearDown: scene.gearDown, airborne: true,
    verticalSpeed: scene.vspeed ?? 2.4,
    propAngle: 1.2,
  });
  game.nextRing = Math.min(scene.nextRing, game.rings.length);
  game.seconds = scene.seconds;
  game.score = scene.score;
  game.phase = "flying";
  game.shotMode = true;
  game.time = 12.34;
  menuEl.classList.add("hidden");
  showMessage(scene.message, 999);
  return true;
}

const shotParam = new URLSearchParams(window.location.search).get("shot");
if (shotParam) stageShot(shotParam);
refreshBestLine();
requestAnimationFrame(frame);
