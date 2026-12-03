import { createHash, randomBytes, timingSafeEqual } from 'node:crypto'

import { cookies } from 'next/headers'
import { redirect } from 'next/navigation'

import { rows, pool, log } from './db'
import type { DB } from './db'
import { check } from '../domain/model'
import type { Person } from '../domain/model'

export const cookieName = 'msu_portal_session'
const hash = (s: string) => createHash('sha256').update(s).digest('hex')

export const personFields = 'd.*,coalesce(f.name,d.faculty) faculty_name,coalesce(o.name,d.department) department_name'
export const personFrom =
  "directory d LEFT JOIN master f ON f.kind='faculty' AND f.id=d.faculty LEFT JOIN master o ON o.kind='department' AND o.id=d.department"
export interface AuthenticationAdapter {
  authenticate(employee: string, proof: string): Promise<string | null>
}

export function mockEnabled() {
  return process.env.NODE_ENV === 'development' && process.env.AUTH_PROVIDER === 'mock'
}

export const developmentAuth: AuthenticationAdapter = {
  async authenticate(employee, proof) {
    if (!mockEnabled() || !/^TEST-(U0[12]|A0[12]|M01)$/.test(employee)) return null
    
return timingSafeEqual(Buffer.from(hash(proof)), Buffer.from(hash('Queue-Demo-70'))) ? employee : null
  }
}

export async function login(employee: string, proof: string) {
  const id = await developmentAuth.authenticate(employee, proof)

  check(id, 'รหัสพนักงานหรือรหัสผ่านทดสอบไม่ถูกต้อง')
  const token = randomBytes(32).toString('hex')

  const result = await pool().query(
    "INSERT INTO sessions SELECT $1,id,now()+interval '8 hours' FROM directory WHERE id=$2 AND active RETURNING employee",
    [hash(token), id]
  )

  check(result.rowCount, 'บัญชีนี้ไม่มีสิทธิ์เข้าใช้งาน')
  await log(pool(), id, 'login')
  const jar = await cookies()

  jar.set(cookieName, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: 28800
  })
}

export async function current(db?: DB) {
  if (!mockEnabled()) return null
  const token = (await cookies()).get(cookieName)?.value

  if (!token) return null

  const [person] = await rows<Person>(
    'SELECT ' +
      personFields +
      ' FROM ' +
      personFrom +
      ' JOIN sessions t ON t.employee=d.id WHERE t.digest=$1 AND t.expires>now() AND d.active',
    [hash(token)],
    db ?? pool()
  )

  
return person ?? null
}

export async function requireUser() {
  const user = await current()

  if (!user) redirect('/login?session=expired')
  
return user
}

export async function logout() {
  const jar = await cookies()
  const token = jar.get(cookieName)?.value

  if (token) {
    const { rows: ended } = await pool().query<{ employee: string }>(
      'DELETE FROM sessions WHERE digest=$1 RETURNING employee',
      [hash(token)]
    )

    if (ended[0]) await log(pool(), ended[0].employee, 'logout')
  }

  jar.delete(cookieName)
}
