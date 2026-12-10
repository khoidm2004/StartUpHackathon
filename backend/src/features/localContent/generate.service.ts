import { CAPTION_MAX_CHARS, COST_USD, MODELS, VIDEO_IDEA_MAX_CHARS } from "./localContent.config.js";
import { chatText } from "./clients/groq.js";
import { localParts } from "./hours.js";
import * as repo from "./localContent.repo.js";
import type { ContentAsset, ContentIdea, Lang, Trend } from "./localContent.types.js";
import { findUnknownPrices } from "./priceCheck.js";
import { captionPrompt, videoIdeaPrompt } from "./prompts.js";
import { getTrends } from "./trends.js";
import { chosenTrend, stripTrendLine, videoIdeaProblems } from "./videoIdea.js";

/** Caption (Post) or Video Idea text ("brief" asset): one regeneration, then the problems go on the asset. */
async function genText(idea: ContentIdea, asset: ContentAsset): Promise<void> {
  const profile = await repo.getProfile(idea.company_id);
  if (!profile) throw new Error("profile missing");
  const lang = (asset.language ?? "en") as Lang;
  const brandName = await repo.getCompanyName(idea.company_id);
  const isVideo = asset.kind === "brief";
  const now = new Date();
  // the idea's other language reuses the Trend already chosen (R7.6)
  const trends: Trend[] = !isVideo ? [] : idea.trend ? [idea.trend] : await getTrends(now);
  const prompt = isVideo
    ? videoIdeaPrompt(profile, brandName, idea, idea.event, lang, trends, localParts(now, "Europe/Helsinki").date)
    : captionPrompt(profile, brandName, idea, idea.event, lang);
  const max = isVideo ? VIDEO_IDEA_MAX_CHARS : CAPTION_MAX_CHARS;
  const problems = (t: string): string[] => [
    ...(findUnknownPrices(t, profile.offerings).length ? ["price_mismatch"] : []),
    ...(isVideo ? videoIdeaProblems(t, trends) : []),
  ];

  let text = (await chatText(MODELS.text, prompt)).trim().slice(0, max);
  let bad = problems(text);
  if (bad.length) {
    const retry = `${prompt}\nYour last answer had these problems: ${bad.join("; ")}. Fix them: prices must match the menu exactly and every section, including Trend, must be present.`;
    text = (await chatText(MODELS.text, retry)).trim().slice(0, max);
    bad = problems(text);
    if (bad.length) {
      await repo.updateAsset(asset.id, { status: "failed", error: bad.join("; ").slice(0, 500), text_content: text });
      return;
    }
  }
  if (isVideo) {
    const chosen = chosenTrend(text, trends)!; // validated by videoIdeaProblems
    text = stripTrendLine(text);
    if (!idea.trend) {
      const trend = { label: chosen.label, source: chosen.source, ...(chosen.ref ? { ref: chosen.ref } : {}) };
      await repo.setIdeaTrend(idea.id, trend);
      idea.trend = trend;
    }
  }
  await repo.updateAsset(asset.id, { status: "ready", text_content: text, error: null, est_cost_usd: COST_USD.text });
}

/** Process one Idea's text assets in order; never throws, failures go on the asset row. */
export async function processIdea(ideaId: string): Promise<void> {
  try {
    const idea = await repo.getIdea(ideaId);
    if (!idea) return;
    for (const asset of idea.assets) {
      if (asset.status === "ready" || (asset.kind !== "caption" && asset.kind !== "brief")) continue; // legacy kinds never regenerate
      try {
        await genText(idea, asset);
      } catch (e) {
        await repo.updateAsset(asset.id, { status: "failed", error: (e as Error).message.slice(0, 500) });
      }
    }
  } catch (e) {
    console.error("processIdea", ideaId, e);
  }
}
