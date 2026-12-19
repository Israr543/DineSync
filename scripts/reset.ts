import 'dotenv/config'
import { execSync } from 'node:child_process'
const url = new URL(process.env.DATABASE_URL!)
if (
  process.env.DEMO_MODE !== 'true' ||
  !['localhost', '127.0.0.1'].includes(url.hostname) ||
  !['/dinesync', '/dinesync_test'].includes(url.pathname) ||
  !process.argv.includes('--confirm')
)
  throw Error('Reset only a disposable local demo with --confirm')
execSync('prisma migrate reset --force --skip-seed && npm run db:seed', { stdio: 'inherit' })
