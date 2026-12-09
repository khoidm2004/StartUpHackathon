import type {
  BusinessProfile,
  ContentIdea,
  Lang,
  LocalEvent,
  Offering,
  TriggerType,
} from "./localContent.types.js";

const FACTS = [
  "Use only the facts given (Signal title, local date/time, venue, Offer text with exact prices, Call to Action text).",
  "Never invent prices, discounts, distances or rankings. No team logos.",
  "Write in the target language. Output only the requested text.",
].join(" ");

function voice(p: BusinessProfile): string {
  const v = p.brand_voice;
  return `Brand voice tone: ${v.tone.join(", ")}; do: ${v.do.join("; ")}; don't: ${v.dont.join("; ")}; emoji: ${v.emoji ? "allowed" : "none"}.`;
}

function signalBits(event: LocalEvent | null | undefined): string {
  if (!event) return "No Signal (evergreen/requested).";
  return `Signal: ${event.title}; venue: ${event.venue_name ?? "unknown"}; starts_at: ${event.starts_at}; url: ${event.url}.`;
}

export function captionPrompt(
  p: BusinessProfile,
  idea: Pick<ContentIdea, "offer" | "cta" | "trigger_type" | "publish_at">,
  event: LocalEvent | null,
  lang: Lang,
): string {
  return [
    FACTS,
    voice(p),
    `Language: ${lang}. Write a social caption ≤ 600 characters.`,
    "First line is the hook. Must contain the Offer text and the Call to Action text verbatim.",
    signalBits(event),
    `Offer (${lang}): ${idea.offer.text[lang]}`,
    `CTA (${lang}): ${idea.cta[lang]}`,
    `Suggested publish_at: ${idea.publish_at}`,
    `Trigger: ${idea.trigger_type ?? "none"}`,
  ].join("\n");
}

export function briefPrompt(
  p: BusinessProfile,
  idea: Pick<ContentIdea, "offer" | "cta" | "trigger_type" | "publish_at">,
  event: LocalEvent | null,
  lang: Lang,
): string {
  return [
    FACTS,
    voice(p),
    `Language: ${lang}. Write a Brief with sections exactly: Angle, Offer, Call to Action, When to post, Hashtags (3–6).`,
    signalBits(event),
    `Offer (${lang}): ${idea.offer.text[lang]}`,
    `CTA (${lang}): ${idea.cta[lang]}`,
    `When to post = ${idea.publish_at}`,
    `Trigger: ${idea.trigger_type ?? "none"}`,
  ].join("\n");
}

export function clipPrompt(
  p: BusinessProfile,
  offering: Offering,
  trigger: TriggerType | null,
): string {
  const flavour =
    trigger === "pre_game"
      ? "a blurred hockey game on a TV far in the background"
      : trigger === "cozy_weather"
        ? "snow falling outside a window in the background"
        : "warm restaurant atmosphere";
  return [
    `Animate this exact photo of ${offering.name}. Keep the food exactly as photographed.`,
    "Slow cinematic push-in, gentle steam, warm restaurant light, shallow depth of field.",
    "No text, no logos, no people, no new objects.",
    flavour,
    `Business type: ${p.business_type}.`,
  ].join(" ");
}

export function musicPrompt(p: BusinessProfile, seconds: number): string {
  const tone = p.brand_voice.tone.join(", ") || "warm";
  return `${seconds}-second instrumental background track for a ${p.business_type} with a ${tone} brand; modern lo-fi with subtle Vietnamese instrument colour; no vocals; clean ending.`;
}

export function requestedAnglePrompt(description: string): string {
  return [
    FACTS,
    "The Owner requested this marketing angle. Do not invent facts beyond the description and the profile Offer/CTA you are given separately.",
    `Description: ${description}`,
  ].join("\n");
}
