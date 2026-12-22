# Foundation release (D001–D004, partial)

## Actual scope
- Preserve existing public company site and brand; wire Sign In and Get Started to workspace.
- Supabase schema: profiles, businesses, CRM contacts, service inquiries, public catalog, Academy goals, founder identities, metadata-only audit events, private zero-cost execution lock.
- Customer data is tenant-isolated through RLS; verified identity required. Founder is a separate DB membership, requires AAL2, read-only, not automatically granted. No staff roles or AI execution.
- 30 catalog records, 29 approved designs, BC10 review. All execution pending readiness; interest is not an order, invoice, payment, or delivery.
- English/Swahili workspace, one identity, business/Academy tabs. Academy goals only.
- Browser has only project publishable key, no secret keys. Session held in memory, sign in again on reload.
- D002 amendment: email/password, then SMS OTP phone verification. Public account access and registration are locked in frontend and database pending configured Bulk SMS provider, confirmed phone settings, real OTP test, recovery and MFA. Email ownership is not inferred from an unverified login identifier. Founder identity is not yet provisioned.
- CRM no outreach, marketing consent, imports, team roles, or automated stage changes yet.
- No AI provider, payment gateway, delivery execution, full digital Academy, or production service activation is claimed.

## Database migrations and evidence
`db/foundation.sql`, `db/hardening.sql` and `db/sms-auth-gate.sql` are exact human-readable SQL sources applied via the existing Supabase project management connector (CLI unavailable). `db/foundation-regression.sql` is transactional and rolls back synthetic data; run only through authorized DBA tools. Security advisor flags the pre-existing RLS event-trigger function; hardening revokes unnecessary RPC execution and consolidates equivalent SELECT policies. Private execution lock has no policies by design.
