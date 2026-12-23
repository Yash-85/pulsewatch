# PulseWatch — Design System & UI Specification

> **Source Project:** Stitch — *PulseWatch API Monitoring Dashboard* (`projects/17123149093850372553`)
> **Design System Asset:** *PulseWatch - Design System* (`assets/canvas_node_node_2739314170193805226`)
> **System Name:** `PulseWatch — Observability Dark`
> **Inspected Screens (3 Desktop Screens + Design System):**
> 1. **System Overview** (`node_14438071804446605919`, `1280 × 1125`)
> 2. **Monitor Detail & Analytics** (`node_7264716838596715154`, `1280 × 1121`)
> 3. **Public Status Page** (`node_6957794766138032338`, `1280 × 1330`)

---

## 1. Overview & Aesthetic Direction

PulseWatch is a developer-first API uptime, performance, and incident monitoring platform inspired by **Linear**, **Vercel**, and **Better Stack**.

- **Dark-mode only** (`<html lang="en" class="dark">`), built for rapid visual scanning and high-contrast legibility.
- **Restrained surfaces:** Deep obsidian canvas (`#0B0F19`) recedes behind slate cards (`#111827`) and muted chrome (`#0F1523`), bounded by crisp `1px` hairline borders (`#1F2937`).
- **Focused color signaling:** Electric indigo (`#4F46E5` / `#6366F1`) owns primary actions, focus states, and active navigation. Emerald (`#10B981`), amber (`#F59E0B`), and rose (`#EF4444`) are reserved strictly for operational status and telemetry.
- **Brand Mark:** `monitor_heart` (Material Symbols Outlined, `16px`) inside a `32px × 32px` container (`rounded` `8px`, `bg-electric-indigo-surface`, `1px` `electric-indigo` at 40% opacity, subtle indigo glow) beside the wordmark `PulseWatch` (`title-lg`, `tracking-tight`) and optional `v2.4` monospace pill.
- **Text Selection:** `selection:bg-electric-indigo-surface` (`#1E1B4B`) with `selection:text-on-surface` (`#F9FAFB`).

---

## 2. Color Palette

### 2.1 Core Surface, Text & Border Tokens

| Token | Hex | Role & Usage |
| :--- | :--- | :--- |
| `background` | `#0B0F19` | Root application canvas / page background |
| `on-background` | `#F9FAFB` | Default body text on canvas |
| `surface-muted` | `#0F1523` | Top header bars, table `<thead>`, segmented tab tracks, workspace switcher, quota card, timeline event cards, neutral HTTP method badges, chart legend pills |
| `surface` | `#111827` | Left sidebar, KPI/chart/content cards, table containers, secondary buttons, search inputs |
| `surface-elevated` | `#161F30` | Row/nav/button hover fills, active tab/range pill, floating chart tooltips |
| `on-surface` | `#F9FAFB` | Primary headings, metric figures, active labels, endpoint names |
| `on-surface-muted` | `#9CA3AF` | Secondary labels, inactive nav links, table headers, URLs, descriptions, inactive tabs |
| `on-surface-subtle` | `#848B98` | Tertiary metadata, timestamps (`12s ago`), chart axis ticks, placeholder text, footer attribution |
| `border` | `#1F2937` | Default `1px` hairline borders, section/row dividers, timeline rail, SVG chart gridlines |
| `border-strong` | `#374151` | Hover borders on outline buttons & interactive cards, chart crosshair line, neutral floating tooltip border |

### 2.2 Brand & Telemetry Accent Tokens

| Token | Hex | Role & Usage |
| :--- | :--- | :--- |
| `primary` | `#4F46E5` | Primary CTA background, active sidebar navigation item fill |
| `on-primary` | `#FFFFFF` | Text & icons on `primary` fill (`text-on-primary/80` for secondary count badge in active nav) |
| `electric-indigo` | `#6366F1` | Primary CTA hover fill, focus rings, logo icon, quota progress bar fill, KPI sparkline stroke, P50 latency line/area |
| `electric-indigo-surface` | `#1E1B4B` | Logo badge fill, user initials avatar fill, emphasized HTTP method badge (`POST` on detail header), text selection background |
| `cyan-accent` | `#06B6D4` | P95 latency series stroke/area fill, legend dot, tooltip readout |

