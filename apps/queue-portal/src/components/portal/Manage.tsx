import { notFound } from 'next/navigation'

import { Button, Chip, TextField, Alert } from '@mui/material'

import { requireUser, personFields, personFrom } from '@/server/auth'
import { rows } from '@/server/db'
import { allowed, permissions, priorities, staffGroups, thaiDate } from '@/domain/model'
import type { Activity, Person, Service } from '@/domain/model'
import { managed } from '@/configs/portalNavigation'
import { masterAreas } from '@/server/management'
import { masters, policy } from '@/server/query'
import type { Params } from '@/server/query'
import { Denied, Feedback, Header, Panel, options, Submit, Meta } from './Common'
import { Select, PostForm } from './Forms'
import { StaffForm } from './StaffForm'
import ServiceSlaFields from './ServiceSlaFields'
import MasterData from './MasterData'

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
  id,
  name,
  label,
  value = '',
  required = false,
  type = 'text'
}: {
  id?: string
  name: string
  label: string
  value?: string | number
  required?: boolean
  type?: string
}) {
  return (
    <TextField
      id={id}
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

  const selected = people.find(x => x.id === q.id),
    service = !q.kind ? services.find(x => x.id === q.id) : undefined

  const roleFilter = area === 'staff' && (q.role === 'ADMIN' || q.role === 'USER') ? q.role : ''
  const staffEditing = area === 'staff' && (q.new === '1' || !!selected)
  const searchTerm = q.q?.trim().toLowerCase() ?? ''

  const matches = people.filter(x => {
    if (roleFilter && x.role !== roleFilter) return false
    if (!searchTerm) return true

    return (x.id + ' ' + x.name + ' ' + x.email + ' ' + x.department_name + ' ' + x.faculty_name)
      .toLowerCase()
      .includes(searchTerm)
  })

  const adminCount = people.filter(x => x.role === 'ADMIN').length
  const userCount = people.length - adminCount

  const staffUrl = (extra: Record<string, string> = {}) => {
    const sp = new URLSearchParams({
      ...(roleFilter ? { role: roleFilter } : {}),
      ...(q.q ? { q: q.q } : {}),
      ...extra
    })

    const qs = sp.toString()

    return qs ? path + '?' + qs : path
  }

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
      <Header title={title} section='จัดการระบบ' />
      <Feedback params={q} />
      {area === 'staff' && q.id && !selected && (
        <Alert severity='warning'>ไม่พบข้อมูลบุคลากรที่ระบุ ({q.id})</Alert>
      )}
      {area === 'staff' && staffEditing && (
        <Panel title={selected ? 'แก้ไขข้อมูล · ' + selected.name + ' (' + selected.id + ')' : 'เพิ่มเจ้าหน้าที่ / บุคลากรใหม่'}>
          <div className='caption-row' style={{ marginBottom: 16 }}>
            <span className='subtle'>
              {selected
                ? 'แก้ไขข้อมูลส่วนตัว สถานะบัญชี และภาระงานที่รับผิดชอบ (เลือกได้มากกว่า 1 ระบบ)'
                : 'กรอกข้อมูลบุคลากร เลือกบทบาท และกำหนดระบบที่รับผิดชอบ (เลือกได้มากกว่า 1 ระบบ)'}
            </span>
            <Button variant='outlined' size='small' href={path} startIcon={<i className='ri-arrow-left-line' />}>
              กลับหน้ารายชื่อ
            </Button>
          </div>
          <StaffForm
            key={selected?.id ?? 'new'}
            person={selected}
            back={selected ? path + '?id=' + encodeURIComponent(selected.id) : path + '?new=1'}
            listPath={path}
            faculties={master.filter(m => m.kind === 'faculty' && m.active)}
            departments={master.filter(m => m.kind === 'department' && m.active)}
            services={services}
            initialAssignments={selected ? assignments.filter(a => a.staff === selected.id) : []}
            canChangeRoleOrActive={!selected || selected.id !== p.id}
            blockedServices={blockedServices}
          />
        </Panel>
      )}
      {area === 'staff' && !staffEditing && (
        <>
          <Panel title='รายชื่อเจ้าหน้าที่และบุคลากร'>
            <div className='flow'>
              <div className='caption-row'>
                <nav className='actions' aria-label='กรองตามบทบาท'>
                  {[
                    ['', 'ทั้งหมด (' + people.length + ')'],
                    ['ADMIN', 'เจ้าหน้าที่กองแผนงาน (' + adminCount + ')'],
                    ['USER', 'บุคลากรทั่วไป (' + userCount + ')']
                  ].map(([val, label]) => (
                    <Button
                      key={val || 'ALL'}
                      size='small'
                      variant={roleFilter === val ? 'contained' : 'outlined'}
                      href={
                        val || q.q
                          ? path + '?' + new URLSearchParams({ ...(val ? { role: val } : {}), ...(q.q ? { q: q.q } : {}) })
                          : path
                      }
                    >
                      {label}
                    </Button>
                  ))}
                </nav>
                <Button variant='contained' href={path + '?new=1'} startIcon={<i className='ri-user-add-line' />}>
                  เพิ่มเจ้าหน้าที่
                </Button>
              </div>
              <form method='get' action={path} className='actions'>
                {roleFilter && <input type='hidden' name='role' value={roleFilter} />}
                <Input
                  id='staff-search-q'
                  key={q.q ?? ''}
                  name='q'
                  label='ค้นหารหัส ชื่อ อีเมล หน่วยงาน หรือคณะ'
                  value={q.q}
                />
                <Button type='submit' variant='outlined' startIcon={<i className='ri-search-line' />}>
                  ค้นหา
                </Button>
                {(q.q || roleFilter) && <Button href={path}>ล้างตัวกรอง</Button>}
              </form>
              <p className='subtle' role='status' aria-live='polite'>
                แสดง {matches.length.toLocaleString('th-TH')} จาก {people.length.toLocaleString('th-TH')} ราย
              </p>
              <div className='table-scroll'>
                <table className='manage-table staff-table'>
                  <thead>
                    <tr>
                      <th>บุคลากร</th>
                      <th>บทบาท</th>
                      <th>ภาระงานที่รับผิดชอบ</th>
                      <th>งานคงค้าง</th>
                      <th>สถานะบัญชี</th>
                      <th>จัดการ</th>
                    </tr>
                  </thead>
                  <tbody>
                    {matches.map(x => {
                      const personJobs = assignments.filter(a => a.staff === x.id)
                      const primaryCount = personJobs.filter(a => a.primary_staff).length
                      const backupCount = personJobs.length - primaryCount

                      return (
                        <tr key={x.id}>
                          <td data-label='บุคลากร'>
                            <a className='text-link' href={staffUrl({ id: x.id })}>
                              {x.name} · {x.id}
                            </a>
                            <div className='subtle'>
                              {x.department_name} · {x.faculty_name}
                            </div>
                          </td>
                          <td data-label='บทบาท'>
                            <Chip
                              size='small'
                              variant='outlined'
                              color={x.role === 'ADMIN' ? 'primary' : 'default'}
                              label={x.role === 'ADMIN' ? 'เจ้าหน้าที่กองแผนงาน' : 'บุคลากรทั่วไป'}
                            />
                            {x.role === 'ADMIN' && <div className='subtle'>{staffGroups[x.staff_group]}</div>}
                          </td>
                          <td data-label='ภาระงานที่รับผิดชอบ'>
                            {x.role === 'ADMIN' ? (
                              personJobs.length ? (
                                <div className='flow' style={{ gap: 6 }}>
                                  <span className='subtle'>
                                    รับผิดชอบ {personJobs.length} ระบบ (หลัก {primaryCount} · สำรอง {backupCount})
                                  </span>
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
                                      <Chip
                                        size='small'
                                        variant='outlined'
                                        label={'+' + (personJobs.length - 3) + ' ระบบ'}
                                      />
                                    )}
                                  </div>
                                </div>
                              ) : (
                                <span className='subtle'>ยังไม่ได้มอบหมายระบบ</span>
                              )
                            ) : (
                              <span className='subtle'>— (ไม่ใช่เจ้าหน้าที่)</span>
                            )}
                          </td>
                          <td data-label='งานคงค้าง'>{x.role === 'ADMIN' ? x.work + ' งาน' : '—'}</td>
                          <td data-label='สถานะบัญชี'>
                            {!x.active ? (
                              <Chip size='small' variant='outlined' color='error' label='ระงับการใช้งาน' />
                            ) : x.role === 'ADMIN' && !x.available ? (
                              <Chip size='small' variant='outlined' color='warning' label='งดรับคำร้องใหม่' />
                            ) : (
                              <Chip
                                size='small'
                                variant='outlined'
                                color='success'
                                label={x.role === 'ADMIN' ? 'พร้อมรับคำร้อง' : 'ใช้งานปกติ'}
                              />
                            )}
                          </td>
                          <td data-label='จัดการ'>
                            <div className='table-actions'>
                              <Button
                                size='small'
                                variant='outlined'
                                href={path + '?id=' + encodeURIComponent(x.id)}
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
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
                {!matches.length && <Alert severity='info'>ไม่พบข้อมูลบุคลากรที่ตรงกับเงื่อนไข</Alert>}
              </div>
              <p className='subtle'>
                หมายเหตุ: บัญชีที่มีประวัติคำร้องในระบบแล้วไม่สามารถลบออกได้ หากต้องการยุติการใช้งานให้กด &quot;แก้ไข&quot;
                แล้วปิด &quot;เปิดใช้งานบัญชี&quot;
              </p>
            </div>
          </Panel>
          <Panel title='ประวัติการเปลี่ยนแปลงภาระงานล่าสุด'>
            <details>
              <summary>ดูประวัติการมอบหมาย ({history.length} รายการล่าสุด)</summary>
              <div className='scroll-list'>
                {history.length ? (
                  history.map(e => (
                    <p key={e.seq}>
                      {thaiDate(e.at, true)} · {e.actor} · {e.detail}
                    </p>
                  ))
                ) : (
                  <p className='subtle'>ยังไม่มีประวัติ</p>
                )}
              </div>
            </details>
          </Panel>
        </>
      )}
      {area === 'permissions' && (
        <>
          <Panel title='ค้นหาบุคลากร'>
            <form className='actions'>
              <Input id='perm-search-q' key={q.q ?? ''} name='q' label='รหัสพนักงานหรือชื่อ' value={q.q} />
              <Button type='submit' variant='outlined' startIcon={<i className='ri-search-line' />}>
                ค้นหา
              </Button>
              {q.q && <Button href={path}>ล้าง</Button>}
            </form>
            <div className='table-scroll'>
              <table className='manage-table'>
                <thead>
                  <tr>
                    <th>บุคลากร</th>
                    <th>บทบาท</th>
                    <th>งานคงค้าง</th>
                    <th>การใช้งาน</th>
                  </tr>
                </thead>
                <tbody>
                  {matches.map(x => (
                    <tr key={x.id}>
                      <td>
                        <a className='text-link' href={path + '?id=' + encodeURIComponent(x.id)}>
                          {x.name} · {x.id}
                        </a>
                      </td>
                      <td>{x.role === 'ADMIN' ? 'เจ้าหน้าที่กองแผนงาน' : 'บุคลากรทั่วไป'}</td>
                      <td>{x.work}</td>
                      <td>{x.active ? 'เปิดใช้งาน' : 'ระงับ'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {!matches.length && <Alert severity='info'>ไม่พบรหัสพนักงาน</Alert>}
            </div>
          </Panel>
          {selected && (
            <Panel title={selected.name}>
              {selected.role !== 'ADMIN' || selected.id === p.id || !selected.permissions.every(perm => p.permissions.includes(perm)) ? (
                <Alert severity='info'>แก้ไขสิทธิ์ได้เฉพาะเจ้าหน้าที่คนอื่นที่มีสิทธิ์อยู่ภายในขอบเขตของคุณ</Alert>
              ) : form(
                'person',
                selected.id,
                <Checks
                  name='permissions'
                  values={options(permissions).filter(x => p.permissions.includes(x.id as keyof typeof permissions))}
                  selected={selected.permissions}
                />
              )}
            </Panel>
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
      {svcArea && (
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
      {masterAreas[area] && <MasterData area={area} entries={master} query={q} />}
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
              <ServiceSlaFields services={services.map(({ id, name, sla_hours }) => ({ id, name, sla_hours }))} defaults={rule.sla_hours} />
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
      {(area === 'audit' || svcArea) && (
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
                <Button
                  href={path + '?action=' + (q.action ?? '') + '&page=' + ((Number(q.page) || 1) + 1)}
                  variant='contained'
                  color='primary'
                >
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
