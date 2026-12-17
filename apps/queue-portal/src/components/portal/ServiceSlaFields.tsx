'use client'

import { useState } from 'react'

import { TextField } from '@mui/material'

import { priorities } from '@/domain/model'
import type { Policy, Priority, Service } from '@/domain/model'
import { Select } from './Forms'

export default function ServiceSlaFields({
  services,
  defaults
}: {
  services: Pick<Service, 'id' | 'name' | 'sla_hours'>[]
  defaults: Policy['sla_hours']
}) {
  const [id, setId] = useState('')
  const service = services.find(item => item.id === id)

  return (
    <>
      <Select name='id' label='ระบบ' options={services} empty='เลือกระบบสารสนเทศ' onChange={setId} required />
      {service && (
        <div className='form-grid' key={service.id}>
          <input type='hidden' name='previousSla' value={JSON.stringify(service.sla_hours)} />
          {(Object.keys(priorities) as Priority[]).map(level => (
            <TextField
              key={level}
              name={level}
              type='number'
              size='small'
              label={'ชั่วโมง SLA ระดับ' + priorities[level]}
              defaultValue={service.sla_hours[level] ?? ''}
              helperText={'เว้นว่างเพื่อใช้ค่ากลาง ' + defaults[level] + ' ชั่วโมง'}
              slotProps={{ htmlInput: { min: 1, max: 2000, step: 1 }, inputLabel: { shrink: true } }}
            />
          ))}
        </div>
      )}
    </>
  )
}
