import { Alert, Button, Chip, Table, TableBody, TableCell, TableHead, TableRow, TextField } from '@mui/material'

import { Denied, Header, Panel } from '@/components/portal/Common'
import { requireUser } from '@/server/auth'
import { searchDepartments, WarehouseApiError } from '@/server/warehouseApi'
import { cleanSearch } from '@/server/query'
import type { Search } from '@/server/query'

const pageSize = 50

function getFilters(params: Record<string, string>) {
  const text = (key: string, maxLength: number) => {
    const value = params[key]?.trim()

    return value && value.length <= maxLength ? value : undefined
  }

  const rawOffset = text('offset', 9)

  return {
    q: text('q', 200),
    department_id: text('department_id', 40),
    faculty_id: text('faculty_id', 40),
    limit: pageSize,
    offset: rawOffset && /^\d+$/.test(rawOffset) ? Number(rawOffset) : 0
  }
}

function pageHref(params: Record<string, string>, offset: number) {
  const query = new URLSearchParams()

  for (const key of ['q', 'department_id', 'faculty_id']) {
    if (params[key]) query.set(key, params[key])
  }

  query.set('offset', String(offset))

  return '/admin/departments?' + query.toString()
}

export default async function DepartmentsPage({ searchParams }: { searchParams: Promise<Search> }) {
  const user = await requireUser()

  if (user.role !== 'ADMIN') return <Denied />

  const params = cleanSearch(await searchParams)
  const filters = getFilters(params)
  let result
  let errorMessage: string | undefined

  try {
    result = await searchDepartments(filters)
  } catch (error) {
    if (!(error instanceof WarehouseApiError)) throw error
    errorMessage = error.message
  }

  const offset = result?.offset ?? filters.offset,
    total = result?.total ?? 0

  return (
    <div className='flow'>
      <Header title='ค้นหาหน่วยงาน' section='คลังข้อมูลมหาวิทยาลัย' />
      {errorMessage && <Alert severity='error'>{errorMessage}</Alert>}
      <Panel title='ค้นหาด้วยชื่อหรือรหัส'>
        <form method='get' className='filter-grid'>
          <TextField name='q' label='ชื่อหน่วยงาน' defaultValue={params.q} inputProps={{ maxLength: 200 }} />
          <TextField
            name='department_id'
            label='รหัสหน่วยงาน'
            defaultValue={params.department_id}
            inputProps={{ maxLength: 40 }}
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
            <Button href='/admin/departments' variant='outlined'>
              ล้างตัวกรอง
            </Button>
          </div>
        </form>
      </Panel>
      {result && (
        <Panel title={`ผลการค้นหา ${total.toLocaleString('th-TH')} หน่วยงาน`}>
          {result.items.length ? (
            <>
              <div className='table-scroll'>
                <Table size='small' aria-label='ข้อมูลหน่วยงานจาก Proposal Warehouse API'>
                  <TableHead>
                    <TableRow>
                      <TableCell>ชื่อหน่วยงาน</TableCell>
                      <TableCell>รหัสหน่วยงาน</TableCell>
                      <TableCell>รหัสคณะ</TableCell>
                      <TableCell>ชื่อภาษาอังกฤษ</TableCell>
                      <TableCell>สถานะ</TableCell>
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {result.items.map(department => (
                      <TableRow key={department.departmentid} hover>
                        <TableCell>{department.departmentname}</TableCell>
                        <TableCell>{department.departmentid}</TableCell>
                        <TableCell>{department.facultyid}</TableCell>
                        <TableCell>{department.departmentnameeng || '—'}</TableCell>
                        <TableCell>
                          <Chip
                            size='small'
                            variant='outlined'
                            color={department.departmentstatus === 1 ? 'success' : 'default'}
                            label={department.departmentstatus === 1 ? 'ใช้งาน' : 'ไม่ใช้งาน'}
                          />
                        </TableCell>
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
            <Alert severity='info'>ไม่พบหน่วยงานที่ตรงกับเงื่อนไข</Alert>
          )}
        </Panel>
      )}
    </div>
  )
}
