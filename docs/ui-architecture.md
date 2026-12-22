# Dashboard architecture correction (D001–D004)
The existing public company homepage and brand assets are preserved; the dashboard reuses the exact existing logo and navy/gold palette. This release separates the account portal from the Business and Academy workspaces. It does not change the previously approved service decisions or enable unverified operational functionality.

| Requirement | UI implementation | Verification / limitation |
|---|---|---|
| D001 TIDA TZ retained; AI operates internally | Homepage unchanged; customer dashboard shows customer work, not staff/AI internals; role-restricted Founder oversight | AI provider absent; execution and spend disabled |
| D002 one account, two customer dashboards | Account portal, intent-based route, separate navigation, shared in-memory session and language | SMS integration pending; authenticated production walkthrough cannot yet run |
| D002 multiple businesses | Tenant selector, isolated business/CRM/order/delivery queries; RLS remains authoritative | Public preview shows no tenant data; no sample identities or records |
| D002 free account, email/password + SMS | No charge to open account; forms hidden by default, onboarding switch false | Signup/sign-in disabled until SMS readiness and actual phone verification |
| D003 service portfolio | Live catalog for approved DM/TS/BC service definitions, filters and workflows; 30 rows, BC10 design review | Other departments await approved detailed workflows; no paid orders or execution |
| D004 readiness/diagnosis/order/approval/delivery/revisions | Customer service journey, read-only catalog and workflow, interest intake, tenant-scoped orders/approval and released delivery records | Interest is not an order; diagnosis, ordering, revision controls and file delivery not yet operational |
| Founder private access | Only server-returned matching founder membership (RLS requires verified phone and AAL2); route cannot confer privilege; no founder data in public preview | Founder enrollment/MFA and authenticated testing pending; private engine tables inaccessible |
| Academy | Distinct learning workspace, goals stored through existing RLS table, courses/certificates explicitly unavailable | Curriculum and enrollment not verified |
| Payment / AI governance | Snippe identified, no payment CTA; AI execution disabled | No credentials, charges, outcomes, or test results fabricated |

Public read-only previews are an implementation decision to allow the founder to inspect customer UI before SMS activation. No customer data appears in these previews, counts are shown as unavailable rather than invented. Service workflow titles remain in their source language pending validated localization. The existing traceability decision matrix remains unchanged; this correction does not convert design decisions to completed service execution.
