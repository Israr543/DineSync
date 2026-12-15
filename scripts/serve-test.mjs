import 'dotenv/config'
import { cpSync } from 'node:fs'
import { spawnSync } from 'node:child_process'
const origin = new URL(process.env.APP_URL)
if (
  !process.env.DATABASE_URL?.split('?')[0].endsWith('_test') ||
  origin.hostname !== 'localhost' ||
  origin.port !== '3110'
)
  throw Error('Test server expects isolated PostgreSQL and localhost:3110')
for (const dir of ['.next/static', 'public']) cpSync(dir, '.next/standalone/' + dir, { recursive: true })
const r = spawnSync(process.execPath, ['.next/standalone/server.js'], {
  stdio: 'inherit',
  env: { ...process.env, HOSTNAME: '127.0.0.1', PORT: origin.port },
})
process.exitCode = r.status ?? 1
