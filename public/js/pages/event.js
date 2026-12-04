
import {
  getEvent,
  getBooking,
  createBooking,
  pay,
  cancelBooking,
  joinWaitlist,
} from '../api.js';

import { getToken, getUserRole } from '../session.js';
import { el } from '../ui.js';
import { getEventArtwork } from '../eventArtwork.js';

const eventContent = document.querySelector('#event-content');
const checkoutSection = document.querySelector('#checkout-section');
const checkoutSummary = document.querySelector('#checkout-summary');
const checkoutTotal = document.querySelector('#checkout-total');
const countdown = document.querySelector('#countdown');
const paymentForm = document.querySelector('#payment-form');
const paymentError = document.querySelector('#payment-error');
const paymentSuccess = document.querySelector('#payment-success');
const payButton = document.querySelector('#pay-button');
const closeCheckoutButton = document.querySelector('#close-checkout-button');

const params = new URLSearchParams(window.location.search);
const eventId = params.get('id');
const bookingReference = params.get('booking');

const currencyFormatter = new Intl.NumberFormat('en-NG', {
  style: 'currency',
  currency: 'NGN',
  maximumFractionDigits: 0,
});

const PAYMENT_TIMEOUT_MS = 5 * 60 * 1000;

let currentBooking = null;
let countdownInterval = null;
let paymentDeadline = null;
let paymentIsProcessing = false;

function formatPrice(priceCents) {
  return currencyFormatter.format(priceCents / 100);
}

