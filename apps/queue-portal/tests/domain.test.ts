import test from 'node:test'
import assert from 'node:assert/strict'

import { categoryGroupForStaff, classifyPriority, fiscalPeriod, preferredStaffGroup, transitions } from '../src/domain/model'
import { navigation, visibleNavigation } from '../src/configs/portalNavigation'
import type { Person } from '../src/domain/model'
import { deliverNext, smtpTransport } from '../scripts/email-outbox.mjs'

for (const [iso, year, quarter] of [
  ['2026-09-30T16:59:59.999Z', 2569, 4],
  ['2026-09-30T17:00:00Z', 2570, 1],
  ['2026-12-31T17:00:00Z', 2570, 2],
  ['2027-03-31T17:00:00Z', 2570, 3],
  ['2027-06-30T17:00:00Z', 2570, 4]
] as const)
  test('Bangkok fiscal boundary ' + iso, () => {
    const period = fiscalPeriod(new Date(iso))

    assert.equal(period.year, year)
    assert.equal(period.quarter, quarter)
  })
test('priority is classified by local rules', () => {
  assert.equal(classifyPriority('ระบบล่ม', 'ทุกคนใช้งานไม่ได้'), 'HIGH')
  assert.equal(classifyPriority('ข้อมูลผิดพลาด', ''), 'MEDIUM')
  assert.equal(classifyPriority('ขอคำแนะนำ', ''), 'LOW')
})
test('terminal states and admin correction', () => {
  assert.deepEqual(transitions.ACCEPTED, ['IN_PROGRESS', 'OUT_OF_SCOPE'])
  assert.deepEqual(transitions.IN_PROGRESS, ['COMPLETED', 'OUT_OF_SCOPE'])
  assert.deepEqual(transitions.COMPLETED, ['IN_PROGRESS'])
  assert.deepEqual(transitions.OUT_OF_SCOPE, [])
  assert.deepEqual(transitions.CANCELLED, [])
})
test('staff group follows the ticket category unless the officer covers both', () => {
  assert.equal(preferredStaffGroup('CG-TECH'), 'TECH')
  assert.equal(preferredStaffGroup('CG-GENERAL'), 'GENERAL')
  assert.equal(categoryGroupForStaff('TECH', 'CG-GENERAL'), 'CG-TECH')
  assert.equal(categoryGroupForStaff('GENERAL', 'CG-TECH'), 'CG-GENERAL')
  assert.equal(categoryGroupForStaff('ALL', 'CG-GENERAL'), 'CG-GENERAL')
})
test('management navigation is permission-specific', () => {
  const fixture = { role: 'USER', permissions: [] } as unknown as Person

  assert.equal(navigation(fixture).length, 1)
  assert.ok(!navigation({ ...fixture, role: 'ADMIN' }).some(group => group.name === 'จัดการระบบ'))
  const groups = navigation({ ...fixture, role: 'ADMIN', permissions: ['audit', 'staff'] })

  assert.deepEqual(
    groups.find(group => group.name === 'จัดการระบบ')?.items.map(([href]) => href),
    ['/admin/manage/staff', '/admin/manage/audit']
  )
})
test('staff and personal navigation stay separated by workspace', () => {
  const person = { role: 'USER', permissions: [] } as unknown as Person
  const staff: Person = { ...person, role: 'ADMIN' }
  const staffGroups = navigation(staff)
  const personalGroups = navigation(person)
  const staffWorkspace = visibleNavigation(staffGroups, staff.role, '/admin/queue')
  const personalWorkspace = visibleNavigation(staffGroups, staff.role, '/home')
  const personWorkspace = visibleNavigation(personalGroups, person.role, '/admin')

  assert.deepEqual(staffWorkspace.map(group => group.name), ['งานคำร้อง', 'รายงานและประวัติ'])
  assert.ok(!staffWorkspace.flatMap(group => group.items).some(([href]) => ['/admin/departments', '/admin/proposals', '/admin/warehouse'].includes(href)))
  assert.ok(staffWorkspace.flatMap(group => group.items).every(([href]) => href.startsWith('/admin')))
  assert.deepEqual(personalWorkspace.map(group => group.name), ['พื้นที่ส่วนบุคคล'])
  assert.ok(personalWorkspace.flatMap(group => group.items).every(([href]) => !href.startsWith('/admin')))
  assert.deepEqual(personWorkspace.map(group => group.name), ['พื้นที่ส่วนบุคคล'])
  assert.ok(personWorkspace.flatMap(group => group.items).every(([href]) => !href.startsWith('/admin')))
})

test('smtpTransport validates configuration and returns null when unconfigured', () => {
  assert.equal(smtpTransport({}), null)
  assert.throws(() => smtpTransport({ SMTP_HOST: 'smtp.example.invalid' }), /Set both SMTP_HOST and SMTP_FROM/)
  assert.throws(
    () => smtpTransport({ SMTP_HOST: 'smtp.example.invalid', SMTP_FROM: 'noreply@example.invalid', SMTP_USER: 'user' }),
    /Set both SMTP_USER and SMTP_PASS/
  )
  assert.throws(
    () => smtpTransport({ SMTP_HOST: 'smtp.example.invalid', SMTP_FROM: 'noreply@example.invalid', SMTP_PORT: '99999' }),
    /Invalid SMTP_PORT/
  )
  const transport = smtpTransport({ SMTP_HOST: 'smtp.example.invalid', SMTP_FROM: 'noreply@example.invalid', SMTP_PORT: '587' })

  assert.ok(transport && typeof transport.sendMail === 'function')
})

test('deliverNext marks sent mail and retries failed deliveries with backoff', async () => {
  const queries: Array<{ sql: string; params?: unknown[] }> = []
  let released = false

  const mailRow = {
    id: 42,
    recipient: 'user@example.invalid',
    subject: '[MSU-ReQuest] REQ-1 · ได้รับคำร้องใหม่',
    body_text: 'ได้รับคำร้องใหม่ · REQ-1',
    body_html: null,
    created_at: new Date('2026-12-17T03:00:00Z')
  }

  const makePool = () => ({
    async connect() {
      released = false

      return {
        async query(sql: string, params?: unknown[]) {
          queries.push({ sql, params })

          if (sql.includes('FROM email_outbox')) return { rows: [mailRow] }

          return { rows: [] }
        },
        release() {
          released = true
        }
      }
    }
  })

  const sentMessages: unknown[] = []

  const ok = await deliverNext(
    makePool(),
    {
      async sendMail(msg: unknown) {
        sentMessages.push(msg)
      }
    },
    'noreply@example.invalid'
  )

  assert.equal(ok, true)
  assert.equal(released, true)
  assert.equal(sentMessages.length, 1)
  assert.ok(queries.some(q => q.sql.includes("status='SENT'") && q.params?.[0] === 42))

  queries.length = 0

  const retried = await deliverNext(
    makePool(),
    {
      async sendMail() {
        throw new Error('SMTP connection refused')
      }
    },
    'noreply@example.invalid'
  )

  assert.equal(retried, true)
  assert.equal(released, true)
  assert.ok(
    queries.some(q => q.sql.includes("THEN 'FAILED' ELSE 'PENDING' END") && q.params?.[0] === 42 && q.params?.[1] === 'SMTP connection refused')
  )
})
