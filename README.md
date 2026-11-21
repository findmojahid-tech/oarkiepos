# Posora POS

**Offline Point of Sale — v2.0 distribution snapshot**

Posora is a responsive, offline-first POS for retail/grocery, restaurant/cafe and service businesses. Businesses in one browser profile have separate catalogs, sales and receipts.

> **This repository currently archives the distributable HTML application, NOT the original editable React/TypeScript development project.** Export the original workspace (components, styles, tests, package.json, lockfile, assets and build configuration) into this private repository before further major development.

## Run offline

1. Download `Posora-POS.html` and place it in a permanent folder.
2. Open it in Chrome or Edge on Windows or macOS.
3. Open the sample business menu (**Sunday Supply**) and select **Create business**.
4. Add items and optional pictures, SKU/barcode and stock under **Catalog**.
5. Use **Checkout**, **Orders**, **Analytics** and **Invoice & print**.

See `Start-Here.txt` for Bengali instructions and the offline upgrade procedure.

## v2.0 features

- Photo catalog, barcode/SKU search, product/weight/liquid/service units
- Responsive checkout, discounts, cash change and held orders
- Cash, bKash, Nagad and card payment recording
- Restaurant tables and kitchen tickets
- Dashboard, analytics and historical receipts
- Studio/Ledger templates; 58 mm, 80 mm and A4 print layouts; animated printer preview
- Local-browser business storage with JSON backup/restore

## Data protection

**Sales data lives in the user's browser, not in this repository.** Regularly export business backups, keep a second copy off-device, and test restoring them. Clearing browser data may remove local records. Do not commit real customer backups, business exports, personal information or secrets.

Business switching inside one browser is not cloud multi-tenant isolation. No account login, team permission enforcement or multi-device synchronization should be assumed from this offline build.

## Verify bundle

Run `node scripts/check-bundle.mjs` to check the presence and syntax of embedded executable scripts and ensure no remote runtime scripts are required. This does **not** replace real barcode scanner, printer, checkout, security, or backup restore testing.

## What remains

The original delivery reported successful software checkout and PDF print-layout verification. **Physical barcode scanners and thermal printer hardware still need tests.** See `docs/ROADMAP.md` for the recommended launch and e-commerce priorities.

**Version:** v2.0 offline release, delivered November 21, 2026.
