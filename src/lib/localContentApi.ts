import type {
  BusinessProfile,
  ContentIdea,
  LocalEvent,
  RequestIdeaBody,
  ReviewAction,
  ScanRun,
  WeatherCondition,
} from "../types/localContent";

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
type OkScan = { success: true; scan_run: ScanRun };
type OkLatestScan = { success: true; scan_run: ScanRun | null };
type OkSignals = {
  success: true;
  events: LocalEvent[];
  weather: WeatherCondition[];
};
type OkIdeas = { success: true; ideas: ContentIdea[] };
type OkIdea = { success: true; idea: ContentIdea };
type OkHealth = { success: true; generator: string; reachable: boolean };
type OkPhoto = { success: true; photo_path: string; url: string };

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

function fileToBase64(file: File): Promise<{ mime: string; data_base64: string }> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("Could not read photo file"));
    reader.onload = () => {
      const result = String(reader.result ?? "");
      const comma = result.indexOf(",");
      const data_base64 = comma >= 0 ? result.slice(comma + 1) : result;
      const mime = file.type || "image/jpeg";
      if (!["image/jpeg", "image/png", "image/webp"].includes(mime)) {
        reject(new Error("Photo must be JPEG, PNG, or WebP"));
        return;
      }
      resolve({ mime, data_base64 });
    };
    reader.readAsDataURL(file);
  });
}

export async function uploadOfferingPhoto(
  companyId: string,
  offeringId: string,
  file: File,
  sourceUrl?: string | null,
): Promise<{ photo_path: string; url: string }> {
  const { mime, data_base64 } = await fileToBase64(file);
  const mimeToken =
    mime === "image/png" ? "png" : mime === "image/webp" ? "webp" : "jpeg";
  const body: Record<string, unknown> = {
    offering_id: offeringId,
    mime: mimeToken,
    data_base64,
  };

  if (sourceUrl && sourceUrl.trim()) {
    body.source_url = sourceUrl.trim();
  }

  const data = await request<OkPhoto>(
    `/api/local/profile/${encodeURIComponent(companyId)}/photos`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    },
    "Failed to upload offering photo",
  );
  return { photo_path: data.photo_path, url: data.url };
}

export async function runScan(companyId: string): Promise<ScanRun> {
  const data = await request<OkScan>(
    "/api/local/scan",
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ company_id: companyId }),
    },
    "Scan failed",
  );
  return data.scan_run;
}

export async function fetchLatestScan(companyId: string): Promise<ScanRun | null> {
  const q = new URLSearchParams({ company_id: companyId });
  const data = await request<OkLatestScan>(
    `/api/local/scans/latest?${q}`,
    { method: "GET" },
    "Failed to load latest scan",
  );
  return data.scan_run;
}

export async function fetchSignals(companyId: string): Promise<{
  events: LocalEvent[];
  weather: WeatherCondition[];
}> {
  const q = new URLSearchParams({ company_id: companyId });
  const data = await request<OkSignals>(
    `/api/local/signals?${q}`,
    { method: "GET" },
    "Failed to load signals",
  );
  return { events: data.events, weather: data.weather };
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

export async function fetchGeneratorHealth(): Promise<{
  generator: string;
  reachable: boolean;
}> {
  const data = await request<OkHealth>(
    "/api/local/generator/health",
    { method: "GET" },
    "Failed to check generator health",
  );
  return { generator: data.generator, reachable: data.reachable };
}
