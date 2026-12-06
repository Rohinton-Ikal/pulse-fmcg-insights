# PULSE · FMCG Intelligence: Interactive HTML Dashboard

A self-contained, offline interactive dashboard: one HTML file with Chart.js, the Inter font and Lucide icons inlined. *PULSE* is a working name for this independent portfolio project. It shows the six Stage 6 pages with filters for **month range, segment, country and approximate category**. It is built from the validated Stage 6 export tables and checked against the Stage 4 outputs before it is written.

![Executive overview, dark theme](../screenshots/dashboard_01_overview.png)

<details><summary>Light theme</summary>

![Executive overview, light theme](../screenshots/dashboard_01_overview_light.png)

</details>

## Build and open

The data files are not in Git, so first regenerate them with the pipeline (Stages 2–6). Then run, from the project root:

```bash
python dashboard/build_dashboard.py
```

Open `dashboard/build/fmcg_dashboard.html` in Chrome or Edge (double-click). No server or internet connection is needed.

Optional browser test (Node.js with Playwright): it sets filters and compares the numbers on screen with the Stage 4 outputs.

```bash
node dashboard/test_dashboard.js dashboard/build/fmcg_dashboard.html dashboard/build
```

## Pages

| Page | Content | Filters applied |
|---|---|---|
| 1. Executive overview | **Three evidence-based insights** (product concentration, repeat purchasing, market exposure), each with its figure, interpretation and caveat; then headline figures, returns as a separate KPI, monthly gross (Dec 2011 partial, grey), segment split and a labelled Sensitivity table | Insights: none (full period, checked against Stage 4 at build time). Rest: all (Sensitivity: none) |
| 2. Products | Product ranking (Pareto) curve and ABC classes (full period); top 10 products; approximate categories | Top 10: segment and category. Categories: month, segment, country |
| 3. Customers | Registered customers only. Leads with the repeat-purchase finding, then retention by first-purchase month; orders-per-customer bands and recency/frequency/spend groups as supporting detail | KPIs: month and country. Snapshots: none |
| 4. Segments | With vs without CustomerID: size, order value, basket shape, returns; same-product price comparison (Stage 4 Q11); category mix | Month, country, category (segment filter locked) |
| 5. Countries | UK vs international by segment; full-width country contribution table (share of gross, share of orders, average and median order, registered customers, small-sample flags), sortable by mouse or keyboard | All |
| 6. Demand patterns & forecast model evaluation | **How the models were evaluated** (windows, no look-ahead, benchmark, metrics, limits); weekly sales with short or incomplete weeks marked; weekday; Christmas-themed build-up (2011 only); demand classes; one-week-ahead hold-out tests, accuracy and bias | Own selectors only |

## Reporting rules built in

- **Segments:** "With CustomerID" and "Without CustomerID" are defined only by whether the invoice carries a CustomerID. **Neither segment is a channel.**
- **Returns** appear only as their own KPI. They are never deducted from demand figures.
- **December 2011 is partial** (1–9 Dec) and is drawn grey.
- **Categories are approximate** (keyword-derived) and labelled as such.
- **One observed season (2011):** no seasonality claims and no forward forecasts. Page 6 shows hold-out tests of recorded sales only.
- **Medians and averages need whole orders.** With a category filter, orders are "orders containing the category", and average and median order value show "–".

## Design (v4)

- **Status:** the new shell (brand, page titles, icon tabs, collapsible filters with removable chips, light and dark themes) applies to all pages. The **Executive Overview** is fully redesigned: insight cards, KPI cards with monthly sparklines and definitions, a separate returns panel, and an area chart. The other five pages keep their earlier layouts inside the new shell; their redesign is the next step.
- **Themes:** follows the system light or dark setting by default; the button at the top right cycles System, Light and Dark (remembered in the browser).
- **Colours:** series colours were checked with a colour-blind and contrast validator on each theme's card colour:

  | Role | Dark theme | Light theme |
  |---|---|---|
  | Surfaces (background / card) | `#111214` / `#18191C` (neutral graphite) | `#F1F5F9` / `#FFFFFF` |
| With CustomerID | `#2B9FE0` | `#0284C7` |
  | Without CustomerID | `#C98500` | `#D97706` |
  | All (where shown) | `#0FA37C` | `#0F8F6C` |
  | Interface accent | `#38BDF8` | `#0369A1` |
  | Returns only | `#FB7185` | `#E11D48` |
