import { pool, rows } from './db'
import type { DB } from './db'
import { allowed, check, fiscalPeriod, preferredStaffGroup } from '../domain/model'
import type { Activity, CategoryGroup, Entry, Person, Policy, Service, StaffGroup, Ticket } from '../domain/model'

export type Params = Record<string, string>
export type Search = Record<string, string | string[] | undefined>

export function cleanSearch(raw: Search): Params {
  return Object.fromEntries(
    Object.entries(raw).filter(
      (p): p is [string, string] => p[0] !== 'facultyGroup' && typeof p[1] === 'string' && p[1].length > 0 && p[1].length <= 240
    )
  )
}

export const adminAreas = ['requests', 'queue', 'work', 'history', 'returned', 'reports']
export type View = 'personal' | 'admin'

export function scope(p: Person, view: View) {
  if (view === 'personal') return 'v.owner_id=$1'
  check(p.role === 'ADMIN', 'ไม่มีสิทธิ์เข้าถึงงานเจ้าหน้าที่')
  if (allowed(p, 'overview')) return '$1::text IS NOT NULL'
  
return 'v.staff_id=$1 AND EXISTS(SELECT 1 FROM assignment a WHERE a.staff=$1 AND a.service=v.service_id)'
}

export const fields: Record<string, [string, string, 'text' | 'number' | 'date' | 'choice']> = {
  q: ['ค้นหาหมายเลขหรือข้อความ', '', 'text'],
  year: ['ปีงบประมาณ', 'fiscal', 'number'],
  service: ['ระบบสารสนเทศ', 'service_id', 'choice'],
  category_group: ['กลุ่มประเภทคำร้อง', 'category_group', 'choice'],
  category: ['ประเภทคำร้อง', 'category_id', 'choice'],
  faculty: ['คณะ / วิทยาลัย', 'faculty', 'choice'],
  priority: ['ระดับความสำคัญ', 'priority', 'choice'],
  position: ['ลำดับคิว', 'position', 'number'],
  status: ['สถานะคำร้อง', 'status', 'choice'],
  follow: ['การติดตาม', 'follow', 'choice'],
  minQueue: ['ตั้งแต่คิว', 'position >=', 'number'],
  maxQueue: ['ถึงคิว', 'position <=', 'number'],
  quarter: ['ไตรมาส', 'quarter', 'number'],
  month: ['เดือน (1–12)', 'extract(month from entered_day::date)', 'number'],
  start: ['ส่งตั้งแต่', 'entered_day >=', 'date'],
  end: ['ส่งถึง', 'entered_day <=', 'date'],
  completeStart: ['เสร็จตั้งแต่', 'finished_day >=', 'date'],
  completeEnd: ['เสร็จถึง', 'finished_day <=', 'date'],
  department: ['หน่วยงาน', 'department', 'choice'],
  serviceGroup: ['กลุ่มระบบ', 'group_id', 'choice'],
  staff: ['เจ้าหน้าที่', 'staff_id', 'choice'],
  wait: ['รออย่างน้อย (ชม.)', 'wait_hours >=', 'number'],
  work: ['ดำเนินงานอย่างน้อย (ชม.)', 'work_hours >=', 'number'],
  sla: ['สถานะ SLA', 'sla', 'choice'],
  carry: ['งานข้ามปี', '', 'choice'],
  responsibility: ['ขอบเขตความรับผิดชอบ', 'scope', 'text'],
  sender: ['ผู้ส่งคำร้อง', '', 'text']
}
export const personalFields = ['q', 'year', 'service', 'category', 'status', 'start', 'end']

const orders: Record<string, string> = {
  newest: 'entered DESC,id',
  oldest: 'entered,id',
  queue: 'position NULLS LAST,entered,id',
  priority: "CASE priority WHEN 'HIGH' THEN 0 WHEN 'MEDIUM' THEN 1 ELSE 2 END,entered,id",
  wait: 'wait_hours DESC,id'
}

export const responseMeasured = 'accepted IS NOT NULL AND accepted >= entered'
export const resolutionMeasured = "status='COMPLETED' AND finished >= accepted"
export const slaMeasured = "status='COMPLETED' AND finished IS NOT NULL AND deadline IS NOT NULL"

const reportMetrics: Record<string, string> = {
  backlog: "status IN ('PENDING','ACCEPTED','IN_PROGRESS')",
  responded: responseMeasured,
  resolved: resolutionMeasured,
  ontime: slaMeasured + ' AND finished <= deadline'
}

