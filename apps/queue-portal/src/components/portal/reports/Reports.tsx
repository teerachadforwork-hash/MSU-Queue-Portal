import { Alert, Box, Card, CardActionArea, Grid, Stack, Typography } from '@mui/material'

import { ReportLink as Link } from './FilterForm'
import { statuses } from '@/domain/model'
import type { Person, Status } from '@/domain/model'
import { numberText, percent, reportLink } from '@/domain/report'
import type { Filters } from '@/domain/report'
import { buildReportCharts } from '@/domain/report-charts'
import { loadReport } from '@/server/reports'
import ModeDropdown from '@/components/layout/shared/ModeDropdown'
import { Header, Feedback } from '../Common'
import ReportFilters, { choicesForReport } from './ReportFilters'
import ReportChart from './ReportChart'
import ReportTable from './ReportTable'
import styles from './reports.module.css'

interface Metric {
  label: string
  value: number | null
  icon: string
  change: Filters
  unit?: string
  note?: string
}

function Metrics({ items, params }: { items: Metric[]; params: Filters }) {
  return (
    <Grid container spacing={3}>
      {items.map(m => (
        <Grid key={m.label} size={{ xs: 6, md: 4, lg: 3 }}>
          <Card variant='outlined' sx={{ height: '100%' }}>
            <CardActionArea
              component={Link}
              prefetch={false}
              href={reportLink(params, m.change, '#report-results')}
              disabled={m.value === null || (m.value === 0 && Boolean(Object.keys(m.change).length))}
              sx={{ height: '100%', display: 'flex', alignItems: 'stretch', flexDirection: 'column', p: 4 }}
            >
              <Stack direction='row' alignItems='start' justifyContent='space-between' gap={1}>
                <Typography variant='body2' color='text.secondary'>
                  {m.label}
                </Typography>
                <i aria-hidden className={'ri-' + m.icon + '-line'} />
              </Stack>
              <Typography variant='h4' component='strong' sx={{ mt: 2, fontVariantNumeric: 'tabular-nums' }}>
                {m.value === null ? '—' : numberText(m.value)}
                {m.unit && ' ' + m.unit}
              </Typography>
              {(m.note || m.value === null) && (
                <Typography variant='caption' color='text.secondary'>
                  {m.value === null ? 'ไม่มีข้อมูลเพียงพอ' : m.note}
                </Typography>
              )}
            </CardActionArea>
          </Card>
        </Grid>
      ))}
    </Grid>
  )
}

export default async function Reports({ person, query }: { person: Person; query: Filters }) {
  const { data, list, choices, presets } = await loadReport(person, query)
  const params = { ...query }

  delete params.page
  delete params.error
  delete params.saved
  const options = choicesForReport(choices)
  const counts = new Map(data.groups.status.map(r => [r.id, r.n]))
  const n = (s: Status) => counts.get(s) ?? 0

  const icons: Record<Status, string> = {
    PENDING: 'time',
    ACCEPTED: 'inbox',
    IN_PROGRESS: 'loader',
    COMPLETED: 'checkbox-circle',
    CANCELLED: 'close-circle',
    OUT_OF_SCOPE: 'corner-up-left'
  }

  const kpis: Metric[] = [
    { label: 'คำร้องทั้งหมด', value: data.total, change: {}, icon: 'file-list-3' },
    ...Object.entries(statuses).map(([id, label]) => ({
      label,
      value: n(id as Status),
      change: { status: id },
      icon: icons[id as Status]
    })),
    {
      label: 'เกินกำหนด SLA',
      value: data.groups.sla.find(r => r.id === 'OVERDUE')?.n ?? 0,
      change: { sla: 'OVERDUE' },
      icon: 'alarm-warning'
    },
    {
      label: 'อัตราดำเนินการเสร็จสิ้น',
      value: percent(n('COMPLETED'), data.total),
      change: { status: 'COMPLETED' },
      icon: 'percent',
      unit: '%',
      note: 'เสร็จสิ้น ÷ คำร้องทั้งหมด'
    }
  ]

  const performance: Metric[] = [
    {
      label: 'เวลาตอบรับเฉลี่ย',
      value: data.response,
      unit: 'ชม.',
      change: { metric: 'responded' },
      icon: 'timer',
      note: 'ตั้งแต่ส่งคำร้องถึงรับเรื่อง'
    },
    {
      label: 'เวลาดำเนินการเฉลี่ย',
      value: data.resolution,
      unit: 'ชม.',
      change: { metric: 'resolved' },
      icon: 'time',
      note: 'ตั้งแต่รับเรื่องถึงเสร็จสิ้น'
    },
    {
      label: 'มัธยฐานเวลาดำเนินการ',
      value: data.median,
      unit: 'ชม.',
      change: { metric: 'resolved' },
      icon: 'bar-chart',
      note: 'เฉพาะคำร้องที่เสร็จสิ้น'
    },
    {
      label: 'คำร้องคงค้าง',
      value: n('PENDING') + n('ACCEPTED') + n('IN_PROGRESS'),
      change: { metric: 'backlog' },
      icon: 'folder-open',
      note: 'รอดำเนินการ รับเรื่องแล้ว และกำลังดำเนินการ'
    }
  ]

  const sections = buildReportCharts(data, params)

  const items = list.items.map(
    ({
      id,
      subject,
      entered,
      service,
      category,
      faculty_name,
      department_name,
      staff,
      priority,
      position,
      status,
      sla
    }) => ({
      id,
      subject,
      entered,
      service,
      category,
      faculty_name,
      department_name,
      staff,
      priority,
      position,
      status,
      sla
    })
  )

  
return (
    <div className={styles.report + ' flow'}>
      <Header title='สถิติและรายงาน' section='พื้นที่เจ้าหน้าที่'>
        <ModeDropdown />
      </Header>
      <Feedback params={query} />
      <ReportFilters params={params} choices={options} presets={presets} total={data.total} />
      <Stack spacing={3} component='section'>
        <Typography variant='h5' component='h2'>
          ภาพรวมคำร้อง
        </Typography>
        <Metrics items={kpis} params={params} />
      </Stack>
      {!data.total && <Alert severity='info'>ไม่พบคำร้องที่ตรงกับเงื่อนไข</Alert>}
      {sections.map((section, index) => (
        <Stack key={section.title} spacing={3} component='section'>
          <Typography component='h2' variant='h5'>
            {section.title}
          </Typography>
          {index === sections.length - 1 && <Metrics items={performance} params={params} />}
          <Grid container spacing={4}>
            {section.charts.map(spec => (
              <Grid key={spec.title} size={{ xs: 12, lg: spec.width ?? 6 }} sx={{ minWidth: 0 }}>
                <ReportChart key={new URLSearchParams(params).toString()} spec={spec} filters={params} />
              </Grid>
            ))}
          </Grid>
        </Stack>
      ))}
      <Box>
        <ReportTable
          items={items}
          page={list.page}
          total={list.total}
          size={list.size}
          choices={options}
          params={params}
        />
      </Box>
    </div>
  )
}
