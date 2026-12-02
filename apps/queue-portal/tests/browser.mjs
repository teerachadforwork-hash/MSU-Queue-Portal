import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'

import { chromium } from 'playwright-core'
import ExcelJS from 'exceljs'

const origin = process.env.PORTAL_TEST_ORIGIN || 'http://127.0.0.1:3100'

if (new URL(origin).hostname !== '127.0.0.1') throw new Error('Local development instance required')

const browser = await chromium.launch({
  executablePath: process.env.EDGE_BIN || 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  headless: true
})

const errors = []

await mkdir('.portal-dev/qa', { recursive: true })

async function openSession(employee, width, height) {
  const context = await browser.newContext({ viewport: { width, height } })
  const page = await context.newPage()

  page.setDefaultTimeout(35000)
  page.on('pageerror', e => errors.push(e.message))
  await page.goto(origin + '/login')
  await page.getByRole('textbox', { name: 'รหัสพนักงาน' }).fill(employee)
  await page.locator('input[name=password]').fill('Queue-Demo-70')
  await Promise.all([
    page.waitForURL(url => url.pathname === (employee.startsWith('TEST-U') ? '/home' : '/admin')),
    page.getByRole('button', { name: 'เข้าสู่ระบบ', exact: true }).click()
  ])
  
return { context, page }
}

async function screen(page, path, title) {
  const response = await page.goto(origin + path)

  assert.ok(response.status() < 400, path + ' status ' + response.status())
  await page.getByRole('heading', { name: title, exact: true }).first().waitFor()
  assert.equal(await page.getByText('โหลดข้อมูลไม่สำเร็จ', { exact: false }).count(), 0, path)
}

async function layout(page) {
  const [width, scroll] = await page.evaluate(() => [
    document.documentElement.clientWidth,
    document.documentElement.scrollWidth
  ])

  assert.ok(scroll <= width + 2, 'horizontal overflow ' + scroll + ' / ' + width)
}

try {
  const { page: user, context: u } = await openSession('TEST-U01', 390, 844)

  await layout(user)
  await user.screenshot({ path: '.portal-dev/qa/user-mobile.png' })
  await screen(user, '/requests/new', 'ส่งคำร้องใหม่')
  await user.locator('select[name=service]').selectOption('SVC-1')
  await user.locator('select[name=category]').selectOption('C02')
  await user.getByLabel('หัวข้อคำร้อง').fill('ตรวจรับระบบทดสอบผ่านหน้าจอ')
  await user.getByLabel('รายละเอียดคำร้อง').fill('ทดสอบส่งคำร้องจากอุปกรณ์เคลื่อนที่')
  await user.getByRole('button', { name: 'ส่งคำร้อง', exact: true }).click()
  await user.getByRole('dialog').getByRole('button', { name: 'ยืนยัน', exact: true }).click()
  await user.waitForURL(/\/requests\/REQ-[^/]+\/result/)
  const id = new URL(user.url()).pathname.split('/')[2]

  await screen(user, '/requests/' + id, id)
  assert.equal(await user.getByText('เจ้าหน้าที่ผู้รับผิดชอบ', { exact: true }).count(), 0)
  await user.getByRole('button', { name: 'ยกเลิกคำร้อง', exact: true }).click()
  await user.getByRole('dialog').getByRole('button', { name: 'ยืนยัน', exact: true }).click()
  await user.waitForURL(/saved=1/)
  await screen(user, '/history?q=' + id, 'ประวัติคำร้อง')
  await screen(user, '/requests?q=absent-scoped-query', 'ติดตามคำร้อง')
  await user.getByText('ไม่พบคำร้องที่ตรงกับเงื่อนไข').waitFor()
  assert.equal((await u.request.get(origin + '/api/export/csv')).status(), 403)
  await user.goto(origin + '/admin')
  await user.getByText('บัญชีนี้ไม่มีสิทธิ์', { exact: false }).waitFor()
  await user.getByRole('button', { name: 'ออกจากระบบ' }).click()
  await user.waitForURL(/\/login$/)
  assert.ok((await u.request.get(origin + '/home')).url().includes('/login'))
  const { page: admin, context: a } = await openSession('TEST-A01', 1440, 960)

  await layout(admin)
  await admin.screenshot({ path: '.portal-dev/qa/admin-desktop.png' })
  await screen(admin, '/admin/queue?priority=LOW&minQueue=1', 'คิวรอรับเรื่อง')
  await admin.goto(origin + '/admin/manage/staff')
  await admin.getByText('บัญชีนี้ไม่มีสิทธิ์', { exact: false }).waitFor()
  await screen(admin, '/admin/reports', 'สถิติและรายงาน')
  const csv = await a.request.get(origin + '/api/export/csv?area=queue&priority=HIGH')

  assert.equal(csv.status(), 200)
  assert.ok((await csv.text()).includes('รายงานคำร้อง'))
  const xlsx = await a.request.get(origin + '/api/export/xlsx?area=queue&priority=HIGH')

  assert.equal(xlsx.status(), 200)
  const book = new ExcelJS.Workbook()

  await book.xlsx.load(await xlsx.body())
  assert.ok(book.worksheets[0].rowCount >= 6)
  const pdf = await a.request.get(origin + '/api/export/pdf?area=queue&priority=HIGH')

  assert.equal(pdf.status(), 200)
  assert.equal((await pdf.body()).subarray(0, 5).toString(), '%PDF-')
  const print = await a.request.get(origin + '/api/export/print?area=queue&priority=HIGH')

  assert.equal(print.status(), 200)
  assert.ok((await print.text()).includes('<table>'))
  const { page: manager, context: m } = await openSession('TEST-M01', 768, 1024)

  for (const [area, title] of Object.entries({
    staff: 'เจ้าหน้าที่',
    services: 'ระบบสารสนเทศ',
    categories: 'ประเภทคำร้อง',
    units: 'คณะและหน่วยงาน',
    fiscal: 'ปีงบประมาณ',
    permissions: 'สิทธิ์การใช้งาน',
    settings: 'ตั้งค่าระบบ',
    audit: 'ประวัติการใช้งาน'
  })) {
    await screen(manager, '/admin/manage/' + area, title)
    await layout(manager)
  }

  assert.equal((await m.request.get(origin + '/api/technical/models')).status(), 200)
  assert.equal((await a.request.get(origin + '/api/technical/models')).status(), 403)
  assert.deepEqual(errors, [])
  console.log(
    'PASS browser · login/logout, submit/cancel, role boundaries, empty state, 3 viewports, management, scoped XLSX/CSV/PDF/print; fixture ' +
      id
  )
} finally {
  await browser.close()
}
