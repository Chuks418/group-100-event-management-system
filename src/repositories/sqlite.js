function mapEvent(row) {
  if (!row) return null;

  return {
    id: row.id,
    organizerId: row.organizer_id,
    title: row.title,
    city: row.city,
    venue: row.venue,
    startsAt: row.starts_at,
    status: row.status,
    imageUrl: row.image_url ?? null,
  };
}

function mapTier(row) {
  if (!row) return null;

  return {
    id: row.id,
    eventId: row.event_id,
    name: row.name,
    priceCents: row.price_cents,
    capacity: row.capacity,
    sold: row.sold,
    description: row.description ?? '',
    imageUrl: row.image_url ?? null,
  };
}

function mapBooking(row) {
  if (!row) return null;

  return {
    id: row.id,
    userId: row.user_id,
    tierId: row.tier_id,
    reference: row.reference,
    quantity: row.quantity,
    amountCents: row.amount_cents,
    status: row.status,
    chargeId: row.charge_id,
    createdAt: row.created_at,
    refundCents: row.refund_cents ?? 0,
    refundedAt: row.refunded_at ?? null,
    checkedInAt: row.checked_in_at ?? null,
  };
}

function mapUser(row) {
  if (!row) return null;

  return {
    id: row.id,
    name: row.name ?? '',
    email: row.email,
    passwordHash: row.password_hash,
    role: row.role,
    organizerId: row.organizer_id ?? null,
    createdAt: row.created_at,
  };
}

function mapWaitlistOffer(row) {
  if (!row) return null;

  return {
    id: row.id,
    entryId: row.entry_id,
    tierId: row.tier_id,
    userId: row.user_id,
    quantity: row.quantity,
    status: row.status,
    createdAt: row.created_at,
    expiresAt: row.expires_at,
  };
}

