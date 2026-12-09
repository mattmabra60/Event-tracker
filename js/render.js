// DOM rendering for shared chrome and page-specific content.

import { appState } from './state.js';
import {
  adminEventRow,
  compactEvent,
  eventCard,
  mobileHeaderMarkup,
  savedEventRow,
  searchResult,
  sidebarMarkup
} from './templates.js';
import {
  eventSearchText,
  eventHasFutureOccurrence,
  eventOccursOnDate,
  firstNameForDisplay,
  formatEventDate,
  formatMemberDate,
  getProfileName,
  initialsFor,
  safeExternalUrl
} from './utils.js';

// Render the shared navigation and mobile header before page-specific content.
export function renderSharedShell() {
  const sidebar = document.querySelector('[data-sidebar]');
  if (sidebar) sidebar.innerHTML = sidebarMarkup(appState.pageName);

  const mobileHeader = document.querySelector('[data-mobile-header]');
  if (mobileHeader) mobileHeader.innerHTML = mobileHeaderMarkup();
}

// Render current weather into every sidebar instance on the page.
export function renderWeather(weather = appState.weather) {
  if (weather?.temperature !== undefined && weather?.temperature !== null) {
    document.querySelectorAll('[data-weather-temp]').forEach(element => {
      element.textContent = `${Math.round(weather.temperature)}\u00b0`;
    });
  }

  document.querySelectorAll('[data-weather-location]').forEach(element => {
    element.textContent = appState.currentLocation.name;
  });

  if (weather?.condition) {
    document.querySelectorAll('[data-weather-icon]').forEach(element => {
      element.textContent = weather.condition.icon;
      element.title = weather.condition.label;
    });
  }
}

