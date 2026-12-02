import { notFound } from 'next/navigation'

import { Button, Chip, TextField, Alert } from '@mui/material'

import { requireUser, personFields, personFrom } from '@/server/auth'
import { rows } from '@/server/db'
import { allowed, permissions, priorities, thaiDate } from '@/domain/model'
import type { Activity, Person, Service } from '@/domain/model'
import { managed } from '@/configs/portalNavigation'
import { masterAreas, masterLabels } from '@/server/management'
import { masters, policy } from '@/server/query'
import type { Params } from '@/server/query'
import { Denied, Feedback, Header, Panel, options, Submit, Meta } from './Common'
import { Select, PostForm } from './Forms'
import { StaffForm } from './StaffForm'

function Checks({
  name,
  values,
  selected
}: {
  name: string
  values: { id: string; name: string }[]
  selected: string[]
}) {
  return (
    <div className='tag-row'>
      {values.map(x => (
        <label className='native-check' key={x.id}>
          <input type='checkbox' name={name} value={x.id} defaultChecked={selected.includes(x.id)} />
          {x.name}
        </label>
      ))}
    </div>
  )
}

function Toggle({ name, label, on }: { name: string; label: string; on: boolean }) {
  return <Checks name={name} values={[{ id: 'on', name: label }]} selected={on ? ['on'] : []} />
}

function Input({
  name,
  label,
  value = '',
  required = false,
  type = 'text'
}: {
  name: string
  label: string
  value?: string | number
  required?: boolean
  type?: string
}) {
  return (
    <TextField
      size='small'
      name={name}
      label={label}
      type={type}
      defaultValue={value}
      required={required}
      slotProps={{ inputLabel: { shrink: true } }}
    />
  )
}

