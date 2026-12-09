import { readVendorError } from "./httpError.js";

/**
 * Scrape a page to markdown via context.dev.
 * `Authorization: Bearer` is sent only when `apiKey` is non-null/non-empty.
 */
export async function scrapeMarkdown(url: string, apiKey: string | null): Promise<string> {
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  if (apiKey) headers.Authorization = `Bearer ${apiKey}`;

  const res = await fetch("https://api.context.dev/v1/web/scrape", {
    method: "POST",
    headers,
    body: JSON.stringify({
      url,
      formats: { markdown: true },
      sharedParams: { mainContentOnly: true },
    }),
  });

  if (!res.ok) throw await readVendorError("context.dev", res);

  const json = (await res.json()) as { markdown?: { data?: string } };
  return json.markdown?.data ?? "";
}
