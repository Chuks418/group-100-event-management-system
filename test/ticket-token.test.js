
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import {
  createTicketToken,
  verifyTicketToken,
} from '../src/lib/ticketToken.js';

// Test-only secrets. Never use these in production.
process.env.JWT_SECRET =
  'EventHub-Test-Login-Secret-2026-Do-Not-Use';

process.env.TICKET_SECRET =
  'EventHub-Test-Ticket-Secret-2026-Use-Only';

describe('Ticket token utilities', () => {
  it('creates and verifies a signed ticket token', () => {
    const token = createTicketToken('BOOKING-123');
    const payload = verifyTicketToken(token);

    assert.equal(payload.reference, 'BOOKING-123');
    assert.ok(Number.isInteger(payload.iat));
  });

  it('generates the same token for the same booking creation time', () => {
    const createdAt = '2026-11-21T15:00:00.000Z';

    const first = createTicketToken('BOOKING-123', createdAt);
    const second = createTicketToken('BOOKING-123', createdAt);

    assert.equal(first, second);
    assert.equal(
      verifyTicketToken(first).iat,
      Math.floor(Date.parse(createdAt) / 1000),
    );
  });

  it('contains no personal information', () => {
    const token = createTicketToken('BOOKING-123');
    const payload = JSON.parse(
      Buffer.from(token.split('.')[0], 'base64url').toString('utf8'),
    );

    assert.deepEqual(
      Object.keys(payload).sort(),
      ['iat', 'reference'],
    );
  });

  it('rejects an edited token', () => {
    const token = createTicketToken('BOOKING-123');

    const editedPayload = Buffer.from(
      JSON.stringify({
        reference: 'BOOKING-999',
        iat: Math.floor(Date.now() / 1000),
      }),
    ).toString('base64url');

    assert.throws(
      () => verifyTicketToken(
        `${editedPayload}.${token.split('.')[1]}`,
      ),
      { code: 'INVALID_TICKET' },
    );
  });

  it('rejects a missing token', () => {
    assert.throws(
      () => verifyTicketToken(undefined),
      { code: 'INVALID_TICKET' },
    );
  });

  it('rejects a malformed token', () => {
    assert.throws(
      () => verifyTicketToken('not-a-valid-token'),
      { code: 'INVALID_TICKET' },
    );
  });

  it('rejects a token signed with the login secret', () => {
    const originalSecret = process.env.TICKET_SECRET;
    process.env.TICKET_SECRET = process.env.JWT_SECRET;

    try {
      assert.throws(
        () => createTicketToken('BOOKING-123'),
        /different from JWT_SECRET/,
      );
    } finally {
      process.env.TICKET_SECRET = originalSecret;
    }
  });
});
