
import { checkInTicket } from '../api.js';
import {
  getUserRole,
  isAuthenticated,
  logout,
} from '../session.js';

const form = document.querySelector('#checkin-form');
const eventIdInput = document.querySelector('#event-id');
const ticketTokenInput = document.querySelector('#ticket-token');
const checkinButton = document.querySelector('#checkin-button');

const message = document.querySelector('#checkin-message');
const result = document.querySelector('#checkin-result');
const resultHeading = document.querySelector('#result-heading');
const resultMessage = document.querySelector('#result-message');
const resultReference = document.querySelector('#result-reference');
const resultTime = document.querySelector('#result-time');

const logoutButton = document.querySelector('#logout-button');

function showMessage(text, isError = true) {
  message.textContent = text;
  message.className = isError
    ? 'message message-error'
    : 'message message-success';
  message.hidden = false;
}

function clearMessage() {
  message.hidden = true;
  message.textContent = '';
}

function showResult({
  heading,
  description,
  reference = '',
  checkedInAt = '',
}) {
  resultHeading.textContent = heading;
  resultMessage.textContent = description;
  resultReference.textContent = reference
    ? `Booking reference: ${reference}`
    : '';
  resultTime.textContent = checkedInAt
    ? `Check-in time: ${new Date(checkedInAt).toLocaleString()}`
    : '';

  result.hidden = false;
}

function hideResult() {
  result.hidden = true;
}

function formatCheckinError(error) {
  switch (error.code) {
    case 'INVALID_TICKET':
      return 'Invalid ticket. The QR token may have been edited or forged.';

    case 'EVENT_MISMATCH':
      return 'This ticket belongs to a different event.';

    case 'DUPLICATE_CHECKIN':
      return 'This ticket has already been used.';

    case 'BOOKING_NOT_ELIGIBLE':
      return 'This booking is not eligible for check-in. It may be cancelled, refunded, or unpaid.';

    case 'NOT_FOUND':
      return 'The booking associated with this ticket could not be found.';

    case 'FORBIDDEN':
      return 'You are not authorised to check in tickets.';

    case 'RATE_LIMITED':
      return 'Too many check-in attempts. Please wait before trying again.';

    default:
      return error.message || 'Unable to check in this ticket.';
  }
}

function showCheckinError(error) {
  const checkedInAt = error.details?.checkedInAt;

  if (error.code === 'DUPLICATE_CHECKIN') {
    showResult({
      heading: 'Ticket already used',
      description: formatCheckinError(error),
      checkedInAt,
    });
  } else {
    hideResult();
    showMessage(formatCheckinError(error));
  }
}

async function handleCheckin(event) {
  event.preventDefault();

  clearMessage();
  hideResult();

  const eventId = eventIdInput.value.trim();
  const ticketToken = ticketTokenInput.value.trim();

  if (!eventId || !ticketToken) {
    showMessage('Enter both the event ID and ticket token.');
    return;
  }

  checkinButton.disabled = true;
  checkinButton.textContent = 'Validating ticket...';

  try {
    const response = await checkInTicket({
      ticketToken,
      eventId,
    });

    showResult({
      heading: 'Check-in successful',
      description: 'The ticket is valid. The attendee has been checked in.',
      reference: response.reference,
      checkedInAt: response.checkedInAt,
    });

    message.hidden = true;
    ticketTokenInput.value = '';
    ticketTokenInput.focus();
  } catch (error) {
    showCheckinError(error);
  } finally {
    checkinButton.disabled = false;
    checkinButton.textContent = 'Validate and check in';
  }
}

function initialisePage() {
  if (!isAuthenticated()) {
    window.location.href = '/login.html?returnTo=%2Fcheckin.html';
    return;
  }

  logoutButton.addEventListener('click', logout);

  if (getUserRole() !== 'staff') {
    showMessage('Access denied. This page is for authorised staff only.');
    form.hidden = true;
    return;
  }

  form.addEventListener('submit', handleCheckin);
}

initialisePage();
