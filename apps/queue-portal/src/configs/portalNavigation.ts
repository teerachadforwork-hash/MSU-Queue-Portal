import { allowed } from '../domain/model'
import type { Permission, Person } from '../domain/model'

export const managed = {
  staff: ['เจ้าหน้าที่', 'staff'],
  services: ['ระบบสารสนเทศ', 'services'],
  categories: ['ประเภทคำร้อง', 'masters'],
  units: ['คณะและหน่วยงาน', 'masters'],
  fiscal: ['ปีงบประมาณ', 'masters'],
  permissions: ['สิทธิ์การใช้งาน', 'permissions'],
  settings: ['ตั้งค่าระบบ', 'settings'],
  audit: ['ประวัติการใช้งาน', 'audit']
} as const satisfies Record<string, readonly [string, Permission]>

export type NavigationGroup = { name: string; items: string[][] }

const managedIcons: Record<keyof typeof managed, string> = {
  staff: 'team',
  services: 'computer',
  categories: 'price-tag-3',
  units: 'building-4',
  fiscal: 'calendar-2',
  permissions: 'shield-user',
  settings: 'settings-3',
  audit: 'file-history'
}

export function visibleNavigation(groups: NavigationGroup[], role: string, pathname: string) {
  if (role !== 'ADMIN') return groups.filter(group => group.items.every(([href]) => !href.startsWith('/admin')))

  const staffMode = pathname.startsWith('/admin')

  return groups.filter(group => group.items.every(([href]) => href.startsWith('/admin') === staffMode))
}

export function navigation(p: Person) {
  const personal = [
    ['/home', 'หน้าหลัก', 'home-4'],
    ['/requests/new', 'ส่งคำร้องใหม่', 'add-box'],
    ['/requests', 'ติดตามคำร้อง', 'route'],
    ['/history', 'ประวัติคำร้อง', 'history'],
    ['/profile', 'ข้อมูลส่วนตัว', 'user-3']
  ]

  const groups: NavigationGroup[] = []

  if (p.role === 'ADMIN') {
    groups.push(
      {
        name: 'งานคำร้อง',
        items: [
          ['/admin', 'ภาพรวมงานเจ้าหน้าที่', 'dashboard'],
          ['/admin/queue', 'คิวรอรับเรื่อง', 'order-play'],
          ['/admin/work', 'ติดตามงานค้าง', 'time'],
          ['/admin/requests', 'คำร้องทั้งหมด', 'file-list-3'],
          ['/admin/returned', 'คำร้องนอกขอบเขต', 'corner-up-left']
        ]
      },
      {
        name: 'รายงานและประวัติ',
        items: [
          ['/admin/reports', 'สถิติและรายงาน', 'bar-chart-2'],
          ['/admin/history', 'ประวัติคำร้อง', 'history']
        ]
      },
      {
        name: 'คลังข้อมูลมหาวิทยาลัย',
        items: [
          ['/admin/proposals', 'คลังข้อเสนอโครงการ', 'file-search'],
          ['/admin/departments', 'ค้นหาหน่วยงาน', 'building-4'],
          ['/admin/warehouse', 'ตรวจสอบการเชื่อมต่อ', 'database-2']
        ]
      }
    )

    const items = Object.entries(managed)
      .filter(([, v]) => allowed(p, v[1]))
      .map(([key, v]) => ['/admin/manage/' + key, v[0], managedIcons[key as keyof typeof managed]])

    if (items.length) groups.push({ name: 'จัดการระบบ', items })
  }

  groups.push({ name: 'พื้นที่ส่วนบุคคล', items: personal })

  return groups
}
