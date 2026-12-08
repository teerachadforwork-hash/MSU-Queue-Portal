import Link from 'next/link'

import { thaiDate } from '@/domain/model'
import type { Ticket } from '@/domain/model'
import { StatusChip } from './Common'

function requestUpdate(r: Ticket) {
  switch (r.status) {
    case 'PENDING':
      return r.position == null ? 'รอเจ้าหน้าที่รับเรื่อง' : 'ลำดับคิว ' + r.position.toLocaleString('th-TH')
    case 'ACCEPTED':
    case 'IN_PROGRESS':
      return 'เป้าหมายแล้วเสร็จ ' + thaiDate(r.deadline)
    case 'COMPLETED':
      return r.acknowledged ? 'ยืนยันรับผลแล้ว' : 'ดูผลและยืนยันรับผล'
    case 'OUT_OF_SCOPE':
      return 'ดูเหตุผลการส่งคืน'
    case 'CANCELLED':
      return 'ดูรายละเอียดการยกเลิก'
  }
}

export function PersonalRequests({ items }: { items: Ticket[] }) {
  return (
    <ul className='personal-requests' aria-label='รายการคำร้องของฉัน'>
      {items.map(r => (
        <li key={r.id}>
          <Link href={'/requests/' + r.id} className='personal-request'>
            <div className='personal-request-info'>
              <span className='ticket-ref'>{r.id}</span>
              <strong>{r.subject}</strong>
              <span className='subtle'>
                {r.service} · แจ้งเมื่อ {thaiDate(r.entered)}
              </span>
            </div>
            <div className='personal-request-update'>
              <StatusChip status={r.status} />
              <span>{requestUpdate(r)}</span>
            </div>
            <i className='ri-arrow-right-s-line' aria-hidden='true' />
          </Link>
        </li>
      ))}
    </ul>
  )
}
