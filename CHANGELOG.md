# OarkieOS Changelog

## v3.0.0-beta.1 — Business Workspace (2026-11-22)

- Replaced previously unchanged homepage with a full-screen business management workspace; retained the original POS at `/pos.html`.
- Integrated navigation, responsive dashboard, real 14-day sales chart and recorded online/COD metrics.
- Added offline staff attendance, payroll, account balances, and bank/MFS/cash transfers.
- Added manual online order intake, stock reservation, fulfillment status, courier reference, RTO stock disposition and COD payout tracking.
- Expanded reporting from 9 CSV exports to **74 actual-data report definitions** with search, date filtering where applicable, Excel-compatible CSV, print and PNG exports.
- Added professional invoice preview with business branding, A4 print, invoice PNG download and native image sharing where supported.
- Added customer due reminder message composer and opt-in gateway-ready CSV export (no automatic sending).
- Added installable PWA manifest, static assets offline caching and POS deep links.
- Preserved the original offline POS bundle and verified its embedded JS syntax.

Validation: Node business regression tests, original POS syntax checks and Vercel static production builds. Full real-browser and physical-hardware E2E testing remains open.

## v2.1 beta

- Purchase and return workflow, supplier/customer ledgers, pricing, stock alerts, basic reports, Code 39 label print and complete backups.

## v2.0

- Responsive photo catalog and barcode checkout, kitchen tickets, dashboard, analytics, held orders, invoices and print animations.
