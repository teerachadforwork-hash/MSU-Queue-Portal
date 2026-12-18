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
  await page.getByRole('button', { name: 'เลือกบัญชีสำหรับทดลองใช้งาน' }).click()
  await page.getByRole('button', { name: new RegExp(employee) }).click()
  assert.equal(await page.getByRole('textbox', { name: 'รหัสพนักงาน' }).inputValue(), employee)
  assert.equal(await page.evaluate(() => document.activeElement.id), 'login-submit')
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
  await layout(user)
  assert.ok(await user.getByLabel('ประเภทคำร้อง').isDisabled())
  await user.locator('select[name=service]').selectOption('SVC-1')
  await user.getByText('ขอบเขตบริการ', { exact: true }).waitFor()
  await user.locator('select[name=category]').selectOption('C02')
  await user.getByLabel('หัวข้อคำร้อง').fill('ตรวจรับระบบทดสอบผ่านหน้าจอ')
  await user.getByLabel('รายละเอียดคำร้อง').fill('ทดสอบส่งคำร้องจากอุปกรณ์เคลื่อนที่')
  const fileInput = user.getByLabel('เลือกไฟล์แนบ')

  await fileInput.setInputFiles({ name: 'sample.txt', mimeType: 'text/plain', buffer: Buffer.from('example') })
  assert.equal(await fileInput.evaluate(input => input.validity.customError), true)
  await fileInput.setInputFiles([])
  assert.equal(await fileInput.evaluate(input => input.validity.valid), true)
  await user.getByRole('button', { name: 'ส่งคำร้อง', exact: true }).click()
  await user.getByRole('dialog').getByRole('button', { name: 'ยืนยัน', exact: true }).click()
  await user.waitForURL(/\/requests\/REQ-[^/]+\/result/)
  const id = new URL(user.url()).pathname.split('/')[2]

  await screen(user, '/home?year=2500', 'ภาพรวมคำร้องของฉัน')
  const recent = user.getByRole('list', { name: 'รายการคำร้องของฉัน' }).getByRole('link').filter({ hasText: id })

  await recent.getByText(/ลำดับคิว/).waitFor()
  await recent.click()
  await user.getByRole('heading', { name: 'ตรวจรับระบบทดสอบผ่านหน้าจอ', exact: true }).waitFor()
  await user.locator('.eyebrow').filter({ hasText: id }).waitFor()
  await user.locator('#portal-nav a[href="/requests"][aria-current="page"]').waitFor({ state: 'attached' })
  await user.getByRole('link', { name: 'แก้ไขคำร้อง', exact: true }).click()
  await user.getByRole('button', { name: 'เปิดเมนูหลัก' }).waitFor()
  await user.getByLabel('หัวข้อคำร้อง').fill('แก้ไขข้อมูลคำร้องทดสอบ')
  await user.getByRole('button', { name: 'บันทึกการแก้ไข', exact: true }).click()
  await Promise.all([
    user.waitForURL(/\/requests\/REQ-[^/]+\?saved=1/),
    user.getByRole('dialog').getByRole('button', { name: 'ยืนยัน', exact: true }).click()
  ])
  await user.waitForLoadState('networkidle')
  await user.getByRole('heading', { name: 'แก้ไขข้อมูลคำร้องทดสอบ' }).waitFor()
  assert.equal(await user.getByText('เจ้าหน้าที่ผู้รับผิดชอบ', { exact: true }).count(), 0)
  await user.getByRole('button', { name: 'ยกเลิกคำร้อง', exact: true }).click()
  await Promise.all([
    user.waitForURL(/\/requests\/REQ-[^/]+\?saved=1/),
    user.getByRole('dialog').getByRole('button', { name: 'ยืนยัน', exact: true }).click()
  ])
  await user.locator('.personal-status-line').getByText('ยกเลิกคำร้อง', { exact: true }).waitFor()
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
  const row = admin.locator('.request-table tbody tr').first()

  await row.waitFor()
  await admin.evaluate(() => document.fonts.ready)
  assert.ok(await row.evaluate(el => getComputedStyle(el).fontFamily.startsWith('Mornamchi')))
  assert.ok(await admin.evaluate(() => Array.from(document.fonts).some(f => f.family === 'Mornamchi' && f.status === 'loaded')))
  await row.hover()
  await admin.waitForFunction(() => {
    const table = document.querySelector('.request-table')
    const hovered = table.querySelector('tbody tr:hover')

    return hovered && getComputedStyle(hovered).boxShadow !== 'none' && getComputedStyle(table).boxShadow !== 'none'
  })
  await admin.mouse.move(1, 1)
  await admin.waitForFunction(() => getComputedStyle(document.querySelector('.request-table tbody tr')).boxShadow === 'none')
  await admin.screenshot({ path: '.portal-dev/qa/admin-desktop.png' })
  await screen(admin, '/admin/queue?priority=LOW&minQueue=1', 'คิวรอรับเรื่อง')
  assert.equal(await admin.locator('[name=facultyGroup]').count(), 0)
  await admin.goto(origin + '/admin/manage/staff')
  await admin.getByText('บัญชีนี้ไม่มีสิทธิ์', { exact: false }).waitFor()
  await screen(admin, '/admin/reports', 'สถิติและรายงาน')
  assert.equal(await admin.locator('[name=facultyGroup]').count(), 0)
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

  for (const path of ['/admin/proposals', '/admin/warehouse']) {
    const response = await manager.goto(origin + path)

    assert.equal(response.status(), 404, path)
  }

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

  await manager.goto(origin + '/admin/manage/staff')
  await manager.locator('.staff-table').waitFor()
  await manager.setViewportSize({ width: 390, height: 844 })
  await layout(manager)
  assert.equal(await manager.locator('.staff-table tbody td[data-label]').count(), 6 * await manager.locator('.staff-table tbody tr').count())
  const removedDepartmentsPage = await manager.goto(origin + '/admin/departments')

  assert.equal(removedDepartmentsPage.status(), 404)

  await screen(manager, '/admin/manage/units', 'คณะและหน่วยงาน')
  await manager.getByRole('link', { name: 'เพิ่มคณะ / วิทยาลัย' }).click()
  await manager.getByRole('heading', { name: 'เพิ่มคณะ / วิทยาลัย' }).waitFor()
  assert.equal(await manager.locator('[name=parent], [value=facultyGroup]').count(), 0)
  await manager.getByRole('link', { name: 'ยกเลิก', exact: true }).click()
  await manager.getByRole('navigation', { name: 'เลือกประเภทข้อมูล' }).getByRole('link', { name: 'หน่วยงาน' }).click()
  await manager.getByRole('heading', { name: 'รายการหน่วยงาน' }).waitFor()
  await manager.getByLabel('ค้นหาชื่อหรือรหัส').fill('D2')
  await manager.getByRole('button', { name: 'ค้นหา', exact: true }).click()
  await manager.getByRole('link', { name: 'แก้ไข กองแผนงาน' }).click()
  assert.equal(await manager.getByLabel('รหัสหน่วยงาน').inputValue(), 'D2')
  await manager.setViewportSize({ width: 390, height: 844 })
  await layout(manager)

  assert.equal((await m.request.get(origin + '/api/technical/models')).status(), 404)
  assert.equal((await a.request.get(origin + '/api/technical/models')).status(), 404)
  assert.deepEqual(errors, [])
  console.log(
    'PASS browser · login/logout, submit/cancel, role boundaries, empty state, 3 viewports, management, scoped XLSX/CSV/PDF/print; fixture ' +
      id
  )
} finally {
  await browser.close()
}
