'use client'
import { useState } from 'react'

import { TextField, Button, Alert } from '@mui/material'

import { PostForm, Select } from './Forms'

interface Choice {
  id: string
  name: string
}

export function RequestForm({
  services,
  categories,
  initial,
  formKey,
  back,
  policy
}: {
  services: (Choice & { categories: string[] })[]
  categories: Choice[]
  initial?: {
    id: string
    service_id: string
    category_id: string
    subject: string
    description: string
    version: number
    edit: boolean
  }
  formKey: string
  back: string
  policy: { file_mb: number; file_types: string[] }
}) {
  const [service, setService] = useState(initial?.service_id ?? '')

  const edits = initial?.edit,
    selected = services.find(s => s.id === service)

  
return (
    <PostForm
      action={edits ? 'update' : 'create'}
      back={back}
      confirm={edits ? 'บันทึกการแก้ไขและคำนวณคิวใหม่หรือไม่' : 'ส่งคำร้องนี้ให้กองแผนงานหรือไม่'}
      hidden={{
        key: formKey,
        ...(edits && initial ? { id: initial.id, view: 'personal', op: 'edit', version: initial.version } : {}),
        original: initial && !edits ? initial.id : ''
      }}
    >
      <div className='form-grid'>
        {edits ? (
          <TextField label='ระบบสารสนเทศ' value={selected?.name ?? service} slotProps={{ input: { readOnly: true } }} />
        ) : (
          <Select
            name='service'
            label='ระบบสารสนเทศ'
            required
            value={service}
            options={services}
            empty='เลือกระบบสารสนเทศ'
            onChange={setService}
          />
        )}
        <Select
          key={service}
          required
          name='category'
          label='ประเภทคำร้อง'
          empty='เลือกประเภทคำร้อง'
          value={initial?.service_id === service ? initial.category_id : ''}
          options={categories.filter(c => selected?.categories.includes(c.id))}
        />
      </div>
      <TextField
        required
        name='subject'
        label='หัวข้อคำร้อง'
        inputProps={{ maxLength: 200 }}
        defaultValue={initial?.subject}
      />
      <TextField
        required
        multiline
        minRows={4}
        name='description'
        label='รายละเอียดคำร้อง'
        inputProps={{ maxLength: 5000 }}
        defaultValue={initial?.description}
      />
      <TextField
        name='files'
        type='file'
        label='ไฟล์แนบ (ถ้ามี)'
        helperText={'รวมไม่เกิน 3 ไฟล์ ไฟล์ละ ' + policy.file_mb + ' MB · ' + policy.file_types.join(', ')}
        slotProps={{
          inputLabel: { shrink: true },
          htmlInput: { multiple: true, accept: policy.file_types.map(t => '.' + t).join(',') }
        }}
      />
      {!services.length && <Alert severity='info'>ยังไม่มีระบบที่พร้อมรับคำร้อง</Alert>}
      <div className='actions'>
        <Button variant='contained' type='submit' disabled={!selected}>
          {edits ? 'บันทึกการแก้ไข' : 'ส่งคำร้อง'}
        </Button>
        <Button href={edits ? '/requests/' + initial?.id : '/requests'}>กลับรายการ</Button>
      </div>
    </PostForm>
  )
}
