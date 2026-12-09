// HTML templates used by the event, search, saved, and mobile navigation views.

import { appState } from './state.js';
import { iconMarkup } from './icons.js';
import {
  escapeHtml,
  eventLocation,
  eventSearchText,
  formatCompactDate,
  formatEventDate,
  formatEventSchedule,
  formatEventPrice,
  getProfileName,
  safeExternalUrl,
  themeClass
} from './utils.js';

// Render the shared desktop shell so every page uses one navigation structure.
export function sidebarMarkup(activePage = appState.pageName) {
  const profileName = getProfileName(appState.currentProfile, appState.currentUser);
  const displayName = appState.currentUser ? profileName : 'Sign in to WTM';
  const handle = appState.currentProfile?.username
    ? `@${appState.currentProfile.username}`
    : '@your_handle';
  const city = appState.currentProfile?.city || 'Rexburg';
  const state = appState.currentProfile?.state || 'ID';
  const navigation = [
    ['feed', 'index.html', 'For you', 'compass'],
    ['search', 'search.html', 'Search', 'search'],
    ['map', 'map.html', 'Map', 'map'],
    ['saved', 'saved.html', 'Saved', 'bookmark']
  ];

  const navLink = ([page, href, label, icon]) => `
    <a class="nav-item${page === activePage ? ' active' : ''}" data-page="${page}" href="${href}">
      <span class="nav-icon">${iconMarkup(icon)}</span>
      <span class="nav-text">${label}</span>
      ${page === 'saved' ? '<span class="count">0</span>' : ''}
    </a>`;

  const adminNavigation = appState.currentProfile?.is_admin
    ? `
      <div class="admin-nav-group" data-admin-nav>
        <p class="nav-label">Manage</p>
        <button class="nav-item" type="button" data-open-event-modal>
          <span class="nav-icon">${iconMarkup('plus')}</span>
          <span class="nav-text">Add event</span>
        </button>
        <a class="nav-item${activePage === 'admin-events' ? ' active' : ''}" data-page="admin-events" href="events.html">
          <span class="nav-icon">${iconMarkup('settings')}</span>
          <span class="nav-text">Event manager</span>
        </a>
      </div>`
    : '';

  return `
    <div class="sidebar-inner">
      <a class="brand" href="index.html" aria-label="WTM home">
        <span class="brand-mark">WTM</span>
        <span class="brand-copy">What's the move</span>
      </a>
      <div class="sidebar-location">
        <span class="sidebar-location-label">Your area</span>
        <span data-location-label>${escapeHtml(`${city}, ${state}`.toUpperCase())}</span>
      </div>
      <nav class="side-nav" aria-label="Main navigation">
        <p class="nav-label">Explore</p>
        ${navigation.map(navLink).join('')}
        <p class="nav-label nav-label-spaced">Your account</p>
        <a class="nav-item${activePage === 'profile' ? ' active' : ''}" data-page="profile" href="profile.html">
          <span class="nav-icon">${iconMarkup('user')}</span>
          <span class="nav-text">Profile</span>
        </a>
        ${adminNavigation}
      </nav>
      <div class="sidebar-bottom">
        <div class="weather-card">
          <span class="weather-icon" data-weather-icon>${iconMarkup('weather')}</span>
          <div>
            <strong data-weather-temp>--&deg;</strong>
            <small data-weather-location>Loading weather...</small>
          </div>
        </div>
        <a class="mini-profile" href="profile.html">
          <div class="avatar avatar-small" data-profile-avatar>WT</div>
          <div>
            <strong data-profile-name>${escapeHtml(displayName)}</strong>
            <small data-profile-handle>${escapeHtml(handle)}</small>
          </div>
          <span class="mini-profile-arrow">${iconMarkup('arrowRight')}</span>
        </a>
        ${appState.currentUser
          ? '<button class="sidebar-signout" type="button" data-sign-out>Sign out</button>'
          : '<a class="sidebar-signin" href="login.html">Sign in</a>'}
      </div>
    </div>`;
}

// Render the compact mobile header independently of the desktop sidebar.
export function mobileHeaderMarkup() {
  return `
    <a class="brand" href="index.html" aria-label="WTM home">
      <span class="brand-mark">WTM</span>
    </a>
    <button class="icon-button" type="button" aria-label="Open menu">${iconMarkup('menu')}</button>`;
}

