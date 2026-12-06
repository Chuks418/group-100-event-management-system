
import { getEvent, listEvents } from '../api.js';
import { el } from '../ui.js';
import { getToken, getUserRole, logout } from '../session.js';
import { getEventArtwork } from '../eventArtwork.js';

const eventsList = document.querySelector('#events-list');
const resultsCount = document.querySelector('#results-count');
const filterForm = document.querySelector('#filter-form');
const cityFilter = document.querySelector('#city-filter');
const clearFiltersButton = document.querySelector('#clear-filters');

const currencyFormatter = new Intl.NumberFormat('en-NG', {
  style: 'currency',
  currency: 'NGN',
  maximumFractionDigits: 0,
});

const FILTER_DEBOUNCE_MS = 220;
let pendingFilterTimeout = null;
let latestRequestId = 0;

const navigationIconShapes = {
  account: [
    ['circle', { cx: '12', cy: '8', r: '3.5' }],
    ['path', { d: 'M5 20c0-3.6 3.1-5.5 7-5.5s7 1.9 7 5.5' }],
  ],
  ticket: [
    ['path', {
      d: 'M3 8a2 2 0 0 0 0 4v4a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-4a2 2 0 0 1 0-4V6a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v2Z',
    }],
    ['path', { d: 'M13 5v2m0 3v2m0 3v2' }],
  ],
  dashboard: [
    ['rect', { x: '4', y: '4', width: '7', height: '7', rx: '1' }],
    ['rect', { x: '13', y: '4', width: '7', height: '7', rx: '1' }],
    ['rect', { x: '4', y: '13', width: '7', height: '7', rx: '1' }],
    ['rect', { x: '13', y: '13', width: '7', height: '7', rx: '1' }],
  ],
  logout: [
    ['path', { d: 'm10 17 5-5-5-5M15 12H3' }],
    ['path', { d: 'M12 3h6a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-6' }],
  ],
};

function addNavigationIcon(element, iconName) {
  const icon = document.createElementNS(
    'http://www.w3.org/2000/svg',
    'svg'
  );
  icon.classList.add('nav-icon');
  icon.setAttribute('viewBox', '0 0 24 24');
  icon.setAttribute('aria-hidden', 'true');

  for (const [tagName, attributes] of navigationIconShapes[iconName]) {
    const shape = document.createElementNS(
      'http://www.w3.org/2000/svg',
      tagName
    );

    for (const [attribute, value] of Object.entries(attributes)) {
      shape.setAttribute(attribute, value);
    }

    icon.appendChild(shape);
  }

  element.prepend(icon);
}

function formatPrice(priceCents) {
  if (priceCents === null || priceCents === undefined) {
    return 'Price unavailable';
  }

  return currencyFormatter.format(priceCents / 100);
}

