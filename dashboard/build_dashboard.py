"""
build_dashboard.py
==================
Builds dashboard/build/fmcg_dashboard.html: a self-contained interactive dashboard (Chart.js 4.5.1, the Inter font and
Lucide icons inlined; works offline) with month, segment, country and approximate-category filters, from the validated Stage 6 export tables.

Run from the project root, after notebooks/06_export_powerbi_tables.py:
    python dashboard/build_dashboard.py

The built HTML embeds pre-aggregated data (order totals and anonymised customer-month rows) and is therefore
git-ignored (dashboard/.gitignore). Before writing, the script checks the embedded tables against the Stage 4
outputs (totals, every category, every country) and stops if anything differs.
"""
import json, sys
from pathlib import Path
import numpy as np
import pandas as pd

HERE = Path(__file__).resolve().parent
ROOT = HERE.parent
CHARTJS, TEMPLATE = HERE / "vendor" / "chart.umd.min.js", HERE / "template.html"
OUT = HERE / "build" / "fmcg_dashboard.html"
OUT.parent.mkdir(exist_ok=True)
P, R = ROOT / "data/processed/powerbi", ROOT / "data/processed"
S = {"StockCodeStd": str, "InvoiceNo": str, "YearMonth": str, "CohortMonth": str}
rd = lambda n: pd.read_csv(P / f"{n}.csv", encoding="utf-8-sig", dtype=S, low_memory=False)
rr = lambda n: pd.read_csv(R / f"{n}.csv", dtype=S)
W, WO = "With CustomerID", "Without CustomerID"
fs, fr, dd, dp, dc, dco = rd("FactSales"), rd("FactReturns"), rd("DimDate"), rd("DimProduct"), rd("DimCustomer"), rd("DimCountry")

months = dd.drop_duplicates("YearMonth").sort_values("MonthSort")[["YearMonth", "MonthLabel", "IsPartialMonth"]]
M = {ym: i for i, ym in enumerate(months.YearMonth)}
SEG = {W: 0, WO: 1}
countries = dco.sort_values(["IsUK", "CountryStd"], ascending=[False, True])
C = {c: i for i, c in enumerate(countries.CountryStd)}
sold = set(fs.StockCodeStd)
cats = sorted(dp.loc[dp.StockCodeStd.isin(sold), "ApproxCategory"].unique())      # the 11 categories with sales (filter list)
extra = sorted(set(dp.ApproxCategory) - set(cats))                                 # e.g. 'Not in base-case sales' (returns only)
K = {k: i for i, k in enumerate(cats + extra)}
assert len(cats) == 11
assert dp.ApproxCategory.notna().all()

def keys(df):
    df = df.merge(dd[["Date", "YearMonth"]], on="Date").merge(dp[["StockCodeStd", "ApproxCategory"]], on="StockCodeStd")
    return df.assign(m=df.YearMonth.map(M), s=df.Segment.map(SEG), c=df.CountryStd.map(C), k=df.ApproxCategory.map(K))
fsk, frk = keys(fs), keys(fr)
assert len(fsk) == 522_501 and len(frk) == 8_666 and not fsk[["m", "s", "c", "k"]].isna().any().any()

D = {"months": [[r.MonthLabel, int(r.IsPartialMonth)] for r in months.itertuples()],
     "countries": [[r.CountryStd, int(r.IsUK), int(r.IsSmallSample)] for r in countries.itertuples()], "cats": cats}
# cube: month x segment x country x category -> gross pence, units, lines, orders containing the category
cube = fsk.groupby(["m", "s", "c", "k"]).agg(g=("RevenuePence", "sum"), u=("Quantity", "sum"), l=("RevenuePence", "size"),
                                             o=("InvoiceNo", "nunique")).reset_index()
D["cube"] = cube[["m", "s", "c", "k", "g", "u", "l", "o"]].astype(int).values.tolist()
ret = frk.groupby(["m", "s", "c", "k"]).RevenuePence.sum().reset_index()
D["ret"] = ret.astype(int).values.tolist()
# invoices (whole orders): month, segment, country, pence, units, lines -> exact orders and medians
inv = fsk.groupby("InvoiceNo").agg(m=("m", "first"), s=("s", "first"), c=("c", "first"), g=("RevenuePence", "sum"),
                                   u=("Quantity", "sum"), l=("RevenuePence", "size"), n=("m", "nunique")).reset_index()
