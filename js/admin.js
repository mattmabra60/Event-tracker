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

const MODAL_EXIT_DURATION = 360;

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

function toIsoFromDateAndTime(date, time = '00:00') {
  if (!date) return null;
  return toIsoTimestamp(`${date}T${time || '00:00'}`);
}

function updateScheduleFields(form) {
  const type = form.elements.schedule_type.value;
  const recurring = type === 'recurring';
  const scheduled = type !== 'one_time';
  form.querySelectorAll('[data-one-time-field]').forEach(field => {
    field.hidden = scheduled;
    field.querySelectorAll('input').forEach(input => { input.required = !scheduled && input.name === 'starts_at'; });
  });
  form.querySelectorAll('[data-schedule-field]').forEach(field => { field.hidden = !scheduled; });
  form.querySelectorAll('[data-recurring-field]').forEach(field => { field.hidden = !recurring; });
  form.querySelectorAll('[data-days-field]').forEach(field => {
    field.hidden = !(recurring && form.elements.recurrence_frequency.value === 'week')
      && !(type === 'ongoing');
  });
  form.querySelectorAll('[data-monthly-yearly-field]').forEach(field => {
    field.hidden = !(recurring && ['month', 'year'].includes(form.elements.recurrence_frequency.value));
  });
  form.querySelectorAll('[data-yearly-field]').forEach(field => {
    field.hidden = !(recurring && form.elements.recurrence_frequency.value === 'year');
  });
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
  const scheduleType = form.elements.schedule_type.value;
  const availabilityStart = form.elements.availability_start.value || null;
  const availabilityEnd = form.elements.availability_end.value || null;
  const openTime = form.elements.open_time.value || null;
  const closeTime = form.elements.close_time.value || null;
  const recurrenceFrequency = scheduleType === 'recurring'
    ? form.elements.recurrence_frequency.value
    : null;
  const recurrenceDays = [...form.querySelectorAll('input[name="recurrence_days"]:checked')]
    .map(input => Number(input.value));
  const recurrenceDayOfMonth = scheduleType === 'recurring' && ['month', 'year'].includes(recurrenceFrequency)
    ? Number(form.elements.recurrence_day_of_month.value || 0) || null
    : null;
  const recurrenceMonth = scheduleType === 'recurring' && recurrenceFrequency === 'year'
    ? Number(form.elements.recurrence_month.value || 0) || null
    : null;
  const startsAt = scheduleType === 'one_time'
    ? toIsoTimestamp(form.elements.starts_at.value)
    : toIsoFromDateAndTime(availabilityStart, openTime) || new Date().toISOString();
  const endsAt = scheduleType === 'one_time'
    ? toIsoTimestamp(form.elements.ends_at.value)
    : availabilityEnd
      ? toIsoFromDateAndTime(availabilityEnd, closeTime || '23:59')
      : null;
  const address = form.elements.address.value.trim();
  const latitude = toNullableNumber(form.elements.latitude.value);
  const longitude = toNullableNumber(form.elements.longitude.value);
  const price = Number(form.elements.price.value || 0);

  if (!startsAt) throw new Error('Enter a valid start time.');
  if (availabilityEnd && availabilityStart && availabilityEnd < availabilityStart) {
    throw new Error('The availability end date must be after the start date.');
  }
  if (scheduleType === 'recurring' && recurrenceFrequency === 'week' && !recurrenceDays.length) {
    throw new Error('Select at least one recurring day.');
  }
  if (scheduleType === 'recurring' && ['month', 'year'].includes(recurrenceFrequency)
    && (!recurrenceDayOfMonth || recurrenceDayOfMonth > 31)) {
    throw new Error('Enter a valid day of the month.');
  }
  if (scheduleType === 'recurring' && recurrenceFrequency === 'year'
    && (!recurrenceMonth || recurrenceMonth > 12)) {
    throw new Error('Enter a valid month.');
  }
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
    schedule_type: scheduleType,
    recurrence_frequency: recurrenceFrequency,
    recurrence_days: recurrenceDays,
    recurrence_day_of_month: recurrenceDayOfMonth,
    recurrence_month: recurrenceMonth,
    availability_start: scheduleType === 'one_time' ? null : availabilityStart,
    availability_end: scheduleType === 'one_time' ? null : availabilityEnd,
    open_time: scheduleType === 'one_time' ? null : openTime,
    close_time: scheduleType === 'one_time' ? null : closeTime,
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
  if (!modal || modal.hidden || modal.classList.contains('is-closing')) return;

  modal.classList.add('is-closing');
  modal.closeTimer = window.setTimeout(() => {
    modal.hidden = true;
    modal.setAttribute('aria-hidden', 'true');
    modal.classList.remove('is-closing');
    document.body.classList.remove('modal-open');
    modal.closeTimer = null;
  }, MODAL_EXIT_DURATION);
}

// Open the modal for an authenticated administrator.
function openEventModal(event = null) {
  if (!appState.currentProfile?.is_admin) return;

  const modal = document.querySelector('#event-modal');
  const form = document.querySelector('#event-form');
  if (!modal || !form) return;

  if (modal.closeTimer) window.clearTimeout(modal.closeTimer);
  modal.closeTimer = null;
  modal.classList.remove('is-closing');

  form.reset();
  modal.dataset.eventId = event ? String(event.id) : '';
  modal.querySelector('[data-event-modal-title]').textContent = event ? 'Edit event' : 'Add an event';
  modal.querySelector('[data-event-submit]').textContent = event ? 'Save changes' : 'Create event';
  form.elements.city.value = event?.city || appState.currentProfile.city || 'Rexburg';
  form.elements.state.value = event?.state || appState.currentProfile.state || 'ID';
  form.elements.price.value = event?.price ?? '0';
  form.elements.image_theme.value = event?.image_theme || 'none';
  form.elements.schedule_type.value = event?.schedule_type || 'one_time';
  form.elements.availability_start.value = event?.availability_start || '';
  form.elements.availability_end.value = event?.availability_end || '';
  form.elements.open_time.value = event?.open_time?.slice(0, 5) || '';
  form.elements.close_time.value = event?.close_time?.slice(0, 5) || '';
  form.elements.recurrence_frequency.value = event?.recurrence_frequency || 'week';
  form.elements.recurrence_day_of_month.value = event?.recurrence_day_of_month || '';
  form.elements.recurrence_month.value = event?.recurrence_month || '';
  form.querySelectorAll('input[name="recurrence_days"]').forEach(input => {
    input.checked = (event?.recurrence_days || []).map(Number).includes(Number(input.value));
  });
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
  updateScheduleFields(form);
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

  document.querySelector('#event-form [data-schedule-type]')?.addEventListener('change', event => {
    updateScheduleFields(event.currentTarget.form);
  });
  document.querySelector('#event-form [name="recurrence_frequency"]')?.addEventListener('change', event => {
    updateScheduleFields(event.currentTarget.form);
  });

  document.addEventListener('keydown', event => {
    if (event.key === 'Escape') closeEventModal();
  });
}
