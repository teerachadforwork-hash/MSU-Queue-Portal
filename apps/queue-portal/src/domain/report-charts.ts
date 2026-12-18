import { priorities, statuses, tracking } from './model'
import { monthAxis, monthText, numberText, percent, statusColors, weekdayNames } from './report'
import type { Breakdown, Dimension, Filters, ReportData, Split } from './report'

export type ChartKind =
  | 'area'
  | 'column'
  | 'rank'
  | 'donut'
  | 'stack'
  | 'group'
  | 'radialBar'
  | 'heatmap'
  | 'boxPlot'
  | 'line'
export interface SeriesKey {
  name: string
  color?: string
  filter?: Filters
}
export interface ChartRow {
  label: string
  values: (number | null)[]
  filter?: Filters
  points?: Filters[]
  color?: string
  total?: number
}
export interface ChartSpec {
  title: string
  kind: ChartKind
  series: SeriesKey[]
  rows: ChartRow[]
  note?: string
  empty?: string
  denominator?: number
  unit?: string
  width?: number
}
export interface ChartSection {
  title: string
  charts: ChartSpec[]
}
const labels: Record<string, string> = { ...statuses, ...priorities, ...tracking }

const colors: Record<string, string> = {
  ...statusColors,
  HIGH: 'error',
  MEDIUM: 'warning',
  LOW: 'success',
  FINISHED: 'default',
  PAUSED: 'secondary',
  OVERDUE: 'error',
  DUE_SOON: 'warning',
  ON_TRACK: 'success'
}

const counts = [{ name: 'คำร้อง' }]
const countMap = (rows: Breakdown[]) => new Map(rows.map(r => [r.id, r.n]))

function splitChart(
  title: string,
  data: Split[],
  group: string,
  segment: string,
  keys: SeriesKey[],
  ids: string[]
): ChartSpec {
  const byGroup = new Map<string, ChartRow>()
  const indices = new Map(ids.map((id, i) => [id, i]))

  for (const entry of data) {
    const row = byGroup.get(entry.id) ?? {
      label: entry.label,
      values: keys.map(() => 0),
      filter: { [group]: entry.id },
      total: 0
    }

    row.values[indices.get(entry.segment)!] = entry.n
    row.total = (row.total ?? 0) + entry.n
    byGroup.set(entry.id, row)
  }

  return {
    title,
    kind: 'stack',
    series: keys.map((s, i) => ({ ...s, filter: { [segment]: ids[i] } })),
    rows: [...byGroup.values()].sort((a, b) => b.total! - a.total! || a.label.localeCompare(b.label, 'th'))
  }
}

