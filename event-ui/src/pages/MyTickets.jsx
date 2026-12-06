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
  Box,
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
    <Box className="ticket-payment-actions">
      <Typography
        role="timer"
        aria-live="polite"
        color="text.secondary"
        fontWeight={700}
      >
        Time remaining to complete payment: {formatCountdown(seconds)}
      </Typography>

      <Stack direction="row" spacing={1} flexWrap="wrap">
        <Button
          variant="contained"
          onClick={() => onPay(booking.reference)}
        >
          Pay now
        </Button>

        <Button
          variant="outlined"
          onClick={() => onCancel(booking.reference, false)}
        >
          Cancel booking
        </Button>
      </Stack>
    </Box>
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

      setMessage(
        paid
          ? 'Booking cancelled and the refund was processed.'
          : 'Booking cancelled.',
      );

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
    <Stack spacing={3} className="attendee-dashboard">
      <Box className="attendee-dashboard-hero">
        <Typography className="attendee-dashboard-eyebrow">
          YOUR EVENT EXPERIENCE
        </Typography>

        <Typography variant="h3" component="h1">
          My tickets
        </Typography>

        <Typography>
          Manage your bookings, track payment status and access your event tickets.
        </Typography>
      </Box>

      {message && <Alert severity="success">{message}</Alert>}
      {error && <Alert severity="error">{error}</Alert>}

      {waitlistEntries.length > 0 && (
        <Box className="attendee-section">
          <Typography variant="h5" component="h2">
            Your waitlist entries
          </Typography>

          <Stack spacing={1.5}>
            {waitlistEntries.map((entry) => (
              <Paper
                key={entry.id}
                variant="outlined"
                className="waitlist-card"
              >
                <Typography fontWeight={800}>
                  {entry.eventTitle || 'Event'}
                </Typography>

                <Typography color="text.secondary">
                  {entry.tierName} · Requested: {entry.quantity} · Remaining: {entry.remainingQuantity ?? entry.quantity}
                </Typography>

                <Chip
                  size="small"
                  color={entry.status === 'offered' ? 'success' : 'warning'}
                  label={entry.status === 'offered' ? 'Offer sent' : 'Waiting'}
                />
              </Paper>
            ))}
          </Stack>
        </Box>
      )}

      {waitlistOffers.length > 0 && (
        <Box className="attendee-section">
          <Typography variant="h5" component="h2">
            Your waitlist offers
          </Typography>

          <Stack spacing={1.5}>
            {waitlistOffers.map((offer) => (
              <Paper
                key={offer.id}
                variant="outlined"
                className="waitlist-card"
              >
                <Typography fontWeight={800}>
                  Ticket offer · Quantity {offer.quantity}
                </Typography>

                <Typography color="text.secondary">
                  Expires {formatDate(offer.expiresAt)}
                </Typography>

                <Button
                  variant="contained"
                  onClick={() => handleAcceptOffer(offer.id)}
                  disabled={new Date(offer.expiresAt).getTime() <= Date.now()}
                  sx={{ alignSelf: 'flex-start' }}
                >
                  Accept offer
                </Button>
              </Paper>
            ))}
          </Stack>
        </Box>
      )}

      {status === 'loading' && (
        <Typography role="status" color="text.secondary">
          Loading your tickets…
        </Typography>
      )}

      {status === 'error' && (
        <Alert severity="error">
          Could not load your tickets. {error}
        </Alert>
      )}

      {status === 'empty' && (
        <Box className="event-empty-state">
          <Typography variant="h6">
            You have no tickets yet.
          </Typography>

          <Typography>
            Explore upcoming events and book your next experience.
          </Typography>

          <Button
            component={RouterLink}
            to="/"
            variant="contained"
            sx={{ mt: 2 }}
          >
            Find an event
          </Button>
        </Box>
      )}

      {status === 'ready' && (
        <Stack spacing={2}>
          <Typography variant="h5" component="h2" color="white">
            Your bookings
          </Typography>

          <Stack
            component="ul"
            spacing={2}
            className="attendee-booking-list"
          >
            {bookings.map((b) => (
              <Paper
                key={b.reference}
                component="li"
                variant="outlined"
                className="attendee-booking-card"
              >
                <Stack spacing={2}>
                  <Stack
                    direction="row"
                    justifyContent="space-between"
                    alignItems="flex-start"
                    gap={2}
                  >
                    <Box sx={{ minWidth: 0 }}>
                      <Typography variant="h6" component="h3">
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

                      <Typography sx={{ mt: 1 }} fontWeight={700}>
                        {b.quantity} × {b.tierName ?? b.tier?.name ?? 'Ticket'}
                        {' · '}
                        {formatMoney(b.amountCents)}
                      </Typography>

                      <Typography variant="body2" color="text.secondary">
                        Reference: <strong>{b.reference}</strong>
                      </Typography>
                    </Box>

                    <Chip
                      label={b.status.replace('_', ' ')}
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

                  {(b.status === 'paid' || b.status === 'checked_in') &&
                    b.ticketToken && (
                      <>
                        <Divider />

                        <Box className="attendee-ticket-display">
                          <Typography variant="h6">
                            {b.status === 'checked_in'
                              ? 'Checked-in ticket'
                              : 'Your ticket QR code'}
                          </Typography>

                          <Typography variant="body2" color="text.secondary">
                            {b.status === 'checked_in'
                              ? `Checked in ${formatDate(b.checkedInAt)}`
                              : 'Present this QR code to event staff at the entrance.'}
                          </Typography>

                          <Paper
                            variant="outlined"
                            className="attendee-qr-panel"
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

                          <Typography variant="caption" color="text.secondary">
                            Keep this code private. It is your ticket verification code.
                          </Typography>
                        </Box>
                      </>
                    )}

                  {(b.status === 'paid' || b.status === 'checked_in') &&
                    !b.ticketToken && (
                      <Alert severity="warning">
                        Your ticket QR code is not available. Please refresh
                        the page or contact the event organizer.
                      </Alert>
                    )}
                </Stack>
              </Paper>
            ))}
          </Stack>
        </Stack>
      )}
    </Stack>
  );
}
