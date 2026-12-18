import type { DB } from './db'
import { log, rows } from './db'
import { allowed, categoryGroups, check, permissions, priorities, staffGroups, statuses } from '../domain/model'
import type { Permission, Person, Priority } from '../domain/model'
import { managed } from '../configs/portalNavigation'
import { field, numberField, required, recordQueue } from './workflow'

export const masterAreas: Record<string, string[]> = {
  services: ['serviceGroup'],
  categories: ['category'],
  units: ['faculty', 'department'],
  fiscal: ['fiscal'],
  settings: ['holiday', 'returnReason', 'status', 'serviceGroup']
}
export const masterLabels: Record<string, string> = {
  category: 'ประเภทคำร้อง',
  faculty: 'คณะ / วิทยาลัย',
  department: 'หน่วยงาน',
  fiscal: 'ปีงบประมาณ',
  holiday: 'วันหยุด',
  returnReason: 'เหตุผลแจ้งกลับ',
  status: 'ชื่อสถานะ',
  serviceGroup: 'กลุ่มระบบ'
}

async function syncStaffAssignments(db: DB, p: Person, staffId: string, entries: string[]) {
  const desired = new Map<string, boolean>()

  for (const entry of entries) {
    const idx = entry.lastIndexOf(':')

    check(idx > 0, 'รูปแบบรายการภาระงานไม่ถูกต้อง')

    const serviceId = entry.slice(0, idx),
      mode = entry.slice(idx + 1)

    check(['primary', 'backup'].includes(mode), 'รูปแบบการมอบหมายภาระงานไม่ถูกต้อง')
    desired.set(serviceId, mode === 'primary')
  }

  const serviceIds = Array.from(desired.keys())

  if (serviceIds.length) {
    const found = await rows<{ id: string }>('SELECT id FROM service WHERE id=ANY($1)', [serviceIds], db)

    check(found.length === serviceIds.length, 'ไม่พบระบบสารสนเทศที่เลือกในภาระงาน')
  }

  const current = await rows<{ service: string; primary_staff: boolean }>(
    'SELECT service,primary_staff FROM assignment WHERE staff=$1',
    [staffId],
    db
  )

  const currentMap = new Map(current.map(a => [a.service, a.primary_staff]))
  const removed = current.map(a => a.service).filter(s => !desired.has(s))

  if (removed.length) {
    const blocked = await rows<{ service_id: string }>(
      "SELECT service_id FROM request WHERE staff_id=$1 AND service_id=ANY($2) AND status IN ('PENDING','ACCEPTED','IN_PROGRESS') LIMIT 1",
      [staffId, removed],
      db
    )

    check(!blocked.length, 'ยังมีคำร้องคงค้างในระบบ ' + blocked[0]?.service_id)
    await db.query('DELETE FROM assignment WHERE staff=$1 AND service=ANY($2)', [staffId, removed])
    for (const s of removed) await log(db, p.id, 'assignment', staffId + ' / ' + s + ' / remove')
  }

  for (const [serviceId, primary] of desired) {
    if (currentMap.get(serviceId) === primary) continue
    await db.query(
      'INSERT INTO assignment(staff,service,primary_staff) VALUES($1,$2,$3) ON CONFLICT(staff,service) DO UPDATE SET primary_staff=excluded.primary_staff',
      [staffId, serviceId, primary]
    )
    await log(db, p.id, 'assignment', staffId + ' / ' + serviceId + ' / ' + (primary ? 'primary' : 'backup'))
  }
}

async function readPersonProfile(db: DB, f: FormData, fallback?: Person) {
  const name = fallback && !f.has('name') ? fallback.name : required(f, 'name', 200)
  const faculty = fallback && !f.has('faculty') ? fallback.faculty : required(f, 'faculty', 100)
  const department = fallback && !f.has('department') ? fallback.department : required(f, 'department', 100)
  const email = fallback && !f.has('email') ? fallback.email : required(f, 'email', 200)
  const phone = fallback && !f.has('phone') ? fallback.phone : required(f, 'phone', 50)
  const role = required(f, 'role', 10)

  check(['ADMIN', 'USER'].includes(role), 'บทบาทไม่ถูกต้อง')
  check(/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email), 'รูปแบบอีเมลไม่ถูกต้อง')

  if (!fallback || f.has('faculty')) {
    check(
      (await rows("SELECT id FROM master WHERE kind='faculty' AND id=$1 AND active", [faculty], db)).length,
      'กรุณาเลือกคณะ / วิทยาลัย'
    )
  }

  if (!fallback || f.has('department')) {
    check(
      (await rows("SELECT id FROM master WHERE kind='department' AND id=$1 AND active", [department], db)).length,
      'กรุณาเลือกหน่วยงาน'
    )
  }

  const staffGroup = f.has('staff_group') ? required(f, 'staff_group', 20) : fallback?.staff_group ?? 'ALL'

  check(Object.hasOwn(staffGroups, staffGroup), 'สายงานเจ้าหน้าที่ไม่ถูกต้อง')

  return { name, faculty, department, email, phone, role, staffGroup }
}

