import { DomainError } from '../domain/errors.js';
import { verifyTicketToken } from '../lib/ticketToken.js';

export function createCheckinService(
  repository,
  {
    clock = { now: () => new Date() },
  } = {},
) {
  return {
    async checkIn({ ticketToken, eventId, staffId }) {
      if (
        typeof ticketToken !== 'string' ||
        typeof eventId !== 'string' ||
        !eventId.trim() ||
        typeof staffId !== 'string' ||
        !staffId.trim()
      ) {
        throw new DomainError(
          'VALIDATION',
          'A ticket token, event ID and staff ID are required',
        );
      }

      const isAssigned =
        await repository.isStaffAssignedToEvent(staffId, eventId);

      if (!isAssigned) {
        throw new DomainError(
          'FORBIDDEN',
          'You are not assigned to this event',
        );
      }

      const { reference } = verifyTicketToken(ticketToken);

      const booking =
        await repository.findBookingByReference(reference);

      if (!booking) {
        throw new DomainError(
          'NOT_FOUND',
          'Booking not found',
        );
      }

      const tier = await repository.findTierById(booking.tierId);

      if (!tier || tier.eventId !== eventId) {
        throw new DomainError(
          'EVENT_MISMATCH',
          'This ticket is not valid for the selected event',
        );
      }

      if (booking.checkedInAt) {
        throw new DomainError(
          'DUPLICATE_CHECKIN',
          'This ticket has already been used',
          { checkedInAt: booking.checkedInAt },
        );
      }

      if (booking.status !== 'paid') {
        throw new DomainError(
          'BOOKING_NOT_ELIGIBLE',
          'Only paid bookings can be checked in',
        );
      }

      const checkedInAt = clock.now().toISOString();

      const checkedInBooking =
        await repository.checkInBooking(
          reference,
          eventId,
          staffId,
          checkedInAt,
        );

      if (checkedInBooking) {
        return {
          success: true,
          reference,
          checkedInAt: checkedInBooking.checkedInAt,
        };
      }

      // Another staff member may have scanned this ticket first.
      const latestBooking =
        await repository.findBookingByReference(reference);

      if (latestBooking?.checkedInAt) {
        throw new DomainError(
          'DUPLICATE_CHECKIN',
          'This ticket has already been used',
          { checkedInAt: latestBooking.checkedInAt },
        );
      }

      throw new DomainError(
        'BOOKING_NOT_ELIGIBLE',
        'This booking is no longer eligible for check-in',
      );
    },
  };
}
