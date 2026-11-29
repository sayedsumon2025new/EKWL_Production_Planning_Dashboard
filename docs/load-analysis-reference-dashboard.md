# Reference Load Analysis dashboard

The uploaded Load Analysis.html design is adapted to the existing authenticated MySQL selected-plan model. It adds seven KPI cards, three gauges, a dynamic date range, trend charts, Saturday–Friday weekly summaries, risk ranking, a recovery simulator, reason/department/WIP donuts and bars, department trends, and buyer/item summaries. CSV export retains unavailable cells as empty and marks provisional rows. Print / Save PDF uses the browser's print output.

The existing allocation, reconciliation, corrections, source evidence and five-category WIP filter remain authoritative. Date filters slice the full allocation instead of reallocating stock. Invalid reconciliation suppresses forecast-derived values. Null remains unavailable, zero remains zero, and partial source totals retain a visible provisional status. Available-subtotal percentages can be provisional.

Buyer and item dimensions come from the selected planning DATA entries matched by Line/EWO. Item uses the existing Style/Product field. Conflicting or missing dimensions remain Unmapped rather than splitting or duplicating SAH. Per-record plan SAH can be derived and need not equal the selected-file FR SAH/Day aggregate.

The reference's five fabric kg totals have no verified aggregate in the Load Analysis source contract. These cards therefore display unavailable values and do not reuse demo numbers. No sample buyers, independent imported CSV, or hardcoded dates/SAH are used. The simulator starts at zero and never writes back to the plan or database.

No schema, credentials, permissions, CSV reports or server configuration changes are included. The existing code-only InfinityFree deployment workflow publishes the runtime files and cache-versions every HTML asset.
