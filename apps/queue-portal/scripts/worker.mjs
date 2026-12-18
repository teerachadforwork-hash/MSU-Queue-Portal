import { spawn } from 'node:child_process'
import { mkdir, rename, rm } from 'node:fs/promises'
import { resolve, join } from 'node:path'
import { setTimeout as delay } from 'node:timers/promises'

import pg from 'pg'
import { deliverNext, smtpTransport } from './email-outbox.mjs'

if (!process.env.DATABASE_URL) throw new Error('DATABASE_URL is required')
const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL })
const transport = smtpTransport(process.env)
if (!transport) console.info('SMTP is unconfigured. Queued email will remain pending.')

async function tick() {
  const db = await pool.connect()

  try {
    const {
      rows: [{ locked }]
    } = await db.query('SELECT pg_try_advisory_lock(70620502) locked')

    if (!locked) return
    await db.query('BEGIN')
    await db.query('SELECT pg_advisory_xact_lock(70620501)')
    await db.query(`INSERT INTO queue_history(request_id,position) SELECT r.id,q.position FROM request r LEFT JOIN active_queue q ON q.id=r.id
 LEFT JOIN LATERAL(SELECT position FROM queue_history WHERE request_id=r.id ORDER BY seq DESC LIMIT 1) old ON true WHERE old.position IS DISTINCT FROM q.position`)
    await db.query('DELETE FROM sessions WHERE expires<now()')

    const {
      rows: [settings]
    } = await db.query(
      'UPDATE portal_policy SET worker_seen=now() RETURNING backup_hours IS NOT NULL AND (last_backup IS NULL OR now()>=last_backup+make_interval(hours=>backup_hours)) due'
    )

    await db.query('COMMIT')

    if (settings.due) {
      if (!process.env.BACKUP_DIR) throw new Error('Configure BACKUP_DIR before enabling backups')
      const dir = resolve(process.env.BACKUP_DIR)

      await mkdir(dir, { recursive: true })
      const file = join(dir, 'msu-queue-' + new Date().toISOString().replace(/[:.]/g, '-') + '.dump')
      const url = new URL(process.env.DATABASE_URL)
      const exe = process.env.PG_BIN ? join(process.env.PG_BIN, 'pg_dump') : 'pg_dump'

      try {
        await new Promise((ok, fail) => {
          const proc = spawn(exe, ['--format=custom', '--no-owner', '--file', file + '.partial'], {
            windowsHide: true,
            env: {
              ...process.env,
              PGHOST: url.hostname,
              PGPORT: url.port || '5432',
              PGUSER: decodeURIComponent(url.username),
              PGPASSWORD: decodeURIComponent(url.password),
              PGDATABASE: decodeURIComponent(url.pathname.slice(1)),
              PGSSLMODE: url.searchParams.get('sslmode') ?? process.env.PGSSLMODE
            },
            stdio: 'ignore'
          })

          proc.on('error', fail)
          proc.on('close', n => (n === 0 ? ok() : fail(new Error('pg_dump failed'))))
        })
        await rename(file + '.partial', file)
        await db.query('UPDATE portal_policy SET last_backup=now()')
        await db.query("INSERT INTO event(actor,action) VALUES('system','backup')")
      } finally {
        await rm(file + '.partial', { force: true })
      }
    }
  } catch (e) {
    await db.query('ROLLBACK')
    throw e
  } finally {
    await db.query('SELECT pg_advisory_unlock(70620502)')
    db.release()
  }
}

async function sendQueuedMail() {
  if (!transport) return
  for (let count = 0; count < 25; count++) {
    if (!(await deliverNext(pool, transport, process.env.SMTP_FROM))) break
  }
}

try {
  do {
    const results = await Promise.allSettled([tick(), sendQueuedMail()])
    for (const result of results) {
      if (result.status === 'rejected') {
        console.error(result.reason.message)
        if (process.argv.includes('--once')) throw result.reason
      }
    }

    if (process.argv.includes('--once')) break
    await delay(60000)
  } while (true)
} finally {
  await pool.end()
}
