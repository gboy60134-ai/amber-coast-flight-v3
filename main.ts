// Hand-in program for Zephyr Vale — Ring Pilot.
// Copies the playable game and its screenshots into the output directory
// and writes the dossier the judge reads, using the kit's own builder so
// the bytes match the gate's rebuild exactly. Runs twice in the grader,
// so every step is deterministic: sorted walks, no clocks, no randomness.

import { cp, mkdir, readdir, rm, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { buildDossier } from "./vendor/makefun-game.ts";

const repoRoot = dirname(fileURLToPath(import.meta.url));
const outputDir = process.env.MAKEFUN_OUTPUT_DIR || "/output";

const CAPS = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 48 * 1024 * 1024,
  game_path_max_bytes: 1000,
};

async function clearOutput() {
  await mkdir(outputDir, { recursive: true });
  const entries = await readdir(outputDir);
  for (const entry of entries.sort()) {
    await rm(join(outputDir, entry), { recursive: true, force: true });
  }
}

async function copyTree(name) {
  await cp(join(repoRoot, name), join(outputDir, name), {
    recursive: true,
    dereference: false,
  });
}

async function main() {
  await clearOutput();
  await copyTree("game");
  await copyTree("screenshots");
  const dossier = buildDossier(repoRoot, CAPS);
  await writeFile(join(outputDir, "dossier.json"), dossier);
  const shots = (await readdir(join(repoRoot, "screenshots"))).sort();
  console.log(`Zephyr Vale handed in: game/ + ${shots.length} screenshots (${shots.join(", ")})`);
  console.log(`dossier.json ${dossier.length} bytes -> ${outputDir}`);
}

await main();
