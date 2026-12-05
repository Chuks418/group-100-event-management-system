import { createDatabase } from '../src/db/connection.js';
import { createSqliteRepository } from '../src/repositories/sqlite.js';

const email = process.env.STAFF_EMAIL?.trim().toLowerCase();
const eventId = process.env.EVENT_ID?.trim();

if (!email || !eventId) {
  console.error('Set STAFF_EMAIL and EVENT_ID before running this script.');
  process.exitCode = 1;
} else {
  const db = createDatabase();
  const repository = createSqliteRepository(db);

  try {
    const staff = await repository.findUserByEmail(email);

    if (!staff || staff.role !== 'staff') {
      throw new Error('A valid staff account with this email was not found.');
    }

    const event = await repository.findEventById(eventId);

    if (!event) {
      throw new Error('The specified event was not found.');
    }

    const alreadyAssigned = await repository.isStaffAssignedToEvent(
      staff.id,
      event.id,
    );

    if (alreadyAssigned) {
      console.log('This staff member is already assigned to this event.');
    } else {
      await repository.assignStaffToEvent(
        staff.id,
        event.id,
        new Date().toISOString(),
      );

      console.log(`Staff ${email} assigned successfully to event ${event.id}.`);
    }
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  } finally {
    db.close();
  }
}
