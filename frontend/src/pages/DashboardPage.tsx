import { useId } from "react";
import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { IdeasBoard } from "../components/IdeasBoard";
import { TopEvents } from "../components/TopEvents";
import type { Origin } from "../types/localContent";

// Evergreen Ideas fill the daily ready-made slots on quiet days.
const DAILY_ORIGINS: Origin[] = ["ready_made", "evergreen"];
const DAILY_PER_FORMAT = 3; // newest 3 Posts + 3 Video Ideas (D4)

export function DashboardPage() {
  const { t } = useTranslation();
  const citySelectId = useId();

  return (
    <>
      <div className="page__header">
        <div>
          <h1 className="page__title">{t("pages.dashboard.title")}</h1>
          <p className="page__subtitle">{t("pages.dashboard.subtitle")}</p>
        </div>
        <Link to="/generator" className="btn btn--primary">
          {t("pages.dashboard.newContent")}
        </Link>
      </div>

      <div className="field" style={{ marginBottom: 20, maxWidth: 280 }}>
        <label className="field__label" htmlFor={citySelectId}>
          {t("pages.dashboard.cityLabel")}
        </label>
        <select id={citySelectId} className="select" defaultValue="tampere">
          <option value="tampere">{t("pages.dashboard.cities.tampere")}</option>
        </select>
      </div>

      <TopEvents />

      <IdeasBoard
        origins={DAILY_ORIGINS}
        titleKey="pages.dashboard.readyTitle"
        emptyKey="pages.dashboard.readyEmpty"
        limit={DAILY_PER_FORMAT}
      />
    </>
  );
}