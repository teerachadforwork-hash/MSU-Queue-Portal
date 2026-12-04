'use client'

import { useId, useState } from 'react'

import { IconButton, Menu, MenuItem, Tooltip } from '@mui/material'

import type { Mode } from '@core/types'
import { useSettings } from '@core/hooks/useSettings'

const modes = {
  light: ['สว่าง', 'ri-sun-line'],
  dark: ['มืด', 'ri-moon-clear-line'],
  system: ['ตามการตั้งค่าอุปกรณ์', 'ri-computer-line']
} satisfies Record<Mode, [string, string]>

export default function ModeDropdown() {
  const { settings, updateSettings } = useSettings()
  const [anchor, setAnchor] = useState<HTMLButtonElement | null>(null)
  const menuId = useId()
  const current = settings.mode ?? 'system'

  return (
    <>
      <Tooltip title='โหมดการแสดงผล'>
        <IconButton
          aria-label={'โหมดการแสดงผล ' + modes[current][0]}
          aria-haspopup='menu'
          aria-expanded={!!anchor}
          aria-controls={anchor ? menuId : undefined}
          onClick={e => setAnchor(e.currentTarget)}
        >
          <i aria-hidden='true' className={modes[current][1]} />
        </IconButton>
      </Tooltip>
      <Menu
        anchorEl={anchor}
        open={!!anchor}
        onClose={() => setAnchor(null)}
        slotProps={{ list: { id: menuId, 'aria-label': 'โหมดการแสดงผล' } }}
      >
        {(Object.keys(modes) as Mode[]).map(mode => (
          <MenuItem
            key={mode}
            className='gap-3'
            role='menuitemradio'
            aria-checked={current === mode}
            selected={current === mode}
            onClick={() => {
              updateSettings({ mode })
              setAnchor(null)
            }}
          >
            <i aria-hidden='true' className={modes[mode][1]} />
            {modes[mode][0]}
          </MenuItem>
        ))}
      </Menu>
    </>
  )
}
