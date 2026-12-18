import assert from 'node:assert/strict'
import test from 'node:test'

import type { Person } from '../src/domain/model'
import { monthAxis } from '../src/domain/report'
import { buildReportCharts } from '../src/domain/report-charts'
import { aggregateReport } from '../src/server/reports'
import { pool, rows } from '../src/server/db'
import { ticketList } from '../src/server/query'

test('scoped reporting reconciles to source requests, terminal outcomes and fiscal boundaries', async () => {
  const url = new URL(process.env.DATABASE_URL!)

  assert.equal(url.hostname, '127.0.0.1')
  assert.equal(url.username, 'portal_dev')
  const db = await pool().connect()

  try {
    await db.query('BEGIN')

    const [manager] = await rows<Person>(
      "SELECT * FROM directory WHERE role='ADMIN' AND 'overview'=ANY(permissions) LIMIT 1",
      [],
      db
    )

    const [staff] = await rows<Person>(
      "SELECT * FROM directory WHERE role='ADMIN' AND NOT ('overview'=ANY(permissions)) LIMIT 1",
      [],
      db
    )

    const [user] = await rows<Person>("SELECT * FROM directory WHERE role='USER' LIMIT 1", [], db)

    await assert.rejects(aggregateReport(user, {}, db))
    const subject = 'report-reconciliation-' + crypto.randomUUID()


    // Use the existing directory and service keys. The transaction is always rolled back.
    await db.query(
      `INSERT INTO request(id,form_key,owner_id,staff_id,service_id,category_id,subject,description,entered,
      fiscal,quarter,priority,status,faculty,faculty_name,faculty_group,department,department_name,requester,accepted,finished,deadline)
      SELECT gen_random_uuid()::text,gen_random_uuid(),d.id,a.staff,a.service,s.categories[1],$1,'',t,
      extract(year FROM (t AT TIME ZONE 'Asia/Bangkok') + interval '3 months')::int+543,
      extract(quarter FROM (t AT TIME ZONE 'Asia/Bangkok') + interval '3 months')::int,
      'LOW',st,d.faculty,d.faculty,'',d.department,d.department,d.name,
      CASE WHEN st='COMPLETED' THEN t + interval '1 hour' END,
      CASE WHEN st IN ('COMPLETED','CANCELLED','OUT_OF_SCOPE') THEN t + hrs*interval '1 hour' END,
      t+interval '4 hours'
      FROM directory d CROSS JOIN (SELECT * FROM assignment WHERE staff=$2 LIMIT 1) a JOIN service s ON s.id=a.service
      CROSS JOIN (VALUES ('2025-09-30 23:59+07'::timestamptz,'COMPLETED',2),
        ('2025-10-01 00:00+07','COMPLETED',6),('2025-12-01 02:00+07','CANCELLED',1),
        ('2026-01-04 15:00+07','OUT_OF_SCOPE',1),('2026-01-05 00:00+07','PENDING',0),
        ('2026-10-01 00:00+07','COMPLETED',3)) x(t,st,hrs)
      WHERE d.id=$3`,
      [subject, staff.id, user.id]
    )
    await db.query("UPDATE request SET category_group='CG-TECH' WHERE subject=$1 AND status='COMPLETED'", [subject])
    const params = { q: subject }
    const data = await aggregateReport(staff, params, db)

    assert.equal(data.total, 6)
    assert.deepEqual(data.groups.category_group.map(row => [row.id, row.n]), [['CG-GENERAL', 3], ['CG-TECH', 3]])
    for (const group of Object.values(data.groups))
      assert.equal(
        group.reduce((sum, row) => sum + row.n, 0),
        data.total
      )
    for (const group of [data.workload, data.problems, data.urgency, data.heat])
      assert.equal(
        group.reduce((sum, row) => sum + row.n, 0),
        6
      )
    assert.equal(data.eligible, 3)
    assert.equal(data.ontime, 2)
    assert.equal(data.groups.sla.find(row => row.id === 'FINISHED')?.n, 5)
    assert.equal(data.response, 1)
    assert.equal(data.resolution, 8 / 3)
    assert.equal(data.boxes.length, 0)
    assert.equal(monthAxis(data, { year: '2569' }).length, 12)
    const sections = buildReportCharts(data, params)
    const monthly = sections[0].charts[0]

    assert.equal(monthly.rows.find(r => r.filter?.period === '2025-11')?.values[0], 0)
    assert.deepEqual(
      data.quarters
        .filter(r => r.id.endsWith('Q1'))
        .map(r => r.id)
        .sort(),
      ['2569-Q1', '2570-Q1']
    )

    const combinations: Record<string,string>[] = [
      { category_group: 'CG-TECH' },
      { year: '2569', quarter: '1' },
      { period: '2025-10' },
      { hour: '0', weekday: '3' },
      { metric: 'ontime' },
      { metric: 'backlog' },
      { closedMonth: '2025-10' },
      { sla: 'FINISHED', status: 'CANCELLED' }
    ]

    for (const extra of combinations) {
      const filters = { ...params, ...extra }
      const report = await aggregateReport(staff, filters, db)
      const list = await ticketList(staff, 'admin', 'reports', filters, true, db)

      assert.ok(report.total > 0)
      assert.equal(report.total, list.items.length)
      assert.equal(new Set(list.items.map(r => r.id)).size, report.total)
    }

    const cumulative=sections.flatMap(s=>s.charts).find(chart=>chart.kind==='line')!

    assert.equal(cumulative.rows.at(-1)?.values[0],6)
    await db.query(`UPDATE request SET accepted=entered+interval '1 hour',finished=entered+interval '5 hours',
      status='COMPLETED' WHERE subject=$1 AND status<>'COMPLETED'`,[subject])
    const completed=await aggregateReport(manager,params,db)

    assert.equal(completed.boxes[0].n,6)
    assert.deepEqual(completed.boxes[0].values,[1,2.5,4,4,5])

    await db.query('DELETE FROM assignment WHERE staff=$1', [staff.id])
    assert.equal((await aggregateReport(staff, params, db)).total, 0)
    assert.equal((await aggregateReport(manager, params, db)).total, 6)
    const empty = await aggregateReport(manager, { ...params, year: '2550' }, db)

    assert.equal(empty.total, 0)
    assert.equal(empty.response, null)
    assert.equal(empty.eligible, 0)
  } finally {
    await db.query('ROLLBACK')
    db.release()
    await pool().end()
  }
})
