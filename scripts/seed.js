import { createDatabase } from '../src/db/connection.js';
import { createSqliteRepository } from '../src/repositories/sqlite.js';

const SAMPLE_ITEMS = [
  {
    event: {
      id: 'seed-event-001',
      organizerId: 'seed-organizer',
      title: 'Edo Tech & Startup Summit 2027',
      city: 'Benin City',
      venue: 'Edo Innovation Hub',
      startsAt: '2027-02-15T10:00:00.000Z',
      status: 'published',
      imageUrl: 'https://images.unsplash.com/photo-1540575467063-178a50c2df87?auto=format&fit=crop&w=800&q=80',
    },
    tier: {
      id: 'seed-tier-001',
      eventId: 'seed-event-001',
      name: 'Regular Pass',
      description: 'Full access to keynotes, startup pitches, and networking sessions.',
      priceCents: 500000,
      capacity: 100,
      sold: 0,
      imageUrl: 'https://images.unsplash.com/photo-1540575467063-178a50c2df87?auto=format&fit=crop&w=800&q=80',
    },
  },
  {
    event: {
      id: 'seed-event-002',
      organizerId: 'seed-organizer',
      title: 'Lagos Afrobeats Live Festival',
      city: 'Lagos',
      venue: 'Landmark Centre, Victoria Island',
      startsAt: '2027-03-20T18:00:00.000Z',
      status: 'published',
      imageUrl: 'https://images.unsplash.com/photo-1459749411175-04bf5292ceea?auto=format&fit=crop&w=800&q=80',
    },
    tier: {
      id: 'seed-tier-002',
      eventId: 'seed-event-002',
      name: 'General Admission',
      description: 'Standing main-floor access for all live performances.',
      priceCents: 1000000,
      capacity: 250,
      sold: 0,
      imageUrl: 'https://images.unsplash.com/photo-1459749411175-04bf5292ceea?auto=format&fit=crop&w=800&q=80',
    },
  },
  {
    event: {
      id: 'seed-event-003',
      organizerId: 'seed-organizer',
      title: 'Abuja Cloud & AI Developers Conference',
      city: 'Abuja',
      venue: 'International Conference Centre',
      startsAt: '2027-04-10T09:00:00.000Z',
      status: 'published',
      imageUrl: 'https://images.unsplash.com/photo-1505373877841-8d25f7d46678?auto=format&fit=crop&w=800&q=80',
    },
    tier: {
      id: 'seed-tier-003',
      eventId: 'seed-event-003',
      name: 'Developer Pass',
      description: 'Includes technical workshops, codelabs, and conference swag.',
      priceCents: 750000,
      capacity: 150,
      sold: 0,
      imageUrl: 'https://images.unsplash.com/photo-1505373877841-8d25f7d46678?auto=format&fit=crop&w=800&q=80',
    },
  },
  {
    event: {
      id: 'seed-event-004',
      organizerId: 'seed-organizer',
      title: 'Port Harcourt Creative Design Expo',
      city: 'Port Harcourt',
      venue: 'Aztech Arcum',
      startsAt: '2027-05-08T11:00:00.000Z',
      status: 'published',
      imageUrl: 'https://images.unsplash.com/photo-1511578314322-379afb476865?auto=format&fit=crop&w=800&q=80',
    },
    tier: {
      id: 'seed-tier-004',
      eventId: 'seed-event-004',
      name: 'Early Bird Ticket',
      description: 'Exhibition hall entry and portfolio review sessions.',
      priceCents: 350000,
      capacity: 80,
      sold: 0,
      imageUrl: 'https://images.unsplash.com/photo-1511578314322-379afb476865?auto=format&fit=crop&w=800&q=80',
    },
  },
  {
    event: {
      id: 'seed-event-005',
      organizerId: 'seed-organizer',
      title: 'Akure Founders & Investors Mixer',
      city: 'Akure',
      venue: 'The Dome Event Centre',
      startsAt: '2027-06-14T16:00:00.000Z',
      status: 'published',
      imageUrl: 'https://images.unsplash.com/photo-1515187029135-18ee286d815b?auto=format&fit=crop&w=800&q=80',
    },
    tier: {
      id: 'seed-tier-005',
      eventId: 'seed-event-005',
      name: 'Founder VIP',
      description: 'Reserved seating, dinner mixer, and investor roundtable access.',
      priceCents: 600000,
      capacity: 60,
      sold: 0,
      imageUrl: 'https://images.unsplash.com/photo-1515187029135-18ee286d815b?auto=format&fit=crop&w=800&q=80',
    },
  },
  {
    event: {
      id: 'seed-event-006',
      organizerId: 'seed-organizer',
      title: 'Ibadan Open-Air Food & Art Fair',
      city: 'Ibadan',
      venue: 'Agodi Gardens',
      startsAt: '2027-07-22T12:00:00.000Z',
      status: 'published',
      imageUrl: 'https://images.unsplash.com/photo-1533174072545-7a4b6ad7a6c3?auto=format&fit=crop&w=800&q=80',
    },
    tier: {
      id: 'seed-tier-006',
      eventId: 'seed-event-006',
      name: 'Garden Day Pass',
      description: 'All-day garden entry, live acoustic sets, and art gallery tour.',
      priceCents: 250000,
      capacity: 200,
      sold: 0,
      imageUrl: 'https://images.unsplash.com/photo-1533174072545-7a4b6ad7a6c3?auto=format&fit=crop&w=800&q=80',
    },
  },
];

async function seed() {
  const db = createDatabase();
  const repository = createSqliteRepository(db);

  try {
    let addedCount = 0;

    for (const { event, tier } of SAMPLE_ITEMS) {
      const existingEvent = await repository.findEventById(event.id);

      if (existingEvent) {
        console.log(`Skipping "${event.title}" (already exists).`);
        continue;
      }

      await repository.saveEvent(event);
      await repository.saveTier(tier);

      addedCount += 1;
      console.log(`Seeded: ${event.title} -> ${tier.name}`);
    }

    console.log(
      addedCount > 0
        ? `Done. Added ${addedCount} event(s) and ${addedCount} ticket tier(s).`
        : 'Seed data already exists. Nothing to add.',
    );
  } finally {
    db.close();
  }
}

await seed();