const reportSortColumns: Record<string, string> = {
  id: 'id', subject: 'subject', entered: 'entered', service: 'service', category: 'category', category_group: 'category_group_name',
  faculty: 'faculty_name', department: 'department_name', staff: 'staff', status: 'status',
  sla: 'sla', position: 'position', priority: "CASE priority WHEN 'HIGH' THEN 1 WHEN 'MEDIUM' THEN 2 ELSE 3 END"
}

export function criteria(p: Person, view: View, area: string, params: Params) {
  const args: unknown[] = [p.id],
    clauses = [scope(p, view)]

  const bind = (v: unknown) => {
    args.push(v)
    
return '$' + args.length
  }

  let order =
    (view === 'admin' || params.sort !== 'priority') && Object.hasOwn(orders, params.sort)
      ? orders[params.sort]
      : area === 'queue'
        ? orders.queue
        : orders.newest

  if (view === 'admin' && area === 'reports') {
    if (params.metric) clauses.push(Object.hasOwn(reportMetrics, params.metric) ? reportMetrics[params.metric] : 'false')

    for (const [key, expression] of Object.entries({
      period: 'left(entered_day,7) = ', through: 'left(entered_day,7) <= ',
      closedMonth: "status='COMPLETED' AND left(finished_day,7) = ",
      weekday: "extract(isodow from entered AT TIME ZONE 'Asia/Bangkok')::int::text = ",
      hour: "extract(hour from entered AT TIME ZONE 'Asia/Bangkok')::int::text = "
    })) {
      if (params[key]) clauses.push(expression + bind(params[key]))
    }

    const [field, direction] = (params.sort ?? '').split('.')

    if (Object.hasOwn(reportSortColumns, field) && ['asc','desc'].includes(direction))
      order = reportSortColumns[field] + ' ' + direction + ' NULLS LAST,id'
  }

  if (area === 'queue') clauses.push("status='PENDING'")
  if (area === 'work') clauses.push("status IN ('PENDING','ACCEPTED','IN_PROGRESS')")
  if (area === 'returned') clauses.push("status='OUT_OF_SCOPE'")

  for (const [key, [, expression, type]] of Object.entries(fields)) {
    const value = params[key]

    if (!value || (view === 'personal' && !personalFields.includes(key))) continue

    if (key === 'q' || key === 'sender' || key === 'responsibility') {
      const search = bind('%' + value.replace(/[\\%_]/g, '\\$&') + '%')

      const columns =
        key === 'q'
          ? view === 'admin'
            ? ['id', 'subject', 'description']
            : ['id', 'subject']
          : key === 'sender'
            ? ['requester', 'owner_id']
            : ['scope']

      clauses.push('(' + columns.map(c => 'v.' + c + ' ILIKE ' + search).join(' OR ') + ')')
    } else if (key === 'carry') {
      if (value === 'yes')
        clauses.push(
          "fiscal < coalesce(extract(year from ((finished AT TIME ZONE 'Asia/Bangkok')+interval '3 months'))::int+543," +
            bind(fiscalPeriod(new Date()).year) +
            '::int)'
        )
    } else {
      if (type === 'number' && !/^\d{1,7}$/.test(value)) {
        clauses.push('false')
        continue
      }

      if (type === 'date' && !/^\d{4}-\d\d-\d\d$/.test(value)) {
        clauses.push('false')
        continue
      }

      if (key.startsWith('complete')) clauses.push("status='COMPLETED'")
      clauses.push(expression + (/(>=|<=)$/.test(expression) ? ' ' : ' = ') + bind(value))
    }
  }

  
return {
    from: ' FROM request_view v WHERE ' + clauses.join(' AND '),
    args,
    order
  }
}

export async function ticketList(p: Person, view: View, area: string, params: Params, all = false, db: DB = pool(), knownTotal?: number) {
  const { from, args, order } = criteria(p, view, area, params)
  const size = [10, 25, 50, 100].includes(Number(params.size)) ? Number(params.size) : 10
  const total = knownTotal ?? (await rows<{ total: number }>('SELECT count(*)::int total' + from, args, db))[0].total
  const page = Math.min(Math.max(1, parseInt(params.page) || 1), Math.max(1, Math.ceil(total / size)))

  const items = await rows<Ticket>(
    'SELECT v.*' + from + ' ORDER BY ' + order + (all ? '' : ' LIMIT ' + size + ' OFFSET ' + (page - 1) * size),
    args,
    db
  )

  
return { items, total, page, size }
}

export async function one(p: Person, view: View, id: string, db: DB = pool()) {
  return (
    await rows<Ticket>('SELECT v.* FROM request_view v WHERE ' + scope(p, view) + ' AND v.id=$2', [p.id, id], db)
  )[0]
}

