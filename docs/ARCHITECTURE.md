# DineSync architecture

## Decisions before implementation

The workspace was empty. One strict TypeScript Next.js application serves public pages, guest and staff clients, and JSON handlers. A modular monolith keeps the financial and ordering invariants in a single PostgreSQL transaction boundary. Prisma owns schema migrations. Guest and staff requests resolve separate opaque server-side sessions. Recheck memberships, plan and restaurant status on each call. Never derive a tenant from client input alone.

Use integer paisa, Asia/Karachi business days and UTC instants. Snapshot purchased items. A unique active-table index and transaction serialization guard concurrent writes. Use four-second polling for shared status. Seed only explicitly enabled demonstration databases. Report historical sales from settled payments and label synthetic history. Use a simulated payment adapter, no card data.

Build one non-root image for Compose and Kubernetes. The course explicitly requires Kubernetes, a reviewed GitHub workflow, GHCR, scanning, rolling deployment and Prometheus/Grafana/Loki. These take precedence over the general preference for minimal infrastructure. Use free local infrastructure for development and validation. Public URLs, student identities and evaluator evidence require real verified inputs.

## Delivery and runtime

![GitHub, registry, cluster and monitoring data flow](architecture.png)

[Scalable vector version](architecture.svg) · [Deployment instructions](DEPLOYMENT.md)

The browser sends same-origin JSON to a route handler. Role checks precede branch-aware reads and serializable writes. Guests are linked by a table token plus a visit-specific cookie. The kitchen accepts a confirmed ticket when preparation starts. Staff settlement closes the table and commits the payment and history together. All replicas share server-side sessions and counters.

The application ships a standalone Next.js runtime. The image runs the checked-in migration SQL under a PostgreSQL advisory lock. A GitHub release announces the desired digest. A namespace-scoped controller reads the release, so the development machine does not need to accept inbound traffic from GitHub. The cluster collects pod logs separately from application metrics.
