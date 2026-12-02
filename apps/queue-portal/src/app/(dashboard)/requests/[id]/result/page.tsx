import { notFound } from 'next/navigation'

import { Alert, Button } from '@mui/material'

import { Header, Panel, Meta } from '@/components/portal/Common'
import { requireUser } from '@/server/auth'
import { one } from '@/server/query'
import { priorities, statuses } from '@/domain/model'

export default async function Result({ params }: { params: Promise<{ id: string }> }) {
  const p = await requireUser(),
    r = await one(p, 'personal', (await params).id)

  if (!r) notFound()
  
return (
    <div className='flow'>
      <Header title='ผลการส่งคำร้อง' section='พื้นที่ส่วนบุคคล' />
      <Alert severity='success'>ระบบได้รับคำร้อง {r.id} แล้ว</Alert>
      <Panel title={r.subject}>
        <Meta
          values={{
            หมายเลขคำร้อง: r.id,
            ระบบสารสนเทศ: r.service,
            ความสำคัญ: priorities[r.priority],
            ลำดับคิว: r.position,
            สถานะ: statuses[r.status]
          }}
        />
      </Panel>
      <div>
        <Button variant='contained' href={'/requests/' + r.id}>
          ติดตามคำร้องนี้
        </Button>
      </div>
    </div>
  )
}
