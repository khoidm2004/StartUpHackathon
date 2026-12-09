import type { Offering } from "./localContent.types.js";

const PRICE_RE = /€\s?(\d{1,4}(?:[.,]\d{1,2})?)|(\d{1,4}(?:[.,]\d{1,2})?)\s?€/g;

export function findUnknownPrices(text: string, offerings: Offering[]): string[] {
  const unknown: string[] = [];
  const prices = offerings.map((o) => o.price_eur);
  for (const match of text.matchAll(PRICE_RE)) {
    const raw = match[0];
    const numStr = (match[1] ?? match[2] ?? "").replace(",", ".");
    const value = Number(numStr);
    if (!Number.isFinite(value)) continue;
    const known = prices.some((p) => Math.abs(value - p) < 0.001);
    if (!known) unknown.push(raw);
  }
  return unknown;
}