export async function events(id: string, view: View) {
  return rows<Activity>(
    'SELECT ' +
      (view === 'personal' ? "seq,at,public_status,'' actor,'' detail,'' action" : '*') +
      ' FROM event WHERE request_id=$1 ' +
      (view === 'personal' ? 'AND public_status IS NOT NULL ' : '') +
      'ORDER BY seq',
    [id]
  )
}

export const masters = (db: DB = pool()) =>
  rows<Entry>("SELECT kind,id,name,parent,active FROM master WHERE kind <> 'facultyGroup' ORDER BY kind,id", [], db)

export function availableAssignees(
  service: string,
  group: CategoryGroup,
  exclude: string | null,
  db: DB | null = null,
  includeUnmatched = false
) {
  return rows<{ id: string; name: string; staff_group: StaffGroup }>(
    `SELECT d.id,d.name,d.staff_group FROM assignment a JOIN directory d ON d.id=a.staff CROSS JOIN portal_policy p
     WHERE a.service=$1 AND d.active AND d.available AND d.role='ADMIN' AND d.id IS DISTINCT FROM $3
     AND ($4 OR d.staff_group IN ($2,'ALL') OR NOT EXISTS (
       SELECT 1 FROM assignment ax JOIN directory dx ON dx.id=ax.staff
       WHERE ax.service=$1 AND dx.active AND dx.available AND dx.role='ADMIN'
         AND dx.staff_group IN ($2,'ALL') AND dx.id IS DISTINCT FROM $3))
     ORDER BY CASE d.staff_group WHEN $2 THEN 0 WHEN 'ALL' THEN 1 ELSE 2 END,
       (a.primary_staff AND p.prefer_primary) DESC,
       (SELECT count(*) FROM request WHERE staff_id=d.id AND status IN ('PENDING','ACCEPTED','IN_PROGRESS')),d.id`,
    [service, preferredStaffGroup(group), exclude, includeUnmatched],
    db ?? pool()
  )
}

export async function policy(db: DB = pool()) {
  return (await rows<Policy>('SELECT * FROM portal_policy', [], db))[0]
}

export const availableServices = () =>
  rows<Service>(
    "SELECT s.* FROM service s WHERE s.active AND EXISTS(SELECT 1 FROM assignment a JOIN directory d ON d.id=a.staff WHERE a.service=s.id AND d.active AND d.available AND d.role='ADMIN') ORDER BY s.name"
  )

export async function summaries(p: Person, view: View, params: Params) {
  const { from, args } = criteria(p, view, 'reports', params)

  const dimensions = {
    status: 'status',
    priority: 'priority',
    month: 'left(entered_day,7)',
    quarter: 'quarter::text',
    faculty: 'faculty_name',
    department: 'department_name',
    service: 'service',
    category_group: 'category_group_name',
    category: 'category',
    staff: 'staff',
    sla: 'sla',
    year: 'fiscal::text'
  }

  const groups: Record<string, { label: string; n: number }[]> = {}

  await Promise.all(
    Object.entries(dimensions)
      .filter(([k]) => view === 'admin' || ['status', 'priority', 'month'].includes(k))
      .map(async ([k, col]) => {
        groups[k] = await rows<{ label: string; n: number }>(
          'SELECT ' +
            col +
            ' label,count(*)::int n' +
            from +
            ' GROUP BY 1 ORDER BY ' +
            (k === 'month' || k === 'year' || k === 'quarter' ? '1' : '2 DESC,1'),
          args
        )
      })
  )
  
return groups
}

export async function facets(p: Person, view: View) {
  const allowedKeys: Record<string, string> = {
    service: 'service_id',
    category_group: 'category_group',
    category: 'category_id',
    faculty: 'faculty',
    department: 'department',
    staff: 'staff_id',
    serviceGroup: 'group_id'
  }

  const labels: Record<string, string> = {
    service: 'service',
    category_group: 'category_group_name',
    category: 'category',
    faculty: 'faculty_name',
    department: 'department_name',
    staff: 'staff'
  }

  const data: Record<string, { id: string; name: string }[]> = {}

  await Promise.all(
    Object.entries(allowedKeys)
      .filter(([k]) => view === 'admin' || personalFields.includes(k))
      .map(async ([k, col]) => {
        data[k] = await rows<{ id: string; name: string }>(
          'SELECT DISTINCT ' +
            col +
            ' id,' +
            (labels[k] ?? "(SELECT name FROM master WHERE kind='" + k + "' AND master.id=v." + col + ')') +
            ' name FROM request_view v WHERE ' +
            scope(p, view) +
            ' ORDER BY 2',
          [p.id]
        )
      })
  )
  
return data
}