assert (inv.n == 1).all()                                      # an invoice has one month, segment and country
D["inv"] = inv[["m", "s", "c", "g", "u", "l"]].astype(int).sort_values(["m", "s", "c", "g"]).values.tolist()
# registered customers: pseudonymous sequence key (not a CustomerID) x month x country -> orders (distinct counts under filters)
reg = fsk.dropna(subset=["CustomerID"])
seq = {cid: i for i, cid in enumerate(sorted(reg.CustomerID.unique()))}
cm = reg.groupby(["CustomerID", "m", "c"]).InvoiceNo.nunique().reset_index()
D["cust"] = [[seq[r.CustomerID], int(r.m), int(r.c), int(r.InvoiceNo)] for r in cm.itertuples()]
# top 10 products per segment (All / W / WO) x category (All + each), full period
def top(df):
    t = df.groupby("ProductDescription").RevenuePence.sum().sort_values(ascending=False).head(10)
    return [[k, int(v)] for k, v in t.items()]
fsp = fsk.merge(dp[["StockCodeStd", "ProductDescription"]], on="StockCodeStd")
ALL = pd.Series(True, index=fsp.index)
D["top"] = {f"{s}|{k}": top(fsp[((fsp.Segment == s) if s != "All" else ALL) & ((fsp.ApproxCategory == k) if k != "All" else ALL)])
            for s in ["All", W, WO] for k in ["All"] + cats}
# static (full-period) content as in the Power BI spec
pr = fsk.groupby(fsk.StockCodeStd.map(dp.set_index("StockCodeStd").RevenueRank)).RevenuePence.sum().sort_index()
cum = (pr.cumsum() / pr.sum()).values
D["pareto"] = [[int(i), round(float(c), 6)] for i, c in zip(pr.index, cum)][::5] + [[int(pr.index[-1]), 1.0]]
abc = fsk.merge(dp[["StockCodeStd", "ABCClass"]], on="StockCodeStd").groupby("ABCClass").agg(p=("StockCodeStd", "nunique"), g=("RevenuePence", "sum"))
D["abc"] = [[k, int(r.p), int(r.g)] for k, r in abc.iterrows()]
bands = [("1", 1), ("2", 2), ("3-5", 5), ("6-10", 10), ("11-20", 20), ("21+", 10**9)]
dc["band"] = dc.Orders.map(lambda o: next(b for b, hi in bands if o <= hi))
D["freq"] = [[b, int((dc.band == b).sum()), int(dc.loc[dc.band == b, "SpendPence"].sum())] for b, _ in bands]
rf = dc.groupby(["RFMSegmentOrder", "RFMSegment"]).agg(n=("CustomerID", "size"), s=("SpendPence", "sum")).reset_index()
D["rfm"] = [[r.RFMSegment, int(r.n), int(r.s)] for r in rf.itertuples()]
co = rd("CohortRetention")
D["cohort"] = [[r.CohortMonth, int(r.MonthOffset), round(float(r.ActiveShare), 6), int(r.CohortSize)] for r in co.itertuples()]
std = fsk[fsk.IsCaseVariantCode == 0]
mm = std.groupby(["StockCodeStd", "Segment"]).UnitPricePence.agg(["median", "size"]).unstack()
mm = mm[(mm[("size", W)] >= 5) & (mm[("size", WO)] >= 5)]
w_, o_ = mm[("median", W)], mm[("median", WO)]
D["same"] = {"n": int(len(mm)), "ratio": float((o_ / w_).median()), "higher": float((o_ > w_).mean()), "same": float((o_ == w_).mean()),
             "lower": float((o_ < w_).mean())}
D["medPrice"] = {W: float(fsk[fsk.Segment == W].UnitPricePence.median()) / 100, WO: float(fsk[fsk.Segment == WO].UnitPricePence.median()) / 100}
se, sq = rd("Sensitivity"), rr("sql_q16_sensitivity_scenarios")
D["sens"] = [[n, r.Label, int(r.GrossPence), int(r.ReturnsPence), int(r.NetPence)] for n, r in zip(sq.Scenario, se.itertuples())]
dw = rd("DemandWeekly")
# weekly rows: week start, pence, grey (short or coverage-incomplete), zero-trading, short, coverage-incomplete
D["weekly"] = {s: [[r.WeekStart, int(r.GrossPence), int(r.IsShortTradingWeek or r.IsCoverageIncomplete), int(r.IsZeroTradingWeek),
                    int(r.IsShortTradingWeek), int(r.IsCoverageIncomplete)] for r in dw[dw.Segment == s].sort_values("WeekStart").itertuples()] for s in ["All", W, WO]}
