import { createTheme } from '@mui/material/styles';

// Design tokens live here once. Components read them; they never hard-code colours.
const reducedMotionStyles = {
  '@media (prefers-reduced-motion: reduce)': {
    transition: 'none',
    '&:hover, &:active, &.Mui-focused': {
      transform: 'none',
    },
  },
};

export const theme = createTheme({
  palette: {
    primary: { main: '#4C35BB' },
    secondary: { main: '#08645F' },
    background: { default: '#EEF2F1', paper: '#FFFFFF' },
  },
  shape: { borderRadius: 12 },
  typography: {
    fontFamily: 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif',
    h4: { fontWeight: 800 },
    h6: { fontWeight: 700 },
  },
  components: {
    MuiButton: {
      defaultProps: { disableElevation: true },
      styleOverrides: {
        root: {
          textTransform: 'none',
          fontWeight: 700,
          transition: 'transform 280ms cubic-bezier(0.22, 1, 0.36, 1), box-shadow 280ms cubic-bezier(0.22, 1, 0.36, 1), background-color 280ms ease',
          '&:hover': {
            transform: 'translateY(-2px) scale(1.02)',
            boxShadow: '0 10px 22px rgba(11, 122, 65, 0.2)',
          },
          '&:active': {
            transform: 'translateY(0) scale(0.98)',
          },
          '&.Mui-disabled': {
            transform: 'none',
          },
          ...reducedMotionStyles,
        },
      },
    },
    MuiCard: {
      styleOverrides: {
        root: {
          transition: 'transform 320ms cubic-bezier(0.22, 1, 0.36, 1), box-shadow 320ms cubic-bezier(0.22, 1, 0.36, 1), border-color 320ms ease',
          '&:hover': {
            transform: 'translateY(-6px) scale(1.015)',
            borderColor: 'rgba(11, 122, 65, 0.35)',
            boxShadow: '0 18px 36px rgba(16, 40, 28, 0.14)',
          },
          ...reducedMotionStyles,
        },
      },
    },
    MuiCardActionArea: {
      styleOverrides: {
        root: {
          transition: 'background-color 240ms ease, transform 320ms cubic-bezier(0.22, 1, 0.36, 1)',
          '&:hover': {
            transform: 'scale(1.01)',
          },
          ...reducedMotionStyles,
        },
      },
    },
    MuiPaper: {
      styleOverrides: {
        outlined: {
          transition: 'transform 320ms cubic-bezier(0.22, 1, 0.36, 1), box-shadow 320ms cubic-bezier(0.22, 1, 0.36, 1), border-color 320ms ease',
          '&:hover': {
            borderColor: 'rgba(11, 122, 65, 0.28)',
            boxShadow: '0 12px 26px rgba(16, 40, 28, 0.1)',
          },
          ...reducedMotionStyles,
        },
      },
    },
    MuiOutlinedInput: {
      styleOverrides: {
        root: {
          transition: 'transform 240ms ease, box-shadow 240ms ease',
          '&:hover .MuiOutlinedInput-notchedOutline': {
            borderColor: '#0B7A41',
          },
          '&.Mui-focused': {
            transform: 'translateY(-1px)',
            boxShadow: '0 0 0 3px rgba(11, 122, 65, 0.12)',
          },
          ...reducedMotionStyles,
        },
      },
    },
  },
});
