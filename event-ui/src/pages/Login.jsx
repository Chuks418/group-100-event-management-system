import { useState } from 'react';
import { Navigate, useLocation, useNavigate } from 'react-router-dom';
import {
  Alert,
  Box,
  Button,
  Link,
  Paper,
  Stack,
  TextField,
  Typography,
} from '@mui/material';

import { homeFor, useAuth } from '../auth/AuthContext.jsx';

export default function Login() {
  const { user, login, signup } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  const [mode, setMode] = useState('login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const from = location.state?.from;

  if (user) {
    return <Navigate to={from ?? homeFor(user)} replace />;
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setBusy(true);
    setError('');

    try {
      const who =
        mode === 'login'
          ? await login({ email, password })
          : await signup({
              name,
              email,
              password,
              role: 'attendee',
            });

      navigate(
        who.role === 'attendee' && from ? from : homeFor(who),
        { replace: true },
      );
    } catch (err) {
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
                ? 'Join EventHub and start discovering events.'
                : 'Log in to continue to your EventHub account.'}
            </Typography>
          </Box>

          {signingUp && (
            <>
              <TextField
                label="Full name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                required
                autoComplete="name"
                fullWidth
              />

              <Alert severity="info">
                Public registration creates attendee accounts only.
                Organizer and staff accounts must be created through
                authorized administrative processes.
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
