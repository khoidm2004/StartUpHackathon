import { CAPTION_MAX_CHARS, VIDEO_IDEA_MAX_CHARS } from "./localContent.config.js";
import { HttpError } from "./httpError.js";
import * as repo from "./localContent.repo.js";
import type { ContentIdea } from "./localContent.types.js";
import { findUnknownPrices } from "./priceCheck.js";

export type ReviewBody = {
  action: "approve" | "reject" | "edit_text" | "publish";
  asset_id?: string;
  text?: string;
  published_url?: string;
};

export async function reviewIdea(ideaId: string, body: ReviewBody): Promise<ContentIdea> {
  const idea = await repo.getIdea(ideaId);
  if (!idea) throw new HttpError(404, "idea_not_found");

  if (body.action === "reject") {
    return repo.updateIdea(ideaId, { status: "rejected" });
  }

  if (body.action === "approve") {
    const readyText = idea.assets.some(
      (a) =>
        (a.kind === "caption" || a.kind === "brief") &&
        a.status === "ready" &&
        Boolean(a.text_content),
    );
    if (!readyText) throw new HttpError(409, "no_ready_text");
    return repo.updateIdea(ideaId, { status: "approved" });
  }

  if (body.action === "edit_text") {
    if (!body.asset_id || typeof body.text !== "string") {
      throw new HttpError(400, "asset_id and text required");
    }
    const text = body.text.trim();
    const asset = idea.assets.find((a) => a.id === body.asset_id);
    if (!asset || (asset.kind !== "caption" && asset.kind !== "brief")) {
      throw new HttpError(400, "invalid asset");
    }
    const max = asset.kind === "brief" ? VIDEO_IDEA_MAX_CHARS : CAPTION_MAX_CHARS;
    if (text.length < 1 || text.length > max) {
      throw new HttpError(400, "text length");
    }
    const profile = await repo.getProfile(idea.company_id);
    if (!profile) throw new HttpError(404, "profile_not_found");
    const bad = findUnknownPrices(text, profile.offerings);
    if (bad.length) throw new HttpError(400, "price_mismatch");
    await repo.updateAsset(asset.id, { text_content: text, status: "ready", error: null });
    const updated = await repo.getIdea(ideaId);
    if (!updated) throw new HttpError(404, "idea_not_found");
    return updated;
  }

  if (body.action === "publish") {
    if (idea.status !== "approved") throw new HttpError(409, "not_approved");
    const url = body.published_url ?? "";
    if (!url.startsWith("https://")) throw new HttpError(400, "published_url");
    return repo.updateIdea(ideaId, {
      status: "published",
      published_url: url,
      published_at: new Date().toISOString(),
    });
  }

  throw new HttpError(400, "unknown_action");
}
