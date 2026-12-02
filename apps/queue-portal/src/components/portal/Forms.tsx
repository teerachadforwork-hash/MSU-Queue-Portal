'use client'
import { useRef, useState } from 'react'
import type { ReactNode, FormEvent } from 'react'

import { Button, Dialog, DialogActions, DialogContent, DialogTitle, TextField } from '@mui/material'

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
        {busy && <span role='status'>กำลังบันทึก…</span>}
      </form>
      <Dialog open={open} onClose={() => setOpen(false)}>
        <DialogTitle>ยืนยันการดำเนินการ</DialogTitle>
        <DialogContent>{confirm}</DialogContent>
        <DialogActions>
          <Button onClick={() => setOpen(false)}>กลับไปตรวจสอบ</Button>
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
  name,
  label,
  options,
  value = '',
  required = false,
  empty = 'ทั้งหมด',
  onChange
}: {
  name: string
  label: string
  options: { id: string; name: string }[]
  value?: string
  required?: boolean
  empty?: string
  onChange?: (v: string) => void
}) {
  return (
    <TextField
      select
      fullWidth
      size='small'
      name={name}
      label={label}
      required={required}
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
