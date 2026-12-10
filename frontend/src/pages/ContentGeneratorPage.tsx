import { useTranslation } from "react-i18next";
import { IdeasBoard } from "../components/IdeasBoard";
import type { Origin } from "../types/localContent";

const REQUESTED_ORIGINS: Origin[] = ["requested"];

export function ContentGeneratorPage() {
  const { t } = useTranslation();

  return (
    <>
      <div className="page__header">
        <div>
          <h1 className="page__title">{t("pages.generator.title")}</h1>
          <p className="page__subtitle">{t("pages.generator.subtitle")}</p>
        </div>
      </div>
      <IdeasBoard
        origins={REQUESTED_ORIGINS}
        titleKey="pages.generator.requestedTitle"
        emptyKey="pages.generator.requestedEmpty"
        showRequest
      />
    </>
  );
}
