import Dashboard from '@/components/portal/Dashboard'
import { cleanSearch } from '@/server/query'
import type { Search } from '@/server/query'

export default async function Page({ searchParams }: { searchParams: Promise<Search> }) {
  return <Dashboard view='personal' params={cleanSearch(await searchParams)} />
}
