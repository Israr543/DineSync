# Phase 2 implementation and verification ledger

## Implemented

- [x] Foundation. Strict TypeScript Next.js, migrations, PostgreSQL, fictional seed, opaque sessions and role checks.
- [x] Guest menu. Search, categories, popular items, modifiers, cart editing, server pricing and duplicate protection.
- [x] Dining operations. Table sessions, staff tickets, service requests and live polling. Staff can add one customized dish per manual order.
- [x] Settlement. Combined totals, equal split preview, cash and simulated payment selection, staff confirmation, closure, receipt and feedback.
- [x] Management. Category, dish and table controls, PNG and print, staff roles, history and export.
- [x] Reporting and platform. Financial and operational measures, daily series, rolling totals, rule-based insights, forecasts, lead review, plan assignment and restaurant suspension.
- [x] Local infrastructure. Docker, Compose configuration, Kubernetes, metrics, centralized logs, dashboard, alerts and a reviewed GitHub release workflow.

## Verification scope

Both local PostgreSQL databases migrated and seeded with two branches, 20 tables, 70 branch menu records, 1,166 orders and 1,158 payments. Tests exercise real concurrent requests to the database, financial rules, access and forecasts. The standalone production test server avoids development hot reloads. Five Vitest cases and four Playwright scenarios passed locally. A separate two-tenant case covers password rotation, access removal, restaurant suspension and cross-tenant denial. Browser checks cover guest customization, service, waiter, kitchen, simulated payment, feedback, sales reconciliation, owner dish management, table creation, PNG download, admin lead access and subscription gating. Screens were reviewed at desktop and mobile sizes.

The non-root Linux production image built successfully. Two replicas served /health locally and a second image rolled out. Docker Compose started healthy, the native Windows build passed, and 35 consecutive readiness checks succeeded during a local rolling update. Prometheus reported two application targets. Grafana rendered request rates, latency, error fraction, node CPU and memory, process memory and Loki output. See [live capture](evidence/grafana.png) and [dashboard export](../monitoring/dinesync.json).

## Still required for submission

- [ ] Obtain an independent review, pass the protected quality check and merge the feature PR. Check the actual Actions run, Trivy findings, GHCR package visibility and first published digest before grading.
- [ ] Verify end-to-end delivery from an approved version-change PR. The starting v1.0.0 is intentional. Local rollout testing does not prove GitHub-triggered deployment.
- [ ] Supply a reachable evaluation endpoint if the evaluator cannot use this local cluster. No public tunnel or cloud service is provisioned.
- [ ] Record the required unedited 3–5 minute live verification with the reviewer. Supply the recording and the student contribution record to the course.

## Limits and follow-up

This is a demonstration, not a production certification. The current auth implementation is a custom opaque-session service using bcryptjs. Carry out an independent security review before onboarding real customers. The low-tier menu workflow has no paid operations board. Staff use the Professional or Premium plans for live fulfillment and billing. Shared static table links depend on physical control of printed codes. Product photos are locally stored category illustrations and may represent multiple dishes. Staff changes, custom modifiers, concurrent QR joins, receipt printing, all browser engines, fresh-cluster bootstrap and recovery from failed migrations need further scenario coverage. The Linux container and Windows host were exercised. macOS was not independently tested.