// Render a full event card for the feed.
export function eventCard(event, featured = false) {
  const eventId = escapeHtml(event.id);
  const saved = appState.savedEventIds.has(String(event.id));
  const going = appState.attendanceEventIds.has(String(event.id));
  const category = String(event.category || 'EVENT');
  const description = escapeHtml(event.description || '');
  const imageUrl = safeExternalUrl(event.image_url);
  const imageUrlAttribute = imageUrl
    ? ` data-image-url="${escapeHtml(imageUrl)}"`
    : '';

  return `
    <article class="event-card${featured ? ' featured' : ''}" data-event-id="${eventId}" data-open-event>
      <div class="event-image ${themeClass(event)}"${imageUrlAttribute}>
        <span class="category">${escapeHtml(category)}</span>
        <button
          class="save-button ${saved ? 'saved-active' : ''}"
          type="button"
          data-event-id="${eventId}"
          aria-label="${saved ? 'Remove saved event' : 'Save event'}"
        >${saved ? '\u2665' : '\u2661'}</button>
      </div>
      <div class="event-body">
        <div class="event-meta">
          <span>${escapeHtml(formatEventSchedule(event))}</span>
          <span class="distance">${escapeHtml(formatEventPrice(event.price))}</span>
        </div>
        <h3>${escapeHtml(event.title)}</h3>
        <p>${escapeHtml(eventLocation(event))}</p>
        <small class="event-description">${description}</small>
        <button
          class="going-button ${going ? 'going-active' : ''}"
          type="button"
          data-attendance-id="${eventId}"
        >${going ? 'Going' : "I'm going"}</button>
      </div>
    </article>`;
}

// Render one row in the search results list.
export function searchResult(event) {
  const eventId = escapeHtml(event.id);
  const saved = appState.savedEventIds.has(String(event.id));
  const icon = event.category === 'MARKET'
    ? '\u273f'
    : event.category === 'NIGHTLIFE'
      ? '\u263b'
      : '\u2726';

  return `
    <div
      class="search-result"
      data-search="${escapeHtml(eventSearchText(event))}"
      data-event-id="${eventId}"
      data-open-event
    >
      <div class="result-icon ${themeClass(event)}">${icon}</div>
      <div>
        <span class="compact-type">
          ${escapeHtml(event.category)} \u00b7 ${escapeHtml(formatEventSchedule(event))}
        </span>
        <h3>${escapeHtml(event.title)}</h3>
        <p>${escapeHtml(eventLocation(event))}</p>
      </div>
      <button
        class="save-button plain ${saved ? 'saved-active' : ''}"
        type="button"
        data-event-id="${eventId}"
        aria-label="${saved ? 'Remove saved event' : 'Save event'}"
      >${saved ? '\u2665' : '\u2661'}</button>
    </div>`;
}

// Render the compact upcoming event used on the home page.
export function compactEvent(event) {
  const date = formatCompactDate(event.starts_at);
  return `
    <article class="compact-event" data-open-event data-event-id="${escapeHtml(event.id)}">
      <div class="compact-date">
        <strong>${date.day}</strong>
        <span>${date.month}<br />${date.weekday}</span>
      </div>
      <div>
        <span class="compact-type">${escapeHtml(event.category)}</span>
        <h3>${escapeHtml(event.title)}</h3>
        <p>${escapeHtml(formatEventSchedule(event))} \u00b7 ${escapeHtml(eventLocation(event))}</p>
      </div>
      <span class="compact-arrow" aria-hidden="true">${iconMarkup('arrowRight')}</span>
    </article>`;
}

// Render a saved event row.
export function savedEventRow(event) {
  const date = formatCompactDate(event.starts_at);
  return `
    <div class="saved-row" data-event-id="${escapeHtml(event.id)}" data-open-event>
      <div class="date-tile">
        <strong>${date.day}</strong>
        <span>${date.month}</span>
      </div>
      <div>
        <span class="compact-type">
          ${escapeHtml(event.category)} \u00b7 ${escapeHtml(formatEventSchedule(event))}
        </span>
        <h3>${escapeHtml(event.title)}</h3>
        <p>${escapeHtml(eventLocation(event))}</p>
      </div>
      <button
        class="save-button saved-active"
        type="button"
        data-event-id="${escapeHtml(event.id)}"
        aria-label="Remove saved event"
      >\u2665</button>
    </div>`;
}

// Render the mobile navigation menu when it is opened.
export function mobileMenuMarkup(activePage) {
  const items = [
    ['feed', 'index.html', 'For you', 'compass'],
    ['search', 'search.html', 'Search', 'search'],
    ['map', 'map.html', 'Map', 'map'],
    ['saved', 'saved.html', 'Saved', 'bookmark'],
    ['profile', 'profile.html', 'Profile', 'user']
  ];

  const links = items.map(([page, href, label, icon]) => `
    <a data-page="${page}" href="${href}"${page === activePage ? ' class="active"' : ''}>
      <span class="nav-icon">${iconMarkup(icon)}</span>
      <span>${label}</span>
    </a>`).join('');

  const adminLink = appState.currentProfile?.is_admin
    ? `
      <div class="mobile-menu-admin-group">
        <button class="mobile-menu-admin" type="button" data-open-event-modal>
          <span class="nav-icon">${iconMarkup('plus')}</span><span>Add event</span>
        </button>
        <a href="events.html"${activePage === 'admin-events' ? ' class="active"' : ''}>
          <span class="nav-icon">${iconMarkup('settings')}</span><span>Event manager</span>
        </a>
      </div>`
    : '';

  return `${links}${adminLink}`;
}

