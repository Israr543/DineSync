import 'dotenv/config'
import { execFileSync } from 'node:child_process'
const db = new URL(process.env.DATABASE_URL)
if (
  !['localhost', '127.0.0.1'].includes(db.hostname) ||
  !['/dinesync', '/dinesync_test'].includes(db.pathname)
)
  throw Error('Use a local DineSync development database')
db.pathname = '/dinesync_test'
process.env.DATABASE_URL = db.href
process.env.APP_URL = 'http://localhost:3110'
process.env.DEMO_MODE = 'true'
if (process.platform === 'win32') process.env.PLAYWRIGHT_CHROME ??= '1'
for (const command of [
  'npm run db:migrate',
  'npm run db:seed',
  'npm test',
  'npm run build',
  'npm run test:e2e',
])
  execFileSync(command, { stdio: 'inherit' })
