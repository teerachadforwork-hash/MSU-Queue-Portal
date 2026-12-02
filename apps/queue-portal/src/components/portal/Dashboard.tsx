import { Button, Card, TextField } from '@mui/material'

import { Header, Panel, RequestTable, Denied } from './Common'
import { requireUser } from '@/server/auth'
import { fiscalPeriod, priorities, statuses, tracking, thaiDate } from '@/domain/model'
import { summaries, ticketList } from '@/server/query'
import type { View, Params } from '@/server/query'

export const chartTitles: Record<string, string> = {
  month: 'จำนวนคำร้องรายเดือน',
  quarter: 'จำนวนคำร้องรายไตรมาส',
  faculty: 'คำร้องตามคณะ',
  department: 'คำร้องตามหน่วยงาน',
  service: 'คำร้องตามระบบสารสนเทศ',
  category: 'คำร้องตามประเภท',
  priority: 'คำร้องตามความสำคัญ',
  status: 'คำร้องตามสถานะ',
  staff: 'ภาระงานตามเจ้าหน้าที่',
  sla: 'คำร้องตาม SLA',
  year: 'จำนวนคำร้องตามปีงบประมาณ'
}

export function Charts({ data, keys }: { data: Record<string, { label: string; n: number }[]>; keys: string[] }) {
  const labels: Record<string, string> = { ...statuses, ...priorities, ...tracking }

  
return (
    <div className='chart-grid'>
      {keys.map(k => (
        <Panel key={k} title={chartTitles[k]}>
          <div className='stat-bars scroll-list'>
            {data[k]?.length ? (
              data[k].map(d => (
                <div key={d.label}>
                  <div className='caption-row'>
                    <span>{labels[d.label] ?? d.label}</span>
                    <strong>{d.n}</strong>
                  </div>
                  <div className='bar-track'>
                    <div style={{ width: (100 * d.n) / Math.max(...data[k].map(x => x.n)) + '%' }} />
                  </div>
                </div>
              ))
            ) : (
              <p>ไม่มีข้อมูลในช่วงที่เลือก</p>
            )}
          </div>
        </Panel>
      ))}
    </div>
  )
}

export default async function Dashboard({ view, params }: { view: View; params: Params }) {
  const p = await requireUser(),
    admin = view === 'admin'

  if (admin && p.role !== 'ADMIN') return <Denied />
  const year = params.year ?? String(fiscalPeriod(new Date()).year)
  const [data, list] = await Promise.all([summaries(p, view, { year }), ticketList(p, view, 'requests', { year })])

  const counts = Object.fromEntries(data.status.map(x => [x.label, x.n])),
    sla = Object.fromEntries((data.sla ?? []).map(x => [x.label, x.n]))

  const open = (counts.PENDING || 0) + (counts.ACCEPTED || 0) + (counts.IN_PROGRESS || 0)

  const cards: [string, number, string][] = [
    ['คำร้องทั้งหมด', list.total, 'file-list-3'],
    ['รอดำเนินการ', counts.PENDING || 0, 'hourglass'],
    ['กำลังดำเนินการ', counts.IN_PROGRESS || 0, 'progress-4'],
    ['เสร็จสิ้น', counts.COMPLETED || 0, 'checkbox-circle']
  ]

  if (admin)
    cards.push(
      ['รับเรื่องแล้ว', counts.ACCEPTED || 0, 'inbox-archive'],
      ['งานคงค้าง', open, 'folder-open'],
      ['เกินกำหนด', sla.OVERDUE || 0, 'alarm-warning'],
      ['นอกขอบเขต', counts.OUT_OF_SCOPE || 0, 'corner-up-left'],
      ['ใกล้ครบกำหนด', sla.DUE_SOON || 0, 'timer'],
      ['ยกเลิกคำร้อง', counts.CANCELLED || 0, 'close-circle']
    )
  
return (
    <div className='flow'>
      <Header
        title={admin ? 'ภาพรวมการให้บริการ' : 'ภาพรวมคำร้องของฉัน'}
        section={admin ? 'พื้นที่เจ้าหน้าที่' : 'พื้นที่ส่วนบุคคล'}
      >
        <Button
          variant='contained'
          href={admin ? '/admin/queue' : '/requests/new'}
          startIcon={<i className={admin ? 'ri-list-ordered' : 'ri-add-line'} />}
        >
          {admin ? 'เปิดคิวงาน' : 'ส่งคำร้องใหม่'}
        </Button>
      </Header>
      <div className='caption-row'>
        <p className='subtle'>
          {thaiDate(new Date())} · {p.name}
        </p>
        <form className='actions'>
          <TextField
            label='ปีงบประมาณ'
            type='number'
            size='small'
            name='year'
            defaultValue={year}
            sx={{ width: 135 }}
          />
          <Button type='submit' variant='outlined'>
            แสดงผล
          </Button>
        </form>
      </div>
      <div className='metrics'>
        {cards.map(([label, n, icon]) => (
          <Card key={label} className='metric'>
            <div className='caption-row'>
              <span className='metric-label'>{label}</span>
              <span className='icon-tile'>
                <i className={'ri-' + icon + '-line'} />
              </span>
            </div>
            <strong>{n.toLocaleString('th-TH')}</strong>
          </Card>
        ))}
      </div>
      <Panel title='คำร้องล่าสุด'>
        <RequestTable items={list.items.slice(0, 5)} view={view} />
        <Button href={admin ? '/admin/requests' : '/requests'}>ดูคำร้องทั้งหมด</Button>
      </Panel>
      <Charts
        data={data}
        keys={admin ? ['month', 'priority', 'status', 'faculty', 'service', 'category'] : ['month', 'status']}
      />
    </div>
  )
}
