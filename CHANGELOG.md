# Changelog

## v2.1.0-beta.1 — Business Suite (2026-11-22)

- Integrated non-destructively with the existing offline POS checkout.
- New business overview and low-stock / product-expiry alerts.
- Cost, retail/wholesale pricing metadata and price-tier switch.
- Supplier ledger, partial payments, purchase stock entries and purchase returns.
- Customer profiles, manual due/collection ledger and manual cashbook.
- Original-invoice-linked sales returns, partial refunds, restock or damaged stock handling.
- Code 39 SVG barcode labels in an A4 print sheet.
- Nine CSV report categories, estimated product margin and complete business JSON export.
- Core shop revision protection; reload notice after every back-office mutation.
- Existing backup restoration patched to preserve back-office records.
- Node tests covering amount precision, stock changes, return limits, supplier credits, Code 39 patterns and legacy script parsing.

**Beta only:** no hardware print certification, cloud accounts, automatic bank settlement, SMS, employee payroll or e-commerce API connectivity.

## v2.0 — Offline distribution (2026-11-21)

- Responsive photo-catalog checkout and barcode/SKU search
- Refined dashboard, analytics and saved receipt history
- Studio / Ledger invoice styles with 58 mm, 80 mm and A4 layouts
- Invoice preview with printer animation
- Discounts, cash change, held sales, restaurant tables and kitchen tickets

Originally reported tested in previous handoff: checkout and six invoice/PDF print layouts. Physical printer and actual scanner tests remain pending.
