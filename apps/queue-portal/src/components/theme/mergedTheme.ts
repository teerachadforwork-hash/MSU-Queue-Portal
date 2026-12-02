import { deepmerge } from '@mui/utils'
import type { Theme } from '@mui/material/styles'

import type { Settings } from '@core/contexts/settingsContext'
import type { SystemMode } from '@core/types'
import coreTheme from '@core/theme'

export default function mergedTheme(settings: Settings, mode: SystemMode, direction: Theme['direction']) {
  return deepmerge(coreTheme(settings, mode, direction), {
    colorSchemes: {
      light: {
        palette: {
          background: { default: '#F8FAFC', paper: '#FFFFFF' },
          text: { primary: '#1E293B', secondary: '#475569' },
          divider: '#E2E8F0',
          success: { main: '#15803D' },
          warning: { main: '#A45200' },
          error: { main: '#BB2828' },
          secondary: { main: '#475569' }
        }
      }
    },
    shape: { borderRadius: 10 },
    typography: { h4: { fontWeight: 700 }, h5: { fontWeight: 700 }, body1: { lineHeight: 1.65 } },
    components: {
      MuiCard: { styleOverrides: { root: { boxShadow: 'none', border: '1px solid #E2E8F0' } } },
      MuiButton: {
        defaultProps: { disableElevation: true },
        styleOverrides: { root: { textTransform: 'none', fontWeight: 600 } }
      }
    }
  })
}
