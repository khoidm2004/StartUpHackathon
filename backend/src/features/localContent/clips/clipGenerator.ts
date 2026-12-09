import { falWan } from "./falWan.js";
import { verdaComfy } from "./verdaComfy.js";

export type ClipPhoto = { url: string; bytes: Buffer; mime: string };

export type ClipPollResult =
  | { done: false }
  | { done: true; bytes: Buffer }
  | { done: true; error: string };

export interface ClipGenerator {
  name: "verda" | "fal";
  health(): Promise<boolean>;
  start(photo: ClipPhoto, prompt: string, seconds: 5): Promise<string /* job id */>;
  poll(job: string): Promise<ClipPollResult>;
}

export function getClipGenerator(): ClipGenerator {
  const which = (process.env.CLIP_GENERATOR ?? "verda").toLowerCase();
  return which === "fal" ? falWan : verdaComfy;
}
