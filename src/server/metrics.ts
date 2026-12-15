import { Registry, Counter, Histogram, collectDefaultMetrics } from 'prom-client'
function create() {
  const registry = new Registry()
  collectDefaultMetrics({ register: registry })
  const request = new Counter({
    name: 'dinesync_http_requests_total',
    help: 'API responses',
    labelNames: ['route', 'status'],
    registers: [registry],
  })
  const latency = new Histogram({
    name: 'dinesync_http_duration_seconds',
    help: 'API latency',
    labelNames: ['route'],
    registers: [registry],
    buckets: [0.01, 0.025, 0.05, 0.1, 0.25, 0.5, 1, 2.5, 5, 10],
  })
  return { registry, request, latency }
}
export const metrics = ((
  globalThis as unknown as { dsMetrics?: ReturnType<typeof create> }
).dsMetrics ??= create())