| Neutral bars (non-highlighted) | `#A1A1AA` | `#64748B` |

- **Honest visuals:** KPI cards show label, figure, definition and (when unfiltered) a provenance tag; no sparklines and no up or down arrows, because there is no valid comparison period. Each chart gives the accent to the one thing its title names; the rest is neutral. Partial December 2011 is dashed and grey. When filters match no sales, an empty-state message replaces the charts.
- **Motion:** page fades and KPI count-up animations switch off when the system's reduce-motion setting is on.

## Polish pass (unslop)

The interface was polished with the [unslop](https://github.com/heydamir/unslop) skill by Damir Sokolovsky (CC BY 4.0) in polish mode:

- **Changes:** neutral graphite dark surfaces, a quiet accent, sentence-case labels, weights up to 600, icons in text colour at 1.5 stroke, spacing on a 4px grid, no full stops on one-line captions, 8px control radius instead of pills, monospace chart labels and meta, and a border step instead of a lift on hover.
- **Signature detail:** provenance tags (e.g. `Stage 4 · Q02`). They appear only beside figures that the build and browser tests reconcile with the Stage 4/5 outputs, and only when the displayed value is the reconciled one; under filters they hide.

## Accessibility

- **Keyboard:** the page tabs follow the WAI-ARIA tabs pattern (Left/Right arrows, Home, End), and the country table sorts with Enter or Space on a column header. Focus is always visible.
- **Screen readers:** every chart has a short summary (title, number of points, highest and lowest value) followed by a **complete data table** that is visually hidden but read by screen readers. No data points are truncated. Filter changes are announced through a live region, table headers are marked as column headers, and sorted columns report their sort direction.
- **Colour:** the palettes passed a colour-blind and contrast check in both themes. Segment colours are always paired with a legend or label, so meaning never depends on colour alone.
- The browser test checks keyboard navigation, keyboard sorting, and that the chart data tables contain the correct labels and values (see *Testing*). A manual screen-reader pass (NVDA or Narrator on Windows) is still recommended.

## Testing

`test_dashboard.js` runs 44 browser checks. Expected values come from the Stage 4/5 output files (via `build/reference.json`), never from the dashboard's own embedded data, so a dashboard calculation error cannot hide itself.

- **Figures:** headline KPIs under five filter combinations, customers, countries, the executive insights, country shares and the weekly data note.
- **Rendered charts (three-way check):** for all 15 charts, the Chart.js state actually drawn in the browser is checked against Stage 4/5. That covers labels and dataset values, plus geometry: every bar end and line point must sit where the chart's own drawn axis puts the reference value (within 1px), bars must start at zero, and every dataset must be visible. About 1,000 values and 1,200 geometry checks. Two sabotage tests prove the check can fail: a rendered value changed by 10%, and a bar moved 20px with unchanged data, must both be detected. The screen-reader tables (next line) form the third leg.
- **Chart data:** every row of each chart's screen-reader data table is compared with Stage 4/5. That covers monthly gross (Q02), the segment split (Q01), categories (Q07), order-frequency bands (Q09), recency/frequency/spend groups (Q10), markets (Q08), all 54 weekly totals, the hold-out forecast values and the bias values (Stage 5).
- **Non-vacuity:** the same comparison is re-run with one reference value off by 1p and must fail.
- **Forecast integrity:** which methods beat naive, and every benchmark row's "beats naive on n of 3", are compared with Stage 5's `demand_accuracy_gbp`.
- **Theme:** run with the operating system emulated as light and as dark (results never depend on the machine's own setting); the toggle cycle uses exact background colours; the choice persists after reload.
- **Interaction and layout:** keyboard tabs and sorting, filter chips, the empty state, animated values settling exactly, phone width (no sideways scrolling) and no console errors.

## Data and privacy

- `dashboard/build/` is **git-ignored**. The built HTML embeds pre-aggregated data derived from the dataset: 19,770 order totals, a month × segment × country × category summary, and customer-month-country order counts keyed by a sequential pseudonymous customer key. The key is not a CustomerID, but it does link a customer's activity across months and countries; treat the generated HTML as sensitive derived data.
- The built HTML contains **no sales lines and no CustomerIDs**.
- Commit the code and screenshots only. Do not publish the generated HTML or `reference.json` unless you have reviewed the data-governance implications and explicitly intend to share the derived customer-level aggregates.

## Files

| File | Purpose |
|---|---|
| `build_dashboard.py` | Pre-aggregates the export tables, runs reconciliation checks, writes `build/fmcg_dashboard.html` |
| `template.html` | Page layout, filters and charts (Chart.js) |
| `test_dashboard.js` | Browser test (44 checks) against independent Stage 4/5 reference outputs |
| `package.json`, `package-lock.json`, `.nvmrc` | Pinned test environment: Playwright 1.63.0 (lockfile with integrity hashes), Node 22 |
| `vendor/chart.umd.min.js` | Chart.js 4.5.1. sha384 matches the jsDelivr SRI hash `jb8JQMbMoBUzgWatfe6COACi2ljcDdZQ2OxczGA3bGNeWe+6DChMTBJemed7ZnvJ` |
| `vendor/CHART_JS_LICENSE.md` | Chart.js MIT licence |
| `vendor/inter-latin-wght-normal.woff2` | Inter variable font, Latin subset (via Fontsource 5.3.1) |
| `vendor/INTER_LICENSE.txt` | Inter SIL Open Font License 1.1 |
| `vendor/lucide/*.svg` | The 17 Lucide icons used (lucide-static 1.88.0) |
| `vendor/lucide/LICENSE.txt` | Lucide ISC licence |

## Screenshots

| | |
|---|---|
| ![Products](../screenshots/dashboard_02_products.png) | ![Customers](../screenshots/dashboard_03_customers.png) |
| ![Segments](../screenshots/dashboard_04_segments.png) | ![Countries](../screenshots/dashboard_05_countries.png) |
| ![Demand and forecast tests](../screenshots/dashboard_06_demand.png) | ![Filtered: without CustomerID, Sep–Dec 2011](../screenshots/dashboard_07_filtered_without_id_sep_dec.png) |


## Reproducible build

Versions this build and its test results were produced with:

| Tool | Version | Pinned by |
|---|---|---|
| Python | 3.13.18 | project `.venv` |
| pandas / numpy | 3.1.1 / 2.5.4 | root `requirements.txt` |
| Node.js | 22.23.4 | `dashboard/.nvmrc` (22), `package.json` engines |
| Playwright / Chromium | 1.63.0 / 153 | `package-lock.json` (integrity hashes) |
| Chart.js | 4.5.1 | `vendor/chart.umd.min.js` (sha384 checked) |

Sequence, from the project root:

1. Create the environment: `python -m venv .venv`, activate it, then `python -m pip install -r requirements.txt`.
2. Run the pipeline (Stages 2–6) to regenerate the validated exports under `data/processed/` (see the project README).
3. Build the dashboard: `python dashboard/build_dashboard.py`. It stops if any reconciliation check against Stage 4 fails.
4. Test it: `cd dashboard`, then `npm ci`, `npm run install-browser` and `npm test`. The expected last line is `44/44 browser checks passed`.

A clean `npm ci` install from the lockfile was verified to reproduce the same 44/44 result, line for line.

## Dependencies

- **Python:** the build uses only pandas and numpy, which are already in the project's root `requirements.txt` (pinned versions). No extra packages are needed. From the project root:

  ```bash
  python -m pip install -r requirements.txt
  ```

- **Data:** the build needs the validated exports under `data/processed/` and `data/processed/powerbi/`. They are not in Git, so first run the Stage 2–6 pipeline (see the project README). The reconciliation checks in `build_dashboard.py` stop the build if the exports don't match the expected base case.

- **Optional browser test:** needs Node.js and Playwright. From this folder:

  ```bash
  npm ci
  npm run install-browser
  npm test
  ```

  `npm ci` installs exactly the versions in `package-lock.json`. `node_modules/` is git-ignored.

## GitHub Pages

This folder is not a deployable Pages site. The HTML is generated, git-ignored and built from data that isn't in the repository, so pointing Pages at the repo won't produce a live dashboard. Publishing would also share the derived customer-level aggregates. Decide first whether that data may be public, then add a deliberate build-and-publish step. Until then, the screenshots above show the dashboard on GitHub.
