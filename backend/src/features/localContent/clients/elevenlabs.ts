import { MODELS } from "../localContent.config.js";
import { readVendorError } from "./httpError.js";

/**
 * Compose instrumental music via ElevenLabs Music API.
 * Task 0.4: POST /v1/music — prompt, music_length_ms, model_id, force_instrumental → audio bytes.
 */
export async function composeMusic(prompt: string, lengthMs: number): Promise<Buffer> {
  const key = process.env.ELEVENLABS_API_KEY;
  if (!key) throw new Error("ELEVENLABS_API_KEY missing");

  const res = await fetch("https://api.elevenlabs.io/v1/music", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "xi-api-key": key,
      Accept: "audio/mpeg",
    },
    body: JSON.stringify({
      prompt,
      music_length_ms: lengthMs,
      model_id: MODELS.music,
      force_instrumental: true,
    }),
  });

  if (!res.ok) throw await readVendorError("elevenlabs", res);

  const ab = await res.arrayBuffer();
  return Buffer.from(ab);
}
