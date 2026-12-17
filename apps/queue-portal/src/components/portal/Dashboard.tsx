import Form from 'next/form'
import Image from 'next/image'

import { Button, Card, TextField } from '@mui/material'

import Link from '@/components/Link'
import { Panel, RequestTable, Denied } from './Common'
import { PersonalRequests } from './PersonalRequests'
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

  const [data, list] = await Promise.all([
    summaries(p, view, { year }),
    ticketList(p, view, 'requests', admin ? { year } : {})
  ])

  const counts = Object.fromEntries(data.status.map(x => [x.label, x.n])),
    sla = Object.fromEntries((data.sla ?? []).map(x => [x.label, x.n]))

  const open = (counts.PENDING || 0) + (counts.ACCEPTED || 0) + (counts.IN_PROGRESS || 0)

  const listingPath = admin ? '/admin' : ''

  const href = (area: string, filters: Record<string, string> = {}) =>
    listingPath + '/' + area + '?' + new URLSearchParams({ year, ...filters })

  const total = {
    label: 'คำร้องทั้งหมด',
    count: data.status.reduce((sum, x) => sum + x.n, 0),
    icon: 'file-list-3',
    color: 'primary',
    href: href('requests')
  }

  const pending = {
    label: admin ? 'รอรับเรื่อง' : 'รอดำเนินการ',
    count: counts.PENDING || 0,
    icon: 'hourglass',
    color: 'warning',
    href: admin ? href('queue') : href('requests', { status: 'PENDING' })
  }

  const inProgress = {
    label: 'กำลังดำเนินการ',
    count: counts.IN_PROGRESS || 0,
    icon: 'progress-4',
    color: 'primary',
    href: href(admin ? 'work' : 'requests', { status: 'IN_PROGRESS' })
  }

  const completed = {
    label: 'เสร็จสิ้น',
    count: counts.COMPLETED || 0,
    icon: 'checkbox-circle',
    color: 'success',
    href: href('requests', { status: 'COMPLETED' })
  }

  const cards = admin
    ? [
        pending,
        inProgress,
        {
          label: 'ใกล้ครบกำหนด',
          count: sla.DUE_SOON || 0,
          icon: 'timer',
          color: 'info',
          href: href('work', { sla: 'DUE_SOON' })
        },
        {
          label: 'เกินกำหนด',
          count: sla.OVERDUE || 0,
          icon: 'alarm-warning',
          color: 'error',
          href: href('work', { sla: 'OVERDUE' })
        }
      ]
    : [
        pending,
        {
          label: 'รับเรื่องแล้ว',
          count: counts.ACCEPTED || 0,
          icon: 'inbox-archive',
          color: 'info',
          href: href('requests', { status: 'ACCEPTED' })
        },
        inProgress,
        completed
      ]

  const otherStatuses = [
    total,
    { label: 'งานค้างทั้งหมด', count: open, icon: 'folder-open', color: 'warning', href: href('work') },
    {
      label: 'รับเรื่องแล้ว',
      count: counts.ACCEPTED || 0,
      icon: 'inbox-archive',
      color: 'info',
      href: href('work', { status: 'ACCEPTED' })
    },
    completed,
    {
      label: 'นอกขอบเขต',
      count: counts.OUT_OF_SCOPE || 0,
      icon: 'corner-up-left',
      color: 'error',
      href: href('returned')
    },
    {
      label: 'ยกเลิกคำร้อง',
      count: counts.CANCELLED || 0,
      icon: 'close-circle',
      color: 'secondary',
      href: href('requests', { status: 'CANCELLED' })
    }
  ]

  const metrics = (items: typeof cards) => (
    <div className='metrics'>
      {items.map(({ label, count, icon, color, href }) => (
        <Link key={label} href={href} className='metric-link'>
          <Card
            className='metric'
            sx={{
              '--metric-color': `var(--mui-palette-${color}-main)`,
              '--metric-tint': `var(--mui-palette-${color}-lightOpacity)`
            }}
          >
            <span className='icon-tile'>
              <i aria-hidden='true' className={'ri-' + icon + '-line'} />
            </span>
            <span className='metric-label'>{label}</span>
            <strong>{count.toLocaleString('th-TH')}</strong>
            <i aria-hidden='true' className='metric-arrow ri-arrow-right-up-line' />
          </Card>
        </Link>
      ))}
    </div>
  )

  return (
    <div className={admin ? 'dashboard-page flow staff-dashboard' : 'dashboard-page flow'}>
      <header className='dashboard-banner'>
        <div>
          <h1 className='page-title'>{admin ? 'ภาพรวมงานเจ้าหน้าที่' : 'ภาพรวมคำร้องของฉัน'}</h1>
          <p>
            {p.name} <span className='banner-date'>{thaiDate(new Date())}</span>
          </p>
          <Button
            component={Link}
            variant='contained'
            href={admin ? '/admin/queue' : '/requests/new'}
            startIcon={<i aria-hidden='true' className={admin ? 'ri-list-ordered' : 'ri-add-line'} />}
          >
            {admin ? 'เปิดคิวรอรับเรื่อง' : 'ส่งคำร้องใหม่'}
          </Button>
        </div>
        <Image
          src='/images/msupic.jpg'
          loading='eager'
          width={656}
          height={400}
          sizes='(max-width: 600px) 140px, 350px'
          className='dashboard-art'
          alt=''
        />
      </header>
      <section className='flow' aria-labelledby='summary-title'>
        <div className='caption-row summary-heading'>
          <h2 id='summary-title' className='section-title'>
            {admin ? 'งานที่ต้องติดตาม' : 'สรุปคำร้องปีงบประมาณ ' + year}
          </h2>
          <Form action={admin ? '/admin' : '/home'} key={year} className='actions' scroll={false}>
            <TextField
              id='dashboard-fiscal-year'
              label='ปีงบประมาณ'
              type='number'
              size='small'
              name='year'
              defaultValue={year}
              required
              slotProps={{ htmlInput: { min: 2000, max: 2999 } }}
            />
            <Button type='submit' variant='contained'>
              แสดงผล
            </Button>
          </Form>
        </div>
        {metrics(cards)}
        {!admin && (
          <div className='summary-links'>
            <Button
              component={Link}
              href={total.href}
              variant='contained'
              endIcon={<i aria-hidden='true' className='ri-arrow-right-line' />}
            >
              ดูคำร้องปีนี้ทั้งหมด ({total.count.toLocaleString('th-TH')})
            </Button>
          </div>
        )}
        {admin && (
          <details className='extra-metrics'>
            <summary>สถานะงานเพิ่มเติม</summary>
            {metrics(otherStatuses)}
          </details>
        )}
      </section>
      {!admin && (
        <Card component='section' className='panel'>
          <div className='personal-section-heading'>
            <h2 className='section-title'>คำร้องล่าสุดของฉัน</h2>
            <Button
              href='/requests'
              component={Link}
              variant='text'
              color='primary'
              endIcon={<i aria-hidden='true' className='ri-arrow-right-line' />}
            >
              ดูคำร้องทั้งหมด
            </Button>
          </div>
          {list.items.length ? (
            <PersonalRequests items={list.items.slice(0, 3)} />
          ) : (
            <div className='personal-empty'>
              <i aria-hidden='true' className='ri-inbox-line' />
              <strong>คุณยังไม่มีคำร้อง</strong>
              <p>เมื่อส่งคำร้องแล้ว คุณจะติดตามลำดับคิวและดูผลได้ที่นี่</p>
            </div>
          )}
        </Card>
      )}
      {admin && (
        <Panel title='คำร้องล่าสุด'>
          <RequestTable items={list.items.slice(0, 5)} view={view} />
          <Button
            className='view-all'
            href={href('requests')}
            component={Link}
            variant='text'
            color='primary'
            endIcon={<i aria-hidden='true' className='ri-arrow-right-line' />}
          >
            ดูคำร้องทั้งหมด
          </Button>
        </Panel>
      )}
      {admin ? (
        <Charts data={data} keys={['month', 'priority', 'status', 'faculty', 'service', 'category']} />
      ) : (
        <details className='personal-charts'>
          <summary>ดูสถิติรายเดือนและสถานะคำร้อง ปีงบประมาณ {year}</summary>
          <Charts data={data} keys={['month', 'status']} />
        </details>
      )}
    </div>
  )
}
