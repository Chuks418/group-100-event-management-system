import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { readFileSync } from 'node:fs';

import { createAppServer } from '../src/http/app.js';
import { createApiRouter } from '../src/http/routes.js';
import { createSqliteRepository } from '../src/repositories/sqlite.js';
import { createEventService } from '../src/services/eventService.js';
import { createBookingService } from '../src/services/bookingService.js';
import { createAuthService } from '../src/services/authService.js';
import { createMockPaymentGateway } from '../src/lib/mockPaymentGateway.js';
import { createWaitlistService } from '../src/services/waitlistService.js';
import { createCheckinService } from '../src/services/checkinService.js';
import { createTicketToken } from '../src/lib/ticketToken.js';
import { parseCsv } from '../src/lib/csv.js';
import { migrateDatabase } from '../src/db/connection.js';
import { createRateLimiter } from '../src/lib/rateLimit.js';

process.env.JWT_SECRET ??= 'EventHub-Test-Secret-At-Least-32-Characters-Long';
process.env.TICKET_SECRET ??= 'EventHub-Test-Ticket-Secret-At-Least-32-Characters';

describe('csv parser', () => {
  it('handles quotes, commas, CRLF, BOM and blank lines', () => {
    const rows = parseCsv('﻿email,password\r\n"a@x.com","pa,ss""w"\r\n\r\nb@x.com,\r\n');
    assert.deepEqual(rows.map((r) => r.cells), [
      ['email', 'password'],
      ['a@x.com', 'pa,ss"w'],
      ['b@x.com', ''],
    ]);
    assert.equal(rows[2].line, 4);
  });

  it('rejects an unclosed quote', () => {
    assert.throws(() => parseCsv('a,"b'), /never closed/);
  });
});

