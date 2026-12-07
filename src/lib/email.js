import { DomainError } from '../domain/errors.js';

// Trim, lower-case and check the shape of an email address.
export function normalizeEmail(email) {
  if (typeof email !== 'string') {
    throw new DomainError('VALIDATION', 'A valid email address is required');
  }

  const normalized = email.trim().toLowerCase();

  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalized)) {
    throw new DomainError('VALIDATION', 'A valid email address is required');
  }

  return normalized;
}
