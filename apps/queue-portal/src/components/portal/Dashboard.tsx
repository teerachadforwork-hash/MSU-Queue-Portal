import Link from 'next/link'

import { Button, Card, TextField } from '@mui/material'

import { Panel, RequestTable, Denied } from './Common'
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

  const tones: Record<string, string> = {
    PENDING: 'warning',
    ACCEPTED: 'info',
    IN_PROGRESS: 'primary',
    COMPLETED: 'success',
    CANCELLED: 'default',
    OUT_OF_SCOPE: 'error',
    HIGH: 'error',
    MEDIUM: 'warning',
    LOW: 'success',
    OVERDUE: 'error',
    DUE_SOON: 'warning',
    ON_TRACK: 'success'
  }

  return (
    <div className='chart-grid'>
      {keys.map(k => {
        const entries = data[k] ?? []
        const max = entries.reduce((highest, item) => Math.max(highest, item.n), 1)

        return (
          <Panel key={k} title={chartTitles[k]}>
            <div className='stat-bars scroll-list' role='list' aria-label={chartTitles[k]}>
              {entries.length ? (
                entries.map(d => {
                  const width = (100 * d.n) / max

                  return (
                    <div className='stat-bar-item' key={d.label} role='listitem'>
                      <div className='caption-row'>
                        <span>{labels[d.label] ?? d.label}</span>
                        <strong>{d.n.toLocaleString('th-TH')}</strong>
                      </div>
                      <div className='bar-track' aria-hidden='true'>
                        <div
                          className={'stat-bar-fill stat-bar-fill--' + (tones[d.label] ?? 'primary')}
                          style={{ width: width + '%' }}
                        />
                      </div>
                    </div>
                  )
                })
              ) : (
                <p className='stat-chart-empty'>ไม่มีข้อมูลในช่วงที่เลือก</p>
              )}
            </div>
          </Panel>
        )
      })}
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

  const listingPath = admin ? '/admin' : ''

  const href = (area: string, filters: Record<string, string> = {}) =>
    listingPath + '/' + area + '?' + new URLSearchParams({ year, ...filters })

  const cards = [
    { label: 'คำร้องทั้งหมด', count: list.total, icon: 'file-list-3', href: href('requests') },
    {
      label: 'รอดำเนินการ',
      count: counts.PENDING || 0,
      icon: 'hourglass',
      href: href('requests', { status: 'PENDING' })
    },
    {
      label: 'กำลังดำเนินการ',
      count: counts.IN_PROGRESS || 0,
      icon: 'progress-4',
      href: href('requests', { status: 'IN_PROGRESS' })
    },
    {
      label: 'เสร็จสิ้น',
      count: counts.COMPLETED || 0,
      icon: 'checkbox-circle',
      href: href('requests', { status: 'COMPLETED' })
    }
  ]

  if (admin)
    cards.push(
      {
        label: 'รับเรื่องแล้ว',
        count: counts.ACCEPTED || 0,
        icon: 'inbox-archive',
        href: href('requests', { status: 'ACCEPTED' })
      },
      { label: 'งานคงค้าง', count: open, icon: 'folder-open', href: href('work') },
      {
        label: 'เกินกำหนด',
        count: sla.OVERDUE || 0,
        icon: 'alarm-warning',
        href: href('requests', { sla: 'OVERDUE' })
      },
      {
        label: 'นอกขอบเขต',
        count: counts.OUT_OF_SCOPE || 0,
        icon: 'corner-up-left',
        href: href('requests', { status: 'OUT_OF_SCOPE' })
      },
      {
        label: 'ใกล้ครบกำหนด',
        count: sla.DUE_SOON || 0,
        icon: 'timer',
        href: href('requests', { sla: 'DUE_SOON' })
      },
      {
        label: 'ยกเลิกคำร้อง',
        count: counts.CANCELLED || 0,
        icon: 'close-circle',
        href: href('requests', { status: 'CANCELLED' })
      }
    )

  const metrics = (items: typeof cards) => (
    <div className='metrics'>
      {items.map(({ label, count, icon, href }) => (
        <Link key={label} href={href} className='metric-link'>
          <Card className='metric'>
            <div className='caption-row'>
              <span className='icon-tile'>
                <i aria-hidden='true' className={'ri-' + icon + '-line'} />
              </span>
              <i aria-hidden='true' className='metric-arrow ri-arrow-right-up-line' />
            </div>
            <strong>{count.toLocaleString('th-TH')}</strong>
            <span className='metric-label'>{label}</span>
          </Card>
        </Link>
      ))}
    </div>
  )

  return (
    <div className='flow'>
      <header className='dashboard-banner'>
        <div>
          <div className='banner-section'>{admin ? 'พื้นที่เจ้าหน้าที่' : 'พื้นที่ส่วนบุคคล'}</div>
          <h1 className='page-title'>{admin ? 'ภาพรวมการให้บริการ' : 'ภาพรวมคำร้องของฉัน'}</h1>
          <p>
            {p.name} · {thaiDate(new Date())}
          </p>
        </div>
        <Button
          variant='contained'
          href={admin ? '/admin/queue' : '/requests/new'}
          startIcon={<i aria-hidden='true' className={admin ? 'ri-list-ordered' : 'ri-add-line'} />}
        >
          {admin ? 'เปิดคิวงาน' : 'ส่งคำร้องใหม่'}
        </Button>
      </header>
      <section className='flow' aria-labelledby='summary-title'>
        <div className='caption-row summary-heading'>
          <h2 id='summary-title' className='section-title'>
            สรุปคำร้องประจำปี
          </h2>
          <form className='actions'>
            <TextField
              id='dashboard-fiscal-year'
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
        {metrics(cards.slice(0, 4))}
        {admin && (
          <details className='extra-metrics'>
            <summary>สถานะงานเพิ่มเติม</summary>
            {metrics(cards.slice(4))}
          </details>
        )}
      </section>
      <Panel title='คำร้องล่าสุด'>
        <RequestTable items={list.items.slice(0, 5)} view={view} />
        <Button
          className='view-all'
          href={href('requests')}
          endIcon={<i aria-hidden='true' className='ri-arrow-right-line' />}
        >
          ดูคำร้องทั้งหมด
        </Button>
      </Panel>
      <Charts
        data={data}
        keys={admin ? ['month', 'priority', 'status', 'faculty', 'service', 'category'] : ['month', 'status']}
      />
    </div>
  )
}
