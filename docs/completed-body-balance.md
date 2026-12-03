# Completed Fabric primary Body balance

The Body Fabric Balance tab requests `body-fabric-balance-v2-completed` from
`rfd/body-balance`. Its primary grain is one canonical EWO + exact/approved
Color. Completed Fabric supplies Order Qty, Body Booking KG and Body Receive KG.
The active batch must have a matching activation audit, owner, file and complete
source-row sequence. Staging rows never participate. No new migration is needed.

Buyer comes from the same EWO/color in Order Bank. Cutting is the latest valid
cumulative Cutting Total for that same pair; cumulative dates are never summed.
No EWO-only, color-only or fuzzy fallback is used. A Completed color approval is
explicitly scoped to that EWO and `completed` source in Data Converter. It does
not edit source cells or approve a color for another EWO or source.

Pending Receive = Booking − Receive, separately from stock after cutting.
Booking consumption = Booking / Order Qty. Estimated used = Cutting × Booking /
Order Qty. Estimated stock = Receive − estimated used. Estimated remaining
cuttable = floor(max(0, stock) / consumption). Estimated gap/surplus = stock −
max(0, Order Qty − Cutting) × consumption. Products, stock numerators and the
capacity floor use exact decimal/integer arithmetic; rounding is applied only
to response display values, never to intermediate consumption.

The original fabric-level calculation remains available as supporting evidence.
Fabric-verified capacity requires reconciled Completed and fabric-level Body KG,
matching order quantities, complete required-fabric coverage and unambiguous
units/identities. It uses the MINIMUM fabric capacity, capped conservatively by
the primary aggregate estimate. A surplus fabric cannot cover a missing required
fabric. Reconciliation tolerates at most 0.000001 KG of source floating-point
noise; original strings and exact primary numerators remain in evidence.
All capacities and estimated usage remain booking-based, not measured consumption.

Duplicate Completed keys are quarantined into one review row with no chosen or
summed primary quantities. Missing/invalid data is unavailable, never zero-filled.
Within/Without Plan, buyer, color, EWO status and review filters precede totals
and export. Order/cutting totals count each validated pair once. Unapproved or ambiguous
source keys are excluded from totals and marked as an available subtotal. Pending receipt totals add
positive outstanding amounts only; excess in another color cannot offset them.
Rates, percentages, capacities and gap/surplus are not pooled into totals.

Every cell opens evidence containing original Completed rows, batch/activation
versions, matching Order Bank/cutting references and linked fabric detail rows.
Export includes all filtered summary rows with numeric/percent formats. Uploads,
approvals, plan changes, failed reads and sign-out fence stale views/exports.
Legacy clients without a model parameter retain their original v1 API response
while the HTML-last deployment updates the frontend; new clients require v2 and
never silently substitute the old fabric-grain source as a Completed summary.

Validation: `php tests/mysql/completed-body-model.php`,
`python tests/mysql/completed-body.py /tmp/ekwl-test-auth.json` (isolated runtime
only), and `python tests/body-balance-browser.py`.
