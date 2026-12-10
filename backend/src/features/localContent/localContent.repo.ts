import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { isComplete } from "./profile.schema.js";
import type { Draft } from "./slots.js";
import type {
  AssetKind,
  AssetStatus,
  BusinessProfile,
  ContentAsset,
  ContentIdea,
  Lang,
  LocalEvent,
  Offer,
  ScanRun,
  Trend,
  WeatherCondition,
} from "./localContent.types.js";

const BUCKET = "content-assets";

let client: SupabaseClient | null = null;

/** Postgrest errors are plain objects — never `throw error` raw or routes stringify to `[object Object]`. */
function throwSb(error: { message?: string; code?: string; details?: string; hint?: string } | null): never {
  const parts = [error?.message, error?.code && `code=${error.code}`, error?.details, error?.hint].filter(
    Boolean,
  );
  throw new Error(parts.join(" | ") || "supabase_error");
}

export function db(): SupabaseClient {
  if (client) return client;
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) throw new Error("SUPABASE_SERVICE_ROLE_KEY is not configured");
  client = createClient(url, key, { auth: { persistSession: false } });
  return client;
}

function publicUrl(path: string | null | undefined): string | null {
  if (!path) return null;
  const base = (process.env.SUPABASE_URL ?? "").replace(/\/$/, "");
  return `${base}/storage/v1/object/public/${BUCKET}/${path}`;
}

function rowToProfile(row: Record<string, unknown>): BusinessProfile {
  return {
    company_id: String(row.company_id),
    business_type: String(row.business_type),
    street_address: String(row.street_address ?? ""),
    postal_code: String(row.postal_code ?? ""),
    city: String(row.city),
    country_code: String(row.country_code ?? "FI"),
    lat: Number(row.lat),
    lon: Number(row.lon),
    timezone: String(row.timezone ?? "Europe/Helsinki"),
    opening_hours: row.opening_hours as BusinessProfile["opening_hours"],
    offerings: (row.offerings as BusinessProfile["offerings"]) ?? [],
    brand_voice: row.brand_voice as BusinessProfile["brand_voice"],
    target_audience: (row.target_audience as string[]) ?? [],
    languages: (row.languages as Lang[]) ?? ["fi"],
    updated_at: row.updated_at ? String(row.updated_at) : undefined,
  };
}

export async function companyExists(companyId: string): Promise<boolean> {
  const { data, error } = await db().from("companies").select("id").eq("id", companyId).maybeSingle();
  if (error) throwSb(error);
  return Boolean(data);
}

export async function getCompanyName(companyId: string): Promise<string> {
  const { data, error } = await db().from("companies").select("company_name").eq("id", companyId).maybeSingle();
  if (error) throwSb(error);
  return String(data?.company_name ?? "");
}

export async function getProfile(companyId: string): Promise<BusinessProfile | null> {
  const { data, error } = await db()
    .from("business_profiles")
    .select("*")
    .eq("company_id", companyId)
    .maybeSingle();
  if (error) throwSb(error);
  return data ? rowToProfile(data) : null;
}

export async function upsertProfile(profile: BusinessProfile): Promise<BusinessProfile> {
  const payload = {
    company_id: profile.company_id,
    business_type: profile.business_type,
    street_address: profile.street_address,
    postal_code: profile.postal_code,
    city: profile.city,
    country_code: profile.country_code,
    lat: profile.lat,
    lon: profile.lon,
    timezone: profile.timezone,
    opening_hours: profile.opening_hours,
    offerings: profile.offerings,
    brand_voice: profile.brand_voice,
    target_audience: profile.target_audience,
    languages: profile.languages,
    updated_at: new Date().toISOString(),
  };
  const { data, error } = await db()
    .from("business_profiles")
    .upsert(payload, { onConflict: "company_id" })
    .select("*")
    .single();
  if (error) throwSb(error);
  return rowToProfile(data);
}

export async function listCompleteProfiles(): Promise<BusinessProfile[]> {
  const { data, error } = await db().from("business_profiles").select("*");
  if (error) throwSb(error);
  return (data ?? []).map(rowToProfile).filter(isComplete);
}

