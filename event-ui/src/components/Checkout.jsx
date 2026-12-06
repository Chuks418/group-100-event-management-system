import { useState } from 'react';
import { Link as RouterLink } from 'react-router-dom';
import {
  Alert,
  Box,
  Button,
  Divider,
  FormControl,
  FormControlLabel,
  FormLabel,
  Paper,
  Radio,
  RadioGroup,
  Stack,
  Typography,
} from '@mui/material';

import { pay } from '../api/api.js';
import { useCountdown } from '../hooks/useCountdown.js';
import { formatCountdown, formatMoney } from '../lib/format.js';

export default function Checkout({ booking, event, onRestart }) {
  const [token, setToken] = useState('tok_success');
  const [paid, setPaid] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [serverExpired, setServerExpired] = useState(false);

  const seconds = useCountdown(booking.holdUntil, booking.createdAt);
  const expired = seconds === 0 || serverExpired;
  const tier = event.tiers.find((t) => t.id === booking.tierId);

  async function handlePay(e) {
    e.preventDefault();

    if (expired) return;

    setBusy(true);
    setError('');

    try {
      setPaid(await pay(booking.reference, token));
    } catch (err) {
      if (err.code === 'BOOKING_EXPIRED') {
        setServerExpired(true);
      } else {
        setError(
          err.status === 402
            ? 'Card declined. Choose another card or try again.'
            : err.message,
        );
      }
      setBusy(false);
    }
  }

  if (paid) {
    return (
      <Paper variant="outlined" className="checkout-result checkout-success">
        <Stack spacing={2.5}>
          <Typography variant="h5" component="h2">
            Payment successful
          </Typography>

          <Alert severity="success">
            Booking confirmed. Your reference is <strong>{paid.reference}</strong>.
          </Alert>

          <Box>
            <Typography variant="body2" color="text.secondary">
              Booking details
            </Typography>
            <Typography fontWeight={800}>
              {paid.quantity} × {tier.name}
            </Typography>
            <Typography color="text.secondary">
              {event.title}
            </Typography>
            <Typography variant="h5" sx={{ mt: 1 }}>
              {formatMoney(paid.amountCents)}
            </Typography>
          </Box>

          <Divider />

          <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.5}>
            <Button component={RouterLink} to="/tickets" variant="contained">
              View my tickets
            </Button>
            <Button component={RouterLink} to="/" variant="outlined">
              Explore events
            </Button>
          </Stack>
        </Stack>
      </Paper>
    );
  }

  if (expired) {
    return (
      <Paper variant="outlined" className="checkout-result">
        <Stack spacing={2.5}>
          <Typography variant="h5" component="h2">
            Payment window expired
          </Typography>

          <Alert severity="warning">
            Your 5-minute payment window has ended. The payment page is closed and the ticket hold has expired.
          </Alert>

          <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.5}>
            <Button variant="contained" onClick={onRestart}>
              Start booking again
            </Button>
            <Button component={RouterLink} to="/" variant="outlined">
              Back to events
            </Button>
          </Stack>
        </Stack>
      </Paper>
    );
  }

  return (
    <Paper
      variant="outlined"
      component="form"
      onSubmit={handlePay}
      className="checkout-panel"
    >
      <Stack spacing={2.5}>
        <Box>
          <Typography variant="h5" component="h2">
            Secure checkout
          </Typography>
          <Typography variant="body2" color="text.secondary">
            Complete your booking before the reservation expires.
          </Typography>
        </Box>

        <Box className="checkout-summary">
          <Typography variant="body2" color="text.secondary">
            Your booking
          </Typography>
          <Typography fontWeight={800}>
            {event.title}
          </Typography>
          <Typography color="text.secondary">
            {booking.quantity} × {tier.name}
          </Typography>
          <Typography variant="h4" className="checkout-total">
            {formatMoney(booking.amountCents)}
          </Typography>
        </Box>

        <Box className="checkout-countdown">
          <Typography variant="body2">
            Time remaining
          </Typography>
          <Typography
            variant="h4"
            role="timer"
            aria-live="polite"
            tabularNums
          >
            {formatCountdown(seconds)}
          </Typography>
          <Typography variant="caption">
            Your ticket reservation is temporarily held during this period.
          </Typography>
        </Box>

        <Divider />

        <FormControl>
          <FormLabel id="card-label">Choose a test payment card</FormLabel>
          <RadioGroup className="checkout-payment-options"
            aria-labelledby="card-label"
            value={token}
            onChange={(e) => setToken(e.target.value)}
          >
            <FormControlLabel className="checkout-payment-option"
              value="tok_success"
              control={<Radio />}
              label="Card that succeeds"
            />
            <FormControlLabel className="checkout-payment-option"
              value="tok_declined"
              control={<Radio />}
              label="Card that is declined"
            />
          </RadioGroup>
        </FormControl>

        <Alert severity="info">
          This is a simulated payment environment. No real card details or money are used.
        </Alert>

        {error && <Alert severity="error">{error}</Alert>}

        <Button
          type="submit"
          variant="contained"
          size="large"
          disabled={busy || expired}
          fullWidth
        >
          {busy ? 'Processing payment…' : `Pay ${formatMoney(booking.amountCents)}`}
        </Button>
      </Stack>
    </Paper>
  );
}
