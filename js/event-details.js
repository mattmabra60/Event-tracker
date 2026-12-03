// Event details modal shared by cards, saved events, and the map.

import { appState } from './state.js';
import { eventDetailsModalMarkup } from './templates.js';
import { safeExternalUrl } from './utils.js';

// Close the event details dialog and restore page interaction.
export function closeEventDetails() {
  const modal = document.querySelector('#event-details-modal');
  if (!modal) return;
  modal.hidden = true;
  modal.setAttribute('aria-hidden', 'true');
  document.body.classList.remove('details-modal-open');
}

// Open the details dialog for an event in the current application state.
export function openEventDetails(eventId) {
  const event = appState.events.find(item => String(item.id) === String(eventId));
  if (!event) return;

  document.querySelector('#event-details-modal')?.remove();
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
