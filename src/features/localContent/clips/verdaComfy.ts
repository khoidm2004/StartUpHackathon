import { readFileSync } from "node:fs";
import { join } from "node:path";
import { randomUUID } from "node:crypto";
import {
  CLIP_DEFAULTS,
  COMFY_NODES,
} from "../localContent.config.js";
import { readVendorError } from "../clients/httpError.js";
import type { ClipGenerator, ClipPhoto, ClipPollResult } from "./clipGenerator.js";

type Workflow = Record<string, { inputs: Record<string, unknown>; class_type: string }>;

function baseUrl(): string {
  const u = process.env.VERDA_COMFY_URL;
  if (!u) throw new Error("VERDA_COMFY_URL missing");
  return u.replace(/\/$/, "");
}

function authHeaders(): Record<string, string> {
  const token = process.env.VERDA_PROXY_TOKEN;
  if (!token) throw new Error("VERDA_PROXY_TOKEN missing");
  return { Authorization: `Bearer ${token}` };
}

function loadWorkflow(): Workflow {
  const path = join(process.cwd(), "workflows", "wan22_ti2v5b_i2v.api.json");
  return JSON.parse(readFileSync(path, "utf8")) as Workflow;
}

function setInput(wf: Workflow, nodeId: string, key: string, value: unknown): void {
  const node = wf[nodeId];
  if (!node) throw new Error(`COMFY node ${nodeId} missing`);
  node.inputs[key] = value;
}

export const verdaComfy: ClipGenerator = {
  name: "verda",

  async health(): Promise<boolean> {
    try {
      const res = await fetch(`${baseUrl()}/system_stats`, { headers: authHeaders() });
      return res.status === 200;
    } catch {
      return false;
    }
  },

  async start(photo: ClipPhoto, prompt: string, _seconds: 5): Promise<string> {
    const form = new FormData();
    const blob = new Blob([new Uint8Array(photo.bytes)], { type: photo.mime });
    form.append("image", blob, "clip-input.jpg");

    const up = await fetch(`${baseUrl()}/upload/image`, {
      method: "POST",
      headers: authHeaders(),
      body: form,
    });
    if (!up.ok) throw await readVendorError("verda-comfy", up);
    const uploaded = (await up.json()) as { name?: string };
    if (!uploaded.name) throw new Error("verda-comfy upload: missing name");

    const wf = loadWorkflow();
    setInput(wf, COMFY_NODES.image, "image", uploaded.name);
    setInput(wf, COMFY_NODES.positive, "text", prompt);
    setInput(wf, COMFY_NODES.seed, "seed", Math.floor(Math.random() * 1e15));
    setInput(wf, COMFY_NODES.length, "length", CLIP_DEFAULTS.length);
    setInput(wf, COMFY_NODES.width, "width", CLIP_DEFAULTS.width);
    setInput(wf, COMFY_NODES.height, "height", CLIP_DEFAULTS.height);

    const client_id = randomUUID();
    const res = await fetch(`${baseUrl()}/prompt`, {
      method: "POST",
      headers: { ...authHeaders(), "Content-Type": "application/json" },
      body: JSON.stringify({ prompt: wf, client_id }),
    });
    if (!res.ok) throw await readVendorError("verda-comfy", res);
    const data = (await res.json()) as { prompt_id?: string };
    if (!data.prompt_id) throw new Error("verda-comfy prompt: missing prompt_id");
    return data.prompt_id;
  },

  async poll(job: string): Promise<ClipPollResult> {
    const res = await fetch(`${baseUrl()}/history/${job}`, { headers: authHeaders() });
    if (!res.ok) throw await readVendorError("verda-comfy", res);
    const hist = (await res.json()) as Record<
      string,
      {
        status?: { status_str?: string; completed?: boolean };
        outputs?: Record<
          string,
          { gifs?: Array<{ filename: string; subfolder?: string; type?: string }>; videos?: Array<{ filename: string; subfolder?: string; type?: string }> }
        >;
      }
    >;
    const entry = hist[job];
    if (!entry) return { done: false };

    const outputs = entry.outputs ?? {};
    let file: { filename: string; subfolder?: string; type?: string } | undefined;
    for (const out of Object.values(outputs)) {
      file = out.gifs?.[0] ?? out.videos?.[0];
      if (file) break;
    }
    if (!file) {
      if (entry.status?.completed === false) return { done: false };
      if (entry.status?.status_str === "error") return { done: true, error: "comfy error" };
      return { done: false };
    }

    const qs = new URLSearchParams({
      filename: file.filename,
      subfolder: file.subfolder ?? "",
      type: file.type ?? "output",
    });
    const vid = await fetch(`${baseUrl()}/view?${qs}`, { headers: authHeaders() });
    if (!vid.ok) throw await readVendorError("verda-comfy", vid);
    return { done: true, bytes: Buffer.from(await vid.arrayBuffer()) };
  },
};
