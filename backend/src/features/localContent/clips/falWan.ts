import { readVendorError } from "../clients/httpError.js";
import type { ClipGenerator, ClipPhoto, ClipPollResult } from "./clipGenerator.js";

type FalJob = { status_url: string; response_url: string };

function falKey(): string {
  const k = process.env.FAL_KEY;
  if (!k) throw new Error("FAL_KEY missing");
  return k;
}

function parseJob(job: string): FalJob {
  return JSON.parse(job) as FalJob;
}

export const falWan: ClipGenerator = {
  name: "fal",

  async health(): Promise<boolean> {
    return Boolean(process.env.FAL_KEY);
  },

  async start(photo: ClipPhoto, prompt: string, _seconds: 5): Promise<string> {
    // fal expects a public image_url; callers should pass photo.url when using fal.
    const image_url = photo.url;
    if (!image_url.startsWith("http")) {
      throw new Error("falWan requires photo.url to be a public https URL");
    }

    const res = await fetch("https://queue.fal.run/fal-ai/wan/v2.2-5b/image-to-video", {
      method: "POST",
      headers: {
        Authorization: `Key ${falKey()}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ prompt, image_url }),
    });
    if (!res.ok) throw await readVendorError("fal", res);
    const data = (await res.json()) as {
      status_url?: string;
      response_url?: string;
    };
    if (!data.status_url || !data.response_url) {
      throw new Error("fal start: missing status_url/response_url");
    }
    return JSON.stringify({
      status_url: data.status_url,
      response_url: data.response_url,
    } satisfies FalJob);
  },

  async poll(job: string): Promise<ClipPollResult> {
    const { status_url, response_url } = parseJob(job);
    const st = await fetch(status_url, {
      headers: { Authorization: `Key ${falKey()}` },
    });
    if (!st.ok) throw await readVendorError("fal", st);
    const status = (await st.json()) as { status?: string };
    if (status.status === "IN_QUEUE" || status.status === "IN_PROGRESS") {
      return { done: false };
    }
    if (status.status !== "COMPLETED") {
      return { done: true, error: `fal status ${status.status ?? "unknown"}` };
    }

    const resp = await fetch(response_url, {
      headers: { Authorization: `Key ${falKey()}` },
    });
    if (!resp.ok) throw await readVendorError("fal", resp);
    const body = (await resp.json()) as { video?: { url?: string } };
    const url = body.video?.url;
    if (!url) return { done: true, error: "fal response missing video.url" };

    const vid = await fetch(url);
    if (!vid.ok) throw await readVendorError("fal-video", vid);
    return { done: true, bytes: Buffer.from(await vid.arrayBuffer()) };
  },
};
