'use client'
import { Button, Tooltip, IconButton } from '@mui/material'

import { usePortal } from '@/components/portal/ShellContext'
import ModeDropdown from '@components/layout/shared/ModeDropdown'
import NavToggle from './NavToggle'

export default function NavbarContent() {
  const p = usePortal()

  
return (
    <div className='topline'>
      <div>
        <NavToggle />
        <i className='ri-government-line' />
        <span>
          กองแผนงาน <span className='university'>มหาวิทยาลัยมหาสารคาม</span>
        </span>
      </div>
      <div>
        <ModeDropdown />
        <Button href='/profile' color='inherit'>
          <i className='ri-account-circle-line' />
          <span className='user-name'>{p.name}</span>
        </Button>
        <form action='/api/portal/logout' method='post'>
          <Tooltip title='ออกจากระบบ'>
            <IconButton type='submit' aria-label='ออกจากระบบ'>
              <i className='ri-logout-box-r-line' />
            </IconButton>
          </Tooltip>
        </form>
      </div>
    </div>
  )
}
