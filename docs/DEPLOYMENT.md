# Deployment

## Local Docker Desktop Kubernetes

Enable Kubernetes, select the docker-desktop context and verify kubectl get nodes. Install Helm for cluster monitoring. Use Node 22, Docker and a default storage class. Ports 31080 and 31081 must be free. The repository uses the dinesync namespace. The shared observability namespace supplies node metrics, kube-state-metrics, Loki and Promtail. For a new cluster only, run monitoring/install-prerequisites.ps1 with PowerShell or run its Helm commands directly. Skip it when those releases already exist. The chart versions reproduce this course environment. Reassess supported collectors and charts before any public use.

```sh
node scripts/setup.mjs
docker build -f docker/Dockerfile -t dinesync:local .
node scripts/cluster.mjs
kubectl --context docker-desktop apply -k k8s/delivery
kubectl -n dinesync get pods,svc
kubectl -n dinesync rollout status deployment/web
```

The helper reads the private .env and streams a Secret to kubectl. PostgreSQL has a PVC and one replica. The application uses a non-root Node process, two replicas, readiness and liveness probes, and rolling updates with zero unavailable pods. A shared database lock serializes schema application and optional demo seeding. For local edits use a unique tag and kubectl set image deployment/web web=dinesync:TAG -n dinesync. A published release takes precedence if the controller is running.

Visit [DineSync](http://localhost:31080), [readiness](http://localhost:31080/health), [metrics](http://localhost:31080/metrics) and [Grafana](http://localhost:31081/d/dinesync/service-health). Grafana credentials are in the private setup file described in the README. For Prometheus run `kubectl -n dinesync port-forward svc/metrics 9090:9090` and open http://localhost:9090/targets or /alerts. Request metrics begin on the first API call. Allow two or more scrape intervals for rates. Loki collects stdout and stderr using the shared Promtail daemon. Filter logs with the dashboard search field. The 5xx alert evaluates the two-minute error fraction and fires after two minutes above 5%. A second rule detects missing targets. These are local alert rules without external notification delivery.

## Temporary HTTPS demo on Windows

Use this optional helper on Windows x64 with the local Kubernetes deployment running on port 31080 and fictional data only. Anyone with the URL can interact with the demo, including submitting orders. Staff pages still require sign-in. The helper forwards application routes and the health check. It keeps the metrics endpoint, database and Grafana outside the tunnel.

Run these commands in PowerShell from the project root after installing the Node dependencies with `npm ci`. The helper checks the SHA-256 of the [pinned cloudflared release](https://github.com/cloudflare/cloudflared/releases/tag/2026.12.2) before starting it.

```powershell
New-Item -ItemType Directory -Force -Path .local/public-demo | Out-Null
Invoke-WebRequest -Uri 'https://github.com/cloudflare/cloudflared/releases/download/2026.12.2/cloudflared-windows-amd64.exe' -OutFile '.local/public-demo/cloudflared.exe'
node scripts/public-demo.mjs
```

Keep the laptop online and the terminal open. Verify `/health` and `/demo` at the printed HTTPS address. Use the public dashboard to generate QR codes for that address. The tunnel uses [Cloudflare Quick Tunnels](https://developers.cloudflare.com/tunnel/get-started/quick-tunnels/) and changes address on restart. For a permanent deployment, see [Production preparation](#production-preparation).

Press Ctrl+C to stop sharing or run `./scripts/stop-public-demo.ps1` in another PowerShell window. This leaves Kubernetes running. Keep the binary and runtime state in the ignored `.local/public-demo` folder.

## GitHub delivery

Work on feature branches. Main requires an independent review, resolved conversations and the quality status check. Pull requests run installation, migration, seed, lint, types, Vitest, Playwright, production build, Docker and Trivy. Pushes to main repeat these checks. Only trusted main runs can upload and push the scanned image with latest and eight-character SHA tags to GHCR using the job-scoped GITHUB_TOKEN. The main workflow records its immutable digest in a GitHub release.

The local delivery controller checks the latest public release every 75 seconds, validates its tag and repository and updates only the web image. This works behind a local router without exposing the Kubernetes API or running untrusted pull requests on a student laptop. A successful publish job confirms the desired release only. Verify actual convergence separately with the commands below. Make the GHCR package public on first publication or configure a namespace image pull secret before rollout. A public repository alone does not ensure public package visibility.

```sh
kubectl -n dinesync logs deployment/delivery --tail=10
kubectl -n dinesync rollout status deployment/web
kubectl -n dinesync get deployment web -o jsonpath='{.spec.template.spec.containers[0].image}'
```

For rollback, temporarily scale deployment/delivery to zero, use kubectl rollout undo deployment/web, and verify readiness. Revert the faulty PR through a reviewed release before resuming delivery. Maintain backward-compatible schema changes and take tested backups before deployments. Schema changes do not roll back automatically.

## Production preparation

Use a reachable HTTPS ingress, a dedicated namespace and externally managed PostgreSQL, credentials and backups. Adapt the demo ConfigMap, disable DEMO_MODE, set APP_URL to the exact HTTPS origin, remove the demo password and restrict metrics, Grafana and database traffic. Configure APP_URL identically on all replicas. Inject DATABASE_URL at runtime. Supply ADMIN_EMAIL and ADMIN_INITIAL_PASSWORD through a private secret manager for a one-time bootstrap on an empty migrated database. Run `npx tsx scripts/bootstrap.ts` from a trusted checkout, change the temporary password at sign-in and remove bootstrap secrets. Use the platform panel to onboard an owner. This setup does not provision public hosting or recurring payments.
