
import { newId } from '../domain/ids.js';
import { DomainError } from '../domain/errors.js';
import { hashPassword, verifyPassword } from '../lib/password.js';
import { createToken } from '../lib/token.js';

function normalizeEmail(email) {
  if (typeof email !== 'string') {
    throw new DomainError('VALIDATION', 'A valid email address is required');
  }

  const normalized = email.trim().toLowerCase();

  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalized)) {
    throw new DomainError('VALIDATION', 'A valid email address is required');
  }

  return normalized;
}

function normalizeName(name) {
  if (typeof name !== 'string' || !name.trim()) {
    throw new DomainError('VALIDATION', 'Your name is required');
  }

  return name.trim();
}

function publicUser(user) {
  return {
    id: user.id,
    name: user.name ?? '',
    email: user.email,
    role: user.role,
    createdAt: user.createdAt,
  };
}

let dummyHashPassword;
export function createAuthService(repository) {
  if (!repository) {
    throw new TypeError('An auth repository is required');
  }

  return {
    async signup(input = {}) {
      const name = normalizeName(input.name);
      const email = normalizeEmail(input.email);

      if (
        typeof input.password !== 'string' ||
        input.password.length < 8
      ) {
        throw new DomainError(
          'VALIDATION',
          'Password must contain at least 8 characters'
        );
      }

      // Public registration is strictly attendee-only.
      // Organizer and staff accounts must be provisioned
      // through authorized administrative processes.
      if (
        input.role !== undefined &&
        input.role !== 'attendee'
      ) {
        throw new DomainError(
          'VALIDATION',
          'Public registration is only available for attendee accounts.'
        );
      }

      const role = 'attendee';

      const existingUser = await repository.findUserByEmail(email);

      if (existingUser) {
        throw new DomainError(
          'EMAIL_TAKEN',
          'An account with this email address already exists'
        );
      }

      const passwordHash = await hashPassword(input.password);

      const user = {
        id: newId(),
        name,
        email,
        passwordHash,
        role,
        createdAt: new Date().toISOString(),
      };

      // await repository.createUser(user);
      
      // DEALING WITH RACE CONDITION WHEN TWO USERS OF SAME EMAIL SIGNUP same time
      try {
        await repository.createUser(user);
      } catch (error) {
        // Two signups at the same moment: the UNIQUE index decides.
        if (error?.code === 'SQLITE_CONSTRAINT_UNIQUE' || error?.code === 'SQLITE_CONSTRAINT') {
          throw new DomainError(
            'EMAIL_TAKEN',
            'An account with this email address already exists'
          );
        }
        
        throw error;
      }
      
      const safeUser = publicUser(user);
      return {
        user: safeUser,
        token: createToken(safeUser),
      };
    },

    async login(input = {}) {
      const email = normalizeEmail(input.email);

      if (typeof input.password !== 'string') {
        throw new DomainError(
          'INVALID_CREDENTIALS',
          'Email or password is incorrect'
        );
      }

      const user = await repository.findUserByEmail(email);

      dummyHashPassword ??= await hashPassword('not-a-real-password');

      // const passwordIsValid = user?.passwordHash
      //   ? await verifyPassword(input.password, user.passwordHash)
      //   : false;

      // MAKING IT TO SEARCH AND DB on Time
      const passwordIsValid = await verifyPassword(input.password, user?.passwordHash ?? dummyHashPassword) && Boolean(user?.passwordHash)
      if (!user || !passwordIsValid) {
        throw new DomainError(
          'INVALID_CREDENTIALS',
          'Email or password is incorrect'
        );
      }

      const safeUser = publicUser(user);

      return {
        user: safeUser,
        token: createToken(safeUser),
      };
    },

    async getMe(userId) {
      const user = await repository.findUserById(userId);

      if (!user) {
        throw new DomainError(
          'UNAUTHENTICATED',
          'The authenticated account could not be found'
        );
      }

      return publicUser(user);
    },
  };
}
