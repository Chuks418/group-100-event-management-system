
import { useEffect, useState } from 'react';
import { Link as RouterLink, Route, Routes, useLocation } from 'react-router-dom';
import {
  Alert,
  AppBar,
  Box,
  Button,
  Container,
  Divider,
  Drawer,
  IconButton,
  List,
  ListItemButton,
  Toolbar,
  Typography,
} from '@mui/material';

import { useAuth } from './auth/AuthContext.jsx';
import RequireRole from './auth/RequireRole.jsx';
import EventPage from './pages/EventPage.jsx';
import Home from './pages/Home.jsx';
import Login from './pages/Login.jsx';
import MyTickets from './pages/MyTickets.jsx';
import Organizer from './pages/Organizer.jsx';
import OrganizerStaff from './pages/OrganizerStaff.jsx';
import Staff from './pages/Staff.jsx';

const LINKS = {
  attendee: [{ to: '/tickets', label: 'My tickets', icon: 'ticket' }],
  organizer: [
    { to: '/organizer', label: 'My events', icon: 'profile' },
    { to: '/organizer/staff', label: 'My staff', icon: 'profile' },
  ],
  staff: [{ to: '/staff', label: 'Check-in', icon: 'ticket' }],
};

function NavIcon({ type }) {
  if (type === 'compass') {
    return (
      <svg className="event-nav-icon" viewBox="0 0 24 24" aria-hidden="true">
        <circle cx="12" cy="12" r="9" />
        <path d="m15.5 8.5-2.2 4.8-4.8 2.2 2.2-4.8 4.8-2.2Z" />
      </svg>
    );
  }

  if (type === 'profile') {
    return (
      <svg className="event-nav-icon" viewBox="0 0 24 24" aria-hidden="true">
        <circle cx="12" cy="8" r="3.5" />
        <path d="M5 20c0-3.6 3.1-5.5 7-5.5s7 1.9 7 5.5" />
      </svg>
    );
  }

  return (
    <svg className="event-nav-icon" viewBox="0 0 24 24" aria-hidden="true">
      <path d="M3 8a2 2 0 0 0 0 4v4a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-4a2 2 0 0 1 0-4V6a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v2Z" />
      <path d="M13 5v2m0 3v2m0 3v2" />
    </svg>
  );
}

function NavBar() {
  const { user, logout } = useAuth();
  const { pathname } = useLocation();
  const [menuOpen, setMenuOpen] = useState(false);

  // Close the menu whenever the page changes.
  useEffect(() => {
    setMenuOpen(false);
  }, [pathname]);

  const links = [
    { to: '/', label: 'Discover events', icon: 'compass' },
    ...(user ? LINKS[user.role] ?? [] : []),
  ];

  return (
    <AppBar position="static" className="event-appbar">
      <Toolbar className="event-navbar" sx={{ gap: 1 }}>
        <Typography
          variant="h6"
          component={RouterLink}
          to="/"
          className="event-brand"
          sx={{ color: 'inherit', textDecoration: 'none', mr: 2 }}
        >
          Event<span>Hub</span>
        </Typography>

        {/* Wide screens: links in the bar */}
        <Box className="event-nav-links event-nav-desktop">
          {links.map((link) => (
            <Button
              key={link.to}
              color="inherit"
              component={RouterLink}
              to={link.to}
              className="event-nav-button"
            >
              <NavIcon type={link.icon} />
              <span>{link.label}</span>
            </Button>
          ))}
        </Box>

        <Box sx={{ flexGrow: 1 }} />

        {user ? (
          <Box className="event-user-actions event-nav-desktop">
            <Typography variant="body2" className="event-user-label">
              {user.name} · {user.role}
            </Typography>
            <Button color="inherit" onClick={logout}>
              Log out
            </Button>
          </Box>
        ) : (
          <Button
            color="inherit"
            component={RouterLink}
            to="/login"
            className="event-nav-button event-nav-desktop"
          >
            <NavIcon type="profile" />
            <span>Log in</span>
          </Button>
        )}

        {/* Narrow screens: one menu button */}
        <IconButton
          color="inherit"
          className="event-nav-toggle"
          aria-label="Open menu"
          aria-expanded={menuOpen}
          onClick={() => setMenuOpen(true)}
        >
          <svg className="event-nav-icon event-nav-burger" viewBox="0 0 24 24" aria-hidden="true">
            <path d="M4 7h16M4 12h16M4 17h16" />
          </svg>
        </IconButton>
      </Toolbar>

      <Drawer
        anchor="right"
        open={menuOpen}
        onClose={() => setMenuOpen(false)}
        slotProps={{ paper: { className: 'event-nav-drawer' } }}
      >
        <Box className="event-drawer-header">
          <Typography className="event-brand" component="span">
            Event<span>Hub</span>
          </Typography>
          <IconButton
            color="inherit"
            aria-label="Close menu"
            onClick={() => setMenuOpen(false)}
          >
            <svg className="event-nav-icon" viewBox="0 0 24 24" aria-hidden="true">
              <path d="M6 6l12 12M18 6L6 18" />
            </svg>
          </IconButton>
        </Box>

        {user && (
          <Typography className="event-drawer-user">
            {user.name} · {user.role}
          </Typography>
        )}

        <Divider className="event-drawer-divider" />

        <List component="nav" aria-label="Main">
          {links.map((link) => (
            <ListItemButton
              key={link.to}
              component={RouterLink}
              to={link.to}
              selected={pathname === link.to}
              className="event-drawer-link"
            >
              <NavIcon type={link.icon} />
              <span>{link.label}</span>
            </ListItemButton>
          ))}
        </List>

        <Divider className="event-drawer-divider" />

        <Box className="event-drawer-footer">
          {user ? (
            <Button
              variant="outlined"
              color="inherit"
              fullWidth
              onClick={() => {
                setMenuOpen(false);
                logout();
              }}
            >
              Log out
            </Button>
          ) : (
            <Button
              variant="contained"
              fullWidth
              component={RouterLink}
              to="/login"
            >
              Log in
            </Button>
          )}
        </Box>
      </Drawer>
    </AppBar>
  );
}

export default function App() {
  const { expired } = useAuth();

  return (
    <>
      <NavBar />

      <Container
        component="main"
        maxWidth="lg"
        className="event-main"
        sx={{ py: { xs: 3, md: 4 } }}
      >
        {expired && (
          <Alert severity="info" sx={{ mb: 3 }}>
            Your session ended. Please log in again.
          </Alert>
        )}

        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/events/:id" element={<EventPage />} />
          <Route path="/login" element={<Login />} />

          <Route
            path="/tickets"
            element={
              <RequireRole roles={['attendee']}>
                <MyTickets />
              </RequireRole>
            }
          />

          <Route
            path="/organizer"
            element={
              <RequireRole roles={['organizer']}>
                <Organizer />
              </RequireRole>
            }
          />

          <Route
            path="/organizer/staff"
            element={
              <RequireRole roles={['organizer']}>
                <OrganizerStaff />
              </RequireRole>
            }
          />

          <Route
            path="/staff"
            element={
              <RequireRole roles={['staff']}>
                <Staff />
              </RequireRole>
            }
          />

          <Route
            path="*"
            element={<Typography>Page not found.</Typography>}
          />
        </Routes>
      </Container>
    </>
  );
}
