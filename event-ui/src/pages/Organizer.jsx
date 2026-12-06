import { useCallback, useEffect, useState } from 'react';
import {
  Alert,
  Box,
  Button,
  Chip,
  Paper,
  Stack,
  TextField,
  Typography,
  Divider,
} from '@mui/material';

import {
  addTier,
  createEvent,
  listMyEvents,
  publishEvent,
  unpublishEvent,
} from '../api/api.js';

import {
  formatDate,
  formatMoney,
  parseMoneyToCents,
} from '../lib/format.js';

function NewEventForm({ onCreated }) {
  const [form, setForm] = useState({
    title: '',
    city: '',
    venue: '',
    startsAt: '',
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const set = (field) => (e) =>
    setForm((current) => ({ ...current, [field]: e.target.value }));

  async function handleSubmit(e) {
    e.preventDefault();
    setBusy(true);
    setError('');

    try {
      // Convert the local datetime input into an exact instant for the API.
      await createEvent({
        ...form,
        startsAt: new Date(form.startsAt).toISOString(),
      });

      setForm({ title: '', city: '', venue: '', startsAt: '' });
      onCreated();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Paper
      variant="outlined"
      component="form"
      onSubmit={handleSubmit}
      className="organizer-create-panel"
    >
      <Stack spacing={2.5}>
        <Box>
          <Typography variant="h5" component="h2">
            Create a new event
          </Typography>
          <Typography variant="body2" color="text.secondary">
            Start with the event details. You can add ticket types afterwards.
          </Typography>
        </Box>

        <Box className="organizer-form-grid">
          <TextField
            label="Event title"
            value={form.title}
            onChange={set('title')}
            required
            fullWidth
          />

          <TextField
            label="City"
            value={form.city}
            onChange={set('city')}
            required
            fullWidth
          />

          <TextField
            label="Venue"
            value={form.venue}
            onChange={set('venue')}
            fullWidth
          />

          <TextField
            label="Event date and time"
            type="datetime-local"
            value={form.startsAt}
            onChange={set('startsAt')}
            required
            fullWidth
            slotProps={{ inputLabel: { shrink: true } }}
          />
        </Box>

        {error && <Alert severity="error">{error}</Alert>}

        <Button
          type="submit"
          variant="contained"
          disabled={busy}
          sx={{ alignSelf: 'flex-start' }}
        >
          {busy ? 'Creating…' : 'Create event draft'}
        </Button>
      </Stack>
    </Paper>
  );
}

function TierForm({ eventId, onAdded }) {
  const [name, setName] = useState('');
  const [price, setPrice] = useState('');
  const [capacity, setCapacity] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function handleSubmit(e) {
    e.preventDefault();

    const priceCents = parseMoneyToCents(price);

    if (priceCents === null) {
      setError('Price must be a number like 2500 or 2500.50');
      return;
    }

    setBusy(true);
    setError('');

    try {
      await addTier(eventId, {
        name,
        priceCents,
        capacity: Number(capacity),
      });

      setName('');
      setPrice('');
      setCapacity('');
      onAdded();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Box component="form" onSubmit={handleSubmit} className="organizer-tier-form">
      <Typography variant="subtitle1" fontWeight={800}>
        Add a ticket type
      </Typography>

      <Box className="organizer-tier-grid">
        <TextField
          size="small"
          label="Tier name"
          value={name}
          onChange={(e) => setName(e.target.value)}
          required
          fullWidth
        />

        <TextField
          size="small"
          label="Price (₦)"
          value={price}
          onChange={(e) => setPrice(e.target.value)}
          required
          fullWidth
        />

        <TextField
          size="small"
          label="Ticket quantity"
          type="number"
          value={capacity}
          onChange={(e) => setCapacity(e.target.value)}
          required
          fullWidth
          slotProps={{ htmlInput: { min: 1, step: 1 } }}
        />

        <Button
          type="submit"
          variant="outlined"
          disabled={busy}
          sx={{ minHeight: 40 }}
        >
          {busy ? 'Adding…' : 'Add tier'}
        </Button>
      </Box>

      {error && (
        <Alert severity="error" sx={{ mt: 1.5 }}>
          {error}
        </Alert>
      )}
    </Box>
  );
}

function EventRow({ event, onChanged }) {
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const published = event.status === 'published';

  async function toggle() {
    setError('');
    setBusy(true);

    try {
      await (published
        ? unpublishEvent(event.id)
        : publishEvent(event.id));

      onChanged();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Paper
      component="li"
      variant="outlined"
      className="organizer-event-card"
    >
      <Stack spacing={2.5}>
        <Stack
          direction="row"
          justifyContent="space-between"
          alignItems="flex-start"
          gap={2}
        >
          <Box sx={{ minWidth: 0 }}>
            <Typography variant="h6" component="h3">
              {event.title}
            </Typography>

            <Typography variant="body2" color="text.secondary">
              {event.venue}, {event.city}
            </Typography>

            <Typography variant="body2" color="text.secondary">
              {formatDate(event.startsAt)}
            </Typography>
          </Box>

          <Chip
            label={published ? 'Published' : 'Draft'}
            color={published ? 'success' : 'default'}
            size="small"
          />
        </Stack>

        <Divider />

        <Box>
          <Typography variant="subtitle1" fontWeight={800} sx={{ mb: 1 }}>
            Ticket types
          </Typography>

          {event.tiers.length === 0 ? (
            <Typography variant="body2" color="text.secondary">
              No ticket types yet. Add at least one before publishing.
            </Typography>
          ) : (
            <Stack spacing={1}>
              {event.tiers.map((tier) => (
                <Box key={tier.id} className="organizer-tier-row">
                  <Box sx={{ minWidth: 0 }}>
                    <Typography variant="body2" fontWeight={700}>
                      {tier.name}
                    </Typography>
                    <Typography variant="caption" color="text.secondary">
                      {tier.sold} of {tier.capacity} sold
                    </Typography>
                  </Box>

                  <Typography fontWeight={800}>
                    {formatMoney(tier.priceCents)}
                  </Typography>
                </Box>
              ))}
            </Stack>
          )}
        </Box>

        <TierForm eventId={event.id} onAdded={onChanged} />

        {error && <Alert severity="error">{error}</Alert>}

        <Button
          onClick={toggle}
          variant={published ? 'outlined' : 'contained'}
          color={published ? 'warning' : 'primary'}
          disabled={busy}
          sx={{ alignSelf: 'flex-start' }}
        >
          {busy
            ? 'Updating…'
            : published
              ? 'Unpublish event'
              : 'Publish event'}
        </Button>
      </Stack>
    </Paper>
  );
}

export default function Organizer() {
  const [events, setEvents] = useState([]);
  const [status, setStatus] = useState('loading');
  const [error, setError] = useState('');

  const refresh = useCallback(() => {
    return listMyEvents()
      .then((data) => {
        setEvents(data.events);
        setStatus('ready');
        setError('');
      })
      .catch((err) => {
        setError(err.message);
        setStatus('error');
      });
  }, []);

  useEffect(() => {
    refresh();
  }, [refresh]);

  return (
    <Stack spacing={3} className="organizer-dashboard">
      <Box className="organizer-dashboard-hero">
        <Typography className="organizer-dashboard-eyebrow">
          EVENT MANAGEMENT
        </Typography>

        <Typography variant="h3" component="h1">
          My events
        </Typography>

        <Typography>
          Create events, manage ticket types and control publication from one place.
        </Typography>
      </Box>

      <NewEventForm onCreated={refresh} />

      <Box className="organizer-events-section">
        <Typography variant="h5" component="h2">
          Your event listings
        </Typography>

        {status === 'loading' && (
          <Typography role="status" color="text.secondary">
            Loading your events…
          </Typography>
        )}

        {status === 'error' && (
          <Alert severity="error">
            Could not load your events. {error}
          </Alert>
        )}

        {status === 'ready' && events.length === 0 && (
          <Box className="event-empty-state">
            <Typography variant="h6">
              You have no events yet.
            </Typography>
            <Typography>
              Create your first event using the form above.
            </Typography>
          </Box>
        )}

        {status === 'ready' && events.length > 0 && (
          <Stack
            component="ul"
            spacing={2}
            className="organizer-event-list"
          >
            {events.map((event) => (
              <EventRow
                key={event.id}
                event={event}
                onChanged={refresh}
              />
            ))}
          </Stack>
        )}
      </Box>
    </Stack>
  );
}