### 2.3 Semantic Status Tokens

| Token | Hex | Role & Usage |
| :--- | :--- | :--- |
| `status-up` | `#10B981` | Operational / `UP` / `200 OK` / `Recovered` / `Resolved` text, dots, bars, hero check icon |
| `status-up-surface` | `#052E23` | Tinted background for operational pills, positive deltas, hero icon ring |
| `status-degraded` | `#F59E0B` | `DEGRADED` status indicators, latency spike sparkline bars, P99 dashed chart line (`opacity: 0.75`) |
| `status-degraded-surface` | `#291402` | Tinted background for degraded status pills |
| `status-down` | `#EF4444` | `DOWN` / `502` / `504` / `Outage` / `Investigating` text, dots, chart timeout spike marker & X-axis highlight |
| `status-down-surface` | `#2A0A0E` | Tinted background for error pills, incident card badge, numeric incident counter, down table row highlight |

### 2.4 Opacity & Gradient Modifiers Observed Across Screens

| Usage | Value |
| :--- | :--- |
| Standard semantic badge border | `border-status-up/30`, `border-status-degraded/30`, `border-status-down/30` |
| Emphasized badge / icon / hero border | `border-status-up/40`, `border-status-down/40`, `border-electric-indigo/40` |
| Alert KPI card & spike tooltip border | `border-status-down/50` |
| Down/error table row highlight | `bg-status-down-surface/60` (hover: `bg-status-down-surface`) |
| Active nav item counter text | `text-on-primary/80` |
| P50 area gradient (`#6366F1`) | `stop-opacity: 0.32 → 0` (System Overview), `0.35 → 0` (KPI sparkline & Monitor Detail) |
| P95 area gradient (`#06B6D4`) | `stop-opacity: 0.22 → 0` (System Overview) |
| P99 dashed stroke (`#F59E0B`) | `opacity: 0.75` |
| Live dot ping ring (`#10B981`) | `opacity-75` with `animate-ping` |

---

## 3. Typography

### 3.1 Font Families

- **UI / Sans (`display`, `headline`, `title`, `body`, `label`):** `Inter`, `sans-serif` (weights loaded: `400`, `500`, `600`, `700`)
- **Telemetry / Monospace (`mono`):** `JetBrains Mono`, `monospace` (weights loaded: `400`, `500`, `600`)
- **Icons:** `Material Symbols Outlined` (`wght,FILL@100..700,0..1`, `display=block`)
  - Base utility CSS on icon spans: `display: inline-block; width: 1em; height: 1em; line-height: 1 !important; box-sizing: content-box; overflow: hidden; white-space: nowrap; direction: ltr; vertical-align: middle;`
  - Observed icon sizes: `text-title-md` (`14px`) in buttons/inputs/dropdown chevrons/inline arrows, `text-title-lg` (`16px`) in sidebar nav/logo/row overflow action, `text-headline-lg` (`24px`, `font-variation-settings: 'FILL' 1`) in Public Status hero banner.

### 3.2 Type Scale

