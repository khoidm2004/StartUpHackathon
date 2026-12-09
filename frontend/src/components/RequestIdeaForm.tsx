import { useEffect, useState, type FormEvent } from "react";
import { useTranslation } from "react-i18next";
import { fetchSignals, requestIdea } from "../lib/localContentApi";
import type { ContentIdea, Format, LocalEvent } from "../types/localContent";

type Props = {
  companyId: string;
  onCreated: (idea: ContentIdea) => void;
};

export function RequestIdeaForm({ companyId, onCreated }: Props) {
  const { t } = useTranslation();
  const [format, setFormat] = useState<Format>("post");
  const [description, setDescription] = useState("");
  const [eventId, setEventId] = useState("");
  const [videoSeconds, setVideoSeconds] = useState<30 | 60 | 90>(30);
  const [events, setEvents] = useState<LocalEvent[]>([]);
  const [loadingSignals, setLoadingSignals] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    setLoadingSignals(true);
    void (async () => {
      try {
        const data = await fetchSignals(companyId);
        if (!cancelled) setEvents(data.events);
      } catch {
        if (!cancelled) setEvents([]);
      } finally {
        if (!cancelled) setLoadingSignals(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [companyId]);

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const trimmed = description.trim();
    if (trimmed.length < 1 || trimmed.length > 500) {
      setError(t("pages.ideas.request.descriptionError"));
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      const idea = await requestIdea({
        company_id: companyId,
        format,
        description: trimmed,
        ...(eventId ? { event_id: eventId } : {}),
        ...(format === "video" ? { video_seconds: videoSeconds } : {}),
      });
      setDescription("");
      setEventId("");
      onCreated(idea);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <form className="card card--lg" onSubmit={(e) => void onSubmit(e)}>
      <h2
        style={{
          fontFamily: "var(--font-serif)",
          fontSize: 20,
          margin: "0 0 8px",
          color: "var(--near-black)",
        }}
      >
        {t("pages.ideas.request.title")}
      </h2>
      <p style={{ margin: "0 0 18px", fontSize: 14, color: "var(--olive-gray)", lineHeight: 1.5 }}>
        {t("pages.ideas.request.lead")}
      </p>

      {error && (
        <p style={{ margin: "0 0 12px", fontSize: 14, color: "var(--stone-gray)" }} role="alert">
          {error}
        </p>
      )}

      <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
        <fieldset style={{ border: "none", margin: 0, padding: 0 }}>
          <legend className="field__label">{t("pages.ideas.request.format")}</legend>
          <div className="chip-group" role="radiogroup">
            {(["brief", "post", "video"] as Format[]).map((value) => (
              <button
                key={value}
                type="button"
                className={`chip ${format === value ? "chip--active" : ""}`}
                onClick={() => setFormat(value)}
              >
                {t(`pages.ideas.formats.${value}`)}
              </button>
            ))}
          </div>
        </fieldset>

        <div className="field">
          <label className="field__label" htmlFor="request-description">
            {t("pages.ideas.request.description")}
          </label>
          <textarea
            id="request-description"
            className="textarea"
            rows={4}
            maxLength={500}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder={t("pages.ideas.request.descriptionPh")}
          />
          <span className="field__hint">
            {t("common.chars", { n: description.length })} / 500
          </span>
        </div>

        <div className="field">
          <label className="field__label" htmlFor="request-signal">
            {t("pages.ideas.request.signal")}
          </label>
          <select
            id="request-signal"
            className="input"
            value={eventId}
            onChange={(e) => setEventId(e.target.value)}
            disabled={loadingSignals}
          >
            <option value="">{t("pages.ideas.request.noSignal")}</option>
            {events.map((ev) => (
              <option key={ev.id ?? `${ev.page_key}-${ev.starts_at}`} value={ev.id ?? ""}>
                {ev.title}
                {ev.venue_name ? ` · ${ev.venue_name}` : ""} ·{" "}
                {new Date(ev.starts_at).toLocaleString()}
              </option>
            ))}
          </select>
          <span className="field__hint">{t("pages.ideas.request.signalHint")}</span>
        </div>

        {format === "video" && (
          <div className="field">
            <span className="field__label">{t("pages.ideas.request.videoLength")}</span>
            <div className="chip-group">
              {([30, 60, 90] as const).map((sec) => (
                <button
                  key={sec}
                  type="button"
                  className={`chip ${videoSeconds === sec ? "chip--active" : ""}`}
                  onClick={() => setVideoSeconds(sec)}
                >
                  {sec}s
                </button>
              ))}
            </div>
          </div>
        )}

        <div style={{ display: "flex", justifyContent: "flex-end" }}>
          <button type="submit" className="btn btn--primary" disabled={submitting}>
            {submitting ? t("pages.ideas.request.submitting") : t("pages.ideas.request.submit")}
          </button>
        </div>
      </div>
    </form>
  );
}
