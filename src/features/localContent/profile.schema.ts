import { z } from "zod";
import type { BusinessProfile, Lang } from "./localContent.types.js";

const HHMM = /^([01]\d|2[0-3]):[0-5]\d$/;
const weekdays = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"] as const;

const openingSlotSchema = z.object({
  opens: z.string().regex(HHMM),
  closes: z.string().regex(HHMM),
});

const openingHoursSchema = z.object({
  mon: z.array(openingSlotSchema),
  tue: z.array(openingSlotSchema),
  wed: z.array(openingSlotSchema),
  thu: z.array(openingSlotSchema),
  fri: z.array(openingSlotSchema),
  sat: z.array(openingSlotSchema),
  sun: z.array(openingSlotSchema),
});

const offeringSchema = z.object({
  id: z.string().regex(/^[a-z0-9-]{1,60}$/),
  name: z.string().min(1),
  category: z.string(),
  price_eur: z.number().min(0),
  tags: z.array(z.string()),
  photo_path: z.string().nullable(),
  photo_source_url: z
    .string()
    .nullable()
    .refine((v) => v === null || v.startsWith("https://"), "Must be https URL or null"),
});

const brandVoiceSchema = z.object({
  tone: z.array(z.string()),
  do: z.array(z.string()),
  dont: z.array(z.string()),
  emoji: z.boolean(),
});

export const businessProfileSchema = z
  .object({
    company_id: z.string().min(1),
    business_type: z
      .string()
      .min(1)
      .transform((v) => v.toLowerCase()),
    street_address: z.string(),
    postal_code: z.string(),
    city: z.string().min(1),
    country_code: z.string().regex(/^[A-Z]{2}$/),
    lat: z.number().min(-90).max(90),
    lon: z.number().min(-180).max(180),
    timezone: z.string().refine((v) => {
      try {
        new Intl.DateTimeFormat("en", { timeZone: v });
        return true;
      } catch {
        return false;
      }
    }),
    opening_hours: openingHoursSchema,
    offerings: z.array(offeringSchema),
    brand_voice: brandVoiceSchema,
    target_audience: z.array(z.string()),
    languages: z.array(z.enum(["fi", "en"])).min(1),
    updated_at: z.string().optional(),
  })
  .superRefine((data, ctx) => {
    const ids = new Set<string>();
    data.offerings.forEach((o, i) => {
      if (ids.has(o.id)) {
        ctx.addIssue({
          code: "custom",
          message: "Duplicate offering id",
          path: ["offerings", i, "id"],
        });
      }
      ids.add(o.id);
    });
  });

export function parseProfile(
  input: unknown,
): { ok: true; profile: BusinessProfile } | { ok: false; errors: Record<string, string> } {
  const result = businessProfileSchema.safeParse(input);
  if (result.success) {
    return { ok: true, profile: result.data as BusinessProfile };
  }
  const errors: Record<string, string> = {};
  for (const issue of result.error.issues) {
    const key = issue.path.join(".");
    if (!key || errors[key]) continue;
    errors[key] = issue.message;
  }
  return { ok: false, errors };
}

export function isComplete(p: BusinessProfile): boolean {
  return p.offerings.length >= 1;
}

export type { Lang };