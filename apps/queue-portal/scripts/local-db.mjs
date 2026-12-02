import { spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, readFileSync, writeFileSync, unlinkSync } from 'node:fs'
import { resolve, join } from 'node:path'
import { randomBytes } from 'node:crypto'

import pg from 'pg'

const base = resolve('.portal-dev')
const data = join(base, 'postgres')
const envFile = resolve('.env.local')
const port = 55471
const bin = process.env.PG_BIN || (process.platform === 'win32' ? 'C:/Program Files/PostgreSQL/18/bin' : '')

const run = (exe, args) => {
  const result = spawnSync(bin ? join(bin, exe) : exe, args, {
    encoding: 'utf8',
    windowsHide: true,
    stdio: exe === 'pg_ctl' ? 'ignore' : 'pipe'
  })

  if (result.status !== 0) throw new Error(result.error?.message || result.stderr || result.stdout)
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

process.loadEnvFile(envFile)
const url = new URL(process.env.DATABASE_URL)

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
  for (const file of ['001-portal.sql', '002-operations.sql', 'dev-seed.sql'])
    await client.query(readFileSync(join('db', file), 'utf8'))
  await client.query('COMMIT')
  console.log('Development PostgreSQL ready on localhost:' + port)
} finally {
  await client.end()
}
