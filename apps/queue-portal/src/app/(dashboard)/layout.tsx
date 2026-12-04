import type { ChildrenType } from '@core/types'
import VerticalLayout from '@layouts/VerticalLayout'
import Providers from '@components/Providers'
import Navigation from '@components/layout/vertical/Navigation'
import Navbar from '@components/layout/vertical/Navbar'
import { getMode } from '@core/utils/serverHelpers'
import { requireUser } from '@/server/auth'
import { navigation } from '@/configs/portalNavigation'
import { ShellContext } from '@/components/portal/ShellContext'

export default async function Layout({ children }: ChildrenType) {
  const p = await requireUser()

  return (
    <Providers direction='ltr'>
      <ShellContext value={{ name: p.name, role: p.role, groups: navigation(p) }}>
        <a href='#workspace' className='skip'>
          ข้ามไปยังเนื้อหา
        </a>
        <VerticalLayout navigation={<Navigation mode={await getMode()} />} navbar={<Navbar />}>
          <div id='workspace' tabIndex={-1} className='workspace'>
            {children}
          </div>
        </VerticalLayout>
      </ShellContext>
    </Providers>
  )
}
