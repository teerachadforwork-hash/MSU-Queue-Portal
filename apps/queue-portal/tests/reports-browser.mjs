import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'
import { chromium } from 'playwright-core'
import ExcelJS from 'exceljs'

const origin = process.env.PORTAL_TEST_ORIGIN || 'http://127.0.0.1:3100'
assert.equal(new URL(origin).hostname, '127.0.0.1')
const browser = await chromium.launch({
  executablePath: process.env.EDGE_BIN || 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  headless: true
})
const errors = []
const context = await browser.newContext({ viewport: { width: 1440, height: 1000 }, locale: 'th-TH' })
const page = await context.newPage()
page.setDefaultTimeout(45000)
page.on('pageerror', error => errors.push(error.message))
page.on('console', message => {
  if (message.type() === 'error') errors.push(message.text())
})
const results = page.locator('#report-results')
const count = async () => Number((await results.getByRole('status').first().textContent()).replace(/[^\d]/g, ''))
const browse = async employee => {
  await page.goto(origin + '/login')
  await page.getByRole('textbox', { name: 'รหัสพนักงาน' }).fill(employee)
  await page.locator('input[name=password]').fill('Queue-Demo-70')
  await Promise.all([
    page.waitForURL('**/admin'),
    page.getByRole('button', { name: 'เข้าสู่ระบบ', exact: true }).click()
  ])
  await page.goto(origin + '/admin/reports')
  await results.waitFor()
}
try {
  await mkdir('.portal-dev/qa', { recursive: true })
  await browse('TEST-M01')
  const total = await count()
  assert.ok(total > 0, 'existing development requests required')
  const cards = page.locator('.report-chart')
  for (const card of await cards.all()) {
    await card.scrollIntoViewIfNeeded()
    if (!(await card.getByRole('alert').count())) await card.locator('.apexcharts-svg').waitFor()
  }
  console.log('Rendered report panels', await cards.count())
  const ranked = cards.filter({ has: page.getByRole('heading', { name: 'คำร้องตามระบบสารสนเทศ', exact: true }) })
  await ranked.scrollIntoViewIfNeeded()
  await ranked.getByRole('button', { name: /แสดงเต็มจอ/ }).click()
  const dialog = page.getByRole('dialog')
  await dialog.locator('.apexcharts-menu-icon').click()
  const svg = page.waitForEvent('download')
  await dialog.locator('.exportSVG').click()
  assert.match((await svg).suggestedFilename(), /\.svg$/i)
  await dialog.locator('.apexcharts-menu-icon').click()
  const png = page.waitForEvent('download')
  await dialog.locator('.exportPNG').click()
  assert.match((await png).suggestedFilename(), /\.png$/i)
  await dialog.getByRole('button', { name: /ปิดมุมมองเต็มจอ/ }).click()
  await ranked.locator('.apexcharts-bar-area').first().click()
  await page.waitForURL(url => url.searchParams.has('service'))
  await results.waitFor()
  assert.ok((await count()) <= total)
  const table = results.getByRole('table')
  const row = table.locator('tbody tr').first()
  await row.waitFor()
  const id = await row.locator('td a').first().textContent()
  await results.getByLabel('ค้นหาในตาราง').fill(id)
  await page.waitForURL(url => url.searchParams.get('q') === id)
  await page.waitForFunction(() =>
    document.querySelector('#report-results [role=status]')?.textContent.includes('1 คำร้อง')
  )
  const state = new URLSearchParams(new URL(page.url()).searchParams)
  state.set('area', 'reports')
  for (const format of ['xlsx', 'csv', 'pdf', 'print']) {
    const response = await context.request.get(origin + '/api/export/' + format + '?' + state)
    assert.equal(response.status(), 200)
    if (format === 'xlsx') {
      const book = new ExcelJS.Workbook()
      await book.xlsx.load(await response.body())
      assert.equal(book.worksheets[0].rowCount, 7)
      assert.equal(book.worksheets[0].getCell('A7').value, id)
    } else if (format === 'pdf') assert.equal((await response.body()).subarray(0, 5).toString(), '%PDF-')
    else assert.ok((await response.text()).includes(id))
  }
  await results.locator('summary').filter({ hasText: 'เลือกคอลัมน์' }).click()
  await results.getByRole('checkbox', { name: 'คณะ', exact: true }).check()
  await table.getByRole('columnheader', { name: /คณะ/ }).waitFor()
  await results.getByRole('link', { name: id, exact: true }).click()
  await page.waitForURL('**/admin/requests/' + id)
  await page.goto(origin + '/admin/reports')
  await results.waitFor()
  await page
    .getByRole('button', { name: 'ถัดไป', exact: true })
    .or(results.getByRole('link', { name: 'ถัดไป', exact: true }))
    .first()
    .click()
  await page.waitForURL(url => url.searchParams.get('page') === '2')
  for (const width of [1440, 768, 390]) {
    await page.setViewportSize({ width, height: 920 })
    await page.evaluate(() => window.scrollTo(0, 0))
    await page.screenshot({ path: '.portal-dev/qa/reports-' + width + '.png' })
    assert.ok(
      await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth + 2),
      'overflow at ' + width
    )
  }
  await page.goto(origin + '/admin/reports?q=no-results-for-report-browser-test')
  await results.getByRole('alert').waitFor()
  assert.equal(await count(), 0)
  assert.deepEqual(errors, [])
  console.log(
    'PASS reports · real charts, drill-down, fullscreen, PNG/SVG, search, visibility, detail, pagination, four exports and responsive widths'
  )
} finally {
  await browser.close()
}
