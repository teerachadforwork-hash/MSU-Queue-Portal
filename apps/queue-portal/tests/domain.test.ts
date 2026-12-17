import test from 'node:test'
import assert from 'node:assert/strict'

import { classifyPriority, fiscalPeriod, transitions } from '../src/domain/model'
import { navigation, visibleNavigation } from '../src/configs/portalNavigation'
import type { Person } from '../src/domain/model'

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
  assert.deepEqual(transitions.COMPLETED, ['IN_PROGRESS'])
  assert.deepEqual(transitions.OUT_OF_SCOPE, [])
  assert.deepEqual(transitions.CANCELLED, [])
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
