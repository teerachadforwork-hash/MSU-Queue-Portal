import { randomUUID } from 'node:crypto'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import assert from 'node:assert/strict'

import { pool, rows } from '../src/server/db'
import { cleanSearch, criteria, masters, one, ticketList } from '../src/server/query'
import { submit, updateTicket } from '../src/server/workflow'
import { manage } from '../src/server/management'
import { fiscalPeriod } from '../src/domain/model'
import type { Person, Ticket } from '../src/domain/model'

test('PostgreSQL workflow, scoped filters, permissions and history in a rolled-back fixture', async () => {
  const url = new URL(process.env.DATABASE_URL ?? 'http://invalid')

  assert.equal(url.hostname, '127.0.0.1')
  assert.equal(url.username, 'portal_dev')
  const db = await pool().connect()

  const form = (data: Record<string, string>) => {
    const f = new FormData()

    Object.entries(data).forEach(([k, v]) => f.set(k, v))
    
return f
  }

  try {
    await db.query('BEGIN')
    await db.query('SELECT pg_advisory_xact_lock(70620501)')

    const people = await rows<Person>(
      "SELECT d.*,f.name faculty_name,o.name department_name FROM directory d JOIN master f ON f.id=faculty AND f.kind='faculty' JOIN master o ON o.id=department AND o.kind='department'",
      [],
      db
    )

    const person = (id: string) => people.find(p => p.id === id)!

    const u = person('TEST-U01'),
      admin = person('TEST-A01'),
      manager = person('TEST-M01')

    const faculty = { id: 'QA-F', kind: 'faculty', name: 'คณะทดสอบ', active: 'on' }

    await manage(db, manager, 'units', form({ op: 'masterCreate', ...faculty }))
    await assert.rejects(manage(db, manager, 'units', form({ op: 'masterCreate', ...faculty })), /รหัสนี้มีอยู่แล้ว/)
    await manage(db, manager, 'units', form({ op: 'master', ...faculty, name: 'คณะทดสอบใหม่' }))
    await assert.rejects(manage(db, manager, 'units', form({ op: 'master', ...faculty, kind: 'facultyGroup' })))
    const entries = await masters(db)

    assert.ok(entries.some(entry => entry.id === faculty.id && entry.name === 'คณะทดสอบใหม่'))
    assert.ok(!entries.some(entry => entry.kind === 'facultyGroup'))
    assert.deepEqual(cleanSearch({ facultyGroup: 'G3', faculty: u.faculty }), { faculty: u.faculty })
    assert.deepEqual(criteria(manager, 'admin', 'reports', { facultyGroup: 'G3' }), criteria(manager, 'admin', 'reports', {}))
    assert.deepEqual(
      criteria(u, 'personal', 'requests', { priority: 'HIGH', sort: 'priority' }),
      criteria(u, 'personal', 'requests', {})
    )

    await db.query(
      "INSERT INTO directory SELECT 'QA-STAFF',name,department,faculty,email,phone,role,permissions,active,available FROM directory WHERE id=$1",
      [admin.id]
    )
    const staff = { ...admin, id: 'QA-STAFF' }

    await assert.rejects(
      manage(db, { ...staff, permissions: ['permissions'] }, 'permissions', form({ op: 'person', id: manager.id })),
      /สิทธิ์สูงกว่า/
    )

    await db.query("INSERT INTO service(id,name,group_id,active,categories) VALUES('QA-S','QA','S1',true,'{C02}')")
    await db.query("INSERT INTO assignment VALUES('QA-STAFF','QA-S',true)")

    const setSla = (previousSla: string, high: string, low: string) =>
      manage(db, manager, 'settings', form({ op: 'serviceSla', id: 'QA-S', previousSla, HIGH: high, LOW: low }))

    const readSla = async () => (await db.query("SELECT sla_hours FROM service WHERE id='QA-S'")).rows[0].sla_hours

    await setSla('{}', '4', '24')
    await assert.rejects(setSla('{}', '12', ''), /มีการเปลี่ยนแปลง/)
    assert.deepEqual(await readSla(), { HIGH: 4, LOW: 24 })
    await setSla(JSON.stringify(await readSla()), '8', '')
    assert.deepEqual(await readSla(), { HIGH: 8 })

    const f = form({
      key: randomUUID(),
      service: 'QA-S',
      category: 'C02',
      subject: 'ขอคำแนะนำ',
      description: 'รายละเอียดตัวอย่าง'
    })

    const first = await submit(db, u, f)

    assert.deepEqual((await db.query('SELECT faculty, faculty_group FROM request WHERE id=$1', [first])).rows, [
      { faculty: u.faculty, faculty_group: '' }
    ])
    assert.equal(await submit(db, u, f), first)
    f.set('subject', 'ระบบล่ม')
    f.set('key', randomUUID())
    const pngBytes = new Uint8Array(108)

    pngBytes.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])
    pngBytes.fill(0x41, 8)
    f.append('files', new File([pngBytes], 'evidence.png', { type: 'image/png' }))
    const second = await submit(db, u, f)
    const readBytes = async () => (await db.query('SELECT bytes FROM attachment WHERE request_id=$1', [second])).rows[0].bytes

    assert.deepEqual(await readBytes(), Buffer.from(pngBytes))
    await db.query(readFileSync('db/003-attachment-base64.sql', 'utf8'))
    await db.query(readFileSync('db/004-attachment-bytes.sql', 'utf8'))
    assert.deepEqual(await readBytes(), Buffer.from(pngBytes))
    const fetchOne = async (id: string) => (await one(u, 'personal', id, db))!

    assert.equal((await fetchOne(first)).position, 2)
    assert.equal((await fetchOne(second)).position, 1)
    assert.equal(await one(person('TEST-U02'), 'personal', first, db), undefined)
    assert.equal(await one(admin, 'admin', first, db), undefined)

    const filtered = await ticketList(
      staff,
      'admin',
      'queue',
      { priority: 'LOW', service: 'QA-S', minQueue: '2', maxQueue: '2', sort: 'oldest' },
      false,
      db
    )

    assert.deepEqual(
      filtered.items.map(x => [x.id, x.position]),
      [[first, 2]]
    )

    const change = async (
      p: Person,
      view: 'admin' | 'personal',
      r: Ticket,
      op: string,
      extra: Record<string, string> = {}
    ) => updateTicket(db, p, view, r.id, form({ version: String(r.version), op, ...extra }))

    await assert.rejects(change(staff, 'admin', await fetchOne(first), 'ACCEPTED'))
    await assert.rejects(change(staff, 'admin', await fetchOne(second), 'OUT_OF_SCOPE'))
    await change(staff, 'admin', await fetchOne(second), 'OUT_OF_SCOPE', { note: 'นอกขอบเขตทดสอบ' })
    assert.equal((await fetchOne(second)).position, null)
    assert.equal((await fetchOne(first)).position, 1)
    await change(u, 'personal', await fetchOne(first), 'edit', {
      category: 'C02',
      subject: 'ข้อมูลผิดพลาด',
      description: 'ตรวจสอบ'
    })
    assert.equal((await fetchOne(first)).priority, 'MEDIUM')
    await assert.rejects(manage(db, staff, 'staff', form({ op: 'person', id: 'QA-STAFF' })))
    await assert.rejects(
      manage(db, manager, 'staff', form({ op: 'assignment', id: 'QA-STAFF', service: 'QA-S', mode: 'remove' }))
    )
    const before = await fetchOne(first)

    await change(staff, 'admin', before, 'ACCEPTED')
    await assert.rejects(change(staff, 'admin', before, 'ACCEPTED'))
    await assert.rejects(change(u, 'personal', await fetchOne(first), 'CANCELLED'))
    await change(staff, 'admin', await fetchOne(first), 'IN_PROGRESS')
    await change(staff, 'admin', await fetchOne(first), 'pause', { note: 'เหตุทดสอบ' })
    await change(staff, 'admin', await fetchOne(first), 'resume')
    await change(staff, 'admin', await fetchOne(first), 'extend', { note: 'ตรวจสอบเพิ่มเติม', hours: '2' })
    await change(manager, 'admin', await fetchOne(first), 'approve')
    await change(staff, 'admin', await fetchOne(first), 'followup', { date: '2027-01-05', note: 'ตรวจแล้ว' })
    await assert.rejects(change(staff, 'admin', await fetchOne(first), 'COMPLETED'))
    await db.query("UPDATE request SET paused=now()-interval '10 days', deadline=now()-interval '2 days' WHERE id=$1", [first])
    await change(staff, 'admin', await fetchOne(first), 'COMPLETED', { note: 'แก้ไขสำเร็จ' })
    const completed = await fetchOne(first)

    assert.equal(completed.paused, null)
    assert.ok(completed.finished && completed.deadline > completed.finished)
    await change(u, 'personal', await fetchOne(first), 'ack')
    await change(staff, 'admin', await fetchOne(first), 'IN_PROGRESS', { note: 'แก้ไขการปิดผิด' })
    assert.equal((await fetchOne(first)).acknowledged, null)
    await db.query("UPDATE request SET paused=now()-interval '3 days', deadline=now()-interval '4 days' WHERE id=$1", [first])
    await change(staff, 'admin', await fetchOne(first), 'COMPLETED', { note: 'ปิดหลังพักงานที่เกินกำหนดแล้ว' })
    const late = await fetchOne(first)

    assert.equal(late.finished!.getTime() - late.deadline.getTime(), 24 * 60 * 60 * 1000)
    f.set('key', randomUUID())
    f.set('original', second)
    const third = await submit(db, u, f)

    await change(staff, 'admin', await fetchOne(third), 'extend', { note: 'รอตรวจสอบ', hours: '2' })
    await change(u, 'personal', await fetchOne(third), 'CANCELLED')
    const cancelled = await fetchOne(third)

    assert.equal(cancelled.original, second)
    assert.equal(cancelled.extension_hours, null)
    assert.equal(cancelled.extension_reason, null)
    await assert.rejects(change(manager, 'admin', cancelled, 'approve'))

    const priorFiscal = fiscalPeriod(new Date()).year - 1

    await db.query(
      `INSERT INTO request(id,form_key,owner_id,staff_id,service_id,category_id,subject,description,entered,fiscal,quarter,priority,status,faculty,faculty_name,faculty_group,department,department_name,requester,deadline,contact_email,contact_phone,category_group)
       VALUES('QA-CARRY',gen_random_uuid(),$1,$2,'QA-S','C02','งานข้ามปีทดสอบ','รายละเอียด',now()-interval '120 days',$3,4,'LOW','PENDING',$4,$5,'',$6,$7,$8,now()+interval '8 hours',$9,$10,'CG-TECH')`,
      [u.id, staff.id, priorFiscal, u.faculty, u.faculty_name, u.department, u.department_name, u.name, u.email, u.phone]
    )

    const carry = await ticketList(manager, 'admin', 'queue', { carry: 'yes' }, false, db)

    assert.ok(carry.total > 0)

    const [hours] = await rows<{ n: string }>(
      "SELECT business_hours_between('2026-12-04 16:00+07','2026-12-07 09:00+07') n",
      [],
      db
    )

    assert.equal(Number(hours.n), 2)
    await manage(db, manager, 'staff', form({ op: 'assignment', id: 'TEST-A02', service: 'QA-S', mode: 'backup' }))
    assert.equal((await rows('SELECT * FROM assignment WHERE service=$1', ['QA-S'], db)).length, 2)

    const createForm = form({
      op: 'personCreate',
      id: 'QA-NEW-STAFF',
      name: 'เจ้าหน้าที่ ทดสอบเพิ่มใหม่',
      faculty: 'F17',
      department: 'D2',
      email: 'newstaff@example.invalid',
      phone: '043-000-9999',
      role: 'ADMIN',
      active: 'on',
      available: 'on',
      syncAssignments: '1'
    })

    createForm.append('assignments', 'QA-S:primary')
    createForm.append('assignments', 'SVC-1:backup')
    await manage(db, manager, 'staff', createForm)

    const createdAssignments = await rows<{ service: string; primary_staff: boolean }>(
      'SELECT service,primary_staff FROM assignment WHERE staff=$1 ORDER BY service',
      ['QA-NEW-STAFF'],
      db
    )

    assert.deepEqual(createdAssignments, [
      { service: 'QA-S', primary_staff: true },
      { service: 'SVC-1', primary_staff: false }
    ])

    const editForm = form({
      op: 'person',
      id: 'QA-NEW-STAFF',
      name: 'เจ้าหน้าที่ แก้ไขแล้ว',
      faculty: 'F17',
      department: 'D2',
      email: 'edited@example.invalid',
      phone: '043-111-2222',
      role: 'ADMIN',
      active: 'on',
      available: 'on',
      syncAssignments: '1'
    })

    editForm.append('assignments', 'QA-S:backup')
    editForm.append('assignments', 'SVC-1:primary')
    editForm.append('assignments', 'SVC-2:primary')
    await manage(db, manager, 'staff', editForm)

    const updatedAssignments = await rows<{ service: string; primary_staff: boolean }>(
      'SELECT service,primary_staff FROM assignment WHERE staff=$1 ORDER BY service',
      ['QA-NEW-STAFF'],
      db
    )

    assert.deepEqual(updatedAssignments, [
      { service: 'QA-S', primary_staff: false },
      { service: 'SVC-1', primary_staff: true },
      { service: 'SVC-2', primary_staff: true }
    ])

    await assert.rejects(manage(db, manager, 'staff', form({ op: 'personDelete', id: manager.id })))
    await assert.rejects(manage(db, manager, 'staff', form({ op: 'personDelete', id: 'QA-STAFF' })))
    await manage(db, manager, 'staff', form({ op: 'personDelete', id: 'QA-NEW-STAFF' }))
    assert.equal((await rows('SELECT id FROM directory WHERE id=$1', ['QA-NEW-STAFF'], db)).length, 0)

    const mails = async (id: string, event: string) => (await db.query(
      'SELECT recipient FROM email_outbox WHERE request_id=$1 AND event_type=$2 ORDER BY recipient', [id, event]
    )).rows.map(row => row.recipient)

    const recipients = [u.email, staff.email].sort()

    assert.deepEqual(await mails(first, 'create'), recipients)

    for (const status of ['ACCEPTED', 'IN_PROGRESS', 'COMPLETED']) {
      const queued = await mails(first, status)

      assert.deepEqual([...new Set(queued)], recipients)
      assert.equal(queued.length, status === 'ACCEPTED' ? 2 : 4)
    }

    assert.deepEqual(await mails(second, 'OUT_OF_SCOPE'), recipients)
    assert.deepEqual(await mails(third, 'CANCELLED'), recipients)
    const tech = person('TEST-A02')

    await manage(db, manager, 'staff', form({ id: tech.id, op: 'person', role: 'ADMIN', active: 'on', available: 'on', staff_group: 'TECH' }))
    await manage(db, manager, 'staff', form({ id: staff.id, op: 'person', role: 'ADMIN', active: 'on', available: 'on', staff_group: 'GENERAL' }))
    const categoryForm = { id: 'QA-C', kind: 'category', name: 'QA', active: 'on' }

    await manage(db, manager, 'categories', form({ ...categoryForm, op: 'masterCreate', category_group: 'CG-GENERAL' }))
    await db.query("UPDATE service SET categories=ARRAY['C02','QA-C'] WHERE id='QA-S'")
    f.delete('original')
    f.delete('files')
    f.set('key', randomUUID())
    f.set('contact_email', 'case@example.invalid')
    f.set('contact_phone', '043-000-1234')
    const routed = await submit(db, u, f)
    const ticket = () => fetchOne(routed)

    assert.equal((await ticket()).staff_id, tech.id)
    assert.deepEqual(await mails(routed, 'create'), ['case@example.invalid', tech.email].sort())
    assert.equal((await ticket()).contact_phone, '043-000-1234')
    await change(u, 'personal', await ticket(), 'edit', {
      category: 'QA-C', subject: 'QA', description: 'QA', contact_email: 'updated@example.invalid', contact_phone: '043-111-2222'
    })
    const edited = await ticket()

    assert.equal(edited.category_group, 'CG-GENERAL')
    assert.equal(edited.contact_phone, '043-111-2222')
    assert.equal(edited.staff_id, staff.id)
    assert.deepEqual(await mails(routed, 'transfer'), [staff.email, edited.contact_email].sort())
    await manage(db, manager, 'categories', form({ ...categoryForm, op: 'master', category_group: 'CG-TECH' }))
    assert.equal((await ticket()).category_group, 'CG-GENERAL')
    await assert.rejects(change(tech, 'admin', edited, 'transfer', { target: 'group:TECH', note: 'QA' }))
    await assert.rejects(change(staff, 'admin', edited, 'transfer', { target: 'staff:' + staff.id, note: 'QA' }))
    await db.query('UPDATE directory SET available=false WHERE id=$1', [tech.id])
    await assert.rejects(change(staff, 'admin', edited, 'transfer', { target: 'group:TECH', note: 'QA' }))
    f.set('key', randomUUID())
    assert.equal((await fetchOne(await submit(db, u, f))).staff_id, staff.id)
    await db.query('UPDATE directory SET available=true WHERE id=$1', [tech.id])
    // A dual-role primary must not outrank an available specialist in the requested transfer group.
    await manage(db, manager, 'staff', form({ op: 'assignment', id: manager.id, service: 'QA-S', mode: 'primary' }))
    await change(staff, 'admin', edited, 'transfer', { target: 'group:TECH', note: 'ส่งให้ฝ่ายเทคนิค' })
    assert.equal((await ticket()).staff_id, tech.id)
    assert.equal((await ticket()).category_group, 'CG-TECH')
    assert.equal((await ticket()).status, edited.status)
    assert.equal((await ticket()).deadline.getTime(), edited.deadline.getTime())
    assert.equal(await one(staff, 'admin', routed, db), undefined)
    assert.equal((await mails(routed, 'transfer')).length, 4)
    const event = (await db.query("SELECT * FROM event WHERE request_id=$1 AND action='transfer' ORDER BY seq DESC LIMIT 1", [routed])).rows[0]

    assert.equal(event.actor, staff.id)
    assert.equal(event.detail, staff.id + ' → ' + tech.id + ' · ส่งให้ฝ่ายเทคนิค')
    await change(tech, 'admin', await ticket(), 'transfer', { target: 'group:GENERAL', note: 'ส่งกลับ' })
    assert.equal((await ticket()).staff_id, staff.id)
    assert.equal((await ticket()).category_group, 'CG-GENERAL')
    await db.query('UPDATE directory SET available=false WHERE id=$1', [tech.id])
    await change(staff, 'admin', await ticket(), 'transfer', { target: 'group:TECH', note: 'ส่งให้ผู้รับได้ทั้งสองสายงาน' })
    assert.equal((await ticket()).staff_id, manager.id)
    assert.equal((await ticket()).category_group, 'CG-TECH')
    await change(manager, 'admin', await ticket(), 'transfer', { target: 'staff:' + staff.id, note: 'ส่งกลับผู้แจ้งผล' })
    await db.query(
      "UPDATE request SET status='CANCELLED',finished=now() WHERE staff_id=$1 AND status='PENDING' AND id<>$2",
      [staff.id, routed]
    )
    await change(staff, 'admin', await ticket(), 'ACCEPTED')
    await change(staff, 'admin', await ticket(), 'OUT_OF_SCOPE', { note: 'รับแล้วพบว่าอยู่นอกขอบเขตบริการ' })
    assert.equal((await ticket()).status, 'OUT_OF_SCOPE')
    assert.deepEqual(await mails(routed, 'OUT_OF_SCOPE'), [staff.email, 'updated@example.invalid'].sort())
  } finally {
    await db.query('ROLLBACK')
    db.release()
    await pool().end()
  }
})
