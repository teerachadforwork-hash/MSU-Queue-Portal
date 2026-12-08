import { Button } from '@mui/material'

import { thaiDate } from '@/domain/model'
import type { Ticket } from '@/domain/model'
import { Panel, StatusChip } from './Common'
import { PostForm } from './Forms'

export function PersonalRequestStatus({ ticket: r }: { ticket: Ticket }) {
  const pending = r.status === 'PENDING'
  const working = r.status === 'ACCEPTED' || r.status === 'IN_PROGRESS'
  const awaitingReceipt = r.status === 'COMPLETED' && !r.acknowledged
  const path = '/requests/' + r.id

  return (
    <Panel title='สถานะคำร้อง'>
      <div className='personal-status'>
        <div className='personal-status-line'>
          <StatusChip status={r.status} />
          {pending && r.position != null && <strong>ลำดับคิวปัจจุบัน {r.position.toLocaleString('th-TH')}</strong>}
          {working && <strong>เป้าหมายแล้วเสร็จ {thaiDate(r.deadline, true)}</strong>}
        </div>
        {pending && <p>คำร้องอยู่ระหว่างรอรับเรื่อง คุณแก้ไขหรือยกเลิกได้ก่อนเจ้าหน้าที่รับเรื่อง</p>}
        {r.status === 'ACCEPTED' && <p>เจ้าหน้าที่รับเรื่องแล้ว เมื่อเริ่มดำเนินการ สถานะจะเปลี่ยนที่หน้านี้</p>}
        {r.status === 'IN_PROGRESS' && <p>เจ้าหน้าที่กำลังดำเนินการ คุณกลับมาดูผลได้ที่หน้านี้</p>}
        {r.resolution && (
          <div className='personal-outcome'>
            <strong>ผลการดำเนินงาน</strong>
            <p className='detail-text'>{r.resolution}</p>
          </div>
        )}
        {r.reason && (
          <div className='personal-outcome'>
            <strong>{r.status === 'OUT_OF_SCOPE' ? 'เหตุผลที่ส่งคืน' : 'เหตุผล'}</strong>
            <p className='detail-text'>{r.reason}</p>
          </div>
        )}
        {r.acknowledged && <p>ยืนยันรับผลแล้วเมื่อ {thaiDate(r.acknowledged, true)}</p>}
        <div className='actions personal-status-actions'>
          {pending && (
            <Button href={'/requests/new?edit=' + r.id} variant='contained'>
              แก้ไขคำร้อง
            </Button>
          )}
          {awaitingReceipt && (
            <PostForm
              action='update'
              back={path}
              confirm={'ยืนยันว่าได้รับผลการดำเนินงานของ ' + r.id + ' แล้วหรือไม่'}
              hidden={{ op: 'ack', view: 'personal', id: r.id, version: r.version }}
            >
              <Button type='submit' variant='contained'>
                ยืนยันว่าได้รับผลแล้ว
              </Button>
            </PostForm>
          )}
          <Button
            variant={pending || awaitingReceipt ? 'text' : 'outlined'}
            href={'/requests/new?original=' + r.id}
          >
            ส่งคำร้องใหม่อ้างอิงรายการนี้
          </Button>
          {pending && (
            <PostForm
              action='update'
              back={path}
              confirm={'ยกเลิกคำร้อง ' + r.id + ' และนำออกจากคิวรอรับเรื่องหรือไม่'}
              hidden={{ op: 'CANCELLED', view: 'personal', id: r.id, version: r.version }}
            >
              <Button type='submit' color='error'>
                ยกเลิกคำร้อง
              </Button>
            </PostForm>
          )}
        </div>
      </div>
    </Panel>
  )
}
