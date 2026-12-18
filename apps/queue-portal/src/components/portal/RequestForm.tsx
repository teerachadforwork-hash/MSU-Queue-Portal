'use client'
import { useRef, useState } from 'react'

import Link from 'next/link'

import { TextField, Button, Alert } from '@mui/material'

import { categoryGroups } from '@/domain/model'
import { PostForm, Select } from './Forms'

interface Choice {
  id: string
  name: string
}

export function RequestForm({
  services,
  categories,
  email,
  phone,
  attachmentNames,
  initial,
  formKey,
  back,
  policy
}: {
  services: (Choice & { scope: string; categories: string[] })[]
  categories: (Choice & { parent: string | null })[]
  email: string
  phone: string
  attachmentNames: string[]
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
  const [service, setService] = useState(services.find(s => s.id === initial?.service_id)?.id ?? '')
  const [subject, setSubject] = useState(initial?.subject ?? '')
  const [fileError, setFileError] = useState('')
  const [fileNames, setFileNames] = useState<string[]>([])
  const fileInput = useRef<HTMLInputElement>(null)

  const edits = initial?.edit
  const selected = services.find(s => s.id === service)
  const availableCategories = categories.filter(c => selected?.categories.includes(c.id))
  const currentCategory = initial?.service_id === service && availableCategories.find(c => c.id === initial.category_id)

  const defaultCategory = currentCategory
    ? currentCategory.id
    : availableCategories.length === 1
      ? availableCategories[0].id
      : ''

  const fileSlots = Math.max(0, 3 - attachmentNames.length)
  const extensions = policy.file_types.includes('jpg') ? [...policy.file_types, 'jpeg'] : policy.file_types

  function checkFiles(input: HTMLInputElement) {
    const files = Array.from(input.files ?? [])
    let message = ''

    if (files.length > fileSlots) message = 'เลือกได้อีกไม่เกิน ' + fileSlots + ' ไฟล์'
    else if (files.some(file => file.size > policy.file_mb * 1024 * 1024))
      message = 'แต่ละไฟล์ต้องมีขนาดไม่เกิน ' + policy.file_mb + ' MB'
    else if (files.some(file => !extensions.some(ext => file.name.toLowerCase().endsWith('.' + ext))))
      message = 'เลือกไฟล์ชนิด ' + extensions.join(', ')

    input.setCustomValidity(message)
    setFileError(message)
    setFileNames(files.map(file => file.name))
  }

  if (!services.length && !edits) {
    return (
      <div className='flow'>
        <Alert severity='info'>
          <strong>ยังไม่มีระบบที่พร้อมรับคำร้อง</strong>
          <p>ติดต่อกองแผนงานเพื่อสอบถามการเปิดรับเรื่อง หรือตรวจสอบคำร้องที่เคยส่งไว้</p>
        </Alert>
        <div>
          <Button href='/requests' variant='outlined'>
            ติดตามคำร้องของฉัน
          </Button>
        </div>
      </div>
    )
  }

  return (
    <PostForm
      action={edits ? 'update' : 'create'}
      back={back}
      confirm={
        edits
          ? 'บันทึกการแก้ไข ' + initial.id + ' และคำนวณคิวใหม่หรือไม่'
          : 'ส่งคำร้อง “' + subject.trim() + '” สำหรับ' + (selected?.name ?? '') + ' ให้กองแผนงานหรือไม่'
      }
      hidden={{
        key: formKey,
        ...(edits && initial ? { id: initial.id, view: 'personal', op: 'edit', version: initial.version } : {}),
        original: initial && !edits ? initial.id : ''
      }}
    >
      <fieldset className='request-fields'>
        <legend>เรื่องที่ต้องการติดต่อ</legend>
        <div className='form-grid'>
          {edits ? (
            <TextField
              id='request-service'
              label='ระบบสารสนเทศ'
              value={selected?.name ?? service}
              slotProps={{ input: { readOnly: true } }}
            />
          ) : (
            <Select
              id='request-service'
              name='service'
              label='ระบบสารสนเทศ'
              required
              value={service}
              options={services}
              empty='เลือกระบบสารสนเทศ'
              onChange={setService}
            />
          )}
          <TextField
            key={service}
            id='request-category'
            select
            size='small'
            required
            name='category'
            label='ประเภทคำร้อง'
            disabled={!availableCategories.length}
            defaultValue={defaultCategory}
            slotProps={{ select: { native: true }, inputLabel: { shrink: true } }}
          >
            <option value=''>{selected ? 'เลือกประเภทคำร้อง' : 'เลือกระบบสารสนเทศก่อน'}</option>
            {Object.entries(categoryGroups).map(([group, label]) => {
              const choices = availableCategories.filter(c => (c.parent ?? 'CG-GENERAL') === group)

              return choices.length > 0 && (
                <optgroup key={group} label={label}>
                  {choices.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
                </optgroup>
              )
            })}
          </TextField>
        </div>
        {selected?.scope && (
          <p className='service-scope'>
            <strong>ขอบเขตบริการ</strong> {selected.scope}
          </p>
        )}
        {selected && !availableCategories.length && (
          <Alert severity='info'>ระบบนี้ยังไม่มีประเภทคำร้องที่เปิดรับ</Alert>
        )}
      </fieldset>
      <fieldset className='request-fields'>
        <legend>ข้อมูลที่ต้องการแจ้ง</legend>
        <TextField
          id='request-subject'
          required
          name='subject'
          label='หัวข้อคำร้อง'
          inputProps={{ maxLength: 200 }}
          placeholder='เช่น บันทึกข้อมูลโครงการไม่ได้'
          value={subject}
          onChange={e => setSubject(e.target.value)}
        />
        <TextField
          id='request-description'
          required
          multiline
          minRows={4}
          name='description'
          label='รายละเอียดคำร้อง'
          helperText='ระบุสิ่งที่ต้องการให้ช่วย หากพบปัญหา โปรดบอกขั้นตอนและข้อความที่ระบบแสดง'
          inputProps={{ maxLength: 5000 }}
          defaultValue={initial?.description}
        />
      </fieldset>
      <fieldset className='request-fields'>
        <legend>ช่องทางติดต่อสำหรับคำร้องนี้</legend>
        <div className='form-grid'>
          <TextField required type='email' name='contact_email' label='อีเมล' autoComplete='email'
            defaultValue={email} slotProps={{ htmlInput: { maxLength: 254 } }} />
          <TextField required type='tel' name='contact_phone' label='เบอร์โทรศัพท์' autoComplete='tel'
            defaultValue={phone} slotProps={{ htmlInput: { maxLength: 50 } }} />
        </div>
      </fieldset>
      <fieldset className='request-fields'>
        <legend>เอกสารประกอบ (ถ้ามี)</legend>
        {attachmentNames.length > 0 && (
          <div>
            <strong>ไฟล์ที่แนบไว้แล้ว</strong>
            <ul className='request-files-list'>
              {attachmentNames.map((name, index) => (
                <li key={index}>{name}</li>
              ))}
            </ul>
          </div>
        )}
        {fileSlots > 0 ? (
          <div className='attachment-picker'>
            <label className='attachment-drop'>
              <input
                ref={fileInput}
                id='request-files'
                type='file'
                name='files'
                multiple
                aria-label='เลือกไฟล์แนบ'
                aria-describedby='attachment-help'
                aria-invalid={!!fileError}
                accept={extensions.map(t => '.' + t).join(',')}
                onChange={event => checkFiles(event.currentTarget)}
              />
              <i className='ri-upload-cloud-2-line' aria-hidden='true' />
              <span>
                <strong>เลือกไฟล์แนบ</strong>
                <span className='subtle' id='attachment-help'>
                  {extensions.join(', ').toUpperCase()} · สูงสุด {fileSlots} ไฟล์ ไฟล์ละไม่เกิน {policy.file_mb} MB
                </span>
              </span>
            </label>
            {fileError && <Alert severity='error'>{fileError}</Alert>}
            {!!fileNames.length && (
              <div className='caption-row'>
                <ul className='request-files-list' aria-live='polite'>
                  {fileNames.map((name, index) => (
                    <li key={index}>{name}</li>
                  ))}
                </ul>
                <Button
                  type='button'
                  size='small'
                  onClick={() => {
                    if (fileInput.current) {
                      fileInput.current.value = ''
                      checkFiles(fileInput.current)
                      fileInput.current.focus()
                    }
                  }}
                >
                  ล้างไฟล์ที่เลือก
                </Button>
              </div>
            )}
          </div>
        ) : (
          <p className='subtle'>แนบครบ 3 ไฟล์แล้ว</p>
        )}
      </fieldset>
      <div className='actions'>
        <Button variant='contained' type='submit' disabled={!availableCategories.length}>
          {edits ? 'บันทึกการแก้ไข' : 'ส่งคำร้อง'}
        </Button>
        <Button component={Link} href={initial ? '/requests/' + initial.id : '/requests'}>
          {initial ? 'กลับไปดูคำร้องเดิม' : 'กลับรายการคำร้อง'}
        </Button>
      </div>
    </PostForm>
  )
}
