import { useCallback, useEffect, useState } from 'react';
import {
  Alert,
  Box,
  Button,
  Chip,
  MenuItem,
  Paper,
  Stack,
  TextField,
  Typography,
} from '@mui/material';

import {
  assignStaff,
  createStaff,
  importStaff,
  listMyEvents,
  listStaff,
  removeStaff,
  unassignStaff,
} from '../api/api.js';

const REASONS = {
  INVALID_EMAIL: 'Not a valid email address',
  DUPLICATE_IN_FILE: 'Repeated in this file',
  EMAIL_TAKEN: 'Already has an account',
  PASSWORD_TOO_SHORT: 'Password is shorter than 8 characters',
  NOT_FOUND: 'Event not found',
};

function csvCell(value) {
  const text = String(value ?? '');
  return /[",\n\r]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
}

// Lets the organizer keep the generated passwords: they are shown only once.
function downloadCredentials(rows) {
  const lines = ['name,email,temporary_password'];
  for (const row of rows) {
    lines.push([row.name, row.email, row.temporaryPassword].map(csvCell).join(','));
  }

  const url = URL.createObjectURL(
    new Blob([lines.join('\n')], { type: 'text/csv' }),
  );
  const link = document.createElement('a');
  link.href = url;
  link.download = 'staff-credentials.csv';
  link.click();
  URL.revokeObjectURL(url);
}

function EventSelect({ events, value, onChange, label = 'Assign to event (optional)' }) {
  return (
    <TextField
      select
      label={label}
      value={value}
      onChange={(e) => onChange(e.target.value)}
      fullWidth
    >
      <MenuItem value="">No event yet</MenuItem>
      {events.map((event) => (
        <MenuItem key={event.id} value={event.id}>
          {event.title}
        </MenuItem>
      ))}
    </TextField>
  );
}

function AddStaffForm({ events, onDone }) {
  const [form, setForm] = useState({ name: '', email: '', password: '', eventId: '' });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState(null);

  const set = (field) => (e) =>
    setForm((current) => ({ ...current, [field]: e.target.value }));

  async function handleSubmit(e) {
    e.preventDefault();
    setBusy(true);
    setError('');
    setResult(null);

    try {
      const created = await createStaff(form);
      setResult(created);
      setForm({ name: '', email: '', password: '', eventId: form.eventId });
      onDone();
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
            Add a staff member
          </Typography>
          <Typography variant="body2" color="text.secondary">
            Staff can scan tickets only for the events you assign them to.
          </Typography>
        </Box>

        <TextField label="Full name" value={form.name} onChange={set('name')} fullWidth />
        <TextField
          label="Email address"
          type="email"
          value={form.email}
          onChange={set('email')}
          required
          fullWidth
        />
        <TextField
          label="Password (optional)"
          type="text"
          value={form.password}
          onChange={set('password')}
          helperText="Leave empty to generate a temporary password. At least 8 characters if you type one."
          autoComplete="off"
          fullWidth
        />
        <EventSelect
          events={events}
          value={form.eventId}
          onChange={(eventId) => setForm((current) => ({ ...current, eventId }))}
        />

        {error && <Alert severity="error">{error}</Alert>}

        {result && (
          <Alert severity="success">
            Created {result.user.email}.
            {result.temporaryPassword && (
              <>
                {' '}Temporary password: <strong>{result.temporaryPassword}</strong>. It is
                shown only once, so share it now.
              </>
            )}
          </Alert>
        )}

        <Button type="submit" variant="contained" disabled={busy}>
          {busy ? 'Creating…' : 'Create staff account'}
        </Button>
      </Stack>
    </Paper>
  );
}

function ImportStaffForm({ events, onDone }) {
  const [csv, setCsv] = useState('');
  const [eventId, setEventId] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState(null);

  async function handleFile(e) {
    const file = e.target.files?.[0];
    if (!file) return;
    setCsv(await file.text());
    e.target.value = '';
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setBusy(true);
    setError('');
    setResult(null);

    try {
      const imported = await importStaff({ csv, eventId });
      setResult(imported);
      if (imported.createdCount > 0) {
        setCsv('');
        onDone();
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  const withPasswords = result?.created.filter((row) => row.temporaryPassword) ?? [];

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
            Import staff from CSV
          </Typography>
          <Typography variant="body2" color="text.secondary">
            Columns: name, email, password. Leave the password empty to generate one.
            Up to 200 people at a time.
          </Typography>
        </Box>

        <Button component="label" variant="outlined">
          Choose a .csv file
          <input type="file" accept=".csv,text/csv" hidden onChange={handleFile} />
        </Button>

        <TextField
          label="…or paste CSV here"
          value={csv}
          onChange={(e) => setCsv(e.target.value)}
          placeholder={'name,email,password\nAda Obi,ada@example.com,\nBayo Ade,bayo@example.com,'}
          multiline
          minRows={5}
          fullWidth
        />

        <EventSelect events={events} value={eventId} onChange={setEventId} />

        {error && <Alert severity="error">{error}</Alert>}

        {result && (
          <Stack spacing={1.5}>
            <Alert severity={result.createdCount > 0 ? 'success' : 'warning'}>
              Created {result.createdCount}, skipped {result.skippedCount}.
            </Alert>

            {withPasswords.length > 0 && (
              <Alert
                severity="info"
                action={
                  <Button color="inherit" size="small" onClick={() => downloadCredentials(withPasswords)}>
                    Download
                  </Button>
                }
              >
                {withPasswords.length} temporary password(s) were generated. They are shown
                only once, so download them now.
              </Alert>
            )}

            {result.skipped.length > 0 && (
              <Box>
                <Typography variant="subtitle2">Skipped rows</Typography>
                {result.skipped.map((row) => (
                  <Typography key={row.row} variant="body2">
                    Row {row.row}: {row.email || '(empty)'} - {REASONS[row.reason] ?? row.reason}
                  </Typography>
                ))}
              </Box>
            )}
          </Stack>
        )}

        <Button type="submit" variant="contained" disabled={busy || !csv.trim()}>
          {busy ? 'Importing…' : 'Import staff'}
        </Button>
      </Stack>
    </Paper>
  );
}

function StaffRow({ member, events, onChanged, onError }) {
  const [pick, setPick] = useState('');
  const titleOf = (id) => events.find((event) => event.id === id)?.title ?? 'Unknown event';
  const unassigned = events.filter((event) => !member.eventIds.includes(event.id));

  async function run(action) {
    onError('');
    try {
      await action();
      onChanged();
    } catch (err) {
      onError(err.message);
    }
  }

  return (
    <Paper variant="outlined" className="organizer-event-card">
      <Stack spacing={1.5}>
        <Box>
          <Typography variant="h6" component="h3">
            {member.name || member.email}
          </Typography>
          {member.name && (
            <Typography variant="body2" color="text.secondary">
              {member.email}
            </Typography>
          )}
        </Box>

        <Stack direction="row" spacing={1} useFlexGap sx={{ flexWrap: 'wrap' }}>
          {member.eventIds.length === 0 && (
            <Typography variant="body2" color="text.secondary">
              Not assigned to any event yet
            </Typography>
          )}
          {member.eventIds.map((id) => (
            <Chip
              key={id}
              label={titleOf(id)}
              onDelete={() => run(() => unassignStaff(id, member.id))}
            />
          ))}
        </Stack>

        <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1}>
          <TextField
            select
            size="small"
            label="Assign to event"
            value={pick}
            onChange={(e) => setPick(e.target.value)}
            sx={{ minWidth: 220 }}
          >
            {unassigned.map((event) => (
              <MenuItem key={event.id} value={event.id}>
                {event.title}
              </MenuItem>
            ))}
          </TextField>

          <Button
            variant="outlined"
            disabled={!pick}
            onClick={() =>
              run(async () => {
                await assignStaff(pick, member.id);
                setPick('');
              })
            }
          >
            Assign
          </Button>

          <Button
            color="error"
            onClick={() => {
              if (window.confirm(`Remove ${member.email}? They will lose all access.`)) {
                run(() => removeStaff(member.id));
              }
            }}
          >
            Remove account
          </Button>
        </Stack>
      </Stack>
    </Paper>
  );
}

export default function OrganizerStaff() {
  const [staff, setStaff] = useState([]);
  const [events, setEvents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    try {
      const [staffList, eventList] = await Promise.all([listStaff(), listMyEvents()]);
      setStaff(staffList);
      setEvents(eventList.events ?? eventList);
      setError('');
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  return (
    <Stack spacing={4}>
      <Box className="organizer-dashboard-hero">
        <Typography className="organizer-dashboard-eyebrow">
          TEAM MANAGEMENT
        </Typography>

        <Typography variant="h3" component="h1">
          My staff
        </Typography>

        <Typography>
          Create check-in accounts for your team and choose which of your events each person
          can scan.
        </Typography>
      </Box>

      {error && <Alert severity="error">{error}</Alert>}

      <Box sx={{ display: 'grid', gap: 3, gridTemplateColumns: { xs: '1fr', md: '1fr 1fr' } }}>
        <AddStaffForm events={events} onDone={load} />
        <ImportStaffForm events={events} onDone={load} />
      </Box>

      <Box className="organizer-events-section">
        <Typography variant="h5" component="h2">
          Your staff ({staff.length})
        </Typography>

        {loading && (
          <Typography role="status" sx={{ color: 'rgba(255, 255, 255, 0.82)' }}>
            Loading…
          </Typography>
        )}

        {!loading && staff.length === 0 && (
          <Box className="event-empty-state">
            <Typography>
              No staff yet. Add someone above or import a CSV.
            </Typography>
          </Box>
        )}

        <Stack spacing={2}>
          {staff.map((member) => (
            <StaffRow
              key={member.id}
              member={member}
              events={events}
              onChanged={load}
              onError={setError}
            />
          ))}
        </Stack>
      </Box>
    </Stack>
  );
}
