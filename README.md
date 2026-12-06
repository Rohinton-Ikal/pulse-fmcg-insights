# PULSE · FMCG Commercial Insights

**What drives sales for a UK online retailer, from whom, and where?**

An end-to-end commercial insights project: about 20,000 orders (£9.96M gross sales, Dec 2010 – Dec 2011) cleaned and analysed with Python and SQL, then turned into an interactive six-page dashboard with built-in checks that every figure matches the source analysis.

![Executive overview](screenshots/dashboard_01_overview.png)

---

## Three insights

| | Finding | What it means |
|---|---|---|
| **1. Product concentration** | **80% of gross sales came from 835 products**, 22% of the 3,790 sold. | Performance depends on a small "A class" of the range. Availability and pricing of those products matter most. |
| **2. Repeat purchasing** | **93.5% of registered-customer spend came from repeat buyers** (65% of registered customers). | Customers who come back are the business. One-order customers are about a third of customers but a small share of spend. |
| **3. Market exposure** | **84.7% of gross sales were invoiced to the UK** (90.5% of orders); 37 other country labels share the rest. | Trading is heavily UK-dependent. International markets are small here, which is exposure, not proof of opportunity. |

## What I would recommend

1. **Protect the A-class products:** prioritise stock, availability and price monitoring for the 835 products that drive 80% of sales.
2. **Invest in second orders:** since repeat buyers drive almost all spend, test ways to turn one-time buyers into repeat customers (follow-up offers, reorder reminders).
3. **Test international growth carefully:** international sales are a small base. Run small, measured tests before investing, as the data shows exposure but not market size or margin.

*These are recommendations from historical sales data only. There is no cost, margin or marketing data, so they would need testing.*

---

## What's inside

| Page | Question it answers |
|---|---|
| 1. Overview | Headline sales, orders, order value, returns, and the three insights |
| 2. Products | Which products drive sales? Pareto curve, ABC classes, top 10, categories |
| 3. Customers | Who buys again? Repeat rate, order-frequency bands, recency/frequency/spend (RFM) groups, retention by first-purchase month |
| 4. Segments | How do invoices with and without a customer ID differ in size, basket and price? |
| 5. Countries | UK vs international, with small-sample flags |
| 6. Demand & forecasts | Weekly and weekday patterns, demand classes, one-week-ahead hold-out forecast tests (accuracy and bias) |

## Methods and tools

- **Python (pandas, numpy):** cleaning, de-duplication, standardising product codes, keyword-based approximate categories
- **SQL:** 16 analysis queries (headline KPIs, monthly trend, categories, countries, customer frequency, RFM, price comparison, sensitivity scenarios)
- **Analysis:** Pareto/ABC classification, RFM segmentation, retention cohorts, demand classification, forecast hold-out testing against a naive benchmark
- **Dashboard:** a single offline HTML file (Chart.js) with filters for month, segment, country and category; light and dark themes; accessible to keyboard and screen-reader users
- **Quality checks:** the build stops if any figure fails to reconcile with the SQL outputs, and 44 automated browser checks compare what's drawn on screen with the source numbers

## Reporting rules (so the numbers can be trusted)

- December 2011 is partial (1–9 Dec) and is always marked.
- Returns are shown as their own figure, never deducted from demand.
- Categories are approximate (keyword-derived) and labelled as such.
- Only one full season is observed, so there are no seasonality claims and no forward forecasts.
- A sensitivity table shows how the totals change under alternative treatments of duplicates and cancelled orders.

## How I built it

I defined the business questions, the analysis approach and the reporting rules, and checked every figure against the SQL outputs. I used Claude Code (an AI coding assistant) to help write and test the Python, SQL and dashboard code, reviewing its output at each stage.

## Data

Online Retail dataset, UCI Machine Learning Repository (Chen, D., 2015). Transactions for a UK-based online retailer, 1 Dec 2010 – 9 Dec 2011. Licensed under CC BY 4.0.

The raw and processed data are not included in this repository. The dashboard's generated HTML is also excluded, because it contains customer-level aggregates. Technical build and test instructions are in [`dashboard/README.md`](dashboard/README.md).

## More screenshots

| | |
|---|---|
| ![Products](screenshots/dashboard_02_products.png) | ![Customers](screenshots/dashboard_03_customers.png) |
| ![Segments](screenshots/dashboard_04_segments.png) | ![Demand and forecasts](screenshots/dashboard_06_demand.png) |

---

*PULSE is a working name for this independent portfolio project.* · Rohinton Ikal · [LinkedIn](https://linkedin.com/in/rohinton-ikal) · [Portfolio](https://rohinton.netlify.app)