D["modelStart"] = dw.loc[dw.IsInModellingWindow == 1, "WeekStart"].min()
for s_, rows in D["weekly"].items():                       # weekly series checks (the "gap" question): 54 consecutive weeks, totals reconcile
    wk = pd.to_datetime([r[0] for r in rows])
    assert len(rows) == 54 and (wk.to_series().diff().dropna().dt.days == 7).all(), s_
    assert sum(r[3] for r in rows) == 1 and sum(r[4] for r in rows) == 8 and sum(r[5] for r in rows) == 2, s_
q01w = rr("sql_q01_headline_kpis").set_index("Segment")
assert all(sum(r[1] for r in D["weekly"][s_]) == round(q01w.loc[s_, "GrossSales"] * 100) for s_ in ["All", W, WO])
wdays = dd.groupby(["DayOfWeek", "DayName"]).IsTradingDay.sum().reset_index()
fsd = fsk.merge(dd[["Date", "DayOfWeek"]], on="Date")
D["weekday"] = [[r.DayName, int(r.IsTradingDay)] + [int(fsd[(fsd.DayOfWeek == r.DayOfWeek) & (fsd.Segment == s)].RevenuePence.sum()) for s in (W, WO)]
                for r in wdays.itertuples()]
fsw = fsk.merge(dd[["Date", "WeekStart"]], on="Date").merge(dp[["StockCodeStd", "IsChristmasThemed"]], on="StockCodeStd")
xm = fsw[fsw.IsChristmasThemed == 1].groupby(["WeekStart", "Segment"]).RevenuePence.sum().unstack().fillna(0)
D["xmas"] = [[w, int(xm[W].get(w, 0)), int(xm[WO].get(w, 0))] for w in sorted(fsw.WeekStart.unique())]
cb = rd("ChristmasBuildup")
D["xmasTable"] = [[r.Segment, int(r.Season2011ChristmasPence), r.Week50Pct, r.PeakWeek, int(r.PeakWeekPence)] for r in cb.itertuples()]
cs = rd("DemandClassSummary")
D["classes"] = [[r.ABC, r.DemandClass, int(r.SKUs)] for r in cs.itertuples()]
fg = rd("ForecastGBP")
D["fc"] = {}
for (wn, sg, me), g in fg.groupby(["Window", "Segment", "Method"]):
    D["fc"].setdefault(wn, {}).setdefault(sg, {})[me] = [[r.WeekStart, int(r.ActualPence), int(r.ForecastPence)] for r in g.sort_values("WeekStart").itertuples()]
ag = rd("ForecastAccuracyGBP")
D["acc"] = [[r.Window, r.Segment, r.Method, int(r.MAEPence), int(r.RMSEPence), float(r.WAPE), float(r.Bias), float(r.RelMAEvsNaive)] for r in ag.itertuples()]

# ---- reconciliation with Stage 4/5 before writing (sums of the embedded tables) ----
cubeA = np.array(D["cube"]); invA = np.array(D["inv"]); retA = np.array(D["ret"])
assert cubeA[:, 4].sum() == 996_219_767 and invA[:, 3].sum() == 996_219_767 and retA[:, 4].sum() == -23_024_796
assert len(invA) == 19_770 and len({r[0] for r in D["cust"]}) == 4_333
q07 = rr("sql_q07_categories").set_index("ApproxCategory")
for k, i in ((k, K[k]) for k in cats):
    sel = cubeA[cubeA[:, 3] == i]
    assert sel[:, 4].sum() == round(q07.loc[k, "Revenue"] * 100) and sel[:, 7].sum() == q07.loc[k, "OrdersContainingCategory"], k
q08 = rr("sql_q08_countries").set_index("CountryStd")
for c, i in C.items():
    assert invA[invA[:, 2] == i][:, 3].sum() == round(q08.loc[c, "Revenue"] * 100) and (invA[:, 2] == i).sum() == q08.loc[c, "Orders"], c
