export const statuses = {
  PENDING: 'รอดำเนินการ',
  ACCEPTED: 'รับเรื่องแล้ว',
  IN_PROGRESS: 'กำลังดำเนินการ',
  COMPLETED: 'ดำเนินการเสร็จสิ้น',
  CANCELLED: 'ยกเลิกคำร้อง',
  OUT_OF_SCOPE: 'นอกเหนือขอบเขตความรับผิดชอบ'
} as const
export const priorities = { HIGH: 'สูง', MEDIUM: 'ปานกลาง', LOW: 'ต่ำ' } as const
export const tracking = {
  ON_TRACK: 'ตามกำหนด',
  DUE_SOON: 'ใกล้ครบกำหนด',
  OVERDUE: 'เกินกำหนด',
  PAUSED: 'หยุดนับเวลา',
  FINISHED: 'สิ้นสุดการติดตาม'
} as const
export type Status = keyof typeof statuses
export type Priority = keyof typeof priorities
export type Tracking = keyof typeof tracking
export const transitions: Record<Status, Status[]> = {
  PENDING: ['ACCEPTED', 'OUT_OF_SCOPE', 'CANCELLED'],
  ACCEPTED: ['IN_PROGRESS'],
  IN_PROGRESS: ['COMPLETED'],
  COMPLETED: ['IN_PROGRESS'],
  CANCELLED: [],
  OUT_OF_SCOPE: []
}
export const permissions = {
  overview: 'ดูภาพรวมทุกระบบ',
  staff: 'บริหารเจ้าหน้าที่',
  services: 'บริหารระบบสารสนเทศ',
  masters: 'บริหารข้อมูลพื้นฐาน',
  permissions: 'บริหารสิทธิ์',
  settings: 'ตั้งค่าระบบ',
  audit: 'อ่านประวัติกิจกรรม',
  extensions: 'อนุมัติขยายเวลา'
} as const
export type Permission = keyof typeof permissions
export interface Person {
  id: string
  name: string
  department: string
  faculty: string
  department_name: string
  faculty_name: string
  email: string
  phone: string
  role: 'ADMIN' | 'USER'
  permissions: Permission[]
  active: boolean
  available: boolean
}
export interface Entry {
  id: string
  name: string
  kind: string
  parent: string | null
  active: boolean
}
export interface Service {
  id: string
  name: string
  group_id: string
  scope: string
  description: string
  url: string
  categories: string[]
  active: boolean
  sla_hours: Partial<Record<Priority, number>>
}
export interface Policy {
  retention_days: number | null
  backup_hours: number | null
  last_backup: Date | null
  worker_seen: Date | null
  aging_hours: number
  soon_hours: number
  opening: number
  closing: number
  weekdays: number[]
  sla_hours: Record<Priority, number>
  file_mb: number
  file_types: string[]
  prefer_primary: boolean
}
export interface Ticket {
  id: string
  subject: string
  description: string
  priority: Priority
  status: Status
  fiscal: number
  quarter: number
  entered: Date
  accepted: Date | null
  finished: Date | null
  finish_fiscal: number | null
  deadline: Date
  position: number | null
  category: string
  category_id: string
  service: string
  service_id: string
  faculty_name: string
  department_name: string
  requester: string
  owner_id: string
  staff_id: string
  staff: string
  version: number
  reason: string | null
  resolution: string | null
  original: string | null
  acknowledged: Date | null
  wait_hours: number
  work_hours: number | null
  sla: Tracking
  follow: Tracking
  follow_date: string | null
  follow_result: string | null
  paused: Date | null
  extension_hours: number | null
  extension_reason: string | null
}
export interface Activity {
  seq: string
  at: Date
  actor: string
  action: string
  detail: string
  public_status: Status | null
}
export class InputError extends Error {}

export function check(test: unknown, message: string): asserts test {
  if (!test) throw new InputError(message)
}

export function allowed(user: Person, p: Permission) {
  return user.role === 'ADMIN' && user.permissions.includes(p)
}

export function businessDay(date: Date) {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Bangkok',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit'
  }).format(date)
}

export function fiscalPeriod(date: Date) {
  const [year, month] = businessDay(date).split('-').map(Number)

  
return { year: year + 543 + (month >= 10 ? 1 : 0), quarter: Math.floor(((month + 2) % 12) / 3) + 1, month }
}

export function thaiDate(date: Date | string | null, withTime = false) {
  return date
    ? new Intl.DateTimeFormat('th-TH', {
        timeZone: 'Asia/Bangkok',
        dateStyle: 'medium',
        ...(withTime ? { timeStyle: 'short' } : {})
      }).format(new Date(date))
    : '—'
}

export interface PriorityClassifier {
  classify(subject: string, description: string): Promise<Priority>
}
export const fallback: PriorityClassifier = {
  async classify(subject, description) {
    const text = (subject + ' ' + description).normalize('NFC').replace(/\s+/g, ' ')

    if (/ทุกคน|ทั้งระบบ|ระบบล่ม|หยุดชะงัก|ใช้งานไม่ได้ทั้งหมด/.test(text)) return 'HIGH'
    if (/ผิดพลาด|บันทึกไม่ได้|ไม่สามารถ|เปิดไม่ได้|เข้าไม่ได้/.test(text)) return 'MEDIUM'
    
return 'LOW'
  }
}

export async function classify(subject: string, description: string, model: PriorityClassifier = fallback) {
  try {
    const priority = await model.classify(subject, description)

    if (Object.hasOwn(priorities, priority)) return priority
  } catch {
    /* Apply the development fallback when inference is unavailable. */
  }

  
return fallback.classify(subject, description)
}
