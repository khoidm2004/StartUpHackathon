import { execFile } from "node:child_process";
import { mkdtemp, rm, writeFile, readFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { promisify } from "node:util";
import ffmpegPath from "ffmpeg-static";
import type { Segment } from "../filmPlan.js";
import { FILM } from "../localContent.config.js";

const execFileAsync = promisify(execFile);

export type FilmFiles = {
  clips: Buffer[];
  photos: Buffer[];
  overlays: Buffer[]; // parallel to segments that need overlay PNG (clip/photo)
  endCard: Buffer;
};

function bin(): string {
  if (!ffmpegPath) throw new Error("ffmpeg-static path missing");
  return ffmpegPath;
}

async function runFfmpeg(args: string[]): Promise<void> {
  try {
    await execFileAsync(bin(), args, { maxBuffer: 20 * 1024 * 1024 });
  } catch (e) {
    const err = e as { stderr?: Buffer | string; message?: string };
    const tail = String(err.stderr ?? err.message ?? e).slice(-500);
    throw new Error(`ffmpeg failed: ${tail}`);
  }
}

/**
 * Assemble a vertical film from planned segments + music (design.md Film assembly).
 */
export async function assembleFilm(
  segments: Segment[],
  files: FilmFiles,
  music: Buffer,
  seconds: number,
): Promise<Buffer> {
  const dir = await mkdtemp(join(tmpdir(), "geo-film-"));
  try {
    const segPaths: string[] = [];
    let overlayIdx = 0;
    let photoIdx = 0;

    for (let i = 0; i < segments.length; i++) {
      const seg = segments[i];
      const out = join(dir, `seg${i}.mp4`);

      if (seg.type === "endcard") {
        const endPath = join(dir, "endcard.png");
        await writeFile(endPath, files.endCard);
        await runFfmpeg([
          "-y",
          "-loop",
          "1",
          "-i",
          endPath,
          "-t",
          String(seg.seconds),
          "-r",
          String(FILM.fps),
          "-c:v",
          "libx264",
          "-preset",
          "veryfast",
          "-crf",
          "23",
          "-pix_fmt",
          "yuv420p",
          out,
        ]);
      } else if (seg.type === "clip") {
        const clipBuf = files.clips[seg.clipIndex ?? 0];
        if (!clipBuf) throw new Error(`missing clip ${seg.clipIndex}`);
        const clipPath = join(dir, `clip${i}.mp4`);
        const ovPath = join(dir, `ov${i}.png`);
        await writeFile(clipPath, clipBuf);
        await writeFile(ovPath, files.overlays[overlayIdx++] ?? Buffer.alloc(0));
        await runFfmpeg([
          "-y",
          "-i",
          clipPath,
          "-i",
          ovPath,
          "-filter_complex",
          "[0:v]scale=720:1280:force_original_aspect_ratio=increase,crop=720:1280,fps=30,setsar=1[v];[v][1:v]overlay=0:0",
          "-t",
          String(seg.seconds),
          "-an",
          "-c:v",
          "libx264",
          "-preset",
          "veryfast",
          "-crf",
          "23",
          "-pix_fmt",
          "yuv420p",
          out,
        ]);
      } else {
        const photoBuf = files.photos[photoIdx++] ?? files.photos[0];
        if (!photoBuf) throw new Error("missing photo for film segment");
        const photoPath = join(dir, `photo${i}.jpg`);
        const ovPath = join(dir, `ov${i}.png`);
        await writeFile(photoPath, photoBuf);
        await writeFile(ovPath, files.overlays[overlayIdx++] ?? Buffer.alloc(0));
        const frames = seg.seconds * FILM.fps;
        await runFfmpeg([
          "-y",
          "-loop",
          "1",
          "-i",
          photoPath,
          "-i",
          ovPath,
          "-filter_complex",
          `[0:v]scale=1440:-2,zoompan=z='min(zoom+0.0012,1.25)':d=${frames}:s=720x1280:fps=30[v];[v][1:v]overlay=0:0`,
          "-t",
          String(seg.seconds),
          "-an",
          "-c:v",
          "libx264",
          "-preset",
          "veryfast",
          "-crf",
          "23",
          "-pix_fmt",
          "yuv420p",
          out,
        ]);
      }
      segPaths.push(out);
    }

    const listPath = join(dir, "list.txt");
    await writeFile(
      listPath,
      segPaths.map((p) => `file '${p.replace(/'/g, "'\\''")}'`).join("\n"),
    );
    const musicPath = join(dir, "music.mp3");
    await writeFile(musicPath, music);
    const videoPath = join(dir, "video.mp4");
    const fadeStart = Math.max(0, seconds - FILM.musicFadeSeconds);
    await runFfmpeg([
      "-y",
      "-f",
      "concat",
      "-safe",
      "0",
      "-i",
      listPath,
      "-i",
      musicPath,
      "-filter_complex",
      `[1:a]atrim=0:${seconds},afade=t=out:st=${fadeStart}:d=${FILM.musicFadeSeconds}[a]`,
      "-map",
      "0:v",
      "-map",
      "[a]",
      "-c:v",
      "copy",
      "-c:a",
      "aac",
      "-b:a",
      "128k",
      "-shortest",
      "-movflags",
      "+faststart",
      videoPath,
    ]);
    return await readFile(videoPath);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}
