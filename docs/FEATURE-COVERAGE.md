# OarkieOS — requested feature coverage (v3.2 Beta)

This table describes **actual existing local-browser functionality**, not promised features. Complete independent merchant SaaS needs a dedicated authenticated backend and provider credentials.

| Requested feature | Status | Actual implementation / limitation |
|---|---|---|
| Today's sales dashboard | Implemented | Recorded POS sales and online deliveries; offline local business |
| Barcode-scanning POS counter | Implemented in preserved POS | SKU/barcode search; real hardware scanner verification still required |
| Hold / recall bills | Implemented in preserved POS | Hold and recall checkout |
| Retail / wholesale pricing | Implemented | Business Suite price-tier switching; hold cart and reload after change |
| Discount, VAT, shipping | Partial | Original POS supports discounts. New invoice renderer prints VAT/shipping **only if present on the saved sale**. Checkout VAT and shipping calculations need separate integration; no amounts are fabricated |
| Invoice print, download image, share | Implemented in Invoice Studio | Four monochrome reference-matched layouts, A4/58mm/80mm preview/print, layout-specific PNG image, native share on supported browsers; 58/80 thermal printer hardware verification pending |
| Return and exchange against invoice | Implemented (local) | Original POS sales return plus new transactional exchange, restock and settled price difference; original invoice remains immutable |
| Barcode-label printing | Implemented | Code39 printable labels; physical scan QA pending |
| Stock, low stock, expiry | Implemented | Product-level stock and expiry dates; not batch-level expiry |
| Purchase and purchase return | Implemented | Updates shared inventory and supplier ledger |
| Customer/supplier ledger | Implemented (local) | Manual due and payments |
| Due collection, supplier payments | Implemented (local) | Manual records; no payment-provider confirmation |
| Income and expense entries | Implemented | Manual records and accounts |
| Cash / bank / MFS accounts | Implemented (local) | Cash, Bank, bKash, Nagad, Card, transfer and cash closing; no bank statement sync |
| Staff attendance and salaries | Implemented (local) | Directory, check-in/out, monthly payroll, partial payments; not secure access control |
| Bulk SMS and due reminders | Partial | SMS drafts and consent-controlled CSV export. Automatic bulk sending requires licensed gateway and delivery feedback |
| 40+ reports, Excel/print/image | Implemented | 81 actual-record-derived report definitions and exports; values depend on available data |
| Invoice/product/staff profit | Implemented as **estimates** | Current-cost estimates; staff reports require manual attribution to saved invoices. Not FIFO/historical accounting |
| User roles and permissions | Not production-ready | Role names in staff directory are **not authenticated or server-enforced**. Requires isolated cloud auth/RLS |
| Mobile app beta | Partial | Mobile-responsive offline PWA shell; not native Android/iOS app |

## Invoice references

The attached references guide the **structure**, not the colors:
- A4 **Invoice:** logo left, document title and company right, customer/details/barcode, product grid, paid/due, remarks, and three signature lines
- A4 **Delivery Challan:** same header and parties, quantity-only item table, item count, total quantity and signed receipt
- **58/80mm Thermal Receipt:** centered business identity, invoice code, cashier/date, customer, items/qty/amount, payment and barcode
- A **monochrome print popup** offers template selection with a printer/receipt CSS animation; the print dialog is the authoritative printer action

## Commercial release blockers

1. Dedicated Supabase project + secure login, business tenancy, RBAC and encrypted multi-device sync
2. Correct VAT/shipping checkout integration and return/refund reconciliation
3. Real bulk SMS provider consent/compliance, quotas and delivery log
4. Courier/shop integrations and verified COD settlement, where needed
5. Real-device scanner/thermal printer/mobile QA, backups and restores
6. Profit by historical purchase costs and per-user access/audit trails

Do not claim all features completed before these gates pass. The existing POS source remains packaged as a single-file React bundle, and replacing it without verified tests risks data loss.
