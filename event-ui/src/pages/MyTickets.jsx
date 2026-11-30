
import { Link as RouterLink } from 'react-router-dom';
import {
  Alert,
  Button,
  Chip,
  Paper,
  Stack,
  Typography,
  Divider,
} from '@mui/material';
import { QRCodeSVG } from 'qrcode.react';

import { useMyBookings } from '../hooks/useMyBookings.js';
import { formatDate, formatMoney } from '../lib/format.js';

const STATUS_COLOR = {
  paid: 'success',
  checked_in: 'success',
  pending: 'warning',
  cancelled: 'default',
  refunded: 'default',
};

export default function MyTickets() {
  const { bookings, status, error } = useMyBookings();

  async function copyTicketCode(ticketToken) {
    try {
      await navigator.clipboard.writeText(ticketToken);
      alert('Ticket code copied successfully.');
    } catch {
      alert('Could not copy the ticket code. Please try again.');
    }
  }

  return (
    <Stack spacing={3}>
      <Typography variant="h4" component="h1">
        My tickets
      </Typography>

      {status === 'loading' && (
        <Typography role="status">Loading your tickets...</Typography>
      )}

      {status === 'error' && (
        <Alert severity="error">
          Could not load your tickets. {error}
        </Alert>
      )}

      {status === 'empty' && (
        <Stack spacing={2} sx={{ alignItems: 'flex-start' }}>
          <Typography role="status">
            You have no tickets yet.
          </Typography>

          <Button component={RouterLink} to="/" variant="contained">
            Find an event
          </Button>
        </Stack>
      )}

      {status === 'ready' && (
        <Stack
          component="ul"
          spacing={2}
          sx={{ listStyle: 'none', p: 0, m: 0 }}
        >
          {bookings.map((b) => (
            <Paper
              key={b.reference}
              component="li"
              variant="outlined"
              sx={{ p: 3 }}
            >
              <Stack spacing={2}>
                <Stack
                  direction="row"
                  spacing={2}
                  sx={{
                    justifyContent: 'space-between',
                    alignItems: 'flex-start',
                  }}
                >
                  <div>
                    <Typography variant="h6" component="h2">
                      {b.event?.title ?? 'Event'}
                    </Typography>

                    <Typography color="text.secondary">
                      {b.event?.venue}, {b.event?.city}
                    </Typography>

                    <Typography color="text.secondary">
                      {b.event?.startsAt
                        ? formatDate(b.event.startsAt)
                        : ''}
                    </Typography>

                    <Typography sx={{ mt: 1 }}>
                      {b.quantity} ×{' '}
                      {b.tierName ?? b.tier?.name ?? 'Ticket'} ·{' '}
                      {formatMoney(b.amountCents)}
                    </Typography>

                    <Typography variant="body2" color="text.secondary">
                      Reference: <strong>{b.reference}</strong>
                    </Typography>
                  </div>

                  <Chip
                    label={b.status}
                    color={STATUS_COLOR[b.status] ?? 'default'}
                    size="small"
                  />
                </Stack>

                {b.status === 'paid' && b.ticketToken && (
                  <>
                    <Divider />

                    <Stack
                      spacing={1.5}
                      sx={{ alignItems: 'center', textAlign: 'center' }}
                    >
                      <Typography variant="h6">
                        Your ticket QR code
                      </Typography>

                      <Typography
                        variant="body2"
                        color="text.secondary"
                      >
                        Present this QR code to event staff at the entrance.
                      </Typography>

                      <Paper
                        variant="outlined"
                        sx={{
                          p: 2,
                          display: 'inline-flex',
                          backgroundColor: '#ffffff',
                        }}
                      >
                        <QRCodeSVG
                          value={b.ticketToken}
                          size={200}
                          level="M"
                          includeMargin
                        />
                      </Paper>

                      <Button
                        variant="outlined"
                        onClick={() => copyTicketCode(b.ticketToken)}
                      >
                        Copy ticket code
                      </Button>

                      <Typography
                        variant="caption"
                        color="text.secondary"
                      >
                        Keep this code private. It is your ticket
                        verification code.
                      </Typography>
                    </Stack>
                  </>
                )}

                {b.status === 'paid' && !b.ticketToken && (
                  <Alert severity="warning">
                    Your ticket QR code is not available. Please refresh
                    the page or contact the event organizer.
                  </Alert>
                )}
              </Stack>
            </Paper>
          ))}
        </Stack>
      )}
    </Stack>
  );
}
