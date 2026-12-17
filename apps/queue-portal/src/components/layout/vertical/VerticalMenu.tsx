import { usePathname } from 'next/navigation'

import { useTheme } from '@mui/material/styles'

import { Menu, MenuItem, MenuSection } from '@menu/vertical-menu'
import useVerticalNav from '@menu/hooks/useVerticalNav'
import menuItemStyles from '@core/styles/vertical/menuItemStyles'
import menuSectionStyles from '@core/styles/vertical/menuSectionStyles'
import { usePortal } from '@/components/portal/ShellContext'
import { visibleNavigation } from '@/configs/portalNavigation'

export default function VerticalMenu({
  scrollMenu
}: {
  scrollMenu: (container: React.UIEvent<HTMLDivElement>, perfect: boolean) => void
}) {
  const nav = useVerticalNav(),
    theme = useTheme(),
    pathname = usePathname(),
    { groups, role } = usePortal()

  const visibleGroups = visibleNavigation(groups, role, pathname)

  return (
    <div className='bs-full overflow-y-auto overflow-x-hidden' onScroll={e => scrollMenu(e, false)}>
      <Menu menuItemStyles={menuItemStyles(nav, theme)} menuSectionStyles={menuSectionStyles(nav, theme)}>
        {visibleGroups.map(group => (
          <MenuSection key={group.name} label={group.name}>
            {group.items.map(([href, label, icon]) => {
              const isDetail =
                href.endsWith('/requests') && pathname.startsWith(href + '/') && pathname !== '/requests/new'

              return (
                <MenuItem
                  key={href}
                  href={href}
                  {...(isDetail ? { exactMatch: false, activeUrl: href } : { exactMatch: true })}
                  icon={<i aria-hidden='true' className={'ri-' + icon + '-line'} />}
                >
                  {label}
                </MenuItem>
              )
            })}
          </MenuSection>
        ))}
      </Menu>
    </div>
  )
}
