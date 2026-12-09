import { timingSafeEqual } from "node:crypto";
import { Router, type Request, type Response, type NextFunction } from "express";
import { z } from "zod";
import { PHOTO_MAX_BYTES } from "./localContent.config.js";
import { getClipGenerator } from "./clips/clipGenerator.js";
import { processIdea, runPendingClips } from "./generate.service.js";
import { HttpError } from "./httpError.js";
import * as repo from "./localContent.repo.js";
import { LOOKAHEAD_DAYS } from "./localContent.config.js";
import { buildCta, buildOffer } from "./offer.js";
import { parseProfile } from "./profile.schema.js";
import { reviewIdea } from "./review.service.js";
import { createAssetsForIdea, fillToday, runDaily } from "./scan.service.js";
import type { Format } from "./localContent.types.js";

export const localContentRouter = Router();

function param(v: string | string[]): string {
  return Array.isArray(v) ? v[0] : v;
}

function cronOk(header: string | undefined): boolean {
  const expected = process.env.CRON_SECRET;
  if (!expected || !header) return false;
  const a = Buffer.from(header);
  const b = Buffer.from(expected);
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}

function asyncHandler(
  fn: (req: Request, res: Response) => Promise<void>,
): (req: Request, res: Response, next: NextFunction) => void {
  return (req, res, next) => {
    fn(req, res).catch(next);
  };
}

function sniffMime(buf: Buffer): "image/jpeg" | "image/png" | "image/webp" | null {
  if (buf.length >= 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) {
    return "image/jpeg";
  }
  if (
    buf.length >= 8 &&
    buf[0] === 0x89 &&
    buf[1] === 0x50 &&
    buf[2] === 0x4e &&
    buf[3] === 0x47
  ) {
    return "image/png";
  }
  if (
    buf.length >= 12 &&
    buf.toString("ascii", 0, 4) === "RIFF" &&
    buf.toString("ascii", 8, 12) === "WEBP"
  ) {
    return "image/webp";
  }
  return null;
}

localContentRouter.get(
  "/local/profile/:companyId",
  asyncHandler(async (req, res) => {
    const profile = await repo.getProfile(param(req.params.companyId));
    res.json({ success: true, profile });
  }),
);

localContentRouter.put(
  "/local/profile/:companyId",
  asyncHandler(async (req, res) => {
    const companyId = param(req.params.companyId);
    if (!(await repo.companyExists(companyId))) {
      res.status(404).json({ success: false, error: "company_not_found" });
      return;
    }
    const parsed = parseProfile({ ...(req.body?.profile ?? req.body), company_id: companyId });
    if (!parsed.ok) {
      res.status(400).json({ success: false, errors: parsed.errors });
      return;
    }
    const profile = await repo.upsertProfile(parsed.profile);
    res.json({ success: true, profile });
  }),
);

localContentRouter.post(
  "/local/profile/:companyId/photos",
  asyncHandler(async (req, res) => {
    const companyId = param(req.params.companyId);
    const schema = z.object({
      offering_id: z.string().min(1),
      mime: z.enum(["image/jpeg", "image/png", "image/webp"]),
      data_base64: z.string().min(1),
      source_url: z.string().url().optional().nullable(),
    });
    const body = schema.safeParse(req.body);
    if (!body.success) {
      res.status(400).json({ success: false, error: "invalid_body" });
      return;
    }
    const buf = Buffer.from(body.data.data_base64, "base64");
    if (buf.length > PHOTO_MAX_BYTES) {
      res.status(400).json({ success: false, error: "file_too_large" });
      return;
    }
    const sniffed = sniffMime(buf);
    if (sniffed !== body.data.mime) {
      res.status(400).json({ success: false, error: "mime_mismatch" });
      return;
    }
    if (body.data.source_url && !body.data.source_url.startsWith("https://")) {
      res.status(400).json({ success: false, error: "source_url" });
      return;
    }
    const profile = await repo.getProfile(companyId);
    if (!profile) {
      res.status(404).json({ success: false, error: "profile_not_found" });
      return;
    }
    const idx = profile.offerings.findIndex((o) => o.id === body.data.offering_id);
    if (idx < 0) {
      res.status(400).json({ success: false, error: "offering_not_found" });
      return;
    }
    const ext = body.data.mime === "image/png" ? "png" : body.data.mime === "image/webp" ? "webp" : "jpg";
    const photo_path = `${companyId}/offerings/${body.data.offering_id}.${ext}`;
    await repo.upload(photo_path, buf, body.data.mime);
    const offerings = [...profile.offerings];
    offerings[idx] = {
      ...offerings[idx],
      photo_path,
      photo_source_url: body.data.source_url ?? offerings[idx].photo_source_url,
    };
    const updated = await repo.upsertProfile({ ...profile, offerings });
    const base = (process.env.SUPABASE_URL ?? "").replace(/\/$/, "");
    res.json({
      success: true,
      photo_path,
      url: `${base}/storage/v1/object/public/content-assets/${photo_path}`,
      profile: updated,
    });
  }),
);

localContentRouter.post(
  "/local/scan",
  asyncHandler(async (req, res) => {
    const company_id = String(req.body?.company_id ?? "");
    if (!company_id) {
      res.status(400).json({ success: false, error: "company_id required" });
      return;
    }
    try {
      const scan_run = await fillToday(company_id);
      res.json({ success: true, scan_run });
    } catch (e) {
      if (e instanceof HttpError) {
        res.status(e.status).json({ success: false, error: e.message });
        return;
      }
      throw e;
    }
  }),
);

