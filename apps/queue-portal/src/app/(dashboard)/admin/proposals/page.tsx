import { Alert, Button, Chip, Table, TableBody, TableCell, TableHead, TableRow, TextField } from '@mui/material'

import { Denied, Header, Panel } from '@/components/portal/Common'
import { WarehouseApiError, searchProposals } from '@/server/warehouseApi'
import { cleanSearch } from '@/server/query'
import type { Search } from '@/server/query'
import { requireUser } from '@/server/auth'

const pageSize = 50

function dateLabel(value: string | null) {
  if (!value) return '—'
  const date = new Date(value)

  return Number.isNaN(date.getTime())
    ? '—'
    : new Intl.DateTimeFormat('th-TH', { dateStyle: 'medium', timeZone: 'Asia/Bangkok' }).format(date)
}

function statusColor(status: string): 'default' | 'success' | 'warning' | 'info' | 'error' {
  switch (status.toLowerCase()) {
    case 'approved':
      return 'success'
    case 'submitted':
    case 'pending':
      return 'warning'
    case 'rejected':
    case 'cancelled':
      return 'error'
    case 'in_progress':
      return 'info'
    default:
      return 'default'
  }
}

function getFilters(params: Record<string, string>) {
  const text = (key: string, maxLength: number) => {
    const value = params[key]?.trim()

    return value && value.length <= maxLength ? value : undefined
  }

  const year = text('budget_year', 4)

  const rawOffset = text('offset', 9)

  return {
    q: text('q', 200),
    status: text('status', 30),
    budget_year: year && /^\d{4}$/.test(year) ? Number(year) : undefined,
    proposal_type: text('proposal_type', 30),
    faculty_id: text('faculty_id', 40),
    limit: pageSize,
    offset: rawOffset && /^\d+$/.test(rawOffset) ? Number(rawOffset) : 0
  }
}

function pageHref(params: Record<string, string>, offset: number) {
  const query = new URLSearchParams()

  for (const key of ['q', 'status', 'budget_year', 'proposal_type', 'faculty_id']) {
    if (params[key]) query.set(key, params[key])
  }

  query.set('offset', String(offset))

  return '/admin/proposals?' + query.toString()
}

export default async function ProposalsPage({ searchParams }: { searchParams: Promise<Search> }) {
  const user = await requireUser()

  if (user.role !== 'ADMIN') return <Denied />

  const params = cleanSearch(await searchParams)
  const filters = getFilters(params)
  let result
  let errorMessage: string | undefined

  try {
    result = await searchProposals(filters)
  } catch (error) {
    if (!(error instanceof WarehouseApiError)) throw error
    errorMessage = error.message
  }

  const offset = result?.offset ?? filters.offset,
    total = result?.total ?? 0

  return (
    <div className='flow'>
      <Header title='คลังข้อเสนอโครงการ' section='คลังข้อมูลมหาวิทยาลัย' />
      {errorMessage && <Alert severity='error'>{errorMessage}</Alert>}
      <Panel title='ค้นหาข้อเสนอโครงการ'>
        <form method='get' className='filter-grid'>
          <TextField name='q' label='ค้นหาชื่อโครงการ' defaultValue={params.q} inputProps={{ maxLength: 200 }} />
          <TextField name='status' label='สถานะ' defaultValue={params.status} inputProps={{ maxLength: 30 }} />
          <TextField
            name='budget_year'
            label='ปีงบประมาณ'
            type='number'
            defaultValue={params.budget_year}
            inputProps={{ min: 2400, max: 3000 }}
          />
          <TextField
            name='proposal_type'
            label='ประเภทข้อเสนอ'
            defaultValue={params.proposal_type}
            inputProps={{ maxLength: 30 }}
          />
          <TextField
            name='faculty_id'
            label='รหัสคณะ'
            defaultValue={params.faculty_id}
            inputProps={{ maxLength: 40 }}
          />
          <div className='actions'>
            <Button type='submit' variant='contained'>
              ค้นหา
            </Button>
            <Button href='/admin/proposals' variant='outlined'>
              ล้างตัวกรอง
            </Button>
          </div>
        </form>
      </Panel>
      {result && (
        <Panel title={`ผลการค้นหา ${total.toLocaleString('th-TH')} รายการ`}>
          {result.items.length ? (
            <>
              <div className='table-scroll'>
                <Table size='small' aria-label='ผลการค้นหาข้อเสนอโครงการ'>
                  <TableHead>
                    <TableRow>
                      <TableCell>รหัส / ชื่อโครงการ</TableCell>
                      <TableCell>หน่วยงาน</TableCell>
                      <TableCell>ปีงบประมาณ</TableCell>
                      <TableCell>ประเภท</TableCell>
                      <TableCell>สถานะ</TableCell>
                      <TableCell>อัปเดตล่าสุด</TableCell>
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {result.items.map(proposal => (
                      <TableRow key={proposal.id} hover>
                        <TableCell>
                          <strong>{proposal.proposal_code || `#${proposal.id}`}</strong>
                          <div>{proposal.project_name}</div>
                        </TableCell>
                        <TableCell>
                          {proposal.responsible_unit || '—'}
                          {proposal.faculty_name && <div className='subtle'>{proposal.faculty_name}</div>}
                        </TableCell>
                        <TableCell>{proposal.budget_year ?? '—'}</TableCell>
                        <TableCell>{proposal.proposal_type || '—'}</TableCell>
                        <TableCell>
                          <Chip size='small' variant='outlined' color={statusColor(proposal.status)} label={proposal.status} />
                        </TableCell>
                        <TableCell>{dateLabel(proposal.updated_at || proposal.created_at)}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
              <div className='actions' aria-label='เปลี่ยนหน้าผลการค้นหา'>
                <Button
                  href={pageHref(params, Math.max(0, offset - pageSize))}
                  disabled={offset <= 0}
                  variant='outlined'
                >
                  ก่อนหน้า
                </Button>
                <span className='subtle'>
                  {offset + 1}–{Math.min(offset + result.items.length, total)} จาก {total.toLocaleString('th-TH')}
                </span>
                <Button
                  href={pageHref(params, offset + pageSize)}
                  disabled={offset + result.items.length >= total}
                  variant='contained'
                  color='primary'
                >
                  ถัดไป
                </Button>
              </div>
            </>
          ) : (
            <Alert severity='info'>ไม่พบข้อเสนอโครงการที่ตรงกับเงื่อนไข</Alert>
          )}
        </Panel>
      )}
    </div>
  )
}
