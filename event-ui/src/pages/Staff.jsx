
import { useEffect, useState } from 'react';
import {
  Alert,
  Button,
  CircularProgress,
  MenuItem,
  Paper,
  Stack,
  TextField,
  Typography,
} from '@mui/material';

import { checkIn, listEvents } from '../api/api.js';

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

    listEvents({ limit: 100 })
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
          `${err.message} First used: ${new Date(err.details.checkedInAt).toLocaleString('en-NG')}`,
        );
      } else {
        setError(err.message);
      }
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Stack spacing={3}>
      <Typography variant="h4" component="h1">
        Staff check-in
      </Typography>

      <Typography color="text.secondary">
        Select the event and enter the data encoded in the attendee's
        ticket QR code to validate admission.
      </Typography>

      {error && <Alert severity="error">{error}</Alert>}

      {success && <Alert severity="success">{success}</Alert>}

      <Paper variant="outlined" sx={{ p: 3 }}>
        <Stack
          component="form"
          spacing={2}
          onSubmit={handleCheckIn}
        >
          <Typography variant="h6">
            Validate ticket
          </Typography>

          {loadingEvents ? (
            <CircularProgress size={28} />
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
              No events are currently available.
            </Alert>
          )}

          <TextField
            label="Ticket QR data"
            placeholder="Paste the scanned ticket QR data here"
            value={ticketToken}
            onChange={(event) => setTicketToken(event.target.value)}
            multiline
            minRows={3}
            fullWidth
            required
          />

          <Button
            type="submit"
            variant="contained"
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
    </Stack>
  );
}
