import { PREFERRED_TAGS } from "./localContent.config.js";
import { todayHoursText } from "./hours.js";
import type { BusinessProfile, Lang, LocalEvent, Offer, TriggerType } from "./localContent.types.js";

export function formatPrice(eur: number): string {
  return `${eur.toFixed(2).replace(".", ",")} €`;
}

function pickOfferings(
  p: BusinessProfile,
  trigger: TriggerType | null,
  seedOffering?: string,
): string[] {
  if (seedOffering && p.offerings.some((o) => o.id === seedOffering)) {
    return [seedOffering];
  }
  const preferred = trigger ? PREFERRED_TAGS[trigger] : [];
  const scored = p.offerings.map((o) => {
    const tagHits = o.tags.filter((t) => preferred.includes(t)).length;
    const photo = o.photo_path !== null;
    return { id: o.id, tagHits, photo };
  });
  scored.sort((a, b) => {
    if (a.photo !== b.photo) return a.photo ? -1 : 1;
    if (a.tagHits !== b.tagHits) return b.tagHits - a.tagHits;
    return 0;
  });
  const pick = scored.find((s) => s.tagHits > 0 || s.photo) ?? scored[0];
  return pick ? [pick.id] : [];
}

function offerText(p: BusinessProfile, ids: string[]): Record<Lang, string> {
  const names = ids
    .map((id) => p.offerings.find((o) => o.id === id))
    .filter(Boolean)
    .map((o) => `${o!.name} ${formatPrice(o!.price_eur)}`);
  const en = names.join(" + ");
  return { fi: en, en };
}

export function buildOffer(
  p: BusinessProfile,
  trigger: TriggerType | null,
  seedOffering?: string,
): Offer {
  const offering_ids = pickOfferings(p, trigger, seedOffering);
  const text = offerText(p, offering_ids);
  return { offering_ids, text };
}

export function buildCta(
  p: BusinessProfile,
  trigger: TriggerType | null,
  event: LocalEvent | null,
  now: Date,
  lang: Lang,
): string {
  const address = p.street_address;
  const hours = todayHoursText(p.opening_hours, p.timezone, now, lang);
  const tpl =
    trigger === "pre_game"
      ? lang === "fi"
        ? "Hae ennen ottelua"
        : "Grab it before the game"
      : trigger === "late_night"
        ? lang === "fi"
          ? "Iltapalalle keikan jälkeen"
          : "After the show, come by"
        : trigger === "cozy_weather"
          ? lang === "fi"
            ? "Lämmittele luonamme"
            : "Warm up with us"
          : lang === "fi"
            ? "Tervetuloa"
            : "Come by";
  void event;
  return `${tpl}: ${address} · ${hours}`;
}