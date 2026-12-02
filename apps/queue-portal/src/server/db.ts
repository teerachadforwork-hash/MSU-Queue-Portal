import { Pool, types } from 'pg'
import type { PoolClient, QueryResultRow } from 'pg'

types.setTypeParser(1082, (s: string) => s)
const shared = globalThis as typeof globalThis & { msuPool?: Pool }

export function pool() {
  if (!process.env.DATABASE_URL) throw new Error('DATABASE_URL is required')
  
return (shared.msuPool ??= new Pool({
    connectionString: process.env.DATABASE_URL,
    max: 10,
    connectionTimeoutMillis: 5000
  }))
}

export type DB = Pick<PoolClient, 'query'>

export async function rows<T extends QueryResultRow>(
  sql: string,
  values: unknown[] = [],
  db: DB = pool()
): Promise<T[]> {
  return (await db.query<T>(sql, values)).rows
}

export async function tx<T>(action: (db: PoolClient) => Promise<T>) {
  const db = await pool().connect()

  try {
    await db.query('BEGIN')

    // Serialize configuration and workflow decisions together, including initial assignment.
    await db.query('SELECT pg_advisory_xact_lock(70620501)')
    const result = await action(db)

    await db.query('COMMIT')
    
return result
  } catch (error) {
    await db.query('ROLLBACK')
    throw error
  } finally {
    db.release()
  }
}

export async function log(
  db: DB,
  actor: string,
  action: string,
  detail = '',
  id: string | null = null,
  status: string | null = null
) {
  await db.query('INSERT INTO event(actor,action,detail,request_id,public_status) VALUES($1,$2,$3,$4,$5)', [
    actor,
    action,
    detail,
    id,
    status
  ])
}
