# Event Ticketing and Booking Capstone – Group 100

**Organizers publish events. Attendees buy tickets. Staff check people in with QR codes.**

This repository contains Group 100's implementation of the Event Ticketing and Booking Capstone Project.

The project follows a nine-build learning structure and demonstrates the development of a full-stack event ticketing platform.

---

# PART ONE: ORIGINAL COURSE REQUIREMENTS

## 1. Course Overview

### Goal

Build a full-stack ticketing platform over nine weekly Build sessions using an AI coding tool as a development partner.

### Core Philosophy

The skill being graded is not simply writing code with AI. It is knowing what to ask for, understanding the generated code, testing it, identifying errors and deciding whether the result is correct.

## 2. The Three Hard Problems

The project focuses on three important engineering challenges.

### Overselling

If one ticket remains and 50 people attempt to buy it simultaneously, exactly one booking must succeed.

The system must use atomic operations and appropriate database safeguards to prevent overselling.

### Refunds

Cancellation refunds depend on how close the event is to its scheduled date.

The system must also ensure that seats are released exactly once when a booking is cancelled.

### Waitlists

When an event is sold out and a seat becomes available, the longest-waiting attendee should receive an offer.

The offer is valid for a limited period. If it expires, the opportunity passes to the next eligible attendee.

## 3. User Roles and Capabilities

| Role | Capabilities |
|---|---|
| Organizer | Create, edit and publish events and ticket tiers. View bookings for their own events only. |
| Attendee | Browse and search events, book tickets, make mock payments, cancel bookings, receive refunds, join waitlists and view their own tickets. |
| Staff | Scan QR codes to check attendees in. Staff access is restricted to assigned event check-in activities. |

## 4. Original Course Technology Stack

The original course specification identifies the following technologies:

| Area | Course requirement |
|---|---|
| Frontend | HTML, CSS and JavaScript (no framework) |
| Backend | Node.js 22.13 or newer, JavaScript API |
| Database | SQLite |
| Testing | Node.js built-in test runner (`node:test`) |
| External packages | No outside packages required |

**Note:** These are the original course specifications. Group 100's actual implementation choices are documented separately in Part Two.

## 5. How the Course Works: The Four Steps

Every Build session follows four steps.

1. **Gap Lesson:** The instructor teaches the concepts needed for the upcoming Build.
2. **Prompt and Build:** Students give the AI coding tool clear requirements, rules and milestones.
3. **Review:** Students read the generated code, run the application and tests, identify problems and make corrections.
4. **Ship:** Students commit their work on a `build-N` branch, open a Pull Request to `main` and merge it.

The AI writing the code is not the skill being graded. The ability to understand, review and verify the code is essential.

## 6. Documentation Requirement: `docs/ai-log.md`

Students must maintain an AI activity log documenting important prompts and development decisions.

Each entry should include:

- What was requested from the AI.
- What the AI produced.
- What was wrong with the result, or state that nothing was wrong.
- What was changed or corrected.

**Requirement:** At least one entry for every Build session.

The AI log contributes to the project assessment.

## 7. The Nine Build Sessions

| Build | Class focus | Deliverables | New concepts taught |
|---|---|---|---|
| 1 | Domain core in the terminal | Events, ticket tiers, bookings with capacity rules, FIFO waitlist and fast lookup by reference. | Node.js, modules, Map, classes, errors, money in cents and Big O. |
| 2 | Search, sorting and first tests | Custom merge sort, user-story backlog and automated tests. | `node:test`, pure functions, comparators, stability and acceptance criteria. |
| 3 | Architecture, state machine and server skeleton | Layered design, booking lifecycle state machine and web server with `/health` and static files. | HTTP requests and responses, status codes, routers, state machines and diagrams. |
| 4 | Working REST API (in memory) | Create, publish, search, book, mock payment and cancel through an API. | Async/await, dependency injection, repositories and REST design. |
| 5 | SQLite and overselling fix | Persistent SQLite data and reproduction and correction of the last-ticket problem. | SQL, atomic updates, constraints, parameterised queries and concurrency. |
| 6 | Frontend on mock data | Browse, filter, view events, choose tickets, checkout countdown and mock card payment. | DOM, forms, browser ES modules and accessibility basics. |
| 7 | Login, roles and connected app | Signup, login, three roles, private data and frontend connected to the real API. | Fetch, password hashing, tokens, authentication and authorisation. |
| 8 | Refunds, waitlist, expiry and test suite | Refund policy, cancellation, timed waitlist offers, unpaid booking expiry and debugging. | Controllable clocks, boundary cases, concurrency testing and debugging. |
| 9 | QR check-in, CI and security | Signed QR tickets, staff check-in, forged and repeated scan rejection, security headers, rate limiting and automated tests. | Signing versus encryption, GitHub Actions, security headers and secrets. |