| Token | Family | Size | Line Height | Letter Spacing | Weight | Primary Usage |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| `display-lg` | Inter | `36px` | `42px` | `-0.75px` | `700` | Hero display figures (desktop) |
| `display-lg-mobile` | Inter | `28px` | `34px` | `-0.5px` | `700` | Hero display figures (mobile) |
| `headline-lg` | Inter | `24px` | `30px` | `-0.4px` | `600` | Page titles (`<h1>`), KPI card numbers, Public Status hero title |
| `headline-md` | Inter | `20px` | `26px` | `-0.25px` | `600` | Secondary page/section headings |
| `title-lg` | Inter | `16px` | `22px` | `-0.1px` | `600` | Card/chart/table section headers, brand wordmark |
| `title-md` | Inter | `14px` | `20px` | `0px` | `600` | Monitor names, service titles, incident titles, user name |
| `body-md` | Inter | `14px` | `20px` | `0px` | `400` | General body copy, empty-state messages |
| `body-sm` | Inter | `13px` | `18px` | `0px` | `400` | Page subtitles, card descriptions, search input text, root-cause summaries, footer text |
| `label-lg` | Inter | `13px` | `18px` | `0px` | `500` | Primary/secondary buttons, sidebar nav labels, workspace switcher label |
| `label-md` | Inter | `12px` | `16px` | `0.1px` | `500` | KPI labels, table column headers, filter tabs, breadcrumbs, avatar initials |
| `label-sm` | Inter | `12px` | `14px` | `0.2px` | `500` | Quota label, status badges on Public Status page, tooltip row labels, incident tags |
| `mono-md` | JetBrains Mono | `13px` | `18px` | `0px` | `400` | Featured endpoint URL on Monitor Detail header |
| `mono-sm` | JetBrains Mono | `12px` | `16px` | `0px` | `500` | Table URLs, uptime %, latency values, timestamps, edge regions, date group headers, detail `UP` badge |
| `mono-xs` | JetBrains Mono | `12px` | `14px` | `0.2px` | `500` | Status pills (`UP`, `DOWN`, `DEGRADED`), HTTP methods (`GET`, `POST`), range pills, legend pills, deltas, relative times, numeric badges, version tag |

### 3.3 Typography Conventions & Screen Notes

- **Numeric alignment:** Apply `tabular-nums` to all metrics, percentages, latencies, counts, timestamps, and durations.
- **Voice & casing:**
  - Sentence case for page titles and descriptions (`All systems operational`, `No monitored endpoints match the current filter.`).
  - Title case for navigation items, card headers, and service names (`System Overview`, `Global Response Latency (ms)`, `Payment Gateway API`).
  - Uppercase monospace for HTTP methods (`GET`, `POST`) and dashboard status pills (`UP`, `DEGRADED`, `DOWN`).
  - Title-case sans (`label-sm`) for public-facing status pills (`Operational`, `Resolved`).
  - Compact relative timestamps (`6s ago`, `12s ago`, `14 seconds ago`, `6 days ago`) and explicit units (`ms`, `%`, `UTC`).
- **SVG chart axis ticks:** Rendered directly in `JetBrains Mono` at `11px` (`font-size="11"`), fill `#848B98` (or `#EF4444` to flag the spike time `11:42`).
- **KPI size note:** In *System Overview*, Card 1 carries `data-design-text-token="display-lg"` but applies the Tailwind class `text-headline-lg` (`24px`) so all four KPI cards share an identical `24px` baseline. Use `headline-lg` (`24px`) consistently across 4-column KPI rows (optionally pairing `font-mono` for numeric-only KPIs).

---

## 4. Layout & Spacing

### 4.1 Spacing Tokens (`4px` Base Unit)

| Token | Value | Typical Usage |
| :--- | :--- | :--- |
| `gutter-xs` | `4px` | Track inner padding (`p-1`), tight flex gaps (`gap-1`) |
| `gutter-sm` | `8px` | Icon-to-text gaps (`gap-2`), button spacing, bar/timeline gaps |
| `gutter-md` | `12px` | Header control groups (`gap-3`), table horizontal cell padding (`px-3`), stacked service cards |
| `gutter-lg` | `16px` | KPI grid gutters (`gap-4`), sidebar padding (`p-4`), compact KPI card padding (`p-4`), table `px-4` |
| `gutter-xl` | `24px` | Main content outer padding (`p-6`), major vertical section gaps (`gap-6`), chart/split-grid gutters, horizontal header padding (`px-6`) |
| `section` | `32px` | Public Status page vertical section rhythm (`gap-8`, `py-8`) |
| `sidebar-width` | `240px` | Fixed desktop left navigation sidebar (`lg:w-sidebar-width`) |

### 4.2 Shell Architectures

