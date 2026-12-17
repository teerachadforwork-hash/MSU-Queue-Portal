import type { ReactNode } from 'react'

import Link from 'next/link'

import { Alert, Button, Card, Chip, Table, TableBody, TableCell, TableHead, TableRow } from '@mui/material'

import { statuses, priorities, thaiDate } from '@/domain/model'
import { statusColors } from '@/domain/report'
import type { Status, Ticket, Person } from '@/domain/model'
import type { Params, View } from '@/server/query'
import ClickableRequestRow from './ClickableRequestRow'

export const options = (o: Record<string, string>) => Object.entries(o).map(([id, name]) => ({ id, name }))

export function Header({ title, section, children }: { title: string; section: string; children?: ReactNode }) {
  return (
    <header className='caption-row'>
      <div>
        <div className='eyebrow'>
          <i aria-hidden='true' className='ri-layout-grid-line' /> {section}
        </div>
        <h1 className='page-title'>{title}</h1>
      </div>
      {children && <div className='actions'>{children}</div>}
    </header>
  )
}

export function Feedback({ params }: { params: Params }) {
  return params.error ? (
    <Alert severity='error'>{params.error}</Alert>
  ) : params.saved ? (
    <Alert severity='success'>บันทึกข้อมูลแล้ว</Alert>
  ) : null
}

export function Denied() {
  return (
    <Alert severity='warning'>
      บัญชีนี้ไม่มีสิทธิ์เข้าถึงหน้านี้{' '}
      <Link className='text-link' href='/home'>
        กลับหน้าหลัก
      </Link>
    </Alert>
  )
}

export function Panel({ id, title, children }: { id?: string; title: string; children: ReactNode }) {
  return (
    <Card id={id} className='panel'>
      <h2 className='section-title'>{title}</h2>
      {children}
    </Card>
  )
}

export function Meta({ values }: { values: Record<string, ReactNode> }) {
  return (
    <dl className='meta-grid'>
      {Object.entries(values).map(([k, v]) => (
        <div key={k}>
          <dt>{k}</dt>
          <dd>{v ?? '—'}</dd>
        </div>
      ))}
    </dl>
  )
}

export function Profile({ p }: { p: Person }) {
  return (
    <Meta
      values={{
        รหัสพนักงาน: p.id,
        'ชื่อ–นามสกุล': p.name,
        สังกัด: p.department_name,
        'คณะ / วิทยาลัย': p.faculty_name,
        อีเมล: p.email,
        เบอร์โทรศัพท์: p.phone
      }}
    />
  )
}

export function StatusChip({ status }: { status: Status }) {
  const color = status === 'CANCELLED' ? 'secondary' : statusColors[status]

  return (
    <Chip
      size='small'
      className='status-chip'
      label={statuses[status]}
      sx={{
        '--status-color': `var(--mui-palette-${color}-main)`,
        '--status-tint': `var(--mui-palette-${color}-lightOpacity)`
      }}
    />
  )
}

export function RequestTable({ items, view }: { items: Ticket[]; view: View }) {
  const columns = [
    'หมายเลข / หัวข้อคำร้อง',
    'ระบบสารสนเทศ',
    'วันที่แจ้ง',
    ...(view === 'admin' ? ['ความสำคัญ'] : []),
    'คิวจริง',
    'สถานะ'
  ]

  return items.length ? (
    <div className='table-scroll request-table'>
      <Table size='small' role='table' aria-label='รายการคำร้อง'>
        <TableHead role='rowgroup'>
          <TableRow role='row'>
            {columns.map(k => (
              <TableCell key={k} scope='col' role='columnheader'>
                {k}
              </TableCell>
            ))}
          </TableRow>
        </TableHead>
        <TableBody role='rowgroup'>
          {items.map(r => (
            <ClickableRequestRow key={r.id} id={r.id} href={(view === 'admin' ? '/admin' : '') + '/requests/' + r.id}>
              <TableCell role='cell' className='request-title'>
                <Link className='ticket-ref' href={(view === 'admin' ? '/admin' : '') + '/requests/' + r.id}>
                  {r.id}
                  <span className='sr-only'>{' ' + r.subject}</span>
                </Link>
                <div>{r.subject}</div>
              </TableCell>
              <TableCell role='cell'>
                <span className='cell-label' aria-hidden='true'>
                  ระบบสารสนเทศ
                </span>
                {r.service}
              </TableCell>
              <TableCell role='cell'>
                <span className='cell-label' aria-hidden='true'>
                  วันที่แจ้ง
                </span>
                {thaiDate(r.entered)}
              </TableCell>
              {view === 'admin' && (
                <TableCell role='cell'>
                  <span className='cell-label' aria-hidden='true'>
                    ความสำคัญ
                  </span>
                  {priorities[r.priority]}
                </TableCell>
              )}
              <TableCell role='cell'>
                <span className='cell-label' aria-hidden='true'>
                  คิวจริง
                </span>
                {r.position ?? '—'}
              </TableCell>
              <TableCell role='cell' className='request-status'>
                <StatusChip status={r.status} />
              </TableCell>
            </ClickableRequestRow>
          ))}
        </TableBody>
      </Table>
    </div>
  ) : (
    <Alert severity='info'>ไม่พบคำร้องที่ตรงกับเงื่อนไข</Alert>
  )
}

export function Submit({ label = 'บันทึก', disabled = false }: { label?: string; disabled?: boolean }) {
  return (
    <div>
      <Button type='submit' disabled={disabled} variant='contained'>
        {label}
      </Button>
    </div>
  )
}
