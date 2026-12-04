'use client'
import IconButton from '@mui/material/IconButton'

import useVerticalNav from '@menu/hooks/useVerticalNav'

export default function NavToggle() {
  const { toggleVerticalNav, isBreakpointReached, isToggled } = useVerticalNav()

  return isBreakpointReached ? (
    <IconButton
      aria-label='เปิดเมนูหลัก'
      aria-expanded={isToggled}
      aria-controls='portal-nav'
      onClick={() => toggleVerticalNav()}
    >
      <i className='ri-menu-line' />
    </IconButton>
  ) : null
}
