import { useCallback, useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  fetchProfile,
  saveProfile,
  uploadOfferingPhoto,
} from "../lib/localContentApi";
import type {
  BrandVoice,
  BusinessProfile,
  Lang,
  Offering,
  OpeningHours,
  OpeningSlot,
  Weekday,
} from "../types/localContent";

const WEEKDAYS: Weekday[] = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"];
const TAG_OPTIONS = ["combo", "game-day", "late-night", "comfort", "hot", "lunch", "drink", "share"] as const;

function emptyHours(): OpeningHours {
  return {
    mon: [{ opens: "11:00", closes: "22:00" }],
    tue: [{ opens: "11:00", closes: "22:00" }],
    wed: [{ opens: "11:00", closes: "22:00" }],
    thu: [{ opens: "11:00", closes: "22:00" }],
    fri: [{ opens: "11:00", closes: "22:00" }],
    sat: [{ opens: "11:00", closes: "22:00" }],
    sun: [],
  };
}

function emptyVoice(): BrandVoice {
  return { tone: [], do: [], dont: [], emoji: true };
}

function emptyOffering(): Offering {
  return {
    id: "",
    name: "",
    category: "",
    price_eur: 0,
    tags: [],
    photo_path: null,
    photo_source_url: null,
  };
}

function defaultProfile(companyId: string): BusinessProfile {
  return {
    company_id: companyId,
    business_type: "restaurant",
    street_address: "",
    postal_code: "",
    city: "",
    country_code: "FI",
    lat: 61.496,
    lon: 23.78,
    timezone: "Europe/Helsinki",
    opening_hours: emptyHours(),
    offerings: [emptyOffering()],
    brand_voice: emptyVoice(),
    target_audience: [],
    languages: ["fi", "en"],
  };
}

function listToLines(items: string[]): string {
  return items.join("\n");
}

function linesToList(text: string): string[] {
  return text
    .split("\n")
    .map((s) => s.trim())
    .filter(Boolean);
}

type Props = {
  companyId: string;
};

