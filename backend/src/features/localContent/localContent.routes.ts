import { timingSafeEqual } from "node:crypto";
import { Router, type Request, type Response, type NextFunction } from "express";
import { z } from "zod";
import { DAILY_GENERATIONS, DESCRIPTION_MAX_CHARS, LOOKAHEAD_DAYS, TOP_EVENTS } from "./localContent.config.js";
import { topEvents } from "./events.js";
import { processIdea } from "./generate.service.js";
import { HttpError } from "./httpError.js";
import * as repo from "./localContent.repo.js";
import { buildCta, buildOffer } from "./offer.js";
import { parseProfile } from "./profile.schema.js";
import { consumeQuota } from "./quota.js";
import { reviewIdea } from "./review.service.js";
import { createAssetsForIdea, runDaily } from "./scan.service.js";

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

localContentRouter.get(
  "/local/events/top",
  asyncHandler(async (_req, res) => {
    const now = new Date();
    const to = new Date(now.getTime() + LOOKAHEAD_DAYS * 864e5);
    res.json({ success: true, events: topEvents(await repo.listUpcomingEvents(now, to), TOP_EVENTS) });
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
      format: z.enum(["post", "video"]),
      language: z.enum(["fi", "en"]),
      description: z.string().trim().min(1).max(DESCRIPTION_MAX_CHARS),
      event_id: z.string().uuid().optional().nullable(),
    });
    const body = schema.safeParse(req.body);
    if (!body.success) {
      res.status(400).json({ success: false, error: "invalid_body" });
      return;
    }
    const { company_id, format, language, description } = body.data;
    const profile = await repo.getProfile(company_id);
    if (!profile) {
      res.status(404).json({ success: false, error: "profile_not_found" });
      return;
    }
    const now = new Date();
    const quota = await consumeQuota(req.ip ?? "unknown", now);
    if (!quota.allowed) {
      const mins = Math.max(1, Math.ceil((quota.resetsAt.getTime() - now.getTime()) / 60_000));
      res.set("Retry-After", String(mins * 60));
      res.status(429).json({
        success: false,
        error: `Daily limit reached: ${DAILY_GENERATIONS} generations per day. It resets at midnight Helsinki time (in ${Math.floor(mins / 60)} h ${mins % 60} min).`,
        resets_at: quota.resetsAt.toISOString(),
      });
      return;
    }
    const named = profile.offerings.find((o) => description.toLowerCase().includes(o.name.toLowerCase()));
    const idea = await repo.insertRequestedIdea({
      company_id,
      format,
      description,
      offer: buildOffer(profile, null, named?.id),
      cta: { fi: buildCta(profile, null, null, now, "fi"), en: buildCta(profile, null, null, now, "en") },
      event_id: body.data.event_id ?? null,
      publish_at: now.toISOString(),
    });
    await createAssetsForIdea(idea, [language]);
    void processIdea(idea.id);
    res.json({ success: true, idea: await repo.getIdea(idea.id) });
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
    if (asset.status !== "failed") {
      res.status(409).json({ success: false, error: "only_failed_assets_can_be_retried" });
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
