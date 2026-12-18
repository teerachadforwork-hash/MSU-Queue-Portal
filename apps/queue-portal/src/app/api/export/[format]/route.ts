import { resolve } from 'node:path'

import ExcelJS from 'exceljs'
import PDFDocument from 'pdfkit'

import { current } from '@/server/auth'
import { adminAreas, cleanSearch, fields, ticketList } from '@/server/query'
import { reportFields } from '@/domain/report'
import { log, pool } from '@/server/db'
import { statuses, priorities, thaiDate, tracking } from '@/domain/model'

export const runtime = 'nodejs'

const escape = (s: string) =>
  s.replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!)

export async function GET(req: Request, { params }: { params: Promise<{ format: string }> }) {
  const p = await current(),
    { format } = await params

  if (!p || p.role !== 'ADMIN') return new Response(null, { status: 403 })
  if (!['xlsx', 'csv', 'pdf', 'print'].includes(format)) return new Response(null, { status: 404 })

  const q = cleanSearch(Object.fromEntries(new URL(req.url).searchParams)),
    area = q.area ?? 'reports'

  if (!adminAreas.includes(area)) return new Response(null, { status: 400 })
  const { items } = await ticketList(p, 'admin', area, q, true)

  const filterNames: Record<string,string> = { ...Object.fromEntries(Object.entries(fields).map(([key,[name]]) => [key,name])), ...(area === 'reports' ? reportFields : {}) }

  const metadata = [
    'MSU-ReQuest · กองแผนงาน มหาวิทยาลัยมหาสารคาม',
    'รายงานคำร้อง · ' + area,
    'จัดทำโดย ' + p.name + ' · ' + thaiDate(new Date(), true),
    'ตัวกรอง ' +
      (Object.entries(q)
        .filter(([k]) => Object.hasOwn(filterNames, k))
        .map(([k, v]) => filterNames[k] + ' = ' + v)
        .join(' / ') || 'ทุกช่วงเวลาและเงื่อนไขภายในสิทธิ์'),
    'จำนวน ' + items.length + ' คำร้อง'
  ]

  const columns = [
    'หมายเลขคำร้อง',
    'หัวข้อ',
    'ระบบ',
    'ประเภท',
    'กลุ่มประเภทคำร้อง',
    'คณะ',
    'สังกัด',
    'ผู้รับผิดชอบ',
    'ปีงบประมาณ',
    'วันที่แจ้ง',
    'ความสำคัญ',
    'คิว',
    'สถานะ',
    'SLA'
  ]

  const records = items.map(r => [
    r.id,
    r.subject,
    r.service,
    r.category,
    r.category_group_name,
    r.faculty_name,
    r.department_name,
    r.staff,
    String(r.fiscal),
    thaiDate(r.entered),
    priorities[r.priority],
    String(r.position ?? '—'),
    statuses[r.status],
    tracking[r.sla]
  ])

  const matrix = [...metadata.map(x => [x]), columns, ...records]

  const headers: Record<string, string> = {
    'Cache-Control': 'no-store',
    'Content-Disposition': 'attachment; filename=msu-requests.' + format
  }

  let body: BodyInit

  if (format === 'xlsx') {
    const book = new ExcelJS.Workbook(),
      sheet = book.addWorksheet('รายงานคำร้อง')

    sheet.addRows(matrix)
    sheet.getRow(metadata.length + 1).font = { bold: true, color: { argb: 'FFFFFFFF' } }
    sheet.getRow(metadata.length + 1).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF17365D' } }
    sheet.columns.forEach((c, i) => {
      c.width = i === 1 ? 42 : 24
    })
    body = new Uint8Array(await book.xlsx.writeBuffer())
    headers['Content-Type'] = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
  } else if (format === 'csv') {
    const cell = (s: string) => '"' + (/^[\s]*[=+@-]/.test(s) ? "'" : '') + s.replace(/"/g, '""') + '"'

    body = '\uFEFF' + matrix.map(r => r.map(cell).join(',')).join('\r\n')
    headers['Content-Type'] = 'text/csv; charset=utf-8'
  } else if (format === 'print') {
    body =
      '<!doctype html><html lang="th"><meta charset="utf-8"><title>รายงานคำร้อง</title><style>' +
      '@font-face{font-family:Mornamchi;src:url(/fonts/Mornamchi-Regular.woff2)}' +
      '@font-face{font-family:Mornamchi;src:url(/fonts/Mornamchi-Bold.woff2);font-weight:700}' +
      'body{font:15px Mornamchi,Tahoma,sans-serif}button{font:inherit}table{border-collapse:collapse;width:100%}td,th{border:1px solid #bbb;padding:5px}thead{display:table-header-group}@page{size:A4 landscape}@media print{button{display:none}}</style><button onclick="window.print()">พิมพ์รายงาน</button>' +
      metadata.map(s => '<p>' + escape(s) + '</p>').join('') +
      '<table><thead><tr>' +
      columns.map(s => '<th>' + escape(s) + '</th>').join('') +
      '</tr></thead><tbody>' +
      records.map(r => '<tr>' + r.map(s => '<td>' + escape(s) + '</td>').join('') + '</tr>').join('') +
      '</tbody></table></html>'
    headers['Content-Type'] = 'text/html; charset=utf-8'
    delete headers['Content-Disposition']
  } else {
    const doc = new PDFDocument({ size: 'A4', margin: 44, info: { Title: 'MSU-ReQuest Report' } })

    doc.registerFont('heading', resolve(process.cwd(), 'public/fonts/Mornamchi-Bold.woff2'))
    doc.registerFont('body', resolve(process.cwd(), 'public/fonts/Mornamchi-Regular.woff2'))
    const data: Buffer[] = []

    const finished = new Promise<Buffer>((done, fail) => {
      doc.on('data', chunk => data.push(chunk))
      doc.on('end', () => done(Buffer.concat(data)))
      doc.on('error', fail)
    })

    doc.font('heading').fillColor('#5532C1').fontSize(15)
    metadata.forEach(line => doc.text(line))
    doc.moveDown()
    doc.font('body').fillColor('#302D42').fontSize(11)

    for (const row of records) {
      if (doc.y > 680) doc.addPage()
      row.forEach((s, i) => doc.text(columns[i] + ' · ' + s))
      doc.moveDown()
    }

    doc.end()
    body = new Uint8Array(await finished)
    headers['Content-Type'] = 'application/pdf'
  }

  await log(
    pool(),
    p.id,
    'export',
    format + ' / ' + area + ' / ' + items.length + ' / ' + new URL(req.url).searchParams.toString()
  )
  
return new Response(body, { headers })
}
