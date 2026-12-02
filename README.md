# EKWL_Production_Planning_Dashboard
Production Planning on PHP/MySQL: https://littleboy.kesug.com/

## Live updates

`main` is the MySQL application used by the live root site. Open a pull request
for design, slide, calculation or backend changes. GitHub Actions validates PHP
and JavaScript, runs regressions, and checks the code-only deployment package.
After merging into `main`, the FTPS workflow updates `/htdocs/` automatically
when the three InfinityFree Actions secrets are configured. Missing credentials
fail visibly; a successful build alone does not establish a live deployment.

Server config, CSV data, private storage, `ekwl-staging` and the legacy
`ekwl-mysql` Notes module are preserved. The root site's existing config still
uses the protected configuration in `ekwl-staging`; do not delete that folder.
No SQL is executed automatically. Schema changes need a reviewed versioned SQL
migration and a private database backup before an operator applies them through
phpMyAdmin, followed by the compatible code release.

See [automatic deployment setup](docs/mysql-automatic-deployment.md).

## Embellishment Excel export and re-upload

Slide 19 → **Export Excel (all rows)** downloads the complete loaded report as
`.xlsx`, including rows hidden by filters or pagination. All 21 source headings
and cells are exported in source order as text, preserving dates, leading zeroes,
whitespace and the final unnamed column. Export does not include SQL metadata.

Upload Reports → Embellishment accepts CSV and these Excel exports. Select the
file to preview, then use **Upload & Activate SQL Snapshot** with the existing
upload permission. Validation, chunking and the SQL row-count audit still apply.
Keep the worksheet's columns and text date format (`D-Mon-YY`) when editing it.
The first worksheet is imported. Uploading activates a complete replacement
snapshot, so export always includes all loaded rows.

Excel support uses locally bundled SheetJS CE 0.20.3 from
`https://cdn.sheetjs.com/xlsx-0.20.3/package/dist/xlsx.full.min.js`;
see [its license](docs/sheetjs-LICENSE.txt). No external service receives report
data during export. Validate with `node tests/embellishment-excel.cjs`.

## Order Bank CSV uploads

In Admin Settings → Upload Reports → Order Bank, select a CSV and choose
**Upload & Validate Order Bank**. Any positive number of source columns and data
rows is supported; future uploads can add or remove columns. The first CSV record
must contain unique, nonblank column names (case-insensitive uniqueness). Each
record must have the same number of cells as its header. Header-only or entirely
blank files are rejected.

All source cell strings, leading zeroes, quoted commas/newlines, delimiter-defined
blank records, and column order are retained. Header names are trimmed. The table
shows the current upload's columns; familiar filters and totals appear only when
the corresponding columns exist. Existing 40-column snapshots remain readable.

Uploads use isolated tokens and chunked requests, with progress and a final
CSV-to-SQL row-count check. Only a completely verified snapshot becomes latest;
historical snapshots remain stored. Uploads require an active admin. Viewing
requires an active admin or the `slide_14` permission. The live system uses the
existing MySQL schema. Retained Supabase SQL is historical reference; do not
run it against MySQL or reimport the initial installer for normal uploads.

Validation:

```sh
node tests/order-bank-upload.cjs
node tests/order-bank.cjs
node tests/loading.cjs
# Optionally validate the supplied reference file without adding it to Git:
node tests/order-bank-upload.cjs /absolute/path/to/Order\ Bank.csv
```

`tests/order-bank-import.sql` verifies SQL snapshot activation using an existing
active admin fixture and rolls back all fixture rows and batches.

## Planning refresh cache

On browser refresh, startup reads the completed-upload catalog and compares the
selected upload metadata with the cached snapshot. Matching complete snapshots
reuse their planning records and daily values for up to 15 minutes from the last
full fetch. The cache stamp includes the signed-in user, master line set, and
snapshot schema version. Legacy, incomplete, expired, or mismatched snapshots
are downloaded again. Normal app uploads create a new upload ID and invalidate
planning caches; selecting a new version fetches its details.

Direct SQL edits to detail rows might not change upload metadata. They become
visible on the next full fetch, including startup after the 15-minute reuse
window expires. The interval is checked on load, not by a background timer.
Explicit internal full reloads and successful planning uploads bypass reuse.
The Home status distinguishes a reused snapshot from freshly downloaded data.

Validation: `node tests/loading.cjs` covers version changes, expiry, ownership,
master lines, invalid caches, new uploads, forced loads, and session races.
`python tests/step1-browser.py` verifies actual reloads through sessionStorage
and IndexedDB with unchanged Home totals and no planning-detail requests.

## Completed Fabric Database tab (RFD, Slide 22)

The Completed Fabric Database tab within RFD Slide 22 displays all ten columns from `Completed Fabric Database.csv` with EWO /
Color search, Status / Matching Type / EWO Status filters and 50-row pagination.
Admins can preview and upload it under Home → Upload / Data Control → Completed
Fabric Database. Users need the `slide_22` viewing permission. Uploads are admin-only.

The first Admin-requested upload creates only `ekwl_completed_fabric_rows`,
following the existing RFD authenticated setup flow. Reading before setup shows
an empty report. The equivalent versioned SQL is
`database/mysql/migrations/005_completed_fabric.sql` for operator-managed setup;
back up privately before applying it manually. Do not rerun the base installer.
The ten CSV headers are also the SQL column names. Cells are stored as text to
retain source precision, leading zeroes and blanks. Each complete upload is
staged separately, audited for ownership, row count and source order, then
activated atomically. Previous snapshots remain stored. The supplied CSV is not
bundled into code or uploaded to a live database by this change.

Validation: `node tests/completed-fabric.cjs` and
`python tests/completed-fabric-browser.py`. Both accept an optional absolute path
to the supplied CSV; default fixtures contain synthetic data only.
## Body fabric balance and Load Analysis

Slide 22 opens Body Fabric Balance: only literal Body receipts and matched KG
bookings, with actual booking references and quantities. Consumption is that
fabric's Booking KG / current Order Bank PCS. Used KG = latest cumulative
Cutting PCS × consumption; balance KG = Body Net Delivery KG − used KG.
Remaining cuttable PCS is floored from the exact balance/consumption and clamped
at zero. Gap/surplus compares that balance against the uncut order requirement.
Calculation uses full precision; display uses 4 decimals for consumption, 2 for
KG and whole PCS. Unknown or ambiguous sources show — with clickable evidence.
The calculation does not change saved sources. The original source report is
available under Data sources & calculation method. Excel export includes all
filtered rows with table styles, wrapped headers and appropriate number formats.

Load Analysis uses a hero, four KPI cards, a full-width forecast table, and
side-by-side loss reasons and overview chart. The overview uses proportional
bars and labels Total Loss as a sum; the other three metrics are averages.
Existing forecast calculations, evidence, corrections and WIP filters are retained.

## Completed-primary Body Fabric Balance

Body Fabric Balance now uses one EWO + Color summary from Completed Fabric
Database, with separate pending receipt, estimated stock/cuttable, and minimum
verified fabric capacity. Duplicate/ambiguous keys require review; original
fabric rows remain in drill-down evidence. Color approval is source- and
EWO-scoped. See [sources, formulas and validation](docs/completed-body-balance.md).
