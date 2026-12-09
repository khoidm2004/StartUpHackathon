import { useCallback, useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { RequestIdeaForm } from "../components/RequestIdeaForm";
import {
  fetchGeneratorHealth,
  fetchIdeas,
  fetchLatestScan,
  reviewIdea,
  retryAsset,
  runScan,
} from "../lib/localContentApi";
import { useCompanyStore } from "../stores/companyStore";
import type {
  ContentAsset,
  ContentIdea,
  Format,
  IdeaStatus,
  Lang,
  ScanRun,
} from "../types/localContent";

const STATUS_TABS: Array<IdeaStatus | "all"> = [
  "all",
  "proposed",
  "approved",
  "rejected",
  "published",
  "expired",
];

function assetByKind(idea: ContentIdea, kind: ContentAsset["kind"]): ContentAsset | undefined {
  return idea.assets.find((a) => a.kind === kind);
}

function captionAssets(idea: ContentIdea): ContentAsset[] {
  return idea.assets.filter((a) => a.kind === "caption");
}

function hasPendingAssets(ideas: ContentIdea[]): boolean {
  return ideas.some((idea) =>
    idea.assets.some((a) => a.status === "pending" || a.status === "waiting_generator"),
  );
}

function formatLocal(iso: string, timezone?: string): string {
  try {
    return new Date(iso).toLocaleString(undefined, {
      timeZone: timezone,
      dateStyle: "medium",
      timeStyle: "short",
    });
  } catch {
    return new Date(iso).toLocaleString();
  }
}

function IdeaCard({
  idea,
  uiLang,
  onChanged,
}: {
  idea: ContentIdea;
  uiLang: Lang;
  onChanged: (idea: ContentIdea) => void;
}) {
  const { t } = useTranslation();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [editDrafts, setEditDrafts] = useState<Record<string, string>>({});
  const [publishUrl, setPublishUrl] = useState(idea.published_url ?? "");

  const brief = assetByKind(idea, "brief");
  const captions = captionAssets(idea);
  const postImage = assetByKind(idea, "post_image");
  const film = assetByKind(idea, "film");
  const clips = idea.assets.filter((a) => a.kind === "clip");
  const offerText = idea.offer.text[uiLang] || idea.offer.text.fi || idea.offer.text.en || "";
  const ctaText = idea.cta[uiLang] || idea.cta.fi || idea.cta.en || "";

  const runAction = async (fn: () => Promise<ContentIdea>) => {
    setBusy(true);
    setError(null);
    try {
      const next = await fn();
      onChanged(next);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <article
      className="card"
      style={{ display: "flex", flexDirection: "column", gap: 14, padding: 20 }}
    >
      <div style={{ display: "flex", flexWrap: "wrap", gap: 8, alignItems: "center" }}>
        <span className="chip chip--active">{t(`pages.ideas.formats.${idea.format}`)}</span>
        <span className="chip">{t(`pages.ideas.origins.${idea.origin}`)}</span>
        <span className="chip">{t(`pages.ideas.statuses.${idea.status}`)}</span>
        {idea.trigger_type && (
          <span className="chip">{t(`pages.ideas.triggers.${idea.trigger_type}`)}</span>
        )}
      </div>

      {idea.event && (
        <div style={{ fontSize: 14, color: "var(--olive-gray)", lineHeight: 1.5 }}>
          <strong>{idea.event.title}</strong>
          {idea.event.venue_name ? ` · ${idea.event.venue_name}` : ""}
          {" · "}
          {formatLocal(idea.event.starts_at)}
          {" · "}
          <a href={idea.event.url} target="_blank" rel="noreferrer">
            {t("pages.ideas.signalSource")}
          </a>
          <div style={{ marginTop: 4 }}>{t("pages.ideas.signalDisclaimer")}</div>
        </div>
      )}

      {idea.weather && (
        <p style={{ margin: 0, fontSize: 14, color: "var(--olive-gray)" }}>
          {t("pages.ideas.weatherLine", {
            date: idea.weather.date,
            temp: idea.weather.min_temp_c,
            precip: idea.weather.precip_mm,
          })}
        </p>
      )}

      {idea.description && (
        <p style={{ margin: 0, fontSize: 14 }}>
          <strong>{t("pages.ideas.requestLabel")}:</strong> {idea.description}
        </p>
      )}

      <div style={{ fontSize: 15 }}>
        <div>
          <strong>{t("pages.ideas.offer")}:</strong> {offerText}
        </div>
        <div>
          <strong>{t("pages.ideas.cta")}:</strong> {ctaText}
        </div>
      </div>

      {brief && (
        <div className="field">
          <label className="field__label">{t("pages.ideas.brief")}</label>
          <textarea
            className="textarea"
            rows={4}
            value={editDrafts[brief.id] ?? brief.text_content ?? ""}
            onChange={(e) => setEditDrafts((d) => ({ ...d, [brief.id]: e.target.value }))}
          />
          <div style={{ display: "flex", gap: 8, marginTop: 8 }}>
            <button
              type="button"
              className="btn btn--secondary btn--sm"
              disabled={busy}
              onClick={() =>
                void runAction(() =>
                  reviewIdea(idea.id, {
                    action: "edit_text",
                    asset_id: brief.id,
                    text: editDrafts[brief.id] ?? brief.text_content ?? "",
                  }),
                )
              }
            >
              {t("pages.ideas.saveText")}
            </button>
            <span className="field__hint">{brief.status}</span>
          </div>
        </div>
      )}

      {captions.map((cap) => (
        <div className="field" key={cap.id}>
          <label className="field__label">
            {t("pages.ideas.caption")} {cap.language?.toUpperCase() ?? ""}
          </label>
          <textarea
            className="textarea"
            rows={4}
            value={editDrafts[cap.id] ?? cap.text_content ?? ""}
            onChange={(e) => setEditDrafts((d) => ({ ...d, [cap.id]: e.target.value }))}
          />
          <div style={{ display: "flex", gap: 8, marginTop: 8, flexWrap: "wrap" }}>
            <button
              type="button"
              className="btn btn--secondary btn--sm"
              disabled={busy}
              onClick={() =>
                void runAction(() =>
                  reviewIdea(idea.id, {
                    action: "edit_text",
                    asset_id: cap.id,
                    text: editDrafts[cap.id] ?? cap.text_content ?? "",
                  }),
                )
              }
            >
              {t("pages.ideas.saveText")}
            </button>
            <button
              type="button"
              className="btn btn--ghost btn--sm"
              onClick={() => {
                const text = editDrafts[cap.id] ?? cap.text_content ?? "";
                void navigator.clipboard.writeText(text);
              }}
            >
              {t("common.copy")}
            </button>
            <span className="field__hint">{cap.status}</span>
          </div>
        </div>
      ))}

      {postImage && (
        <div>
          <div className="field__label">{t("pages.ideas.postImage")}</div>
          {postImage.status === "ready" && postImage.url ? (
            <img
              src={postImage.url}
              alt=""
              style={{ width: "100%", maxWidth: 360, borderRadius: 12 }}
            />
          ) : (
            <p style={{ margin: 0, fontSize: 14, color: "var(--olive-gray)" }}>
              {postImage.status}
              {postImage.error ? `: ${postImage.error}` : ""}
            </p>
          )}
          {postImage.status === "failed" && (
            <button
              type="button"
              className="btn btn--secondary btn--sm"
              style={{ marginTop: 8 }}
              disabled={busy}
              onClick={() =>
                void runAction(async () => {
                  await retryAsset(postImage.id);
                  return idea;
                })
              }
            >
              {t("pages.ideas.retry")}
            </button>
          )}
        </div>
      )}

      {clips.length > 0 && (
        <div>
          <div className="field__label">{t("pages.ideas.clips")}</div>
          <ul style={{ margin: "6px 0 0", paddingLeft: 18, fontSize: 14 }}>
            {clips.map((clip) => (
              <li key={clip.id}>
                #{clip.seq + 1}: {clip.status}
                {clip.status === "waiting_generator"
                  ? ` — ${t("pages.ideas.waitingGenerator")}`
                  : ""}
                {clip.error ? ` (${clip.error})` : ""}
                {clip.status === "failed" && (
                  <button
                    type="button"
                    className="btn btn--ghost btn--sm"
                    style={{ marginLeft: 8 }}
                    disabled={busy}
                    onClick={() =>
                      void runAction(async () => {
                        await retryAsset(clip.id);
                        return idea;
                      })
                    }
                  >
                    {t("pages.ideas.retry")}
                  </button>
                )}
              </li>
            ))}
          </ul>
        </div>
      )}

      {film && (
        <div>
          <div className="field__label">{t("pages.ideas.film")}</div>
          {film.status === "ready" && film.url ? (
            <video controls src={film.url} style={{ width: "100%", maxWidth: 360, borderRadius: 12 }} />
          ) : (
            <p style={{ margin: 0, fontSize: 14, color: "var(--olive-gray)" }}>
              {film.status}
              {film.status === "waiting_generator" ? ` — ${t("pages.ideas.waitingGenerator")}` : ""}
              {film.error ? `: ${film.error}` : ""}
            </p>
          )}
          {film.status === "ready" && film.url && (
            <a
              className="btn btn--secondary btn--sm"
              style={{ marginTop: 8, display: "inline-flex" }}
              href={film.url}
              download
            >
              {t("pages.ideas.download")}
            </a>
          )}
          {film.status === "failed" && (
            <button
              type="button"
              className="btn btn--secondary btn--sm"
              style={{ marginTop: 8 }}
              disabled={busy}
              onClick={() =>
                void runAction(async () => {
                  await retryAsset(film.id);
                  return idea;
                })
              }
            >
              {t("pages.ideas.retry")}
            </button>
          )}
        </div>
      )}

      {idea.status === "proposed" && (
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          <button
            type="button"
            className="btn btn--primary btn--sm"
            disabled={busy}
            onClick={() => void runAction(() => reviewIdea(idea.id, { action: "approve" }))}
          >
            {t("pages.ideas.approve")}
          </button>
          <button
            type="button"
            className="btn btn--ghost btn--sm"
            disabled={busy}
            onClick={() => void runAction(() => reviewIdea(idea.id, { action: "reject" }))}
          >
            {t("pages.ideas.reject")}
          </button>
        </div>
      )}

      {idea.status === "approved" && (
        <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
          <p style={{ margin: 0, fontSize: 13, color: "var(--olive-gray)" }}>
            {t("pages.ideas.aiLabelReminder")}
          </p>
          <div className="field">
            <label className="field__label" htmlFor={`publish-${idea.id}`}>
              {t("pages.ideas.publishedUrl")}
            </label>
            <input
              id={`publish-${idea.id}`}
              className="input"
              value={publishUrl}
              onChange={(e) => setPublishUrl(e.target.value)}
              placeholder="https://"
            />
          </div>
          <button
            type="button"
            className="btn btn--primary btn--sm"
            disabled={busy}
            onClick={() =>
              void runAction(() =>
                reviewIdea(idea.id, {
                  action: "publish",
                  published_url: publishUrl.trim(),
                }),
              )
            }
          >
            {t("pages.ideas.markPublished")}
          </button>
        </div>
      )}

      {error && (
        <p style={{ margin: 0, fontSize: 13, color: "var(--stone-gray)" }} role="alert">
          {error}
        </p>
      )}
    </article>
  );
}

export function IdeasPage() {
  const { t, i18n } = useTranslation();
  const uiLang: Lang = i18n.language?.startsWith("fi") ? "fi" : "en";
  const { companies, loading: companiesLoading, error: companiesError, fetchCompanies } =
    useCompanyStore();
  const [companyId, setCompanyId] = useState<string | null>(null);
  const [statusTab, setStatusTab] = useState<IdeaStatus | "all">("proposed");
  const [ideas, setIdeas] = useState<ContentIdea[]>([]);
  const [scan, setScan] = useState<ScanRun | null>(null);
  const [health, setHealth] = useState<{ generator: string; reachable: boolean } | null>(null);
  const [loading, setLoading] = useState(false);
  const [scanning, setScanning] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showRequest, setShowRequest] = useState(false);

  useEffect(() => {
    void fetchCompanies();
  }, [fetchCompanies]);

  useEffect(() => {
    if (companiesLoading || companiesError || companies.length === 0 || companyId !== null) return;
    setCompanyId(companies[0].id);
  }, [companiesLoading, companiesError, companies, companyId]);

  const refresh = useCallback(async (id: string) => {
    setLoading(true);
    setError(null);
    try {
      const [nextIdeas, nextScan, nextHealth] = await Promise.all([
        fetchIdeas(id, true),
        fetchLatestScan(id),
        fetchGeneratorHealth().catch(() => null),
      ]);
      setIdeas(nextIdeas);
      setScan(nextScan);
      setHealth(nextHealth);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!companyId) return;
    void refresh(companyId);
  }, [companyId, refresh]);

  useEffect(() => {
    if (!companyId || !hasPendingAssets(ideas)) return;
    const timer = window.setInterval(() => {
      void refresh(companyId);
    }, 10_000);
    return () => window.clearInterval(timer);
  }, [companyId, ideas, refresh]);

  const filtered = useMemo(() => {
    const list = statusTab === "all" ? ideas : ideas.filter((i) => i.status === statusTab);
    const byFormat: Record<Format, ContentIdea[]> = { brief: [], post: [], video: [] };
    for (const idea of list) byFormat[idea.format].push(idea);
    return byFormat;
  }, [ideas, statusTab]);

  const onScan = async () => {
    if (!companyId) return;
    setScanning(true);
    setError(null);
    try {
      const run = await runScan(companyId);
      setScan(run);
      await refresh(companyId);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setScanning(false);
    }
  };

  const upsertIdea = (idea: ContentIdea) => {
    setIdeas((prev) => {
      const idx = prev.findIndex((i) => i.id === idea.id);
      if (idx < 0) return [idea, ...prev];
      const next = [...prev];
      next[idx] = idea;
      return next;
    });
  };

  return (
    <>
      <div className="page__header">
        <div>
          <h1 className="page__title">{t("pages.ideas.title")}</h1>
          <p className="page__subtitle">{t("pages.ideas.subtitle")}</p>
        </div>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          <button
            type="button"
            className="btn btn--secondary"
            disabled={!companyId || scanning}
            onClick={() => void onScan()}
          >
            {scanning ? t("pages.ideas.scanning") : t("pages.ideas.scanNow")}
          </button>
          <button
            type="button"
            className="btn btn--primary"
            disabled={!companyId}
            onClick={() => setShowRequest((v) => !v)}
          >
            {t("pages.ideas.requestIdea")}
          </button>
        </div>
      </div>

      <div style={{ display: "flex", flexDirection: "column", gap: 20, maxWidth: 960 }}>
        <div className="card" style={{ padding: 16 }}>
          {companiesLoading && (
            <p style={{ margin: 0, fontSize: 14, color: "var(--olive-gray)" }}>
              {t("pages.brand.companiesLoading")}
            </p>
          )}
          {companiesError && (
            <p style={{ margin: 0, fontSize: 14 }} role="alert">
              {t("pages.brand.companiesError", { message: companiesError })}
            </p>
          )}
          {!companiesLoading && companies.length > 0 && (
            <div className="field" style={{ marginBottom: 0 }}>
              <label className="field__label" htmlFor="ideas-company">
                {t("pages.brand.selectCompanyRecord")}
              </label>
              <select
                id="ideas-company"
                className="input"
                value={companyId ?? ""}
                onChange={(e) => setCompanyId(e.target.value || null)}
              >
                {companies.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.company_name}
                  </option>
                ))}
              </select>
            </div>
          )}

          <div
            style={{
              marginTop: 14,
              display: "flex",
              gap: 12,
              flexWrap: "wrap",
              alignItems: "center",
              fontSize: 14,
            }}
          >
            <span className={`chip ${health?.reachable ? "chip--active" : ""}`}>
              {t("pages.ideas.generator")}: {health?.generator ?? "—"}{" "}
              {health
                ? health.reachable
                  ? t("pages.ideas.generatorUp")
                  : t("pages.ideas.generatorDown")
                : t("pages.ideas.generatorUnknown")}
            </span>
            {scan && (
              <span style={{ color: "var(--olive-gray)" }}>
                {t("pages.ideas.lastScan", {
                  when: formatLocal(scan.started_at),
                  count: scan.ideas_created,
                })}
              </span>
            )}
          </div>

          {scan && (
            <div style={{ marginTop: 12, fontSize: 13, color: "var(--olive-gray)" }}>
              <div>{t("pages.ideas.eventsPerPage")}</div>
              <ul style={{ margin: "6px 0 0", paddingLeft: 18 }}>
                {Object.entries(scan.events_per_page).map(([page, count]) => (
                  <li key={page}>
                    {page}: {count}
                  </li>
                ))}
              </ul>
              {scan.warnings.length > 0 && (
                <>
                  <div style={{ marginTop: 8 }}>{t("pages.ideas.warnings")}</div>
                  <ul style={{ margin: "6px 0 0", paddingLeft: 18 }}>
                    {scan.warnings.map((w) => (
                      <li key={w}>{w}</li>
                    ))}
                  </ul>
                </>
              )}
            </div>
          )}
        </div>

        {showRequest && companyId && (
          <RequestIdeaForm
            companyId={companyId}
            onCreated={(idea) => {
              upsertIdea(idea);
              setShowRequest(false);
              setStatusTab("proposed");
            }}
          />
        )}

        {error && (
          <p style={{ margin: 0, fontSize: 14, color: "var(--stone-gray)" }} role="alert">
            {error}
          </p>
        )}

        <div className="chip-group" role="tablist" aria-label={t("pages.ideas.statusTabs")}>
          {STATUS_TABS.map((tab) => (
            <button
              key={tab}
              type="button"
              className={`chip ${statusTab === tab ? "chip--active" : ""}`}
              onClick={() => setStatusTab(tab)}
            >
              {tab === "all" ? t("pages.ideas.tabs.all") : t(`pages.ideas.statuses.${tab}`)}
            </button>
          ))}
        </div>

        {loading && (
          <p style={{ margin: 0, fontSize: 14, color: "var(--olive-gray)" }}>
            {t("pages.ideas.loading")}
          </p>
        )}

        {(["brief", "post", "video"] as Format[]).map((format) => {
          const group = filtered[format];
          if (!group.length) return null;
          return (
            <section key={format}>
              <h2 style={{ margin: "0 0 12px", fontSize: 18 }}>
                {t(`pages.ideas.formats.${format}`)} ({group.length})
              </h2>
              <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
                {group.map((idea) => (
                  <IdeaCard
                    key={idea.id}
                    idea={idea}
                    uiLang={uiLang}
                    onChanged={upsertIdea}
                  />
                ))}
              </div>
            </section>
          );
        })}

        {!loading &&
          filtered.brief.length === 0 &&
          filtered.post.length === 0 &&
          filtered.video.length === 0 && (
            <p style={{ margin: 0, fontSize: 14, color: "var(--olive-gray)" }}>
              {t("pages.ideas.empty")}
            </p>
          )}
      </div>
    </>
  );
}
