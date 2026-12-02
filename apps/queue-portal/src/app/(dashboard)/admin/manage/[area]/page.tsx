import Manage from '@/components/portal/Manage'
import { cleanSearch } from '@/server/query'
import type { Search } from '@/server/query'

export default async function Page({
  params,
  searchParams
}: {
  params: Promise<{ area: string }>
  searchParams: Promise<Search>
}) {
  return <Manage area={(await params).area} q={cleanSearch(await searchParams)} />
}
