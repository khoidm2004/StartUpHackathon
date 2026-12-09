import { CLIP_MAX_WAIT_MS, CLIP_POLL_MS, COST_USD, MODELS } from "./localContent.config.js";
import { composeMusic } from "./clients/elevenlabs.js";
import { chatText } from "./clients/groq.js";
import { getClipGenerator } from "./clips/clipGenerator.js";
import { planFilm } from "./filmPlan.js";
import * as repo from "./localContent.repo.js";
import type { ContentAsset, ContentIdea, Lang } from "./localContent.types.js";
import {
  briefPrompt,
  captionPrompt,
  clipPrompt,
  musicPrompt,
} from "./prompts.js";
import { findUnknownPrices } from "./priceCheck.js";
import { assembleFilm } from "./render/film.js";
import { endCard, overlayPng, postImage } from "./render/overlay.js";

function sleep(ms: number): Promise<void> {
  return new Promise((r) => setTimeout(r, ms));
}

async function genText(
  idea: ContentIdea,
  asset: ContentAsset,
  kind: "brief" | "caption",
): Promise<void> {
  const profile = await repo.getProfile(idea.company_id);
  if (!profile) throw new Error("profile missing");
  const lang = (asset.language ?? "en") as Lang;
  const prompt =
    kind === "brief"
      ? briefPrompt(profile, idea, idea.event, lang)
      : captionPrompt(profile, idea, idea.event, lang);

  let text = (await chatText(MODELS.text, prompt)).trim().slice(0, 600);
  let bad = findUnknownPrices(text, profile.offerings);
  if (bad.length) {
    text = (await chatText(MODELS.text, prompt + "\nFix prices to match the menu exactly."))
      .trim()
      .slice(0, 600);
    bad = findUnknownPrices(text, profile.offerings);
    if (bad.length) {
      await repo.updateAsset(asset.id, {
        status: "failed",
        error: "price_mismatch",
        text_content: text,
      });
      return;
    }
  }
  await repo.updateAsset(asset.id, {
    status: "ready",
    text_content: text,
    error: null,
    est_cost_usd: COST_USD.text,
  });
}

async function genPostImage(idea: ContentIdea, asset: ContentAsset): Promise<void> {
  const profile = await repo.getProfile(idea.company_id);
  if (!profile) throw new Error("profile missing");
  const offeringId = idea.offer.offering_ids[0];
  const offering = profile.offerings.find((o) => o.id === offeringId);
  if (!offering?.photo_path) throw new Error("no offering photo");
  const photo = await repo.download(offering.photo_path);
  const signal = idea.event?.title;
  const jpeg = await postImage(
    photo,
    {
      offer: idea.offer.text.en,
      signal,
      cta: idea.cta.en,
    },
    profile.brand_voice,
  );
  const path = `${idea.company_id}/ideas/${idea.id}/post.jpg`;
  await repo.upload(path, jpeg, "image/jpeg");
  await repo.updateAsset(asset.id, {
    status: "ready",
    storage_path: path,
    error: null,
  });
}

async function genMusic(idea: ContentIdea, asset: ContentAsset): Promise<void> {
  const profile = await repo.getProfile(idea.company_id);
  if (!profile) throw new Error("profile missing");
  const seconds = idea.video_seconds ?? 30;
  const bytes = await composeMusic(musicPrompt(profile, seconds), seconds * 1000);
  const path = `${idea.company_id}/ideas/${idea.id}/music.mp3`;
  await repo.upload(path, bytes, "audio/mpeg");
  await repo.updateAsset(asset.id, {
    status: "ready",
    storage_path: path,
    error: null,
    est_cost_usd: COST_USD.musicPer30s * (seconds / 30),
  });
}

async function genClip(idea: ContentIdea, asset: ContentAsset): Promise<void> {
  const profile = await repo.getProfile(idea.company_id);
  if (!profile) throw new Error("profile missing");
  const gen = getClipGenerator();
  const ok = await gen.health();
  if (!ok) {
    await repo.updateAsset(asset.id, { status: "waiting_generator", error: null });
    return;
  }

  const photos = idea.offer.offering_ids
    .map((id) => profile.offerings.find((o) => o.id === id))
    .filter((o) => o?.photo_path);
  const pick = photos[asset.seq % Math.max(photos.length, 1)];
  if (!pick?.photo_path) throw new Error("no clip photo");
  const bytes = await repo.download(pick.photo_path);
  const prompt = clipPrompt(profile, pick, idea.trigger_type);
  const base = (process.env.SUPABASE_URL ?? "").replace(/\/$/, "");
  const url = `${base}/storage/v1/object/public/content-assets/${pick.photo_path}`;

  const job = await gen.start(
    { url, bytes, mime: "image/jpeg" },
    prompt,
    5,
  );
  await repo.updateAsset(asset.id, { provider_job_id: job, status: "pending" });

  const started = Date.now();
  while (Date.now() - started < CLIP_MAX_WAIT_MS) {
    const poll = await gen.poll(job);
    if (!poll.done) {
      await sleep(CLIP_POLL_MS);
      continue;
    }
    if ("error" in poll && poll.error) {
      await repo.updateAsset(asset.id, { status: "failed", error: poll.error });
      return;
    }
    if ("bytes" in poll && poll.bytes) {
      const path = `${idea.company_id}/ideas/${idea.id}/clips/${asset.seq}.mp4`;
      await repo.upload(path, poll.bytes, "video/mp4");
      await repo.updateAsset(asset.id, {
        status: "ready",
        storage_path: path,
        error: null,
        est_cost_usd:
          process.env.CLIP_GENERATOR === "fal" ? COST_USD.clipFal : COST_USD.clipVerda,
      });
      return;
    }
  }
  await repo.updateAsset(asset.id, { status: "failed", error: "clip timeout" });
}

