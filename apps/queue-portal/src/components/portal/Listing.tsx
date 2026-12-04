import { notFound } from 'next/navigation'

import { Accordion, AccordionSummary, AccordionDetails, Button, Card, Chip, TextField } from '@mui/material'

import { requireUser } from '@/server/auth'
import { facets, fields, personalFields, ticketList, adminAreas } from '@/server/query'
import type { View, Params } from '@/server/query'
import { priorities, statuses, tracking } from '@/domain/model'
import { rows } from '@/server/db'
import { Header, Panel, RequestTable, Denied, options, Feedback } from './Common'
import { PostForm, Select } from './Forms'
import Reports from './reports/Reports'

const titles: Record<string, string> = {
  requests: 'จัดการคำร้อง',
  queue: 'คิวรอรับเรื่อง',
  work: 'ติดตามการดำเนินงาน',
  history: 'ประวัติคำร้อง',
  returned: 'คำร้องที่แจ้งกลับ',
  reports: 'สถิติและรายงาน'
}

const sortNames = {
  newest: 'วันที่แจ้งล่าสุด',
  oldest: 'วันที่แจ้งเก่าสุด',
  queue: 'ลำดับคิวจริง',
  priority: 'ระดับความสำคัญ',
  wait: 'ระยะเวลารอ'
}

const personalSortNames = {
  newest: sortNames.newest,
  oldest: sortNames.oldest,
  queue: sortNames.queue,
  wait: sortNames.wait
}

export default async function Listing({ view, area, params: q }: { view: View; area: string; params: Params }) {
  const p = await requireUser(),
    admin = view === 'admin'

  if (admin && !adminAreas.includes(area)) notFound()
  if (admin && p.role !== 'ADMIN') return <Denied />
  if (admin && area === 'reports') return <Reports person={p} query={q} />
  const path = (admin ? '/admin' : '') + '/' + area

  const [list, values, presets] = await Promise.all([
    ticketList(p, view, area, q),
    facets(p, view),
    admin
      ? rows<{ name: string; filters: string }>(
          'SELECT name,filters FROM preset WHERE employee=$1 AND area=$2 ORDER BY name',
          [p.id, area]
        )
      : []
  ])

  Object.assign(values, {
    priority: options(priorities),
    status: options(statuses),
    follow: options(tracking),
    sla: options(tracking),
    carry: [{ id: 'yes', name: 'เฉพาะงานข้ามปี' }]
  })
  const keys = admin ? Object.keys(fields) : personalFields
  const primary = ['q', 'status', 'service']
  const advanced = keys.filter(k => !primary.includes(k))

  const query = new URLSearchParams(
    Object.entries(q).filter(
      ([k]) =>
        (keys.includes(k) || k === 'sort' || k === 'size') &&
        !(view === 'personal' && k === 'sort' && q.sort === 'priority')
    )
  )

  const sort = view === 'personal' && q.sort === 'priority' ? undefined : q.sort

  const defaultSort = area === 'queue' ? 'queue' : 'newest'
  const advancedActive = advanced.some(k => q[k]) || (!!sort && sort !== defaultSort) || (!!q.size && q.size !== '10')
  const active = keys.filter(k => q[k])

  const filter = (k: string) => {
    const [label, , type] = fields[k]

    return type === 'choice' ? (
      <Select key={k} name={k} value={q[k]} label={label} options={values[k] ?? []} />
    ) : (
      <TextField
        key={k}
        label={label}
        size='small'
        name={k}
        defaultValue={q[k]}
        type={type}
        slotProps={{ inputLabel: { shrink: true }, htmlInput: type === 'number' ? { min: 0 } : undefined }}
      />
    )
  }

  return (
    <div className='flow'>
      <Header
        title={!admin && area === 'requests' ? 'ติดตามคำร้อง' : titles[area]}
        section={admin ? 'พื้นที่เจ้าหน้าที่' : 'พื้นที่ส่วนบุคคล'}
      >
        {!admin && (
          <Button href='/requests/new' variant='contained'>
            ส่งคำร้องใหม่
          </Button>
        )}
      </Header>
      <Feedback params={q} />
      <Panel title='ค้นหาและกรองคำร้อง'>
        <form method='get' action={path} className='flow'>
          <div className='filter-grid'>{primary.map(filter)}</div>
          <Accordion defaultExpanded={advancedActive} disableGutters>
            <AccordionSummary
              id='advanced-heading'
              aria-controls='advanced-fields'
              expandIcon={<i aria-hidden='true' className='ri-arrow-down-s-line' />}
            >
              ตัวกรองเพิ่มเติมและการเรียงลำดับ
            </AccordionSummary>
            <AccordionDetails className='filter-grid'>
              {advanced.map(filter)}
              <Select
                name='sort'
                label='เรียงตาม'
                value={sort ?? defaultSort}
                options={options(admin ? sortNames : personalSortNames)}
                empty='ค่าเริ่มต้น'
              />
              <Select
                name='size'
                label='จำนวนแถวต่อหน้า'
                value={String(list.size)}
                options={[10, 25, 50, 100].map(n => ({ id: String(n), name: String(n) }))}
              />
            </AccordionDetails>
          </Accordion>
          <div className='actions'>
            <Button type='submit' variant='contained' startIcon={<i className='ri-search-line' />}>
              ค้นหา
            </Button>
            <Button href={path}>ล้างตัวกรอง</Button>
          </div>
        </form>
      </Panel>
      {active.length > 0 && (
        <div className='tag-row'>
          {active.map(k => (
            <Chip key={k} label={fields[k][0] + ' · ' + (values[k]?.find(v => v.id === q[k])?.name ?? q[k])} />
          ))}
        </div>
      )}
      {admin && (
        <Card className='panel'>
          <details>
            <summary>ชุดตัวกรองที่บันทึก</summary>
            <div className='flow'>
              {presets.map(s => (
                <a className='text-link' key={s.name} href={path + '?' + s.filters}>
                  {s.name}
                </a>
              ))}
              <PostForm className='actions' action='preset' back={path} hidden={{ area, filters: query.toString() }}>
                <TextField required name='name' size='small' label='ชื่อชุดตัวกรอง' />
                <Button type='submit'>บันทึกชุดปัจจุบัน</Button>
              </PostForm>
            </div>
          </details>
        </Card>
      )}
      <Panel title={'ผลการค้นหา · ' + list.total + ' คำร้อง'}>
        <div className='flow'>
          {admin && (
            <div className='actions'>
              {['xlsx', 'csv', 'pdf', 'print'].map(format => (
                <Button
                  key={format}
                  variant='outlined'
                  size='small'
                  href={'/api/export/' + format + '?' + query + '&area=' + area}
                >
                  {format === 'print' ? 'พิมพ์รายงาน' : format.toUpperCase()}
                </Button>
              ))}
            </div>
          )}
          <RequestTable items={list.items} view={view} />
          <div className='caption-row'>
            <span>
              หน้า {list.page} จาก {Math.max(1, Math.ceil(list.total / list.size))}
            </span>
            <div className='actions'>
              {list.page > 1 && <Button href={path + '?' + query + '&page=' + (list.page - 1)}>ก่อนหน้า</Button>}
              {list.page * list.size < list.total && (
                <Button href={path + '?' + query + '&page=' + (list.page + 1)}>ถัดไป</Button>
              )}
            </div>
          </div>
        </div>
      </Panel>
    </div>
  )
}
