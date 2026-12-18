'use client'
import { useState } from 'react'

import Link from 'next/link'
import { useRouter } from 'next/navigation'

import {
  Alert,
  Button,
  Card,
  Checkbox,
  FormControlLabel,
  Stack,
  Table,
  TableBody,
  TableHead,
  TableCell,
  TableRow,
  TableSortLabel,
  TextField,
  Typography
} from '@mui/material'

import { priorities, thaiDate, tracking } from '@/domain/model'
import type { Ticket } from '@/domain/model'
import { numberText, reportLink } from '@/domain/report'
import type { Filters } from '@/domain/report'
import type { Choices } from '@/server/reports'
import { Select } from '../Forms'
import { StatusChip } from '../Common'
import ClickableRequestRow from '../ClickableRequestRow'
import FilterForm from './FilterForm'

const columns = {
  id: 'หมายเลขคำร้อง',
  subject: 'หัวข้อ',
  entered: 'วันที่แจ้ง',
  service: 'ระบบสารสนเทศ',
  category: 'ประเภทคำร้อง',
  category_group: 'กลุ่มประเภทคำร้อง',
  faculty: 'คณะ',
  department: 'หน่วยงาน',
  staff: 'ผู้รับผิดชอบ',
  priority: 'ความสำคัญ',
  position: 'คิวจริง',
  status: 'สถานะคำร้อง',
  sla: 'สถานะ SLA'
}

type Column = keyof typeof columns
export type TableTicket = Pick<
  Ticket,
  | 'id'
  | 'subject'
  | 'entered'
  | 'service'
  | 'category'
  | 'category_group_name'
  | 'faculty_name'
  | 'department_name'
  | 'staff'
  | 'priority'
  | 'position'
  | 'status'
  | 'sla'
>
const all = Object.keys(columns) as Column[]
const tableAnchor = '#report-results'

