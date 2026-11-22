# OarkieOS Release Gates and Pending Features

## Shipped in v3.0 beta (offline local browser)

- [x] Original Posora v2 checkout preserved on separate /pos.html route
- [x] Visible workspace homepage with advanced navigation
- [x] Purchases / purchase returns / stock / supplier balances
- [x] Retail/wholesale pricing, low-stock and expiry thresholds
- [x] Customer due/collection ledger and manual expense entries
- [x] Cash/Bank/bKash/Nagad/Card recorded movements and transfers
- [x] Invoice-linked sale return guards and stock disposition
- [x] Staff directory, attendance and local payroll
- [x] Manual online orders with safe stock reservation, courier reference, COD, RTO
- [x] 74 data-derived report types with CSV, printing and PNG export
- [x] Additional Invoice Studio with print, PNG and native sharing
- [x] Manual due-SMS drafts/export, installable PWA manifest and offline static cache

## Must pass before selling as reliable production POS

- [ ] Test full browser click-through for every back-office module and new first-run onboarding
- [ ] Backup and restore v1/v2/v3 with multiple businesses and older receipts
- [ ] Physical barcode scanner, Code39 labels, 58/80mm thermal printer and A4 printing
- [ ] Offline/online PWA network transition and database schema compatibility
- [ ] Concurrent tab transactions, stale cart detection, and anti-duplicate invoice tests
- [ ] Payment and return reconciliation, different devices and mobile viewport QA
- [ ] Real historical cost method (FIFO or weighted average) for certified profit reporting

## Cloud SaaS / multiple commercial customers

- [ ] Authentication, reset/invite and audit logs
- [ ] Backend-enforced roles and business-level multi-tenant isolation
- [ ] Multi-device sync with conflict resolution and idempotency
- [ ] Plans, subscription billing, onboarding and account migration
- [ ] Backups, database monitoring and disaster recovery

## E-commerce integrations

- [ ] Courier API onboarding (Steadfast, Pathao, REDX), live tracking and payout statement imports
- [ ] WooCommerce / Shopify integration and inventory stock sync
- [ ] Facebook/WhatsApp authorized API order intake
- [ ] Formal RTO/refund/partial exchange workflow and reconciliation

## HR, SMS and accounting

- [ ] Attendance validation, shift rules and per-staff access rights
- [ ] Secure company payroll approval, deductions and payout reconciliation
- [ ] Authorized SMS gateway with consent/opt-out, send logs and quota
- [ ] VAT and shipping integrated in legacy checkout, not merely online-order charges
- [ ] Financial audit double-entry bookkeeping, profit by staff, detailed cost history

Each unchecked item is currently **not implemented and must not be marketed as shipped**.

## v3.1 reliability progress

- [x] Dedicated Backup & restore UI (non-destructive restore to new business)
- [x] Fresh-browser restore into v1 IndexedDB stores
- [x] Payroll partial payment and salary balance reconciliation
- [x] End-of-day cash closing and cash variance reports
- [x] Supabase RLS schema draft (not deployed)
- [ ] Dedicated OarkieOS Supabase project, user authorization and secure cloud tenancy
- [ ] Live-device QA for backup restore across Chrome/Edge/Safari and hardware scanners/printers
- [ ] Server-verified cross-tenant isolation and eventual-consistency sync tests

## v3.2 progress — Implemented in feature branch

- [x] Reference-structured monochrome A4 Invoice and Delivery Challan
- [x] 58/80mm monochrome thermal receipt layouts
- [x] Real Code39 invoice number barcode
- [x] Invoice branding (logo, branch, address, notes and signatures)
- [x] Animated printer dialog and browser print flow
- [x] Print preview, PNG download and native image sharing on supported browsers
- [x] Invoice-linked exchange with quantity, stock and payment-difference checks
- [x] Advanced checkout with item discounts, wholesale/retail tiers, VAT, shipping, split tender and invoice-linked customer due
- [x] 83 actual-data report definitions including staff, VAT and exchange
- [x] True offline XLSX export for report spreadsheets
- [ ] Physical printer and barcode/scanner hardware validation
- [ ] Authenticated staff roles and server-enforced business data boundaries
- [ ] Official bulk SMS provider connection, consent and delivery status
- [ ] Real online marketplace/courier API integration
- [ ] Production native Android/iOS apps (PWA beta is present)
- [ ] Verified cloud synchronized multi-device accounts
