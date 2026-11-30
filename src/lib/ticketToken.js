import {
  createHmac,
  timingSafeEqual,
} from 'node:crypto';

import { DomainError } from '../domain/errors.js';

function getTicketSecret() {
  const secret = process.env.TICKET_SECRET;

  if (typeof secret !== 'string' || secret.length < 32) {
    throw new Error(
      'TICKET_SECRET must be set to a secret of at least 32 characters',
    );
  }

  if (secret === process.env.JWT_SECRET) {
    throw new Error(
      'TICKET_SECRET must be different from JWT_SECRET',
    );
  }

  return secret;
}

function sign(payload, secret) {
  return createHmac('sha256', secret)
    .update(payload)
    .digest('base64url');
}

export function createTicketToken(reference, createdAt) {
  if (typeof reference !== 'string' || !reference.trim()) {
    throw new TypeError('A booking reference is required');
  }

  const issuedAt = createdAt === undefined
    ? Date.now()
    : Date.parse(createdAt);

  if (!Number.isFinite(issuedAt) || issuedAt <= 0) {
    throw new TypeError('A valid booking creation date is required');
  }

  const payload = {
    reference,
    iat: Math.floor(issuedAt / 1000),
  };

  const encodedPayload = Buffer.from(
    JSON.stringify(payload),
  ).toString('base64url');

  const signature = sign(encodedPayload, getTicketSecret());

  return `${encodedPayload}.${signature}`;
}

export function verifyTicketToken(token) {
  try {
    if (typeof token !== 'string') {
      throw new Error('Invalid ticket token');
    }

    const parts = token.split('.');

    if (parts.length !== 2) {
      throw new Error('Invalid ticket token');
    }

    const [encodedPayload, signature] = parts;

    const expectedSignature = sign(
      encodedPayload,
      getTicketSecret(),
    );

    const actualBuffer = Buffer.from(signature, 'base64url');
    const expectedBuffer = Buffer.from(
      expectedSignature,
      'base64url',
    );

    if (
      actualBuffer.length !== expectedBuffer.length ||
      !timingSafeEqual(actualBuffer, expectedBuffer)
    ) {
      throw new Error('Invalid ticket signature');
    }

    const payload = JSON.parse(
      Buffer.from(encodedPayload, 'base64url').toString('utf8'),
    );

    if (
      typeof payload.reference !== 'string' ||
      !payload.reference.trim() ||
      !Number.isInteger(payload.iat) ||
      payload.iat <= 0
    ) {
      throw new Error('Invalid ticket payload');
    }

    return {
      reference: payload.reference,
      iat: payload.iat,
    };
  } catch {
    throw new DomainError(
      'INVALID_TICKET',
      'The ticket QR code is invalid or has been tampered with',
    );
  }
}
