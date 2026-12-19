import 'dotenv/config'
import { execFileSync } from 'node:child_process'
function kubectl(args, input) {
  execFileSync('kubectl', ['--context', 'docker-desktop', ...args], {
    input,
    stdio: ['pipe', 'inherit', 'inherit'],
  })
}
const { POSTGRES_PASSWORD: pw, GRAFANA_PASSWORD: gp, DEMO_PASSWORD: dp } = process.env
if (!pw || !gp || !dp || pw === 'REPLACE_ME') throw Error('Generate local .env with npm run local:setup')
kubectl(['apply', '-f', 'k8s/namespace.yaml'])
kubectl(
  ['apply', '--server-side', '-f', '-'],
  JSON.stringify({
    apiVersion: 'v1',
    kind: 'Secret',
    metadata: { namespace: 'dinesync', name: 'runtime' },
    stringData: {
      POSTGRES_PASSWORD: pw,
      GRAFANA_PASSWORD: gp,
      DEMO_PASSWORD: dp,
      DATABASE_URL: 'postgresql://dinesync:' + encodeURIComponent(pw) + '@postgres:5432/dinesync',
    },
  }),
)
kubectl(['apply', '-f', 'k8s/database.yaml'])
kubectl(['apply', '-k', 'monitoring'])
kubectl(['-n', 'dinesync', 'rollout', 'status', 'deployment/postgres', '--timeout=180s'])
if (!process.argv.includes('--infra-only')) {
  kubectl(['apply', '-f', 'k8s/app.yaml'])
  kubectl(['-n', 'dinesync', 'rollout', 'status', 'deployment/web', '--timeout=240s'])
}