assert D["same"]["n"] == 2528 and round(D["same"]["ratio"], 3) == 1.968

# reference values for the browser test (from Stage 4 outputs, not from the embedded tables)
q01, q02 = rr("sql_q01_headline_kpis").set_index("Segment"), rr("sql_q02_monthly_trend").set_index("YearMonth")
uk = rr("sql_q08_uk_vs_international").set_index(["Market", "Segment"])
REF = {"all": [q01.loc["All", "GrossSales"], int(q01.loc["All", "Orders"]), q01.loc["All", "MedianOrderValue"], q01.loc["All", "Returns"]],
       "without": [q01.loc[WO, "GrossSales"], int(q01.loc[WO, "Orders"]), q01.loc[WO, "MedianOrderValue"], q01.loc[WO, "Returns"]],
       "dec2011": [q02.loc["2011-12", "GrossSales"], int(q02.loc["2011-12", "Orders"])],
       "uk": [uk.loc[("United Kingdom", "All"), "Revenue"], int(uk.loc[("United Kingdom", "All"), "Orders"]),
              uk.loc[("United Kingdom", "All"), "MedianOrderValue"], int(uk.loc[("United Kingdom", "All"), "RegisteredCustomers"])],
       "kitchen": [q07.loc["Kitchen & Dining", "Revenue"], int(q07.loc["Kitchen & Dining", "OrdersContainingCategory"])],
       "customers": [4333, 2828], "germany": [q08.loc["Germany", "Revenue"], int(q08.loc["Germany", "Orders"])]}
# executive insights: recompute from the embedded tables exactly as the page does, and check against Stage 4
q06m = rr("sql_q06_pareto_milestones").set_index("Products")
q09f = rr("sql_q09_customer_frequency").set_index("BandOrder")
a_ = next(x for x in D["abc"] if x[0] == "A")
conc = a_[2] / sum(x[2] for x in D["abc"])
rep_spend = 1 - D["freq"][0][2] / sum(x[2] for x in D["freq"])
uk_share = sum(r[4] for r in D["cube"] if D["countries"][r[2]][1]) / cubeA[:, 4].sum()
assert a_[1] == 835 and abs(conc - q06m.loc[835, "RevenueShare"]) < 5e-7, "insight 1 vs Stage 4 Q06"
assert abs(rep_spend - (1 - q09f.loc[1, "RevenueShare"])) < 5e-6, "insight 2 vs Stage 4 Q09"
assert abs(uk_share - uk.loc[("United Kingdom", "All"), "RevenueShareWithinSegment"]) < 5e-7, "insight 3 vs Stage 4 Q08"
acc5 = rr("demand_accuracy_gbp")                         # Stage 5 output: which methods beat naive on MAE, RMSE and WAPE (total sales)
REF["benchmark"] = {}
for win, g in acc5[acc5.Series == "All"].groupby("Window"):
    nv = g[g.Method == "Naive"].iloc[0]
    REF["benchmark"][win] = sorted(r.Method for r in g[g.Method != "Naive"].itertuples() if r.MAE < nv.MAE and r.RMSE < nv.RMSE and r.WAPE < nv.WAPE)
