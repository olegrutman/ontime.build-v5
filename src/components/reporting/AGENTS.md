# Reporting architecture
- Company and project reports share YearlyReportPanel and a permission-checked security-invoker aggregate; pending proposals alter only forecasts, preserving complete directional totals and company privacy without confusing cash with unbilled work.
- Work-order (remodel/T&M) baselines are aggregated in the baselines RPC with the same party rules as coAggregation.ts and returned apart from fixed contract amounts, because the report must match the overview without loading every order in the browser.
- Remaining-profit finishing estimates are company-private and keyed by project/report end date; missing approved or pending cost estimates yield unknown profit, because contracted baselines are not reliable remaining-cost forecasts.
