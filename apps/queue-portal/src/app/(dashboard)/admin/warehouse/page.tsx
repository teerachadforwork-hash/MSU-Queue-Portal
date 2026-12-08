import { Alert, Button, Chip, Paper, TextField } from '@mui/material'

import { Denied, Header, Panel } from '@/components/portal/Common'
import { getWarehouseHealth, readDataset, WarehouseApiError } from '@/server/warehouseApi'
import { cleanSearch } from '@/server/query'
import type { Search } from '@/server/query'
import { requireUser } from '@/server/auth'

function boundedInteger(value: string | undefined, fallback: number, min: number, max: number) {
  if (!value || !/^\d+$/.test(value)) return fallback
  const parsed = Number(value)

  return Number.isSafeInteger(parsed) && parsed >= min && parsed <= max ? parsed : fallback
}

export default async function WarehousePage({ searchParams }: { searchParams: Promise<Search> }) {
  const user = await requireUser()

  if (user.role !== 'ADMIN') return <Denied />

  const params = cleanSearch(await searchParams)
  const dataset = params.dataset?.trim()
  const limit = boundedInteger(params.limit, 100, 1, 1000)
  const offset = boundedInteger(params.offset, 0, 0, Number.MAX_SAFE_INTEGER)
  let health: Awaited<ReturnType<typeof getWarehouseHealth>> | undefined
  let datasetResult: Record<string, unknown> | undefined
  let healthError: string | undefined
  let datasetError: string | undefined

  try {
    health = await getWarehouseHealth()
  } catch (error) {
    if (!(error instanceof WarehouseApiError)) throw error
    healthError = error.message
  }

  if (dataset) {
    try {
      datasetResult = await readDataset(dataset, limit, offset)
    } catch (error) {
      if (!(error instanceof WarehouseApiError)) throw error
      datasetError = error.message
    }
  }

  return (
    <div className='flow'>
      <Header title='ตรวจสอบการเชื่อมต่อ' section='คลังข้อมูลมหาวิทยาลัย' />
      <Panel title='สถานะ Proposal Warehouse API'>
        {healthError ? (
          <Alert severity='error'>{healthError}</Alert>
        ) : health && Object.keys(health).length ? (
          <div className='tag-row'>
            {Object.entries(health).map(([key, value]) => (
              <Chip key={key} variant='outlined' label={`${key}: ${value}`} />
            ))}
          </div>
        ) : (
          <Alert severity='info'>API เชื่อมต่อได้ แต่ไม่มีข้อมูลสถานะส่งกลับมา</Alert>
        )}
      </Panel>
      <Panel title='เปิดชุดข้อมูล'>
        <form method='get' className='filter-grid'>
          <TextField
            required
            name='dataset'
            label='ชื่อชุดข้อมูล'
            defaultValue={dataset}
            inputProps={{ maxLength: 100 }}
            helperText='ใช้ชื่อชุดข้อมูลที่ได้รับจากผู้ดูแลคลังข้อมูล'
          />
          <TextField
            name='limit'
            label='จำนวนรายการ'
            type='number'
            defaultValue={limit}
            inputProps={{ min: 1, max: 1000 }}
          />
          <TextField
            name='offset'
            label='เริ่มจากรายการที่'
            type='number'
            defaultValue={offset}
            inputProps={{ min: 0 }}
          />
          <div className='actions'>
            <Button type='submit' variant='contained'>
              อ่านข้อมูล
            </Button>
            <Button href='/admin/warehouse' variant='outlined'>
              ล้าง
            </Button>
          </div>
        </form>
      </Panel>
      {datasetError && <Alert severity='error'>{datasetError}</Alert>}
      {datasetResult && (
        <Panel title={`ชุดข้อมูล ${dataset}`}>
          <Paper
            component='pre'
            variant='outlined'
            sx={{
              m: 0,
              p: 2,
              maxHeight: '60vh',
              overflow: 'auto',
              bgcolor: 'background.default',
              color: 'text.primary',
              fontSize: '0.85rem',
              whiteSpace: 'pre-wrap',
              overflowWrap: 'anywhere'
            }}
          >
            {JSON.stringify(datasetResult, null, 2)}
          </Paper>
        </Panel>
      )}
    </div>
  )
}
