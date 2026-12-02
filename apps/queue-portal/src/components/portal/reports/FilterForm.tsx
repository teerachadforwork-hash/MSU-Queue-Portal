'use client'
export { default as ReportLink } from 'next/link'
import { useEffect, useRef, useTransition } from 'react'
import type { ReactNode } from 'react'

import { useRouter } from 'next/navigation'

import { LinearProgress } from '@mui/material'

export default function FilterForm({ children, anchor = '' }: { children: ReactNode; anchor?: string }) {
  const router = useRouter()
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const [pending, startTransition] = useTransition()

  useEffect(() => () => clearTimeout(timer.current), [])

  function apply(form: HTMLFormElement) {
    clearTimeout(timer.current)
    if (!form.reportValidity()) return
    const params = new URLSearchParams()

    new FormData(form).forEach((value, key) => {
      if (typeof value === 'string' && value) params.set(key, value)
    })
    const href = '/admin/reports' + (params.size ? '?' + params : '') + anchor

    startTransition(() => router.replace(href, { scroll: false }))
  }

  
return (
    <form
      action='/admin/reports'
      method='get'
      className='flow'
      aria-busy={pending}
      onSubmit={e => {
        e.preventDefault()
        apply(e.currentTarget)
      }}
      onChange={e => {
        const form = e.currentTarget

        clearTimeout(timer.current)
        timer.current = setTimeout(() => apply(form), e.target instanceof HTMLSelectElement ? 50 : 600)
      }}
    >
      {children}
      {pending && <LinearProgress aria-label='กำลังปรับรายงาน' />}
    </form>
  )
}
