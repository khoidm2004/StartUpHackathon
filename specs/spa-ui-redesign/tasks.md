# Tasks — spa-ui-redesign (2026-12-10)

> Read `requirements.md` and `design.md` first. Work on branch `main` (or a short-lived branch from it). SPA only.

## Context (verified 2026-12-10 on `main` @ 3001f30)
- Routes in `src/App.tsx:20-26`; `/ideas` route at `:22`, `IdeasPage` import at `:8`; catch-all `*` → `/dashboard` at `:26` already covers old `/ideas` links. Sidebar items array `src/components/layout/Sidebar.tsx:4-11` (`/ideas` at `:7`).
- `src/pages/IdeasPage.tsx` holds `IdeaCard` (`:57-391`) and the page (`:393-661`): company picker, health chip, scan summary, `RequestIdeaForm` toggle (`showRequest` state `:406`, button `:497-504`, form `:592-601`), status tabs, grouping by Format, 10 s polling (`:441-447`). Nothing filters by `origin`.
- Backend `GET /api/local/ideas` has no origin filter (only `include_expired`) → filter in the browser. `Origin = "ready_made" | "evergreen" | "requested"` in `src/types/localContent.ts:48`.
- `src/pages/DashboardPage.tsx` is only Helsinki/Tampere topics (`topicsApi`) + `fetchSuggestion`; those are its only users (`rg` verified). `tsconfig.json` has `noUnusedLocals`/`noUnusedParameters` → leftover imports break the build.
- `npm run build` (= `tsc -b && vite build`) passes on the baseline. It rewrites the tracked `tsconfig.tsbuildinfo`; restore it with `git checkout -- tsconfig.tsbuildinfo` before committing. No test runner exists.

---

- [x] 1. Turn `IdeasPage` into a reusable `IdeasBoard`
  - Do:
    1. `git mv src/pages/IdeasPage.tsx src/components/IdeasBoard.tsx`
    2. Line 3: `import { RequestIdeaForm } from "./RequestIdeaForm";` (other `../lib`, `../stores`, `../types` imports stay valid).
    3. Add `Origin` to the `import type { … } from "../types/localContent";` list.
    4. Replace `export function IdeasPage() {` with:
       ```tsx
       type IdeasBoardProps = {
         origins: Origin[];
         titleKey: string;
         emptyKey: string;
         showScan?: boolean;
         showRequest?: boolean;
       };

       export function IdeasBoard({
         origins,
         titleKey,
         emptyKey,
         showScan = false,
         showRequest = false,
       }: IdeasBoardProps) {
       ```
    5. Delete `const [showRequest, setShowRequest] = useState(false);`.
    6. Right after the `useState` declarations add:
       ```tsx
       const scoped = useMemo(
         () => ideas.filter((i) => origins.includes(i.origin)),
         [ideas, origins],
       );
       ```
    7. Polling effect: `hasPendingAssets(ideas)` → `hasPendingAssets(scoped)`; deps `[companyId, ideas, refresh]` → `[companyId, scoped, refresh]`.
    8. `filtered` memo: `? ideas : ideas.filter(...)` → `? scoped : scoped.filter(...)`; deps `[ideas, statusTab]` → `[scoped, statusTab]`.
    9. Return JSX: remove the outer `<>…</>` fragment and the whole `<div className="page__header">…</div>` block (title, subtitle, Scan now and Request idea buttons). The existing `<div style={{ display: "flex", flexDirection: "column", gap: 20, maxWidth: 960 }}>` becomes the root element. Make this its first child:
       ```tsx
       <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
         <h2 style={{ fontFamily: "var(--font-serif)", fontSize: 24, margin: 0 }}>{t(titleKey)}</h2>
         {showScan && (
           <button
             type="button"
             className="btn btn--secondary"
             disabled={!companyId || scanning}
             onClick={() => void onScan()}
           >
             {scanning ? t("pages.ideas.scanning") : t("pages.ideas.scanNow")}
           </button>
         )}
       </div>
       ```
    10. In the status card: change `{scan && (` → `{showScan && scan && (` for both the "last scan" `<span>` and the events-per-page/warnings `<div>`. The company picker and health chip stay for both screens.
    11. Request form block becomes:
        ```tsx
        {showRequest && companyId && (
          <RequestIdeaForm
            companyId={companyId}
            onCreated={(idea) => {
              upsertIdea(idea);
              setStatusTab("proposed");
            }}
          />
        )}
        ```
    12. Empty state: `t("pages.ideas.empty")` → `t(emptyKey)`.
  - Keep unchanged: `IdeaCard`, helpers, `refresh`, `onScan`, `upsertIdea`, error handling, tabs, grouping.
  - Done when: file compiles (checked in task 6); `rg -n "IdeasPage|setShowRequest|pages.ideas.(title|subtitle|requestIdea|empty)\b" src` returns only `src/App.tsx` (fixed in task 4).
  - Requirements: R2.3, R2.4, R2.5, R2.6, R2.7, R3.1, R3.2, R3.3, R3.5

