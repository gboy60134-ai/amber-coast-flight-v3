// Course catalogue for Zephyr Vale: four hand-laid ring sorties, each with
// its own biome palette, weather and medal targets. Ring layouts are given
// as [east, north, altitude] offsets in metres from the home runway, so a
// course reads like a chart a pilot could brief from.

export const COURSES = [
  {
    id: "coast",
    name: "Sunrise Coast",
    blurb: "Golden light over a turquoise bay. Gentle rings, sea breeze, one low pass over the harbour.",
    difficulty: "EASY",
    wind: 2.2,
    gust: 1.1,
    goldTime: 95,
    silverTime: 125,
    fuel: 100,
    palette: {
      skyTop: "#2b6cb8", skyMid: "#7ec8ee", skyLow: "#ffd9a0", sun: "#fff3c4", sunGlow: "rgba(255,190,90,.55)",
      far: "#5b84a8", mid: "#3f7d6b", groundA: "#4da35f", groundB: "#3c8a50", water: "#1f9db4",
      prop: "#2e6b46", accent: "#ffb340", fog: "rgba(255,217,160,.20)", night: 0,
    },
    card: "linear-gradient(160deg,#ffb340,#2b9db4 70%)",
    rings: [
      [0, 900, 180], [260, 1700, 240], [720, 2300, 300], [1250, 2700, 260],
      [1650, 2100, 190], [1500, 1300, 150], [900, 800, 210], [350, 500, 170],
    ],
  },
  {
    id: "canyon",
    name: "Ember Canyon",
    blurb: "Thread a rust-red gorge at dusk. Tight turns between mesas and a thermal that shoves you sideways.",
    difficulty: "MEDIUM",
    wind: 4.5,
    gust: 3.2,
    goldTime: 110,
    silverTime: 145,
    fuel: 100,
    palette: {
      skyTop: "#3a2a6b", skyMid: "#b84a6e", skyLow: "#ff9a4d", sun: "#ffe6b0", sunGlow: "rgba(255,120,60,.55)",
      far: "#7a3b4f", mid: "#9c4a33", groundA: "#c97b4a", groundB: "#a85f36", water: "#3f7d8c",
      prop: "#6e3a26", accent: "#ffd166", fog: "rgba(255,154,77,.18)", night: 0,
    },
    card: "linear-gradient(160deg,#ff9a4d,#7a2a4f 75%)",
    rings: [
      [0, 850, 210], [-420, 1500, 300], [-900, 2200, 380], [-620, 3000, 300],
      [80, 3400, 240], [760, 3100, 330], [1080, 2300, 260], [700, 1400, 190], [240, 700, 170],
    ],
  },
  {
    id: "city",
    name: "Neon Harbour",
    blurb: "A night circuit over a lit harbour city. Towers are obstacles, the beacon rings glow cyan.",
    difficulty: "HARD",
    wind: 3.4,
    gust: 2.0,
    goldTime: 115,
    silverTime: 150,
    fuel: 95,
    palette: {
      skyTop: "#050b26", skyMid: "#10265c", skyLow: "#274b7a", sun: "#f4f7ff", sunGlow: "rgba(160,200,255,.4)",
      far: "#14264a", mid: "#1b3358", groundA: "#213a5c", groundB: "#1a304e", water: "#0d2f52",
      prop: "#0e1c30", accent: "#39e6ff", fog: "rgba(39,75,122,.25)", night: 1,
    },
    card: "linear-gradient(160deg,#274b7a,#050b26 75%)",
    rings: [
      [0, 900, 260], [520, 1600, 340], [1150, 2050, 300], [1600, 1500, 380],
      [1450, 700, 300], [800, 250, 240], [150, 450, 200], [-350, 1100, 290], [-250, 1900, 240],
    ],
  },
  {
    id: "peaks",
    name: "Aurora Peaks",
    blurb: "Snowfields under a green aurora. High rings, thin air, and a steep final approach to the strip.",
    difficulty: "EXPERT",
    wind: 6.0,
    gust: 4.4,
    goldTime: 125,
    silverTime: 165,
    fuel: 105,
    palette: {
      skyTop: "#071a33", skyMid: "#14506b", skyLow: "#bfe8dd", sun: "#eafff4", sunGlow: "rgba(90,255,190,.35)",
      far: "#7fa8c4", mid: "#a9c8dc", groundA: "#eef5fa", groundB: "#d9e8f1", water: "#7fb6c9",
      prop: "#33566b", accent: "#5affbe", fog: "rgba(191,232,221,.22)", night: 0.55,
    },
    card: "linear-gradient(160deg,#5affbe,#14506b 75%)",
    rings: [
      [0, 950, 320], [-560, 1750, 470], [-1150, 2600, 560], [-700, 3450, 480],
      [150, 3800, 540], [950, 3400, 450], [1350, 2500, 520], [950, 1500, 390], [380, 800, 300],
    ],
  },
];

export function courseById(id) {
  return COURSES.find((course) => course.id === id) || COURSES[0];
}

export function medalFor(course, seconds, ringsHit, ringsTotal, landed) {
  if (!landed || ringsHit < ringsTotal) return "Sortie logged";
  if (seconds <= course.goldTime) return "Gold Medal";
  if (seconds <= course.silverTime) return "Silver Medal";
  return "Bronze Medal";
}

export function ringRadius(course, index) {
  const base = course.difficulty === "EASY" ? 46 : course.difficulty === "EXPERT" ? 34 : 39;
  return base - Math.min(6, index);
}
