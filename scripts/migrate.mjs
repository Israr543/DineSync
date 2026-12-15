import pg from 'pg'
import { readFileSync, readdirSync } from 'node:fs'
import { createHash, randomUUID } from 'node:crypto'
import { execFileSync } from 'node:child_process'
// Apply the same transactional SQL files in the slim image, under a session lock.
async function main() {
  const client = new pg.Client({ connectionString: process.env.DATABASE_URL })
  await client.connect()
  try {
    await client.query('SELECT pg_advisory_lock(72707369)')
    await client.query(
      'CREATE TABLE IF NOT EXISTS "_prisma_migrations" (id varchar(36) PRIMARY KEY, checksum varchar(64) NOT NULL, finished_at timestamptz, migration_name varchar(255) NOT NULL, logs text, rolled_back_at timestamptz, started_at timestamptz NOT NULL DEFAULT now(), applied_steps_count integer NOT NULL DEFAULT 0)',
    )
    for (const dir of readdirSync('prisma/migrations')
      .filter((s) => /^\d/.test(s))
      .sort()) {
      const sql = readFileSync('prisma/migrations/' + dir + '/migration.sql', 'utf8')
      const checksum = createHash('sha256').update(sql).digest('hex')
      const { rows } = await client.query(
        'SELECT * FROM "_prisma_migrations" WHERE migration_name=$1 AND rolled_back_at IS NULL',
        [dir],
      )
      if (rows.length) {
        if (
          !rows[0].finished_at ||
          ![checksum, createHash('sha256').update(sql.replace(/\r\n/g, '\n')).digest('hex')].includes(
            rows[0].checksum,
          )
        )
          throw Error('Check migration ' + dir)
        continue
      }
      await client.query('BEGIN')
      await client.query(sql)
      await client.query(
        'INSERT INTO "_prisma_migrations"(id,checksum,migration_name,finished_at,applied_steps_count) VALUES($1,$2,$3,now(),1)',
        [randomUUID(), checksum, dir],
      )
      await client.query('COMMIT')
    }
    if (process.env.DEMO_MODE === 'true')
      execFileSync(process.execPath, ['seed.cjs'], { stdio: 'inherit' })
  } finally {
    await client.end()
  }
}
main().catch((e) => {
  console.error({ event: 'migration_failed', message: e.message })
  process.exitCode = 1
})
