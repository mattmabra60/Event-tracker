// Supabase queries and external weather data access.

import {
  FALLBACK_EVENTS,
  SUPABASE_PUBLISHABLE_KEY,
  SUPABASE_URL
} from './config.js';
import { appState } from './state.js';
import { handleFor, isFallbackEvent } from './utils.js';

export const supabaseClient = window.supabase
  ? window.supabase.createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY)
  : null;

const LOCAL_FALLBACK_RELATIONS_KEY = 'wtm-fallback-relations';

// Read local relation state so offline interaction tests survive page changes.
function readLocalFallbackIds(userId, relation) {
  try {
    const stored = JSON.parse(localStorage.getItem(LOCAL_FALLBACK_RELATIONS_KEY) || '{}');
    return new Set(stored?.[userId]?.[relation] || []);
  } catch {
    return new Set();
  }
}

// Persist local relation state without mixing it into Supabase data.
function writeLocalFallbackIds(userId, relation, ids) {
  try {
    const stored = JSON.parse(localStorage.getItem(LOCAL_FALLBACK_RELATIONS_KEY) || '{}');
    stored[userId] ||= {};
    stored[userId][relation] = [...ids];
    localStorage.setItem(LOCAL_FALLBACK_RELATIONS_KEY, JSON.stringify(stored));
  } catch {
    // Local storage can be unavailable in private browsing; the in-memory state still works.
  }
}

// Translate Open-Meteo weather codes into compact UI labels and icons.
export function weatherDescription(code) {
  if (code === 0) return { label: 'Clear sky', icon: '\u2600' };
  if ([1, 2].includes(code)) return { label: 'Partly cloudy', icon: '\u25d0' };
  if (code === 3) return { label: 'Overcast', icon: '\u2601' };
  if ([45, 48].includes(code)) return { label: 'Foggy', icon: '\u224b' };
  if ([51, 53, 55, 56, 57].includes(code)) return { label: 'Drizzle', icon: '\u2602' };
  if ([61, 63, 65, 66, 67, 80, 81, 82].includes(code)) return { label: 'Rain', icon: '\u2602' };
  if ([71, 73, 75, 77, 85, 86].includes(code)) return { label: 'Snow', icon: '\u2744' };
  if ([95, 96, 99].includes(code)) return { label: 'Storms', icon: '\u26a1' };
  return { label: 'Current conditions', icon: '\u2600' };
}

// Load the current user's profile and private event relationships.
export async function loadUserData() {
  if (!supabaseClient) return;

  const { data: sessionData } = await supabaseClient.auth.getSession();
  appState.currentUser = sessionData.session?.user || null;

  if (!appState.currentUser) return;

  const userId = appState.currentUser.id;
  const [profileResult, savedResult, attendanceResult] = await Promise.all([
    supabaseClient.from('profiles').select('*').eq('id', userId).maybeSingle(),
    supabaseClient.from('saved_events').select('event_id').eq('user_id', userId),
    supabaseClient.from('event_attendance').select('event_id').eq('user_id', userId)
  ]);

  appState.currentProfile = profileResult.data;
  await ensureProfile();
  appState.savedEventIds = new Set(
    (savedResult.data || []).map(row => String(row.event_id))
  );
  readLocalFallbackIds(userId, 'saved').forEach(eventId => appState.savedEventIds.add(eventId));
  appState.attendanceEventIds = new Set(
    (attendanceResult.data || []).map(row => String(row.event_id))
  );
  readLocalFallbackIds(userId, 'attendance').forEach(eventId => appState.attendanceEventIds.add(eventId));
}

// Create missing profile fields so the rest of the app has safe defaults.
export async function ensureProfile() {
  if (!supabaseClient || !appState.currentUser) return;

  const metadataName = appState.currentUser.user_metadata?.display_name
    || appState.currentUser.email?.split('@')[0]
    || 'WTM member';

  if (!appState.currentProfile) {
    const { data, error } = await supabaseClient
      .from('profiles')
      .upsert({
        id: appState.currentUser.id,
        display_name: metadataName,
        username: `${handleFor(metadataName)}_${appState.currentUser.id.slice(0, 4)}`
      }, { onConflict: 'id' })
      .select()
      .single();

    if (!error) appState.currentProfile = data;
    return;
  }

  const updates = {};
  if (!appState.currentProfile.display_name) updates.display_name = metadataName;
  if (!appState.currentProfile.username) {
    updates.username = `${handleFor(appState.currentProfile.display_name || metadataName)}_${appState.currentUser.id.slice(0, 4)}`;
  }

  if (!Object.keys(updates).length) return;

  const { data, error } = await supabaseClient
    .from('profiles')
    .update(updates)
    .eq('id', appState.currentUser.id)
    .select()
    .single();

  if (!error) appState.currentProfile = data;
}

// Fetch events for the user's saved city and state for the feed, search, and map.
export async function loadEvents() {
  if (!supabaseClient) return FALLBACK_EVENTS;

  const city = appState.currentProfile?.city?.trim() || 'Rexburg';
  const state = appState.currentProfile?.state?.trim() || 'ID';

  const { data, error } = await supabaseClient
    .from('events')
    .select('*')
    .ilike('city', city)
    .ilike('state', state)
    .order('starts_at', { ascending: true });

  if (error) {
    console.warn('Events unavailable; no events can be displayed.', error.message);
    return FALLBACK_EVENTS;
  }

  return data || [];
}

// Load every event for the administrator manager, including past events.
export async function loadManagedEvents() {
  if (!supabaseClient || !appState.currentUser) return [];

  const { data, error } = await supabaseClient
    .from('events')
    .select('*')
    .eq('created_by', appState.currentUser.id)
    .order('starts_at', { ascending: false });

  if (error) {
    console.warn('Managed events unavailable:', error.message);
    return [];
  }

  return data || [];
}