export async function manage(db: DB, p: Person, area: string, f: FormData) {
  check(
    Object.hasOwn(managed, area) && allowed(p, managed[area as keyof typeof managed][1]),
    'ไม่มีสิทธิ์บริหารส่วนนี้'
  )
  const op = required(f, 'op', 30)
  const key = required(f, 'id', 100)

  check(/^[\p{L}\p{M}\d_.-]+$/u.test(key), 'รหัสรายการไม่ถูกต้อง')
  const enabled = f.has('active')

  if (op === 'personCreate' && area === 'staff') {
    const [existing] = await rows<{ id: string }>('SELECT id FROM directory WHERE id=$1', [key], db)

    check(!existing, 'รหัสพนักงานนี้มีอยู่ในระบบแล้ว')

    const { name, faculty, department, email, phone, role, staffGroup } = await readPersonProfile(db, f)

    await db.query(
      'INSERT INTO directory(id,name,department,faculty,email,phone,role,permissions,active,available,staff_group) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)',
      [key, name, department, faculty, email, phone, role, [], enabled, role === 'ADMIN' && f.has('available'), staffGroup]
    )

    if (role === 'ADMIN' && f.has('syncAssignments')) {
      await syncStaffAssignments(db, p, key, f.getAll('assignments').map(String))
    }
  } else if (op === 'personDelete' && area === 'staff') {
    check(key !== p.id, 'ไม่สามารถลบบัญชีที่กำลังใช้งานอยู่')
    const [target] = await rows<Person>('SELECT * FROM directory WHERE id=$1', [key], db)

    check(target, 'ไม่พบบุคลากร')

    check(
      target.permissions.every(x => p.permissions.includes(x)),
      'ไม่สามารถลบบัญชีที่มีสิทธิ์สูงกว่า'
    )

    const [used] = await rows<{ n: number }>(
      'SELECT count(*)::int n FROM request WHERE staff_id=$1 OR owner_id=$1',
      [key],
      db
    )

    check(!used.n, 'ไม่สามารถลบได้ เนื่องจากมีประวัติคำร้องในระบบ กรุณาระงับการใช้งานบัญชีแทน')
    await db.query('DELETE FROM assignment WHERE staff=$1', [key])
    await db.query('DELETE FROM sessions WHERE employee=$1', [key])
    await db.query('DELETE FROM preset WHERE employee=$1', [key])
    await db.query('DELETE FROM directory WHERE id=$1', [key])
  } else if (op === 'person' && (area === 'staff' || area === 'permissions')) {
    const [target] = await rows<Person>('SELECT * FROM directory WHERE id=$1', [key], db)

    check(target, 'ไม่พบบุคลากร')

    check(target.permissions.every(x => p.permissions.includes(x)), 'ไม่สามารถแก้ไขบัญชีที่มีสิทธิ์สูงกว่า')

    if (area === 'permissions') {
      check(key !== p.id, 'ไม่สามารถเปลี่ยนสิทธิ์บัญชีที่ใช้งานอยู่')
      const selected = f.getAll('permissions').map(String)

      check(
        target.role === 'ADMIN' &&
          selected.every(k => Object.hasOwn(permissions, k) && p.permissions.includes(k as Permission)),
        'ไม่สามารถมอบสิทธิ์ที่ตนไม่มี'
      )
      await db.query('UPDATE directory SET permissions=$2 WHERE id=$1', [key, selected])
      await db.query('DELETE FROM sessions WHERE employee=$1', [key])
    } else {
      const { name, faculty, department, email, phone, role, staffGroup } = await readPersonProfile(db, f, target)

      check(key !== p.id || (role === target.role && enabled), 'ไม่สามารถเปลี่ยนบทบาทหรือระงับบัญชีที่กำลังใช้งานอยู่')

      if (!enabled || role === 'USER') {
        const [pending] = await rows<{ n: number }>(
          "SELECT count(*)::int n FROM request WHERE staff_id=$1 AND status IN ('PENDING','ACCEPTED','IN_PROGRESS')",
          [key],
          db
        )

        check(!pending.n, 'ยังมีงานค้าง ต้องดำเนินงานเดิมก่อนระงับหรือยกเลิกสิทธิ์')
        if (role === 'USER') await db.query('DELETE FROM assignment WHERE staff=$1', [key])
      }

      await db.query(
        "UPDATE directory SET name=$2,department=$3,faculty=$4,email=$5,phone=$6,role=$7,active=$8,available=$9,staff_group=$10,permissions=CASE WHEN $7='ADMIN' THEN permissions ELSE '{}' END WHERE id=$1",
        [key, name, department, faculty, email, phone, role, enabled, role === 'ADMIN' && f.has('available'), staffGroup]
      )

      if (role === 'ADMIN' && f.has('syncAssignments')) {
        await syncStaffAssignments(db, p, key, f.getAll('assignments').map(String))
      }

      if (key !== p.id) await db.query('DELETE FROM sessions WHERE employee=$1', [key])
    }
  } else if (op === 'assignment' && (area === 'staff' || area === 'services')) {
    const service = required(f, 'service', 100),
      mode = required(f, 'mode', 12)

    check(['primary', 'backup', 'remove'].includes(mode), 'การมอบหมายไม่ถูกต้อง')
    check((await rows("SELECT id FROM directory WHERE id=$1 AND role='ADMIN'", [key], db)).length, 'ไม่พบเจ้าหน้าที่')
    check((await rows('SELECT id FROM service WHERE id=$1', [service], db)).length, 'ไม่พบระบบ')
    if (mode === 'remove') {
      check(
        !(
          await rows(
            "SELECT id FROM request WHERE staff_id=$1 AND service_id=$2 AND status IN ('PENDING','ACCEPTED','IN_PROGRESS') LIMIT 1",
            [key, service],
            db
          )
        ).length,
        'ยังมีคำร้องคงค้างในระบบนี้'
      )
      await db.query('DELETE FROM assignment WHERE staff=$1 AND service=$2', [key, service])
    } else
      await db.query(
        'INSERT INTO assignment VALUES($1,$2,$3) ON CONFLICT(staff,service) DO UPDATE SET primary_staff=excluded.primary_staff',
        [key, service, mode === 'primary']
      )
    await log(db, p.id, 'assignment', key + ' / ' + service + ' / ' + mode)
  } else if (op === 'service' && area === 'services') {
    const cats = f.getAll('categories').map(String)

    check(
      cats.length &&
        cats.length ===
          (await rows("SELECT id FROM master WHERE kind='category' AND active AND id=ANY($1)", [cats], db)).length,
      'เลือกประเภทคำร้องที่ใช้งาน'
    )

    const group = required(f, 'group', 100),
      url = field(f, 'url', 500)

    check(!url || /^https?:\/\//i.test(url), 'URL ต้องขึ้นต้นด้วย https:// หรือ http://')
    check(
      (await rows("SELECT id FROM master WHERE kind='serviceGroup' AND id=$1 AND active", [group], db)).length,
      'กรุณาเลือกกลุ่มระบบ'
    )
    if (enabled)
      check(
        (
          await rows(
            "SELECT a.staff FROM assignment a JOIN directory d ON a.staff=d.id WHERE a.service=$1 AND d.role='ADMIN' AND d.active AND d.available LIMIT 1",
            [key],
            db
          )
        ).length,
        'กำหนดเจ้าหน้าที่พร้อมรับงานก่อนเปิดระบบ'
      )
    await db.query(
      `INSERT INTO service(id,name,group_id,scope,url,description,active,categories) VALUES($1,$2,$3,$4,$5,$6,$7,$8)
 ON CONFLICT(id) DO UPDATE SET name=excluded.name,group_id=excluded.group_id,scope=excluded.scope,url=excluded.url,description=excluded.description,active=excluded.active,categories=excluded.categories`,
      [key, required(f, 'name', 160), group, field(f, 'scope'), url, field(f, 'description'), enabled, cats]
    )
  } else if (op === 'master' || op === 'masterCreate') {
    const kind = required(f, 'kind', 30)

    check(masterAreas[area]?.includes(kind), 'ไม่มีสิทธิ์จัดการข้อมูลประเภทนี้')
    if (kind === 'status') check(Object.hasOwn(statuses, key) && enabled, 'สถานะต้องคงตาม workflow ทั้งหกสถานะ')
    if (kind === 'holiday')
      check(
        /^\d{4}-\d\d-\d\d$/.test(key) && new Date(key).toISOString().slice(0, 10) === key,
        'ระบุวันที่ ค.ศ. รูปแบบ YYYY-MM-DD'
      )
    if (kind === 'fiscal') check(/^2\d{3}$/.test(key), 'ปีงบประมาณต้องเป็นปี พ.ศ.')

    const parent = kind === 'category' ? required(f, 'category_group', 20) : null

    if (parent) check(Object.hasOwn(categoryGroups, parent), 'กลุ่มประเภทคำร้องไม่ถูกต้อง')

    const conflict = op === 'masterCreate' ? 'DO NOTHING' : 'DO UPDATE SET name=excluded.name,active=excluded.active' +
      (kind === 'category' ? ',parent=excluded.parent' : '')

    const result = await db.query(
      'INSERT INTO master(kind,id,name,active,parent) VALUES($1,$2,$3,$4,$5) ON CONFLICT(kind,id) ' + conflict,
      [kind, key, required(f, 'name', 200), enabled, parent]
    )

    check(result.rowCount, 'รหัสนี้มีอยู่แล้ว กรุณาใช้รหัสอื่น หรือเลือกแก้ไขรายการเดิม')
  } else if (op === 'policy' && area === 'settings') {
    const sla = Object.fromEntries(Object.keys(priorities).map(k => [k, numberField(f, k, 1, 2000)]))

    const days = f.getAll('days').map(Number),
      types = f.getAll('types').map(String)

    const opening = numberField(f, 'opening', 0, 23),
      closing = numberField(f, 'closing', 1, 24)

    check(
      days.length &&
        days.every(n => Number.isInteger(n) && n >= 1 && n <= 7) &&
        opening < closing &&
        types.length &&
        types.every(t => ['pdf', 'jpg', 'png'].includes(t)),
      'ตรวจสอบเวลาทำการและนโยบายไฟล์แนบ'
    )
    await db.query(
      'UPDATE portal_policy SET aging_hours=$1,soon_hours=$2,opening=$3,closing=$4,weekdays=$5,file_mb=$6,file_types=$7,prefer_primary=$8,sla_hours=$9',
      [
        numberField(f, 'aging', 1, 2000),
        numberField(f, 'soon', 1, 100),
        opening,
        closing,
        days,
        numberField(f, 'mb', 1, 5),
        types,
        f.has('primary'),
        sla
      ]
    )
    await recordQueue(db)
  } else if (op === 'operations' && area === 'settings') {
    const retention = f.get('retention') ? numberField(f, 'retention', 1, 36500) : null
    const frequency = f.get('backup') ? numberField(f, 'backup', 1, 8760) : null

    await db.query('UPDATE portal_policy SET retention_days=$1,backup_hours=$2', [retention, frequency])
  } else if (op === 'serviceSla' && area === 'settings') {
    const sla: Partial<Record<Priority, number>> = {}

    for (const k of Object.keys(priorities) as Priority[]) {
      if (f.get(k)) sla[k] = numberField(f, k, 1, 2000)
    }

    const [service] = await rows<{ sla_hours: Partial<Record<Priority, number>> }>(
      'SELECT sla_hours FROM service WHERE id=$1 FOR UPDATE', [key], db
    )

    check(service, 'ไม่พบระบบ')

    if (f.has('previousSla')) {
      check(f.get('previousSla') === JSON.stringify(service.sla_hours), 'ค่า SLA มีการเปลี่ยนแปลง กรุณาเลือกระบบและตรวจสอบค่าอีกครั้ง')
    }

    await db.query('UPDATE service SET sla_hours=$2 WHERE id=$1', [key, sla])
  } else check(false, 'รายการไม่ถูกต้อง')
  await db.query(
    "UPDATE service s SET active=false WHERE active AND NOT EXISTS(SELECT 1 FROM assignment a JOIN directory d ON a.staff=d.id WHERE a.service=s.id AND d.role='ADMIN' AND d.active AND d.available)"
  )
  await log(
    db,
    p.id,
    area + '.' + op,
    JSON.stringify(
      Object.fromEntries(
        Array.from(new Set(f.keys()))
          .filter(k => !['back', 'op'].includes(k))
          .map(k => [k, f.getAll(k)])
      )
    )
  )
}