- [x] 2. Rewrite `src/pages/DashboardPage.tsx` (replace the whole file)
  ```tsx
  import { useId } from "react";
  import { Link } from "react-router-dom";
  import { useTranslation } from "react-i18next";
  import { IdeasBoard } from "../components/IdeasBoard";
  import type { Origin } from "../types/localContent";

  // Evergreen Ideas fill the daily ready-made slots on quiet days.
  const DAILY_ORIGINS: Origin[] = ["ready_made", "evergreen"];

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

        <IdeasBoard
          origins={DAILY_ORIGINS}
          titleKey="pages.dashboard.readyTitle"
          emptyKey="pages.dashboard.readyEmpty"
          showScan
        />
      </>
    );
  }
  ```
  - Done when: the file contains no `topicsApi`, `fetchSuggestion`, `helsinki`.
  - Requirements: R2.1, R2.2, R2.3, R2.5, R2.7

- [x] 3. Add the requested board to `src/pages/ContentGeneratorPage.tsx`
  - Imports (after the existing imports, keep them sorted as they are): `import { IdeasBoard } from "../components/IdeasBoard";` and `import type { Origin } from "../types/localContent";`.
  - After the `SUGGESTION_KEYS` constant (ends `:18`) add: `const REQUESTED_ORIGINS: Origin[] = ["requested"];`
  - Between the closing `</div>` of `page__header` (`:102`) and `<div className="grid-2" …>` (`:104`) insert:
    ```tsx
    <div style={{ marginBottom: 32 }}>
      <IdeasBoard
        origins={REQUESTED_ORIGINS}
        titleKey="pages.generator.requestedTitle"
        emptyKey="pages.generator.requestedEmpty"
        showRequest
      />
    </div>
    ```
  - Do not change anything else in the file (free-form generator stays as is).
  - Requirements: R3.1, R3.2, R3.3, R3.4, R3.5

- [x] 4. Routes, sidebar, dead code
  - `src/App.tsx`: delete line 8 (`import { IdeasPage } …`) and line 22 (`<Route path="/ideas" …/>`). Keep the `*` route.
  - `src/components/layout/Sidebar.tsx`: delete line 7 (`{ to: "/ideas", key: "ideas", icon: "✦" },`).
  - Delete files `src/lib/topicsApi.ts` and `src/types/topics.ts`.
  - `src/lib/generateContentApi.ts`: delete lines 154–176 (blank line, `export type SuggestionResult`, `export async function fetchSuggestion`). File must end after `requestGenerateContent`'s closing `}` with one newline.
  - Done when: `rg -n "topicsApi|types/topics|fetchSuggestion|SuggestionResult|IdeasPage" src` returns nothing.
  - Requirements: R1.1, R1.2, R1.3, R2.2

- [x] 5. i18n — `src/locales/en.json` and `src/locales/fi.json` (same keys in both)
  - `nav`: delete `"ideas"`.
  - `pages.dashboard`: keep `title`, `newContent`, `cityLabel`; `cities` becomes `{ "tampere": "Tampere" }` (delete `helsinki`). Delete `engagement`, `reach`, `conversion`, `suggestionBasedOn`, `topicsLoading`, `topicsError`, `topicsEmpty`, `cardHottestTopic`, `cardLongestStreak`, `cardSuggestion`, `streakValue`, `streakSubtitle`, `continueFlow`, `continueDesc`, `openGenerator`, `reviewBrand`, `trendingTitle`, `trendingOverline`, `trendingSubtitle`, `trendingFootnote`, `trendingChartAria`. Set/add:
    - `subtitle` — en: `Today's ready-made local content: briefs, posts and videos tied to what's happening in Tampere, ready to review and post.` · fi: `Päivän valmiit paikalliset sisällöt: briefit, julkaisut ja videot Tampereen tapahtumiin kytkettynä, valmiina tarkistettaviksi ja julkaistaviksi.`
    - `readyTitle` — en: `Ready-made content` · fi: `Valmiit sisällöt`
    - `readyEmpty` — en: `No ready-made content in this tab yet. Run Scan now to prepare today's ideas.` · fi: `Tässä välilehdessä ei ole vielä valmiita sisältöjä. Valmistele päivän ideat valitsemalla Skannaa nyt.`
  - `pages.generator`: set/add:
    - `subtitle` — en: `Make content on request: ask for a local brief, post or video, or draft free-form copy in English and Finnish.` · fi: `Luo sisältöä pyynnöstä: pyydä paikallinen brief, julkaisu tai video, tai luonnostele vapaata tekstiä englanniksi ja suomeksi.`
    - `requestedTitle` — en: `Your requested content` · fi: `Pyytämäsi sisällöt`
    - `requestedEmpty` — en: `No requested content in this tab yet. Use the form above to request a brief, post or video.` · fi: `Tässä välilehdessä ei ole vielä pyydettyjä sisältöjä. Pyydä brief, julkaisu tai video yllä olevalla lomakkeella.`
  - `pages.brand`: set:
    - `subtitle` — en: `Your company identity and the local business profile (location, hours, menu and brand voice) that every idea is built from.` · fi: `Yrityksesi tunnistetiedot ja paikallinen yritysprofiili (sijainti, aukioloajat, ruokalista ja brändiääni), joista jokainen idea rakennetaan.`
    - `local.lead` — en: `Location, hours, menu offerings and brand voice used for ready-made and requested content.` · fi: `Sijainti, aukioloajat, tarjoamat ja brändiääni, joita käytetään valmiissa ja pyydetyissä sisällöissä.`
  - `pages.ideas`: delete `title`, `subtitle`, `requestIdea`, `empty`. Keep every other `pages.ideas.*` key (the board and `RequestIdeaForm` still use them).
  - Keep 2-space indentation and valid JSON (no trailing commas).
  - Done when: the parity check in Verify prints `OK`.
  - Requirements: R4.2, R5.1, R5.2