1. **Authenticated App Shell** (*System Overview*, *Monitor Detail & Analytics*):
   - Outer wrapper: `min-h-screen flex flex-col lg:flex-row bg-background`.
   - Sidebar (`<aside>`): `w-full lg:w-sidebar-width lg:min-h-screen shrink-0 bg-surface border-b lg:border-b-0 lg:border-r border-border p-4 flex flex-col justify-between gap-6`.
   - Main region: `flex-1 min-w-0 flex flex-col`.
   - Top header bar: `border-b border-border bg-surface-muted px-6 py-4 flex flex-col xl:flex-row xl:items-center xl:justify-between gap-4`.
   - Main workspace: `flex-1 p-6 flex flex-col gap-6`.
2. **Public Status Shell** (*Public Status Page*):
   - No sidebar; single centered column: `w-full max-w-4xl mx-auto px-6 py-8 flex-1 flex flex-col gap-8`.

### 4.3 Responsive Grid Patterns

- **KPI Summary Row:** `grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4 items-stretch` (all cards `h-full`).
- **Detail Logs / Timeline Split (60% / 40%):** `grid-cols-1 lg:grid-cols-5 gap-6 items-start`
  - Left column (Recent Health Checks table): `lg:col-span-3`
  - Right column (Incident Timeline): `lg:col-span-2`
- **Table Overflow:** Wrap every `<table>` in `w-full overflow-x-auto`. Keep status, method, metrics, sparklines, timestamps, and action columns `whitespace-nowrap`.

---

## 5. Border Styles, Radii, Elevation & Motion

### 5.1 Corner Radii

| Token | Value | Usage |
| :--- | :--- | :--- |
| `sm` | `6px` | HTTP method badges, delta pills, incident tags, active tab/range buttons, uptime sparkline bars, version badge |
| `DEFAULT` | `8px` | Buttons, search input, segmented pill/tab tracks, workspace switcher, logo container, quota box, timeline event cards, floating tooltips, chart placeholder |
| `md` | `12px` | Content cards, KPI cards, chart containers, table wrappers, Public Status hero banner |
| `lg` | `16px` | Reserved for larger modals/sheets |
| `full` | `9999px` | Status pills, numeric count badges, live dots, avatar circle, progress bar track & fill, hero icon circle, timeline nodes |

### 5.2 Border Styles

- **Hairlines:** `1px solid #1F2937` (`border border-border`) around all cards, sidebar edge (`border-r`), header bottom (`border-b`), table containers, inputs, and tab tracks.
- **Row dividers:** `divide-y divide-border` on `<tbody>`, `border-b border-border` on `<thead>` row, `border-t border-border` above sidebar footer & Public Status footer.
- **Hover / Emphasis:** `border-border-strong` (`#374151`) on secondary buttons, interactive cards, and neutral floating tooltips.
- **Semantic Borders:**
  - Alert KPI card & timeout spike tooltip: `border border-status-down/50`
  - Public Status hero banner & icon ring: `border border-status-up/40`
  - Status badges: `border` with `/30` opacity (default) or `/40` (emphasized)
- **Timeline Rail:** `border-l border-border` with `10px` circular dots carrying `border-2 border-surface` as a cutout ring.
- **SVG Chart Lines:**
  - Horizontal gridlines: `stroke="#1F2937" stroke-width="1" stroke-dasharray="4 4"` (baseline `y=195` solid)
  - P99 latency curve: `stroke="#F59E0B" stroke-width="1.5" stroke-dasharray="3 3" opacity="0.75"`
  - P95 latency curve: `stroke="#06B6D4" stroke-width="2" stroke-linecap="round"`
  - P50 / single-series latency curve: `stroke="#6366F1" stroke-width="2.25" stroke-linecap="round"`
  - KPI mini sparkline: `stroke="#6366F1" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"`
  - Active crosshair: `stroke="#374151" stroke-width="1" stroke-dasharray="3 3"`
  - Timeout spike marker: `stroke="#EF4444" stroke-width="1.5" stroke-dasharray="4 3"`
  - Data points: `r="4"`–`5"` with `stroke="#0B0F19" stroke-width="2"` cutout halo.

