import { useState } from 'react';
import {
  Alert,
  Box,
  Button,
  FormControl,
  FormControlLabel,
  FormLabel,
  Paper,
  Radio,
  RadioGroup,
  Stack,
  TextField,
  Typography,
} from '@mui/material';

import { createBooking, joinWaitlist } from '../api/api.js';
import { formatMoney } from '../lib/format.js';

export default function TicketForm({ event, onBooked }) {
  const firstAvailable = event.tiers.find((t) => t.seatsLeft > 0);

  const [tierId, setTierId] = useState(firstAvailable?.id ?? '');
  const [quantity, setQuantity] = useState(1);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [waitlistSuccess, setWaitlistSuccess] = useState('');
  const [waitlistQuantities, setWaitlistQuantities] = useState({});

  function getWaitlistQuantity(id) {
    return waitlistQuantities[id] ?? 1;
  }

  function updateWaitlistQuantity(id, value) {
    setWaitlistQuantities((current) => ({
      ...current,
      [id]: value,
    }));
  }

  async function handleJoinWaitlist(waitlistTierId, waitlistQuantity) {
    if (
      !waitlistTierId ||
      !Number.isInteger(waitlistQuantity) ||
      waitlistQuantity < 1 ||
      waitlistQuantity > 10
    ) return;

    setBusy(true);
    setError('');
    setWaitlistSuccess('');

    try {
      const result = await joinWaitlist({
        tierId: waitlistTierId,
        quantity: waitlistQuantity,
      });

      setWaitlistSuccess(
        `You requested ${waitlistQuantity} ticket(s). Your waitlist position is ${result.position}.`
      );
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  if (!firstAvailable) {
    return (
      <Paper variant="outlined" className="ticket-form-panel">
        <Stack spacing={2.5}>
          <Box>
            <Typography variant="h5" component="h2">
              Join the waitlist
            </Typography>
            <Typography variant="body2" color="text.secondary">
              This event is currently sold out. You can join a ticket waitlist below.
            </Typography>
          </Box>

          <Alert severity="info">
            All ticket types are currently sold out.
          </Alert>

          {event.tiers.map((tier) => (
            <Box key={tier.id} className="ticket-waitlist-row">
              <Box sx={{ flex: 1 }}>
                <Typography fontWeight={800}>{tier.name}</Typography>
                <Typography variant="body2" color="text.secondary">
                  {formatMoney(tier.priceCents)}
                </Typography>
                <TextField
                  label="Number of tickets"
                  type="number"
                  size="small"
                  value={getWaitlistQuantity(tier.id)}
                  onChange={(e) =>
                    updateWaitlistQuantity(tier.id, Number(e.target.value))
                  }
                  slotProps={{ htmlInput: { min: 1, max: 10, step: 1 } }}
                  sx={{ mt: 1, maxWidth: 180 }}
                />
              </Box>

              <Button
                variant="outlined"
                disabled={
                  busy ||
                  !Number.isInteger(getWaitlistQuantity(tier.id)) ||
                  getWaitlistQuantity(tier.id) < 1 ||
                  getWaitlistQuantity(tier.id) > 10
                }
                onClick={() =>
                  handleJoinWaitlist(tier.id, getWaitlistQuantity(tier.id))
                }
              >
                Join waitlist
              </Button>
            </Box>
          ))}

          {waitlistSuccess && (
            <Alert severity="success">{waitlistSuccess}</Alert>
          )}

          {waitlistSuccess && (
          <Alert severity="success">{waitlistSuccess}</Alert>
        )}

        {error && <Alert severity="error">{error}</Alert>}
        </Stack>
      </Paper>
    );
  }

  // All booking totals and limits are derived from current state.
  const tier = event.tiers.find((t) => t.id === tierId);
  const max = tier ? tier.seatsLeft : 0;
  const invalid =
    !tier ||
    !Number.isInteger(quantity) ||
    quantity < 1 ||
    quantity > max;

  const totalCents = invalid ? 0 : tier.priceCents * quantity;

  async function handleSubmit(e) {
    e.preventDefault();

    if (invalid) return;

    setBusy(true);
    setError('');

    try {
      onBooked(await createBooking({ tierId, quantity }));
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  }

  return (
    <Paper
      variant="outlined"
      component="form"
      onSubmit={handleSubmit}
      className="ticket-form-panel"
    >
      <Stack spacing={2.5}>
        <Box>
          <Typography variant="h5" component="h2">
            Book your tickets
          </Typography>
          <Typography variant="body2" color="text.secondary">
            Select your ticket type and the number of seats you need.
          </Typography>
        </Box>

        <FormControl>
          <FormLabel id="tier-label">Available ticket types</FormLabel>

          <RadioGroup
            aria-labelledby="tier-label"
            value={tierId}
            onChange={(e) => {
              setTierId(e.target.value);
              setQuantity(1);
              setError('');
            }}
          >
            {event.tiers.map((t) => (
              <FormControlLabel
                key={t.id}
                value={t.id}
                disabled={t.seatsLeft === 0}
                control={<Radio />}
                label={
                  <Box>
                    <Typography fontWeight={700}>
                      {t.name}
                    </Typography>
                    <Typography variant="body2" color="text.secondary">
                      {formatMoney(t.priceCents)} �{' '}
                      {t.seatsLeft === 0
                        ? 'Sold out'
                        : `${t.seatsLeft} seats left`}
                    </Typography>
                  </Box>
                }
                sx={{
                  mx: 0,
                  my: 0.5,
                  px: 1,
                  py: 0.5,
                  border: '1px solid rgba(76, 53, 187, 0.13)',
                  borderRadius: 2,
                }}
              />
            ))}
          </RadioGroup>
        </FormControl>

        {event.tiers.some((t) => t.seatsLeft === 0) && (
          <Box className="ticket-waitlist-panel">
            <Typography variant="h6" component="h3">
              Sold-out ticket types
            </Typography>
            <Typography variant="body2" color="text.secondary">
              Join the waitlist for a sold-out ticket type. You can request up to 10 tickets.
            </Typography>

            {event.tiers
              .filter((t) => t.seatsLeft === 0)
              .map((soldOutTier) => (
                <Box key={soldOutTier.id} className="ticket-waitlist-row">
                  <Box sx={{ flex: 1 }}>
                    <Typography fontWeight={800}>
                      {soldOutTier.name}
                    </Typography>
                    <Typography variant="body2" color="text.secondary">
                      {formatMoney(soldOutTier.priceCents)}
                    </Typography>
                    <TextField
                      label="Number of tickets"
                      type="number"
                      size="small"
                      value={getWaitlistQuantity(soldOutTier.id)}
                      onChange={(e) =>
                        updateWaitlistQuantity(
                          soldOutTier.id,
                          Number(e.target.value)
                        )
                      }
                      slotProps={{ htmlInput: { min: 1, max: 10, step: 1 } }}
                      sx={{ mt: 1, maxWidth: 180 }}
                    />
                  </Box>

                  <Button
                    variant="outlined"
                    disabled={
                      busy ||
                      !Number.isInteger(getWaitlistQuantity(soldOutTier.id)) ||
                      getWaitlistQuantity(soldOutTier.id) < 1 ||
                      getWaitlistQuantity(soldOutTier.id) > 10
                    }
                    onClick={() =>
                      handleJoinWaitlist(
                        soldOutTier.id,
                        getWaitlistQuantity(soldOutTier.id)
                      )
                    }
                  >
                    Join waitlist
                  </Button>
                </Box>
              ))}
          </Box>
        )}

        <TextField
          label="Number of tickets"
          type="number"
          value={quantity}
          onChange={(e) => setQuantity(Number(e.target.value))}
          error={invalid}
          helperText={`Choose a whole number between 1 and ${max} tickets.`}
          slotProps={{ htmlInput: { min: 1, max, step: 1 } }}
          sx={{ maxWidth: 240 }}
        />

        <Box className="ticket-form-total">
          <Typography variant="body2" color="text.secondary">
            Total amount
          </Typography>
          <Typography variant="h4" aria-live="polite">
            {formatMoney(totalCents)}
          </Typography>
        </Box>

        {waitlistSuccess && (
          <Alert severity="success">{waitlistSuccess}</Alert>
        )}

        {error && <Alert severity="error">{error}</Alert>}

        <Button
          type="submit"
          variant="contained"
          size="large"
          disabled={invalid || busy}
          fullWidth
        >
          {busy ? 'Reserving tickets�' : 'Continue to checkout'}
        </Button>
      </Stack>
    </Paper>
  );
}
