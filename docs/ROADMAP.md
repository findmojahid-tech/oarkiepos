# Posora roadmap — from offline POS to commerce OS

## P0: Sellable reliability
1. **Automated, restorable backups** with timestamps and backup validation; never rely on browser storage alone.
2. **Physical printer & scanner tests** on actual Windows/Mac hardware: 58 mm, 80 mm and A4.
3. **Cash reconciliation** (cash drawer opening, closing, counted cash vs expected cash).
4. **Cashier roles & audit log** for refunds, cancellations, discounts and stock adjustments.
5. **Purchases, cost price and inventory movements**: restocks, suppliers, low-stock alerts, returns.

## P1: E-commerce (priority for Bangladesh sellers)
1. **Unified order inbox:** website, manual Facebook/WhatsApp orders, API-linked Shopify/WooCommerce where supported.
2. **Unified inventory:** reserve/release stock consistently across store and online channels; protect against offline sync conflicts.
3. **Courier integrations:** approved API bookings, shipping labels, tracking and retries.
4. **COD settlement reconciliation:** receivables vs courier payouts, fees, undelivered and returned orders.
5. **Packing scan verification:** prevent wrong products, quantities and size/color variants.
6. **Returns/RTO and exchanges:** lost shipping, damaged stock, restocking and customer refunds.
7. **Net profit per order and channel:** cost of goods, packaging, shipping, payment fees, return costs and actual ad spend when data exists.

## P2: Cloud multi-tenant SaaS
1. Individual accounts, authenticated businesses, enforceable server-side roles and tenant-level authorization.
2. Secure multi-device sync with offline queue, idempotent order IDs and conflict resolution.
3. Branches, warehouses, inventory transfers and multi-location order routing.
4. Subscription billing, plan limits, customer onboarding and account recovery.
5. Bengali business assistant grounded in actual sales, stock, supplier and financial records.

## Release criteria
- No duplicated/missing orders during offline-to-online recovery.
- Refund, discount and split-payment totals reconcile.
- Backup restore from v1 and v2 works after browser restart.
- All print formats pass real hardware tests without cropping.
- Customer/business backups and secrets are never committed to the Git repository.
- Cross-tenant data access is blocked by automated authorization tests before SaaS launch.
