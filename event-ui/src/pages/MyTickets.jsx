
import { useCallback, useEffect, useState } from 'react';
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

import {
  acceptWaitlistOffer,
  cancelBooking,
  getRefundPreview,
  listWaitlistEntries,
  listWaitlistOffers,
  listMyBookings,
  pay,
} from '../api/api.js';
import { formatCountdown, formatDate, formatMoney } from '../lib/format.js';
import { useCountdown } from '../hooks/useCountdown.js';

const STATUS_COLOR = {
  paid: 'success',
  checked_in: 'success',
  pending: 'warning',
  cancelled: 'default',
  refunded: 'default',
};

function PendingPaymentActions({ booking, onPay, onCancel }) {
  const seconds = useCountdown(booking.holdUntil, booking.createdAt);

  if (seconds === 0) {
    return (
      <Alert severity="warning">
        The 5-minute payment window has ended. This booking is no longer available for payment.
      </Alert>
    );
  }

  return (
    <Stack spacing={1}>
      <Typography role="timer" aria-live="polite" color="text.secondary" fontWeight={700}>
        Time remaining to complete payment: {formatCountdown(seconds)}
      </Typography>
      <Stack direction="row" spacing={1}>
        <Button variant="contained" onClick={() => onPay(booking.reference)}>
          Pay now
        </Button>
        <Button variant="outlined" onClick={() => onCancel(booking.reference, false)}>
          Cancel booking
        </Button>
      </Stack>
    </Stack>
  );
}

export default function MyTickets() {
  const [bookings, setBookings] = useState([]);
  const [waitlistEntries, setWaitlistEntries] = useState([]);
  const [waitlistOffers, setWaitlistOffers] = useState([]);
  const [status, setStatus] = useState('loading');
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');

  const load = useCallback(async () => {
    setStatus('loading');
    setError('');
    try {
      const [bookingResult, offers, entries] = await Promise.all([
        listMyBookings(),
        listWaitlistOffers(),
        listWaitlistEntries(),
      ]);
      const nextBookings = bookingResult.bookings ?? [];
      setBookings(nextBookings);
      setWaitlistOffers(Array.isArray(offers) ? offers : []);
      setWaitlistEntries(Array.isArray(entries) ? entries : []);
      setStatus(nextBookings.length ? 'ready' : 'empty');
    } catch (err) {
      setError(err.message);
      setStatus('error');
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  async function handlePay(reference) {
    setMessage('');
    try {
      await pay(reference, 'tok_success');
      setMessage('Payment successful. Your booking is confirmed.');
      await load();
    } catch (err) {
      if (err.code === 'BOOKING_EXPIRED') {
        await load();
      } else {
        setError(err.message);
      }
    }
  }

  async function handleCancel(reference, paid) {
    const confirmText = paid
      ? 'Cancel this paid booking and process any eligible refund?'
      : 'Cancel this pending booking?';
    if (!window.confirm(confirmText)) return;
    setMessage('');
    try {
      if (paid) {
        const preview = await getRefundPreview(reference);
        if (!window.confirm(
          `Estimated refund: ${formatMoney(preview.refundCents)} (${preview.percentage}%). Continue?`,
        )) return;
      }
      await cancelBooking(reference);
      setMessage(paid
        ? 'Booking cancelled and the refund was processed.'
        : 'Booking cancelled.');
      await load();
    } catch (err) {
      setError(err.message);
    }
  }

  async function handleAcceptOffer(offerId) {
    setMessage('');
    try {
      await acceptWaitlistOffer(offerId);
      setMessage('Offer accepted. Complete payment to secure the tickets.');
      await load();
    } catch (err) {
      setError(err.message);
    }
  }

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

      {message && <Alert severity="success">{message}</Alert>}

      {waitlistEntries.length > 0 && (
        <Stack spacing={1}>
          <Typography variant="h6">Your waitlist entries</Typography>
          {waitlistEntries.map((entry) => (
            <Paper key={entry.id} variant="outlined" sx={{ p: 2 }}>
              <Typography fontWeight={700}>{entry.eventTitle || 'Event'}</Typography>
              <Typography color="text.secondary">
                {entry.tierName} · Quantity {entry.quantity} · {entry.status === 'offered' ? 'Offer sent' : 'Waiting'}
              </Typography>
            </Paper>
          ))}
        </Stack>
      )}

      {waitlistOffers.length > 0 && (
        <Stack spacing={1}>
          <Typography variant="h6">Your waitlist offers</Typography>
          {waitlistOffers.map((offer) => (
            <Paper key={offer.id} variant="outlined" sx={{ p: 2 }}>
              <Typography>Ticket offer · Quantity {offer.quantity}</Typography>
              <Typography color="text.secondary" sx={{ mb: 1 }}>
                Expires {formatDate(offer.expiresAt)}
              </Typography>
              <Button
                variant="contained"
                onClick={() => handleAcceptOffer(offer.id)}
                disabled={new Date(offer.expiresAt).getTime() <= Date.now()}
              >
                Accept offer
              </Button>
            </Paper>
          ))}
        </Stack>
      )}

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

                {b.status === 'pending' && (
                  <PendingPaymentActions
                    booking={b}
                    onPay={handlePay}
                    onCancel={handleCancel}
                  />
                )}

                {b.status === 'paid' && (
                  <Button
                    variant="outlined"
                    color="error"
                    sx={{ alignSelf: 'flex-start' }}
                    onClick={() => handleCancel(b.reference, true)}
                  >
                    Cancel and refund
                  </Button>
                )}

                {(b.status === 'paid' || b.status === 'checked_in') && b.ticketToken && (
                  <>
                    <Divider />

                    <Stack
                      spacing={1.5}
                      sx={{ alignItems: 'center', textAlign: 'center' }}
                    >
                      <Typography variant="h6">
                        {b.status === 'checked_in'
                          ? 'Checked-in ticket'
                          : 'Your ticket QR code'}
                      </Typography>

                      <Typography
                        variant="body2"
                        color="text.secondary"
                      >
                        {b.status === 'checked_in'
                          ? `Checked in ${formatDate(b.checkedInAt)}`
                          : 'Present this QR code to event staff at the entrance.'}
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

                {(b.status === 'paid' || b.status === 'checked_in') && !b.ticketToken && (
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