### 5.3 Elevation & Shadows

Depth relies on tonal stepping (`#0B0F19` → `#0F1523` → `#111827` → `#161F30`) rather than heavy shadows. Exceptions:
- **Floating chart tooltips:** `shadow-lg`
- **Brand logo ambient glow:** `shadow-[0_0_16px_rgba(99,102,241,0.35)]`
- **Public Status hero glow:** `shadow-[0_0_32px_rgba(16,185,129,0.08)]`

### 5.4 Motion & Focus States

| Token | Duration | Delay | Timing Function | Usage |
| :--- | :--- | :--- | :--- | :--- |
| `state-change` | `100ms` | `0ms` | `ease-out` | Hover/active color transitions on nav items, buttons, tabs, range pills, table rows |
| `surface-enter` | `180ms` | `0ms` | `cubic-bezier(0.2, 0, 0, 1)` | Popovers, dropdowns, floating surface entrances |
| Live pulse | Tailwind `animate-ping` | — | default | **Only** on active operational `badge-dot` — never decorative |

- **Focus rings:**
  - Buttons / workspace switcher: `focus:outline-none focus:ring-2 focus:ring-electric-indigo`
  - Links / logo: `focus:outline-none focus-visible:ring-2 focus-visible:ring-electric-indigo`
  - Search input: `focus:outline-none focus:border-electric-indigo focus:ring-1 focus:ring-electric-indigo`

---

## 6. Component Patterns

### 6.1 Canonical Design System Components

| Component | Variant ID | Anatomy & Styling |
| :--- | :--- | :--- |
| **Badge (Status)** | `badge-success` / `badge-warning` / `badge-error` | `inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full` + `border border-status-*/30` + `bg-status-*-surface text-status-*`. Leading `6px` (`w-1.5 h-1.5`) solid colored dot + `mono-xs` uppercase label (`UP`, `DEGRADED`, `DOWN`) or `label-sm` (`Operational`, `Resolved`). Detail header enlarges to `px-3 py-1`, `w-2 h-2` dot, `mono-sm`, `/40` border. |
| **Badge (Numeric)** | `badge-numeric` | `min-w-5 h-5 px-1.5 rounded-full bg-status-down-surface text-status-down border border-status-down/30 mono-xs tabular-nums`. Used on `Incidents` nav item (`1`). |
| **Badge (Live Dot)** | `badge-dot` | `relative inline-flex h-2.5 w-2.5` (or `h-2 w-2` in headers) with layered `animate-ping` emerald ring (`opacity-75`) over solid `#10B981` dot. |
| **Button (Primary)** | `button-primary` | `inline-flex items-center justify-center gap-2 px-4 py-2 rounded bg-primary hover:bg-electric-indigo text-on-primary label-lg transition-colors duration-state-change ease-state-change`. Disabled: `opacity-40 cursor-not-allowed`. |
| **Button (With Icon)** | `button-with-icon` | Same as primary with leading `14px` icon (`add`, `tune`); header compact variant uses `gap-1.5 px-3.5 py-1.5` (Overview) or `px-3.5 py-2` (Detail). |
| **Button (Secondary / Outline)** | `button-secondary` | *Observed in Monitor Detail & Public Status:* `inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded bg-surface hover:bg-surface-elevated border border-border hover:border-border-strong text-on-surface label-lg` (leading icon in `text-on-surface-muted`). Public Status Subscribe uses `gap-2 px-4 py-2`. |
| **Button (Icon)** | `button-icon` | `w-8 h-8 rounded text-on-surface-muted hover:text-on-surface hover:bg-surface-elevated` with `16px` icon (`more_horiz`). |
| **Card (Elevated)** | `card-elevated` | `bg-surface border border-border rounded-md p-5 flex flex-col justify-between gap-3` (compact 4-col variant uses `p-4 gap-2.5`). |
| **Card (Outlined / Alert)** | `card-outlined` | Same as `card-elevated` with `border-status-down/50` to flag active incidents. |
| **Card (Action)** | `card-action` | `bg-surface border border-border rounded-md p-5 flex flex-col gap-4` with header (`title-lg` + `body-sm`), muted preview region (`bg-surface-muted border border-border rounded`), and right-aligned footer button. |
| **Card (Interactive)** | `card-interactive` | Anchor card with `hover:bg-surface-elevated hover:border-border-strong transition-colors duration-state-change ease-state-change`. |
| **Table (Standard)** | `table-standard` | Wrapper `bg-surface border border-border rounded-md overflow-hidden`. `<thead>` row `border-b border-border bg-surface-muted`, header cells `py-3 px-3` (canonical `px-4`) with `label-md text-on-surface-muted`. `<tbody>` `divide-y divide-border`, rows `hover:bg-surface-elevated transition-colors duration-state-change`, cells `py-3.5 px-3` (or `py-3 px-3` dense log table). Numeric columns right-aligned (`text-right tabular-nums`). |
| **Tabs (Horizontal)** | `tabs-horizontal` | Track `inline-flex items-center p-1 rounded bg-surface-muted border border-border gap-1`. Active tab: `px-3 py-1 rounded-sm bg-surface-elevated text-on-surface border border-border label-md`. Inactive tab: `px-3 py-1 rounded-sm text-on-surface-muted hover:text-on-surface label-md`. Implements `role="tablist"` / `role="tab"` / `aria-selected` / roving `tabindex`. |

