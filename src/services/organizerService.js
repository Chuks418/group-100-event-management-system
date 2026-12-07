import { randomBytes } from 'node:crypto';
import { newId } from '../domain/ids.js';
import { DomainError } from '../domain/errors.js';
import { hashPassword } from '../lib/password.js';
import { createToken } from '../lib/token.js';
import { parseCsv } from '../lib/csv.js';
import { normalizeEmail } from '../lib/email.js';

const MIN_PASSWORD_LENGTH = 8;
// One upload creates at most this many accounts. Hashing a password is slow on
// purpose, so an unbounded file would keep the server busy for a long time.
export const MAX_IMPORT_ROWS = 200;
const MAX_CSV_CHARACTERS = 100_000;
const HASH_BATCH_SIZE = 8;

function publicUser(user) {
  return {
    id: user.id,
    name: user.name ?? '',
    email: user.email,
    role: user.role,
    createdAt: user.createdAt,
  };
}

function normalizeName(name, { required }) {
  if (name === undefined || name === null || name === '') {
    if (required) throw new DomainError('VALIDATION', 'Your name is required');
    return '';
  }

  if (typeof name !== 'string' || !name.trim()) {
    throw new DomainError('VALIDATION', 'A valid name is required');
  }

  return name.trim();
}

// 12 URL-safe characters from the system's random generator.
function generateTemporaryPassword() {
  return randomBytes(9).toString('base64url');
}

function checkPassword(password) {
  if (typeof password !== 'string' || password.length < MIN_PASSWORD_LENGTH) {
    throw new DomainError(
      'VALIDATION',
      `Password must contain at least ${MIN_PASSWORD_LENGTH} characters`,
    );
  }
}

function isUniqueViolation(error) {
  return (
    error?.code === 'SQLITE_CONSTRAINT_UNIQUE' ||
    error?.code === 'SQLITE_CONSTRAINT' ||
    /UNIQUE/i.test(String(error?.message))
  );
}

