
import { DatabaseSync } from 'node:sqlite';
import { mkdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const currentDirectory = dirname(fileURLToPath(import.meta.url));

const databasePath = join(currentDirectory, '../../data/ticketing.db');

function ensureColumns(db, tableName, columnDefinitions) {
  const columns = db.prepare(`PRAGMA table_info(${tableName})`).all();
  const existingColumns = new Set(columns.map((column) => column.name));

  for (const [columnName, definition] of Object.entries(columnDefinitions)) {
    if (!existingColumns.has(columnName)) {
      db.exec(`ALTER TABLE ${tableName} ADD COLUMN ${columnName} ${definition}`);
    }
  }
}

function migrateBookingQuantityLimit(db) {
  const table = db.prepare(`
    SELECT sql
    FROM sqlite_master
    WHERE type = 'table' AND name = 'bookings'
  `).get();

  if (!table?.sql || !/quantity\s+BETWEEN\s+1\s+AND\s+10/i.test(table.sql)) {
    return;
  }

  db.exec('PRAGMA foreign_keys = OFF');

  try {
    db.exec('BEGIN IMMEDIATE');

    db.exec(`
      ALTER TABLE bookings RENAME TO bookings_before_quantity_limit;

      CREATE TABLE bookings (
        id TEXT PRIMARY KEY,
        user_id TEXT NOT NULL,
        tier_id TEXT NOT NULL,
        reference TEXT NOT NULL UNIQUE,
        quantity INTEGER NOT NULL CHECK (quantity >= 1),
        amount_cents INTEGER NOT NULL CHECK (amount_cents >= 0),
        status TEXT NOT NULL CHECK (
          status IN ('pending', 'paid', 'cancelled', 'refunded', 'checked_in')
        ),
        charge_id TEXT,
        created_at TEXT NOT NULL,
        refund_cents INTEGER NOT NULL DEFAULT 0,
        refunded_at TEXT,
        checked_in_at TEXT,
        FOREIGN KEY (user_id) REFERENCES users(id),
        FOREIGN KEY (tier_id) REFERENCES ticket_tiers(id)
      );

      INSERT INTO bookings (
        id, user_id, tier_id, reference, quantity, amount_cents,
        status, charge_id, created_at, refund_cents, refunded_at, checked_in_at
      )
      SELECT
        id, user_id, tier_id, reference, quantity, amount_cents,
        status, charge_id, created_at, refund_cents, refunded_at, checked_in_at
      FROM bookings_before_quantity_limit;

      DROP TABLE bookings_before_quantity_limit;
    `);

    const violations = db.prepare('PRAGMA foreign_key_check(bookings)').all();

    if (violations.length > 0) {
      throw new Error('Foreign-key check failed during bookings migration.');
    }

    db.exec('COMMIT');
  } catch (error) {
    try {
      db.exec('ROLLBACK');
    } catch {
      // Preserve the original migration error.
    }
    throw error;
  } finally {
    db.exec('PRAGMA foreign_keys = ON');
  }
}
export function migrateDatabase(db) {
  ensureColumns(db, 'users', {
    name: "TEXT NOT NULL DEFAULT ''",
    email: 'TEXT',
    password_hash: 'TEXT',
    role: "TEXT NOT NULL DEFAULT 'attendee' CHECK (role IN ('attendee', 'organizer', 'staff'))",
    created_at: 'TEXT',
    organizer_id: 'TEXT REFERENCES users(id)',
  });

  db.exec(
    'CREATE INDEX IF NOT EXISTS users_organizer_idx ON users(organizer_id)',
  );

  db.exec(`
    CREATE UNIQUE INDEX IF NOT EXISTS users_email_unique
    ON users(email COLLATE NOCASE)
    WHERE email IS NOT NULL
  `);

  ensureColumns(db, 'events', {
    image_url: 'TEXT',
  });

  ensureColumns(db, 'ticket_tiers', {
    description: "TEXT NOT NULL DEFAULT ''",
    image_url: 'TEXT',
  });

  ensureColumns(db, 'bookings', {
    refund_cents: 'INTEGER NOT NULL DEFAULT 0',
    refunded_at: 'TEXT',
    checked_in_at: 'TEXT',
  });

  const waitlistColumns = db.prepare('PRAGMA table_info(waitlist_entries)').all();
  const hasRemainingQuantity = waitlistColumns.some(
    (column) => column.name === 'remaining_quantity',
  );

  if (!hasRemainingQuantity) {
    db.exec(`
      ALTER TABLE waitlist_entries
      ADD COLUMN remaining_quantity INTEGER NOT NULL DEFAULT 1
    `);

    db.exec(`
      UPDATE waitlist_entries
      SET remaining_quantity = CASE
        WHEN status IN ('waiting', 'offered') THEN quantity
        ELSE 0
      END
    `);
  }
  migrateBookingQuantityLimit(db);
}

export function createDatabase() {
  mkdirSync(dirname(databasePath), { recursive: true });

  const db = new DatabaseSync(databasePath);
  db.exec('PRAGMA foreign_keys = ON');

  const schema = readFileSync(join(currentDirectory, 'schema.sql'), 'utf8');
  db.exec(schema);

  migrateDatabase(db);

  return db;
}
