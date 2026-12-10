import type { BusinessProfile, ContentIdea, LocalEvent, RequestIdeaBody, ReviewAction } from "../types/localContent";

function getApiBase(): string {
  return (import.meta.env.VITE_API_BASE_URL ?? "").trim().replace(/\/$/, "");
}

function apiUrl(path: string): string {
  const base = getApiBase();
  const p = path.startsWith("/") ? path : `/${path}`;
  return base ? `${base}${p}` : p;
}

async function parseJson(res: Response): Promise<Record<string, unknown>> {
  const rawText = await res.text();
  if (!rawText) return {};
  try {
    return JSON.parse(rawText) as Record<string, unknown>;
  } catch {
    if (!res.ok) {
      throw new Error(rawText || res.statusText || "Request failed");
    }
    throw new Error("Response was not valid JSON");
  }
}

function errorMessage(parsed: Record<string, unknown>, res: Response, fallback: string): string {
  if (typeof parsed.error === "string" && parsed.error) return parsed.error;
  if (typeof parsed.message === "string" && parsed.message) return parsed.message;
  if (parsed.errors && typeof parsed.errors === "object") {
    const entries = Object.entries(parsed.errors as Record<string, string>);
    if (entries.length) return entries.map(([k, v]) => `${k}: ${v}`).join("; ");
  }
  return res.statusText || fallback;
}

async function request<T>(
  path: string,
  init: RequestInit | undefined,
  fallback: string,
): Promise<T> {
  const res = await fetch(apiUrl(path), {
    ...init,
    headers: {
      Accept: "application/json",
      ...(init?.headers ?? {}),
    },
  });
  const parsed = await parseJson(res);
  if (!res.ok) {
    throw new Error(errorMessage(parsed, res, fallback));
  }
  if (parsed.success === false) {
    throw new Error(errorMessage(parsed, res, fallback));
  }
  return parsed as T;
}

type OkProfile = { success: true; profile: BusinessProfile | null };
type OkEvents = { success: true; events: LocalEvent[] };
type OkIdeas = { success: true; ideas: ContentIdea[] };
type OkIdea = { success: true; idea: ContentIdea };

export async function fetchProfile(companyId: string): Promise<BusinessProfile | null> {
  const data = await request<OkProfile>(
    `/api/local/profile/${encodeURIComponent(companyId)}`,
    { method: "GET" },
    "Failed to load business profile",
  );
  return data.profile;
}

export async function saveProfile(
  companyId: string,
  profile: BusinessProfile,
): Promise<BusinessProfile> {
  const data = await request<OkProfile & { profile: BusinessProfile }>(
    `/api/local/profile/${encodeURIComponent(companyId)}`,
    {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ profile }),
    },
    "Failed to save business profile",
  );
  return data.profile;
}

export async function fetchTopEvents(): Promise<LocalEvent[]> {
  const data = await request<OkEvents>("/api/local/events/top", { method: "GET" }, "Failed to load top events");
  return data.events;
}

export async function fetchIdeas(
  companyId: string,
  includeExpired = false,
): Promise<ContentIdea[]> {
  const q = new URLSearchParams({
    company_id: companyId,
    include_expired: includeExpired ? "true" : "false",
  });
  const data = await request<OkIdeas>(
    `/api/local/ideas?${q}`,
    { method: "GET" },
    "Failed to load ideas",
  );
  return data.ideas;
}

export async function requestIdea(body: RequestIdeaBody): Promise<ContentIdea> {
  const data = await request<OkIdea>(
    "/api/local/ideas/request",
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    },
    "Failed to request idea",
  );
  return data.idea;
}

export async function reviewIdea(
  ideaId: string,
  payload: {
    action: ReviewAction;
    asset_id?: string;
    text?: string;
    published_url?: string;
  },
): Promise<ContentIdea> {
  const data = await request<OkIdea>(
    `/api/local/ideas/${encodeURIComponent(ideaId)}/review`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    },
    "Review action failed",
  );
  return data.idea;
}

export async function retryAsset(assetId: string): Promise<void> {
  await request<{ success: true }>(
    `/api/local/assets/${encodeURIComponent(assetId)}/retry`,
    { method: "POST" },
    "Retry failed",
  );
}