// Apply a profile image or initials to avatar elements.
function renderAvatars(profileName, avatarUrl) {
  const initials = initialsFor(profileName);
  const safeUrl = avatarUrl ? avatarUrl.replace(/["\\)]/g, '') : '';

  document.querySelectorAll('[data-profile-avatar]').forEach(element => {
    element.textContent = safeUrl ? '' : initials;
    element.style.backgroundImage = safeUrl ? `url("${safeUrl}")` : '';
    element.style.backgroundSize = safeUrl ? 'cover' : '';
    element.style.backgroundPosition = safeUrl ? 'center' : '';
  });
}

// Apply optional event images while preserving theme backgrounds as fallbacks.
function renderEventImages() {
  document.querySelectorAll('[data-image-url]').forEach(element => {
    const imageUrl = safeExternalUrl(element.dataset.imageUrl);
    if (!imageUrl) return;
    element.style.backgroundImage = `url("${imageUrl}")`;
    element.style.backgroundSize = 'cover';
    element.style.backgroundPosition = 'center';
  });
}

// Update the profile and location information repeated in the shared shell.
export function updateProfileChrome() {
  const fullName = getProfileName(appState.currentProfile, appState.currentUser);
  const displayName = appState.currentUser ? firstNameForDisplay(fullName) : 'Sign in to WTM';
  const handle = appState.currentProfile?.username
    ? `@${appState.currentProfile.username}`
    : '@your_handle';
  const city = appState.currentProfile?.city || 'Rexburg';
  const state = appState.currentProfile?.state || 'ID';

  document.querySelectorAll('[data-profile-name]').forEach(element => {
    element.textContent = displayName;
  });
  document.querySelectorAll('[data-profile-handle]').forEach(element => {
    element.textContent = handle;
  });
  document.querySelectorAll('[data-location-label]').forEach(element => {
    element.textContent = `${city}, ${state}`.toUpperCase();
  });

  const heroCity = document.querySelector('#hero-city');
  if (heroCity) heroCity.textContent = city;

  renderAvatars(fullName, appState.currentProfile?.avatar_url);
}

// Update active navigation, saved count, and the signed-out account action.
export function updateNavigation() {
  document.querySelectorAll('.nav-item[data-page]').forEach(item => {
    item.classList.toggle('active', item.dataset.page === appState.pageName);
  });

  document.querySelectorAll('.count').forEach(count => {
    count.textContent = String(appState.savedEventIds.size);
  });

  updateProfileChrome();
}

// Render the feed hero, featured cards, and upcoming event.
export function renderFeed() {
  const now = Date.now();
  const feedEvents = [...appState.events].sort((first, second) => {
    const firstDate = new Date(first.starts_at).getTime();
    const secondDate = new Date(second.starts_at).getTime();
    const firstIsUpcoming = eventHasFutureOccurrence(first, new Date(now));
    const secondIsUpcoming = eventHasFutureOccurrence(second, new Date(now));

    if (firstIsUpcoming !== secondIsUpcoming) return firstIsUpcoming ? -1 : 1;
    return firstDate - secondDate;
  });
  const nextEvent = feedEvents.find(event => eventHasFutureOccurrence(event, new Date(now)));

  const heroTime = document.querySelector('#hero-time');
  if (heroTime) {
    heroTime.textContent = nextEvent
      ? `NEXT UP \u00b7 ${formatEventDate(nextEvent.starts_at).toUpperCase()}`
      : 'EVENTS NEAR YOU';
  }

  const grid = document.querySelector('#event-grid');
  if (grid) {
    grid.innerHTML = feedEvents.length
      ? feedEvents.slice(0, 8).map((event, index) => eventCard(event, index === 0)).join('')
      : '<div class="empty-state">No events are available right now.</div>';
    renderEventImages();
  }

  const compact = document.querySelector('#compact-events');
  if (!compact) return;

  const upcomingEvents = feedEvents
    .filter(event => eventHasFutureOccurrence(event, new Date(now)))
    .slice(0, 3);
  if (upcomingEvents.length) {
    compact.removeAttribute('data-event-id');
    compact.innerHTML = upcomingEvents.map(compactEvent).join('');
  } else {
    compact.removeAttribute('data-event-id');
    compact.innerHTML = '<div class="empty-state">No upcoming events are available.</div>';
  }
}

// Render searchable results and apply the current search state.
export function renderSearch() {
  const list = document.querySelector('#search-list');
  if (list) list.innerHTML = appState.events.map(searchResult).join('');

  const count = document.querySelector('#search-count');
  if (count) count.textContent = `${appState.events.length} events`;
  applySearchFilters();
}

// Render saved events or the appropriate signed-out/empty state.
export function renderSaved() {
  const list = document.querySelector('#saved-list');
  if (!list) return;

  if (!appState.currentUser) {
    list.innerHTML = '<div class="empty-state">Sign in to keep your favorite events in one place.<br /><a href="login.html">Go to sign in \u2192</a></div>';
    return;
  }

  const savedEvents = appState.events.filter(event => appState.savedEventIds.has(String(event.id)));
  list.innerHTML = savedEvents.length
    ? savedEvents.map(savedEventRow).join('')
    : '<div class="empty-state">Nothing saved yet. Explore the map and find your next move.</div>';
}

// Render account details for both signed-in and signed-out states.
export function renderProfile() {
  const name = document.querySelector('#profile-name');
  if (!name) return;

  const location = document.querySelector('#profile-location');
  const savedCount = document.querySelector('#profile-saved-count');
  const goingCount = document.querySelector('#profile-going-count');
  const memberSince = document.querySelector('#profile-member-since');
  const signOut = document.querySelector('.profile-signout');
  const settingsName = document.querySelector('#account-display-name');
  const settingsHandle = document.querySelector('#account-handle');
  const settingsEmail = document.querySelector('#account-email');
  const settingsLocation = document.querySelector('#account-location');
  const settingsAvatar = document.querySelector('#account-avatar-status');

  if (signOut) signOut.hidden = !appState.currentUser;

  if (!appState.currentUser) {
    name.textContent = 'Your profile';
    if (location) location.textContent = 'Sign in to personalize your profile';
    if (savedCount) savedCount.textContent = '0';
    if (goingCount) goingCount.textContent = '0';
    if (memberSince) memberSince.textContent = 'Not available';
    if (settingsName) settingsName.textContent = 'Not set';
    if (settingsHandle) settingsHandle.textContent = '@your_handle';
    if (settingsEmail) settingsEmail.textContent = 'Sign in required';
    if (settingsLocation) settingsLocation.textContent = 'Rexburg, ID';
    if (settingsAvatar) settingsAvatar.textContent = 'Initials';
    return;
  }

  const fullName = getProfileName(appState.currentProfile, appState.currentUser);
  const username = appState.currentProfile?.username;
  const city = appState.currentProfile?.city || 'Rexburg';
  const state = appState.currentProfile?.state || 'ID';

  name.textContent = firstNameForDisplay(fullName);
  if (location) location.textContent = `${username ? `@${username} \u00b7 ` : ''}${city}, ${state}`;
  if (savedCount) savedCount.textContent = String(appState.savedEventIds.size);
  if (goingCount) goingCount.textContent = String(appState.attendanceEventIds.size);
  if (memberSince) memberSince.textContent = formatMemberDate(appState.currentProfile?.created_at);
  if (settingsName) settingsName.textContent = fullName;
  if (settingsHandle) settingsHandle.textContent = username ? `@${username}` : '@your_handle';
  if (settingsEmail) settingsEmail.textContent = appState.currentUser.email || 'Email unavailable';
  if (settingsLocation) settingsLocation.textContent = `${city}, ${state}`;
  if (settingsAvatar) settingsAvatar.textContent = appState.currentProfile?.avatar_url
    ? 'Custom image'
    : `${initialsFor(fullName)} initials`;
}

// Render only events owned by the signed-in administrator.
export function renderAdminEvents() {
  const list = document.querySelector('#admin-event-list');
  if (!list) return;

  document.querySelectorAll('[data-admin-only]').forEach(element => {
    element.hidden = !appState.currentProfile?.is_admin;
  });

  if (!appState.currentProfile?.is_admin || !appState.currentUser) {
    list.innerHTML = '<div class="empty-state">Administrator access is required to manage events.</div>';
    return;
  }

  const ownedEvents = appState.events.filter(event => (
    event.created_by && String(event.created_by) === String(appState.currentUser.id)
  ));

  list.innerHTML = ownedEvents.length
    ? ownedEvents.map(adminEventRow).join('')
    : '<div class="empty-state">You have not created any events yet. Use Add event to publish your first one.</div>';
  renderEventImages();
}

// Return whether an event occurs today and still has a current/future occurrence.
function isTonight(event, now) {
  return eventHasFutureOccurrence(event, now) && eventOccursOnDate(event, now);
}

// Return whether an event falls during the current Monday-through-Sunday week.
function isThisWeek(event, now) {
  if (!eventHasFutureOccurrence(event, now)) return false;
  const weekStart = new Date(now);
  weekStart.setHours(0, 0, 0, 0);
  weekStart.setDate(weekStart.getDate() - ((weekStart.getDay() + 6) % 7));

  const weekEnd = new Date(weekStart);
  weekEnd.setDate(weekEnd.getDate() + 7);
  for (const date = new Date(weekStart); date < weekEnd; date.setDate(date.getDate() + 1)) {
    if (eventOccursOnDate(event, new Date(date))) return true;
  }
  return false;
}

// Filter search rows by query and the selected event chip.
export function applySearchFilters() {
  const results = document.querySelectorAll('.search-result');
  const list = document.querySelector('#search-list');
  if (!results.length) return;

  const now = new Date();
  let visibleCount = 0;

  results.forEach(result => {
    const event = appState.events.find(item => String(item.id) === result.dataset.eventId);
    const matchesQuery = !appState.activeSearchQuery
      || (event && eventSearchText(event).includes(appState.activeSearchQuery));
    const matchesFilter = appState.activeSearchFilter === 'all'
      || (event && appState.activeSearchFilter === 'tonight' && isTonight(event, now))
      || (event && appState.activeSearchFilter === 'week' && isThisWeek(event, now))
      || (appState.activeSearchFilter === 'free' && Number(event?.price || 0) === 0);

    result.hidden = !(matchesQuery && matchesFilter);
    if (!result.hidden) visibleCount += 1;
  });

  const count = document.querySelector('#search-count');
  if (count) count.textContent = `${visibleCount} ${visibleCount === 1 ? 'event' : 'events'}`;

  if (list) {
    let empty = list.querySelector('[data-search-empty]');
    if (!empty) {
      empty = document.createElement('div');
      empty.className = 'empty-state';
      empty.dataset.searchEmpty = 'true';
      list.appendChild(empty);
    }
    empty.textContent = appState.activeSearchQuery
      ? 'No events match your search and filter.'
      : 'No events match this filter right now.';
    empty.hidden = visibleCount > 0;
  }
}
