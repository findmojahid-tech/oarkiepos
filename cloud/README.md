# Dedicated OarkieOS Cloud SaaS — security gate

The SQL schema in this folder is **prepared, not deployed**. OarkieOS production still stores businesses locally in the browser.

The connected Supabase account has two inactive projects unrelated to OarkieOS. Do not reuse these. A dedicated OarkieOS project requires the owner to choose the organization and approve any applicable cost.

## Authorization foundation

- Workspaces owned by a verified account; self-service owner membership bootstrap only.
- Members read their own membership; no browser-side staff role edits or membership deletion.
- Append-only pending changes with unique operation IDs and strict workspace-scoped RLS.
- Public untrusted browser clients cannot directly update/delete financial events.
- No authorization from user-editable metadata or frontend-only role flags.

## Before enabling real cloud accounts

1. Create a dedicated Supabase project with explicitly chosen organization.
2. Verify Auth email settings, redirect URLs, reset passwords, signup throttles, and project data API grants.
3. Review and apply the schema only on the new project. Run Supabase security advisors and inspect all RLS policies.
4. Configure only publishable keys in browser; keep service-role keys server-side and never commit them.
5. Implement authenticated business creation, trusted invitations and tenant-safe member management.
6. Implement a validated server-side event processor for inventory, payments, refunds and payroll.
7. Implement offline event queue, sync deduplication, conflict resolution and explicit local data migration.
8. Test cross-user and cross-business forbidden access with independent accounts.
9. Test offline/online transitions, simultaneous cashiers, restore after crashes, invoice numbering and reconciliation.
10. Release cloud synchronization only after successful end-to-end and security tests.

**Important:** A stored pending event is not proof that a payment or order was processed. The schema alone is not a functioning cloud POS backend.
