// Event details modal shared by cards, saved events, and the map.

import { appState } from './state.js';
import { eventDetailsModalMarkup } from './templates.js';
import { safeExternalUrl } from './utils.js';

const MODAL_EXIT_DURATION = 360;

// Close the event details dialog and restore page interaction.
export function closeEventDetails() {
  const modal = document.querySelector('#event-details-modal');
  if (!modal || modal.hidden || modal.classList.contains('is-closing')) return;

  modal.classList.add('is-closing');
  modal.closeTimer = window.setTimeout(() => {
    modal.hidden = true;
    modal.setAttribute('aria-hidden', 'true');
    modal.classList.remove('is-closing');
    document.body.classList.remove('details-modal-open');
    modal.closeTimer = null;
  }, MODAL_EXIT_DURATION);
}

// Open the details dialog for an event in the current application state.
export function openEventDetails(eventId) {
  const event = appState.events.find(item => String(item.id) === String(eventId));
  if (!event) return;

  const existingModal = document.querySelector('#event-details-modal');
  if (existingModal?.closeTimer) window.clearTimeout(existingModal.closeTimer);
  existingModal?.remove();
  document.body.insertAdjacentHTML('beforeend', eventDetailsModalMarkup(event));

  const modal = document.querySelector('#event-details-modal');
  const hero = modal?.querySelector('[data-image-url]');
  const imageUrl = safeExternalUrl(hero?.dataset.imageUrl);
  if (hero && imageUrl) {
    hero.style.backgroundImage = `url("${imageUrl}")`;
    hero.style.backgroundSize = 'cover';
    hero.style.backgroundPosition = 'center';
  }

  if (!modal) return;
  modal.hidden = false;
  modal.setAttribute('aria-hidden', 'false');
  document.body.classList.add('details-modal-open');
  modal.querySelector('.event-details-close')?.focus();
}

// Register close controls and keyboard dismissal once for the page.
export function initEventDetails() {
  document.addEventListener('click', event => {
    if (event.target.closest('[data-close-event-details]')) {
      event.preventDefault();
      closeEventDetails();
    }
  });

  document.addEventListener('keydown', event => {
    if (event.key === 'Escape') closeEventDetails();
  });
}
