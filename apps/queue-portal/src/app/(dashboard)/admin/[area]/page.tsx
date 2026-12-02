import Listing from '@/components/portal/Listing'
import { cleanSearch } from '@/server/query'
import type { Search } from '@/server/query'

export default async function Page({
  searchParams,
  params
}: {
  searchParams: Promise<Search>
  params: Promise<{ area: string }>
}) {
  return <Listing view='admin' area={(await params).area} params={cleanSearch(await searchParams)} />
}