# --- Step 2: references for chart data tables and forecast integrity (Stage 4/5 CSVs only; never the embedded D) ---
MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"]
q02r = rr("sql_q02_monthly_trend")
q07r = rr("sql_q07_categories")
q09r = rr("sql_q09_customer_frequency")
q10r = rr("sql_q10_rfm_segments")
q08r = rr("sql_q08_uk_vs_international").set_index(["Market", "Segment"])
dwr = rr("demand_weekly")
fgr = rr("demand_forecasts_gbp")
acr = rr("demand_accuracy_gbp")
prim = sorted(acr.Window.unique())[0] if sorted(acr.Window.unique())[0].startswith("Primary") else [w for w in acr.Window.unique() if w.startswith("Primary")][0]
REF["a11y"] = {
    "monthly": [[f"{MON[int(ym[5:7]) - 1]} {ym[:4]}" + (" (partial)" if p_ == 1 else ""), float(g)] for ym, p_, g in zip(q02r.YearMonth, q02r.IsPartialMonth, q02r.GrossSales)],
    "monthly_max": [f"{MON[int(q02r.loc[q02r.GrossSales.idxmax(), 'YearMonth'][5:7]) - 1]} {q02r.loc[q02r.GrossSales.idxmax(), 'YearMonth'][:4]}", float(q02r.GrossSales.max())],
    "seg": [[s_, float(q01w.loc[s_, "GrossSales"])] for s_ in [W, WO]],
    "cats": [[c, float(v)] for c, v in zip(q07r.ApproxCategory, q07r.Revenue)],
    "freq": [[str(b), int(n)] for b, n in zip(q09r.OrdersBand, q09r.Customers)],
    "rfm": [[n, int(c)] for n, c in zip(q10r.Segment, q10r.Customers)],
    "markets": [[m, float(q08r.loc[(m, W), "Revenue"]), float(q08r.loc[(m, WO), "Revenue"])] for m in ["United Kingdom", "International"]],
    "weekly": [[w_, float(g)] for w_, g in zip(dwr[dwr.Segment == "All"].sort_values("WeekStart").WeekStart, dwr[dwr.Segment == "All"].sort_values("WeekStart").GrossSales)],
    "fc_window": prim,
    "fc": [[r.WeekStart, float(r.ActualGBP), float(r.ForecastGBP)] for r in fgr[(fgr.Window == prim) & (fgr.Series == "All") & (fgr.Method == "Naive")].sort_values("WeekStart").itertuples()],
    "bias": [[r.Method, r.Series, float(r.Bias)] for r in acr[acr.Window == prim].itertuples()],
}
REF["beats"] = []                                       # per window x series x method: how many of MAE, RMSE, WAPE beat naive (Stage 5 CSV)
for (win, ser), g in acr.groupby(["Window", "Series"]):
    nv = g[g.Method == "Naive"].iloc[0]
    for r in g[g.Method != "Naive"].itertuples():
        REF["beats"].append([win, ser, r.Method, int(r.MAE < nv.MAE) + int(r.RMSE < nv.RMSE) + int(r.WAPE < nv.WAPE)])   # int() each: numpy bool + bool is logical OR
