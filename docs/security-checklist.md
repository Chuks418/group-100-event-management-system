
# Build 9 Security Checklist

## Ticket security
- [x] Ticket tokens use HMAC-SHA256 signatures.
- [x] Ticket signing uses TICKET_SECRET, separate from JWT_SECRET.
- [x] Ticket tokens contain no personal information.
- [x] Missing, malformed, forged, or edited tokens are rejected.
- [x] Tickets are issued only for paid bookings.

## Check-in security
- [x] Only authenticated staff can check in tickets.
- [x] Attendees cannot access staff check-in.
- [x] Tickets for another event are rejected.
- [x] Cancelled, refunded, and unpaid bookings are rejected.
- [x] A ticket can only be checked in once.
- [x] Duplicate scans return the original check-in timestamp.
- [x] Simultaneous scans admit only one request.
- [x] Check-in attempts are rate-limited.

## Application security
- [x] Security headers are applied to successful and error responses.
- [x] Content Security Policy blocks inline scripts.
- [x] X-Content-Type-Options is set to nosniff.
- [x] Referrer-Policy is configured.
- [x] Login attempts are rate-limited.
- [x] Secrets are stored in environment variables.
- [x] .env is excluded from version control.

## Continuous integration
- [x] GitHub Actions workflow is configured for every push.
- [x] GitHub Actions workflow is configured for every pull request.
- [x] CI uses Node.js 22.
- [x] CI installs dependencies with npm ci.
- [x] CI runs npm test.
- [ ] Actual GitHub Actions run verified successfully.

## Demo readiness
- [x] Organizer can publish an event.
- [x] Attendee can book and pay.
- [x] Paid attendee can access their ticket.
- [x] Staff can validate and check in a ticket manually.
- [x] A second check-in attempt is rejected.
- [ ] QR display and scanning verified with the approved QR encoder.
- [ ] Prepare one example of an AI-generated mistake and how it was corrected.
