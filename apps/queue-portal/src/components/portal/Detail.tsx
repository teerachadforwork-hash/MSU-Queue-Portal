import { notFound } from 'next/navigation'

import { Alert, Button, TextField } from '@mui/material'

import Link from '@/components/Link'
import { requireUser } from '@/server/auth'
import { availableAssignees, events, one, scope } from '@/server/query'
import type { Params, View } from '@/server/query'
import { allowed, priorities, staffGroups, statuses, tracking, transitions, thaiDate } from '@/domain/model'
import { rows } from '@/server/db'
import { Denied, Feedback, Header, Meta, Panel, StatusChip, Submit } from './Common'
import { PostForm, Select } from './Forms'
import { PersonalRequestStatus } from './PersonalRequestStatus'

const actionNames: Record<string, string> = {
  create: 'สร้างคำร้อง',
  assign: 'มอบหมายครั้งแรก',
  transfer: 'ส่งต่อคำร้อง',
  classify: 'ประมวลผลความสำคัญ',
  edit: 'แก้ไขคำร้อง',
  ack: 'ยืนยันการรับผล',
  note: 'บันทึกภายใน',
  verify: 'ตรวจสอบความครบถ้วนและขอบเขต',
  pause: 'หยุดนับ SLA',
  resume: 'นับ SLA ต่อ',
  extend: 'ขอขยายเวลา',
  approve: 'อนุมัติขยายเวลา',
  followup: 'ติดตามงาน',
  link: 'เชื่อมโยงคำร้อง',
  transition: 'เปลี่ยนสถานะ',
  ...statuses
}