export function createSqliteRepository(db) {
  function withTransaction(fn) {
    db.exec('BEGIN IMMEDIATE');
    try {
      const result = fn();
      db.exec('COMMIT');
      return result;
    } catch (error) {
      if (db.inTransaction) {
        db.exec('ROLLBACK');
      }
      throw error;
    }
  }

  const statements = {
    // Events
    saveEvent: db.prepare(`
      INSERT INTO events (
        id, organizer_id, title, city, venue, starts_at, status, image_url
      )
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(id) DO UPDATE SET
        organizer_id = excluded.organizer_id,
        title = excluded.title,
        city = excluded.city,
        venue = excluded.venue,
        starts_at = excluded.starts_at,
        status = excluded.status,
        image_url = excluded.image_url
    `),
    findEventById: db.prepare('SELECT * FROM events WHERE id = ?'),
    listEvents: db.prepare('SELECT * FROM events'),
    listEventsByOrganizerId: db.prepare(
      'SELECT * FROM events WHERE organizer_id = ?',
    ),

    // Ticket Tiers
    saveTier: db.prepare(`
      INSERT INTO ticket_tiers (
        id, event_id, name, price_cents, capacity, sold, description, image_url
      )
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(id) DO UPDATE SET
        event_id = excluded.event_id,
        name = excluded.name,
        price_cents = excluded.price_cents,
        capacity = excluded.capacity,
        sold = excluded.sold,
        description = excluded.description,
        image_url = excluded.image_url
    `),
    findTierById: db.prepare('SELECT * FROM ticket_tiers WHERE id = ?'),
    listTiersByEventId: db.prepare(
      'SELECT * FROM ticket_tiers WHERE event_id = ?',
    ),
    reserveTierSeats: db.prepare(`
      UPDATE ticket_tiers
      SET sold = sold + ?
      WHERE id = ?
        AND sold + ? <= capacity
    `),
    releaseTierSeats: db.prepare(`
      UPDATE ticket_tiers
      SET sold = sold - ?
      WHERE id = ?
        AND sold >= ?
    `),

    // Bookings
    saveBooking: db.prepare(`
      INSERT INTO bookings (
        id, user_id, tier_id, reference, quantity,
        amount_cents, status, charge_id, created_at,
        refund_cents, refunded_at, checked_in_at
      )
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(id) DO UPDATE SET
        user_id = excluded.user_id,
        tier_id = excluded.tier_id,
        reference = excluded.reference,
        quantity = excluded.quantity,
        amount_cents = excluded.amount_cents,
        status = excluded.status,
        charge_id = excluded.charge_id,
        created_at = excluded.created_at,
        refund_cents = excluded.refund_cents,
        refunded_at = excluded.refunded_at,
        checked_in_at = excluded.checked_in_at
    `),

    findBookingByReference: db.prepare(
      'SELECT * FROM bookings WHERE reference = ?',
    ),
    findBookingById: db.prepare('SELECT * FROM bookings WHERE id = ?'),
    listBookings: db.prepare('SELECT * FROM bookings'),
    listBookingsByUserId: db.prepare(
      'SELECT * FROM bookings WHERE user_id = ? ORDER BY created_at DESC',
    ),
    listExpiredPendingBookings: db.prepare(`
      SELECT *
      FROM bookings
      WHERE status = 'pending'
        AND created_at <= ?
      ORDER BY created_at ASC
    `),
    markBookingPaid: db.prepare(`
      UPDATE bookings
      SET status = 'paid', charge_id = ?
      WHERE reference = ?
        AND status = 'pending'
    `),
    cancelBooking: db.prepare(`
      UPDATE bookings
      SET status = ?,
          refund_cents = ?,
          refunded_at = ?
      WHERE reference = ?
        AND status = ?
    `),

    checkInBooking: db.prepare(`
      UPDATE bookings
      SET status = 'checked_in', checked_in_at = ?
      WHERE reference = ?
        AND status = 'paid'
        AND checked_in_at IS NULL
        AND EXISTS (
          SELECT 1
          FROM ticket_tiers
          WHERE ticket_tiers.id = bookings.tier_id
            AND ticket_tiers.event_id = ?
        )
        AND EXISTS (
          SELECT 1
          FROM staff_event_assignments
          WHERE staff_event_assignments.staff_id = ?
            AND staff_event_assignments.event_id = ?
        )
    `),

    // Users
    saveUser: db.prepare(`
      INSERT INTO users (id)
      VALUES (?)
      ON CONFLICT(id) DO NOTHING
    `),
    createUser: db.prepare(`
      INSERT INTO users (
        id, name, email, password_hash, role, created_at, organizer_id
      )
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `),
    listStaffByOrganizerId: db.prepare(`
      SELECT * FROM users
      WHERE organizer_id = ? AND role = 'staff'
      ORDER BY created_at, id
    `),
    // The owner is part of the WHERE, so one organizer can never remove
    // another organizer's staff.
    removeStaff: db.prepare(`
      DELETE FROM users
      WHERE id = ? AND organizer_id = ? AND role = 'staff'
    `),
    deleteAssignmentsForStaff: db.prepare(
      'DELETE FROM staff_event_assignments WHERE staff_id = ?',
    ),
    findUserByEmail: db.prepare(
      'SELECT * FROM users WHERE email = ? COLLATE NOCASE',
    ),
    findUserById: db.prepare('SELECT * FROM users WHERE id = ?'),

    // Staff Event Assignments
    createStaffEventAssignment: db.prepare(`
      INSERT INTO staff_event_assignments (
        staff_id, event_id, assigned_at
      )
      VALUES (?, ?, ?)
    `),
    deleteStaffEventAssignment: db.prepare(`
      DELETE FROM staff_event_assignments
      WHERE staff_id = ? AND event_id = ?
    `),
    listEventIdsForStaff: db.prepare(`
      SELECT event_id FROM staff_event_assignments
      WHERE staff_id = ? ORDER BY assigned_at, event_id
    `),
    listEventsForStaff: db.prepare(`
      SELECT events.* FROM events
      JOIN staff_event_assignments
        ON staff_event_assignments.event_id = events.id
      WHERE staff_event_assignments.staff_id = ?
      ORDER BY events.starts_at, events.id
    `),
    listStaffForEvent: db.prepare(`
      SELECT users.* FROM users
      JOIN staff_event_assignments
        ON staff_event_assignments.staff_id = users.id
      WHERE staff_event_assignments.event_id = ?
      ORDER BY users.created_at, users.id
    `),
    findStaffEventAssignment: db.prepare(`
      SELECT staff_id, event_id, assigned_at
      FROM staff_event_assignments
      WHERE staff_id = ?
        AND event_id = ?
    `),

    // Waitlist Entries & Offers
    createWaitlistEntry: db.prepare(`
      INSERT INTO waitlist_entries (
        id, tier_id, user_id, quantity, remaining_quantity, status, created_at
      )
      VALUES (?, ?, ?, ?, ?, 'waiting', ?)
    `),
    findActiveWaitlistEntry: db.prepare(`
      SELECT *
      FROM waitlist_entries
      WHERE tier_id = ?
        AND user_id = ?
        AND status IN ('waiting', 'offered')
    `),
    listWaitingEntries: db.prepare(`
      SELECT *
      FROM waitlist_entries
      WHERE tier_id = ?
        AND status = 'waiting'
      ORDER BY created_at ASC, rowid ASC
    `),
    findNextWaitingEntry: db.prepare(`
      SELECT *
      FROM waitlist_entries
      WHERE tier_id = ?
        AND status = 'waiting'
      ORDER BY created_at ASC, rowid ASC
      LIMIT 1
    `),
    listTierIdsWithWaitingEntries: db.prepare(`
      SELECT DISTINCT tier_id
      FROM waitlist_entries
      WHERE status = 'waiting'
      ORDER BY tier_id ASC
    `),
    listWaitlistEntriesByUserId: db.prepare(`
      SELECT
        w.id,
        w.tier_id,
        w.user_id,
        w.quantity,
        w.remaining_quantity,
        w.status,
        w.created_at,
        t.name AS tier_name,
        e.title AS event_title,
        e.starts_at AS event_starts_at
      FROM waitlist_entries w
      JOIN ticket_tiers t ON t.id = w.tier_id
      JOIN events e ON e.id = t.event_id
      WHERE w.user_id = ?
        AND w.status IN ('waiting', 'offered')
      ORDER BY w.created_at DESC
    `),
    updateWaitlistEntryStatus: db.prepare(`
      UPDATE waitlist_entries
      SET status = ?
      WHERE id = ?
        AND status = ?
    `),
    applyWaitlistOfferAcceptance: db.prepare(`
      UPDATE waitlist_entries
      SET
        remaining_quantity = remaining_quantity - ?,
        status = CASE
          WHEN remaining_quantity - ? > 0 THEN 'waiting'
          ELSE 'accepted'
        END
      WHERE id = ?
        AND status = 'offered'
        AND remaining_quantity >= ?
    `),
    createWaitlistOffer: db.prepare(`
      INSERT INTO waitlist_offers (
        id, entry_id, tier_id, user_id, quantity,
        status, created_at, expires_at
      )
      VALUES (?, ?, ?, ?, ?, 'offered', ?, ?)
    `),
    findWaitlistOfferById: db.prepare(`
      SELECT *
      FROM waitlist_offers
      WHERE id = ?
        AND user_id = ?
        AND status = 'offered'
    `),
    findExpiredWaitlistOfferById: db.prepare(`
      SELECT *
      FROM waitlist_offers
      WHERE id = ?
        AND status = 'offered'
        AND expires_at <= ?
    `),
    listExpiredWaitlistOffers: db.prepare(`
      SELECT id
      FROM waitlist_offers
      WHERE status = 'offered'
        AND expires_at <= ?
      ORDER BY expires_at ASC
    `),
    listActiveWaitlistOffers: db.prepare(`
      SELECT *
      FROM waitlist_offers
      WHERE user_id = ?
        AND status = 'offered'
      ORDER BY expires_at ASC
    `),
    updateWaitlistOfferStatus: db.prepare(`
      UPDATE waitlist_offers
      SET status = ?
      WHERE id = ?
        AND status = 'offered'
    `),
  };

  return {
    async saveEvent(event) {
      statements.saveUser.run(event.organizerId);

      statements.saveEvent.run(
        event.id,
        event.organizerId,
        event.title,
        event.city,
        event.venue,
        event.startsAt,
        event.status,
        event.imageUrl ?? null,
      );

      return event;
    },

    async findEventById(eventId) {
      return mapEvent(statements.findEventById.get(eventId));
    },

    async listEvents() {
      return statements.listEvents.all().map(mapEvent);
    },

    async listEventsByOrganizerId(organizerId) {
      return statements.listEventsByOrganizerId
        .all(organizerId)
        .map(mapEvent);
    },

    async saveTier(tier) {
      statements.saveTier.run(
        tier.id,
        tier.eventId,
        tier.name,
        tier.priceCents,
        tier.capacity,
        tier.sold,
        tier.description ?? '',
        tier.imageUrl ?? null,
      );

      return tier;
    },

    async findTierById(tierId) {
      return mapTier(statements.findTierById.get(tierId));
    },

    async listTiersByEventId(eventId) {
      return statements.listTiersByEventId.all(eventId).map(mapTier);
    },

    async reserveTierSeats(tierId, quantity) {
      const result = statements.reserveTierSeats.run(
        quantity,
        tierId,
        quantity,
      );

      if (result.changes === 0) return null;

      return mapTier(statements.findTierById.get(tierId));
    },

    async releaseTierSeats(tierId, quantity) {
      const result = statements.releaseTierSeats.run(
        quantity,
        tierId,
        quantity,
      );

      if (result.changes === 0) return null;

      return mapTier(statements.findTierById.get(tierId));
    },

    async saveBooking(booking) {
      statements.saveUser.run(booking.userId);

      statements.saveBooking.run(
        booking.id,
        booking.userId,
        booking.tierId,
        booking.reference,
        booking.quantity,
        booking.amountCents,
        booking.status,
        booking.chargeId ?? null,
        booking.createdAt,
        booking.refundCents ?? 0,
        booking.refundedAt ?? null,
        booking.checkedInAt ?? null,
      );

      return booking;
    },

    async cancelBookingAndReleaseSeats(
      reference,
      expectedStatus,
      nextStatus,
      refundCents = 0,
      refundedAt = null,
    ) {
      return withTransaction(() => {
        const current = statements.findBookingByReference.get(reference);
        if (!current || current.status !== expectedStatus) {
          return null;
        }

        const result = statements.cancelBooking.run(
          nextStatus,
          refundCents,
          refundedAt,
          reference,
          expectedStatus,
        );

        if (result.changes !== 1) {
          return null;
        }

        const booking = mapBooking(
          statements.findBookingByReference.get(reference),
        );

        const release = statements.releaseTierSeats.run(
          booking.quantity,
          booking.tierId,
          booking.quantity,
        );

        if (release.changes !== 1) {
          throw new Error('Could not release booking seats.');
        }

        return booking;
      });
    },

    async markBookingPaid(reference, chargeId) {
      const result = statements.markBookingPaid.run(chargeId, reference);
      if (result.changes !== 1) return null;

      return mapBooking(statements.findBookingByReference.get(reference));
    },
    async findBookingByReference(reference) {
      return mapBooking(statements.findBookingByReference.get(reference));
    },

    async checkInBooking(reference, eventId, staffId, checkedInAt) {
      const result = statements.checkInBooking.run(
        checkedInAt,
        reference,
        eventId,
        staffId,
        eventId,
      );

      if (result.changes !== 1) return null;

      return mapBooking(
        statements.findBookingByReference.get(reference),
      );
    },

    async findBookingById(bookingId) {
      return mapBooking(statements.findBookingById.get(bookingId));
    },

    async listBookings() {
      return statements.listBookings.all().map(mapBooking);
    },

    async listBookingsByUserId(userId) {
      return statements.listBookingsByUserId.all(userId).map(mapBooking);
    },

    async listExpiredPendingBookings(cutoff) {
      return statements.listExpiredPendingBookings.all(cutoff).map(mapBooking);
    },

    async createWaitlistEntry(entry) {
      statements.createWaitlistEntry.run(
        entry.id,
        entry.tierId,
        entry.userId,
        entry.quantity,
        entry.remainingQuantity ?? entry.quantity,
        entry.createdAt,
      );

      return entry;
    },

    async findActiveWaitlistEntry(tierId, userId) {
      return statements.findActiveWaitlistEntry.get(tierId, userId) ?? null;
    },

    async listWaitingEntries(tierId) {
      return statements.listWaitingEntries.all(tierId);
    },

    async listTierIdsWithWaitingEntries() {
      return statements.listTierIdsWithWaitingEntries
        .all()
        .map((row) => row.tier_id);
    },

    async listWaitlistEntriesByUserId(userId) {
      return statements.listWaitlistEntriesByUserId.all(userId).map((row) => ({
        id: row.id,
        tierId: row.tier_id,
        userId: row.user_id,
        quantity: row.quantity,
        remainingQuantity: row.remaining_quantity,
        status: row.status,
        createdAt: row.created_at,
        tierName: row.tier_name,
        eventTitle: row.event_title,
        eventStartsAt: row.event_starts_at,
      }));
    },

    async createNextWaitlistOffer(tierId, offerId, createdAt, expiresAt) {
      return withTransaction(() => {
        const entry = statements.findNextWaitingEntry.get(tierId);
        if (!entry) return null;

        const tier = statements.findTierById.get(tierId);
        if (!tier) return null;

        const availableQuantity = tier.capacity - tier.sold;
        const offerQuantity = Math.min(
          availableQuantity,
          entry.remaining_quantity,
        );

        if (offerQuantity < 1) return null;

        const tierUpdate = statements.reserveTierSeats.run(
          offerQuantity,
          tierId,
          offerQuantity,
        );

        if (tierUpdate.changes !== 1) return null;

        const entryUpdate = statements.updateWaitlistEntryStatus.run(
          'offered',
          entry.id,
          'waiting',
        );

        if (entryUpdate.changes !== 1) {
          throw new Error('Could not update waitlist entry status.');
        }

        statements.createWaitlistOffer.run(
          offerId,
          entry.id,
          entry.tier_id,
          entry.user_id,
          offerQuantity,
          createdAt,
          expiresAt,
        );

        return {
          id: offerId,
          entryId: entry.id,
          tierId: entry.tier_id,
          userId: entry.user_id,
          quantity: offerQuantity,
          status: 'offered',
          createdAt,
          expiresAt,
        };
      });
    },
    async listExpiredWaitlistOffers(now) {
      return statements.listExpiredWaitlistOffers.all(now);
    },

    async expireWaitlistOfferAndReleaseSeats(offerId, now) {
      return withTransaction(() => {
        const offer = statements.findExpiredWaitlistOfferById.get(offerId, now);
        if (!offer) return null;

        const offerUpdate = statements.updateWaitlistOfferStatus.run(
          'expired',
          offerId,
        );
        if (offerUpdate.changes !== 1) return null;

        const entryUpdate = statements.updateWaitlistEntryStatus.run(
          'expired',
          offer.entry_id,
          'offered',
        );

        if (entryUpdate.changes !== 1) {
          throw new Error('Could not return expired waitlist entry to waiting.');
        }

        const release = statements.releaseTierSeats.run(
          offer.quantity,
          offer.tier_id,
          offer.quantity,
        );

        if (release.changes !== 1) {
          throw new Error('Could not release expired waitlist offer seats.');
        }

        return offer;
      });
    },
    async acceptWaitlistOffer(offerId, userId, booking, now) {
      return withTransaction(() => {
        const offer = statements.findWaitlistOfferById.get(offerId, userId);
        if (!offer) {
          return { accepted: false };
        }

        if (offer.expires_at <= now) {
          return { accepted: false, expired: true };
        }

        const offerUpdate = statements.updateWaitlistOfferStatus.run(
          'accepted',
          offerId,
        );

        if (offerUpdate.changes !== 1) {
          return { accepted: false };
        }

        const entryUpdate = statements.applyWaitlistOfferAcceptance.run(
          offer.quantity,
          offer.quantity,
          offer.entry_id,
          offer.quantity,
        );

        if (entryUpdate.changes !== 1) {
          throw new Error('Could not apply accepted waitlist quantity.');
        }
        statements.saveUser.run(booking.userId);

        statements.saveBooking.run(
          booking.id,
          booking.userId,
          booking.tierId,
          booking.reference,
          booking.quantity,
          booking.amountCents,
          booking.status,
          booking.chargeId ?? null,
          booking.createdAt,
          booking.refundCents ?? 0,
          booking.refundedAt ?? null,
          booking.checkedInAt ?? null,
        );

        return { accepted: true, booking };
      });
    },

    async findWaitlistOfferById(offerId, userId) {
      return mapWaitlistOffer(
        statements.findWaitlistOfferById.get(offerId, userId),
      );
    },

    async listActiveWaitlistOffers(userId) {
      return statements.listActiveWaitlistOffers
        .all(userId)
        .map(mapWaitlistOffer);
    },

    async createUser(user) {
      statements.createUser.run(
        user.id,
        user.name ?? '',
        user.email,
        user.passwordHash,
        user.role,
        user.createdAt,
        user.organizerId ?? null,
      );

      return user;
    },

    async listStaffByOrganizerId(organizerId) {
      return statements.listStaffByOrganizerId.all(organizerId).map(mapUser);
    },

    // Removes the account and its assignments together or not at all.
    async removeStaff(staffId, organizerId) {
      db.exec('BEGIN IMMEDIATE');

      try {
        const exists = db
          .prepare(
            "SELECT 1 FROM users WHERE id = ? AND organizer_id = ? AND role = 'staff'",
          )
          .get(staffId, organizerId);

        if (!exists) {
          db.exec('ROLLBACK');
          return false;
        }

        statements.deleteAssignmentsForStaff.run(staffId);
        const removed = statements.removeStaff.run(staffId, organizerId).changes === 1;
        db.exec('COMMIT');
        return removed;
      } catch (error) {
        try {
          db.exec('ROLLBACK');
        } catch {
          // Keep the original error.
        }
        throw error;
      }
    },

    async findUserByEmail(email) {
      return mapUser(statements.findUserByEmail.get(email));
    },

    async findUserById(userId) {
      return mapUser(statements.findUserById.get(userId));
    },

    // Staff Event Assignments
    async assignStaffToEvent(staffId, eventId, assignedAt) {
      statements.createStaffEventAssignment.run(
        staffId,
        eventId,
        assignedAt,
      );

      return { staffId, eventId, assignedAt };
    },

    async unassignStaffFromEvent(staffId, eventId) {
      statements.deleteStaffEventAssignment.run(staffId, eventId);
    },

    async listEventIdsForStaff(staffId) {
      return statements.listEventIdsForStaff
        .all(staffId)
        .map((row) => row.event_id);
    },

    async listEventsForStaff(staffId) {
      return statements.listEventsForStaff.all(staffId).map(mapEvent);
    },

    async listStaffForEvent(eventId) {
      return statements.listStaffForEvent.all(eventId).map(mapUser);
    },

    async isStaffAssignedToEvent(staffId, eventId) {
      return Boolean(
        statements.findStaffEventAssignment.get(staffId, eventId),
      );
    },
  };
}
