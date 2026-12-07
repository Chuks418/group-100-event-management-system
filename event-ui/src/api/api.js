
// The API seam. The only file that knows URLs, headers and the token.
// Build 9: every request carries "Authorization: Bearer <token>"
// when someone is logged in.

import {
  clearSession,
  loadSession,
  SESSION_EXPIRED,
} from './session.js';

async function request(path, { method = 'GET', body } = {}) {
  const token = loadSession()?.token;

  let response;

  try {
    response = await fetch(path, {
      method,
      headers: {
        ...(token
          ? { authorization: `Bearer ${token}` }
          : {}),
        ...(body
          ? { 'content-type': 'application/json' }
          : {}),
      },
      body: body ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw Object.assign(
      new Error('Cannot reach the server. Is it running?'),
      { status: 0, code: 'NETWORK' },
    );
  }

  let data = null;

  try {
    data = await response.json();
  } catch {
    // An empty or non-JSON body is handled below.
  }

  if (!response.ok) {
    const {
      code = 'ERROR',
      message = 'Something went wrong',
    } = data?.error ?? {};

    // A token that the server no longer accepts:
    // forget it and tell the app to show the login page.

    if (
      response.status === 401 &&
      code === 'UNAUTHENTICATED' &&
      token
    ) {
      clearSession();
      window.dispatchEvent(new Event(SESSION_EXPIRED));
    }

    throw Object.assign(
      new Error(message),
      {
        status: response.status,
        code,
        details: data?.error?.details ?? {},
      },
    );
  }

  return data;
}

// --------------------------------------------------
// ACCOUNTS
// --------------------------------------------------

// POST /api/auth/signup -> { token, user }

export function signup({ name, email, password, role }) {
  return request('/api/auth/signup', {
    method: 'POST',
    body: { name, email, password, role },
  });
}

// POST /api/auth/login -> { token, user }

export function login({ email, password }) {
  return request('/api/auth/login', {
    method: 'POST',
    body: { email, password },
  });
}

// POST /api/auth/organizer-signup -> { token, user }
// Open to the public. The server sets the role to "organizer".

export function organizerSignup({ name, email, password }) {
  return request('/api/auth/organizer-signup', {
    method: 'POST',
    body: { name, email, password },
  });
}

// GET /api/auth/me -> the user the token belongs to

export function me() {
  return request('/api/auth/me');
}

// --------------------------------------------------
// EVENTS - EVERYONE
// --------------------------------------------------

// GET /api/events
// -> { events, total, limit, offset }

export function listEvents({
  q = '',
  city = '',
  maxPriceCents,
  onlyAvailable = false,
  sort = 'date',
  limit = 20,
  offset = 0,
} = {}) {
  const params = new URLSearchParams();

  if (q.trim()) {
    params.set('q', q.trim());
  }

  if (city) {
    params.set('city', city);
  }

  if (Number.isFinite(maxPriceCents)) {
    params.set('maxPriceCents', String(maxPriceCents));
  }

  if (onlyAvailable) {
    params.set('onlyAvailable', 'true');
  }

  params.set('sort', sort);
  params.set('limit', String(limit));
  params.set('offset', String(offset));

  return request(`/api/events?${params}`);
}

export function getEvent(id) {
  return request(`/api/events/${encodeURIComponent(id)}`);
}

// --------------------------------------------------
// ATTENDEE
// --------------------------------------------------

export async function createBooking({ tierId, quantity }) {
  return request('/api/bookings', {
    method: 'POST',
    body: { tierId, quantity },
  });
}

// React sends tok_success or tok_declined.
// The backend translates these into the existing
// payment gateway outcomes.

export async function pay(reference, paymentToken) {
  return request(
    `/api/bookings/${encodeURIComponent(reference)}/pay`,
    {
      method: 'POST',
      body: { paymentToken },
    },
  );
}

// GET /api/bookings
// Backend returns an array.
// React expects { bookings: [...] }.

export async function listMyBookings() {
  const result = await request('/api/bookings');
  const bookings = Array.isArray(result) ? result : result.bookings;

  return {
    ...(Array.isArray(result) ? {} : result),
    bookings: bookings ?? [],
  };
}

export function cancelBooking(reference) {
  return request(
    `/api/bookings/${encodeURIComponent(reference)}/cancel`,
    { method: 'POST' },
  );
}

export function getRefundPreview(reference) {
  return request(
    `/api/bookings/${encodeURIComponent(reference)}/refund-preview`,
  );
}

export function joinWaitlist({ tierId, quantity }) {
  return request('/api/waitlist', {
    method: 'POST',
    body: { tierId, quantity },
  });
}

export function listWaitlistOffers() {
  return request('/api/waitlist/offers');
}

export function listWaitlistEntries() {
  return request('/api/waitlist/entries');
}

export function acceptWaitlistOffer(offerId) {
  return request(
    `/api/waitlist/offers/${encodeURIComponent(offerId)}/accept`,
    { method: 'POST' },
  );
}

// --------------------------------------------------
// ORGANIZER
// --------------------------------------------------

// GET /api/my/events -> { events: [...] }, drafts included.

export function listMyEvents() {
  return request('/api/my/events');
}

export function createEvent({
  title,
  city,
  venue,
  startsAt,
}) {
  return request('/api/events', {
    method: 'POST',
    body: { title, city, venue, startsAt },
  });
}

export function addTier(eventId, {
  name,
  priceCents,
  capacity,
}) {
  return request(
    `/api/events/${encodeURIComponent(eventId)}/tiers`,
    {
      method: 'POST',
      body: { name, priceCents, capacity },
    },
  );
}

export function publishEvent(eventId) {
  return request(
    `/api/events/${encodeURIComponent(eventId)}/publish`,
    { method: 'POST' },
  );
}

export function unpublishEvent(eventId) {
  return request(
    `/api/events/${encodeURIComponent(eventId)}/unpublish`,
    { method: 'POST' },
  );
}
// --------------------------------------------------
// STAFF CHECK-IN
// --------------------------------------------------

// GET /api/staff/events -> { events: [...] }, only the events
// this staff member has been assigned to.

export function listAssignedEvents() {
  return request('/api/staff/events');
}

export function checkIn({ ticketToken, eventId }) {
  return request('/api/checkin', {
    method: 'POST',
    body: { ticketToken, eventId },
  });
}

// --------------------------------------------------
// ORGANIZER - OWN STAFF
// --------------------------------------------------

// GET /api/organizer/staff -> [{ id, name, email, createdAt, eventIds }]

export function listStaff() {
  return request('/api/organizer/staff');
}

// POST /api/organizer/staff
// -> { user, eventId?, temporaryPassword? } (the password is shown once)

export function createStaff({ name, email, password, eventId }) {
  return request('/api/organizer/staff', {
    method: 'POST',
    body: {
      name,
      email,
      ...(password ? { password } : {}),
      ...(eventId ? { eventId } : {}),
    },
  });
}

// POST /api/organizer/staff/import
// -> { createdCount, skippedCount, created, skipped }

export function importStaff({ csv, eventId }) {
  return request('/api/organizer/staff/import', {
    method: 'POST',
    body: { csv, ...(eventId ? { eventId } : {}) },
  });
}

export function removeStaff(staffId) {
  return request(
    `/api/organizer/staff/${encodeURIComponent(staffId)}/remove`,
    { method: 'POST' },
  );
}

export function assignStaff(eventId, staffId) {
  return request(
    `/api/organizer/events/${encodeURIComponent(eventId)}/staff`,
    { method: 'POST', body: { staffId } },
  );
}

export function unassignStaff(eventId, staffId) {
  return request(
    `/api/organizer/events/${encodeURIComponent(eventId)}/staff/${encodeURIComponent(staffId)}/remove`,
    { method: 'POST' },
  );
}