export function LocalProfileForm({ companyId }: Props) {
  const { t } = useTranslation();
  const [profile, setProfile] = useState<BusinessProfile>(() => defaultProfile(companyId));
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [uploadingId, setUploadingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [savedAt, setSavedAt] = useState<string | null>(null);
  const [audienceText, setAudienceText] = useState("");
  const [toneText, setToneText] = useState("");
  const [doText, setDoText] = useState("");
  const [dontText, setDontText] = useState("");

  const applyProfile = useCallback((p: BusinessProfile) => {
    setProfile(p);
    setAudienceText(listToLines(p.target_audience));
    setToneText(listToLines(p.brand_voice.tone));
    setDoText(listToLines(p.brand_voice.do));
    setDontText(listToLines(p.brand_voice.dont));
  }, []);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);
    setSavedAt(null);
    void (async () => {
      try {
        const existing = await fetchProfile(companyId);
        if (cancelled) return;
        applyProfile(existing ?? defaultProfile(companyId));
      } catch (e) {
        if (cancelled) return;
        setError(e instanceof Error ? e.message : String(e));
        applyProfile(defaultProfile(companyId));
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [companyId, applyProfile]);

  const weekdayLabel = useMemo(
    () => ({
      mon: t("pages.brand.local.weekdays.mon"),
      tue: t("pages.brand.local.weekdays.tue"),
      wed: t("pages.brand.local.weekdays.wed"),
      thu: t("pages.brand.local.weekdays.thu"),
      fri: t("pages.brand.local.weekdays.fri"),
      sat: t("pages.brand.local.weekdays.sat"),
      sun: t("pages.brand.local.weekdays.sun"),
    }),
    [t],
  );

  const updateField = <K extends keyof BusinessProfile>(key: K, value: BusinessProfile[K]) => {
    setProfile((prev) => ({ ...prev, [key]: value }));
  };

  const setDaySlots = (day: Weekday, slots: OpeningSlot[]) => {
    setProfile((prev) => ({
      ...prev,
      opening_hours: { ...prev.opening_hours, [day]: slots },
    }));
  };

  const updateOffering = (index: number, patch: Partial<Offering>) => {
    setProfile((prev) => {
      const offerings = prev.offerings.map((o, i) => (i === index ? { ...o, ...patch } : o));
      return { ...prev, offerings };
    });
  };

  const addOffering = () => {
    setProfile((prev) => ({ ...prev, offerings: [...prev.offerings, emptyOffering()] }));
  };

  const removeOffering = (index: number) => {
    setProfile((prev) => ({
      ...prev,
      offerings: prev.offerings.filter((_, i) => i !== index),
    }));
  };

  const toggleLang = (lang: Lang) => {
    setProfile((prev) => {
      const has = prev.languages.includes(lang);
      const languages = has
        ? prev.languages.filter((l) => l !== lang)
        : [...prev.languages, lang];
      return { ...prev, languages: languages.length ? languages : prev.languages };
    });
  };

  const toggleTag = (index: number, tag: string) => {
    setProfile((prev) => {
      const offerings = prev.offerings.map((o, i) => {
        if (i !== index) return o;
        const has = o.tags.includes(tag);
        return {
          ...o,
          tags: has ? o.tags.filter((x) => x !== tag) : [...o.tags, tag],
        };
      });
      return { ...prev, offerings };
    });
  };

  const onSave = async () => {
    setSaving(true);
    setError(null);
    setSavedAt(null);
    const next: BusinessProfile = {
      ...profile,
      company_id: companyId,
      country_code: profile.country_code.toUpperCase(),
      target_audience: linesToList(audienceText),
      brand_voice: {
        ...profile.brand_voice,
        tone: linesToList(toneText),
        do: linesToList(doText),
        dont: linesToList(dontText),
      },
    };
    try {
      const saved = await saveProfile(companyId, next);
      applyProfile(saved);
      setSavedAt(new Date().toISOString());
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setSaving(false);
    }
  };

  const onUploadPhoto = async (index: number, file: File | null) => {
    if (!file) return;
    const offering = profile.offerings[index];
    if (!offering?.id.trim()) {
      setError(t("pages.brand.local.photoNeedsId"));
      return;
    }
    setUploadingId(offering.id);
    setError(null);
    try {
      const result = await uploadOfferingPhoto(
        companyId,
        offering.id.trim(),
        file,
        offering.photo_source_url,
      );
      updateOffering(index, { photo_path: result.photo_path });
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setUploadingId(null);
    }
  };

  if (loading) {
    return (
      <p style={{ margin: 0, fontSize: 14, color: "var(--olive-gray)" }}>
        {t("pages.brand.local.loading")}
      </p>
    );
  }

  return (
    <div className="card card--lg" style={{ marginTop: 28 }}>
      <h2
        style={{
          fontFamily: "var(--font-serif)",
          fontSize: 22,
          margin: "0 0 8px",
          color: "var(--near-black)",
        }}
      >
        {t("pages.brand.local.title")}
      </h2>
      <p style={{ margin: "0 0 24px", fontSize: 15, color: "var(--olive-gray)", lineHeight: 1.55 }}>
        {t("pages.brand.local.lead")}
      </p>

      {error && (
        <p style={{ margin: "0 0 16px", fontSize: 14, color: "var(--stone-gray)" }} role="alert">
          {error}
        </p>
      )}
      {savedAt && (
        <p style={{ margin: "0 0 16px", fontSize: 14, color: "var(--olive-gray)" }}>
          {t("pages.brand.local.saved")}
        </p>
      )}

      <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
        <div className="field">
          <label className="field__label" htmlFor="local-business-type">
            {t("pages.brand.local.businessType")}
          </label>
          <input
            id="local-business-type"
            className="input"
            value={profile.business_type}
            onChange={(e) => updateField("business_type", e.target.value)}
          />
        </div>

        <div style={{ display: "grid", gap: 16, gridTemplateColumns: "1fr 1fr" }}>
          <div className="field">
            <label className="field__label" htmlFor="local-street">
              {t("pages.brand.local.street")}
            </label>
            <input
              id="local-street"
              className="input"
              value={profile.street_address}
              onChange={(e) => updateField("street_address", e.target.value)}
            />
          </div>
          <div className="field">
            <label className="field__label" htmlFor="local-postal">
              {t("pages.brand.local.postal")}
            </label>
            <input
              id="local-postal"
              className="input"
              value={profile.postal_code}
              onChange={(e) => updateField("postal_code", e.target.value)}
            />
          </div>
          <div className="field">
            <label className="field__label" htmlFor="local-city">
              {t("pages.brand.local.city")}
            </label>
            <input
              id="local-city"
              className="input"
              value={profile.city}
              onChange={(e) => updateField("city", e.target.value)}
            />
          </div>
          <div className="field">
            <label className="field__label" htmlFor="local-country">
              {t("pages.brand.local.country")}
            </label>
            <input
              id="local-country"
              className="input"
              value={profile.country_code}
              onChange={(e) => updateField("country_code", e.target.value.toUpperCase())}
              maxLength={2}
            />
          </div>
          <div className="field">
            <label className="field__label" htmlFor="local-lat">
              {t("pages.brand.local.lat")}
            </label>
            <input
              id="local-lat"
              className="input"
              type="number"
              step="0.0001"
              value={profile.lat}
              onChange={(e) => updateField("lat", Number(e.target.value))}
            />
          </div>
          <div className="field">
            <label className="field__label" htmlFor="local-lon">
              {t("pages.brand.local.lon")}
            </label>
            <input
              id="local-lon"
              className="input"
              type="number"
              step="0.0001"
              value={profile.lon}
              onChange={(e) => updateField("lon", Number(e.target.value))}
            />
          </div>
        </div>

        <div className="field">
          <label className="field__label" htmlFor="local-timezone">
            {t("pages.brand.local.timezone")}
          </label>
          <input
            id="local-timezone"
            className="input"
            value={profile.timezone}
            onChange={(e) => updateField("timezone", e.target.value)}
          />
        </div>

        <div className="field">
          <span className="field__label">{t("pages.brand.local.languages")}</span>
          <div className="chip-group" role="group">
            {(["fi", "en"] as Lang[]).map((lang) => (
              <button
                key={lang}
                type="button"
                className={`chip ${profile.languages.includes(lang) ? "chip--active" : ""}`}
                onClick={() => toggleLang(lang)}
              >
                {lang.toUpperCase()}
              </button>
            ))}
          </div>
        </div>

        <div>
          <h3 style={{ margin: "8px 0 12px", fontSize: 17 }}>{t("pages.brand.local.hours")}</h3>
          <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
            {WEEKDAYS.map((day) => {
              const slots = profile.opening_hours[day];
              const closed = slots.length === 0;
              const slot = slots[0] ?? { opens: "11:00", closes: "22:00" };
              return (
                <div
                  key={day}
                  style={{
                    display: "flex",
                    flexWrap: "wrap",
                    gap: 10,
                    alignItems: "center",
                  }}
                >
                  <span style={{ width: 88, fontSize: 14 }}>{weekdayLabel[day]}</span>
                  <label style={{ display: "flex", gap: 6, alignItems: "center", fontSize: 13 }}>
                    <input
                      type="checkbox"
                      checked={closed}
                      onChange={(e) =>
                        setDaySlots(day, e.target.checked ? [] : [{ opens: "11:00", closes: "22:00" }])
                      }
                    />
                    {t("pages.brand.local.closed")}
                  </label>
                  {!closed && (
                    <>
                      <input
                        className="input"
                        style={{ width: 100 }}
                        value={slot.opens}
                        onChange={(e) => setDaySlots(day, [{ ...slot, opens: e.target.value }])}
                        aria-label={`${weekdayLabel[day]} opens`}
                      />
                      <span>—</span>
                      <input
                        className="input"
                        style={{ width: 100 }}
                        value={slot.closes}
                        onChange={(e) => setDaySlots(day, [{ ...slot, closes: e.target.value }])}
                        aria-label={`${weekdayLabel[day]} closes`}
                      />
                    </>
                  )}
                </div>
              );
            })}
          </div>
          <span className="field__hint">{t("pages.brand.local.hoursHint")}</span>
        </div>

        <div className="field">
          <label className="field__label" htmlFor="local-audience">
            {t("pages.brand.local.audience")}
          </label>
          <textarea
            id="local-audience"
            className="textarea"
            rows={3}
            value={audienceText}
            onChange={(e) => setAudienceText(e.target.value)}
            placeholder={t("pages.brand.local.audiencePh")}
          />
        </div>

        <div>
          <h3 style={{ margin: "8px 0 12px", fontSize: 17 }}>{t("pages.brand.local.voice")}</h3>
          <div style={{ display: "grid", gap: 12 }}>
            <div className="field">
              <label className="field__label" htmlFor="local-tone">
                {t("pages.brand.local.tone")}
              </label>
              <textarea
                id="local-tone"
                className="textarea"
                rows={2}
                value={toneText}
                onChange={(e) => setToneText(e.target.value)}
              />
            </div>
            <div className="field">
              <label className="field__label" htmlFor="local-do">
                {t("pages.brand.local.do")}
              </label>
              <textarea
                id="local-do"
                className="textarea"
                rows={2}
                value={doText}
                onChange={(e) => setDoText(e.target.value)}
              />
            </div>
            <div className="field">
              <label className="field__label" htmlFor="local-dont">
                {t("pages.brand.local.dont")}
              </label>
              <textarea
                id="local-dont"
                className="textarea"
                rows={2}
                value={dontText}
                onChange={(e) => setDontText(e.target.value)}
              />
            </div>
            <label style={{ display: "flex", gap: 8, alignItems: "center", fontSize: 14 }}>
              <input
                type="checkbox"
                checked={profile.brand_voice.emoji}
                onChange={(e) =>
                  setProfile((prev) => ({
                    ...prev,
                    brand_voice: { ...prev.brand_voice, emoji: e.target.checked },
                  }))
                }
              />
              {t("pages.brand.local.emoji")}
            </label>
          </div>
        </div>

        <div>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <h3 style={{ margin: "8px 0 12px", fontSize: 17 }}>{t("pages.brand.local.offerings")}</h3>
            <button type="button" className="btn btn--secondary btn--sm" onClick={addOffering}>
              {t("pages.brand.local.addOffering")}
            </button>
          </div>
          <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
            {profile.offerings.map((offering, index) => (
              <div
                key={`${index}-${offering.id}`}
                style={{
                  border: "1px solid var(--border-cream)",
                  borderRadius: 12,
                  padding: 16,
                  display: "flex",
                  flexDirection: "column",
                  gap: 12,
                }}
              >
                <div style={{ display: "grid", gap: 12, gridTemplateColumns: "1fr 1fr" }}>
                  <div className="field">
                    <label className="field__label">{t("pages.brand.local.offeringId")}</label>
                    <input
                      className="input"
                      value={offering.id}
                      onChange={(e) =>
                        updateOffering(index, {
                          id: e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, ""),
                        })
                      }
                      placeholder="pho-bo"
                    />
                  </div>
                  <div className="field">
                    <label className="field__label">{t("pages.brand.local.offeringName")}</label>
                    <input
                      className="input"
                      value={offering.name}
                      onChange={(e) => updateOffering(index, { name: e.target.value })}
                    />
                  </div>
                  <div className="field">
                    <label className="field__label">{t("pages.brand.local.category")}</label>
                    <input
                      className="input"
                      value={offering.category}
                      onChange={(e) => updateOffering(index, { category: e.target.value })}
                    />
                  </div>
                  <div className="field">
                    <label className="field__label">{t("pages.brand.local.price")}</label>
                    <input
                      className="input"
                      type="number"
                      min={0}
                      step={0.1}
                      value={offering.price_eur}
                      onChange={(e) => updateOffering(index, { price_eur: Number(e.target.value) })}
                    />
                  </div>
                </div>

                <div className="field">
                  <span className="field__label">{t("pages.brand.local.tags")}</span>
                  <div className="chip-group">
                    {TAG_OPTIONS.map((tag) => (
                      <button
                        key={tag}
                        type="button"
                        className={`chip ${offering.tags.includes(tag) ? "chip--active" : ""}`}
                        onClick={() => toggleTag(index, tag)}
                      >
                        {tag}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="field">
                  <label className="field__label">{t("pages.brand.local.photoSource")}</label>
                  <input
                    className="input"
                    value={offering.photo_source_url ?? ""}
                    onChange={(e) =>
                      updateOffering(index, {
                        photo_source_url: e.target.value.trim() ? e.target.value.trim() : null,
                      })
                    }
                    placeholder="https://"
                  />
                  <span className="field__hint">{t("pages.brand.local.photoSourceHint")}</span>
                </div>

                <div style={{ display: "flex", gap: 12, flexWrap: "wrap", alignItems: "center" }}>
                  <label className="btn btn--secondary btn--sm" style={{ cursor: "pointer" }}>
                    {uploadingId === offering.id
                      ? t("pages.brand.local.uploading")
                      : t("pages.brand.local.uploadPhoto")}
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      hidden
                      onChange={(e) => {
                        const file = e.target.files?.[0] ?? null;
                        void onUploadPhoto(index, file);
                        e.target.value = "";
                      }}
                    />
                  </label>
                  {offering.photo_path && (
                    <span style={{ fontSize: 13, color: "var(--olive-gray)" }}>
                      {t("pages.brand.local.photoSaved")}: {offering.photo_path}
                    </span>
                  )}
                  {profile.offerings.length > 1 && (
                    <button
                      type="button"
                      className="btn btn--ghost btn--sm"
                      onClick={() => removeOffering(index)}
                    >
                      {t("pages.brand.local.removeOffering")}
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      <div
        style={{
          marginTop: 28,
          paddingTop: 20,
          borderTop: "1px solid var(--border-cream)",
          display: "flex",
          gap: 12,
          justifyContent: "flex-end",
        }}
      >
        <button type="button" className="btn btn--primary" disabled={saving} onClick={() => void onSave()}>
          {saving ? t("pages.brand.local.saving") : t("pages.brand.local.save")}
        </button>
      </div>
    </div>
  );
}
