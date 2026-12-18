import { randomUUID } from 'node:crypto'

import { log, rows } from './db'
import type { DB } from './db'
import {
  allowed,
  categoryGroupForStaff,
  check,
  classifyPriority,
  fiscalPeriod,
  statuses,
  transitions
} from '../domain/model'
import type { CategoryGroup, Person, Service, Status } from '../domain/model'
import { availableAssignees, one, policy } from './query'
import type { View } from './query'

// Preserve the remaining working time, or the lateness already accrued, when a pause ends.
const deadlineAfterPause = `CASE
  WHEN paused IS NULL THEN deadline
  WHEN deadline > paused THEN work_deadline(now(), business_hours_between(paused, deadline))
  ELSE now() - (paused - deadline)
END`

export function field(form: FormData, key: string, max = 5000) {
  const value = form.get(key)

  check(typeof value === 'string' && value.trim().length <= max, 'ข้อมูลไม่ถูกต้องหรือยาวเกินกำหนด')
  
return value.trim()
}

export function required(form: FormData, key: string, max = 5000) {
  const value = field(form, key, max)

  check(value, 'กรุณากรอกข้อมูลให้ครบ')
  
return value
}

export function numberField(form: FormData, key: string, min: number, max: number) {
  const n = Number(required(form, key))

  check(Number.isInteger(n) && n >= min && n <= max, 'ค่าตัวเลขอยู่นอกช่วงที่กำหนด')
  
return n
}

export async function recordQueue(db: DB) {
  await db.query(`INSERT INTO queue_history(request_id,position) SELECT r.id,q.position FROM request r LEFT JOIN active_queue q ON q.id=r.id
 LEFT JOIN LATERAL(SELECT position,seq FROM queue_history h WHERE h.request_id=r.id ORDER BY seq DESC LIMIT 1) old ON true
 WHERE old.position IS DISTINCT FROM q.position`)
}

async function attach(db: DB, form: FormData, id: string) {
  const rules = await policy(db)
  const files = form.getAll('files').filter((item): item is File => typeof item !== 'string' && item.size > 0)

  check(files.length <= 3, 'แนบไฟล์ได้ไม่เกิน 3 ไฟล์ต่อคำร้อง')
  const [{ n }] = await rows<{ n: number }>('SELECT count(*)::int n FROM attachment WHERE request_id=$1', [id], db)

  check(n + files.length <= 3, 'คำร้องหนึ่งแนบได้ไม่เกิน 3 ไฟล์')

  for (const file of files) {
    check(file.size <= rules.file_mb * 1024 * 1024, 'ไฟล์แนบมีขนาดเกินนโยบาย')
    const bytes = Buffer.from(await file.arrayBuffer())

    const ext =
      bytes.subarray(0, 5).toString() === '%PDF-'
        ? 'pdf'
        : bytes.subarray(0, 8).toString('hex') === '89504e470d0a1a0a'
          ? 'png'
          : bytes.subarray(0, 3).toString('hex') === 'ffd8ff'
            ? 'jpg'
            : ''

    check(
      ext &&
        rules.file_types.includes(ext) &&
        file.name
          .toLowerCase()
          .replace(/\.jpeg$/, '.jpg')
          .endsWith('.' + ext),
      'ชนิดไฟล์หรือเนื้อหาไฟล์แนบไม่ถูกต้อง'
    )
    await db.query('INSERT INTO attachment(id,request_id,name,mime,bytes) VALUES($1,$2,$3,$4,$5)', [
      randomUUID(),
      id,
      file.name.replace(/[\\/\r\n\u0000]/g, '_').slice(-160),
      ext === 'pdf' ? 'application/pdf' : 'image/' + (ext === 'jpg' ? 'jpeg' : ext),
      bytes
    ])
  }
}