// Render one administrator-owned event in the event manager.
export function adminEventRow(event) {
  const imageUrl = safeExternalUrl(event.image_url);
  const imageAttribute = imageUrl ? ` data-image-url="${escapeHtml(imageUrl)}"` : '';

  return `
    <article class="admin-event-row" data-admin-event-id="${escapeHtml(event.id)}">
      <div class="admin-event-thumb ${themeClass(event)}"${imageAttribute}>
        <span>${escapeHtml(event.category)}</span>
      </div>
      <div class="admin-event-copy">
        <span class="compact-type">${escapeHtml(formatEventSchedule(event))}</span>
        <h3>${escapeHtml(event.title)}</h3>
        <p>${escapeHtml(eventLocation(event))}</p>
      </div>
      <div class="admin-event-actions">
        <button
          class="icon-control"
          type="button"
          data-edit-event="${escapeHtml(event.id)}"
          aria-label="Edit ${escapeHtml(event.title)}"
        >${iconMarkup('edit')}</button>
        <button
          class="icon-control danger"
          type="button"
          data-delete-event="${escapeHtml(event.id)}"
          aria-label="Delete ${escapeHtml(event.title)}"
        >${iconMarkup('trash')}</button>
      </div>
    </article>`;
}

// Render the administrator event-creation dialog.
export function eventModalMarkup() {
  const city = escapeHtml(appState.currentProfile?.city || 'Rexburg');
  const state = escapeHtml(appState.currentProfile?.state || 'ID');

  return `
    <div class="event-modal" id="event-modal" hidden aria-hidden="true">
      <div class="event-modal-backdrop" data-close-event-modal></div>
      <section
        class="event-modal-card"
        role="dialog"
        aria-modal="true"
        aria-labelledby="event-modal-title"
      >
        <div class="modal-heading">
          <div>
            <span class="eyebrow">ADMINISTRATION</span>
            <h2 id="event-modal-title" data-event-modal-title>Add an event</h2>
          </div>
          <button
            class="modal-close"
            type="button"
            data-close-event-modal
            aria-label="Close add event dialog"
          >&times;</button>
        </div>

        <form class="event-form" id="event-form">
          <div class="event-form-grid">
            <label class="form-field-wide">
              Title
              <input name="title" type="text" maxlength="160" required />
            </label>
            <label class="form-field-wide">
              Description
              <textarea name="description" rows="3" maxlength="2000"></textarea>
            </label>
            <label>
              Category
              <select name="category" required>
                <option value="">Select a category</option>
                <option value="MUSIC">Music</option>
                <option value="OUTDOORS">Outdoors</option>
                <option value="FOOD">Food</option>
                <option value="MARKET">Market</option>
                <option value="NIGHTLIFE">Nightlife</option>
                <option value="COMMUNITY">Community</option>
                <option value="OTHER">Other</option>
              </select>
            </label>
            <label>
              Schedule type
              <select name="schedule_type" data-schedule-type required>
                <option value="one_time">Does not repeat</option>
                <option value="ongoing">Ongoing / open hours</option>
                <option value="recurring">Recurring event</option>
              </select>
            </label>
            <label>
              Venue
              <input name="venue" type="text" maxlength="160" />
            </label>
            <label class="form-field-wide">
              Address
              <input name="address" type="text" maxlength="240" />
            </label>
            <label>
              City
              <input name="city" type="text" maxlength="80" value="${city}" required />
            </label>
            <label>
              State
              <input name="state" type="text" maxlength="30" value="${state}" required />
            </label>
            <label data-one-time-field>
              Starts at
              <input name="starts_at" type="datetime-local" required />
            </label>
            <label data-one-time-field>
              Ends at
              <input name="ends_at" type="datetime-local" />
            </label>
            <label data-schedule-field hidden>
              Available from
              <input name="availability_start" type="date" />
            </label>
            <label data-schedule-field hidden>
              Available through
              <input name="availability_end" type="date" />
            </label>
            <label data-schedule-field hidden>
              Opens at
              <input name="open_time" type="time" />
            </label>
            <label data-schedule-field hidden>
              Closes at
              <input name="close_time" type="time" />
            </label>
            <label data-recurring-field hidden>
              Repeats
              <select name="recurrence_frequency">
                <option value="week">Every week</option>
                <option value="month">Every month</option>
                <option value="year">Every year</option>
              </select>
            </label>
            <label data-monthly-yearly-field hidden>
              Day of month
              <input name="recurrence_day_of_month" type="number" min="1" max="31" />
            </label>
            <label data-yearly-field hidden>
              Month
              <input name="recurrence_month" type="number" min="1" max="12" />
            </label>
            <fieldset class="form-field-wide schedule-days" data-days-field hidden>
              <legend>Days of the week</legend>
              <div class="day-options">
                ${[['0', 'Sun'], ['1', 'Mon'], ['2', 'Tue'], ['3', 'Wed'], ['4', 'Thu'], ['5', 'Fri'], ['6', 'Sat']].map(([value, label]) => `
                  <label><input type="checkbox" name="recurrence_days" value="${value}" />${label}</label>`).join('')}
              </div>
            </fieldset>
            <label>
              Price
              <input name="price" type="number" min="0" step="0.01" value="0" required />
            </label>
            <label>
              Image theme
              <select name="image_theme" required>
                <option value="none">No theme (custom image)</option>
                <option value="sunset">Sunset</option>
                <option value="green">Green</option>
                <option value="orange">Orange</option>
                <option value="yellow">Yellow</option>
                <option value="purple">Purple</option>
                <option value="blue">Blue</option>
              </select>
            </label>
            <label class="form-field-wide">
              Image URL
              <input name="image_url" type="url" placeholder="https://..." />
            </label>
            <label>
              Latitude
              <input name="latitude" type="number" step="any" placeholder="Optional with address" />
            </label>
            <label>
              Longitude
              <input name="longitude" type="number" step="any" placeholder="Optional with address" />
            </label>
          </div>

          <p class="event-form-note">
            Created time is generated automatically by the database. Coordinates
            are required only when no physical address is provided. Ongoing and
            recurring events may leave availability dates blank to remain open-ended.
          </p>
          <p class="event-form-message" aria-live="polite"></p>
          <button class="auth-submit" data-event-submit type="submit">Create event</button>
        </form>
      </section>
    </div>`;
}

