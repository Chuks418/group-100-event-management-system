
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

function migrateDatabase(db) {
  ensureColumns(db, 'users', {
    email: 'TEXT',
    password_hash: 'TEXT',
    role: "TEXT NOT NULL DEFAULT 'attendee' CHECK (role IN ('attendee', 'organizer', 'staff'))",
    created_at: 'TEXT',
  });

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