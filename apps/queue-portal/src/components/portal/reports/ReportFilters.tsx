import { Button, Card, Chip, Stack, TextField, Typography } from '@mui/material'

import FilterForm, { ReportLink as Link } from './FilterForm'
import { priorities, statuses, tracking } from '@/domain/model'
import { reportFields, metricLabels, monthText, weekdayNames, reportLink, numberText } from '@/domain/report'
import { fields } from '@/server/query'
import type { Params } from '@/server/query'
import type { Choices } from '@/server/reports'
import { options } from '../Common'
import { PostForm, Select } from '../Forms'

const primary = ['q', 'year', 'quarter', 'month', 'start', 'end']
const dimensions = ['faculty', 'department', 'service', 'category_group', 'category', 'priority', 'status', 'staff', 'sla']

const quarters = ['ต.ค.–ธ.ค.', 'ม.ค.–มี.ค.', 'เม.ย.–มิ.ย.', 'ก.ค.–ก.ย.'].map((text, i) => ({
  id: String(i + 1),
  name: 'Q' + (i + 1) + ' · ' + text
}))

const months = Array.from({ length: 12 }, (_, i) => ({
  id: String(i + 1),
  name: new Intl.DateTimeFormat('th-TH', { month: 'long', timeZone: 'UTC' }).format(new Date(Date.UTC(2000, i, 1)))
}))

export function choicesForReport(choices: Choices) {
  return {
    ...choices,
    priority: options(priorities),
    status: options(statuses),
    sla: options(tracking),
    follow: options(tracking),
    carry: [{ id: 'yes', name: 'เฉพาะงานข้ามปี' }],
    quarter: quarters,
    month: months
  } as Choices
}

export default function ReportFilters({
  params,
  choices,
  presets,
  total
}: {
  params: Params
  choices: Choices
  presets: { name: string; filters: string }[]
  total: number
}) {
  const query = new URLSearchParams(params).toString()
  const extra = Object.keys(fields).filter(key => !primary.includes(key) && !dimensions.includes(key))

  const names: Record<string, string> = {
    ...Object.fromEntries(Object.entries(fields).map(([k, [label]]) => [k, label])),
    ...reportFields
  }

  const active = Object.keys(names).filter(k => params[k])

  function label(key: string) {
    const id = params[key]

    if (key === 'weekday') return weekdayNames[Number(id) - 1] ?? id
    if (key === 'metric') return metricLabels[id] ?? id
    if (['period', 'closedMonth', 'through'].includes(key) && /^\d{4}-(0[1-9]|1[0-2])$/.test(id)) return monthText(id)
    
return choices[key]?.find(c => c.id === id)?.name ?? id
  }

  function control(key: string) {
    const [name, , type] = fields[key]

    if (choices[key] && key !== 'year')
      return (
        <Select
          key={key}
          name={key}
          value={params[key]}
          label={key === 'month' ? 'เดือน' : name}
          options={choices[key]}
        />
      )
    
return (
      <TextField
        key={key}
        fullWidth
        name={key}
        label={name}
        size='small'
        type={type}
        defaultValue={params[key] ?? ''}
        slotProps={{
          inputLabel: { shrink: true },
          htmlInput: {
            min: key === 'end' ? params.start : type === 'number' ? 0 : undefined,
            max: key === 'start' ? params.end : undefined,
            list: key === 'year' ? 'report-fiscal-years' : undefined,
            maxLength: 240
          }
        }}
      />
    )
  }

  
return (
    <Card variant='outlined' className='panel flow'>
      <Stack direction='row' alignItems='center' justifyContent='space-between' flexWrap='wrap' gap={1}>
        <Typography variant='h6' component='h2'>
          ตัวกรองรายงาน
        </Typography>
        <Typography variant='body2' color='text.secondary' role='status'>
          ตรงกับเงื่อนไข {numberText(total)} คำร้อง
        </Typography>
      </Stack>
      <FilterForm key={query}>
        <div className='filter-grid'>{primary.map(control)}</div>
        <datalist id='report-fiscal-years'>
          {choices.year.map(c => (
            <option key={c.id} value={c.id} />
          ))}
        </datalist>
        <details open={dimensions.some(k => params[k]) || undefined}>
          <summary>องค์กร ผู้รับผิดชอบ และสถานะ</summary>
          <div className='filter-grid'>{dimensions.map(control)}</div>
        </details>
        <details open={extra.some(k => params[k]) || undefined}>
          <summary>ตัวกรองขั้นสูง</summary>
          <div className='filter-grid'>{extra.map(control)}</div>
        </details>
        {[...Object.keys(reportFields), 'sort', 'size']
          .filter(k => params[k])
          .map(k => (
            <input key={k} name={k} type='hidden' value={params[k]} />
          ))}
        <div className='actions'>
          <Button type='submit' variant='contained'>
            แสดงรายงาน
          </Button>
          <Button component={Link} href='/admin/reports' prefetch={false}>
            ล้างตัวกรอง
          </Button>
        </div>
      </FilterForm>
      {active.length > 0 && (
        <div className='tag-row'>
          {active.map(k => (
            <Chip
              key={k}
              clickable
              component={Link}
              href={reportLink(params, { [k]: '' })}
              aria-label={'ยกเลิกตัวกรอง ' + names[k] + ' ' + label(k)}
              label={names[k] + ' · ' + label(k) + ' ×'}
            />
          ))}
        </div>
      )}
      <details>
        <summary>ชุดตัวกรองที่บันทึก</summary>
        <Stack gap={2}>
          {presets.map(p => (
            <Link key={p.name} href={'/admin/reports?' + p.filters} prefetch={false}>
              {p.name}
            </Link>
          ))}
          <PostForm
            className='actions'
            action='preset'
            back='/admin/reports'
            hidden={{ area: 'reports', filters: query }}
          >
            <TextField size='small' name='name' label='ชื่อชุดตัวกรอง' required />
            <Button type='submit'>บันทึกชุดปัจจุบัน</Button>
          </PostForm>
        </Stack>
      </details>
    </Card>
  )
}
