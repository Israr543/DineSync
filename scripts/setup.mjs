import { randomBytes } from 'node:crypto'
import { writeFileSync, existsSync } from 'node:fs'
const key = () => randomBytes(18).toString('hex')
if (!existsSync('.env')) {
  const pw = key()
  writeFileSync(
    '.env',
    [
      'POSTGRES_PASSWORD=' + pw,
      'DATABASE_URL=postgresql://dinesync:' + pw + '@127.0.0.1:55432/dinesync',
      'APP_URL=http://localhost:3000',
      'DEMO_MODE=true',
      'DEMO_PASSWORD=' + key().slice(0, 16),
      'GRAFANA_PASSWORD=' + key(),
      'TRUST_PROXY=false',
      '',
    ].join('\n'),
    { flag: 'wx', mode: 0o600 },
  )
  console.log('Created a local demo .env. Keep it private.')
} else console.log('Keeping existing .env')
