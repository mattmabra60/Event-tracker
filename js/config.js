// Application configuration and shared display constants.

export const SUPABASE_URL = 'https://jvaximbcbfeiwlnhhiqe.supabase.co';
export const SUPABASE_PUBLISHABLE_KEY = 'sb_publishable_drMmHtQl9t0CWPRim39aAQ_Ply9BZBQ';
export const CARTO_BASEMAP_KEY = 'cb1_4pej_1_866bc4ff52a37dfc570b85c8';

// The default map center is used until the browser provides a more precise location.
export const DEFAULT_LOCATION = Object.freeze({
  name: 'Rexburg, ID',
  latitude: 43.8231,
  longitude: -111.7924
});

// Events are database-backed. Keeping this empty prevents demo content from returning silently.
export const FALLBACK_EVENTS = [];

// Map marker colors and symbols are kept in one place for consistent rendering.
export const MARKER_STYLES = Object.freeze({
  MUSIC: { color: '#6f54ff', glyph: '\u266a' },
  FOOD: { color: '#efb63e', glyph: '\u2736' },
  MARKET: { color: '#efb63e', glyph: '\u273f' },
  OUTDOORS: { color: '#6bb5a6', glyph: '\u25d2' },
  COMMUNITY: { color: '#4d9f92', glyph: '\u2665' },
  NIGHTLIFE: { color: '#d85b91', glyph: '\u263a' }
});

// Pages use this list to keep shared navigation links consistent.
export const PAGE_ROUTES = new Set([
  'index.html',
  'search.html',
  'map.html',
  'saved.html',
  'profile.html',
  'events.html'
]);
