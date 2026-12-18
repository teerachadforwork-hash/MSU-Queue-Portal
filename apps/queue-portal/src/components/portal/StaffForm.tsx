'use client'
import { useMemo, useState } from 'react'

import { Alert, Button, Chip, Divider, TextField } from '@mui/material'

import type { Person } from '@/domain/model'
import { staffGroups } from '@/domain/model'
import { PostForm, Select } from './Forms'

type Choice = { id: string; name: string }
type ServiceChoice = { id: string; name: string; active: boolean }
type AssignmentItem = { service: string; primary_staff: boolean }
type WorkloadFilter = 'all' | 'selected' | 'unselected'

export function StaffForm({
  person,
  back,
  listPath,
  faculties,
  departments,
  services,
  initialAssignments,
  canChangeRoleOrActive,
  blockedServices
}: {
  person?: Person
  back: string
  listPath: string
  faculties: Choice[]
  departments: Choice[]
  services: ServiceChoice[]
  initialAssignments: AssignmentItem[]
  canChangeRoleOrActive: boolean
  blockedServices: string[]
}) {
  const [role, setRole] = useState<'ADMIN' | 'USER'>(person?.role ?? 'ADMIN')
  const [query, setQuery] = useState('')
  const [filterMode, setFilterMode] = useState<WorkloadFilter>('all')

  const [selected, setSelected] = useState<Record<string, 'primary' | 'backup'>>(() =>
    Object.fromEntries(initialAssignments.map(a => [a.service, a.primary_staff ? 'primary' : 'backup']))
  )

  const blockedSet = useMemo(() => new Set(blockedServices), [blockedServices])

  const serviceMap = useMemo(() => new Map(services.map(s => [s.id, s])), [services])

  const filteredServices = useMemo(() => {
    const q = query.trim().toLowerCase()

    return services.filter(s => {
      if (filterMode === 'selected' && !selected[s.id]) return false
      if (filterMode === 'unselected' && selected[s.id]) return false
      if (!q) return true

      return (s.id + ' ' + s.name).toLowerCase().includes(q)
    })
  }, [services, query, filterMode, selected])

  const selectedEntries = Object.entries(selected)
  const primaryCount = selectedEntries.filter(([, m]) => m === 'primary').length
  const backupCount = selectedEntries.length - primaryCount

  function toggleService(id: string) {
    setSelected(prev => {
      if (prev[id]) {
        if (blockedSet.has(id)) return prev
        const next = { ...prev }

        delete next[id]

        return next
      }

      return { ...prev, [id]: 'primary' }
    })
  }

  function changeMode(id: string, mode: 'primary' | 'backup') {
    setSelected(prev => ({ ...prev, [id]: mode }))
  }

  return (
    <PostForm
      action='manage'
      back={back}
      hidden={person ? { area: 'staff', op: 'person', id: person.id } : { area: 'staff', op: 'personCreate' }}
      confirm={person ? 'บันทึกการแก้ไขข้อมูลเจ้าหน้าที่หรือไม่' : 'ยืนยันการเพิ่มเจ้าหน้าที่ใหม่หรือไม่'}
    >
      <section className='form-section'>
        <h3 className='form-section-title'>1. ข้อมูลบุคลากร</h3>
        <div className='form-grid'>
          {person ? (
            <TextField
              size='small'
              label='รหัสพนักงาน'
              value={person.id}
              disabled
              helperText='ไม่สามารถเปลี่ยนรหัสพนักงานหลังจากสร้างแล้ว'
              slotProps={{ inputLabel: { shrink: true } }}
            />
          ) : (
            <TextField
              size='small'
              name='id'
              label='รหัสพนักงาน'
              required
              helperText='ตัวอย่าง: STF-001 (ตัวอักษร ตัวเลข _ . -)'
              slotProps={{ inputLabel: { shrink: true }, htmlInput: { maxLength: 100 } }}
            />
          )}
          <TextField
            size='small'
            name='name'
            label='ชื่อ–นามสกุล'
            defaultValue={person?.name ?? ''}
            required
            slotProps={{ inputLabel: { shrink: true }, htmlInput: { maxLength: 200 } }}
          />
          <Select
            name='faculty'
            label='คณะ / วิทยาลัย'
            options={faculties}
            value={person?.faculty ?? ''}
            required
            empty='เลือกคณะ / วิทยาลัย'
          />
          <Select
            name='department'
            label='หน่วยงาน'
            options={departments}
            value={person?.department ?? ''}
            required
            empty='เลือกหน่วยงาน'
          />
          <TextField
            size='small'
            name='email'
            type='email'
            label='อีเมล'
            defaultValue={person?.email ?? ''}
            required
            slotProps={{ inputLabel: { shrink: true }, htmlInput: { maxLength: 200 } }}
          />
          <TextField
            size='small'
            name='phone'
            label='เบอร์โทรศัพท์'
            defaultValue={person?.phone ?? ''}
            required
            slotProps={{ inputLabel: { shrink: true }, htmlInput: { maxLength: 50 } }}
          />
        </div>
      </section>

      <Divider />

      <section className='form-section'>
        <h3 className='form-section-title'>2. บทบาทและสถานะการใช้งาน</h3>
        <div className='form-grid'>
          {canChangeRoleOrActive ? (
            <Select
              name='role'
              label='บทบาทในระบบ'
              value={role}
              required
              empty='เลือกบทบาท'
              onChange={v => {
                if (v === 'ADMIN' || v === 'USER') setRole(v)
              }}
              options={[
                { id: 'ADMIN', name: 'เจ้าหน้าที่กองแผนงาน (รับผิดชอบคำร้อง)' },
                { id: 'USER', name: 'บุคลากรทั่วไป (ส่งคำร้องเท่านั้น)' }
              ]}
            />
          ) : (
            <>
              <input type='hidden' name='role' value={role} />
              <TextField
                size='small'
                label='บทบาทในระบบ'
                value={role === 'ADMIN' ? 'เจ้าหน้าที่กองแผนงาน (รับผิดชอบคำร้อง)' : 'บุคลากรทั่วไป (ส่งคำร้องเท่านั้น)'}
                disabled
                helperText='ไม่สามารถเปลี่ยนบทบาทของบัญชีที่กำลังใช้งานอยู่ได้'
                slotProps={{ inputLabel: { shrink: true } }}
              />
            </>
          )}
        </div>

        {role === 'ADMIN' && (
          <Select name='staff_group' label='สายงานเจ้าหน้าที่' required empty='เลือกสายงาน'
            value={person?.staff_group ?? 'ALL'} options={Object.entries(staffGroups).map(([id,name]) => ({ id, name }))} />
        )}
        <p className='subtle'>
          {role === 'ADMIN'
            ? 'เจ้าหน้าที่กองแผนงานสามารถรับผิดชอบระบบสารสนเทศและดำเนินการกับคำร้องที่ระบบมอบหมายให้ได้'
            : 'บุคลากรทั่วไปสามารถส่งคำร้องและติดตามสถานะคำร้องของตนเองได้เท่านั้น (ไม่มีภาระงานรับผิดชอบคำร้อง)'}
        </p>

        <div className='status-check-list'>
          <div className='status-check-item'>
            {canChangeRoleOrActive ? (
              <label className='native-check'>
                <input type='checkbox' name='active' value='on' defaultChecked={person?.active ?? true} />
                <strong>เปิดใช้งานบัญชี</strong>
              </label>
            ) : (
              <>
                <input type='hidden' name='active' value='on' />
                <label className='native-check'>
                  <input type='checkbox' checked disabled readOnly />
                  <strong>เปิดใช้งานบัญชี</strong>
                </label>
              </>
            )}
            <span className='subtle'>หากปิด บุคลากรนี้จะไม่สามารถเข้าสู่ระบบได้ (ข้อมูลคำร้องเดิมยังคงอยู่)</span>
          </div>

          {role === 'ADMIN' && (
            <div className='status-check-item'>
              <label className='native-check'>
                <input type='checkbox' name='available' value='on' defaultChecked={person?.available ?? true} />
                <strong>พร้อมรับคำร้องใหม่</strong>
              </label>
              <span className='subtle'>
                หากปิด ระบบจะงดจ่ายคำร้องใหม่ให้เจ้าหน้าที่คนนี้ชั่วคราว (ยังจัดการงานที่ค้างอยู่ได้ตามปกติ)
              </span>
            </div>
          )}
        </div>
      </section>

      <Divider />

      {role === 'ADMIN' ? (
        <section className='form-section'>
          <input type='hidden' name='syncAssignments' value='1' />
          {selectedEntries.map(([id, mode]) => (
            <input key={id} type='hidden' name='assignments' value={id + ':' + mode} />
          ))}

          <div className='caption-row'>
            <div>
              <h3 className='form-section-title'>3. ภาระงานที่รับผิดชอบ (เลือกได้มากกว่า 1 ระบบ)</h3>
              <p className='subtle'>เลือกระบบที่เจ้าหน้าที่ดูแล พร้อมกำหนดว่าอยู่ในฐานะเจ้าหน้าที่หลักหรือสำรอง</p>
            </div>
            <div className='tag-row'>
              <Chip
                size='small'
                color='primary'
                variant='outlined'
                label={'เลือกแล้ว ' + selectedEntries.length + ' ระบบ'}
              />
              {selectedEntries.length > 0 && (
                <Chip
                  size='small'
                  variant='outlined'
                  label={'หลัก ' + primaryCount + ' · สำรอง ' + backupCount}
                />
              )}
            </div>
          </div>

          {selectedEntries.length > 0 && (
            <div className='tag-row'>
              {selectedEntries.map(([id, mode]) => {
                const label = (serviceMap.get(id)?.name ?? id) + ' (' + (mode === 'primary' ? 'หลัก' : 'สำรอง') + ')'

                return (
                  <Chip
                    key={id}
                    size='small'
                    label={label}
                    color={mode === 'primary' ? 'primary' : 'default'}
                    variant='outlined'
                    onDelete={blockedSet.has(id) ? undefined : () => toggleService(id)}
                  />
                )
              })}
            </div>
          )}

          <div className='actions'>
            <Button
              size='small'
              variant={filterMode === 'all' ? 'contained' : 'outlined'}
              onClick={() => setFilterMode('all')}
            >
              ทั้งหมด ({services.length})
            </Button>
            <Button
              size='small'
              variant={filterMode === 'selected' ? 'contained' : 'outlined'}
              onClick={() => setFilterMode('selected')}
            >
              ที่เลือกแล้ว ({selectedEntries.length})
            </Button>
            <Button
              size='small'
              variant={filterMode === 'unselected' ? 'contained' : 'outlined'}
              onClick={() => setFilterMode('unselected')}
            >
              ยังไม่เลือก ({services.length - selectedEntries.length})
            </Button>
          </div>

          <TextField
            size='small'
            label='ค้นหาระบบสารสนเทศ'
            placeholder='พิมพ์ชื่อระบบหรือรหัสระบบ เช่น SVC-1'
            value={query}
            onChange={e => setQuery(e.target.value)}
            slotProps={{ inputLabel: { shrink: true } }}
          />

          <div className='scroll-list workload-list'>
            {filteredServices.length ? (
              filteredServices.map(s => {
                const mode = selected[s.id]
                const isBlocked = blockedSet.has(s.id)

                return (
                  <div key={s.id} className={'workload-row' + (mode ? ' workload-row--selected' : '')}>
                    <label className='native-check'>
                      <input
                        type='checkbox'
                        checked={Boolean(mode)}
                        disabled={Boolean(mode && isBlocked)}
                        onChange={() => toggleService(s.id)}
                      />
                      <span>
                        <strong>{s.name}</strong> <span className='subtle'>({s.id})</span>
                        {!s.active && ' · ระบบปิดรับชั่วคราว'}
                        {isBlocked && ' · มีคำร้องค้าง (นำออกไม่ได้)'}
                      </span>
                    </label>
                    {mode && (
                      <select
                        className='workload-mode'
                        aria-label={'ระดับความรับผิดชอบ ' + s.name}
                        value={mode}
                        onChange={e => changeMode(s.id, e.target.value as 'primary' | 'backup')}
                      >
                        <option value='primary'>เจ้าหน้าที่หลัก</option>
                        <option value='backup'>เจ้าหน้าที่สำรอง</option>
                      </select>
                    )}
                  </div>
                )
              })
            ) : (
              <p className='subtle'>ไม่พบระบบสารสนเทศในเงื่อนไขที่เลือก</p>
            )}
          </div>
        </section>
      ) : (
        <Alert severity='info'>
          บทบาท &quot;บุคลากรทั่วไป&quot; ไม่มีการกำหนดภาระงานรับผิดชอบระบบ (หากต้องการมอบหมายระบบ กรุณาเปลี่ยนบทบาทเป็น
          &quot;เจ้าหน้าที่กองแผนงาน&quot;)
        </Alert>
      )}

      <div className='actions'>
        <Button
          type='submit'
          variant='contained'
          startIcon={<i className={person ? 'ri-save-line' : 'ri-user-add-line'} />}
        >
          {person ? 'บันทึกการแก้ไข' : 'เพิ่มเจ้าหน้าที่'}
        </Button>
        <Button variant='outlined' href={listPath}>
          ยกเลิก
        </Button>
      </div>
    </PostForm>
  )
}