### 6.2 Screen-Specific Patterns

1. **Sidebar Navigation Shell** (*System Overview*, *Monitor Detail*)
   - Top logo row (`PulseWatch` + `v2.4` pill).
   - Workspace switcher button (`bg-surface-muted border-border rounded px-3 py-2`) showing an `8px` emerald dot, truncated label (`Production APIs`), and `unfold_more` icon.
   - Vertical `<nav>` (`gap-1`): 6 items (`Dashboard`, `Monitors` with muted count `12`, `Incidents` with `badge-numeric` `1`, `Status Pages`, `Alerts & Integrations`, `Settings`). Active item uses `bg-primary text-on-primary` (and `text-on-primary/80` for count); inactive items use `text-on-surface-muted hover:text-on-surface hover:bg-surface-elevated`.
   - Bottom pinned area (`pt-4 border-t border-border gap-4`):
     - Usage quota card (`p-3 rounded bg-surface-muted border border-border gap-2`): `label-sm` text (`Free Tier • 12/20 Monitors`) + `6px` (`h-1.5`) rounded-full track (`bg-border`) with `bg-electric-indigo` progress bar.
     - User profile row: `32px × 32px` circle avatar (`bg-electric-indigo-surface border-electric-indigo/40`, initials `AK`), name (`title-md`), email (`label-sm text-on-surface-subtle`).

2. **Top Workspace Header Variants**
   - **Overview Header:** `<h1>` (`headline-lg`) + live `badge-dot` + subtitle (`All systems operational • Auto-refresh 60s`). Right cluster: segmented time-range pill group (`24H` / `7D` / `30D`, `bg-surface` track, `mono-xs`), search input (`sm:w-56`, leading `search` icon `left-3`, `pl-9 pr-3 py-1.5`, `bg-surface border-border`), primary `+ Add Monitor` button.
   - **Detail Header:** Breadcrumb (`Monitors / Payment Gateway API` in `label-md`), title row (`headline-lg` + large `UP` badge), endpoint row (indigo-accented `POST` badge + `mono-md` URL). Right cluster: `Pause Monitor`, `Export CSV Report` (`button-secondary`), and `Edit Settings` (`button-with-icon`).

3. **Segmented Time-Range Pill Group**
   - Same visual anatomy as `tabs-horizontal`, except uses `role="group"` + `aria-pressed`, `mono-xs` labels, and `px-2.5 py-1`.
   - Variants: `24H / 7D / 30D` on `bg-surface` track (Overview header); `1H / 24H / 7D / 30D` on `bg-surface-muted` track (Detail chart header).

