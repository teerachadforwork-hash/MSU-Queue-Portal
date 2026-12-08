'use client'

import type { KeyboardEvent, MouseEvent, ReactNode } from 'react'

import { useRouter } from 'next/navigation'

import { TableRow } from '@mui/material'

function isInteractiveTarget(target: EventTarget | null, currentTarget: EventTarget) {
  return target !== currentTarget && target instanceof Element && Boolean(target.closest('a,button,input,select,textarea'))
}

export default function ClickableRequestRow({
  id,
  href,
  children
}: {
  id: string
  href: string
  children: ReactNode
}) {
  const router = useRouter()

  const openRow = (event: MouseEvent<HTMLTableRowElement>) => {
    if (!isInteractiveTarget(event.target, event.currentTarget)) router.push(href)
  }

  const openRowFromKeyboard = (event: KeyboardEvent<HTMLTableRowElement>) => {
    if (event.target !== event.currentTarget || !['Enter', ' '].includes(event.key)) return

    event.preventDefault()
    router.push(href)
  }

  return (
    <TableRow
      hover
      role='row'
      tabIndex={0}
      aria-label={`เปิดคำร้อง ${id}`}
      onClick={openRow}
      onKeyDown={openRowFromKeyboard}
    >
      {children}
    </TableRow>
  )
}