export default async function Manage({ area, q }: { area: string; q: Params }) {
  const p = await requireUser()

  if (!Object.hasOwn(managed, area)) notFound()
  const [title, perm] = managed[area as keyof typeof managed]

  if (!allowed(p, perm)) return <Denied />
  const path = '/admin/manage/' + area

  const form = (op: string, id: string, children: React.ReactNode, formKey = '') => (
    <PostForm
      key={op + ':' + id + ':' + formKey}
      action='manage'
      back={path}
      hidden={{ area, op, ...(id ? { id } : {}) }}
      confirm='บันทึกการเปลี่ยนแปลงข้อมูลนี้หรือไม่'
    >
      {children}
      <Submit />
    </PostForm>
  )

  const [master, rule] = await Promise.all([masters(), policy()])

  const staffArea = ['staff', 'permissions'].includes(area),
    svcArea = area === 'services'

  const services =
    svcArea || area === 'settings' || area === 'staff' ? await rows<Service>('SELECT * FROM service ORDER BY name') : []

  const people =
    staffArea || svcArea
      ? await rows<Person & { work: number }>(
          'SELECT ' +
            personFields +
            ",(SELECT count(*)::int FROM request WHERE staff_id=d.id AND status IN ('PENDING','ACCEPTED','IN_PROGRESS')) work FROM " +
            personFrom +
            ' ORDER BY d.id'
        )
      : []

  const matches = people.filter(x => !q.q || (x.id + ' ' + x.name).toLowerCase().includes(q.q.toLowerCase()))

  const selected = people.find(x => x.id === q.id),
    service = services.find(x => x.id === q.id)

  const list = master.filter(x => masterAreas[area]?.includes(x.kind)),
    entry = list.find(x => x.id === q.id && x.kind === q.kind)

  const assignments =
    area === 'staff' || svcArea
      ? await rows<{ staff: string; service: string; primary_staff: boolean }>(
          'SELECT * FROM assignment ORDER BY service,staff'
        )
      : []

  const blockedServices =
    area === 'staff' && selected
      ? (
          await rows<{ service_id: string }>(
            "SELECT DISTINCT service_id FROM request WHERE staff_id=$1 AND status IN ('PENDING','ACCEPTED','IN_PROGRESS')",
            [selected.id]
          )
        ).map(r => r.service_id)
      : []

  const history =
    area === 'audit' || area === 'staff' || svcArea
      ? await rows<Activity>(
          area === 'audit'
            ? 'SELECT * FROM event WHERE ($1::text IS NULL OR action=$1) ORDER BY seq DESC LIMIT 100 OFFSET $2'
            : "SELECT * FROM event WHERE action='assignment' ORDER BY seq DESC LIMIT 100",
          area === 'audit' ? [q.action || null, Math.min(100000, Math.max(0, (Number(q.page) || 1) - 1)) * 100] : []
        )
      : []

  
return (
    <div className='flow'>
      <Header title={title} section='บริหารจัดการ' />
      <Feedback params={q} />
      {staffArea && (
        <>
          <Panel title={area === 'staff' ? 'รายชื่อเจ้าหน้าที่และบุคลากร' : 'ค้นหาบุคลากร'}>
            <div className='caption-row'>
              <form className='actions'>
                <Input key={q.q ?? ''} name='q' label='รหัสพนักงานหรือชื่อ' value={q.q} />
                <Button type='submit' variant='outlined' startIcon={<i className='ri-search-line' />}>
                  ค้นหา
                </Button>
                {q.q && <Button href={path}>ล้าง</Button>}
              </form>
              {area === 'staff' && (
                <Button variant='contained' href={path + '#staff-form'} startIcon={<i className='ri-user-add-line' />}>
                  เพิ่มเจ้าหน้าที่
                </Button>
              )}
            </div>
            <div className='table-scroll'>
              <table className='manage-table'>
                <thead>
                  <tr>
                    <th>บุคลากร</th>
                    <th>บทบาท</th>
                    {area === 'staff' && <th>ภาระงานที่รับผิดชอบ</th>}
                    <th>งานคงค้าง</th>
                    <th>การใช้งาน</th>
                    {area === 'staff' && <th>จัดการ</th>}
                  </tr>
                </thead>
                <tbody>
                  {matches.map(x => {
                    const personJobs = area === 'staff' ? assignments.filter(a => a.staff === x.id) : []

                    return (
                      <tr key={x.id}>
                        <td>
                          <a className='text-link' href={path + '?id=' + encodeURIComponent(x.id) + (area === 'staff' ? '#staff-form' : '')}>
                            {x.name} · {x.id}
                          </a>
                          {area === 'staff' && <div className='subtle'>{x.department_name}</div>}
                        </td>
                        <td>{x.role === 'ADMIN' ? 'เจ้าหน้าที่กองแผนงาน' : 'บุคลากร'}</td>
                        {area === 'staff' && (
                          <td>
                            {personJobs.length ? (
                              <div className='tag-row'>
                                {personJobs.slice(0, 3).map(a => {
                                  const svcName = services.find(s => s.id === a.service)?.name ?? a.service

                                  return (
                                    <Chip
                                      key={a.service}
                                      size='small'
                                      variant='outlined'
                                      color={a.primary_staff ? 'primary' : 'default'}
                                      label={svcName + (a.primary_staff ? ' (หลัก)' : ' (สำรอง)')}
                                    />
                                  )
                                })}
                                {personJobs.length > 3 && (
                                  <Chip size='small' variant='outlined' label={'+' + (personJobs.length - 3) + ' งาน'} />
                                )}
                              </div>
                            ) : (
                              '—'
                            )}
                          </td>
                        )}
                        <td>{x.work}</td>
                        <td>
                          {x.active
                            ? x.role === 'ADMIN' && !x.available
                              ? 'เปิดใช้งาน (งดรับคำร้อง)'
                              : 'เปิดใช้งาน'
                            : 'ระงับ'}
                        </td>
                        {area === 'staff' && (
                          <td>
                            <div className='table-actions'>
                              <Button
                                size='small'
                                variant='outlined'
                                href={path + '?id=' + encodeURIComponent(x.id) + '#staff-form'}
                                startIcon={<i className='ri-edit-line' />}
                              >
                                แก้ไข
                              </Button>
                              <PostForm
                                action='manage'
                                back={path}
                                className='inline-form'
                                hidden={{ area, op: 'personDelete', id: x.id }}
                                confirm={'ต้องการลบข้อมูล ' + x.name + ' (' + x.id + ') ออกจากระบบหรือไม่'}
                              >
                                <Button
                                  type='submit'
                                  size='small'
                                  color='error'
                                  variant='outlined'
                                  disabled={x.id === p.id}
                                  startIcon={<i className='ri-delete-bin-line' />}
                                >
                                  ลบ
                                </Button>
                              </PostForm>
                            </div>
                          </td>
                        )}
                      </tr>
                    )
                  })}
                </tbody>
              </table>
              {!matches.length && <Alert severity='info'>ไม่พบรหัสพนักงาน</Alert>}
            </div>
          </Panel>
          {area === 'staff' ? (
            <div id='staff-form'>
              <Panel title={selected ? 'แก้ไขข้อมูล · ' + selected.name : 'เพิ่มเจ้าหน้าที่ / บุคลากรใหม่'}>
                <StaffForm
                  key={selected?.id ?? 'new'}
                  person={selected}
                  back={selected ? path + '?id=' + encodeURIComponent(selected.id) : path}
                  faculties={master.filter(m => m.kind === 'faculty' && m.active)}
                  departments={master.filter(m => m.kind === 'department' && m.active)}
                  services={services}
                  initialAssignments={selected ? assignments.filter(a => a.staff === selected.id) : []}
                  canChangeRoleOrActive={!selected || selected.id !== p.id}
                  blockedServices={blockedServices}
                />
              </Panel>
            </div>
          ) : (
            selected && (
              <Panel title={selected.name}>
                {form(
                  'person',
                  selected.id,
                  <Checks
                    name='permissions'
                    values={options(permissions).filter(x => p.permissions.includes(x.id as keyof typeof permissions))}
                    selected={selected.permissions}
                  />
                )}
              </Panel>
            )
          )}
        </>
      )}
      {svcArea && (
        <>
          <Panel title='ระบบสารสนเทศ'>
            <div className='scroll-list'>
              <table className='manage-table'>
                <thead>
                  <tr>
                    <th>ระบบสารสนเทศ</th>
                    <th>สถานะรับคำร้อง</th>
                  </tr>
                </thead>
                <tbody>
                  {services.map(s => (
                    <tr key={s.id}>
                      <td>
                        <a className='text-link' href={path + '?id=' + s.id}>
                          {s.name}
                        </a>
                      </td>
                      <td>{s.active ? 'เปิดรับ' : 'ระงับ'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <Button href={path}>เพิ่มระบบ</Button>
          </Panel>
          <Panel title={service ? 'แก้ไข ' + service.name : 'เพิ่มระบบสารสนเทศ'}>
            {form(
              'service',
              service?.id ?? '',
              <>
                <div className='form-grid'>
                  {!service && <Input name='id' label='รหัสระบบ' required />}
                  <Input name='name' label='ชื่อระบบ' value={service?.name} required />
                  <Select
                    name='group'
                    label='กลุ่มระบบ'
                    required
                    value={service?.group_id}
                    options={master.filter(m => m.kind === 'serviceGroup' && m.active)}
                  />
                  <Input name='url' label='URL' value={service?.url} type='url' />
                  <Input name='scope' label='ขอบเขตบริการ' value={service?.scope} />
                  <Input name='description' label='รายละเอียด' value={service?.description} />
                </div>
                <strong>ประเภทคำร้องที่รองรับ</strong>
                <Checks
                  name='categories'
                  values={master.filter(m => m.kind === 'category' && m.active)}
                  selected={service?.categories ?? []}
                />
                <Toggle name='active' label='เปิดรับคำร้องเมื่อมีเจ้าหน้าที่พร้อม' on={!!service?.active} />
              </>
            )}
          </Panel>
        </>
      )}
      {(area === 'staff' || svcArea) && (
        <Panel title='การมอบหมายระบบ'>
          <div className='flow'>
            <div className='scroll-list'>
              {assignments
                .filter(a => !q.id || (svcArea ? a.service : a.staff) === q.id)
                .map(a => (
                  <p key={a.staff + a.service}>
                    {services.find(s => s.id === a.service)?.name} · {people.find(s => s.id === a.staff)?.name} ·{' '}
                    {a.primary_staff ? 'หลัก' : 'สำรอง'}
                  </p>
                ))}
            </div>
            {form(
              'assignment',
              '',
              <div className='form-grid'>
                <Select
                  name='id'
                  label='เจ้าหน้าที่'
                  options={people.filter(x => x.role === 'ADMIN')}
                  value={selected?.id}
                  required
                />
                <Select name='service' label='ระบบ' options={services} value={service?.id} required />
                <Select
                  name='mode'
                  label='การมอบหมาย'
                  options={options({
                    primary: 'กำหนดเป็นเจ้าหน้าที่หลัก',
                    backup: 'กำหนดเป็นเจ้าหน้าที่สำรอง',
                    remove: 'ยกเลิกการมอบหมาย'
                  })}
                  required
                />
              </div>,
              (selected?.id ?? '') + ':' + (service?.id ?? '')
            )}
          </div>
        </Panel>
      )}
      {masterAreas[area] && (
        <>
          <Panel title='ข้อมูลที่กำหนดไว้'>
            <div className='scroll-list'>
              <table className='manage-table'>
                <thead>
                  <tr>
                    <th>ประเภท</th>
                    <th>รหัส</th>
                    <th>รายการ</th>
                    <th>สถานะ</th>
                  </tr>
                </thead>
                <tbody>
                  {list.map(x => (
                    <tr key={x.kind + x.id}>
                      <td>{masterLabels[x.kind]}</td>
                      <td>{x.id}</td>
                      <td>
                        <a className='text-link' href={path + '?kind=' + x.kind + '&id=' + x.id}>
                          {x.name}
                        </a>
                      </td>
                      <td>{x.active ? 'ใช้งาน' : 'ระงับ'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <Button href={path}>เพิ่มรายการ</Button>
          </Panel>
          <Panel title={entry ? 'แก้ไข ' + entry.name : 'เพิ่มข้อมูลพื้นฐาน'}>
            {form(
              'master',
              entry?.id ?? '',
              <>
                <div className='form-grid'>
                  {entry ? (
                    <input type='hidden' name='kind' value={entry.kind} />
                  ) : (
                    <Select
                      name='kind'
                      label='ประเภทข้อมูล'
                      options={masterAreas[area].map(id => ({ id, name: masterLabels[id] }))}
                      required
                    />
                  )}
                  {!entry && <Input name='id' label='รหัส (วันหยุดใช้ YYYY-MM-DD)' required />}
                  <Input name='name' label='ชื่อ / คำอธิบาย' value={entry?.name} required />
                  {area === 'units' && (
                    <Select
                      name='parent'
                      label='กลุ่มของคณะ'
                      options={master.filter(x => x.kind === 'facultyGroup' && x.active)}
                      value={entry?.parent ?? ''}
                      empty='เลือกกลุ่มเมื่อจัดการคณะ'
                    />
                  )}
                </div>
                <Toggle name='active' label='เปิดใช้งาน' on={entry?.active ?? true} />
              </>,
              entry?.kind ?? ''
            )}
          </Panel>
        </>
      )}
      {area === 'settings' && (
        <>
          <Panel title='เวลาทำการ กฎคิว และนโยบายไฟล์'>
            {form(
              'policy',
              'default',
              <>
                <div className='form-grid'>
                  {[
                    ['aging', 'ชั่วโมงต่อขั้น Queue Aging', rule.aging_hours],
                    ['soon', 'ชั่วโมงก่อนครบกำหนด', rule.soon_hours],
                    ['opening', 'เวลาเปิด (ชั่วโมง)', rule.opening],
                    ['closing', 'เวลาปิด (ชั่วโมง)', rule.closing],
                    ['mb', 'ขนาดต่อไฟล์ (MB)', rule.file_mb],
                    ...Object.entries(priorities).map(([k, v]) => [
                      k,
                      'SLA ระดับ' + v + ' (ชม.)',
                      rule.sla_hours[k as keyof typeof priorities]
                    ])
                  ].map(([k, label, v]) => (
                    <Input key={k} name={String(k)} label={String(label)} value={v} type='number' required />
                  ))}
                </div>
                <strong>วันทำการ</strong>
                <Checks
                  name='days'
                  values={['จันทร์', 'อังคาร', 'พุธ', 'พฤหัสบดี', 'ศุกร์', 'เสาร์', 'อาทิตย์'].map((name, i) => ({
                    id: String(i + 1),
                    name
                  }))}
                  selected={rule.weekdays.map(String)}
                />
                <strong>ชนิดไฟล์แนบ</strong>
                <Checks
                  name='types'
                  values={options({ pdf: 'PDF', jpg: 'JPEG', png: 'PNG' })}
                  selected={rule.file_types}
                />
                <Toggle name='primary' label='มอบหมายเจ้าหน้าที่หลักก่อน แล้วพิจารณาภาระงาน' on={rule.prefer_primary} />
              </>
            )}
          </Panel>
          <Panel title='SLA เฉพาะระบบ'>
            {form(
              'serviceSla',
              '',
              <>
                <Select required name='id' label='ระบบ' options={services} />
                <div className='form-grid'>
                  {Object.entries(priorities).map(([k, v]) => (
                    <Input key={k} name={k} label={'ชม. ระดับ' + v + ' (ว่าง = ใช้ค่ากลาง)'} type='number' />
                  ))}
                </div>
              </>
            )}
          </Panel>
          <Panel title='นโยบายการเก็บรักษาและสำรองข้อมูล'>
            {form(
              'operations',
              'default',
              <div className='form-grid'>
                <Input
                  type='number'
                  name='retention'
                  label='ระยะเวลาเก็บข้อมูล (วัน)'
                  value={rule.retention_days ?? ''}
                />
                <Input
                  type='number'
                  name='backup'
                  label='สำรองทุกกี่ชั่วโมง (เว้นว่างเพื่อปิด)'
                  value={rule.backup_hours ?? ''}
                />
              </div>
            )}
          </Panel>
          <Panel title='สถานะบริการ'>
            <Meta
              values={{
                PostgreSQL: 'เชื่อมต่อและอ่านข้อมูลสำเร็จ',
                'Worker ล่าสุด': thaiDate(rule.worker_seen, true),
                สำรองสำเร็จล่าสุด: thaiDate(rule.last_backup, true)
              }}
            />
          </Panel>
        </>
      )}
      {(area === 'audit' || area === 'staff' || svcArea) && (
        <Panel title={area === 'audit' ? 'ประวัติการใช้งาน' : 'ประวัติการมอบหมาย'}>
          {area === 'audit' && (
            <form className='actions'>
              <Select
                name='action'
                label='กิจกรรม'
                value={q.action}
                options={options({
                  login: 'เข้าสู่ระบบ',
                  logout: 'ออกจากระบบ',
                  export: 'ส่งออกข้อมูล',
                  'permissions.person': 'เปลี่ยนสิทธิ์',
                  assignment: 'มอบหมายระบบ'
                })}
              />
              <Button type='submit'>แสดง</Button>
            </form>
          )}
          <div className='scroll-list'>
            {history.length ? (
              history.map(e => (
                <p key={e.seq}>
                  {thaiDate(e.at, true)} · {e.actor} · {e.action} · {e.detail}
                </p>
              ))
            ) : (
              <p>ยังไม่มีประวัติ</p>
            )}
          </div>
          {area === 'audit' && (
            <div className='actions'>
              {Number(q.page) > 1 && (
                <Button href={path + '?action=' + (q.action ?? '') + '&page=' + (Number(q.page) - 1)}>ก่อนหน้า</Button>
              )}
              {history.length === 100 && (
                <Button href={path + '?action=' + (q.action ?? '') + '&page=' + ((Number(q.page) || 1) + 1)}>
                  ถัดไป
                </Button>
              )}
            </div>
          )}
        </Panel>
      )}
    </div>
  )
}
