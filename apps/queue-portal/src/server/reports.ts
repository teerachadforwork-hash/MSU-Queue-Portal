import { pool, rows } from './db'
import type { DB } from './db'
import { criteria, scope, responseMeasured, resolutionMeasured, slaMeasured, ticketList } from './query'
import type { Params } from './query'
import type { Person } from '../domain/model'
import type { ReportData } from '../domain/report'

// Only fixed SQL fragments are composed here. All request values are bound by criteria().
const dimensionColumns = {
  faculty: ['faculty', 'faculty_name'],
  department: ['department', 'department_name'],
  service: ['service_id', 'service'],
  category: ['category_id', 'category'],
  status: ['status', 'status'],
  priority: ['priority', 'priority'],
  sla: ['sla', 'sla']
} as const

const jsonRows = (query: string) => `(SELECT coalesce(json_agg(t), '[]') FROM (${query}) t)`

function buckets(id: string, label = id, segment?: string, condition = '') {
  return jsonRows(`SELECT ${id} id, max(${label}) label, count(*)::int n ${segment ? ', ' + segment + ' segment' : ''}
    FROM filtered ${condition} GROUP BY ${id} ${segment ? ', ' + segment : ''} ORDER BY n DESC, id`)
}

const dimensions = Object.entries(dimensionColumns)
  .map(([name, [id, label]]) => `'${name}', ${buckets(id, label)}`)
  .join(',')

const response = `avg(wait_hours) FILTER (WHERE ${responseMeasured})`
const resolution = `avg(work_hours) FILTER (WHERE ${resolutionMeasured})`

export async function aggregateReport(person: Person, params: Params, db: DB = pool()) {
  const { from, args } = criteria(person, 'admin', 'reports', params)

  const [data] = await rows<ReportData>(
    `WITH filtered AS MATERIALIZED (
    SELECT faculty,faculty_name,department,department_name,service_id,service,category_id,category,status,priority,sla,
      fiscal,quarter,entered,accepted,finished,deadline,entered_day,finished_day,wait_hours,work_hours,staff_id,staff ${from}
  ) SELECT count(*)::int total, ${response} response, ${resolution} resolution,
    percentile_cont(0.5) within group(order by work_hours) FILTER (WHERE ${resolutionMeasured}) median,
    count(*) FILTER (WHERE ${slaMeasured})::int eligible,
    count(*) FILTER (WHERE ${slaMeasured} AND finished <= deadline)::int ontime,
    (now() AT TIME ZONE 'Asia/Bangkok')::date::text today,
    json_build_object(${dimensions}) groups,
    ${buckets('left(entered_day,7)')} months,
    ${buckets('left(finished_day,7)', undefined, undefined, "WHERE status='COMPLETED' AND finished IS NOT NULL")} "closedMonths",
    ${buckets("fiscal::text || '-Q' || quarter::text")} quarters, ${buckets('fiscal::text')} years,
    ${buckets('staff_id', 'staff', 'status')} workload, ${buckets('service_id', 'service', 'category_id')} problems,
    ${buckets('faculty', 'faculty_name', 'priority')} urgency,
    ${jsonRows(`SELECT staff_id id,max(staff) label,${response} response,${resolution} resolution FROM filtered GROUP BY staff_id
      HAVING count(*) FILTER (WHERE ${responseMeasured} OR (${resolutionMeasured})) > 0 ORDER BY label,id`)} "staffTimes",
    ${jsonRows(`SELECT service_id id,max(service) label,count(*)::int n,
      percentile_cont(ARRAY[0.,0.25,0.5,0.75,1.]) WITHIN GROUP(ORDER BY work_hours) values
      FROM filtered WHERE ${resolutionMeasured} GROUP BY service_id HAVING count(*) >= 5 ORDER BY label,id`)} boxes,
    ${jsonRows(`SELECT extract(isodow from entered AT TIME ZONE 'Asia/Bangkok')::int AS day,
      extract(hour from entered AT TIME ZONE 'Asia/Bangkok')::int AS hour,count(*)::int n FROM filtered GROUP BY 1,2 ORDER BY 1,2`)} heat
    FROM filtered`,
    args,
    db
  )

  
return data
}

export type Choices = Record<string, { id: string; name: string }[]>

async function reportChoices(person: Person, db: DB) {
  const columns = {
    ...dimensionColumns,
    staff: ['staff_id', 'staff'],
    year: ['fiscal::text', 'fiscal::text'],
    facultyGroup: [
      'faculty_group',
      "(SELECT name FROM master WHERE kind='facultyGroup' AND master.id=v.faculty_group)"
    ],
    serviceGroup: ['group_id', "(SELECT name FROM master WHERE kind='serviceGroup' AND master.id=v.group_id)"]
  }

  const lists = Object.entries(columns).map(
    ([name, [id, label]]) =>
      `'${name}',${jsonRows(
        `SELECT ${id} id,coalesce(max(${label}),${id}) name FROM visible v GROUP BY ${id} ORDER BY name`
      )}`
  )

  const [record] = await rows<{ options: Choices }>(
    `WITH visible AS MATERIALIZED (
    SELECT faculty,faculty_name,department,department_name,service_id,service,category_id,category,status,priority,sla,
    staff_id,staff,fiscal,faculty_group,group_id FROM request_view v WHERE ${scope(person, 'admin')})
    SELECT json_build_object(${lists.join(',')}) options`,
    [person.id],
    db
  )

  
return record.options
}

export async function loadReport(person: Person, params: Params) {
  const db = await pool().connect()

  try {
    await db.query('BEGIN TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY')
    const data = await aggregateReport(person, params, db)
    const list = await ticketList(person, 'admin', 'reports', params, false, db, data.total)
    const choices = await reportChoices(person, db)

    const presets = await rows<{ name: string; filters: string }>(
      "SELECT name,filters FROM preset WHERE employee=$1 AND area='reports' ORDER BY name",
      [person.id],
      db
    )

    await db.query('COMMIT')
    
return { data, list, choices, presets }
  } catch (error) {
    await db.query('ROLLBACK')
    throw error
  } finally {
    db.release()
  }
}