localContentRouter.post(
  "/local/daily",
  asyncHandler(async (req, res) => {
    if (!cronOk(req.header("x-cron-secret") ?? undefined)) {
      res.status(401).json({ success: false, error: "unauthorized" });
      return;
    }
    res.status(202).json({ success: true });
    void runDaily().catch((e) => console.error("runDaily", e));
  }),
);

localContentRouter.post(
  "/local/generator/run-pending",
  asyncHandler(async (req, res) => {
    if (!cronOk(req.header("x-cron-secret") ?? undefined)) {
      res.status(401).json({ success: false, error: "unauthorized" });
      return;
    }
    res.status(202).json({ success: true });
    void runPendingClips().catch((e) => console.error("runPendingClips", e));
  }),
);

localContentRouter.get(
  "/local/generator/health",
  asyncHandler(async (_req, res) => {
    const generator = getClipGenerator();
    const reachable = await generator.health();
    res.json({ success: true, generator: generator.name, reachable });
  }),
);

localContentRouter.get(
  "/local/signals",
  asyncHandler(async (req, res) => {
    const company_id = String(req.query.company_id ?? "");
    if (!company_id) {
      res.status(400).json({ success: false, error: "company_id required" });
      return;
    }
    const profile = await repo.getProfile(company_id);
    const now = new Date();
    const to = new Date(now.getTime() + LOOKAHEAD_DAYS * 864e5);
    const events = await repo.listUpcomingEvents(now, to);
    let weather: unknown[] = [];
    if (profile) {
      // lightweight: empty weather list for picker; full weather comes from last scan
      weather = [];
    }
    res.json({ success: true, events, weather });
  }),
);

localContentRouter.get(
  "/local/scans/latest",
  asyncHandler(async (req, res) => {
    const company_id = String(req.query.company_id ?? "");
    const scan_run = company_id ? await repo.latestScan(company_id) : null;
    res.json({ success: true, scan_run });
  }),
);

localContentRouter.get(
  "/local/ideas",
  asyncHandler(async (req, res) => {
    const company_id = String(req.query.company_id ?? "");
    if (!company_id) {
      res.status(400).json({ success: false, error: "company_id required" });
      return;
    }
    const include_expired = String(req.query.include_expired ?? "") === "true";
    const ideas = await repo.listIdeas(company_id, include_expired);
    res.json({ success: true, ideas });
  }),
);

localContentRouter.post(
  "/local/ideas/request",
  asyncHandler(async (req, res) => {
    const schema = z.object({
      company_id: z.string().min(1),
      format: z.enum(["brief", "post", "video"]),
      description: z.string().min(1).max(500),
      event_id: z.string().uuid().optional().nullable(),
      video_seconds: z.union([z.literal(30), z.literal(60), z.literal(90)]).optional(),
    });
    const body = schema.safeParse(req.body);
    if (!body.success) {
      res.status(400).json({ success: false, error: "invalid_body" });
      return;
    }
    const profile = await repo.getProfile(body.data.company_id);
    if (!profile) {
      res.status(404).json({ success: false, error: "profile_not_found" });
      return;
    }
    const named = profile.offerings.find((o) =>
      body.data.description.toLowerCase().includes(o.name.toLowerCase()),
    );
    const offer = buildOffer(profile, null, named?.id);
    const now = new Date();
    const cta = {
      fi: buildCta(profile, null, null, now, "fi"),
      en: buildCta(profile, null, null, now, "en"),
    };
    const format = body.data.format as Format;
    const idea = await repo.insertRequestedIdea({
      company_id: body.data.company_id,
      format,
      description: body.data.description,
      offer,
      cta,
      event_id: body.data.event_id ?? null,
      video_seconds: format === "video" ? body.data.video_seconds ?? 30 : null,
      publish_at: now.toISOString(),
    });
    let working = idea;
    if (
      (format === "post" || format === "video") &&
      !profile.offerings.some(
        (o) => idea.offer.offering_ids.includes(o.id) && o.photo_path,
      )
    ) {
      working = await repo.updateIdea(idea.id, { format: "brief" });
    }
    await createAssetsForIdea(working, profile.languages);
    void processIdea(working.id);
    const full = await repo.getIdea(working.id);
    res.json({ success: true, idea: full });
  }),
);

localContentRouter.post(
  "/local/ideas/:id/review",
  asyncHandler(async (req, res) => {
    try {
      const idea = await reviewIdea(param(req.params.id), req.body ?? {});
      res.json({ success: true, idea });
    } catch (e) {
      if (e instanceof HttpError) {
        res.status(e.status).json({ success: false, error: e.message });
        return;
      }
      throw e;
    }
  }),
);

localContentRouter.post(
  "/local/assets/:id/retry",
  asyncHandler(async (req, res) => {
    const asset = await repo.getAsset(param(req.params.id));
    if (!asset) {
      res.status(404).json({ success: false, error: "asset_not_found" });
      return;
    }
    await repo.updateAsset(asset.id, {
      status: "pending",
      error: null,
      provider_job_id: null,
    });
    void processIdea(asset.idea_id);
    res.json({ success: true });
  }),
);

function errorMessage(err: unknown): string {
  if (err instanceof Error) return err.message;
  if (err && typeof err === "object") {
    const o = err as Record<string, unknown>;
    const parts = [o.message, o.code, o.details, o.hint]
      .filter((v): v is string => typeof v === "string" && v.length > 0);
    if (parts.length) return parts.join(" | ");
    try {
      return JSON.stringify(err);
    } catch {
      return "unknown_error";
    }
  }
  return String(err);
}

localContentRouter.use(
  (err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    const msg = errorMessage(err).slice(0, 500);
    if (msg.includes("is not configured") || /missing/i.test(msg)) {
      res.status(500).json({ success: false, error: msg });
      return;
    }
    console.error(err);
    res.status(500).json({ success: false, error: msg });
  },
);
