import { useState } from 'react';
import { Link as RouterLink, useParams } from 'react-router-dom';
import {
  Alert,
  Box,
  Button,
  Chip,
  Stack,
  Typography,
} from '@mui/material';

import Checkout from '../components/Checkout.jsx';
import TicketForm from '../components/TicketForm.jsx';
import { useAuth } from '../auth/AuthContext.jsx';
import { useEvent } from '../hooks/useEvent.js';
import { formatDate } from '../lib/format.js';

function getEventArtwork(title) {
  const value = String(title || '').toLowerCase();

  if (/\b(health|wellness|fitness|medical|yoga|workout)\b/.test(value)) {
    return '/images/event-wellness.svg';
  }

  if (/\b(creative|music|art|arts|festival|concert|theatre|dance|film)\b/.test(value)) {
    return '/images/event-arts.svg';
  }

  if (/\b(tech|digital|innovation|software|startup|data|database|coding|developer|conference|workshop)\b/.test(value)) {
    return '/images/event-tech.svg';
  }

  return '/images/event-gathering.svg';
}

export default function EventPage() {
  const { id } = useParams();
  const { event, status } = useEvent(id);
  const { user } = useAuth();
  const [booking, setBooking] = useState(null);

  if (status === 'loading') {
    return (
      <Typography role="status" color="text.secondary">
        Loading event…
      </Typography>
    );
  }

  if (status === 'notfound') {
    return <Alert severity="warning">That event does not exist.</Alert>;
  }

  if (status === 'error') {
    return (
      <Alert severity="error">
        Could not load this event. Please try again.
      </Alert>
    );
  }

  return (
    <Stack spacing={3} className="event-details-page">
      <Button
        component={RouterLink}
        to="/"
        className="event-back-link"
        sx={{ alignSelf: 'flex-start' }}
      >
        ← All events
      </Button>

      <Box className="event-details-hero">
        <Box
          component="img"
          src={getEventArtwork(event.title)}
          alt=""
          className="event-details-artwork"
        />

        <Box className="event-details-overlay" />

        <Box className="event-details-heading">
          <Chip label="EVENT DETAILS" className="event-details-tag" />

          <Typography variant="h3" component="h1">
            {event.title}
          </Typography>

          <Typography className="event-details-meta">
            {event.venue} · {event.city}
          </Typography>

          <Typography className="event-details-date">
            {formatDate(event.startsAt)}
          </Typography>
        </Box>
      </Box>

      <Box className="event-booking-section">
        <Box className="event-booking-heading">
          <Typography variant="h5" component="h2">
            {booking ? 'Complete your booking' : 'Get your tickets'}
          </Typography>

          <Typography variant="body2" color="text.secondary">
            {booking
              ? 'Review your booking and complete checkout.'
              : 'Choose your ticket type and quantity to reserve your place.'}
          </Typography>
        </Box>

        {!user ? (
          <Alert
            severity="info"
            action={
              <Button
                color="inherit"
                component={RouterLink}
                to="/login"
                state={{ from: `/events/${id}` }}
              >
                Log in to book
              </Button>
            }
          >
            Log in or create an account to buy tickets.
          </Alert>
        ) : user.role !== 'attendee' ? (
          <Alert severity="info">
            You are logged in as {user.role}. Only attendee accounts can buy tickets.
          </Alert>
        ) : booking ? (
          <Checkout
            booking={booking}
            event={event}
            onRestart={() => setBooking(null)}
          />
        ) : (
          <TicketForm event={event} onBooked={setBooking} />
        )}
      </Box>
    </Stack>
  );
}