// Render the complete read-only event details dialog.
export function eventDetailsModalMarkup(event) {
  const price = Number(event.price || 0) > 0
    ? `$${Number(event.price).toFixed(2)}`
    : 'Free';
  const createdAt = event.created_at
    ? formatEventDate(event.created_at)
    : 'Not provided';
  const imageUrl = safeExternalUrl(event.image_url);
  const imageAttribute = imageUrl
    ? ` data-image-url="${escapeHtml(imageUrl)}"`
    : '';

  return `
    <div class="event-details-modal" id="event-details-modal" hidden aria-hidden="true">
      <div class="event-details-backdrop" data-close-event-details></div>
      <article
        class="event-details-card"
        role="dialog"
        aria-modal="true"
        aria-labelledby="event-details-title"
      >
        <button
          class="event-details-close"
          type="button"
          data-close-event-details
          aria-label="Close event details"
        >&times;</button>
        <div class="event-details-hero ${themeClass(event)}"${imageAttribute}>
          <span class="category">${escapeHtml(event.category)}</span>
        </div>
        <div class="event-details-body">
          <span class="eyebrow">EVENT DETAILS</span>
          <h2 id="event-details-title">${escapeHtml(event.title)}</h2>
          <p class="event-details-description">
            ${escapeHtml(event.description || 'No description provided.')}
          </p>

          <dl class="event-details-grid">
            <div>
              <dt>When</dt>
              <dd>${escapeHtml(formatEventSchedule(event))}</dd>
            </div>
            <div>
              <dt>Ends</dt>
              <dd>${event.ends_at ? escapeHtml(formatEventDate(event.ends_at)) : 'Not provided'}</dd>
            </div>
            <div>
              <dt>Venue</dt>
              <dd>${escapeHtml(event.venue || 'Not provided')}</dd>
            </div>
            <div>
              <dt>Address</dt>
              <dd>${escapeHtml(event.address || 'Not provided')}</dd>
            </div>
            <div>
              <dt>City</dt>
              <dd>${escapeHtml(event.city || 'Not provided')}</dd>
            </div>
            <div>
              <dt>State</dt>
              <dd>${escapeHtml(event.state || 'Not provided')}</dd>
            </div>
            <div>
              <dt>Price</dt>
              <dd>${escapeHtml(price)}</dd>
            </div>
            <div>
              <dt>Created</dt>
              <dd>${escapeHtml(createdAt)}</dd>
            </div>
          </dl>
        </div>
      </article>
    </div>`;
}