async function genFilm(idea: ContentIdea, asset: ContentAsset): Promise<void> {
  const assets = await repo.listAssets({ idea_id: idea.id });
  const clips = assets
    .filter((a) => a.kind === "clip")
    .sort((a, b) => a.seq - b.seq);
  const music = assets.find((a) => a.kind === "music");
  if (!music || music.status !== "ready" || !music.storage_path) return;
  if (clips.some((c) => c.status !== "ready" || !c.storage_path)) return;

  const profile = await repo.getProfile(idea.company_id);
  if (!profile) throw new Error("profile missing");

  const seconds = (idea.video_seconds ?? 30) as 30 | 60 | 90;
  const photoPaths = idea.offer.offering_ids
    .map((id) => profile.offerings.find((o) => o.id === id)?.photo_path)
    .filter((p): p is string => Boolean(p));
  const segments = planFilm(seconds, photoPaths.length ? photoPaths : ["x"]);

  const clipBufs: Buffer[] = [];
  for (const c of clips) {
    clipBufs.push(await repo.download(c.storage_path!));
  }
  const photoBufs: Buffer[] = [];
  for (const p of photoPaths.slice(0, 2)) {
    photoBufs.push(await repo.download(p));
  }
  if (photoBufs.length === 0 && clipBufs[0]) {
    // fallback: not ideal; use a tiny jpeg from first frame unavailable — require photos
    throw new Error("film needs offering photos");
  }

  const overlays: Buffer[] = [];
  for (const s of segments) {
    if (s.type === "clip" || s.type === "photo") {
      const kind = s.overlay ?? "offer";
      const text =
        kind === "hook"
          ? idea.event?.title ?? idea.offer.text.en
          : kind === "offer"
            ? idea.offer.text.en
            : kind === "signal"
              ? idea.event?.title ?? idea.offer.text.en
              : idea.cta.en;
      overlays.push(await overlayPng(kind, text));
    }
  }
  const card = await endCard(profile, idea.cta.en, profile.brand_voice);
  const musicBuf = await repo.download(music.storage_path);
  const mp4 = await assembleFilm(
    segments,
    { clips: clipBufs, photos: photoBufs, overlays, endCard: card },
    musicBuf,
    seconds,
  );
  const path = `${idea.company_id}/ideas/${idea.id}/video.mp4`;
  await repo.upload(path, mp4, "video/mp4");
  await repo.updateAsset(asset.id, {
    status: "ready",
    storage_path: path,
    error: null,
  });
}

async function processAsset(idea: ContentIdea, asset: ContentAsset): Promise<void> {
  if (asset.status === "ready") return;
  switch (asset.kind) {
    case "brief":
      await genText(idea, asset, "brief");
      break;
    case "caption":
      await genText(idea, asset, "caption");
      break;
    case "post_image":
      await genPostImage(idea, asset);
      break;
    case "music":
      await genMusic(idea, asset);
      break;
    case "clip":
      await genClip(idea, asset);
      break;
    case "film":
      await genFilm(idea, asset);
      break;
  }
}

const KIND_ORDER = ["brief", "caption", "post_image", "music", "clip", "film"] as const;

/** Process one Idea's assets; never throws — failures go on the asset row. */
export async function processIdea(ideaId: string): Promise<void> {
  try {
    const idea = await repo.getIdea(ideaId);
    if (!idea) return;
    const assets = [...idea.assets].sort(
      (a, b) => KIND_ORDER.indexOf(a.kind) - KIND_ORDER.indexOf(b.kind) || a.seq - b.seq,
    );
    for (const asset of assets) {
      if (asset.status === "ready") continue;
      // waiting_generator clips: genClip re-checks health and generates or stays waiting
      try {
        await processAsset(idea, asset);
      } catch (e) {
        await repo.updateAsset(asset.id, {
          status: "failed",
          error: (e as Error).message.slice(0, 500),
        });
      }
    }
    // retry film if inputs became ready
    const refreshed = await repo.getIdea(ideaId);
    const film = refreshed?.assets.find((a) => a.kind === "film");
    if (film && film.status !== "ready") {
      try {
        await genFilm(refreshed!, film);
      } catch (e) {
        await repo.updateAsset(film.id, {
          status: "failed",
          error: (e as Error).message.slice(0, 500),
        });
      }
    }
  } catch (e) {
    console.error("processIdea", ideaId, e);
  }
}

export async function runPendingClips(): Promise<void> {
  const waiting = await repo.listAssets({ status: "waiting_generator", kind: "clip" });
  const gen = getClipGenerator();
  if (await gen.health()) {
    const ideaIds = [...new Set(waiting.map((a) => a.idea_id))];
    for (const ideaId of ideaIds) {
      await processIdea(ideaId);
    }
  }
  // films whose inputs are ready
  const pendingFilms = await repo.listAssets({ status: "pending", kind: "film" });
  const failedFilms = await repo.listAssets({ status: "failed", kind: "film" });
  for (const film of [...pendingFilms, ...failedFilms]) {
    const idea = await repo.getIdea(film.idea_id);
    if (!idea) continue;
    const clips = idea.assets.filter((a) => a.kind === "clip");
    const music = idea.assets.find((a) => a.kind === "music");
    if (music?.status === "ready" && clips.every((c) => c.status === "ready")) {
      try {
        await genFilm(idea, film);
      } catch (e) {
        await repo.updateAsset(film.id, {
          status: "failed",
          error: (e as Error).message.slice(0, 500),
        });
      }
    }
  }
}
