import { useCallback, useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { RequestIdeaForm } from "./RequestIdeaForm";
import { fetchIdeas, reviewIdea, retryAsset } from "../lib/localContentApi";
import { useCompanyStore } from "../stores/companyStore";
import type { ContentAsset, ContentIdea, Format, IdeaStatus, Lang, Origin } from "../types/localContent";

const STATUS_TABS: Array<IdeaStatus | "all"> = [
  "all",
  "proposed",
  "approved",
  "rejected",
  "published",
  "expired",
];

function captionAssets(idea: ContentIdea): ContentAsset[] {
  return idea.assets.filter((a) => a.kind === "caption" || a.kind === "brief"); // brief = Video Idea text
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

  const captions = captionAssets(idea);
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

      {idea.trend && (
        <p style={{ margin: 0, fontSize: 14, color: "var(--olive-gray)" }}>
          {idea.trend.source === "youtube_fi" ? (
            <>
              {t("pages.ideas.inspiredBy")}{" "}
              {idea.trend.ref ? (
                <a href={idea.trend.ref} target="_blank" rel="noopener noreferrer">
                  {idea.trend.label}
                </a>
              ) : (
                idea.trend.label
              )}{" "}
              ({t("pages.ideas.sourceYoutube")})
            </>
          ) : (
            <>
              {t("pages.ideas.trendLabel")} {idea.trend.label} ({t("pages.ideas.sourceEvergreen")})
            </>
          )}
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

      {captions.map((cap) => (
        <div className="field" key={cap.id}>
          <label className="field__label" htmlFor={`text-${cap.id}`}>
            {t(cap.kind === "brief" ? "pages.ideas.videoIdea" : "pages.ideas.caption")} {cap.language?.toUpperCase() ?? ""}
          </label>
          <textarea
            id={`text-${cap.id}`}
            className="textarea"
            rows={cap.kind === "brief" ? 12 : 4}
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
              onClick={() => void navigator.clipboard.writeText(editDrafts[cap.id] ?? cap.text_content ?? "")}
            >
              {t("common.copy")}
            </button>
            {cap.status === "failed" && (
              <button
                type="button"
                className="btn btn--secondary btn--sm"
                disabled={busy}
                onClick={() =>
                  void runAction(async () => {
                    await retryAsset(cap.id);
                    return idea;
                  })
                }
              >
                {t("pages.ideas.retry")}
              </button>
            )}
            <span className="field__hint">
              {cap.status}
              {cap.error ? `: ${cap.error}` : ""}
            </span>
          </div>
        </div>
      ))}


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

type IdeasBoardProps = {
  origins: Origin[];
  titleKey: string;
  emptyKey: string;
  limit?: number; // set → newest N live Ideas per format, no status tabs
  showRequest?: boolean;
};

export function IdeasBoard({
  origins,
  titleKey,
  emptyKey,
  limit,
  showRequest = false,
}: IdeasBoardProps) {
  const { t, i18n } = useTranslation();
  const uiLang: Lang = i18n.language?.startsWith("fi") ? "fi" : "en";
  const { companies, loading: companiesLoading, error: companiesError, fetchCompanies } =
    useCompanyStore();
  const [companyId, setCompanyId] = useState<string | null>(null);
  const [statusTab, setStatusTab] = useState<IdeaStatus | "all">("proposed");
  const [ideas, setIdeas] = useState<ContentIdea[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const scoped = useMemo(() => {
    const list = ideas.filter((i) => origins.includes(i.origin));
    if (!limit) return list;
    return list
      .filter((i) => i.status !== "rejected" && i.status !== "expired")
      .sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at));
  }, [ideas, origins, limit]);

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
      setIdeas(await fetchIdeas(id, true));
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
    if (!companyId || !hasPendingAssets(scoped)) return;
    const timer = window.setInterval(() => {
      void refresh(companyId);
    }, 10_000);
    return () => window.clearInterval(timer);
  }, [companyId, scoped, refresh]);

  const filtered = useMemo(() => {
    const list = limit || statusTab === "all" ? scoped : scoped.filter((i) => i.status === statusTab);
    const byFormat: Record<Format, ContentIdea[]> = { post: [], video: [] };
    for (const idea of list) byFormat[idea.format]?.push(idea);
    if (limit) for (const f of Object.keys(byFormat) as Format[]) byFormat[f] = byFormat[f].slice(0, limit);
    return byFormat;
  }, [scoped, statusTab, limit]);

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
    <div style={{ display: "flex", flexDirection: "column", gap: 20, maxWidth: 960 }}>
        <h2 style={{ fontFamily: "var(--font-serif)", fontSize: 24, margin: 0 }}>{t(titleKey)}</h2>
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
        </div>

        {showRequest && companyId && (
          <RequestIdeaForm
            companyId={companyId}
            onCreated={(idea) => {
              upsertIdea(idea);
              setStatusTab("proposed");
            }}
          />
        )}

        {error && (
          <p style={{ margin: 0, fontSize: 14, color: "var(--stone-gray)" }} role="alert">
            {error}
          </p>
        )}

        {!limit && (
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
        )}

        {loading && (
          <p style={{ margin: 0, fontSize: 14, color: "var(--olive-gray)" }}>
            {t("pages.ideas.loading")}
          </p>
        )}

        {(["post", "video"] as Format[]).map((format) => {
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

        {!loading && Object.values(filtered).every((g) => g.length === 0) && (
            <p style={{ margin: 0, fontSize: 14, color: "var(--olive-gray)" }}>
              {t(emptyKey)}
            </p>
          )}
    </div>
  );
}
