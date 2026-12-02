'use client'
import { useMemo, useState } from 'react'

import { Alert, Button, Chip, TextField } from '@mui/material'

import type { Person } from '@/domain/model'
import { PostForm, Select } from './Forms'

type Choice = { id: string; name: string }
type ServiceChoice = { id: string; name: string; active: boolean }
type AssignmentItem = { service: string; primary_staff: boolean }

export function StaffForm({
  person,
  back,
  faculties,
  departments,
  services,
  initialAssignments,
  canChangeRoleOrActive,
  blockedServices
}: {
  person?: Person
  back: string
  faculties: Choice[]
  departments: Choice[]
  services: ServiceChoice[]
  initialAssignments: AssignmentItem[]
  canChangeRoleOrActive: boolean
  blockedServices: string[]
}) {
  const [role, setRole] = useState<'ADMIN' | 'USER'>(person?.role ?? 'ADMIN')
  const [query, setQuery] = useState('')

  const [selected, setSelected] = useState<Record<string, 'primary' | 'backup'>>(() =>
    Object.fromEntries(initialAssignments.map(a => [a.service, a.primary_staff ? 'primary' : 'backup']))
  )

  const blockedSet = useMemo(() => new Set(blockedServices), [blockedServices])

  const serviceMap = useMemo(() => new Map(services.map(s => [s.id, s])), [services])

  const filteredServices = useMemo(() => {
    const q = query.trim().toLowerCase()

    return q ? services.filter(s => (s.id + ' ' + s.name).toLowerCase().includes(q)) : services
  }, [services, query])

  const selectedEntries = Object.entries(selected)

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
      <div className='form-grid'>
        {person ? (
          <TextField
            size='small'
            label='รหัสพนักงาน'
            value={person.id}
            disabled
            slotProps={{ inputLabel: { shrink: true } }}
          />
        ) : (
          <TextField
            size='small'
            name='id'
            label='รหัสพนักงาน'
            required
            slotProps={{ inputLabel: { shrink: true } }}
            inputProps={{ maxLength: 100 }}
          />
        )}
        <TextField
          size='small'
          name='name'
          label='ชื่อ–นามสกุล'
          defaultValue={person?.name ?? ''}
          required
          slotProps={{ inputLabel: { shrink: true } }}
          inputProps={{ maxLength: 200 }}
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
          slotProps={{ inputLabel: { shrink: true } }}
          inputProps={{ maxLength: 200 }}
        />
        <TextField
          size='small'
          name='phone'
          label='เบอร์โทรศัพท์'
          defaultValue={person?.phone ?? ''}
          required
          slotProps={{ inputLabel: { shrink: true } }}
          inputProps={{ maxLength: 50 }}
        />
        {canChangeRoleOrActive ? (
          <Select
            name='role'
            label='บทบาท'
            value={role}
            required
            empty='เลือกบทบาท'
            onChange={v => {
              if (v === 'ADMIN' || v === 'USER') setRole(v)
            }}
            options={[
              { id: 'ADMIN', name: 'เจ้าหน้าที่กองแผนงาน' },
              { id: 'USER', name: 'บุคลากร' }
            ]}
          />
        ) : (
          <>
            <input type='hidden' name='role' value={role} />
            <TextField
              size='small'
              label='บทบาท'
              value={role === 'ADMIN' ? 'เจ้าหน้าที่กองแผนงาน' : 'บุคลากร'}
              disabled
              slotProps={{ inputLabel: { shrink: true } }}
            />
          </>
        )}
      </div>

      <div className='tag-row'>
        {canChangeRoleOrActive ? (
          <label className='native-check'>
            <input type='checkbox' name='active' value='on' defaultChecked={person?.active ?? true} />
            เปิดใช้งานบัญชี
          </label>
        ) : (
          <>
            <input type='hidden' name='active' value='on' />
            <label className='native-check'>
              <input type='checkbox' checked disabled readOnly />
              เปิดใช้งานบัญชี
            </label>
          </>
        )}
        {role === 'ADMIN' && (
          <label className='native-check'>
            <input type='checkbox' name='available' value='on' defaultChecked={person?.available ?? true} />
            พร้อมรับคำร้องใหม่
          </label>
        )}
      </div>

      {role === 'ADMIN' ? (
        <div className='flow'>
          <input type='hidden' name='syncAssignments' value='1' />
          {selectedEntries.map(([id, mode]) => (
            <input key={id} type='hidden' name='assignments' value={id + ':' + mode} />
          ))}

          <div className='caption-row'>
            <strong>ภาระงานที่รับผิดชอบ (เลือกได้มากกว่า 1 งาน)</strong>
            <Chip size='small' color='primary' variant='outlined' label={'เลือกแล้ว ' + selectedEntries.length + ' งาน'} />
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

          <TextField
            size='small'
            label='ค้นหาระบบสารสนเทศเพื่อกำหนดภาระงาน'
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
                  <div key={s.id} className='workload-row'>
                    <label className='native-check'>
                      <input
                        type='checkbox'
                        checked={Boolean(mode)}
                        disabled={Boolean(mode && isBlocked)}
                        onChange={() => toggleService(s.id)}
                      />
                      <span>
                        {s.name}
                        {!s.active && ' (ระงับ)'}
                        {isBlocked && ' (มีงานค้าง)'}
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
              <p className='subtle'>ไม่พบระบบสารสนเทศที่ตรงกับคำค้นหา</p>
            )}
          </div>
        </div>
      ) : (
        <Alert severity='info'>
          บทบาทบุคลากรไม่มีภาระงานรับผิดชอบคำร้อง (หากต้องการกำหนดภาระงาน ให้เลือกบทบาท &quot;เจ้าหน้าที่กองแผนงาน&quot;)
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
        {person && (
          <Button variant='outlined' href='/admin/manage/staff'>
            ยกเลิก
          </Button>
        )}
      </div>
    </PostForm>
  )
}
