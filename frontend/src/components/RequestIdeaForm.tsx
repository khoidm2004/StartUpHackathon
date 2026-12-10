import { useEffect, useState, type FormEvent } from "react";
import { useTranslation } from "react-i18next";
import { fetchTopEvents, requestIdea } from "../lib/localContentApi";
import type { ContentIdea, Format, Lang, LocalEvent } from "../types/localContent";

type Props = {
  companyId: string;
  onCreated: (idea: ContentIdea) => void;
};

export function RequestIdeaForm({ companyId, onCreated }: Props) {
  const { t, i18n } = useTranslation();
  const [format, setFormat] = useState<Format>("post");
  const [language, setLanguage] = useState<Lang>(i18n.language?.startsWith("fi") ? "fi" : "en");
  const [description, setDescription] = useState("");
  const [eventId, setEventId] = useState("");
  const [events, setEvents] = useState<LocalEvent[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    fetchTopEvents()
      .then((list) => {
        if (!cancelled) setEvents(list);
      })
      .catch(() => {
        if (!cancelled) setEvents([]);
      });
    return () => {
      cancelled = true;
    };
  }, []);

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
        language,
        description: trimmed,
        ...(eventId ? { event_id: eventId } : {}),
      });
      setDescription("");
      setEventId("");
      onCreated(idea);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err)); // includes the backend's 429 limit message
    } finally {
      setSubmitting(false);
    }
  };

  const chip = (active: boolean) => `chip ${active ? "chip--active" : ""}`;

  return (
    <form className="card card--lg" onSubmit={(e) => void onSubmit(e)}>
      <h2 style={{ fontFamily: "var(--font-serif)", fontSize: 20, margin: "0 0 8px", color: "var(--near-black)" }}>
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
          <div className="chip-group" role="radiogroup" aria-label={t("pages.ideas.request.format")}>
            {(["post", "video"] as Format[]).map((value) => (
              <button
                key={value}
                type="button"
                role="radio"
                aria-checked={format === value}
                className={chip(format === value)}
                onClick={() => setFormat(value)}
              >
                {t(`pages.ideas.formats.${value}`)}
              </button>
            ))}
          </div>
        </fieldset>

        <fieldset style={{ border: "none", margin: 0, padding: 0 }}>
          <legend className="field__label">{t("pages.ideas.request.language")}</legend>
          <div className="chip-group" role="radiogroup" aria-label={t("pages.ideas.request.language")}>
            {(["fi", "en"] as Lang[]).map((value) => (
              <button
                key={value}
                type="button"
                role="radio"
                aria-checked={language === value}
                className={chip(language === value)}
                onClick={() => setLanguage(value)}
              >
                {t(value === "fi" ? "pages.ideas.request.langFi" : "pages.ideas.request.langEn")}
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
          <label className="field__label" htmlFor="request-event">
            {t("pages.ideas.request.signal")}
          </label>
          <select id="request-event" className="input" value={eventId} onChange={(e) => setEventId(e.target.value)}>
            <option value="">{t("pages.ideas.request.noSignal")}</option>
            {events
              .filter((ev) => ev.id)
              .map((ev) => (
                <option key={ev.id} value={ev.id}>
                  {ev.title}
                  {ev.venue_name ? ` · ${ev.venue_name}` : ""} ·{" "}
                  {new Date(ev.starts_at).toLocaleString(i18n.language, {
                    timeZone: "Europe/Helsinki",
                    day: "numeric",
                    month: "numeric",
                    hour: "2-digit",
                    minute: "2-digit",
                  })}
                </option>
              ))}
          </select>
          <span className="field__hint">{t("pages.ideas.request.signalHint")}</span>
        </div>

        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
          <span className="field__hint">{t("pages.ideas.request.limitHint")}</span>
          <button type="submit" className="btn btn--primary" disabled={submitting}>
            {submitting ? t("pages.ideas.request.submitting") : t("pages.ideas.request.submit")}
          </button>
        </div>
      </div>
    </form>
  );
}