export default async function Detail({ id, view, params }: { id: string; view: View; params: Params }) {
  const p = await requireUser(),
    admin = view === 'admin'

  if (admin && p.role !== 'ADMIN') return <Denied />
  const r = await one(p, view, id)

  if (!r) notFound()
  const path = (admin ? '/admin' : '') + '/requests/' + id

  const active = ['PENDING', 'ACCEPTED', 'IN_PROGRESS'].includes(r.status)
  const mine = admin && r.staff_id === p.id

  const [timeline, attachments, history, related, similar, contact, reasons, targets] = await Promise.all([
    events(id, view),
    rows<{ id: string; name: string }>('SELECT id,name FROM attachment WHERE request_id=$1 ORDER BY name', [id]),
    admin
      ? rows<{ position: number | null; at: Date }>(
          'SELECT position,at FROM queue_history WHERE request_id=$1 ORDER BY seq DESC LIMIT 60',
          [id]
        )
      : [],
    admin
      ? rows<{ id: string; subject: string }>(
          'SELECT v.id,v.subject FROM request_view v JOIN related l ON (l.first_id=$2 AND l.second_id=v.id) OR (l.second_id=$2 AND l.first_id=v.id) WHERE ' +
            scope(p, view),
          [p.id, id]
        )
      : [],
    admin
      ? rows<{ id: string; subject: string }>(
          'SELECT v.id,v.subject FROM request_view v WHERE ' +
            scope(p, view) +
            ' AND v.id<>$2 AND service_id=$3 AND (lower(subject)=lower($4) OR (category_id=$5 AND owner_id=$6)) ORDER BY entered DESC LIMIT 8',
          [p.id, id, r.service_id, r.subject, r.category_id, r.owner_id]
        )
      : [],
    !r.contact_email || !r.contact_phone
      ? rows<{ email: string; phone: string }>('SELECT email,phone FROM directory WHERE id=$1', [r.owner_id]) : [],
    admin ? rows<{ name: string }>("SELECT name FROM master WHERE kind='returnReason' AND active ORDER BY name") : [],
    mine && active ? availableAssignees(r.service_id, r.category_group, r.staff_id, null, true) : []
  ])

  const action = (op: string, label: string, note = false, extra?: React.ReactNode) => (
    <PostForm
      key={op}
      action='update'
      back={path}
      confirm={label + 'สำหรับ ' + id + ' หรือไม่'}
      hidden={{ op, view, id, version: r.version }}
    >
      {note && (
        <TextField
          id={`detail-${op}-note`}
          name='note'
          required
          multiline
          minRows={2}
          label={
            op === 'COMPLETED'
              ? 'วิธีแก้ไขและผลการดำเนินงาน'
              : op === 'note'
                ? 'ข้อความบันทึกภายใน'
                : op === 'followup'
                  ? 'ผลติดตามงาน'
                  : 'เหตุผล'
          }
          inputProps={{ maxLength: 5000 }}
        />
      )}
      {extra}
      <Submit label={label} disabled={op === 'ACCEPTED' && r.position !== 1} />
    </PostForm>
  )

  return (
    <div className='flow'>
      <Header
        title={r.subject}
        section={(admin ? 'งานเจ้าหน้าที่ / รายละเอียดคำร้อง' : 'พื้นที่ส่วนบุคคล / รายละเอียดคำร้อง') + ' · ' + id}
      >
        <Button component={Link} href={admin ? '/admin/requests' : '/requests'} variant='contained' color='primary'>
          กลับรายการ
        </Button>
      </Header>
      <Feedback params={params} />
      {!admin && <PersonalRequestStatus ticket={r} />}
      <Panel title={admin ? 'รายละเอียดคำร้อง' : 'รายละเอียดที่แจ้ง'}>
        <div className='flow'>
          {admin && (
            <div>
              <StatusChip status={r.status} />
            </div>
          )}
          <p className='detail-text'>{r.description}</p>
          <Meta
            values={{
              ระบบสารสนเทศ: r.service,
              ประเภท: r.category,
              กลุ่มประเภทคำร้อง: r.category_group_name,
              อีเมล: r.contact_email || contact[0]?.email,
              เบอร์โทรศัพท์: r.contact_phone || contact[0]?.phone,
              วันที่แจ้ง: thaiDate(r.entered, true),
              ปีงบประมาณที่รับ: r.fiscal,
              ไตรมาส: r.quarter,
              ...(admin ? { ความสำคัญ: priorities[r.priority] } : {}),
              ...(admin ? { คิวจริง: r.position } : {}),
              ...(admin || !['ACCEPTED', 'IN_PROGRESS'].includes(r.status)
                ? { เป้าหมายแล้วเสร็จ: thaiDate(r.deadline, true) }
                : {}),
              ...(admin || r.finish_fiscal ? { ปีงบประมาณที่เสร็จ: r.finish_fiscal } : {}),
              ...(admin || r.original ? { อ้างอิงคำร้องเดิม: r.original } : {})
            }}
          />
          {admin && r.resolution && <Alert severity='success'>ผลการดำเนินงาน · {r.resolution}</Alert>}
          {admin && r.reason && <Alert severity='info'>เหตุผล · {r.reason}</Alert>}
          {admin && r.acknowledged && <p>ยืนยันรับผลแล้วเมื่อ {thaiDate(r.acknowledged, true)}</p>}
          {attachments.length > 0 && (
            <div>
              <strong>ไฟล์แนบ</strong>
              {attachments.map(a => (
                <div key={a.id}>
                  <a className='text-link' href={'/api/files/' + a.id}>
                    {a.name}
                  </a>
                </div>
              ))}
            </div>
          )}
        </div>
      </Panel>
      {admin && (
        <Panel title='ข้อมูลการรับผิดชอบและติดตาม'>
          <Meta
            values={{
              ผู้แจ้ง: r.requester + ' · ' + r.owner_id,
              'คณะ ณ วันที่ส่ง': r.faculty_name,
              'สังกัด ณ วันที่ส่ง': r.department_name,
              เจ้าหน้าที่ผู้รับผิดชอบ: r.staff,
              'เวลารอ (ชม.)': r.wait_hours.toFixed(1),
              'เวลาดำเนินงาน (ชม.)': r.work_hours?.toFixed(1),
              SLA: tracking[r.sla],
              การติดตาม: tracking[r.follow],
              วันติดตาม: r.follow_date,
              ผลติดตาม: r.follow_result,
              คำขอขยายเวลา: active && r.extension_hours ? r.extension_hours + ' ชม. · ' + r.extension_reason : '—'
            }}
          />
        </Panel>
      )}
      {mine && transitions[r.status].length > 0 && (
        <Panel title='ดำเนินการกับคำร้อง'>
          <div className='flow'>
            {r.status === 'PENDING' && (
              <>
                {action('verify', 'บันทึกว่าตรวจสอบความครบถ้วนและขอบเขตแล้ว')}
                {r.position !== 1 && <Alert severity='info'>รับเรื่องได้เมื่อถึงคิวที่ 1</Alert>}
              </>
            )}
            {transitions[r.status].map(next => (
              <details key={next}>
                <summary>{r.status === 'COMPLETED' ? 'แก้ไขการปิดงานผิดพลาด' : statuses[next]}</summary>
                {next === 'OUT_OF_SCOPE' && reasons.length > 0 && (
                  <p>เหตุผลมาตรฐาน · {reasons.map(x => x.name).join(' / ')}</p>
                )}
                {action(
                  next,
                  r.status === 'COMPLETED' ? 'เปิดดำเนินการอีกครั้ง' : statuses[next],
                  r.status === 'COMPLETED' || ['COMPLETED', 'OUT_OF_SCOPE', 'CANCELLED'].includes(next)
                )}
              </details>
            ))}
          </div>
        </Panel>
      )}
      {mine && active && (
        <Panel title='ส่งต่อคำร้อง'>
          {targets.length ? action('transfer', 'ยืนยันส่งต่อคำร้อง', true,
            <Select name='target' label='ปลายทาง' required empty='เลือกเจ้าหน้าที่หรือสายงาน'
              options={[
                ...(targets.some(d => d.staff_group !== 'GENERAL')
                  ? [{ id: 'group:TECH', name: 'สายสารสนเทศ · เลือกเจ้าหน้าที่อัตโนมัติ' }] : []),
                ...(targets.some(d => d.staff_group !== 'TECH')
                  ? [{ id: 'group:GENERAL', name: 'สายงานทั่วไป · เลือกเจ้าหน้าที่อัตโนมัติ' }] : []),
                ...targets.map(d => ({ id: 'staff:' + d.id, name: d.name + ' · ' + staffGroups[d.staff_group] }))
              ]}
            />
          ) : <p>ยังไม่มีเจ้าหน้าที่คนอื่นที่พร้อมรับคำร้องของระบบนี้</p>}
        </Panel>
      )}
      {mine && active && (
        <Panel title='บันทึกและติดตามภายใน'>
          <div className='flow'>
            {[
              ['note', 'บันทึกภายใน'],
              ['followup', 'กำหนดวันและบันทึกผลติดตาม'],
              ['extend', 'ขอขยายเวลา'],
              ...(r.status === 'IN_PROGRESS' ? [r.paused ? ['resume', 'กลับมานับ SLA'] : ['pause', 'หยุดนับ SLA']] : [])
            ].map(([op, label]) => (
              <details key={op}>
                <summary>{label}</summary>
                {action(
                  op,
                  label,
                  op !== 'resume',
                  op === 'followup' ? (
                    <TextField
                      id='detail-followup-date'
                      type='date'
                      name='date'
                      required
                      label='วันที่ติดตาม'
                      slotProps={{ inputLabel: { shrink: true } }}
                    />
                  ) : op === 'extend' ? (
                    <TextField
                      id='detail-extend-hours'
                      type='number'
                      name='hours'
                      label='ชั่วโมงทำการที่ขอเพิ่ม'
                      required
                      inputProps={{ min: 1, max: 500 }}
                    />
                  ) : undefined
                )}
              </details>
            ))}
          </div>
        </Panel>
      )}
      {admin && active && !!r.extension_hours && allowed(p, 'extensions') && (
        <Panel title='พิจารณาการขยายเวลา'>{action('approve', 'อนุมัติขยายเวลา')}</Panel>
      )}
      {admin && (
        <Panel title='คำร้องที่เกี่ยวข้อง'>
          <div className='flow'>
            <div>รายการเชื่อมโยง · {related.length}</div>
            {related.map(x => (
              <Link className='text-link' key={x.id} href={'/admin/requests/' + x.id}>
                {x.id} · {x.subject}
              </Link>
            ))}
            <strong>รายการที่อาจซ้ำ</strong>
            {similar.length ? (
              similar.map(x => (
                <Link className='text-link' key={x.id} href={'/admin/requests/' + x.id}>
                  {x.id} · {x.subject}
                </Link>
              ))
            ) : (
              <p>ไม่พบรายการที่อาจซ้ำ</p>
            )}
            {mine &&
              active &&
              action(
                'link',
                'เชื่อมโยงคำร้อง',
                false,
                <TextField id='detail-related-request' name='related' label='หมายเลขคำร้องที่เกี่ยวข้อง' required />
              )}
          </div>
        </Panel>
      )}
      <Panel title='ประวัติการดำเนินงาน'>
        <div className='timeline'>
          {timeline
            .filter(e => e.action !== 'classify')
            .map(e => (
              <div key={e.seq}>
                <strong>{e.public_status ? statuses[e.public_status] : (actionNames[e.action] ?? e.action)}</strong>
                <div className='subtle'>
                  {thaiDate(e.at, true)} {admin && e.actor}
                </div>
                {admin && e.detail && <p className='detail-text'>{e.detail}</p>}
              </div>
            ))}
        </div>
      </Panel>
      {admin && (
        <Panel title='ประวัติลำดับคิว'>
          {history.length ? (
            history.map((h, i) => (
              <p key={i}>
                {thaiDate(h.at, true)} · {h.position ? 'คิว ' + h.position : 'ออกจากคิวรอ'}
              </p>
            ))
          ) : (
            <p>ยังไม่มีประวัติการเปลี่ยนลำดับคิวที่บันทึกไว้</p>
          )}
        </Panel>
      )}
    </div>
  )
}