# --- V7: references for every rendered chart (Stage 4/5 CSVs only; never the embedded D) ---
q06p = rr("sql_q06_pareto_products")
q11s = rr("sql_q11_same_product_price").set_index("MeasureOrder").Value
q11p = rr("sql_q11_segment_profile").set_index("Segment")
q11c = rr("sql_q11_segment_categories")
q15r = rr("sql_q15_weekday")
q14r = rr("sql_q14_christmas_weekly")
mlab = [f"{MON[int(ym[5:7]) - 1]} {ym[:4]}" + ("*" if p_ == 1 else "") for ym, p_ in zip(q02r.YearMonth, q02r.IsPartialMonth)]
t10 = q06p[q06p.RevenueRank <= 10].sort_values("RevenueRank")
acr_p = acr[acr.Window == prim]
meth_order = ["Naive", "MA4", "MA8", "SES"]
REF["charts"] = {
    "c-month": {"kind": "line", "labels": mlab, "series": [[float(v) for v in q02r.GrossSales]]},
    "c-seg": {"kind": "hbar", "labels": [W, WO], "series": [[float(q01w.loc[W, "GrossSales"]), float(q01w.loc[WO, "GrossSales"])]]},
    "c-par": {"kind": "xy", "points": {int(r): float(c) for r, c in zip(q06p.RevenueRank, q06p.CumRevenueShare)}},
    "c-top": {"kind": "hbar", "labels": list(t10.ProductDescription), "series": [[float(v) for v in t10.Revenue]], "ordered": True},
    "c-cat": {"kind": "hbar", "labels": list(q07r.ApproxCategory), "series": [[float(v) for v in q07r.Revenue]], "desc": True},
    "c-freq": {"kind": "bar", "labels": [str(b) for b in q09r.OrdersBand], "series": [[int(n) for n in q09r.Customers]], "ordered": True},
    "c-rfm": {"kind": "hbar", "labels": list(q10r.Segment), "series": [[int(n) for n in q10r.Customers]], "ordered": True},
    "c-same": {"kind": "hbar", "labels": ["Priced higher without an ID", "Priced the same", "Priced lower without an ID"], "series": [[float(q11s[3]), float(q11s[4]), float(q11s[5])]], "ordered": True},
    "c-price": {"kind": "hbar", "labels": [W, WO], "series": [[float(q11p.loc[W, "MedianUnitPrice"]), float(q11p.loc[WO, "MedianUnitPrice"])]], "ordered": True},
    "c-mix": {"kind": "hbar", "labels": list(q11c.ApproxCategory), "series": [[float(v) for v in q11c.ShareOfWithCustomerID], [float(v) for v in q11c.ShareOfWithoutCustomerID]]},
    "c-mkt": {"kind": "hbar", "labels": ["United Kingdom", "International"], "series": [[float(q08r.loc[(m, W), "Revenue"]) for m in ["United Kingdom", "International"]], [float(q08r.loc[(m, WO), "Revenue"]) for m in ["United Kingdom", "International"]]], "ordered": True},
    "c-week": {"kind": "bar", "dates": list(dwr[dwr.Segment == "All"].sort_values("WeekStart").WeekStart), "series": [[float(v) for v in dwr[dwr.Segment == "All"].sort_values("WeekStart").GrossSales]], "ordered": True},
    "c-wd": {"kind": "bar", "labels": [d[:3] for d in q15r.DayName], "series": [[float(g) / t if t else None for g, t in zip(q15r.GrossWithCustomerID, q15r.TradingDays)],
                                                                             [float(g) / t if t else None for g, t in zip(q15r.GrossWithoutCustomerID, q15r.TradingDays)]], "ordered": True, "rel": 1e-6},
    "c-xm": {"kind": "line", "dates": list(q14r.WeekStart), "series": [[float(v) for v in q14r.ChristmasWithCustomerID], [float(v) for v in q14r.ChristmasWithoutCustomerID]], "ordered": True},
    "c-bias": {"kind": "hbar", "labels": meth_order, "series": [[float(acr_p[(acr_p.Method == m) & (acr_p.Series == s_)].Bias.iloc[0]) for m in meth_order] for s_ in [W, WO, "All"]], "ordered": True},
}
REF["charts"]["c-fc"] = {"kind": "line", "dates": [r[0] for r in REF["a11y"]["fc"]], "series": [[r[1] for r in REF["a11y"]["fc"]], [r[2] for r in REF["a11y"]["fc"]]], "ordered": True}
REF["insights"] = [float(q06m.loc[835, "RevenueShare"]), float(1 - q09f.loc[1, "RevenueShare"]), float(uk.loc[("United Kingdom", "All"), "RevenueShareWithinSegment"])]
(OUT.parent / "reference.json").write_text(json.dumps(REF, default=float))

# Inter (SIL OFL 1.1) and Lucide icons (ISC), inlined so the page works offline
import base64, re
font_b64 = base64.b64encode((HERE / "vendor" / "inter-latin-wght-normal.woff2").read_bytes()).decode("ascii")
ICONS = {}
for p in sorted((HERE / "vendor" / "lucide").glob("*.svg")):
    inner = re.search(r"<svg[^>]*>(.*)</svg>", p.read_text(encoding="utf-8"), re.S).group(1)
    ICONS[p.stem] = re.sub(r"\s+", " ", inner).strip()
js = CHARTJS.read_text(encoding="utf-8")
assert "</script" not in js.lower()
tpl = TEMPLATE.read_text(encoding="utf-8")
missing = sorted(set(re.findall(r"/\*__ICON:([a-z-]+)__\*/", tpl)) - set(ICONS))
assert not missing, f"icons missing from vendor/lucide: {missing}"
tpl = re.sub(r"/\*__ICON:([a-z-]+)__\*/", lambda m: f'<svg class="ic" viewBox="0 0 24 24" aria-hidden="true" focusable="false">{ICONS[m.group(1)]}</svg>', tpl)
tpl = tpl.replace("/*__INTER_WOFF2__*/", font_b64).replace("/*__ICONS__*/null", json.dumps(ICONS))
html = tpl.replace("/*__CHARTJS__*/", js).replace("/*__DATA__*/null", json.dumps(D, ensure_ascii=False, separators=(",", ":")))
OUT.write_text(html, encoding="utf-8")
print(f"Wrote {OUT.relative_to(ROOT).as_posix()}: {len(html):,} bytes (Chart.js {len(js):,}); cube {len(D['cube']):,} cells, {len(D['inv']):,} invoices, "
      f"{len(D['cust']):,} customer-month-country rows. Reconciliation asserts passed.")
