import { spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, readFileSync, writeFileSync, unlinkSync } from 'node:fs'
import { resolve, join } from 'node:path'
import { randomBytes } from 'node:crypto'
import { parseEnv } from 'node:util'

import pg from 'pg'

const testing = process.argv.includes('--test')
const base = testing ? resolve('.portal-dev', 'test') : resolve('.portal-dev')
const data = join(base, 'postgres')
const envFile = testing ? join(base, '.env.local') : resolve('.env.local')
const port = testing ? 55472 : 55471
const bin = process.env.PG_BIN || (process.platform === 'win32' ? 'C:/Program Files/PostgreSQL/18/bin' : '')

const run = (exe, args) => {
  const result = spawnSync(bin ? join(bin, exe) : exe, args, {
    encoding: 'utf8',
    windowsHide: true,
    // pg_ctl starts a long-running child. Inherited output pipes can keep spawnSync waiting on Windows.
    stdio: exe === 'pg_ctl' ? 'ignore' : 'pipe'
  })

  if (result.status !== 0) throw new Error(result.error?.message || result.stderr || result.stdout || `${exe} exited with code ${result.status}`)
}

if (process.env.NODE_ENV === 'production') throw new Error('Development database only')
mkdirSync(base, { recursive: true })
if (existsSync(envFile) && !readFileSync(envFile, 'utf8').startsWith('# MSU isolated development database'))
  throw new Error('Existing .env.local belongs to another configuration')

if (!existsSync(envFile)) {
  const secret = randomBytes(32).toString('hex')

  writeFileSync(
    envFile,
    '# MSU isolated development database\nDATABASE_URL=postgresql://portal_dev:' +
    secret +
    '@127.0.0.1:' +
    port +
    '/postgres\nAUTH_PROVIDER=mock\n',
    { flag: 'wx', mode: 0o600 }
  )
}

const config = parseEnv(readFileSync(envFile, 'utf8'))
const url = new URL(config.DATABASE_URL)

if (url.hostname !== '127.0.0.1' || url.port !== String(port) || url.username !== 'portal_dev')
  throw new Error('Unexpected database target')

if (!existsSync(join(data, 'PG_VERSION'))) {
  const pw = join(base, 'init-password')

  writeFileSync(pw, url.password, { mode: 0o600 })

  try {
    run('initdb', [
      '-D',
      data,
      '-U',
      'portal_dev',
      '-A',
      'scram-sha-256',
      '--encoding=UTF8',
      '--locale=C',
      '--pwfile=' + pw
    ])
  } finally {
    unlinkSync(pw)
  }
}

const status = spawnSync(bin ? join(bin, 'pg_ctl') : 'pg_ctl', ['-D', data, 'status'], { windowsHide: true })

if (status.status !== 0)
  run('pg_ctl', ['-D', data, '-l', join(base, 'postgres.log'), '-o', '-h 127.0.0.1 -p ' + port, '-w', 'start'])
const client = new pg.Client({ connectionString: url.toString() })

await client.connect()

try {
  await client.query('BEGIN')
  for (const file of ['001-portal.sql', '002-operations.sql', '004-attachment-bytes.sql', 'dev-seed.sql'])
    await client.query(readFileSync(join('db', file), 'utf8'))
  await client.query('COMMIT')
  console.log((testing ? 'Test' : 'Development') + ' PostgreSQL ready on localhost:' + port)
} finally {
  await client.end()
}

if (testing) {
  const result = spawnSync(process.execPath, ['--import', 'tsx', '--test', 'tests/database.test.ts', 'tests/reports.test.ts', 'tests/email-outbox.test.mjs'], {
    env: { ...process.env, DATABASE_URL: url.toString() },
    stdio: 'inherit',
    windowsHide: true
  })

  if (result.error) throw result.error
  process.exitCode = result.status ?? 1
}