export default function ReportTable({
  items,
  page,
  size,
  total,
  params,
  choices
}: {
  items: TableTicket[]
  page: number
  size: number
  total: number
  params: Filters
  choices: Choices
}) {
  const [visible, setVisible] = useState<Column[]>([
    'id',
    'subject',
    'entered',
    'service',
    'priority',
    'position',
    'status',
    'sla'
  ])

  const router = useRouter()
  const shown = all.filter(c => visible.includes(c))
  const query = new URLSearchParams(params)

  query.set('area', 'reports')

  const activeSort =
    params.sort === 'oldest' ? 'entered.asc' : !params.sort || params.sort === 'newest' ? 'entered.desc' : params.sort

  function cell(r: TableTicket, c: Column) {
    switch (c) {
      case 'id':
        return (
          <Link className='report-detail' href={'/admin/requests/' + encodeURIComponent(r.id)} prefetch={false}>
            {r.id}
          </Link>
        )
      case 'entered':
        return thaiDate(r.entered)
      case 'category_group':
        return r.category_group_name
      case 'faculty':
        return r.faculty_name
      case 'department':
        return r.department_name
      case 'priority':
        return priorities[r.priority]
      case 'status':
        return <StatusChip status={r.status} />
      case 'sla':
        return tracking[r.sla]
      default:
        return r[c] ?? '—'
    }
  }

  
return (
    <Card component='section' className='panel flow' variant='outlined' id='report-results'>
      <div className='caption-row'>
        <div>
          <Typography component='h2' variant='h5'>
            ผลการค้นหาคำร้อง
          </Typography>
          <Typography color='text.secondary' role='status'>
            {numberText(total)} คำร้อง
          </Typography>
        </div>
        <div className='actions'>
          {['csv', 'xlsx', 'pdf', 'print'].map(format => (
            <Button key={format} size='small' variant='outlined' href={'/api/export/' + format + '?' + query}>
              {{ csv: 'CSV', xlsx: 'Excel', pdf: 'PDF', print: 'พิมพ์รายงาน' }[format]}
            </Button>
          ))}
        </div>
      </div>
      <FilterForm key={new URLSearchParams(params).toString()} anchor={tableAnchor}>
        {Object.entries(params)
          .filter(([k]) => !['page', 'q', 'size', 'sort'].includes(k))
          .map(([key, value]) => (
            <input key={key} name={key} type='hidden' value={value} />
          ))}
        <div className='filter-grid'>
          <TextField
            label='ค้นหาในตาราง'
            size='small'
            name='q'
            defaultValue={params.q ?? ''}
            slotProps={{ htmlInput: { maxLength: 240 } }}
          />
          <Select
            name='sort'
            label='เรียงรายการ'
            value={params.sort ?? 'newest'}
            options={[
              { id: 'newest', name: 'วันที่แจ้งล่าสุด' },
              { id: 'oldest', name: 'วันที่แจ้งเก่าสุด' },
              { id: 'queue', name: 'ลำดับคิวจริง' },
              { id: 'priority', name: 'ความสำคัญ' },
              { id: 'wait', name: 'ระยะเวลารอ' },
              ...(params.sort?.includes('.')
                ? [
                    {
                      id: params.sort,
                      name:
                        columns[params.sort.split('.')[0] as Column] +
                        ' · ' +
                        (params.sort.endsWith('asc') ? 'น้อยไปมาก' : 'มากไปน้อย')
                    }
                  ]
                : [])
            ]}
          />
          <Select
            name='size'
            label='จำนวนแถวต่อหน้า'
            options={[10, 25, 50, 100].map(n => ({ id: String(n), name: String(n) }))}
            value={String(size)}
          />
        </div>
      </FilterForm>
      <details>
        <summary>เลือกคอลัมน์ที่แสดง</summary>
        <div className='actions'>
          {all.map(c => (
            <FormControlLabel
              key={c}
              label={columns[c]}
              control={
                <Checkbox
                  size='small'
                  disabled={c === 'id'}
                  checked={visible.includes(c)}
                  onChange={(_, checked) => setVisible(old => (checked ? [...old, c] : old.filter(k => k !== c)))}
                />
              }
            />
          ))}
        </div>
      </details>
      <div className='table-scroll'>
        <Table size='small' aria-label='ผลการค้นหาคำร้อง'>
          <TableHead>
            <TableRow>
              {shown.map(c => {
                const current = activeSort.startsWith(c + '.'),
                  desc = current && activeSort.endsWith('desc')

                
return (
                  <TableCell key={c} sortDirection={current ? (desc ? 'desc' : 'asc') : false}>
                    <TableSortLabel
                      active={current}
                      direction={desc ? 'desc' : 'asc'}
                      onClick={() =>
                        router.push(
                          reportLink(params, { sort: c + '.' + (current && !desc ? 'desc' : 'asc') }, tableAnchor),
                          { scroll: false }
                        )
                      }
                    >
                      {columns[c]}
                    </TableSortLabel>
                    {choices[c] && (
                      <select
                        key={params[c] ?? ''}
                        aria-label={'กรองคอลัมน์ ' + columns[c]}
                        className='report-col-filter'
                        value={params[c] ?? ''}
                        onChange={e =>
                          router.push(reportLink(params, { [c]: e.target.value }, tableAnchor), { scroll: false })
                        }
                      >
                        <option value=''>ทั้งหมด</option>
                        {choices[c].map(o => (
                          <option key={o.id} value={o.id}>
                            {o.name}
                          </option>
                        ))}
                      </select>
                    )}
                  </TableCell>
                )
              })}
            </TableRow>
          </TableHead>
          <TableBody>
            {items.map(r => (
              <ClickableRequestRow key={r.id} id={r.id} href={'/admin/requests/' + r.id}>
                {shown.map(c => (
                  <TableCell key={c}>{cell(r, c)}</TableCell>
                ))}
              </ClickableRequestRow>
            ))}
          </TableBody>
        </Table>
      </div>
      {!total && <Alert severity='info'>ไม่พบคำร้องที่ตรงกับเงื่อนไข</Alert>}
      <Stack direction='row' flexWrap='wrap' justifyContent='space-between' alignItems='center' gap={1}>
        <Typography variant='body2'>
          หน้า {page} จาก {Math.max(1, Math.ceil(total / size))}
        </Typography>
        <div className='actions'>
          {page > 1 && (
            <Button
              component={Link}
              prefetch={false}
              href={reportLink(params, { page: String(page - 1) }, tableAnchor)}
            >
              ก่อนหน้า
            </Button>
          )}
          {page * size < total && (
            <Button
              component={Link}
              prefetch={false}
              href={reportLink(params, { page: String(page + 1) }, tableAnchor)}
              variant='contained'
              color='primary'
            >
              ถัดไป
            </Button>
          )}
        </div>
      </Stack>
    </Card>
  )
}
