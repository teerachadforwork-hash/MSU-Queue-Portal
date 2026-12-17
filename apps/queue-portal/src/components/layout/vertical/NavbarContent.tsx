'use client'
import { usePathname, useRouter } from 'next/navigation'

import { Button, IconButton, MenuItem, Select, Tooltip } from '@mui/material'

import { usePortal } from '@/components/portal/ShellContext'
import ModeDropdown from '@components/layout/shared/ModeDropdown'
import Link from '@components/Link'
import NavToggle from './NavToggle'

export default function NavbarContent() {
  const p = usePortal()
  const pathname = usePathname()
  const router = useRouter()
  const workspace = pathname.startsWith('/admin') ? 'staff' : 'personal'

  return (
    <div className='topline'>
      <div>
        <NavToggle />
        <i aria-hidden='true' className='ri-government-line' />
        <span className='office-name'>
          กองแผนงาน <span className='university'>มหาวิทยาลัยมหาสารคาม</span>
        </span>
      </div>
      <div>
        <ModeDropdown />
        {p.role === 'ADMIN' && (
          <Select
            className='workspace-switch'
            value={workspace}
            size='small'
            inputProps={{ 'aria-label': 'เลือกพื้นที่ใช้งาน' }}
            onChange={event => router.push(event.target.value === 'staff' ? '/admin' : '/home')}
            sx={{ minWidth: { xs: 104, sm: 132 } }}
          >
            <MenuItem value='personal'>พื้นที่บุคลากร</MenuItem>
            <MenuItem value='staff'>พื้นที่เจ้าหน้าที่</MenuItem>
          </Select>
        )}
        <Button
          component={Link}
          className='profile-link'
          href='/profile'
          color='inherit'
          aria-label={'ข้อมูลส่วนตัวของ ' + p.name}
        >
          <span aria-hidden='true' className='user-avatar'>
            {p.name.trim().charAt(0)}
          </span>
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
