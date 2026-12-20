// Deterministic scenery for each biome: the same seed always grows the same
// trees, towers, mesas and buoys, so a course can be learned and briefed.

function mulberry(seed) {
  let state = seed >>> 0;
  return function next() {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const SEEDS = { coast: 1103515245, canyon: 22695477, city: 134775813, peaks: 1103515245 ^ 0x5f3759df };

export function buildScenery(course) {
  const random = mulberry(SEEDS[course.id] || 42);
  const props = [];
  const kinds = {
    coast: ["pine", "pine", "palm", "house", "buoy", "lamp"],
    canyon: ["mesa", "rock", "cactus", "mesa", "rock", "lamp"],
    city: ["tower", "tower", "block", "crane", "lamp", "tower"],
    peaks: ["pine", "peak", "pine", "cabin", "rock", "lamp"],
  }[course.id];
  for (let i = 0; i < 430; i += 1) {
    const angle = random() * Math.PI * 2;
    const radius = 260 + random() * 3600;
    const x = Math.cos(angle) * radius + (random() - 0.5) * 700;
    const z = 1600 + Math.sin(angle) * radius;
    if (Math.abs(x) < 90 && z > -700 && z < 900) continue; // keep the strip clear
    let kind = kinds[Math.floor(random() * kinds.length)];
    if (course.id === "coast" && x > 640) kind = "buoy";
    if (course.id === "coast" && x <= 640 && kind === "buoy") kind = "pine";
    if (course.id === "city" && z > 2550) kind = "lamp";
    const tall = kind === "tower" ? 90 + random() * 190
      : kind === "mesa" || kind === "peak" ? 120 + random() * 260
      : kind === "crane" ? 70 + random() * 60
      : 26 + random() * 34;
    props.push({
      kind, x, z,
      height: tall,
      width: kind === "mesa" || kind === "peak" ? 150 + random() * 260
        : kind === "tower" || kind === "block" ? 58 + random() * 62
        : 12 + random() * 20,
      hue: random(),
      lit: random(),
    });
  }
  props.sort((a, b) => a.z - b.z);
  return props;
}

export const RUNWAY = {
  x: 0, zNear: -420, zFar: 520, halfWidth: 26, heading: 0,
  thresholdZ: -300, touchdownZ: -120,
};

export function onRunway(x, z) {
  return Math.abs(x - RUNWAY.x) <= RUNWAY.halfWidth && z >= RUNWAY.zNear && z <= RUNWAY.zFar;
}

export function terrainHeight(course, x, z) {
  // Gentle analytic relief away from the airfield; flat near the strip so
  // takeoffs and landings are decided by the pilot, not by a hidden bump.
  const airfield = Math.max(0, 1 - Math.hypot(x, z - 100) / 900);
  const rolling = Math.sin(x * 0.0016) * Math.cos(z * 0.0013) * 26
    + Math.sin((x + z) * 0.0007) * 18;
  const relief = course.id === "canyon" || course.id === "peaks" ? 2.1 : 1;
  return Math.max(0, rolling * relief) * (1 - airfield);
}

export function windAt(course, seconds, altitude) {
  const base = course.wind;
  const gustWave = Math.sin(seconds * 0.45) * 0.6 + Math.sin(seconds * 1.7 + 1.3) * 0.4;
  const shear = Math.min(1.6, altitude / 420);
  return {
    east: base * 0.72 * shear + course.gust * gustWave,
    north: base * 0.28 * shear - course.gust * gustWave * 0.5,
    strength: Math.abs(base * shear + course.gust * gustWave),
  };
}
