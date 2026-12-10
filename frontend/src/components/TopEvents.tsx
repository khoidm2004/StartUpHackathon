import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { fetchTopEvents } from "../lib/localContentApi";
import type { LocalEvent } from "../types/localContent";

const muted = { margin: 0, fontSize: 14, color: "var(--olive-gray)" } as const;

export function TopEvents() {
  const { t, i18n } = useTranslation();
  const [events, setEvents] = useState<LocalEvent[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    fetchTopEvents()
      .then((list) => {
        if (!cancelled) setEvents(list);
      })
      .catch((e: unknown) => {
        if (!cancelled) setError(e instanceof Error ? e.message : String(e));
      });
    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <section className="card" style={{ padding: 20, marginBottom: 24, maxWidth: 960 }} aria-labelledby="top-events-title">
      <h2 id="top-events-title" style={{ fontFamily: "var(--font-serif)", fontSize: 24, margin: "0 0 12px" }}>
        {t("pages.dashboard.topEventsTitle")}
      </h2>
      {error && (
        <p style={{ margin: 0, fontSize: 14 }} role="alert">
          {error}
        </p>
      )}
      {!error && events === null && <p style={muted}>{t("pages.dashboard.topEventsLoading")}</p>}
      {events && events.length === 0 && <p style={muted}>{t("pages.dashboard.topEventsEmpty")}</p>}
      {events && events.length > 0 && (
        <ol style={{ margin: 0, paddingLeft: 20, display: "flex", flexDirection: "column", gap: 10 }}>
          {events.map((ev) => (
            <li key={ev.id ?? ev.url}>
              <a href={ev.url} target="_blank" rel="noopener noreferrer">
                <strong>{ev.title}</strong>
              </a>
              <div style={muted}>
                {new Date(ev.starts_at).toLocaleString(i18n.language, {
                  timeZone: "Europe/Helsinki",
                  weekday: "short",
                  day: "numeric",
                  month: "numeric",
                  hour: "2-digit",
                  minute: "2-digit",
                })}
                {ev.venue_name ? ` · ${ev.venue_name}` : ""}
              </div>
            </li>
          ))}
        </ol>
      )}
      <p style={{ ...muted, marginTop: 12, fontSize: 13 }}>{t("pages.ideas.signalDisclaimer")}</p>
    </section>
  );
}