export function buildReportCharts(data: ReportData, filters: Filters): ChartSection[] {
  const dimension = (key: Dimension, title: string, kind: ChartKind = 'rank'): ChartSpec => ({
    title,
    kind,
    series: counts,
    denominator: data.total,
    rows: data.groups[key].map(({ id, label, n }) => ({
      label: labels[id] && ['status', 'priority', 'sla'].includes(key) ? labels[id] : label,
      values: [n],
      filter: { [key]: id },
      color: colors[id]
    }))
  })

  const axis = monthAxis(data, filters)

  const incoming = countMap(data.months),
    closed = countMap(data.closedMonths)

  const monthLabel = (month: string) =>
    monthText(month) + (month === data.today.slice(0, 7) ? ' (ยังไม่สิ้นเดือน)' : '')

  const monthly = axis.map(id => ({ label: monthLabel(id), values: [incoming.get(id) ?? 0], filter: { period: id } }))

  const periods = (entries: Breakdown[], quarter: boolean) =>
    [...entries]
      .sort((a, b) => a.id.localeCompare(b.id))
      .map(r => {
        const [year, q] = r.id.split('-Q')
        const filter: Filters = { year }

        if (quarter) filter.quarter = q

        return { label: quarter ? 'Q' + q + ' / ' + year : year, values: [r.n], filter }
      })

  const staffIds = Object.keys(statuses)
  const priorityIds = Object.keys(priorities)
  const keys = (ids: string[]) => ids.map(id => ({ name: labels[id], color: colors[id] }))
  const categories = data.groups.category
  const sla = data.groups.sla
  const ratio = percent(data.ontime, data.eligible)
  let cumulative = 0
  const heat = new Map(data.heat.map(r => [r.day + '-' + r.hour, r.n]))

  return [
    {
      title: 'แนวโน้มคำร้อง',
      charts: [
        {
          title: 'จำนวนคำร้องรายเดือน',
          kind: 'area',
          series: counts,
          rows: monthly,
          note: '* เดือนล่าสุดยังไม่สิ้นเดือน',
          width: 12
        },
        {
          title: 'จำนวนคำร้องรายไตรมาส',
          kind: 'column',
          series: counts,
          rows: periods(data.quarters, true),
          note: 'Q1 ต.ค.–ธ.ค. · Q2 ม.ค.–มี.ค. · Q3 เม.ย.–มิ.ย. · Q4 ก.ค.–ก.ย.'
        },
        {
          title: 'จำนวนคำร้องตามปีงบประมาณ',
          kind: 'column',
          series: counts,
          rows: periods(data.years, false),
          note: 'ปีงบประมาณเริ่ม 1 ตุลาคม และสิ้นสุด 30 กันยายน'
        }
      ]
    },
    {
      title: 'การกระจายของคำร้อง',
      charts: [
        dimension('status', 'คำร้องตามสถานะ', 'donut'),
        dimension('priority', 'คำร้องตามความสำคัญ', 'donut'),
        dimension('category_group', 'คำร้องตามกลุ่มประเภทคำร้อง'),
        { ...dimension('category', 'คำร้องตามประเภท'), width: 12 }
      ]
    },
    {
      title: 'การวิเคราะห์ตามองค์กรและระบบ',
      charts: [
        dimension('faculty', 'คำร้องตามคณะ'),
        dimension('department', 'คำร้องตามหน่วยงาน'),
        { ...dimension('service', 'คำร้องตามระบบสารสนเทศ'), width: 12 }
      ]
    },
    {
      title: 'ภาระงานเจ้าหน้าที่และ SLA',
      charts: [
        {
          ...splitChart('ภาระงานตามเจ้าหน้าที่', data.workload, 'staff', 'status', keys(staffIds), staffIds),
          width: 12
        },
        {
          title: 'คำร้องตาม SLA',
          kind: 'stack',
          series: sla.map(s => ({ name: labels[s.id], color: colors[s.id], filter: { sla: s.id } })),
          rows: sla.length ? [{ label: 'คำร้องทั้งหมด', values: sla.map(r => r.n), total: data.total }] : [],
          note: 'สิ้นสุดการติดตามรวมงานเสร็จสิ้น ยกเลิก และนอกขอบเขต'
        },
        {
          title: 'อัตราการดำเนินการทัน SLA',
          kind: 'radialBar',
          series: [{ name: 'เสร็จทัน SLA' }],
          unit: '%',
          rows: ratio === null ? [] : [{ label: 'เสร็จทัน SLA', values: [ratio], filter: { metric: 'ontime' } }],
          note:
            'เสร็จภายในกำหนด ' +
            numberText(data.ontime) +
            ' จาก ' +
            numberText(data.eligible) +
            ' คำร้องที่เสร็จสิ้นและมีเวลาปิดงานกับกำหนด SLA'
        }
      ]
    },
    {
      title: 'การวิเคราะห์ประสิทธิภาพ',
      charts: [
        {
          title: 'คำร้องเข้าและคำร้องที่เสร็จสิ้น',
          kind: 'area',
          width: 12,
          series: [{ name: 'รับคำร้อง' }, { name: 'เสร็จสิ้น', color: 'success' }],
          rows: monthAxis(data, filters, true).map(
            (id): ChartRow => ({
              label: monthLabel(id),
              values: [incoming.get(id) ?? 0, closed.get(id) ?? 0],
              points: [{ period: id }, { closedMonth: id }]
            })
          ),
          note: 'เปรียบเทียบตามเดือนที่รับและเดือนที่เสร็จสิ้นของคำร้องชุดที่เลือก'
        },
        {
          title: 'ความถี่ของคำร้องตามวันและเวลา',
          kind: 'heatmap',
          width: 12,
          series: weekdayNames.map((name, i) => ({ name, filter: { weekday: String(i + 1) } })),
          rows: data.total
            ? Array.from({ length: 24 }, (_, h) => ({
                label: String(h).padStart(2, '0') + ':00',
                filter: { hour: String(h) },
                values: weekdayNames.map((_, d) => heat.get(d + 1 + '-' + h) ?? 0)
              }))
            : [],
          note: 'เวลาประเทศไทย · จำนวนคำร้องตามวันในสัปดาห์และชั่วโมงที่รับเรื่อง'
        },
        {
          ...splitChart(
            'ระบบสารสนเทศจำแนกตามประเภทปัญหา',
            data.problems,
            'service',
            'category',
            categories.map(c => ({ name: c.label })),
            categories.map(c => c.id)
          ),
          width: 12
        },
        {
          ...splitChart(
            'คณะจำแนกตามระดับความสำคัญ',
            data.urgency,
            'faculty',
            'priority',
            keys(priorityIds),
            priorityIds
          ),
          width: 12
        },
        {
          title: 'ประสิทธิภาพการดำเนินงานของเจ้าหน้าที่',
          kind: 'group',
          width: 12,
          unit: 'ชม.',
          series: [
            { name: 'เวลาตอบรับเฉลี่ย', filter: { metric: 'responded' } },
            { name: 'เวลาดำเนินงานเฉลี่ย', color: 'info', filter: { metric: 'resolved' } }
          ],
          rows: data.staffTimes.map(r => ({
            label: r.label,
            values: [r.response, r.resolution],
            filter: { staff: r.id }
          }))
        },
        {
          title: 'ระยะเวลาดำเนินการจำแนกตามระบบ',
          kind: 'boxPlot',
          width: 12,
          unit: 'ชม.',
          series: ['ต่ำสุด', 'ควอไทล์ 1', 'มัธยฐาน', 'ควอไทล์ 3', 'สูงสุด'].map(name => ({ name })),
          rows: data.boxes.map(r => ({
            label: r.label,
            values: r.values,
            filter: { service: r.id, metric: 'resolved' },
            total: r.n
          })),
          note: 'แสดงระบบที่มีคำร้องเสร็จสิ้นพร้อมเวลารับเรื่องและปิดงานอย่างน้อย 5 รายการ'
        },
        {
          title: 'แนวโน้มจำนวนคำร้องสะสม',
          kind: 'line',
          width: 12,
          series: [{ name: 'คำร้องสะสม' }],
          rows: axis.map(id => ({
            label: monthLabel(id),
            values: [(cumulative += incoming.get(id) ?? 0)],
            filter: { through: id }
          }))
        }
      ]
    }
  ]
}