// Resolve the profile location and retrieve current weather for the sidebar.
export async function loadWeather() {
  const city = appState.currentProfile?.city || 'Rexburg';
  const state = appState.currentProfile?.state || 'ID';

  try {
    const locationResponse = await fetch(
      `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(`${city}, ${state}`)}&count=1&language=en&format=json`
    );
    if (!locationResponse.ok) throw new Error('Location lookup failed');

    const locationData = await locationResponse.json();
    const location = locationData.results?.[0];
    if (!location) throw new Error('Location not found');

    appState.currentLocation = {
      name: `${location.name}, ${location.admin1 || state}`,
      latitude: location.latitude,
      longitude: location.longitude
    };

    const weatherUrl = new URL('https://api.open-meteo.com/v1/forecast');
    weatherUrl.search = new URLSearchParams({
      latitude: location.latitude,
      longitude: location.longitude,
      current: 'temperature_2m,weather_code',
      temperature_unit: 'fahrenheit',
      timezone: 'auto'
    });
    const weatherResponse = await fetch(weatherUrl);
    if (!weatherResponse.ok) throw new Error('Weather lookup failed');

    const weatherData = await weatherResponse.json();
    appState.weather = {
      temperature: weatherData.current?.temperature_2m,
      condition: weatherDescription(weatherData.current?.weather_code)
    };
    return appState.weather;
  } catch (error) {
    console.warn('Weather unavailable:', error.message);
    return null;
  }
}

// Add or remove a saved event for the authenticated user.
export async function toggleSavedEvent(eventId) {
  if (!appState.currentUser) return { status: 'authentication-required' };

  // Demo events remain interactive locally when Supabase has no future rows.
  if (isFallbackEvent(eventId)) {
    const key = String(eventId);
    if (appState.savedEventIds.has(key)) appState.savedEventIds.delete(key);
    else appState.savedEventIds.add(key);
    writeLocalFallbackIds(appState.currentUser.id, 'saved', new Set(
      [...appState.savedEventIds].filter(isFallbackEvent)
    ));
    return { status: 'updated', persistence: 'local' };
  }

  if (!supabaseClient) return { status: 'authentication-required' };

  const isSaved = appState.savedEventIds.has(String(eventId));
  const request = isSaved
    ? supabaseClient.from('saved_events').delete().eq('user_id', appState.currentUser.id).eq('event_id', eventId)
    : supabaseClient.from('saved_events').insert({ user_id: appState.currentUser.id, event_id: eventId });
  const { error } = await request;

  if (error) return { status: 'error', error };

  if (isSaved) appState.savedEventIds.delete(String(eventId));
  else appState.savedEventIds.add(String(eventId));
  return { status: 'updated' };
}

// Add or remove an attendance record for the authenticated user.
export async function toggleAttendanceEvent(eventId) {
  if (!appState.currentUser) return { status: 'authentication-required' };

  // Demo events remain interactive locally when Supabase has no future rows.
  if (isFallbackEvent(eventId)) {
    const key = String(eventId);
    if (appState.attendanceEventIds.has(key)) appState.attendanceEventIds.delete(key);
    else appState.attendanceEventIds.add(key);
    writeLocalFallbackIds(appState.currentUser.id, 'attendance', new Set(
      [...appState.attendanceEventIds].filter(isFallbackEvent)
    ));
    return { status: 'updated', persistence: 'local' };
  }

  if (!supabaseClient) return { status: 'authentication-required' };

  const isGoing = appState.attendanceEventIds.has(String(eventId));
  const request = isGoing
    ? supabaseClient.from('event_attendance').delete().eq('user_id', appState.currentUser.id).eq('event_id', eventId)
    : supabaseClient.from('event_attendance').insert({ user_id: appState.currentUser.id, event_id: eventId });
  const { error } = await request;

  if (error) return { status: 'error', error };

  if (isGoing) appState.attendanceEventIds.delete(String(eventId));
  else appState.attendanceEventIds.add(String(eventId));
  return { status: 'updated' };
}

// Persist profile edits and return the updated row to the UI layer.
export async function updateProfile(updates) {
  if (!supabaseClient || !appState.currentUser) {
    return { data: null, error: new Error('You must be signed in to update your profile.') };
  }

  return supabaseClient
    .from('profiles')
    .update(updates)
    .eq('id', appState.currentUser.id)
    .select()
    .single();
}

// Insert an event; database RLS remains the final admin authorization check.
export async function createEvent(eventData) {
  if (!supabaseClient || !appState.currentProfile?.is_admin) {
    return {
      data: null,
      error: new Error('Only administrators can create events.')
    };
  }

  return supabaseClient
    .from('events')
    .insert({ ...eventData, created_by: appState.currentUser.id })
    .select()
    .single();
}

// Update an event only when it belongs to the current administrator.
export async function updateEvent(eventId, eventData) {
  if (!supabaseClient || !appState.currentProfile?.is_admin || !appState.currentUser) {
    return {
      data: null,
      error: new Error('Only administrators can update events.')
    };
  }

  return supabaseClient
    .from('events')
    .update(eventData)
    .eq('id', eventId)
    .eq('created_by', appState.currentUser.id)
    .select()
    .single();
}

// Delete an event only when it belongs to the current administrator.
export async function deleteEvent(eventId) {
  if (!supabaseClient || !appState.currentProfile?.is_admin || !appState.currentUser) {
    return { error: new Error('Only administrators can delete events.') };
  }

  return supabaseClient
    .from('events')
    .delete()
    .eq('id', eventId)
    .eq('created_by', appState.currentUser.id);
}

// End the current Supabase session.
export async function signOut() {
  if (supabaseClient) await supabaseClient.auth.signOut();
}
