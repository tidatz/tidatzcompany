# OMS foundation and workflow release (partial, locked)

## Implemented
- Additive private provider/readiness registry, persistent work-order, approval, quality-evidence, acceptance, payment-receipt, delivery metadata, job and cost-event tables. Customer access is read-only to own authorized orders, approval records, and delivered artifact metadata; Founder remains separately protected by SMS readiness and AAL2.
- Actual database guards reject order creation when service readiness/global execution is closed and reject job insertion without ready provider/order/scope. Private database transition guard checks allowed stages, actual agreement/payment/QA/approval/delivery/acceptance evidence; scope and quote are immutable until a dedicated amendment workflow. No external runtime identity is provisioned.
- Deterministic server-side policy functions evaluate exact risk/action digest, approval scope, readiness expiry, order ownership, agreements/payment, verified providers, retries/idempotency, consent, recovery, deployment QA and bounded integer costs. The pure decision module does not grant authority or call providers. A private database claim function serializes the global spend lock, atomically reserves estimated cost, and leases an eligible pending job; no worker is provisioned, and runtime concurrency/settlement tests are required before unlock.
- Shared planner produces distinct planned task sequences for 29 approved services, explicit optional external actions, evidence requirements, QA and delivery. It does not claim each decision is implemented; those are tracked individually in the matrix. BC10 remains pending approval.
- Public catalog workflow previews show steps only. No implementation or delivery status is simulated.
- User-selected Snippe.sh: server-only HMAC authentication, freshness validation, read-only payment-status fetch and exact intent/amount/currency reconciliation; a private unique event inbox and receipt constraints. No live credential, webhook route, collection, payout, or refund is configured. A signed event or mock fixture cannot mark an invoice paid. Atomic persistence and real provider tests are still required.
- AI provider not available (user explicitly instructed engines only, no activation). Execution and spend remain locked at zero.
- SMS: email/password + required phone OTP selected, provider and verification still pending. Account registration/access, Founder provisioning and real customer workflows remain disabled.
- Current public site remains in existing GitHub/Vercel project; no new paid resource or provider purchase.

## Verification
`db/oms-regression.sql` was run in a transaction against existing project. It exercises the database's closed service/worker/provider gates, zero spend, and direct client privileges, then rolls back synthetic fixtures. JavaScript tests validate deterministic policies, source-derived preview generation, and mock-only Snippe HMAC/reconciliation. A mock-only test is not an external integration or payment verification.

## Remaining gates
Complete and verify the execution worker, concurrent lease and reservation settlement, provider adapters, actual artifact storage, QA evidence and receipts; build actual service-specific execution modules and tests; configure customer SMS and Founder MFA; finish BC10 decisions and remaining blueprint; do not activate any service before its own end-to-end evidence and explicit authorization.
