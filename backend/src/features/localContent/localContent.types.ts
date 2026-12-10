export type Lang = "fi" | "en";
export type Weekday = "mon" | "tue" | "wed" | "thu" | "fri" | "sat" | "sun";
export type OpeningSlot = { opens: string; closes: string }; // "HH:MM"; closes <= opens = after midnight
export type OpeningHours = Record<Weekday, OpeningSlot[]>; // [] = closed
export type Offering = {
  id: string; // ^[a-z0-9-]{1,60}$
  name: string;
  category: string;
  price_eur: number;
  tags: string[]; // "combo","game-day","late-night","comfort","hot","lunch"
  photo_path: string | null; // Storage path in bucket content-assets
  photo_source_url: string | null; // stock page URL (R1.5) or null for own photos
};
export type BrandVoice = { tone: string[]; do: string[]; dont: string[]; emoji: boolean };
export type BusinessProfile = {
  company_id: string;
  business_type: string;
  street_address: string;
  postal_code: string;
  city: string;
  country_code: string;
  lat: number;
  lon: number;
  timezone: string;
  opening_hours: OpeningHours;
  offerings: Offering[];
  brand_voice: BrandVoice;
  target_audience: string[];
  languages: Lang[];
  updated_at?: string;
};
export type EventCategory = "sports" | "concerts" | "festivals" | "other";
export type LocalEvent = {
  id?: string;
  page_key: string;
  url: string;
  title: string;
  category: EventCategory;
  starts_at: string;
  ends_at: string | null;
  venue_name: string | null;
  fetched_at: string;
};
export type WeatherCondition = { date: string; min_temp_c: number; precip_mm: number }; // date = YYYY-MM-DD local
export type TriggerType = "pre_game" | "late_night" | "cozy_weather";
/** A short-video format/hook offered to Video Ideas (D19); note = extra prompt-only context (views, tags). */
export type Trend = { label: string; source: "evergreen" | "youtube_fi"; ref?: string; note?: string };
export type Format = "post" | "video"; // "video" = Video Idea, text only (D17)
export type Origin = "ready_made" | "evergreen" | "requested";
export type Offer = { offering_ids: string[]; text: Record<Lang, string> }; // e.g. "Bánh mì + cà phê sữa đá 13,90 €"
export type IdeaStatus = "proposed" | "approved" | "rejected" | "published" | "expired";
export type AssetKind = "brief" | "caption"; // "brief" = Video Idea text (D17)
export type AssetStatus = "pending" | "waiting_generator" | "ready" | "failed";
export type ContentAsset = {
  id: string;
  idea_id: string;
  kind: AssetKind;
  language: Lang | null;
  seq: number; // seq = clip index, else 0
  status: AssetStatus;
  text_content: string | null;
  storage_path: string | null;
  url?: string | null;
  provider: string;
  model: string;
  est_cost_usd: number;
  provider_job_id: string | null;
  error: string | null;
  updated_at: string;
};
export type ContentIdea = {
  id: string;
  company_id: string;
  format: Format;
  origin: Origin;
  trigger_type: TriggerType | null;
  event_id: string | null;
  weather: WeatherCondition | null;
  offer: Offer;
  cta: Record<Lang, string>;
  description: string | null;
  trend: Omit<Trend, "note"> | null; // Trend a Video Idea used (R7.6)
  publish_at: string;
  expires_at: string | null;
  dedupe_key: string | null;
  status: IdeaStatus;
  published_url: string | null;
  published_at: string | null;
  created_at: string;
  assets: ContentAsset[];
  event: LocalEvent | null;
};
export type ScanRun = {
  id: string;
  company_id: string;
  started_at: string;
  events_per_page: Record<string, number>;
  warnings: string[];
  ideas_created: number;
};