'use client'
import { useEffect, useId, useRef, useState } from 'react'
import type { ReactNode, FormEvent } from 'react'

import { Button, Dialog, DialogActions, DialogContent, DialogTitle, LinearProgress, TextField } from '@mui/material'

export function PostForm({
  action,
  back,
  children,
  confirm,
  hidden = {},
  className = 'flow'
}: {
  action: string
  back: string
  children: ReactNode
  confirm?: string
  hidden?: Record<string, string | number>
  className?: string
}) {
  const ref = useRef<HTMLFormElement>(null),
    approved = useRef(false),
    locked = useRef(false)

  const [busy, setBusy] = useState(false),
    [open, setOpen] = useState(false)

  const descriptionId = useId()

  useEffect(() => {
    if (!busy) return

    function restore() {
      locked.current = false
      approved.current = false
      setBusy(false)
    }

    window.addEventListener('pageshow', restore)

    return () => window.removeEventListener('pageshow', restore)
  }, [busy])

  function send(event: FormEvent) {
    if (locked.current) {
      event.preventDefault()

      return
    }

    if (confirm && !approved.current) {
      event.preventDefault()
      setOpen(true)

      return
    }

    locked.current = true
    setBusy(true)
  }

  return (
    <>
      <form
        ref={ref}
        action={'/api/portal/' + action}
        method='post'
        encType='multipart/form-data'
        onSubmit={send}
        aria-busy={busy}
        className={className}
      >
        <input type='hidden' name='back' value={back} />
        {Object.entries(hidden).map(([k, v]) => (
          <input key={k} type='hidden' name={k} value={v} />
        ))}
        {children}
      </form>
      {busy && (
        <div className='form-progress'>
          <LinearProgress aria-label={action === 'login' ? 'กำลังเข้าสู่ระบบ' : 'กำลังบันทึก'} />
        </div>
      )}
      <Dialog aria-describedby={descriptionId} open={open} onClose={() => setOpen(false)}>
        <DialogTitle>ยืนยันการดำเนินการ</DialogTitle>
        <DialogContent id={descriptionId}>{confirm}</DialogContent>
        <DialogActions>
          <Button autoFocus onClick={() => setOpen(false)}>
            กลับไปตรวจสอบ
          </Button>
          <Button
            variant='contained'
            onClick={() => {
              approved.current = true
              setOpen(false)
              ref.current?.requestSubmit()
            }}
          >
            ยืนยัน
          </Button>
        </DialogActions>
      </Dialog>
    </>
  )
}

export function Select({
  id,
  name,
  label,
  options,
  value = '',
  required = false,
  disabled = false,
  empty = 'ทั้งหมด',
  onChange
}: {
  id?: string
  name: string
  label: string
  options: { id: string; name: string }[]
  value?: string
  required?: boolean
  disabled?: boolean
  empty?: string
  onChange?: (v: string) => void
}) {
  return (
    <TextField
      select
      fullWidth
      size='small'
      id={id}
      name={name}
      label={label}
      required={required}
      disabled={disabled}
      defaultValue={value}
      onChange={e => onChange?.(e.target.value)}
      slotProps={{ select: { native: true }, inputLabel: { shrink: true } }}
    >
      <option value=''>{empty}</option>
      {options.map(x => (
        <option key={x.id} value={x.id}>
          {x.name}
        </option>
      ))}
    </TextField>
  )
}

export function Print() {
  return (
    <Button variant='outlined' onClick={() => window.print()}>
      พิมพ์รายงาน
    </Button>
  )
}