- [x] 6. Verify (run all; fix until they pass)
  - See **Verify** below. Then `git checkout -- tsconfig.tsbuildinfo`.
  - Requirements: all

## Must not
- Touch the `backend` / `feat/local-content-backend` branches, `/api/local/*` contracts, `src/lib/localContentApi.ts`, `src/types/localContent.ts`, `src/components/RequestIdeaForm.tsx`, `src/components/LocalProfileForm.tsx`, `BrandProfilePage.tsx` code, Multilingual/Settings pages, Onboarding, CSS.
- Copy-paste `IdeaCard` or the board into two pages, or rewrite the pipeline UI — move and parameterise it (task 1).
- Add an `origin` query param to `fetchIdeas` (the backend ignores it).
- Pass inline array literals as `origins` (new identity every render → `useMemo` recomputes and the polling effect restarts each render); use the module-level constants.
- Drop `include_expired=true` from `fetchIdeas` (the Expired tab needs it).
- Add new dependencies, env vars or secrets.
- Commit `tsconfig.tsbuildinfo` churn or `dist/`.

## Verify
```bash
cd /Users/dominhkhoi/Project/GEO
npm run build
python3 - <<'EOF'
import json
def keys(d, p=""):
    out = set()
    for k, v in d.items():
        out |= keys(v, f"{p}{k}.") if isinstance(v, dict) else {p + k}
    return out
en = keys(json.load(open("src/locales/en.json")))
fi = keys(json.load(open("src/locales/fi.json")))
print("OK" if en == fi else f"MISMATCH en-only={sorted(en-fi)} fi-only={sorted(fi-en)}")
EOF
rg -n "topicsApi|fetchSuggestion|IdeasPage|\"/ideas\"|cities\.helsinki|pages\.dashboard\.(topics|trending|card|streak)" src
rg -no "t\(\"pages\.(dashboard|generator|ideas|brand)\.[A-Za-z.]+\"" src --glob '*.tsx' | sed 's/.*t("//;s/"$//' | sort -u > /tmp/used.txt && python3 -c "
import json
d=json.load(open('src/locales/en.json'))
def get(k):
    cur=d
    for p in k.split('.'):
        if not isinstance(cur,dict) or p not in cur: return None
        cur=cur[p]
    return cur
missing=[k for k in open('/tmp/used.txt').read().split() if get(k) is None]
print('KEYS OK' if not missing else f'MISSING {missing}')"
git checkout -- tsconfig.tsbuildinfo
```
Passing looks like: build ends with `✓ built in …` and no TypeScript errors; parity prints `OK`; the first `rg` prints nothing; the key check prints `KEYS OK` (literal keys only; `titleKey`/`emptyKey` values were added in task 5).

Optional manual smoke (needs `.env` with `VITE_API_BASE_URL` and Supabase anon vars, already present locally): `npm run dev`, then
- `/dashboard`: City shows only Tampere; "Ready-made content" with Scan now; cards show only Ready-made/Evergreen chips; no topics cards.
- `/generator`: request form visible; submitting adds a "Requested" card under "Your requested content"; free-form generator still below.
- `/brand`: identity card + Local content profile load for Phở Tampere.
- `/ideas` → lands on `/dashboard`; sidebar has no Local ideas; toggle FI/EN and spot-check the new strings.

## Defaults decided (do not stop for these)
- Evergreen is shown on the Dashboard (requirements.md "Evergreen decision").
- Multilingual and Settings stay in the sidebar unchanged.
- Board order on Content Generator: requested board first, free-form generator below.
- If a line number above is off by a few lines, match on the quoted code instead; stop and report only if the quoted code is missing.
