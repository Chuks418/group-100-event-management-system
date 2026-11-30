import { createDatabase } from '../src/db/connection.js';
import { createSqliteRepository } from '../src/repositories/sqlite.js';
import { hashPassword } from '../src/lib/password.js';
import { newId } from '../src/domain/ids.js';

const email = process.env.STAFF_EMAIL?.trim().toLowerCase();
const password = process.env.STAFF_PASSWORD;

if (!email || !password) {
  console.error('Set STAFF_EMAIL and STAFF_PASSWORD before running this script.');
  process.exitCode = 1;
} else if (password.length < 8) {
  console.error('STAFF_PASSWORD must contain at least 8 characters.');
  process.exitCode = 1;
} else {
  const db = createDatabase();
  const repository = createSqliteRepository(db);

  try {
    const existingUser = await repository.findUserByEmail(email);

    if (existingUser) {
      throw new Error(
        'An account with this email already exists. No changes were made.',
      );
    }

    const user = {
      id: newId(),
      email,
      passwordHash: await hashPassword(password),
      role: 'staff',
      createdAt: new Date().toISOString(),
    };

    await repository.createUser(user);

    console.log(`Staff account created successfully: ${email}`);
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  } finally {
    db.close();
  }
}