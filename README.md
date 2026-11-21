# OarkieOS (formerly Posora POS)

**Retail / Restaurant POS + Business Suite — v2.1 beta**

OarkieOS is an offline-first point-of-sale app and business back-office toolkit. The original checkout app remains an archived, single-file HTML distribution. New back-office features are modular JavaScript/CSS components attached to the live homepage.

**Live production:** https://oarkieos.vercel.app/  
**Source:** private GitHub repository \`findmojahid-tech/oarkiepos\`

## v2.1 Business Suite

Open the live app and choose **↗ Business Suite** in the lower right. The new module works on real businesses created from the POS business menu; the **Sunday Supply demo is intentionally excluded**.

This beta includes:
- Business overview, current recorded sales and actionable low-stock/expiry alerts
- Product cost, retail/wholesale prices and editable reorder levels
- Supplier setup, purchase entries and purchase returns (updating the same POS stock record)
- Supplier payable balances and partial payments
- Customer ledger, new dues and manual collections
- Manual income and expenses by Cash, Bank, bKash, Nagad or Card
- Invoice-linked full/partial returns, inventory restock or damage disposition
- Printable Code 39 barcode label sheets (A4)
- CSV reports: sales, stock, purchases, supplier balances, customer dues, cashbook, sales returns, purchase returns and estimated product profit
- Full original-format JSON backup, including new back-office data

The current POS still provides barcode checkout, unit-aware products, held sales, restaurant tables/kitchen tickets, dashboard, receipt history and Studio/Ledger 58 mm, 80 mm and A4 invoice printing.

## Data safety and migration

**This is not yet a cloud multi-tenant system.** Every business is stored in the browser's IndexedDB. Business profiles in the same browser are not password-protected; a different device will not automatically synchronize data.

The Suite saves its additional data in the existing \`posora-offline-register\` IndexedDB store under the business record's \`backOffice\` property. Purchases, supplier returns and sales returns update stock in that same atomic IndexedDB transaction; the POS business \`revision\` is incremented.

**After every Business Suite save, hold or complete any open POS cart and reload the page**. This synchronizes the existing React checkout's cached state. Do not bypass a revision warning by resetting data.

Use **Business Suite → Reports → Download complete business JSON** regularly, and store backups outside the browser. New v2.1 backup exports include the \`backOffice\` property, and the current live import flow preserves it on restore.

Upgrading an older offline \`Posora-POS.html\` file does **not** automatically install the new Suite. The independent legacy file remains the v2.0 backup release.

## Testing

Run \`npm test\` to validate the existing inline POS JavaScript, modular scripts, money calculations, purchase/return constraints, supplier credits, barcode patterns and backup integration.

Run \`npm run build\` to produce the deployable \`public/\` folder. Vercel uses \`public\` as its static output.

## Important beta limitations

- No SaaS login, staff permissions, authenticated cloud tenancy or cross-device sync yet.
- POS invoice totals currently do not include standalone Business Suite supplier/customer ledger entries.
- Returns are recorded separately, with refunds not automatically transferred through external payment providers. Original POS analytics remain gross-sales based.
- Product profit is an estimate from **current** purchase cost, not historical cost layers.
- Customer due transactions in the Suite are manual entries; they are not automatically created from existing POS cash sales.
- Expiry dates currently apply per product, not lot/batch.
- SMS gateways, payroll, native mobile apps, courier APIs, online storefront orders, account reconciliation and 40+ certified reports are **not yet shipped**.
- Physical 58/80 mm printer and barcode scanner / barcode label verification remain pending.
- Keep original source workspace (unbundled React/TS, assets and build configuration) separately if available. This GitHub repo still includes the distributable HTML bundle, not its original editable React project.

The next modules should include purchase-cost history, sales credit checkout integration, due settlement, secure authentication, cloud isolation and e-commerce fulfillment.

See \`docs/ROADMAP.md\`.
