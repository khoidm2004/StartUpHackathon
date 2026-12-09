/**
 * Task 9 smoke: build a ~30s 720x1280 mp4 from synthetic clips/photos + silent music.
 * node --env-file=.env scripts/smoke-assemble-film.mjs
 */
import { execFileSync } from "node:child_process";
import { mkdtemp, writeFile, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import ffmpegPath from "ffmpeg-static";
import { planFilm } from "../dist/features/localContent/filmPlan.js";
import { overlayPng, endCard } from "../dist/features/localContent/render/overlay.js";
import { assembleFilm } from "../dist/features/localContent/render/film.js";
import { demoProfile } from "../dist/features/localContent/testFixtures.js";

function ff(args) {
  execFileSync(ffmpegPath, args, { stdio: "ignore" });
}

const dir = await mkdtemp(join(tmpdir(), "geo-smoke-"));
try {
  const clips = [];
  for (let i = 0; i < 3; i++) {
    const p = join(dir, `c${i}.mp4`);
    ff([
      "-y",
      "-f",
      "lavfi",
      "-i",
      `color=c=0x${["c45c26", "8b4513", "d2691e"][i]}:s=704x1280:d=5`,
      "-c:v",
      "libx264",
      "-pix_fmt",
      "yuv420p",
      p,
    ]);
    clips.push(await readFile(p));
  }
  const photos = [];
  for (let i = 0; i < 2; i++) {
    const p = join(dir, `p${i}.jpg`);
    ff(["-y", "-f", "lavfi", "-i", `color=c=0x${["f5deb3", "ffe4c4"][i]}:s=1080x1350:d=1`, "-frames:v", "1", p]);
    photos.push(await readFile(p));
  }
  const musicPath = join(dir, "m.mp3");
  ff(["-y", "-f", "lavfi", "-i", "anullsrc=r=44100:cl=stereo", "-t", "30", "-q:a", "9", musicPath]);
  const music = await readFile(musicPath);

  const segments = planFilm(30, ["a", "b"]);
  const overlays = [];
  for (const s of segments) {
    if (s.type === "clip" || s.type === "photo") {
      overlays.push(await overlayPng(s.overlay ?? "offer", `SEG ${s.overlay ?? ""}`));
    }
  }
  const card = await endCard(demoProfile, "Come by: Esimerkkikatu 5", demoProfile.brand_voice);
  const mp4 = await assembleFilm(segments, { clips, photos, overlays, endCard: card }, music, 30);
  const out = join(process.cwd(), "tmp-smoke-film.mp4");
  await writeFile(out, mp4);
  let probe = "";
  try {
    execFileSync(ffmpegPath, ["-i", out], { encoding: "utf8", stdio: ["ignore", "ignore", "pipe"] });
  } catch (e) {
    probe = String(e.stderr ?? "");
  }
  console.log(probe.split("\n").filter((l) => /Duration|Video:|Audio:/.test(l)).join("\n"));
  console.log("wrote", out, "bytes", mp4.length);
  if (!/Duration: 00:00:30/.test(probe) || !/720x1280/.test(probe) || !/Audio: aac/.test(probe)) {
    throw new Error("probe checks failed");
  }
  console.log("OK");
} finally {
  await rm(dir, { recursive: true, force: true });
}