export async function upsertEvents(events: LocalEvent[]): Promise<LocalEvent[]> {
  if (events.length === 0) return [];
  const rows = events.map((e) => ({
    page_key: e.page_key,
    url: e.url,
    title: e.title,
    category: e.category,
    starts_at: e.starts_at,
    ends_at: e.ends_at,
    venue_name: e.venue_name,
    fetched_at: e.fetched_at,
  }));
  const { data, error } = await db()
    .from("local_events")
    .upsert(rows, { onConflict: "page_key,url" })
    .select("*");
  if (error) throwSb(error);
  return (data ?? []).map((r) => ({
    id: r.id,
    page_key: r.page_key,
    url: r.url,
    title: r.title,
    category: r.category,
    starts_at: r.starts_at,
    ends_at: r.ends_at,
    venue_name: r.venue_name,
    fetched_at: r.fetched_at,
  }));
}

export async function listUpcomingEvents(from: Date, to: Date): Promise<LocalEvent[]> {
  const { data, error } = await db()
    .from("local_events")
    .select("*")
    .gte("starts_at", from.toISOString())
    .lte("starts_at", to.toISOString())
    .order("starts_at", { ascending: true });
  if (error) throwSb(error);
  return (data ?? []).map((r) => ({
    id: r.id,
    page_key: r.page_key,
    url: r.url,
    title: r.title,
    category: r.category,
    starts_at: r.starts_at,
    ends_at: r.ends_at,
    venue_name: r.venue_name,
    fetched_at: r.fetched_at,
  }));
}

export async function existingIdeaKeys(
  companyId: string,
  sinceDays: number,
): Promise<{ format: ContentIdea["format"]; dedupe_key: string; created_at: string }[]> {
  const since = new Date(Date.now() - sinceDays * 864e5).toISOString();
  const { data, error } = await db()
    .from("content_ideas")
    .select("format, dedupe_key, created_at")
    .eq("company_id", companyId)
    .gte("created_at", since)
    .not("dedupe_key", "is", null);
  if (error) throwSb(error);
  return (data ?? [])
    .filter((r) => r.dedupe_key)
    .map((r) => ({
      format: r.format,
      dedupe_key: r.dedupe_key as string,
      created_at: r.created_at,
    }));
}

export type IdeaInsert = Draft & {
  company_id: string;
  offer: Offer;
  cta: Record<Lang, string>;
  description?: string | null;
};

export async function insertIdeas(drafts: IdeaInsert[]): Promise<ContentIdea[]> {
  if (drafts.length === 0) return [];
  const rows = drafts.map((d) => ({
    company_id: d.company_id,
    format: d.format,
    origin: d.origin,
    trigger_type: d.trigger_type,
    event_id: d.event_id,
    weather: d.weather,
    offer: d.offer,
    cta: d.cta,
    description: d.description ?? null,
    publish_at: d.publish_at,
    expires_at: d.expires_at,
    dedupe_key: d.dedupe_key,
    status: "proposed",
  }));
  const { data, error } = await db()
    .from("content_ideas")
    .upsert(rows, { onConflict: "company_id,dedupe_key", ignoreDuplicates: true })
    .select("*");
  if (error) throwSb(error);
  // upsert ignoreDuplicates may return empty for conflicts — re-fetch by dedupe keys
  if (!data?.length) {
    const keys = drafts.map((d) => d.dedupe_key).filter(Boolean);
    if (keys.length === 0) return [];
    const { data: existing, error: e2 } = await db()
      .from("content_ideas")
      .select("*")
      .eq("company_id", drafts[0].company_id)
      .in("dedupe_key", keys);
    if (e2) throwSb(e2);
    return (existing ?? []).map((r) => ideaFromRow(r, [], null));
  }
  return data.map((r) => ideaFromRow(r, [], null));
}

export async function insertRequestedIdea(row: {
  company_id: string;
  format: ContentIdea["format"];
  description: string;
  offer: Offer;
  cta: Record<Lang, string>;
  event_id: string | null;
  publish_at: string;
}): Promise<ContentIdea> {
  const { data, error } = await db()
    .from("content_ideas")
    .insert({
      company_id: row.company_id,
      format: row.format,
      origin: "requested",
      trigger_type: null,
      event_id: row.event_id,
      weather: null,
      offer: row.offer,
      cta: row.cta,
      description: row.description,
      publish_at: row.publish_at,
      expires_at: null,
      dedupe_key: null,
      status: "proposed",
    })
    .select("*")
    .single();
  if (error) throwSb(error);
  return ideaFromRow(data, [], null);
}

export type AssetInsert = {
  idea_id: string;
  kind: AssetKind;
  language: Lang | null;
  seq: number;
  provider: string;
  model: string;
  est_cost_usd?: number;
  status?: AssetStatus;
};

