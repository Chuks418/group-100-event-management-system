
import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { readFileSync } from 'node:fs';
import { createHmac } from 'node:crypto';
import { createCheckinService } from '../src/services/checkinService.js';
import { createTicketToken } from '../src/lib/ticketToken.js';

import { createAppServer } from '../src/http/app.js';
import { createApiRouter } from '../src/http/routes.js';
import { createSqliteRepository } from '../src/repositories/sqlite.js';
import { createEventService } from '../src/services/eventService.js';
import { createBookingService } from '../src/services/bookingService.js';
import { createAuthService } from '../src/services/authService.js';
import { createMockPaymentGateway } from '../src/lib/mockPaymentGateway.js';
import { createWaitlistService } from '../src/services/waitlistService.js';
import { createMaintenanceJob } from '../src/jobs/maintenance.js';

process.env.JWT_SECRET ??=
  'EventHub-Test-Secret-At-Least-32-Characters-Long';
  process.env.TICKET_SECRET ??=
  'EventHub-Test-Ticket-Secret-At-Least-32-Characters';

describe('Build 7 API authentication and authorization', () => {
  let server;
  let baseUrl;
  let db;

  let organizerA;
  let organizerB;
  let attendeeA;
  let attendeeB;
  let repository;
  let staffA;
  let staffB;

  async function request(path, {
    method = 'GET',
    token,
    body,
  } = {}) {
    const headers = {};

    if (token) {
      headers.authorization = `Bearer ${token}`;
    }

    if (body !== undefined) {
      headers['content-type'] = 'application/json';
    }

    const response = await fetch(`${baseUrl}${path}`, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
    });

    const data = await response.json();

    return {
      status: response.status,
      data,
    };
  }

  async function signup(email) {
  const result = await request('/api/auth/signup', {
    method: 'POST',
    body: {
        name: 'Test Attendee',
      email,
      password: 'Password123!',
    },
  });

  assert.equal(result.status, 201);

  return result.data;
}

async function createTestAccount(email, role = 'attendee') {
  const account = await signup(email);

  if (role === 'attendee') {
    return account;
  }

  // Privileged roles are provisioned directly in the test database,
  // not through public registration.
  db.prepare(
    'UPDATE users SET role = ? WHERE id = ?',
  ).run(role, account.user.id);

  // Log in again so the account receives a token reflecting its role.
  const login = await request('/api/auth/login', {
    method: 'POST',
    body: {
      email,
      password: 'Password123!',
    },
  });

  assert.equal(login.status, 200);

  return login.data;
}

  async function createPublishedEvent({
    title = 'Lagos Tech Meetup',
    capacity = 3,
    priceCents = 500000,
    token = organizerA.token,
  } = {}) {
    const created = await request('/api/events', {
      method: 'POST',
      token,
      body: {
        title,
        city: 'Lagos',
        venue: 'Victoria Island',
        startsAt: '2027-06-15T10:00:00.000Z',
      },
    });

    assert.equal(created.status, 201);

    const eventId = created.data.id;

    const tier = await request(`/api/events/${eventId}/tiers`, {
      method: 'POST',
      token,
      body: {
        name: 'Regular',
        priceCents,
        capacity,
      },
    });

    assert.equal(tier.status, 201);

    const published = await request(`/api/events/${eventId}/publish`, {
      method: 'POST',
      token,
    });

    assert.equal(published.status, 200);

    return {
      event: published.data,
      tier: tier.data,
    };
  }

  async function assignStaffToEvent(eventId, staff = staffA) {
    await repository.assignStaffToEvent(
      staff.user.id,
      eventId,
      new Date().toISOString(),
    );
  }

  async function createBooking(tierId, token = attendeeA.token, quantity = 1) {
    const result = await request('/api/bookings', {
      method: 'POST',
      token,
      body: {
        tierId,
        quantity,
      },
    });

    return result;
  }

  async function createPaidBooking(tierId, token = attendeeA.token) {
  const booking = await createBooking(tierId, token);

  assert.equal(booking.status, 201);

  const payment = await request(
    `/api/bookings/${booking.data.reference}/pay`,
    {
      method: 'POST',
      token,
    },
  );

  assert.equal(payment.status, 200);
  assert.equal(payment.data.status, 'paid');
  assert.equal(typeof payment.data.ticketToken, 'string');

  return payment.data;
}

  before(async () => {
    db = new DatabaseSync(':memory:');
    db.exec('PRAGMA foreign_keys = ON');

    const schema = readFileSync(
      new URL('../src/db/schema.sql', import.meta.url),
      'utf8',
    );

    db.exec(schema);

    // Match the unique email index created by the production migration.
    db.exec(`
      CREATE UNIQUE INDEX users_email_unique
      ON users(email COLLATE NOCASE)
      WHERE email IS NOT NULL
    `);

    repository = createSqliteRepository(db);
    const paymentGateway = createMockPaymentGateway();

    const eventService = createEventService(repository);
    const bookingService = createBookingService(
  repository,
  paymentGateway,
  {
    createTicketToken,
  },
);
    const authService = createAuthService(repository);
    const waitlistService = createWaitlistService(repository);
    const checkinService = createCheckinService(repository);

    const router = createApiRouter(
  eventService,
  bookingService,
  authService,
  repository,
  waitlistService,
  checkinService,
);

    server = createAppServer({ router });

    await new Promise((resolve) => {
      server.listen(0, '127.0.0.1', resolve);
    });

    baseUrl = `http://127.0.0.1:${server.address().port}`;

    organizerA = await createTestAccount(
  'organizer-a@example.com',
  'organizer',
);

organizerB = await createTestAccount(
  'organizer-b@example.com',
  'organizer',
);

attendeeA = await createTestAccount(
  'attendee-a@example.com',
);

attendeeB = await createTestAccount(
  'attendee-b@example.com',
);

staffA = await createTestAccount(
  'staff-a@example.com',
  'staff',
);

staffB = await createTestAccount(
  'staff-b@example.com',
  'staff',
  );
  });

  after(async () => {
    if (server) {
      await new Promise((resolve, reject) => {
        server.close((error) => {
          if (error) reject(error);
          else resolve();
        });
      });
    }

    if (db) {
      db.close();
    }
  });

  // Authentication

  it('creates an attendee account by default', async () => {
    const result = await request('/api/auth/signup', {
      method: 'POST',
      body: {
        name: 'Test Attendee',
        email: 'default-attendee@example.com',
        password: 'Password123!',
      },
    });

    assert.equal(result.status, 201);
    assert.equal(result.data.user.role, 'attendee');
    assert.equal(result.data.user.name, 'Test Attendee');
    assert.ok(result.data.token);
    assert.equal(result.data.user.email, 'default-attendee@example.com');
    assert.equal('passwordHash' in result.data.user, false);
  });

  it('rejects duplicate email addresses', async () => {
    const result = await request('/api/auth/signup', {
      method: 'POST',
      body: {
        name: 'Test Attendee',
        email: 'ORGANIZER-A@example.com',
        password: 'Password123!',
      },
    });

    assert.equal(result.status, 409);
    assert.equal(result.data.error.code, 'EMAIL_TAKEN');
  });

  it('rejects signup with a password shorter than eight characters', async () => {
    const result = await request('/api/auth/signup', {
      method: 'POST',
      body: {
        name: 'Test Attendee',
        email: 'short-password@example.com',
        password: 'short',
      },
    });

    assert.equal(result.status, 400);
    assert.equal(result.data.error.code, 'VALIDATION');
  });

   it('rejects public signup with the staff role', async () => {
    const result = await request('/api/auth/signup', {
      method: 'POST',
      body: {
        name: 'Test Attendee',
        email: 'staff@example.com',
        password: 'Password123!',
        role: 'staff',
      },
    });

    assert.equal(result.status, 400);
    assert.equal(result.data.error.code, 'VALIDATION');
  });

  it('rejects public signup with the organizer role', async () => {
    const result = await request('/api/auth/signup', {
      method: 'POST',
      body: {
        name: 'Test Attendee',
        email: 'public-organizer@example.com',
        password: 'Password123!',
        role: 'organizer',
      },
    });

    assert.equal(result.status, 400);
    assert.equal(result.data.error.code, 'VALIDATION');
  });

  it('logs in with valid credentials and returns a token', async () => {
    const result = await request('/api/auth/login', {
      method: 'POST',
      body: {
        email: 'attendee-a@example.com',
        password: 'Password123!',
      },
    });

    assert.equal(result.status, 200);
    assert.ok(result.data.token);
    assert.equal(result.data.user.role, 'attendee');
    assert.equal(result.data.user.name, 'Test Attendee');
  });

  it('uses the same error for an unknown email and wrong password', async () => {
    const wrongPassword = await request('/api/auth/login', {
      method: 'POST',
      body: {
        email: 'attendee-a@example.com',
        password: 'WrongPassword!',
      },
    });

    const unknownEmail = await request('/api/auth/login', {
      method: 'POST',
      body: {
        email: 'unknown@example.com',
        password: 'WrongPassword!',
      },
    });

    assert.equal(wrongPassword.status, 401);
    assert.equal(unknownEmail.status, 401);
    assert.equal(
      wrongPassword.data.error.code,
      'INVALID_CREDENTIALS',
    );
    assert.equal(
      unknownEmail.data.error.code,
      'INVALID_CREDENTIALS',
    );
    assert.equal(
      wrongPassword.data.error.message,
      unknownEmail.data.error.message,
    );
  });

  it('returns the authenticated user from /api/auth/me', async () => {
    const result = await request('/api/auth/me', {
      token: attendeeA.token,
    });

    assert.equal(result.status, 200);
    assert.equal(result.data.email, 'attendee-a@example.com');
    assert.equal(result.data.name, 'Test Attendee');
    assert.equal(result.data.role, 'attendee');
    assert.equal('passwordHash' in result.data, false);
  });

  it('rejects protected requests without a token', async () => {
    const result = await request('/api/auth/me');

    assert.equal(result.status, 401);
    assert.equal(result.data.error.code, 'UNAUTHENTICATED');
  });

  it('rejects an invalid or edited token', async () => {
    const result = await request('/api/auth/me', {
      token: `${attendeeA.token}edited`,
    });

    assert.equal(result.status, 401);
    assert.equal(result.data.error.code, 'UNAUTHENTICATED');
  });


  it('rejects an expired token on a protected request', async () => {
    const now = Math.floor(Date.now() / 1000);

    const header = Buffer.from(
      JSON.stringify({ alg: 'HS256', typ: 'JWT' })
    ).toString('base64url');

    const payload = Buffer.from(
      JSON.stringify({
        sub: attendeeA.user.id,
        role: 'attendee',
        iat: now - 120,
        exp: now - 60,
      })
    ).toString('base64url');

    const unsignedToken = `${header}.${payload}`;

    const signature = createHmac('sha256', process.env.JWT_SECRET)
      .update(unsignedToken)
      .digest('base64url');

    const expiredToken = `${unsignedToken}.${signature}`;

    const result = await request('/api/auth/me', {
      token: expiredToken,
    });

    assert.equal(result.status, 401);
    assert.equal(result.data.error.code, 'UNAUTHENTICATED');
  });
  // Event management and organizer authorization

  it('creates an event as a draft', async () => {
    const result = await request('/api/events', {
      method: 'POST',
      token: organizerA.token,
      body: {
        title: 'Abuja Developers Meetup',
        city: 'Abuja',
        venue: 'Central Area',
        startsAt: '2027-07-10T10:00:00.000Z',
      },
    });

    assert.equal(result.status, 201);
    assert.equal(result.data.title, 'Abuja Developers Meetup');
    assert.equal(result.data.status, 'draft');
    assert.ok(result.data.id);
  });

  it('rejects event creation without authentication', async () => {
    const result = await request('/api/events', {
      method: 'POST',
      body: {
        title: 'Test Event',
        city: 'Lagos',
        startsAt: '2027-07-10T10:00:00.000Z',
      },
    });

    assert.equal(result.status, 401);
    assert.equal(result.data.error.code, 'UNAUTHENTICATED');
  });

  it('prevents an attendee from creating an event', async () => {
    const result = await request('/api/events', {
      method: 'POST',
      token: attendeeA.token,
      body: {
        title: 'Attendee Event',
        city: 'Lagos',
        startsAt: '2027-07-10T10:00:00.000Z',
      },
    });

    assert.equal(result.status, 403);
    assert.equal(result.data.error.code, 'FORBIDDEN');
  });

  it('rejects invalid event data from an authenticated organizer', async () => {
    const result = await request('/api/events', {
      method: 'POST',
      token: organizerA.token,
      body: {
        title: '',
        city: 'Lagos',
        startsAt: 'invalid-date',
      },
    });

    assert.equal(result.status, 400);
    assert.equal(result.data.error.code, 'VALIDATION');
  });

  it('creates a ticket tier for an existing event', async () => {
    const created = await request('/api/events', {
      method: 'POST',
      token: organizerA.token,
      body: {
        title: 'Music Festival',
        city: 'Lagos',
        startsAt: '2027-08-10T10:00:00.000Z',
      },
    });

    const result = await request(`/api/events/${created.data.id}/tiers`, {
      method: 'POST',
      token: organizerA.token,
      body: {
        name: 'VIP',
        priceCents: 750000,
        capacity: 50,
      },
    });

    assert.equal(result.status, 201);
    assert.equal(result.data.priceCents, 750000);
    assert.equal(result.data.capacity, 50);
  });

  it('rejects adding a tier to a nonexistent event', async () => {
    const result = await request('/api/events/missing-event/tiers', {
      method: 'POST',
      token: organizerA.token,
      body: {
        name: 'Regular',
        priceCents: 500000,
        capacity: 10,
      },
    });

    assert.equal(result.status, 404);
    assert.equal(result.data.error.code, 'NOT_FOUND');
  });

  it('publishes an event with a ticket tier', async () => {
    const created = await request('/api/events', {
      method: 'POST',
      token: organizerA.token,
      body: {
        title: 'Published Event',
        city: 'Lagos',
        startsAt: '2027-09-10T10:00:00.000Z',
      },
    });

    await request(`/api/events/${created.data.id}/tiers`, {
      method: 'POST',
      token: organizerA.token,
      body: {
        name: 'Regular',
        priceCents: 100000,
        capacity: 20,
      },
    });

    const result = await request(`/api/events/${created.data.id}/publish`, {
      method: 'POST',
      token: organizerA.token,
    });

    assert.equal(result.status, 200);
    assert.equal(result.data.status, 'published');
  });

  it('rejects publishing an event without ticket tiers', async () => {
    const created = await request('/api/events', {
      method: 'POST',
      token: organizerA.token,
      body: {
        title: 'No Tier Event',
        city: 'Lagos',
        startsAt: '2027-09-10T10:00:00.000Z',
      },
    });

    const result = await request(`/api/events/${created.data.id}/publish`, {
      method: 'POST',
      token: organizerA.token,
    });

    assert.equal(result.status, 409);
    assert.equal(result.data.error.code, 'INVALID_STATE');
  });

  it('unpublishes an event owned by the organizer', async () => {
    const { event } = await createPublishedEvent();

    const result = await request(`/api/events/${event.id}/unpublish`, {
      method: 'POST',
      token: organizerA.token,
    });

    assert.equal(result.status, 200);
    assert.equal(result.data.status, 'draft');
  });

  it('prevents one organizer from modifying another organizer event', async () => {
    const { event } = await createPublishedEvent();

    const result = await request(`/api/events/${event.id}/unpublish`, {
      method: 'POST',
      token: organizerB.token,
    });

    assert.equal(result.status, 403);
    assert.equal(result.data.error.code, 'FORBIDDEN');
  });

  it('prevents one organizer from adding tiers to another organizer event', async () => {
    const { event } = await createPublishedEvent();

    const result = await request(`/api/events/${event.id}/tiers`, {
      method: 'POST',
      token: organizerB.token,
      body: {
        name: 'Unauthorized Tier',
        priceCents: 100000,
        capacity: 10,
      },
    });

    assert.equal(result.status, 403);
    assert.equal(result.data.error.code, 'FORBIDDEN');
  });

  it('lists and searches published events publicly', async () => {
    await createPublishedEvent({
      title: 'Lagos Technology Conference',
    });

    const result = await request('/api/events?city=lagos&q=technology');

    assert.equal(result.status, 200);
    assert.ok(Array.isArray(result.data));

    assert.ok(
      result.data.some((event) =>
        event.title.includes('Lagos Technology Conference'),
      ),
    );
  });


  it('returns a published event with its ticket tiers', async () => {
    const { event, tier } = await createPublishedEvent();

    const result = await request(`/api/events/${event.id}`);

    assert.equal(result.status, 200);
    assert.equal(result.data.id, event.id);
    assert.equal(result.data.status, 'published');
    assert.ok(Array.isArray(result.data.tiers));
    assert.equal(result.data.tiers.length, 1);
    assert.equal(result.data.tiers[0].id, tier.id);
  });

  it('does not expose draft events through the public event details endpoint', async () => {
    const draft = await request('/api/events', {
      method: 'POST',
      token: organizerA.token,
      body: {
        title: 'Private Draft Event',
        city: 'Benin City',
        venue: 'Test Venue',
        startsAt: '2027-06-15T10:00:00.000Z',
      },
    });

    assert.equal(draft.status, 201);

    const result = await request(`/api/events/${draft.data.id}`);

    assert.equal(result.status, 404);
    assert.equal(result.data.error.code, 'NOT_FOUND');
  });

  it('returns only the authenticated organizer events with their tiers', async () => {
    const { event, tier } = await createPublishedEvent();

    const otherEvent = await request('/api/events', {
      method: 'POST',
      token: organizerB.token,
      body: {
        title: 'Another Organizer Event',
        city: 'Lagos',
        venue: 'Another Venue',
        startsAt: '2027-07-15T10:00:00.000Z',
      },
    });

    assert.equal(otherEvent.status, 201);

    const result = await request('/api/organizer/events', {
      token: organizerA.token,
    });

    assert.equal(result.status, 200);
    assert.ok(Array.isArray(result.data));
    assert.ok(result.data.some((item) => item.id === event.id));
    assert.ok(result.data.every((item) => item.organizerId === organizerA.user.id));

    const ownEvent = result.data.find((item) => item.id === event.id);

    assert.equal(ownEvent.tiers.length, 1);
    assert.equal(ownEvent.tiers[0].id, tier.id);
    assert.ok(!result.data.some((item) => item.id === otherEvent.data.id));
  });

  it('prevents attendees from accessing the organizer dashboard', async () => {
    const result = await request('/api/organizer/events', {
      token: attendeeA.token,
    });

    assert.equal(result.status, 403);
    assert.equal(result.data.error.code, 'FORBIDDEN');
  });

  it('rejects an invalid sorting option', async () => {
    const result = await request('/api/events?sortBy=unknown');

    assert.equal(result.status, 400);
    assert.equal(result.data.error.code, 'VALIDATION');
  });

  // Booking and attendee authorization
  // Build 8 waitlist

  it('allows an attendee to join a sold-out ticket tier', async () => {
    const { tier } = await createPublishedEvent({ capacity: 1 });

    const booking = await createBooking(tier.id);
    assert.equal(booking.status, 201);

    const result = await request('/api/waitlist', {
      method: 'POST',
      token: attendeeB.token,
      body: {
        tierId: tier.id,
        quantity: 1,
      },
    });

    assert.equal(result.status, 201);
    assert.equal(result.data.position, 1);
  });

  it('rejects joining a waitlist when seats are available', async () => {
    const { tier } = await createPublishedEvent({ capacity: 3 });

    const result = await request('/api/waitlist', {
      method: 'POST',
      token: attendeeA.token,
      body: {
        tierId: tier.id,
        quantity: 1,
      },
    });

    assert.equal(result.status, 409);
    assert.equal(result.data.error.code, 'NOT_SOLD_OUT');
  });

  it('rejects duplicate active waitlist entries', async () => {
    const { tier } = await createPublishedEvent({ capacity: 1 });

    await createBooking(tier.id);

    const body = {
      tierId: tier.id,
      quantity: 1,
    };

    const first = await request('/api/waitlist', {
      method: 'POST',
      token: attendeeA.token,
      body,
    });

    const second = await request('/api/waitlist', {
      method: 'POST',
      token: attendeeA.token,
      body,
    });

    assert.equal(first.status, 201);
    assert.equal(second.status, 409);
    assert.equal(second.data.error.code, 'ALREADY_ON_WAITLIST');
  });

  it('creates a pending booking and reduces available seats', async () => {
    const { tier } = await createPublishedEvent();

    const result = await createBooking(tier.id, attendeeA.token, 2);

    assert.equal(result.status, 201);
    assert.equal(result.data.status, 'pending');
    assert.equal(result.data.quantity, 2);
    assert.equal(result.data.amountCents, 1000000);
    assert.ok(result.data.reference);
  });

  it('allows booking more than 10 tickets when enough seats are available', async () => {
    const { tier } = await createPublishedEvent({ capacity: 20 });

    const result = await createBooking(tier.id, attendeeA.token, 11);

    assert.equal(result.status, 201);
    assert.equal(result.data.quantity, 11);
    assert.equal(result.data.amountCents, 5500000);
  });
  it('rejects overbooking without changing inventory', async () => {
    const { tier } = await createPublishedEvent();

    const first = await createBooking(tier.id, attendeeA.token, 2);
    assert.equal(first.status, 201);

    const second = await createBooking(tier.id, attendeeB.token, 2);

    assert.equal(second.status, 409);
    assert.equal(second.data.error.code, 'SOLD_OUT');
  });

  it('rejects invalid booking quantities', async () => {
    const { tier } = await createPublishedEvent();

    const result = await createBooking(tier.id, attendeeA.token, 0);

    assert.equal(result.status, 400);
    assert.equal(result.data.error.code, 'VALIDATION');
  });

  it('rejects bookings for unpublished events', async () => {
    const created = await request('/api/events', {
      method: 'POST',
      token: organizerA.token,
      body: {
        title: 'Draft Event',
        city: 'Lagos',
        startsAt: '2027-10-10T10:00:00.000Z',
      },
    });

    const tier = await request(`/api/events/${created.data.id}/tiers`, {
      method: 'POST',
      token: organizerA.token,
      body: {
        name: 'Regular',
        priceCents: 100000,
        capacity: 10,
      },
    });

    const result = await createBooking(tier.data.id);

    assert.equal(result.status, 409);
    assert.equal(result.data.error.code, 'INVALID_STATE');
  });

  it('allows attendees to retrieve their own bookings', async () => {
    const { tier } = await createPublishedEvent();
    const booking = await createBooking(tier.id);

    assert.equal(booking.status, 201);

    const result = await request(
      `/api/bookings/${booking.data.reference}`,
      { token: attendeeA.token },
    );

    assert.equal(result.status, 200);
    assert.equal(result.data.reference, booking.data.reference);
  });

  it('prevents an attendee from reading another attendee booking', async () => {
    const { tier } = await createPublishedEvent();
    const booking = await createBooking(tier.id, attendeeA.token);

    const result = await request(
      `/api/bookings/${booking.data.reference}`,
      { token: attendeeB.token },
    );

    assert.equal(result.status, 403);
    assert.equal(result.data.error.code, 'FORBIDDEN');
  });

  it('lists only the authenticated attendee bookings', async () => {
    const { tier } = await createPublishedEvent();

    const bookingA = await createBooking(tier.id, attendeeA.token);
    const bookingB = await createBooking(tier.id, attendeeB.token);

    assert.equal(bookingA.status, 201);
    assert.equal(bookingB.status, 201);

    const result = await request('/api/bookings', {
      token: attendeeA.token,
    });

    assert.equal(result.status, 200);
    assert.ok(Array.isArray(result.data));
    assert.ok(
      result.data.some(
        (booking) => booking.reference === bookingA.data.reference,
      ),
    );
    assert.ok(
      !result.data.some(
        (booking) => booking.reference === bookingB.data.reference,
      ),
    );
  });

  it('pays a pending booking successfully', async () => {
    const { tier } = await createPublishedEvent();
    const booking = await createBooking(tier.id);

    const result = await request(
      `/api/bookings/${booking.data.reference}/pay`,
      {
        method: 'POST',
        token: attendeeA.token,
        body: { outcome: 'success' },
      },
    );

    assert.equal(result.status, 200);
    assert.equal(result.data.status, 'paid');
  });

  it('leaves a booking pending after declined payment and permits retry', async () => {
    const { tier } = await createPublishedEvent();
    const booking = await createBooking(tier.id);

    const declined = await request(
      `/api/bookings/${booking.data.reference}/pay`,
      {
        method: 'POST',
        token: attendeeA.token,
        body: { outcome: 'declined' },
      },
    );

    assert.equal(declined.status, 402);
    assert.equal(declined.data.error.code, 'PAYMENT_DECLINED');

    const retry = await request(
      `/api/bookings/${booking.data.reference}/pay`,
      {
        method: 'POST',
        token: attendeeA.token,
        body: { outcome: 'success' },
      },
    );

    assert.equal(retry.status, 200);
    assert.equal(retry.data.status, 'paid');
  });

  it('does not allow another attendee to pay for a booking', async () => {
    const { tier } = await createPublishedEvent();
    const booking = await createBooking(tier.id);

    const result = await request(
      `/api/bookings/${booking.data.reference}/pay`,
      {
        method: 'POST',
        token: attendeeB.token,
        body: { outcome: 'success' },
      },
    );

    assert.equal(result.status, 403);
    assert.equal(result.data.error.code, 'FORBIDDEN');
  });

  it('rejects paying an already paid booking again', async () => {
    const { tier } = await createPublishedEvent();
    const booking = await createBooking(tier.id);

    await request(`/api/bookings/${booking.data.reference}/pay`, {
      method: 'POST',
      token: attendeeA.token,
      body: { outcome: 'success' },
    });

    const result = await request(
      `/api/bookings/${booking.data.reference}/pay`,
      {
        method: 'POST',
        token: attendeeA.token,
        body: { outcome: 'success' },
      },
    );

    assert.equal(result.status, 409);
    assert.equal(result.data.error.code, 'INVALID_TRANSITION');
  });

  it('cancels an unpaid booking and releases its seats', async () => {
    const { tier } = await createPublishedEvent();
    const booking = await createBooking(tier.id);

    const result = await request(
      `/api/bookings/${booking.data.reference}/cancel`,
      {
        method: 'POST',
        token: attendeeA.token,
      },
    );

    assert.equal(result.status, 200);
    assert.equal(result.data.status, 'cancelled');
  });

  it('does not allow a cancelled booking to be paid', async () => {
    const { tier } = await createPublishedEvent();
    const booking = await createBooking(tier.id);

    await request(
      `/api/bookings/${booking.data.reference}/cancel`,
      {
        method: 'POST',
        token: attendeeA.token,
      },
    );

    const result = await request(
      `/api/bookings/${booking.data.reference}/pay`,
      {
        method: 'POST',
        token: attendeeA.token,
        body: { outcome: 'success' },
      },
    );

    assert.equal(result.status, 409);
    assert.equal(result.data.error.code, 'INVALID_TRANSITION');
  });

  it('previews the refund for a paid booking', async () => {
    const { tier } = await createPublishedEvent();
    const booking = await createBooking(tier.id);

    await request(`/api/bookings/${booking.data.reference}/pay`, {
      method: 'POST',
      token: attendeeA.token,
      body: { outcome: 'success' },
    });

    const result = await request(
      `/api/bookings/${booking.data.reference}/refund-preview`,
      {
        token: attendeeA.token,
      },
    );

    assert.equal(result.status, 200);
    assert.equal(result.data.percentage, 100);
    assert.equal(result.data.refundCents, booking.data.amountCents);
  });

      it('cancels a paid booking, refunds it, and releases seats only once', async () => {
    const { tier } = await createPublishedEvent({ capacity: 3 });
    const booking = await createBooking(tier.id);

    await request(`/api/bookings/${booking.data.reference}/pay`, {
      method: 'POST',
      token: attendeeA.token,
      body: { outcome: 'success' },
    });

    const firstCancellation = await request(
      `/api/bookings/${booking.data.reference}/cancel`,
      {
        method: 'POST',
        token: attendeeA.token,
      },
    );

    assert.equal(firstCancellation.status, 200);
    assert.equal(firstCancellation.data.status, 'refunded');
    assert.equal(firstCancellation.data.refundCents, booking.data.amountCents);

    const secondCancellation = await request(
      `/api/bookings/${booking.data.reference}/cancel`,
      {
        method: 'POST',
        token: attendeeA.token,
      },
    );

    assert.equal(secondCancellation.status, 409);

    const inventory = db.prepare(
      'SELECT sold FROM ticket_tiers WHERE id = ?'
    ).get(tier.id);

       assert.equal(inventory.sold, 0);
  });
    // Build 8 waitlist offer acceptance

  it('offers freed seats to waitlisted attendees in FIFO order', async () => {
    const { tier } = await createPublishedEvent({ capacity: 1 });

    const booking = await createBooking(tier.id, attendeeA.token);
    assert.equal(booking.status, 201);

    const first = await request('/api/waitlist', {
      method: 'POST',
      token: attendeeA.token,
      body: { tierId: tier.id, quantity: 1 },
    });

    const second = await request('/api/waitlist', {
      method: 'POST',
      token: attendeeB.token,
      body: { tierId: tier.id, quantity: 1 },
    });

    assert.equal(first.status, 201);
    assert.equal(second.status, 201);
    assert.equal(first.data.position, 1);
    assert.equal(second.data.position, 2);

    await request(`/api/bookings/${booking.data.reference}/cancel`, {
      method: 'POST',
      token: attendeeA.token,
    });

    const now = new Date().toISOString();
    const expiresAt = new Date(Date.now() + 10 * 60 * 1000).toISOString();

    const offer = await repository.createNextWaitlistOffer(
      tier.id,
      'offer-fifo-test',
      now,
      expiresAt,
    );

    assert.ok(offer);
    assert.equal(offer.userId, attendeeA.user.id);
  });

  it('accepts a valid waitlist offer and creates a pending booking', async () => {
    const { tier } = await createPublishedEvent({ capacity: 1 });

    const original = await createBooking(tier.id, attendeeA.token);
    assert.equal(original.status, 201);

    await request('/api/waitlist', {
      method: 'POST',
      token: attendeeB.token,
      body: { tierId: tier.id, quantity: 1 },
    });

    await request(`/api/bookings/${original.data.reference}/cancel`, {
      method: 'POST',
      token: attendeeA.token,
    });

    const now = new Date().toISOString();
    const expiresAt = new Date(Date.now() + 10 * 60 * 1000).toISOString();

    const offer = await repository.createNextWaitlistOffer(
      tier.id,
      'offer-accept-test',
      now,
      expiresAt,
    );

    const result = await request(
      `/api/waitlist/offers/${offer.id}/accept`,
      {
        method: 'POST',
        token: attendeeB.token,
      },
    );

    assert.equal(result.status, 201);
    assert.equal(result.data.status, 'pending');
    assert.equal(result.data.userId, attendeeB.user.id);
    assert.equal(result.data.tierId, tier.id);
    assert.equal(result.data.quantity, 1);
    assert.ok(result.data.reference);
    assert.equal(
      Date.parse(result.data.holdUntil) - Date.parse(result.data.createdAt),
      5 * 60 * 1000,
    );
  });

  it('partially fulfils a waitlist request across multiple offers', async () => {
    const { tier } = await createPublishedEvent({ capacity: 4 });

    const originalBookings = [];
    for (let i = 0; i < 4; i += 1) {
      const booking = await createBooking(tier.id, attendeeA.token);
      assert.equal(booking.status, 201);
      originalBookings.push(booking);
    }

    const joined = await request('/api/waitlist', {
      method: 'POST',
      token: attendeeB.token,
      body: { tierId: tier.id, quantity: 4 },
    });

    assert.equal(joined.status, 201);

    const expiresAt = new Date(Date.now() + 10 * 60 * 1000).toISOString();

    await request(`/api/bookings/${originalBookings[0].data.reference}/cancel`, {
      method: 'POST',
      token: attendeeA.token,
    });

    const firstOffer = await repository.createNextWaitlistOffer(
      tier.id,
      'offer-partial-one',
      new Date().toISOString(),
      expiresAt,
    );

    assert.equal(firstOffer.quantity, 1);

    const firstAcceptance = await request(
      `/api/waitlist/offers/${firstOffer.id}/accept`,
      { method: 'POST', token: attendeeB.token },
    );

    assert.equal(firstAcceptance.status, 201);
    assert.equal(firstAcceptance.data.quantity, 1);

    let entry = db.prepare(`
      SELECT quantity, remaining_quantity, status
      FROM waitlist_entries
      WHERE tier_id = ? AND user_id = ?
    `).get(tier.id, attendeeB.user.id);

    assert.equal(entry.quantity, 4);
    assert.equal(entry.remaining_quantity, 3);
    assert.equal(entry.status, 'waiting');

    await request(`/api/bookings/${originalBookings[1].data.reference}/cancel`, {
      method: 'POST',
      token: attendeeA.token,
    });

    const secondOffer = await repository.createNextWaitlistOffer(
      tier.id,
      'offer-partial-two',
      new Date().toISOString(),
      expiresAt,
    );

    assert.equal(secondOffer.quantity, 1);

    const secondAcceptance = await request(
      `/api/waitlist/offers/${secondOffer.id}/accept`,
      { method: 'POST', token: attendeeB.token },
    );

    assert.equal(secondAcceptance.status, 201);
    assert.equal(secondAcceptance.data.quantity, 1);

    entry = db.prepare(`
      SELECT quantity, remaining_quantity, status
      FROM waitlist_entries
      WHERE tier_id = ? AND user_id = ?
    `).get(tier.id, attendeeB.user.id);

    assert.equal(entry.quantity, 4);
    assert.equal(entry.remaining_quantity, 2);
    assert.equal(entry.status, 'waiting');
  });
  it('creates one offer for the full requested quantity when all seats become available', async () => {
    const { tier } = await createPublishedEvent({ capacity: 4 });

    const bookings = [];
    for (let i = 0; i < 4; i += 1) {
      const booking = await createBooking(tier.id, attendeeA.token);
      assert.equal(booking.status, 201);
      bookings.push(booking);
    }

    const joined = await request('/api/waitlist', {
      method: 'POST',
      token: attendeeB.token,
      body: { tierId: tier.id, quantity: 4 },
    });

    assert.equal(joined.status, 201);

    for (const booking of bookings) {
      const cancelled = await request(
        `/api/bookings/${booking.data.reference}/cancel`,
        { method: 'POST', token: attendeeA.token },
      );
      assert.equal(cancelled.status, 200);
    }

    const now = new Date().toISOString();
    const expiresAt = new Date(Date.now() + 10 * 60 * 1000).toISOString();

    const offer = await repository.createNextWaitlistOffer(
      tier.id,
      'offer-full-quantity-test',
      now,
      expiresAt,
    );

    assert.ok(offer);
    assert.equal(offer.quantity, 4);
    assert.equal(offer.userId, attendeeB.user.id);

    const secondOffer = await repository.createNextWaitlistOffer(
      tier.id,
      'offer-full-quantity-duplicate-test',
      now,
      expiresAt,
    );

    assert.equal(secondOffer, null);
  });
  it('rejects acceptance of an expired waitlist offer', async () => {
    const { tier } = await createPublishedEvent({ capacity: 1 });

    const original = await createBooking(tier.id, attendeeA.token);

    await request('/api/waitlist', {
      method: 'POST',
      token: attendeeB.token,
      body: { tierId: tier.id, quantity: 1 },
    });

    await request(`/api/bookings/${original.data.reference}/cancel`, {
      method: 'POST',
      token: attendeeA.token,
    });

    const now = new Date().toISOString();
    const expiresAt = new Date(Date.now() - 60 * 1000).toISOString();

    const offer = await repository.createNextWaitlistOffer(
      tier.id,
      'offer-expired-test',
      new Date(Date.now() - 11 * 60 * 1000).toISOString(),
      expiresAt,
    );

    const result = await request(
      `/api/waitlist/offers/${offer.id}/accept`,
      {
        method: 'POST',
        token: attendeeB.token,
      },
    );

    assert.equal(result.status, 409);
    assert.equal(result.data.error.code, 'OFFER_EXPIRED');

    const inventory = db.prepare(
      'SELECT sold FROM ticket_tiers WHERE id = ?',
    ).get(tier.id);

    assert.equal(inventory.sold, 1);
  });

  it('rejects an attendee from accepting another attendee offer', async () => {
    const { tier } = await createPublishedEvent({ capacity: 1 });

    const original = await createBooking(tier.id, attendeeA.token);

    await request('/api/waitlist', {
      method: 'POST',
      token: attendeeA.token,
      body: { tierId: tier.id, quantity: 1 },
    });

    await request(`/api/bookings/${original.data.reference}/cancel`, {
      method: 'POST',
      token: attendeeA.token,
    });

    const offer = await repository.createNextWaitlistOffer(
      tier.id,
      'offer-owner-test',
      new Date().toISOString(),
      new Date(Date.now() + 10 * 60 * 1000).toISOString(),
    );

    const result = await request(
      `/api/waitlist/offers/${offer.id}/accept`,
      {
        method: 'POST',
        token: attendeeB.token,
      },
    );

    assert.equal(result.status, 404);
    assert.equal(result.data.error.code, 'NOT_FOUND');
  });

  // Build 9: QR ticket check-in

  it('returns an authoritative five-minute payment deadline from the booking API', async () => {
    const { tier } = await createPublishedEvent();
    const result = await createBooking(tier.id);

    assert.equal(result.status, 201);
    assert.equal(
      Date.parse(result.data.holdUntil) - Date.parse(result.data.createdAt),
      5 * 60 * 1000,
    );
  });

  it('expires a pending booking at the payment deadline and releases its seats', async () => {
    const { tier } = await createPublishedEvent({ capacity: 1 });
    const booking = await createBooking(tier.id);
    const expiredAt = new Date(Date.now() - 6 * 60 * 1000).toISOString();

    db.prepare(
      'UPDATE bookings SET created_at = ? WHERE reference = ?',
    ).run(expiredAt, booking.data.reference);

    const result = await request(
      `/api/bookings/${booking.data.reference}/pay`,
      { method: 'POST', token: attendeeA.token },
    );

    assert.equal(result.status, 409);
    assert.equal(result.data.error.code, 'BOOKING_EXPIRED');
    assert.equal(
      (await repository.findBookingByReference(booking.data.reference)).status,
      'cancelled',
    );
    assert.equal((await repository.findTierById(tier.id)).sold, 0);
  });

  it('includes a signed QR payload in paid bookings returned by the API', async () => {
    const { tier } = await createPublishedEvent();
    const booking = await createPaidBooking(tier.id);
    const result = await request('/api/bookings', {
      token: attendeeA.token,
    });

    assert.equal(result.status, 200);
    const listedBooking = result.data.find(
      (item) => item.reference === booking.reference,
    );
    assert.equal(listedBooking.ticketToken, booking.ticketToken);
    assert.equal(typeof listedBooking.ticketToken, 'string');
  });

  it('allows staff to check in a valid paid ticket', async () => {
    const { event, tier } = await createPublishedEvent();
    const booking = await createPaidBooking(tier.id);
    await assignStaffToEvent(event.id);

    const result = await request('/api/checkin', {
      method: 'POST',
      token: staffA.token,
      body: {
        ticketToken: booking.ticketToken,
        eventId: event.id,
      },
    });

    assert.equal(result.status, 200);
    assert.equal(result.data.success, true);
    assert.equal(result.data.reference, booking.reference);
    assert.ok(result.data.checkedInAt);

    const saved = await repository.findBookingByReference(
      booking.reference,
    );

    assert.ok(saved.checkedInAt);
  });

  it('rejects check-in by staff not assigned to the event', async () => {
    const { event, tier } = await createPublishedEvent();
    const booking = await createPaidBooking(tier.id);

    const result = await request('/api/checkin', {
      method: 'POST',
      token: staffB.token,
      body: {
        ticketToken: booking.ticketToken,
        eventId: event.id,
      },
    });

    assert.equal(result.status, 403);
    assert.equal(result.data.error.code, 'FORBIDDEN');
  });

  it('rejects a forged or edited ticket token', async () => {
    const { event, tier } = await createPublishedEvent();
    const booking = await createPaidBooking(tier.id);
    await assignStaffToEvent(event.id);

    const [payload, signature] = booking.ticketToken.split('.');

    const editedSignature =
      `${signature[0] === 'A' ? 'B' : 'A'}${signature.slice(1)}`;

    const forgedToken = `${payload}.${editedSignature}`;

    const result = await request('/api/checkin', {
      method: 'POST',
      token: staffA.token,
      body: {
        ticketToken: forgedToken,
        eventId: event.id,
      },
    });

    assert.equal(result.status, 400);
    assert.equal(result.data.error.code, 'INVALID_TICKET');
  });

  it('rejects a ticket belonging to a different event', async () => {
    const first = await createPublishedEvent();
    const second = await createPublishedEvent();
    await assignStaffToEvent(first.event.id);
    await assignStaffToEvent(second.event.id);

    const booking = await createPaidBooking(first.tier.id);

    const result = await request('/api/checkin', {
      method: 'POST',
      token: staffA.token,
      body: {
        ticketToken: booking.ticketToken,
        eventId: second.event.id,
      },
    });

    assert.equal(result.status, 400);
    assert.equal(result.data.error.code, 'EVENT_MISMATCH');
  });

  it('rejects check-in by an attendee', async () => {
    const { event, tier } = await createPublishedEvent();
    const booking = await createPaidBooking(tier.id);

    const result = await request('/api/checkin', {
      method: 'POST',
      token: attendeeA.token,
      body: {
        ticketToken: booking.ticketToken,
        eventId: event.id,
      },
    });

    assert.equal(result.status, 403);
    assert.equal(result.data.error.code, 'FORBIDDEN');
  });

  it('rejects a refunded booking ticket', async () => {
    const { event, tier } = await createPublishedEvent();
    const booking = await createPaidBooking(tier.id);
    await assignStaffToEvent(event.id);

    const cancellation = await request(
      `/api/bookings/${booking.reference}/cancel`,
      {
        method: 'POST',
        token: attendeeA.token,
      },
    );

    assert.equal(cancellation.status, 200);
    assert.equal(cancellation.data.status, 'refunded');

    const result = await request('/api/checkin', {
      method: 'POST',
      token: staffA.token,
      body: {
        ticketToken: booking.ticketToken,
        eventId: event.id,
      },
    });

    assert.equal(result.status, 409);
    assert.equal(
      result.data.error.code,
      'BOOKING_NOT_ELIGIBLE',
    );
  });

  it('rejects a second scan and returns the first check-in time', async () => {
    const { event, tier } = await createPublishedEvent();
    const booking = await createPaidBooking(tier.id);
    await assignStaffToEvent(event.id);

    const first = await request('/api/checkin', {
      method: 'POST',
      token: staffA.token,
      body: {
        ticketToken: booking.ticketToken,
        eventId: event.id,
      },
    });

    assert.equal(first.status, 200);

    const second = await request('/api/checkin', {
      method: 'POST',
      token: staffA.token,
      body: {
        ticketToken: booking.ticketToken,
        eventId: event.id,
      },
    });

    assert.equal(second.status, 409);
    assert.equal(
      second.data.error.code,
      'DUPLICATE_CHECKIN',
    );

    assert.equal(
      second.data.error.details.checkedInAt,
      first.data.checkedInAt,
    );
  });

  it('allows exactly one admission when two staff scan simultaneously', async () => {
    const { event, tier } = await createPublishedEvent();
    const booking = await createPaidBooking(tier.id);
    await assignStaffToEvent(event.id, staffA);
    await assignStaffToEvent(event.id, staffB);

    const scan = (token) => request('/api/checkin', {
      method: 'POST',
      token,
      body: {
        ticketToken: booking.ticketToken,
        eventId: event.id,
      },
    });

    const results = await Promise.all([
      scan(staffA.token),
      scan(staffB.token),
    ]);

    const successful = results.filter(
      (result) => result.status === 200,
    );

    const rejected = results.filter(
      (result) => result.status === 409,
    );

    assert.equal(successful.length, 1);
    assert.equal(rejected.length, 1);

    assert.equal(
      rejected[0].data.error.code,
      'DUPLICATE_CHECKIN',
    );

    const saved = await repository.findBookingByReference(
      booking.reference,
    );

    assert.ok(saved.checkedInAt);
  });

});
