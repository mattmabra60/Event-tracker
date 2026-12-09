// User interaction handlers shared by the authenticated app pages.

import {
  loadEvents,
  loadWeather,
  signOut,
  toggleAttendanceEvent,
  toggleSavedEvent,
  updateProfile
} from './data.js';
import { appState } from './state.js';
import { mobileMenuMarkup } from './templates.js';
import {
  applySearchFilters,
  renderFeed,
  renderProfile,
  renderSaved,
  renderSearch,
  renderWeather,
  updateNavigation,
  updateProfileChrome
} from './render.js';
import { renderMap } from './map.js';
import { openEventDetails } from './event-details.js';
import { getCurrentPagePath, normalizeUsername } from './utils.js';

let carouselAnimationFrame = null;

// Open or close the mobile navigation menu.
function toggleMobileMenu() {
  const header = document.querySelector('.mobile-header');
  if (!header) return;

  let menu = header.querySelector('.mobile-menu');
  if (!menu) {
    menu = document.createElement('nav');
    menu.className = 'mobile-menu';
    menu.setAttribute('aria-label', 'Mobile navigation');
    menu.innerHTML = mobileMenuMarkup(appState.pageName);
    header.appendChild(menu);
  }

  menu.classList.toggle('is-open');
}

// Move the homepage carousel by exactly one card as a single smooth scroll.
function scrollEventCarousel(direction) {
  const grid = document.querySelector('#event-grid');
  const firstCard = grid?.querySelector('.event-card');
  if (!grid || !firstCard || carouselAnimationFrame) return;

  const styles = window.getComputedStyle(grid);
  const gap = Number.parseFloat(styles.columnGap || styles.gap) || 0;
  const step = firstCard.getBoundingClientRect().width + gap;
  const maxScroll = Math.max(0, grid.scrollWidth - grid.clientWidth);
  const currentPosition = grid.scrollLeft;
  const nextPosition = Math.min(
    maxScroll,
    Math.max(0, currentPosition + direction * step)
  );
  if (Math.abs(nextPosition - currentPosition) < 1) return;

  const startPosition = currentPosition;
  const startTime = performance.now();
  const duration = 480;
  grid.classList.add('is-scrolling');

  const animate = timestamp => {
    const progress = Math.min(1, (timestamp - startTime) / duration);
    const easedProgress = 1 - Math.pow(1 - progress, 3);
    grid.scrollLeft = startPosition + (nextPosition - startPosition) * easedProgress;

    if (progress < 1) {
      carouselAnimationFrame = window.requestAnimationFrame(animate);
      return;
    }

    grid.scrollLeft = nextPosition;
    grid.classList.remove('is-scrolling');
    carouselAnimationFrame = null;
  };

  carouselAnimationFrame = window.requestAnimationFrame(animate);
}

// Redirect signed-out users to auth with the current page as the return path.
function redirectToLogin() {
  window.location.href = `login.html?returnTo=${encodeURIComponent(getCurrentPagePath())}`;
}

// Open the profile editor and populate it from the current profile.
function openProfileEditor() {
  const modal = document.querySelector('#profile-modal');
  const form = document.querySelector('#profile-form');
  if (!modal || !form || !appState.currentUser) {
    if (!appState.currentUser) redirectToLogin();
    return;
  }

  form.elements.display_name.value = appState.currentProfile?.display_name
    || appState.currentUser.user_metadata?.display_name
    || '';
  form.elements.username.value = appState.currentProfile?.username || '';
  form.elements.avatar_url.value = appState.currentProfile?.avatar_url || '';
  form.elements.city.value = appState.currentProfile?.city || 'Rexburg';
  form.elements.state.value = appState.currentProfile?.state || 'ID';
  form.querySelector('.profile-form-message').textContent = '';
  modal.hidden = false;
  form.elements.display_name.focus();
}

// Close the profile editor modal.
function closeProfileEditor() {
  const modal = document.querySelector('#profile-modal');
  if (modal) modal.hidden = true;
}

// Build the profile payload from the editor form.
function profileUpdatesFromForm(form) {
  const displayName = form.elements.display_name.value.trim();
  return {
    display_name: displayName,
    username: normalizeUsername(form.elements.username.value, displayName),
    avatar_url: form.elements.avatar_url.value.trim() || null,
    city: form.elements.city.value.trim() || 'Rexburg',
    state: form.elements.state.value.trim().toUpperCase() || 'ID'
  };
}