export function createOrganizerService(repository, { clock = () => new Date() } = {}) {
  if (!repository) {
    throw new TypeError('An organizer repository is required');
  }

  // The one place an organizer or staff account is written. The role and the
  // owner are decided here by the server, never copied from a request.
  async function createAccount({ name, email, password, role, organizerId = null }) {
    if (await repository.findUserByEmail(email)) {
      throw new DomainError(
        'EMAIL_TAKEN',
        'An account with this email address already exists',
      );
    }

    const user = {
      id: newId(),
      name,
      email,
      passwordHash: await hashPassword(password),
      role,
      organizerId,
      createdAt: clock().toISOString(),
    };

    try {
      await repository.createUser(user);
    } catch (error) {
      // Two requests with the same email at the same moment: the database's
      // unique index lets only one through.
      if (isUniqueViolation(error)) {
        throw new DomainError(
          'EMAIL_TAKEN',
          'An account with this email address already exists',
        );
      }

      throw error;
    }

    return user;
  }

  // An organizer may only touch their own events. A missing event and someone
  // else's event give the same answer, so ids cannot be probed.
  async function requireOwnEvent(organizer, eventId) {
    const event =
      typeof eventId === 'string' && eventId.trim()
        ? await repository.findEventById(eventId)
        : null;

    if (!event || event.organizerId !== organizer.id) {
      throw new DomainError('NOT_FOUND', 'Event not found');
    }

    return event;
  }

  // Same rule for staff: they must have been created by this organizer.
  async function requireOwnStaff(organizer, staffId) {
    const staff =
      typeof staffId === 'string' && staffId.trim()
        ? await repository.findUserById(staffId)
        : null;

    if (
      !staff ||
      staff.role !== 'staff' ||
      staff.organizerId !== organizer.id
    ) {
      throw new DomainError('NOT_FOUND', 'Staff account not found');
    }

    return staff;
  }

  async function assign(staffId, eventId) {
    if (await repository.isStaffAssignedToEvent(staffId, eventId)) return;

    await repository.assignStaffToEvent(
      staffId,
      eventId,
      clock().toISOString(),
    );
  }

  const service = {
    // Public page: anyone may open an organizer account. They get no staff
    // powers and no access to other organizers' events or staff.
    async registerOrganizer(input = {}) {
      const name = normalizeName(input.name, { required: true });
      const email = normalizeEmail(input.email);
      checkPassword(input.password);

      const user = await createAccount({
        name,
        email,
        password: input.password,
        role: 'organizer',
      });

      const safeUser = publicUser(user);

      return { user: safeUser, token: createToken(safeUser) };
    },

    // One staff account, created by the organizer who will own it. If an
    // eventId is given, the staff member is assigned to that event too.
    async createStaff(organizer, input = {}) {
      const name = normalizeName(input.name, { required: false });
      const email = normalizeEmail(input.email);

      if (input.eventId !== undefined && input.eventId !== null) {
        await requireOwnEvent(organizer, input.eventId);
      }

      let password = input.password;
      let generated = false;

      if (password === undefined || password === null || password === '') {
        password = generateTemporaryPassword();
        generated = true;
      } else {
        checkPassword(password);
      }

      const user = await createAccount({
        name,
        email,
        password,
        role: 'staff',
        organizerId: organizer.id,
      });

      if (input.eventId) await assign(user.id, input.eventId);

      return {
        user: { ...publicUser(user), organizerId: organizer.id },
        ...(input.eventId ? { eventId: input.eventId } : {}),
        // Shown once so the organizer can hand it over. It is never stored.
        ...(generated ? { temporaryPassword: password } : {}),
      };
    },

    // Many staff accounts from CSV text. Columns: name, email, password. A
    // header row naming them is allowed, in any order; without a header the
    // columns are email and password. Rows that fail are reported and skipped;
    // the rest are still created. An optional eventId assigns everyone created
    // to that event.
    async importStaff(organizer, input = {}) {
      if (typeof input.csv !== 'string' || !input.csv.trim()) {
        throw new DomainError('VALIDATION', 'Send the CSV text in a "csv" field');
      }

      if (input.csv.length > MAX_CSV_CHARACTERS) {
        throw new DomainError('VALIDATION', 'The CSV is too large');
      }

      if (input.eventId !== undefined && input.eventId !== null) {
        await requireOwnEvent(organizer, input.eventId);
      }

      let records = parseCsv(input.csv);

      let nameColumn = -1;
      let emailColumn = 0;
      let passwordColumn = 1;
      const header = records[0]?.cells.map((cell) => cell.toLowerCase());

      if (header?.includes('email')) {
        nameColumn = header.indexOf('name');
        emailColumn = header.indexOf('email');
        passwordColumn = header.indexOf('password');
        records = records.slice(1);
      }

      if (records.length === 0) {
        throw new DomainError('VALIDATION', 'The CSV has no staff rows');
      }

      if (records.length > MAX_IMPORT_ROWS) {
        throw new DomainError(
          'VALIDATION',
          `A CSV can contain at most ${MAX_IMPORT_ROWS} staff accounts`,
        );
      }

      const created = [];
      const skipped = [];
      const seen = new Set();
      const unique = [];

      for (const { line, cells } of records) {
        const item = {
          line,
          name: nameColumn >= 0 ? cells[nameColumn] ?? '' : '',
          rawEmail: cells[emailColumn] ?? '',
          rawPassword: passwordColumn >= 0 ? cells[passwordColumn] ?? '' : '',
        };
        const key = item.rawEmail.trim().toLowerCase();

        // Repeated emails inside the file: keep the first, report the rest.
        if (key && seen.has(key)) {
          skipped.push({ row: line, email: item.rawEmail, reason: 'DUPLICATE_IN_FILE' });
        } else {
          seen.add(key);
          unique.push(item);
        }
      }

      async function handle({ line, name, rawEmail, rawPassword }) {
        let email;

        try {
          email = normalizeEmail(rawEmail);
        } catch {
          skipped.push({ row: line, email: rawEmail, reason: 'INVALID_EMAIL' });
          return;
        }

        try {
          const result = await service.createStaff(organizer, {
            name,
            email,
            password: rawPassword || undefined,
            eventId: input.eventId ?? undefined,
          });

          created.push({
            row: line,
            id: result.user.id,
            name: result.user.name,
            email,
            ...(result.temporaryPassword
              ? { temporaryPassword: result.temporaryPassword }
              : {}),
          });
        } catch (error) {
          if (!(error instanceof DomainError)) throw error;

          skipped.push({
            row: line,
            email,
            reason: error.code === 'VALIDATION' ? 'PASSWORD_TOO_SHORT' : error.code,
          });
        }
      }

      // A few at a time: hashing runs in parallel without flooding the server.
      for (let i = 0; i < unique.length; i += HASH_BATCH_SIZE) {
        await Promise.all(unique.slice(i, i + HASH_BATCH_SIZE).map(handle));
      }

      created.sort((a, b) => a.row - b.row);
      skipped.sort((a, b) => a.row - b.row);

      return {
        createdCount: created.length,
        skippedCount: skipped.length,
        created,
        skipped,
      };
    },

    async listStaff(organizer) {
      const staff = await repository.listStaffByOrganizerId(organizer.id);

      return Promise.all(
        staff.map(async (user) => ({
          id: user.id,
          name: user.name,
          email: user.email,
          createdAt: user.createdAt,
          eventIds: await repository.listEventIdsForStaff(user.id),
        })),
      );
    },

    // Deleting the account also removes its event assignments.
    async removeStaff(organizer, staffId) {
      const removed = await repository.removeStaff(staffId, organizer.id);

      if (!removed) {
        throw new DomainError('NOT_FOUND', 'Staff account not found');
      }

      return { removed: true };
    },

    // Give one of the organizer's staff the right to check in at one of the
    // organizer's events. Repeating it is harmless.
    async assignStaff(organizer, eventId, staffId) {
      await requireOwnEvent(organizer, eventId);
      await requireOwnStaff(organizer, staffId);
      await assign(staffId, eventId);

      return { eventId, staffId, assigned: true };
    },

    async unassignStaff(organizer, eventId, staffId) {
      await requireOwnEvent(organizer, eventId);
      await requireOwnStaff(organizer, staffId);
      await repository.unassignStaffFromEvent(staffId, eventId);

      return { eventId, staffId, assigned: false };
    },

    async listEventStaff(organizer, eventId) {
      await requireOwnEvent(organizer, eventId);

      const staff = await repository.listStaffForEvent(eventId);

      return staff.map((user) => ({
        id: user.id,
        name: user.name,
        email: user.email,
      }));
    },
  };

  return service;
}
