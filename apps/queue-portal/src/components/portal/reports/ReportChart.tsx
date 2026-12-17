'use client'

import { useEffect, useId, useRef, useState } from 'react'

import dynamic from 'next/dynamic'
import Link from 'next/link'
import { useRouter } from 'next/navigation'

import {
  Alert,
  Box,
  Button,
  Card,
  Dialog,
  IconButton,
  Pagination,
  Skeleton,
  Stack,
  Tooltip,
  Typography,
  useMediaQuery,
  useTheme
} from '@mui/material'
import { useColorScheme } from '@mui/material/styles'
import type { ApexOptions } from 'apexcharts'
import thaiLocale from 'apexcharts/dist/locales/th.json'

import styles from './reports.module.css'
import type { ChartSpec, ChartRow } from '@/domain/report-charts'
import { numberText, percent, reportLink } from '@/domain/report'
import type { Filters } from '@/domain/report'
import { saveChartImage } from './chart-image'

const Plot = dynamic(() => import('react-apexcharts'), {
  ssr: false,
  loading: () => <Skeleton variant='rounded' height={260} />
})

const escapeHtml = (s: string) =>
  s.replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!)

const shorten = (s: string, n: number) => (s.length > n ? s.slice(0, n - 1) + '…' : s)

export default function ReportChart({ spec, filters }: { spec: ChartSpec; filters: Filters }) {
  const [full, setFull] = useState(false)
  const [page, setPage] = useState(1)
  const [ready, setReady] = useState(false)
  const holder = useRef<HTMLDivElement>(null)
  const drawing = useRef<HTMLDivElement>(null)
  const [exportError, setExportError] = useState('')
  const [saving, setSaving] = useState(false)
  const titleId = useId()
  const router = useRouter()
  const theme = useTheme()
  const { mode, systemMode } = useColorScheme()
  const dark = (mode === 'system' ? systemMode : mode) === 'dark'
  const small = useMediaQuery(theme.breakpoints.down('sm'))

  useEffect(() => {
    if (!holder.current) return

    const observer = new IntersectionObserver(
      entries => {
        if (entries.some(e => e.isIntersecting)) {
          setReady(true)
          observer.disconnect()
        }
      },
      { rootMargin: '350px' }
    )

    observer.observe(holder.current)

    return () => observer.disconnect()
  }, [])
  const horizontal = ['rank', 'stack', 'group'].includes(spec.kind)

  const donut = spec.kind === 'donut',
    radial = spec.kind === 'radialBar',
    box = spec.kind === 'boxPlot'

  const round = donut || radial
  const perPage = horizontal || box ? 10 : spec.kind === 'heatmap' ? 24 : small ? 12 : 36
  const pages = Math.ceil(spec.rows.length / perPage)
  const start = (Math.min(page, pages || 1) - 1) * perPage
  const rows = spec.rows.slice(start, start + perPage)
  const palette = theme.colorSchemes?.[dark ? 'dark' : 'light']?.palette ?? theme.palette

  const tones: Record<string, string> = {
    primary: dark ? palette.primary.light : palette.primary.main,
    info: palette.info.main,
    secondary: palette.secondary.main,
    success: palette.success.main,
    error: palette.error.main,
    warning: palette.warning.main,
    default: dark ? '#a6acb7' : '#737d8b'
  }

  const order = ['primary', 'info', 'warning', 'success', 'secondary', 'default', 'error']
  const color = (key: string | undefined, i: number) => tones[key ?? order[i % order.length]]

  const chartColors = donut
    ? rows.map((r, i) => color(r.color, i))
    : spec.series.map((s, i) => (spec.kind === 'heatmap' ? tones.primary : color(s.color, i)))

  const link = (row: ChartRow, index?: number) =>
    reportLink(
      filters,
      { ...row.filter, ...(index !== undefined ? { ...spec.series[index]?.filter, ...row.points?.[index] } : {}) },
      '#report-results'
    )

  const valueText = (value: number | null) =>
    value === null ? 'ไม่มีข้อมูล' : numberText(value) + (spec.unit ? ' ' + spec.unit : '')

  const countText = (v: number | null) =>
    valueText(v) + (spec.denominator && v !== null ? ' (' + numberText(percent(v, spec.denominator)!) + '%)' : '')

  const type = horizontal || spec.kind === 'column' ? 'bar' : spec.kind
  const labels = rows.map(row => row.label)

  const showDataLabels =
    ['rank', 'column'].includes(spec.kind) ||
    (['area', 'line'].includes(spec.kind) && rows.length <= 12 && spec.series.length === 1)

  const dataLabelColor = dark ? '#f2f1f6' : '#25364b'

  async function download(format: 'png' | 'svg') {
    setExportError('')
    setSaving(true)

    try {
      const svg = drawing.current?.querySelector<SVGSVGElement>('svg.apexcharts-svg')

      if (!svg || !svg.querySelector('.apexcharts-series')) throw new Error('กราฟกำลังโหลด กรุณาลองอีกครั้ง')

      const legend = donut
        ? rows.map((r, i) => ({ label: r.label + ' · ' + countText(r.values[0]), color: chartColors[i] }))
        : spec.series
            .filter(() => !box && spec.kind !== 'heatmap')
            .map((s, i) => ({ label: s.name, color: chartColors[i] }))

      const name = spec.title + (pages > 1 ? ' (' + (start + 1) + '–' + (start + rows.length) + ')' : '')

      await saveChartImage(svg, format, name, legend, dark)
    } catch (error) {
      setExportError(error instanceof Error ? error.message : 'บันทึกภาพไม่สำเร็จ')
    } finally {
      setSaving(false)
    }
  }

  const series: ApexOptions['series'] = round
    ? rows.map(r => r.values[0] ?? 0)
    : box
      ? [{ name: 'ชั่วโมง', data: rows.map(r => ({ x: r.label, y: r.values as number[] })) }]
      : spec.series.map((s, i) => ({ name: escapeHtml(s.name), data: rows.map(r => r.values[i]) }))

  const height = horizontal
    ? Math.max(205, 100 + rows.length * (spec.kind === 'group' ? 60 : 43))
    : spec.kind === 'heatmap'
      ? 320
      : full
        ? 440
        : 300

  const options: ApexOptions = {
    chart: {
      type: type as NonNullable<ApexOptions['chart']>['type'],
      background: 'transparent',
      fontFamily: 'Mornamchi, Tahoma, sans-serif',
      foreColor: dark ? '#d3d7e0' : '#4d5868',
      animations: { enabled: false },
      parentHeightOffset: 0,
      stacked: spec.kind === 'stack',
      zoom: { enabled: false },
      toolbar: {
        show: false,
        tools: {
          download: true,
          selection: false,
          zoom: false,
          zoomin: false,
          zoomout: false,
          pan: false,
          reset: false
        },
        export: { svg: { filename: spec.title }, png: { filename: spec.title } }
      },
      locales: [thaiLocale],
      defaultLocale: 'th',
      events: {
        dataPointSelection: (_event, _chart, point) => {
          const index = round ? (radial ? 0 : point.dataPointIndex) : point.dataPointIndex

          if (rows[index]) {
            setFull(false)
            router.push(link(rows[index], round || box ? 0 : point.seriesIndex))
          }
        }
      }
    },
    theme: { mode: dark ? 'dark' : 'light' },
    colors: chartColors,
    labels: round ? labels.map(escapeHtml) : [],
    grid: { borderColor: dark ? '#505161' : '#e0e5eb', strokeDashArray: 4, padding: { right: horizontal ? 12 : 0 } },
    stroke: { width: ['line', 'area'].includes(spec.kind) ? 3 : spec.kind === 'heatmap' ? 1 : 0, curve: 'straight' },
    markers: { size: ['line', 'area'].includes(spec.kind) ? 4 : 0, hover: { sizeOffset: 2 } },
    fill: { opacity: spec.kind === 'area' ? 0.18 : 1, type: 'solid' },
    dataLabels: {
      enabled: showDataLabels,
      style: { fontSize: '12px', fontWeight: 600, colors: [dataLabelColor] },
      offsetY: ['area', 'line'].includes(spec.kind) ? -14 : 0,
      formatter: v => (spec.kind === 'rank' ? countText(Number(v)) : numberText(Number(v))),
      background: { enabled: false }
    },
    legend: {
      show: !round && spec.series.length > 1 && !box && spec.kind !== 'heatmap',
      position: 'bottom',
      onItemClick: { toggleDataSeries: false },
      onItemHover: { highlightDataSeries: true }
    },
    plotOptions: {
      bar: { horizontal, borderRadius: 3, barHeight: '60%', columnWidth: '48%' },
      pie: {
        donut: {
          size: '72%',
          labels: {
            show: true,
            name: { show: true },
            value: { show: true, offsetY: 5 },
            total: {
              show: true,
              showAlways: true,
              label: 'คำร้องทั้งหมด',
              formatter: () => numberText(spec.denominator ?? 0)
            }
          }
        }
      },
      radialBar: { dataLabels: { name: { show: true }, value: { formatter: v => numberText(v) + '%' } } },
      heatmap: { enableShades: true, shadeIntensity: 0.55 },
      boxPlot: { colors: { upper: tones.info, lower: tones.primary } }
    },
    xaxis: {
      type: 'category',
      categories: labels,
      labels: {
        trim: true,
        hideOverlappingLabels: true,
        rotate: labels.length <= 6 ? 0 : small ? -55 : -35,
        maxHeight: small ? 90 : 110,
        formatter: v => {
          const label = String(v).replace(' (ยังไม่สิ้นเดือน)', ' *')

          return box ? shorten(label, 24) : label
        }
      },
      tooltip: { enabled: false }
    },
    yaxis: {
      labels: {
        maxWidth: small ? 108 : 225,
        formatter:
          horizontal || spec.kind === 'heatmap' ? v => shorten(String(v), small ? 13 : 31) : v => numberText(Number(v))
      }
    },
    tooltip: {
      enabled: true,
      shared: false,
      intersect: true,
      theme: dark ? 'dark' : 'light',
      custom: ({ seriesIndex, dataPointIndex }: { seriesIndex: number; dataPointIndex: number }) => {
        const row = rows[round ? (radial ? 0 : seriesIndex) : dataPointIndex]

        if (!row) return ''
        const i = round ? 0 : seriesIndex

        const details = box
          ? row.values.map((v, j) => escapeHtml(spec.series[j].name) + ' ' + valueText(v)).join('<br/>')
          : escapeHtml(spec.series[i]?.name ?? '') + ' ' + countText(row.values[i])

        return (
          '<div style="padding:8px;max-width:300px;white-space:normal"><strong>' +
          escapeHtml(row.label) +
          '</strong><br/>' +
          details +
          (row.total !== undefined ? '<br/>รวม ' + numberText(row.total) + ' คำร้อง' : '') +
          '</div>'
        )
      }
    }
  }

  const body = (
    <>
      <Stack direction='row' justifyContent='space-between' alignItems='start' gap={1}>
        <Typography component='h3' variant='h6' id={titleId}>
          {spec.title}
        </Typography>
        {!!rows.length && (
          <Tooltip title={full ? 'ปิดมุมมองเต็มจอ' : 'แสดงเต็มจอ'}>
            <IconButton
              size='small'
              aria-label={(full ? 'ปิดมุมมองเต็มจอ ' : 'แสดงเต็มจอ ') + spec.title}
              onClick={() => setFull(!full)}
            >
              <i className={full ? 'ri-fullscreen-exit-line' : 'ri-fullscreen-line'} />
            </IconButton>
          </Tooltip>
        )}
      </Stack>
      {spec.note && (
        <Typography variant='body2' color='text.secondary'>
          {spec.note}
        </Typography>
      )}
      {rows.length ? (
        <>
          <Box ref={drawing} sx={{ minWidth: 0, mt: 2 }} aria-label={spec.title} role='img'>
            {ready || full ? (
              <Plot
                key={[start, dark, small, full].join('-')}
                type={options.chart!.type}
                height={height}
                width='100%'
                options={options}
                series={series}
              />
            ) : (
              <Skeleton variant='rounded' height={height} />
            )}
          </Box>
          {donut && (
            <Stack spacing={1}>
              {rows.map((r, i) => (
                <Link key={i} prefetch={false} href={link(r)} className='report-legend'>
                  <span>
                    <i style={{ backgroundColor: chartColors[i] }} />
                    {r.label}
                  </span>
                  <strong>{countText(r.values[0])}</strong>
                </Link>
              ))}
            </Stack>
          )}
          <Stack direction='row' flexWrap='wrap' gap={1} sx={{ my: 2 }}>
            {(['png', 'svg'] as const).map(format => (
              <Button
                key={format}
                size='small'
                variant='outlined'
                disabled={saving || !ready}
                onClick={() => download(format)}
              >
                บันทึก {format.toUpperCase()}
              </Button>
            ))}
          </Stack>
          {exportError && <Alert severity='error'>{exportError}</Alert>}
          {pages > 1 && (
            <Stack spacing={1} alignItems='center'>
              <Typography variant='caption'>
                {start + 1}–{start + rows.length} จาก {numberText(spec.rows.length)} รายการ
              </Typography>
              <Pagination size='small' count={pages} page={Math.min(page, pages)} onChange={(_, n) => setPage(n)} />
            </Stack>
          )}
          {!donut && (
            <details className='report-values'>
              <summary>ดูตัวเลขและกรองคำร้อง</summary>
              <div className='table-scroll'>
                <table>
                  <thead>
                    <tr>
                      <th>รายการ</th>
                      {spec.series.map((s, i) => (
                        <th key={i}>{s.name}</th>
                      ))}
                      {rows.some(r => r.total !== undefined) && <th>รวม (คำร้อง)</th>}
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map((r, i) => (
                      <tr key={i}>
                        <th scope='row'>
                          {r.filter ? (
                            <Link href={link(r)} prefetch={false}>
                              {r.label}
                            </Link>
                          ) : (
                            r.label
                          )}
                        </th>
                        {r.values.map((v, j) => (
                          <td key={j}>
                            {v === null ? (
                              '—'
                            ) : (
                              <Link href={link(r, j)} prefetch={false}>
                                {countText(v)}
                              </Link>
                            )}
                          </td>
                        ))}
                        {r.total !== undefined && <td>{numberText(r.total)}</td>}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </details>
          )}
        </>
      ) : (
        <Alert severity='info' sx={{ mt: 3 }}>
          {spec.empty ?? 'ไม่มีข้อมูลเพียงพอสำหรับเงื่อนไขที่เลือก'}
        </Alert>
      )}
    </>
  )

  return (
    <Card ref={holder} className={'report-chart ' + styles.chart} variant='outlined'>
      {full ? (
        <Dialog fullScreen open onClose={() => setFull(false)} aria-labelledby={titleId}>
          <Box className={'report-chart ' + styles.chart} sx={{ m: 'auto', width: '100%', maxWidth: 1400 }}>
            {body}
          </Box>
        </Dialog>
      ) : (
        body
      )}
    </Card>
  )
}