### Where the Three Hard Problems Are Addressed

- **Build 5:** Overselling and database concurrency.
- **Build 8:** Refunds, waitlist offers and expiry.
- **Build 9:** QR check-in, security and continuous integration.

## 8. Build 1: Specific Instructions – Run It

Build 1 introduces the domain core: the rules governing events, ticket inventory, bookings and waitlists.

### Prerequisites

Check the Node.js version:

```powershell
node --version
```

It must print version `v22.13.0` or higher.

If your version is older, install a current version from [nodejs.org](https://nodejs.org/).

### Get the Original Course Code

The original course repository is:

```powershell
git clone https://github.com/dejibimbolaAyo/das-2026-capstone-project.git
cd das-2026-capstone-project
```

The original Build 1 project does not require `npm install`.

### Run the Demo

```powershell
npm run demo
```

Expected behaviour:

- Ada books two out of three available seats.
- Bayo is refused because only one seat remains and he requests two.
- The event sells out.
- Attendees join the waitlist.
- A booking is found using its reference.
- Ada cancels and seats are released.
- The waitlist order is updated.

### Run the Benchmark

```powershell
npm run benchmark
```

The benchmark compares `Array.find` with `Map.get` when looking up 500 bookings among 100,000 records.

The expected learning outcome is that `Map.get` should be substantially faster for this lookup pattern.

### Code Reading Order

Read the original Build 1 files in this order:

1. `src/domain/errors.js` – Focus on the `SOLD_OUT` error.
2. `src/domain/ids.js` – Identifiers and booking references.
3. `src/domain/inventory.js` – Ticket tiers, available seats and booking rules.
4. `src/domain/waitlistQueue.js` – First-in-first-out waitlist.
5. `scripts/demo.js` – How the domain components work together.

### Troubleshooting

| Problem | Solution |
|---|---|
| `command not found: node` | Install Node.js. |
| Syntax error involving import statements | Check that Node.js is version 22.13 or newer. |
| `Cannot find module` | Check that you are running commands from the correct project directory. |

---

# PART TWO: GROUP 100 IMPLEMENTATION – EVENTHUB

## 9. Project Overview

**EventHub** is Group 100's implementation of the Event Ticketing and Booking platform.

It provides a web application where organizers manage events, attendees book tickets and assigned staff validate tickets using QR codes.

The implementation incorporates the main business requirements of the capstone, including ticket inventory protection, booking management, refunds, waitlists and secure check-in.

## 10. Technology Stack Used by Group 100

The following technologies describe the actual implementation, rather than the original course's framework-free frontend specification.

| Area | Technologies |
|---|---|
| Frontend | React 19, Vite |
| UI components | Material UI |
| Routing | React Router |
| QR code generation | qrcode.react |
| Frontend styling | CSS and Material UI |
| Backend | Node.js 22.13+, JavaScript ES Modules |
| Database | SQLite |
| Testing | Node.js built-in test runner (`node:test`) |
| Version control | Git and GitHub |

The frontend uses third-party packages managed through npm. The backend uses Node.js and its built-in capabilities.

## 11. Implemented Application Features

### Attendee Features

- Account registration and login.
- Browse and search published events.
- View event information and ticket tiers.
- Book available tickets.
- Complete simulated payment.
- View personal bookings and tickets.
- Access ticket QR codes.
- Cancel eligible bookings and receive applicable refunds.
- Join waitlists when tickets are unavailable.
- Receive time-limited waitlist offers when tickets become available.

### Organizer Features

- Create and manage events.
- Edit event details.
- Configure ticket tiers and availability.
- Publish events.
- View bookings associated with their own events.

### Staff Features

- Access staff check-in functionality.
- Validate QR-coded tickets.
- Check in attendees for assigned events.
- Reject invalid or forged ticket tokens.
- Prevent repeated check-ins.

### Security and Reliability

- Authentication and role-based access control.
- Signed QR ticket tokens.
- Validation of staff event assignments.
- Security headers.
- Login and check-in rate limiting.
- Booking and inventory safeguards.
- Waitlist offer expiry and availability checks.

## 12. Getting Started with the Group 100 Application

### Requirements

- Node.js 22.13 or newer.
- npm.
- Git.

### Clone the Group 100 Repository

```powershell
git clone https://github.com/Chuks418/group-100-event-management-system.git
cd group-100-event-management-system
```

If the repository is already on your computer, open PowerShell in its root directory.

### Configure Environment Variables

Create your local `.env` file from the supplied template:

```powershell
Copy-Item .env.example .env
```

The environment configuration contains:

```env
PORT=3000
PAYMENT_HOLD_MINUTES=5
JWT_SECRET=replace_with_a_random_secret_of_at_least_32_characters
TICKET_SECRET=replace_with_another_random_secret_of_at_least_32_characters
```

Replace both placeholder secrets with unique random values of at least 32 characters.

Important:

- `JWT_SECRET` and `TICKET_SECRET` must be different.
- Never commit `.env` to GitHub.
- Do not share your secret values.
- `.env.example` is a template and should not contain real secrets.

### Install Frontend Dependencies

Open PowerShell in the project root:

```powershell
cd event-ui
npm.cmd install
```

### Start the Backend

Open a separate PowerShell terminal in the project root.

If your terminal is currently inside `event-ui`, return to the project root first:

```powershell
cd ..
```

Start the backend:

```powershell
npm.cmd start
```

The default backend address is:

```text
http://localhost:3000
```

Keep the backend terminal running.

### Start the Frontend

In the terminal inside `event-ui`, run:

```powershell
npm.cmd run dev
```

Vite will display the frontend address in the terminal. Open that address in your browser.

## 13. Database Seeding

To populate the application with sample event data, run this command from the project root:

```powershell
npm.cmd run seed
```

The seed script provides sample data for local development and testing.

## 14. Running Automated Tests

From the project root:

```powershell
npm.cmd test
```

The project uses Node.js's built-in test runner.

## 15. Building the Frontend

From the project root:

```powershell
cd event-ui
npm.cmd run build
```

To preview the production build locally:

```powershell
npm.cmd run preview
```

## 16. Additional Backend Scripts

The root `package.json` provides the following scripts:

| Command | Purpose |
|---|---|
| `npm.cmd start` | Starts the backend server. |
| `npm.cmd test` | Runs automated tests. |
| `npm.cmd run seed` | Populates the database with sample data. |
| `npm.cmd run demo` | Runs the demonstration script. |
| `npm.cmd run benchmark` | Runs the lookup benchmark. |
| `npm.cmd run oversell` | Runs the overselling demonstration. |

## 17. Project Structure

The main project directories are organised as follows:

```text
group-100-event-management-system/
│
├── src/
│   ├── db/                 # Database connection and persistence
│   ├── domain/             # Business rules and domain logic
│   ├── http/               # HTTP routing, guards and API handling
│   └── server.js           # Backend server entry point
│
├── event-ui/
│   ├── public/             # Public frontend assets
│   └── src/
│       ├── components/     # Reusable React components
│       ├── App.jsx         # Main application component
│       └── main.jsx        # Frontend entry point
│
├── scripts/                # Seed, demo and utility scripts
├── test/                   # Automated backend tests
├── docs/                   # Project documentation
│
├── .env.example            # Environment configuration template
├── .gitignore
├── package.json
└── README.md
```

## 18. Essential Project Documents

The course identifies the following important documentation:

| Document | Purpose |
|---|---|
| `docs/milestones.md` | Describes the nine Builds and their completion criteria. |
| `docs/user-stories.md` | Contains the product backlog and acceptance criteria. |
| `docs/ai-log.md` | Records important AI prompts, outputs, problems and corrections. |
| `docs/build-1.md` to `docs/build-9.md` | Build-specific instructions and deliverables, where maintained in the repository. |

These documents should be maintained alongside the application source code.

## 19. Operational Rules

The following principles are part of the original course expectations.

### Version Control

- Use the prescribed `build-N` branch workflow when working through the course Builds.
- Open Pull Requests for review before merging into `main`.
- Keep the project history and contributions traceable.

### Security

- Never commit secrets, passwords or `.env` files.
- Use `.env.example` to document required environment variables.
- Protect private user information and restricted application operations.

### Money Handling

- Store monetary values as whole numbers in the smallest currency unit, such as kobo or cents.
- Avoid floating-point calculations for financial amounts.

### Code Ownership

Every team member is responsible for understanding and reviewing the code, including code generated by AI tools.

### Testing

Test the application and its important business rules before considering a change complete.

---

## 20. Project Objective

EventHub demonstrates the design and development of a full-stack event ticketing and booking platform.

The project brings together:

- Event creation and management.
- User authentication and role-based access.
- Ticket booking and inventory management.
- Overselling prevention.
- Cancellation and refunds.
- Waitlist management and time-limited offers.
- QR-based ticket validation and staff check-in.
- Automated testing and application security.

**Developed by Group 100 – Software Development Frontend and Backend Capstone Project.**
