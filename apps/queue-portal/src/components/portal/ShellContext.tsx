'use client'
import { createContext, useContext } from 'react'
import type { ReactNode } from 'react'

type Shell = { name: string; role: string; groups: { name: string; items: string[][] }[] }
const Portal = createContext<Shell>({ name: '', role: '', groups: [] })

export function ShellContext({ value, children }: { value: Shell; children: ReactNode }) {
  return <Portal.Provider value={value}>{children}</Portal.Provider>
}

export const usePortal = () => useContext(Portal)
