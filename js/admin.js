// Administrator-only event creation dialog and form submission.

import {
  createEvent,
  deleteEvent,
  loadEvents,
  loadManagedEvents,
  updateEvent
} from './data.js';
import { appState } from './state.js';
import { eventModalMarkup } from './templates.js';
import { renderAdminEvents, renderFeed, renderSaved, renderSearch } from './render.js';
import { renderMap } from './map.js';

// Refresh the appropriate event set after an administrator mutation.
async function reloadEventsForCurrentPage() {
  return appState.pageName === 'admin-events'
    ? loadManagedEvents()
    : loadEvents();
}

// Convert a local datetime input into a timestamp accepted by timestamptz.
function toIsoTimestamp(value) {
  if (!value) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
}

// Convert optional coordinate input into a nullable number.
function toNullableNumber(value) {
  if (value === '') return null;
  const number = Number(value);
  return Number.isFinite(number) ? number : null;
}

// Convert a database timestamp into the local datetime input format.
function toLocalDateTimeInput(value) {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  const localDate = new Date(date.getTime() - date.getTimezoneOffset() * 60000);
  return localDate.toISOString().slice(0, 16);
}

// Build the database payload while leaving created_at to its database default.
function eventPayloadFromForm(form) {
  const startsAt = toIsoTimestamp(form.elements.starts_at.value);
  const endsAt = toIsoTimestamp(form.elements.ends_at.value);
  const address = form.elements.address.value.trim();
  const latitude = toNullableNumber(form.elements.latitude.value);
  const longitude = toNullableNumber(form.elements.longitude.value);
  const price = Number(form.elements.price.value || 0);

  if (!startsAt) throw new Error('Enter a valid start time.');
  if (endsAt && new Date(endsAt) < new Date(startsAt)) {
    throw new Error('The end time must be after the start time.');
  }
  if (!address && (latitude === null || longitude === null)) {
    throw new Error('Add an address or provide both latitude and longitude.');
  }
  if (!Number.isFinite(price) || price < 0) {
    throw new Error('Price must be zero or greater.');
  }

  return {
    title: form.elements.title.value.trim(),
    description: form.elements.description.value.trim() || null,
    category: form.elements.category.value,
    venue: form.elements.venue.value.trim() || null,
    address: address || null,
    city: form.elements.city.value.trim(),
    state: form.elements.state.value.trim().toUpperCase(),
    starts_at: startsAt,
    ends_at: endsAt,
    price,
    image_url: form.elements.image_url.value.trim() || null,
    latitude,
    longitude,
    image_theme: form.elements.image_theme.value
  };
}

// Close the modal and restore the page scroll state.
function closeEventModal() {
  const modal = document.querySelector('#event-modal');
  if (!modal) return;
  modal.hidden = true;
  modal.setAttribute('aria-hidden', 'true');
  document.body.classList.remove('modal-open');
}

// Open the modal for an authenticated administrator.
function openEventModal(event = null) {
  if (!appState.currentProfile?.is_admin) return;

  const modal = document.querySelector('#event-modal');
  const form = document.querySelector('#event-form');
  if (!modal || !form) return;

  form.reset();
  modal.dataset.eventId = event ? String(event.id) : '';
  modal.querySelector('[data-event-modal-title]').textContent = event ? 'Edit event' : 'Add an event';
  modal.querySelector('[data-event-submit]').textContent = event ? 'Save changes' : 'Create event';
  form.elements.city.value = event?.city || appState.currentProfile.city || 'Rexburg';
  form.elements.state.value = event?.state || appState.currentProfile.state || 'ID';
  form.elements.price.value = event?.price ?? '0';
  form.elements.image_theme.value = event?.image_theme || 'sunset';
  if (event) {
    form.elements.title.value = event.title || '';
    form.elements.description.value = event.description || '';
    form.elements.category.value = event.category || '';
    form.elements.venue.value = event.venue || '';
    form.elements.address.value = event.address || '';
    form.elements.starts_at.value = toLocalDateTimeInput(event.starts_at);
    form.elements.ends_at.value = toLocalDateTimeInput(event.ends_at);
    form.elements.image_url.value = event.image_url || '';
    form.elements.latitude.value = event.latitude ?? '';
    form.elements.longitude.value = event.longitude ?? '';
  }
  form.querySelector('.event-form-message').textContent = '';
  modal.hidden = false;
  modal.setAttribute('aria-hidden', 'false');
  document.body.classList.add('modal-open');
  form.elements.title.focus();
}

// Submit the event and refresh every page region that can display it.
async function handleEventSubmit(form) {
  const message = form.querySelector('.event-form-message');
  const submitButton = form.querySelector('[type="submit"]');
  const modal = document.querySelector('#event-modal');
  const eventId = modal?.dataset.eventId;
  message.textContent = eventId ? 'Saving changes...' : 'Creating event...';
  submitButton.disabled = true;

  try {
    const payload = eventPayloadFromForm(form);
    const result = eventId
      ? await updateEvent(eventId, payload)
      : await createEvent(payload);
    if (result.error) {
      message.textContent = result.error.message;
      return;
    }

    appState.events = await reloadEventsForCurrentPage();
    renderFeed();
    renderSearch();
    renderSaved();
    renderAdminEvents();
    renderMap();
    closeEventModal();
  } catch (error) {
    message.textContent = error.message || 'Unable to create event.';
  } finally {
    submitButton.disabled = false;
  }
}

// Delete one event owned by the current administrator.
async function handleEventDelete(eventId) {
  const event = appState.events.find(item => String(item.id) === String(eventId));
  if (!event || !window.confirm(`Delete “${event.title}”?`)) return;

  const result = await deleteEvent(eventId);
  if (result.error) {
    window.alert(result.error.message);
    return;
  }

  appState.events = await reloadEventsForCurrentPage();
  renderFeed();
  renderSearch();
  renderSaved();
  renderAdminEvents();
  renderMap();
}

// Initialize the admin link and event dialog only for administrators.
export function initAdminTools() {
  const adminButton = document.querySelector('[data-admin-nav]');
  if (!appState.currentProfile?.is_admin || !adminButton) return;

  if (!document.querySelector('#event-modal')) {
    document.body.insertAdjacentHTML('beforeend', eventModalMarkup());
  }

  document.addEventListener('click', event => {
    if (event.target.closest('[data-open-event-modal]')) {
      event.preventDefault();
      openEventModal();
      return;
    }
    if (event.target.closest('[data-close-event-modal]')) {
      event.preventDefault();
      closeEventModal();
      return;
    }
    const editButton = event.target.closest('[data-edit-event]');
    if (editButton) {
      const selectedEvent = appState.events.find(item => (
        String(item.id) === String(editButton.dataset.editEvent)
      ));
      openEventModal(selectedEvent);
      return;
    }
    const deleteButton = event.target.closest('[data-delete-event]');
    if (deleteButton) {
      handleEventDelete(deleteButton.dataset.deleteEvent);
    }
  });

  document.querySelector('#event-form')?.addEventListener('submit', event => {
    event.preventDefault();
    handleEventSubmit(event.currentTarget);
  });

  document.addEventListener('keydown', event => {
    if (event.key === 'Escape') closeEventModal();
  });
}