function formatDate(dateValue) {
  return new Date(dateValue).toLocaleString('en-NG', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
}

function showEventError(message) {
  eventContent.replaceChildren(
    el('div', { className: 'message message-error' }, [
      el('h2', { text: 'Unable to load event' }),
      el('p', { text: message }),
      el('a', {
        className: 'button button-primary',
        href: 'index.html',
        text: 'Back to events',
      }),
    ])
  );

  eventContent.setAttribute('aria-busy', 'false');
}

function showBookingError(container, message) {
  const errorMessage = container.querySelector('.booking-error');

  if (errorMessage) {
    errorMessage.textContent = message;
    errorMessage.hidden = false;
  }
}

function stopPaymentCountdown() {
  window.clearInterval(countdownInterval);
  countdownInterval = null;
}

function resetCheckout() {
  stopPaymentCountdown();
  paymentDeadline = null;
  currentBooking = null;
  paymentIsProcessing = false;
  checkoutSection.hidden = true;
  paymentForm.reset();
  paymentError.hidden = true;
  paymentSuccess.hidden = true;
  countdown.textContent = '05:00';
  payButton.disabled = false;
  payButton.textContent = 'Pay now';
  closeCheckoutButton.disabled = false;
  closeCheckoutButton.textContent = 'Back to event';

  for (const input of paymentForm.querySelectorAll('input')) {
    input.disabled = false;
  }
}

function returnToEvent(message, type = 'error') {
  resetCheckout();
  eventContent.querySelector('#checkout-notice')?.remove();
  eventContent.prepend(
    el('p', {
      id: 'checkout-notice',
      className: `message message-${type}`,
      text: message,
      attrs: {
        role: 'status',
      },
    })
  );
  eventContent.scrollIntoView({
    behavior: 'smooth',
    block: 'start',
  });
}

async function closeCheckout() {
  if (paymentIsProcessing) {
    return;
  }

  stopPaymentCountdown();
  closeCheckoutButton.disabled = true;
  closeCheckoutButton.textContent = 'Closing checkout...';

  if (currentBooking?.status === 'pending') {
    try {
      await cancelBooking(currentBooking.reference);
    } catch (error) {
      showPaymentError(
        `Unable to close this reservation: ${error.message || 'Please try again.'}`
      );
      closeCheckoutButton.disabled = false;
      closeCheckoutButton.textContent = 'Back to event';

      if (paymentDeadline > Date.now()) {
        startPaymentCountdown();
      } else {
        void expirePaymentWindow();
      }

      return;
    }
  }

  returnToEvent('Checkout closed. You can select tickets again.', 'success');
}

async function expirePaymentWindow() {
  stopPaymentCountdown();
  payButton.disabled = true;
  closeCheckoutButton.disabled = true;
  let notice = 'Payment time expired. Please select tickets again.';

  if (currentBooking?.status === 'pending') {
    try {
      await cancelBooking(currentBooking.reference);
    } catch (error) {
      if (!['INVALID_TRANSITION', 'BOOKING_EXPIRED'].includes(error.code)) {
        notice =
          `Payment time expired, but the reservation could not be cancelled: ${error.message || 'Please try again.'}`;
      }
    }
  }

  returnToEvent(notice);
}

function updatePaymentCountdown() {
  const remainingMilliseconds = paymentDeadline - Date.now();

  if (remainingMilliseconds <= 0) {
    countdown.textContent = '00:00';
    stopPaymentCountdown();

    if (!paymentIsProcessing) {
      void expirePaymentWindow();
    }

    return;
  }

  const remainingSeconds = Math.ceil(remainingMilliseconds / 1000);
  const minutes = Math.floor(remainingSeconds / 60);
  const seconds = remainingSeconds % 60;

  countdown.textContent =
    `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
}

function startPaymentCountdown() {
  stopPaymentCountdown();
  updatePaymentCountdown();

  if (paymentDeadline > Date.now()) {
    countdownInterval = window.setInterval(updatePaymentCountdown, 1000);
  }
}

function createTierCard(tier, eventTitle) {
  const seatsLeft = Math.max(0, tier.capacity - tier.sold);
  const soldOut = seatsLeft === 0;
  const maximumQuantity = soldOut ? 10 : Math.min(10, seatsLeft);

  const ticketImage = el('img', {
    className: 'tier-card-image',
    src: getEventArtwork(eventTitle),
    alt: '',
    loading: 'lazy',
    decoding: 'async',
  });

  const ticketMedia = el('div', {
    className: 'tier-card-media',
    attrs: {
      'aria-hidden': 'true',
    },
  }, [ticketImage]);

  const quantityInput = el('input', {
    id: `quantity-${tier.id}`,
    name: 'quantity',
    type: 'number',
    min: '1',
    max: String(maximumQuantity),
    value: '1',
    required: true,
    attrs: {
      inputmode: 'numeric',
    },
  });

  const quantityLabel = el('label', {
    htmlFor: `quantity-${tier.id}`,
    text: 'Number of tickets',
  });

  const availability = el('p', {
    className: soldOut
      ? 'availability sold-out'
      : 'availability available',
    text: soldOut
      ? 'Sold out'
      : `${seatsLeft} tickets available`,
  });

  const bookingError = el('p', {
    className: 'booking-error message message-error',
    hidden: true,
    attrs: {
      role: 'alert',
    },
  });

  const bookButton = el('button', {
    className: 'button button-primary',
    type: 'submit',
    disabled: soldOut,
    text: soldOut ? 'Sold out' : 'Book tickets',
  });

  // Waitlist button belongs inside this tier card.
  const waitlistButton = el('button', {
    className: 'button button-secondary',
    type: 'button',
    text: 'Join waitlist',
    hidden: !soldOut,
  });

  const bookingForm = el('form', {
    className: 'tier-booking-form',
  }, [
    el('div', { className: 'form-group' }, [
      quantityLabel,
      quantityInput,
    ]),
    bookingError,
    bookButton,
    waitlistButton,
  ]);

  waitlistButton.addEventListener('click', async () => {
    bookingError.hidden = true;

    if (!getToken() || getUserRole() !== 'attendee') {
      showBookingError(
        bookingForm,
        'Please log in as an attendee to join the waitlist.'
      );

      return;
    }

    const quantity = Number(quantityInput.value);

    if (!Number.isInteger(quantity) || quantity < 1 || quantity > 10) {
      showBookingError(
        bookingForm,
        'Choose between 1 and 10 tickets.'
      );

      return;
    }

    waitlistButton.disabled = true;

    try {
      const result = await joinWaitlist({
        tierId: tier.id,
        quantity,
      });

      waitlistButton.textContent =
        `Joined waitlist - position ${result.position}`;
    } catch (error) {
      showBookingError(
        bookingForm,
        error.message || 'Unable to join the waitlist.'
      );

      waitlistButton.disabled = false;
    }
  });

  bookingForm.addEventListener('submit', async (submitEvent) => {
    submitEvent.preventDefault();

    bookingError.hidden = true;

    if (!getToken()) {
      const returnTo =
        window.location.pathname + window.location.search;

      window.location.href =
        `/login.html?returnTo=${encodeURIComponent(returnTo)}`;

      return;
    }

    if (getUserRole() !== 'attendee') {
      showBookingError(
        bookingForm,
        'Only attendee accounts can book tickets.'
      );

      return;
    }

    const quantity = Number(quantityInput.value);

    if (
      !Number.isInteger(quantity) ||
      quantity < 1 ||
      quantity > maximumQuantity
    ) {
      showBookingError(
        bookingForm,
        `Choose between 1 and ${maximumQuantity} tickets.`
      );

      return;
    }

    eventContent.querySelector('#checkout-notice')?.remove();
    paymentDeadline = Date.now() + PAYMENT_TIMEOUT_MS;
    countdown.textContent = '05:00';
    bookButton.disabled = true;
    bookButton.textContent = 'Reserving...';

    try {
      const booking = await createBooking({
        tierId: tier.id,
        quantity,
      });

      currentBooking = booking;
      showCheckout(tier, booking);
    } catch (error) {
      showBookingError(
        bookingForm,
        error.message || 'Unable to reserve tickets. Please try again.'
      );
      stopPaymentCountdown();
      paymentDeadline = null;
      countdown.textContent = '05:00';
    } finally {
      bookButton.disabled = soldOut;
      bookButton.textContent = soldOut ? 'Sold out' : 'Book tickets';
    }
  });

  const soldPercent = tier.capacity > 0
    ? Math.min(100, Math.round((tier.sold / tier.capacity) * 100))
    : 100;

  const capacityBucket = Math.round(soldPercent / 10) * 10;

  const capacityProgress = el('div', {
    className: `capacity-progress capacity-level-${capacityBucket}`,
    attrs: {
      role: 'progressbar',
      'aria-label': `${soldPercent}% of ${tier.name} tickets sold`,
      'aria-valuemin': '0',
      'aria-valuemax': '100',
      'aria-valuenow': String(soldPercent),
    },
  }, [el('span', { className: 'capacity-progress-fill' })]);

  return el('article', { className: 'tier-card' }, [
    ticketMedia,
    el('div', { className: 'tier-card-heading' }, [
      el('h3', { text: tier.name }),
      el('strong', {
        className: 'tier-price',
        text: formatPrice(tier.priceCents),
      }),
    ]),
    availability,
    capacityProgress,
    bookingForm,
  ]);
}

function displayEvent(event) {
  const eventHeader = el('section', { className: 'event-hero' }, [
    el('p', {
      className: 'eyebrow',
      text: event.city,
    }),
    el('h1', { text: event.title }),
    el('p', {
      className: 'event-venue',
      text: event.venue,
    }),
    el('p', {
      className: 'event-date',
      text: formatDate(event.startsAt),
    }),
  ]);

  const tiersHeading = el('div', { className: 'section-heading' }, [
    el('div', {}, [
      el('p', {
        className: 'eyebrow',
        text: 'CHOOSE YOUR TICKET',
      }),
      el('h2', { text: 'Available ticket tiers' }),
    ]),
  ]);

  const tiersGrid = el('div', { className: 'tiers-grid' });

  for (const tier of event.tiers) {
    tiersGrid.appendChild(createTierCard(tier, event.title));
  }

  eventContent.replaceChildren(
    eventHeader,
    tiersHeading,
    tiersGrid
  );

  eventContent.setAttribute('aria-busy', 'false');
}

function showCheckout(tier, booking) {
  checkoutSummary.textContent =
    `${booking.quantity} × ${tier.name}`;

  checkoutTotal.textContent = formatPrice(booking.amountCents);

  paymentError.hidden = true;
  paymentSuccess.hidden = true;
  paymentForm.reset();

  countdown.textContent =
    'Complete payment to confirm your booking.';

  checkoutSection.hidden = false;

  if (!Number.isFinite(paymentDeadline)) {
    void expirePaymentWindow();
    return;
  }

  startPaymentCountdown();

  checkoutSection.scrollIntoView({
    behavior: 'smooth',
    block: 'start',
  });
}

function showPaymentError(message) {
  paymentSuccess.hidden = true;
  paymentError.textContent = message;
  paymentError.hidden = false;
}

function showPaymentSuccess(booking) {
  stopPaymentCountdown();
  paymentDeadline = null;
  paymentError.hidden = true;

  paymentSuccess.replaceChildren(
    el('h3', { text: 'Payment successful' }),
    el('p', {
      text: `Your booking reference is ${booking.reference}.`,
    }),
    el('p', {
      text: 'Your tickets have been confirmed.',
    }),
    el('a', {
      className: 'button button-primary',
      href: '/tickets.html',
      text: 'View my tickets',
    })
  );

  paymentSuccess.hidden = false;
  payButton.disabled = true;
  payButton.textContent = 'Payment complete';
  closeCheckoutButton.disabled = false;
  closeCheckoutButton.textContent = 'Back to event';

  const cardInputs = paymentForm.querySelectorAll('input');

  for (const input of cardInputs) {
    input.disabled = true;
  }
}

closeCheckoutButton.addEventListener('click', closeCheckout);

paymentForm.addEventListener('submit', async (event) => {
  event.preventDefault();

  if (!currentBooking) {
    showPaymentError(
      'No active booking was found. Please book again.'
    );

    return;
  }

  if (!Number.isFinite(paymentDeadline) || Date.now() >= paymentDeadline) {
    void expirePaymentWindow();
    return;
  }

  const formData = new FormData(paymentForm);

  const cardNumber = String(formData.get('cardNumber') || '')
    .replace(/\D/g, '');

  if (cardNumber.length < 12 || cardNumber.length > 19) {
    showPaymentError('Enter a valid test card number.');
    return;
  }

  const outcome = cardNumber.endsWith('0000')
    ? 'declined'
    : 'success';

  paymentError.hidden = true;
  paymentSuccess.hidden = true;
  paymentIsProcessing = true;
  payButton.disabled = true;
  payButton.textContent = 'Processing...';
  closeCheckoutButton.disabled = true;

  try {
    const booking = await pay(currentBooking.reference, { outcome });

    paymentIsProcessing = false;
    currentBooking = booking;
    showPaymentSuccess(booking);
  } catch (error) {
    paymentIsProcessing = false;

    if (error.code === 'BOOKING_EXPIRED' || Date.now() >= paymentDeadline) {
      void expirePaymentWindow();
      return;
    }

    showPaymentError(
      error.message || 'Payment failed. Please try again.'
    );

    payButton.disabled = false;
    payButton.textContent = 'Retry payment';
    closeCheckoutButton.disabled = false;
  }
});

window.addEventListener('pagehide', stopPaymentCountdown);

window.addEventListener('pageshow', (event) => {
  if (event.persisted && currentBooking?.status === 'pending') {
    void closeCheckout();
  }
});

async function initializeEventPage() {
  if (!eventId && !bookingReference) {
    showEventError(
      'No event was selected. Please choose an event first.'
    );

    return;
  }

  try {
    if (bookingReference && !getToken()) {
      const returnTo =
        window.location.pathname + window.location.search;

      window.location.href =
        `/login.html?returnTo=${encodeURIComponent(returnTo)}`;
      return;
    }

    const booking = bookingReference
      ? await getBooking(bookingReference)
      : null;

    if (booking && booking.status !== 'pending') {
      if (booking.event?.id) {
        const event = await getEvent(booking.event.id);
        displayEvent(event);
        returnToEvent(
          'This booking is no longer awaiting payment. Please check My tickets.'
        );
      } else {
        showEventError('This booking is no longer awaiting payment.');
      }

      return;
    }

    const resolvedEventId = eventId || booking?.event?.id;

    if (!resolvedEventId) {
      showEventError('The event for this booking could not be found.');
      return;
    }

    const event = await getEvent(resolvedEventId);

    if (booking && booking.event?.id !== event.id) {
      showEventError('This booking does not belong to the selected event.');
      return;
    }

    displayEvent(event);

    if (booking) {
      if (!booking.tier) {
        showEventError('Ticket details for this booking could not be found.');
        return;
      }

      currentBooking = booking;
      paymentDeadline = Date.parse(booking.holdUntil);
      showCheckout(booking.tier, booking);
    }
  } catch (error) {
    showEventError(
      error.message || 'The requested event could not be found.'
    );
  }
}

initializeEventPage();
