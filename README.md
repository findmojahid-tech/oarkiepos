# OarkieOS Business Workspace

**Version 3.2.0 beta — Retail POS + offline business management**

**Public website:** https://oarkieos.vercel.app/  
**Private GitHub:** https://github.com/findmojahid-tech/oarkiepos

OarkieOS uses the existing Posora v2 checkout application and its IndexedDB records, expanded with a visible full-screen business workspace. The POS counter is available at `/pos.html` while the main `/` homepage displays the management dashboard.

## Start using it

1. Open `/pos.html` and create a real business using the existing business switcher (Sunday Supply is an unsaved demo).
2. Add catalog items and record sales as usual.
3. Open `/` or choose **↗ Workspace** from the POS screen.
4. Use the expanded sidebar: Overview, POS, Orders, Invoice Studio, Inventory, Purchases, Online Orders, Suppliers, Customers, Income & Expenses, Payment Accounts, Staff & Payroll, SMS Reminders, Returns, Barcode Labels and Reports.
5. Export **complete business JSON backup** frequently from the Reports area.

These routes share the **same browser origin and IndexedDB database**. A POS checkout and a Workspace back-office transaction cannot simultaneously edit a stale cart safely: after a back-office save, hold the cart and reload the POS.

## Implemented business features

- **Core POS preserved:** barcode checkout, discounts, held orders, restaurant tables and kitchen tickets, cash/MFS/card payment recording, invoice history, printer animation and 58/80 mm + A4 Studio/Ledger printing.
- **Dashboard:** recorded POS transactions, delivered online totals, outstanding COD, dues, expense totals, low-stock alerts, product expiry alerts, and 14-day actual-sales trend.
- **Inventory & purchasing:** cost prices, retail/wholesale tiers, stock thresholds, purchases, supplier balances, supplier payments and purchase returns with transactional stock movement.
- **CRM & accounts:** customer profiles, manual due ledger and collections; cash, bank, bKash, Nagad and card movements, opening balances and account transfers.
- **Returns:** original POS invoice-linked returns, anti-double-refund checks and restock/damage disposition.
- **Online orders:** manual Facebook/WhatsApp/Website/Instagram/Phone orders, shared stock reservations, order status workflow, manual courier tracking, RTO disposition, COD payout tracking and courier fee calculation.
- **HR (offline only):** staff directory, check-in/out attendance, monthly payroll and posted salary payments.
- **Reminders:** draft due SMS on a compatible device and export a due reminder CSV to an approved gateway. Sending SMS automatically is *not* implemented.
- **Invoices:** additional branded Invoice Studio preview, A4 print, high-resolution PNG image export, native image sharing where supported and editable business address/phone/footer.
- **Reports:** 77 actual-record-based report definitions covering sales, product/category revenue, inventory, expiries, purchases, customer/supplier balances, finance, staff, returns, online delivery and estimated profit. Search, date-filtered views when date columns exist, print, Excel-compatible CSV and PNG exports. Reports with no data show no records rather than fabricated values.
- **Mobile PWA beta:** web app manifest, installable interface and static asset service worker for offline use, subject to device compatibility.

## Data protection

**No cloud login or multi-tenant backend has been implemented.** Each browser has its own independent IndexedDB businesses. Data does not automatically sync to other devices. Switching businesses in one browser is not a secure role boundary.

The same local data persists across `/` and `/pos.html` on the OarkieOS domain. Offline `file://` usage of the older standalone Posora-POS.html can have a different storage origin from the website; use an exported business backup to migrate.

Never put real customer backups, keys, SMS credentials or payment records into this GitHub repository. Preserve a second offline backup and test restore on a spare browser.

## Local development & verification

Run `npm test` for syntax checks and deterministic accounting/stock/report/receipt safety tests; `npm run build` produces the static `public/` distribution. CI builds the branch through Vercel.

**Still needing live device/browser QA:** full checkout and back-office E2E browser testing, restore between fresh profiles, USB/Bluetooth scanner, A4 and 58/80mm printer hardware, mobile PWA home-screen behavior.

**Not yet implemented:** secure server-side user roles, account authentication, real cloud synchronization, native Android/iOS app, real bulk SMS gateway, live courier booking API, direct WooCommerce/Shopify connectors, verified bank statements, historical FIFO COGS, tax-certified accounting, automatic invoice exchange workflow and production-scale tenant billing.

This version is a tested beta, **not a fully validated commercial SaaS**. See `docs/ROADMAP.md` for release gates.

## v3.1 reliability updates

- **Backup & restore** has its own workspace navigation entry. The full JSON export includes all local business records, and validated restore creates a completely NEW business without overwriting an existing one.
- **First-run restoration** works in a fresh browser without requiring manual business creation first, using the original Posora IndexedDB version 1 store/index layout.
- **Salary installments** can settle outstanding payroll over multiple dated payments with auditable cashbook postings and overpayment prevention.
- **Daily cash closing** records opening float, expected cash based on recorded same-day cash movements, physical cash counted and cash discrepancy. Once a day is closed, it cannot be closed twice.
- **77 reports** now include payroll installments, daily cash closing and recorded cash movements. Reports display stored data and are not bank-certified.
- **Cloud isolation draft** in cloud/schema-draft.sql uses Supabase RLS but is NOT deployed. Dedicated Supabase project selection and permission are required.

Data is still local to the browser. Invoice printer/scanner hardware, multi-device sync, payment providers, and trusted staff authentication have NOT been verified or activated.

## v3.2 monochrome printing

Navigate to **Invoice Studio** in OarkieOS Workspace (or use the new **Invoice Studio** shortcut from the preserved POS screen). Choose A4 Invoice, A4 Delivery Challan, 58mm Receipt or 80mm Receipt. The structure is inspired by customer-supplied screenshots, with an independently styled monochrome system. You may upload a compressed logo, change merchant/branch details, and print/PNG-export/share the selected document. PDF can be saved from the native print dialog. Printer animation reflects print intent, **not verified physical output**.

**Exchange management** in Returns now validates the original invoice quantity and stock, adjusts replacement stock atomically, records manual settlement, and prevents duplicate exchanges. Manual sales-to-staff attribution supports staff-wise estimated profit reports. Review `docs/FEATURE-COVERAGE.md` for all original requested Bengali POS features and explicit limitations.
