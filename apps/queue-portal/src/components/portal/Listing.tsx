import { notFound } from 'next/navigation'
import Form from 'next/form'

import { Accordion, AccordionSummary, AccordionDetails, Button, Card, Chip, TextField } from '@mui/material'

import { requireUser } from '@/server/auth'
import Link from '@/components/Link'
import { facets, fields, personalFields, ticketList, adminAreas } from '@/server/query'
import type { View, Params } from '@/server/query'
import { priorities, statuses, tracking } from '@/domain/model'
import { rows } from '@/server/db'
import { Header, Panel, RequestTable, Denied, options, Feedback } from './Common'
import { PostForm, Select } from './Forms'
import { PersonalRequests } from './PersonalRequests'
import Reports from './reports/Reports'

const titles: Record<string, string> = {
  requests: 'คำร้องทั้งหมด',
  queue: 'คิวรอรับเรื่อง',
  work: 'ติดตามงานค้าง',
  history: 'ประวัติคำร้อง',
  returned: 'คำร้องนอกขอบเขต',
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
  const primary = admin ? ['q', 'status', 'service'] : ['q', 'status']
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
    const [fieldLabel, , type] = fields[k]
    const label = !admin && k === 'q' ? 'ค้นหาด้วยหมายเลขหรือหัวข้อคำร้อง' : fieldLabel

    return type === 'choice' ? (
      <Select key={k} id={'filter-' + k} name={k} value={q[k]} label={label} options={values[k] ?? []} />
    ) : (
      <TextField
        key={k}
        id={'filter-' + k}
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
    <div className={!admin && area === 'requests' ? 'flow personal-requests-page' : 'flow'}>
      <Header
        title={!admin && area === 'requests' ? 'ติดตามคำร้อง' : titles[area]}
        section={admin ? 'พื้นที่เจ้าหน้าที่' : 'พื้นที่ส่วนบุคคล'}
      >
        {!admin && (
          <Button
            component={Link}
            href='/requests/new'
            variant='contained'
            startIcon={<i aria-hidden='true' className='ri-add-line' />}
          >
            ส่งคำร้องใหม่
          </Button>
        )}
      </Header>
      <Feedback params={q} />
      <Panel title='ค้นหาและกรองคำร้อง'>
        <Form key={query.toString()} action={path} className='flow listing-filters' scroll={false}>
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
                id='filter-sort'
                name='sort'
                label='เรียงตาม'
                value={sort ?? defaultSort}
                options={options(admin ? sortNames : personalSortNames)}
                empty='ค่าเริ่มต้น'
              />
              <Select
                id='filter-size'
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
            {(admin || active.length > 0 || advancedActive) && (
              <Button component={Link} href={path} scroll={false}>
                ล้างตัวกรอง
              </Button>
            )}
          </div>
        </Form>
      </Panel>
      {active.length > 0 && (
        <div className='tag-row'>
          {active.map(k => {
            const remaining = new URLSearchParams(query)

            remaining.delete(k)
            const label = fields[k][0] + ' · ' + (values[k]?.find(v => v.id === q[k])?.name ?? q[k])

            return (
              <Chip
                key={k}
                component={Link}
                clickable
                scroll={false}
                href={path + (remaining.size ? '?' + remaining : '')}
                aria-label={'ยกเลิกตัวกรอง ' + label}
                label={label + ' ×'}
              />
            )
          })}
        </div>
      )}
      {admin && (
        <Card className='panel'>
          <details>
            <summary>ชุดตัวกรองที่บันทึก</summary>
            <div className='flow'>
              {presets.map(s => (
                <Link className='text-link' key={s.name} href={path + '?' + s.filters}>
                  {s.name}
                </Link>
              ))}
              <PostForm className='actions' action='preset' back={path} hidden={{ area, filters: query.toString() }}>
                <TextField required name='name' size='small' label='ชื่อชุดตัวกรอง' />
                <Button type='submit'>บันทึกชุดปัจจุบัน</Button>
              </PostForm>
            </div>
          </details>
        </Card>
      )}
      <Panel
        id='request-results'
        title={(!admin && !active.length ? 'คำร้องของฉัน' : 'ผลการค้นหา') + ' · ' + list.total + ' คำร้อง'}
      >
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
          {admin ? (
            <RequestTable items={list.items} view={view} />
          ) : list.items.length ? (
            <PersonalRequests items={list.items} />
          ) : (
            <div className='personal-empty'>
              <i aria-hidden='true' className={active.length ? 'ri-search-line' : 'ri-inbox-line'} />
              <strong>{active.length ? 'ไม่พบคำร้องที่ตรงกับเงื่อนไข' : 'คุณยังไม่มีคำร้อง'}</strong>
              {active.length ? (
                <Button component={Link} href={path}>
                  แสดงคำร้องทั้งหมดของฉัน
                </Button>
              ) : (
                <Button component={Link} href='/requests/new'>
                  ส่งคำร้องแรก
                </Button>
              )}
            </div>
          )}
          {(admin || list.total > list.size) && (
            <div className='caption-row'>
              <span>
                หน้า {list.page} จาก {Math.max(1, Math.ceil(list.total / list.size))}
              </span>
              <div className='actions'>
                {list.page > 1 && (
                  <Button component={Link} href={path + '?' + query + '&page=' + (list.page - 1) + '#request-results'}>
                    ก่อนหน้า
                  </Button>
                )}
                {list.page * list.size < list.total && (
                  <Button
                    component={Link}
                    href={path + '?' + query + '&page=' + (list.page + 1) + '#request-results'}
                    variant='contained'
                    color='primary'
                  >
                    ถัดไป
                  </Button>
                )}
              </div>
            </div>
          )}
        </div>
      </Panel>
    </div>
  )
}