export async function insertAssets(rows: AssetInsert[]): Promise<ContentAsset[]> {
  if (rows.length === 0) return [];
  const { data, error } = await db()
    .from("content_assets")
    .insert(
      rows.map((r) => ({
        idea_id: r.idea_id,
        kind: r.kind,
        language: r.language,
        seq: r.seq,
        provider: r.provider,
        model: r.model,
        est_cost_usd: r.est_cost_usd ?? 0,
        status: r.status ?? "pending",
      })),
    )
    .select("*");
  if (error) throwSb(error);
  return (data ?? []).map(assetFromRow);
}

export async function updateAsset(
  id: string,
  patch: Partial<{
    status: AssetStatus;
    text_content: string | null;
    storage_path: string | null;
    provider_job_id: string | null;
    error: string | null;
    est_cost_usd: number;
  }>,
): Promise<ContentAsset> {
  const { data, error } = await db()
    .from("content_assets")
    .update({ ...patch, updated_at: new Date().toISOString() })
    .eq("id", id)
    .select("*")
    .single();
  if (error) throwSb(error);
  return assetFromRow(data);
}

export async function listAssets(filter: {
  idea_id?: string;
  status?: AssetStatus;
  kind?: AssetKind;
}): Promise<ContentAsset[]> {
  let q = db().from("content_assets").select("*");
  if (filter.idea_id) q = q.eq("idea_id", filter.idea_id);
  if (filter.status) q = q.eq("status", filter.status);
  if (filter.kind) q = q.eq("kind", filter.kind);
  const { data, error } = await q.order("created_at", { ascending: true });
  if (error) throwSb(error);
  return (data ?? []).map(assetFromRow);
}

function assetFromRow(r: Record<string, unknown>): ContentAsset {
  const storage_path = (r.storage_path as string | null) ?? null;
  return {
    id: String(r.id),
    idea_id: String(r.idea_id),
    kind: r.kind as AssetKind,
    language: (r.language as Lang | null) ?? null,
    seq: Number(r.seq ?? 0),
    status: r.status as AssetStatus,
    text_content: (r.text_content as string | null) ?? null,
    storage_path,
    url: publicUrl(storage_path),
    provider: String(r.provider),
    model: String(r.model),
    est_cost_usd: Number(r.est_cost_usd ?? 0),
    provider_job_id: (r.provider_job_id as string | null) ?? null,
    error: (r.error as string | null) ?? null,
    updated_at: String(r.updated_at),
  };
}

function ideaFromRow(
  r: Record<string, unknown>,
  assets: ContentAsset[],
  event: LocalEvent | null,
): ContentIdea {
  return {
    id: String(r.id),
    company_id: String(r.company_id),
    format: r.format as ContentIdea["format"],
    origin: r.origin as ContentIdea["origin"],
    trigger_type: (r.trigger_type as ContentIdea["trigger_type"]) ?? null,
    event_id: (r.event_id as string | null) ?? null,
    weather: (r.weather as WeatherCondition | null) ?? null,
    offer: r.offer as Offer,
    cta: r.cta as Record<Lang, string>,
    description: (r.description as string | null) ?? null,
    trend: (r.trend as ContentIdea["trend"]) ?? null,
    publish_at: String(r.publish_at),
    expires_at: (r.expires_at as string | null) ?? null,
    dedupe_key: (r.dedupe_key as string | null) ?? null,
    status: r.status as ContentIdea["status"],
    published_url: (r.published_url as string | null) ?? null,
    published_at: (r.published_at as string | null) ?? null,
    created_at: String(r.created_at),
    assets,
    event,
  };
}

export async function getIdea(ideaId: string): Promise<ContentIdea | null> {
  const { data, error } = await db().from("content_ideas").select("*").eq("id", ideaId).maybeSingle();
  if (error) throwSb(error);
  if (!data) return null;
  const assets = await listAssets({ idea_id: ideaId });
  let event: LocalEvent | null = null;
  if (data.event_id) {
    const { data: ev } = await db().from("local_events").select("*").eq("id", data.event_id).maybeSingle();
    if (ev) {
      event = {
        id: ev.id,
        page_key: ev.page_key,
        url: ev.url,
        title: ev.title,
        category: ev.category,
        starts_at: ev.starts_at,
        ends_at: ev.ends_at,
        venue_name: ev.venue_name,
        fetched_at: ev.fetched_at,
      };
    }
  }
  return ideaFromRow(data, assets, event);
}

