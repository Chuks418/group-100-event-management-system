import { Link as RouterLink } from 'react-router-dom';
import { useState } from 'react';
import {
  Card,
  CardActionArea,
  CardContent,
  Chip,
  Stack,
  Typography,
  Box,
  Button,
  Collapse,
  Divider,
} from '@mui/material';

import { formatDate, formatMoney } from '../lib/format.js';
import { getEvent } from '../api/api.js';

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

export default function EventCard({ event }) {
  const [tiers, setTiers] = useState(null);
  const [expanded, setExpanded] = useState(false);

  // Support both the real event list and the Build 6 mock response.
  const seatsLeft = event.seatsLeft ??
    event.tiers.reduce((sum, tier) => sum + tier.seatsLeft, 0);

  const fromCents = event.minPriceCents ??
    Math.min(...event.tiers.map((tier) => tier.priceCents));

  async function toggleTiers() {
    const next = !expanded;
    setExpanded(next);

    if (next && tiers === null) {
      try {
        const details = await getEvent(event.id);
        setTiers(details.tiers ?? []);
      } catch {
        setTiers([]);
      }
    }
  }

  return (
    <Card variant="outlined" className="event-card" sx={{ height: '100%' }}>
      <CardActionArea
        component={RouterLink}
        to={`/events/${event.id}`}
        className="event-card-link"
      >
        <Box className="event-card-image-wrap">
          <Box
            component="img"
            src={getEventArtwork(event.title)}
            alt=""
            className="event-card-image"
          />

          <Chip
            className="event-card-date-chip"
            label={formatDate(event.startsAt)}
            size="small"
          />
        </Box>

        <CardContent className="event-card-content">
          <Stack spacing={1.2}>
            <Typography variant="h6" component="h2" className="event-card-title">
              {event.title}
            </Typography>

            <Typography variant="body2" className="event-card-location">
              <span aria-hidden="true">⌖ </span>
              {event.venue}, {event.city}
            </Typography>

            <Divider />

            <Stack
              direction="row"
              justifyContent="space-between"
              alignItems="center"
              gap={1}
            >
              <Box>
                <Typography variant="caption" color="text.secondary">
                  Starting from
                </Typography>
                <Typography fontWeight={800} className="event-card-price">
                  {formatMoney(fromCents)}
                </Typography>
              </Box>

              {seatsLeft === 0 ? (
                <Chip label="Sold out" color="error" size="small" />
              ) : (
                <Chip
                  label={`${seatsLeft} left`}
                  color="success"
                  size="small"
                  variant="outlined"
                />
              )}
            </Stack>
          </Stack>
        </CardContent>
      </CardActionArea>

      <CardContent className="event-card-extra">
        <Button
          size="small"
          fullWidth
          onClick={toggleTiers}
          aria-expanded={expanded}
          aria-label={`${expanded ? 'Hide' : 'Show'} ticket types for ${event.title}`}
        >
          {expanded ? 'Hide ticket types ↑' : 'View ticket types ↓'}
        </Button>

        <Collapse in={expanded}>
          <Divider sx={{ my: 1.5 }} />

          <Stack spacing={1.2}>
            {tiers === null ? (
              <Typography variant="body2" color="text.secondary">
                Loading ticket types…
              </Typography>
            ) : tiers.length === 0 ? (
              <Typography variant="body2" color="text.secondary">
                No ticket types are available.
              </Typography>
            ) : (
              tiers.map((tier) => (
                <Stack
                  key={tier.id}
                  direction="row"
                  justifyContent="space-between"
                  alignItems="center"
                  gap={1}
                >
                  <Box sx={{ minWidth: 0 }}>
                    <Typography variant="body2" fontWeight={700}>
                      {tier.name}
                    </Typography>
                    <Typography variant="caption" color="text.secondary">
                      {formatMoney(tier.priceCents)}
                    </Typography>
                  </Box>

                  <Chip
                    size="small"
                    color={tier.seatsLeft > 0 ? 'success' : 'error'}
                    label={tier.seatsLeft > 0
                      ? `${tier.seatsLeft} available`
                      : 'Sold out'}
                    variant="outlined"
                  />
                </Stack>
              ))
            )}
          </Stack>
        </Collapse>
      </CardContent>
    </Card>
  );
}