4. **HTTP Method Badge**
   - **Neutral (table):** `bg-surface-muted border border-border text-on-surface-muted px-2 py-0.5 rounded-sm mono-xs` (canonical sticker sheet uses `bg-surface-elevated`).
   - **Emphasized (detail header):** `bg-electric-indigo-surface border border-electric-indigo/40 text-on-surface px-2 py-0.5 rounded-sm mono-xs`.

5. **KPI Metric Cards (4-Column Strip)**
   - *System Overview:*
     - `Overall Uptime` + green delta pill (`+0.02% vs last week`, `bg-status-up-surface px-2 py-0.5 rounded-sm mono-xs`) + `99.94%`.
     - `Avg Response Time` + `P50 global` label + `142 ms` + `96×32` indigo gradient sparkline SVG.
     - `Active Monitors` + `100% Online` (`text-status-up mono-xs`) + `12 / 12`.
     - `Open Incidents` (`card-outlined`, `border-status-down/50`) + `Investigating` pill (`bg-status-down-surface border-status-down/30 text-status-down label-sm`) + `1` + `Webhook Relay`.
   - *Monitor Detail:*
     - `30-Day Uptime` (`SLA Met` emerald pill) + `99.98%`
     - `Average Latency` (`Global avg`) + `184 ms`
     - `P95 Latency` (`95th pct` in `text-cyan-accent`) + `312 ms`
     - `Last Incident` (`Resolved in 4m` neutral pill) + `6 days ago`

6. **Telemetry Area/Line Chart Card**
   - Card shell: `bg-surface border border-border rounded-md p-5 flex flex-col gap-4`.
   - Header: `title-lg` title + muted region tag (`6 edge regions`) or red incident pill (`1 timeout spike at 11:42 UTC`); right side holds interactive legend pills (`P50 · 142ms`, `P95 · 268ms`, `P99 · 412ms` in `bg-surface-muted border border-border rounded-sm px-2.5 py-1 mono-xs`) or range switcher.
   - Chart container: `relative w-full h-64 pt-2`, SVG `viewBox="0 0 960 220" preserveAspectRatio="none"`.
   - Floating tooltip (hidden on `xs`, visible `sm:flex`): `px-3 py-2.5 rounded bg-surface-elevated border border-border-strong shadow-lg` (or `border-status-down/50` for spike callout) containing UTC timestamp (`mono-xs`), HTTP status pill (`HTTP 200` / `504 Timeout`), and tabular latency readouts.

7. **Monitored Endpoints Table (8 Columns)** (*System Overview*)
   - Header with `title-lg` + live visible count (`5 endpoints`, `mono-xs text-on-surface-subtle`) + `tabs-horizontal` status filter (`All`, `Up`, `Degraded`, `Down`).
   - Columns: `Status` | `Monitor` (name `title-md` + URL `mono-sm`, optional inline error text `502 Bad Gateway` in `text-status-down mono-xs`) | `Method` | `24h Uptime` (right) | `Avg Latency` (right) | `24h History` (24-bar sparkline) | `Last Checked` (right) | `Actions` (icon button).
   - Down rows receive `bg-status-down-surface/60 hover:bg-status-down-surface` with red uptime and latency values.
   - Filtered empty state: `py-10 px-6 text-center body-md text-on-surface-muted`.

8. **Recent Health Checks Log Table (4 Columns)** (*Monitor Detail*)
   - Header: `Recent Health Checks` (`title-lg`) + `Every 30s` (`mono-xs text-on-surface-subtle`).
   - Columns: `Timestamp` (`13:31:18 UTC`, `mono-sm`) | `Status Code` (rounded-full pill: `200 OK` emerald / `504 Timeout` rose) | `Latency` (right, `mono-sm`) | `Region / Edge Node` (`Cloudflare BOM`, `mono-sm`).
   - Timeout/error rows use `bg-status-down-surface/60 hover:bg-status-down-surface`.

