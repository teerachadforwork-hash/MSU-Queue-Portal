import { notFound } from 'next/navigation'

import Listing from '@/components/portal/Listing'
import { adminAreas, cleanSearch } from '@/server/query'
import type { Search } from '@/server/query'

export const dynamicParams = false

export function generateStaticParams() {
  return adminAreas.filter(area => area !== 'requests').map(area => ({ area }))
}

export default async function Page({
  searchParams,
  params
}: {
  searchParams: Promise<Search>
  params: Promise<{ area: string }>
}) {
  const { area } = await params

  if (!adminAreas.includes(area)) notFound()

  return <Listing view='admin' area={area} params={cleanSearch(await searchParams)} />
}