describe('organizer accounts and their staff', () => {
  let server;
  let baseUrl;
  let db;
  let repository;

  async function request(path, { method = 'GET', token, body, raw } = {}) {
    const headers = {};
    if (token) headers.authorization = `Bearer ${token}`;
    if (body !== undefined || raw !== undefined) headers['content-type'] = 'application/json';

    const response = await fetch(`${baseUrl}${path}`, {
      method,
      headers,
      body: raw ?? (body === undefined ? undefined : JSON.stringify(body)),
    });

    return { status: response.status, data: await response.json() };
  }

  const registerOrganizer = (email) =>
    request('/api/auth/organizer-signup', {
      method: 'POST',
      body: { name: 'Org Person', email, password: 'Password123!' },
    });

  async function publishedEvent(token) {
    const created = await request('/api/events', {
      method: 'POST',
      token,
      body: {
        title: 'Scoped Event',
        city: 'Lagos',
        venue: 'Hall',
        startsAt: '2027-06-15T10:00:00.000Z',
      },
    });
    const tier = await request(`/api/events/${created.data.id}/tiers`, {
      method: 'POST',
      token,
      body: { name: 'Regular', priceCents: 1000, capacity: 5 },
    });
    await request(`/api/events/${created.data.id}/publish`, { method: 'POST', token });
    return { event: created.data, tier: tier.data };
  }

  async function paidTicket(tierId) {
    const attendee = await request('/api/auth/signup', {
      method: 'POST',
      body: { name: 'Att', email: `att-${Math.random()}@example.com`, password: 'Password123!' },
    });
    const booking = await request('/api/bookings', {
      method: 'POST',
      token: attendee.data.token,
      body: { tierId, quantity: 1 },
    });
    const paid = await request(`/api/bookings/${booking.data.reference}/pay`, {
      method: 'POST',
      token: attendee.data.token,
    });
    return paid.data.ticketToken;
  }

  async function staffToken(email, password) {
    const login = await request('/api/auth/login', {
      method: 'POST',
      body: { email, password },
    });
    assert.equal(login.status, 200);
    return login.data.token;
  }

  before(async () => {
    db = new DatabaseSync(':memory:');
    db.exec('PRAGMA foreign_keys = ON');
    db.exec(readFileSync(new URL('../src/db/schema.sql', import.meta.url), 'utf8'));
    db.exec(
      'CREATE UNIQUE INDEX users_email_unique ON users(email COLLATE NOCASE) WHERE email IS NOT NULL',
    );

    repository = createSqliteRepository(db);

    const router = createApiRouter(
      createEventService(repository),
      createBookingService(repository, createMockPaymentGateway(), { createTicketToken }),
      createAuthService(repository),
      repository,
      createWaitlistService(repository),
      createCheckinService(repository),
      {
        // Every test shares one address, so the limits are lifted here and
        // tested separately below.
        loginRateLimiter: createRateLimiter({ limit: 10_000, windowMs: 60_000 }),
        checkinRateLimiter: createRateLimiter({ limit: 10_000, windowMs: 60_000 }),
        signupRateLimiter: createRateLimiter({ limit: 10_000, windowMs: 60_000 }),
      },
    );

    server = createAppServer({ router });
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    baseUrl = `http://127.0.0.1:${server.address().port}`;
  });

  after(async () => {
    await new Promise((resolve) => server.close(resolve));
    db.close();
  });

  it('lets anyone register as an organizer, with the role fixed by the server', async () => {
    const result = await request('/api/auth/organizer-signup', {
      method: 'POST',
      body: { name: 'Org One', email: 'Org1@Example.com', password: 'Password123!', role: 'staff' },
    });

    assert.equal(result.status, 201);
    assert.equal(result.data.user.role, 'organizer');
    assert.equal(result.data.user.email, 'org1@example.com');
    assert.equal(result.data.user.passwordHash, undefined);
    assert.ok(result.data.token);
  });

  it('rejects a duplicate email, a bad email and a short password', async () => {
    await registerOrganizer('dup-org@example.com');

    const dup = await registerOrganizer('DUP-ORG@example.com');
    assert.equal(dup.status, 409);

    const bad = await registerOrganizer('not-an-email');
    assert.equal(bad.status, 400);

    const short = await request('/api/auth/organizer-signup', {
      method: 'POST',
      body: { name: 'Short', email: 'short@example.com', password: '123' },
    });
    assert.equal(short.status, 400);
  });

  it('requires a name for organizer sign-up', async () => {
    const result = await request('/api/auth/organizer-signup', {
      method: 'POST',
      body: { email: 'noname@example.com', password: 'Password123!' },
    });
    assert.equal(result.status, 400);
  });

  it('keeps public signup attendee-only', async () => {
    const result = await request('/api/auth/signup', {
      method: 'POST',
      body: { name: 'Sneaky', email: 'sneaky@example.com', password: 'Password123!', role: 'organizer' },
    });
    assert.notEqual(result.status, 201);
  });

  it('lets an organizer create staff with a generated or chosen password', async () => {
    const org = (await registerOrganizer('org-create@example.com')).data;

    const generated = await request('/api/organizer/staff', {
      method: 'POST',
      token: org.token,
      body: { email: 'gen@example.com' },
    });
    assert.equal(generated.status, 201);
    assert.equal(generated.data.user.role, 'staff');
    assert.equal(generated.data.user.organizerId, org.user.id);
    assert.ok(generated.data.temporaryPassword.length >= 12);

    // The generated password really works, and is not stored in plain text.
    await staffToken('gen@example.com', generated.data.temporaryPassword);
    const row = db.prepare('SELECT password_hash FROM users WHERE email = ?').get('gen@example.com');
    assert.ok(!row.password_hash.includes(generated.data.temporaryPassword));

    const chosen = await request('/api/organizer/staff', {
      method: 'POST',
      token: org.token,
      body: { email: 'chosen@example.com', password: 'ChosenPass1!' },
    });
    assert.equal(chosen.status, 201);
    assert.equal(chosen.data.temporaryPassword, undefined);

    const list = await request('/api/organizer/staff', { token: org.token });
    assert.deepEqual(list.data.map((s) => s.email).sort(), ['chosen@example.com', 'gen@example.com']);
  });

  it('blocks attendees, staff and anonymous callers from the staff endpoints', async () => {
    const org = (await registerOrganizer('org-guard@example.com')).data;
    const created = await request('/api/organizer/staff', {
      method: 'POST',
      token: org.token,
      body: { email: 'guard-staff@example.com', password: 'Password123!' },
    });
    const staff = await staffToken('guard-staff@example.com', 'Password123!');
    const attendee = (
      await request('/api/auth/signup', {
        method: 'POST',
        body: { name: 'Guard', email: 'guard-att@example.com', password: 'Password123!' },
      })
    ).data;

    for (const token of [staff, attendee.token]) {
      const r = await request('/api/organizer/staff', {
        method: 'POST',
        token,
        body: { email: 'x@example.com' },
      });
      assert.equal(r.status, 403);
    }

    assert.equal((await request('/api/organizer/staff')).status, 401);
    assert.equal(created.status, 201);
  });

  it('imports staff from CSV, reporting bad, duplicate and existing rows', async () => {
    const org = (await registerOrganizer('org-csv@example.com')).data;
    await request('/api/organizer/staff', {
      method: 'POST',
      token: org.token,
      body: { email: 'existing@example.com', password: 'Password123!' },
    });

    const csv = [
      'email,password',
      'one@example.com,Password123!',
      'two@example.com,',
      'bad-email,Password123!',
      'ONE@example.com,Password123!',
      'existing@example.com,Password123!',
      'short@example.com,123',
    ].join('\n');

    const result = await request('/api/organizer/staff/import', {
      method: 'POST',
      token: org.token,
      body: { csv },
    });

    assert.equal(result.status, 200);
    assert.equal(result.data.createdCount, 2);
    assert.deepEqual(result.data.created.map((c) => c.email), ['one@example.com', 'two@example.com']);
    assert.ok(result.data.created[1].temporaryPassword);
    assert.equal(result.data.created[0].temporaryPassword, undefined);

    const reasons = Object.fromEntries(result.data.skipped.map((s) => [s.row, s.reason]));
    assert.deepEqual(reasons, {
      4: 'INVALID_EMAIL',
      5: 'DUPLICATE_IN_FILE',
      6: 'EMAIL_TAKEN',
      7: 'PASSWORD_TOO_SHORT',
    });
  });

  it('imports a CSV with no header row and email-only lines', async () => {
    const org = (await registerOrganizer('org-nohdr@example.com')).data;
    const result = await request('/api/organizer/staff/import', {
      method: 'POST',
      token: org.token,
      body: { csv: 'a1@example.com\na2@example.com\n' },
    });
    assert.equal(result.data.createdCount, 2);
    assert.ok(result.data.created.every((c) => c.temporaryPassword));
  });

  it('rejects empty, oversized and over-long CSV imports', async () => {
    const org = (await registerOrganizer('org-csv-bad@example.com')).data;
    const post = (csv) =>
      request('/api/organizer/staff/import', { method: 'POST', token: org.token, body: { csv } });

    assert.equal((await post('')).status, 400);
    assert.equal((await post('email,password\n')).status, 400);

    const many = Array.from({ length: 201 }, (_, i) => `m${i}@example.com`).join('\n');
    assert.equal((await post(many)).status, 400);
  });

  it('refuses request bodies over the size limit', async () => {
    const org = (await registerOrganizer('org-big@example.com')).data;
    const huge = JSON.stringify({ csv: 'a'.repeat(1_200_000) });
    const result = await request('/api/organizer/staff/import', {
      method: 'POST',
      token: org.token,
      raw: huge,
    });
    assert.equal(result.status, 413);
  });

  it("never shows or removes another organizer's staff", async () => {
    const a = (await registerOrganizer('org-iso-a@example.com')).data;
    const b = (await registerOrganizer('org-iso-b@example.com')).data;

    const made = await request('/api/organizer/staff', {
      method: 'POST',
      token: a.token,
      body: { email: 'iso-staff@example.com', password: 'Password123!' },
    });

    assert.deepEqual((await request('/api/organizer/staff', { token: b.token })).data, []);

    const attempt = await request(`/api/organizer/staff/${made.data.user.id}/remove`, {
      method: 'POST',
      token: b.token,
    });
    assert.equal(attempt.status, 404);

    const removed = await request(`/api/organizer/staff/${made.data.user.id}/remove`, {
      method: 'POST',
      token: a.token,
    });
    assert.equal(removed.status, 200);
    assert.deepEqual((await request('/api/organizer/staff', { token: a.token })).data, []);
  });

  it('lets an organizer assign only their own staff to their own events', async () => {
    const a = (await registerOrganizer('org-as-a@example.com')).data;
    const b = (await registerOrganizer('org-as-b@example.com')).data;

    const staffA = (
      await request('/api/organizer/staff', {
        method: 'POST',
        token: a.token,
        body: { name: 'Door A', email: 'as-staff-a@example.com' },
      })
    ).data.user;
    const staffB = (
      await request('/api/organizer/staff', {
        method: 'POST',
        token: b.token,
        body: { email: 'as-staff-b@example.com' },
      })
    ).data.user;

    const eventA = (await publishedEvent(a.token)).event;
    const eventB = (await publishedEvent(b.token)).event;

    const assignUrl = (eventId) => `/api/organizer/events/${eventId}/staff`;

    const ok = await request(assignUrl(eventA.id), {
      method: 'POST',
      token: a.token,
      body: { staffId: staffA.id },
    });
    assert.equal(ok.status, 200);

    // Repeating is harmless.
    const again = await request(assignUrl(eventA.id), {
      method: 'POST',
      token: a.token,
      body: { staffId: staffA.id },
    });
    assert.equal(again.status, 200);

    // Someone else's staff, someone else's event, unknown ids: all 404.
    for (const [token, eventId, staffId] of [
      [a.token, eventA.id, staffB.id],
      [a.token, eventB.id, staffA.id],
      [a.token, 'nope', staffA.id],
      [a.token, eventA.id, 'nope'],
    ]) {
      const r = await request(assignUrl(eventId), {
        method: 'POST',
        token,
        body: { staffId },
      });
      assert.equal(r.status, 404);
    }

    const listed = await request(assignUrl(eventA.id), { token: a.token });
    assert.deepEqual(listed.data.map((s) => s.email), ['as-staff-a@example.com']);
    assert.equal((await request(assignUrl(eventA.id), { token: b.token })).status, 404);

    const mine = await request('/api/organizer/staff', { token: a.token });
    assert.deepEqual(mine.data[0].eventIds, [eventA.id]);

    const removed = await request(`${assignUrl(eventA.id)}/${staffA.id}/remove`, {
      method: 'POST',
      token: a.token,
    });
    assert.equal(removed.status, 200);
    assert.deepEqual((await request(assignUrl(eventA.id), { token: a.token })).data, []);
  });

  it('assigns at creation and on CSV import when an eventId is given', async () => {
    const org = (await registerOrganizer('org-ev@example.com')).data;
    const other = (await registerOrganizer('org-ev-other@example.com')).data;
    const mine = (await publishedEvent(org.token)).event;
    const theirs = (await publishedEvent(other.token)).event;

    const one = await request('/api/organizer/staff', {
      method: 'POST',
      token: org.token,
      body: { email: 'ev-one@example.com', eventId: mine.id },
    });
    assert.equal(one.status, 201);

    const csv = await request('/api/organizer/staff/import', {
      method: 'POST',
      token: org.token,
      body: { csv: 'name,email\nAda,ev-two@example.com\nBayo,ev-three@example.com', eventId: mine.id },
    });
    assert.equal(csv.data.createdCount, 2);
    assert.equal(csv.data.created[0].name, 'Ada');

    const assigned = await request(`/api/organizer/events/${mine.id}/staff`, { token: org.token });
    assert.equal(assigned.data.length, 3);

    // A foreign event is refused before any account is created.
    const before = db.prepare('SELECT COUNT(*) AS n FROM users').get().n;
    const refused = await request('/api/organizer/staff/import', {
      method: 'POST',
      token: org.token,
      body: { csv: 'ev-four@example.com', eventId: theirs.id },
    });
    assert.equal(refused.status, 404);
    assert.equal(db.prepare('SELECT COUNT(*) AS n FROM users').get().n, before);
  });

  it('lets assigned staff check in, and no one else', async () => {
    const a = (await registerOrganizer('org-scan-a@example.com')).data;
    const b = (await registerOrganizer('org-scan-b@example.com')).data;

    const mine = await publishedEvent(a.token);
    const theirs = await publishedEvent(b.token);

    await request('/api/organizer/staff', {
      method: 'POST',
      token: a.token,
      body: { email: 'scan-staff@example.com', password: 'Password123!', eventId: mine.event.id },
    });
    const staff = await staffToken('scan-staff@example.com', 'Password123!');

    const foreign = await request('/api/checkin', {
      method: 'POST',
      token: staff,
      body: { ticketToken: await paidTicket(theirs.tier.id), eventId: theirs.event.id },
    });
    assert.equal(foreign.status, 403);

    const own = await request('/api/checkin', {
      method: 'POST',
      token: staff,
      body: { ticketToken: await paidTicket(mine.tier.id), eventId: mine.event.id },
    });
    assert.equal(own.status, 200);
    assert.equal(own.data.success, true);

    // Unassigned: same organizer, but never given this event.
    const second = await publishedEvent(a.token);
    const denied = await request('/api/checkin', {
      method: 'POST',
      token: staff,
      body: { ticketToken: await paidTicket(second.tier.id), eventId: second.event.id },
    });
    assert.equal(denied.status, 403);
  });

  it('lets one staff member work several events, and shows them only those', async () => {
    const org = (await registerOrganizer('org-multi@example.com')).data;
    const other = (await registerOrganizer('org-multi-other@example.com')).data;

    const first = await publishedEvent(org.token);
    const second = await publishedEvent(org.token);
    const third = await publishedEvent(org.token);
    const foreign = await publishedEvent(other.token);

    const staff = (
      await request('/api/organizer/staff', {
        method: 'POST',
        token: org.token,
        body: { email: 'multi-staff@example.com', password: 'Password123!', eventId: first.event.id },
      })
    ).data.user;

    // The same staff member joins a second event; the third is never assigned.
    const more = await request(`/api/organizer/events/${second.event.id}/staff`, {
      method: 'POST',
      token: org.token,
      body: { staffId: staff.id },
    });
    assert.equal(more.status, 200);

    const token = await staffToken('multi-staff@example.com', 'Password123!');

    const mine = await request('/api/staff/events', { token });
    assert.equal(mine.status, 200);
    assert.deepEqual(
      mine.data.events.map((e) => e.id).sort(),
      [first.event.id, second.event.id].sort(),
    );

    // They can scan at both assigned events, but not the third or a foreign one.
    for (const { event, tier } of [first, second]) {
      const ok = await request('/api/checkin', {
        method: 'POST',
        token,
        body: { ticketToken: await paidTicket(tier.id), eventId: event.id },
      });
      assert.equal(ok.status, 200);
    }

    for (const { event, tier } of [third, foreign]) {
      const denied = await request('/api/checkin', {
        method: 'POST',
        token,
        body: { ticketToken: await paidTicket(tier.id), eventId: event.id },
      });
      assert.equal(denied.status, 403);
    }
  });

  it('only staff may list assigned events', async () => {
    const org = (await registerOrganizer('org-se@example.com')).data;
    assert.equal((await request('/api/staff/events', { token: org.token })).status, 403);
    assert.equal((await request('/api/staff/events')).status, 401);
  });

  it('removing staff also removes their assignments', async () => {
    const org = (await registerOrganizer('org-rm@example.com')).data;
    const { event } = await publishedEvent(org.token);
    const staff = (
      await request('/api/organizer/staff', {
        method: 'POST',
        token: org.token,
        body: { email: 'rm-staff@example.com', eventId: event.id },
      })
    ).data.user;

    const removed = await request(`/api/organizer/staff/${staff.id}/remove`, {
      method: 'POST',
      token: org.token,
    });
    assert.equal(removed.status, 200);
    assert.equal(
      db.prepare('SELECT COUNT(*) AS n FROM staff_event_assignments WHERE staff_id = ?').get(staff.id).n,
      0,
    );
  });

  it('rate-limits organizer sign-up', async () => {
    const limited = createAppServer({
      router: createApiRouter(
        createEventService(repository),
        createBookingService(repository, createMockPaymentGateway(), { createTicketToken }),
        createAuthService(repository),
        repository,
        createWaitlistService(repository),
        createCheckinService(repository),
        { signupRateLimiter: createRateLimiter({ limit: 2, windowMs: 60_000 }) },
      ),
    });
    await new Promise((resolve) => limited.listen(0, '127.0.0.1', resolve));
    const url = `http://127.0.0.1:${limited.address().port}/api/auth/organizer-signup`;

    const statuses = [];
    for (let i = 0; i < 3; i += 1) {
      const r = await fetch(url, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ name: "RL", email: `rl${i}@example.com`, password: 'Password123!' }),
      });
      statuses.push(r.status);
    }
    await new Promise((resolve) => limited.close(resolve));

    assert.deepEqual(statuses, [201, 201, 429]);
  });

  it('migrates an older users table by adding organizer_id', async () => {
    const old = new DatabaseSync(':memory:');
    old.exec(
      "CREATE TABLE users (id TEXT PRIMARY KEY, email TEXT, password_hash TEXT, role TEXT NOT NULL DEFAULT 'attendee', created_at TEXT)",
    );
    old.exec('CREATE TABLE events (id TEXT PRIMARY KEY)');
    old.exec('CREATE TABLE ticket_tiers (id TEXT PRIMARY KEY)');
    old.exec('CREATE TABLE bookings (id TEXT PRIMARY KEY)');
    old.exec('CREATE TABLE waitlist_entries (id TEXT PRIMARY KEY, status TEXT, quantity INTEGER)');

    migrateDatabase(old);
    migrateDatabase(old); // running twice must be harmless

    const columns = old.prepare('PRAGMA table_info(users)').all().map((c) => c.name);
    old.close();
    assert.ok(columns.includes('organizer_id'));
  });
});
