// Runtime state shared by the page modules.

import { DEFAULT_LOCATION } from './config.js';

export const appState = {
  pageName: document.body.dataset.page || '',
  currentUser: null,
  currentProfile: null,
  events: [],
  savedEventIds: new Set(),
  attendanceEventIds: new Set(),
  currentLocation: { ...DEFAULT_LOCATION },
  weather: null,
  mapInstance: null,
  mapMarkers: [],
  selectedMapMarker: null,
  activeSearchFilter: 'all',
  activeSearchQuery: ''
};
