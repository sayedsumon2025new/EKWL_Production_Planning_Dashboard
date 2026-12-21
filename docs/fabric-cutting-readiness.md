# Slide 11 Fabric & Cutting Readiness

The second tab on Slide 11 displays the original 27-column CSV as a standalone
saved source report. The existing Fabrics & Cutting Analysis remains the default.
The active source now feeds Gantt and Load Analysis through a separate validated,
read-only projection; see `readiness-stock-integration.md`. Slide 22 stays retired.

Admin users upload through Upload / Data Control → Fabric & Cutting Readiness.
The uploader requires the exact 27 headings, validates every row width, preserves
all source cells as strings, then uploads ordered chunks. Both backend tables are
created on the first Admin upload; migration 006 provides equivalent operator
setup. The row table contains the 27 original headings as actual TEXT columns,
plus batch ID and original source row number. No number/date coercion, formula
recalculation, color mapping, duplicate merging or missing-value filling occurs.
A full 27-cell blank row is retained; empty physical CSV lines are ignored.

The prior complete report remains active until the new upload passes owner,
contiguous source row count and header verification. Chunk retries must exactly
match stored cells. Aborting removes only the owned processing batch. Activation
is serialized with the shared snapshot lock; reads stream one repeatable-read
snapshot and require Slide 11 access. Writes are Admin-only and authenticated
with the standard session/CSRF checks. The source hash and activation metadata
are saved with the report. After uploading the client compares every returned
cell against its original preview before showing success.

The viewer shows blank cells as — while CSV exports retain true blanks. Search
and Buyer, Color, Status, Cutting Data Status, Color Match and Report Date filters
apply before 50-row pagination. Export includes all filtered rows, not just the
current page, preserving the original column order and cell strings. Values such
as 10887.0 and 0.4703 remain unchanged. Table text is escaped. Source data is never
stored in browser persistent storage or included in code releases. Reads reuse a
verified response for at most 60 seconds; forced refresh, session changes and
logout fence exports and late responses. Header totals are deliberately omitted
because this view is an original source report, not a reinterpreted forecast.

Validation: the parser regression optionally checks the privately supplied
679-row CSV without committing it. Browser tests cover both tabs, all 27 columns,
filter combinations, pagination, all-page CSV round-trip, mobile, real upload
controls, forced-read export fencing and logout races. Isolated PHP/MySQL tests
cover actual TEXT schema, source parity, staging invisibility, exact chunk retries,
activation, abort, write/read permissions and continued Slide 22 retirement.