function formatDate(dateValue) {
  return new Date(dateValue).toLocaleDateString('en-NG', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

function renderAccountNavigation() {
  const nav = document.querySelector(
    'nav[aria-label="Main navigation"]'
  );

  if (!nav) return;

  // Prevent duplicate account links.
  nav.querySelectorAll('[data-account-navigation]').forEach((item) => {
    item.remove();
  });

  if (!getToken()) {
    const loginLink = el('a', {
      href: 'login.html',
      text: 'Login / Sign up',
    });

    addNavigationIcon(loginLink, 'account');
    loginLink.dataset.accountNavigation = 'true';
    nav.appendChild(loginLink);
    return;
  }

  const role = getUserRole();

  if (role === 'attendee') {
    const ticketsLink = el('a', {
      href: '/tickets.html',
      text: 'My Tickets',
    });

    addNavigationIcon(ticketsLink, 'ticket');
    ticketsLink.dataset.accountNavigation = 'true';
    nav.appendChild(ticketsLink);
  }

  if (role === 'organizer') {
    const dashboardLink = el('a', {
      href: '/organizer.html',
      text: 'Organizer Dashboard',
    });

    addNavigationIcon(dashboardLink, 'dashboard');
    dashboardLink.dataset.accountNavigation = 'true';
    nav.appendChild(dashboardLink);
  }

  const logoutButton = document.createElement('button');

  logoutButton.type = 'button';
  logoutButton.className = 'button button-secondary';
  logoutButton.textContent = 'Log out';
  addNavigationIcon(logoutButton, 'logout');
  logoutButton.dataset.accountNavigation = 'true';

  logoutButton.addEventListener('click', () => {
    logout();
  });

  nav.appendChild(logoutButton);
}

function populateCityFilter(events) {
  const cities = [
    ...new Set(events.map((event) => event.city)),
  ].sort((a, b) => a.localeCompare(b));

  for (const city of cities) {
    cityFilter.appendChild(
      el('option', {
        value: city,
        text: city,
      })
    );
  }
}

function createEventCard(event) {
  const available = event.seatsLeft > 0;

  const availability = available
    ? `${event.seatsLeft} tickets available`
    : 'Sold out';

  const availabilityClass = available
    ? 'availability available'
    : 'availability sold-out';

  const image = el('img', {
    className: 'event-card-image',
    src: getEventArtwork(event.title),
    alt: '',
    loading: 'lazy',
    decoding: 'async',
  });

  const media = el('div', {
    className: 'event-card-media',
    attrs: {
      'aria-hidden': 'true',
    },
  }, [image]);

  const details = el('div', { className: 'event-card-details' }, [
    el('p', { className: 'event-city', text: event.city }),
    el('h3', { className: 'event-title', text: event.title }),
    el('p', {
      className: 'event-venue',
      text: event.venue,
    }),
    el('p', {
      className: 'event-date',
      text: formatDate(event.startsAt),
    }),
  ]);

  const footer = el('div', { className: 'event-card-footer' }, [
    el('div', { className: 'event-price' }, [
      el('span', {
        className: 'price-label',
        text: 'From',
      }),
      el('strong', {
        text: formatPrice(event.minPriceCents),
      }),
    ]),
    el('span', {
      className: availabilityClass,
      text: availability,
    }),
  ]);

  const ticketOptionsId = `event-ticket-options-${String(event.id)
    .replace(/[^a-zA-Z0-9_-]/g, '-')}`;
  const ticketOptionsToggle = el('button', {
    className: 'event-ticket-details-toggle',
    type: 'button',
    text: 'Show ticket types',
    attrs: {
      'aria-expanded': 'false',
      'aria-controls': ticketOptionsId,
    },
  });
  const ticketOptions = el('div', {
    className: 'event-ticket-options',
    attrs: {
      id: ticketOptionsId,
      'aria-label': 'Available ticket types',
    },
  });
  ticketOptions.hidden = true;

  let ticketOptionsLoaded = false;
  let ticketOptionsLoading = false;

  ticketOptionsToggle.addEventListener('click', async () => {
    const expanded =
      ticketOptionsToggle.getAttribute('aria-expanded') === 'true';

    if (expanded) {
      ticketOptionsToggle.setAttribute('aria-expanded', 'false');
      ticketOptionsToggle.textContent = 'Show ticket types';
      ticketOptions.hidden = true;
      return;
    }

    ticketOptionsToggle.setAttribute('aria-expanded', 'true');
    ticketOptionsToggle.textContent = 'Hide ticket types';
    ticketOptions.hidden = false;

    if (ticketOptionsLoaded || ticketOptionsLoading) return;

    ticketOptionsLoading = true;
    ticketOptions.replaceChildren(
      el('p', {
        className: 'event-ticket-options-message',
        text: 'Loading ticket types...',
      })
    );

    try {
      const eventDetails = await getEvent(event.id);
      const tiers = Array.isArray(eventDetails.tiers)
        ? eventDetails.tiers
        : [];

      if (tiers.length === 0) {
        ticketOptions.replaceChildren(
          el('p', {
            className: 'event-ticket-options-message',
            text: 'No ticket types are available.',
          })
        );
        ticketOptionsLoaded = true;
        return;
      }

      const tierOptions = tiers.map((tier) => {
        const seatsLeft = Number.isInteger(tier.seatsLeft)
          ? tier.seatsLeft
          : Math.max(0, tier.capacity - tier.sold);
        const available = seatsLeft > 0;

        return el('div', { className: 'event-ticket-option' }, [
          el('span', {
            className: 'event-ticket-option-name',
            text: tier.name || 'Ticket type',
          }),
          el('span', {
            className: 'event-ticket-option-price',
            text: formatPrice(tier.priceCents),
          }),
          el('span', {
            className: `availability ${available ? 'available' : 'sold-out'}`,
            text: available ? `${seatsLeft} available` : 'Sold out',
          }),
        ]);
      });

      ticketOptions.replaceChildren(...tierOptions);
      ticketOptionsLoaded = true;
    } catch (error) {
      ticketOptions.replaceChildren(
        el('p', {
          className: 'event-ticket-options-message',
          text: error.message || 'Unable to load ticket types. Try again.',
        })
      );
    } finally {
      ticketOptionsLoading = false;
    }
  });

  const link = el('a', {
    className: 'button button-primary event-link',
    href: `/events.html?id=${encodeURIComponent(event.id)}`,
    text: 'View event',
    attrs: {
      'aria-label': `View ${event.title}`,
    },
  });

  return el('article', { className: 'event-card' }, [
    media,
    details,
    footer,
    ticketOptionsToggle,
    ticketOptions,
    link,
  ]);
}

function displayEvents(events) {
  eventsList.replaceChildren();

  if (events.length === 0) {
    eventsList.appendChild(
      el('div', { className: 'empty-state' }, [
        el('h3', { text: 'No events found' }),
        el('p', {
          text: 'Try changing your search or filter options.',
        }),
      ])
    );

    return;
  }

  for (const event of events) {
    eventsList.appendChild(createEventCard(event));
  }
}

function showError(error) {
  eventsList.replaceChildren(
    el('div', { className: 'message message-error' }, [
      el('h3', { text: 'Unable to load events' }),
      el('p', {
        text: error.message || 'Something went wrong. Please try again.',
      }),
    ])
  );

  resultsCount.textContent = 'Events unavailable';
}

function getFilterCriteria() {
  const formData = new FormData(filterForm);

  const criteria = {
    q: String(formData.get('q') || '').trim(),
    city: String(formData.get('city') || '').trim(),
    sortBy: String(formData.get('sortBy') || 'date'),
  };

  const maxPrice = String(formData.get('maxPrice') || '').trim();

  if (maxPrice !== '') {
    criteria.maxPriceCents = Math.round(Number(maxPrice) * 100);
  }

  return criteria;
}

async function loadEvents(criteria = {}) {
  const requestId = ++latestRequestId;

  eventsList.setAttribute('aria-busy', 'true');
  eventsList.classList.add('is-loading');
  resultsCount.textContent = 'Updating events...';

  try {
    const events = await listEvents(criteria);

    if (requestId !== latestRequestId) {
      return;
    }

    displayEvents(events);

    resultsCount.textContent =
      `${events.length} ${events.length === 1 ? 'event' : 'events'} found`;
  } catch (error) {
    if (requestId === latestRequestId) {
      showError(error);
    }
  } finally {
    if (requestId === latestRequestId) {
      eventsList.setAttribute('aria-busy', 'false');
      eventsList.classList.remove('is-loading');
    }
  }
}

async function initializeHomePage() {
  const requestId = ++latestRequestId;

  eventsList.classList.add('is-loading');

  try {
    const events = await listEvents({ sortBy: 'date' });

    populateCityFilter(events);

    if (requestId !== latestRequestId) {
      return;
    }

    displayEvents(events);

    resultsCount.textContent =
      `${events.length} ${events.length === 1 ? 'event' : 'events'} found`;
  } catch (error) {
    if (requestId === latestRequestId) {
      showError(error);
    }
  } finally {
    if (requestId === latestRequestId) {
      eventsList.setAttribute('aria-busy', 'false');
      eventsList.classList.remove('is-loading');
    }
  }
}

function scheduleFilterUpdate(delay = 0) {
  window.clearTimeout(pendingFilterTimeout);

  if (delay === 0) {
    pendingFilterTimeout = null;
    void loadEvents(getFilterCriteria());
    return;
  }

  pendingFilterTimeout = window.setTimeout(() => {
    pendingFilterTimeout = null;
    void loadEvents(getFilterCriteria());
  }, delay);
}

filterForm.addEventListener('submit', (event) => {
  event.preventDefault();
  scheduleFilterUpdate();
});

filterForm
  .querySelectorAll('input[type="search"], input[type="number"]')
  .forEach((input) => {
    input.addEventListener('input', () => {
      scheduleFilterUpdate(FILTER_DEBOUNCE_MS);
    });
  });

filterForm.querySelectorAll('select').forEach((select) => {
  select.addEventListener('change', () => {
    scheduleFilterUpdate();
  });
});

clearFiltersButton.addEventListener('click', () => {
  window.clearTimeout(pendingFilterTimeout);
  pendingFilterTimeout = null;
  filterForm.reset();
  scheduleFilterUpdate();
});

// Render the correct account links without changing the saved session.
renderAccountNavigation();

initializeHomePage();
