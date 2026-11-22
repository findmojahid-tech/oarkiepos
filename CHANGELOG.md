# OarkieOS Changelog

## v3.2.0-beta.1 — Black-and-white POS, invoices & operational checkout

- Rebuilt Invoice Studio with screenshot-reference A4 invoice/challan layouts, monochrome thermal receipts, return memos and real barcode.
- Added print modal with printer animation, document template switching, export PNG, native share and per-business logo/branch/signature branding.
- Reworked Workspace and original legacy POS UI palettes to black and white while leaving product photos unchanged.
- Added invoice-linked product exchange workflow with stock adjustments and payment-difference records.
- Added advanced checkout with retail/wholesale, item/invoice discount, VAT, shipping, split payments, cashier attribution and customer credit — preserving existing IndexedDB business data and original POS counter.
- Extended legacy receipt parser to accept Split, Due and Bank payment entries without changing the original checkout choices.
- Reporting expanded from 77 to 83 data-backed report types, with genuine XLSX Excel exports in addition to CSV, print and PNG.

**Release status:** source branch ready for review and tests; Vercel deployment daily quota currently prevents publishing the latest commit. Physical print and scanner tests still pending.

## v3.1.0-beta.1 — Reliability, backup restore & daily settlement (2026-11-22)

- Added safe full-backup validation and non-destructive restore-as-new-business UI, including fresh browser support.
- Restored businesses retain POS receipt history, stock, ledgers, invoices, metadata and correct next serial number.
- Added salary installment payments, outstanding payroll guard, balance history and cashbook postings.
- Added end-of-day cash closing with signed variance, once-per-day guard and account movement breakdown.
- Reporting expanded to 77 report types.
- Prepared isolated Supabase RLS schema, not deployed or connected to production.
- Tested 35 automated regressions plus new browser-storage restore and salary/cash flow simulation.

**Still beta:** no dedicated cloud database/auth, no real multi-device sync, no official SMS/courier APIs, no hardware printer certification.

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