9. **Incident Timeline** (*Monitor Detail*)
   - Card shell: `bg-surface border border-border rounded-md p-5 flex flex-col gap-4` with header (`Incident Timeline` + `Last 30 days`).
   - Ordered list (`<ol>`): `relative border-l border-border ml-2.5 pl-5 flex flex-col gap-4`.
   - Timeline node per `<li>`: `w-2.5 h-2.5 rounded-full border-2 border-surface absolute -left-[26px] top-1.5` (`bg-status-up` for recovered/resolved, `bg-status-down` for outage).
   - Event card: `bg-surface-muted border border-border rounded p-3.5 flex flex-col gap-2` containing status tag (`Recovered` / `Outage` / `Resolved` in `px-2 py-0.5 rounded-sm mono-xs`), duration readout, incident title (`title-md`), and `Started:` / `Recovered:` lines (`mono-xs text-on-surface-muted`).

10. **Uptime History Spark Bars**
    - **Compact 24-Bar Variant** (*System Overview* table): `inline-flex items-end gap-0.5 h-4`. Each bar `w-1 rounded-sm`: `h-4 bg-status-up` (operational), `h-3 bg-status-degraded` (latency spike), `h-2 bg-status-down` (outage).
    - **Full-Width 90-Day Variant** (*Public Status Page*): `flex items-center gap-0.5 w-full h-7`. Each bar `flex-1 h-7 rounded-sm` colored `bg-status-up`, `bg-status-degraded`, or `bg-status-down`. Flanked below by `90 days ago` and `Today` (`mono-xs text-on-surface-subtle`).

11. **Public Status Hero Banner** (*Public Status Page*)
    - `bg-surface border border-status-up/40 rounded-md p-6 flex flex-col sm:flex-row sm:items-center gap-4 shadow-[0_0_32px_rgba(16,185,129,0.08)]`.
    - `48px × 48px` (`w-12 h-12`) circle (`bg-status-up-surface border border-status-up/40`) with filled `check_circle` (`text-headline-lg text-status-up`).
    - Heading `All Systems Operational` (`headline-lg`) + subtext `Last updated 14 seconds ago • Powered by PulseWatch` (`body-sm`, timestamp highlighted `font-mono tabular-nums text-on-surface`).

12. **Public Status Service & Past Incident Cards** (*Public Status Page*)
    - **Service Uptime Cards:** Stacked `gap-3`; each `bg-surface border border-border rounded-md p-5 flex flex-col gap-3` with title (`title-md`), uptime `%` (`mono-sm`), `Operational` pill, 90-day bar strip, and footer axis labels.
    - **Past Incidents:** Grouped under date headings (`December 17, 2026`, `mono-sm text-on-surface-muted`). Incident card `bg-surface border border-border rounded-md p-5 flex flex-col gap-2.5` with title (`title-md`), `Resolved` pill, root-cause narrative (`body-sm text-on-surface-muted`), and UTC time window (`03:14 UTC – 03:22 UTC • Duration: 8m`, `mono-xs text-on-surface-subtle tabular-nums`).
    - **Minimal Footer:** `pt-6 border-t border-border flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3` with attribution on left and `Open Main Dashboard →` link on right.

---

## 7. Implementation Reference Notes

- **Tailwind Token Summary:** All three screens use `darkMode: 'class'` with `@tailwindcss/forms` and container-queries plugins, extending `theme.colors`, `theme.borderRadius`, `theme.spacing`, `theme.fontFamily`, `theme.fontSize`, `theme.transitionDuration`, `theme.transitionDelay`, and `theme.transitionTimingFunction` using the exact token keys and values listed in Sections 2–5.
- **Inconsistency Found in Stitch Source:** `table-standard` and Row 5 of *System Overview* use `px-4` cell padding, while Rows 1–4 of *System Overview* and *Monitor Detail*'s health check log use `px-3`. Standardize on `px-4` for spacious tables and `px-3` for dense split-column tables when building components.
- **No Application Code Yet:** This file documents the extracted design system only; no application source files have been generated.
