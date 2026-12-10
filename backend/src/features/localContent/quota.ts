import { createHash } from "node:crypto";
import { DAILY_GENERATIONS } from "./localContent.config.js";
import { localParts, zonedTimeToUtc } from "./hours.js";
import * as repo from "./localContent.repo.js";

const TZ = "Europe/Helsinki";

export function quotaDay(now: Date): string {
  return localParts(now, TZ).date;
}

export function nextReset(now: Date): Date {
  const tomorrow = new Date(Date.parse(`${quotaDay(now)}T00:00:00Z`) + 864e5).toISOString().slice(0, 10);
  return zonedTimeToUtc(tomorrow, "00:00", TZ);
}

// shortcut: one quota per IP (an IPv6 /64 or a NAT counts as one), fine for the pilot; upgrade to accounts after login exists.
export async function consumeQuota(ip: string, now: Date): Promise<{ allowed: boolean; resetsAt: Date }> {
  const ipHash = createHash("sha256").update(ip).digest("hex");
  const allowed = await repo.consumeGenerationQuota(ipHash, quotaDay(now), DAILY_GENERATIONS);
  return { allowed, resetsAt: nextReset(now) };
}