function contactFields(form: FormData, email: string, phone: string) {
  const contactEmail = form.has('contact_email') ? required(form, 'contact_email', 254) : email
  const contactPhone = form.has('contact_phone') ? required(form, 'contact_phone', 50) : phone

  check(/^[^\s@,;<>"]+@[^\s@,;<>"]+\.[^\s@,;<>"]+$/.test(contactEmail), 'กรุณาระบุอีเมลสำหรับติดต่อหนึ่งที่อยู่')
  check(contactPhone.length <= 50 && /\d{2}/.test(contactPhone) &&
    /^[+\d(][\d\s()+.-]*(?:(?:ต่อ|ext\.?|x)\s*\d+)?$/i.test(contactPhone), 'กรุณาระบุเบอร์โทรศัพท์สำหรับติดต่อ')

  return { contactEmail, contactPhone }
}

type MailEvent = 'create' | 'transfer' | Status

async function queueEmail(db: DB, id: string, event: MailEvent) {
  const label = event === 'create' ? 'ได้รับคำร้องใหม่' : event === 'transfer' ? 'ส่งต่อคำร้อง' :
    event === 'OUT_OF_SCOPE' ? 'ส่งคืนคำร้อง' : statuses[event]

  await db.query(
    `INSERT INTO email_outbox(request_id,recipient,event_type,subject,body_text)
     SELECT r.id,mail.recipient,$2,'[MSU-ReQuest] ' || r.id || ' · ' || $3,
       concat_ws(chr(10),$3 || ' · ' || r.id,r.subject)
     FROM request r JOIN directory d ON d.id=r.staff_id JOIN directory owner ON owner.id=r.owner_id
     CROSS JOIN LATERAL (SELECT DISTINCT ON (lower(addr)) addr AS recipient
       FROM unnest(ARRAY[coalesce(nullif(r.contact_email,''),owner.email),d.email]) addr
       WHERE btrim(addr)<>'' ORDER BY lower(addr),addr) mail WHERE r.id=$1`,
    [id, event, label]
  )
}

async function recordTransfer(db: DB, actor: string, id: string, previous: string, next: string, reason: string) {
  await log(db, actor, 'transfer', previous + ' → ' + next + ' · ' + reason, id)
  await queueEmail(db, id, 'transfer')
}

export async function submit(db: DB, p: Person, form: FormData) {
  const key = required(form, 'key', 36)

  check(/^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i.test(key), 'กรุณาเปิดแบบฟอร์มใหม่')

  const [prior] = await rows<{ id: string }>(
    'SELECT id FROM request WHERE owner_id=$1 AND form_key=$2',
    [p.id, key],
    db
  )

  if (prior) return prior.id

  const serviceId = required(form, 'service', 100),
    category = required(form, 'category', 100),
    subject = required(form, 'subject', 200),
    description = required(form, 'description')

  const { contactEmail, contactPhone } = contactFields(form, p.email, p.phone)

  const [s] = await rows<Service & { category_group: CategoryGroup }>(
    "SELECT s.*,coalesce(c.parent,'CG-GENERAL') category_group FROM service s JOIN master c ON c.id=$2 AND c.kind='category' AND c.active WHERE s.id=$1 AND s.active AND $2=ANY(s.categories)",
    [serviceId, category],
    db
  )

  check(s, 'ระบบหรือประเภทคำร้องนี้ปิดรับคำร้องแล้ว')

  const [assigned] = await availableAssignees(s.id, s.category_group, null, db)

  check(assigned, 'ยังไม่มีเจ้าหน้าที่พร้อมรับคำร้องของระบบนี้')
  const original = form.get('original')?.toString() || null

  if (original) check(await one(p, 'personal', original, db), 'ไม่พบคำร้องอ้างอิง')

  const now = new Date(),
    { year, quarter } = fiscalPeriod(now),
    priority = classifyPriority(subject, description)

  const [seq] = await rows<{ n: string }>("SELECT nextval('request_serial') n", [], db)
  const id = 'REQ-' + year + '-' + String(seq.n).padStart(6, '0')

  // Existing databases require a non-null value in the retired faculty_group column.
  await db.query(
    `INSERT INTO request(id,form_key,owner_id,staff_id,service_id,category_id,subject,description,entered,fiscal,quarter,priority,status,faculty,faculty_name,faculty_group,department,department_name,requester,deadline,original,contact_email,contact_phone,category_group)
 VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,'PENDING',$13,$14,'',$15,$16,$17,work_deadline($9,$18),$19,$20,$21,$22)`,
    [
      id,
      key,
      p.id,
      assigned.id,
      s.id,
      category,
      subject,
      description,
      now,
      year,
      quarter,
      priority,
      p.faculty,
      p.faculty_name,
      p.department,
      p.department_name,
      p.name,
      s.sla_hours[priority] ?? (await policy(db)).sla_hours[priority],
      original,
      contactEmail,
      contactPhone,
      s.category_group
    ]
  )
  await attach(db, form, id)
  await log(db, p.id, 'create', '', id, 'PENDING')
  await log(db, 'system', 'assign', assigned.id, id)
  await queueEmail(db, id, 'create')
  await recordQueue(db)
  
return id
}

export async function updateTicket(db: DB, p: Person, view: View, id: string, form: FormData) {
  const r = await one(p, view, id, db)

  check(r, 'ไม่พบคำร้องในขอบเขตสิทธิ์')
  check(r.version === Number(form.get('version')), 'คำร้องมีการเปลี่ยนแปลง กรุณาอ่านข้อมูลล่าสุด')
  const action = required(form, 'op', 40)
  const note = String(form.get('note') ?? '').trim()

  check(note.length <= 5000, 'ข้อความยาวเกินกำหนด')
  const active = ['PENDING', 'ACCEPTED', 'IN_PROGRESS'].includes(r.status)

  const change = async (sql: string, ...values: unknown[]) =>
    db.query('UPDATE request SET version=version+1,' + sql + ' WHERE id=$1', [id, ...values])

  if (view === 'personal') {
    if (action === 'edit') {
      check(r.status === 'PENDING', 'แก้ไขได้เฉพาะก่อนรับเรื่อง')

      const subject = required(form, 'subject', 200),
        description = required(form, 'description'),
        category = required(form, 'category', 100)

      const { contactEmail, contactPhone } = contactFields(form, r.contact_email || p.email, r.contact_phone || p.phone)

      const [s] = await rows<Service & { category_group: CategoryGroup }>(
        "SELECT s.*,coalesce(c.parent,'CG-GENERAL') category_group FROM service s JOIN master c ON c.id=$2 AND c.kind='category' AND c.active WHERE s.id=$1 AND $2=ANY(categories)",
        [r.service_id, category],
        db
      )

      check(s, 'ประเภทคำร้องไม่ถูกต้อง')

      const priority = classifyPriority(subject, description)
      const group = category === r.category_id ? r.category_group : s.category_group
      let staffId = r.staff_id

      if (group !== r.category_group) {
        const [assigned] = await availableAssignees(s.id, group, null, db)

        check(assigned, 'ยังไม่มีเจ้าหน้าที่พร้อมรับคำร้องของระบบนี้')
        staffId = assigned.id
      }

      await change(
        'subject=$2,description=$3,priority=$4,category_id=$5,deadline=work_deadline(entered,$6),contact_email=$7,contact_phone=$8,category_group=$9,staff_id=$10',
        subject,
        description,
        priority,
        category,
        s.sla_hours[priority] ?? (await policy(db)).sla_hours[priority],
        contactEmail, contactPhone, group, staffId
      )
      await attach(db, form, id)
      if (staffId !== r.staff_id) await recordTransfer(db, 'system', id, r.staff_id, staffId, 'เปลี่ยนกลุ่มประเภทคำร้อง')
    } else if (action === 'ack') {
      check(r.status === 'COMPLETED' && !r.acknowledged, 'ไม่สามารถยืนยันผลได้')
      await change('acknowledged=now()')
    } else {
      check(action === 'CANCELLED' && r.status === 'PENDING', 'ยกเลิกได้เฉพาะก่อนรับเรื่อง')
      await change("status='CANCELLED',finished=now(),extension_hours=NULL,extension_reason=NULL")
    }
  } else {
    check(r.staff_id === p.id || (action === 'approve' && allowed(p, 'extensions')), 'ดำเนินการได้เฉพาะงานที่รับผิดชอบ')

    if (transitions[r.status].includes(action as Status)) {
      if (action === 'ACCEPTED') check(r.position === 1, 'กรุณารับเรื่องตามลำดับคิวจริง')
      if (['CANCELLED', 'OUT_OF_SCOPE', 'COMPLETED'].includes(action) || r.status === 'COMPLETED')
        check(note, 'กรุณาระบุผลการดำเนินงานหรือเหตุผล')
      if (action === 'COMPLETED')
        await change(
          `status=$2,resolution=$3,finished=now(),finish_fiscal=$4,deadline=${deadlineAfterPause},
           paused=NULL,extension_hours=NULL,extension_reason=NULL`,
          action,
          note,
          fiscalPeriod(new Date()).year
        )
      else if (action === 'CANCELLED' || action === 'OUT_OF_SCOPE')
        await change('status=$2,finished=now(),reason=$3,paused=NULL,extension_hours=NULL,extension_reason=NULL', action, note)
      else if (action === 'ACCEPTED') await change('status=$2,accepted=now()', action)
      else await change('status=$2,finished=NULL,finish_fiscal=NULL,resolution=NULL,acknowledged=NULL', action)
    } else {
      check(active, 'งานนี้สิ้นสุดการติดตามแล้ว')
      if (action === 'transfer') {
        check(note, 'กรุณาระบุเหตุผลในการส่งต่อ')
        const target = required(form, 'target', 110)
        const groupTarget = target === 'group:TECH' ? 'TECH' : target === 'group:GENERAL' ? 'GENERAL' : null
        const group = groupTarget ? categoryGroupForStaff(groupTarget, r.category_group) : r.category_group
        const candidates = await availableAssignees(r.service_id, group, r.staff_id, db, true)

        const next = groupTarget
          ? candidates.find(d => d.staff_group === groupTarget || d.staff_group === 'ALL')
          : candidates.find(d => target === 'staff:' + d.id)

        check(next, 'ไม่พบเจ้าหน้าที่ปลายทางที่พร้อมรับคำร้องในระบบนี้')
        await change('staff_id=$2,category_group=$3', next.id, categoryGroupForStaff(next.staff_group, group))
        await recordTransfer(db, p.id, id, r.staff_id, next.id, note)
      } else if (action === 'verify') {
        check(r.status === 'PENDING', 'ตรวจสอบได้เฉพาะก่อนรับเรื่อง')
        await change('follow_result=follow_result')
      } else if (action === 'note') {
        check(note, 'กรุณากรอกบันทึกภายใน')
        await change('follow_result=follow_result')
      } else if (action === 'followup') {
        const date = required(form, 'date', 10)

        check(/^\d{4}-\d\d-\d\d$/.test(date) && note, 'กรุณาระบุวันและผลติดตาม')
        await change('follow_date=$2,follow_result=$3', date, note)
      } else if (action === 'pause') {
        check(!r.paused && r.status === 'IN_PROGRESS' && note, 'การหยุดนับเวลาต้องระบุเหตุผลระหว่างดำเนินงาน')
        await change('paused=now()')
      } else if (action === 'resume') {
        check(r.paused, 'ยังไม่ได้หยุดนับเวลา')
        await change(`deadline=${deadlineAfterPause},paused=NULL`)
      } else if (action === 'extend') {
        check(!r.extension_hours && note, 'กรุณาระบุเหตุผล หรือรออนุมัติรายการเดิม')
        await change('extension_hours=$2,extension_reason=$3', numberField(form, 'hours', 1, 500), note)
      } else if (action === 'approve') {
        check(allowed(p, 'extensions') && r.extension_hours, 'ไม่มีสิทธิ์หรือไม่พบคำขอขยายเวลา')
        await change('deadline=work_deadline(deadline,extension_hours),extension_hours=NULL,extension_reason=NULL')
      } else if (action === 'link') {
        const other = required(form, 'related', 80)

        check(id !== other && (await one(p, 'admin', other, db)), 'ไม่พบคำร้องที่เกี่ยวข้องในขอบเขตสิทธิ์')
        await db.query(
          'INSERT INTO related VALUES(least($1::text,$2::text),greatest($1::text,$2::text)) ON CONFLICT DO NOTHING',
          [id, other]
        )
        await change('follow_result=follow_result')
      } else check(false, 'การดำเนินการไม่ตรงกับสถานะปัจจุบัน')
    }
  }

  const status = Object.hasOwn(statuses, action) ? action as Status : null

  if (action !== 'transfer') await log(db, p.id, action, note, id, status)
  if (status) await queueEmail(db, id, status)
  await recordQueue(db)
}
