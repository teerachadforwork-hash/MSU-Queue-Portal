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

const managedIcons: Partial<Record<keyof typeof managed, string>> = {
  staff: 'team'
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

  const admin = [
    ['/admin', 'ภาพรวม', 'dashboard'],
    ['/admin/requests', 'จัดการคำร้อง', 'file-list-3'],
    ['/admin/queue', 'จัดการคิว', 'order-play'],
    ['/admin/work', 'ติดตามการดำเนินงาน', 'time'],
    ['/admin/history', 'ประวัติคำร้อง', 'history'],
    ['/admin/returned', 'คำร้องที่แจ้งกลับ', 'corner-up-left'],
    ['/admin/reports', 'สถิติและรายงาน', 'bar-chart-2']
  ]

  const groups: { name: string; items: string[][] }[] = []

  if (p.role === 'ADMIN') {
    groups.push({ name: 'งานเจ้าหน้าที่', items: admin })

    const items = Object.entries(managed)
      .filter(([, v]) => allowed(p, v[1]))
      .map(([key, v]) => ['/admin/manage/' + key, v[0], managedIcons[key as keyof typeof managed] ?? 'settings-3'])

    if (items.length) groups.push({ name: 'บริหารจัดการ', items })
  }

  groups.push({ name: 'พื้นที่ส่วนบุคคล', items: personal })

  return groups
}
