// Leaflet map setup, markers, and location controls.

import { CARTO_BASEMAP_KEY, MARKER_STYLES } from './config.js';
import { appState } from './state.js';
import { escapeHtml, formatEventDate } from './utils.js';

// Create the styled Leaflet marker for a category and selection state.
function markerIconFor(event, selected = false) {
  const category = String(event.category || '').toUpperCase();
  const style = MARKER_STYLES[category] || { color: '#ff715b', glyph: '\u2022' };
  const size = selected ? 48 : 42;

  return window.L.divIcon({
    className: 'wtm-map-marker-wrapper',
    html: `
      <span
        class="wtm-map-marker${selected ? ' is-selected' : ''}"
        style="--marker-color:${style.color}"
        aria-hidden="true"
      >
        <span>${style.glyph}</span>
      </span>`,
    iconSize: [size, size],
    iconAnchor: [size / 2, size / 2],
    popupAnchor: [0, selected ? -24 : -21]
  });
}

// Update the event summary card shown over the map.
function updateMapSummary(event) {
  const title = document.querySelector('#map-title');
  const place = document.querySelector('#map-place');
  const action = document.querySelector('[data-map-event]');
  if (title) title.textContent = event.title;
  if (place) place.textContent = `${event.venue || event.city} \u00b7 ${formatEventDate(event.starts_at)}`;
  if (action) {
    action.dataset.mapEvent = String(event.id);
    action.hidden = false;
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

  const firstEvent = appState.events.find(event => (
    new Date(event.starts_at).getTime() >= Date.now()
  )) || appState.events[0];
  if (firstEvent) updateMapSummary(firstEvent);

  appState.events.forEach((event, index) => {
    const latitude = Number(event.latitude)
      || appState.currentLocation.latitude + ((index % 3) - 1) * 0.006;
    const longitude = Number(event.longitude)
      || appState.currentLocation.longitude + ((index % 2) - 0.5) * 0.008;
    const marker = window.L.marker([latitude, longitude], {
      icon: markerIconFor(event)
    }).addTo(appState.mapInstance);

    marker.bindPopup(`
      <strong>${escapeHtml(event.title)}</strong><br />
      ${escapeHtml(event.venue || event.city)}<br />
      <button class="map-popup-action" type="button" data-event-id="${escapeHtml(event.id)}">
        View event
      </button>`);
    marker.options.eventData = event;

    marker.on('click', () => {
      if (appState.selectedMapMarker && appState.selectedMapMarker !== marker) {
        const previousEvent = appState.selectedMapMarker.options.eventData;
        appState.selectedMapMarker.setIcon(markerIconFor(previousEvent));
      }

      marker.setIcon(markerIconFor(event, true));
      appState.selectedMapMarker = marker;
      updateMapSummary(event);
    });

    appState.mapMarkers.push(marker);
  });

  document.querySelector('#locate-me')?.addEventListener('click', locateUser);
}
