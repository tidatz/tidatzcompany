# Master Blueprint traceability baseline
This is a partial index; see docs/foundation-release.md for incremental release evidence. It is not a complete transcription or acceptance certificate. The 983 recorded decision leaves are expanded in docs/decision-matrix.tsv from docs/approved-decisions.json. Detailed acceptance criteria and evidence still need implementation-level verification. No service is operationally verified. See docs/oms-release.md for gated OMS structures and service plan previews.

| ID | Scope | Implementation evidence | Acceptance outstanding |
|---|---|---|---|
| D001 | Technology and digital marketing company; business solutions and academy; internal AI OMS | Existing public website retained; dashboard links and bilingual workspace | public production smoke test |
| D002 | One verified account, two free dashboards, intent landing, multiple isolated businesses, separate founder access | db/foundation.sql, dashboard/, database isolation regression; login API tests | SMS provider and phone-auth decision; real account/MFA E2E |
| D003 | Seven departments; on-demand, managed, custom and academy models | src/service-catalog.mjs + 30 database catalog rows (three departments only) | remaining catalog and commercial models |
| D004 | Readiness, optional diagnosis, hybrid ordering, risk approval, dashboard delivery, scope revisions | catalog and workflow rules; customer interest persistence and audit; unit and DB tests | trusted evidence, persistence, payment, approvals, recovery, E2E |
| DM01 | Strategy, hybrid research, tiered, dashboard/document, optional execution | catalog and planned workflow | strategy deliverables and verified research |
| DM02 | Social management, delegated/OAuth, bounded publishing/community, packages | catalog and planned workflow | integrations, approval, reports |
| DM03 | Meta ads, direct billing, bounded optimization, adaptive tracking | catalog and planned workflow | authorized launch, spend and conversion verification |
| DM04 | Google ads, both billing models, landing readiness, bounded bidding | catalog and planned workflow | provider, tracking, billing reconciliation |
| DM05 | TikTok ads, bounded creative testing, optional Spark | catalog and planned workflow | regional eligibility, API, tracking |
| DM06 | SEO audit, implementation, ethical authority, adaptive reporting | catalog and planned workflow | crawl, QA, authorized changes |
| DM07 | Shared content engine, hybrid production, multilingual, rights | catalog and planned workflow | production, licensing, distribution |
| DM08 | Email, strict consent, sender authentication, suppression | catalog and planned workflow | provider, deliverability, opt-out tests |
| DM09 | WhatsApp official platform, consent, commerce, escalation | catalog and planned workflow | official API, templates, payment verification |
| DM10 | CRO, evidence prioritization, bounded experiments, no dark patterns | catalog and planned workflow | experiment and tracking validation |
| TS00 | Shared software engineering OS, adaptive SDLC, risk approvals | None | engineering, deployment, security and handover gates |
| TS01 | Business websites, customer domains, adaptive CMS, basic SEO | catalog and planned workflow | website delivery and ownership |
| TS02 | Landing pages, funnels, conversion tracking, ethical design | catalog and planned workflow | publishing and conversion QA |
| TS03 | Commerce, inventory, checkout, verified settlement and fulfillment | catalog and planned workflow | transaction and isolation tests |
| TS04 | Web applications, modular features, adaptive tenancy and auth | catalog and planned workflow | application delivery and security |
| TS05 | Custom software, deterministic logic, controlled migration | catalog and planned workflow | migration, licensing, acceptance |
| TS06 | Business management systems, unified data, strict accounting, training | catalog and planned workflow | modules, financial and stock integrity |
| TS07 | Website maintenance, backup restore, monitoring and rollback | catalog and planned workflow | decision values recorded; restore tests |
| TS08 | Performance optimization, comparable measurements, regression | catalog and planned workflow | decision values recorded; performance tests |
| TS09 | API integration | catalog and planned workflow | decision values recorded; integration tests |
| TS10 | Security audit, strict authorization, bounded tests, remediation | catalog and planned workflow | scope, evidence, recovery and specialist gates |
| BC00 | Shared creative engine, brand knowledge, asset governance | None | creative workflow and rights |
| BC01 | Brand strategy, evidence, approved positioning | catalog and planned workflow | research and approval |
| BC02 | Brand identity, tokens, accessible typography, licensing | catalog and planned workflow | identity asset validation |
| BC03 | Logo design, genuine vector masters, rights and variants | catalog and planned workflow | vector and similarity checks |
| BC04 | Graphic design, editable layers, print preflight, bulk limits | catalog and planned workflow | exports and editing tests |
| BC05 | Social designs, platform specs, shared calendar | catalog and planned workflow | platform and creative QA |
| BC06 | Copywriting, verified facts, localization, versioned editor | catalog and planned workflow | factual and rights verification |
| BC07 | Sales copy, evidence, ethical offer engineering | catalog and planned workflow | commercial approvals and claim checks |
| BC08 | Video, structured timeline, consent, continuity and export | catalog and planned workflow | rendering, rights and cost tests |
| BC09 | Product creative, verified SKU identity, packaging and rights | catalog and planned workflow | identity accuracy and production QA |
| BC10 | Living brand governance, versioned rules and tokens | catalog only; design approval not recorded | approval and all implementation gates |

## Release policy
- No client-supplied evidence may authorize privileged actions.
- No secrets or customer records in this public repository.
- No provider or paid plan selected implicitly.
- All services remain disabled until trusted evidence and founder authorization exist.
- D005–D008 and detailed remaining departments are not complete designs.
- CI success alone is not production acceptance.

Dashboard architecture correction: see [UI architecture and verification boundaries](ui-architecture.md). D001–D004 navigation and customer interface are implemented with explicit public previews; verified onboarding, Founder access and service execution remain gated.

Backend workflow release: see [persistent request workflow, SMS provider and runtime verification](backend-workflow-release.md). All 29 approved service designs now have durable ordered plan templates (248 step definitions), with actual SQL regression materialization/withdrawal and tenant isolation. The decision matrix retains 983 leaves; no execution, pricing, artifacts or unverified service outputs are marked complete. eHub SMS provider is selected; actual activation is blocked pending credentials, signed callback setup, live OTP tests and capped budget. The previous baseline table was restored verbatim so prior service acceptance requirements are retained.