export async function listIdeas(
  companyId: string,
  includeExpired: boolean,
): Promise<ContentIdea[]> {
  let q = db().from("content_ideas").select("*").eq("company_id", companyId).or("format.eq.post,and(format.eq.video,video_seconds.is.null)"); // hide legacy Briefs and rendered videos (R8.4)
  if (!includeExpired) q = q.neq("status", "expired");
  const { data, error } = await q.order("publish_at", { ascending: true });
  if (error) throwSb(error);
  const ideas: ContentIdea[] = [];
  for (const row of data ?? []) {
    const full = await getIdea(String(row.id));
    if (full) ideas.push(full);
  }
  return ideas;
}

export async function updateIdea(
  id: string,
  patch: Partial<{
    status: ContentIdea["status"];
    published_url: string | null;
    published_at: string | null;
    format: ContentIdea["format"];
  }>,
): Promise<ContentIdea> {
  const { error } = await db().from("content_ideas").update(patch).eq("id", id);
  if (error) throwSb(error);
  const idea = await getIdea(id);
  if (!idea) throw new Error("idea missing after update");
  return idea;
}

export async function expireIdeas(now: Date): Promise<number> {
  const { data, error } = await db()
    .from("content_ideas")
    .update({ status: "expired" })
    .eq("status", "proposed")
    .in("origin", ["ready_made", "evergreen"])
    .lte("expires_at", now.toISOString())
    .select("id");
  if (error) throwSb(error);
  return data?.length ?? 0;
}

export async function insertScanRun(run: {
  company_id: string;
  events_per_page: Record<string, number>;
  warnings: string[];
  ideas_created: number;
}): Promise<ScanRun> {
  const { data, error } = await db()
    .from("scan_runs")
    .insert({
      company_id: run.company_id,
      events_per_page: run.events_per_page,
      warnings: run.warnings,
      ideas_created: run.ideas_created,
    })
    .select("*")
    .single();
  if (error) throwSb(error);
  return {
    id: data.id,
    company_id: data.company_id,
    started_at: data.started_at,
    events_per_page: data.events_per_page,
    warnings: data.warnings,
    ideas_created: data.ideas_created,
  };
}

export async function latestScan(companyId: string): Promise<ScanRun | null> {
  const { data, error } = await db()
    .from("scan_runs")
    .select("*")
    .eq("company_id", companyId)
    .order("started_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error) throwSb(error);
  if (!data) return null;
  return {
    id: data.id,
    company_id: data.company_id,
    started_at: data.started_at,
    events_per_page: data.events_per_page,
    warnings: data.warnings,
    ideas_created: data.ideas_created,
  };
}

export async function getAsset(id: string): Promise<ContentAsset | null> {
  const { data, error } = await db().from("content_assets").select("*").eq("id", id).maybeSingle();
  if (error) throwSb(error);
  return data ? assetFromRow(data) : null;
}

/** Atomically count one generation for (ipHash, day); false when the limit is already reached. */
export async function consumeGenerationQuota(ipHash: string, day: string, limit: number): Promise<boolean> {
  const { data, error } = await db().rpc("consume_generation_quota", { p_ip_hash: ipHash, p_day: day, p_limit: limit });
  if (error) throwSb(error);
  return data === true;
}

export async function setIdeaTrend(id: string, trend: Omit<Trend, "note">): Promise<void> {
  const { error } = await db().from("content_ideas").update({ trend }).eq("id", id);
  if (error) throwSb(error);
}

export async function getTrendSnapshot(day: string): Promise<Trend[] | null> {
  const { data, error } = await db().from("trend_snapshots").select("trends").eq("day", day).maybeSingle();
  if (error) throwSb(error);
  return (data?.trends as Trend[] | undefined) ?? null;
}

/** Upsert today's Trends; drop snapshots older than 30 days (YouTube API data retention). */
export async function saveTrendSnapshot(day: string, trends: Trend[]): Promise<void> {
  const { error } = await db().from("trend_snapshots").upsert({ day, trends }, { onConflict: "day" });
  if (error) throwSb(error);
  const cutoff = new Date(Date.parse(`${day}T00:00:00Z`) - 30 * 864e5).toISOString().slice(0, 10);
  const { error: e2 } = await db().from("trend_snapshots").delete().lt("day", cutoff);
  if (e2) throwSb(e2);
}
