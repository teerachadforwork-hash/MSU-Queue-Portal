import Detail from '@/components/portal/Detail'
import { cleanSearch } from '@/server/query'
import type { Search } from '@/server/query'

export default async function Page({
  params,
  searchParams
}: {
  params: Promise<{ id: string }>
  searchParams: Promise<Search>
}) {
  return <Detail id={(await params).id} view='personal' params={cleanSearch(await searchParams)} />
}
