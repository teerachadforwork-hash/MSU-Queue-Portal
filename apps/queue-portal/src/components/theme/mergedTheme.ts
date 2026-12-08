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
          background: { default: '#D6DEF1', paper: '#FFFFFF' },
          text: { primary: '#182230', secondary: '#475467', disabled: '#667085' },
          divider: '#D8E0EA',
          success: { main: '#15803D', light: '#22A447', dark: '#166534', contrastText: '#FFFFFF' },
          warning: { main: '#A45200', light: '#C56A00', dark: '#813B00', contrastText: '#FFFFFF' },
          error: { main: '#B42318', light: '#D92D20', dark: '#912018', contrastText: '#FFFFFF' },
          info: { main: '#0369A1', light: '#0EA5E9', dark: '#075985', contrastText: '#FFFFFF' },
          secondary: { main: '#475569' }
        }
      },
      dark: {
        palette: {
          background: { default: '#111827', paper: '#1B2535' },
          text: { primary: '#F2F4F7', secondary: '#C0CAD8', disabled: '#98A2B3' },
          divider: '#364152',
          success: { main: '#4ADE80', light: '#86EFAC', dark: '#22C55E', contrastText: '#102318' },
          warning: { main: '#FBBF24', light: '#FCD34D', dark: '#F59E0B', contrastText: '#302300' },
          error: { main: '#F87171', light: '#FCA5A5', dark: '#EF4444', contrastText: '#321010' },
          info: { main: '#38BDF8', light: '#7DD3FC', dark: '#0EA5E9', contrastText: '#082535' },
          secondary: { main: '#C0CAD8', contrastText: '#182230' }
        }
      }
    },
    shape: { borderRadius: 10 },
    typography: {
      fontFamily: 'Mornamchi, Tahoma, sans-serif',
      fontSize: 15,
      h1: { fontWeight: 700, lineHeight: 1.25 },
      h2: { fontWeight: 700, lineHeight: 1.3 },
      h3: { fontWeight: 700, lineHeight: 1.35 },
      h4: { fontWeight: 700, lineHeight: 1.4 },
      h5: { fontWeight: 700, lineHeight: 1.45 },
      h6: { fontWeight: 700, lineHeight: 1.5 },
      body1: { lineHeight: 1.65 },
      body2: { fontSize: '0.9rem', lineHeight: 1.6 },
      button: { fontSize: '0.95rem', fontWeight: 600 }
    },
    components: {
      MuiCard: {
        styleOverrides: {
          root: {
            backgroundColor: 'var(--mui-palette-background-paper)',
            boxShadow: '0 3px 14px rgb(16 24 40 / 0.08)',
            border: '1px solid var(--mui-palette-divider)'
          }
        }
      },
      MuiButton: {
        defaultProps: { disableElevation: true },
        styleOverrides: {
          root: {
            textTransform: 'none',
            fontWeight: 600,
            transition:
              'color 160ms ease, background-color 160ms ease, border-color 160ms ease, box-shadow 160ms ease, transform 160ms ease',
            '&:not(.Mui-disabled):hover': {
              boxShadow: '0 3px 10px rgb(23 54 93 / 0.16)',
              transform: 'translateY(-1px)'
            }
          },
          contained: {
            '&:not(.Mui-disabled):hover': {
              boxShadow: '0 3px 10px rgb(23 54 93 / 0.16)'
            }
          }
        }
      },
      MuiIconButton: {
        styleOverrides: {
          root: {
            transition: 'color 150ms ease, background-color 150ms ease'
          }
        }
      },
      MuiTableCell: {
        styleOverrides: {
          head: { fontWeight: 700, color: 'var(--mui-palette-text-primary)' },
          body: { color: 'var(--mui-palette-text-secondary)' }
        }
      }
    }
  })
}