// Save profile edits and refresh all dependent UI.
async function handleProfileSubmit(form) {
  const message = form.querySelector('.profile-form-message');
  message.textContent = 'Saving...';
  const result = await updateProfile(profileUpdatesFromForm(form));

  if (result.error) {
    message.textContent = result.error.code === '23505'
      ? 'That handle is already taken.'
      : result.error.message;
    return;
  }

  appState.currentProfile = result.data;
  // Reload the location-scoped event set so stale events from the previous
  // city cannot remain visible on the feed, search page, saved page, or map.
  appState.events = await loadEvents();
  updateProfileChrome();
  updateNavigation();
  renderProfile();
  renderWeather(await loadWeather());
  renderFeed();
  renderSearch();
  renderSaved();
  renderMap();
  closeProfileEditor();
}

// Handle save and attendance buttons rendered dynamically in page content.
async function handleDocumentClick(event) {
  const saveButton = event.target.closest('.save-button[data-event-id]');
  if (saveButton) {
    event.preventDefault();
    const result = await toggleSavedEvent(saveButton.dataset.eventId);
    if (result.status === 'authentication-required') redirectToLogin();
    if (result.status === 'error') console.error('Unable to update saved event:', result.error.message);
    if (result.status === 'updated') {
      renderFeed();
      renderSearch();
      renderSaved();
      updateNavigation();
    }
    return;
  }

  const goingButton = event.target.closest('.going-button[data-attendance-id]');
  if (goingButton) {
    event.preventDefault();
    const result = await toggleAttendanceEvent(goingButton.dataset.attendanceId);
    if (result.status === 'authentication-required') redirectToLogin();
    if (result.status === 'error') console.error('Unable to update attendance:', result.error.message);
    if (result.status === 'updated') renderFeed();
    return;
  }

  if (event.target.closest('[data-sign-out]')) {
    await signOut();
    window.location.href = 'index.html';
    return;
  }

  if (event.target.closest('.icon-button')) {
    toggleMobileMenu();
    return;
  }

  if (event.target.closest('[data-edit-profile]')) {
    event.preventDefault();
    openProfileEditor();
    return;
  }

  if (event.target.closest('[data-close-profile]')) {
    event.preventDefault();
    closeProfileEditor();
    return;
  }

  if (event.target.closest('.map-popup-action')) {
    openEventDetails(event.target.closest('.map-popup-action').dataset.eventId);
    return;
  }

  const mapEventButton = event.target.closest('[data-map-event]');
  if (mapEventButton) {
    openEventDetails(mapEventButton.dataset.mapEvent);
    return;
  }

  const openableEvent = event.target.closest('[data-open-event][data-event-id]');
  if (openableEvent && !event.target.closest('button, a')) {
    openEventDetails(openableEvent.dataset.eventId);
    return;
  }

  const compactEvent = event.target.closest('#compact-events[data-event-id]');
  if (compactEvent && !event.target.closest('a, button')) {
    openEventDetails(compactEvent.dataset.eventId);
  }
}

// Register search controls, modal controls, and delegated content actions.
export function wireInteractions() {
  document.addEventListener('click', handleDocumentClick);

  document.querySelector('[data-carousel-prev]')?.addEventListener('click', () => {
    scrollEventCarousel(-1);
  });

  document.querySelector('[data-carousel-next]')?.addEventListener('click', () => {
    scrollEventCarousel(1);
  });

  document.querySelector('#event-search')?.addEventListener('input', event => {
    appState.activeSearchQuery = event.target.value.trim().toLowerCase();
    applySearchFilters();
  });

  document.querySelectorAll('.chip').forEach(chip => {
    chip.addEventListener('click', () => {
      document.querySelectorAll('.chip').forEach(item => item.classList.remove('active'));
      chip.classList.add('active');
      appState.activeSearchFilter = chip.dataset.searchFilter || 'all';
      applySearchFilters();
    });
  });

  document.querySelector('#profile-form')?.addEventListener('submit', async event => {
    event.preventDefault();
    try {
      await handleProfileSubmit(event.currentTarget);
    } catch (error) {
      event.currentTarget.querySelector('.profile-form-message').textContent = error.message;
    }
  });

  document.addEventListener('keydown', event => {
    if (event.key !== 'Escape') return;
    closeProfileEditor();
    document.querySelector('.mobile-menu')?.classList.remove('is-open');
  });

  document.addEventListener('click', event => {
    const header = document.querySelector('.mobile-header');
    if (header && !header.contains(event.target)) {
      header.querySelector('.mobile-menu')?.classList.remove('is-open');
    }
  });
}
