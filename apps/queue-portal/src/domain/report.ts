import type { Status } from './model'

export type Filters = Record<string, string>
export type Breakdown = { id: string; label: string; n: number }
export type Split = Breakdown & { segment: string }
export type StaffTimes = { id: string; label: string; response: number | null; resolution: number | null }
export type DurationBox = { id: string; label: string; n: number; values: number[] }
export type Frequency = { day: number; hour: number; n: number }
export type Dimension = 'status' | 'priority' | 'category' | 'category_group' | 'faculty' | 'department' | 'service' | 'sla'
export interface ReportData {
  total: number
  response: number | null
  resolution: number | null
  median: number | null
  eligible: number
  ontime: number
  today: string
  groups: Record<Dimension, Breakdown[]>
  months: Breakdown[]
  closedMonths: Breakdown[]
  quarters: Breakdown[]
  years: Breakdown[]
  workload: Split[]
  problems: Split[]
  urgency: Split[]
  staffTimes: StaffTimes[]
  boxes: DurationBox[]
  heat: Frequency[]
}

export const statusColors = {
  PENDING: 'warning',
  ACCEPTED: 'info',
  IN_PROGRESS: 'primary',
  COMPLETED: 'success',
  CANCELLED: 'default',
  OUT_OF_SCOPE: 'error'
} as const satisfies Record<Status, string>

export const reportFields = {
  period: 'เดือนที่รับคำร้อง',
  closedMonth: 'เดือนที่เสร็จสิ้น',
  weekday: 'วันในสัปดาห์',
  hour: 'ชั่วโมงที่รับคำร้อง',
  metric: 'กลุ่มคำร้อง',
  through: 'รับคำร้องสะสมถึงเดือน'
}
export const metricLabels: Record<string, string> = {
  backlog: 'คำร้องคงค้าง',
  responded: 'มีเวลาตอบรับ',
  resolved: 'มีเวลาดำเนินการ',
  ontime: 'เสร็จทัน SLA'
}
export const weekdayNames = ['จันทร์', 'อังคาร', 'พุธ', 'พฤหัสบดี', 'ศุกร์', 'เสาร์', 'อาทิตย์']
export const percent = (n: number, total: number) => (total ? (100 * n) / total : null)
export const numberText = (value: number) => value.toLocaleString('th-TH', { maximumFractionDigits: 1 })
const thaiMonth = new Intl.DateTimeFormat('th-TH', { timeZone: 'UTC', month: 'short', year: 'numeric' })

export const monthText = (key: string) => thaiMonth.format(new Date(key + '-01T00:00:00Z'))

export function reportLink(filters: Filters, changes: Filters = {}, anchor = '') {
  const params = new URLSearchParams(filters)

  for (const key of ['page', 'saved', 'error']) params.delete(key)

  for (const [key, value] of Object.entries(changes)) {
    if (value) params.set(key, value)
    else params.delete(key)
  }

  
return '/admin/reports' + (params.size ? '?' + params : '') + anchor
}

// Month indices keep calendar arithmetic independent of the browser's timezone.
const indexOf = (key: string) => Number(key.slice(0, 4)) * 12 + Number(key.slice(5, 7)) - 1

export function monthAxis(data: ReportData, filters: Filters, includeClosed = false) {
  const keys = data.months.map(row => row.id)

  if (includeClosed) keys.push(...data.closedMonths.map(row => row.id))
  keys.sort()

  const start: string[] = [],
    end: string[] = []

  if (filters.year) {
    const ce = Number(filters.year) - 543

    if (!Number.isInteger(ce) || ce < 2 || ce > 9999) return []
    start.push(String(ce - 1).padStart(4, '0') + '-10')
    end.push(String(ce).padStart(4, '0') + '-09')
  }

  if (filters.period) {
    start.push(filters.period)
    end.push(filters.period)
  }

  if (filters.start) start.push(filters.start.slice(0, 7))
  if (filters.end) end.push(filters.end.slice(0, 7))
  if (filters.through) end.push(filters.through)
  if ([...start, ...end].some(k => !/^\d{4}-(0[1-9]|1[0-2])$/.test(k))) return []

  const lower = start.sort().at(-1),
    upper = end.sort()[0]

  const first = lower ?? keys[0] ?? upper
  const last = upper ?? (lower ? [data.today.slice(0, 7), keys.at(-1) ?? ''].sort().at(-1) : keys.at(-1))

  if (!first || !last) return []
  let from = indexOf(first),
    to = indexOf(last)


  // Completion events may occur later than the selected submission window.
  if (includeClosed && keys.length) {
    from = Math.min(from, indexOf(keys[0]))
    to = Math.max(to, indexOf(keys.at(-1)!))
  }

  const result: string[] = []

  for (let index = from; index <= to; index++) {
    const month = (index % 12) + 1
    const key = String(Math.floor(index / 12)).padStart(4, '0') + '-' + String(month).padStart(2, '0')
    const quarter = Math.floor(((month + 2) % 12) / 3) + 1

    if (
      includeClosed ||
      ((!filters.quarter || quarter === Number(filters.quarter)) && (!filters.month || month === Number(filters.month)))
    )
      result.push(key)
  }

  
return result
}
