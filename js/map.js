// Leaflet map setup, markers, and location controls.

import { CARTO_BASEMAP_KEY, MARKER_STYLES } from './config.js';
import { appState } from './state.js';
import { escapeHtml, eventHasFutureOccurrence, formatEventSchedule } from './utils.js';

// Create one marker for a location, showing a count when events overlap.
function markerIconFor(group, selected = false) {
  const event = group.events[0];
  const category = String(event.category || '').toUpperCase();
  const style = MARKER_STYLES[category] || { color: '#ff715b', glyph: '\u2022' };
  const size = selected ? 48 : 42;
  const markerLabel = group.events.length > 1
    ? `<span class="map-marker-count">${group.events.length}</span>`
    : `<span>${style.glyph}</span>`;

  return window.L.divIcon({
    className: 'wtm-map-marker-wrapper',
    html: `
      <span
        class="wtm-map-marker${selected ? ' is-selected' : ''}"
        style="--marker-color:${style.color}"
        aria-hidden="true"
      >
        ${markerLabel}
      </span>`,
    iconSize: [size, size],
    iconAnchor: [size / 2, size / 2],
    popupAnchor: [0, selected ? -24 : -21]
  });
}

// Group events that share coordinates or the same named venue.
function eventGroupsForMap() {
  const groups = new Map();

  appState.events.forEach((event, index) => {
    const latitudeValue = event.latitude;
    const longitudeValue = event.longitude;
    const hasCoordinates = latitudeValue !== null
      && latitudeValue !== undefined
      && latitudeValue !== ''
      && longitudeValue !== null
      && longitudeValue !== undefined
      && longitudeValue !== ''
      && Number.isFinite(Number(latitudeValue))
      && Number.isFinite(Number(longitudeValue));
    const latitude = hasCoordinates
      ? Number(event.latitude)
      : appState.currentLocation.latitude + ((index % 3) - 1) * 0.006;
    const longitude = hasCoordinates
      ? Number(event.longitude)
      : appState.currentLocation.longitude + ((index % 2) - 0.5) * 0.008;
    const addressKey = [event.address, event.city, event.state]
      .filter(Boolean)
      .join('|')
      .toLowerCase();
    const venueKey = [event.venue, event.city, event.state]
      .filter(Boolean)
      .join('|')
      .toLowerCase();
    const key = event.address
      ? `address:${addressKey}`
      : event.venue
        ? `venue:${venueKey}`
        : `coordinates:${latitude.toFixed(4)}:${longitude.toFixed(4)}`;

    if (!groups.has(key)) groups.set(key, { latitude, longitude, events: [] });
    groups.get(key).events.push(event);
  });

  return [...groups.values()];
}

// Build a popup list so overlapping events remain individually selectable.
function popupMarkup(group) {
  const location = group.events[0].venue || group.events[0].city;
  const heading = group.events.length === 1
    ? escapeHtml(group.events[0].title)
    : `${group.events.length} events at this location`;
  const rows = group.events.map(event => `
    <div class="map-popup-event">
      <span>${escapeHtml(event.title)}</span>
      <small>${escapeHtml(formatEventSchedule(event))}</small>
      <button class="map-popup-action" type="button" data-event-id="${escapeHtml(event.id)}">
        View event
      </button>
    </div>`).join('');

  return `
    <strong>${heading}</strong>
    <span class="map-popup-location">${escapeHtml(location)}</span>
    <div class="map-popup-events">${rows}</div>`;
}

// Update the event summary card shown over the map.
function updateMapSummary(event) {
  const title = document.querySelector('#map-title');
  const place = document.querySelector('#map-place');
  const action = document.querySelector('[data-map-event]');
  if (title) title.textContent = event.title;
  if (place) place.textContent = `${event.venue || event.city} \u00b7 ${formatEventSchedule(event)}`;
  if (action) {
    action.dataset.mapEvent = String(event.id);
    action.hidden = false;
  }
}

// Clear the previous selection when the active location has no events.
function clearMapSummary() {
  const title = document.querySelector('#map-title');
  const place = document.querySelector('#map-place');
  const action = document.querySelector('[data-map-event]');
  if (title) title.textContent = 'No events in this area';
  if (place) place.textContent = 'Try another location or check back later.';
  if (action) {
    action.removeAttribute('data-map-event');
    action.hidden = true;
  }
}

// Center the map on the user's current browser location when available.
function locateUser() {
  if (!navigator.geolocation || !appState.mapInstance) return;

  navigator.geolocation.getCurrentPosition(position => {
    const center = [position.coords.latitude, position.coords.longitude];
    appState.mapInstance.setView(center, 14);
    window.L.circleMarker(center, {
      radius: 8,
      color: '#6f54ff',
      fillColor: '#d8f36a',
      fillOpacity: 1
    }).addTo(appState.mapInstance).bindPopup('You are here').openPopup();
  });
}

// Build the event map and register marker interactions.
export function renderMap() {
  const mapElement = document.querySelector('#leaflet-map');
  if (!mapElement || !window.L) return;

  if (appState.mapInstance) appState.mapInstance.remove();
  appState.selectedMapMarker = null;
  appState.mapMarkers = [];

  appState.mapInstance = window.L.map(mapElement, { zoomControl: false })
    .setView([
      appState.currentLocation.latitude,
      appState.currentLocation.longitude
    ], 12);

  window.L.tileLayer(
    `https://basemaps.cartocdn.com/rastertiles/light_all/{z}/{x}/{y}{r}.png?key=${encodeURIComponent(CARTO_BASEMAP_KEY)}`,
    {
      maxZoom: 20,
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors &copy; <a href="https://carto.com/attributions">CARTO</a>'
    }
  ).addTo(appState.mapInstance);
  window.L.control.zoom({ position: 'topright' }).addTo(appState.mapInstance);

  const firstEvent = appState.events.find(event => eventHasFutureOccurrence(event)) || appState.events[0];
  if (firstEvent) updateMapSummary(firstEvent);
  else clearMapSummary();

  eventGroupsForMap().forEach(group => {
    const marker = window.L.marker([group.latitude, group.longitude], {
      icon: markerIconFor(group)
    }).addTo(appState.mapInstance);

    marker.bindPopup(popupMarkup(group));
    marker.options.eventGroup = group;

    marker.on('click', () => {
      if (appState.selectedMapMarker && appState.selectedMapMarker !== marker) {
        const previousGroup = appState.selectedMapMarker.options.eventGroup;
        appState.selectedMapMarker.setIcon(markerIconFor(previousGroup));
      }

      marker.setIcon(markerIconFor(group, true));
      appState.selectedMapMarker = marker;
      updateMapSummary(group.events[0]);
    });

    appState.mapMarkers.push(marker);
  });

  document.querySelector('#locate-me')?.addEventListener('click', locateUser);
}
