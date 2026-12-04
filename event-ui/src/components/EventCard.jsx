import { Link as RouterLink } from 'react-router-dom';
import { useState } from 'react';
import { Card, CardActionArea, CardContent, Chip, Stack, Typography, Box, Button, Collapse } from '@mui/material';
import { formatDate, formatMoney } from '../lib/format.js';
import { getEvent } from '../api/api.js';

function getEventArtwork(title) {
  const value = String(title || '').toLowerCase();
  if (/\b(health|wellness|fitness|medical|yoga|workout)\b/.test(value)) return '/images/event-wellness.svg';
  if (/\b(creative|music|art|arts|festival|concert|theatre|dance|film)\b/.test(value)) return '/images/event-arts.svg';
  if (/\b(tech|digital|innovation|software|startup|data|database|coding|developer|conference|workshop)\b/.test(value)) return '/images/event-tech.svg';
  return '/images/event-gathering.svg';
}

export default function EventCard({ event }) {
  const [tiers, setTiers] = useState(null);
  const [expanded, setExpanded] = useState(false);
  // The real list sends the totals on each event. The Build 6 mock sends the tiers instead.
  const seatsLeft = event.seatsLeft ?? event.tiers.reduce((sum, t) => sum + t.seatsLeft, 0);
  const fromCents = event.minPriceCents ?? Math.min(...event.tiers.map((t) => t.priceCents));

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
    <Card variant="outlined" sx={{ height: '100%' }}>
      <CardActionArea component={RouterLink} to={`/events/${event.id}`} sx={{ height: '100%' }}>
        <CardContent>
          <Box component="img" src={getEventArtwork(event.title)} alt="" sx={{ width: '100%', height: 140, objectFit: 'cover', borderRadius: 2, mb: 1.5 }} />
          <Stack spacing={1}>
            <Typography variant="h6" component="h2">
              {event.title}
            </Typography>
            <Typography color="text.secondary">
              {event.venue}, {event.city}
            </Typography>
            <Typography color="text.secondary">{formatDate(event.startsAt)}</Typography>
            <Stack direction="row" justifyContent="space-between" alignItems="center">
              <Typography fontWeight={700}>From {formatMoney(fromCents)}</Typography>
              {seatsLeft === 0 ? (
                <Chip label="Sold out" color="error" size="small" />
              ) : (
                <Chip label={`${seatsLeft} left`} color="primary" size="small" variant="outlined" />
              )}
            </Stack>
          </Stack>
        </CardContent>
      </CardActionArea>
      <CardContent sx={{ pt: 0 }}>
        <Button size="small" onClick={toggleTiers} aria-expanded={expanded}>
          {expanded ? 'Hide ticket types' : 'Show ticket types'}
        </Button>
        <Collapse in={expanded}>
          <Stack spacing={1} sx={{ mt: 1 }}>
            {tiers === null ? (
              <Typography variant="body2" color="text.secondary">Loading ticket types…</Typography>
            ) : tiers.length === 0 ? (
              <Typography variant="body2" color="text.secondary">No ticket types are available.</Typography>
            ) : tiers.map((tier) => (
              <Stack key={tier.id} direction="row" justifyContent="space-between" alignItems="center">
                <Typography variant="body2">{tier.name}</Typography>
                <Typography variant="body2" fontWeight={700}>{formatMoney(tier.priceCents)}</Typography>
                <Chip
                  size="small"
                  color={tier.seatsLeft > 0 ? 'primary' : 'error'}
                  label={tier.seatsLeft > 0 ? `${tier.seatsLeft} available` : 'Sold out'}
                  variant="outlined"
                />
              </Stack>
            ))}
          </Stack>
        </Collapse>
      </CardContent>
    </Card>
  );
}
