
import { Router } from './router.js';
import { DomainError } from '../domain/errors.js';
import { requireUser, requireRole } from './guards.js';
import { createRateLimiter } from '../lib/rateLimit.js';
import { createOrganizerService } from '../services/organizerService.js';

function requireBody(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    throw new DomainError('VALIDATION', 'A JSON request body is required');
  }

  return body;
}

function enforceRateLimit(limiter, request) {
  const ip =
    request.socket?.remoteAddress ??
    request.connection?.remoteAddress ??
    'unknown';

  const result = limiter.check(ip);

  if (!result.allowed) {
    throw new DomainError(
      'RATE_LIMITED',
      'Too many attempts. Please try again later.',
      { retryAfterSeconds: result.retryAfterSeconds },
    );
  }
}

export function createApiRouter(
  eventService,
  bookingService,
  authService,
  repository,
  waitlistService,
  checkinService,
  {
    loginRateLimiter = createRateLimiter({
      limit: 10,
      windowMs: 15 * 60 * 1000,
    }),
    checkinRateLimiter = createRateLimiter({
      limit: 30,
      windowMs: 60 * 1000,
    }),
    signupRateLimiter = createRateLimiter({
      limit: 10,
      windowMs: 15 * 60 * 1000,
    }),
    organizerService = createOrganizerService(repository),
  } = {},
) {
  const router = new Router();

  // --------------------------------------------------
  // WAITLIST
  // --------------------------------------------------

  router.post('/api/waitlist', async ({ request, body }) => {
    const user = await requireUser(request, repository);
    requireRole(user, 'attendee');

    const result = await waitlistService.join({
      ...requireBody(body),
      userId: user.id,
    });

    return { status: 201, body: result };
  });

  router.get('/api/waitlist/offers', async ({ request }) => {
    const user = await requireUser(request, repository);
    requireRole(user, 'attendee');

    const offers = await waitlistService.listActiveOffers({
      userId: user.id,
    });

    return { status: 200, body: offers };
  });

  router.get('/api/waitlist/entries', async ({ request }) => {
    const user = await requireUser(request, repository);
    requireRole(user, 'attendee');

    const entries = await waitlistService.listEntries({
      userId: user.id,
    });

    return { status: 200, body: entries };
  });

  router.post(
    '/api/waitlist/offers/:offerId/accept',
    async ({ request, params }) => {
      const user = await requireUser(request, repository);
      requireRole(user, 'attendee');

      const booking = await waitlistService.accept({
        offerId: params.offerId,
        userId: user.id,
      });

      return { status: 201, body: booking };
    },
  );

  // --------------------------------------------------
  // AUTHENTICATION
  // --------------------------------------------------

  router.post('/api/auth/signup', async ({ body }) => {
    const result = await authService.signup(requireBody(body));

    return { status: 201, body: result };
  });

  router.post('/api/auth/login', async ({ request, body }) => {
    enforceRateLimit(loginRateLimiter, request);

    const result = await authService.login(requireBody(body));

    return { status: 200, body: result };
  });

  router.get('/api/auth/me', async ({ request }) => {
    const user = await requireUser(request, repository);
    const currentUser = await authService.getMe(user.id);

    return { status: 200, body: currentUser };
  });

  // --------------------------------------------------
  // ORGANIZER ACCOUNTS AND THEIR STAFF
  // --------------------------------------------------

  // Open to the public, but the role is fixed to organizer on the server.
  router.post('/api/auth/organizer-signup', async ({ request, body }) => {
    enforceRateLimit(signupRateLimiter, request);

    const result = await organizerService.registerOrganizer(requireBody(body));

    return { status: 201, body: result };
  });

  async function requireOrganizer(request) {
    const user = await requireUser(request, repository);
    requireRole(user, 'organizer');
    return user;
  }

  router.get('/api/organizer/staff', async ({ request }) => {
    const user = await requireOrganizer(request);

    return { status: 200, body: await organizerService.listStaff(user) };
  });

  router.post('/api/organizer/staff', async ({ request, body }) => {
    const user = await requireOrganizer(request);

    const result = await organizerService.createStaff(user, requireBody(body));

    return { status: 201, body: result };
  });

  router.post('/api/organizer/staff/import', async ({ request, body }) => {
    const user = await requireOrganizer(request);

    const result = await organizerService.importStaff(user, requireBody(body));

    return { status: 200, body: result };
  });

  router.post('/api/organizer/staff/:id/remove', async ({ request, params }) => {
    const user = await requireOrganizer(request);

    return {
      status: 200,
      body: await organizerService.removeStaff(user, params.id),
    };
  });

  router.get('/api/organizer/events/:id/staff', async ({ request, params }) => {
    const user = await requireOrganizer(request);

    return {
      status: 200,
      body: await organizerService.listEventStaff(user, params.id),
    };
  });

  router.post('/api/organizer/events/:id/staff', async ({ request, params, body }) => {
    const user = await requireOrganizer(request);

    const result = await organizerService.assignStaff(
      user,
      params.id,
      requireBody(body).staffId,
    );

    return { status: 200, body: result };
  });

  router.post(
    '/api/organizer/events/:id/staff/:staffId/remove',
    async ({ request, params }) => {
      const user = await requireOrganizer(request);

      return {
        status: 200,
        body: await organizerService.unassignStaff(user, params.id, params.staffId),
      };
    },
  );

  // --------------------------------------------------
  // ORGANIZER EVENT MANAGEMENT
  // --------------------------------------------------

  router.post('/api/events', async ({ request, body }) => {
    const user = await requireUser(request, repository);
    requireRole(user, 'organizer');

    const event = await eventService.createEvent({
      ...requireBody(body),
      organizerId: user.id,
    });

    return { status: 201, body: event };
  });

  router.post('/api/events/:id/tiers', async ({ request, params, body }) => {
    const user = await requireUser(request, repository);
    requireRole(user, 'organizer');

    const tier = await eventService.addTier(
      params.id,
      requireBody(body),
      user.id,
    );

    return { status: 201, body: tier };
  });

  router.post('/api/events/:id/publish', async ({ request, params }) => {
    const user = await requireUser(request, repository);
    requireRole(user, 'organizer');

    const event = await eventService.publishEvent(params.id, user.id);

    return { status: 200, body: event };
  });

  router.post('/api/events/:id/unpublish', async ({ request, params }) => {
    const user = await requireUser(request, repository);
    requireRole(user, 'organizer');

    const event = await eventService.unpublishEvent(params.id, user.id);

    return { status: 200, body: event };
  });

  router.get('/api/organizer/events', async ({ request }) => {
    const user = await requireUser(request, repository);
    requireRole(user, 'organizer');

    const events = await eventService.listOrganizerEvents(user.id);

    return { status: 200, body: events };
  });

  // React frontend compatibility:
  // GET /api/my/events -> { events: [...] }

  router.get('/api/my/events', async ({ request }) => {
    const user = await requireUser(request, repository);
    requireRole(user, 'organizer');

    const events = await eventService.listOrganizerEvents(user.id);

    return {
      status: 200,
      body: { events },
    };
  });

  // --------------------------------------------------
  // PUBLIC EVENT BROWSING
  // --------------------------------------------------

  router.get('/api/events', async ({ request }) => {
    const params = new URL(request.url, 'http://localhost').searchParams;

    const criteria = {
      q: params.get('q') ?? undefined,
      city: params.get('city') ?? undefined,
      from: params.get('from') ?? undefined,
      to: params.get('to') ?? undefined,
    };

    const maxPrice = params.get('maxPriceCents');

    if (maxPrice !== null) {
      if (maxPrice.trim() === '') {
        throw new DomainError(
          'VALIDATION',
          'maxPriceCents must be a whole number of cents',
        );
      }

      criteria.maxPriceCents = Number(maxPrice);
    }

    const availability = params.get('onlyAvailable');

    if (availability !== null) {
      if (!['true', 'false'].includes(availability.toLowerCase())) {
        throw new DomainError(
          'VALIDATION',
          'onlyAvailable must be true or false',
        );
      }

      criteria.onlyAvailable = availability.toLowerCase() === 'true';
    }

    const sortBy =
      params.get('sortBy') ??
      params.get('sort') ??
      'date';

    // Preserve the existing API response when pagination
    // parameters are not supplied.

    const hasPagination =
      params.has('limit') || params.has('offset');

    if (!hasPagination) {
      const events = await eventService.listEvents(criteria, sortBy);

      return { status: 200, body: events };
    }

    const rawLimit = params.get('limit') ?? '20';
    const rawOffset = params.get('offset') ?? '0';

    const limit = Number(rawLimit);
    const offset = Number(rawOffset);

    if (!Number.isInteger(limit) || limit < 1) {
      throw new DomainError(
        'VALIDATION',
        'limit must be a positive whole number',
      );
    }

    if (!Number.isInteger(offset) || offset < 0) {
      throw new DomainError(
        'VALIDATION',
        'offset must be a non-negative whole number',
      );
    }

    const result = await eventService.listEventsPage(
      criteria,
      sortBy,
      { limit, offset },
    );

    return { status: 200, body: result };
  });

  // Event details with ticket availability for React frontend.
  router.get('/api/events/:id', async ({ params }) => {
    const event = await eventService.getEvent(params.id);

    const eventWithAvailability = {
      ...event,
      tiers: event.tiers.map((tier) => ({
        ...tier,
        seatsLeft: Math.max(0, tier.capacity - tier.sold),
      })),
    };

    return {
      status: 200,
      body: eventWithAvailability,
    };
  });

  // --------------------------------------------------
  // ATTENDEE BOOKINGS
  // --------------------------------------------------

  router.post('/api/bookings', async ({ request, body }) => {
    const user = await requireUser(request, repository);
    requireRole(user, 'attendee');

    const booking = await bookingService.createBooking({
      ...requireBody(body),
      userId: user.id,
    });

    return { status: 201, body: booking };
  });

  router.get('/api/bookings', async ({ request }) => {
    const user = await requireUser(request, repository);
    requireRole(user, 'attendee');

    const bookings = await bookingService.listBookings(user.id);

    return { status: 200, body: bookings };
  });

  router.get('/api/bookings/:reference', async ({ request, params }) => {
    const user = await requireUser(request, repository);
    requireRole(user, 'attendee');

    const booking = await bookingService.getBooking(
      params.reference,
      user.id,
    );

    return { status: 200, body: booking };
  });

  router.post(
    '/api/bookings/:reference/pay',
    async ({ request, params, body }) => {
      const user = await requireUser(request, repository);
      requireRole(user, 'attendee');

      const paymentBody =
        body === undefined ? {} : requireBody(body);

      let outcome = paymentBody.outcome ?? 'success';

      // React frontend payment-token compatibility.
      // Keep support for existing backend outcome requests.

      if (paymentBody.paymentToken !== undefined) {
        const paymentTokens = {
          tok_success: 'success',
          tok_declined: 'declined',
        };

        outcome = paymentTokens[paymentBody.paymentToken];

        if (!outcome) {
          throw new DomainError(
            'VALIDATION',
            'Invalid payment token',
          );
        }
      }

      const booking = await bookingService.payBooking(
        params.reference,
        user.id,
        outcome,
      );

      return { status: 200, body: booking };
    },
  );

  router.get(
    '/api/bookings/:reference/refund-preview',
    async ({ request, params }) => {
      const user = await requireUser(request, repository);
      requireRole(user, 'attendee');

      const preview = await bookingService.getRefundPreview(
        params.reference,
        user.id,
      );

      return { status: 200, body: preview };
    },
  );

  router.post(
    '/api/bookings/:reference/cancel',
    async ({ request, params }) => {
      const user = await requireUser(request, repository);
      requireRole(user, 'attendee');

      const booking = await bookingService.cancelBooking(
        params.reference,
        user.id,
      );

      return { status: 200, body: booking };
    },
  );

  // --------------------------------------------------
  // STAFF TICKET CHECK-IN
  // --------------------------------------------------

  // The events the signed-in staff member is assigned to.
  router.get('/api/staff/events', async ({ request }) => {
    const user = await requireUser(request, repository);
    requireRole(user, 'staff');

    const events = await checkinService.listAssignedEvents(user.id);

    return { status: 200, body: { events } };
  });

  router.post('/api/checkin', async ({ request, body }) => {
    enforceRateLimit(checkinRateLimiter, request);

    const user = await requireUser(request, repository);
    requireRole(user, 'staff');

    const { ticketToken, eventId } = requireBody(body);

    const result = await checkinService.checkIn({
      ticketToken,
      eventId,
      staffId: user.id,
    });

    return { status: 200, body: result };
  });

  return router;
}
