import { useEffect, useState } from 'react';
import {
  Alert,
  Box,
  Button,
  FormControl,
  FormControlLabel,
  InputLabel,
  MenuItem,
  Select,
  Skeleton,
  Stack,
  Switch,
  TextField,
  Typography,
} from '@mui/material';

import EventCard from '../components/EventCard.jsx';
import { useEvents } from '../hooks/useEvents.js';
import { listEvents } from '../api/api.js';

function Results({
  events,
  total,
  status,
  error,
  hasMore,
  loadMore,
  loadingMore,
  loadMoreError,
}) {
  if (status === 'loading') {
    return (
      <Box>
        <Typography role="status" color="text.secondary" sx={{ mb: 2 }}>
          Loading events…
        </Typography>

        <Box className="event-grid">
          {[1, 2, 3].map((n) => (
            <Skeleton key={n} variant="rounded" height={260} />
          ))}
        </Box>
      </Box>
    );
  }

  if (status === 'error') {
    return <Alert severity="error">Could not load events. {error}</Alert>;
  }

  if (status === 'empty') {
    return (
      <Box className="event-empty-state">
        <Typography variant="h6">No events found</Typography>
        <Typography>
          Try changing your search or clearing one of your filters.
        </Typography>
      </Box>
    );
  }

  return (
    <Stack spacing={2}>
      <Typography role="status" color="text.secondary">
        Showing {events.length.toLocaleString()} of {total.toLocaleString()} events
      </Typography>

      <Box component="ul" className="event-grid">
        {events.map((event) => (
          <Box component="li" key={event.id}>
            <EventCard event={event} />
          </Box>
        ))}
      </Box>

      {loadMoreError && (
        <Alert severity="error">
          Could not load more. {loadMoreError}
        </Alert>
      )}

      {hasMore && (
        <Button
          variant="outlined"
          onClick={loadMore}
          disabled={loadingMore}
          sx={{ alignSelf: 'center', minWidth: 150 }}
        >
          {loadingMore ? 'Loading…' : 'Load more events'}
        </Button>
      )}
    </Stack>
  );
}

export default function Home() {
  const [q, setQ] = useState('');
  const [city, setCity] = useState('');
  const [sort, setSort] = useState('date');
  const [onlyAvailable, setOnlyAvailable] = useState(false);
  const [maxPrice, setMaxPrice] = useState('');
  const [cities, setCities] = useState([]);

  const maxPriceCents =
    maxPrice === '' ? undefined : Math.round(Number(maxPrice) * 100);

  const list = useEvents({
    q,
    city,
    onlyAvailable,
    sort,
    maxPriceCents,
  });

  useEffect(() => {
    listEvents({ limit: 100 })
      .then(({ events }) => {
        setCities(
          [...new Set((events ?? []).map((event) => event.city).filter(Boolean))]
            .sort((a, b) => a.localeCompare(b)),
        );
      })
      .catch(() => setCities([]));
  }, []);

  return (
    <Stack spacing={{ xs: 3, md: 4 }} className="event-home">
      <Box className="event-home-hero">
        <Typography className="event-home-eyebrow">
          DISCOVER · CONNECT · EXPERIENCE
        </Typography>

        <Typography variant="h3" component="h1">
          Find your next <span>experience.</span>
        </Typography>

        <Typography className="event-home-intro">
          Discover events, explore new interests and book your next
          unforgettable experience with EventHub.
        </Typography>
      </Box>

      <Box className="event-filter-panel">
        <Stack spacing={2}>
          <Box>
            <Typography variant="h6" component="h2">
              Find an event
            </Typography>
            <Typography variant="body2" color="text.secondary">
              Search and refine the events available to you.
            </Typography>
          </Box>

          <Box className="event-filter-grid">
            <TextField
              label="Search events"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              fullWidth
            />

            <FormControl fullWidth>
              <InputLabel id="city-label">City</InputLabel>
              <Select
                labelId="city-label"
                label="City"
                value={city}
                onChange={(e) => setCity(e.target.value)}
              >
                <MenuItem value="">All cities</MenuItem>
                {cities.map((c) => (
                  <MenuItem key={c} value={c}>
                    {c}
                  </MenuItem>
                ))}
              </Select>
            </FormControl>

            <TextField
              label="Maximum price (₦)"
              type="number"
              value={maxPrice}
              onChange={(e) => setMaxPrice(e.target.value)}
              fullWidth
              slotProps={{ htmlInput: { min: 0 } }}
            />

            <FormControl fullWidth>
              <InputLabel id="sort-label">Sort by</InputLabel>
              <Select
                labelId="sort-label"
                label="Sort by"
                value={sort}
                onChange={(e) => setSort(e.target.value)}
              >
                <MenuItem value="date">Date</MenuItem>
                <MenuItem value="price">Price</MenuItem>
                <MenuItem value="availability">Availability</MenuItem>
              </Select>
            </FormControl>
          </Box>

          <FormControlLabel
            control={
              <Switch
                checked={onlyAvailable}
                onChange={(e) => setOnlyAvailable(e.target.checked)}
              />
            }
            label="Show only events with available tickets"
          />
        </Stack>
      </Box>

      <Box className="event-results-section">
        <Typography variant="h5" component="h2" className="event-section-heading">
          Upcoming events
        </Typography>

        <Results {...list} />
      </Box>
    </Stack>
  );
}
