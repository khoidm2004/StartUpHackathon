# Design — spa-ui-redesign

## Routes and sidebar

| Path | Page | Sidebar | Change |
|------|------|---------|--------|
| `/dashboard` | `DashboardPage` | Dashboard | Rewritten: Tampere-only picker + `IdeasBoard` (ready-made + evergreen, Scan now) |
| `/generator` | `ContentGeneratorPage` | Content Generator | Adds `IdeasBoard` (requested, form always open) above the existing free-form generator |
| `/brand` | `BrandProfilePage` | Brand Profile | Code unchanged; subtitle and local-profile lead copy updated |
| `/multilingual` | `MultilingualPage` | Multilingual | Unchanged |
| `/settings` | `SettingsPage` | Settings | Unchanged |
| `/ideas` | — | removed | Route deleted; the existing `*` route redirects to `/dashboard` |

## Component moves

```
src/pages/IdeasPage.tsx  --git mv-->  src/components/IdeasBoard.tsx
  export function IdeasPage()   ->   export function IdeasBoard(props)
```

`IdeasBoard` props:

| Prop | Type | Dashboard | Content Generator |
|------|------|-----------|-------------------|
| `origins` | `Origin[]` | `["ready_made", "evergreen"]` | `["requested"]` |
| `titleKey` | `string` | `pages.dashboard.readyTitle` | `pages.generator.requestedTitle` |
| `emptyKey` | `string` | `pages.dashboard.readyEmpty` | `pages.generator.requestedEmpty` |
| `showScan` | `boolean` (default `false`) | `true` | — |
| `showRequest` | `boolean` (default `false`) | — | `true` |

Inside the board nothing else changes: `IdeaCard`, company picker, health chip, status tabs, grouping by Format and the 10 s polling stay. The only new logic is `scoped = ideas.filter(i => origins.includes(i.origin))`, used for the tabs, the groups and the polling check.

`origins` arrays are module-level constants in each page so their identity is stable for `useMemo`.

## API calls (unchanged modules)

| Screen | Calls (`src/lib/localContentApi.ts` unless noted) |
|--------|------|
| Dashboard | `fetchIdeas(companyId, true)`, `fetchLatestScan`, `fetchGeneratorHealth`, `runScan`, `reviewIdea`, `retryAsset`; companies from `useCompanyStore` (Supabase anon) |
| Content Generator | same list minus `runScan`/`fetchLatestScan` use in UI (the board still calls `fetchLatestScan` in `refresh`; harmless), plus `fetchSignals` + `requestIdea` (via `RequestIdeaForm`), plus `requestGenerateContent` (`generateContentApi.ts`) for free-form copy |
| Brand Profile | `fetchProfile`, `saveProfile`, `uploadOfferingPhoto` (via `LocalProfileForm`) |

Removed from the SPA: `GET /api/topics/city/:city` (`src/lib/topicsApi.ts`, `src/types/topics.ts`) and `GET /api/suggestion` (`fetchSuggestion` in `generateContentApi.ts`). No backend endpoint is removed.

## Origin rule
`ready_made` + `evergreen` → Dashboard. `requested` → Content Generator. Reason in requirements.md "Evergreen decision".
