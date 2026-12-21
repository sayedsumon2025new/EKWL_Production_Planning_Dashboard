# Slide 22 retirement

Authorized scope: the entire Slide 22, every tab, and its dedicated SQL data.
The UI, navigation registry, permission editor, upload chooser, API handlers,
Completed catalog entry and module source assets are removed. Old Slide 22 URLs
resolve to Home; removed API and report routes return 410. Completed upload RPCs
are unknown and the generic query catalog no longer includes its table.

`backend/src/retire-slide22.php` contains the fixed list of 14 tables. It removes
children before parents with FK checks enabled, rejects references from unrelated
tables, serializes concurrent execution with a database lock, and verifies table
absence before recording a data-free `ekwl_module_retirements` receipt. It clears
only Slide 22 audit action namespaces and Completed snapshot audit records, plus
`slide_22` permissions. It does not export or retain the removed source data.
Failures are retried safely; an existing receipt never hides recreated tables.

Retirement executes before API dispatch, including the session check used by live
release verification. `X-EKWL-Slide22-Retired: 1` is set only after successful SQL
verification. No public endpoint accepts arbitrary cleanup SQL or table names.
Deployment explicitly deletes only 25 module code paths from its reviewed file
list. It does not use a recursive/deleting FTP mirror or remove hosting config.

Gantt and Load Analysis no longer request the retired cutting source. A completed,
empty, source-less local result keeps dependent quantities unknown instead of
reusing old data. Independent Order Bank, Fabrics & Cutting, Sewing, Production,
Size Set, Accessories, Embellishment, planning and Notes data are outside scope.
Historical migration files remain historical; no retired upload path can run them.

Validation: the SQL integration test seeds all 14 historical tables, exercises
real parent/child constraints, checks repeated execution and preserved independent
source counts, verifies scoped audit/permission cleanup and rejects old routes.
Browser checks cover absent UI/upload controls, legacy links, no retired network
reads and JavaScript errors. Existing navigation and independent regression suites
continue to run. Live verification checks SQL retirement, release version and API.
