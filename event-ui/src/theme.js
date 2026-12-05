import { createTheme } from '@mui/material/styles';

const easing = 'cubic-bezier(0.22, 1, 0.36, 1)';
const transition = `340ms ${easing}`;

const reducedMotionStyles = {
  '@media (prefers-reduced-motion: reduce)': {
    transition: 'none',
    animation: 'none',
    '&:hover, &:active, &.Mui-focused': {
      transform: 'none',
    },
  },
};

export const theme = createTheme({
  palette: {
    mode: 'light',
    primary: {
      main: '#4c35bb',
      dark: '#322283',
      light: '#7968d5',
      contrastText: '#ffffff',
    },
    secondary: {
      main: '#08645f',
      dark: '#064c48',
      light: '#3a8983',
      contrastText: '#ffffff',
    },
    background: {
      default: '#eee9f2',
      paper: 'rgba(255, 255, 255, 0.91)',
    },
    text: {
      primary: '#18213b',
      secondary: '#52617a',
    },
    divider: 'rgba(76, 53, 187, 0.16)',
    success: { main: '#16845b' },
    error: { main: '#c43d52' },
    warning: { main: '#a76b12' },
    info: { main: '#2675a8' },
  },

  shape: {
    borderRadius: 14,
  },

  typography: {
    fontFamily: 'Inter, "Segoe UI", Arial, sans-serif',
    h1: { fontWeight: 800, letterSpacing: '-0.035em' },
    h2: { fontWeight: 800, letterSpacing: '-0.03em' },
    h3: { fontWeight: 800, letterSpacing: '-0.025em' },
    h4: { fontWeight: 800, letterSpacing: '-0.02em' },
    h5: { fontWeight: 750 },
    h6: { fontWeight: 700 },
    button: { fontWeight: 700 },
  },

  components: {
    MuiCssBaseline: {
      styleOverrides: {
        '*': { boxSizing: 'border-box' },
        html: { minWidth: '320px', scrollBehavior: 'smooth' },
        body: { minWidth: '320px', minHeight: '100vh' },
      },
    },

    MuiAppBar: {
      styleOverrides: {
        root: {
          background: 'rgba(19, 25, 55, 0.94)',
          color: '#f5f2ff',
          boxShadow: '0 8px 28px rgba(9, 13, 38, 0.2)',
          backdropFilter: 'blur(16px)',
          borderBottom: '1px solid rgba(169, 227, 216, 0.18)',
        },
      },
    },

    MuiToolbar: {
      styleOverrides: {
        root: {
          minHeight: '68px',
          '@media (min-width: 600px)': {
            minHeight: '72px',
          },
        },
      },
    },

    MuiButton: {
      defaultProps: {
        disableElevation: true,
      },
      styleOverrides: {
        root: {
          borderRadius: 10,
          textTransform: 'none',
          fontWeight: 700,
          transition: `transform ${transition}, box-shadow ${transition}, background-color ${transition}, border-color ${transition}`,
          '&:hover': {
            transform: 'translateY(-2px)',
            boxShadow: '0 10px 24px rgba(50, 34, 131, 0.2)',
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
          borderRadius: 14,
          borderColor: 'rgba(76, 53, 187, 0.16)',
          backgroundColor: 'rgba(255, 255, 255, 0.91)',
          boxShadow: '0 14px 36px rgba(37, 29, 81, 0.12)',
          transition: `transform ${transition}, box-shadow ${transition}, border-color ${transition}`,
          '@media (hover: hover)': {
            '&:hover': {
              transform: 'translateY(-5px)',
              borderColor: 'rgba(76, 53, 187, 0.34)',
              boxShadow: '0 20px 42px rgba(37, 29, 81, 0.18)',
            },
          },
          ...reducedMotionStyles,
        },
      },
    },

    MuiPaper: {
      styleOverrides: {
        root: {
          backgroundImage: 'none',
          borderRadius: 14,
        },
        outlined: {
          borderColor: 'rgba(76, 53, 187, 0.18)',
          backgroundColor: 'rgba(255, 255, 255, 0.91)',
          transition: `box-shadow ${transition}, border-color ${transition}`,
          '@media (hover: hover)': {
            '&:hover': {
              borderColor: 'rgba(76, 53, 187, 0.3)',
              boxShadow: '0 12px 28px rgba(37, 29, 81, 0.1)',
            },
          },
          ...reducedMotionStyles,
        },
      },
    },

    MuiOutlinedInput: {
      styleOverrides: {
        root: {
          borderRadius: 10,
          backgroundColor: 'rgba(255, 255, 255, 0.94)',
          transition: `box-shadow ${transition}, transform ${transition}`,
          '& .MuiOutlinedInput-notchedOutline': {
            borderColor: 'rgba(76, 53, 187, 0.22)',
          },
          '&:hover .MuiOutlinedInput-notchedOutline': {
            borderColor: '#4c35bb',
          },
          '&.Mui-focused': {
            transform: 'translateY(-1px)',
            boxShadow: '0 0 0 3px rgba(76, 53, 187, 0.12)',
          },
          ...reducedMotionStyles,
        },
      },
    },

    MuiChip: {
      styleOverrides: {
        root: {
          borderRadius: 8,
          fontWeight: 700,
        },
      },
    },
  },
});
