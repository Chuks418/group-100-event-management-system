import { useRef, useState } from 'react';
import { Navigate, useLocation, useNavigate } from 'react-router-dom';
import {
  Alert,
  Box,
  Button,
  Link,
  MenuItem,
  Paper,
  Stack,
  TextField,
  Typography,
} from '@mui/material';

import { homeFor, useAuth } from '../auth/AuthContext.jsx';

export default function Login() {
  const { user, login, signup, organizerSignup } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  const [mode, setMode] = useState('login');
  const [accountType, setAccountType] = useState('attendee');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const from = location.state?.from;

  // A new organizer or staff account starts at its own home page. Without
  // this, the redirect would send them back to whatever page sent them to the
  // login screen (for example the staff page). Attendees, and anyone logging
  // in, still return to where they were going.
  const justSignedUp = useRef(false);

  function destinationFor(who) {
    if (justSignedUp.current && who.role !== 'attendee') return homeFor(who);
    return from ?? homeFor(who);
  }

  if (user) {
    return <Navigate to={destinationFor(user)} replace />;
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setBusy(true);
    setError('');
    justSignedUp.current = mode === 'signup';

    try {
      const who =
        mode === 'login'
          ? await login({ email, password })
          : accountType === 'organizer'
            ? await organizerSignup({ name, email, password })
            : await signup({
                name,
                email,
                password,
                role: 'attendee',
              });

      navigate(
        destinationFor(who),
        { replace: true },
      );
    } catch (err) {
      justSignedUp.current = false;
      setError(err.message);
      setBusy(false);
    }
  }

  const signingUp = mode === 'signup';

  return (
    <Box className="auth-page">
      <Box className="auth-intro">
        <Typography className="auth-eyebrow">
          WELCOME TO EVENTHUB
        </Typography>

        <Typography variant="h3" component="h1">
          Your next experience starts here.
        </Typography>

        <Typography>
          Discover events, book tickets and keep your event experiences together.
        </Typography>
      </Box>

      <Paper
        variant="outlined"
        component="form"
        onSubmit={handleSubmit}
        className="auth-card"
      >
        <Stack spacing={2.5}>
          <Box>
            <Typography variant="h5" component="h2">
              {signingUp ? 'Create your account' : 'Welcome back'}
            </Typography>

            <Typography variant="body2" color="text.secondary">
              {signingUp
                ? accountType === 'organizer'
                  ? 'Open an organizer account to publish events.'
                  : 'Join EventHub and start discovering events.'
                : 'Log in to continue to your EventHub account.'}
            </Typography>
          </Box>

          {signingUp && (
            <>
              <TextField
                select
                label="Account type"
                value={accountType}
                onChange={(e) => setAccountType(e.target.value)}
                fullWidth
              >
                <MenuItem value="attendee">
                  Attendee - discover events and buy tickets
                </MenuItem>
                <MenuItem value="organizer">
                  Event organizer - create events and manage staff
                </MenuItem>
              </TextField>

              <TextField
                label="Full name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                required
                autoComplete="name"
                fullWidth
              />

              <Alert severity="info">
                {accountType === 'organizer'
                  ? 'Organizers create their own events and their own check-in staff after signing up.'
                  : 'Check-in staff accounts are created by event organizers.'}
              </Alert>
            </>
          )}

          <TextField
            label="Email address"
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
            autoComplete="email"
            fullWidth
          />

          <TextField
            label="Password"
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
            autoComplete={signingUp ? 'new-password' : 'current-password'}
            helperText={signingUp ? 'At least 8 characters.' : undefined}
            fullWidth
          />

          {error && <Alert severity="error">{error}</Alert>}

          <Button
            type="submit"
            variant="contained"
            size="large"
            disabled={busy}
            fullWidth
          >
            {busy
              ? 'One moment…'
              : signingUp
                ? 'Create account'
                : 'Log in'}
          </Button>

          <Typography variant="body2" textAlign="center">
            {signingUp ? 'Already have an account? ' : 'New to EventHub? '}

            <Link
              component="button"
              type="button"
              underline="hover"
              onClick={() => {
                setMode(signingUp ? 'login' : 'signup');
                setError('');
              }}
            >
              {signingUp ? 'Log in' : 'Create an account'}
            </Link>
          </Typography>
        </Stack>
      </Paper>
    </Box>
  );
}
