# Readiness stock in Gantt and Load Analysis

Slide 7 and Slide 20 now use the active Fabric & Cutting Readiness snapshot.
The shared loader calls `reports/snapshot` with `kind=readiness-stock`. The old
Slide 22 routes and tables remain retired; there is no old-source fallback.
No SQL migration or source-value rewrite is needed.

The server projects one row per exact EWO + Gmt. Color. Only case, surrounding
whitespace and repeated spaces are normalized for colors. Cutting Color must
match the same pair and Color Match must be Exact. Invalid/mixed EWO identities
are reported as unkeyed source rows. Duplicate pair groups retain all source row
references and expose no selected or summed quantity.

`Total Cutting PCS` is a cumulative snapshot, taken once, with a valid dated
snapshot and `Cutting Data Status=Valid`. Missing/fractional/negative/unsafe
quantities, unmatched colors, cumulative decreases and conflicting dates block
Cutting. A fabric mapping review does not erase otherwise valid Cutting.

Ready to Cut uses the supplied PCS capacity, capped by the remaining order.
Order Qty and Cutting Order Qty must be positive and equal. The provided order
balance must equal max(Order Qty - Cutting, 0), and supplied Ready to Cut must
equal max(received capacity - Cutting, 0). Eligible fabric statuses are Ready to
Cut, Order cutting complete, and Cut exceeds received capacity (normally zero
capacity); other fabric review statuses block only this capacity. Unknown data
stays null. Order mismatch/overcut warnings are visible in popup evidence; valid
cumulative Cutting is retained as source information.

Both views use the same full-plan delivery-priority allocator. Ready capacity
is consumed once across lines/dates, after available Sewing, ready Cutting,
Embroidery and Print; display filters do not replenish stock. Allocation is
limited by row plan demand and the source remaining-order capacity. For ready
Cutting, existing process-specific formulas remain: Print Receive minus all-line
Sewing Input, or Embroidery Receive minus Input; without those processes use
cumulative Total Cutting minus Input. A Readiness-based match needs actual valid
Sewing Input evidence; absence is unknown, not a zero fill.

The Actual Production cutoff remains the forecast baseline. A Readiness Cutting
snapshot older than that cutoff is retained as dated source evidence but cannot
supply current Cutting/Ready capacity. Snapshot stock is not allocated to plan
dates through its own as-of date; Ready capacity uses Report Date as its as-of.
Other independent Sewing and Embellishment sources keep their existing behavior.

The projection is read-only and permitted to Slide 7, Slide 20 or Slide 11
viewers; the original 27-column source and upload permissions remain unchanged.
All source row coverage, batch counts, safe integers and eligibility evidence are
verified again in the browser. A new read clears the previous operational source
before awaiting SQL. Upload activation invalidates Gantt/Load Analysis stock and
popup caches; the currently visible view refreshes without reloading planning.
Other clients use the existing 60-second cache/explicit-refresh policy.

The Gantt popup shows cumulative Cutting, source filename/batch/rows, snapshot
and review reasons, and order-capped Ready to Cut WIP. Load Analysis lists the
same source in its evidence receipt; unknown fields produce partial subtotals
rather than an unsupported shortage claim.

Tests cover strict same-EWO/different-color and same-color/different-EWO isolation,
duplicate quarantine, independent fabric/cutting review, safe quantities, order
caps, dated stock, all-line Input, delivery reservations, display filtering,
identical Gantt/Load Analysis PCS and SAH, role-specific projection access,
staging invisibility, raw-source immutability, real browser popup evidence and
upload invalidation. Existing independent regression suites remain enabled.
