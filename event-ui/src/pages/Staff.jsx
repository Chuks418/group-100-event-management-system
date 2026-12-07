import { useEffect, useState } from 'react';
import {
  Alert,
  Box,
  Button,
  CircularProgress,
  MenuItem,
  Paper,
  Stack,
  TextField,
  Typography,
} from '@mui/material';

import { checkIn, listAssignedEvents } from '../api/api.js';

export default function Staff() {
  const [events, setEvents] = useState([]);
  const [eventId, setEventId] = useState('');
  const [ticketToken, setTicketToken] = useState('');
  const [loadingEvents, setLoadingEvents] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  useEffect(() => {
    let cancelled = false;

    listAssignedEvents()
      .then(({ events }) => {
        if (!cancelled) {
          setEvents(events);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setError(err.message);
        }
      })
      .finally(() => {
        if (!cancelled) {
          setLoadingEvents(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, []);

  async function handleCheckIn(event) {
    event.preventDefault();

    setError('');
    setSuccess('');

    if (!eventId) {
      setError('Please select an event.');
      return;
    }

    if (!ticketToken.trim()) {
      setError('Please enter the ticket QR data.');
      return;
    }

    setSubmitting(true);

    try {
      await checkIn({
        ticketToken: ticketToken.trim(),
        eventId,
      });

      setSuccess('Ticket validated successfully. Admission approved.');
      setTicketToken('');
    } catch (err) {
      if (err.code === 'DUPLICATE_CHECKIN' && err.details?.checkedInAt) {
        setError(
          `${err.message} First used: ${new Date(
            err.details.checkedInAt,
          ).toLocaleString('en-NG')}`,
        );
      } else {
        setError(err.message);
      }
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Stack spacing={3} className="staff-dashboard">
      <Box className="staff-dashboard-hero">
        <Typography className="staff-dashboard-eyebrow">
          EVENTHUB · EVENT OPERATIONS
        </Typography>

        <Typography variant="h3" component="h1">
          Staff check-in
        </Typography>

        <Typography>
          Verify attendee tickets and manage admission securely at your event.
        </Typography>
      </Box>

      <Box className="staff-checkin-layout">
        <Paper
          variant="outlined"
          className="staff-checkin-panel"
        >
          <Stack component="form" spacing={2.5} onSubmit={handleCheckIn}>
            <Box>
              <Typography variant="h5" component="h2">
                Validate a ticket
              </Typography>
              <Typography variant="body2" color="text.secondary">
                Select the event and enter the data encoded in the attendee's QR code.
              </Typography>
            </Box>

            {loadingEvents ? (
              <Box className="staff-loading">
                <CircularProgress size={28} />
                <Typography variant="body2" color="text.secondary">
                  Loading your events…
                </Typography>
              </Box>
            ) : (
              <TextField
                select
                label="Select event"
                value={eventId}
                onChange={(event) => setEventId(event.target.value)}
                fullWidth
                required
              >
                {events.map((item) => (
                  <MenuItem key={item.id} value={item.id}>
                    {item.title}
                  </MenuItem>
                ))}
              </TextField>
            )}

            {!loadingEvents && events.length === 0 && (
              <Alert severity="info">
                You are not assigned to any event yet. Ask the organizer to assign you.
              </Alert>
            )}

            <TextField
              label="Ticket QR data"
              placeholder="Paste the scanned ticket QR data here"
              value={ticketToken}
              onChange={(event) => setTicketToken(event.target.value)}
              multiline
              minRows={4}
              fullWidth
              required
            />

            <Typography variant="caption" color="text.secondary">
              The ticket data is validated against the selected event before admission is approved.
            </Typography>

            <Button
              type="submit"
              variant="contained"
              size="large"
              disabled={
                submitting ||
                loadingEvents ||
                events.length === 0
              }
            >
              {submitting ? 'Validating ticket…' : 'Validate and check in'}
            </Button>
          </Stack>
        </Paper>

        <Paper variant="outlined" className="staff-guidance-panel">
          <Typography variant="h6" component="h2">
            Check-in procedure
          </Typography>

          <Stack spacing={2} sx={{ mt: 2 }}>
            <Box className="staff-guidance-step">
              <span>01</span>
              <Box>
                <Typography fontWeight={800}>Select your event</Typography>
                <Typography variant="body2" color="text.secondary">
                  Choose the event for which you are admitting attendees.
                </Typography>
              </Box>
            </Box>

            <Box className="staff-guidance-step">
              <span>02</span>
              <Box>
                <Typography fontWeight={800}>Enter ticket data</Typography>
                <Typography variant="body2" color="text.secondary">
                  Scan the attendee's QR code with a QR reader and paste its data.
                </Typography>
              </Box>
            </Box>

            <Box className="staff-guidance-step">
              <span>03</span>
              <Box>
                <Typography fontWeight={800}>Validate admission</Typography>
                <Typography variant="body2" color="text.secondary">
                  A successful validation approves entry. Previously used tickets are rejected.
                </Typography>
              </Box>
            </Box>
          </Stack>
        </Paper>
      </Box>

      {error && (
        <Alert severity="error">
          {error}
        </Alert>
      )}

      {success && (
        <Alert severity="success">
          {success}
        </Alert>
      )}
    </Stack>
  );
}
