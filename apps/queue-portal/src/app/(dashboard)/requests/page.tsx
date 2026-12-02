import Listing from '@/components/portal/Listing'
import { cleanSearch } from '@/server/query'
import type { Search } from '@/server/query'

export default async function Page({ searchParams }: { searchParams: Promise<Search> }) {
  return <Listing view='personal' area={'requests'} params={cleanSearch(await searchParams)} />
}
